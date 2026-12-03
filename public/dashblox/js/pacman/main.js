// DashBlox Pac-Man — Classic Maze, Corner-Buffered Steering, 4 Ghosts, Power Pellets & DashBitz.
import { requireSession, addCoins, awardXp, checkAutoBadges, updateChallengeProgress, recordWorldPlayed, completeStarterStep } from '../auth.js';
import { sfx, haptic, hapticPattern, getEffectiveGain } from '../core/audio.js';
import { flashEdgeVignette } from '../core/vfx2d.js';
import { createMultiplayer } from '../multiplayer.js';
import { submitCloudScore, submitLeaderboardScore } from '../supabase.js';
import { initSecrets, discoverSecret } from '../core/secrets.js';

const session = requireSession();
if (!session) {
  location.replace('index.html');
  throw new Error('Session required');
}
recordWorldPlayed(session.username, 'pacman', 'Pac-Man', 'pacman.html');

const canvas = document.getElementById('pac-canvas');
const ctx = canvas.getContext('2d');
const TILE = 24;

// 19x21 Classic-style Pac-Man Maze (# = wall, . = pellet, o = power, ' ' = empty, - = ghost gate)
const MAP_TEMPLATE = [
  '###################',
  '#........#........#',
  '#o##.###.#.###.##o#',
  '#.................#',
  '#.##.#.#####.#.##.#',
  '#....#...#...#....#',
  '####.### # ###.####',
  '   #.#       #.#   ',
  '####.# ##-## #.####',
  '    .  #   #  .    ',
  '####.# ##### #.####',
  '   #.#       #.#   ',
  '####.# ##### #.####',
  '#........#........#',
  '#.##.###.#.###.##.#',
  '#o.#..... .....#.o#',
  '##.#.#.#####.#.#.##',
  '#....#...#...#....#',
  '#.######.#.######.#',
  '#.................#',
  '###################',
];

const ROWS = MAP_TEMPLATE.length;
const COLS = MAP_TEMPLATE[0].length;
canvas.width = COLS * TILE;
canvas.height = ROWS * TILE;

const bestKey = `bv_pacman_best_${session.username}`;
let highScore = (() => {
  try { return Number(localStorage.getItem(bestKey)) || 0; } catch { return 0; }
})();
let lastScoreSync = 0;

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

let grid = [];
let pelletsLeft = 0;

const state = {
  running: false,
  paused: false,
  score: 0,
  level: 1,
  lives: 3,
  dashBitz: 0,
  frightTimer: 0,
  ghostCombo: 1,
  wakaToggle: false,
};

const pac = { x: 9, y: 15, dx: 0, dy: 0, nextDx: -1, nextDy: 0, speed: 6.5 };
const popups = [];
let bonusFruit = null;
let fruitSpawnTimer = 14;
const GHOST_DEFS = [
  { name: 'Blinky', col: '#ef4444', sx: 9, sy: 7 },
  { name: 'Pinky', col: '#f472b6', sx: 8, sy: 9 },
  { name: 'Inky', col: '#22d3ee', sx: 9, sy: 9 },
  { name: 'Clyde', col: '#fb923c', sx: 10, sy: 9 },
];
let ghosts = [];

function buildMaze() {
  pelletsLeft = 0;
  grid = MAP_TEMPLATE.map((row) => row.split('').map((ch) => {
    if (ch === '.' || ch === 'o') pelletsLeft++;
    return ch;
  }));
}

function resetPositions() {
  pac.x = 9; pac.y = 15; pac.dx = -1; pac.dy = 0; pac.nextDx = -1; pac.nextDy = 0;
  ghosts = GHOST_DEFS.map((g, idx) => ({
    ...g,
    x: g.sx,
    y: g.sy,
    dx: 0,
    dy: 0,
    eaten: false,
    releaseT: idx * 0.9,
  }));
}

function startGame() {
  state.running = true;
  state.paused = false;
  state.score = 0;
  state.level = 1;
  state.lives = 3;
  state.dashBitz = 0;
  state.frightTimer = 0;
  popups.length = 0;
  bonusFruit = null;
  fruitSpawnTimer = 14;
  buildMaze();
  resetPositions();
  document.getElementById('start-overlay').hidden = true;
  document.getElementById('gameover-overlay').hidden = true;
  document.getElementById('pause-overlay').hidden = true;
  sfx.unlock();
  sfx.click();
}

