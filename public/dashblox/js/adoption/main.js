// My Dog Adoption Center — Cozy 3D Shelter, Care & Needs, Upgrades, Adoptions & DashBitz Rewards.
import * as THREE from 'three';
import { requireSession, createEngine, createCameraJuice, makeSkyTexture, makeBillboardSign, createBoxPartFactory } from '../core/engine.js';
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
recordWorldPlayed(session.username, 'adoption', 'My Dog Adoption Center', 'adoption.html');
const engine = createEngine({ fov: 60, far: 800, exposure: 1.05 });
const { canvas, renderer, camera } = engine;
const camJuice = createCameraJuice(camera);

const scene = new THREE.Scene();
scene.background = makeSkyTexture('#38bdf8', '#bae6fd', '#fef3c7');
scene.fog = new THREE.Fog(0xe0f2fe, 150, 480);

scene.add(new THREE.HemisphereLight(0xfef9c3, 0x4d7c0f, 1.2));
const sun = new THREE.DirectionalLight(0xfffbeb, 2.3);
sun.position.set(55, 110, 45);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
const sc = sun.shadow.camera;
sc.left = -90; sc.right = 90; sc.top = 90; sc.bottom = -90; sc.near = 1; sc.far = 320;
sun.shadow.bias = -0.0005;
scene.add(sun, sun.target);
applyRealism(renderer, sun, scene, { skyTop: '#38bdf8', skyHorizon: '#fef9c3', ground: '#4d7c0f' });

const parts = [];
const addPart = createBoxPartFactory(scene, parts);
const vfx = createVFX(scene);

// Cozy Grassy Yard & Wooden Deck
addPart({ size: [120, 4, 120], pos: [0, -2, 0], color: '#65a30d' }); // Grass
addPart({ size: [54, 0.5, 42], pos: [0, 0.25, -8], color: '#fef3c7' }); // Main Adoption Patio
addPart({ size: [12, 0.35, 16], pos: [0, 0.2, 21], color: '#e2e8f0' }); // Walkway

// Adoption Center Arch & Sign
addPart({ size: [2, 10, 2], pos: [-8, 5, 13], color: '#b45309' });
addPart({ size: [2, 10, 2], pos: [8, 5, 13], color: '#b45309' });
addPart({ size: [18, 2.6, 2], pos: [0, 10.2, 13], color: '#38bdf8', emissive: '#0284c7', emissiveIntensity: 0.35 });

// Fenced Play Yard on the Right
addPart({ size: [26, 0.4, 30], pos: [24, 0.2, 6], color: '#84cc16' });
addPart({ size: [0.6, 2.4, 30], pos: [37, 1.2, 6], color: '#d97706' });
addPart({ size: [26, 2.4, 0.6], pos: [24, 1.2, 21], color: '#d97706' });
addPart({ size: [26, 2.4, 0.6], pos: [24, 1.2, -9], color: '#d97706' });

// Sign Helper
const makeSign = (text, sub, w = 420, h = 110, bg = 'rgba(15,23,42,0.84)') =>
  makeBillboardSign(text, sub, { w, h, bg });

const mainSign = makeSign('🐾 My Dog Adoption Center', 'Care, Play & Find Forever Homes!', 520, 110, 'rgba(14,165,233,0.9)');
mainSign.sprite.position.set(0, 13.4, 13);
scene.add(mainSign.sprite);

// Save / Load State
const saveKey = `bv_adoption_${session.username}`;
let state = (() => {
  try {
    const raw = JSON.parse(localStorage.getItem(saveKey));
    if (raw && typeof raw === 'object') {
      return {
        cash: Number.isFinite(Number(raw.cash)) ? Math.max(0, Number(raw.cash)) : 40,
        adopted: Number.isFinite(Number(raw.adopted)) ? Math.max(0, Math.floor(Number(raw.adopted))) : 0,
        unlocked: Array.isArray(raw.unlocked) ? raw.unlocked.filter((x) => typeof x === 'string') : [],
      };
    }
  } catch { /* ignore */ }
  return { cash: 40, adopted: 0, unlocked: [] };
})();
function saveState() {
  try { localStorage.setItem(saveKey, JSON.stringify(state)); } catch { /* ignore */ }
}

