// UNDERTALE: Soul Arena — Turn-Based Timing Bar, ACT/SPARE, Red & Blue SOUL Bullet-Hell.
import {
  requireSession, getCoins, addCoins, awardXp,
  updateChallengeProgress, recordWorldPlayed, completeStarterStep, checkAutoBadges,
} from '../auth.js';
import { sfx, haptic } from '../core/audio.js';
import { flashEdgeVignette } from '../core/vfx2d.js';
import { getJuiceMultiplier, prefersReducedMotion } from '../settings.js';
import { submitLeaderboardScore } from '../supabase.js';

const session = requireSession() || { username: 'Guest', displayName: 'FRISK' };
recordWorldPlayed(session.username, 'undertale', 'UNDERTALE: Soul Arena', 'undertale.html');
completeStarterStep(session.username, 'play_game');

const $ = (id) => document.getElementById(id);
const canvas = $('ut-canvas');
const ctx = canvas.getContext('2d');
const bossCanvas = $('ut-boss-canvas');
const bctx = bossCanvas.getContext('2d');

const elName = $('hud-name');
const elCoins = $('hud-coins');
const elStage = $('hud-stage');
const elSoulMode = $('hud-soul-mode');
const elScore = $('hud-score');
const elSpeech = $('ut-speech');
const elBossName = $('ut-boss-name');
const elBossHp = $('ut-boss-hp');
const elDialogBox = $('ut-dialog-box');
const elDialogText = $('ut-dialog-text');
const elSubgrid = $('ut-subgrid');
const elLv = $('ut-lv');
const elHpFill = $('ut-hp-fill');
const elHpText = $('ut-hp-text');
const elOverlay = $('ut-overlay');
const elOverIcon = $('ut-over-icon');
const elOverTitle = $('ut-over-title');
const elOverSub = $('ut-over-sub');

const cmdFight = $('cmd-fight');
const cmdAct = $('cmd-act');
const cmdItem = $('cmd-item');
const cmdMercy = $('cmd-mercy');

const BOSSES = [
  {
    id: 'froggit',
    name: 'FROGGIT KNIGHT',
    maxHp: 70,
    atk: 4,
    soulMode: 'red',
    intro: '* FROGGIT KNIGHT hops into your path!',
    quote: 'Ribbit, ribbit! (Prepare yourself!)',
    acts: [
      { label: '* Check', msg: '* FROGGIT KNIGHT — ATK 4 DEF 2. Hopes to be a royal guard.', spare: 0 },
      { label: '* Compliment', msg: '* You tell Froggit its armor is shiny. It blushes deeply!', spare: 100 },
      { label: '* Threaten', msg: '* Froggit trembles slightly, but stands its ground.', spare: 35 },
    ],
  },
  {
    id: 'marrow',
    name: 'CAPTAIN MARROW',
    maxHp: 115,
    atk: 5,
    soulMode: 'blue',
    intro: '* CAPTAIN MARROW blocks the bridge with rattling bones!',
    quote: 'NYEH HEH HEH! JUMP THESE BONES!',
    acts: [
      { label: '* Check', msg: '* CAPTAIN MARROW — ATK 5 DEF 4. Loves puzzles and spaghetti.', spare: 0 },
      { label: '* Cool Pose', msg: '* You strike a heroic pose! Marrow is thoroughly impressed!', spare: 55 },
      { label: '* Flirt', msg: '* Marrow panics in a friendly way! "WAIT—A DATE?!"', spare: 65 },
    ],
  },
  {
    id: 'sans',
    name: 'GHOST SANS',
    maxHp: 155,
    atk: 6,
    soulMode: 'blue',
    intro: '* It’s a beautiful day outside. GHOST SANS steps out of the shadows.',
    quote: 'heh. ready for a bad time, kid?',
    acts: [
      { label: '* Check', msg: '* GHOST SANS — The toughest skeleton. Keep moving—except through BLUE!', spare: 0 },
      { label: '* Tell Joke', msg: '* You tell a bone-afide pun. Sans chuckles softly.', spare: 55 },
      { label: '* Offer Truce', msg: '* Sans lowers his hood. "alright, pal. truce."', spare: 55 },
    ],
  },
];

let totalCoins = getCoins(session.username);

