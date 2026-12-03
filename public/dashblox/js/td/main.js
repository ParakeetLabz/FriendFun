// DashBlox Bastion Tower Defense — 15-Wave Strategy TD with Upgrades & Rewards
import { requireSession, addCoins, awardXp, updateChallengeProgress, recordWorldPlayed } from '../auth.js';
import { ruinsSfx } from '../ruins/audio.js';
import { submitLeaderboardScore } from '../supabase.js';
import { hapticPattern } from '../core/audio.js';
import { flashEdgeVignette } from '../core/vfx2d.js';

function safeGet(key) {
  try { return localStorage.getItem(key); } catch { return null; }
}
function safeSet(key, val) {
  try { localStorage.setItem(key, String(val)); } catch { /* ignore */ }
}

const session = requireSession();
if (session) recordWorldPlayed(session.username, 'td', 'Tower Defense', 'td.html');

const $ = id => document.getElementById(id);
const canvas = $('td-canvas');
const ctx = canvas.getContext('2d');

const COLS = 15;
const ROWS = 9;
const TILE = 60; // 15*60 = 900, 9*60 = 540
const MAX_WAVES = 15;

// Winding path grid coordinates [col, row]
const WAYPOINTS_GRID = [
  [0, 1], [3, 1], [3, 7], [7, 7], [7, 2], [11, 2], [11, 6], [14, 6],
];
const PATH_PIXELS = WAYPOINTS_GRID.map(([c, r]) => ({ x: c * TILE + TILE / 2, y: r * TILE + TILE / 2 }));

// Mark all path tiles so towers cannot be placed on the road
const pathTiles = new Set();
for (let i = 0; i < WAYPOINTS_GRID.length - 1; i++) {
  const [c1, r1] = WAYPOINTS_GRID[i];
  const [c2, r2] = WAYPOINTS_GRID[i + 1];
  const dc = Math.sign(c2 - c1);
  const dr = Math.sign(r2 - r1);
  let c = c1, r = r1;
  pathTiles.add(`${c},${r}`);
  while (c !== c2 || r !== r2) {
    c += dc;
    r += dr;
    pathTiles.add(`${c},${r}`);
  }
}

const TOWER_DEFS = {
  archer: { name: 'Archer', icon: '🏹', cost: 50, color: '#38bdf8', range: 155, rate: 0.55, dmg: 22, splash: 0, slow: 0, chain: 0 },
  cannon: { name: 'Cannon', icon: '💣', cost: 90, color: '#f97316', range: 135, rate: 1.35, dmg: 46, splash: 68, slow: 0, chain: 0 },
  frost:  { name: 'Frost',  icon: '❄️', cost: 80, color: '#a5f3fc', range: 140, rate: 0.9,  dmg: 14, splash: 38, slow: 0.45, chain: 0 },
  tesla:  { name: 'Tesla',  icon: '⚡', cost: 130, color: '#facc15', range: 150, rate: 0.85, dmg: 30, splash: 0, slow: 0, chain: 3 },
};

// Web Audio SFX
let ac = null;
let localMuted = safeGet('bv_muted') === '1';
function isMuted() {
  try { return Boolean(ruinsSfx.muted); } catch { return localMuted; }
}
function toggleMuteState() {
  try {
    localMuted = Boolean(ruinsSfx.toggleMute());
  } catch {
    localMuted = !localMuted;
    safeSet('bv_muted', localMuted ? '1' : '0');
  }
  $('btn-mute').textContent = localMuted ? '🔇' : '🔊';
  return localMuted;
}
function getVol() {
  const raw = safeGet('bv_volume');
  if (raw === null || raw === '') return 0.7;
  const v = Number(raw);
  return Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : 0.7;
}
function sfx(f1, f2, dur = 0.08, type = 'triangle', vol = 0.06) {
  const scaledVol = vol * getVol();
  if (isMuted() || scaledVol <= 0 || typeof AudioContext === 'undefined') return;
  try {
    ac = ac || new AudioContext();
    if (ac.state === 'suspended') ac.resume().catch(() => {});
    const o = ac.createOscillator();
    const g = ac.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f1, ac.currentTime);
    o.frequency.exponentialRampToValueAtTime(Math.max(20, f2), ac.currentTime + dur);
    g.gain.setValueAtTime(scaledVol, ac.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + dur);
    o.connect(g).connect(ac.destination);
    o.start();
    o.stop(ac.currentTime + dur);
  } catch { /* audio blocked */ }
}

