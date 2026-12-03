// DashBlox Giant Labyrinth Obby — 27x27 Seeded 3D Maze, Crumbling Bridges, Illusion Walls, Warp Portals, Spikes, Bumpers & 3-Key Exit Lock.
import * as THREE from 'three';
import { requireSession, createEngine, makeSkyTexture, makeBillboardSign, createBoxPartFactory } from '../core/engine.js';
import { sfx, startAmbient, stopAmbient, hapticPattern } from '../core/audio.js';
import { createVFX, flashEdgeVignette } from '../core/vfx.js';
import { createMultiplayerManager, resolveRoomId } from '../core/multiplayer.js';
import { createAvatar } from '../game/avatar.js';
import { createControls } from '../game/controls.js';
import { createBody, stepBody, touching } from '../game/physics.js';
import { addCoins, awardXp, updateChallengeProgress } from '../auth.js';
import { submitLeaderboardScore } from '../supabase.js';

const session = requireSession();
const $ = (id) => document.getElementById(id);

const engine = createEngine({ fov: 62, far: 760, exposure: 1.05 });
const { canvas, renderer, camera } = engine;

const scene = new THREE.Scene();
scene.background = makeSkyTexture('#070b1e', '#1e1b4b', '#312e81');
scene.fog = new THREE.Fog(0x131636, 95, 360);

scene.add(new THREE.HemisphereLight(0xa5b4fc, 0x1e293b, 1.1));
const sun = new THREE.DirectionalLight(0xe0e7ff, 2.1);
sun.position.set(70, 140, 60);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
const sc = sun.shadow.camera;
sc.left = -105; sc.right = 105; sc.top = 105; sc.bottom = -105; sc.near = 1; sc.far = 400;
sun.shadow.bias = -0.0005;
scene.add(sun, sun.target);

const parts = [];
const addPart = createBoxPartFactory(scene, parts);
const vfx = createVFX(scene);

// 27x27 Seeded Maze Generator
const GRID = 27;
const CELL = 13;
const WALL_H = 11;
const REQUIRED_KEYS = 3;
const cellCenter = (gx, gz) => [(gx - (GRID - 1) / 2) * CELL, (gz - (GRID - 1) / 2) * CELL];

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const rng = mulberry32(20261127);
const maze = Array.from({ length: GRID }, () => Array(GRID).fill(1));
function carve(x, z) {
  maze[z][x] = 0;
  const dirs = [[2, 0], [-2, 0], [0, 2], [0, -2]];
  for (let i = dirs.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [dirs[i], dirs[j]] = [dirs[j], dirs[i]];
  }
  for (const [dx, dz] of dirs) {
    const nx = x + dx, nz = z + dz;
    if (nx > 0 && nx < GRID - 1 && nz > 0 && nz < GRID - 1 && maze[nz][nx] === 1) {
      maze[z + dz / 2][x + dx / 2] = 0;
      carve(nx, nz);
    }
  }
}
carve(1, 1);

// Extra loops for alternate routes
for (let z = 2; z < GRID - 2; z += 2) {
  for (let x = 2; x < GRID - 2; x += 2) {
    if (maze[z][x] === 1 && rng() < 0.14) maze[z][x] = 0;
  }
}

// 6 Checkpoints (Start + 5 mid-maze)
const checkpoints = [
  { stage: 0, gx: 1, gz: 1 },
  { stage: 1, gx: 13, gz: 1 },
  { stage: 2, gx: 25, gz: 13 },
  { stage: 3, gx: 13, gz: 13 },
  { stage: 4, gx: 1, gz: 25 },
  { stage: 5, gx: 13, gz: 25 },
];
for (const cp of checkpoints) maze[cp.gz][cp.gx] = 0;
maze[GRID - 2][GRID - 2] = 0;

const isSpecialCell = (gx, gz) =>
  checkpoints.some(c => Math.abs(c.gx - gx) <= 1 && Math.abs(c.gz - gz) <= 1) ||
  (gx >= GRID - 3 && gz >= GRID - 3);