const state = {
  bossIdx: 0,
  bossHp: 70,
  bossMaxHp: 70,
  sparePct: 0,
  sparedCount: 0,
  lv: 1,
  hp: 20,
  maxHp: 20,
  score: 0,
  phase: 'MENU', // 'MENU' | 'FIGHT_BAR' | 'DODGE' | 'OVER'
  soul: { x: 280, y: 120, vx: 0, vy: 0, r: 8, invuln: 0, mode: 'red', grounded: false },
  fightBarX: 20,
  fightBarDir: 1,
  slashTimer: 0,
  bossShake: 0,
  arenaShakeTime: 0,
  arenaShakeMag: 0,
  paused: false,
  phaseTimer: 0,
  phaseCallback: null,
  dodgeTimer: 0,
  spawnCd: 0,
  bullets: [],
  lasers: [],
  floats: [],
  items: [
    { name: '* Monster Candy', heal: 12, qty: 2 },
    { name: '* Nice Cream', heal: 15, qty: 2 },
    { name: '* Butterscotch Pie', heal: 99, qty: 1 },
  ],
};

const keys = new Set();
let pointerTarget = null;

function addArenaShake(mag, dur = 0.18) {
  if (prefersReducedMotion()) return;
  const mult = getJuiceMultiplier();
  if (mult <= 0) return;
  state.arenaShakeMag = Math.max(state.arenaShakeMag, mag * mult);
  state.arenaShakeTime = Math.max(state.arenaShakeTime, dur);
}

function schedulePhase(sec, cb) {
  state.phaseTimer = sec;
  state.phaseCallback = cb;
}

function togglePause(force) {
  if (state.phase === 'OVER') return;
  const next = typeof force === 'boolean' ? force : !state.paused;
  if (next === state.paused) return;
  state.paused = next;
  if (next) {
    keys.clear();
    pointerTarget = null;
    setCommandButtonsEnabled(false);
  } else {
    last = performance.now();
    if (state.phase === 'MENU' && !state.phaseCallback) {
      setCommandButtonsEnabled(true);
    }
  }
}

function setCommandButtonsEnabled(enabled) {
  [cmdFight, cmdAct, cmdItem, cmdMercy].forEach((b) => { b.disabled = !enabled; });
}

function showSpeech(txt, sec = 2.0) {
  elSpeech.textContent = txt;
  elSpeech.hidden = false;
  setTimeout(() => { if (elSpeech.textContent === txt) elSpeech.hidden = true; }, sec * 1000);
}

function updateHUD() {
  const b = BOSSES[state.bossIdx];
  elName.textContent = (session.displayName || session.username).toUpperCase();
  elCoins.textContent = `${totalCoins.toLocaleString()} DB`;
  elStage.textContent = `Encounter ${state.bossIdx + 1} / ${BOSSES.length}`;
  elSoulMode.textContent = state.soul.mode === 'blue' ? '💙 BLUE SOUL (JUMP)' : '❤️ RED SOUL';
  elScore.textContent = `${state.score.toLocaleString()} pts`;
  elBossName.textContent = b.name + (state.sparePct >= 100 ? ' (SPAREABLE!)' : '');
  elBossName.style.color = state.sparePct >= 100 ? '#facc15' : '#ffffff';
  elBossHp.style.width = `${Math.max(0, (state.bossHp / state.bossMaxHp) * 100)}%`;
  elLv.textContent = `LV ${state.lv}`;
  elHpFill.style.width = `${Math.max(0, (state.hp / state.maxHp) * 100)}%`;
  elHpText.textContent = `${Math.ceil(state.hp)} / ${state.maxHp}`;
}

function setDialog(text, subButtons = []) {
  elDialogBox.hidden = false;
  elDialogText.textContent = text;
  elSubgrid.innerHTML = '';
  if (subButtons.length === 0) {
    elSubgrid.hidden = true;
    return;
  }
  elSubgrid.hidden = false;
  for (const btnDef of subButtons) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `ut-sub-btn${btnDef.spareReady ? ' spare-ready' : ''}`;
    btn.textContent = btnDef.label;
    btn.addEventListener('click', btnDef.onClick);
    elSubgrid.appendChild(btn);
  }
}

