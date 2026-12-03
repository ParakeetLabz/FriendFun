// Monster Brawl — Blooket-style Top-Down Arena Survivor + Quiz-to-Upgrade Loop.
import { requireSession, addCoins, awardXp, updateChallengeProgress, recordWorldPlayed, completeStarterStep, checkAutoBadges } from '../auth.js';
import { ruinsSfx } from '../ruins/audio.js';
import { sfx, haptic, hapticPattern } from '../core/audio.js';
import { flashEdgeVignette } from '../core/vfx2d.js';
import { getJuiceMultiplier } from '../settings.js';
import { submitCloudScore, submitLeaderboardScore } from '../supabase.js';
import { createMultiplayer } from '../multiplayer.js';
import { initSecrets, bindWordSecret, showSecretToast } from '../core/secrets.js';

function safeGet(key) {
  try { return localStorage.getItem(key); } catch { return null; }
}
function safeSet(key, val) {
  try { localStorage.setItem(key, String(val)); } catch { /* ignore */ }
}

const session = requireSession();
if (!session) {
  location.replace('index.html');
  throw new Error('Session required');
}
recordWorldPlayed(session.username, 'brawl', 'Monster Brawl', 'brawl.html');

const canvas = document.getElementById('brawl-canvas');
const ctx = canvas.getContext('2d');
const W = 800;
const H = 540;
canvas.width = W;
canvas.height = H;

const bestKey = `bv_brawl_best_${session.username}`;
let bestScore = Number(safeGet(bestKey)) || 0;
let lastScoreSync = 0;
const mp = createMultiplayer({
  roomId: 'monster-brawl',
  scene: null,
  session,
});

// Quick Quiz Bank (Blooket-style fast questions)
function makeQuestion() {
  const roll = Math.random();
  if (roll < 0.55) {
    const a = 2 + Math.floor(Math.random() * 12);
    const b = 2 + Math.floor(Math.random() * 12);
    const op = Math.random() < 0.5 ? '+' : '×';
    const ans = op === '+' ? a + b : a * b;
    const set = new Set([ans]);
    while (set.size < 4) set.add(Math.max(1, ans + ((Math.floor(Math.random() * 9) - 4) || 2)));
    return { q: `${a} ${op} ${b} = ?`, choices: [...set].sort(() => Math.random() - 0.5).map(String), ans: String(ans) };
  }
  const bank = [
    { q: 'Closest planet to the Sun?', choices: ['Mercury', 'Mars', 'Venus', 'Earth'], ans: 'Mercury' },
    { q: 'Chemical symbol for Water?', choices: ['H₂O', 'CO₂', 'O₂', 'NaCl'], ans: 'H₂O' },
    { q: 'Binary 1010 equals?', choices: ['10', '8', '12', '6'], ans: '10' },
    { q: 'Largest ocean on Earth?', choices: ['Pacific', 'Atlantic', 'Indian', 'Arctic'], ans: 'Pacific' },
    { q: 'Capital of Japan?', choices: ['Tokyo', 'Kyoto', 'Seoul', 'Osaka'], ans: 'Tokyo' },
    { q: 'Hardest natural mineral?', choices: ['Diamond', 'Quartz', 'Gold', 'Iron'], ans: 'Diamond' },
    { q: 'JS keyword for constant?', choices: ['const', 'let', 'var', 'int'], ans: 'const' },
  ];
  const pick = bank[Math.floor(Math.random() * bank.length)];
  return { q: pick.q, choices: [...pick.choices].sort(() => Math.random() - 0.5), ans: pick.ans };
}

const ABILITIES = [
  { id: 'fireball', name: 'Fireball', icon: '🔥', desc: '+1 Fireball bolt & +25% fire damage' },
  { id: 'blades', name: 'Orbiting Blades', icon: '🌀', desc: '+1 spinning blade around your hero' },
  { id: 'lightning', name: 'Chain Lightning', icon: '⚡', desc: 'Zaps nearby monsters every 1.4s' },
  { id: 'nova', name: 'Frost Nova', icon: '❄️', desc: 'Pulses an icy knockback ring around you' },
  { id: 'speed', name: 'Swift Boots', icon: '👟', desc: '+20% movement speed' },
  { id: 'heal', name: 'Heart Berry', icon: '❤️', desc: '+30 Max HP and heal +40 HP' },
];

