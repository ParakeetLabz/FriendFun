// DashBlox — Regular Dave (Classic 2D Side-Scrolling Platformer)
// Everyday guy in a polo shirt, jeans & sneakers stomping spiders across 3 SMB1-inspired worlds.
import {
  requireSession,
  recordWorldPlayed,
  addCoins,
  awardXp,
  checkAutoBadges,
  updateChallengeProgress,
} from '../auth.js';
import { submitLeaderboardScore } from '../supabase.js';
import { sfx, hapticPattern, toggleMute, isMuted } from '../core/audio.js';
import { resizeCanvas2D, flashEdgeVignette, burstConfetti } from '../core/vfx2d.js';
import { getJuiceMultiplier, prefersReducedMotion } from '../settings.js';
import { createActionButtons } from '../core/touch.js';
import { LEVELS, TILE, ROWS, SOLID_TILES, buildLevelState } from './levels.js';
import { daveAudio } from './audio.js';

const session = requireSession();
if (!session) {
  throw new Error('Session required');
}
recordWorldPlayed(session.username, 'dave', 'Regular Dave', 'dave.html');

// Logical canvas dimensions (24x15 tiles at 32px = 768x480)
const W = 768;
const H = ROWS * TILE; // 480

const canvas = document.getElementById('dave-canvas');
const ctx = canvas.getContext('2d');
resizeCanvas2D(canvas, W, H, 2);

window.addEventListener('resize', () => {
  resizeCanvas2D(canvas, W, H, 2);
});

// Physics constants (authentic snappy SMB1 feel)
const GRAV_RISE = 1620;
const GRAV_FALL = 2120;
const JUMP_VY = -610;
const JUMP_SPRINT_VY = -645;
const JUMP_CUT_VY = -235;
const WALK_MAX = 218;
const SPRINT_MAX = 318;
const ACCEL_GROUND = 1550;
const ACCEL_AIR = 1050;
const DECEL_GROUND = 1650;
const SKID_DECEL = 2500;
const COYOTE_TIME = 0.09; // 90ms
const JUMP_BUFFER = 0.11; // 110ms
const STOMP_SCORES = [100, 200, 400, 800, 1000, 2000, '1UP'];

// Persistence
const bestKey = `bv_dave_best_${session.username}`;
let highScore = Number(localStorage.getItem(bestKey)) || 0;

// DOM references
const elScore = document.getElementById('hud-score');
const elCoins = document.getElementById('hud-coins');
const elWorld = document.getElementById('hud-world');
const elLives = document.getElementById('hud-lives');
const elTime = document.getElementById('hud-time');
const elPower = document.getElementById('hud-power');
const elBest = document.getElementById('hud-best');
const elDb = document.getElementById('hud-db');

const startOverlay = document.getElementById('start-overlay');
const pauseOverlay = document.getElementById('pause-overlay');
const gameOverOverlay = document.getElementById('gameover-overlay');
const goNewBest = document.getElementById('go-new-best');
const goTitle = document.getElementById('go-title');
const goReason = document.getElementById('go-reason');
const goScoreVal = document.getElementById('go-score-val');
const goBestVal = document.getElementById('go-best-val');
const goWorldVal = document.getElementById('go-world-val');
const goSpidersVal = document.getElementById('go-spiders-val');
const goDbVal = document.getElementById('go-db-val');
const goXpVal = document.getElementById('go-xp-val');
const btnRetry = document.getElementById('btn-retry');
const btnMute = document.getElementById('btn-mute');
const btnPause = document.getElementById('btn-pause');

// Input state (keyboard + touch)
const keys = {
  left: false,
  right: false,
  jump: false,
  sprint: false,
};
const touchInput = {
  left: false,
  right: false,
  jump: false,
  sprint: false,
};
let jumpBufferTimer = 0;
let jumpReleasedSincePress = true;
let mugCooldown = 0;
let selectedStartWorld = 0;

// Runtime game state
const state = {
  phase: 'start', // 'start' | 'playing' | 'paused' | 'flagpole' | 'dying' | 'stage_banner' | 'gameover' | 'victory'
  levelIndex: 0,
  loopCount: 1,
  level: buildLevelState(0),
  score: 0,
  coins: 0,
  lives: 3,
  time: 300,
  spidersStomped: 0,
  dashBitzEarned: 0,
  xpEarned: 0,
  scoreBankForDb: 0,
  cameraX: 0,
  shakeTimer: 0,
  shakeMag: 0,
  hitstop: 0,
  bannerTimer: 0,
  bannerTitle: '',
  bannerSub: '',
  flagTimer: 0,
  flagBonusAwarded: false,
  deathTimer: 0,
  lastHudKey: '',
  items: [], // coffee / espresso powerups
  mugs: [], // thrown espresso projectiles
  particles: [],
  popups: [],
  coinPops: [], // coins popping out of ? blocks
};

const player = {
  x: 80,
  y: 380,
  vx: 0,
  vy: 0,
  w: 22,
  h: 28,
  facing: 1,
  power: 0, // 0 = Regular Dave, 1 = Super Coffee Dave, 2 = Hot Espresso Dave
  onGround: false,
  coyoteTimer: 0,
  invulnTimer: 0,
  skidding: false,
  runFrame: 0,
  blinkTimer: 2.5,
  stompCombo: 0,
  onPlatform: null,
  throwAnim: 0,
};

function getPlayerHeight(power) {
  return power >= 1 ? 46 : 28;
}

function resetPlayerAtSpawn(keepPower = true) {
  if (!keepPower) player.power = 0;
  player.h = getPlayerHeight(player.power);
  player.w = 22;
  player.x = state.level.spawnX;
  player.y = state.level.spawnY + (TILE - player.h);
  player.vx = 0;
  player.vy = 0;
  player.facing = 1;
  player.onGround = false;
  player.coyoteTimer = 0;
  player.invulnTimer = 0.8;
  player.skidding = false;
  player.stompCombo = 0;
  player.onPlatform = null;
  player.throwAnim = 0;
  state.cameraX = 0;
}

function loadWorld(worldIdx, { keepPower = true, showBanner = true } = {}) {
  state.levelIndex = ((worldIdx % LEVELS.length) + LEVELS.length) % LEVELS.length;
  state.level = buildLevelState(state.levelIndex);
  state.time = state.level.meta.timeLimit;
  state.items.length = 0;
  state.mugs.length = 0;
  state.particles.length = 0;
  state.popups.length = 0;
  state.coinPops.length = 0;
  state.flagBonusAwarded = false;
  resetPlayerAtSpawn(keepPower);

  if (showBanner) {
    state.phase = 'stage_banner';
    state.bannerTimer = 1.65;
    const loopSuffix = state.loopCount > 1 ? ` (LOOP ${state.loopCount})` : '';
    state.bannerTitle = `WORLD ${state.level.meta.world}${loopSuffix}`;
    state.bannerSub = state.level.meta.name.toUpperCase();
  }
}

function startNewRun(startWorld = selectedStartWorld, keepLoop = false) {
  daveAudio.unlock();
  sfx.unlock();
  if (!keepLoop) {
    state.loopCount = 1;
    state.score = 0;
    state.coins = 0;
    state.lives = 3;
    state.spidersStomped = 0;
    state.dashBitzEarned = 0;
    state.xpEarned = 0;
    state.scoreBankForDb = 0;
    player.power = 0;
  }
  startOverlay.hidden = true;
  pauseOverlay.hidden = true;
  gameOverOverlay.hidden = true;
  loadWorld(startWorld, { keepPower: keepLoop, showBanner: true });
  setTouchControlsVisible(true);
  syncHud();
}

// =========================================================================
// SCORE, COINS, REWARDS & JUICE HELPERS
// =========================================================================
function addScore(pts, x = null, y = null, label = null, color = '#ffffff') {
  state.score += pts;
  state.scoreBankForDb += pts;
  if (state.score > highScore) {
    highScore = state.score;
    try { localStorage.setItem(bestKey, String(highScore)); } catch { /* ignore */ }
  }
  // Award 1 DashBitz per 400 points earned
  if (state.scoreBankForDb >= 400) {
    const db = Math.floor(state.scoreBankForDb / 400);
    state.scoreBankForDb -= db * 400;
    state.dashBitzEarned += db;
    addCoins(session.username, db, { source: 'dave_score' });
    updateChallengeProgress(session.username, 'coins', db);
  }
  if (x !== null && y !== null) {
    spawnPopup(x, y, label || String(pts), color);
  }
}

function collectCoin(x, y, count = 1) {
  state.coins += count;
  addScore(200 * count, x, y, '+200', '#fde047');
  daveAudio.coin();
  hapticPattern('collect');
  if (state.coins >= 100) {
    state.coins -= 100;
    state.lives = Math.min(9, state.lives + 1);
    daveAudio.oneUp();
    spawnPopup(player.x + player.w / 2, player.y - 14, '1-UP!', '#4ade80', 1.25);
    flashEdgeVignette('win', 0.65);
  }
}

function spawnPopup(x, y, text, color = '#ffffff', scale = 1) {
  state.popups.push({
    x,
    y,
    text,
    color,
    scale,
    life: 0.85,
    maxLife: 0.85,
  });
}

function spawnParticles(x, y, color, count = 8, { speed = 160, size = 5, grav = 520, life = 0.45 } = {}) {
  const mult = getJuiceMultiplier();
  const n = mult <= 0 ? Math.min(3, count) : Math.max(2, Math.round(count * mult));
  for (let i = 0; i < n; i++) {
    const ang = Math.random() * Math.PI * 2;
    const spd = speed * (0.35 + Math.random() * 0.85);
    state.particles.push({
      x,
      y,
      vx: Math.cos(ang) * spd,
      vy: Math.sin(ang) * spd - 60,
      size: size * (0.7 + Math.random() * 0.6),
      color,
      grav,
      life: life * (0.7 + Math.random() * 0.5),
      maxLife: life,
    });
  }
}

