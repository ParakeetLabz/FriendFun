// DashBlox Galaga — Classic Arcade Space Shooter with Dive-Bombers, Tractor Beam & Dual-Fighter Rescue.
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
recordWorldPlayed(session.username, 'galaga', 'Galaga', 'galaga.html');

const canvas = document.getElementById('galaga-canvas');
const ctx = canvas.getContext('2d');
const W = 540;
const H = 720;
canvas.width = W;
canvas.height = H;

const bestKey = `bv_galaga_best_${session.username}`;
let highScore = (() => {
  try { return Number(localStorage.getItem(bestKey)) || 0; } catch { return 0; }
})();
let lastScoreSync = 0;
const mp = createMultiplayer({
  roomId: 'galaga-arcade',
  scene: null,
  session,
});

// Retro SFX helpers
let ac = null;
function playTone(f1, f2, dur, type = 'square', vol = 0.08) {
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
    o.frequency.exponentialRampToValueAtTime(Math.max(30, f2), t + dur);
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(ac.destination);
    o.start(t);
    o.stop(t + dur + 0.03);
  } catch { /* ignore */ }
}

// Starfield
const stars = Array.from({ length: 90 }, () => ({
  x: Math.random() * W,
  y: Math.random() * H,
  s: 1 + Math.random() * 2,
  spd: 35 + Math.random() * 95,
  col: ['#ffffff', '#38bdf8', '#facc15', '#f472b6'][Math.floor(Math.random() * 4)],
}));

// Game State
const state = {
  running: false,
  paused: false,
  over: false,
  score: 0,
  dashBitz: 0,
  wave: 1,
  lives: 3,
  dual: false,
  invuln: 0,
  fireCd: 0,
  waveBanner: 0,
};

const player = { x: W / 2, y: H - 62, speed: 340 };
const bullets = [];
const eBullets = [];
const enemies = [];
const particles = [];
const popups = [];
let shake = 0;
let streak = 0;
let streakTimer = 0;
const keys = new Set();
let touchFiring = false;
let touchTargetX = null;

function setGalagaTouchX(clientX) {
  const rect = canvas.getBoundingClientRect();
  touchTargetX = ((clientX - rect.left) / rect.width) * W;
}

canvas.addEventListener('pointerdown', (e) => {
  if (e.pointerType === 'mouse') return;
  touchFiring = true;
  setGalagaTouchX(e.clientX);
});
canvas.addEventListener('pointermove', (e) => {
  if (!touchFiring || e.pointerType === 'mouse') return;
  setGalagaTouchX(e.clientX);
});
const stopGalagaTouch = () => { touchFiring = false; touchTargetX = null; };
canvas.addEventListener('pointerup', stopGalagaTouch);
canvas.addEventListener('pointercancel', stopGalagaTouch);

const pauseOverlay = document.getElementById('pause-overlay');
function togglePause(forceState) {
  if (!state.running) return;
  const next = typeof forceState === 'boolean' ? forceState : !state.paused;
  state.paused = next;
  pauseOverlay.hidden = !next;
  if (next) { keys.clear(); touchFiring = false; touchTargetX = null; }
}

window.addEventListener('keydown', (e) => {
  if (['ArrowLeft', 'ArrowRight', 'KeyA', 'KeyD', 'Space'].includes(e.code)) e.preventDefault();
  keys.add(e.code);
  if ((e.code === 'Escape' || e.code === 'KeyP') && !e.repeat) {
    togglePause();
  }
  if (e.code === 'KeyM') {
    const m = sfx.toggleMute();
    btnMute.textContent = m ? '🔇' : '🔊';
  }
  if ((e.code === 'Space' || e.code === 'Enter') && !state.running) startGame();
});
window.addEventListener('keyup', (e) => keys.delete(e.code));
window.addEventListener('blur', () => {
  keys.clear();
  touchFiring = false;
  touchTargetX = null;
  if (state.running && !state.paused) togglePause(true);
});

function spawnBurst(x, y, col, n = 14) {
  for (let i = 0; i < n; i++) {
    if (particles.length >= 180) particles.shift();
    const a = Math.random() * Math.PI * 2;
    const sp = 55 + Math.random() * 190;
    particles.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 0.48, maxLife: 0.48, col, ring: false });
  }
  if (particles.length >= 180) particles.shift();
  particles.push({ x, y, r: 4, maxR: 32, life: 0.28, maxLife: 0.28, col, ring: true });
}

function addPopup(x, y, text, col = '#fde047') {
  if (popups.length >= 30) popups.shift();
  popups.push({ x, y, text, col, life: 0.75 });
}

