// DashBlox Klondike Solitaire — Draw 1 / Draw 3, Undo, Hint, Auto-Complete & DashBitz Rewards.
import {
  requireSession, addCoins, awardXp, checkAutoBadges, updateChallengeProgress,
  recordWorldPlayed, completeStarterStep,
} from '../auth.js';
import { sfx, haptic } from '../core/audio.js';
import { submitLeaderboardScore } from '../supabase.js';

const session = requireSession();
if (!session) {
  location.replace('index.html');
  throw new Error('Session required');
}
recordWorldPlayed(session.username, 'solitaire', 'Solitaire', 'solitaire.html');

const SUITS = [
  { id: 'spades', sym: '♠', color: 'black' },
  { id: 'hearts', sym: '♥', color: 'red' },
  { id: 'clubs', sym: '♣', color: 'black' },
  { id: 'diamonds', sym: '♦', color: 'red' },
];
const RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];

const $ = (id) => document.getElementById(id);
const topRowEl = $('sol-top-row');
const tableauEl = $('sol-tableau');

let state = null;
let undoStack = [];
let selected = null; // { zone: 'waste'|'foundation'|'tableau', index: number, cardIndex: number }
let hintPair = null;
let drawCount = 1;
let timerId = null;
let autoCompleting = false;

function cloneState(s) {
  return JSON.parse(JSON.stringify(s));
}

function makeDeck() {
  const deck = [];
  for (const suit of SUITS) {
    for (let v = 1; v <= 13; v++) {
      deck.push({
        id: `${suit.id}-${v}`,
        suit: suit.id,
        sym: suit.sym,
        color: suit.color,
        rank: v,
        label: RANKS[v - 1],
        faceUp: false,
      });
    }
  }
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck;
}

function startNewDeal() {
  if (timerId) clearInterval(timerId);
  autoCompleting = false;
  undoStack = [];
  selected = null;
  hintPair = null;
  $('win-overlay').hidden = true;

  const deck = makeDeck();
  const tableau = Array.from({ length: 7 }, () => []);
  for (let c = 0; c < 7; c++) {
    for (let r = 0; r <= c; r++) {
      const card = deck.pop();
      card.faceUp = r === c;
      tableau[c].push(card);
    }
  }
  const stock = deck.map((c) => ({ ...c, faceUp: false }));
  state = {
    stock,
    waste: [],
    foundations: [[], [], [], []],
    tableau,
    moves: 0,
    score: 0,
    seconds: 0,
    coinsEarned: 0,
    won: false,
  };
  timerId = setInterval(() => {
    if (!state || state.won || document.hidden) return;
    state.seconds += 1;
    updateHud();
  }, 1000);
  render();
}

function pushUndo() {
  undoStack.push(cloneState(state));
  if (undoStack.length > 60) undoStack.shift();
}

function undoMove() {
  if (!undoStack.length || autoCompleting) return;
  state = undoStack.pop();
  selected = null;
  hintPair = null;
  sfx.click?.();
  render();
}

function canPlaceOnFoundation(card, fIdx) {
  const pile = state.foundations[fIdx];
  if (!pile.length) return card.rank === 1;
  const top = pile[pile.length - 1];
  return top.suit === card.suit && card.rank === top.rank + 1;
}

function canPlaceOnTableau(card, tIdx) {
  const pile = state.tableau[tIdx];
  if (!pile.length) return card.rank === 13;
  const top = pile[pile.length - 1];
  return top.faceUp && top.color !== card.color && card.rank === top.rank - 1;
}

function drawFromStock() {
  if (state.won || autoCompleting) return;
  pushUndo();
  selected = null;
  hintPair = null;
  if (state.stock.length > 0) {
    const n = Math.min(drawCount, state.stock.length);
    for (let i = 0; i < n; i++) {
      const card = state.stock.pop();
      card.faceUp = true;
      state.waste.push(card);
    }
    state.moves += 1;
    sfx.jump?.();
  } else if (state.waste.length > 0) {
    while (state.waste.length > 0) {
      const card = state.waste.pop();
      card.faceUp = false;
      state.stock.push(card);
    }
    state.score = Math.max(0, state.score - 20);
    state.moves += 1;
    sfx.click?.();
  }
  render();
}

function flipTopTableau(colIdx) {
  const col = state.tableau[colIdx];
  if (col.length && !col[col.length - 1].faceUp) {
    col[col.length - 1].faceUp = true;
    state.score += 5;
  }
}