function loadBoss(idx) {
  state.bossIdx = idx;
  const b = BOSSES[idx];
  state.bossHp = b.maxHp;
  state.bossMaxHp = b.maxHp;
  state.sparePct = 0;
  state.phase = 'MENU';
  state.soul.mode = 'red';
  setCommandButtonsEnabled(true);
  setDialog(b.intro);
  updateHUD();
}

function startDodgePhase() {
  const b = BOSSES[state.bossIdx];
  state.phase = 'DODGE';
  state.dodgeTimer = 6.2 + state.bossIdx * 0.6;
  state.spawnCd = 0.25;
  state.bullets = [];
  state.lasers = [];
  state.soul.mode = b.soulMode;
  state.soul.x = canvas.width / 2;
  state.soul.y = b.soulMode === 'blue' ? canvas.height - 22 : canvas.height / 2;
  state.soul.vx = 0;
  state.soul.vy = 0;
  state.soul.invuln = 0;
  elDialogBox.hidden = true;
  setCommandButtonsEnabled(false);
  showSpeech(b.quote, 2.2);
  updateHUD();
}

function endDodgePhase() {
  state.bullets = [];
  state.lasers = [];
  state.phase = 'MENU';
  state.soul.mode = 'red';
  state.score += 120;
  setCommandButtonsEnabled(true);
  const b = BOSSES[state.bossIdx];
  setDialog(state.sparePct >= 100
    ? `* ${b.name} is sparing you! Choose 💛 MERCY to spare them!`
    : `* ${b.name} awaits your next move.`);
  updateHUD();
}

function handleBossCleared(spared = false) {
  if (spared) state.sparedCount += 1;
  state.score += spared ? 600 : 450;
  state.lv = Math.min(5, state.lv + 1);
  state.maxHp += 6;
  state.hp = Math.min(state.maxHp, state.hp + 8);
  totalCoins = addCoins(session.username, 25);
  awardXp(session.username, 30);
  sfx.win();
  flashEdgeVignette('win', 0.55);

  if (state.bossIdx + 1 < BOSSES.length) {
    const nextIdx = state.bossIdx + 1;
    setCommandButtonsEnabled(false);
    setDialog(spared
      ? `* YOU WON! You spared ${BOSSES[state.bossIdx].name}! (+25 DB, LV UP!)`
      : `* YOU WON! ${BOSSES[state.bossIdx].name} was defeated! (+25 DB, LV UP!)`);
    updateHUD();
    schedulePhase(1.9, () => loadBoss(nextIdx));
  } else {
    state.phase = 'OVER';
    const pacifist = state.sparedCount === BOSSES.length;
    const bonus = pacifist ? 100 : 60;
    totalCoins = addCoins(session.username, bonus);
    awardXp(session.username, 80);
    updateChallengeProgress(session.username, 'coins', bonus);
    checkAutoBadges(session.username, { firstWin: true, coins: totalCoins });
    submitLeaderboardScore('undertale', state.score, null, session);
    elOverIcon.textContent = pacifist ? '💛' : '⚔️';
    elOverTitle.textContent = pacifist ? 'TRUE PACIFIST VICTORY!' : 'ARENA CONQUERED!';
    elOverSub.textContent = `Score: ${state.score.toLocaleString()} pts • +${bonus} DashBitz!`;
    elOverlay.hidden = false;
    updateHUD();
  }
}

function triggerDefeat() {
  state.phase = 'OVER';
  sfx.oof?.();
  haptic(35);
  submitLeaderboardScore('undertale', state.score, null, session);
  elOverIcon.textContent = '💔';
  elOverTitle.textContent = 'SOUL SHATTERED';
  elOverSub.textContent = `Stay determined! Score: ${state.score.toLocaleString()} pts`;
  elOverlay.hidden = false;
}

// Command Buttons
cmdFight.addEventListener('click', () => {
  if (state.paused || state.phase !== 'MENU') return;
  sfx.click();
  state.phase = 'FIGHT_BAR';
  state.fightBarX = 24;
  state.fightBarDir = 1;
  elDialogBox.hidden = true;
  setCommandButtonsEnabled(false);
});