// Collect open cells & dead-ends
const openCells = [];
const deadEnds = [];
for (let z = 1; z < GRID - 1; z++) {
  for (let x = 1; x < GRID - 1; x++) {
    if (maze[z][x] !== 0) continue;
    openCells.push([x, z]);
    let exits = 0;
    if (maze[z][x + 1] === 0) exits++;
    if (maze[z][x - 1] === 0) exits++;
    if (maze[z + 1][x] === 0) exits++;
    if (maze[z - 1][x] === 0) exits++;
    if (exits === 1 && !isSpecialCell(x, z)) deadEnds.push([x, z]);
  }
}

const lavaSet = new Set();
const crumbleSet = new Set();
const illusionSet = new Set();
const movers = [];
const crumblers = [];
const kills = [];
const bouncePads = [];
const lasers = [];
const spikes = [];
const bumpers = [];
const warps = [];
const keys = [];

// Moving lava bridges (5) + Crumbling bridges over lava (6)
for (let i = 0; i < openCells.length && (movers.length < 5 || crumblers.length < 6); i += 14) {
  const [gx, gz] = openCells[i];
  if (isSpecialCell(gx, gz)) continue;
  const [wx, wz] = cellCenter(gx, gz);
  lavaSet.add(`${gx},${gz}`);
  const lava = addPart({ size: [CELL, 0.5, CELL], pos: [wx, -1.8, wz], color: '#ef4444', emissive: '#dc2626', emissiveIntensity: 0.85, solid: true });
  kills.push(lava);

  if (crumblers.length < 6 && i % 28 === 0) {
    crumbleSet.add(`${gx},${gz}`);
    const tile = addPart({ size: [CELL * 0.62, 0.85, CELL * 0.62], pos: [wx, 0.08, wz], color: '#f59e0b', emissive: '#d97706', emissiveIntensity: 0.25 });
    crumblers.push({ part: tile, baseX: wx, baseZ: wz, state: 'idle', timer: 0 });
  } else if (movers.length < 5) {
    const mover = addPart({ size: [5.8, 0.9, 5.8], pos: [wx, 0.1, wz], color: '#a855f7', emissive: '#7c3aed', emissiveIntensity: 0.35 });
    movers.push({ part: mover, originX: wx, originZ: wz, axis: movers.length % 2 ? 'x' : 'z', speed: 1.7 + movers.length * 0.2, amp: 3.1 });
  }
}

// Illusion / Fake Walls (up to 6 interior walls separating open paths)
for (let z = 2; z < GRID - 2 && illusionSet.size < 6; z += 3) {
  for (let x = 2; x < GRID - 2 && illusionSet.size < 6; x += 3) {
    if (maze[z][x] !== 1) continue;
    const horiz = maze[z][x - 1] === 0 && maze[z][x + 1] === 0;
    const vert = maze[z - 1][x] === 0 && maze[z + 1][x] === 0;
    if (horiz || vert) illusionSet.add(`${x},${z}`);
  }
}

// Build Maze Geometry
for (let z = 0; z < GRID; z++) {
  for (let x = 0; x < GRID; x++) {
    const [wx, wz] = cellCenter(x, z);
    if (maze[z][x] === 1) {
      if (illusionSet.has(`${x},${z}`)) {
        addPart({
          size: [CELL, WALL_H, CELL],
          pos: [wx, WALL_H / 2, wz],
          color: '#312e81',
          emissive: '#6366f1',
          emissiveIntensity: 0.22,
          opacity: 0.92,
          solid: false,
        });
      } else {
        addPart({ size: [CELL, WALL_H, CELL], pos: [wx, WALL_H / 2, wz], color: (x + z) % 2 === 0 ? '#1e293b' : '#263449' });
        if ((x + z) % 4 === 0) {
          addPart({ size: [CELL + 0.2, 0.35, CELL + 0.2], pos: [wx, WALL_H + 0.15, wz], color: '#38bdf8', emissive: '#0284c7', emissiveIntensity: 0.55, solid: false });
        }
      }
    } else if (!lavaSet.has(`${x},${z}`)) {
      addPart({ size: [CELL, 1, CELL], pos: [wx, -0.5, wz], color: (x + z) % 2 === 0 ? '#334155' : '#2b394d' });
    }
  }
}

