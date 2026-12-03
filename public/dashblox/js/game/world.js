// World: scene, sky, PBR textures, IBL, lighting, parts registry, save/load.
import * as THREE from 'three';
import { fetchCloudWorld, queueCloudWorldSync } from '../supabase.js';
import { makeSkyTexture, createProceduralEnvMap } from '../core/engine.js';
import { getRealism, REALISM_PRESETS } from '../settings.js';

export const parts = [];
export let partsVersion = 0;
const clouds = [];
const swayingCanopies = [];
const geoCache = new Map();
const matCache = new Map();
const studTexCache = new Map();
const studBumpCache = new Map();
let scene = null;
let rendererRef = null;
let studTex = null;
let studBumpTex = null;
let sunLight = null;
let sunDisc = null;
let sunHalo = null;
let hemiLight = null;
let rimLight = null;
let dustPoints = null;
let fountainWater = null;
let fountainSpray = null;
let cloudMat = null;
let currentAtmosphere = 'day';
let worldTime = 0;

const ATMOSPHERES = {
  day: {
    sky: ['#2563eb', '#7dd3fc', '#e0f2fe'],
    fog: 0xcfe8ff,
    sun: 0xfff4e0,
    sunDisc: 0xfffbeb,
    sunInt: 2.6,
    hemiSky: 0xeef6ff,
    hemiGround: 0x4d7c3f,
    rim: 0x93c5fd,
    dust: 0xffffff,
    cloud: 0xffffff,
    env: { skyTop: '#2563eb', skyHorizon: '#dbeafe', ground: '#3f6212', sunColor: '#fffbeb' },
  },
  sunset: {
    sky: ['#1e1b4b', '#ea580c', '#fde68a'],
    fog: 0xfdba74,
    sun: 0xffedd5,
    sunDisc: 0xfef08a,
    sunInt: 2.3,
    hemiSky: 0xfed7aa,
    hemiGround: 0x451a03,
    rim: 0xf472b6,
    dust: 0xfde68a,
    cloud: 0xffedd5,
    env: { skyTop: '#312e81', skyHorizon: '#fb923c', ground: '#451a03', sunColor: '#fde68a' },
  },
  night: {
    sky: ['#020617', '#0f172a', '#1e293b'],
    fog: 0x0f172a,
    sun: 0x93c5fd,
    sunDisc: 0xe0f2fe,
    sunInt: 1.35,
    hemiSky: 0x475569,
    hemiGround: 0x090d16,
    rim: 0x38bdf8,
    dust: 0xbae6fd,
    cloud: 0x475569,
    env: { skyTop: '#020617', skyHorizon: '#1e293b', ground: '#090d16', sunColor: '#bae6fd' },
  },
  neon: {
    sky: ['#090418', '#4c1d95', '#be185d'],
    fog: 0x2e1065,
    sun: 0xf0abfc,
    sunDisc: 0xf5d0fe,
    sunInt: 1.9,
    hemiSky: 0xa855f7,
    hemiGround: 0x0f172a,
    rim: 0x22d3ee,
    dust: 0x38bdf8,
    cloud: 0xd8b4fe,
    env: { skyTop: '#090418', skyHorizon: '#7e22ce', ground: '#0f172a', sunColor: '#f0abfc' },
  },
};

export function setAtmosphere(preset = 'day') {
  const p = ATMOSPHERES[preset] || ATMOSPHERES.day;
  currentAtmosphere = ATMOSPHERES[preset] ? preset : 'day';
  if (!scene) return currentAtmosphere;
  if (scene.background?.isTexture) scene.background.dispose();
  scene.background = makeSkyTexture(p.sky[0], p.sky[1], p.sky[2]);
  if (scene.fog) scene.fog.color.setHex(p.fog);
  if (sunLight) { sunLight.color.setHex(p.sun); sunLight.intensity = p.sunInt; }
  if (sunDisc) sunDisc.material.color.setHex(p.sunDisc);
  if (sunHalo) sunHalo.material.color.setHex(p.sunDisc);
  if (hemiLight) { hemiLight.color.setHex(p.hemiSky); hemiLight.groundColor.setHex(p.hemiGround); }
  if (rimLight) rimLight.color.setHex(p.rim);
  if (dustPoints) dustPoints.material.color.setHex(p.dust);
  if (cloudMat) cloudMat.color.setHex(p.cloud);
  if (rendererRef) {
    const rp = REALISM_PRESETS[getRealism()];
    scene.environment = rp.envIntensity > 0
      ? createProceduralEnvMap(rendererRef, { ...p.env, intensity: rp.envIntensity })
      : null;
  }
  return currentAtmosphere;
}