cmdAct.addEventListener('click', () => {
  if (state.paused || state.phase !== 'MENU') return;
  sfx.click();
  const b = BOSSES[state.bossIdx];
  setDialog(`* Choose an ACT for ${b.name}:`, b.acts.map((a) => ({
    label: a.label,
    onClick() {
      if (state.paused) return;
      sfx.coin(2);
      state.sparePct = Math.min(100, state.sparePct + a.spare);
      state.score += 80;
      setDialog(a.msg);
      setCommandButtonsEnabled(false);
      updateHUD();
      schedulePhase(1.3, startDodgePhase);
    },
  })));
});

cmdItem.addEventListener('click', () => {
  if (state.paused || state.phase !== 'MENU') return;
  sfx.click();
  const avail = state.items.filter((it) => it.qty > 0);
  if (!avail.length) {
    setDialog('* Your ITEM bag is empty!');
    return;
  }
  setDialog('* Use an ITEM:', avail.map((it) => ({
    label: `${it.name} (x${it.qty})`,
    onClick() {
      if (state.paused) return;
      it.qty -= 1;
      state.hp = Math.min(state.maxHp, state.hp + it.heal);
      sfx.reward?.();
      setDialog(`* You ate ${it.name.replace('* ', '')}! Recovered HP!`);
      setCommandButtonsEnabled(false);
      updateHUD();
      schedulePhase(1.1, startDodgePhase);
    },
  })));
});

cmdMercy.addEventListener('click', () => {
  if (state.paused || state.phase !== 'MENU') return;
  sfx.click();
  const b = BOSSES[state.bossIdx];
  setDialog('* MERCY:', [
    {
      label: state.sparePct >= 100 ? '💛 SPARE (Ready!)' : `* Spare (${state.sparePct}%)`,
      spareReady: state.sparePct >= 100,
      onClick() {
        if (state.paused) return;
        if (state.sparePct >= 100) {
          handleBossCleared(true);
        } else {
          setDialog(`* ${b.name} isn't ready to be spared yet! Try ACTing.`);
          setCommandButtonsEnabled(false);
          schedulePhase(1.1, startDodgePhase);
        }
      },
    },
    {
      label: '* Cancel',
      onClick() { if (!state.paused) setDialog(`* ${b.name} awaits your move.`); },
    },
  ]);
});

function executeFightStrike() {
  if (state.paused || state.phase !== 'FIGHT_BAR') return;
  const distFromCenter = Math.abs(state.fightBarX - canvas.width / 2);
  const accuracy = Math.max(0.2, 1 - distFromCenter / (canvas.width / 2));
  const dmg = Math.round((16 + state.lv * 4) * accuracy * 1.4);
  const isCrit = accuracy > 0.88;

  state.bossHp = Math.max(0, state.bossHp - dmg);
  state.score += dmg * 8;
  state.slashTimer = 0.35;
  const mult = prefersReducedMotion() ? 0 : getJuiceMultiplier();
  state.bossShake = mult > 0 ? 0.3 * Math.min(1.5, mult) : 0;
  addArenaShake(isCrit ? 6 : 3.5, isCrit ? 0.22 : 0.14);
  flashEdgeVignette(isCrit ? 'combo' : 'boost', isCrit ? 0.6 : 0.35);
  sfx.hit?.(isCrit);
  haptic(isCrit ? 22 : 12);
  state.floats.push({
    x: canvas.width / 2,
    y: 70,
    text: isCrit ? `CRITICAL -${dmg}!` : `-${dmg}`,
    color: isCrit ? '#facc15' : '#ef4444',
    size: isCrit ? 22 : 18,
    life: 0.95,
  });
  updateHUD();

  if (state.bossHp <= 0) {
    handleBossCleared(false);
  } else {
    state.phase = 'WAIT';
    schedulePhase(0.65, startDodgePhase);
  }
}

function isTypingTarget(el) {
  return !!el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable === true);
}

function resetGame() {
  state.lv = 1;
  state.hp = 20;
  state.maxHp = 20;
  state.score = 0;
  state.sparedCount = 0;
  state.paused = false;
  state.phaseTimer = 0;
  state.phaseCallback = null;
  state.arenaShakeTime = 0;
  state.arenaShakeMag = 0;
  state.floats = [];
  state.items[0].qty = 2;
  state.items[1].qty = 2;
  state.items[2].qty = 1;
  elOverlay.hidden = true;
  loadBoss(0);
}