const state = {
  running: false,
  paused: false,
  time: 0,
  nextBossTime: 60,
  kills: 0,
  score: 0,
  dashBitz: 0,
  level: 1,
  xp: 0,
  xpNeed: 25,
};

const hero = {
  x: W / 2,
  y: H / 2,
  r: 14,
  hp: 100,
  maxHp: 100,
  speed: 205,
  invuln: 0,
  weapons: { fireball: 1, blades: 0, lightning: 0, nova: 0 },
  fireCd: 0,
  boltCd: 0,
  novaCd: 0,
};

let monsters = [];
let shots = [];
let gems = [];
let flashes = [];
let dmgTexts = [];
let spawnT = 0;
const keys = new Set();
let touchTarget = null;

function setBrawlTouch(e) {
  const rect = canvas.getBoundingClientRect();
  touchTarget = {
    x: ((e.clientX - rect.left) / rect.width) * W,
    y: ((e.clientY - rect.top) / rect.height) * H,
  };
}
canvas.addEventListener('pointerdown', (e) => {
  if (e.pointerType === 'mouse') return;
  setBrawlTouch(e);
});
canvas.addEventListener('pointermove', (e) => {
  if (!touchTarget || e.pointerType === 'mouse') return;
  setBrawlTouch(e);
});
const clearBrawlTouch = () => { touchTarget = null; };
canvas.addEventListener('pointerup', clearBrawlTouch);
canvas.addEventListener('pointercancel', clearBrawlTouch);

const pauseOverlay = document.getElementById('pause-overlay');
let rafId = null;
function isLoopActive() {
  return state.running && !state.paused && quizModal.hidden && upgradeModal.hidden;
}
function stopLoop() {
  if (rafId !== null) {
    cancelAnimationFrame(rafId);
    rafId = null;
  }
}
function startLoop() {
  if (!isLoopActive() || rafId !== null) return;
  last = performance.now();
  rafId = requestAnimationFrame(loop);
}

function safeIsMuted() {
  try { return Boolean(ruinsSfx.muted); } catch { return safeGet('bv_muted') === '1'; }
}
function safeToggleMute() {
  try { return Boolean(ruinsSfx.toggleMute()); } catch { return safeIsMuted(); }
}

function togglePause(forceState) {
  if (!state.running || !quizModal.hidden || !upgradeModal.hidden) return;
  const next = typeof forceState === 'boolean' ? forceState : !state.paused;
  state.paused = next;
  pauseOverlay.hidden = !next;
  if (next) {
    keys.clear();
    touchTarget = null;
    stopLoop();
    renderFrame(0, performance.now());
  } else {
    startLoop();
  }
}

window.addEventListener('keydown', (e) => {
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
  keys.add(e.code);
  if ((e.code === 'Escape' || e.code === 'KeyP') && !e.repeat) {
    if (e.code === 'Escape' && document.querySelector('.db-switcher[open]')) return;
    togglePause();
  }
  if (e.code === 'KeyM' && !e.repeat) {
    const m = safeToggleMute();
    btnMute.textContent = m ? '🔇' : '🔊';
  }
});
window.addEventListener('keyup', (e) => keys.delete(e.code));
window.addEventListener('blur', () => {
  keys.clear();
  touchTarget = null;
  if (state.running && !state.paused && quizModal.hidden && upgradeModal.hidden) togglePause(true);
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    keys.clear();
    touchTarget = null;
    if (state.running && !state.paused && quizModal.hidden && upgradeModal.hidden) togglePause(true);
  }
});
window.addEventListener('resize', () => {
  if (!isLoopActive()) renderFrame(0, performance.now());
});

const elHp = document.getElementById('hud-hp');
const elLvl = document.getElementById('hud-lvl');
const elTime = document.getElementById('hud-time');
const elKills = document.getElementById('hud-kills');
const elCoins = document.getElementById('hud-coins');
const elXpFill = document.getElementById('xp-fill');
const quizModal = document.getElementById('quiz-modal');
const upgradeModal = document.getElementById('upgrade-modal');
const btnMute = document.getElementById('btn-mute');
btnMute.textContent = safeIsMuted() ? '🔇' : '🔊';
btnMute.onclick = () => {
  const m = safeToggleMute();
  btnMute.textContent = m ? '🔇' : '🔊';
};

