// Sky-Forge Tycoon Server — 3D Conveyor, Droppers, Upgraders, Walk-On Pads, AI Neighbor Plots & Persistence.
import * as THREE from 'three';
import { requireSession, createEngine, makeSkyTexture, makeBillboardSign, createBoxPartFactory } from '../core/engine.js';
import { createVFX, flashEdgeVignette } from '../core/vfx.js';
import { createAvatar } from '../game/avatar.js';
import { createControls } from '../game/controls.js';
import { createBody, stepBody } from '../game/physics.js';
import { addCoins, updateChallengeProgress, awardXp, recordWorldPlayed, completeStarterStep } from '../auth.js';
import { applyRealism } from '../settings.js';
import { ruinsSfx, sfx, hapticPattern } from '../core/audio.js';
import { createMultiplayer } from '../multiplayer.js';
import { submitLeaderboardScore } from '../supabase.js';
import { initSecrets, bindWordSecret } from '../core/secrets.js';

const session = requireSession();
recordWorldPlayed(session.username, 'tycoon', 'Sky-Forge Tycoon', 'tycoon.html');
const engine = createEngine({ fov: 60, far: 800, exposure: 1.05 });
const { canvas, renderer, camera } = engine;

const scene = new THREE.Scene();
scene.background = makeSkyTexture('#0ea5e9', '#7dd3fc', '#fef9c3');
scene.fog = new THREE.Fog(0xbae6fd, 160, 520);

scene.add(new THREE.HemisphereLight(0xf0f9ff, 0x334155, 1.2));
const sun = new THREE.DirectionalLight(0xfff7ed, 2.3);
sun.position.set(60, 110, 50);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
const sc = sun.shadow.camera;
sc.left = -100; sc.right = 100; sc.top = 100; sc.bottom = -100; sc.near = 1; sc.far = 360;
sun.shadow.bias = -0.0005;
scene.add(sun, sun.target);
const vfx = createVFX(scene);
applyRealism(renderer, sun, scene);

const parts = [];
const addPart = createBoxPartFactory(scene, parts);

// Main Server Plaza + Player Plot + 2 AI Neighbor Plots
addPart({ size: [54, 4, 54], pos: [0, -2, 0], color: '#cbd5e1' }); // Player plot
addPart({ size: [54, 0.3, 1], pos: [0, 0.05, 26.5], color: '#22c55e', emissive: '#22c55e', solid: false });
addPart({ size: [54, 0.3, 1], pos: [0, 0.05, -26.5], color: '#22c55e', emissive: '#22c55e', solid: false });

// Bridges & Neighbor Plots
addPart({ size: [16, 1.4, 8], pos: [35, -0.7, 0], color: '#94a3b8' });
addPart({ size: [42, 4, 42], pos: [64, -2, 0], color: '#cbd5e1' }); // TurboRex plot
addPart({ size: [16, 1.4, 8], pos: [-35, -0.7, 0], color: '#94a3b8' });
addPart({ size: [42, 4, 42], pos: [-64, -2, 0], color: '#cbd5e1' }); // LunaBlox plot

// Label Helper
const makeLabel = (text, sub = '', bg = 'rgba(15,23,42,0.84)') =>
  makeBillboardSign(text, sub, { w: 360, h: 110, bg, subColor: '#4ade80', scaleDiv: 48 });

// Conveyor Belt on Player Plot (z = -18 to +14 at x = -6)
addPart({ size: [5.5, 1.2, 34], pos: [-6, 0.6, -2], color: '#1e293b' });
addPart({ size: [4.2, 0.2, 33], pos: [-6, 1.25, -2], color: '#334155', solid: false });
// Collector Furnace at end of conveyor (z = 15)
addPart({ size: [6.4, 4.2, 4.2], pos: [-6, 2.1, 16], color: '#0f172a', emissive: '#22c55e', emissiveIntensity: 0.45 });

// Save/Load State
const saveKey = `bv_tycoon_${session.username}`;
let state = (() => {
  try {
    const raw = JSON.parse(localStorage.getItem(saveKey));
    if (raw && typeof raw === 'object') {
      return {
        cash: Number.isFinite(Number(raw.cash)) ? Math.max(0, Number(raw.cash)) : 0,
        vault: Number.isFinite(Number(raw.vault)) ? Math.max(0, Number(raw.vault)) : 0,
        rebirths: Number.isFinite(Number(raw.rebirths)) ? Math.max(0, Math.floor(Number(raw.rebirths))) : 0,
        unlocked: Array.isArray(raw.unlocked) ? raw.unlocked.filter((x) => typeof x === 'string') : [],
        research: Object.assign({ speed: 0, purity: 0, drone: 0, surge: 0 }, raw.research && typeof raw.research === 'object' ? raw.research : {}),
      };
    }
  } catch { /* ignore */ }
  return { cash: 0, vault: 0, rebirths: 0, unlocked: [], research: { speed: 0, purity: 0, drone: 0, surge: 0 } };
})();
function saveState() {
  try { localStorage.setItem(saveKey, JSON.stringify(state)); } catch { /* ignore */ }
}

