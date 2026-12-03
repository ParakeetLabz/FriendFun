// DashBlox auth (localStorage cache + Supabase cloud sync).
import {
  cloudSignUp,
  cloudSignIn,
  cloudSignOut,
  fetchCloudProfile,
  ensureCloudProfile,
  queueCloudProfileSync,
  setCloudRole,
  updateCloudUserRole,
  cloudBuyItem,
  cloudBuyUpgrade,
  cloudClaimDailyWheel,
  cloudAwardCoins,
  cloudSetBanned,
  cloudSetBadge,
  cloudDashBitzRain,
  cloudAdminAdjustCoins,
  cloudAdminUnlockAll,
  fetchCloudSiteSettings,
  saveCloudSiteSettings,
  cloudClaimReferral,
  cloudClaimReferralMilestone,
  cloudGetReferralSummary,
} from './supabase.js';
import { inspectMessage } from './core/safety.js';
import { getPetPerks } from './catalog.js';
const USERS_KEY = 'bv_users';
const SESSION_KEY = 'bv_session';
const VALID_ROLES = new Set(['owner', 'admin', 'mod', 'player']);
const FIGHTER_UNLOCKS_KEY_PREFIX = 'bv_sk_unlocks_';
const ALL_FIGHTER_SECRET_IDS = ['tempest', 'obsidian', 'specter', 'monarch'];

function isBlitzUser(username) {
  return String(username || '').trim().toLowerCase() === 'blitz';
}

function normalizeFighterUnlockList(list) {
  if (!Array.isArray(list)) return [];
  const out = [];
  const seen = new Set();
  for (const item of list) {
    const id = String(item || '').trim().toLowerCase();
    if (!id || seen.has(id)) continue;
    seen.add(id);
    out.push(id);
  }
  return out;
}

const AVATAR_COLORS = ['#00a2ff', '#ff4d6d', '#22c55e', '#f59e0b', '#a855f7', '#14b8a6', '#ef4444', '#eab308'];
const SKIN_TONES = ['#fbdcc4', '#f5c542', '#e0a97d', '#b87a52', '#7c4b2d', '#4a2c18'];
const PANTS_COLORS = ['#1e3a8a', '#334155', '#18181b', '#3f6212', '#7c2d12', '#4c1d95'];
const HAIR_STYLES = ['short', 'fade', 'pompadour', 'undercut', 'curtain', 'wolfcut', 'spiky', 'wavy', 'curly', 'afro', 'dreads', 'braids', 'bob', 'long', 'ponytail', 'pigtails', 'spacebuns', 'bun', 'mohawk', 'none'];
const HAIR_COLORS = ['#2c1e16', '#4a2c18', '#eab308', '#ef4444', '#0ea5e9', '#a855f7', '#f8fafc', '#18181b'];
const FACE_STYLES = ['happy', 'cool', 'wink', 'fierce', 'surprised'];
const EYE_COLORS = ['#2b5876', '#1e293b', '#16a34a', '#9333ea', '#b45309', '#0ea5e9'];
const SHOE_COLORS = ['#f8fafc', '#1e293b', '#ef4444', '#00a2ff', '#eab308', '#22c55e'];

function safeGetItem(key) {
  try { return typeof localStorage !== 'undefined' ? localStorage.getItem(key) : null; } catch { return null; }
}
function safeSetItem(key, value) {
  try { if (typeof localStorage === 'undefined') return false; localStorage.setItem(key, value); return true; } catch { return false; }
}
function safeRemoveItem(key) {
  try { if (typeof localStorage !== 'undefined') localStorage.removeItem(key); } catch { /* ignore */ }
}
function readJsonObject(key, fallback = {}) {
  try {
    const val = JSON.parse(safeGetItem(key));
    return val && typeof val === 'object' && !Array.isArray(val) ? val : fallback;
  } catch {
    return fallback;
  }
}
function readJsonArray(key, fallback = []) {
  try {
    const val = JSON.parse(safeGetItem(key));
    return Array.isArray(val) ? val : fallback;
  } catch {
    return fallback;
  }
}
function emitProfileSynced(detail = {}) {
  try {
    if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
      window.dispatchEvent(new CustomEvent('dashblox:profile-synced', { detail }));
    }
  } catch { /* ignore */ }
}

function getUsers() {
  return readJsonObject(USERS_KEY, {});
}
function saveUsers(users) {
  safeSetItem(USERS_KEY, JSON.stringify(users));
}
function resolveUsername(username) {
  const raw = String(username || '').trim();
  if (!raw) return '';
  const u = getUsers()[raw.toLowerCase()];
  return u?.username || raw;
}
function normalizeRole(role, fallback = 'player') {
  const clean = String(role || '').trim().toLowerCase();
  if (VALID_ROLES.has(clean)) return clean;
  const fb = String(fallback || 'player').trim().toLowerCase();
  return VALID_ROLES.has(fb) ? fb : 'player';
}
function sanitizeDisplayName(name, fallback = '') {
  const clean = String(name ?? '').replace(/[\u0000-\u001F\u007F]/g, '').trim().slice(0, 32);
  if (!clean) return String(fallback || '').slice(0, 32);
  const check = inspectMessage(clean, { isIncoming: true, maxLen: 32 });
  if (!check.allowed || check.action === 'mask') {
    return String(fallback || 'Player').slice(0, 32);
  }
  return check.cleanText || String(fallback || '').slice(0, 32);
}