// Breeds & 3D Dog Builder
const BREEDS = [
  { id: 'golden', name: 'Sunny', breed: 'Golden Retriever', body: '#f59e0b', ear: '#b45309', belly: '#fde68a', reward: 45, db: 8 },
  { id: 'corgi', name: 'Biscuit', breed: 'Corgi', body: '#ea580c', ear: '#9a3412', belly: '#fffbeb', reward: 55, db: 10 },
  { id: 'husky', name: 'Oreo', breed: 'Husky', body: '#475569', ear: '#0f172a', belly: '#f8fafc', reward: 70, db: 12 },
  { id: 'poodle', name: 'Mochi', breed: 'Fluffy Poodle', body: '#fef3c7', ear: '#fde68a', belly: '#ffffff', reward: 85, db: 15 },
  { id: 'shepherd', name: 'Rex', breed: 'German Shepherd', body: '#92400e', ear: '#1c1917', belly: '#d97706', reward: 110, db: 18 },
  { id: 'cosmic', name: 'Luna', breed: 'Cosmic Pup', body: '#3b82f6', ear: '#a855f7', belly: '#bae6fd', reward: 160, db: 25 },
];

const NEEDS = [
  { id: 'feed', key: 'Digit1', label: '🍖 Hungry! [1] Feed', color: '#f97316' },
  { id: 'wash', key: 'Digit2', label: '🛁 Muddy! [2] Wash', color: '#38bdf8' },
  { id: 'play', key: 'Digit3', label: '🎾 Bored! [3] Play', color: '#22c55e' },
];

function makeDogMesh(b) {
  const g = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({ color: b.body, roughness: 0.6 });
  const earMat = new THREE.MeshStandardMaterial({ color: b.ear, roughness: 0.65 });
  const bellyMat = new THREE.MeshStandardMaterial({ color: b.belly, roughness: 0.7 });
  const darkMat = new THREE.MeshBasicMaterial({ color: 0x111827 });

  const part = (geo, mat) => { const m = new THREE.Mesh(geo, mat); m.castShadow = true; return m; };

  const torso = part(new THREE.BoxGeometry(1.3, 1.0, 2.1), bodyMat);
  torso.position.y = 1.15;
  const chest = part(new THREE.BoxGeometry(1.1, 0.75, 0.6), bellyMat);
  chest.position.set(0, 1.05, 0.88);

  const head = part(new THREE.BoxGeometry(1.15, 1.05, 1.15), bodyMat);
  head.position.set(0, 1.85, 1.15);
  const snout = part(new THREE.BoxGeometry(0.65, 0.45, 0.55), bellyMat);
  snout.position.set(0, 1.65, 1.78);
  const nose = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.18, 0.12), darkMat);
  nose.position.set(0, 1.78, 2.06);

  [-0.28, 0.28].forEach((ex) => {
    const eye = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.18, 0.08), darkMat);
    eye.position.set(ex, 1.98, 1.74);
    g.add(eye);
  });

  [-0.5, 0.5].forEach((ex) => {
    const ear = part(new THREE.BoxGeometry(0.26, 0.55, 0.35), earMat);
    ear.position.set(ex, 2.38, 1.05);
    g.add(ear);
  });

  const tail = part(new THREE.BoxGeometry(0.24, 0.24, 0.85), earMat);
  tail.position.set(0, 1.45, -1.25);
  tail.rotation.x = 0.55;

  const legs = [];
  [[-0.42, 0.65], [0.42, 0.65], [-0.42, -0.65], [0.42, -0.65]].forEach(([lx, lz]) => {
    const leg = part(new THREE.BoxGeometry(0.36, 0.75, 0.36), bodyMat);
    leg.position.set(lx, 0.38, lz);
    g.add(leg);
    legs.push(leg);
  });

  g.add(torso, chest, head, snout, nose, tail);
  return { group: g, tail, legs };
}

// Kennel Spots (3 unlocked initially, 3 more via upgrades!)
const KENNEL_SPOTS = [
  { x: -16, z: -18, req: null },
  { x: 0, z: -18, req: null },
  { x: 16, z: -18, req: null },
  { x: -16, z: -2, req: 'kennel_4' },
  { x: 0, z: -2, req: 'kennel_5' },
  { x: 16, z: -2, req: 'kennel_6' },
];

