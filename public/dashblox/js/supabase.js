// Supabase client, cloud profile sync, and Realtime multiplayer rooms for DashBlox.
import {
  inspectMessage,
  sanitizeIncomingChat,
  checkInteractionRate,
  validateScoreSubmission,
  isUserBlocked,
  recordSafetyIncident,
} from './core/safety.js';

export const SUPABASE_URL = 'https://tiskxfuqdukvkypwbxwb.supabase.co';
export const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_32FflvMOyNPT0GUf3Q73SA_feGgoBxm';

const SUPABASE_CDN_URL = 'https://esm.sh/@supabase/supabase-js@2.49.1';
const CLIENT_LOAD_TIMEOUT_MS = 5000;
const VALID_ROLES = new Set(['owner', 'admin', 'mod', 'player']);
const PROFILE_DIRECT_SYNC_ALLOWLIST = [
  'display_name',
  'avatar',
  'equipped',
  'tokens',
  'outfits',
  'challenges',
  'best_time',
];

let _clientPromise = null;
let _realClient = null;
let _offlineMode = false;

function isNavigatorOffline() {
  return typeof navigator !== 'undefined' && navigator.onLine === false;
}

function isOfflineErrorMessage(msg) {
  return /offline mode|failed to fetch|networkerror|load failed|timed out|abort/i.test(String(msg || ''));
}

function createOfflineQueryBuilder() {
  const result = { data: null, error: { message: 'Offline mode' } };
  const builder = {
    select: () => builder,
    insert: () => builder,
    upsert: () => builder,
    update: () => builder,
    delete: () => builder,
    eq: () => builder,
    neq: () => builder,
    is: () => builder,
    not: () => builder,
    order: () => builder,
    limit: () => builder,
    single: () => builder,
    maybeSingle: () => builder,
    then: (onFulfilled, onRejected) => Promise.resolve(result).then(onFulfilled, onRejected),
    catch: (onRejected) => Promise.resolve(result).catch(onRejected),
    finally: (onFinally) => Promise.resolve(result).finally(onFinally),
  };
  return builder;
}

function createOfflineChannelStub() {
  const ch = {
    _isOfflineStub: true,
    on: () => ch,
    subscribe: (cb) => {
      try { cb?.('CLOSED'); } catch { /* ignore */ }
      return ch;
    },
    presenceState: () => ({}),
    track: async () => 'ok',
    send: async () => 'ok',
  };
  return ch;
}

function createOfflineSupabaseStub() {
  return {
    _isOfflineStub: true,
    auth: {
      getSession: async () => ({ data: { session: null }, error: null }),
      signUp: async () => ({ data: { user: null, session: null }, error: { message: 'Offline mode' } }),
      signInWithPassword: async () => ({ data: { user: null, session: null }, error: { message: 'Offline mode' } }),
      signOut: async () => ({ error: null }),
      updateUser: async () => ({ data: { user: null }, error: { message: 'Offline mode' } }),
    },
    rpc: async () => ({ data: null, error: { message: 'Offline mode' } }),
    from: () => createOfflineQueryBuilder(),
    channel: () => createOfflineChannelStub(),
    removeChannel: () => {},
  };
}

const OFFLINE_STUB = createOfflineSupabaseStub();

async function loadRealSupabaseClient() {
  if (_realClient) return _realClient;
  if (_offlineMode || isNavigatorOffline()) {
    _offlineMode = true;
    return OFFLINE_STUB;
  }
  if (!_clientPromise) {
    _clientPromise = (async () => {
      let timer = null;
      try {
        const timeoutPromise = new Promise((_, reject) => {
          timer = setTimeout(() => reject(new Error('Supabase CDN load timed out')), CLIENT_LOAD_TIMEOUT_MS);
          timer?.unref?.();
        });
        const mod = await Promise.race([
          import(SUPABASE_CDN_URL),
          timeoutPromise,
        ]);
        if (!mod || typeof mod.createClient !== 'function') {
          throw new Error('Invalid Supabase module');
        }
        _realClient = mod.createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
          auth: {
            persistSession: true,
            autoRefreshToken: true,
            detectSessionInUrl: false,
          },
        });
        _offlineMode = false;
        return _realClient;
      } catch {
        _offlineMode = true;
        return OFFLINE_STUB;
      } finally {
        if (timer) clearTimeout(timer);
      }
    })();
  }
  return _clientPromise;
}

export function isSupabaseOffline() {
  return _offlineMode || isNavigatorOffline();
}

function createDeferredQueryBuilder(table) {
  const ops = [];
  const builder = {};
  for (const method of [
    'select', 'insert', 'upsert', 'update', 'delete',
    'eq', 'neq', 'is', 'not', 'order', 'limit', 'single', 'maybeSingle',
  ]) {
    builder[method] = (...args) => {
      ops.push([method, args]);
      return builder;
    };
  }
  async function exec() {
    const client = await loadRealSupabaseClient();
    let q = client.from(table);
    for (const [method, args] of ops) {
      q = q[method](...args);
    }
    return q;
  }
  builder.then = (onFulfilled, onRejected) => exec().then(onFulfilled, onRejected);
  builder.catch = (onRejected) => exec().catch(onRejected);
  builder.finally = (onFinally) => exec().finally(onFinally);
  return builder;
}

function createDeferredChannel(name, opts) {
  const listeners = [];
  let _removed = false;
  let _realCh = null;
  let _subscribedCb = null;

  const wrapper = {
    _removed: false,
    _realCh: null,
    on(type, filter, cb) {
      listeners.push([type, filter, cb]);
      if (_realCh) _realCh.on(type, filter, cb);
      return wrapper;
    },
    subscribe(cb) {
      _subscribedCb = cb;
      loadRealSupabaseClient().then((client) => {
        if (_removed || wrapper._removed) return;
        if (!client || client._isOfflineStub) {
          try { _subscribedCb?.('CLOSED'); } catch { /* ignore */ }
          return;
        }
        const ch = client.channel(name, opts);
        _realCh = ch;
        wrapper._realCh = ch;
        for (const [type, filter, lcb] of listeners) {
          ch.on(type, filter, lcb);
        }
        ch.subscribe((status, err) => {
          if (_removed || wrapper._removed) return;
          _subscribedCb?.(status, err);
        });
      }).catch(() => {
        if (!_removed && !wrapper._removed) {
          try { _subscribedCb?.('CLOSED'); } catch { /* ignore */ }
        }
      });
      return wrapper;
    },
    presenceState() {
      return _realCh ? _realCh.presenceState() : {};
    },
    async track(meta) {
      if (!_realCh) return 'ok';
      return _realCh.track(meta);
    },
    async send(msg) {
      if (!_realCh) return 'ok';
      return _realCh.send(msg);
    },
  };
  return wrapper;
}

export const supabase = {
  auth: {
    getSession: async () => (await loadRealSupabaseClient()).auth.getSession(),
    signUp: async (creds) => (await loadRealSupabaseClient()).auth.signUp(creds),
    signInWithPassword: async (creds) => (await loadRealSupabaseClient()).auth.signInWithPassword(creds),
    signOut: async () => (await loadRealSupabaseClient()).auth.signOut(),
    updateUser: async (attrs) => (await loadRealSupabaseClient()).auth.updateUser(attrs),
  },
  rpc: async (name, params) => (await loadRealSupabaseClient()).rpc(name, params),
  from: (table) => createDeferredQueryBuilder(table),
  channel: (name, opts) => createDeferredChannel(name, opts),
  removeChannel: (ch) => {
    if (!ch) return;
    ch._removed = true;
    if (ch._realCh && _realClient) {
      try { _realClient.removeChannel(ch._realCh); } catch { /* ignore */ }
    } else if (_realClient && !ch._isOfflineStub && !('_realCh' in ch)) {
      try { _realClient.removeChannel(ch); } catch { /* ignore */ }
    }
  },
};

