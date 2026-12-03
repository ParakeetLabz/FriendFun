// 2P Battle Arena — Main Game Engine, Chest Shop, AI & DashBlox Integration
import {
  requireSession,
  recordWorldPlayed,
  addCoins,
  awardXp,
  checkAutoBadges,
  updateChallengeProgress,
} from '../auth.js';
import { submitLeaderboardScore } from '../supabase.js';
import { isMuted, toggleMute, onVolumeChange } from '../core/audio.js';
import { flashEdgeVignette, burstConfetti } from '../core/vfx2d.js';
import { getJuiceMultiplier, prefersReducedMotion } from '../settings.js';
import {
  RARITIES,
  FIGHTERS,
  BOSSES,
  CHESTS,
  ARENAS,
  ARENA_W,
  ARENA_H,
  FLOOR_Y,
  getFighterById,
  getBossById,
  getArenaById,
  getStarterUnlockedMap,
  getEffectiveStats,
  rollChest,
} from './roster.js';
import { battleSfx } from './audio.js';

const session = requireSession();
if (!session) throw new Error('Session required');
recordWorldPlayed(session.username, 'battle2p', '2P Battle Arena', 'battle2p.html');

const $ = (id) => document.getElementById(id);

const canvas = $('battle2p-canvas');
const ctx = canvas.getContext('2d');

// ───────────────────────── Persistent Save ─────────────────────────
const SAVE_KEY = `bv_battle2p_${session.username}`;

function loadSave() {
  const starters = getStarterUnlockedMap();
  try {
    const raw = JSON.parse(localStorage.getItem(SAVE_KEY) || 'null');
    if (raw && typeof raw === 'object') {
      const unlocked = { ...starters, ...(raw.unlocked && typeof raw.unlocked === 'object' ? raw.unlocked : {}) };
      return {
        gold: Math.max(0, Math.floor(Number(raw.gold ?? 100))),
        unlocked,
        wins: Math.max(0, Math.floor(Number(raw.wins || 0))),
        bossesDefeated: Math.max(0, Math.floor(Number(raw.bossesDefeated || 0))),
        chestsOpened: Math.max(0, Math.floor(Number(raw.chestsOpened || 0))),
        bestScore: Math.max(0, Math.floor(Number(raw.bestScore || 0))),
      };
    }
  } catch { /* ignore storage errors */ }
  return {
    gold: 100,
    unlocked: starters,
    wins: 0,
    bossesDefeated: 0,
    chestsOpened: 0,
    bestScore: 0,
  };
}

let save = loadSave();

function persistSave() {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(save));
  } catch { /* ignore */ }
}

// ───────────────────────── Canvas DPR Scaling ─────────────────────────
function resizeCanvas2D(cv, context, logicalW = ARENA_W, logicalH = ARENA_H) {
  const rect = cv.getBoundingClientRect();
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const w = Math.max(320, Math.round((rect.width || logicalW) * dpr));
  const h = Math.max(180, Math.round((rect.height || logicalH) * dpr));
  if (cv.width !== w || cv.height !== h) {
    cv.width = w;
    cv.height = h;
  }
  context.setTransform(w / logicalW, 0, 0, h / logicalH, 0, 0);
}

// ───────────────────────── App & Match State ─────────────────────────
const state = {
  screen: 'menu', // 'menu' | 'select' | 'chests' | 'playing' | 'paused' | 'victory'
  prevScreenBeforeChests: 'menu',
  mode: '2p', // '2p' | 'cpu' | 'boss'
  p1Id: 'knight',
  p2Id: 'pyro',
  bossId: BOSSES[0].id,
  arenaId: ARENAS[0].id,
  pickingSlot: 1, // 1 or 2
  showFps: false,
  fps: 60,
  chestBusy: false,
  matchTime: 0,
  hitstop: 0,
  shakeTime: 0,
  shakeMag: 0,
  fighters: [],
  projectiles: [],
  effects: [],
  particles: [],
  floaters: [],
  ambientDots: [],
  winner: null,
};

// ───────────────────────── Input Tracking ─────────────────────────
const keys = new Set();
const justPressed = new Set();
const touchState = { left: false, right: false, jumpQueued: false, attackQueued: false };

function isTypingTarget(el) {
  if (!el) return false;
  const tag = el.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || el.isContentEditable === true;
}

const GAME_KEYS = new Set([
  'KeyA', 'KeyD', 'KeyW', 'KeyS',
  'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown',
  'Space',
]);

window.addEventListener('keydown', (e) => {
  if (isTypingTarget(e.target)) return;
  battleSfx.unlock();
  if (GAME_KEYS.has(e.code) && (state.screen === 'playing' || state.screen === 'paused')) {
    e.preventDefault();
  }
  if (!keys.has(e.code)) {
    justPressed.add(e.code);
  }
  keys.add(e.code);

  if (e.code === 'KeyF') {
    state.showFps = !state.showFps;
    $('hud-fps-pill').hidden = !state.showFps;
  } else if (e.code === 'KeyR' && (state.screen === 'playing' || state.screen === 'paused')) {
    e.preventDefault();
    battleSfx.click();
    openMenu();
  } else if (e.code === 'KeyP' || e.code === 'Escape') {
    if (state.screen === 'playing') {
      e.preventDefault();
      setPaused(true);
    } else if (state.screen === 'paused') {
      e.preventDefault();
      setPaused(false);
    } else if (state.screen === 'chests' && !state.chestBusy) {
      e.preventDefault();
      closeChests();
    }
  } else if (e.code === 'KeyM') {
    toggleMute();
    syncMuteBtn();
  }
});

window.addEventListener('keyup', (e) => {
  keys.delete(e.code);
});

window.addEventListener('blur', () => {
  keys.clear();
  touchState.left = false;
  touchState.right = false;
  if (state.screen === 'playing') {
    setPaused(true);
  }
});

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden' && state.screen === 'playing') {
    keys.clear();
    setPaused(true);
  }
});

function syncMuteBtn() {
  const btn = $('btn-mute');
  if (btn) btn.textContent = isMuted() ? '🔇' : '🔊';
}
onVolumeChange(syncMuteBtn);
syncMuteBtn();

// ───────────────────────── Touch Controls ─────────────────────────
function isCoarsePointer() {
  return typeof window !== 'undefined' && (window.matchMedia?.('(pointer: coarse)').matches || 'ontouchstart' in window);
}

function updateTouchVisibility() {
  const bar = $('touch-controls');
  if (!bar) return;
  const shouldShow = isCoarsePointer() && state.screen === 'playing' && state.mode !== '2p';
  bar.classList.toggle('active', shouldShow);
}

function wireTouchBtn(id, onDown, onUp) {
  const el = $(id);
  if (!el) return;
  el.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    battleSfx.unlock();
    el.classList.add('pressed');
    onDown();
  });
  const release = (e) => {
    e.preventDefault();
    el.classList.remove('pressed');
    if (onUp) onUp();
  };
  el.addEventListener('pointerup', release);
  el.addEventListener('pointercancel', release);
  el.addEventListener('pointerleave', release);
}

wireTouchBtn('touch-left', () => { touchState.left = true; }, () => { touchState.left = false; });
wireTouchBtn('touch-right', () => { touchState.right = true; }, () => { touchState.right = false; });
wireTouchBtn('touch-jump', () => { touchState.jumpQueued = true; }, null);
wireTouchBtn('touch-attack', () => { touchState.attackQueued = true; }, null);

// ───────────────────────── UI Helpers & Rendering ─────────────────────────
function syncGoldDisplays() {
  const g = save.gold.toLocaleString();
  $('top-gold-val').textContent = g;
  $('menu-gold-val').textContent = g;
  $('select-gold-val').textContent = g;
  $('chest-gold-val').textContent = g;
}

function hideAllOverlays() {
  $('ov-menu').hidden = true;
  $('ov-select').hidden = true;
  $('ov-chests').hidden = true;
  $('ov-pause').hidden = true;
  $('ov-victory').hidden = true;
}

function openMenu() {
  state.screen = 'menu';
  keys.clear();
  hideAllOverlays();
  $('battle-hud').hidden = true;
  $('ov-menu').hidden = false;
  updateTouchVisibility();
  renderMenu();
}

function setPaused(paused) {
  if (paused && state.screen === 'playing') {
    state.screen = 'paused';
    $('ov-pause').hidden = false;
  } else if (!paused && state.screen === 'paused') {
    state.screen = 'playing';
    $('ov-pause').hidden = true;
  }
  updateTouchVisibility();
}