export function getAtmosphere() { return currentAtmosphere; }

function makeSunGlowTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(128, 128, 10, 128, 128, 128);
  grad.addColorStop(0, 'rgba(255, 255, 240, 0.95)');
  grad.addColorStop(0.22, 'rgba(255, 243, 196, 0.55)');
  grad.addColorStop(0.55, 'rgba(255, 224, 150, 0.16)');
  grad.addColorStop(1, 'rgba(255, 224, 150, 0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 256, 256);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function makeGrassTextures() {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');

  const bc = document.createElement('canvas');
  bc.width = bc.height = size;
  const bg = bc.getContext('2d');

  const rc = document.createElement('canvas');
  rc.width = rc.height = size;
  const rg = rc.getContext('2d');

  g.fillStyle = '#4ca63e';
  g.fillRect(0, 0, size, size);
  bg.fillStyle = '#707070';
  bg.fillRect(0, 0, size, size);
  rg.fillStyle = '#e0e0e0';
  rg.fillRect(0, 0, size, size);

  // Subtle organic moss/soil patches
  for (let i = 0; i < 60; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const r = 10 + Math.random() * 24;
    const patch = g.createRadialGradient(x, y, 2, x, y, r);
    patch.addColorStop(0, i % 3 === 0 ? 'rgba(62, 130, 50, 0.25)' : 'rgba(110, 195, 82, 0.22)');
    patch.addColorStop(1, 'rgba(0, 0, 0, 0)');
    g.fillStyle = patch;
    g.fillRect(x - r, y - r, r * 2, r * 2);
  }

  // Individual grass blades for albedo, bump, and roughness
  for (let i = 0; i < 2400; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const h = 4 + Math.random() * 8;
    const w = 1 + Math.random() * 1.5;
    const shade = Math.random();
    g.fillStyle = shade > 0.65 ? '#66c954' : shade > 0.3 ? '#439636' : '#357a2a';
    g.fillRect(x, y, w, h);

    const bVal = Math.floor(135 + shade * 115);
    bg.fillStyle = `rgb(${bVal},${bVal},${bVal})`;
    bg.fillRect(x, y, w, h);

    const rVal = Math.floor(190 + (1 - shade) * 55);
    rg.fillStyle = `rgb(${rVal},${rVal},${rVal})`;
    rg.fillRect(x, y, w, h);
  }

  const wrap = (canvas, isColor) => {
    const t = new THREE.CanvasTexture(canvas);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(95, 95);
    t.anisotropy = 4;
    if (isColor) t.colorSpace = THREE.SRGBColorSpace;
    return t;
  };
  return { map: wrap(c, true), bumpMap: wrap(bc, false), roughnessMap: wrap(rc, false) };
}