// Tycoon Upgrade Definitions
const UPGRADE_DEFS = [
  { id: 'dropper_1', name: 'Starter Dropper', cost: 0, padPos: [4, 0.15, -14], color: '#38bdf8', req: null },
  { id: 'belt_boost', name: 'Turbo Conveyor', cost: 40, padPos: [0, 0.15, -6], color: '#0ea5e9', req: 'dropper_1' },
  { id: 'dropper_2', name: 'Crystal Dropper', cost: 75, padPos: [0, 0.15, 2], color: '#2dd4bf', req: 'dropper_1' },
  { id: 'door_arch', name: 'Neon Entry Arch', cost: 90, padPos: [0, 0.15, 18], color: '#38bdf8', req: 'dropper_1' },
  { id: 'speed_pad', name: 'Speed Boost Pad', cost: 120, padPos: [-16, 0.15, -14], color: '#facc15', req: 'dropper_1' },
  { id: 'upgrader_1', name: 'Plasma Upgrader (2x)', cost: 140, padPos: [0, 0.15, 10], color: '#a855f7', req: 'dropper_2' },
  { id: 'control_desk', name: 'Holo Control Core (+15%)', cost: 160, padPos: [-16, 0.15, -6], color: '#22d3ee', req: 'dropper_2' },
  { id: 'walls', name: 'Forge Walls', cost: 180, padPos: [14, 0.15, -14], color: '#64748b', req: 'dropper_1' },
  { id: 'dropper_3', name: 'Gold Dropper', cost: 240, padPos: [14, 0.15, -6], color: '#facc15', req: 'upgrader_1' },
  { id: 'solar_panels', name: 'Solar Array (+$30/s)', cost: 280, padPos: [-16, 0.15, 16], color: '#3b82f6', req: 'walls' },
  { id: 'roof', name: 'Neon Skylight', cost: 320, padPos: [14, 0.15, 2], color: '#38bdf8', req: 'walls' },
  { id: 'east_belt', name: 'East Fusion Line', cost: 350, padPos: [14, 0.15, 10], color: '#ec4899', req: 'dropper_3' },
  { id: 'upgrader_2', name: 'Hyper Smelter (3x)', cost: 420, padPos: [0, 0.15, -14], color: '#f97316', req: 'dropper_3' },
  { id: 'laser_turret', name: 'Sky Laser Turrets', cost: 480, padPos: [-16, 0.15, -20], color: '#ef4444', req: 'roof' },
  { id: 'dropper_5', name: 'Diamond Dropper (East)', cost: 550, padPos: [18, 0.15, -16], color: '#38bdf8', req: 'east_belt' },
  { id: 'sky_deck', name: '2nd Floor Sky-Deck', cost: 600, padPos: [18, 0.15, 18], color: '#a855f7', req: 'roof' },
  { id: 'dropper_4', name: 'Quantum Core (West)', cost: 700, padPos: [0, 0.15, 14], color: '#ec4899', req: 'upgrader_2' },
  { id: 'upgrader_3', name: 'Laser Polish (2.5x East)', cost: 780, padPos: [18, 0.15, -2], color: '#22d3ee', req: 'dropper_5' },
  { id: 'dropper_6', name: 'Emerald Dropper (East)', cost: 950, padPos: [18, 0.15, 6], color: '#22c55e', req: 'upgrader_3' },
  { id: 'beacon_spire', name: 'Orbital Beacon Spire', cost: 1100, padPos: [-20, 0.15, 0], color: '#facc15', req: 'sky_deck' },
  { id: 'upgrader_4', name: 'Void Reactor (4x East)', cost: 1350, padPos: [18, 0.15, 12], color: '#a855f7', req: 'dropper_6' },
  { id: 'rebirth', name: 'Rebirth Shrine (+1x)', cost: 3000, padPos: [-16, 0.15, 22], color: '#facc15', req: 'upgrader_4', isRebirth: true },
];

const builtMeshes = [];
const droppers = [];
const upgraders = [];
const cubes = [];
const spinners = [];
const beltStripes = [];
let speedPadPart = null;

// Conveyor animated chevron stripes along West belt (x = -6)
for (let z = -16; z <= 12; z += 4) {
  const st = new THREE.Mesh(
    new THREE.BoxGeometry(3.4, 0.06, 0.45),
    new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.55 }),
  );
  st.position.set(-6, 1.38, z);
  scene.add(st);
  beltStripes.push(st);
}