function spawnBrickDebris(tx, ty) {
  const cx = tx * TILE + TILE / 2;
  const cy = ty * TILE + TILE / 2;
  const theme = state.level.meta.theme;
  const col = theme === 'subway' ? '#38bdf8' : theme === 'rooftops' ? '#f97316' : '#c84c0c';
  const dirs = [
    [-110, -340], [110, -340],
    [-80, -240], [80, -240],
  ];
  for (const [vx, vy] of dirs) {
    state.particles.push({
      x: cx + (vx > 0 ? 6 : -6),
      y: cy + (vy < -280 ? -6 : 6),
      vx,
      vy,
      size: 10,
      color: col,
      grav: 1100,
      life: 0.75,
      maxLife: 0.75,
      brick: true,
    });
  }
}

function addShake(mag = 5, dur = 0.14) {
  if (prefersReducedMotion()) return;
  const mult = getJuiceMultiplier();
  if (mult <= 0) return;
  state.shakeMag = Math.max(state.shakeMag, mag * mult);
  state.shakeTimer = Math.max(state.shakeTimer, dur);
}

// =========================================================================
// TILE HELPERS & BLOCK INTERACTION
// =========================================================================
function getTile(c, r) {
  if (c < 0 || c >= state.level.width) return '#';
  if (r < 0) return '.';
  if (r >= ROWS) return '.';
  return state.level.grid[r][c];
}

function isSolidTile(c, r) {
  return SOLID_TILES.has(getTile(c, r));
}

function bumpEnemiesAboveBlock(c, r) {
  const bx0 = c * TILE - 4;
  const bx1 = (c + 1) * TILE + 4;
  const by0 = (r - 1) * TILE - 6;
  const by1 = r * TILE + 4;

  for (const e of state.level.enemies) {
    if (!e.alive || e.squishTimer > 0 || e.type === 'hanger') continue;
    const ex0 = e.x;
    const ex1 = e.x + e.w;
    const ey1 = e.y + e.h;
    if (ex1 > bx0 && ex0 < bx1 && ey1 >= by0 && ey1 <= by1) {
      killEnemyFlip(e, 200);
    }
  }
}

function hitBlockFromBelow(c, r) {
  const t = getTile(c, r);
  if (t === '?' || t === 'P' || t === 'M' || t === 'B') {
    state.level.bumps.push({ c, r, timer: 0.16 });
    bumpEnemiesAboveBlock(c, r);
  }

  const cx = c * TILE + TILE / 2;
  const cy = r * TILE;

  if (t === '?') {
    state.level.grid[r][c] = 'U';
    state.coinPops.push({ x: cx, y: cy - 6, vy: -290, life: 0.42 });
    collectCoin(cx, cy - 18, 1);
  } else if (t === 'P') {
    state.level.grid[r][c] = 'U';
    const kind = player.power === 0 ? 'coffee' : 'espresso';
    daveAudio.powerUpSpawn();
    state.items.push({
      kind,
      x: c * TILE + 4,
      y: r * TILE,
      targetY: (r - 1) * TILE + 4,
      vx: kind === 'coffee' ? 88 : 0,
      vy: 0,
      w: 24,
      h: 24,
      emerging: true,
      alive: true,
    });
  } else if (t === 'M') {
    const key = `${c},${r}`;
    const left = (state.level.multiCoins.get(key) ?? 1) - 1;
    state.coinPops.push({ x: cx, y: cy - 6, vy: -290, life: 0.42 });
    collectCoin(cx, cy - 18, 1);
    if (left <= 0) {
      state.level.grid[r][c] = 'U';
      state.level.multiCoins.delete(key);
    } else {
      state.level.multiCoins.set(key, left);
    }
  } else if (t === 'B') {
    if (player.power >= 1) {
      state.level.grid[r][c] = '.';
      daveAudio.brickBreak();
      addScore(50);
      spawnBrickDebris(c, r);
      addShake(4, 0.1);
      hapticPattern('hit');
    } else {
      daveAudio.bump();
    }
  } else {
    daveAudio.bump();
  }
}

function killEnemyFlip(e, pts = 200) {
  e.alive = false;
  e.flipped = true;
  e.vy = -280;
  e.vx = (e.x < player.x ? -95 : 95);
  state.spidersStomped += 1;
  addScore(pts, e.x + e.w / 2, e.y - 6, `+${pts}`, '#fde047');
  daveAudio.kick();
  spawnParticles(e.x + e.w / 2, e.y + e.h / 2, '#f43f5e', 7);
}

// =========================================================================
// PLAYER ACTIONS (THROW ESPRESSO, HURT, DEATH, FLAGPOLE)
// =========================================================================
function tryThrowEspresso() {
  if (player.power < 2 || mugCooldown > 0 || state.mugs.length >= 2) return;
  mugCooldown = 0.24;
  player.throwAnim = 0.14;
  daveAudio.espressoThrow();
  state.mugs.push({
    x: player.facing > 0 ? player.x + player.w : player.x - 14,
    y: player.y + 14,
    vx: player.facing * 390,
    vy: -120,
    r: 7,
    bounces: 0,
    life: 2.2,
    rot: 0,
  });
}

function hurtPlayer() {
  if (player.invulnTimer > 0 || state.phase !== 'playing') return;
  if (player.power >= 1) {
    // Shrink back to Regular Dave
    const prevBottom = player.y + player.h;
    player.power = 0;
    player.h = getPlayerHeight(0);
    player.y = prevBottom - player.h;
    player.invulnTimer = 2.0;
    player.vy = -210;
    daveAudio.hurt();
    flashEdgeVignette('danger', 0.7);
    addShake(6, 0.18);
    hapticPattern('hit');
    spawnParticles(player.x + player.w / 2, player.y + player.h / 2, '#fb923c', 12);
    return;
  }
  triggerPlayerDeath('A spider got Regular Dave!');
}

function triggerPlayerDeath(reason) {
  if (state.phase === 'dying' || state.phase === 'gameover') return;
  state.phase = 'dying';
  state.deathTimer = 1.35;
  state.deathReason = reason;
  player.vx = 0;
  player.vy = -440;
  daveAudio.hurt();
  flashEdgeVignette('danger', 0.9);
  addShake(8, 0.22);
  hapticPattern('crash');
}

function finalizeRun(isVictory, reason) {
  state.phase = isVictory ? 'victory' : 'gameover';
  setTouchControlsVisible(false);

  const isNewBest = state.score > 0 && state.score >= highScore;
  const runXp = Math.max(15, Math.round(state.score / 85) + state.spidersStomped * 4 + (isVictory ? 120 : 0));
  state.xpEarned += runXp;
  awardXp(session.username, runXp);

  if (isVictory) {
    const winDb = 25;
    state.dashBitzEarned += winDb;
    addCoins(session.username, winDb, { source: 'dave_victory' });
    updateChallengeProgress(session.username, 'coins', winDb);
    burstConfetti(null, { count: 44, spread: 180 });
  } else {
    daveAudio.gameOver();
  }

  checkAutoBadges(session.username, {
    world: 'dave',
    score: state.score,
    spidersStomped: state.spidersStomped,
    victory: isVictory,
  });

  submitLeaderboardScore('dave', state.score, null, {
    username: session.username,
    displayName: session.displayName,
  }).catch(() => {});

  goNewBest.hidden = !isNewBest;
  goTitle.textContent = isVictory ? '🏆 COMMUTE COMPLETE!' : 'GAME OVER';
  goTitle.style.color = isVictory ? '#4ade80' : '#fb7185';
  goReason.textContent = reason;
  goScoreVal.textContent = state.score.toLocaleString();
  goBestVal.textContent = highScore.toLocaleString();
  goWorldVal.textContent = state.level.meta.world;
  goSpidersVal.textContent = String(state.spidersStomped);
  goDbVal.textContent = `+${state.dashBitzEarned}`;
  goXpVal.textContent = `+${state.xpEarned} XP`;
  btnRetry.textContent = isVictory ? `▶ Start Loop ${state.loopCount + 1} (R)` : '🔁 Play Again (R)';
  gameOverOverlay.hidden = false;
  syncHud();
}

function triggerFlagpole() {
  if (state.phase !== 'playing') return;
  state.phase = 'flagpole';
  state.flagTimer = 2.4;
  player.vx = 0;
  player.vy = 0;
  player.x = state.level.flagX - player.w * 0.6;
  player.facing = 1;

  // Height-based classic SMB1 flagpole score bonus (100 -> 5000)
  const topY = 3 * TILE;
  const botY = 12 * TILE;
  const ratio = Math.max(0, Math.min(1, 1 - (player.y - topY) / (botY - topY)));
  const bonus = ratio >= 0.85 ? 5000 : ratio >= 0.6 ? 2000 : ratio >= 0.35 ? 800 : 400;
  const timeBonus = Math.floor(state.time) * 10;

  addScore(bonus + timeBonus, state.level.flagX, player.y - 12, `+${bonus}!`, '#4ade80');
  if (timeBonus > 0) {
    spawnPopup(state.level.flagX, player.y + 12, `TIME +${timeBonus}`, '#38bdf8', 0.9);
  }

  // Stage clear DashBitz & XP
  const clearDb = 10 + state.levelIndex * 5;
  state.dashBitzEarned += clearDb;
  addCoins(session.username, clearDb, { source: 'dave_stage_clear' });
  updateChallengeProgress(session.username, 'coins', clearDb);
  const clearXp = 35 + state.levelIndex * 15;
  state.xpEarned += clearXp;
  awardXp(session.username, clearXp);

  daveAudio.flagpole();
  setTimeout(() => daveAudio.stageClear(), 380);
  flashEdgeVignette('win', 0.85);
  burstConfetti(canvas, { count: 28, spread: 140 });
  hapticPattern('win');
}

