// DashBlox Flappy Dash — Neon Arcade Pipe Dodger with Bonus Coins, Medals & Juice.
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

const canvas = $('flappy-canvas');
const ctx = canvas.getContext('2d');
const W = 520;
const H = 640;
const FLOOR_Y = 568;
canvas.width = W;
canvas.height = H;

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
const sfx = {
  flap: () => tone(340 * (0.95 + Math.random() * 0.1), 0.09, { type: 'sine', vol: 0.08, slide: 1.65 }),
  score: () => { tone(587, 0.08, { type: 'triangle', vol: 0.09 }); tone(880, 0.12, { type: 'triangle', vol: 0.09, delay: 0.05 }); },
  coin: () => { tone(988, 0.07, { type: 'sine', vol: 0.09 }); tone(1319, 0.14, { type: 'triangle', vol: 0.09, delay: 0.05 }); },
  crash: () => { tone(130, 0.28, { type: 'sawtooth', vol: 0.15, slide: 0.22 }); },
};

function getMedal(score) {
  if (score >= 100) return { label: '💎 Platinum', short: '💎' };
  if (score >= 50) return { label: '🥇 Gold', short: '🥇' };
  if (score >= 25) return { label: '🥈 Silver', short: '🥈' };
  if (score >= 10) return { label: '🥉 Bronze', short: '🥉' };
  return { label: '— None', short: '—' };
}

const bestKey = `bv_flappy_best_${username}`;
let bestScore = Number(safeGet(bestKey)) || 0;

// Parallax skyline buildings
const buildings = [];
for (let i = 0; i < 14; i++) {
  buildings.push({
    x: i * 48,
    w: 36 + (i % 3) * 10,
    h: 90 + ((i * 53) % 130),
  });
}

