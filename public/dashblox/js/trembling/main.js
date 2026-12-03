// Trembling Earth: Tales of Beaumont County — Main Game Loop, Combat AI & DashBlox Integration.

import {
  requireSession,
  recordWorldPlayed,
  addCoins,
  awardXp,
  checkAutoBadges,
  unlockBadge,
  updateChallengeProgress,
} from '../auth.js';
import { submitLeaderboardScore } from '../supabase.js';
import { flashEdgeVignette, burstConfetti } from '../core/vfx2d.js';
import {
  GAME_META,
  CHARACTERS,
  ACTS,
  ENEMY_SPECS,
  BOSS_SPECS,
  RELICS,
  CONTRACTS,
  MOON_MODIFIERS,
  CASEBOOK_ENTRIES,
  DEFAULT_CAREER,
  STORY_BEATS,
  LANDMARK_EVENTS,
  GRIT_UPGRADES,
  PORCH_BANTER,
  ACT_ATMOSPHERE_ECHOES,
  BOSS_PHASE_BARKS,
  HERO_TRACK_LINES,
  getDailySeedString,
  createPrng,
  computeRunScore,
  applyRunToCareer,
  getCharacterById,
  getRelicById,
  getStoryBeat,
  getUpgradeCost,
  purchaseGritUpgrade,
  computeCareerBonuses,
} from './specs.js';
import {
  ROOM_COLS,
  ROOM_ROWS,
  TILE_SIZE,
  TILE_WALL,
  TILE_SHALLOW,
  TILE_REEDS,
  TILE_LANDMARK,
  isTileWalkable,
  generateActGraph,
  generateRoomMap,
  generatePorchMap,
} from './worldgen.js';
import { SwampRenderer } from './renderer.js';
import { swampSfx, startSwampMusic, stopSwampMusic, setMusicEnabled, isMusicEnabled } from './audio.js';

const session = requireSession();
if (!session) throw new Error('Session required');
recordWorldPlayed(session.username, 'trembling', 'Trembling Earth: Beaumont County', 'trembling.html');

const $ = (id) => document.getElementById(id);
const canvas = $('te-canvas');
const renderer = new SwampRenderer(canvas);

const CAREER_KEY = `bv_trembling_career_${session.username}`;
const BEST_KEY = `bv_trembling_best_${session.username}`;
const CRT_KEY = 'bv_trembling_crt';
const THEATER_KEY = 'bv_trembling_theater';

function loadCrtPref() {
  try {
    return localStorage.getItem(CRT_KEY) !== '0';
  } catch {
    return true;
  }
}

function loadTheaterPref() {
  try {
    return localStorage.getItem(THEATER_KEY) === '1';
  } catch {
    return false;
  }
}

function loadCareer() {
  try {
    const raw = JSON.parse(localStorage.getItem(CAREER_KEY) || 'null');
    if (raw && typeof raw === 'object') {
      return {
        ...DEFAULT_CAREER,
        ...raw,
        unlockedChars: [...new Set(['renfro', ...(raw.unlockedChars || [])])],
        discoveredRelics: [...new Set(raw.discoveredRelics || [])],
        unlockedCasebook: [...new Set([...DEFAULT_CAREER.unlockedCasebook, ...(raw.unlockedCasebook || [])])],
        unlockedNotes: [...new Set(raw.unlockedNotes || [])],
        upgrades: { ...(raw.upgrades || {}) },
      };
    }
  } catch { /* ignore */ }
  return { ...DEFAULT_CAREER };
}

function saveCareer(career) {
  try {
    localStorage.setItem(CAREER_KEY, JSON.stringify(career));
    localStorage.setItem(BEST_KEY, String(career.bestScore || 0));
  } catch { /* ignore */ }
}

let career = loadCareer();
let selectedHeroId = 'renfro';
let hubRunMode = 'saga';
let activeModifiers = {};
let activeCbCategory = 'characters';
let bannerTimer = null;

function showBanner(text, ms = 2600) {
  const el = $('te-banner-toast');
  if (!el) return;
  el.textContent = text;
  el.hidden = false;
  clearTimeout(bannerTimer);
  bannerTimer = setTimeout(() => { el.hidden = true; }, ms);
}

// Runtime Game State
const state = {
  ready: true,
  phase: 'hub', // 'hub' | 'playing' | 'choice' | 'paused' | 'victory_choice' | 'gameover'
  mode: 'saga',
  seedStr: '',
  rng: Math.random,
  modifiers: {},
  heatTotal: 0,
  actIdx: 0,
  maxActReached: 0,
  actsCleared: 0,
  loopNum: 1,
  actGraph: null,
  roomStep: 0,
  roomType: 'combat',
  roomMap: generateRoomMap({ actIdx: 0, roomType: 'combat', rng: Math.random }),
  roomCleared: false,
  roomsCleared: 0,
  kills: 0,
  meleeSwings: 0,
  elapsedSec: 0,
  bonusScore: 0,
  contract: CONTRACTS[0],
  cluesFound: 0,
  contractSolved: false,
  notePool: [],
  newCasebookIds: [],
  newNoteIds: [],
  relicIds: [],
  hooks: {},
  player: {
    heroId: 'renfro',
    x: 96,
    y: 256,
    vx: 0,
    vy: 0,
    facingX: 1,
    aimAngle: 0,
    hp: 120,
    maxHp: 120,
    oil: 100,
    maxOil: 100,
    lanternBright: false,
    lightBonus: 0,
    invuln: 0,
    dodgeTimer: 0,
    dodgeDx: 0,
    dodgeDy: 0,
    dodgeCd: 0,
    meleeCd: 0,
    rangedCd: 0,
    whistleCd: 0,
    whistleBuff: 0,
    reedCharged: false,
    stealthed: false,
  },
  mccue: null,
  enemies: [],
  projectiles: [],
  pickups: [],
  slashes: [],
  telegraphs: [],
  particles: [],
  popups: [],
  scentTrails: [],
  ripples: [],
  flares: [],
  hexZones: [],
  nearLandmark: false,
  landmarkUsed: false,
  nearStation: null,
  porchCompanions: [],
  petsCount: 0,
  combo: 0,
  comboTimer: 0,
  rippleTimer: 0,
  dialogue: null,
  actTitleCard: null,
  shake: 0,
  hitStop: 0,
  flareFlash: 0,
  lightningFlash: 0,
  thunderTimer: 12,
  defianceUsedThisAct: false,
  crtEnabled: loadCrtPref(),
  theaterMode: loadTheaterPref(),
  domHudWrites: 0,
  lastTick: performance.now(),
};
const hudCache = {};

// Input Tracking
const keys = new Set();
const touchDirs = new Set();
const pointer = { x: 480, y: 256, active: false };

function clearInputs() {
  keys.clear();
  touchDirs.clear();
}

function hasVisibleOverlay() {
  return Boolean(document.querySelector('.te-overlay:not([hidden])'));
}

function recomputeHooks() {
  const h = {
    maxHp: 0, maxOil: 0, meleeMult: 0, rangedMult: 0, projSpeedMult: 0, speedMult: 0,
    oilDrainMult: 0, dodgeCdMult: 0, waterSpeed: 0, lowHpHaste: 0,
    flareDmg: 22, flareRefund: 0, oilHeal: 0, campHeal: 0,
    poisonDmg: 0, oilRegen: 0, lightBonus: 0, pierce: 0,
    dodgeShock: 0, scoreMult: 0, blockChance: 0, whistleBuff: 0,
    reedAmbush: 0, meleeFlat: 0, lightDmgBonus: 0, vampEvery5: 0,
    chainEvery4: 0, actHeal: 0, mccueBonus: 0, scentDurationMult: 1,
    killOil: 0, burnDmg: 0, critChance: 0, deathDefiance: 0,
    bossMult: 0, flareRadiusBonus: 0,
  };
  for (const rId of state.relicIds) {
    const rel = getRelicById(rId);
    if (!rel?.hook) continue;
    for (const [k, v] of Object.entries(rel.hook)) {
      if (k === 'flareDmg') h.flareDmg = Math.max(h.flareDmg, v);
      else if (k === 'scentDurationMult') h.scentDurationMult = Math.max(h.scentDurationMult, v);
      else h[k] = (h[k] || 0) + v;
    }
  }
  if (state.mode !== 'daily') {
    const cBonus = computeCareerBonuses(career);
    for (const [k, v] of Object.entries(cBonus)) {
      h[k] = (h[k] || 0) + v;
    }
  }
  state.hooks = h;
  const spec = getCharacterById(state.player.heroId);
  const prevMaxHp = state.player.maxHp;
  state.player.maxHp = spec.maxHp + h.maxHp;
  if (state.player.maxHp > prevMaxHp) {
    state.player.hp = Math.min(state.player.maxHp, state.player.hp + (state.player.maxHp - prevMaxHp));
  }
  state.player.maxOil = spec.maxOil + h.maxOil;
  state.player.oil = Math.min(state.player.maxOil, state.player.oil);
  state.player.lightBonus = h.lightBonus;
}

function spawnPopup(x, y, text, color = '#fde047') {
  state.popups.push({ x, y, text, color, life: 0.85 });
}

function spawnParticles(x, y, color, count = 8, speed = 80) {
  for (let i = 0; i < count; i++) {
    if (state.particles.length >= 120) state.particles.shift();
    const ang = Math.random() * Math.PI * 2;
    const spd = speed * (0.4 + Math.random() * 0.8);
    state.particles.push({
      x, y,
      vx: Math.cos(ang) * spd,
      vy: Math.sin(ang) * spd,
      size: 2 + Math.floor(Math.random() * 3),
      color,
      life: 0.25 + Math.random() * 0.25,
      maxLife: 0.5,
    });
  }
}

function findSafeSpawnNear(baseX, baseY, radius = 12) {
  const clampX = (x) => Math.max(48, Math.min(720, x));
  const clampY = (y) => Math.max(48, Math.min(460, y));
  if (canStandAt(clampX(baseX), clampY(baseY), radius)) {
    return { x: clampX(baseX), y: clampY(baseY) };
  }
  for (let ring = 16; ring <= 96; ring += 16) {
    for (let a = 0; a < 8; a++) {
      const ang = (a / 8) * Math.PI * 2;
      const cx = clampX(baseX + Math.cos(ang) * ring);
      const cy = clampY(baseY + Math.sin(ang) * ring);
      if (canStandAt(cx, cy, radius)) return { x: cx, y: cy };
    }
  }
  return { x: clampX(baseX), y: clampY(baseY) };
}

function tileAtPixel(px, py) {
  const tx = Math.floor(px / TILE_SIZE);
  const ty = Math.floor(py / TILE_SIZE);
  if (tx < 0 || tx >= ROOM_COLS || ty < 0 || ty >= ROOM_ROWS) return 1;
  return state.roomMap.tiles[ty][tx];
}

function canStandAt(px, py, radius = 10) {
  const pts = [
    [px - radius, py - radius],
    [px + radius, py - radius],
    [px - radius, py + radius],
    [px + radius, py + radius],
  ];
  for (const [cx, cy] of pts) {
    if (!isTileWalkable(tileAtPixel(cx, cy))) return false;
  }
  return true;
}

function moveWithCollision(ent, dx, dy, radius = 10) {
  const nx = ent.x + dx;
  if (canStandAt(nx, ent.y, radius)) ent.x = nx;
  const ny = ent.y + dy;
  if (canStandAt(ent.x, ny, radius)) ent.y = ny;
}

function grantCasebook(id) {
  if (!id) return;
  if (!career.unlockedCasebook.includes(id) && !state.newCasebookIds.includes(id)) {
    state.newCasebookIds.push(id);
  }
}

function spawnEnemyInstance(spec, x, y, aiTimer = 0.9) {
  const loopScale = 1 + (state.loopNum - 1) * 0.38;
  const speedMult = state.modifiers.bloodhound ? 1.18 : 1;
  const maxHp = Math.round(spec.hp * loopScale);
  return {
    ...spec,
    isBoss: false,
    x,
    y,
    hp: maxHp,
    maxHp,
    speed: spec.speed * speedMult,
    facingX: -1,
    aiTimer,
    hurtFlash: 0,
    revealedTimer: 0,
    poisonTimer: 0,
    poisonDps: 0,
    burnTimer: 0,
    burnDps: 0,
    rootTimer: 0,
    windupTimer: 0,
    windupDx: 0,
    windupDy: 0,
    windupSpeed: 0,
    windupDuration: 0,
    chargeVx: 0,
    chargeVy: 0,
    chargeTime: 0,
  };
}