async function hash(password, salt) {
  const data = new TextEncoder().encode(salt + ':' + password);
  const buf = await crypto.subtle.digest('SHA-256', data);
  return [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
}

export function validateUsername(name) {
  if (!/^[A-Za-z0-9_]{3,20}$/.test(name)) return 'Username must be 3-20 letters, numbers or _';
  const check = inspectMessage(name, { isIncoming: true, maxLen: 20 });
  if (!check.allowed || check.action === 'mask') return 'That username is not allowed';
  return null;
}

async function syncFromCloudProfile(username) {
  let cloud = await fetchCloudProfile().catch(() => null);
  if (!cloud) {
    const existing = getUsers()[username.toLowerCase()] || {};
    const uname = existing.username || username;
    cloud = await ensureCloudProfile(uname, {
      ...existing,
      coins: 0,
      owned_items: [],
      equipped: getEquipped(uname),
      upgrades: {},
      tokens: getTokens(uname),
      outfits: getOutfits(uname),
      challenges: buildCloudChallengesPayload(uname),
    }).catch(() => null);
  }
  if (!cloud) return null;
  const users = getUsers();
  const key = username.toLowerCase();
  const existing = users[key] || { username: cloud.username || username, created: Date.now() };
  const avatar = cloud.avatar && typeof cloud.avatar === 'object' ? cloud.avatar : {};
  const uname = cloud.username || existing.username;
  const isBanned = !!(cloud.banned || avatar.banned);
  const banReason = typeof cloud.ban_reason === 'string' && cloud.ban_reason
    ? cloud.ban_reason
    : (typeof avatar.banReason === 'string' ? avatar.banReason : (existing.banReason || ''));
  const cloudBadges = Array.isArray(cloud.badges) ? cloud.badges : [];
  const metaBadges = Array.isArray(cloud.challenges?._meta?.badges) ? cloud.challenges._meta.badges : [];
  const mergedBadges = [...new Set([...(Array.isArray(existing.badges) ? existing.badges : []), ...cloudBadges, ...metaBadges])];

  users[key] = {
    ...existing,
    username: uname,
    displayName: sanitizeDisplayName(cloud.display_name, existing.displayName || uname),
    avatarColor: avatar.avatarColor || existing.avatarColor || AVATAR_COLORS[0],
    skinTone: avatar.skinTone || existing.skinTone || SKIN_TONES[0],
    pantsColor: avatar.pantsColor || existing.pantsColor || PANTS_COLORS[0],
    hairStyle: avatar.hairStyle || existing.hairStyle || 'spiky',
    hairColor: avatar.hairColor || existing.hairColor || HAIR_COLORS[0],
    faceStyle: avatar.faceStyle || existing.faceStyle || 'happy',
    eyeColor: avatar.eyeColor || existing.eyeColor || EYE_COLORS[0],
    shoeColor: avatar.shoeColor || existing.shoeColor || SHOE_COLORS[0],
    role: normalizeRole(cloud.role, existing.role || 'player'),
    banned: isBanned,
    banReason: isBanned ? banReason : '',
    badges: mergedBadges,
  };
  saveUsers(users);

  if (typeof cloud.coins === 'number' && Number.isFinite(cloud.coins) && cloud.coins >= 0) {
    safeSetItem('bv_coins_' + uname, String(Math.floor(cloud.coins)));
  }
  if (Array.isArray(cloud.owned_items)) {
    safeSetItem('bv_owned_' + uname, JSON.stringify(cloud.owned_items));
  }
  if (cloud.equipped && typeof cloud.equipped === 'object' && !Array.isArray(cloud.equipped)) {
    safeSetItem('bv_equipped_' + uname, JSON.stringify(cloud.equipped));
  }
  if (cloud.upgrades && typeof cloud.upgrades === 'object' && !Array.isArray(cloud.upgrades)) {
    safeSetItem('bv_upgrades_' + uname, JSON.stringify(cloud.upgrades));
  }
  if (cloud.tokens && typeof cloud.tokens === 'object' && !Array.isArray(cloud.tokens)) {
    safeSetItem('bv_tokens_' + uname, JSON.stringify(cloud.tokens));
  }
  if (Array.isArray(cloud.outfits)) {
    safeSetItem('bv_outfits_' + uname, JSON.stringify(cloud.outfits));
  }
  if (mergedBadges.length) {
    safeSetItem('bv_badges_' + uname, JSON.stringify(mergedBadges));
  }
  if (cloud.last_wheel_at) {
    const wheelTs = Date.parse(cloud.last_wheel_at);
    if (Number.isFinite(wheelTs) && wheelTs > 0) {
      safeSetItem('bv_wheel_ts_' + uname, String(wheelTs));
      if (Date.now() - wheelTs < 24 * 60 * 60 * 1000) {
        safeSetItem('bv_wheel_' + uname, todayKey());
      }
    }
  }
  if (cloud.challenges && typeof cloud.challenges === 'object') {
    if (cloud.challenges.day === todayKey()) {
      safeSetItem('bv_chal_' + uname, JSON.stringify(cloud.challenges));
    }
    const meta = cloud.challenges._meta;
    if (meta && typeof meta === 'object') {
      if (typeof meta.xp === 'number' && Number.isFinite(meta.xp) && meta.xp >= 0) {
        const curXp = getXp(uname);
        if (meta.xp > curXp) safeSetItem('bv_xp_' + uname, String(Math.floor(meta.xp)));
      }
      if (meta.streak && typeof meta.streak === 'object') {
        safeSetItem('bv_streak_' + uname, JSON.stringify(meta.streak));
      }
      if (meta.freeze && typeof meta.freeze === 'object') {
        safeSetItem('bv_freeze_' + uname, JSON.stringify(meta.freeze));
      }
      if (meta.starter && typeof meta.starter === 'object') {
        safeSetItem('bv_starter_' + uname, JSON.stringify(meta.starter));
      }
    }
  }
  const cloudSkUnlocks = normalizeFighterUnlockList(cloud.challenges?._meta?.skUnlocks);
  const localSkUnlocks = getFighterUnlocks(uname);
  const mergedSkUnlocks = [
    ...new Set([
      ...localSkUnlocks,
      ...cloudSkUnlocks,
      ...(isBlitzUser(uname) ? ALL_FIGHTER_SECRET_IDS : []),
    ]),
  ];
  if (mergedSkUnlocks.length > 0) {
    safeSetItem(FIGHTER_UNLOCKS_KEY_PREFIX + uname.toLowerCase(), JSON.stringify(mergedSkUnlocks));
    if (mergedSkUnlocks.some((id) => !cloudSkUnlocks.includes(id))) {
      queueCloudProfileSync({ challenges: buildCloudChallengesPayload(uname) });
    }
  }
  if (typeof cloud.xp === 'number' && Number.isFinite(cloud.xp) && cloud.xp > getXp(uname)) {
    safeSetItem('bv_xp_' + uname, String(Math.floor(cloud.xp)));
  }
  if (typeof cloud.best_time === 'number' && Number.isFinite(cloud.best_time) && cloud.best_time > 0) {
    safeSetItem('bv_best_' + uname, String(cloud.best_time));
  }
  if (Array.isArray(cloud.friends)) {
    safeSetItem('bv_friends_' + uname, JSON.stringify(cloud.friends));
  }
  if (typeof cloud.referral_count === 'number' || cloud.referred_by || Array.isArray(cloud.referral_milestones)) {
    const prevRef = readJsonStorage('bv_ref_state_' + uname, {});
    safeSetItem('bv_ref_state_' + uname, JSON.stringify({
      ...prevRef,
      referralCode: cloud.referral_code || uname,
      referralCount: Math.max(prevRef.referralCount || 0, Number(cloud.referral_count) || 0),
      milestones: Array.isArray(cloud.referral_milestones) ? cloud.referral_milestones : (prevRef.milestones || []),
      referredById: cloud.referred_by || prevRef.referredById || null,
    }));
  }

  if (isBanned) {
    const active = readJsonObject(SESSION_KEY, null);
    if (active && String(active.username || '').toLowerCase() === key) {
      safeRemoveItem(SESSION_KEY);
    }
    await cloudSignOut().catch(() => {});
  } else {
    emitProfileSynced({ username: uname, skUnlocks: mergedSkUnlocks });
  }
  return users[key];
}

function syncIfActive(username, patch) {
  const s = getSession();
  if (s && !s.guest && username && s.username.toLowerCase() === String(username).toLowerCase()) {
    queueCloudProfileSync(patch);
  }
}

export const STARTER_ARCHETYPES = {
  cyber_runner: {
    avatarColor: '#00a2ff',
    pantsColor: '#1e3a8a',
    hairStyle: 'spiky',
    hairColor: '#0ea5e9',
    faceStyle: 'cool',
    eyeColor: '#0ea5e9',
    shoeColor: '#00a2ff',
  },
  void_knight: {
    avatarColor: '#a855f7',
    pantsColor: '#4c1d95',
    hairStyle: 'mohawk',
    hairColor: '#a855f7',
    faceStyle: 'fierce',
    eyeColor: '#9333ea',
    shoeColor: '#1e293b',
  },
  pixel_mage: {
    avatarColor: '#22c55e',
    pantsColor: '#3f6212',
    hairStyle: 'long',
    hairColor: '#eab308',
    faceStyle: 'wink',
    eyeColor: '#16a34a',
    shoeColor: '#22c55e',
  },
  solar_mecha: {
    avatarColor: '#f59e0b',
    pantsColor: '#334155',
    hairStyle: 'short',
    hairColor: '#f8fafc',
    faceStyle: 'happy',
    eyeColor: '#b45309',
    shoeColor: '#eab308',
  },
};

export async function signUp(username, password, starterSkinKey = 'cyber_runner', referralCode = '') {
  const cleanUser = String(username ?? '').trim();
  const pass = String(password ?? '');
  const err = validateUsername(cleanUser);
  if (err) throw new Error(err);
  if (pass.length < 6) throw new Error('Password must be at least 6 characters');
  if (!pass.trim()) throw new Error('Password cannot be only spaces');
  const users = getUsers();
  const key = cleanUser.toLowerCase();
  if (users[key]) throw new Error('That username is taken');
  const salt = crypto.getRandomValues(new Uint32Array(2)).join('-');
  const preset = STARTER_ARCHETYPES[starterSkinKey] || null;
  const newUser = {
    username: cleanUser,
    displayName: cleanUser,
    salt,
    hash: await hash(pass, salt),
    role: 'player',
    starterArchetype: starterSkinKey || 'cyber_runner',
    avatarColor: preset ? preset.avatarColor : AVATAR_COLORS[Math.floor(Math.random() * AVATAR_COLORS.length)],
    skinTone: SKIN_TONES[0],
    pantsColor: preset ? preset.pantsColor : PANTS_COLORS[0],
    hairStyle: preset ? preset.hairStyle : 'spiky',
    hairColor: preset ? preset.hairColor : HAIR_COLORS[0],
    faceStyle: preset ? preset.faceStyle : 'happy',
    eyeColor: preset ? preset.eyeColor : EYE_COLORS[0],
    shoeColor: preset ? preset.shoeColor : SHOE_COLORS[0],
    created: Date.now(),
  };
  let cloudRes = null;
  try {
    cloudRes = await cloudSignUp(cleanUser, pass, newUser);
  } catch {
    cloudRes = null;
  }
  if (cloudRes && !cloudRes.ok && !cloudRes.offline) {
    if (/already registered|already exists/i.test(cloudRes.error || '')) {
      throw new Error('That username is taken');
    }
    throw new Error(cloudRes.error || 'Could not create account');
  }
  users[key] = newUser;
  saveUsers(users);
  startSession(users[key]);

  const codeToClaim = String(referralCode || getPendingReferral() || '').trim();
  if (codeToClaim && codeToClaim.toLowerCase() !== cleanUser.toLowerCase()) {
    try {
      const refRes = await claimReferralCode(cleanUser, codeToClaim);
      if (refRes?.ok) {
        clearPendingReferral();
        safeSetItem('bv_welcome_bonus_toast', JSON.stringify({
          referrer: refRes.referrer_username || codeToClaim,
          coins: refRes.bonus_coins || 100,
          xp: refRes.bonus_xp || 50,
          token: refRes.token || 'uncommon',
        }));
      }
    } catch {
      // Non-blocking: user can still redeem in Hub if needed
    }
  }
}

export async function signIn(username, password) {
  const cleanUser = String(username ?? '').trim();
  const pass = String(password ?? '');
  if (!cleanUser || !pass) {
    throw new Error('Please enter your username and password');
  }
  const users = getUsers();
  const key = cleanUser.toLowerCase();
  const user = users[key];

  // Fast local verification when salt/hash exist and match
  if (user && user.salt && user.hash && (await hash(pass, user.salt)) === user.hash) {
    if (user.banned) {
      throw new Error('Account banned' + (user.banReason ? ': ' + user.banReason : ''));
    }
    startSession(user);
    const cloudRes = await cloudSignIn(cleanUser, pass).catch(() => null);
    if (cloudRes?.ok) {
      const synced = await syncFromCloudProfile(user.username);
      if (synced?.banned) {
        throw new Error('Account banned' + (synced.banReason ? ': ' + synced.banReason : ''));
      }
      if (synced) startSession(synced);
    }
    return;
  }

  // Cross-device, presence-cached (missing salt/hash), or updated-password fallback: authenticate via Supabase
  const cloudRes = await cloudSignIn(cleanUser, pass).catch(() => null);
  if (!cloudRes?.ok) {
    throw new Error('Incorrect username or password');
  }

  const salt = crypto.getRandomValues(new Uint32Array(2)).join('-');
  const nextHash = await hash(pass, salt);
  const latestUsers = getUsers();
  const existing = latestUsers[key];
  latestUsers[key] = existing ? {
    ...existing,
    username: existing.username || cleanUser,
    displayName: existing.displayName || existing.username || cleanUser,
    salt,
    hash: nextHash,
  } : {
    username: cleanUser,
    displayName: cleanUser,
    salt,
    hash: nextHash,
    role: 'player',
    avatarColor: AVATAR_COLORS[0],
    skinTone: SKIN_TONES[0],
    pantsColor: PANTS_COLORS[0],
    hairStyle: 'spiky',
    hairColor: HAIR_COLORS[0],
    faceStyle: 'happy',
    eyeColor: EYE_COLORS[0],
    shoeColor: SHOE_COLORS[0],
    created: Date.now(),
  };
  saveUsers(latestUsers);
  const synced = await syncFromCloudProfile(latestUsers[key].username);
  if (synced?.banned) {
    throw new Error('Account banned' + (synced.banReason ? ': ' + synced.banReason : ''));
  }
  startSession(synced || latestUsers[key]);
}

function startSession(user) {
  safeSetItem(SESSION_KEY, JSON.stringify({
    username: user.username,
    displayName: user.displayName || user.username,
    guest: !!user.guest,
    role: user.guest ? 'player' : normalizeRole(user.role, 'player'),
    starterArchetype: user.starterArchetype || 'cyber_runner',
    avatarColor: user.avatarColor || AVATAR_COLORS[0],
    skinTone: user.skinTone || SKIN_TONES[0],
    pantsColor: user.pantsColor || PANTS_COLORS[0],
    hairStyle: user.hairStyle || 'spiky',
    hairColor: user.hairColor || HAIR_COLORS[0],
    faceStyle: user.faceStyle || 'happy',
    eyeColor: user.eyeColor || EYE_COLORS[0],
    shoeColor: user.shoeColor || SHOE_COLORS[0],
  }));
}

export function signInAsGuest() {
  const users = getUsers();
  let suffix = Math.floor(1000 + Math.random() * 9000);
  while (users[`guest_${suffix}`]) {
    suffix = Math.floor(1000 + Math.random() * 9000);
  }
  const guestName = `Guest_${suffix}`;
  const guestUser = {
    username: guestName,
    displayName: guestName,
    guest: true,
    role: 'player',
    avatarColor: AVATAR_COLORS[Math.floor(Math.random() * AVATAR_COLORS.length)],
    skinTone: SKIN_TONES[0],
    pantsColor: PANTS_COLORS[0],
    hairStyle: 'spiky',
    hairColor: HAIR_COLORS[0],
    faceStyle: 'happy',
    eyeColor: EYE_COLORS[0],
    shoeColor: SHOE_COLORS[0],
  };
  startSession(guestUser);
  return guestUser;
}

if (typeof document !== 'undefined') {
  const guestBtn = document.getElementById('btn-guest');
  if (guestBtn && !guestBtn.dataset.guestWired) {
    guestBtn.dataset.guestWired = '1';
    guestBtn.addEventListener('click', () => {
      signInAsGuest();
      location.href = 'home.html';
    });
  }
}

export function getSession() {
  try {
    const s = JSON.parse(safeGetItem(SESSION_KEY));
    if (!s || typeof s !== 'object' || typeof s.username !== 'string' || !s.username.trim()) {
      return null;
    }
    if (s.guest) {
      return {
        username: s.username,
        displayName: s.displayName || s.username,
        guest: true,
        role: 'player',
        starterArchetype: s.starterArchetype || 'cyber_runner',
        avatarColor: s.avatarColor || AVATAR_COLORS[0],
        skinTone: s.skinTone || SKIN_TONES[0],
        pantsColor: s.pantsColor || PANTS_COLORS[0],
        hairStyle: s.hairStyle || 'spiky',
        hairColor: s.hairColor || HAIR_COLORS[0],
        faceStyle: s.faceStyle || 'happy',
        eyeColor: s.eyeColor || EYE_COLORS[0],
        shoeColor: s.shoeColor || SHOE_COLORS[0],
      };
    }
    const u = getUsers()[s.username.toLowerCase()];
    if (!u || u.banned) {
      safeRemoveItem(SESSION_KEY);
      return null;
    }
    return {
      username: u.username,
      displayName: sanitizeDisplayName(s.displayName || u.displayName, u.username),
      guest: false,
      role: normalizeRole(u.role, s.role || 'player'),
      starterArchetype: s.starterArchetype || u.starterArchetype || 'cyber_runner',
      avatarColor: s.avatarColor || u.avatarColor || AVATAR_COLORS[0],
      skinTone: s.skinTone || u.skinTone || SKIN_TONES[0],
      pantsColor: s.pantsColor || u.pantsColor || PANTS_COLORS[0],
      hairStyle: s.hairStyle || u.hairStyle || 'spiky',
      hairColor: s.hairColor || u.hairColor || HAIR_COLORS[0],
      faceStyle: s.faceStyle || u.faceStyle || 'happy',
      eyeColor: s.eyeColor || u.eyeColor || EYE_COLORS[0],
      shoeColor: s.shoeColor || u.shoeColor || SHOE_COLORS[0],
    };
  } catch {
    return null;
  }
}

export function updateProfile(changes) {
  const s = getSession();
  if (!s || !changes || typeof changes !== 'object') return;
  const sanitized = { ...changes };
  if ('displayName' in sanitized) {
    sanitized.displayName = sanitizeDisplayName(sanitized.displayName, s.username);
  }
  if (s.guest) {
    startSession({ ...s, ...sanitized, guest: true });
    return;
  }
  const users = getUsers();
  const u = users[s.username.toLowerCase()];
  if (!u) return;
  Object.assign(u, sanitized);
  saveUsers(users);
  startSession(u);
  queueCloudProfileSync({
    display_name: u.displayName || u.username,
    avatar: {
      avatarColor: u.avatarColor,
      skinTone: u.skinTone,
      pantsColor: u.pantsColor,
      hairStyle: u.hairStyle,
      hairColor: u.hairColor,
      faceStyle: u.faceStyle,
      eyeColor: u.eyeColor,
      shoeColor: u.shoeColor,
    },
  });
}

export async function signOut() {
  await cloudSignOut();
  safeRemoveItem(SESSION_KEY);
  location.href = '/#/home';
}

export function requireSession() {
  // FunTopia copy: no sign-in redirect — players without a session get a guest.
  let s = getSession();
  if (!s) {
    const n = 'Guest' + Math.floor(1000 + Math.random() * 9000);
    try { safeSetItem(SESSION_KEY, JSON.stringify({ username: n, displayName: n, guest: true })); } catch {}
    s = getSession() || { username: n, displayName: n, guest: true, role: 'player' };
  }
  return s;
}

export function getCoins(username) {
  const uname = resolveUsername(username);
  if (!uname) return 0;
  const n = Number(safeGetItem('bv_coins_' + uname));
  return Number.isFinite(n) && n >= 0 ? Math.floor(n) : 0;
}

function readJsonStorage(key, fallback) {
  try {
    const val = JSON.parse(safeGetItem(key));
    return val ?? fallback;
  } catch {
    return fallback;
  }
}

export function getFighterUnlocks(username) {
  const raw = String(username || '').trim();
  const uname = resolveUsername(raw);
  if (!uname) return [];
  const merged = new Set();
  const nameVariants = [...new Set([uname, raw, uname.toLowerCase()].filter(Boolean))];
  for (const n of nameVariants) {
    const saved = readJsonArray(FIGHTER_UNLOCKS_KEY_PREFIX + n, []);
    for (const id of normalizeFighterUnlockList(saved)) merged.add(id);
    const legacyProg = readJsonObject('sk_progress_' + n, null);
    if (legacyProg && Array.isArray(legacyProg.unlocked)) {
      for (const id of normalizeFighterUnlockList(legacyProg.unlocked)) merged.add(id);
    }
  }
  if (isBlitzUser(uname)) {
    for (const id of ALL_FIGHTER_SECRET_IDS) merged.add(id);
  }
  const list = [...merged];
  const primaryKey = FIGHTER_UNLOCKS_KEY_PREFIX + uname.toLowerCase();
  const primarySaved = normalizeFighterUnlockList(readJsonArray(primaryKey, []));
  if (list.length > 0 && (primarySaved.length !== list.length || list.some((id) => !primarySaved.includes(id)))) {
    safeSetItem(primaryKey, JSON.stringify(list));
  }
  return list;
}

export function saveFighterUnlocks(username, list, opts = {}) {
  const raw = String(username || '').trim();
  const uname = resolveUsername(raw);
  if (!uname) return [];
  const existing = getFighterUnlocks(uname);
  const incoming = normalizeFighterUnlockList(list);
  const merged = new Set([...existing, ...incoming]);
  if (isBlitzUser(uname)) {
    for (const id of ALL_FIGHTER_SECRET_IDS) merged.add(id);
  }
  const next = [...merged];
  safeSetItem(FIGHTER_UNLOCKS_KEY_PREFIX + uname.toLowerCase(), JSON.stringify(next));
  if (!opts?.skipCloud) {
    syncProgressionMeta(uname);
  }
  return next;
}

function buildCloudChallengesPayload(username) {
  const chal = getChallenges(username);
  const streakRaw = readJsonStorage('bv_streak_' + username, null);
  const freezeRaw = readJsonStorage('bv_freeze_' + username, null);
  const starterRaw = readJsonStorage('bv_starter_' + username, null);
  const skUnlocks = getFighterUnlocks(username);
  return {
    ...chal,
    _meta: {
      xp: getXp(username),
      streak: streakRaw,
      freeze: freezeRaw,
      badges: getUnlockedBadges(username),
      starter: starterRaw,
      skUnlocks,
    },
  };
}

function syncProgressionMeta(username) {
  if (!username) return;
  syncIfActive(username, { challenges: buildCloudChallengesPayload(username) });
}

export function setCoins(username, amount, opts = {}) {
  const uname = resolveUsername(username);
  if (!uname) return 0;
  const prev = getCoins(uname);
  const safe = Math.max(0, Math.floor(Number(amount) || 0));
  safeSetItem('bv_coins_' + uname, String(safe));
  const delta = safe - prev;
  if (!opts?.skipCloud && delta !== 0) {
    const s = getSession();
    if (s && !s.guest) {
      if (s.username.toLowerCase() === uname.toLowerCase()) {
        cloudAwardCoins(delta, opts?.source || 'gameplay').then((res) => {
          if (res?.ok && typeof res.coins === 'number') {
            safeSetItem('bv_coins_' + uname, String(Math.max(0, Math.floor(res.coins))));
            emitProfileSynced({ username: uname, coins: res.coins });
          } else if (res && !res.offline && !res.rpcMissing) {
            fetchCloudProfile().then((prof) => {
              if (prof && typeof prof.coins === 'number') {
                safeSetItem('bv_coins_' + uname, String(Math.max(0, Math.floor(prof.coins))));
                emitProfileSynced({ username: uname, coins: prof.coins });
              }
            }).catch(() => {});
          }
        }).catch(() => {});
      } else if (isAdmin(s.username)) {
        cloudAdminAdjustCoins(uname, delta).catch(() => {});
      }
    }
  }
  if (safe >= 5000) checkAutoBadges(uname, { coins: safe });
  return safe;
}

const NON_GAMEPLAY_COIN_SOURCES = new Set([
  'level_up',
  'daily_bonus',
  'challenge',
  'challenge_all_clear',
  'token_redeem',
  'starter_reward',
  'streak_freeze',
  'admin',
  'refund',
]);

function emitRewardEvent(detail = {}) {
  try {
    if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
      window.dispatchEvent(new CustomEvent('dashblox:reward', { detail }));
    }
  } catch { /* ignore */ }
}