function makeStudTextures() {
  const size = 128;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');

  const bc = document.createElement('canvas');
  bc.width = bc.height = size;
  const bg = bc.getContext('2d');

  // Albedo base with subtle micro-bevel border
  g.fillStyle = '#ffffff';
  g.fillRect(0, 0, size, size);
  g.strokeStyle = 'rgba(0,0,0,0.08)';
  g.lineWidth = 4;
  g.strokeRect(2, 2, size - 4, size - 4);
  g.strokeStyle = 'rgba(255,255,255,0.45)';
  g.lineWidth = 2;
  g.strokeRect(5, 5, size - 10, size - 10);

  // Stud shading
  const grad = g.createRadialGradient(56, 54, 4, 64, 64, 30);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.75, 'rgba(245,245,245,0.95)');
  grad.addColorStop(1, 'rgba(0,0,0,0.16)');
  g.fillStyle = grad;
  g.beginPath(); g.arc(64, 64, 28, 0, Math.PI * 2); g.fill();

  // Bump heightmap: flat plate (128), recessed seam (80), raised stud (235)
  bg.fillStyle = '#808080';
  bg.fillRect(0, 0, size, size);
  bg.strokeStyle = '#505050';
  bg.lineWidth = 4;
  bg.strokeRect(2, 2, size - 4, size - 4);
  const bGrad = bg.createRadialGradient(64, 64, 18, 64, 64, 30);
  bGrad.addColorStop(0, '#f0f0f0');
  bGrad.addColorStop(0.85, '#dcdcdc');
  bGrad.addColorStop(1, '#787878');
  bg.fillStyle = bGrad;
  bg.beginPath(); bg.arc(64, 64, 29, 0, Math.PI * 2); bg.fill();

  const map = new THREE.CanvasTexture(c);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;

  const bumpMap = new THREE.CanvasTexture(bc);
  bumpMap.wrapS = bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.anisotropy = 4;

  return { map, bumpMap };
}

