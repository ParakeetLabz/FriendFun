// Pixelated Oregon Trail — 2,000-Mile Frontier Journey, General Store, River Crossings & Hunting Mini-Game.
import { requireSession, addCoins, updateChallengeProgress, recordWorldPlayed, completeStarterStep } from '../auth.js';
import { ruinsSfx } from '../ruins/audio.js';
import { hapticPattern, getEffectiveGain } from '../core/audio.js';
import { flashEdgeVignette, burstConfetti } from '../core/vfx2d.js';
import { createMultiplayer } from '../multiplayer.js';
import { submitLeaderboardScore } from '../supabase.js';
import { initSecrets, discoverSecret } from '../core/secrets.js';

const session = requireSession();
if (!session) {
  location.replace('index.html');
  throw new Error('Session required');
}
recordWorldPlayed(session.username, 'oregon', 'Oregon Trail', 'oregon.html');
const mp = createMultiplayer({
  roomId: 'oregon-trail',
  scene: null,
  session,
});

const canvas = document.getElementById('pixel-canvas');
const ctx = canvas.getContext('2d');
const W = 240;
const H = 120;
canvas.width = W;
canvas.height = H;
ctx.imageSmoothingEnabled = false;

// Retro SFX
let ac = null;
function beep(f1, f2, dur, type = 'square', vol = 0.06) {
  if (ruinsSfx.muted) return;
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
    o.frequency.exponentialRampToValueAtTime(Math.max(40, f2), t + dur);
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(ac.destination);
    o.start(t);
    o.stop(t + dur + 0.02);
  } catch { /* ignore */ }
}

const LANDMARKS = [
  { mile: 0, name: 'Independence, MO', type: 'town' },
  { mile: 220, name: 'Kansas River Crossing', type: 'river' },
  { mile: 480, name: 'Fort Kearney', type: 'fort' },
  { mile: 780, name: 'Chimney Rock', type: 'landmark' },
  { mile: 1050, name: 'Independence Rock', type: 'landmark' },
  { mile: 1320, name: 'South Pass', type: 'pass' },
  { mile: 1640, name: 'Snake River Crossing', type: 'river' },
  { mile: 1850, name: 'The Dalles', type: 'fort' },
  { mile: 2000, name: 'Willamette Valley, OR', type: 'goal' },
];

const state = {
  mode: 'store', // 'store' | 'trail' | 'paused' | 'hunt' | 'event' | 'over'
  miles: 0,
  day: 1,
  cash: 400,
  oxen: 2,
  food: 150,
  ammo: 20,
  parts: 2,
  meds: 2,
  health: 100,
  party: 4,
  pace: 'steady', // 'steady' | 'strenuous' | 'grueling'
  rations: 'filling', // 'filling' | 'meager' | 'bare'
  nextLmIdx: 1,
  dashBitz: 0,
  scrollX: 0,
  travelTick: 0,
  log: 'Outfit your wagon in Independence, MO before heading west!',
};

// Hunting Mini-Game State
const hunt = { timer: 12, targets: [], meat: 0, shots: 0 };

// UI Elements
const elStats = document.getElementById('hud-stats');
const elSupplies = document.getElementById('hud-supplies');
const elLog = document.getElementById('trail-log');
const elModal = document.getElementById('event-modal');
const elModalTitle = document.getElementById('em-title');
const elModalDesc = document.getElementById('em-desc');
const elModalBtns = document.getElementById('em-btns');
const elStoreModal = document.getElementById('store-modal');

const btnMute = document.getElementById('btn-mute');
btnMute.textContent = ruinsSfx.muted ? '🔇' : '🔊';
btnMute.onclick = () => {
  const m = ruinsSfx.toggleMute();
  btnMute.textContent = m ? '🔇' : '🔊';
};
document.getElementById('btn-leave').onclick = () => { location.href = 'home.html'; };

function addLog(msg) {
  state.log = msg;
  elLog.textContent = `Day ${state.day}: ${msg}`;
}

