// Neon Pinball — original arcade pinball table for DashBlox.
import { requireSession, addCoins, awardXp, recordWorldPlayed, checkAutoBadges, updateChallengeProgress } from '../auth.js';
import { submitLeaderboardScore } from '../supabase.js';
import { getVolume, isMuted, toggleMute } from '../core/audio.js';

const session = requireSession();
if (!session) throw new Error('Session required');
recordWorldPlayed(session.username, 'pinball', 'Neon Pinball', 'pinball.html');

const canvas = document.getElementById('pb-canvas');
const ctx = canvas.getContext('2d');
const W = 400, H = 700, R = 9, SUB = 8, GRAV = 0.2, MAXV = 19;
const $ = (id) => document.getElementById(id);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const bestKey = `pb_best_${session.username}`;
let best = Number(localStorage.getItem(bestKey)) || 0;

// ───────── Audio ─────────
let actx = null;
function ac() { if (!actx) { try { actx = new (window.AudioContext || window.webkitAudioContext)(); } catch { return null; } } return actx; }
function tone(f, d = 0.08, type = 'square', vol = 0.05, slide = null) {
  if (isMuted()) return; const m = getVolume(); if (m <= 0) return; const a = ac(); if (!a) return;
  const t = a.currentTime, o = a.createOscillator(), g = a.createGain();
  o.type = type; o.frequency.setValueAtTime(f, t); if (slide) o.frequency.exponentialRampToValueAtTime(slide, t + d);
  g.gain.setValueAtTime(Math.max(0.0001, vol * m), t); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
  o.connect(g).connect(a.destination); o.start(t); o.stop(t + d + 0.02);
}
const sfx = {
  bumper: () => tone(520 + Math.random() * 200, 0.09, 'square', 0.06, 260),
  sling: () => tone(300, 0.06, 'sawtooth', 0.05, 150),
  flip: () => tone(140, 0.04, 'triangle', 0.05),
  target: () => tone(880, 0.07, 'square', 0.05, 1320),
  lane: () => tone(660, 0.1, 'triangle', 0.05, 990),
  launch: () => tone(200, 0.25, 'sawtooth', 0.05, 800),
  drain: () => tone(300, 0.6, 'sawtooth', 0.06, 60),
  saucer: () => { tone(400, 0.15, 'square', 0.05, 800); setTimeout(() => tone(800, 0.2, 'square', 0.05, 1600), 120); },
  bonus: () => { [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => tone(f, 0.12, 'square', 0.05), i * 90)); },
};

// ───────── Table geometry ─────────
// Walls: [x1, y1, x2, y2]
const WALLS = [
  // outer shell + top arch
  [20, 700, 20, 130], [20, 130, 45, 72], [45, 72, 95, 38], [95, 38, 160, 22], [160, 22, 240, 22], [240, 22, 305, 38], [305, 38, 355, 70], [355, 70, 388, 120], [388, 120, 388, 700],
  // plunger lane divider (right side of playfield)
  [360, 700, 360, 175],
  // plunger lane floor (top of the plunger)
  [360, 668, 388, 668],
  // (lower table: outlanes drain on the far sides, inlanes ride the guides onto the flippers — see guides below)
  // top lane posts
  [140, 52, 140, 84], [180, 52, 180, 84], [220, 52, 220, 84], [260, 52, 260, 84],
  // left target bank backing
  [38, 290, 38, 420],
];
// Inlane/outlane guides: outlane (outside) drains, inlane (inside) rolls onto the flipper.
// Every channel is ≥ 24px wide (ball is 18px) and each guide ends flush with the flipper pivot.
WALLS.push([46, 470, 46, 552], [46, 552, 122, 614], [334, 470, 334, 552], [334, 552, 279, 612]);
const SLINGS = [ // kicking faces of the slingshots
  { a: [72, 470], b: [108, 553], n: 1 },
  { a: [308, 470], b: [272, 553], n: -1 },
];
const SLING_BACK = [[72, 470, 72, 525], [72, 525, 108, 553], [308, 470, 308, 525], [308, 525, 272, 553]];
const BUMPERS = [
  { x: 150, y: 175, r: 22, flash: 0, pts: 100 },
  { x: 240, y: 160, r: 22, flash: 0, pts: 100 },
  { x: 195, y: 245, r: 24, flash: 0, pts: 150 },
];
const POSTS = [{ x: 300, y: 420, r: 6 }, { x: 90, y: 250, r: 6 }];
const TARGETS = [ // drop targets (vertical) on the left bank
  { x: 44, y1: 300, y2: 336, down: false, flash: 0 },
  { x: 44, y1: 342, y2: 378, down: false, flash: 0 },
  { x: 44, y1: 384, y2: 420, down: false, flash: 0 },
];
const LANES = [{ x: 160, lit: false }, { x: 200, lit: false }, { x: 240, lit: false }];
const SAUCER = { x: 300, y: 300, r: 13 };
const FLIP_LEN = 62;
const flippers = [
  { side: 'L', px: 130, py: 632, rest: 0.52, up: -0.48, ang: 0.52, prev: 0.52, held: false },
  { side: 'R', px: 270, py: 632, rest: Math.PI - 0.52, up: Math.PI + 0.48, ang: Math.PI - 0.52, prev: Math.PI - 0.52, held: false },
];
const LANE_X = 374; // plunger lane center