function moveCards(from, to) {
  if (state.won) return false;
  let moving = [];
  if (from.zone === 'waste') {
    if (!state.waste.length) return false;
    moving = [state.waste[state.waste.length - 1]];
  } else if (from.zone === 'foundation') {
    const pile = state.foundations[from.index];
    if (!pile.length) return false;
    moving = [pile[pile.length - 1]];
  } else if (from.zone === 'tableau') {
    const col = state.tableau[from.index];
    if (from.cardIndex < 0 || from.cardIndex >= col.length || !col[from.cardIndex].faceUp) return false;
    moving = col.slice(from.cardIndex);
  }
  if (!moving.length) return false;

  const lead = moving[0];
  if (to.zone === 'foundation') {
    if (moving.length !== 1 || !canPlaceOnFoundation(lead, to.index)) return false;
  } else if (to.zone === 'tableau') {
    if (from.zone === 'tableau' && from.index === to.index) return false;
    if (!canPlaceOnTableau(lead, to.index)) return false;
  } else {
    return false;
  }

  pushUndo();

  if (from.zone === 'waste') state.waste.pop();
  else if (from.zone === 'foundation') state.foundations[from.index].pop();
  else if (from.zone === 'tableau') {
    state.tableau[from.index].splice(from.cardIndex);
    flipTopTableau(from.index);
  }

  if (to.zone === 'foundation') {
    state.foundations[to.index].push(lead);
    if (from.zone !== 'foundation') {
      state.score += 15;
      addCoins(session.username, 5);
      state.coinsEarned += 5;
    }
    sfx.coin?.();
  } else {
    state.tableau[to.index].push(...moving);
    if (from.zone === 'waste') state.score += 5;
    else if (from.zone === 'foundation') state.score = Math.max(0, state.score - 15);
    sfx.click?.();
  }

  state.moves += 1;
  selected = null;
  hintPair = null;
  haptic?.(8);
  checkWin();
  render();
  return true;
}

function tryAutoFoundation(from) {
  let card = null;
  if (from.zone === 'waste') card = state.waste[state.waste.length - 1];
  else if (from.zone === 'tableau') {
    const col = state.tableau[from.index];
    if (from.cardIndex !== col.length - 1) return false;
    card = col[col.length - 1];
  }
  if (!card) return false;
  for (let f = 0; f < 4; f++) {
    if (canPlaceOnFoundation(card, f)) {
      return moveCards(from, { zone: 'foundation', index: f });
    }
  }
  return false;
}

function canAutoComplete() {
  if (state.won || state.stock.length > 0 || state.waste.length > 0) return false;
  return state.tableau.every((col) => col.every((c) => c.faceUp));
}

function runAutoComplete() {
  if (autoCompleting || !canAutoComplete()) return;
  autoCompleting = true;
  const step = () => {
    if (!state || state.won) {
      autoCompleting = false;
      return;
    }
    let moved = false;
    for (let c = 0; c < 7 && !moved; c++) {
      const col = state.tableau[c];
      if (!col.length) continue;
      if (tryAutoFoundation({ zone: 'tableau', index: c, cardIndex: col.length - 1 })) {
        moved = true;
      }
    }
    if (moved && !state.won) setTimeout(step, 85);
    else autoCompleting = false;
  };
  step();
}

function findHint() {
  // 1. Waste -> Foundation
  if (state.waste.length) {
    const w = state.waste[state.waste.length - 1];
    for (let f = 0; f < 4; f++) {
      if (canPlaceOnFoundation(w, f)) {
        return { from: { zone: 'waste', index: 0, cardIndex: state.waste.length - 1 }, to: { zone: 'foundation', index: f } };
      }
    }
  }
  // 2. Tableau top -> Foundation
  for (let c = 0; c < 7; c++) {
    const col = state.tableau[c];
    if (!col.length) continue;
    const top = col[col.length - 1];
    for (let f = 0; f < 4; f++) {
      if (canPlaceOnFoundation(top, f)) {
        return { from: { zone: 'tableau', index: c, cardIndex: col.length - 1 }, to: { zone: 'foundation', index: f } };
      }
    }
  }
  // 3. Tableau stack -> Tableau (only if exposes a face-down card or clears a column for a King)
  for (let c = 0; c < 7; c++) {
    const col = state.tableau[c];
    const firstFaceUp = col.findIndex((x) => x.faceUp);
    if (firstFaceUp === -1) continue;
    const lead = col[firstFaceUp];
    for (let t = 0; t < 7; t++) {
      if (t === c) continue;
      if (firstFaceUp === 0 && lead.rank === 13 && !state.tableau[t].length) continue;
      if (canPlaceOnTableau(lead, t)) {
        return { from: { zone: 'tableau', index: c, cardIndex: firstFaceUp }, to: { zone: 'tableau', index: t } };
      }
    }
  }
  // 4. Waste -> Tableau
  if (state.waste.length) {
    const w = state.waste[state.waste.length - 1];
    for (let t = 0; t < 7; t++) {
      if (canPlaceOnTableau(w, t)) {
        return { from: { zone: 'waste', index: 0, cardIndex: state.waste.length - 1 }, to: { zone: 'tableau', index: t } };
      }
    }
  }
  return null;
}

