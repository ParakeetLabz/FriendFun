// Steal a Planet — Cosmic Conveyor, Buy/Steal Planets, Base Laser Shields, Slap Bat & AI Rivals.
import * as THREE from 'three';
import { requireSession, createEngine, createCameraJuice, createBoxPartFactory } from '../core/engine.js';
import { createVFX, flashEdgeVignette } from '../core/vfx.js';
import { createAvatar } from '../game/avatar.js';
import { createControls } from '../game/controls.js';
import { createBody, stepBody } from '../game/physics.js';
import { addCoins, awardXp, checkAutoBadges, updateChallengeProgress, recordWorldPlayed, completeStarterStep } from '../auth.js';
import { applyRealism } from '../settings.js';
import { ruinsSfx, sfx, startAmbient, stopAmbient, haptic, hapticPattern } from '../core/audio.js';
import { createMultiplayer } from '../multiplayer.js';
import { submitLeaderboardScore } from '../supabase.js';

const session = requireSession();
recordWorldPlayed(session.username, 'planet', 'Steal a Planet', 'planet.html');
const engine = createEngine({ fov: 60, far: 800, exposure: 1.1 });
const { canvas, renderer, camera } = engine;
const camJuice = createCameraJuice(camera);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x050816);
scene.fog = new THREE.Fog(0x050816, 130, 420);

scene.add(new THREE.HemisphereLight(0x93c5fd, 0x1e1b4b, 1.15));
const sun = new THREE.DirectionalLight(0xe0f2fe, 2.1);
sun.position.set(50, 100, 40);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
const sc = sun.shadow.camera;
sc.left = -95; sc.right = 95; sc.top = 95; sc.bottom = -95; sc.near = 1; sc.far = 320;
sun.shadow.bias = -0.0005;
scene.add(sun, sun.target);
applyRealism(renderer, sun, scene, { skyTop: '#020617', skyHorizon: '#1e1b4b', ground: '#0f172a', sunColor: '#93c5fd' });

// Starfield
const starGeo = new THREE.BufferGeometry();
const starPos = [];
for (let i = 0; i < 600; i++) {
  starPos.push((Math.random() - 0.5) * 450, 20 + Math.random() * 180, (Math.random() - 0.5) * 450);
}
starGeo.setAttribute('position', new THREE.Float32BufferAttribute(starPos, 3));
scene.add(new THREE.Points(starGeo, new THREE.PointsMaterial({ color: 0xffffff, size: 1.1 })));

const parts = [];
const addPart = createBoxPartFactory(scene, parts);
const vfx = createVFX(scene);

const tetherMat = new THREE.MeshBasicMaterial({ color: '#38bdf8', transparent: true, opacity: 0.75 });
const tetherMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 1, 8), tetherMat);
tetherMesh.visible = false;
scene.add(tetherMesh);
let heistAlarmTimer = 0;

// Planet Catalog
const PLANETS = [
  { id: 'moon', name: 'Mini Moon', rarity: 'Common', color: '#cbd5e1', ring: null, cost: 25, rate: 3, weight: 32 },
  { id: 'mars', name: 'Rusty Mars', rarity: 'Common', color: '#ef4444', ring: null, cost: 60, rate: 7, weight: 26 },
  { id: 'earth', name: 'Ocean Earth', rarity: 'Rare', color: '#3b82f6', ring: '#22c55e', cost: 140, rate: 16, weight: 18 },
  { id: 'venus', name: 'Cloud Venus', rarity: 'Rare', color: '#f59e0b', ring: null, cost: 240, rate: 28, weight: 12 },
  { id: 'saturn', name: 'Ringed Saturn', rarity: 'Epic', color: '#fde047', ring: '#fb923c', cost: 450, rate: 55, weight: 7 },
  { id: 'neptune', name: 'Ice Neptune', rarity: 'Epic', color: '#06b6d4', ring: '#38bdf8', cost: 750, rate: 95, weight: 3.5 },
  { id: 'jupiter', name: 'Molten Jupiter', rarity: 'Legendary', color: '#f97316', ring: '#facc15', cost: 1400, rate: 185, weight: 1.2 },
  { id: 'blackhole', name: 'Singularity', rarity: 'Mythic', color: '#0f172a', ring: '#a855f7', cost: 3000, rate: 450, weight: 0.4 },
];

const RARITY_COLOR = {
  Common: '#94a3b8', Rare: '#38bdf8', Epic: '#a855f7', Legendary: '#facc15', Mythic: '#f43f5e',
};

