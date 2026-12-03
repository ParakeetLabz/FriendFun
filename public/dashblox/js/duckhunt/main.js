// Duck Hunt Arcade — Layered Canvas Shooter, 3 Duck Tiers, Combo Multiplier & Dog Reactions.
import {
  requireSession, getCoins, addCoins, awardXp,
  updateChallengeProgress, recordWorldPlayed, completeStarterStep, checkAutoBadges,
} from '../auth.js';
import { sfx, haptic } from '../core/audio.js';
import { flashEdgeVignette, resizeCanvas2D } from '../core/vfx2d.js';
import { getJuiceMultiplier, prefersReducedMotion } from '../settings.js';
import { submitLeaderboardScore } from '../supabase.js';

const session = requireSession() || { username: 'Guest', displayName: 'Guest' };
recordWorldPlayed(session.username, 'duckhunt', 'Duck Hunt Arcade', 'duckhunt.html');
completeStarterStep(session.username, 'play_game');

const $ = (id) => document.getElementById(id);
const canvas = $('duck-canvas');
const ctx = canvas.getContext('2d');

const elName = $('hud-name');
const elCoins = $('hud-coins');
const elBest = $('hud-best');
const elWave = $('hud-wave');
const elScore = $('hud-score');
const elShells = $('dh-shells');
const elDucksBar = $('dh-ducks-bar');
const elCombo = $('hud-combo');
const elBanner = $('dh-banner');
const elOverlay = $('dh-overlay');
const elOverTitle = $('dh-over-title');
const elOverSub = $('dh-over-sub');

const BEST_KEY = `bv_duckhunt_best_${session.username}`;
let bestScore = Number(localStorage.getItem(BEST_KEY)) || 0;
let totalCoins = getCoins(session.username);

const state = {
  wave: 1,
  score: 0,
  combo: 1,
  shells: 3,
  flightIndex: 0, // 0..4 (2 ducks per flight = 10 per wave)
  waveResults: [], // 'hit' | 'miss'
  ducks: [],
  feathers: [],
  floats: [],
  clouds: [],
  flashAlpha: 0,
  dogTimer: 0,
  dogMode: 'happy', // 'happy' | 'laugh'
  dogCaught: 0,
  bannerTimer: 0,
  nextFlightTimer: 0,
  shakeTime: 0,
  shakeMag: 0,
  paused: false,
  gameOver: false,
  mouseX: innerWidth / 2,
  mouseY: innerHeight / 2,
};

let viewW = innerWidth;
let viewH = innerHeight;

function addShake(mag, dur = 0.16) {
  if (prefersReducedMotion()) return;
  const mult = getJuiceMultiplier();
  if (mult <= 0) return;
  state.shakeMag = Math.max(state.shakeMag, mag * mult);
  state.shakeTime = Math.max(state.shakeTime, dur);
}

function togglePause(force) {
  if (state.gameOver) return;
  const next = typeof force === 'boolean' ? force : !state.paused;
  if (next === state.paused) return;
  state.paused = next;
  if (!next) last = performance.now();
}

function resize() {
  viewW = innerWidth;
  viewH = innerHeight;
  resizeCanvas2D(canvas, viewW, viewH, 2);
}
window.addEventListener('resize', resize);
resize();

for (let i = 0; i < 6; i++) {
  state.clouds.push({
    x: Math.random() * innerWidth,
    y: 70 + Math.random() * 140,
    s: 0.7 + Math.random() * 0.7,
    v: 12 + Math.random() * 18,
  });
}

function showBanner(msg, sec = 1.8) {
  elBanner.textContent = msg;
  elBanner.hidden = false;
  state.bannerTimer = sec;
}

function updateHUD() {
  elName.textContent = session.displayName || session.username;
  elCoins.textContent = `${totalCoins.toLocaleString()} DB`;
  elBest.textContent = bestScore.toLocaleString();
  elWave.textContent = `WAVE ${state.wave}`;
  elScore.textContent = `${state.score.toLocaleString()} pts`;
  elShells.textContent = `🔫 ${'🟠'.repeat(state.shells)}${'⚫'.repeat(Math.max(0, 3 - state.shells))}`;
  elCombo.textContent = `Combo x${state.combo}`;

  elDucksBar.innerHTML = '';
  for (let i = 0; i < 10; i++) {
    const pip = document.createElement('span');
    const r = state.waveResults[i];
    pip.className = `dh-pip${r ? ` ${r}` : ''}`;
    elDucksBar.appendChild(pip);
  }
}