function awardScore(pts) {
  const prev = Math.floor(state.score / 500);
  state.score += pts;
  const next = Math.floor(state.score / 500);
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
      submitCloudScore('pacman', session.username, highScore);
    }
  }
}

function isWall(cx, cy, allowGate = false) {
  const x = (cx + COLS) % COLS;
  if (cy < 0 || cy >= ROWS) return true;
  const ch = grid[cy][x];
  if (ch === '#') return true;
  if (ch === '-' && !allowGate) return true;
  return false;
}

const pauseOverlay = document.getElementById('pause-overlay');
function togglePause(forceState) {
  if (!state.running) return;
  const next = typeof forceState === 'boolean' ? forceState : !state.paused;
  state.paused = next;
  pauseOverlay.hidden = !next;
  if (next) touchStart = null;
}

window.addEventListener('keydown', (e) => {
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
  if ((e.code === 'Escape' || e.code === 'KeyP') && !e.repeat) {
    togglePause();
  }
  if (e.code === 'ArrowLeft' || e.code === 'KeyA') { pac.nextDx = -1; pac.nextDy = 0; }
  if (e.code === 'ArrowRight' || e.code === 'KeyD') { pac.nextDx = 1; pac.nextDy = 0; }
  if (e.code === 'ArrowUp' || e.code === 'KeyW') { pac.nextDx = 0; pac.nextDy = -1; }
  if (e.code === 'ArrowDown' || e.code === 'KeyS') { pac.nextDx = 0; pac.nextDy = 1; }
  if (e.code === 'KeyM') {
    const m = sfx.toggleMute();
    btnMute.textContent = m ? '🔇' : '🔊';
  }
  if ((e.code === 'Space' || e.code === 'Enter') && !state.running) startGame();
});
window.addEventListener('blur', () => {
  touchStart = null;
  if (state.running && !state.paused) togglePause(true);
});

// Touch / swipe controls for phone & tablet
let touchStart = null;
canvas.addEventListener('touchstart', (e) => {
  if (e.touches.length) touchStart = { x: e.touches[0].clientX, y: e.touches[0].clientY };
}, { passive: true });
canvas.addEventListener('touchmove', (e) => {
  if (!touchStart || !e.touches.length) return;
  const dx = e.touches[0].clientX - touchStart.x;
  const dy = e.touches[0].clientY - touchStart.y;
  if (Math.hypot(dx, dy) < 18) return;
  if (Math.abs(dx) > Math.abs(dy)) {
    pac.nextDx = dx > 0 ? 1 : -1;
    pac.nextDy = 0;
  } else {
    pac.nextDx = 0;
    pac.nextDy = dy > 0 ? 1 : -1;
  }
  touchStart = { x: e.touches[0].clientX, y: e.touches[0].clientY };
}, { passive: true });
canvas.addEventListener('touchend', () => { touchStart = null; }, { passive: true });

const elScore = document.getElementById('hud-score');
const elBest = document.getElementById('hud-best');
const elLevel = document.getElementById('hud-level');
const elLives = document.getElementById('hud-lives');
const elCoins = document.getElementById('hud-coins');
const elOnline = document.getElementById('hud-online');
const mp = createMultiplayer({
  roomId: 'pacman-arcade',
  scene: null,
  session,
  onPlayersChange(list) {
    if (elOnline) elOnline.textContent = `🟢 ${list.length + 1} Online`;
  },
});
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
  state.frightTimer = Math.max(state.frightTimer, 7.0);
  state.score += 200;
});
document.getElementById('btn-leave').onclick = () => { location.href = 'home.html'; };
document.getElementById('btn-go-home').onclick = () => { location.href = 'home.html'; };

