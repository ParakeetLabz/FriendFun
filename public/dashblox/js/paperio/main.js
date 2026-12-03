// Circle.io: Territory Blitz — Paper.io 2 style 360-degree circle territory capture game
import {
  requireSession,
  getCoins,
  recordWorldPlayed,
  addCoins,
  awardXp,
  checkAutoBadges,
  updateChallengeProgress,
} from '../auth.js';
import { submitLeaderboardScore } from '../supabase.js';
import { sfx, hapticPattern, toggleMute, isMuted, startRetroArcadeMusic, stopRetroArcadeMusic } from '../core/audio.js';

const GRID = 260;          // 260 x 260 cells
const CELL = 10;           // 10px per cell -> 2600 x 2600 world
const ARENA_R = 1220;      // Circular arena radius in world px
const CENTER = (GRID * CELL) / 2;
const PLAYER_RADIUS = 18;  // Circle player radius
const MOVE_SPEED = 245;    // px/sec
const TURN_SPEED = 6.2;    // rad/sec smooth steering

const PALETTE = [
  { fill: '#38bdf8', dark: '#0284c7', trail: 'rgba(56,189,248,0.48)' },
  { fill: '#ef4444', dark: '#b91c1c', trail: 'rgba(239,68,68,0.48)' },
  { fill: '#22c55e', dark: '#15803d', trail: 'rgba(34,197,94,0.48)' },
  { fill: '#facc15', dark: '#ca8a04', trail: 'rgba(250,204,21,0.48)' },
  { fill: '#a855f7', dark: '#7e22ce', trail: 'rgba(168,85,247,0.48)' },
  { fill: '#fb923c', dark: '#c2410c', trail: 'rgba(251,146,60,0.48)' },
  { fill: '#ec4899', dark: '#be185d', trail: 'rgba(236,72,153,0.48)' },
  { fill: '#14b8a6', dark: '#0f766e', trail: 'rgba(20,184,166,0.48)' },
  { fill: '#6366f1', dark: '#4338ca', trail: 'rgba(99,102,241,0.48)' },
];

const BOT_NAMES = ['Orbit', 'Nova', 'Apex', 'Volt', 'Vortex', 'Blaze', 'Echo', 'Pixel'];

