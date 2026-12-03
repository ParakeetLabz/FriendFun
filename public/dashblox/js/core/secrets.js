// DashBlox Glitch Codex — Unified Easter Egg, Fourth-Wall & Delight Engine
// Inspired by gaming's greatest secrets: Atari Adventure (1979), Contra (1986),
// Metal Gear Solid (Psycho Mantis), Diablo II (Cow Level), Zelda (Chris Houlihan Room),
// Eternal Darkness, Portal (Dev Commentary), and Shadow of the Colossus.

import { sfx, hapticPattern, getEffectiveGain } from './audio.js';
import {
  getSession, addCoins, awardXp, unlockBadge,
  getCoins, getXp, getLevelInfo, getLastWorld,
} from '../auth.js';

const STORAGE_PREFIX = 'bv_secrets_';
const KONAMI_SEQ = ['ArrowUp', 'ArrowUp', 'ArrowDown', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ArrowLeft', 'ArrowRight', 'b', 'a'];

export const SECRETS_REGISTRY = [
  {
    id: 'konami_overdrive',
    name: 'The 1986 Protocol',
    icon: '🕹️',
    category: 'Input Ritual',
    inspiration: 'Contra / Gradius (1986)',
    hint: 'Up, Up, Down, Down... you know the rest.',
    rewardCoins: 77,
    rewardXp: 50,
    badgeId: 'secret_konami',
  },
  {
    id: 'warren_pixel',
    name: "Robinett's 1-Pixel Signature",
    icon: '✨',
    category: 'Hidden Room',
    inspiration: 'Atari Adventure (1979)',
    hint: 'Type the surname of the programmer who hid the first Easter egg—or find the 1px dot in this Codex.',
    rewardCoins: 50,
    rewardXp: 40,
    badgeId: null,
  },
  {
    id: 'cow_level',
    name: 'There Is No Cow Level',
    icon: '🐄',
    category: 'Urban Legend',
    inspiration: 'Diablo II (2000)',
    hint: 'Type "cowlevel" when nobody is looking.',
    rewardCoins: 60,
    rewardXp: 45,
    badgeId: 'secret_cow',
  },
  {
    id: 'psycho_read',
    name: 'Port 2 Mind Reader',
    icon: '🔮',
    category: 'Fourth-Wall Break',
    inspiration: 'Metal Gear Solid & Eternal Darkness',
    hint: 'Type "mantis" or "glitch" to let the system read your memory card.',
    rewardCoins: 65,
    rewardXp: 50,
    badgeId: 'secret_mantis',
  },
  {
    id: 'void_walker',
    name: 'The Chris Houlihan Void',
    icon: '🧱',
    category: 'Boundary Break',
    inspiration: 'Zelda: A Link to the Past (1991)',
    hint: 'Visit a world that does not exist (404) and knock on the floating voxel 5 times.',
    rewardCoins: 100,
    rewardXp: 75,
    badgeId: 'secret_void',
  },
  {
    id: 'console_hacker',
    name: 'Backstage Pass (0x1979)',
    icon: '💻',
    category: 'Developer Backstage',
    inspiration: 'Portal Dev Commentary & Doom II',
    hint: 'Open your browser DevTools Console and follow the white rabbit.',
    rewardCoins: 80,
    rewardXp: 60,
    badgeId: null,
  },
  {
    id: 'night_owl',
    name: 'The Witching Hour',
    icon: '🦉',
    category: 'Real-Time Clock',
    inspiration: 'MGS3 (The End) & Arkham City',
    hint: 'Explore DashBlox between midnight and 4:59 AM local time (or whisper "nightowl").',
    rewardCoins: 55,
    rewardXp: 40,
    badgeId: null,
  },
  {
    id: 'seven_taps',
    name: 'Developer Mode (7 Taps)',
    icon: '⚙️',
    category: 'Tactile Micro-Delight',
    inspiration: 'The Stanley Parable / Android Easter Egg',
    hint: 'Tap the DashBlox footer brand 7 times to unlock the Glitch Codex.',
    rewardCoins: 40,
    rewardXp: 35,
    badgeId: null,
  },
  {
    id: 'neon_overclock',
    name: 'Grid Overclock',
    icon: '⚡',
    category: 'Cross-World Secret',
    inspiration: 'BioShock Infinite (1999 Mode)',
    hint: 'Enter the Konami Code on the Neon Pulse Runner title screen.',
    rewardCoins: 90,
    rewardXp: 65,
    badgeId: null,
  },
  {
    id: 'chat_matrix',
    name: 'Follow the White Rabbit',
    icon: '🐇',
    category: 'ARG / Command',
    inspiration: 'The Matrix & Portal ARG',
    hint: 'Try a secret slash command like /matrix or /roll inside DashBlox Chat.',
    rewardCoins: 65,
    rewardXp: 50,
    badgeId: null,
  },
  {
    id: 'oregon_secret',
    name: 'The Ghost Wagon',
    icon: '🐂',
    category: 'Urban Legend',
    inspiration: 'Oregon Trail & GTA Bigfoot',
    hint: 'Whisper "dysentery" on the Oregon Trail for a cheeky surprise.',
    rewardCoins: 75,
    rewardXp: 55,
    badgeId: null,
  },
  {
    id: 'changelog_cipher',
    name: 'The Redacted Patch Note',
    icon: '📜',
    category: 'ARG Breadcrumb',
    inspiration: 'Portal 2 SSTV & Gravity Falls',
    hint: 'Scroll to the very bottom of the Changelog and inspect the redacted v0.0.1 entry.',
    rewardCoins: 60,
    rewardXp: 45,
    badgeId: null,
  },
  {
    id: 'grandma_cookies',
    name: "Grandma's Secret Cookie Tin",
    icon: '🍪',
    category: 'Stealth / Speedrun',
    inspiration: 'MGS Stealth & Speedrun Secrets',
    hint: "Escape Grandma's House with 60+ seconds left—or whisper \"cookies\" while sneaking.",
    rewardCoins: 85,
    rewardXp: 60,
    badgeId: null,
  },
  {
    id: 'do_not_press',
    name: 'Do Not Press',
    icon: '🔴',
    category: 'Fourth-Wall Prank',
    inspiration: 'The Stanley Parable',
    hint: 'Find the tiny innocent red button in the Hub corner and disobey it 5 times.',
    rewardCoins: 75,
    rewardXp: 50,
    badgeId: null,
  },
  {
    id: 'rubber_duck',
    name: 'Rubber Duck Debugger',
    icon: '🦆',
    category: 'Cursor Toy',
    inspiration: 'Programmer Folklore',
    hint: 'Type "quack" anywhere to summon a squeaky debugging companion.',
    rewardCoins: 45,
    rewardXp: 35,
    badgeId: null,
  },
  {
    id: 'over_9000',
    name: "IT'S OVER 9000!",
    icon: '💥',
    category: 'Milestone Surprise',
    inspiration: 'DBZ Scouter Meme',
    hint: 'Hold 9,000+ DashBitz at once (or type "over9000" to test your scouter).',
    rewardCoins: 90,
    rewardXp: 60,
    badgeId: null,
  },
  {
    id: 'barrel_roll',
    name: 'Do a Barrel Roll!',
    icon: '🌀',
    category: 'Screen Trick',
    inspiration: 'Star Fox 64 (1997)',
    hint: 'Type "barrelroll" to spin the entire DashBlox universe 360 degrees.',
    rewardCoins: 50,
    rewardXp: 40,
    badgeId: null,
  },
  {
    id: 'loot_goblin',
    name: 'Dashling the Loot Goblin',
    icon: '👺',
    category: 'Rare Mascot',
    inspiration: 'Golden Axe & Undertale',
    hint: 'Catch the tiny Dashling mascot when he scurries across the screen (or type "goblin").',
    rewardCoins: 150,
    rewardXp: 100,
    badgeId: null,
  },
  {
    id: 'black_market',
    name: 'The Glitch Black Market',
    icon: '🕶️',
    category: 'Secret Shop',
    inspiration: 'Undertale Temmie Shop & Spelunky',
    hint: 'Tap your DashBitz balance 10 times (or type "blackmarket") to meet the Shady Vendor.',
    rewardCoins: 50,
    rewardXp: 40,
    badgeId: null,
  },
  {
    id: 'winter_wonderland',
    name: 'Christmas Snow Mode',
    icon: '❄️',
    category: 'Seasonal Magic',
    inspiration: 'Animal Crossing & Holiday Events',
    hint: 'Visit in December or type "snow" / "xmas" to summon festive snowfall.',
    rewardCoins: 60,
    rewardXp: 45,
    badgeId: null,
  },
  {
    id: 'dev_commentary',
    name: 'Architect Commentary Mode',
    icon: '🎙️',
    category: 'Developer Backstage',
    inspiration: 'Portal 2 Dev Commentary',
    hint: 'Enable Commentary Mode in the Glitch Codex and click any floating 💬 node on a world card.',
    rewardCoins: 65,
    rewardXp: 50,
    badgeId: null,
  },
  {
    id: 'pacman_256',
    name: 'The 256 Kill Screen',
    icon: '🟡',
    category: 'Arcade Homage',
    inspiration: 'Pac-Man Level 256 (1980)',
    hint: 'Type "256" or "waka" inside DashBlox Pac-Man.',
    rewardCoins: 75,
    rewardXp: 55,
    badgeId: null,
  },
  {
    id: 'ruins_colossus',
    name: 'The Dormin Relic',
    icon: '🗿',
    category: 'Mastery Relic',
    inspiration: 'Shadow of the Colossus',
    hint: 'Collect 3+ relics in a single Skyfall Ruins run—or whisper "colossus".',
    rewardCoins: 85,
    rewardXp: 60,
    badgeId: null,
  },
  {
    id: 'brawl_iddqd',
    name: 'IDDQD: Golden Eyes',
    icon: '😈',
    category: 'Retro Cheat',
    inspiration: 'Doom (1993)',
    hint: 'Type the classic Doom god-mode code "iddqd" inside Monster Brawl.',
    rewardCoins: 66,
    rewardXp: 50,
    badgeId: null,
  },
  {
    id: 'tycoon_stonks',
    name: 'Sky-Forge Stonks',
    icon: '📈',
    category: 'Tycoon Secret',
    inspiration: 'Stonks Meme',
    hint: 'Type "stonks" inside Sky-Forge Tycoon for an instant market surge.',
    rewardCoins: 88,
    rewardXp: 60,
    badgeId: null,
  },
  {
    id: 'uno_reverse',
    name: 'Uno Reverse!',
    icon: '🔄',
    category: 'Card Trick',
    inspiration: 'UNO Reverse Meme',
    hint: 'Type "reverse" inside UNO Blitz MP to flip the table.',
    rewardCoins: 65,
    rewardXp: 45,
    badgeId: null,
  },
  {
    id: 'codex_master',
    name: "The Architect's Vault",
    icon: '🗝️',
    category: 'Meta-Mastery',
    inspiration: 'Shadow of the Colossus (79 Relics)',
    hint: 'Discover any 5 secrets in the Glitch Codex to open the final vault.',
    rewardCoins: 250,
    rewardXp: 150,
    badgeId: 'secret_architect',
  },
  {
    id: 'mac_1984',
    name: 'Welcome to Macintosh (1984)',
    icon: '🖥️',
    category: 'Retro Tribute',
    inspiration: 'Apple Macintosh 128K (1984)',
    hint: 'Activate Classic Mac Mode or type "1984" / "macintosh" anywhere in the Hub.',
    rewardCoins: 84,
    rewardXp: 60,
    badgeId: 'mac_pioneer',
  },
  {
    id: 'clarus_moof',
    name: 'Clarus the Dogcow (Moof!)',
    icon: '🐶',
    category: 'Retro Tribute',
    inspiration: 'Apple LaserWriter Page Setup (1986)',
    hint: 'Open Page Setup in the Apple Menu (or type "moof") to meet Clarus.',
    rewardCoins: 64,
    rewardXp: 50,
    badgeId: 'dogcow_moof',
  },
  {
    id: 'sad_mac_gag',
    name: 'Chimes of Doom (0F0003)',
    icon: '💣',
    category: 'Retro Prank',
    inspiration: 'Macintosh Sad Mac',
    hint: 'Trigger System Bomb Test in the Special menu or type "sadmac".',
    rewardCoins: 50,
    rewardXp: 40,
    badgeId: null,
  },
  {
    id: 'andy_puzzle',
    name: "Hertzfeld's 15-Puzzle",
    icon: '🧩',
    category: 'Desk Accessory',
    inspiration: 'System 1.0 Puzzle DA (1984)',
    hint: 'Solve the 15-tile sliding Puzzle in the Apple Menu Desk Accessories.',
    rewardCoins: 40,
    rewardXp: 35,
    badgeId: null,
  },
];

function escapeHtml(str) {
  return String(str ?? '').replace(/[&<>"']/g, (c) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
  ));
}

function getActiveUsername() {
  const s = getSession();
  return (s && s.username) ? s.username : 'guest';
}

export function getDiscoveredSecrets(username = getActiveUsername()) {
  try {
    const raw = localStorage.getItem(STORAGE_PREFIX + String(username).toLowerCase());
    const arr = JSON.parse(raw || '[]');
    return Array.isArray(arr) ? arr : [];
  } catch {
    return [];
  }
}

function saveDiscoveredSecrets(list, username = getActiveUsername()) {
  try {
    localStorage.setItem(STORAGE_PREFIX + String(username).toLowerCase(), JSON.stringify([...new Set(list)]));
  } catch {}
}

function injectSecretsStyles() {
  if (document.getElementById('db-secrets-style')) return;
  const style = document.createElement('style');
  style.id = 'db-secrets-style';
  style.textContent = `
    @keyframes db-rainbow-shift {
      0% { filter: hue-rotate(0deg) saturate(1.25); }
      50% { filter: hue-rotate(180deg) saturate(1.4); }
      100% { filter: hue-rotate(360deg) saturate(1.25); }
    }
    @keyframes db-glitch-jitter {
      0%, 100% { transform: translate(0, 0); }
      20% { transform: translate(-3px, 2px) skewX(1deg); }
      40% { transform: translate(3px, -2px) skewX(-1deg); }
      60% { transform: translate(-2px, -1px); }
      80% { transform: translate(2px, 2px); }
    }
    @keyframes db-cow-fall {
      0% { transform: translateY(-60px) rotate(0deg); opacity: 1; }
      100% { transform: translateY(110vh) rotate(360deg); opacity: 0.85; }
    }
    @keyframes db-barrel-spin {
      0% { transform: rotate(0deg); }
      100% { transform: rotate(360deg); }
    }
    @keyframes db-goblin-bob {
      0%, 100% { transform: translateY(0px) rotate(-4deg); }
      50% { transform: translateY(-7px) rotate(4deg); }
    }
    body.db-barrel-roll {
      animation: db-barrel-spin 1.1s cubic-bezier(0.22, 1, 0.36, 1) 1;
    }
    body.db-crt-mode::after {
      content: '';
      position: fixed;
      inset: 0;
      z-index: 10025;
      pointer-events: none;
      background: repeating-linear-gradient(
        to bottom,
        rgba(0, 0, 0, 0) 0px,
        rgba(0, 0, 0, 0) 2px,
        rgba(0, 0, 0, 0.22) 3px,
        rgba(0, 0, 0, 0.22) 4px
      );
      box-shadow: inset 0 0 80px rgba(0, 243, 255, 0.14);
    }
    .db-red-btn {
      position: fixed;
      left: 16px;
      bottom: 16px;
      z-index: 9900;
      width: 22px;
      height: 22px;
      border-radius: 50%;
      border: 2px solid rgba(255, 255, 255, 0.45);
      background: radial-gradient(circle at 35% 30%, #ff6b6b, #dc2626 65%, #7f1d1d);
      box-shadow: 0 3px 0 #7f1d1d, 0 0 14px rgba(239, 68, 68, 0.5);
      cursor: pointer;
      transition: transform 0.15s ease, box-shadow 0.15s ease;
    }
    .db-red-btn:hover { transform: scale(1.18); box-shadow: 0 3px 0 #7f1d1d, 0 0 20px rgba(239, 68, 68, 0.85); }
    .db-red-btn:active { transform: translateY(2px) scale(0.96); box-shadow: 0 1px 0 #7f1d1d; }
    .db-goblin-wrap {
      position: fixed;
      bottom: 14px;
      left: -80px;
      z-index: 10035;
      width: 58px;
      height: 58px;
      cursor: pointer;
      user-select: none;
      filter: drop-shadow(0 6px 12px rgba(0, 0, 0, 0.55));
      transition: transform 0.15s ease;
    }
    .db-goblin-wrap:hover { transform: scale(1.16); }
    .db-goblin-svg {
      width: 100%;
      height: 100%;
      animation: db-goblin-bob 0.34s ease-in-out infinite;
    }
    body.db-overdrive {
      animation: db-rainbow-shift 6s linear infinite;
    }
    body.db-sanity-glitch {
      animation: db-glitch-jitter 0.18s steps(2) 8;
    }
    .db-secret-toast-stack {
      position: fixed;
      top: 16px;
      left: 50%;
      transform: translateX(-50%);
      z-index: 10050;
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 8px;
      pointer-events: none;
      width: min(92vw, 440px);
    }
    .db-secret-toast {
      transform: translateY(-14px);
      display: flex;
      align-items: center;
      gap: 12px;
      padding: 12px 18px;
      border-radius: 16px;
      background: linear-gradient(135deg, rgba(15, 23, 42, 0.96), rgba(30, 27, 75, 0.96));
      border: 1.5px solid rgba(250, 204, 21, 0.65);
      box-shadow: 0 12px 36px rgba(0, 0, 0, 0.55), 0 0 24px rgba(250, 204, 21, 0.28);
      color: #f8fafc;
      font-family: 'Plus Jakarta Sans', system-ui, sans-serif;
      width: 100%;
      opacity: 0;
      transition: transform 0.35s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.35s ease;
      pointer-events: auto;
      cursor: pointer;
    }
    .db-secret-toast.show {
      opacity: 1;
      transform: translateY(0);
    }
    .db-secret-toast-ico {
      font-size: 1.65rem;
      line-height: 1;
    }
    .db-secret-toast-title {
      font-weight: 800;
      font-size: 0.92rem;
      letter-spacing: 0.03em;
      color: #fde047;
    }
    .db-secret-toast-sub {
      font-size: 0.8rem;
      color: #cbd5e1;
      margin-top: 2px;
    }
    .db-codex-backdrop {
      position: fixed;
      inset: 0;
      z-index: 10040;
      background: rgba(5, 8, 22, 0.78);
      backdrop-filter: blur(10px);
      display: grid;
      place-items: center;
      padding: 20px;
    }
    .db-codex-modal {
      position: relative;
      width: min(760px, 100%);
      max-height: 86vh;
      overflow-y: auto;
      border-radius: 22px;
      padding: 26px 24px;
      background: linear-gradient(160deg, rgba(15, 23, 42, 0.98), rgba(17, 24, 39, 0.96));
      border: 1.5px solid rgba(56, 189, 248, 0.45);
      box-shadow: 0 24px 60px rgba(0, 0, 0, 0.65), 0 0 40px rgba(56, 189, 248, 0.16);
      color: #f8fafc;
      font-family: 'Plus Jakarta Sans', system-ui, sans-serif;
    }
    .db-codex-header {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 12px;
      margin-bottom: 18px;
    }
    .db-codex-title {
      font-family: 'Space Grotesk', system-ui, sans-serif;
      font-size: 1.45rem;
      font-weight: 800;
      background: linear-gradient(90deg, #38bdf8, #fde047, #f472b6);
      -webkit-background-clip: text;
      background-clip: text;
      color: transparent;
    }
    .db-codex-grid {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(220px, 1fr));
      gap: 12px;
    }
    .db-codex-card {
      padding: 13px 14px;
      border-radius: 14px;
      background: rgba(30, 41, 59, 0.65);
      border: 1px solid rgba(148, 163, 184, 0.22);
    }
    .db-codex-card.unlocked {
      border-color: rgba(250, 204, 21, 0.55);
      background: linear-gradient(145deg, rgba(30, 41, 59, 0.85), rgba(49, 46, 129, 0.5));
    }
    .db-codex-card-top {
      display: flex;
      align-items: center;
      gap: 8px;
      font-weight: 700;
      font-size: 0.92rem;
    }
    .db-codex-meta {
      font-size: 0.72rem;
      color: #94a3b8;
      margin-top: 4px;
    }
    .db-codex-hint {
      font-size: 0.78rem;
      color: #cbd5e1;
      margin-top: 7px;
      line-height: 1.38;
    }
    .db-codex-dot {
      position: absolute;
      bottom: 10px;
      right: 10px;
      width: 6px;
      height: 6px;
      border-radius: 50%;
      background: rgba(250, 204, 21, 0.35);
      cursor: pointer;
      border: none;
      padding: 0;
    }
    .db-codex-dot:hover {
      background: #fde047;
      box-shadow: 0 0 8px #fde047;
    }
  `;
  document.head.appendChild(style);
}

function playSecretChime() {
  try {
    if (sfx && typeof sfx.win === 'function') sfx.win();
    hapticPattern([25, 40, 25, 60]);
  } catch {}
}

export function showSecretToast(title, sub, icon = '✨') {
  injectSecretsStyles();
  let stack = document.getElementById('db-secret-toast-stack');
  if (!stack) {
    stack = document.createElement('div');
    stack.id = 'db-secret-toast-stack';
    stack.className = 'db-secret-toast-stack';
    document.body.appendChild(stack);
  }
  while (stack.children.length >= 3) {
    stack.firstElementChild?.remove();
  }
  const el = document.createElement('div');
  el.className = 'db-secret-toast';
  el.innerHTML = `
    <div class="db-secret-toast-ico">${escapeHtml(icon)}</div>
    <div>
      <div class="db-secret-toast-title">${escapeHtml(title)}</div>
      <div class="db-secret-toast-sub">${escapeHtml(sub)}</div>
    </div>
  `;
  el.addEventListener('click', () => el.remove());
  stack.appendChild(el);
  requestAnimationFrame(() => el.classList.add('show'));
  setTimeout(() => {
    el.classList.remove('show');
    setTimeout(() => el.remove(), 380);
  }, 4600);
}

export function discoverSecret(secretId, { onReward } = {}) {
  const def = SECRETS_REGISTRY.find((s) => s.id === secretId);
  if (!def) return { newlyDiscovered: false, secret: null };

  const username = getActiveUsername();
  const discovered = getDiscoveredSecrets(username);
  const already = discovered.includes(secretId);

  if (!already) {
    const next = [...discovered, secretId];
    saveDiscoveredSecrets(next, username);

    const session = getSession();
    if (session && session.username) {
      if (def.rewardCoins > 0) addCoins(session.username, def.rewardCoins);
      if (def.rewardXp > 0) awardXp(session.username, def.rewardXp);
      if (def.badgeId) unlockBadge(session.username, def.badgeId);
    }

    playSecretChime();
    const rewardText = def.rewardCoins ? `+${def.rewardCoins} DashBitz · +${def.rewardXp} XP` : 'Secret Unlocked!';
    showSecretToast(`SECRET FOUND: ${def.name}`, `${rewardText} (${def.inspiration})`, def.icon);

    if (typeof onReward === 'function') {
      try { onReward(def); } catch {}
    }

    // Meta-secret check: Shadow of the Colossus / Phantom Program style
    const nonMetaCount = next.filter((id) => id !== 'codex_master').length;
    if (secretId !== 'codex_master' && nonMetaCount >= 5 && !next.includes('codex_master')) {
      setTimeout(() => discoverSecret('codex_master', { onReward }), 1200);
    }
    return { newlyDiscovered: true, secret: def };
  }

  return { newlyDiscovered: false, secret: def };
}

function triggerKonamiEffect(opts) {
  document.body.classList.toggle('db-overdrive');
  const active = document.body.classList.contains('db-overdrive');
  const res = discoverSecret('konami_overdrive', opts);
  if (!res.newlyDiscovered) {
    playSecretChime();
    showSecretToast(
      active ? '1986 PROTOCOL: OVERDRIVE ON' : '1986 PROTOCOL: OVERDRIVE OFF',
      'Konami Code toggled Rainbow Hyper-Mode.',
      '🕹️'
    );
  }
}

function triggerRobinettTribute(opts) {
  discoverSecret('warren_pixel', opts);
  showSecretToast(
    'CREATED BY WARREN ROBINETT (1979)',
    'You found the 1-pixel secret chamber. Respect the classics.',
    '✨'
  );
}

function triggerCowLevel(opts) {
  injectSecretsStyles();
  discoverSecret('cow_level', opts);
  for (let i = 0; i < 18; i++) {
    const cow = document.createElement('div');
    cow.textContent = '🐄';
    cow.style.cssText = `
      position: fixed;
      left: ${Math.random() * 94}vw;
      top: -40px;
      font-size: ${24 + Math.random() * 26}px;
      z-index: 10030;
      pointer-events: none;
      animation: db-cow-fall ${2.2 + Math.random() * 1.8}s linear ${Math.random() * 0.6}s forwards;
    `;
    document.body.appendChild(cow);
    setTimeout(() => cow.remove(), 4800);
  }
}

function triggerPsychoMantis(opts) {
  injectSecretsStyles();
  document.body.classList.add('db-sanity-glitch');
  setTimeout(() => document.body.classList.remove('db-sanity-glitch'), 1500);

  const session = getSession();
  const uname = session?.username || 'Traveler';
  const coins = session?.username ? getCoins(session.username) : 0;
  const lvl = session?.username ? getLevelInfo(getXp(session.username)).level : 1;
  const lastWorld = session?.username ? getLastWorld(session.username) : null;
  const hour = new Date().getHours();
  const timeNote = hour >= 22 || hour < 5 ? 'burning the midnight oil' : 'exploring the grid';

  discoverSecret('psycho_read', opts);
  showSecretToast(
    `PSYCHO BOT READS YOUR MEMORY CARD...`,
    `"${uname}, Level ${lvl}, ${coins.toLocaleString()} DashBitz... ${lastWorld ? `I see you like ${lastWorld}... ` : ''}and you are ${timeNote}."`,
    '🔮'
  );
}

function playQuackSound() {
  try {
    const gainVal = getEffectiveGain(0.08);
    if (gainVal <= 0) return;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const c = window.__dbQuackCtx || (window.__dbQuackCtx = new AudioCtx());
    if (c.state === 'suspended') c.resume().catch(() => {});
    const t = c.currentTime;
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(520, t);
    o.frequency.exponentialRampToValueAtTime(340, t + 0.09);
    g.gain.setValueAtTime(gainVal, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.11);
    o.connect(g).connect(c.destination);
    o.start(t);
    o.stop(t + 0.12);
  } catch {}
}

function triggerBarrelRoll(opts) {
  injectSecretsStyles();
  document.body.classList.remove('db-barrel-roll');
  void document.body.offsetWidth;
  document.body.classList.add('db-barrel-roll');
  setTimeout(() => document.body.classList.remove('db-barrel-roll'), 1150);
  discoverSecret('barrel_roll', opts);
  showSecretToast('DO A BARREL ROLL!', 'Peppy Hare approves.', '🌀');
}

function triggerRubberDuck(opts) {
  discoverSecret('rubber_duck', opts);
  if (document.getElementById('db-rubber-duck')) return;
  const duck = document.createElement('div');
  duck.id = 'db-rubber-duck';
  duck.textContent = '🦆';
  duck.style.cssText = 'position:fixed;left:50vw;top:50vh;font-size:32px;z-index:10045;pointer-events:none;transition:transform 0.08s ease;filter:drop-shadow(0 6px 10px rgba(0,0,0,0.45));';
  document.body.appendChild(duck);

  let tx = window.innerWidth / 2;
  let ty = window.innerHeight / 2;
  let cx = tx;
  let cy = ty;
  let active = true;

  const onMove = (e) => { tx = e.clientX + 14; ty = e.clientY + 14; };
  const onClick = () => {
    playQuackSound();
    duck.style.transform = 'scale(1.35) rotate(-14deg)';
    setTimeout(() => { if (active) duck.style.transform = 'scale(1) rotate(0deg)'; }, 120);
  };
  window.addEventListener('mousemove', onMove);
  window.addEventListener('click', onClick);

  const follow = () => {
    if (!active) return;
    cx += (tx - cx) * 0.14;
    cy += (ty - cy) * 0.14;
    duck.style.left = `${cx}px`;
    duck.style.top = `${cy}px`;
    requestAnimationFrame(follow);
  };
  requestAnimationFrame(follow);

  showSecretToast('QUACK! RUBBER DUCK DEPLOYED', 'Click anywhere to squeak for 20 seconds!', '🦆');
  setTimeout(() => {
    active = false;
    window.removeEventListener('mousemove', onMove);
    window.removeEventListener('click', onClick);
    duck.remove();
  }, 20000);
}

function triggerOver9000(opts) {
  injectSecretsStyles();
  document.body.classList.add('db-sanity-glitch');
  setTimeout(() => document.body.classList.remove('db-sanity-glitch'), 1200);
  discoverSecret('over_9000', opts);
  showSecretToast("IT'S OVER 9000!!", 'Your DashBitz power level just shattered the scouter!', '💥');
}

export function spawnLootGoblin(opts = {}) {
  injectSecretsStyles();
  if (document.getElementById('db-loot-goblin')) return;

  const wrap = document.createElement('div');
  wrap.id = 'db-loot-goblin';
  wrap.className = 'db-goblin-wrap';
  wrap.title = 'Catch Dashling!';
  wrap.innerHTML = `
    <svg class="db-goblin-svg" viewBox="0 0 64 64" aria-hidden="true">
      <!-- Gleaming DashBitz Gem Held Aloft -->
      <polygon points="32,2 42,12 32,22 22,12" fill="#38bdf8" stroke="#fef08a" stroke-width="2"/>
      <!-- Pointy Ears -->
      <polygon points="14,28 4,22 14,35" fill="#22c55e" stroke="#0f172a" stroke-width="2"/>
      <polygon points="50,28 60,22 50,35" fill="#22c55e" stroke="#0f172a" stroke-width="2"/>
      <!-- Cute Hooded Head -->
      <rect x="16" y="20" width="32" height="24" rx="8" fill="#16a34a" stroke="#0f172a" stroke-width="2.5"/>
      <!-- Face -->
      <rect x="20" y="25" width="24" height="15" rx="5" fill="#86efac"/>
      <!-- Bright Eyes -->
      <circle cx="27" cy="32" r="3" fill="#0f172a"/>
      <circle cx="37" cy="32" r="3" fill="#0f172a"/>
      <circle cx="28" cy="31" r="1" fill="#ffffff"/>
      <circle cx="38" cy="31" r="1" fill="#ffffff"/>
      <!-- Cheeky Grin -->
      <path d="M27 37 Q32 40 37 37" fill="none" stroke="#0f172a" stroke-width="2" stroke-linecap="round"/>
      <!-- Little Backpack / Boots -->
      <rect x="22" y="44" width="20" height="12" rx="4" fill="#1e293b" stroke="#0f172a" stroke-width="2"/>
      <rect x="23" y="54" width="7" height="6" rx="2" fill="#facc15"/>
      <rect x="34" y="54" width="7" height="6" rx="2" fill="#facc15"/>
    </svg>
  `;
  document.body.appendChild(wrap);

  let x = -70;
  let caught = false;
  const speed = 3.2;

  wrap.addEventListener('click', () => {
    if (caught) return;
    caught = true;
    wrap.remove();
    const res = discoverSecret('loot_goblin', opts);
    if (!res.newlyDiscovered) {
      const session = getSession();
      if (session?.username) {
        addCoins(session.username, 25);
        if (typeof opts.onReward === 'function') opts.onReward();
      }
      playSecretChime();
      showSecretToast('CAUGHT DASHLING!', '+25 bonus DashBitz pocketed!', '👺');
    }
  });

  const run = () => {
    if (caught) return;
    x += speed;
    wrap.style.left = `${x}px`;
    if (x > window.innerWidth + 80) {
      wrap.remove();
      return;
    }
    requestAnimationFrame(run);
  };
  requestAnimationFrame(run);
}

let snowState = { active: false, raf: 0, canvas: null, onResize: null };
export function toggleSnowMode(forceState = null, opts = {}) {
  const next = forceState === null ? !snowState.active : !!forceState;
  if (next === snowState.active) return next;
  snowState.active = next;
  try { localStorage.setItem('db_snow_mode', next ? '1' : '0'); } catch {}

  if (!next) {
    cancelAnimationFrame(snowState.raf);
    if (snowState.onResize) {
      window.removeEventListener('resize', snowState.onResize);
      snowState.onResize = null;
    }
    snowState.canvas?.remove();
    snowState.canvas = null;
    return false;
  }

  const canvas = document.createElement('canvas');
  canvas.id = 'db-snow-canvas';
  canvas.style.cssText = 'position:fixed;inset:0;width:100vw;height:100vh;pointer-events:none;z-index:10010;';
  document.body.appendChild(canvas);
  snowState.canvas = canvas;
  const c2d = canvas.getContext('2d');

  const resize = () => {
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
  };
  resize();
  snowState.onResize = resize;
  window.addEventListener('resize', resize);

  const flakes = Array.from({ length: 75 }, () => ({
    x: Math.random() * canvas.width,
    y: Math.random() * canvas.height,
    r: 1.5 + Math.random() * 3.2,
    vy: 0.7 + Math.random() * 1.4,
    phase: Math.random() * Math.PI * 2,
  }));

  const draw = () => {
    if (!snowState.active) {
      window.removeEventListener('resize', resize);
      return;
    }
    c2d.clearRect(0, 0, canvas.width, canvas.height);
    c2d.fillStyle = 'rgba(240, 249, 255, 0.85)';
    for (const f of flakes) {
      f.phase += 0.02;
      f.y += f.vy;
      f.x += Math.sin(f.phase) * 0.65;
      if (f.y > canvas.height + 6) { f.y = -6; f.x = Math.random() * canvas.width; }
      if (f.x > canvas.width + 6) f.x = -6;
      if (f.x < -6) f.x = canvas.width + 6;
      c2d.beginPath();
      c2d.arc(f.x, f.y, f.r, 0, Math.PI * 2);
      c2d.fill();
    }
    snowState.raf = requestAnimationFrame(draw);
  };
  snowState.raf = requestAnimationFrame(draw);
  discoverSecret('winter_wonderland', opts);
  return true;
}

const BLACK_MARKET_ITEMS = [
  { id: 'bm_pet_rock', name: 'Pet Rock', icon: '🪨', price: 1, desc: 'Does literally nothing. +0.0001% emotional support.' },
  { id: 'bm_rubber_chicken', name: 'Rubber Chicken Blade', icon: '🐔', price: 420, desc: 'Squeaks menacingly. Click to test its battle cry.' },
  { id: 'bm_crt_visor', name: '1979 CRT Scanlines', icon: '📺', price: 197, desc: 'Toggles authentic retro arcade scanlines across DashBlox!' },
];

export function openBlackMarket(opts = {}) {
  injectSecretsStyles();
  discoverSecret('black_market', opts);
  const existing = document.getElementById('db-bm-backdrop');
  if (existing) { existing.remove(); return; }

  const session = getSession();
  const uname = session?.username || 'guest';
  const storageKey = 'bv_blackmarket_' + String(uname).toLowerCase();
  const getOwned = () => {
    try { return JSON.parse(localStorage.getItem(storageKey) || '[]'); } catch { return []; }
  };

  const backdrop = document.createElement('div');
  backdrop.id = 'db-bm-backdrop';
  backdrop.className = 'db-codex-backdrop';
  backdrop.addEventListener('click', (e) => { if (e.target === backdrop) backdrop.remove(); });

  const modal = document.createElement('div');
  modal.className = 'db-codex-modal';
  modal.style.maxWidth = '540px';

  const renderBM = () => {
    const owned = new Set(getOwned());
    const coins = session?.username ? getCoins(session.username) : 0;
    modal.innerHTML = `
      <div class="db-codex-header">
        <div>
          <div class="db-codex-title">🕶️ GLITCH BLACK MARKET</div>
          <div style="font-size:0.84rem;color:#94a3b8;margin-top:4px;">"Psst... keep it quiet. Balance: <strong style="color:#fde047;">${coins.toLocaleString()} DB</strong>"</div>
        </div>
        <button type="button" id="db-bm-close" style="background:rgba(255,255,255,0.1);border:1px solid rgba(255,255,255,0.2);color:#fff;border-radius:10px;padding:6px 12px;cursor:pointer;font-weight:700;">✕</button>
      </div>
      <div style="display:flex;flex-direction:column;gap:10px;">
        ${BLACK_MARKET_ITEMS.map((item) => {
          const isOwned = owned.has(item.id);
          return `
            <div class="db-codex-card ${isOwned ? 'unlocked' : ''}" style="display:flex;justify-content:space-between;align-items:center;gap:12px;">
              <div>
                <div class="db-codex-card-top"><span>${item.icon}</span><span>${escapeHtml(item.name)}</span></div>
                <div class="db-codex-hint" style="margin-top:4px;">${escapeHtml(item.desc)}</div>
              </div>
              <button type="button" data-bm-id="${item.id}" style="flex-shrink:0;padding:8px 14px;border-radius:10px;border:1px solid rgba(250,204,21,0.5);background:${isOwned ? 'rgba(34,197,94,0.2)' : 'rgba(250,204,21,0.18)'};color:#fff;font-weight:700;cursor:pointer;">
                ${isOwned ? (item.id === 'bm_crt_visor' ? 'Toggle CRT' : item.id === 'bm_rubber_chicken' ? 'Squeak!' : 'Owned ✓') : `${item.price} DB`}
              </button>
            </div>
          `;
        }).join('')}
      </div>
    `;
    modal.querySelector('#db-bm-close')?.addEventListener('click', () => backdrop.remove());
    modal.querySelectorAll('[data-bm-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-bm-id');
        const item = BLACK_MARKET_ITEMS.find((x) => x.id === id);
        if (!item) return;
        const curOwned = getOwned();
        if (curOwned.includes(id)) {
          if (id === 'bm_crt_visor') document.body.classList.toggle('db-crt-mode');
          if (id === 'bm_rubber_chicken') playQuackSound();
          return;
        }
        if (!session?.username || getCoins(session.username) < item.price) {
          showSecretToast('NOT ENOUGH DASHBITZ', `You need ${item.price} DashBitz for ${item.name}.`, '🕶️');
          return;
        }
        addCoins(session.username, -item.price);
        try {
          localStorage.setItem(storageKey, JSON.stringify([...curOwned, id]));
        } catch { /* storage blocked / quota exceeded */ }
        playSecretChime();
        if (id === 'bm_crt_visor') document.body.classList.add('db-crt-mode');
        if (id === 'bm_rubber_chicken') playQuackSound();
        if (typeof opts.onReward === 'function') opts.onReward();
        showSecretToast('CONTRABAND ACQUIRED', `Bought ${item.name}!`, item.icon);
        renderBM();
      });
    });
  };

  renderBM();
  backdrop.appendChild(modal);
  document.body.appendChild(backdrop);
}

