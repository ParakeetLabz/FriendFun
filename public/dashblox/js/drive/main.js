// Licensed to Drive (Horizon Drive) — 3D Synthwave Highway Racer for DashBlox (with Online Multiplayer & Social HUD).
import * as THREE from 'three';
import { requireSession, addCoins, awardXp, updateChallengeProgress, recordWorldPlayed, completeStarterStep, checkAutoBadges } from '../auth.js';
import { ruinsSfx } from '../ruins/audio.js';
import { sfx, haptic, hapticPattern, getEffectiveGain } from '../core/audio.js';
import { showWebGLUnavailable, createCameraJuice } from '../core/engine.js';
import { hitFlash, flashEdgeVignette } from '../core/vfx.js';
import { submitLeaderboardScore } from '../supabase.js';
import { createMultiplayer } from '../multiplayer.js';
import { getRealism, applyRealism, REALISM_PRESETS } from '../settings.js';

const session = requireSession();
if (!session) {
  location.replace('index.html');
  throw new Error('Session required');
}
recordWorldPlayed(session.username, 'drive', 'Licensed to Drive', 'drive.html');

const BIOMES = {
  midnight: { sky: 0x070314, fog: 0x16072b, sun: 0xf472b6, halo: 0x38bdf8, grid: 0x38bdf8, road: 0x181826, ground: 0x090418, stripe: 0x38bdf8, pylon: 0xf472b6, tree: 0x1e1b4b },
  sunset:   { sky: 0x16072b, fog: 0x240b42, sun: 0xff6b6b, halo: 0xf472b6, grid: 0xf472b6, road: 0x181826, ground: 0x0d061c, stripe: 0xfacc15, pylon: 0xf472b6, tree: 0x1e1b4b },
  dmv:      { sky: 0x031126, fog: 0x061b3a, sun: 0xfacc15, halo: 0x22d3ee, grid: 0xfacc15, road: 0x0f172a, ground: 0x040c1a, stripe: 0xfacc15, pylon: 0xf97316, tree: 0x0c4a6e },
  cyber:    { sky: 0x031126, fog: 0x061b3a, sun: 0x38bdf8, halo: 0x22d3ee, grid: 0x22d3ee, road: 0x0f172a, ground: 0x040c1a, stripe: 0x38bdf8, pylon: 0x22d3ee, tree: 0x0c4a6e },
  magma:    { sky: 0x1f0707, fog: 0x330d09, sun: 0xf97316, halo: 0xef4444, grid: 0xfacc15, road: 0x1c1414, ground: 0x140806, stripe: 0xf97316, pylon: 0xef4444, tree: 0x451a03 },
};

const CAR_SPECS = {
  caddy: { name: "Grandpa's Caddy", color: 0xf472b6, glow: 0xfacc15, maxSpeed: 112, handle: 25 },
  turbo: { name: 'Midnight Turbo', color: 0x38bdf8, glow: 0xf43f5e, maxSpeed: 124, handle: 28 },
  dmv:   { name: 'DMV Cruiser', color: 0xfacc15, glow: 0x38bdf8, maxSpeed: 108, handle: 31 },
};

const canvas = document.getElementById('drive-canvas');
let speedLinesCanvas = document.getElementById('speed-lines');
if (!speedLinesCanvas) {
  speedLinesCanvas = document.createElement('canvas');
  speedLinesCanvas.id = 'speed-lines';
  speedLinesCanvas.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:5;';
  document.body.appendChild(speedLinesCanvas);
}
const speedCtx = speedLinesCanvas.getContext('2d');
const bestKey = `bv_drive_best_${session.username}`;
let highScore = (() => {
  try { return Number(localStorage.getItem(bestKey)) || 0; } catch { return 0; }
})();

// Procedural Web Audio (SFX + Continuous 6-Speed Engine Hum)
let ac = null;
let engineOsc1 = null;
let engineOsc2 = null;
let engineGain = null;

function ensureAudio() {
  if (ruinsSfx.muted) return null;
  try {
    ac = ac || new (window.AudioContext || window.webkitAudioContext)();
    if (ac.state === 'suspended') ac.resume().catch(() => {});
    if (!engineOsc1) {
      engineOsc1 = ac.createOscillator();
      engineOsc2 = ac.createOscillator();
      const filter = ac.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 340;
      engineGain = ac.createGain();
      engineGain.gain.value = 0;
      engineOsc1.type = 'sawtooth';
      engineOsc2.type = 'triangle';
      engineOsc1.frequency.value = 55;
      engineOsc2.frequency.value = 110;
      engineOsc1.connect(filter);
      engineOsc2.connect(filter);
      filter.connect(engineGain).connect(ac.destination);
      engineOsc1.start();
      engineOsc2.start();
    }
    return ac;
  } catch {
    return null;
  }
}

function updateEngineSound(speed, boosting, running) {
  if (!engineGain || !ac) return;
  if (ruinsSfx.muted || !running) {
    engineGain.gain.setTargetAtTime(0, ac.currentTime, 0.08);
    return;
  }
  const gear = Math.min(6, Math.max(1, Math.floor(speed / 24) + 1));
  const gearMin = (gear - 1) * 24;
  const rpm = 0.35 + Math.min(1, (speed - gearMin) / 26) * 0.65;
  const baseFreq = 48 + rpm * (boosting ? 115 : 85);
  engineOsc1.frequency.setTargetAtTime(baseFreq, ac.currentTime, 0.04);
  engineOsc2.frequency.setTargetAtTime(baseFreq * 1.98, ac.currentTime, 0.04);
  engineGain.gain.setTargetAtTime(getEffectiveGain(boosting ? 0.045 : 0.028), ac.currentTime, 0.05);
}

function beep(f1, f2, dur = 0.08, type = 'triangle', vol = 0.06) {
  const gain = getEffectiveGain(vol);
  if (ruinsSfx.muted || gain <= 0) return;
  const ctx = ensureAudio();
  if (!ctx) return;
  try {
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f1, ctx.currentTime);
    o.frequency.exponentialRampToValueAtTime(Math.max(20, f2), ctx.currentTime + dur);
    g.gain.setValueAtTime(gain, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur);
    o.connect(g).connect(ctx.destination);
    o.start();
    o.stop(ctx.currentTime + dur);
  } catch { /* audio blocked */ }
}

// Three.js Setup with Realism Settings
const realism = REALISM_PRESETS[getRealism()] || REALISM_PRESETS.high;
let renderer = null;
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, realism.maxDpr || 2));
  renderer.setSize(window.innerWidth, window.innerHeight, false);
  renderer.shadowMap.enabled = !!realism.shadows;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = realism.exposure || 1.1;
  renderer.domElement.addEventListener('webglcontextlost', (e) => e.preventDefault());
} catch (err) {
  showWebGLUnavailable();
  throw err;
}

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(64, window.innerWidth / window.innerHeight, 0.4, 520);
const camJuice = createCameraJuice(camera);
camera.position.set(0, 3.2, 7.6);