const dogs = [];
function spawnDogInSpot(spotIdx) {
  const spot = KENNEL_SPOTS[spotIdx];
  const breed = BREEDS[Math.floor(Math.random() * BREEDS.length)];
  const rig = makeDogMesh(breed);
  rig.group.position.set(spot.x, 0.5, spot.z);
  scene.add(rig.group);

  const badge = makeSign(`${breed.name} (0%)`, NEEDS[0].label, 340, 96);
  badge.sprite.position.set(0, 4.1, 0);
  rig.group.add(badge.sprite);

  const dog = {
    spotIdx,
    home: new THREE.Vector3(spot.x, 0.5, spot.z),
    breed,
    rig,
    badge,
    happiness: 25,
    need: NEEDS[Math.floor(Math.random() * NEEDS.length)],
    waitTime: 0,
    readyTimer: 0,
    phase: Math.random() * 6,
    wanderOffset: new THREE.Vector3(),
    wanderTimer: 0,
    happySpin: 0,
  };
  updateDogBadge(dog);
  dogs.push(dog);
}

function updateDogBadge(dog) {
  const { ctx, tex, w, h } = dog.badge;
  ctx.clearRect(0, 0, w, h);
  const ready = dog.happiness >= 100;
  ctx.fillStyle = ready ? 'rgba(16,185,129,0.92)' : 'rgba(15,23,42,0.86)';
  ctx.beginPath(); ctx.roundRect(6, 6, w - 12, h - 12, 18); ctx.fill();
  ctx.strokeStyle = ready ? '#fde047' : dog.need.color;
  ctx.lineWidth = 3; ctx.stroke();
  ctx.fillStyle = '#ffffff'; ctx.font = 'bold 24px Fredoka, sans-serif'; ctx.textAlign = 'center';
  ctx.fillText(`${dog.breed.name} • ${Math.min(100, Math.floor(dog.happiness))}%`, w / 2, 40);
  ctx.fillStyle = ready ? '#fef08a' : dog.need.color;
  ctx.font = 'bold 22px Fredoka, sans-serif';
  ctx.fillText(ready ? `💖 READY (${Math.ceil(dog.readyTimer)}s)! [E] Adopt!` : dog.need.label, w / 2, 74);
  tex.needsUpdate = true;
}

// Build kennel pads & initial dogs
KENNEL_SPOTS.forEach((sp, idx) => {
  addPart({ size: [8, 0.35, 8], pos: [sp.x, 0.55, sp.z], color: '#fbbf24', solid: false });
  if (!sp.req || state.unlocked.includes(sp.req)) spawnDogInSpot(idx);
});

// Center Upgrades (Walk-on Green Pads)
const UPGRADE_DEFS = [
  { id: 'kennel_4', name: 'Kennel #4', cost: 120, pos: [-16, 0.5, 6], spotIdx: 3 },
  { id: 'kennel_5', name: 'Kennel #5', cost: 220, pos: [0, 0.5, 6], spotIdx: 4 },
  { id: 'kennel_6', name: 'Kennel #6', cost: 320, pos: [16, 0.5, 6], spotIdx: 5 },
  { id: 'auto_feeder', name: 'Auto-Feeder (Slows Decay)', cost: 280, pos: [-20, 0.5, 16] },
  { id: 'agility_park', name: 'Agility Play Park', cost: 420, pos: [20, 0.5, 16] },
  { id: 'groom_spa', name: 'Luxury Groom Spa (2x $)', cost: 650, pos: [-20, 0.5, 25] },
];

function applyUpgradeVisual(def) {
  if (def.spotIdx !== undefined && !dogs.some((d) => d.spotIdx === def.spotIdx)) {
    spawnDogInSpot(def.spotIdx);
  }
  if (def.id === 'auto_feeder') {
    addPart({ size: [3, 3.5, 3], pos: [-22, 1.75, -10], color: '#f97316', emissive: '#fb923c' });
  } else if (def.id === 'agility_park') {
    addPart({ size: [6, 1.2, 4], pos: [24, 0.8, 6], color: '#38bdf8' });
    addPart({ size: [1.2, 5, 1.2], pos: [24, 2.5, 12], color: '#facc15', emissive: '#facc15' });
  } else if (def.id === 'groom_spa') {
    addPart({ size: [5, 4, 5], pos: [-22, 2, -2], color: '#22d3ee', emissive: '#06b6d4' });
  }
}
state.unlocked.forEach((id) => {
  const def = UPGRADE_DEFS.find((d) => d.id === id);
  if (def) applyUpgradeVisual(def);
});

