// Shared DashBlox Settings: 3D Realism Presets, Audio Preferences & Account Password Check/Update.
import { cloudSignIn, cloudUpdatePassword } from './supabase.js';
import {
  getVolume as getAudioVolume,
  setVolume as setAudioVolume,
  isMuted as getAudioMuted,
  setMuted as setAudioMuted,
  toggleMute as toggleAudioMuted,
} from './core/audio.js';

const REALISM_KEY = 'bv_realism';
const USERS_KEY = 'bv_users';

function safeGetItem(key) {
  try { return localStorage.getItem(key); } catch { return null; }
}
function safeSetItem(key, value) {
  try { localStorage.setItem(key, value); return true; } catch { return false; }
}
function readUsers() {
  try {
    const val = JSON.parse(safeGetItem(USERS_KEY));
    return val && typeof val === 'object' && !Array.isArray(val) ? val : {};
  } catch {
    return {};
  }
}

export function getMuted() {
  return getAudioMuted();
}

export function setMuted(muted) {
  return setAudioMuted(muted);
}

export function toggleMuted() {
  return toggleAudioMuted();
}

export function getVolume() {
  return getAudioVolume();
}

export function setVolume(vol) {
  return setAudioVolume(vol);
}

export const REALISM_PRESETS = {
  low: {
    id: 'low',
    label: 'Low (Fast)',
    desc: 'Shadows off, 1x resolution. Best for older devices.',
    shadows: false,
    shadowSize: 512,
    maxDpr: 1,
    exposure: 1.0,
    envIntensity: 0,
  },
  medium: {
    id: 'medium',
    label: 'Medium (Balanced)',
    desc: 'Standard 1024px shadows, 1.25x resolution.',
    shadows: true,
    shadowSize: 1024,
    maxDpr: 1.25,
    exposure: 1.02,
    envIntensity: 0.55,
  },
  high: {
    id: 'high',
    label: 'High (Default)',
    desc: 'Soft 2048px shadows, crisp up to 2x resolution & ACES lighting.',
    shadows: true,
    shadowSize: 2048,
    maxDpr: 2,
    exposure: 1.05,
    envIntensity: 0.85,
  },
  ultra: {
    id: 'ultra',
    label: 'Ultra (Realistic)',
    desc: 'Ultra-sharp 4096px soft shadows, native DPI & rich cinematic exposure.',
    shadows: true,
    shadowSize: 4096,
    maxDpr: 3,
    exposure: 1.15,
    envIntensity: 1.1,
  },
};

export function getRealism() {
  const saved = safeGetItem(REALISM_KEY);
  if (REALISM_PRESETS[saved]) return saved;
  const qSaved = safeGetItem('bv_quality');
  if (REALISM_PRESETS[qSaved]) return qSaved;
  if (saved === null && qSaved === null && typeof navigator !== 'undefined') {
    const cores = navigator.hardwareConcurrency;
    const mem = navigator.deviceMemory;
    if ((cores && cores <= 4) || (mem && mem <= 4)) return 'low';
  }
  return 'high';
}

export function setRealism(level) {
  const key = REALISM_PRESETS[level] ? level : 'high';
  safeSetItem(REALISM_KEY, key);
  return key;
}

export function applyRealism(renderer, sun = null, scene = null, envOpts = null) {
  const presetKey = typeof scene === 'string' && REALISM_PRESETS[scene] ? scene : getRealism();
  const p = REALISM_PRESETS[presetKey];
  if (!renderer) return p;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, p.maxDpr));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.shadowMap.enabled = p.shadows;
  renderer.toneMappingExposure = p.exposure;
  if (sun && sun.shadow) {
    sun.castShadow = p.shadows;
    if (sun.shadow.mapSize.x !== p.shadowSize) {
      sun.shadow.mapSize.set(p.shadowSize, p.shadowSize);
      if (sun.shadow.map) {
        sun.shadow.map.dispose();
        sun.shadow.map = null;
      }
    }
  }
  const targetScene = scene && typeof scene === 'object' && 'environment' in scene ? scene : null;
  if (targetScene) {
    if (p.envIntensity <= 0) {
      targetScene.environment = null;
    } else {
      import('./core/engine.js').then(({ createProceduralEnvMap }) => {
        const opts = envOpts && typeof envOpts === 'object' ? { ...envOpts, intensity: p.envIntensity } : { intensity: p.envIntensity };
        targetScene.environment = createProceduralEnvMap(renderer, opts);
      }).catch(() => {});
    }
  }
  return p;
}

