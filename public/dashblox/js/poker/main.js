// DashBlox Texas Hold'em Poker — 4-Player No-Limit Hold'em vs AI Pros + DashBitz Rewards.
import {
  requireSession, getCoins, setCoins, awardXp, checkAutoBadges, updateChallengeProgress,
  recordWorldPlayed, completeStarterStep,
} from '../auth.js';
import { sfx, haptic } from '../core/audio.js';
import { submitLeaderboardScore } from '../supabase.js';

const session = requireSession();
if (!session) {
  location.replace('index.html');
  throw new Error('Session required');
}
recordWorldPlayed(session.username, 'poker', "Texas Hold'em Poker", 'poker.html');

const SUITS = [
  { id: 's', sym: '♠', color: 'black' },
  { id: 'h', sym: '♥', color: 'red' },
  { id: 'c', sym: '♣', color: 'black' },
  { id: 'd', sym: '♦', color: 'red' },
];
const RANK_LABELS = { 2: '2', 3: '3', 4: '4', 5: '5', 6: '6', 7: '7', 8: '8', 9: '9', 10: '10', 11: 'J', 12: 'Q', 13: 'K', 14: 'A' };
const HAND_NAMES = [
  'High Card', 'One Pair', 'Two Pair', 'Three of a Kind',
  'Straight', 'Flush', 'Full House', 'Four of a Kind', 'Straight Flush', 'Royal Flush',
];

const SB = 5;
const BB = 10;
const $ = (id) => document.getElementById(id);
const escapeHtml = (str) => String(str ?? '').replace(/[&<>"']/g, (c) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
}[c]));

const bestKey = `bv_poker_best_${session.username}`;
const startingCoins = getCoins(session.username);
let bestStack = Math.max(startingCoins, Number(localStorage.getItem(bestKey)) || 0);

const players = [
  { id: 'hero', name: session.displayName || session.username, icon: '😎', isBot: false, chips: startingCoins, hand: [], bet: 0, totalBet: 0, folded: false, allIn: false, acted: false, lastAction: '' },
  { id: 'rex', name: 'TurboRex', icon: '🦖', isBot: true, style: 'aggro', chips: Math.max(500, startingCoins), hand: [], bet: 0, totalBet: 0, folded: false, allIn: false, acted: false, lastAction: '' },
  { id: 'luna', name: 'LunaBlox', icon: '🌙', isBot: true, style: 'tight', chips: Math.max(500, startingCoins), hand: [], bet: 0, totalBet: 0, folded: false, allIn: false, acted: false, lastAction: '' },
  { id: 'kai', name: 'PixelKai', icon: '🤖', isBot: true, style: 'balanced', chips: Math.max(500, startingCoins), hand: [], bet: 0, totalBet: 0, folded: false, allIn: false, acted: false, lastAction: '' },
];

let dealerIdx = 0;
let deck = [];
let community = [];
let pot = 0;
let currentBet = 0;
let minRaise = BB;
let stage = 'IDLE'; // IDLE | PREFLOP | FLOP | TURN | RIVER | SHOWDOWN
let turnIdx = -1;
let winnerIds = new Set();
let statusText = 'Click Deal Hand to start playing!';
let botTimer = null;

function makeShuffledDeck() {
  const d = [];
  for (const s of SUITS) {
    for (let r = 2; r <= 14; r++) {
      d.push({ rank: r, label: RANK_LABELS[r], suit: s.id, sym: s.sym, color: s.color });
    }
  }
  for (let i = d.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [d[i], d[j]] = [d[j], d[i]];
  }
  return d;
}