const pads = UPGRADE_DEFS.map((def) => {
  const mesh = new THREE.Mesh(
    new THREE.BoxGeometry(4.4, 0.35, 4.4),
    new THREE.MeshStandardMaterial({ color: '#22c55e', emissive: '#22c55e', emissiveIntensity: 0.45 }),
  );
  mesh.position.set(...def.pos);
  scene.add(mesh);
  const label = makeSign(def.name, `$${def.cost}`, 320, 96);
  label.sprite.position.set(def.pos[0], 3.3, def.pos[2]);
  scene.add(label.sprite);
  return { def, mesh, label, cd: 0 };
});

// Player Setup
const equipped = (() => {
  try { return JSON.parse(localStorage.getItem(`bv_equipped_${session.username}`)) || {}; } catch { return {}; }
})();
const avatar = createAvatar(session.displayName, { ...session, equipped });
scene.add(avatar.group);
const body = createBody(0, 2, 24);
const controls = createControls(canvas);

const elCash = document.getElementById('hud-cash');
const elAdopted = document.getElementById('hud-adopted');
const elBanner = document.getElementById('banner');
const elPrompt = document.getElementById('prompt-pill');
const elOnline = document.getElementById('hud-online');

const mp = createMultiplayer({
  roomId: 'dog-adoption',
  scene,
  session,
  equipped,
  onPlayersChange(list) {
    if (elOnline) elOnline.textContent = `🟢 ${list.length + 1} Online`;
  },
  onEvent(payload) {
    if (payload?.type === 'dog_adopted' && payload.data) {
      showBanner(`🐾 ${payload.username} adopted out a ${payload.data.breed}! (+$15 Co-Op Bonus)`);
      state.cash += 15;
      saveState();
    }
  },
});

function showBanner(msg) {
  elBanner.textContent = msg;
  elBanner.classList.add('show');
  clearTimeout(showBanner._t);
  showBanner._t = setTimeout(() => elBanner.classList.remove('show'), 2200);
}

function interactDog(actionKey) {
  let best = null, bestD = 6.0;
  for (const d of dogs) {
    const dist = Math.hypot(body.pos.x - d.rig.group.position.x, body.pos.z - d.rig.group.position.z);
    if (dist < bestD) { bestD = dist; best = d; }
  }
  if (!best) return;

  if (best.happiness >= 100 && actionKey === 'KeyE') {
    const mult = state.unlocked.includes('groom_spa') ? 2 : 1;
    const cashGain = best.breed.reward * mult;
    state.cash += cashGain;
    state.adopted += 1;
    addCoins(session.username, best.breed.db);
    updateChallengeProgress(session.username, 'coins', best.breed.db);
    awardXp(session.username, 25);
    completeStarterStep(session.username, 'play_game');
    checkAutoBadges(session.username, { obbyWon: true });
    saveState();
    submitLeaderboardScore('adoption', state.adopted * 250 + Math.floor(state.cash), null, session);
    mp.sendEvent?.('dog_adopted', { breed: best.breed.name, count: state.adopted });
    mp.announceActivity?.(`${session.displayName} found a forever home for a ${best.breed.name} (#${state.adopted})!`, '🐾');
    ruinsSfx.portal();
    sfx.win();
    hapticPattern('win');
    flashEdgeVignette('win', 0.75);
    camJuice.fovKick(4);
    vfx.confetti(best.rig.group.position.clone().setY(1.5), 22);
    showBanner(`💖 ${best.breed.name} adopted! +$${cashGain} & +${best.breed.db} DashBitz!`);

    scene.remove(best.rig.group);
    best.rig.group.traverse((o) => {
      if (o.geometry) o.geometry.dispose();
      if (o.material) {
        (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => {
          if (m.map) m.map.dispose();
          m.dispose();
        });
      }
    });
    const spotIdx = best.spotIdx;
    dogs.splice(dogs.indexOf(best), 1);
    spawnDogInSpot(spotIdx);
  } else if (best.happiness < 100 && ['Digit1', 'Digit2', 'Digit3'].includes(actionKey)) {
    if (actionKey === best.need.key) {
      const gain = state.unlocked.includes('agility_park') ? 28 : 22;
      best.happiness = Math.min(100, best.happiness + gain);
      if (best.happiness >= 100) best.readyTimer = 12;
      best.need = NEEDS[Math.floor(Math.random() * NEEDS.length)];
      best.waitTime = 0;
      state.cash += 6;
      saveState();
      updateDogBadge(best);
      ruinsSfx.shard();
      sfx.coin(Math.min(8, Math.ceil(best.happiness / 20)));
      haptic(10);
      awardXp(session.username, 5);
      best.rig.group.position.y = 1.65;
      best.happySpin = 0.65;
      vfx.hearts(best.rig.group.position, 6);
      vfx.sparkles(best.rig.group.position, '#fde047', 8, 9);
    } else {
      best.happiness = Math.max(0, best.happiness - 10);
      updateDogBadge(best);
      ruinsSfx.hurt();
      haptic(18);
      camJuice.addTrauma(0.2);
      showBanner(`Wrong action! ${best.breed.name} wants: ${best.need.label}`);
    }
  }
}

