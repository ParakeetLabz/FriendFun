// Burger Boss — run a voxel diner: grill burgers, serve critter customers, hire helper cooks, upgrade the menu and expand.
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
const ID = 'burgerboss';
const MENU = [['Plain Burger', 5], ['Cheese Burger', 9], ['Double Stack', 16], ['Crispy Bacon', 28], ['Deluxe Tower', 50], ['Veggie Supreme', 85], ['Golden Burger', 150], ['Royal Feast', 260]];
const MENU_COST = [0, 120, 700, 3500, 16000, 70000, 3e5, 1.4e6];
const GRILL_COST = [0, 60, 400, 2200, 11000, 55000], COOK_COST = [80, 300, 1500, 7000, 30000, 140000];
const EXP = [['Snack Shack', 0], ['Corner Diner', 1500], ['Family Diner', 25000], ['Burger Palace', 4e5]];
const GX = i => -5.5 + i * 2.2, GZ = -3.1, CZ = -0.9, RX = -3.2, QZ = 0.8, DOOR = [7.5, 2.6];
let vipN = 0, happyRun = 0, S, U, G0, saveT = 0, grills = [], custs = [], arriveT = 2, parts = [], world, cashier, ready = [], expG;
const fresh = () => ({ cash: 15, total: 0, served: 0, ready: 0, menu: 0, grills: 1, cooks: [], cashier: 0, heat: 0, counter: 0, ads: 0, exp: 0, t: Date.now() });
const save = () => { S.t = Date.now(); saveS(ID, S); };
const earn = v => { S.cash += v; S.total += v; };
const price = () => MENU[S.menu][1];
const cookTime = () => 3.2 * Math.pow(0.88, S.heat);
const heatCost = () => Math.ceil(90 * Math.pow(2.3, S.heat));
const readyCap = () => 3 + S.counter * 2, counterCost = () => Math.ceil(150 * Math.pow(2.6, S.counter));
const arriveEvery = () => 4.2 * Math.pow(0.86, S.ads) * Math.pow(0.8, S.exp);
const adsCost = () => Math.ceil(100 * Math.pow(2.4, S.ads));
const queueCap = () => 4 + S.exp * 2;
const serveTime = () => S.cashier ? 0.9 : 0.35;
// ---------- models ----------
function critter(col, kind) {
  const g = new T.Group(), body = new T.Group(); g.add(body); const c = new T.Color(col), m = mat(c, { r: 0.45 }), belly = mat(c.clone().lerp(new T.Color(0xffffff), 0.55));
  at(new T.Mesh(new T.SphereGeometry(0.55, 18, 12), m), 0, 0.68, 0, body).scale.set(1, 1.05, 0.95);
  at(new T.Mesh(new T.SphereGeometry(0.36, 14, 10), belly), 0, 0.6, 0.27, body).scale.set(1, 1.1, 0.5);
  for (const sx of [-1, 1]) { at(new T.Mesh(new T.SphereGeometry(0.15, 10, 8), mat(c.clone().multiplyScalar(0.75))), sx * 0.24, 0.12, 0.08, body).scale.set(1, 0.6, 1.3);
    if (kind === 0) at(new T.Mesh(new T.SphereGeometry(0.12, 10, 8), m), sx * 0.22, 1.42, 0, body).scale.set(0.7, 2.6, 0.6); // bunny
    if (kind === 1) at(new T.Mesh(new T.SphereGeometry(0.16, 10, 8), m), sx * 0.38, 1.18, 0, body); // bear
    if (kind === 2) { const e = at(new T.Mesh(new T.ConeGeometry(0.16, 0.32, 4), m), sx * 0.3, 1.25, 0, body); e.rotation.z = -sx * 0.3; } // cat
    if (kind === 3) { at(new T.Mesh(new T.SphereGeometry(0.17, 10, 8), mat(0xffffff)), sx * 0.24, 1.17, 0.12, body); at(new T.Mesh(new T.SphereGeometry(0.08, 8, 6), mat(0x15151c)), sx * 0.24, 1.2, 0.27, body); } // frog
  }
  M.face(body, 0.8, 0.5, 0.75, { mouth: kind !== 3 });
  const bub = new T.Group(); bub.position.set(0, 1.9, 0); g.add(bub); at(new T.Mesh(new T.SphereGeometry(0.34, 14, 10), mat(0xffffff, { r: 0.3 })), 0, 0, 0, bub).scale.set(1.25, 1, 0.5);
  const mini = burger(0.32); mini.position.set(0, -0.12, 0.15); bub.add(mini); bub.visible = false;
  const pat = at(new T.Mesh(new T.BoxGeometry(0.9, 0.08, 0.05), new T.MeshBasicMaterial({ color: 0x3fd65a })), 0, 1.5, 0, g); pat.visible = false;
  g.userData = { body, bub, pat }; return g;
}
function burger(s = 1) {
  const g = new T.Group(); const cyl = (r, h, c, y) => at(new T.Mesh(new T.CylinderGeometry(r * s, r * s, h * s, 16), mat(c, { r: 0.5 })), 0, y * s, 0, g);
  cyl(0.42, 0.14, 0xd9963a, 0.07); cyl(0.46, 0.13, 0x6a3a1e, 0.2); cyl(0.5, 0.04, 0xffcc33, 0.29); cyl(0.48, 0.05, 0x5fc24a, 0.34);
  const top = at(new T.Mesh(new T.SphereGeometry(0.44 * s, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), mat(0xe8a64a, { r: 0.45 })), 0, 0.36 * s, 0, g); top.scale.y = 0.75;
  for (let i = 0; i < 5; i++) { const a = i * 1.26; at(new T.Mesh(new T.SphereGeometry(0.035 * s, 6, 4), mat(0xfff3d0)), Math.cos(a) * 0.22 * s, 0.6 * s, Math.sin(a) * 0.22 * s, g); }
  return g;
}
function chef(col) { const p = person({ shirt: 0xffffff, pants: 0x3a3a4a, skin: pick([0xf2c29a, 0xd99a6a, 0x8d5524, 0xffe0bd]) }); const h = p.userData.head;
  at(new T.Mesh(new T.CylinderGeometry(0.22, 0.24, 0.3, 14), mat(0xffffff)), 0, 0.38, 0, h); at(new T.Mesh(new T.SphereGeometry(0.3, 12, 8), mat(0xffffff)), 0, 0.6, 0, h).scale.y = 0.7;
  at(new T.Mesh(M.rbox(0.5, 0.45, 0.06, 0.03), mat(col)), 0, 0.68, 0.2, p.userData.body); p.scale.setScalar(1.25); return p; }