function renderStore() {
  document.getElementById('st-cash').textContent = `$${state.cash}`;
  document.getElementById('st-oxen').textContent = state.oxen;
  document.getElementById('st-food').textContent = `${state.food} lbs`;
  document.getElementById('st-ammo').textContent = state.ammo;
  document.getElementById('st-parts').textContent = state.parts;
  document.getElementById('st-meds').textContent = state.meds;
}

document.querySelectorAll('[data-buy]').forEach((b) => {
  b.onclick = () => {
    const item = b.dataset.buy;
    const costs = { oxen: [40, 1], food: [10, 50], ammo: [10, 10], parts: [15, 1], meds: [20, 1] };
    const [cost, amt] = costs[item];
    if (state.cash < cost) { beep(160, 90, 0.12); return; }
    state.cash -= cost;
    state[item] += amt;
    beep(520, 780, 0.08);
    renderStore();
  };
});

document.getElementById('btn-depart').onclick = () => {
  const warnEl = document.getElementById('store-warn');
  if (state.oxen < 1) {
    if (warnEl) {
      warnEl.textContent = '⚠️ You need at least 1 Ox to pull the wagon!';
      warnEl.hidden = false;
    }
    beep(160, 90, 0.14);
    return;
  }
  if (warnEl) warnEl.hidden = true;
  elStoreModal.hidden = true;
  state.mode = 'trail';
  addLog('You rolled out of Independence toward the Oregon frontier!');
  beep(330, 660, 0.2);
};

// Pace & Rations Controls
document.getElementById('btn-pace').onclick = () => {
  const order = ['steady', 'strenuous', 'grueling'];
  state.pace = order[(order.indexOf(state.pace) + 1) % 3];
  document.getElementById('btn-pace').textContent = `Pace: ${state.pace.toUpperCase()}`;
  beep(440, 520, 0.05);
};
document.getElementById('btn-rations').onclick = () => {
  const order = ['filling', 'meager', 'bare'];
  state.rations = order[(order.indexOf(state.rations) + 1) % 3];
  document.getElementById('btn-rations').textContent = `Rations: ${state.rations.toUpperCase()}`;
  beep(440, 520, 0.05);
};
document.getElementById('btn-rest').onclick = () => {
  if (state.mode !== 'trail') return;
  state.day += 1;
  state.food = Math.max(0, state.food - state.party * 2);
  state.health = Math.min(100, state.health + 14);
  addLog('Rested for a day. Party recovered +14 HP.');
  beep(392, 523, 0.14, 'triangle');
};
document.getElementById('btn-med').onclick = () => {
  if (state.mode !== 'trail' || state.meds <= 0) return;
  state.meds -= 1;
  state.health = Math.min(100, state.health + 32);
  addLog('Used Medicine! Party healed +32 HP.');
  beep(523, 784, 0.14, 'triangle');
};
document.getElementById('btn-hunt').onclick = () => {
  if (state.mode !== 'trail') return;
  if (state.ammo <= 0) { addLog('No ammo left to hunt!'); beep(150, 90, 0.15); return; }
  startHunt();
};

function openEvent(title, desc, choices) {
  const wasOver = state.mode === 'over';
  if (!wasOver) state.mode = 'event';
  elModalTitle.textContent = title;
  elModalDesc.textContent = desc;
  elModalBtns.innerHTML = '';
  choices.forEach((ch) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'btn btn-play';
    btn.textContent = ch.label;
    btn.onclick = () => {
      elModal.hidden = true;
      if (!wasOver) state.mode = 'trail';
      ch.action();
    };
    elModalBtns.appendChild(btn);
  });
  elModal.hidden = false;
}