// Pooled particles & floating texts
const particles = [];
for (let i = 0; i < 48; i++) {
  particles.push({ active: false, x: 0, y: 0, vx: 0, vy: 0, size: 5, color: '#fde047', life: 0, maxLife: 1 });
}
const floats = [];
for (let i = 0; i < 12; i++) {
  floats.push({ active: false, x: 0, y: 0, text: '', color: '#fff', life: 0 });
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
function spawnFloat(x, y, text, color) {
  for (let i = 0; i < floats.length; i++) {
    const f = floats[i];
    if (!f.active) {
      f.active = true; f.x = x; f.y = y; f.text = text; f.color = color; f.life = 0.75;
      return;
    }
  }
}

const state = {
  phase: 'READY', // 'READY' | 'PLAYING' | 'PAUSED' | 'GAMEOVER'
  score: 0,
  runCoins: 0,
  birdX: 135,
  birdY: 280,
  birdVy: 0,
  birdRot: 0,
  wingPhase: 0,
  pipes: [],
  coins: [],
  spawnTimer: 0,
  groundOff: 0,
  trauma: 0,
  flash: 0,
  goCooldown: 0,
};

function updateHud() {
  $('hud-score').textContent = String(state.score);
  $('hud-best').textContent = String(bestScore);
  const totalDb = Number(safeGet(`bv_coins_${username}`)) || 0;
  $('hud-coins').textContent = `${totalDb.toLocaleString()} DB`;
  $('hud-medal').textContent = getMedal(state.score).label;
  $('btn-mute').textContent = muted ? '🔇' : '🔊';
}

function startGame() {
  ac();
  state.phase = 'PLAYING';
  state.score = 0;
  state.runCoins = 0;
  state.birdY = 270;
  state.birdVy = -430;
  state.birdRot = -0.45;
  state.pipes.length = 0;
  state.coins.length = 0;
  state.spawnTimer = 0.5;
  state.trauma = 0;
  state.flash = 0;
  $('start-overlay').hidden = true;
  $('pause-overlay').hidden = true;
  $('gameover-overlay').hidden = true;
  sfx.flap();
  updateHud();
  ensureLoop();
}

function togglePause(forceState) {
  if (state.phase !== 'PLAYING' && state.phase !== 'PAUSED') return;
  const next = typeof forceState === 'boolean' ? forceState : state.phase === 'PLAYING';
  if (next && state.phase === 'PAUSED') return;
  if (!next && state.phase === 'PLAYING') return;
  state.phase = next ? 'PAUSED' : 'PLAYING';
  $('pause-overlay').hidden = !next;
  if (next) {
    stopLoop();
    render();
  } else {
    ensureLoop();
  }
}

function flap() {
  if (state.phase === 'READY') {
    startGame();
    return;
  }
  if (state.phase !== 'PLAYING') return;
  ac();
  state.birdVy = -465;
  state.birdRot = -0.48;
  state.wingPhase = Math.PI;
  sfx.flap();
  hapticPattern('tap');
  for (let i = 0; i < 6; i++) {
    spawnParticle(
      state.birdX - 10,
      state.birdY + 4,
      -60 - Math.random() * 80,
      40 + Math.random() * 90,
      4 + Math.random() * 3,
      i % 2 ? '#fde047' : '#38bdf8',
      0.35,
    );
  }
}

function triggerGameOver() {
  if (state.phase === 'GAMEOVER') return;
  state.phase = 'GAMEOVER';
  state.goCooldown = 0.42;
  const jm = getJuiceMultiplier();
  state.trauma = 1 * jm;
  state.flash = 0.75 * Math.min(1, jm);
  sfx.crash();
  hapticPattern('crash');
  flashEdgeVignette('danger', 0.85);

  for (let i = 0; i < 18; i++) {
    const a = Math.random() * Math.PI * 2;
    const sp = 90 + Math.random() * 200;
    spawnParticle(state.birdX, state.birdY, Math.cos(a) * sp, Math.sin(a) * sp, 6, i % 2 ? '#facc15' : '#f43f5e', 0.5);
  }

  if (state.score > bestScore) {
    bestScore = state.score;
    safeSet(bestKey, bestScore);
  }
  const dbReward = Math.max(0, state.score * 2 + state.runCoins);
  if (dbReward > 0 && session) {
    addCoins(session.username, dbReward);
    awardXp(session.username, Math.max(10, state.score * 2));
    updateChallengeProgress(session.username, 'coins', dbReward);
  }
  if (bestScore > 0 && session) {
    Promise.resolve(submitLeaderboardScore('flappy', bestScore, null, session)).catch(() => {});
  }

  updateHud();
  $('go-score').textContent = String(state.score);
  $('go-best').textContent = String(bestScore);
  $('go-medal').textContent = getMedal(state.score).label;
  $('gameover-overlay').hidden = false;
}

// Input wiring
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
    if (e.repeat) return;
    if (state.phase === 'GAMEOVER' && state.goCooldown <= 0) startGame();
    else flap();
  } else if (e.code === 'Enter' && state.phase === 'GAMEOVER' && state.goCooldown <= 0) {
    e.preventDefault();
    startGame();
  } else if (e.code === 'KeyM' && !e.repeat) {
    muted = !muted;
    safeSet('bv_muted', muted ? '1' : '0');
    updateHud();
  }
});

window.addEventListener('blur', () => {
  if (state.phase === 'PLAYING') togglePause(true);
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden && state.phase === 'PLAYING') togglePause(true);
});

canvas.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  if (state.phase === 'PAUSED') return;
  if (state.phase === 'GAMEOVER' && state.goCooldown <= 0) startGame();
  else flap();
});

$('btn-start').onclick = startGame;
$('btn-retry').onclick = startGame;
$('btn-pause').onclick = () => togglePause();
$('btn-resume').onclick = () => togglePause(false);
$('btn-pause-retry').onclick = startGame;
$('btn-pause-home').onclick = () => { location.href = 'home.html'; };
$('btn-mute').onclick = () => {
  muted = !muted;
  safeSet('bv_muted', muted ? '1' : '0');
  updateHud();
};
$('btn-leave').onclick = () => { location.href = 'home.html'; };
if ($('btn-go-home')) $('btn-go-home').onclick = () => { location.href = 'home.html'; };

function spawnPipe() {
  const gap = Math.max(124, 166 - state.score * 0.65);
  const minTop = 64;
  const maxTop = FLOOR_Y - gap - 64;
  const topH = minTop + Math.random() * Math.max(20, maxTop - minTop);
  const pipe = { x: W + 40, w: 66, topH, gap, scored: false };
  state.pipes.push(pipe);

  if (Math.random() < 0.72) {
    state.coins.push({
      x: pipe.x + pipe.w / 2,
      y: topH + gap / 2 + (Math.random() - 0.5) * 28,
      r: 13,
      collected: false,
      phase: Math.random() * 6,
    });
  }
}