function renderMenu() {
  syncGoldDisplays();
  const modeBtns = $('mode-grid').querySelectorAll('.b2-mode-btn');
  modeBtns.forEach((btn) => {
    btn.classList.toggle('selected', btn.dataset.mode === state.mode);
  });

  const unlockedIds = Object.keys(save.unlocked);
  $('menu-unlocked-count').textContent = String(unlockedIds.length);
  const preview = $('menu-roster-preview');
  preview.replaceChildren();
  const shown = unlockedIds.slice(0, 8);
  for (const id of shown) {
    const f = getFighterById(id);
    const rar = RARITIES[f.rarity];
    const chip = document.createElement('span');
    chip.className = 'b2-mini-chip';
    chip.style.borderColor = rar.border;
    chip.textContent = `${f.icon} ${f.name} ★${save.unlocked[id] || 1}`;
    preview.appendChild(chip);
  }
  if (unlockedIds.length > shown.length) {
    const more = document.createElement('span');
    more.className = 'b2-mini-chip';
    more.textContent = `+${unlockedIds.length - shown.length} more`;
    preview.appendChild(more);
  }
}

function openSelect() {
  state.screen = 'select';
  state.pickingSlot = 1;
  hideAllOverlays();
  $('battle-hud').hidden = true;
  $('ov-select').hidden = false;
  updateTouchVisibility();
  renderSelect();
}

function renderStatBars(container, stats) {
  const hpPct = Math.min(100, Math.round((stats.hp / 240) * 100));
  const atkPct = Math.min(100, Math.round((stats.atk / 38) * 100));
  const spdPct = Math.min(100, Math.round((stats.spd / 400) * 100));
  container.replaceChildren();
  const items = [
    { lbl: `HP ${stats.hp}`, pct: hpPct, col: '#22c55e' },
    { lbl: `ATK ${stats.atk}`, pct: atkPct, col: '#f43f5e' },
    { lbl: `SPD ${Math.round(stats.spd / 10)}`, pct: spdPct, col: '#38bdf8' },
  ];
  for (const it of items) {
    const wrap = document.createElement('div');
    wrap.className = 'b2-stat-item';
    const label = document.createElement('span');
    label.textContent = it.lbl;
    const bar = document.createElement('div');
    bar.className = 'b2-stat-bar';
    const fill = document.createElement('div');
    fill.style.width = `${it.pct}%`;
    fill.style.background = it.col;
    bar.appendChild(fill);
    wrap.append(label, bar);
    container.appendChild(wrap);
  }
}

function renderSlotCard(slotNum) {
  const isBossSlot = slotNum === 2 && state.mode === 'boss';
  const card = $(`slot-p${slotNum}`);
  const tagEl = $(`slot-p${slotNum}-tag`);
  const rarEl = $(`slot-p${slotNum}-rarity`);
  const iconEl = $(`slot-p${slotNum}-icon`);
  const nameEl = $(`slot-p${slotNum}-name`);
  const starsEl = $(`slot-p${slotNum}-stars`);
  const statsEl = $(`slot-p${slotNum}-stats`);
  const descEl = $(`slot-p${slotNum}-desc`);

  const active = state.pickingSlot === slotNum && !isBossSlot;
  card.classList.toggle('active-slot', active);

  if (isBossSlot) {
    const boss = getBossById(state.bossId);
    tagEl.textContent = `BOSS · ${boss.difficulty.toUpperCase()}`;
    rarEl.textContent = 'BOSS';
    rarEl.style.color = '#f43f5e';
    iconEl.textContent = boss.icon;
    nameEl.textContent = boss.name;
    starsEl.textContent = `Reward: +${boss.rewards.gold}g · +${boss.rewards.dashbitz} DB`;
    renderStatBars(statsEl, { hp: boss.hp, atk: boss.atk, spd: boss.spd });
    descEl.textContent = `${boss.attackName} + Enrage Phase at 50% HP!`;
    return;
  }

  const fId = slotNum === 1 ? state.p1Id : state.p2Id;
  const f = getFighterById(fId);
  const stars = save.unlocked[f.id] || 1;
  const eff = getEffectiveStats(f, stars);
  const rar = RARITIES[f.rarity];

  if (slotNum === 1) {
    tagEl.textContent = active ? 'PLAYER 1 · PICKING' : 'PLAYER 1';
  } else {
    const who = state.mode === 'cpu' ? 'CPU RIVAL' : 'PLAYER 2';
    tagEl.textContent = active ? `${who} · PICKING` : who;
  }

  rarEl.textContent = rar.label;
  rarEl.style.color = rar.color;
  iconEl.textContent = f.icon;
  nameEl.textContent = f.name;
  starsEl.textContent = `★${stars} (+${Math.round((eff.mult - 1) * 100)}% Power)`;
  renderStatBars(statsEl, eff);
  descEl.textContent = `${f.attackName}: ${f.attackDesc}`;
}

function renderSelect() {
  syncGoldDisplays();
  const heading = $('select-heading');
  const sub = $('select-sub');
  if (state.mode === 'boss') {
    heading.textContent = 'BOSS BATTLE — PREPARE';
    sub.textContent = 'Pick your fighter and choose a Boss + Arena below!';
  } else if (state.mode === 'cpu') {
    heading.textContent = '1P VS CPU — SELECT FIGHTERS';
    sub.textContent = 'Click P1 or CPU card to customize either side.';
  } else {
    heading.textContent = '2P LOCAL BATTLE — SELECT FIGHTERS';
    sub.textContent = 'Click P1 or P2 card, then choose an unlocked fighter.';
  }

  renderSlotCard(1);
  renderSlotCard(2);

  // Boss picker
  const bossPicker = $('boss-picker');
  bossPicker.hidden = state.mode !== 'boss';
  if (state.mode === 'boss') {
    bossPicker.replaceChildren();
    for (const boss of BOSSES) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `b2-boss-btn${state.bossId === boss.id ? ' selected' : ''}`;
      const top = document.createElement('div');
      top.style.cssText = 'display:flex;align-items:center;justify-content:space-between;font-weight:700;font-family:Fredoka,sans-serif;';
      top.textContent = `${boss.icon} ${boss.name}`;
      const subTxt = document.createElement('div');
      subTxt.style.cssText = 'font-size:11px;color:#fda4af;font-family:JetBrains Mono,monospace;';
      subTxt.textContent = `${boss.difficulty} · ${boss.hp} HP · +${boss.rewards.gold}g`;
      btn.append(top, subTxt);
      btn.addEventListener('click', () => {
        battleSfx.click();
        state.bossId = boss.id;
        renderSelect();
      });
      bossPicker.appendChild(btn);
    }
  }

  // Fighter grid
  const grid = $('fighter-grid');
  grid.replaceChildren();
  for (const f of FIGHTERS) {
    const stars = save.unlocked[f.id] || 0;
    const unlocked = stars > 0;
    const rar = RARITIES[f.rarity];
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'b2-fighter-tile';
    btn.style.borderColor = unlocked ? rar.border : 'rgba(255,255,255,0.1)';
    if (!unlocked) {
      btn.classList.add('locked');
      btn.disabled = true;
    }
    const isP1 = state.p1Id === f.id;
    const isP2 = state.mode !== 'boss' && state.p2Id === f.id;
    if (isP1 && isP2) btn.classList.add('picked-both');
    else if (isP1) btn.classList.add('picked-p1');
    else if (isP2) btn.classList.add('picked-p2');

    const icon = document.createElement('div');
    icon.className = 'b2-tile-icon';
    icon.textContent = unlocked ? f.icon : '🔒';
    const name = document.createElement('div');
    name.className = 'b2-tile-name';
    name.textContent = f.name;
    const meta = document.createElement('div');
    meta.className = 'b2-tile-meta';
    meta.style.color = rar.color;
    meta.textContent = unlocked ? `${rar.label} · ★${stars}` : `${rar.label} · Chest`;

    btn.append(icon, name, meta);
    btn.addEventListener('click', () => {
      if (!unlocked) return;
      battleSfx.click();
      if (state.pickingSlot === 1 || state.mode === 'boss') {
        state.p1Id = f.id;
        if (state.mode !== 'boss') state.pickingSlot = 2;
      } else {
        state.p2Id = f.id;
        state.pickingSlot = 1;
      }
      renderSelect();
    });
    grid.appendChild(btn);
  }

  // Arena picker
  const arenaRow = $('arena-row');
  arenaRow.replaceChildren();
  for (const ar of ARENAS) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `b2-arena-btn${state.arenaId === ar.id ? ' selected' : ''}`;
    btn.textContent = `${ar.icon} ${ar.name}`;
    btn.addEventListener('click', () => {
      battleSfx.click();
      state.arenaId = ar.id;
      renderSelect();
    });
    arenaRow.appendChild(btn);
  }
}

// ───────────────────────── Chest Shop ─────────────────────────
function openChests(fromScreen = 'menu') {
  state.prevScreenBeforeChests = fromScreen;
  state.screen = 'chests';
  hideAllOverlays();
  $('battle-hud').hidden = true;
  $('ov-chests').hidden = false;
  updateTouchVisibility();
  renderChests();
}

function closeChests() {
  if (state.chestBusy) return;
  if (state.prevScreenBeforeChests === 'select') openSelect();
  else openMenu();
}

