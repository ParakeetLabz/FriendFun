// BlockDrop Tetris — 7-Bag SRS, Ghost Piece, Hold, Combos, Line-Clear Sparks & DashBitz.
import { requireSession } from '../core/engine.js';
import { sfx, haptic, hapticPattern } from '../core/audio.js';
import { burstConfetti, flashEdgeVignette } from '../core/vfx2d.js';
import { getJuiceMultiplier } from '../settings.js';
import {
  addCoins,
  awardXp,
  checkAutoBadges,
  updateChallengeProgress,
  recordWorldPlayed,
  completeStarterStep,
} from '../auth.js';
import { submitLeaderboardScore } from '../supabase.js';

const session = requireSession() || { username: 'guest', displayName: 'Player', avatarColor: '#38bdf8' };
recordWorldPlayed(session.username, 'tetris', 'BlockDrop Tetris', 'tetris.html');

const COLS = 10;
const ROWS = 20;
const CELL = 30;

const canvas = document.getElementById('tetris-canvas');
const ctx = canvas.getContext('2d');
canvas.width = COLS * CELL;
canvas.height = ROWS * CELL;

const nextCanvas = document.getElementById('next-canvas');
const nextCtx = nextCanvas ? nextCanvas.getContext('2d') : null;
const holdCanvas = document.getElementById('hold-canvas');
const holdCtx = holdCanvas ? holdCanvas.getContext('2d') : null;

const elScore = document.getElementById('hud-score');
const elLines = document.getElementById('hud-lines');
const elLevel = document.getElementById('hud-level');
const elCoins = document.getElementById('hud-coins');
const modal = document.getElementById('game-over-modal');
const elFinalScore = document.getElementById('final-score');
const elFinalReward = document.getElementById('final-reward');
const btnPause = document.getElementById('btn-pause');

const SHAPES = {
  I: { color: '#38bdf8', glow: '#7dd3fc', mat: [[0,0,0,0],[1,1,1,1],[0,0,0,0],[0,0,0,0]] },
  O: { color: '#facc15', glow: '#fef08a', mat: [[1,1],[1,1]] },
  T: { color: '#a855f7', glow: '#d8b4fe', mat: [[0,1,0],[1,1,1],[0,0,0]] },
  S: { color: '#4ade80', glow: '#86efac', mat: [[0,1,1],[1,1,0],[0,0,0]] },
  Z: { color: '#f43f5e', glow: '#fda4af', mat: [[1,1,0],[0,1,1],[0,0,0]] },
  J: { color: '#3b82f6', glow: '#93c5fd', mat: [[1,0,0],[1,1,1],[0,0,0]] },
  L: { color: '#fb923c', glow: '#fdba74', mat: [[0,0,1],[1,1,1],[0,0,0]] },
};
const PIECE_KEYS = Object.keys(SHAPES);

const bestKey = `bv_tetris_best_${session.username}`;
let bestScore = Number(localStorage.getItem(bestKey)) || 0;

let board = [];
let bag = [];
let current = null;
let nextKey = null;
let holdKey = null;
let holdUsed = false;

let score = 0;
let lines = 0;
let level = 1;
let sessionCoins = 0;
let combo = 0;
let paused = false;
let gameOver = false;
let dropAcc = 0;
let shake = 0;
let clearFlashRows = [];
let clearFlashT = 0;
const particles = [];
const floaters = [];

function createEmptyBoard() {
  return Array.from({ length: ROWS }, () => Array(COLS).fill(null));
}

function refillBag() {
  const arr = [...PIECE_KEYS];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  bag.push(...arr);
}

function pullFromBag() {
  if (bag.length < 2) refillBag();
  return bag.shift();
}

function cloneMat(m) {
  return m.map((r) => [...r]);
}

function spawnPiece(key = null) {
  const k = key || nextKey || pullFromBag();
  if (!key) nextKey = pullFromBag();
  const def = SHAPES[k];
  const mat = cloneMat(def.mat);
  const x = Math.floor((COLS - mat[0].length) / 2);
  const y = k === 'I' ? -1 : 0;
  current = { key: k, color: def.color, glow: def.glow, mat, x, y };
  holdUsed = false;

  if (collides(current.mat, current.x, current.y)) {
    triggerGameOver();
  }
  drawPreview(nextCtx, nextCanvas, nextKey);
  drawPreview(holdCtx, holdCanvas, holdKey);
}

