// DashBlox Star Invaders — Arcade-Authentic Space Invaders with Destructible Bunkers, UFO Power-Ups & Boss Motherships.
import {
  requireSession,
  recordWorldPlayed,
  addCoins,
  awardXp,
  checkAutoBadges,
  updateChallengeProgress,
  completeStarterStep,
} from '../auth.js';
import { submitLeaderboardScore } from '../supabase.js';
import { sfx, hapticPattern } from '../core/audio.js';
import { flashEdgeVignette, burstConfetti, resizeCanvas2D } from '../core/vfx2d.js';
import { getJuiceMultiplier, prefersReducedMotion } from '../settings.js';
import { isTouchDevice, createActionButtons } from '../core/touch.js';
import { invadersAudio } from './audio.js';

const session = requireSession();
if (!session) {
  throw new Error('Session required');
}
recordWorldPlayed(session.username, 'invaders', 'Star Invaders', 'invaders.html');

// Logical canvas dimensions (scaled HiDPI via resizeCanvas2D)
const W = 540;
const H = 680;
const PLAYER_Y = H - 48;
const BUNKER_Y = H - 122;
const DEFENSE_LINE_Y = H - 24;

const canvas = document.getElementById('invaders-canvas');
const ctx = canvas.getContext('2d');
resizeCanvas2D(canvas, W, H, 2);

window.addEventListener('resize', () => {
  resizeCanvas2D(canvas, W, H, 2);
});

const bestKey = `bv_invaders_best_${session.username}`;
let highScore = Number(localStorage.getItem(bestKey)) || 0;

// DOM refs
const elScore = document.getElementById('hud-score');
const elBest = document.getElementById('hud-best');
const elWave = document.getElementById('hud-wave');
const elLives = document.getElementById('hud-lives');
const elCoins = document.getElementById('hud-coins');
const elPills = document.getElementById('powerup-pills');

const startOverlay = document.getElementById('start-overlay');
const pauseOverlay = document.getElementById('pause-overlay');
const gameOverOverlay = document.getElementById('gameover-overlay');
const goNewBest = document.getElementById('go-new-best');
const goReason = document.getElementById('go-reason');
const goScoreVal = document.getElementById('go-score-val');
const goBestVal = document.getElementById('go-best-val');
const goWaveVal = document.getElementById('go-wave-val');
const goCoinsVal = document.getElementById('go-coins-val');
const goXpVal = document.getElementById('go-xp-val');

// Classic 2-frame pixel-art alien bitmaps (1 = filled pixel)
const SPRITES = {
  squid: [
    [
      '00011000',
      '00111100',
      '01111110',
      '11011011',
      '11111111',
      '00100100',
      '01011010',
      '10100101',
    ],
    [
      '00011000',
      '00111100',
      '01111110',
      '11011011',
      '11111111',
      '01011010',
      '10000001',
      '01000010',
    ],
  ],
  crab: [
    [
      '00100000100',
      '00010001000',
      '00111111100',
      '01101110110',
      '11111111111',
      '10111111101',
      '10100000101',
      '00011011000',
    ],
    [
      '00100000100',
      '10010001001',
      '10111111101',
      '11101110111',
      '11111111111',
      '01111111110',
      '00100000100',
      '01000000010',
    ],
  ],
  octopus: [
    [
      '000011110000',
      '011111111110',
      '111111111111',
      '111001100111',
      '111111111111',
      '000110011000',
      '001101101100',
      '110000000011',
    ],
    [
      '000011110000',
      '011111111110',
      '111111111111',
      '111001100111',
      '111111111111',
      '001110011100',
      '011001100110',
      '001100001100',
    ],
  ],
  ufo: [
    '0000011111100000',
    '0001111111111000',
    '0011111111111100',
    '0110110110110110',
    '1111111111111111',
    '0011100110011100',
    '0001000000001000',
  ],
};

// Destructible bunker template (18x12 cells, 3px each = 54x36 logical px)
const BUNKER_TEMPLATE = [
  '000111111111111000',
  '001111111111111100',
  '011111111111111110',
  '111111111111111111',
  '111111111111111111',
  '111111111111111111',
  '111111111111111111',
  '111111111111111111',
  '111111000000111111',
  '111110000000011111',
  '111100000000001111',
  '111100000000001111',
];
const BUNKER_CELL = 3;
const BUNKER_COLS = BUNKER_TEMPLATE[0].length;
const BUNKER_ROWS = BUNKER_TEMPLATE.length;
const BUNKER_W = BUNKER_COLS * BUNKER_CELL;
const BUNKER_H = BUNKER_ROWS * BUNKER_CELL;

const ALIEN_META = {
  squid: { tier: 2, pts: 30, color: '#f472b6', glow: 'rgba(244, 114, 182, 0.55)', px: 2.8 },
  crab: { tier: 1, pts: 20, color: '#38bdf8', glow: 'rgba(56, 189, 248, 0.5)', px: 2.5 },
  octopus: { tier: 0, pts: 10, color: '#4ade80', glow: 'rgba(74, 222, 128, 0.45)', px: 2.4 },
};

const POWERUP_META = {
  twin: { label: 'TWIN', icon: '⚡', color: '#38bdf8', duration: 10 },
  rapid: { label: 'RAPID', icon: '🔥', color: '#fb923c', duration: 9 },
  pierce: { label: 'PIERCE', icon: '💠', color: '#e879f9', duration: 8 },
  shield: { label: 'SHIELD', icon: '🛡️', color: '#4ade80', duration: 0 },
};
const POWERUP_KINDS = ['twin', 'rapid', 'pierce', 'shield'];
const UFO_SCORE_TABLE = [50, 100, 150, 200, 300];

// Parallax neon starfield
const stars = Array.from({ length: 85 }, () => {
  const layer = Math.random();
  return {
    x: Math.random() * W,
    y: Math.random() * H,
    size: layer > 0.8 ? 2.2 : layer > 0.4 ? 1.5 : 1.0,
    speed: 12 + layer * 48,
    alpha: 0.25 + layer * 0.65,
    color: layer > 0.85 ? '#38bdf8' : layer > 0.7 ? '#f472b6' : layer > 0.55 ? '#fde047' : '#e2e8f0',
  };
});

// Game State
const state = {
  phase: 'start', // 'start' | 'playing' | 'paused' | 'gameover'
  score: 0,
  runBest: false,
  dashBitz: 0,
  wave: 1,
  lives: 3,
  invuln: 0,
  fireCd: 0,
  shotsFired: 0,
  combo: 0,
  comboTimer: 0,
  shake: 0,
  hitstop: 0,
  bannerText: '',
  bannerSub: '',
  bannerTimer: 0,
  bannerColor: '#38bdf8',
  waveClearDelay: 0,
  marchDir: 1,
  marchTimer: 0,
  marchFrame: 0,
  marchStepCount: 0,
  enemyFireTimer: 1.0,
  ufoTimer: 16,
  powerups: { twin: 0, rapid: 0, pierce: 0 },
  lastHudKey: '',
  lastPillKey: '',
};

