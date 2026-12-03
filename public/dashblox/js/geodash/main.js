// DashBlox Geometry Dash — Rhythm Platformer with Cube, Ship, Gravity & Speed Portals + Practice Mode.
import { requireSession, addCoins, awardXp, updateChallengeProgress } from '../auth.js';
import { submitLeaderboardScore } from '../supabase.js';
import { getJuiceMultiplier } from '../settings.js';
import { hapticPattern } from '../core/audio.js';
import { flashEdgeVignette } from '../core/vfx2d.js';

const session = requireSession();
const username = session?.username || 'guest';
const $ = (id) => document.getElementById(id);

function safeGet(key) {
  try { return localStorage.getItem(key); } catch { return null; }
}
function safeSet(key, val) {
  try { localStorage.setItem(key, String(val)); } catch { /* ignore */ }
}

const canvas = $('gd-canvas');
const ctx = canvas.getContext('2d');
const W = 960;
const H = 540;
canvas.width = W;
canvas.height = H;

const FLOOR_Y = 440;
const CEIL_Y = 44;
const PLAYER_SIZE = 34;
const PLAYER_SCREEN_X = 210;

// Level definitions (units in world pixels; 1 block = 40px)
const B = 40;
function makeLevels() {
  // Helper builders
  const spike = (bx, by = 0, flipped = false) => ({ kind: 'spike', x: bx * B, y: flipped ? CEIL_Y + by * B : FLOOR_Y - (by + 1) * B, w: B, h: B, flipped });
  const block = (bx, by = 0, bw = 1, bh = 1) => ({ kind: 'block', x: bx * B, y: FLOOR_Y - (by + bh) * B, w: bw * B, h: bh * B });
  const ceilBlock = (bx, by = 0, bw = 1, bh = 1) => ({ kind: 'block', x: bx * B, y: CEIL_Y + by * B, w: bw * B, h: bh * B });
  const pad = (bx, by = 0) => ({ kind: 'pad', x: bx * B, y: FLOOR_Y - by * B - 12, w: B, h: 12 });
  const orb = (bx, by = 2) => ({ kind: 'orb', x: bx * B + B / 2, y: FLOOR_Y - by * B - B / 2, r: 18, used: false });
  const portal = (bx, mode, yUnits = 1.5) => ({ kind: 'portal', mode, x: bx * B, y: FLOOR_Y - (yUnits + 2.2) * B, w: 34, h: 110, used: false });

  // Level 0: Stereo Pulse (128 BPM)
  const l0 = [
    spike(14), spike(22), spike(23),
    block(30, 0, 2, 1), spike(35),
    block(41, 0, 2, 1), block(44, 1, 2, 1), spike(46), spike(47),
    pad(53), block(56, 2, 3, 1),
    spike(63), spike(64),
    orb(70, 2.2), spike(70), spike(71),
    portal(78, 'ship', 1.2),
    block(86, 0, 3, 2.2), ceilBlock(92, 0, 3, 2.2),
    block(99, 0, 3, 2.5), ceilBlock(99, 0, 3, 1.5),
    block(107, 0, 4, 1.8), ceilBlock(114, 0, 4, 2.4),
    portal(122, 'cube', 1.2),
    spike(130), spike(131), block(136, 0, 2, 1), spike(141),
    pad(146), orb(150, 3.2), spike(150), spike(151),
    spike(158), spike(159),
  ];

  // Level 1: Neon Velocity (142 BPM)
  const l1 = [
    spike(12), spike(13), block(19, 0, 2, 1), spike(24), spike(25),
    portal(31, 'speed_fast', 0.8),
    pad(36), block(40, 2, 2, 1), orb(45, 3.2), block(49, 2, 3, 1),
    spike(55), spike(56), spike(57),
    portal(62, 'grav_flip', 1.2),
    ceilBlock(68, 0, 3, 1), spike(74, 0, true), spike(75, 0, true),
    ceilBlock(81, 0, 3, 1), orb(87, 7.2),
    portal(93, 'grav_norm', 1.2),
    portal(98, 'ship', 1.2),
    block(106, 0, 3, 2.6), ceilBlock(112, 0, 3, 2.6),
    block(119, 0, 2, 3.2), ceilBlock(125, 0, 2, 3.2),
    block(132, 0, 3, 2.0), ceilBlock(132, 0, 3, 2.0),
    portal(140, 'cube', 1.2),
    portal(145, 'speed_norm', 0.8),
    spike(152), spike(153), orb(158, 2.2), spike(158), spike(159),
    pad(164), spike(169), spike(170),
  ];

  // Level 2: Cyber Vortex (156 BPM)
  const l2 = [
    spike(11), spike(12), orb(17, 2.2), spike(17), spike(18),
    portal(23, 'speed_fast', 0.8),
    block(28, 0, 2, 1), block(31, 1, 2, 1), block(34, 2, 2, 1),
    spike(39), spike(40), spike(41),
    portal(46, 'grav_flip', 1.2),
    spike(52, 0, true), ceilBlock(57, 0, 2, 1), spike(63, 0, true), spike(64, 0, true),
    portal(70, 'ship', 1.2),
    block(78, 0, 2, 2.8), ceilBlock(84, 0, 2, 2.8),
    block(91, 0, 3, 2.2), ceilBlock(91, 0, 3, 2.2),
    portal(99, 'grav_norm', 1.2),
    block(106, 0, 3, 2.8), ceilBlock(112, 0, 3, 2.8),
    portal(120, 'cube', 1.2),
    portal(124, 'speed_turbo', 0.8),
    pad(129), orb(134, 3.4), spike(134), spike(135),
    block(140, 0, 2, 1), spike(145), spike(146),
    orb(152, 2.2), spike(152), spike(153),
    spike(161), spike(162), spike(163),
  ];

  return [
    {
      id: 0, name: 'Stereo Pulse', bpm: 128, baseSpeed: 370, length: 170 * B,
      bgTop: '#08132e', bgBot: '#0f2857', accent: '#38bdf8', block: '#0ea5e9', spike: '#f43f5e',
      bass: [65.41, 65.41, 82.41, 98.0], objects: l0,
    },
    {
      id: 1, name: 'Neon Velocity', bpm: 142, baseSpeed: 400, length: 180 * B,
      bgTop: '#1e0b36', bgBot: '#3b1266', accent: '#c084fc', block: '#a855f7', spike: '#fb7185',
      bass: [73.42, 73.42, 87.31, 110.0], objects: l1,
    },
    {
      id: 2, name: 'Cyber Vortex', bpm: 156, baseSpeed: 430, length: 174 * B,
      bgTop: '#1b0714', bgBot: '#450a26', accent: '#fbbf24', block: '#f43f5e', spike: '#facc15',
      bass: [55.0, 65.41, 73.42, 82.41], objects: l2,
    },
  ];
}