// Checkpoints
for (const cp of checkpoints) {
  const [wx, wz] = cellCenter(cp.gx, cp.gz);
  cp.spawn = new THREE.Vector3(wx, 1.5, wz);
  cp.part = addPart({
    size: [5.5, 0.35, 5.5],
    pos: [wx, 0.18, wz],
    color: cp.stage === 0 ? '#22c55e' : '#38bdf8',
    emissive: cp.stage === 0 ? '#16a34a' : '#0284c7',
    emissiveIntensity: 0.55,
    solid: false,
  });
  const sign = makeBillboardSign(cp.stage === 0 ? 'START' : `CHECKPOINT ${cp.stage}`, '', { w: 260, h: 72, scaleDiv: 42 });
  sign.sprite.position.set(wx, 5.4, wz);
  scene.add(sign.sprite);
}

// Bounce Pads (4), Double-Speed Sweeping Lasers (6), Pop-Up Spike Traps (6), Knockback Bumpers (5)
const laserGeo = new THREE.BoxGeometry(CELL * 0.9, 0.45, 0.45);
const laserMat = new THREE.MeshBasicMaterial({ color: '#f43f5e' });
const spikeGeo = new THREE.ConeGeometry(0.95, 2.8, 6);
const spikeMat = new THREE.MeshStandardMaterial({ color: '#f43f5e', emissive: '#dc2626', emissiveIntensity: 0.45 });
const bumperGeo = new THREE.CylinderGeometry(2.1, 2.1, 2.2, 16);
const bumperMat = new THREE.MeshStandardMaterial({ color: '#ec4899', emissive: '#db2777', emissiveIntensity: 0.55 });

for (let i = 0; i < openCells.length; i++) {
  const [gx, gz] = openCells[i];
  if (lavaSet.has(`${gx},${gz}`) || isSpecialCell(gx, gz)) continue;
  const [wx, wz] = cellCenter(gx, gz);

  if (bouncePads.length < 4 && i % 37 === 9) {
    const bp = addPart({ size: [4.4, 0.4, 4.4], pos: [wx, 0.2, wz], color: '#22d3ee', emissive: '#06b6d4', emissiveIntensity: 0.7, solid: false });
    bouncePads.push({ part: bp, cd: 0 });
  } else if (lasers.length < 6 && i % 29 === 5) {
    const beam = new THREE.Mesh(laserGeo, laserMat);
    beam.position.set(wx, 1.9, wz);
    scene.add(beam);
    lasers.push({ mesh: beam, x: wx, z: wz, speed: 2.6 + (lasers.length % 3) * 0.45, phase: lasers.length * 1.05 });
  } else if (spikes.length < 6 && i % 31 === 13) {
    const grp = new THREE.Group();
    for (const [sx, sz] of [[-2.2, -2.2], [2.2, -2.2], [-2.2, 2.2], [2.2, 2.2]]) {
      const m = new THREE.Mesh(spikeGeo, spikeMat);
      m.position.set(sx, 0, sz);
      grp.add(m);
    }
    grp.position.set(wx, -1.4, wz);
    scene.add(grp);
    spikes.push({ group: grp, x: wx, z: wz, phase: spikes.length * 0.85, active: false });
  } else if (bumpers.length < 5 && i % 43 === 19) {
    const bm = new THREE.Mesh(bumperGeo, bumperMat);
    bm.position.set(wx, 1.3, wz);
    scene.add(bm);
    bumpers.push({ mesh: bm, x: wx, z: wz, cd: 0 });
  }
}