function renderChests() {
  syncGoldDisplays();
  const grid = $('chest-grid');
  grid.replaceChildren();

  for (const ch of CHESTS) {
    const card = document.createElement('div');
    card.className = 'b2-chest-card';
    card.style.borderColor = ch.color;

    const icon = document.createElement('div');
    icon.className = 'b2-chest-icon';
    icon.textContent = ch.icon;

    const name = document.createElement('div');
    name.style.cssText = 'font-family:Fredoka,sans-serif;font-size:17px;font-weight:700;';
    name.textContent = ch.name;

    const desc = document.createElement('div');
    desc.style.cssText = 'font-size:12px;color:#94a3b8;min-height:32px;';
    desc.textContent = ch.desc;

    const odds = document.createElement('div');
    odds.className = 'b2-odds-row';
    for (const [rKey, pct] of Object.entries(ch.weights)) {
      if (pct <= 0) continue;
      const pill = document.createElement('span');
      pill.className = 'b2-odd-pill';
      pill.style.color = RARITIES[rKey].color;
      pill.textContent = `${RARITIES[rKey].label[0]} ${pct}%`;
      odds.appendChild(pill);
    }

    const buyBtn = document.createElement('button');
    buyBtn.type = 'button';
    buyBtn.className = 'btn b2-btn-gold';
    buyBtn.style.width = '100%';
    buyBtn.disabled = state.chestBusy || save.gold < ch.cost;
    buyBtn.textContent = `🪙 Open (${ch.cost}g)`;
    buyBtn.addEventListener('click', () => handleOpenChest(ch));

    card.append(icon, name, desc, odds, buyBtn);
    grid.appendChild(card);
  }
}

function handleOpenChest(chest) {
  if (state.chestBusy) return;
  if (save.gold < chest.cost) {
    battleSfx.error();
    return;
  }
  battleSfx.unlock();
  state.chestBusy = true;
  save.gold -= chest.cost;
  save.chestsOpened += 1;
  persistSave();
  renderChests();

  const stage = $('chest-reveal-stage');
  stage.style.background = 'radial-gradient(circle at 50% 45%, rgba(250, 204, 21, 0.2), rgba(6, 10, 22, 0.9) 70%)';
  stage.replaceChildren();

  const chestIcon = document.createElement('div');
  chestIcon.className = 'b2-reveal-chest shaking';
  chestIcon.textContent = chest.icon;

  const statusTxt = document.createElement('div');
  statusTxt.style.cssText = 'font-family:Fredoka,sans-serif;font-size:17px;font-weight:700;color:#fde047;';
  statusTxt.textContent = `Opening ${chest.name}...`;

  stage.append(chestIcon, statusTxt);

  const reduced = prefersReducedMotion();
  const steps = reduced ? 1 : 5;
  let step = 0;

  const finishRoll = () => {
    const result = rollChest(chest.id);
    const { fighter, rarity } = result;
    const prevStars = save.unlocked[fighter.id] || 0;
    const isNew = prevStars === 0;
    let refund = 0;

    if (isNew) {
      save.unlocked[fighter.id] = 1;
    } else {
      save.unlocked[fighter.id] = Math.min(10, prevStars + 1);
      refund = rarity.refund;
      save.gold += refund;
    }
    persistSave();

    battleSfx.rarityReveal(rarity.id);
    if (!reduced && (rarity.tier >= 2 || isNew)) {
      burstConfetti(stage, { count: rarity.tier === 3 ? 44 : 26, spread: 160 });
    }
    if (rarity.tier >= 2) {
      flashEdgeVignette(rarity.tier === 3 ? 'combo' : 'boost', 0.8);
    }

    stage.style.background = `radial-gradient(circle at 50% 45%, ${rarity.glow}, rgba(6, 10, 22, 0.92) 72%)`;
    stage.style.borderColor = rarity.border;
    stage.replaceChildren();

    const card = document.createElement('div');
    card.className = 'b2-reveal-card';

    const badge = document.createElement('span');
    badge.className = 'b2-rarity-badge';
    badge.style.color = rarity.color;
    badge.textContent = isNew ? `✨ NEW ${rarity.label.toUpperCase()}!` : `⭐ DUPLICATE · ★${save.unlocked[fighter.id]} UPGRADE!`;

    const ico = document.createElement('div');
    ico.style.fontSize = '52px';
    ico.textContent = fighter.icon;

    const title = document.createElement('div');
    title.style.cssText = 'font-family:Fredoka,sans-serif;font-size:22px;font-weight:700;color:#fff;';
    title.textContent = fighter.name;

    const info = document.createElement('div');
    info.style.cssText = 'font-size:13px;color:#e2e8f0;';
    info.textContent = isNew
      ? `${fighter.attackName} — ${fighter.attackDesc}`
      : `+8% Power (Now ★${save.unlocked[fighter.id]}) & +${refund} Gold refund!`;

    card.append(badge, ico, title, info);
    stage.appendChild(card);

    state.chestBusy = false;
    renderChests();
  };

  if (reduced) {
    battleSfx.chestShake(3);
    setTimeout(finishRoll, 160);
    return;
  }

  const tick = () => {
    battleSfx.chestShake(step);
    step++;
    if (step < steps) {
      setTimeout(tick, 145);
    } else {
      setTimeout(finishRoll, 180);
    }
  };
  tick();
}

// ───────────────────────── Battle Engine ─────────────────────────
const GRAVITY = 1580;

function createCombatant(slot, def, { isBoss = false, isCpu = false, stars = 1 } = {}) {
  const eff = isBoss
    ? { stars: 1, hp: def.hp, atk: def.atk, spd: def.spd, jump: def.jump, cooldown: def.cooldown }
    : getEffectiveStats(def, stars);
  const scale = isBoss ? (def.scale || 1.4) : 1;
  return {
    slot,
    id: def.id,
    name: def.name,
    icon: def.icon,
    def,
    isBoss,
    isCpu,
    stars: eff.stars,
    x: slot === 1 ? 210 : ARENA_W - 210,
    y: FLOOR_Y - 54 * scale,
    vx: 0,
    vy: 0,
    w: Math.round(38 * scale),
    h: Math.round(54 * scale),
    scale,
    facing: slot === 1 ? 1 : -1,
    hp: eff.hp,
    maxHp: eff.hp,
    atk: eff.atk,
    spd: eff.spd,
    jumpVel: eff.jump,
    baseCooldown: eff.cooldown,
    cooldown: 0,
    grounded: false,
    jumpsLeft: 2,
    coyote: 0,
    jumpBuffer: 0,
    hurtTimer: 0,
    invulnTimer: 0,
    slowTimer: 0,
    dashTimer: 0,
    spinTimer: 0,
    swingAnim: 0,
    enraged: false,
    aiTimer: 0.25,
    aiDir: 0,
    aiJump: false,
    aiAttack: false,
    damageDealt: 0,
    hitsLanded: 0,
  };
}

function startMatch() {
  battleSfx.unlock();
  const arena = getArenaById(state.arenaId);
  const f1Def = getFighterById(state.p1Id);
  const p1 = createCombatant(1, f1Def, {
    isBoss: false,
    isCpu: false,
    stars: save.unlocked[f1Def.id] || 1,
  });

  let p2;
  if (state.mode === 'boss') {
    const bossDef = getBossById(state.bossId);
    p2 = createCombatant(2, bossDef, { isBoss: true, isCpu: true, stars: 1 });
  } else {
    const f2Def = getFighterById(state.p2Id);
    p2 = createCombatant(2, f2Def, {
      isBoss: false,
      isCpu: state.mode === 'cpu',
      stars: save.unlocked[f2Def.id] || 1,
    });
  }

  state.fighters = [p1, p2];
  state.projectiles = [];
  state.effects = [];
  state.particles = [];
  state.floaters = [];
  state.matchTime = 0;
  state.hitstop = 0;
  state.shakeTime = 0;
  state.shakeMag = 0;
  state.winner = null;

  // Ambient arena particles
  state.ambientDots = [];
  for (let i = 0; i < 26; i++) {
    state.ambientDots.push({
      x: Math.random() * ARENA_W,
      y: Math.random() * ARENA_H,
      s: 2 + Math.random() * 4,
      v: 18 + Math.random() * 36,
      a: 0.25 + Math.random() * 0.45,
    });
  }

  // Update HUD labels
  $('hud-p1-name').textContent = `${p1.icon} ${p1.name}`;
  $('hud-p1-stars').textContent = `★${p1.stars}`;
  $('hud-p2-name').textContent = `${p2.icon} ${p2.name}`;
  $('hud-p2-stars').textContent = p2.isBoss ? 'BOSS' : `★${p2.stars}`;
  $('hud-mode-label').textContent = state.mode === 'boss' ? 'BOSS' : (state.mode === 'cpu' ? 'CPU' : '2P');

  const phasePill = $('hud-phase-pill');
  if (state.mode === 'boss') {
    phasePill.hidden = false;
    phasePill.textContent = 'PHASE 1';
    phasePill.classList.remove('enraged');
  } else {
    phasePill.hidden = true;
  }

  $('hud-fps-pill').hidden = !state.showFps;

  hideAllOverlays();
  $('battle-hud').hidden = false;
  state.screen = 'playing';
  keys.clear();
  justPressed.clear();
  touchState.left = false;
  touchState.right = false;
  touchState.jumpQueued = false;
  touchState.attackQueued = false;
  updateTouchVisibility();
  updateBattleHud();

  spawnFloater(ARENA_W / 2, 160, `${arena.icon} FIGHT!`, '#facc15', 30);
}