// =========================================================================
// UPDATE LOOP
// =========================================================================
function updatePlaying(dt, t) {
  // Stage timer
  state.time = Math.max(0, state.time - dt * 1.15);
  if (state.time <= 0) {
    triggerPlayerDeath('Time ran out! The bus left without Dave.');
    return;
  }

  if (mugCooldown > 0) mugCooldown -= dt;
  if (player.invulnTimer > 0) player.invulnTimer -= dt;
  if (player.throwAnim > 0) player.throwAnim -= dt;

  // Moving platforms update
  for (const mp of state.level.movingPlatforms) {
    mp.prevX = mp.x;
    mp.prevY = mp.y;
    const offset = Math.sin(t * mp.speed + mp.phase) * mp.range;
    if (mp.axis === 'x') mp.x = mp.baseX + offset;
    else mp.y = mp.baseY + offset;
  }

  // Carry player if standing on a moving platform
  if (player.onPlatform) {
    const mp = player.onPlatform;
    player.x += mp.x - mp.prevX;
    player.y += mp.y - mp.prevY;
    player.onPlatform = null;
  }

  // Combined keyboard + touch controls
  const moveLeft = keys.left || touchInput.left;
  const moveRight = keys.right || touchInput.right;
  const jumpHeld = keys.jump || touchInput.jump;
  const sprintHeld = keys.sprint || touchInput.sprint;

  const moveDir = (moveRight ? 1 : 0) - (moveLeft ? 1 : 0);
  const maxSpd = sprintHeld ? SPRINT_MAX : WALK_MAX;

  player.skidding = false;
  if (moveDir !== 0) {
    player.facing = moveDir;
    const reversing = player.onGround && player.vx !== 0 && Math.sign(player.vx) !== moveDir;
    if (reversing && Math.abs(player.vx) > 95) {
      player.skidding = true;
      player.vx += moveDir * SKID_DECEL * dt;
      daveAudio.skid();
      if (Math.random() < 0.45) {
        spawnParticles(player.x + player.w / 2, player.y + player.h - 2, '#e2e8f0', 1, { speed: 55, size: 3.5, grav: 120, life: 0.22 });
      }
    } else {
      const accel = player.onGround ? ACCEL_GROUND : ACCEL_AIR;
      player.vx += moveDir * accel * dt;
    }
    if (Math.abs(player.vx) > maxSpd) {
      player.vx = Math.sign(player.vx) * Math.max(maxSpd, Math.abs(player.vx) - DECEL_GROUND * dt);
    }
  } else if (player.onGround) {
    if (Math.abs(player.vx) <= DECEL_GROUND * dt) {
      player.vx = 0;
    } else {
      player.vx -= Math.sign(player.vx) * DECEL_GROUND * dt;
    }
  } else {
    // Gentle air drag
    player.vx *= Math.pow(0.88, dt * 60);
  }

  // Coyote time & Jump buffer
  if (player.onGround) {
    player.coyoteTimer = COYOTE_TIME;
    player.stompCombo = 0;
  } else {
    player.coyoteTimer = Math.max(0, player.coyoteTimer - dt);
  }

  if (jumpBufferTimer > 0) jumpBufferTimer -= dt;

  if (jumpBufferTimer > 0 && player.coyoteTimer > 0) {
    const sprintingFast = Math.abs(player.vx) > 225;
    player.vy = sprintingFast ? JUMP_SPRINT_VY : JUMP_VY;
    player.onGround = false;
    player.coyoteTimer = 0;
    jumpBufferTimer = 0;
    daveAudio.jump(player.power >= 1);
    hapticPattern('tap');
    spawnParticles(player.x + player.w / 2, player.y + player.h, '#f8fafc', 4, { speed: 75, size: 3.5, grav: 180, life: 0.22 });
  }

  // Variable jump height (release jump early for short hop)
  if (!jumpHeld && player.vy < JUMP_CUT_VY) {
    player.vy = JUMP_CUT_VY;
  }

  // Gravity
  const grav = player.vy < 0 ? GRAV_RISE : GRAV_FALL;
  player.vy = Math.min(760, player.vy + grav * dt);

  // Horizontal move & solid tile collision
  player.x += player.vx * dt;
  // Prevent walking behind left camera edge (classic SMB1) or past level bounds
  const minX = Math.max(0, state.cameraX);
  if (player.x < minX) {
    player.x = minX;
    if (player.vx < 0) player.vx = 0;
  }
  if (player.x + player.w > state.level.widthPx) {
    player.x = state.level.widthPx - player.w;
    player.vx = 0;
  }

  const topRowH = Math.floor((player.y + 3) / TILE);
  const botRowH = Math.floor((player.y + player.h - 3) / TILE);
  if (player.vx > 0) {
    const rightCol = Math.floor((player.x + player.w) / TILE);
    for (let r = topRowH; r <= botRowH; r++) {
      if (isSolidTile(rightCol, r)) {
        player.x = rightCol * TILE - player.w - 0.01;
        player.vx = 0;
        break;
      }
    }
  } else if (player.vx < 0) {
    const leftCol = Math.floor(player.x / TILE);
    for (let r = topRowH; r <= botRowH; r++) {
      if (isSolidTile(leftCol, r)) {
        player.x = (leftCol + 1) * TILE + 0.01;
        player.vx = 0;
        break;
      }
    }
  }

  // Vertical move & collision
  const prevBottom = player.y + player.h;
  player.y += player.vy * dt;
  player.onGround = false;

  const leftColV = Math.floor((player.x + 3) / TILE);
  const rightColV = Math.floor((player.x + player.w - 3) / TILE);

  if (player.vy >= 0) {
    const botRow = Math.floor((player.y + player.h) / TILE);
    let landed = false;
    for (let c = leftColV; c <= rightColV; c++) {
      const tile = getTile(c, botRow);
      if (SOLID_TILES.has(tile)) {
        player.y = botRow * TILE - player.h;
        player.vy = 0;
        player.onGround = true;
        landed = true;
        break;
      }
      // One-way rooftop bridge platform ('=')
      if (tile === '=' && prevBottom <= botRow * TILE + 8) {
        player.y = botRow * TILE - player.h;
        player.vy = 0;
        player.onGround = true;
        landed = true;
        break;
      }
    }
    // Moving platform landing check
    if (!landed) {
      for (const mp of state.level.movingPlatforms) {
        if (
          player.x + player.w - 2 > mp.x &&
          player.x + 2 < mp.x + mp.w &&
          prevBottom <= mp.prevY + 10 &&
          player.y + player.h >= mp.y
        ) {
          player.y = mp.y - player.h;
          player.vy = 0;
          player.onGround = true;
          player.onPlatform = mp;
          break;
        }
      }
    }
  } else if (player.vy < 0) {
    const topRow = Math.floor(player.y / TILE);
    // Check center-most tile first so bumping ? blocks feels generous
    const centerCol = Math.floor((player.x + player.w / 2) / TILE);
    const colsToCheck = [centerCol];
    if (leftColV !== centerCol) colsToCheck.push(leftColV);
    if (rightColV !== centerCol && rightColV !== leftColV) colsToCheck.push(rightColV);

    for (const c of colsToCheck) {
      if (isSolidTile(c, topRow)) {
        player.y = (topRow + 1) * TILE + 0.01;
        player.vy = 0;
        hitBlockFromBelow(c, topRow);
        break;
      }
    }
  }

  // Pit fall check
  if (player.y > H + 48) {
    triggerPlayerDeath('Dave fell into a gap on his commute!');
    return;
  }

  // Collect floating coins & check Flagpole touch
  const c0 = Math.floor(player.x / TILE);
  const c1 = Math.floor((player.x + player.w) / TILE);
  const r0 = Math.floor(player.y / TILE);
  const r1 = Math.floor((player.y + player.h) / TILE);
  for (let r = r0; r <= r1; r++) {
    for (let c = c0; c <= c1; c++) {
      const tile = getTile(c, r);
      if (tile === 'C') {
        state.level.grid[r][c] = '.';
        collectCoin(c * TILE + TILE / 2, r * TILE + TILE / 2, 1);
      } else if (tile === 'F' || tile === 'T') {
        triggerFlagpole();
        return;
      }
    }
  }

  // Run animation cycle
  if (player.onGround && Math.abs(player.vx) > 18) {
    player.runFrame += dt * (6 + Math.abs(player.vx) / 36);
  } else if (player.onGround) {
    player.runFrame = 0;
  }
  player.blinkTimer -= dt;
  if (player.blinkTimer < -0.12) player.blinkTimer = 2.4 + Math.random() * 2.5;

  // Smooth one-way camera scroll (follows Dave forward cleanly)
  const targetCam = player.x - W * 0.36;
  if (targetCam > state.cameraX) {
    state.cameraX = Math.min(state.level.widthPx - W, targetCam);
  }

  updateItems(dt);
  updateMugs(dt);
  updateEnemies(dt, t);
  updateBumpsAndFx(dt);
}