// 3 Paired Warp Portals
const warpColors = ['#a855f7', '#22d3ee', '#f59e0b'];
const warpGeo = new THREE.TorusGeometry(2.1, 0.28, 10, 24);
warpGeo.rotateX(Math.PI / 2);
for (let p = 0; p < 3 && openCells.length > 40; p++) {
  const idxA = Math.min(openCells.length - 1, Math.floor(((p * 2 + 1) / 8) * openCells.length));
  const idxB = Math.min(openCells.length - 1, Math.floor(((p * 2 + 4) / 8) * (openCells.length - 1)));
  if (!openCells[idxA] || !openCells[idxB] || idxA === idxB) continue;
  const [ax, az] = openCells[idxA];
  const [bx, bz] = openCells[idxB];
  if (lavaSet.has(`${ax},${az}`) || lavaSet.has(`${bx},${bz}`)) continue;
  const [wax, waz] = cellCenter(ax, az);
  const [wbx, wbz] = cellCenter(bx, bz);
  const wMat = new THREE.MeshBasicMaterial({ color: warpColors[p] });
  const mA = new THREE.Mesh(warpGeo, wMat); mA.position.set(wax, 0.45, waz); scene.add(mA);
  const mB = new THREE.Mesh(warpGeo, wMat); mB.position.set(wbx, 0.45, wbz); scene.add(mB);
  warps.push({ meshA: mA, meshB: mB, ax: wax, az: waz, bx: wbx, bz: wbz, color: warpColors[p] });
}

// 10 Golden Relic Keys in Dead-Ends
const keyGeo = new THREE.OctahedronGeometry(1.15, 0);
const keyMat = new THREE.MeshStandardMaterial({ color: '#facc15', emissive: '#f59e0b', emissiveIntensity: 0.65, metalness: 0.5, roughness: 0.2 });
const totalKeys = Math.min(10, deadEnds.length);
for (let i = 0; i < totalKeys; i++) {
  const idx = Math.floor((i / totalKeys) * deadEnds.length);
  const [gx, gz] = deadEnds[idx];
  const [wx, wz] = cellCenter(gx, gz);
  const mesh = new THREE.Mesh(keyGeo, keyMat);
  mesh.position.set(wx, 2.2, wz);
  mesh.castShadow = true;
  scene.add(mesh);
  keys.push({ mesh, gx, gz, x: wx, z: wz, collected: false });
}

// Key-Locked Grand Exit Portal at (GRID - 2, GRID - 2)
const [exitX, exitZ] = cellCenter(GRID - 2, GRID - 2);
const portalMat = new THREE.MeshStandardMaterial({ color: '#ef4444', emissive: '#dc2626', emissiveIntensity: 0.85 });
const portalRing = new THREE.Mesh(new THREE.TorusGeometry(3.6, 0.48, 12, 32), portalMat);
portalRing.position.set(exitX, 4.3, exitZ);
scene.add(portalRing);
const exitSign = makeBillboardSign('GRAND EXIT (LOCKED)', `Requires ${REQUIRED_KEYS} Relic Keys`, { w: 360, h: 96, scaleDiv: 42 });
exitSign.sprite.position.set(exitX, 9.8, exitZ);
scene.add(exitSign.sprite);

// Player, Controls & Multiplayer
const equipped = (() => {
  try { return JSON.parse(localStorage.getItem(`bv_equipped_${session.username}`)) || {}; } catch { return {}; }
})();
const avatar = createAvatar(session.displayName || session.username, { ...session, equipped });
scene.add(avatar.group);
const controls = createControls(canvas);
const body = createBody(checkpoints[0].spawn.x, checkpoints[0].spawn.y, checkpoints[0].spawn.z);

const roomId = resolveRoomId('dashblox-labyrinth');
const mp = createMultiplayerManager(scene, session, {
  roomId,
  onToast: (msg) => showBanner(msg),
});

// State
let currentStage = 0;
let keysFound = 0;
let elapsed = 0;
let won = false;
let deadCd = 0;
let warpCd = 0;
let lockWarnCd = 0;
let ambientOn = false;
const discovered = new Uint8Array(GRID * GRID);

function revealAround(gx, gz) {
  for (let dz = -1; dz <= 1; dz++) {
    for (let dx = -1; dx <= 1; dx++) {
      const nx = gx + dx, nz = gz + dz;
      if (nx >= 0 && nx < GRID && nz >= 0 && nz < GRID) discovered[nz * GRID + nx] = 1;
    }
  }
}

let bannerTimer = null;
function showBanner(msg) {
  const el = $('banner');
  if (!el) return;
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(bannerTimer);
  bannerTimer = setTimeout(() => el.classList.remove('show'), 2800);
}

function respawn() {
  const cp = checkpoints[currentStage] || checkpoints[0];
  body.pos.copy(cp.spawn);
  body.vel.set(0, 0, 0);
  body.grounded = false;
  body.ground = null;
}