// Evaluate exact 5-card hand -> [category(0..9), ...tiebreakers]
function eval5(cards) {
  const ranks = cards.map((c) => c.rank).sort((a, b) => b - a);
  const suits = cards.map((c) => c.suit);
  const isFlush = suits.every((s) => s === suits[0]);

  let isStraight = false;
  let straightHigh = ranks[0];
  const uniqueRanks = [...new Set(ranks)];
  if (uniqueRanks.length === 5) {
    if (ranks[0] - ranks[4] === 4) {
      isStraight = true;
      straightHigh = ranks[0];
    } else if (ranks[0] === 14 && ranks[1] === 5 && ranks[2] === 4 && ranks[3] === 3 && ranks[4] === 2) {
      isStraight = true;
      straightHigh = 5;
    }
  }

  const counts = {};
  for (const r of ranks) counts[r] = (counts[r] || 0) + 1;
  const groups = Object.entries(counts)
    .map(([r, c]) => ({ rank: Number(r), count: c }))
    .sort((a, b) => b.count - a.count || b.rank - a.rank);

  if (isFlush && isStraight) {
    return [straightHigh === 14 ? 9 : 8, straightHigh];
  }
  if (groups[0].count === 4) {
    return [7, groups[0].rank, groups[1].rank];
  }
  if (groups[0].count === 3 && groups[1].count === 2) {
    return [6, groups[0].rank, groups[1].rank];
  }
  if (isFlush) {
    return [5, ...ranks];
  }
  if (isStraight) {
    return [4, straightHigh];
  }
  if (groups[0].count === 3) {
    return [3, groups[0].rank, ...groups.slice(1).map((g) => g.rank)];
  }
  if (groups[0].count === 2 && groups[1].count === 2) {
    return [2, groups[0].rank, groups[1].rank, groups[2].rank];
  }
  if (groups[0].count === 2) {
    return [1, groups[0].rank, ...groups.slice(1).map((g) => g.rank)];
  }
  return [0, ...ranks];
}

function compareScore(a, b) {
  const len = Math.max(a.length, b.length);
  for (let i = 0; i < len; i++) {
    const diff = (a[i] || 0) - (b[i] || 0);
    if (diff !== 0) return diff;
  }
  return 0;
}

function evalBestHand(cards) {
  if (cards.length < 5) {
    const sorted = [...cards].sort((a, b) => b.rank - a.rank);
    if (cards.length === 2 && cards[0].rank === cards[1].rank) {
      return { score: [1, cards[0].rank], name: 'Pocket Pair' };
    }
    return { score: [0, ...(sorted.map((c) => c.rank))], name: `${RANK_LABELS[sorted[0]?.rank || 14]} High` };
  }
  let best = null;
  const n = cards.length;
  for (let i = 0; i < n - 4; i++) {
    for (let j = i + 1; j < n - 3; j++) {
      for (let k = j + 1; k < n - 2; k++) {
        for (let l = k + 1; l < n - 1; l++) {
          for (let m = l + 1; m < n; m++) {
            const sc = eval5([cards[i], cards[j], cards[k], cards[l], cards[m]]);
            if (!best || compareScore(sc, best) > 0) best = sc;
          }
        }
      }
    }
  }
  return { score: best, name: HAND_NAMES[best[0]] };
}

function renderCard(card, { hidden = false, small = false, empty = false } = {}) {
  const el = document.createElement('div');
  if (empty) {
    el.className = `pk-card empty${small ? ' sm' : ''}`;
    return el;
  }
  el.className = `pk-card ${card.color}${small ? ' sm' : ''}${hidden ? ' back' : ''}`;
  if (!hidden) {
    el.innerHTML = `
      <div style="line-height:1">${card.label}<br>${card.sym}</div>
      <div class="pk-card-suit-mid">${card.sym}</div>
      <div style="line-height:1;align-self:flex-end;transform:rotate(180deg)">${card.label}<br>${card.sym}</div>
    `;
  }
  return el;
}

function syncHeroCoins() {
  setCoins(session.username, Math.max(0, Math.floor(players[0].chips)));
}