const COMMENTARY_NOTES = {
  'play.html': 'Mega Obby was the very first 3D DashBlox world—its lava bridges inspired half the Marketplace weapons.',
  'ruins.html': 'Skyfall Ruins uses procedural floating islands and an arena combo system inspired by classic roguelikes.',
  'grandma.html': "Grandma's AI pathing actually listens for decoy tosses—and yes, she's faster when she spots you!",
  'oregon.html': 'The pixelated frontier canvas renders at 240px wide for authentic 1980s Apple II crunch.',
  'pacman.html': 'Uses corner-buffered steering so turning into maze corridors feels effortless even at high speed.',
  'brawl.html': 'Monster Brawl mixes Vampire Survivors-style kiting with live trivia power-up drafts.',
  'tycoon.html': 'Sky-Forge Tycoon tracks conveyor physics and fusion upgrades in real time across the sky-deck.',
};

let commentaryActive = false;
export function toggleCommentaryMode(opts = {}) {
  commentaryActive = !commentaryActive;
  document.querySelectorAll('.db-commentary-node').forEach((n) => n.remove());
  if (!commentaryActive) {
    showSecretToast('COMMENTARY MODE: OFF', 'Developer nodes hidden.', '🎙️');
    return false;
  }

  const cards = [...document.querySelectorAll('.exp-card, .game-card')];
  let attached = 0;
  for (const card of cards) {
    const link = card.matches('a') ? card : card.querySelector('a[href]');
    const href = (link?.getAttribute('href') || '').split('?')[0].split('#')[0];
    const title = card.querySelector('h3, h4, .exp-title')?.textContent?.trim() || 'DashBlox World';
    const note = COMMENTARY_NOTES[href] || `${title} was crafted for instant browser play with zero installs—built to run right in your tab!`;

    if (getComputedStyle(card).position === 'static') card.style.position = 'relative';
    const node = document.createElement('button');
    node.type = 'button';
    node.className = 'db-commentary-node';
    node.textContent = '💬';
    node.title = `Architect Commentary: ${title}`;
    node.style.cssText = 'position:absolute;top:10px;right:10px;z-index:20;width:30px;height:30px;border-radius:50%;border:1.5px solid #fde047;background:rgba(15,23,42,0.92);color:#fde047;cursor:pointer;display:grid;place-items:center;font-size:0.9rem;box-shadow:0 0 14px rgba(250,204,21,0.45);';
    node.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      playSecretChime();
      discoverSecret('dev_commentary', opts);
      showSecretToast(`🎙️ ${title.toUpperCase()}`, note, '💬');
    });
    card.appendChild(node);
    attached++;
  }
  showSecretToast('COMMENTARY MODE: ON', `Attached ${attached} backstage dev nodes to world cards!`, '🎙️');
  return true;
}

