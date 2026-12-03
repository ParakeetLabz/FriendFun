// DashBlox Turbo GP — Online Multiplayer 3D Arcade Car Racing
import * as THREE from 'three';
import { requireSession, addCoins, awardXp, updateChallengeProgress, recordWorldPlayed, completeStarterStep, checkAutoBadges } from '../auth.js';
import { sfx as coreSfx, haptic, hapticPattern, getEffectiveGain } from '../core/audio.js';
import { showWebGLUnavailable, createCameraJuice } from '../core/engine.js';
import { flashEdgeVignette } from '../core/vfx.js';
import { submitLeaderboardScore } from '../supabase.js';
import { createMultiplayer } from '../multiplayer.js';
import { getRealism, REALISM_PRESETS } from '../settings.js';

const session = requireSession();
if (!session) {
  location.replace('index.html');
  throw new Error('Session required');
}
recordWorldPlayed(session.username, 'race', 'Turbo GP', 'race.html');
const $ = id => document.getElementById(id);

const CAR_SPECS = {
  neon: { name: 'Neon GT', color: '#0ea5e9', accent: '#38bdf8', maxSpeed: 64, accel: 38, turn: 2.35, boostMult: 1.38, recharge: 18 },
  viper: { name: 'Hyper Viper', color: '#e11d48', accent: '#fb7185', maxSpeed: 72, accel: 35, turn: 2.05, boostMult: 1.44, recharge: 15 },
  drift: { name: 'Drift King', color: '#16a34a', accent: '#4ade80', maxSpeed: 61, accel: 42, turn: 2.75, boostMult: 1.35, recharge: 26 },
};

const TOTAL_LAPS = 3;
const TRACK_RX = 135;
const TRACK_RZ = 82;
const TRACK_WIDTH = 24;

// Sound synthesizer (engine hum + boost + lap chime)
let audioCtx = null;
function playTone(freq, dur, type = 'triangle', vol = 0.08, delay = 0) {
  const gain = getEffectiveGain(vol);
  if (gain <= 0 || typeof AudioContext === 'undefined') return;
  try {
    if (!audioCtx) audioCtx = new AudioContext();
    if (audioCtx.state === 'suspended') audioCtx.resume().catch(() => {});
    const t = audioCtx.currentTime + delay;
    const osc = audioCtx.createOscillator();
    const g = audioCtx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(g).connect(audioCtx.destination);
    osc.start(t);
    osc.stop(t + dur);
  } catch { /* ignore */ }
}
const sfx = {
  boost: () => { playTone(320, 0.12, 'sawtooth', 0.06, 0); playTone(560, 0.18, 'sawtooth', 0.06, 0.06); },
  lap: () => { playTone(523, 0.1, 'triangle', 0.09, 0); playTone(784, 0.16, 'triangle', 0.09, 0.09); },
  win: () => [523, 659, 784, 1046].forEach((f, i) => playTone(f, 0.16, 'triangle', 0.09, i * 0.08)),
};

function updateMuteBtn() {
  $('btn-mute').textContent = coreSfx.muted ? '🔇' : '🔊';
}
updateMuteBtn();
$('btn-mute').onclick = () => {
  coreSfx.toggleMute();
  updateMuteBtn();
};
$('btn-leave').onclick = () => { location.href = 'home.html'; };
$('btn-finish-leave').onclick = () => { location.href = 'home.html'; };

// Three.js Renderer & Scene
const canvas = $('game-canvas');
const realism = REALISM_PRESETS[getRealism()] || REALISM_PRESETS.high;
let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
} catch (err) {
  showWebGLUnavailable();
  throw err;
}
renderer.domElement.addEventListener('webglcontextlost', (e) => e.preventDefault());
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, realism.maxDpr || 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = !!realism.shadows;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = realism.exposure || 1.05;

const scene = new THREE.Scene();
scene.background = new THREE.Color('#0b132b');
scene.fog = new THREE.FogExp2('#0b132b', 0.0028);