const player = { x: W / 2, y: PLAYER_Y, speed: 320, width: 34 };
const aliens = [];
const bunkers = [];
const bullets = [];
const enemyBullets = [];
const drops = [];
const particles = [];
const popups = [];
let ufo = null;
let boss = null;

// Input state
const keys = new Set();
const touchInput = { left: false, right: false, fire: false, dragX: null, dragActive: false };

// Touch controls: direct canvas drag + core/touch.js Left/Right & Fire buttons
let canvasTouchId = null;
function mapClientX(clientX) {
  const rect = canvas.getBoundingClientRect();
  if (!rect.width) return W / 2;
  return ((clientX - rect.left) / rect.width) * W;
}

canvas.addEventListener('pointerdown', (e) => {
  if (e.pointerType === 'mouse' || state.phase !== 'playing') return;
  if (canvasTouchId !== null) return;
  e.preventDefault();
  canvasTouchId = e.pointerId;
  touchInput.dragActive = true;
  touchInput.dragX = mapClientX(e.clientX);
  try { canvas.setPointerCapture(e.pointerId); } catch { /* ignore */ }
  invadersAudio.unlock();
}, { passive: false });

canvas.addEventListener('pointermove', (e) => {
  if (e.pointerId !== canvasTouchId) return;
  e.preventDefault();
  touchInput.dragX = mapClientX(e.clientX);
}, { passive: false });

function endCanvasDrag(e) {
  if (e && e.pointerId !== canvasTouchId) return;
  canvasTouchId = null;
  touchInput.dragActive = false;
  touchInput.dragX = null;
}
canvas.addEventListener('pointerup', endCanvasDrag);
canvas.addEventListener('pointercancel', endCanvasDrag);
canvas.addEventListener('lostpointercapture', endCanvasDrag);

// Mount Left/Right & Fire mobile touch buttons via core/touch.js
const moveButtons = createActionButtons(
  [
    {
      id: 'left',
      icon: '◀',
      ariaLabel: 'Move Left',
      size: 58,
      onPress: () => { touchInput.left = true; invadersAudio.unlock(); },
      onRelease: () => { touchInput.left = false; },
    },
    {
      id: 'right',
      icon: '▶',
      ariaLabel: 'Move Right',
      size: 58,
      onPress: () => { touchInput.right = true; invadersAudio.unlock(); },
      onRelease: () => { touchInput.right = false; },
    },
  ],
  { side: 'left', bottom: 'calc(12px + env(safe-area-inset-bottom, 0px))', gap: 10, zIndex: 18 },
);

const fireButtons = createActionButtons(
  [
    {
      id: 'fire',
      icon: '🔥',
      label: 'FIRE',
      ariaLabel: 'Fire Laser',
      variant: 'danger',
      size: 64,
      onPress: () => { touchInput.fire = true; invadersAudio.unlock(); },
      onRelease: () => { touchInput.fire = false; },
    },
  ],
  { side: 'right', bottom: 'calc(12px + env(safe-area-inset-bottom, 0px))', zIndex: 18 },
);

function syncTouchControlsVisibility() {
  const show = state.phase === 'playing' && isTouchDevice();
  moveButtons.setVisible(show);
  fireButtons.setVisible(show);
}
syncTouchControlsVisibility();

// Helpers: VFX
function addShake(amount) {
  const mult = getJuiceMultiplier();
  if (mult <= 0) return;
  state.shake = Math.max(state.shake, amount * mult);
}

function addHitstop(sec) {
  if (prefersReducedMotion()) return;
  const mult = getJuiceMultiplier();
  if (mult <= 0) return;
  state.hitstop = Math.max(state.hitstop, sec * Math.min(1.2, mult));
}

function spawnParticles(x, y, color, count = 14, speed = 175, ring = true) {
  const mult = prefersReducedMotion() ? 0.35 : Math.max(0.5, getJuiceMultiplier());
  const n = Math.max(3, Math.round(count * mult));
  for (let i = 0; i < n; i++) {
    if (particles.length >= 220) particles.shift();
    const ang = Math.random() * Math.PI * 2;
    const spd = (0.28 + Math.random() * 0.92) * speed;
    const life = 0.28 + Math.random() * 0.32;
    particles.push({
      x,
      y,
      vx: Math.cos(ang) * spd,
      vy: Math.sin(ang) * spd,
      size: 2 + Math.random() * 2.6,
      life,
      maxLife: life,
      color,
      ring: false,
    });
  }
  if (ring && !prefersReducedMotion()) {
    if (particles.length >= 220) particles.shift();
    particles.push({
      x,
      y,
      r: 4,
      maxR: 28 + Math.min(26, count),
      life: 0.26,
      maxLife: 0.26,
      color,
      ring: true,
    });
  }
}

function addPopup(x, y, text, color = '#fde047', scale = 1) {
  if (popups.length >= 28) popups.shift();
  popups.push({ x, y, text, color, scale, life: 0.85, maxLife: 0.85 });
}

function showBanner(text, sub = '', color = '#38bdf8', dur = 2.0) {
  state.bannerText = text;
  state.bannerSub = sub;
  state.bannerColor = color;
  state.bannerTimer = dur;
}

// Destructible Neon Bunkers
function buildBunkers(partialRepair = false) {
  if (!partialRepair || bunkers.length === 0) {
    bunkers.length = 0;
    const count = 4;
    const margin = 52;
    const span = W - margin * 2 - BUNKER_W;
    for (let i = 0; i < count; i++) {
      const bx = Math.round(margin + (span / (count - 1)) * i);
      const grid = BUNKER_TEMPLATE.map((row) => row.split('').map((ch) => (ch === '1' ? 1 : 0)));
      bunkers.push({ x: bx, y: BUNKER_Y, grid });
    }
    return;
  }
  // Lightly reinforce between waves (restore ~35% of missing cells)
  for (const b of bunkers) {
    for (let r = 0; r < BUNKER_ROWS; r++) {
      for (let c = 0; c < BUNKER_COLS; c++) {
        if (BUNKER_TEMPLATE[r][c] === '1' && b.grid[r][c] === 0 && Math.random() < 0.35) {
          b.grid[r][c] = 1;
        }
      }
    }
  }
}

function erodeBunkerAt(bunker, worldX, worldY, radiusCells = 2.2) {
  const localC = Math.floor((worldX - bunker.x) / BUNKER_CELL);
  const localR = Math.floor((worldY - bunker.y) / BUNKER_CELL);
  if (localC < -1 || localC > BUNKER_COLS || localR < -1 || localR > BUNKER_ROWS) return false;

  // Check if at least one solid cell is touched near the point
  let hitCell = false;
  for (let dr = -1; dr <= 1 && !hitCell; dr++) {
    for (let dc = -1; dc <= 1 && !hitCell; dc++) {
      const r = localR + dr;
      const c = localC + dc;
      if (r >= 0 && r < BUNKER_ROWS && c >= 0 && c < BUNKER_COLS && bunker.grid[r][c] === 1) {
        hitCell = true;
      }
    }
  }
  if (!hitCell) return false;

  const rCeil = Math.ceil(radiusCells);
  for (let dr = -rCeil; dr <= rCeil; dr++) {
    for (let dc = -rCeil; dc <= rCeil; dc++) {
      const r = localR + dr;
      const c = localC + dc;
      if (r < 0 || r >= BUNKER_ROWS || c < 0 || c >= BUNKER_COLS) continue;
      const d = Math.hypot(dr, dc);
      if (d <= radiusCells * 0.72 || (d <= radiusCells && Math.random() < 0.75)) {
        bunker.grid[r][c] = 0;
      }
    }
  }
  invadersAudio.bunkerChip();
  spawnParticles(worldX, worldY, '#22d3ee', 6, 95, false);
  return true;
}

