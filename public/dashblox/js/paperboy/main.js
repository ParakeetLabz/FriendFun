// DashBlox Paper Route Blitz — Classic Paperboy-style suburban delivery arcade game.
import {
  requireSession,
  recordWorldPlayed,
  addCoins,
  awardXp,
  checkAutoBadges,
  updateChallengeProgress,
} from '../auth.js';
import { submitLeaderboardScore } from '../supabase.js';
import { sfx, hapticPattern } from '../core/audio.js';
import { flashEdgeVignette, burstConfetti, resizeCanvas2D } from '../core/vfx2d.js';
import { isTouchDevice, createActionButtons } from '../core/touch.js';

const session = requireSession();
if (!session) throw new Error('Session required');
recordWorldPlayed(session.username, 'paperboy', 'Paper Route Blitz', 'paperboy.html');

const W = 560;
const H = 680;
const DAYS = ['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY', 'SUNDAY'];
const ROUTE_LEN = 3400; // pixels per day

const canvas = document.getElementById('pb-canvas');
const ctx = canvas.getContext('2d');
resizeCanvas2D(canvas, W, H, 2);
window.addEventListener('resize', () => resizeCanvas2D(canvas, W, H, 2));

const $ = (id) => document.getElementById(id);
const bestKey = `bv_paperboy_best_${session.username}`;
let highScore = Number(localStorage.getItem(bestKey)) || 0;

const keys = new Set();
const touch = { left: false, right: false };

const state = {
  phase: 'start',
  dayIdx: 0,
  score: 0,
  dashBitz: 0,
  lives: 3,
  papers: 10,
  dist: 0,
  speed: 220,
  invuln: 0,
  throwCd: 0,
  streak: 0,
  houses: [],
  obstacles: [],
  bundles: [],
  throws: [],
  popups: [],
  player: { x: 320, y: H - 110, vx: 0, tilt: 0 },
};

// Touch controls
const moveBtns = createActionButtons(
  [
    { id: 'left', icon: '◀', ariaLabel: 'Steer Left', size: 58, onPress: () => { touch.left = true; }, onRelease: () => { touch.left = false; } },
    { id: 'right', icon: '▶', ariaLabel: 'Steer Right', size: 58, onPress: () => { touch.right = true; }, onRelease: () => { touch.right = false; } },
  ],
  { side: 'left', bottom: 'calc(12px + env(safe-area-inset-bottom, 0px))', gap: 10, zIndex: 18 },
);
const throwBtns = createActionButtons(
  [
    { id: 'throw', icon: '📰', label: 'THROW', ariaLabel: 'Throw Newspaper', variant: 'primary', size: 64, onPress: () => { throwPaper(); } },
  ],
  { side: 'right', bottom: 'calc(12px + env(safe-area-inset-bottom, 0px))', zIndex: 18 },
);
function syncTouch() {
  const show = state.phase === 'playing' && isTouchDevice();
  moveBtns.setVisible(show);
  throwBtns.setVisible(show);
}
syncTouch();

function addPopup(x, y, text, color = '#fde047') {
  state.popups.push({ x, y, text, color, life: 1.0 });
}

