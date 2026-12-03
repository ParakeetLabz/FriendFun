// DashBlox 4-Team System, Personality Quiz & Friday 6:00–10:00 PM Event Helper.
import { addCoins } from './auth.js';

export const TEAMS = {
  red: {
    id: 'red',
    name: 'Crimson Blaze',
    short: 'Red Team',
    color: '#ef4444',
    bg: 'rgba(239, 68, 68, 0.16)',
    border: 'rgba(239, 68, 68, 0.5)',
    icon: '🔥',
    motto: 'Bold, fearless, and first into the fray.',
  },
  yellow: {
    id: 'yellow',
    name: 'Solar Volt',
    short: 'Yellow Team',
    color: '#facc15',
    bg: 'rgba(250, 204, 21, 0.16)',
    border: 'rgba(250, 204, 21, 0.5)',
    icon: '⚡',
    motto: 'Quick-thinking, energetic, and always two steps ahead.',
  },
  green: {
    id: 'green',
    name: 'Emerald Grove',
    short: 'Green Team',
    color: '#22c55e',
    bg: 'rgba(34, 197, 94, 0.16)',
    border: 'rgba(34, 197, 94, 0.5)',
    icon: '🌿',
    motto: 'Steady, creative, and unbreakable on defense.',
  },
  blue: {
    id: 'blue',
    name: 'Cobalt Tide',
    short: 'Blue Team',
    color: '#3b82f6',
    bg: 'rgba(59, 130, 246, 0.16)',
    border: 'rgba(59, 130, 246, 0.5)',
    icon: '🌊',
    motto: 'Calm under pressure, sharp, and tactical.',
  },
  golden_owners: {
    id: 'golden_owners',
    name: 'Golden Owners',
    short: 'Golden Owners',
    color: '#fbbf24',
    bg: 'rgba(251, 191, 36, 0.18)',
    border: 'rgba(251, 191, 36, 0.58)',
    icon: '👑',
    motto: 'Founders in 24k gold — watching over every DashBlox arena.',
    exclusive: true,
  },
};

export const TEAM_ORDER = ['red', 'yellow', 'green', 'blue'];
export const TEAM_SWITCH_COST = 500;
const GOLDEN_OWNERS_USERS = new Set(['blitz', 'bro']);

export function isGoldenOwner(username) {
  return GOLDEN_OWNERS_USERS.has(String(username || '').trim().toLowerCase());
}

export const PERSONALITY_QUIZ = [
  {
    q: 'A match just started! What is your very first move?',
    options: [
      { text: 'Sprint straight for the action!', team: 'red' },
      { text: 'Check the map and dash to a flank route.', team: 'yellow' },
      { text: 'Fortify our base and watch teammates’ backs.', team: 'green' },
      { text: 'Analyze the enemy setup and pick a smart angle.', team: 'blue' },
    ],
  },
  {
    q: 'Which DashBlox world sounds most like your vibe?',
    options: [
      { text: 'High-intensity boss fights & 1v1 duels', team: 'red' },
      { text: 'Fast arcade speedruns & racing', team: 'yellow' },
      { text: 'Co-op survival, building & cozy tycoons', team: 'green' },
      { text: 'Strategy, roguelikes & puzzle showdowns', team: 'blue' },
    ],
  },
  {
    q: 'Your team is down by 1 point with 30 seconds left. You:',
    options: [
      { text: 'Go all-in for a clutch game-winning play!', team: 'red' },
      { text: 'Use speed & trickery to steal a quick score.', team: 'yellow' },
      { text: 'Hold the line so they can’t score again.', team: 'green' },
      { text: 'Call out a clean coordinated play in team chat.', team: 'blue' },
    ],
  },
  {
    q: 'Pick a power-up to carry into Capture the Flag:',
    options: [
      { text: 'Blaze Dash — knock rivals back on impact', team: 'red' },
      { text: 'Turbo Boots — +35% movement speed', team: 'yellow' },
      { text: 'Bastion Shield — block 1 tag while holding the flag', team: 'green' },
      { text: 'Radar Pulse — reveal every rival carrier', team: 'blue' },
    ],
  },
  {
    q: 'What makes a great teammate?',
    options: [
      { text: 'Fearless energy that hypes up the squad', team: 'red' },
      { text: 'Fast reflexes and clutch saves', team: 'yellow' },
      { text: 'Loyalty and always defending home base', team: 'green' },
      { text: 'Smart callouts and calm strategy', team: 'blue' },
    ],
  },
];