function triggerLandmark(lm) {
  state.nextLmIdx += 1;
  state.dashBitz += 15;
  addCoins(session.username, 15);
  updateChallengeProgress(session.username, 'coins', 15);
  beep(523, 1046, 0.25, 'triangle');
  hapticPattern('combo');
  flashEdgeVignette('combo', 0.45);

  if (lm.type === 'goal') {
    hapticPattern('win');
    flashEdgeVignette('win', 0.85);
    burstConfetti(document.body, { count: 32, spread: 160 });
    state.mode = 'over';
    const bonus = 50 + state.party * 10;
    state.dashBitz += bonus;
    addCoins(session.username, bonus);
    updateChallengeProgress(session.username, 'coins', bonus);
    completeStarterStep(session.username, 'play_game');
    const score = state.miles + state.party * 200;
    submitLeaderboardScore('oregon', score, null, session);
    mp.announceActivity?.(`${session.displayName} arrived in Willamette Valley, Oregon with ${state.party} survivors!`, '🐂');
    openEvent(
      '🎉 ARRIVED IN OREGON!',
      `You reached ${lm.name} in ${state.day} days with ${state.party} survivors! Earned +${state.dashBitz} total DashBitz!`,
      [{ label: 'Play Again', action: () => location.reload() }, { label: 'Back to Hub', action: () => { location.href = 'home.html'; } }],
    );
    return;
  }

  if (lm.type === 'river') {
    const depth = (2 + Math.random() * 4).toFixed(1);
    openEvent(`🌊 ${lm.name}`, `The river is ${depth} ft deep. How will you cross?`, [
      {
        label: 'Ford the River (Free, Risky)',
        action: () => {
          if (Number(depth) > 3.8 && Math.random() < 0.55) {
            state.food = Math.max(0, state.food - 45);
            state.health = Math.max(0, state.health - 15);
            addLog('Wagon tipped in deep water! Lost 45 lbs food & 15 HP.');
            beep(180, 70, 0.25);
            hapticPattern('crash');
            flashEdgeVignette('danger', 0.75);
          } else {
            addLog(`Safely forded ${lm.name}!`);
          }
        },
      },
      {
        label: 'Caulk & Float (Costs 1 Part)',
        action: () => {
          if (state.parts > 0) { state.parts -= 1; addLog('Caulked the wagon and floated across safely!'); }
          else { state.food = Math.max(0, state.food - 30); addLog('No spare parts—water soaked 30 lbs of food!'); }
        },
      },
      {
        label: 'Hire Ferry ($25)',
        action: () => {
          if (state.cash >= 25) { state.cash -= 25; addLog('Paid $25 for a smooth ferry crossing!'); }
          else { state.health = Math.max(0, state.health - 12); addLog('Not enough cash for ferry—rough swim (-12 HP)!'); }
        },
      },
    ]);
  } else if (lm.type === 'fort') {
    openEvent(`🏰 ${lm.name}`, 'A frontier trading post! Rest up or buy supplies.', [
      {
        label: 'Buy 50 lbs Food ($15)',
        action: () => {
          if (state.cash >= 15) { state.cash -= 15; state.food += 50; addLog('Bought 50 lbs of food.'); }
          else addLog('Not enough cash for food!');
        },
      },
      {
        label: 'Buy 10 Ammo ($12)',
        action: () => {
          if (state.cash >= 12) { state.cash -= 12; state.ammo += 10; addLog('Bought 10 ammo.'); }
          else addLog('Not enough cash for ammo!');
        },
      },
      { label: 'Continue Trail', action: () => addLog(`Left ${lm.name} refreshed.`) },
    ]);
  } else {
    addLog(`Reached landmark: ${lm.name}! (+15 DashBitz)`);
  }
}