let ambientStarted = false;
function ensureAmbient() {
  if (!ambientStarted && !ruinsSfx.muted) {
    ambientStarted = startAmbient('adoption');
  }
}

const btnMute = document.getElementById('btn-mute');
btnMute.textContent = ruinsSfx.muted ? '🔇' : '🔊';
const elCareActions = document.getElementById('care-actions');
const btnCareFeed = document.getElementById('btn-care-feed');
const btnCareWash = document.getElementById('btn-care-wash');
const btnCarePlay = document.getElementById('btn-care-play');
const btnCareAdopt = document.getElementById('btn-care-adopt');
if (btnCareFeed) btnCareFeed.onclick = () => { ruinsSfx.unlock(); ensureAmbient(); interactDog('Digit1'); };
if (btnCareWash) btnCareWash.onclick = () => { ruinsSfx.unlock(); ensureAmbient(); interactDog('Digit2'); };
if (btnCarePlay) btnCarePlay.onclick = () => { ruinsSfx.unlock(); ensureAmbient(); interactDog('Digit3'); };
if (btnCareAdopt) btnCareAdopt.onclick = () => { ruinsSfx.unlock(); ensureAmbient(); interactDog('KeyE'); };
controls.onKey = (e) => {
  ruinsSfx.unlock();
  ensureAmbient();
  if (['KeyE', 'Digit1', 'Digit2', 'Digit3'].includes(e.code)) { interactDog(e.code); return true; }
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

document.getElementById('btn-leave').onclick = () => { saveState(); location.href = 'home.html'; };
btnMute.onclick = () => {
  const m = ruinsSfx.toggleMute();
  btnMute.textContent = m ? '🔇' : '🔊';
  if (m) { stopAmbient(); ambientStarted = false; }
  else ensureAmbient();
};
document.getElementById('loading').classList.add('hide');

window.addEventListener('dashblox:coop-boost', (e) => {
  const sender = e.detail?.sender || 'A friend';
  state.cash += 75;
  for (const d of dogs) {
    d.happiness = Math.min(100, d.happiness + 30);
    if (d.happiness >= 100 && d.readyTimer <= 0) d.readyTimer = 14;
    updateDogBadge(d);
  }
  saveState();
  showBanner(`⚡ ${sender} cheered up all shelter dogs (+30% Happiness & +$75)!`);
});

const moveVec = new THREE.Vector3();
let last = performance.now();

function loop(now) {
  requestAnimationFrame(loop);
  if (document.hidden) { last = now; return; }
  const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
  last = now;

  controls.moveVector(moveVec);
  const res = stepBody(body, parts, dt, moveVec, controls.jumpHeld(), { speedMult: 1.18 });
  if (res.jumped) ruinsSfx.jump();
  if (res.landed) { ruinsSfx.land(); avatar.land(); vfx.dustRing(body.pos, '#d9f99d'); }
  vfx.update(dt);
  if (body.pos.y < -15) { body.pos.set(0, 3, 24); body.vel.set(0, 0, 0); }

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

  // Update Dogs (Decay + Adoption Countdown)
  const decayMult = state.unlocked.includes('auto_feeder') ? 0.5 : 1.0;
  let nearDog = null;
  let nearDogDist = 6.0;
  for (const d of dogs) {
    d.phase += dt * 6;
    d.rig.tail.rotation.y = Math.sin(d.phase * 2.2) * 0.45;
    if (d.rig.group.position.y > 0.5) d.rig.group.position.y = Math.max(0.5, d.rig.group.position.y - 6 * dt);

    d.wanderTimer -= dt;
    if (d.wanderTimer <= 0) {
      d.wanderTimer = 2 + Math.random() * 2;
      d.wanderOffset.set((Math.random() - 0.5) * 4.5, 0, (Math.random() - 0.5) * 4.5);
    }
    const target = d.home.clone().add(d.wanderOffset);
    const dx = target.x - d.rig.group.position.x;
    const dz = target.z - d.rig.group.position.z;
    const moving = Math.hypot(dx, dz) > 0.25;
    if (moving) {
      d.rig.group.position.x += dx * dt * 1.4;
      d.rig.group.position.z += dz * dt * 1.4;
      d.rig.group.rotation.y = Math.atan2(dx, dz);
      for (let li = 0; li < d.rig.legs.length; li++) {
        d.rig.legs[li].rotation.x = Math.sin(d.phase * 2.2 + (li % 2 === 0 ? 0 : Math.PI)) * 0.45;
      }
    } else {
      for (let li = 0; li < d.rig.legs.length; li++) d.rig.legs[li].rotation.x *= 0.85;
    }
    if (d.happySpin > 0) {
      d.happySpin -= dt;
      d.rig.group.rotation.y += dt * 10;
    }

    if (d.happiness >= 100) {
      const prevSec = Math.ceil(d.readyTimer);
      d.readyTimer -= dt;
      if (d.readyTimer <= 0) {
        d.happiness = 65;
        d.need = NEEDS[Math.floor(Math.random() * NEEDS.length)];
        updateDogBadge(d);
        showBanner(`${d.breed.name}'s family left! Refill happiness!`);
      } else if (Math.ceil(d.readyTimer) !== prevSec) {
        updateDogBadge(d);
      }
    } else {
      d.waitTime += dt;
      const rate = (d.waitTime > 8 ? 3.8 : 2.2) * decayMult;
      const prev = Math.floor(d.happiness);
      d.happiness = Math.max(0, d.happiness - rate * dt);
      if (Math.floor(d.happiness) !== prev && Math.floor(d.happiness) % 5 === 0) updateDogBadge(d);
    }

    const distToDog = Math.hypot(body.pos.x - d.rig.group.position.x, body.pos.z - d.rig.group.position.z);
    if (distToDog < nearDogDist) {
      nearDogDist = distToDog;
      nearDog = d;
    }
  }

  elPrompt.hidden = !nearDog;
  if (elCareActions) elCareActions.hidden = !nearDog;
  if (nearDog) {
    const readyToAdopt = nearDog.happiness >= 100;
    elPrompt.textContent = readyToAdopt
      ? `[E] Adopt Out ${nearDog.breed.name} (${Math.ceil(nearDog.readyTimer)}s left!)`
      : `${nearDog.breed.name}: ${nearDog.need.label}`;
    if (btnCareFeed) btnCareFeed.hidden = readyToAdopt;
    if (btnCareWash) btnCareWash.hidden = readyToAdopt;
    if (btnCarePlay) btnCarePlay.hidden = readyToAdopt;
    if (btnCareAdopt) btnCareAdopt.hidden = !readyToAdopt;
  }

  // Upgrade Pads
  for (const p of pads) {
    p.cd = Math.max(0, p.cd - dt);
    const owned = state.unlocked.includes(p.def.id);
    p.mesh.visible = !owned;
    p.label.sprite.visible = !owned;
    if (owned) continue;

    const canAfford = state.cash >= p.def.cost;
    p.mesh.material.color.setHex(canAfford ? 0x22c55e : 0xef4444);
    p.mesh.material.emissive.setHex(canAfford ? 0x22c55e : 0x991b1b);

    if (canAfford && p.cd <= 0 && Math.hypot(body.pos.x - p.def.pos[0], body.pos.z - p.def.pos[2]) < 3.0) {
      p.cd = 0.8;
      state.cash -= p.def.cost;
      state.unlocked.push(p.def.id);
      applyUpgradeVisual(p.def);
      awardXp(session.username, 15);
      saveState();
      ruinsSfx.forge();
      sfx.reward();
      haptic(14);
      vfx.sparkles(body.pos.clone().setY(body.pos.y + 2.5), '#38bdf8', 12, 10);
      showBanner(`Unlocked ${p.def.name}!`);
    }
  }

  elCash.textContent = `$${Math.floor(state.cash).toLocaleString()}`;
  elAdopted.textContent = state.adopted;

  mp.update(dt, body.pos, avatar.group.rotation.y, animState, Math.hypot(body.vel.x, body.vel.z), state.adopted, Math.floor(state.cash), {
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
  sun.position.set(body.pos.x + 55, body.pos.y + 110, body.pos.z + 45);
  sun.target.position.copy(body.pos);
  renderer.render(scene, camera);
}

requestAnimationFrame(loop);