export function mountDoNotPressButton(opts = {}) {
  injectSecretsStyles();
  if (document.getElementById('db-do-not-press')) return;
  const btn = document.createElement('button');
  btn.id = 'db-do-not-press';
  btn.type = 'button';
  btn.className = 'db-red-btn';
  btn.title = 'DO NOT PRESS';
  btn.setAttribute('aria-label', 'Do Not Press');

  let presses = 0;
  const quips = [
    'Please do not press that.',
    'Seriously, stop pressing the red button.',
    'You are loosening the Hub gravity bolts...',
    'One more tap and I am NOT responsible for the physics!',
  ];
  btn.addEventListener('click', () => {
    presses++;
    if (presses < 5) {
      showSecretToast('⚠️ SYSTEM WARNING', quips[presses - 1], '🔴');
      return;
    }
    presses = 0;
    discoverSecret('do_not_press', opts);
    showSecretToast('ZERO-GRAVITY BREACH!', 'Look what you did to the cards!!', '🔴');
    const cards = [...document.querySelectorAll('.game-card, .exp-card, .hub-section, .glass')].slice(0, 28);
    cards.forEach((c) => {
      c.dataset.prevTr = c.style.transform || '';
      c.style.transition = 'transform 1.2s cubic-bezier(0.22, 1, 0.36, 1)';
      const angle = (Math.random() - 0.5) * 14;
      const dy = (Math.random() - 0.5) * 26;
      c.style.transform = `translateY(${dy}px) rotate(${angle}deg)`;
    });
    setTimeout(() => {
      cards.forEach((c) => {
        c.style.transform = c.dataset.prevTr || '';
      });
    }, 6500);
  });
  document.body.appendChild(btn);
}