function spawnFlight() {
  if (state.gameOver) return;
  if (state.flightIndex >= 5) {
    finishWave();
    return;
  }
  state.shells = 3;
  state.ducks = [];
  const grassY = viewH * 0.78;

  for (let i = 0; i < 2; i++) {
    const roll = Math.random();
    const kind = roll < 0.14 ? 'gold' : (roll < 0.45 ? 'swift' : 'mallard');
    const baseSpeed = (kind === 'gold' ? 270 : (kind === 'swift' ? 225 : 175)) * (1 + (state.wave - 1) * 0.11);
    const dir = Math.random() < 0.5 ? 1 : -1;
    const vx = dir * baseSpeed * (0.7 + Math.random() * 0.4);
    const vy = -(110 + Math.random() * 110);
    state.ducks.push({
      kind,
      x: viewW * (0.2 + Math.random() * 0.6),
      y: grassY - 10,
      vx,
      vy,
      radius: kind === 'gold' ? 26 : 30,
      points: kind === 'gold' ? 500 : (kind === 'swift' ? 200 : 100),
      alive: true,
      falling: false,
      escaped: false,
      age: 0,
      wingPhase: Math.random() * Math.PI * 2,
    });
  }
  updateHUD();
}

function finishWave() {
  const hits = state.waveResults.filter((r) => r === 'hit').length;
  const required = Math.min(8, 5 + Math.floor(state.wave / 2));
  if (hits < required) {
    state.gameOver = true;
    sfx.oof?.();
    if (state.score > bestScore) {
      bestScore = state.score;
      localStorage.setItem(BEST_KEY, String(bestScore));
    }
    submitLeaderboardScore('duckhunt', state.score, null, session);
    elOverTitle.textContent = `Wave ${state.wave} Ended!`;
    elOverSub.textContent = `Hit ${hits}/10 ducks (needed ${required}). Final Score: ${state.score.toLocaleString()} pts!`;
    elOverlay.hidden = false;
    updateHUD();
    return;
  }

  const perfect = hits === 10;
  const reward = (perfect ? 50 : 20) + state.wave * 5;
  totalCoins = addCoins(session.username, reward);
  awardXp(session.username, perfect ? 45 : 25);
  updateChallengeProgress(session.username, 'coins', reward);
  checkAutoBadges(session.username, { firstWin: true, coins: totalCoins });
  sfx.win();
  flashEdgeVignette('win', 0.55);
  showBanner(perfect ? `🏆 PERFECT WAVE! +${reward} DB!` : `🎉 Wave ${state.wave} Cleared! +${reward} DB!`, 2.2);

  state.wave += 1;
  state.flightIndex = 0;
  state.waveResults = [];
  state.nextFlightTimer = 1.6;
  updateHUD();
}

function shootAt(px, py) {
  if (state.paused || state.gameOver || state.dogTimer > 0 || state.shells <= 0) return;
  if (!state.ducks.some((d) => d.alive)) return;

  state.shells -= 1;
  state.flashAlpha = 0.45;
  sfx.hit?.(true);
  haptic(12);

  let hitAny = false;
  for (const d of state.ducks) {
    if (!d.alive) continue;
    if (Math.hypot(px - d.x, py - d.y) <= d.radius + 16) {
      d.alive = false;
      d.falling = true;
      hitAny = true;
      const pts = d.points * state.combo;
      state.score += pts;
      const hitCombo = state.combo;
      state.combo = Math.min(5, state.combo + 1);
      if (state.score > bestScore) {
        bestScore = state.score;
        localStorage.setItem(BEST_KEY, String(bestScore));
      }
      if (d.kind === 'gold') {
        totalCoins = addCoins(session.username, 10);
        state.floats.push({ x: d.x, y: d.y - 14, text: `👑 +${pts} (+10 DB!)`, color: '#fde047', size: 24, life: 1.15 });
        addShake(6, 0.2);
        flashEdgeVignette('combo', 0.65);
      } else {
        const label = hitCombo >= 2 ? `+${pts} x${hitCombo}` : `+${pts}`;
        state.floats.push({ x: d.x, y: d.y - 14, text: label, color: hitCombo >= 3 ? '#facc15' : '#4ade80', size: hitCombo >= 2 ? 22 : 20, life: 0.95 });
        if (hitCombo >= 2) {
          addShake(Math.min(5, 1.8 + hitCombo * 0.7), 0.14);
          if (hitCombo >= 3) flashEdgeVignette('combo', 0.35);
        }
      }
      sfx.coin(2);
      for (let f = 0; f < 10; f++) {
        const a = Math.random() * Math.PI * 2;
        const spd = 60 + Math.random() * 140;
        state.feathers.push({
          x: d.x,
          y: d.y,
          vx: Math.cos(a) * spd,
          vy: Math.sin(a) * spd - 40,
          color: d.kind === 'gold' ? '#facc15' : (d.kind === 'swift' ? '#38bdf8' : '#854d0e'),
          life: 0.7,
        });
      }
      break;
    }
  }

  if (!hitAny) {
    state.combo = 1;
    state.floats.push({ x: px, y: py - 10, text: 'MISS', color: '#f87171', life: 0.65 });
  }

  // If out of shells, remaining live ducks fly away!
  if (state.shells <= 0) {
    for (const d of state.ducks) {
      if (d.alive) {
        d.escaped = true;
        d.vy = -340;
      }
    }
  }
  updateHUD();
}