export function hasEducationBoost(username) {
  const uname = resolveUsername(username);
  if (!uname) return false;
  const exp = Number(safeGetItem('bv_edu_boost_' + uname)) || 0;
  return exp > Date.now();
}

export function addCoins(username, delta, opts = {}) {
  let cleanDelta = Math.trunc(Number(delta) || 0);
  let petCoinBonus = 0;
  let petItem = null;
  if (
    cleanDelta > 0 &&
    opts.applyPetPerk !== false &&
    !opts.skipCloud &&
    !NON_GAMEPLAY_COIN_SOURCES.has(opts.source)
  ) {
    if (hasEducationBoost(username)) {
      cleanDelta *= 2;
    }
    const perks = getPetPerks(getEquipped(username));
    if (perks.coinBonus > 0) {
      petCoinBonus = Math.max(1, Math.round(cleanDelta * perks.coinBonus));
      cleanDelta += petCoinBonus;
      petItem = perks.petItem;
    }
  }
  const nextTotal = setCoins(username, getCoins(username) + cleanDelta, opts);
  if (petCoinBonus > 0) {
    emitRewardEvent({ username, coinsAdded: cleanDelta, petCoinBonus, petItem });
  }
  return nextTotal;
}

export const STREAK_REWARDS = [25, 35, 50, 75, 100, 150, 250];
export const STREAK_FREEZE_COST = 50;

function localDateStr(d = new Date()) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function daysAgoDateStr(days) {
  const d = new Date();
  d.setDate(d.getDate() - days);
  return localDateStr(d);
}

function weekKey(d = new Date()) {
  const start = new Date(d.getFullYear(), 0, 1);
  const diff = Math.floor((d - start) / 86400000);
  return `${d.getFullYear()}-W${Math.ceil((diff + start.getDay() + 1) / 7)}`;
}

export function getStreakFreezes(username) {
  const uname = resolveUsername(username);
  if (!uname) return 0;
  const wk = weekKey();
  const raw = readJsonStorage('bv_freeze_' + uname, { count: 0, lastFreeWeek: null });
  if (raw.lastFreeWeek !== wk) {
    const next = { count: Math.min(3, (Number(raw.count) || 0) + 1), lastFreeWeek: wk };
    safeSetItem('bv_freeze_' + uname, JSON.stringify(next));
    return next.count;
  }
  return Math.max(0, Number(raw.count) || 0);
}

export function buyStreakFreeze(username) {
  if (!username) return { ok: false, error: 'Sign in required' };
  const cur = getStreakFreezes(username);
  if (cur >= 3) return { ok: false, error: 'Max 3 Streak Freezes held!' };
  const bal = getCoins(username);
  if (bal < STREAK_FREEZE_COST) return { ok: false, error: `Need ${STREAK_FREEZE_COST - bal} more DashBitz!` };
  addCoins(username, -STREAK_FREEZE_COST, { source: 'streak_freeze' });
  const raw = readJsonStorage('bv_freeze_' + username, { count: cur, lastFreeWeek: weekKey() });
  raw.count = cur + 1;
  safeSetItem('bv_freeze_' + username, JSON.stringify(raw));
  syncProgressionMeta(username);
  return { ok: true, freezes: raw.count };
}

export function getDailyStreak(username) {
  const uname = resolveUsername(username);
  if (!uname) return { streak: 0, lastStreakDate: null, nextReward: STREAK_REWARDS[0], claimedToday: false, freezes: 0, freezeProtected: false };
  const raw = readJsonStorage('bv_streak_' + uname, {});
  const today = localDateStr();
  const yest = daysAgoDateStr(1);
  const twoAgo = daysAgoDateStr(2);
  const freezes = getStreakFreezes(username);
  let streak = Number(raw.streak) || 0;
  const lastDate = raw.lastStreakDate || null;
  let freezeProtected = false;
  if (lastDate && lastDate !== today && lastDate !== yest) {
    if (lastDate === twoAgo && freezes > 0 && streak > 0) {
      freezeProtected = true;
    } else {
      streak = 0;
    }
  }
  const claimedToday = lastDate === today || !canClaimDaily(username);
  const nextIdx = Math.min(STREAK_REWARDS.length - 1, streak % STREAK_REWARDS.length);
  return {
    streak,
    lastStreakDate: lastDate,
    nextReward: STREAK_REWARDS[nextIdx],
    claimedToday,
    freezes,
    freezeProtected,
  };
}

export function getXp(username) {
  const uname = resolveUsername(username);
  if (!uname) return 0;
  const n = Number(safeGetItem('bv_xp_' + uname));
  return Number.isFinite(n) && n >= 0 ? Math.floor(n) : 0;
}