function makeStoneTexture() {
  const size = 128;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  g.fillStyle = '#cbd5e1';
  g.fillRect(0, 0, size, size);
  for (let i = 0; i < 400; i++) {
    g.fillStyle = i % 2 ? 'rgba(255,255,255,0.08)' : 'rgba(15,23,42,0.08)';
    g.fillRect(Math.random() * size, Math.random() * size, 3 + Math.random() * 6, 3 + Math.random() * 6);
  }
  g.strokeStyle = 'rgba(15,23,42,0.16)';
  g.lineWidth = 2;
  for (let y = 0; y < size; y += 32) {
    g.beginPath(); g.moveTo(0, y); g.lineTo(size, y); g.stroke();
    const off = (y / 32) % 2 ? 32 : 0;
    for (let x = off; x < size; x += 64) {
      g.beginPath(); g.moveTo(x, y); g.lineTo(x, y + 32); g.stroke();
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

export function initWorld(renderer = null) {
  rendererRef = renderer;
  scene = new THREE.Scene();
  scene.background = makeSkyTexture('#2563eb', '#7dd3fc', '#e0f2fe');
  scene.fog = new THREE.Fog(0xcfe8ff, 160, 620);
  const studs = makeStudTextures();
  studTex = studs.map;
  studBumpTex = studs.bumpMap;

  hemiLight = new THREE.HemisphereLight(0xeef6ff, 0x4d7c3f, 1.15);
  scene.add(hemiLight);
  rimLight = new THREE.DirectionalLight(0x93c5fd, 0.55);
  rimLight.position.set(-70, 50, -60);
  scene.add(rimLight);
  const sun = new THREE.DirectionalLight(0xfff4e0, 2.6);
  sunLight = sun;
  sun.position.set(60, 120, 40);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  const s = sun.shadow.camera;
  s.left = -75; s.right = 75; s.top = 75; s.bottom = -75; s.near = 1; s.far = 360;
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.04;
  sun.shadow.radius = 2.6;
  scene.add(sun, sun.target);

  // Visible sun disc + atmospheric corona halo
  sunDisc = new THREE.Mesh(
    new THREE.SphereGeometry(13, 20, 20),
    new THREE.MeshBasicMaterial({ color: 0xfffbeb, fog: false }),
  );
  sunDisc.position.set(240, 290, 160);
  scene.add(sunDisc);

  sunHalo = new THREE.Sprite(new THREE.SpriteMaterial({
    map: makeSunGlowTexture(),
    color: 0xfffbeb,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    fog: false,
  }));
  sunHalo.position.copy(sunDisc.position);
  sunHalo.scale.set(110, 110, 1);
  scene.add(sunHalo);

  // Multi-layered soft clouds
  cloudMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95, metalness: 0.0, transparent: true, opacity: 0.9 });
  const cloudGeo = new THREE.DodecahedronGeometry(1, 1);
  for (let i = 0; i < 24; i++) {
    const cloud = new THREE.Group();
    const n = 4 + Math.floor(Math.random() * 4);
    for (let j = 0; j < n; j++) {
      const m = new THREE.Mesh(cloudGeo, cloudMat);
      m.scale.set(10 + Math.random() * 12, 4 + Math.random() * 3.5, 8 + Math.random() * 8);
      m.position.set(j * 8 - n * 3.5, Math.random() * 2.5, Math.random() * 7 - 3.5);
      cloud.add(m);
    }
    const a = Math.random() * Math.PI * 2, r = 120 + Math.random() * 260;
    cloud.position.set(Math.cos(a) * r, 92 + Math.random() * 58, Math.sin(a) * r);
    cloud.userData.drift = 0.8 + Math.random() * 1.8;
    clouds.push(cloud);
    scene.add(cloud);
  }

  // Distant horizon mountain ring for world scale & atmospheric depth
  const mtnMat = new THREE.MeshStandardMaterial({ color: '#64748b', roughness: 0.92, metalness: 0.02, flatShading: true });
  const snowMat = new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.85, metalness: 0.02, flatShading: true });
  const mtnGeo = new THREE.ConeGeometry(1, 1, 6);
  for (let i = 0; i < 32; i++) {
    const angle = (i / 32) * Math.PI * 2 + (Math.random() - 0.5) * 0.12;
    const dist = 310 + Math.random() * 75;
    const h = 42 + Math.random() * 68;
    const rad = 36 + Math.random() * 38;
    const mtn = new THREE.Mesh(mtnGeo, mtnMat);
    mtn.scale.set(rad, h, rad * (0.8 + Math.random() * 0.4));
    mtn.position.set(Math.cos(angle) * dist, h * 0.45 - 2, Math.sin(angle) * dist);
    mtn.rotation.y = Math.random() * Math.PI;
    scene.add(mtn);
    if (h > 78) {
      const cap = new THREE.Mesh(mtnGeo, snowMat);
      cap.scale.set(rad * 0.36, h * 0.34, rad * 0.36);
      cap.position.set(mtn.position.x, mtn.position.y + h * 0.34, mtn.position.z);
      cap.rotation.y = mtn.rotation.y;
      scene.add(cap);
    }
  }

  const grassTex = makeGrassTextures();
  const base = addPart({ size: [600, 2, 600], pos: [0, -1, 0], color: '#ffffff', locked: true, studScale: 0.5 });
  base.mesh.material = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    map: grassTex.map,
    bumpMap: grassTex.bumpMap,
    bumpScale: 0.18,
    roughnessMap: grassTex.roughnessMap,
    roughness: 0.92,
    metalness: 0.02,
  });

  // Floating ambient dust/sparkle motes
  const dustGeo = new THREE.BufferGeometry();
  const dustPos = new Float32Array(140 * 3);
  for (let i = 0; i < 140; i++) {
    dustPos[i * 3] = (Math.random() - 0.5) * 260;
    dustPos[i * 3 + 1] = 2 + Math.random() * 48;
    dustPos[i * 3 + 2] = (Math.random() - 0.5) * 320 + 80;
  }
  dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
  dustPoints = new THREE.Points(dustGeo, new THREE.PointsMaterial({ color: 0xffffff, size: 0.65, transparent: true, opacity: 0.5 }));
  scene.add(dustPoints);

  return { scene, sun };
}

export function updateWorld(dt) {
  worldTime += dt;
  for (let i = 0; i < clouds.length; i++) {
    const o = clouds[i];
    o.position.x += o.userData.drift * dt;
    if (o.position.x > 400) o.position.x = -400;
  }
  if (dustPoints) {
    const pos = dustPoints.geometry.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      let y = pos.getY(i) + dt * 0.65;
      if (y > 52) y = 2;
      pos.setY(i, y);
    }
    pos.needsUpdate = true;
  }
  for (let i = 0; i < swayingCanopies.length; i++) {
    const c = swayingCanopies[i];
    c.rotation.z = Math.sin(worldTime * 1.4 + c.userData.phase) * 0.025;
    c.rotation.x = Math.cos(worldTime * 1.1 + c.userData.phase) * 0.018;
  }
  if (fountainWater) {
    fountainWater.position.y = 0.86 + Math.sin(worldTime * 2.5) * 0.025;
    fountainWater.rotation.y += dt * 0.15;
  }
  if (fountainSpray) {
    const pos = fountainSpray.geometry.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      let y = pos.getY(i) + dt * (3.2 - (i % 3) * 0.4);
      if (y > 5.2) y = 1.2;
      pos.setY(i, y);
    }
    pos.needsUpdate = true;
  }
}