function startGame() {
  try { ruinsSfx.unlock(); } catch { /* ignore */ }
  state.running = true;
  state.paused = false;
  state.time = 0;
  state.nextBossTime = 60;
  state.kills = 0;
  state.score = 0;
  state.dashBitz = 0;
  state.level = 1;
  state.xp = 0;
  state.xpNeed = 25;

  hero.x = W / 2; hero.y = H / 2;
  hero.hp = 100; hero.maxHp = 100; hero.speed = 205; hero.invuln = 0;
  hero.weapons = { fireball: 1, blades: 0, lightning: 0, nova: 0 };
  hero.fireCd = 0; hero.boltCd = 0; hero.novaCd = 0;
  monsters = []; shots = []; gems = []; flashes = []; dmgTexts = []; spawnT = 0;
  keys.clear(); touchTarget = null;

  document.getElementById('start-overlay').hidden = true;
  document.getElementById('gameover-overlay').hidden = true;
  pauseOverlay.hidden = true;
  quizModal.hidden = true;
  upgradeModal.hidden = true;
  try { ruinsSfx.click(); } catch { /* ignore */ }
  startLoop();
}

function spawnMonster(forceBoss = false) {
  const side = Math.floor(Math.random() * 4);
  let x = 0, y = 0;
  if (side === 0) { x = Math.random() * W; y = -20; }
  else if (side === 1) { x = W + 20; y = Math.random() * H; }
  else if (side === 2) { x = Math.random() * W; y = H + 20; }
  else { x = -20; y = Math.random() * H; }

  const scale = 1 + state.time * 0.025;
  const r = Math.random();
  const type = forceBoss ? 'boss' : (state.time > 45 && r < 0.15 ? 'golem' : r < 0.45 ? 'bat' : 'slime');
  const hpBase = type === 'boss' ? 420 : type === 'golem' ? 85 : type === 'bat' ? 18 : 28;
  monsters.push({
    x,
    y,
    type,
    r: type === 'boss' ? 30 : type === 'golem' ? 20 : type === 'bat' ? 11 : 14,
    hp: Math.round(hpBase * scale),
    maxHp: Math.round(hpBase * scale),
    spd: type === 'boss' ? 74 : type === 'bat' ? 128 : type === 'golem' ? 62 : 90,
    col: type === 'boss' ? '#e11d48' : type === 'golem' ? '#a855f7' : type === 'bat' ? '#f43f5e' : '#22c55e',
    xp: type === 'boss' ? 120 : type === 'golem' ? 18 : 7,
  });
}

let brawlTrauma = 0;
let brawlHitStop = 0;

function damageMonster(m, dmg, kb = 0) {
  m.hp -= dmg;
  m.flash = 0.06;
  if (dmg >= 6) {
    if (dmgTexts.length >= 60) dmgTexts.shift();
    dmgTexts.push({
      x: m.x + (Math.random() - 0.5) * 14,
      y: m.y - m.r - 4,
      text: `-${Math.round(dmg)}`,
      col: dmg >= 40 ? '#fde047' : '#f8fafc',
      life: 0.55,
    });
  }
  if (kb > 0) {
    const a = Math.atan2(m.y - hero.y, m.x - hero.x);
    m.x += Math.cos(a) * kb;
    m.y += Math.sin(a) * kb;
  }
  if (m.hp <= 0) {
    state.kills += 1;
    state.score += m.xp * 10;
    const jm = getJuiceMultiplier();
    if (m.type === 'boss') {
      brawlTrauma = Math.min(1, brawlTrauma + 0.7 * jm);
      brawlHitStop = 0.065 * Math.min(1.25, jm);
      flashEdgeVignette('combo', 0.75);
      hapticPattern('win');
    } else if (state.kills % 10 === 0) {
      flashEdgeVignette('combo', 0.45);
      hapticPattern('combo');
    }
    updateChallengeProgress(session.username, 'bot_kos', 1);
    if (state.score > bestScore) {
      bestScore = state.score;
      safeSet(bestKey, bestScore);
      if (Date.now() - lastScoreSync > 4000) {
        lastScoreSync = Date.now();
        submitCloudScore('brawl', session.username, bestScore);
      }
    }
    if (m.type === 'boss') {
      state.dashBitz += 10;
      addCoins(session.username, 10);
      dmgTexts.push({ x: m.x, y: m.y - 26, text: '👑 BOSS +10 DB!', col: '#fde047', life: 1.4 });
      sfx.win();
    }
    if (gems.length >= 150) gems.shift();
    gems.push({ x: m.x, y: m.y, xp: m.xp });
    const idx = monsters.indexOf(m);
    if (idx >= 0) monsters.splice(idx, 1);
  }
}