const camera = new THREE.PerspectiveCamera(65, window.innerWidth / window.innerHeight, 0.5, 900);
const camJuice = createCameraJuice(camera);

const hemi = new THREE.HemisphereLight('#93c5fd', '#1e293b', 0.85);
scene.add(hemi);
const sun = new THREE.DirectionalLight('#fffbeb', 1.6);
sun.position.set(120, 180, 90);
sun.castShadow = !!realism.shadows;
if (sun.shadow) {
  sun.shadow.mapSize.set(realism.shadowSize || 2048, realism.shadowSize || 2048);
  sun.shadow.camera.left = -200;
  sun.shadow.camera.right = 200;
  sun.shadow.camera.top = 150;
  sun.shadow.camera.bottom = -150;
}
scene.add(sun);

// Ground Grass & Stadium
const ground = new THREE.Mesh(
  new THREE.PlaneGeometry(900, 900),
  new THREE.MeshStandardMaterial({ color: '#14532d', roughness: 0.95 })
);
ground.rotation.x = -Math.PI / 2;
ground.receiveShadow = true;
scene.add(ground);

// Helper for track centerline point at angle t in [0, 2PI)
// Uses a slightly kidney-shaped fast circuit for fun turns
function trackPoint(t) {
  const x = Math.cos(t) * TRACK_RX;
  const z = Math.sin(t) * (TRACK_RZ + 16 * Math.sin(2 * t));
  return new THREE.Vector3(x, 0, z);
}

function trackTangent(t) {
  const p1 = trackPoint(t);
  const p2 = trackPoint(t + 0.005);
  return p2.sub(p1).normalize();
}

// Build 3D Track Segments, Curbs, and Neon Arches
const SEGMENTS = 140;
const roadMat = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.8 });
const curbRed = new THREE.MeshStandardMaterial({ color: '#ef4444', roughness: 0.6 });
const curbWhite = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.6 });
const boostPads = [];

for (let i = 0; i < SEGMENTS; i++) {
  const t0 = (i / SEGMENTS) * Math.PI * 2;
  const t1 = ((i + 1) / SEGMENTS) * Math.PI * 2;
  const p0 = trackPoint(t0);
  const p1 = trackPoint(t1);
  const mid = p0.clone().add(p1).multiplyScalar(0.5);
  const dir = p1.clone().sub(p0);
  const len = dir.length() + 1.4;
  const yaw = Math.atan2(dir.x, dir.z);

  const seg = new THREE.Mesh(new THREE.BoxGeometry(TRACK_WIDTH, 0.22, len), roadMat);
  seg.position.set(mid.x, 0.08, mid.z);
  seg.rotation.y = yaw;
  seg.receiveShadow = true;
  scene.add(seg);

  const right = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw));
  const cMat = i % 2 === 0 ? curbRed : curbWhite;
  for (const side of [-1, 1]) {
    const curb = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.35, len), cMat);
    curb.position.copy(mid).addScaledVector(right, side * (TRACK_WIDTH / 2 + 0.75));
    curb.position.y = 0.17;
    curb.rotation.y = yaw;
    scene.add(curb);
  }

  // Center dashed line
  if (i % 3 === 0) {
    const dash = new THREE.Mesh(
      new THREE.BoxGeometry(0.45, 0.24, len * 0.55),
      new THREE.MeshBasicMaterial({ color: '#facc15' })
    );
    dash.position.set(mid.x, 0.1, mid.z);
    dash.rotation.y = yaw;
    scene.add(dash);
  }

  // Start / Finish Gate at i === 0
  if (i === 0) {
    const archMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', emissive: '#38bdf8', emissiveIntensity: 0.35 });
    const leftPost = new THREE.Mesh(new THREE.BoxGeometry(1.6, 11, 1.6), archMat);
    leftPost.position.copy(mid).addScaledVector(right, -(TRACK_WIDTH / 2 + 1.5));
    leftPost.position.y = 5.5;
    const rightPost = new THREE.Mesh(new THREE.BoxGeometry(1.6, 11, 1.6), archMat);
    rightPost.position.copy(mid).addScaledVector(right, TRACK_WIDTH / 2 + 1.5);
    rightPost.position.y = 5.5;
    const banner = new THREE.Mesh(
      new THREE.BoxGeometry(TRACK_WIDTH + 4.6, 2.4, 1.8),
      new THREE.MeshStandardMaterial({ color: '#0f172a', emissive: '#facc15', emissiveIntensity: 0.45 })
    );
    banner.position.set(mid.x, 10.5, mid.z);
    banner.rotation.y = yaw;
    scene.add(leftPost, rightPost, banner);
  } else if (i % 28 === 14) {
    // Boost Pads
    const pad = new THREE.Mesh(
      new THREE.BoxGeometry(5.5, 0.28, 6.5),
      new THREE.MeshBasicMaterial({ color: '#06b6d4' })
    );
    pad.position.set(mid.x, 0.14, mid.z);
    pad.rotation.y = yaw;
    scene.add(pad);
    boostPads.push(pad.position.clone());
  }
}

