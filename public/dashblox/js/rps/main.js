// Rock Paper Scissors Online — Live 1v1 Multiplayer + Adaptive Bot Mode.
import {
  requireSession, getCoins, addCoins, awardXp,
  updateChallengeProgress, recordWorldPlayed, completeStarterStep, checkAutoBadges,
} from '../auth.js';
import { sfx, haptic } from '../core/audio.js';
import { burstConfetti } from '../core/vfx.js';
import { createMultiplayer } from '../core/multiplayer.js';
import { submitLeaderboardScore } from '../supabase.js';

const session = requireSession() || { username: 'Guest', displayName: 'Guest' };
recordWorldPlayed(session.username, 'rps', 'Rock Paper Scissors Online', 'rps.html');
completeStarterStep(session.username, 'play_game');

const $ = (id) => document.getElementById(id);

const MOVES = {
  rock: { emoji: '✊', label: 'Rock', beats: 'scissors' },
  paper: { emoji: '✋', label: 'Paper', beats: 'rock' },
  scissors: { emoji: '✌️', label: 'Scissors', beats: 'paper' },
};
const MOVE_KEYS = ['rock', 'paper', 'scissors'];

const state = {
  mode: 'bot', // 'bot' | 'online'
  round: 1,
  p1Score: 0,
  p2Score: 0,
  streak: 0,
  myMove: null,
  oppMove: null,
  resolving: false,
  matchOver: false,
  history: [],
  oppName: 'RPS-Bot',
};

let totalCoins = getCoins(session.username);

const elName = $('hud-name');
const elCoins = $('hud-coins');
const elStreak = $('hud-streak');
const elOnline = $('hud-online');
const elRound = $('hud-round');
const elP1Label = $('p1-label');
const elP2Label = $('p2-label');
const elP1Score = $('p1-score');
const elP2Score = $('p2-score');
const elP1Hand = $('p1-hand');
const elP2Hand = $('p2-hand');
const elP1State = $('p1-state');
const elP2State = $('p2-state');
const elStatus = $('rps-status');
const btnRematch = $('btn-rematch');
const btnMode = $('btn-mode');
const choiceBtns = [...document.querySelectorAll('.rps-choice-btn')];

const roomParam = new URLSearchParams(location.search).get('room');
const mp = createMultiplayer({
  roomId: roomParam ? `rps-${roomParam}` : 'rps-arena',
  scene: null,
  session,
  onPlayersChange() {
    const remotes = mp?.remotes ? [...mp.remotes.values()] : [];
    if (remotes.length > 0) {
      state.mode = 'online';
      state.oppName = remotes[0].displayName || remotes[0].username || 'Opponent';
    } else if (state.mode === 'online' && !state.matchOver) {
      state.mode = 'bot';
      state.oppName = 'RPS-Bot';
    }
    updateUI();
  },
  onEvent(payload) {
    if (!payload) return;
    if (payload.type === 'rps_move' && payload.data) {
      state.oppMove = payload.data.move;
      if (state.mode !== 'online') {
        state.mode = 'online';
        state.oppName = payload.data.name || 'Opponent';
      }
      elP2State.textContent = '🔒 Locked In!';
      if (state.myMove && state.oppMove && !state.resolving) {
        revealRound();
      } else {
        updateUI();
      }
    } else if (payload.type === 'rps_rematch') {
      resetMatch(false);
    }
  },
});

function pickBotMove() {
  // Adaptive AI: slightly counters player's most frequent recent move
  if (state.history.length >= 2 && Math.random() < 0.45) {
    const last = state.history[state.history.length - 1];
    const counter = MOVE_KEYS.find((k) => MOVES[k].beats === last);
    if (counter) return counter;
  }
  return MOVE_KEYS[Math.floor(Math.random() * MOVE_KEYS.length)];
}

function updateUI() {
  elName.textContent = session.displayName || session.username;
  elCoins.textContent = `${totalCoins.toLocaleString()} DB`;
  elStreak.textContent = String(state.streak);
  const remoteCount = mp?.remotes ? mp.remotes.size : 0;
  elOnline.textContent = state.mode === 'online'
    ? `🟢 Live 1v1 (${remoteCount + 1})`
    : '🤖 Bot Mode';
  btnMode.textContent = state.mode === 'online' ? '🌐 Online 1v1' : '🤖 Vs Bot';

  elP1Label.textContent = session.displayName || session.username;
  elP2Label.textContent = state.mode === 'online' ? state.oppName : 'RPS-Bot';
  elP1Score.textContent = String(state.p1Score);
  elP2Score.textContent = String(state.p2Score);
  elRound.textContent = `Round ${state.round}`;

  choiceBtns.forEach((btn) => {
    btn.classList.toggle('selected', state.myMove === btn.dataset.move);
    btn.disabled = !!state.myMove || state.resolving || state.matchOver;
  });
  btnRematch.hidden = !state.matchOver;
}

function chooseMove(move) {
  if (!MOVES[move] || state.myMove || state.resolving || state.matchOver) return;
  sfx.click();
  haptic(10);
  state.myMove = move;
  state.history.push(move);
  elP1Hand.textContent = '✊';
  elP1State.textContent = '🔒 Locked In!';

  if (state.mode === 'online' && mp?.remotes?.size > 0) {
    mp.sendEvent('rps_move', { move, name: session.displayName || session.username });
    if (state.oppMove) {
      revealRound();
    } else {
      elStatus.textContent = `Waiting for ${state.oppName}…`;
    }
  } else {
    state.oppMove = pickBotMove();
    elP2State.textContent = '🔒 Locked In!';
    revealRound();
  }
  updateUI();
}

