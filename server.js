import express from 'express';
import WebSocket, { WebSocketServer } from 'ws';
import http from 'http';
import { createClient } from '@supabase/supabase-js';
import { createNews } from './news.js';
import { createUgc, ugcState } from './ugc.js';
import { createHacker } from './hacker.js';
import { createFunAI } from './funai.js';
import { createSuggestions } from './suggestions.js';
import { createCalling } from './calling.js';
import { createVerify } from './verify.js';
import { linkParentChild } from './family.js';
import { seedDashblox } from './dashblox.js';
import { seedVoxelrush } from './voxelrush.js';
import { actingParentCol, actingSessions, clearActingSession, forbidActing, dmsActingCol } from './parent.js';
import { createGameVerify } from './gameverify.js';
import { createForums } from './forums.js';
import { BAD, ageYears, ageGroupOf, isAdultUser, isChildUser, canSwear, safetyFilter, chatFilter, validEmail, validBirthday, adultChildBlocked } from './safety.js';
import { createVersion } from './version.js';
import { createTrade } from './trade.js';
import { createTwoUi } from './twoui.js';
import { createTokens, rollTokenDrop } from './tokens.js';
import path from 'path';
import fs from 'fs';
import crypto from 'crypto';
import { fileURLToPath } from 'url';
import { templates, shooterArena, shooterFort, shooterRooftop, GEN_GAMES } from './public/js/worlds.js';
import { PARTY_PRIZE, PARTY_GOAL, seedPartyGames, endPartyGames } from './party.js';
import { ITEM, CATALOG, DEFAULT_AVATAR, ECON, BADGES, UGC_TEMPLATES, UGC_MAX_PRICE, UGC_CREATOR_CUT } from './public/js/catalog.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ADMINS = (process.env.FF_ADMINS || 'fun').split(',').map(s => s.trim().toLowerCase()).filter(Boolean);
const PORT = process.env.PORT || 3000;
const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_KEY = process.env.SUPABASE_KEY;

if (!SUPABASE_URL || !SUPABASE_KEY) {
  console.error('ERROR: SUPABASE_URL or SUPABASE_KEY environment variable is not set!');
  process.exit(1);
}

const supabase = createClient(SUPABASE_URL, SUPABASE_KEY, { realtime: { transport: WebSocket } });
const SUPABASE_SERVICE_KEY = process.env.SUPABASE_SERVICE_KEY;
const supabaseAdmin = SUPABASE_SERVICE_KEY ? createClient(SUPABASE_URL, SUPABASE_SERVICE_KEY, { realtime: { transport: WebSocket } }) : supabase;

let CUSTOM_BADGES = {};
async function loadCustomBadges() {
  try {
    const { data } = await supabase.from('badges').select('*');
    CUSTOM_BADGES = {};
    (data || []).forEach(b => { CUSTOM_BADGES[b.id] = b; });
  } catch (e) { console.error('Failed to load custom badges:', e.message); }
}
// UGC state lives in ugc.js (ugcState)
function ugcDef(row) {
  return { id: 'ugc_' + row.id, type: row.type, name: row.name, price: Number(row.price) || 0, color: row.color, template: row.template, model_url: row.model_url || null, model_transform: row.model_transform || null, creator: row.creator, sales: Number(row.sales) || 0, ugc: true };
}
// UGC custom 3D models (.glb) live in a public Supabase Storage bucket.
const UGC_BUCKET = 'ugc-models';
const UGC_GLB_MAX = 4 * 1024 * 1024;

function validUgcTransform(t) {
  if (!t) return null;
  const n = v => typeof v === 'number' && Number.isFinite(v);
  const dx = n(t.dx) ? t.dx : 0, dy = n(t.dy) ? t.dy : 0, dz = n(t.dz) ? t.dz : 0;
  const ry = n(t.ry) ? t.ry : 0, s = n(t.s) ? t.s : 1;
  if (Math.abs(dx) > 3 || Math.abs(dy) > 3 || Math.abs(dz) > 3) return 'Offset out of range (±3)';
  if (ry < 0 || ry > 360) return 'Spin out of range (0–360)';
  if (s < 0.2 || s > 3) return 'Size out of range (0.2–3)';
  return { dx, dy, dz, ry, s };
}
async function ensureUgcBucket() {
  try {
    // If the bucket already exists (e.g. created in the Supabase dashboard), that's enough — no create permission needed.
    const { data: existing } = await supabaseAdmin.storage.getBucket(UGC_BUCKET);
    if (existing) { ugcState.bucketOk = true; return; }
    const { error } = await supabaseAdmin.storage.createBucket(UGC_BUCKET, { public: true });
    if (error && !/exists|duplicate/i.test(error.message)) throw error;
    ugcState.bucketOk = true;
  } catch (e) { console.error('UGC bucket setup failed:', e.message); }
}
async function loadUgcItems() {
  try {
    const { data, error } = await supabase.from('ugc_items').select('*').eq('status', 'approved');
    if (error) throw error;
    ugcState.items = {};
    (data || []).forEach(r => { ugcState.items['ugc_' + r.id] = ugcDef(r); });
    ugcState.tableOk = true;
  } catch (e) { ugcState.tableOk = false; ugcState.items = {}; console.error('UGC table missing or unreadable:', e.message); }
}
const itemDef = id => ITEM[id] || ugcState.items[id];
function badgeDefs() {
  const defs = {};
  for (const [id, b] of Object.entries(BADGES)) defs[id] = { id, name: b.name, desc: b.desc, color: b.color, path: b.path, custom: false };
  for (const [id, b] of Object.entries(CUSTOM_BADGES)) defs[id] = { id, name: b.name, desc: b.desc || '', color: b.color || '#888', icon: b.icon || '🏅', image: b.image || '', custom: true };
  return defs;
}

// helper functions
const hash = (pw, salt) => crypto.scryptSync(pw, salt, 32).toString('hex');
const key = n => n.toLowerCase();
const money = u => ({ funtix: Number(u.funtix) || 0 });
const list = (u, field) => Array.isArray(u?.[field]) ? u[field] : [];
// Owner-granted moderators (used when the users.moderator column is missing).
const extraMods = new Set();
const extraOwners = new Set();
// Gifted FunPanel access (used when the users.funpanel column is missing).
// Gifting FunPanel also grants the mod-level powers its buttons need.
const funpanelGifted = new Set();
// Featured games (used when the games.featured column is missing).
const featuredGames = new Set();
async function setFeatured(id, on) {
  try {
    const { error } = await supabase.from('games').update({ featured: !!on }).eq('id', id);
    if (error) throw error;
    featuredGames.delete(id);
  } catch { on ? featuredGames.add(id) : featuredGames.delete(id); }
}
// games.featured / games.unpublished columns are added by Zayd in Supabase;
// until then, fall back gracefully so a missing column never breaks a page.
async function creatorGames(name) {
  try {
    const { data, error } = await supabase.from('games').select('id, visits').ilike('creator', key(name)).eq('unpublished', false);
    if (error) throw error;
    return data || [];
  } catch {
    const { data } = await supabase.from('games').select('id, visits').ilike('creator', key(name));
    return data || [];
  }
}
async function adminGamesList(q) {
  const run = async cols => {
    let query = supabase.from('games').select(cols).order('visits', { ascending: false }).limit(100);
    if (q) query = query.or(`name.ilike.%${q}%,creator.ilike.%${q}%`);
    return query;
  };
  let { data, error } = await run('id, name, creator, visits, likes, dislikes, unpublished, featured, created');
  if (error) ({ data, error } = await run('id, name, creator, visits, likes, dislikes, created'));
  if (error) throw error;
  return (data || []).map(g => ({ ...g, unpublished: !!g.unpublished, featured: !!g.featured || featuredGames.has(g.id) }));
}
// ---------- u173: cached game list (cuts Supabase egress) ----------
// The lobby used to pull EVERY game row (whole worlds + base64 thumbnails,
// ~7 MB) from Supabase on every open. Now the server keeps a light list in
// memory (names/stats only, refreshed at most every 5 min or right after a
// game write) and serves thumbnails itself from /api/thumb/<id>, fetched from
// Supabase once per game and cached by the browser forever (?v=hash).
const GL_TTL = 5 * 60 * 1000;
const gl = { rows: null, at: 0, busy: null, cols: ['id', 'name', 'creator', 'visits', 'likes', 'dislikes', 'updated', 'max_players', 'featured', 'unpublished', 'status', 'icon'] };
const thumbs = new Map(); // id -> { v, data } (data null = no thumbnail)
function thumbHash(t) { return crypto.createHash('md5').update(t).digest('hex').slice(0, 10); }
function setThumb(id, t) { thumbs.set(id, t ? { v: thumbHash(t), data: t } : { v: null, data: null }); }
async function loadLightGames() {
  for (let i = 0; i < 8; i++) {
    const sel = gl.cols.join(',') + ',sky:world->>sky,twoUi:world->twoUi';
    const { data, error } = await supabase.from('games').select(sel);
    if (!error) return data || [];
    const m = /games\.(\w+)/.exec(error.message || '') || /'(\w+)' column/.exec(error.message || '');
    if (m && gl.cols.includes(m[1]) && m[1] !== 'id') { gl.cols = gl.cols.filter(c => c !== m[1]); continue; }
    throw new Error(error.message);
  }
  throw new Error('game list: too many column retries');
}
async function refreshGameList() {
  const rows = (await loadLightGames()).map(r => ({ ...r, world: { sky: r.sky, twoUi: r.twoUi } }));
  const need = rows.filter(r => !thumbs.has(r.id)).map(r => r.id);
  for (let i = 0; i < need.length; i += 40) {
    const ids = need.slice(i, i + 40);
    const { data } = await supabase.from('games').select('id,thumbnail').in('id', ids);
    const got = new Map((data || []).map(d => [d.id, d.thumbnail]));
    for (const id of ids) setThumb(id, got.get(id) || null);
  }
  gl.rows = rows; gl.at = Date.now();
}
async function cachedGames() {
  if (gl.rows && Date.now() - gl.at < GL_TTL) return gl.rows;
  if (!gl.busy) gl.busy = refreshGameList().finally(() => { gl.busy = null; });
  try { await gl.busy; } catch (e) { if (!gl.rows) throw e; console.error('game list refresh failed:', e.message); }
  return gl.rows;
}
function thumbUrl(id, host) {
  const t = thumbs.get(id);
  if (!t || !t.data) return null;
  return `https://${host || 'funtopia.zaydshub.com'}/api/thumb/${encodeURIComponent(id)}?v=${t.v}`;
}
async function discoverGames(q, host) {
  try {
    const rows = await cachedGames();
    const qq = String(q || '').toLowerCase();
    return rows
      .filter(g => !g.unpublished && (g.status === undefined || g.status === null || g.status === 'approved'))
      .filter(g => !qq || String(g.name || '').toLowerCase().includes(qq) || String(g.creator || '').toLowerCase().includes(qq))
      .map(g => ({ ...gameSummary(g), thumbnail: thumbUrl(g.id, host) }));
  } catch (e) {
    console.error('cached game list failed, using direct query:', e.message);
    return discoverGamesDirect(q);
  }
}
async function discoverGamesDirect(q) {
  const run = async filtered => {
    let query = supabase.from('games').select('*');
    if (filtered) query = query.eq('unpublished', false);
    if (q) query = query.or(`name.ilike.%${q}%,creator.ilike.%${q}%`);
    return query;
  };
  let { data, error } = await run(true);
  if (error) ({ data } = await run(false));
  // Phase 2: only approved games are public. Rows made before the status
  // column existed have status === undefined and stay public (the SQL
  // backfills them to 'approved').
  return (data || []).filter(g => !g.unpublished && (g.status === undefined || g.status === 'approved')).map(gameSummary);
}

const ADDONS = [
  {
    id: 'funworx',
    name: 'FunWorx',
    description: 'Connect your Funtopia identity to FunWorx. Share your avatar, name, and live game activity.',
    permissions: [
      { id: 'avatar', label: 'Avatar', description: 'Your Funtopia avatar' },
      { id: 'name', label: 'Name', description: 'Your Funtopia username' },
      { id: 'presence', label: 'Game Activity', description: 'What game you are currently playing' },
    ],
  },
  {
    id: 'voxelrush',
    name: 'VoxelRush',
    url: 'https://voxelrush.pages.dev',
    description: 'Connect your FunTopia account to VoxelRush (117+ 3D voxel games). Choose what VoxelRush can see, then tap Open VoxelRush.',
    permissions: [
      { id: 'avatar', label: 'Avatar', description: 'Your FunTopia avatar colors' },
      { id: 'name', label: 'Name', description: 'Your FunTopia username' },
      { id: 'presence', label: 'Game Activity', description: 'What game you are playing in FunTopia' },
    ],
  },
];
// u178: VoxelRush add-on link codes — FunTopia makes a one-time code (5 min),
// VoxelRush trades it at /api/addons/voxelrush/redeem for only what the
// player allowed. No FunTopia token ever leaves FunTopia.
const vrCodes = new Map(); // code -> { name, at }
const getAddonSettings = u => (u.addons && typeof u.addons === 'object') ? u.addons : {};

async function seed() {
  const now = Date.now();
  const g = (id, name, creator, desc, tpl, visits, likes, dislikes, max_players = 30) =>
    ({ id, name, creator, description: desc, world: templates[tpl](), visits, likes, dislikes, max_players, created: now, updated: now, thumbnail: null, status: 'approved' });

  const games = [
    g('g1', 'Mega Fun Obby', 'funtopia', 'Jump, dodge and bounce through 10 stages of obstacles!', 'obby', 1543210, 8912, 412),
    g('g2', 'Hangout Town', 'funtopia', 'Chill with friends in a little town.', 'hangout', 987654, 5321, 210),
    g('g3', 'Sky Tower Climb', 'funtopia', 'Climb the spiral around the giant tower.', 'tower', 654321, 4210, 380),
    g('g4', 'Coin Rush Islands', 'funtopia', 'Hop between floating islands and grab every coin!', 'coinRush', 432100, 3999, 155),
    g('g5', 'Classic Baseplate', 'funtopia', 'The classic. A big grey baseplate.', 'baseplate', 210987, 1500, 90),
    g('g_tag', '🏷️ Tag!', 'funtopia', 'You are IT! Chase your friends and tag them before the timer runs out — bounce pads to escape, speed pads to catch up!', 'tagArena', 0, 0, 0, 30),
    g('g_crystaldash', '💎 Crystal Dash', 'funtopia', 'Race the crystal course! Sprint the straights, hop the stones over the void, ride the moving ferry, dodge the spike strips and touch the big crystal to win!', 'crystalDash', 0, 0, 0, 30),
    g('g_strikearena', '🎯 Strike Arena', 'funtopia', 'Capture the mid point, hold it to score, and outgun the other team — first to 5 rounds wins Strike Arena!', 'strikeArena', 0, 0, 0, 30),
    g('g_voicelounge', '🎤 Voice Lounge', 'funtopia', 'Call your friends and hang out — voice chat lives here.', 'voiceLounge', 0, 0, 0, 50),
  ];

  for (const game of games) {
    await supabase.from('games').upsert({ id: game.id, ...game });
  }

  // 200+ generated games (gen-games.js): only insert the ones that aren't
  // already there, so a reboot doesn't rewrite 216 rows every time.
  const { data: existing } = await supabase.from('games').select('id').like('id', 'g_gen_%');
  const have = new Set((existing || []).map(r => r.id));
  for (const gg of GEN_GAMES) {
    if (have.has(gg.id)) continue;
    await supabase.from('games').insert({
      id: gg.id, name: gg.name, creator: 'funtopia', description: gg.desc,
      world: templates[gg.key](), visits: 50 + (gg.seed % 900), likes: 5 + (gg.seed % 80),
      dislikes: 0, max_players: 30, created: now, updated: now, thumbnail: null, status: 'approved',
    });
  }
}

seed().catch(console.error);
seedDashblox(supabase).then(() => { gl.at = 0; }).catch(e => console.warn('[dashblox] cleanup failed:', e.message));
const vrSeed = () => seedVoxelrush(supabase).then(() => { gl.at = 0; }).catch(e => console.warn('[voxelrush] seed failed:', e.message));
setTimeout(vrSeed, 5000); setInterval(vrSeed, 6 * 60 * 60 * 1000);

// presence
const presence = new Map();
function touch(name, gameId) {
  const p = presence.get(key(name)) || {};
  presence.set(key(name), { gameId: gameId === undefined ? (p.gameId ?? null) : gameId, lastSeen: Date.now() });
}
async function statusOf(name) {
  const p = presence.get(key(name));
  if (!p || Date.now() - p.lastSeen > 60000) return { online: false };
  if (p.gameId) {
    const { data: g } = await supabase.from('games').select('name').eq('id', p.gameId).single();
    if (g) return { online: true, gameId: p.gameId, gameName: g.name };
  }
  return { online: true };
}

// helpers
function isAdmin(u) { return ADMINS.includes(u.name.toLowerCase()) || !!u.admin; }
// Staff tiers: owner > admin > moderator > player.
// Owners: full access incl. admin grants.
// Admins: full panel except managing admins.
function isOwner(u) { const n = String(u?.name || '').toLowerCase(); return n === 'fun' || n === 'bro' || ADMINS.includes(n) || !!u?.owner || extraOwners.has(n); }
function roleOf(u) { if (isOwner(u)) return 'owner'; if (u && u.admin) return 'admin'; if (isMod(u)) return 'moderator'; return 'player'; }
function isClub(u) { return isAdmin(u) || !!u.clubForever || (u.clubUntil || 0) > Date.now(); }
function badgesOf(u) {
  const has = {
    admin: isAdmin(u), club: isClub(u), champ: !!u.champ, newcomer: true,
    tix_100: (Number(u.funtix) || 0) >= 100, tix_500: (Number(u.funtix) || 0) >= 500,
    tix_1000: (Number(u.funtix) || 0) >= 1000, tix_5000: (Number(u.funtix) || 0) >= 5000,
    friend_1: list(u, 'friends').length >= 1, friend_5: list(u, 'friends').length >= 5, friend_10: list(u, 'friends').length >= 10,
    collector_5: list(u, 'inventory').length >= 5, collector_15: list(u, 'inventory').length >= 15,
    collector_all: CATALOG.every(item => list(u, 'inventory').includes(item.id)), creator: false,
  };
  const earned = list(u, 'earnedBadges').filter(id => BADGES[id] || CUSTOM_BADGES[id]);
  return [...new Set([...Object.keys(BADGES).filter(b => has[b]), ...earned])];
}
function badgeOf(u) {
  if (u.badge === 'none') return null;
  const list = badgesOf(u);
  return list.includes(u.badge) ? u.badge : list[0] || null;
}
async function publicUser(u) {
  const publishedGames = await creatorGames(u.name);
  const games = publishedGames || [], visits = games.reduce((total, game) => total + (Number(game.visits) || 0), 0);
  const badges = [...new Set([...badgesOf(u), ...(games.length ? ['creator'] : []), ...(games.length >= 5 ? ['builder_5'] : []), ...(games.length >= 10 ? ['builder_10'] : []), ...(visits >= 100 ? ['popular_100'] : []), ...(visits >= 1000 ? ['popular_1000'] : [])])];
  const badge = u.badge === 'none' ? null : (badges.includes(u.badge) ? u.badge : badges[0] || null);

  return {
    name: u.name, userId: u.user_id || null, displayName: u.display_name || '', club: isClub(u), admin: isAdmin(u), moderator: isMod(u), owner: isOwner(u), role: roleOf(u), badges, badge,
    funpanel: hasFunpanel(u),
    avatar: u.avatar, created: u.created, bio: u.bio || '', friends: list(u, 'friends').length,
    ...(await statusOf(u.name))
  };
}
function gameSummary(g) {
  let playing = 0; for (const [k, r] of rooms) if (k === g.id || k.startsWith(g.id + ':')) playing += r.players.size;
  return { id: g.id, name: g.name, creator: g.creator, visits: g.visits, likes: g.likes, dislikes: g.dislikes, playing, thumbnail: g.thumbnail, updated: g.updated, sky: g.world?.sky, maxPlayers: g.max_players || 30, featured: !!g.featured || featuredGames.has(g.id), is2ui: !!g.world?.twoUi };
}
function filter(text) {
  // Links + addresses are stripped for everyone, everywhere (safety first);
  // swearing stays per-recipient — see chatFilter() in safety.js.
  let t = safetyFilter(String(text).slice(0, 200));
  for (const w of BAD) t = t.replace(new RegExp('\\b' + w + '\\b', 'gi'), m => '#'.repeat(m.length));
  return t;
}

// ---------- FunTopia Safety (Phase 1) ----------
// New users-table columns (email, birthday, adult_verified, contract_agreed)
// need supabase_funtopia_safety_p1.sql run in Supabase. Until then the
// server keeps working without them (signup still validates, just doesn't
// persist the new fields) and logs a warning — a deploy must never break
// signup while the owner runs the SQL.
let safetyColsOk = null, safetyColsAt = 0;
async function safetyCols() {
  if (safetyColsOk !== null && Date.now() - safetyColsAt < 60000) return safetyColsOk;
  const { error } = await supabase.from('users').select('email,birthday,adult_verified,contract_agreed').limit(1);
  safetyColsOk = !error; safetyColsAt = Date.now();
  if (!safetyColsOk) console.warn('[safety] users table is missing safety columns (email, birthday, adult_verified, contract_agreed) — run supabase_funtopia_safety_p1.sql in Supabase');
  return safetyColsOk;
}
// parent_email column (kid sign-up): probed SEPARATELY from safetyCols so
// the new column being missing never stops the existing safety columns
// from being stored. Same graceful pattern: write it only once it exists
// (run supabase_funtopia_parent_email.sql in Supabase).
let parentEmailColOk = null, parentEmailColAt = 0;
async function parentEmailCol() {
  if (parentEmailColOk !== null && Date.now() - parentEmailColAt < 60000) return parentEmailColOk;
  const { error } = await supabase.from('users').select('parent_email').limit(1);
  parentEmailColOk = !error; parentEmailColAt = Date.now();
  if (!parentEmailColOk) console.warn('[safety] users table is missing parent_email — run supabase_funtopia_parent_email.txt in Supabase');
  return parentEmailColOk;
}

// Face-check result columns (u150, on-device age check): probed separately
// like parent_email — the check result is stored only once they exist
// (run supabase_funtopia_facecheck.txt in Supabase). The result is ONLY
// the word kid/adult + the timestamp. The estimated age number is never
// stored (it only ever lived on the player's device). A photo is NEVER accepted here.
let faceCheckColOk = null, faceCheckColAt = 0;
async function faceCheckCols() {
  if (faceCheckColOk !== null && Date.now() - faceCheckColAt < 60000) return faceCheckColOk;
  const { error } = await supabase.from('users').select('face_verified,face_age_group,face_verified_at').limit(1);
  faceCheckColOk = !error; faceCheckColAt = Date.now();
  if (!faceCheckColOk) console.warn('[safety] users table is missing face-check columns — run supabase_funtopia_facecheck.txt in Supabase');
  return faceCheckColOk;
}

// Validate an on-device face-check result. ONLY the word kid/adult +
// the timestamp are allowed — the estimated age NUMBER is never sent,
// never accepted, never stored (it only ever lived on the player's device,
// driving the uncertain/retake decision). Any photo data, any age number,
// or any other field is rejected outright. The client never sends a photo,
// and the server never accepts one.
function validFaceCheck(fc) {
  if (!fc || typeof fc !== 'object' || Array.isArray(fc)) return null;
  const allowed = ['ageGroup', 'verifiedAt'];
  for (const k of Object.keys(fc)) if (!allowed.includes(k)) return null;
  for (const v of Object.values(fc)) {
    if (typeof v === 'string' && (v.length > 500 || /data:image|base64/i.test(v))) return null;
    if (typeof v === 'object' && v !== null) return null;
  }
  if (fc.ageGroup !== 'kid' && fc.ageGroup !== 'adult') return null;
  if (typeof fc.verifiedAt !== 'number' || fc.verifiedAt > Date.now() + 60000 || fc.verifiedAt < Date.now() - 15 * 60 * 1000) return null;
  return { ageGroup: fc.ageGroup, verifiedAt: Math.floor(fc.verifiedAt) };
}
// Family lookup, cached 60s: the "trusted friend" link for adult/child chat.
// A mom in the same family as her kid can talk to them; strangers cannot.
// (FunTopia never asks anyone — especially kids — for a home address.)
const familyCache = new Map();
async function familyIdOf(username) {
  const k = key(username);
  const hit = familyCache.get(k);
  if (hit && Date.now() - hit.at < 60000) return hit.id;
  let id = null;
  try {
    const { data } = await supabase.from('families').select('id').contains('members', [k]).maybeSingle();
    id = data?.id || null;
  } catch { id = null; }
  familyCache.set(k, { id, at: Date.now() });
  return id;
}
async function sameFamily(a, b) {
  const fa = await familyIdOf(a);
  if (!fa) return false;
  return fa === await familyIdOf(b);
}