export function makeGeometry(shape, sx, sy, sz) {
  const key = `${shape}:${sx}:${sy}:${sz}`;
  const cached = geoCache.get(key);
  if (cached) return cached;
  let g;
  if (shape === 'sphere') g = new THREE.SphereGeometry(0.5, 28, 18);
  else if (shape === 'cylinder') g = new THREE.CylinderGeometry(0.5, 0.5, 1, 28);
  else if (shape === 'wedge') {
    const s = new THREE.Shape();
    s.moveTo(-0.5, -0.5); s.lineTo(0.5, -0.5); s.lineTo(-0.5, 0.5); s.closePath();
    g = new THREE.ExtrudeGeometry(s, { depth: 1, bevelEnabled: false });
    g.translate(0, 0, -0.5);
    g.rotateY(Math.PI / 2);
  } else g = new THREE.BoxGeometry(1, 1, 1);
  g.scale(sx, sy, sz);
  g.userData.shared = true;
  geoCache.set(key, g);
  return g;
}

function getStudTexture(rx, rz) {
  const key = `${rx}:${rz}`;
  let t = studTexCache.get(key);
  if (!t) {
    t = studTex.clone();
    t.needsUpdate = true;
    t.repeat.set(rx, rz);
    studTexCache.set(key, t);
  }
  return t;
}

function getStudBumpTexture(rx, rz) {
  const key = `${rx}:${rz}`;
  let t = studBumpCache.get(key);
  if (!t) {
    t = studBumpTex.clone();
    t.needsUpdate = true;
    t.repeat.set(rx, rz);
    studBumpCache.set(key, t);
  }
  return t;
}

function getPartMaterial({ shape, colorHex, neon, metal, opacity, rx, rz }) {
  const useStud = shape === 'box' || shape === 'wedge';
  const key = `${colorHex}|${useStud ? `${rx}x${rz}` : 'nostud'}|${neon ? 1 : 0}|${metal ? 1 : 0}|${opacity ?? 1}`;
  let mat = matCache.get(key);
  if (!mat) {
    const color = new THREE.Color(colorHex);
    mat = new THREE.MeshStandardMaterial({
      color,
      map: useStud ? getStudTexture(rx, rz) : null,
      bumpMap: useStud ? getStudBumpTexture(rx, rz) : null,
      bumpScale: useStud ? 0.06 : 0,
      roughness: neon ? 0.28 : metal ? 0.26 : 0.62,
      metalness: metal ? 0.78 : 0.04,
      emissive: neon ? color.clone() : new THREE.Color(0x000000),
      emissiveIntensity: neon ? 0.65 : 0,
      transparent: opacity != null,
      opacity: opacity ?? 1,
    });
    mat.userData.shared = true;
    matCache.set(key, mat);
  }
  return mat;
}

/**
 * Create a part. size is the world-space AABB size; rot is quarter-turns around Y.
 * Options: shape, size, pos, color, rot, solid, kill, neon, user, locked, type, data, opacity
 */