const hemiLight = new THREE.HemisphereLight(0xf472b6, 0x0f172a, 1.1);
scene.add(hemiLight);
const dirLight = new THREE.DirectionalLight(0xfff1f2, 1.45);
dirLight.position.set(22, 38, 18);
dirLight.castShadow = !!realism.shadows;
if (dirLight.shadow) {
  dirLight.shadow.mapSize.set(realism.shadowSize || 1024, realism.shadowSize || 1024);
}
scene.add(dirLight);
if (renderer) {
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  applyRealism(renderer, dirLight, scene, {
    skyTop: '#16072b',
    skyHorizon: '#f472b6',
    ground: '#0d061c',
    sunColor: '#ff6b6b',
  });
}

// Procedural Asphalt Texture (grain + subtle wear tracks)
function makeAsphaltTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#1b1d2b';
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 3200; i++) {
    const v = 18 + Math.floor(Math.random() * 28);
    ctx.fillStyle = `rgb(${v},${v},${v + 8})`;
    ctx.fillRect(Math.random() * 256, Math.random() * 256, 2, 2);
  }
  // Subtle tire wear lanes
  ctx.fillStyle = 'rgba(0,0,0,0.22)';
  ctx.fillRect(40, 0, 28, 256);
  ctx.fillRect(114, 0, 28, 256);
  ctx.fillRect(188, 0, 28, 256);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 1);
  return tex;
}
const asphaltTex = makeAsphaltTexture();

// Horizon Sun + Atmospheric Halo
const sunMesh = new THREE.Mesh(
  new THREE.CircleGeometry(38, 40),
  new THREE.MeshBasicMaterial({ color: 0xff6b6b, fog: false })
);
sunMesh.position.set(0, 28, -320);
scene.add(sunMesh);

const haloMesh = new THREE.Mesh(
  new THREE.RingGeometry(38, 62, 48),
  new THREE.MeshBasicMaterial({ color: 0xf472b6, transparent: true, opacity: 0.24, fog: false, side: THREE.DoubleSide })
);
haloMesh.position.set(0, 28, -321);
scene.add(haloMesh);

// Distant Mountain Silhouette Ring
const mountainGroup = new THREE.Group();
const mtnMat = new THREE.MeshBasicMaterial({ color: 0x0b061d, fog: true });
for (let i = 0; i < 18; i++) {
  const h = 18 + (i % 4) * 11;
  const m = new THREE.Mesh(new THREE.ConeGeometry(28 + (i % 3) * 10, h, 4), mtnMat);
  m.position.set(-220 + i * 26, h * 0.45 - 2, -260 - (i % 2) * 28);
  m.rotation.y = Math.PI * 0.25;
  mountainGroup.add(m);
}
scene.add(mountainGroup);

// Ground Plane
const groundMat = new THREE.MeshStandardMaterial({ color: 0x0d061c, roughness: 0.95 });
const ground = new THREE.Mesh(new THREE.PlaneGeometry(1100, 1100), groundMat);
ground.rotation.x = -Math.PI / 2;
ground.position.set(0, -1.25, -180);
ground.receiveShadow = true;
scene.add(ground);

// Spline-based Highway Segments with Steel Guardrails, Studs, Streetlights & Roadside Scenery
const SEG_COUNT = 78;
const SEG_LEN = 5.5;
const ROAD_W = 14.5;
const roadGroup = new THREE.Group();
scene.add(roadGroup);

const roadMat = new THREE.MeshStandardMaterial({ map: asphaltTex, color: 0xffffff, roughness: 0.65, metalness: 0.15 });
const shoulderMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.9 });
const railMetalMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.35, metalness: 0.75 });
const postMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.7 });
const edgeMat = new THREE.MeshBasicMaterial({ color: 0xf472b6 });
const stripeMat = new THREE.MeshBasicMaterial({ color: 0xfacc15 });
const studMat = new THREE.MeshBasicMaterial({ color: 0xe2e8f0 });
const pylonMat = new THREE.MeshBasicMaterial({ color: 0xf472b6 });
const treeMat = new THREE.MeshStandardMaterial({ color: 0x1e1b4b, roughness: 0.85 });
const trunkMat = new THREE.MeshStandardMaterial({ color: 0x27272a, roughness: 0.9 });

const roadSegGeo = new THREE.BoxGeometry(ROAD_W, 0.35, SEG_LEN + 0.15);
const shoulderGeo = new THREE.BoxGeometry(2.4, 0.3, SEG_LEN + 0.15);
const railGeo = new THREE.BoxGeometry(0.18, 0.38, SEG_LEN + 0.16);
const postGeo = new THREE.BoxGeometry(0.22, 1.05, 0.22);
const edgeGeo = new THREE.BoxGeometry(0.16, 0.38, SEG_LEN + 0.15);
const stripeGeo = new THREE.BoxGeometry(0.22, 0.38, SEG_LEN * 0.46);
const studGeo = new THREE.BoxGeometry(0.22, 0.4, 0.22);
const poleGeo = new THREE.BoxGeometry(0.24, 6.8, 0.24);
const armGeo = new THREE.BoxGeometry(2.4, 0.18, 0.22);
const lampGeo = new THREE.BoxGeometry(0.85, 0.16, 0.42);
const archGeo = new THREE.TorusGeometry(ROAD_W * 0.56, 0.2, 8, 28, Math.PI);