function addShake(mag, dur = 0.16) {
  const mult = getJuiceMultiplier();
  if (mult <= 0) return;
  state.shakeMag = Math.max(state.shakeMag, mag * mult);
  state.shakeTime = Math.max(state.shakeTime, dur);
}

function addHitstop(sec) {
  const mult = getJuiceMultiplier();
  if (mult <= 0) return;
  state.hitstop = Math.max(state.hitstop, sec * Math.min(1.2, mult));
}

function spawnParticles(x, y, color, count = 12, speed = 220) {
  const mult = getJuiceMultiplier();
  const n = Math.max(3, Math.round(count * Math.max(0.4, mult)));
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2;
    const sp = speed * (0.35 + Math.random() * 0.85);
    state.particles.push({
      x,
      y,
      vx: Math.cos(a) * sp,
      vy: Math.sin(a) * sp - 40,
      r: 2.5 + Math.random() * 4,
      color,
      life: 0.28 + Math.random() * 0.28,
      maxLife: 0.56,
    });
  }
}

function spawnFloater(x, y, text, color = '#ffffff', size = 20) {
  state.floaters.push({
    x,
    y,
    vy: -62,
    text,
    color,
    size,
    life: 0.8,
    maxLife: 0.8,
  });
}

function dealDamage(attacker, target, baseDamage, kbX = 240, kbY = -210, opts = {}) {
  if (target.hp <= 0 || target.invulnTimer > 0) return false;
  const isCrit = opts.forceCrit || Math.random() < 0.14;
  const dmg = Math.max(1, Math.round(baseDamage * (isCrit ? 1.45 : 1)));
  target.hp = Math.max(0, target.hp - dmg);
  target.hurtTimer = 0.18;
  target.invulnTimer = opts.invuln ?? 0.14;

  const kbScale = target.isBoss ? 0.52 : 1;
  const dir = kbX === 0 ? (target.x >= attacker.x ? 1 : -1) : Math.sign(kbX);
  target.vx = dir * Math.abs(kbX) * kbScale;
  target.vy = kbY * kbScale;

  if (opts.slow) {
    target.slowTimer = Math.max(target.slowTimer, opts.slow);
  }
  if (opts.lifesteal && attacker.hp > 0) {
    const heal = Math.max(3, Math.round(dmg * opts.lifesteal));
    attacker.hp = Math.min(attacker.maxHp, attacker.hp + heal);
    spawnFloater(attacker.x + attacker.w / 2, attacker.y - 8, `+${heal}`, '#4ade80', 16);
  }

  attacker.damageDealt += dmg;
  attacker.hitsLanded += 1;

  const cx = target.x + target.w / 2;
  const cy = target.y + target.h * 0.4;
  spawnParticles(cx, cy, isCrit ? '#facc15' : attacker.def.colors.glow, isCrit ? 18 : 11, isCrit ? 290 : 210);
  spawnFloater(cx, target.y - 10, isCrit ? `${dmg}!` : `${dmg}`, isCrit ? '#fde047' : '#ffffff', isCrit ? 24 : 18);

  if (isCrit) {
    battleSfx.crit();
    addShake(9, 0.18);
    addHitstop(0.065);
  } else {
    battleSfx.hit(dmg >= 24);
    addShake(dmg >= 24 ? 6.5 : 4, 0.12);
    addHitstop(dmg >= 24 ? 0.045 : 0.025);
  }

  // Boss Phase 2 Enrage at 50% HP
  if (target.isBoss && !target.enraged && target.hp > 0 && target.hp <= target.maxHp * 0.5) {
    target.enraged = true;
    target.spd = Math.round(target.spd * 1.18);
    target.baseCooldown *= 0.78;
    battleSfx.bossEnrage();
    addShake(12, 0.35);
    flashEdgeVignette('danger', 0.85);
    spawnParticles(cx, cy, '#f43f5e', 30, 340);
    spawnFloater(ARENA_W / 2, 145, '⚠️ BOSS ENRAGED!', '#f43f5e', 28);
    const pill = $('hud-phase-pill');
    pill.textContent = 'PHASE 2 · ENRAGED';
    pill.classList.add('enraged');
  }

  // Check KO
  if (target.hp <= 0 && !state.winner) {
    handleKO(attacker, target);
  }

  return true;
}

function executeAttack(f, opp) {
  const style = (f.isBoss && f.enraged && Math.random() < 0.45 && f.def.altAttackType)
    ? f.def.altAttackType
    : f.def.attackType;
  const cx = f.x + f.w / 2;
  const cy = f.y + f.h * 0.48;
  const dir = f.facing;
  const col = f.def.colors.weapon;
  const glow = f.def.colors.glow;

  f.cooldown = f.baseCooldown;
  f.swingAnim = 0.22;

  if (style === 'sword') {
    battleSfx.swing();
    const reach = 74 * f.scale;
    state.effects.push({
      type: 'slash',
      x: cx + dir * 24,
      y: cy,
      dir,
      r: reach * 0.72,
      color: col,
      glow,
      life: 0.18,
      maxLife: 0.18,
    });
    const hitX = dir > 0 ? cx - 6 : cx - reach;
    if (rectsOverlap(hitX, f.y - 10, reach + 6, f.h + 20, opp.x, opp.y, opp.w, opp.h)) {
      dealDamage(f, opp, f.atk, dir * 280, -230);
    }
    // Epic Valkyrie also fires a light crescent wave
    if (f.id === 'valkyrie') {
      state.projectiles.push({
        owner: f,
        style: 'crescent',
        x: cx + dir * 24,
        y: cy,
        vx: dir * 560,
        vy: 0,
        r: 14,
        dmg: Math.round(f.atk * 0.72),
        color: '#fde047',
        glow: '#f472b6',
        life: 0.75,
        pierce: false,
      });
    }
  } else if (style === 'fireball') {
    battleSfx.projectile('fireball');
    state.projectiles.push({
      owner: f,
      style: 'fireball',
      x: cx + dir * 22,
      y: cy - 4,
      vx: dir * 530,
      vy: 0,
      r: 13 * f.scale,
      dmg: f.atk,
      color: '#fde047',
      glow: '#f97316',
      life: 1.5,
      pierce: false,
    });
  } else if (style === 'icewave') {
    battleSfx.projectile('icewave');
    state.projectiles.push({
      owner: f,
      style: 'icewave',
      x: cx + dir * 22,
      y: cy,
      vx: dir * 490,
      vy: 0,
      r: 16,
      dmg: f.atk,
      color: '#cffafe',
      glow: '#22d3ee',
      life: 1.35,
      pierce: true,
      slow: 1.6,
      hitTargets: new Set(),
    });
  } else if (style === 'boomerang') {
    battleSfx.projectile('boomerang');
    state.projectiles.push({
      owner: f,
      style: 'boomerang',
      x: cx + dir * 22,
      y: cy - 4,
      vx: dir * 610,
      vy: 0,
      r: 13,
      dmg: Math.round(f.atk * 0.85),
      color: '#bbf7d0',
      glow: '#22c55e',
      life: 1.45,
      returning: false,
      age: 0,
      hitOut: false,
      hitBack: false,
    });
  } else if (style === 'slam') {
    battleSfx.projectile('slam');
    addShake(7, 0.16);
    const waveSpeed = f.id === 'titan' || f.isBoss ? 470 : 390;
    const waveY = f.y + f.h - 10;
    for (const d of [-1, 1]) {
      state.projectiles.push({
        owner: f,
        style: 'shockwave',
        x: cx + d * 18,
        y: waveY,
        vx: d * waveSpeed,
        vy: 0,
        r: 15 * f.scale,
        dmg: f.atk,
        color: col,
        glow,
        life: 0.72,
        pierce: true,
        hitTargets: new Set(),
      });
    }
    spawnParticles(cx, f.y + f.h, glow, 14, 210);
  } else if (style === 'lightning') {
    battleSfx.projectile('lightning');
    const targetX = opp.x + opp.w / 2;
    const bolts = f.id === 'zeus' ? [targetX - 36, targetX + 36] : [targetX];
    for (const bx of bolts) {
      state.effects.push({
        type: 'lightning',
        x: bx,
        y: 0,
        w: 30,
        color: '#fef08a',
        glow: '#38bdf8',
        life: 0.24,
        maxLife: 0.24,
      });
      if (Math.abs((opp.x + opp.w / 2) - bx) < opp.w * 0.85 + 24) {
        dealDamage(f, opp, Math.round(f.atk * (bolts.length > 1 ? 0.78 : 1.05)), dir * 180, -290);
      }
    }
    addShake(7, 0.16);
  } else if (style === 'dash') {
    battleSfx.projectile('dash');
    f.dashTimer = 0.18;
    f.invulnTimer = Math.max(f.invulnTimer, 0.2);
    f.vx = dir * 820;
    f.vy = Math.min(f.vy, -40);
    state.effects.push({
      type: 'dashTrail',
      x: f.x,
      y: f.y,
      w: f.w,
      h: f.h,
      color: glow,
      life: 0.22,
      maxLife: 0.22,
    });
    const dist = Math.hypot((opp.x + opp.w / 2) - (cx + dir * 65), (opp.y + opp.h / 2) - cy);
    if (dist < 105) {
      dealDamage(f, opp, f.atk, dir * 320, -220, {
        lifesteal: f.id === 'phantom' ? 0.35 : 0,
      });
    }
  } else if (style === 'laser') {
    battleSfx.projectile('laser');
    const beamY = cy;
    const beamH = (f.id === 'solaris' || f.isBoss) ? 28 : 18;
    const startX = dir > 0 ? cx + 16 : 0;
    const endX = dir > 0 ? ARENA_W : cx - 16;
    state.effects.push({
      type: 'laser',
      x: startX,
      y: beamY - beamH / 2,
      w: Math.max(10, endX - startX),
      h: beamH,
      color: '#ffffff',
      glow: col,
      life: 0.22,
      maxLife: 0.22,
    });
    if (rectsOverlap(startX, beamY - beamH / 2, Math.max(10, endX - startX), beamH, opp.x, opp.y, opp.w, opp.h)) {
      dealDamage(f, opp, Math.round(f.atk * 1.1), dir * 310, -180);
    }
    addShake(7.5, 0.16);
  } else if (style === 'meteor') {
    battleSfx.projectile('meteor');
    const count = (f.id === 'nova' || (f.isBoss && f.enraged)) ? 3 : 2;
    const baseX = opp.x + opp.w / 2;
    for (let i = 0; i < count; i++) {
      const offset = (i - (count - 1) / 2) * 84 + (Math.random() - 0.5) * 24;
      state.projectiles.push({
        owner: f,
        style: 'meteor',
        x: Math.max(40, Math.min(ARENA_W - 40, baseX + offset)),
        y: -30 - i * 55,
        vx: dir * 65,
        vy: 560,
        r: 18,
        dmg: Math.round(f.atk * 0.85),
        color: '#fde047',
        glow,
        life: 1.6,
        pierce: false,
      });
    }
  } else if (style === 'whirlwind') {
    battleSfx.projectile('whirlwind');
    f.spinTimer = 0.34;
    state.effects.push({
      type: 'whirlwind',
      owner: f,
      r: 72 * f.scale,
      color: col,
      glow,
      life: 0.34,
      maxLife: 0.34,
    });
    const dist = Math.hypot((opp.x + opp.w / 2) - cx, (opp.y + opp.h / 2) - cy);
    if (dist < 88 * f.scale) {
      dealDamage(f, opp, f.atk, (opp.x >= f.x ? 1 : -1) * 340, -340);
    }
  }
}

