// Neon SkateBlox — Pure 3D Board-Control Skateboarding for DashBlox.
import * as THREE from 'three';
import { requireSession, addCoins, awardXp, updateChallengeProgress, recordWorldPlayed, completeStarterStep, checkAutoBadges } from '../auth.js';
import { ruinsSfx } from '../ruins/audio.js';
import { showWebGLUnavailable } from '../core/engine.js';
import { submitLeaderboardScore } from '../supabase.js';
import { getRealism, applyRealism, REALISM_PRESETS } from '../settings.js';
import { skateSfx } from './audio.js';
import { DECK_DESIGNS, createSkateboardMesh, buildSkatepark, disposeObject3D } from './models.js';
import { createMultiplayer } from '../multiplayer.js';
import { createAvatar } from '../game/avatar.js';

const session = requireSession();
if (!session) {
  location.replace('index.html');
  throw new Error('Session required');
}
recordWorldPlayed(session.username, 'skate', 'Neon SkateBlox', 'skate.html');

const canvas = document.getElementById('skate-canvas');
const bestKey = `bv_skate_best_${session.username}`;
let highScore = (() => {
  try { return Number(localStorage.getItem(bestKey)) || 0; } catch { return 0; }
})();

// 3-Tier WebGL Renderer
let renderer = null;
for (const opts of [
  { canvas, antialias: true, powerPreference: 'high-performance' },
  { canvas, antialias: false, powerPreference: 'default' },
  { canvas, antialias: false, failIfMajorPerformanceCaveat: false },
]) {
  try { renderer = new THREE.WebGLRenderer(opts); break; } catch { renderer = null; }
}
if (!renderer) {
  showWebGLUnavailable(canvas, 'Neon SkateBlox');
  throw new Error('WebGL unavailable');
}
renderer.domElement.addEventListener('webglcontextlost', (e) => e.preventDefault());
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.12;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(58, window.innerWidth / window.innerHeight, 0.1, 220);

const park = buildSkatepark(scene);
const rk = getRealism();
applyRealism(renderer, park.dirLight, REALISM_PRESETS[rk] ? rk : 'high');

// Deck Preview Renderer
const previewCanvas = document.getElementById('deck-preview-canvas');
let previewRenderer = null;
let previewScene = null;
let previewCam = null;
let previewBoard = null;
if (previewCanvas) {
  try {
    previewRenderer = new THREE.WebGLRenderer({ canvas: previewCanvas, alpha: true, antialias: true, failIfMajorPerformanceCaveat: false });
    previewRenderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    previewRenderer.setSize(220, 168, false);
    previewScene = new THREE.Scene();
    previewCam = new THREE.PerspectiveCamera(40, 220 / 168, 0.1, 20);
    previewCam.position.set(0, 0.75, 1.85);
    previewCam.lookAt(0, 0, 0);
    previewScene.add(new THREE.AmbientLight(0xffffff, 0.9));
    const pDir = new THREE.DirectionalLight(0x38bdf8, 1.5);
    pDir.position.set(2, 3, 2);
    previewScene.add(pDir);
    previewBoard = createSkateboardMesh('cyber');
    previewScene.add(previewBoard.root);
  } catch { previewRenderer = null; }
}

// Online Multiplayer Skatepark
const remoteSkaters = new Map();
let mpSyncAccum = 0;
const mp = createMultiplayer({
  roomId: 'skate-park',
  scene: null,
  session,
  onPlayersChange(players) {
    const active = new Set(players.map((p) => p.clientId));
    for (const [id, r] of remoteSkaters) {
      if (!active.has(id)) {
        scene.remove(r.group);
        disposeObject3D(r.group);
        remoteSkaters.delete(id);
      }
    }
  },
  onEvent(payload) {
    if (!payload || payload.type !== 'skate_move' || !payload.data) return;
    const d = payload.data;
    const id = payload.clientId || d.username;
    if (!id) return;
    let r = remoteSkaters.get(id);
    if (!r) {
      const group = new THREE.Group();
      const rBoard = createSkateboardMesh(d.deckId || 'cyber');
      const rAv = createAvatar(d.displayName || d.username || 'Skater', {
        avatarColor: d.avatarColor || '#00a2ff',
        hairStyle: d.hairStyle || 'spiky',
        hairColor: d.hairColor || '#2c1e16',
        faceStyle: d.faceStyle || 'cool',
      });
      rAv.group.scale.setScalar(0.32);
      rAv.group.position.y = 0.08;
      group.add(rBoard.root);
      group.add(rAv.group);
      scene.add(group);
      r = { group, rBoard, targetPos: new THREE.Vector3(), targetYaw: 0, targetRoll: 0, targetShuv: 0 };
      remoteSkaters.set(id, r);
    }
    if (Array.isArray(d.pos)) r.targetPos.set(d.pos[0], d.pos[1], d.pos[2]);
    if (typeof d.yaw === 'number') r.targetYaw = d.yaw;
    if (typeof d.roll === 'number') r.targetRoll = d.roll;
    if (typeof d.shuv === 'number') r.targetShuv = d.shuv;
  },
});

const CHALLENGES = [
  { id: 'kickflip', label: 'KICKFLIP', match: (t) => t.includes('Kickflip') },
  { id: 'heelflip', label: 'HEELFLIP', match: (t) => t.includes('Heelflip') },
  { id: 'treflip',  label: 'TREFLIP (360 FLIP)', match: (t) => t.includes('Treflip') },
  { id: 'grind',    label: 'GRIND A RAIL', match: (t) => t.includes('Grind') || t.includes('Boardslide') },
  { id: 'manual',   label: 'MANUAL COMBO', match: (t) => t.includes('Manual') },
  { id: 'spin360',  label: '360 SPIN', match: (t) => t.includes('360') },
];