function checkBulletVsBunkers(x, y, radiusCells = 2.1) {
  for (const b of bunkers) {
    if (x >= b.x - 4 && x <= b.x + BUNKER_W + 4 && y >= b.y - 4 && y <= b.y + BUNKER_H + 4) {
      if (erodeBunkerAt(b, x, y, radiusCells)) return true;
    }
  }
  return false;
}

// Wave & Boss Spawning
function isBossWave(wave) {
  return wave > 0 && wave % 5 === 0;
}

function spawnWave(wave) {
  aliens.length = 0;
  bullets.length = 0;
  enemyBullets.length = 0;
  drops.length = 0;
  ufo = null;
  boss = null;
  state.marchDir = 1;
  state.marchFrame = 0;
  state.marchTimer = 0.6;
  state.enemyFireTimer = Math.max(0.45, 1.15 - wave * 0.05);
  state.ufoTimer = 14 + Math.random() * 8;
  state.waveClearDelay = 0;

  if (isBossWave(wave)) {
    const tier = Math.floor(wave / 5);
    const maxHp = 24 + tier * 14;
    boss = {
      x: W / 2,
      y: 108,
      w: 118,
      h: 46,
      vx: 95 + tier * 18,
      hp: maxHp,
      maxHp,
      tier,
      fireCd: 1.8,
      chargeTimer: 0,
      hitFlash: 0,
    };
    // Vanguard escort: 2 rows of 9 aliens below the mothership
    const cols = 9;
    const gapX = 44;
    const startX = (W - (cols - 1) * gapX) / 2;
    for (let r = 0; r < 2; r++) {
      const type = r === 0 ? 'squid' : 'crab';
      for (let c = 0; c < cols; c++) {
        aliens.push({
          type,
          row: r,
          col: c,
          x: startX + c * gapX,
          y: 178 + r * 36,
          w: 28,
          h: 22,
          alive: true,
        });
      }
    }
    invadersAudio.bossWarning();
    flashEdgeVignette('danger', 0.7);
    showBanner(`BOSS WAVE ${wave}`, `MOTHERSHIP MK-${tier} DETECTED`, '#f43f5e', 2.6);
    return;
  }

  // Classic 5x11 marching alien formation
  const cols = 11;
  const rows = 5;
  const gapX = 38;
  const gapY = 34;
  const startX = (W - (cols - 1) * gapX) / 2;
  const startY = Math.min(148, 92 + Math.min(wave - 1, 5) * 10);

  for (let r = 0; r < rows; r++) {
    const type = r === 0 ? 'squid' : r <= 2 ? 'crab' : 'octopus';
    for (let c = 0; c < cols; c++) {
      aliens.push({
        type,
        row: r,
        col: c,
        x: startX + c * gapX,
        y: startY + r * gapY,
        w: type === 'squid' ? 24 : 28,
        h: 21,
        alive: true,
      });
    }
  }
  showBanner(`WAVE ${wave}`, wave === 1 ? 'DEFEND THE BUNKERS!' : 'ALIEN ARMADA APPROACHING', '#38bdf8', 1.9);
}

// Scoring & Economy
function awardPoints(rawPts, x, y, color = '#fde047', allowCombo = true) {
  let mult = 1;
  if (allowCombo) {
    state.combo += 1;
    state.comboTimer = 2.4;
    if (state.combo >= 12) mult = 3.0;
    else if (state.combo >= 8) mult = 2.5;
    else if (state.combo >= 5) mult = 2.0;
    else if (state.combo >= 3) mult = 1.5;
  }
  const total = Math.round(rawPts * mult);
  const prevCoinBucket = Math.floor(state.score / 350);
  state.score += total;
  const nextCoinBucket = Math.floor(state.score / 350);
  if (nextCoinBucket > prevCoinBucket) {
    const earned = (nextCoinBucket - prevCoinBucket) * 5;
    state.dashBitz += earned;
    addCoins(session.username, earned, { source: 'invaders_score' });
    updateChallengeProgress(session.username, 'coins', earned);
  }
  if (state.score > highScore) {
    highScore = state.score;
    state.runBest = true;
    try { localStorage.setItem(bestKey, String(highScore)); } catch { /* ignore */ }
  }
  const suffix = mult > 1 ? ` ×${mult}` : '';
  addPopup(x, y, `+${total}${suffix}`, color, mult >= 2 ? 1.15 : 1);
}

// Power-up drops
function spawnPowerUpDrop(x, y) {
  const kind = POWERUP_KINDS[Math.floor(Math.random() * POWERUP_KINDS.length)];
  drops.push({ x, y, vy: 118, kind, pulse: 0 });
}

function collectPowerUp(drop) {
  const meta = POWERUP_META[drop.kind];
  if (!meta) return;
  if (drop.kind === 'shield') {
    buildBunkers(false);
    state.invuln = Math.max(state.invuln, 1.5);
    invadersAudio.shieldRepair();
    addPopup(drop.x, drop.y - 10, '🛡️ BUNKERS REPAIRED!', '#4ade80', 1.15);
  } else {
    state.powerups[drop.kind] = Math.max(state.powerups[drop.kind], meta.duration);
    invadersAudio.powerUp();
    addPopup(drop.x, drop.y - 10, `${meta.icon} ${meta.label}!`, meta.color, 1.15);
  }
  spawnParticles(drop.x, drop.y, meta.color, 16, 150, true);
  flashEdgeVignette('boost', 0.65);
  hapticPattern('collect');
}

// Player Damage & Game Over
function triggerGameOver(reasonText) {
  if (state.phase === 'gameover') return;
  state.phase = 'gameover';
  keys.clear();
  endCanvasDrag();
  touchInput.left = false;
  touchInput.right = false;
  touchInput.fire = false;
  syncTouchControlsVisibility();

  // Platform progression & leaderboard
  const runXp = Math.max(15, Math.min(120, Math.floor(state.score / 45) + state.wave * 6));
  const xpRes = awardXp(session.username, runXp);
  if (xpRes?.leveledUp) sfx.levelUp();
  completeStarterStep(session.username, 'play_game');
  checkAutoBadges(session.username, {
    score: state.score,
    coins: state.dashBitz,
    firstWin: state.wave >= 3,
  });
  submitLeaderboardScore('invaders', state.score, null, {
    username: session.username,
    displayName: session.displayName,
    avatarColor: session.avatarColor,
  });

  goReason.textContent = reasonText;
  goScoreVal.textContent = state.score.toLocaleString();
  goBestVal.textContent = highScore.toLocaleString();
  goWaveVal.textContent = String(state.wave);
  goCoinsVal.textContent = `+${state.dashBitz}`;
  goXpVal.textContent = `+${runXp} XP${xpRes?.leveledUp ? ` • LV ${xpRes.level}!` : ''}`;
  goNewBest.hidden = !state.runBest || state.score <= 0;
  gameOverOverlay.hidden = false;
  if (state.runBest && state.score > 0) {
    burstConfetti(goNewBest, { count: 24, spread: 130 });
  }
}