function spawnWave(wave) {
  enemies.length = 0;
  eBullets.length = 0;
  state.waveBanner = 2.0;

  // 4 rows: Boss Galagas (top), Butterflies (middle), Bees (bottom 2)
  const cols = 8;
  const startX = 76;
  const gapX = 56;

  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < cols; c++) {
      if (r === 0 && (c === 0 || c === 7)) continue; // 6 Bosses on top
      const type = r === 0 ? 'boss' : r === 1 ? 'butterfly' : 'bee';
      const hx = startX + c * gapX;
      const hy = 90 + r * 44;
      enemies.push({
        type,
        hx,
        hy,
        x: hx + (c % 2 ? 220 : -220),
        y: -40 - r * 35,
        hp: type === 'boss' ? 2 : 1,
        maxHp: type === 'boss' ? 2 : 1,
        mode: 'enter', // 'enter' | 'form' | 'dive' | 'beam'
        vx: 0,
        vy: 0,
        diveT: 0,
        beamT: 0,
        hasCaptured: false,
      });
    }
  }
}

function startGame() {
  state.running = true;
  state.paused = false;
  state.over = false;
  state.score = 0;
  state.dashBitz = 0;
  state.wave = 1;
  state.lives = 3;
  state.dual = false;
  state.invuln = 1.5;
  state.fireCd = 0;
  player.x = W / 2;
  bullets.length = 0;
  eBullets.length = 0;
  particles.length = 0;
  popups.length = 0;
  streak = 0;
  streakTimer = 0;
  shake = 0;
  diveTimer = 2.0;
  keys.clear();
  document.getElementById('start-overlay').hidden = true;
  document.getElementById('gameover-overlay').hidden = true;
  pauseOverlay.hidden = true;
  spawnWave(1);
  sfx.unlock();
  sfx.click();
}

function awardPoints(pts) {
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
      submitCloudScore('galaga', session.username, highScore);
    }
  }
}

function hitPlayer() {
  if (state.invuln > 0) return;
  spawnBurst(player.x, player.y, '#38bdf8', 22);
  shake = 9 * getJuiceMultiplier();
  streak = 0;
  sfx.oof();
  hapticPattern('crash');
  flashEdgeVignette('danger', 0.85);
  if (state.dual) {
    state.dual = false;
    state.invuln = 2.0;
    return;
  }
  state.lives -= 1;
  state.invuln = 2.2;
  if (state.lives <= 0) {
    state.running = false;
    state.over = true;
    submitLeaderboardScore('galaga', state.score, null, session);
    completeStarterStep(session.username, 'play_game');
    const runXp = Math.max(10, Math.min(80, Math.floor(state.score / 50)));
    const xpRes = awardXp(session.username, runXp);
    if (xpRes?.leveledUp) sfx.levelUp();
    checkAutoBadges(session.username, { score: state.score, coins: state.dashBitz });
    if (state.score >= 1500) {
      mp.announceActivity?.(`${session.displayName} blasted ${state.score.toLocaleString()} pts (Wave ${state.wave}) in Galaga!`, '🚀');
    }
    document.getElementById('go-score').textContent =
      `Score: ${state.score.toLocaleString()} (Best: ${highScore.toLocaleString()}) • Wave ${state.wave} • +${state.dashBitz} DashBitz`;
    document.getElementById('gameover-overlay').hidden = false;
  }
}

const elScore = document.getElementById('hud-score');
const elBest = document.getElementById('hud-best');
const elWave = document.getElementById('hud-wave');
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
  state.dual = true;
  state.invuln = Math.max(state.invuln, 3.5);
  awardPoints(250);
});
document.getElementById('btn-leave').onclick = () => { location.href = 'home.html'; };
document.getElementById('btn-go-home').onclick = () => { location.href = 'home.html'; };

// Drawing Helpers
function drawShip(x, y, scale = 1, captured = false) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  // Wings
  ctx.fillStyle = captured ? '#ef4444' : '#f8fafc';
  ctx.beginPath();
  ctx.moveTo(0, -18);
  ctx.lineTo(16, 12);
  ctx.lineTo(6, 8);
  ctx.lineTo(0, 14);
  ctx.lineTo(-6, 8);
  ctx.lineTo(-16, 12);
  ctx.closePath();
  ctx.fill();
  // Cockpit & Stripes
  ctx.fillStyle = captured ? '#fca5a5' : '#38bdf8';
  ctx.fillRect(-3, -6, 6, 12);
  ctx.fillStyle = '#ef4444';
  ctx.fillRect(-13, 4, 4, 7);
  ctx.fillRect(9, 4, 4, 7);
  ctx.restore();
}