const state = {
  deckId: 'cyber',
  mode: 'jam', // jam | attack | free
  phase: 'setup', // setup | playing | gameover
  timeLeft: 120,
  score: 0,
  coinsEarned: 0,
  bestCombo: 0,
  tricksLanded: 0,

  // Board Physics
  pos: new THREE.Vector3(0, 0.16, 18),
  vel: new THREE.Vector3(0, 0, 0),
  yaw: 0, // 0 = facing -Z
  onGround: true,
  groundY: 0,
  slopePitch: 0,

  // Air Trick State
  airRoll: 0,
  targetRoll: 0,
  airShuv: 0,
  targetShuv: 0,
  airYawSpin: 0,
  flipsDone: 0,
  heelsDone: 0,
  shuvsDone: 0,
  grabAwardedThisAir: false,
  airStartZ: 0,
  airTime: 0,
  popAnim: 0,

  // Grinding & Manual State
  grindingRail: null,
  grindDir: 1,
  manualType: null, // null | 'manual' | 'nose'
  balance: 0, // -1..+1
  bailTimer: 0,

  // Combo Tracker
  comboPts: 0,
  comboMult: 0,
  comboTricks: [],
  challengeIdx: 0,
  specialMeter: 0, // 0..100
  specialReadyNotified: false,
  grabType: null,
  camShake: 0,
  lettersGot: [false, false, false, false, false],
};

let board = createSkateboardMesh(state.deckId);
scene.add(board.root);
scene.add(board.shadowMesh);
scene.add(board.glowMesh);

// Spark Particles
const sparks = [];
const sparkGeo = new THREE.BoxGeometry(0.08, 0.08, 0.08);
function spawnSparks(pos, colorHex = 0xfacc15, count = 8, speed = 5) {
  for (let i = 0; i < count; i++) {
    const mat = new THREE.MeshBasicMaterial({ color: colorHex, transparent: true, opacity: 1 });
    const mesh = new THREE.Mesh(sparkGeo, mat);
    mesh.position.copy(pos);
    scene.add(mesh);
    sparks.push({
      mesh,
      vel: new THREE.Vector3((Math.random() - 0.5) * speed * 2, Math.random() * speed + 1, (Math.random() - 0.5) * speed * 2),
      life: 0.35 + Math.random() * 0.25,
      maxLife: 0.55,
    });
  }
}

// DOM
const $ = (id) => document.getElementById(id);
const elScore = $('hud-score');
const elBest = $('hud-best');
const elCoins = $('hud-coins');
const elTime = $('hud-time');
const elModeLbl = $('hud-mode-lbl');
const elComboHud = $('combo-hud');
const elComboPts = $('combo-pts');
const elComboChain = $('combo-chain');
const elBalWrap = $('balance-wrap');
const elBalDot = $('balance-dot');
const elCallout = $('trick-callout');
const elChallengePill = $('challenge-pill');
const elSetup = $('setup-overlay');
const elGameOver = $('gameover-overlay');
const elBtnResume = $('btn-resume-skate');
const elSpecialFill = $('special-fill');
const elSpecialPct = $('special-pct');
const elBtnSpecial = $('btn-special');
const elLetterPills = document.querySelectorAll('#skate-letters .sl-pill');

$('btn-mute').textContent = ruinsSfx.muted ? '🔇' : '🔊';
elBest.textContent = highScore.toLocaleString();

function showCallout(text, color = '#4ade80') {
  elCallout.textContent = text;
  elCallout.style.color = color;
  elCallout.classList.add('show');
  clearTimeout(showCallout._t);
  showCallout._t = setTimeout(() => elCallout.classList.remove('show'), 1350);
}

function updateHud() {
  elScore.textContent = state.score.toLocaleString();
  if (state.score > highScore) {
    highScore = state.score;
    try { localStorage.setItem(bestKey, String(highScore)); } catch { /* storage blocked */ }
  }
  elBest.textContent = highScore.toLocaleString();
  elCoins.textContent = `+${state.coinsEarned} DB`;

  if (state.mode === 'free') {
    elTime.textContent = '∞';
  } else {
    elTime.textContent = `${Math.max(0, Math.ceil(state.timeLeft))}s`;
  }

  if (state.comboMult > 0) {
    elComboHud.classList.add('show');
    elComboPts.textContent = `${state.comboPts.toLocaleString()} × ${state.comboMult}`;
    elComboChain.textContent = state.comboTricks.slice(-5).join(' + ');
  } else {
    elComboHud.classList.remove('show');
  }

  if (state.grindingRail || state.manualType) {
    elBalWrap.classList.add('show');
    elBalDot.style.left = `${50 + state.balance * 45}%`;
  } else {
    elBalWrap.classList.remove('show');
  }

  elSpecialFill.style.width = `${Math.round(state.specialMeter)}%`;
  elSpecialPct.textContent = state.specialMeter >= 100 ? 'MAX!' : `${Math.round(state.specialMeter)}%`;
  elBtnSpecial.classList.toggle('special-ready', state.specialMeter >= 100);
}