const segments = [];
for (let i = 0; i < SEG_COUNT; i++) {
  const g = new THREE.Group();
  const road = new THREE.Mesh(roadSegGeo, roadMat);
  road.receiveShadow = true;

  // Shoulders + Steel Guardrails + Neon Curb Trim
  const shL = new THREE.Mesh(shoulderGeo, shoulderMat);
  shL.position.set(-ROAD_W / 2 - 1.2, -0.02, 0);
  const shR = new THREE.Mesh(shoulderGeo, shoulderMat);
  shR.position.set(ROAD_W / 2 + 1.2, -0.02, 0);

  const railL = new THREE.Mesh(railGeo, railMetalMat);
  railL.position.set(-ROAD_W / 2 - 0.85, 0.65, 0);
  const railR = new THREE.Mesh(railGeo, railMetalMat);
  railR.position.set(ROAD_W / 2 + 0.85, 0.65, 0);

  const edgeL = new THREE.Mesh(edgeGeo, edgeMat);
  edgeL.position.x = -ROAD_W / 2 + 0.15;
  const edgeR = new THREE.Mesh(edgeGeo, edgeMat);
  edgeR.position.x = ROAD_W / 2 - 0.15;

  g.add(road, shL, shR, railL, railR, edgeL, edgeR);

  if (i % 2 === 0) {
    const sL = new THREE.Mesh(stripeGeo, stripeMat);
    sL.position.x = -ROAD_W / 6;
    const sR = new THREE.Mesh(stripeGeo, stripeMat);
    sR.position.x = ROAD_W / 6;
    const pL = new THREE.Mesh(postGeo, postMat);
    pL.position.set(-ROAD_W / 2 - 0.95, 0.45, 0);
    const pR = new THREE.Mesh(postGeo, postMat);
    pR.position.set(ROAD_W / 2 + 0.95, 0.45, 0);
    g.add(sL, sR, pL, pR);
  } else {
    const stL = new THREE.Mesh(studGeo, studMat);
    stL.position.x = -ROAD_W / 6;
    const stR = new THREE.Mesh(studGeo, studMat);
    stR.position.x = ROAD_W / 6;
    g.add(stL, stR);
  }

  // Highway Streetlights every 6 segments
  if (i % 6 === 0) {
    const side = (i % 12 === 0) ? -1 : 1;
    const pole = new THREE.Mesh(poleGeo, postMat);
    pole.position.set(side * (ROAD_W / 2 + 1.5), 3.4, 0);
    const arm = new THREE.Mesh(armGeo, postMat);
    arm.position.set(side * (ROAD_W / 2 + 0.4), 6.7, 0);
    const lamp = new THREE.Mesh(lampGeo, pylonMat);
    lamp.position.set(side * (ROAD_W / 2 - 0.5), 6.55, 0);
    g.add(pole, arm, lamp);
  }

  // Roadside Trees / Silhouettes for high-speed parallax
  if (i % 4 === 1) {
    for (const side of [-1, 1]) {
      const distOut = ROAD_W / 2 + 5.5 + ((i * 7) % 9);
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.34, 2.8, 6), trunkMat);
      trunk.position.set(side * distOut, 1.1, 0);
      const crown = new THREE.Mesh(new THREE.ConeGeometry(1.7, 4.4, 7), treeMat);
      crown.position.set(side * distOut, 4.2, 0);
      g.add(trunk, crown);
    }
  }

  if (i % 16 === 0) {
    const arch = new THREE.Mesh(archGeo, edgeMat);
    arch.position.set(0, 0.2, 0);
    g.add(arch);
  }

  roadGroup.add(g);
  segments.push(g);
}

// Sculpted 3D Supercar Builder
function makeSupercarMesh(bodyColor, glowColor, isPlayer = false) {
  const car = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({ color: bodyColor, roughness: 0.2, metalness: 0.82 });
  const carbonMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.45, metalness: 0.4 });
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x090d16, roughness: 0.08, metalness: 0.95 });

  // Lower chassis + splitter
  const chassis = new THREE.Mesh(new THREE.BoxGeometry(2.12, 0.46, 4.35), bodyMat);
  chassis.position.y = 0.5;
  chassis.castShadow = true;

  const splitter = new THREE.Mesh(new THREE.BoxGeometry(2.16, 0.12, 4.5), carbonMat);
  splitter.position.y = 0.26;

  // Sloped hood & cabin
  const hood = new THREE.Mesh(new THREE.BoxGeometry(1.88, 0.24, 1.55), bodyMat);
  hood.position.set(0, 0.76, -1.15);
  hood.rotation.x = 0.08;

  const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.48, 1.95), glassMat);
  cabin.position.set(0, 1.02, 0.12);
  cabin.castShadow = true;

  const roof = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.08, 1.15), bodyMat);
  roof.position.set(0, 1.27, 0.2);

  // Side mirrors
  for (const sx of [-0.95, 0.95]) {
    const mir = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.12, 0.18), bodyMat);
    mir.position.set(sx, 0.88, -0.42);
    car.add(mir);
  }

  // GT Wing Spoiler
  const wing = new THREE.Mesh(new THREE.BoxGeometry(2.18, 0.1, 0.48), carbonMat);
  wing.position.set(0, 1.18, 1.92);
  for (const sx of [-0.62, 0.62]) {
    const strut = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.42, 0.24), carbonMat);
    strut.position.set(sx, 0.96, 1.92);
    car.add(strut);
  }

  // Headlights & Taillights
  const headMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });
  const tailMat = new THREE.MeshBasicMaterial({ color: glowColor });
  for (const sx of [-0.72, 0.72]) {
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.14, 0.12), headMat);
    hl.position.set(sx, 0.56, -2.18);
    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.16, 0.12), tailMat);
    tl.position.set(sx, 0.62, 2.18);
    car.add(hl, tl);
  }

  // Dual Nitro Exhaust Flames
  const flameMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0 });
  const flames = [];
  const flameGeo = new THREE.ConeGeometry(0.18, 1.1, 8);
  flameGeo.rotateX(Math.PI / 2);
  for (const sx of [-0.42, 0.42]) {
    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.25, 10), railMetalMat);
    pipe.rotation.x = Math.PI / 2;
    pipe.position.set(sx, 0.36, 2.2);
    const fl = new THREE.Mesh(flameGeo, flameMat);
    fl.position.set(sx, 0.36, 2.75);
    car.add(pipe, fl);
    flames.push(fl);
  }

  // 4 Wheels (front pair in pivots so they visibly steer!)
  const wheelGeo = new THREE.CylinderGeometry(0.38, 0.38, 0.3, 14);
  wheelGeo.rotateZ(Math.PI / 2);
  const rimGeo = new THREE.CylinderGeometry(0.22, 0.22, 0.32, 8);
  rimGeo.rotateZ(Math.PI / 2);
  const wheelMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.85 });
  const rimMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.25, metalness: 0.9 });

  const wheels = [];
  const frontPivots = [];
  for (const [wx, wy, wz, isFront] of [
    [-1.04, 0.38, -1.35, true], [1.04, 0.38, -1.35, true],
    [-1.04, 0.38, 1.38, false], [1.04, 0.38, 1.38, false],
  ]) {
    const pivot = new THREE.Group();
    pivot.position.set(wx, wy, wz);
    const tire = new THREE.Mesh(wheelGeo, wheelMat);
    const rim = new THREE.Mesh(rimGeo, rimMat);
    pivot.add(tire, rim);
    car.add(pivot);
    wheels.push(tire, rim);
    if (isFront) frontPivots.push(pivot);
  }

  // Real Headlight SpotLight projecting onto road ahead (player only for perf)
  if (isPlayer) {
    const spot = new THREE.SpotLight(0xe0f2fe, 45, 75, Math.PI * 0.24, 0.55, 1.2);
    spot.position.set(0, 1.0, -2.0);
    const target = new THREE.Object3D();
    target.position.set(0, 0, -28);
    car.add(spot, target);
    spot.target = target;
  }

  car.add(chassis, splitter, hood, cabin, roof, wing);
  car.userData = { wheels, frontPivots, tailMat, flameMat, flames };
  return car;
}