const user = requireSession();
if (user) {
  const displayName = user.displayName || user.username;
  const canvas = document.getElementById('paper-canvas');
  const ctx = canvas.getContext('2d');

  const hudPct = document.getElementById('hud-pct');
  const hudKills = document.getElementById('hud-kills');
  const hudDb = document.getElementById('hud-db');
  const hudBest = document.getElementById('hud-best');
  const lbList = document.getElementById('pio-lb-list');
  const toastsEl = document.getElementById('pio-toasts');
  const startOverlay = document.getElementById('start-overlay');
  const overOverlay = document.getElementById('over-overlay');
  const overTitle = document.getElementById('over-title');
  const overDesc = document.getElementById('over-desc');
  const btnStart = document.getElementById('btn-start');
  const btnAgain = document.getElementById('btn-again');
  const btnMute = document.getElementById('btn-mute');
  const colorRow = document.getElementById('color-row');

  let selectedColorIdx = 0;
  PALETTE.slice(0, 6).forEach((p, idx) => {
    const dot = document.createElement('button');
    dot.type = 'button';
    dot.className = `color-dot${idx === 0 ? ' active' : ''}`;
    dot.style.background = p.fill;
    dot.setAttribute('aria-label', `Color ${idx + 1}`);
    dot.onclick = () => {
      document.querySelectorAll('.color-dot').forEach((d) => d.classList.remove('active'));
      dot.classList.add('active');
      selectedColorIdx = idx;
    };
    colorRow?.appendChild(dot);
  });

  function showToast(text) {
    if (!toastsEl) return;
    const el = document.createElement('div');
    el.className = 'pio-toast';
    el.textContent = String(text);
    toastsEl.appendChild(el);
    while (toastsEl.children.length > 3) toastsEl.firstChild.remove();
    setTimeout(() => el.remove(), 2200);
  }

  function syncMuteIcon() {
    if (btnMute) btnMute.textContent = isMuted() ? '🔇' : '🔊';
  }
  syncMuteIcon();
  btnMute?.addEventListener('click', () => {
    const muted = toggleMute();
    syncMuteIcon();
    if (!muted && running) startRetroArcadeMusic(155);
  });

  // Resize canvas
  function resize() {
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
  }
  resize();
  window.addEventListener('resize', resize);

  // Offscreen territory bitmap canvas (GRID x GRID)
  const terCanvas = document.createElement('canvas');
  terCanvas.width = GRID;
  terCanvas.height = GRID;
  const terCtx = terCanvas.getContext('2d');
  const terImg = terCtx.createImageData(GRID, GRID);

  // Grid arrays: 0 = neutral, 1..N = player index + 1
  const ownerGrid = new Uint8Array(GRID * GRID);
  const trailGrid = new Uint8Array(GRID * GRID);
  const validMask = new Uint8Array(GRID * GRID);
  let totalValidCells = 0;
  for (let gy = 0; gy < GRID; gy++) {
    for (let gx = 0; gx < GRID; gx++) {
      const wx = gx * CELL + CELL * 0.5 - CENTER;
      const wy = gy * CELL + CELL * 0.5 - CENTER;
      if (wx * wx + wy * wy <= ARENA_R * ARENA_R) {
        validMask[gy * GRID + gx] = 1;
        totalValidCells++;
      }
    }
  }

  function hexToRgb(hex) {
    const n = parseInt(hex.slice(1), 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }

  function refreshTerritoryBitmap() {
    const data = terImg.data;
    const rgbByActorId = {};
    for (const a of actors) {
      rgbByActorId[a.id] = hexToRgb(a.palette.fill);
    }
    for (let i = 0; i < GRID * GRID; i++) {
      const o = ownerGrid[i];
      const p4 = i * 4;
      if (o > 0 && validMask[i]) {
        const c = rgbByActorId[o] || hexToRgb(PALETTE[(o - 1) % PALETTE.length].fill);
        data[p4] = c[0];
        data[p4 + 1] = c[1];
        data[p4 + 2] = c[2];
        data[p4 + 3] = 215;
      } else {
        data[p4 + 3] = 0;
      }
    }
    terCtx.putImageData(terImg, 0, 0);
  }

  // BFS Flood-fill territory capture when a player closes a loop
  const visited = new Uint8Array(GRID * GRID);
  const queue = new Int32Array(GRID * GRID);

  function captureLoop(actor) {
    const id = actor.id;
    // 1. Turn all of actor's trail cells into owned territory
    for (let i = 0; i < GRID * GRID; i++) {
      if (trailGrid[i] === id && validMask[i]) {
        ownerGrid[i] = id;
        trailGrid[i] = 0;
      }
    }
    actor.trail.length = 0;

    // 2. Flood-fill from outside edges to find all cells NOT enclosed by actor's territory
    visited.fill(0);
    let head = 0;
    let tail = 0;

    for (let x = 0; x < GRID; x++) {
      const top = x;
      const bot = (GRID - 1) * GRID + x;
      if (ownerGrid[top] !== id) { visited[top] = 1; queue[tail++] = top; }
      if (ownerGrid[bot] !== id && !visited[bot]) { visited[bot] = 1; queue[tail++] = bot; }
    }
    for (let y = 1; y < GRID - 1; y++) {
      const left = y * GRID;
      const right = y * GRID + (GRID - 1);
      if (ownerGrid[left] !== id && !visited[left]) { visited[left] = 1; queue[tail++] = left; }
      if (ownerGrid[right] !== id && !visited[right]) { visited[right] = 1; queue[tail++] = right; }
    }

    while (head < tail) {
      const cur = queue[head++];
      const cx = cur % GRID;
      const cy = (cur - cx) / GRID;
      if (cx > 0) {
        const n = cur - 1;
        if (!visited[n] && ownerGrid[n] !== id) { visited[n] = 1; queue[tail++] = n; }
      }
      if (cx < GRID - 1) {
        const n = cur + 1;
        if (!visited[n] && ownerGrid[n] !== id) { visited[n] = 1; queue[tail++] = n; }
      }
      if (cy > 0) {
        const n = cur - GRID;
        if (!visited[n] && ownerGrid[n] !== id) { visited[n] = 1; queue[tail++] = n; }
      }
      if (cy < GRID - 1) {
        const n = cur + GRID;
        if (!visited[n] && ownerGrid[n] !== id) { visited[n] = 1; queue[tail++] = n; }
      }
    }

    // 3. Any valid cell not reached by outside flood fill is enclosed -> capture!
    let gained = 0;
    for (let i = 0; i < GRID * GRID; i++) {
      if (validMask[i] && !visited[i] && ownerGrid[i] !== id) {
        ownerGrid[i] = id;
        gained++;
      }
    }
    refreshTerritoryBitmap();
    return gained;
  }

  function stampHomeCircle(id, wx, wy, radiusPx = 56) {
    const rCells = Math.ceil(radiusPx / CELL);
    const cgx = Math.floor(wx / CELL);
    const cgy = Math.floor(wy / CELL);
    for (let dy = -rCells; dy <= rCells; dy++) {
      for (let dx = -rCells; dx <= rCells; dx++) {
        if (dx * dx + dy * dy > rCells * rCells) continue;
        const gx = cgx + dx;
        const gy = cgy + dy;
        if (gx >= 0 && gx < GRID && gy >= 0 && gy < GRID) {
          const idx = gy * GRID + gx;
          if (validMask[idx]) ownerGrid[idx] = id;
        }
      }
    }
  }

  function wipeActor(actor) {
    const id = actor.id;
    for (let i = 0; i < GRID * GRID; i++) {
      if (ownerGrid[i] === id) ownerGrid[i] = 0;
      if (trailGrid[i] === id) trailGrid[i] = 0;
    }
    actor.trail.length = 0;
    actor.alive = false;
    refreshTerritoryBitmap();
  }

  // --- Game Actors & State ---
  let actors = [];
  let localPlayer = null;
  let running = false;
  let bestPct = 0;
  try {
    bestPct = Number(localStorage.getItem(`bv_paperio_best_${user.username}`)) || 0;
  } catch {}
  if (hudBest) hudBest.textContent = `${bestPct.toFixed(1)}%`;

  const keys = new Set();
  let pointerActive = false;
  let targetSteerAngle = null;

  window.addEventListener('keydown', (e) => keys.add(e.code));
  window.addEventListener('keyup', (e) => keys.delete(e.code));

  canvas.addEventListener('pointerdown', (e) => {
    pointerActive = true;
    targetSteerAngle = Math.atan2(e.clientY - canvas.height / 2, e.clientX - canvas.width / 2);
  });
  canvas.addEventListener('pointermove', (e) => {
    if (running) {
      targetSteerAngle = Math.atan2(e.clientY - canvas.height / 2, e.clientX - canvas.width / 2);
    }
  });
  window.addEventListener('pointerup', () => { pointerActive = false; });

  function spawnActor(id, name, colorIdx, isBot) {
    const angle = Math.random() * Math.PI * 2;
    const dist = isBot ? (240 + Math.random() * (ARENA_R - 420)) : 0;
    const x = CENTER + Math.cos(angle) * dist;
    const y = CENTER + Math.sin(angle) * dist;
    stampHomeCircle(id, x, y, 58);
    return {
      id,
      name,
      palette: PALETTE[colorIdx % PALETTE.length],
      isBot,
      x,
      y,
      angle: Math.random() * Math.PI * 2,
      alive: true,
      outOfBase: false,
      trail: [],
      pct: 0,
      kills: 0,
      earnedDb: 0,
      botTurnTimer: 0.4 + Math.random() * 1.2,
      botDesiredAngle: Math.random() * Math.PI * 2,
      respawnTimer: 0,
      homeX: x,
      homeY: y,
    };
  }

  function startMatch() {
    ownerGrid.fill(0);
    trailGrid.fill(0);
    actors = [];
    localPlayer = spawnActor(1, displayName, selectedColorIdx, false);
    actors.push(localPlayer);

    const usedColors = new Set([selectedColorIdx]);
    let botId = 2;
    for (const bname of BOT_NAMES) {
      let cIdx = (botId - 1) % PALETTE.length;
      while (usedColors.has(cIdx)) cIdx = (cIdx + 1) % PALETTE.length;
      usedColors.add(cIdx);
      actors.push(spawnActor(botId++, bname, cIdx, true));
    }

    refreshTerritoryBitmap();
    recalcScores();
    running = true;
    startOverlay.hidden = true;
    overOverlay.hidden = true;
    startRetroArcadeMusic(155);
  }

  function endMatch(won = false, reason = '') {
    running = false;
    stopRetroArcadeMusic();
    const pct = localPlayer ? localPlayer.pct : 0;
    if (pct > bestPct) {
      bestPct = pct;
      try { localStorage.setItem(`bv_paperio_best_${user.username}`, pct.toFixed(1)); } catch {}
      if (hudBest) hudBest.textContent = `${bestPct.toFixed(1)}%`;
    }
    const dbBonus = won ? 150 : Math.max(5, Math.round(pct * 1.5));
    if (localPlayer) localPlayer.earnedDb += dbBonus;
    addCoins(user.username, dbBonus, { source: 'paperio' });
    awardXp(user.username, won ? 80 : 25);
    recordWorldPlayed(user.username, 'paperio');
    updateChallengeProgress(user.username, 'paperio', 1);
    checkAutoBadges(user.username, { coins: getCoins(user.username) });
    const score = Math.round(pct * 100 + (localPlayer?.kills || 0) * 150);
    if (score > 0) {
      submitLeaderboardScore('paperio', score, user.username, displayName).catch(() => {});
    }

    if (overTitle) {
      overTitle.textContent = won ? '👑 100% VICTORY!' : '💥 ELIMINATED!';
      overTitle.style.color = won ? '#fde047' : '#fb7185';
    }
    if (overDesc) {
      overDesc.textContent = `${reason} Peak Territory: ${pct.toFixed(1)}% • Kills: ${localPlayer?.kills || 0} • Earned +${localPlayer?.earnedDb || dbBonus} DB!`;
    }
    overOverlay.hidden = false;
  }

  btnStart?.addEventListener('click', startMatch);
  btnAgain?.addEventListener('click', startMatch);

  function recalcScores() {
    const counts = new Int32Array(actors.length + 2);
    for (let i = 0; i < GRID * GRID; i++) {
      const o = ownerGrid[i];
      if (o > 0 && validMask[i]) counts[o]++;
    }
    for (const a of actors) {
      a.pct = (counts[a.id] / Math.max(1, totalValidCells)) * 100;
    }
    const sorted = [...actors].filter((a) => a.alive).sort((a, b) => b.pct - a.pct);
    if (lbList) {
      lbList.innerHTML = sorted.slice(0, 5).map((a, idx) => `
        <div class="pio-lb-row" style="color:${a.palette.fill};">
          <span>${idx === 0 ? '👑 ' : ''}${a.name}</span>
          <span>${a.pct.toFixed(1)}%</span>
        </div>
      `).join('');
    }
    if (localPlayer) {
      if (hudPct) hudPct.textContent = `${localPlayer.pct.toFixed(1)}% TERRITORY`;
      if (hudKills) hudKills.textContent = String(localPlayer.kills);
      if (hudDb) hudDb.textContent = `+${localPlayer.earnedDb} DB`;
      if (localPlayer.pct >= 99.2 && running) {
        endMatch(true, 'You conquered the entire arena!');
      }
    }
  }

  function stepActor(a, dt) {
    if (!a.alive) {
      if (a.isBot) {
        a.respawnTimer -= dt;
        if (a.respawnTimer <= 0) {
          const reborn = spawnActor(a.id, a.name, PALETTE.indexOf(a.palette), true);
          Object.assign(a, reborn);
          refreshTerritoryBitmap();
        }
      }
      return;
    }

    // Steering
    if (!a.isBot) {
      const kx = (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) - (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0);
      const ky = (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0) - (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0);
      let desired = targetSteerAngle;
      if (kx !== 0 || ky !== 0) {
        desired = Math.atan2(ky, kx);
      }
      if (desired !== null) {
        let diff = desired - a.angle;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        const maxTurn = TURN_SPEED * dt;
        a.angle += Math.max(-maxTurn, Math.min(maxTurn, diff));
      }
    } else {
      a.botTurnTimer -= dt;
      const distFromCenter = Math.hypot(a.x - CENTER, a.y - CENTER);
      if (distFromCenter > ARENA_R - 180) {
        a.botDesiredAngle = Math.atan2(CENTER - a.y, CENTER - a.x);
      } else if (a.outOfBase && a.trail.length > 34) {
        a.botDesiredAngle = Math.atan2(a.homeY - a.y, a.homeX - a.x);
      } else if (a.botTurnTimer <= 0) {
        a.botTurnTimer = 0.5 + Math.random() * 1.1;
        a.botDesiredAngle += (Math.random() - 0.5) * 2.1;
      }
      let diff = a.botDesiredAngle - a.angle;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      a.angle += Math.max(-TURN_SPEED * dt, Math.min(TURN_SPEED * dt, diff));
    }

    a.x += Math.cos(a.angle) * MOVE_SPEED * dt;
    a.y += Math.sin(a.angle) * MOVE_SPEED * dt;

    // Arena wall check
    if (Math.hypot(a.x - CENTER, a.y - CENTER) >= ARENA_R - PLAYER_RADIUS * 0.5) {
      if (!a.isBot) {
        endMatch(false, 'Crashed into the arena boundary!');
      } else {
        wipeActor(a);
        a.respawnTimer = 3.5;
      }
      return;
    }

    const gx = Math.max(0, Math.min(GRID - 1, Math.floor(a.x / CELL)));
    const gy = Math.max(0, Math.min(GRID - 1, Math.floor(a.y / CELL)));
    const idx = gy * GRID + gx;
    const cellOwner = ownerGrid[idx];
    const cellTrail = trailGrid[idx];

    // Self-trail collision check (distance to own trail excluding newest 6 tip points)
    if (a.outOfBase && a.trail.length > 8) {
      const hitDistSq = (PLAYER_RADIUS * 1.1) ** 2;
      let hitSelf = false;
      for (let i = 0; i < a.trail.length - 6; i++) {
        const pt = a.trail[i];
        const dx = a.x - pt.x;
        const dy = a.y - pt.y;
        if (dx * dx + dy * dy <= hitDistSq) {
          hitSelf = true;
          break;
        }
      }
      if (hitSelf) {
        if (!a.isBot) {
          endMatch(false, 'You ran into your own line!');
        } else {
          wipeActor(a);
          a.respawnTimer = 3.5;
        }
        return;
      }
    }

    // Enemy trail collision check
    if (cellTrail > 0 && cellTrail !== a.id) {
      const victim = actors.find((other) => other.id === cellTrail);
      if (victim && victim.alive) {
        wipeActor(victim);
        victim.respawnTimer = 3.5;
        a.kills++;
        if (!a.isBot) {
          a.earnedDb += 8;
          addCoins(user.username, 8, { source: 'paperio_kill' });
          sfx.checkpoint?.();
          hapticPattern?.([35, 25]);
          showToast(`💥 Eliminated ${victim.name}! (+8 DB)`);
        } else if (!victim.isBot) {
          endMatch(false, `${a.name} sliced through your trail!`);
          return;
        }
      }
    }

    // Territory enter/exit
    if (cellOwner === a.id) {
      a.homeX = a.x;
      a.homeY = a.y;
      if (a.outOfBase) {
        a.outOfBase = false;
        const gained = captureLoop(a);
        if (!a.isBot && gained > 18) {
          sfx.coin?.();
          if (gained > 220) {
            a.earnedDb += 4;
            addCoins(user.username, 4, { source: 'paperio_cap' });
            showToast(`✨ Big Capture! +4 DB`);
          }
        }
        recalcScores();
      }
    } else {
      a.outOfBase = true;
      // Stamp 2x2 trail cells for reliable collision
      for (let dy = 0; dy <= 1; dy++) {
        for (let dx = 0; dx <= 1; dx++) {
          const nx = Math.min(GRID - 1, gx + dx);
          const ny = Math.min(GRID - 1, gy + dy);
          const nIdx = ny * GRID + nx;
          if (ownerGrid[nIdx] !== a.id) trailGrid[nIdx] = a.id;
        }
      }
      const last = a.trail[a.trail.length - 1];
      if (!last || Math.hypot(last.x - a.x, last.y - a.y) > 7) {
        a.trail.push({ x: a.x, y: a.y, gx, gy });
      }
    }
  }

  function render() {
    const W = canvas.width;
    const H = canvas.height;
    ctx.fillStyle = '#090d1c';
    ctx.fillRect(0, 0, W, H);

    const camX = localPlayer ? localPlayer.x : CENTER;
    const camY = localPlayer ? localPlayer.y : CENTER;

    ctx.save();
    ctx.translate(W / 2 - camX, H / 2 - camY);

    // Arena disc
    ctx.beginPath();
    ctx.arc(CENTER, CENTER, ARENA_R, 0, Math.PI * 2);
    ctx.fillStyle = '#f8fafc';
    ctx.fill();
    ctx.lineWidth = 14;
    ctx.strokeStyle = '#ef4444';
    ctx.stroke();

    // Subtle paper grid lines inside arena
    ctx.save();
    ctx.beginPath();
    ctx.arc(CENTER, CENTER, ARENA_R, 0, Math.PI * 2);
    ctx.clip();

    ctx.strokeStyle = 'rgba(148,163,184,0.22)';
    ctx.lineWidth = 1;
    const startX = Math.max(0, Math.floor((camX - W / 2) / 60) * 60);
    const endX = Math.min(GRID * CELL, camX + W / 2 + 60);
    const startY = Math.max(0, Math.floor((camY - H / 2) / 60) * 60);
    const endY = Math.min(GRID * CELL, camY + H / 2 + 60);
    ctx.beginPath();
    for (let x = startX; x <= endX; x += 60) { ctx.moveTo(x, startY); ctx.lineTo(x, endY); }
    for (let y = startY; y <= endY; y += 60) { ctx.moveTo(startX, y); ctx.lineTo(endX, y); }
    ctx.stroke();

    // Territory bitmap scaled to world
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(terCanvas, 0, 0, GRID * CELL, GRID * CELL);

    // Ribbon trails
    for (const a of actors) {
      if (!a.alive || a.trail.length < 2) continue;
      ctx.beginPath();
      ctx.moveTo(a.trail[0].x, a.trail[0].y);
      for (let i = 1; i < a.trail.length; i++) {
        ctx.lineTo(a.trail[i].x, a.trail[i].y);
      }
      ctx.lineTo(a.x, a.y);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.lineWidth = PLAYER_RADIUS * 1.45;
      ctx.strokeStyle = a.palette.trail;
      ctx.stroke();
    }

    // Leader crown check
    let leader = null;
    for (const a of actors) {
      if (a.alive && (!leader || a.pct > leader.pct)) leader = a;
    }

    // Draw Circle Avatars!
    for (const a of actors) {
      if (!a.alive) continue;
      ctx.save();
      ctx.translate(a.x, a.y);

      // Drop shadow
      ctx.beginPath();
      ctx.arc(0, 5, PLAYER_RADIUS, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(0,0,0,0.24)';
      ctx.fill();

      // Main Circle Body
      ctx.beginPath();
      ctx.arc(0, 0, PLAYER_RADIUS, 0, Math.PI * 2);
      ctx.fillStyle = a.palette.fill;
      ctx.fill();
      ctx.lineWidth = 3.5;
      ctx.strokeStyle = a.palette.dark;
      ctx.stroke();

      // Direction eyes
      ctx.rotate(a.angle);
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(7, -6, 3.6, 0, Math.PI * 2);
      ctx.arc(7, 6, 3.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.arc(8.2, -6, 1.8, 0, Math.PI * 2);
      ctx.arc(8.2, 6, 1.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // Crown & Nameplate
      ctx.font = '700 12px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#0f172a';
      ctx.fillText((a === leader ? '👑 ' : '') + a.name, a.x, a.y - PLAYER_RADIUS - 8);
    }

    ctx.restore();
    ctx.restore();

    // Circular Minimap (bottom-left)
    const mmR = 54;
    const mmX = 72;
    const mmY = H - 72;
    ctx.save();
    ctx.beginPath();
    ctx.arc(mmX, mmY, mmR, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(15, 23, 42, 0.78)';
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.5)';
    ctx.stroke();
    ctx.clip();
    ctx.drawImage(terCanvas, mmX - mmR, mmY - mmR, mmR * 2, mmR * 2);
    if (localPlayer && localPlayer.alive) {
      const lx = mmX + ((localPlayer.x - CENTER) / ARENA_R) * mmR;
      const ly = mmY + ((localPlayer.y - CENTER) / ARENA_R) * mmR;
      ctx.beginPath();
      ctx.arc(lx, ly, 4, 0, Math.PI * 2);
      ctx.fillStyle = '#ffffff';
      ctx.fill();
    }
    ctx.restore();
  }

  let lastTime = performance.now();
  let scoreTick = 0;
  function loop(now) {
    requestAnimationFrame(loop);
    const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
    lastTime = now;

    if (running) {
      for (const a of actors) stepActor(a, dt);
      scoreTick += dt;
      if (scoreTick >= 0.5) {
        scoreTick = 0;
        recalcScores();
      }
    }
    render();
  }

  requestAnimationFrame(loop);
  window.addEventListener('pagehide', stopRetroArcadeMusic);
}