function buildUpgradeVisual(def) {
  const mk = (opts) => {
    const p = addPart(opts);
    builtMeshes.push(p);
    return p;
  };
  if (def.id === 'dropper_1') {
    mk({ size: [3, 6, 3], pos: [-6, 3, -16], color: '#475569' });
    mk({ size: [2.2, 1.2, 4.2], pos: [-6, 5.4, -14.5], color: '#38bdf8', emissive: '#38bdf8' });
    droppers.push({ x: -6, y: 4.5, z: -13.5, rate: 1.3, val: 6, color: '#fb923c', timer: 0, line: 'west' });
  } else if (def.id === 'dropper_2') {
    mk({ size: [3, 6, 3], pos: [-6, 3, -7], color: '#334155' });
    mk({ size: [2.2, 1.2, 3.8], pos: [-6, 5.4, -5.5], color: '#2dd4bf', emissive: '#2dd4bf' });
    droppers.push({ x: -6, y: 4.5, z: -4.8, rate: 1.5, val: 16, color: '#22d3ee', timer: 0.4, line: 'west' });
  } else if (def.id === 'dropper_3') {
    mk({ size: [3, 6, 3], pos: [-6, 3, 1], color: '#475569' });
    mk({ size: [2.2, 1.2, 3.8], pos: [-6, 5.4, 2.5], color: '#facc15', emissive: '#facc15' });
    droppers.push({ x: -6, y: 4.5, z: 3.2, rate: 1.7, val: 38, color: '#facc15', timer: 0.8, line: 'west' });
  } else if (def.id === 'dropper_4') {
    mk({ size: [3.2, 6.5, 3.2], pos: [-6, 3.25, 8], color: '#1e293b' });
    mk({ size: [2.4, 1.4, 3.8], pos: [-6, 5.8, 9.5], color: '#ec4899', emissive: '#ec4899' });
    droppers.push({ x: -6, y: 4.8, z: 10.2, rate: 1.9, val: 95, color: '#e879f9', timer: 0.2, line: 'west' });
  } else if (def.id === 'upgrader_1') {
    mk({ size: [1.2, 5, 1.2], pos: [-9.2, 2.5, -1], color: '#a855f7', emissive: '#a855f7' });
    mk({ size: [1.2, 5, 1.2], pos: [-2.8, 2.5, -1], color: '#a855f7', emissive: '#a855f7' });
    mk({ size: [7.6, 1.2, 1.6], pos: [-6, 5.2, -1], color: '#a855f7', emissive: '#a855f7' });
    upgraders.push({ z: -1, mult: 2, line: 'west' });
  } else if (def.id === 'upgrader_2') {
    mk({ size: [1.2, 5, 1.2], pos: [-9.2, 2.5, 6], color: '#f97316', emissive: '#f97316' });
    mk({ size: [1.2, 5, 1.2], pos: [-2.8, 2.5, 6], color: '#f97316', emissive: '#f97316' });
    mk({ size: [7.6, 1.2, 1.6], pos: [-6, 5.2, 6], color: '#f97316', emissive: '#f97316' });
    upgraders.push({ z: 6, mult: 3, line: 'west' });
  } else if (def.id === 'east_belt') {
    mk({ size: [5.5, 1.2, 34], pos: [6, 0.6, -2], color: '#1e293b' });
    mk({ size: [4.2, 0.2, 33], pos: [6, 1.25, -2], color: '#ec4899', emissive: '#ec4899', solid: false });
    mk({ size: [6.4, 4.2, 4.2], pos: [6, 2.1, 16], color: '#0f172a', emissive: '#ec4899' });
  } else if (def.id === 'dropper_5') {
    mk({ size: [3, 6, 3], pos: [6, 3, -15], color: '#334155' });
    mk({ size: [2.2, 1.2, 3.8], pos: [6, 5.4, -13.5], color: '#38bdf8', emissive: '#38bdf8' });
    droppers.push({ x: 6, y: 4.5, z: -12.5, rate: 1.4, val: 65, color: '#38bdf8', timer: 0.3, line: 'east' });
  } else if (def.id === 'dropper_6') {
    mk({ size: [3, 6, 3], pos: [6, 3, 1], color: '#1e293b' });
    mk({ size: [2.2, 1.2, 3.8], pos: [6, 5.4, 2.5], color: '#22c55e', emissive: '#22c55e' });
    droppers.push({ x: 6, y: 4.5, z: 3.2, rate: 1.6, val: 140, color: '#4ade80', timer: 0.6, line: 'east' });
  } else if (def.id === 'upgrader_3') {
    mk({ size: [1.2, 5, 1.2], pos: [2.8, 2.5, -5], color: '#22d3ee', emissive: '#22d3ee' });
    mk({ size: [1.2, 5, 1.2], pos: [9.2, 2.5, -5], color: '#22d3ee', emissive: '#22d3ee' });
    mk({ size: [7.6, 1.2, 1.6], pos: [6, 5.2, -5], color: '#22d3ee', emissive: '#22d3ee' });
    upgraders.push({ z: -5, mult: 2.5, line: 'east' });
  } else if (def.id === 'upgrader_4') {
    mk({ size: [1.2, 5.5, 1.2], pos: [2.8, 2.75, 8], color: '#a855f7', emissive: '#a855f7' });
    mk({ size: [1.2, 5.5, 1.2], pos: [9.2, 2.75, 8], color: '#a855f7', emissive: '#a855f7' });
    mk({ size: [7.6, 1.4, 1.8], pos: [6, 5.6, 8], color: '#a855f7', emissive: '#a855f7' });
    upgraders.push({ z: 8, mult: 4, line: 'east' });
  } else if (def.id === 'door_arch') {
    mk({ size: [1.6, 8, 1.6], pos: [-5, 4, 22], color: '#334155' });
    mk({ size: [1.6, 8, 1.6], pos: [5, 4, 22], color: '#334155' });
    mk({ size: [12, 1.6, 1.8], pos: [0, 8.2, 22], color: '#38bdf8', emissive: '#38bdf8' });
  } else if (def.id === 'speed_pad') {
    speedPadPart = mk({ size: [4.2, 0.35, 4.2], pos: [-16, 0.25, -14], color: '#facc15', emissive: '#facc15', solid: false });
  } else if (def.id === 'control_desk') {
    mk({ size: [5, 2.2, 2.5], pos: [-17, 1.1, -6], color: '#1e293b' });
    const holo = mk({ size: [1.6, 1.6, 1.6], pos: [-17, 3.6, -6], color: '#22d3ee', emissive: '#22d3ee', solid: false });
    spinners.push(holo.mesh);
  } else if (def.id === 'walls') {
    mk({ size: [1.2, 9, 44], pos: [-24, 4.5, 0], color: '#475569' });
    mk({ size: [1.2, 9, 44], pos: [24, 4.5, 0], color: '#475569' });
    mk({ size: [48, 9, 1.2], pos: [0, 4.5, -22], color: '#475569' });
  } else if (def.id === 'roof') {
    mk({ size: [48, 0.8, 44], pos: [0, 9.4, 0], color: '#1e293b' });
    mk({ size: [36, 0.4, 32], pos: [0, 9.0, 0], color: '#38bdf8', emissive: '#38bdf8', solid: false });
  } else if (def.id === 'solar_panels') {
    [-12, 0, 12].forEach((sx) => {
      mk({ size: [8, 0.4, 10], pos: [sx, 10.6, -12], color: '#1d4ed8', emissive: '#3b82f6', solid: false });
    });
  } else if (def.id === 'laser_turret') {
    [-20, 20].forEach((tx) => {
      mk({ size: [2.5, 2.5, 2.5], pos: [tx, 10.8, 18], color: '#334155' });
      const head = mk({ size: [1.4, 1.2, 4.2], pos: [tx, 12.6, 18], color: '#ef4444', emissive: '#ef4444', solid: false });
      spinners.push(head.mesh);
    });
  } else if (def.id === 'sky_deck') {
    // Exterior stairs along East wall (step rise 1.2 <= 1.3 auto-climb!) + landing onto roof
    for (let i = 0; i < 8; i++) {
      mk({ size: [4.8, 1.2, 3.2], pos: [27.2, 0.6 + i * 1.2, 14 - i * 2.5], color: '#64748b' });
    }
    mk({ size: [6.0, 0.8, 6.0], pos: [26.5, 9.4, -6], color: '#38bdf8', emissive: '#38bdf8' });
    mk({ size: [48, 1.6, 0.6], pos: [0, 10.6, 21.7], color: '#a855f7', emissive: '#a855f7' });
    mk({ size: [48, 1.6, 0.6], pos: [0, 10.6, -21.7], color: '#a855f7', emissive: '#a855f7' });
  } else if (def.id === 'beacon_spire') {
    mk({ size: [3, 18, 3], pos: [0, 18, -16], color: '#1e293b' });
    const orb = mk({ size: [2.6, 2.6, 2.6], pos: [0, 28, -16], color: '#facc15', emissive: '#facc15', solid: false });
    spinners.push(orb.mesh);
  }
}