function updateItems(dt) {
  for (let i = state.items.length - 1; i >= 0; i--) {
    const it = state.items[i];
    if (!it.alive) {
      state.items.splice(i, 1);
      continue;
    }

    if (it.emerging) {
      it.y -= 48 * dt;
      if (it.y <= it.targetY) {
        it.y = it.targetY;
        it.emerging = false;
      }
    } else if (it.kind === 'coffee') {
      // Super Coffee slides & falls like a Super Mushroom
      it.vy = Math.min(600, it.vy + 1450 * dt);
      it.x += it.vx * dt;
      const sideCol = Math.floor((it.vx > 0 ? it.x + it.w : it.x) / TILE);
      const midRow = Math.floor((it.y + it.h / 2) / TILE);
      if (isSolidTile(sideCol, midRow)) {
        it.vx = -it.vx;
      }
      it.y += it.vy * dt;
      const botRow = Math.floor((it.y + it.h) / TILE);
      const cL = Math.floor((it.x + 2) / TILE);
      const cR = Math.floor((it.x + it.w - 2) / TILE);
      if (isSolidTile(cL, botRow) || isSolidTile(cR, botRow) || getTile(cL, botRow) === '=' || getTile(cR, botRow) === '=') {
        it.y = botRow * TILE - it.h;
        it.vy = 0;
      }
      if (it.y > H + 40) it.alive = false;
    }

    // Player pickup check
    if (aabb(player.x, player.y, player.w, player.h, it.x, it.y, it.w, it.h)) {
      it.alive = false;
      const prevBottom = player.y + player.h;
      if (it.kind === 'coffee') {
        player.power = Math.max(player.power, 1);
        player.h = getPlayerHeight(player.power);
        player.y = prevBottom - player.h;
        addScore(1000, it.x + 12, it.y - 8, 'SUPER COFFEE!', '#fde047');
      } else {
        player.power = 2;
        player.h = getPlayerHeight(2);
        player.y = prevBottom - player.h;
        addScore(1000, it.x + 12, it.y - 8, 'HOT ESPRESSO!', '#fb7185');
      }
      daveAudio.powerUp();
      flashEdgeVignette('combo', 0.75);
      hapticPattern('combo');
      spawnParticles(player.x + player.w / 2, player.y + player.h / 2, it.kind === 'coffee' ? '#facc15' : '#fb7185', 14);
    }
  }
}

function updateMugs(dt) {
  for (let i = state.mugs.length - 1; i >= 0; i--) {
    const m = state.mugs[i];
    m.life -= dt;
    m.rot += dt * 14 * Math.sign(m.vx || 1);
    if (m.life <= 0 || m.x < state.cameraX - 40 || m.x > state.cameraX + W + 40) {
      state.mugs.splice(i, 1);
      continue;
    }
    m.vy = Math.min(540, m.vy + 1350 * dt);
    m.x += m.vx * dt;
    const hitCol = Math.floor((m.x + (m.vx > 0 ? m.r : -m.r)) / TILE);
    const hitRow = Math.floor(m.y / TILE);
    if (isSolidTile(hitCol, hitRow)) {
      spawnParticles(m.x, m.y, '#fb923c', 6, { speed: 120, size: 4 });
      daveAudio.bump();
      state.mugs.splice(i, 1);
      continue;
    }
    m.y += m.vy * dt;
    const botRow = Math.floor((m.y + m.r) / TILE);
    const midCol = Math.floor(m.x / TILE);
    if (m.vy > 0 && (isSolidTile(midCol, botRow) || getTile(midCol, botRow) === '=')) {
      m.y = botRow * TILE - m.r;
      m.vy = -290;
      m.bounces += 1;
      spawnParticles(m.x, m.y + m.r, '#fde047', 3, { speed: 70, size: 3 });
      if (m.bounces > 5) {
        state.mugs.splice(i, 1);
        continue;
      }
    }

    // Hit spiders!
    let hitEnemy = false;
    for (const e of state.level.enemies) {
      if (!e.alive || e.squishTimer > 0) continue;
      if (aabb(m.x - m.r, m.y - m.r, m.r * 2, m.r * 2, e.x, e.y, e.w, e.h)) {
        killEnemyFlip(e, 200);
        hitEnemy = true;
        break;
      }
    }
    if (hitEnemy) {
      spawnParticles(m.x, m.y, '#fb7185', 10, { speed: 150, size: 4.5 });
      state.mugs.splice(i, 1);
    }
  }
}

function updateEnemies(dt, t) {
  const activateX = state.cameraX + W + 96;
  for (const e of state.level.enemies) {
    if (!e.alive) {
      if (e.flipped) {
        e.vy += 1200 * dt;
        e.x += e.vx * dt;
        e.y += e.vy * dt;
        if (e.y > H + 80) e.flipped = false;
      }
      continue;
    }

    if (e.squishTimer > 0) {
      e.squishTimer -= dt;
      if (e.squishTimer <= 0) e.alive = false;
      continue;
    }

    if (!e.active) {
      if (e.x < activateX) e.active = true;
      else continue;
    }

    // Ceiling web-spider (hanger)
    if (e.type === 'hanger') {
      e.y = e.baseY + Math.sin(t * e.speed + e.phase) * e.amp;
      checkPlayerEnemyCollision(e);
      continue;
    }

    // Armored spider idle silk-ball wakeup timer
    if (e.shellState === 'idle') {
      e.shellTimer -= dt;
      if (e.shellTimer <= 0) {
        e.shellState = null;
        e.vx = e.dir * 68;
      }
    }

    // Gravity & movement
    e.vy = Math.min(680, e.vy + 1500 * dt);
    e.x += e.vx * dt;

    // Wall collision & turn-around
    if (e.vx !== 0) {
      const checkCol = Math.floor((e.vx > 0 ? e.x + e.w : e.x) / TILE);
      const rTop = Math.floor((e.y + 4) / TILE);
      const rBot = Math.floor((e.y + e.h - 4) / TILE);
      if (isSolidTile(checkCol, rTop) || isSolidTile(checkCol, rBot)) {
        e.x = e.vx > 0 ? checkCol * TILE - e.w - 0.01 : (checkCol + 1) * TILE + 0.01;
        e.vx = -e.vx;
        e.dir = Math.sign(e.vx);
        if (e.shellState === 'sliding') daveAudio.bump();
      }
    }

    // Vertical tile collision
    e.y += e.vy * dt;
    e.onGround = false;
    const botRow = Math.floor((e.y + e.h) / TILE);
    const cL = Math.floor((e.x + 3) / TILE);
    const cR = Math.floor((e.x + e.w - 3) / TILE);
    if (e.vy >= 0 && (isSolidTile(cL, botRow) || isSolidTile(cR, botRow) || getTile(cL, botRow) === '=' || getTile(cR, botRow) === '=')) {
      e.y = botRow * TILE - e.h;
      e.vy = 0;
      e.onGround = true;
    }

    // Smart edge-turn for walking armored spiders (so they patrol bridges cleanly)
    if (e.onGround && e.type === 'armored' && !e.shellState && e.vx !== 0) {
      const aheadCol = Math.floor((e.vx > 0 ? e.x + e.w + 3 : e.x - 3) / TILE);
      const belowRow = Math.floor((e.y + e.h + 4) / TILE);
      if (!isSolidTile(aheadCol, belowRow) && getTile(aheadCol, belowRow) !== '=') {
        e.vx = -e.vx;
        e.dir = Math.sign(e.vx);
      }
    }

    if (e.y > H + 60) {
      e.alive = false;
      continue;
    }

    // Sliding silk-ball bowls through other spiders!
    if (e.shellState === 'sliding') {
      for (const other of state.level.enemies) {
        if (other === e || !other.alive || other.squishTimer > 0) continue;
        if (aabb(e.x, e.y, e.w, e.h, other.x, other.y, other.w, other.h)) {
          killEnemyFlip(other, 400);
          addShake(3.5, 0.08);
        }
      }
    }

    checkPlayerEnemyCollision(e);
  }
}

function checkPlayerEnemyCollision(e) {
  if (!e.alive || e.squishTimer > 0 || state.phase !== 'playing') return;
  if (!aabb(player.x + 2, player.y + 2, player.w - 4, player.h - 2, e.x + 2, e.y + 2, e.w - 4, e.h - 2)) {
    return;
  }

  // Idle silk-ball can be kicked from either side!
  if (e.shellState === 'idle') {
    const kickDir = (player.x + player.w / 2) < (e.x + e.w / 2) ? 1 : -1;
    e.shellState = 'sliding';
    e.vx = kickDir * 330;
    e.dir = kickDir;
    e.x += kickDir * 8;
    daveAudio.kick();
    addScore(400, e.x + e.w / 2, e.y - 8, 'KICK +400', '#38bdf8');
    hapticPattern('hit');
    return;
  }

  // Check stomp (player falling and feet near top half of spider)
  const playerBottom = player.y + player.h;
  const isStomp = player.vy > 0 && playerBottom <= e.y + e.h * 0.68;

  if (isStomp) {
    player.vy = (keys.jump || touchInput.jump) ? -470 : -340;
    player.stompCombo = Math.min(STOMP_SCORES.length - 1, player.stompCombo + 1);
    const reward = STOMP_SCORES[player.stompCombo - 1] ?? 100;

    if (reward === '1UP') {
      state.lives = Math.min(9, state.lives + 1);
      daveAudio.oneUp();
      spawnPopup(e.x + e.w / 2, e.y - 12, '1-UP!', '#4ade80', 1.25);
    } else {
      addScore(reward, e.x + e.w / 2, e.y - 10, `+${reward}`, player.stompCombo >= 3 ? '#fde047' : '#ffffff');
    }

    if (e.type === 'armored' && !e.shellState) {
      e.shellState = 'idle';
      e.vx = 0;
      e.shellTimer = 4.5;
      daveAudio.stomp(player.stompCombo);
      spawnParticles(e.x + e.w / 2, e.y + e.h / 2, '#e2e8f0', 7);
    } else if (e.shellState === 'sliding') {
      e.shellState = 'idle';
      e.vx = 0;
      e.shellTimer = 4.5;
      daveAudio.stomp(player.stompCombo);
    } else {
      e.squishTimer = 0.32;
      e.vx = 0;
      state.spidersStomped += 1;
      daveAudio.stomp(player.stompCombo);
      spawnParticles(e.x + e.w / 2, e.y + e.h / 2, '#a855f7', 9);
    }

    state.hitstop = 0.032;
    addShake(3.2, 0.08);
    hapticPattern('combo');
  } else {
    hurtPlayer();
  }
}