function hitPlayer(invasionBreach = false) {
  if (!invasionBreach && state.invuln > 0) return;
  spawnParticles(player.x, player.y, '#38bdf8', 28, 220, true);
  spawnParticles(player.x, player.y, '#f43f5e', 16, 160, false);
  invadersAudio.playerExplosion();
  addShake(11);
  addHitstop(0.08);
  flashEdgeVignette('danger', 0.9);
  hapticPattern('crash');
  state.combo = 0;
  state.comboTimer = 0;

  if (invasionBreach) {
    state.lives = 0;
    triggerGameOver('The alien armada breached the defense line!');
    return;
  }

  state.lives -= 1;
  state.invuln = 2.4;
  enemyBullets.length = 0;
  if (state.lives <= 0) {
    triggerGameOver('Your starfighter was destroyed!');
  }
}

// Pause & Game Lifecycle
function setPaused(nextPaused) {
  if (state.phase !== 'playing' && state.phase !== 'paused') return;
  const pause = !!nextPaused;
  state.phase = pause ? 'paused' : 'playing';
  pauseOverlay.hidden = !pause;
  if (pause) {
    keys.clear();
    endCanvasDrag();
    touchInput.left = false;
    touchInput.right = false;
    touchInput.fire = false;
  }
  syncTouchControlsVisibility();
}

function startGame() {
  state.phase = 'playing';
  state.score = 0;
  state.runBest = false;
  state.dashBitz = 0;
  state.wave = 1;
  state.lives = 3;
  state.invuln = 1.4;
  state.fireCd = 0;
  state.shotsFired = 0;
  state.combo = 0;
  state.comboTimer = 0;
  state.shake = 0;
  state.hitstop = 0;
  state.marchStepCount = 0;
  state.powerups = { twin: 0, rapid: 0, pierce: 0 };
  player.x = W / 2;
  particles.length = 0;
  popups.length = 0;
  keys.clear();
  endCanvasDrag();
  touchInput.left = false;
  touchInput.right = false;
  touchInput.fire = false;

  startOverlay.hidden = true;
  pauseOverlay.hidden = true;
  gameOverOverlay.hidden = true;

  buildBunkers(false);
  spawnWave(1);
  invadersAudio.unlock();
  sfx.unlock();
  sfx.click();
  syncTouchControlsVisibility();
}

// Keyboard & UI Wiring
window.addEventListener('keydown', (e) => {
  if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'Space'].includes(e.code)) {
    e.preventDefault();
  }
  keys.add(e.code);

  if (e.repeat) return;
  if (e.code === 'KeyP' || e.code === 'Escape') {
    if (state.phase === 'playing') setPaused(true);
    else if (state.phase === 'paused') setPaused(false);
  } else if (e.code === 'KeyM' && !e.ctrlKey && !e.metaKey && !e.altKey) {
    const tag = e.target?.tagName;
    if (tag !== 'INPUT' && tag !== 'TEXTAREA' && tag !== 'SELECT' && !e.target?.isContentEditable) {
      sfx.toggleMute();
    }
  } else if (e.code === 'KeyR' && state.phase === 'gameover') {
    startGame();
  } else if ((e.code === 'Space' || e.code === 'Enter') && state.phase === 'start') {
    startGame();
  }
});

window.addEventListener('keyup', (e) => {
  keys.delete(e.code);
});

window.addEventListener('blur', () => {
  keys.clear();
  endCanvasDrag();
  touchInput.left = false;
  touchInput.right = false;
  touchInput.fire = false;
  if (state.phase === 'playing') setPaused(true);
});

document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    if (state.phase === 'playing') setPaused(true);
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
  } else {
    lastTime = performance.now();
    scheduleLoop();
  }
});

document.getElementById('btn-start').addEventListener('click', startGame);
document.getElementById('btn-retry').addEventListener('click', startGame);
document.getElementById('btn-pause').addEventListener('click', () => {
  if (state.phase === 'playing') setPaused(true);
  else if (state.phase === 'paused') setPaused(false);
});
document.getElementById('btn-resume').addEventListener('click', () => setPaused(false));
document.getElementById('btn-pause-retry').addEventListener('click', startGame);
document.getElementById('btn-pause-home').addEventListener('click', () => { location.href = 'home.html'; });
document.getElementById('btn-go-home').addEventListener('click', () => { location.href = 'home.html'; });
document.getElementById('btn-leave').addEventListener('click', () => { location.href = 'home.html'; });

// Note: #btn-mute click & KeyM shortcut are wired here cleanly (shell.js syncs icon state on volume change)
const btnMute = document.getElementById('btn-mute');
if (btnMute) {
  btnMute.addEventListener('click', () => {
    sfx.toggleMute();
  });
}

// Simulation Update
function firePlayerWeapon() {
  const hasTwin = state.powerups.twin > 0;
  const hasRapid = state.powerups.rapid > 0;
  const hasPierce = state.powerups.pierce > 0;
  const maxActive = hasTwin ? 6 : hasRapid ? 5 : 3;
  if (bullets.length >= maxActive) return;

  state.fireCd = hasRapid ? 0.13 : 0.27;
  state.shotsFired += 1;

  const speed = hasRapid ? 690 : 590;
  const color = hasPierce ? '#e879f9' : hasTwin ? '#38bdf8' : hasRapid ? '#fb923c' : '#7dd3fc';
  const pierce = hasPierce ? 3 : 1;

  if (hasTwin) {
    bullets.push(
      { x: player.x - 11, y: player.y - 16, vy: -speed, color, pierce, hitIds: new Set() },
      { x: player.x + 11, y: player.y - 16, vy: -speed, color, pierce, hitIds: new Set() },
    );
  } else {
    bullets.push({ x: player.x, y: player.y - 18, vy: -speed, color, pierce, hitIds: new Set() });
  }

  invadersAudio.laser(hasPierce ? 'pierce' : hasTwin ? 'twin' : hasRapid ? 'rapid' : 'normal');
}