function collides(mat, px, py) {
  for (let r = 0; r < mat.length; r++) {
    for (let c = 0; c < mat[r].length; c++) {
      if (!mat[r][c]) continue;
      const nx = px + c;
      const ny = py + r;
      if (nx < 0 || nx >= COLS || ny >= ROWS) return true;
      if (ny >= 0 && board[ny][nx]) return true;
    }
  }
  return false;
}

function rotateMatCW(mat) {
  const n = mat.length;
  const out = Array.from({ length: n }, () => Array(n).fill(0));
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      out[c][n - 1 - r] = mat[r][c];
    }
  }
  return out;
}

function tryMove(dx, dy) {
  if (!current || paused || gameOver) return false;
  if (!collides(current.mat, current.x + dx, current.y + dy)) {
    current.x += dx;
    current.y += dy;
    if (dx !== 0) sfx.click();
    return true;
  }
  return false;
}

function tryRotate() {
  if (!current || paused || gameOver || current.key === 'O') return false;
  const rot = rotateMatCW(current.mat);
  const kicks = current.key === 'I'
    ? [[0, 0], [-1, 0], [1, 0], [-2, 0], [2, 0], [0, -1]]
    : [[0, 0], [-1, 0], [1, 0], [0, -1], [-1, -1], [1, -1]];
  for (const [kx, ky] of kicks) {
    if (!collides(rot, current.x + kx, current.y + ky)) {
      current.mat = rot;
      current.x += kx;
      current.y += ky;
      sfx.click();
      return true;
    }
  }
  return false;
}

function holdPiece() {
  if (!current || paused || gameOver || holdUsed) return;
  sfx.equip();
  const prevHold = holdKey;
  holdKey = current.key;
  if (prevHold) {
    spawnPiece(prevHold);
  } else {
    spawnPiece();
  }
  holdUsed = true;
  drawPreview(holdCtx, holdCanvas, holdKey);
}

function getGhostY() {
  if (!current) return 0;
  let gy = current.y;
  while (!collides(current.mat, current.x, gy + 1)) gy++;
  return gy;
}

function hardDrop() {
  if (!current || paused || gameOver) return;
  const gy = getGhostY();
  const dist = Math.max(0, gy - current.y);
  current.y = gy;
  score += dist * 2;
  shake = Math.min(7, shake + 3.2);
  sfx.place();
  haptic(10);
  lockPiece();
}

function spawnSparks(rowY, color, count = 18) {
  for (let i = 0; i < count; i++) {
    particles.push({
      x: Math.random() * canvas.width,
      y: rowY * CELL + CELL * 0.5,
      vx: (Math.random() - 0.5) * 260,
      vy: -60 - Math.random() * 180,
      size: 3 + Math.random() * 4,
      color,
      life: 0.45 + Math.random() * 0.25,
      maxLife: 0.7,
    });
  }
}

function addFloater(x, y, text, color = '#fde047') {
  floaters.push({ x, y, text, color, life: 0.9, maxLife: 0.9 });
}