function stepEntity(ent, spd, dt, allowGate, onCenter) {
  let rem = spd * dt;
  let guard = 0;
  while (rem > 0.0001 && guard++ < 6) {
    const cx = Math.round(ent.x);
    const cy = Math.round(ent.y);
    const atCenter = Math.abs(ent.x - cx) < 0.001 && Math.abs(ent.y - cy) < 0.001;

    if (atCenter) {
      ent.x = cx;
      ent.y = cy;
      if (onCenter) onCenter(ent, cx, cy);
      if ((ent.dx === 0 && ent.dy === 0) || isWall(cx + ent.dx, cy + ent.dy, allowGate)) {
        ent.dx = 0;
        ent.dy = 0;
        break;
      }
    }

    const tx = ent.dx > 0 ? (ent.x >= cx ? cx + 1 : cx) : ent.dx < 0 ? (ent.x <= cx ? cx - 1 : cx) : cx;
    const ty = ent.dy > 0 ? (ent.y >= cy ? cy + 1 : cy) : ent.dy < 0 ? (ent.y <= cy ? cy - 1 : cy) : cy;

    // Never step into a wall tile
    if (isWall(tx, ty, allowGate)) {
      ent.x = cx;
      ent.y = cy;
      ent.dx = 0;
      ent.dy = 0;
      break;
    }

    const distToTarget = ent.dx !== 0 ? Math.abs(tx - ent.x) : Math.abs(ty - ent.y);
    if (distToTarget < 0.0001) {
      ent.x = (tx + COLS) % COLS;
      ent.y = ty;
      continue;
    }

    if (rem >= distToTarget) {
      ent.x = (tx + COLS) % COLS;
      ent.y = ty;
      rem -= distToTarget;
    } else {
      ent.x = ((ent.x + ent.dx * rem) + COLS) % COLS;
      ent.y += ent.dy * rem;
      rem = 0;
    }
  }
}

buildMaze();
resetPositions();