function loadRoom(actIdx, step, nodeDef) {
  state.actIdx = actIdx;
  state.maxActReached = Math.max(state.maxActReached, actIdx);
  state.roomStep = step;
  state.roomType = nodeDef.type;
  state.roomCleared = false;
  state.landmarkUsed = false;
  state.nearLandmark = false;
  state.projectiles = [];
  state.slashes = [];
  state.telegraphs = [];
  state.scentTrails = [];
  state.ripples = [];
  state.flares = [];
  state.hexZones = [];

  const needClue =
    !state.contractSolved &&
    state.cluesFound < 3 &&
    (nodeDef.type === 'clue_shrine' || (actIdx < 3 && step === 0 && state.cluesFound <= actIdx));

  const unfoundNotes = CASEBOOK_ENTRIES.filter(
    (e) => e.category === 'author_notes' && !career.unlockedNotes.includes(e.id) && !state.newNoteIds.includes(e.id)
  );
  const hasNote = unfoundNotes.length > 0 && nodeDef.type !== 'boss' && state.rng() < 0.45;

  const map = generateRoomMap({
    actIdx,
    roomType: nodeDef.type,
    loopNum: state.loopNum,
    hasClue: needClue,
    hasAuthorNote: hasNote,
    modifiers: state.modifiers,
    rng: state.rng,
  });
  state.roomMap = map;

  state.player.x = (map.spawn.tx + 0.5) * TILE_SIZE;
  state.player.y = (map.spawn.ty + 0.5) * TILE_SIZE;
  if (state.mccue) {
    state.mccue.x = state.player.x - 18;
    state.mccue.y = state.player.y + 14;
    state.mccue.lungeCd = 0;
  }

  // Pickups
  state.pickups = [];
  if (map.cluePos) {
    state.pickups.push({
      kind: 'clue',
      x: (map.cluePos.tx + 0.5) * TILE_SIZE,
      y: (map.cluePos.ty + 0.5) * TILE_SIZE,
      clueName: state.contract.clueNames[state.cluesFound] || 'Swamp Lead',
    });
  }
  if (map.notePos && unfoundNotes.length > 0) {
    const note = unfoundNotes[Math.floor(state.rng() * unfoundNotes.length)];
    state.pickups.push({
      kind: 'note',
      x: (map.notePos.tx + 0.5) * TILE_SIZE,
      y: (map.notePos.ty + 0.5) * TILE_SIZE,
      noteId: note.id,
      noteTitle: note.title,
    });
  }
  if (map.oilPos) {
    state.pickups.push({
      kind: 'oil',
      x: (map.oilPos.tx + 0.5) * TILE_SIZE,
      y: (map.oilPos.ty + 0.5) * TILE_SIZE,
    });
  }
  if (map.campfirePos) {
    state.pickups.push({
      kind: 'campfire',
      x: (map.campfirePos.tx + 0.5) * TILE_SIZE,
      y: (map.campfirePos.ty + 0.5) * TILE_SIZE,
      used: false,
    });
  }

  // Enemies
  const loopScale = 1 + (state.loopNum - 1) * 0.38;
  const speedMult = state.modifiers.bloodhound ? 1.18 : 1;
  const bossHpMult = state.modifiers.trembling_earth ? 1.25 : 1;
  const bossAggroMult = state.modifiers.trembling_earth ? 0.83 : 1;

  state.enemies = map.enemySpawns.map((sp) => {
    if (sp.kind === 'boss') {
      const b = BOSS_SPECS[sp.id];
      const maxHp = Math.round(b.hp * loopScale * bossHpMult);
      return {
        ...b,
        isBoss: true,
        x: (sp.tx + 0.5) * TILE_SIZE,
        y: (sp.ty + 0.5) * TILE_SIZE,
        hp: maxHp,
        maxHp,
        speed: b.speed * speedMult,
        facingX: -1,
        aiTimer: 1.1 * bossAggroMult,
        hurtFlash: 0,
        revealedTimer: 0,
        poisonTimer: 0,
        poisonDps: 0,
        burnTimer: 0,
        burnDps: 0,
        rootTimer: 0,
        phase: 1,
        summoned: false,
        slamDone: false,
        contractShattered: false,
        shielded: b.id === 'holwaki',
        windupTimer: 0,
        windupDx: 0,
        windupDy: 0,
        windupSpeed: 0,
        windupDuration: 0,
        chargeVx: 0,
        chargeVy: 0,
        chargeTime: 0,
      };
    }
    const e = ENEMY_SPECS[sp.id];
    return spawnEnemyInstance(
      e,
      (sp.tx + 0.5) * TILE_SIZE,
      (sp.ty + 0.5) * TILE_SIZE,
      0.6 + state.rng() * 1.1
    );
  });

  if (nodeDef.type === 'boss') {
    const boss = state.enemies[0];
    swampSfx.bossRoar();
    if (boss.id === 'holwaki' && state.contractSolved) {
      showBanner('Holwak-í — Mystery Contract primed for Phase 3!', 3200);
    } else {
      showBanner(`${boss.name} — ${boss.title}`, 3000);
    }
    grantCasebook(
      boss.id === 'hollow_man' ? 'cb_hollow_man' :
      boss.id === 'elder_vance' ? 'cb_ezekiel' :
      boss.id === 'luther_monks' ? 'cb_monks' : 'cb_holwaki'
    );
    if (state.loopNum === 1) {
      openDialogue(`boss_${boss.id}`);
    }
  } else {
    showBanner(`${ACTS[actIdx].title} • ${nodeDef.label}`, 2200);
    if (step === 0 && state.loopNum === 1) {
      openDialogue(`act_${actIdx}`);
    }
  }

  const actSpec = ACTS[actIdx] || ACTS[0];
  if (step === 0 || (state.mode === 'boss_rush' && nodeDef.type === 'boss')) {
    state.actTitleCard = {
      title: actSpec.title,
      subtitle: actSpec.era || actSpec.book || actSpec.subtitle || '',
      timer: 2.8,
      maxT: 2.8,
    };
  } else {
    state.actTitleCard = null;
  }

  startSwampMusic(actIdx, nodeDef.type === 'boss');
  updateHud();
}

function renderDialogueBox() {
  const box = $('te-dialogue-box');
  if (!state.dialogue) {
    box.hidden = true;
    return;
  }
  const beat = state.dialogue.beat;
  box.hidden = false;
  $('te-dlg-speaker').textContent = state.dialogue.speaker || beat.speaker;
  $('te-dlg-era').textContent = beat.eraTag || '';
  $('te-dlg-text').textContent = state.dialogue.lines[state.dialogue.lineIdx] || '';
  const tipEl = $('te-dlg-tip');
  if (tipEl) {
    if (beat.tip && state.dialogue.lineIdx === state.dialogue.lines.length - 1) {
      tipEl.textContent = `[Tip] ${beat.tip}`;
      tipEl.hidden = false;
    } else {
      tipEl.hidden = true;
    }
  }

  const pCanvas = $('te-dlg-portrait');
  const pCtx = pCanvas.getContext('2d');
  pCtx.imageSmoothingEnabled = false;
  pCtx.clearRect(0, 0, pCanvas.width, pCanvas.height);
  const pid = state.dialogue.portraitId || beat.portraitId;
  const sprite = renderer.sprites.portraits[pid] || renderer.sprites.portraits.renfro;
  if (sprite) {
    const scale = Math.min(40 / sprite.width, 40 / sprite.height);
    const dw = sprite.width * scale;
    const dh = sprite.height * scale;
    pCtx.drawImage(sprite, (pCanvas.width - dw) / 2, (pCanvas.height - dh) / 2, dw, dh);
  }
}

function openDialogue(beatId) {
  const beat = getStoryBeat(beatId);
  if (!beat) return;
  clearInputs();
  const heroId = state.player.heroId;
  const heroOverride = beat.heroLines?.[heroId];
  const heroSpec = heroOverride ? getCharacterById(heroId) : null;
  state.dialogue = {
    beat,
    speaker: heroSpec ? heroSpec.name : beat.speaker,
    portraitId: heroSpec ? heroSpec.id : beat.portraitId,
    lines: heroOverride || beat.lines,
    lineIdx: 0,
  };
  swampSfx.dialogueBlip();
  renderDialogueBox();
}

function advanceDialogue() {
  if (!state.dialogue) return;
  state.dialogue.lineIdx += 1;
  if (state.dialogue.lineIdx >= state.dialogue.lines.length) {
    state.dialogue = null;
    renderDialogueBox();
    return;
  }
  swampSfx.dialogueBlip();
  renderDialogueBox();
}

function skipDialogue() {
  state.dialogue = null;
  renderDialogueBox();
}

function openLandmarkShrine() {
  if (state.landmarkUsed || state.roomType === 'boss' || state.phase !== 'playing') return;
  const actId = ACTS[state.actIdx]?.id || 'knowing_tree';
  const ev = LANDMARK_EVENTS[actId];
  if (!ev) return;

  if (actId === 'okefenokee_moon') grantCasebook('cb_well');
  state.phase = 'choice';
  clearInputs();
  $('te-shrine-sub').textContent = ev.subtitle;
  $('te-shrine-title').textContent = ev.title;
  $('te-shrine-desc').textContent = ev.desc;
  const optGrid = $('te-shrine-options');
  optGrid.innerHTML = '';

  for (const opt of ev.options) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'te-card';
    btn.innerHTML = `
      <strong style="color:#fde047;font-size:.9rem;">${opt.label}</strong>
      <div style="font-size:.78rem;color:#cbd5e1;margin-top:4px;">${opt.desc}</div>
    `;
    btn.addEventListener('click', () => {
      state.landmarkUsed = true;
      const rw = opt.reward || {};
      if (rw.hp) {
        state.player.hp = Math.max(10, Math.min(state.player.maxHp, state.player.hp + rw.hp));
      }
      if (rw.oil) {
        state.player.oil = Math.max(0, Math.min(state.player.maxOil, state.player.oil + rw.oil));
      }
      if (rw.score) {
        state.bonusScore += rw.score;
      }
      if (rw.grantRelic) {
        const pool = RELICS.filter((r) => !state.relicIds.includes(r.id));
        const pick = (pool.length ? pool : RELICS)[Math.floor(state.rng() * (pool.length || RELICS.length))];
        if (pick && !state.relicIds.includes(pick.id)) state.relicIds.push(pick.id);
        recomputeHooks();
        showBanner(`Landmark Relic: ${pick.icon} ${pick.name}!`, 2600);
      } else {
        showBanner('Landmark Blessing Claimed!', 2000);
      }
      swampSfx.shrineChime();
      $('te-shrine-overlay').hidden = true;
      state.phase = 'playing';
      updateHud();
    });
    optGrid.appendChild(btn);
  }
  $('te-shrine-overlay').hidden = false;
}

function enterPorch() {
  stopSwampMusic();
  clearInputs();
  state.phase = 'porch';
  state.dialogue = null;
  state.actTitleCard = null;
  renderDialogueBox();
  state.actIdx = 0;
  state.roomType = 'porch';
  state.roomCleared = true;
  state.nearLandmark = false;
  state.nearStation = null;
  state.enemies = [];
  state.projectiles = [];
  state.slashes = [];
  state.telegraphs = [];
  state.hexZones = [];
  state.flares = [];
  state.ripples = [];
  state.scentTrails = [];

  const porchMap = generatePorchMap();
  state.roomMap = porchMap;
  const hero = getCharacterById(selectedHeroId);
  state.player = {
    heroId: hero.id,
    x: (porchMap.spawn.tx + 0.5) * TILE_SIZE,
    y: (porchMap.spawn.ty + 0.5) * TILE_SIZE,
    vx: 0,
    vy: 0,
    facingX: 1,
    aimAngle: 0,
    hp: hero.maxHp,
    maxHp: hero.maxHp,
    oil: hero.maxOil,
    maxOil: hero.maxOil,
    lanternBright: false,
    lightBonus: 0,
    invuln: 0,
    dodgeTimer: 0,
    dodgeDx: 0,
    dodgeDy: 0,
    dodgeCd: 0,
    meleeCd: 0,
    rangedCd: 0,
    whistleCd: 0,
    whistleBuff: 0,
    reedCharged: false,
    stealthed: false,
  };
  state.mode = hubRunMode === 'daily' ? 'daily' : hubRunMode === 'boss_rush' ? 'boss_rush' : 'saga';
  recomputeHooks();
  state.player.hp = state.player.maxHp;
  state.player.oil = state.player.maxOil;

  state.mccue = { x: 9.5 * TILE_SIZE, y: 9.5 * TILE_SIZE, facingX: 1, lungeCd: 0 };
  state.porchCompanions = career.unlockedChars.filter((id) => id !== selectedHeroId);
  state.pickups = [
    { kind: 'campfire', x: (porchMap.campfirePos.tx + 0.5) * TILE_SIZE, y: (porchMap.campfirePos.ty + 0.5) * TILE_SIZE, used: false },
  ];

  $('te-hub-overlay').hidden = true;
  $('te-over-overlay').hidden = true;
  $('te-pause-overlay').hidden = true;
  $('te-choice-overlay').hidden = true;
  $('te-shrine-overlay').hidden = true;
  $('te-porch-bar').hidden = false;
  renderHub();
  updateHud();
}

function openPorchModal(tabMode = null, banterHeroId = null) {
  clearInputs();
  if (tabMode) {
    hubRunMode = tabMode;
    document.querySelectorAll('#hub-mode-tabs .te-tab').forEach((t) => {
      t.classList.toggle('active', t.dataset.runmode === tabMode);
    });
  }
  renderHub(banterHeroId || selectedHeroId);
  $('te-hub-overlay').hidden = false;
}

const MCCUE_QUIPS = [
  'McCue thumps his tail! Nose sharp for the Ogeechee.',
  'Good boy, McCue! He’s ready to track any lead in Beaumont.',
  'McCue lets out a low hound bay toward the East Swamp Gate!',
];

function activatePorchStation(st) {
  if (!st || state.phase !== 'porch') return;
  if (st.action === 'pet_mccue') {
    state.petsCount += 1;
    swampSfx.mccueBark();
    spawnParticles(state.mccue.x, state.mccue.y - 8, '#fb7185', 8, 70);
    spawnPopup(state.mccue.x, state.mccue.y - 18, '♥ Good Boy!', '#fda4af');
    showBanner(MCCUE_QUIPS[(state.petsCount - 1) % MCCUE_QUIPS.length], 2200);
  } else if (st.action === 'workshop') {
    openPorchModal('workshop');
  } else if (st.action === 'modes') {
    openPorchModal(hubRunMode === 'workshop' ? 'saga' : hubRunMode);
  } else if (st.action === 'roster') {
    const compId = state.porchCompanions[0] || selectedHeroId;
    const lines = PORCH_BANTER[compId] || PORCH_BANTER.renfro;
    showBanner(lines[Math.floor(Math.random() * lines.length)], 3200);
    openPorchModal(hubRunMode, compId);
  } else if (st.action === 'casebook') {
    clearInputs();
    renderCasebook();
    $('te-casebook-overlay').hidden = false;
  } else if (st.action === 'start_run') {
    startRun();
  }
}