function revealRound() {
  state.resolving = true;
  elP1Hand.className = 'rps-hand-circle shake';
  elP2Hand.className = 'rps-hand-circle shake';
  elP1Hand.textContent = '✊';
  elP2Hand.textContent = '✊';
  elStatus.textContent = 'Rock… Paper… Scissors… SHOOT!';

  setTimeout(() => {
    const m1 = state.myMove;
    const m2 = state.oppMove;
    elP1Hand.classList.remove('shake');
    elP2Hand.classList.remove('shake');
    elP1Hand.textContent = MOVES[m1].emoji;
    elP2Hand.textContent = MOVES[m2].emoji;
    elP1State.textContent = MOVES[m1].label;
    elP2State.textContent = MOVES[m2].label;

    if (m1 === m2) {
      elStatus.textContent = `🤝 Draw! Both picked ${MOVES[m1].label}!`;
      sfx.click();
    } else if (MOVES[m1].beats === m2) {
      state.p1Score += 1;
      elP1Hand.classList.add('win');
      elP2Hand.classList.add('lose');
      totalCoins = addCoins(session.username, 5);
      awardXp(session.username, 10);
      sfx.coin(2);
      haptic(16);
      elStatus.textContent = `🎉 You win Round ${state.round}! (+5 DB)`;
    } else {
      state.p2Score += 1;
      elP2Hand.classList.add('win');
      elP1Hand.classList.add('lose');
      sfx.oof?.();
      haptic(18);
      elStatus.textContent = `💥 ${state.oppName} wins Round ${state.round}!`;
    }

    if (state.p1Score >= 3 || state.p2Score >= 3) {
      finishMatch();
    } else {
      updateUI();
      setTimeout(() => {
        state.round += 1;
        state.myMove = null;
        state.oppMove = null;
        state.resolving = false;
        elP1Hand.className = 'rps-hand-circle';
        elP2Hand.className = 'rps-hand-circle';
        elP1Hand.textContent = '❔';
        elP2Hand.textContent = '❔';
        elP1State.textContent = 'Waiting…';
        elP2State.textContent = 'Ready';
        elStatus.textContent = `Round ${state.round} — Pick your move!`;
        updateUI();
      }, 1500);
    }
  }, 850);
}

function finishMatch() {
  state.matchOver = true;
  state.resolving = false;
  const won = state.p1Score >= 3;
  if (won) {
    state.streak += 1;
    const bonus = 25 + state.streak * 5;
    totalCoins = addCoins(session.username, bonus);
    awardXp(session.username, 35);
    updateChallengeProgress(session.username, 'coins', bonus);
    checkAutoBadges(session.username, { firstWin: true, coins: totalCoins });
    submitLeaderboardScore('rps', state.streak, null, session);
    sfx.win();
    burstConfetti(elP1Hand, { count: 32 });
    elStatus.textContent = `🏆 VICTORY! +${bonus} DashBitz! (Streak: ${state.streak})`;
  } else {
    state.streak = 0;
    sfx.oof?.();
    elStatus.textContent = `😢 ${state.oppName} won the Best of 5! Try again!`;
  }
  updateUI();
}

function resetMatch(broadcast = true) {
  state.round = 1;
  state.p1Score = 0;
  state.p2Score = 0;
  state.myMove = null;
  state.oppMove = null;
  state.resolving = false;
  state.matchOver = false;
  elP1Hand.className = 'rps-hand-circle';
  elP2Hand.className = 'rps-hand-circle';
  elP1Hand.textContent = '❔';
  elP2Hand.textContent = '❔';
  elP1State.textContent = 'Waiting…';
  elP2State.textContent = 'Ready';
  elStatus.textContent = 'Pick Rock, Paper, or Scissors!';
  if (broadcast && state.mode === 'online') mp?.sendEvent?.('rps_rematch', {});
  updateUI();
}

choiceBtns.forEach((btn) => btn.addEventListener('click', () => chooseMove(btn.dataset.move)));
btnRematch.addEventListener('click', () => resetMatch(true));
btnMode.addEventListener('click', () => {
  if (state.resolving) return;
  if (mp?.remotes?.size > 0) {
    state.mode = state.mode === 'online' ? 'bot' : 'online';
    state.oppName = state.mode === 'online' ? ([...mp.remotes.values()][0].displayName || 'Opponent') : 'RPS-Bot';
  } else {
    state.mode = 'bot';
    elStatus.textContent = '🔗 Share the Invite link to play 1v1 online!';
  }
  resetMatch(false);
});
$('btn-invite').addEventListener('click', async () => {
  const code = roomParam || `${String(session.username || 'rps').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 14)}-${Math.floor(100 + Math.random() * 900)}`;
  const url = `${location.origin}${location.pathname}?room=${encodeURIComponent(code)}`;
  try { await navigator.clipboard.writeText(url); } catch {}
  elStatus.textContent = `🔗 Invite link copied! (${code})`;
});

window.addEventListener('keydown', (e) => {
  if (e.code === 'Digit1' || e.code === 'KeyR') chooseMove('rock');
  if (e.code === 'Digit2' || e.code === 'KeyP') chooseMove('paper');
  if (e.code === 'Digit3' || e.code === 'KeyS') chooseMove('scissors');
});

updateUI();