function drawEnemy(e, t) {
  ctx.save();
  ctx.translate(e.x, e.y);
  const flap = Math.sin(t * 10 + e.hx) * 3;
  if (e.type === 'boss') {
    ctx.fillStyle = e.hp === 2 ? '#22c55e' : '#3b82f6';
    ctx.beginPath();
    ctx.moveTo(0, -16);
    ctx.lineTo(18, 2 + flap * 0.5);
    ctx.lineTo(11, 14);
    ctx.lineTo(-11, 14);
    ctx.lineTo(-18, 2 + flap * 0.5);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#facc15';
    ctx.fillRect(-7, -5, 4, 5);
    ctx.fillRect(3, -5, 4, 5);
    if (e.hasCaptured) drawShip(0, -24, 0.65, true);
  } else if (e.type === 'butterfly') {
    ctx.fillStyle = '#ef4444';
    ctx.fillRect(-12, -8, 24, 14);
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(-15, -4 + flap * 0.4, 7, 10);
    ctx.fillRect(8, -4 + flap * 0.4, 7, 10);
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(-4, -10, 8, 6);
  } else {
    ctx.fillStyle = '#facc15';
    ctx.fillRect(-10, -8, 20, 14);
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(-13, -3 + flap * 0.4, 6, 8);
    ctx.fillRect(7, -3 + flap * 0.4, 6, 8);
    ctx.fillStyle = '#ef4444';
    ctx.fillRect(-5, -2, 3, 4);
    ctx.fillRect(2, -2, 3, 4);
  }
  ctx.restore();
}

let last = performance.now();
let diveTimer = 2.0;