function rectsOverlap(ax, ay, aw, ah, bx, by, bw, bh) {
  return ax < bx + bw && ax + aw > bx && ay < by + bh && ay + ah > by;
}

function updateAI(f, opp, dt) {
  f.aiTimer -= dt;
  const dx = (opp.x + opp.w / 2) - (f.x + f.w / 2);
  const dy = (opp.y + opp.h / 2) - (f.y + f.h / 2);
  const absX = Math.abs(dx);

  const ranged = ['fireball', 'icewave', 'boomerang', 'laser', 'lightning', 'meteor'].includes(f.def.attackType);
  const idealDist = ranged ? 260 : 70;

  if (f.aiTimer <= 0) {
    f.aiTimer = f.isBoss ? (f.enraged ? 0.14 : 0.22) : 0.18;
    f.aiJump = false;
    f.aiAttack = false;

    if (absX > idealDist + 35) {
      f.aiDir = Math.sign(dx);
    } else if (ranged && absX < 120) {
      f.aiDir = -Math.sign(dx);
    } else if (absX > 32) {
      f.aiDir = Math.sign(dx) * (Math.random() < 0.7 ? 1 : 0);
    } else {
      f.aiDir = 0;
    }

    // Jump to chase higher opponent or jump over incoming projectiles
    const incomingProj = state.projectiles.some(
      (p) => p.owner !== f && Math.abs(p.x - (f.x + f.w / 2)) < 135 && Math.abs(p.y - (f.y + f.h / 2)) < 55,
    );
    if ((dy < -55 && Math.random() < 0.65) || (incomingProj && Math.random() < 0.6) || (Math.random() < 0.08)) {
      f.aiJump = true;
    }

    // Attack when in range & roughly aligned
    const canHit = ranged ? (absX < 560 && Math.abs(dy) < 150) : (absX < 115 && Math.abs(dy) < 75);
    if (canHit && f.cooldown <= 0 && Math.random() < (f.isBoss ? 0.82 : 0.72)) {
      f.facing = dx >= 0 ? 1 : -1;
      f.aiAttack = true;
    }
  }
}