function addComboTrick(name, pts) {
  if (state.comboTricks[state.comboTricks.length - 1] !== name) {
    state.comboMult++;
  }
  state.comboPts += pts;
  state.comboTricks.push(name);
  if (state.comboMult === 0) state.comboMult = 1;
  updateHud();
}

function cashInCombo() {
  if (state.comboMult === 0 || state.comboPts === 0) return;
  const total = state.comboPts * state.comboMult;
  state.score += total;
  state.tricksLanded += state.comboTricks.length;
  state.bestCombo = Math.max(state.bestCombo, total);

  const db = Math.max(1, Math.min(18, Math.floor(total / 180)));
  state.coinsEarned += db;
  addCoins(session.username, db);
  updateChallengeProgress(session.username, 'coins', db);

  // Trick Attack check
  if (state.mode === 'attack') {
    const ch = CHALLENGES[state.challengeIdx % CHALLENGES.length];
    if (state.comboTricks.some((t) => ch.match(t))) {
      state.score += 500;
      state.coinsEarned += 8;
      addCoins(session.username, 8);
      state.challengeIdx++;
      const next = CHALLENGES[state.challengeIdx % CHALLENGES.length];
      elChallengePill.textContent = `🎯 LAND: ${next.label}`;
      showCallout(`🎯 CHALLENGE CLEARED! +500`, '#fde047');
    }
  } else {
    showCallout(`🔥 +${total.toLocaleString()} PTS!`, '#4ade80');
  }

  skateSfx.comboCash(state.comboMult);
  state.specialMeter = Math.min(100, state.specialMeter + Math.min(45, total / 25));
  if (state.specialMeter >= 100 && !state.specialReadyNotified) {
    state.specialReadyNotified = true;
    skateSfx.specialReady();
    showCallout('⚡ SPECIAL READY! PRESS U!', '#fde047');
  }
  state.comboPts = 0;
  state.comboMult = 0;
  state.comboTricks = [];
  updateHud();
}

function resetAirTricks() {
  state.airRoll = 0; state.targetRoll = 0;
  state.airShuv = 0; state.targetShuv = 0;
  state.airYawSpin = 0;
  state.flipsDone = 0;
  state.heelsDone = 0;
  state.shuvsDone = 0;
  state.grabType = null;
  state.grabAwardedThisAir = false;
}

function triggerBail() {
  if (state.bailTimer > 0) return;
  skateSfx.land(false);
  state.camShake = 0.28;
  spawnSparks(state.pos, 0xf43f5e, 22, 8);
  showCallout('💥 BAIL! COMBO LOST', '#f43f5e');
  state.comboPts = 0;
  state.comboMult = 0;
  state.comboTricks = [];
  state.specialMeter = Math.max(0, state.specialMeter - 25);
  state.specialReadyNotified = false;
  state.grindingRail = null;
  state.manualType = null;
  resetAirTricks();
  state.bailTimer = 0.65;
  state.vel.multiplyScalar(0.25);
  updateHud();
}

function rebuildBoard() {
  scene.remove(board.root);
  scene.remove(board.shadowMesh);
  scene.remove(board.glowMesh);
  disposeObject3D(board.root);
  disposeObject3D(board.shadowMesh);
  disposeObject3D(board.glowMesh);
  board = createSkateboardMesh(state.deckId);
  scene.add(board.root);
  scene.add(board.shadowMesh);
  scene.add(board.glowMesh);
}

function updateDeckPreview(deckId) {
  const spec = DECK_DESIGNS[deckId];
  $('preview-deck-name').textContent = spec.name;
  $('preview-deck-perk').textContent = spec.badge;
  if (previewScene && previewBoard) {
    previewScene.remove(previewBoard.root);
    disposeObject3D(previewBoard.root);
    previewBoard = createSkateboardMesh(deckId);
    previewScene.add(previewBoard.root);
  }
}

function startSession() {
  state.phase = 'playing';
  state.score = 0;
  state.coinsEarned = 0;
  state.bestCombo = 0;
  state.tricksLanded = 0;
  state.timeLeft = 120;
  state.comboPts = 0;
  state.comboMult = 0;
  state.comboTricks = [];
  state.pos.set(0, 0.16, 18);
  state.vel.set(0, 0, -6);
  state.yaw = 0;
  state.onGround = true;
  state.grindingRail = null;
  state.manualType = null;
  state.bailTimer = 0;
  state.challengeIdx = 0;
  state.specialMeter = 0;
  state.specialReadyNotified = false;
  state.lettersGot = [false, false, false, false, false];
  elLetterPills.forEach((p) => p.classList.remove('got'));

  for (const tk of park.tokens) {
    tk.collected = false;
    tk.mesh.visible = true;
  }
  for (const sl of park.skateLetters) {
    sl.collected = false;
    sl.mesh.visible = true;
  }

  rebuildBoard();
  elModeLbl.textContent = state.mode === 'jam' ? '2-MIN JAM' : state.mode === 'attack' ? 'TRICK ATTACK' : 'FREE SKATE';
  elChallengePill.classList.toggle('show', state.mode === 'attack');
  if (state.mode === 'attack') {
    elChallengePill.textContent = `🎯 LAND: ${CHALLENGES[0].label}`;
  }

  elSetup.hidden = true;
  elGameOver.hidden = true;
  elBtnResume.hidden = true;
  updateHud();
}