function resetGame() {
  state.wave = 1;
  state.score = 0;
  state.combo = 1;
  state.shells = 3;
  state.flightIndex = 0;
  state.waveResults = [];
  state.ducks = [];
  state.feathers = [];
  state.floats = [];
  state.dogTimer = 0;
  state.nextFlightTimer = 0;
  state.shakeTime = 0;
  state.shakeMag = 0;
  state.paused = false;
  state.gameOver = false;
  elOverlay.hidden = true;
  showBanner('🦆 WAVE 1 — SHOOT THE DUCKS!', 2.0);
  updateHUD();
  spawnFlight();
}

canvas.addEventListener('pointerdown', (e) => {
  sfx.unlock();
  if (state.paused) {
    togglePause(false);
    return;
  }
  state.mouseX = e.clientX;
  state.mouseY = e.clientY;
  shootAt(e.clientX, e.clientY);
});
canvas.addEventListener('pointermove', (e) => {
  state.mouseX = e.clientX;
  state.mouseY = e.clientY;
});
function isTypingTarget(el) {
  return !!el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable === true);
}

window.addEventListener('keydown', (e) => {
  if (isTypingTarget(e.target)) return;
  if ((e.code === 'KeyP' || e.code === 'Escape') && !e.repeat && !state.gameOver) {
    if (e.code === 'Escape' && document.querySelector('.db-switcher[open]')) return;
    e.preventDefault();
    togglePause();
    return;
  }
  if (e.code === 'KeyR' && !e.repeat && state.gameOver) {
    e.preventDefault();
    resetGame();
  }
});

$('btn-mute').addEventListener('click', () => {
  const m = sfx.toggleMute();
  $('btn-mute').textContent = m ? '🔇' : '🔊';
});
$('btn-restart').addEventListener('click', resetGame);