// http
const app = express();
// (u167) No redirect any more: friendfun.onrender.com is the school-only
// site and stays on its own host — it no longer 301s page loads to
// funtopia.zaydshub.com. Same Render service serves both hosts.
// CORS for store builds (u163): the self-contained CrazyGames / Poki /
// itch.io zips load the client from the store's CDN and call this API.
// Auth is a Bearer token (no cookies), so allowing any origin is safe.
// Covers *.crazygames.com, *.poki.com, *.poki-gdn.com, *.itch.zone,
// *.hwcdn.net, funtopia.zaydshub.com and friendfun.onrender.com.
app.use('/api', (req, res, next) => {
  res.set('Access-Control-Allow-Origin', '*');
  res.set('Access-Control-Allow-Headers', 'Authorization, Content-Type');
  res.set('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
  res.set('Access-Control-Max-Age', '86400');
  if (req.method === 'OPTIONS') return res.sendStatus(204);
  next();
});
app.use(express.json({ limit: '8mb' }));
// u173: any game write refreshes the cached list on the next lobby load.
app.use('/api/games', (req, res, next) => {
  if (req.method !== 'GET' && !/\/(visit|vote|favorite|thumbnail)$/.test(req.path)) {
    res.on('finish', () => { gl.at = 0; const id = req.path.split('/')[1]; if (id && req.method !== 'POST') thumbs.delete(id); });
  }
  next();
});
app.get('/api/thumb/:id', async (req, res) => {
  const id = String(req.params.id || '').slice(0, 80);
  let t = thumbs.get(id);
  if (!t) {
    const { data } = await supabase.from('games').select('id,thumbnail').eq('id', id).maybeSingle();
    if (!data) return res.status(404).end();
    setThumb(id, data.thumbnail || null); t = thumbs.get(id);
  }
  if (!t.data) return res.status(404).end();
  const m = /^data:([\w.+\/-]+);base64,(.*)$/s.exec(t.data);
  res.set('Cache-Control', 'public, max-age=31536000, immutable');
  if (!m) return /^https?:\/\//.test(t.data) ? res.redirect(t.data) : res.status(404).end();
  res.type(m[1]).send(Buffer.from(m[2], 'base64'));
});
app.use('/dashblox', (req, res) => res.status(404).send('Not found')); // u175: DashBlox games removed
app.use(express.static(path.join(__dirname, 'public'), { maxAge: '1h' }));
app.use('/three', express.static(path.join(__dirname, 'node_modules/three'), { maxAge: '1y', immutable: true }));
app.get('/health', (req, res) => { res.set('Access-Control-Allow-Origin', '*'); res.json({ ok: true }); });
// Embed pages for game portals: //games//EmBed (itch.io), //poki//EmBed, //crazygames//EmBed
// (any slash count / letter case). Serves the real game page directly (no extra frame) with its
// whole JS module graph preloaded in parallel, so it starts fast instead of loading file-by-file.
let embedCache = null;
function embedHtml() {
  if (embedCache && Date.now() - embedCache.at < 60000) return embedCache.html;
  const pub = path.join(__dirname, 'public');
  const urls = new Set();
  const map = { three: '/three/build/three.module.min.js' };
  const toDisk = u => u.startsWith('/three/') ? path.join(__dirname, 'node_modules/three', u.slice(7).split('?')[0]) : path.join(pub, u.split('?')[0]);
  const walk = (u, depth) => {
    if (urls.has(u) || depth > 6 || urls.size > 60) return;
    let src; try { src = fs.readFileSync(toDisk(u), 'utf8'); } catch { return; }
    urls.add(u);
    const base = u.slice(0, u.lastIndexOf('/') + 1);
    const re = /(?:^|[;\s])(?:import|export)\s[^'"]*?from\s*['"]([^'"]+)['"]|import\s*\(\s*['"](\.\/(?:lobby|avatar3d)\.js[^'"]*)['"]\s*\)/g;
    let m;
    while ((m = re.exec(src))) {
      let s = m[1] || m[2];
      if (s === 'three') s = map.three;
      else if (s.startsWith('three/addons/')) s = '/three/examples/jsm/' + s.slice(13);
      else if (s.startsWith('./') || s.startsWith('../')) s = new URL(s, 'http://x' + base).pathname + (s.includes('?') ? '?' + s.split('?')[1] : '');
      else continue;
      walk(s, depth + 1);
    }
  };
  const idx = fs.readFileSync(path.join(pub, 'index.html'), 'utf8');
  const entry = (idx.match(/<script[^>]+type="module"[^>]+src="([^"]+)"/) || [])[1];
  if (entry) walk(entry, 0);
  const links = [...urls].map(u => `<link rel="modulepreload" href="${u}">`).join('\n');
  // Portal links end in #FunTopia (not a route) -> open the lobby; a real #/route passes through.
  const fix = `<script>try{sessionStorage.setItem('ff_embed','1')}catch(e){}if(!/^#\\//.test(location.hash))location.replace('#/home');</script>`;
  // Inject right after the viewport meta so <meta charset> stays first in <head>.
  const at = idx.match(/<meta name="viewport"[^>]*>/);
  const inj = '\n' + fix + '\n<meta name="robots" content="noindex">\n' + links;
  const html = at ? idx.replace(at[0], at[0] + inj) : idx.replace('</head>', inj + '\n</head>');
  embedCache = { at: Date.now(), html };
  return html;
}
app.use((req, res, next) => {
  if (req.method !== 'GET' && req.method !== 'HEAD') return next();
  const p = req.path.replace(/\/+/g, '/').replace(/\/$/, '').toLowerCase();
  if (!['/games/embed', '/poki/embed', '/crazygames/embed', '/crazygames.com/embed'].includes(p)) return next();
  res.set('Cache-Control', 'no-cache');
  try { res.type('html').send(embedHtml()); }
  catch { res.sendFile(path.join(__dirname, 'public', 'index.html')); }
});

// u173: read-only polls (news, hacker event, player count, party, notifications...)
// fire every few seconds per open tab; reuse the signed-in user for 30s
// instead of re-reading the session + full user row from Supabase each time.
// Every write/other request still reads fresh (and refreshes this cache).
const AUTH_TTL = 30 * 1000;
const authCache = new Map(); // token -> { user, acting, at }
const POLL_GETS = new Set(['/api/news', '/api/hacker/event', '/api/hacker/online', '/api/player-count', '/api/event/party', '/api/site', '/api/notifications', '/api/party']);
setInterval(() => { const now = Date.now(); for (const [k, v] of authCache) if (now - v.at > AUTH_TTL) authCache.delete(k); }, 60 * 1000).unref?.();
async function auth(req, res, next) {
  const tok = (req.headers.authorization || '').replace('Bearer ', '');
  if (tok && req.method === 'GET' && POLL_GETS.has(req.path)) {
    const c = authCache.get(tok);
    if (c && Date.now() - c.at < AUTH_TTL) { req.user = c.user; req.actingParent = c.acting; touch(c.user.name); return next(); }
  }
  // Parent-acting sessions: read the acting_parent flag with the session
  // row when the column exists (graceful probe — see parent.js).
  const cols = (await actingParentCol()) ? 'username,acting_parent' : 'username';
  const { data: session, error: sErr } = await supabase.from('sessions').select(cols).eq('token', tok).single();
  if (sErr || !session) return res.status(401).json({ error: 'Not logged in' });
  const { data: user, error: uErr } = await supabase.from('users').select('*').eq('name', session.username).single();
  if (uErr || !user) return res.status(401).json({ error: 'User not found' });
  if (user.banned && (!user.bannedUntil || user.bannedUntil > Date.now())) {
    await supabase.from('sessions').delete().eq('token', tok);
    return res.status(403).json({ error: 'Your account is banned' });
  }
  if (isGuest(user) && !guestAllowed(req)) return res.status(403).json({ error: 'Sign up to do that — guests can only play', guest: true });
  req.user = user;
  // Who is really behind this session: a parent using their child's
  // account (column when it exists, in-memory map otherwise). Null for a
  // normal sign-in. Guards below (password, birthday, ...) read this.
  req.actingParent = session.acting_parent || actingSessions.get(tok) || null;
  authCache.set(tok, { user, acting: req.actingParent, at: Date.now() });
  touch(req.user.name);
  next();
}

// ---------- Guest play (u163) ----------
// Guests are real user rows flagged by salt === 'GUEST' (server-set, so it
// can't be spoofed, and no SQL migration is needed). No birthday/face check,
// so safety treats a guest as a kid (child chat filter, adults can't reach
// them). Guests can play, move, emote, chat and dress up with free items;
// every other write is refused by the auth() guard (GUEST_OK allowlist).
// Guest rows older than 3 days are cleaned up hourly.
const GUEST_SALT = 'GUEST';
function isGuest(u) { return u?.salt === GUEST_SALT; }
// Classic Roblox guest look (u169): DEFAULT_AVATAR already is it —
// yellow head/arms (#f5cd30), blue torso (#0d69ac), green legs (#a4bd47),
// smile face, no hat/shirt/pants extras. Guests are locked to it.
function hasGuestLook(av) {
  if (!av || !av.colors) return false;
  const c = av.colors;
  return c.head === '#f5cd30' && c.larm === '#f5cd30' && c.rarm === '#f5cd30'
    && c.torso === '#0d69ac' && c.lleg === '#a4bd47' && c.rleg === '#a4bd47'
    && av.hat === 'hat_none' && av.face === 'face_smile' && av.shirt === 'shirt_none'
    && av.pants === 'pants_none' && av.head === 'head_classic' && av.pet === 'pet_none' && av.gear === 'gear_none';
}
const GUEST_OK = [
  /^POST \/api\/(logout|ping|report|notifications\/read|me\/contract)$/,
  /^POST \/api\/version-poll$/,
  /^POST \/api\/games\/[^/]+\/(visit|2ui-win)$/,
  /^PUT \/api\/me\/avatar$/,
];
function guestAllowed(req) {
  if (req.method === 'GET' || req.method === 'HEAD') return true;
  const s = req.method + ' ' + req.path;
  return GUEST_OK.some(r => r.test(s));
}
const guestHits = new Map(); let guestGlobal = [];
app.post('/api/guest', async (req, res) => {
  if (maintenance) return res.status(403).json({ error: 'Funtopia is in maintenance mode right now. Try again soon!' });
  const ip = String(req.headers['cf-connecting-ip'] || String(req.headers['x-forwarded-for'] || '').split(',')[0] || req.ip || '').trim();
  const now = Date.now();
  const hits = (guestHits.get(ip) || []).filter(t => now - t < 3600000);
  guestGlobal = guestGlobal.filter(t => now - t < 3600000);
  if (hits.length >= 30 || guestGlobal.length >= 1500) return res.status(429).json({ error: 'Too many guests right now — try again in a bit, or sign up' });
  hits.push(now); guestHits.set(ip, hits); guestGlobal.push(now);
  for (let i = 0; i < 6; i++) {
    const name = 'guest' + crypto.randomInt(100000, 1000000);
    const { data: ex } = await supabase.from('users').select('name').eq('name', name).maybeSingle();
    if (ex) continue;
    const row = {
      name, salt: GUEST_SALT, pw: crypto.randomBytes(32).toString('hex'), created: now, funtix: 0,
      avatar: structuredClone(DEFAULT_AVATAR), inventory: CATALOG.filter(it => it.free).map(it => it.id),
      friends: [], requests: [], favorites: [], recent: [], earnedBadges: [], bio: '',
      clubForever: false, clubUntil: 0,
    };
    const { data: user, error } = await supabase.from('users').insert(row).select().single();
    if (error) return res.status(500).json({ error: error.message });
    const tok = crypto.randomBytes(24).toString('hex');
    await supabase.from('sessions').insert({ token: tok, username: user.name });
    return res.json({ token: tok, name: user.name, guest: true });
  }
  res.status(500).json({ error: 'Could not make a guest player — try again' });
});
setInterval(async () => {
  try {
    const { data } = await supabase.from('users').select('name').eq('salt', GUEST_SALT).lt('created', Date.now() - 3 * 86400000).limit(200);
    const names = (data || []).map(r => r.name);
    if (!names.length) return;
    await supabase.from('sessions').delete().in('username', names);
    await supabase.from('users').delete().in('name', names);
    console.log('guest cleanup: removed', names.length);
  } catch (e) { console.warn('guest cleanup skipped:', e.message); }
}, 3600000).unref?.();

// School site (u167): friendfun.onrender.com is the school-only site —
// sign-up there needs no email (a lot of kids there don't have one).
// funtopia.zaydshub.com keeps the existing email rules. The Safety
// Contract and the Funtopia Check face gate stay required on both sites.
const SCHOOL_HOST = 'friendfun.onrender.com';
function isSchoolSite(req) {
  return String(req.hostname || '').toLowerCase() === SCHOOL_HOST;
}

app.post('/api/signup', async (req, res) => {
  const { username, password, email, parentEmail, contractAgreed, faceCheck } = req.body || {};
  if (!/^[A-Za-z0-9_]{3,20}$/.test(username || '')) return res.status(400).json({ error: 'Username must be 3-20 letters, numbers or _' });
  if (/^guest\d/i.test(username)) return res.status(400).json({ error: 'Names starting with "guest" are saved for guest players — pick another' });
  if (!password || password.length < 4) return res.status(400).json({ error: 'Password must be at least 4 characters' });
  // Safety (u151): the on-device face check (Funtopia Check) is the age
  // gate at sign-up — no birthday is collected any more. The server
  // validates the face result's shape and takes the group FROM it (never
  // a client-sent age group); a missing or invalid result is rejected
  // outright, so a direct API caller cannot create an account with no
  // age proof at all. Email rule depends on the face group: adults need
  // their own email; kids do NOT need one (some kids don't have an
  // email) but MUST give a parent's email instead — that is the contact
  // address for safety reports. A parent email is contact info, not
  // verification: kids play immediately, no parent approval gate. The
  // Terms of Use must be agreed to. School site (u167): on
  // friendfun.onrender.com the email rule is skipped entirely — no email
  // is needed to sign up there. funtopia.zaydshub.com keeps the rule.
  const fc = validFaceCheck(faceCheck);
  if (!fc) return res.status(400).json({ error: 'Do the face check first — FunTopia needs to know if you are a kid or an adult before you can sign up' });
  const group = fc.ageGroup;
  const parentEmailNorm = String(parentEmail || '').trim().toLowerCase();
  const emailNorm = String(email || '').trim().toLowerCase();
  // (u167) School site only: no email is required at sign-up — skip the
  // email errors entirely there. Main site keeps the rule below.
  if (!isSchoolSite(req)) {
    if (group === 'adult') {
      if (!validEmail(emailNorm)) return res.status(400).json({ error: 'Enter a real email address' });
    } else {
      if (!validEmail(parentEmailNorm)) return res.status(400).json({ error: 'Enter a parent\'s real email address' });
    }
  }
  if (contractAgreed !== true) return res.status(400).json({ error: 'You have to read and agree to the Terms of Use to play' });
  const { data: existing } = await supabase.from('users').select('name').eq('name', key(username)).maybeSingle();
  if (existing) return res.status(400).json({ error: 'That username is taken' });

  const salt = crypto.randomBytes(8).toString('hex');
  const userData = {
    name: key(username), salt, pw: hash(password, salt), created: Date.now(), funtix: ECON.START_TIX,
    avatar: structuredClone(DEFAULT_AVATAR), inventory: CATALOG.filter(i => i.free).map(i => i.id),
    friends: [], requests: [], favorites: [], recent: [], earnedBadges: [], bio: '',
    clubForever: false, clubUntil: 0,
  };
  // Stored only once the safety columns exist (see safetyCols above).
  // New accounts have NO birthday — the face result is the age proof.
  // If the face-check columns are missing, the result is simply not
  // stored (graceful degradation); the account is 'unknown' and treated
  // as a child, the safe default, until the owner runs the face-check SQL.
  if (await safetyCols()) {
    Object.assign(userData, { adult_verified: false, contract_agreed: true });
    // (u167) Only store an email that is actually a real one — on the
    // school site the field may be blank, and '' must never be stored.
    if (group === 'adult') { if (validEmail(emailNorm)) userData.email = emailNorm; }
    else if (validEmail(emailNorm)) userData.email = emailNorm; // a kid's own email, only if they gave a real one
    if (group !== 'adult' && validEmail(parentEmailNorm) && await parentEmailCol()) userData.parent_email = parentEmailNorm;
    if (await faceCheckCols()) Object.assign(userData, { face_verified: true, face_age_group: fc.ageGroup, face_verified_at: fc.verifiedAt });
  }
  const { data: user, error: uErr } = await supabase.from('users').insert(userData).select().single();
  if (uErr) return res.status(500).json({ error: uErr.message });

  // Parent-email auto-link (best effort — signup already succeeded).
  // Kid signup: link to every adult whose email matches the parent email.
  // Adult signup: link any kids who signed up earlier with this email as
  // their parent email (the pending link). One parent links to MANY kids —
  // linking only ever ADDS a member, never replaces or unlinks anyone.
  // (u167) No email was given on the school site, so there is nothing to
  // link by — skip the auto-link instead of matching on ''.
  try {
    if (!validEmail(parentEmailNorm) && !validEmail(emailNorm)) { /* nothing to link by */ }
    else if (group !== 'adult') {
      const { data: adults } = await supabase.from('users').select('name,birthday,face_age_group').eq('email', parentEmailNorm);
      for (const a of (adults || [])) {
        if (ageGroupOf(a) !== 'adult') continue;
        if (await linkParentChild(supabase, key, a.name, user.name)) { familyCache.delete(key(a.name)); familyCache.delete(key(user.name)); }
      }
    } else {
      const { data: kids } = await supabase.from('users').select('name,birthday,parent_email,face_age_group').eq('parent_email', emailNorm);
      for (const k of (kids || [])) {
        if (ageGroupOf(k) !== 'child') continue;
        if (await linkParentChild(supabase, key, user.name, k.name)) { familyCache.delete(key(user.name)); familyCache.delete(key(k.name)); }
      }
    }
  } catch (e) { console.warn('[signup] parent-email auto-link skipped:', e.message); }

  const tok = crypto.randomBytes(24).toString('hex');
  await supabase.from('sessions').insert({ token: tok, username: user.name });
  res.json({ token: tok });
});

app.post('/api/login', async (req, res) => {
  const { username, password } = req.body || {};
  const { data: u, error: uErr } = await supabase.from('users').select('*').eq('name', key(username || '')).single();
  if (uErr || !u || hash(password || '', u.salt) !== u.pw) return res.status(400).json({ error: 'Incorrect username or password' });
  if (u.banned && (!u.bannedUntil || u.bannedUntil > Date.now())) {
    const msg = u.banReason ? `Banned: ${u.banReason}` : 'Your account is banned';
    return res.status(403).json({ error: msg });
  }
  if (maintenance && !isOwner(u)) return res.status(403).json({ error: 'Funtopia is in maintenance mode right now. Try again soon!' });

  const tok = crypto.randomBytes(24).toString('hex');
  await supabase.from('sessions').insert({ token: tok, username: u.name });
  res.json({ token: tok });
});

app.post('/api/logout', auth, async (req, res) => {
  const tok = (req.headers.authorization || '').replace('Bearer ', '');
  await supabase.from('sessions').delete().eq('token', tok);
  clearActingSession(tok);
  authCache.delete(tok);
  res.json({ ok: true });
});

async function dailyTix(u) {
  const day = new Date().toISOString().slice(0, 10);
  if (u.tixDay === day) return { amount: 0, user: u, streak: u.tixStreak || 0 };
  // Streak: consecutive days (yesterday = +1, else reset to 1)
  const yesterday = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
  const streak = (u.tixDay === yesterday) ? (Number(u.tixStreak) || 0) + 1 : 1;
  const streakBonus = Math.min((streak - 1) * 5, 50); // +5/day, cap +50
  const amt = (ECON.DAILY_TIX + (isClub(u) ? ECON.CLUB_DAILY : 0) + streakBonus);
  const baseUpdate = { tixDay: day, funtix: (Number(u.funtix) || 0) + amt };
  // Try with streak column; fall back without it if the column doesn't exist yet
  let updated, error;
  ({ data: updated, error } = await supabase.from('users').update({ ...baseUpdate, tixStreak: streak }).eq('name', u.name).select().single());
  if (error && /tixStreak/i.test(error.message || '')) {
    ({ data: updated, error } = await supabase.from('users').update(baseUpdate).eq('name', u.name).select().single());
  }
  if (error) { console.error('dailyTix failed:', error.message); return { amount: 0, user: u, streak: 0 }; }
  Object.assign(u, updated);
  return { amount: amt, user: updated, streak };
}

app.get('/api/player-count', auth, async (req, res) => {
  try {
    const { count } = await supabase.from('users').select('name', { count: 'exact', head: true }).neq('salt', GUEST_SALT);
    res.json({ count: count || 0 });
  } catch (e) { res.status(500).json({ error: e.message }); }
});
app.get('/api/me', auth, async (req, res) => {
  const u = req.user;
  // Repair corrupted FunTix balance (null/NaN from old coin-pickup bug)
  if (typeof u.funtix !== 'number' || isNaN(u.funtix)) {
    const { data: repaired } = await supabase.from('users').update({ funtix: 0 }).eq('name', u.name).select().single();
    if (repaired) u.funtix = repaired.funtix;
  }
  // Guests always look like the classic Roblox guest (u169) — repair any
  // guest row whose avatar was changed before avatar edits were locked
  // for guests.
  if (isGuest(u) && !hasGuestLook(u.avatar)) {
    await supabase.from('users').update({ avatar: structuredClone(DEFAULT_AVATAR) }).eq('name', u.name);
    u.avatar = structuredClone(DEFAULT_AVATAR);
  }
  u.inventory = list(u, 'inventory'); u.requests = list(u, 'requests'); u.friends = list(u, 'friends'); u.favorites = list(u, 'favorites'); u.recent = list(u, 'recent');
  // Dr. Pepper theme deleted: strip the dead item from any inventory that
  // still lists it (owner included) the first time that player logs in.
  // The theme can never apply again (no catalog item, no apply branch), so a
  // stale entry on an account that never logs in again is inert.
  if (u.inventory.includes('theme_drpepper')) {
    const cleanedInv = u.inventory.filter(id => id !== 'theme_drpepper');
    await supabase.from('users').update({ inventory: cleanedInv }).eq('name', u.name);
    u.inventory = cleanedInv;
  }
  if (isClub(u)) {
    // Admins get every NON-limited item; limited/grant-only items (party
    // hat, etc.) are never auto-granted — the owner gives those.
    const entitledItems = isAdmin(u) ? CATALOG.filter(it => !it.limited) : CATALOG.filter(it => it.club);
    const miss = entitledItems.filter(it => !u.inventory.includes(it.id));
    if (miss.length) {
      const updatedInv = [...u.inventory, ...miss.map(it => it.id)];
      await supabase.from('users').update({ inventory: updatedInv }).eq('name', u.name);
      u.inventory = updatedInv;
    }
  }
  const { amount: daily, streak } = await dailyTix(u);
  // Achievement badges: grant automatically when earned
  const earned = list(u, 'earnedBadges');
  const newBadges = [];
  if (streak >= 7 && !earned.includes('streak7')) newBadges.push('streak7');
  if (streak >= 30 && !earned.includes('streak30')) newBadges.push('streak30');
  if ((Number(u.funtix) || 0) >= 5000 && !earned.includes('tycoon')) newBadges.push('tycoon');
  if (list(u, 'friends').length >= 25 && !earned.includes('social')) newBadges.push('social');
  if (newBadges.length) {
    const badges = [...earned, ...newBadges];
    await supabase.from('users').update({ earnedBadges: badges }).eq('name', u.name);
    u.earnedBadges = badges;
  }
  const missPrize = LOONEY_PRIZE.filter(id => !u.inventory.includes(id));
  if (missPrize.length) {
    u.inventory = [...u.inventory, ...missPrize];
    await supabase.from('users').update({ inventory: u.inventory }).eq('name', u.name);
  }
  if (!list(u, 'earnedBadges').includes('looney')) {
    const badges = [...list(u, 'earnedBadges'), 'looney'];
    await supabase.from('users').update({ earnedBadges: badges }).eq('name', u.name);
  }
  // 100 Players Party: free Neon Party Hat for everyone while the party lasts
  if (await partyActive()) {
    const missParty = PARTY_PRIZE.filter(id => !u.inventory.includes(id));
    if (missParty.length) {
      u.inventory = [...u.inventory, ...missParty];
      await supabase.from('users').update({ inventory: u.inventory }).eq('name', u.name);
    }
  }
  // Named moderators: persist the flag when the column exists (ignored otherwise)
  if (MODERATORS.includes(u.name.toLowerCase()) && !u.moderator) {
    const { error } = await supabase.from('users').update({ moderator: true }).eq('name', u.name);
    if (!error) u.moderator = true;
  }
  // Slime Skin is exclusive to @gimkid: grant it, strip it from everyone else
  if (u.name.toLowerCase() === 'gimkid' && !u.inventory.includes('head_slimebody')) {
    u.inventory = [...u.inventory, 'head_slimebody'];
    await supabase.from('users').update({ inventory: u.inventory }).eq('name', u.name);
  } else if (u.name.toLowerCase() !== 'gimkid' && u.inventory.includes('head_slimebody')) {
    u.inventory = u.inventory.filter(i => i !== 'head_slimebody');
    const upd = { inventory: u.inventory };
    if (u.avatar?.head === 'head_slimebody') { u.avatar = { ...u.avatar, head: 'head_classic' }; upd.avatar = u.avatar; }
    await supabase.from('users').update(upd).eq('name', u.name);
  }
  res.json({ ...await publicUser(u), daily, streak: streak || 0, newBadges, funtix: u.funtix, inventory: u.inventory, requests: u.requests, friendList: u.friends, favorites: u.favorites, recent: u.recent, clubUntil: u.clubUntil || 0, clubForever: isAdmin(u) || !!u.clubForever, aiAccess: isOwner(u) || isAdmin(u) || !!u.aiAccess, birthday: u.birthday || null, ageGroup: ageGroupOf(u), adultVerified: !!u.adult_verified, contractAgreed: isGuest(u) || !!u.contract_agreed, guest: isGuest(u), actingParent: req.actingParent || null });
});

