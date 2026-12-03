// UNO Blitz MP — Full 108-card Multiplayer UNO + AI Bots.
import {
  requireSession, getCoins, addCoins, awardXp,
  updateChallengeProgress, recordWorldPlayed, completeStarterStep, checkAutoBadges,
} from '../auth.js';
import { sfx, haptic } from '../core/audio.js';
import { burstConfetti } from '../core/vfx2d.js';
import { createMultiplayer } from '../core/multiplayer.js';
import { submitLeaderboardScore } from '../supabase.js';
import { initSecrets, bindWordSecret } from '../core/secrets.js';

const session = requireSession() || { username: 'guest', displayName: 'Guest' };
recordWorldPlayed(session.username, 'uno', 'UNO Blitz MP', 'uno.html');
completeStarterStep(session.username, 'play_game');

const $ = (id) => document.getElementById(id);
const escapeHtml = (str) => String(str ?? '').replace(/[&<>"']/g, (c) => ({
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
}[c]));

const COLORS = ['red', 'blue', 'green', 'yellow'];
const COLOR_HEX = {
  red: '#ef4444',
  blue: '#3b82f6',
  green: '#22c55e',
  yellow: '#eab308',
  wild: '#1e293b',
};
const COLOR_LABEL = {
  red: '🔴 Red',
  blue: '🔵 Blue',
  green: '🟢 Green',
  yellow: '🟡 Yellow',
};
const VALUE_LABEL = {
  skip: '🚫',
  reverse: '🔄',
  draw2: '+2',
  wild: '🌈',
  wild4: '+4',
};

function buildDeck() {
  const deck = [];
  let uid = 1;
  for (const color of COLORS) {
    deck.push({ id: uid++, color, value: '0' });
    for (let n = 1; n <= 9; n++) {
      deck.push({ id: uid++, color, value: String(n) });
      deck.push({ id: uid++, color, value: String(n) });
    }
    for (const act of ['skip', 'reverse', 'draw2']) {
      deck.push({ id: uid++, color, value: act });
      deck.push({ id: uid++, color, value: act });
    }
  }
  for (let i = 0; i < 4; i++) {
    deck.push({ id: uid++, color: 'wild', value: 'wild' });
    deck.push({ id: uid++, color: 'wild', value: 'wild4' });
  }
  return shuffle(deck);
}