function startRun() {
  const hero = getCharacterById(selectedHeroId);
  const isDaily = hubRunMode === 'daily';
  const isBossRush = hubRunMode === 'boss_rush';
  const dailyStr = getDailySeedString();
  state.mode = isDaily ? 'daily' : isBossRush ? 'boss_rush' : 'saga';
  state.seedStr = isDaily ? dailyStr : `SAGA-${Date.now()}-${Math.floor(Math.random() * 9999)}`;
  state.rng = createPrng(state.seedStr);
  state.modifiers = isDaily ? {} : { ...activeModifiers };
  state.heatTotal = Object.entries(state.modifiers)
    .filter(([, on]) => on)
    .reduce((sum, [id]) => sum + (MOON_MODIFIERS.find((m) => m.id === id)?.heat || 0), 0);

  state.actIdx = 0;
  state.maxActReached = 0;
  state.actsCleared = 0;
  state.loopNum = 1;
  state.defianceUsedThisAct = false;
  state.lightningFlash = 0;
  state.thunderTimer = 12;
  state.roomsCleared = 0;
  state.kills = 0;
  state.meleeSwings = 0;
  state.elapsedSec = 0;
  state.bonusScore = 0;
  state.cluesFound = 0;
  state.contractSolved = false;
  state.relicIds = [];
  state.newCasebookIds = [];
  state.newNoteIds = [];
  state.contract = CONTRACTS[Math.floor(state.rng() * CONTRACTS.length)];

  state.player = {
    heroId: hero.id,
    x: 96,
    y: 256,
    vx: 0,
    vy: 0,
    facingX: 1,
    aimAngle: 0,
    hp: hero.maxHp,
    maxHp: hero.maxHp,
    oil: hero.maxOil,
    maxOil: hero.maxOil,
    lanternBright: false,
    lightBonus: 0,
    invuln: 0,
    dodgeTimer: 0,
    dodgeDx: 0,
    dodgeDy: 0,
    dodgeCd: 0,
    meleeCd: 0,
    rangedCd: 0,
    whistleCd: 0,
    whistleBuff: 0,
    reedCharged: false,
    stealthed: false,
  };
  recomputeHooks();
  state.player.hp = state.player.maxHp;
  state.player.oil = state.player.maxOil;

  state.mccue = hero.id === 'renfro'
    ? { x: 80, y: 270, facingX: 1, lungeCd: 0 }
    : null;

  grantCasebook(`cb_${hero.id === 'renfro' ? 'renfro' : hero.id}`);
  if (isBossRush) {
    const starterRelic = RELICS[Math.floor(state.rng() * RELICS.length)];
    if (starterRelic) {
      state.relicIds.push(starterRelic.id);
      recomputeHooks();
  state.player.hp = state.player.maxHp;
  state.player.oil = state.player.maxOil;
    }
  }
  state.actGraph = generateActGraph(0, 1, state.rng);
  state.phase = 'playing';
  state.nearStation = null;
  state.dialogue = null;
  renderDialogueBox();
  $('te-porch-bar').hidden = true;
  $('te-hub-overlay').hidden = true;
  $('te-over-overlay').hidden = true;
  $('te-choice-overlay').hidden = true;
  if (isBossRush) {
    loadRoom(0, 3, state.actGraph.stages[3][0]);
  } else {
    loadRoom(0, 0, state.actGraph.stages[0][0]);
  }
}

function getCurrentScore() {
  return Math.max(
    0,
    computeRunScore({
      actsCleared: state.actsCleared,
      loopNum: state.loopNum,
      roomsCleared: state.roomsCleared,
      kills: state.kills,
      cluesFound: state.cluesFound,
      contractSolved: state.contractSolved,
      heatTotal: state.heatTotal,
      elapsedSec: state.elapsedSec,
      won: state.actsCleared >= 4,
    }) + state.bonusScore
  );
}

function damageEnemy(en, rawDmg, isLightDmg = false) {
  let dmg = rawDmg;
  if (en.shadowWeak && (isLightDmg || state.player.lanternBright)) {
    dmg = Math.round(dmg * (1.35 + (state.hooks.lightDmgBonus || 0)));
    en.revealedTimer = Math.max(en.revealedTimer, 2.2);
  }
  if (en.isBoss && state.hooks.bossMult) {
    dmg = Math.round(dmg * (1 + state.hooks.bossMult));
  }
  let isCrit = false;
  if (state.hooks.critChance && Math.random() < state.hooks.critChance) {
    dmg = Math.round(dmg * 1.6);
    isCrit = true;
    swampSfx.critHit();
  }
  if (en.isBoss && en.shielded && !isLightDmg) {
    dmg = Math.max(2, Math.round(dmg * 0.45));
  }
  en.hp -= dmg;
  en.hurtFlash = 0.14;
  spawnParticles(en.x, en.y, isCrit ? '#fef08a' : (en.accent || '#fde047'), isCrit ? 10 : 6, 95);
  spawnPopup(en.x, en.y - 18, isCrit ? `CRIT -${dmg}!` : `-${dmg}`, isCrit ? '#fef08a' : isLightDmg ? '#fef08a' : '#fda4af');
  swampSfx.hit();

  if (en.hp <= 0) {
    state.kills += 1;
    state.combo += 1;
    state.comboTimer = 5.0;
    state.hitStop = Math.max(state.hitStop, 0.032);
    const comboBonus = Math.round((en.score || 60) * Math.min(1.5, Math.max(0, state.combo - 1) * 0.2));
    state.bonusScore += comboBonus + Math.round((en.score || 60) * (state.hooks.scoreMult || 0));
    spawnParticles(en.x, en.y, '#f59e0b', 14, 130);
    if (state.hooks.killOil) {
      state.player.oil = Math.min(state.player.maxOil, state.player.oil + state.hooks.killOil);
    }
    if (state.hooks.vampEvery5 && state.kills % 5 === 0) {
      state.player.hp = Math.min(state.player.maxHp, state.player.hp + state.hooks.vampEvery5);
      spawnPopup(state.player.x, state.player.y - 20, `+${state.hooks.vampEvery5} HP`, '#4ade80');
    }
    if (en.isBoss && en.badgeId) {
      unlockBadge(session.username, en.badgeId);
    }
  }
}

function hurtPlayer(rawDmg) {
  if (state.player.invuln > 0 || state.phase !== 'playing') return;
  if (state.hooks.blockChance && Math.random() < state.hooks.blockChance) {
    spawnPopup(state.player.x, state.player.y - 22, 'BLOCKED!', '#7dd3fc');
    state.player.invuln = 0.4;
    return;
  }
  state.combo = 0;
  state.comboTimer = 0;
  const nextHp = state.player.hp - rawDmg;
  if (nextHp <= 0 && state.hooks.deathDefiance > 0 && !state.defianceUsedThisAct) {
    state.defianceUsedThisAct = true;
    state.player.hp = Math.min(state.player.maxHp, 35);
    state.player.invuln = 1.6;
    state.shake = 8;
    swampSfx.deathDefiance();
    spawnParticles(state.player.x, state.player.y, '#fde047', 18, 150);
    spawnPopup(state.player.x, state.player.y - 26, 'SECOND WIND +35 HP!', '#fde047');
    showBanner("Renfro's WWII Canteen saved you from the brink!", 2600);
    return;
  }
  state.player.hp = Math.max(0, nextHp);
  state.player.invuln = 0.85;
  state.shake = 7;
  swampSfx.playerHurt();
  flashEdgeVignette('rgba(244, 63, 94, 0.55)', 240);
  spawnPopup(state.player.x, state.player.y - 20, `-${rawDmg}`, '#f43f5e');
  if (state.player.hp <= 0) {
    finishRun(false);
  }
}

function triggerMelee() {
  const p = state.player;
  if (p.meleeCd > 0 || state.phase !== 'playing') return;
  const spec = getCharacterById(p.heroId);
  const lowHp = p.hp < p.maxHp * 0.6;
  const haste = lowHp ? 1 - (state.hooks.lowHpHaste || 0) : 1;
  p.meleeCd = Math.max(0.14, spec.meleeCd * haste);
  state.meleeSwings += 1;

  const angle = p.aimAngle;
  p.facingX = Math.cos(angle) >= 0 ? 1 : -1;
  swampSfx.slash();

  let dmg = Math.round(spec.meleeDmg * (1 + (state.hooks.meleeMult || 0)) + (state.hooks.meleeFlat || 0));
  if (p.reedCharged && state.hooks.reedAmbush) {
    dmg = Math.round(dmg * (1 + state.hooks.reedAmbush));
    p.reedCharged = false;
  }

  state.slashes.push({
    x: p.x,
    y: p.y,
    angle,
    range: spec.meleeRange,
    arc: spec.meleeArc,
    t: 0.14,
    maxT: 0.14,
    color: p.heroId === 'charlie' ? 'rgba(251, 146, 60, 0.9)' : 'rgba(253, 224, 71, 0.9)',
  });

  const isLightSlash = p.heroId === 'charlie';
  for (const en of state.enemies) {
    if (en.hp <= 0) continue;
    const dx = en.x - p.x;
    const dy = en.y - p.y;
    const dist = Math.hypot(dx, dy);
    if (dist > spec.meleeRange + en.radius) continue;
    let diff = Math.atan2(dy, dx) - angle;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    if (Math.abs(diff) <= spec.meleeArc * 0.58) {
      damageEnemy(en, dmg, isLightSlash);
      if (state.hooks.burnDmg && en.hp > 0) {
        en.burnTimer = Math.max(en.burnTimer, 3.0);
        en.burnDps = Math.max(en.burnDps, state.hooks.burnDmg / 3.0);
      }
      moveWithCollision(en, Math.cos(angle) * 10, Math.sin(angle) * 10, en.radius);
    }
  }

  if (state.hooks.chainEvery4 && state.meleeSwings % 4 === 0) {
    const near = state.enemies.find((e) => e.hp > 0 && Math.hypot(e.x - p.x, e.y - p.y) < 160);
    if (near) {
      damageEnemy(near, state.hooks.chainEvery4, true);
      spawnPopup(near.x, near.y - 30, '⚡ SPARK!', '#7dd3fc');
    }
  }
}

function triggerRanged() {
  const p = state.player;
  if (p.rangedCd > 0 || state.phase !== 'playing') return;
  const spec = getCharacterById(p.heroId);
  const lowHp = p.hp < p.maxHp * 0.6;
  const haste = lowHp ? 1 - (state.hooks.lowHpHaste || 0) : 1;
  p.rangedCd = Math.max(0.18, spec.rangedCd * haste);

  const angle = p.aimAngle;
  p.facingX = Math.cos(angle) >= 0 ? 1 : -1;
  if (p.heroId === 'zac') swampSfx.slingshot();
  else if (p.heroId === 'boone' || p.heroId === 'charlie') swampSfx.flare();
  else swampSfx.revolver();

  const dmg = Math.round(spec.rangedDmg * (1 + (state.hooks.rangedMult || 0)));
  const projSpeed = spec.rangedSpeed * (1 + (state.hooks.projSpeedMult || 0));
  state.projectiles.push({
    fromPlayer: true,
    heroId: p.heroId,
    x: p.x + Math.cos(angle) * 14,
    y: p.y + Math.sin(angle) * 14,
    vx: Math.cos(angle) * projSpeed,
    vy: Math.sin(angle) * projSpeed,
    dmg,
    radius: p.heroId === 'charlie' ? 6 : 4,
    pierceLeft: state.hooks.pierce || 0,
    bouncesLeft: p.heroId === 'zac' ? 2 : 0,
    hitSet: new Set(),
    isLight: p.heroId === 'charlie' || p.heroId === 'boone',
    color: p.heroId === 'charlie' ? '#fb923c' : p.heroId === 'boone' ? '#fde047' : '#38bdf8',
    life: 1.4,
  });
}

function triggerDodge() {
  const p = state.player;
  if (p.dodgeCd > 0 || p.dodgeTimer > 0 || state.phase !== 'playing') return;
  const spec = getCharacterById(p.heroId);
  p.dodgeCd = Math.max(0.32, spec.dodgeCd * (1 + (state.hooks.dodgeCdMult || 0)));
  p.dodgeTimer = 0.2;
  p.invuln = Math.max(p.invuln, 0.28);

  let dx = 0;
  let dy = 0;
  if (keys.has('KeyW') || keys.has('ArrowUp') || touchDirs.has('up')) dy -= 1;
  if (keys.has('KeyS') || keys.has('ArrowDown') || touchDirs.has('down')) dy += 1;
  if (keys.has('KeyA') || keys.has('ArrowLeft') || touchDirs.has('left')) dx -= 1;
  if (keys.has('KeyD') || keys.has('ArrowRight') || touchDirs.has('right')) dx += 1;
  if (dx === 0 && dy === 0) {
    dx = Math.cos(p.aimAngle);
    dy = Math.sin(p.aimAngle);
  }
  const len = Math.hypot(dx, dy) || 1;
  p.dodgeDx = dx / len;
  p.dodgeDy = dy / len;
  swampSfx.dodge();
  spawnParticles(p.x, p.y, '#cbd5e1', 6, 65);

  if (state.hooks.dodgeShock) {
    for (const en of state.enemies) {
      if (en.hp > 0 && Math.hypot(en.x - p.x, en.y - p.y) < 74) {
        damageEnemy(en, state.hooks.dodgeShock, true);
      }
    }
  }
}

function toggleLantern() {
  if (state.phase !== 'playing' && state.phase !== 'porch') return;
  if (!state.player.lanternBright && state.player.oil <= 1) {
    showBanner('Lantern oil empty! Look for an Oil Tin or Campfire.', 2000);
    return;
  }
  state.player.lanternBright = !state.player.lanternBright;
  swampSfx.lanternToggle();
}

