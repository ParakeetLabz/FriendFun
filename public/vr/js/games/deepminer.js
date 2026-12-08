// Deep Miner — idle mine: miners dig ore, the lift hauls it up, the cart sells it. Hire managers to automate, dig deeper for richer ore.
import { game, T, rand, pick } from '../vr.js?v=1';
import { M } from '../models.js?v=1';
// ---- shared sim/idle UI kit (inlined per game) ----
const SKEY = id => 'voxelrush_' + id + '_v1';
const loadS = id => { try { return JSON.parse(localStorage.getItem(SKEY(id)) || 'null'); } catch (e) { return null; } };
const saveS = (id, s) => { try { localStorage.setItem(SKEY(id), JSON.stringify(s)); } catch (e) {} };
const bumpBest = (id, v) => { try { const k = 'voxelrush_best_' + id, b = localStorage.getItem(k); if (v > 0 && (b == null || v > +b)) localStorage.setItem(k, Math.floor(v)); } catch (e) {} };
const UNITS = ['K', 'M', 'B', 'T', 'Qa', 'Qi', 'Sx', 'Sp', 'Oc', 'No', 'Dc'];
const fmtN = n => { if (!isFinite(n)) return '∞'; const neg = n < 0; n = Math.abs(n); let s; if (n < 1000) s = n < 10 && n % 1 ? n.toFixed(1) : '' + Math.floor(n); else { let i = -1; while (n >= 1000 && i < UNITS.length - 1) { n /= 1000; i++; } s = (n < 10 ? n.toFixed(2) : n < 100 ? n.toFixed(1) : n.toFixed(0)) + UNITS[i]; } return (neg ? '-' : '') + s; };
const fmtT = s => { s = Math.floor(s); const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60); return h ? h + 'h ' + m + 'm' : m ? m + 'm ' + (s % 60) + 's' : s + 's'; };
const UI_CSS = `
#b8ui{position:fixed;inset:0;pointer-events:none;z-index:6;font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;color:#eef2ff}
#b8ui *{box-sizing:border-box}
.b8top{position:absolute;top:calc(58px + env(safe-area-inset-top));left:8px;right:8px;display:flex;gap:6px;flex-wrap:wrap;justify-content:center}
.b8chip{background:rgba(14,20,42,.84);border:1px solid #2f3b70;border-radius:11px;padding:5px 10px;font-weight:800;font-size:13px;display:flex;gap:6px;align-items:center;box-shadow:0 3px 0 rgba(0,0,0,.25);font-variant-numeric:tabular-nums}
.b8chip i{width:12px;height:12px;border-radius:4px;display:inline-block;box-shadow:inset 0 -3px 0 rgba(0,0,0,.3),inset 0 2px 0 rgba(255,255,255,.35)}
.b8dock{pointer-events:auto;position:absolute;left:0;right:0;bottom:0;height:41%;max-height:380px;min-height:220px;background:linear-gradient(#1a2350,#0d1330);border-top:2px solid #34407a;border-radius:18px 18px 0 0;display:flex;flex-direction:column;padding-bottom:env(safe-area-inset-bottom);box-shadow:0 -8px 24px rgba(0,0,0,.35)}
@media (min-width:760px) and (min-aspect-ratio:1/1){.b8dock{left:auto;top:62px;right:10px;bottom:10px;width:350px;height:auto;max-height:none;border-radius:18px;border:2px solid #34407a}}
.b8tabs{display:flex;gap:5px;padding:8px 8px 5px}
.b8tab{flex:1;background:#141b3a;border:1px solid #2f3b70;color:#98a3c7;border-radius:10px;padding:7px 2px;font-weight:800;font-size:12.5px;cursor:pointer;white-space:nowrap;position:relative}
.b8tab.on{background:#ffd23f;color:#2a1c00;border-color:#ffd23f;box-shadow:0 3px 0 #b8901a}
.b8tab .dot{position:absolute;top:-3px;right:-3px;width:10px;height:10px;border-radius:50%;background:#ff4f9a;display:none}
.b8tab.alert .dot{display:block}
.b8list{flex:1;overflow-y:auto;padding:3px 8px 10px;display:flex;flex-direction:column;gap:6px;touch-action:pan-y;-webkit-overflow-scrolling:touch}
.b8card{display:flex;align-items:center;gap:9px;background:linear-gradient(#222c5a,#1a2249);border:1px solid #2f3b70;border-radius:13px;padding:7px 8px;min-height:52px}
.b8card.lock{opacity:.55}
.b8card.kbsel{outline:2px solid #ffd23f;outline-offset:1px;box-shadow:0 0 14px rgba(255,210,63,.45)}
.b8ic{width:40px;height:40px;border-radius:10px;flex:none;display:grid;place-items:center;font-weight:900;color:#fff;font-size:15px;box-shadow:inset 0 -5px 0 rgba(0,0,0,.28),inset 0 4px 0 rgba(255,255,255,.22);text-shadow:0 1px 0 rgba(0,0,0,.4);background-size:cover}
.b8nm{flex:1;min-width:0;line-height:1.2}.b8nm b{font-size:14px;display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.b8nm small{color:#a3add2;font-size:11.5px;display:block}
.b8nm .lv{color:#ffd23f;font-weight:900;font-size:12px;margin-left:4px}
.b8btn{background:#ff7a1a;color:#1a0a00;border:0;border-radius:10px;font-weight:900;padding:8px 9px;font-size:13px;min-width:78px;cursor:pointer;box-shadow:0 3px 0 #a84a08;font-family:inherit;line-height:1.1}
.b8btn small{display:block;font-size:10px;font-weight:800;opacity:.8}
.b8btn.g{background:#3fd65a;box-shadow:0 3px 0 #23893a;color:#04200b}.b8btn.b{background:#21d4c4;box-shadow:0 3px 0 #13877d;color:#03201d}.b8btn.r{background:#ff4f6a;box-shadow:0 3px 0 #9c2236;color:#fff}
.b8b2{min-width:62px;padding:8px 6px}
.b8btn:disabled{background:#2a3566;color:#7882a8;box-shadow:0 3px 0 #1a2147;cursor:default}
.b8btn:active:not(:disabled){transform:translateY(2px);box-shadow:0 1px 0 rgba(0,0,0,.4)}
.b8bar{height:7px;border-radius:5px;background:#0c1128;overflow:hidden;margin-top:4px}.b8bar>div{height:100%;border-radius:5px;background:linear-gradient(90deg,#3fd65a,#c6ff6b)}
.b8txt{color:#a3add2;font-size:13px;line-height:1.45;padding:4px 4px}
.b8txt b{color:#eef2ff}
.b8toast{position:absolute;left:50%;top:calc(104px + env(safe-area-inset-top));transform:translateX(-50%);background:rgba(255,210,63,.96);color:#2a1c00;font-weight:900;padding:9px 16px;border-radius:12px;font-size:14px;box-shadow:0 5px 0 #b8901a,0 8px 20px rgba(0,0,0,.35);transition:opacity .3s,transform .3s;opacity:0;width:max-content;max-width:92%;text-align:center}
.b8toast.on{opacity:1;transform:translateX(-50%) translateY(4px)}
.b8pop{position:absolute;font-weight:900;font-size:17px;pointer-events:none;text-shadow:0 2px 0 rgba(0,0,0,.45),0 0 8px rgba(0,0,0,.3);animation:b8up 1s ease-out forwards;white-space:nowrap;transform:translate(-50%,-50%)}
@keyframes b8up{0%{opacity:0;margin-top:6px;scale:.6}15%{opacity:1;scale:1.15}100%{opacity:0;margin-top:-56px;scale:1}}
.b8big{pointer-events:auto;position:absolute;border:0;border-radius:16px;font-weight:900;font-size:16px;padding:12px 16px;cursor:pointer;box-shadow:0 4px 0 rgba(0,0,0,.35);font-family:inherit}
`;
function mkUI(o = {}) {
  const st = document.createElement('style'); st.textContent = UI_CSS + (o.css || ''); document.head.appendChild(st);
  const root = document.createElement('div'); root.id = 'b8ui';
  root.innerHTML = `<div class="b8top"></div><div class="b8toast"></div>${o.noDock ? '' : '<div class="b8dock"><div class="b8tabs"></div><div class="b8list"></div></div>'}`;
  document.body.appendChild(root);
  const q = s => root.querySelector(s);
  const U = { root, top: q('.b8top'), dock: q('.b8dock'), tabsEl: q('.b8tabs'), list: q('.b8list'), tab: null, cards: {}, chipEls: {}, tabFns: {} };
  let toastT = 0;
  U.toast = (msg, ms = 2200) => { const t = q('.b8toast'); t.textContent = msg; t.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('on'), ms); };
  U.pop = (x, y, txt, col = '#ffd23f', size) => { const d = document.createElement('div'); d.className = 'b8pop'; d.textContent = txt; d.style.left = x + 'px'; d.style.top = y + 'px'; d.style.color = col; if (size) d.style.fontSize = size + 'px'; root.appendChild(d); setTimeout(() => d.remove(), 1000); };
  U.chips = defs => { U.top.innerHTML = ''; U.chipEls = {}; defs.forEach(([k, col]) => { const c = document.createElement('div'); c.className = 'b8chip'; c.innerHTML = `<i style="background:${col}"></i><span></span>`; U.top.appendChild(c); U.chipEls[k] = c.lastChild; }); };
  U.chip = (k, v) => { const e = U.chipEls[k]; if (e && e.textContent !== v) e.textContent = v; };
  U.tabs = names => { U.tabsEl.innerHTML = ''; names.forEach(n => { const b = document.createElement('button'); b.className = 'b8tab'; b.innerHTML = n + '<span class="dot"></span>'; b.dataset.t = n; b.onclick = () => U.show(n); U.tabsEl.appendChild(b); }); };
  U.alert = (n, on) => { const b = U.tabsEl && U.tabsEl.querySelector(`[data-t="${n}"]`); if (b) b.classList.toggle('alert', !!on); };
  U.show = n => { U.tab = n; U.list.innerHTML = ''; U.cards = {}; U.tabsEl.querySelectorAll('.b8tab').forEach(b => b.classList.toggle('on', b.dataset.t === n)); U.list.scrollTop = 0; U.refresh(); };
  // items: [{k, ic:{c,t,img}, n, lv, d, b:{t,s,cls,dis,fn}, bar, lock, html}]
  U.render = items => {
    const keys = new Set();
    items.forEach((it, i) => {
      keys.add(it.k); let c = U.cards[it.k];
      if (!c) {
        c = document.createElement('div'); c.className = it.html != null ? 'b8txt' : 'b8card';
        if (it.html == null) c.innerHTML = `<div class="b8ic"></div><div class="b8nm"><b></b><small></small><div class="b8bar" style="display:none"><div></div></div></div><button class="b8btn b8b2" style="display:none"></button><button class="b8btn"></button>`;
        U.cards[it.k] = c; c._fn = null;
        if (it.html == null) { c.lastChild.onclick = e => { e.stopPropagation(); c._fn && c._fn(e); U.refresh(); }; c.children[2].onclick = e => { e.stopPropagation(); c._fn2 && c._fn2(e); U.refresh(); }; }
      }
      if (U.list.children[i] !== c) U.list.insertBefore(c, U.list.children[i] || null);
      if (it.html != null) { if (c._h !== it.html) { c.innerHTML = it.html; c._h = it.html; } return; }
      const ic = c.firstChild, nm = c.children[1], bt = c.lastChild;
      const icK = (it.ic && (it.ic.img || it.ic.c + it.ic.t)) || '';
      if (c._ic !== icK) { c._ic = icK; if (it.ic.img) { ic.style.background = `url(${it.ic.img}) center/cover`; ic.textContent = ''; } else { ic.style.background = it.ic.c; ic.textContent = it.ic.t || ''; } }
      const nh = it.n + (it.lv != null ? `<span class="lv">${it.lv}</span>` : '');
      if (nm.firstChild._h !== nh) { nm.firstChild.innerHTML = nh; nm.firstChild._h = nh; }
      if (nm.children[1].textContent !== (it.d || '')) nm.children[1].textContent = it.d || '';
      const bar = nm.children[2]; if (it.bar != null) { bar.style.display = ''; bar.firstChild.style.width = Math.max(0, Math.min(1, it.bar)) * 100 + '%'; } else bar.style.display = 'none';
      c.classList.toggle('lock', !!it.lock);
      if (it.b) { bt.style.display = ''; const bh = it.b.t + (it.b.s ? `<small>${it.b.s}</small>` : ''); if (bt._h !== bh) { bt.innerHTML = bh; bt._h = bh; } bt.className = 'b8btn ' + (it.b.cls || ''); bt.disabled = !!it.b.dis; c._fn = it.b.fn; } else bt.style.display = 'none';
      const b2 = c.children[2]; if (it.b2) { b2.style.display = ''; const bh = it.b2.t + (it.b2.s ? `<small>${it.b2.s}</small>` : ''); if (b2._h !== bh) { b2.innerHTML = bh; b2._h = bh; } b2.className = 'b8btn b8b2 ' + (it.b2.cls || ''); b2.disabled = !!it.b2.dis; c._fn2 = it.b2.fn; } else b2.style.display = 'none';
    });
    for (const k in U.cards) if (!keys.has(k)) { U.cards[k].remove(); delete U.cards[k]; }
  };
  U.refresh = () => { const f = U.tabFns[U.tab]; if (f) U.render(f()); };
  U.dockRect = () => { if (!U.dock || U.dock.style.display === 'none') return { side: 0, bottom: 0 }; const r = U.dock.getBoundingClientRect(); return r.left > innerWidth * 0.3 ? { side: innerWidth - r.left + 10, bottom: 0 } : { side: 0, bottom: innerHeight - r.top }; };
  U.layout = () => { const r = U.dockRect(); U.top.style.right = (8 + r.side) + 'px'; root.querySelector('.b8toast').style.left = ((innerWidth - r.side) / 2) + 'px'; return r; };
  addEventListener('resize', () => U.layout()); setTimeout(() => U.layout(), 0);
  // two-tap confirm helper for reset
  let armed = 0; U.confirm = (key, fn) => { const now = Date.now(); if (armed && armed.k === key && now - armed.t < 10000) { armed = 0; fn(); } else { armed = { k: key, t: now }; U.toast('Tap again to confirm'); } };
  return U;
}
// "More" tab content shared by every game: score, save-and-end, reset
function moreItems(U, o) {
  return [
    { k: 'm-score', html: `<b>Score:</b> ${o.scoreName} <b>${fmtN(o.score)}</b><br>${o.extra || ''}Progress saves automatically on this device. Ending the session records your score as a best; you can keep going after.` },
    { k: 'm-end', ic: { c: '#3d7bff', t: '★' }, n: 'Save & end session', d: 'Record ' + fmtN(o.score) + ' as your score', b: { t: 'End', cls: 'b', fn: o.end } },
    { k: 'm-reset', ic: { c: '#ff4f6a', t: '!' }, n: 'Reset progress', d: 'Start over from scratch', b: { t: 'Reset', cls: 'r', fn: () => U.confirm('reset', o.reset) } },
  ];
}
// tiny canvas-drawn icon cache → dataURL
const _icons = {};
function icon(key, draw, bg) {
  if (_icons[key]) return _icons[key];
  const c = document.createElement('canvas'); c.width = c.height = 80; const g = c.getContext('2d');
  const gr = g.createLinearGradient(0, 0, 0, 80); gr.addColorStop(0, bg || '#3d4f9a'); gr.addColorStop(1, '#1a2249'); g.fillStyle = gr; g.fillRect(0, 0, 80, 80);
  g.save(); draw(g); g.restore();
  return (_icons[key] = c.toDataURL());
}
// shift a perspective camera's image so the scene centres in the area not covered by the dock
function frameCam(G, U) { const r = U.layout(), w = innerWidth, h = innerHeight; G.camera.setViewOffset(w, h, r.side / 2, r.bottom / 2 - 22, w, h); }
const at = (o, x = 0, y = 0, z = 0, par) => { o.position.set(x, y, z); if (par) par.add(o); return o; };
// ---- end kit ----
const ID = 'deepminer';
const ORES = [['Coal', 0x2b2b33, 1], ['Copper', 0xd9773a, 4], ['Iron', 0xb8c0cc, 15], ['Silver', 0xe8f0ff, 55], ['Gold', 0xffcc33, 200], ['Jade', 0x3fd68a, 750], ['Ruby', 0xff3a5a, 2800], ['Diamond', 0x9ff6ff, 10500]];
const SH_COST = i => 60 * Math.pow(14, i), MGR_COST = i => 120 * Math.pow(10, i);
const DY = 3.4, Y0 = -3.2, XW = 4.4, XS = -3.9, XE = -6.2, XWH = 4.6, XPILE = -4.6;
let rushT = 0, rushCd = 0, kbSel = 0, S, U, G0, saveT = 0, world, shafts = [], lift, cart, camY = -3, camT = -3, parts = [];
const fresh = () => ({ cash: 20, total: 0, sh: [{ lv: 1, mgr: 0, n: 0, v: 0 }], el: { lv: 1, mgr: 0 }, wh: { lv: 1, mgr: 0 }, pileN: 0, pileV: 0, t: Date.now() });
const save = () => { S.t = Date.now(); saveS(ID, S); };
const shLoad = s => Math.floor(6 * Math.pow(1.2, s.lv - 1));
const shDur = s => 4.2 / (1 + 0.025 * (s.lv - 1));
const oreVal = (i, s) => ORES[i][2] * (1 + 0.08 * (s.lv - 1));
const shUp = (i, s) => Math.ceil(12 * Math.pow(6, i) * Math.pow(1.16, s.lv - 1));
const elCap = () => Math.floor(22 * Math.pow(1.24, S.el.lv - 1));
const elSpeed = () => 3.2 * (1 + 0.05 * (S.el.lv - 1));
const whCap = () => Math.floor(22 * Math.pow(1.24, S.wh.lv - 1));
const whDur = () => 5.2 / (1 + 0.04 * (S.wh.lv - 1));
const elUp = () => Math.ceil(40 * Math.pow(1.19, S.el.lv - 1)), whUp = () => Math.ceil(40 * Math.pow(1.19, S.wh.lv - 1));
const shY = i => Y0 - i * DY;
const earn = v => { S.cash += v; S.total += v; };
// ---------- models ----------
// ---- shared voxel people (inlined) ----
const mat = M.mat;
function person(o) {
  const g = new T.Group(), body = new T.Group(); g.add(body);
  const skin = mat(o.skin ?? 0xf2c29a), cloth = mat(o.shirt), pants = mat(o.pants ?? 0x3a4a7a);
  for (const sx of [-1, 1]) { const l = at(new T.Mesh(M.rbox(0.22, 0.45, 0.24, 0.07), pants), sx * 0.14, 0.24, 0, body); l.name = sx < 0 ? 'll' : 'lr'; at(new T.Mesh(M.rbox(0.26, 0.12, 0.32, 0.05), mat(0x3a2a1a)), sx * 0.14, 0.05, 0.04, body); }
  at(new T.Mesh(M.rbox(0.6, 0.55, 0.38, 0.12), cloth), 0, 0.72, 0, body);
  if (o.tie) at(new T.Mesh(M.rbox(0.08, 0.32, 0.04, 0.02), mat(0xff3a5a)), 0, 0.74, 0.2, body);
  if (o.straps) for (const sx of [-1, 1]) at(new T.Mesh(M.rbox(0.07, 0.55, 0.04, 0.02), mat(0x3a5a9a)), sx * 0.16, 0.72, 0.19, body);
  const head = new T.Group(); head.position.y = 1.22; body.add(head);
  at(new T.Mesh(M.rbox(0.5, 0.48, 0.46, 0.16), skin), 0, 0, 0, head);
  M.face(head, -0.02, 0.235, 0.6, { mouth: true });
  if (o.beard) at(new T.Mesh(M.rbox(0.46, 0.2, 0.12, 0.06), mat(o.beard)), 0, -0.2, 0.2, head);
  if (o.helmet) { at(new T.Mesh(new T.SphereGeometry(0.31, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), mat(0xffcc22, { r: 0.35 })), 0, 0.14, 0, head); at(new T.Mesh(new T.CylinderGeometry(0.36, 0.36, 0.04, 16), mat(0xe8b41a)), 0, 0.14, 0, head);
    at(new T.Mesh(new T.CylinderGeometry(0.07, 0.07, 0.06, 10), mat(0xfff6c0, { e: 0xfff2a0, ei: 1.5 })), 0, 0.3, 0.26, head).rotation.x = Math.PI / 2; }
  if (o.hat) { at(new T.Mesh(new T.CylinderGeometry(0.2, 0.22, 0.28, 14), mat(0x22222a)), 0, 0.38, 0, head); at(new T.Mesh(new T.CylinderGeometry(0.34, 0.34, 0.04, 16), mat(0x22222a)), 0, 0.25, 0, head); }
  const arm = new T.Group(); arm.position.set(0.38, 0.95, 0); body.add(arm); at(new T.Mesh(M.rbox(0.18, 0.45, 0.2, 0.06), cloth), 0, -0.2, 0, arm); at(new T.Mesh(M.rbox(0.17, 0.14, 0.18, 0.05), skin), 0, -0.45, 0, arm);
  const arm2 = arm.clone(); arm2.position.x = -0.38; body.add(arm2);
  if (o.pick) { const pk = new T.Group(); pk.position.set(0, -0.45, 0.05); arm.add(pk); at(new T.Mesh(new T.CylinderGeometry(0.035, 0.035, 0.8, 6), mat(0x8a5a2b)), 0, 0, 0.3, pk).rotation.x = Math.PI / 2; const hd = at(new T.Mesh(M.rbox(0.08, 0.5, 0.08, 0.03), mat(0x9aa3b5, { m: 0.6, r: 0.3 })), 0, 0, 0.68, pk); hd.rotation.x = 0.25; }
  if (o.sack) { g.userData.sack = at(new T.Mesh(new T.IcosahedronGeometry(0.26, 1), mat(0x9a7a4a, { flat: true })), 0, 0.85, -0.3, body); g.userData.sack.visible = false; }
  g.userData = Object.assign(g.userData, { body, arm, arm2, head }); return g;
}
function walkAnim(p, t, moving) { const s = moving ? Math.sin(t * 10) : 0, b = p.userData.body; b.getObjectByName('ll').rotation.x = s * 0.6; b.getObjectByName('lr').rotation.x = -s * 0.6; p.userData.arm2.rotation.x = -s * 0.5; b.position.y = moving ? Math.abs(Math.cos(t * 10)) * 0.05 : 0; }
function oreChunk(c) { const m = new T.Mesh(new T.OctahedronGeometry(0.22, 0), mat(c, { flat: true, r: 0.3, m: 0.3, e: c, ei: 0.15 })); return m; }
function buildWorld(G) {
  const sc = G.scene; world = new T.Group(); sc.add(world);
  // surface
  at(new T.Mesh(new T.BoxGeometry(20, 0.6, 8), mat(0x5cc85a, { r: 0.9 })), XE - 1.1 - 10, -0.3, 0, world); at(new T.Mesh(new T.BoxGeometry(30, 0.6, 8), mat(0x5cc85a, { r: 0.9 })), XE + 1.1 + 15, -0.3, 0, world);
  at(new T.Mesh(new T.BoxGeometry(2.2, 0.6, 5.6), mat(0x5cc85a, { r: 0.9 })), XE, -0.3, 4.2, world); at(new T.Mesh(new T.BoxGeometry(2.2, 0.6, 1.6), mat(0x5cc85a, { r: 0.9 })), XE, -0.3, -3.2, world);
  M.scatter(world, 'tree', 7, { area: [18, 1.5], cz: -2.5, avoid: (x) => Math.abs(x) < 9.5 });
  for (let i = 0; i < 4; i++) { const c = M.cloud({ op: 0.85 }); c.position.set(-16 + i * 11, 8 + (i % 2) * 1.5, -8); c.scale.setScalar(1.1); world.add(c); c.userData.cl = 1; }
  // warehouse
  const wh = new T.Group(); wh.position.set(XWH + 1.6, 0, -0.6); world.add(wh);
  at(new T.Mesh(M.rbox(3.6, 2.6, 3, 0.12), mat(0xc0503a)), 0, 1.3, 0, wh); at(new T.Mesh(M.rbox(3.9, 0.3, 3.3, 0.08), mat(0xf1e3c6)), 0, 2.7, 0, wh);
  const rf = at(new T.Mesh(new T.ConeGeometry(2.7, 1.2, 4), mat(0x6a2a24, { flat: true })), 0, 3.4, 0, wh); rf.rotation.y = Math.PI / 4; rf.scale.z = 0.8;
  at(new T.Mesh(M.rbox(1.4, 1.6, 0.1, 0.04), mat(0xf1e3c6)), 0, 0.8, 1.52, wh); for (const x of [-0.35, 0.35]) at(new T.Mesh(M.rbox(0.6, 1.4, 0.06, 0.02), mat(0x8a3a2a)), x, 0.8, 1.56, wh);
  const sign = at(new T.Mesh(M.rbox(1.8, 0.5, 0.1, 0.05), mat(0xffd23f)), 0, 2.2, 1.56, wh);
  for (let i = 0; i < 3; i++) at(M.coin(), -1.2 + i * 0.25, 0.25 + i * 0.05, 1.8, wh).rotation.y = 0.5;
  // headframe over lift
  const hf = new T.Group(); hf.position.set(XE, 0, 0); world.add(hf);
  const steel = mat(0x5a6a8a, { m: 0.5, r: 0.4 });
  for (const sx of [-1, 1]) { const leg = at(new T.Mesh(M.rbox(0.25, 5, 0.25, 0.06), steel), sx * 1.1, 2.5, 0, hf); leg.rotation.z = sx * 0.12; }
  at(new T.Mesh(M.rbox(2.4, 0.3, 0.6, 0.08), steel), 0, 4.9, 0, hf); const wheel = at(new T.Mesh(new T.TorusGeometry(0.55, 0.1, 8, 20), mat(0x2a3040, { m: 0.6 })), 0, 5.4, 0.3, hf); hf.userData.wheel = wheel;
  for (let i = 0; i < 5; i++) at(new T.Mesh(M.rbox(2.1 - i * 0.3, 0.12, 0.12, 0.03), steel), 0, 0.8 + i * 0.85, 0, hf);
  // surface pile + cart track
  at(new T.Mesh(M.rbox(17, 0.08, 0.5, 0.03), mat(0x6b4f3a)), 0.8, 0.06, 1.2, world);
  world.userData.pile = new T.Group(); world.userData.pile.position.set(XPILE, 0, 1.2); world.add(world.userData.pile);
  for (let i = 0; i < 10; i++) { const o = oreChunk(0x555566); o.position.set(rand(-0.5, 0.5), 0.15 + (i % 4) * 0.15, rand(-0.3, 0.3)); o.visible = false; world.userData.pile.add(o); }
  // underground backdrop
  world.userData.under = new T.Group(); world.add(world.userData.under);
  // lift shaft + cab
  lift = new T.Group(); world.add(lift);
  const cab = new T.Group(); lift.add(cab); lift.userData.cab = cab;
  at(new T.Mesh(M.rbox(1.7, 0.14, 1.4, 0.04), mat(0x3a4a6a, { m: 0.4 })), 0, 0, 0, cab); at(new T.Mesh(M.rbox(1.7, 0.14, 1.4, 0.04), mat(0x3a4a6a, { m: 0.4 })), 0, 2.1, 0, cab);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) at(new T.Mesh(M.rbox(0.1, 2.1, 0.1, 0.03), mat(0xffb000, { m: 0.4 })), sx * 0.78, 1.05, sz * 0.62, cab);
  const bin = at(new T.Mesh(M.rbox(1.1, 0.6, 0.9, 0.08), mat(0x8a5a2b)), 0, 0.4, 0, cab); cab.userData.load = at(new T.Mesh(new T.IcosahedronGeometry(0.4, 0), mat(0x666677, { flat: true })), 0, 0.7, 0, cab);
  const op = person({ shirt: 0x3d7bff, helmet: true }); op.scale.setScalar(0.75); op.position.set(0.45, 0.07, -0.3); cab.add(op); lift.userData.op = op;
  lift.userData.cable = at(new T.Mesh(new T.CylinderGeometry(0.03, 0.03, 1, 6), mat(0x22222a)), 0, 0, 0, lift);
  lift.userData.st = { y: 0, mode: 'idle', stop: 0, n: 0, v: 0, wait: 0 }; lift.position.set(XE, 0, 0);
  // cart
  cart = new T.Group(); world.add(cart); const cb = new T.Group(); cart.add(cb);
  at(new T.Mesh(M.rbox(1.3, 0.55, 0.8, 0.1), mat(0x8a93a8, { m: 0.5, r: 0.4 })), 0, 0.55, 0, cb); cb.userData = {};
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) at(new T.Mesh(new T.CylinderGeometry(0.17, 0.17, 0.1, 12), mat(0x22222a)), sx * 0.45, 0.17, sz * 0.42, cb).rotation.x = Math.PI / 2;
  cart.userData.load = at(new T.Mesh(new T.IcosahedronGeometry(0.38, 0), mat(0x666677, { flat: true })), 0, 0.85, 0, cb);
  const pusher = person({ shirt: 0x3fd65a, straps: true, helmet: true }); pusher.scale.setScalar(0.8); pusher.position.set(-1.05, 0, 0); pusher.rotation.y = Math.PI / 2; cart.add(pusher); cart.userData.p = pusher; cart.userData.cb = cb;
  cart.userData.st = { x: XPILE + 1.2, mode: 'idle', n: 0, v: 0, wait: 0 }; cart.position.set(XPILE + 1.2, 0, 1.2);
  // managers at surface (shown when hired)
  const mE = person({ shirt: 0x2a2a3a, tie: true, hat: true }); mE.scale.setScalar(0.85); mE.position.set(XE + 1.7, 0, 1.6); world.add(mE); world.userData.mE = mE;
  const mW = person({ shirt: 0x2a2a3a, tie: true, hat: true }); mW.scale.setScalar(0.85); mW.position.set(XWH - 0.4, 0, 1.8); world.add(mW); world.userData.mW = mW;
  // particle pool
  const pm = new T.InstancedMesh(new T.BoxGeometry(0.12, 0.12, 0.12), new T.MeshBasicMaterial(), 150); for (let i = 0; i < 150; i++) pm.setColorAt(i, new T.Color(1, 1, 1)); pm.count = 0; world.add(pm); world.userData.pm = pm;
  G.shade(world);
}
function buildShaft(i) {
  const g = new T.Group(); g.position.y = shY(i); world.add(g); const o = ORES[i];
  const rockC = new T.Color(0x6b4a33).lerp(new T.Color(0x2a2440), Math.min(1, i / 7));
  at(new T.Mesh(new T.BoxGeometry(40, DY, 1.2), mat(rockC, { r: 0.95 })), 0, DY / 2 - 0.5, -2.6, g); // back wall
  const fx0 = XE + 1.1, fx1 = XW + 1.4; at(new T.Mesh(M.rbox(fx1 - fx0, 0.5, 4, 0.08), mat(rockC.clone().multiplyScalar(0.8), { r: 0.95 })), (fx0 + fx1) / 2, -0.25, -0.2, g); // floor
  at(new T.Mesh(new T.BoxGeometry(12, DY, 4), mat(rockC.clone().multiplyScalar(0.9), { r: 0.95 })), XE - 1.1 - 6, DY / 2 - 0.5, -0.2, g); at(new T.Mesh(new T.BoxGeometry(14, DY, 4), mat(rockC.clone().multiplyScalar(0.9), { r: 0.95 })), XW + 1.3 + 7, DY / 2 - 0.5, -0.2, g);
  for (let k = 0; k < 6; k++) at(new T.Mesh(new T.IcosahedronGeometry(rand(0.15, 0.3), 0), mat(rockC.clone().multiplyScalar(1.3), { flat: true })), rand(-3, 3.5), rand(0.4, 2.6), -1.95, g);
  for (let k = 0; k < 4; k++) at(new T.Mesh(M.rbox(0.25, 2.6, 0.25, 0.05), mat(0x8a5a2b)), -2.6 + k * 2.2, 1.3, -1.5, g);
  at(new T.Mesh(M.rbox(8.4, 0.25, 0.3, 0.05), mat(0x8a5a2b)), 0.7, 2.6, -1.5, g);
  // lantern
  const ln = at(new T.Mesh(new T.SphereGeometry(0.15, 8, 6), mat(0xfff2a0, { e: 0xffd060, ei: 2 })), 0.3, 2.15, -1.3, g);
  // ore wall with crystals
  const wall = new T.Group(); wall.position.set(XW + 0.7, 0, 0); g.add(wall);
  at(new T.Mesh(new T.BoxGeometry(1.2, DY, 4), mat(rockC.clone().multiplyScalar(0.7), { flat: true })), 0.2, DY / 2 - 0.5, -0.2, wall);
  for (let k = 0; k < 7; k++) { const c = oreChunk(o[1]); c.position.set(-0.45, 0.4 + (k % 4) * 0.55, -1.3 + k * 0.4); c.scale.setScalar(rand(0.8, 1.4)); c.rotation.set(rand(0, 3), rand(0, 3), 0); wall.add(c); }
  // stash crate
  const stash = M.crate({ s: 0.8 }); stash.position.set(XS, 0, 0.6); g.add(stash);
  const heap = at(new T.Mesh(new T.IcosahedronGeometry(0.3, 0), mat(o[1], { flat: true, r: 0.3, m: 0.3 })), 0, 0.85, 0, stash); heap.visible = false;
  // level sign
  const cv = document.createElement('canvas'); cv.width = 256; cv.height = 64; const tex = new T.CanvasTexture(cv); tex.colorSpace = T.SRGBColorSpace;
  const sign = at(new T.Mesh(new T.PlaneGeometry(2.4, 0.6), new T.MeshBasicMaterial({ map: tex, transparent: true })), -1.4, 2.0, -1.38, g);
  const miner = person({ shirt: [0xff7a1a, 0x21d4c4, 0xb05cff, 0xff4f9a][i % 4], straps: true, helmet: true, pick: true, sack: true, beard: i % 2 ? 0x7a4b2a : null }); miner.position.set(XS + 1, 0, 0.3); g.add(miner);
  const mgr = person({ shirt: 0x2a2a3a, tie: true, hat: true }); mgr.scale.setScalar(0.85); mgr.position.set(XS - 1.2, 0, 1.1); mgr.rotation.y = 0.5; g.add(mgr);
  G0.shade(g);
  const sh = { g, miner, mgr, heap, sign, cv, tex, st: { mode: 'idle', x: XS + 1, t: 0 }, lastSign: '' };
  shafts[i] = sh; return sh;
}
function drawSign(i) { const sh = shafts[i], s = S.sh[i], k = ORES[i][0] + ' Lv ' + s.lv; if (sh.lastSign === k) return; sh.lastSign = k; const g = sh.cv.getContext('2d'); g.clearRect(0, 0, 256, 64); g.fillStyle = '#2a1c10'; g.beginPath(); g.roundRect(4, 4, 248, 56, 12); g.fill(); g.fillStyle = '#' + new T.Color(ORES[i][1]).getHexString(); g.fillRect(14, 18, 28, 28); g.font = '900 30px system-ui'; g.fillStyle = '#ffe9b0'; g.textBaseline = 'middle'; g.fillText(k, 52, 33); sh.tex.needsUpdate = true; }
function syncWorld() {
  shafts.forEach(s => s && world.remove(s.g)); shafts = [];
  S.sh.forEach((s, i) => buildShaft(i));
  // dark depth below the last shaft
  if (world.userData.bottom) world.remove(world.userData.bottom);
  const bt = at(new T.Mesh(new T.BoxGeometry(40, 30, 5), mat(0x1c1830, { r: 1 })), 0, shY(S.sh.length - 1) - 0.5 - 15, -0.6, world); world.userData.bottom = bt;
  if (!world.userData.shaftCol) { world.userData.shaftCol = at(new T.Mesh(new T.BoxGeometry(2.4, 1, 0.2), mat(0x1a1420)), XE, 0, -1.4, world); }
  const depth = -shY(S.sh.length - 1) + 2; world.userData.shaftCol.scale.y = depth; world.userData.shaftCol.position.y = -depth / 2;
  S.sh.forEach((s, i) => drawSign(i));
}
// ---------- sim ----------
function shaftStart(i) { const sh = shafts[i]; if (sh.st.mode === 'idle') { sh.st.mode = 'walk'; return true; } return false; }
function liftStart() { const L = lift.userData.st; if (L.mode === 'idle') { L.mode = 'down'; L.stop = 0; return true; } return false; }
function cartStart() { const C = cart.userData.st; if (C.mode === 'idle' && S.pileN > 0) { C.mode = 'load'; C.wait = 0.4; return true; } return false; }
function burst(x, y, z, c, n = 10) { for (let k = 0; k < n; k++) parts.push({ p: new T.Vector3(x, y, z), v: new T.Vector3(rand(-2, 2), rand(1, 4), rand(-1, 2)), life: rand(0.4, 0.8), c: new T.Color(c) }); if (parts.length > 150) parts.splice(0, parts.length - 150); }
const tv = new T.Vector3();
function scrXY(x, y, z) { tv.set(x, y, z).project(G0.camera); return [(tv.x + 1) / 2 * innerWidth, (1 - tv.y) / 2 * innerHeight]; }
function step(dt, t) {
  S.sh.forEach((s, i) => {
    const sh = shafts[i], st = sh.st, m = sh.miner, sp = (XW - XS - 1) / (shDur(s) * 0.36);
    if (st.mode === 'idle' && s.mgr) st.mode = 'walk';
    if (st.mode === 'walk') { st.x += sp * dt; m.rotation.y = Math.PI / 2; if (st.x >= XW - 0.2) { st.x = XW - 0.2; st.mode = 'dig'; st.t = shDur(s) * 0.28; } }
    else if (st.mode === 'dig') { st.t -= dt; m.userData.arm.rotation.x = -1.6 + Math.abs(Math.sin(t * 7)) * 1.6; if (Math.sin(t * 7) > 0.95) burst(XW + 0.3, shY(i) + 1 + rand(0, 0.6), 0.3, ORES[i][1], 2); if (st.t <= 0) { st.mode = 'back'; m.userData.arm.rotation.x = 0; m.userData.sack.visible = true; m.userData.sack.material = mat(ORES[i][1], { flat: true, r: 0.3 }); } }
    else if (st.mode === 'back') { st.x -= sp * dt; m.rotation.y = -Math.PI / 2; if (st.x <= XS + 0.9) { st.x = XS + 0.9; st.mode = 'idle'; m.userData.sack.visible = false; const n = shLoad(s); s.n += n; s.v += n * oreVal(i, s); if (!s.mgr) { const [x, y] = scrXY(XS, shY(i) + 1.5, 0.6); U.pop(x, y, '+' + n + ' ' + ORES[i][0], '#ffffff', 13); } } }
    m.position.x = st.x; walkAnim(m, t, st.mode === 'walk' || st.mode === 'back'); if (st.mode === 'idle') m.rotation.y = 0;
    sh.heap.visible = s.n > 0; sh.heap.scale.setScalar(Math.min(2.2, 0.6 + Math.log10(1 + s.n) * 0.6));
    sh.mgr.visible = !!s.mgr; if (s.mgr) sh.mgr.userData.head.rotation.y = Math.sin(t + i) * 0.4;
  });
  // lift
  const L = lift.userData.st, cab = lift.userData.cab, spd = elSpeed();
  if (L.mode === 'idle' && S.el.mgr) L.mode = 'down', L.stop = 0;
  if (L.mode === 'down') { const ty = shY(L.stop); L.y = Math.max(ty, L.y - spd * dt); if (L.y <= ty) { L.mode = 'load'; L.wait = 0.5; } }
  else if (L.mode === 'load') { L.wait -= dt; if (L.wait <= 0) { const s = S.sh[L.stop], room = elCap() - L.n, k = Math.min(room, s.n); if (k > 0) { const v = s.v * k / s.n; s.n -= k; s.v -= v; L.n += k; L.v += v; }
      if (L.n >= elCap() || L.stop >= S.sh.length - 1) L.mode = 'up'; else { L.stop++; L.mode = 'down'; } } }
  else if (L.mode === 'up') { L.y = Math.min(0, L.y + spd * 1.3 * dt); if (L.y >= 0) { L.mode = 'unload'; L.wait = 0.4; } }
  else if (L.mode === 'unload') { L.wait -= dt; if (L.wait <= 0) { S.pileN += L.n; S.pileV += L.v; L.n = 0; L.v = 0; L.mode = 'idle'; } }
  cab.position.y = L.y + 0.08; lift.userData.cable.scale.y = Math.max(0.01, 5.3 - L.y); lift.userData.cable.position.y = (5.3 + L.y) / 2; cab.userData.load.visible = L.n > 0; cab.userData.load.scale.setScalar(0.6 + Math.min(1, L.n / elCap()) * 0.8);
  world.children.forEach(c => { if (c.userData.wheel) c.userData.wheel.rotation.z += (L.mode === 'up' || L.mode === 'down') ? dt * 6 : 0; });
  world.userData.mE.visible = !!S.el.mgr; world.userData.mW.visible = !!S.wh.mgr;
  // pile
  const pl = world.userData.pile.children, k = Math.min(10, Math.ceil(Math.log2(1 + S.pileN))); pl.forEach((o, j) => o.visible = j < k);
  // cart
  const C = cart.userData.st, cs = (XWH - XPILE - 1.2) / (whDur() * 0.38);
  if (C.mode === 'idle' && S.wh.mgr && S.pileN > 0) { C.mode = 'load'; C.wait = 0.4; }
  if (C.mode === 'load') { C.wait -= dt; if (C.wait <= 0) { const k2 = Math.min(whCap(), S.pileN); const v = S.pileV * k2 / S.pileN; S.pileN -= k2; S.pileV -= v; C.n = k2; C.v = v; C.mode = 'go'; } }
  else if (C.mode === 'go') { C.x += cs * dt; if (C.x >= XWH - 0.6) { C.x = XWH - 0.6; C.mode = 'sell'; C.wait = 0.5; } }
  else if (C.mode === 'sell') { C.wait -= dt; if (C.wait <= 0) { earn(C.v); if (G0.state === 'play' && G0.fx) { G0.fx.sfx('coin'); G0.fx.buzz(15); } const [x, y] = scrXY(XWH, 2.5, 1.2); U.pop(x, y, '+$' + fmtN(C.v), '#ffd23f', 18); burst(XWH, 1.5, 1.4, 0xffd23f, 12); C.n = 0; C.v = 0; C.mode = 'ret'; } }
  else if (C.mode === 'ret') { C.x -= cs * 1.4 * dt; if (C.x <= XPILE + 1.2) { C.x = XPILE + 1.2; C.mode = 'idle'; } }
  cart.position.x = C.x; cart.userData.load.visible = C.n > 0; const mv = C.mode === 'go' || C.mode === 'ret'; walkAnim(cart.userData.p, t, mv);
  cart.rotation.y = C.mode === 'ret' ? Math.PI : 0;
}
function animFx(dt, t) {
  const pm = world.userData.pm, m4 = new T.Matrix4(); let n = 0;
  for (const p of parts) { p.life -= dt; if (p.life <= 0) continue; p.v.y -= 12 * dt; p.p.addScaledVector(p.v, dt); m4.makeTranslation(p.p.x, p.p.y, p.p.z); pm.setMatrixAt(n, m4); pm.setColorAt(n, p.c); n++; }
  parts = parts.filter(p => p.life > 0); pm.count = n; pm.instanceMatrix.needsUpdate = true; if (pm.instanceColor) pm.instanceColor.needsUpdate = true;
  world.children.forEach(c => { if (c.userData.cl) { c.position.x += dt * 0.5; if (c.position.x > 22) c.position.x = -22; } });
  camY += (camT - camY) * Math.min(1, dt * 6); placeCam();
}
function placeCam() { const r = U ? U.dockRect() : { side: 0, bottom: 0 }, ff = (innerWidth - r.side) / innerWidth, d = Math.max(15, (G0.aspect < 0.8 ? 16.4 : 17.5) / (0.83 * G0.aspect * ff)); G0.camera.position.set(0.6, camY + 1.5, d); G0.camera.lookAt(0.6, camY - 0.6, 0); }
const minCam = () => Math.min(-1, shY(S.sh.length - 1) + 2.5);