// Create Floating Name Label Sprite for Remote Racers
function makeNameSprite(label) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 64;
  const ctx = c.getContext('2d');
  ctx.fillStyle = 'rgba(15, 23, 42, 0.78)';
  ctx.beginPath();
  ctx.roundRect(16, 12, 224, 40, 14);
  ctx.fill();
  ctx.font = 'bold 26px Fredoka, sans-serif';
  ctx.fillStyle = '#f8fafc';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(label).slice(0, 14), 128, 33);
  const tex = new THREE.CanvasTexture(c);
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true });
  const sp = new THREE.Sprite(mat);
  sp.scale.set(6.5, 1.65, 1);
  sp.position.y = 3.4;
  return sp;
}

// Build 3D Arcade Race Car
function buildCarMesh(specKey = 'neon', label = null) {
  const spec = CAR_SPECS[specKey] || CAR_SPECS.neon;
  const group = new THREE.Group();

  const bodyMat = new THREE.MeshStandardMaterial({ color: spec.color, roughness: 0.35, metalness: 0.25 });
  const accentMat = new THREE.MeshStandardMaterial({ color: spec.accent, emissive: spec.accent, emissiveIntensity: 0.25 });
  const glassMat = new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.15, metalness: 0.6 });
  const wheelMat = new THREE.MeshStandardMaterial({ color: '#111827', roughness: 0.85 });

  const chassis = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.85, 5.2), bodyMat);
  chassis.position.y = 0.75;
  chassis.castShadow = true;
  group.add(chassis);

  const cabin = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.75, 2.4), glassMat);
  cabin.position.set(0, 1.45, -0.2);
  cabin.castShadow = true;
  group.add(cabin);

  const spoiler = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.18, 0.55), accentMat);
  spoiler.position.set(0, 1.55, -2.3);
  group.add(spoiler);

  const nose = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.24, 0.6), accentMat);
  nose.position.set(0, 0.5, 2.5);
  group.add(nose);

  // Headlights
  const headMat = new THREE.MeshBasicMaterial({ color: '#fef08a' });
  for (const sx of [-0.85, 0.85]) {
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.22, 0.12), headMat);
    hl.position.set(sx, 0.82, 2.61);
    group.add(hl);
  }

  // 4 Wheels
  const wheels = [];
  const wheelGeo = new THREE.CylinderGeometry(0.55, 0.55, 0.45, 14);
  wheelGeo.rotateZ(Math.PI / 2);
  for (const [wx, wz] of [[-1.35, 1.55], [1.35, 1.55], [-1.35, -1.55], [1.35, -1.55]]) {
    const w = new THREE.Mesh(wheelGeo, wheelMat);
    w.position.set(wx, 0.55, wz);
    w.castShadow = true;
    group.add(w);
    wheels.push(w);
  }

  if (label) {
    group.add(makeNameSprite(label));
  }

  return { group, wheels };
}

// Local Player State
let selectedCar = 'neon';
let localCar = null;
const startPt = trackPoint(0);
const startTan = trackTangent(0);
const startYaw = Math.atan2(startTan.x, startTan.z);