function openQuizLevelUp() {
  state.paused = true;
  state.level += 1;
  state.xp -= state.xpNeed;
  state.xpNeed = Math.round(state.xpNeed * 1.35);

  const q = makeQuestion();
  document.getElementById('q-prompt').textContent = q.q;
  const grid = document.getElementById('q-choices');
  grid.innerHTML = '';
  q.choices.forEach((ch) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'btn';
    btn.textContent = ch;
    btn.onclick = () => {
      quizModal.hidden = true;
      if (ch === q.ans) {
        ruinsSfx.relic();
        sfx.coin(state.level);
        haptic(15);
        state.dashBitz += 8;
        addCoins(session.username, 8);
        awardXp(session.username, 20);
        updateChallengeProgress(session.username, 'coins', 8);
        openUpgradePicker(3);
      } else {
        ruinsSfx.hurt();
        openUpgradePicker(1); // Wrong answer = only 1 random choice!
      }
    };
    grid.appendChild(btn);
  });
  quizModal.hidden = false;
}

function openUpgradePicker(count) {
  const grid = document.getElementById('up-choices');
  grid.innerHTML = '';
  document.getElementById('up-title').textContent = count === 3 ? '✅ Correct! Choose an Upgrade!' : '❌ Missed! Take Consolation Boost';
  const picks = [...ABILITIES].sort(() => Math.random() - 0.5).slice(0, count);
  picks.forEach((ab) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'up-card';
    btn.innerHTML = `<div style="font-size:2rem;">${ab.icon}</div><strong>${ab.name}</strong><span style="font-size:.82rem;color:#cbd5e1;">${ab.desc}</span>`;
    btn.onclick = () => {
      if (ab.id === 'speed') hero.speed += 35;
      else if (ab.id === 'heal') { hero.maxHp += 30; hero.hp = Math.min(hero.maxHp, hero.hp + 40); }
      else hero.weapons[ab.id] += 1;
      upgradeModal.hidden = true;
      state.paused = false;
      try { ruinsSfx.forge(); } catch { /* ignore */ }
      startLoop();
    };
    grid.appendChild(btn);
  });
  upgradeModal.hidden = false;
}

document.getElementById('btn-start').onclick = startGame;
document.getElementById('btn-retry').onclick = startGame;
document.getElementById('btn-pause').onclick = () => togglePause();
document.getElementById('btn-resume').onclick = () => togglePause(false);
document.getElementById('btn-pause-retry').onclick = startGame;
document.getElementById('btn-pause-home').onclick = () => { location.href = 'home.html'; };
window.addEventListener('dashblox:match-start', () => startGame());
window.addEventListener('dashblox:coop-boost', (e) => {
  const sender = e.detail?.sender || 'A friend';
  hero.hp = Math.min(hero.maxHp, hero.hp + 35);
  state.score += 150;
  ruinsSfx.relic();
});
document.getElementById('btn-leave').onclick = () => { location.href = 'home.html'; };
document.getElementById('btn-go-home').onclick = () => { location.href = 'home.html'; };

