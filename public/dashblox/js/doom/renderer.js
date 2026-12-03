// DOOMBLOX stylized 3D WebGL renderer: 4-biome batched sectors, 5 weapon viewmodels, enemies, bosses, and pooled VFX.
import * as THREE from 'three';
import {
  createCameraJuice,
  createProceduralEnvMap,
  showWebGLUnavailable,
} from '../core/engine.js';
import { applyRealism, getRealism, REALISM_PRESETS, getJuiceMultiplier } from '../settings.js';
import {
  CELL_SIZE,
  WALL_HEIGHT,
  PILLAR_HEIGHT,
  RAMP_ELEVATION,
  DECK_ELEVATION,
  PLAYER_EYE_HEIGHT,
  GRID_CELL,
  WEAPONS,
  getWeapon,
  ENEMY_DEFS,
  PICKUP_DEFS,
  BARREL_DEF,
  DIFFICULTY_SCALING,
  BIOME_DEFS,
} from './constants.js';

const SOFTWARE_GL_RE = /swiftshader|llvmpipe|softpipe|lavapipe|software|microsoft basic render/i;

function disposeObjectTree(root) {
  if (!root) return;
  const geos = new Set();
  const mats = new Set();
  const texs = new Set();
  root.traverse((obj) => {
    if (obj.geometry) geos.add(obj.geometry);
    if (obj.material) {
      const list = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const m of list) {
        if (!m) continue;
        mats.add(m);
        if (m.map) texs.add(m.map);
        if (m.emissiveMap) texs.add(m.emissiveMap);
        if (m.roughnessMap) texs.add(m.roughnessMap);
        if (m.normalMap) texs.add(m.normalMap);
      }
    }
  });
  for (const t of texs) t.dispose?.();
  for (const m of mats) m.dispose?.();
  for (const g of geos) g.dispose?.();
}

/**
 * Self-contained axis-aligned box geometry merger (Three.js r160 vendor bundle omits BufferGeometryUtils).
 * Each descriptor: { x, y, z, w, h, d, uvScale?, faces? } where faces is bitmask (1:+X,2:-X,4:+Y,8:-Y,16:+Z,32:-Z).
 */
function mergeBoxBatch(boxes) {
  let faceCount = 0;
  for (let i = 0; i < boxes.length; i++) {
    const mask = boxes[i].faces ?? 63;
    for (let b = 0; b < 6; b++) {
      if (mask & (1 << b)) faceCount++;
    }
  }
  if (faceCount === 0) return null;

  const vertCount = faceCount * 4;
  const idxCount = faceCount * 6;
  const positions = new Float32Array(vertCount * 3);
  const normals = new Float32Array(vertCount * 3);
  const uvs = new Float32Array(vertCount * 2);
  const indices = vertCount > 65535 ? new Uint32Array(idxCount) : new Uint16Array(idxCount);

  let vOff = 0;
  let uvOff = 0;
  let iOff = 0;
  let vBase = 0;

  const pushFace = (
    p0x, p0y, p0z,
    p1x, p1y, p1z,
    p2x, p2y, p2z,
    p3x, p3y, p3z,
    nx, ny, nz,
    u0, v0, u1, v1,
  ) => {
    positions[vOff] = p0x; positions[vOff + 1] = p0y; positions[vOff + 2] = p0z;
    positions[vOff + 3] = p1x; positions[vOff + 4] = p1y; positions[vOff + 5] = p1z;
    positions[vOff + 6] = p2x; positions[vOff + 7] = p2y; positions[vOff + 8] = p2z;
    positions[vOff + 9] = p3x; positions[vOff + 10] = p3y; positions[vOff + 11] = p3z;

    normals[vOff] = nx; normals[vOff + 1] = ny; normals[vOff + 2] = nz;
    normals[vOff + 3] = nx; normals[vOff + 4] = ny; normals[vOff + 5] = nz;
    normals[vOff + 6] = nx; normals[vOff + 7] = ny; normals[vOff + 8] = nz;
    normals[vOff + 9] = nx; normals[vOff + 10] = ny; normals[vOff + 11] = nz;
    vOff += 12;

    uvs[uvOff] = u0; uvs[uvOff + 1] = v0;
    uvs[uvOff + 2] = u1; uvs[uvOff + 3] = v0;
    uvs[uvOff + 4] = u1; uvs[uvOff + 5] = v1;
    uvs[uvOff + 6] = u0; uvs[uvOff + 7] = v1;
    uvOff += 8;

    indices[iOff] = vBase;
    indices[iOff + 1] = vBase + 1;
    indices[iOff + 2] = vBase + 2;
    indices[iOff + 3] = vBase;
    indices[iOff + 4] = vBase + 2;
    indices[iOff + 5] = vBase + 3;
    iOff += 6;
    vBase += 4;
  };

  for (let i = 0; i < boxes.length; i++) {
    const b = boxes[i];
    const hw = b.w * 0.5;
    const hh = b.h * 0.5;
    const hd = b.d * 0.5;
    const x0 = b.x - hw;
    const x1 = b.x + hw;
    const y0 = b.y - hh;
    const y1 = b.y + hh;
    const z0 = b.z - hd;
    const z1 = b.z + hd;
    const s = b.uvScale ?? (1 / CELL_SIZE);
    const mask = b.faces ?? 63;

    if (mask & 1) {
      pushFace(x1, y0, z1, x1, y0, z0, x1, y1, z0, x1, y1, z1, 1, 0, 0, z0 * s, y0 * s, z1 * s, y1 * s);
    }
    if (mask & 2) {
      pushFace(x0, y0, z0, x0, y0, z1, x0, y1, z1, x0, y1, z0, -1, 0, 0, z0 * s, y0 * s, z1 * s, y1 * s);
    }
    if (mask & 4) {
      pushFace(x0, y1, z1, x1, y1, z1, x1, y1, z0, x0, y1, z0, 0, 1, 0, x0 * s, z0 * s, x1 * s, z1 * s);
    }
    if (mask & 8) {
      pushFace(x0, y0, z0, x1, y0, z0, x1, y0, z1, x0, y0, z1, 0, -1, 0, x0 * s, z0 * s, x1 * s, z1 * s);
    }
    if (mask & 16) {
      pushFace(x0, y0, z1, x1, y0, z1, x1, y1, z1, x0, y1, z1, 0, 0, 1, x0 * s, y0 * s, x1 * s, y1 * s);
    }
    if (mask & 32) {
      pushFace(x1, y0, z0, x0, y0, z0, x0, y1, z0, x1, y1, z0, 0, 0, -1, x0 * s, y0 * s, x1 * s, y1 * s);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(new THREE.BufferAttribute(indices, 1));
  geo.computeBoundingSphere();
  return geo;
}

function createCanvasTex(drawFn, size = 256, maxAniso = 2) {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const g = c.getContext('2d');
  if (g) drawFn(g, size);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = Math.max(1, Math.min(4, maxAniso));
  return tex;
}

function makeBiomeTextures(biome, maxAniso = 2) {
  const floorTex = () => createCanvasTex((g, s) => {
    g.fillStyle = biome.floorPrimary;
    g.fillRect(0, 0, s, s);
    const half = s / 2;
    g.fillStyle = biome.floorSecondary;
    g.fillRect(6, 6, half - 12, half - 12);
    g.fillRect(half + 6, half + 6, half - 12, half - 12);
    g.strokeStyle = 'rgba(255,255,255,0.1)';
    g.lineWidth = 3;
    g.strokeRect(2, 2, s - 4, s - 4);
    g.beginPath();
    g.moveTo(half, 0); g.lineTo(half, s);
    g.moveTo(0, half); g.lineTo(s, half);
    g.stroke();
    g.fillStyle = biome.trimColor;
    g.globalAlpha = 0.45;
    for (const [cx, cy] of [[12, 12], [s - 18, 12], [12, s - 18], [s - 18, s - 18], [half - 3, half - 3]]) {
      g.fillRect(cx, cy, 6, 6);
    }
    g.globalAlpha = 1;
  }, 256, maxAniso);

  const wallTex = () => createCanvasTex((g, s) => {
    g.fillStyle = biome.wallPrimary;
    g.fillRect(0, 0, s, s);
    g.fillStyle = biome.wallSecondary;
    g.fillRect(0, 0, s, 32);
    g.fillRect(0, s - 36, s, 36);
    g.fillRect(14, 46, s / 2 - 22, s - 96);
    g.fillRect(s / 2 + 8, 46, s / 2 - 22, s - 96);
    g.strokeStyle = 'rgba(0,0,0,0.35)';
    g.lineWidth = 4;
    g.strokeRect(14, 46, s / 2 - 22, s - 96);
    g.strokeRect(s / 2 + 8, 46, s / 2 - 22, s - 96);
    g.fillStyle = biome.trimColor;
    g.fillRect(24, s / 2 - 6, s / 2 - 42, 12);
    g.fillRect(s / 2 + 18, s / 2 - 6, s / 2 - 42, 12);
    g.fillStyle = 'rgba(255,255,255,0.12)';
    g.fillRect(0, 32, s, 4);
  }, 256, maxAniso);

  const pillarTex = () => createCanvasTex((g, s) => {
    g.fillStyle = biome.pillarColor;
    g.fillRect(0, 0, s, s);
    g.fillStyle = biome.wallSecondary;
    g.fillRect(18, 18, s - 36, s - 36);
    g.fillStyle = biome.hazardColor;
    for (let x = -s; x < s * 2; x += 32) {
      g.beginPath();
      g.moveTo(x, s - 28);
      g.lineTo(x + 16, s - 28);
      g.lineTo(x + 32, s);
      g.lineTo(x + 16, s);
      g.closePath();
      g.fill();
    }
    g.strokeStyle = 'rgba(255,255,255,0.22)';
    g.lineWidth = 4;
    g.strokeRect(8, 8, s - 16, s - 16);
  }, 256, maxAniso);

  const deckTex = () => createCanvasTex((g, s) => {
    g.fillStyle = biome.deckColor;
    g.fillRect(0, 0, s, s);
    g.strokeStyle = 'rgba(255,255,255,0.14)';
    g.lineWidth = 3;
    for (let y = 16; y < s; y += 32) {
      for (let x = 16; x < s; x += 32) {
        g.strokeRect(x - 6, y - 6, 12, 12);
      }
    }
    g.fillStyle = biome.hazardColor;
    g.fillRect(0, 0, s, 14);
    g.fillRect(0, s - 14, s, 14);
  }, 256, maxAniso);

  const ceilingTex = () => createCanvasTex((g, s) => {
    g.fillStyle = biome.ceilingColor;
    g.fillRect(0, 0, s, s);
    g.strokeStyle = 'rgba(255,255,255,0.08)';
    g.lineWidth = 6;
    g.strokeRect(10, 10, s - 20, s - 20);
    g.fillStyle = biome.trimColor;
    g.globalAlpha = 0.35;
    g.fillRect(s * 0.42, 18, s * 0.16, s - 36);
    g.globalAlpha = 1;
  }, 256, maxAniso);

  const skyTex = () => {
    const skyCanvas = document.createElement('canvas');
    skyCanvas.width = 4;
    skyCanvas.height = 256;
    const sg = skyCanvas.getContext('2d');
    if (sg) {
      const grad = sg.createLinearGradient(0, 0, 0, 256);
      grad.addColorStop(0, biome.skyTop);
      grad.addColorStop(0.55, biome.skyMid);
      grad.addColorStop(1, biome.skyBot);
      sg.fillStyle = grad;
      sg.fillRect(0, 0, 4, 256);
    }
    const tex = new THREE.CanvasTexture(skyCanvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  };

  return { floorTex, wallTex, pillarTex, deckTex, ceilingTex, skyTex };
}

function makeWeaponViewmodel(slotId) {
  const def = WEAPONS[slotId];
  const group = new THREE.Group();
  const darkMat = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.35, metalness: 0.72 });
  const gunmetalMat = new THREE.MeshStandardMaterial({ color: '#475569', roughness: 0.3, metalness: 0.8 });
  const glowMat = new THREE.MeshStandardMaterial({
    color: def.color,
    emissive: def.color,
    emissiveIntensity: 0.9,
    roughness: 0.2,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: def.accent,
    emissive: def.accent,
    emissiveIntensity: 0.65,
    roughness: 0.25,
  });

  let animTarget = null;
  let muzzleOffset = new THREE.Vector3(0, 0.04, -0.58);

  if (slotId === 'gauntlet') {
    const cuff = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.18, 0.34), darkMat);
    cuff.position.set(0, -0.02, 0.04);
    const fist = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.22, 0.22), gunmetalMat);
    fist.position.set(0, 0.02, -0.18);
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.06, 0.26), glowMat);
    blade.position.set(0, 0.04, -0.34);
    const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.08, 0), accentMat);
    core.position.set(0, 0.12, -0.14);
    group.add(cuff, fist, blade, core);
    animTarget = blade;
    muzzleOffset.set(0, 0.04, -0.46);
  } else if (slotId === 'pistol') {
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.13, 0.42), darkMat);
    const slide = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.07, 0.44), gunmetalMat);
    slide.position.set(0, 0.08, -0.02);
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.04, 0.38), glowMat);
    rail.position.set(0, 0.05, -0.12);
    const sight = new THREE.Mesh(new THREE.TorusGeometry(0.036, 0.008, 6, 12), accentMat);
    sight.position.set(0, 0.15, 0.05);
    group.add(body, slide, rail, sight);
    animTarget = slide;
    muzzleOffset.set(0, 0.06, -0.45);
  } else if (slotId === 'shotgun') {
    const frame = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.14, 0.56), darkMat);
    const barrelL = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.52, 8), gunmetalMat);
    barrelL.rotation.x = Math.PI / 2;
    barrelL.position.set(-0.045, 0.05, -0.32);
    const barrelR = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.52, 8), gunmetalMat);
    barrelR.rotation.x = Math.PI / 2;
    barrelR.position.set(0.045, 0.05, -0.32);
    const pump = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.08, 0.22), glowMat);
    pump.position.set(0, -0.04, -0.28);
    const coil = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.05, 0.16), accentMat);
    coil.position.set(0, 0.1, -0.05);
    group.add(frame, barrelL, barrelR, pump, coil);
    animTarget = pump;
    muzzleOffset.set(0, 0.05, -0.64);
  } else if (slotId === 'chaingun') {
    const housing = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.2, 0.36), darkMat);
    housing.position.set(0, 0, 0.08);
    const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.18, 10), glowMat);
    drum.rotation.z = Math.PI / 2;
    drum.position.set(-0.06, -0.08, 0.02);
    const rotary = new THREE.Group();
    rotary.position.set(0, 0.03, -0.34);
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2;
      const b = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.56, 6), gunmetalMat);
      b.rotation.x = Math.PI / 2;
      b.position.set(Math.cos(a) * 0.055, Math.sin(a) * 0.055, 0);
      rotary.add(b);
    }
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.085, 0.016, 6, 12), accentMat);
    ring.position.set(0, 0, -0.18);
    rotary.add(ring);
    group.add(housing, drum, rotary);
    animTarget = rotary;
    muzzleOffset.set(0, 0.03, -0.68);
  } else {
    // rocket
    const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.12, 0.72, 8), darkMat);
    tube.rotation.x = Math.PI / 2;
    tube.position.set(0, 0.03, -0.16);
    const shroud = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.24, 0.34), gunmetalMat);
    shroud.position.set(0, 0.03, -0.04);
    const nozzle = new THREE.Mesh(new THREE.TorusGeometry(0.115, 0.024, 6, 12), glowMat);
    nozzle.position.set(0, 0.03, -0.52);
    const warhead = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.16, 8), accentMat);
    warhead.rotation.x = -Math.PI / 2;
    warhead.position.set(0, 0.03, -0.49);
    group.add(tube, shroud, nozzle, warhead);
    animTarget = warhead;
    muzzleOffset.set(0, 0.03, -0.62);
  }

  return { group, animTarget, muzzleOffset, slotId, def };
}