// Inputs
window.addEventListener('keydown', (e) => {
  if (isTypingTarget(e.target)) return;
  if ((e.code === 'KeyP' || e.code === 'Escape') && !e.repeat && state.phase !== 'OVER') {
    if (e.code === 'Escape' && document.querySelector('.db-switcher[open]')) return;
    e.preventDefault();
    togglePause();
    return;
  }
  if (e.code === 'KeyR' && !e.repeat && state.phase === 'OVER') {
    e.preventDefault();
    resetGame();
    return;
  }
  if (e.code === 'KeyM') {
    const m = sfx.toggleMute();
    $('btn-mute').textContent = m ? '🔇' : '🔊';
    return;
  }
  if (state.paused) return;
  keys.add(e.code);
  if ((e.code === 'Space' || e.code === 'Enter') && state.phase === 'FIGHT_BAR') {
    e.preventDefault();
    executeFightStrike();
  }
});
window.addEventListener('keyup', (e) => keys.delete(e.code));

canvas.addEventListener('pointerdown', (e) => {
  sfx.unlock();
  if (state.paused) {
    togglePause(false);
    return;
  }
  if (state.phase === 'FIGHT_BAR') {
    executeFightStrike();
    return;
  }
  if (state.phase === 'DODGE') {
    const rect = canvas.getBoundingClientRect();
    const px = ((e.clientX - rect.left) / rect.width) * canvas.width;
    const py = ((e.clientY - rect.top) / rect.height) * canvas.height;
    if (state.soul.mode === 'blue' && state.soul.grounded) {
      state.soul.vy = -310;
      state.soul.grounded = false;
    }
    pointerTarget = { x: px, y: py };
  }
});
canvas.addEventListener('pointermove', (e) => {
  if (!pointerTarget || state.phase !== 'DODGE') return;
  const rect = canvas.getBoundingClientRect();
  pointerTarget.x = ((e.clientX - rect.left) / rect.width) * canvas.width;
  pointerTarget.y = ((e.clientY - rect.top) / rect.height) * canvas.height;
});
window.addEventListener('pointerup', () => { pointerTarget = null; });

$('btn-mute').addEventListener('click', () => {
  const m = sfx.toggleMute();
  $('btn-mute').textContent = m ? '🔇' : '🔊';
});
$('btn-restart').addEventListener('click', resetGame);

function spawnAttackPattern() {
  const b = BOSSES[state.bossIdx];
  const W = canvas.width;
  const H = canvas.height;

  if (b.id === 'froggit') {
    // Hopping flies from sides or top
    const fromLeft = Math.random() < 0.5;
    state.bullets.push({
      x: fromLeft ? 10 : W - 10,
      y: 30 + Math.random() * (H - 70),
      vx: (fromLeft ? 1 : -1) * (150 + Math.random() * 80),
      vy: (Math.random() - 0.5) * 90,
      r: 7,
      kind: 'orb',
      blue: false,
    });
  } else if (b.id === 'marrow') {
    // Sweeping bones (some blue!)
    const fromLeft = Math.random() < 0.5;
    const isBlue = Math.random() < 0.28;
    const h = 44 + Math.random() * 44;
    state.bullets.push({
      x: fromLeft ? -16 : W + 16,
      y: H - h / 2 - 4,
      vx: (fromLeft ? 1 : -1) * (175 + Math.random() * 75),
      vy: 0,
      w: 14,
      h,
      kind: 'bone',
      blue: isBlue,
    });
  } else {
    // Ghost Sans: bone waves + telegraphed Laser Blasters!
    if (Math.random() < 0.35) {
      const horiz = Math.random() < 0.5;
      state.lasers.push({
        horiz,
        pos: horiz ? (32 + Math.random() * (H - 64)) : (48 + Math.random() * (W - 96)),
        warn: 0.65,
        fire: 0.32,
      });
    } else {
      const fromLeft = Math.random() < 0.5;
      const isBlue = Math.random() < 0.32;
      const h = 48 + Math.random() * 52;
      state.bullets.push({
        x: fromLeft ? -16 : W + 16,
        y: Math.random() < 0.7 ? H - h / 2 - 4 : 40 + Math.random() * 80,
        vx: (fromLeft ? 1 : -1) * (205 + Math.random() * 90),
        vy: 0,
        w: 15,
        h,
        kind: 'bone',
        blue: isBlue,
      });
    }
  }
}