function makePlanetMesh(def) {
  const g = new THREE.Group();
  const isMythic = def.id === 'blackhole';
  const sphere = new THREE.Mesh(
    new THREE.SphereGeometry(1.35, 20, 16),
    new THREE.MeshStandardMaterial({
      color: def.color,
      emissive: isMythic ? '#7c3aed' : def.color,
      emissiveIntensity: isMythic ? 0.9 : 0.25,
      roughness: 0.35,
    }),
  );
  sphere.castShadow = true;
  g.add(sphere);

  if (def.ring) {
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(2.05, 0.16, 8, 28),
      new THREE.MeshBasicMaterial({ color: def.ring }),
    );
    ring.rotation.x = Math.PI * 0.42;
    ring.rotation.y = 0.25;
    g.add(ring);
  }
  return g;
}

// Arena Floor & Cosmic Conveyor
addPart({ size: [110, 4, 110], pos: [0, -2, 0], color: '#0f172a' });
// Conveyor lane down the center (x: -70 to +70? No, 100 wide: x = -48 to +48, z = 0)
addPart({ size: [96, 0.8, 8], pos: [0, 0.4, 0], color: '#1e293b' });
addPart({ size: [94, 0.2, 6], pos: [0, 0.85, 0], color: '#38bdf8', emissive: '#0ea5e9', emissiveIntensity: 0.55, solid: false });

// 4 Bases: Player (South z=+34), Rivals (North z=-34, East/West? Let's do 2 North + 2 South-ish or 4 quadrants!)
// Let's place 4 bases cleanly:
// Player: [0, 0, 34] (facing North)
// Rival 1 (NovaKai): [0, 0, -34]
// Rival 2 (AstroLuna): [-34, 0, -34] -> wait, conveyor is at z=0! So let's put 2 bases on South (x=-26, z=32 & x=+26, z=32) and 2 on North (x=-26, z=-32 & x=+26, z=-32)!
const BASE_SLOTS = [
  { id: 'player', name: session.displayName, x: -24, z: 32, dir: -1, color: '#22c55e', isPlayer: true },
  { id: 'rival1', name: 'NovaKai', x: 24, z: 32, dir: -1, color: '#3b82f6', isPlayer: false },
  { id: 'rival2', name: 'AstroLuna', x: -24, z: -32, dir: 1, color: '#a855f7', isPlayer: false },
  { id: 'rival3', name: 'VoidRex', x: 24, z: -32, dir: 1, color: '#f43f5e', isPlayer: false },
];

// Save / Load Player State
const saveKey = `bv_planet_${session.username}`;
let pSave = (() => {
  try {
    const raw = JSON.parse(localStorage.getItem(saveKey));
    if (raw && typeof raw === 'object') {
      return {
        cash: Number.isFinite(Number(raw.cash)) ? Math.max(0, Number(raw.cash)) : 125,
        steals: Number.isFinite(Number(raw.steals)) ? Math.max(0, Math.floor(Number(raw.steals))) : 0,
        slots: Array.isArray(raw.slots)
          ? Array.from({ length: 6 }, (_, i) => (typeof raw.slots[i] === 'string' && PLANETS.some((p) => p.id === raw.slots[i]) ? raw.slots[i] : null))
          : Array(6).fill(null),
      };
    }
  } catch { /* ignore */ }
  return { cash: 125, steals: 0, slots: Array(6).fill(null) };
})();
function saveGame() {
  try { localStorage.setItem(saveKey, JSON.stringify(pSave)); } catch { /* ignore */ }
}