function loop(now) {
  requestAnimationFrame(loop);
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  const t = now / 1000;

  // Clear & Stars
  ctx.save();
  if (shake > 0.2) {
    ctx.translate((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake);
    shake *= Math.pow(0.04, dt);
  } else {
    shake = 0;
  }
  ctx.fillStyle = '#030712';
  ctx.fillRect(0, 0, W, H);
  for (const s of stars) {
    s.y += s.spd * dt * (state.running ? 1.35 : 0.4);
    if (s.y > H) { s.y = 0; s.x = Math.random() * W; }
    ctx.fillStyle = s.col;
    ctx.fillRect(s.x, s.y, s.s, s.s);
  }

  if (state.running && !state.paused) {
    state.invuln = Math.max(0, state.invuln - dt);
    state.fireCd = Math.max(0, state.fireCd - dt);
    state.waveBanner = Math.max(0, state.waveBanner - dt);
    if (streakTimer > 0) {
      streakTimer -= dt;
      if (streakTimer <= 0) streak = 0;
    }

    // Move Player
    let dir = 0;
    if (keys.has('ArrowLeft') || keys.has('KeyA')) dir -= 1;
    if (keys.has('ArrowRight') || keys.has('KeyD')) dir += 1;
    const margin = state.dual ? 36 : 22;
    if (touchTargetX !== null) {
      player.x = Math.max(margin, Math.min(W - margin, touchTargetX));
    } else {
      player.x = Math.max(margin, Math.min(W - margin, player.x + dir * player.speed * dt));
    }

    // Shoot
    if ((keys.has('Space') || keys.has('KeyZ') || touchFiring) && state.fireCd <= 0 && bullets.length < (state.dual ? 8 : 4)) {
      state.fireCd = 0.16;
      playTone(880, 320, 0.09, 'square', 0.06);
      if (state.dual) {
        bullets.push({ x: player.x - 16, y: player.y - 18 }, { x: player.x + 16, y: player.y - 18 });
      } else {
        bullets.push({ x: player.x, y: player.y - 18 });
      }
    }

    // Update Bullets
    for (let i = bullets.length - 1; i >= 0; i--) {
      const b = bullets[i];
      b.y -= 620 * dt;
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(b.x - 2, b.y - 8, 4, 14);
      if (b.y < -20) bullets.splice(i, 1);
    }

    // Trigger Dive-Bombers
    diveTimer -= dt;
    if (diveTimer <= 0) {
      diveTimer = Math.max(0.7, 2.1 - state.wave * 0.15);
      const pool = enemies.filter((e) => e.mode === 'form');
      if (pool.length > 0) {
        const pick = pool[Math.floor(Math.random() * pool.length)];
        if (pick.type === 'boss' && !state.dual && !pick.hasCaptured && Math.random() < 0.35) {
          pick.mode = 'beam';
          pick.beamT = 2.6;
        } else {
          pick.mode = 'dive';
          pick.diveT = 0;
          playTone(540, 280, 0.22, 'sawtooth', 0.05);
        }
      }
    }

    // Update Enemies
    const sway = Math.sin(t * 1.8) * 28;
    for (let i = enemies.length - 1; i >= 0; i--) {
      const e = enemies[i];
      if (e.mode === 'enter') {
        e.x += (e.hx + sway - e.x) * Math.min(1, 5 * dt);
        e.y += (e.hy - e.y) * Math.min(1, 5 * dt);
        if (Math.hypot(e.hx + sway - e.x, e.hy - e.y) < 3) e.mode = 'form';
      } else if (e.mode === 'form') {
        e.x = e.hx + sway;
        e.y = e.hy;
      } else if (e.mode === 'beam') {
        e.x += (player.x - e.x) * Math.min(1, 2.2 * dt);
        e.y += (H * 0.56 - e.y) * Math.min(1, 3.5 * dt);
        e.beamT -= dt;
        // Draw Tractor Beam
        if (e.beamT < 2.0) {
          ctx.fillStyle = 'rgba(56, 189, 248, 0.28)';
          ctx.beginPath();
          ctx.moveTo(e.x - 8, e.y + 16);
          ctx.lineTo(e.x + 8, e.y + 16);
          ctx.lineTo(e.x + 42, H - 30);
          ctx.lineTo(e.x - 42, H - 30);
          ctx.closePath();
          ctx.fill();
          if (Math.abs(player.x - e.x) < 36 && !e.hasCaptured && !state.dual && state.invuln <= 0) {
            e.hasCaptured = true;
            hitPlayer();
          }
        }
        if (e.beamT <= 0) e.mode = 'enter';
      } else if (e.mode === 'dive') {
        e.diveT += dt;
        e.y += (210 + state.wave * 18) * dt;
        e.x += Math.sin(e.diveT * 5) * 140 * dt;
        if (eBullets.length < 40 && Math.random() < (1.2 + state.wave * 0.25) * dt) {
          const ang = Math.atan2(player.y - e.y, player.x - e.x);
          eBullets.push({ x: e.x, y: e.y + 12, vx: Math.cos(ang) * 240, vy: Math.sin(ang) * 240 });
        }
        if (e.y > H + 30) { e.y = -30; e.mode = 'enter'; }
      }

      drawEnemy(e, t);

      // Bullet vs Enemy
      let dead = false;
      for (let bi = bullets.length - 1; bi >= 0; bi--) {
        const b = bullets[bi];
        if (Math.abs(b.x - e.x) < 19 && Math.abs(b.y - e.y) < 16) {
          bullets.splice(bi, 1);
          e.hp -= 1;
          if (e.hp <= 0) {
            streak += 1;
            streakTimer = 2.4;
            const mult = streak >= 8 ? 2.5 : streak >= 4 ? 1.5 : 1;
            const basePts = e.type === 'boss' ? 150 : e.type === 'butterfly' ? 80 : 50;
            const totalPts = Math.round((e.mode === 'dive' ? basePts * 2 : basePts) * mult);
            awardPoints(totalPts);
            addPopup(e.x, e.y - 8, `+${totalPts}${mult > 1 ? ` (${mult}x)` : ''}`, e.type === 'boss' ? '#4ade80' : '#fde047');
            spawnBurst(e.x, e.y, e.type === 'boss' ? '#22c55e' : '#facc15', 16);
            if (e.type === 'boss') {
              shake = Math.max(shake, 4.5 * getJuiceMultiplier());
              hapticPattern('combo');
              flashEdgeVignette('combo', 0.6);
            }
            sfx.coin(Math.min(8, streak));
            if (e.hasCaptured) {
              state.dual = true;
              addPopup(e.x, e.y - 26, '🚀 DUAL FIGHTER!', '#38bdf8');
              sfx.reward();
              hapticPattern('win');
              flashEdgeVignette('boost', 0.7);
            }
            enemies.splice(i, 1);
            dead = true;
          } else {
            addPopup(e.x, e.y - 10, 'SHIELD HIT!', '#38bdf8');
            playTone(620, 420, 0.07, 'square', 0.05);
          }
          break;
        }
      }
      if (dead) continue;

      // Enemy vs Player collision
      const hitW = state.dual ? 28 : 16;
      if (Math.abs(e.x - player.x) < hitW + 12 && Math.abs(e.y - player.y) < 22) {
        spawnBurst(e.x, e.y, '#ef4444', 12);
        enemies.splice(i, 1);
        hitPlayer();
      }
    }

    // Enemy Bullets
    for (let i = eBullets.length - 1; i >= 0; i--) {
      const eb = eBullets[i];
      eb.x += eb.vx * dt;
      eb.y += eb.vy * dt;
      ctx.fillStyle = '#f43f5e';
      ctx.beginPath(); ctx.arc(eb.x, eb.y, 4, 0, Math.PI * 2); ctx.fill();
      if (eb.y > H + 20 || eb.x < -20 || eb.x > W + 20) {
        eBullets.splice(i, 1);
        continue;
      }
      const hitW = state.dual ? 26 : 13;
      if (Math.abs(eb.x - player.x) < hitW && Math.abs(eb.y - player.y) < 14) {
        eBullets.splice(i, 1);
        hitPlayer();
      }
    }

    // Next Wave
    if (enemies.length === 0) {
      state.wave += 1;
      state.dashBitz += 10;
      addCoins(session.username, 10);
      updateChallengeProgress(session.username, 'coins', 10);
      const xpRes = awardXp(session.username, 35);
      sfx.win();
      if (xpRes?.leveledUp) sfx.levelUp();
      hapticPattern('win');
      flashEdgeVignette('win', 0.75);
      spawnWave(state.wave);
    }

    // Draw Remote Co-Op Wingmen Ships
    for (const r of mp.remotes.values()) {
      const rx = Math.max(24, Math.min(W - 24, r.targetPos.x || W / 2));
      ctx.save();
      ctx.globalAlpha = 0.55;
      drawShip(rx, player.y + 4, 0.88);
      ctx.fillStyle = r.color || '#38bdf8';
      ctx.font = 'bold 11px Fredoka, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(r.displayName || r.username || 'Wingman', rx, player.y + 26);
      ctx.restore();
    }

    // Draw Player
    if (state.invuln <= 0 || Math.floor(t * 14) % 2 === 0) {
      if (state.dual) {
        drawShip(player.x - 16, player.y, 0.95);
        drawShip(player.x + 16, player.y, 0.95);
      } else {
        drawShip(player.x, player.y, 1);
      }
    }

    if (state.waveBanner > 0) {
      ctx.fillStyle = '#38bdf8';
      ctx.font = 'bold 28px Fredoka, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(`WAVE ${state.wave}`, W / 2, H * 0.45);
    }
  }

  // Particles & Shockwave Rings
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.life -= dt;
    if (p.ring) {
      const prog = 1 - Math.max(0, p.life / p.maxLife);
      ctx.strokeStyle = p.col;
      ctx.lineWidth = 2;
      ctx.globalAlpha = Math.max(0, 1 - prog);
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r + (p.maxR - p.r) * prog, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 1;
    } else {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      ctx.fillStyle = p.col;
      ctx.globalAlpha = Math.max(0, p.life / (p.maxLife || 0.45));
      ctx.fillRect(p.x - 2, p.y - 2, 4, 4);
      ctx.globalAlpha = 1;
    }
    if (p.life <= 0) particles.splice(i, 1);
  }

  // Score Popups
  for (let i = popups.length - 1; i >= 0; i--) {
    const pop = popups[i];
    pop.life -= dt;
    pop.y -= 34 * dt;
    ctx.save();
    ctx.globalAlpha = Math.max(0, pop.life / 0.75);
    ctx.font = 'bold 13px "JetBrains Mono", monospace';
    ctx.fillStyle = pop.col;
    ctx.textAlign = 'center';
    ctx.fillText(pop.text, pop.x, pop.y);
    ctx.restore();
    if (pop.life <= 0) popups.splice(i, 1);
  }
  ctx.restore();

  // HUD
  mp.update(dt, { x: player.x, y: player.y, z: 0 }, 0, 'idle', 0, state.wave, state.score);
  const hudKey = `${state.score}|${highScore}|${state.wave}|${state.lives}|${state.dual}|${state.dashBitz}`;
  if (hudKey !== state._lastHudKey) {
    state._lastHudKey = hudKey;
    elScore.textContent = state.score.toLocaleString();
    elBest.textContent = highScore.toLocaleString();
    elWave.textContent = state.wave;
    elLives.textContent = '🚀'.repeat(Math.max(0, state.lives)) + (state.dual ? ' +DUAL' : '');
    elCoins.textContent = `+${state.dashBitz} DB`;
  }
}

requestAnimationFrame(loop);