function buildDayRoute(dayIdx) {
  state.dist = 0;
  state.papers = Math.max(8, 12 - Math.floor(dayIdx / 2));
  state.houses = [];
  state.obstacles = [];
  state.bundles = [];
  state.throws = [];
  state.player.x = 315;
  state.invuln = 1.0;

  // Houses along the left lawn (y in world coordinates from 280 to ROUTE_LEN - 260)
  for (let wy = 300; wy < ROUTE_LEN - 240; wy += 240) {
    const sub = Math.random() < Math.max(0.45, 0.72 - dayIdx * 0.04);
    state.houses.push({
      wy,
      sub,
      delivered: false,
      windowBroken: false,
      mailboxY: wy + 74,
      porchY: wy + 18,
    });
  }

  // Newspaper bundles on sidewalk/road
  for (let wy = 480; wy < ROUTE_LEN - 300; wy += 580) {
    state.bundles.push({ wy, x: 235 + Math.random() * 190, collected: false });
  }

  // Obstacles: cars, trash cans, dogs, skaters
  const obsInterval = Math.max(155, 255 - dayIdx * 15);
  for (let wy = 420; wy < ROUTE_LEN - 200; wy += obsInterval) {
    const roll = Math.random();
    if (roll < 0.35) {
      // Moving car on the road (x: 300..500)
      const laneX = Math.random() < 0.5 ? 345 : 445;
      state.obstacles.push({
        type: 'car',
        wy,
        x: laneX,
        w: 44,
        h: 72,
        vy: laneX < 400 ? 75 + dayIdx * 10 : -(85 + dayIdx * 12),
        color: laneX < 400 ? '#ef4444' : '#38bdf8',
      });
    } else if (roll < 0.65) {
      // Trash can on sidewalk curb
      state.obstacles.push({ type: 'trash', wy, x: 222 + Math.random() * 32, w: 24, h: 24, vy: 0 });
    } else if (roll < 0.85) {
      // Chasing dog
      state.obstacles.push({ type: 'dog', wy, x: 185, w: 26, h: 20, vx: 68 + dayIdx * 8, vy: 0, triggered: false });
    } else {
      // Skateboarder
      state.obstacles.push({ type: 'skater', wy, x: 245, w: 24, h: 28, vx: 35, vy: -45 });
    }
  }
}

function throwPaper() {
  if (state.phase !== 'playing' || state.throwCd > 0) return;
  if (state.papers <= 0) {
    sfx.hit();
    addPopup(state.player.x, state.player.y - 24, 'OUT OF PAPERS!', '#f43f5e');
    return;
  }
  state.papers -= 1;
  state.throwCd = 0.24;
  sfx.click();
  state.throws.push({
    x: state.player.x - 14,
    y: state.player.y,
    wy: state.dist + (H - state.player.y),
    vx: -390,
    vy: -40,
    spin: 0,
    done: false,
  });
}

function hitPlayer(reason) {
  if (state.invuln > 0) return;
  state.lives -= 1;
  state.streak = 0;
  state.invuln = 1.6;
  flashEdgeVignette('rgba(244, 63, 94, 0.55)');
  sfx.hit();
  hapticPattern([30, 30]);
  addPopup(state.player.x, state.player.y - 26, 'WIPEOUT!', '#f43f5e');
  if (state.lives <= 0) {
    endGame(reason);
  }
}

function completeDay() {
  const subsDelivered = state.houses.filter((h) => h.sub && h.delivered).length;
  const dayBonus = 300 + subsDelivered * 50 + state.dayIdx * 100;
  state.score += dayBonus;
  const db = 12 + subsDelivered * 3;
  state.dashBitz += db;
  addCoins(session.username, db);
  awardXp(session.username, 25);
  sfx.win();
  burstConfetti(26);
  if (state.score > highScore) {
    highScore = state.score;
    localStorage.setItem(bestKey, String(highScore));
  }

  if (state.dayIdx >= DAYS.length - 1) {
    endGame('You completed the full 7-day Paper Route!');
    return;
  }
  state.dayIdx += 1;
  buildDayRoute(state.dayIdx);
  addPopup(W / 2, H / 2 - 40, `${DAYS[state.dayIdx]}! +${dayBonus} pts`, '#4ade80');
}

function endGame(reason) {
  state.phase = 'gameover';
  syncTouch();
  if (state.score > highScore) {
    highScore = state.score;
    localStorage.setItem(bestKey, String(highScore));
  }
  submitLeaderboardScore(session.username, 'paperboy', state.score);
  checkAutoBadges(session.username);
  updateChallengeProgress(session.username, 'play_worlds', 1);
  $('go-reason').textContent = reason;
  $('go-score').textContent = state.score.toLocaleString();
  $('go-best').textContent = highScore.toLocaleString();
  $('go-day').textContent = DAYS[state.dayIdx];
  $('go-db').textContent = `+${state.dashBitz}`;
  $('gameover-overlay').hidden = false;
}

