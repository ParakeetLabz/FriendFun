// Classic 1984 Apple Macintosh Othello — UI, Windowing, Verbose Mode & DashBlox Integration
import {
  requireSession, addCoins, awardXp, recordWorldPlayed,
  completeStarterStep, checkAutoBadges, unlockBadge,
} from '../auth.js';
import { isMuted, toggleMute } from '../core/audio.js';
import { submitLeaderboardScore } from '../supabase.js';
import {
  EMPTY, BLACK, WHITE, BOARD_SIZE,
  coordName, createGameState, getLegalMoves, applyMove, undoMove, chooseAiMove, getHintMove,
} from './engine.js';
import {
  playMacClick, playPlaceDisc, playFlipTick, playPassBeep, playErrorBuzz, playVictoryChime,
} from './audio.js';
import {
  showMacBootOverlay, openDeskAccessory, makeMacWindowDraggable,
  setMacThemeEnabled, isPhosphorEnabled, setPhosphorEnabled, triggerSadMacGag,
} from '../core/mac-theme.js';
import { discoverSecret } from '../core/secrets.js';

const session = requireSession() || { username: 'guest', displayName: 'Guest' };
recordWorldPlayed(session.username, 'othello', 'Othello (1984 Mac)', 'othello.html');
completeStarterStep(session.username, 'play_game');

const $ = (id) => document.getElementById(id);

let state = createGameState();
let mode = '1p'; // '1p' | '2p'
let difficulty = 'novice'; // 'novice' | 'club' | 'grandmaster'
let chaosOpening = false;
let showLegal = true;
let verboseMode = false;
let aiThinking = false;
let lastFlipsSet = new Set();
let hintKey = null;
let statusNotice = '';
let statusNoticeTimer = null;

const STATS_KEY = `bv_othello_stats_${session.username || 'guest'}`;
function loadStats() {
  try {
    const raw = JSON.parse(localStorage.getItem(STATS_KEY) || 'null');
    if (raw && typeof raw === 'object') return { wins: raw.wins || 0, losses: raw.losses || 0, streak: raw.streak || 0 };
  } catch { /* ignore */ }
  return { wins: 0, losses: 0, streak: 0 };
}
function saveStats(s) {
  try { localStorage.setItem(STATS_KEY, JSON.stringify(s)); } catch { /* ignore */ }
}
let stats = loadStats();

function flashStatusNotice(msg, ms = 1800) {
  statusNotice = msg;
  if (statusNoticeTimer) clearTimeout(statusNoticeTimer);
  renderStatusOnly();
  statusNoticeTimer = setTimeout(() => {
    statusNotice = '';
    renderStatusOnly();
  }, ms);
}

function renderStatusOnly() {
  const statusEl = $('oth-status-text');
  if (!statusEl) return;
  if (statusNotice) {
    statusEl.textContent = statusNotice;
    return;
  }
  if (state.gameOver) {
    statusEl.textContent = state.winner === BLACK ? 'Black wins!' : state.winner === WHITE ? 'White wins!' : 'Draw game!';
  } else if (aiThinking) {
    statusEl.textContent = 'Macintosh is thinking…';
  } else if (state.passedPlayer) {
    const who = state.passedPlayer === BLACK ? 'Black' : 'White';
    const next = state.currentPlayer === BLACK ? 'Black' : 'White';
    statusEl.textContent = `${who} has no legal moves — Pass! ${next}'s turn.`;
  } else if (mode === '1p') {
    statusEl.textContent = state.currentPlayer === BLACK ? 'Your turn (Black).' : 'Macintosh turn (White).';
  } else {
    statusEl.textContent = state.currentPlayer === BLACK ? "Black's turn." : "White's turn.";
  }
}

function logVerbose(lines) {
  const el = $('oth-verbose-log');
  if (!el) return;
  const text = Array.isArray(lines) ? lines.join('\n') : String(lines);
  el.textContent += (el.textContent.endsWith('\n') ? '' : '\n') + text + '\n';
  el.scrollTop = el.scrollHeight;
}

function updateClock() {
  const cl = $('oth-clock');
  if (cl) cl.textContent = new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
}
updateClock();
setInterval(updateClock, 15000);