// ───────── State ─────────
const st = {
  running: false, paused: false, score: 0, ballsLeft: 3, ballNum: 1, mult: 1, saucerHits: 0, targetsCleared: 0,
  balls: [], plunger: 0, charging: false, saveT: 0, msg: '', msgT: 0, shake: 0, nudgeCD: 0, tilt: 0, nudgeCount: 0, tilted: false, captured: null, frame: 0,
};
const sparks = [];
const pendingTimers = new Set();
function scheduleTimer(fn, ms) {
  const id = setTimeout(() => {
    pendingTimers.delete(id);
    fn();
  }, ms);
  pendingTimers.add(id);
  return id;
}
function clearPendingTimers() {
  for (const id of pendingTimers) clearTimeout(id);
  pendingTimers.clear();
}
function msg(t, frames = 90) { st.msg = t; st.msgT = frames; }
function addScore(n) { st.score += n * st.mult; }
function newBall(inLane = true, x = LANE_X, y = 655) { return { x, y, vx: 0, vy: 0, inLane, lost: false, trail: [] }; }
function resetTable() {
  clearPendingTimers();
  for (const t of TARGETS) t.down = false;
  for (const l of LANES) l.lit = false;
  st.mult = 1; st.saucerHits = 0; st.targetsCleared = 0; st.nudgeCount = 0; st.tilted = false; st.tilt = 0;
}
function startGame() {
  ac()?.resume?.();
  Object.assign(st, { running: true, paused: false, score: 0, ballsLeft: 3, ballNum: 1, plunger: 0, charging: false, saveT: 0, captured: null, tilt: 0, nudgeCount: 0, tilted: false });
  resetTable();
  st.balls = [newBall()];
  msg('BALL 1 — LAUNCH!');
  $('ov-start').hidden = true; $('ov-over').hidden = true; $('ov-pause').hidden = true;
}