const bases = BASE_SLOTS.map((cfg) => {
  addPart({ size: [34, 0.6, 26], pos: [cfg.x, 0.3, cfg.z], color: '#1e293b' });
  addPart({ size: [34.4, 0.35, 0.8], pos: [cfg.x, 0.55, cfg.z + cfg.dir * 13], color: cfg.color, emissive: cfg.color, solid: false });

  // Laser Shield Wall (blocks entry when locked!)
  const shield = addPart({
    size: [34, 9, 0.8],
    pos: [cfg.x, 4.5, cfg.z + cfg.dir * 12.8],
    color: cfg.color,
    emissive: cfg.color,
    emissiveIntensity: 0.85,
    solid: true,
    opacity: 0.35,
  });
  shield.mesh.visible = false;
  shield.solid = false;

  // 6 Pedestals (2 rows of 3)
  const pedestals = [];
  for (let i = 0; i < 6; i++) {
    const col = i % 3;
    const row = Math.floor(i / 3);
    const px = cfg.x + (col - 1) * 8;
    const pz = cfg.z + (row === 0 ? -cfg.dir * 3 : -cfg.dir * 9);
    addPart({ size: [4.2, 1.0, 4.2], pos: [px, 0.8, pz], color: '#334155', emissive: cfg.color, emissiveIntensity: 0.2 });
    pedestals.push({ x: px, y: 3.1, z: pz, planetId: null, mesh: null });
  }

  // Lock Button Pad & Vault Pad
  const lockPad = addPart({
    size: [4, 0.3, 4],
    pos: [cfg.x - 12, 0.65, cfg.z + cfg.dir * 9],
    color: '#06b6d4', emissive: '#22d3ee', solid: false,
  });
  const vaultPad = addPart({
    size: [4.5, 0.3, 4.5],
    pos: [cfg.x + 12, 0.65, cfg.z + cfg.dir * 9],
    color: '#22c55e', emissive: '#4ade80', solid: false,
  });

  if (cfg.isPlayer) {
    const mkPadSign = (txt, x, z, col) => {
      const c = document.createElement('canvas');
      c.width = 300; c.height = 80;
      const g = c.getContext('2d');
      g.fillStyle = 'rgba(15,23,42,0.85)';
      g.beginPath(); g.roundRect(6, 6, 288, 68, 16); g.fill();
      g.strokeStyle = col; g.lineWidth = 3; g.stroke();
      g.fillStyle = '#ffffff'; g.font = 'bold 26px Fredoka, sans-serif'; g.textAlign = 'center';
      g.fillText(txt, 150, 49);
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true }));
      sp.scale.set(6.5, 1.75, 1);
      sp.position.set(x, 3.2, z);
      scene.add(sp);
    };
    mkPadSign('🔒 Shield Lock', cfg.x - 12, cfg.z + cfg.dir * 9, '#22d3ee');
    mkPadSign('🪙 DashBitz Vault', cfg.x + 12, cfg.z + cfg.dir * 9, '#4ade80');
  }

  return {
    ...cfg,
    shield,
    shieldTimer: 0,
    shieldCd: 0,
    pedestals,
    lockPad,
    vaultPad,
    vault: 0,
    cash: cfg.isPlayer ? pSave.cash : 120 + Math.floor(Math.random() * 150),
  };
});

const playerBase = bases[0];

function setPedestalPlanet(ped, planetId) {
  if (ped.mesh) { disposeObj(ped.mesh); ped.mesh = null; }
  ped.planetId = planetId;
  if (planetId) {
    const def = PLANETS.find((p) => p.id === planetId);
    if (def) {
      ped.mesh = makePlanetMesh(def);
      ped.mesh.position.set(ped.x, ped.y, ped.z);
      scene.add(ped.mesh);
    }
  }
}

// Restore Player & Seed Rival Planets
pSave.slots.forEach((pid, idx) => {
  if (pid) setPedestalPlanet(playerBase.pedestals[idx], pid);
});
bases.slice(1).forEach((b, bi) => {
  setPedestalPlanet(b.pedestals[0], PLANETS[bi].id);
  setPedestalPlanet(b.pedestals[1], PLANETS[bi + 2].id);
  b.shieldTimer = 10 + bi * 5;
});

// Visible 3D AI Rival Guards patrolling their bases
const rivalBots = bases.slice(1).map((b, bi) => {
  const botAvatar = createAvatar(b.name, { avatarColor: b.color, equipped: { weapon: 'blaze_blade' } });
  const pos = new THREE.Vector3(b.x, 1, b.z - b.dir * 8);
  botAvatar.group.position.copy(pos);
  scene.add(botAvatar.group);
  return {
    base: b,
    avatar: botAvatar,
    pos,
    vel: new THREE.Vector3(),
    home: pos.clone(),
    phase: bi * 2.1,
    stunTimer: 0,
  };
});

// Cosmic Conveyor Planets
const lanePlanets = [];
let spawnTimer = 0;
function spawnLanePlanet() {
  if (lanePlanets.length >= 12) return;
  const totalW = PLANETS.reduce((s, p) => s + p.weight, 0);
  let r = Math.random() * totalW;
  let def = PLANETS[0];
  for (const p of PLANETS) { r -= p.weight; if (r <= 0) { def = p; break; } }
  const mesh = makePlanetMesh(def);
  mesh.position.set(-46, 2.7, 0);
  scene.add(mesh);
  lanePlanets.push({ def, mesh });
}
spawnLanePlanet();