function updatePlaying(dt) {
  // Power-up countdowns
  for (const k of ['twin', 'rapid', 'pierce']) {
    if (state.powerups[k] > 0) state.powerups[k] = Math.max(0, state.powerups[k] - dt);
  }

  state.invuln = Math.max(0, state.invuln - dt);
  state.fireCd = Math.max(0, state.fireCd - dt);
  state.bannerTimer = Math.max(0, state.bannerTimer - dt);
  if (state.comboTimer > 0) {
    state.comboTimer -= dt;
    if (state.comboTimer <= 0) state.combo = 0;
  }

  // Player movement
  const margin = 24;
  if (touchInput.dragActive && touchInput.dragX !== null) {
    const target = Math.max(margin, Math.min(W - margin, touchInput.dragX));
    player.x += (target - player.x) * Math.min(1, 22 * dt);
  } else {
    let dir = 0;
    if (keys.has('ArrowLeft') || keys.has('KeyA') || touchInput.left) dir -= 1;
    if (keys.has('ArrowRight') || keys.has('KeyD') || touchInput.right) dir += 1;
    player.x = Math.max(margin, Math.min(W - margin, player.x + dir * player.speed * dt));
  }

  // Player fire
  const wantsFire = keys.has('Space') || keys.has('KeyZ') || keys.has('ArrowUp') || keys.has('KeyW') || touchInput.fire || touchInput.dragActive;
  if (wantsFire && state.fireCd <= 0 && state.waveClearDelay <= 0) {
    firePlayerWeapon();
  }

  // Wave clear transition
  if (state.waveClearDelay > 0) {
    state.waveClearDelay -= dt;
    if (state.waveClearDelay <= 0) {
      state.wave += 1;
      buildBunkers(true);
      spawnWave(state.wave);
    }
    return;
  }

  // Mystery UFO saucer
  if (!boss) {
    if (!ufo) {
      state.ufoTimer -= dt;
      if (state.ufoTimer <= 0) {
        const fromLeft = Math.random() < 0.5;
        ufo = {
          x: fromLeft ? -36 : W + 36,
          y: 52,
          vx: fromLeft ? 118 : -118,
          w: 42,
          h: 18,
        };
      }
    } else {
      ufo.x += ufo.vx * dt;
      invadersAudio.ufoWarble();
      if (ufo.x < -54 || ufo.x > W + 54) {
        ufo = null;
        state.ufoTimer = 18 + Math.random() * 10;
      }
    }
  }

  // Boss Mothership AI
  if (boss) {
    boss.hitFlash = Math.max(0, boss.hitFlash - dt);
    boss.x += boss.vx * dt;
    if (boss.x < 78) {
      boss.x = 78;
      boss.vx = Math.abs(boss.vx);
    } else if (boss.x > W - 78) {
      boss.x = W - 78;
      boss.vx = -Math.abs(boss.vx);
    }

    if (boss.chargeTimer > 0) {
      boss.chargeTimer -= dt;
      if (boss.chargeTimer <= 0) {
        // Telegraphed spread shot (3-way or 5-way on higher tiers)
        const rays = boss.tier >= 2 ? 5 : 3;
        const spread = boss.tier >= 2 ? 0.58 : 0.42;
        const baseSpeed = 240 + boss.tier * 22;
        for (let i = 0; i < rays; i++) {
          const frac = rays === 1 ? 0 : (i / (rays - 1)) - 0.5;
          const ang = Math.PI / 2 + frac * spread;
          enemyBullets.push({
            x: boss.x + frac * 46,
            y: boss.y + 24,
            vx: Math.cos(ang) * baseSpeed,
            vy: Math.sin(ang) * baseSpeed,
            kind: 'boss',
          });
        }
        invadersAudio.laser('pierce');
        boss.fireCd = Math.max(1.3, 2.5 - boss.tier * 0.22);
      }
    } else {
      boss.fireCd -= dt;
      if (boss.fireCd <= 0) {
        boss.chargeTimer = 0.65;
      }
    }
  }

  // Classic step-based alien formation march
  const aliveAliens = aliens.filter((a) => a.alive);
  if (aliveAliens.length > 0) {
    const ratio = aliveAliens.length / 55;
    const waveSpeedup = Math.max(0.55, 1 - (state.wave - 1) * 0.055);
    const stepInterval = Math.max(0.065, (0.065 + Math.pow(ratio, 1.15) * 0.66) * waveSpeedup);
    const urgency = 1 - Math.min(1, ratio);

    state.marchTimer -= dt;
    if (state.marchTimer <= 0) {
      state.marchTimer = stepInterval;
      state.marchFrame = 1 - state.marchFrame;
      state.marchStepCount += 1;
      invadersAudio.marchStep(state.marchStepCount, urgency);

      const stepX = (10 + urgency * 7) * state.marchDir;
      let hitWall = false;
      for (const a of aliveAliens) {
        const nextX = a.x + stepX;
        if (nextX < 24 || nextX > W - 24) {
          hitWall = true;
          break;
        }
      }

      if (hitWall) {
        state.marchDir *= -1;
        const dropY = 18;
        for (const a of aliveAliens) {
          a.y += dropY;
          // Carve through bunkers if aliens march into them
          for (const b of bunkers) {
            if (a.y + a.h * 0.5 >= b.y && a.y - a.h * 0.5 <= b.y + BUNKER_H &&
                a.x + a.w * 0.5 >= b.x && a.x - a.w * 0.5 <= b.x + BUNKER_W) {
              erodeBunkerAt(b, a.x, a.y + 8, 3.2);
            }
          }
          if (a.y + a.h * 0.5 >= PLAYER_Y - 12) {
            hitPlayer(true);
            return;
          }
        }
      } else {
        for (const a of aliveAliens) {
          a.x += stepX;
        }
      }
    }

    // Enemy plasma bolts from bottom-most alien in each column
    state.enemyFireTimer -= dt;
    if (state.enemyFireTimer <= 0 && enemyBullets.length < Math.min(9, 4 + Math.floor(state.wave / 2))) {
      state.enemyFireTimer = Math.max(0.32, (1.15 - state.wave * 0.07) * (0.6 + Math.random() * 0.7));
      const bottomByCol = new Map();
      for (const a of aliveAliens) {
        const cur = bottomByCol.get(a.col);
        if (!cur || a.row > cur.row) bottomByCol.set(a.col, a);
      }
      const shooters = [...bottomByCol.values()];
      if (shooters.length > 0) {
        // 35% chance to pick the column closest to the player for tension
        let shooter;
        if (Math.random() < 0.35) {
          shooter = shooters.reduce((best, cur) =>
            Math.abs(cur.x - player.x) < Math.abs(best.x - player.x) ? cur : best,
          );
        } else {
          shooter = shooters[Math.floor(Math.random() * shooters.length)];
        }
        const boltSpeed = 215 + Math.min(130, state.wave * 14);
        const aimed = shooter.type === 'squid' && Math.random() < 0.45;
        let vx = 0;
        let vy = boltSpeed;
        if (aimed) {
          const ang = Math.atan2(player.y - shooter.y, player.x - shooter.x);
          vx = Math.cos(ang) * boltSpeed * 0.65;
          vy = Math.max(boltSpeed * 0.85, Math.sin(ang) * boltSpeed);
        }
        enemyBullets.push({
          x: shooter.x,
          y: shooter.y + 12,
          vx,
          vy,
          kind: shooter.type === 'crab' ? 'zigzag' : 'plasma',
          phase: Math.random() * Math.PI * 2,
        });
      }
    }
  }

  // Update Player Bullets
  for (let i = bullets.length - 1; i >= 0; i--) {
    const b = bullets[i];
    b.y += b.vy * dt;
    if (b.y < 14) {
      bullets.splice(i, 1);
      continue;
    }

    // vs Bunkers
    if (checkBulletVsBunkers(b.x, b.y, 1.85)) {
      bullets.splice(i, 1);
      continue;
    }

    // vs UFO
    if (ufo && Math.abs(b.x - ufo.x) < ufo.w * 0.55 && Math.abs(b.y - ufo.y) < ufo.h * 0.65) {
      const pts = UFO_SCORE_TABLE[state.shotsFired % UFO_SCORE_TABLE.length];
      awardPoints(pts, ufo.x, ufo.y, '#facc15', false);
      spawnParticles(ufo.x, ufo.y, '#facc15', 24, 210, true);
      spawnPowerUpDrop(ufo.x, ufo.y + 8);
      invadersAudio.ufoHit();
      addShake(5.5);
      addHitstop(0.045);
      flashEdgeVignette('combo', 0.6);
      hapticPattern('combo');
      ufo = null;
      state.ufoTimer = 20 + Math.random() * 10;
      bullets.splice(i, 1);
      continue;
    }

    // vs Boss Mothership
    if (boss && Math.abs(b.x - boss.x) < boss.w * 0.52 && Math.abs(b.y - boss.y) < boss.h * 0.55) {
      boss.hp -= b.pierce > 1 ? 2 : 1;
      boss.hitFlash = 0.1;
      spawnParticles(b.x, b.y, '#f43f5e', 8, 130, false);
      bullets.splice(i, 1);
      if (boss.hp <= 0) {
        const bonusPts = 1000 + boss.tier * 250;
        awardPoints(bonusPts, boss.x, boss.y, '#facc15', false);
        const bossCoins = 25;
        state.dashBitz += bossCoins;
        addCoins(session.username, bossCoins, { source: 'invaders_boss' });
        updateChallengeProgress(session.username, 'coins', bossCoins);
        spawnParticles(boss.x, boss.y, '#f43f5e', 34, 260, true);
        spawnParticles(boss.x, boss.y, '#facc15', 24, 220, true);
        spawnPowerUpDrop(boss.x, boss.y + 10);
        invadersAudio.bossHit(true);
        addShake(12);
        addHitstop(0.09);
        flashEdgeVignette('win', 0.85);
        burstConfetti(null, { count: 28, spread: 160 });
        hapticPattern('win');
        addPopup(boss.x, boss.y - 24, `+${bossCoins} DB BOSS BONUS!`, '#4ade80', 1.2);
        boss = null;
      } else {
        invadersAudio.bossHit(false);
        addShake(2.2);
      }
      continue;
    }

    // vs Aliens
    let consumed = false;
    for (let ai = 0; ai < aliens.length; ai++) {
      const a = aliens[ai];
      if (!a.alive || b.hitIds.has(ai)) continue;
      if (Math.abs(b.x - a.x) < a.w * 0.55 && Math.abs(b.y - a.y) < a.h * 0.58) {
        a.alive = false;
        b.hitIds.add(ai);
        const meta = ALIEN_META[a.type];
        awardPoints(meta.pts, a.x, a.y - 6, meta.color, true);
        spawnParticles(a.x, a.y, meta.color, 13, 165, true);
        invadersAudio.alienPop(meta.tier);
        addShake(meta.tier === 2 ? 2.8 : 1.6);
        if (state.combo > 0 && state.combo % 6 === 0) {
          flashEdgeVignette('combo', 0.45);
          hapticPattern('combo');
        }
        b.pierce -= 1;
        if (b.pierce <= 0) {
          consumed = true;
          break;
        }
      }
    }
    if (consumed) bullets.splice(i, 1);
  }

  // Update Enemy Bullets
  for (let i = enemyBullets.length - 1; i >= 0; i--) {
    const eb = enemyBullets[i];
    eb.x += eb.vx * dt;
    eb.y += eb.vy * dt;
    if (eb.kind === 'zigzag') {
      eb.phase += dt * 16;
    }
    if (eb.y > DEFENSE_LINE_Y || eb.x < -12 || eb.x > W + 12) {
      enemyBullets.splice(i, 1);
      continue;
    }

    // vs Bunkers
    if (checkBulletVsBunkers(eb.x, eb.y, eb.kind === 'boss' ? 2.6 : 2.2)) {
      enemyBullets.splice(i, 1);
      continue;
    }

    // vs Player
    if (Math.abs(eb.x - player.x) < 17 && Math.abs(eb.y - player.y) < 14) {
      enemyBullets.splice(i, 1);
      hitPlayer(false);
      if (state.phase !== 'playing') return;
    }
  }

  // Update Power-Up Drops
  for (let i = drops.length - 1; i >= 0; i--) {
    const d = drops[i];
    d.y += d.vy * dt;
    d.pulse += dt * 7;
    if (Math.abs(d.x - player.x) < 24 && Math.abs(d.y - player.y) < 22) {
      collectPowerUp(d);
      drops.splice(i, 1);
      continue;
    }
    if (d.y > H + 20) {
      drops.splice(i, 1);
    }
  }

  // Check Wave Clear
  const remainingAliens = aliens.some((a) => a.alive);
  if (!remainingAliens && !boss) {
    state.waveClearDelay = 1.65;
    const waveCoins = 10 + (isBossWave(state.wave) ? 10 : 0);
    state.dashBitz += waveCoins;
    addCoins(session.username, waveCoins, { source: 'invaders_wave' });
    updateChallengeProgress(session.username, 'coins', waveCoins);
    const xpRes = awardXp(session.username, 25);
    if (xpRes?.leveledUp) sfx.levelUp();
    invadersAudio.waveClear();
    flashEdgeVignette('win', 0.72);
    hapticPattern('win');
    showBanner(`WAVE ${state.wave} CLEARED!`, `+${waveCoins} DASHBITZ`, '#4ade80', 1.6);
  }
}

