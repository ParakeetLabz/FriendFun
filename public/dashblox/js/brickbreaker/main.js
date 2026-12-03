// DashBlox Brick Breaker — Neon Breakout with Multiball, Wide Paddle, Fireball & DashBitz.
import { requireSession, addCoins, awardXp, checkAutoBadges, updateChallengeProgress, recordWorldPlayed, completeStarterStep } from '../auth.js';
import { sfx, haptic, hapticPattern, getEffectiveGain } from '../core/audio.js';
import { flashEdgeVignette } from '../core/vfx2d.js';
import { getJuiceMultiplier } from '../settings.js';
import { submitCloudScore, submitLeaderboardScore } from '../supabase.js';
import { createMultiplayer } from '../multiplayer.js';

const session = requireSession();
if (!session) {
  location.replace('index.html');
  throw new Error('Session required');
}
recordWorldPlayed(session.username, 'brickbreaker', 'Brick Breaker', 'brickbreaker.html');

const canvas = document.getElementById('brick-canvas');
const ctx = canvas.getContext('2d');
const W = 600;
const H = 700;
canvas.width = W;
canvas.height = H;

const bestKey = `bv_brick_best_${session.username}`;
let highScore = (() => {
  try { return Number(localStorage.getItem(bestKey)) || 0; } catch { return 0; }
})();
let lastScoreSync = 0;
const mp = createMultiplayer({
  roomId: 'brickbreaker-arcade',
  scene: null,
  session,
});

let ac = null;
function beep(f1, f2, dur, type = 'square', vol = 0.05) {
  if (sfx.muted) return;
  const gain = getEffectiveGain(vol);
  if (gain <= 0) return;
  try {
    if (!ac) ac = new (window.AudioContext || window.webkitAudioContext)();
    if (ac.state === 'suspended') ac.resume();
    const t = ac.currentTime;
    const o = ac.createOscillator();
    const g = ac.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f1, t);
    o.frequency.exponentialRampToValueAtTime(Math.max(40, f2), t + dur);
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(ac.destination);
    o.start(t);
    o.stop(t + dur + 0.02);
  } catch { /* ignore */ }
}

const ROW_COLS = ['#f43f5e', '#fb923c', '#facc15', '#4ade80', '#38bdf8', '#a855f7'];
const SCALE_NOTES = [261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 587.33, 659.25, 783.99, 880.0];
const state = {
  running: false,
  paused: false,
  score: 0,
  level: 1,
  lives: 3,
  dashBitz: 0,
  wideT: 0,
  fireT: 0,
  shake: 0,
  combo: 0,
  maxCombo: 0,
  bgPulse: 0,
  lastHudKey: '',
};

const paddle = { x: W / 2, prevX: W / 2, vx: 0, y: H - 44, baseW: 108, w: 108, h: 14, speed: 540, hitPop: 0 };
let balls = [];
let bricks = [];
let drops = [];
let particles = [];
let rings = [];
let floaters = [];
const stars = Array.from({ length: 38 }, () => ({
  x: Math.random() * W,
  y: Math.random() * H,
  r: 0.8 + Math.random() * 1.4,
  spd: 10 + Math.random() * 24,
}));
const keys = new Set();

function buildLevel(lvl) {
  bricks = [];
  const rows = Math.min(7, 4 + Math.floor(lvl / 2));
  const cols = 9;
  const bw = 56;
  const bh = 20;
  const gap = 6;
  const offX = (W - (cols * bw + (cols - 1) * gap)) / 2;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const armored = lvl >= 2 && r === 0 && (c % 2 === 0);
      bricks.push({
        x: offX + c * (bw + gap),
        y: 64 + r * (bh + gap),
        w: bw,
        h: bh,
        hp: armored ? 2 : 1,
        col: ROW_COLS[r % ROW_COLS.length],
        pts: (rows - r) * 15,
      });
    }
  }
}

function resetBall() {
  const spd = Math.min(560, 355 + state.level * 24);
  const ang = -Math.PI / 2 + (Math.random() - 0.5) * 0.45;
  balls = [{ x: paddle.x, y: paddle.y - 13, vx: Math.cos(ang) * spd, vy: Math.sin(ang) * spd, r: 7.5, stuck: true, trail: [] }];
}

