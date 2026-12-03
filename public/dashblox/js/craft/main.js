// Element Fusion: Infinite Craft — Drag & Combine Any Elements Infinitely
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
import { sfx, toggleMute, isMuted } from '../core/audio.js';

const STARTERS = [
  { name: 'Water', icon: '💧' },
  { name: 'Fire', icon: '🔥' },
  { name: 'Wind', icon: '🌬️' },
  { name: 'Earth', icon: '🌍' },
];

// Curated Infinite Craft style recipes (order-independent key "a|b")
const RECIPES = {
  'fire|water': ['Steam', '💨'],
  'earth|water': ['Plant', '🌱'],
  'earth|fire': ['Lava', '🌋'],
  'earth|wind': ['Dust', '🌫️'],
  'water|wind': ['Wave', '🌊'],
  'fire|wind': ['Smoke', '💨'],
  'earth|earth': ['Mountain', '⛰️'],
  'water|water': ['Lake', '🏞️'],
  'fire|fire': ['Inferno', '🔥'],
  'wind|wind': ['Tornado', '🌪️'],
  'lava|water': ['Obsidian', '🪨'],
  'fire|obsidian': ['Sword', '⚔️'],
  'plant|water': ['Swamp', '🐊'],
  'fire|swamp': ['Dragon', '🐉'],
  'fire|plant': ['Ash', '🌑'],
  'ash|fire': ['Phoenix', '🦅'],
  'steam|wind': ['Cloud', '☁️'],
  'cloud|water': ['Rain', '🌧️'],
  'fire|rain': ['Rainbow', '🌈'],
  'rain|wind': ['Storm', '⛈️'],
  'earth|rain': ['Mud', '🟫'],
  'fire|mud': ['Brick', '🧱'],
  'brick|brick': ['Wall', '🧱'],
  'wall|wall': ['House', '🏠'],
  'house|house': ['Village', '🏘️'],
  'village|village': ['City', '🏙️'],
  'lake|lake': ['Ocean', '🌊'],
  'ocean|wind': ['Tsunami', '🌊'],
  'fire|mountain': ['Volcano', '🌋'],
  'dust|water': ['Clay', '🏺'],
  'clay|fire': ['Pottery', '🏺'],
  'earth|lava': ['Stone', '🪨'],
  'fire|stone': ['Metal', '⚙️'],
  'metal|steam': ['Engine', '🚂'],
  'engine|metal': ['Car', '🏎️'],
  'metal|wind': ['Airplane', '✈️'],
  'airplane|fire': ['Rocket', '🚀'],
  'earth|rocket': ['Moon', '🌙'],
  'moon|rocket': ['Space', '🌌'],
  'fire|space': ['Star', '⭐'],
  'star|star': ['Galaxy', '🌌'],
  'plant|plant': ['Tree', '🌳'],
  'tree|tree': ['Forest', '🌲'],
  'metal|tree': ['Axe', '🪓'],
  'stone|sword': ['Knight', '🛡️'],
  'dragon|knight': ['Hero', '🦸'],
  'clay|life': ['Human', '🧑'],
  'mud|plant': ['Life', '🧬'],
  'earth|life': ['Animal', '🐾'],
  'ocean|life': ['Fish', '🐟'],
  'wind|life': ['Bird', '🐦'],
  'fire|life': ['Energy', '⚡'],
  'energy|metal': ['Electricity', '⚡'],
  'electricity|metal': ['Computer', '💻'],
  'computer|human': ['Gamer', '🎮'],
  'brick|gamer': ['DashBlox', '🧱'],
  'cloud|rain': ['Snow', '❄️'],
  'snow|human': ['Snowman', '⛄'],
  'water|snow': ['Ice', '🧊'],
  'ice|mountain': ['Glacier', '🏔️'],
  'fire|sand': ['Glass', '🪟'],
  'dust|wind': ['Sand', '🏜️'],
  'sand|sand': ['Desert', '🏜️'],
  'desert|water': ['Oasis', '🌴'],
  'glass|sand': ['Hourglass', '⏳'],
  'glass|electricity': ['Screen', '🖥️'],
  'computer|earth': ['Internet', '🌐'],
  'gamer|internet': ['Multiplayer', '🌐'],
  'gold|metal': ['Crown', '👑'],
  'mountain|metal': ['Gold', '🪙'],
  'gold|human': ['King', '🤴'],
  'king|house': ['Castle', '🏰'],
};