function stepPhysics(dt) {
  const arena = getArenaById(state.arenaId);
  const [p1, p2] = state.fighters;
  if (!p1 || !p2) return;

  state.matchTime += dt;

  if (state.shakeTime > 0) {
    state.shakeTime = Math.max(0, state.shakeTime - dt);
    if (state.shakeTime <= 0) state.shakeMag = 0;
  }

  if (state.hitstop > 0) {
    state.hitstop = Math.max(0, state.hitstop - dt);
    return;
  }

  // Update AI decisions
  for (const f of state.fighters) {
    const opp = f === p1 ? p2 : p1;
    if (f.isCpu) updateAI(f, opp, dt);
  }

  // Fighter movement & physics
  for (const f of state.fighters) {
    const opp = f === p1 ? p2 : p1;
    let moveX = 0;
    let wantJump = false;
    let wantAttack = false;

    if (!f.isCpu && f.slot === 1) {
      if (keys.has('KeyA') || touchState.left) moveX -= 1;
      if (keys.has('KeyD') || touchState.right) moveX += 1;
      if (justPressed.has('KeyW') || touchState.jumpQueued) {
        wantJump = true;
        touchState.jumpQueued = false;
      }
      if (justPressed.has('KeyS') || touchState.attackQueued) {
        wantAttack = true;
        touchState.attackQueued = false;
      }
    } else if (!f.isCpu && f.slot === 2) {
      if (keys.has('ArrowLeft')) moveX -= 1;
      if (keys.has('ArrowRight')) moveX += 1;
      if (justPressed.has('ArrowUp')) wantJump = true;
      if (justPressed.has('ArrowDown')) wantAttack = true;
    } else {
      moveX = f.aiDir;
      wantJump = f.aiJump;
      wantAttack = f.aiAttack;
      f.aiJump = false;
      f.aiAttack = false;
    }

    if (f.cooldown > 0) f.cooldown = Math.max(0, f.cooldown - dt);
    if (f.hurtTimer > 0) f.hurtTimer = Math.max(0, f.hurtTimer - dt);
    if (f.invulnTimer > 0) f.invulnTimer = Math.max(0, f.invulnTimer - dt);
    if (f.slowTimer > 0) f.slowTimer = Math.max(0, f.slowTimer - dt);
    if (f.dashTimer > 0) f.dashTimer = Math.max(0, f.dashTimer - dt);
    if (f.spinTimer > 0) f.spinTimer = Math.max(0, f.spinTimer - dt);
    if (f.swingAnim > 0) f.swingAnim = Math.max(0, f.swingAnim - dt);

    if (moveX !== 0 && f.dashTimer <= 0) {
      f.facing = moveX > 0 ? 1 : -1;
    }

    const speedMult = f.slowTimer > 0 ? 0.6 : 1;
    if (f.dashTimer <= 0) {
      const targetVx = moveX * f.spd * speedMult;
      const accel = f.grounded ? 18 : 11;
      f.vx += (targetVx - f.vx) * Math.min(1, accel * dt);
    }

    if (wantJump) f.jumpBuffer = 0.12;
    else if (f.jumpBuffer > 0) f.jumpBuffer = Math.max(0, f.jumpBuffer - dt);

    if (f.grounded) f.coyote = 0.1;
    else if (f.coyote > 0) f.coyote = Math.max(0, f.coyote - dt);

    if (f.jumpBuffer > 0) {
      if (f.coyote > 0) {
        f.vy = -f.jumpVel;
        f.grounded = false;
        f.coyote = 0;
        f.jumpsLeft = 1;
        f.jumpBuffer = 0;
        battleSfx.jump(false);
        spawnParticles(f.x + f.w / 2, f.y + f.h, '#cbd5e1', 6, 110);
      } else if (f.jumpsLeft > 0) {
        f.vy = -f.jumpVel * 0.92;
        f.jumpsLeft -= 1;
        f.jumpBuffer = 0;
        battleSfx.jump(true);
        spawnParticles(f.x + f.w / 2, f.y + f.h, f.def.colors.glow, 9, 150);
      }
    }

    if (wantAttack && f.cooldown <= 0 && state.screen === 'playing') {
      executeAttack(f, opp);
    }

    // Gravity & integration
    const prevBottom = f.y + f.h;
    f.vy += GRAVITY * dt;
    if (f.vy > 980) f.vy = 980;
    f.x += f.vx * dt;
    f.y += f.vy * dt;

    // Wall bounds
    if (f.x < 16) {
      f.x = 16;
      f.vx = Math.max(0, f.vx);
    } else if (f.x + f.w > ARENA_W - 16) {
      f.x = ARENA_W - 16 - f.w;
      f.vx = Math.min(0, f.vx);
    }

    // Floor & one-way platform collision
    f.grounded = false;
    if (f.y + f.h >= FLOOR_Y) {
      f.y = FLOOR_Y - f.h;
      f.vy = 0;
      f.grounded = true;
      f.jumpsLeft = 2;
    } else if (f.vy >= 0) {
      for (const plat of arena.platforms) {
        const withinX = f.x + f.w - 6 > plat.x && f.x + 6 < plat.x + plat.w;
        if (withinX && prevBottom <= plat.y + 8 && f.y + f.h >= plat.y) {
          f.y = plat.y - f.h;
          f.vy = 0;
          f.grounded = true;
          f.jumpsLeft = 2;
          break;
        }
      }
    }
  }

  // Update projectiles
  for (let i = state.projectiles.length - 1; i >= 0; i--) {
    const p = state.projectiles[i];
    p.life -= dt;
    p.age = (p.age || 0) + dt;

    if (p.style === 'boomerang') {
      if (!p.returning && p.age > 0.36) {
        p.returning = true;
      }
      if (p.returning) {
        const tx = p.owner.x + p.owner.w / 2;
        const ty = p.owner.y + p.owner.h / 2;
        const ang = Math.atan2(ty - p.y, tx - p.x);
        p.vx = Math.cos(ang) * 620;
        p.vy = Math.sin(ang) * 620;
        if (Math.hypot(tx - p.x, ty - p.y) < 28) {
          state.projectiles.splice(i, 1);
          continue;
        }
      }
    }

    p.x += p.vx * dt;
    p.y += p.vy * dt;

    // Trail particles
    if (Math.random() < 0.45) {
      state.particles.push({
        x: p.x,
        y: p.y,
        vx: (Math.random() - 0.5) * 40,
        vy: (Math.random() - 0.5) * 40,
        r: Math.max(2, p.r * 0.35),
        color: p.glow,
        life: 0.18,
        maxLife: 0.18,
      });
    }

    // Meteor floor splash
    if (p.style === 'meteor' && p.y >= FLOOR_Y - p.r) {
      spawnParticles(p.x, FLOOR_Y, p.glow, 16, 260);
      addShake(6, 0.14);
      const target = p.owner === p1 ? p2 : p1;
      if (Math.hypot((target.x + target.w / 2) - p.x, (target.y + target.h / 2) - FLOOR_Y) < 72) {
        dealDamage(p.owner, target, p.dmg, (target.x >= p.x ? 1 : -1) * 260, -250);
      }
      state.projectiles.splice(i, 1);
      continue;
    }

    // Hit opponent check
    const target = p.owner === p1 ? p2 : p1;
    if (rectsOverlap(p.x - p.r, p.y - p.r, p.r * 2, p.r * 2, target.x, target.y, target.w, target.h)) {
      let shouldHit = true;
      if (p.style === 'boomerang') {
        if (!p.returning && p.hitOut) shouldHit = false;
        if (p.returning && p.hitBack) shouldHit = false;
        if (shouldHit) {
          if (!p.returning) p.hitOut = true;
          else p.hitBack = true;
        }
      } else if (p.pierce && p.hitTargets) {
        if (p.hitTargets.has(target)) shouldHit = false;
        else p.hitTargets.add(target);
      }

      if (shouldHit) {
        dealDamage(p.owner, target, p.dmg, Math.sign(p.vx || p.owner.facing) * 250, -210, { slow: p.slow || 0 });
        if (!p.pierce && p.style !== 'boomerang') {
          spawnParticles(p.x, p.y, p.glow, 12, 220);
          state.projectiles.splice(i, 1);
          continue;
        }
      }
    }

    if (p.life <= 0 || p.x < -80 || p.x > ARENA_W + 80 || p.y > ARENA_H + 80) {
      state.projectiles.splice(i, 1);
    }
  }

  // Update visual effects
  for (let i = state.effects.length - 1; i >= 0; i--) {
    state.effects[i].life -= dt;
    if (state.effects[i].life <= 0) state.effects.splice(i, 1);
  }

  // Update particles
  for (let i = state.particles.length - 1; i >= 0; i--) {
    const pt = state.particles[i];
    pt.life -= dt;
    pt.x += pt.vx * dt;
    pt.y += pt.vy * dt;
    pt.vy += 420 * dt;
    if (pt.life <= 0) state.particles.splice(i, 1);
  }

  // Update floaters
  for (let i = state.floaters.length - 1; i >= 0; i--) {
    const fl = state.floaters[i];
    fl.life -= dt;
    fl.y += fl.vy * dt;
    if (fl.life <= 0) state.floaters.splice(i, 1);
  }

  // Ambient background dots
  for (const d of state.ambientDots) {
    if (arena.theme === 'foundry') {
      d.y -= d.v * dt;
      if (d.y < -10) {
        d.y = ARENA_H + 10;
        d.x = Math.random() * ARENA_W;
      }
    } else {
      d.x += d.v * 0.45 * dt;
      if (d.x > ARENA_W + 10) d.x = -10;
    }
  }

  justPressed.clear();
  updateBattleHud();
}

function updateBattleHud() {
  const [p1, p2] = state.fighters;
  if (!p1 || !p2) return;
  $('hud-p1-hp').textContent = `${p1.hp}/${p1.maxHp}`;
  $('hud-p1-bar').style.width = `${Math.max(0, (p1.hp / p1.maxHp) * 100)}%`;
  const cd1 = p1.baseCooldown > 0 ? Math.max(0, 1 - p1.cooldown / p1.baseCooldown) : 1;
  $('hud-p1-cd').style.width = `${Math.round(cd1 * 100)}%`;

  $('hud-p2-hp').textContent = `${p2.hp}/${p2.maxHp}`;
  $('hud-p2-bar').style.width = `${Math.max(0, (p2.hp / p2.maxHp) * 100)}%`;
  const cd2 = p2.baseCooldown > 0 ? Math.max(0, 1 - p2.cooldown / p2.baseCooldown) : 1;
  $('hud-p2-cd').style.width = `${Math.round(cd2 * 100)}%`;
}

