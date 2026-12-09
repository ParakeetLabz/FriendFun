// VoxelRush multiplayer client. Real players only — no bots.
// const net = await mpJoin('stealablob', 'quick' | 'ABC12', { look, onJoin, onLeave, onState, onEvent, onHost, onClose });
// net.id, net.seat, net.name, net.isHost(), net.players (Map id → {id,seat,name,look}), net.state(d), net.event(d, toId?), net.close()
import { token, user } from './account.js?v=1';
import { resolveLook } from './items.js?v=1';
import { adminMsg } from './admin-msg.js?v=1';
const fixLook = p => { if (p && p.look && /^sk_/.test(p.look.skin || '')) p.look = resolveLook(p.look); return p; };
export const ROOM_RE = /^[A-Z0-9]{3,8}$/;
export const newCode = () => Array.from(crypto.getRandomValues(new Uint8Array(5)), b => 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'[b % 31]).join('');
export function roomFromURL() { const q = new URLSearchParams(location.search); const r = (q.get('room') || '').toUpperCase(); return q.get('mp') === 'quick' ? 'quick' : ROOM_RE.test(r) ? r : null; }

function open(game, room, o) {
  return new Promise((res, rej) => {
    const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
    const t = token(); const ws = new WebSocket(`${proto}//${location.host}/mp/${game}/${room}${t ? '?t=' + encodeURIComponent(t) : ''}`);
    let done = false; const fail = (m, code) => { if (!done) { done = true; const e = new Error(m); e.code = code || m; rej(e); } };
    const WHY = { kicked: 'You were removed from this room by an admin. Try again in a few minutes.', locked: 'That room is locked right now' };
    const timer = setTimeout(() => { fail('timeout'); try { ws.close(); } catch { } }, 9000);
    ws.onopen = () => (window.__vrOnline = (window.__vrOnline || 0) + 1, ws._on = 1, ws.send(JSON.stringify({ t: 'hi', name: o.name || localStorage.getItem('voxelrush_guest') || '', look: o.look })));
    ws.onerror = () => fail('Can\u2019t reach multiplayer');
    ws.onclose = e => { clearTimeout(timer); if (ws._on) { ws._on = 0; window.__vrOnline = Math.max(0, (window.__vrOnline || 1) - 1); } if (!done) { if (e.code === 4003) fail(WHY.kicked, 'kicked'); else if (e.code === 4005) fail(WHY.locked, 'locked'); else fail(e.code === 4001 ? 'full' : 'closed'); } else net && net._closed(e); };
    let net = null, host = null;
    ws.onmessage = ev => {
      let m; try { m = JSON.parse(ev.data); } catch { return; }
      if (m.t === 'err' && m.m === 'full') return fail('full');
      if (m.t === 'err' && WHY[m.m]) return fail(WHY[m.m], m.m);
      if (m.t === 'adm') { adminMsg(m.id, m.m, { kick: m.kick, close: m.close, coins: m.coins }); return; }
      if (m.t === 'welcome') {
        done = true; clearTimeout(timer);
        const players = new Map(m.players.map(p => [p.id, fixLook(p)]));
        host = m.host;
        net = {
          ws, game, room, id: m.id, seat: m.seat, name: m.name, signed: m.signed, players,
          isHost: () => host === m.id, host: () => host,
          state(d) { if (ws.readyState === 1) ws.send(JSON.stringify({ t: 's', d })); },
          event(d, to) { if (ws.readyState === 1) ws.send(JSON.stringify(to ? { t: 'e', d, to } : { t: 'e', d })); },
          close() { try { ws.close(1000); } catch { } },
          _closed(e) { o.onClose && o.onClose(e); },
        };
        if (!m.signed) localStorage.setItem('voxelrush_guest', m.name);
        import('./social.js?v=1').then(s => s.presence(game, room)).catch(() => { });
        res(net); return;
      }
      if (!net) return;
      if (m.t === 'join') { fixLook(m.p); net.players.set(m.p.id, m.p); o.onJoin && o.onJoin(m.p); }
      else if (m.t === 'leave') { const p = net.players.get(m.id); net.players.delete(m.id); o.onLeave && o.onLeave(p || { id: m.id }); }
      else if (m.t === 'host') { host = m.id; o.onHost && o.onHost(m.id); }
      else if (m.t === 's') o.onState && o.onState(m.id, m.d);
      else if (m.t === 'e') o.onEvent && o.onEvent(m.id, m.d);
    };
  });
}

export async function mpJoin(game, room, o = {}) {
  if (room !== 'quick') return open(game, room, o);
  for (let i = 1; i <= 12; i++) {
    try { return await open(game, 'QP' + i, o); }
    catch (e) { if (e.message !== 'full' && e.code !== 'locked') throw e; }
  }
  throw new Error('All quick-play rooms are full — make a private room');
}

// small lobby overlay: Play solo / Quick play / Create room / Join with code. Calls go(room|null).
export function lobbyButtons(host, game, label = 'Play online') {
  const box = document.createElement('div'); box.className = 'mp-box';
  box.innerHTML = `<div class="mp-h">${label}${user() ? '' : ' <small>(as a guest — sign in on the home page to use your name)</small>'}</div>
  <div class="mp-row"><button class="btn mp-q">Quick play</button><button class="btn mp-c">New room</button></div>
  <div class="mp-row"><input class="mp-in" maxlength="8" placeholder="Room code" autocapitalize="characters"><button class="btn mp-j">Join</button></div><div class="mp-err"></div>`;
  if (!document.getElementById('mp-css')) { const s = document.createElement('style'); s.id = 'mp-css'; s.textContent = `.mp-box{margin-top:14px;border-top:1px solid var(--line);padding-top:12px}.mp-h{font-weight:800;margin-bottom:8px}.mp-h small{font-weight:500;color:var(--muted)}.mp-row{display:flex;gap:8px;justify-content:center;margin:6px 0}.mp-row .btn{padding:10px 14px;font-size:15px}.mp-in{width:120px;background:var(--panel2);border:1px solid var(--line);color:var(--text);border-radius:10px;padding:10px;font-size:16px;text-transform:uppercase}.mp-err{color:#ff8a8a;font-size:13px;min-height:16px}`; document.head.appendChild(s); }
  const q = s => box.querySelector(s), nav = r => { location.search = r === 'quick' ? '?mp=quick' : '?room=' + r; };
  q('.mp-q').onclick = () => nav('quick'); q('.mp-c').onclick = () => nav(newCode());
  q('.mp-j').onclick = () => { const r = q('.mp-in').value.trim().toUpperCase(); if (!ROOM_RE.test(r)) { q('.mp-err').textContent = 'Codes are 4–8 letters/numbers'; return; } nav(r); };
  host.appendChild(box); return box;
}