function triggerFlare() {
  const p = state.player;
  if (state.phase !== 'playing') return;
  if (p.oil < 25) {
    showBanner('Need 25 Lantern Oil for a Flare Burst!', 1800);
    return;
  }
  p.oil -= 25;
  state.flareFlash = 1;
  state.shake = 5;
  swampSfx.flare();
  spawnParticles(p.x, p.y, '#fef08a', 20, 180);

  const flareRadius = 185 + (state.hooks.flareRadiusBonus || 0);
  state.telegraphs.push({ x: p.x, y: p.y, radius: flareRadius, t: 0.25, maxT: 0.25, color: '#fef08a' });
  let hits = 0;
  for (const en of state.enemies) {
    if (en.hp <= 0) continue;
    const dist = Math.hypot(en.x - p.x, en.y - p.y);
    if (dist < flareRadius) {
      en.revealedTimer = 4.5;
      en.rootTimer = Math.max(en.rootTimer, 1.3);
      if (en.isBoss && en.shielded) {
        en.shielded = false;
        showBanner('Flare Burst shattered the shadow shield!', 2200);
      }
      damageEnemy(en, state.hooks.flareDmg || 22, true);
      hits++;
    }
  }
  if (hits > 0 && state.hooks.flareRefund) {
    p.oil = Math.min(p.maxOil, p.oil + state.hooks.flareRefund);
  }
}

function triggerWhistle() {
  const p = state.player;
  if (p.whistleCd > 0 || state.phase !== 'playing') return;
  p.whistleCd = 2.5;
  if (state.mccue) swampSfx.mccueBark();
  else swampSfx.whistle?.();

  if (state.hooks.whistleBuff) {
    p.whistleBuff = 2.5;
    for (const en of state.enemies) {
      if (en.hp > 0 && en.shadowWeak && Math.hypot(en.x - p.x, en.y - p.y) < 140) {
        en.rootTimer = 1.4;
      }
    }
  }

  // Scent trail toward uncollected Clue/Note/Oil, else Exit
  const target =
    state.pickups.find((i) => i.kind === 'clue' || i.kind === 'note') ||
    state.pickups.find((i) => i.kind === 'campfire' || i.kind === 'oil') ||
    { x: (state.roomMap.exit.tx + 0.5) * TILE_SIZE, y: (state.roomMap.exit.ty + 0.5) * TILE_SIZE };

  const startX = state.mccue ? state.mccue.x : p.x;
  const startY = state.mccue ? state.mccue.y : p.y;
  const scentLife = 2.8 * (state.hooks.scentDurationMult || 1);
  const steps = 12;
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    state.scentTrails.push({
      x: startX + (target.x - startX) * t,
      y: startY + (target.y - startY) * t,
      life: scentLife,
      maxLife: scentLife,
    });
  }
  const msg = state.mccue
    ? 'McCue catches a scent trail!'
    : (HERO_TRACK_LINES?.[p.heroId] || 'You read the swamp trail ahead!');
  showBanner(msg, 1800);
}

function updateEnemies(dt) {
  const p = state.player;
  for (const en of state.enemies) {
    if (en.hp <= 0) continue;
    if (en.hurtFlash > 0) en.hurtFlash = Math.max(0, en.hurtFlash - dt);
    if (en.revealedTimer > 0) en.revealedTimer = Math.max(0, en.revealedTimer - dt);
    if (en.rootTimer > 0) {
      en.rootTimer = Math.max(0, en.rootTimer - dt);
      continue;
    }
    if (en.poisonTimer > 0) {
      en.poisonTimer = Math.max(0, en.poisonTimer - dt);
      en.hp -= en.poisonDps * dt;
      if (en.hp <= 0) {
        damageEnemy(en, 1, false);
        continue;
      }
    }
    if (en.burnTimer > 0) {
      en.burnTimer = Math.max(0, en.burnTimer - dt);
      en.hp -= en.burnDps * dt;
      if (en.hp <= 0) {
        damageEnemy(en, 1, true);
        continue;
      }
    }

    const dx = p.x - en.x;
    const dy = p.y - en.y;
    const dist = Math.hypot(dx, dy) || 1;
    en.facingX = dx >= 0 ? 1 : -1;

    if (en.windupTimer > 0) {
      en.windupTimer -= dt;
      if (en.windupTimer <= 0) {
        en.windupTimer = 0;
        en.chargeVx = en.windupDx * en.windupSpeed;
        en.chargeVy = en.windupDy * en.windupSpeed;
        en.chargeTime = en.windupDuration;
      }
      if (dist < en.radius + (en.isBoss ? 11 : 10)) hurtPlayer(en.dmg);
      continue;
    }

    if (en.chargeTime > 0) {
      en.chargeTime -= dt;
      moveWithCollision(en, en.chargeVx * dt, en.chargeVy * dt, en.radius);
      if (dist < en.radius + 11) hurtPlayer(en.dmg);
      continue;
    }

    if (!en.isBoss && p.stealthed && en.revealedTimer <= 0 && dist > 280 * 0.55) {
      continue;
    }

    en.aiTimer -= dt;

    if (en.isBoss) {
      // Multi-Phase Bespoke Boss Patterns
      const hpPct = en.hp / en.maxHp;
      const newPhase = hpPct <= 0.35 ? 3 : hpPct <= 0.65 ? 2 : 1;
      if (newPhase > en.phase) {
        en.phase = newPhase;
        swampSfx.phaseShift();
        state.shake = 5;
        let specialBanner = '';
        if (en.id === 'holwaki' && en.phase >= 2 && !en.summoned) {
          en.summoned = true;
          const echoSpec = ENEMY_SPECS.whisper_echo;
          for (const oy of [-54, 54]) {
            const sp = findSafeSpawnNear(en.x - 36, en.y + oy, echoSpec.radius);
            state.enemies.push(spawnEnemyInstance(echoSpec, sp.x, sp.y, 0.9));
          }
          specialBanner = 'Holwak-í splits into Whisper Echoes!';
        }
        if (en.id === 'elder_vance' && !en.summoned) {
          en.summoned = true;
          const zSpec = ENEMY_SPECS.ezekiel_zealot;
          for (const oy of [-58, 58]) {
            const sp = findSafeSpawnNear(en.x - 42, en.y + oy, zSpec.radius);
            state.enemies.push(spawnEnemyInstance(zSpec, sp.x, sp.y, 1.0));
          }
          specialBanner = 'Elder Vance calls Church of Ezekiel Zealots!';
        }
        if (en.id === 'holwaki' && en.phase >= 3 && state.contractSolved && !en.contractShattered) {
          en.contractShattered = true;
          en.shielded = false;
          damageEnemy(en, 110, true);
          specialBanner = 'Mystery Contract Shatters Holwak-í’s Void Shield!';
        }
        const bark = BOSS_PHASE_BARKS?.[en.id]?.[`p${newPhase}`];
        if (specialBanner && bark) {
          showBanner(`${specialBanner} — “${bark}”`, en.id === 'holwaki' && en.phase >= 3 ? 3400 : 2800);
        } else if (specialBanner) {
          showBanner(specialBanner, en.id === 'holwaki' && en.phase >= 3 ? 3200 : 2400);
        } else if (bark) {
          showBanner(bark, 2600);
        }
      }
      if (en.hp <= 0) continue;

      moveWithCollision(en, (dx / dist) * en.speed * 0.65 * dt, (dy / dist) * en.speed * 0.65 * dt, en.radius);

      if (en.aiTimer <= 0) {
        const baseAiCd = en.phase >= 2 ? 1.35 : 1.95;
        en.aiTimer = baseAiCd * (state.modifiers.trembling_earth ? 0.83 : 1);
        const ang = Math.atan2(dy, dx);

        if (en.id === 'hollow_man' && en.phase >= 2 && Math.random() < 0.45) {
          // Shadow blink behind player + delayed hex zone
          const bx = Math.max(48, Math.min(720, p.x - Math.cos(ang) * 78));
          const by = Math.max(48, Math.min(460, p.y - Math.sin(ang) * 78));
          if (canStandAt(bx, by, en.radius)) {
            spawnParticles(en.x, en.y, '#0f172a', 10, 90);
            en.x = bx;
            en.y = by;
            swampSfx.phaseShift();
          }
          state.hexZones.push({ x: en.x, y: en.y, radius: 38, t: 0.55, dmg: en.dmg });
          state.telegraphs.push({ x: en.x, y: en.y, radius: 38, t: 0.55, maxT: 0.55, color: '#f59e0b' });
        } else if (en.id === 'elder_vance' && Math.random() < 0.58) {
          // Ezekiel Hex Ring under player
          const hx = p.x;
          const hy = p.y;
          state.hexZones.push({ x: hx, y: hy, radius: 44, t: 0.85, dmg: en.dmg });
          state.telegraphs.push({ x: hx, y: hy, radius: 44, t: 0.85, maxT: 0.85, color: '#38bdf8' });
        } else if (en.id === 'luther_monks') {
          if (en.phase >= 2 && !en.slamDone) {
            en.slamDone = true;
            state.hexZones.push({ x: en.x, y: en.y, radius: 92, t: 0.72, dmg: en.dmg + 4 });
            state.telegraphs.push({ x: en.x, y: en.y, radius: 92, t: 0.72, maxT: 0.72, color: '#fb923c' });
          } else {
            en.slamDone = false;
            en.windupTimer = 0.35;
            en.windupDx = Math.cos(ang);
            en.windupDy = Math.sin(ang);
            en.windupSpeed = 305;
            en.windupDuration = 0.44;
            state.telegraphs.push({
              x: en.x + Math.cos(ang) * 68,
              y: en.y + Math.sin(ang) * 68,
              radius: 26,
              t: 0.35,
              maxT: 0.35,
              color: '#fb923c',
            });
          }
        } else {
          // Radial or fan projectile burst
          const count = en.id === 'holwaki' ? (en.phase === 3 ? 10 : en.phase === 2 ? 8 : 6) : (en.phase >= 2 ? 6 : 4);
          const spread = en.id === 'holwaki' ? Math.PI * 2 : 1.1;
          const startAng = en.id === 'holwaki' ? ang : ang - spread * 0.5;
          for (let i = 0; i < count; i++) {
            const shotAng = en.id === 'holwaki'
              ? startAng + (i / count) * Math.PI * 2
              : startAng + (count === 1 ? 0 : (i / (count - 1)) * spread);
            state.projectiles.push({
              fromPlayer: false,
              x: en.x,
              y: en.y,
              vx: Math.cos(shotAng) * 215,
              vy: Math.sin(shotAng) * 215,
              dmg: en.dmg,
              radius: 5,
              color: en.accent,
              life: 2.2,
            });
          }
          if (en.id === 'holwaki' && en.phase >= 2) {
            state.hexZones.push({ x: p.x, y: p.y, radius: 42, t: 0.9, dmg: en.dmg });
            state.telegraphs.push({ x: p.x, y: p.y, radius: 42, t: 0.9, maxT: 0.9, color: '#c084fc' });
          }
        }
      }
      if (dist < en.radius + 11) hurtPlayer(en.dmg);
      continue;
    }

    // Normal Enemy Patterns
    if (en.pattern === 'ranged_orbit' || en.pattern === 'ranged_hex' || en.pattern === 'ranged_burst') {
      const desired = 155;
      const moveDir = dist < desired - 25 ? -0.7 : dist > desired + 25 ? 0.85 : 0;
      const strafeX = -dy / dist;
      const strafeY = dx / dist;
      moveWithCollision(
        en,
        ((dx / dist) * moveDir + strafeX * 0.55) * en.speed * dt,
        ((dy / dist) * moveDir + strafeY * 0.55) * en.speed * dt,
        en.radius
      );
      if (en.aiTimer <= 0) {
        en.aiTimer = 1.9 + Math.random() * 0.7;
        const ang = Math.atan2(dy, dx);
        state.projectiles.push({
          fromPlayer: false,
          x: en.x,
          y: en.y,
          vx: Math.cos(ang) * 195,
          vy: Math.sin(ang) * 195,
          dmg: en.dmg,
          radius: 4.5,
          color: en.accent,
          life: 2.0,
        });
      }
    } else {
      moveWithCollision(en, (dx / dist) * en.speed * dt, (dy / dist) * en.speed * dt, en.radius);
      if ((en.pattern === 'heavy_charge' || en.pattern === 'water_lunge') && en.aiTimer <= 0 && dist < 170) {
        en.aiTimer = 2.4;
        const ang = Math.atan2(dy, dx);
        en.windupTimer = 0.35;
        en.windupDx = Math.cos(ang);
        en.windupDy = Math.sin(ang);
        en.windupSpeed = 240;
        en.windupDuration = 0.3;
        state.telegraphs.push({
          x: en.x + Math.cos(ang) * 44,
          y: en.y + Math.sin(ang) * 44,
          radius: 20,
          t: 0.35,
          maxT: 0.35,
          color: en.accent || '#fb923c',
        });
      }
      if (dist < en.radius + 10) {
        hurtPlayer(en.dmg);
      }
    }
  }

  // Check Room Clear
  if (!state.roomCleared && state.enemies.every((e) => e.hp <= 0)) {
    state.roomCleared = true;
    state.roomsCleared += 1;
    const echo = ACT_ATMOSPHERE_ECHOES[ACTS[state.actIdx]?.id];
    showBanner(echo ? `${echo} East Exit →` : 'Clearing Secured! Head through the East Exit →', 3000);
    if (state.roomType === 'ambush') state.bonusScore += 250;
  }
}

