// HUD, Chat, Leaderboard, Build Toolbar, Modals, and Toasts.
import { PALETTE } from './build.js';
import { getRole } from '../auth.js';
import { inspectMessage, COMMUNITY_RULES } from '../core/safety.js';

export function formatTime(sec) {
  const m = Math.floor(sec / 60);
  const s = (sec % 60).toFixed(1).padStart(4, '0');
  return `${m}:${s}`;
}

export function createUI(session, builder, callbacks) {
  const $ = (id) => document.getElementById(id);

  $('hud-name').textContent = session.displayName;
  $('hud-avatar').style.background = session.avatarColor;

  function setCoins(total, runCoins = 0) {
    $('hud-coins').textContent = `${total.toLocaleString()} DashBitz`;
    $('hud-run').textContent = runCoins > 0 ? `+${runCoins}` : '';
  }

  function setHp(hp, maxHp) {
    const pct = Math.max(0, Math.min(100, (hp / Math.max(1, maxHp)) * 100));
    $('hud-hp-fill').style.width = `${pct}%`;
    $('hud-hp-text').textContent = `${Math.ceil(hp)}/${maxHp}`;
  }

  function setStage(stage, maxStage) {
    $('hud-stage').textContent = stage;
    $('hud-stage-max').textContent = maxStage;
  }

  function setTimer(sec) {
    $('hud-timer').textContent = formatTime(sec);
  }

  function escapeHtml(str) {
    return String(str ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  function safeColor(c) {
    return typeof c === 'string' && /^#[0-9a-fA-F]{3,8}$/.test(c.trim()) ? c.trim() : '#38bdf8';
  }

  function updateLeaderboard(coins, stage, extraRows = []) {
    const rows = [
      { name: session.displayName, color: session.avatarColor, coins, stage },
      ...extraRows,
    ].sort((a, b) => b.stage - a.stage || b.coins - a.coins);
    $('lb-body').innerHTML = rows.map(r =>
      `<tr><td><span class="lb-name" title="${escapeHtml(r.name)}"><i style="display:inline-block;width:10px;height:10px;border-radius:3px;background:${safeColor(r.color)};margin-right:6px;"></i><span>${escapeHtml(r.name)}</span></span></td><td>${r.coins}</td><td>${r.stage}</td></tr>`
    ).join('');
  }

  function toast(msg, cls = '') {
    const el = document.createElement('div');
    el.className = cls ? `toast ${cls}` : 'toast';
    el.textContent = msg;
    $('toasts').appendChild(el);
    setTimeout(() => el.remove(), 2600);
  }

  function showGameToast(title, sub = '', icon = '🏆') {
    const el = document.createElement('div');
    el.className = 'ach-toast';
    el.innerHTML = `<div class="ach-ico">${escapeHtml(icon)}</div><div><div class="ach-title">${escapeHtml(title)}</div><div class="ach-name">${escapeHtml(sub)}</div></div>`;
    document.body.appendChild(el);
    setTimeout(() => el.remove(), 3400);
  }

  function flashOof() {
    const el = $('death-flash');
    el.classList.remove('show');
    void el.offsetWidth;
    el.classList.add('show');
  }

  const chatLog = $('chat-log');
  const chatInput = $('chat-input');
  function addChat(author, msg, system = false) {
    const p = document.createElement('p');
    p.className = system ? 'msg sys' : 'msg';
    p.innerHTML = system ? escapeHtml(msg) : `<strong>${escapeHtml(author)}:</strong> ${escapeHtml(msg)}`;
    chatLog.appendChild(p);
    chatLog.scrollTop = chatLog.scrollHeight;
  }
  addChat(null, `Welcome to DashBlox, ${session.displayName}! Type /help for commands.`, true);

  const chatEl = $('chat');
  if (chatEl && !chatEl.querySelector('.emote-bar')) {
    const bar = document.createElement('div');
    bar.className = 'emote-bar';
    bar.style.cssText = 'display:flex;gap:4px;flex-wrap:wrap;margin-bottom:4px;';
    const presets = [
      { label: '👋 Wave', emote: 'wave', msg: '👋 Hey!' },
      { label: '💃 Dance', emote: 'dance', msg: '💃 Dancing!' },
      { label: '🎉 Cheer', emote: 'cheer', msg: '👏 GG!' },
      { label: '🪑 Sit', emote: 'sit', msg: '🪑 Chilling' },
      { label: '🤸 Flip', emote: 'backflip', msg: '🤸 Backflip!' },
      { label: '🫡 Salute', emote: 'salute', msg: '🫡 Salute!' },
      { label: '🌀 Spin', emote: 'spin', msg: '🌀 Spin!' },
      { label: '😎 Dab', emote: 'dab', msg: '😎 Dab!' },
    ];
    presets.forEach((p) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'chip';
      b.style.cssText = 'padding:3px 8px;font-size:.76rem;border-radius:999px;';
      b.textContent = p.label;
      b.onclick = () => {
        addChat(session.displayName, p.msg);
        toast(`${session.displayName}: ${p.msg}`, 'emote');
        callbacks.onEmotePreset?.(p.emote, p.msg);
      };
      bar.appendChild(b);
    });
    chatEl.insertBefore(bar, chatInput);
  }

  chatInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      const txt = chatInput.value.trim();
      chatInput.value = '';
      chatInput.blur();
      if (!txt) return;
      if (txt.startsWith('/')) {
        const cmd = txt.toLowerCase();
        if (cmd === '/reset') callbacks.onReset();
        else if (cmd === '/build') callbacks.onToggleBuild();
        else if (cmd === '/agents') callbacks.onToggleAgents?.();
        else if (cmd === '/rules') addChat(null, `🛡️ DashGuard Rules: ${COMMUNITY_RULES.join(' | ')}`, true);
        else if (cmd === '/help') addChat(null, 'Commands: /reset, /build, /agents, /rules, /clear (plus Admin: /fly /god /speed /jump /tp /nuke /give)', true);
        else if (cmd === '/clear') builder.clearAll();
        else if (callbacks.onAdminCmd && callbacks.onAdminCmd(txt)) { /* handled */ }
        else addChat(null, `Unknown command: ${txt}`, true);
      } else {
        const res = callbacks.onChatSend?.(txt);
        if (res && res.ok === false) {
          if (res.botNotice) addChat(null, res.botNotice, true);
        } else if (!res) {
          const check = inspectMessage(txt, {
            username: session.username,
            role: getRole(session.username),
            room: 'play',
            maxLen: 200,
          });
          if (!check.allowed) {
            if (check.botNotice) addChat(null, check.botNotice, true);
            return;
          }
          addChat(session.displayName, check.cleanText);
        } else {
          addChat(session.displayName, res.payload?.text || txt);
        }
      }
    } else if (e.key === 'Escape') {
      chatInput.blur();
    }
  });

  $('btn-build').onclick = callbacks.onToggleBuild;
  $('btn-reset').onclick = callbacks.onReset;
  $('btn-mute').onclick = callbacks.onToggleMute;
  $('btn-help').onclick = () => { $('help-modal').hidden = false; };
  $('btn-help-close').onclick = () => { $('help-modal').hidden = true; };
  $('btn-leave').onclick = () => { location.href = 'home.html'; };

  $('btn-again').onclick = () => { $('finish-modal').hidden = true; callbacks.onPlayAgain(); };
  $('btn-fin-build').onclick = () => { $('finish-modal').hidden = true; callbacks.onToggleBuild(true); };
  $('btn-fin-home').onclick = () => { location.href = 'home.html'; };

  function showFinish(timeSec, earned, bestSec, droppedToken = null, medal = null) {
    $('fin-time').textContent = formatTime(timeSec);
    $('fin-coins').textContent = `${earned} DashBitz`;
    $('fin-best').textContent = bestSec ? formatTime(bestSec) : formatTime(timeSec);
    const modal = $('finish-modal');
    const trophyEl = modal?.querySelector('.trophy');
    if (trophyEl) trophyEl.textContent = medal ? medal.icon : '🏆';
    let medalRow = $('fin-medal-row');
    if (!medalRow && modal) {
      const stats = modal.querySelector('.stats');
      if (stats) {
        medalRow = document.createElement('div');
        medalRow.id = 'fin-medal-row';
        medalRow.innerHTML = '<span>Medal</span><strong id="fin-medal">—</strong>';
        stats.appendChild(medalRow);
      }
    }
    if (medalRow) {
      if (medal) {
        medalRow.hidden = false;
        const mEl = $('fin-medal');
        if (mEl) {
          mEl.textContent = medal.label;
          mEl.style.color = medal.color;
        }
      } else {
        medalRow.hidden = true;
      }
    }
    const tokRow = $('fin-token-row');
    if (tokRow) {
      if (droppedToken) {
        tokRow.hidden = false;
        $('fin-token').textContent = `${droppedToken.icon} ${droppedToken.name}`;
        $('fin-token').style.color = droppedToken.color;
      } else {
        tokRow.hidden = true;
      }
    }
    $('finish-modal').hidden = false;
  }

  function setBuildMode(on) {
    $('build-bar').hidden = !on;
    $('btn-build').classList.toggle('on', on);
    $('crosshair').classList.toggle('show', on);
  }

  function setMuteIcon(muted) {
    $('btn-mute').textContent = muted ? '🔇' : '🔊';
  }

  document.querySelectorAll('[data-tool]').forEach(btn => {
    btn.onclick = () => {
      document.querySelectorAll('[data-tool]').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      builder.setTool(btn.dataset.tool);
    };
  });
  document.querySelectorAll('[data-shape]').forEach(btn => {
    btn.onclick = () => {
      document.querySelectorAll('[data-shape]').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      builder.setShape(btn.dataset.shape);
    };
  });

  const updateSize = () => builder.setSize(+$('size-x').value, +$('size-y').value, +$('size-z').value);
  ['size-x', 'size-y', 'size-z'].forEach(id => $(id).addEventListener('input', updateSize));

  const paletteEl = $('palette');
  PALETTE.forEach((hex, idx) => {
    const sw = document.createElement('button');
    sw.className = 'swatch' + (idx === 5 ? ' active' : '');
    sw.style.background = hex;
    sw.onclick = () => {
      paletteEl.querySelectorAll('.swatch').forEach(s => s.classList.remove('active'));
      sw.classList.add('active');
      builder.setColor(hex);
    };
    paletteEl.appendChild(sw);
  });

  $('btn-rotate').onclick = () => builder.rotate();
  $('btn-undo').onclick = () => builder.undo();
  $('btn-clear').onclick = () => builder.clearAll();
  const syncBtn = $('btn-sync-build');
  if (syncBtn) syncBtn.onclick = () => builder.syncAll?.();

  return {
    setCoins, setHp, setStage, setTimer, updateLeaderboard, toast, showGameToast, flashOof,
    addChat, showFinish, setBuildMode, setMuteIcon,
    focusChat: () => chatInput.focus(),
    selectTool: (t) => document.getElementById(`tool-${t}`)?.click(),
  };
}