export function getLevelInfo(xp) {
  const safeXp = Math.max(0, Math.floor(Number(xp) || 0));
  const perLevel = 100;
  const level = Math.floor(safeXp / perLevel) + 1;
  const currentLevelXp = safeXp % perLevel;
  const progressPct = Math.round((currentLevelXp / perLevel) * 100);
  const title = level >= 20 ? 'Legend' : level >= 10 ? 'Champion' : level >= 5 ? 'Explorer' : level >= 2 ? 'Builder' : 'Rookie';
  return { level, title, xp: safeXp, currentLevelXp, nextLevelXp: perLevel, progressPct };
}

export function awardXp(username, amount, opts = {}) {
  const uname = resolveUsername(username);
  if (!uname) return { ...getLevelInfo(0), leveledUp: false, levelsGained: 0, bonusCoins: 0 };
  const prevXp = getXp(uname);
  const before = getLevelInfo(prevXp);
  const baseGain = Math.max(0, Math.floor(Number(amount) || 0));
  let petXpBonus = 0;
  let petItem = null;
  if (baseGain > 0 && opts.applyPetPerk !== false) {
    const perks = getPetPerks(getEquipped(uname));
    if (perks.xpBonus > 0) {
      petXpBonus = Math.max(1, Math.round(baseGain * perks.xpBonus));
      petItem = perks.petItem;
    }
  }
  const gain = baseGain + petXpBonus;
  const next = prevXp + gain;
  safeSetItem('bv_xp_' + uname, String(next));
  const after = getLevelInfo(next);
  const levelsGained = Math.max(0, after.level - before.level);
  let bonusCoins = 0;
  if (levelsGained > 0) {
    bonusCoins = levelsGained * 25 + (after.level % 5 === 0 ? 50 : 0);
    addCoins(uname, bonusCoins, { source: 'level_up' });
    checkAutoBadges(uname, { level: after.level });
  }
  let xpChallenge = null;
  if (gain > 0) {
    xpChallenge = updateChallengeProgress(uname, 'xp_earned', gain);
    syncProgressionMeta(uname);
  }
  if (petXpBonus > 0) {
    emitRewardEvent({ username: uname, xpAdded: gain, petXpBonus, petItem });
  }
  return { ...after, leveledUp: levelsGained > 0, levelsGained, bonusCoins, xpChallenge, petXpBonus };
}

export function canClaimDaily(username) {
  const uname = resolveUsername(username);
  if (!uname) return false;
  const last = Number(safeGetItem('bv_daily_' + uname)) || 0;
  return Date.now() - last > 24 * 60 * 60 * 1000;
}

export function claimDailyBonus(username) {
  const uname = resolveUsername(username);
  if (!uname || !canClaimDaily(uname)) return false;
  const info = getDailyStreak(uname);
  let freezeUsed = false;
  if (info.freezeProtected) {
    const raw = readJsonObject('bv_freeze_' + uname, { count: 0, lastFreeWeek: weekKey() });
    if (raw.count > 0) {
      raw.count -= 1;
      safeSetItem('bv_freeze_' + uname, JSON.stringify(raw));
      freezeUsed = true;
    }
  }
  const nextStreak = (info.streak % STREAK_REWARDS.length) + 1;
  const reward = STREAK_REWARDS[nextStreak - 1];
  safeSetItem('bv_daily_' + uname, String(Date.now()));
  safeSetItem('bv_streak_' + uname, JSON.stringify({
    streak: nextStreak,
    lastStreakDate: localDateStr(),
  }));
  addCoins(uname, reward, { source: 'daily_bonus' });
  const xpRes = awardXp(uname, 25);
  let token = null;
  if (nextStreak === STREAK_REWARDS.length) {
    token = rollRandomToken(2);
    giveToken(uname, token.id, 1);
  }
  checkAutoBadges(uname, { streak: nextStreak });
  syncProgressionMeta(uname);
  return { streak: nextStreak, reward, token, freezeUsed, xpRes };
}

const BLITZ_MYTHIC_IDS = ['mythic_blitz_regalia', 'mythic_blitz_crown', 'mythic_blitz_wings', 'mythic_blitz_aura', 'hair_steve_harrington'];

export function getOwnedItems(username) {
  const uname = resolveUsername(username);
  if (!uname) return [];
  const list = readJsonArray('bv_owned_' + uname, []);
  if (uname.toLowerCase() === 'blitz') {
    const set = new Set(list);
    BLITZ_MYTHIC_IDS.forEach((id) => set.add(id));
    return [...set];
  }
  return list.filter((id) => !BLITZ_MYTHIC_IDS.includes(id));
}

export function getEquipped(username) {
  const uname = resolveUsername(username);
  return uname ? readJsonObject('bv_equipped_' + uname, {}) : {};
}

function rollbackProfileFromCloud(uname, prevCoins, prevOwned, prevUpgrades) {
  fetchCloudProfile().then((prof) => {
    if (prof) {
      if (typeof prof.coins === 'number') safeSetItem('bv_coins_' + uname, String(Math.max(0, Math.floor(prof.coins))));
      if (Array.isArray(prof.owned_items)) safeSetItem('bv_owned_' + uname, JSON.stringify(prof.owned_items));
      if (prof.upgrades && typeof prof.upgrades === 'object') safeSetItem('bv_upgrades_' + uname, JSON.stringify(prof.upgrades));
    } else {
      if (typeof prevCoins === 'number') safeSetItem('bv_coins_' + uname, String(prevCoins));
      if (Array.isArray(prevOwned)) safeSetItem('bv_owned_' + uname, JSON.stringify(prevOwned));
      if (prevUpgrades && typeof prevUpgrades === 'object') safeSetItem('bv_upgrades_' + uname, JSON.stringify(prevUpgrades));
    }
    emitProfileSynced({ username: uname, rolledBack: true });
  }).catch(() => {
    if (typeof prevCoins === 'number') safeSetItem('bv_coins_' + uname, String(prevCoins));
    if (Array.isArray(prevOwned)) safeSetItem('bv_owned_' + uname, JSON.stringify(prevOwned));
    if (prevUpgrades && typeof prevUpgrades === 'object') safeSetItem('bv_upgrades_' + uname, JSON.stringify(prevUpgrades));
    emitProfileSynced({ username: uname, rolledBack: true });
  });
}

export function buyItem(username, itemId, price) {
  const uname = resolveUsername(username);
  if (!uname || !itemId) return { ok: false, error: 'Invalid item' };
  if (BLITZ_MYTHIC_IDS.includes(itemId) && uname.toLowerCase() !== 'blitz') {
    return { ok: false, error: 'Mythic clothes are exclusive to Blitz!' };
  }
  const safePrice = Math.max(0, Math.floor(Number(price) || 0));
  const owned = getOwnedItems(uname);
  if (owned.includes(itemId)) return { ok: true, already: true };
  const bal = getCoins(uname);
  if (bal < safePrice) return { ok: false, error: `Need ${safePrice - bal} more DashBitz!` };

  const prevOwned = [...owned];
  setCoins(uname, bal - safePrice, { skipCloud: true });
  owned.push(itemId);
  safeSetItem('bv_owned_' + uname, JSON.stringify(owned));
  checkAutoBadges(uname, { ownedCount: owned.length });

  const s = getSession();
  if (s && !s.guest && s.username.toLowerCase() === uname.toLowerCase()) {
    cloudBuyItem(itemId, safePrice).then((res) => {
      if (res && !res.offline && !res.rpcMissing) {
        if (res.ok) {
          if (typeof res.coins === 'number') safeSetItem('bv_coins_' + uname, String(Math.max(0, Math.floor(res.coins))));
          if (Array.isArray(res.owned_items)) safeSetItem('bv_owned_' + uname, JSON.stringify(res.owned_items));
          emitProfileSynced({ username: uname, coins: res.coins, itemId });
        } else {
          rollbackProfileFromCloud(uname, bal, prevOwned, null);
        }
      }
    }).catch(() => {});
  }
  return { ok: true };
}

export async function buyItemAsync(username, itemId, price) {
  const uname = resolveUsername(username);
  if (!uname || !itemId) return { ok: false, error: 'Invalid item' };
  if (BLITZ_MYTHIC_IDS.includes(itemId) && uname.toLowerCase() !== 'blitz') {
    return { ok: false, error: 'Mythic clothes are exclusive to Blitz!' };
  }
  const safePrice = Math.max(0, Math.floor(Number(price) || 0));
  const s = getSession();
  if (s && !s.guest && s.username.toLowerCase() === uname.toLowerCase()) {
    const res = await cloudBuyItem(itemId, safePrice);
    if (res && !res.offline && !res.rpcMissing) {
      if (!res.ok) {
        rollbackProfileFromCloud(uname, null, null, null);
        return res;
      }
      if (typeof res.coins === 'number') safeSetItem('bv_coins_' + uname, String(Math.max(0, Math.floor(res.coins))));
      if (Array.isArray(res.owned_items)) {
        safeSetItem('bv_owned_' + uname, JSON.stringify(res.owned_items));
      } else {
        const owned = getOwnedItems(uname);
        if (!owned.includes(itemId)) {
          owned.push(itemId);
          safeSetItem('bv_owned_' + uname, JSON.stringify(owned));
        }
      }
      checkAutoBadges(uname, { ownedCount: getOwnedItems(uname).length });
      emitProfileSynced({ username: uname, coins: res.coins, itemId });
      return res;
    }
  }
  return buyItem(uname, itemId, safePrice);
}

export function toggleEquip(username, slot, itemId) {
  const uname = resolveUsername(username);
  if (!uname || !slot) return {};
  if (BLITZ_MYTHIC_IDS.includes(itemId) && uname.toLowerCase() !== 'blitz') return getEquipped(uname);
  const eq = getEquipped(uname);
  if (eq[slot] === itemId) delete eq[slot];
  else eq[slot] = itemId;
  safeSetItem('bv_equipped_' + uname, JSON.stringify(eq));
  syncIfActive(uname, { equipped: eq });
  return eq;
}

const BOT_FRIENDS = new Set(['pixelkai', 'lunablox', 'turborex', 'sunnybuild']);

export function getFriends(username) {
  const uname = resolveUsername(username);
  if (!uname) return [];
  const saved = readJsonArray('bv_friends_' + uname, []);
  return saved.filter(f => f && !BOT_FRIENDS.has(String(f.username || '').toLowerCase()));
}

export function addFriend(username, friendName, verifiedProfile = null) {
  const uname = resolveUsername(username);
  if (!uname) throw new Error('Sign in required');
  const clean = String(friendName || '').trim();
  const err = validateUsername(clean);
  if (err) throw new Error(err);
  if (clean.toLowerCase() === uname.toLowerCase()) throw new Error("You can't add yourself!");
  if (BOT_FRIENDS.has(clean.toLowerCase())) throw new Error('You can only friend actual players on DashBlox!');
  const list = getFriends(uname);
  if (list.some(f => f.username.toLowerCase() === clean.toLowerCase())) throw new Error('Already on your friends list!');
  const users = getUsers();
  const found = users[clean.toLowerCase()] || verifiedProfile;
  if (!found || !found.username) {
    throw new Error('Player not found on DashBlox! You can only friend actual players.');
  }
  list.unshift({
    username: found.username,
    displayName: found.displayName || found.username,
    color: found.avatarColor || AVATAR_COLORS[clean.length % AVATAR_COLORS.length],
    status: 'Online',
    game: null,
    online: true,
  });
  safeSetItem('bv_friends_' + uname, JSON.stringify(list));
  checkAutoBadges(uname, { friendsCount: list.length });
  return list;
}

export function removeFriend(username, friendName) {
  const uname = resolveUsername(username);
  if (!uname) throw new Error('Sign in required');
  const key = String(friendName || '').trim().toLowerCase();
  if (!key) return getFriends(uname);
  const next = getFriends(uname).filter((f) => String(f.username || '').toLowerCase() !== key);
  safeSetItem('bv_friends_' + uname, JSON.stringify(next));
  return next;
}