// Safety (Phase 1): existing players set a birthday once — age-gating needs
// it, and accounts made before signup asked for it don't have one yet.
app.post('/api/me/birthday', auth, async (req, res) => {
  if (forbidActing(req, res, 'birthday')) return;
  if (!(await safetyCols())) return res.status(500).json({ error: 'Safety features are not set up yet — the owner needs to run the safety SQL in Supabase' });
  if (req.user.birthday) return res.status(400).json({ error: 'Your birthday is already set' });
  const bd = String(req.body?.birthday || '').trim();
  if (!validBirthday(bd)) return res.status(400).json({ error: 'Enter your real birthday' });
  const { error } = await supabase.from('users').update({ birthday: bd }).eq('name', req.user.name);
  if (error) return res.status(500).json({ error: 'Could not save your birthday' });
  res.json({ birthday: bd, ageGroup: ageGroupOf({ birthday: bd }) });
});

// Safety (Phase 1): existing players agree to the Terms of Use to keep
// their account — accounts made before the Terms of Use existed never agreed.
app.post('/api/me/contract', auth, async (req, res) => {
  if (!(await safetyCols())) return res.status(500).json({ error: 'Safety features are not set up yet — the owner needs to run the safety SQL in Supabase' });
  if (req.user.contract_agreed) return res.json({ ok: true, contractAgreed: true });
  const { error } = await supabase.from('users').update({ contract_agreed: true }).eq('name', req.user.name);
  if (error) return res.status(500).json({ error: 'Could not save your agreement' });
  res.json({ ok: true, contractAgreed: true });
});

// Version poll (u169): after logging in, every player is asked which
// version should be the website version — OG (the first version) or the
// version right now. OPINION ONLY: the vote never switches the site and
// never touches any safety protection. One vote per account, locked in.
// Votes are stored on the users row when the version_poll column exists
// (run supabase_version_poll.sql in Supabase); until then they live in
// this server's memory and are re-seeded from the DB at startup when the
// column exists — the same graceful pattern as the parent_email and
// face-check columns. Guests vote too (their guest row holds the vote).
const VERSION_POLL_CHOICES = ['og', 'current'];
const versionPollVotes = new Map(); // lowercased username -> 'og' | 'current'
let versionPollSeedPromise = null;
function ensureVersionPollSeeded() {
  if (!versionPollSeedPromise) {
    versionPollSeedPromise = (async () => {
      try {
        const { data, error } = await supabase.from('users').select('name,version_poll').not('version_poll', 'is', null);
        if (error) return;
        for (const r of data || []) if (VERSION_POLL_CHOICES.includes(r.version_poll)) versionPollVotes.set(key(r.name), r.version_poll);
      } catch { /* column missing — votes stay in memory only */ }
    })();
  }
  return versionPollSeedPromise;
}
ensureVersionPollSeeded();
function versionPollTotals() {
  let og = 0, current = 0;
  for (const v of versionPollVotes.values()) { if (v === 'og') og++; else current++; }
  return { og, current, total: og + current };
}
app.get('/api/version-poll', auth, async (req, res) => {
  await ensureVersionPollSeeded();
  res.json({ ...versionPollTotals(), myVote: versionPollVotes.get(key(req.user.name)) || null });
});
app.post('/api/version-poll', auth, async (req, res) => {
  // Kid-only host (u169): adults can't play on friendfun.onrender.com,
  // so they can't vote there either.
  if (isSchoolSite(req) && isAdultUser(req.user)) return res.status(403).json({ error: 'FriendFun is for kids only' });
  const choice = String(req.body?.choice || '').toLowerCase();
  if (!VERSION_POLL_CHOICES.includes(choice)) return res.status(400).json({ error: 'Pick OG or the version right now' });
  await ensureVersionPollSeeded();
  const who = key(req.user.name);
  if (versionPollVotes.has(who)) return res.status(400).json({ error: 'You already voted', ...versionPollTotals(), myVote: versionPollVotes.get(who) });
  versionPollVotes.set(who, choice);
  // Persist on the users row when the column exists; silently stays
  // in-memory until the owner runs supabase_version_poll.sql.
  try { await supabase.from('users').update({ version_poll: choice }).eq('name', req.user.name); } catch {}
  res.json({ ok: true, ...versionPollTotals(), myVote: choice });
});

// Face check (u150; the age gate since u151): records ONLY the
// on-device verification result — the word kid/adult + the timestamp.
// The photo never leaves the player's device, so there is nothing to
// store and nothing is accepted: any photo data in the body is rejected
// outright. The face result IS the decider for accounts that have one
// (ageGroupOf reads face_age_group first); a result that disagrees with
// an old birthday on file is still recorded and logged, never silently
// trusted over either source.
app.post('/api/facecheck', auth, async (req, res) => {
  if (forbidActing(req, res, 'facecheck')) return;
  const fc = validFaceCheck(req.body || {});
  if (!fc) return res.status(400).json({ error: 'That face-check result is not valid — no photo data is ever accepted' });
  if (req.user.birthday) {
    // Birthday-only group here on purpose: ageGroupOf(req.user) would
    // read an existing face result first and hide any disagreement.
    const bg = ageGroupOf({ birthday: req.user.birthday });
    if (bg !== fc.ageGroup) console.warn('[facecheck] result disagrees with birthday for', req.user.name, '- face says', fc.ageGroup, ', birthday says', bg);
  }
  if (!(await faceCheckCols())) return res.json({ ok: true, stored: false, note: 'Face-check columns are not set up yet — the owner needs to run the face-check SQL in Supabase' });
  const { error } = await supabase.from('users').update({ face_verified: true, face_age_group: fc.ageGroup, face_verified_at: fc.verifiedAt }).eq('name', req.user.name);
  if (error) return res.status(500).json({ error: 'Could not save the face-check result' });
  res.json({ ok: true, stored: true, ageGroup: fc.ageGroup });
});

// Safety (Phase 1): adults (18+ by birthday) confirm "I am 18 or older" to
// unlock seeing other verified adults' swearing. Children can never verify.
app.post('/api/me/adult-verify', auth, async (req, res) => {
  if (!(await safetyCols())) return res.status(500).json({ error: 'Safety features are not set up yet' });
  if (!isAdultUser(req.user)) return res.status(400).json({ error: 'Only players 18 or older can verify as an adult' });
  if (req.user.adult_verified) return res.json({ adultVerified: true });
  const { error } = await supabase.from('users').update({ adult_verified: true }).eq('name', req.user.name);
  if (error) return res.status(500).json({ error: 'Could not save that' });
  res.json({ adultVerified: true });
});

// Change own password (never while a parent is using the child's account)
app.post('/api/me/password', auth, async (req, res) => {
  if (forbidActing(req, res, 'password')) return;
  const cur = String(req.body?.current || ''), nw = String(req.body?.password || '');
  if (nw.length < 4 || nw.length > 64) return res.status(400).json({ error: 'New password must be 4-64 characters' });
  const u = req.user;
  if (hash(cur, u.salt) !== u.pw) return res.status(400).json({ error: 'Current password is incorrect' });
  const salt = crypto.randomBytes(8).toString('hex');
  const { error } = await supabase.from('users').update({ salt, pw: hash(nw, salt) }).eq('name', u.name);
  if (error) return res.status(500).json({ error: 'Could not update password' });
  res.json({ ok: true });
});

app.post('/api/ping', auth, async (req, res) => {
  touch(req.user.name, null);
  const { amount: daily } = await dailyTix(req.user);
  res.json({ funtix: req.user.funtix, daily, requests: list(req.user, 'requests').length });
});

app.put('/api/me/avatar', auth, async (req, res) => {
  // Guests keep the classic Roblox guest look (u169) — sign up to
  // change your avatar.
  if (isGuest(req.user)) return res.status(400).json({ error: 'Guests keep the classic look — sign up to change your avatar' });
  const a = req.body || {};
  const hex = /^#[0-9a-fA-F]{6}$/;
  const colors = {};
  for (const k of Object.keys(DEFAULT_AVATAR.colors)) colors[k] = hex.test(a.colors?.[k]) ? a.colors[k] : req.user.avatar.colors[k];
  const pick = (slot) => (a[slot] && (a[slot] === slot + '_none' || req.user.inventory.includes(a[slot])) && itemDef(a[slot])?.type === slot) ? a[slot] : req.user.avatar[slot];
  const avatar = { colors, hat: pick('hat'), face: pick('face'), shirt: pick('shirt'), pants: pick('pants') || DEFAULT_AVATAR.pants, head: pick('head') || DEFAULT_AVATAR.head, pet: pick('pet') || DEFAULT_AVATAR.pet, gear: pick('gear') || DEFAULT_AVATAR.gear, vehicle: pick('vehicle') || 'vehicle_none', rig: (a.rig === 'r6' || a.rig === 'r15') ? a.rig : (req.user.avatar.rig === 'r15' ? 'r15' : 'r6') };
  // Only ONE ability-granting item can be equipped at a time. Keep the one in
  // the slot that just changed (vs the stored avatar); if none changed, keep
  // the highest-priority slot (gear > shirt > hat > head > face).
  const abilSlots = ['gear', 'shirt', 'hat', 'head', 'face'].filter(sl => itemDef(avatar[sl])?.ability);
  if (abilSlots.length > 1) {
    const oldAv = req.user.avatar || {};
    const changed = abilSlots.find(sl => avatar[sl] !== oldAv[sl]) || abilSlots[0];
    for (const sl of abilSlots) if (sl !== changed) avatar[sl] = sl + '_none';
  }
  await supabase.from('users').update({ avatar }).eq('name', req.user.name);
  res.json(avatar);
});

app.put('/api/me/badge', auth, async (req, res) => {
  const b = String(req.body?.badge || '');
  if (b !== 'none') {
    const profile = await publicUser(req.user);
    if (!profile.badges.includes(b)) return res.status(400).json({ error: "You don't have that badge" });
  }
  await supabase.from('users').update({ badge: b }).eq('name', req.user.name);
  res.json({ badge: badgeOf({ ...req.user, badge: b }) });
});

app.put('/api/me/bio', auth, async (req, res) => {
  const bio = filter(req.body?.bio || '').slice(0, 300);
  await supabase.from('users').update({ bio }).eq('name', req.user.name);
  res.json({ ok: true });
});

app.get('/api/addons', auth, async (req, res) => {
  const settings = getAddonSettings(req.user);
  res.json({ addons: ADDONS.map(a => ({ ...a, settings: { enabled: false, avatar: true, name: true, presence: true, ...(settings[a.id] || {}) } })) });
});

app.post('/api/addons/:id', auth, async (req, res) => {
  const addon = ADDONS.find(a => a.id === req.params.id);
  if (!addon) return res.status(404).json({ error: 'No such add-on' });
  const body = req.body || {};
  const s = {
    enabled: !!body.enabled,
    avatar: body.avatar !== false,
    name: body.name !== false,
    presence: body.presence !== false,
  };
  const addons = { ...getAddonSettings(req.user), [addon.id]: s };
  const { error } = await supabase.from('users').update({ addons }).eq('name', req.user.name);
  if (error) return res.status(500).json({ error: 'Could not save add-on settings' });
  res.json({ ok: true, settings: s });
});


// ---------- Social (stored in the addons JSON column — no schema migration) ----------
const getSocial = u => (u && u.addons && u.addons.social && typeof u.addons.social === 'object') ? u.addons.social : {};
const socialOf = u => ({ following: Array.isArray(getSocial(u).following) ? getSocial(u).following : [], status: String(getSocial(u).status || '').slice(0, 80), wishlist: Array.isArray(getSocial(u).wishlist) ? getSocial(u).wishlist : [], showcase: getSocial(u).showcase || null, streakClaims: Array.isArray(getSocial(u).streakClaims) ? getSocial(u).streakClaims : [], reqNotes: (getSocial(u).reqNotes && typeof getSocial(u).reqNotes === 'object') ? getSocial(u).reqNotes : {} });
async function saveSocial(name, patch) {
  const { data: u } = await supabase.from('users').select('addons').eq('name', name).single();
  const addons = { ...(u?.addons || {}), social: { ...socialOf(u || {}), ...patch } };
  await supabase.from('users').update({ addons }).eq('name', name);
  return addons.social;
}
app.get('/api/social/me', auth, (req, res) => res.json(socialOf(req.user)));
app.get('/api/social/feed', auth, async (req, res) => {
  const friends = req.user.friends || [];
  const { data: gs } = await supabase.from('games').select('*').in('creator', friends.length ? friends : ['__none__']).order('created', { ascending: false }).limit(12);
  const playing = [];
  for (const f of friends) { const st = await statusOf(f); if (st.online && st.gameId) playing.push({ name: f, gameId: st.gameId, gameName: st.gameName }); }
  res.json({ games: (gs || []).map(gameSummary), playing });
});
app.get('/api/social/:name', auth, async (req, res) => {
  const { data: u } = await supabase.from('users').select('*').eq('name', key(req.params.name)).single();
  if (!u) return res.status(404).json({ error: 'User not found' });
  const soc = socialOf(u);
  const { data: all } = await supabase.from('users').select('addons').limit(5000);
  const followers = (all || []).filter(x => (socialOf(x).following || []).includes(u.name)).length;
  let show = null;
  if (soc.showcase) { const { data: g } = await supabase.from('games').select('*').eq('id', soc.showcase).single(); if (g) show = gameSummary(g); }
  res.json({ status: soc.status, following: soc.following.length, followers, showcase: show, isFollowing: (socialOf(req.user).following || []).includes(u.name) });
});
app.post('/api/social/follow/:name', auth, async (req, res) => {
  const { data: other } = await supabase.from('users').select('*').eq('name', key(req.params.name)).single();
  if (!other || other.name === req.user.name) return res.status(400).json({ error: 'Invalid user' });
  const soc = socialOf(req.user);
  const following = soc.following.includes(other.name) ? soc.following.filter(x => x !== other.name) : [...soc.following, other.name];
  await saveSocial(req.user.name, { following });
  if (following.includes(other.name)) notify(other.name, 'follow', `${req.user.name} followed you`, '#/users/' + encodeURIComponent(req.user.name));
  res.json({ following: following.includes(other.name), count: following.length });
});
app.post('/api/social/status', auth, async (req, res) => {
  const status = filter(String(req.body?.status || '')).slice(0, 80);
  await saveSocial(req.user.name, { status });
  res.json({ status });
});
app.post('/api/social/wishlist/:item', auth, async (req, res) => {
  const item = CATALOG.find(i => i.id === req.params.item);
  if (!item) return res.status(404).json({ error: 'No such item' });
  const soc = socialOf(req.user);
  const wishlist = soc.wishlist.includes(item.id) ? soc.wishlist.filter(x => x !== item.id) : [...soc.wishlist, item.id];
  await saveSocial(req.user.name, { wishlist });
  res.json({ wishlisted: wishlist.includes(item.id) });
});
app.post('/api/social/showcase', auth, async (req, res) => {
  const id = req.body?.gameId || null;
  if (id) { const { data: g } = await supabase.from('games').select('creator').eq('id', id).single(); if (!g || g.creator !== req.user.name) return res.status(400).json({ error: 'Only your own games can be showcased' }); }
  await saveSocial(req.user.name, { showcase: id });
  res.json({ showcase: id });
});
app.post('/api/social/streak-claim', auth, async (req, res) => {
  const m = Number(req.body?.milestone);
  const AMT = { 7: 50, 14: 150, 30: 400 };
  if (!AMT[m]) return res.status(400).json({ error: 'Milestone must be 7, 14 or 30' });
  const { data: u } = await supabase.from('users').select('*').eq('name', req.user.name).single();
  const soc = socialOf(u);
  if ((Number(u.tixStreak) || 0) < m) return res.status(400).json({ error: `Reach a ${m}-day streak first` });
  if (soc.streakClaims.includes(m)) return res.status(400).json({ error: 'Already claimed' });
  const addons = { ...(u.addons || {}), social: { ...soc, streakClaims: [...soc.streakClaims, m] } };
  await supabase.from('users').update({ funtix: (Number(u.funtix) || 0) + AMT[m], addons }).eq('name', req.user.name);
  res.json({ claimed: m, amount: AMT[m] });
});
app.post('/api/social/gift', auth, async (req, res) => {
  const amt = Math.floor(Number(req.body?.amount) || 0);
  if (amt < 1 || amt > 1000) return res.status(400).json({ error: 'Gift 1–1000 FunTix' });
  if ((Number(req.user.funtix) || 0) < amt) return res.status(400).json({ error: 'Not enough FunTix' });
  const { data: other } = await supabase.from('users').select('*').eq('name', key(req.body?.to || '')).single();
  if (!other || other.name === req.user.name) return res.status(400).json({ error: 'Invalid recipient' });
  await supabase.from('users').update({ funtix: (Number(req.user.funtix) || 0) - amt }).eq('name', req.user.name);
  await supabase.from('users').update({ funtix: (Number(other.funtix) || 0) + amt }).eq('name', other.name);
  notify(other.name, 'gift', `${req.user.name} gifted you ${amt} FunTix! 🎁`, '#/friends');
  res.json({ ok: true, sent: amt });
});

// FunWorx: returns only user-enabled shared identity data.
app.get('/api/addons/funworx/me', auth, async (req, res) => {
  const u = req.user;
  const s = getAddonSettings(u).funworx || {};
  if (!s.enabled) return res.status(403).json({ error: 'FunWorx add-on is not enabled' });
  const out = {};
  if (s.name !== false) out.name = u.name;
  if (s.avatar !== false) out.avatar = u.avatar || null;
  if (s.presence !== false) {
    const st = await statusOf(u.name);
    out.online = !!st.online;
    if (st.gameId) { out.gameId = st.gameId; out.gameName = st.gameName || ''; }
  }
  res.json(out);
});

app.post('/api/addons/voxelrush/link', auth, async (req, res) => {
  const s = getAddonSettings(req.user).voxelrush || {};
  if (!s.enabled) return res.status(403).json({ error: 'Turn on the VoxelRush add-on first' });
  for (const [k, v] of vrCodes) if (Date.now() - v.at > 5 * 60 * 1000) vrCodes.delete(k);
  const code = crypto.randomBytes(16).toString('hex');
  vrCodes.set(code, { name: req.user.name, at: Date.now() });
  res.json({ code, url: `https://voxelrush.pages.dev/?funtopia=${code}` });
});
app.get('/api/addons/voxelrush/redeem', async (req, res) => {
  const code = String(req.query.code || '');
  const c = vrCodes.get(code); vrCodes.delete(code);
  if (!c || Date.now() - c.at > 5 * 60 * 1000) return res.status(404).json({ error: 'Link expired — open VoxelRush from FunTopia again' });
  const { data: u } = await supabase.from('users').select('name,avatar,addons').eq('name', c.name).maybeSingle();
  const s = (u && getAddonSettings(u).voxelrush) || {};
  if (!u || !s.enabled) return res.status(403).json({ error: 'VoxelRush add-on is off' });
  const out = { funtopia: true };
  if (s.name !== false) out.name = u.name;
  if (s.avatar !== false) out.avatar = u.avatar?.colors || null;
  if (s.presence !== false) { const st = await statusOf(u.name); out.online = !!st.online; if (st.gameId) { out.gameId = st.gameId; out.gameName = st.gameName || ''; } }
  res.json(out);
});

app.post('/api/buy/:item', auth, async (req, res) => {
  const it = ITEM[req.params.item];
  if (!it) return res.status(404).json({ error: 'No such item' });
  if (it.limited) return res.status(403).json({ error: 'This item is event-only' });
  if (req.user.inventory.includes(it.id)) return res.status(400).json({ error: 'You already own this' });
  if (it.club && !isClub(req.user)) return res.status(403).json({ error: 'FriendClub members only' });
  const price = it.free ? 0 : it.price;
  if (req.user.funtix < price) return res.status(400).json({ error: 'Not enough FunTix' });

  const updatedInv = [...list(req.user, 'inventory'), it.id];
  const { data: updated, error } = await supabase.from('users').update({ funtix: req.user.funtix - price, inventory: updatedInv }).eq('name', req.user.name).select().single();
  if (error) return res.status(500).json({ error: error.message });
  res.json({ funtix: updated.funtix, inventory: updated.inventory });
});

app.post('/api/club/join', auth, async (req, res) => {
  const u = req.user;
  if (isAdmin(u) || u.clubForever) return res.status(400).json({ error: 'You already have free FriendClub' });
  if (u.funtix < ECON.CLUB_PRICE) return res.status(400).json({ error: 'Not enough FunTix' });

  const clubUntil = Math.max(Date.now(), u.clubUntil || 0) + ECON.CLUB_DAYS * 86400000;
  const updatedInv = [...list(u, 'inventory'), ...CATALOG.filter(it => it.club && !list(u, 'inventory').includes(it.id)).map(it => it.id)];

  const { data: updated, error } = await supabase.from('users').update({ funtix: u.funtix - ECON.CLUB_PRICE, clubUntil, inventory: updatedInv }).eq('name', u.name).select().single();
  if (error) return res.status(500).json({ error: error.message });
  res.json({ funtix: updated.funtix, club: true, clubUntil, inventory: updated.inventory });
});

app.get('/api/leaderboard', auth, async (req, res) => {
  const { data: allRows, error } = await supabase.from('users').select('*').order('funtix', { ascending: false }).order('created', { ascending: true });
  if (error) return res.status(500).json({ error: error.message });
  const all = allRows.filter(u => !isGuest(u) || u.name === req.user.name);
  const userIndex = all.findIndex(u => u.name === req.user.name);
  res.json({
    top: await Promise.all(all.slice(0, 50).map(async u => ({
      name: u.name, avatar: u.avatar, funtix: u.funtix, club: isClub(u), badge: badgeOf(u),
      ...await statusOf(u.name)
    }))),
    rank: userIndex + 1, total: all.length, funtix: req.user.funtix,
  });
});