function updateBumpsAndFx(dt) {
  for (let i = state.level.bumps.length - 1; i >= 0; i--) {
    state.level.bumps[i].timer -= dt;
    if (state.level.bumps[i].timer <= 0) state.level.bumps.splice(i, 1);
  }
  for (let i = state.coinPops.length - 1; i >= 0; i--) {
    const cp = state.coinPops[i];
    cp.life -= dt;
    cp.vy += 1200 * dt;
    cp.y += cp.vy * dt;
    if (cp.life <= 0) state.coinPops.splice(i, 1);
  }
  for (let i = state.particles.length - 1; i >= 0; i--) {
    const p = state.particles[i];
    p.life -= dt;
    if (p.life <= 0) {
      state.particles.splice(i, 1);
      continue;
    }
    p.vy += p.grav * dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
  }
  for (let i = state.popups.length - 1; i >= 0; i--) {
    const pop = state.popups[i];
    pop.life -= dt;
    pop.y -= 42 * dt;
    if (pop.life <= 0) state.popups.splice(i, 1);
  }
  if (state.shakeTimer > 0) {
    state.shakeTimer = Math.max(0, state.shakeTimer - dt);
    if (state.shakeTimer <= 0) state.shakeMag = 0;
  }
}

function aabb(ax, ay, aw, ah, bx, by, bw, bh) {
  return ax < bx + bw && ax + aw > bx && ay < by + bh && ay + ah > by;
}

// =========================================================================
// RENDERING
// =========================================================================
function render(t) {
  const theme = state.level.meta.theme;
  ctx.save();

  if (state.shakeTimer > 0 && state.shakeMag > 0) {
    const sx = (Math.random() - 0.5) * 2 * state.shakeMag;
    const sy = (Math.random() - 0.5) * 2 * state.shakeMag;
    ctx.translate(sx, sy);
  }

  drawBackground(theme, t);

  ctx.save();
  ctx.translate(-Math.round(state.cameraX), 0);

  drawTiles(theme, t);
  drawMovingPlatforms();
  drawGoalDecor(theme);
  drawItems(t);
  drawCoinPops(t);
  drawMugs();
  drawEnemies(t);
  drawDave(t);
  drawParticles();
  drawPopups();

  ctx.restore();

  if (state.phase === 'stage_banner') {
    drawStageBanner();
  }

  ctx.restore();
}