const state = {
  pos: startPt.clone(),
  yaw: startYaw,
  speed: 0,
  boost: 100,
  lap: 1,
  checkpoint: 0, // 0 -> 1 -> 2 -> 3 -> lap++
  progress: 0,
  started: false,
  paused: false,
  finished: false,
  elapsed: 0,
  padCooldown: 0,
};

// Remote Racers Map & AI Pace Cars
const remotes = new Map();
let sendTimer = 0;

// AI Pace Cars so solo races are always lively and competitive alongside online racers
const aiRacers = [
  { name: 'TurboRex (AI)', spec: 'viper', t: 0.04, laneOffset: -4.2, speedRad: 0.44, lap: 1, finished: false, car: buildCarMesh('viper', 'TurboRex (AI)') },
  { name: 'NovaDrift (AI)', spec: 'drift', t: 0.02, laneOffset: 4.2, speedRad: 0.41, lap: 1, finished: false, car: buildCarMesh('drift', 'NovaDrift (AI)') },
];
aiRacers.forEach(ai => scene.add(ai.car.group));

function updateOnlineHud() {
  const count = remotes.size;
  $('hud-online').textContent = count > 0 ? `🟢 ${count + 1} Online Racers` : '🟢 Live GP + 2 Pace Cars';
}

const mp = createMultiplayer({
  roomId: 'race-gp',
  scene: null,
  session,
  onPlayersChange(players) {
    const activeIds = new Set(players.map(p => p.clientId));
    for (const [id, r] of remotes) {
      if (!activeIds.has(id)) {
        scene.remove(r.car.group);
        remotes.delete(id);
      }
    }
    updateOnlineHud();
  },
  onEvent(payload) {
    if (!payload) return;
    const type = payload.type;
    const data = payload.data;
    const clientId = payload.clientId;
    if (type === 'car_move' && data) {
      const id = clientId || data.username;
      let r = remotes.get(id);
      if (!r) {
        const car = buildCarMesh(data.carType || 'neon', data.displayName || data.username || 'Racer');
        scene.add(car.group);
        r = {
          clientId: id,
          username: data.username,
          displayName: data.displayName || data.username || 'Racer',
          car,
          targetPos: new THREE.Vector3(),
          targetYaw: 0,
          lap: 1,
          progress: 0,
          finished: false,
        };
        remotes.set(id, r);
        updateOnlineHud();
      }
      if (Array.isArray(data.pos)) {
        r.targetPos.set(data.pos[0], data.pos[1] || 0, data.pos[2]);
      }
      if (typeof data.yaw === 'number') r.targetYaw = data.yaw;
      if (typeof data.lap === 'number') r.lap = data.lap;
      if (typeof data.progress === 'number') r.progress = data.progress;
    } else if (type === 'finish' && data) {
      const id = clientId || data.username;
      const r = remotes.get(id);
      if (r) r.finished = true;
      showBanner(`🏁 ${data.displayName || data.username} finished in ${data.timeSec}s!`);
    }
  },
});

function connectMultiplayer() {
  updateOnlineHud();
}

let bannerTimer = null;
function showBanner(msg) {
  const b = $('banner');
  b.textContent = msg;
  b.classList.add('show');
  clearTimeout(bannerTimer);
  bannerTimer = setTimeout(() => b.classList.remove('show'), 3200);
}

// Input State (Keyboard + Touch)
const keys = {};
function togglePause(forceState) {
  if (!state.started || state.finished) return;
  const next = typeof forceState === 'boolean' ? forceState : !state.paused;
  state.paused = next;
  $('pause-modal').hidden = !next;
  if (next) {
    Object.keys(keys).forEach(k => { keys[k] = false; });
    Object.keys(touchState).forEach(k => { touchState[k] = false; });
  }
}
window.addEventListener('keydown', e => {
  keys[e.code] = true;
  if ((e.code === 'Escape' || e.code === 'KeyP') && !e.repeat) togglePause();
  if (e.code === 'KeyM' && !e.repeat) {
    coreSfx.toggleMute();
    updateMuteBtn();
  }
});
window.addEventListener('keyup', e => { keys[e.code] = false; });
window.addEventListener('blur', () => {
  Object.keys(keys).forEach(k => { keys[k] = false; });
  Object.keys(touchState).forEach(k => { touchState[k] = false; });
  if (state.started && !state.finished && !state.paused) togglePause(true);
});