const toEmail = username => `${String(username || '').trim().toLowerCase()}@dashblox.app`;

function sanitizeRoomId(roomId, fallback = 'lobby') {
  const clean = String(roomId || '').replace(/[^A-Za-z0-9_:#-]/g, '').slice(0, 64);
  return clean || fallback;
}

function sanitizeMode(mode) {
  const clean = String(mode || '').trim().toLowerCase().replace(/[^a-z0-9_-]/g, '').slice(0, 32);
  return clean || null;
}

function normalizeRole(role) {
  const clean = String(role || '').trim().toLowerCase();
  return VALID_ROLES.has(clean) ? clean : 'player';
}

async function upsertCloudProfile(userId, username, initialProfile = {}, ignoreDuplicates = false) {
  try {
    const cleanUsername = String(username || '').trim().slice(0, 20);
    if (!userId || !cleanUsername) return { ok: false, error: 'Invalid profile' };
    const { error } = await supabase.from('profiles').upsert({
      id: userId,
      username: cleanUsername,
      display_name: String(initialProfile.displayName || cleanUsername).trim().slice(0, 32),
      avatar: {
        avatarColor: initialProfile.avatarColor,
        skinTone: initialProfile.skinTone,
        pantsColor: initialProfile.pantsColor,
        hairStyle: initialProfile.hairStyle,
        hairColor: initialProfile.hairColor,
        faceStyle: initialProfile.faceStyle,
        eyeColor: initialProfile.eyeColor,
        shoeColor: initialProfile.shoeColor,
      },
      coins: 0,
      upgrades: {},
      owned_items: [],
      equipped: initialProfile.equipped ?? {},
      tokens: initialProfile.tokens ?? {},
      outfits: Array.isArray(initialProfile.outfits) ? initialProfile.outfits : [],
      challenges: initialProfile.challenges ?? {},
      referral_code: cleanUsername,
      updated_at: new Date().toISOString(),
    }, { onConflict: 'id', ignoreDuplicates });
    return { ok: !error, error: error?.message };
  } catch (err) {
    return { ok: false, offline: true, error: err?.message || 'Network error' };
  }
}

export async function ensureCloudProfile(username, initialProfile = {}) {
  try {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session?.user) return null;
    const existing = await fetchCloudProfile();
    if (existing) return existing;
    await upsertCloudProfile(session.user.id, username, initialProfile, true);
    return fetchCloudProfile();
  } catch {
    return null;
  }
}

export async function cloudSignUp(username, password, initialProfile) {
  try {
    const { data, error } = await supabase.auth.signUp({
      email: toEmail(username),
      password,
      options: { data: { username } },
    });
    if (error) {
      return { ok: false, offline: isOfflineErrorMessage(error.message), error: error.message };
    }
    if (data.user && data.session) {
      await upsertCloudProfile(data.user.id, username, initialProfile, true);
    }
    return { ok: true, user: data.user, session: data.session };
  } catch (err) {
    return { ok: false, offline: true, error: err?.message || 'Network error' };
  }
}

export async function cloudSignIn(username, password) {
  try {
    const { data, error } = await supabase.auth.signInWithPassword({
      email: toEmail(username),
      password,
    });
    if (error) {
      return { ok: false, offline: isOfflineErrorMessage(error.message), error: error.message };
    }
    return { ok: true, user: data.user, session: data.session };
  } catch (err) {
    return { ok: false, offline: true, error: err?.message || 'Network error' };
  }
}

export async function cloudSignOut() {
  if (syncTimer) {
    clearTimeout(syncTimer);
    syncTimer = null;
  }
  pendingPatch = {};
  if (worldSyncTimer) {
    clearTimeout(worldSyncTimer);
    worldSyncTimer = null;
  }
  pendingBlocks = null;
  try {
    await supabase.auth.signOut();
  } catch {
    // Ignore network errors on sign out
  }
}

export async function cloudUpdatePassword(newPassword) {
  try {
    if (isSupabaseOffline()) return { ok: false, offline: true, error: 'Offline mode' };
    const { data: { session } } = await supabase.auth.getSession();
    if (!session?.user) return { ok: false, offline: true, error: 'Not signed in to cloud' };
    const { error } = await supabase.auth.updateUser({ password: String(newPassword || '') });
    if (error) {
      return { ok: false, offline: isOfflineErrorMessage(error.message), error: error.message };
    }
    return { ok: true };
  } catch (err) {
    return { ok: false, offline: true, error: err?.message || 'Network error' };
  }
}

export async function fetchCloudProfile() {
  try {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session?.user) return null;
    const { data, error } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', session.user.id)
      .maybeSingle();
    if (error) return null;
    return data;
  } catch {
    return null;
  }
}

let syncTimer = null;
let pendingPatch = {};

async function flushCloudProfileSync() {
  if (syncTimer) {
    clearTimeout(syncTimer);
    syncTimer = null;
  }
  if (!Object.keys(pendingPatch).length) return;
  const rawPayload = { ...pendingPatch };
  pendingPatch = {};

  const payload = {};
  for (const key of PROFILE_DIRECT_SYNC_ALLOWLIST) {
    if (key in rawPayload && rawPayload[key] !== undefined) {
      payload[key] = rawPayload[key];
    }
  }
  if (!Object.keys(payload).length) return;

  try {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session?.user) return;
    const { error } = await supabase
      .from('profiles')
      .update({ ...payload, updated_at: new Date().toISOString() })
      .eq('id', session.user.id);
    if (error) {
      // Non-fatal: server trigger or offline state prevented direct sync
    }
  } catch {
    // Offline / unauthenticated fallback is localStorage
  }
}

export function queueCloudProfileSync(patch) {
  if (!patch || typeof patch !== 'object') return;
  let added = false;
  for (const key of PROFILE_DIRECT_SYNC_ALLOWLIST) {
    if (key in patch && patch[key] !== undefined) {
      pendingPatch[key] = patch[key];
      added = true;
    }
  }
  if (!added) return;
  if (syncTimer) clearTimeout(syncTimer);
  syncTimer = setTimeout(flushCloudProfileSync, 600);
}

let bcCounter = 0;
function createLocalBroadcastAdapter(channelName, clientId, onEvent) {
  if (typeof BroadcastChannel === 'undefined') return null;
  let bc = null;
  try {
    bc = new BroadcastChannel(`dashblox:${channelName}`);
  } catch {
    return null;
  }
  const peers = new Map();
  let localMeta = null;

  function syncPeers() {
    const now = Date.now();
    for (const [k, v] of peers) {
      if (now - v._ts > 12000) peers.delete(k);
    }
    onEvent('presence_sync', [...peers.values()]);
  }

  bc.onmessage = (ev) => {
    try {
      const msg = ev.data;
      if (!msg || msg.clientId === clientId) return;
      if (msg.type === 'presence_join' || msg.type === 'presence_heartbeat') {
        peers.set(msg.clientId, { ...msg.meta, clientId: msg.clientId, _ts: Date.now() });
        if (msg.type === 'presence_join' && localMeta) {
          try { bc.postMessage({ type: 'presence_heartbeat', clientId, meta: localMeta }); } catch { /* ignore */ }
        }
        syncPeers();
      } else if (msg.type === 'presence_leave') {
        peers.delete(msg.clientId);
        syncPeers();
      } else if (msg.type === 'broadcast') {
        onEvent(msg.event, msg.payload);
      }
    } catch { /* ignore malformed cross-tab message */ }
  };

  const hb = setInterval(() => {
    if (localMeta) {
      try { bc.postMessage({ type: 'presence_heartbeat', clientId, meta: localMeta }); } catch { /* ignore */ }
    }
    syncPeers();
  }, 4000);
  hb?.unref?.();

  const onPageHide = () => {
    try { bc.postMessage({ type: 'presence_leave', clientId }); } catch { /* ignore */ }
  };
  if (typeof window !== 'undefined') {
    window.addEventListener('pagehide', onPageHide);
  }

  return {
    track(meta) {
      localMeta = meta;
      try { bc.postMessage({ type: 'presence_join', clientId, meta }); } catch { /* ignore */ }
    },
    send(event, payload) {
      try { bc.postMessage({ type: 'broadcast', clientId, event, payload }); } catch { /* ignore */ }
    },
    close() {
      clearInterval(hb);
      if (typeof window !== 'undefined') {
        window.removeEventListener('pagehide', onPageHide);
      }
      try {
        bc.postMessage({ type: 'presence_leave', clientId });
        bc.close();
      } catch { /* ignore */ }
    },
  };
}