function update(dt) {
  if (state.trauma > 0) state.trauma = Math.max(0, state.trauma - dt * 3.0);
  if (state.flash > 0) state.flash = Math.max(0, state.flash - dt * 2.8);
  if (state.goCooldown > 0) state.goCooldown -= dt;

  for (let i = 0; i < particles.length; i++) {
    const p = particles[i];
    if (!p.active) continue;
    p.life -= dt;
    if (p.life <= 0) { p.active = false; continue; }
    p.vy += 420 * dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
  }
  for (let i = 0; i < floats.length; i++) {
    const f = floats[i];
    if (!f.active) continue;
    f.life -= dt;
    f.y -= 45 * dt;
    if (f.life <= 0) f.active = false;
  }

  if (state.phase === 'READY') {
    state.wingPhase += dt * 9;
    state.birdY = 275 + Math.sin(performance.now() * 0.004) * 10;
    state.groundOff = (state.groundOff + 140 * dt) % 40;
    return;
  }

  if (state.phase !== 'PLAYING') return;

  const speed = Math.min(265, 195 + state.score * 1.1);
  state.groundOff = (state.groundOff + speed * dt) % 40;
  for (let i = 0; i < buildings.length; i++) {
    buildings[i].x -= speed * 0.18 * dt;
    if (buildings[i].x + buildings[i].w < 0) buildings[i].x += buildings.length * 48;
  }

  // Bird physics
  state.birdVy += 1520 * dt;
  state.birdY += state.birdVy * dt;
  state.wingPhase += dt * (state.birdVy < 0 ? 18 : 8);
  const targetRot = state.birdVy < 0 ? -0.45 : Math.min(1.25, state.birdVy / 520);
  state.birdRot += (targetRot - state.birdRot) * Math.min(1, dt * 10);

  if (state.birdY - 15 < 0) { state.birdY = 15; state.birdVy = 0; }
  if (state.birdY + 15 >= FLOOR_Y) {
    state.birdY = FLOOR_Y - 15;
    triggerGameOver();
    return;
  }

  // Pipes
  state.spawnTimer -= dt;
  if (state.spawnTimer <= 0) {
    state.spawnTimer = Math.max(1.22, 1.62 - state.score * 0.005);
    spawnPipe();
  }

  const br = 13; // forgiving circle radius
  for (let i = state.pipes.length - 1; i >= 0; i--) {
    const p = state.pipes[i];
    p.x -= speed * dt;

    if (!p.scored && p.x + p.w < state.birdX) {
      p.scored = true;
      state.score++;
      sfx.score();
      spawnFloat(state.birdX, state.birdY - 28, '+1', '#38bdf8');
      updateHud();
    }

    // Collision with top/bottom pipe
    if (state.birdX + br > p.x && state.birdX - br < p.x + p.w) {
      if (state.birdY - br < p.topH || state.birdY + br > p.topH + p.gap) {
        triggerGameOver();
        return;
      }
    }

    if (p.x + p.w < -20) state.pipes.splice(i, 1);
  }

  // Bonus Coins
  for (let i = state.coins.length - 1; i >= 0; i--) {
    const c = state.coins[i];
    c.x -= speed * dt;
    c.phase += dt * 5;
    if (!c.collected && Math.hypot(state.birdX - c.x, state.birdY - c.y) < br + c.r) {
      c.collected = true;
      state.runCoins += 3;
      sfx.coin();
      spawnFloat(c.x, c.y - 12, '+3 DB', '#facc15');
      for (let k = 0; k < 7; k++) {
        const a = (k / 7) * Math.PI * 2;
        spawnParticle(c.x, c.y, Math.cos(a) * 90, Math.sin(a) * 90, 4, '#facc15', 0.3);
      }
    }
    if (c.collected || c.x < -30) state.coins.splice(i, 1);
  }
}