const touchState = { left: false, right: false, gas: false, boost: false };
function bindTouch(id, key) {
  const el = $(id);
  if (!el) return;
  const on = e => { e.preventDefault(); touchState[key] = true; };
  const off = e => { e.preventDefault(); touchState[key] = false; };
  el.addEventListener('touchstart', on, { passive: false });
  el.addEventListener('touchend', off, { passive: false });
  el.addEventListener('touchcancel', off, { passive: false });
  el.addEventListener('mousedown', on);
  el.addEventListener('mouseup', off);
  el.addEventListener('mouseleave', off);
}
bindTouch('t-left', 'left');
bindTouch('t-right', 'right');
bindTouch('t-gas', 'gas');
bindTouch('t-boost', 'boost');

function startRace(carKey) {
  selectedCar = carKey || 'neon';
  if (localCar) scene.remove(localCar.group);
  localCar = buildCarMesh(selectedCar);
  scene.add(localCar.group);

  // Offset start slightly so online players don't stack identically
  const lateral = (Math.random() - 0.5) * 8;
  const right = new THREE.Vector3(Math.cos(startYaw), 0, -Math.sin(startYaw));
  state.pos.copy(startPt).addScaledVector(right, lateral);
  state.yaw = startYaw;
  state.speed = 0;
  state.boost = 100;
  state.lap = 1;
  state.checkpoint = 0;
  state.progress = 0;
  state.elapsed = 0;
  state.finished = false;
  state.paused = false;
  state.started = true;
  aiRacers.forEach((ai, idx) => {
    ai.t = 0.015 + idx * 0.025;
    ai.lap = 1;
    ai.finished = false;
  });

  $('garage-modal').hidden = true;
  $('finish-modal').hidden = true;
  $('pause-modal').hidden = true;
  connectMultiplayer();
  showBanner(`🏎️ ${CAR_SPECS[selectedCar].name} — GO!`);
}

window.addEventListener('dashblox:match-start', () => {
  startRace(selectedCar || 'neon');
});
window.addEventListener('dashblox:coop-boost', (e) => {
  const sender = e.detail?.sender || 'A friend';
  state.boost = 100;
  state.speed = Math.min(105, state.speed + 24);
  showBanner(`⚡ ${sender} sent you a Full Nitro Overdrive!`);
});

document.querySelectorAll('.car-btn').forEach(btn => {
  btn.onclick = () => startRace(btn.dataset.car);
});
$('btn-race-again').onclick = () => {
  $('finish-modal').hidden = true;
  $('garage-modal').hidden = false;
};
$('btn-pause').onclick = () => togglePause();
$('btn-resume').onclick = () => togglePause(false);
$('btn-pause-garage').onclick = () => {
  state.started = false;
  state.paused = false;
  $('pause-modal').hidden = true;
  $('garage-modal').hidden = false;
};
$('btn-pause-leave').onclick = () => { location.href = 'home.html'; };

// Track closest angle & boundary clamping
function nearestTrackAngle(pos) {
  let bestT = 0;
  let bestDistSq = Infinity;
  const steps = 72;
  for (let i = 0; i < steps; i++) {
    const t = (i / steps) * Math.PI * 2;
    const p = trackPoint(t);
    const dSq = (pos.x - p.x) ** 2 + (pos.z - p.z) ** 2;
    if (dSq < bestDistSq) {
      bestDistSq = dSq;
      bestT = t;
    }
  }
  return { t: bestT, dist: Math.sqrt(bestDistSq) };
}

function ordinal(n) {
  if (n === 1) return '1st';
  if (n === 2) return '2nd';
  if (n === 3) return '3rd';
  return `${n}th`;
}