const MAX_ROOM_PEERS = 64;

/**
 * Joins a Supabase Realtime room for live player positions, presence, chat, and block edits.
 * Includes local BroadcastChannel cross-tab mesh so multi-window play works even at 0ms latency.
 */
export function joinWorldRoom(roomId, localPlayer = {}, handlers = {}) {
  const safeRoomId = sanitizeRoomId(roomId, 'dashblox-global');
  const playerName = String(localPlayer?.username || 'Guest').trim().slice(0, 24) || 'Guest';
  const displayName = String(localPlayer?.displayName || playerName).trim().slice(0, 32) || playerName;
  const clientId = `${playerName}-${(++bcCounter).toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  let supaPlayers = [];
  let localPlayers = [];
  let left = false;
  let channel = null;
  let reconnectTimer = null;
  let reconnectAttempt = 0;
  let lastMoveSentAt = 0;
  let lastCursorSentAt = 0;
  let lastChatSentAt = 0;

  function emitMergedPresence() {
    if (left) return;
    const byId = new Map();
    for (const p of localPlayers) if (p.clientId && p.clientId !== clientId) byId.set(p.clientId, p);
    for (const p of supaPlayers) if (p.clientId && p.clientId !== clientId) byId.set(p.clientId, p);
    handlers.onPresenceSync?.([...byId.values()].slice(0, MAX_ROOM_PEERS));
  }

  let currentTracked = {
    username: playerName,
    displayName,
    avatar: localPlayer?.avatar || {},
    coins: localPlayer?.coins ?? 0,
    stage: localPlayer?.stage ?? 0,
    score: localPlayer?.score ?? 0,
  };

  const localBc = createLocalBroadcastAdapter(`world:${safeRoomId}`, clientId, (evt, payload) => {
    if (left) return;
    if (evt === 'presence_sync') {
      localPlayers = payload;
      emitMergedPresence();
    } else if (evt === 'move') handlers.onMove?.(payload);
    else if (evt === 'cursor') handlers.onCursor?.(payload);
    else if (evt === 'chat') {
      const safe = sanitizeIncomingChat(payload, { room: safeRoomId });
      if (safe) handlers.onChat?.(safe);
    }
    else if (evt === 'block') handlers.onBlock?.(payload);
    else if (evt === 'game_event') {
      if (!isUserBlocked(payload?.username)) handlers.onEvent?.(payload);
    }
    else if (evt === 'emote') {
      if (!isUserBlocked(payload?.username)) handlers.onEmote?.(payload);
    }
  });
  localBc?.track(currentTracked);

  function connectChannel() {
    if (left || isSupabaseOffline()) return;
    if (channel) {
      try { supabase.removeChannel(channel); } catch { /* ignore */ }
    }
    const ch = supabase.channel(`world:${safeRoomId}`, {
      config: {
        broadcast: { self: false },
        presence: { key: clientId },
      },
    });
    channel = ch;

    ch
      .on('presence', { event: 'sync' }, () => {
        if (left || channel !== ch) return;
        const state = ch.presenceState();
        const players = [];
        for (const [key, metas] of Object.entries(state)) {
          if (key === clientId || !metas.length) continue;
          players.push({ clientId: key, ...metas[0] });
          if (players.length >= MAX_ROOM_PEERS) break;
        }
        supaPlayers = players;
        emitMergedPresence();
      })
      .on('broadcast', { event: 'move' }, ({ payload }) => {
        if (!left && payload?.clientId && payload.clientId !== clientId) {
          handlers.onMove?.(payload);
        }
      })
      .on('broadcast', { event: 'cursor' }, ({ payload }) => {
        if (!left && payload?.clientId && payload.clientId !== clientId) {
          handlers.onCursor?.(payload);
        }
      })
      .on('broadcast', { event: 'chat' }, ({ payload }) => {
        if (!left && payload?.clientId && payload.clientId !== clientId) {
          const safe = sanitizeIncomingChat(payload, { room: safeRoomId });
          if (safe) handlers.onChat?.(safe);
        }
      })
      .on('broadcast', { event: 'block' }, ({ payload }) => {
        if (!left && payload?.clientId && payload.clientId !== clientId) {
          handlers.onBlock?.(payload);
        }
      })
      .on('broadcast', { event: 'game_event' }, ({ payload }) => {
        if (!left && payload?.clientId && payload.clientId !== clientId && !isUserBlocked(payload?.username)) {
          handlers.onEvent?.(payload);
        }
      })
      .on('broadcast', { event: 'emote' }, ({ payload }) => {
        if (!left && payload?.clientId && payload.clientId !== clientId && !isUserBlocked(payload?.username)) {
          handlers.onEmote?.(payload);
        }
      })
      .subscribe(async (status) => {
        if (left || channel !== ch) return;
        if (status === 'SUBSCRIBED') {
          reconnectAttempt = 0;
          try { await ch.track(currentTracked); } catch { /* ignore */ }
          if (!left) handlers.onConnected?.(clientId);
        } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
          handlers.onError?.(status);
          if (!reconnectTimer && !isSupabaseOffline() && reconnectAttempt < 5) {
            const delay = Math.min(24000, 1500 * Math.pow(2, reconnectAttempt++));
            reconnectTimer = setTimeout(() => {
              reconnectTimer = null;
              connectChannel();
            }, delay);
          }
        } else if (status === 'CLOSED') {
          handlers.onDisconnect?.(status);
        }
      });
  }

  connectChannel();

  function safeSend(event, payload) {
    if (left || !channel || isSupabaseOffline()) return;
    try {
      channel.send({ type: 'broadcast', event, payload });
    } catch { /* offline fallback */ }
  }

  return {
    clientId,
    sendMove(pos, yaw, anim, speed, stage, coins) {
      if (left) return;
      const now = Date.now();
      if (now - lastMoveSentAt < 33) return;
      lastMoveSentAt = now;
      const payload = typeof pos === 'object' && !Array.isArray(pos) && pos !== null && ('dist' in pos || 'lap' in pos || 'pos' in pos)
        ? { clientId, username: playerName, displayName, ...pos }
        : { clientId, username: playerName, displayName, pos, yaw, anim, speed, stage, coins };
      localBc?.send('move', payload);
      safeSend('move', payload);
    },
    sendChat(text) {
      if (left) return { ok: false };
      const now = Date.now();
      if (now - lastChatSentAt < 250) return { ok: false };
      const rawText = typeof text === 'object' && text !== null ? text.text : text;
      const senderRole = normalizeRole(localPlayer?.role || localPlayer?.avatar?.role || getLocalSessionMeta()?.role);
      const check = inspectMessage(rawText, {
        username: playerName,
        role: senderRole,
        room: safeRoomId,
        maxLen: 200,
      });
      if (!check.allowed) {
        if (check.botNotice) handlers.onBotNotice?.(check.botNotice, check);
        return { ok: false, botNotice: check.botNotice, reason: check.reason };
      }
      const clean = check.cleanText;
      lastChatSentAt = now;
      const payload = {
        clientId,
        username: displayName,
        rawUsername: playerName,
        avatarColor: localPlayer?.avatar?.avatarColor || localPlayer?.avatarColor || '#00b4ff',
        role: senderRole,
        text: clean,
        ts: now,
      };
      localBc?.send('chat', payload);
      safeSend('chat', payload);
      postChatMessage(safeRoomId, { ...localPlayer, role: senderRole }, clean, 'chat').catch(() => {});
      return { ok: true, payload };
    },
    sendBlock(action, data) {
      if (left) return;
      const payload = { clientId, username: displayName, action, data };
      localBc?.send('block', payload);
      safeSend('block', payload);
    },
    sendEvent(type, data = {}) {
      if (left) return;
      const payload = { clientId, username: displayName, type, data };
      localBc?.send('game_event', payload);
      safeSend('game_event', payload);
    },
    sendEmote(name) {
      if (left) return;
      const rate = checkInteractionRate(playerName, 'emote');
      if (!rate.allowed) return;
      const payload = { clientId, username: displayName, name: String(name || '').slice(0, 32) };
      localBc?.send('emote', payload);
      safeSend('emote', payload);
    },
    sendCursor(data = {}) {
      if (left) return;
      const now = Date.now();
      if (!data?.click && !data?.burst && now - lastCursorSentAt < 40) return;
      lastCursorSentAt = now;
      const payload = {
        clientId,
        username: playerName,
        displayName,
        avatarColor: localPlayer?.avatar?.avatarColor || localPlayer?.avatarColor || '#00b4ff',
        ...data,
        ts: now,
      };
      localBc?.send('cursor', payload);
      safeSend('cursor', payload);
    },
    updatePresence(patch = {}) {
      if (left) return;
      currentTracked = { ...currentTracked, ...patch };
      localBc?.track(currentTracked);
      channel?.track(currentTracked).catch(() => {});
    },
    leave() {
      if (left) return;
      left = true;
      if (reconnectTimer) {
        clearTimeout(reconnectTimer);
        reconnectTimer = null;
      }
      localBc?.close();
      if (channel) {
        try { supabase.removeChannel(channel); } catch { /* ignore */ }
        channel = null;
      }
    },
  };
}

export async function fetchCloudAccountCount() {
  try {
    const { data, error } = await supabase.rpc('get_total_account_count');
    if (!error && typeof data === 'number' && data >= 0) return data;
    return 0;
  } catch {
    return 0;
  }
}

export async function fetchAllCloudProfiles() {
  try {
    const { data, error } = await supabase
      .from('profiles')
      .select('username, display_name, coins, role, avatar, badges, banned, ban_reason, updated_at')
      .order('updated_at', { ascending: false })
      .limit(100);
    if (!error && Array.isArray(data) && data.length > 1) return data;
    const { data: pubData, error: pubErr } = await supabase.rpc('get_public_profiles', { p_limit: 50 });
    if (!pubErr && Array.isArray(pubData) && pubData.length > 0) return pubData;
    return !error && Array.isArray(data) ? data : [];
  } catch {
    return [];
  }
}

export async function findCloudProfileByUsername(username) {
  const clean = String(username || '').trim();
  if (!clean) return null;
  try {
    const { data, error } = await supabase
      .from('profiles')
      .select('username, display_name, avatar')
      .ilike('username', clean)
      .limit(1)
      .maybeSingle();
    if (!error && data?.username) {
      return {
        username: data.username,
        displayName: data.display_name || data.username,
        avatarColor: data.avatar?.avatarColor || '#38bdf8',
      };
    }
    const all = await fetchAllCloudProfiles();
    const match = all.find((p) => String(p.username || '').toLowerCase() === clean.toLowerCase());
    if (match?.username) {
      return {
        username: match.username,
        displayName: match.display_name || match.username,
        avatarColor: match.avatar?.avatarColor || '#38bdf8',
      };
    }
    return null;
  } catch {
    return null;
  }
}

export async function updateCloudUserRole(username, role) {
  const clean = String(username || '').trim();
  if (!clean) return false;
  try {
    const { error } = await supabase
      .from('profiles')
      .update({ role })
      .ilike('username', clean);
    return !error;
  } catch {
    return false;
  }
}

export async function setCloudRole(username, role) {
  try {
    const { data, error } = await supabase.rpc('set_player_role', {
      target_username: String(username).trim(),
      new_role: role,
    });
    return !error && data === true;
  } catch {
    return false;
  }
}

export async function cloudBuyItem(itemId, price = null) {
  try {
    if (isSupabaseOffline()) return { ok: false, offline: true, error: 'Offline mode' };
    const { data: { session } } = await supabase.auth.getSession();
    if (!session?.user) return { ok: false, offline: true, error: 'Not signed in to cloud' };
    const { data, error } = await supabase.rpc('buy_item', {
      p_item_id: String(itemId || ''),
      p_price: typeof price === 'number' && Number.isFinite(price) ? Math.floor(price) : null,
    });
    if (error) {
      return {
        ok: false,
        offline: isOfflineErrorMessage(error.message),
        rpcMissing: /function.*does not exist|schema cache/i.test(error.message),
        error: error.message,
      };
    }
    return data || { ok: false, error: 'No response' };
  } catch (err) {
    return { ok: false, offline: true, error: err?.message || 'Network error' };
  }
}

export async function cloudBuyUpgrade(upgradeId) {
  try {
    if (isSupabaseOffline()) return { ok: false, offline: true, error: 'Offline mode' };
    const { data: { session } } = await supabase.auth.getSession();
    if (!session?.user) return { ok: false, offline: true, error: 'Not signed in to cloud' };
    const { data, error } = await supabase.rpc('buy_upgrade', {
      p_upgrade_id: String(upgradeId || ''),
    });
    if (error) {
      return {
        ok: false,
        offline: isOfflineErrorMessage(error.message),
        rpcMissing: /function.*does not exist|schema cache/i.test(error.message),
        error: error.message,
      };
    }
    return data || { ok: false, error: 'No response' };
  } catch (err) {
    return { ok: false, offline: true, error: err?.message || 'Network error' };
  }
}

export async function cloudClaimDailyWheel(coinsWon) {
  try {
    if (isSupabaseOffline()) return { ok: false, offline: true, error: 'Offline mode' };
    const { data: { session } } = await supabase.auth.getSession();
    if (!session?.user) return { ok: false, offline: true, error: 'Not signed in to cloud' };
    const award = Math.max(0, Math.floor(Number(coinsWon) || 0));
    const { data, error } = await supabase.rpc('claim_daily_wheel', { p_coins: award });
    if (error) {
      return {
        ok: false,
        offline: isOfflineErrorMessage(error.message),
        rpcMissing: /function.*does not exist|schema cache/i.test(error.message),
        error: error.message,
      };
    }
    return { ok: true, new_coins: typeof data === 'number' ? data : null };
  } catch (err) {
    return { ok: false, offline: true, error: err?.message || 'Network error' };
  }
}

export async function cloudAwardCoins(delta, source = 'gameplay') {
  try {
    if (isSupabaseOffline()) return { ok: false, offline: true, error: 'Offline mode' };
    const { data: { session } } = await supabase.auth.getSession();
    if (!session?.user) return { ok: false, offline: true, error: 'Not signed in to cloud' };
    const cleanDelta = Math.trunc(Number(delta) || 0);
    if (!cleanDelta) return { ok: false, error: 'Zero delta' };
    const { data, error } = await supabase.rpc('award_coins', {
      p_delta: cleanDelta,
      p_source: String(source || 'gameplay').slice(0, 32),
    });
    if (error) {
      return {
        ok: false,
        offline: isOfflineErrorMessage(error.message),
        rpcMissing: /function.*does not exist|schema cache/i.test(error.message),
        error: error.message,
      };
    }
    return data || { ok: false, error: 'No response' };
  } catch (err) {
    return { ok: false, offline: true, error: err?.message || 'Network error' };
  }
}

export async function cloudSetBanned(username, banned, reason = '') {
  try {
    if (isSupabaseOffline()) return { ok: false, offline: true };
    const { data: { session } } = await supabase.auth.getSession();
    if (!session?.user) return { ok: false, offline: true };
    const { data, error } = await supabase.rpc('set_player_ban', {
      p_target_username: String(username || '').trim(),
      p_banned: !!banned,
      p_reason: String(reason || '').trim().slice(0, 200),
    });
    if (error) return { ok: false, offline: isOfflineErrorMessage(error.message), error: error.message };
    return { ok: data === true };
  } catch (err) {
    return { ok: false, offline: true, error: err?.message };
  }
}

export async function cloudSetBadge(username, badgeId, granted = true) {
  try {
    if (isSupabaseOffline()) return { ok: false, offline: true };
    const { data: { session } } = await supabase.auth.getSession();
    if (!session?.user) return { ok: false, offline: true };
    const { data, error } = await supabase.rpc('grant_badge', {
      p_target_username: String(username || '').trim(),
      p_badge_id: String(badgeId || '').trim(),
      p_grant: !!granted,
    });
    if (error) return { ok: false, offline: isOfflineErrorMessage(error.message), error: error.message };
    return data || { ok: false };
  } catch (err) {
    return { ok: false, offline: true, error: err?.message };
  }
}

export async function cloudDashBitzRain(amount) {
  try {
    if (isSupabaseOffline()) return { ok: false, offline: true };
    const { data: { session } } = await supabase.auth.getSession();
    if (!session?.user) return { ok: false, offline: true };
    const { data, error } = await supabase.rpc('dashbitz_rain', {
      p_amount: Math.max(1, Math.min(1000, Math.floor(Number(amount) || 50))),
    });
    if (error) return { ok: false, offline: isOfflineErrorMessage(error.message), error: error.message };
    return { ok: true, count: Number(data) || 0 };
  } catch (err) {
    return { ok: false, offline: true, error: err?.message };
  }
}

export async function cloudAdminAdjustCoins(username, delta) {
  try {
    if (isSupabaseOffline()) return { ok: false, offline: true };
    const { data: { session } } = await supabase.auth.getSession();
    if (!session?.user) return { ok: false, offline: true };
    const { data, error } = await supabase.rpc('admin_adjust_coins', {
      p_target_username: String(username || '').trim(),
      p_delta: Math.trunc(Number(delta) || 0),
    });
    if (error) return { ok: false, offline: isOfflineErrorMessage(error.message), error: error.message };
    return { ok: true, coins: Number(data) || 0 };
  } catch (err) {
    return { ok: false, offline: true, error: err?.message };
  }
}

export async function cloudAdminUnlockAll(username, itemIds = null) {
  try {
    if (isSupabaseOffline()) return { ok: false, offline: true };
    const { data: { session } } = await supabase.auth.getSession();
    if (!session?.user) return { ok: false, offline: true };
    const { data, error } = await supabase.rpc('admin_unlock_all', {
      p_target_username: String(username || '').trim(),
      p_item_ids: Array.isArray(itemIds) ? itemIds : null,
    });
    if (error) return { ok: false, offline: isOfflineErrorMessage(error.message), error: error.message };
    return { ok: data === true };
  } catch (err) {
    return { ok: false, offline: true, error: err?.message };
  }
}

export async function fetchCloudSiteSettings() {
  try {
    const { data, error } = await supabase
      .from('site_settings')
      .select('announcement, maintenance, version, games, custom_badges, updated_at')
      .eq('id', 'global')
      .maybeSingle();
    if (error || !data) return null;
    return data;
  } catch {
    return null;
  }
}

export async function saveCloudSiteSettings(patch) {
  try {
    if (isSupabaseOffline()) return { ok: false, offline: true };
    const { data: { session } } = await supabase.auth.getSession();
    if (!session?.user) return { ok: false, offline: true };
    const { data, error } = await supabase.rpc('update_site_settings', {
      p_patch: patch && typeof patch === 'object' ? patch : {},
    });
    if (error) return { ok: false, offline: isOfflineErrorMessage(error.message), error: error.message };
    return { ok: true, settings: data };
  } catch (err) {
    return { ok: false, offline: true, error: err?.message };
  }
}

export async function fetchCloudWorld(name = 'My World') {
  try {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session?.user) return null;
    const { data, error } = await supabase
      .from('worlds')
      .select('id, blocks')
      .eq('owner_id', session.user.id)
      .eq('name', name)
      .order('updated_at', { ascending: false })
      .limit(1)
      .maybeSingle();
    if (error || !data) return null;
    return Array.isArray(data.blocks) ? data.blocks : null;
  } catch {
    return null;
  }
}

let worldSyncTimer = null;
let pendingBlocks = null;
let pendingWorldName = 'My World';

async function flushCloudWorldSync() {
  if (worldSyncTimer) {
    clearTimeout(worldSyncTimer);
    worldSyncTimer = null;
  }
  const payload = pendingBlocks;
  const name = pendingWorldName;
  pendingBlocks = null;
  if (!Array.isArray(payload)) return;
  try {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session?.user) return;
    const { data: existing } = await supabase
      .from('worlds')
      .select('id')
      .eq('owner_id', session.user.id)
      .eq('name', name)
      .limit(1)
      .maybeSingle();
    if (existing?.id) {
      await supabase
        .from('worlds')
        .update({ blocks: payload, updated_at: new Date().toISOString() })
        .eq('id', existing.id);
    } else {
      await supabase
        .from('worlds')
        .insert({ owner_id: session.user.id, name, blocks: payload, is_public: true });
    }
  } catch {
    // Offline / unauthenticated fallback is localStorage
  }
}

export function queueCloudWorldSync(blocks, name = 'My World') {
  pendingBlocks = blocks;
  pendingWorldName = String(name || 'My World').trim().slice(0, 64) || 'My World';
  if (worldSyncTimer) clearTimeout(worldSyncTimer);
  worldSyncTimer = setTimeout(flushCloudWorldSync, 800);
}

if (typeof window !== 'undefined') {
  window.addEventListener('pagehide', () => {
    flushCloudProfileSync();
    flushCloudWorldSync();
  });
  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') {
        flushCloudProfileSync();
        flushCloudWorldSync();
      }
    });
  }
}

export async function callRpc(name, params = {}) {
  try {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session?.user) return { ok: false, offline: true };
    const { data, error } = await supabase.rpc(name, params);
    if (error) return { ok: false, error: error.message };
    return { ok: true, data };
  } catch (err) {
    return { ok: false, error: err?.message || 'Network error', offline: true };
  }
}

export async function saveCloudGameState(mode, data) {
  try {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session?.user) return false;
    const { error } = await supabase.from('game_saves').upsert({
      user_id: session.user.id,
      mode,
      data: data ?? {},
      updated_at: new Date().toISOString(),
    });
    return !error;
  } catch {
    return false;
  }
}

export async function loadCloudGameState(mode) {
  try {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session?.user) return null;
    const { data, error } = await supabase
      .from('game_saves')
      .select('data, updated_at')
      .eq('user_id', session.user.id)
      .eq('mode', mode)
      .maybeSingle();
    if (error || !data) return null;
    return data.data;
  } catch {
    return null;
  }
}

function getLocalSessionMeta() {
  try {
    if (typeof localStorage === 'undefined') return null;
    const s = JSON.parse(localStorage.getItem('bv_session') || 'null');
    if (s && s.username) return s;
  } catch { /* ignore */ }
  return null;
}

export async function submitLeaderboardScore(mode, score = 0, bestTime = null, playerMeta = null) {
  const safeMode = sanitizeMode(mode);
  if (!safeMode) return false;
  const s = playerMeta || getLocalSessionMeta() || {};
  const check = validateScoreSubmission(safeMode, score, bestTime, s.username || 'Player');
  if (!check.valid) return false;
  const cleanScore = Math.max(0, Math.floor(Number(score) || 0));
  const cleanTime = typeof bestTime === 'number' && Number.isFinite(bestTime) && bestTime > 0 ? Number(bestTime.toFixed(2)) : null;

  // Save local best fallback
  try {
    if (typeof localStorage !== 'undefined') {
      const key = `bv_lb_local_${safeMode}`;
      const rawList = JSON.parse(localStorage.getItem(key) || '[]');
      const list = Array.isArray(rawList) ? rawList : [];
      const uname = String(s.username || 'Player').slice(0, 24);
      const dname = String(s.displayName || uname).slice(0, 32);
      const color = String(s.avatarColor || '#00b4ff').slice(0, 20);
      const idx = list.findIndex(r => r && String(r.username || '').toLowerCase() === uname.toLowerCase());
      if (idx >= 0) {
        list[idx].display_name = dname;
        list[idx].avatar_color = color;
        list[idx].score = Math.max(list[idx].score || 0, cleanScore);
        if (cleanTime !== null) {
          list[idx].best_time = list[idx].best_time ? Math.min(list[idx].best_time, cleanTime) : cleanTime;
        }
        list[idx].updated_at = new Date().toISOString();
      } else {
        list.push({
          mode: safeMode,
          username: uname,
          display_name: dname,
          avatar_color: color,
          score: cleanScore,
          best_time: cleanTime,
          updated_at: new Date().toISOString(),
        });
      }
      const isTimeMode = safeMode === 'obby';
      list.sort((a, b) => isTimeMode ? ((a.best_time || 999999) - (b.best_time || 999999)) : ((b.score || 0) - (a.score || 0)));
      localStorage.setItem(key, JSON.stringify(list.slice(0, 50)));
    }
  } catch { /* ignore */ }

  try {
    const { error } = await supabase.rpc('submit_score', {
      p_mode: safeMode,
      p_score: cleanScore,
      p_best_time: cleanTime,
      p_username: s.username || null,
      p_display_name: s.displayName || s.username || null,
      p_avatar_color: s.avatarColor || '#00b4ff',
    });
    return !error;
  } catch {
    return false;
  }
}

export async function fetchLeaderboard(mode, limit = 10) {
  const isTimeMode = mode === 'obby';
  const orderCol = isTimeMode ? 'best_time' : 'score';
  const ascending = isTimeMode;
  let cloudRows = [];
  try {
    let query = supabase
      .from('leaderboards')
      .select('username, user_id, display_name, avatar_color, score, best_time, updated_at')
      .eq('mode', mode);
    if (ascending) query = query.not('best_time', 'is', null);
    const { data, error } = await query
      .order(orderCol, { ascending })
      .limit(Math.max(1, Math.min(50, limit)));
    if (!error && Array.isArray(data)) cloudRows = data;
  } catch {
    cloudRows = [];
  }

  // Merge with any local leaderboard entries so local scores are immediately visible
  try {
    const localRows = typeof localStorage !== 'undefined'
      ? JSON.parse(localStorage.getItem(`bv_lb_local_${mode}`) || '[]')
      : [];
    const byUser = new Map();
    for (const r of cloudRows) {
      const k = String(r.username || r.display_name || '').toLowerCase();
      if (k) byUser.set(k, { ...r, username: r.username || r.display_name });
    }
    for (const lr of localRows) {
      const k = String(lr.username || lr.display_name || '').toLowerCase();
      if (!k) continue;
      if (byUser.has(k)) {
        const cur = byUser.get(k);
        cur.score = Math.max(cur.score || 0, lr.score || 0);
        if (lr.best_time) {
          cur.best_time = cur.best_time ? Math.min(cur.best_time, lr.best_time) : lr.best_time;
        }
      } else {
        byUser.set(k, lr);
      }
    }
    const merged = [...byUser.values()].filter(r => isTimeMode ? (typeof r.best_time === 'number' && r.best_time > 0) : true);
    merged.sort((a, b) => isTimeMode ? ((a.best_time || 999999) - (b.best_time || 999999)) : ((b.score || 0) - (a.score || 0)));
    return merged.slice(0, limit);
  } catch {
    return cloudRows.slice(0, limit);
  }
}

export const submitCloudScore = (game, username, score, bestTime = null) =>
  submitLeaderboardScore(game, score, bestTime, username ? { username } : null);

export async function fetchChatHistory(room = 'lobby', limit = 30) {
  try {
    const { data, error } = await supabase
      .from('chat_messages')
      .select('id, room, username, display_name, avatar_color, role, message, kind, created_at')
      .eq('room', room)
      .order('created_at', { ascending: false })
      .limit(Math.max(1, Math.min(60, limit)));
    if (error || !Array.isArray(data)) return [];
    return data.reverse().map((row) => sanitizeIncomingChat(row, { room })).filter(Boolean);
  } catch {
    return [];
  }
}

export async function postChatMessage(room = 'lobby', player = {}, message = '', kind = 'chat') {
  const clean = String(message || '').trim().slice(0, 240);
  if (!clean) return false;
  const s = getLocalSessionMeta() || {};
  const uname = String(player?.username || s.username || 'Player').trim().slice(0, 32) || 'Player';
  const dname = String(player?.displayName || s.displayName || uname).trim().slice(0, 32) || uname;
  const color = String(player?.avatarColor || player?.avatar?.avatarColor || s.avatarColor || '#00b4ff').slice(0, 20);
  const role = normalizeRole(player?.role || s.role);
  const safeKind = ['chat', 'emote', 'event', 'system'].includes(kind) ? kind : 'chat';
  try {
    const { error } = await supabase.from('chat_messages').insert({
      room: sanitizeRoomId(room, 'lobby'),
      username: uname,
      display_name: dname,
      avatar_color: color,
      role,
      message: clean,
      kind: safeKind,
    });
    return !error;
  } catch {
    return false;
  }
}

/**
 * Joins the global DashBlox lobby channel for live online presence, friend status, global chat, DMs, waves, and activity feed.
 */
export function joinLobbyChannel(localPlayer = {}, handlers = {}) {
  const playerName = String(localPlayer?.username || 'Guest').trim().slice(0, 24) || 'Guest';
  const displayName = String(localPlayer?.displayName || playerName).trim().slice(0, 32) || playerName;
  const key = playerName.toLowerCase();
  const clientId = `${key}-${(++bcCounter).toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  let supaOnline = {};
  let localOnline = {};
  let left = false;
  let channel = null;
  let reconnectTimer = null;
  let reconnectAttempt = 0;
  let lastChatSentAt = 0;
  let lastCursorSentAt = 0;

  function emitPresence() {
    if (left) return;
    const merged = { ...localOnline, ...supaOnline };
    handlers.onPresenceSync?.(merged);
  }

  const resolvedRole = normalizeRole(localPlayer?.role || getLocalSessionMeta()?.role);
  let trackedMeta = {
    username: playerName,
    displayName,
    avatarColor: localPlayer?.avatarColor || '#00a2ff',
    role: resolvedRole,
    status: localPlayer?.status || 'In Hub',
    game: localPlayer?.game || null,
    gameTitle: localPlayer?.gameTitle || (localPlayer?.game ? localPlayer?.status : 'Hub'),
    updatedAt: Date.now(),
  };

  const localBc = createLocalBroadcastAdapter('dashblox:lobby', clientId, (evt, payload) => {
    if (left) return;
    if (evt === 'presence_sync') {
      const map = {};
      for (const p of payload) {
        if (p.username) map[String(p.username).toLowerCase()] = p;
      }
      localOnline = map;
      emitPresence();
    } else if (evt === 'dm') {
      if (payload?.to && payload.to.toLowerCase() === key) {
        const safe = sanitizeIncomingChat(payload, { room: 'dm' });
        if (safe) handlers.onDm?.(safe);
      }
    } else if (evt === 'wave') {
      if ((!payload?.to || payload.to.toLowerCase() === key) && !isUserBlocked(payload?.from)) {
        handlers.onWave?.(payload);
      }
    } else if (evt === 'challenge') {
      if ((!payload?.to || payload.to.toLowerCase() === key) && !isUserBlocked(payload?.from)) {
        handlers.onChallenge?.(payload);
      }
    } else if (evt === 'lobby_chat') {
      const safe = sanitizeIncomingChat(payload, { room: 'lobby' });
      if (safe) {
        handlers.onChat?.(safe);
        handlers.onLobbyChat?.(safe);
      }
    } else if (evt === 'activity') {
      handlers.onActivity?.(payload);
    } else if (evt === 'cursor') {
      handlers.onCursor?.(payload);
    }
  });
  localBc?.track(trackedMeta);

  function connectChannel() {
    if (left || isSupabaseOffline()) return;
    if (channel) {
      try { supabase.removeChannel(channel); } catch { /* ignore */ }
    }
    const ch = supabase.channel('dashblox:lobby', {
      config: {
        broadcast: { self: false },
        presence: { key },
      },
    });
    channel = ch;

    ch
      .on('presence', { event: 'sync' }, () => {
        if (left || channel !== ch) return;
        const state = ch.presenceState();
        const online = {};
        for (const [k, metas] of Object.entries(state)) {
          if (Array.isArray(metas) && metas.length) {
            const sorted = [...metas].sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
            online[k.toLowerCase()] = sorted[0];
          }
        }
        supaOnline = online;
        emitPresence();
      })
      .on('broadcast', { event: 'dm' }, ({ payload }) => {
        if (!left && payload?.to && payload.to.toLowerCase() === key) {
          const safe = sanitizeIncomingChat(payload, { room: 'dm' });
          if (safe) handlers.onDm?.(safe);
        }
      })
      .on('broadcast', { event: 'wave' }, ({ payload }) => {
        if (!left && (!payload?.to || payload.to.toLowerCase() === key) && !isUserBlocked(payload?.from)) {
          handlers.onWave?.(payload);
        }
      })
      .on('broadcast', { event: 'challenge' }, ({ payload }) => {
        if (!left && (!payload?.to || payload.to.toLowerCase() === key) && !isUserBlocked(payload?.from)) {
          handlers.onChallenge?.(payload);
        }
      })
      .on('broadcast', { event: 'lobby_chat' }, ({ payload }) => {
        if (!left && payload) {
          const safe = sanitizeIncomingChat(payload, { room: 'lobby' });
          if (safe) {
            handlers.onChat?.(safe);
            handlers.onLobbyChat?.(safe);
          }
        }
      })
      .on('broadcast', { event: 'activity' }, ({ payload }) => {
        if (!left && payload) handlers.onActivity?.(payload);
      })
      .on('broadcast', { event: 'cursor' }, ({ payload }) => {
        if (!left && payload && payload.clientId !== clientId) handlers.onCursor?.(payload);
      })
      .subscribe(async (status) => {
        if (left || channel !== ch) return;
        if (status === 'SUBSCRIBED') {
          reconnectAttempt = 0;
          try { await ch.track(trackedMeta); } catch { /* ignore */ }
        } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
          if (!reconnectTimer && !isSupabaseOffline() && reconnectAttempt < 5) {
            const delay = Math.min(24000, 1500 * Math.pow(2, reconnectAttempt++));
            reconnectTimer = setTimeout(() => {
              reconnectTimer = null;
              connectChannel();
            }, delay);
          }
        }
      });
  }

  connectChannel();

  function safeSend(event, payload) {
    if (left || !channel || isSupabaseOffline()) return;
    try {
      channel.send({ type: 'broadcast', event, payload });
    } catch { /* offline fallback */ }
  }

  return {
    sendDm(toUsername, text) {
      if (left) return { ok: false };
      const toClean = String(toUsername || '').trim();
      if (!toClean) return { ok: false };
      const rate = checkInteractionRate(playerName, 'dm');
      if (!rate.allowed) {
        handlers.onBotNotice?.(`🛡️ DashGuard: ${rate.reason}`);
        return { ok: false, botNotice: `🛡️ DashGuard: ${rate.reason}` };
      }
      const check = inspectMessage(text, {
        username: playerName,
        role: trackedMeta.role || 'player',
        room: 'dm',
        maxLen: 240,
      });
      if (!check.allowed) {
        if (check.botNotice) handlers.onBotNotice?.(check.botNotice, check);
        return { ok: false, botNotice: check.botNotice };
      }
      const payload = {
        from: playerName,
        fromDisplay: displayName,
        avatarColor: localPlayer?.avatarColor || '#00a2ff',
        to: toClean,
        text: check.cleanText,
        ts: Date.now(),
      };
      localBc?.send('dm', payload);
      safeSend('dm', payload);
      return { ok: true, payload };
    },
    sendWave(toUsername = null) {
      if (left) return false;
      const rate = checkInteractionRate(playerName, 'wave');
      if (!rate.allowed) {
        handlers.onBotNotice?.(`🛡️ DashGuard: ${rate.reason}`);
        return false;
      }
      const payload = {
        from: playerName,
        fromDisplay: displayName,
        avatarColor: localPlayer?.avatarColor || '#00a2ff',
        to: toUsername,
        ts: Date.now(),
      };
      localBc?.send('wave', payload);
      safeSend('wave', payload);
      return true;
    },
    sendChallenge(toUsername = null, gameHref = null, gameTitle = null) {
      if (left) return null;
      const rate = checkInteractionRate(playerName, 'challenge');
      if (!rate.allowed) {
        handlers.onBotNotice?.(`🛡️ DashGuard: ${rate.reason}`);
        return null;
      }
      const payload = {
        from: playerName,
        fromDisplay: displayName,
        avatarColor: localPlayer?.avatarColor || '#00a2ff',
        to: toUsername,
        gameHref: gameHref || trackedMeta.game || 'play.html',
        gameTitle: gameTitle || trackedMeta.gameTitle || 'Mega Obby',
        ts: Date.now(),
      };
      localBc?.send('challenge', payload);
      safeSend('challenge', payload);
      return payload;
    },
    sendLobbyChat(text, kind = 'chat') {
      if (left) return null;
      const now = Date.now();
      if (now - lastChatSentAt < 250) return null;
      const check = inspectMessage(text, {
        username: playerName,
        role: trackedMeta.role || 'player',
        room: 'lobby',
        maxLen: 200,
      });
      if (!check.allowed) {
        if (check.botNotice) handlers.onBotNotice?.(check.botNotice, check);
        return { blocked: true, botNotice: check.botNotice };
      }
      const clean = check.cleanText;
      lastChatSentAt = now;
      const payload = {
        username: playerName,
        display_name: displayName,
        avatar_color: localPlayer?.avatarColor || '#00a2ff',
        role: trackedMeta.role,
        message: clean,
        kind,
        created_at: new Date().toISOString(),
      };
      localBc?.send('lobby_chat', payload);
      safeSend('lobby_chat', payload);
      postChatMessage('lobby', { ...localPlayer, role: trackedMeta.role }, clean, kind).catch(() => {});
      return payload;
    },
    sendActivity(summary, gameHref = null, icon = '🏆') {
      if (left) return null;
      const cleanSummary = String(summary || '').trim().slice(0, 200);
      if (!cleanSummary) return null;
      const payload = {
        username: playerName,
        displayName,
        avatarColor: localPlayer?.avatarColor || '#00a2ff',
        summary: cleanSummary,
        text: cleanSummary,
        game: gameHref || trackedMeta.game,
        icon,
        ts: Date.now(),
      };
      localBc?.send('activity', payload);
      safeSend('activity', payload);
      postChatMessage('lobby', { ...localPlayer, role: trackedMeta.role }, `${icon} ${cleanSummary}`, 'event').catch(() => {});
      return payload;
    },
    sendCursor(data = {}) {
      if (left) return;
      const now = Date.now();
      if (!data?.click && !data?.burst && now - lastCursorSentAt < 40) return;
      lastCursorSentAt = now;
      const payload = {
        clientId,
        username: playerName,
        displayName,
        avatarColor: localPlayer?.avatarColor || '#00a2ff',
        status: trackedMeta.status,
        game: trackedMeta.game,
        ...data,
        ts: now,
      };
      localBc?.send('cursor', payload);
      safeSend('cursor', payload);
    },
    updateStatus(patch = {}) {
      if (left) return;
      trackedMeta = { ...trackedMeta, ...patch, updatedAt: Date.now() };
      localBc?.track(trackedMeta);
      channel?.track(trackedMeta).catch(() => {});
    },
    leave() {
      if (left) return;
      left = true;
      if (reconnectTimer) {
        clearTimeout(reconnectTimer);
        reconnectTimer = null;
      }
      localBc?.close();
      if (channel) {
        try { supabase.removeChannel(channel); } catch { /* ignore */ }
        channel = null;
      }
    },
  };
}