// Upgrades (persisted per user, costly exponential scaling, applied in 3D game)
export const UPGRADES = [
  { id: 'speed', name: 'Speed Boost', icon: '⚡', desc: '+15% walk & run speed per level', max: 5, basePrice: 250 },
  { id: 'damage', name: 'Weapon Damage', icon: '💥', desc: '+25% weapon damage per level', max: 5, basePrice: 300 },
  { id: 'health', name: 'Max Health', icon: '❤️', desc: '+30 Max HP per level (base 100 HP)', max: 5, basePrice: 250 },
  { id: 'greed', name: 'DashBitz Multiplier', icon: '🪙', desc: '+50% DashBitz earned per level', max: 5, basePrice: 400 },
];

export function upgradePrice(def, lvl) {
  return def.basePrice * Math.pow(2, lvl);
}

export function getUpgrades(username) {
  const uname = resolveUsername(username);
  return uname ? readJsonObject('bv_upgrades_' + uname, {}) : {};
}

export function buyUpgrade(username, id) {
  const uname = resolveUsername(username);
  if (!uname) return { ok: false, error: 'Sign in required' };
  const def = UPGRADES.find(u => u.id === id);
  if (!def) return { ok: false, error: 'Unknown upgrade' };
  const ups = getUpgrades(uname);
  const lvl = ups[id] || 0;
  if (lvl >= def.max) return { ok: false, error: 'Already maxed!' };
  const price = upgradePrice(def, lvl);
  const bal = getCoins(uname);
  if (bal < price) return { ok: false, error: `Need ${(price - bal).toLocaleString()} more DashBitz!` };

  const prevUps = { ...ups };
  setCoins(uname, bal - price, { skipCloud: true });
  ups[id] = lvl + 1;
  safeSetItem('bv_upgrades_' + uname, JSON.stringify(ups));

  const s = getSession();
  if (s && !s.guest && s.username.toLowerCase() === uname.toLowerCase()) {
    cloudBuyUpgrade(id).then((res) => {
      if (res && !res.offline && !res.rpcMissing) {
        if (res.ok) {
          if (typeof res.coins === 'number') safeSetItem('bv_coins_' + uname, String(Math.max(0, Math.floor(res.coins))));
          if (res.upgrades && typeof res.upgrades === 'object') safeSetItem('bv_upgrades_' + uname, JSON.stringify(res.upgrades));
          emitProfileSynced({ username: uname, coins: res.coins, upgradeId: id });
        } else {
          rollbackProfileFromCloud(uname, bal, null, prevUps);
        }
      }
    }).catch(() => {});
  }
  return { ok: true, level: ups[id] };
}

export async function buyUpgradeAsync(username, id) {
  const uname = resolveUsername(username);
  if (!uname) return { ok: false, error: 'Sign in required' };
  const s = getSession();
  if (s && !s.guest && s.username.toLowerCase() === uname.toLowerCase()) {
    const res = await cloudBuyUpgrade(id);
    if (res && !res.offline && !res.rpcMissing) {
      if (!res.ok) {
        rollbackProfileFromCloud(uname, null, null, null);
        return res;
      }
      if (typeof res.coins === 'number') safeSetItem('bv_coins_' + uname, String(Math.max(0, Math.floor(res.coins))));
      if (res.upgrades && typeof res.upgrades === 'object') safeSetItem('bv_upgrades_' + uname, JSON.stringify(res.upgrades));
      emitProfileSynced({ username: uname, coins: res.coins, upgradeId: id });
      return res;
    }
  }
  return buyUpgrade(uname, id);
}

// Daily Challenges (reset each calendar day)
export function todayKey() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export const ALL_CHALLENGES = [
  { key: 'coins', title: 'DashBitz Hunter', desc: 'Earn 25 DashBitz in any world', goal: 25, reward: 30, icon: '🪙' },
  { key: 'stage', title: 'Obby Climber', desc: 'Reach Stage 3 in Mega Obby', goal: 3, reward: 40, icon: '🏁' },
  { key: 'build', title: 'Master Builder', desc: 'Place 10 blocks in Build Studio', goal: 10, reward: 35, icon: '🧱' },
  { key: 'worlds_played', title: 'World Hopper', desc: 'Play 2 different DashBlox worlds', goal: 2, reward: 45, icon: '🌍' },
  { key: 'bot_kos', title: 'Bot Basher', desc: 'Defeat 3 bots or enemies', goal: 3, reward: 45, icon: '⚔️' },
  { key: 'runner_score', title: 'Neon Sprinter', desc: 'Score 500 in Neon Pulse Runner', goal: 500, reward: 50, icon: '⚡' },
  { key: 'xp_earned', title: 'XP Grinder', desc: 'Earn 60 XP across any worlds', goal: 60, reward: 40, icon: '⭐' },
];

export function getTodayChallenges(day = todayKey()) {
  const seed = day.split('-').reduce((acc, part) => acc * 31 + Number(part || 0), 7);
  const pool = ALL_CHALLENGES.slice(1);
  const picked = [ALL_CHALLENGES[0]];
  const i1 = Math.abs(seed) % pool.length;
  let i2 = Math.abs(seed * 3 + 2) % pool.length;
  if (i2 === i1) i2 = (i1 + 1) % pool.length;
  picked.push(pool[i1], pool[i2]);
  return picked;
}

export const CHALLENGE_DEFS = getTodayChallenges();

export function getChallenges(username) {
  const uname = resolveUsername(username);
  const day = todayKey();
  if (!uname) return { day, progress: { coins: 0, stage: 0, build: 0 }, claimed: {}, allClearClaimed: false, worlds: [] };
  try {
    const data = JSON.parse(safeGetItem('bv_chal_' + uname));
    if (data && data.day === day) {
      return {
        day,
        progress: data.progress && typeof data.progress === 'object' ? data.progress : {},
        claimed: data.claimed && typeof data.claimed === 'object' ? data.claimed : {},
        allClearClaimed: !!data.allClearClaimed,
        worlds: Array.isArray(data.worlds) ? data.worlds : [],
      };
    }
  } catch { /* fresh day */ }
  return { day, progress: { coins: 0, stage: 0, build: 0 }, claimed: {}, allClearClaimed: false, worlds: [] };
}

export function updateChallengeProgress(username, key, value, isMax = false) {
  const uname = resolveUsername(username);
  if (!uname) return { progress: 0, newlyCompleted: false, def: null };
  const data = getChallenges(uname);
  const cur = data.progress[key] || 0;
  const next = isMax ? Math.max(cur, value) : cur + value;
  data.progress[key] = next;
  safeSetItem('bv_chal_' + uname, JSON.stringify(data));
  syncProgressionMeta(uname);
  const def = getTodayChallenges(data.day).find((c) => c.key === key) || ALL_CHALLENGES.find((c) => c.key === key) || null;
  const newlyCompleted = !!(def && cur < def.goal && next >= def.goal);
  return { progress: next, newlyCompleted, def };
}

export function claimChallenge(username, key) {
  const uname = resolveUsername(username);
  if (!uname) return false;
  const todayList = getTodayChallenges();
  const def = todayList.find(c => c.key === key) || ALL_CHALLENGES.find(c => c.key === key);
  if (!def) return false;
  const data = getChallenges(uname);
  if (data.claimed[key] || (data.progress[key] || 0) < def.goal) return false;
  data.claimed[key] = true;
  safeSetItem('bv_chal_' + uname, JSON.stringify(data));
  addCoins(uname, def.reward, { source: 'challenge' });
  const xpRes = awardXp(uname, 20);
  syncProgressionMeta(uname);
  const allClaimed = todayList.every((c) => !!data.claimed[c.key]);
  return { ok: true, reward: def.reward, allClaimed, xpRes };
}

export function claimAllClearBonus(username) {
  const uname = resolveUsername(username);
  if (!uname) return { ok: false, error: 'Sign in required' };
  const todayList = getTodayChallenges();
  const data = getChallenges(uname);
  const allClaimed = todayList.every((c) => !!data.claimed[c.key]);
  if (!allClaimed) return { ok: false, error: 'Claim all 3 daily quests first!' };
  if (data.allClearClaimed) return { ok: false, error: 'Already claimed today!' };
  data.allClearClaimed = true;
  safeSetItem('bv_chal_' + uname, JSON.stringify(data));
  const coins = 75;
  const xp = 35;
  addCoins(uname, coins, { source: 'challenge_all_clear' });
  const xpRes = awardXp(uname, xp);
  const token = rollRandomToken(1);
  giveToken(uname, token.id, 1);
  syncProgressionMeta(uname);
  return { ok: true, coins, xp, token, xpRes };
}

// Daily Wheel (Blooket-style)
export function canSpinWheel(username) {
  const uname = resolveUsername(username);
  if (!uname) return false;
  if (safeGetItem('bv_wheel_' + uname) === todayKey()) return false;
  const lastTs = Number(safeGetItem('bv_wheel_ts_' + uname)) || 0;
  if (lastTs > 0 && Date.now() - lastTs < 24 * 60 * 60 * 1000) return false;
  return true;
}

export function recordWheelSpin(username, coinsWon) {
  const uname = resolveUsername(username);
  if (!uname) return;
  const prevBal = getCoins(uname);
  const prevDay = safeGetItem('bv_wheel_' + uname);
  const prevTs = safeGetItem('bv_wheel_ts_' + uname);
  const award = Math.max(0, Math.floor(Number(coinsWon) || 0));

  safeSetItem('bv_wheel_' + uname, todayKey());
  safeSetItem('bv_wheel_ts_' + uname, String(Date.now()));
  if (award > 0) addCoins(uname, award, { skipCloud: true });

  const s = getSession();
  if (s && !s.guest && s.username.toLowerCase() === uname.toLowerCase()) {
    cloudClaimDailyWheel(award).then((res) => {
      if (res && !res.offline && !res.rpcMissing) {
        if (res.ok) {
          if (typeof res.new_coins === 'number') {
            safeSetItem('bv_coins_' + uname, String(Math.max(0, Math.floor(res.new_coins))));
          }
          emitProfileSynced({ username: uname, coins: res.new_coins });
        } else {
          if (prevDay) safeSetItem('bv_wheel_' + uname, prevDay);
          if (prevTs) safeSetItem('bv_wheel_ts_' + uname, prevTs);
          rollbackProfileFromCloud(uname, prevBal, null, null);
        }
      }
    }).catch(() => {});
  }
}

export async function recordWheelSpinAsync(username, coinsWon) {
  const uname = resolveUsername(username);
  if (!uname) return { ok: false, error: 'Invalid user' };
  const award = Math.max(0, Math.floor(Number(coinsWon) || 0));
  const s = getSession();
  if (s && !s.guest && s.username.toLowerCase() === uname.toLowerCase()) {
    const res = await cloudClaimDailyWheel(award);
    if (res && !res.offline && !res.rpcMissing) {
      if (!res.ok) {
        safeSetItem('bv_wheel_' + uname, todayKey());
        rollbackProfileFromCloud(uname, null, null, null);
        return res;
      }
      safeSetItem('bv_wheel_' + uname, todayKey());
      safeSetItem('bv_wheel_ts_' + uname, String(Date.now()));
      if (typeof res.new_coins === 'number') {
        safeSetItem('bv_coins_' + uname, String(Math.max(0, Math.floor(res.new_coins))));
      }
      emitProfileSynced({ username: uname, coins: res.new_coins });
      return res;
    }
  }
  recordWheelSpin(uname, award);
  return { ok: true, new_coins: getCoins(uname) };
}