function randomTrailEvent() {
  const r = Math.random();
  if (r < 0.25) {
    if (state.parts > 0) {
      state.parts -= 1;
      addLog('Wagon wheel broke! Used 1 Spare Part to repair it.');
    } else {
      state.day += 2;
      state.health = Math.max(0, state.health - 10);
      addLog('Wagon axle snapped! No spare parts—lost 2 days & 10 HP.');
    }
    beep(200, 100, 0.2);
  } else if (r < 0.5) {
    state.health = Math.max(0, state.health - 18);
    addLog('Trail fever struck the wagon! (-18 HP)');
    beep(170, 90, 0.22);
  } else if (r < 0.78) {
    state.food += 30;
    addLog('Found wild prairie berries & clean spring! (+30 lbs food)');
    beep(523, 784, 0.15, 'triangle');
  } else {
    openEvent('🤠 Friendly Trapper', 'A trapper offers to trade 10 Ammo for 25 lbs of Food.', [
      {
        label: 'Trade',
        action: () => {
          if (state.food >= 25) { state.food -= 25; state.ammo += 10; addLog('Traded 25 lbs food for 10 ammo.'); }
          else addLog('Not enough food to trade!');
        },
      },
      { label: 'Decline', action: () => addLog('Waved goodbye and kept moving.') },
    ]);
  }
}

// Hunting Mini-Game
function startHunt() {
  state.mode = 'hunt';
  hunt.timer = 11;
  hunt.meat = 0;
  hunt.targets = [];
  for (let i = 0; i < 6; i++) {
    const isBison = i < 2;
    hunt.targets.push({
      x: Math.random() < 0.5 ? -10 : W + 10,
      y: 66 + Math.random() * 34,
      vx: (Math.random() < 0.5 ? 1 : -1) * (isBison ? 32 : 52),
      w: isBison ? 16 : 10,
      h: isBison ? 11 : 7,
      meat: isBison ? 45 : 22,
      col: isBison ? '#78350f' : '#d97706',
    });
  }
  addLog('HUNTING! Click animals to shoot!');
}

canvas.addEventListener('pointerdown', (e) => {
  if (state.mode !== 'hunt' || state.ammo <= 0) return;
  const rect = canvas.getBoundingClientRect();
  const mx = ((e.clientX - rect.left) / rect.width) * W;
  const my = ((e.clientY - rect.top) / rect.height) * H;
  state.ammo -= 1;
  beep(680, 140, 0.09, 'sawtooth');

  for (let i = hunt.targets.length - 1; i >= 0; i--) {
    const t = hunt.targets[i];
    if (mx >= t.x - 4 && mx <= t.x + t.w + 4 && my >= t.y - 4 && my <= t.y + t.h + 4) {
      hunt.meat += t.meat;
      hunt.targets.splice(i, 1);
      beep(880, 1174, 0.1, 'triangle');
      break;
    }
  }
});