function startGame() {
  state.phase = 'playing';
  state.dayIdx = 0;
  state.score = 0;
  state.dashBitz = 0;
  state.lives = 3;
  state.streak = 0;
  $('start-overlay').hidden = true;
  $('pause-overlay').hidden = true;
  $('gameover-overlay').hidden = true;
  buildDayRoute(0);
  sfx.unlock();
  sfx.click();
  syncTouch();
}

function setPaused(p) {
  if (state.phase !== 'playing' && state.phase !== 'paused') return;
  state.phase = p ? 'paused' : 'playing';
  $('pause-overlay').hidden = !p;
  syncTouch();
}

function update(dt) {
  if (state.phase !== 'playing') return;
  if (state.invuln > 0) state.invuln = Math.max(0, state.invuln - dt);
  if (state.throwCd > 0) state.throwCd = Math.max(0, state.throwCd - dt);

  // Steering & speed
  let steer = 0;
  if (keys.has('ArrowLeft') || keys.has('KeyA') || touch.left) steer -= 1;
  if (keys.has('ArrowRight') || keys.has('KeyD') || touch.right) steer += 1;
  state.player.x = Math.max(205, Math.min(W - 36, state.player.x + steer * 240 * dt));
  state.player.tilt = steer * 0.22;

  const sprint = keys.has('ArrowUp') || keys.has('KeyW');
  const brake = keys.has('ArrowDown') || keys.has('KeyS');
  const targetSpd = sprint ? 340 : brake ? 135 : 225 + state.dayIdx * 12;
  state.speed += (targetSpd - state.speed) * Math.min(1, dt * 8);
  state.dist += state.speed * dt;

  // Check end of day route
  if (state.dist >= ROUTE_LEN) {
    completeDay();
    return;
  }

  // Bundles
  for (const b of state.bundles) {
    if (b.collected) continue;
    const sy = H - (b.wy - state.dist);
    if (Math.abs(b.x - state.player.x) < 26 && Math.abs(sy - state.player.y) < 26) {
      b.collected = true;
      state.papers += 5;
      state.score += 50;
      sfx.coin();
      addPopup(b.x, sy - 14, '+5 PAPERS', '#38bdf8');
    }
  }

  // Throws
  for (const t of state.throws) {
    if (t.done) continue;
    t.x += t.vx * dt;
    t.wy += state.speed * dt * 0.15;
    t.spin += dt * 14;
    const sy = H - (t.wy - state.dist);

    // Check houses on left (x < 195)
    for (const h of state.houses) {
      const mSy = H - (h.mailboxY - state.dist);
      const pSy = H - (h.porchY - state.dist);
      if (t.x <= 198 && t.x >= 158 && Math.abs(sy - mSy) < 24 && !h.delivered) {
        t.done = true;
        if (h.sub) {
          h.delivered = true;
          state.streak += 1;
          const pts = 250 + Math.min(200, state.streak * 25);
          state.score += pts;
          state.dashBitz += 2;
          addCoins(session.username, 2);
          sfx.coin();
          addPopup(175, mSy, `MAILBOX! +${pts}`, '#4ade80');
        } else {
          addPopup(175, mSy, 'NON-SUB!', '#94a3b8');
        }
        break;
      }
      if (t.x <= 145 && t.x >= 45 && Math.abs(sy - pSy) < 38) {
        t.done = true;
        if (h.sub && !h.delivered) {
          h.delivered = true;
          state.score += 150;
          state.dashBitz += 1;
          addCoins(session.username, 1);
          sfx.coin();
          addPopup(110, pSy, 'PORCH! +150', '#38bdf8');
        } else if (!h.sub && !h.windowBroken) {
          h.windowBroken = true;
          state.score += 100;
          sfx.hit();
          addPopup(100, pSy, 'SMASH! +100', '#facc15');
        }
        break;
      }
    }
    if (t.x < 10) t.done = true;
  }

  // Obstacles
  for (const o of state.obstacles) {
    o.wy += (o.vy || 0) * dt;
    const sy = H - (o.wy - state.dist);
    if (o.type === 'dog' && sy > 80 && sy < H - 40) {
      o.x += o.vx * dt;
      if (o.x > W - 40 || o.x < 170) o.vx *= -1;
    } else if (o.type === 'skater' && sy > 60 && sy < H) {
      o.x += o.vx * dt;
      if (o.x > 290 || o.x < 210) o.vx *= -1;
    }
    if (Math.abs(o.x - state.player.x) < (o.w / 2 + 12) && Math.abs(sy - state.player.y) < (o.h / 2 + 14)) {
      hitPlayer(`Crashed into a ${o.type}!`);
    }
  }

  // Popups
  for (let i = state.popups.length - 1; i >= 0; i--) {
    state.popups[i].y -= 28 * dt;
    state.popups[i].life -= dt;
    if (state.popups[i].life <= 0) state.popups.splice(i, 1);
  }
}