// Traffic Truck Builder for Vehicle Variety
function makeTruckMesh(cabColor) {
  const truck = new THREE.Group();
  const cab = new THREE.Mesh(
    new THREE.BoxGeometry(2.3, 1.85, 2.2),
    new THREE.MeshStandardMaterial({ color: cabColor, roughness: 0.4, metalness: 0.4 })
  );
  cab.position.set(0, 1.25, -1.7);
  cab.castShadow = true;
  const trailer = new THREE.Mesh(
    new THREE.BoxGeometry(2.4, 2.35, 4.8),
    new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.6 })
  );
  trailer.position.set(0, 1.55, 1.6);
  trailer.castShadow = true;
  const tailMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });
  for (const sx of [-0.85, 0.85]) {
    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.25, 0.1), tailMat);
    tl.position.set(sx, 0.75, 4.02);
    truck.add(tl);
  }
  truck.add(cab, trailer);
  return truck;
}

function makeNameSprite(label) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 64;
  const ctx = c.getContext('2d');
  ctx.fillStyle = 'rgba(15, 23, 42, 0.8)';
  ctx.beginPath();
  ctx.roundRect(16, 12, 224, 40, 14);
  ctx.fill();
  ctx.font = 'bold 26px Fredoka, sans-serif';
  ctx.fillStyle = '#38bdf8';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(label).slice(0, 14), 128, 33);
  const tex = new THREE.CanvasTexture(c);
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true }));
  sp.scale.set(5.2, 1.3, 1);
  sp.position.y = 2.5;
  return sp;
}

const playerCar = makeSupercarMesh(0x38bdf8, 0xf43f5e, true);
playerCar.position.set(0, 0, 0);
scene.add(playerCar);

// Particle Pool (Tire Smoke & Sparks)
const particles = [];
const partGeo = new THREE.BoxGeometry(0.28, 0.28, 0.28);
function spawnParticle(x, y, z, color, vx, vy, vz, life = 0.45) {
  if (particles.length > 90) return;
  const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.75 });
  const m = new THREE.Mesh(partGeo, mat);
  m.position.set(x, y, z);
  scene.add(m);
  particles.push({ mesh: m, mat, vx, vy, vz, life, maxLife: life });
}

// Dynamic Entities: Traffic, Coins, Boost Pads
const traffic = [];
const coins = [];
const boostPads = [];
const coinGeo = new THREE.OctahedronGeometry(0.68, 0);
const coinMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, emissive: 0xca8a04, emissiveIntensity: 0.6, metalness: 0.85, roughness: 0.15 });
const padGeo = new THREE.PlaneGeometry(2.8, 5.8);
padGeo.rotateX(-Math.PI / 2);
const padMat = new THREE.MeshBasicMaterial({ color: 0x22d3ee, transparent: true, opacity: 0.88 });

function roadOffsetX(dist) {
  return Math.sin(dist * 0.011) * 14 + Math.cos(dist * 0.0055) * 9;
}
function roadHeightY(dist) {
  return Math.sin(dist * 0.014) * 3.2 + Math.sin(dist * 0.006) * 2.0;
}

// Game State
let activeBiome = 'midnight';
let activeCar = 'caddy';
let camMode = 0; // 0: Chase, 1: Hood/Bumper, 2: Far
const state = {
  running: false,
  paused: false,
  distance: 0,
  nextCheckpoint: 750,
  speed: 0,
  maxSpeed: 112,
  handle: 25,
  laneX: 0,
  vx: 0,
  nitro: 75,
  hearts: 3,
  boosting: false,
  drafting: false,
  timeLeft: 60,
  score: 0,
  combo: 1,
  comboTimer: 0,
  coinsEarned: 0,
  spawnTimer: 0,
  coinTimer: 0,
  padTimer: 0,
};

// Online Multiplayer Highway Ghost Racers + Universal Social Dock
const onlineRacers = new Map();
let mpSendTimer = 0;
const elOnline = document.getElementById('hud-online');

function updateOnlineLabel() {
  if (!elOnline) return;
  if (!state.running) {
    elOnline.textContent = 'TIME LEFT';
    return;
  }
  const n = onlineRacers.size;
  if (!elOnline) return;
  elOnline.textContent = n > 0 ? `🟢 ${n + 1} ONLINE • TIME` : 'TIME LEFT';
}

const mp = createMultiplayer({
  roomId: 'horizon-drive',
  scene: null,
  session,
  onPlayersChange(players) {
    const activeIds = new Set(players.map(p => p.clientId));
    for (const [id, r] of onlineRacers) {
      if (!activeIds.has(id)) {
        scene.remove(r.mesh);
        onlineRacers.delete(id);
      }
    }
    updateOnlineLabel();
  },
  onEvent(payload) {
    if (!payload || payload.type !== 'drive_pos' || !payload.data) return;
    const data = payload.data;
    const id = payload.clientId || data.username || 'racer';
    let r = onlineRacers.get(id);
    if (!r) {
      const mesh = makeSupercarMesh(0xa855f7, 0x38bdf8, false);
      mesh.add(makeNameSprite(data.displayName || data.username || 'Racer'));
      scene.add(mesh);
      r = { mesh, dist: data.dist || 0, laneX: data.laneX || 0, targetDist: data.dist || 0, targetLaneX: data.laneX || 0 };
      onlineRacers.set(id, r);
      updateOnlineLabel();
    }
    if (typeof data.dist === 'number') r.targetDist = data.dist;
    if (typeof data.laneX === 'number') r.targetLaneX = data.laneX;
  },
});

function initMultiplayer() {
  updateOnlineLabel();
}

function applyCar(key) {
  activeCar = CAR_SPECS[key] ? key : 'caddy';
  const spec = CAR_SPECS[activeCar];
  state.maxSpeed = spec.maxSpeed;
  state.handle = spec.handle;
  playerCar.traverse((child) => {
    if (child.isMesh && child.material && child.material.metalness === 0.82) {
      child.material.color.setHex(spec.color);
    }
  });
}

function applyBiome(key) {
  activeBiome = BIOMES[key] ? key : 'midnight';
  const b = BIOMES[activeBiome];
  scene.background = new THREE.Color(b.sky);
  scene.fog = new THREE.FogExp2(b.fog, 0.0046);
  sunMesh.material.color.setHex(b.sun);
  haloMesh.material.color.setHex(b.halo);
  groundMat.color.setHex(b.ground);
  treeMat.color.setHex(b.tree);
  edgeMat.color.setHex(b.grid);
  stripeMat.color.setHex(b.stripe);
  pylonMat.color.setHex(b.pylon);
}
applyBiome('midnight');
applyCar('caddy');