// Rendering Helpers
function drawPixelSprite(bitmap, cx, cy, px, color) {
  const rows = bitmap.length;
  const cols = bitmap[0].length;
  const x0 = cx - (cols * px) / 2;
  const y0 = cy - (rows * px) / 2;
  ctx.fillStyle = color;
  for (let r = 0; r < rows; r++) {
    const row = bitmap[r];
    for (let c = 0; c < cols; c++) {
      if (row[c] === '1') {
        ctx.fillRect(x0 + c * px, y0 + r * px, px + 0.35, px + 0.35);
      }
    }
  }
}

function drawPlayer(t) {
  if (state.invuln > 0 && Math.floor(t * 14) % 2 === 1) return;
  const x = player.x;
  const y = player.y;
  ctx.save();
  ctx.translate(x, y);

  // Active power-up aura
  const activeColor = state.powerups.pierce > 0
    ? '#e879f9'
    : state.powerups.twin > 0
      ? '#38bdf8'
      : state.powerups.rapid > 0
        ? '#fb923c'
        : '#4ade80';

  ctx.globalAlpha = 0.22;
  ctx.fillStyle = activeColor;
  ctx.fillRect(-20, -6, 40, 17);
  ctx.globalAlpha = 1;

  // Classic arcade laser cannon silhouette (modern neon crisp)
  ctx.fillStyle = activeColor;
  ctx.fillRect(-3, -16, 6, 7);
  ctx.fillRect(-9, -9, 18, 6);
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(-17, -3, 34, 10);
  ctx.fillStyle = activeColor;
  ctx.fillRect(-15, 7, 30, 4);

  // Twin cannon wing barrels
  if (state.powerups.twin > 0) {
    ctx.fillStyle = '#7dd3fc';
    ctx.fillRect(-14, -12, 4, 9);
    ctx.fillRect(10, -12, 4, 9);
  }

  // Engine thruster pulse
  const flameH = 4 + Math.sin(t * 36) * 2.5;
  ctx.fillStyle = '#38bdf8';
  ctx.fillRect(-6, 11, 4, flameH);
  ctx.fillRect(2, 11, 4, flameH);
  ctx.restore();
}