const LEVELS = makeLevels();

// Audio Synth
let muted = safeGet('bv_muted') === '1';
let audioCtx = null;
function getVol() {
  const raw = safeGet('bv_volume');
  if (raw === null || raw === '') return 0.7;
  const v = Number(raw);
  return Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : 0.7;
}
function ac() {
  if (!audioCtx && typeof AudioContext !== 'undefined') audioCtx = new AudioContext();
  if (audioCtx && audioCtx.state === 'suspended') audioCtx.resume().catch(() => {});
  return audioCtx;
}
function tone(freq, dur, { type = 'triangle', vol = 0.1, slide = 0, delay = 0 } = {}) {
  const master = getVol();
  if (muted || master <= 0) return;
  const c = ac();
  if (!c) return;
  const t = c.currentTime + delay;
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, freq * slide), t + dur);
  const v = Math.max(0.0001, vol * master);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(v, t + 0.006);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(c.destination);
  o.start(t);
  o.stop(t + dur + 0.03);
}
function kick(delay = 0) {
  tone(135, 0.14, { type: 'sine', vol: 0.18, slide: 0.25, delay });
}
function snare(delay = 0) {
  tone(220, 0.07, { type: 'sawtooth', vol: 0.07, slide: 0.4, delay });
}
const sfx = {
  jump: () => tone(360, 0.1, { type: 'square', vol: 0.06, slide: 1.7 }),
  orb: () => tone(620, 0.12, { type: 'triangle', vol: 0.09, slide: 1.55 }),
  pad: () => tone(480, 0.16, { type: 'sine', vol: 0.1, slide: 1.9 }),
  portal: () => { tone(440, 0.12, { type: 'triangle', vol: 0.09, slide: 1.5 }); tone(660, 0.14, { type: 'sine', vol: 0.08, delay: 0.05 }); },
  crash: () => { tone(120, 0.28, { type: 'sawtooth', vol: 0.15, slide: 0.22 }); },
  win: () => [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.2, { type: 'triangle', vol: 0.11, delay: i * 0.09 })),
};

// State & Storage
const bestKey = (lvlId) => `bv_geodash_best_${username}_${lvlId}`;
function getBestPct(lvlId) { return Number(safeGet(bestKey(lvlId))) || 0; }
function setBestPct(lvlId, pct) { safeSet(bestKey(lvlId), pct); }