let last = performance.now();
function loop(now) {
  rafId = null;
  const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
  last = now;
  const t = now / 1000;

  if (state.running && !state.paused && brawlHitStop <= 0) {
    state.time += dt;
    hero.invuln = Math.max(0, hero.invuln - dt);

    // Move Hero
    let mx = 0, my = 0;
    if (keys.has('ArrowLeft') || keys.has('KeyA')) mx -= 1;
    if (keys.has('ArrowRight') || keys.has('KeyD')) mx += 1;
    if (keys.has('ArrowUp') || keys.has('KeyW')) my -= 1;
    if (keys.has('ArrowDown') || keys.has('KeyS')) my += 1;
    if (!mx && !my && touchTarget) {
      const dx = touchTarget.x - hero.x;
      const dy = touchTarget.y - hero.y;
      if (Math.hypot(dx, dy) > 8) { mx = dx; my = dy; }
    }
    if (mx || my) {
      const len = Math.hypot(mx, my);
      hero.x = Math.max(18, Math.min(W - 18, hero.x + (mx / len) * hero.speed * dt));
      hero.y = Math.max(18, Math.min(H - 18, hero.y + (my / len) * hero.speed * dt));
    }

    // Spawn Monsters & 60s Boss Waves
    if (state.time >= state.nextBossTime) {
      state.nextBossTime += 60;
      spawnMonster(true);
      dmgTexts.push({ x: hero.x, y: hero.y - 34, text: '⚠️ BOSS WAVE!', col: '#fb7185', life: 1.6 });
    }
    spawnT -= dt;
    if (spawnT <= 0 && monsters.length < 45) {
      spawnT = Math.max(0.28, 1.05 - state.time * 0.01);
      spawnMonster();
    }

    // Auto Fireball
    hero.fireCd -= dt;
    if (hero.fireCd <= 0 && monsters.length > 0) {
      hero.fireCd = 0.65;
      const sorted = [...monsters].sort((a, b) => Math.hypot(a.x - hero.x, a.y - hero.y) - Math.hypot(b.x - hero.x, b.y - hero.y));
      for (let i = 0; i < hero.weapons.fireball; i++) {
        const tgt = sorted[i % sorted.length];
        const ang = Math.atan2(tgt.y - hero.y, tgt.x - hero.x);
        shots.push({ x: hero.x, y: hero.y, vx: Math.cos(ang) * 380, vy: Math.sin(ang) * 380, dmg: 24 + hero.weapons.fireball * 6, life: 1.5 });
      }
      ruinsSfx.swing(1.3);
    }

    // Chain Lightning
    if (hero.weapons.lightning > 0) {
      hero.boltCd -= dt;
      if (hero.boltCd <= 0 && monsters.length > 0) {
        hero.boltCd = 1.4;
        const hits = [...monsters].sort(() => Math.random() - 0.5).slice(0, hero.weapons.lightning + 1);
        for (const m of hits) {
          flashes.push({ x1: hero.x, y1: hero.y, x2: m.x, y2: m.y, life: 0.16, col: '#38bdf8' });
          damageMonster(m, 32 + hero.weapons.lightning * 10, 12);
        }
        ruinsSfx.hit(false);
      }
    }

    // Frost Nova
    if (hero.weapons.nova > 0) {
      hero.novaCd -= dt;
      if (hero.novaCd <= 0) {
        hero.novaCd = 2.6;
        const rad = 110 + hero.weapons.nova * 25;
        flashes.push({ ring: true, x: hero.x, y: hero.y, r: rad, life: 0.25, col: '#22d3ee' });
        for (let i = monsters.length - 1; i >= 0; i--) {
          const m = monsters[i];
          if (Math.hypot(m.x - hero.x, m.y - hero.y) <= rad) {
            damageMonster(m, 20 + hero.weapons.nova * 8, 34);
          }
        }
      }
    }

    // Update Shots
    for (let i = shots.length - 1; i >= 0; i--) {
      const s = shots[i];
      s.life -= dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      let hit = false;
      for (let j = monsters.length - 1; j >= 0; j--) {
        const m = monsters[j];
        if (Math.hypot(s.x - m.x, s.y - m.y) < m.r + 6) {
          damageMonster(m, s.dmg, 10);
          hit = true;
          break;
        }
      }
      if (hit || s.life <= 0) shots.splice(i, 1);
    }

    // Orbiting Blades + Monster Chase
    for (let i = monsters.length - 1; i >= 0; i--) {
      const m = monsters[i];
      const ang = Math.atan2(hero.y - m.y, hero.x - m.x);
      m.x += Math.cos(ang) * m.spd * dt;
      m.y += Math.sin(ang) * m.spd * dt;

      if (hero.weapons.blades > 0) {
        for (let b = 0; b < hero.weapons.blades; b++) {
          const ba = t * 4.5 + (b / hero.weapons.blades) * Math.PI * 2;
          const bx = hero.x + Math.cos(ba) * 54;
          const by = hero.y + Math.sin(ba) * 54;
          if (Math.hypot(bx - m.x, by - m.y) < m.r + 10) {
            damageMonster(m, 18 * dt * 10, 8);
            break;
          }
        }
      }

      if (m.hp > 0 && hero.invuln <= 0 && Math.hypot(hero.x - m.x, hero.y - m.y) < hero.r + m.r) {
        hero.hp -= 16;
        hero.invuln = 0.6;
        ruinsSfx.hurt();
        hapticPattern('crash');
        flashEdgeVignette('danger', 0.8);
        brawlTrauma = Math.min(1, brawlTrauma + 0.55 * getJuiceMultiplier());
        if (hero.hp <= 0) {
          hero.hp = 0;
          state.running = false;
          submitLeaderboardScore('brawl', state.score, null, session);
          awardXp(session.username, Math.min(60, 10 + Math.floor(state.kills / 2)));
          checkAutoBadges(session.username, { firstWin: state.kills >= 10 });
          completeStarterStep(session.username, 'play_game');
          haptic(25);
          if (state.score >= 800) {
            mp.announceActivity?.(`${session.displayName} survived ${Math.floor(state.time)}s (Lv.${state.level}) in Monster Brawl!`, '👾');
          }
          document.getElementById('go-stats').textContent =
            `Survived ${Math.floor(state.time)}s • Level ${state.level} • ${state.kills} Defeated • +${state.dashBitz} DashBitz`;
          document.getElementById('gameover-overlay').hidden = false;
        }
      }
    }

    // Collect XP Gems
    for (let i = gems.length - 1; i >= 0; i--) {
      const g = gems[i];
      const d = Math.hypot(hero.x - g.x, hero.y - g.y);
      if (d < 90) {
        g.x += (hero.x - g.x) * Math.min(1, 7 * dt);
        g.y += (hero.y - g.y) * Math.min(1, 7 * dt);
      }
      if (d < 18) {
        state.xp += g.xp;
        gems.splice(i, 1);
        ruinsSfx.shard();
        sfx.coin(Math.min(8, 1 + Math.floor(state.kills / 5)));
        if (state.xp >= state.xpNeed) {
          openQuizLevelUp();
          break;
        }
      }
    }
  }

  renderFrame(dt, now);
  if (isLoopActive()) {
    rafId = requestAnimationFrame(loop);
  }
}