// Player Setup
const equipped = (() => {
  try { return JSON.parse(localStorage.getItem(`bv_equipped_${session.username}`)) || {}; } catch { return {}; }
})();
const avatar = createAvatar(session.displayName, { ...session, equipped });
scene.add(avatar.group);
const body = createBody(playerBase.x, 2, playerBase.z);
const controls = createControls(canvas);

let carrying = null; // { def, mesh, fromBase, fromPed }
let batCd = 0;
let stunTimer = 0;

const mp = createMultiplayer({
  roomId: 'steal-a-planet',
  scene,
  session,
  equipped,
  onEvent(payload) {
    if (payload.type === 'bat' && payload.data?.targetId === mp.room.clientId) {
      stunTimer = 1.4;
      ruinsSfx.hurt();
      showBanner(`${payload.username} batted you!`);
      if (carrying) {
        disposeObj(carrying.mesh);
        if (carrying.fromBase) {
          const empty = carrying.fromBase.pedestals.find((p) => !p.planetId);
          if (empty) setPedestalPlanet(empty, carrying.def.id);
        }
        carrying = null;
      }
    } else if (payload.type === 'planet_heist' && payload.data) {
      showBanner(`🪐 ${payload.username} pulled off a heist on ${payload.data.planet} from ${payload.data.from}!`);
    }
  },
});

// UI Elements
const elCash = document.getElementById('hud-cash');
const elRate = document.getElementById('hud-rate');
const elSteals = document.getElementById('hud-steals');
const elPrompt = document.getElementById('prompt-pill');
elPrompt.onclick = () => { ruinsSfx.unlock(); ensureAmbient(); interact(); };
const elCarry = document.getElementById('carry-pill');
const elShield = document.getElementById('shield-pill');
const elBanner = document.getElementById('banner');
const elLb = document.getElementById('lb-body');

function showBanner(msg) {
  elBanner.textContent = msg;
  elBanner.classList.add('show');
  clearTimeout(showBanner._t);
  showBanner._t = setTimeout(() => elBanner.classList.remove('show'), 2200);
}

let lastSavedCash = Math.floor(playerBase.cash);
function syncPlayerSave(force = false) {
  const c = Math.floor(playerBase.cash);
  if (!force && c === lastSavedCash) return;
  lastSavedCash = c;
  pSave.cash = c;
  pSave.slots = playerBase.pedestals.map((p) => p.planetId);
  saveGame();
}

function disposeObj(obj) {
  if (!obj) return;
  scene.remove(obj);
  obj.traverse((o) => {
    if (o.geometry) o.geometry.dispose();
    if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => m.dispose());
  });
}

function interact() {
  if (carrying) return;

  // 1. Check Cosmic Lane Planets
  let bestLane = null, bestD = 5.5;
  for (const lp of lanePlanets) {
    const d = Math.hypot(body.pos.x - lp.mesh.position.x, body.pos.z - lp.mesh.position.z);
    if (d < bestD) { bestD = d; bestLane = lp; }
  }
  if (bestLane) {
    if (playerBase.cash < bestLane.def.cost) {
      showBanner(`Need $${bestLane.def.cost} StarCash for ${bestLane.def.name}!`);
      ruinsSfx.hurt();
      return;
    }
    if (!playerBase.pedestals.some((p) => !p.planetId)) {
      showBanner('Your base pedestals are full!');
      return;
    }
    playerBase.cash -= bestLane.def.cost;
    const idx = lanePlanets.indexOf(bestLane);
    lanePlanets.splice(idx, 1);
    carrying = { def: bestLane.def, mesh: bestLane.mesh, fromBase: null };
    ruinsSfx.shard();
    syncPlayerSave();
    showBanner(`Bought ${bestLane.def.name}! Bring it to your Base!`);
    return;
  }

  // 2. Check Rival Base Pedestals (STEAL!)
  for (const b of bases) {
    if (b.isPlayer || b.shieldTimer > 0) continue;
    for (const ped of b.pedestals) {
      if (!ped.planetId) continue;
      if (Math.hypot(body.pos.x - ped.x, body.pos.z - ped.z) < 4.5) {
        if (!playerBase.pedestals.some((p) => !p.planetId)) {
          showBanner('Your base pedestals are full! Sell a planet on your pad first.');
          return;
        }
        const def = PLANETS.find((p) => p.id === ped.planetId);
        const mesh = ped.mesh;
        ped.mesh = null;
        ped.planetId = null;
        carrying = { def, mesh, fromBase: b };
        ruinsSfx.portal();
        showBanner(`STOLE ${def.name} from ${b.name}! RUN HOME!`);
        return;
      }
    }
  }

  // 3. Check Own Base Pedestals (SELL!)
  let bestOwn = null, bestOwnD = 4.5;
  for (const ped of playerBase.pedestals) {
    if (!ped.planetId) continue;
    const d = Math.hypot(body.pos.x - ped.x, body.pos.z - ped.z);
    if (d < bestOwnD) { bestOwnD = d; bestOwn = ped; }
  }
  if (bestOwn) {
    const def = PLANETS.find((p) => p.id === bestOwn.planetId);
    const sellPrice = def ? Math.max(15, Math.round(def.cost * 0.7)) : 20;
    setPedestalPlanet(bestOwn, null);
    playerBase.cash += sellPrice;
    const db = Math.max(1, Math.floor(sellPrice / 40));
    addCoins(session.username, db);
    sfx.reward();
    vfx.burst(new THREE.Vector3(bestOwn.x, 3, bestOwn.z), '#4ade80', 10, 10);
    syncPlayerSave(true);
    showBanner(`Sold ${def?.name || 'Planet'} for $${sellPrice} StarCash (+${db} DB)!`);
  }
}