function drawBackground(theme, t) {
  const cam = state.cameraX;
  if (theme === 'suburbs') {
    const sky = ctx.createLinearGradient(0, 0, 0, H);
    sky.addColorStop(0, '#3b82f6');
    sky.addColorStop(0.65, '#60a5fa');
    sky.addColorStop(1, '#bae6fd');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, W, H);

    // Warm morning sun
    ctx.fillStyle = '#fef08a';
    ctx.beginPath();
    ctx.arc(W - 96, 68, 30, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(254, 240, 138, 0.22)';
    ctx.beginPath();
    ctx.arc(W - 96, 68, 46, 0, Math.PI * 2);
    ctx.fill();

    // Parallax fluffy clouds
    const clouds = state.level.decor.clouds || [];
    ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
    for (let i = 0; i < clouds.length; i++) {
      const cx = clouds[i] * TILE - cam * 0.35;
      const cy = 54 + (i % 3) * 28;
      if (cx < -110 || cx > W + 110) continue;
      ctx.beginPath();
      ctx.arc(cx, cy, 18, 0, Math.PI * 2);
      ctx.arc(cx + 20, cy - 8, 22, 0, Math.PI * 2);
      ctx.arc(cx + 42, cy, 18, 0, Math.PI * 2);
      ctx.fill();
    }

    // Parallax rolling hills & cozy suburban houses
    const hills = state.level.decor.hills || [];
    for (let i = 0; i < hills.length; i++) {
      const hx = hills[i] * TILE - cam * 0.5;
      if (hx < -160 || hx > W + 160) continue;
      ctx.fillStyle = '#4ade80';
      ctx.beginPath();
      ctx.arc(hx, 13 * TILE + 8, 74, Math.PI, 0);
      ctx.fill();
      ctx.fillStyle = '#22c55e';
      ctx.beginPath();
      ctx.arc(hx + 52, 13 * TILE + 10, 48, Math.PI, 0);
      ctx.fill();
    }

    // Foreground bushes
    const bushes = state.level.decor.bushes || [];
    for (let i = 0; i < bushes.length; i++) {
      const bx = bushes[i] * TILE - cam;
      if (bx < -80 || bx > W + 80) continue;
      ctx.fillStyle = '#16a34a';
      ctx.beginPath();
      ctx.arc(bx, 13 * TILE - 4, 15, 0, Math.PI * 2);
      ctx.arc(bx + 18, 13 * TILE - 10, 19, 0, Math.PI * 2);
      ctx.arc(bx + 36, 13 * TILE - 4, 15, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (theme === 'subway') {
    const bg = ctx.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, '#070b18');
    bg.addColorStop(0.5, '#0f172a');
    bg.addColorStop(1, '#1e293b');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    // Subway tiled wall grid
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.08)';
    ctx.lineWidth = 1;
    const offX = -(cam * 0.5) % 48;
    for (let x = offX; x < W; x += 48) {
      ctx.beginPath();
      ctx.moveTo(x, 64);
      ctx.lineTo(x, 13 * TILE);
      ctx.stroke();
    }
    for (let y = 96; y < 13 * TILE; y += 32) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(W, y);
      ctx.stroke();
    }

    // Glowing overhead subway lamps
    const lamps = state.level.decor.lamps || [];
    for (const lc of lamps) {
      const lx = lc * TILE - cam * 0.75;
      if (lx < -80 || lx > W + 80) continue;
      const glow = ctx.createRadialGradient(lx, 74, 4, lx, 110, 75);
      glow.addColorStop(0, 'rgba(56, 189, 248, 0.25)');
      glow.addColorStop(1, 'rgba(56, 189, 248, 0)');
      ctx.fillStyle = glow;
      ctx.fillRect(lx - 75, 64, 150, 120);
      ctx.fillStyle = '#7dd3fc';
      ctx.fillRect(lx - 18, 65, 36, 6);
    }
  } else {
    // Rooftop Rush: Golden-hour sunset skyline
    const sky = ctx.createLinearGradient(0, 0, 0, H);
    sky.addColorStop(0, '#1e1b4b');
    sky.addColorStop(0.45, '#9a3412');
    sky.addColorStop(0.8, '#f97316');
    sky.addColorStop(1, '#fde047');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, W, H);

    // Setting sun
    ctx.fillStyle = 'rgba(254, 240, 138, 0.85)';
    ctx.beginPath();
    ctx.arc(W * 0.72, 132, 46, 0, Math.PI * 2);
    ctx.fill();

    // Parallax city skyline silhouettes with glowing windows
    const bCount = 26;
    for (let i = 0; i < bCount; i++) {
      const bx = i * 95 - (cam * 0.3) % (bCount * 95);
      const bw = 64 + (i % 3) * 18;
      const bh = 130 + ((i * 53) % 150);
      const by = H - bh;
      if (bx + bw < -10 || bx > W + 10) continue;
      ctx.fillStyle = '#1e1b4b';
      ctx.fillRect(bx, by, bw, bh);
      // Warm lit skyscraper windows
      ctx.fillStyle = 'rgba(253, 224, 71, 0.55)';
      for (let wy = by + 12; wy < H - 30; wy += 20) {
        for (let wx = bx + 10; wx < bx + bw - 14; wx += 16) {
          if (((wx + wy + i) % 3) !== 0) {
            ctx.fillRect(wx, wy, 7, 10);
          }
        }
      }
    }

    // Sunset clouds
    const clouds = state.level.decor.clouds || [];
    ctx.fillStyle = 'rgba(254, 215, 170, 0.55)';
    for (let i = 0; i < clouds.length; i++) {
      const cx = clouds[i] * TILE - cam * 0.4;
      const cy = 50 + (i % 3) * 26;
      if (cx < -100 || cx > W + 100) continue;
      ctx.beginPath();
      ctx.arc(cx, cy, 16, 0, Math.PI * 2);
      ctx.arc(cx + 20, cy - 6, 20, 0, Math.PI * 2);
      ctx.arc(cx + 40, cy, 15, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function getBumpOffset(c, r) {
  for (const b of state.level.bumps) {
    if (b.c === c && b.r === r) {
      return -Math.sin((b.timer / 0.16) * Math.PI) * 9;
    }
  }
  return 0;
}

function drawTiles(theme, t) {
  const cStart = Math.max(0, Math.floor(state.cameraX / TILE) - 1);
  const cEnd = Math.min(state.level.width - 1, Math.ceil((state.cameraX + W) / TILE) + 1);
  const shimmer = 0.5 + 0.5 * Math.sin(t * 7);

  for (let r = 0; r < ROWS; r++) {
    for (let c = cStart; c <= cEnd; c++) {
      const ch = state.level.grid[r][c];
      if (ch === '.') continue;
      const x = c * TILE;
      const y = r * TILE + getBumpOffset(c, r);

      if (ch === '#') {
        drawGroundTile(x, y, r, theme);
      } else if (ch === 'B' || ch === 'M') {
        drawBrickTile(x, y, theme);
      } else if (ch === '?' || ch === 'P') {
        drawQuestionTile(x, y, shimmer);
      } else if (ch === 'U') {
        ctx.fillStyle = '#64748b';
        ctx.fillRect(x, y, TILE, TILE);
        ctx.strokeStyle = '#334155';
        ctx.lineWidth = 2;
        ctx.strokeRect(x + 1, y + 1, TILE - 2, TILE - 2);
        ctx.fillStyle = '#475569';
        ctx.fillRect(x + 4, y + 4, 3, 3);
        ctx.fillRect(x + TILE - 7, y + 4, 3, 3);
        ctx.fillRect(x + 4, y + TILE - 7, 3, 3);
        ctx.fillRect(x + TILE - 7, y + TILE - 7, 3, 3);
      } else if (ch === 'S') {
        ctx.fillStyle = theme === 'subway' ? '#475569' : '#94a3b8';
        ctx.fillRect(x, y, TILE, TILE);
        ctx.fillStyle = 'rgba(255,255,255,0.25)';
        ctx.fillRect(x, y, TILE, 3);
        ctx.fillRect(x, y, 3, TILE);
        ctx.fillStyle = 'rgba(0,0,0,0.32)';
        ctx.fillRect(x, y + TILE - 3, TILE, 3);
        ctx.fillRect(x + TILE - 3, y, 3, TILE);
      } else if (ch === '[' || ch === ']' || ch === '{' || ch === '}') {
        drawPipeTile(x, y, ch, theme);
      } else if (ch === '=') {
        ctx.fillStyle = '#475569';
        ctx.fillRect(x, y, TILE, 12);
        ctx.fillStyle = '#f59e0b';
        ctx.fillRect(x, y, TILE, 4);
        ctx.fillStyle = '#1e293b';
        ctx.fillRect(x + 4, y + 6, 8, 4);
        ctx.fillRect(x + 20, y + 6, 8, 4);
      } else if (ch === 'C') {
        const spinW = Math.max(3, Math.abs(Math.cos(t * 5 + c * 0.4)) * 10);
        const cx = x + TILE / 2;
        const cy = y + TILE / 2 + Math.sin(t * 4 + c) * 2.5;
        ctx.fillStyle = '#facc15';
        ctx.beginPath();
        ctx.ellipse(cx, cy, spinW, 10, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#b45309';
        ctx.lineWidth = 1.5;
        ctx.stroke();
        if (spinW > 5) {
          ctx.fillStyle = '#fef08a';
          ctx.fillRect(cx - 1.5, cy - 5, 3, 10);
        }
      } else if (ch === 'F') {
        ctx.fillStyle = '#e2e8f0';
        ctx.fillRect(x + TILE / 2 - 3, y, 6, TILE);
        ctx.fillStyle = '#94a3b8';
        ctx.fillRect(x + TILE / 2 + 1, y, 2, TILE);
      } else if (ch === 'T') {
        // Pole + Bus Stop / Subway / Skyline sign finial
        ctx.fillStyle = '#e2e8f0';
        ctx.fillRect(x + TILE / 2 - 3, y + 12, 6, TILE - 12);
        ctx.fillStyle = theme === 'suburbs' ? '#2563eb' : theme === 'subway' ? '#06b6d4' : '#f59e0b';
        ctx.beginPath();
        ctx.arc(x + TILE / 2, y + 10, 11, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.fillStyle = '#ffffff';
        ctx.font = '700 9px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        ctx.fillText(theme === 'suburbs' ? 'BUS' : theme === 'subway' ? 'EXIT' : 'TOP', x + TILE / 2, y + 13);
      }
    }
  }

  // Flag banner hanging on pole
  const flagX = state.level.flagX;
  const flagDropY = state.phase === 'flagpole'
    ? Math.min(11 * TILE, state.level.flagY + (2.4 - state.flagTimer) * 140)
    : state.level.flagY;
  ctx.fillStyle = '#22c55e';
  ctx.beginPath();
  ctx.moveTo(flagX - 3, flagDropY);
  ctx.lineTo(flagX - 34, flagDropY + 12);
  ctx.lineTo(flagX - 3, flagDropY + 24);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#dcfce7';
  ctx.lineWidth = 1.5;
  ctx.stroke();
}

function drawGroundTile(x, y, r, theme) {
  if (theme === 'suburbs') {
    ctx.fillStyle = '#b45309';
    ctx.fillRect(x, y, TILE, TILE);
    ctx.fillStyle = '#92400e';
    ctx.fillRect(x + 2, y + 14, 12, 10);
    ctx.fillRect(x + 17, y + 18, 12, 10);
    if (r === 13) {
      ctx.fillStyle = '#22c55e';
      ctx.fillRect(x, y, TILE, 8);
      ctx.fillStyle = '#4ade80';
      ctx.fillRect(x, y, TILE, 3);
    }
  } else if (theme === 'subway') {
    ctx.fillStyle = '#1e3a5f';
    ctx.fillRect(x, y, TILE, TILE);
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 2;
    ctx.strokeRect(x + 1, y + 1, TILE - 2, TILE - 2);
    if (r === 13) {
      ctx.fillStyle = '#facc15';
      ctx.fillRect(x, y, TILE, 4);
    }
  } else {
    ctx.fillStyle = '#334155';
    ctx.fillRect(x, y, TILE, TILE);
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(x + 3, y + 10, TILE - 6, 18);
    if (r === 13) {
      ctx.fillStyle = '#94a3b8';
      ctx.fillRect(x, y, TILE, 6);
    }
  }
}

function drawBrickTile(x, y, theme) {
  ctx.fillStyle = theme === 'subway' ? '#1d4ed8' : theme === 'rooftops' ? '#c2410c' : '#c84c0c';
  ctx.fillRect(x, y, TILE, TILE);
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.fillRect(x, y + 15, TILE, 2);
  ctx.fillRect(x + 15, y, 2, 15);
  ctx.fillRect(x + 7, y + 17, 2, 15);
  ctx.fillRect(x + 23, y + 17, 2, 15);
  ctx.fillStyle = 'rgba(255,255,255,0.22)';
  ctx.fillRect(x, y, TILE, 2);
}

function drawQuestionTile(x, y, shimmer) {
  ctx.fillStyle = shimmer > 0.5 ? '#f59e0b' : '#eab308';
  ctx.fillRect(x, y, TILE, TILE);
  ctx.strokeStyle = '#78350f';
  ctx.lineWidth = 2;
  ctx.strokeRect(x + 1, y + 1, TILE - 2, TILE - 2);
  ctx.fillStyle = '#fef08a';
  ctx.fillRect(x + 3, y + 3, 3, 3);
  ctx.fillRect(x + TILE - 6, y + 3, 3, 3);
  ctx.fillRect(x + 3, y + TILE - 6, 3, 3);
  ctx.fillRect(x + TILE - 6, y + TILE - 6, 3, 3);
  ctx.fillStyle = '#ffffff';
  ctx.font = '700 20px "Fredoka", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('?', x + TILE / 2, y + 23);
}

function drawPipeTile(x, y, ch, theme) {
  const base = theme === 'subway' ? '#0891b2' : '#16a34a';
  const hi = theme === 'subway' ? '#22d3ee' : '#4ade80';
  const dark = theme === 'subway' ? '#155e75' : '#14532d';
  const isLeft = ch === '[' || ch === '{';
  const isTop = ch === '[' || ch === ']';
  const pad = isTop ? 0 : 3;

  ctx.fillStyle = base;
  ctx.fillRect(x + (isLeft ? pad : 0), y, TILE - pad, TILE);
  ctx.fillStyle = hi;
  if (isLeft) ctx.fillRect(x + pad + 5, y, 6, TILE);
  ctx.fillStyle = dark;
  if (!isLeft) ctx.fillRect(x + TILE - pad - 6, y, 6, TILE);
  if (isTop) {
    ctx.fillStyle = dark;
    ctx.fillRect(x + (isLeft ? pad : 0), y + TILE - 3, TILE - pad, 3);
    ctx.fillStyle = hi;
    ctx.fillRect(x + (isLeft ? pad : 0), y, TILE - pad, 3);
  }
}

function drawMovingPlatforms() {
  for (const mp of state.level.movingPlatforms) {
    ctx.fillStyle = '#f59e0b';
    ctx.fillRect(mp.x, mp.y, mp.w, mp.h);
    ctx.fillStyle = '#fef08a';
    ctx.fillRect(mp.x + 2, mp.y + 2, mp.w - 4, 4);
    ctx.strokeStyle = '#78350f';
    ctx.lineWidth = 2;
    ctx.strokeRect(mp.x, mp.y, mp.w, mp.h);
  }
}

function drawGoalDecor(theme) {
  const bx = (state.level.flagCol + 2) * TILE;
  const by = 13 * TILE;
  // Bus stop shelter / Exit booth behind flagpole
  ctx.fillStyle = theme === 'subway' ? '#1e293b' : '#334155';
  ctx.fillRect(bx, by - 76, 92, 76);
  ctx.fillStyle = theme === 'suburbs' ? '#2563eb' : theme === 'subway' ? '#06b6d4' : '#f97316';
  ctx.fillRect(bx - 6, by - 86, 104, 14);
  // Glass window
  ctx.fillStyle = 'rgba(186, 230, 253, 0.55)';
  ctx.fillRect(bx + 10, by - 64, 72, 34);
  // Bench
  ctx.fillStyle = '#b45309';
  ctx.fillRect(bx + 16, by - 22, 60, 8);
  ctx.fillStyle = '#ffffff';
  ctx.font = '700 9px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.fillText(theme === 'suburbs' ? 'BUS STOP' : theme === 'subway' ? 'STATION' : 'SKYLINE', bx + 46, by - 76);
}

function drawItems(t) {
  for (const it of state.items) {
    if (!it.alive) continue;
    const cx = it.x + it.w / 2;
    const cy = it.y + it.h / 2;
    ctx.save();
    if (it.kind === 'coffee') {
      // Super Coffee cup (warm gold/brown with steam)
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(it.x + 3, it.y + 5, 16, 17);
      ctx.fillStyle = '#d97706';
      ctx.fillRect(it.x + 3, it.y + 10, 16, 7);
      ctx.fillStyle = '#78350f';
      ctx.fillRect(it.x + 2, it.y + 3, 18, 4);
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(it.x + 19, it.y + 13, 4, -Math.PI / 2, Math.PI / 2);
      ctx.stroke();
    } else {
      // Hot Espresso mug (fiery red/gold with animated steam)
      const pulse = 0.8 + 0.2 * Math.sin(t * 12);
      ctx.fillStyle = '#e11d48';
      ctx.fillRect(it.x + 3, it.y + 5, 16, 17);
      ctx.fillStyle = '#facc15';
      ctx.fillRect(it.x + 3, it.y + 11, 16, 5);
      ctx.strokeStyle = '#facc15';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(it.x + 19, it.y + 13, 4, -Math.PI / 2, Math.PI / 2);
      ctx.stroke();
      // Steam wisps
      ctx.strokeStyle = `rgba(254, 240, 138, ${pulse})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(cx - 3, it.y + 3);
      ctx.lineTo(cx - 1 + Math.sin(t * 10) * 2, it.y - 4);
      ctx.moveTo(cx + 3, it.y + 3);
      ctx.lineTo(cx + 5 - Math.sin(t * 10) * 2, it.y - 4);
      ctx.stroke();
    }
    ctx.restore();
  }
}

function drawCoinPops(t) {
  for (const cp of state.coinPops) {
    const w = Math.max(3, Math.abs(Math.cos(t * 18)) * 9);
    ctx.fillStyle = '#fde047';
    ctx.beginPath();
    ctx.ellipse(cp.x, cp.y, w, 10, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawMugs() {
  for (const m of state.mugs) {
    ctx.save();
    ctx.translate(m.x, m.y);
    ctx.rotate(m.rot);
    ctx.fillStyle = '#e11d48';
    ctx.fillRect(-6, -6, 12, 12);
    ctx.fillStyle = '#fde047';
    ctx.fillRect(-6, -2, 12, 4);
    ctx.restore();
  }
}

function drawEnemies(t) {
  for (const e of state.level.enemies) {
    if (!e.alive && !e.flipped) continue;
    if (e.x + e.w < state.cameraX - 40 || e.x > state.cameraX + W + 40) continue;

    // Ceiling silk thread for hanger spiders
    if (e.type === 'hanger' && e.alive) {
      ctx.strokeStyle = 'rgba(226, 232, 240, 0.75)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(e.x + e.w / 2, e.anchorY);
      ctx.lineTo(e.x + e.w / 2, e.y + 4);
      ctx.stroke();
    }

    ctx.save();
    const cx = e.x + e.w / 2;
    const cy = e.y + e.h / 2;
    ctx.translate(cx, cy);
    if (e.flipped) ctx.scale(1, -1);

    if (e.squishTimer > 0) {
      // Squished flat spider
      ctx.fillStyle = '#3b0764';
      ctx.beginPath();
      ctx.ellipse(0, e.h / 2 - 4, 15, 5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#f43f5e';
      ctx.fillRect(-5, e.h / 2 - 6, 3, 2);
      ctx.fillRect(2, e.h / 2 - 6, 3, 2);
      ctx.restore();
      continue;
    }

    if (e.shellState) {
      // Curled kickable silk-web ball
      ctx.fillStyle = '#f1f5f9';
      ctx.beginPath();
      ctx.arc(0, 2, 12, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#64748b';
      ctx.lineWidth = 1.8;
      ctx.stroke();
      const spin = e.shellState === 'sliding' ? t * 18 * e.dir : 0;
      ctx.rotate(spin);
      ctx.strokeStyle = '#94a3b8';
      ctx.beginPath();
      ctx.moveTo(-8, -4); ctx.lineTo(8, 6);
      ctx.moveTo(-6, 8); ctx.lineTo(7, -6);
      ctx.stroke();
      ctx.restore();
      continue;
    }

    const scuttle = Math.sin(t * 18 + e.id) * 3;
    const bodyCol = e.type === 'armored' ? '#0f766e' : e.type === 'hanger' ? '#4c1d95' : '#1e1b4b';
    const accentCol = e.type === 'armored' ? '#2dd4bf' : e.type === 'hanger' ? '#c084fc' : '#6366f1';

    // 8 animated scuttling spider legs (4 per side)
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 2.2;
    for (let side = -1; side <= 1; side += 2) {
      for (let leg = 0; leg < 4; leg++) {
        const ly = -5 + leg * 3.5;
        const wiggle = (leg % 2 === 0 ? scuttle : -scuttle) * side;
        ctx.beginPath();
        ctx.moveTo(side * 7, ly);
        ctx.lineTo(side * 14, ly - 4 + wiggle * 0.5);
        ctx.lineTo(side * 17, ly + 6 + wiggle);
        ctx.stroke();
      }
    }

    // Fuzzy spider body
    ctx.fillStyle = bodyCol;
    ctx.beginPath();
    ctx.ellipse(0, 0, 11, 9, 0, 0, Math.PI * 2);
    ctx.fill();

    // Carapace / markings
    ctx.fillStyle = accentCol;
    if (e.type === 'armored') {
      ctx.beginPath();
      ctx.arc(0, -3, 8, Math.PI, 0);
      ctx.fill();
    } else {
      ctx.fillRect(-5, -5, 10, 3);
    }

    // Glowing spider eyes (4 red/amber eyes)
    const look = e.dir * 2;
    ctx.fillStyle = e.type === 'armored' ? '#facc15' : '#fb7185';
    ctx.fillRect(-5 + look, -1, 3, 3);
    ctx.fillRect(2 + look, -1, 3, 3);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(-4 + look, -1, 1.5, 1.5);
    ctx.fillRect(3 + look, -1, 1.5, 1.5);

    ctx.restore();
  }
}

function drawDave(t) {
  if (player.invulnTimer > 0 && Math.floor(t * 20) % 2 === 0 && state.phase === 'playing') {
    return;
  }

  const isSuper = player.power >= 1;
  const isEspresso = player.power === 2;
  const cx = player.x + player.w / 2;
  const bottomY = player.y + player.h;

  ctx.save();
  ctx.translate(cx, bottomY);
  ctx.scale(player.facing, 1);

  // Subtle caffeinated aura for Super/Espresso Dave
  if (isSuper) {
    ctx.fillStyle = isEspresso
      ? `rgba(244, 63, 94, ${0.18 + 0.08 * Math.sin(t * 14)})`
      : `rgba(250, 204, 21, ${0.16 + 0.08 * Math.sin(t * 10)})`;
    ctx.beginPath();
    ctx.ellipse(0, -player.h / 2, 16, player.h * 0.56, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  const scaleY = isSuper ? 1.5 : 1.0;
  ctx.scale(1, scaleY);

  // Pose angles
  const air = !player.onGround;
  const swing = air ? 5 : Math.sin(player.runFrame) * (Math.abs(player.vx) > 20 ? 5.5 : 0);

  // Sneakers (white/red everyday running shoes)
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(-7 + swing, -4, 7, 4);
  ctx.fillRect(1 - swing, -4, 7, 4);
  ctx.fillStyle = '#ef4444';
  ctx.fillRect(-7 + swing, -2, 7, 2);
  ctx.fillRect(1 - swing, -2, 7, 2);

  // Blue jeans
  ctx.fillStyle = '#1d4ed8';
  ctx.fillRect(-6 + swing * 0.6, -11, 5, 7);
  ctx.fillRect(1 - swing * 0.6, -11, 5, 7);
  ctx.fillRect(-6, -13, 12, 4);

  // Polo shirt (sky blue for Regular, golden-amber for Super Coffee, crimson/gold for Hot Espresso)
  const poloColor = isEspresso ? '#e11d48' : isSuper ? '#f59e0b' : '#0284c7';
  const collarColor = isEspresso ? '#fde047' : '#e0f2fe';
  ctx.fillStyle = poloColor;
  ctx.fillRect(-7, -21, 14, 9);
  // Polo collar
  ctx.fillStyle = collarColor;
  ctx.fillRect(-3, -21, 7, 3);

  // Swinging arm (or raised jump/throw arm)
  ctx.fillStyle = '#fbdcc4';
  const armY = air || player.throwAnim > 0 ? -22 : -18 + swing * 0.3;
  ctx.fillRect(4, armY, 4, 6);

  // Head
  ctx.fillStyle = '#fbdcc4';
  ctx.fillRect(-6, -29, 12, 9);

  // Short brown everyday hair
  ctx.fillStyle = '#451a03';
  ctx.fillRect(-7, -31, 14, 4);
  ctx.fillRect(-7, -28, 3, 4);

  // Eyes (blinking occasionally)
  if (player.blinkTimer > 0) {
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(1, -26, 2, 2.5);
  } else {
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(1, -25, 2.5, 1);
  }
  // Friendly smile (or surprised 'o' when skidding)
  ctx.fillStyle = '#7c2d12';
  if (player.skidding) {
    ctx.fillRect(1, -22.5, 2, 2);
  } else {
    ctx.fillRect(1, -22, 3, 1.2);
  }

  ctx.restore();
}

function drawParticles() {
  for (const p of state.particles) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
    ctx.fillStyle = p.color;
    ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
    ctx.restore();
  }
}

function drawPopups() {
  for (const pop of state.popups) {
    ctx.save();
    ctx.globalAlpha = Math.min(1, (pop.life / pop.maxLife) * 1.4);
    ctx.font = `700 ${Math.round(13 * pop.scale)}px "JetBrains Mono", monospace`;
    ctx.textAlign = 'center';
    ctx.fillStyle = '#020617';
    ctx.fillText(pop.text, pop.x + 1, pop.y + 1);
    ctx.fillStyle = pop.color;
    ctx.fillText(pop.text, pop.x, pop.y);
    ctx.restore();
  }
}

function drawStageBanner() {
  ctx.save();
  ctx.fillStyle = 'rgba(5, 10, 24, 0.84)';
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = '#38bdf8';
  ctx.font = '700 34px "Fredoka", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(state.bannerTitle, W / 2, H / 2 - 14);
  ctx.fillStyle = '#fde047';
  ctx.font = '700 15px "JetBrains Mono", monospace';
  ctx.fillText(state.bannerSub, W / 2, H / 2 + 18);
  ctx.fillStyle = '#cbd5e1';
  ctx.font = '600 13px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(`LIVES ♥ ${state.lives}`, W / 2, H / 2 + 48);
  ctx.restore();
}

// =========================================================================
// HUD SYNC & PAUSE / MUTE CONTROLS
// =========================================================================
function syncHud() {
  const timeInt = Math.ceil(state.time);
  const key = `${state.score}|${state.coins}|${state.level.meta.world}|${state.lives}|${timeInt}|${player.power}|${highScore}|${state.dashBitzEarned}`;
  if (key === state.lastHudKey) return;
  state.lastHudKey = key;

  elScore.textContent = String(state.score).padStart(6, '0');
  elCoins.textContent = `×${String(state.coins).padStart(2, '0')}`;
  elWorld.textContent = state.level.meta.world;
  elLives.textContent = `♥${state.lives}`;
  elTime.textContent = String(timeInt).padStart(3, '0');
  elBest.textContent = highScore.toLocaleString();
  elDb.textContent = `+${state.dashBitzEarned} DB`;

  elPower.classList.remove('super', 'espresso');
  if (player.power === 2) {
    elPower.textContent = '🔥 HOT ESPRESSO';
    elPower.classList.add('espresso');
  } else if (player.power === 1) {
    elPower.textContent = '☕ SUPER COFFEE';
    elPower.classList.add('super');
  } else {
    elPower.textContent = '👕 REGULAR';
  }
}

function syncMuteIcon() {
  btnMute.textContent = isMuted() ? '🔇' : '🔊';
}

function setPaused(paused) {
  if (paused && state.phase === 'playing') {
    state.phase = 'paused';
    pauseOverlay.hidden = false;
    releaseAllInputs();
  } else if (!paused && state.phase === 'paused') {
    state.phase = 'playing';
    pauseOverlay.hidden = true;
    lastTime = performance.now();
  }
}

function releaseAllInputs() {
  keys.left = keys.right = keys.jump = keys.sprint = false;
  touchInput.left = touchInput.right = touchInput.jump = touchInput.sprint = false;
  leftTouchCluster?.releaseAll?.();
  rightTouchCluster?.releaseAll?.();
}

// =========================================================================
// MOBILE TOUCH CONTROLS (Left/Right + Sprint/Mug & Jump below canvas)
// =========================================================================
const leftTouchCluster = createActionButtons(
  [
    {
      id: 'left',
      icon: '◀',
      label: 'Left',
      ariaLabel: 'Move Left',
      size: 60,
      onPress: () => { daveAudio.unlock(); touchInput.left = true; },
      onRelease: () => { touchInput.left = false; },
    },
    {
      id: 'right',
      icon: '▶',
      label: 'Right',
      ariaLabel: 'Move Right',
      size: 60,
      onPress: () => { daveAudio.unlock(); touchInput.right = true; },
      onRelease: () => { touchInput.right = false; },
    },
  ],
  { side: 'left', bottom: 'calc(14px + env(safe-area-inset-bottom, 0px))', gap: 10 },
);

const rightTouchCluster = createActionButtons(
  [
    {
      id: 'sprint',
      icon: '☕',
      label: 'Run/Mug',
      ariaLabel: 'Sprint or Throw Hot Espresso',
      variant: 'gold',
      size: 58,
      onPress: () => {
        daveAudio.unlock();
        touchInput.sprint = true;
        tryThrowEspresso();
      },
      onRelease: () => { touchInput.sprint = false; },
    },
    {
      id: 'jump',
      icon: '▲',
      label: 'Jump',
      ariaLabel: 'Jump',
      variant: 'primary',
      size: 64,
      onPress: () => {
        daveAudio.unlock();
        touchInput.jump = true;
        jumpBufferTimer = JUMP_BUFFER;
      },
      onRelease: () => { touchInput.jump = false; },
    },
  ],
  { side: 'right', bottom: 'calc(14px + env(safe-area-inset-bottom, 0px))', gap: 10 },
);

function setTouchControlsVisible(visible) {
  leftTouchCluster.setVisible(visible);
  rightTouchCluster.setVisible(visible);
}
setTouchControlsVisible(false);

// =========================================================================
// KEYBOARD & BUTTON EVENT BINDINGS
// =========================================================================
window.addEventListener('keydown', (e) => {
  const code = e.code;
  if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space'].includes(code)) {
    e.preventDefault();
  }

  if (code === 'KeyM') {
    toggleMute();
    syncMuteIcon();
    return;
  }

  if (code === 'KeyP' || code === 'Escape') {
    if (state.phase === 'playing') setPaused(true);
    else if (state.phase === 'paused') setPaused(false);
    return;
  }

  if (code === 'KeyR' && (state.phase === 'gameover' || state.phase === 'victory')) {
    const isWin = state.phase === 'victory';
    if (isWin) state.loopCount += 1;
    startNewRun(isWin ? 0 : selectedStartWorld, isWin);
    return;
  }

  if (code === 'ArrowLeft' || code === 'KeyA') keys.left = true;
  if (code === 'ArrowRight' || code === 'KeyD') keys.right = true;
  if (code === 'ShiftLeft' || code === 'ShiftRight' || code === 'KeyX') {
    if (!keys.sprint) tryThrowEspresso();
    keys.sprint = true;
  }
  if (code === 'Space' || code === 'ArrowUp' || code === 'KeyW' || code === 'KeyZ') {
    if (jumpReleasedSincePress) {
      jumpBufferTimer = JUMP_BUFFER;
      jumpReleasedSincePress = false;
    }
    keys.jump = true;
  }
});

window.addEventListener('keyup', (e) => {
  const code = e.code;
  if (code === 'ArrowLeft' || code === 'KeyA') keys.left = false;
  if (code === 'ArrowRight' || code === 'KeyD') keys.right = false;
  if (code === 'ShiftLeft' || code === 'ShiftRight' || code === 'KeyX') keys.sprint = false;
  if (code === 'Space' || code === 'ArrowUp' || code === 'KeyW' || code === 'KeyZ') {
    keys.jump = false;
    jumpReleasedSincePress = true;
  }
});

// Auto-pause on tab hide or window blur
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    releaseAllInputs();
    if (state.phase === 'playing') setPaused(true);
  } else {
    lastTime = performance.now();
    scheduleLoop();
  }
});
window.addEventListener('blur', () => {
  releaseAllInputs();
  if (state.phase === 'playing') setPaused(true);
});

// UI Buttons
document.querySelectorAll('.world-pill').forEach((btn) => {
  btn.addEventListener('click', () => {
    selectedStartWorld = Number(btn.dataset.world) || 0;
    document.querySelectorAll('.world-pill').forEach((b) => b.classList.toggle('active', b === btn));
    loadWorld(selectedStartWorld, { keepPower: false, showBanner: false });
    state.phase = 'start';
    syncHud();
  });
});

document.getElementById('btn-start').addEventListener('click', () => startNewRun(selectedStartWorld, false));
btnPause.addEventListener('click', () => {
  if (state.phase === 'playing') setPaused(true);
  else if (state.phase === 'paused') setPaused(false);
});
document.getElementById('btn-resume').addEventListener('click', () => setPaused(false));
document.getElementById('btn-pause-restart').addEventListener('click', () => {
  pauseOverlay.hidden = true;
  loadWorld(state.levelIndex, { keepPower: false, showBanner: true });
});
document.getElementById('btn-pause-home').addEventListener('click', () => { window.location.href = 'home.html'; });
btnRetry.addEventListener('click', () => {
  const isWin = state.phase === 'victory';
  if (isWin) state.loopCount += 1;
  startNewRun(isWin ? 0 : selectedStartWorld, isWin);
});
document.getElementById('btn-go-home').addEventListener('click', () => { window.location.href = 'home.html'; });
document.getElementById('btn-leave').addEventListener('click', () => { window.location.href = 'home.html'; });
btnMute.addEventListener('click', () => {
  toggleMute();
  syncMuteIcon();
});

// =========================================================================
// MAIN RAF LOOP
// =========================================================================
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

  const dt = Math.min(0.04, Math.max(0, (now - lastTime) / 1000));
  lastTime = now;
  const t = now / 1000;

  if (state.phase === 'stage_banner') {
    state.bannerTimer -= dt;
    if (state.bannerTimer <= 0) {
      state.phase = 'playing';
    }
  } else if (state.phase === 'playing') {
    if (state.hitstop > 0) {
      state.hitstop = Math.max(0, state.hitstop - dt);
    } else {
      updatePlaying(dt, t);
    }
  } else if (state.phase === 'flagpole') {
    state.flagTimer -= dt;
    const poleBottomY = 12 * TILE - player.h;
    if (player.y < poleBottomY) {
      player.y = Math.min(poleBottomY, player.y + 170 * dt);
    } else {
      player.x += 95 * dt;
      player.runFrame += dt * 10;
    }
    updateBumpsAndFx(dt);
    if (state.flagTimer <= 0) {
      if (state.levelIndex + 1 < LEVELS.length) {
        loadWorld(state.levelIndex + 1, { keepPower: true, showBanner: true });
      } else {
        finalizeRun(true, `Regular Dave conquered all 3 worlds (Loop ${state.loopCount}) and made it to work on time!`);
      }
    }
  } else if (state.phase === 'dying') {
    state.deathTimer -= dt;
    player.vy += 1200 * dt;
    player.y += player.vy * dt;
    updateBumpsAndFx(dt);
    if (state.deathTimer <= 0) {
      state.lives -= 1;
      if (state.lives > 0) {
        loadWorld(state.levelIndex, { keepPower: false, showBanner: true });
      } else {
        finalizeRun(false, state.deathReason || 'Dave missed the bus!');
      }
    }
  }

  render(t);
  syncHud();
}

// Initial preview render behind Start Overlay
syncMuteIcon();
resetPlayerAtSpawn(false);
syncHud();
scheduleLoop();