function drawBunkers() {
  for (const b of bunkers) {
    for (let r = 0; r < BUNKER_ROWS; r++) {
      const shade = r < 4 ? '#34d399' : r < 8 ? '#22c55e' : '#16a34a';
      ctx.fillStyle = shade;
      for (let c = 0; c < BUNKER_COLS; c++) {
        if (b.grid[r][c] === 1) {
          ctx.fillRect(b.x + c * BUNKER_CELL, b.y + r * BUNKER_CELL, BUNKER_CELL, BUNKER_CELL);
        }
      }
    }
  }
}

function drawBoss(t) {
  if (!boss) return;
  ctx.save();
  ctx.translate(boss.x, boss.y);

  const flash = boss.hitFlash > 0;
  ctx.shadowColor = boss.chargeTimer > 0 ? '#facc15' : '#f43f5e';
  ctx.shadowBlur = boss.chargeTimer > 0 ? 22 : 14;

  // Hull
  ctx.fillStyle = flash ? '#ffffff' : '#be123c';
  ctx.beginPath();
  ctx.moveTo(-58, 4);
  ctx.lineTo(-42, -18);
  ctx.lineTo(42, -18);
  ctx.lineTo(58, 4);
  ctx.lineTo(44, 20);
  ctx.lineTo(-44, 20);
  ctx.closePath();
  ctx.fill();

  // Armor plates
  ctx.fillStyle = flash ? '#fde047' : '#f43f5e';
  ctx.fillRect(-36, -12, 72, 14);
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(-26, -6, 52, 10);

  // Glowing pulsing core
  const pulse = 0.65 + 0.35 * Math.sin(t * (boss.chargeTimer > 0 ? 28 : 8));
  ctx.fillStyle = boss.chargeTimer > 0 ? `rgba(250, 204, 21, ${pulse})` : `rgba(56, 189, 248, ${pulse})`;
  ctx.fillRect(-16, -4, 32, 6);

  // Turrets
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(-42, 14, 8, 9);
  ctx.fillRect(-4, 16, 8, 10);
  ctx.fillRect(34, 14, 8, 9);

  // Telegraph laser sight glow when charging spread shot
  if (boss.chargeTimer > 0) {
    ctx.strokeStyle = 'rgba(250, 204, 21, 0.55)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 22, 10 + (0.65 - boss.chargeTimer) * 24, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();

  // Boss HP bar across top
  const barW = 280;
  const barH = 10;
  const bx = (W - barW) / 2;
  const by = 20;
  const pct = Math.max(0, boss.hp / boss.maxHp);
  ctx.fillStyle = 'rgba(15, 23, 42, 0.9)';
  ctx.fillRect(bx - 2, by - 2, barW + 4, barH + 4);
  ctx.fillStyle = pct > 0.35 ? '#f43f5e' : '#facc15';
  ctx.fillRect(bx, by, barW * pct, barH);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
  ctx.lineWidth = 1;
  ctx.strokeRect(bx - 2, by - 2, barW + 4, barH + 4);
  ctx.fillStyle = '#f8fafc';
  ctx.font = '700 10px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.fillText(`MOTHERSHIP MK-${boss.tier}  ${boss.hp}/${boss.maxHp}`, W / 2, by + 23);
}

function render(dt, t) {
  ctx.save();

  // Screen shake
  if (state.shake > 0.25) {
    ctx.translate((Math.random() - 0.5) * state.shake * 2, (Math.random() - 0.5) * state.shake * 2);
    state.shake *= Math.pow(0.015, dt);
  } else {
    state.shake = 0;
  }

  // Deep space background
  ctx.fillStyle = '#030712';
  ctx.fillRect(0, 0, W, H);

  // Subtle scanline / nebula glow (cached)
  if (!render._nebulaGrad) {
    const g = ctx.createRadialGradient(W / 2, H * 0.25, 20, W / 2, H * 0.45, W * 0.8);
    g.addColorStop(0, 'rgba(30, 58, 138, 0.16)');
    g.addColorStop(1, 'rgba(3, 7, 18, 0)');
    render._nebulaGrad = g;
  }
  ctx.fillStyle = render._nebulaGrad;
  ctx.fillRect(0, 0, W, H);

  // Parallax stars
  const starMult = state.phase === 'playing' ? 1 : 0.3;
  for (const s of stars) {
    s.y += s.speed * dt * starMult;
    if (s.y > H) {
      s.y = -2;
      s.x = Math.random() * W;
    }
    ctx.globalAlpha = s.alpha;
    ctx.fillStyle = s.color;
    ctx.fillRect(s.x, s.y, s.size, s.size);
  }
  ctx.globalAlpha = 1;

  // Classic neon ground defense line
  ctx.fillStyle = 'rgba(74, 222, 128, 0.55)';
  ctx.fillRect(16, DEFENSE_LINE_Y, W - 32, 2);

  // Bunkers
  drawBunkers();

  // UFO
  if (ufo) {
    drawPixelSprite(SPRITES.ufo, ufo.x, ufo.y, 2.6, '#facc15', 'rgba(250, 204, 21, 0.7)');
  }

  // Boss Mothership
  drawBoss(t);

  // Aliens
  for (const a of aliens) {
    if (!a.alive) continue;
    const meta = ALIEN_META[a.type];
    const sprite = SPRITES[a.type][state.marchFrame];
    drawPixelSprite(sprite, a.x, a.y, meta.px, meta.color, meta.glow);
  }

  // Power-Up Capsules
  for (const d of drops) {
    const meta = POWERUP_META[d.kind];
    const r = 11 + Math.sin(d.pulse) * 1.5;
    ctx.save();
    ctx.fillStyle = 'rgba(15, 23, 42, 0.92)';
    ctx.strokeStyle = meta.color;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(d.x, d.y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.font = '13px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(meta.icon, d.x, d.y + 1);
    ctx.restore();
  }

  // Player Lasers
  for (const b of bullets) {
    const bw = b.pierce > 1 ? 5 : 3.5;
    const bh = b.pierce > 1 ? 18 : 14;
    ctx.globalAlpha = 0.28;
    ctx.fillStyle = b.color;
    ctx.fillRect(b.x - bw / 2 - 2, b.y - bh / 2 - 2, bw + 4, bh + 4);
    ctx.globalAlpha = 1;
    ctx.fillRect(b.x - bw / 2, b.y - bh / 2, bw, bh);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(b.x - 1, b.y - bh / 2 + 2, 2, bh - 4);
  }

  // Enemy Plasma Bolts
  for (const eb of enemyBullets) {
    if (eb.kind === 'boss') {
      ctx.fillStyle = 'rgba(250, 204, 21, 0.32)';
      ctx.beginPath();
      ctx.arc(eb.x, eb.y, 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#facc15';
      ctx.beginPath();
      ctx.arc(eb.x, eb.y, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(eb.x, eb.y, 2.2, 0, Math.PI * 2);
      ctx.fill();
    } else if (eb.kind === 'zigzag') {
      ctx.strokeStyle = '#fb7185';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      const zig = Math.sin(eb.phase) * 3.5;
      ctx.moveTo(eb.x - zig, eb.y - 7);
      ctx.lineTo(eb.x + zig, eb.y - 2);
      ctx.lineTo(eb.x - zig, eb.y + 3);
      ctx.lineTo(eb.x + zig, eb.y + 8);
      ctx.stroke();
    } else {
      ctx.fillStyle = 'rgba(244, 63, 94, 0.32)';
      ctx.fillRect(eb.x - 3.5, eb.y - 7.5, 7, 15);
      ctx.fillStyle = '#f43f5e';
      ctx.fillRect(eb.x - 2, eb.y - 6, 4, 12);
    }
  }

  // Player Cannon
  if (state.phase !== 'gameover') {
    drawPlayer(t);
  }

  // Particles & Shockwaves
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.life -= dt;
    if (p.life <= 0) {
      particles.splice(i, 1);
      continue;
    }
    const alpha = Math.max(0, p.life / p.maxLife);
    if (p.ring) {
      const prog = 1 - alpha;
      ctx.save();
      ctx.strokeStyle = p.color;
      ctx.lineWidth = 2;
      ctx.globalAlpha = alpha * 0.85;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r + (p.maxR - p.r) * prog, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    } else {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= Math.pow(0.18, dt);
      p.vy *= Math.pow(0.18, dt);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = p.color;
      ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
    }
  }
  ctx.globalAlpha = 1;

  // Floating Score Popups
  for (let i = popups.length - 1; i >= 0; i--) {
    const pop = popups[i];
    pop.life -= dt;
    pop.y -= 36 * dt;
    if (pop.life <= 0) {
      popups.splice(i, 1);
      continue;
    }
    ctx.save();
    ctx.globalAlpha = Math.min(1, (pop.life / pop.maxLife) * 1.4);
    ctx.font = `700 ${Math.round(13 * pop.scale)}px "JetBrains Mono", monospace`;
    ctx.fillStyle = pop.color;
    ctx.textAlign = 'center';
    ctx.fillText(pop.text, pop.x, pop.y);
    ctx.restore();
  }

  // Wave / Boss Banner
  if (state.bannerTimer > 0 && state.phase === 'playing') {
    const alpha = Math.min(1, state.bannerTimer * 1.8);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = 'rgba(7, 11, 25, 0.72)';
    ctx.fillRect(W / 2 - 170, H * 0.42 - 34, 340, 66);
    ctx.strokeStyle = state.bannerColor;
    ctx.lineWidth = 1.5;
    ctx.strokeRect(W / 2 - 170, H * 0.42 - 34, 340, 66);

    ctx.fillStyle = state.bannerColor;
    ctx.font = '700 26px Fredoka, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(state.bannerText, W / 2, H * 0.42 - 2);
    if (state.bannerSub) {
      ctx.fillStyle = '#e2e8f0';
      ctx.font = '700 12px "JetBrains Mono", monospace';
      ctx.fillText(state.bannerSub, W / 2, H * 0.42 + 20);
    }
    ctx.restore();
  }

  ctx.restore();
}

// HUD Sync (only touches DOM when values change)
function syncHud() {
  const hudKey = `${state.score}|${highScore}|${state.wave}|${state.lives}|${state.dashBitz}`;
  if (hudKey !== state.lastHudKey) {
    state.lastHudKey = hudKey;
    elScore.textContent = state.score.toLocaleString();
    elBest.textContent = highScore.toLocaleString();
    elWave.textContent = String(state.wave);
    elLives.textContent = state.lives > 0 ? '▲'.repeat(state.lives) : '—';
    elCoins.textContent = `+${state.dashBitz} DB`;
  }

  const twinSec = Math.ceil(state.powerups.twin);
  const rapidSec = Math.ceil(state.powerups.rapid);
  const pierceSec = Math.ceil(state.powerups.pierce);
  const comboMult = state.combo >= 12 ? 3 : state.combo >= 8 ? 2.5 : state.combo >= 5 ? 2 : state.combo >= 3 ? 1.5 : 1;
  const pillKey = `${twinSec}|${rapidSec}|${pierceSec}|${comboMult}`;
  if (pillKey !== state.lastPillKey) {
    state.lastPillKey = pillKey;
    const frag = document.createDocumentFragment();
    const addPill = (cls, text) => {
      const span = document.createElement('span');
      span.className = `pu-pill ${cls}`;
      span.textContent = text;
      frag.appendChild(span);
    };
    if (twinSec > 0) addPill('twin', `⚡ TWIN ${twinSec}s`);
    if (rapidSec > 0) addPill('rapid', `🔥 RAPID ${rapidSec}s`);
    if (pierceSec > 0) addPill('pierce', `💠 PIERCE ${pierceSec}s`);
    if (comboMult > 1) addPill('combo', `★ ${comboMult}× COMBO`);
    elPills.replaceChildren(frag);
  }
}

// Main RAF Loop
let rafId = 0;
let lastTime = performance.now();

function scheduleLoop() {
  if (!rafId && !document.hidden) {
    rafId = requestAnimationFrame(loop);
  }
}

function loop(now) {
  rafId = 0;
  if (document.hidden) return;
  rafId = requestAnimationFrame(loop);

  const dt = Math.min(0.05, Math.max(0, (now - lastTime) / 1000));
  lastTime = now;
  const t = now / 1000;

  if (state.phase === 'playing') {
    if (state.hitstop > 0) {
      state.hitstop = Math.max(0, state.hitstop - dt);
    } else {
      updatePlaying(dt);
    }
  }

  render(dt, t);
  syncHud();
}

// Initial preview render behind Start Overlay
buildBunkers(false);
syncHud();
scheduleLoop();