const state = {
  started: false,
  ended: false,
  paused: false,
  gold: 160,
  lives: 20,
  score: 0,
  dbEarned: 0,
  wave: 1,
  waveActive: false,
  autoWave: false,
  speedMult: 1,
  selectedType: 'archer',
  selectedTower: null,
  hoverTile: null,
  spawnQueue: [],
  spawnTimer: 0,
  towers: [],
  enemies: [],
  projectiles: [],
  effects: [],
};

function updateHud() {
  $('hud-gold').textContent = state.gold;
  $('hud-lives').textContent = state.lives;
  $('hud-score').textContent = state.score.toLocaleString();
  $('hud-db').textContent = `+${state.dbEarned} DB`;
  $('hud-wave').textContent = `WAVE ${Math.min(state.wave, MAX_WAVES)} / ${MAX_WAVES}`;
  $('hud-status').textContent = state.waveActive ? 'WAVE IN PROGRESS' : 'BUILD PHASE';
  $('btn-wave').disabled = state.waveActive || state.ended;
}

function getUpgradeCost(t) {
  return Math.round(TOWER_DEFS[t.type].cost * (0.75 * t.level));
}

function openInspector(t) {
  state.selectedTower = t;
  const def = TOWER_DEFS[t.type];
  $('ins-title').textContent = `${def.icon} ${def.name} Lv.${t.level}`;
  $('ins-stats').textContent = `DMG: ${Math.round(t.dmg)} • RNG: ${Math.round(t.range)}`;
  const upCost = getUpgradeCost(t);
  const upBtn = $('ins-upgrade');
  if (t.level >= 3) {
    upBtn.textContent = 'MAX LVL';
    upBtn.disabled = true;
  } else {
    upBtn.textContent = `⬆ Upgrade (${upCost}g)`;
    upBtn.disabled = state.gold < upCost;
  }
  const sellVal = Math.round(t.spent * 0.7);
  $('ins-sell').textContent = `Sell (+${sellVal}g)`;
  $('td-inspector').hidden = false;
  requestRender();
}

function closeInspector() {
  state.selectedTower = null;
  $('td-inspector').hidden = true;
  requestRender();
}

$('ins-close').onclick = closeInspector;
$('ins-upgrade').onclick = () => {
  const t = state.selectedTower;
  if (!t || t.level >= 3) return;
  const cost = getUpgradeCost(t);
  if (state.gold < cost) return;
  state.gold -= cost;
  t.spent += cost;
  t.level += 1;
  t.dmg *= 1.48;
  t.range += 16;
  t.rate *= 0.86;
  sfx(520, 880, 0.12);
  openInspector(t);
  updateHud();
  requestRender();
};
$('ins-sell').onclick = () => {
  const t = state.selectedTower;
  if (!t) return;
  state.gold += Math.round(t.spent * 0.7);
  state.towers = state.towers.filter(x => x !== t);
  sfx(300, 180, 0.1);
  closeInspector();
  updateHud();
  requestRender();
};