function makeEnemyVisual(type, isElite) {
  const def = ENEMY_DEFS[type] || ENEMY_DEFS.trooper;
  const root = new THREE.Group();
  const rig = new THREE.Group();
  rig.rotation.y = Math.PI; // Simulation uses atan2(-dx, -dz) so local -Z is forward
  const scale = isElite ? DIFFICULTY_SCALING.eliteScale : 1;
  rig.scale.setScalar(scale);
  root.add(rig);

  // Per-enemy cloned materials so hitFlash never bleeds across sibling enemies
  const baseEmissive = 0.12;
  const bodyMat = new THREE.MeshStandardMaterial({
    color: def.color,
    emissive: def.color,
    emissiveIntensity: baseEmissive,
    roughness: 0.42,
    metalness: 0.35,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: def.accent,
    emissive: def.accent,
    emissiveIntensity: 0.9,
    roughness: 0.22,
  });
  const darkMat = new THREE.MeshStandardMaterial({
    color: '#0f172a',
    emissive: '#000000',
    emissiveIntensity: 0,
    roughness: 0.4,
    metalness: 0.6,
  });

  const addPart = (geo, mat, x, y, z, rx = 0, ry = 0, rz = 0, parent = rig) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    if (rx || ry || rz) m.rotation.set(rx, ry, rz);
    m.castShadow = true;
    m.receiveShadow = true;
    parent.add(m);
    return m;
  };

  let spinPart = null;
  let shieldMesh = null;

  if (type === 'trooper') {
    addPart(new THREE.BoxGeometry(0.95, 1.0, 0.58), bodyMat, 0, 1.45, 0);
    addPart(new THREE.BoxGeometry(0.35, 0.35, 0.62), accentMat, 0, 1.5, 0);
    addPart(new THREE.BoxGeometry(0.32, 0.85, 0.34), darkMat, -0.26, 0.45, 0);
    addPart(new THREE.BoxGeometry(0.32, 0.85, 0.34), darkMat, 0.26, 0.45, 0);
    addPart(new THREE.BoxGeometry(0.68, 0.62, 0.62), bodyMat, 0, 2.28, 0);
    addPart(new THREE.BoxGeometry(0.56, 0.16, 0.12), accentMat, 0, 2.3, 0.32);
    addPart(new THREE.BoxGeometry(0.28, 0.28, 0.72), darkMat, 0.65, 1.45, 0.25);
    addPart(new THREE.BoxGeometry(0.18, 0.18, 0.25), accentMat, 0.65, 1.45, 0.65);
  } else if (type === 'imp') {
    addPart(new THREE.BoxGeometry(1.02, 1.05, 0.65), bodyMat, 0, 1.45, 0);
    addPart(new THREE.BoxGeometry(0.45, 0.45, 0.68), accentMat, 0, 1.52, 0);
    addPart(new THREE.BoxGeometry(0.32, 0.85, 0.36), darkMat, -0.28, 0.45, 0);
    addPart(new THREE.BoxGeometry(0.32, 0.85, 0.36), darkMat, 0.28, 0.45, 0);
    addPart(new THREE.BoxGeometry(0.72, 0.64, 0.64), bodyMat, 0, 2.32, 0.06);
    addPart(new THREE.ConeGeometry(0.14, 0.48, 5), accentMat, -0.26, 2.82, 0.05, 0, 0, 0.25);
    addPart(new THREE.ConeGeometry(0.14, 0.48, 5), accentMat, 0.26, 2.82, 0.05, 0, 0, -0.25);
    addPart(new THREE.BoxGeometry(0.26, 0.2, 0.1), accentMat, -0.16, 2.35, 0.36);
    addPart(new THREE.BoxGeometry(0.26, 0.2, 0.1), accentMat, 0.16, 2.35, 0.36);
    addPart(new THREE.BoxGeometry(0.28, 0.8, 0.28), bodyMat, -0.68, 1.45, 0.2, -0.4, 0, 0);
    addPart(new THREE.BoxGeometry(0.28, 0.8, 0.28), bodyMat, 0.68, 1.45, 0.2, -0.4, 0, 0);
  } else if (type === 'hound') {
    addPart(new THREE.BoxGeometry(0.88, 0.68, 1.38), bodyMat, 0, 0.92, 0);
    addPart(new THREE.BoxGeometry(0.22, 0.24, 1.05), accentMat, 0, 1.32, -0.05);
    addPart(new THREE.BoxGeometry(0.64, 0.56, 0.68), bodyMat, 0, 1.15, 0.78);
    addPart(new THREE.BoxGeometry(0.52, 0.16, 0.12), accentMat, 0, 1.24, 1.1);
    for (const [lx, lz] of [[-0.36, 0.48], [0.36, 0.48], [-0.36, -0.48], [0.36, -0.48]]) {
      addPart(new THREE.BoxGeometry(0.24, 0.6, 0.24), darkMat, lx, 0.3, lz);
    }
  } else if (type === 'cacodrone') {
    addPart(new THREE.OctahedronGeometry(0.95, 1), bodyMat, 0, 0, 0);
    addPart(new THREE.SphereGeometry(0.42, 12, 10), accentMat, 0, 0.08, 0.72);
    addPart(new THREE.SphereGeometry(0.18, 8, 8), darkMat, 0, 0.08, 1.04);
    const ring = addPart(new THREE.TorusGeometry(1.18, 0.09, 6, 16), accentMat, 0, 0, 0, Math.PI / 2, 0, 0);
    spinPart = ring;
  } else if (type === 'baron') {
    addPart(new THREE.BoxGeometry(1.48, 1.45, 0.92), bodyMat, 0, 1.85, 0);
    addPart(new THREE.BoxGeometry(0.56, 0.56, 0.96), accentMat, 0, 1.92, 0);
    addPart(new THREE.BoxGeometry(0.46, 1.12, 0.5), darkMat, -0.4, 0.56, 0);
    addPart(new THREE.BoxGeometry(0.46, 1.12, 0.5), darkMat, 0.4, 0.56, 0);
    addPart(new THREE.BoxGeometry(0.88, 0.78, 0.78), bodyMat, 0, 2.98, 0);
    addPart(new THREE.ConeGeometry(0.2, 0.78, 5), accentMat, -0.42, 3.55, 0, 0, 0, 0.35);
    addPart(new THREE.ConeGeometry(0.2, 0.78, 5), accentMat, 0.42, 3.55, 0, 0, 0, -0.35);
    addPart(new THREE.BoxGeometry(0.46, 1.1, 0.46), accentMat, -0.98, 1.85, 0.2);
    addPart(new THREE.BoxGeometry(0.46, 1.1, 0.46), accentMat, 0.98, 1.85, 0.2);
  } else if (type === 'boss_overlord') {
    addPart(new THREE.OctahedronGeometry(1.55, 1), bodyMat, 0, 0.1, 0);
    addPart(new THREE.BoxGeometry(2.6, 0.7, 1.2), darkMat, 0, 0.25, -0.1);
    addPart(new THREE.SphereGeometry(0.55, 12, 10), accentMat, 0, 0.2, 1.25);
    addPart(new THREE.CylinderGeometry(0.28, 0.34, 1.4, 8), darkMat, -1.45, -0.1, 0.45, Math.PI / 2, 0, 0);
    addPart(new THREE.CylinderGeometry(0.28, 0.34, 1.4, 8), darkMat, 1.45, -0.1, 0.45, Math.PI / 2, 0, 0);
    spinPart = addPart(new THREE.TorusGeometry(2.05, 0.12, 8, 24), accentMat, 0, 0, 0, Math.PI / 2, 0, 0);
    shieldMesh = new THREE.Mesh(
      new THREE.SphereGeometry(2.35, 16, 12),
      new THREE.MeshBasicMaterial({ color: '#38bdf8', wireframe: true, transparent: true, opacity: 0.38 }),
    );
    shieldMesh.visible = false;
    rig.add(shieldMesh);
  } else {
    // boss_titan
    addPart(new THREE.BoxGeometry(2.2, 2.0, 1.35), bodyMat, 0, 2.35, 0);
    addPart(new THREE.OctahedronGeometry(0.65, 0), accentMat, 0, 2.4, 0.65);
    addPart(new THREE.BoxGeometry(0.68, 1.4, 0.72), darkMat, -0.62, 0.7, 0);
    addPart(new THREE.BoxGeometry(0.68, 1.4, 0.72), darkMat, 0.62, 0.7, 0);
    addPart(new THREE.BoxGeometry(1.2, 0.96, 1.05), bodyMat, 0, 3.82, 0);
    addPart(new THREE.ConeGeometry(0.26, 0.95, 6), accentMat, -0.58, 4.55, 0, 0, 0, 0.35);
    addPart(new THREE.ConeGeometry(0.26, 0.95, 6), accentMat, 0.58, 4.55, 0, 0, 0, -0.35);
    addPart(new THREE.BoxGeometry(0.7, 0.65, 1.3), darkMat, -1.48, 3.1, 0.25);
    addPart(new THREE.BoxGeometry(0.7, 0.65, 1.3), darkMat, 1.48, 3.1, 0.25);
    shieldMesh = new THREE.Mesh(
      new THREE.SphereGeometry(2.75, 16, 12),
      new THREE.MeshBasicMaterial({ color: '#facc15', wireframe: true, transparent: true, opacity: 0.38 }),
    );
    shieldMesh.position.y = 2.3;
    shieldMesh.visible = false;
    rig.add(shieldMesh);
  }

  let eliteCrown = null;
  if (isElite) {
    eliteCrown = addPart(
      new THREE.TorusGeometry(def.radius * 0.85, 0.08, 6, 16),
      accentMat,
      0,
      def.flying ? 1.45 : def.height + 0.35,
      0,
      Math.PI / 2,
      0,
      0,
    );
  }

  const telegraphGeo = new THREE.RingGeometry(def.radius * 0.9, def.radius * 1.45, 20);
  const telegraphMat = new THREE.MeshBasicMaterial({
    color: def.accent,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.7,
  });
  const telegraphRing = new THREE.Mesh(telegraphGeo, telegraphMat);
  telegraphRing.rotation.x = -Math.PI / 2;
  telegraphRing.position.y = def.flying ? -def.hoverHeight + 0.08 : 0.08;
  telegraphRing.visible = false;
  root.add(telegraphRing);

  return {
    root,
    rig,
    bodyMat,
    accentMat,
    baseBodyEmissive: new THREE.Color(def.color),
    baseAccentEmissive: new THREE.Color(def.accent),
    baseEmissiveIntensity: baseEmissive,
    telegraphRing,
    spinPart,
    eliteCrown,
    shieldMesh,
    def,
    flashTimer: 0,
    telegraphTimer: 0,
  };
}