function finishSession() {
  cashInCombo();
  state.phase = 'gameover';
  skateSfx.updateContinuous(0, false, false);
  awardXp(session.username, Math.min(50, Math.max(12, Math.floor(state.score / 120))));
  completeStarterStep(session.username, 'play_game');
  checkAutoBadges(session.username, { score: state.score });
  submitLeaderboardScore('skate', state.score, null, session).catch(() => {});

  $('go-stats').innerHTML = `
    Score: <strong style="color:#38bdf8;">${state.score.toLocaleString()}</strong><br>
    Best Combo: <strong style="color:#fde047;">${state.bestCombo.toLocaleString()}</strong><br>
    Tricks Landed: <strong>${state.tricksLanded}</strong> • Earned: <strong style="color:#fde047;">+${state.coinsEarned} DB</strong>
  `;
  elGameOver.hidden = false;
}

// --- Trick Actions ---
function doOllie() {
  if (state.phase !== 'playing' || state.bailTimer > 0) return;
  if (!state.onGround && !state.grindingRail) return;

  const popMult = state.deckId === 'flames' ? 1.12 : 1.0;
  const rampBoost = state.slopePitch !== 0 ? Math.abs(Math.sin(state.slopePitch)) * Math.hypot(state.vel.x, state.vel.z) * 0.45 : 0;
  state.vel.y = 8.4 * popMult + rampBoost;
  state.onGround = false;
  state.grindingRail = null;
  state.manualType = null;
  state.airTime = 0;
  state.airStartZ = state.pos.z;
  state.popAnim = 0.22;
  resetAirTricks();

  skateSfx.pop(0.9);
  spawnSparks(state.pos, 0x38bdf8, 6, 3);
  addComboTrick('Ollie', 50);
}

function doSpecial() {
  if (state.phase !== 'playing' || state.grindingRail || state.bailTimer > 0) return;
  if (state.specialMeter < 100) return;
  if (state.onGround) {
    doOllie();
  }
  state.specialMeter = 0;
  state.specialReadyNotified = false;
  state.vel.y = Math.max(state.vel.y, 8.8);
  state.targetRoll += Math.PI * 4;
  state.targetShuv += Math.PI * 2;
  state.flipsDone += 2;
  skateSfx.specialReady();
  spawnSparks(state.pos, 0xfacc15, 24, 8);
  const specials = ['900° McTwist', 'Christ Air', 'Impossible 360'];
  const pick = specials[Math.floor(Math.random() * specials.length)];
  addComboTrick(`🔥 ${pick}`, 1100);
  showCallout(`🔥 ${pick.toUpperCase()}!`, '#fde047');
}

function doFlip(type) {
  if (state.phase !== 'playing' || state.onGround || state.grindingRail || state.bailTimer > 0) return;
  if (type === 'kickflip') {
    state.targetRoll += Math.PI * 2;
    state.flipsDone++;
  } else if (type === 'heelflip') {
    state.targetRoll -= Math.PI * 2;
    state.heelsDone++;
  } else if (type === 'shuvit') {
    state.targetShuv += Math.PI;
    state.shuvsDone += 1;
  } else if (type === 'shuvit360') {
    state.targetShuv += Math.PI * 2;
    state.shuvsDone += 2;
  }
  skateSfx.pop(0.65);
}

// --- UI & Keyboard Wiring ---
document.querySelectorAll('#deck-select-grid .pick-btn').forEach((b) => {
  b.addEventListener('click', () => {
    document.querySelectorAll('#deck-select-grid .pick-btn').forEach((x) => x.classList.remove('active'));
    b.classList.add('active');
    state.deckId = b.dataset.deck;
    updateDeckPreview(state.deckId);
  });
});
document.querySelectorAll('#mode-select-grid .pick-btn').forEach((b) => {
  b.addEventListener('click', () => {
    document.querySelectorAll('#mode-select-grid .pick-btn').forEach((x) => x.classList.remove('active'));
    b.classList.add('active');
    state.mode = b.dataset.mode;
  });
});

document.querySelectorAll('#skate-dock .skate-btn').forEach((b) => {
  b.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    const act = b.dataset.act;
    if (act === 'ollie') doOllie();
    else if (act === 'special') doSpecial();
    else if (act === 'grab') {
      if (!state.onGround && !state.grindingRail) addComboTrick('Indy Grab', 150);
    } else if (act === 'manual') {
      if (state.onGround && !state.grindingRail) {
        state.manualType = state.manualType ? null : 'manual';
        if (state.manualType) addComboTrick('Manual', 80);
      }
    } else doFlip(act);
  });
});

$('btn-dropin').addEventListener('click', startSession);
$('btn-retry').addEventListener('click', startSession);
$('btn-locker').addEventListener('click', () => {
  skateSfx.updateContinuous(0, false, false);
  if (state.phase === 'playing') elBtnResume.hidden = false;
  elSetup.hidden = false;
});
elBtnResume.addEventListener('click', () => { elSetup.hidden = true; });
$('btn-mute').addEventListener('click', () => {
  const m = ruinsSfx.toggleMute();
  $('btn-mute').textContent = m ? '🔇' : '🔊';
});
$('btn-leave').addEventListener('click', () => { location.href = 'home.html'; });
$('btn-go-home').addEventListener('click', () => { location.href = 'home.html'; });