document.querySelectorAll('.tower-btn').forEach(btn => {
  btn.onclick = () => {
    document.querySelectorAll('.tower-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    state.selectedType = btn.dataset.tower;
    closeInspector();
  };
});

$('btn-speed').onclick = () => {
  state.speedMult = state.speedMult === 1 ? 2 : 1;
  $('btn-speed').textContent = `${state.speedMult}x`;
};
$('btn-auto').onclick = () => {
  state.autoWave = !state.autoWave;
  $('btn-auto').textContent = `🔁 Auto: ${state.autoWave ? 'ON' : 'OFF'}`;
};
$('btn-mute').textContent = isMuted() ? '🔇' : '🔊';
$('btn-mute').onclick = () => { toggleMuteState(); };
$('btn-leave').onclick = () => { location.href = 'home.html'; };
$('btn-home').onclick = () => { location.href = 'home.html'; };

function buildWaveQueue(w) {
  const q = [];
  const count = 6 + w * 3;
  for (let i = 0; i < count; i++) {
    let kind = 'slime';
    if (w >= 2 && i % 4 === 2) kind = 'speeder';
    if (w >= 3 && i % 5 === 4) kind = 'golem';
    q.push(kind);
  }
  if (w % 5 === 0) q.push('boss');
  return q;
}

function startNextWave() {
  if (!state.started || state.paused || state.waveActive || state.ended) return;
  state.waveActive = true;
  state.spawnQueue = buildWaveQueue(state.wave);
  state.spawnTimer = 0.2;
  sfx(420, 640, 0.14);
  updateHud();
  ensureLoop();
}
$('btn-wave').onclick = startNextWave;

function spawnEnemy(kind) {
  const scale = 1 + (state.wave - 1) * 0.26;
  const defs = {
    slime:   { hp: 48 * scale,  speed: 62,  reward: 10, color: '#22c55e', radius: 13 },
    speeder: { hp: 34 * scale,  speed: 104, reward: 12, color: '#facc15', radius: 11 },
    golem:   { hp: 115 * scale, speed: 44,  reward: 18, color: '#94a3b8', radius: 16 },
    boss:    { hp: 460 * scale, speed: 38,  reward: 60, color: '#e11d48', radius: 22 },
  };
  const d = defs[kind] || defs.slime;
  state.enemies.push({
    kind,
    x: PATH_PIXELS[0].x,
    y: PATH_PIXELS[0].y,
    wp: 1,
    hp: d.hp,
    maxHp: d.hp,
    speed: d.speed,
    reward: d.reward,
    color: d.color,
    radius: d.radius,
    slowTimer: 0,
  });
}

function togglePause(forceState) {
  if (!state.started || state.ended) return;
  const next = typeof forceState === 'boolean' ? forceState : !state.paused;
  if (next === state.paused) return;
  state.paused = next;
  $('pause-modal').hidden = !next;
  if (next) {
    state.hoverTile = null;
    stopLoop();
    render();
  } else {
    if (needsLoop()) ensureLoop();
    else requestRender();
  }
}

function resetGame() {
  stopLoop();
  state.started = true;
  state.ended = false;
  state.paused = false;
  state.gold = 160;
  state.lives = 20;
  state.score = 0;
  state.dbEarned = 0;
  state.wave = 1;
  state.waveActive = false;
  state.hoverTile = null;
  state.spawnQueue = [];
  state.towers = [];
  state.enemies = [];
  state.projectiles = [];
  state.effects = [];
  closeInspector();
  $('start-modal').hidden = true;
  $('pause-modal').hidden = true;
  $('end-modal').hidden = true;
  updateHud();
  requestRender();
}

$('btn-play').onclick = resetGame;
$('btn-retry').onclick = resetGame;
$('btn-pause').onclick = () => togglePause();
$('btn-resume').onclick = () => togglePause(false);
$('btn-pause-retry').onclick = resetGame;
$('btn-pause-home').onclick = () => { location.href = 'home.html'; };

window.addEventListener('keydown', (e) => {
  const tag = e.target?.tagName?.toLowerCase();
  if (tag === 'input' || tag === 'textarea') return;
  if (e.code === 'KeyM' && !e.repeat) {
    toggleMuteState();
    return;
  }
  if (!state.started || state.ended) return;
  if (e.code === 'KeyP' && !e.repeat) {
    togglePause();
    return;
  }
  if (e.code === 'Escape' && !e.repeat) {
    if (document.querySelector('.db-switcher[open]')) return;
    if (!state.paused && state.selectedTower) {
      closeInspector();
    } else {
      togglePause();
    }
    return;
  }
  if (state.paused) return;
  const towerKeys = { Digit1: 'archer', Digit2: 'cannon', Digit3: 'frost', Digit4: 'tesla' };
  if (towerKeys[e.code]) {
    state.selectedType = towerKeys[e.code];
    document.querySelectorAll('.tower-btn[data-tower]').forEach((b) => {
      b.classList.toggle('active', b.dataset.tower === state.selectedType);
    });
  } else if (e.code === 'Space') {
    e.preventDefault();
    startNextWave();
  }
});

window.addEventListener('blur', () => {
  state.hoverTile = null;
  if (state.started && !state.ended && !state.paused) togglePause(true);
  else requestRender();
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    state.hoverTile = null;
    if (state.started && !state.ended && !state.paused) togglePause(true);
    else requestRender();
  }
});