function renderBoard() {
  const grid = $('oth-grid');
  if (!grid) return;

  const legal = aiThinking ? [] : getLegalMoves(state.board, state.currentPlayer);
  const legalMap = new Map(legal.map((m) => [`${m.row},${m.col}`, m]));

  grid.innerHTML = '';
  for (let r = 0; r < BOARD_SIZE; r++) {
    for (let c = 0; c < BOARD_SIZE; c++) {
      const val = state.board[r][c];
      const key = `${r},${c}`;
      const isLegal = val === EMPTY && legalMap.has(key);
      const isLast = state.lastMove && state.lastMove.row === r && state.lastMove.col === c;

      const cell = document.createElement('button');
      cell.type = 'button';
      cell.className = 'oth-cell' + (isLegal ? ' is-legal' : '') + (isLast ? ' is-last' : '') + (hintKey === key ? ' is-hint' : '');
      cell.setAttribute('aria-label', `${coordName(r, c)} ${val === BLACK ? 'Black' : val === WHITE ? 'White' : 'Empty'}`);

      if (val !== EMPTY) {
        const disc = document.createElement('span');
        disc.className = 'oth-disc ' + (val === BLACK ? 'black' : 'white') + (lastFlipsSet.has(key) ? ' flipping' : '');
        cell.appendChild(disc);
      } else if (isLegal && showLegal) {
        const dot = document.createElement('span');
        dot.className = 'oth-legal-dot';
        cell.appendChild(dot);
      }

      cell.addEventListener('click', () => handleCellClick(r, c));
      grid.appendChild(cell);
    }
  }

  $('lbl-black').textContent = `Black: ${state.counts.black}`;
  $('lbl-white').textContent = `White: ${state.counts.white}`;
  $('lbl-mode').textContent = mode === '1p' ? `1P • ${difficulty[0].toUpperCase() + difficulty.slice(1)}` : '2P Pass & Play';
  $('oth-move-count').textContent = `Move ${state.moveCount}`;

  $('side-black').classList.toggle('is-turn', !state.gameOver && state.currentPlayer === BLACK);
  $('side-white').classList.toggle('is-turn', !state.gameOver && state.currentPlayer === WHITE);

  document.querySelectorAll('.oth-mode-btn[data-preset]').forEach((btn) => {
    const p = btn.dataset.preset;
    const active = (mode === '2p' && p === '2p') || (mode === '1p' && p === difficulty);
    btn.classList.toggle('is-active', active);
  });
  $('btn-chaos-open')?.classList.toggle('is-active', chaosOpening);
  if ($('oth-record')) {
    $('oth-record').textContent = `W-L: ${stats.wins}-${stats.losses}${stats.streak >= 2 ? ` 🔥${stats.streak}` : ''}`;
  }

  renderStatusOnly();
}

function finishGame() {
  playVictoryChime();
  const b = state.counts.black;
  const w = state.counts.white;
  let title = 'Draw Game!';
  let coins = 12;
  let xp = 20;

  if (mode === '1p') {
    if (state.winner === BLACK) {
      stats.wins += 1;
      stats.streak += 1;
      saveStats(stats);
      title = 'You Beat the PearMac!';
      coins = difficulty === 'grandmaster' ? 60 : difficulty === 'club' ? 35 : 22;
      xp = difficulty === 'grandmaster' ? 75 : 45;
      unlockBadge(session.username, 'othello_win');
      if (difficulty === 'grandmaster') unlockBadge(session.username, 'othello_grandmaster');
    } else if (state.winner === WHITE) {
      stats.losses += 1;
      stats.streak = 0;
      saveStats(stats);
      title = 'PearMac Wins!';
      coins = 8;
      xp = 15;
    }
  } else {
    title = state.winner === BLACK ? 'Black Wins!' : state.winner === WHITE ? 'White Wins!' : 'Draw Game!';
    coins = 18;
    xp = 25;
  }

  // Check corner strategist badge
  if (
    state.board[0][0] === BLACK || state.board[0][7] === BLACK ||
    state.board[7][0] === BLACK || state.board[7][7] === BLACK
  ) {
    if (state.winner === BLACK) unlockBadge(session.username, 'othello_corner');
  }

  addCoins(session.username, coins);
  awardXp(session.username, xp);
  checkAutoBadges(session.username);
  submitLeaderboardScore(session.username, 'othello', b * 10 + (state.winner === BLACK ? 250 : 0)).catch(() => {});

  $('go-title').textContent = title;
  $('go-summary').textContent = `Black ${b} — White ${w}`;
  $('go-reward').textContent = `+${coins} DashBitz • +${xp} XP`;
  $('oth-gameover-modal').hidden = false;
}

