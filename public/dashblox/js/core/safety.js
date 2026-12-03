// DashGuard Safety & Moderation Bot + Anti-Foul-Play Safeguards
// Shared across Global Chat, Live Plaza, Friend DMs, In-Game Social HUD, Voice Chat, and Score Submissions.

export const GUARD_BOT = {
  username: 'DashGuard',
  displayName: '🛡️ DashGuard',
  avatarColor: '#22c55e',
  role: 'mod',
};

export const COMMUNITY_RULES = [
  '1. Be respectful — no bullying, harassment, hate speech, or profanity.',
  '2. Keep personal info private — never share phone numbers, addresses, passwords, or off-site handles.',
  '3. No spam, flooding, scam links, or fake giveaway claims.',
  '4. Play fair — no score tampering, exploits, or challenge/voice spamming.',
];

const STORAGE_KEYS = {
  strikes: 'bv_safety_strikes',
  mutes: 'bv_safety_mutes',
  blocked: 'bv_blocked_users',
  incidents: 'bv_safety_incidents',
  config: 'bv_safety_config',
  modLog: 'bv_mod_log',
  users: 'bv_users',
};

const DEFAULT_CONFIG = {
  enabled: true,
  strictMode: true,
  autoMute: true,
  blockLinks: true,
  blockPii: true,
  antiSpam: true,
  antiCheat: true,
};

function safeGet(key, fallback = null) {
  try {
    if (typeof localStorage === 'undefined') return fallback;
    const raw = localStorage.getItem(key);
    return raw == null ? fallback : raw;
  } catch {
    return fallback;
  }
}

function safeSet(key, val) {
  try {
    if (typeof localStorage === 'undefined') return false;
    localStorage.setItem(key, val);
    return true;
  } catch {
    return false;
  }
}

function readJson(key, fallback) {
  try {
    const raw = safeGet(key, null);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    return parsed ?? fallback;
  } catch {
    return fallback;
  }
}

export function getSafetyConfig() {
  const saved = readJson(STORAGE_KEYS.config, {});
  return { ...DEFAULT_CONFIG, ...(saved && typeof saved === 'object' ? saved : {}) };
}

export function setSafetyConfig(patch = {}) {
  const next = { ...getSafetyConfig(), ...patch };
  safeSet(STORAGE_KEYS.config, JSON.stringify(next));
  return next;
}

// --- Text Sanitization & Evasion-Resistant Normalization ---

export function sanitizeText(input, maxLen = 240) {
  let s = String(input ?? '');
  // Remove zero-width / bidirectional override / control characters (preserve spaces/newlines collapsed)
  s = s
    .replace(/[\u200B-\u200F\u202A-\u202E\u2060-\u206F\uFEFF]/g, '')
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    // Collapse excessive Zalgo / combining diacritics (>2 consecutive marks)
    .replace(/([\u0300-\u036f\u1ab0-\u1aff\u1dc0-\u1dff]){3,}/g, '$1$1')
    .replace(/\s+/g, ' ')
    .trim();
  if (maxLen > 0 && s.length > maxLen) s = s.slice(0, maxLen).trim();
  return s;
}

export function sanitizeHexColor(color, fallback = '#00b4ff') {
  const s = String(color || '').trim();
  return /^#[0-9a-fA-F]{3,8}$/.test(s) ? s : fallback;
}