function endGame(victory) {
  state.ended = true;
  state.paused = false;
  state.waveActive = false;
  $('pause-modal').hidden = true;
  const bonusDb = victory ? 45 : Math.floor(state.wave * 2);
  if (bonusDb > 0 && session) {
    addCoins(session.username, bonusDb);
    awardXp(session.username, victory ? 50 : 20);
    updateChallengeProgress(session.username, 'coins', bonusDb);
    state.dbEarned += bonusDb;
  }
  if (session) {
    submitLeaderboardScore('td', state.score, null, session);
  } else {
    submitLeaderboardScore('td', state.score);
  }
  $('end-title').textContent = victory ? '🏆 VICTORY! ALL 15 WAVES CLEARED!' : '💥 CORE BREACHED!';
  $('end-desc').innerHTML =
    `Wave Reached: <strong>${Math.min(state.wave, MAX_WAVES)} / ${MAX_WAVES}</strong><br>` +
    `Final Score: <strong style="color:#38bdf8;">${state.score.toLocaleString()}</strong><br>` +
    `DashBitz Earned: <strong style="color:#fde047;">+${state.dbEarned} DB</strong>`;
  $('end-modal').hidden = false;
  sfx(victory ? 523 : 220, victory ? 1046 : 80, 0.25);
  updateHud();
  requestRender();
}

// Canvas Pointer / Click Handling
function canvasCoords(e) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: ((e.clientX - rect.left) / rect.width) * canvas.width,
    y: ((e.clientY - rect.top) / rect.height) * canvas.height,
  };
}

canvas.addEventListener('pointermove', e => {
  if (!state.started || state.ended || state.paused) return;
  const { x, y } = canvasCoords(e);
  const col = Math.floor(x / TILE);
  const row = Math.floor(y / TILE);
  if (!state.hoverTile || state.hoverTile.col !== col || state.hoverTile.row !== row) {
    state.hoverTile = { col, row };
    requestRender();
  }
});
canvas.addEventListener('pointerleave', () => {
  if (state.hoverTile !== null) {
    state.hoverTile = null;
    requestRender();
  }
});