let tabPaused = false;
window.addEventListener('blur', () => { tabPaused = true; });
window.addEventListener('focus', () => { tabPaused = false; });
document.addEventListener('visibilitychange', () => { tabPaused = document.hidden; });

function updateHud() {
  $('hud-name').textContent = session.displayName || session.username;
  let coins = 0;
  try { coins = Number(localStorage.getItem(`bv_coins_${session.username}`)) || 0; } catch { coins = 0; }
  $('hud-coins').textContent = `${coins.toLocaleString()} DB`;
  $('hud-stage').textContent = `CP ${currentStage}/${checkpoints.length - 1}`;
  $('hud-keys').textContent = `🔑 ${keysFound}/${totalKeys} (${REQUIRED_KEYS} req)`;
  $('hud-online').textContent = mp.count > 0 ? `🟢 ${mp.count + 1} Explorers` : '🟡 Solo Explorer';
  $('btn-mute').textContent = sfx.muted ? '🔇' : '🔊';
}

// Minimap Renderer
const miniCanvas = $('maze-minimap');
const miniCtx = miniCanvas ? miniCanvas.getContext('2d') : null;
function drawMinimap(px, pz) {
  if (!miniCtx) return;
  const mw = miniCanvas.width, mh = miniCanvas.height;
  const cs = mw / GRID;
  miniCtx.fillStyle = 'rgba(2, 6, 23, 0.92)';
  miniCtx.fillRect(0, 0, mw, mh);

  for (let z = 0; z < GRID; z++) {
    for (let x = 0; x < GRID; x++) {
      if (!discovered[z * GRID + x]) continue;
      if (maze[z][x] === 1 && !illusionSet.has(`${x},${z}`)) {
        miniCtx.fillStyle = '#334155';
      } else {
        miniCtx.fillStyle = lavaSet.has(`${x},${z}`) ? '#991b1b' : '#0f172a';
      }
      miniCtx.fillRect(x * cs, z * cs, cs + 0.5, cs + 0.5);
    }
  }
  for (const cp of checkpoints) {
    if (discovered[cp.gz * GRID + cp.gx]) {
      miniCtx.fillStyle = cp.stage <= currentStage ? '#22c55e' : '#38bdf8';
      miniCtx.fillRect(cp.gx * cs + 1, cp.gz * cs + 1, cs - 2, cs - 2);
    }
  }
  for (const k of keys) {
    if (!k.collected && discovered[k.gz * GRID + k.gx]) {
      miniCtx.fillStyle = '#facc15';
      miniCtx.beginPath();
      miniCtx.arc((k.gx + 0.5) * cs, (k.gz + 0.5) * cs, cs * 0.28, 0, Math.PI * 2);
      miniCtx.fill();
    }
  }
  miniCtx.fillStyle = keysFound >= REQUIRED_KEYS ? '#22d3ee' : '#ef4444';
  miniCtx.fillRect((GRID - 2) * cs + 1, (GRID - 2) * cs + 1, cs - 2, cs - 2);

  const pgx = px / CELL + (GRID - 1) / 2;
  const pgz = pz / CELL + (GRID - 1) / 2;
  miniCtx.fillStyle = '#ffffff';
  miniCtx.beginPath();
  miniCtx.arc((pgx + 0.5) * cs, (pgz + 0.5) * cs, cs * 0.36, 0, Math.PI * 2);
  miniCtx.fill();
}

// Wire Buttons & Keys
$('btn-respawn').onclick = () => { respawn(); sfx.click(); };
$('btn-mute').onclick = () => {
  const m = sfx.toggleMute();
  if (m) { stopAmbient(); ambientOn = false; }
  else { ambientOn = startAmbient('ruins'); }
  updateHud();
};
$('btn-leave').onclick = () => { stopAmbient(); mp.destroy(); location.href = 'home.html'; };
$('btn-hub').onclick = () => { stopAmbient(); mp.destroy(); location.href = 'home.html'; };
function resetRun() {
  currentStage = 0;
  keysFound = 0;
  elapsed = 0;
  won = false;
  deadCd = 0;
  warpCd = 0;
  lockWarnCd = 0;
  discovered.fill(0);
  for (const k of keys) {
    k.collected = false;
    k.mesh.visible = true;
  }
  portalMat.color.set('#ef4444');
  portalMat.emissive.set('#b91c1c');
  $('win-overlay').hidden = true;
  respawn();
  updateHud();
}