function executeMove(row, col) {
  const next = applyMove(state, row, col);
  if (!next) {
    playErrorBuzz();
    flashStatusNotice('Pick a square with a dot to trap opponent discs!');
    return false;
  }
  hintKey = null;
  statusNotice = '';
  state = next;
  lastFlipsSet = new Set(next.flipped.map(([fr, fc]) => `${fr},${fc}`));
  playPlaceDisc();
  next.flipped.forEach((_, idx) => {
    if (idx < 8) playFlipTick(idx);
  });

  if (next.passedPlayer) {
    setTimeout(() => playPassBeep(), 160);
  }

  if (verboseMode) {
    const who = next.lastMove.player === BLACK ? 'Black' : 'White';
    logVerbose(`${who} -> ${coordName(row, col)} (flipped ${next.flipped.length})`);
  }

  renderBoard();
  setTimeout(() => { lastFlipsSet.clear(); }, 260);

  if (state.gameOver) {
    setTimeout(finishGame, 340);
    return true;
  }

  if (mode === '1p' && state.currentPlayer === WHITE && !state.gameOver) {
    const delay = next.passedPlayer ? 900 : 320;
    setTimeout(scheduleAiTurn, delay);
  }
  return true;
}

function scheduleAiTurn() {
  if (state.gameOver || state.currentPlayer !== WHITE) return;
  aiThinking = true;
  renderStatusOnly();
  setTimeout(() => {
    const pick = chooseAiMove(state.board, WHITE, difficulty);
    aiThinking = false;
    if (!pick) {
      renderBoard();
      return;
    }
    if (verboseMode && pick.trace) {
      logVerbose(['--- Mac Thinking ---', ...pick.trace]);
    }
    executeMove(pick.row, pick.col);
  }, 260);
}

function handleCellClick(r, c) {
  if (aiThinking || state.gameOver) return;
  if (mode === '1p' && state.currentPlayer !== BLACK) return;
  executeMove(r, c);
}

function startNewGame(newMode = mode) {
  playMacClick();
  mode = newMode;
  aiThinking = false;
  hintKey = null;
  lastFlipsSet.clear();
  state = createGameState({ chaos: chaosOpening });
  $('oth-gameover-modal').hidden = true;
  if (verboseMode) {
    logVerbose(`=== New ${mode.toUpperCase()} Game (${difficulty}${chaosOpening ? ' • Chaos' : ''}) ===`);
  }
  renderBoard();
}

function handleUndo() {
  if (aiThinking) return;
  const steps = mode === '1p' && state.history.length >= 2 ? 2 : 1;
  const prev = undoMove(state, steps);
  if (!prev) {
    playErrorBuzz();
    return;
  }
  playMacClick();
  state = prev;
  lastFlipsSet.clear();
  if (verboseMode) logVerbose(`Undo ${steps} move(s).`);
  renderBoard();
}

function toggleVerbose(force = null) {
  verboseMode = force !== null ? !!force : !verboseMode;
  const win = $('oth-verbose-win');
  win.hidden = !verboseMode;
  playMacClick();
  if (verboseMode) {
    logVerbose(`Verbose Mode ON (${difficulty}).`);
    win?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }
}

function showHint() {
  if (aiThinking || state.gameOver) return;
  const h = getHintMove(state.board, state.currentPlayer);
  if (!h) {
    playErrorBuzz();
    return;
  }
  playMacClick();
  hintKey = `${h.row},${h.col}`;
  flashStatusNotice(`Hint: Try ${coordName(h.row, h.col)}!`, 2400);
  renderBoard();
}

window.addEventListener('keydown', (e) => {
  if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
  const tag = e.target?.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
  const k = e.key.toLowerCase();
  if (k === 'v') toggleVerbose();
  else if (k === 'u') handleUndo();
  else if (k === 'n') startNewGame(mode);
  else if (k === 'h') showHint();
});