function handleKO(winner, loser) {
  state.winner = winner;
  battleSfx.ko();
  addShake(14, 0.4);
  spawnParticles(loser.x + loser.w / 2, loser.y + loser.h / 2, '#facc15', 34, 380);
  flashEdgeVignette('win', 0.85);

  const playerWon = winner.slot === 1 || state.mode === '2p';
  let goldEarned = 35;
  let dashbitzEarned = 15;
  let xpEarned = 20;
  let lbScore = 0;

  if (state.mode === 'boss') {
    const boss = getBossById(state.bossId);
    if (winner.slot === 1) {
      goldEarned = boss.rewards.gold;
      dashbitzEarned = boss.rewards.dashbitz;
      xpEarned = boss.rewards.xp;
      lbScore = boss.rewards.score + Math.round(winner.hp * 4);
      save.bossesDefeated += 1;
      save.wins += 1;
    } else {
      goldEarned = Math.round(boss.rewards.gold * 0.25);
      dashbitzEarned = 10;
      xpEarned = 15;
    }
  } else if (state.mode === 'cpu') {
    if (winner.slot === 1) {
      goldEarned = 75;
      dashbitzEarned = 30;
      xpEarned = 35;
      lbScore = 700 + Math.round(winner.hp * 5) + Math.max(0, Math.round(300 - state.matchTime * 5));
      save.wins += 1;
    } else {
      goldEarned = 25;
      dashbitzEarned = 10;
      xpEarned = 15;
    }
  } else {
    // 2P Local Battle — both players earn fun chest Gold!
    goldEarned = 65;
    dashbitzEarned = 25;
    xpEarned = 30;
    lbScore = 500 + Math.round(winner.hp * 4);
    save.wins += 1;
  }

  save.gold += goldEarned;
  if (lbScore > save.bestScore) save.bestScore = lbScore;
  persistSave();
  syncGoldDisplays();

  // DashBlox rewards & challenges
  addCoins(session.username, dashbitzEarned, { source: 'battle2p' });
  awardXp(session.username, xpEarned);
  updateChallengeProgress(session.username, 'coins', dashbitzEarned);
  if (playerWon && (state.mode === 'cpu' || state.mode === 'boss')) {
    updateChallengeProgress(session.username, 'bot_kos', 1);
  }
  if (playerWon) {
    checkAutoBadges(session.username, { firstWin: true });
  }
  if (lbScore > 0) {
    submitLeaderboardScore('battle2p', lbScore, null, session).catch(() => {});
  }

  setTimeout(() => {
    if (state.screen !== 'playing') return;
    state.screen = 'victory';
    updateTouchVisibility();
    battleSfx.victory();
    if (!prefersReducedMotion()) {
      burstConfetti($('ov-victory'), { count: 36, spread: 180 });
    }

    const arena = getArenaById(state.arenaId);
    let title = `${winner.icon} ${winner.name.toUpperCase()} WINS!`;
    if (state.mode === '2p') {
      title = `PLAYER ${winner.slot} WINS! (${winner.name})`;
    } else if (state.mode === 'boss') {
      title = winner.slot === 1 ? `🏆 BOSS DEFEATED!` : `💀 ${winner.name.toUpperCase()} PREVAILED`;
    } else {
      title = winner.slot === 1 ? `🏆 YOU WIN! (${winner.name})` : `🤖 CPU WINS (${winner.name})`;
    }

    $('vic-title').textContent = title;
    $('vic-sub').textContent = `Match time ${state.matchTime.toFixed(1)}s in ${arena.name} · ${winner.hitsLanded} hits landed`;
    $('vic-gold').textContent = `+${goldEarned}g`;
    $('vic-coins').textContent = `+${dashbitzEarned}`;
    $('vic-xp').textContent = `+${xpEarned} XP`;
    $('ov-victory').hidden = false;
  }, 680);
}

// ───────────────────────── Canvas Rendering ─────────────────────────
let cachedArenaGrad = null;
let cachedArenaKey = '';
let cachedLavaGrad = null;
function drawArena(arena) {
  const key = `${arena.skyTop}|${arena.skyMid}|${arena.skyBottom}`;
  if (!cachedArenaGrad || cachedArenaKey !== key) {
    cachedArenaKey = key;
    cachedArenaGrad = ctx.createLinearGradient(0, 0, 0, ARENA_H);
    cachedArenaGrad.addColorStop(0, arena.skyTop);
    cachedArenaGrad.addColorStop(0.55, arena.skyMid);
    cachedArenaGrad.addColorStop(1, arena.skyBottom);
  }
  ctx.fillStyle = cachedArenaGrad;
  ctx.fillRect(0, 0, ARENA_W, ARENA_H);

  // Theme backdrops
  if (arena.theme === 'sky') {
    ctx.fillStyle = 'rgba(255,255,255,0.14)';
    for (const d of state.ambientDots) {
      ctx.beginPath();
      ctx.ellipse(d.x, d.y * 0.65, d.s * 7, d.s * 2.8, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (arena.theme === 'foundry') {
    // Glowing lava pool at bottom
    if (!cachedLavaGrad) {
      cachedLavaGrad = ctx.createLinearGradient(0, FLOOR_Y, 0, ARENA_H);
      cachedLavaGrad.addColorStop(0, '#f97316');
      cachedLavaGrad.addColorStop(1, '#dc2626');
    }
    ctx.fillStyle = cachedLavaGrad;
    ctx.fillRect(0, FLOOR_Y + 26, ARENA_W, ARENA_H - FLOOR_Y);
    for (const d of state.ambientDots) {
      ctx.fillStyle = `rgba(251, 146, 60, ${d.a})`;
      ctx.beginPath();
      ctx.arc(d.x, d.y, d.s * 0.7, 0, Math.PI * 2);
      ctx.fill();
    }
  } else {
    // Cyber Dojo synthwave grid
    ctx.strokeStyle = 'rgba(192, 132, 252, 0.16)';
    ctx.lineWidth = 1;
    for (let x = 0; x <= ARENA_W; x += 48) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, FLOOR_Y);
      ctx.stroke();
    }
    for (let y = 40; y <= FLOOR_Y; y += 48) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(ARENA_W, y);
      ctx.stroke();
    }
  }

  // Platforms
  for (const p of arena.platforms) {
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.fillRect(p.x + 4, p.y + 6, p.w, p.h);
    ctx.fillStyle = arena.platColor;
    ctx.beginPath();
    ctx.roundRect(p.x, p.y, p.w, p.h, 6);
    ctx.fill();
    ctx.fillStyle = arena.platTop;
    ctx.fillRect(p.x + 3, p.y, p.w - 6, 4);
  }

  // Main Floor
  ctx.fillStyle = arena.floorColor;
  ctx.fillRect(0, FLOOR_Y, ARENA_W, ARENA_H - FLOOR_Y);
  ctx.fillStyle = arena.floorTop;
  ctx.fillRect(0, FLOOR_Y, ARENA_W, 5);
}