export function bindBlackMarketTrigger(element, opts = {}) {
  if (!element) return;
  let taps = 0;
  let timer = null;
  element.style.cursor = 'pointer';
  element.addEventListener('click', () => {
    taps++;
    clearTimeout(timer);
    timer = setTimeout(() => { taps = 0; }, 2400);
    if (taps === 6) {
      showSecretToast('Psst...', '4 more taps to meet the Shady Vendor.', '🕶️');
    } else if (taps >= 10) {
      taps = 0;
      openBlackMarket(opts);
    }
  });
}

export function openGlitchCodex(opts = {}) {
  injectSecretsStyles();
  const existing = document.getElementById('db-codex-backdrop');
  if (existing) { existing.remove(); return; }

  const discovered = new Set(getDiscoveredSecrets());
  const unlockedCount = SECRETS_REGISTRY.filter((s) => discovered.has(s.id)).length;

  const backdrop = document.createElement('div');
  backdrop.id = 'db-codex-backdrop';
  backdrop.className = 'db-codex-backdrop';
  backdrop.addEventListener('click', (e) => {
    if (e.target === backdrop) backdrop.remove();
  });

  const modal = document.createElement('div');
  modal.className = 'db-codex-modal';

  const cardsHtml = SECRETS_REGISTRY.map((s) => {
    const isUnlocked = discovered.has(s.id);
    return `
      <div class="db-codex-card ${isUnlocked ? 'unlocked' : ''}">
        <div class="db-codex-card-top">
          <span>${isUnlocked ? s.icon : '🔒'}</span>
          <span>${isUnlocked ? escapeHtml(s.name) : '??? [Encrypted]'}</span>
        </div>
        <div class="db-codex-meta">${escapeHtml(s.category)} · ${isUnlocked ? escapeHtml(s.inspiration) : 'Classified'}</div>
        <div class="db-codex-hint">${escapeHtml(s.hint)}</div>
      </div>
    `;
  }).join('');

  modal.innerHTML = `
    <div class="db-codex-header">
      <div>
        <div class="db-codex-title">🗝️ THE GLITCH CODEX (${unlockedCount}/${SECRETS_REGISTRY.length})</div>
        <div style="font-size:0.84rem;color:#94a3b8;margin-top:4px;">Hidden rituals, fourth-wall breaks, and tributes across the DashBlox Universe.</div>
      </div>
      <div style="display:flex;gap:8px;align-items:center;">
        <button type="button" id="db-codex-commentary" style="background:rgba(250,204,21,0.16);border:1px solid rgba(250,204,21,0.45);color:#fde047;border-radius:10px;padding:6px 11px;cursor:pointer;font-weight:700;font-size:0.8rem;">🎙️ Commentary</button>
        <button type="button" id="db-codex-snow" style="background:rgba(56,189,248,0.16);border:1px solid rgba(56,189,248,0.45);color:#7dd3fc;border-radius:10px;padding:6px 11px;cursor:pointer;font-weight:700;font-size:0.8rem;">❄️ Snow</button>
        <button type="button" id="db-codex-close" style="background:rgba(255,255,255,0.1);border:1px solid rgba(255,255,255,0.2);color:#fff;border-radius:10px;padding:6px 12px;cursor:pointer;font-weight:700;">✕</button>
      </div>
    </div>
    <div class="db-codex-grid">${cardsHtml}</div>
    <button type="button" class="db-codex-dot" id="db-codex-dot" title="A suspiciously tiny grey pixel..."></button>
  `;

  backdrop.appendChild(modal);
  document.body.appendChild(backdrop);

  modal.querySelector('#db-codex-commentary')?.addEventListener('click', () => {
    toggleCommentaryMode(opts);
    backdrop.remove();
  });
  modal.querySelector('#db-codex-snow')?.addEventListener('click', () => {
    const on = toggleSnowMode(null, opts);
    showSecretToast(on ? 'CHRISTMAS SNOW: ON' : 'CHRISTMAS SNOW: OFF', 'Festive particles toggled.', '❄️');
  });
  modal.querySelector('#db-codex-close')?.addEventListener('click', () => backdrop.remove());
  modal.querySelector('#db-codex-dot')?.addEventListener('click', () => {
    triggerRobinettTribute(opts);
    backdrop.remove();
  });
}

