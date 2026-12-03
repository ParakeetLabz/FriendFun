// DashBlox Global Chat Lounge — Live Multi-Channel Online Chat
import { requireSession, getRole } from '../auth.js';
import { joinWorldRoom, joinLobbyChannel, reportSafetyIncident } from '../supabase.js';
import { initSecrets, discoverSecret, openGlitchCodex } from '../core/secrets.js';
import { isMuted, toggleMute, getEffectiveGain } from '../core/audio.js';
import {
  GUARD_BOT,
  COMMUNITY_RULES,
  inspectMessage,
  checkInteractionRate,
  isUserBlocked,
  blockUser,
  unblockUser,
} from '../core/safety.js';

const session = requireSession();
const $ = id => document.getElementById(id);
initSecrets();

const CHANNEL_DESCS = {
  general: 'Hang out & chat live with all DashBlox players',
  gaming: 'Squad up for Rivals, Turbo GP, Obby, or Tower Defense',
  trading: 'Show off your Avatar, pets, & Marketplace drops',
  study: 'Share Academy tips & homework help',
};

let activeChannel = 'general';
let room = null;
let audioCtx = null;

// --- WebRTC Mesh Voice Chat ---
let voiceActive = false;
let micMuted = false;
let localVoiceStream = null;
const voicePeers = new Map();
const VOICE_ICE = { iceServers: [{ urls: 'stun:stun.l.google.com:19302' }] };

function syncVoiceUi() {
  const vb = $('btn-voice');
  const mb = $('btn-mic-mute');
  if (vb) {
    vb.textContent = voiceActive ? '🎙️ Leave Voice' : '🎤 Join Voice';
    vb.style.background = voiceActive ? 'rgba(34,197,94,.24)' : 'rgba(56,189,248,.18)';
    vb.style.borderColor = voiceActive ? 'rgba(34,197,94,.6)' : 'rgba(56,189,248,.45)';
    vb.style.color = voiceActive ? '#86efac' : '#7dd3fc';
  }
  if (mb) {
    mb.hidden = !voiceActive;
    mb.textContent = micMuted ? '🔇 Mic Muted' : '🎙️ Mic On';
  }
}

function closeVoicePeer(peerId) {
  const entry = voicePeers.get(peerId);
  if (!entry) return;
  try { entry.pc?.close(); } catch { /* ignore */ }
  try { entry.audio?.remove(); } catch { /* ignore */ }
  voicePeers.delete(peerId);
}

function createVoicePeer(peerId, initiator) {
  if (!voiceActive || !localVoiceStream || !peerId) return null;
  if (voicePeers.has(peerId)) return voicePeers.get(peerId);
  const pc = new RTCPeerConnection(VOICE_ICE);
  const entry = { pc, audio: null };
  voicePeers.set(peerId, entry);

  for (const track of localVoiceStream.getTracks()) {
    pc.addTrack(track, localVoiceStream);
  }
  pc.onicecandidate = (e) => {
    if (e.candidate && room) {
      room.sendEvent('voice_sig', { to: peerId, kind: 'ice', candidate: e.candidate.toJSON() });
    }
  };
  pc.ontrack = (e) => {
    const stream = e.streams?.[0] || new MediaStream([e.track]);
    if (!entry.audio) {
      const a = document.createElement('audio');
      a.autoplay = true;
      a.playsInline = true;
      a.style.display = 'none';
      document.body.appendChild(a);
      entry.audio = a;
    }
    entry.audio.srcObject = stream;
    entry.audio.play().catch(() => {});
  };
  pc.onconnectionstatechange = () => {
    if (['failed', 'closed', 'disconnected'].includes(pc.connectionState)) {
      closeVoicePeer(peerId);
    }
  };
  if (initiator && room) {
    pc.createOffer()
      .then((offer) => pc.setLocalDescription(offer).then(() => offer))
      .then((offer) => room.sendEvent('voice_sig', { to: peerId, kind: 'offer', sdp: offer }))
      .catch(() => closeVoicePeer(peerId));
  }
  return entry;
}