function makePickupVisual(type) {
  const def = PICKUP_DEFS[type] || PICKUP_DEFS.stimpack;
  const g = new THREE.Group();
  const mainMat = new THREE.MeshStandardMaterial({
    color: def.color,
    emissive: def.color,
    emissiveIntensity: 0.55,
    roughness: 0.25,
    metalness: 0.25,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: def.accent,
    emissive: def.accent,
    emissiveIntensity: 0.85,
    roughness: 0.2,
  });

  if (def.category === 'key') {
    const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.55, 0), mainMat);
    core.position.y = 0.6;
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.75, 0.08, 6, 16), accentMat);
    ring.position.y = 0.6;
    const beam = new THREE.Mesh(
      new THREE.CylinderGeometry(0.18, 0.36, 4.2, 10, 1, true),
      new THREE.MeshBasicMaterial({ color: def.color, transparent: true, opacity: 0.22, side: THREE.DoubleSide }),
    );
    beam.position.y = 2.1;
    g.add(core, ring, beam);
  } else if (def.category === 'orb') {
    const sphere = new THREE.Mesh(new THREE.SphereGeometry(0.48, 12, 10), mainMat);
    const halo = new THREE.Mesh(new THREE.TorusGeometry(0.72, 0.07, 6, 16), accentMat);
    halo.rotation.x = Math.PI / 3;
    g.add(sphere, halo);
  } else if (def.category === 'armor') {
    const shard = new THREE.Mesh(new THREE.OctahedronGeometry(type === 'armor_vest' ? 0.54 : 0.38, 0), mainMat);
    const band = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.16, 0.24), accentMat);
    g.add(shard, band);
  } else if (def.category === 'ammo') {
    const crate = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.46, 0.48), mainMat);
    const strip = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.14, 0.52), accentMat);
    g.add(crate, strip);
  } else {
    const box = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.44, 0.52), accentMat);
    const crossH = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.14, 0.56), mainMat);
    const crossV = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.36, 0.56), mainMat);
    g.add(box, crossH, crossV);
  }

  return { group: g, def, type };
}

export class DoomRenderer {
  constructor({ canvas = undefined, onContextLost = null, onContextRestored = null } = {}) {
    this._onContextLostCb = onContextLost;
    this._onContextRestoredCb = onContextRestored;
    this._disposed = false;
    this._contextLost = false;

    const baseOpts = canvas != null ? { canvas } : {};
    const glAttempts = [
      { ...baseOpts, antialias: true, powerPreference: 'high-performance' },
      { ...baseOpts, antialias: false, powerPreference: 'default' },
      { ...baseOpts, antialias: false, failIfMajorPerformanceCaveat: false },
    ];
    let renderer = null;
    for (const opts of glAttempts) {
      try {
        renderer = new THREE.WebGLRenderer(opts);
        break;
      } catch {
        renderer = null;
      }
    }
    if (!renderer) {
      showWebGLUnavailable();
      throw new Error('WebGL unavailable');
    }

    this.renderer = renderer;
    this.canvas = renderer.domElement;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    let rendererStr = '';
    try {
      const gl = renderer.getContext();
      if (gl) {
        const base = String(gl.getParameter(gl.RENDERER) || '');
        const dbg = gl.getExtension('WEBGL_debug_renderer_info');
        const unmasked = dbg ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || '') : '';
        rendererStr = unmasked || base;
      }
    } catch { /* ignore */ }

    this.rendererType = rendererStr || 'WebGL';
    this.softwareWebGL = SOFTWARE_GL_RE.test(this.rendererType);
    this.webglMode = this.softwareWebGL ? 'software' : 'hardware';

    const rawW = (this.canvas && this.canvas.clientWidth) || (typeof window !== 'undefined' ? window.innerWidth : 1280) || 1280;
    const rawH = (this.canvas && this.canvas.clientHeight) || (typeof window !== 'undefined' ? window.innerHeight : 720) || 720;
    this._width = Math.max(1, Math.floor(Number(rawW) || 1280));
    this._height = Math.max(1, Math.floor(Number(rawH) || 720));
    this._appliedWidth = 0;
    this._appliedHeight = 0;
    this._appliedDpr = 0;

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(72, Math.max(1, this._width) / Math.max(1, this._height), 0.15, 360);
    this.camera.rotation.order = 'YXZ';
    this.scene.add(this.camera);

    this.camJuice = createCameraJuice(this.camera);

    this.hemi = new THREE.HemisphereLight(0xbae6fd, 0x1e293b, 1.05);
    this.scene.add(this.hemi);

    this.sun = new THREE.DirectionalLight(0xe0f2fe, 1.45);
    this.sun.position.set(42, 72, 34);
    this.sun.shadow.camera.near = 1;
    this.sun.shadow.camera.far = 220;
    const d = 95;
    this.sun.shadow.camera.left = -d;
    this.sun.shadow.camera.right = d;
    this.sun.shadow.camera.top = d;
    this.sun.shadow.camera.bottom = -d;
    this.scene.add(this.sun);