export function addPart(o) {
  const shape = o.shape || 'box';
  const rot = o.rot || 0;
  const size = new THREE.Vector3(...(o.size || [4, 1, 4]));
  const geoDims = rot % 2 ? [size.z, size.y, size.x] : [size.x, size.y, size.z];
  const sc = o.studScale || 1;
  const rx = Math.max(1, geoDims[0] * sc / 2);
  const rz = Math.max(1, geoDims[2] * sc / 2);
  const color = new THREE.Color(o.color || '#a3a3a3');
  const colorHex = '#' + color.getHexString();
  const mat = getPartMaterial({
    shape,
    colorHex,
    neon: !!o.neon,
    metal: !!o.metal,
    opacity: o.opacity,
    rx,
    rz,
  });
  const mesh = new THREE.Mesh(makeGeometry(shape, ...geoDims), mat);
  mesh.position.set(...(o.pos || [0, 0, 0]));
  mesh.rotation.y = rot * Math.PI / 2;
  mesh.castShadow = !o.locked;
  mesh.receiveShadow = true;
  const part = {
    mesh, size, pos: mesh.position, shape, rot,
    color: colorHex,
    neon: !!o.neon, metal: !!o.metal, opacity: o.opacity, rx, rz,
    solid: o.solid !== false, kill: !!o.kill, user: !!o.user, locked: !!o.locked,
    type: o.type || null, data: o.data || {}, delta: new THREE.Vector3(),
  };
  mesh.userData.part = part;
  scene.add(mesh);
  parts.push(part);
  partsVersion++;
  parts.version = partsVersion;
  return part;
}

export function removePart(p) {
  const i = parts.indexOf(p);
  if (i >= 0) {
    parts.splice(i, 1);
    partsVersion++;
    parts.version = partsVersion;
  }
  scene.remove(p.mesh);
  if (p.mesh.geometry && !p.mesh.geometry.userData?.shared) p.mesh.geometry.dispose();
  if (p.mesh.material && !p.mesh.material.userData?.shared) {
    if (p.mesh.material.map) p.mesh.material.map.dispose();
    p.mesh.material.dispose();
  }
}

export function setPartColor(p, hex) {
  const colorHex = '#' + new THREE.Color(hex).getHexString();
  p.color = colorHex;
  p.mesh.material = getPartMaterial({
    shape: p.shape,
    colorHex,
    neon: p.neon,
    metal: p.metal,
    opacity: p.opacity,
    rx: p.rx,
    rz: p.rz,
  });
}

export function serializePart(p) {
  return { shape: p.shape, size: p.size.toArray(), pos: p.pos.toArray(), color: p.color, rot: p.rot };
}

const buildKey = (u) => `bv_build_${u}`;
export function saveUserParts(username) {
  const serialized = parts.filter(p => p.user).map(serializePart);
  try { localStorage.setItem(buildKey(username), JSON.stringify(serialized)); } catch (e) { /* quota */ }
  queueCloudWorldSync(serialized);
}
export function loadUserParts(username) {
  let count = 0;
  try {
    const data = JSON.parse(localStorage.getItem(buildKey(username)) || '[]');
    data.forEach(d => addPart({ ...d, user: true }));
    count = data.length;
  } catch (e) { count = 0; }
  if (count === 0) {
    fetchCloudWorld().then(cloudBlocks => {
      if (!Array.isArray(cloudBlocks) || !cloudBlocks.length) return;
      if (parts.some(p => p.user)) return;
      cloudBlocks.forEach(d => addPart({ ...d, user: true }));
      try { localStorage.setItem(buildKey(username), JSON.stringify(cloudBlocks)); } catch (e) { /* quota */ }
    }).catch(() => {});
  }
  return count;
}