function startGame() {
  state.running = true;
  state.paused = false;
  state.score = 0;
  state.level = 1;
  state.lives = 3;
  state.dashBitz = 0;
  state.wideT = 0;
  state.fireT = 0;
  state.combo = 0;
  state.bgPulse = 0;
  paddle.x = W / 2;
  paddle.prevX = W / 2;
  paddle.vx = 0;
  drops = [];
  particles = [];
  rings = [];
  floaters = [];
  buildLevel(1);
  resetBall();
  document.getElementById('start-overlay').hidden = true;
  document.getElementById('gameover-overlay').hidden = true;
  document.getElementById('pause-overlay').hidden = true;
  keys.clear();
  sfx.unlock();
  sfx.click();
}

function awardScore(pts) {
  const prev = Math.floor(state.score / 400);
  state.score += pts;
  const next = Math.floor(state.score / 400);
  if (next > prev) {
    state.dashBitz += 5;
    addCoins(session.username, 5);
    updateChallengeProgress(session.username, 'coins', 5);
  }
  if (state.score > highScore) {
    highScore = state.score;
    try { localStorage.setItem(bestKey, String(highScore)); } catch { /* storage blocked */ }
    if (Date.now() - lastScoreSync > 4000) {
      lastScoreSync = Date.now();
      submitCloudScore('brickbreaker', session.username, highScore);
    }
  }
}

function spawnBurst(x, y, col, count = 12) {
  for (let i = 0; i < count; i++) {
    if (particles.length >= 130) particles.shift();
    const a = Math.random() * Math.PI * 2;
    const sp = 60 + Math.random() * 170;
    particles.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 0.42, maxLife: 0.42, size: 3 + Math.random() * 3, col });
  }
  if (rings.length >= 30) rings.shift();
  rings.push({ x, y, r: 6, maxR: 38, life: 0.28, maxLife: 0.28, col });
}

function spawnFloater(x, y, text, col = '#fde047') {
  if (floaters.length >= 24) floaters.shift();
  floaters.push({ x, y, text, col, life: 0.75, maxLife: 0.75 });
}

function maybeDrop(x, y) {
  if (Math.random() > 0.22) return;
  const kinds = [
    { id: 'wide', label: 'WIDE', col: '#38bdf8' },
    { id: 'multi', label: 'MULTI', col: '#a855f7' },
    { id: 'fire', label: 'FIRE', col: '#f97316' },
    { id: 'life', label: '+1 UP', col: '#4ade80' },
  ];
  const pick = kinds[Math.floor(Math.random() * kinds.length)];
  drops.push({ x, y, vy: 145, ...pick });
}

const pauseOverlay = document.getElementById('pause-overlay');
function togglePause(forceState) {
  if (!state.running) return;
  const next = typeof forceState === 'boolean' ? forceState : !state.paused;
  state.paused = next;
  pauseOverlay.hidden = !next;
  if (next) keys.clear();
}