$('btn-replay').onclick = () => { resetRun(); sfx.click(); };
$('btn-copy-invite').onclick = async () => {
  const share = new URLSearchParams(location.search).get('room') || `${String(session.username || 'maze').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 18)}-maze`;
  const url = `${location.origin}${location.pathname}?room=${encodeURIComponent(share)}`;
  try { await navigator.clipboard.writeText(url); } catch {}
  showBanner(`🔗 Invite copied! Room: ${share}`);
};

controls.onKey = (e) => {
  sfx.unlock();
  if (!ambientOn && !sfx.muted) ambientOn = startAmbient('ruins');
  if (e.code === 'KeyR') { respawn(); return true; }
  if (e.code === 'KeyM') { $('btn-mute').click(); return true; }
  if (e.code === 'KeyL' || e.code === 'ShiftLeft' || e.code === 'ShiftRight') { controls.toggleShiftLock(); return true; }
  if (e.code === 'F9') { showBanner(`Quality: ${engine.toggleQuality().toUpperCase()}`); return true; }
  return false;
};

$('loading').classList.add('hide');
$('loading').hidden = true;
updateHud();

// Main Loop
const moveVec = new THREE.Vector3();
const _camTarget = new THREE.Vector3();
const _prevPos = new THREE.Vector3();
let last = performance.now();
let lastTimerStr = '';