export function getUserTeam(username) {
  if (!username) return null;
  if (isGoldenOwner(username)) return 'golden_owners';
  try {
    const raw = localStorage.getItem(`bv_team_${username}`);
    return raw && TEAM_ORDER.includes(raw) ? raw : null;
  } catch {
    return null;
  }
}

export function setUserTeam(username, teamId) {
  if (!username || !TEAM_ORDER.includes(teamId) || isGoldenOwner(username)) return false;
  try {
    localStorage.setItem(`bv_team_${username}`, teamId);
    return true;
  } catch {
    return false;
  }
}

export function hasUsedTeamSwitch(username) {
  if (!username) return false;
  try {
    return localStorage.getItem(`bv_team_switched_${username}`) === '1';
  } catch {
    return false;
  }
}

export function markTeamSwitchUsed(username) {
  if (!username) return;
  try {
    localStorage.setItem(`bv_team_switched_${username}`, '1');
  } catch { /* ignore */ }
}

export function scoreQuizAnswers(answers = []) {
  const counts = { red: 0, yellow: 0, green: 0, blue: 0 };
  answers.forEach((t) => {
    if (counts[t] !== undefined) counts[t] += 1;
  });
  let best = 'blue';
  let bestScore = -1;
  for (const id of TEAM_ORDER) {
    if (counts[id] > bestScore) {
      bestScore = counts[id];
      best = id;
    }
  }
  return best;
}

// Friday 6:00 PM – 10:00 PM (18:00 – 22:00 local time) Event & +100 DB Drop
export function getFridayEventState(now = new Date()) {
  const day = now.getDay(); // 5 = Friday
  const hour = now.getHours();
  const minute = now.getMinutes();
  const isFriday = day === 5;
  const active = isFriday && hour >= 18 && hour < 22;

  const dateKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;

  if (active) {
    const end = new Date(now);
    end.setHours(22, 0, 0, 0);
    const diffSec = Math.max(0, Math.floor((end - now) / 1000));
    const h = Math.floor(diffSec / 3600);
    const m = Math.floor((diffSec % 3600) / 60);
    return {
      active: true,
      dateKey,
      label: `LIVE NOW! Ends in ${h}h ${m}m`,
    };
  }

  // Compute next Friday 6:00 PM
  const next = new Date(now);
  let daysUntil = (5 - day + 7) % 7;
  if (daysUntil === 0 && (hour >= 22 || (hour === 21 && minute >= 60))) daysUntil = 7;
  next.setDate(now.getDate() + daysUntil);
  next.setHours(18, 0, 0, 0);
  if (next <= now) next.setDate(next.getDate() + 7);

  const diffMs = Math.max(0, next - now);
  const d = Math.floor(diffMs / 86400000);
  const h = Math.floor((diffMs % 86400000) / 3600000);
  const m = Math.floor((diffMs % 3600000) / 60000);

  return {
    active: false,
    dateKey,
    label: d > 0 ? `Next: Fri 6:00 PM (${d}d ${h}h)` : `Today 6:00 PM (in ${h}h ${m}m)`,
  };
}

export function claimFridayOnlineBonus(username) {
  if (!username) return { claimed: false };
  const ev = getFridayEventState();
  if (!ev.active) return { claimed: false };
  const key = `bv_friday_db_${username}_${ev.dateKey}`;
  try {
    if (localStorage.getItem(key) === '1') return { claimed: false, already: true };
    localStorage.setItem(key, '1');
    addCoins(username, 100);
    return { claimed: true, amount: 100 };
  } catch {
    return { claimed: false };
  }
}