function swingBat() {
  if (batCd > 0) return;
  batCd = 0.42;
  avatar.swing();
  ruinsSfx.swing(0.95);
  mp.sendEvent('swing', {});
  const fwd = new THREE.Vector3(Math.sin(avatar.group.rotation.y), 0, Math.cos(avatar.group.rotation.y));
  const hitCenter = body.pos.clone().addScaledVector(fwd, 3.2);
  vfx.pulseRing(hitCenter, '#38bdf8', 5.5, 0.3);

  let hitSomething = false;
  for (const r of mp.remotes.values()) {
    if (body.pos.distanceTo(r.targetPos) < 8.5) {
      mp.sendEvent('bat', { targetId: r.clientId });
      ruinsSfx.hit(true);
      haptic(14);
      camJuice.addTrauma(0.22);
      showBanner(`🏏 Slapped ${r.displayName}!`);
      hitSomething = true;
    }
  }

  for (const bot of rivalBots) {
    if (body.pos.distanceTo(bot.pos) < 8.5) {
      const knock = new THREE.Vector3().subVectors(bot.pos, body.pos);
      knock.y = 0;
      if (knock.lengthSq() < 0.01) knock.copy(fwd);
      knock.normalize();
      bot.vel.set(knock.x * 32, 14, knock.z * 32);
      bot.stunTimer = 3.0;
      bot.avatar.showBubble('😵 OOF!');
      playerBase.cash += 15;
      pSave.cash = playerBase.cash;
      vfx.burst(bot.pos.clone().setY(bot.pos.y + 2.5), '#fde047', 12, 12);
      ruinsSfx.hit(true);
      haptic(14);
      camJuice.addTrauma(0.22);
      showBanner(`🏏 Slapped ${bot.base.name}! +$15 StarCash!`);
      hitSomething = true;
    }
  }

  // Bash Rival Laser Shields to break in faster!
  if (!hitSomething) {
    for (const b of bases) {
      if (b.isPlayer || b.shieldTimer <= 0) continue;
      if (Math.abs(body.pos.x - b.x) < 15 && Math.abs(body.pos.z - b.z) < 13) {
        b.shieldTimer = Math.max(0, b.shieldTimer - 10);
        vfx.burst(hitCenter.clone().setY(3), '#f43f5e', 10, 10);
        ruinsSfx.hit(true);
        camJuice.addTrauma(0.18);
        showBanner(b.shieldTimer <= 0 ? `💥 Shattered ${b.name}'s Shield!` : `⚡ Damaged ${b.name}'s Shield! (${Math.ceil(b.shieldTimer)}s)`);
        break;
      }
    }
  }
}

let ambientStarted = false;
function ensureAmbient() {
  if (!ambientStarted && !ruinsSfx.muted) {
    ambientStarted = startAmbient('planet');
  }
}

let paused = false;
let tabPaused = false;
window.addEventListener('blur', () => { tabPaused = true; });
window.addEventListener('focus', () => { tabPaused = false; });
document.addEventListener('visibilitychange', () => { tabPaused = document.hidden; });

