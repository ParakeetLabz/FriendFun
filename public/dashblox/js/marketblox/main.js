// MarketBlox — Online Board Game Like Monopoly
import { requireSession, recordWorldPlayed, addCoins, awardXp } from '../auth.js';
import { createMultiplayer } from '../core/multiplayer.js';
import { submitLeaderboardScore } from '../supabase.js';
import { sfx, toggleMute, isMuted } from '../core/audio.js';

const TILES = [
  { name: 'GO', type: 'go', color: '#22c55e', price: 0, rent: 0 },
  { name: 'Plaza Ave', type: 'prop', color: '#a855f7', price: 100, rent: 24 },
  { name: 'Chance', type: 'chance', color: '#facc15', price: 0, rent: 0 },
  { name: 'Obby St', type: 'prop', color: '#a855f7', price: 120, rent: 28 },
  { name: 'Tax', type: 'tax', color: '#ef4444', price: 0, rent: 100 },
  { name: 'Pool Lounge', type: 'prop', color: '#38bdf8', price: 160, rent: 38 },
  { name: 'Ninja Way', type: 'prop', color: '#38bdf8', price: 180, rent: 42 },
  { name: 'JAIL', type: 'jail', color: '#64748b', price: 0, rent: 0 },
  { name: 'School Yard', type: 'prop', color: '#fb923c', price: 200, rent: 48 },
  { name: 'Chance', type: 'chance', color: '#facc15', price: 0, rent: 0 },
  { name: 'Rivals Rd', type: 'prop', color: '#fb923c', price: 220, rent: 54 },
  { name: 'Free Park', type: 'park', color: '#22c55e', price: 0, rent: 0 },
  { name: 'Skyfall Blvd', type: 'prop', color: '#ef4444', price: 260, rent: 64 },
  { name: 'RealmFront', type: 'prop', color: '#ef4444', price: 280, rent: 70 },
  { name: 'GO TO JAIL', type: 'gotojail', color: '#dc2626', price: 0, rent: 0 },
  { name: 'Crown Ave', type: 'prop', color: '#eab308', price: 320, rent: 82 },
  { name: 'Chance', type: 'chance', color: '#facc15', price: 0, rent: 0 },
  { name: 'Golden HQ', type: 'prop', color: '#3b82f6', price: 380, rent: 95 },
  { name: 'Tax', type: 'tax', color: '#ef4444', price: 0, rent: 120 },
  { name: 'DashBlox Tower', type: 'prop', color: '#3b82f6', price: 420, rent: 110 },
];