function registerConsoleVault(opts) {
  try {
    if (!window.__dbConsoleGreeted) {
      window.__dbConsoleGreeted = true;
      console.log(
        '%c⚡ DASHBLOX BACKSTAGE TERMINAL %c\nLooking under the hood, Architect? Run %cDASHBLOX_VAULT("0x1979")%c to claim your backstage pass.',
        'background:#0f172a;color:#38bdf8;font-weight:800;padding:6px 10px;border-radius:6px;border:1px solid #38bdf8;',
        'color:#cbd5e1;font-size:12px;',
        'color:#fde047;font-weight:700;',
        'color:#cbd5e1;font-size:12px;'
      );
    }
    window.DASHBLOX_VAULT = (code) => {
      if (String(code).trim().toLowerCase() === '0x1979') {
        const res = discoverSecret('console_hacker', opts);
        return res.newlyDiscovered
          ? 'ACCESS GRANTED: +80 DashBitz awarded. Warren Robinett salutes you.'
          : 'ACCESS GRANTED: Backstage Pass already claimed.';
      }
      return 'ACCESS DENIED. Hint: What year did Atari Adventure ship the first Easter egg? (0xYYYY)';
    };
  } catch {}
}

export function initSecrets(opts = {}) {
  if (window.__dbSecretsInitialized) return;
  window.__dbSecretsInitialized = true;

  // Cross-world sync: check if Neon Pulse Runner unlocked neon_overclock
  try {
    if (localStorage.getItem('db_neon_overclock_unlocked') === '1') {
      discoverSecret('neon_overclock', opts);
    }
  } catch {}

  // Real-time clock secret (00:00 - 04:59 local time)
  const now = new Date();
  const hr = now.getHours();
  if (hr >= 0 && hr < 5) {
    setTimeout(() => discoverSecret('night_owl', opts), 1800);
  }

  // Christmas Snow Mode (auto in December or if toggled on)
  try {
    if (now.getMonth() === 11 || localStorage.getItem('db_snow_mode') === '1') {
      setTimeout(() => toggleSnowMode(true, opts), 600);
    }
  } catch {}

  // Over 9000 DashBitz auto-check
  try {
    const session = getSession();
    if (session?.username && getCoins(session.username) >= 9000) {
      setTimeout(() => triggerOver9000(opts), 2200);
    }
  } catch {}

  // Rare cute Loot Goblin scurry (1-in-12 chance on load)
  if (Math.random() < 0.085) {
    setTimeout(() => spawnLootGoblin(opts), 4500);
  }

  registerConsoleVault(opts);

  let konamiIdx = 0;
  let keyBuffer = '';

  window.addEventListener('keydown', (e) => {
    const tag = (e.target && e.target.tagName) ? e.target.tagName.toLowerCase() : '';
    const isTypingField = tag === 'input' || tag === 'textarea' || tag === 'select' || e.target?.isContentEditable;
    if (isTypingField) return;

    const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    const expected = KONAMI_SEQ[konamiIdx];
    if (k === expected) {
      konamiIdx++;
      if (konamiIdx === KONAMI_SEQ.length) {
        konamiIdx = 0;
        triggerKonamiEffect(opts);
        return;
      }
    } else {
      konamiIdx = (k === KONAMI_SEQ[0]) ? 1 : 0;
    }

    if (e.key === 'Escape') {
      document.getElementById('db-codex-backdrop')?.remove();
      document.getElementById('db-bm-backdrop')?.remove();
      return;
    }

    if (e.key === '?' && e.shiftKey) {
      openGlitchCodex(opts);
      return;
    }

    if (e.key.length === 1 && /[a-z0-9]/i.test(e.key)) {
      keyBuffer = (keyBuffer + e.key.toLowerCase()).slice(-16);
      if (keyBuffer.endsWith('robinett')) {
        keyBuffer = '';
        triggerRobinettTribute(opts);
      } else if (keyBuffer.endsWith('cowlevel')) {
        keyBuffer = '';
        triggerCowLevel(opts);
      } else if (keyBuffer.endsWith('mantis') || keyBuffer.endsWith('glitch')) {
        keyBuffer = '';
        triggerPsychoMantis(opts);
      } else if (keyBuffer.endsWith('nightowl')) {
        keyBuffer = '';
        discoverSecret('night_owl', opts);
      } else if (keyBuffer.endsWith('codex')) {
        keyBuffer = '';
        openGlitchCodex(opts);
      } else if (keyBuffer.endsWith('quack')) {
        keyBuffer = '';
        triggerRubberDuck(opts);
      } else if (keyBuffer.endsWith('barrelroll')) {
        keyBuffer = '';
        triggerBarrelRoll(opts);
      } else if (keyBuffer.endsWith('over9000')) {
        keyBuffer = '';
        triggerOver9000(opts);
      } else if (keyBuffer.endsWith('goblin')) {
        keyBuffer = '';
        spawnLootGoblin(opts);
      } else if (keyBuffer.endsWith('blackmarket')) {
        keyBuffer = '';
        openBlackMarket(opts);
      } else if (keyBuffer.endsWith('snow') || keyBuffer.endsWith('xmas')) {
        keyBuffer = '';
        const on = toggleSnowMode(null, opts);
        showSecretToast(on ? 'CHRISTMAS SNOW: ON' : 'CHRISTMAS SNOW: OFF', 'Let it snow across DashBlox!', '❄️');
      } else if (keyBuffer.endsWith('1984') || keyBuffer.endsWith('macintosh')) {
        keyBuffer = '';
        discoverSecret('mac_1984', opts);
        import('./mac-theme.js').then((m) => m.setMacThemeEnabled(true, { boot: true })).catch(() => {});
      } else if (keyBuffer.endsWith('moof') || keyBuffer.endsWith('clarus')) {
        keyBuffer = '';
        discoverSecret('clarus_moof', opts);
        import('./mac-theme.js').then((m) => m.openDeskAccessory('pagesetup')).catch(() => {});
      } else if (keyBuffer.endsWith('sadmac')) {
        keyBuffer = '';
        import('./mac-theme.js').then((m) => m.triggerSadMacGag(() => discoverSecret('sad_mac_gag', opts))).catch(() => {});
      }
    }
  });
}