const gd = {
  levelIdx: 0,
  running: false,
  paused: false,
  won: false,
  practice: false,
  attempts: 1,
  worldX: 0,
  py: FLOOR_Y - PLAYER_SIZE,
  vy: 0,
  rot: 0,
  grounded: true,
  mode: 'cube', // 'cube' | 'ship'
  gravDir: 1,   // 1 normal, -1 flipped
  speedMult: 1,
  coyote: 0,
  jumpBuffer: 0,
  squashX: 1,
  squashY: 1,
  trauma: 0,
  hitStopTimer: 0,
  beatPulse: 0,
  deadTimer: 0,
  beatTimer: 0,
  beatStep: 0,
  runTime: 0,
  checkpoint: null,
  practiceTimer: 0,
  inputHeld: false,
  inputPressed: false,
};

// Pooled particles (trail + shatter)
const particles = [];
for (let i = 0; i < 64; i++) {
  particles.push({ active: false, x: 0, y: 0, vx: 0, vy: 0, size: 6, color: '#38bdf8', life: 0, maxLife: 1 });
}
function spawnParticle(x, y, vx, vy, size, color, life) {
  for (let i = 0; i < particles.length; i++) {
    const p = particles[i];
    if (!p.active) {
      p.active = true; p.x = x; p.y = y; p.vx = vx; p.vy = vy;
      p.size = size; p.color = color; p.life = life; p.maxLife = life;
      return;
    }
  }
}

function updateHud() {
  const lvl = LEVELS[gd.levelIdx];
  const pct = Math.min(100, Math.max(0, Math.floor((gd.worldX / lvl.length) * 100)));
  $('hud-level').textContent = `${lvl.name}${gd.practice ? ' [PRACTICE]' : ''}`;
  $('hud-pct').textContent = `${pct}%`;
  $('hud-progress-fill').style.width = `${pct}%`;
  $('hud-attempts').textContent = String(gd.attempts);
  $('hud-best').textContent = `${getBestPct(gd.levelIdx)}%`;
  const coins = Number(safeGet(`bv_coins_${username}`)) || 0;
  $('hud-coins').textContent = `${coins.toLocaleString()} DB`;
  $('btn-practice').classList.toggle('on', gd.practice);
  $('btn-mute').textContent = muted ? '🔇' : '🔊';
}

function saveCheckpoint() {
  gd.checkpoint = {
    worldX: gd.worldX,
    py: gd.py,
    vy: 0,
    mode: gd.mode,
    gravDir: gd.gravDir,
    speedMult: gd.speedMult,
  };
}

function resetRun(useCheckpoint = false) {
  const lvl = LEVELS[gd.levelIdx];
  for (const o of lvl.objects) o.used = false;
  gd.won = false;
  gd.deadTimer = 0;
  gd.coyote = 0;
  gd.jumpBuffer = 0;
  gd.squashX = 1;
  gd.squashY = 1;
  gd.rot = 0;
  if (useCheckpoint && gd.practice && gd.checkpoint) {
    gd.worldX = gd.checkpoint.worldX;
    gd.py = gd.checkpoint.py;
    gd.vy = 0;
    gd.mode = gd.checkpoint.mode;
    gd.gravDir = gd.checkpoint.gravDir;
    gd.speedMult = gd.checkpoint.speedMult;
    gd.grounded = false;
  } else {
    gd.worldX = 0;
    gd.py = FLOOR_Y - PLAYER_SIZE;
    gd.vy = 0;
    gd.mode = 'cube';
    gd.gravDir = 1;
    gd.speedMult = 1;
    gd.grounded = true;
    gd.runTime = 0;
    gd.checkpoint = null;
  }
  updateHud();
}

function startLevel(idx) {
  gd.levelIdx = idx;
  gd.attempts = 1;
  gd.checkpoint = null;
  gd.running = true;
  gd.paused = false;
  gd.inputHeld = false;
  gd.inputPressed = false;
  accum = 0;
  $('start-overlay').hidden = true;
  $('pause-overlay').hidden = true;
  $('win-overlay').hidden = true;
  resetRun(false);
  ensureLoop();
}

function togglePause(forceState) {
  if (!gd.running || gd.won) return;
  const next = typeof forceState === 'boolean' ? forceState : !gd.paused;
  if (next === gd.paused) return;
  gd.paused = next;
  gd.inputHeld = false;
  gd.inputPressed = false;
  accum = 0;
  $('pause-overlay').hidden = !next;
  if (next) {
    stopLoop();
    render();
  } else {
    ensureLoop();
  }
}