function checkWin() {
  const total = state.foundations.reduce((s, f) => s + f.length, 0);
  if (total < 52 || state.won) return;
  state.won = true;
  if (timerId) clearInterval(timerId);
  const timeBonus = Math.max(0, 400 - state.seconds);
  state.score += 500 + timeBonus;
  const winCoins = 100;
  state.coinsEarned += winCoins;
  addCoins(session.username, winCoins);
  awardXp(session.username, 50);
  completeStarterStep(session.username, 'play_game');
  updateChallengeProgress(session.username, 'wins', 1);
  checkAutoBadges(session.username, { firstWin: true });
  submitLeaderboardScore('solitaire', state.score, state.seconds, session);
  sfx.win?.();

  $('win-summary').innerHTML = `Score: <strong>${state.score}</strong> • Time: <strong>${formatTime(state.seconds)}</strong> • Moves: <strong>${state.moves}</strong><br><span style="color:#fde047;font-weight:700;">+${state.coinsEarned} DashBitz &amp; +50 XP earned!</span>`;
  $('win-overlay').hidden = false;
}

function formatTime(sec) {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

function updateHud() {
  $('hud-score').textContent = String(state.score);
  $('hud-moves').textContent = String(state.moves);
  $('hud-coins').textContent = `+${state.coinsEarned} DB`;
  $('hud-time').textContent = formatTime(state.seconds);
  $('btn-undo').disabled = undoStack.length === 0 || autoCompleting;
  $('btn-autocomplete').hidden = !canAutoComplete();
}

function createCardEl(card, opts = {}) {
  const el = document.createElement('div');
  el.className = `sol-card ${card.color}${card.faceUp ? '' : ' face-down'}${opts.selected ? ' selected' : ''}${opts.hintSrc ? ' hint-src' : ''}`;
  if (card.faceUp) {
    el.innerHTML = `
      <div class="sol-card-corner"><span>${card.label}</span><span>${card.sym}</span></div>
      <div class="sol-card-center">${card.sym}</div>
      <div class="sol-card-corner bottom"><span>${card.label}</span><span>${card.sym}</span></div>
    `;
  }
  return el;
}

function isSelected(zone, index, cardIndex) {
  return selected && selected.zone === zone && selected.index === index && selected.cardIndex <= cardIndex;
}

function isHintSrc(zone, index, cardIndex) {
  return hintPair && hintPair.from.zone === zone && hintPair.from.index === index && hintPair.from.cardIndex <= cardIndex;
}

function handleCardClick(zone, index, cardIndex) {
  if (state.won || autoCompleting) return;
  hintPair = null;
  if (!selected) {
    selected = { zone, index, cardIndex };
    render();
    return;
  }
  if (selected.zone === zone && selected.index === index && selected.cardIndex === cardIndex) {
    // Second click on same card -> try auto-foundation
    if (!tryAutoFoundation(selected)) {
      selected = null;
      render();
    }
    return;
  }
  if (zone === 'tableau' || zone === 'foundation') {
    if (moveCards(selected, { zone, index })) return;
  }
  selected = { zone, index, cardIndex };
  render();
}

function render() {
  updateHud();
  topRowEl.innerHTML = '';
  tableauEl.innerHTML = '';

  // 1. Stock pile
  const stockPile = document.createElement('div');
  stockPile.className = 'sol-pile';
  stockPile.title = state.stock.length ? 'Draw from Stock' : 'Recycle Waste';
  stockPile.textContent = state.stock.length ? '' : '↺';
  if (state.stock.length) {
    const backCard = createCardEl(state.stock[state.stock.length - 1]);
    backCard.style.top = '0';
    backCard.style.cursor = 'pointer';
    stockPile.appendChild(backCard);
  }
  stockPile.onclick = drawFromStock;
  topRowEl.appendChild(stockPile);

  // 2. Waste pile
  const wastePile = document.createElement('div');
  wastePile.className = 'sol-pile';
  const showCount = drawCount === 3 ? Math.min(3, state.waste.length) : Math.min(1, state.waste.length);
  for (let i = state.waste.length - showCount; i < state.waste.length; i++) {
    const card = state.waste[i];
    const isTop = i === state.waste.length - 1;
    const cIdx = i;
    const offset = (i - (state.waste.length - showCount)) * 14;
    const cEl = createCardEl(card, {
      selected: isTop && isSelected('waste', 0, cIdx),
      hintSrc: isTop && isHintSrc('waste', 0, cIdx),
    });
    cEl.style.top = '0';
    cEl.style.left = `${offset}px`;
    cEl.style.zIndex = String(i + 1);
    if (isTop) {
      cEl.onclick = (e) => {
        e.stopPropagation();
        handleCardClick('waste', 0, cIdx);
      };
      cEl.ondblclick = (e) => {
        e.stopPropagation();
        tryAutoFoundation({ zone: 'waste', index: 0, cardIndex: cIdx });
      };
    }
    wastePile.appendChild(cEl);
  }
  topRowEl.appendChild(wastePile);

  // 3. Spacer
  const spacer = document.createElement('div');
  topRowEl.appendChild(spacer);

  // 4. Four Foundations
  const suitIcons = ['♠', '♥', '♣', '♦'];
  for (let f = 0; f < 4; f++) {
    const pile = state.foundations[f];
    const fEl = document.createElement('div');
    const isHintTgt = hintPair && hintPair.to.zone === 'foundation' && hintPair.to.index === f;
    fEl.className = `sol-pile${isHintTgt ? ' hint-target' : ''}`;
    fEl.textContent = suitIcons[f];
    fEl.onclick = () => {
      if (selected) moveCards(selected, { zone: 'foundation', index: f });
    };
    if (pile.length) {
      const topIdx = pile.length - 1;
      const cEl = createCardEl(pile[topIdx], {
        selected: isSelected('foundation', f, topIdx),
      });
      cEl.style.top = '0';
      cEl.onclick = (e) => {
        e.stopPropagation();
        if (selected && !(selected.zone === 'foundation' && selected.index === f)) {
          if (moveCards(selected, { zone: 'foundation', index: f })) return;
        }
        handleCardClick('foundation', f, topIdx);
      };
      fEl.appendChild(cEl);
    }
    topRowEl.appendChild(fEl);
  }

  // 5. Seven Tableau columns
  for (let c = 0; c < 7; c++) {
    const col = state.tableau[c];
    const colEl = document.createElement('div');
    const isHintTgt = hintPair && hintPair.to.zone === 'tableau' && hintPair.to.index === c;
    colEl.className = `sol-pile col-pile${isHintTgt ? ' hint-target' : ''}`;
    const faceDownStep = 14;
    const faceUpStep = 26;
    let topOffset = 0;
    col.forEach((card, idx) => {
      const cEl = createCardEl(card, {
        selected: isSelected('tableau', c, idx),
        hintSrc: isHintSrc('tableau', c, idx),
      });
      cEl.style.top = `${topOffset}px`;
      cEl.style.zIndex = String(idx + 1);
      if (card.faceUp) {
        cEl.onclick = (e) => {
          e.stopPropagation();
          handleCardClick('tableau', c, idx);
        };
        cEl.ondblclick = (e) => {
          e.stopPropagation();
          tryAutoFoundation({ zone: 'tableau', index: c, cardIndex: idx });
        };
      }
      colEl.appendChild(cEl);
      topOffset += card.faceUp ? faceUpStep : faceDownStep;
    });
    colEl.style.minHeight = `${Math.max(150, topOffset + 95)}px`;
    colEl.onclick = () => {
      if (selected) moveCards(selected, { zone: 'tableau', index: c });
    };
    tableauEl.appendChild(colEl);
  }
}

$('btn-new-deal').onclick = startNewDeal;
$('btn-win-new').onclick = startNewDeal;
$('btn-undo').onclick = undoMove;
$('btn-autocomplete').onclick = runAutoComplete;
$('btn-draw-mode').onclick = () => {
  drawCount = drawCount === 1 ? 3 : 1;
  $('btn-draw-mode').textContent = `Draw: ${drawCount} ${drawCount === 1 ? 'Card' : 'Cards'}`;
  startNewDeal();
};
$('btn-hint').onclick = () => {
  hintPair = findHint();
  if (!hintPair) {
    $('sol-status').textContent = state.stock.length || state.waste.length
      ? 'No board moves — click Stock to draw!'
      : 'No moves left — try Undo or New Deal!';
  } else {
    $('sol-status').textContent = 'Highlighted a valid move!';
  }
  render();
};
$('btn-mute').textContent = sfx.muted ? '🔇' : '🔊';
$('btn-mute').onclick = () => {
  const m = sfx.toggleMute();
  $('btn-mute').textContent = m ? '🔇' : '🔊';
};
$('btn-leave').onclick = () => { location.href = 'home.html'; };
$('btn-win-home').onclick = () => { location.href = 'home.html'; };

window.addEventListener('keydown', (e) => {
  if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
  if (e.code === 'KeyM') {
    const m = sfx.toggleMute();
    $('btn-mute').textContent = m ? '🔇' : '🔊';
  } else if (e.code === 'KeyH') {
    $('btn-hint').click();
  } else if (e.code === 'KeyZ' && (!e.shiftKey || e.ctrlKey || e.metaKey)) {
    e.preventDefault();
    undoMove();
  }
});

startNewDeal();