export async function cloudClaimReferral(code) {
  try {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session?.user) return { ok: false, error: 'Not signed in to cloud', offline: true };
    const { data, error } = await supabase.rpc('claim_referral', { p_code: String(code || '').trim() });
    if (error) return { ok: false, error: error.message, offline: isOfflineErrorMessage(error.message), rpcMissing: /function.*does not exist|schema cache/i.test(error.message) };
    return data || { ok: false, error: 'No response' };
  } catch (err) {
    return { ok: false, error: err?.message || 'Network error', offline: true };
  }
}

export async function cloudClaimReferralMilestone(tierId) {
  try {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session?.user) return { ok: false, error: 'Not signed in to cloud', offline: true };
    const { data, error } = await supabase.rpc('claim_referral_milestone', { p_tier_id: String(tierId || '') });
    if (error) return { ok: false, error: error.message, offline: isOfflineErrorMessage(error.message), rpcMissing: /function.*does not exist|schema cache/i.test(error.message) };
    return data || { ok: false, error: 'No response' };
  } catch (err) {
    return { ok: false, error: err?.message || 'Network error', offline: true };
  }
}

export async function cloudGetReferralSummary() {
  try {
    const { data, error } = await supabase.rpc('get_referral_summary');
    if (error) return null;
    return data;
  } catch {
    return null;
  }
}