function drawBossSprite(time) {
  bctx.clearRect(0, 0, bossCanvas.width, bossCanvas.height);
  const b = BOSSES[state.bossIdx];
  const sx = state.bossShake > 0 ? (Math.random() - 0.5) * 10 : 0;
  const bob = Math.sin(time * 3.5) * 4;
  bctx.save();
  bctx.translate(80 + sx, 54 + bob);

  if (b.id === 'froggit') {
    bctx.fillStyle = '#ffffff';
    bctx.beginPath();
    bctx.ellipse(0, 8, 36, 26, 0, 0, Math.PI * 2);
    bctx.fill();
    bctx.fillStyle = '#000000';
    bctx.fillRect(-18, -8, 10, 10);
    bctx.fillRect(8, -8, 10, 10);
    bctx.fillRect(-14, 14, 28, 5);
  } else if (b.id === 'marrow') {
    bctx.fillStyle = '#ffffff';
    bctx.fillRect(-20, -34, 40, 36); // skull
    bctx.fillStyle = '#ef4444';
    bctx.fillRect(-26, 4, 52, 28); // scarf/armor
    bctx.fillStyle = '#000000';
    bctx.fillRect(-13, -24, 9, 10);
    bctx.fillRect(4, -24, 9, 10);
    bctx.fillRect(-10, -8, 20, 4);
  } else {
    bctx.fillStyle = '#ffffff';
    bctx.beginPath();
    bctx.arc(0, -16, 22, 0, Math.PI * 2);
    bctx.fill();
    bctx.fillStyle = '#2563eb';
    bctx.fillRect(-24, 8, 48, 28); // blue hoodie
    bctx.fillStyle = '#000000';
    bctx.beginPath();
    bctx.arc(-8, -18, 5, 0, Math.PI * 2);
    bctx.fill();
    bctx.fillStyle = '#22d3ee'; // glowing cyan eye
    bctx.beginPath();
    bctx.arc(8, -18, 5.5, 0, Math.PI * 2);
    bctx.fill();
  }

  if (state.slashTimer > 0) {
    bctx.strokeStyle = '#ef4444';
    bctx.lineWidth = 5;
    bctx.beginPath();
    bctx.moveTo(-36, -36);
    bctx.lineTo(36, 36);
    bctx.stroke();
  }
  bctx.restore();
}

function drawHeart(x, y, color) {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(0, 6);
  ctx.bezierCurveTo(-10, -2, -10, -10, -4, -10);
  ctx.bezierCurveTo(-1, -10, 0, -7, 0, -5);
  ctx.bezierCurveTo(0, -7, 1, -10, 4, -10);
  ctx.bezierCurveTo(10, -10, 10, -2, 0, 6);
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
  if (document.hidden) {
    keys.clear();
    pointerTarget = null;
    stopLoop();
  } else {
    startLoop();
  }
});