let lastStandingsKey = '';
function updateStandings() {
  const entries = [{
    name: session.displayName || session.username,
    score: (state.finished ? 99999 : state.lap * 1000 + state.progress * 100),
    lap: state.lap,
    self: true,
  }];
  for (const r of remotes.values()) {
    entries.push({
      name: r.displayName || r.username,
      score: (r.finished ? 99999 : r.lap * 1000 + r.progress * 100),
      lap: r.lap,
      self: false,
    });
  }
  for (const ai of aiRacers) {
    const aiProg = (ai.t % (Math.PI * 2)) / (Math.PI * 2);
    entries.push({
      name: ai.name,
      score: (ai.finished ? 99000 : ai.lap * 1000 + aiProg * 100),
      lap: ai.lap,
      self: false,
    });
  }
  entries.sort((a, b) => b.score - a.score);
  const myRank = entries.findIndex(e => e.self) + 1;
  $('hud-pos').textContent = `${ordinal(myRank)} Place`;
  const top5 = entries.slice(0, 5);
  const key = top5.map((e, i) => `${i}:${e.name}:${Math.min(e.lap, TOTAL_LAPS)}:${e.self}`).join('|');
  if (key !== lastStandingsKey) {
    lastStandingsKey = key;
    const listEl = $('standings-list');
    listEl.textContent = '';
    top5.forEach((e, i) => {
      const row = document.createElement('div');
      row.style.color = e.self ? '#facc15' : '#e2e8f0';
      row.style.fontWeight = e.self ? '700' : '400';
      row.textContent = `${i + 1}. ${e.name} (L${Math.min(e.lap, TOTAL_LAPS)})`;
      listEl.appendChild(row);
    });
  }
  return myRank;
}

function finishRace() {
  state.finished = true;
  state.started = false;
  sfx.win();
  const rank = updateStandings();
  const timeSec = state.elapsed.toFixed(1);
  const reward = rank === 1 ? 65 : rank === 2 ? 45 : 30;
  addCoins(session.username, reward);
  awardXp(session.username, 35);
  updateChallengeProgress(session.username, 'coins', reward);
  completeStarterStep(session.username, 'play_game');
  checkAutoBadges(session.username, { firstWin: rank === 1 });
  coreSfx.win();
  hapticPattern('win');
  flashEdgeVignette('win', 0.85);
  camJuice.fovKick(8);
  const score = Math.max(100, Math.round(5000 - state.elapsed * 20));
  submitLeaderboardScore('race', score, Number(timeSec), session);
  mp.announceActivity?.(`${session.displayName} finished ${ordinal(rank)} (${timeSec}s) in Turbo GP!`, '🏎️');
  mp.sendEvent('finish', {
    username: session.username,
    displayName: session.displayName || session.username,
    timeSec,
  });
  $('finish-title').textContent = rank === 1 ? '🏆 1st Place Victory!' : `🏁 Finished ${ordinal(rank)}!`;
  $('finish-desc').textContent = `Time: ${timeSec}s • Earned +${reward} DashBitz & +35 XP!`;
  $('finish-modal').hidden = false;
}