// Rebuild unlocked upgrades on load
state.unlocked.forEach((id) => {
  const def = UPGRADE_DEFS.find((d) => d.id === id);
  if (def && !def.isRebirth) buildUpgradeVisual(def);
});

// Buy Pads
const pads = UPGRADE_DEFS.map((def) => {
  const mesh = new THREE.Mesh(
    new THREE.BoxGeometry(4.4, 0.35, 4.4),
    new THREE.MeshStandardMaterial({ color: '#22c55e', emissive: '#22c55e', emissiveIntensity: 0.4 }),
  );
  mesh.position.set(...def.padPos);
  scene.add(mesh);
  const label = makeLabel(def.name, def.cost === 0 ? 'FREE!' : `$${def.cost}`);
  label.sprite.position.set(def.padPos[0], 3.2, def.padPos[2]);
  scene.add(label.sprite);
  return { def, mesh, label, cd: 0 };
});

// Cash Vault Collector Pad
const vaultPad = new THREE.Mesh(
  new THREE.BoxGeometry(5.2, 0.45, 5.2),
  new THREE.MeshStandardMaterial({ color: '#10b981', emissive: '#10b981', emissiveIntensity: 0.7 }),
);
vaultPad.position.set(-14, 0.22, 6);
scene.add(vaultPad);
const vaultLabel = makeLabel('Collect Vault', '$0');
vaultLabel.sprite.position.set(-14, 3.4, 6);
scene.add(vaultLabel.sprite);

function updateVaultLabel() {
  const g = vaultLabel.ctx;
  g.clearRect(0, 0, 360, 110);
  g.fillStyle = 'rgba(15,23,42,0.85)';
  g.beginPath(); g.roundRect(8, 8, 344, 94, 18); g.fill();
  g.strokeStyle = '#34d399'; g.lineWidth = 3; g.stroke();
  g.fillStyle = '#ffffff'; g.font = 'bold 26px Fredoka, sans-serif'; g.textAlign = 'center';
  g.fillText('Collect Vault', 180, 44);
  g.fillStyle = '#4ade80'; g.font = 'bold 30px Fredoka, sans-serif';
  g.fillText(`$${Math.floor(state.vault).toLocaleString()}`, 180, 84);
  vaultLabel.tex.needsUpdate = true;
}
updateVaultLabel();

// Player Avatar & Controls
const equipped = (() => {
  try { return JSON.parse(localStorage.getItem(`bv_equipped_${session.username}`)) || {}; } catch { return {}; }
})();
const avatar = createAvatar(session.displayName, { ...session, equipped });
scene.add(avatar.group);
const body = createBody(0, 2, 18);
const controls = createControls(canvas);

const mp = createMultiplayer({
  roomId: 'sky-forge-tycoon',
  scene,
  session,
  equipped,
});

const elCash = document.getElementById('hud-cash');
const elRate = document.getElementById('hud-rate');
const elRebirth = document.getElementById('hud-rebirth');
const elLb = document.getElementById('lb-body');
const elBanner = document.getElementById('banner');

function showBanner(msg) {
  elBanner.textContent = msg;
  elBanner.classList.add('show');
  clearTimeout(showBanner._t);
  showBanner._t = setTimeout(() => elBanner.classList.remove('show'), 2200);
}