const keys = new Set();
document.querySelectorAll('[data-tkey]').forEach((btn) => {
  const code = btn.dataset.tkey;
  btn.addEventListener('pointerdown', (e) => { e.preventDefault(); keys.add(code); });
  btn.addEventListener('pointerup', () => keys.delete(code));
  btn.addEventListener('pointercancel', () => keys.delete(code));
  btn.addEventListener('pointerleave', () => keys.delete(code));
});
window.addEventListener('keydown', (e) => {
  keys.add(e.code);
  if (e.code === 'Space') { e.preventDefault(); doOllie(); }
  if (e.code === 'KeyJ') doFlip('kickflip');
  if (e.code === 'KeyL') doFlip('heelflip');
  if (e.code === 'KeyI') doFlip('shuvit');
  if (e.code === 'KeyK') doFlip('shuvit360');
  if (e.code === 'KeyU') doSpecial();
  if (e.code === 'KeyM') $('btn-mute').click();
  if (e.code === 'Escape' && !elSetup.hidden && !elBtnResume.hidden) elSetup.hidden = true;
});
window.addEventListener('keyup', (e) => keys.delete(e.code));

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

// --- Ground & Obstacle Height Query ---
function sampleSurface(x, z) {
  let y = 0;
  let pitch = 0;

  for (const r of park.ramps) {
    if (Math.abs(x - r.x) <= r.hw && Math.abs(z - r.z) <= r.hd) {
      // Normalized 0..1 along slope
      const t = r.dirZ < 0
        ? (r.z + r.hd - z) / (r.hd * 2)
        : (z - (r.z - r.hd)) / (r.hd * 2);
      const ry = THREE.MathUtils.clamp(t, 0, 1) * r.height;
      if (ry > y) {
        y = ry;
        pitch = r.dirZ < 0 ? Math.atan2(r.height, r.hd * 2) : -Math.atan2(r.height, r.hd * 2);
      }
    }
  }

  for (const b of park.boxes) {
    if (Math.abs(x - b.x) <= b.hw && Math.abs(z - b.z) <= b.hd) {
      if (b.height > y && state.pos.y >= b.height - 0.38) {
        y = b.height;
        pitch = 0;
      }
    }
  }

  return { y, pitch };
}

function resolveTrickName() {
  const parts = [];
  const f = state.flipsDone;
  const h = state.heelsDone;
  const s = state.shuvsDone;

  if (f === 1 && s === 2) parts.push('Treflip');
  else if (f === 1 && s === 1) parts.push('Varial Kickflip');
  else if (h === 1 && s === 1) parts.push('Varial Heelflip');
  else {
    if (f > 0) parts.push(f > 1 ? `${f}x Kickflip` : 'Kickflip');
    if (h > 0) parts.push(h > 1 ? `${h}x Heelflip` : 'Heelflip');
    if (s === 1) parts.push('Pop Shuvit');
    else if (s >= 2) parts.push('360 Shuvit');
  }

  const deg = Math.round(Math.abs(state.airYawSpin) * (180 / Math.PI));
  if (deg >= 300) parts.push('360');
  else if (deg >= 140) parts.push('180');

  return parts;
}

// --- Main Loop ---
let lastTime = performance.now();
let elapsed = 0;
let tabPaused = false;
window.addEventListener('blur', () => { keys.clear(); tabPaused = true; });
window.addEventListener('focus', () => { tabPaused = false; });
document.addEventListener('visibilitychange', () => {
  tabPaused = document.hidden;
  if (document.hidden) keys.clear();
});
const camPos = new THREE.Vector3(0, 3.5, 24);
const camLook = new THREE.Vector3(0, 0.8, 12);

