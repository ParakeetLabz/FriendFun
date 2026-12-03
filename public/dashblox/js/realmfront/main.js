// RealmFront: Dominion — Original Real-Time Territorial Conquest Strategy Game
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

const COLS = 96;
const ROWS = 60;
const VICTORY_PCT = 72;

const REALM_PRESETS = [
  { name: 'Your Realm', color: '#38bdf8', dark: '#0369a1' },
  { name: 'Solaris', color: '#facc15', dark: '#a16207' },
  { name: 'Crimsonia', color: '#ef4444', dark: '#991b1b' },
  { name: 'Verdantia', color: '#22c55e', dark: '#166534' },
  { name: 'Aether', color: '#a855f7', dark: '#6b21a8' },
  { name: 'Ironclad', color: '#fb923c', dark: '#9a3412' },
  { name: 'Frostgarde', color: '#2dd4bf', dark: '#115e59' },
  { name: 'Obsidian', color: '#f472b6', dark: '#9d174d' },
];

const user = requireSession();
if (user) {
  const displayName = user.displayName || user.username;
  REALM_PRESETS[0].name = displayName;

  const canvas = document.getElementById('rf-canvas');
  const ctx = canvas.getContext('2d');
  const hudTroops = document.getElementById('hud-troops');
  const hudPct = document.getElementById('hud-pct');
  const hudDb = document.getElementById('hud-db');
  const lbList = document.getElementById('rf-lb-list');
  const toastsEl = document.getElementById('rf-toasts');
  const startOverlay = document.getElementById('start-overlay');
  const overOverlay = document.getElementById('over-overlay');
  const overTitle = document.getElementById('over-title');
  const overDesc = document.getElementById('over-desc');
  const btnStart = document.getElementById('btn-start');
  const btnAgain = document.getElementById('btn-again');
  const btnMute = document.getElementById('btn-mute');
  const forceInput = document.getElementById('rf-force');
  const forceValEl = document.getElementById('rf-force-val');

  let activeMode = 'attack'; // 'attack' | 'citadel' | 'bastion' | 'harbor' | 'starfall' | 'ally'
  let attackPct = 45;
  let camZoom = 1.0;
  let camX = 0;
  let camY = 0;
  const allies = new Set();

  document.getElementById('rf-zoom-in')?.addEventListener('click', () => { camZoom = Math.min(2.6, camZoom + 0.3); });
  document.getElementById('rf-zoom-out')?.addEventListener('click', () => {
    camZoom = Math.max(1.0, camZoom - 0.3);
    if (camZoom <= 1.01) { camX = 0; camY = 0; }
  });
  canvas.addEventListener('wheel', (e) => {
    e.preventDefault();
    camZoom = Math.max(1.0, Math.min(2.6, camZoom + (e.deltaY < 0 ? 0.18 : -0.18)));
    if (camZoom <= 1.01) { camX = 0; camY = 0; }
  }, { passive: false });

  document.querySelectorAll('.rf-btn[data-mode]').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.rf-btn[data-mode]').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      activeMode = btn.getAttribute('data-mode') || 'attack';
    });
  });

  forceInput?.addEventListener('input', () => {
    attackPct = Number(forceInput.value) || 45;
    if (forceValEl) forceValEl.textContent = `${attackPct}%`;
  });

  function showToast(text) {
    if (!toastsEl) return;
    const el = document.createElement('div');
    el.className = 'rf-toast';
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
    if (!muted && running) startRetroArcadeMusic(165);
  });

  function resize() {
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
  }
  resize();
  window.addEventListener('resize', resize);

  // Terrain: 0 = ocean, 1 = plains, 2 = mountain
  const terrain = new Uint8Array(COLS * ROWS);
  const owner = new Int8Array(COLS * ROWS); // -1 = neutral, 0..7 = realm index
  const buildings = new Map(); // idx -> { type: 'citadel'|'bastion'|'harbor', owner }
  const blasts = []; // { gx, gy, life }
  let totalLand = 0;

  function generateMap() {
    totalLand = 0;
    owner.fill(-1);
    buildings.clear();
    // Procedural multi-continent noise
    const seeds = [];
    for (let i = 0; i < 14; i++) {
      seeds.push({
        x: 10 + Math.random() * (COLS - 20),
        y: 8 + Math.random() * (ROWS - 16),
        r: 9 + Math.random() * 14,
      });
    }
    for (let y = 0; y < ROWS; y++) {
      for (let x = 0; x < COLS; x++) {
        let v = 0;
        for (const s of seeds) {
          const d2 = (x - s.x) ** 2 + (y - s.y) ** 2;
          v += Math.exp(-d2 / (s.r * s.r));
        }
        const edge = Math.min(x, COLS - 1 - x, y, ROWS - 1 - y);
        const idx = y * COLS + x;
        if (edge < 2 || v < 0.85) {
          terrain[idx] = 0; // ocean
        } else if (v > 2.35) {
          terrain[idx] = 2; // mountain
          totalLand++;
        } else {
          terrain[idx] = 1; // plains
          totalLand++;
        }
      }
    }
  }

  let realms = [];
  let running = false;
  let earnedDb = 0;

  function placeRealm(realmIdx) {
    for (let tries = 0; tries < 300; tries++) {
      const gx = 6 + Math.floor(Math.random() * (COLS - 12));
      const gy = 6 + Math.floor(Math.random() * (ROWS - 12));
      const idx = gy * COLS + gx;
      if (terrain[idx] !== 1 || owner[idx] !== -1) continue;
      // Claim 3x3 starting capital
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const n = (gy + dy) * COLS + (gx + dx);
          if (terrain[n] > 0 && owner[n] === -1) owner[n] = realmIdx;
        }
      }
      buildings.set(idx, { type: 'citadel', owner: realmIdx });
      return { gx, gy };
    }
    return { gx: Math.floor(COLS / 2), gy: Math.floor(ROWS / 2) };
  }

  function startMatch() {
    generateMap();
    earnedDb = 0;
    realms = REALM_PRESETS.map((p, idx) => {
      const cap = placeRealm(idx);
      return {
        id: idx,
        name: p.name,
        color: p.color,
        dark: p.dark,
        isBot: idx > 0,
        troops: 140,
        gold: 120,
        tiles: 9,
        pct: 0,
        alive: true,
        capX: cap.gx,
        capY: cap.gy,
        aiCd: 0.4 + Math.random() * 0.8,
      };
    });
    recalcTiles();
    running = true;
    startOverlay.hidden = true;
    overOverlay.hidden = true;
    startRetroArcadeMusic(165);
    showToast('⚔️ Click bordering land to expand your Dominion!');
  }

  function endMatch(won, msg) {
    running = false;
    stopRetroArcadeMusic();
    const myPct = realms[0]?.pct || 0;
    const dbGain = won ? 150 : Math.max(8, Math.round(myPct * 2));
    earnedDb += dbGain;
    addCoins(user.username, dbGain, { source: 'realmfront' });
    awardXp(user.username, won ? 90 : 30);
    recordWorldPlayed(user.username, 'realmfront');
    updateChallengeProgress(user.username, 'realmfront', 1);
    checkAutoBadges(user.username, { coins: getCoins(user.username) });
    const score = Math.round(myPct * 100 + (won ? 2000 : 0));
    if (score > 0) submitLeaderboardScore('realmfront', score, user.username, displayName).catch(() => {});

    if (overTitle) {
      overTitle.textContent = won ? '👑 DOMINION VICTORY!' : '💥 REALM FALLEN!';
      overTitle.style.color = won ? '#fde047' : '#fb7185';
    }
    if (overDesc) {
      overDesc.textContent = `${msg} Controlled ${myPct.toFixed(1)}% of the map • Earned +${earnedDb} DB!`;
    }
    overOverlay.hidden = false;
  }

  btnStart?.addEventListener('click', startMatch);
  btnAgain?.addEventListener('click', startMatch);

  function hasAdjacentOwned(realmId, gx, gy, allowSea = false) {
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        if (dx === 0 && dy === 0) continue;
        const nx = gx + dx;
        const ny = gy + dy;
        if (nx < 0 || nx >= COLS || ny < 0 || ny >= ROWS) continue;
        if (owner[ny * COLS + nx] === realmId) return true;
      }
    }
    if (allowSea) {
      for (const [, b] of buildings) {
        if (b.owner === realmId && b.type === 'harbor') return true;
      }
    }
    return false;
  }

  function invadeFrom(realm, targetGx, targetGy, pct) {
    if (!realm.alive || realm.troops < 15) return false;
    const tIdx = targetGy * COLS + targetGx;
    if (terrain[tIdx] === 0 || owner[tIdx] === realm.id) return false;

    const sendTroops = Math.max(10, Math.floor(realm.troops * (pct / 100)));
    realm.troops -= sendTroops;
    let power = sendTroops;
    let captured = 0;

    // Breadth-first expansion wave from clicked tile
    const q = [{ x: targetGx, y: targetGy }];
    const seen = new Set([tIdx]);
    let steps = 0;
    while (q.length && power >= 4 && steps < 95) {
      steps++;
      const cur = q.shift();
      const idx = cur.y * COLS + cur.x;
      if (terrain[idx] === 0) continue;
      const curOwner = owner[idx];
      if (curOwner === realm.id) continue;

      let cost = curOwner === -1 ? (terrain[idx] === 2 ? 12 : 5) : 14;
      const bld = buildings.get(idx);
      if (bld && bld.type === 'bastion' && bld.owner !== realm.id) cost += 24;
      if (power < cost) continue;

      power -= cost;
      owner[idx] = realm.id;
      if (bld && bld.owner !== realm.id) buildings.delete(idx);
      captured++;

      const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
      for (const [dx, dy] of dirs) {
        const nx = cur.x + dx;
        const ny = cur.y + dy;
        if (nx < 0 || nx >= COLS || ny < 0 || ny >= ROWS) continue;
        const nIdx = ny * COLS + nx;
        if (!seen.has(nIdx) && terrain[nIdx] > 0 && owner[nIdx] !== realm.id) {
          seen.add(nIdx);
          q.push({ x: nx, y: ny });
        }
      }
    }

    if (captured > 0 && !realm.isBot) {
      sfx.coin?.();
      if (captured >= 12) {
        earnedDb += 3;
        addCoins(user.username, 3, { source: 'realmfront_cap' });
      }
      recalcTiles();
    }
    return captured > 0;
  }

  function handleMapClick(clientX, clientY) {
    if (!running) return;
    const me = realms[0];
    if (!me || !me.alive) return;
    const worldW = canvas.width * camZoom;
    const worldH = canvas.height * camZoom;
    const wx = clientX - (canvas.width / 2 - (worldW / 2 - camX));
    const wy = clientY - (canvas.height / 2 - (worldH / 2 - camY));
    const gx = Math.floor((wx / worldW) * COLS);
    const gy = Math.floor((wy / worldH) * ROWS);
    if (gx < 0 || gx >= COLS || gy < 0 || gy >= ROWS) return;
    const idx = gy * COLS + gx;

    if (activeMode === 'ally') {
      const targetOwner = owner[idx];
      if (targetOwner > 0 && realms[targetOwner]?.alive) {
        if (allies.has(targetOwner)) {
          allies.delete(targetOwner);
          showToast(`💔 Ended alliance with ${realms[targetOwner].name}`);
        } else {
          allies.add(targetOwner);
          showToast(`🤝 Allied with ${realms[targetOwner].name}!`);
        }
      } else {
        showToast('Click an AI realm territory to forge an Alliance!');
      }
      return;
    }

    if (activeMode === 'attack') {
      if (!hasAdjacentOwned(0, gx, gy, true)) {
        showToast('⚠️ Click land bordering your realm (or build a Harbor)!');
        return;
      }
      if (owner[idx] > 0 && allies.has(owner[idx])) allies.delete(owner[idx]);
      invadeFrom(me, gx, gy, attackPct);
    } else if (activeMode === 'starfall') {
      if (me.gold < 450) { showToast('Need 450 Gold for Starfall Strike!'); return; }
      me.gold -= 450;
      blasts.push({ gx, gy, life: 0.7 });
      for (let dy = -3; dy <= 3; dy++) {
        for (let dx = -3; dx <= 3; dx++) {
          if (dx * dx + dy * dy > 10) continue;
          const nx = gx + dx;
          const ny = gy + dy;
          if (nx < 0 || nx >= COLS || ny < 0 || ny >= ROWS) continue;
          const nIdx = ny * COLS + nx;
          if (terrain[nIdx] > 0 && owner[nIdx] !== 0) {
            owner[nIdx] = -1;
            buildings.delete(nIdx);
          }
        }
      }
      hapticPattern?.([45, 30, 60]);
      showToast('☄️ STARFALL ORBITAL STRIKE!');
      recalcTiles();
    } else {
      const costs = { citadel: 100, bastion: 120, harbor: 140 };
      const cost = costs[activeMode] || 100;
      if (owner[idx] !== 0) { showToast('⚠️ Build on your own territory!'); return; }
      if (me.gold < cost) { showToast(`Need ${cost} Gold!`); return; }
      me.gold -= cost;
      buildings.set(idx, { type: activeMode, owner: 0 });
      sfx.checkpoint?.();
      showToast(`🏗️ Built ${activeMode.toUpperCase()}!`);
    }
    updateHud();
  }

  canvas.addEventListener('pointerdown', (e) => handleMapClick(e.clientX, e.clientY));

  function recalcTiles() {
    for (const r of realms) r.tiles = 0;
    for (let i = 0; i < COLS * ROWS; i++) {
      if (owner[i] >= 0 && realms[owner[i]]) realms[owner[i]].tiles++;
    }
    for (const r of realms) {
      r.pct = (r.tiles / Math.max(1, totalLand)) * 100;
      if (r.tiles === 0 && r.alive) {
        r.alive = false;
        if (!r.isBot && running) {
          endMatch(false, 'Your last territory was conquered!');
          return;
        }
      }
      if (!r.isBot && r.pct >= VICTORY_PCT && running) {
        endMatch(true, `You conquered ${r.pct.toFixed(1)}% of the world!`);
        return;
      }
    }
    const sorted = [...realms].filter((r) => r.alive).sort((a, b) => b.pct - a.pct);
    if (lbList) {
      lbList.innerHTML = sorted.slice(0, 6).map((r, i) => `
        <div class="rf-lb-row" style="color:${r.color};">
          <span>${i === 0 ? '👑 ' : ''}${r.name}</span>
          <span>${r.pct.toFixed(1)}%</span>
        </div>
      `).join('');
    }
    updateHud();
  }

  function updateHud() {
    const me = realms[0];
    if (!me) return;
    if (hudTroops) hudTroops.textContent = `⚔️ ${Math.floor(me.troops)} TROOPS • 💰 ${Math.floor(me.gold)}G`;
    if (hudPct) hudPct.textContent = `${me.pct.toFixed(1)}%`;
    if (hudDb) hudDb.textContent = `+${earnedDb} DB`;
  }

  function stepSimulation(dt) {
    for (const r of realms) {
      if (!r.alive) continue;
      let citadels = 0;
      for (const [, b] of buildings) {
        if (b.owner === r.id && b.type === 'citadel') citadels++;
      }
      r.troops = Math.min(2000 + r.tiles * 6, r.troops + (6 + r.tiles * 0.45 + citadels * 5) * dt);
      r.gold += (4 + r.tiles * 0.35 + citadels * 6) * dt;

      if (r.isBot) {
        r.aiCd -= dt;
        if (r.aiCd <= 0) {
          r.aiCd = 0.9 + Math.random() * 1.1;
          for (let tries = 0; tries < 25; tries++) {
            const gx = Math.floor(Math.random() * COLS);
            const gy = Math.floor(Math.random() * ROWS);
            const idx = gy * COLS + gx;
            if (terrain[idx] > 0 && owner[idx] !== r.id && !(allies.has(r.id) && owner[idx] === 0) && hasAdjacentOwned(r.id, gx, gy, false)) {
              invadeFrom(r, gx, gy, 35);
              break;
            }
          }
        }
      }
    }
    recalcTiles();
  }

  function render() {
    const W = canvas.width;
    const H = canvas.height;
    ctx.fillStyle = '#07142b';
    ctx.fillRect(0, 0, W, H);
    ctx.save();
    const worldW = W * camZoom;
    const worldH = H * camZoom;
    ctx.translate(W / 2 - (worldW / 2 - camX), H / 2 - (worldH / 2 - camY));
    const cw = worldW / COLS;
    const ch = worldH / ROWS;

    for (let y = 0; y < ROWS; y++) {
      for (let x = 0; x < COLS; x++) {
        const idx = y * COLS + x;
        const t = terrain[idx];
        const o = owner[idx];
        if (t === 0) {
          ctx.fillStyle = (x + y) % 2 === 0 ? '#0b1e3b' : '#0a1b36';
        } else if (o >= 0 && realms[o]) {
          ctx.fillStyle = realms[o].color;
        } else {
          ctx.fillStyle = t === 2 ? '#475569' : '#334155';
        }
        ctx.fillRect(x * cw, y * ch, Math.ceil(cw), Math.ceil(ch));
        if (o >= 0) {
          const isBorder = (x > 0 && owner[idx - 1] !== o) || (x < COLS - 1 && owner[idx + 1] !== o) || (y > 0 && owner[idx - COLS] !== o) || (y < ROWS - 1 && owner[idx + COLS] !== o);
          if (isBorder) {
            ctx.fillStyle = 'rgba(0,0,0,0.22)';
            ctx.fillRect(x * cw, y * ch, Math.ceil(cw), Math.ceil(ch));
          }
        }
      }
    }

    // Draw structures
    ctx.font = `${Math.max(10, Math.floor(ch * 0.95))}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const icons = { citadel: '🏰', bastion: '🛡️', harbor: '⚓' };
    for (const [idx, b] of buildings) {
      const gx = idx % COLS;
      const gy = (idx - gx) / COLS;
      ctx.fillText(icons[b.type] || '🏰', (gx + 0.5) * cw, (gy + 0.5) * ch);
    }

    // Starfall blasts
    for (let i = blasts.length - 1; i >= 0; i--) {
      const bl = blasts[i];
      ctx.beginPath();
      ctx.arc((bl.gx + 0.5) * cw, (bl.gy + 0.5) * ch, cw * 3.8, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(250, 204, 21, ${bl.life})`;
      ctx.fill();
    }
    ctx.restore();
  }

  let lastTime = performance.now();
  let simTick = 0;
  function loop(now) {
    requestAnimationFrame(loop);
    const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
    lastTime = now;

    for (let i = blasts.length - 1; i >= 0; i--) {
      blasts[i].life -= dt;
      if (blasts[i].life <= 0) blasts.splice(i, 1);
    }

    if (running) {
      simTick += dt;
      if (simTick >= 0.45) {
        stepSimulation(simTick);
        simTick = 0;
      }
    }
    render();
  }

  generateMap();
  requestAnimationFrame(loop);
  window.addEventListener('pagehide', stopRetroArcadeMusic);
}