const btnMute = document.getElementById('btn-mute');
btnMute.textContent = ruinsSfx.muted ? '🔇' : '🔊';
controls.onKey = (e) => {
  ruinsSfx.unlock();
  ensureAmbient();
  if (e.code === 'Escape' || e.code === 'KeyP') {
    paused = !paused;
    showBanner(paused ? '⏸️ PAUSED (Press P/Esc to Resume)' : '▶ RESUMED');
    return true;
  }
  if (paused) return false;
  if (e.code === 'KeyE') { interact(); return true; }
  if (e.code === 'KeyF') { swingBat(); return true; }
  if (e.code === 'KeyL') { controls.toggleShiftLock(); return true; }
  if (e.code === 'KeyM') {
    const m = ruinsSfx.toggleMute();
    btnMute.textContent = m ? '🔇' : '🔊';
    if (m) { stopAmbient(); ambientStarted = false; }
    else ensureAmbient();
    return true;
  }
  return false;
};
canvas.addEventListener('pointerdown', (e) => {
  ruinsSfx.unlock();
  ensureAmbient();
  if (e.button === 0) swingBat();
});

document.getElementById('btn-leave').onclick = () => { syncPlayerSave(true); location.href = 'home.html'; };
btnMute.onclick = () => {
  const m = ruinsSfx.toggleMute();
  btnMute.textContent = m ? '🔇' : '🔊';
  if (m) { stopAmbient(); ambientStarted = false; }
  else ensureAmbient();
};
document.getElementById('loading').classList.add('hide');

window.addEventListener('dashblox:coop-boost', (e) => {
  const sender = e.detail?.sender || 'A friend';
  playerBase.cash += 150;
  playerBase.shieldTimer = Math.max(playerBase.shieldTimer, 20);
  syncPlayerSave(true);
  showBanner(`⚡ ${sender} boosted your Base Shield (20s) & sent +$150 StarCash!`);
});

const moveVec = new THREE.Vector3();
let last = performance.now();
let lbTimer = 0;