function tick(now) {
  requestAnimationFrame(tick);
  const dt = Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;
  if (tabPaused) {
    skateSfx.updateContinuous(0, false, false);
    renderer.render(scene, camera);
    return;
  }
  elapsed += dt;

  // Deck Preview Spinner
  if (!elSetup.hidden) {
    if (previewRenderer && previewBoard) {
      previewBoard.root.rotation.y += dt * 1.1;
      previewBoard.root.rotation.x = Math.sin(elapsed * 1.4) * 0.25;
      previewRenderer.render(previewScene, previewCam);
    }
    park.update(dt, elapsed);
    renderer.render(scene, camera);
    return;
  }

  if (state.phase === 'playing') {
    if (state.mode !== 'free') {
      state.timeLeft -= dt;
      if (state.timeLeft <= 0) {
        finishSession();
        return;
      }
    }

    if (state.bailTimer > 0) {
      state.bailTimer -= dt;
      // Continue falling under gravity if bailed off sky-rail!
      state.vel.y -= 20.5 * dt;
      state.pos.addScaledVector(state.vel, dt);
      const bSurf = sampleSurface(state.pos.x, state.pos.z);
      if (state.pos.y <= bSurf.y + 0.16) {
        state.pos.y = bSurf.y + 0.16;
        state.vel.y = 0;
      }
      board.root.position.copy(state.pos);
      board.boardPivot.rotation.z += dt * 12;
      board.boardPivot.rotation.x += dt * 9;
      if (state.bailTimer <= 0) {
        board.boardPivot.rotation.set(0, 0, 0);
      }
    } else {
      const fwdX = -Math.sin(state.yaw);
      const fwdZ = -Math.cos(state.yaw);
      const maxSpeed = state.deckId === 'checker' ? 24 : 21.5;

      if (state.grindingRail) {
        // Grinding along rail!
        const r = state.grindingRail;
        const railVec = new THREE.Vector3(r.x2 - r.x1, 0, r.z2 - r.z1);
        const railLen = railVec.length();
        railVec.normalize();
        const speed = Math.max(9.5, Math.hypot(state.vel.x, state.vel.z));
        state.pos.x += railVec.x * state.grindDir * speed * dt;
        state.pos.z += railVec.z * state.grindDir * speed * dt;
        state.pos.y = r.y + 0.14;
        state.vel.set(railVec.x * state.grindDir * speed, 0, railVec.z * state.grindDir * speed);

        // Balance wobble (24K Crown deck = 45% steadier balance & +25% grind pts!)
        const isGold = state.deckId === 'gold';
        const driftScale = isGold ? 0.55 : 1.0;
        const steer = (keys.has('KeyA') || keys.has('ArrowLeft') ? -1 : 0) + (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0);
        state.balance += (steer * 1.4 * driftScale + (Math.sin(elapsed * 6) * 0.45 * driftScale)) * dt;
        if (Math.abs(state.balance) > 1.05) {
          triggerBail();
        } else {
          state.comboPts += Math.round(dt * (isGold ? 175 : 140));
          if (Math.random() < 0.45) spawnSparks(state.pos, isGold ? 0xfacc15 : 0x38bdf8, 2, 3);
        }

        // Check if past end of rail
        const fromStart = new THREE.Vector3(state.pos.x - r.x1, 0, state.pos.z - r.z1);
        const proj = fromStart.dot(railVec);
        if (proj < -0.2 || proj > railLen + 0.2) {
          state.grindingRail = null;
          state.onGround = false;
          state.vel.y = 2.4;
        }
      } else if (state.onGround) {
        // Steering & Pumping + Powerslide Sparks
        const steer = (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0) - (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0);
        state.yaw += steer * dt * 2.5;

        const push = keys.has('KeyW') || keys.has('ArrowUp') ? 1 : keys.has('KeyS') || keys.has('ArrowDown') ? -0.6 : 0;
        const speed = Math.hypot(state.vel.x, state.vel.z);
        const topCap = state.specialMeter >= 100 ? maxSpeed * 1.18 : maxSpeed;
        const targetSpeed = push > 0 ? topCap : push < 0 ? Math.max(0, speed - dt * 16) : Math.max(4.5, speed * (1 - 0.32 * dt));
        const nextSpeed = push > 0 ? Math.min(topCap, speed + dt * 15) : targetSpeed;

        if ((Math.abs(steer) > 0 && speed > 13) || (push < 0 && speed > 10)) {
          if (Math.random() < 0.35) spawnSparks(state.pos, 0xf472b6, 2, 2.5);
        }

        state.vel.x = fwdX * nextSpeed;
        state.vel.z = fwdZ * nextSpeed;

        // Manual balance (hold S or toggle Manual button; releasing S cashes in!)
        if (state.manualType) {
          const driftScale = state.deckId === 'gold' ? 0.55 : 1.0;
          state.balance += (steer * 0.9 * driftScale + Math.sin(elapsed * 5) * 0.32 * driftScale) * dt;
          state.comboPts += Math.round(dt * 95);
          if (Math.abs(state.balance) > 1.05) triggerBail();
          else if (!keys.has('KeyS') && !keys.has('ArrowDown') && state.manualType === 'key') {
            state.manualType = null;
            cashInCombo();
          }
        } else if (state.comboMult > 0 && state.airTime === 0) {
          cashInCombo();
        }
      } else {
        // Airborne physics
        state.airTime += dt;
        state.vel.y -= 20.5 * dt;

        // Air Spin (A/D) & Air Grabs (Q/E)
        const spin = (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0) - (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0);
        state.yaw += spin * dt * 4.8;
        state.airYawSpin += spin * dt * 4.8;
        if (keys.has('KeyQ') || keys.has('KeyE')) {
          const gName = keys.has('KeyQ') ? 'Melon Grab' : 'Indy Grab';
          state.grabType = gName;
          if (!state.grabAwardedThisAir) {
            state.grabAwardedThisAir = true;
            addComboTrick(gName, 160);
          }
          state.comboPts += Math.round(dt * 150);
        } else {
          state.grabType = null;
        }

        // Snap onto rails when descending near one (24K Crown = wider magnet!)
        const snapBonus = state.deckId === 'gold' ? 0.25 : 0;
        if (state.vel.y <= 1.2 && state.airTime > 0.14) {
          for (const r of park.rails) {
            const p1 = new THREE.Vector2(r.x1, r.z1);
            const p2 = new THREE.Vector2(r.x2, r.z2);
            const seg = p2.clone().sub(p1);
            const len = seg.length();
            const dir = seg.clone().divideScalar(len);
            const rel = new THREE.Vector2(state.pos.x - r.x1, state.pos.z - r.z1);
            const proj = rel.dot(dir);
            if (proj >= 0 && proj <= len) {
              const closest = p1.clone().addScaledVector(dir, proj);
              const dHoriz = Math.hypot(state.pos.x - closest.x, state.pos.z - closest.y);
              if (dHoriz < r.radius + 0.35 + snapBonus && Math.abs(state.pos.y - (r.y + 0.16)) < 0.48 + snapBonus) {
                state.grindingRail = r;
                state.balance = 0;
                resetAirTricks();
                const vDot = state.vel.x * dir.x + state.vel.z * dir.y;
                state.grindDir = vDot >= 0 ? 1 : -1;
                const angleDiff = Math.abs(Math.sin(state.yaw - Math.atan2(-dir.x, -dir.y)));
                addComboTrick(angleDiff > 0.55 ? 'Boardslide' : '50-50 Grind', state.deckId === 'gold' ? 280 : 220);
                break;
              }
            }
          }
        }
      }

      // Integrate position
      if (!state.grindingRail) {
        const prevSurf = sampleSurface(state.pos.x, state.pos.z);
        state.pos.addScaledVector(state.vel, dt);

        // Arena bounds
        if (Math.abs(state.pos.x) > 65) { state.pos.x = Math.sign(state.pos.x) * 65; state.vel.x *= -0.6; }
        if (Math.abs(state.pos.z) > 65) { state.pos.z = Math.sign(state.pos.z) * 65; state.vel.z *= -0.6; }

        // Solid horizontal side-collision for funboxes & ledges
        for (const b of park.boxes) {
          if (state.pos.y < b.height - 0.38) {
            const dx = state.pos.x - b.x;
            const dz = state.pos.z - b.z;
            const ox = b.hw + 0.32 - Math.abs(dx);
            const oz = b.hd + 0.32 - Math.abs(dz);
            if (ox > 0 && oz > 0) {
              if (ox < oz) { state.pos.x += Math.sign(dx) * ox; state.vel.x *= -0.4; }
              else { state.pos.z += Math.sign(dz) * oz; state.vel.z *= -0.4; }
            }
          }
        }

        // Boost Pads
        for (const bp of park.boosts) {
          if (Math.hypot(state.pos.x - bp.x, state.pos.z - bp.z) < bp.radius && state.pos.y < 0.6) {
            state.vel.x = fwdX * 29;
            state.vel.z = fwdZ * 29;
            spawnSparks(state.pos, 0x4ade80, 6, 4);
          }
        }

        // Token pickups
        for (const tk of park.tokens) {
          if (!tk.collected && state.pos.distanceTo(new THREE.Vector3(tk.x, tk.y, tk.z)) < 1.25) {
            tk.collected = true;
            tk.mesh.visible = false;
            state.coinsEarned += 5;
            addCoins(session.username, 5);
            skateSfx.comboCash(3);
            spawnSparks(tk.mesh.position, 0xfacc15, 14, 6);
            showCallout('🪙 +5 DB TOKEN!', '#fde047');
          }
        }

        // S-K-A-T-E Letter pickups
        for (const sl of park.skateLetters) {
          if (!sl.collected && state.pos.distanceTo(new THREE.Vector3(sl.x, sl.y, sl.z)) < 1.35) {
            sl.collected = true;
            sl.mesh.visible = false;
            state.lettersGot[sl.idx] = true;
            if (elLetterPills[sl.idx]) elLetterPills[sl.idx].classList.add('got');
            skateSfx.skateLetter(sl.idx);
            spawnSparks(sl.mesh.position, 0xfacc15, 16, 6);
            if (state.lettersGot.every(Boolean)) {
              state.score += 2500;
              state.coinsEarned += 25;
              addCoins(session.username, 25);
              showCallout('🏆 S-K-A-T-E COMPLETE! +2,500', '#fde047');
              if (state.mode === 'free') {
                setTimeout(() => {
                  if (state.phase === 'playing') {
                    state.lettersGot = [false, false, false, false, false];
                    elLetterPills.forEach((p) => p.classList.remove('got'));
                    for (const l of park.skateLetters) { l.collected = false; l.mesh.visible = true; }
                    for (const tk of park.tokens) { tk.collected = false; tk.mesh.visible = true; }
                    showCallout('⚡ NEON FEVER WAVE! PICKUPS RESPAWNED!', '#38bdf8');
                  }
                }, 1800);
              }
            } else {
              showCallout(`✨ GOT "${sl.char}"!`, '#38bdf8');
            }
          }
        }

        const surf = sampleSurface(state.pos.x, state.pos.z);
        state.groundY = surf.y;
        state.slopePitch = surf.pitch;

        // Ramp launch when riding off high lip
        if (state.onGround && prevSurf.y > 0.6 && surf.y < prevSurf.y - 0.3) {
          state.onGround = false;
          state.vel.y = Math.max(4.5, Math.hypot(state.vel.x, state.vel.z) * 0.42);
          state.airTime = 0;
          state.airStartZ = state.pos.z;
          resetAirTricks();
        } else if (state.pos.y <= surf.y + 0.16 && state.vel.y <= 0) {
          // Touchdown!
          if (!state.onGround && state.airTime > 0.18) {
            const rollErr = Math.abs(state.airRoll - state.targetRoll);
            const shuvErr = Math.abs(state.airShuv - state.targetShuv);
            const clean = rollErr < 0.95 && shuvErr < 0.95;

            if (!clean) {
              triggerBail();
            } else {
              skateSfx.land(true);
              const tricks = resolveTrickName();
              for (const tr of tricks) {
                addComboTrick(tr, tr === 'Treflip' ? 450 : tr.includes('Varial') ? 320 : 180);
              }
              if (rollErr < 0.25 && shuvErr < 0.25 && tricks.length > 0) {
                addComboTrick('⚡ Perfect', 100);
              }
              // Named Park GAPs!
              if (state.pos.x < -19 && state.pos.x > -29 && state.airStartZ > 28 && state.pos.z < 24) {
                addComboTrick('6-STAIR GAP!', 500);
              } else if (Math.abs(state.pos.x) < 6 && state.airStartZ > -10 && state.pos.z < -18) {
                addComboTrick('FUNBOX CLEAR!', 400);
              }
              if (keys.has('KeyS') || keys.has('ArrowDown')) {
                state.manualType = 'key';
                state.balance = 0;
                addComboTrick('Manual', 100);
              } else {
                cashInCombo();
              }
            }
          }
          state.pos.y = surf.y + 0.16;
          state.vel.y = 0;
          state.onGround = true;
          state.airTime = 0;
          resetAirTricks();
        } else if (state.pos.y > surf.y + 0.25) {
          state.onGround = false;
        }
      }

      // Smoothly animate flips & shuvs toward target
      const flipSpeed = state.deckId === 'prism' ? 16 : 13.5;
      state.airRoll = THREE.MathUtils.lerp(state.airRoll, state.targetRoll, 1 - Math.exp(-dt * flipSpeed));
      state.airShuv = THREE.MathUtils.lerp(state.airShuv, state.targetShuv, 1 - Math.exp(-dt * flipSpeed));
      if (state.popAnim > 0) state.popAnim = Math.max(0, state.popAnim - dt);

      board.root.position.copy(state.pos);
      board.root.rotation.set(0, state.yaw, 0);

      const manualPitch = state.manualType ? 0.26 : 0;
      const grabTilt = state.grabType === 'Melon Grab' ? 0.36 : state.grabType === 'Indy Grab' ? -0.36 : 0;
      const popPitch = state.popAnim > 0 ? Math.sin((state.popAnim / 0.22) * Math.PI) * 0.45 : 0;
      board.boardPivot.rotation.set(
        (state.onGround ? state.slopePitch : 0) + manualPitch + popPitch,
        state.airShuv,
        state.airRoll + grabTilt
      );

      // Spin 4 wheels proportionally to ground speed
      const spd = Math.hypot(state.vel.x, state.vel.z);
      for (const w of board.wheels) {
        w.rotation.x -= (spd / 0.068) * dt;
      }

      // Contact shadow & under-board neon glow track ground directly below board
      board.shadowMesh.position.set(state.pos.x, state.groundY + 0.02, state.pos.z);
      board.glowMesh.position.set(state.pos.x, state.groundY + 0.025, state.pos.z);
      board.glowMesh.material.opacity = state.specialMeter >= 100 ? 0.72 : state.comboMult >= 3 ? 0.55 : 0.22;
      const heightAbove = Math.max(0, state.pos.y - state.groundY - 0.16);
      board.shadowMesh.scale.setScalar(Math.max(0.45, 1 - heightAbove * 0.12));
      board.shadowMesh.material.opacity = Math.max(0.12, 0.42 - heightAbove * 0.07);

      skateSfx.updateContinuous(spd, state.onGround, Boolean(state.grindingRail));
    }
  }

  // Update Sparks
  for (let i = sparks.length - 1; i >= 0; i--) {
    const s = sparks[i];
    s.life -= dt;
    if (s.life <= 0) {
      scene.remove(s.mesh);
      s.mesh.material.dispose();
      sparks.splice(i, 1);
      continue;
    }
    s.vel.y -= 14 * dt;
    s.mesh.position.addScaledVector(s.vel, dt);
    s.mesh.material.opacity = s.life / s.maxLife;
  }

  // Smooth Chase Camera with Dynamic Speed-FOV & Shake
  const spdNow = Math.hypot(state.vel.x, state.vel.z);
  const targetFov = 58 + Math.min(11, Math.max(0, spdNow - 10) * 0.65);
  camera.fov = THREE.MathUtils.lerp(camera.fov, targetFov, 1 - Math.exp(-dt * 5));
  camera.updateProjectionMatrix();

  const camBackX = Math.sin(state.yaw) * 4.4;
  const camBackZ = Math.cos(state.yaw) * 4.4;
  camPos.lerp(new THREE.Vector3(state.pos.x + camBackX, state.pos.y + 2.1, state.pos.z + camBackZ), 1 - Math.exp(-dt * 7));
  camLook.lerp(new THREE.Vector3(state.pos.x - camBackX * 0.5, state.pos.y + 0.4, state.pos.z - camBackZ * 0.5), 1 - Math.exp(-dt * 10));
  camera.position.copy(camPos);
  if (state.camShake > 0.005) {
    camera.position.x += (Math.random() - 0.5) * state.camShake;
    camera.position.y += (Math.random() - 0.5) * state.camShake;
    state.camShake = Math.max(0, state.camShake - dt * 1.4);
  }
  camera.lookAt(camLook);

  park.update(dt, elapsed);

  // Smoothly interpolate remote skaters & broadcast local state (~15Hz)
  for (const r of remoteSkaters.values()) {
    r.group.position.lerp(r.targetPos, 1 - Math.exp(-dt * 12));
    r.group.rotation.y = THREE.MathUtils.lerp(r.group.rotation.y, r.targetYaw, 1 - Math.exp(-dt * 12));
    r.rBoard.boardPivot.rotation.set(0, r.targetShuv, r.targetRoll);
  }
  mpSyncAccum += dt;
  if (mpSyncAccum >= 0.066) {
    mpSyncAccum = 0;
    mp.broadcast('skate_move', {
      username: session.username,
      displayName: session.displayName || session.username,
      avatarColor: session.avatarColor,
      hairStyle: session.hairStyle,
      hairColor: session.hairColor,
      faceStyle: session.faceStyle,
      deckId: state.deckId,
      pos: [Number(state.pos.x.toFixed(2)), Number(state.pos.y.toFixed(2)), Number(state.pos.z.toFixed(2))],
      yaw: Number(state.yaw.toFixed(3)),
      roll: Number(state.airRoll.toFixed(3)),
      shuv: Number(state.airShuv.toFixed(3)),
    });
  }

  updateHud();
  renderer.render(scene, camera);
}

requestAnimationFrame(tick);