// Toast helper
const elToast = document.getElementById('drive-toast');
let toastTimer = null;
function showToast(msg) {
  elToast.textContent = msg;
  elToast.classList.add('show');
  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = setTimeout(() => elToast.classList.remove('show'), 1100);
}

// Input Handling
const keys = new Set();
const touch = { left: false, right: false, nitro: false };
const pauseOverlay = document.getElementById('pause-overlay');

function togglePause(forceState) {
  if (!state.running) return;
  const next = typeof forceState === 'boolean' ? forceState : !state.paused;
  state.paused = next;
  if (pauseOverlay) pauseOverlay.hidden = !next;
  if (next) {
    keys.clear();
    touch.left = false;
    touch.right = false;
    touch.nitro = false;
    updateEngineSound(0, false, false);
  }
}

window.addEventListener('keydown', (e) => {
  if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space'].includes(e.code)) e.preventDefault();
  keys.add(e.code);
  if ((e.code === 'Escape' || e.code === 'KeyP') && !e.repeat) togglePause();
  if (e.code === 'KeyM') {
    const m = ruinsSfx.toggleMute();
    document.getElementById('btn-mute').textContent = m ? '🔇' : '🔊';
  }
  if (e.code === 'KeyC') {
    camMode = (camMode + 1) % 3;
    showToast(camMode === 0 ? '📷 Chase Cam' : camMode === 1 ? '📷 Bumper Cam' : '📷 Far Cam');
  }
});
window.addEventListener('keyup', (e) => keys.delete(e.code));
window.addEventListener('blur', () => {
  keys.clear();
  touch.left = false;
  touch.right = false;
  touch.nitro = false;
  if (state.running && !state.paused) togglePause(true);
});
window.addEventListener('pagehide', () => {
  if (ac) { try { ac.close(); } catch {} ac = null; engineOsc1 = null; engineOsc2 = null; engineGain = null; }
});

function bindHold(id, prop) {
  const el = document.getElementById(id);
  if (!el) return;
  const on = (e) => { e.preventDefault(); touch[prop] = true; };
  const off = (e) => { e.preventDefault(); touch[prop] = false; };
  el.addEventListener('pointerdown', on);
  el.addEventListener('pointerup', off);
  el.addEventListener('pointercancel', off);
  el.addEventListener('pointerleave', off);
}
bindHold('t-left', 'left');
bindHold('t-right', 'right');
bindHold('t-nitro', 'nitro');

// HUD & Modals
const elScore = document.getElementById('hud-score');
const elBest = document.getElementById('hud-best');
const elCoins = document.getElementById('hud-coins');
const elDist = document.getElementById('hud-dist');
const elHearts = document.getElementById('hud-hearts');
const elPos = document.getElementById('hud-pos');
const elTime = document.getElementById('hud-time');
const elSpeed = document.getElementById('hud-speed');
const elGear = document.getElementById('hud-gear');
const elCombo = document.getElementById('hud-combo');
const elNitro = document.getElementById('nitro-fill');
const elRaceBar = document.getElementById('race-bar');
const startOverlay = document.getElementById('start-overlay');
const overOverlay = document.getElementById('gameover-overlay');

if (elBest) elBest.textContent = highScore.toLocaleString();