function renderRelicDraftCards(picks, onPick) {
  $('choice-relic-section').hidden = false;
  $('choice-path-section').hidden = true;
  const relicGrid = $('choice-relic-grid');
  relicGrid.innerHTML = '';
  for (const rel of picks) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `te-card rarity-${(rel.rarity || 'common').toLowerCase()}`;
    btn.innerHTML = `
      <div style="font-size:1.3rem;">${rel.icon} <strong style="font-size:.92rem;color:#fde047;">${rel.name}</strong></div>
      <div style="font-size:.7rem;color:#7dd3fc;text-transform:uppercase;margin:3px 0;">${rel.rarity}${rel.book ? ` · ${rel.book}` : ''}</div>
      <div style="font-size:.78rem;color:#cbd5e1;line-height:1.35;">${rel.desc}</div>
      ${rel.quote ? `<div style="font-size:.72rem;color:#94a3b8;font-style:italic;margin-top:5px;">“${rel.quote}”</div>` : ''}
    `;
    btn.addEventListener('click', () => {
      if (!state.relicIds.includes(rel.id)) state.relicIds.push(rel.id);
      recomputeHooks();
      swampSfx.relicPick();
      onPick(rel);
    });
    relicGrid.appendChild(btn);
  }
  $('te-choice-overlay').hidden = false;
}

function openChoiceOrAdvance() {
  if (state.roomType === 'boss') {
    if (state.actIdx === 0) {
      grantCasebook('cb_okefenokee_moon');
      grantCasebook('cb_spears');
    } else if (state.actIdx === 1) {
      grantCasebook('cb_well');
      grantCasebook('cb_footfalls');
    } else if (state.actIdx === 2) {
      grantCasebook('cb_staircase');
    }
    state.actsCleared += 1;
    state.defianceUsedThisAct = false;
    if (state.actIdx < 3) {
      const nextAct = state.actIdx + 1;
      if (state.mode === 'boss_rush') {
        state.player.hp = Math.min(state.player.maxHp, state.player.hp + 45 + (state.hooks.actHeal || 0));
        state.player.oil = state.player.maxOil;
        if (nextAct === 3 && state.actsCleared >= 3) state.contractSolved = true;
        openBossRushRelicDraft(nextAct);
        return;
      }
      if (state.hooks.actHeal) {
        state.player.hp = Math.min(state.player.maxHp, state.player.hp + state.hooks.actHeal);
      }
      state.actGraph = generateActGraph(nextAct, state.loopNum, state.rng);
      loadRoom(nextAct, 0, state.actGraph.stages[0][0]);
      return;
    }
    // Act 4 Cleared!
    finishRun(true);
    return;
  }

  // Draft 3 Folklore Relics + choose next node
  state.phase = 'choice';
  clearInputs();
  const availRelics = RELICS.filter((r) => !state.relicIds.includes(r.id));
  const pool = availRelics.length >= 3 ? availRelics : RELICS;
  const picks = [];
  const copy = [...pool];
  while (picks.length < 3 && copy.length > 0) {
    const idx = Math.floor(state.rng() * copy.length);
    picks.push(copy.splice(idx, 1)[0]);
  }
  renderRelicDraftCards(picks, () => showNextPathChoices());
}

function openBossRushRelicDraft(nextAct) {
  state.phase = 'choice';
  clearInputs();
  const availRelics = RELICS.filter((r) => !state.relicIds.includes(r.id));
  const pool = availRelics.length >= 3 ? availRelics : RELICS;
  const picks = [];
  const copy = [...pool];
  while (picks.length < 3 && copy.length > 0) {
    const idx = Math.floor(state.rng() * copy.length);
    picks.push(copy.splice(idx, 1)[0]);
  }
  renderRelicDraftCards(picks, () => {
    $('te-choice-overlay').hidden = true;
    state.phase = 'playing';
    state.actGraph = generateActGraph(nextAct, state.loopNum, state.rng);
    loadRoom(nextAct, 3, state.actGraph.stages[3][0]);
  });
}

function showNextPathChoices() {
  const nextStep = state.roomStep + 1;
  const options = state.actGraph?.stages?.[nextStep];
  if (!options || options.length === 0) {
    $('te-choice-overlay').hidden = true;
    state.phase = 'playing';
    const bossNode = state.actGraph?.stages?.[3]?.[0];
    if (state.roomStep < 3 && bossNode) {
      loadRoom(state.actIdx, 3, bossNode);
    } else {
      finishRun(true);
    }
    return;
  }
  if (options.length === 1) {
    $('te-choice-overlay').hidden = true;
    state.phase = 'playing';
    loadRoom(state.actIdx, nextStep, options[0]);
    return;
  }

  $('choice-relic-section').hidden = true;
  $('choice-path-section').hidden = false;
  const grid = $('choice-path-grid');
  grid.innerHTML = '';
  for (const node of options) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'te-card';
    btn.innerHTML = `
      <div style="font-size:1.25rem;">${node.icon} <strong style="color:#fde047;">${node.label}</strong></div>
      <div style="font-size:.8rem;color:#cbd5e1;margin-top:4px;">${node.desc}</div>
    `;
    btn.addEventListener('click', () => {
      $('te-choice-overlay').hidden = true;
      state.phase = 'playing';
      loadRoom(state.actIdx, nextStep, node);
    });
    grid.appendChild(btn);
  }
}

function finishRun(won) {
  stopSwampMusic();
  clearInputs();
  const score = getCurrentScore();
  const prevChars = new Set(career.unlockedChars);
  const prevGrit = career.grit || 0;

  career = applyRunToCareer(career, {
    score,
    kills: state.kills,
    actsCleared: state.actsCleared,
    maxActReached: state.maxActReached,
    loopNum: state.loopNum,
    heatTotal: state.heatTotal,
    contractSolved: state.contractSolved,
    isDaily: state.mode === 'daily',
    dailyDate: getDailySeedString(),
    relicIds: state.relicIds,
    casebookIds: state.newCasebookIds,
    noteIds: state.newNoteIds,
    won,
  });
  saveCareer(career);
  const gritEarned = Math.max(0, (career.grit || 0) - prevGrit);

  const coinsEarned = Math.max(10, Math.round(score / 65));
  const xpEarned = Math.max(25, Math.round(score / 30));
  addCoins(session.username, coinsEarned);
  awardXp(session.username, xpEarned);
  submitLeaderboardScore(session.username, 'trembling', score);
  if (won) {
    unlockBadge(session.username, 'first_win');
    burstConfetti(36);
    swampSfx.victory();
  } else {
    swampSfx.gameOver();
  }
  if (career.unlockedNotes.length >= 3) {
    unlockBadge(session.username, 'trembling_author');
  }
  checkAutoBadges(session.username);
  updateChallengeProgress(session.username, { gamesPlayed: 1, score });

  const newHeroes = career.unlockedChars.filter((id) => !prevChars.has(id));
  state.phase = won ? 'victory_choice' : 'gameover';

  $('te-over-title').textContent = won
    ? `ACT IV CLEARED — LOOP ${state.loopNum} COMPLETE!`
    : 'THE SWAMP CLAIMS YOUR LANTERN';
  $('te-over-sub').textContent = won
    ? `You stood firm at The Staircase and pushed Holwak-í back beneath the Okefenokee Moon!`
    : `Fell in ${ACTS[state.actIdx].title}. Every clue, relic, and note strengthens your next expedition.`;

  $('te-over-pills').innerHTML = `
    <span class="te-pill oil">Score: ${score.toLocaleString()}</span>
    <span class="te-pill clue">+${coinsEarned} DashBitz</span>
    <span class="te-pill">+${gritEarned} Grit</span>
    <span class="te-pill">Kills: ${state.kills}</span>
    <span class="te-pill">Clues: ${state.cluesFound}/3</span>
  `;

  $('te-over-unlocks').textContent = newHeroes.length > 0
    ? `New Investigator Unlocked: ${newHeroes.map((id) => getCharacterById(id).name).join(', ')}!`
    : `Casebook Entries: ${career.unlockedCasebook.length}/${CASEBOOK_ENTRIES.length} · Author's Notes: ${career.unlockedNotes.length}/6`;

  $('btn-over-endless').hidden = !won;
  $('te-over-overlay').hidden = false;
  renderHub();
}

function descendEndlessLoop() {
  state.loopNum += 1;
  state.actIdx = 0;
  state.cluesFound = 0;
  state.contractSolved = false;
  state.defianceUsedThisAct = false;
  state.contract = CONTRACTS[Math.floor(state.rng() * CONTRACTS.length)];
  state.player.hp = Math.min(state.player.maxHp, state.player.hp + 45);
  state.player.oil = state.player.maxOil;
  state.actGraph = generateActGraph(0, state.loopNum, state.rng);
  state.phase = 'playing';
  $('te-over-overlay').hidden = true;
  if (state.mode === 'boss_rush') {
    loadRoom(0, 3, state.actGraph.stages[3][0]);
    showBanner(`Boss Rush Loop ${state.loopNum} — The Swamp Deepens!`, 2800);
  } else {
    loadRoom(0, 0, state.actGraph.stages[0][0]);
    showBanner(`Endless Loop ${state.loopNum} — The Swamp Deepens!`, 2800);
  }
}

function isProjectileBlocked(px, py) {
  const t = tileAtPixel(px, py);
  return t === TILE_WALL || t === TILE_LANDMARK;
}