function shuffle(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function cardText(c) {
  return VALUE_LABEL[c.value] || c.value;
}

function isPlayable(card, topCard, activeColor) {
  if (!card || !topCard) return false;
  if (card.color === 'wild') return true;
  if (card.color === activeColor) return true;
  if (card.value === topCard.value) return true;
  return false;
}

// DOM Refs
const hudTurn = $('hud-turn');
const hudDir = $('hud-direction');
const hudCoins = $('hud-coins');
const oppsEl = $('uno-opponents');
const drawPileEl = $('uno-draw-pile');
const discardPileEl = $('uno-discard-pile');
const activeColorEl = $('uno-active-color');
const statusEl = $('uno-status-banner');
const unoBtn = $('btn-uno-shout');
const handEl = $('uno-hand');
const colorModal = $('uno-color-modal');
const winModal = $('uno-win-modal');
const winTitle = $('uno-win-title');
const winSub = $('uno-win-sub');

let mp = null;
let myId = `local-${session.username}`;
let table = null; // Host-authoritative state (or synced state on clients)
let pendingWildCardId = null;
let aiTimer = null;
let winRewardedRound = 0;

function isHost() {
  if (!mp || !mp.room?.clientId) return true;
  const id = mp.room.clientId;
  for (const r of mp.remotes.values()) {
    if (r.clientId && r.clientId < id) return false;
  }
  return true;
}

function drawCards(st, count) {
  const out = [];
  for (let i = 0; i < count; i++) {
    if (!st.deck.length) {
      if (st.discard.length <= 1) break;
      const top = st.discard.pop();
      st.deck = shuffle(st.discard);
      st.discard = [top];
    }
    if (st.deck.length) out.push(st.deck.pop());
  }
  return out;
}

function createInitialTable(prevRound = 0) {
  const deck = buildDeck();
  const seats = [
    {
      id: myId,
      name: session.displayName || session.username,
      isBot: false,
      hand: [],
      unoShouted: false,
    },
  ];
  if (mp) {
    for (const r of mp.remotes.values()) {
      seats.push({
        id: r.clientId,
        name: r.displayName || r.username || 'Player',
        isBot: false,
        hand: [],
        unoShouted: false,
      });
    }
  }
  const botNames = ['🤖 RoboUno', '🤖 NovaBot', '🤖 PixelBot'];
  let bIdx = 0;
  while (seats.length < 4 && bIdx < botNames.length) {
    seats.push({
      id: `bot-${bIdx + 1}`,
      name: botNames[bIdx],
      isBot: true,
      hand: [],
      unoShouted: false,
    });
    bIdx += 1;
  }

  for (const p of seats) {
    p.hand = deck.splice(0, 7);
  }

  let first = deck.pop();
  while (first && first.color === 'wild') {
    deck.unshift(first);
    first = deck.pop();
  }
  const activeColor = first ? first.color : 'red';

  return {
    round: prevRound + 1,
    deck,
    discard: first ? [first] : [],
    activeColor,
    seats,
    turnIdx: 0,
    dir: 1,
    winnerId: null,
    status: `${seats[0].name}'s turn!`,
  };
}

let calloutSeq = 0;
let lastSeenCalloutSeq = 0;

function showUnoCallout(text, bg = '#1e293b', sync = false) {
  if (sync && table) {
    calloutSeq += 1;
    table.lastCallout = { text, color: bg, seq: calloutSeq };
  }
  const el = document.createElement('div');
  el.textContent = text;
  el.style.cssText = `position:fixed;top:18%;left:50%;transform:translate(-50%,-50%) scale(0.8);z-index:9998;padding:10px 22px;border-radius:999px;background:${bg};color:#fff;font-family:'Fredoka',sans-serif;font-weight:800;font-size:1.35rem;box-shadow:0 12px 32px rgba(0,0,0,0.45);border:2px solid rgba(255,255,255,0.45);pointer-events:none;transition:transform 0.2s ease,opacity 0.25s ease;`;
  document.body.appendChild(el);
  requestAnimationFrame(() => { el.style.transform = 'translate(-50%,-50%) scale(1.06)'; });
  setTimeout(() => {
    el.style.opacity = '0';
    el.style.transform = 'translate(-50%,-65%) scale(0.95)';
    setTimeout(() => el.remove(), 260);
  }, 950);
}

function advanceTurn(st, steps = 1) {
  const n = st.seats.length;
  st.turnIdx = ((st.turnIdx + st.dir * steps) % n + n) % n;
}

function applyPlayAction(st, playerId, cardId, chosenColor) {
  if (!st || st.winnerId) return false;
  const seat = st.seats[st.turnIdx];
  if (!seat || seat.id !== playerId) return false;
  const cardIdx = seat.hand.findIndex((c) => c.id === cardId);
  if (cardIdx === -1) return false;
  const card = seat.hand[cardIdx];
  const top = st.discard[st.discard.length - 1];
  if (!isPlayable(card, top, st.activeColor)) return false;

  seat.hand.splice(cardIdx, 1);
  st.discard.push(card);
  st.activeColor = card.color === 'wild'
    ? (COLORS.includes(chosenColor) ? chosenColor : COLORS[Math.floor(Math.random() * 4)])
    : card.color;

  let msg = `${seat.name} played ${card.color === 'wild' ? '' : card.color.toUpperCase() + ' '}${cardText(card)}!`;

  // Check UNO penalty when dropping to 1 card without shouting UNO!
  if (seat.hand.length === 1 && !seat.unoShouted) {
    const pen = drawCards(st, 2);
    seat.hand.push(...pen);
    msg = `${seat.name} forgot to shout UNO! (+2 penalty cards)`;
  } else if (seat.hand.length > 1) {
    seat.unoShouted = false;
  }

  // Check Win
  if (seat.hand.length === 0) {
    st.winnerId = seat.id;
    st.status = `🏆 ${seat.name} wins Round ${st.round}!`;
    return true;
  }

  // Special card effects
  let step = 1;
  if (card.value === 'reverse') {
    showUnoCallout('🔄 REVERSE!', COLOR_HEX[st.activeColor], true);
    if (st.seats.length === 2) {
      step = 2;
      msg = `${seat.name} reversed (acts as Skip)!`;
    } else {
      st.dir *= -1;
      msg = `${seat.name} reversed direction!`;
    }
  } else if (card.value === 'skip') {
    step = 2;
    const skipped = st.seats[((st.turnIdx + st.dir) % st.seats.length + st.seats.length) % st.seats.length];
    msg = `${seat.name} skipped ${skipped?.name || 'next player'}!`;
    showUnoCallout('🚫 SKIP!', COLOR_HEX[st.activeColor], true);
  } else if (card.value === 'draw2') {
    const nextIdx = ((st.turnIdx + st.dir) % st.seats.length + st.seats.length) % st.seats.length;
    const victim = st.seats[nextIdx];
    victim.hand.push(...drawCards(st, 2));
    victim.unoShouted = false;
    step = 2;
    msg = `${seat.name} hit ${victim.name} with +2!`;
    sfx.hurt();
    showUnoCallout('💥 +2 CARDS!', COLOR_HEX[st.activeColor], true);
  } else if (card.value === 'wild4') {
    const nextIdx = ((st.turnIdx + st.dir) % st.seats.length + st.seats.length) % st.seats.length;
    const victim = st.seats[nextIdx];
    victim.hand.push(...drawCards(st, 4));
    victim.unoShouted = false;
    step = 2;
    msg = `${seat.name} dropped Wild +4 on ${victim.name} (${COLOR_LABEL[st.activeColor]})!`;
    sfx.hurt();
    showUnoCallout(`🌈 WILD +4! (${COLOR_LABEL[st.activeColor]})`, COLOR_HEX[st.activeColor], true);
  } else if (card.value === 'wild') {
    msg = `${seat.name} chose ${COLOR_LABEL[st.activeColor]}!`;
    showUnoCallout(`🌈 ${COLOR_LABEL[st.activeColor]}`, COLOR_HEX[st.activeColor], true);
  }

  advanceTurn(st, step);
  st.status = `${msg} → ${st.seats[st.turnIdx].name}'s turn`;
  return true;
}

function applyDrawAction(st, playerId) {
  if (!st || st.winnerId) return false;
  const seat = st.seats[st.turnIdx];
  if (!seat || seat.id !== playerId) return false;
  const drawn = drawCards(st, 1);
  if (drawn.length) {
    seat.hand.push(drawn[0]);
    seat.unoShouted = false;
  }
  advanceTurn(st, 1);
  st.status = `${seat.name} drew a card → ${st.seats[st.turnIdx].name}'s turn`;
  return true;
}

function applyUnoShout(st, playerId) {
  if (!st || st.winnerId) return false;
  const seat = st.seats.find((s) => s.id === playerId);
  if (!seat) return false;
  seat.unoShouted = true;
  st.status = `📣 ${seat.name} shouted UNO!!`;
  return true;
}

function broadcastState() {
  if (!isHost() || !table) return;
  mp?.sendEvent?.('uno_state', table);
}

function scheduleBotTurn() {
  if (aiTimer) clearTimeout(aiTimer);
  if (!isHost() || !table || table.winnerId) return;
  const cur = table.seats[table.turnIdx];
  if (!cur || !cur.isBot) return;

  aiTimer = setTimeout(() => {
    if (!isHost() || !table || table.winnerId) return;
    const bot = table.seats[table.turnIdx];
    if (!bot || !bot.isBot) return;
    const top = table.discard[table.discard.length - 1];
    const playable = bot.hand.filter((c) => isPlayable(c, top, table.activeColor));
    if (playable.length) {
      if (bot.hand.length === 2 && Math.random() < 0.85) {
        bot.unoShouted = true;
      }
      const pick = playable[Math.floor(Math.random() * playable.length)];
      let bestColor = COLORS[Math.floor(Math.random() * 4)];
      if (pick.color === 'wild') {
        const counts = { red: 0, blue: 0, green: 0, yellow: 0 };
        bot.hand.forEach((c) => { if (counts[c.color] !== undefined) counts[c.color] += 1; });
        bestColor = Object.entries(counts).sort((a, b) => b[1] - a[1])[0][0];
      }
      applyPlayAction(table, bot.id, pick.id, bestColor);
      sfx.click();
    } else {
      applyDrawAction(table, bot.id);
    }
    broadcastState();
    renderTable();
    scheduleBotTurn();
  }, 1100);
}

function renderTable() {
  if (!table) return;
  const me = table.seats.find((s) => s.id === myId) || table.seats[0];
  const cur = table.seats[table.turnIdx];
  const isMyTurn = !table.winnerId && cur && cur.id === myId;
  const top = table.discard[table.discard.length - 1];

  if (hudTurn) hudTurn.textContent = table.winnerId ? '🏆 Victory!' : (isMyTurn ? '🟢 YOUR TURN!' : `⏳ ${cur?.name || '...'}`);
  if (drawPileEl) drawPileEl.disabled = !isMyTurn;
  if (!isMyTurn && colorModal && !colorModal.hidden) {
    colorModal.hidden = true;
    pendingWildCardId = null;
  }
  if (hudDir) hudDir.textContent = table.dir === 1 ? '↻ Clockwise' : '↺ Counter-CW';
  if (hudCoins) hudCoins.textContent = getCoins(session.username).toLocaleString();
  if (statusEl) statusEl.textContent = table.status;

  if (activeColorEl) {
    activeColorEl.textContent = COLOR_LABEL[table.activeColor] || table.activeColor;
    activeColorEl.style.background = COLOR_HEX[table.activeColor] || '#1e293b';
  }

  if (discardPileEl && top) {
    discardPileEl.style.background = COLOR_HEX[top.color] || '#1e293b';
    const topColorLabel = top.color === 'wild' ? 'WILD' : String(top.color || '').toUpperCase();
    discardPileEl.innerHTML = `<span class="uno-card-val">${escapeHtml(cardText(top))}</span><span class="uno-card-sub">${escapeHtml(topColorLabel)}</span>`;
  }

  if (oppsEl) {
    oppsEl.innerHTML = table.seats
      .filter((s) => s.id !== myId)
      .map((s) => {
        const active = cur && cur.id === s.id && !table.winnerId;
        const count = Number(s.hand?.length) || 0;
        return `
          <div class="uno-opp-card${active ? ' active' : ''}">
            <div class="uno-opp-name">${escapeHtml(s.name)}</div>
            <div class="uno-opp-cards">🃏 ${count} card${count === 1 ? '' : 's'}${count === 1 && s.unoShouted ? ' • 🔥UNO!' : ''}</div>
          </div>
        `;
      }).join('');
  }

  if (unoBtn && me) {
    const canShout = !table.winnerId && me.hand.length <= 2 && !me.unoShouted;
    unoBtn.disabled = !canShout;
    unoBtn.classList.toggle('pulse', canShout);
    unoBtn.classList.toggle('uno-shout-pulse', canShout);
  }

  if (handEl && me) {
    handEl.innerHTML = '';
    me.hand.forEach((card) => {
      const canPlay = isMyTurn && isPlayable(card, top, table.activeColor);
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'uno-card' + (canPlay ? ' playable' : (isMyTurn ? ' dimmed uno-dim' : ' dimmed'));
      btn.setAttribute('aria-label', `${card.color === 'wild' ? 'Wild' : card.color} ${cardText(card)}`);
      btn.style.background = COLOR_HEX[card.color] || '#1e293b';
      btn.disabled = !canPlay;
      const safeVal = escapeHtml(cardText(card));
      btn.innerHTML = `<span class="uno-card-corner">${safeVal}</span><span class="uno-card-val">${safeVal}</span>`;
      btn.onclick = () => {
        if (!canPlay) {
          sfx.error();
          return;
        }
        if (card.color === 'wild') {
          pendingWildCardId = card.id;
          if (colorModal) colorModal.hidden = false;
          sfx.click();
          return;
        }
        sendPlayerAction({ type: 'play', cardId: card.id });
      };
      handEl.appendChild(btn);
    });
  }

  // Handle Round End
  if (table.winnerId && winRewardedRound !== table.round) {
    winRewardedRound = table.round;
    const iWon = table.winnerId === myId;
    if (iWon) {
      sfx.win();
      haptic(30);
      burstConfetti(handEl);
      addCoins(session.username, 60);
      updateChallengeProgress(session.username, 'coins', 60);
      const xpRes = awardXp(session.username, 45);
      if (xpRes?.leveledUp) sfx.levelUp();
      checkAutoBadges(session.username, { firstWin: true });
      submitLeaderboardScore('uno', 100 * table.round, null, session);
    } else {
      sfx.oof();
      addCoins(session.username, 15);
      awardXp(session.username, 15);
    }
    if (winTitle) winTitle.textContent = iWon ? '🏆 UNO VICTORY!' : '🃏 Round Over!';
    const winner = table.seats.find((s) => s.id === table.winnerId);
    if (winSub) {
      winSub.textContent = iWon
        ? 'You emptied your hand first! Earned +60 DashBitz & +45 XP!'
        : `${winner?.name || 'Opponent'} won this round! You earned +15 DashBitz & +15 XP.`;
    }
    if (winModal) winModal.hidden = false;
    if (hudCoins) hudCoins.textContent = getCoins(session.username).toLocaleString();
  } else if (!table.winnerId && winModal) {
    winModal.hidden = true;
  }
}

function sendPlayerAction(action) {
  if (isHost()) {
    handleAction(myId, action);
  } else {
    mp?.sendEvent?.('uno_action', { playerId: myId, ...action });
  }
}

function handleAction(playerId, action) {
  if (!isHost() || !table) return;
  let changed = false;
  if (action.type === 'play') {
    changed = applyPlayAction(table, playerId, action.cardId, action.chosenColor);
    if (changed) {
      sfx.coin(1);
      haptic(12);
    }
  } else if (action.type === 'draw') {
    changed = applyDrawAction(table, playerId);
    if (changed) sfx.place();
  } else if (action.type === 'uno') {
    changed = applyUnoShout(table, playerId);
    if (changed) {
      sfx.coin(4);
      haptic(18);
    }
  } else if (action.type === 'new_game') {
    table = createInitialTable(table.round);
    changed = true;
    sfx.click();
  }

  if (changed) {
    broadcastState();
    renderTable();
    scheduleBotTurn();
  }
}

const btnMute = $('btn-mute');
const syncMuteBtn = () => {
  if (btnMute) btnMute.textContent = sfx.muted ? '🔇' : '🔊';
};
syncMuteBtn();
if (btnMute) {
  btnMute.onclick = () => {
    sfx.toggleMute();
    syncMuteBtn();
  };
}

window.addEventListener('keydown', (e) => {
  if (e.code === 'KeyM' && !(e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA'))) {
    const muted = sfx.toggleMute();
    syncMuteBtn();
    if (statusEl) statusEl.textContent = muted ? '🔇 Audio Muted (M)' : '🔊 Audio Unmuted (M)';
  }
});

// Wire UI Controls
if ($('btn-home')) $('btn-home').onclick = () => { location.href = 'home.html'; };
if (drawPileEl) {
  drawPileEl.onclick = () => {
    if (!table || table.winnerId) return;
    const cur = table.seats[table.turnIdx];
    if (!cur || cur.id !== myId) {
      sfx.error();
      return;
    }
    sendPlayerAction({ type: 'draw' });
  };
}
if (unoBtn) {
  unoBtn.onclick = () => {
    sendPlayerAction({ type: 'uno' });
  };
}
if ($('btn-new-game')) {
  $('btn-new-game').onclick = () => sendPlayerAction({ type: 'new_game' });
}
if ($('btn-uno-again')) {
  $('btn-uno-again').onclick = () => sendPlayerAction({ type: 'new_game' });
}

[
  ['pick-red', 'red'],
  ['pick-blue', 'blue'],
  ['pick-green', 'green'],
  ['pick-yellow', 'yellow'],
].forEach(([id, col]) => {
  const el = $(id);
  if (el) {
    el.onclick = () => {
      if (colorModal) colorModal.hidden = true;
      if (pendingWildCardId !== null) {
        const cid = pendingWildCardId;
        pendingWildCardId = null;
        sendPlayerAction({ type: 'play', cardId: cid, chosenColor: col });
      }
    };
  }
});

const pickCancelBtn = $('pick-cancel');
if (pickCancelBtn) {
  pickCancelBtn.onclick = () => {
    if (colorModal) colorModal.hidden = true;
    pendingWildCardId = null;
  };
}
window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && colorModal && !colorModal.hidden) {
    colorModal.hidden = true;
    pendingWildCardId = null;
  }
});
mp = createMultiplayer({
  roomId: 'uno-arena',
  scene: null,
  session,
  onConnected(clientId) {
    myId = clientId || myId;
    if (isHost()) {
      table = createInitialTable(0);
      broadcastState();
      renderTable();
      scheduleBotTurn();
    }
  },
  onPlayersChange() {
    if (isHost() && table) {
      // Add any newly joined human player if not already seated
      let added = false;
      for (const r of mp.remotes.values()) {
        if (!table.seats.some((s) => s.id === r.clientId)) {
          const botIdx = table.seats.findIndex((s) => s.isBot);
          const newSeat = {
            id: r.clientId,
            name: r.displayName || r.username || 'Player',
            isBot: false,
            hand: drawCards(table, 7),
            unoShouted: false,
          };
          if (botIdx !== -1) table.seats[botIdx] = newSeat;
          else if (table.seats.length < 4) table.seats.push(newSeat);
          added = true;
        }
      }
      if (added) {
        broadcastState();
        renderTable();
      }
    }
  },
  onEvent(payload) {
    if (payload.type === 'uno_state' && payload.data && !isHost()) {
      table = payload.data;
      if (table.lastCallout && table.lastCallout.seq && table.lastCallout.seq !== lastSeenCalloutSeq) {
        lastSeenCalloutSeq = table.lastCallout.seq;
        showUnoCallout(table.lastCallout.text, table.lastCallout.color, false);
      }
      renderTable();
    } else if (payload.type === 'uno_action' && payload.data && isHost()) {
      handleAction(payload.data.playerId || payload.clientId, payload.data);
    }
  },
});

// Immediate offline/solo start if Supabase takes a moment
if (!table) {
  table = createInitialTable(0);
  renderTable();
  scheduleBotTurn();
}

setInterval(() => {
  const me = table?.seats?.find((s) => s.id === myId);
  mp?.update?.(0.3, { x: 0, y: 0, z: 0 }, 0, 'idle', 0, me ? me.hand.length : 0, getCoins(session.username));
}, 300);

initSecrets();
bindWordSecret('reverse', 'uno_reverse', () => {
  document.body.style.transition = 'transform 0.7s cubic-bezier(0.22, 1, 0.36, 1)';
  document.body.style.transform = 'rotate(180deg)';
  setTimeout(() => { document.body.style.transform = ''; }, 1800);
});