function textSprite(text, bg, fg, w = 512, h = 128) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d');
  g.fillStyle = bg; g.fillRect(0, 0, w, h);
  g.fillStyle = fg;
  g.font = `700 ${h * 0.55}px Fredoka, sans-serif`;
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(text, w / 2, h / 2 + 4);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** Hub decorations: organic trees, stone walkways, reflective fountain, lamp posts, sign, blocks. */
export function decorateHub() {
  const leafMats = [
    new THREE.MeshStandardMaterial({ color: '#2e8b3c', roughness: 0.82, metalness: 0.02, flatShading: true }),
    new THREE.MeshStandardMaterial({ color: '#3fae4a', roughness: 0.78, metalness: 0.02, flatShading: true }),
    new THREE.MeshStandardMaterial({ color: '#58c95c', roughness: 0.75, metalness: 0.02, flatShading: true }),
  ];
  const canopyGeo = new THREE.DodecahedronGeometry(1, 1);
  const rootMat = new THREE.MeshStandardMaterial({ color: '#6b4226', roughness: 0.9, metalness: 0.02 });
  const trees = [[-30, -20], [-40, 10], [30, -25], [42, 6], [-22, -45], [20, -48], [55, -40], [-58, -30], [-50, 40], [52, 40]];
  for (const [x, z] of trees) {
    // Trunk collider
    addPart({ size: [2, 8, 2], pos: [x, 4, z], color: '#7c4d2b', locked: true });
    // Root flare
    const root = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.85, 1.4, 7), rootMat);
    root.position.set(x, 0.7, z);
    root.castShadow = true;
    root.receiveShadow = true;
    scene.add(root);

    // Multi-layered swaying foliage canopy
    const canopy = new THREE.Group();
    canopy.position.set(x, 8.2, z);
    canopy.userData.phase = Math.random() * Math.PI * 2;
    const puffs = [
      [0, 2.2, 0, 4.6, 3.8, 4.6, 0],
      [-2.1, 1.2, 1.2, 3.3, 2.8, 3.3, 1],
      [2.2, 1.4, -1.0, 3.4, 2.9, 3.4, 1],
      [0.4, 4.4, 0.3, 3.2, 2.6, 3.2, 2],
      [-1.1, 3.0, -1.7, 2.8, 2.4, 2.8, 2],
    ];
    for (const [px, py, pz, sx, sy, sz, mi] of puffs) {
      const m = new THREE.Mesh(canopyGeo, leafMats[mi]);
      m.position.set(px, py, pz);
      m.scale.set(sx, sy, sz);
      m.rotation.set(px * 0.2, py * 0.3, pz * 0.2);
      m.castShadow = true;
      m.receiveShadow = true;
      canopy.add(m);
    }
    swayingCanopies.push(canopy);
    scene.add(canopy);
  }

  // Stone plaza walkways
  const stoneTex = makeStoneTexture();
  const makePath = (w, d, px, pz) => {
    const tex = stoneTex.clone();
    tex.needsUpdate = true;
    tex.repeat.set(Math.max(1, w / 4), Math.max(1, d / 4));
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(w, 0.16, d),
      new THREE.MeshStandardMaterial({ map: tex, roughness: 0.85, metalness: 0.05 }),
    );
    mesh.position.set(px, 0.08, pz);
    mesh.receiveShadow = true;
    scene.add(mesh);
  };
  makePath(6, 18, 0, 7);       // Spawn -> Obby
  makePath(14, 5, -8, 0);      // Spawn -> Build Zone
  makePath(5, 22, 0, -11);     // Spawn -> Plaza Fountain

  // Reflective Hub Plaza Fountain at (0, 0, -24)
  const fx = 0, fz = -24;
  const fStoneMat = new THREE.MeshStandardMaterial({ color: '#94a3b8', roughness: 0.72, metalness: 0.08 });
  const rimMesh = new THREE.Mesh(new THREE.CylinderGeometry(6.2, 6.6, 0.76, 24), fStoneMat);
  rimMesh.position.set(fx, 0.38, fz);
  rimMesh.castShadow = true;
  rimMesh.receiveShadow = true;
  scene.add(rimMesh);
  addPart({ shape: 'cylinder', size: [12.4, 0.76, 12.4], pos: [fx, 0.38, fz], color: '#94a3b8', locked: true, opacity: 0.01 });

  const pillar = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.6, 2.8, 12), fStoneMat);
  pillar.position.set(fx, 1.4, fz);
  pillar.castShadow = true;
  scene.add(pillar);

  fountainWater = new THREE.Mesh(
    new THREE.CylinderGeometry(5.6, 5.6, 0.18, 24),
    new THREE.MeshPhysicalMaterial({
      color: '#38bdf8',
      roughness: 0.08,
      metalness: 0.1,
      clearcoat: 1.0,
      clearcoatRoughness: 0.06,
      transparent: true,
      opacity: 0.86,
    }),
  );
  fountainWater.position.set(fx, 0.86, fz);
  fountainWater.receiveShadow = true;
  scene.add(fountainWater);

  const sprayGeo = new THREE.BufferGeometry();
  const sprayPos = new Float32Array(36 * 3);
  for (let i = 0; i < 36; i++) {
    const a = (i / 36) * Math.PI * 2;
    const r = 0.2 + (i % 4) * 0.25;
    sprayPos[i * 3] = fx + Math.cos(a) * r;
    sprayPos[i * 3 + 1] = 1.2 + (i % 6) * 0.65;
    sprayPos[i * 3 + 2] = fz + Math.sin(a) * r;
  }
  sprayGeo.setAttribute('position', new THREE.BufferAttribute(sprayPos, 3));
  fountainSpray = new THREE.Points(sprayGeo, new THREE.PointsMaterial({ color: '#e0f2fe', size: 0.42, transparent: true, opacity: 0.85 }));
  scene.add(fountainSpray);

  // Sleek Hub Lamp Posts
  const poleMat = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.35, metalness: 0.78 });
  const bulbMat = new THREE.MeshStandardMaterial({ color: '#fef08a', emissive: '#fde047', emissiveIntensity: 1.4, roughness: 0.2 });
  for (const [lx, lz] of [[-6, 12], [6, 12], [-9, -20], [9, -20]]) {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.32, 7.5, 10), poleMat);
    pole.position.set(lx, 3.75, lz);
    pole.castShadow = true;
    const lantern = new THREE.Mesh(new THREE.SphereGeometry(0.62, 12, 10), bulbMat);
    lantern.position.set(lx, 7.7, lz);
    scene.add(pole, lantern);
  }

  // Colorful toy blocks
  const toys = [['#ff5a5f', -14, -14], ['#ffb400', -10, -16], ['#2ec4b6', -12, -12], ['#7b61ff', 14, -12]];
  toys.forEach(([c, x, z], i) => addPart({ size: [3, 3, 3], pos: [x, 1.5, z], color: c, rot: i % 2 }));
  addPart({ size: [3, 3, 3], pos: [-12, 4.5, -14], color: '#ff7eb6' });
  addPart({ shape: 'sphere', size: [4, 4, 4], pos: [16, 2, -16], color: '#ffd23f' });
  addPart({ shape: 'cylinder', size: [3, 6, 3], pos: [20, 3, -10], color: '#4cc9f0' });
  addPart({ shape: 'wedge', size: [6, 3, 4], pos: [10, 1.5, 8], color: '#f15bb5', rot: 1 });

  // Build Zone pad to the left (-24, 0, 0)
  addPart({ size: [22, 0.4, 22], pos: [-26, 0.2, 0], color: '#cbd5e1', locked: true });
  addPart({ size: [22.6, 0.3, 0.6], pos: [-26, 0.3, -11], color: '#f59e0b', locked: true });
  addPart({ size: [22.6, 0.3, 0.6], pos: [-26, 0.3, 11], color: '#f59e0b', locked: true });
  const buildBoard = new THREE.Mesh(
    new THREE.BoxGeometry(12, 3, 0.5),
    [0, 1, 2, 3, 4, 5].map(i => new THREE.MeshStandardMaterial(
      i === 5 || i === 4 ? { map: textSprite('BUILD ZONE (B)', '#0f172a', '#22c55e') } : { color: '#0f172a' })),
  );
  buildBoard.position.set(-26, 4.5, -11);
  buildBoard.castShadow = true;
  scene.add(buildBoard);

  // Sign pointing to the obby
  addPart({ size: [0.6, 6, 0.6], pos: [-8, 3, 16], color: '#7a4d2b' });
  addPart({ size: [0.6, 6, 0.6], pos: [8, 3, 16], color: '#7a4d2b' });
  const board = new THREE.Mesh(
    new THREE.BoxGeometry(18, 4, 0.5),
    [0, 1, 2, 3, 4, 5].map(i => new THREE.MeshStandardMaterial(
      i === 5 || i === 4 ? { map: textSprite('OBBY  ➜', '#ffffff', '#2b6cff') } : { color: '#ffffff' })),
  );
  board.position.set(0, 6.5, 16);
  board.castShadow = true;
  scene.add(board);
}