async function hashPass(password, salt) {
  const data = new TextEncoder().encode(salt + ':' + password);
  const buf = await crypto.subtle.digest('SHA-256', data);
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export async function verifyAccountPassword(username, candidate) {
  const cleanUser = String(username || '').trim();
  const key = cleanUser.toLowerCase();
  const pass = String(candidate || '');
  const users = readUsers();
  const u = users[key];

  if (u && u.salt && u.hash) {
    const h = await hashPass(pass, u.salt);
    if (h === u.hash) {
      return { ok: true, reason: 'Password matches your account!' };
    }
  }

  const cloudRes = await cloudSignIn(cleanUser, pass).catch(() => null);
  if (cloudRes?.ok) {
    const salt = crypto.getRandomValues(new Uint32Array(2)).join('-');
    const nextHash = await hashPass(pass, salt);
    const latestUsers = readUsers();
    latestUsers[key] = latestUsers[key]
      ? { ...latestUsers[key], salt, hash: nextHash }
      : { username: cleanUser, displayName: cleanUser, role: 'player', salt, hash: nextHash, created: Date.now() };
    safeSetItem(USERS_KEY, JSON.stringify(latestUsers));
    return { ok: true, reason: 'Password matches your account!' };
  }

  if (!u || !u.salt || !u.hash) {
    return {
      ok: false,
      reason: cloudRes?.offline
        ? 'Local password hash not found (cloud-only or guest session).'
        : 'Incorrect password.',
    };
  }
  return { ok: false, reason: 'Incorrect password.' };
}

export async function changeAccountPassword(username, currentPass, newPass) {
  const check = await verifyAccountPassword(username, currentPass);
  if (!check.ok) throw new Error(check.reason);
  const np = String(newPass || '');
  if (np.length < 6) throw new Error('New password must be at least 6 characters.');
  if (!np.trim()) throw new Error('New password cannot be only spaces.');

  const cloudRes = await cloudUpdatePassword(np);
  if (cloudRes && !cloudRes.ok && !cloudRes.offline) {
    throw new Error(cloudRes.error || 'Could not update cloud password.');
  }

  const users = readUsers();
  const cleanUser = String(username || '').trim();
  const key = cleanUser.toLowerCase();
  if (!users[key]) {
    users[key] = { username: cleanUser, displayName: cleanUser, role: 'player', created: Date.now() };
  }
  const salt = crypto.getRandomValues(new Uint32Array(2)).join('-');
  users[key].salt = salt;
  users[key].hash = await hashPass(np, salt);
  if (!safeSetItem(USERS_KEY, JSON.stringify(users))) {
    throw new Error('Could not save updated password to local storage.');
  }
}

export const HOME_BG_FX = ['squares', 'stars', 'bubbles', 'sparkles', 'off'];

export const HOME_BG_PRESETS = [
  { id: 'navy', name: 'DashBlox Navy', icon: '🌌', c1: '#0b1020', c2: '#121a33', dark: true, fx: 'squares' },
  { id: 'sky', name: 'Daylight Sky', icon: '☀️', c1: '#e0f2fe', c2: '#bae6fd', dark: false, fx: 'squares' },
  { id: 'neon', name: 'Neon Arcade Night', icon: '🕹️', c1: '#0f172a', c2: '#312e81', dark: true, fx: 'sparkles' },
  { id: 'galaxy', name: 'Galaxy Space', icon: '🌌', c1: '#090d1f', c2: '#4c1d95', dark: true, fx: 'stars' },
  { id: 'candy', name: 'Sunset Candy', icon: '🍬', c1: '#fce7f3', c2: '#fde68a', dark: false, fx: 'bubbles' },
  { id: 'jungle', name: 'Emerald Jungle', icon: '🌴', c1: '#dcfce7', c2: '#a7f3d0', dark: false, fx: 'squares' },
  { id: 'ocean', name: 'Ocean Reef', icon: '🐠', c1: '#cffafe', c2: '#93c5fd', dark: false, fx: 'bubbles' },
  { id: 'spooky', name: 'Spooky Cozy', icon: '🎃', c1: '#1e1b4b', c2: '#450a0a', dark: true, fx: 'sparkles' },
  { id: 'gold', name: 'Golden Champion', icon: '🏆', c1: '#fef3c7', c2: '#fcd34d', dark: false, fx: 'sparkles' },
  { id: 'mac1984', name: 'PearMac 1984', icon: '🍐', c1: '#ffffff', c2: '#e5e5e5', dark: false, fx: 'off' },
];

function hexLum(hex) {
  const m = /^#?([0-9a-f]{6})$/i.exec(String(hex || '').trim());
  if (!m) return 0.8;
  const n = parseInt(m[1], 16);
  const r = ((n >> 16) & 255) / 255;
  const g = ((n >> 8) & 255) / 255;
  const b = (n & 255) / 255;
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function getHomeBg(username) {
  const key = 'bv_home_bg_' + (username || 'guest');
  const def = HOME_BG_PRESETS[0];
  try {
    const raw = JSON.parse(safeGetItem(key) || 'null');
    if (raw && typeof raw === 'object') {
      const c1 = /^#[0-9a-f]{6}$/i.test(raw.c1 || '') ? raw.c1 : def.c1;
      const c2 = /^#[0-9a-f]{6}$/i.test(raw.c2 || '') ? raw.c2 : def.c2;
      const fx = HOME_BG_FX.includes(raw.fx) ? raw.fx : def.fx;
      const dark = typeof raw.dark === 'boolean' ? raw.dark : ((hexLum(c1) + hexLum(c2)) / 2 < 0.42);
      return { id: raw.id || 'custom', c1, c2, dark, fx };
    }
  } catch { /* ignore */ }
  return { ...def };
}

export function setHomeBg(username, cfg) {
  const key = 'bv_home_bg_' + (username || 'guest');
  const def = HOME_BG_PRESETS[0];
  const c1 = /^#[0-9a-f]{6}$/i.test(cfg?.c1 || '') ? cfg.c1 : def.c1;
  const c2 = /^#[0-9a-f]{6}$/i.test(cfg?.c2 || '') ? cfg.c2 : def.c2;
  const fx = HOME_BG_FX.includes(cfg?.fx) ? cfg.fx : def.fx;
  const dark = typeof cfg?.dark === 'boolean' ? cfg.dark : ((hexLum(c1) + hexLum(c2)) / 2 < 0.42);
  const next = { id: cfg?.id || 'custom', c1, c2, dark, fx };
  safeSetItem(key, JSON.stringify(next));
  return next;
}

const JUICE_KEY = 'bv_juice';

export const JUICE_PRESETS = {
  subtle: {
    id: 'subtle',
    label: 'Subtle',
    desc: 'Gentle micro-feedback with minimal camera shake and flashes.',
    multiplier: 0.45,
  },
  arcade: {
    id: 'arcade',
    label: 'Arcade',
    desc: 'Snappy spring physics, hitstop, and crisp tactile feedback.',
    multiplier: 1.0,
  },
  overdrive: {
    id: 'overdrive',
    label: 'Overdrive',
    desc: 'Maximum punch: bold FOV kicks, heavier trauma, and full-send VFX.',
    multiplier: 1.45,
  },
};

export function prefersReducedMotion() {
  try {
    return typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  } catch {
    return false;
  }
}

export function getJuiceLevel() {
  const saved = safeGetItem(JUICE_KEY);
  return JUICE_PRESETS[saved] ? saved : 'arcade';
}

export function setJuiceLevel(level) {
  const key = JUICE_PRESETS[level] ? level : 'arcade';
  safeSetItem(JUICE_KEY, key);
  return key;
}

export function getJuiceMultiplier() {
  if (prefersReducedMotion()) return 0;
  return JUICE_PRESETS[getJuiceLevel()].multiplier;
}