// ───────── Physics helpers ─────────
function spark(x, y, col, n = 8) { for (let i = 0; i < n; i++) { const a = Math.random() * 6.283, v = 1 + Math.random() * 3; sparks.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 20 + Math.random() * 10, col }); } }
function collideSeg(b, x1, y1, x2, y2, rest = 0.45, kick = 0, rad = R) {
  const dx = x2 - x1, dy = y2 - y1, len2 = dx * dx + dy * dy || 1;
  const t = clamp(((b.x - x1) * dx + (b.y - y1) * dy) / len2, 0, 1);
  const px = x1 + dx * t, py = y1 + dy * t;
  let nx = b.x - px, ny = b.y - py; const d = Math.hypot(nx, ny);
  if (d >= rad || d === 0) return false;
  nx /= d; ny /= d;
  b.x = px + nx * rad; b.y = py + ny * rad;
  const vn = b.vx * nx + b.vy * ny;
  if (vn < 0) { b.vx -= (1 + rest) * vn * nx; b.vy -= (1 + rest) * vn * ny; if (kick) { b.vx += nx * kick; b.vy += ny * kick; } return true; }
  return false;
}
function collideCircle(b, c, rad, rest = 0.5, kick = 0) {
  let nx = b.x - c.x, ny = b.y - c.y; const d = Math.hypot(nx, ny), min = rad + R;
  if (d >= min || d === 0) return false;
  nx /= d; ny /= d; b.x = c.x + nx * min; b.y = c.y + ny * min;
  const vn = b.vx * nx + b.vy * ny;
  if (vn < 0) { b.vx -= (1 + rest) * vn * nx; b.vy -= (1 + rest) * vn * ny; }
  if (kick) { const out = b.vx * nx + b.vy * ny; if (out < kick) { b.vx += nx * (kick - out); b.vy += ny * (kick - out); } }
  return true;
}
function flipTip(f) { return [f.px + Math.cos(f.ang) * FLIP_LEN, f.py + Math.sin(f.ang) * FLIP_LEN]; }
function collideFlipper(b, f, dAng) {
  const [tx, ty] = flipTip(f), dx = tx - f.px, dy = ty - f.py, len2 = dx * dx + dy * dy;
  const t = clamp(((b.x - f.px) * dx + (b.y - f.py) * dy) / len2, 0, 1);
  const px = f.px + dx * t, py = f.py + dy * t, thick = 8 - t * 3, rad = R + thick;
  let nx = b.x - px, ny = b.y - py; const d = Math.hypot(nx, ny);
  if (d >= rad || d === 0) return;
  nx /= d; ny /= d; b.x = px + nx * rad; b.y = py + ny * rad;
  // velocity of the flipper surface at the contact point (per frame)
  const w = dAng * SUB, rx = px - f.px, ry = py - f.py;
  const cvx = -w * ry, cvy = w * rx;
  const rvx = b.vx - cvx, rvy = b.vy - cvy, vn = rvx * nx + rvy * ny;
  if (vn < 0) { const e = 0.35; b.vx = rvx - (1 + e) * vn * nx + cvx; b.vy = rvy - (1 + e) * vn * ny + cvy; }
}