function esc(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function updateLeaderboard() {
  const rows = [
    { name: session.displayName, cash: Math.floor(state.cash), rebirths: state.rebirths, me: true },
    ...[...mp.remotes.values()].map((r) => ({ name: r.displayName, cash: Math.floor(r.coins || 0), rebirths: r.stage || 0, me: false })),
  ].sort((a, b) => (b.rebirths - a.rebirths) || (b.cash - a.cash));

  const timerEl = document.querySelector('.timer-card .timer');
  if (timerEl) {
    const onlineCnt = mp.remotes.size + 1;
    timerEl.textContent = `${onlineCnt} ${onlineCnt === 1 ? 'Tycoon' : 'Tycoons'} Online`;
  }

  elLb.innerHTML = rows.map((r) => `
    <tr class="${r.me ? 'me' : ''}">
      <td>${esc(r.name)}</td>
      <td>$${r.cash.toLocaleString()}</td>
      <td>${r.rebirths}</td>
    </tr>
  `).join('');
}

function doRebirth() {
  state.rebirths += 1;
  state.cash = 0;
  state.vault = 0;
  state.unlocked = [];
  for (const p of builtMeshes) {
    const idx = parts.indexOf(p);
    if (idx >= 0) parts.splice(idx, 1);
    if (p.mesh.parent) p.mesh.parent.remove(p.mesh);
    p.mesh.geometry?.dispose();
    if (p.mesh.material) (Array.isArray(p.mesh.material) ? p.mesh.material : [p.mesh.material]).forEach((m) => m.dispose());
  }
  builtMeshes.length = 0;
  droppers.length = 0;
  upgraders.length = 0;
  spinners.length = 0;
  speedPadPart = null;
  for (const c of cubes) {
    scene.remove(c.mesh);
    c.mesh.geometry.dispose();
    c.mesh.material.dispose();
  }
  cubes.length = 0;
  addCoins(session.username, 200);
  updateChallengeProgress(session.username, 'coins', 200);
  awardXp(session.username, 60);
  saveState();
  updateVaultLabel();
  submitLeaderboardScore('tycoon', state.rebirths * 5000 + Math.floor(state.cash), null, session);
  mp.announceActivity?.(`${session.displayName} reached Rebirth ${state.rebirths} in Sky-Forge Tycoon!`, '🏭');
  ruinsSfx.portal();
  sfx.win();
  hapticPattern('win');
  flashEdgeVignette('win', 0.85);
  showBanner(`REBIRTH ${state.rebirths}! +200 DashBitz & Permanent ${state.rebirths + 1}x Cash!`);
}

const btnMute = document.getElementById('btn-mute');
btnMute.textContent = ruinsSfx.muted ? '🔇' : '🔊';
controls.onKey = (e) => {
  ruinsSfx.unlock();
  if (e.code === 'KeyL') { controls.toggleShiftLock(); return true; }
  if (e.code === 'KeyB') { toggleLab(); return true; }
  if (e.code === 'KeyE') { triggerOverdrive(); return true; }
  if (e.code === 'KeyF') { clearBeltJam(); return true; }
  if (e.code === 'KeyM') {
    const m = ruinsSfx.toggleMute();
    btnMute.textContent = m ? '🔇' : '🔊';
    return true;
  }
  return false;
};

document.getElementById('btn-leave').onclick = () => { saveState(); location.href = 'home.html'; };
btnMute.onclick = () => {
  const m = ruinsSfx.toggleMute();
  btnMute.textContent = m ? '🔇' : '🔊';
};
document.getElementById('loading').classList.add('hide');

const moveVec = new THREE.Vector3();
let last = performance.now();
let lbTimer = 0;
let vaultDirty = false;
let speedBoostTimer = 0;
let crateTimer = 14;
let activeCrate = null;
let goldenRushTimer = 0;
let rushCooldown = 45;
let vaultCombo = 0;
let vaultComboTimer = 0;

// Market Demand, Research Lab, Collector Drone & Random Factory Events
const LAB_TECHS = [
  { id: 'speed', name: 'Belt Overclock', max: 5, baseCost: 120, desc: (lv) => `+${(lv + 1) * 18}% Conveyor & Dropper Speed` },
  { id: 'purity', name: 'Smelt Purity', max: 5, baseCost: 150, desc: (lv) => `+${(lv + 1) * 25}% Ore Cube Value` },
  { id: 'drone', name: 'Collector Drone', max: 3, baseCost: 260, desc: (lv) => `Auto-banks ${[25, 45, 70][lv] || 70}% Vault every 8s` },
  { id: 'surge', name: 'Overdrive Core', max: 3, baseCost: 300, desc: () => 'Unlocks [E] Overdrive (2.5x Production)' },
];
let marketMult = 1.0;
let marketTimer = 24;
let overdriveTimer = 0;
let overdriveCd = 0;
let plasmaStormTimer = 0;
let beltJamActive = false;
let eventTimer = 28;
let droneTimer = 8;

const droneMesh = new THREE.Group();
const droneBody = new THREE.Mesh(new THREE.OctahedronGeometry(0.85, 0), new THREE.MeshStandardMaterial({ color: '#38bdf8', emissive: '#0284c7', emissiveIntensity: 0.7, metalness: 0.5, roughness: 0.25 }));
const droneRing = new THREE.Mesh(new THREE.TorusGeometry(1.15, 0.08, 8, 20), new THREE.MeshBasicMaterial({ color: '#facc15' }));
droneRing.rotation.x = Math.PI / 2;
droneMesh.add(droneBody, droneRing);
droneMesh.visible = (state.research?.drone || 0) > 0;
scene.add(droneMesh);

const elMarket = document.getElementById('hud-market');
const elLabModal = document.getElementById('lab-modal');
const elLabGrid = document.getElementById('lab-grid');
const btnLab = document.getElementById('btn-lab');
const btnOverdrive = document.getElementById('btn-overdrive');

function updateOverdriveBtn() {
  const lv = state.research?.surge || 0;
  btnOverdrive.hidden = lv <= 0;
  if (lv <= 0) return;
  if (overdriveTimer > 0) {
    btnOverdrive.textContent = `⚡ ${Math.ceil(overdriveTimer)}s`;
    btnOverdrive.disabled = true;
  } else if (overdriveCd > 0) {
    btnOverdrive.textContent = `⚡ ${Math.ceil(overdriveCd)}s CD`;
    btnOverdrive.disabled = true;
  } else {
    btnOverdrive.textContent = '⚡ Overdrive (E)';
    btnOverdrive.disabled = false;
  }
}

function renderLab() {
  elLabGrid.innerHTML = LAB_TECHS.map((t) => {
    const lv = state.research[t.id] || 0;
    const maxed = lv >= t.max;
    const cost = Math.round(t.baseCost * Math.pow(1.9, lv));
    return `
      <div class="lab-item">
        <div style="display:flex; justify-content:space-between; align-items:center;">
          <h4>${t.name}</h4>
          <span style="font-size:.75rem; color:#4ade80; font-weight:700;">Lv ${lv}/${t.max}</span>
        </div>
        <p>${t.desc(lv)}</p>
        <button class="btn ${maxed ? '' : 'btn-play'}" data-tech="${t.id}" ${maxed ? 'disabled' : ''} type="button">
          ${maxed ? 'MAXED' : `Upgrade — $${cost.toLocaleString()}`}
        </button>
      </div>
    `;
  }).join('');
  elLabGrid.querySelectorAll('button[data-tech]').forEach((btn) => {
    btn.onclick = () => {
      const t = LAB_TECHS.find((x) => x.id === btn.dataset.tech);
      if (!t) return;
      const lv = state.research[t.id] || 0;
      if (lv >= t.max) return;
      const cost = Math.round(t.baseCost * Math.pow(1.9, lv));
      if (state.cash < cost) {
        ruinsSfx.hurt();
        showBanner(`Need $${cost.toLocaleString()} Cash for ${t.name}!`);
        return;
      }
      state.cash -= cost;
      state.research[t.id] = lv + 1;
      if (t.id === 'drone') droneMesh.visible = true;
      updateOverdriveBtn();
      saveState();
      renderLab();
      sfx.reward();
      showBanner(`🔬 Researched ${t.name} Lv.${lv + 1}!`);
    };
  });
}

function toggleLab(force) {
  const next = typeof force === 'boolean' ? !force : !elLabModal.hidden;
  elLabModal.hidden = next;
  if (!next) renderLab();
}
btnLab.onclick = () => toggleLab();
document.getElementById('btn-lab-close').onclick = () => toggleLab(false);

function triggerOverdrive() {
  const lv = state.research?.surge || 0;
  if (lv <= 0 || overdriveTimer > 0 || overdriveCd > 0) return;
  overdriveTimer = 10 + lv * 2;
  overdriveCd = 42 - lv * 4;
  sfx.win();
  vfx.sparkles(body.pos.clone().setY(body.pos.y + 3), '#38bdf8', 18, 12);
  showBanner(`⚡ OVERDRIVE SURGE! 2.5x Production for ${overdriveTimer}s!`);
  updateOverdriveBtn();
}
btnOverdrive.onclick = triggerOverdrive;

function clearBeltJam() {
  if (!beltJamActive) return;
  beltJamActive = false;
  const bonus = 150 + state.rebirths * 100;
  state.cash += bonus;
  sfx.reward();
  vfx.burst(body.pos, '#facc15', 12, 10);
  saveState();
  showBanner(`🔧 Belt Jam Cleared! +$${bonus} Cash!`);
}

function spawnSkyCrate() {
  if (activeCrate) return;
  const g = new THREE.Group();
  const box = new THREE.Mesh(
    new THREE.BoxGeometry(2.6, 2.6, 2.6),
    new THREE.MeshStandardMaterial({ color: '#facc15', emissive: '#f59e0b', emissiveIntensity: 0.65, roughness: 0.25 }),
  );
  const beam = new THREE.Mesh(
    new THREE.CylinderGeometry(0.4, 0.4, 32, 10),
    new THREE.MeshBasicMaterial({ color: 0xfde047, transparent: true, opacity: 0.35 }),
  );
  beam.position.y = 16;
  g.add(box, beam);
  const cx = (Math.random() < 0.5 ? 1 : -1) * (16 + Math.random() * 6);
  const cz = -16 + Math.random() * 32;
  g.position.set(cx, 1.3, cz);
  scene.add(g);
  activeCrate = { group: g, x: cx, z: cz, life: 22 };
  showBanner('✨ Sky-Meteor Crate landed! Touch it for Cash & DashBitz!');
}

function disposeCrate(crate) {
  if (!crate) return;
  scene.remove(crate.group);
  crate.group.traverse((o) => {
    if (o.geometry) o.geometry.dispose();
    if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => m.dispose());
  });
}