function update(dt) {
  const inPorch = state.phase === 'porch';
  const modalOpen = hasVisibleOverlay();
  if ((state.phase !== 'playing' && !inPorch) || state.dialogue || modalOpen) return;
  if (!inPorch) state.elapsedSec += dt;

  if (state.comboTimer > 0) {
    state.comboTimer = Math.max(0, state.comboTimer - dt);
    if (state.comboTimer === 0) state.combo = 0;
  }

  if (state.hitStop > 0) {
    state.hitStop = Math.max(0, state.hitStop - dt);
    return;
  }
  if (state.shake > 0) state.shake = Math.max(0, state.shake - dt * 24);
  if (state.flareFlash > 0) state.flareFlash = Math.max(0, state.flareFlash - dt * 2.2);
  if (state.lightningFlash > 0) state.lightningFlash = Math.max(0, state.lightningFlash - dt * 3.5);
  if (state.actTitleCard) {
    state.actTitleCard.timer = Math.max(0, state.actTitleCard.timer - dt);
    if (state.actTitleCard.timer <= 0) state.actTitleCard = null;
  }
  if (!inPorch && state.actIdx === 1) {
    state.thunderTimer -= dt;
    if (state.thunderTimer <= 0) {
      state.thunderTimer = 15 + Math.random() * 7;
      state.lightningFlash = 0.35;
      swampSfx.swampThunder();
    }
  }

  const p = state.player;
  const spec = getCharacterById(p.heroId);
  if (p.invuln > 0) p.invuln = Math.max(0, p.invuln - dt);
  if (p.dodgeCd > 0) p.dodgeCd = Math.max(0, p.dodgeCd - dt);
  if (p.meleeCd > 0) p.meleeCd = Math.max(0, p.meleeCd - dt);
  if (p.rangedCd > 0) p.rangedCd = Math.max(0, p.rangedCd - dt);
  if (p.whistleCd > 0) p.whistleCd = Math.max(0, p.whistleCd - dt);
  if (p.whistleBuff > 0) p.whistleBuff = Math.max(0, p.whistleBuff - dt);

  // Oil management (unlimited oil on the cozy Beaumont Cabin Porch)
  if (state.hooks.oilRegen && !inPorch) {
    p.oil = Math.min(p.maxOil, p.oil + state.hooks.oilRegen * dt);
  }
  if (p.lanternBright && !inPorch) {
    const drought = state.modifiers.lantern_drought ? 1.3 : 1;
    const drain = 5.4 * drought * Math.max(0.4, 1 + (state.hooks.oilDrainMult || 0));
    p.oil = Math.max(0, p.oil - drain * dt);
    if (p.oil <= 0) {
      p.lanternBright = false;
      showBanner('Lantern sputtered to Low Light!', 1700);
    }
  }

  // Movement
  const tile = tileAtPixel(p.x, p.y);
  if (tile === TILE_REEDS && state.hooks.reedAmbush) {
    p.reedCharged = true;
    p.stealthed = !inPorch;
  } else {
    p.stealthed = false;
  }

  if (p.dodgeTimer > 0) {
    p.dodgeTimer -= dt;
    moveWithCollision(p, p.dodgeDx * 360 * dt, p.dodgeDy * 360 * dt, 10);
  } else {
    let mx = 0;
    let my = 0;
    if (keys.has('KeyW') || keys.has('ArrowUp') || touchDirs.has('up')) my -= 1;
    if (keys.has('KeyS') || keys.has('ArrowDown') || touchDirs.has('down')) my += 1;
    if (keys.has('KeyA') || keys.has('ArrowLeft') || touchDirs.has('left')) mx -= 1;
    if (keys.has('KeyD') || keys.has('ArrowRight') || touchDirs.has('right')) mx += 1;

    const len = Math.hypot(mx, my);
    if (len > 0) {
      mx /= len;
      my /= len;
      if (!pointer.active) p.aimAngle = Math.atan2(my, mx);
      p.facingX = mx !== 0 ? (mx > 0 ? 1 : -1) : p.facingX;
    }
    if (pointer.active) {
      p.aimAngle = Math.atan2(pointer.y - p.y, pointer.x - p.x);
    }

    const inWater = tile === TILE_SHALLOW && !state.hooks.waterSpeed;
    const spd = spec.speed * (1 + (state.hooks.speedMult || 0)) * (p.whistleBuff > 0 ? 1.35 : 1) * (inWater ? 0.72 : 1);
    p.vx = mx * spd;
    p.vy = my * spd;
    moveWithCollision(p, p.vx * dt, p.vy * dt, 10);
    if (tile === TILE_SHALLOW && Math.hypot(p.vx, p.vy) > 15) {
      state.rippleTimer -= dt;
      if (state.rippleTimer <= 0) {
        state.rippleTimer = 0.28;
        state.ripples.push({ x: p.x, y: p.y + 8, life: 0.45, maxLife: 0.45 });
      }
    }
  }

  // McCue AI Companion
  if (state.mccue) {
    const m = state.mccue;
    if (m.lungeCd > 0) m.lungeCd -= dt;
    if (inPorch) {
      const targetX = p.heroId === 'renfro' ? p.x - p.facingX * 26 : 9.5 * TILE_SIZE;
      const targetY = p.heroId === 'renfro' ? p.y + 14 : 9.5 * TILE_SIZE;
      const mdx = targetX - m.x;
      const mdy = targetY - m.y;
      const mdist = Math.hypot(mdx, mdy) || 1;
      m.facingX = mdx >= 0 ? 1 : -1;
      if (mdist > 14) {
        m.x += (mdx / mdist) * 140 * dt;
        m.y += (mdy / mdist) * 140 * dt;
      }
    } else {
      const nearEnemy = state.enemies.find((e) => e.hp > 0 && Math.hypot(e.x - p.x, e.y - p.y) < 130);
      const tx = nearEnemy ? nearEnemy.x : p.x - p.facingX * 26;
      const ty = nearEnemy ? nearEnemy.y : p.y + 14;
      const mdx = tx - m.x;
      const mdy = ty - m.y;
      const mdist = Math.hypot(mdx, mdy) || 1;
      m.facingX = mdx >= 0 ? 1 : -1;
      if (mdist > 14) {
        m.x += (mdx / mdist) * 162 * dt;
        m.y += (mdy / mdist) * 162 * dt;
      }
      if (nearEnemy && mdist < 22 && m.lungeCd <= 0) {
        m.lungeCd = 1.6;
        swampSfx.mccueBark();
        damageEnemy(nearEnemy, 12 + (state.hooks.mccueBonus || 0), false);
      }
    }
  }

  // Pickups
  for (let i = state.pickups.length - 1; i >= 0; i--) {
    const item = state.pickups[i];
    if (Math.hypot(item.x - p.x, item.y - p.y) > 22) continue;
    if (item.kind === 'campfire') {
      if (!item.used) {
        item.used = true;
        const heal = 45 + (state.hooks.campHeal || 0);
        p.hp = Math.min(p.maxHp, p.hp + heal);
        p.oil = p.maxOil;
        swampSfx.campfire();
        spawnPopup(p.x, p.y - 22, `+${heal} HP & Full Oil!`, '#fb923c');
      }
      continue;
    }
    if (item.kind === 'clue') {
      state.cluesFound = Math.min(3, state.cluesFound + 1);
      state.bonusScore += Math.round(140 * (state.hooks.scoreMult || 0));
      swampSfx.clueFound();
      spawnPopup(item.x, item.y - 16, `Clue: ${item.clueName}`, '#fde047');
      if (state.cluesFound >= 3 && !state.contractSolved) {
        state.contractSolved = true;
        const reward = state.contract.rewardScore || 600;
        state.bonusScore += (reward - 600) + Math.round(reward * (state.hooks.scoreMult || 0));
        showBanner(`Contract Solved: ${state.contract.title}!`, 3000);
      } else if (state.contract.clueQuote) {
        showBanner(`Clue ${state.cluesFound}/3: “${state.contract.clueQuote}”`, 2800);
      }
    } else if (item.kind === 'note') {
      if (!state.newNoteIds.includes(item.noteId)) state.newNoteIds.push(item.noteId);
      swampSfx.noteFound();
      showBanner(`Found ${item.noteTitle}! (Added to Casebook)`, 2800);
    } else if (item.kind === 'oil') {
      p.oil = Math.min(p.maxOil, p.oil + 35);
      if (state.hooks.oilHeal) p.hp = Math.min(p.maxHp, p.hp + state.hooks.oilHeal);
      swampSfx.relicPick();
      spawnPopup(item.x, item.y - 14, '+35 Oil', '#fde047');
    }
    state.pickups.splice(i, 1);
  }

  // Projectiles
  for (let i = state.projectiles.length - 1; i >= 0; i--) {
    const pr = state.projectiles[i];
    pr.life -= dt;
    const nx = pr.x + pr.vx * dt;
    const ny = pr.y + pr.vy * dt;
    const hitX = isProjectileBlocked(nx, pr.y);
    const hitY = isProjectileBlocked(pr.x, ny);
    const hitCorner = !hitX && !hitY && isProjectileBlocked(nx, ny);
    if (hitX || hitY || hitCorner) {
      if (pr.bouncesLeft > 0) {
        pr.bouncesLeft--;
        if (hitX) pr.vx *= -1;
        if (hitY) pr.vy *= -1;
        if (hitCorner) {
          pr.vx *= -1;
          pr.vy *= -1;
        }
        if (!isProjectileBlocked(pr.x + pr.vx * dt, pr.y)) pr.x += pr.vx * dt;
        if (!isProjectileBlocked(pr.x, pr.y + pr.vy * dt)) pr.y += pr.vy * dt;
      } else {
        pr.life = 0;
      }
    } else {
      pr.x = nx;
      pr.y = ny;
    }

    if (pr.life <= 0) {
      state.projectiles.splice(i, 1);
      continue;
    }

    if (pr.fromPlayer) {
      for (const en of state.enemies) {
        if (en.hp <= 0) continue;
        if (pr.hitSet && pr.hitSet.has(en)) continue;
        if (Math.hypot(en.x - pr.x, en.y - pr.y) < en.radius + pr.radius) {
          if (pr.hitSet) pr.hitSet.add(en);
          damageEnemy(en, pr.dmg, pr.isLight);
          if (pr.heroId === 'boone') {
            en.rootTimer = Math.max(en.rootTimer, 1.6);
            en.revealedTimer = Math.max(en.revealedTimer, 3.5);
            state.flares.push({ x: pr.x, y: pr.y, life: 4.5 });
            spawnPopup(en.x, en.y - 28, 'SNARED!', '#fde047');
          }
          if (pr.heroId === 'charlie') {
            swampSfx.bottleShatter?.();
            p.hp = Math.min(p.maxHp, p.hp + 6);
            spawnPopup(p.x, p.y - 24, '+6 HP', '#4ade80');
          }
          if (state.hooks.poisonDmg) {
            en.poisonTimer = 3.0;
            en.poisonDps = state.hooks.poisonDmg / 3.0;
          }
          if (pr.pierceLeft > 0) {
            pr.pierceLeft--;
          } else {
            state.projectiles.splice(i, 1);
          }
          break;
        }
      }
    } else if (Math.hypot(p.x - pr.x, p.y - pr.y) < 11 + pr.radius) {
      hurtPlayer(pr.dmg);
      state.projectiles.splice(i, 1);
    }
  }

  updateEnemies(dt);

  // Effects decay
  for (let i = state.slashes.length - 1; i >= 0; i--) {
    state.slashes[i].t -= dt;
    if (state.slashes[i].t <= 0) state.slashes.splice(i, 1);
  }
  for (let i = state.telegraphs.length - 1; i >= 0; i--) {
    state.telegraphs[i].t -= dt;
    if (state.telegraphs[i].t <= 0) state.telegraphs.splice(i, 1);
  }
  for (let i = state.particles.length - 1; i >= 0; i--) {
    const pt = state.particles[i];
    pt.x += pt.vx * dt;
    pt.y += pt.vy * dt;
    pt.life -= dt;
    if (pt.life <= 0) state.particles.splice(i, 1);
  }
  for (let i = state.popups.length - 1; i >= 0; i--) {
    state.popups[i].y -= 24 * dt;
    state.popups[i].life -= dt;
    if (state.popups[i].life <= 0) state.popups.splice(i, 1);
  }
  for (let i = state.scentTrails.length - 1; i >= 0; i--) {
    state.scentTrails[i].life -= dt;
    if (state.scentTrails[i].life <= 0) state.scentTrails.splice(i, 1);
  }
  for (let i = state.ripples.length - 1; i >= 0; i--) {
    state.ripples[i].life -= dt;
    if (state.ripples[i].life <= 0) state.ripples.splice(i, 1);
  }
  for (let i = state.flares.length - 1; i >= 0; i--) {
    state.flares[i].life -= dt;
    if (state.flares[i].life <= 0) state.flares.splice(i, 1);
  }
  for (let i = state.hexZones.length - 1; i >= 0; i--) {
    const hz = state.hexZones[i];
    hz.t -= dt;
    if (hz.t <= 0) {
      swampSfx.hexDetonate();
      state.shake = Math.max(state.shake, 5);
      spawnParticles(hz.x, hz.y, '#fb7185', 12, 120);
      if (Math.hypot(p.x - hz.x, p.y - hz.y) <= hz.radius + 3) {
        hurtPlayer(hz.dmg);
      }
      state.hexZones.splice(i, 1);
    }
  }

  // Porch Station proximity & East Trail Gate auto-launch
  if (inPorch) {
    state.nearLandmark = false;
    let bestSt = null;
    let bestDist = 48;
    for (const st of state.roomMap.stations || []) {
      const sx = st.id === 'mccue_spot' && state.mccue ? state.mccue.x : (st.tx + 0.5) * TILE_SIZE;
      const sy = st.id === 'mccue_spot' && state.mccue ? state.mccue.y : (st.ty + 0.5) * TILE_SIZE;
      const d = Math.hypot(p.x - sx, p.y - sy);
      if (d < bestDist) {
        bestDist = d;
        bestSt = { ...st, tx: sx / TILE_SIZE - 0.5, ty: sy / TILE_SIZE - 0.5 };
      }
    }
    state.nearStation = bestSt;
    if (p.x > 21.6 * TILE_SIZE && Math.abs(p.y - 8.5 * TILE_SIZE) < 44) {
      startRun();
      return;
    }
  } else {
    state.nearStation = null;
    // Landmark proximity check
    if (state.roomType !== 'boss' && !state.landmarkUsed && state.roomMap.landmarkPos) {
      const lx = (state.roomMap.landmarkPos.tx + 0.5) * TILE_SIZE;
      const ly = (state.roomMap.landmarkPos.ty + 0.5) * TILE_SIZE;
      state.nearLandmark = Math.hypot(p.x - lx, p.y - ly) < 48;
    } else {
      state.nearLandmark = false;
    }

    // Exit Gate Check
    if (state.roomCleared) {
      const ex = (state.roomMap.exit.tx + 0.5) * TILE_SIZE;
      const ey = (state.roomMap.exit.ty + 0.5) * TILE_SIZE;
      if (Math.hypot(p.x - ex, p.y - ey) < 28) {
        openChoiceOrAdvance();
      }
    }
  }

  updateHud();
}

function setTextCached(key, id, text) {
  if (hudCache[key] === text) return;
  hudCache[key] = text;
  const el = $(id);
  if (el) el.textContent = text;
}