// Main Loop
let lastTime = performance.now();
function animate(now) {
  requestAnimationFrame(animate);
  if (document.hidden) { lastTime = now; return; }
  const dt = Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;

  if (state.started && !state.paused && !state.finished && localCar) {
    state.elapsed += dt;
    const spec = CAR_SPECS[selectedCar];

    const gas = keys.KeyW || keys.ArrowUp || touchState.gas;
    const brake = keys.KeyS || keys.ArrowDown;
    const left = keys.KeyA || keys.ArrowLeft || touchState.left;
    const right = keys.KeyD || keys.ArrowRight || touchState.right;
    const wantsBoost = keys.Space || keys.ShiftLeft || keys.ShiftRight || touchState.boost;

    const boosting = wantsBoost && state.boost > 2 && gas;
    if (boosting) {
      state.boost = Math.max(0, state.boost - 34 * dt);
    } else {
      state.boost = Math.min(100, state.boost + spec.recharge * dt);
    }

    if (state.padCooldown > 0) state.padCooldown -= dt;
    for (const padPos of boostPads) {
      if (state.padCooldown <= 0 && state.pos.distanceTo(padPos) < 4.5) {
        state.padCooldown = 0.8;
        state.boost = Math.min(100, state.boost + 35);
        state.speed = Math.max(state.speed, spec.maxSpeed * spec.boostMult);
        sfx.boost();
        hapticPattern('combo');
        flashEdgeVignette('boost', 0.65);
        camJuice.fovKick(7);
      }
    }

    const topSpd = boosting ? spec.maxSpeed * spec.boostMult : spec.maxSpeed;
    if (gas) {
      state.speed = Math.min(topSpd, state.speed + spec.accel * (boosting ? 1.45 : 1) * dt);
    } else if (brake) {
      state.speed = Math.max(-18, state.speed - 45 * dt);
    } else {
      state.speed *= Math.pow(0.28, dt);
    }

    if (Math.abs(state.speed) > 1.2) {
      const steerDir = (left ? 1 : 0) - (right ? 1 : 0);
      const speedFactor = Math.min(1, Math.abs(state.speed) / 18);
      state.yaw += steerDir * spec.turn * speedFactor * dt * (state.speed >= 0 ? 1 : -1);
    }

    state.pos.x += Math.sin(state.yaw) * state.speed * dt;
    state.pos.z += Math.cos(state.yaw) * state.speed * dt;

    // Soft guardrail boundary to keep car near circuit
    const { t, dist } = nearestTrackAngle(state.pos);
    const maxOffset = TRACK_WIDTH * 0.52;
    if (dist > maxOffset) {
      const center = trackPoint(t);
      const push = state.pos.clone().sub(center).normalize().multiplyScalar(maxOffset);
      state.pos.copy(center).add(push);
      state.speed *= 0.82;
      camJuice.addTrauma(0.28);
      hapticPattern('hit');
    }

    // Lap & Checkpoint tracking (t goes 0 -> 2PI)
    const norm = t / (Math.PI * 2);
    state.progress = norm;
    if (state.checkpoint === 0 && norm > 0.22 && norm < 0.45) state.checkpoint = 1;
    else if (state.checkpoint === 1 && norm > 0.48 && norm < 0.72) state.checkpoint = 2;
    else if (state.checkpoint === 2 && norm > 0.75 && norm < 0.96) state.checkpoint = 3;
    else if (state.checkpoint === 3 && norm < 0.14) {
      state.checkpoint = 0;
      if (state.lap >= TOTAL_LAPS) {
        finishRace();
      } else {
        state.lap += 1;
        sfx.lap();
        hapticPattern('combo');
        flashEdgeVignette('combo', 0.6);
        showBanner(`⚡ Lap ${state.lap} / ${TOTAL_LAPS}!`);
      }
    }

    localCar.group.position.copy(state.pos);
    localCar.group.rotation.y = state.yaw;
    for (const w of localCar.wheels) w.rotation.x += state.speed * dt * 0.6;

    // Chase Camera
    const camOffset = new THREE.Vector3(
      -Math.sin(state.yaw) * 13,
      5.5,
      -Math.cos(state.yaw) * 13
    );
    camera.position.lerp(state.pos.clone().add(camOffset), 1 - Math.pow(0.002, dt));
    camera.lookAt(state.pos.x + Math.sin(state.yaw) * 8, 1.8, state.pos.z + Math.cos(state.yaw) * 8);

    // Broadcast to online players (~20Hz)
    sendTimer += dt;
    if (sendTimer >= 0.05) {
      sendTimer = 0;
      mp.sendEvent('car_move', {
        pos: [Number(state.pos.x.toFixed(2)), 0, Number(state.pos.z.toFixed(2))],
        yaw: Number(state.yaw.toFixed(3)),
        speed: Number(state.speed.toFixed(1)),
        lap: state.lap,
        progress: Number(state.progress.toFixed(3)),
        carType: selectedCar,
        username: session.username,
        displayName: session.displayName || session.username,
      });
      mp.update(0.05, state.pos, state.yaw, 'idle', state.speed, state.lap, Math.round(state.progress * 100), {
        yaw: state.yaw,
        pitch: -0.1,
        pos: [camera.position.x, camera.position.y, camera.position.z],
        fov: camera.fov,
      });
    }

    // Update AI Pace Cars
    for (const ai of aiRacers) {
      if (!ai.finished) {
        const prevT = ai.t;
        ai.t += ai.speedRad * dt;
        if (Math.floor(ai.t / (Math.PI * 2)) > Math.floor(prevT / (Math.PI * 2))) {
          ai.lap += 1;
          if (ai.lap > TOTAL_LAPS) ai.finished = true;
        }
      }
      const center = trackPoint(ai.t);
      const tan = trackTangent(ai.t);
      const yaw = Math.atan2(tan.x, tan.z);
      const rightVec = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw));
      ai.car.group.position.copy(center).addScaledVector(rightVec, ai.laneOffset);
      ai.car.group.rotation.y = yaw;
      for (const w of ai.car.wheels) w.rotation.x += 22 * dt;
    }

    // Update HUD
    $('hud-lap').textContent = `LAP ${state.lap} / ${TOTAL_LAPS}`;
    $('hud-timer').textContent = `${String(Math.floor(state.elapsed / 60)).padStart(2, '0')}:${(state.elapsed % 60).toFixed(1).padStart(4, '0')}`;
    $('hud-speed').textContent = `${Math.round(Math.abs(state.speed) * 2.2)} MPH`;
    $('hud-boost-label').textContent = `⚡ NITRO ${Math.round(state.boost)}%`;
    $('hud-boost-fill').style.width = `${state.boost}%`;
    updateStandings();
  } else if (!state.started) {
    // Cinematic orbit while in Garage modal
    const orbitT = now * 0.00025;
    camera.position.set(startPt.x + Math.cos(orbitT) * 24, 11, startPt.z + Math.sin(orbitT) * 24);
    camera.lookAt(startPt.x, 1.5, startPt.z);
  }

  // Smoothly interpolate remote cars
  for (const r of remotes.values()) {
    r.car.group.visible = true;
    r.car.group.position.lerp(r.targetPos, 1 - Math.pow(0.001, dt));
    let diff = r.targetYaw - r.car.group.rotation.y;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    r.car.group.rotation.y += diff * Math.min(1, dt * 12);
  }

  // Spectate POV / Follow Camera
  const spec = mp.getSpectateTarget?.();
  if (spec) {
    const rCar = remotes.get(spec.clientId)?.car?.group;
    const tp = rCar ? rCar.position : spec.targetPos;
    const sy = rCar ? rCar.rotation.y : (spec.hasCamPov ? spec.camYaw : spec.targetYaw);
    if (mp.getSpectateMode?.() !== 'follow') {
      if (rCar) rCar.visible = false;
      camera.position.set(tp.x + Math.sin(sy) * 1.1, tp.y + 1.85, tp.z + Math.cos(sy) * 1.1);
      camera.lookAt(tp.x + Math.sin(sy) * 18, tp.y + 1.5, tp.z + Math.cos(sy) * 18);
      if (spec.hasCamPov && spec.camFov && Math.abs(camera.fov - spec.camFov) > 0.1) {
        camera.fov = spec.camFov;
        camera.updateProjectionMatrix();
      }
    } else {
      if (rCar) rCar.visible = true;
      camera.position.set(tp.x - Math.sin(sy) * 13, tp.y + 5.5, tp.z - Math.cos(sy) * 13);
      camera.lookAt(tp.x + Math.sin(sy) * 8, tp.y + 1.8, tp.z + Math.cos(sy) * 8);
    }
  }

  camJuice.update(dt);
  renderer.render(scene, camera);
}

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

$('loading').classList.add('hide');
$('loading').hidden = true;
requestAnimationFrame(animate);