function render() {
  const hero = players[0];
  const net = hero.chips - startingCoins;
  $('hud-chips').textContent = hero.chips.toLocaleString();
  $('hud-best').textContent = bestStack.toLocaleString();
  const netEl = $('hud-coins');
  netEl.textContent = `Net: ${net >= 0 ? '+' : ''}${net.toLocaleString()} DB`;
  netEl.style.color = net >= 0 ? '#6ee7b7' : '#fca5a5';
  $('pk-pot').textContent = `POT: ${pot.toLocaleString()} DB`;
  $('pk-stage').textContent = stage;
  $('pk-status').textContent = statusText;

  // Render Bots
  const botsEl = $('pk-bots');
  botsEl.innerHTML = '';
  for (let i = 1; i < players.length; i++) {
    const p = players[i];
    const seat = document.createElement('article');
    seat.className = `pk-seat${turnIdx === i ? ' active-turn' : ''}${p.folded ? ' folded' : ''}${winnerIds.has(p.id) ? ' winner' : ''}`;
    seat.innerHTML = `
      <div class="pk-seat-head">
        <div class="pk-seat-name">
          <span>${escapeHtml(p.icon)}</span>
          <span>${escapeHtml(p.name)}</span>
          ${dealerIdx === i ? '<span class="pk-dealer" title="Dealer">D</span>' : ''}
        </div>
        <span class="pk-chips">${p.chips.toLocaleString()} DB</span>
      </div>
      <div class="pk-cards-row"></div>
      <div class="pk-seat-meta">
        <span>${escapeHtml(p.lastAction || (p.chips <= 0 ? 'Busted' : 'Ready'))}</span>
        <span>${p.bet > 0 ? `Bet: ${p.bet}` : ''}</span>
      </div>
    `;
    const row = seat.querySelector('.pk-cards-row');
    if (p.hand.length) {
      const reveal = stage === 'SHOWDOWN' && !p.folded;
      p.hand.forEach((c) => row.appendChild(renderCard(c, { hidden: !reveal, small: true })));
    } else {
      row.appendChild(renderCard(null, { empty: true, small: true }));
      row.appendChild(renderCard(null, { empty: true, small: true }));
    }
    botsEl.appendChild(seat);
  }

  // Render Community Cards
  const commEl = $('pk-community');
  commEl.innerHTML = '';
  for (let i = 0; i < 5; i++) {
    commEl.appendChild(community[i] ? renderCard(community[i]) : renderCard(null, { empty: true }));
  }

  // Render Hero
  const heroPanel = $('pk-hero');
  heroPanel.className = `pk-hero-panel${turnIdx === 0 ? ' active-turn' : ''}`;
  $('pk-hero-name').innerHTML = `${escapeHtml(hero.name)} ${dealerIdx === 0 ? '<span class="pk-dealer">D</span>' : ''}`;
  $('pk-hero-chips').textContent = `${hero.chips.toLocaleString()} DB${hero.bet > 0 ? ` • Bet: ${hero.bet} DB` : ''}`;

  const heroCardsEl = $('pk-hero-cards');
  heroCardsEl.innerHTML = '';
  if (hero.hand.length) {
    hero.hand.forEach((c) => heroCardsEl.appendChild(renderCard(c)));
    const ev = evalBestHand([...hero.hand, ...community]);
    $('pk-hero-hand').textContent = ev.name;
  } else {
    heroCardsEl.appendChild(renderCard(null, { empty: true }));
    heroCardsEl.appendChild(renderCard(null, { empty: true }));
    $('pk-hero-hand').textContent = 'Waiting for deal';
  }

  // Controls
  const btnsEl = $('pk-action-btns');
  const raiseRow = $('pk-raise-row');
  btnsEl.innerHTML = '';
  raiseRow.hidden = true;

  if (stage === 'IDLE' || stage === 'SHOWDOWN') {
    if (hero.chips < BB) {
      const hubBtn = document.createElement('button');
      hubBtn.type = 'button';
      hubBtn.className = 'btn btn-daily';
      hubBtn.textContent = '🎡 Earn DashBitz in Hub (Need 10 DB)';
      hubBtn.onclick = () => { location.href = 'home.html'; };
      btnsEl.appendChild(hubBtn);

      const eduBtn = document.createElement('button');
      eduBtn.type = 'button';
      eduBtn.className = 'btn btn-play';
      eduBtn.textContent = '🎓 Academy Quiz (+DB)';
      eduBtn.onclick = () => { location.href = 'education.html'; };
      btnsEl.appendChild(eduBtn);
    } else {
      const dealBtn = document.createElement('button');
      dealBtn.type = 'button';
      dealBtn.className = 'btn btn-play';
      dealBtn.textContent = stage === 'IDLE' ? '🃏 Deal Hand (5/10 DB)' : '🃏 Deal Next Hand';
      dealBtn.onclick = startHand;
      btnsEl.appendChild(dealBtn);
    }
  } else if (turnIdx === 0 && !hero.folded && !hero.allIn) {
    const toCall = Math.max(0, currentBet - hero.bet);
    const foldBtn = document.createElement('button');
    foldBtn.type = 'button';
    foldBtn.className = 'btn danger';
    foldBtn.textContent = 'Fold';
    foldBtn.onclick = () => applyAction(0, 'fold');
    btnsEl.appendChild(foldBtn);

    const callBtn = document.createElement('button');
    callBtn.type = 'button';
    callBtn.className = 'btn btn-play';
    if (toCall === 0) {
      callBtn.textContent = 'Check';
      callBtn.onclick = () => applyAction(0, 'check');
    } else {
      const callAmt = Math.min(toCall, hero.chips);
      callBtn.textContent = callAmt === hero.chips ? `All-In (${callAmt} DB)` : `Call ${callAmt} DB`;
      callBtn.onclick = () => applyAction(0, 'call');
    }
    btnsEl.appendChild(callBtn);

    if (hero.chips > toCall) {
      const minTo = Math.min(hero.chips + hero.bet, currentBet + minRaise);
      const maxTo = hero.chips + hero.bet;
      const slider = $('pk-raise-slider');
      slider.min = String(minTo);
      slider.max = String(maxTo);
      slider.step = '5';
      slider.value = String(minTo);
      $('btn-raise').textContent = currentBet === 0 ? `Bet ${minTo} DB` : `Raise to ${minTo} DB`;
      raiseRow.hidden = false;
    }
  } else {
    const waitSpan = document.createElement('span');
    waitSpan.style.cssText = 'color:#94a3b8;font-size:.88rem;';
    waitSpan.textContent = turnIdx > 0 ? `${players[turnIdx].name} is thinking…` : 'Resolving hand…';
    btnsEl.appendChild(waitSpan);
  }
}