// Pixel Art Renderer
function drawPixelTrail(t) {
  // Sky
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(0, 0, W, 62);
  // Pixel Moon / Sun
  ctx.fillStyle = '#fde047';
  ctx.fillRect(190, 14, 12, 12);
  // Stars
  ctx.fillStyle = '#e2e8f0';
  [[20, 12], [55, 22], [95, 9], [140, 18], [220, 28]].forEach(([sx, sy]) => ctx.fillRect(sx, sy, 2, 2));

  // Distant Pixel Mountains
  ctx.fillStyle = '#334155';
  for (let i = -1; i < 6; i++) {
    const mx = Math.floor(((i * 54 - state.scrollX * 0.25) % (W + 60) + (W + 60)) % (W + 60) - 40);
    ctx.beginPath();
    ctx.moveTo(mx, 62);
    ctx.lineTo(mx + 26, 30);
    ctx.lineTo(mx + 52, 62);
    ctx.fill();
  }

  // Prairie Ground
  ctx.fillStyle = '#365314';
  ctx.fillRect(0, 62, W, 58);
  ctx.fillStyle = '#4d7c0f';
  ctx.fillRect(0, 62, W, 6);

  // Scrolling Grass Tufts / Pebbles
  ctx.fillStyle = '#65a30d';
  for (let i = 0; i < 12; i++) {
    const gx = Math.floor(((i * 24 - state.scrollX) % W + W) % W);
    ctx.fillRect(gx, 74 + (i % 3) * 12, 4, 2);
  }

  if (state.mode === 'hunt') {
    for (const a of hunt.targets) {
      ctx.fillStyle = a.col;
      ctx.fillRect(Math.floor(a.x), Math.floor(a.y), a.w, a.h);
      ctx.fillStyle = '#fef3c7';
      ctx.fillRect(Math.floor(a.x + (a.vx > 0 ? a.w - 3 : 1)), Math.floor(a.y + 2), 2, 2);
    }
    ctx.fillStyle = '#fde047';
    ctx.font = 'bold 10px monospace';
    ctx.fillText(`HUNT: ${Math.ceil(hunt.timer)}s  MEAT: +${hunt.meat} lbs`, 8, 14);
    return;
  }

  // Pixel Oxen
  const bounce = state.mode === 'trail' ? Math.floor(Math.sin(t * 10) * 1.5) : 0;
  ctx.fillStyle = '#78350f';
  ctx.fillRect(136, 76 + bounce, 18, 10); // Ox body
  ctx.fillRect(152, 73 + bounce, 7, 7);  // Ox head
  ctx.fillStyle = '#fef3c7';
  ctx.fillRect(156, 71 + bounce, 2, 3);  // Horn
  ctx.fillStyle = '#451a03';
  ctx.fillRect(138, 86 + bounce, 3, 5);
  ctx.fillRect(149, 86 + bounce, 3, 5);

  // Yoke
  ctx.fillStyle = '#92400e';
  ctx.fillRect(120, 81 + bounce, 18, 2);

  // Pixel Covered Wagon
  ctx.fillStyle = '#78350f';
  ctx.fillRect(84, 78 + bounce, 36, 9); // Bed
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(85, 65 + bounce, 34, 13); // Canvas cover
  ctx.fillStyle = '#cbd5e1';
  ctx.fillRect(85, 65 + bounce, 34, 3);  // Top highlight
  // Wheels
  ctx.fillStyle = '#451a03';
  ctx.fillRect(88, 84 + bounce, 9, 9);
  ctx.fillRect(108, 84 + bounce, 9, 9);
  ctx.fillStyle = '#d97706';
  ctx.fillRect(91, 87 + bounce, 3, 3);
  ctx.fillRect(111, 87 + bounce, 3, 3);

  // 2,000-Mile Frontier Progress Bar (You + Online Pioneer Wagons)
  const barX = 12, barY = 108, barW = W - 24;
  ctx.fillStyle = 'rgba(15, 23, 42, 0.72)';
  ctx.fillRect(barX, barY, barW, 6);
  for (const r of mp.remotes.values()) {
    const rMiles = Math.max(0, Math.min(2000, r.coins || r.targetPos.x || 0));
    const rx = barX + Math.round((rMiles / 2000) * (barW - 6));
    ctx.fillStyle = r.color || '#38bdf8';
    ctx.fillRect(rx, barY - 2, 5, 9);
  }
  const myX = barX + Math.round((Math.min(2000, state.miles) / 2000) * (barW - 6));
  ctx.fillStyle = '#fde047';
  ctx.fillRect(myX, barY - 3, 6, 11);
}

renderStore();
document.getElementById('loading').classList.add('hide');

window.addEventListener('dashblox:coop-boost', (e) => {
  const sender = e.detail?.sender || 'A fellow pioneer';
  state.food += 40;
  state.health = Math.min(100, state.health + 20);
  addLog(`⚡ ${sender} sent your wagon a Co-Op Supply Drop (+40 lbs Food, +20 HP)!`);
});