export function bindSevenTapTrigger(element, opts = {}) {
  if (!element) return;
  let taps = 0;
  let resetTimer = null;
  element.style.cursor = 'pointer';
  element.addEventListener('click', () => {
    taps++;
    clearTimeout(resetTimer);
    resetTimer = setTimeout(() => { taps = 0; }, 2200);
    if (taps === 4) {
      showSecretToast('3 more taps...', 'You are close to Developer Mode.', '👀');
    } else if (taps >= 7) {
      taps = 0;
      discoverSecret('seven_taps', opts);
      openGlitchCodex(opts);
    }
  });
}

export function bindWordSecret(words, secretId, onTrigger, opts = {}) {
  const list = (Array.isArray(words) ? words : [words]).map((w) => String(w).toLowerCase());
  let buf = '';
  window.addEventListener('keydown', (e) => {
    const tag = (e.target && e.target.tagName) ? e.target.tagName.toLowerCase() : '';
    if (tag === 'input' || tag === 'textarea' || tag === 'select' || e.target?.isContentEditable) return;
    if (e.key.length === 1 && /[a-z0-9]/i.test(e.key)) {
      buf = (buf + e.key.toLowerCase()).slice(-16);
      if (list.some((w) => buf.endsWith(w))) {
        buf = '';
        const res = discoverSecret(secretId, opts);
        if (typeof onTrigger === 'function') onTrigger(res);
      }
    }
  });
}
