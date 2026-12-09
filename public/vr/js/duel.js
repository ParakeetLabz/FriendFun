// VoxelRush 1v1 helper: "Play vs a player" (real online match, 2 players, via mp.js rooms) or "Play vs Bot".
// Bots only appear when the player picks "Play vs Bot". Online rooms never get bots.
//
// import { duelMenu } from '../duel.js?v=1';
// duelMenu({
//   game: 'paddleduel', title: 'Paddle Duel',
//   onBot(),                         // player chose "Play vs Bot" → start your local game; label the opponent "Bot"
//   onOnline(d),                     // a real opponent is here. d = { net, side: 0|1, me: name, opp: name, send(obj), state(obj) }
//                                    //   side 0 = first player (acts as the match authority), side 1 = second player
//   onMsg(d, msg), onState(d, st),   // opponent's net.event / net.state payloads
//   onOppLeft(d),                    // opponent disconnected → end the match (call G.over or show the menu again)
// });
// The menu also opens itself when the page URL has ?room=CODE or ?mp=quick (share links).
// Call menu.show() again from your game-over flow if you want the chooser back (it is shown on load automatically).
import { mpJoin, newCode, ROOM_RE, roomFromURL } from './mp.js?v=1';
import { user } from './account.js?v=1';

const CSS = `.dl-ov{position:fixed;inset:0;z-index:20;display:flex;align-items:center;justify-content:center;background:rgba(5,8,18,.82);padding:20px}
.dl-ov.hide{display:none}.dl-p{background:var(--panel);border:1px solid var(--line);border-radius:18px;padding:22px;max-width:360px;width:100%;text-align:center}
.dl-p h2{font-size:26px;margin-bottom:12px}.dl-p p{color:var(--muted);font-size:14px;line-height:1.45;margin:6px 0}.dl-b{display:block;width:100%;margin-top:10px;border:0;border-radius:12px;padding:14px;font-size:17px;font-weight:900;cursor:pointer}
.dl-pl{background:var(--cool);color:#04201d}.dl-bt{background:var(--hot);color:#1a0a00}.dl-s{background:var(--panel2);color:var(--text);border:1px solid var(--line)!important}
.dl-row{display:flex;gap:8px;margin-top:10px}.dl-row input{flex:1;min-width:0;background:var(--panel2);border:1px solid var(--line);color:var(--text);border-radius:12px;padding:12px;font-size:16px;text-transform:uppercase}
.dl-row .dl-b{margin:0;width:auto;padding:12px 16px}.dl-code{font-size:30px;font-weight:900;letter-spacing:4px;color:var(--yel);margin:8px 0}.dl-err{color:#ff8a8a;font-size:13px;min-height:16px;margin-top:8px}
.dl-tag{position:fixed;top:58px;left:50%;transform:translateX(-50%);z-index:6;background:rgba(20,27,51,.88);border:1px solid var(--line);border-radius:999px;padding:6px 14px;font-weight:800;font-size:13px;white-space:nowrap;pointer-events:none}`;

const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