async function joinVoice() {
  if (voiceActive) return true;
  const rate = checkInteractionRate(session?.username || 'Player', 'voice_join');
  if (!rate.allowed) {
    appendMessage({ sys: true, text: `🛡️ DashGuard: ${rate.reason}` });
    return false;
  }
  if (!navigator.mediaDevices?.getUserMedia || typeof RTCPeerConnection === 'undefined') {
    appendMessage({ sys: true, text: '⚠️ Voice chat is not supported in this browser.' });
    return false;
  }
  try {
    localVoiceStream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
    voiceActive = true;
    micMuted = false;
    syncVoiceUi();
    appendMessage({ sys: true, text: '🎙️ You joined voice chat in #' + activeChannel + '.' });
    room?.sendEvent('voice_join', { displayName: session?.displayName || session?.username });
    return true;
  } catch (err) {
    appendMessage({ sys: true, text: '⚠️ Microphone permission denied or unavailable (' + (err?.message || 'blocked') + ').' });
    leaveVoice();
    return false;
  }
}

function leaveVoice() {
  const wasActive = voiceActive;
  voiceActive = false;
  micMuted = false;
  for (const peerId of [...voicePeers.keys()]) closeVoicePeer(peerId);
  if (localVoiceStream) {
    for (const t of localVoiceStream.getTracks()) t.stop();
    localVoiceStream = null;
  }
  if (wasActive && room) {
    try { room.sendEvent('voice_leave', {}); } catch { /* ignore */ }
    appendMessage({ sys: true, text: '🎤 You left voice chat.' });
  }
  syncVoiceUi();
}

async function handleVoiceSignal(fromId, data) {
  if (!voiceActive || !localVoiceStream || !fromId || !data) return;
  if (data.to && room && data.to !== room.clientId) return;
  try {
    if (data.kind === 'offer' && data.sdp) {
      const entry = createVoicePeer(fromId, false);
      if (!entry) return;
      await entry.pc.setRemoteDescription(new RTCSessionDescription(data.sdp));
      const answer = await entry.pc.createAnswer();
      await entry.pc.setLocalDescription(answer);
      room?.sendEvent('voice_sig', { to: fromId, kind: 'answer', sdp: answer });
    } else if (data.kind === 'answer' && data.sdp) {
      const entry = voicePeers.get(fromId);
      if (entry) await entry.pc.setRemoteDescription(new RTCSessionDescription(data.sdp));
    } else if (data.kind === 'ice' && data.candidate) {
      const entry = voicePeers.get(fromId);
      if (entry) await entry.pc.addIceCandidate(new RTCIceCandidate(data.candidate));
    }
  } catch { /* ignore signaling race */ }
}

$('btn-voice')?.addEventListener('click', () => {
  if (voiceActive) leaveVoice();
  else joinVoice();
});

$('btn-mic-mute')?.addEventListener('click', () => {
  if (!localVoiceStream) return;
  micMuted = !micMuted;
  for (const t of localVoiceStream.getAudioTracks()) t.enabled = !micMuted;
  syncVoiceUi();
});

window.addEventListener('beforeunload', leaveVoice);

const syncMuteBtn = () => {
  const btn = $('btn-mute');
  if (!btn) return;
  const muted = isMuted();
  btn.textContent = muted ? '🔇' : '🔊';
  btn.setAttribute('aria-pressed', String(muted));
  btn.setAttribute('aria-label', muted ? 'Unmute Sound' : 'Mute Sound');
};
syncMuteBtn();
$('btn-mute').onclick = () => {
  toggleMute();
  syncMuteBtn();
};

function chime() {
  const gain = getEffectiveGain(0.05);
  if (gain <= 0 || typeof AudioContext === 'undefined') return;
  try {
    audioCtx = audioCtx || new AudioContext();
    if (audioCtx.state === 'suspended') audioCtx.resume().catch(() => {});
    const o = audioCtx.createOscillator();
    const g = audioCtx.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(660, audioCtx.currentTime);
    o.frequency.exponentialRampToValueAtTime(880, audioCtx.currentTime + 0.08);
    g.gain.setValueAtTime(gain, audioCtx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.09);
    o.connect(g).connect(audioCtx.destination);
    o.start();
    o.stop(audioCtx.currentTime + 0.09);
  } catch { /* audio blocked */ }
}