app.get('/api/users/:name', auth, async (req, res) => {
  // Numeric param = a user id (e.g. /api/users/1); otherwise a username.
  const byId = /^\d+$/.test(req.params.name);
  const q = byId
    ? supabase.from('users').select('*').eq('user_id', Number(req.params.name))
    : supabase.from('users').select('*').eq('name', key(req.params.name));
  const { data: u, error: uErr } = await q.single();
  if (uErr || !u) return res.status(404).json({ error: 'User not found' });

  const { data: gamesData } = await supabase.from('games').select('*').ilike('creator', key(u.name));
  const games = (gamesData || []).map(gameSummary);

  const { data: friendsData } = await supabase.from('users').select('*').in('name', u.friends || []);
  const friends = await Promise.all((friendsData || []).map(publicUser));

  res.json({
    ...await publicUser(u), games: games || [], friendsList: friends || [],
    isFriend: (req.user.friends || []).includes(key(u.name)), requested: (u.requests || []).includes(key(req.user.name))
  });
});

app.get('/api/search/users', auth, async (req, res) => {
  const q = key(String(req.query.q || ''));
  const { data: users } = await supabase.from('users').select('*').ilike('name', `%${q}%`).limit(30);
  res.json(await Promise.all((users || []).map(publicUser)));
});

function adminOnly(req, res, next) {
  if (!isAdmin(req.user) && !isOwner(req.user)) return res.status(403).json({ error: 'Admins only' });
  next();
}

app.get('/api/admin/users', auth, adminOnly, async (req, res) => {
  const q = key(String(req.query.q || ''));
  const { data: users, error } = await supabase.from('users').select('*').ilike('name', `%${q}%`).order('name').limit(100);
  if (error) return res.status(500).json({ error: error.message });
  res.json(await Promise.all((users || []).map(async u => ({ ...await publicUser(u), clubForever: isAdmin(u) || !!u.clubForever, clubUntil: u.clubUntil || 0, funtix: u.funtix, aiAccess: isOwner(u) || isAdmin(u) || !!u.aiAccess, banned: !!u.banned && (!u.bannedUntil || u.bannedUntil > Date.now()), banReason: u.banReason || '', bannedUntil: u.bannedUntil || 0, admin: isAdmin(u), owner: isOwner(u), envAdmin: ADMINS.includes(u.name.toLowerCase()) }))));
});

app.post('/api/admin/club/:name', auth, adminOnly, async (req, res) => {
  const { data: u, error: uErr } = await supabase.from('users').select('*').eq('name', key(req.params.name)).single();
  if (uErr || !u) return res.status(400).json({ error: 'User not found' });
  if (isAdmin(u)) return res.status(400).json({ error: 'Admins always have FriendClub' });
  let changes;
  if (req.body?.on) {
    const updatedInv = [...(u.inventory || []), ...CATALOG.filter(it => it.club && !u.inventory?.includes(it.id)).map(it => it.id)];
    changes = { clubForever: true, inventory: updatedInv };
  } else {
    changes = { clubForever: false, clubUntil: 0 };
  }
  const { data: updated, error } = await supabase.from('users').update(changes).eq('name', u.name).select().single();
  if (error) return res.status(500).json({ error: error.message });
  res.json({ ...await publicUser(updated), clubForever: isAdmin(updated) || !!updated.clubForever, clubUntil: updated.clubUntil || 0, funtix: updated.funtix });
});

// Custom badges
app.get('/api/badges', async (req, res) => {
  res.json(badgeDefs());
});
app.post('/api/admin/badges', auth, adminOnly, async (req, res) => {
  const name = String(req.body?.name || '').trim().slice(0, 30);
  const icon = String(req.body?.icon || '🏅').slice(0, 4);
  const color = String(req.body?.color || '#888888').slice(0, 7);
  const desc = String(req.body?.desc || '').trim().slice(0, 100);
  let image = String(req.body?.image || '').slice(0, 300000);
  if (image && !image.startsWith('data:image/')) image = '';
  if (!name) return res.status(400).json({ error: 'Name required' });
  const id = 'custom_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  const badge = { id, name, icon, color, desc, image, createdBy: req.user.name, created: Date.now() };
  const { error } = await supabase.from('badges').insert(badge);
  if (error) return res.status(500).json({ error: 'Failed to create badge' });
  await loadCustomBadges();
  res.json({ ok: true, badge: badgeDefs()[id] });
});
app.delete('/api/admin/badges/:id', auth, adminOnly, async (req, res) => {
  const id = req.params.id;
  if (!CUSTOM_BADGES[id]) return res.status(404).json({ error: 'Custom badge not found' });
  await supabase.from('badges').delete().eq('id', id);
  // Remove from all users
  const { data: users } = await supabase.from('users').select('name, earnedBadges, badge').neq('earnedBadges', null);
  for (const u of (users || [])) {
    const earned = (Array.isArray(u.earnedBadges) ? u.earnedBadges : []).filter(b => b !== id);
    const upd = { earnedBadges: earned };
    if (u.badge === id) upd.badge = 'none';
    if (earned.length !== (u.earnedBadges || []).length || u.badge === id) {
      await supabase.from('users').update(upd).eq('name', u.name);
    }
  }
  await loadCustomBadges();
  res.json({ ok: true });
});
app.post('/api/admin/users/:name/command', auth, adminOnly, async (req, res) => {
  const { data: user, error: findError } = await supabase.from('users').select('*').eq('name', key(req.params.name)).single();
  if (findError || !user) return res.status(404).json({ error: 'User not found' });
  const command = String(req.body?.command || '');
  let updates, message;
  if (command === 'grant_tix') {
    const amount = Math.max(1, Math.min(10000, Math.floor(Number(req.body?.amount) || 100)));
    updates = { funtix: (Number(user.funtix) || 0) + amount };
    message = `Gave ${amount} FunTix to ${user.name}`;
  } else if (command === 'give_all_items') {
    // Every NON-limited item; limited/grant-only items stay owner-granted only.
    updates = { inventory: CATALOG.filter(item => !item.limited).map(item => item.id) };
    message = `Gave every marketplace item to ${user.name}`;
  } else if (command === 'reset_daily') {
    updates = { tixDay: null };
    message = `Reset ${user.name}'s daily reward`;
  } else if (command === 'grant_badge') {
    const badgeId = String(req.body?.badge || '').trim();
    const def = badgeDefs()[badgeId];
    if (!def) return res.status(400).json({ error: 'Unknown badge' });
    const earned = [...new Set([...(Array.isArray(user.earnedBadges) ? user.earnedBadges : []), badgeId])];
    updates = { earnedBadges: earned };
    message = `Gave ${def.name} badge to ${user.name}`;
  } else if (command === 'revoke_badge') {
    const badgeId = String(req.body?.badge || '').trim();
    const def = badgeDefs()[badgeId];
    if (!def) return res.status(400).json({ error: 'Unknown badge' });
    const earned = (Array.isArray(user.earnedBadges) ? user.earnedBadges : []).filter(id => id !== badgeId);
    updates = { earnedBadges: earned };
    message = `Removed ${def.name} badge from ${user.name}`;
  } else if (command === 'grant_ai') {
    updates = { aiAccess: true };
    message = `Granted AI coder access to ${user.name}`;
  } else if (command === 'revoke_ai') {
    updates = { aiAccess: false };
    message = `Revoked AI coder access from ${user.name}`;
  } else if (command === 'ban') {
    if (!isOwner(req.user) && !isAdmin(req.user)) return res.status(403).json({ error: 'Staff only' });
    const reason = String(req.body?.reason || 'No reason given').slice(0, 200);
    updates = { banned: true, banReason: reason, bannedUntil: 0 };
    message = `Banned ${user.name}: ${reason}`;
  } else if (command === 'unban') {
    updates = { banned: false, banReason: '', bannedUntil: 0 };
    message = `Unbanned ${user.name}`;
  } else if (command === 'grant_admin') {
    if (!isOwner(req.user)) return res.status(403).json({ error: 'Only owners can grant admin' });
    if (isAdmin(user)) return res.status(400).json({ error: 'Already an admin' });
    updates = { admin: true };
    message = `Granted full admin to ${user.name}`;
  } else if (command === 'revoke_admin') {
    if (!isOwner(req.user)) return res.status(403).json({ error: 'Only owners can revoke admin' });
    if (isOwner(user)) return res.status(400).json({ error: 'Cannot revoke an owner' });
    updates = { admin: false };
    message = `Revoked admin from ${user.name}`;
  } else if (command === 'grant_owner') {
    if (!isOwner(req.user)) return res.status(403).json({ error: 'Only owners can grant owner' });
    if (isOwner(user)) return res.status(400).json({ error: 'Already an owner' });
    await setOwner(user.name, true);
    updates = { aiAccess: true };
    message = `Made ${user.name} an owner (with AI access)`;
  } else if (command === 'revoke_owner') {
    if (!isOwner(req.user)) return res.status(403).json({ error: 'Only owners can revoke owner' });
    const n = user.name.toLowerCase();
    if (n === 'fun' || ADMINS.includes(n)) return res.status(400).json({ error: 'Cannot revoke a root owner' });
    await setOwner(user.name, false);
    message = `Revoked owner from ${user.name}`;
  } else if (command === 'take_tix') {
    if (!isOwner(req.user)) return res.status(403).json({ error: 'Owner only' });
    const amount = Math.max(1, Math.min(100000, Math.floor(Number(req.body?.amount) || 100)));
    updates = { funtix: Math.max(0, (Number(user.funtix) || 0) - amount) };
    message = `Took ${amount} FunTix from ${user.name}`;
  } else if (command === 'grant_moderator') {
    if (!isOwner(req.user)) return res.status(403).json({ error: 'Owner only' });
    await setModerator(user.name, true);
    updates = {}; message = `Made ${user.name} a moderator`;
  } else if (command === 'revoke_moderator') {
    if (!isOwner(req.user)) return res.status(403).json({ error: 'Owner only' });
    if (isOwner(user)) return res.status(400).json({ error: 'Cannot demote an owner' });
    await setModerator(user.name, false);
    updates = {}; message = `Removed moderator from ${user.name}`;
  } else if (command === 'grant_funpanel') {
    if (!isOwner(req.user)) return res.status(403).json({ error: 'Owner only' });
    if (isAdmin(user)) return res.status(400).json({ error: `${user.name} already has FunPanel access` });
    await setFunpanel(user.name, true);
    updates = {}; message = `Gifted FunPanel to ${user.name} (moderator-level powers in games)`;
  } else if (command === 'revoke_funpanel') {
    if (!isOwner(req.user)) return res.status(403).json({ error: 'Owner only' });
    if (isAdmin(user) || MODERATORS.includes(key(user.name))) return res.status(400).json({ error: `${user.name} keeps FunPanel through their staff role` });
    await setFunpanel(user.name, false);
    updates = {}; message = `Revoked FunPanel from ${user.name}`;
  } else if (command === 'grant_item') {
    if (!isOwner(req.user)) return res.status(403).json({ error: 'Owner only' });
    const itemId = String(req.body?.item || '').trim();
    if (!CATALOG.some(i => i.id === itemId)) return res.status(400).json({ error: 'Unknown item id' });
    if (itemId === 'head_slimebody' && user.name.toLowerCase() !== 'gimkid') return res.status(400).json({ error: 'The Slime Skin is exclusive to @gimkid' });
    updates = { inventory: [...new Set([...(user.inventory || []), itemId])] };
    message = `Gave ${itemId} to ${user.name}`;
  } else if (command === 'revoke_item') {
    if (!isOwner(req.user)) return res.status(403).json({ error: 'Owner only' });
    const itemId = String(req.body?.item || '').trim();
    updates = { inventory: (user.inventory || []).filter(id => id !== itemId) };
    message = `Removed ${itemId} from ${user.name}`;
  } else if (command === 'give_club') {
    if (!isOwner(req.user)) return res.status(403).json({ error: 'Owner only' });
    updates = { clubForever: true };
    message = `Gave FriendClub to ${user.name}`;
  } else if (command === 'revoke_club') {
    if (!isOwner(req.user)) return res.status(403).json({ error: 'Owner only' });
    updates = { clubForever: false, clubUntil: 0 };
    message = `Revoked FriendClub from ${user.name}`;
  } else if (command === 'reset_password') {
    if (!isOwner(req.user)) return res.status(403).json({ error: 'Owner only' });
    const temp = 'fun' + Math.random().toString(36).slice(2, 8);
    const salt = crypto.randomBytes(8).toString('hex');
    updates = { salt, pw: hash(temp, salt) };
    message = `${user.name}'s temporary password: ${temp}`;
  } else if (command === 'rename') {
    if (!isOwner(req.user)) return res.status(403).json({ error: 'Owner only' });
    const newName = key(String(req.body?.newName || '').trim());
    if (!/^[a-z0-9_]{3,16}$/.test(newName)) return res.status(400).json({ error: 'Name must be 3-16 chars: a-z, 0-9, _' });
    const { data: taken } = await supabase.from('users').select('name').eq('name', newName).maybeSingle();
    if (taken) return res.status(400).json({ error: 'That name is taken' });
    updates = { name: newName };
    message = `Renamed ${user.name} to ${newName}`;
  } else if (command === 'reset_avatar') {
    if (!isOwner(req.user)) return res.status(403).json({ error: 'Owner only' });
    updates = { avatar: structuredClone(DEFAULT_AVATAR) };
    message = `Reset ${user.name}'s avatar`;
  } else if (command === 'unmute') {
    if (!isOwner(req.user)) return res.status(403).json({ error: 'Owner only' });
    mutes.delete(key(user.name));
    try { await supabase.from('users').update({ mutedUntil: null, muteReason: null }).eq('name', user.name); } catch {}
    updates = {}; message = `Unmuted ${user.name}`;
  } else if (command === 'system_dm') {
    if (!isOwner(req.user)) return res.status(403).json({ error: 'Owner only' });
    const text = String(req.body?.text || '').slice(0, 500);
    if (!text) return res.status(400).json({ error: 'Empty message' });
    await supabase.from('dms').insert({ sender: 'Funtopia', recipient: user.name, text: '📢 ' + text, created: Date.now() });
    updates = {}; message = `Sent system DM to ${user.name}`;
  } else if (command === 'wipe_games') {
    if (!isOwner(req.user)) return res.status(403).json({ error: 'Owner only' });
    await supabase.from('games').delete().ilike('creator', key(user.name));
    updates = {}; message = `Deleted all games by ${user.name}`;
  } else if (command === 'clear_friends') {
    if (!isOwner(req.user)) return res.status(403).json({ error: 'Owner only' });
    updates = { friends: [], requests: [] };
    message = `Cleared ${user.name}'s friends and requests`;
  } else if (command === 'clear_badges') {
    if (!isOwner(req.user)) return res.status(403).json({ error: 'Owner only' });
    updates = { earnedBadges: [], badge: 'none' };
    message = `Cleared ${user.name}'s badges`;
  } else {
    return res.status(400).json({ error: 'Unknown admin command' });
  }
  let updated = user;
  if (updates && Object.keys(updates).length) {
    const { data, error } = await supabase.from('users').update(updates).eq('name', user.name).select().single();
    if (error) return res.status(500).json({ error: error.message });
    updated = data;
  }
  const isBanned = !!updated.banned && (!updated.bannedUntil || updated.bannedUntil > Date.now());
  res.json({ ok: true, message, user: { ...await publicUser(updated), funtix: updated.funtix, clubForever: isAdmin(updated) || !!updated.clubForever, aiAccess: isOwner(updated) || isAdmin(updated) || !!updated.aiAccess, banned: isBanned, banReason: updated.banReason || '', bannedUntil: updated.bannedUntil || 0, admin: isAdmin(updated), owner: isOwner(updated) } });
});

// View a player's inventory (owner only).
app.get('/api/admin/users/:name/inventory', auth, async (req, res) => {
  if (!isOwner(req.user)) return res.status(403).json({ error: 'Owner only' });
  const { data: u } = await supabase.from('users').select('name, inventory').eq('name', key(req.params.name)).maybeSingle();
  if (!u) return res.status(404).json({ error: 'User not found' });
  res.json({ name: u.name, items: (u.inventory || []).map(id => { const it = CATALOG.find(i => i.id === id); return { id, name: it ? it.name : id }; }) });
});

app.get('/api/admin/games', auth, adminOnly, async (req, res) => {
  const q = key(String(req.query.q || ''));
  try { res.json(await adminGamesList(q)); }
  catch (e) { return res.status(500).json({ error: e.message }); }
});
app.post('/api/admin/games/:id/command', auth, adminOnly, async (req, res) => {
  const { data: g } = await supabase.from('games').select('*').eq('id', req.params.id).maybeSingle();
  if (!g) return res.status(404).json({ error: 'Game not found' });
  const command = String(req.body?.command || '');
  let message;
  if (command === 'toggle_publish') {
    const { error } = await supabase.from('games').update({ unpublished: !g.unpublished }).eq('id', g.id);
    if (error) return res.status(500).json({ error: /unpublished/i.test(error.message) ? 'Database is missing the games.unpublished column — run the SQL from chat, then retry.' : error.message });
    message = g.unpublished ? `Published "${g.name}"` : `Unpublished "${g.name}" (hidden from Discover)`;
  } else if (command === 'feature') {
    await setFeatured(g.id, true); message = `Featured "${g.name}" on Discover`;
  } else if (command === 'unfeature') {
    await setFeatured(g.id, false); message = `Unfeatured "${g.name}"`;
  } else if (command === 'rename') {
    const name = String(req.body?.name || '').slice(0, 50).trim() || 'Untitled Game';
    const { error } = await supabase.from('games').update({ name }).eq('id', g.id);
    if (error) return res.status(500).json({ error: error.message });
    message = `Renamed to "${name}"`;
  } else if (command === 'reset_visits') {
    if (!isOwner(req.user)) return res.status(403).json({ error: 'Owner only' });
    await supabase.from('games').update({ visits: 0 }).eq('id', g.id);
    message = `Reset visits for "${g.name}"`;
  } else if (command === 'delete') {
    if (!isOwner(req.user)) return res.status(403).json({ error: 'Owner only' });
    await supabase.from('games').delete().eq('id', g.id);
    featuredGames.delete(g.id);
    message = `Deleted "${g.name}"`;
  } else return res.status(400).json({ error: 'Unknown game command' });
  res.json({ ok: true, message });
});

let siteAnnounce = null, maintenance = false;
app.post('/api/admin/site/command', auth, async (req, res) => {
  if (!isOwner(req.user)) return res.status(403).json({ error: 'Owner only' });
  const command = String(req.body?.command || '');
  if (command === 'announce') {
    const text = String(req.body?.text || '').slice(0, 200);
    if (!text) return res.status(400).json({ error: 'Empty announcement' });
    siteAnnounce = { text, t: Date.now(), by: req.user.name };
    return res.json({ ok: true, message: 'Announcement broadcast site-wide' });
  } else if (command === 'clear_announce') {
    siteAnnounce = null;
    return res.json({ ok: true, message: 'Announcement cleared' });
  } else if (command === 'maintenance') {
    maintenance = !!req.body?.on;
    return res.json({ ok: true, message: maintenance ? 'Maintenance mode ON — only owners can log in' : 'Maintenance mode OFF' });
  } else if (command === 'kick_all') {
    let n = 0;
    for (const [, room] of rooms) for (const [, p] of room.players) { try { send(p.ws, { t: 'kicked', reason: 'Server restart by staff' }); p.ws.close(); } catch {} n++; }
    rooms.clear();
    return res.json({ ok: true, message: `Kicked ${n} players from all games` });
  } else if (command === 'funtix_rain') {
    const amount = Math.max(1, Math.min(1000, Math.floor(Number(req.body?.amount) || 50)));
    const duration = 30;
    for (const [, room] of rooms) {
      room.tixRain = { amount, until: Date.now() + duration * 1000 };
      broadcast(room, { t: 'tix_rain', amount, duration });
      broadcast(room, { t: 'sys', text: `🌧️ FunTix rain! Catch falling tickets for +${amount} each!` });
    }
    return res.json({ ok: true, message: `FunTix rain started: ${amount} per ticket, ${duration}s` });
  }
  return res.status(400).json({ error: 'Unknown site command' });
});
app.get('/api/site', (req, res) => res.json({ announce: siteAnnounce, maintenance }));
app.post('/api/admin/club/reset-all', auth, async (req, res) => {
  if (!isOwner(req.user)) return res.status(403).json({ error: 'Owners only' });
  // Remove FriendClub from everyone except @fun
  const { data: users } = await supabase.from('users').select('name').neq('name', 'fun');
  let count = 0;
  for (const u of (users || [])) {
    try {
      await supabase.from('users').update({ clubForever: false, clubUntil: 0 }).eq('name', u.name);
      count++;
    } catch {}
  }
  res.json({ ok: true, cleared: count });
});
app.post('/api/test-obby', auth, async (req, res) => {
  const { world } = req.body || {};
  if (!world) return res.status(400).json({ error: 'No world provided' });
  const result = validateObby(world);
  res.json(result);
});
app.get('/api/admin/farms', auth, async (req, res) => {
  if (!isOwner(req.user)) return res.status(403).json({ error: 'Owners only' });
  res.json({ reports: farmReports });
});
app.post('/api/admin/farms/:gameId/delete', auth, async (req, res) => {
  if (!isOwner(req.user)) return res.status(403).json({ error: 'Owners only' });
  const { error } = await supabase.from('games').delete().eq('id', req.params.gameId);
  if (error) return res.status(500).json({ error: 'Delete failed' });
  const idx = farmReports.findIndex(r => r.gameId === req.params.gameId);
  if (idx >= 0) farmReports.splice(idx, 1);
  res.json({ ok: true });
});

// Named moderator group (seeded by Zayd). Moderators can mute, kick and review
// flagged content. Bans always need two separate confirmations from two people.
const MODERATORS = ['bro', 'fun', 'nsc9510alt', 'nsc9510ft'];
async function setModerator(name, on) {
  const k = key(name);
  try {
    const { error } = await supabase.from('users').update({ moderator: !!on }).eq('name', k);
    if (error) throw error;
    extraMods.delete(k);
  } catch { on ? extraMods.add(k) : extraMods.delete(k); }
}
async function setFunpanel(name, on) {
  const k = key(name);
  try {
    const { error } = await supabase.from('users').update({ funpanel: !!on }).eq('name', k);
    if (error) throw error;
    funpanelGifted.delete(k);
  } catch { on ? funpanelGifted.add(k) : funpanelGifted.delete(k); }
}
async function setOwner(name, on) {
  const k = key(name);
  try {
    const { error } = await supabase.from('users').update({ owner: !!on }).eq('name', k);
    if (error) throw error;
    extraOwners.delete(k);
  } catch { on ? extraOwners.add(k) : extraOwners.delete(k); }
}
function hasFunpanel(u) { return !!u && (!!u.funpanel || funpanelGifted.has(String(u.name || '').toLowerCase())); }
function isMod(u) { return !!u && (isAdmin(u) || !!u.moderator || hasFunpanel(u) || MODERATORS.includes(String(u.name || '').toLowerCase()) || extraMods.has(String(u.name || '').toLowerCase())); }
const modOnly = (req, res, next) => isMod(req.user) ? next() : res.status(403).json({ error: 'Moderators only' });
const modLog = [];
function logMod(by, action, target, reason) { modLog.unshift({ t: Date.now(), by, action, target, reason: String(reason || '').slice(0, 200) }); if (modLog.length > 200) modLog.length = 200; }

// Mutes: persisted to users.mutedUntil/muteReason when those columns exist,
// otherwise kept in memory.
const mutes = new Map();
async function muteUser(name, minutes, reason, by) {
  const mins = Math.max(1, Math.min(1440, Math.floor(minutes) || 30));
  const until = Date.now() + mins * 60000;
  const { error } = await supabase.from('users').update({ mutedUntil: until, muteReason: reason }).eq('name', name);
  if (error) mutes.set(name.toLowerCase(), { until, reason }); else mutes.delete(name.toLowerCase());
  logMod(by, 'mute', name, `${reason} (${mins}m)`);
  return until;
}
function muteState(u) {
  const mem = mutes.get(String(u.name || '').toLowerCase());
  const memUntil = mem && mem.until > Date.now() ? mem.until : 0;
  const dbUntil = Number(u.mutedUntil) || 0;
  const until = Math.max(dbUntil, memUntil);
  if (until <= Date.now()) return null;
  return { until, reason: dbUntil >= memUntil ? (u.muteReason || '') : (mem?.reason || '') };
}