let cachedSkyGrad = null;
function render() {
  if (!cachedSkyGrad) {
    cachedSkyGrad = ctx.createLinearGradient(0, 0, 0, H);
    cachedSkyGrad.addColorStop(0, '#07122b');
    cachedSkyGrad.addColorStop(0.65, '#0f2957');
    cachedSkyGrad.addColorStop(1, '#1e3a8a');
  }
  ctx.fillStyle = cachedSkyGrad;
  ctx.fillRect(0, 0, W, H);

  ctx.save();
  if (state.trauma > 0) {
    const sh = state.trauma * state.trauma * 14;
    ctx.translate((Math.random() - 0.5) * sh, (Math.random() - 0.5) * sh);
  }

  // Skyline
  ctx.fillStyle = 'rgba(15, 23, 42, 0.55)';
  for (let i = 0; i < buildings.length; i++) {
    const b = buildings[i];
    ctx.fillRect(b.x, FLOOR_Y - b.h, b.w, b.h);
  }

  // Pipes
  for (let i = 0; i < state.pipes.length; i++) {
    const p = state.pipes[i];
    const botY = p.topH + p.gap;
    ctx.fillStyle = '#0ea5e9';
    ctx.fillRect(p.x, 0, p.w, p.topH);
    ctx.fillRect(p.x, botY, p.w, FLOOR_Y - botY);
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(p.x - 4, p.topH - 22, p.w + 8, 22);
    ctx.fillRect(p.x - 4, botY, p.w + 8, 22);
    ctx.strokeStyle = '#e0f2fe';
    ctx.lineWidth = 2;
    ctx.strokeRect(p.x - 4, p.topH - 22, p.w + 8, 22);
    ctx.strokeRect(p.x - 4, botY, p.w + 8, 22);
  }

  // Coins
  for (let i = 0; i < state.coins.length; i++) {
    const c = state.coins[i];
    const rx = Math.max(3, Math.abs(Math.cos(c.phase)) * c.r);
    ctx.fillStyle = '#facc15';
    ctx.beginPath();
    ctx.ellipse(c.x, c.y, rx, c.r, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#fef08a';
    ctx.lineWidth = 2;
    ctx.stroke();
  }

  // Ground
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(0, FLOOR_Y, W, H - FLOOR_Y);
  ctx.fillStyle = '#22c55e';
  ctx.fillRect(0, FLOOR_Y, W, 8);
  ctx.fillStyle = '#16a34a';
  for (let x = -state.groundOff; x < W; x += 40) {
    ctx.fillRect(x, FLOOR_Y + 8, 20, 10);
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

  // Bird
  ctx.save();
  ctx.translate(state.birdX, state.birdY);
  ctx.rotate(state.birdRot);
  // Body
  ctx.fillStyle = '#facc15';
  ctx.beginPath(); ctx.ellipse(0, 0, 18, 14, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.stroke();
  // Wing
  ctx.fillStyle = '#38bdf8';
  ctx.beginPath(); ctx.ellipse(-4, Math.sin(state.wingPhase) * 4, 9, 6, -0.2, 0, Math.PI * 2); ctx.fill();
  // Eye
  ctx.fillStyle = '#fff';
  ctx.beginPath(); ctx.arc(8, -4, 5, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#0f172a';
  ctx.beginPath(); ctx.arc(10, -4, 2.5, 0, Math.PI * 2); ctx.fill();
  // Beak
  ctx.fillStyle = '#f97316';
  ctx.beginPath(); ctx.moveTo(15, -1); ctx.lineTo(25, 3); ctx.lineTo(15, 7); ctx.closePath(); ctx.fill();
  ctx.restore();

  // Floating Texts
  ctx.font = 'bold 20px Fredoka, sans-serif';
  ctx.textAlign = 'center';
  for (let i = 0; i < floats.length; i++) {
    const f = floats[i];
    if (!f.active) continue;
    ctx.globalAlpha = Math.max(0, f.life / 0.75);
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, f.x, f.y);
  }
  ctx.globalAlpha = 1;

  if (state.flash > 0) {
    ctx.fillStyle = `rgba(255,255,255,${state.flash * 0.55})`;
    ctx.fillRect(0, 0, W, H);
  }
  ctx.restore();
}

let last = performance.now();
let rafId = null;
function needsLoop() {
  if (state.phase === 'PLAYING') return true;
  if (state.phase === 'GAMEOVER') {
    return (
      state.trauma > 0 ||
      state.flash > 0 ||
      state.goCooldown > 0 ||
      particles.some((p) => p.active) ||
      floats.some((f) => f.active)
    );
  }
  return false;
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
  const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
  last = now;
  update(dt);
  render();
  if (needsLoop()) {
    rafId = requestAnimationFrame(loop);
  }
}

updateHud();
render();