function drawFighter(f) {
  const cx = f.x + f.w / 2;
  const cy = f.y + f.h / 2;

  ctx.save();
  if (f.hurtTimer > 0 && Math.floor(f.hurtTimer * 40) % 2 === 0) {
    ctx.filter = 'brightness(2.2)';
  }

  // Boss enrage aura
  if (f.enraged) {
    ctx.save();
    ctx.strokeStyle = '#f43f5e';
    ctx.lineWidth = 4;
    ctx.globalAlpha = 0.55 + Math.sin(state.matchTime * 14) * 0.25;
    ctx.beginPath();
    ctx.ellipse(cx, cy, f.w * 0.85, f.h * 0.72, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // Ground shadow
  ctx.fillStyle = 'rgba(0,0,0,0.32)';
  ctx.beginPath();
  ctx.ellipse(cx, Math.min(FLOOR_Y, f.y + f.h + 2), f.w * 0.52, 6, 0, 0, Math.PI * 2);
  ctx.fill();

  // Body
  ctx.fillStyle = f.slowTimer > 0 ? '#38bdf8' : f.def.colors.body;
  ctx.strokeStyle = '#090d1f';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.roundRect(f.x, f.y + 10 * f.scale, f.w, f.h - 10 * f.scale, 10);
  ctx.fill();
  ctx.stroke();

  // Chest accent stripe
  ctx.fillStyle = f.def.colors.accent;
  ctx.fillRect(f.x + 6 * f.scale, f.y + 24 * f.scale, f.w - 12 * f.scale, 7 * f.scale);

  // Head
  const headR = 14 * f.scale;
  const headY = f.y + 11 * f.scale;
  ctx.fillStyle = f.def.colors.body;
  ctx.beginPath();
  ctx.arc(cx, headY, headR, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Eyes facing direction
  const eyeX = cx + f.facing * 5 * f.scale;
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(eyeX, headY - 1, 4.2 * f.scale, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#0f172a';
  ctx.beginPath();
  ctx.arc(eyeX + f.facing * 1.5 * f.scale, headY - 1, 2.2 * f.scale, 0, Math.PI * 2);
  ctx.fill();

  // Hat / Accessory silhouette
  const hat = f.def.hat;
  ctx.fillStyle = f.def.colors.accent;
  if (hat === 'crown') {
    ctx.fillStyle = '#facc15';
    ctx.beginPath();
    ctx.moveTo(cx - 10 * f.scale, headY - headR + 2);
    ctx.lineTo(cx - 7 * f.scale, headY - headR - 10 * f.scale);
    ctx.lineTo(cx, headY - headR - 3 * f.scale);
    ctx.lineTo(cx + 7 * f.scale, headY - headR - 10 * f.scale);
    ctx.lineTo(cx + 10 * f.scale, headY - headR + 2);
    ctx.closePath();
    ctx.fill();
  } else if (hat === 'horns') {
    ctx.fillStyle = '#fde047';
    ctx.beginPath();
    ctx.moveTo(cx - 9 * f.scale, headY - headR + 4);
    ctx.lineTo(cx - 16 * f.scale, headY - headR - 9 * f.scale);
    ctx.lineTo(cx - 3 * f.scale, headY - headR + 1);
    ctx.moveTo(cx + 9 * f.scale, headY - headR + 4);
    ctx.lineTo(cx + 16 * f.scale, headY - headR - 9 * f.scale);
    ctx.lineTo(cx + 3 * f.scale, headY - headR + 1);
    ctx.fill();
  } else if (hat === 'halo') {
    ctx.strokeStyle = '#fde047';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(cx, headY - headR - 7 * f.scale, 13 * f.scale, 4 * f.scale, 0, 0, Math.PI * 2);
    ctx.stroke();
  } else if (hat === 'visor') {
    ctx.fillStyle = '#22d3ee';
    ctx.fillRect(cx + (f.facing > 0 ? 0 : -12 * f.scale), headY - 4 * f.scale, 12 * f.scale, 6 * f.scale);
  } else if (hat === 'helmet') {
    ctx.fillStyle = '#cbd5e1';
    ctx.beginPath();
    ctx.arc(cx, headY - 2 * f.scale, headR + 1, Math.PI, 0);
    ctx.fill();
  }

  // Player indicator tag above head
  ctx.font = '700 11px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.fillStyle = f.slot === 1 ? '#38bdf8' : (f.isBoss ? '#f43f5e' : '#fb7185');
  const tag = f.isBoss ? 'BOSS' : (f.isCpu ? 'CPU' : `P${f.slot}`);
  ctx.fillText(tag, cx, f.y - 12 * f.scale);

  ctx.restore();
}

function drawProjectilesAndEffects() {
  // Projectiles
  for (const p of state.projectiles) {
    ctx.save();
    if (p.style === 'boomerang') {
      ctx.translate(p.x, p.y);
      ctx.rotate(state.matchTime * 18);
      ctx.fillStyle = p.color;
      ctx.fillRect(-p.r, -4, p.r * 2, 8);
      ctx.fillRect(-4, -p.r, 8, p.r * 2);
    } else if (p.style === 'shockwave') {
      ctx.fillStyle = p.glow;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, Math.PI, 0);
      ctx.fill();
    } else if (p.style === 'crescent') {
      ctx.strokeStyle = p.color;
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, -Math.PI * 0.45, Math.PI * 0.45);
      ctx.stroke();
    } else {
      ctx.fillStyle = p.glow;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r * 0.55, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // Effects
  for (const ef of state.effects) {
    const alpha = Math.max(0, ef.life / ef.maxLife);
    ctx.save();
    ctx.globalAlpha = alpha;
    if (ef.type === 'slash') {
      ctx.strokeStyle = ef.glow;
      ctx.lineWidth = 14 * alpha;
      ctx.beginPath();
      const start = ef.dir > 0 ? -Math.PI * 0.45 : Math.PI * 0.55;
      const end = ef.dir > 0 ? Math.PI * 0.45 : Math.PI * 1.45;
      ctx.arc(ef.x, ef.y, ef.r, start, end);
      ctx.stroke();
      ctx.strokeStyle = ef.color;
      ctx.lineWidth = 8 * alpha;
      ctx.stroke();
    } else if (ef.type === 'lightning') {
      ctx.strokeStyle = ef.glow;
      ctx.lineWidth = 11 * alpha;
      ctx.beginPath();
      let lx = ef.x;
      ctx.moveTo(lx, 0);
      for (let y = 40; y <= FLOOR_Y; y += 44) {
        lx = ef.x + (Math.random() - 0.5) * 28;
        ctx.lineTo(lx, y);
      }
      ctx.stroke();
      ctx.strokeStyle = ef.color;
      ctx.lineWidth = 5 * alpha;
      ctx.stroke();
    } else if (ef.type === 'laser') {
      ctx.fillStyle = ef.glow;
      ctx.fillRect(ef.x, ef.y - 4, ef.w, ef.h + 8);
      ctx.fillStyle = ef.color;
      ctx.fillRect(ef.x, ef.y + 3, ef.w, Math.max(4, ef.h - 6));
    } else if (ef.type === 'dashTrail') {
      ctx.fillStyle = ef.color;
      ctx.beginPath();
      ctx.roundRect(ef.x, ef.y, ef.w, ef.h, 10);
      ctx.fill();
    } else if (ef.type === 'whirlwind' && ef.owner) {
      const cx = ef.owner.x + ef.owner.w / 2;
      const cy = ef.owner.y + ef.owner.h / 2;
      ctx.strokeStyle = ef.color;
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(cx, cy, ef.r * (0.6 + 0.4 * alpha), state.matchTime * 16, state.matchTime * 16 + Math.PI * 1.4);
      ctx.stroke();
    }
    ctx.restore();
  }

  // Particles
  for (const pt of state.particles) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
    ctx.fillStyle = pt.color;
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, pt.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Floating damage numbers
  for (const fl of state.floaters) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, fl.life / fl.maxLife);
    ctx.font = `800 ${fl.size}px "Fredoka", sans-serif`;
    ctx.textAlign = 'center';
    ctx.lineWidth = 4;
    ctx.strokeStyle = '#090d1f';
    ctx.strokeText(fl.text, fl.x, fl.y);
    ctx.fillStyle = fl.color;
    ctx.fillText(fl.text, fl.x, fl.y);
    ctx.restore();
  }
}

function renderFrame() {
  resizeCanvas2D(canvas, ctx, ARENA_W, ARENA_H);
  const arena = getArenaById(state.arenaId);

  ctx.save();
  if (state.shakeTime > 0 && state.shakeMag > 0) {
    const sx = (Math.random() - 0.5) * 2 * state.shakeMag;
    const sy = (Math.random() - 0.5) * 2 * state.shakeMag;
    ctx.translate(sx, sy);
  }

  drawArena(arena);
  for (const f of state.fighters) {
    if (f.hp > 0) drawFighter(f);
  }
  drawProjectilesAndEffects();
  ctx.restore();
}

// ───────────────────────── Main 60Hz Loop ─────────────────────────
let lastTs = performance.now();
let accum = 0;
const FIXED_DT = 1 / 60;
let fpsFrames = 0;
let fpsTimer = 0;

function loop(now) {
  const rawDt = Math.min(0.05, Math.max(0, (now - lastTs) / 1000));
  lastTs = now;

  fpsFrames++;
  fpsTimer += rawDt;
  if (fpsTimer >= 0.45) {
    state.fps = Math.round(fpsFrames / fpsTimer);
    fpsFrames = 0;
    fpsTimer = 0;
    if (state.showFps) {
      $('hud-fps-pill').textContent = `${state.fps} FPS`;
    }
  }

  if (state.screen === 'playing') {
    accum += rawDt;
    while (accum >= FIXED_DT) {
      stepPhysics(FIXED_DT);
      accum -= FIXED_DT;
    }
  } else {
    accum = 0;
  }

  renderFrame();
  requestAnimationFrame(loop);
}

// ───────────────────────── Wire Buttons ─────────────────────────
$('btn-pause').addEventListener('click', () => {
  if (state.screen === 'playing') setPaused(true);
  else if (state.screen === 'paused') setPaused(false);
});
$('btn-mute').addEventListener('click', () => {
  toggleMute();
  syncMuteBtn();
});
$('btn-menu-top').addEventListener('click', () => {
  battleSfx.click();
  openMenu();
});

$('mode-grid').querySelectorAll('.b2-mode-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    battleSfx.click();
    state.mode = btn.dataset.mode;
    renderMenu();
  });
});

$('btn-open-chests').addEventListener('click', () => {
  battleSfx.click();
  openChests('menu');
});
$('btn-choose-fighters').addEventListener('click', () => {
  battleSfx.click();
  openSelect();
});

$('slot-p1').addEventListener('click', () => {
  battleSfx.click();
  state.pickingSlot = 1;
  renderSelect();
});
$('slot-p2').addEventListener('click', () => {
  if (state.mode === 'boss') return;
  battleSfx.click();
  state.pickingSlot = 2;
  renderSelect();
});

$('btn-select-chests').addEventListener('click', () => {
  battleSfx.click();
  openChests('select');
});
$('btn-select-back').addEventListener('click', () => {
  battleSfx.click();
  openMenu();
});
$('btn-start-match').addEventListener('click', () => {
  battleSfx.click();
  startMatch();
});

$('btn-chests-close').addEventListener('click', () => {
  battleSfx.click();
  closeChests();
});

$('btn-resume').addEventListener('click', () => {
  battleSfx.click();
  setPaused(false);
});
$('btn-pause-restart').addEventListener('click', () => {
  battleSfx.click();
  startMatch();
});
$('btn-pause-menu').addEventListener('click', () => {
  battleSfx.click();
  openMenu();
});

$('btn-rematch').addEventListener('click', () => {
  battleSfx.click();
  startMatch();
});
$('btn-vic-chests').addEventListener('click', () => {
  battleSfx.click();
  openChests('menu');
});
$('btn-vic-select').addEventListener('click', () => {
  battleSfx.click();
  openSelect();
});
$('btn-vic-menu').addEventListener('click', () => {
  battleSfx.click();
  openMenu();
});

window.addEventListener('resize', () => {
  resizeCanvas2D(canvas, ctx, ARENA_W, ARENA_H);
  updateTouchVisibility();
});

// Boot
renderMenu();
resizeCanvas2D(canvas, ctx, ARENA_W, ARENA_H);
requestAnimationFrame(loop);