function lockPiece() {
  for (let r = 0; r < current.mat.length; r++) {
    for (let c = 0; c < current.mat[r].length; c++) {
      if (!current.mat[r][c]) continue;
      const ny = current.y + r;
      const nx = current.x + c;
      if (ny < 0) {
        triggerGameOver();
        return;
      }
      board[ny][nx] = { color: current.color, glow: current.glow };
    }
  }

  // Check full lines
  const cleared = [];
  for (let r = ROWS - 1; r >= 0; r--) {
    if (board[r].every((cell) => cell !== null)) {
      cleared.push(r);
    }
  }

  if (cleared.length > 0) {
    clearFlashRows = [...cleared];
    clearFlashT = 0.14;
    for (const r of cleared) {
      spawnSparks(r, cleared.length === 4 ? '#facc15' : '#38bdf8', 20);
      board.splice(r, 1);
    }
    while (board.length < ROWS) {
      board.unshift(Array(COLS).fill(null));
    }

    combo += 1;
    const basePts = [0, 100, 300, 500, 800][cleared.length] || 800;
    const gained = basePts * level + (combo > 1 ? combo * 50 : 0);
    score += gained;
    lines += cleared.length;

    const dbEarned = (cleared.length === 4 ? 10 : cleared.length * 2) + (combo >= 3 ? 3 : 0);
    sessionCoins += dbEarned;
    addCoins(session.username, dbEarned);
    updateChallengeProgress(session.username, 'coins', dbEarned);

    const midRow = cleared[Math.floor(cleared.length / 2)];
    const label = cleared.length === 4
      ? `TETRIS! +${gained}`
      : combo > 1
        ? `${cleared.length}x COMBO x${combo}!`
        : `+${gained}`;
    addFloater(canvas.width * 0.5, midRow * CELL, label, cleared.length === 4 ? '#facc15' : '#4ade80');

    if (cleared.length === 4) {
      sfx.win();
      shake = 8 * getJuiceMultiplier();
      hapticPattern('win');
      flashEdgeVignette('combo', 0.85);
      burstConfetti(canvas, { count: 20, spread: 120 });
    } else {
      sfx.coin(Math.min(8, combo));
      shake = Math.min(6, shake + cleared.length * 1.8) * getJuiceMultiplier();
      hapticPattern(combo >= 3 ? 'combo' : 'collect');
      if (combo >= 3) flashEdgeVignette('combo', 0.45);
    }

    const nextLvl = Math.floor(lines / 10) + 1;
    if (nextLvl > level) {
      level = nextLvl;
      const xpRes = awardXp(session.username, 20);
      sfx.win();
      if (xpRes?.leveledUp) sfx.levelUp();
      burstConfetti(elLevel, { count: 22, spread: 110 });
      addFloater(canvas.width * 0.5, canvas.height * 0.35, `LEVEL UP! Lv.${level}`, '#38bdf8');
    }
  } else {
    combo = 0;
  }

  updateHud();
  spawnPiece();
}

function triggerGameOver() {
  gameOver = true;
  sfx.oof();
  hapticPattern('crash');
  flashEdgeVignette('danger', 0.85);
  completeStarterStep(session.username, 'play_game');
  const runXp = Math.max(10, Math.min(80, Math.floor(score / 150)));
  const xpRes = awardXp(session.username, runXp);
  if (xpRes?.leveledUp) sfx.levelUp();
  checkAutoBadges(session.username, { score, coins: sessionCoins });
  submitLeaderboardScore('tetris', score, null, session);

  const isNewBest = score > bestScore && score > 0;
  if (isNewBest) {
    bestScore = score;
    try { localStorage.setItem(bestKey, String(bestScore)); } catch { /* storage blocked */ }
    burstConfetti(modal, { count: 28, spread: 150 });
  }

  if (elFinalScore) {
    elFinalScore.textContent = `Score: ${score.toLocaleString()} (Best: ${bestScore.toLocaleString()}) • ${lines} Lines`;
  }
  if (elFinalReward) {
    elFinalReward.textContent = `+${sessionCoins} DashBitz • +${runXp} XP${isNewBest ? ' • 🏆 NEW BEST!' : ''}`;
  }
  if (modal) modal.hidden = false;
}

function updateHud() {
  if (elScore) elScore.textContent = score.toLocaleString();
  if (elLines) elLines.textContent = String(lines);
  if (elLevel) elLevel.textContent = String(level);
  if (elCoins) elCoins.textContent = `+${sessionCoins} DB`;
}

function resetGame() {
  board = createEmptyBoard();
  bag = [];
  nextKey = null;
  holdKey = null;
  holdUsed = false;
  score = 0;
  lines = 0;
  level = 1;
  sessionCoins = 0;
  combo = 0;
  paused = false;
  gameOver = false;
  dropAcc = 0;
  shake = 0;
  particles.length = 0;
  floaters.length = 0;
  if (btnPause) btnPause.textContent = '⏸ Pause';
  if (modal) modal.hidden = true;
  sfx.unlock();
  sfx.click();
  spawnPiece();
  updateHud();
}