const FALLBACK_ICONS = ['✨', '🔮', '⚡', '🌟', '🧪', '🛸', '💎', '🌀', '🔥', '🌊', '🌿', '🪨'];
const FUSION_PREFIXES = ['Hyper', 'Cyber', 'Crystal', 'Solar', 'Lunar', 'Shadow', 'Mega', 'Aqua', 'Pyro', 'Aero', 'Geo', 'Cosmic'];
const FUSION_SUFFIXES = ['Core', 'Prism', 'Blade', 'Storm', 'Spirit', 'Relic', 'Nova', 'Orb', 'Forge', 'Pulse', 'Crown', 'Titan'];

function combineElements(a, b) {
  const k1 = a.name.toLowerCase();
  const k2 = b.name.toLowerCase();
  const key = k1 < k2 ? `${k1}|${k2}` : `${k2}|${k1}`;
  if (RECIPES[key]) {
    return { name: RECIPES[key][0], icon: RECIPES[key][1] };
  }
  // Deterministic infinite procedural fusion so ANY pair combines!
  let hash = 0;
  for (let i = 0; i < key.length; i++) {
    hash = ((hash << 5) - hash + key.charCodeAt(i)) | 0;
  }
  const abs = Math.abs(hash);
  const pre = FUSION_PREFIXES[abs % FUSION_PREFIXES.length];
  const suf = FUSION_SUFFIXES[Math.floor(abs / 13) % FUSION_SUFFIXES.length];
  const icon = FALLBACK_ICONS[Math.floor(abs / 7) % FALLBACK_ICONS.length];
  return { name: `${pre} ${suf}`, icon };
}