export async function reportSafetyIncident({
  room = 'global',
  reporter = 'Player',
  target = 'unknown',
  category = 'player_report',
  severity = 'medium',
  excerpt = '',
  actionTaken = 'reported',
} = {}) {
  const localEntry = recordSafetyIncident({
    room,
    reporter,
    target,
    category,
    severity,
    excerpt,
    actionTaken,
  });
  try {
    await supabase.from('moderation_logs').insert({
      room: sanitizeRoomId(room, 'global'),
      reporter_username: String(reporter || 'Player').slice(0, 32),
      target_username: String(target || 'unknown').slice(0, 32),
      category: ['profanity', 'harassment', 'pii', 'scam_link', 'spam', 'injection', 'anti_cheat', 'player_report', 'moderation'].includes(category) ? category : 'player_report',
      severity: ['low', 'medium', 'high'].includes(severity) ? severity : 'medium',
      message_excerpt: String(excerpt || '').slice(0, 200),
      action_taken: String(actionTaken || 'reported').slice(0, 64),
      status: 'open',
    });
  } catch {
    // Offline/local fallback already recorded
  }
  return localEntry;
}

export async function fetchSafetyIncidents(limit = 50) {
  try {
    const { data, error } = await supabase
      .from('moderation_logs')
      .select('id, room, reporter_username, target_username, category, severity, message_excerpt, action_taken, status, resolved_by, created_at')
      .order('created_at', { ascending: false })
      .limit(Math.max(1, Math.min(100, limit)));
    if (error || !Array.isArray(data)) return [];
    return data;
  } catch {
    return [];
  }
}