function nextActiveSeat(fromIdx) {
  for (let offset = 1; offset <= players.length; offset++) {
    const idx = (fromIdx + offset) % players.length;
    if (players[idx].chips > 0 && !players[idx].folded) return idx;
  }
  return -1;
}

function postBlind(idx, amount, label) {
  const p = players[idx];
  const actual = Math.min(p.chips, amount);
  p.chips -= actual;
  p.bet += actual;
  p.totalBet += actual;
  pot += actual;
  if (p.chips === 0) p.allIn = true;
  p.lastAction = `${label} ${actual} DB`;
  if (idx === 0) syncHeroCoins();
}

function startHand() {
  if (botTimer) clearTimeout(botTimer);
  players[0].chips = getCoins(session.username);
  if (players[0].chips < BB) {
    statusText = 'You need at least 10 DashBitz to post the Big Blind!';
    render();
    return;
  }
  for (let i = 1; i < players.length; i++) {
    if (players[i].chips < BB) players[i].chips = Math.max(500, players[0].chips);
  }

  winnerIds.clear();
  deck = makeShuffledDeck();
  community = [];
  pot = 0;
  currentBet = BB;
  minRaise = BB;
  stage = 'PREFLOP';

  players.forEach((p) => {
    p.hand = [deck.pop(), deck.pop()];
    p.bet = 0;
    p.totalBet = 0;
    p.folded = false;
    p.allIn = false;
    p.acted = false;
    p.lastAction = '';
  });

  dealerIdx = (dealerIdx + 1) % players.length;
  const sbIdx = nextActiveSeat(dealerIdx);
  const bbIdx = nextActiveSeat(sbIdx);
  postBlind(sbIdx, SB, 'SB');
  postBlind(bbIdx, BB, 'BB');

  turnIdx = nextActiveSeat(bbIdx);
  statusText = `${players[sbIdx].name} posts SB ${SB}, ${players[bbIdx].name} posts BB ${BB}.`;
  sfx.jump?.();
  render();
  scheduleBotIfNeeded();
}