canvas.addEventListener('pointerdown', e => {
  if (!state.started || state.ended || state.paused) return;
  const { x, y } = canvasCoords(e);
  const col = Math.floor(x / TILE);
  const row = Math.floor(y / TILE);
  if (col < 0 || col >= COLS || row < 0 || row >= ROWS) return;

  const existing = state.towers.find(t => t.col === col && t.row === row);
  if (existing) {
    openInspector(existing);
    return;
  }
  closeInspector();

  if (pathTiles.has(`${col},${row}`)) {
    sfx(160, 120, 0.06, 'sawtooth', 0.04);
    return;
  }

  const def = TOWER_DEFS[state.selectedType];
  if (state.gold < def.cost) {
    sfx(160, 120, 0.06, 'sawtooth', 0.04);
    return;
  }

  state.gold -= def.cost;
  state.towers.push({
    type: state.selectedType,
    col,
    row,
    x: col * TILE + TILE / 2,
    y: row * TILE + TILE / 2,
    level: 1,
    spent: def.cost,
    range: def.range,
    rate: def.rate,
    dmg: def.dmg,
    splash: def.splash,
    slow: def.slow,
    chain: def.chain,
    cooldown: 0,
    angle: 0,
  });
  sfx(440, 660, 0.08);
  updateHud();
  requestRender();
});

// Simulation Update
function update(dt) {
  if (!state.started || state.ended) return;
  const simDt = dt * state.speedMult;

  // Wave Spawner
  if (state.waveActive) {
    if (state.spawnQueue.length > 0) {
      state.spawnTimer -= simDt;
      if (state.spawnTimer <= 0) {
        spawnEnemy(state.spawnQueue.shift());
        state.spawnTimer = Math.max(0.28, 0.72 - state.wave * 0.025);
      }
    } else if (state.enemies.length === 0) {
      state.waveActive = false;
      const waveDb = 3;
      state.dbEarned += waveDb;
      if (session) {
        addCoins(session.username, waveDb);
        updateChallengeProgress(session.username, 'coins', waveDb);
      }
      state.gold += 35 + state.wave * 5;
      if (state.wave >= MAX_WAVES) {
        endGame(true);
        return;
      }
      state.wave += 1;
      sfx(580, 880, 0.15);
      hapticPattern('combo');
      flashEdgeVignette('boost', 0.55);
      updateHud();
      if (state.autoWave) startNextWave();
    }
  }

  // Update Enemies
  for (let i = state.enemies.length - 1; i >= 0; i--) {
    const e = state.enemies[i];
    if (e.slowTimer > 0) e.slowTimer -= simDt;
    const spd = e.speed * (e.slowTimer > 0 ? 0.55 : 1);
    const target = PATH_PIXELS[e.wp];
    if (!target) {
      state.lives -= e.kind === 'boss' ? 5 : 1;
      state.enemies.splice(i, 1);
      sfx(180, 70, 0.16, 'sawtooth', 0.08);
      hapticPattern('crash');
      flashEdgeVignette('danger', 0.75);
      if (state.lives <= 0) {
        state.lives = 0;
        endGame(false);
        return;
      }
      updateHud();
      continue;
    }
    const dx = target.x - e.x;
    const dy = target.y - e.y;
    const dist = Math.hypot(dx, dy);
    if (dist <= spd * simDt) {
      e.x = target.x;
      e.y = target.y;
      e.wp += 1;
    } else {
      e.x += (dx / dist) * spd * simDt;
      e.y += (dy / dist) * spd * simDt;
    }
  }

  // Update Towers
  for (const t of state.towers) {
    if (t.cooldown > 0) t.cooldown -= simDt;
    if (t.cooldown > 0) continue;

    // Target enemy furthest along path within range
    let best = null;
    for (const e of state.enemies) {
      if (Math.hypot(e.x - t.x, e.y - t.y) <= t.range) {
        if (!best || e.wp > best.wp) best = e;
      }
    }
    if (!best) continue;

    t.angle = Math.atan2(best.y - t.y, best.x - t.x);
    t.cooldown = t.rate;

    if (t.chain > 0) {
      // Tesla chain lightning
      const hit = [best];
      best.hp -= t.dmg;
      for (const e of state.enemies) {
        if (hit.length >= t.chain) break;
        if (!hit.includes(e) && Math.hypot(e.x - best.x, e.y - best.y) <= 115) {
          hit.push(e);
          e.hp -= t.dmg * 0.75;
        }
      }
      state.effects.push({ kind: 'lightning', pts: [{ x: t.x, y: t.y }, ...hit.map(h => ({ x: h.x, y: h.y }))], life: 0.16, maxLife: 0.16 });
      sfx(760, 420, 0.07, 'sawtooth', 0.04);
    } else {
      state.projectiles.push({
        x: t.x,
        y: t.y,
        target: best,
        speed: t.type === 'cannon' ? 320 : 460,
        dmg: t.dmg,
        splash: t.splash,
        slow: t.slow,
        color: TOWER_DEFS[t.type].color,
      });
      sfx(t.type === 'cannon' ? 190 : 520, t.type === 'cannon' ? 90 : 340, 0.05);
    }
  }

  // Update Projectiles
  for (let i = state.projectiles.length - 1; i >= 0; i--) {
    const p = state.projectiles[i];
    if (!state.enemies.includes(p.target)) {
      state.projectiles.splice(i, 1);
      continue;
    }
    const dx = p.target.x - p.x;
    const dy = p.target.y - p.y;
    const dist = Math.hypot(dx, dy);
    if (dist <= p.speed * simDt) {
      if (p.splash > 0) {
        for (const e of state.enemies) {
          if (Math.hypot(e.x - p.target.x, e.y - p.target.y) <= p.splash) {
            e.hp -= p.dmg;
            if (p.slow > 0) e.slowTimer = 2.0;
          }
        }
        state.effects.push({ kind: 'ring', x: p.target.x, y: p.target.y, r: p.splash, color: p.color, life: 0.25, maxLife: 0.25 });
      } else {
        p.target.hp -= p.dmg;
        if (p.slow > 0) p.target.slowTimer = 2.0;
      }
      state.projectiles.splice(i, 1);
    } else {
      p.x += (dx / dist) * p.speed * simDt;
      p.y += (dy / dist) * p.speed * simDt;
    }
  }

  // Remove defeated enemies
  for (let i = state.enemies.length - 1; i >= 0; i--) {
    const e = state.enemies[i];
    if (e.hp <= 0) {
      state.gold += e.reward;
      state.score += e.reward * 10;
      state.effects.push({ kind: 'ring', x: e.x, y: e.y, r: e.radius * 1.8, color: e.color, life: 0.2, maxLife: 0.2 });
      state.enemies.splice(i, 1);
      sfx(620, 920, 0.05);
      updateHud();
    }
  }

  // Update Visual Effects
  for (let i = state.effects.length - 1; i >= 0; i--) {
    state.effects[i].life -= simDt;
    if (state.effects[i].life <= 0) state.effects.splice(i, 1);
  }
}