function normalizeForScan(text) {
  const leetMap = {
    '@': 'a', '4': 'a',
    '8': 'b',
    '(': 'c',
    '3': 'e',
    '6': 'g',
    '1': 'i', '!': 'i', '|': 'i',
    '0': 'o',
    '$': 's', '5': 's',
    '7': 't', '+': 't',
    '2': 'z',
  };
  let s = String(text || '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
  s = s.replace(/[@48(361!|0$57+2]/g, (ch) => leetMap[ch] || ch);
  // Collapse 3+ repeated letters (e.g. "fuuuuck" -> "fuuck")
  s = s.replace(/([a-z])\1{2,}/g, '$1$1');
  return s;
}

function compactLetters(text) {
  return normalizeForScan(text).replace(/[^a-z]/g, '');
}

// --- Detection Patterns (Tiered Severity) ---

// High-severity: slurs, severe harassment, self-harm, predatory/grooming
const HIGH_SEVERITY_PATTERNS = [
  /\b(?:nigg(?:er|a)s?|fagg?(?:ot)?s?|kike|spic|chink|wetback|tranny|retard(?:ed)?)\b/i,
  /\b(?:kys|kill\s*yourself|go\s*die|neck\s*yourself)\b/i,
  /\b(?:rape|raping|molest|pedo(?:phile)?|send\s*nudes?)\b/i,
];

// Medium-severity: explicit profanity & toxic insults
const PROFANITY_WORDS = [
  'fuck', 'fucker', 'fucking', 'shit', 'shitty', 'bitch', 'bitches',
  'asshole', 'bastard', 'dick', 'cock', 'pussy', 'cunt', 'whore', 'slut',
  'motherfucker', 'bullshit', 'dipshit', 'jackass', 'dumbass',
];
const PROFANITY_RE = new RegExp(`\\b(?:${PROFANITY_WORDS.join('|')})\\b`, 'i');
const COMPACT_PROFANITY_LIST = ['fuck', 'shit', 'bitch', 'asshole', 'cunt', 'nigger', 'faggot', 'whore', 'slut'];

// PII & Off-platform solicitation (child-safety safeguard)
const PII_PATTERNS = [
  { re: /\b(?:\+?1[-.\s]?)?\(?\d{3}\)?[-.\s]\d{3}[-.\s]\d{4}\b/, label: 'phone number' },
  { re: /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/, label: 'email address' },
  { re: /\b(?:my|your|give\s+me)\s+(?:password|passcode|login|address|home\s+address)\b/i, label: 'account/personal info' },
  { re: /\b(?:add\s+me\s+on|dm\s+me\s+on|my\s+(?:snap|snapchat|discord|insta|instagram|tiktok)\s+(?:is|:))\b/i, label: 'off-platform handle' },
];

// Scam / Phishing / External Links
const LINK_RE = /(?:https?:\/\/|www\.|\b[a-z0-9-]{2,}\.(?:com|net|org|io|gg|xyz|app|me|co|ru|tk|bit\.ly|tinyurl)\b)/i;
const SCAM_RE = /\b(?:free\s+(?:dashbitz|robux|coins|admin|mod)|account\s+generator|claim\s+free\s+coins\s+at)\b/i;

// XSS / HTML / Script Injection
const INJECTION_RE = /(?:<\s*script|javascript\s*:|on(?:error|load|click|mouseover)\s*=|<\s*iframe)/i;

// --- Rate Limiting & Anti-Spam State ---
const chatHistoryByActor = new Map();
const interactionHistory = new Map();

function getActorKey(username) {
  return String(username || 'guest').trim().toLowerCase() || 'guest';
}

// --- Mutes & Strikes ---

export function getMuteStatus(username) {
  const key = getActorKey(username);
  const mutes = readJson(STORAGE_KEYS.mutes, {});
  const entry = mutes[key];
  if (!entry || !entry.until) return { muted: false, remainingMs: 0, reason: '' };
  const remaining = entry.until - Date.now();
  if (remaining <= 0) {
    delete mutes[key];
    safeSet(STORAGE_KEYS.mutes, JSON.stringify(mutes));
    return { muted: false, remainingMs: 0, reason: '' };
  }
  return { muted: true, remainingMs: remaining, reason: entry.reason || 'Chat rules violation' };
}

export function applyMute(username, durationMs = 120000, reason = 'Automated DashGuard mute') {
  const key = getActorKey(username);
  const mutes = readJson(STORAGE_KEYS.mutes, {});
  mutes[key] = {
    until: Date.now() + Math.max(10000, Number(durationMs) || 120000),
    reason: String(reason || 'Chat rules violation').slice(0, 120),
    appliedAt: Date.now(),
  };
  safeSet(STORAGE_KEYS.mutes, JSON.stringify(mutes));
  return mutes[key];
}

export function clearMute(username) {
  const key = getActorKey(username);
  const mutes = readJson(STORAGE_KEYS.mutes, {});
  if (mutes[key]) {
    delete mutes[key];
    safeSet(STORAGE_KEYS.mutes, JSON.stringify(mutes));
  }
  const strikes = readJson(STORAGE_KEYS.strikes, {});
  if (strikes[key]) {
    delete strikes[key];
    safeSet(STORAGE_KEYS.strikes, JSON.stringify(strikes));
  }
}

export function formatDurationShort(ms) {
  const sec = Math.max(1, Math.ceil(ms / 1000));
  if (sec < 60) return `${sec}s`;
  const min = Math.ceil(sec / 60);
  return `${min}m`;
}

function recordStrike(username, reason, severity = 'medium') {
  const cfg = getSafetyConfig();
  const key = getActorKey(username);
  const strikes = readJson(STORAGE_KEYS.strikes, {});
  const now = Date.now();
  const prev = strikes[key] && (now - strikes[key].lastAt < 3600000)
    ? strikes[key]
    : { count: 0, lastAt: now };

  prev.count += severity === 'high' ? 3 : 1;
  prev.lastAt = now;
  prev.lastReason = reason;
  strikes[key] = prev;
  safeSet(STORAGE_KEYS.strikes, JSON.stringify(strikes));

  let mutedForMs = 0;
  if (cfg.autoMute && prev.count >= 3) {
    // Escalating mute: 2m -> 10m -> 30m
    const tier = prev.count - 3;
    mutedForMs = tier <= 0 ? 120000 : tier === 1 ? 600000 : 1800000;
    if (severity === 'high' && mutedForMs < 300000) mutedForMs = 300000;
    applyMute(username, mutedForMs, reason);
  }
  return { strikes: prev.count, mutedForMs };
}

// --- Local Block / Mute List ---

export function getBlockedUsers() {
  const arr = readJson(STORAGE_KEYS.blocked, []);
  return Array.isArray(arr) ? arr : [];
}

export function isUserBlocked(username) {
  const key = getActorKey(username);
  if (!key || key === 'dashguard' || key === 'system') return false;
  return getBlockedUsers().includes(key);
}

export function blockUser(username) {
  const key = getActorKey(username);
  if (!key || key === 'dashguard') return getBlockedUsers();
  const list = new Set(getBlockedUsers());
  list.add(key);
  const arr = [...list];
  safeSet(STORAGE_KEYS.blocked, JSON.stringify(arr));
  return arr;
}

export function unblockUser(username) {
  const key = getActorKey(username);
  const arr = getBlockedUsers().filter((u) => u !== key);
  safeSet(STORAGE_KEYS.blocked, JSON.stringify(arr));
  return arr;
}

// --- Incident & Report Logging ---

export function getSafetyIncidents() {
  const list = readJson(STORAGE_KEYS.incidents, []);
  return Array.isArray(list) ? list : [];
}

function appendModLog(action, target, detail = '', actor = 'DashGuard') {
  try {
    const log = readJson(STORAGE_KEYS.modLog, []);
    const arr = Array.isArray(log) ? log : [];
    arr.unshift({
      ts: Date.now(),
      actor,
      action,
      target: String(target || ''),
      detail: String(detail || '').slice(0, 140),
    });
    if (arr.length > 120) arr.length = 120;
    safeSet(STORAGE_KEYS.modLog, JSON.stringify(arr));
  } catch { /* ignore */ }
}

export function recordSafetyIncident({
  room = 'global',
  reporter = 'DashGuard',
  target = 'unknown',
  category = 'moderation',
  severity = 'medium',
  excerpt = '',
  actionTaken = 'blocked',
} = {}) {
  const entry = {
    id: `inc_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    ts: Date.now(),
    room: String(room || 'global').slice(0, 64),
    reporter: String(reporter || 'DashGuard').slice(0, 32),
    target: String(target || 'unknown').slice(0, 32),
    category: String(category || 'moderation').slice(0, 32),
    severity: ['low', 'medium', 'high'].includes(severity) ? severity : 'medium',
    excerpt: sanitizeText(excerpt, 160),
    actionTaken: String(actionTaken || 'blocked').slice(0, 64),
    status: 'open',
    resolvedBy: null,
  };
  const list = getSafetyIncidents();
  list.unshift(entry);
  if (list.length > 150) list.length = 150;
  safeSet(STORAGE_KEYS.incidents, JSON.stringify(list));
  appendModLog(`BOT_${category.toUpperCase()}`, entry.target, `${entry.actionTaken}: ${entry.excerpt.slice(0, 60)}`, entry.reporter);
  return entry;
}

export function updateSafetyIncidentStatus(id, status = 'resolved', resolvedBy = 'Admin') {
  const list = getSafetyIncidents();
  const idx = list.findIndex((i) => i.id === id);
  if (idx === -1) return null;
  list[idx].status = status;
  list[idx].resolvedBy = resolvedBy;
  list[idx].resolvedAt = Date.now();
  safeSet(STORAGE_KEYS.incidents, JSON.stringify(list));
  return list[idx];
}

// --- Core Message Inspection ---

/**
 * Inspects an outgoing (or incoming) chat/DM message for foul play, profanity, PII, scams, XSS, and spam.
 * @param {string} rawText
 * @param {object} opts { username, role, room, isIncoming, maxLen }
 */
export function inspectMessage(rawText, opts = {}) {
  const cfg = getSafetyConfig();
  const maxLen = opts.maxLen || 240;
  const cleanText = sanitizeText(rawText, maxLen);

  if (!cleanText) {
    return { allowed: false, action: 'block', cleanText: '', reason: 'Empty message', category: 'empty', severity: 'low', botNotice: null };
  }

  const username = opts.username || 'Player';
  const role = String(opts.role || 'player').toLowerCase();
  const isStaff = role === 'owner' || role === 'admin' || role === 'mod';
  const isIncoming = !!opts.isIncoming;

  // 0. Check if local user is banned or currently muted (outgoing only)
  if (!isIncoming) {
    const mute = getMuteStatus(username);
    if (mute.muted) {
      return {
        allowed: false,
        action: 'block',
        cleanText: '',
        reason: `Muted (${mute.reason})`,
        category: 'muted',
        severity: 'medium',
        botNotice: `🛡️ DashGuard: You are temporarily muted for ${formatDurationShort(mute.remainingMs)} (${mute.reason}).`,
      };
    }
  }

  if (!cfg.enabled) {
    return { allowed: true, action: 'allow', cleanText, reason: null, category: null, severity: 'low', botNotice: null };
  }

  // 1. XSS / Script Injection
  if (INJECTION_RE.test(cleanText)) {
    if (!isIncoming) {
      const st = recordStrike(username, 'Unsafe script/HTML content', 'high');
      recordSafetyIncident({ room: opts.room, target: username, category: 'injection', severity: 'high', excerpt: cleanText, actionTaken: st.mutedForMs ? 'auto_muted' : 'blocked' });
    }
    return {
      allowed: false,
      action: 'block',
      cleanText: '',
      reason: 'Unsafe script/HTML content',
      category: 'injection',
      severity: 'high',
      botNotice: '🛡️ DashGuard: Message blocked (unsafe script/HTML content is not allowed).',
    };
  }

  const normalized = normalizeForScan(cleanText);
  const compact = compactLetters(cleanText);

  // 2. High-severity slurs / threats / self-harm
  for (const re of HIGH_SEVERITY_PATTERNS) {
    if (re.test(normalized) || re.test(cleanText)) {
      if (!isIncoming) {
        const st = recordStrike(username, 'Severe harassment / hate speech', 'high');
        recordSafetyIncident({ room: opts.room, target: username, category: 'harassment', severity: 'high', excerpt: cleanText, actionTaken: st.mutedForMs ? 'auto_muted' : 'blocked' });
        return {
          allowed: false,
          action: 'block',
          cleanText: '',
          reason: 'Severe harassment / hate speech',
          category: 'harassment',
          severity: 'high',
          botNotice: st.mutedForMs
            ? `🛡️ DashGuard: Message blocked and you have been muted for ${formatDurationShort(st.mutedForMs)} for severe rule violations.`
            : '🛡️ DashGuard: Message blocked. Hate speech, slurs, and threats are strictly prohibited.',
        };
      }
      return { allowed: false, action: 'block', cleanText: '', reason: 'Severe harassment', category: 'harassment', severity: 'high', botNotice: null };
    }
  }

  // 3. Profanity check (boundary + obfuscated compact check)
  const hasBoundaryProfanity = PROFANITY_RE.test(normalized) || PROFANITY_RE.test(cleanText);
  const hasCompactProfanity = cfg.strictMode && COMPACT_PROFANITY_LIST.some((w) => compact.includes(w));
  if (hasBoundaryProfanity || hasCompactProfanity) {
    if (!isIncoming) {
      const st = recordStrike(username, 'Inappropriate language', 'medium');
      recordSafetyIncident({ room: opts.room, target: username, category: 'profanity', severity: 'medium', excerpt: cleanText, actionTaken: st.mutedForMs ? 'auto_muted' : 'blocked' });
      return {
        allowed: false,
        action: 'block',
        cleanText: '',
        reason: 'Inappropriate language',
        category: 'profanity',
        severity: 'medium',
        botNotice: st.mutedForMs
          ? `🛡️ DashGuard: Inappropriate language is not allowed. You have been auto-muted for ${formatDurationShort(st.mutedForMs)}.`
          : `🛡️ DashGuard: Please keep chat friendly! Warning ${st.strikes}/3 before auto-mute.`,
      };
    }
    return {
      allowed: true,
      action: 'mask',
      cleanText: '**** [filtered by DashGuard]',
      reason: 'Inappropriate language',
      category: 'profanity',
      severity: 'medium',
      botNotice: null,
    };
  }

  // 4. PII / Child Safety Protection
  if (cfg.blockPii && !isStaff) {
    for (const { re, label } of PII_PATTERNS) {
      if (re.test(cleanText)) {
        if (!isIncoming) {
          const st = recordStrike(username, `Sharing ${label}`, 'medium');
          recordSafetyIncident({ room: opts.room, target: username, category: 'pii', severity: 'high', excerpt: `[redacted ${label}]`, actionTaken: 'blocked' });
          return {
            allowed: false,
            action: 'block',
            cleanText: '',
            reason: `Personal info (${label})`,
            category: 'pii',
            severity: 'high',
            botNotice: `🛡️ DashGuard: For your safety, sharing ${label} is blocked in DashBlox chat.`,
          };
        }
        return { allowed: false, action: 'block', cleanText: '', reason: `Personal info (${label})`, category: 'pii', severity: 'high', botNotice: null };
      }
    }
  }

  // 5. Scam / External Links
  if (cfg.blockLinks && !isStaff) {
    if (SCAM_RE.test(normalized) || LINK_RE.test(cleanText)) {
      if (!isIncoming) {
        const st = recordStrike(username, 'External link or scam pattern', 'medium');
        recordSafetyIncident({ room: opts.room, target: username, category: 'scam_link', severity: 'medium', excerpt: cleanText, actionTaken: st.mutedForMs ? 'auto_muted' : 'blocked' });
        return {
          allowed: false,
          action: 'block',
          cleanText: '',
          reason: 'External links & scam messages are blocked',
          category: 'scam_link',
          severity: 'medium',
          botNotice: st.mutedForMs
            ? `🛡️ DashGuard: Links/scams are not allowed. Auto-muted for ${formatDurationShort(st.mutedForMs)}.`
            : `🛡️ DashGuard: External links & free-coin scams are blocked. Warning ${st.strikes}/3.`,
        };
      }
      return { allowed: false, action: 'block', cleanText: '', reason: 'External link blocked', category: 'scam_link', severity: 'medium', botNotice: null };
    }
  }

  // 6. Anti-Spam & Flooding (outgoing only)
  if (cfg.antiSpam && !isIncoming && !isStaff) {
    // Character flood (12+ identical chars)
    if (/(.)\1{11,}/.test(cleanText)) {
      return {
        allowed: false,
        action: 'block',
        cleanText: '',
        reason: 'Character flooding',
        category: 'spam',
        severity: 'low',
        botNotice: '🛡️ DashGuard: Please avoid spamming repeated characters.',
      };
    }

    const key = getActorKey(username);
    const now = Date.now();
    const hist = (chatHistoryByActor.get(key) || []).filter((e) => now - e.ts < 10000);

    // Rapid burst check (< 700ms or >= 5 msgs in 10s)
    const last = hist[hist.length - 1];
    if (last && now - last.ts < 700) {
      return {
        allowed: false,
        action: 'block',
        cleanText: '',
        reason: 'Sending too fast',
        category: 'spam',
        severity: 'low',
        botNotice: '🛡️ DashGuard: Slow down a bit — wait a moment between messages.',
      };
    }
    if (hist.length >= 5) {
      const st = recordStrike(username, 'Chat flooding', 'low');
      recordSafetyIncident({ room: opts.room, target: username, category: 'spam', severity: 'low', excerpt: cleanText, actionTaken: st.mutedForMs ? 'auto_muted' : 'rate_limited' });
      return {
        allowed: false,
        action: 'block',
        cleanText: '',
        reason: 'Rate limit exceeded',
        category: 'spam',
        severity: 'low',
        botNotice: st.mutedForMs
          ? `🛡️ DashGuard: Too much spam! Auto-muted for ${formatDurationShort(st.mutedForMs)}.`
          : '🛡️ DashGuard: You are sending messages too fast. Please wait a few seconds.',
      };
    }

    // Duplicate message check (same normalized text 2+ times in 10s)
    const dupCount = hist.filter((e) => e.norm === normalized).length;
    if (dupCount >= 2) {
      return {
        allowed: false,
        action: 'block',
        cleanText: '',
        reason: 'Duplicate message spam',
        category: 'spam',
        severity: 'low',
        botNotice: '🛡️ DashGuard: Please do not repeat the same message over and over.',
      };
    }

    hist.push({ ts: now, norm: normalized });
    chatHistoryByActor.set(key, hist);
  }

  // 7. Excessive ALL-CAPS shouting -> gently normalize instead of blocking
  let finalText = cleanText;
  const letters = finalText.replace(/[^A-Za-z]/g, '');
  if (letters.length >= 14 && letters === letters.toUpperCase()) {
    finalText = finalText[0].toUpperCase() + finalText.slice(1).toLowerCase();
  }

  return { allowed: true, action: 'allow', cleanText: finalText, reason: null, category: null, severity: 'low', botNotice: null };
}

// --- Incoming Payload Sanitization (Defense in Depth) ---

export function sanitizeIncomingChat(payload, opts = {}) {
  if (!payload || typeof payload !== 'object') return null;
  const rawUser = payload.rawUsername || payload.username || payload.from || '';
  if (isUserBlocked(rawUser)) return null;

  // Check local ban cache if available
  const users = readJson(STORAGE_KEYS.users, {});
  const uRec = users[getActorKey(rawUser)];
  if (uRec?.banned) return null;

  const rawText = payload.text ?? payload.message ?? '';
  const check = inspectMessage(rawText, {
    username: rawUser,
    role: payload.role || 'player',
    room: opts.room || 'global',
    isIncoming: true,
    maxLen: opts.maxLen || 240,
  });

  if (!check.allowed) return null;

  const safeColor = sanitizeHexColor(payload.avatar_color || payload.avatarColor || payload.color, '#00b4ff');
  const safeDisplay = sanitizeText(payload.display_name || payload.displayName || payload.fromDisplay || rawUser || 'Player', 32) || 'Player';
  const safeUser = sanitizeText(rawUser || safeDisplay, 32) || 'Player';

  return {
    ...payload,
    username: safeUser,
    displayName: safeDisplay,
    display_name: safeDisplay,
    avatarColor: safeColor,
    avatar_color: safeColor,
    color: safeColor,
    text: check.cleanText,
    message: check.cleanText,
    moderated: check.action === 'mask',
  };
}

// --- Interaction & Foul Play Rate Limiting ---

const INTERACTION_LIMITS = {
  wave: { windowMs: 10000, max: 3, label: 'waves' },
  challenge: { windowMs: 20000, max: 2, label: 'challenges' },
  emote: { windowMs: 5000, max: 5, label: 'emotes' },
  voice_join: { windowMs: 15000, max: 3, label: 'voice toggles' },
  dm: { windowMs: 10000, max: 6, label: 'direct messages' },
  report: { windowMs: 30000, max: 3, label: 'reports' },
};

export function checkInteractionRate(actor, kind = 'emote') {
  const cfg = getSafetyConfig();
  if (!cfg.enabled || !cfg.antiSpam) return { allowed: true, retryAfterMs: 0, reason: null };

  const rule = INTERACTION_LIMITS[kind] || { windowMs: 10000, max: 6, label: 'actions' };
  const key = `${getActorKey(actor)}:${kind}`;
  const now = Date.now();
  const list = (interactionHistory.get(key) || []).filter((ts) => now - ts < rule.windowMs);

  if (list.length >= rule.max) {
    const retryAfterMs = Math.max(500, rule.windowMs - (now - list[0]));
    return {
      allowed: false,
      retryAfterMs,
      reason: `Please wait ${formatDurationShort(retryAfterMs)} before sending more ${rule.label}.`,
    };
  }

  list.push(now);
  interactionHistory.set(key, list);
  return { allowed: true, retryAfterMs: 0, reason: null };
}

// --- Anti-Cheat / Score & Time Sanity Safeguards ---

const TIMED_MODES_MIN_SEC = {
  obby: 3.0,
  race: 4.0,
};

export function validateScoreSubmission(mode, score, bestTime = null, username = 'Player') {
  const cfg = getSafetyConfig();
  if (!cfg.enabled || !cfg.antiCheat) return { valid: true, reason: null };

  const cleanMode = String(mode || '').trim().toLowerCase();
  const numScore = Number(score);
  if (!Number.isFinite(numScore) || numScore < 0 || numScore > 10000000) {
    recordSafetyIncident({
      room: `mode:${cleanMode}`,
      target: username,
      category: 'anti_cheat',
      severity: 'high',
      excerpt: `Invalid score=${score} in ${cleanMode}`,
      actionTaken: 'rejected',
    });
    return { valid: false, reason: 'Score out of valid bounds' };
  }

  if (bestTime !== null && bestTime !== undefined) {
    const t = Number(bestTime);
    const minSec = TIMED_MODES_MIN_SEC[cleanMode] ?? 0.5;
    if (!Number.isFinite(t) || t < minSec || t > 86400) {
      recordSafetyIncident({
        room: `mode:${cleanMode}`,
        target: username,
        category: 'anti_cheat',
        severity: 'high',
        excerpt: `Implausible time=${bestTime}s in ${cleanMode}`,
        actionTaken: 'rejected',
      });
      return { valid: false, reason: 'Completion time failed anti-cheat check' };
    }
  }

  return { valid: true, reason: null };
}