// ───────── Simulation ─────────
function stepBall(b, fd) {
  if (b.inLane) { b.x = LANE_X; b.y = 668 - R - 1; b.vx = 0; b.vy = 0; return; }
  b.vy += GRAV / SUB;
  b.x += b.vx / SUB; b.y += b.vy / SUB;
  for (const w of WALLS) collideSeg(b, w[0], w[1], w[2], w[3], 0.4);
  // one-way gate at the top of the launch lane: balls pass going up, but falling balls roll back into play
  if (b.vy > 0 && b.y < 190) collideSeg(b, 388, 150, 360, 178, 0.3);
  for (const w of SLING_BACK) collideSeg(b, w[0], w[1], w[2], w[3], 0.4);
  for (const s of SLINGS) if (collideSeg(b, s.a[0], s.a[1], s.b[0], s.b[1], 0.5, 6)) { addScore(25); sfx.sling(); spark(b.x, b.y, '#22d3ee', 6); st.shake = 2; }
  for (const bp of BUMPERS) if (collideCircle(b, bp, bp.r, 0.6, 9)) { bp.flash = 10; addScore(bp.pts); sfx.bumper(); spark(b.x, b.y, '#f472b6', 10); st.shake = 3; }
  for (const p of POSTS) collideCircle(b, p, p.r, 0.5);
  for (const t of TARGETS) {
    if (t.down) continue;
    if (collideSeg(b, t.x, t.y1, t.x, t.y2, 0.5, 2, R + 3)) {
      t.down = true; t.flash = 20; addScore(500); sfx.target(); spark(b.x, b.y, '#fde047', 10);
      if (TARGETS.every((x) => x.down)) {
        st.targetsCleared++; addScore(2500); st.mult = Math.min(5, st.mult + 1); sfx.bonus(); msg(`TARGETS CLEARED! x${st.mult} MULTIPLIER`);
        scheduleTimer(() => { for (const x of TARGETS) x.down = false; }, 1200);
      }
    }
  }
  for (let i = 0; i < flippers.length; i++) collideFlipper(b, flippers[i], fd[i]);
  // speed limit
  const sp = Math.hypot(b.vx, b.vy); if (sp > MAXV) { b.vx *= MAXV / sp; b.vy *= MAXV / sp; }
  // hard safety: never leave the cabinet sideways / through the top
  if (b.x < 20 + R - 1) { b.x = 20 + R; b.vx = Math.abs(b.vx) * 0.5; }
  if (b.x > 388 - R + 1) { b.x = 388 - R; b.vx = -Math.abs(b.vx) * 0.5; }
  if (b.y < 22 + R - 1) { b.y = 22 + R; b.vy = Math.abs(b.vy) * 0.5; }
}
function sensors(b) {
  // top rollover lanes
  if (b.y < 70 && b.y > 40) for (const l of LANES) if (!l.lit && Math.abs(b.x - l.x) < 12 && b.vy < 0) {
    l.lit = true; addScore(300); sfx.lane();
    if (LANES.every((x) => x.lit)) { addScore(1500); st.mult = Math.min(5, st.mult + 1); sfx.bonus(); msg(`LANES COMPLETE! x${st.mult} MULTIPLIER`); scheduleTimer(() => LANES.forEach((x) => { x.lit = false; }), 900); }
  }
  // saucer capture
  if (!st.captured && !(b.saucerCD > 0) && Math.hypot(b.x - SAUCER.x, b.y - SAUCER.y) < SAUCER.r && Math.hypot(b.vx, b.vy) < 9) {
    st.captured = { ball: b, t: 70 }; b.vx = 0; b.vy = 0; b.x = SAUCER.x; b.y = SAUCER.y;
    st.saucerHits++; addScore(1000); sfx.saucer();
    if (st.saucerHits % 3 === 0 && st.balls.length < 3) { msg('★ MULTIBALL! ★', 140); const nb = newBall(false, 200, 60); nb.vx = -2; nb.vy = 2; st.balls.push(nb); }
    else if (st.saucerHits % 3 === 0) msg('SAUCER JACKPOT! +1000');
    else msg(`SAUCER ${st.saucerHits % 3}/3 → MULTIBALL`);
  }
}
function tick() {
  st.frame++;
  if (st.msgT > 0) st.msgT--;
  if (st.saveT > 0) st.saveT--;
  if (st.nudgeCD > 0) st.nudgeCD--;
  if (st.tilt > 0) st.tilt -= 0.02;
  for (const bp of BUMPERS) if (bp.flash > 0) bp.flash--;
  for (const t of TARGETS) if (t.flash > 0) t.flash--;
  // plunger
  const laneBall = st.balls.find((b) => b.inLane);
  if (laneBall) {
    if (st.charging) st.plunger = Math.min(100, st.plunger + 2.6);
    else if (st.plunger > 0) { laneBall.inLane = false; laneBall.vy = -(13 + st.plunger * 0.07); laneBall.vx = 0; st.plunger = 0; sfx.launch(); if (st.saveT <= 0 && st.balls.length === 1) st.saveT = 600; }
  } else st.plunger = 0;
  // flippers + balls in substeps
  for (let s = 0; s < SUB; s++) {
    const fd = flippers.map((f) => {
      f.prev = f.ang; const target = f.held ? f.up : f.rest, speed = (f.held ? 0.42 : 0.24) / SUB;
      f.ang += clamp(target - f.ang, -speed, speed);
      return f.ang - f.prev;
    });
    for (const b of st.balls) { if (st.captured?.ball === b) continue; stepBall(b, fd); }
  }
  // saucer release
  if (st.captured) { st.captured.t--; if (st.captured.t <= 0) { const b = st.captured.ball; b.vx = -4 + Math.random(); b.vy = 6; b.y = SAUCER.y + SAUCER.r + R + 2; b.saucerCD = 60; st.captured = null; } }
  for (const b of st.balls) if (b.saucerCD > 0) b.saucerCD--;
  for (const b of st.balls) {
    if (st.captured?.ball !== b && !b.inLane) sensors(b);
    b.trail.push([b.x, b.y]); if (b.trail.length > 6) b.trail.shift();
    if (b.y > H + 20) b.lost = true;
    // ball rolled back down the launch lane → re-arm the plunger
    if (!b.inLane && b.x > 362 && b.y > 630 && Math.abs(b.vy) < 1.5 && !st.balls.some((o) => o !== b && o.inLane)) { b.inLane = true; msg('RELAUNCH!', 60); }
    // anti-trap: if a free ball barely moves for ~2s (and the player isn't cradling it on a raised flipper), pop it loose
    if (!b.inLane && st.captured?.ball !== b) {
      if (st.frame % 30 === 0) {
        const cradling = flippers.some((f) => f.held) && b.y > 560;
        if (b.lastPos && Math.hypot(b.x - b.lastPos[0], b.y - b.lastPos[1]) < 2.5 && !cradling) b.still = (b.still || 0) + 1; else b.still = 0;
        b.lastPos = [b.x, b.y];
        if (b.still >= 4) { b.vy = -5; b.vx = (b.x < 200 ? 1 : -1) * (1.5 + Math.random() * 2); b.still = 0; }
      }
    }
  }
  // drains
  const lost = st.balls.filter((b) => b.lost);
  if (lost.length) {
    st.balls = st.balls.filter((b) => !b.lost);
    if (st.balls.length === 0) {
      if (st.saveT > 0) { st.balls = [newBall()]; st.nudgeCount = 0; st.tilted = false; st.tilt = 0; msg('BALL SAVED!'); sfx.lane(); st.saveT = 0; }
      else {
        sfx.drain(); st.ballsLeft--;
        if (st.ballsLeft <= 0) return gameOver();
        st.ballNum++; st.balls = [newBall()]; resetTable(); msg(`BALL ${st.ballNum} — LAUNCH!`);
      }
    }
  }
  for (const p of sparks) { p.x += p.vx; p.y += p.vy; p.vx *= 0.94; p.vy *= 0.94; p.life--; }
  for (let i = sparks.length - 1; i >= 0; i--) if (sparks[i].life <= 0) sparks.splice(i, 1);
  if (st.score > best) { best = st.score; }
}
function gameOver() {
  st.running = false;
  clearPendingTimers();
  const coins = Math.min(60, Math.floor(st.score / 2500));
  if (coins > 0) {
    addCoins(session.username, coins);
    updateChallengeProgress(session.username, 'coins', coins);
  }
  awardXp(session.username, Math.min(80, 10 + Math.floor(st.score / 5000)));
  checkAutoBadges(session.username, { score: st.score, world: 'pinball' });
  localStorage.setItem(bestKey, String(best));
  Promise.resolve(submitLeaderboardScore('pinball', st.score, null, session)).catch(() => {});
  $('pb-final').innerHTML = `Score: <b>${st.score.toLocaleString()}</b><br>Best: ${best.toLocaleString()}<br>+${coins} DashBitz`;
  $('ov-over').hidden = false;
}
function nudge() {
  if (!st.running || st.tilted || st.nudgeCD > 0) return;
  st.nudgeCD = 30; st.nudgeCount++; st.tilt += 0.45; st.shake = 6;
  if (st.nudgeCount >= 3) {
    st.tilted = true;
    releaseAll();
    sfx.drain();
    msg('TILT! FLIPPERS LOCKED', 140);
    return;
  }
  for (const b of st.balls) if (!b.inLane) { b.vx += (Math.random() - 0.5) * 3; b.vy -= 1.5; }
  if (st.nudgeCount === 2) { msg('TILT WARNING! (2/3)'); }
}