function activeContenders() {
  return players.filter((p) => !p.folded);
}

function bettingRoundDone() {
  const contenders = activeContenders();
  if (contenders.length <= 1) return true;
  return contenders.every((p) => p.allIn || (p.acted && p.bet === currentBet));
}

function findNextActor(fromIdx) {
  for (let offset = 1; offset <= players.length; offset++) {
    const idx = (fromIdx + offset) % players.length;
    const p = players[idx];
    if (!p.folded && !p.allIn) return idx;
  }
  return -1;
}

function advanceStage() {
  players.forEach((p) => {
    p.bet = 0;
    p.acted = false;
  });
  currentBet = 0;
  minRaise = BB;

  const contenders = activeContenders();
  if (contenders.length === 1) {
    resolveShowdown();
    return;
  }

  if (stage === 'PREFLOP') {
    stage = 'FLOP';
    community.push(deck.pop(), deck.pop(), deck.pop());
  } else if (stage === 'FLOP') {
    stage = 'TURN';
    community.push(deck.pop());
  } else if (stage === 'TURN') {
    stage = 'RIVER';
    community.push(deck.pop());
  } else {
    resolveShowdown();
    return;
  }

  sfx.click?.();
  const canBetCount = contenders.filter((p) => !p.allIn).length;
  if (canBetCount <= 1) {
    statusText = `${stage} dealt — running out remaining cards…`;
    turnIdx = -1;
    render();
    botTimer = setTimeout(advanceStage, 650);
    return;
  }

  turnIdx = findNextActor(dealerIdx);
  statusText = `${stage} dealt!`;
  render();
  scheduleBotIfNeeded();
}