let last = performance.now();
function loop(now) {
  requestAnimationFrame(loop);
  const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
  last = now;
  const t = now / 1000;

  if (document.hidden) {
    drawPixelTrail(t);
    return;
  }

  if (state.mode === 'trail') {
    const paceSpd = state.pace === 'grueling' ? 1.55 : state.pace === 'strenuous' ? 1.25 : 1.0;
    const oxSpd = Math.min(2.0, 0.7 + state.oxen * 0.25);
    const spd = 28 * paceSpd * oxSpd;
    state.scrollX += spd * dt;

    state.travelTick += dt;
    if (state.travelTick >= 1.1) {
      state.travelTick = 0;
      state.day += 1;
      const milesGain = Math.round(14 * paceSpd * oxSpd);
      state.miles = Math.min(2000, state.miles + milesGain);

      const rationCost = state.rations === 'filling' ? 3 : state.rations === 'meager' ? 2 : 1;
      state.food = Math.max(0, state.food - state.party * rationCost);

      if (state.food === 0) state.health -= 9;
      if (state.pace === 'grueling') state.health -= 4;
      if (state.rations === 'bare') state.health -= 3;
      if (state.rations === 'filling' && state.food > 0) state.health = Math.min(100, state.health + 2);

      if (state.health <= 0) {
        state.party -= 1;
        if (state.party <= 0) {
          state.mode = 'over';
          submitLeaderboardScore('oregon', state.miles, null, session);
          completeStarterStep(session.username, 'play_game');
          openEvent('💀 TRAIL ENDED', `Your party perished at mile ${state.miles}. Earned +${state.dashBitz} DashBitz.`, [
            { label: 'Try Again', action: () => location.reload() },
            { label: 'Back to Hub', action: () => { location.href = 'home.html'; } },
          ]);
        } else {
          state.health = 65;
          addLog(`A party member succumbed to the trail! (${state.party} left)`);
        }
      }

      if (document.hidden) {
    drawPixelTrail(t);
    return;
  }

  if (state.mode === 'trail') {
        const nextLm = LANDMARKS[state.nextLmIdx];
        if (nextLm && state.miles >= nextLm.mile) {
          state.miles = nextLm.mile;
          triggerLandmark(nextLm);
        } else if (Math.random() < 0.16) {
          randomTrailEvent();
        }
      }
    }
  } else if (state.mode === 'hunt') {
    hunt.timer -= dt;
    for (const a of hunt.targets) {
      a.x += a.vx * dt;
      if (a.x > W + 20) a.x = -16;
      if (a.x < -20) a.x = W + 16;
    }
    if (hunt.timer <= 0 || hunt.targets.length === 0 || state.ammo <= 0) {
      state.food += hunt.meat;
      state.day += 1;
      state.mode = 'trail';
      addLog(`Hunt finished! Gained +${hunt.meat} lbs of food.`);
    }
  }

  drawPixelTrail(t);

  const nextLm = LANDMARKS[state.nextLmIdx] || LANDMARKS[LANDMARKS.length - 1];
  mp.update(dt, { x: state.miles, y: 0, z: 0 }, 0, 'idle', 0, state.day, state.miles);
  elStats.textContent = `DAY ${state.day} • MILE ${state.miles}/2000 • NEXT: ${nextLm.name} (${Math.max(0, nextLm.mile - state.miles)} mi)`;
  elSupplies.textContent = `HP ${Math.max(0, Math.round(state.health))}% • PARTY ${state.party} • FOOD ${state.food}lb • AMMO ${state.ammo} • PARTS ${state.parts} • MEDS ${state.meds} • +${state.dashBitz} DB`;
}

requestAnimationFrame(loop);

initSecrets();
let oregonBuf = '';
window.addEventListener('keydown', (e) => {
  if (e.key.length === 1 && /[a-z]/i.test(e.key)) {
    oregonBuf = (oregonBuf + e.key.toLowerCase()).slice(-12);
    if (oregonBuf.endsWith('dysentery')) {
      oregonBuf = '';
      discoverSecret('oregon_secret');
      state.health = Math.min(100, state.health + 25);
      state.food += 50;
      addLog('👻 THE GHOST WAGON OF 1848! "You did NOT die of dysentery." (+50lb food, +25% HP)');
      burstConfetti(document.body);
    }
  }
});