// ───────── Rendering ─────────
let cachedBgGrad = null;
function glowLine(x1, y1, x2, y2, col, w = 3, glowCol = null) {
  if (glowCol) {
    ctx.strokeStyle = glowCol;
    ctx.lineWidth = w + 5;
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
  }
  ctx.strokeStyle = col; ctx.lineWidth = w;
  ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
}
function render() {
  ctx.save();
  if (st.shake > 0.2) { ctx.translate((Math.random() - 0.5) * st.shake, (Math.random() - 0.5) * st.shake); st.shake *= 0.85; }
  // background
  if (!cachedBgGrad) {
    cachedBgGrad = ctx.createLinearGradient(0, 0, 0, H);
    cachedBgGrad.addColorStop(0, '#0b0626');
    cachedBgGrad.addColorStop(1, '#1a0b2e');
  }
  ctx.fillStyle = cachedBgGrad; ctx.fillRect(-10, -10, W + 20, H + 20);
  // playfield art: grid + center star
  ctx.strokeStyle = 'rgba(139,92,246,0.08)'; ctx.lineWidth = 1;
  for (let y = 40; y < H; y += 28) { ctx.beginPath(); ctx.moveTo(20, y); ctx.lineTo(360, y); ctx.stroke(); }
  ctx.fillStyle = 'rgba(217,70,239,0.12)'; ctx.beginPath();
  for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? 22 : 50; ctx.lineTo(195 + Math.cos(a) * r, 380 + Math.sin(a) * r); }
  ctx.fill();
  ctx.font = 'bold 13px system-ui'; ctx.textAlign = 'center'; ctx.fillStyle = 'rgba(240,171,252,0.35)'; ctx.fillText('NEON', 195, 376); ctx.fillText('PINBALL', 195, 392);
  // multiplier lights
  for (let i = 1; i <= 5; i++) { ctx.fillStyle = st.mult >= i ? '#fde047' : 'rgba(253,224,71,0.15)'; ctx.beginPath(); ctx.arc(135 + i * 20, 450, 6, 0, 6.283); ctx.fill(); ctx.fillStyle = '#1a0b2e'; ctx.font = 'bold 8px system-ui'; ctx.fillText(`${i}x`, 135 + i * 20, 453); }
  // saucer lights
  for (let i = 0; i < 3; i++) { ctx.fillStyle = (st.saucerHits % 3) > i ? '#34d399' : 'rgba(52,211,153,0.15)'; ctx.fillRect(284 + i * 12, 322, 8, 4); }

  ctx.lineCap = 'round';
  // walls
  for (const w of WALLS) glowLine(w[0], w[1], w[2], w[3], '#a78bfa', 3, 'rgba(139,92,246,0.28)');
  for (const w of SLING_BACK) glowLine(w[0], w[1], w[2], w[3], '#a78bfa', 3, 'rgba(139,92,246,0.28)');
  // lane gate
  glowLine(388, 150, 360, 178, 'rgba(167,139,250,0.45)', 2);
  // slingshots
  for (const s of SLINGS) glowLine(s.a[0], s.a[1], s.b[0], s.b[1], '#67e8f9', 5, 'rgba(34,211,238,0.28)');
  // lanes
  for (const l of LANES) { ctx.fillStyle = l.lit ? '#fbbf24' : 'rgba(251,191,36,0.2)'; ctx.beginPath(); ctx.arc(l.x, 96, 6, 0, 6.283); ctx.fill(); }
  // posts
  for (const p of POSTS) { ctx.fillStyle = 'rgba(232,121,249,0.28)'; ctx.beginPath(); ctx.arc(p.x, p.y, p.r + 3, 0, 6.283); ctx.fill(); ctx.fillStyle = '#f5d0fe'; ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 6.283); ctx.fill(); }
  // bumpers
  for (const bp of BUMPERS) {
    ctx.fillStyle = bp.flash ? 'rgba(244,114,182,0.45)' : 'rgba(244,114,182,0.22)';
    ctx.beginPath(); ctx.arc(bp.x, bp.y, bp.r + (bp.flash ? 8 : 4), 0, 6.283); ctx.fill();
    ctx.fillStyle = bp.flash ? '#fdf2f8' : '#be185d'; ctx.beginPath(); ctx.arc(bp.x, bp.y, bp.r, 0, 6.283); ctx.fill();
    ctx.strokeStyle = '#f9a8d4'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(bp.x, bp.y, bp.r - 4, 0, 6.283); ctx.stroke();
    ctx.fillStyle = bp.flash ? '#be185d' : '#fce7f3'; ctx.font = 'bold 10px system-ui'; ctx.fillText(bp.pts, bp.x, bp.y + 4);
  }
  // targets
  for (const t of TARGETS) { if (!t.down) glowLine(t.x, t.y1 + 2, t.x, t.y2 - 2, t.flash ? '#fff' : '#facc15', 6, 'rgba(253,224,71,0.3)'); else glowLine(t.x - 3, t.y1 + 2, t.x - 3, t.y2 - 2, 'rgba(250,204,21,0.2)', 2); }
  // saucer
  ctx.fillStyle = 'rgba(52,211,153,0.22)'; ctx.beginPath(); ctx.arc(SAUCER.x, SAUCER.y, SAUCER.r + 7, 0, 6.283); ctx.fill();
  ctx.fillStyle = '#022c22'; ctx.beginPath(); ctx.arc(SAUCER.x, SAUCER.y, SAUCER.r + 3, 0, 6.283); ctx.fill();
  ctx.strokeStyle = '#34d399'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(SAUCER.x, SAUCER.y, SAUCER.r + 3, 0, 6.283); ctx.stroke();
  // flippers
  for (const f of flippers) { const [tx, ty] = flipTip(f); glowLine(f.px, f.py, tx, ty, '#e0f2fe', 14, 'rgba(34,211,238,0.25)'); glowLine(f.px, f.py, tx, ty, '#0ea5e9', 8); ctx.fillStyle = '#082f49'; ctx.beginPath(); ctx.arc(f.px, f.py, 3, 0, 6.283); ctx.fill(); }
  // plunger
  const py = 669 + st.plunger * 0.2;
  ctx.fillStyle = '#64748b'; ctx.fillRect(LANE_X - 6, py, 12, 30); ctx.fillStyle = `hsl(${120 - st.plunger * 1.2},90%,55%)`; ctx.fillRect(366, 690 - st.plunger * 0.5, 4, st.plunger * 0.5);
  // balls
  for (const b of st.balls) {
    b.trail.forEach(([x, y], i) => { ctx.fillStyle = `rgba(165,243,252,${(i + 1) / 30})`; ctx.beginPath(); ctx.arc(x, y, R * (0.5 + i / 12), 0, 6.283); ctx.fill(); });
    ctx.fillStyle = 'rgba(224,242,254,0.28)'; ctx.beginPath(); ctx.arc(b.x, b.y, R + 3, 0, 6.283); ctx.fill();
    ctx.fillStyle = '#cbd5e1'; ctx.beginPath(); ctx.arc(b.x, b.y, R, 0, 6.283); ctx.fill();
    ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(b.x - 2.5, b.y - 2.5, R * 0.42, 0, 6.283); ctx.fill();
  }
  // sparks
  for (const p of sparks) { ctx.globalAlpha = Math.max(0, p.life / 30); ctx.fillStyle = p.col; ctx.fillRect(p.x - 1.5, p.y - 1.5, 3, 3); }
  ctx.globalAlpha = 1;
  ctx.restore();
  // HUD (top strip inside arch)
  ctx.textAlign = 'center'; ctx.fillStyle = '#f0abfc'; ctx.font = 'bold 22px system-ui';
  ctx.fillText(st.score.toLocaleString(), 200, 128);
  ctx.font = 'bold 11px system-ui'; ctx.fillStyle = '#c4b5fd';
  ctx.fillText(`BALL ${Math.min(st.ballNum, 3)}/3   •   x${st.mult}   •   BEST ${best.toLocaleString()}`, 200, 143);
  if (st.tilted) { ctx.font = 'bold 14px system-ui'; ctx.fillStyle = '#f43f5e'; ctx.fillText('TILTED — FLIPPERS LOCKED', 195, 575); }
  if (st.saveT > 0 && st.frame % 30 < 20) { ctx.fillStyle = '#34d399'; ctx.fillText('BALL SAVE', 195, 600); }
  if (st.msgT > 0) { ctx.font = 'bold 18px system-ui'; ctx.fillStyle = '#fde047'; ctx.fillText(st.msg, 195, 520); }
  if (st.balls.some((b) => b.inLane) && st.running && st.frame % 60 < 40) { ctx.font = 'bold 10px system-ui'; ctx.fillStyle = '#a5f3fc'; ctx.fillText('HOLD SPACE', LANE_X - 10, 640); }
}