const myRole = session ? getRole(session.username) : 'player';
$('chat-user-chip').textContent = `Chatting as ${session?.displayName || session?.username || 'Player'}`;

if (session && !session.guest) {
  joinLobbyChannel({
    username: session.username,
    displayName: session.displayName || session.username,
    avatarColor: session.avatarColor,
    status: 'In Global Chat',
    game: 'chat.html',
  });
}

function historyKey(ch) {
  return `bv_chat_hist_${ch}`;
}

function loadHistory(ch) {
  try { return JSON.parse(localStorage.getItem(historyKey(ch))) || []; } catch { return []; }
}

function saveMessage(ch, msg) {
  const list = loadHistory(ch);
  list.push(msg);
  if (list.length > 80) list.splice(0, list.length - 80);
  try { localStorage.setItem(historyKey(ch), JSON.stringify(list)); } catch { /* storage blocked */ }
}

function formatTime(ts) {
  const d = new Date(ts || Date.now());
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

function appendMessage(msg) {
  const feed = $('chat-feed');
  if (msg.sys) {
    const div = document.createElement('div');
    div.className = 'chat-msg sys';
    div.textContent = msg.text;
    feed.appendChild(div);
    feed.scrollTop = feed.scrollHeight;
    return;
  }

  const isSelf = session && msg.username?.toLowerCase() === session.username.toLowerCase();
  const row = document.createElement('div');
  row.className = 'chat-msg' + (isSelf ? ' self' : '');

  const av = document.createElement('div');
  av.className = 'msg-avatar';
  av.style.background = msg.color || '#0ea5e9';
  const firstGlyph = msg.username === GUARD_BOT.username ? '🛡️' : (Array.from(msg.displayName || msg.username || 'P')[0] || 'P').toUpperCase();
  av.textContent = firstGlyph;

  const content = document.createElement('div');
  const meta = document.createElement('div');
  meta.className = 'msg-meta';

  const author = document.createElement('span');
  author.className = 'msg-author';
  author.textContent = msg.displayName || msg.username || 'Player';
  meta.appendChild(author);

  if (msg.role === 'owner' || msg.role === 'admin') {
    const tag = document.createElement('span');
    tag.className = 'role-tag';
    tag.textContent = msg.role.toUpperCase();
    meta.appendChild(tag);
  }

  const time = document.createElement('span');
  time.textContent = formatTime(msg.ts);
  meta.appendChild(time);

  if (!isSelf && msg.username && msg.username !== GUARD_BOT.username && msg.username !== 'system') {
    const actions = document.createElement('span');
    actions.className = 'msg-actions';

    const repBtn = document.createElement('button');
    repBtn.type = 'button';
    repBtn.className = 'msg-act-btn';
    repBtn.title = `Report ${msg.displayName || msg.username} to DashGuard`;
    repBtn.setAttribute('aria-label', repBtn.title);
    repBtn.textContent = '🚩';
    repBtn.onclick = () => {
      const rate = checkInteractionRate(session?.username || 'Player', 'report');
      if (!rate.allowed) {
        appendMessage({ sys: true, text: `🛡️ DashGuard: ${rate.reason}` });
        return;
      }
      reportSafetyIncident({
        room: `global-chat-${activeChannel}`,
        reporter: session?.username || 'Player',
        target: msg.username,
        category: 'player_report',
        severity: 'medium',
        excerpt: msg.text,
        actionTaken: 'player_reported',
      });
      appendMessage({ sys: true, text: `🛡️ DashGuard: Reported message from ${msg.displayName || msg.username} for review.` });
    };

    const blkBtn = document.createElement('button');
    blkBtn.type = 'button';
    blkBtn.className = 'msg-act-btn';
    blkBtn.title = `Mute/Block ${msg.displayName || msg.username}`;
    blkBtn.setAttribute('aria-label', blkBtn.title);
    blkBtn.textContent = '🔇';
    blkBtn.onclick = () => {
      blockUser(msg.username);
      appendMessage({ sys: true, text: `🛡️ DashGuard: Muted ${msg.displayName || msg.username}. Their messages & voice are now hidden.` });
    };

    actions.append(repBtn, blkBtn);
    meta.appendChild(actions);
  }

  const body = document.createElement('div');
  body.className = 'msg-body';
  body.textContent = msg.text;

  content.append(meta, body);
  row.append(av, content);
  feed.appendChild(row);
  feed.scrollTop = feed.scrollHeight;
}

function renderOnlineList(players = []) {
  const list = $('online-list');
  list.innerHTML = '';
  const all = [
    {
      username: session?.username || 'Player',
      displayName: session?.displayName || session?.username || 'Player',
      color: session?.avatarColor || '#38bdf8',
      role: myRole,
    },
    ...players.map(p => ({
      username: p.username,
      displayName: p.displayName || p.username,
      color: p.avatar?.color || '#a855f7',
      role: p.avatar?.role || 'player',
    })),
  ];

  $('chat-online-pill').textContent = `🟢 ${all.length} Online`;

  const seen = new Set();
  for (const u of all) {
    const k = String(u.username || '').toLowerCase();
    if (seen.has(k)) continue;
    seen.add(k);
    const item = document.createElement('div');
    item.className = 'online-user';
    const dot = document.createElement('span');
    dot.className = 'online-dot';
    dot.style.background = u.color;
    const name = document.createElement('span');
    name.textContent = u.displayName;
    item.append(dot, name);
    if (u.role === 'owner' || u.role === 'admin') {
      const tag = document.createElement('span');
      tag.className = 'role-tag';
      tag.textContent = u.role.toUpperCase();
      item.appendChild(tag);
    }
    const isSelfUser = session && k === String(session.username || '').toLowerCase();
    if (!isSelfUser && u.username) {
      const muteBtn = document.createElement('button');
      muteBtn.type = 'button';
      muteBtn.className = 'msg-act-btn';
      muteBtn.style.marginLeft = 'auto';
      const blocked = isUserBlocked(u.username);
      muteBtn.textContent = blocked ? '🔊' : '🔇';
      muteBtn.title = blocked ? `Unmute ${u.displayName}` : `Mute ${u.displayName}`;
      muteBtn.setAttribute('aria-label', muteBtn.title);
      muteBtn.onclick = () => {
        if (isUserBlocked(u.username)) {
          unblockUser(u.username);
          appendMessage({ sys: true, text: `🛡️ DashGuard: Unmuted ${u.displayName}.` });
        } else {
          blockUser(u.username);
          appendMessage({ sys: true, text: `🛡️ DashGuard: Muted ${u.displayName}.` });
        }
        renderOnlineList(players);
      };
      item.appendChild(muteBtn);
    }
    list.appendChild(item);
  }
}

function connectChannel(ch) {
  activeChannel = ch;
  $('chan-title').textContent = `# ${ch}`;
  $('chan-desc').textContent = CHANNEL_DESCS[ch] || '';
  $('chat-feed').innerHTML = '';

  const hist = loadHistory(ch);
  if (hist.length === 0) {
    appendMessage({ sys: true, text: `Welcome to #${ch}! Say hi to everyone online.` });
  } else {
    hist.forEach(appendMessage);
  }

  if (room) {
    leaveVoice();
    try { room.leave?.(); } catch { /* ignore */ }
    room = null;
  }

  renderOnlineList([]);

  if (session) {
    room = joinWorldRoom(
      `global-chat-${ch}`,
      {
        username: session.username,
        displayName: session.displayName || session.username,
        avatar: { color: session.avatarColor || '#38bdf8', role: myRole },
      },
      {
        onPresenceSync(players) {
          renderOnlineList(players);
        },
        onEvent(payload) {
          if (!payload) return;
          if (payload.type === 'voice_join') {
            if (isUserBlocked(payload.data?.username)) return;
            const name = payload.data?.displayName || 'Player';
            appendMessage({ sys: true, text: `🎙️ ${name} joined voice chat.` });
            if (voiceActive && payload.clientId && payload.clientId !== room.clientId) {
              createVoicePeer(payload.clientId, room.clientId < payload.clientId);
            }
          } else if (payload.type === 'voice_leave') {
            closeVoicePeer(payload.clientId);
          } else if (payload.type === 'voice_sig') {
            if (!isUserBlocked(payload.username)) {
              handleVoiceSignal(payload.clientId, payload.data);
            }
          }
        },
        onBotNotice(notice) {
          appendMessage({ sys: true, text: notice });
        },
        onChat(payload) {
          if (!payload?.text) return;
          const msg = {
            username: payload.username,
            displayName: payload.displayName || payload.username,
            color: payload.color || '#a855f7',
            role: payload.role || 'player',
            text: payload.text,
            ts: Date.now(),
          };
          saveMessage(activeChannel, msg);
          appendMessage(msg);
          chime();
        },
      }
    );
  }
}

function sendChat(text) {
  let clean = String(text || '').trim().slice(0, 280);
  if (!clean || !session) return;

  const lower = clean.toLowerCase();
  if (lower === '/rules') {
    appendMessage({
      username: GUARD_BOT.username,
      displayName: GUARD_BOT.displayName,
      color: GUARD_BOT.avatarColor,
      role: 'mod',
      text: COMMUNITY_RULES.join(' | '),
      ts: Date.now(),
    });
    return;
  }
  if (lower.startsWith('/report ')) {
    const parts = clean.slice(8).trim().split(/\s+/);
    const target = parts.shift();
    const reason = parts.join(' ') || 'Reported via /report command';
    if (!target) {
      appendMessage({ sys: true, text: '🛡️ DashGuard: Usage: /report <username> <reason>' });
      return;
    }
    reportSafetyIncident({
      room: `global-chat-${activeChannel}`,
      reporter: session.username,
      target,
      category: 'player_report',
      severity: 'medium',
      excerpt: reason,
      actionTaken: 'player_reported',
    });
    appendMessage({ sys: true, text: `🛡️ DashGuard: Report submitted against ${target}. Moderators will review it.` });
    return;
  }
  if (lower === '/codex') {
    discoverSecret('chat_matrix');
    openGlitchCodex();
    return;
  }
  if (lower === '/matrix') {
    discoverSecret('chat_matrix');
    document.body.style.filter = document.body.style.filter ? '' : 'hue-rotate(95deg) contrast(1.15)';
    appendMessage({
      username: 'system',
      displayName: '🐇 WHITE RABBIT',
      color: '#22c55e',
      role: 'SYSTEM',
      text: 'Wake up, Architect... The DashBlox Grid has you.',
      ts: Date.now(),
    });
    return;
  }
  if (lower === '/roll') {
    discoverSecret('chat_matrix');
    const rolled = Math.floor(Math.random() * 20) + 1;
    clean = `🎲 rolled a ${rolled}/20${rolled === 20 ? ' (CRITICAL HIT!)' : ''}`;
  } else if (lower.startsWith('/shrug')) {
    const rest = clean.slice(6).trim();
    clean = rest ? `${rest} ¯\\_(ツ)_/¯` : '¯\\_(ツ)_/¯';
  }

  if (room) {
    const res = room.sendChat(clean);
    if (!res?.ok) return;
    clean = res.payload?.text || clean;
  } else {
    const check = inspectMessage(clean, {
      username: session.username,
      role: myRole,
      room: `global-chat-${activeChannel}`,
      maxLen: 280,
    });
    if (!check.allowed) {
      if (check.botNotice) appendMessage({ sys: true, text: check.botNotice });
      return;
    }
    clean = check.cleanText;
  }

  const msg = {
    username: session.username,
    displayName: session.displayName || session.username,
    color: session.avatarColor || '#38bdf8',
    role: myRole,
    text: clean,
    ts: Date.now(),
  };
  saveMessage(activeChannel, msg);
  appendMessage(msg);
}

$('chat-form').onsubmit = e => {
  e.preventDefault();
  const inp = $('chat-input');
  sendChat(inp.value);
  inp.value = '';
  inp.focus();
};

document.querySelectorAll('.quick-chip').forEach(btn => {
  btn.onclick = () => sendChat(btn.textContent);
});

document.querySelectorAll('.chan-btn').forEach(btn => {
  btn.onclick = () => {
    document.querySelectorAll('.chan-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    connectChannel(btn.dataset.chan);
  };
});

connectChannel('general');