function updateHud() {
  const p = state.player;
  const hpCur = Math.ceil(p.hp);
  const hpMax = Math.max(1, p.maxHp);
  const hpTxt = `❤️ HP ${hpCur}/${hpMax}`;
  if (hudCache.hp !== hpTxt) {
    hudCache.hp = hpTxt;
    const hpEl = $('hud-hp');
    if (hpEl) {
      hpEl.textContent = hpTxt;
      hpEl.style.setProperty('--pct', `${Math.max(0, Math.min(100, Math.round((hpCur / hpMax) * 100)))}%`);
    }
  }
  const oilCur = Math.ceil(p.oil);
  const oilMax = Math.max(1, p.maxOil);
  const oilTxt = `🪔 Oil ${oilCur}/${oilMax}`;
  if (hudCache.oil !== oilTxt) {
    hudCache.oil = oilTxt;
    const oilEl = $('hud-oil');
    if (oilEl) {
      oilEl.textContent = oilTxt;
      oilEl.style.setProperty('--pct', `${Math.max(0, Math.min(100, Math.round((oilCur / oilMax) * 100)))}%`);
    }
  }
  const lanTxt = p.lanternBright ? '🏮 Bright Light' : '🏮 Low Light';
  if (hudCache.lan !== lanTxt) {
    hudCache.lan = lanTxt;
    const lan = $('hud-lantern');
    lan.textContent = lanTxt;
    lan.classList.toggle('bright', p.lanternBright);
  }
  setTextCached('clues', 'hud-clues', `🔍 Clues ${state.cluesFound}/3`);
  setTextCached('act', 'hud-act', `Act ${state.actIdx + 1}/4 • Loop ${state.loopNum}`);
  const comboKey = state.combo >= 2 ? `🔥 x${state.combo}` : '';
  if (hudCache.combo !== comboKey) {
    hudCache.combo = comboKey;
    const comboEl = $('hud-combo');
    comboEl.hidden = !comboKey;
    if (comboKey) comboEl.textContent = comboKey;
  }
  setTextCached('score', 'hud-score', `★ ${getCurrentScore().toLocaleString()}`);
  const modeTag =
    state.mode === 'daily' ? 'DAILY' :
    state.mode === 'boss_rush' ? 'BOSS RUSH' :
    state.heatTotal > 0 ? `HEAT ${state.heatTotal}` : 'SAGA';
  setTextCached('modeTag', 'hud-mode-tag', modeTag);

  const showPorchBtn = state.phase === 'porch' && !!state.nearStation;
  const showLmBtn = state.phase === 'playing' && state.nearLandmark && !state.landmarkUsed && state.roomType !== 'boss';
  const inspectKey = showPorchBtn ? `P:${state.nearStation.icon}` : showLmBtn ? 'L' : 'H';
  if (hudCache.inspectKey !== inspectKey) {
    hudCache.inspectKey = inspectKey;
    const touchInspect = $('touch-inspect');
    if (touchInspect) {
      touchInspect.hidden = inspectKey === 'H';
      touchInspect.textContent = showPorchBtn ? `${state.nearStation.icon} Use` : '🔍 Inspect';
    }
  }
  const porchModeLabel =
    hubRunMode === 'daily' ? 'Daily Seeded' :
    hubRunMode === 'boss_rush' ? 'Boss Rush' :
    hubRunMode === 'modifiers' ? 'Moon Modifiers' : 'Story Saga';
  setTextCached('porchPill', 'porch-mode-pill', porchModeLabel);

  // Act Trail Mini-Map (rebuild only when roomStep changes)
  const actMapKey = `${state.phase}:${state.roomStep}`;
  if (hudCache.actMapKey !== actMapKey) {
    hudCache.actMapKey = actMapKey;
    const actMap = $('hud-act-map');
    if (actMap) {
      const labels = ['Start', 'Mid 1', 'Mid 2', 'Boss'];
      actMap.innerHTML = labels
        .map((lbl, idx) => {
          const cls = idx < state.roomStep ? 'done' : idx === state.roomStep ? 'active' : '';
          return `<div class="te-act-node ${cls}">${idx === 3 ? '💀' : idx < state.roomStep ? '✓' : '•'} ${lbl}</div>`;
        })
        .join('');
    }
  }

  // Contract & Clue Checklist (rebuild only when contract or cluesFound changes)
  const contractKey = `${state.contract.id}:${state.cluesFound}:${state.contractSolved}`;
  if (hudCache.contractKey !== contractKey) {
    hudCache.contractKey = contractKey;
    state.domHudWrites += 1;
    $('hud-contract-title').textContent = state.contract.title;
    $('hud-contract-brief').textContent = state.contractSolved
      ? 'SOLVED! Holwak-í’s Phase 3 shield will shatter.'
      : state.contract.brief;
    const clueList = $('hud-clue-list');
    clueList.innerHTML = '';
    state.contract.clueNames.forEach((name, idx) => {
      const div = document.createElement('div');
      const found = idx < state.cluesFound;
      div.className = `te-clue-item ${found ? 'found' : ''}`;
      div.textContent = `${found ? '✓' : '○'} ${name}`;
      clueList.appendChild(div);
    });
  }

  // Relics strip (rebuild only when relicIds changes)
  const relicsKey = state.relicIds.join(',');
  if (hudCache.relicsKey !== relicsKey) {
    hudCache.relicsKey = relicsKey;
    state.domHudWrites += 1;
    $('hud-relic-cnt').textContent = String(state.relicIds.length);
    const strip = $('hud-relic-strip');
    if (state.relicIds.length === 0) {
      strip.innerHTML = '<span style="font-size:.76rem;color:#64748b;">Clear a clearing to draft relics.</span>';
    } else {
      strip.innerHTML = '';
      for (const id of state.relicIds) {
        const r = getRelicById(id);
        if (!r) continue;
        const chip = document.createElement('span');
        chip.className = `te-relic-chip rarity-${(r.rarity || 'common').toLowerCase()}`;
        chip.title = `${r.name} (${r.book}) — ${r.desc} "${r.quote}"`;
        chip.textContent = `${r.icon} ${r.name}`;
        strip.appendChild(chip);
      }
    }
  }

  const boss = state.enemies.find((e) => e.isBoss && e.hp > 0);
  const bossBar = $('te-boss-bar');
  if (boss && state.phase === 'playing') {
    const phaseLabel = boss.phase === 3 ? 'PHASE III' : boss.phase === 2 ? 'PHASE II' : 'PHASE I';
    setTextCached('bossPhase', 'te-boss-phase', phaseLabel);
    const bossKey = `${boss.name}:${boss.shielded}:${boss.phase}:${Math.ceil(boss.hp)}/${boss.maxHp}`;
    if (hudCache.bossKey !== bossKey) {
      hudCache.bossKey = bossKey;
      bossBar.hidden = false;
      $('te-boss-name').textContent = `${boss.name}${boss.shielded ? ' (Shielded)' : ''}`;
      $('te-boss-hp-txt').textContent = `${Math.max(0, Math.ceil(boss.hp))} / ${boss.maxHp}`;
      $('te-boss-fill').style.width = `${Math.max(0, (boss.hp / boss.maxHp) * 100)}%`;
    }
  } else if (hudCache.bossKey !== 'none') {
    hudCache.bossKey = 'none';
    bossBar.hidden = true;
  }
}

function drawPortraitThumb(canvasEl, portraitId) {
  if (!canvasEl || !portraitId) return;
  const sprite = renderer.sprites.portraits[portraitId];
  if (!sprite) return;
  const pCtx = canvasEl.getContext('2d');
  pCtx.imageSmoothingEnabled = false;
  pCtx.clearRect(0, 0, canvasEl.width, canvasEl.height);
  const scale = Math.min(30 / sprite.width, 30 / sprite.height);
  const dw = sprite.width * scale;
  const dh = sprite.height * scale;
  pCtx.drawImage(sprite, (canvasEl.width - dw) / 2, (canvasEl.height - dh) / 2, dw, dh);
}

const CASEBOOK_PORTRAIT_MAP = {
  cb_renfro: 'renfro',
  cb_mccue: 'mccue',
  cb_boone: 'boone',
  cb_zac: 'zac',
  cb_charlie: 'charlie',
  cb_hollow_man: 'hollow_man',
  cb_ezekiel: 'elder_vance',
  cb_monks: 'luther_monks',
  cb_holwaki: 'holwaki',
};

const CASEBOOK_EMBLEM_MAP = {
  cb_knowing_tree: '🌲',
  cb_okefenokee_moon: '🌙',
  cb_footfalls: '🔥',
  cb_staircase: '🪨',
  cb_beaumont: '🗺️',
  cb_well: '🪣',
  note_ogeechee_roots: '🌾',
  note_navy_voyage: '⚓',
  note_cs_journalism: '✒️',
  note_trembling_name: '🌊',
  note_petigru: '📜',
  note_one_percent: '🚀',
};