function crash() {
  if (gd.deadTimer > 0 || gd.won) return;
  sfx.crash();
  hapticPattern('crash');
  flashEdgeVignette('danger', 0.9);
  const jm = getJuiceMultiplier();
  gd.trauma = Math.min(1, 1 * jm);
  gd.hitStopTimer = 0.065 * Math.min(1.25, jm);
  gd.deadTimer = 0.4;
  const lvl = LEVELS[gd.levelIdx];
  for (let i = 0; i < 20; i++) {
    const a = Math.random() * Math.PI * 2;
    const sp = 140 + Math.random() * 260;
    spawnParticle(PLAYER_SCREEN_X + PLAYER_SIZE / 2, gd.py + PLAYER_SIZE / 2, Math.cos(a) * sp, Math.sin(a) * sp, 7, lvl.accent, 0.45);
  }
  if (!gd.practice) {
    const pct = Math.min(99, Math.floor((gd.worldX / lvl.length) * 100));
    const prev = getBestPct(gd.levelIdx);
    if (pct > prev) {
      setBestPct(gd.levelIdx, pct);
      if (session) {
        const gain = Math.max(2, Math.floor((pct - prev) * 0.5));
        addCoins(session.username, gain);
        awardXp(session.username, Math.max(5, gain));
        submitLeaderboardScore('geodash', pct, gd.runTime, session);
      }
    }
  }
}

function winLevel() {
  if (gd.won) return;
  gd.won = true;
  gd.running = false;
  gd.paused = false;
  sfx.win();
  if (!gd.practice) {
    setBestPct(gd.levelIdx, 100);
    if (session) {
      const reward = 50 + gd.levelIdx * 25;
      addCoins(session.username, reward);
      awardXp(session.username, 60 + gd.levelIdx * 20);
      updateChallengeProgress(session.username, 'coins', reward);
      submitLeaderboardScore('geodash', 100, Number(gd.runTime.toFixed(2)), session);
    }
  }
  updateHud();
  $('win-overlay').hidden = false;
  const nextBtn = $('btn-next-level');
  if (nextBtn) nextBtn.hidden = gd.levelIdx >= LEVELS.length - 1;
}

// Input wiring
function pressInput() {
  if (!gd.running || gd.paused || gd.won) return;
  ac();
  if (!gd.inputHeld) gd.inputPressed = true;
  gd.inputHeld = true;
  if (gd.running && gd.mode === 'cube') gd.jumpBuffer = 0.11;
}
function releaseInput() { gd.inputHeld = false; }

window.addEventListener('keydown', (e) => {
  if (e.code === 'Escape' || e.code === 'KeyP') {
    if (!e.repeat) {
      if (e.code === 'Escape' && document.querySelector('.db-switcher[open]')) return;
      togglePause();
    }
    return;
  }
  if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'KeyW') {
    e.preventDefault();
    if (!e.repeat) pressInput();
  } else if (e.code === 'KeyF' && !e.repeat) {
    gd.practice = !gd.practice;
    if (gd.practice && gd.running) saveCheckpoint();
    updateHud();
  } else if (e.code === 'KeyR' && !e.repeat && (gd.running || gd.won)) {
    startLevel(gd.levelIdx);
  } else if (e.code === 'KeyC' && gd.practice && gd.running && !gd.paused) {
    saveCheckpoint();
  } else if (e.code === 'KeyM' && !e.repeat) {
    muted = !muted;
    safeSet('bv_muted', muted ? '1' : '0');
    updateHud();
  }
});
window.addEventListener('keyup', (e) => {
  if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'KeyW') releaseInput();
});
window.addEventListener('blur', () => {
  gd.inputHeld = false;
  gd.inputPressed = false;
  if (gd.running && !gd.won && !gd.paused) togglePause(true);
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    gd.inputHeld = false;
    gd.inputPressed = false;
    if (gd.running && !gd.won && !gd.paused) togglePause(true);
  }
});
canvas.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  if (!gd.running || gd.paused || gd.won) return;
  pressInput();
});
window.addEventListener('pointerup', releaseInput);
window.addEventListener('pointercancel', releaseInput);

document.querySelectorAll('.gd-level-btn').forEach((btn) => {
  btn.onclick = () => startLevel(Number(btn.dataset.level) || 0);
});
$('btn-pause').onclick = () => togglePause();
$('btn-resume').onclick = () => togglePause(false);
$('btn-pause-retry').onclick = () => startLevel(gd.levelIdx);
$('btn-pause-levels').onclick = () => {
  gd.running = false;
  gd.paused = false;
  gd.inputHeld = false;
  gd.inputPressed = false;
  $('pause-overlay').hidden = true;
  $('start-overlay').hidden = false;
  stopLoop();
  render();
};
$('btn-pause-home').onclick = () => { location.href = 'home.html'; };
$('btn-practice').onclick = () => {
  gd.practice = !gd.practice;
  if (gd.practice && gd.running) saveCheckpoint();
  updateHud();
};
$('btn-mute').onclick = () => {
  muted = !muted;
  safeSet('bv_muted', muted ? '1' : '0');
  updateHud();
};
$('btn-leave').onclick = () => { location.href = 'home.html'; };
$('btn-replay').onclick = () => startLevel(gd.levelIdx);
$('btn-next-level').onclick = () => startLevel(Math.min(LEVELS.length - 1, gd.levelIdx + 1));