export async function resolveSafetyIncident(id, status = 'resolved', resolvedBy = 'Admin') {
  try {
    const { error } = await supabase
      .from('moderation_logs')
      .update({
        status: ['open', 'resolved', 'dismissed'].includes(status) ? status : 'resolved',
        resolved_by: String(resolvedBy || 'Admin').slice(0, 32),
        resolved_at: new Date().toISOString(),
      })
      .eq('id', id);
    return !error;
  } catch {
    return false;
  }
}

const LOCAL_SUGGESTIONS_KEY = 'bv_suggestions';

function readLocalSuggestions() {
  try {
    const raw = JSON.parse(localStorage.getItem(LOCAL_SUGGESTIONS_KEY));
    return Array.isArray(raw) ? raw : [];
  } catch {
    return [];
  }
}

function writeLocalSuggestions(list) {
  try {
    localStorage.setItem(LOCAL_SUGGESTIONS_KEY, JSON.stringify(list.slice(0, 100)));
  } catch { /* storage blocked */ }
}

export async function submitSuggestion(message) {
  const clean = String(message || '').trim().slice(0, 500);
  if (!clean) return { ok: false, error: 'Please write a suggestion first.' };

  let username = 'Player';
  try {
    const sess = JSON.parse(localStorage.getItem('bv_session'));
    if (sess?.username) username = String(sess.username).slice(0, 32);
  } catch { /* ignore */ }

  const entry = {
    id: `local_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    username,
    message: clean,
    created_at: new Date().toISOString(),
  };

  try {
    const { data, error } = await supabase
      .from('suggestions')
      .insert({ username, message: clean })
      .select('id, username, message, created_at')
      .single();
    if (!error && data) return { ok: true, data };
  } catch {
    // Offline fallback below
  }

  const list = readLocalSuggestions();
  list.unshift(entry);
  writeLocalSuggestions(list);
  return { ok: true, data: entry, offline: true };
}

export async function fetchSuggestions(limit = 50) {
  const cap = Math.max(1, Math.min(100, limit));
  try {
    const { data, error } = await supabase
      .from('suggestions')
      .select('id, username, message, created_at')
      .order('created_at', { ascending: false })
      .limit(cap);
    if (!error && Array.isArray(data)) return { ok: true, data };
  } catch {
    // Offline fallback below
  }
  return { ok: true, data: readLocalSuggestions().slice(0, cap), offline: true };
}

export async function deleteSuggestion(id) {
  if (!id) return false;
  if (String(id).startsWith('local_')) {
    const next = readLocalSuggestions().filter((s) => s.id !== id);
    writeLocalSuggestions(next);
    return true;
  }
  try {
    const { error } = await supabase.from('suggestions').delete().eq('id', id);
    if (!error) return true;
  } catch {
    // Offline fallback
  }
  const next = readLocalSuggestions().filter((s) => s.id !== id);
  writeLocalSuggestions(next);
  return true;
}