// ───────── Loop ─────────
let acc = 0, last = performance.now();
function loop(now) {
  requestAnimationFrame(loop);
  acc += Math.min(100, now - last); last = now;
  while (acc >= 1000 / 60) { acc -= 1000 / 60; if (st.running && !st.paused) { try { tick(); } catch (err) { console.error('[Pinball]', err); } } }
  try { render(); } catch (err) { console.error('[Pinball] render', err); }
}

// ───────── Input ─────────
const LEFT = new Set(['KeyZ', 'ArrowLeft', 'KeyA', 'ShiftLeft']);
const RIGHT = new Set(['Slash', 'ArrowRight', 'KeyD', 'ShiftRight', 'KeyM_unused']);
const PLUNGE = new Set(['Space', 'ArrowDown', 'KeyS', 'Enter']);
function setFlip(i, v) { if (v && st.tilted) return; if (flippers[i].held !== v && v && st.running) sfx.flip(); flippers[i].held = v; }
addEventListener('keydown', (e) => {
  if (['Space', 'ArrowLeft', 'ArrowRight', 'ArrowDown', 'ArrowUp', 'Slash'].includes(e.code)) e.preventDefault();
  if (e.repeat) return;
  if (e.code === 'KeyP' || e.code === 'Escape') return setPause(!st.paused);
  if (e.code === 'KeyM') return syncMute(toggleMute());
  if (!st.running) { if (PLUNGE.has(e.code) && !$('ov-start').hidden) startGame(); return; }
  if (LEFT.has(e.code)) setFlip(0, true);
  if (RIGHT.has(e.code)) setFlip(1, true);
  if (PLUNGE.has(e.code)) st.charging = true;
  if (e.code === 'KeyN' || e.code === 'ArrowUp') nudge();
});
addEventListener('keyup', (e) => {
  if (LEFT.has(e.code)) setFlip(0, false);
  if (RIGHT.has(e.code)) setFlip(1, false);
  if (PLUNGE.has(e.code)) st.charging = false;
});
function releaseAll() { setFlip(0, false); setFlip(1, false); st.charging = false; }
addEventListener('blur', () => { releaseAll(); setPause(true); });
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    releaseAll();
    setPause(true);
  }
});
// touch / mouse: left half = left flipper, right half = right flipper (or plunger while a ball waits in the lane)
const activePointers = new Map();
canvas.addEventListener('pointerdown', (e) => {
  e.preventDefault(); ac()?.resume?.();
  if (!st.running) return;
  const r = canvas.getBoundingClientRect(), left = (e.clientX - r.left) < r.width / 2;
  const role = left ? 'L' : (st.balls.some((b) => b.inLane) ? 'P' : 'R');
  activePointers.set(e.pointerId, role); canvas.setPointerCapture?.(e.pointerId);
  if (role === 'L') setFlip(0, true); else if (role === 'R') setFlip(1, true); else st.charging = true;
});
function endPointer(e) {
  const role = activePointers.get(e.pointerId); if (!role) return; activePointers.delete(e.pointerId);
  if (role === 'L') setFlip(0, [...activePointers.values()].includes('L'));
  else if (role === 'R') setFlip(1, [...activePointers.values()].includes('R'));
  else st.charging = [...activePointers.values()].includes('P');
}
canvas.addEventListener('pointerup', endPointer); canvas.addEventListener('pointercancel', endPointer);

// ───────── UI ─────────
function setPause(v) { if (!st.running) return; st.paused = v; $('ov-pause').hidden = !v; if (v) releaseAll(); }
function syncMute(m) { $('btn-mute').textContent = m ? '🔇' : '🔊'; }
syncMute(isMuted());
$('btn-mute').onclick = () => syncMute(toggleMute());
$('btn-pause').onclick = () => setPause(!st.paused);
$('btn-resume').onclick = () => setPause(false);
$('btn-restart').onclick = () => startGame();
$('btn-start').onclick = () => startGame();
$('btn-again').onclick = () => startGame();
$('btn-home').onclick = () => { location.href = 'home.html'; };
$('btn-leave').onclick = () => { location.href = 'home.html'; };
$('pb-best').textContent = best ? `Your best: ${best.toLocaleString()}` : '';
st.balls = [newBall()];
requestAnimationFrame(loop);

// exposed for automated testing only
window.__pinball = { st, tick, flippers, render, startGame, setFlip, W, H };