function renderFrame(dt, now) {
  const t = now / 1000;
  // Render Arena
  ctx.save();
  if (brawlTrauma > 0) {
    const sh = brawlTrauma * brawlTrauma * 12;
    ctx.translate((Math.random() - 0.5) * sh, (Math.random() - 0.5) * sh);
    brawlTrauma = Math.max(0, brawlTrauma - dt * 3.2);
  }
  ctx.fillStyle = '#0b1020';
  ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = 'rgba(255,255,255,0.05)';
  ctx.lineWidth = 1;
  for (let x = 0; x < W; x += 40) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke(); }
  for (let y = 0; y < H; y += 40) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }

  // Gems
  ctx.fillStyle = '#38bdf8';
  for (const g of gems) {
    ctx.beginPath(); ctx.arc(g.x, g.y, 4.5, 0, Math.PI * 2); ctx.fill();
  }

  // Monsters
  for (const m of monsters) {
    if (m.type === 'boss') {
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(m.x, m.y, m.r + 5, 0, Math.PI * 2); ctx.stroke();
    }
    if (m.flash > 0) m.flash = Math.max(0, m.flash - dt);
    ctx.fillStyle = (m.flash > 0 && getJuiceMultiplier() > 0) ? '#ffffff' : m.col;
    ctx.beginPath(); ctx.arc(m.x, m.y, m.r, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(m.x - 5, m.y - 4, 3, 4);
    ctx.fillRect(m.x + 2, m.y - 4, 3, 4);
    if (m.type === 'boss') {
      const bw = 54;
      ctx.fillStyle = 'rgba(15,23,42,0.85)';
      ctx.fillRect(m.x - bw / 2, m.y - m.r - 14, bw, 6);
      ctx.fillStyle = '#f43f5e';
      ctx.fillRect(m.x - bw / 2, m.y - m.r - 14, bw * Math.max(0, m.hp / m.maxHp), 6);
    }
  }

  // Shots
  ctx.fillStyle = '#f97316';
  for (const s of shots) {
    ctx.beginPath(); ctx.arc(s.x, s.y, 6, 0, Math.PI * 2); ctx.fill();
  }

  // Orbiting Blades
  if (hero.weapons.blades > 0) {
    ctx.fillStyle = '#e2e8f0';
    for (let b = 0; b < hero.weapons.blades; b++) {
      const ba = t * 4.5 + (b / hero.weapons.blades) * Math.PI * 2;
      ctx.beginPath();
      ctx.arc(hero.x + Math.cos(ba) * 54, hero.y + Math.sin(ba) * 54, 7, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Flashes
  for (let i = flashes.length - 1; i >= 0; i--) {
    const f = flashes[i];
    f.life -= dt;
    ctx.strokeStyle = f.col;
    ctx.lineWidth = 3;
    if (f.ring) {
      ctx.beginPath(); ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2); ctx.stroke();
    } else {
      ctx.beginPath(); ctx.moveTo(f.x1, f.y1); ctx.lineTo(f.x2, f.y2); ctx.stroke();
    }
    if (f.life <= 0) flashes.splice(i, 1);
  }

  // Remote Co-Op Heroes in the Arena
  for (const r of mp.remotes.values()) {
    const rx = Math.max(18, Math.min(W - 18, r.targetPos.x || W / 2));
    const ry = Math.max(18, Math.min(H - 18, r.targetPos.y || H / 2));
    ctx.save();
    ctx.globalAlpha = 0.72;
    ctx.fillStyle = r.color || '#38bdf8';
    ctx.beginPath(); ctx.arc(rx, ry, hero.r * 0.9, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 11px Fredoka, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(r.displayName || r.username || 'Ally', rx, ry - 18);
    ctx.restore();
  }

  // Hero
  ctx.fillStyle = hero.invuln > 0 && Math.floor(t * 16) % 2 ? '#fca5a5' : '#facc15';
  ctx.beginPath(); ctx.arc(hero.x, hero.y, hero.r, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2.5; ctx.stroke();

  // Floating Damage Numbers
  for (let i = dmgTexts.length - 1; i >= 0; i--) {
    const d = dmgTexts[i];
    d.life -= dt;
    d.y -= 28 * dt;
    ctx.save();
    ctx.globalAlpha = Math.max(0, d.life / 0.55);
    ctx.font = 'bold 12px "JetBrains Mono", monospace';
    ctx.fillStyle = d.col;
    ctx.textAlign = 'center';
    ctx.fillText(d.text, d.x, d.y);
    ctx.restore();
    if (d.life <= 0) dmgTexts.splice(i, 1);
  }

  // HUD & Hitstop tick
  if (brawlHitStop > 0) {
    brawlHitStop = Math.max(0, brawlHitStop - dt);
  }
  ctx.restore();
  // Zero-thrash diffed updates
  mp.update(dt, { x: hero.x, y: hero.y, z: 0 }, 0, 'idle', 0, state.level, state.score);
  const xpPct = Math.min(100, Math.round((state.xp / state.xpNeed) * 100));
  const hudKey = `${Math.ceil(hero.hp)}|${hero.maxHp}|${state.level}|${Math.floor(state.time)}|${state.kills}|${state.dashBitz}|${xpPct}`;
  if (hudKey !== state._lastHudKey) {
    state._lastHudKey = hudKey;
    elHp.textContent = `${Math.ceil(hero.hp)}/${hero.maxHp} HP`;
    elLvl.textContent = `Lv.${state.level}`;
    elTime.textContent = `${Math.floor(state.time)}s`;
    elKills.textContent = `${state.kills} Defeated`;
    elCoins.textContent = `+${state.dashBitz} DB`;
    elXpFill.style.width = `${xpPct}%`;
  }
}

renderFrame(0, performance.now());

initSecrets();
bindWordSecret('iddqd', 'brawl_iddqd', () => {
  flashEdgeVignette('win', 0.9);
  showSecretToast('IDDQD DENIED (SORT OF)', 'Nice try, Marine! No god mode—enjoy +66 DashBitz instead.', '😈');
});