function loop(now) {
  requestAnimationFrame(loop);
  if (document.hidden) { last = now; return; }
  const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
  last = now;
  speedBoostTimer = Math.max(0, speedBoostTimer - dt);

  // Player Movement
  controls.moveVector(moveVec);
  const res = stepBody(body, parts, dt, moveVec, controls.jumpHeld(), { speedMult: speedBoostTimer > 0 ? 1.75 : 1.15 });
  if (res.jumped) ruinsSfx.jump();
  if (res.landed) { ruinsSfx.land(); avatar.land(); }
  if (body.pos.y < -20) { body.pos.set(0, 4, 18); body.vel.set(0, 0, 0); }

  if (moveVec.lengthSq() > 0.05) {
    const targetYaw = Math.atan2(moveVec.x, moveVec.z);
    let diff = targetYaw - avatar.group.rotation.y;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    avatar.group.rotation.y += diff * Math.min(1, 16 * dt);
  }
  avatar.group.position.copy(body.pos);
  const animState = !body.grounded ? (body.vel.y > 0 ? 'jump' : 'fall') : moveVec.lengthSq() > 0.05 ? 'walk' : 'idle';
  avatar.animate(animState, Math.hypot(body.vel.x, body.vel.z), dt);

  // Spin holograms, turrets & conveyor stripes
  for (const sp of spinners) sp.rotation.y += dt * 1.6;
  vfx.update(dt);

  // Speed pad check
  if (speedPadPart && Math.hypot(body.pos.x - (-16), body.pos.z - (-14)) < 3.0 && body.pos.y < 3) {
    if (speedBoostTimer <= 1) { ruinsSfx.launch(); showBanner('⚡ TURBO SPRINT (15s)!'); }
    speedBoostTimer = 15;
  }

  // Solar Array passive income
  if (state.unlocked.includes('solar_panels')) {
    state.vault += 30 * (1 + state.rebirths) * dt;
    vaultDirty = true;
  }

  // Sky-Meteor Crate events
  crateTimer -= dt * (state.unlocked.includes('beacon_spire') ? 1.6 : 1.0);
  if (crateTimer <= 0) {
    crateTimer = 22;
    spawnSkyCrate();
  }
  if (activeCrate) {
    activeCrate.life -= dt;
    activeCrate.group.rotation.y += dt * 1.8;
    if (Math.hypot(body.pos.x - activeCrate.x, body.pos.z - activeCrate.z) < 3.4) {
      const bonusCash = 180 + state.rebirths * 120;
      state.cash += bonusCash;
      addCoins(session.username, 10);
      updateChallengeProgress(session.username, 'coins', 10);
      saveState();
      ruinsSfx.portal();
      showBanner(`🎁 Sky-Crate! +$${bonusCash} Cash & +10 DashBitz!`);
      disposeCrate(activeCrate);
      activeCrate = null;
    } else if (activeCrate.life <= 0) {
      disposeCrate(activeCrate);
      activeCrate = null;
    }
  }

  // Golden Ore Rush timed world event (20s of 2x ore value)
  if (goldenRushTimer > 0) {
    goldenRushTimer -= dt;
    if (goldenRushTimer <= 0) {
      goldenRushTimer = 0;
      showBanner('✨ Golden Ore Rush ended — back to normal!');
    }
  } else {
    rushCooldown -= dt;
    if (rushCooldown <= 0) {
      rushCooldown = 75;
      goldenRushTimer = 20;
      sfx.reward();
      vfx.sparkles(body.pos.clone().setY(body.pos.y + 3), '#facc15', 18, 12);
      showBanner('🌟 GOLDEN ORE RUSH! 2x Ore Value for 20s!');
    }
  }
  if (vaultComboTimer > 0) {
    vaultComboTimer -= dt;
    if (vaultComboTimer <= 0) vaultCombo = 0;
  }

  // Market Demand Cycle, Overdrive, Drone & Factory Events
  marketTimer -= dt;
  if (marketTimer <= 0) {
    marketTimer = 26;
    const tiers = [0.85, 1.0, 1.25, 1.55, 2.0];
    marketMult = tiers[Math.floor(Math.random() * tiers.length)];
    if (elMarket) {
      elMarket.textContent = marketMult >= 1.5 ? `🔥 ${marketMult}x BOOM!` : `📈 ${marketMult}x`;
      elMarket.classList.toggle('boom', marketMult >= 1.5);
    }
    if (marketMult >= 1.5) showBanner(`📈 SKY MARKET BOOM! Vault cash-ins pay ${marketMult}x!`);
  }
  if (overdriveTimer > 0) overdriveTimer = Math.max(0, overdriveTimer - dt);
  if (overdriveCd > 0) overdriveCd = Math.max(0, overdriveCd - dt);
  if (plasmaStormTimer > 0) plasmaStormTimer = Math.max(0, plasmaStormTimer - dt);
  updateOverdriveBtn();

  eventTimer -= dt;
  if (eventTimer <= 0 && droppers.length > 0) {
    eventTimer = 38;
    if (Math.random() < 0.55) {
      plasmaStormTimer = 14;
      showBanner('⚡ PLASMA STORM! All Upgraders give 2x multiplier for 14s!');
    } else if (!beltJamActive) {
      beltJamActive = true;
      showBanner('🔧 BELT JAM! Press [F] or walk onto the conveyor to clear for a Cash bonus!');
    }
  }
  if (beltJamActive && Math.abs(body.pos.x - (-6)) < 4 && Math.abs(body.pos.z) < 16) {
    clearBeltJam();
  }

  // Collector Drone Orbit + Auto-Bank
  const droneLv = state.research?.drone || 0;
  if (droneLv > 0) {
    droneMesh.visible = true;
    const tDrone = now * 0.0018;
    droneMesh.position.set(Math.cos(tDrone) * 14, 7.5 + Math.sin(tDrone * 2) * 0.8, Math.sin(tDrone) * 14);
    droneMesh.rotation.y += dt * 2.2;
    droneTimer -= dt;
    if (droneTimer <= 0 && state.vault >= 5) {
      droneTimer = 8;
      const pct = [0, 0.25, 0.45, 0.70][droneLv] || 0.7;
      const banked = Math.max(1, Math.floor(state.vault * pct));
      state.vault -= banked;
      const paid = Math.round(banked * marketMult);
      state.cash += paid;
      const db = Math.max(1, Math.floor(paid / 28));
      addCoins(session.username, db);
      updateVaultLabel();
      saveState();
      vfx.sparkles(droneMesh.position.clone(), '#38bdf8', 6, 8);
    }
  }

  // Droppers spawn cubes
  const rushMult = goldenRushTimer > 0 ? 2 : 1;
  const purityMult = 1 + (state.research?.purity || 0) * 0.25;
  const speedTechMult = 1 + (state.research?.speed || 0) * 0.18;
  const overdriveMult = overdriveTimer > 0 ? 2.5 : 1;
  const rebirthMult = (1 + state.rebirths) * (state.unlocked.includes('control_desk') ? 1.15 : 1.0) * rushMult * purityMult * overdriveMult;
  for (const d of droppers) {
    d.timer += dt * speedTechMult * (overdriveTimer > 0 ? 1.5 : 1) * (beltJamActive ? 0.4 : 1);
    if (d.timer >= d.rate && cubes.length < 65) {
      d.timer = 0;
      const oreColor = goldenRushTimer > 0 ? '#facc15' : d.color;
      const m = new THREE.Mesh(
        new THREE.BoxGeometry(1.1, 1.1, 1.1),
        new THREE.MeshStandardMaterial({ color: oreColor, emissive: oreColor, emissiveIntensity: goldenRushTimer > 0 ? 0.6 : 0.25, roughness: 0.25 }),
      );
      m.position.set(d.x + (Math.random() - 0.5) * 0.6, d.y, d.z);
      m.castShadow = true;
      scene.add(m);
      cubes.push({ mesh: m, val: d.val * rebirthMult, line: d.line || 'west', passed: new Set(), vy: 0, bounced: false });
    }
  }

  // Move cubes along conveyors + stripe scroll
  const beltSpeed = (state.unlocked.includes('belt_boost') ? 11.5 : 6.5) * speedTechMult * (beltJamActive ? 0.35 : 1);
  for (let i = 0; i < beltStripes.length; i++) {
    const st = beltStripes[i];
    st.position.z += beltSpeed * dt;
    if (st.position.z > 14) st.position.z -= 32;
  }
  for (let i = cubes.length - 1; i >= 0; i--) {
    const c = cubes[i];
    if (c.mesh.position.y > 1.9 || c.vy > 0) {
      c.vy -= 36 * dt;
      c.mesh.position.y += c.vy * dt;
      if (c.mesh.position.y <= 1.9) {
        c.mesh.position.y = 1.9;
        c.vy = !c.bounced ? 4.5 : 0;
        c.bounced = true;
      }
    }
    c.mesh.position.z += beltSpeed * dt;
    for (const u of upgraders) {
      if (u.line === c.line && !c.passed.has(u) && Math.abs(c.mesh.position.z - u.z) < 0.7) {
        c.passed.add(u);
        c.val *= u.mult * (plasmaStormTimer > 0 ? 2 : 1);
        c.mesh.scale.multiplyScalar(1.15);
      }
    }
    if (c.mesh.position.z >= 14.5) {
      state.vault += c.val;
      vaultDirty = true;
      vfx.burst(c.mesh.position, '#4ade80', 6, 9);
      vfx.pulseRing(c.mesh.position, '#22c55e', 3.5, 0.3);
      ruinsSfx.shard();
      scene.remove(c.mesh);
      c.mesh.geometry.dispose();
      c.mesh.material.dispose();
      cubes.splice(i, 1);
    }
  }

  // Collect Vault Pad (with Sky Market Demand Multiplier!)
  if (Math.hypot(body.pos.x - (-14), body.pos.z - 6) < 3.4 && body.pos.y < 3 && state.vault >= 1) {
    const collected = Math.floor(state.vault);
    state.vault -= collected;
    const paid = Math.round(collected * marketMult);
    state.cash += paid;
    const dbGain = Math.max(1, Math.floor(paid / 18));
    vaultCombo = Math.min(10, vaultCombo + 1);
    vaultComboTimer = 6;
    addCoins(session.username, dbGain);
    updateChallengeProgress(session.username, 'coins', dbGain);
    awardXp(session.username, Math.min(25, Math.max(3, Math.floor(dbGain / 2))));
    completeStarterStep(session.username, 'play_game');
    updateVaultLabel();
    saveState();
    submitLeaderboardScore('tycoon', state.rebirths * 5000 + Math.floor(state.cash), null, session);
    sfx.coin(vaultCombo);
    vfx.sparkles(body.pos.clone().setY(body.pos.y + 2.5), '#facc15', 10, 9);
    showBanner(`+$${paid.toLocaleString()} Cash (${marketMult}x Market • +${dbGain} DashBitz)`);
  }

  // Buy Pads
  for (const p of pads) {
    p.cd = Math.max(0, p.cd - dt);
    const owned = !p.def.isRebirth && state.unlocked.includes(p.def.id);
    const reqMet = !p.def.req || state.unlocked.includes(p.def.req);
    p.mesh.visible = !owned && reqMet;
    p.label.sprite.visible = !owned && reqMet;
    if (!p.mesh.visible) continue;

    const canAfford = state.cash >= p.def.cost;
    p.mesh.material.color.setHex(canAfford ? 0x22c55e : 0xef4444);
    p.mesh.material.emissive.setHex(canAfford ? 0x22c55e : 0x991b1b);

    if (canAfford && p.cd <= 0 && Math.hypot(body.pos.x - p.def.padPos[0], body.pos.z - p.def.padPos[2]) < 3.0 && body.pos.y < 3) {
      p.cd = 0.8;
      if (p.def.isRebirth) {
        doRebirth();
      } else {
        state.cash -= p.def.cost;
        state.unlocked.push(p.def.id);
        buildUpgradeVisual(p.def);
        awardXp(session.username, 12);
        completeStarterStep(session.username, 'play_game');
        saveState();
        ruinsSfx.forge();
        showBanner(`Unlocked ${p.def.name}!`);
      }
    }
  }

  mp.update(dt, body.pos, avatar.group.rotation.y, animState, Math.hypot(body.vel.x, body.vel.z), state.rebirths, Math.floor(state.cash), {
    yaw: controls.yaw,
    pitch: controls.pitch,
    pos: [camera.position.x, camera.position.y, camera.position.z],
    fov: camera.fov,
  });

  // HUD
  const estRate = droppers.reduce((sum, d) => {
    let m = rebirthMult;
    for (const u of upgraders) if (u.line === d.line) m *= u.mult;
    return sum + (d.val * m) / d.rate;
  }, 0) + (state.unlocked.includes('solar_panels') ? 30 * (1 + state.rebirths) : 0);
  elCash.textContent = `$${Math.floor(state.cash).toLocaleString()}`;
  elRate.textContent = `$${Math.round(estRate)}/s`;
  elRebirth.textContent = state.rebirths;

  lbTimer += dt;
  if (lbTimer >= 0.6) {
    lbTimer = 0;
    if (vaultDirty) { updateVaultLabel(); vaultDirty = false; }
    updateLeaderboard();
  }

  const spec = mp.getSpectateTarget?.();
  if (spec?.group) {
    if (mp.getSpectateMode?.() !== 'follow') {
      spec.group.visible = false;
      camera.position.set(spec.group.position.x, spec.group.position.y + 3.4, spec.group.position.z);
      const yaw = spec.hasCamPov ? spec.camYaw : (spec.group.rotation.y + Math.PI);
      const pitch = spec.hasCamPov ? -spec.camPitch : 0;
      camera.rotation.set(pitch, yaw, 0, 'YXZ');
    } else {
      spec.group.visible = true;
      controls.updateCamera(camera, new THREE.Vector3(spec.group.position.x, spec.group.position.y + 3.4, spec.group.position.z), dt);
    }
  } else {
    controls.updateCamera(camera, new THREE.Vector3(body.pos.x, body.pos.y + 3.4, body.pos.z), dt);
  }
  sun.position.set(body.pos.x + 60, body.pos.y + 110, body.pos.z + 50);
  sun.target.position.copy(body.pos);
  renderer.render(scene, camera);
}

window.addEventListener('dashblox:coop-boost', (e) => {
  const sender = e.detail?.sender || 'A friend';
  goldenRushTimer = Math.max(goldenRushTimer, 20);
  state.cash += 250;
  saveState();
  showBanner(`⚡ ${sender} triggered a 20s GOLDEN ORE RUSH (+$250) for your factory!`);
});

requestAnimationFrame(loop);

initSecrets();
bindWordSecret('stonks', 'tycoon_stonks', () => {
  state.cash += 500;
  goldenRushTimer = Math.max(goldenRushTimer, 15);
  showBanner('📈 STONKS! Market surge: +$500 Cash & 15s Golden Ore Rush!');
});