function loop(now) {
  requestAnimationFrame(loop);
  const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
  last = now;
  if (paused || tabPaused) {
    renderer.render(scene, camera);
    return;
  }
  batCd = Math.max(0, batCd - dt);
  stunTimer = Math.max(0, stunTimer - dt);

  // Player Movement
  controls.moveVector(moveVec);
  const res = stepBody(body, parts, dt, stunTimer > 0 ? new THREE.Vector3() : moveVec, controls.jumpHeld(), { speedMult: carrying ? 0.92 : 1.2 });
  if (res.jumped) ruinsSfx.jump();
  if (res.landed) { ruinsSfx.land(); avatar.land(); }
  if (body.pos.y < -18) { body.pos.set(playerBase.x, 3, playerBase.z); body.vel.set(0, 0, 0); }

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
  vfx.update(dt);

  // Update 3D AI Rival Guards
  for (const bot of rivalBots) {
    if (bot.stunTimer > 0) {
      bot.stunTimer -= dt;
      bot.vel.y -= 36 * dt;
      bot.pos.addScaledVector(bot.vel, dt);
      if (bot.pos.y < 1) { bot.pos.y = 1; bot.vel.y = 0; bot.vel.x *= 0.86; bot.vel.z *= 0.86; }
      bot.avatar.animate('fall', 0, dt);
    } else {
      bot.phase += dt * 1.1;
      const tx = bot.home.x + Math.sin(bot.phase) * 7.5;
      const tz = bot.home.z + Math.cos(bot.phase * 0.7) * 4.5;
      const dx = tx - bot.pos.x;
      const dz = tz - bot.pos.z;
      bot.pos.x += dx * Math.min(1, 3.2 * dt);
      bot.pos.z += dz * Math.min(1, 3.2 * dt);
      bot.pos.y += (1 - bot.pos.y) * Math.min(1, 6 * dt);
      if (Math.hypot(dx, dz) > 0.05) bot.avatar.group.rotation.y = Math.atan2(dx, dz);
      bot.avatar.animate('walk', 6, dt);
    }
    bot.avatar.group.position.copy(bot.pos);
  }

  // Carrying Planet visual + energy tether + heist alarm
  if (carrying) {
    const bob = Math.sin(now * 0.006) * 0.38;
    const py = body.pos.y + 7.2 + bob;
    carrying.mesh.position.set(body.pos.x, py, body.pos.z);
    carrying.mesh.rotation.y += dt * 2.5;
    tetherMesh.visible = true;
    tetherMesh.position.set(body.pos.x, (body.pos.y + 3.4 + py) * 0.5, body.pos.z);
    tetherMesh.scale.set(1, Math.max(0.5, py - (body.pos.y + 3.4)), 1);
    tetherMat.color.set(carrying.fromBase ? '#f43f5e' : '#38bdf8');
    if (carrying.fromBase) {
      heistAlarmTimer -= dt;
      if (heistAlarmTimer <= 0) {
        heistAlarmTimer = 0.85;
        vfx.pulseRing(body.pos, '#f43f5e', 6.5, 0.5);
        ruinsSfx.hurt();
      }
    }
    // Check if player returned to their base
    if (Math.abs(body.pos.x - playerBase.x) < 15 && Math.abs(body.pos.z - playerBase.z) < 12) {
      const slot = playerBase.pedestals.find((p) => !p.planetId);
      if (slot) {
        disposeObj(carrying.mesh);
        tetherMesh.visible = false;
        setPedestalPlanet(slot, carrying.def.id);
        vfx.burst(body.pos, '#facc15', 10, 12);
        if (carrying.fromBase) {
          pSave.steals += 1;
          addCoins(session.username, 25);
          updateChallengeProgress(session.username, 'coins', 25);
          awardXp(session.username, 30);
          completeStarterStep(session.username, 'play_game');
          checkAutoBadges(session.username, { obbyWon: true });
          sfx.win();
          hapticPattern('win');
          flashEdgeVignette('win', 0.85);
          camJuice.impact({ trauma: 0.35, fov: 6, stop: 0.045 });
          vfx.confetti(body.pos.clone().setY(body.pos.y + 3), 26);
          mp.sendEvent?.('planet_heist', { planet: carrying.def.name, from: carrying.fromBase.name });
          mp.announceActivity?.(`${session.displayName} stole ${carrying.def.name} in Steal a Planet!`, '🪐');
          showBanner(`HEIST COMPLETE! +25 DashBitz!`);
        } else {
          awardXp(session.username, 10);
          sfx.reward();
          vfx.sparkles(body.pos.clone().setY(body.pos.y + 2.5), '#38bdf8', 10, 9);
          showBanner(`${carrying.def.name} placed! Generating $${carrying.def.rate}/s`);
        }
        ruinsSfx.forge();
        carrying = null;
        syncPlayerSave(true);
        submitLeaderboardScore('planet', Math.floor(playerBase.cash) + pSave.steals * 500, null, session);
      }
    }
  } else {
    tetherMesh.visible = false;
  }

  // Spawn & Move Cosmic Lane Planets
  spawnTimer += dt;
  if (spawnTimer >= 2.6) { spawnTimer = 0; spawnLanePlanet(); }
  for (let i = lanePlanets.length - 1; i >= 0; i--) {
    const lp = lanePlanets[i];
    lp.mesh.position.x += 7.5 * dt;
    lp.mesh.rotation.y += dt * 1.4;
    if (lp.mesh.position.x > 46) {
      disposeObj(lp.mesh);
      lanePlanets.splice(i, 1);
    }
  }

  // Bases: Income, Shields, Collector Pads
  for (const b of bases) {
    b.shieldTimer = Math.max(0, b.shieldTimer - dt);
    b.shieldCd = Math.max(0, b.shieldCd - dt);
    b.shield.mesh.visible = b.shieldTimer > 0;
    b.shield.solid = b.shieldTimer > 0;

    let rate = 0;
    for (const ped of b.pedestals) {
      if (ped.planetId && ped.mesh) {
        ped.mesh.rotation.y += dt * 1.2;
        const def = PLANETS.find((p) => p.id === ped.planetId);
        if (def) rate += def.rate;
      }
    }
    b.cash += rate * dt * 1.6;
    b.vault += rate * dt * 1.6;

    if (b.isPlayer) {
      // Lock Base Pad
      if (Math.hypot(body.pos.x - b.lockPad.pos.x, body.pos.z - b.lockPad.pos.z) < 3.0 && b.shieldCd <= 0) {
        b.shieldTimer = 30;
        b.shieldCd = 45;
        ruinsSfx.forge();
        showBanner('BASE LASER SHIELD LOCKED (30s)!');
      }
      // Collect Bonus DashBitz Vault Pad
      if (Math.hypot(body.pos.x - b.vaultPad.pos.x, body.pos.z - b.vaultPad.pos.z) < 3.2 && b.vault >= 15) {
        const gain = Math.floor(b.vault);
        b.vault -= gain;
        const db = Math.max(1, Math.floor(gain / 25));
        addCoins(session.username, db);
        updateChallengeProgress(session.username, 'coins', db);
        const xpGain = Math.min(20, Math.max(4, db));
        awardXp(session.username, xpGain);
        completeStarterStep(session.username, 'play_game');
        syncPlayerSave(true);
        submitLeaderboardScore('planet', Math.floor(playerBase.cash) + pSave.steals * 500, null, session);
        ruinsSfx.shard();
        sfx.coin(Math.min(8, Math.ceil(db / 5)));
        hapticPattern('combo');
        flashEdgeVignette('combo', 0.5);
        vfx.sparkles(body.pos.clone().setY(body.pos.y + 2.5), '#fde047', 10, 9);
        showBanner(`Vault Claimed! +${db} DashBitz`);
      }
    } else {
      // AI Rival collects & locks periodically
      if (b.vault > 80) { b.cash += b.vault; b.vault = 0; }
      if (b.shieldCd <= 0 && Math.random() < 0.005) { b.shieldTimer = 20; b.shieldCd = 40; }
    }
  }

  // Prompt Check
  let promptTxt = '';
  if (!carrying) {
    const nearLane = lanePlanets.find((lp) => Math.hypot(body.pos.x - lp.mesh.position.x, body.pos.z - lp.mesh.position.z) < 5.5);
    if (nearLane) promptTxt = `[E] Buy ${nearLane.def.name} ($${nearLane.def.cost} • $${nearLane.def.rate}/s)`;
    else {
      for (const b of bases) {
        if (b.isPlayer || b.shieldTimer > 0) continue;
        const ped = b.pedestals.find((p) => p.planetId && Math.hypot(body.pos.x - p.x, body.pos.z - p.z) < 4.5);
        if (ped) {
          const def = PLANETS.find((p) => p.id === ped.planetId);
          promptTxt = `[E] STEAL ${def.name} from ${b.name}!`;
          break;
        }
      }
      if (!promptTxt) {
        const ownPed = playerBase.pedestals.find((p) => p.planetId && Math.hypot(body.pos.x - p.x, body.pos.z - p.z) < 4.5);
        if (ownPed) {
          const def = PLANETS.find((p) => p.id === ownPed.planetId);
          const sellPrice = def ? Math.max(15, Math.round(def.cost * 0.7)) : 20;
          promptTxt = `[E] Sell ${def?.name || 'Planet'} (+$${sellPrice})`;
        }
      }
    }
  }
  elPrompt.hidden = !promptTxt;
  if (promptTxt) elPrompt.textContent = promptTxt;

  // HUD
  const myRate = playerBase.pedestals.reduce((s, p) => {
    const def = p.planetId ? PLANETS.find((x) => x.id === p.planetId) : null;
    return s + (def ? def.rate : 0);
  }, 0);
  elCash.textContent = `$${Math.floor(playerBase.cash).toLocaleString()}`;
  elRate.textContent = `$${myRate}/s • Vault: $${Math.floor(playerBase.vault)}`;
  elSteals.textContent = pSave.steals;
  elCarry.textContent = carrying ? `Carrying: ${carrying.def.name}` : 'Hands Free';
  elShield.textContent = playerBase.shieldTimer > 0
    ? `Shield: ${Math.ceil(playerBase.shieldTimer)}s`
    : playerBase.shieldCd > 0 ? `Cooldown: ${Math.ceil(playerBase.shieldCd)}s` : 'Shield Ready (Pad)';

  lbTimer += dt;
  if (lbTimer >= 0.7) {
    lbTimer = 0;
    syncPlayerSave();
    const myPlanets = playerBase.pedestals.filter((p) => p.planetId).length;
    const rows = [
      { name: session.displayName, planets: myPlanets, cash: Math.floor(playerBase.cash), me: true },
      ...[...mp.remotes.values()].map((r) => ({ name: r.displayName, planets: r.stage || 0, cash: Math.floor(r.coins || 0), me: false })),
    ].sort((a, b) => (b.planets - a.planets) || (b.cash - a.cash));
    elLb.innerHTML = rows.map((r) => `
      <tr class="${r.me ? 'me' : ''}"><td>${String(r.name).replace(/[<>&"']/g, '')}</td><td>${r.planets}/6</td><td>$${r.cash.toLocaleString()}</td></tr>
    `).join('');
  }

  mp.update(dt, body.pos, avatar.group.rotation.y, animState, Math.hypot(body.vel.x, body.vel.z), playerBase.pedestals.filter((p) => p.planetId).length, Math.floor(playerBase.cash), {
    yaw: controls.yaw,
    pitch: controls.pitch,
    pos: [camera.position.x, camera.position.y, camera.position.z],
    fov: camera.fov,
  });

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
  camJuice.update(dt);
  sun.position.set(body.pos.x + 50, body.pos.y + 100, body.pos.z + 40);
  sun.target.position.copy(body.pos);
  renderer.render(scene, camera);
}

requestAnimationFrame(loop);