// Fixed-step Physics
const STEP = 1 / 120;
let accum = 0;

function stepPhysics(dt) {
  const lvl = LEVELS[gd.levelIdx];
  gd.runTime += dt;

  // Rhythm Synth
  const beatLen = 60 / lvl.bpm;
  gd.beatTimer += dt;
  if (gd.beatTimer >= beatLen * 0.5) {
    gd.beatTimer -= beatLen * 0.5;
    gd.beatStep = (gd.beatStep + 1) % 8;
    if (gd.beatStep % 2 === 0) {
      kick();
      gd.beatPulse = 1;
    }
    if (gd.beatStep === 2 || gd.beatStep === 6) snare();
    const bassFreq = lvl.bass[Math.floor(gd.beatStep / 2) % lvl.bass.length];
    tone(bassFreq * (gd.beatStep % 2 ? 2 : 1), beatLen * 0.42, { type: 'sawtooth', vol: 0.045 });
  }

  // Practice auto-checkpoint
  if (gd.practice && gd.grounded) {
    gd.practiceTimer += dt;
    if (gd.practiceTimer >= 2.6) {
      gd.practiceTimer = 0;
      saveCheckpoint();
    }
  }

  const speed = lvl.baseSpeed * gd.speedMult;
  gd.worldX += speed * dt;
  if (gd.worldX >= lvl.length) { winLevel(); return; }

  const pxWorld = gd.worldX + PLAYER_SCREEN_X;
  const g = 2450 * gd.gravDir;

  if (gd.mode === 'cube') {
    if (gd.grounded) gd.coyote = 0.085;
    else gd.coyote = Math.max(0, gd.coyote - dt);
    gd.jumpBuffer = Math.max(0, gd.jumpBuffer - dt);

    if ((gd.jumpBuffer > 0 || (gd.inputHeld && gd.grounded)) && gd.coyote > 0) {
      gd.vy = -760 * gd.gravDir;
      gd.grounded = false;
      gd.coyote = 0;
      gd.jumpBuffer = 0;
      gd.squashX = 0.78;
      gd.squashY = 1.24;
      sfx.jump();
      hapticPattern('tap');
      const pyDust = gd.gravDir === 1 ? gd.py + PLAYER_SIZE : gd.py;
      for (let k = 0; k < 4; k++) {
        spawnParticle(PLAYER_SCREEN_X + PLAYER_SIZE * 0.5, pyDust, -90 - Math.random() * 90, (Math.random() - 0.5) * 80 * gd.gravDir, 5, lvl.accent, 0.24);
      }
    }

    gd.vy += g * dt;
    gd.py += gd.vy * dt;
  } else {
    // Ship mode
    const thrust = gd.inputHeld ? -1900 * gd.gravDir : 1550 * gd.gravDir;
    gd.vy = Math.max(-520, Math.min(520, gd.vy + thrust * dt));
    gd.py += gd.vy * dt;
    gd.rot = Math.max(-0.55, Math.min(0.55, gd.vy / 700));
  }

  // Floor & Ceiling bounds
  let landed = false;
  if (gd.gravDir === 1) {
    if (gd.py + PLAYER_SIZE >= FLOOR_Y && gd.vy >= 0) {
      if (!gd.grounded && gd.vy > 180) landed = true;
      gd.py = FLOOR_Y - PLAYER_SIZE;
      gd.vy = 0;
      gd.grounded = true;
    } else if (gd.py <= CEIL_Y) {
      gd.py = CEIL_Y;
      gd.vy = Math.max(0, gd.vy);
    } else if (gd.mode === 'cube') {
      gd.grounded = false;
    }
  } else {
    if (gd.py <= CEIL_Y && gd.vy <= 0) {
      if (!gd.grounded && gd.vy < -180) landed = true;
      gd.py = CEIL_Y;
      gd.vy = 0;
      gd.grounded = true;
    } else if (gd.py + PLAYER_SIZE >= FLOOR_Y) {
      gd.py = FLOOR_Y - PLAYER_SIZE;
      gd.vy = Math.min(0, gd.vy);
    } else if (gd.mode === 'cube') {
      gd.grounded = false;
    }
  }

  // Collisions
  for (let i = 0; i < lvl.objects.length; i++) {
    const o = lvl.objects[i];
    if (o.kind === 'orb') {
      if (!o.used && gd.inputPressed) {
        const dx = (pxWorld + PLAYER_SIZE / 2) - o.x;
        const dy = (gd.py + PLAYER_SIZE / 2) - o.y;
        if (dx * dx + dy * dy <= (o.r + PLAYER_SIZE * 0.65) ** 2) {
          o.used = true;
          gd.vy = -760 * gd.gravDir;
          gd.grounded = false;
          gd.squashX = 0.78; gd.squashY = 1.24;
          sfx.orb();
          hapticPattern('collect');
          flashEdgeVignette('combo', 0.55);
          gd.hitStopTimer = Math.max(gd.hitStopTimer, 0.03 * Math.min(1.25, getJuiceMultiplier()));
          spawnParticle(PLAYER_SCREEN_X + PLAYER_SIZE / 2, gd.py + PLAYER_SIZE / 2, -90, 0, 8, '#facc15', 0.3);
        }
      }
      continue;
    }

    const ox = o.x;
    const oy = o.y;
    const ow = o.w;
    const oh = o.h;
    if (pxWorld + PLAYER_SIZE <= ox || pxWorld >= ox + ow || gd.py + PLAYER_SIZE <= oy || gd.py >= oy + oh) continue;

    if (o.kind === 'spike') {
      // Forgiving inner hitbox for spikes
      const padX = 9, padY = 8;
      if (pxWorld + PLAYER_SIZE - padX > ox + padX && pxWorld + padX < ox + ow - padX &&
          gd.py + PLAYER_SIZE - padY > oy + padY && gd.py + padY < oy + oh - padY) {
        crash();
        return;
      }
    } else if (o.kind === 'block') {
      const prevY = gd.py - gd.vy * dt;
      if (gd.gravDir === 1 && prevY + PLAYER_SIZE <= oy + 12 && gd.vy >= 0) {
        if (!gd.grounded && gd.vy > 180) landed = true;
        gd.py = oy - PLAYER_SIZE;
        gd.vy = 0;
        gd.grounded = true;
      } else if (gd.gravDir === -1 && prevY >= oy + oh - 12 && gd.vy <= 0) {
        if (!gd.grounded && gd.vy < -180) landed = true;
        gd.py = oy + oh;
        gd.vy = 0;
        gd.grounded = true;
      } else {
        crash();
        return;
      }
    } else if (o.kind === 'pad') {
      gd.vy = -980 * gd.gravDir;
      gd.grounded = false;
      gd.squashX = 0.74; gd.squashY = 1.3;
      sfx.pad();
      hapticPattern('combo');
      flashEdgeVignette('boost', 0.65);
      gd.trauma = Math.min(1, gd.trauma + 0.22 * getJuiceMultiplier());
    } else if (o.kind === 'portal' && !o.used) {
      o.used = true;
      sfx.portal();
      hapticPattern('combo');
      flashEdgeVignette('boost', 0.75);
      gd.trauma = Math.min(1, gd.trauma + 0.3 * getJuiceMultiplier());
      gd.hitStopTimer = Math.max(gd.hitStopTimer, 0.04 * Math.min(1.25, getJuiceMultiplier()));
      if (o.mode === 'ship') gd.mode = 'ship';
      else if (o.mode === 'cube') gd.mode = 'cube';
      else if (o.mode === 'grav_flip') gd.gravDir = -1;
      else if (o.mode === 'grav_norm') gd.gravDir = 1;
      else if (o.mode === 'speed_fast') gd.speedMult = 1.28;
      else if (o.mode === 'speed_turbo') gd.speedMult = 1.52;
      else if (o.mode === 'speed_norm') gd.speedMult = 1.0;
    }
  }

  if (landed) {
    gd.squashX = 1.26;
    gd.squashY = 0.76;
    const pyLand = gd.gravDir === 1 ? gd.py + PLAYER_SIZE : gd.py;
    for (let k = 0; k < 5; k++) {
      spawnParticle(PLAYER_SCREEN_X + PLAYER_SIZE * 0.5, pyLand, -60 + (Math.random() - 0.5) * 140, -30 * gd.gravDir - Math.random() * 40 * gd.gravDir, 4.5, '#e2e8f0', 0.22);
    }
  }
  gd.squashX += (1 - gd.squashX) * Math.min(1, 16 * dt);
  gd.squashY += (1 - gd.squashY) * Math.min(1, 16 * dt);

  if (gd.mode === 'cube') {
    if (!gd.grounded) gd.rot += 6.2 * gd.gravDir * dt;
    else gd.rot = Math.round(gd.rot / (Math.PI / 2)) * (Math.PI / 2);
  }

  if (Math.random() < 0.45) {
    spawnParticle(PLAYER_SCREEN_X + 2, gd.py + PLAYER_SIZE - 4, -speed * 0.35, (Math.random() - 0.5) * 40, 5, lvl.accent, 0.28);
  }
  gd.inputPressed = false;
}