const user = requireSession();
if (user) {
  const displayName = user.displayName || user.username;
  const canvas = document.getElementById('mb-canvas');
  const ctx = canvas.getContext('2d');
  const hudCash = document.getElementById('hud-cash');
  const hudTurn = document.getElementById('hud-turn');
  const hudDice = document.getElementById('hud-dice');
  const playersEl = document.getElementById('mb-players');
  const logEl = document.getElementById('mb-log');
  const btnRoll = document.getElementById('btn-roll');
  const btnBuy = document.getElementById('btn-buy');
  const btnHouse = document.getElementById('btn-house');
  const btnBail = document.getElementById('btn-bail');
  const btnEnd = document.getElementById('btn-end');
  const btnMute = document.getElementById('btn-mute');
  const overOverlay = document.getElementById('over-overlay');
  const overTitle = document.getElementById('over-title');
  const overDesc = document.getElementById('over-desc');
  const btnAgain = document.getElementById('btn-again');

  btnMute?.addEventListener('click', () => {
    toggleMute();
    if (btnMute) btnMute.textContent = isMuted() ? '🔇' : '🔊';
  });

  recordWorldPlayed(user.username, 'marketblox');

  const owners = Array(TILES.length).fill(-1);
  const houses = Array(TILES.length).fill(0);
  const players = [
    { name: displayName, color: '#38bdf8', cash: 1500, pos: 0, isBot: false, alive: true, jailTurns: 0 },
    { name: 'BaronBot', color: '#ef4444', cash: 1500, pos: 0, isBot: true, alive: true, jailTurns: 0 },
    { name: 'TycoonBot', color: '#facc15', cash: 1500, pos: 0, isBot: true, alive: true, jailTurns: 0 },
  ];
  let turnIdx = 0;
  let rolledThisTurn = false;
  let animatingMove = false;
  let gameOverFlag = false;
  let botTimer = null;
  let onlineCount = 1;
  let selectedTile = 0;

  const mp = createMultiplayer({
    roomId: 'marketblox',
    session: user,
    enableSocialHud: true,
    onPlayersChange(list) {
      onlineCount = 1 + list.length;
      const el = document.getElementById('hud-online');
      if (el) el.textContent = String(onlineCount);
    },
    onEvent(evt, payload) {
      if (evt === 'mb_action' && payload?.text) {
        addLog(`🌐 ${payload.text}`);
      }
    },
  });

  function broadcastAction(text) {
    mp.sendEvent?.('mb_action', { text });
  }

  function addLog(msg) {
    if (!logEl) return;
    const p = document.createElement('div');
    p.textContent = msg;
    logEl.prepend(p);
    while (logEl.children.length > 30) logEl.lastChild.remove();
  }

  function tileCoords(idx) {
    const S = 640 / 6;
    if (idx <= 5) return { x: (5 - idx) * S, y: 5 * S, w: S, h: S };
    if (idx <= 10) return { x: 0, y: (10 - idx) * S, w: S, h: S };
    if (idx <= 15) return { x: (idx - 10) * S, y: 0, w: S, h: S };
    return { x: 5 * S, y: (idx - 15) * S, w: S, h: S };
  }

  function renderBoard() {
    ctx.fillStyle = '#14532d';
    ctx.fillRect(0, 0, 640, 640);

    // Center Board Card
    ctx.fillStyle = 'rgba(15, 23, 42, 0.55)';
    ctx.fillRect(130, 145, 380, 350);
    ctx.strokeStyle = 'rgba(250, 204, 21, 0.45)';
    ctx.lineWidth = 2;
    ctx.strokeRect(130, 145, 380, 350);

    ctx.font = '800 22px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#fde047';
    ctx.fillText('MARKETBLOX', 320, 215);
    ctx.font = '600 13px system-ui, sans-serif';
    ctx.fillStyle = '#bbf7d0';
    ctx.fillText('Like Monopoly — Online Edition', 320, 240);

    const active = players[turnIdx];
    ctx.fillStyle = active ? active.color : '#fff';
    ctx.font = '800 14px system-ui, sans-serif';
    ctx.fillText(`Turn: ${active?.name || '-'}`, 320, 278);

    // Selected / Current Tile Info Card in center
    const infoIdx = turnIdx === 0 ? players[0].pos : selectedTile;
    const tInfo = TILES[infoIdx];
    if (tInfo) {
      ctx.fillStyle = '#f8fafc';
      ctx.font = '700 15px system-ui, sans-serif';
      ctx.fillText(tInfo.name, 320, 330);
      ctx.fillStyle = '#94a3b8';
      ctx.font = '600 12px system-ui, sans-serif';
      if (tInfo.type === 'prop') {
        const own = owners[infoIdx];
        const ownTxt = own >= 0 ? `Owner: ${players[own].name}` : 'Unowned';
        ctx.fillText(`Price: $${tInfo.price} • Rent: $${tInfo.rent + houses[infoIdx] * 40}`, 320, 354);
        ctx.fillStyle = own >= 0 ? players[own].color : '#4ade80';
        ctx.fillText(ownTxt, 320, 376);
      } else {
        ctx.fillText(tInfo.type.toUpperCase(), 320, 354);
      }
    }

    TILES.forEach((t, idx) => {
      const r = tileCoords(idx);
      ctx.fillStyle = idx === players[0].pos ? '#1e293b' : '#0f172a';
      ctx.fillRect(r.x + 2, r.y + 2, r.w - 4, r.h - 4);
      if (idx === players[0].pos) {
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 2;
        ctx.strokeRect(r.x + 2, r.y + 2, r.w - 4, r.h - 4);
      }
      ctx.fillStyle = t.color;
      ctx.fillRect(r.x + 2, r.y + 2, r.w - 4, 16);
      ctx.fillStyle = '#f8fafc';
      ctx.font = '700 11px system-ui, sans-serif';
      ctx.fillText(t.name, r.x + r.w / 2, r.y + 38);
      if (t.price > 0) {
        ctx.fillStyle = '#94a3b8';
        ctx.fillText(`$${t.price}`, r.x + r.w / 2, r.y + 56);
      }
      if (owners[idx] >= 0) {
        ctx.fillStyle = players[owners[idx]].color;
        ctx.fillRect(r.x + 6, r.y + r.h - 14, r.w - 12, 8);
        if (houses[idx] > 0) {
          ctx.fillStyle = '#4ade80';
          ctx.fillText('🏠'.repeat(Math.min(3, houses[idx])), r.x + r.w / 2, r.y + 74);
        }
      }
    });

    players.forEach((p, pi) => {
      if (!p.alive) return;
      const r = tileCoords(p.pos);
      const px = r.x + 24 + pi * 26;
      const py = r.y + r.h / 2 + 12;
      ctx.beginPath();
      ctx.arc(px, py, 12, 0, Math.PI * 2);
      ctx.fillStyle = p.color;
      ctx.fill();
      ctx.lineWidth = pi === turnIdx ? 3 : 1.5;
      ctx.strokeStyle = pi === turnIdx ? '#fde047' : '#ffffff';
      ctx.stroke();
      ctx.fillStyle = '#0f172a';
      ctx.font = '800 10px system-ui, sans-serif';
      ctx.fillText(p.name.charAt(0).toUpperCase(), px, py + 3.5);
    });
  }

  function findUpgradeableOwnedTile(pIdx) {
    const mePos = players[pIdx].pos;
    if (owners[mePos] === pIdx && houses[mePos] < 3) return mePos;
    return owners.findIndex((o, i) => o === pIdx && houses[i] < 3);
  }

  function checkWinner() {
    if (gameOverFlag) return true;
    const alive = players.filter((p) => p.alive);
    if (!players[0].alive) {
      gameOverFlag = true;
      if (overTitle) overTitle.textContent = '💥 BANKRUPT!';
      if (overDesc) overDesc.textContent = 'You ran out of cash! Better luck next game.';
      if (overOverlay) overOverlay.hidden = false;
      return true;
    }
    if (alive.length <= 1 && players[0].alive) {
      gameOverFlag = true;
      addCoins(user.username, 60, { source: 'marketblox_win' });
      awardXp(user.username, 50);
      submitLeaderboardScore('marketblox', players[0].cash, user.username, displayName).catch(() => {});
      if (overTitle) overTitle.textContent = '🏆 MARKETBLOX TYCOON!';
      if (overDesc) overDesc.textContent = `You bankrupted every rival with $${players[0].cash} left! (+60 DB)`;
      if (overOverlay) overOverlay.hidden = false;
      return true;
    }
    return false;
  }

  function updateUI() {
    const me = players[0];
    const myProps = owners.filter((o) => o === 0).length;
    if (hudCash) hudCash.textContent = `$${me.cash} • ${myProps} Props`;
    const cur = players[turnIdx];
    if (hudTurn) {
      hudTurn.innerHTML = `${turnIdx === 0 ? (me.jailTurns > 0 ? 'IN JAIL (YOUR TURN)' : 'YOUR TURN') : `${cur.name}'S TURN`} • Online <strong id="hud-online">${onlineCount}</strong>`;
    }
    if (playersEl) {
      playersEl.innerHTML = players.map((p, i) => `<div style="color:${p.color};font-weight:${i === turnIdx ? '800' : '600'};">${i === turnIdx ? '▶ ' : ''}${p.name}: $${p.cash}${p.jailTurns > 0 ? ' 🔒' : ''}${p.alive ? '' : ' (BANKRUPT)'}</div>`).join('');
    }
    const curTile = TILES[me.pos];
    const canBuy = !animatingMove && !gameOverFlag && turnIdx === 0 && rolledThisTurn && curTile.type === 'prop' && owners[me.pos] === -1 && me.cash >= curTile.price;
    const upgradeTile = findUpgradeableOwnedTile(0);
    const canHouse = !animatingMove && !gameOverFlag && turnIdx === 0 && upgradeTile >= 0 && me.cash >= 100;
    if (btnRoll) btnRoll.disabled = animatingMove || gameOverFlag || turnIdx !== 0 || rolledThisTurn;
    if (btnBuy) btnBuy.disabled = !canBuy;
    if (btnHouse) btnHouse.disabled = !canHouse;
    if (btnBail) btnBail.hidden = !(turnIdx === 0 && me.jailTurns > 0 && me.cash >= 50 && !rolledThisTurn && !animatingMove);
    if (btnEnd) btnEnd.disabled = animatingMove || gameOverFlag || turnIdx !== 0 || !rolledThisTurn;
    renderBoard();
  }

  function resolveLanding(p, pIdx) {
    const t = TILES[p.pos];
    if (t.type === 'prop') {
      const own = owners[p.pos];
      if (own >= 0 && own !== pIdx) {
        const rent = t.rent + houses[p.pos] * 40;
        p.cash -= rent;
        players[own].cash += rent;
        addLog(`${p.name} paid $${rent} rent to ${players[own].name} for ${t.name}.`);
      } else if (own === -1 && p.isBot && p.cash >= t.price) {
        p.cash -= t.price;
        owners[p.pos] = pIdx;
        addLog(`${p.name} bought ${t.name} for $${t.price}!`);
      }
    } else if (t.type === 'tax') {
      p.cash -= t.rent;
      addLog(`${p.name} paid $${t.rent} Tax.`);
    } else if (t.type === 'chance') {
      const bonus = Math.random() < 0.65 ? 100 : -60;
      p.cash += bonus;
      addLog(`${p.name} drew Chance: ${bonus >= 0 ? `+$${bonus}` : `-$${Math.abs(bonus)}`}!`);
    } else if (t.type === 'gotojail') {
      p.pos = 7;
      p.jailTurns = 2;
      addLog(`${p.name} was sent to Jail!`);
    }
    if (p.cash < 0) {
      p.alive = false;
      owners.forEach((o, i) => { if (o === pIdx) { owners[i] = -1; houses[i] = 0; } });
      addLog(`💥 ${p.name} went BANKRUPT!`);
    }
    checkWinner();
  }

  function rollFor(pIdx, onDone) {
    const p = players[pIdx];
    const d1 = 1 + Math.floor(Math.random() * 6);
    const d2 = 1 + Math.floor(Math.random() * 6);
    const sum = d1 + d2;
    if (hudDice) hudDice.textContent = `🎲 ${d1}+${d2}`;
    if (p.jailTurns > 0) {
      if (d1 === d2 || p.jailTurns === 1) {
        p.jailTurns = 0;
        addLog(`${p.name} broke out of Jail (${d1}+${d2})!`);
      } else {
        p.jailTurns--;
        addLog(`${p.name} rolled ${d1}+${d2} — still in Jail!`);
        onDone?.();
        return;
      }
    }
    animatingMove = true;
    updateUI();
    let stepsLeft = sum;
    const stepTimer = setInterval(() => {
      if (gameOverFlag) { clearInterval(stepTimer); animatingMove = false; return; }
      const prev = p.pos;
      p.pos = (p.pos + 1) % TILES.length;
      if (p.pos < prev) {
        p.cash += 200;
        addLog(`${p.name} passed GO! (+$200)`);
        if (pIdx === 0) addCoins(user.username, 5, { source: 'marketblox' });
      }
      sfx.coin?.();
      renderBoard();
      stepsLeft--;
      if (stepsLeft <= 0) {
        clearInterval(stepTimer);
        animatingMove = false;
        if (pIdx === 0) broadcastAction(`${displayName} rolled ${d1}+${d2} and landed on ${TILES[p.pos].name}`);
        resolveLanding(p, pIdx);
        updateUI();
        onDone?.();
      }
    }, 95);
  }

  function nextTurn() {
    if (checkWinner()) { updateUI(); return; }
    let guard = 0;
    do {
      turnIdx = (turnIdx + 1) % players.length;
      guard++;
    } while (!players[turnIdx].alive && guard <= players.length);
    updateUI();
    if (!gameOverFlag && players[turnIdx].isBot) {
      clearTimeout(botTimer);
      botTimer = setTimeout(() => {
        if (gameOverFlag) return;
        rollFor(turnIdx, () => {
          setTimeout(() => nextTurn(), 250);
        });
      }, 420);
    }
  }

  function resetGame() {
    clearTimeout(botTimer);
    owners.fill(-1);
    houses.fill(0);
    players.forEach((p) => { p.cash = 1500; p.pos = 0; p.alive = true; p.jailTurns = 0; });
    turnIdx = 0;
    rolledThisTurn = false;
    animatingMove = false;
    gameOverFlag = false;
    if (overOverlay) overOverlay.hidden = true;
    if (hudDice) hudDice.textContent = '🎲 -';
    addLog('New MarketBlox match started — roll the dice!');
    updateUI();
  }

  btnRoll?.addEventListener('click', () => {
    if (animatingMove || gameOverFlag || turnIdx !== 0 || rolledThisTurn) return;
    rolledThisTurn = true;
    rollFor(0);
  });
  btnBuy?.addEventListener('click', () => {
    const me = players[0];
    const t = TILES[me.pos];
    if (owners[me.pos] === -1 && me.cash >= t.price) {
      me.cash -= t.price;
      owners[me.pos] = 0;
      addCoins(user.username, 4, { source: 'marketblox_buy' });
      awardXp(user.username, 10);
      addLog(`You bought ${t.name} for $${t.price}!`);
      broadcastAction(`${displayName} bought ${t.name} for $${t.price}!`);
      updateUI();
    }
  });
  btnHouse?.addEventListener('click', () => {
    const me = players[0];
    const tileIdx = findUpgradeableOwnedTile(0);
    if (tileIdx >= 0 && me.cash >= 100 && houses[tileIdx] < 3) {
      me.cash -= 100;
      houses[tileIdx]++;
      addLog(`Built a house on ${TILES[tileIdx].name}!`);
      updateUI();
    }
  });
  btnBail?.addEventListener('click', () => {
    const me = players[0];
    if (turnIdx === 0 && me.jailTurns > 0 && me.cash >= 50) {
      me.cash -= 50;
      me.jailTurns = 0;
      addLog('You paid $50 bail and left Jail!');
      updateUI();
    }
  });
  btnEnd?.addEventListener('click', () => {
    if (animatingMove || gameOverFlag || turnIdx !== 0 || !rolledThisTurn) return;
    rolledThisTurn = false;
    nextTurn();
  });
  btnAgain?.addEventListener('click', resetGame);

  addLog('Welcome to MarketBlox — roll the dice to start!');
  updateUI();
}