// Flagged-content reports + automated first-pass triage.
// The triage labels every report (clear / review / urgent) so humans know what
// to look at first. It never mutes, kicks or bans anyone on its own.
let reports = [], nextRid = 1;
function triage(text) {
  const t = String(text || '').toLowerCase();
  const flags = [];
  if (/\d{3}[-.\s]?\d{3}[-.\s]?\d{4}/.test(t) || /[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/i.test(t)) flags.push('personal-info');
  if (['kill you', 'kys', 'murder', 'rape', 'bomb', 'shoot you', 'stab you', 'hurt you'].some(w => t.includes(w))) flags.push('threat');
  if (BAD.some(w => new RegExp('\\b' + w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\b').test(t))) flags.push('profanity');
  if (t.includes('discord.gg') || /https?:\/\//.test(t)) flags.push('link');
  if (/(.)\1{5,}/.test(t)) flags.push('spam');
  const label = (flags.includes('threat') || flags.includes('personal-info')) ? 'urgent' : flags.length ? 'review' : 'clear';
  return { label, flags };
}

// Bans need two separate confirmations from two different staff members.
// Step 1 issues a short-lived token; step 2 (by someone else) executes.
const banTokens = new Map();
function beginBan(by, targetName, reason, days) {
  const token = crypto.randomBytes(16).toString('hex');
  banTokens.set(token, { name: targetName, reason, days, by, expires: Date.now() + 10 * 60000 });
  return token;
}
function takeBan(token, confirmer) {
  const b = banTokens.get(token);
  if (!b) return { error: 'Confirmation expired or invalid. Start the ban again.' };
  banTokens.delete(token);
  if (b.expires < Date.now()) return { error: 'Confirmation expired. Start the ban again.' };
  if (String(b.by).toLowerCase() === String(confirmer).toLowerCase()) return { error: 'A different moderator or admin must give the second confirmation.' };
  return { ban: b };
}
async function executeBan(name, reason, days, by) {
  const { error } = await supabase.from('users').update({ banned: true, banReason: reason, bannedUntil: days > 0 ? Date.now() + days * 864e5 : 0 }).eq('name', name);
  if (error) throw new Error(error.message);
  await supabase.from('sessions').delete().eq('username', name);
  logMod(by, 'ban', name, `${reason}${days ? ` (${days}d)` : ' (permanent)'}`);
}

async function modTarget(name) {
  const { data } = await supabase.from('users').select('*').eq('name', key(String(name || ''))).maybeSingle();
  return data || null;
}
const staffGuard = target => isMod(target) ? 'You cannot take moderation action against staff.' : null;

app.get('/api/moderators', async (req, res) => {
  const set = new Set(MODERATORS);
  try { const { data } = await supabase.from('users').select('name').eq('moderator', true); for (const u of data || []) set.add(String(u.name).toLowerCase()); } catch {}
  const out = [];
  for (const name of set) {
    let role = 'moderator';
    try {
      const { data: u } = await supabase.from('users').select('name,admin').eq('name', name).maybeSingle();
      if (u) role = roleOf(u);
    } catch {}
    out.push({ name, role });
  }
  const rank = r => ({ owner: 0, admin: 1, moderator: 2 }[r] ?? 3);
  out.sort((a, b) => rank(a.role) - rank(b.role) || a.name.localeCompare(b.name));
  res.json(out);
});

app.post('/api/report', auth, async (req, res) => {
  const type = ['user', 'game', 'message'].includes(req.body?.type) ? req.body.type : 'user';
  const target = String(req.body?.target || '').slice(0, 60).trim();
  const reason = String(req.body?.reason || '').slice(0, 120).trim();
  const details = String(req.body?.details || '').slice(0, 500).trim();
  if (!target || !reason) return res.status(400).json({ error: 'Target and reason are required' });
  const { label, flags } = triage(`${target} ${reason} ${details}`);
  const r = { id: nextRid++, t: Date.now(), by: req.user.name, type, target, reason, details, label, flags, status: 'open' };
  reports.unshift(r); if (reports.length > 500) reports.length = 500;
  res.json({ ok: true, id: r.id, label, message: label === 'urgent' ? 'Report received and escalated for urgent review.' : 'Report received. Moderators will review it.' });
});

app.get('/api/mod/queue', auth, modOnly, (req, res) => {
  const open = reports.filter(r => r.status === 'open');
  open.sort((a, b) => (a.label === 'urgent' ? 0 : 1) - (b.label === 'urgent' ? 0 : 1) || b.t - a.t);
  res.json(open);
});

app.post('/api/mod/reports/:id', auth, modOnly, (req, res) => {
  const r = reports.find(x => x.id === Number(req.params.id));
  if (!r) return res.status(404).json({ error: 'Report not found' });
  if (!['dismiss', 'resolve'].includes(req.body?.action)) return res.status(400).json({ error: 'Unknown action' });
  r.status = req.body.action === 'dismiss' ? 'dismissed' : 'resolved';
  r.reviewedBy = req.user.name; r.reviewedAt = Date.now();
  logMod(req.user.name, 'report-' + r.status, r.target, r.reason);
  res.json({ ok: true });
});

app.get('/api/mod/log', auth, modOnly, (req, res) => res.json(modLog.slice(0, 100)));

app.get('/api/mod/ban/pending', auth, modOnly, (req, res) => {
  res.json([...banTokens.entries()].map(([token, b]) => ({ token, name: b.name, reason: b.reason, days: b.days, by: b.by, expires: b.expires })));
});

app.post('/api/mod/mute', auth, modOnly, async (req, res) => {
  const target = await modTarget(req.body?.name);
  if (!target) return res.status(404).json({ error: 'User not found' });
  const g = staffGuard(target); if (g) return res.status(400).json({ error: g });
  const minutes = Math.max(1, Math.min(1440, Math.floor(Number(req.body?.minutes) || 30)));
  const reason = String(req.body?.reason || '').slice(0, 200) || 'Muted by a moderator';
  const until = await muteUser(target.name, minutes, reason, req.user.name);
  notify(target.name, 'mod', `You were muted for ${minutes} minutes: ${reason}`, '#/moderation');
  res.json({ ok: true, until });
});

app.post('/api/mod/unmute', auth, modOnly, async (req, res) => {
  const target = await modTarget(req.body?.name);
  if (!target) return res.status(404).json({ error: 'User not found' });
  mutes.delete(target.name.toLowerCase());
  try { await supabase.from('users').update({ mutedUntil: 0, muteReason: '' }).eq('name', target.name); } catch {}
  logMod(req.user.name, 'unmute', target.name, '');
  res.json({ ok: true });
});

app.post('/api/mod/kick', auth, modOnly, async (req, res) => {
  const target = await modTarget(req.body?.name);
  if (!target) return res.status(404).json({ error: 'User not found' });
  const g = staffGuard(target); if (g) return res.status(400).json({ error: g });
  const reason = String(req.body?.reason || '').slice(0, 200) || 'Kicked by a moderator';
  let n = 0;
  for (const room of rooms.values()) for (const p of [...room.players.values()]) {
    if (p.name.toLowerCase() === target.name.toLowerCase()) { send(p.ws, { t: 'kicked', reason }); try { p.ws.close(); } catch {} n++; }
  }
  logMod(req.user.name, 'kick', target.name, reason);
  notify(target.name, 'mod', `You were kicked from your game session: ${reason}`, '#/moderation');
  res.json({ ok: true, sessions: n });
});

// Announce a message to every live game server (moderators and up).
app.post('/api/mod/announce', auth, modOnly, async (req, res) => {
  const text = String(req.body?.text || '').slice(0, 200);
  if (!text) return res.status(400).json({ error: 'Empty announcement' });
  for (const room of rooms.values()) broadcast(room, { t: 'sys', text: '📢 ' + filter(text) });
  logMod(req.user.name, 'announce', '-', text);
  res.json({ ok: true });
});

// Send realtime msg to player's sessions.
app.post('/api/mod/send', auth, modOnly, async (req, res) => {
  const target = await modTarget(req.body?.name);
  if (!target) return res.status(404).json({ error: 'User not found' });
  const g = staffGuard(target); if (g) return res.status(400).json({ error: g });
  const kind = req.body?.kind;
  let msg = null;
  if (kind === 'bring') {
    const x = +req.body.x, y = +req.body.y, z = +req.body.z;
    if (![x, y, z].every(Number.isFinite)) return res.status(400).json({ error: 'Bad coordinates' });
    msg = { t: 'tp', x, y: y + 3, z };
  } else if (kind === 'freeze') {
    msg = { t: 'freeze', on: !!req.body.on };
  } else if (kind === 'tospawn') {
    msg = { t: 'tp', x: 0, y: 10, z: 0 };
  } else if (kind === 'slap') {
    msg = { t: 'slap' };
  } else if (kind === 'launch') {
    msg = { t: 'launch' };
  } else if (kind === 'emote') {
    msg = { t: 'forceEmote', e: String(req.body.emote || 'dance') };
  } else if (kind === 'dm') {
    msg = { t: 'sys', text: `📩 Staff DM: ${filter(String(req.body.text || '').slice(0, 200))}` };
  }
  if (!msg) return res.status(400).json({ error: 'Unknown message kind' });
  let n = 0;
  for (const room of rooms.values()) for (const p of room.players.values()) {
    if (p.name.toLowerCase() === target.name.toLowerCase()) { send(p.ws, msg); n++; }
  }
  logMod(req.user.name, kind, target.name, n + ' session(s)');
  res.json({ ok: true, sessions: n });
});

// Glitch every game in progress: every player's screen glitches with a
// dreadful image of the staff member who fired it (FunPanel button).
app.post('/api/mod/glitch-all', auth, modOnly, async (req, res) => {
  let n = 0;
  for (const [, room] of rooms) {
    try { broadcast(room, { t: 'glitch', name: req.user.name, avatar: req.user.avatar, item: 'gear_glitchblade' }); n++; } catch {}
  }
  logMod(req.user.name, 'glitch-all', 'all rooms', n + ' room(s)');
  res.json({ ok: true, rooms: n });
});

// Grant FunTix to a user (admins and up).
app.post('/api/admin/funtix', auth, adminOnly, async (req, res) => {
  const target = await modTarget(req.body?.name);
  if (!target) return res.status(404).json({ error: 'User not found' });
  const amount = Math.floor(+req.body?.amount);
  if (!Number.isFinite(amount) || amount < 1 || amount > 10000) return res.status(400).json({ error: 'Amount must be 1-10000' });
  const { data, error } = await supabase.from('users').update({ funtix: (target.funtix || 0) + amount }).eq('name', target.name).select('funtix').single();
  if (error) return res.status(500).json({ error: 'DB error' });
  logMod(req.user.name, 'grant_tix', target.name, '+' + amount);
  notify(target.name, 'funtix', `${req.user.name} gave you ${amount} FunTix! 🎉`, '#/');
  for (const room of rooms.values()) for (const p of room.players.values()) {
    if (p.name.toLowerCase() === target.name.toLowerCase()) send(p.ws, { t: 'money', funtix: data.funtix });
  }
  res.json({ ok: true, funtix: data.funtix });
});

app.post('/api/mod/ban/initiate', auth, modOnly, async (req, res) => {
  const target = await modTarget(req.body?.name);
  if (!target) return res.status(404).json({ error: 'User not found' });
  const g = staffGuard(target); if (g) return res.status(400).json({ error: g });
  const reason = String(req.body?.reason || '').slice(0, 200) || 'Banned by a moderator';
  const days = Math.max(0, Math.min(365, Math.floor(Number(req.body?.days) || 0)));
  const token = beginBan(req.user.name, target.name, reason, days);
  res.json({ ok: true, needsConfirm: true, token, summary: `Ban ${target.name}${days ? ` for ${days} days` : ' permanently'}: ${reason}. A different moderator or admin must confirm.` });
});

app.post('/api/mod/ban/confirm', auth, modOnly, async (req, res) => {
  const r = takeBan(String(req.body?.token || ''), req.user.name);
  if (r.error) return res.status(400).json({ error: r.error });
  const target = await modTarget(r.ban.name);
  if (!target) return res.status(404).json({ error: 'User not found' });
  const g = staffGuard(target); if (g) return res.status(400).json({ error: g });
  try { await executeBan(target.name, r.ban.reason, r.ban.days, `${r.ban.by} + ${req.user.name}`); }
  catch (e) { return res.status(500).json({ error: e.message }); }
  notify(target.name, 'mod', `Your account was banned: ${r.ban.reason}`, '#/moderation');
  res.json({ ok: true, message: `Banned ${target.name}` });
});

function groupView(group, username) {
  const members = Array.isArray(group.members) ? group.members : [];
  const creator = group.creator || group.owner || 'Unknown';
  return {
    id: group.id,
    name: group.name,
    description: group.description || '',
    icon: group.icon || '',
    creator,
    created: group.created,
    members: members.length,
    joined: members.includes(username),
    isCreator: creator === username,
  };
}

app.get('/api/groups', auth, async (req, res) => {
  const { data: groups, error } = await supabase.from('groups').select('*').order('created', { ascending: false }).limit(100);
  if (error) return res.status(500).json({ error: error.message });
  res.json((groups || []).map(group => groupView(group, req.user.name)));
});

app.post('/api/groups', auth, async (req, res) => {
  const name = filter(req.body?.name || '').trim().slice(0, 40);
  const description = filter(req.body?.description || '').trim().slice(0, 240);
  if (name.length < 3) return res.status(400).json({ error: 'Group name must be at least 3 characters' });
  const { data: existing } = await supabase.from('groups').select('id').ilike('name', name).maybeSingle();
  if (existing) return res.status(400).json({ error: 'That group name is already taken' });
  const icon = String(req.body?.icon || '').slice(0, 4);
  const group = { id: `group_${crypto.randomUUID()}`, name, description, icon, creator: req.user.name, members: [req.user.name], created: Date.now() };
  const { data, error } = await supabase.from('groups').insert(group).select().single();
  if (error) return res.status(500).json({ error: error.message });
  res.json(groupView(data, req.user.name));
});

app.post('/api/groups/:id/:action(join|leave)', auth, async (req, res) => {
  const { data: group, error: findError } = await supabase.from('groups').select('*').eq('id', req.params.id).single();
  if (findError || !group) return res.status(404).json({ error: 'Group not found' });
  const members = Array.isArray(group.members) ? group.members : [];
  let updatedMembers;
  if (req.params.action === 'join') {
    if (members.includes(req.user.name)) return res.json(groupView(group, req.user.name));
    if (members.length >= 100) return res.status(400).json({ error: 'This group is full' });
    updatedMembers = [...members, req.user.name];
  } else {
    if ((group.creator || group.owner) === req.user.name) return res.status(400).json({ error: 'The creator cannot leave their own group' });
    updatedMembers = members.filter(name => name !== req.user.name);
  }
  const { data, error } = await supabase.from('groups').update({ members: updatedMembers }).eq('id', group.id).select().single();
  if (error) return res.status(500).json({ error: error.message });
  res.json(groupView(data, req.user.name));
});

// Delete group (owner or admin only)
app.delete('/api/groups/:id', auth, async (req, res) => {
  const { data: group, error: findError } = await supabase.from('groups').select('*').eq('id', req.params.id).single();
  if (findError || !group) return res.status(404).json({ error: 'Group not found' });
  const creator = group.creator || group.owner;
  if (creator !== req.user.name && !req.user.admin) return res.status(403).json({ error: 'Only the group owner can delete it' });
  const { error } = await supabase.from('groups').delete().eq('id', group.id);
  if (error) return res.status(500).json({ error: error.message });
  res.json({ ok: true, message: 'Group deleted' });
});

// Kick member (owner only)
app.post('/api/groups/:id/kick', auth, async (req, res) => {
  const { data: group, error: findError } = await supabase.from('groups').select('*').eq('id', req.params.id).single();
  if (findError || !group) return res.status(404).json({ error: 'Group not found' });
  const creator = group.creator || group.owner;
  if (creator !== req.user.name && !req.user.admin) return res.status(403).json({ error: 'Only the group owner can kick members' });
  const target = key(String(req.body?.name || ''));
  if (!target) return res.status(400).json({ error: 'Member name required' });
  if (target === key(creator)) return res.status(400).json({ error: 'Cannot kick the owner' });
  const members = (Array.isArray(group.members) ? group.members : []).filter(m => key(m) !== target);
  const { error } = await supabase.from('groups').update({ members }).eq('id', group.id).select().single();
  if (error) return res.status(500).json({ error: error.message });
  res.json({ ok: true, message: 'Member kicked' });
});

// Get group details with member list
app.get('/api/groups/:id', auth, async (req, res) => {
  const { data: group, error } = await supabase.from('groups').select('*').eq('id', req.params.id).single();
  if (error || !group) return res.status(404).json({ error: 'Group not found' });
  const members = Array.isArray(group.members) ? group.members : [];
  const gameIds = Array.isArray(group.games) ? group.games : [];
  let games = [];
  if (gameIds.length) {
    const { data: gameRows } = await supabase.from('games').select('id, name, creator, visits').in('id', gameIds);
    games = (gameRows || []).map(g => ({ id: g.id, name: g.name, creator: g.creator, visits: g.visits || 0 }));
  }
  const announcements = (Array.isArray(group.announcements) ? group.announcements : []).slice(0, 50);
  res.json({ ...groupView(group, req.user.name), memberList: members, icon: group.icon || '', games, announcements });
});

// Add game to group (owner only)
app.post('/api/groups/:id/games', auth, async (req, res) => {
  const { data: group, error: findError } = await supabase.from('groups').select('*').eq('id', req.params.id).single();
  if (findError || !group) return res.status(404).json({ error: 'Group not found' });
  const creator = group.creator || group.owner;
  if (creator !== req.user.name && !req.user.admin) return res.status(403).json({ error: 'Only the group owner can add games' });
  const gameId = String(req.body?.gameId || '').trim();
  if (!gameId) return res.status(400).json({ error: 'Game ID required' });
  // Verify game exists and user owns it (or is admin)
  const { data: game } = await supabase.from('games').select('id, creator').eq('id', gameId).single();
  if (!game) return res.status(404).json({ error: 'Game not found' });
  if (game.creator !== req.user.name && !req.user.admin) return res.status(403).json({ error: 'You can only add your own games' });
  const games = Array.isArray(group.games) ? group.games : [];
  if (games.includes(gameId)) return res.status(400).json({ error: 'Game already in group' });
  if (games.length >= 20) return res.status(400).json({ error: 'Group already has 20 games' });
  const { error } = await supabase.from('groups').update({ games: [...games, gameId] }).eq('id', group.id);
  if (error) return res.status(500).json({ error: error.message });
  res.json({ ok: true });
});

// Remove game from group (owner only)
app.delete('/api/groups/:id/games/:gameId', auth, async (req, res) => {
  const { data: group, error: findError } = await supabase.from('groups').select('*').eq('id', req.params.id).single();
  if (findError || !group) return res.status(404).json({ error: 'Group not found' });
  const creator = group.creator || group.owner;
  if (creator !== req.user.name && !req.user.admin) return res.status(403).json({ error: 'Only the group owner can remove games' });
  const games = (Array.isArray(group.games) ? group.games : []).filter(g => g !== req.params.gameId);
  const { error } = await supabase.from('groups').update({ games }).eq('id', group.id);
  if (error) return res.status(500).json({ error: error.message });
  res.json({ ok: true });
});

// Post announcement (owner only)
app.post('/api/groups/:id/announcements', auth, async (req, res) => {
  const { data: group, error: findError } = await supabase.from('groups').select('*').eq('id', req.params.id).single();
  if (findError || !group) return res.status(404).json({ error: 'Group not found' });
  const creator = group.creator || group.owner;
  if (creator !== req.user.name && !req.user.admin) return res.status(403).json({ error: 'Only the group owner can post announcements' });
  const title = filter(String(req.body?.title || '')).trim().slice(0, 80);
  const content = filter(String(req.body?.content || '')).trim().slice(0, 1000);
  if (!title || !content) return res.status(400).json({ error: 'Title and content required' });
  const announcements = Array.isArray(group.announcements) ? group.announcements : [];
  if (announcements.length >= 50) return res.status(400).json({ error: 'Too many announcements, delete some first' });
  const ann = { id: 'a' + Date.now().toString(36), title, content, author: req.user.name, created: Date.now() };
  const { error } = await supabase.from('groups').update({ announcements: [ann, ...announcements] }).eq('id', group.id);
  if (error) return res.status(500).json({ error: error.message });
  res.json({ ok: true, announcement: ann });
});

// Delete announcement (owner only)
app.delete('/api/groups/:id/announcements/:annId', auth, async (req, res) => {
  const { data: group, error: findError } = await supabase.from('groups').select('*').eq('id', req.params.id).single();
  if (findError || !group) return res.status(404).json({ error: 'Group not found' });
  const creator = group.creator || group.owner;
  if (creator !== req.user.name && !req.user.admin) return res.status(403).json({ error: 'Only the group owner can delete announcements' });
  const announcements = (Array.isArray(group.announcements) ? group.announcements : []).filter(a => a.id !== req.params.annId);
  const { error } = await supabase.from('groups').update({ announcements }).eq('id', group.id);
  if (error) return res.status(500).json({ error: error.message });
  res.json({ ok: true });
});

// Update group (owner: icon, description)
app.put('/api/groups/:id', auth, async (req, res) => {
  const { data: group, error: findError } = await supabase.from('groups').select('*').eq('id', req.params.id).single();
  if (findError || !group) return res.status(404).json({ error: 'Group not found' });
  const creator = group.creator || group.owner;
  if (creator !== req.user.name && !req.user.admin) return res.status(403).json({ error: 'Only the group owner can edit it' });
  const updates = {};
  if (req.body?.description !== undefined) updates.description = filter(String(req.body.description)).trim().slice(0, 240);
  if (req.body?.icon !== undefined) updates.icon = String(req.body.icon).slice(0, 4);
  if (!Object.keys(updates).length) return res.status(400).json({ error: 'Nothing to update' });
  const { data, error } = await supabase.from('groups').update(updates).eq('id', group.id).select().single();
  if (error) return res.status(500).json({ error: error.message });
  res.json(groupView(data, req.user.name));
});

app.get('/api/friends', auth, async (req, res) => {
  const { data: friends } = await supabase.from('users').select('*').in('name', req.user.friends || []);
  const { data: requests } = await supabase.from('users').select('*').in('name', req.user.requests || []);
  const reqNotes = {};
  for (const r of (requests || [])) { const n = socialOf(r).reqNotes?.[req.user.name]; if (n) reqNotes[r.name] = n; }
  res.json({
    friends: await Promise.all((friends || []).map(publicUser)),
    requests: await Promise.all((requests || []).map(publicUser)),
    reqNotes,
  });
});

app.post('/api/friends/:name', auth, async (req, res) => {
  const { data: other, error: oErr } = await supabase.from('users').select('*').eq('name', key(req.params.name)).single();
  const me = req.user, mk = key(me.name);
  if (oErr || !other || other.name === me.name) return res.status(400).json({ error: 'Invalid user' });
  if (isGuest(other)) return res.status(403).json({ error: 'Guest players can\'t be added as friends' });
  const ok = other.name;
  if ((me.friends || []).includes(ok)) return res.json({ status: 'friends' });
  if ((me.requests || []).includes(ok)) {
    const updatedMe = { friends: [...(me.friends || []), ok], requests: (me.requests || []).filter(x => x !== ok) };
    await supabase.from('users').update(updatedMe).eq('name', me.name);
    await supabase.from('users').update({ friends: [...(other.friends || []), mk] }).eq('name', ok);
    notify(ok, 'friend', `${me.name} accepted your friend request`, '#/friends');
    return res.json({ status: 'friends' });
  }
  const updatedOther = { requests: [...(other.requests || []), mk] };
  await supabase.from('users').update(updatedOther).eq('name', ok);
  const note = filter(String(req.body?.note || '')).slice(0, 120);
  if (note) { const soc = socialOf(me); await saveSocial(me.name, { reqNotes: { ...soc.reqNotes, [ok]: note } }); }
  notify(ok, 'friend', `${me.name} sent you a friend request`, '#/friends');
  res.json({ status: 'requested' });
});

app.delete('/api/friends/:name', auth, async (req, res) => {
  const { data: other, error: oErr } = await supabase.from('users').select('*').eq('name', key(req.params.name)).single();
  if (oErr || !other) return res.status(404).json({ error: 'User not found' });
  const ok = other.name, mk = req.user.name;
  const updatedMe = { friends: (req.user.friends || []).filter(x => x !== ok), requests: (req.user.requests || []).filter(x => x !== ok) };
  await supabase.from('users').update(updatedMe).eq('name', req.user.name);
  await supabase.from('users').update({ friends: (other.friends || []).filter(x => x !== mk) }).eq('name', ok);
  res.json({ ok: true });
});

// u174: owner backup — one JSON file with every table (sessions skipped:
// they're just sign-in tokens). Top owner @fun only, because it includes
// every player's password hash + salt.
const BACKUP_TABLES = ['users', 'games', 'groups', 'notifications', 'dms', 'badges', 'ugc_items', 'families', 'family_messages'];
app.get('/api/owner/backup', auth, async (req, res) => {
  if (String(req.user.name).toLowerCase() !== 'fun') return res.status(403).json({ error: 'Only @fun can download a backup' });
  const db = (typeof supabaseAdmin !== 'undefined' && supabaseAdmin) || supabase;
  const out = { app: 'FunTopia', made: new Date().toISOString(), tables: {}, counts: {}, errors: {} };
  for (const t of BACKUP_TABLES) {
    const rows = [];
    for (let from = 0; from < 200000; from += 1000) {
      const { data, error } = await db.from(t).select('*').range(from, from + 999);
      if (error) { out.errors[t] = error.message; break; }
      rows.push(...(data || []));
      if (!data || data.length < 1000) break;
    }
    out.tables[t] = rows; out.counts[t] = rows.length;
  }
  const day = new Date().toISOString().slice(0, 10);
  res.set('Content-Disposition', `attachment; filename="funtopia-backup-${day}.json"`);
  res.set('Cache-Control', 'no-store');
  res.type('application/json').send(JSON.stringify(out));
});

app.get('/api/games', auth, async (req, res) => {
  const q = key(String(req.query.q || ''));
  const list = await discoverGames(q, req.get('host'));
  list.sort((a, b) => ((b.featured ? 1 : 0) - (a.featured ? 1 : 0)) || (b.playing - a.playing) || (b.visits - a.visits));
  res.json(list);
});

app.get('/api/mygames', auth, async (req, res) => {
  const { data: games } = await supabase.from('games').select('*').ilike('creator', key(req.user.name));
  res.json((games || []).map(g => ({ ...gameSummary(g), unpublished: !!g.unpublished, status: g.status || 'pending' })));
});

app.get('/api/games/:id', auth, async (req, res, next) => {
  if (req.params.id === 'pending') return next(); // let /api/games/pending (gameverify.js) handle it
  const { data: g, error: gErr } = await supabase.from('games').select('*').eq('id', req.params.id).single();
  if (gErr || !g) return res.status(404).json({ error: 'Game not found' });
  // Phase 2: a pending/rejected game is visible only to its creator and to moderators.
  if ((g.status === 'pending' || g.status === 'rejected') && key(g.creator) !== key(req.user.name) && !isMod(req.user)) return res.status(404).json({ error: 'Game not found' });
  const vote = g.votes?.[key(req.user.name)] || 0;
  res.json({ ...gameSummary(g), description: g.description, max_players: g.max_players || 30, created: g.created, world: g.world, event: g.event || null, unpublished: !!g.unpublished, vote, favorited: (req.user.favorites || []).includes(g.id), favorites: g.favorite_count || 0 });
});

app.post('/api/games', auth, async (req, res) => {
  const { name, description, world, thumbnail, publish, icon } = req.body || {};
  const id = `g_${crypto.randomUUID()}`;
  const game = {
    id, name: filter(name || 'Untitled Game').slice(0, 50), creator: req.user.name, description: filter(description || '').slice(0, 1000), world: sanitizeWorld(world), visits: 0, likes: 0, dislikes: 0, max_players: 30, created: Date.now(), updated: Date.now(), thumbnail: validThumb(thumbnail), unpublished: !publish, status: 'pending'
  };
  const ic = validIcon(icon);
  if (ic === null) return res.status(400).json({ error: 'Icon must be a single emoji' });
  if (ic) game.icon = ic;
  let { data, error } = await supabase.from('games').insert(game).select().single();
  if (error && game.icon && /icon/i.test(error.message)) { delete game.icon; ({ data, error } = await supabase.from('games').insert(game).select().single()); }
  if (error && game.status && /status/i.test(error.message)) { delete game.status; ({ data, error } = await supabase.from('games').insert(game).select().single()); }
  if (error) return res.status(500).json({ error: error.message });
  res.json({ id: data.id, status: data.status || 'pending', ...(game.icon ? {} : { iconIgnored: !!ic }) });
});

app.put('/api/games/:id', auth, async (req, res) => {
  const { data: g, error: gErr } = await supabase.from('games').select('*').eq('id', req.params.id).single();
  if (gErr || !g) return res.status(404).json({ error: 'Game not found' });
  if (key(g.creator) !== key(req.user.name)) return res.status(403).json({ error: 'Not your game' });
  const { name, description, world, thumbnail, publish, icon } = req.body || {};
  const updates = {};
  if (name !== undefined) updates.name = filter(name).slice(0, 50) || 'Untitled Game';
  if (description !== undefined) updates.description = filter(description).slice(0, 1000);
  if (world) updates.world = sanitizeWorld(world);
  if (thumbnail) updates.thumbnail = validThumb(thumbnail);
  if (publish !== undefined) updates.unpublished = !publish;
  if (icon !== undefined) { const v = validIcon(icon); if (v === null) return res.status(400).json({ error: 'Icon must be a single emoji' }); updates.icon = v; }
  updates.updated = Date.now();
  let { error } = await supabase.from('games').update(updates).eq('id', req.params.id);
  if (error && updates.icon !== undefined && /icon/i.test(error.message)) {
    delete updates.icon;
    ({ error } = await supabase.from('games').update(updates).eq('id', req.params.id));
    if (error) return res.status(500).json({ error: error.message });
    return res.json({ ok: true, iconIgnored: true });
  }
  if (error) return res.status(500).json({ error: error.message });
  res.json({ ok: true });
});

app.delete('/api/games/:id', auth, async (req, res) => {
  const { data: g, error: gErr } = await supabase.from('games').select('*').eq('id', req.params.id).single();
  if (gErr || !g || key(g.creator) !== key(req.user.name)) return res.status(403).json({ error: 'Not your game' });
  await supabase.from('games').delete().eq('id', g.id);
  res.json({ ok: true });
});

app.post('/api/games/:id/vote', auth, async (req, res) => {
  const { data: g, error: gErr } = await supabase.from('games').select('*').eq('id', req.params.id).single();
  if (gErr || !g) return res.status(404).json({ error: 'Game not found' });
  const k = key(req.user.name), old = g.votes?.[k] || 0, v = Math.sign(Number(req.body?.vote) || 0);
  const nv = old === v ? 0 : v;
  let likes = g.likes || 0, dislikes = g.dislikes || 0;
  if (old === 1) likes--; if (old === -1) dislikes--;
  if (nv === 1) likes++; if (nv === -1) dislikes++;
  const newVotes = { ...g.votes, [k]: nv };
  await supabase.from('games').update({ likes, dislikes, votes: newVotes }).eq('id', g.id);
  res.json({ likes, dislikes, vote: nv });
});

app.post('/api/games/:id/favorite', auth, async (req, res) => {
  const { data: g, error: gErr } = await supabase.from('games').select('*').eq('id', req.params.id).single();
  if (gErr || !g) return res.status(404).json({ error: 'Game not found' });
  const f = req.user.favorites || [];
  let favoriteCount = g.favorite_count || 0;
  if (f.includes(g.id)) {
    const updatedF = f.filter(x => x !== g.id);
    await supabase.from('users').update({ favorites: updatedF }).eq('name', req.user.name);
    favoriteCount--;
  } else {
    const updatedF = [...f, g.id];
    await supabase.from('users').update({ favorites: updatedF }).eq('name', req.user.name);
    favoriteCount++;
  }
  await supabase.from('games').update({ favorite_count: favoriteCount }).eq('id', g.id);
  res.json({ favorited: !f.includes(g.id), favorites: favoriteCount });
});

app.post('/api/games/:id/thumbnail', auth, async (req, res) => {
  const { data: g, error: gErr } = await supabase.from('games').select('*').eq('id', req.params.id).single();
  if (gErr || !g) return res.status(404).json({ error: 'Game not found' });
  if (!g.thumbnail || key(g.creator) === key(req.user.name)) {
    const thumb = validThumb(req.body?.thumbnail);
    await supabase.from('games').update({ thumbnail: thumb }).eq('id', g.id);
    setThumb(g.id, thumb || null);
  }
  res.json({ ok: true });
});

app.post('/api/games/:id/visit', auth, async (req, res) => {
  const { data: g, error: gErr } = await supabase.from('games').select('id, visits').eq('id', req.params.id).single();
  if (gErr || !g) return res.status(404).json({ error: 'Game not found' });
  await supabase.from('games').update({ visits: (g.visits || 0) + 1 }).eq('id', g.id);
  const updatedRecent = [g.id, ...(req.user.recent || []).filter(x => x !== g.id)].slice(0, 12);
  await supabase.from('users').update({ recent: updatedRecent }).eq('name', req.user.name);
  res.json({ ok: true });
});

function validIcon(s) {
  const v = String(s || '').trim();
  if (!v) return '';
  const pts = Array.from(v);
  if (pts.length === 0 || pts.length > 4) return null;
  if (/[a-zA-Z0-9]/.test(v)) return null;
  if (!/\p{Extended_Pictographic}/u.test(v)) return null;
  return v;
}
function validThumb(t) { return typeof t === 'string' && t.startsWith('data:image/') && t.length < 600000 ? t : null; }
function sanitizeScript(s) {
  if (!s || typeof s !== 'object') return undefined;
  const onTouch = s.onTouch;
  if (!onTouch || typeof onTouch !== 'object') return undefined;
  const action = String(onTouch.action || 'none');
  if (!['message', 'tix', 'teleport', 'kill'].includes(action)) return undefined;
  const out = { onTouch: { action } };
  if (action === 'message') out.onTouch.text = String(onTouch.text || '').slice(0, 120);
  if (action === 'tix') out.onTouch.amount = Math.max(1, Math.min(100, Math.floor(Number(onTouch.amount) || 5)));
  if (action === 'teleport') {
    const num = v => (Number.isFinite(+v) ? +v : 0);
    out.onTouch.x = Math.max(-2000, Math.min(2000, num(onTouch.x)));
    out.onTouch.y = Math.max(-2000, Math.min(2000, num(onTouch.y)));
    out.onTouch.z = Math.max(-2000, Math.min(2000, num(onTouch.z)));
  }
  return out;
}
function sanitizeTwoUi(t) {
  if (!t || typeof t !== 'object') return null;
  const num = v => (Number.isFinite(+v) ? +v : 0);
  const hex = v => (/^#[0-9a-fA-F]{6}$/.test(v) ? v : null);
  const els = (Array.isArray(t.elements) ? t.elements : []).slice(0, 100).map((e, i) => {
    const kind = ['button', 'label', 'coin', 'panel', 'mover', 'hazard'].includes(e.kind) ? e.kind : 'button';
    const isClick = ['button', 'coin', 'mover'].includes(kind);
    return {
      id: String(e.id || 'e' + i).slice(0, 20),
      kind,
      x: Math.max(0, Math.min(92, num(e.x))),
      y: Math.max(0, Math.min(92, num(e.y))),
      w: Math.max(2, Math.min(100, num(e.w) || 20)),
      h: Math.max(2, Math.min(100, num(e.h) || 10)),
      text: filter(String(e.text || '')).slice(0, 60),
      color: hex(e.color) || '#ffffff',
      bg: hex(e.bg) || (kind === 'button' ? '#7c3aed' : kind === 'coin' ? '#f5cd30' : kind === 'hazard' ? '#dc2626' : kind === 'mover' ? '#ec4899' : '#2a2a40'),
      points: isClick ? Math.max(0, Math.min(1000, Math.round(num(e.points) || 0))) : 0,
      cooldown: isClick ? Math.max(0, Math.min(60, num(e.cooldown) || 0)) : 0,
      moveEvery: kind === 'mover' ? Math.max(0, Math.min(30, num(e.moveEvery) || 0)) : 0,
      damage: kind === 'hazard' ? Math.max(1, Math.min(5, Math.round(num(e.damage) || 1))) : 0,
    };
  });
  return {
    goal: Math.max(10, Math.min(10000, Math.round(num(t.goal) || 100))),
    bg: hex(t.bg) || '#17172a',
    timeLimit: Math.max(0, Math.min(600, Math.round(num(t.timeLimit) || 0))),
    lives: Math.max(0, Math.min(10, Math.round(num(t.lives) || 0))),
    elements: els,
  };
}
function sanitizeWorld(w) {
  const num = v => (Number.isFinite(+v) ? +v : 0);
  const parts = (Array.isArray(w?.parts) ? w.parts : []).slice(0, 5000).map((p, i) => ({
    id: String(p.id || 'p' + i).slice(0, 20), name: String(p.name || 'Part').slice(0, 40),
    p: [0, 1, 2].map(j => num(p.p?.[j])), s: [0, 1, 2].map(j => Math.max(0.05, Math.min(2048, num(p.s?.[j]) || 1))),
    c: /^(#[0-9a-fA-F]{6}|hsl\(\d+,\d+%\,\d+%\))$/.test(p.c) ? p.c : '#a3a2a5',
    k: ['part', 'spawn', 'kill', 'checkpoint', 'win', 'bounce', 'coin', 'speed', 'npc', 'jump', 'heal', 'tp', 'conv', 'lowg', 'ice', 'water', 'magnet', 'shield', 'safe'].includes(p.k) ? p.k : 'part',
    m: ['plastic', 'neon', 'grass', 'wood', 'brick', 'glass', 'concrete', 'sand', 'baseplate', 'spawn', 'metal'].includes(p.m) ? p.m : 'plastic',
    ...(p.sh && ['cyl', 'sph', 'cone', 'ramp'].includes(p.sh) ? { sh: p.sh } : {}),
    ...(p.k === 'npc' ? { dialog: String(p.dialog || '').slice(0, 200), wander: p.wander !== false, enemy: p.enemy === true } : {}),
    ...(p.cc === false ? { cc: false } : {}), ...(p.tr ? { tr: Math.max(0, Math.min(1, num(p.tr))) } : {}),
    ...(sanitizeScript(p.script) ? { script: sanitizeScript(p.script) } : {}),
    ...(p.folder ? { folder: String(p.folder).slice(0, 20) } : {}),
    ...(p.conv ? { conv: [Math.max(-30, Math.min(30, num(p.conv[0]))), Math.max(-30, Math.min(30, num(p.conv[1])))] } : {}),
    ...(p.power ? { power: Math.max(40, Math.min(300, num(p.power))) } : {}),
    ...(p.mv && ['x', 'y', 'z'].includes(p.mv.a) && Math.abs(num(p.mv.d)) >= 1 ? { mv: { a: p.mv.a, d: Math.max(-120, Math.min(120, num(p.mv.d))), s: Math.max(0.2, Math.min(4, num(p.mv.s) || 1)), ...(num(p.mv.ph) ? { ph: num(p.mv.ph) } : {}) } } : {}),
    ...(p.blink ? { blink: { on: Math.max(0.3, Math.min(30, num(p.blink.on) || 2)), off: Math.max(0.3, Math.min(30, num(p.blink.off) || 1.5)), ...(num(p.blink.ph) ? { ph: num(p.blink.ph) } : {}) } } : {}),
  }));
  const htmlScripts = Array.isArray(w?.htmlScripts) ? w.htmlScripts.slice(0, 20).map((s, i) => ({
    id: String(s.id || 'hs' + i).slice(0, 20),
    name: String(s.name || 'Script').slice(0, 40),
    code: String(s.code || '').slice(0, 20000),
  })) : [];
  const folders = Array.isArray(w?.folders) ? w.folders.slice(0, 100).map((f, i) => ({
    id: String(f.id || 'f' + i).slice(0, 20),
    name: String(f.name || 'Folder').slice(0, 40),
    parent: String(f.parent || '').slice(0, 20),
  })) : [];
  const scripts = Array.isArray(w?.scripts) ? w.scripts.slice(0, 50).map((s, i) => ({
    id: String(s.id || 's' + i).slice(0, 20),
    name: String(s.name || 'script.js').slice(0, 40),
    folder: String(s.folder || '').slice(0, 20),
    code: String(s.code || '').slice(0, 20000),
  })) : [];
  const gears = Array.isArray(w?.gears) ? [...new Set(w.gears.filter(id => typeof id === 'string' && /^gear_[a-z0-9_]+$/.test(id)))].slice(0, 10) : [];
  const lw = w?.light || {};
  const light = { tod: Math.max(0, Math.min(24, +lw.tod || 0)), ambient: Math.max(0, Math.min(2, lw.ambient ?? 1)), fog: Math.max(0, Math.min(1, lw.fog ?? 0.35)) };
  const twoUi = sanitizeTwoUi(w?.twoUi);
  return { sky: /^#[0-9a-fA-F]{6}$/.test(w?.sky) ? w.sky : '#8fc8ff', parts,
    ...(w?.shooter === true ? { shooter: true } : {}),
    ...(gears.length ? { gears } : {}),
    ...(((light.tod !== 12 || light.ambient !== 1 || light.fog !== 0.35)) ? { light } : {}),
    ...(htmlScripts.length ? { htmlScripts } : {}),
    ...(folders.length ? { folders } : {}),
    ...(scripts.length ? { scripts } : {}),
    ...(twoUi ? { twoUi } : {}) };
}

function winBadges(game) {
  const kinds = new Set((game?.world?.parts || []).map(part => part.k));
  return [
    'game_first_win',
    ...(kinds.has('coin') ? ['game_coin_hunter'] : []),
    ...(kinds.has('speed') ? ['game_speedster'] : []),
    ...(kinds.has('bounce') ? ['game_bouncer'] : []),
    ...(kinds.has('checkpoint') ? ['game_checkpoint'] : []),
    ...(kinds.has('kill') ? ['game_survivor'] : []),
    ...((game?.world?.parts || []).length >= 50 ? ['game_explorer'] : []),
  ];
}

app.get('/api/catalog', (req, res) => res.json(CATALOG));

// direct messages & notifications
async function notify(username, type, text, link = '') {
  try { await supabase.from('notifications').insert({ username, type, text, link, created: Date.now() }); }
  catch (e) { console.warn('notify failed:', e.message); }
}

app.get('/api/dms', auth, async (req, res) => {
  const me = req.user.name;
  const { data } = await supabase.from('dms').select('*').or(`sender.eq.${me},recipient.eq.${me}`).order('created', { ascending: false }).limit(500);
  const convos = new Map();
  for (const m of (data || [])) {
    const other = m.sender === me ? m.recipient : m.sender;
    if (!convos.has(other)) convos.set(other, { name: other, lastText: m.text, lastCreated: m.created, unread: 0 });
    if (m.recipient === me && !m.read) convos.get(other).unread++;
  }
  res.json([...convos.values()].map(c => ({ ...c, lastText: chatFilter(c.lastText, req.user) })));
});

app.get('/api/dm/:name', auth, async (req, res) => {
  const me = req.user.name;
  const { data: u } = await supabase.from('users').select('name').eq('name', key(req.params.name)).maybeSingle();
  if (!u) return res.status(404).json({ error: 'User not found' });
  const other = u.name;
  const { data } = await supabase.from('dms').select('*')
    .or(`and(sender.eq.${me},recipient.eq.${other}),and(sender.eq.${other},recipient.eq.${me})`)
    .order('created', { ascending: true }).limit(200);
  await supabase.from('dms').update({ read: true }).eq('recipient', me).eq('sender', other).eq('read', false);
  // Safety (Phase 1): each reader sees swearing filtered for THEM.
  res.json((data || []).map(m => ({ ...m, text: chatFilter(m.text, req.user) })));
});

app.post('/api/dm/:name', auth, async (req, res) => {
  const me = req.user.name;
  if (muteState(req.user)) return res.status(403).json({ error: 'You are muted and cannot send messages right now.' });
  // Safety (Phase 1): links + addresses are stripped before the message is
  // stored; swearing is filtered per reader when the message is read.
  const text = safetyFilter(String(req.body?.text || '').trim().slice(0, 500));
  if (!text) return res.status(400).json({ error: 'Empty message' });
  const { data: u } = await supabase.from('users').select('name,birthday,face_age_group,salt').eq('name', key(req.params.name)).maybeSingle();
  if (!u || u.name === me) return res.status(400).json({ error: 'Invalid user' });
  if (isGuest(u)) return res.status(403).json({ error: 'Guest players can\'t get messages' });
  // Safety (Phase 1): adults cannot message children unless they are in the
  // same family (trusted friend). Unknown birthday = treated as a child.
  if (adultChildBlocked(req.user, u, await sameFamily(me, u.name))) return res.status(403).json({ error: 'Adults cannot message children unless you are in the same family' });
  // Parent acting as their child: tag the message so moderation/audit can
  // tell it apart from the child's own (when the dms column exists).
  const dmRow = { sender: me, recipient: u.name, text, created: Date.now() };
  if (req.actingParent && (await dmsActingCol())) dmRow.acting_parent = req.actingParent;
  const { data, error } = await supabase.from('dms').insert(dmRow).select().single();
  if (error) return res.status(500).json({ error: 'Could not send' });
  notify(u.name, 'dm', `${me} sent you a message`, `#/messages/${encodeURIComponent(me)}`);
  // The sender sees their own message back filtered for them too — the
  // client renders this response straight into the thread, so returning
  // the raw row would show the sender their own swearing unmasked.
  res.json({ ...data, text: chatFilter(data.text, req.user) });
});

app.delete('/api/dm/:id', auth, async (req, res) => {
  const me = req.user.name;
  const { data: m } = await supabase.from('dms').select('*').eq('id', req.params.id).maybeSingle();
  if (!m) return res.status(404).json({ error: 'Message not found' });
  if (m.sender !== me && !req.user.admin) return res.status(403).json({ error: 'Not your message' });
  const { error } = await supabase.from('dms').delete().eq('id', req.params.id);
  if (error) return res.status(500).json({ error: 'Could not delete' });
  res.json({ ok: true });
});

app.post('/api/games/:id/private', auth, async (req, res) => {
  const { data: g } = await supabase.from('games').select('id').eq('id', req.params.id).maybeSingle();
  if (!g) return res.status(404).json({ error: 'Game not found' });
  const ABC = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  let code; do { code = Array.from({ length: 6 }, () => ABC[Math.floor(Math.random() * ABC.length)]).join(''); } while (privateServers.has(code));
  privateServers.set(code, { gameId: g.id, owner: req.user.name, created: Date.now() });
  res.json({ code });
});

function getPartyOf(name) { const id = userParty.get(name); return id ? parties.get(id) : null; }
function leaveParty(name) {
  const pid = userParty.get(name); if (!pid) return;
  const p = parties.get(pid); userParty.delete(name);
  if (!p) return;
  p.members = p.members.filter(m => m !== name);
  if (!p.members.length) { parties.delete(pid); return; }
  if (p.leader === name) p.leader = p.members[0];
}
app.get('/api/party', auth, (req, res) => {
  const p = getPartyOf(req.user.name);
  res.json(p ? { id: [...parties.entries()].find(([, v]) => v === p)[0], leader: p.leader, members: p.members } : null);
});
app.post('/api/party', auth, (req, res) => {
  leaveParty(req.user.name);
  const id = crypto.randomUUID().slice(0, 8);
  parties.set(id, { leader: req.user.name, members: [req.user.name] });
  userParty.set(req.user.name, id);
  res.json({ id });
});
app.post('/api/party/:id/invite', auth, async (req, res) => {
  const p = parties.get(req.params.id);
  if (!p || p.leader !== req.user.name) return res.status(403).json({ error: 'Not your party' });
  const target = String(req.body?.user || '').trim();
  const { data: u } = await supabase.from('users').select('name').eq('name', key(target)).maybeSingle();
  if (!u) return res.status(404).json({ error: 'User not found' });
  if (p.members.includes(u.name)) return res.status(400).json({ error: 'Already in party' });
  notify(u.name, 'party', `${req.user.name} invited you to their party!`, `#/party/join/${req.params.id}`);
  res.json({ ok: true });
});
app.post('/api/party/join/:id', auth, (req, res) => {
  const p = parties.get(req.params.id);
  if (!p) return res.status(404).json({ error: 'Party not found' });
  if (p.members.length >= 10) return res.status(400).json({ error: 'Party is full' });
  leaveParty(req.user.name);
  p.members.push(req.user.name); userParty.set(req.user.name, req.params.id);
  res.json({ ok: true });
});
app.post('/api/party/leave', auth, (req, res) => { leaveParty(req.user.name); res.json({ ok: true }); });
app.post('/api/party/play', auth, async (req, res) => {
  const p = getPartyOf(req.user.name);
  if (!p || p.leader !== req.user.name) return res.status(403).json({ error: 'Only the party leader can start a game' });
  const { data: g } = await supabase.from('games').select('id').eq('id', req.body?.gameId).maybeSingle();
  if (!g) return res.status(404).json({ error: 'Game not found' });
  const ABC = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  let code; do { code = Array.from({ length: 6 }, () => ABC[Math.floor(Math.random() * ABC.length)]).join(''); } while (privateServers.has(code));
  privateServers.set(code, { gameId: g.id, owner: req.user.name, created: Date.now() });
  const link = `#/play/${g.id}?server=${code}`;
  for (const m of p.members) if (m !== req.user.name) notify(m, 'party', `${req.user.name} started a party game — join now!`, link);
  res.json({ code });
});

app.get('/api/notifications', auth, async (req, res) => {
  const me = req.user.name;
  const { data } = await supabase.from('notifications').select('*').eq('username', me).order('created', { ascending: false }).limit(30);
  const list = data || [];
  res.json({ list, unread: list.filter(n => !n.read).length });
});

app.post('/api/notifications/read', auth, async (req, res) => {
  const me = req.user.name;
  const ids = Array.isArray(req.body?.ids) ? req.body.ids.map(Number).filter(Number.isFinite) : null;
  let q = supabase.from('notifications').update({ read: true }).eq('username', me).eq('read', false);
  if (ids && ids.length) q = q.in('id', ids);
  await q;
  res.json({ ok: true });
});


// realtime
const rooms = new Map();
const TAG_ROUND_MS = 90 * 1000; // a Tag round lasts 90 seconds
function tagStartRound(room) {
  const ids = [...room.players.keys()];
  if (!ids.length) { room.tag.it = null; room.tag.roundEnd = 0; room.tag.counts = {}; return; }
  room.tag.it = ids[Math.floor(Math.random() * ids.length)];
  room.tag.roundEnd = Date.now() + TAG_ROUND_MS;
  room.tag.counts = {};
  const it = room.players.get(room.tag.it);
  broadcast(room, { t: 'tagStart', it: it?.name || '?', itId: room.tag.it, roundEnd: room.tag.roundEnd, counts: room.tag.counts });
}
const privateServers = new Map(); // CODE -> { gameId, owner, created }
const parties = new Map(); // id -> { leader, members: [] }
const userParty = new Map(); // username -> partyId
let nextPid = 1;
const server = http.createServer(app);
const wss = new WebSocketServer({ server, path: '/ws' });

function send(ws, msg) { if (ws.readyState === 1) ws.send(JSON.stringify(msg)); }
function broadcast(room, msg, except) { const s = JSON.stringify(msg); for (const p of room.players.values()) if (p.ws !== except && p.ws.readyState === 1) p.ws.send(s); }
createNews({ app, auth, rooms, broadcast, isOwner });
createUgc({ app, auth, modOnly, supabase, supabaseAdmin, SUPABASE_URL, ITEM, UGC_TEMPLATES, UGC_MAX_PRICE, UGC_CREATOR_CUT, UGC_BUCKET, UGC_GLB_MAX, filter, key, list, ugcDef, validUgcTransform, ensureUgcBucket, loadUgcItems, logMod });
createHacker({ app, auth, rooms, broadcast, isOwner });
createFunAI({ app, auth });
createSuggestions({ app, auth, modOnly, isMod, supabase, filter, logMod });
createCalling({ app, auth, supabase, notify });
createVerify({ app, auth, supabase, isOwner, logMod });
// Family + Parent View routes removed (u170).
createGameVerify({ app, auth, modOnly, supabase, key, logMod, notify });
createForums({ app, auth, modOnly, supabase, chatFilter, safetyFilter, logMod });
createVersion({ app, auth, supabase, isOwner });
createTrade({ app, auth, supabase, notify, key });
createTwoUi({ app, auth, supabase, key });
createTokens({ app, auth, supabase, key, rooms, broadcast });

wss.on('connection', (ws, req) => {
  // Host the socket came in on (Render serves both domains from one
  // service) — used by the kid-only host check in the join handler.
  const wsHost = String(req?.headers?.host || '').split(':')[0].toLowerCase();
  let player = null, room = null;
  ws.on('message', async (raw) => {
    let m; try { m = JSON.parse(raw); } catch { return; }
    if (m.t === 'join' && !player) {
      const { data: session } = await supabase.from('sessions').select('username').eq('token', m.token).single();
      if (!session) return send(ws, { t: 'error', error: 'Could not join' });

      const uname = session.username;
      const [userRes, gameRes] = await Promise.all([
        supabase.from('users').select('*').eq('name', uname).maybeSingle(),
        supabase.from('games').select('*').eq('id', m.gameId).maybeSingle(),
      ]);

      const u = userRes.data;
      const g = gameRes.data;

      if (!u || !g) return send(ws, { t: 'error', error: 'Could not join' });
      // Kid-only host (u169): adults can't play on friendfun.onrender.com,
      // even if they connect straight to the game socket.
      if (wsHost === SCHOOL_HOST && isAdultUser(u)) return send(ws, { t: 'error', error: 'FriendFun is for kids only' });
      let roomKey = g.id;
      if (m.server) {
        const ps = privateServers.get(String(m.server).toUpperCase());
        if (!ps || ps.gameId !== g.id) return send(ws, { t: 'error', error: 'Private server not found' });
        roomKey = g.id + ':' + String(m.server).toUpperCase();
      }
      if (!rooms.has(roomKey)) rooms.set(roomKey, { players: new Map(), coins: new Set((g.world?.parts || []).filter(p => p.k === 'coin').map(p => p.id)), private: roomKey, tag: g.world?.tag ? { it: null, roundEnd: 0, counts: {} } : null });
      room = rooms.get(roomKey);
      if (room.players.size >= (g.max_players || 30)) return send(ws, { t: 'error', error: 'Server is full' });
      for (const p of room.players.values()) if (p.user === u) { send(p.ws, { t: 'error', error: 'You joined from another window' }); p.ws.close(); }
      player = { id: nextPid++, gameId: g.id, game: g, ws, user: u, name: u.name, avatar: u.avatar, s: null, coins: new Set(), lastCoin: 0, lastTix: Date.now() };

      supabase.from('games').update({ visits: (g.visits || 0) + 1 }).eq('id', g.id).then(res => {
        if (res.error) console.error('Visit update failed:', res.error);
      });

      const updatedRecent = [g.id, ... (u.recent || []).filter(x => x !== g.id)].slice(0, 12);
      supabase.from('users').update({ recent: updatedRecent }).eq('name', u.name).then(res => {
        if (res.error) console.error('Recent games update failed:', res.error);
      });

      touch(u.name, g.id);
      send(ws, { t: 'welcome', id: player.id, players: [...room.players.values()].map(p => ({ id: p.id, name: p.name, displayName: p.user.display_name || '', avatar: p.avatar, s: p.s, club: isClub(p.user), badge: badgeOf(p.user), role: roleOf(p.user) })), ...money(u), club: isClub(u), badge: badgeOf(u) });
      room.players.set(player.id, player);
      broadcast(room, { t: 'joined', id: player.id, name: player.name, displayName: u.display_name || '', avatar: player.avatar, club: isClub(u), badge: badgeOf(u), role: roleOf(u) }, ws);
      broadcast(room, { t: 'chat', system: true, text: `${player.name} has joined the game.` });
      // Tag mode: the first player in is "it"; newcomers learn who is "it".
      if (room.tag) {
        if (!room.tag.it) { room.tag.it = player.id; room.tag.roundEnd = Date.now() + TAG_ROUND_MS; room.tag.counts = {}; }
        send(ws, { t: 'tagStart', it: room.players.get(room.tag.it)?.name || player.name, itId: room.tag.it, roundEnd: room.tag.roundEnd, counts: room.tag.counts });
        if (room.tag.it === player.id) broadcast(room, { t: 'tagStart', it: player.name, itId: player.id, roundEnd: room.tag.roundEnd, counts: room.tag.counts }, ws);
      }
      return;
    }
    if (!player) return;
    if (m.t === 's' && Array.isArray(m.s)) { player.s = m.s.slice(0, 7).map(Number); touch(player.name, player.gameId);
          }
    else if (m.t === 'chat' && typeof m.text === 'string' && m.text.trim()) {
      const mi = muteState(player.user);
      if (mi) return send(ws, { t: 'error', error: `You are muted${mi.reason ? ': ' + mi.reason : ''}` });
      const raw = m.text.trim().slice(0, 500);
      // Safety (Phase 1): chat is delivered per recipient, not broadcast.
      // Each player sees the message filtered for THEM (children see all
      // swearing as hashtags; verified adults see other verified adults'
      // swearing), and adults cannot talk to children in the room unless
      // they are in the same family (trusted friend).
      const senderAdult = isAdultUser(player.user);
      for (const p of room.players.values()) {
        if (p.ws.readyState !== 1) continue;
        if (senderAdult && p !== player && isChildUser(p.user) && !(await sameFamily(player.name, p.name))) continue;
        send(p.ws, { t: 'chat', id: player.id, name: player.name, displayName: player.user.display_name || '', text: chatFilter(raw, p.user), club: isClub(player.user), badge: badgeOf(player.user), role: roleOf(player.user) });
      }
    }
    else if (m.t === 'ping') send(ws, { t: 'pong', id: m.id });
    else if (m.t === 'coin' && typeof m.part === 'string') {
      const now = Date.now();
      if (!room.coins.has(m.part) || player.coins.has(m.part) || now - player.lastCoin < 150) return;
      const coinId = m.part;
      player.coins.add(coinId); player.lastCoin = now;
      const earned = ECON.COIN_TIX + (isClub(player.user) ? (Number(ECON.CLUB_COIN_BONUS) || 0) : 0);
      const { data: updated, error } = await supabase.from('users').update({ funtix: (Number(player.user.funtix) || 0) + earned }).eq('name', player.user.name).select().single();
      if (error || !updated) return send(ws, { t: 'error', error: 'Could not add FunTix' });
      player.user = updated;
      send(ws, { t: 'money', ...money(updated), earned });
    }
    else if (m.t === 'tix_collect') {
      const rain = room.tixRain;
      if (!rain || Date.now() > rain.until) return;
      const now = Date.now();
      if (now - (player.lastTixCollect || 0) < 500) return;
      player.lastTixCollect = now;
      const earned = rain.amount;
      const { data: updated, error } = await supabase.from('users').update({ funtix: (Number(player.user.funtix) || 0) + earned }).eq('name', player.user.name).select().single();
      if (error || !updated) return;
      player.user = updated;
      send(ws, { t: 'money', ...money(updated), earned });
    }
    else if (m.t === 'voice_join') {
      if (isGuest(player.user)) return send(ws, { t: 'error', error: 'Sign up to use voice chat' });
      player.voice = true;
      // Tell existing voice users about the new peer
      for (const [, p] of room.players) {
        if (p !== player && p.voice && p.ws.readyState === 1) {
          send(p.ws, { t: 'voice_peer', peer: player.user.name, action: 'join' });
          send(ws, { t: 'voice_peer', peer: p.user.name, action: 'join' });
        }
      }
    }
    else if (m.t === 'voice_leave') {
      player.voice = false;
      for (const [, p] of room.players) {
        if (p !== player && p.voice && p.ws.readyState === 1) {
          send(p.ws, { t: 'voice_peer', peer: player.user.name, action: 'leave' });
        }
      }
    }
    else if (m.t === 'voice_signal' && typeof m.to === 'string' && m.data) {
      for (const [, p] of room.players) {
        if (p.user.name === m.to && p.voice && p.ws.readyState === 1) {
          send(p.ws, { t: 'voice_signal', from: player.user.name, data: m.data });
          break;
        }
      }
    }
    else if (m.t === 'scriptTix') {
      const now = Date.now();
      const amt = Math.max(1, Math.min(100, Math.floor(Number(m.amount) || 0)));
      if (!amt) return;
      const st = player.scriptTix || (player.scriptTix = { last: 0, total: 0 });
      if (now - st.last < 5000 || st.total + amt > 500) return;
      st.last = now; st.total += amt;
      const { data: updated, error } = await supabase.from('users').update({ funtix: (Number(player.user.funtix) || 0) + amt }).eq('name', player.user.name).select().single();
      if (error || !updated) return send(ws, { t: 'error', error: 'Could not add FunTix' });
      player.user = updated;
      send(ws, { t: 'money', ...money(updated), earned: amt });
    }
    else if (m.t === 'scriptTp') {
      // Fun Plugin teleport: moves the script runner (never anyone else), throttled
      const now = Date.now();
      const tp = player.scriptTp || (player.scriptTp = { last: 0 });
      if (now - tp.last < 1000) return;
      tp.last = now;
      const cl = (v, d, lo, hi) => { const n = Number(v); return Number.isFinite(n) ? Math.max(lo, Math.min(hi, n)) : d; };
      send(ws, { t: 'scriptTpDo', x: cl(m.x, 0, -500, 500), y: cl(m.y, 10, 0, 500), z: cl(m.z, 0, -500, 500) });
    }
    else if (m.t === 'win') {
      if (player.won) return; player.won = true;
      const earnedBadges = [...new Set([...list(player.user, 'earnedBadges'), ...winBadges(player.game)])];
      const inventory = list(player.user, 'inventory');
      // Token drop on every win: common 1%, uncommon 0.1%, rare 0.01%, and so on (10x rarer each tier).
      const droppedToken = rollTokenDrop();
      if (droppedToken && !inventory.includes(droppedToken)) inventory.push(droppedToken);
      const winUpdate = { funtix: (Number(player.user.funtix) || 0) + ECON.WIN_TIX, champ: true, earnedBadges, inventory };
      const { data: updated, error } = await supabase.from('users').update(winUpdate).eq('name', player.user.name).select().single();
      if (error || !updated) return send(ws, { t: 'error', error: 'Could not add FunTix' });
      player.user = updated;
      send(ws, { t: 'money', ...money(updated), earned: ECON.WIN_TIX });
      if (droppedToken) {
        const tokName = ITEM[droppedToken]?.name || droppedToken;
        send(ws, { t: 'tokenDrop', token: droppedToken, name: tokName });
        broadcast(room, { t: 'chat', system: true, text: `🪙 ${player.name} got a ${tokName}!` });
      }
      broadcast(room, { t: 'chat', system: true, text: `${player.name} beat the game! (+${ECON.WIN_TIX} FunTix, ${winBadges(player.game).length} badge${winBadges(player.game).length === 1 ? '' : 's'} earned)` });
    }
    else if (m.t === 'emote' && ['wave','dance','sit','spin','bow','cheer','laugh','dab'].includes(m.e)) broadcast(room, { t: 'emote', id: player.id, e: m.e }, ws);
    else if (m.t === 'jam' && m.track?.length < 20) broadcast(room, { t: 'jam', id: player.id, track: m.track }, ws);
    else if (m.t === 'gearHit' && typeof m.id === 'number') {
      const now = Date.now();
      if (now - (player.lastGearHit || 0) < 500) return;
      player.lastGearHit = now;
      const target = room.players.get(m.id);
      if (target && target.ws && target.id !== player.id) send(target.ws, { t: 'gearHit', from: player.name, dmg: Math.max(1, Math.min(150, m.dmg | 0 || 100)) });
    } else if (m.t === 'tag' && typeof m.id === 'number') {
      // Tag: only the current "it" can tag, 1s cooldown, target must be in the room.
      if (!room.tag || room.tag.it !== player.id) return;
      const now = Date.now();
      if (now - (player.lastTag || 0) < 1000) return;
      player.lastTag = now;
      const target = room.players.get(m.id);
      if (!target || target.id === player.id) return;
      room.tag.counts[player.id] = (room.tag.counts[player.id] || 0) + 1;
      room.tag.it = target.id;
      broadcast(room, { t: 'tagged', from: player.name, fromId: player.id, to: target.name, toId: target.id, counts: room.tag.counts });
    } else if (m.t === 'gearFreeze' && typeof m.id === 'number') {
      // Freeze Ray: freeze the target for 3 seconds instead of killing them.
      const target = room.players.get(m.id);
      if (target && target.ws && target.id !== player.id) send(target.ws, { t: 'freeze', on: true, from: player.name });
    } else if (m.t === 'gearBoombox') {
      // Boombox: everyone in the room dances for 3 seconds.
      broadcast(room, { t: 'forceEmote', e: 'dance', from: player.name });
    } else if (m.t === 'gearShout') {
      // Microphone: a big shout everyone in the room sees — filtered per
      // recipient like chat (children see swearing as hashtags; links and
      // addresses are hashtags for everyone), and adults cannot shout at
      // children outside the family.
      const shoutText = String(m.text || '').slice(0, 120);
      const senderAdult = isAdultUser(player.user);
      for (const p of room.players.values()) {
        if (p.ws.readyState !== 1) continue;
        if (senderAdult && p !== player && isChildUser(p.user) && !(await sameFamily(player.name, p.name))) continue;
        send(p.ws, { t: 'shout', name: player.name, text: chatFilter(shoutText, p.user) });
      }
    }
  });
  ws.on('close', () => {
    if (!player || !room) return;
    const wasIt = room.tag && room.tag.it === player.id;
    room.players.delete(player.id);
    if (room.private && !room.players.size) { rooms.delete(room.private); privateServers.delete(room.private.split(':')[1]); }
    broadcast(room, { t: 'left', id: player.id });
    broadcast(room, { t: 'chat', system: true, text: `${player.name} has left the game.` });
    // Tag: if "it" left, hand it to someone still in the room.
    if (wasIt && room.players.size) tagStartRound(room);
    if (room.tag && !room.players.size) { room.tag.it = null; room.tag.roundEnd = 0; room.tag.counts = {}; }
    touch(player.name, null);
  });
});

setInterval(() => {
  for (const room of rooms.values()) {
    if (!room.players.size) continue;
    const states = [];
    for (const p of room.players.values()) if (p.s) states.push([p.id, ...p.s]);
    broadcast(room, { t: 'S', p: states });
    // Tag: end the round when the timer runs out (needs 2+ players to count).
    if (room.tag && room.tag.it && room.tag.roundEnd && Date.now() > room.tag.roundEnd && room.players.size >= 2) {
      let winnerId = null, best = -1;
      for (const [id, n] of Object.entries(room.tag.counts)) if (n > best) { best = n; winnerId = Number(id); }
      if (winnerId == null) winnerId = room.tag.it;
      const winner = room.players.get(winnerId);
      broadcast(room, { t: 'tagEnd', winner: winner?.name || '?', winnerId, tags: Math.max(0, best), counts: room.tag.counts });
      tagStartRound(room);
    }
  }
}, 66);

import { validateObby } from './obby-tester.js';
// 🚨 Always-on FunTix farm scanner
const farmReports = []; // { gameId, gameName, creator, reasons, at }
const FARM_KEYWORDS = ['farm', 'free tix', 'afk', 'auto farm', 'tix farm', 'grind', 'easy tix', 'tix grinder', 'infinite'];
function scanGameForFarm(g) {
  const reasons = [];
  const world = g.world || {};
  const parts = world.parts || [];
  // Count coin/tix-granting parts (lower threshold)
  let coinCount = 0;
  for (const p of parts) {
    const k = String(p.k || '').toLowerCase();
    const n = String(p.name || '').toLowerCase();
    if (k === 'coin' || k === 'tix' || n.includes('coin') || n.includes('tix')) coinCount++;
  }
  if (coinCount > 100) reasons.push(`${coinCount} coin parts (excessive)`);
  // Check scripts for tix grants (broader patterns)
  const scripts = world.scripts || [];
  for (const s of scripts) {
    const code = JSON.stringify(s).toLowerCase();
    if (code.includes('givetix') || code.includes('funtix') || code.includes('scripttix') || code.includes('tix')) {
      reasons.push('Script grants FunTix');
      break;
    }
  }
  // Check name/description keywords (broader)
  const text = ((g.name || '') + ' ' + (g.description || '')).toLowerCase();
  for (const kw of FARM_KEYWORDS) {
    if (text.includes(kw)) { reasons.push(`Keyword: "${kw}"`); break; }
  }
  return reasons;
}
async function farmScan() {
  try {
    const { data: games } = await supabase.from('games').select('id,name,description,creator,world').limit(200);
    if (!games) return;
    for (const g of games) {
      const reasons = scanGameForFarm(g);
      if (reasons.length && !farmReports.some(r => r.gameId === g.id)) {
        farmReports.push({ gameId: g.id, gameName: g.name, creator: g.creator, reasons, at: Date.now() });
        console.log(`🚨 Farm detected: ${g.name} by ${g.creator} — ${reasons.join(', ')}`);
      }
    }
    // Keep only last 50
    if (farmReports.length > 50) farmReports.splice(0, farmReports.length - 50);
  } catch {}
}
// Scan every 5 minutes + on boot
setInterval(farmScan, 5 * 60 * 1000);
farmScan();

// AI Coder (rule-based)
function aiGenerateParts(prompt) {
  const p = String(prompt || '').toLowerCase().slice(0, 500);
  const parts = [];
  let n = 1;
  const nid = () => 'ai' + (n++) + '_' + Math.random().toString(36).slice(2, 6);
  const add = (name, k, s, c, m, x, y, z, extra = {}) => {
    parts.push({ id: nid(), name: String(name).slice(0, 40), k, s, c, m, p: [x, y, z], ...extra });
  };
  const has = (...words) => words.some(w => p.includes(w));
  if (has('obby', 'obstacle', 'course', 'parkour')) {
    add('Spawn', 'spawn', [6, 0.5, 6], '#6b6b6b', 'spawn', 0, 10.8, 0);
    for (let i = 0; i < 5; i++) {
      const x = (i + 1) * 10;
      add('Platform ' + (i + 1), 'part', [6, 1, 6], '#a3a2a5', 'plastic', x, 10, 0);
      add('Checkpoint ' + (i + 1), 'checkpoint', [5, 0.5, 5], '#2ec4ff', 'neon', x, 10.8, 0);
      if (i % 2 === 1) add('Coin ' + (i + 1), 'coin', [1.2, 1.2, 1.2], '#ffd400', 'plastic', x, 12, 3);
    }
    add('Lava Pit', 'kill', [30, 1, 16], '#ff4500', 'neon', 30, 5, 0);
    add('Win Pad', 'win', [8, 0.5, 8], '#ffffff', 'neon', 60, 10.8, 0,
      { script: { onTouch: { action: 'message', text: 'You win!' } } });
  }
  if (has('tower', 'climb')) {
    add('Spawn', 'spawn', [6, 0.5, 6], '#6b6b6b', 'spawn', 20, 10.8, 0);
    for (let i = 0; i < 6; i++) {
      add('Tower Level ' + (i + 1), 'part', [10 - i, 1, 10 - i], '#c0c0c0', 'concrete', 0, 10 + i * 5, 0);
    }
    add('Win Pad', 'win', [8, 0.5, 8], '#ffffff', 'neon', 0, 41, 0);
  }
  if (has('lava')) {
    add('Lava', 'kill', [12, 1, 12], '#ff4500', 'neon', 0, 10, 0,
      { script: { onTouch: { action: 'message', text: 'Ouch! Lava!' } } });
  }
  if (has('coin', 'collect', 'treasure')) {
    for (let i = 0; i < 6; i++) {
      add('Coin ' + (i + 1), 'coin', [1.2, 1.2, 1.2], '#ffd400', 'plastic', i * 4 - 10, 12, 5);
    }
    add('Gem', 'coin', [1.5, 1.5, 1.5], '#00ffcc', 'neon', 0, 12, -5,
      { script: { onTouch: { action: 'tix', amount: 10 } } });
  }
  if (has('bounce', 'trampoline')) {
    for (let i = 0; i < 3; i++) add('Bounce ' + (i + 1), 'bounce', [6, 1, 6], '#22ff88', 'neon', i * 12, 10, 0);
  }
  if (has('speed', 'race')) {
    for (let i = 0; i < 3; i++) add('Speed ' + (i + 1), 'speed', [4, 0.5, 4], '#ff9800', 'neon', i * 12, 10.5, 0);
  }
  if (has('teleport', 'portal')) {
    add('Portal', 'part', [4, 6, 1], '#8a4bd8', 'neon', 0, 13, 0,
      { script: { onTouch: { action: 'teleport', x: 20, y: 15, z: 0 } } });
    add('Portal Exit', 'part', [4, 1, 4], '#8a4bd8', 'neon', 20, 10, 0);
  }
  if (has('message', 'sign', 'text')) {
    const msg = String(prompt).slice(0, 60);
    add('Message Sign', 'part', [6, 3, 1], '#ffffff', 'plastic', 0, 12, 0,
      { script: { onTouch: { action: 'message', text: msg || 'Hello!' } } });
  }
  if (has('house', 'home', 'cabin')) {
    add('Spawn', 'spawn', [6, 0.5, 6], '#6b6b6b', 'spawn', 0, 10.8, 12);
    add('Floor', 'part', [14, 1, 12], '#8b6f4e', 'plastic', 0, 10, 0);
    add('Wall Back', 'part', [14, 8, 1], '#c9a96a', 'plastic', 0, 14, -6);
    add('Wall Left', 'part', [1, 8, 12], '#c9a96a', 'plastic', -7, 14, 0);
    add('Wall Right', 'part', [1, 8, 12], '#c9a96a', 'plastic', 7, 14, 0);
    add('Roof', 'part', [16, 1, 14], '#a33d2e', 'plastic', 0, 18.5, 0);
    add('Door', 'part', [4, 6, 0.5], '#5b3a1e', 'plastic', 0, 13, 6);
  }
  if (has('maze')) {
    add('Spawn', 'spawn', [6, 0.5, 6], '#6b6b6b', 'spawn', -18, 10.8, -18);
    const walls = [[0,-10,20,1],[10,0,1,20],[-10,5,1,15],[0,10,15,1],[-5,-5,10,1]];
    walls.forEach(([x, z, sx, sz], i) => add('Maze Wall ' + (i+1), 'part', [sx, 6, sz], '#7a7a8a', 'concrete', x, 13, z));
    add('Win Pad', 'win', [6, 0.5, 6], '#ffffff', 'neon', 18, 10.8, 18);
  }
  if (has('bridge')) {
    add('Spawn', 'spawn', [6, 0.5, 6], '#6b6b6b', 'spawn', -20, 10.8, 0);
    for (let i = 0; i < 8; i++) add('Plank ' + (i+1), 'part', [4, 0.5, 6], '#8b6f4e', 'plastic', -16 + i * 4.5, 10, 0);
    add('Win Pad', 'win', [8, 0.5, 8], '#ffffff', 'neon', 22, 10.8, 0);
    add('Lava Below', 'kill', [50, 1, 20], '#ff4500', 'neon', 0, 4, 0);
  }
  if (has('stairs', 'staircase')) {
    add('Spawn', 'spawn', [6, 0.5, 6], '#6b6b6b', 'spawn', 0, 10.8, 10);
    for (let i = 0; i < 8; i++) add('Step ' + (i+1), 'part', [8, 1, 4], '#a3a2a5', 'concrete', 0, 10 + i * 1.2, 6 - i * 4);
    add('Win Pad', 'win', [8, 0.5, 8], '#ffffff', 'neon', 0, 20, -24);
  }
  if (has('castle', 'fort')) {
    add('Spawn', 'spawn', [6, 0.5, 6], '#6b6b6b', 'spawn', 0, 10.8, 20);
    for (const [x, z] of [[-10,-10],[10,-10],[-10,10],[10,10]])
      add('Tower', 'part', [6, 20, 6], '#9a9aa5', 'concrete', x, 18, z);
    add('Wall N', 'part', [26, 10, 2], '#9a9aa5', 'concrete', 0, 15, -10);
    add('Wall S', 'part', [26, 10, 2], '#9a9aa5', 'concrete', 0, 15, 10);
    add('Gate', 'part', [8, 8, 1], '#5b3a1e', 'plastic', 0, 14, 10);
    add('Win Pad', 'win', [8, 0.5, 8], '#ffd400', 'neon', 0, 10.8, 0);
  }
  if (has('shop', 'store')) {
    add('Spawn', 'spawn', [6, 0.5, 6], '#6b6b6b', 'spawn', 0, 10.8, 15);
    add('Shop Floor', 'part', [20, 1, 16], '#d4c5a0', 'plastic', 0, 10, 0);
    add('Counter', 'part', [10, 3, 2], '#8b6f4e', 'plastic', 0, 11.5, -4,
      { script: { onTouch: { action: 'message', text: 'Welcome to the shop!' } } });
  }
  if (has('race', 'track') && !has('speed')) {
    add('Spawn', 'spawn', [6, 0.5, 6], '#6b6b6b', 'spawn', -25, 10.8, 0);
    for (let i = 0; i < 10; i++) {
      add('Track ' + (i+1), 'part', [6, 0.5, 10], i % 2 ? '#cc3333' : '#eeeeee', 'plastic', -22 + i * 6, 10, 0);
      if (i % 3 === 1) add('Boost ' + (i+1), 'speed', [4, 0.5, 4], '#ff9800', 'neon', -22 + i * 6, 10.5, 0);
    }
    add('Win Pad', 'win', [8, 0.5, 8], '#ffffff', 'neon', 38, 10.8, 0);
  }
  if (!parts.length) {
        add('Spawn', 'spawn', [6, 0.5, 6], '#6b6b6b', 'spawn', 0, 10.8, 0);
    add('Starter Platform', 'part', [12, 1, 12], '#8b9a6b', 'grass', 0, 10, 0);
    add('Welcome Sign', 'part', [6, 3, 1], '#ffffff', 'plastic', 0, 13, -5,
      { script: { onTouch: { action: 'message', text: 'Welcome to my game!' } } });
  }
  return parts.slice(0, 50);
}
function aiGenerateHtml(prompt) {
  const p = String(prompt || '').toLowerCase();
  const has = (...words) => words.some(w => p.includes(w));
  if (has('shop', 'store', 'buy')) {
    return `<!-- AI-generated Shop UI - paste into your game's HTML -->
<div id="ai-shop" style="position:fixed;top:20px;right:20px;background:#1b1d1f;color:#fff;padding:16px;border-radius:12px;min-width:200px;z-index:9999">
  <h3 style="margin:0 0 12px">Shop</h3>
  <button onclick="buyItem('sword')" style="display:block;width:100%;margin:6px 0;padding:8px;background:#2f8cff;border:none;border-radius:8px;color:#fff;cursor:pointer">Buy Sword (100 Tix)</button>
  <button onclick="buyItem('shield')" style="display:block;width:100%;margin:6px 0;padding:8px;background:#2f8cff;border:none;border-radius:8px;color:#fff;cursor:pointer">Buy Shield (150 Tix)</button>
</div>
<script>
function buyItem(item) {
  console.log('Buying', item);
    alert('Added ' + item + ' to cart!');
}
</script>`;
  }
  if (has('dialog', 'npc', 'talk', 'chat')) {
    return `<!-- AI-generated Dialog Box -->
<div id="ai-dialog" style="position:fixed;bottom:20px;left:50%;transform:translateX(-50%);background:#fff;color:#111;padding:16px 24px;border-radius:12px;max-width:400px;box-shadow:0 4px 20px rgba(0,0,0,0.3);z-index:9999;display:none">
  <b id="ai-dialog-name">NPC</b>
  <p id="ai-dialog-text" style="margin:8px 0"></p>
  <button onclick="document.getElementById('ai-dialog').style.display='none'" style="padding:6px 16px;background:#2f8cff;color:#fff;border:none;border-radius:8px;cursor:pointer">Close</button>
</div>
<script>
function showDialog(name, text) {
  document.getElementById('ai-dialog-name').textContent = name;
  document.getElementById('ai-dialog-text').textContent = text;
  document.getElementById('ai-dialog').style.display = 'block';
}
</script>`;
  }
  if (has('hud', 'leaderboard', 'score')) {
    return `<!-- AI-generated HUD -->
<div id="ai-hud" style="position:fixed;top:20px;left:20px;background:rgba(0,0,0,0.7);color:#fff;padding:12px 16px;border-radius:12px;z-index:9999;font-family:system-ui">
  <div>Score: <b id="ai-score">0</b></div>
  <div>Coins: <b id="ai-coins">0</b></div>
</div>
<script>
let aiScore = 0, aiCoins = 0;
function addScore(n) { aiScore += n; document.getElementById('ai-score').textContent = aiScore; }
function addCoins(n) { aiCoins += n; document.getElementById('ai-coins').textContent = aiCoins; }
</script>`;
  }
  if (has('button', 'teleport')) {
    return `<!-- AI-generated Teleport Buttons -->
<div style="position:fixed;bottom:20px;right:20px;z-index:9999;display:flex;gap:8px">
  <button onclick="teleportTo(0,20,0)" style="padding:10px 16px;background:#8a4bd8;color:#fff;border:none;border-radius:8px;cursor:pointer">Spawn</button>
  <button onclick="teleportTo(50,20,0)" style="padding:10px 16px;background:#8a4bd8;color:#fff;border:none;border-radius:8px;cursor:pointer">Arena</button>
</div>
<script>
function teleportTo(x, y, z) {
  console.log('Teleport to', x, y, z);
  }
</script>`;
  }
  return `<!-- AI-generated HTML snippet -->
<!-- Prompt: ${String(prompt).slice(0, 80).replace(/</g, '&lt;')} -->
<div style="padding:16px;background:#f0f0f0;border-radius:8px">
  <p>Custom HTML for your Funtopia game. Edit me!</p>
</div>
<script>
console.log('Funtopia AI script loaded');
</script>`;
}
function aiGenerateScripts(prompt) {
  const p = String(prompt || '').toLowerCase().slice(0, 500);
  const scripts = [];
  let n = 1;
  const nid = () => 'ais' + (n++) + '_' + Math.random().toString(36).slice(2, 6);
  const has = (...words) => words.some(w => p.includes(w));
  const add = (name, code) => scripts.push({ id: nid(), name, folder: '', code });

  if (has('welcome', 'greeting', 'hello', 'intro')) {
    add('welcome.js',
`// Welcome message when the game starts
onStart(() => {
  say(null, 'Welcome to the game! Have fun!');
});`);
  }
  if (has('kill', 'lava', 'death', 'damage', 'die')) {
    add('killOnTouch.js',
`// Kill the player when they touch lava
onTouch('Lava', () => {
  say(null, 'Ouch! That was hot!');
  kill();
});`);
  }
  if (has('teleport', 'portal')) {
    add('teleport.js',
`// Teleport when touching the portal
onTouch('Portal', () => {
  teleport(null, 20, 15, 0);
  say(null, 'Teleported!');
});`);
  }
  if (has('tix', 'coin', 'reward', 'money', 'prize')) {
    add('reward.js',
`// Give FunTix when touching a coin
onTouch('Coin', () => {
  giveTix(null, 10);
  say(null, '+10 FunTix!');
});`);
  }
  if (has('message', 'say', 'announce', 'dialog')) {
    add('announce.js',
`// Show a message when touching the sign
onTouch('Sign', (player) => {
  say(player, 'Hello traveler!');
});`);
  }
  if (has('win', 'victory', 'finish')) {
    add('win.js',
`// Celebrate when reaching the win pad
onTouch('Win Pad', () => {
  say(null, 'You win! Congratulations!');
  giveTix(null, 50);
});`);
  }
  if (has('score', 'points', 'counter')) {
    add('score.js',
`// Score system - touch coins to score points
let target = 100;
onStart(() => {
  setScore(0);
  say(null, 'Score 100 points to win!');
});
onTouch('Coin', () => {
  const s = addScore(10);
  say(null, 'Score: ' + s);
  if (s >= target) {
    say(null, 'You reached ' + target + ' points!');
    giveTix(null, 50);
  }
});`);
  }
  if (has('checkpoint')) {
    add('checkpoints.js',
`// Custom checkpoint logic
onTouch('Checkpoint', () => {
  const pos = getPos();
  setCheckpoint(pos.x, pos.y + 1, pos.z);
});`);
  }
  if (has('health', 'damage', 'heal', 'poison')) {
    add('hazard.js',
`// Damage zone - standing in poison hurts
onTick((dt) => {
  const pos = getPos();
  // Damage if below y=5 (in the poison zone)
  if (pos.y < 5 && getHealth() > 0) {
    damage(null, 20 * dt);
  }
});
onTouch('Medkit', () => {
  heal(null, 50);
  say(null, '+50 health!');
  hidePart('Medkit');
});`);
  }
  if (has('chat', 'command')) {
    add('chatCommands.js',
`// Chat commands - type !tix or !spawn in chat
onChat((name, text) => {
  if (text === '!tix') {
    giveTix(null, 5);
    sayAll(name + ' used !tix');
  } else if (text === '!spawn') {
    teleport(null, 0, 15, 0);
    say(null, 'Teleported to spawn!');
  }
});
onStart(() => {
  say(null, 'Type !tix or !spawn in chat!');
});`);
  }
  if (has('day', 'night', 'sky')) {
    add('skyCycle.js',
`// Day/night sky cycle
let time = 0;
onTick((dt) => {
  time += dt * 0.05;
    if (Math.floor(time) !== Math.floor(time - dt * 0.05)) {
      }
});
onStart(() => {
  say(null, 'Survive the night!');
});`);
  }
  if (has('hide', 'seek', 'secret', 'door')) {
    add('secretDoor.js',
`// Secret door - say the password in chat
onChat((name, text) => {
  if (text.toLowerCase() === 'open sesame') {
    showPart('Secret Door');
    sayAll(name + ' opened the secret door!');
    hidePart('Secret Door');
  }
});
onStart(() => {
  say(null, 'Say "open sesame" in chat...');
});`);
  }
    if (has('script') && !scripts.length) {
    add('custom.js',
`// Custom script - edit me!
onStart(() => {
  console.log('Script loaded!');
});

// Uncomment to run when touching a part:
// onTouch('PartName', () => {
//   say(null, 'Touched!');
// });`);
  }
  return scripts;
}
app.post('/api/ai/coder', auth, async (req, res) => {
  if (!isOwner(req.user) && !req.user.admin && !req.user.aiAccess) return res.status(403).json({ error: 'AI coder is restricted. Ask an admin for access.' });
  const prompt = String(req.body?.prompt || '').trim().slice(0, 500);
  if (!prompt) return res.status(400).json({ error: 'Prompt is required' });
  try {
    const parts = aiGenerateParts(prompt);
    const html = aiGenerateHtml(prompt);
    const scripts = aiGenerateScripts(prompt);
    res.json({ parts, html, scripts, message: `Generated ${parts.length} parts, ${scripts.length} scripts + HTML snippet.` });
  } catch (e) {
    res.status(500).json({ error: 'AI coder failed: ' + e.message });
  }
});

// Muse AI chat for owners (proxied to Anthropic; needs ANTHROPIC_API_KEY env)
app.post('/api/ai/chat', auth, async (req, res) => {
  if (!isOwner(req.user)) return res.status(403).json({ error: 'Only owners can chat with the AI.' });
  const key = process.env.ANTHROPIC_API_KEY;
  if (!key) return res.status(503).json({ error: 'AI is not set up yet. Ask Zayd to add an Anthropic API key.' });
  const msgs = Array.isArray(req.body?.messages) ? req.body.messages.slice(-20) : [];
  const messages = msgs.filter(m => m && (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string').map(m => ({ role: m.role, content: m.content.slice(0, 4000) }));
  if (!messages.length) return res.status(400).json({ error: 'No messages' });
  try {
    const r = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: { 'x-api-key': key, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
      body: JSON.stringify({
        model: process.env.AI_MODEL || 'claude-sonnet-4-5-20250929',
        max_tokens: 1024,
        system: 'You are Muse, a friendly AI assistant inside Funtopia, a social block-building game where players build worlds, play games, earn FunTix, and chat. Keep answers short and casual unless asked for detail. You can help with building ideas, Studio help, moderation advice, and general questions.',
        messages
      })
    });
    const data = await r.json();
    if (!r.ok) return res.status(502).json({ error: data?.error?.message || 'AI request failed' });
    const reply = (data.content || []).filter(b => b.type === 'text').map(b => b.text).join('').slice(0, 8000);
    res.json({ reply: reply || 'No reply' });
  } catch (e) { res.status(502).json({ error: 'AI request failed: ' + e.message }); }
});

app.get('/iknow', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});
app.get('/iknow/*', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// OG theme
app.get('/OG', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'og.html'));
});

// HTML export for games
function escapeHtml(s) {
  return String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
app.get('/g/:id.html', async (req, res) => {
  const { data: g } = await supabase.from('games').select('*').eq('id', req.params.id).single();
  if (!g || g.unpublished) return res.status(404).send('Game not found');
  const world = g.world || { sky: '#8fc8ff', parts: [] };
  const worldJson = JSON.stringify(world).replace(/</g, '\\u003c');
  const title = escapeHtml(g.name || 'Funtopia Game');
  const desc = escapeHtml(g.description || '');
  const creator = escapeHtml(g.creator || 'Unknown');
  const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title} - Funtopia</title>
<style>
body { margin: 0; font-family: system-ui, sans-serif; background: #111; color: #fff; }
#hdr { padding: 12px 16px; background: #1b1d1f; display: flex; align-items: center; gap: 12px; }
#hdr h1 { font-size: 18px; margin: 0; }
#hdr .meta { color: #aaa; font-size: 13px; }
#c { display: block; width: 100vw; height: calc(100vh - 53px); }
</style>
<script type="importmap">{ "imports": { "three": "https://unpkg.com/three@0.160.0/build/three.module.min.js", "three/addons/": "https://unpkg.com/three@0.160.0/examples/jsm/" } }</script>
</head>
<body>
<div id="hdr"><h1>${title}</h1><span class="meta">by ${creator} &middot; ${desc}</span><span class="meta" style="margin-left:auto">Exported from Funtopia</span></div>
<canvas id="c"></canvas>
<script type="module">
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
const WORLD = ${worldJson};
const canvas = document.getElementById('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setSize(innerWidth, innerHeight - 53);
renderer.shadowMap.enabled = true;
const scene = new THREE.Scene();
scene.background = new THREE.Color(WORLD.sky || '#8fc8ff');
scene.add(new THREE.HemisphereLight(0xffffff, 0x444444, 1.2));
const sun = new THREE.DirectionalLight(0xffffff, 1.5);
sun.position.set(50, 80, 30); sun.castShadow = true;
scene.add(sun);
const camera = new THREE.PerspectiveCamera(70, innerWidth / (innerHeight - 53), 0.1, 3000);
camera.position.set(30, 30, 30);
const controls = new OrbitControls(camera, canvas);
controls.target.set(0, 10, 0); controls.update();
for (const p of (WORLD.parts || [])) {
  const geo = new THREE.BoxGeometry(p.s[0], p.s[1], p.s[2]);
  const mat = new THREE.MeshStandardMaterial({ color: new THREE.Color(p.c || '#a3a2a5'), roughness: 0.8 });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(p.p[0], p.p[1], p.p[2]);
  mesh.castShadow = mesh.receiveShadow = true;
  scene.add(mesh);
}
(function loop() {
  requestAnimationFrame(loop);
  controls.update();
  renderer.render(scene, camera);
})();
addEventListener('resize', () => {
  camera.aspect = innerWidth / (innerHeight - 53);
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight - 53);
});
</script>
</body>
</html>`;
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.send(html);
});

const LOONEY_PRIZE = ['hat_bunnyears', 'face_buckteeth', 'hat_ducktuft', 'face_beak', 'head_bugs', 'head_daffy'];

// 100 Players Party (Nov 2026) — owner-triggered from the Owner Panel
let partyCache = { active: false, at: 0 };
async function partyActive() {
  if (Date.now() - partyCache.at < 60000) return partyCache.active;
  try {
    const { data } = await supabase.from('games').select('id').eq('event', 'party100').eq('unpublished', false).limit(1);
    partyCache = { active: !!(data && data.length), at: Date.now() };
  } catch { partyCache = { active: false, at: Date.now() }; }
  return partyCache.active;
}
app.post('/api/admin/party/start', auth, async (req, res) => {
  if (!isOwner(req.user)) return res.status(403).json({ error: 'Owner only' });
  const r = await seedPartyGames(supabase, sanitizeWorld);
  if (r.alreadyHappened) return res.status(403).json({ error: 'The 100 Players Party already happened — it can never come back.' });
  partyCache = { active: true, at: Date.now() };
  const { count } = await supabase.from('users').select('name', { count: 'exact', head: true });
  res.json({ ...r, count: count || 0, goal: PARTY_GOAL });
});
app.post('/api/admin/party/stop', auth, async (req, res) => {
  if (!isOwner(req.user)) return res.status(403).json({ error: 'Owner only' });
  const r = await endPartyGames(supabase);
  partyCache = { active: false, at: Date.now() };
  res.json(r);
});
app.get('/api/event/party', auth, async (req, res) => {
  const { data: games } = await supabase.from('games').select('id,name,description,visits,thumbnail').eq('event', 'party100').eq('unpublished', false).order('id');
  const { data: ended } = await supabase.from('games').select('id').eq('event', 'party100').eq('unpublished', true).limit(1);
  const { count } = await supabase.from('users').select('name', { count: 'exact', head: true });
  res.json({ id: 'party100', name: '100 Players Party', goal: PARTY_GOAL, count: count || 0, active: !!(games && games.length), alreadyHappened: !!(ended && ended.length), games: games || [] });
});

// PvP shooter arenas (seeded once, never deleted)
const SHOOTER_GAMES = [
  { id: 'g_arena1', name: 'Block Arena', desc: 'Close-quarters shooter arena. Grab a gear and fight! 🔫', build: shooterArena },
  { id: 'g_arena2', name: 'Fort Battle', desc: 'Storm the enemy fort in this team-style shooter battleground! 🏰', build: shooterFort },
  { id: 'g_arena3', name: 'Rooftop Rumble', desc: 'Night-city rooftop shootout. Watch your step! 🌃', build: shooterRooftop },
];
async function seedShooterGames() {
  try {
    const { data: ex } = await supabase.from('games').select('id').in('id', SHOOTER_GAMES.map(g => g.id));
    const have = new Set((ex || []).map(g => g.id));
    let created = 0;
    for (const cfg of SHOOTER_GAMES) {
      if (have.has(cfg.id)) continue;
      const world = cfg.build();
      const { error } = await supabase.from('games').insert({ id: cfg.id, name: cfg.name, creator: 'funtopia',
        description: cfg.desc, world: sanitizeWorld(world), event: 'shooter',
        visits: 0, likes: 0, dislikes: 0, max_players: cfg.maxPlayers || 24, created: Date.now(), updated: Date.now(), thumbnail: '', unpublished: false });
      if (error) console.warn('shooter fail', cfg.id, error.message); else created++;
    }
    return { created };
  } catch (e) { console.warn('shooter err', e.message); return { created: 0 }; }
}

loadCustomBadges().then(() => console.log('Custom badges loaded:', Object.keys(CUSTOM_BADGES).length));
loadUgcItems().then(() => console.log('UGC items loaded:', Object.keys(ugcState.items).length));
ensureUgcBucket().then(() => console.log('UGC bucket ready:', ugcState.bucketOk));
// Remove Looney games (event deleted Oct 6)
supabase.from('games').delete().eq('event', 'looney').then(() => console.log('looney games removed'));
// Remove Blockverse + Halloween games (events deleted Nov 12, 2026)
supabase.from('games').delete().in('event', ['halloween', 'blockverse']).then(() => console.log('event games removed'));
supabase.from('games').delete().eq('id', 'g_spookyrivals').then(() => console.log('tourney arena removed'));
seedShooterGames().then(r => console.log('shooter:', r.created));
// 404 page: unknown paths get the hand-drawn 404 page (public/404.html).
// Placed last so it never swallows a real route. API misses stay JSON 404s,
// /ws stays untouched, and missing static assets stay plain 404s (a missing
// .js/.css file must never load as HTML).
app.use((req, res) => {
  if (req.path === '/api' || req.path.startsWith('/api/')) return res.status(404).json({ error: 'Not found' });
  if (req.path === '/ws' || req.path.startsWith('/ws/')) return res.status(404).end();
  if (/^\/(js|css|models|three)\//.test(req.path) || /\.(js|css|png|jpg|jpeg|gif|webp|svg|ico|glb|json|map|woff2?|ttf|mp3|wav|ogg)$/i.test(req.path)) {
    return res.status(404).send('Not found');
  }
  res.status(404).sendFile(path.join(__dirname, 'public', '404.html'));
});

server.listen(PORT, () => console.log(`Funtopia running on http://localhost:${PORT}`));

export default app;