// 12 Funtopia-inspired Wheel Tokens (less rare drop weights + infinite for Owner)
export const WHEEL_TOKENS = [
  { id: 'common', name: 'Common', icon: '🪙', color: '#94a3b8', weight: 26, value: 50 },
  { id: 'uncommon', name: 'Uncommon', icon: '🟢', color: '#22c55e', weight: 20, value: 100 },
  { id: 'rare', name: 'Rare', icon: '🔵', color: '#3b82f6', weight: 15, value: 200 },
  { id: 'super_rare', name: 'Super Rare', icon: '🟣', color: '#a855f7', weight: 11, value: 350 },
  { id: 'king', name: 'King', icon: '👑', color: '#eab308', weight: 7, value: 600 },
  { id: 'galactic', name: 'Galactic', icon: '🌌', color: '#6366f1', weight: 5, value: 850 },
  { id: 'universal', name: 'Universal', icon: '🪐', color: '#06b6d4', weight: 4, value: 1200 },
  { id: 'pumpkin', name: 'Pumpkin Shop', icon: '🎃', color: '#f97316', weight: 3, value: 750 },
  { id: 'scout', name: 'Scout', icon: '🧭', color: '#14b8a6', weight: 3, value: 500 },
  { id: 'dr_pepper', name: 'Dr. Pepper', icon: '🥤', color: '#be123c', weight: 2.5, value: 900 },
  { id: 'skull', name: 'Skull', icon: '💀', color: '#cbd5e1', weight: 2, value: 1000 },
  { id: 'glitch', name: 'Glitch', icon: '⚡', color: '#ec4899', weight: 1.5, value: 1500 },
];

export function hasInfiniteTokens(username) {
  return isOwner(username);
}

export function getTokens(username) {
  const uname = resolveUsername(username);
  return uname ? readJsonObject('bv_tokens_' + uname, {}) : {};
}

export function giveToken(username, tokenId, count = 1) {
  const uname = resolveUsername(username);
  if (!uname || !tokenId) return 0;
  const bag = getTokens(uname);
  bag[tokenId] = Math.max(0, (bag[tokenId] || 0) + Math.floor(count));
  safeSetItem('bv_tokens_' + uname, JSON.stringify(bag));
  syncIfActive(uname, { tokens: bag });
  return bag[tokenId];
}

export function consumeToken(username, tokenId) {
  const uname = resolveUsername(username);
  if (!uname) return { ok: false, error: 'Sign in required' };
  const tok = WHEEL_TOKENS.find(t => t.id === tokenId);
  if (!tok) return { ok: false, error: 'Unknown token' };
  const inf = hasInfiniteTokens(uname);
  const bag = getTokens(uname);
  if (!inf && (bag[tokenId] || 0) < 1) {
    return { ok: false, error: 'You do not have this token yet' };
  }
  if (!inf) {
    bag[tokenId] -= 1;
    safeSetItem('bv_tokens_' + uname, JSON.stringify(bag));
    syncIfActive(uname, { tokens: bag });
  }
  return { ok: true, token: tok, infinite: inf };
}

export function redeemToken(username, tokenId) {
  const res = consumeToken(username, tokenId);
  if (!res.ok) return res;
  addCoins(username, res.token.value, { source: 'token_redeem' });
  return res;
}

export function rollRandomToken(minIndex = 0) {
  const pool = WHEEL_TOKENS.slice(Math.max(0, minIndex));
  const total = pool.reduce((s, t) => s + t.weight, 0);
  let r = Math.random() * total;
  for (const t of pool) {
    r -= t.weight;
    if (r <= 0) return t;
  }
  return pool[0];
}

// Admin & Owner Mode (role derived from profiles.role / session)
const BADGES_KEY = 'bv_custom_badges';
const SITE_KEY = 'bv_site_settings';
const LOG_KEY = 'bv_mod_log';

export const BUILTIN_BADGES = [
  { id: 'obby_champ', name: 'Obby Champ', icon: '🏆', color: '#f59e0b', desc: 'Beat Mega Obby' },
  { id: 'creator', name: 'Creator', icon: '🔨', color: '#3b82f6', desc: 'Saved a Build Studio world' },
  { id: 'tycoon', name: 'DashBitz Tycoon', icon: '💎', color: '#22d3ee', desc: 'Held 5,000 DashBitz' },
  { id: 'social', name: 'Social Butterfly', icon: '🦋', color: '#ec4899', desc: 'Added friends on DashBlox' },
  { id: 'first_win', name: 'First Victory', icon: '🥇', color: '#22c55e', desc: 'Won or finished any DashBlox world' },
  { id: 'streak_3', name: '3-Day Streak', icon: '🔥', color: '#f97316', desc: 'Claimed 3 daily bonuses in a row' },
  { id: 'level_5', name: 'Rising Star', icon: '⭐', color: '#a855f7', desc: 'Reached Level 5' },
  { id: 'collector', name: 'Style Collector', icon: '🎒', color: '#0ea5e9', desc: 'Owned 5 Marketplace items' },
  { id: 'starter_hero', name: 'DashBlox Explorer', icon: '🚀', color: '#14b8a6', desc: 'Completed the Starter Adventure' },
  { id: 'doom_slayer', name: 'Giggle Explorer', icon: '🎉', color: '#f97316', desc: 'Explore Dungeon 3 in DOOMBLOX' },
  { id: 'squad_starter', name: 'Squad Starter', icon: '🤝', color: '#22c55e', desc: 'Invited 1 friend to DashBlox' },
  { id: 'party_host', name: 'Party Host', icon: '🚩', color: '#06b6d4', desc: 'Invited 3 friends to DashBlox' },
  { id: 'viral_ambassador', name: 'Viral Ambassador', icon: '🌠', color: '#e879f9', desc: 'Invited 5 friends to DashBlox' },
  { id: 'dashblox_legend', name: 'DashBlox Legend', icon: '🦊', color: '#a855f7', desc: 'Invited 10 friends to DashBlox' },
  { id: 'universe_architect', name: 'Universe Architect', icon: '🌌', color: '#f59e0b', desc: 'Invited 25 friends to DashBlox' },
  // Secret Easter Egg Badges
  { id: 'secret_konami', name: '1986 Protocol', icon: '🕹️', color: '#22d3ee', desc: 'Entered the legendary Konami Code', secret: true },
  { id: 'secret_void', name: 'Void Walker', icon: '🧱', color: '#38bdf8', desc: 'Cracked open the 404 Voxel Void', secret: true },
  { id: 'secret_mantis', name: 'Port 2 Mind Reader', icon: '🔮', color: '#c084fc', desc: 'Survived the fourth-wall Sanity Glitch', secret: true },
  { id: 'secret_cow', name: 'Cow Level Survivor', icon: '🐄', color: '#facc15', desc: 'Discovered the secret that does not exist', secret: true },
  { id: 'secret_architect', name: 'Glitch Architect', icon: '🗝️', color: '#f43f5e', desc: 'Unlocked 5+ secrets in the Glitch Codex', secret: true },
  // Bend It Like Jackson Badges
  { id: 'bendit_messi', name: 'La Pulga #10', icon: '🐐', color: '#74acdf', desc: 'Unlocked Lionel Messi #10 in Bend It Like Jackson' },
  { id: 'bendit_dibu', name: 'Golden Glove #23', icon: '🧤', color: '#facc15', desc: 'Unlocked Emiliano "Dibu" Martínez #23 in Bend It Like Jackson' },
  { id: 'bendit_cup', name: 'Jackson Cup Champ', icon: '🏆', color: '#4ade80', desc: 'Won the Jackson Cup Final in Bend It Like Jackson' },
  // 1984 Macintosh & Othello Badges
  { id: 'mac_pioneer', name: 'Welcome to Macintosh', icon: '🖥️', color: '#000000', desc: 'Activated the 1984 Classic Macintosh Theme', secret: true },
  { id: 'dogcow_moof', name: 'Moof!', icon: '🐶', color: '#334155', desc: 'Found Clarus the Dogcow in Page Setup', secret: true },
  { id: 'othello_win', name: '1984 Reversi Winner', icon: '⚫', color: '#0f172a', desc: 'Beat the Macintosh at Classic Othello' },
  { id: 'othello_grandmaster', name: 'Grandmaster 68000', icon: '👑', color: '#facc15', desc: 'Defeated Macintosh Othello on Grandmaster' },
  { id: 'othello_corner', name: 'Corner Strategist', icon: '📐', color: '#38bdf8', desc: 'Won Othello while holding a corner square' },
  // Trembling Earth: Tales of Beaumont County Badges
  { id: 'trembling_well', name: 'Well Survivor', icon: '🪣', color: '#38bdf8', desc: 'Defeated Elder Vance & escaped Okefenokee Moon (Act II)' },
  { id: 'trembling_monks', name: 'Beaumont Stand', icon: '🔥', color: '#fb923c', desc: 'Defeated Luther Monks in Summer ’67 (Act III)' },
  { id: 'trembling_staircase', name: 'Keeper of the Staircase', icon: '🌕', color: '#c084fc', desc: 'Defeated Holwak-í and cleared Act IV of Trembling Earth' },
  { id: 'trembling_author', name: 'Ogeechee Chronicler', icon: '📖', color: '#fde047', desc: 'Uncovered 3+ Buck Brinson Author’s Notes in Trembling Earth', secret: true },
];

export function getUnlockedBadges(username) {
  const uname = resolveUsername(username);
  if (!uname) return [];
  const u = getUsers()[String(uname).toLowerCase()];
  const userBadges = Array.isArray(u?.badges) ? u.badges : [];
  const localBadges = readJsonStorage('bv_badges_' + uname, []);
  return [...new Set([...userBadges, ...(Array.isArray(localBadges) ? localBadges : [])])];
}

export function unlockBadge(username, badgeId) {
  const uname = resolveUsername(username);
  if (!uname || !badgeId) return { unlocked: false, badge: null };
  const current = getUnlockedBadges(uname);
  const badge = BUILTIN_BADGES.find((b) => b.id === badgeId) || getCustomBadges().find((b) => b.id === badgeId) || { id: badgeId, name: badgeId, icon: '🏅', color: '#f59e0b', desc: '' };
  if (current.includes(badgeId)) return { unlocked: false, badge };
  const next = [...current, badgeId];
  safeSetItem('bv_badges_' + uname, JSON.stringify(next));
  const users = getUsers();
  const u = users[String(uname).toLowerCase()];
  if (u) {
    u.badges = next;
    saveUsers(users);
  }
  syncProgressionMeta(uname);
  return { unlocked: true, badge };
}

export function checkAutoBadges(username, ctx = {}) {
  if (!username) return [];
  const unlockedNow = [];
  const tryUnlock = (id, cond) => {
    if (!cond) return;
    const res = unlockBadge(username, id);
    if (res.unlocked && res.badge) unlockedNow.push(res.badge);
  };
  const coins = ctx.coins ?? getCoins(username);
  const ownedCount = ctx.ownedCount ?? getOwnedItems(username).length;
  const friendsCount = ctx.friendsCount ?? getFriends(username).length;
  const level = ctx.level ?? getLevelInfo(getXp(username)).level;
  const streak = ctx.streak ?? getDailyStreak(username).streak;

  tryUnlock('tycoon', coins >= 5000);
  tryUnlock('collector', ownedCount >= 5);
  tryUnlock('social', friendsCount >= 1);
  tryUnlock('level_5', level >= 5);
  tryUnlock('streak_3', streak >= 3);
  tryUnlock('obby_champ', !!ctx.obbyWin || !!ctx.obbyWon);
  tryUnlock('creator', !!ctx.buildSaved);
  tryUnlock('first_win', !!ctx.firstWin || !!ctx.obbyWin || !!ctx.obbyWon);
  return unlockedNow;
}

export const STARTER_STEPS = [
  { id: 'customize', label: 'Customize your Avatar', icon: '🎨' },
  { id: 'play_game', label: 'Play any DashBlox World', icon: '🎮' },
  { id: 'spin_wheel', label: 'Spin the Daily Wheel', icon: '🎡' },
];