function renderHub(banterHeroId = selectedHeroId) {
  $('hub-career-stats').innerHTML = `
    <span class="te-pill oil">Best: ${career.bestScore.toLocaleString()}</span>
    <span class="te-pill clue">Clears: ${career.clears}</span>
    <span class="te-pill">Grit: ${career.grit.toLocaleString()}</span>
    <span class="te-pill">Author's Notes: ${career.unlockedNotes.length}/6</span>
  `;

  const banterEl = $('hub-banter');
  if (banterEl) {
    const bId = banterHeroId || selectedHeroId;
    const bLines = PORCH_BANTER[bId] || PORCH_BANTER.renfro;
    if (bLines?.length) {
      banterEl.textContent = bLines[0];
      banterEl.hidden = false;
    } else {
      banterEl.hidden = true;
    }
  }

  const dailyBanner = $('hub-daily-banner');
  if (hubRunMode === 'daily') {
    dailyBanner.hidden = false;
    dailyBanner.textContent = `Today's Seed: ${getDailySeedString()} · Daily Best: ${career.dailyBestDate === getDailySeedString() ? career.dailyBest.toLocaleString() : '0'} pts`;
  } else {
    dailyBanner.hidden = true;
  }

  $('hub-bossrush-banner').hidden = hubRunMode !== 'boss_rush';
  $('hub-modifiers-panel').hidden = hubRunMode !== 'modifiers';
  $('hub-workshop-panel').hidden = hubRunMode !== 'workshop';
  $('hub-workshop-grit').textContent = `Grit: ${career.grit.toLocaleString()}`;

  const wsGrid = $('hub-workshop-grid');
  wsGrid.innerHTML = '';
  for (const upg of GRIT_UPGRADES) {
    const rank = Math.max(0, Math.floor(Number(career.upgrades?.[upg.id]) || 0));
    const cost = getUpgradeCost(upg.id, rank);
    const canBuy = cost !== null && career.grit >= cost;
    const pips = Array.from({ length: upg.maxRank }, (_, i) => (i < rank ? '●' : '○')).join(' ');
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `te-card ${rank > 0 ? 'selected' : ''}`;
    btn.dataset.upgradeId = upg.id;
    btn.disabled = cost === null || !canBuy;
    btn.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;">
        <strong style="color:#fde047;">${upg.icon} ${upg.name}</strong>
        <span style="font-size:.74rem;color:#7dd3fc;">${pips}</span>
      </div>
      <div style="font-size:.75rem;color:#cbd5e1;margin:4px 0;">${upg.desc}</div>
      <div style="font-size:.74rem;font-weight:700;color:${cost === null ? '#4ade80' : canBuy ? '#fef08a' : '#94a3b8'};">
        ${cost === null ? '✓ MAXED' : `Upgrade (${cost} Grit)`}
      </div>
    `;
    if (canBuy) {
      btn.addEventListener('click', () => {
        const res = purchaseGritUpgrade(career, upg.id);
        if (res.ok) {
          career = res.career;
          saveCareer(career);
          swampSfx.relicPick();
          renderHub();
        }
      });
    }
    wsGrid.appendChild(btn);
  }

  const modGrid = $('hub-modifiers-grid');
  modGrid.innerHTML = '';
  for (const mod of MOON_MODIFIERS) {
    const on = !!activeModifiers[mod.id];
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `te-card ${on ? 'selected' : ''}`;
    btn.innerHTML = `
      <div>${mod.icon} <strong>${mod.name}</strong> <span style="color:#fde047;font-size:.75rem;">(+${Math.round(mod.scoreMult * 100)}% Score)</span></div>
      <div style="font-size:.75rem;color:#94a3b8;margin-top:3px;">${mod.desc}</div>
    `;
    btn.addEventListener('click', () => {
      activeModifiers[mod.id] = !activeModifiers[mod.id];
      renderHub();
    });
    modGrid.appendChild(btn);
  }

  const heroGrid = $('hub-hero-grid');
  heroGrid.innerHTML = '';
  for (const ch of CHARACTERS) {
    const unlocked = career.unlockedChars.includes(ch.id);
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.disabled = !unlocked;
    btn.className = `te-card ${selectedHeroId === ch.id ? 'selected' : ''}`;
    btn.innerHTML = `
      <div style="display:flex;gap:10px;align-items:flex-start;">
        <canvas class="te-portrait-thumb" width="36" height="36"></canvas>
        <div style="min-width:0;flex:1;">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;">
            <strong style="color:#fde047;">${ch.shortName}</strong>
            <span style="font-size:.72rem;color:#7dd3fc;">${ch.era}</span>
          </div>
          <div style="font-size:.76rem;color:#cbd5e1;margin-top:3px;">${unlocked ? ch.tagline : `🔒 ${ch.unlockDesc}`}</div>
          <div style="font-size:.72rem;color:#94a3b8;margin-top:4px;">${ch.meleeName} · ${ch.rangedName}</div>
        </div>
      </div>
    `;
    drawPortraitThumb(btn.querySelector('canvas'), ch.id);
    if (unlocked) {
      btn.addEventListener('click', () => {
        selectedHeroId = ch.id;
        renderHub(ch.id);
      });
    }
    heroGrid.appendChild(btn);
  }
}

function renderCasebook() {
  const grid = $('cb-grid');
  grid.innerHTML = '';
  const allUnlocked = new Set([...career.unlockedCasebook, ...state.newCasebookIds, ...state.newNoteIds]);
  const entries = CASEBOOK_ENTRIES.filter((e) => e.category === activeCbCategory);
  for (const entry of entries) {
    const unlocked = allUnlocked.has(entry.id);
    const portraitId = unlocked ? CASEBOOK_PORTRAIT_MAP[entry.id] : null;
    const emblem = portraitId ? null : (unlocked ? (CASEBOOK_EMBLEM_MAP[entry.id] || '📜') : '🔒');
    const card = document.createElement('div');
    card.className = `te-card ${unlocked ? 'selected' : ''}`;
    card.style.cursor = 'default';
    card.innerHTML = `
      <div style="display:flex;gap:10px;align-items:flex-start;">
        ${portraitId ? '<canvas class="te-portrait-thumb" width="36" height="36"></canvas>' : `<div class="te-cb-emblem">${emblem}</div>`}
        <div style="min-width:0;flex:1;">
          <div style="font-weight:700;color:${unlocked ? '#fde047' : '#64748b'};">${unlocked ? entry.title : '??? (Locked Lore)'}</div>
          <div style="font-size:.72rem;color:#7dd3fc;margin:2px 0 4px;">${entry.sub}</div>
          <div style="font-size:.78rem;color:#cbd5e1;line-height:1.4;">${unlocked ? entry.body : 'Explore Beaumont County clearings, defeat Act bosses, or find glowing Author’s Notes to unlock.'}</div>
        </div>
      </div>
    `;
    if (portraitId) drawPortraitThumb(card.querySelector('canvas'), portraitId);
    grid.appendChild(card);
  }
}

function togglePause() {
  if (state.phase === 'playing') {
    state.phase = 'paused';
    clearInputs();
    stopSwampMusic();
    $('te-pause-overlay').hidden = false;
  } else if (state.phase === 'paused') {
    state.phase = 'playing';
    $('te-pause-overlay').hidden = true;
    startSwampMusic(state.actIdx, state.roomType === 'boss');
  }
}

function closeHubOverlay() {
  $('te-hub-overlay').hidden = true;
  if (state.phase === 'porch') {
    state.player.heroId = selectedHeroId;
    state.porchCompanions = career.unlockedChars.filter((id) => id !== selectedHeroId);
    recomputeHooks();
    state.player.hp = state.player.maxHp;
    state.player.oil = state.player.maxOil;
    updateHud();
  }
}

const MOVE_KEY_CODES = new Set([
  'KeyW', 'KeyA', 'KeyS', 'KeyD',
  'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight',
]);

// Event Listeners
window.addEventListener('keydown', (e) => {
  if (e.target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName)) return;

  if (e.code === 'KeyP' || e.code === 'Escape') {
    if (!$('te-casebook-overlay').hidden) {
      $('te-casebook-overlay').hidden = true;
    } else if (e.code === 'Escape' && !$('te-shrine-overlay').hidden) {
      $('te-shrine-overlay').hidden = true;
      state.phase = 'playing';
    } else if (!$('te-hub-overlay').hidden) {
      closeHubOverlay();
    } else if (!hasVisibleOverlay() || !$('te-pause-overlay').hidden) {
      if (state.phase === 'playing' || state.phase === 'paused') {
        togglePause();
      }
    }
    return;
  }

  if (e.code === 'KeyC') {
    const cb = $('te-casebook-overlay');
    cb.hidden = !cb.hidden;
    if (!cb.hidden) {
      clearInputs();
      renderCasebook();
    }
    return;
  }

  if (hasVisibleOverlay()) return;

  keys.add(e.code);
  if (MOVE_KEY_CODES.has(e.code)) {
    pointer.active = false;
  }

  if (e.code === 'Space' || e.code === 'ShiftLeft' || e.code === 'ShiftRight') {
    if (state.dialogue) {
      e.preventDefault();
      advanceDialogue();
      return;
    }
    if (state.phase === 'porch' && state.nearStation) {
      e.preventDefault();
      activatePorchStation(state.nearStation);
      return;
    }
    if (state.phase === 'playing') {
      e.preventDefault();
      triggerDodge();
    }
  } else if (e.code === 'Enter' && state.dialogue) {
    e.preventDefault();
    advanceDialogue();
  } else if (e.code === 'KeyJ' || e.code === 'KeyZ') {
    if (!state.dialogue) triggerMelee();
  } else if (e.code === 'KeyK' || e.code === 'KeyX') {
    if (!state.dialogue) triggerRanged();
  } else if (e.code === 'KeyL' || e.code === 'KeyE') {
    if (!state.dialogue && (state.phase === 'playing' || state.phase === 'porch')) toggleLantern();
  } else if (e.code === 'KeyR') {
    if (state.phase === 'porch' && state.nearStation) activatePorchStation(state.nearStation);
    else if (!state.dialogue && state.nearLandmark) openLandmarkShrine();
  } else if (e.code === 'KeyF') {
    if (!state.dialogue) triggerFlare();
  } else if (e.code === 'KeyQ') {
    if (!state.dialogue) triggerWhistle();
  }
});

window.addEventListener('keyup', (e) => keys.delete(e.code));
window.addEventListener('blur', () => {
  clearInputs();
  if (state.phase === 'playing') togglePause();
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    clearInputs();
    stopSwampMusic();
  } else if (state.phase === 'playing') {
    startSwampMusic(state.actIdx, state.roomType === 'boss');
  }
});

function getCanvasPointerPos(e) {
  const rect = canvas.getBoundingClientRect();
  const rectW = Math.max(1, rect.width);
  const rectH = Math.max(1, rect.height);
  const aspect = canvas.width / Math.max(1, canvas.height);
  let drawW = rectW;
  let drawH = rectH;
  let offX = 0;
  let offY = 0;
  if (rectW / rectH > aspect) {
    drawW = rectH * aspect;
    offX = (rectW - drawW) * 0.5;
  } else {
    drawH = rectW / aspect;
    offY = (rectH - drawH) * 0.5;
  }
  return {
    x: Math.max(0, Math.min(canvas.width, ((e.clientX - rect.left - offX) / Math.max(1, drawW)) * canvas.width)),
    y: Math.max(0, Math.min(canvas.height, ((e.clientY - rect.top - offY) / Math.max(1, drawH)) * canvas.height)),
  };
}

canvas.addEventListener('pointermove', (e) => {
  if (e.pointerType === 'touch') return;
  const pos = getCanvasPointerPos(e);
  pointer.x = pos.x;
  pointer.y = pos.y;
  pointer.active = true;
});
canvas.addEventListener('pointerdown', (e) => {
  if (hasVisibleOverlay()) return;
  const pos = getCanvasPointerPos(e);
  pointer.x = pos.x;
  pointer.y = pos.y;
  pointer.active = true;
  if (state.phase === 'porch') {
    for (const st of state.roomMap.stations || []) {
      const sx = st.id === 'mccue_spot' && state.mccue ? state.mccue.x : (st.tx + 0.5) * TILE_SIZE;
      const sy = st.id === 'mccue_spot' && state.mccue ? state.mccue.y : (st.ty + 0.5) * TILE_SIZE;
      if (Math.hypot(pointer.x - sx, pointer.y - sy) < 42) {
        activatePorchStation(st);
        return;
      }
    }
    return;
  }
  if (state.phase === 'playing' && !state.dialogue && state.nearLandmark && !state.landmarkUsed && state.roomMap.landmarkPos) {
    const lx = (state.roomMap.landmarkPos.tx + 0.5) * TILE_SIZE;
    const ly = (state.roomMap.landmarkPos.ty + 0.5) * TILE_SIZE;
    if (Math.hypot(pointer.x - lx, pointer.y - ly) < 44) {
      openLandmarkShrine();
      return;
    }
  }
  if (e.button === 2) triggerRanged();
  else triggerMelee();
});
canvas.addEventListener('contextmenu', (e) => e.preventDefault());

// Touch Controls
document.querySelectorAll('.te-dpad [data-dir]').forEach((btn) => {
  const dir = btn.dataset.dir;
  btn.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    pointer.active = false;
    btn.setPointerCapture?.(e.pointerId);
    touchDirs.add(dir);
  });
  btn.addEventListener('pointerup', () => touchDirs.delete(dir));
  btn.addEventListener('pointerleave', () => touchDirs.delete(dir));
  btn.addEventListener('pointercancel', () => touchDirs.delete(dir));
});
const bindTouchAction = (id, fn) => {
  const el = $(id);
  if (!el) return;
  el.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    if (!hasVisibleOverlay()) fn();
  });
};
bindTouchAction('touch-melee', triggerMelee);
bindTouchAction('touch-ranged', triggerRanged);
bindTouchAction('touch-dodge', triggerDodge);
bindTouchAction('touch-lantern', toggleLantern);
bindTouchAction('touch-flare', triggerFlare);
bindTouchAction('touch-whistle', triggerWhistle);
bindTouchAction('touch-inspect', () => {
  if (state.phase === 'porch' && state.nearStation) activatePorchStation(state.nearStation);
  else openLandmarkShrine();
});

// Hub & Overlay Buttons
document.querySelectorAll('#hub-mode-tabs .te-tab').forEach((tab) => {
  tab.addEventListener('click', () => {
    document.querySelectorAll('#hub-mode-tabs .te-tab').forEach((t) => t.classList.remove('active'));
    tab.classList.add('active');
    hubRunMode = tab.dataset.runmode;
    renderHub();
    updateHud();
  });
});

document.querySelectorAll('#cb-tabs .te-tab').forEach((tab) => {
  tab.addEventListener('click', () => {
    document.querySelectorAll('#cb-tabs .te-tab').forEach((t) => t.classList.remove('active'));
    tab.classList.add('active');
    activeCbCategory = tab.dataset.cbcat;
    renderCasebook();
  });
});

$('btn-te-start').addEventListener('click', startRun);
$('btn-porch-launch').addEventListener('click', startRun);
$('btn-porch-menu').addEventListener('click', () => openPorchModal());
$('btn-hub-close').addEventListener('click', closeHubOverlay);
$('te-dialogue-box').addEventListener('click', (e) => {
  if (e.target?.id === 'btn-dlg-skip') return;
  advanceDialogue();
});
$('btn-dlg-skip').addEventListener('click', (e) => {
  e.stopPropagation();
  skipDialogue();
});
$('btn-shrine-leave').addEventListener('click', () => {
  $('te-shrine-overlay').hidden = true;
  state.phase = 'playing';
});
$('btn-te-pause').addEventListener('click', togglePause);
$('btn-pause-resume').addEventListener('click', togglePause);
$('btn-pause-quit').addEventListener('click', enterPorch);
$('btn-te-casebook').addEventListener('click', () => {
  clearInputs();
  renderCasebook();
  $('te-casebook-overlay').hidden = false;
});
$('btn-hub-casebook').addEventListener('click', () => {
  clearInputs();
  renderCasebook();
  $('te-casebook-overlay').hidden = false;
});
$('btn-cb-close').addEventListener('click', () => { $('te-casebook-overlay').hidden = true; });

function syncCrtButtons() {
  const on = state.crtEnabled !== false;
  renderer.crtEnabled = on;
  const topBtn = $('btn-te-crt');
  if (topBtn) {
    topBtn.textContent = on ? '📺 CRT: On' : '📺 CRT: Off';
    topBtn.classList.toggle('active', on);
    topBtn.setAttribute('aria-pressed', on ? 'true' : 'false');
  }
  const hubBtn = $('btn-toggle-crt');
  if (hubBtn) {
    hubBtn.textContent = `📺 CRT: ${on ? 'ON' : 'OFF'}`;
  }
  const pauseBtn = $('btn-pause-crt');
  if (pauseBtn) {
    pauseBtn.textContent = on ? '📺 CRT: On' : '📺 CRT: Off';
  }
}
function toggleCrt() {
  state.crtEnabled = !(state.crtEnabled !== false);
  try {
    localStorage.setItem(CRT_KEY, state.crtEnabled ? '1' : '0');
  } catch { /* ignore */ }
  syncCrtButtons();
}
function toggleMusic() {
  setMusicEnabled(!isMusicEnabled());
  $('btn-toggle-music').textContent = `🎵 Music: ${isMusicEnabled() ? 'ON' : 'OFF'}`;
  if (isMusicEnabled() && state.phase === 'playing') {
    startSwampMusic(state.actIdx, state.roomType === 'boss');
  }
}
function syncTheaterMode() {
  const on = Boolean(state.theaterMode);
  const shell = document.querySelector('.te-shell');
  if (shell) shell.classList.toggle('theater', on);
  const btn = $('btn-te-theater');
  if (btn) {
    btn.textContent = on ? '◧ Sidebar' : '⛶ Expand';
    btn.classList.toggle('active', on);
    btn.setAttribute('aria-pressed', on ? 'true' : 'false');
    btn.title = on ? 'Show sidebar' : 'Maximize game canvas';
  }
}
function toggleTheaterMode() {
  state.theaterMode = !state.theaterMode;
  try {
    localStorage.setItem(THEATER_KEY, state.theaterMode ? '1' : '0');
  } catch { /* ignore */ }
  syncTheaterMode();
}
$('btn-te-theater')?.addEventListener('click', toggleTheaterMode);
$('btn-te-crt')?.addEventListener('click', toggleCrt);
$('btn-toggle-crt').addEventListener('click', toggleCrt);
$('btn-pause-crt').addEventListener('click', toggleCrt);
$('btn-toggle-music').addEventListener('click', toggleMusic);
$('btn-pause-music').addEventListener('click', toggleMusic);
syncCrtButtons();
syncTheaterMode();

$('btn-over-endless').addEventListener('click', descendEndlessLoop);
$('btn-over-retry').addEventListener('click', startRun);
$('btn-over-hub').addEventListener('click', enterPorch);

// Read-only Telemetry Hook for Automated Testing & Verification
window.__TREMBLING__ = {
  GAME_META,
  getSnapshot() {
    const boss = state.enemies.find((e) => e.isBoss);
    return {
      ready: state.ready,
      phase: state.phase,
      mode: state.mode,
      seed: state.seedStr,
      actIdx: state.actIdx,
      actId: ACTS[state.actIdx]?.id,
      loopNum: state.loopNum,
      roomStep: state.roomStep,
      roomType: state.roomType,
      heroId: state.player.heroId,
      hp: Math.round(state.player.hp),
      maxHp: state.player.maxHp,
      oil: Math.round(state.player.oil),
      maxOil: state.player.maxOil,
      lanternBright: state.player.lanternBright,
      cluesFound: state.cluesFound,
      contractId: state.contract?.id,
      contractSolved: state.contractSolved,
      score: getCurrentScore(),
      kills: state.kills,
      relicsCount: state.relicIds.length,
      heatTotal: state.heatTotal,
      enemiesAlive: state.enemies.filter((e) => e.hp > 0).length,
      bossId: boss?.id || null,
      bossHp: boss ? Math.max(0, Math.round(boss.hp)) : null,
      bossPhase: boss ? boss.phase : null,
      arenaPropType: state.roomMap?.arenaProp?.type || null,
      combo: state.combo,
      dialogueOpen: Boolean(state.dialogue),
      flaresActive: state.flares.length,
      nearLandmark: state.nearLandmark,
      inPorch: state.phase === 'porch',
      nearStation: state.nearStation?.id || null,
      petsCount: state.petsCount,
      crtEnabled: state.crtEnabled,
      theaterMode: state.theaterMode,
      domHudWrites: state.domHudWrites,
      defianceReady: (state.hooks.deathDefiance || 0) > 0 && !state.defianceUsedThisAct,
      grit: career.grit || 0,
      casebookUnlocked: new Set([
        ...(career.unlockedCasebook || []),
        ...(state.newCasebookIds || []),
        ...(state.newNoteIds || []),
      ]).size,
      notesUnlocked: new Set([
        ...(career.unlockedNotes || []),
        ...(state.newNoteIds || []),
      ]).size,
      upgradesOwned: Object.values(career.upgrades || {}).reduce((s, r) => s + (Number(r) || 0), 0),
    };
  },
};

// Main Animation Loop
function frame(now) {
  const dt = Math.min(0.05, Math.max(0.001, (now - state.lastTick) / 1000));
  state.lastTick = now;
  update(dt);
  renderer.render(state, now / 1000);
  requestAnimationFrame(frame);
}

enterPorch();
requestAnimationFrame(frame);