function resolveShowdown() {
  stage = 'SHOWDOWN';
  turnIdx = -1;
  const contenders = activeContenders();

  if (contenders.length === 1) {
    const win = contenders[0];
    win.chips += pot;
    winnerIds.add(win.id);
    statusText = `${win.name} wins ${pot.toLocaleString()} DB (opponents folded)!`;
    awardHeroWinIfApplicable(win, pot, null);
  } else {
    const evalMap = new Map();
    for (const p of contenders) {
      evalMap.set(p.id, evalBestHand([...p.hand, ...community]));
    }
    const levels = [...new Set(players.map((p) => p.totalBet).filter((b) => b > 0))].sort((a, b) => a - b);
    let prevLevel = 0;
    const payouts = new Map();
    let topEval = null;

    for (const lvl of levels) {
      const slice = lvl - prevLevel;
      const contributors = players.filter((p) => p.totalBet >= lvl);
      const potSlice = slice * contributors.length;
      const eligible = contenders.filter((p) => p.totalBet >= lvl);
      const pool = eligible.length ? eligible : contenders;
      pool.sort((a, b) => compareScore(evalMap.get(b.id).score, evalMap.get(a.id).score));
      const bestScore = evalMap.get(pool[0].id).score;
      const sliceWinners = pool.filter((p) => compareScore(evalMap.get(p.id).score, bestScore) === 0);
      if (!topEval) topEval = evalMap.get(sliceWinners[0].id);
      const share = Math.floor(potSlice / sliceWinners.length);
      let rem = potSlice - share * sliceWinners.length;
      sliceWinners.forEach((w) => {
        const extra = rem > 0 ? 1 : 0;
        if (rem > 0) rem -= 1;
        payouts.set(w.id, (payouts.get(w.id) || 0) + share + extra);
      });
      prevLevel = lvl;
    }

    const winnerNames = [];
    for (const [id, amt] of payouts.entries()) {
      if (amt <= 0) continue;
      const p = players.find((pl) => pl.id === id);
      if (!p) continue;
      p.chips += amt;
      winnerIds.add(p.id);
      winnerNames.push(p.name);
      awardHeroWinIfApplicable(p, amt, evalMap.get(p.id));
    }
    const names = winnerNames.join(' & ') || contenders[0].name;
    statusText = `${names} ${winnerNames.length > 1 ? 'split' : 'wins'} ${pot.toLocaleString()} DB with ${topEval?.name || 'best hand'}!`;
  }

  syncHeroCoins();
  if (players[0].chips > bestStack) {
    bestStack = players[0].chips;
    try { localStorage.setItem(bestKey, String(bestStack)); } catch { /* storage blocked */ }
    submitLeaderboardScore('poker', bestStack, null, session);
  }
  render();
}

function awardHeroWinIfApplicable(player, wonPot, evalRes) {
  if (player.id !== 'hero') return;
  const catBonus = evalRes ? evalRes.score[0] * 5 : 0;
  awardXp(session.username, 20 + catBonus);
  completeStarterStep(session.username, 'play_game');
  updateChallengeProgress(session.username, 'wins', 1);
  checkAutoBadges(session.username, { firstWin: true });
  sfx.win?.();
}

function applyAction(idx, action, raiseTo = 0) {
  const p = players[idx];
  const toCall = Math.max(0, currentBet - p.bet);

  if (action === 'fold') {
    p.folded = true;
    p.acted = true;
    p.lastAction = 'Fold';
    sfx.click?.();
  } else if (action === 'check') {
    p.acted = true;
    p.lastAction = 'Check';
    sfx.click?.();
  } else if (action === 'call') {
    const paid = Math.min(toCall, p.chips);
    p.chips -= paid;
    p.bet += paid;
    p.totalBet += paid;
    pot += paid;
    p.acted = true;
    if (p.chips === 0) p.allIn = true;
    p.lastAction = p.allIn ? 'All-In' : `Call ${paid} DB`;
    if (idx === 0) syncHeroCoins();
    sfx.coin?.();
  } else if (action === 'raise') {
    const targetBet = Math.min(p.chips + p.bet, Math.max(currentBet + minRaise, raiseTo));
    const added = Math.max(0, targetBet - p.bet);
    p.chips -= added;
    p.bet += added;
    p.totalBet += added;
    pot += added;
    if (p.bet > currentBet) {
      minRaise = Math.max(BB, p.bet - currentBet);
      currentBet = p.bet;
      players.forEach((other, oIdx) => {
        if (oIdx !== idx && !other.folded && !other.allIn) other.acted = false;
      });
    }
    p.acted = true;
    if (p.chips === 0) p.allIn = true;
    p.lastAction = p.allIn ? `All-In ${p.bet} DB` : (toCall === 0 ? `Bet ${p.bet} DB` : `Raise ${p.bet} DB`);
    if (idx === 0) syncHeroCoins();
    sfx.coin?.();
    haptic?.(10);
  }

  if (activeContenders().length === 1 || bettingRoundDone()) {
    advanceStage();
    return;
  }

  turnIdx = findNextActor(idx);
  render();
  scheduleBotIfNeeded();
}