export function getStarterAdventure(username) {
  const uname = resolveUsername(username);
  if (!uname) return { steps: { customize: false, play_game: false, spin_wheel: false }, completedCount: 0, allDone: false, claimed: false };
  const raw = readJsonStorage('bv_starter_' + uname, {});
  const steps = {
    customize: !!raw?.steps?.customize,
    play_game: !!raw?.steps?.play_game,
    spin_wheel: !!raw?.steps?.spin_wheel,
  };
  const completedCount = Object.values(steps).filter(Boolean).length;
  return {
    steps,
    completedCount,
    allDone: completedCount === STARTER_STEPS.length,
    claimed: !!raw?.claimed,
  };
}

export function completeStarterStep(username, stepId) {
  const uname = resolveUsername(username);
  if (!uname || !STARTER_STEPS.some((s) => s.id === stepId)) return getStarterAdventure(uname);
  const cur = getStarterAdventure(uname);
  if (cur.steps[stepId]) return cur;
  const next = { steps: { ...cur.steps, [stepId]: true }, claimed: cur.claimed };
  safeSetItem('bv_starter_' + uname, JSON.stringify(next));
  syncProgressionMeta(uname);
  return getStarterAdventure(uname);
}

export function claimStarterReward(username) {
  if (!username) return { ok: false, error: 'Sign in required' };
  const cur = getStarterAdventure(username);
  if (!cur.allDone) return { ok: false, error: 'Complete all 3 starter steps first!' };
  if (cur.claimed) return { ok: false, error: 'Starter reward already claimed!' };
  safeSetItem('bv_starter_' + username, JSON.stringify({ steps: cur.steps, claimed: true }));
  addCoins(username, 100, { source: 'starter_reward' });
  const xpRes = awardXp(username, 30);
  const badgeRes = unlockBadge(username, 'starter_hero');
  syncProgressionMeta(username);
  return { ok: true, coins: 100, xp: 30, badge: badgeRes.badge, xpRes };
}

export function recordWorldPlayed(username, worldId, worldLabel, worldHref) {
  const uname = resolveUsername(username);
  if (!uname || !worldId) return;
  safeSetItem('bv_last_world_' + uname, JSON.stringify({
    id: worldId,
    label: worldLabel || worldId,
    href: worldHref || 'play.html',
    ts: Date.now(),
  }));
  completeStarterStep(uname, 'play_game');
  const data = getChallenges(uname);
  if (!data.worlds.includes(worldId)) {
    data.worlds.push(worldId);
    data.progress.worlds_played = data.worlds.length;
    safeSetItem('bv_chal_' + username, JSON.stringify(data));
    syncProgressionMeta(username);
  }
}

export function getLastWorld(username) {
  if (!username) return null;
  const raw = readJsonStorage('bv_last_world_' + username, null);
  return raw && raw.href ? raw : null;
}

export function getRole(username) {
  if (!username) return 'player';
  const key = String(username).trim().toLowerCase();
  if (key === 'blitz') return 'owner';
  if (key === 'bro') return 'admin';
  const u = getUsers()[key];
  let role = 'player';
  if (u && u.role) {
    role = normalizeRole(u.role, 'player');
  } else {
    const rawSession = readJsonObject(SESSION_KEY, null);
    if (rawSession && !rawSession.guest && String(rawSession.username || '').trim().toLowerCase() === key && rawSession.role) {
      role = normalizeRole(rawSession.role, 'player');
    }
  }
  return role === 'owner' ? 'admin' : role;
}

export function isOwner(username) {
  return getRole(username) === 'owner';
}

export function setRole(username, role) {
  if (!username || isOwner(username)) return false;
  const users = getUsers();
  const key = String(username).trim().toLowerCase();
  if (key === 'bro') return false;
  const nextRole = ['admin', 'mod', 'player'].includes(role) ? role : 'player';
  if (!users[key]) {
    users[key] = {
      username: String(username).trim(),
      displayName: String(username).trim(),
      avatarColor: AVATAR_COLORS[key.length % AVATAR_COLORS.length],
      role: nextRole,
      roleExplicit: true,
      created: Date.now(),
    };
  } else {
    users[key].role = nextRole;
    users[key].roleExplicit = true;
  }
  saveUsers(users);
  setCloudRole(username, nextRole);
  return true;
}

export function isAdmin(username) {
  const role = getRole(username);
  return role === 'owner' || role === 'admin';
}

export function getAllUsers() {
  const users = getUsers();
  return Object.values(users).map(u => ({
    username: u.username,
    displayName: u.displayName || u.username,
    avatarColor: u.avatarColor || AVATAR_COLORS[0],
    role: getRole(u.username),
    verified: !!u.verified,
    banned: !!u.banned,
    banReason: u.banReason || '',
    coins: getCoins(u.username),
    badges: Array.isArray(u.badges) ? u.badges : [],
    created: u.created || 0,
  }));
}

export function setVerified(username, verified) {
  const users = getUsers();
  const u = users[String(username || '').toLowerCase()];
  if (!u) return false;
  u.verified = !!verified;
  saveUsers(users);
  if (typeof updateCloudUserRole === 'function') {
    updateCloudUserRole(users[key].username, nextRole).catch(() => {});
  }
  const cur = getSession();
  if (cur && String(cur.username || '').toLowerCase() === key) {
    cur.role = nextRole;
    safeSetItem(SESSION_KEY, JSON.stringify(cur));
  }
  return true;
}

export function setBanned(username, banned, reason = '') {
  if (!username || isOwner(username)) return false;
  const users = getUsers();
  const cleanName = String(username).trim();
  const key = cleanName.toLowerCase();
  if (!users[key]) {
    users[key] = {
      username: cleanName,
      displayName: cleanName,
      avatarColor: AVATAR_COLORS[key.length % AVATAR_COLORS.length],
      role: 'player',
      created: Date.now(),
    };
  }
  users[key].banned = !!banned;
  users[key].banReason = banned ? String(reason || '').trim() : '';
  saveUsers(users);
  cloudSetBanned(cleanName, !!banned, users[key].banReason).catch(() => {});
  return true;
}

export function getCustomBadges() {
  return readJsonArray(BADGES_KEY, []);
}

export function createCustomBadge({ name, icon, color, desc }) {
  const cleanName = String(name || '').trim().slice(0, 30);
  if (!cleanName) return null;
  const badges = getCustomBadges();
  const id = 'custom_' + Date.now().toString(36);
  const badge = {
    id,
    name: cleanName,
    icon: String(icon || '🏅').trim().slice(0, 4) || '🏅',
    color: /^#[0-9a-f]{6}$/i.test(color || '') ? color : '#888888',
    desc: String(desc || '').trim().slice(0, 100),
  };
  badges.push(badge);
  safeSetItem(BADGES_KEY, JSON.stringify(badges));
  saveCloudSiteSettings({ custom_badges: badges }).catch(() => {});
  return badge;
}

export function deleteCustomBadge(id) {
  const badges = getCustomBadges().filter(b => b.id !== id);
  safeSetItem(BADGES_KEY, JSON.stringify(badges));
  saveCloudSiteSettings({ custom_badges: badges }).catch(() => {});
}

export function grantBadge(username, badgeId) {
  const users = getUsers();
  const cleanName = String(username || '').trim();
  if (!cleanName || !badgeId) return false;
  const u = users[cleanName.toLowerCase()];
  if (u) {
    u.badges = Array.isArray(u.badges) ? u.badges : [];
    if (!u.badges.includes(badgeId)) u.badges.push(badgeId);
    saveUsers(users);
    safeSetItem('bv_badges_' + u.username, JSON.stringify([...new Set([...getUnlockedBadges(u.username), badgeId])]));
    cloudSetBadge(u.username, badgeId, true).catch(() => {});
    return true;
  }
  cloudSetBadge(cleanName, badgeId, true).catch(() => {});
  return true;
}

export function revokeBadge(username, badgeId) {
  const users = getUsers();
  const cleanName = String(username || '').trim();
  if (!cleanName || !badgeId) return false;
  const u = users[cleanName.toLowerCase()];
  if (u && Array.isArray(u.badges)) {
    u.badges = u.badges.filter(id => id !== badgeId);
    saveUsers(users);
    const localBadges = readJsonStorage('bv_badges_' + u.username, []);
    if (Array.isArray(localBadges)) {
      safeSetItem('bv_badges_' + u.username, JSON.stringify(localBadges.filter(id => id !== badgeId)));
    }
    cloudSetBadge(u.username, badgeId, false).catch(() => {});
    return true;
  }
  cloudSetBadge(cleanName, badgeId, false).catch(() => {});
  return true;
}

export function getSiteSettings() {
  const raw = readJsonObject(SITE_KEY, {});
  return {
    announcement: typeof raw.announcement === 'string' ? raw.announcement.slice(0, 200) : '',
    maintenance: !!raw.maintenance,
    version: typeof raw.version === 'string' ? raw.version : 'Beta · 1.0',
    games: raw.games && typeof raw.games === 'object' && !Array.isArray(raw.games) ? raw.games : {},
  };
}

export function saveSiteSettings(patch) {
  const cur = getSiteSettings();
  const next = { ...cur, ...patch };
  safeSetItem(SITE_KEY, JSON.stringify(next));
  saveCloudSiteSettings(patch).then((res) => {
    if (res?.ok && res.settings) {
      safeSetItem(SITE_KEY, JSON.stringify({
        announcement: res.settings.announcement ?? next.announcement,
        maintenance: !!res.settings.maintenance,
        version: res.settings.version ?? next.version,
        games: res.settings.games ?? next.games,
      }));
      if (Array.isArray(res.settings.custom_badges)) {
        safeSetItem(BADGES_KEY, JSON.stringify(res.settings.custom_badges));
      }
    }
  }).catch(() => {});
  return next;
}

export async function syncSiteSettingsFromCloud() {
  const cloud = await fetchCloudSiteSettings();
  if (!cloud) return null;
  const merged = {
    announcement: typeof cloud.announcement === 'string' ? cloud.announcement.slice(0, 200) : '',
    maintenance: !!cloud.maintenance,
    version: typeof cloud.version === 'string' ? cloud.version : 'Beta · 1.0',
    games: cloud.games && typeof cloud.games === 'object' && !Array.isArray(cloud.games) ? cloud.games : {},
  };
  safeSetItem(SITE_KEY, JSON.stringify(merged));
  if (Array.isArray(cloud.custom_badges)) {
    safeSetItem(BADGES_KEY, JSON.stringify(cloud.custom_badges));
  }
  return merged;
}

export function getModLog() {
  return readJsonArray(LOG_KEY, []);
}

export function addModLog(actor, action, target, detail = '') {
  const log = getModLog();
  log.unshift({
    ts: Date.now(),
    actor: sanitizeDisplayName(actor, 'system'),
    action: String(action || '').slice(0, 64),
    target: String(target || '').slice(0, 64),
    detail: String(detail || '').slice(0, 200),
  });
  safeSetItem(LOG_KEY, JSON.stringify(log.slice(0, 60)));
}

export function dashBitzRain(amount) {
  const n = Math.max(1, Math.min(1000, Math.floor(Number(amount) || 0)));
  const users = getUsers();
  Object.values(users).forEach(u => addCoins(u.username, n, { skipCloud: true }));
  cloudDashBitzRain(n).catch(() => {});
  return Object.keys(users).length;
}

export function adminResetAvatar(username) {
  const users = getUsers();
  const u = users[String(username || '').toLowerCase()];
  if (!u) return false;
  u.avatarColor = AVATAR_COLORS[0];
  u.skinTone = SKIN_TONES[0];
  u.pantsColor = PANTS_COLORS[0];
  u.hairStyle = 'spiky';
  u.hairColor = HAIR_COLORS[0];
  u.faceStyle = 'happy';
  u.eyeColor = EYE_COLORS[0];
  u.shoeColor = SHOE_COLORS[0];
  saveUsers(users);
  const s = getSession();
  if (s && s.username.toLowerCase() === u.username.toLowerCase()) startSession(u);
  return true;
}