// Menu bar wiring
const menubar = $('oth-menubar');
const closeMenus = () => menubar.querySelectorAll('.mac-menu-wrap.open').forEach((w) => w.classList.remove('open'));
menubar.querySelectorAll('.mac-menu-wrap').forEach((wrap) => {
  wrap.querySelector('.mac-menu-btn').addEventListener('click', (e) => {
    e.stopPropagation();
    const wasOpen = wrap.classList.contains('open');
    closeMenus();
    if (!wasOpen) {
      playMacClick();
      wrap.classList.add('open');
    }
  });
});
document.addEventListener('click', (e) => {
  if (!menubar.contains(e.target)) closeMenus();
});

const daHooks = {
  onClarusMoof: () => {
    discoverSecret('clarus_moof', { username: session.username, source: 'othello' });
  },
  onPuzzleSolved: () => {
    discoverSecret('andy_puzzle', { username: session.username, source: 'othello' });
  },
};

menubar.querySelectorAll('[data-da]').forEach((btn) => {
  btn.addEventListener('click', () => {
    closeMenus();
    openDeskAccessory(btn.dataset.da, daHooks);
  });
});

menubar.querySelectorAll('[data-diff]').forEach((btn) => {
  btn.addEventListener('click', () => {
    closeMenus();
    difficulty = btn.dataset.diff;
    startNewGame('1p');
  });
});

$('menu-new-1p').addEventListener('click', () => { closeMenus(); startNewGame('1p'); });
$('menu-new-2p').addEventListener('click', () => { closeMenus(); startNewGame('2p'); });
$('menu-hub').addEventListener('click', () => { closeMenus(); location.href = 'home.html'; });
$('menu-undo').addEventListener('click', () => { closeMenus(); handleUndo(); });
$('menu-legal').addEventListener('click', () => { closeMenus(); showLegal = !showLegal; playMacClick(); renderBoard(); });
$('menu-verbose').addEventListener('click', () => { closeMenus(); toggleVerbose(); });
$('menu-phosphor').addEventListener('click', () => { closeMenus(); playMacClick(); setPhosphorEnabled(!isPhosphorEnabled()); });
$('menu-sound').addEventListener('click', () => { closeMenus(); toggleMute(); });
$('menu-mac-all').addEventListener('click', () => {
  closeMenus();
  setMacThemeEnabled(true, { boot: false });
  discoverSecret('mac_1984', { username: session.username, source: 'othello' });
  logVerbose('Classic Mac Theme applied across all of DashBlox!');
});
$('menu-sadmac').addEventListener('click', () => {
  closeMenus();
  triggerSadMacGag(() => discoverSecret('sad_mac_gag', { username: session.username, source: 'othello' }));
});

$('btn-new-game').addEventListener('click', () => startNewGame(mode));
$('btn-undo').addEventListener('click', handleUndo);
$('btn-hint').addEventListener('click', showHint);
$('btn-toggle-verbose').addEventListener('click', () => toggleVerbose());
document.querySelectorAll('.oth-mode-btn[data-preset]').forEach((btn) => {
  btn.addEventListener('click', () => {
    const p = btn.dataset.preset;
    if (p === '2p') {
      startNewGame('2p');
    } else {
      difficulty = p;
      startNewGame('1p');
    }
  });
});
$('btn-chaos-open')?.addEventListener('click', () => {
  chaosOpening = !chaosOpening;
  startNewGame(mode);
  flashStatusNotice(chaosOpening ? 'Chaos Opening ON — Fresh board every game!' : 'Classic Opening restored.');
});
$('btn-close-verbose').addEventListener('click', () => toggleVerbose(false));
$('btn-hub').addEventListener('click', () => { location.href = 'home.html'; });
$('btn-close-hub').addEventListener('click', () => { location.href = 'home.html'; });
$('btn-go-again').addEventListener('click', () => startNewGame(mode));
$('btn-go-hub').addEventListener('click', () => { location.href = 'home.html'; });
$('btn-go-close').addEventListener('click', () => { $('oth-gameover-modal').hidden = true; });

if (isPhosphorEnabled()) document.body.classList.add('mac-phosphor');
makeMacWindowDraggable($('oth-main-win'), $('oth-main-titlebar'));
makeMacWindowDraggable($('oth-verbose-win'), $('oth-verbose-titlebar'));

renderBoard();
showMacBootOverlay({ subtitle: 'Othello — Macintosh 128K' });