function checkerTex() { const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'); for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { g.fillStyle = (i + j) % 2 ? '#f4efe4' : '#e2504a'; g.fillRect(i * 32, j * 32, 32, 32); } const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.wrapS = t.wrapT = 1000; t.repeat.set(5, 3); return t; }
function buildWorld(G) {
  const sc = G.scene; world = new T.Group(); sc.add(world);
  M.ground(sc, 120, 120, 0x6fcf6a, { y: -0.05 });
  M.scatter(sc, 'tree', 16, { area: [30, 22], avoid: (x, z) => Math.abs(x) < 12 && z < 12 && z > -9 });
  for (let i = 0; i < 4; i++) { const c = M.cloud(); c.position.set(-25 + i * 16, 14, -26); c.scale.setScalar(1.6); sc.add(c); }
  at(new T.Mesh(new T.PlaneGeometry(17, 10.5), new T.MeshStandardMaterial({ map: checkerTex(), roughness: 0.7 })), 0, 0.02, -0.2, world).rotation.x = -Math.PI / 2;
  at(new T.Mesh(M.rbox(17.4, 0.25, 10.8, 0.06), mat(0x9a9aa8)), 0, -0.1, -0.2, world);
  const wallM = mat(0xffe3a8), trim = mat(0x3d7bff);
  at(new T.Mesh(M.rbox(17.4, 4.2, 0.4, 0.1), wallM), 0, 2.1, -5.4, world); at(new T.Mesh(M.rbox(17.4, 0.35, 0.5, 0.1), trim), 0, 4.3, -5.4, world);
  at(new T.Mesh(M.rbox(0.4, 4.2, 10.8, 0.1), wallM), -8.7, 2.1, -0.2, world); at(new T.Mesh(M.rbox(0.4, 2.0, 6.6, 0.1), wallM), 8.7, 1.0, -2.3, world);
  // sign on back wall
  const cv = document.createElement('canvas'); cv.width = 512; cv.height = 128; const g = cv.getContext('2d'); const gr = g.createLinearGradient(0, 0, 0, 128); gr.addColorStop(0, '#ff7a1a'); gr.addColorStop(1, '#e0452a'); g.fillStyle = gr; g.beginPath(); g.roundRect(4, 4, 504, 120, 28); g.fill(); g.font = '900 72px system-ui'; g.fillStyle = '#fff6d8'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('BURGER BOSS', 256, 68);
  const st = new T.CanvasTexture(cv); st.colorSpace = T.SRGBColorSpace; at(new T.Mesh(new T.PlaneGeometry(6, 1.5), new T.MeshBasicMaterial({ map: st, transparent: true })), 0, 3.35, -5.18, world);
  for (const x of [-6.2, 6.2]) { at(new T.Mesh(M.rbox(2.4, 1.5, 0.1, 0.05), mat(0x9fe0ff, { r: 0.1, m: 0.2, e: 0x2a5a7a, ei: 0.4 })), x, 2.9, -5.17, world); at(new T.Mesh(M.rbox(2.6, 0.12, 0.2, 0.03), trim), x, 2.1, -5.12, world); }
  // counter
  at(new T.Mesh(M.rbox(11.6, 1.15, 1.1, 0.12), mat(0x3d7bff)), -1.4, 0.58, CZ, world); at(new T.Mesh(M.rbox(12, 0.16, 1.4, 0.06), mat(0xf4efe4)), -1.4, 1.22, CZ, world);
  for (let i = 0; i < 6; i++) at(new T.Mesh(M.rbox(0.8, 0.5, 0.04, 0.02), mat(0xffd23f)), -6.4 + i * 2, 0.6, CZ + 0.56, world);
  const reg = new T.Group(); reg.position.set(RX, 1.3, CZ); world.add(reg); at(new T.Mesh(M.rbox(0.9, 0.5, 0.7, 0.08), mat(0x2a3040)), 0, 0.25, 0, reg); at(new T.Mesh(M.rbox(0.7, 0.4, 0.08, 0.04), mat(0x3fd65a, { e: 0x1a6a2a, ei: 0.8 })), 0, 0.62, -0.1, reg).rotation.x = -0.4;
  // ready tray
  world.userData.tray = new T.Group(); world.userData.tray.position.set(0.5, 1.32, CZ); world.add(world.userData.tray);
  // door
  const door = new T.Group(); door.position.set(8.7, 0, 2.4); world.add(door); at(new T.Mesh(M.rbox(0.5, 3.2, 0.3, 0.06), trim), 0, 1.6, -1.2, door); at(new T.Mesh(M.rbox(0.5, 3.2, 0.3, 0.06), trim), 0, 1.6, 1.2, door); at(new T.Mesh(M.rbox(0.5, 0.35, 2.7, 0.06), trim), 0, 3.3, 0, door);
  // cashier
  cashier = chef(0x3fd65a); cashier.position.set(RX, 0, CZ - 1.2); world.add(cashier);
  // expansion decor group
  expG = new T.Group(); world.add(expG);
  const pm = new T.InstancedMesh(new T.BoxGeometry(0.14, 0.14, 0.14), new T.MeshBasicMaterial({ transparent: true, opacity: 0.85 }), 160); for (let i = 0; i < 160; i++) pm.setColorAt(i, new T.Color(1, 1, 1)); pm.count = 0; world.add(pm); world.userData.pm = pm;
  G.shade(world);
}
function buildGrill(i) {
  const g = new T.Group(); g.position.set(GX(i), 0, GZ); world.add(g);
  at(new T.Mesh(M.rbox(1.9, 1.1, 1.3, 0.1), mat(0x5a6378, { m: 0.5, r: 0.4 })), 0, 0.55, 0, g);
  at(new T.Mesh(M.rbox(1.8, 0.08, 1.2, 0.03), mat(0x22242c, { m: 0.6 })), 0, 1.14, 0, g);
  for (let k = 0; k < 5; k++) at(new T.Mesh(new T.BoxGeometry(1.6, 0.03, 0.05), mat(0x8a93a8, { m: 0.8 })), 0, 1.2, -0.45 + k * 0.22, g);
  const glow = at(new T.Mesh(new T.BoxGeometry(1.5, 0.04, 1.0), new T.MeshBasicMaterial({ color: 0xff5a1a, transparent: true, opacity: 0.0 })), 0, 1.17, 0, g);
  at(new T.Mesh(M.rbox(1.9, 1.4, 0.2, 0.06), mat(0x8a93a8, { m: 0.6, r: 0.35 })), 0, 1.75, -0.6, g);
  for (const sx of [-0.5, 0, 0.5]) at(new T.Mesh(new T.CylinderGeometry(0.08, 0.08, 0.06, 10), mat(0xff3a3a)), sx, 0.75, 0.66, g).rotation.x = Math.PI / 2;
  const patty = at(new T.Mesh(new T.CylinderGeometry(0.34, 0.34, 0.12, 14), mat(0xd77a5a, { r: 0.6 })), 0, 1.28, 0.05, g); patty.visible = false;
  const bar = new T.Group(); bar.position.set(0, 2.75, 0); g.add(bar); at(new T.Mesh(M.rbox(1.6, 0.22, 0.1, 0.05), mat(0x15151c)), 0, 0, 0, bar); const fill = at(new T.Mesh(new T.BoxGeometry(1.5, 0.14, 0.12), new T.MeshBasicMaterial({ color: 0x3fd65a })), 0, 0, 0.01, bar); bar.visible = false;
  const tap = at(new T.Mesh(new T.RingGeometry(0.5, 0.62, 24), new T.MeshBasicMaterial({ color: 0xffd23f, transparent: true, opacity: 0.9, side: T.DoubleSide })), 0, 1.3, 0.9, g); tap.rotation.x = -Math.PI / 2;
  const ck = chef(0xff7a1a); ck.position.set(0.6, 0, 1.25); ck.rotation.y = Math.PI * 0.85; g.add(ck);
  G0.shade(g); g.traverse(o => o.userData.grill = i);
  grills[i] = { g, glow, patty, bar, fill, tap, ck, st: 'idle', t: 0 };
}
function syncWorld() {
  grills.forEach(x => x && world.remove(x.g)); grills = []; for (let i = 0; i < S.grills; i++) buildGrill(i);
  grills.forEach((x, i) => x.ck.visible = !!S.cooks[i]); cashier.visible = !!S.cashier;
  G0.clear(expG);
  const tbl = (x, z, c) => { const t = new T.Group(); t.position.set(x, 0, z); expG.add(t); at(new T.Mesh(new T.CylinderGeometry(0.9, 0.9, 0.12, 18), mat(0xf4efe4)), 0, 1.0, 0, t); at(new T.Mesh(new T.CylinderGeometry(0.1, 0.18, 1, 8), mat(0x8a93a8, { m: 0.6 })), 0, 0.5, 0, t);
    for (const sx of [-1, 1]) { at(new T.Mesh(new T.CylinderGeometry(0.38, 0.38, 0.18, 14), mat(c)), sx * 1.25, 0.62, 0, t); at(new T.Mesh(new T.CylinderGeometry(0.06, 0.06, 0.55, 6), mat(0x8a93a8)), sx * 1.25, 0.28, 0, t); }
    const b = burger(0.45); b.position.y = 1.07; t.add(b); };
  if (S.exp >= 1) { tbl(-6.2, 3.2, 0xff4f6a); tbl(-2.6, 3.4, 0x3d7bff); const pl = M.bush({ color: 0x3fae4f }); pl.position.set(-8, 0, 4.2); pl.scale.setScalar(0.8); expG.add(pl); }
  if (S.exp >= 2) { tbl(1.2, 3.6, 0xffd23f); const jb = new T.Group(); jb.position.set(-7.8, 0, 1.4); expG.add(jb); at(new T.Mesh(M.rbox(1.0, 2.0, 0.8, 0.25), mat(0xb05cff)), 0, 1, 0, jb); at(new T.Mesh(new T.SphereGeometry(0.4, 14, 10), mat(0xffd23f, { e: 0xffa000, ei: 0.8 })), 0, 1.35, 0.3, jb).scale.z = 0.4; jb.rotation.y = 1.2; }
  if (S.exp >= 3) { for (let i = 0; i < 6; i++) { const bl = at(new T.Mesh(new T.SphereGeometry(0.3, 12, 8), mat(pick([0xff4f9a, 0xffd23f, 0x21d4c4, 0xb05cff]), { r: 0.2 })), -7 + i * 2.6, 4.9 + (i % 2) * 0.4, -5.1, expG); }
    const st = new T.Group(); st.position.set(7.6, 0, -4.4); expG.add(st); const crown = at(new T.Mesh(new T.CylinderGeometry(0.6, 0.45, 0.5, 6), mat(0xffcc33, { m: 0.7, r: 0.25 })), 0, 3.0, 0, st); at(new T.Mesh(M.rbox(0.5, 2.6, 0.5, 0.1), mat(0xf4efe4)), 0, 1.3, 0, st); }
  G0.shade(expG); syncTray();
}
function syncTray() { const tr = world.userData.tray; G0.clear(tr); ready.length = 0; for (let k = 0; k < Math.min(S.ready || 0, 12); k++) { const b = burger(0.55); b.position.set((k % 6) * 0.7 - 1.75, Math.floor(k / 6) * 0.42, 0); tr.add(b); ready.push(b); } }
// ---------- sim ----------
function grillStart(i) { const gr = grills[i]; if (!gr || gr.st !== 'idle') return false; if ((S.ready || 0) + cooking() >= readyCap()) { return false; } gr.st = 'cook'; gr.t = 0; return true; }
const cooking = () => grills.filter(g => g.st === 'cook').length;
function serveFront() { const c = custs.find(c => c.st === 'wait' && c.slot === 0); if (!c || !(S.ready > 0) || c.serving) return false; c.serving = serveTime(); return true; }
function burst(p, c, n = 8, up = 3) { for (let k = 0; k < n; k++) parts.push({ p: p.clone(), v: new T.Vector3(rand(-1.5, 1.5), rand(1, up), rand(-1, 1)), life: rand(0.5, 1), c: new T.Color(c), g: up > 3 ? 8 : -1.5 }); if (parts.length > 160) parts.splice(0, parts.length - 160); }
const tv = new T.Vector3();
function scrXY(v) { tv.copy(v).project(G0.camera); return [(tv.x + 1) / 2 * innerWidth, (1 - tv.y) / 2 * innerHeight]; }
const slotPos = k => new T.Vector3(RX + k * 1.45, 0, QZ + (k > 5 ? 1.3 : 0));
function spawnCust() { if (custs.filter(c => c.st !== 'leave').length >= queueCap()) return; const m = critter(pick([0xff8fa8, 0x8fd3ff, 0xffd27a, 0xb49cff, 0x9be15d, 0xffa96b, 0xf4efe4, 0x7ae0c8]), Math.floor(Math.random() * 4)); m.position.set(DOOR[0] + 2, 0, DOOR[1]); world.add(m); G0.shade(m);
  const vip = ++vipN % 7 === 0; if (vip) { const cr = new T.Group(); cr.position.set(0, 1.32, 0); m.userData.body.add(cr); const gm = mat(0xffd23f, { r: 0.25 }); gm.emissive = new T.Color(0x806000); at(new T.Mesh(new T.CylinderGeometry(0.26, 0.22, 0.16, 10), gm), 0, 0, 0, cr); for (let k = 0; k < 5; k++) { const a = k / 5 * 6.283; at(new T.Mesh(new T.ConeGeometry(0.06, 0.18, 4), gm), Math.cos(a) * 0.22, 0.15, Math.sin(a) * 0.22, cr); } at(new T.Mesh(new T.SphereGeometry(0.06, 8, 6), mat(0xff4f9a)), 0, 0.05, 0.25, cr); G0.fx.sfx('power'); U.toast('VIP critter! Serve for triple pay', 1800); }
  custs.push({ m, vip, st: 'in', slot: -1, pat: 26 - S.exp * 2, pat0: 26 - S.exp * 2, serving: 0, happy: 0 }); }
function step(dt, t) {
  grills.forEach((gr, i) => {
    if (gr.st === 'idle' && S.cooks[i]) grillStart(i);
    if (gr.st === 'cook') { gr.t += dt / cookTime(); if (Math.random() < dt * 6) burst(new T.Vector3(GX(i) + rand(-0.3, 0.3), 1.4, GZ), 0xdddddd, 1, 1.5); if (gr.t >= 1) { gr.st = 'idle'; S.ready = (S.ready || 0) + 1; syncTray(); G0.fx.sfx('tap'); burst(new T.Vector3(GX(i), 1.6, GZ), 0xffd23f, 8, 4); } }
    gr.glow.material.opacity = gr.st === 'cook' ? 0.5 + Math.sin(t * 9 + i) * 0.2 : 0.05; gr.patty.visible = gr.st === 'cook'; gr.patty.material = mat(gr.t > 0.5 ? 0x6a3a1e : 0xd77a5a, { r: 0.6 });
    gr.bar.visible = gr.st === 'cook'; gr.fill.scale.x = Math.max(0.01, gr.t); gr.fill.position.x = -0.75 * (1 - gr.t);
    gr.tap.visible = !S.cooks[i] && gr.st === 'idle' && (S.ready || 0) + cooking() < readyCap(); gr.tap.scale.setScalar(1 + Math.sin(t * 6) * 0.1);
    if (gr.ck.visible) { gr.ck.userData.arm.rotation.x = gr.st === 'cook' ? -1.2 + Math.sin(t * 8 + i) * 0.4 : 0; gr.ck.userData.body.position.y = gr.st === 'cook' ? Math.abs(Math.sin(t * 8 + i)) * 0.04 : 0; }
  });
  arriveT -= dt; if (arriveT <= 0) { arriveT = arriveEvery() * rand(0.7, 1.3); spawnCust(); }
  // queue order
  const line = custs.filter(c => c.st === 'in' || c.st === 'wait'); line.forEach((c, k) => c.slot = k);
  if (S.cashier) serveFront();
  custs.forEach(c => {
    const m = c.m, ud = m.userData;
    if (c.st === 'in' || c.st === 'wait') { const tg = slotPos(c.slot), d = tg.clone().sub(m.position); d.y = 0; const L = d.length();
      if (L > 0.05) { m.position.addScaledVector(d.normalize(), Math.min(L, dt * 3.4)); m.rotation.y = Math.atan2(d.x, d.z); ud.body.position.y = Math.abs(Math.sin(t * 12)) * 0.12; }
      else { c.st = 'wait'; m.rotation.y += (0 - m.rotation.y) * Math.min(1, dt * 6); ud.body.position.y = 0; }
      if (c.st === 'wait') { c.pat -= dt * (c.slot === 0 ? 1 : 0.6); ud.bub.visible = c.slot === 0 && !c.serving; ud.bub.position.y = 1.9 + Math.sin(t * 3) * 0.06; ud.pat.visible = c.slot < 3; ud.pat.scale.x = Math.max(0.01, c.pat / c.pat0); ud.pat.material.color.set(c.pat / c.pat0 > 0.5 ? 0x3fd65a : c.pat / c.pat0 > 0.25 ? 0xffd23f : 0xff4f4f); ud.pat.lookAt(G0.camera.position); if (c.pat <= 0) { c.st = 'leave'; c.sad = 1; happyRun = 0; G0.fx.sfx('hurt'); const [x, y] = scrXY(m.position.clone().setY(2.4)); U.pop(x, y, 'Left hungry', '#ff8a8a', 15); } }
      if (c.serving) { c.serving -= dt; if (c.serving <= 0 && S.ready > 0) { S.ready--; syncTray(); const tip = Math.round(price() * 0.4 * Math.max(0, c.pat / c.pat0)); const v = (price() + tip) * (c.vip ? 3 : 1); earn(v); S.served++; happyRun++; G0.fx.sfx(c.vip ? 'power' : happyRun >= 3 ? 'combo' : 'coin'); if (happyRun >= 3) G0.fx.combo(happyRun); if (c.vip) { G0.fx.flash('#ffd23f', 0.18); G0.fx.burst(m.position.x, 2, m.position.z, [0xffd23f, 0xffffff], 18); } c.st = 'leave'; c.happy = 1; const b = burger(0.5); b.position.set(0, 1.25, 0.45); m.add(b); const [x, y] = scrXY(m.position.clone().setY(2.4)); U.pop(x, y, (c.vip ? 'VIP ' : '') + '+$' + fmtN(v) + (tip ? ' tip!' : ''), '#ffd23f', c.vip ? 22 : 17); burst(m.position.clone().setY(1.6), 0xff4f9a, 10, 4); } else if (c.serving <= 0) c.serving = 0; }
    } else if (c.st === 'leave') { ud.bub.visible = false; ud.pat.visible = false; const tg = new T.Vector3(DOOR[0] + 3, 0, DOOR[1]), d = tg.clone().sub(m.position); d.y = 0; const L = d.length(); m.position.addScaledVector(d.normalize(), Math.min(L, dt * (c.sad ? 2.5 : 3.6))); m.rotation.y = Math.atan2(d.x, d.z); ud.body.position.y = c.happy ? Math.abs(Math.sin(t * 14)) * 0.3 : Math.abs(Math.sin(t * 8)) * 0.05; if (L < 0.2) { c.gone = 1; world.remove(m); } }
  });
  custs = custs.filter(c => !c.gone);
  if (cashier.visible) cashier.userData.arm.rotation.x = custs.some(c => c.serving > 0) ? -1.3 + Math.sin(t * 10) * 0.3 : 0;
}
function fx(dt, t) { const pm = world.userData.pm, m4 = new T.Matrix4(); let n = 0; for (const p of parts) { p.life -= dt; if (p.life <= 0) continue; p.v.y -= p.g * dt; p.p.addScaledVector(p.v, dt); m4.makeTranslation(p.p.x, p.p.y, p.p.z); pm.setMatrixAt(n, m4); pm.setColorAt(n, p.c); n++; } parts = parts.filter(p => p.life > 0); pm.count = n; pm.instanceMatrix.needsUpdate = true; if (pm.instanceColor) pm.instanceColor.needsUpdate = true; ready.forEach((b, k) => b.rotation.y = Math.sin(t * 2 + k) * 0.3); }
function offRate() { const nc = S.cooks.filter(Boolean).length; if (!S.cashier || !nc) return 0; return Math.min(nc / cookTime(), 1 / arriveEvery(), 1 / (serveTime() + 0.6)) * price(); }
// ---------- UI ----------
function tabs() {
  U.tabFns.Kitchen = () => {
    const out = [];
    for (let i = 0; i < S.grills; i++) out.push({ k: 'g' + i, ic: { c: '#5a6378', t: i + 1 }, n: 'Grill ' + (i + 1), d: S.cooks[i] ? 'Cook working \u00b7 ' + cookTime().toFixed(1) + 's per burger' : 'Tap the grill to cook (' + cookTime().toFixed(1) + 's)', b: S.cooks[i] ? { t: 'Hired', s: 'cook', cls: 'g', dis: true } : { t: '$' + fmtN(COOK_COST[i]), s: 'hire cook', cls: 'b', dis: S.cash < COOK_COST[i], fn: () => { if (S.cash < COOK_COST[i]) return; S.cash -= COOK_COST[i]; S.cooks[i] = 1; syncWorld(); save(); U.toast('Cook hired for grill ' + (i + 1) + '!'); } } });
    if (S.grills < GRILL_COST.length) { const c = GRILL_COST[S.grills]; out.push({ k: 'ng', ic: { c: '#3fd65a', t: '+' }, n: 'New grill', d: 'Cook more burgers at once', b: { t: '$' + fmtN(c), cls: 'g', dis: S.cash < c, fn: () => { if (S.cash < c) return; S.cash -= c; S.grills++; syncWorld(); save(); } } }); }
    out.push({ k: 'heat', ic: { c: '#ff5a1a', t: '\u2668' }, n: 'Hotter grills', lv: 'Lv ' + S.heat, d: 'Cook 12% faster', b: { t: '$' + fmtN(heatCost()), dis: S.cash < heatCost(), fn: () => { if (S.cash < heatCost()) return; S.cash -= heatCost(); S.heat++; save(); } } });
    out.push({ k: 'ctr', ic: { c: '#3d7bff', t: '\u25ad' }, n: 'Bigger pass counter', lv: 'Lv ' + S.counter, d: 'Hold ' + readyCap() + ' ready burgers (+2)', b: { t: '$' + fmtN(counterCost()), dis: S.cash < counterCost(), fn: () => { if (S.cash < counterCost()) return; S.cash -= counterCost(); S.counter++; save(); } } });
    return out;
  };
  U.tabFns.Diner = () => {
    const out = [];
    out.push({ k: 'cash', ic: { c: '#3fd65a', t: '$' }, n: 'Cashier', d: S.cashier ? 'Serves customers for you' : 'Tap customers to serve, or hire help', b: S.cashier ? { t: 'Hired', cls: 'g', dis: true } : { t: '$150', s: 'hire', cls: 'b', dis: S.cash < 150, fn: () => { if (S.cash < 150) return; S.cash -= 150; S.cashier = 1; syncWorld(); save(); U.toast('Cashier hired!'); } } });
    if (S.menu < MENU.length - 1) { const c = MENU_COST[S.menu + 1]; out.push({ k: 'menu', ic: { img: icon('bg', g => { g.translate(40, 44); g.fillStyle = '#e8a64a'; g.beginPath(); g.arc(0, -4, 24, Math.PI, 0); g.fill(); g.fillStyle = '#5fc24a'; g.fillRect(-26, -4, 52, 6); g.fillStyle = '#ffcc33'; g.fillRect(-25, 2, 50, 5); g.fillStyle = '#6a3a1e'; g.beginPath(); g.roundRect(-25, 7, 50, 10, 5); g.fill(); g.fillStyle = '#d9963a'; g.beginPath(); g.roundRect(-23, 17, 46, 9, 4); g.fill(); }, '#ff7a1a') }, n: 'New recipe: ' + MENU[S.menu + 1][0], d: 'Sells for $' + MENU[S.menu + 1][1] + ' (now $' + price() + ')', b: { t: '$' + fmtN(c), dis: S.cash < c, fn: () => { if (S.cash < c) return; S.cash -= c; S.menu++; save(); U.toast('Now serving ' + MENU[S.menu][0] + '!'); } } }); }
    out.push({ k: 'ads', ic: { c: '#ff4f9a', t: '!' }, n: 'Flyers & billboards', lv: 'Lv ' + S.ads, d: 'A customer every ' + arriveEvery().toFixed(1) + 's', b: { t: '$' + fmtN(adsCost()), dis: S.cash < adsCost(), fn: () => { if (S.cash < adsCost()) return; S.cash -= adsCost(); S.ads++; save(); } } });
    if (S.exp < EXP.length - 1) { const e = EXP[S.exp + 1]; out.push({ k: 'exp', ic: { c: '#ffd23f', t: '\u2302' }, n: 'Expand: ' + e[0], d: 'Tables, decor, longer line, more customers', b: { t: '$' + fmtN(e[1]), cls: 'g', dis: S.cash < e[1], fn: () => { if (S.cash < e[1]) return; S.cash -= e[1]; S.exp++; syncWorld(); save(); U.toast('Welcome to the ' + EXP[S.exp][0] + '!'); } } }); }
    out.push({ k: 'tip', html: `<b>${EXP[S.exp][0]}</b> \u00b7 serving <b>${MENU[S.menu][0]}</b> for $${price()}. Tap a grill to cook, tap the line to serve (<b>Space</b> does both). Fast service earns tips. With a cashier and cooks the diner earns while you\u2019re away.` });
    return out;
  };
  U.tabFns.More = () => moreItems(U, { scoreName: 'total earned', score: S.total, extra: `Burgers served: <b>${fmtN(S.served)}</b> \u00b7 Away earnings: <b>${offRate() ? '$' + fmtN(offRate() * 0.5) + '/s' : 'hire a cook + cashier'}</b><br>`, end: () => { save(); G0.over(Math.floor(S.total), 'Diner saved'); }, reset: () => { S = fresh(); clearCusts(); syncWorld(); save(); U.toast('Fresh diner!'); U.show('Kitchen'); } });
  U.tabs(['Kitchen', 'Diner', 'More']);
}
// keyboard control for the shop dock: [Tab] switch tab, [↑][↓] highlight a card, [Enter] buy, [X] second button
function dockKeys(G, U) {
  let hk = null; const st = document.createElement('style'); st.textContent = '.b8card.b8kb{outline:3px solid #ffd23f;outline-offset:1px;box-shadow:0 0 14px rgba(255,210,63,.55)}'; document.head.appendChild(st);
  const cards = () => [...U.list.querySelectorAll('.b8card')];
  const keyOf = el => Object.keys(U.cards).find(k => U.cards[k] === el);
  const paint = () => { cards().forEach(c => c.classList.toggle('b8kb', keyOf(c) === hk)); };
  const r0 = U.refresh; U.refresh = () => { r0(); paint(); };
  const s0 = U.show; U.show = n => { s0(n); paint(); };
  addEventListener('keydown', e => {
    if (G.state !== 'play' || !U.dock || document.querySelector('.vr-pause:not(.hide)')) return; const k = e.code, cs = cards();
    if (k === 'Tab') { const names = [...U.tabsEl.children].map(b => b.dataset.t), i = names.indexOf(U.tab); U.show(names[(i + (e.shiftKey ? names.length - 1 : 1)) % names.length]); hk = null; G.fx.sfx('tap'); }
    else if (k === 'ArrowDown' || k === 'ArrowUp') { if (!cs.length) return; let i = cs.findIndex(c => keyOf(c) === hk); i = i < 0 ? (k === 'ArrowDown' ? 0 : cs.length - 1) : (i + (k === 'ArrowDown' ? 1 : cs.length - 1)) % cs.length; hk = keyOf(cs[i]); paint(); cs[i].scrollIntoView({ block: 'nearest' }); G.fx.sfx('step'); }
    else if ((k === 'Enter' || k === 'NumpadEnter' || k === 'KeyX') && hk && U.cards[hk]) { const c = U.cards[hk], b = k === 'KeyX' ? c.children[2] : c.lastChild; if (b && b.style.display !== 'none') { if (b.disabled) G.fx.sfx('hurt'); else { b.click(); G.fx.sfx('coin'); } } }
    else return; e.preventDefault(); e.stopImmediatePropagation();
  }, true);
}
function clearCusts() { custs.forEach(c => world.remove(c.m)); custs = []; }
const ray = new T.Raycaster();
function tapAt(nx, ny) {
  ray.setFromCamera(new T.Vector2(nx, ny), G0.camera);
  const hit = ray.intersectObjects(grills.map(g => g.g), true)[0]; if (hit && hit.object.userData.grill != null) { if (!grillStart(hit.object.userData.grill) && (S.ready || 0) + cooking() >= readyCap()) U.toast('Counter full \u2014 serve some burgers!'); return 'grill'; }
  const p = new T.Vector3(); ray.ray.intersectPlane(new T.Plane(new T.Vector3(0, 1, 0), 0), p);
  if (p.z > CZ - 0.2) { if (serveFront()) return 'serve'; }
  if (p.z < CZ) { const i = Math.round((p.x + 5.5) / 2.2); if (grillStart(Math.max(0, Math.min(S.grills - 1, i)))) return 'grill'; }
  return act();
}
function act() { if (serveFront()) return 'serve'; for (let i = 0; i < S.grills; i++) if (grillStart(i)) return 'grill'; return ''; }
game({
  id: ID, title: 'Burger Boss', sky: 0x8fd3ff, fov: 42, shadowSize: 16,
  keys: '[Space] cook + serve · [Tab] shop tab · [↑] [↓] pick upgrade · [Enter] buy',
  howto: 'Tap a grill to cook a burger, then tap your critter customers to serve them before they lose patience. Hire cooks and a cashier, unlock tastier recipes and expand your diner. <b>Space</b> cooks and serves. The diner keeps earning while you\u2019re away once staffed. Crowned VIP critters pay triple!<br>Keys: Space cooks and serves, Tab switches shop tabs, ↑↓ pick an upgrade, Enter buys.',
  init(G) {
    G0 = G; S = Object.assign(fresh(), loadS(ID) || {}); buildWorld(G); syncWorld();
    U = mkUI(); dockKeys(G, U); U.chips([['c', '#ffd23f'], ['r', '#ff7a1a'], ['q', '#ff8fa8']]); tabs(); U.show('Kitchen');
    const place = () => { const r = U.dockRect(), ff = (innerWidth - r.side) / innerWidth, a = G.aspect * ff, ph = a < 0.8, d = Math.max(18, (ph ? 15.5 : 19) / (0.75 * a)); G.camera.position.set(0.4, d * (ph ? 0.8 : 0.62), d * (ph ? 0.6 : 0.78) + 1); G.camera.lookAt(0.4, 0, 0.1); frameCam(G, U); };
    G.onResize = place; place();
    G.onTap((nx, ny) => tapAt(nx, ny));
    G.onPress(k => { if (k === 'act') { const sv = serveFront(); let ck = 0; for (let i = 0; i < S.grills; i++) if (grillStart(i)) ck++; if (sv || ck) G.fx.sfx(sv ? 'select' : 'step'); } });
    addEventListener('pagehide', () => { save(); bumpBest(ID, S.total); });
    document.addEventListener('visibilitychange', () => { if (document.hidden) { save(); bumpBest(ID, S.total); } });
    setInterval(() => { if (G.state === 'play') U.refresh(); }, 250);
  },
  start(G) {
    S = Object.assign(fresh(), loadS(ID) || {}); clearCusts(); syncWorld(); arriveT = 1;
    const away = Math.min((Date.now() - (S.t || Date.now())) / 1000, 2 * 3600), r = offRate();
    if (away > 30 && r > 0) { const v = r * away * 0.5; earn(v); S.served += Math.floor(v / price()); setTimeout(() => U.toast('Welcome back! Your staff earned $' + fmtN(v) + ' (' + fmtT(away) + ')', 3500), 300); }
    save(); U.show(U.tab || 'Kitchen');
    window.__dbg = { get cash() { return S.cash; }, get total() { return S.total; }, get ready() { return S.ready || 0; }, get served() { return S.served; }, get custs() { return custs.map(c => c.st + c.slot); }, tapAt, act, tick(sec) { for (let k = 0; k < sec * 30; k++) step(1 / 30, k / 30); }, get grills() { return grills.map(g => g.st); } };
  },
  update(G, dt, t) {
    step(dt, t); fx(dt, t);
    saveT += dt; if (saveT > 3) { saveT = 0; save(); }
    U.chip('c', '$' + fmtN(S.cash)); U.chip('r', (S.ready || 0) + '/' + readyCap() + ' ready'); U.chip('q', custs.filter(c => c.st !== 'leave').length + ' in line');
    G.setScore(S.total, '$' + fmtN(S.cash));
  },
  idle(G, dt, t) { fx(dt, t); },
});