    this._skyMesh = new THREE.Mesh(
      new THREE.SphereGeometry(260, 18, 12),
      new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.BackSide, fog: false, depthWrite: false }),
    );
    this.scene.add(this._skyMesh);

    this._envMaps = new Set();
    this._applyBiomeRealism(BIOME_DEFS.tech_bastion);

    // Context loss handlers
    this._handleContextLost = (e) => {
      e.preventDefault();
      this._contextLost = true;
      this._onContextLostCb?.(e);
    };
    this._handleContextRestored = (e) => {
      this._contextLost = false;
      this._onContextRestoredCb?.(e);
    };
    this.renderer.domElement.addEventListener('webglcontextlost', this._handleContextLost);
    this.renderer.domElement.addEventListener('webglcontextrestored', this._handleContextRestored);

    // Pre-allocated pool of 8 dynamic PointLights kept in scene at intensity=0 when idle
    this._pointLightPool = [];
    for (let i = 0; i < 8; i++) {
      const l = new THREE.PointLight(0xffffff, 0, 16, 2);
      this.scene.add(l);
      this._pointLightPool.push(l);
    }

    // 5 First-Person Viewmodels attached to camera
    this._vmRoot = new THREE.Group();
    this._vmRoot.position.set(0.3, -0.25, -0.52);
    this.camera.add(this._vmRoot);

    this._viewmodels = new Map();
    for (const id of ['gauntlet', 'pistol', 'shotgun', 'chaingun', 'rocket']) {
      const vm = makeWeaponViewmodel(id);
      vm.group.visible = id === 'pistol';
      this._vmRoot.add(vm.group);
      this._viewmodels.set(id, vm);
    }

    this._muzzleMesh = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.11, 0),
      new THREE.MeshBasicMaterial({ color: '#fde047', transparent: true, opacity: 0.9 }),
    );
    this._muzzleMesh.visible = false;
    this._vmRoot.add(this._muzzleMesh);

    // Pools & Entity Maps
    this._sectorGroup = null;
    this._sectorGrid = null;
    this._sectorElevation = null;
    this._sectorCellSize = CELL_SIZE;
    this._currentBiomeId = 'tech_bastion';
    this._enemyMeshes = new Map();
    this._projectileMeshes = new Map();
    this._pickupMeshes = new Map();
    this._barrelMeshes = new Map();
    this._jumpPadMeshes = [];
    this._portalObj = null;
    this._portalWasUnlocked = false;

    this._sparkPool = [];
    this._ringPool = [];
    this._tracerPool = [];
    this._flashLights = [];
    this._pendingHits = new Set();
    this._pendingTelegraphs = new Set();
    this._initVfxPools();

    // Runtime animation state
    this._elapsed = 0;
    this._activeSlot = 2;
    this._recoil = 0;
    this._switchDrop = 0;
    this._muzzleTimer = 0;
    this._rotarySpin = 0;
    this._bobPhase = 0;
    this._prevPlayerX = null;
    this._prevPlayerZ = null;
    this._activeEnemyCount = 0;
    this._activeProjectileCount = 0;
  }

  _initVfxPools() {
    this._sparkGeo = new THREE.BoxGeometry(0.24, 0.24, 0.24);
    this._ringGeo = new THREE.RingGeometry(0.45, 0.95, 24);
    this._tracerGeo = new THREE.BoxGeometry(0.06, 0.06, 1);

    for (let i = 0; i < 80; i++) {
      const m = new THREE.Mesh(
        this._sparkGeo,
        new THREE.MeshBasicMaterial({ color: 0xfacc15, transparent: true, opacity: 1 }),
      );
      m.visible = false;
      this.scene.add(m);
      this._sparkPool.push({ mesh: m, vel: new THREE.Vector3(), life: 0, maxLife: 1, gravity: 28, active: false });
    }

    for (let i = 0; i < 20; i++) {
      const m = new THREE.Mesh(
        this._ringGeo,
        new THREE.MeshBasicMaterial({ color: 0xfb923c, side: THREE.DoubleSide, transparent: true, opacity: 0.85 }),
      );
      m.rotation.x = -Math.PI / 2;
      m.visible = false;
      this.scene.add(m);
      this._ringPool.push({ mesh: m, life: 0, maxLife: 1, maxRadius: 6, active: false });
    }

    for (let i = 0; i < 24; i++) {
      const m = new THREE.Mesh(
        this._tracerGeo,
        new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.9 }),
      );
      m.visible = false;
      this.scene.add(m);
      this._tracerPool.push({ mesh: m, life: 0, maxLife: 0.09, active: false });
    }
  }

  _resolveRealismPreset() {
    const level = this.softwareWebGL ? 'low' : getRealism();
    return applyRealism(null, null, level) || REALISM_PRESETS[level] || REALISM_PRESETS.high;
  }

  _applyDrawingBufferSize(width, height, dpr) {
    if (this._appliedWidth === width && this._appliedHeight === height && this._appliedDpr === dpr) return;
    this.renderer.setDrawingBufferSize(width, height, dpr);
    this._appliedWidth = width;
    this._appliedHeight = height;
    this._appliedDpr = dpr;
  }

  _applyBiomeRealism(biome) {
    const preset = this._resolveRealismPreset();
    const deviceDpr = (typeof window !== 'undefined' ? window.devicePixelRatio : 1) || 1;
    const dpr = this.softwareWebGL ? 1 : Math.min(deviceDpr, preset.maxDpr ?? 2);
    this._applyDrawingBufferSize(this._width, this._height, dpr);

    const shadows = !this.softwareWebGL && Boolean(preset.shadows);
    this.renderer.shadowMap.enabled = shadows;
    this.renderer.toneMappingExposure = preset.exposure ?? 1.0;
    if (this.sun && this.sun.shadow) {
      this.sun.castShadow = shadows;
      const shadowSize = preset.shadowSize || 2048;
      if (this.sun.shadow.mapSize.x !== shadowSize || this.sun.shadow.mapSize.y !== shadowSize) {
        this.sun.shadow.mapSize.set(shadowSize, shadowSize);
        if (this.sun.shadow.map) {
          this.sun.shadow.map.dispose();
          this.sun.shadow.map = null;
        }
      }
    }

    if (!this.softwareWebGL && (preset.envIntensity ?? 0) > 0) {
      const envOpts = {
        skyTop: biome.skyTop,
        skyHorizon: biome.skyBot,
        ground: biome.hemiGround,
        sunColor: biome.sunColor,
        intensity: preset.envIntensity,
      };
      const envTex = createProceduralEnvMap(this.renderer, envOpts);
      if (envTex) {
        this.scene.environment = envTex;
        this._envMaps.add(envTex);
      }
    } else {
      this.scene.environment = null;
    }
  }

  _disposeSectorGroup() {
    if (this._sectorGroup) {
      this.scene.remove(this._sectorGroup);
      disposeObjectTree(this._sectorGroup);
      this._sectorGroup = null;
    }
  }

  _clearDynamicEntities() {
    for (const entry of this._enemyMeshes.values()) {
      this.scene.remove(entry.root);
      disposeObjectTree(entry.root);
    }
    this._enemyMeshes.clear();

    for (const mesh of this._projectileMeshes.values()) {
      this.scene.remove(mesh);
      disposeObjectTree(mesh);
    }
    this._projectileMeshes.clear();

    for (const item of this._pickupMeshes.values()) {
      this.scene.remove(item.group);
      disposeObjectTree(item.group);
    }
    this._pickupMeshes.clear();

    for (const item of this._barrelMeshes.values()) {
      this.scene.remove(item.group);
      disposeObjectTree(item.group);
    }
    this._barrelMeshes.clear();

    for (const pad of this._jumpPadMeshes) {
      this.scene.remove(pad.group);
      disposeObjectTree(pad.group);
    }
    this._jumpPadMeshes.length = 0;

    if (this._portalObj) {
      this.scene.remove(this._portalObj.group);
      disposeObjectTree(this._portalObj.group);
      this._portalObj = null;
    }
    this._portalWasUnlocked = false;
    this._flashLights.length = 0;
    this._pendingHits.clear();
    this._pendingTelegraphs.clear();
    this._activeEnemyCount = 0;
    this._activeProjectileCount = 0;
  }

  _getGroundElevation(x, z) {
    if (!this._sectorGrid || !Number.isFinite(x) || !Number.isFinite(z)) return 0;
    const cs = this._sectorCellSize || CELL_SIZE;
    const cx = Math.floor(x / cs);
    const cz = Math.floor(z / cs);
    const rows = this._sectorGrid.length;
    const cols = this._sectorGrid[0]?.length || 0;
    if (cx < 0 || cx >= cols || cz < 0 || cz >= rows) return 0;
    const cell = this._sectorGrid[cz][cx];
    if (cell === GRID_CELL.WALL || cell === GRID_CELL.PILLAR) return 0;
    const raw = this._sectorElevation?.[cz]?.[cx];
    return Number.isFinite(raw) ? raw : 0;
  }

  buildSector(sectorData) {
    if (
      this._disposed ||
      !sectorData ||
      !Array.isArray(sectorData.grid) ||
      sectorData.grid.length === 0 ||
      !Array.isArray(sectorData.grid[0]) ||
      sectorData.grid[0].length === 0
    ) return;

    this._disposeSectorGroup();
    this._clearDynamicEntities();
    this._recoil = 0;
    this._switchDrop = 0;
    this._muzzleTimer = 0;
    this._rotarySpin = 0;

    const biomeId = BIOME_DEFS[sectorData.biomeId] ? sectorData.biomeId : 'tech_bastion';
    const biome = BIOME_DEFS[biomeId];
    this._currentBiomeId = biomeId;

    this.scene.background = new THREE.Color(biome.fogColor);
    this.scene.fog = new THREE.Fog(biome.fogColor, biome.fogNear, biome.fogFar);
    this.hemi.color.set(biome.hemiSky);
    this.hemi.groundColor.set(biome.hemiGround);
    this.sun.color.set(biome.sunColor);

    this._applyBiomeRealism(biome);

    const maxAniso = this.renderer.capabilities?.getMaxAnisotropy?.() || 1;
    const textures = makeBiomeTextures(biome, maxAniso);

    if (this._skyMesh.material.map) this._skyMesh.material.map.dispose();
    this._skyMesh.material.map = textures.skyTex();
    this._skyMesh.material.needsUpdate = true;

    const grid = sectorData.grid;
    const elevation = sectorData.elevation;
    const rows = grid.length;
    const cols = grid[0].length;
    const cs = sectorData.cellSize || CELL_SIZE;
    this._sectorGrid = grid;
    this._sectorElevation = elevation;
    this._sectorCellSize = cs;

    const floorBoxes = [];
    const wallBoxes = [];
    const pillarBoxes = [];
    const deckBoxes = [];
    const trimBoxes = [];
    const ceilingBoxes = [];

    const isWallAt = (cx, cz) => {
      if (cx < 0 || cx >= cols || cz < 0 || cz >= rows) return true;
      return grid[cz][cx] === GRID_CELL.WALL;
    };

    for (let cz = 0; cz < rows; cz++) {
      for (let cx = 0; cx < cols; cx++) {
        const cell = grid[cz][cx];
        const wx = (cx + 0.5) * cs;
        const wz = (cz + 0.5) * cs;

        if (cell === GRID_CELL.WALL) {
          let faceMask = 0;
          if (!isWallAt(cx + 1, cz)) faceMask |= 1;
          if (!isWallAt(cx - 1, cz)) faceMask |= 2;
          if (!isWallAt(cx, cz + 1)) faceMask |= 16;
          if (!isWallAt(cx, cz - 1)) faceMask |= 32;
          faceMask |= 4; // top cap
          if (faceMask > 0) {
            wallBoxes.push({ x: wx, y: WALL_HEIGHT * 0.5, z: wz, w: cs, h: WALL_HEIGHT, d: cs, uvScale: 1 / WALL_HEIGHT, faces: faceMask });

            // Neon trim along visible wall faces
            const trimOffset = cs * 0.5 + 0.03;
            if (faceMask & 1) {
              trimBoxes.push({ x: wx + trimOffset, y: 0.2, z: wz, w: 0.08, h: 0.16, d: cs * 0.94, faces: 63 });
              trimBoxes.push({ x: wx + trimOffset, y: WALL_HEIGHT - 0.3, z: wz, w: 0.08, h: 0.14, d: cs * 0.94, faces: 63 });
            }
            if (faceMask & 2) {
              trimBoxes.push({ x: wx - trimOffset, y: 0.2, z: wz, w: 0.08, h: 0.16, d: cs * 0.94, faces: 63 });
              trimBoxes.push({ x: wx - trimOffset, y: WALL_HEIGHT - 0.3, z: wz, w: 0.08, h: 0.14, d: cs * 0.94, faces: 63 });
            }
            if (faceMask & 16) {
              trimBoxes.push({ x: wx, y: 0.2, z: wz + trimOffset, w: cs * 0.94, h: 0.16, d: 0.08, faces: 63 });
              trimBoxes.push({ x: wx, y: WALL_HEIGHT - 0.3, z: wz + trimOffset, w: cs * 0.94, h: 0.14, d: 0.08, faces: 63 });
            }
            if (faceMask & 32) {
              trimBoxes.push({ x: wx, y: 0.2, z: wz - trimOffset, w: cs * 0.94, h: 0.16, d: 0.08, faces: 63 });
              trimBoxes.push({ x: wx, y: WALL_HEIGHT - 0.3, z: wz - trimOffset, w: cs * 0.94, h: 0.14, d: 0.08, faces: 63 });
            }
          }
        } else {
          // Walkable base floor slab
          floorBoxes.push({ x: wx, y: -0.25, z: wz, w: cs, h: 0.5, d: cs, uvScale: 1 / cs, faces: 4 });

          if (cell === GRID_CELL.PILLAR) {
            pillarBoxes.push({ x: wx, y: PILLAR_HEIGHT * 0.5, z: wz, w: cs * 0.86, h: PILLAR_HEIGHT, d: cs * 0.86, uvScale: 1 / 2.4, faces: 1 | 2 | 4 | 16 | 32 });
            trimBoxes.push({ x: wx, y: PILLAR_HEIGHT - 0.06, z: wz, w: cs * 0.88, h: 0.1, d: cs * 0.88, faces: 1 | 2 | 16 | 32 });
          } else if (cell === GRID_CELL.RAMP) {
            const rawElev = elevation?.[cz]?.[cx];
            const topY = Number.isFinite(rawElev) && rawElev > 0 ? rawElev : RAMP_ELEVATION;
            deckBoxes.push({ x: wx, y: topY * 0.5, z: wz, w: cs, h: topY, d: cs, uvScale: 1 / cs, faces: 1 | 2 | 4 | 16 | 32 });
            trimBoxes.push({ x: wx, y: topY - 0.05, z: wz, w: cs * 1.01, h: 0.08, d: cs * 1.01, faces: 1 | 2 | 16 | 32 });
          }

          // Skylight ceiling truss beams on alternating grid lines so sky dome remains visible
          if (cx % 3 === 0) {
            ceilingBoxes.push({ x: wx, y: WALL_HEIGHT + 0.35, z: wz, w: 0.65, h: 0.55, d: cs, uvScale: 1 / cs, faces: 1 | 2 | 8 | 16 | 32 });
          }
          if (cz % 3 === 0) {
            ceilingBoxes.push({ x: wx, y: WALL_HEIGHT + 0.35, z: wz, w: cs, h: 0.55, d: 0.65, uvScale: 1 / cs, faces: 1 | 2 | 8 | 16 | 32 });
          }
        }
      }
    }

    const group = new THREE.Group();
    const addBatch = (boxes, createMaterial, castShadow = false) => {
      const geo = mergeBoxBatch(boxes);
      if (!geo) return;
      const material = createMaterial();
      const mesh = new THREE.Mesh(geo, material);
      mesh.castShadow = castShadow && !this.softwareWebGL;
      mesh.receiveShadow = !this.softwareWebGL;
      group.add(mesh);
    };

    addBatch(floorBoxes, () => new THREE.MeshStandardMaterial({ map: textures.floorTex(), roughness: 0.68, metalness: 0.2 }), false);
    addBatch(wallBoxes, () => new THREE.MeshStandardMaterial({ map: textures.wallTex(), roughness: 0.52, metalness: 0.32 }), true);
    addBatch(pillarBoxes, () => new THREE.MeshStandardMaterial({ map: textures.pillarTex(), roughness: 0.48, metalness: 0.38 }), true);
    addBatch(deckBoxes, () => new THREE.MeshStandardMaterial({ map: textures.deckTex(), roughness: 0.55, metalness: 0.3 }), true);
    addBatch(trimBoxes, () => new THREE.MeshStandardMaterial({
      color: biome.trimColor,
      emissive: biome.trimColor,
      emissiveIntensity: biome.emissiveIntensity ?? 0.8,
      roughness: 0.25,
    }), false);
    addBatch(ceilingBoxes, () => new THREE.MeshStandardMaterial({ map: textures.ceilingTex(), roughness: 0.65, metalness: 0.35 }), false);

    this.scene.add(group);
    this._sectorGroup = group;

    // Position sun centered over sector
    const midX = (cols * cs) * 0.5;
    const midZ = (rows * cs) * 0.5;
    this.sun.target.position.set(midX, 0, midZ);
    this.sun.position.set(midX + 36, 74, midZ + 28);
    if (!this.sun.target.parent) this.scene.add(this.sun.target);

    if (sectorData.spawn && Number.isFinite(sectorData.spawn.x) && Number.isFinite(sectorData.spawn.z)) {
      this._prevPlayerX = sectorData.spawn.x;
      this._prevPlayerZ = sectorData.spawn.z;
    }

    // Seed initial static jump pads & portal so sector renders cleanly even before first sync()
    this._syncJumpPads(sectorData.jumpPads);
    this._syncPortal(sectorData.portal ? { ...sectorData.portal, unlocked: false } : null);
  }

  _spawnSparks(x, y, z, color = '#facc15', count = 10, speed = 11) {
    if (getJuiceMultiplier() <= 0 || !Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) return;
    let spawned = 0;
    for (let i = 0; i < this._sparkPool.length && spawned < count; i++) {
      const p = this._sparkPool[i];
      if (p.active) continue;
      p.active = true;
      p.mesh.visible = true;
      p.mesh.position.set(x, y, z);
      p.mesh.material.color.set(color);
      p.mesh.material.opacity = 1;
      p.mesh.scale.setScalar(0.8 + Math.random() * 0.7);
      const a = Math.random() * Math.PI * 2;
      const spd = speed * (0.4 + Math.random() * 0.75);
      p.vel.set(Math.cos(a) * spd, 3 + Math.random() * speed * 0.65, Math.sin(a) * spd);
      p.life = 0.28 + Math.random() * 0.22;
      p.maxLife = p.life;
      spawned++;
    }
  }

  _spawnRing(x, y, z, color = '#fb923c', maxRadius = 6.5, dur = 0.38) {
    if (getJuiceMultiplier() <= 0 || !Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) return;
    for (let i = 0; i < this._ringPool.length; i++) {
      const r = this._ringPool[i];
      if (r.active) continue;
      r.active = true;
      r.mesh.visible = true;
      r.mesh.position.set(x, y + 0.18, z);
      r.mesh.material.color.set(color);
      r.mesh.material.opacity = 0.88;
      r.mesh.scale.set(1, 1, 1);
      r.maxRadius = maxRadius;
      r.life = dur;
      r.maxLife = dur;
      return;
    }
  }

  _spawnTracer(x1, y1, z1, x2, y2, z2, color = '#38bdf8') {
    if (!Number.isFinite(x1) || !Number.isFinite(y1) || !Number.isFinite(z1) ||
        !Number.isFinite(x2) || !Number.isFinite(y2) || !Number.isFinite(z2)) return;
    for (let i = 0; i < this._tracerPool.length; i++) {
      const tr = this._tracerPool[i];
      if (tr.active) continue;
      const dx = x2 - x1;
      const dy = y2 - y1;
      const dz = z2 - z1;
      const dist = Math.hypot(dx, dy, dz);
      if (dist < 0.05) return;
      tr.active = true;
      tr.mesh.visible = true;
      tr.mesh.position.set((x1 + x2) * 0.5, (y1 + y2) * 0.5, (z1 + z2) * 0.5);
      tr.mesh.scale.set(1, 1, dist);
      tr.mesh.lookAt(x2, y2, z2);
      tr.mesh.material.color.set(color);
      tr.mesh.material.opacity = 0.9;
      tr.life = 0.09;
      tr.maxLife = 0.09;
      return;
    }
  }

  _pushFlashLight(x, y, z, color = '#fb923c', intensity = 4.5, dur = 0.22) {
    if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) return;
    if (this._flashLights.length >= 6) this._flashLights.shift();
    this._flashLights.push({ x, y, z, color, intensity, life: dur, maxLife: dur });
  }

  _updateVfx(dt) {
    for (let i = 0; i < this._sparkPool.length; i++) {
      const p = this._sparkPool[i];
      if (!p.active) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        p.mesh.visible = false;
        continue;
      }
      p.vel.y -= p.gravity * dt;
      p.mesh.position.addScaledVector(p.vel, dt);
      p.mesh.rotation.x += dt * 9;
      p.mesh.rotation.y += dt * 7;
      const k = Math.max(0.01, p.life / p.maxLife);
      p.mesh.scale.setScalar(k);
      p.mesh.material.opacity = k;
    }

    for (let i = 0; i < this._ringPool.length; i++) {
      const r = this._ringPool[i];
      if (!r.active) continue;
      r.life -= dt;
      if (r.life <= 0) {
        r.active = false;
        r.mesh.visible = false;
        continue;
      }
      const p = 1 - r.life / r.maxLife;
      const s = 1 + p * r.maxRadius;
      r.mesh.scale.set(s, s, 1);
      r.mesh.material.opacity = (1 - p) * 0.85;
    }

    for (let i = 0; i < this._tracerPool.length; i++) {
      const tr = this._tracerPool[i];
      if (!tr.active) continue;
      tr.life -= dt;
      if (tr.life <= 0) {
        tr.active = false;
        tr.mesh.visible = false;
        continue;
      }
      tr.mesh.material.opacity = (tr.life / tr.maxLife) * 0.9;
    }

    for (let i = this._flashLights.length - 1; i >= 0; i--) {
      this._flashLights[i].life -= dt;
      if (this._flashLights[i].life <= 0) {
        this._flashLights.splice(i, 1);
      }
    }
  }

  _syncJumpPads(jumpPads) {
    if (!Array.isArray(jumpPads)) return;
    const valid = jumpPads.filter((p) => p && Number.isFinite(p.x) && Number.isFinite(p.z));
    if (this._jumpPadMeshes.length === valid.length) {
      for (let i = 0; i < valid.length; i++) {
        const p = valid[i];
        const obj = this._jumpPadMeshes[i];
        const py = Number.isFinite(p.y) ? p.y : 0;
        const vx = Number.isFinite(p.vx) ? p.vx : 0;
        const vz = Number.isFinite(p.vz) ? p.vz : 0;
        obj.group.position.set(p.x, py, p.z);
        obj.chevron.rotation.y = Math.atan2(vx, vz);
      }
      return;
    }
    for (const old of this._jumpPadMeshes) {
      this.scene.remove(old.group);
      disposeObjectTree(old.group);
    }
    this._jumpPadMeshes.length = 0;

    for (let i = 0; i < valid.length; i++) {
      const p = valid[i];
      const py = Number.isFinite(p.y) ? p.y : 0;
      const vx = Number.isFinite(p.vx) ? p.vx : 0;
      const vz = Number.isFinite(p.vz) ? p.vz : 0;
      const g = new THREE.Group();
      const base = new THREE.Mesh(
        new THREE.CylinderGeometry(1.35, 1.5, 0.16, 8),
        new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.4, metalness: 0.6 }),
      );
      base.position.y = 0.08;
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(1.15, 0.09, 6, 16),
        new THREE.MeshStandardMaterial({ color: '#22d3ee', emissive: '#22d3ee', emissiveIntensity: 0.95 }),
      );
      ring.rotation.x = Math.PI / 2;
      ring.position.y = 0.2;
      const chevron = new THREE.Mesh(
        new THREE.ConeGeometry(0.42, 0.85, 4),
        new THREE.MeshStandardMaterial({ color: '#fde047', emissive: '#fde047', emissiveIntensity: 0.9 }),
      );
      chevron.rotation.x = Math.PI / 2;
      chevron.position.y = 0.28;
      const arrowHolder = new THREE.Group();
      arrowHolder.add(chevron);
      arrowHolder.rotation.y = Math.atan2(vx, vz);

      g.add(base, ring, arrowHolder);
      g.position.set(p.x, py, p.z);
      this.scene.add(g);
      this._jumpPadMeshes.push({ group: g, ring, chevron: arrowHolder });
    }
  }

  _syncPortal(portal) {
    if (!portal || !Number.isFinite(portal.x) || !Number.isFinite(portal.z)) return;
    if (!this._portalObj) {
      const g = new THREE.Group();
      const pillarMat = new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.4, metalness: 0.6 });
      const ringMat = new THREE.MeshStandardMaterial({
        color: '#f59e0b',
        emissive: '#f59e0b',
        emissiveIntensity: 0.35,
        roughness: 0.25,
      });
      const vortexMat = new THREE.MeshBasicMaterial({
        color: '#f59e0b',
        transparent: true,
        opacity: 0.28,
        side: THREE.DoubleSide,
      });

      const plinth = new THREE.Mesh(new THREE.CylinderGeometry(2.1, 2.4, 0.28, 12), pillarMat);
      plinth.position.y = 0.14;
      const pL = new THREE.Mesh(new THREE.BoxGeometry(0.55, 4.2, 0.65), pillarMat);
      pL.position.set(-1.65, 2.1, 0);
      const pR = new THREE.Mesh(new THREE.BoxGeometry(0.55, 4.2, 0.65), pillarMat);
      pR.position.set(1.65, 2.1, 0);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(1.45, 0.14, 8, 24), ringMat);
      ring.position.y = 2.25;
      const vortex = new THREE.Mesh(new THREE.CircleGeometry(1.32, 20), vortexMat);
      vortex.position.y = 2.25;

      g.add(plinth, pL, pR, ring, vortex);
      this.scene.add(g);
      this._portalObj = { group: g, ring, vortex, ringMat, vortexMat };
    }

    const py = Number.isFinite(portal.y) ? portal.y : 0;
    this._portalObj.group.position.set(portal.x, py, portal.z);
    const unlocked = Boolean(portal.unlocked);
    if (unlocked !== this._portalWasUnlocked) {
      this._portalWasUnlocked = unlocked;
      if (unlocked) {
        this._spawnRing(portal.x, py + 0.2, portal.z, '#22d3ee', 8, 0.55);
      }
    }

    if (unlocked) {
      this._portalObj.ringMat.color.set('#22d3ee');
      this._portalObj.ringMat.emissive.set('#22d3ee');
      this._portalObj.ringMat.emissiveIntensity = 1.35 + Math.sin(this._elapsed * 6) * 0.25;
      this._portalObj.vortexMat.color.set('#34d399');
      this._portalObj.vortexMat.opacity = 0.78 + Math.sin(this._elapsed * 8) * 0.12;
      this._portalObj.ring.rotation.z += 0.04;
      this._portalObj.vortex.rotation.z -= 0.06;
    } else {
      this._portalObj.ringMat.color.set('#f59e0b');
      this._portalObj.ringMat.emissive.set('#92400e');
      this._portalObj.ringMat.emissiveIntensity = 0.35;
      this._portalObj.vortexMat.color.set('#475569');
      this._portalObj.vortexMat.opacity = 0.24;
    }
  }

  _processEvents(events, player) {
    if (!Array.isArray(events) || events.length === 0) return;
    const camPos = this.camera.position;
    const forward = new THREE.Vector3(0, 0, -1).applyEuler(this.camera.rotation);
    const muzzleWorld = camPos.clone().addScaledVector(forward, 0.9).add(new THREE.Vector3(0, -0.18, 0));

    for (let i = 0; i < events.length; i++) {
      const ev = events[i];
      if (!ev || typeof ev !== 'object') continue;

      switch (ev.type) {
        case 'shoot': {
          const wDef = getWeapon(ev.weaponId ?? ev.slot ?? this._activeSlot);
          const wId = wDef ? wDef.id : 'pistol';
          this._recoil = wId === 'rocket' ? 1.0 : wId === 'shotgun' ? 0.88 : wId === 'gauntlet' ? 0.95 : wId === 'chaingun' ? 0.42 : 0.55;
          this._muzzleTimer = wId === 'gauntlet' ? 0.08 : 0.065;
          this._muzzleMesh.material.color.set(wDef?.accent || '#fde047');
          if (wId === 'chaingun') this._rotarySpin = Math.max(this._rotarySpin, 26);

          const trauma = wId === 'rocket' ? 0.22 : wId === 'shotgun' ? 0.18 : wId === 'gauntlet' ? 0.1 : wId === 'chaingun' ? 0.05 : 0.07;
          this.camJuice.addTrauma(trauma);
          this._pushFlashLight(muzzleWorld.x, muzzleWorld.y, muzzleWorld.z, wDef?.color || '#38bdf8', 3.4, 0.09);

          if (wId !== 'gauntlet') {
            const originY = Number.isFinite(ev.y) ? ev.y : muzzleWorld.y;
            const projectHitY = (obj) => {
              if (Number.isFinite(obj?.y2)) return obj.y2;
              if (Number.isFinite(obj?.hitY)) return obj.hitY;
              const dy = Number.isFinite(obj?.dy) ? obj.dy : (Number.isFinite(ev.dy) ? ev.dy : null);
              const dist = Number.isFinite(obj?.hitDist) ? obj.hitDist : (Number.isFinite(ev.hitDist) ? ev.hitDist : null);
              if (dy !== null && dist !== null) {
                return originY + dy * dist;
              }
              return muzzleWorld.y;
            };
            if (Array.isArray(ev.tracers)) {
              for (let t = 0; t < ev.tracers.length; t++) {
                const tr = ev.tracers[t];
                if (!tr) continue;
                const hx = Number.isFinite(tr.x2) ? tr.x2 : tr.hitX;
                const hz = Number.isFinite(tr.z2) ? tr.z2 : tr.hitZ;
                if (Number.isFinite(hx) && Number.isFinite(hz)) {
                  const hy = projectHitY(tr);
                  this._spawnTracer(muzzleWorld.x, muzzleWorld.y, muzzleWorld.z, hx, hy, hz, wDef?.accent || '#38bdf8');
                  this._spawnSparks(hx, hy, hz, wDef?.color || '#38bdf8', 4, 7);
                }
              }
            } else if (Number.isFinite(ev.hitX) && Number.isFinite(ev.hitZ)) {
              const hy = projectHitY(ev);
              this._spawnTracer(muzzleWorld.x, muzzleWorld.y, muzzleWorld.z, ev.hitX, hy, ev.hitZ, wDef?.accent || '#38bdf8');
              this._spawnSparks(ev.hitX, hy, ev.hitZ, wDef?.color || '#38bdf8', 5, 8);
            }
          }
          break;
        }
        case 'hit': {
          if (ev.enemyId != null) {
            this._pendingHits.add(ev.enemyId);
          }
          if (Number.isFinite(ev.x) && Number.isFinite(ev.z)) {
            const ey = Number.isFinite(ev.y) ? ev.y : 1.4;
            this._spawnSparks(ev.x, ey, ev.z, ev.isExplosion ? '#fb923c' : '#fde047', ev.isExplosion ? 16 : 6, 11);
          }
          if (ev.isExplosion && Number.isFinite(ev.x) && Number.isFinite(ev.z)) {
            const ringY = Number.isFinite(ev.y) ? ev.y : 0.2;
            const flashY = Number.isFinite(ev.y) ? ev.y : 1;
            this._spawnRing(ev.x, ringY, ev.z, '#f43f5e', ev.radius || 6.2, 0.36);
            this._pushFlashLight(ev.x, flashY + 0.8, ev.z, '#fb923c', 6.0, 0.24);
            this.camJuice.impact({ trauma: 0.35, fov: 2.5, stop: 0.02 });
          }
          break;
        }
        case 'kill': {
          if (Number.isFinite(ev.x) && Number.isFinite(ev.z)) {
            const def = ENEMY_DEFS[ev.enemyType];
            const col = def?.accent || '#f43f5e';
            const ey = Number.isFinite(ev.y) ? ev.y : 0;
            const ringY = Number.isFinite(ev.y) ? ev.y : 0.1;
            this._spawnSparks(ev.x, ey + 1.2, ev.z, col, ev.isBoss ? 28 : 14, ev.isBoss ? 16 : 12);
            this._spawnRing(ev.x, ringY, ev.z, col, ev.isBoss ? 10 : 4.2, ev.isBoss ? 0.55 : 0.34);
          }
          if (ev.isBoss) {
            this.camJuice.impact({ trauma: 0.6, fov: 5, stop: 0.05 });
          } else if (ev.isGlory || ev.weaponId === 'gauntlet') {
            this.camJuice.impact({ trauma: 0.22, fov: 3, stop: 0.03 });
          }
          break;
        }
        case 'barrel':
        case 'explosion': {
          if (Number.isFinite(ev.x) && Number.isFinite(ev.z)) {
            const ey = Number.isFinite(ev.y) ? ev.y : 0;
            const ringY = Number.isFinite(ev.y) ? ev.y : 0.1;
            this._spawnSparks(ev.x, ey + 1.0, ev.z, '#fb923c', 22, 16);
            this._spawnRing(ev.x, ringY, ev.z, '#ef4444', ev.radius || BARREL_DEF.explosionRadius, 0.42);
            this._pushFlashLight(ev.x, ey + 1.2, ev.z, '#fb923c', 7.0, 0.28);
          }
          this.camJuice.impact({ trauma: 0.45, fov: 3.5, stop: 0.025 });
          break;
        }
        case 'telegraph':
        case 'enemy_telegraph': {
          if (ev.enemyId != null) {
            this._pendingTelegraphs.add(ev.enemyId);
          }
          break;
        }
        case 'pickup':
        case 'key': {
          if (Number.isFinite(ev.x) && Number.isFinite(ev.z)) {
            const pDef = PICKUP_DEFS[ev.pickupType || ev.id];
            const ey = Number.isFinite(ev.y) ? ev.y : 0;
            const ringY = Number.isFinite(ev.y) ? ev.y : 0.1;
            this._spawnSparks(ev.x, ey + 0.8, ev.z, pDef?.color || '#38bdf8', 10, 9);
            if (ev.type === 'key' || String(ev.pickupType || '').startsWith('orb_')) {
              this._spawnRing(ev.x, ringY, ev.z, pDef?.color || '#fde047', 4.5, 0.4);
            }
          }
          break;
        }
        case 'damage': {
          this.camJuice.impact({ trauma: 0.42, fov: -3, stop: 0.025 });
          break;
        }
        case 'dash': {
          this.camJuice.fovKick(6.5);
          if (player && Number.isFinite(player.x) && Number.isFinite(player.z)) {
            const py = Number.isFinite(player.y) ? player.y : 0.1;
            this._spawnRing(player.x, py, player.z, '#22d3ee', 3.2, 0.26);
          }
          break;
        }
        case 'jump':
        case 'jump_pad': {
          if (player && Number.isFinite(player.x) && Number.isFinite(player.z)) {
            const py = Number.isFinite(player.y) ? player.y : 0.1;
            const isPad = Boolean(ev.viaPad || ev.isPad || ev.isJumpPad || ev.pad || ev.type === 'jump_pad');
            this._spawnRing(player.x, py, player.z, isPad ? '#22d3ee' : '#cbd5e1', 3.0, 0.28);
          }
          break;
        }
        case 'boss_phase': {
          this.camJuice.addTrauma(0.38);
          break;
        }
        case 'portal': {
          if (ev.action !== 'unlock' && Number.isFinite(ev.x) && Number.isFinite(ev.z)) {
            const ey = Number.isFinite(ev.y) ? ev.y : 0.2;
            this._spawnRing(ev.x, ey, ev.z, '#34d399', 8.5, 0.5);
          }
          break;
        }
        case 'boss_spawn': {
          this.camJuice.addTrauma(0.5);
          if (Number.isFinite(ev.x) && Number.isFinite(ev.z)) {
            const ey = Number.isFinite(ev.y) ? ev.y : 0.1;
            this._spawnRing(ev.x, ey, ev.z, '#f43f5e', 11, 0.6);
            this._pushFlashLight(ev.x, 3, ev.z, '#f43f5e', 6.5, 0.5);
          }
          break;
        }
        default:
          break;
      }
    }
  }

  _syncEnemies(snapshot, dt) {
    const list = [];
    const seenIds = new Set();
    if (Array.isArray(snapshot.enemies)) {
      for (let i = 0; i < snapshot.enemies.length; i++) {
        const e = snapshot.enemies[i];
        if (!e || e.hp <= 0 || e.alive === false || e.state === 'dead' || !Number.isFinite(e.x) || !Number.isFinite(e.z)) continue;
        const id = e.id ?? `enemy_${i}`;
        seenIds.add(id);
        list.push({ e, id });
      }
    }
    if (snapshot.boss && snapshot.boss.hp > 0 && snapshot.boss.alive !== false &&
        Number.isFinite(snapshot.boss.x) && Number.isFinite(snapshot.boss.z)) {
      const bId = snapshot.boss.id ?? 'sector_boss';
      if (!seenIds.has(bId)) {
        seenIds.add(bId);
        list.push({ e: snapshot.boss, id: bId });
      }
    }

    this._activeEnemyCount = list.length;

    // Remove dead/gone enemies
    for (const [id, entry] of this._enemyMeshes) {
      if (!seenIds.has(id)) {
        this.scene.remove(entry.root);
        disposeObjectTree(entry.root);
        this._enemyMeshes.delete(id);
      }
    }

    const juiceOn = getJuiceMultiplier() > 0;
    for (let i = 0; i < list.length; i++) {
      const { e, id } = list[i];
      const type = e.type || 'trooper';
      const def = ENEMY_DEFS[type] || ENEMY_DEFS.trooper;
      const isElite = Boolean(e.isElite);
      let entry = this._enemyMeshes.get(id);
      if (!entry || entry.type !== type || entry.isElite !== isElite) {
        if (entry) {
          this.scene.remove(entry.root);
          disposeObjectTree(entry.root);
        }
        entry = makeEnemyVisual(type, isElite);
        entry.type = type;
        entry.isElite = isElite;
        this.scene.add(entry.root);
        this._enemyMeshes.set(id, entry);
      }

      const hasSimY = Number.isFinite(e.y);
      const baseY = hasSimY ? e.y : (def.flying ? def.hoverHeight : 0);
      const bobSeed = Number.isFinite(e.id) ? e.id : i;
      const hoverBob = (def.flying && !hasSimY) ? Math.sin(this._elapsed * 3.4 + bobSeed) * 0.22 : 0;
      const rootY = baseY + hoverBob;
      entry.root.position.set(e.x, rootY, e.z);
      entry.root.rotation.y = Number.isFinite(e.yaw) ? e.yaw : 0;

      if (def.flying) {
        const groundY = this._sectorGrid ? this._getGroundElevation(e.x, e.z) : Math.max(0, baseY - def.hoverHeight);
        entry.telegraphRing.position.y = (groundY + 0.08) - rootY;
      } else {
        entry.telegraphRing.position.y = 0.08;
      }

      if (entry.spinPart) {
        entry.spinPart.rotation.z += dt * 2.4;
      }
      if (entry.eliteCrown) {
        entry.eliteCrown.rotation.z += dt * 3.0;
      }
      if (entry.shieldMesh) {
        entry.shieldMesh.visible = Boolean(e.shieldActive ?? e.shielded);
        if (entry.shieldMesh.visible) {
          entry.shieldMesh.rotation.y += dt * 1.4;
        }
      }

      if (this._pendingHits.has(id) || (e.hitFlash ?? 0) > 0) {
        entry.flashTimer = Math.max(entry.flashTimer, 0.075);
      }
      if (this._pendingTelegraphs.has(id)) {
        entry.telegraphTimer = Math.max(entry.telegraphTimer, 0.45);
      }
      if (entry.flashTimer > 0) {
        entry.flashTimer = Math.max(0, entry.flashTimer - dt);
      }
      if (entry.telegraphTimer > 0) {
        entry.telegraphTimer = Math.max(0, entry.telegraphTimer - dt);
      }

      const isTelegraph = e.state === 'telegraph' || (e.telegraph ?? 0) > 0 || entry.telegraphTimer > 0;
      entry.telegraphRing.visible = isTelegraph;
      if (isTelegraph) {
        const pulse = 1 + Math.sin(this._elapsed * 22) * 0.14;
        entry.telegraphRing.scale.set(pulse, pulse, 1);
      }

      if (entry.flashTimer > 0 && juiceOn) {
        entry.bodyMat.emissive.setHex(0xffffff);
        entry.bodyMat.emissiveIntensity = 1.25;
        entry.accentMat.emissiveIntensity = 1.8;
      } else {
        entry.bodyMat.emissive.copy(entry.baseBodyEmissive);
        entry.bodyMat.emissiveIntensity = isTelegraph ? 0.55 : entry.baseEmissiveIntensity;
        entry.accentMat.emissiveIntensity = isTelegraph ? 1.75 : 0.9;
      }
    }
    this._pendingHits.clear();
    this._pendingTelegraphs.clear();
  }

  _syncProjectiles(projectiles, dt) {
    const activeIds = new Set();
    const list = Array.isArray(projectiles) ? projectiles : [];
    this._activeProjectileCount = list.length;

    for (let i = 0; i < list.length; i++) {
      const p = list[i];
      if (!p || !Number.isFinite(p.x) || !Number.isFinite(p.z)) continue;
      const id = p.id ?? `proj_${i}`;
      activeIds.add(id);

      let mesh = this._projectileMeshes.get(id);
      const isRocket = p.weaponId === 'rocket' || p.type === 'rocket';
      const isEnemy = Boolean(p.isEnemy || p.owner === 'enemy');
      const col = p.color || (isRocket ? '#f43f5e' : isEnemy ? '#fb923c' : '#38bdf8');
      const radius = Number.isFinite(p.radius) && p.radius > 0 ? p.radius : (isRocket ? 0.35 : 0.26);

      if (!mesh) {
        if (isRocket) {
          const g = new THREE.Group();
          const body = new THREE.Mesh(
            new THREE.CylinderGeometry(radius * 0.65, radius * 0.65, radius * 2.6, 8),
            new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.3, metalness: 0.6 }),
          );
          body.rotation.x = Math.PI / 2;
          const tip = new THREE.Mesh(
            new THREE.ConeGeometry(radius * 0.72, radius * 1.1, 8),
            new THREE.MeshBasicMaterial({ color: col }),
          );
          tip.rotation.x = Math.PI / 2;
          tip.position.z = radius * 1.7;
          const thruster = new THREE.Mesh(
            new THREE.OctahedronGeometry(radius * 0.75, 0),
            new THREE.MeshBasicMaterial({ color: '#fde047' }),
          );
          thruster.position.z = -radius * 1.4;
          g.add(body, tip, thruster);
          mesh = g;
        } else {
          const g = new THREE.Group();
          const core = new THREE.Mesh(
            new THREE.OctahedronGeometry(radius, 0),
            new THREE.MeshBasicMaterial({ color: col }),
          );
          const halo = new THREE.Mesh(
            new THREE.SphereGeometry(radius * 1.35, 8, 8),
            new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.35 }),
          );
          g.add(core, halo);
          mesh = g;
        }
        this.scene.add(mesh);
        this._projectileMeshes.set(id, mesh);
      }

      const py = Number.isFinite(p.y) ? p.y : 1.4;
      mesh.position.set(p.x, py, p.z);
      const vx = Number.isFinite(p.vx) ? p.vx : 0;
      const vy = Number.isFinite(p.vy) ? p.vy : 0;
      const vz = Number.isFinite(p.vz) ? p.vz : 0;
      if (vx * vx + vy * vy + vz * vz > 0.01) {
        mesh.lookAt(p.x + vx, py + vy, p.z + vz);
      } else {
        mesh.rotation.y += dt * 8;
      }
    }

    for (const [id, mesh] of this._projectileMeshes) {
      if (!activeIds.has(id)) {
        this.scene.remove(mesh);
        disposeObjectTree(mesh);
        this._projectileMeshes.delete(id);
      }
    }
  }

  _syncPickups(snapshot, dt) {
    const items = [];
    const seen = new Set();

    if (Array.isArray(snapshot.pickups)) {
      for (let i = 0; i < snapshot.pickups.length; i++) {
        const p = snapshot.pickups[i];
        if (!p || p.collected === true || p.active === false || !Number.isFinite(p.x) || !Number.isFinite(p.z)) continue;
        const type = p.type || p.id || 'stimpack';
        const id = p.id != null && !PICKUP_DEFS[p.id] ? p.id : `${type}_${p.x.toFixed(1)}_${p.z.toFixed(1)}`;
        seen.add(id);
        items.push({ id, type, x: p.x, y: Number.isFinite(p.y) ? p.y : 0, z: p.z });
      }
    }
    if (Array.isArray(snapshot.keys)) {
      for (let i = 0; i < snapshot.keys.length; i++) {
        const k = snapshot.keys[i];
        if (!k || k.collected === true || k.active === false || !Number.isFinite(k.x) || !Number.isFinite(k.z)) continue;
        const type = PICKUP_DEFS[k.id] ? k.id : (k.type || 'key_blue');
        const id = `${type}_${k.x.toFixed(1)}_${k.z.toFixed(1)}`;
        if (seen.has(id)) continue;
        seen.add(id);
        items.push({ id, type, x: k.x, y: Number.isFinite(k.y) ? k.y : 0, z: k.z });
      }
    }

    for (const [id, entry] of this._pickupMeshes) {
      if (!seen.has(id)) {
        this.scene.remove(entry.group);
        disposeObjectTree(entry.group);
        this._pickupMeshes.delete(id);
      }
    }

    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      let entry = this._pickupMeshes.get(it.id);
      if (!entry) {
        entry = makePickupVisual(it.type);
        this.scene.add(entry.group);
        this._pickupMeshes.set(it.id, entry);
      }
      const bob = Math.sin(this._elapsed * 3.0 + i * 0.9) * 0.16;
      entry.group.position.set(it.x, it.y + 0.65 + bob, it.z);
      entry.group.rotation.y += dt * 1.9;
    }
  }

  _syncBarrels(barrels) {
    const list = Array.isArray(barrels) ? barrels : [];
    const seen = new Set();

    for (let i = 0; i < list.length; i++) {
      const b = list[i];
      if (!b || b.exploded || b.detonated || b.alive === false || (Number.isFinite(b.hp) && b.hp <= 0) || !Number.isFinite(b.x) || !Number.isFinite(b.z)) continue;
      const id = b.id ?? `barrel_${i}`;
      seen.add(id);
      let entry = this._barrelMeshes.get(id);
      if (!entry) {
        const g = new THREE.Group();
        const body = new THREE.Mesh(
          new THREE.CylinderGeometry(BARREL_DEF.radius * 0.9, BARREL_DEF.radius * 0.95, BARREL_DEF.height, 12),
          new THREE.MeshStandardMaterial({ color: BARREL_DEF.color, roughness: 0.4, metalness: 0.3 }),
        );
        body.position.y = BARREL_DEF.height * 0.5;
        body.castShadow = !this.softwareWebGL;
        body.receiveShadow = !this.softwareWebGL;

        const band = new THREE.Mesh(
          new THREE.CylinderGeometry(BARREL_DEF.radius * 0.96, BARREL_DEF.radius * 0.96, 0.28, 12),
          new THREE.MeshStandardMaterial({ color: BARREL_DEF.accent, emissive: BARREL_DEF.accent, emissiveIntensity: 0.4 }),
        );
        band.position.y = BARREL_DEF.height * 0.5;

        const capMat = new THREE.MeshStandardMaterial({
          color: BARREL_DEF.accent,
          emissive: '#ef4444',
          emissiveIntensity: 0.6,
        });
        const cap = new THREE.Mesh(new THREE.CylinderGeometry(BARREL_DEF.radius * 0.65, BARREL_DEF.radius * 0.65, 0.14, 10), capMat);
        cap.position.y = BARREL_DEF.height + 0.04;

        g.add(body, band, cap);
        this.scene.add(g);
        entry = { group: g, capMat };
        this._barrelMeshes.set(id, entry);
      }

      entry.group.position.set(b.x, Number.isFinite(b.y) ? b.y : 0, b.z);
      const damaged = Number.isFinite(b.hp) && b.hp < BARREL_DEF.hp;
      const pulse = 0.5 + 0.5 * Math.sin(this._elapsed * (damaged ? 16 : 5) + i);
      entry.capMat.emissiveIntensity = (damaged ? 1.4 : 0.7) * pulse + 0.25;
    }

    for (const [id, entry] of this._barrelMeshes) {
      if (!seen.has(id)) {
        this.scene.remove(entry.group);
        disposeObjectTree(entry.group);
        this._barrelMeshes.delete(id);
      }
    }
  }

  _syncPointLights(snapshot) {
    let idx = 0;
    const assign = (x, y, z, color, intensity, distance = 16) => {
      if (idx >= this._pointLightPool.length || !Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z) || !Number.isFinite(intensity)) return;
      const l = this._pointLightPool[idx++];
      l.position.set(x, y, z);
      l.color.set(color);
      l.intensity = intensity;
      l.distance = distance;
    };

    for (let i = 0; i < this._flashLights.length; i++) {
      const f = this._flashLights[i];
      const k = Math.max(0, f.life / f.maxLife);
      assign(f.x, f.y, f.z, f.color, f.intensity * k, 18);
    }

    if (snapshot?.portal && Number.isFinite(snapshot.portal.x) && Number.isFinite(snapshot.portal.z)) {
      const p = snapshot.portal;
      assign(
        p.x,
        (Number.isFinite(p.y) ? p.y : 0) + 2.3,
        p.z,
        p.unlocked ? '#22d3ee' : '#f59e0b',
        p.unlocked ? 3.5 : 1.0,
        18,
      );
    }

    if (Array.isArray(snapshot?.projectiles)) {
      for (let i = 0; i < snapshot.projectiles.length && idx < this._pointLightPool.length; i++) {
        const pr = snapshot.projectiles[i];
        if (!pr || !Number.isFinite(pr.x) || !Number.isFinite(pr.z)) continue;
        assign(pr.x, Number.isFinite(pr.y) ? pr.y : 1.4, pr.z, pr.color || '#fb923c', 1.8, 10);
      }
    }

    while (idx < this._pointLightPool.length) {
      this._pointLightPool[idx++].intensity = 0;
    }
  }

  _updateViewmodel(player, dt) {
    const wDef = getWeapon(player?.activeSlot ?? this._activeSlot) || WEAPONS.pistol;
    if (wDef.slot !== this._activeSlot) {
      this._activeSlot = wDef.slot;
      this._switchDrop = 1.0;
    }

    for (const [id, vm] of this._viewmodels) {
      vm.group.visible = id === wDef.id;
    }

    const px = Number.isFinite(player?.x) ? player.x : 0;
    const pz = Number.isFinite(player?.z) ? player.z : 0;
    let speed = 0;
    if (Number.isFinite(player?.vx) && Number.isFinite(player?.vz)) {
      speed = Math.hypot(player.vx, player.vz);
    } else if (this._prevPlayerX !== null && dt > 0.0001) {
      speed = Math.min(28, Math.hypot(px - this._prevPlayerX, pz - this._prevPlayerZ) / dt);
    }
    this._prevPlayerX = px;
    this._prevPlayerZ = pz;

    if (speed > 0.6) {
      this._bobPhase += dt * (4.5 + Math.min(12, speed) * 0.45);
    }
    const bobFactor = Math.min(1, speed / 12);
    const bobX = Math.cos(this._bobPhase) * 0.018 * bobFactor;
    const bobY = Math.abs(Math.sin(this._bobPhase)) * 0.022 * bobFactor;

    this._recoil = Math.max(0, this._recoil - dt * 5.2);
    this._switchDrop = Math.max(0, this._switchDrop - dt * 6.5);

    const activeVm = this._viewmodels.get(wDef.id);
    if (activeVm) {
      const kickZ = this._recoil * (wDef.id === 'gauntlet' ? -0.24 : 0.14);
      const kickY = this._recoil * 0.03 - this._switchDrop * 0.22;
      const slashX = wDef.id === 'gauntlet' ? -this._recoil * 0.16 : 0;

      this._vmRoot.position.set(0.3 + bobX + slashX, -0.25 - bobY + kickY, -0.52 + kickZ);
      this._vmRoot.rotation.set(
        this._recoil * (wDef.id === 'gauntlet' ? -0.18 : 0.24) - this._switchDrop * 0.45,
        wDef.id === 'gauntlet' ? this._recoil * 0.35 : 0,
        0,
      );

      if (wDef.id === 'chaingun' && activeVm.animTarget) {
        this._rotarySpin = Math.max(0, this._rotarySpin - dt * 16);
        activeVm.animTarget.rotation.z += dt * (1.2 + this._rotarySpin);
      } else if (wDef.id === 'shotgun' && activeVm.animTarget) {
        activeVm.animTarget.position.z = -0.28 + Math.sin(this._recoil * Math.PI) * 0.1;
      } else if (wDef.id === 'pistol' && activeVm.animTarget) {
        activeVm.animTarget.position.z = -0.02 + this._recoil * 0.08;
      } else if (wDef.id === 'rocket' && activeVm.animTarget) {
        activeVm.animTarget.visible = this._recoil < 0.55;
      }

      if (this._muzzleTimer > 0) {
        this._muzzleTimer = Math.max(0, this._muzzleTimer - dt);
        this._muzzleMesh.visible = true;
        this._muzzleMesh.position.copy(activeVm.muzzleOffset);
        const s = 0.8 + Math.random() * 0.7;
        this._muzzleMesh.scale.set(s, s, s * 1.4);
        this._muzzleMesh.rotation.z = Math.random() * Math.PI;
      } else {
        this._muzzleMesh.visible = false;
      }
    }
  }

  sync(snapshot, events = [], dt = 1 / 60) {
    if (this._disposed || !snapshot) return;
    const rawDt = Math.min(0.1, Math.max(0.0001, Number(dt) || 1 / 60));
    this._elapsed += rawDt;

    const player = snapshot.player || {};
    const px = Number.isFinite(player.x) ? player.x : 0;
    const py = Number.isFinite(player.y) ? player.y : 0;
    const pz = Number.isFinite(player.z) ? player.z : 0;
    const eyeY = Number.isFinite(player.eyeY) ? player.eyeY : py + PLAYER_EYE_HEIGHT;

    // 1. Apply authoritative camera pose BEFORE camJuice.update(rawDt) so shake is preserved
    this.camera.position.set(px, eyeY, pz);
    this.camera.rotation.order = 'YXZ';
    this.camera.rotation.y = Number.isFinite(player.yaw) ? player.yaw : 0;
    this.camera.rotation.x = Number.isFinite(player.pitch) ? player.pitch : 0;
    this.camera.rotation.z = 0;

    // Keep sky dome centered on camera
    this._skyMesh.position.copy(this.camera.position);

    // 2. Process frame events into camera juice, flashes, tracers, sparks & rings
    this._processEvents(events, player);
    const scaledDt = this.camJuice.update(rawDt);

    // 3. Update first-person weapon viewmodel
    this._updateViewmodel(player, rawDt);

    // 4. Synchronize dynamic world entities
    this._syncEnemies(snapshot, scaledDt);
    this._syncProjectiles(snapshot.projectiles, scaledDt);
    this._syncPickups(snapshot, rawDt);
    this._syncBarrels(snapshot.barrels);
    if (snapshot.jumpPads) this._syncJumpPads(snapshot.jumpPads);
    if (snapshot.portal) this._syncPortal(snapshot.portal);

    // 5. Update pooled VFX and dynamic PointLights
    this._updateVfx(scaledDt);
    this._syncPointLights(snapshot);
  }

  render() {
    if (this._disposed || this._contextLost) return;
    this.renderer.render(this.scene, this.camera);
  }

  resize(w, h) {
    if (this._disposed) return;
    const width = Math.max(1, Math.floor(Number(w) || 1));
    const height = Math.max(1, Math.floor(Number(h) || 1));
    this._width = width;
    this._height = height;
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();

    const preset = this._resolveRealismPreset();
    const deviceDpr = (typeof window !== 'undefined' ? window.devicePixelRatio : 1) || 1;
    const dpr = this.softwareWebGL ? 1 : Math.min(deviceDpr, preset.maxDpr ?? 2);
    this._applyDrawingBufferSize(width, height, dpr);
  }

  getStats() {
    const info = this.renderer?.info;
    return {
      drawCalls: info?.render?.calls ?? 0,
      triangles: info?.render?.triangles ?? 0,
      geometries: info?.memory?.geometries ?? 0,
      textures: info?.memory?.textures ?? 0,
      programs: info?.programs?.length ?? 0,
      webglMode: this.webglMode,
      rendererType: this.rendererType,
      softwareWebGL: this.softwareWebGL,
      biomeId: this._currentBiomeId,
      activeEnemies: this._activeEnemyCount,
      activeProjectiles: this._activeProjectileCount,
      pooledLights: this._pointLightPool.length,
    };
  }

  dispose() {
    if (this._disposed) return;
    this._disposed = true;

    if (this.renderer?.domElement) {
      this.renderer.domElement.removeEventListener('webglcontextlost', this._handleContextLost);
      this.renderer.domElement.removeEventListener('webglcontextrestored', this._handleContextRestored);
    }

    this._disposeSectorGroup();
    this._clearDynamicEntities();
    this._sectorGrid = null;
    this._sectorElevation = null;

    if (this.sun?.shadow?.map) {
      this.sun.shadow.map.dispose();
      this.sun.shadow.map = null;
    }
    this.sun?.dispose?.();
    this.hemi?.dispose?.();

    for (const vm of this._viewmodels.values()) {
      this._vmRoot.remove(vm.group);
      disposeObjectTree(vm.group);
    }
    this._viewmodels.clear();
    disposeObjectTree(this._muzzleMesh);

    for (const pool of [this._sparkPool, this._ringPool, this._tracerPool]) {
      for (const item of pool) {
        this.scene.remove(item.mesh);
        item.mesh.material?.dispose?.();
      }
      pool.length = 0;
    }
    this._sparkGeo?.dispose?.();
    this._ringGeo?.dispose?.();
    this._tracerGeo?.dispose?.();

    this.scene.remove(this._skyMesh);
    disposeObjectTree(this._skyMesh);

    this.scene.environment = null;
    for (const envTex of this._envMaps) envTex.dispose?.();
    this._envMaps.clear();

    this.renderer?.dispose?.();
  }
}