// Render Board
function render() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  // Grid tiles
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const isPath = pathTiles.has(`${c},${r}`);
      ctx.fillStyle = isPath ? '#1e293b' : ((c + r) % 2 === 0 ? '#0f1d2e' : '#132438');
      ctx.fillRect(c * TILE, r * TILE, TILE - 1, TILE - 1);
    }
  }

  // Smooth Path Ribbon
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.22)';
  ctx.lineWidth = 34;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  PATH_PIXELS.forEach((p, idx) => (idx === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
  ctx.stroke();

  // Spawn & Core Markers
  ctx.font = '26px Fredoka, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('🌀', PATH_PIXELS[0].x, PATH_PIXELS[0].y);
  ctx.fillText('💎', PATH_PIXELS[PATH_PIXELS.length - 1].x, PATH_PIXELS[PATH_PIXELS.length - 1].y);

  // Hover Placement Preview
  if (state.hoverTile && state.started && !state.ended) {
    const { col, row } = state.hoverTile;
    if (col >= 0 && col < COLS && row >= 0 && row < ROWS) {
      const occupied = state.towers.some(t => t.col === col && t.row === row);
      const valid = !pathTiles.has(`${col},${row}`) && !occupied;
      const def = TOWER_DEFS[state.selectedType];
      ctx.fillStyle = valid ? 'rgba(34, 197, 94, 0.25)' : 'rgba(239, 68, 68, 0.25)';
      ctx.fillRect(col * TILE, row * TILE, TILE, TILE);
      if (valid) {
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.35)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(col * TILE + TILE / 2, row * TILE + TILE / 2, def.range, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
  }

  // Selected Tower Range Ring
  if (state.selectedTower) {
    ctx.strokeStyle = 'rgba(250, 204, 21, 0.55)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(state.selectedTower.x, state.selectedTower.y, state.selectedTower.range, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Towers
  for (const t of state.towers) {
    const def = TOWER_DEFS[t.type];
    ctx.fillStyle = '#1e293b';
    ctx.beginPath();
    ctx.arc(t.x, t.y, 21, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = def.color;
    ctx.lineWidth = 3;
    ctx.stroke();

    ctx.font = '22px Fredoka, sans-serif';
    ctx.fillText(def.icon, t.x, t.y + 1);
    if (t.level > 1) {
      ctx.fillStyle = '#facc15';
      ctx.font = 'bold 11px JetBrains Mono, monospace';
      ctx.fillText(`L${t.level}`, t.x, t.y + 18);
    }
  }

  // Enemies
  for (const e of state.enemies) {
    ctx.fillStyle = e.slowTimer > 0 ? '#67e8f9' : e.color;
    ctx.beginPath();
    ctx.arc(e.x, e.y, e.radius, 0, Math.PI * 2);
    ctx.fill();
    if (e.kind === 'boss') {
      ctx.font = '18px Fredoka, sans-serif';
      ctx.fillText('👑', e.x, e.y - 2);
    }
    // HP Bar
    const bw = e.radius * 2.1;
    ctx.fillStyle = 'rgba(0,0,0,.65)';
    ctx.fillRect(e.x - bw / 2, e.y - e.radius - 9, bw, 5);
    ctx.fillStyle = '#4ade80';
    ctx.fillRect(e.x - bw / 2, e.y - e.radius - 9, bw * Math.max(0, e.hp / e.maxHp), 5);
  }

  // Projectiles
  for (const p of state.projectiles) {
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 5, 0, Math.PI * 2);
    ctx.fill();
  }

  // Effects (Rings & Lightning)
  for (const fx of state.effects) {
    const alpha = Math.max(0, fx.life / fx.maxLife);
    if (fx.kind === 'ring') {
      ctx.strokeStyle = fx.color;
      ctx.globalAlpha = alpha;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(fx.x, fx.y, fx.r * (1 - alpha * 0.4), 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 1;
    } else if (fx.kind === 'lightning') {
      ctx.strokeStyle = '#fde047';
      ctx.globalAlpha = alpha;
      ctx.lineWidth = 3;
      ctx.beginPath();
      fx.pts.forEach((pt, idx) => (idx === 0 ? ctx.moveTo(pt.x, pt.y) : ctx.lineTo(pt.x, pt.y)));
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
  }
}

let last = performance.now();
let rafId = null;
let renderQueued = false;

function needsLoop() {
  return (
    state.started &&
    !state.ended &&
    !state.paused &&
    (state.waveActive || state.enemies.length > 0 || state.projectiles.length > 0 || state.effects.length > 0)
  );
}
function stopLoop() {
  if (rafId !== null) {
    cancelAnimationFrame(rafId);
    rafId = null;
  }
}
function ensureLoop() {
  if (rafId === null && needsLoop()) {
    last = performance.now();
    rafId = requestAnimationFrame(loop);
  }
}
function requestRender() {
  if (rafId !== null || renderQueued) return;
  renderQueued = true;
  requestAnimationFrame(() => {
    renderQueued = false;
    render();
  });
}

function loop(now) {
  rafId = null;
  const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
  last = now;
  update(dt);
  render();
  if (needsLoop()) {
    rafId = requestAnimationFrame(loop);
  }
}

updateHud();
render();