function draw() {
  // Lawn (left), Sidewalk (195..275), Road (275..560)
  ctx.fillStyle = '#166534';
  ctx.fillRect(0, 0, 195, H);
  ctx.fillStyle = '#64748b';
  ctx.fillRect(195, 0, 80, H);
  ctx.fillStyle = '#1e293b';
  ctx.fillRect(275, 0, W - 275, H);

  // Road dashes & curb
  ctx.fillStyle = '#94a3b8';
  ctx.fillRect(271, 0, 5, H);
  ctx.fillStyle = '#facc15';
  const dashOff = state.dist % 64;
  for (let y = -64 + dashOff; y < H + 64; y += 64) {
    ctx.fillRect(410, y, 6, 32);
  }

  // Finish line near end of route
  const finishSy = H - (ROUTE_LEN - state.dist);
  if (finishSy > -40 && finishSy < H + 40) {
    for (let c = 0; c < 12; c++) {
      ctx.fillStyle = c % 2 === 0 ? '#ffffff' : '#0f172a';
      ctx.fillRect(195 + c * 30, finishSy, 30, 16);
    }
  }

  // Houses
  for (const h of state.houses) {
    const sy = H - (h.wy - state.dist);
    if (sy < -140 || sy > H + 140) continue;
    // Driveway / Lawn path
    ctx.fillStyle = '#475569';
    ctx.fillRect(145, sy + 20, 50, 26);

    // House body
    ctx.fillStyle = h.sub ? '#2563eb' : '#991b1b';
    ctx.fillRect(24, sy - 44, 118, 86);
    ctx.fillStyle = h.sub ? '#1d4ed8' : '#7f1d1d';
    ctx.fillRect(24, sy - 44, 118, 22);

    // Roof / Window
    ctx.fillStyle = h.windowBroken ? '#020617' : '#fde047';
    ctx.fillRect(88, sy - 8, 32, 24);
    if (h.windowBroken) {
      ctx.strokeStyle = '#94a3b8';
      ctx.beginPath();
      ctx.moveTo(88, sy - 8); ctx.lineTo(120, sy + 16);
      ctx.moveTo(120, sy - 8); ctx.lineTo(88, sy + 16);
      ctx.stroke();
    }

    // Porch indicator
    ctx.fillStyle = h.delivered ? '#22c55e' : 'rgba(255,255,255,0.22)';
    ctx.fillRect(136, sy - 10, 14, 34);

    // Mailbox at curb
    const mSy = H - (h.mailboxY - state.dist);
    ctx.fillStyle = h.delivered ? '#22c55e' : h.sub ? '#38bdf8' : '#64748b';
    ctx.fillRect(174, mSy - 9, 20, 16);
    ctx.fillStyle = '#facc15';
    if (h.sub && !h.delivered) ctx.fillRect(190, mSy - 14, 4, 8);
  }

  // Bundles
  for (const b of state.bundles) {
    if (b.collected) continue;
    const sy = H - (b.wy - state.dist);
    if (sy < -30 || sy > H + 30) continue;
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(b.x - 11, sy - 8, 22, 16);
    ctx.strokeStyle = '#ef4444';
    ctx.strokeRect(b.x - 11, sy - 8, 22, 16);
  }

  // Obstacles
  for (const o of state.obstacles) {
    const sy = H - (o.wy - state.dist);
    if (sy < -80 || sy > H + 80) continue;
    if (o.type === 'car') {
      ctx.fillStyle = o.color;
      ctx.fillRect(o.x - o.w / 2, sy - o.h / 2, o.w, o.h);
      ctx.fillStyle = '#e0f2fe';
      ctx.fillRect(o.x - 14, sy - 16, 28, 16);
    } else if (o.type === 'trash') {
      ctx.fillStyle = '#94a3b8';
      ctx.fillRect(o.x - 11, sy - 11, 22, 22);
    } else if (o.type === 'dog') {
      ctx.fillStyle = '#d97706';
      ctx.fillRect(o.x - 12, sy - 8, 24, 16);
    } else {
      ctx.fillStyle = '#a855f7';
      ctx.fillRect(o.x - 10, sy - 12, 20, 24);
    }
  }

  // Thrown papers
  for (const t of state.throws) {
    if (t.done) continue;
    const sy = H - (t.wy - state.dist);
    ctx.save();
    ctx.translate(t.x, sy);
    ctx.rotate(t.spin);
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(-8, -5, 16, 10);
    ctx.restore();
  }

  // Player Bike
  if (state.invuln <= 0 || Math.floor(state.invuln * 12) % 2 === 0) {
    ctx.save();
    ctx.translate(state.player.x, state.player.y);
    ctx.rotate(state.player.tilt);
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(-3, -22, 6, 44);
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(-10, -8, 20, 18);
    ctx.fillStyle = '#fde047';
    ctx.beginPath();
    ctx.arc(0, -10, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Popups
  ctx.font = 'bold 14px monospace';
  ctx.textAlign = 'center';
  for (const p of state.popups) {
    ctx.globalAlpha = Math.max(0, p.life);
    ctx.fillStyle = p.color;
    ctx.fillText(p.text, p.x, p.y);
  }
  ctx.globalAlpha = 1;

  // HUD
  $('hud-score').textContent = state.score.toLocaleString();
  $('hud-best').textContent = highScore.toLocaleString();
  $('hud-db').textContent = `+${state.dashBitz} DB`;
  $('hud-day').textContent = DAYS[state.dayIdx];
  $('hud-papers').textContent = `📰 ${state.papers} • ${'♥'.repeat(Math.max(0, state.lives))}`;
}

let lastT = performance.now();
function loop(now) {
  const dt = Math.min(0.05, (now - lastT) / 1000);
  lastT = now;
  update(dt);
  draw();
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);

window.addEventListener('keydown', (e) => {
  if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space'].includes(e.code)) e.preventDefault();
  keys.add(e.code);
  if (e.repeat) return;
  if (e.code === 'Space') throwPaper();
  else if (e.code === 'KeyP' || e.code === 'Escape') {
    if (state.phase === 'playing') setPaused(true);
    else if (state.phase === 'paused') setPaused(false);
  } else if (e.code === 'KeyR' && state.phase === 'gameover') startGame();
});
window.addEventListener('keyup', (e) => keys.delete(e.code));
canvas.addEventListener('pointerdown', () => { if (state.phase === 'playing') throwPaper(); });

$('btn-start').onclick = startGame;
$('btn-retry').onclick = startGame;
$('btn-pause').onclick = () => setPaused(state.phase === 'playing');
$('btn-resume').onclick = () => setPaused(false);
$('btn-pause-retry').onclick = startGame;