function loop(now) {
  requestAnimationFrame(loop);
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  const t = now * 0.001;

  vfx.update(dt);
  portalRing.rotation.y += dt * 1.8;

  // Moving lava bridges
  for (const m of movers) {
    _prevPos.copy(m.part.pos);
    if (m.axis === 'x') m.part.pos.x = m.originX + Math.sin(t * m.speed) * m.amp;
    else m.part.pos.z = m.originZ + Math.sin(t * m.speed) * m.amp;
    m.part.delta.subVectors(m.part.pos, _prevPos);
  }

  // Crumbling bridges
  for (const c of crumblers) {
    if (c.state === 'idle') {
      if (body.grounded && body.ground === c.part) {
        c.state = 'shaking';
        c.timer = 0.55;
      }
    } else if (c.state === 'shaking') {
      c.timer -= dt;
      c.part.pos.x = c.baseX + (Math.random() - 0.5) * 0.35;
      c.part.pos.z = c.baseZ + (Math.random() - 0.5) * 0.35;
      if (c.timer <= 0) {
        c.state = 'fallen';
        c.timer = 3.0;
        c.part.solid = false;
        c.part.mesh.visible = false;
      }
    } else if (c.state === 'fallen') {
      c.timer -= dt;
      if (c.timer <= 0) {
        c.state = 'idle';
        c.part.pos.x = c.baseX;
        c.part.pos.z = c.baseZ;
        c.part.solid = true;
        c.part.mesh.visible = true;
      }
    }
  }

  // Pop-Up Spike Traps
  for (const s of spikes) {
    const cyc = (t * 1.45 + s.phase) % 3.2;
    const up = cyc > 1.9;
    s.active = up;
    const targetY = up ? 1.1 : -1.5;
    s.group.position.y += (targetY - s.group.position.y) * Math.min(1, 14 * dt);
    if (up && deadCd <= 0 && Math.abs(body.pos.x - s.x) < 3.6 && Math.abs(body.pos.z - s.z) < 3.6 && body.pos.y < 2.8) {
      deadCd = 0.6;
      sfx.hurt();
      vfx.burst(body.pos, '#f43f5e', 10, 12);
      showBanner('🗡️ Impaled by Spike Trap!');
      respawn();
    }
  }

  // Double-Speed Sweeping Lasers
  for (const l of lasers) {
    l.mesh.rotation.y = t * l.speed + l.phase;
    const dx = body.pos.x - l.x, dz = body.pos.z - l.z;
    if (deadCd <= 0 && Math.abs(body.pos.y - 1.9) < 2.2 && Math.hypot(dx, dz) < CELL * 0.45) {
      const ang = Math.atan2(dx, dz);
      const cross = Math.abs(Math.sin(ang - l.mesh.rotation.y)) * Math.hypot(dx, dz);
      if (cross < 1.15) {
        deadCd = 0.6;
        sfx.hurt();
        vfx.burst(body.pos, '#f43f5e', 10, 12);
        showBanner('⚡ Hit by Laser Sweep!');
        respawn();
      }
    }
  }

  // Spinning Knockback Bumpers
  for (const bm of bumpers) {
    bm.cd = Math.max(0, bm.cd - dt);
    bm.mesh.rotation.y += dt * 4.2;
    const dx = body.pos.x - bm.x, dz = body.pos.z - bm.z;
    const d = Math.hypot(dx, dz);
    if (bm.cd <= 0 && d < 3.1 && body.pos.y < 3.2) {
      bm.cd = 0.45;
      const nx = dx / (d || 1), nz = dz / (d || 1);
      body.vel.x = nx * 46;
      body.vel.z = nz * 46;
      body.vel.y = Math.max(body.vel.y, 18);
      body.grounded = false;
      sfx.launch();
      vfx.pulseRing(bm.mesh.position, '#ec4899', 5, 0.35);
    }
  }

  // Paired Warp Portals
  if (warpCd > 0) warpCd -= dt;
  for (const w of warps) {
    w.meshA.rotation.z += dt * 2;
    w.meshB.rotation.z -= dt * 2;
    if (warpCd <= 0 && body.pos.y < 3) {
      if (Math.hypot(body.pos.x - w.ax, body.pos.z - w.az) < 2.6) {
        warpCd = 1.6;
        body.pos.set(w.bx, 2.0, w.bz);
        sfx.portal();
        vfx.pulseRing(w.meshB.position, w.color, 6, 0.45);
        showBanner('🌀 Warped across the Labyrinth!');
      } else if (Math.hypot(body.pos.x - w.bx, body.pos.z - w.bz) < 2.6) {
        warpCd = 1.6;
        body.pos.set(w.ax, 2.0, w.az);
        sfx.portal();
        vfx.pulseRing(w.meshA.position, w.color, 6, 0.45);
        showBanner('🌀 Warped across the Labyrinth!');
      }
    }
  }

  if (!won && !tabPaused) {
    elapsed += dt;
    if (deadCd > 0) deadCd -= dt;
    if (lockWarnCd > 0) lockWarnCd -= dt;

    controls.moveVector(moveVec);
    const step = stepBody(body, parts, dt, moveVec, controls.jumpHeld(), { speedMult: 1.22 });
    if (step.jumped) {
      sfx.jump();
      hapticPattern('tap');
      vfx.squashStretch(avatar.group, { sx: 0.84, sy: 1.22, sz: 0.84, speed: 16 });
    }
    if (step.landed) {
      sfx.land();
      avatar.land();
      vfx.dustRing(body.pos, '#94a3b8');
      vfx.squashStretch(avatar.group, { sx: 1.22, sy: 0.76, sz: 1.22, speed: 15 });
    }

    if (moveVec.lengthSq() > 0.05) {
      const targetYaw = Math.atan2(moveVec.x, moveVec.z);
      let diff = targetYaw - avatar.group.rotation.y;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      avatar.group.rotation.y += diff * Math.min(1, 16 * dt);
    }
    avatar.group.position.copy(body.pos);
    const hSpeed = Math.hypot(body.vel.x, body.vel.z);
    const animState = !body.grounded ? (body.vel.y > 0 ? 'jump' : 'fall') : hSpeed > 0.8 ? 'walk' : 'idle';
    avatar.animate(animState, hSpeed, dt);
    mp.update(dt, body.pos, avatar.group.rotation.y, animState, hSpeed, currentStage, keysFound);

    if (body.pos.y < -12 || (deadCd <= 0 && kills.some(k => touching(body, k, 0.08)))) {
      deadCd = 0.6;
      sfx.hurt();
      vfx.burst(body.pos, '#ef4444', 10, 12);
      respawn();
    }

    for (const bp of bouncePads) {
      bp.cd = Math.max(0, bp.cd - dt);
      if (bp.cd <= 0 && touching(body, bp.part, 0.2)) {
        bp.cd = 0.4;
        body.vel.y = 74;
        body.grounded = false;
        sfx.launch();
        vfx.pulseRing(bp.part.pos, '#22d3ee', 5, 0.35);
      }
    }

    for (const cp of checkpoints) {
      if (cp.stage > currentStage && touching(body, cp.part, 0.35)) {
        currentStage = cp.stage;
        sfx.forge();
        vfx.pulseRing(cp.part.pos, '#22c55e', 6, 0.45);
        showBanner(`✅ Checkpoint ${currentStage} Reached!`);
        updateHud();
      }
    }

    for (const k of keys) {
      if (k.collected) continue;
      k.mesh.rotation.y += dt * 2.4;
      k.mesh.position.y = 2.2 + Math.sin(t * 3 + k.x) * 0.35;
      if (Math.hypot(body.pos.x - k.x, body.pos.z - k.z) < 3.4) {
        k.collected = true;
        k.mesh.visible = false;
        keysFound++;
        sfx.shard();
        vfx.burst(k.mesh.position, '#facc15', 10, 12);
        addCoins(session.username, 12);
        awardXp(session.username, 15);
        if (keysFound === REQUIRED_KEYS) {
          portalMat.color.set('#38bdf8');
          portalMat.emissive.set('#22d3ee');
          showBanner('🔓 GRAND EXIT UNLOCKED! Reach the Portal!');
        } else {
          showBanner(`🔑 Relic Key ${keysFound}/${totalKeys} (+12 DB)!`);
        }
        updateHud();
      }
    }

    // Key-Locked Grand Exit Portal
    if (Math.hypot(body.pos.x - exitX, body.pos.z - exitZ) < 4.5) {
      if (keysFound < REQUIRED_KEYS) {
        if (lockWarnCd <= 0) {
          lockWarnCd = 1.6;
          sfx.hurt();
          hapticPattern('hit');
          flashEdgeVignette('danger', 0.45);
          showBanner(`🔒 Exit Locked! Need ${REQUIRED_KEYS} Relic Keys (${keysFound}/${REQUIRED_KEYS})`);
        }
      } else {
        won = true;
        sfx.portal();
        hapticPattern('win');
        flashEdgeVignette('win', 0.85);
        vfx.burst(portalRing.position, '#38bdf8', 18, 16);
        const reward = 150 + keysFound * 20;
        addCoins(session.username, reward);
        awardXp(session.username, 140 + keysFound * 20);
        updateChallengeProgress(session.username, 'coins', reward);
        const score = Math.round(120000 / Math.max(1, elapsed)) + keysFound * 600;
        Promise.resolve(submitLeaderboardScore('labyrinth', score, Number(elapsed.toFixed(1)), session)).catch(() => {});
        $('win-time').textContent = `${elapsed.toFixed(1)}s`;
        $('win-keys').textContent = `${keysFound}/${totalKeys}`;
        $('win-overlay').hidden = false;
        updateHud();
      }
    }

    const gx = Math.max(0, Math.min(GRID - 1, Math.round(body.pos.x / CELL + (GRID - 1) / 2)));
    const gz = Math.max(0, Math.min(GRID - 1, Math.round(body.pos.z / CELL + (GRID - 1) / 2)));
    revealAround(gx, gz);
    drawMinimap(body.pos.x, body.pos.z);

    const tStr = `${elapsed.toFixed(1)}s`;
    if (tStr !== lastTimerStr) {
      lastTimerStr = tStr;
      $('hud-timer').textContent = tStr;
    }
  }

  _camTarget.set(body.pos.x, body.pos.y + 3.4, body.pos.z);
  controls.updateCamera(camera, _camTarget, dt);
  sun.position.set(body.pos.x + 60, body.pos.y + 120, body.pos.z + 50);
  sun.target.position.copy(body.pos);
  renderer.render(scene, camera);
}

requestAnimationFrame(loop);