function togglePause() {
  if (gameOver) return;
  paused = !paused;
  sfx.click();
  if (btnPause) btnPause.textContent = paused ? '▶ Resume' : '⏸ Pause';
}

function drawCell(targetCtx, x, y, size, color, glow, alpha = 1) {
  targetCtx.save();
  targetCtx.globalAlpha = alpha;
  targetCtx.fillStyle = color;
  targetCtx.fillRect(x + 1, y + 1, size - 2, size - 2);
  // Top specular highlight
  targetCtx.fillStyle = glow || 'rgba(255,255,255,0.35)';
  targetCtx.fillRect(x + 2, y + 2, size - 4, 4);
  // Bottom bevel
  targetCtx.fillStyle = 'rgba(15,23,42,0.35)';
  targetCtx.fillRect(x + 2, y + size - 5, size - 4, 3);
  targetCtx.restore();
}

function drawPreview(targetCtx, targetCanvas, key) {
  if (!targetCtx || !targetCanvas) return;
  targetCtx.clearRect(0, 0, targetCanvas.width, targetCanvas.height);
  targetCtx.fillStyle = '#0f172a';
  targetCtx.fillRect(0, 0, targetCanvas.width, targetCanvas.height);
  if (!key || !SHAPES[key]) return;

  const def = SHAPES[key];
  const mat = def.mat;
  const sz = Math.floor(Math.min(targetCanvas.width, targetCanvas.height) / 5);
  const offX = Math.floor((targetCanvas.width - mat[0].length * sz) / 2);
  const offY = Math.floor((targetCanvas.height - mat.length * sz) / 2);

  for (let r = 0; r < mat.length; r++) {
    for (let c = 0; c < mat[r].length; c++) {
      if (mat[r][c]) {
        drawCell(targetCtx, offX + c * sz, offY + r * sz, sz, def.color, def.glow, 1);
      }
    }
  }
}

function render(dt) {
  ctx.save();
  if (shake > 0.2) {
    ctx.translate((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake);
    shake *= Math.pow(0.02, dt);
  } else {
    shake = 0;
  }

  // Board background + subtle grid
  ctx.fillStyle = '#090d1a';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.08)';
  ctx.lineWidth = 1;
  for (let c = 1; c < COLS; c++) {
    ctx.beginPath(); ctx.moveTo(c * CELL, 0); ctx.lineTo(c * CELL, canvas.height); ctx.stroke();
  }
  for (let r = 1; r < ROWS; r++) {
    ctx.beginPath(); ctx.moveTo(0, r * CELL); ctx.lineTo(canvas.width, r * CELL); ctx.stroke();
  }

  // Locked cells
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const cell = board[r][c];
      if (cell) drawCell(ctx, c * CELL, r * CELL, CELL, cell.color, cell.glow, 1);
    }
  }

  // Ghost + Active Piece
  if (current && !gameOver) {
    const gy = getGhostY();
    for (let r = 0; r < current.mat.length; r++) {
      for (let c = 0; c < current.mat[r].length; c++) {
        if (!current.mat[r][c]) continue;
        if (gy + r >= 0) {
          ctx.save();
          ctx.strokeStyle = current.color;
          ctx.globalAlpha = 0.35;
          ctx.lineWidth = 2;
          ctx.strokeRect((current.x + c) * CELL + 2, (gy + r) * CELL + 2, CELL - 4, CELL - 4);
          ctx.restore();
        }
        if (current.y + r >= 0) {
          drawCell(ctx, (current.x + c) * CELL, (current.y + r) * CELL, CELL, current.color, current.glow, 1);
        }
      }
    }
  }

  // Line-clear flash
  if (clearFlashT > 0) {
    clearFlashT -= dt;
    ctx.fillStyle = `rgba(255, 255, 255, ${Math.min(1, clearFlashT / 0.14) * 0.6})`;
    for (const r of clearFlashRows) {
      ctx.fillRect(0, r * CELL, canvas.width, CELL);
    }
  }

  // Particles
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.life -= dt;
    if (p.life <= 0) { particles.splice(i, 1); continue; }
    p.vy += 420 * dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    ctx.save();
    ctx.globalAlpha = p.life / p.maxLife;
    ctx.fillStyle = p.color;
    ctx.fillRect(p.x - p.size * 0.5, p.y - p.size * 0.5, p.size, p.size);
    ctx.restore();
  }

  // Floating combo/score popups
  for (let i = floaters.length - 1; i >= 0; i--) {
    const f = floaters[i];
    f.life -= dt;
    if (f.life <= 0) { floaters.splice(i, 1); continue; }
    f.y -= 36 * dt;
    ctx.save();
    ctx.globalAlpha = Math.min(1, f.life / f.maxLife);
    ctx.font = 'bold 18px Fredoka, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, f.x, f.y);
    ctx.restore();
  }

  if (paused && !gameOver) {
    ctx.fillStyle = 'rgba(2, 6, 23, 0.68)';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 30px Fredoka, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('PAUSED', canvas.width / 2, canvas.height / 2);
  }

  ctx.restore();
}