document.getElementById('car-row')?.querySelectorAll('.biome-btn').forEach(btn => {
  btn.onclick = () => {
    document.getElementById('car-row').querySelectorAll('.biome-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    applyCar(btn.dataset.car);
  };
});

document.getElementById('biome-row')?.querySelectorAll('.biome-btn').forEach(btn => {
  btn.onclick = () => {
    document.getElementById('biome-row').querySelectorAll('.biome-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    applyBiome(btn.dataset.biome);
  };
});

const btnCamEl = document.getElementById('btn-cam');
if (btnCamEl) {
  btnCamEl.onclick = () => {
    camMode = (camMode + 1) % 3;
    showToast(camMode === 0 ? '📷 Chase Cam' : camMode === 1 ? '📷 Bumper Cam' : '📷 Far Cam');
  };
}
document.getElementById('btn-mute').onclick = () => {
  const m = ruinsSfx.toggleMute();
  document.getElementById('btn-mute').textContent = m ? '🔇' : '🔊';
};
document.getElementById('btn-leave').onclick = () => { location.href = 'home.html'; };
document.getElementById('btn-go-home').onclick = () => { location.href = 'home.html'; };
document.getElementById('btn-pause').onclick = () => togglePause();
document.getElementById('btn-resume').onclick = () => togglePause(false);
document.getElementById('btn-pause-garage').onclick = () => {
  state.running = false;
  state.paused = false;
  if (pauseOverlay) pauseOverlay.hidden = true;
  startOverlay.hidden = false;
};
document.getElementById('btn-pause-home').onclick = () => { location.href = 'home.html'; };

function clearEntities() {
  for (const t of traffic) scene.remove(t.mesh);
  for (const c of coins) scene.remove(c.mesh);
  for (const p of boostPads) scene.remove(p.mesh);
  traffic.length = 0;
  coins.length = 0;
  boostPads.length = 0;
}

function updateHeartsHud() {
  if (!elHearts) return;
  elHearts.textContent = '❤️'.repeat(Math.max(0, state.hearts)) + '🖤'.repeat(Math.max(0, 3 - state.hearts));
}

function startGame() {
  ensureAudio();
  initMultiplayer();
  clearEntities();
  state.running = true;
  state.paused = false;
  state.distance = 0;
  state.nextCheckpoint = 750;
  state.speed = 36;
  state.laneX = 0;
  state.vx = 0;
  state.nitro = 80;
  state.hearts = 3;
  state.boosting = false;
  state.drafting = false;
  state.timeLeft = 60;
  state.score = 0;
  state.combo = 1;
  state.comboTimer = 0;
  state.coinsEarned = 0;
  state.spawnTimer = 0.45;
  state.coinTimer = 0.4;
  state.padTimer = 1.4;
  updateHeartsHud();
  startOverlay.hidden = true;
  overOverlay.hidden = true;
  if (pauseOverlay) pauseOverlay.hidden = true;
  updateOnlineLabel();
  beep(320, 680, 0.14);
}

document.getElementById('btn-start').onclick = startGame;
document.getElementById('btn-retry').onclick = startGame;
window.addEventListener('dashblox:match-start', () => {
  startGame();
});
window.addEventListener('dashblox:coop-boost', (e) => {
  const sender = e.detail?.sender || 'A friend';
  state.nitro = 100;
  state.hearts = Math.min(3, state.hearts + 1);
  updateHeartsHud();
  showToast(`⚡ ${sender} refilled your NITRO & repaired +1 Bumper!`);
});

function endGame() {
  state.running = false;
  updateEngineSound(0, false, false);
  const finalScore = Math.floor(state.score);
  if (finalScore > highScore) {
    highScore = finalScore;
    try { localStorage.setItem(bestKey, String(highScore)); } catch { /* storage blocked */ }
    if (elBest) elBest.textContent = highScore.toLocaleString();
  }
  const grade = finalScore >= 12000 ? 'S+' : finalScore >= 7500 ? 'S' : finalScore >= 4000 ? 'A' : 'B';
  const gradeEl = document.getElementById('go-grade');
  if (gradeEl) gradeEl.textContent = `DMV GRADE: ${grade}`;
  const titleEl = document.getElementById('go-title');
  if (titleEl) {
    titleEl.textContent = state.hearts <= 0 ? '💥 BUMPER TOTALED!' : '🏁 LICENSE EARNED!';
  }
  submitLeaderboardScore('drive', finalScore, null, session);
  mp.announceActivity?.(`${session.displayName} scored ${finalScore.toLocaleString()} pts (Grade ${grade}) in Licensed to Drive!`, '🪪');
  completeStarterStep(session.username, 'play_game');
  checkAutoBadges(session.username, { firstWin: state.hearts > 0 });
  if (state.hearts > 0) sfx.win();
  haptic(state.hearts > 0 ? 25 : 35);
  const bonusCoins = Math.floor(finalScore / 220);
  if (bonusCoins > 0) {
    addCoins(session.username, bonusCoins);
    awardXp(session.username, Math.min(40, Math.floor(finalScore / 150)));
    state.coinsEarned += bonusCoins;
    updateChallengeProgress(session.username, 'coins', bonusCoins);
  }
  document.getElementById('go-stats').innerHTML =
    `Distance: <strong>${Math.floor(state.distance).toLocaleString()} m</strong> • Bumpers: <strong>${state.hearts}/3</strong><br>` +
    `Final Score: <strong style="color:#f472b6;">${finalScore.toLocaleString()}</strong><br>` +
    `DashBitz Earned: <strong style="color:#fde047;">+${state.coinsEarned} DB</strong>`;
  overOverlay.hidden = false;
  beep(440, 880, 0.22);
}

const TRAFFIC_COLORS = [0xef4444, 0xf97316, 0xa855f7, 0x22c55e, 0xeab308, 0xec4899];

function spawnTraffic() {
  const col = TRAFFIC_COLORS[Math.floor(Math.random() * TRAFFIC_COLORS.length)];
  const isTruck = Math.random() < 0.22;
  const mesh = isTruck ? makeTruckMesh(col) : makeSupercarMesh(col, 0xef4444, false);
  const lane = (Math.floor(Math.random() * 3) - 1) * 4.2 + (Math.random() - 0.5) * 0.6;
  const dist = state.distance + 260 + Math.random() * 55;
  scene.add(mesh);
  traffic.push({
    mesh,
    laneX: lane,
    dist,
    speed: isTruck ? 32 + Math.random() * 14 : 42 + Math.random() * 26,
    isTruck,
    passed: false,
  });
}

function spawnCoinLine() {
  const lane = (Math.floor(Math.random() * 3) - 1) * 4.2;
  const baseDist = state.distance + 220;
  for (let i = 0; i < 4; i++) {
    const mesh = new THREE.Mesh(coinGeo, coinMat);
    scene.add(mesh);
    coins.push({ mesh, laneX: lane, dist: baseDist + i * 7 });
  }
}

function spawnBoostPad() {
  const lane = (Math.floor(Math.random() * 3) - 1) * 4.2;
  const mesh = new THREE.Mesh(padGeo, padMat);
  scene.add(mesh);
  boostPads.push({ mesh, laneX: lane, dist: state.distance + 230 });
}

function positionOnRoad(obj, dist, laneX, yOffset = 0) {
  const baseDist = state.distance;
  const z = -(dist - baseDist);
  const rx = roadOffsetX(dist) - roadOffsetX(baseDist);
  const ry = roadHeightY(dist) - roadHeightY(baseDist);
  obj.position.set(rx + laneX, ry + yOffset, z);
}

function drawSpeedLines(speed, boosting) {
  const w = speedLinesCanvas.width;
  const h = speedLinesCanvas.height;
  speedCtx.clearRect(0, 0, w, h);
  if (speed < 85 && !boosting) return;
  const intensity = boosting ? 0.55 : Math.min(0.42, (speed - 85) / 140);
  const cx = w / 2;
  const cy = h / 2;
  speedCtx.strokeStyle = boosting ? `rgba(56, 189, 248, ${intensity})` : `rgba(255, 255, 255, ${intensity * 0.7})`;
  speedCtx.lineWidth = boosting ? 2.2 : 1.5;
  const count = boosting ? 28 : 16;
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2 + (performance.now() * 0.002);
    const r1 = Math.min(w, h) * (0.36 + (i % 3) * 0.06);
    const r2 = Math.max(w, h) * 0.72;
    speedCtx.beginPath();
    speedCtx.moveTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1);
    speedCtx.lineTo(cx + Math.cos(a) * r2, cy + Math.sin(a) * r2);
    speedCtx.stroke();
  }
}