function scheduleBotIfNeeded() {
  if (turnIdx <= 0 || stage === 'IDLE' || stage === 'SHOWDOWN') return;
  const bot = players[turnIdx];
  botTimer = setTimeout(() => {
    const toCall = Math.max(0, currentBet - bot.bet);
    const ev = evalBestHand([...bot.hand, ...community]);
    const cat = ev.score[0];
    const highHole = Math.max(bot.hand[0].rank, bot.hand[1].rank);
    const pairedHole = bot.hand[0].rank === bot.hand[1].rank;

    let strength = cat * 0.22 + (highHole / 14) * 0.18 + (pairedHole ? 0.16 : 0);
    if (bot.style === 'aggro') strength += 0.1;
    if (bot.style === 'tight') strength -= 0.08;
    strength += (Math.random() - 0.5) * 0.18;

    if (toCall === 0) {
      if (strength > 0.48 && bot.chips > BB && Math.random() < 0.55) {
        const betAmt = Math.min(bot.chips, Math.max(BB, Math.round((pot * 0.5) / 5) * 5));
        applyAction(turnIdx, 'raise', bot.bet + betAmt);
      } else {
        applyAction(turnIdx, 'check');
      }
      return;
    }

    const potOdds = toCall / Math.max(1, pot + toCall);
    if (strength < potOdds * 0.85 && toCall > BB) {
      applyAction(turnIdx, 'fold');
    } else if (strength > 0.62 && bot.chips > toCall + BB && Math.random() < 0.4) {
      const raiseTarget = currentBet + Math.max(minRaise, Math.round((pot * 0.5) / 5) * 5);
      applyAction(turnIdx, 'raise', raiseTarget);
    } else {
      applyAction(turnIdx, 'call');
    }
  }, 620);
}

// Raise slider & presets
const slider = $('pk-raise-slider');
if (slider) {
  slider.addEventListener('input', () => {
    const val = Number(slider.value);
    $('btn-raise').textContent = currentBet === 0 ? `Bet ${val} DB` : `Raise to ${val} DB`;
  });
}
document.querySelectorAll('[data-preset]').forEach((btn) => {
  btn.addEventListener('click', () => {
    const minTo = Number(slider.min);
    const maxTo = Number(slider.max);
    let target = minTo;
    const preset = btn.dataset.preset;
    if (preset === 'half') target = currentBet + Math.max(minRaise, Math.round((pot * 0.5) / 5) * 5);
    else if (preset === 'pot') target = currentBet + Math.max(minRaise, Math.round(pot / 5) * 5);
    else if (preset === 'allin') target = maxTo;
    target = Math.max(minTo, Math.min(maxTo, target));
    slider.value = String(target);
    $('btn-raise').textContent = currentBet === 0 ? `Bet ${target} DB` : `Raise to ${target} DB`;
  });
});
$('btn-raise').onclick = () => applyAction(0, 'raise', Number(slider.value));

$('btn-rules').onclick = () => { $('rules-modal').hidden = false; };
$('btn-rules-close').onclick = () => { $('rules-modal').hidden = true; };
$('rules-modal').onclick = (e) => { if (e.target === $('rules-modal')) $('rules-modal').hidden = true; };
$('btn-mute').textContent = sfx.muted ? '🔇' : '🔊';
$('btn-mute').onclick = () => {
  const m = sfx.toggleMute();
  $('btn-mute').textContent = m ? '🔇' : '🔊';
};
$('btn-leave').onclick = () => { location.href = 'home.html'; };

window.addEventListener('keydown', (e) => {
  if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
  if (e.code === 'KeyM') {
    const m = sfx.toggleMute();
    $('btn-mute').textContent = m ? '🔇' : '🔊';
  } else if (e.key === 'Escape' && !$('rules-modal').hidden) {
    $('rules-modal').hidden = true;
  }
});

render();