// Controls
window.addEventListener('keydown', (e) => {
  if (['ArrowLeft', 'ArrowRight', 'ArrowDown', 'ArrowUp', 'Space'].includes(e.code)) {
    e.preventDefault();
  }
  sfx.unlock();
  if (e.code === 'KeyM') {
    const muted = sfx.toggleMute();
    const bm = document.getElementById('btn-mute');
    if (bm) bm.textContent = muted ? '🔇' : '🔊';
    addFloater(canvas.width * 0.5, canvas.height * 0.25, muted ? '🔇 MUTED' : '🔊 SOUND ON', '#f8fafc');
    return;
  }
  if (e.code === 'KeyP' || e.code === 'Escape') { togglePause(); return; }
  if (paused || gameOver) return;
  if (e.code === 'ArrowLeft' || e.code === 'KeyA') tryMove(-1, 0);
  else if (e.code === 'ArrowRight' || e.code === 'KeyD') tryMove(1, 0);
  else if (e.code === 'ArrowDown' || e.code === 'KeyS') {
    if (tryMove(0, 1)) score += 1;
    updateHud();
  } else if (e.code === 'ArrowUp' || e.code === 'KeyW' || e.code === 'KeyX') tryRotate();
  else if (e.code === 'Space') hardDrop();
  else if (e.code === 'KeyC' || e.code === 'ShiftLeft') holdPiece();
});

const bindBtn = (id, fn) => {
  const el = document.getElementById(id);
  if (el) el.addEventListener('click', () => { sfx.unlock(); fn(); });
};
const btnMute = document.getElementById('btn-mute');
if (btnMute) {
  btnMute.textContent = sfx.muted ? '🔇' : '🔊';
  btnMute.addEventListener('click', () => {
    const m = sfx.toggleMute();
    btnMute.textContent = m ? '🔇' : '🔊';
  });
}
bindBtn('btn-home', () => { location.href = 'home.html'; });
bindBtn('btn-pause', togglePause);
bindBtn('btn-hold', holdPiece);
bindBtn('btn-left', () => tryMove(-1, 0));
bindBtn('btn-right', () => tryMove(1, 0));
bindBtn('btn-down', () => { if (tryMove(0, 1)) { score += 1; updateHud(); } });
bindBtn('btn-rotate', tryRotate);
bindBtn('btn-drop', hardDrop);
bindBtn('btn-restart', resetGame);

window.addEventListener('blur', () => { if (!paused && !gameOver) togglePause(); });
document.addEventListener('visibilitychange', () => { if (document.hidden && !paused && !gameOver) togglePause(); });

resetGame();

let last = performance.now();
function loop(now) {
  requestAnimationFrame(loop);
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;

  if (!paused && !gameOver && current) {
    const interval = Math.max(0.09, 0.72 - (level - 1) * 0.06);
    dropAcc += dt;
    if (dropAcc >= interval) {
      dropAcc = 0;
      if (!tryMove(0, 1)) {
        lockPiece();
      }
    }
  }

  render(dt);
}
requestAnimationFrame(loop);