// Main Loop
let last = performance.now();
function loop(now) {
  if (document.hidden) { last = now; requestAnimationFrame(loop); return; }
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;

  if (state.running && !state.paused) {
    state.timeLeft -= dt;
    if (state.timeLeft <= 0) {
      state.timeLeft = 0;
      endGame();
    }
  }
  if (state.running && !state.paused) {

    const steerLeft = keys.has('ArrowLeft') || keys.has('KeyA') || touch.left;
    const steerRight = keys.has('ArrowRight') || keys.has('KeyD') || touch.right;
    const braking = keys.has('ArrowDown') || keys.has('KeyS');
    const wantBoost = keys.has('Space') || keys.has('ShiftLeft') || touch.nitro;

    // Drafting / Slipstream check
    state.drafting = traffic.some(t =>
      t.dist > state.distance + 4 && t.dist < state.distance + 22 && Math.abs(t.laneX - state.laneX) < 1.85
    );

    state.boosting = wantBoost && state.nitro > 2;
    if (state.boosting) {
      state.nitro = Math.max(0, state.nitro - 30 * dt);
      state.speed = Math.min(165, state.speed + 95 * dt);
    } else {
      state.nitro = Math.min(100, state.nitro + (state.drafting ? 18 : 7) * dt);
      const targetMax = braking ? 26 : (state.drafting ? state.maxSpeed + 18 : state.maxSpeed);
      if (state.speed < targetMax) state.speed = Math.min(targetMax, state.speed + 40 * dt);
      else state.speed = Math.max(targetMax, state.speed - 56 * dt);
    }

    const steerDir = (steerRight ? 1 : 0) - (steerLeft ? 1 : 0);
    state.vx += (steerDir * (state.handle || 25) - state.vx) * Math.min(1, 10.5 * dt);
    state.laneX = Math.max(-ROAD_W / 2 + 1.35, Math.min(ROAD_W / 2 - 1.35, state.laneX + state.vx * dt));

    const prevDist = state.distance;
    state.distance += state.speed * dt;
    state.score += (state.distance - prevDist) * 1.65 * state.combo;

    if (state.distance >= state.nextCheckpoint) {
      state.nextCheckpoint += 750;
      state.timeLeft += 12;
      showToast('🏁 CHECKPOINT +12s!');
      beep(520, 960, 0.16);
    }

    if (state.comboTimer > 0) {
      state.comboTimer -= dt;
      if (state.comboTimer <= 0) state.combo = 1;
    }

    // Spawners
    state.spawnTimer -= dt;
    if (state.spawnTimer <= 0) {
      spawnTraffic();
      state.spawnTimer = Math.max(0.42, 1.2 - state.distance / 5200);
    }
    state.coinTimer -= dt;
    if (state.coinTimer <= 0) {
      spawnCoinLine();
      state.coinTimer = 2.5;
    }
    state.padTimer -= dt;
    if (state.padTimer <= 0) {
      spawnBoostPad();
      state.padTimer = 4.0;
    }

    // Player Supercar Suspension, Wheel Steering & Exhaust Flames
    playerCar.position.set(state.laneX, 0.18, 0);
    playerCar.rotation.z = -state.vx * 0.017;
    playerCar.rotation.y = -state.vx * 0.012;
    playerCar.rotation.x = state.boosting ? 0.035 : braking ? -0.04 : 0;
    playerCar.userData.tailMat.color.setHex(state.boosting ? 0x38bdf8 : braking ? 0xff0033 : 0xf43f5e);
    playerCar.userData.flameMat.opacity = state.boosting ? 0.75 + Math.random() * 0.25 : 0;
    for (const fl of playerCar.userData.flames) {
      fl.scale.z = 0.8 + Math.random() * 0.6;
    }
    for (const fp of playerCar.userData.frontPivots) {
      fp.rotation.y = -state.vx * 0.018;
    }
    for (const w of playerCar.userData.wheels) {
      w.rotation.x -= state.speed * dt * 0.4;
    }

    // Tire Smoke / Nitro Sparks
    if (Math.abs(state.vx) > 10 || state.boosting) {
      spawnParticle(
        state.laneX + (Math.random() - 0.5) * 1.4,
        0.25,
        1.7,
        state.boosting ? 0x38bdf8 : 0x94a3b8,
        (Math.random() - 0.5) * 2,
        0.8 + Math.random(),
        state.speed * 0.22,
        0.35
      );
    }

    // Camera Modes (Chase / Bumper / Far)
    const targetFov = 64 + Math.max(0, (state.speed - 40) * 0.2);
    if (Math.abs(targetFov - camera.fov) > 0.05) {
      camera.fov += (targetFov - camera.fov) * Math.min(1, 6 * dt);
      camera.updateProjectionMatrix();
    }
    if (camMode === 1) {
      playerCar.visible = false;
      camera.position.set(state.laneX, 1.35, -0.8);
      camera.lookAt(state.laneX * 0.9, 1.1, -42);
    } else {
      playerCar.visible = true;
      const camZ = camMode === 2 ? 11.2 : 7.6;
      const camY = camMode === 2 ? 4.8 : 3.35;
      camera.position.x += (state.laneX * 0.7 - camera.position.x) * Math.min(1, 8.5 * dt);
      camera.position.y = camY + (state.boosting ? (Math.random() - 0.5) * 0.06 : 0);
      camera.position.z = camZ;
      camera.lookAt(state.laneX * 0.45, 1.35, -36);
    }

    // Update Traffic
    for (let i = traffic.length - 1; i >= 0; i--) {
      const t = traffic[i];
      t.dist += t.speed * dt;
      positionOnRoad(t.mesh, t.dist, t.laneX, 0.18);
      const dz = Math.abs(t.dist - state.distance);
      const dx = Math.abs(t.laneX - state.laneX);

      if (dz < (t.isTruck ? 4.8 : 3.7) && dx < (t.isTruck ? 2.05 : 1.85)) {
        state.speed = Math.max(24, state.speed * 0.42);
        state.combo = 1;
        state.comboTimer = 0;
        state.hearts = Math.max(0, state.hearts - 1);
        updateHeartsHud();
        showToast(state.hearts > 0 ? `💥 COLLISION! (${state.hearts} ❤️ left)` : '💥 BUMPER TOTALED!');
        beep(170, 60, 0.2, 'sawtooth', 0.09);
        hapticPattern('crash');
        flashEdgeVignette('danger', 0.9);
        hitFlash(playerCar, 0xff2244, 90);
        camJuice.impact({ trauma: 0.75, fov: -5, stop: 0.055 });
        for (let k = 0; k < 10; k++) {
          spawnParticle(state.laneX, 0.8, -1.5, 0xfacc15, (Math.random() - 0.5) * 14, 3 + Math.random() * 4, (Math.random() - 0.5) * 8, 0.5);
        }
        scene.remove(t.mesh);
        traffic.splice(i, 1);
        if (state.hearts <= 0) {
          endGame();
          break;
        }
        continue;
      }
      if (!t.passed && t.dist < state.distance - 2.5) {
        t.passed = true;
        if (dx < 3.6) {
          state.combo = Math.min(8, state.combo + 1);
          state.comboTimer = 3.5;
          const bonus = 120 * state.combo;
          state.score += bonus;
          state.nitro = Math.min(100, state.nitro + 20);
          showToast(`⚡ NEAR MISS +${bonus} (x${state.combo})`);
          beep(580, 920, 0.09);
          sfx.comboStep(state.combo);
          hapticPattern('combo');
          flashEdgeVignette('combo', 0.45);
          camJuice.fovKick(3.5);
        }
      }
      if (t.dist < state.distance - 28) {
        scene.remove(t.mesh);
        traffic.splice(i, 1);
      }
    }

    // Update Coins
    for (let i = coins.length - 1; i >= 0; i--) {
      const c = coins[i];
      positionOnRoad(c.mesh, c.dist, c.laneX, 1.0);
      c.mesh.rotation.y += 4 * dt;
      if (Math.abs(c.dist - state.distance) < 2.8 && Math.abs(c.laneX - state.laneX) < 2.0) {
        state.score += 50 * state.combo;
        state.coinsEarned += 2;
        addCoins(session.username, 2);
        updateChallengeProgress(session.username, 'coins', 2);
        beep(880, 1320, 0.07);
        sfx.coin(Math.min(8, state.combo || 1));
        haptic(10);
        scene.remove(c.mesh);
        coins.splice(i, 1);
        continue;
      }
      if (c.dist < state.distance - 15) {
        scene.remove(c.mesh);
        coins.splice(i, 1);
      }
    }

    // Update Boost Pads
    for (let i = boostPads.length - 1; i >= 0; i--) {
      const p = boostPads[i];
      positionOnRoad(p.mesh, p.dist, p.laneX, 0.22);
      if (Math.abs(p.dist - state.distance) < 3.4 && Math.abs(p.laneX - state.laneX) < 2.1) {
        state.nitro = Math.min(100, state.nitro + 35);
        state.speed = Math.min(165, state.speed + 36);
        showToast('🚀 NITRO PAD!');
        beep(420, 1100, 0.14);
        scene.remove(p.mesh);
        boostPads.splice(i, 1);
        continue;
      }
      if (p.dist < state.distance - 15) {
        scene.remove(p.mesh);
        boostPads.splice(i, 1);
      }
    }

    // Online Multiplayer Sync (~15Hz)
    mpSendTimer += dt;
    if (mpSendTimer >= 0.065) {
      mpSendTimer = 0;
      mp.sendEvent('drive_pos', {
        dist: Number(state.distance.toFixed(1)),
        laneX: Number(state.laneX.toFixed(2)),
        username: session.username,
        displayName: session.displayName || session.username,
      });
      mp.update(0.065, playerCar.position, playerCar.rotation.y, 'idle', state.speed, Math.floor(state.distance / 750), Math.floor(state.score), {
        yaw: camera.rotation.y,
        pitch: camera.rotation.x,
        pos: [camera.position.x, camera.position.y, camera.position.z],
        fov: camera.fov,
      });
    }
    for (const r of onlineRacers.values()) {
      r.dist += (r.targetDist - r.dist) * Math.min(1, 10 * dt);
      r.laneX += (r.targetLaneX - r.laneX) * Math.min(1, 10 * dt);
      positionOnRoad(r.mesh, r.dist, r.laneX, 0.18);
    }

    updateEngineSound(state.speed, state.boosting, true);
    drawSpeedLines(state.speed, state.boosting);

    // HUD Update
    const gear = Math.min(6, Math.max(1, Math.floor(state.speed / 24) + 1));
    if (elScore) elScore.textContent = Math.floor(state.score).toLocaleString();
    if (elCoins) elCoins.textContent = `+${state.coinsEarned} DB`;
    if (elDist) elDist.textContent = `${Math.floor(state.distance).toLocaleString()} m`;
    if (elTime) elTime.textContent = `${Math.ceil(state.timeLeft)}s`;
    if (elSpeed) elSpeed.textContent = Math.floor(state.speed * 2.4);
    if (elGear) elGear.textContent = `G${gear}`;
    if (elCombo) elCombo.textContent = state.drafting ? `💨 DRAFT x${state.combo}` : `x${state.combo}`;
    if (elNitro) elNitro.style.width = `${state.nitro}%`;

    // Position & Race Track Bar
    const remoteDists = [...onlineRacers.values()].map(r => r.dist);
    const aiPaceDists = [800, 1450, 2100, 2850, 3600];
    const allRivals = [...remoteDists, ...aiPaceDists];
    const aheadCount = allRivals.filter(d => d > state.distance).length;
    const totalCount = allRivals.length + 1;
    if (elPos) elPos.textContent = `POS ${aheadCount + 1}/${totalCount}`;

    if (elRaceBar) {
      const maxTrack = Math.max(4000, state.distance + 400);
      const myPct = Math.min(98, Math.max(2, (state.distance / maxTrack) * 100));
      let html = `<span class="race-dot me" style="left:${myPct.toFixed(1)}%"></span>`;
      remoteDists.forEach((d) => {
        const pct = Math.min(98, Math.max(2, (d / maxTrack) * 100));
        html += `<span class="race-dot" style="left:${pct.toFixed(1)}%"></span>`;
      });
      elRaceBar.innerHTML = html;
    }
  } else if (!state.running) {
    state.distance += 24 * dt;
    playerCar.visible = true;
    playerCar.position.set(0, 0.18, 0);
    camera.position.set(0, 3.4, 7.8);
    camera.lookAt(0, 1.4, -36);
    drawSpeedLines(0, false);
  }

  // Update Particles
  for (let i = particles.length - 1; i >= 0; i--) {
    const pt = particles[i];
    pt.life -= dt;
    if (pt.life <= 0) {
      scene.remove(pt.mesh);
      pt.mat.dispose();
      particles.splice(i, 1);
      continue;
    }
    pt.mesh.position.x += pt.vx * dt;
    pt.mesh.position.y += pt.vy * dt;
    pt.mesh.position.z += pt.vz * dt;
    pt.mat.opacity = (pt.life / pt.maxLife) * 0.75;
  }

  // Update Spline Highway Segments
  const baseIdx = Math.floor(state.distance / SEG_LEN);
  for (let i = 0; i < SEG_COUNT; i++) {
    const segDist = (baseIdx + i) * SEG_LEN;
    const seg = segments[i];
    const z = -(segDist - state.distance);
    const rx = roadOffsetX(segDist) - roadOffsetX(state.distance);
    const ry = roadHeightY(segDist) - roadHeightY(state.distance);
    const nextDist = segDist + SEG_LEN;
    const nrx = roadOffsetX(nextDist) - roadOffsetX(state.distance);
    const nry = roadHeightY(nextDist) - roadHeightY(state.distance);
    seg.position.set(rx, ry, z);
    seg.rotation.y = Math.atan2(rx - nrx, SEG_LEN);
    seg.rotation.x = Math.atan2(nry - ry, SEG_LEN);
  }

  // Spectate POV / Follow Camera
  for (const r of onlineRacers.values()) r.mesh.visible = true;
  const spec = mp.getSpectateTarget?.();
  if (spec) {
    const rCar = onlineRacers.get(spec.clientId)?.mesh;
    if (rCar) {
      if (mp.getSpectateMode?.() !== 'follow') {
        rCar.visible = false;
        camera.position.set(rCar.position.x, rCar.position.y + 1.15, rCar.position.z - 0.8);
        camera.lookAt(rCar.position.x * 0.9, rCar.position.y + 0.95, rCar.position.z - 42);
      } else {
        rCar.visible = true;
        camera.position.set(rCar.position.x * 0.7, rCar.position.y + 3.2, rCar.position.z + 7.6);
        camera.lookAt(rCar.position.x * 0.45, rCar.position.y + 1.2, rCar.position.z - 36);
      }
    }
  }

  camJuice.update(dt);
  if (renderer) renderer.render(scene, camera);
  requestAnimationFrame(loop);
}

function resize() {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  speedLinesCanvas.width = window.innerWidth;
  speedLinesCanvas.height = window.innerHeight;
  if (renderer) renderer.setSize(window.innerWidth, window.innerHeight, false);
}
window.addEventListener('resize', resize);
resize();

requestAnimationFrame(loop);