export function getOutfits(username) {
  const uname = resolveUsername(username);
  if (!uname) return [null, null, null];
  try {
    const arr = JSON.parse(safeGetItem('bv_outfits_' + uname));
    if (Array.isArray(arr)) return [arr[0] || null, arr[1] || null, arr[2] || null];
  } catch { /* ignore */ }
  return [null, null, null];
}

export function saveOutfit(username, slotIndex, outfit) {
  if (!username || slotIndex < 0 || slotIndex > 2) return getOutfits(username);
  const list = getOutfits(username);
  list[slotIndex] = { ...outfit, savedAt: Date.now() };
  safeSetItem('bv_outfits_' + username, JSON.stringify(list));
  syncIfActive(username, { outfits: list });
  return list;
}

export function deleteOutfit(username, slotIndex) {
  if (!username || slotIndex < 0 || slotIndex > 2) return getOutfits(username);
  const list = getOutfits(username);
  list[slotIndex] = null;
  safeSetItem('bv_outfits_' + username, JSON.stringify(list));
  syncIfActive(username, { outfits: list });
  return list;
}

export function adminResetDailies(username) {
  safeRemoveItem('bv_daily_' + username);
  safeRemoveItem('bv_wheel_' + username);
  safeRemoveItem('bv_wheel_ts_' + username);
  safeRemoveItem('bv_chal_' + username);
  syncIfActive(username, { challenges: {} });
}

export function adminUnlockAll(username, itemIds) {
  const isBlitz = String(username || '').trim().toLowerCase() === 'blitz';
  const filtered = (itemIds || []).filter((id) => isBlitz || !BLITZ_MYTHIC_IDS.includes(id));
  safeSetItem('bv_owned_' + username, JSON.stringify(filtered));
  const maxUps = {};
  UPGRADES.forEach(u => { maxUps[u.id] = u.max; });
  safeSetItem('bv_upgrades_' + username, JSON.stringify(maxUps));
  cloudAdminUnlockAll(username, filtered).catch(() => {});
}

export { AVATAR_COLORS, SKIN_TONES, PANTS_COLORS, HAIR_STYLES, HAIR_COLORS, FACE_STYLES, EYE_COLORS, SHOE_COLORS };

// --- Referral & Viral Invite Rewards System ---
const PENDING_REF_KEY = 'bv_pending_ref';

export const REFERRAL_TIERS = [
  { id: 'tier_1', req: 1, label: 'Squad Starter', coins: 100, itemId: null, itemName: null, badgeId: 'squad_starter', icon: '🤝' },
  { id: 'tier_3', req: 3, label: 'Party Host', coins: 300, itemId: 'cape_squad', itemName: 'Squad Banner Cape', badgeId: 'party_host', icon: '🚩' },
  { id: 'tier_5', req: 5, label: 'Viral Ambassador', coins: 600, itemId: 'aura_hypernova', itemName: 'Hypernova Aura', badgeId: 'viral_ambassador', icon: '🌠' },
  { id: 'tier_10', req: 10, label: 'DashBlox Legend', coins: 1500, itemId: 'pet_galaxy_fox', itemName: 'Galaxy Fox Pet (+20% DB/XP)', badgeId: 'dashblox_legend', icon: '🦊' },
  { id: 'tier_25', req: 25, label: 'Universe Architect', coins: 5000, itemId: 'skin_cosmic', itemName: 'Cosmic Prism Pack', badgeId: 'universe_architect', icon: '🌌' },
];

export function capturePendingReferral(searchStr = typeof location !== 'undefined' ? location.search : '') {
  try {
    const params = new URLSearchParams(searchStr);
    const raw = (params.get('ref') || params.get('invite') || '').trim();
    if (raw && /^[A-Za-z0-9_]{3,20}$/.test(raw)) {
      safeSetItem(PENDING_REF_KEY, raw);
      return raw;
    }
  } catch {
    // Ignore invalid URL search
  }
  return getPendingReferral();
}

export function getPendingReferral() {
  return safeGetItem(PENDING_REF_KEY) || '';
}

export function clearPendingReferral() {
  safeRemoveItem(PENDING_REF_KEY);
}

export function getReferralLink(username, worldPath = '') {
  const origin = typeof location !== 'undefined' && location.origin && location.origin !== 'null'
    ? location.origin
    : 'https://dashblox.pages.dev';
  const cleanUser = encodeURIComponent(String(username || '').trim());
  if (worldPath) {
    const cleanPath = String(worldPath).replace(/^\/+/, '');
    return `${origin}/${cleanPath}${cleanPath.includes('?') ? '&' : '?'}ref=${cleanUser}`;
  }
  return `${origin}/?ref=${cleanUser}`;
}

export function getReferralState(username) {
  const uname = resolveUsername(username);
  if (!uname) {
    return { referralCode: '', referralCount: 0, milestones: [], referredBy: null, referrals: [], topInviters: [] };
  }
  const raw = readJsonStorage('bv_ref_state_' + uname, {});
  return {
    referralCode: raw.referralCode || uname,
    referralCount: Number(raw.referralCount) || 0,
    milestones: Array.isArray(raw.milestones) ? raw.milestones : [],
    referredBy: raw.referredBy || null,
    referredById: raw.referredById || null,
    referrals: Array.isArray(raw.referrals) ? raw.referrals : [],
    topInviters: Array.isArray(raw.topInviters) ? raw.topInviters : [],
  };
}

function saveReferralState(username, patch) {
  if (!username) return;
  const cur = getReferralState(username);
  safeSetItem('bv_ref_state_' + username, JSON.stringify({ ...cur, ...patch }));
}

export async function claimReferralCode(username, code) {
  const uname = resolveUsername(username);
  const cleanCode = String(code || '').trim();
  if (!uname) return { ok: false, error: 'Please sign in first' };
  if (!cleanCode) return { ok: false, error: 'Enter an invite code' };
  if (cleanCode.toLowerCase() === String(uname).toLowerCase()) {
    return { ok: false, error: 'You cannot invite yourself!' };
  }

  const curState = getReferralState(uname);
  if (curState.referredBy || curState.referredById) {
    return { ok: false, error: 'Welcome invite bonus already claimed!' };
  }

  // Try authoritative Supabase RPC first
  const cloudRes = await cloudClaimReferral(cleanCode);
  if (cloudRes && cloudRes.ok) {
    if (typeof cloudRes.new_coins === 'number') {
      setCoins(uname, cloudRes.new_coins, { skipCloud: true });
    } else {
      addCoins(uname, cloudRes.bonus_coins || 100, { skipCloud: true });
    }
    const xpRes = awardXp(uname, cloudRes.bonus_xp || 50);
    giveToken(uname, cloudRes.token || 'uncommon', 1);
    const refUser = cloudRes.referrer_username || cleanCode;
    // Mirror friendship locally
    try { addFriend(uname, refUser); } catch {}
    saveReferralState(uname, { referredBy: refUser });
    clearPendingReferral();
    return { ...cloudRes, xpRes };
  }

  // If Supabase explicitly rejected (not offline/missing RPC), return that error
  if (cloudRes && !cloudRes.offline && !cloudRes.rpcMissing) {
    return cloudRes;
  }

  // Local fallback (offline / guest / local dev without migration applied)
  const users = getUsers();
  const target = Object.values(users).find(u => u.username.toLowerCase() === cleanCode.toLowerCase());
  const refName = target ? target.username : cleanCode;

  addCoins(uname, 100, { skipCloud: true });
  const xpRes = awardXp(uname, 50);
  giveToken(uname, 'uncommon', 1);
  saveReferralState(uname, { referredBy: refName });

  try { addFriend(uname, refName); } catch {}

  if (target) {
    addCoins(target.username, 150, { skipCloud: true });
    awardXp(target.username, 75);
    giveToken(target.username, 'rare', 1);
    const tState = getReferralState(target.username);
    const nextRefs = [{ referred_username: uname, referrer_bonus_coins: 150, created_at: new Date().toISOString() }, ...tState.referrals];
    saveReferralState(target.username, {
      referralCount: tState.referralCount + 1,
      referrals: nextRefs,
    });
    try { addFriend(target.username, uname); } catch {}
  }

  clearPendingReferral();
  return { ok: true, referrer_username: refName, bonus_coins: 100, bonus_xp: 50, token: 'uncommon', xpRes };
}

export async function claimReferralMilestone(username, tierId) {
  const uname = resolveUsername(username);
  if (!uname) return { ok: false, error: 'Please sign in first' };
  const tier = REFERRAL_TIERS.find(t => t.id === tierId);
  if (!tier) return { ok: false, error: 'Unknown milestone tier' };

  const cur = getReferralState(uname);
  if (cur.milestones.includes(tierId)) {
    return { ok: false, error: 'Milestone already claimed' };
  }

  const cloudRes = await cloudClaimReferralMilestone(tierId);
  if (cloudRes && cloudRes.ok) {
    if (typeof cloudRes.new_coins === 'number') {
      setCoins(uname, cloudRes.new_coins, { skipCloud: true });
    } else {
      addCoins(uname, tier.coins, { skipCloud: true });
    }
    if (tier.itemId) {
      const owned = getOwnedItems(uname);
      if (!owned.includes(tier.itemId)) {
        owned.push(tier.itemId);
        safeSetItem('bv_owned_' + uname, JSON.stringify(owned));
      }
    }
    const badgeRes = tier.badgeId ? unlockBadge(uname, tier.badgeId) : { badge: null };
    const xpRes = awardXp(username, tier.req * 25);
    saveReferralState(username, { milestones: [...cur.milestones, tierId] });
    return { ok: true, tier, coins: tier.coins, itemId: tier.itemId, badge: badgeRes.badge, xpRes };
  }

  if (cloudRes && !cloudRes.offline && !cloudRes.rpcMissing) {
    return cloudRes;
  }

  // Local fallback
  if (cur.referralCount < tier.req) {
    return { ok: false, error: `Invite ${tier.req} friends to unlock this reward!` };
  }
  addCoins(username, tier.coins, { skipCloud: true });
  if (tier.itemId) {
    const owned = getOwnedItems(username);
    if (!owned.includes(tier.itemId)) {
      owned.push(tier.itemId);
      safeSetItem('bv_owned_' + username, JSON.stringify(owned));
    }
  }
  const badgeRes = tier.badgeId ? unlockBadge(username, tier.badgeId) : { badge: null };
  const xpRes = awardXp(username, tier.req * 25);
  saveReferralState(username, { milestones: [...cur.milestones, tierId] });
  return { ok: true, tier, coins: tier.coins, itemId: tier.itemId, badge: badgeRes.badge, xpRes };
}

export async function fetchReferralSummary(username) {
  const local = getReferralState(username);
  const cloud = await cloudGetReferralSummary();
  if (!cloud) return local;
  const merged = {
    referralCode: cloud.referral_code || local.referralCode || username,
    referralCount: cloud.authenticated ? Math.max(local.referralCount, Number(cloud.referral_count) || 0) : local.referralCount,
    milestones: Array.isArray(cloud.referral_milestones) && cloud.referral_milestones.length
      ? [...new Set([...local.milestones, ...cloud.referral_milestones])]
      : local.milestones,
    referredBy: cloud.referred_by_username || local.referredBy,
    referrals: Array.isArray(cloud.referrals) && cloud.referrals.length ? cloud.referrals : local.referrals,
    topInviters: Array.isArray(cloud.top_inviters) ? cloud.top_inviters : local.topInviters,
  };
  if (username) saveReferralState(username, merged);
  return merged;
}