function drawDuck(d) {
  ctx.save();
  ctx.translate(d.x, d.y);
  const flip = d.vx < 0 ? -1 : 1;
  ctx.scale(flip, 1);

  const bodyCol = d.kind === 'gold' ? '#facc15' : (d.kind === 'swift' ? '#0284c7' : '#78350f');
  const headCol = d.kind === 'gold' ? '#fef08a' : (d.kind === 'swift' ? '#38bdf8' : '#15803d');
  const wingY = d.falling ? 4 : Math.sin(d.wingPhase) * 12;

  // Body
  ctx.fillStyle = bodyCol;
  ctx.beginPath();
  ctx.ellipse(0, 0, 22, 13, 0, 0, Math.PI * 2);
  ctx.fill();

  // Wing
  ctx.fillStyle = d.kind === 'gold' ? '#eab308' : '#e2e8f0';
  ctx.beginPath();
  ctx.ellipse(-4, wingY - 4, 13, 7, -0.3, 0, Math.PI * 2);
  ctx.fill();

  // Head
  ctx.fillStyle = headCol;
  ctx.beginPath();
  ctx.arc(17, -10, 10, 0, Math.PI * 2);
  ctx.fill();

  // Beak
  ctx.fillStyle = '#f97316';
  ctx.beginPath();
  ctx.moveTo(25, -12);
  ctx.lineTo(36, -8);
  ctx.lineTo(25, -5);
  ctx.closePath();
  ctx.fill();

  // Eye
  ctx.fillStyle = d.falling ? '#ef4444' : '#0f172a';
  ctx.beginPath();
  ctx.arc(20, -12, 2.3, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

let last = performance.now();
let rafId = null;
function stopLoop() {
  if (rafId !== null) {
    cancelAnimationFrame(rafId);
    rafId = null;
  }
}
function startLoop() {
  if (rafId === null && !document.hidden) {
    last = performance.now();
    rafId = requestAnimationFrame(loop);
  }
}
document.addEventListener('visibilitychange', () => {
  if (document.hidden) stopLoop();
  else startLoop();
});

function loop(now) {
  rafId = null;
  if (document.hidden) return;
  rafId = requestAnimationFrame(loop);
  const rawDt = Math.min(0.05, (now - last) / 1000);
  last = now;
  const dt = state.paused ? 0 : rawDt;

  if (state.bannerTimer > 0 && !state.paused) {
    state.bannerTimer -= dt;
    if (state.bannerTimer <= 0) elBanner.hidden = true;
  }
  if (state.flashAlpha > 0 && !state.paused) state.flashAlpha = Math.max(0, state.flashAlpha - dt * 2.5);
  if (state.shakeTime > 0 && !state.paused) {
    state.shakeTime = Math.max(0, state.shakeTime - dt);
    if (state.shakeTime <= 0) state.shakeMag = 0;
  }
  if (state.nextFlightTimer > 0 && !state.paused) {
    state.nextFlightTimer -= dt;
    if (state.nextFlightTimer <= 0) spawnFlight();
  }

  const W = viewW;
  const H = viewH;
  const grassY = H * 0.78;

  ctx.save();
  if (state.shakeTime > 0 && !state.paused) {
    const sx = (Math.random() - 0.5) * 2 * state.shakeMag;
    const sy = (Math.random() - 0.5) * 2 * state.shakeMag;
    ctx.translate(sx, sy);
  }

  // Sky Gradient (cached by wave % 3 and grassY)
  if (!loop._skyGrad || loop._skyWave !== (state.wave % 3) || loop._skyY !== grassY) {
    loop._skyWave = state.wave % 3;
    loop._skyY = grassY;
    const sg = ctx.createLinearGradient(0, 0, 0, grassY);
    if (loop._skyWave === 1) {
      sg.addColorStop(0, '#0284c7');
      sg.addColorStop(1, '#bae6fd');
    } else if (loop._skyWave === 2) {
      sg.addColorStop(0, '#4c1d95');
      sg.addColorStop(1, '#fb923c');
    } else {
      sg.addColorStop(0, '#0f172a');
      sg.addColorStop(1, '#312e81');
    }
    loop._skyGrad = sg;
  }
  ctx.fillStyle = loop._skyGrad;
  ctx.fillRect(0, 0, W, H);

  // Clouds
  ctx.fillStyle = 'rgba(255,255,255,0.72)';
  for (const c of state.clouds) {
    c.x += c.v * dt;
    if (c.x > W + 100) c.x = -100;
    ctx.beginPath();
    ctx.arc(c.x, c.y, 24 * c.s, 0, Math.PI * 2);
    ctx.arc(c.x + 22 * c.s, c.y - 8 * c.s, 28 * c.s, 0, Math.PI * 2);
    ctx.arc(c.x + 48 * c.s, c.y, 22 * c.s, 0, Math.PI * 2);
    ctx.fill();
  }

  // Distant Hills
  ctx.fillStyle = '#14532d';
  ctx.beginPath();
  ctx.moveTo(0, grassY);
  ctx.quadraticCurveTo(W * 0.25, grassY - 110, W * 0.55, grassY);
  ctx.quadraticCurveTo(W * 0.8, grassY - 85, W, grassY);
  ctx.lineTo(W, H);
  ctx.lineTo(0, H);
  ctx.fill();

  // Update & Draw Ducks
  if (!state.gameOver && state.dogTimer <= 0 && state.ducks.length > 0) {
    let allDone = true;
    for (const d of state.ducks) {
      if (d.alive) {
        allDone = false;
        d.age += dt;
        d.wingPhase += dt * 16;
        d.x += d.vx * dt;
        d.y += d.vy * dt;
        if (!d.escaped) {
          if (d.x < 35 || d.x > W - 35) d.vx *= -1;
          if (d.y < 75 || d.y > grassY - 35) d.vy *= -1;
          if (d.age > 6.5) {
            d.escaped = true;
            d.vy = -340;
          }
        } else if (d.y < -50) {
          d.alive = false;
        }
      } else if (d.falling) {
        allDone = false;
        d.y += 420 * dt;
        if (d.y > grassY + 30) d.falling = false;
      }
    }

    if (allDone) {
      let caught = 0;
      for (const d of state.ducks) {
        const wasHit = !d.escaped && d.y >= grassY;
        state.waveResults.push(wasHit ? 'hit' : 'miss');
        if (wasHit) caught++;
      }
      state.flightIndex += 1;
      state.dogCaught = caught;
      state.dogMode = caught > 0 ? 'happy' : 'laugh';
      state.dogTimer = 1.1;
      updateHUD();
    }
  }

  for (const d of state.ducks) {
    if (d.alive || d.falling) drawDuck(d);
  }

  // Hunting Dog Pop-Up
  if (state.dogTimer > 0) {
    state.dogTimer -= dt;
    const pop = Math.sin(Math.min(1, 1 - state.dogTimer / 1.1) * Math.PI);
    const dx = W / 2;
    const dy = grassY + 36 - pop * 62;
    ctx.fillStyle = '#b45309';
    ctx.beginPath();
    ctx.arc(dx, dy, 26, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fde68a';
    ctx.font = '700 24px Fredoka, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(state.dogMode === 'happy' ? `🐶+${state.dogCaught}🦆` : '🐶😂', dx, dy + 8);
    if (state.dogTimer <= 0) spawnFlight();
  }

  // Foreground Grass
  ctx.fillStyle = '#16a34a';
  ctx.fillRect(0, grassY, W, H - grassY);
  ctx.fillStyle = '#15803d';
  for (let gx = 0; gx < W; gx += 26) {
    ctx.beginPath();
    ctx.moveTo(gx, grassY + 6);
    ctx.lineTo(gx + 13, grassY - 18);
    ctx.lineTo(gx + 26, grassY + 6);
    ctx.fill();
  }

  // Feathers & Float Text
  for (let i = state.feathers.length - 1; i >= 0; i--) {
    const f = state.feathers[i];
    f.life -= dt;
    f.x += f.vx * dt;
    f.y += f.vy * dt;
    f.vy += 180 * dt;
    if (f.life <= 0) { state.feathers.splice(i, 1); continue; }
    ctx.fillStyle = f.color;
    ctx.globalAlpha = Math.max(0, f.life);
    ctx.fillRect(f.x, f.y, 7, 4);
  }
  ctx.globalAlpha = 1;

  ctx.textAlign = 'center';
  for (let i = state.floats.length - 1; i >= 0; i--) {
    const fl = state.floats[i];
    if (!state.paused) {
      fl.life -= dt;
      fl.y -= 42 * dt;
      if (fl.life <= 0) { state.floats.splice(i, 1); continue; }
    }
    ctx.font = `800 ${fl.size || 20}px Fredoka, sans-serif`;
    ctx.globalAlpha = Math.min(1, fl.life * 1.5);
    ctx.lineWidth = 4;
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.85)';
    ctx.strokeText(fl.text, fl.x, fl.y);
    ctx.fillStyle = fl.color;
    ctx.fillText(fl.text, fl.x, fl.y);
  }
  ctx.globalAlpha = 1;

  // Muzzle Flash
  if (state.flashAlpha > 0) {
    ctx.fillStyle = `rgba(255,255,255,${state.flashAlpha})`;
    ctx.fillRect(0, 0, W, H);
  }

  ctx.restore();

  if (state.paused) {
    ctx.fillStyle = 'rgba(2, 6, 23, 0.62)';
    ctx.fillRect(0, 0, W, H);
    const cardW = Math.min(340, W - 32);
    const cardH = 128;
    const cx = (W - cardW) / 2;
    const cy = (H - cardH) / 2;
    ctx.fillStyle = 'rgba(15, 23, 42, 0.92)';
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.roundRect(cx, cy, cardW, cardH, 16);
    ctx.fill();
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.fillStyle = '#f8fafc';
    ctx.font = '800 30px Fredoka, sans-serif';
    ctx.fillText('⏸ PAUSED', W / 2, cy + 54);
    ctx.fillStyle = '#cbd5e1';
    ctx.font = '600 15px Fredoka, sans-serif';
    ctx.fillText('Press P / Esc or Click to Resume', W / 2, cy + 92);
    return;
  }

  // Crosshair Reticle
  ctx.strokeStyle = '#ef4444';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(state.mouseX, state.mouseY, 18, 0, Math.PI * 2);
  ctx.moveTo(state.mouseX - 24, state.mouseY);
  ctx.lineTo(state.mouseX + 24, state.mouseY);
  ctx.moveTo(state.mouseX, state.mouseY - 24);
  ctx.lineTo(state.mouseX, state.mouseY + 24);
  ctx.stroke();
}

resetGame();
startLoop();