window.addEventListener('keydown', (e) => {
  if (['ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
  keys.add(e.code);
  if ((e.code === 'Escape' || e.code === 'KeyP') && !e.repeat) {
    togglePause();
  }
  if (e.code === 'Space') {
    if (!state.running) startGame();
    else if (!state.paused) balls.forEach((b) => { b.stuck = false; });
  }
  if (e.code === 'KeyM') {
    const m = sfx.toggleMute();
    btnMute.textContent = m ? '🔇' : '🔊';
  }
});
window.addEventListener('keyup', (e) => keys.delete(e.code));
window.addEventListener('blur', () => {
  keys.clear();
  if (state.running && !state.paused) togglePause(true);
});

function movePaddleFromClientX(clientX) {
  const rect = canvas.getBoundingClientRect();
  const mx = ((clientX - rect.left) / rect.width) * W;
  paddle.x = Math.max(paddle.w / 2, Math.min(W - paddle.w / 2, mx));
}

canvas.addEventListener('mousemove', (e) => {
  if (!state.running) return;
  movePaddleFromClientX(e.clientX);
});

canvas.addEventListener('pointerdown', (e) => {
  if (!state.running) return;
  movePaddleFromClientX(e.clientX);
  balls.forEach((b) => { b.stuck = false; });
});

canvas.addEventListener('pointermove', (e) => {
  if (!state.running || e.pointerType === 'mouse') return;
  movePaddleFromClientX(e.clientX);
});
canvas.addEventListener('mousedown', () => {
  if (state.running) balls.forEach((b) => { b.stuck = false; });
});

const elScore = document.getElementById('hud-score');
const elBest = document.getElementById('hud-best');
const elLevel = document.getElementById('hud-level');
const elLives = document.getElementById('hud-lives');
const elCoins = document.getElementById('hud-coins');
const btnMute = document.getElementById('btn-mute');
btnMute.textContent = sfx.muted ? '🔇' : '🔊';
btnMute.onclick = () => {
  const m = sfx.toggleMute();
  btnMute.textContent = m ? '🔇' : '🔊';
};
document.getElementById('btn-start').onclick = startGame;
document.getElementById('btn-retry').onclick = startGame;
document.getElementById('btn-pause').onclick = () => togglePause();
document.getElementById('btn-resume').onclick = () => togglePause(false);
document.getElementById('btn-pause-retry').onclick = startGame;
document.getElementById('btn-pause-home').onclick = () => { location.href = 'home.html'; };
window.addEventListener('dashblox:match-start', () => startGame());
window.addEventListener('dashblox:coop-boost', () => {
  state.wideT = Math.max(state.wideT, 12);
  state.fireT = Math.max(state.fireT, 8);
});
document.getElementById('btn-leave').onclick = () => { location.href = 'home.html'; };
document.getElementById('btn-go-home').onclick = () => { location.href = 'home.html'; };

let last = performance.now();
function loop(now) {
  requestAnimationFrame(loop);
  const dt = Math.min(0.04, (now - last) / 1000);
  last = now;

  if (state.running && !state.paused) {
    state.wideT = Math.max(0, state.wideT - dt);
    state.fireT = Math.max(0, state.fireT - dt);
    state.shake = Math.max(0, state.shake - dt * 28);
    state.bgPulse = Math.max(0, state.bgPulse - dt * 2.5);
    paddle.hitPop = Math.max(0, paddle.hitPop - dt * 6);
    const targetW = state.wideT > 0 ? 162 : paddle.baseW;
    paddle.w += (targetW - paddle.w) * Math.min(1, dt * 14);

    let move = 0;
    if (keys.has('ArrowLeft') || keys.has('KeyA')) move -= 1;
    if (keys.has('ArrowRight') || keys.has('KeyD')) move += 1;
    if (move !== 0) {
      paddle.x = Math.max(paddle.w / 2, Math.min(W - paddle.w / 2, paddle.x + move * paddle.speed * dt));
    }
    paddle.vx = (paddle.x - paddle.prevX) / Math.max(0.001, dt);
    paddle.prevX = paddle.x;

    // Update Balls (2x sub-stepping for crisp, tunnel-free collisions)
    for (let bi = balls.length - 1; bi >= 0; bi--) {
      const b = balls[bi];
      if (!b.trail) b.trail = [];
      if (b.stuck) {
        b.x = paddle.x;
        b.y = paddle.y - 13;
        b.trail.length = 0;
        continue;
      }
      b.trail.push({ x: b.x, y: b.y });
      if (b.trail.length > 10) b.trail.shift();

      const steps = 2;
      const sdt = dt / steps;
      for (let s = 0; s < steps; s++) {
        b.x += b.vx * sdt;
        b.y += b.vy * sdt;

        if (b.x - b.r < 0) { b.x = b.r; b.vx = Math.abs(b.vx); beep(320, 380, 0.04); }
        if (b.x + b.r > W) { b.x = W - b.r; b.vx = -Math.abs(b.vx); beep(320, 380, 0.04); }
        if (b.y - b.r < 0) { b.y = b.r; b.vy = Math.abs(b.vy); beep(320, 380, 0.04); }

        // Paddle Bounce with spin & squash-pop
        if (b.vy > 0 && b.y + b.r >= paddle.y && b.y - b.r <= paddle.y + paddle.h && Math.abs(b.x - paddle.x) <= paddle.w / 2 + b.r) {
          const hit = Math.max(-1, Math.min(1, (b.x - paddle.x) / (paddle.w / 2)));
          const spd = Math.min(640, Math.hypot(b.vx, b.vy) * 1.008);
          const spin = Math.max(-0.22, Math.min(0.22, paddle.vx * 0.00035));
          const ang = -Math.PI / 2 + hit * 1.08 + spin;
          b.vx = Math.cos(ang) * spd;
          b.vy = -Math.abs(Math.sin(ang) * spd);
          b.y = paddle.y - b.r - 1;
          state.combo = 0;
          paddle.hitPop = 1;
          beep(460, 660, 0.06, 'triangle');
          spawnBurst(b.x, paddle.y, '#38bdf8', 5);
        }

        // Brick Collisions
        for (let i = bricks.length - 1; i >= 0; i--) {
          const br = bricks[i];
          if (b.x + b.r > br.x && b.x - b.r < br.x + br.w && b.y + b.r > br.y && b.y - b.r < br.y + br.h) {
            if (state.fireT <= 0) {
              const ox = Math.min(b.x + b.r - br.x, br.x + br.w - (b.x - b.r));
              const oy = Math.min(b.y + b.r - br.y, br.y + br.h - (b.y - b.r));
              if (ox < oy) b.vx = -b.vx;
              else b.vy = -b.vy;
            }
            br.hp -= state.fireT > 0 ? 2 : 1;
            br.hitFlash = 1;
            if (br.hp <= 0) {
              state.combo += 1;
              state.maxCombo = Math.max(state.maxCombo, state.combo);
              const mult = state.combo >= 8 ? 3 : state.combo >= 4 ? 2 : 1;
              const gained = br.pts * mult;
              awardScore(gained);
              state.bgPulse = Math.min(1, state.bgPulse + 0.25);
              spawnBurst(br.x + br.w / 2, br.y + br.h / 2, br.col, 14);
              spawnFloater(br.x + br.w / 2, br.y + br.h / 2, mult > 1 ? `+${gained} x${mult}!` : `+${gained}`, mult > 1 ? '#fde047' : br.col);
              maybeDrop(br.x + br.w / 2, br.y + br.h / 2);
              bricks.splice(i, 1);
              state.shake = Math.min(7, state.shake + 2.6 * getJuiceMultiplier());
              sfx.coin(Math.min(8, state.combo));
              if (state.combo >= 4) {
                hapticPattern('combo');
                if (state.combo % 4 === 0) flashEdgeVignette('combo', 0.42);
              }
            } else {
              beep(280, 200, 0.05, 'square');
              spawnBurst(br.x + br.w / 2, br.y + br.h / 2, '#ffffff', 4);
            }
            if (state.fireT <= 0) break;
          }
        }
      }

      if (b.y - b.r > H + 12) balls.splice(bi, 1);
    }

    if (balls.length === 0) {
      state.lives -= 1;
      sfx.oof();
      hapticPattern('crash');
      flashEdgeVignette('danger', 0.85);
      if (state.lives <= 0) {
        state.running = false;
        submitLeaderboardScore('brickbreaker', state.score, null, session);
        completeStarterStep(session.username, 'play_game');
        const runXp = Math.max(10, Math.min(80, Math.floor(state.score / 50)));
        const xpRes = awardXp(session.username, runXp);
        if (xpRes?.leveledUp) sfx.levelUp();
        checkAutoBadges(session.username, { score: state.score, coins: state.dashBitz });
        if (state.score >= 1200) {
          mp.announceActivity?.(`${session.displayName} smashed ${state.score.toLocaleString()} pts (Lv.${state.level}) in Brick Breaker!`, '🧱');
        }
        document.getElementById('go-score').textContent =
          `Score: ${state.score.toLocaleString()} (Best: ${highScore.toLocaleString()}) • Level ${state.level} • +${state.dashBitz} DashBitz`;
        document.getElementById('gameover-overlay').hidden = false;
      } else {
        resetBall();
      }
    }

    if (bricks.length === 0) {
      state.level += 1;
      state.dashBitz += 15;
      addCoins(session.username, 15);
      updateChallengeProgress(session.username, 'coins', 15);
      const xpRes = awardXp(session.username, 35);
      buildLevel(state.level);
      resetBall();
      sfx.win();
      if (xpRes?.leveledUp) sfx.levelUp();
      hapticPattern('win');
      flashEdgeVignette('win', 0.8);
    }

    // Power-Up Drops
    for (let i = drops.length - 1; i >= 0; i--) {
      const d = drops[i];
      d.y += d.vy * dt;
      if (Math.abs(d.x - paddle.x) < paddle.w / 2 + 18 && Math.abs(d.y - paddle.y) < 20) {
        if (d.id === 'wide') state.wideT = 12;
        else if (d.id === 'fire') state.fireT = 8;
        else if (d.id === 'life') state.lives += 1;
        else if (d.id === 'multi' && balls.length > 0) {
          const src = balls[0];
          src.stuck = false;
          if (balls.length < 12) balls.push({ ...src, vx: -src.vx, vy: src.vy, trail: [] });
          if (balls.length < 12) balls.push({ ...src, vx: src.vx * 0.7, vy: -Math.abs(src.vy), trail: [] });
        }
        sfx.reward();
        haptic(12);
        drops.splice(i, 1);
      } else if (d.y > H + 20) {
        drops.splice(i, 1);
      }
    }
  }

  // Render
  ctx.save();
  if (state.shake > 0) ctx.translate((Math.random() - 0.5) * state.shake, (Math.random() - 0.5) * state.shake);
  ctx.fillStyle = '#030712';
  ctx.fillRect(0, 0, W, H);

  // Subtle Cyber Starfield & Combo Grid Pulse
  for (const s of stars) {
    s.y = (s.y + s.spd * dt) % H;
    ctx.fillStyle = `rgba(148, 163, 184, ${0.22 + state.bgPulse * 0.25})`;
    ctx.fillRect(s.x, s.y, s.r, s.r);
  }
  if (state.bgPulse > 0.02) {
    ctx.strokeStyle = `rgba(244, 63, 94, ${state.bgPulse * 0.14})`;
    ctx.lineWidth = 1;
    for (let gx = 0; gx < W; gx += 60) {
      ctx.beginPath(); ctx.moveTo(gx, 0); ctx.lineTo(gx, H); ctx.stroke();
    }
  }

  // Bricks with neon bevels & damage flash
  for (const br of bricks) {
    if (br.hitFlash > 0) br.hitFlash = Math.max(0, br.hitFlash - dt * 8);
    ctx.fillStyle = br.hitFlash > 0.2 ? '#ffffff' : br.col;
    ctx.beginPath();
    ctx.roundRect(br.x, br.y, br.w, br.h, 5);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.22)';
    ctx.fillRect(br.x + 3, br.y + 2, br.w - 6, 4);
    if (br.hp > 1) {
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      ctx.strokeRect(br.x + 1.5, br.y + 1.5, br.w - 3, br.h - 3);
    }
  }

  // Power-up Capsules
  for (const d of drops) {
    ctx.fillStyle = d.col;
    ctx.beginPath();
    ctx.roundRect(d.x - 24, d.y - 10, 48, 20, 10);
    ctx.fill();
    ctx.fillStyle = '#020617';
    ctx.font = 'bold 10px Fredoka, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(d.label, d.x, d.y + 4);
  }

  // Ghost Paddles of Remote Online Players
  for (const r of mp.remotes.values()) {
    const rx = Math.max(48, Math.min(W - 48, r.targetPos.x || W / 2));
    ctx.save();
    ctx.globalAlpha = 0.5;
    ctx.fillStyle = r.color || '#38bdf8';
    ctx.beginPath();
    ctx.roundRect(rx - 52, paddle.y + 4, 104, 10, 5);
    ctx.fill();
    ctx.font = 'bold 11px Fredoka, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(r.displayName || r.username || 'Player', rx, paddle.y + 26);
    ctx.restore();
  }

  // Paddle with neon glow & hit-pop (dual-pass glow, no shadowBlur)
  const popY = paddle.hitPop * 3;
  const paddleGlow = state.wideT > 0 ? 'rgba(56, 189, 248, 0.28)' : 'rgba(251, 113, 133, 0.28)';
  ctx.fillStyle = paddleGlow;
  ctx.beginPath();
  ctx.roundRect(paddle.x - paddle.w / 2 - 4, paddle.y + popY - 3, paddle.w + 8, paddle.h - popY * 0.4 + 6, 10);
  ctx.fill();
  ctx.fillStyle = state.wideT > 0 ? '#38bdf8' : '#f8fafc';
  ctx.beginPath();
  ctx.roundRect(paddle.x - paddle.w / 2, paddle.y + popY, paddle.w, paddle.h - popY * 0.4, 7);
  ctx.fill();

  // Balls + Motion Trails + Launch Aim Guide
  for (const b of balls) {
    if (b.stuck) {
      ctx.save();
      ctx.setLineDash([5, 6]);
      ctx.strokeStyle = 'rgba(250, 204, 21, 0.5)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(b.x, b.y);
      ctx.lineTo(b.x + b.vx * 0.28, b.y + b.vy * 0.28);
      ctx.stroke();
      ctx.restore();
    } else if (b.trail && b.trail.length > 1) {
      for (let ti = 0; ti < b.trail.length; ti++) {
        const tp = b.trail[ti];
        const frac = (ti + 1) / b.trail.length;
        ctx.fillStyle = state.fireT > 0 ? `rgba(249, 115, 22, ${frac * 0.45})` : `rgba(250, 204, 21, ${frac * 0.35})`;
        ctx.beginPath();
        ctx.arc(tp.x, tp.y, b.r * frac * 0.9, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.fillStyle = state.fireT > 0 ? 'rgba(249, 115, 22, 0.34)' : 'rgba(250, 204, 21, 0.28)';
    ctx.beginPath(); ctx.arc(b.x, b.y, b.r + (state.fireT > 0 ? 5 : 3.5), 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = state.fireT > 0 ? '#fb923c' : '#fde047';
    ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2); ctx.fill();
  }

  // Shockwave Rings
  for (let i = rings.length - 1; i >= 0; i--) {
    const rg = rings[i];
    rg.life -= dt;
    const p = 1 - Math.max(0, rg.life / rg.maxLife);
    ctx.strokeStyle = rg.col;
    ctx.globalAlpha = (1 - p) * 0.65;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(rg.x, rg.y, rg.r + (rg.maxR - rg.r) * p, 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = 1;
    if (rg.life <= 0) rings.splice(i, 1);
  }

  // Particles
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.life -= dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    ctx.fillStyle = p.col;
    ctx.globalAlpha = Math.max(0, p.life / (p.maxLife || 0.4));
    ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
    ctx.globalAlpha = 1;
    if (p.life <= 0) particles.splice(i, 1);
  }

  // Floating Score / Combo Popups
  for (let i = floaters.length - 1; i >= 0; i--) {
    const fl = floaters[i];
    fl.life -= dt;
    fl.y -= 32 * dt;
    ctx.save();
    ctx.globalAlpha = Math.max(0, fl.life / fl.maxLife);
    ctx.fillStyle = fl.col;
    ctx.font = 'bold 13px Fredoka, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(fl.text, fl.x, fl.y);
    ctx.restore();
    if (fl.life <= 0) floaters.splice(i, 1);
  }
  ctx.restore();

  mp.update(dt, { x: paddle.x, y: paddle.y, z: 0 }, 0, 'idle', 0, state.level, state.score);
  const hudKey = `${state.score}|${highScore}|${state.level}|${state.lives}|${state.dashBitz}`;
  if (hudKey !== state.lastHudKey) {
    state.lastHudKey = hudKey;
    elScore.textContent = state.score.toLocaleString();
    elBest.textContent = highScore.toLocaleString();
    elLevel.textContent = state.level;
    elLives.textContent = '❤️'.repeat(Math.max(0, state.lives));
    elCoins.textContent = `+${state.dashBitz} DB`;
  }
}

requestAnimationFrame(loop);