export function duelMenu(o) {
  if (!document.getElementById('dl-css')) { const s = document.createElement('style'); s.id = 'dl-css'; s.textContent = CSS; document.head.appendChild(s); }
  const ov = document.createElement('div'); ov.className = 'dl-ov'; document.body.appendChild(ov);
  const tag = document.createElement('div'); tag.className = 'dl-tag'; tag.style.display = 'none'; document.body.appendChild(tag);
  let d = null, cancelled = false;
  const menu = { show, hide: () => ov.classList.add('hide'), get duel() { return d; }, setTag(t) { tag.textContent = t; tag.style.display = t ? '' : 'none'; } };

  function show() {
    leave(); cancelled = false; ov.classList.remove('hide'); menu.setTag('');
    ov.innerHTML = `<div class="dl-p"><h2>${esc(o.title)}</h2><p>Who do you want to play?</p>
      <button class="dl-b dl-pl" id="dlP">Play vs a player</button>
      <button class="dl-b dl-bt" id="dlB">Play vs Bot</button>
      <p style="margin-top:12px"><a href="../index.html" style="color:var(--muted)">← VoxelRush</a></p></div>`;
    ov.querySelector('#dlB').onclick = () => { ov.classList.add('hide'); menu.setTag('You vs Bot'); o.onBot(); };
    ov.querySelector('#dlP').onclick = online;
  }
  function online() {
    ov.innerHTML = `<div class="dl-p"><h2>Play vs a player</h2><p>Real people only.${user() ? '' : ' You\u2019ll play as a guest — sign in on the home page to use your name.'}</p>
      <button class="dl-b dl-pl" id="dlQ">Quick match</button>
      <button class="dl-b dl-s" id="dlN">Make a room for a friend</button>
      <div class="dl-row"><input id="dlC" maxlength="8" placeholder="Room code" autocapitalize="characters"><button class="dl-b dl-s" id="dlJ">Join</button></div>
      <div class="dl-err" id="dlE"></div><button class="dl-b dl-s" id="dlX">Back</button></div>`;
    const $ = s => ov.querySelector(s);
    $('#dlQ').onclick = () => connect('quick');
    $('#dlN').onclick = () => connect(newCode());
    $('#dlJ').onclick = () => { const r = $('#dlC').value.trim().toUpperCase(); if (!ROOM_RE.test(r)) { $('#dlE').textContent = 'Codes are 4\u20138 letters or numbers'; return; } connect(r); };
    $('#dlX').onclick = show;
  }
  function waiting(code, quick) {
    const link = location.origin + location.pathname + '?room=' + code;
    ov.innerHTML = `<div class="dl-p"><h2>Waiting for a player\u2026</h2>${quick ? '<p>Looking for someone to play.</p>' : `<p>Send this code or link to a friend:</p><div class="dl-code">${esc(code)}</div>
      <button class="dl-b dl-s" id="dlL">Copy link</button>`}<div class="dl-err" id="dlE"></div><button class="dl-b dl-s" id="dlX">Cancel</button></div>`;
    const l = ov.querySelector('#dlL'); if (l) l.onclick = async () => { try { if (navigator.share) await navigator.share({ title: o.title, url: link }); else { await navigator.clipboard.writeText(link); l.textContent = 'Copied!'; } } catch { } };
    ov.querySelector('#dlX').onclick = () => { cancelled = true; show(); };
  }
  function err(m) { online(); const e = ov.querySelector('#dlE'); if (e) e.textContent = m; }

  async function joinOne(room, handlers) {
    const net = await mpJoin(o.game, room, handlers);
    if (net.players.size >= 2) { net.close(); throw new Error('full'); }
    return net;
  }
  async function connect(room) {
    ov.innerHTML = `<div class="dl-p"><h2>Connecting\u2026</h2></div>`;
    const quick = room === 'quick';
    let net = null, started = false;
    const handlers = {
      onJoin(p) { if (!net || started) return; if (net.players.size > 1) return; begin(p); },
      onLeave(p) { if (d && d.oppId === p.id) { const dd = d; d = null; menu.setTag(''); try { net.close(); } catch { } o.onOppLeft ? o.onOppLeft(dd) : show(); } },
      onEvent(id, m) { if (d && id === d.oppId && o.onMsg) o.onMsg(d, m); },
      onState(id, s) { if (d && id === d.oppId && o.onState) o.onState(d, s); },
      onClose() { if (d) { const dd = d; d = null; menu.setTag(''); o.onOppLeft ? o.onOppLeft(dd) : show(); } },
    };
    try {
      if (quick) {
        let lastErr = null;
        for (let i = 1; i <= 40 && !net; i++) { try { net = await joinOne('DQ' + i, handlers); } catch (e) { lastErr = e; if (e.message !== 'full') break; } }
        if (!net) throw lastErr || new Error('No free match rooms right now — make a room for a friend');
      } else net = await joinOne(room, handlers);
    } catch (e) { return err(e.message === 'full' ? 'That room already has two players' : e.message || 'Can\u2019t reach multiplayer'); }
    if (cancelled) { net.close(); return; }
    menu._net = net;
    function begin(opp) {
      if (started || cancelled) return; started = true;
      const side = net.seat < opp.seat ? 0 : 1;
      d = { net, side, me: net.name, opp: opp.name || 'Player', oppId: opp.id, send: m => net.event(m, opp.id), state: s => net.state(s) };
      ov.classList.add('hide'); menu.setTag(side === 0 ? `${net.name} vs ${d.opp}` : `${d.opp} vs ${net.name}`);
      o.onOnline(d);
    }
    const first = [...net.players.values()][0];
    if (first) begin(first); else waiting(quick ? '' : room, quick);
  }
  function leave() { if (menu._net) { try { menu._net.close(); } catch { } menu._net = null; } d = null; }

  const r = roomFromURL();
  if (r) { history.replaceState(null, '', location.pathname); ov.classList.remove('hide'); connect(r); } else show();
  return menu;
}