function rush() { if (G0.state !== 'play') return; if (rushT > 0) return; if (rushCd > 0) { U.toast('Gold Rush ready in ' + Math.ceil(rushCd) + 's'); return; } rushT = 10; rushCd = 60; G0.fx.sfx('power'); G0.fx.flash('#ffd23f', 0.25); G0.fx.shake(0.3); U.toast('GOLD RUSH! Everyone works double speed for 10s'); S.sh.forEach((x, i) => shaftStart(i)); liftStart(); cartStart(); }
function kbCards() { return [...U.list.querySelectorAll('.b8card')]; }
function kbMark() { const cs = kbCards(); cs.forEach((c, i) => c.classList.toggle('kbsel', i === kbSel)); const c = cs[kbSel]; if (c && c.scrollIntoView) c.scrollIntoView({ block: 'nearest' }); }
function kbTab(d) { const names = ['Mine', 'Surface', 'More'], i = (names.indexOf(U.tab) + d + names.length) % names.length; U.show(names[i]); kbSel = 0; kbMark(); G0.fx.sfx('select'); }
function kbPress(second) { const c = kbCards()[kbSel]; if (!c) return; const b = second ? c.children[2] : c.lastChild; if (b && b.style.display !== 'none' && !b.disabled) { b.click(); G0.fx.sfx('coin'); } else G0.fx.sfx('tap'); kbMark(); }
// ---------- UI ----------
function tabs() {
  U.tabFns.Mine = () => {
    const out = S.sh.map((s, i) => { const c = shUp(i, s); return { k: 's' + i, ic: { c: '#' + new T.Color(ORES[i][1]).getHexString(), t: i + 1 }, n: ORES[i][0] + ' shaft', lv: 'Lv ' + s.lv, d: shLoad(s) + ' ore/trip \u00b7 $' + fmtN(oreVal(i, s)) + ' each' + (s.n ? ' \u00b7 ' + fmtN(s.n) + ' waiting' : ''),
      b: { t: fmtN(c), s: 'upgrade', dis: S.cash < c, fn: () => { if (S.cash < c) return; S.cash -= c; s.lv++; drawSign(i); save(); } },
      b2: s.mgr ? { t: 'Auto', s: 'manager', cls: 'g', dis: true } : { t: '$' + fmtN(MGR_COST(i)), s: 'manager', cls: 'b', dis: S.cash < MGR_COST(i), fn: () => { if (S.cash < MGR_COST(i)) return; S.cash -= MGR_COST(i); s.mgr = 1; save(); U.toast(ORES[i][0] + ' manager hired!'); } } }; });
    if (S.sh.length < ORES.length) { const i = S.sh.length, c = SH_COST(i); out.push({ k: 'new', ic: { c: '#' + new T.Color(ORES[i][1]).getHexString(), t: '+' }, n: 'Dig to ' + ORES[i][0], d: 'New shaft \u00b7 ore worth $' + ORES[i][2], b: { t: fmtN(c), cls: 'g', dis: S.cash < c, fn: () => { if (S.cash < c) return; S.cash -= c; S.sh.push({ lv: 1, mgr: 0, n: 0, v: 0 }); syncWorld(); camT = minCam(); save(); U.toast('New shaft: ' + ORES[i][0] + '!'); } } }); }
    return out;
  };
  U.tabFns.Surface = () => [
    { k: 'el', ic: { c: '#ffb000', t: '\u21c5' }, n: 'Lift', lv: 'Lv ' + S.el.lv, d: 'Carries ' + fmtN(elCap()) + ' ore per trip', b: { t: fmtN(elUp()), s: 'upgrade', dis: S.cash < elUp(), fn: () => { if (S.cash < elUp()) return; S.cash -= elUp(); S.el.lv++; save(); } },
      b2: S.el.mgr ? { t: 'Auto', s: 'manager', cls: 'g', dis: true } : { t: '$200', s: 'manager', cls: 'b', dis: S.cash < 200, fn: () => { if (S.cash < 200) return; S.cash -= 200; S.el.mgr = 1; save(); U.toast('Lift manager hired!'); } } },
    { k: 'wh', ic: { c: '#c0503a', t: '$' }, n: 'Ore cart', lv: 'Lv ' + S.wh.lv, d: 'Sells ' + fmtN(whCap()) + ' ore per trip' + (S.pileN ? ' \u00b7 ' + fmtN(S.pileN) + ' on pile' : ''), b: { t: fmtN(whUp()), s: 'upgrade', dis: S.cash < whUp(), fn: () => { if (S.cash < whUp()) return; S.cash -= whUp(); S.wh.lv++; save(); } },
      b2: S.wh.mgr ? { t: 'Auto', s: 'manager', cls: 'g', dis: true } : { t: '$200', s: 'manager', cls: 'b', dis: S.cash < 200, fn: () => { if (S.cash < 200) return; S.cash -= 200; S.wh.mgr = 1; save(); U.toast('Cart manager hired!'); } } },
    { k: 'tip', html: 'Tap a <b>shaft</b> to send its miner, tap the <b>lift</b> or the <b>cart</b> to run them (<b>Space</b> runs everything idle). Managers do it for you \u2014 and keep the mine running while you\u2019re away. Drag the view up/down to scroll.' },
  ];
  U.tabFns.More = () => moreItems(U, { scoreName: 'total cash earned', score: S.total, extra: `Deepest ore: <b>${ORES[S.sh.length - 1][0]}</b> \u00b7 Offline: <b>${offRate() > 0 ? '$' + fmtN(offRate()) + '/s' : 'hire all managers'}</b><br>`, end: () => { save(); G0.over(Math.floor(S.total), 'Mine saved'); }, reset: () => { S = fresh(); resetUnits(); syncWorld(); camT = -3; save(); U.toast('New mine!'); U.show('Mine'); } });
  U.tabs(['Mine', 'Surface', 'More']);
}
function offRate() {
  if (!S.el.mgr || !S.wh.mgr) return 0; let R = 0, V = 0; S.sh.forEach((s, i) => { if (!s.mgr) return; const r = shLoad(s) / (shDur(s) * 1.05); R += r; V += r * oreVal(i, s); }); if (!R) return 0;
  const depth = -shY(S.sh.length - 1), E = elCap() / (depth / elSpeed() + depth / (elSpeed() * 1.3) + 0.5 * S.sh.length + 0.4), W = whCap() / (whDur() * 0.38 * (1 + 1 / 1.4) + 0.9);
  return Math.min(R, E, W) * (V / R);
}
function resetUnits() { lift.userData.st = { y: 0, mode: 'idle', stop: 0, n: 0, v: 0, wait: 0 }; cart.userData.st = { x: XPILE + 1.2, mode: 'idle', n: 0, v: 0, wait: 0 }; }
const ray = new T.Raycaster();
function tapAt(nx, ny) {
  ray.setFromCamera(new T.Vector2(nx, ny), G0.camera); const p = new T.Vector3(); ray.ray.intersectPlane(new T.Plane(new T.Vector3(0, 0, 1), -0.5), p);
  if (p.y > -0.4) { if (p.x < XE + 1.8 && p.x > XE - 1.8) { liftStart(); return 'lift'; } if (p.x > XPILE - 1) { cartStart(); return 'cart'; } return; }
  if (Math.abs(p.x - XE) < 1.3) { liftStart(); return 'lift'; }
  const k = Math.max(0, Math.min(S.sh.length - 1, Math.floor((Y0 + DY - 0.5 - p.y) / DY)));
  if (p.y < shY(S.sh.length - 1) - 1.2) return; shaftStart(k); return 'shaft' + k;
}
game({
  id: ID, title: 'Deep Miner', sky: 0x7fc8ff, fov: 45, shadows: false,
  howto: 'Tap a shaft to send its miner digging, tap the lift and the cart to bring ore up and sell it. Hire <b>managers</b> to automate, upgrade everything and dig deeper for richer ore. <b>Space</b> runs every idle worker. <b>Gold Rush</b> (Shift or the Rush chip): everyone works double speed for 10 s, once a minute.',
  keys: '[Space] run all · [1] – [9] miner · [↑] [↓] scroll · [←] [→] tab · [Q] next · [E] buy · [H] manager · [Shift] rush',
  init(G) {
    G0 = G; S = Object.assign(fresh(), loadS(ID) || {}); buildWorld(G); syncWorld();
    U = mkUI(); U.chips([['c', '#ffd23f'], ['o', '#3fd65a'], ['r', '#ff7a1a']]); { const rc = U.chipEls.r.parentNode; rc.style.cursor = 'pointer'; rc.style.pointerEvents = 'auto'; rc.addEventListener('click', e => { e.stopPropagation(); rush(); }); } tabs(); U.show('Mine');
    G.onResize = () => { placeCam(); frameCam(G, U); }; G.onResize();
    const cv = G.renderer.domElement; let dn = null;
    cv.addEventListener('pointerdown', e => { dn = { y: e.clientY, c: camT, moved: false }; });
    addEventListener('pointermove', e => { if (!dn) return; const dy = e.clientY - dn.y; if (Math.abs(dy) > 10) dn.moved = true; if (dn.moved) camT = Math.max(minCam(), Math.min(-1, dn.c + dy * 0.035)); });
    addEventListener('pointerup', e => { if (dn && !dn.moved && G.state === 'play') { const r = cv.getBoundingClientRect(); tapAt((e.clientX - r.left) / r.width * 2 - 1, -(e.clientY - r.top) / r.height * 2 + 1); } dn = null; });
    cv.addEventListener('wheel', e => { camT = Math.max(minCam(), Math.min(-1, camT - e.deltaY * 0.01)); }, { passive: true });
    G.onPress(k => { if (k === 'act') { let n = 0; S.sh.forEach((s, i) => { if (shaftStart(i)) n++; }); if (liftStart()) n++; if (cartStart()) n++; G.fx.sfx(n ? 'tap' : 'step'); } if (k === 'dash') rush(); if (k === 'left') kbTab(-1); if (k === 'right') kbTab(1); if (k === 'alt') { kbSel = (kbSel + 1) % Math.max(1, kbCards().length); kbMark(); G.fx.sfx('step'); } if (k === 'use') kbPress(false); if (k === 'down') camT = Math.max(minCam(), camT - DY); if (k === 'up') camT = Math.min(-1, camT + DY); });
    addEventListener('keydown', e => { if (G.state !== 'play' || e.repeat || e.ctrlKey || e.metaKey) return; const m = /^(Digit|Numpad)([1-9])$/.exec(e.code); if (m) { const i = +m[2] - 1; if (i < S.sh.length) { if (shaftStart(i)) G.fx.sfx('tap'); camT = Math.max(minCam(), Math.min(-1, shY(i) + 2.5)); } } if (e.code === 'KeyH') kbPress(true); });
    addEventListener('pagehide', () => { save(); bumpBest(ID, S.total); });
    document.addEventListener('visibilitychange', () => { if (document.hidden) { save(); bumpBest(ID, S.total); } });
    setInterval(() => { if (G.state === 'play') U.refresh(); }, 250);
  },
  start(G) {
    rushT = 0; rushCd = 0; kbSel = 0;
    S = Object.assign(fresh(), loadS(ID) || {}); resetUnits(); syncWorld(); camT = Math.max(minCam(), Math.min(-1, camT));
    const away = Math.min((Date.now() - (S.t || Date.now())) / 1000, 2 * 3600), r = offRate();
    if (away > 30 && r > 0) { const v = r * away * 0.5; earn(v); setTimeout(() => U.toast('Welcome back! Your managers earned $' + fmtN(v) + ' (' + fmtT(away) + ')', 3500), 300); }
    save(); U.show(U.tab || 'Mine');
    window.__dbg = { get cash() { return S.cash; }, get total() { return S.total; }, get sh() { return JSON.parse(JSON.stringify(S.sh)); }, get pile() { return S.pileN; }, tapAt, tick(sec) { for (let k = 0; k < sec * 30; k++) step(1 / 30, k / 30); }, get lift() { return lift.userData.st.mode; }, get cart() { return cart.userData.st.mode; } };
  },
  update(G, dt, t) {
    const sp = rushT > 0 ? 2 : 1; step(dt * sp, t); animFx(dt, t);
    if (rushT > 0) { rushT -= dt; if (Math.random() < dt * 14) { const i = Math.floor(Math.random() * S.sh.length); burst(XW + rand(-2, 0.5), shY(i) + 1 + rand(0, 1), 0.4, 0xffd23f, 2); } if (rushT <= 0) U.toast('Gold Rush over'); } else if (rushCd > 0) { rushCd -= dt; if (rushCd <= 0) { rushCd = 0; G.fx.sfx('power'); U.toast('Gold Rush ready! (Shift)'); } }
    U.chip('r', rushT > 0 ? 'RUSH ' + Math.ceil(rushT) + 's' : rushCd > 0 ? 'Rush ' + Math.ceil(rushCd) + 's' : 'Gold Rush ready');
    saveT += dt; if (saveT > 3) { saveT = 0; save(); }
    U.chip('c', '$' + fmtN(S.cash)); U.chip('o', fmtN(S.pileN) + ' ore up top');
    G.setScore(S.total, '$' + fmtN(S.cash));
  },
  idle(G, dt, t) { step(0, t); animFx(dt, t); },
});