let cachedBgGrad = null;
let cachedBgIdx = -1;
function render() {
  const lvl = LEVELS[gd.levelIdx];
  if (!cachedBgGrad || cachedBgIdx !== gd.levelIdx) {
    cachedBgIdx = gd.levelIdx;
    cachedBgGrad = ctx.createLinearGradient(0, 0, 0, H);
    cachedBgGrad.addColorStop(0, lvl.bgTop);
    cachedBgGrad.addColorStop(1, lvl.bgBot);
  }
  ctx.fillStyle = cachedBgGrad;
  ctx.fillRect(0, 0, W, H);

  ctx.save();
  if (gd.trauma > 0) {
    const sh = gd.trauma * gd.trauma * 16;
    ctx.translate((Math.random() - 0.5) * sh, (Math.random() - 0.5) * sh);
  }

  // Parallax Grid (beat-reactive pulse)
  const pulseAlpha = 0.06 + gd.beatPulse * 0.07 * Math.min(1.3, getJuiceMultiplier());
  ctx.strokeStyle = `rgba(255,255,255,${pulseAlpha.toFixed(3)})`;
  ctx.lineWidth = 1;
  const off = (gd.worldX * 0.35) % 48;
  for (let x = -off; x < W; x += 48) {
    ctx.beginPath(); ctx.moveTo(x, CEIL_Y); ctx.lineTo(x, FLOOR_Y); ctx.stroke();
  }

  // Peripheral Speed-Lines on turbo/fast portals (outer 12% edges only)
  const jmDraw = getJuiceMultiplier();
  if (gd.running && gd.speedMult > 1.1 && jmDraw > 0) {
    ctx.strokeStyle = `rgba(56, 189, 248, ${(0.22 * Math.min(1.2, jmDraw)).toFixed(2)})`;
    ctx.lineWidth = 2;
    for (let i = 0; i < 6; i++) {
      const topEdge = i % 2 === 0;
      const ly = topEdge ? CEIL_Y + 12 + (i * 11) % 36 : FLOOR_Y - 12 - (i * 11) % 36;
      const lx = ((W - ((gd.worldX * 1.4 + i * 190) % (W + 140))) + W) % (W + 140) - 70;
      ctx.beginPath(); ctx.moveTo(lx, ly); ctx.lineTo(lx + 58, ly); ctx.stroke();
    }
  }

  // Floor & Ceiling
  ctx.fillStyle = '#090d1a';
  ctx.fillRect(0, FLOOR_Y, W, H - FLOOR_Y);
  ctx.fillRect(0, 0, W, CEIL_Y);
  ctx.strokeStyle = lvl.accent;
  ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(0, FLOOR_Y); ctx.lineTo(W, FLOOR_Y); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(0, CEIL_Y); ctx.lineTo(W, CEIL_Y); ctx.stroke();

  // Objects
  for (let i = 0; i < lvl.objects.length; i++) {
    const o = lvl.objects[i];
    const sx = o.x - gd.worldX;
    if (sx < -120 || sx > W + 120) continue;

    if (o.kind === 'block') {
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(sx, o.y, o.w, o.h);
      ctx.strokeStyle = lvl.block;
      ctx.lineWidth = 2.5;
      ctx.strokeRect(sx + 1, o.y + 1, o.w - 2, o.h - 2);
    } else if (o.kind === 'spike') {
      ctx.fillStyle = lvl.spike;
      ctx.beginPath();
      if (o.flipped) {
        ctx.moveTo(sx, o.y); ctx.lineTo(sx + o.w, o.y); ctx.lineTo(sx + o.w / 2, o.y + o.h);
      } else {
        ctx.moveTo(sx, o.y + o.h); ctx.lineTo(sx + o.w, o.y + o.h); ctx.lineTo(sx + o.w / 2, o.y);
      }
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    } else if (o.kind === 'pad') {
      ctx.fillStyle = '#facc15';
      ctx.fillRect(sx, o.y, o.w, o.h);
    } else if (o.kind === 'orb') {
      ctx.strokeStyle = o.used ? '#64748b' : '#facc15';
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(sx, o.y, o.r, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = o.used ? 'rgba(100,116,139,0.2)' : 'rgba(250,204,21,0.35)';
      ctx.fill();
    } else if (o.kind === 'portal') {
      const pCol = o.mode === 'ship' ? '#ec4899' : o.mode.startsWith('grav') ? '#38bdf8' : o.mode.startsWith('speed') ? '#facc15' : '#22c55e';
      ctx.strokeStyle = pCol;
      ctx.lineWidth = 4;
      ctx.strokeRect(sx, o.y, o.w, o.h);
      ctx.fillStyle = `${pCol}33`;
      ctx.fillRect(sx, o.y, o.w, o.h);
    }
  }

  // Practice Checkpoint Marker
  if (gd.practice && gd.checkpoint) {
    const cx = gd.checkpoint.worldX + PLAYER_SCREEN_X - gd.worldX;
    if (cx > -20 && cx < W + 20) {
      ctx.fillStyle = '#22c55e';
      ctx.beginPath();
      ctx.moveTo(cx, gd.checkpoint.py);
      ctx.lineTo(cx + 10, gd.checkpoint.py + 10);
      ctx.lineTo(cx, gd.checkpoint.py + 20);
      ctx.lineTo(cx - 10, gd.checkpoint.py + 10);
      ctx.closePath();
      ctx.fill();
    }
  }

  // Particles
  for (let i = 0; i < particles.length; i++) {
    const p = particles[i];
    if (!p.active) continue;
    ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
    ctx.fillStyle = p.color;
    ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
  }
  ctx.globalAlpha = 1;

  // Player
  if (gd.deadTimer <= 0) {
    ctx.save();
    ctx.translate(PLAYER_SCREEN_X + PLAYER_SIZE / 2, gd.py + PLAYER_SIZE / 2);
    ctx.rotate(gd.rot);
    ctx.scale(gd.squashX, gd.squashY * gd.gravDir);
    if (gd.mode === 'ship') {
      ctx.fillStyle = '#ec4899';
      ctx.beginPath();
      ctx.moveTo(-18, 6); ctx.lineTo(20, 4); ctx.lineTo(6, -12); ctx.lineTo(-14, -8);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.stroke();
    } else {
      ctx.fillStyle = lvl.accent;
      ctx.fillRect(-PLAYER_SIZE / 2, -PLAYER_SIZE / 2, PLAYER_SIZE, PLAYER_SIZE);
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2.5;
      ctx.strokeRect(-PLAYER_SIZE / 2, -PLAYER_SIZE / 2, PLAYER_SIZE, PLAYER_SIZE);
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(4, -8, 7, 7);
      ctx.fillRect(-6, -8, 7, 7);
    }
    ctx.restore();
  }

  ctx.restore();
}

let last = performance.now();
let rafId = null;
function needsLoop() {
  if (gd.paused) return false;
  return gd.running || gd.trauma > 0 || gd.beatPulse > 0 || particles.some((p) => p.active);
}
function stopLoop() {
  if (rafId !== null) {
    cancelAnimationFrame(rafId);
    rafId = null;
  }
}
function ensureLoop() {
  if (rafId === null && needsLoop()) {
    last = performance.now();
    rafId = requestAnimationFrame(loop);
  }
}
function loop(now) {
  rafId = null;
  if (gd.paused) {
    render();
    return;
  }
  const rawDt = Math.min(0.05, Math.max(0, (now - last) / 1000));
  last = now;

  if (gd.trauma > 0) gd.trauma = Math.max(0, gd.trauma - rawDt * 2.8);
  if (gd.beatPulse > 0) gd.beatPulse = Math.max(0, gd.beatPulse - rawDt * 4.5);

  for (let i = 0; i < particles.length; i++) {
    const p = particles[i];
    if (!p.active) continue;
    p.life -= rawDt;
    if (p.life <= 0) { p.active = false; continue; }
    p.x += p.vx * rawDt;
    p.y += p.vy * rawDt;
  }

  if (gd.running) {
    if (gd.hitStopTimer > 0) {
      gd.hitStopTimer = Math.max(0, gd.hitStopTimer - rawDt);
    } else if (gd.deadTimer > 0) {
      gd.deadTimer -= rawDt;
      if (gd.deadTimer <= 0) {
        gd.attempts++;
        resetRun(gd.practice);
      }
    } else {
      accum += rawDt;
      while (accum >= STEP && gd.running && gd.deadTimer <= 0) {
        stepPhysics(STEP);
        accum -= STEP;
      }
      updateHud();
    }
  }

  render();
  if (needsLoop()) {
    rafId = requestAnimationFrame(loop);
  }
}

updateHud();
render();