function loop(now) {
  rafId = null;
  if (document.hidden) return;
  rafId = requestAnimationFrame(loop);
  const rawDt = Math.min(0.05, (now - last) / 1000);
  last = now;
  const dt = state.paused ? 0 : rawDt;
  const t = now * 0.001;

  if (!state.paused) {
    if (state.slashTimer > 0) state.slashTimer = Math.max(0, state.slashTimer - dt);
    if (state.bossShake > 0) state.bossShake = Math.max(0, state.bossShake - dt);
    if (state.arenaShakeTime > 0) {
      state.arenaShakeTime = Math.max(0, state.arenaShakeTime - dt);
      if (state.arenaShakeTime <= 0) state.arenaShakeMag = 0;
    }
    if (state.phaseTimer > 0 && state.phaseCallback) {
      state.phaseTimer -= dt;
      if (state.phaseTimer <= 0) {
        const cb = state.phaseCallback;
        state.phaseTimer = 0;
        state.phaseCallback = null;
        cb();
      }
    }
  }

  drawBossSprite(t);

  const W = canvas.width;
  const H = canvas.height;
  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, W, H);

  ctx.save();
  if (state.arenaShakeTime > 0 && !state.paused) {
    const sx = (Math.random() - 0.5) * 2 * state.arenaShakeMag;
    const sy = (Math.random() - 0.5) * 2 * state.arenaShakeMag;
    ctx.translate(sx, sy);
  }

  if (state.phase === 'FIGHT_BAR') {
    // Target Eye Graphic
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(W / 2, H / 2, W * 0.42, 70, 0, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = '#22c55e';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(W / 2, 20);
    ctx.lineTo(W / 2, H - 20);
    ctx.stroke();

    state.fightBarX += state.fightBarDir * 520 * dt;
    if (state.fightBarX > W - 20 || state.fightBarX < 20) state.fightBarDir *= -1;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(state.fightBarX - 5, 18, 10, H - 36);
  } else if (state.phase === 'DODGE') {
    state.dodgeTimer -= dt;
    if (state.dodgeTimer <= 0) {
      endDodgePhase();
    } else {
      // Soul Movement
      const s = state.soul;
      if (s.invuln > 0) s.invuln -= dt;

      let mx = 0;
      let my = 0;
      if (keys.has('KeyA') || keys.has('ArrowLeft')) mx -= 1;
      if (keys.has('KeyD') || keys.has('ArrowRight')) mx += 1;
      if (keys.has('KeyW') || keys.has('ArrowUp')) my -= 1;
      if (keys.has('KeyS') || keys.has('ArrowDown')) my += 1;

      if (pointerTarget && Math.hypot(pointerTarget.x - s.x, pointerTarget.y - s.y) > 6) {
        const pdx = pointerTarget.x - s.x;
        const pdy = pointerTarget.y - s.y;
        const pd = Math.hypot(pdx, pdy);
        mx = pdx / pd;
        my = pdy / pd;
      }

      const spd = 215;
      s.vx = mx * spd;
      if (s.mode === 'red') {
        s.vy = my * spd;
      } else {
        if ((keys.has('KeyW') || keys.has('ArrowUp') || keys.has('Space')) && s.grounded) {
          s.vy = -325;
          s.grounded = false;
        }
        s.vy += 760 * dt;
      }

      s.x = Math.max(14, Math.min(W - 14, s.x + s.vx * dt));
      s.y = Math.max(14, Math.min(H - 14, s.y + s.vy * dt));
      if (s.mode === 'blue' && s.y >= H - 14) {
        s.y = H - 14;
        s.vy = 0;
        s.grounded = true;
      }

      // Spawn Attacks
      state.spawnCd -= dt;
      if (state.spawnCd <= 0) {
        state.spawnCd = Math.max(0.32, 0.72 - state.bossIdx * 0.14);
        spawnAttackPattern();
      }

      const isMoving = Math.hypot(s.vx, s.vy) > 22;

      // Update & Draw Bullets
      for (let i = state.bullets.length - 1; i >= 0; i--) {
        const bl = state.bullets[i];
        bl.x += bl.vx * dt;
        bl.y += bl.vy * dt;
        if (bl.x < -50 || bl.x > W + 50 || bl.y < -50 || bl.y > H + 50) {
          state.bullets.splice(i, 1);
          continue;
        }
        ctx.fillStyle = bl.blue ? '#38bdf8' : '#ffffff';
        let hit = false;
        if (bl.kind === 'orb') {
          ctx.beginPath();
          ctx.arc(bl.x, bl.y, bl.r, 0, Math.PI * 2);
          ctx.fill();
          hit = Math.hypot(s.x - bl.x, s.y - bl.y) < s.r + bl.r - 2;
        } else {
          ctx.fillRect(bl.x - bl.w / 2, bl.y - bl.h / 2, bl.w, bl.h);
          hit = Math.abs(s.x - bl.x) < bl.w / 2 + s.r - 2 && Math.abs(s.y - bl.y) < bl.h / 2 + s.r - 2;
        }
        if (hit && (!bl.blue || isMoving) && s.invuln <= 0 && !state.paused) {
          s.invuln = 0.95;
          const dmg = BOSSES[state.bossIdx].atk;
          state.hp = Math.max(0, state.hp - dmg);
          state.floats.push({ x: s.x, y: s.y - 16, text: `-${dmg}`, color: '#fb7185', size: 17, life: 0.85 });
          addArenaShake(5.5, 0.2);
          flashEdgeVignette('danger', 0.65);
          sfx.hurt?.();
          haptic(20);
          updateHUD();
          if (state.hp <= 0) { triggerDefeat(); break; }
        }
      }

      // Update & Draw Laser Blasters
      for (let i = state.lasers.length - 1; i >= 0; i--) {
        const l = state.lasers[i];
        if (l.warn > 0) {
          l.warn -= dt;
          ctx.strokeStyle = 'rgba(244, 63, 94, 0.65)';
          ctx.lineWidth = 2;
          ctx.beginPath();
          if (l.horiz) { ctx.moveTo(0, l.pos); ctx.lineTo(W, l.pos); }
          else { ctx.moveTo(l.pos, 0); ctx.lineTo(l.pos, H); }
          ctx.stroke();
        } else if (l.fire > 0) {
          l.fire -= dt;
          ctx.fillStyle = 'rgba(56, 189, 248, 0.32)';
          if (l.horiz) ctx.fillRect(0, l.pos - 18, W, 36);
          else ctx.fillRect(l.pos - 18, 0, 36, H);
          ctx.fillStyle = '#f8fafc';
          if (l.horiz) ctx.fillRect(0, l.pos - 11, W, 22);
          else ctx.fillRect(l.pos - 11, 0, 22, H);

          const hit = l.horiz ? Math.abs(s.y - l.pos) < 14 : Math.abs(s.x - l.pos) < 14;
          if (hit && s.invuln <= 0 && !state.paused) {
            s.invuln = 0.95;
            const dmg = BOSSES[state.bossIdx].atk;
            state.hp = Math.max(0, state.hp - dmg);
            state.floats.push({ x: s.x, y: s.y - 16, text: `-${dmg}`, color: '#fb7185', size: 17, life: 0.85 });
            addArenaShake(5.5, 0.2);
            flashEdgeVignette('danger', 0.65);
            sfx.hurt?.();
            haptic(22);
            updateHUD();
            if (state.hp <= 0) { triggerDefeat(); break; }
          }
        } else {
          state.lasers.splice(i, 1);
        }
      }

      // Draw SOUL Heart
      if (s.invuln <= 0 || Math.floor(s.invuln * 16) % 2 === 0) {
        drawHeart(s.x, s.y, s.mode === 'blue' ? '#38bdf8' : '#ef4444');
      }
    }
  } else {
    // Idle Heart in Center
    drawHeart(W / 2, H / 2, '#ef4444');
  }

  // Float Damage Text
  ctx.textAlign = 'center';
  for (let i = state.floats.length - 1; i >= 0; i--) {
    const fl = state.floats[i];
    if (!state.paused) {
      fl.life -= dt;
      fl.y -= 34 * dt;
      if (fl.life <= 0) { state.floats.splice(i, 1); continue; }
    }
    ctx.font = `800 ${fl.size || 18}px JetBrains Mono, monospace`;
    ctx.globalAlpha = Math.min(1, fl.life * 1.5);
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(2, 3, 8, 0.9)';
    ctx.strokeText(fl.text, fl.x, fl.y);
    ctx.fillStyle = fl.color;
    ctx.fillText(fl.text, fl.x, fl.y);
  }
  ctx.globalAlpha = 1;
  ctx.restore();

  if (state.paused) {
    ctx.fillStyle = 'rgba(2, 3, 8, 0.74)';
    ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 3;
    ctx.strokeRect(W / 2 - 140, H / 2 - 48, 280, 96);
    ctx.fillStyle = '#000000';
    ctx.fillRect(W / 2 - 138, H / 2 - 46, 276, 92);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#facc15';
    ctx.font = '800 24px JetBrains Mono, monospace';
    ctx.fillText('⏸ PAUSED', W / 2, H / 2 - 6);
    ctx.fillStyle = '#e2e8f0';
    ctx.font = '700 12px JetBrains Mono, monospace';
    ctx.fillText('PRESS P / ESC OR CLICK TO RESUME', W / 2, H / 2 + 24);
  }
}

loadBoss(0);
startLoop();