const user = requireSession();
if (user) {
  const displayName = user.displayName || user.username;
  const saveKey = `bv_craft_disc_${user.username}`;

  const board = document.getElementById('craft-board');
  const invEl = document.getElementById('craft-inv');
  const searchEl = document.getElementById('craft-search');
  const toastEl = document.getElementById('craft-toast');
  const hudDisc = document.getElementById('hud-discoveries');
  const hudDb = document.getElementById('hud-db');
  const hudLast = document.getElementById('hud-last');
  const btnClear = document.getElementById('btn-clear');
  const btnReset = document.getElementById('btn-reset');
  const btnMute = document.getElementById('btn-mute');

  let earnedDb = 0;
  let discoveries = [];
  try {
    const raw = localStorage.getItem(saveKey);
    const parsed = raw ? JSON.parse(raw) : null;
    if (Array.isArray(parsed) && parsed.length >= 4) discoveries = parsed;
    else discoveries = [...STARTERS];
  } catch {
    discoveries = [...STARTERS];
  }

  function saveDiscoveries() {
    try { localStorage.setItem(saveKey, JSON.stringify(discoveries)); } catch {}
  }

  let toastTimer = null;
  function showToast(text) {
    if (!toastEl) return;
    toastEl.textContent = text;
    toastEl.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { toastEl.hidden = true; }, 2200);
  }

  function syncMuteIcon() {
    if (btnMute) btnMute.textContent = isMuted() ? '🔇' : '🔊';
  }
  syncMuteIcon();
  btnMute?.addEventListener('click', () => {
    toggleMute();
    syncMuteIcon();
  });

  function updateHud() {
    if (hudDisc) hudDisc.textContent = `${discoveries.length} DISCOVERIES`;
    if (hudDb) hudDb.textContent = `+${earnedDb} DB`;
  }

  // Board chips: { id, name, icon, x, y, el }
  let boardChips = [];
  let chipSeq = 1;

  function makeChipEl(item, onBoard = false) {
    const el = document.createElement('div');
    el.className = 'craft-chip' + (onBoard ? ' on-board' : '');
    el.innerHTML = `<span>${item.icon}</span><span>${item.name}</span>`;
    return el;
  }

  function spawnOnBoard(item, x, y, isNew = false) {
    const rect = board.getBoundingClientRect();
    const clampedX = Math.max(12, Math.min(rect.width - 130, x));
    const clampedY = Math.max(12, Math.min(rect.height - 54, y));
    const el = makeChipEl(item, true);
    if (isNew) el.classList.add('is-new');
    el.style.left = `${clampedX}px`;
    el.style.top = `${clampedY}px`;
    board.appendChild(el);

    const chip = { id: chipSeq++, name: item.name, icon: item.icon, x: clampedX, y: clampedY, el };
    boardChips.push(chip);

    // Drag-to-combine on board
    let dragOffX = 0;
    let dragOffY = 0;
    let dragging = false;

    el.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      dragging = true;
      el.setPointerCapture(e.pointerId);
      el.classList.add('dragging');
      const r = el.getBoundingClientRect();
      dragOffX = e.clientX - r.left;
      dragOffY = e.clientY - r.top;
    });

    el.addEventListener('pointermove', (e) => {
      if (!dragging) return;
      const br = board.getBoundingClientRect();
      chip.x = Math.max(4, Math.min(br.width - 100, e.clientX - br.left - dragOffX));
      chip.y = Math.max(4, Math.min(br.height - 42, e.clientY - br.top - dragOffY));
      el.style.left = `${chip.x}px`;
      el.style.top = `${chip.y}px`;
    });

    el.addEventListener('pointerup', (e) => {
      if (!dragging) return;
      dragging = false;
      el.classList.remove('dragging');
      try { el.releasePointerCapture(e.pointerId); } catch {}

      // Check overlap with another board chip
      const r1 = el.getBoundingClientRect();
      const c1x = r1.left + r1.width / 2;
      const c1y = r1.top + r1.height / 2;
      let target = null;
      for (const other of boardChips) {
        if (other === chip) continue;
        const r2 = other.el.getBoundingClientRect();
        const c2x = r2.left + r2.width / 2;
        const c2y = r2.top + r2.height / 2;
        if (Math.hypot(c1x - c2x, c1y - c2y) < 58) {
          target = other;
          break;
        }
      }
      if (target) {
        const result = combineElements(chip, target);
        const mx = (chip.x + target.x) / 2;
        const my = (chip.y + target.y) / 2;
        removeBoardChip(chip);
        removeBoardChip(target);
        const isFirst = !discoveries.some((d) => d.name.toLowerCase() === result.name.toLowerCase());
        if (isFirst) {
          discoveries.push(result);
          saveDiscoveries();
          renderInventory();
          earnedDb += 2;
          addCoins(user.username, 2, { source: 'craft' });
          awardXp(user.username, 8);
          recordWorldPlayed(user.username, 'craft');
          updateChallengeProgress(user.username, 'craft', 1);
          checkAutoBadges(user.username, { coins: getCoins(user.username) });
          submitLeaderboardScore('craft', discoveries.length, user.username, displayName).catch(() => {});
          sfx.checkpoint?.();
          showToast(`✨ NEW DISCOVERY: ${result.icon} ${result.name}! (+2 DB)`);
        } else {
          sfx.coin?.();
        }
        if (hudLast) hudLast.textContent = `${result.icon} ${result.name}`;
        updateHud();
        spawnOnBoard(result, mx, my, true);
      }
    });

    return chip;
  }

  function removeBoardChip(chip) {
    chip.el.remove();
    boardChips = boardChips.filter((c) => c !== chip);
  }

  function renderInventory() {
    if (!invEl) return;
    const q = (searchEl?.value || '').trim().toLowerCase();
    invEl.innerHTML = '';
    discoveries
      .filter((d) => !q || d.name.toLowerCase().includes(q))
      .forEach((d) => {
        const el = makeChipEl(d, false);
        el.onclick = () => {
          const br = board.getBoundingClientRect();
          const rx = br.width * (0.25 + Math.random() * 0.45);
          const ry = br.height * (0.25 + Math.random() * 0.45);
          spawnOnBoard(d, rx, ry, true);
        };
        invEl.appendChild(el);
      });
  }

  searchEl?.addEventListener('input', renderInventory);

  btnClear?.addEventListener('click', () => {
    boardChips.forEach((c) => c.el.remove());
    boardChips = [];
  });

  btnReset?.addEventListener('click', () => {
    discoveries = [...STARTERS];
    saveDiscoveries();
    boardChips.forEach((c) => c.el.remove());
    boardChips = [];
    renderInventory();
    updateHud();
    showToast('↺ Reset to 4 starter elements!');
  });

  renderInventory();
  updateHud();
  // Spawn 2 starters on board to invite immediate combining
  const br = board.getBoundingClientRect();
  spawnOnBoard(STARTERS[0], Math.max(40, br.width * 0.35), Math.max(80, br.height * 0.42));
  spawnOnBoard(STARTERS[1], Math.max(140, br.width * 0.52), Math.max(80, br.height * 0.42));
}