let last = performance.now();
function loop(now) {
  requestAnimationFrame(loop);
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  const t = now / 1000;

  if (state.running && !state.paused) {
    state.frightTimer = Math.max(0, state.frightTimer - dt);

    // Immediate reverse anytime
    if ((pac.nextDx === -pac.dx && pac.nextDy === -pac.dy) && (pac.dx !== 0 || pac.dy !== 0)) {
      pac.dx = pac.nextDx;
      pac.dy = pac.nextDy;
    } else if (pac.nextDx !== pac.dx || pac.nextDy !== pac.dy) {
      // Corner-assist: if near a tile center with an open turn, snap & turn immediately!
      const cx = Math.round(pac.x);
      const cy = Math.round(pac.y);
      if (Math.abs(pac.x - cx) < 0.32 && Math.abs(pac.y - cy) < 0.32 && !isWall(cx + pac.nextDx, cy + pac.nextDy, false)) {
        pac.x = cx;
        pac.y = cy;
        pac.dx = pac.nextDx;
        pac.dy = pac.nextDy;
      }
    }

    // Move Pac-Man: always keep moving (steer with buffered/auto-corner turning)
    stepEntity(pac, 7.2, dt, false, (p, cx, cy) => {
      if (!isWall(cx + p.nextDx, cy + p.nextDy, false)) {
        p.dx = p.nextDx; p.dy = p.nextDy;
      } else if ((p.dx === 0 && p.dy === 0) || isWall(cx + p.dx, cy + p.dy, false)) {
        // Auto-steer around corners/walls so Pac-Man never stops moving
        const perp = [[0, -1], [0, 1], [-1, 0], [1, 0]].filter(([dx, dy]) =>
          !(dx === -p.dx && dy === -p.dy) && !isWall(cx + dx, cy + dy, false),
        );
        if (perp.length) {
          p.dx = perp[0][0]; p.dy = perp[0][1];
        } else if (!isWall(cx - p.dx, cy - p.dy, false)) {
          p.dx = -p.dx; p.dy = -p.dy;
        }
      }
    });

    // Eat Pellets
    const gx = (Math.round(pac.x) + COLS) % COLS;
    const gy = Math.round(pac.y);
    if (gy >= 0 && gy < ROWS) {
      const ch = grid[gy][gx];
      if (ch === '.' || ch === 'o') {
        grid[gy][gx] = ' ';
        pelletsLeft--;
        if (ch === 'o') {
          awardScore(50);
          state.frightTimer = Math.max(3.5, 7.5 - state.level * 0.4);
          state.ghostCombo = 1;
          popups.push({ x: gx * TILE + TILE / 2, y: gy * TILE, text: 'POWER!', col: '#38bdf8', life: 0.7 });
          sfx.reward();
          haptic(14);
        } else {
          awardScore(10);
          state.wakaToggle = !state.wakaToggle;
          beep(state.wakaToggle ? 440 : 350, state.wakaToggle ? 520 : 280, 0.05, 'square', 0.03);
        }
      }
    }

    // Bonus Fruit Spawner & Pickup
    if (!bonusFruit) {
      fruitSpawnTimer -= dt;
      if (fruitSpawnTimer <= 0) {
        const fruits = [
          { icon: '🍒', pts: 150 },
          { icon: '🍓', pts: 300 },
          { icon: '🍊', pts: 500 },
          { icon: '💎', pts: 800 },
        ];
        const f = fruits[(state.level - 1) % fruits.length];
        bonusFruit = { x: 9, y: 11, icon: f.icon, pts: f.pts, life: 9.0 };
        fruitSpawnTimer = 22;
      }
    } else {
      bonusFruit.life -= dt;
      if (Math.hypot(pac.x - bonusFruit.x, pac.y - bonusFruit.y) < 0.75) {
        awardScore(bonusFruit.pts);
        popups.push({ x: bonusFruit.x * TILE + TILE / 2, y: bonusFruit.y * TILE, text: `+${bonusFruit.pts} ${bonusFruit.icon}`, col: '#4ade80', life: 0.9 });
        sfx.reward();
        haptic(14);
        bonusFruit = null;
      } else if (bonusFruit.life <= 0) {
        bonusFruit = null;
      }
    }

    // Level Clear
    if (pelletsLeft <= 0) {
      state.level += 1;
      state.dashBitz += 15;
      addCoins(session.username, 15);
      updateChallengeProgress(session.username, 'coins', 15);
      const xpRes = awardXp(session.username, 40);
      buildMaze();
      resetPositions();
      sfx.win();
      if (xpRes?.leveledUp) sfx.levelUp();
      hapticPattern('win');
      flashEdgeVignette('win', 0.8);
    }

    // Move Ghosts
    const ghostSpd = (state.frightTimer > 0 ? 3.8 : Math.min(6.4, 4.9 + state.level * 0.3));
    for (const g of ghosts) {
      if (g.releaseT > 0) { g.releaseT -= dt; continue; }
      const inHouse = g.x >= 7.5 && g.x <= 10.5 && g.y >= 7.5 && g.y <= 9.5;

      stepEntity(g, ghostSpd, dt, inHouse, (gh, cx, cy) => {
        const stillInHouse = cx >= 8 && cx <= 10 && cy >= 8 && cy <= 9;
        const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]].filter(([dx, dy]) => {
          if (gh.dx !== 0 || gh.dy !== 0) {
            if (dx === -gh.dx && dy === -gh.dy) return false;
          }
          return !isWall(cx + dx, cy + dy, stillInHouse);
        });
        const pool = dirs.length ? dirs : [[1, 0], [-1, 0], [0, 1], [0, -1]].filter(([dx, dy]) => !isWall(cx + dx, cy + dy, stillInHouse));
        if (pool.length) {
          const tx = stillInHouse ? 9 : state.frightTimer > 0 ? COLS - pac.x : pac.x;
          const ty = stillInHouse ? 7 : state.frightTimer > 0 ? ROWS - pac.y : pac.y;
          let best = pool[Math.floor(Math.random() * pool.length)];
          if (stillInHouse || Math.random() < 0.72) {
            best = pool.reduce((a, b) => {
              const da = Math.hypot(cx + a[0] - tx, cy + a[1] - ty);
              const db = Math.hypot(cx + b[0] - tx, cy + b[1] - ty);
              return da < db ? a : b;
            });
          }
          gh.dx = best[0]; gh.dy = best[1];
        }
      });

      // Pac-Man vs Ghost Collision
      if (Math.hypot(pac.x - g.x, pac.y - g.y) < 0.72) {
        if (state.frightTimer > 0) {
          const comboStep = Math.round(Math.log2(state.ghostCombo)) + 1;
          const pts = 200 * state.ghostCombo;
          state.ghostCombo = Math.min(8, state.ghostCombo * 2);
          awardScore(pts);
          popups.push({ x: g.x * TILE + TILE / 2, y: g.y * TILE, text: `+${pts}!`, col: '#fde047', life: 0.85 });
          sfx.coin(comboStep);
          hapticPattern('combo');
          flashEdgeVignette('combo', 0.55);
          g.x = 9; g.y = 9; g.releaseT = 1.5;
        } else {
          state.lives -= 1;
          sfx.oof();
          hapticPattern('crash');
          flashEdgeVignette('danger', 0.85);
          if (state.lives <= 0) {
            state.running = false;
            submitLeaderboardScore('pacman', state.score, null, session);
            completeStarterStep(session.username, 'play_game');
            const runXp = Math.max(10, Math.min(80, Math.floor(state.score / 50)));
            const xpRes = awardXp(session.username, runXp);
            if (xpRes?.leveledUp) sfx.levelUp();
            checkAutoBadges(session.username, { score: state.score, coins: state.dashBitz });
            if (state.score >= 1500) {
              mp.announceActivity?.(`${session.displayName} chomped ${state.score.toLocaleString()} pts in Pac-Man!`, '🟡');
            }
            document.getElementById('go-score').textContent =
              `Score: ${state.score.toLocaleString()} (Best: ${highScore.toLocaleString()}) • Level ${state.level} • +${state.dashBitz} DashBitz`;
            document.getElementById('gameover-overlay').hidden = false;
          } else {
            resetPositions();
          }
          break;
        }
      }
    }
  }

  // Draw Maze
  ctx.fillStyle = '#020617';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const ch = grid[r][c];
      const px = c * TILE;
      const py = r * TILE;
      if (ch === '#') {
        ctx.fillStyle = '#1d4ed8';
        ctx.fillRect(px + 1, py + 1, TILE - 2, TILE - 2);
        ctx.fillStyle = '#020617';
        ctx.fillRect(px + 4, py + 4, TILE - 8, TILE - 8);
      } else if (ch === '-') {
        ctx.fillStyle = '#f472b6';
        ctx.fillRect(px, py + TILE / 2 - 2, TILE, 4);
      } else if (ch === '.') {
        ctx.fillStyle = '#fde68a';
        ctx.beginPath(); ctx.arc(px + TILE / 2, py + TILE / 2, 2.6, 0, Math.PI * 2); ctx.fill();
      } else if (ch === 'o') {
        if (Math.floor(t * 5) % 2 === 0) {
          ctx.fillStyle = '#fef08a';
          ctx.beginPath(); ctx.arc(px + TILE / 2, py + TILE / 2, 6.2, 0, Math.PI * 2); ctx.fill();
        }
      }
    }
  }

  // Draw Remote Online Pac-Man Players
  const REMOTE_COLS = ['#38bdf8', '#4ade80', '#f472b6', '#c084fc'];
  let rIdx = 0;
  for (const r of mp.remotes.values()) {
    const rpx = r.targetPos.x * TILE + TILE / 2;
    const rpy = r.targetPos.y * TILE + TILE / 2;
    const rMouth = 0.15 + Math.abs(Math.sin(t * 12 + rIdx)) * 0.4;
    ctx.fillStyle = REMOTE_COLS[rIdx++ % REMOTE_COLS.length];
    ctx.beginPath();
    ctx.moveTo(rpx, rpy);
    ctx.arc(rpx, rpy, TILE * 0.42, r.targetYaw + rMouth, r.targetYaw + Math.PI * 2 - rMouth);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 10px Fredoka, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(r.displayName || r.username || 'Player', rpx, rpy - 13);
  }

  // Draw Pac-Man
  const pmx = pac.x * TILE + TILE / 2;
  const pmy = pac.y * TILE + TILE / 2;
  const mouth = state.running ? (0.12 + Math.abs(Math.sin(t * 14)) * 0.45) : 0.25;
  const ang = pac.dx === 1 ? 0 : pac.dx === -1 ? Math.PI : pac.dy === 1 ? Math.PI / 2 : -Math.PI / 2;
  mp.update(dt, { x: pac.x, y: pac.y, z: 0 }, ang, 'walk', 7.2, state.level, state.score);
  ctx.fillStyle = '#facc15';
  ctx.beginPath();
  ctx.moveTo(pmx, pmy);
  ctx.arc(pmx, pmy, TILE * 0.44, ang + mouth, ang + Math.PI * 2 - mouth);
  ctx.closePath();
  ctx.fill();

  // Draw Ghosts
  for (const g of ghosts) {
    const gx = g.x * TILE + TILE / 2;
    const gy = g.y * TILE + TILE / 2;
    const fright = state.frightTimer > 0;
    const flash = fright && state.frightTimer < 2.2 && Math.floor(t * 10) % 2 === 0;
    ctx.fillStyle = fright ? (flash ? '#f8fafc' : '#2563eb') : g.col;
    ctx.beginPath();
    ctx.arc(gx, gy - 2, TILE * 0.42, Math.PI, 0);
    ctx.lineTo(gx + TILE * 0.42, gy + TILE * 0.4);
    ctx.lineTo(gx - TILE * 0.42, gy + TILE * 0.4);
    ctx.closePath();
    ctx.fill();

    // Eyes
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(gx - 4, gy - 3, 3, 0, Math.PI * 2);
    ctx.arc(gx + 4, gy - 3, 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = fright ? '#ef4444' : '#0f172a';
    ctx.beginPath();
    ctx.arc(gx - 4 + g.dx * 1.4, gy - 3 + g.dy * 1.4, 1.5, 0, Math.PI * 2);
    ctx.arc(gx + 4 + g.dx * 1.4, gy - 3 + g.dy * 1.4, 1.5, 0, Math.PI * 2);
    ctx.fill();
  }

  if (bonusFruit) {
    ctx.save();
    ctx.font = '18px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(bonusFruit.icon, bonusFruit.x * TILE + TILE / 2, bonusFruit.y * TILE + TILE / 2);
    ctx.restore();
  }

  while (popups.length > 24) popups.shift();
  for (let i = popups.length - 1; i >= 0; i--) {
    const p = popups[i];
    p.life -= dt;
    p.y -= 28 * dt;
    ctx.save();
    ctx.globalAlpha = Math.max(0, p.life / 0.85);
    ctx.font = 'bold 13px "JetBrains Mono", monospace';
    ctx.fillStyle = p.col;
    ctx.textAlign = 'center';
    ctx.fillText(p.text, p.x, p.y);
    ctx.restore();
    if (p.life <= 0) popups.splice(i, 1);
  }

  // HUD
  const hudKey = `${state.score}|${highScore}|${state.level}|${state.lives}|${state.dashBitz}`;
  if (hudKey !== state._lastHudKey) {
    state._lastHudKey = hudKey;
    elScore.textContent = state.score.toLocaleString();
    elBest.textContent = highScore.toLocaleString();
    elLevel.textContent = state.level;
    elLives.textContent = '🟡'.repeat(Math.max(0, state.lives));
    elCoins.textContent = `+${state.dashBitz} DB`;
  }
}

requestAnimationFrame(loop);

initSecrets();
let pacBuf = '';
window.addEventListener('keydown', (e) => {
  if (e.key.length === 1 && /[a-z0-9]/i.test(e.key)) {
    pacBuf = (pacBuf + e.key.toLowerCase()).slice(-8);
    if (pacBuf.endsWith('256') || pacBuf.endsWith('waka')) {
      pacBuf = '';
      discoverSecret('pacman_256');
      document.body.classList.add('db-sanity-glitch');
      setTimeout(() => document.body.classList.remove('db-sanity-glitch'), 1200);
      popups.push({ x: canvas.width / 2, y: canvas.height / 2, text: 'KILL SCREEN 256!', col: '#facc15', life: 2.0 });
    }
  }
});
