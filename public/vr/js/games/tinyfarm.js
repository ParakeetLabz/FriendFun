// Tiny Farm — plant, water and harvest crops on a voxel plot, sell at the market, raise animals, day by day.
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
const ID = 'tinyfarm', DAY = 90;
// name, seed cost, sell price, grow seconds (watered), colour, unlock cost
const CROPS = [['Carrot', 2, 7, 18, '#ff8a2a', 0], ['Wheat', 3, 10, 26, '#e8c05a', 0], ['Tomato', 6, 20, 40, '#ff3a3a', 60], ['Corn', 10, 34, 55, '#ffd23f', 220], ['Pumpkin', 18, 62, 80, '#ff7a1a', 700], ['Strawberry', 30, 100, 105, '#ff4f6a', 2000], ['Melon', 50, 175, 150, '#5fbf4a', 6000], ['Sunflower', 80, 290, 200, '#ffcc22', 15000]];
const ANIMALS = [['Chicken', 120, 'Egg', 22], ['Cow', 650, 'Milk', 105], ['Sheep', 1800, 'Wool', 290], ['Pig', 5000, 'Truffle', 800]];
const SIZES = [4, 5, 6], EXP_COST = [0, 500, 4000];
let cur = 0, curM, quiet = false;
let S, U, G0, saveT = 0, world, tiles = [], tileGroup, animalsG, ray = new T.Raycaster(), parts = [], sunL, skyM, mode = 'auto', dayFlash = 0;
const fresh = () => ({ coins: 30, total: 0, day: 1, dayT: 0, sz: 0, plot: Array(36).fill(null).map(() => ({ c: -1, g: 0, w: 0 })), seeds: [1, 1, 0, 0, 0, 0, 0, 0], sel: 0, inv: {}, an: [], sprink: 0, can: 0, harvests: 0, t: Date.now() });
const save = () => { S.t = Date.now(); saveS(ID, S); };
const N = () => SIZES[S.sz];
const mult = i => 0.85 + 0.3 * (0.5 + 0.5 * Math.sin(S.day * 1.3 + i * 2.1)); // daily market swing
const priceOf = k => { const ci = CROPS.findIndex(c => c[0] === k); if (ci >= 0) return Math.round(CROPS[ci][2] * mult(ci)); const a = ANIMALS.find(a => a[2] === k); return a ? Math.round(a[3] * mult(9 + ANIMALS.indexOf(a))) : 0; };
const earn = v => { S.coins += v; S.total += v; };
// ---------- models ----------
const protos = {};
function cropModel(ci, stage) { // stage 0 sprout, 1 growing, 2 ripe
  const k = ci + '_' + stage; if (protos[k]) return protos[k].clone();
  const g = new T.Group(), c = CROPS[ci][4], leaf = mat(0x4cbb4a, { flat: true }), dk = mat(0x2f8a3a, { flat: true });
  const s = stage === 0 ? 0.45 : stage === 1 ? 0.75 : 1;
  if (stage === 0) { for (const a of [-0.5, 0.5]) { const l = at(new T.Mesh(new T.SphereGeometry(0.12, 8, 6), leaf), a * 0.18, 0.18, 0, g); l.scale.set(1, 0.5, 1.6); l.rotation.z = a; } at(new T.Mesh(new T.CylinderGeometry(0.025, 0.03, 0.18, 5), leaf), 0, 0.09, 0, g); protos[k] = g; return g.clone(); }
  const n = ci; // shape by crop
  if (n === 0) { for (let i = 0; i < 3; i++) { const l = at(new T.Mesh(new T.ConeGeometry(0.08, 0.5 * s, 5), leaf), (i - 1) * 0.08, 0.25 * s + 0.05, 0, g); l.rotation.z = (i - 1) * 0.35; } if (stage === 2) at(new T.Mesh(new T.ConeGeometry(0.16, 0.3, 7), mat(c)), 0, 0.02, 0, g).rotation.x = Math.PI; }
  if (n === 1) for (let i = 0; i < 7; i++) { const a = i * 0.9, r = 0.12 + (i % 3) * 0.06; at(new T.Mesh(new T.CylinderGeometry(0.02, 0.02, 0.7 * s, 4), mat(stage === 2 ? 0xd9b04a : 0x7ac24a)), Math.cos(a) * r, 0.35 * s, Math.sin(a) * r, g); at(new T.Mesh(new T.SphereGeometry(0.05, 6, 4), mat(stage === 2 ? c : 0x9ad05a)), Math.cos(a) * r, 0.72 * s, Math.sin(a) * r, g).scale.y = 2.2; }
  if (n === 2 || n === 5) { const b = at(new T.Mesh(new T.IcosahedronGeometry(0.3 * s, 1), leaf), 0, 0.3 * s, 0, g); b.scale.y = 0.85; if (stage === 2) for (let i = 0; i < 5; i++) { const a = i * 1.25; at(new T.Mesh(new T.SphereGeometry(n === 2 ? 0.09 : 0.07, 8, 6), mat(c, { r: 0.3 })), Math.cos(a) * 0.26, 0.25 + (i % 2) * 0.15, Math.sin(a) * 0.26, g); } }
  if (n === 3) { at(new T.Mesh(new T.CylinderGeometry(0.04, 0.05, 1.3 * s, 6), leaf), 0, 0.65 * s, 0, g); for (let i = 0; i < 4; i++) { const l = at(new T.Mesh(new T.BoxGeometry(0.06, 0.5 * s, 0.02), dk), 0, 0.4 * s + i * 0.2 * s, 0, g); l.rotation.set(0, i * 1.6, 0.8); l.position.x = Math.cos(i * 1.6) * 0.12; l.position.z = Math.sin(i * 1.6) * 0.12; } if (stage === 2) { const cob = at(new T.Mesh(new T.CylinderGeometry(0.07, 0.06, 0.32, 8), mat(c)), 0.09, 0.85, 0, g); cob.rotation.z = -0.3; } }
  if (n === 4 || n === 6) { for (let i = 0; i < 3; i++) { const l = at(new T.Mesh(new T.CircleGeometry(0.16, 7), mat(0x3fae4f, { flat: true })), Math.cos(i * 2.1) * 0.25, 0.04, Math.sin(i * 2.1) * 0.25, g); l.rotation.x = -Math.PI / 2; }
    if (stage >= 1) { const f = at(new T.Mesh(new T.SphereGeometry(0.3 * s, 14, 10), mat(stage === 2 ? c : 0x9ad05a, { r: 0.5 })), 0, 0.22 * s, 0, g); f.scale.y = n === 4 ? 0.7 : 0.85; if (n === 4) for (let i = 0; i < 6; i++) { const r = at(new T.Mesh(new T.TorusGeometry(0.3 * s, 0.015, 4, 16), mat(0xd05a10)), 0, 0.22 * s, 0, g); r.rotation.y = i * 0.52; r.scale.y = 0.7; } if (n === 4 && stage === 2) at(new T.Mesh(new T.CylinderGeometry(0.03, 0.04, 0.14, 5), mat(0x5a8a2a)), 0, 0.46, 0, g); } }
  if (n === 7) { at(new T.Mesh(new T.CylinderGeometry(0.04, 0.05, 1.5 * s, 6), leaf), 0, 0.75 * s, 0, g); for (const sx of [-1, 1]) { const l = at(new T.Mesh(new T.SphereGeometry(0.12, 8, 6), leaf), sx * 0.12, 0.6 * s, 0, g); l.scale.set(1.5, 0.3, 1); }
    if (stage === 2) { const h = new T.Group(); h.position.set(0, 1.5, 0.05); h.rotation.x = 0.5; g.add(h); for (let i = 0; i < 10; i++) { const p = at(new T.Mesh(new T.SphereGeometry(0.08, 6, 4), mat(c)), Math.cos(i * 0.63) * 0.2, Math.sin(i * 0.63) * 0.2, 0, h); p.scale.set(1, 1.6, 0.4); p.rotation.z = i * 0.63 + Math.PI / 2; } at(new T.Mesh(new T.CylinderGeometry(0.14, 0.14, 0.06, 12), mat(0x6a3a1e)), 0, 0, 0.02, h).rotation.x = Math.PI / 2; } }
  protos[k] = g; return g.clone();
}
function animal(kind) {
  const g = new T.Group(), b = new T.Group(); g.add(b);
  const C = [[0xffffff, 0xff3a3a, 0.55], [0xffffff, 0x2a2a2a, 1.0], [0xf4efe4, 0x2a2a2a, 0.9], [0xffb3c6, 0xff8aa8, 0.85]][kind];
  const s = C[2], body = mat(C[0], { r: 0.8 });
  if (kind === 0) { at(new T.Mesh(new T.SphereGeometry(0.35, 14, 10), body), 0, 0.42, 0, b).scale.set(1, 0.95, 1.15); at(new T.Mesh(new T.SphereGeometry(0.22, 12, 8), body), 0, 0.78, 0.28, b); at(new T.Mesh(new T.ConeGeometry(0.06, 0.14, 4), mat(0xffb000)), 0, 0.76, 0.52, b).rotation.x = Math.PI / 2; at(new T.Mesh(M.rbox(0.06, 0.14, 0.14, 0.03), mat(0xff3a3a)), 0, 1.0, 0.28, b); M.face(b, 0.82, 0.48, 0.32, { mouth: false, cheeks: false }); for (const sx of [-1, 1]) at(new T.Mesh(new T.CylinderGeometry(0.02, 0.02, 0.2, 4), mat(0xffb000)), sx * 0.1, 0.1, 0, b); }
  else { const bw = 0.55 * s; at(new T.Mesh(kind === 2 ? new T.IcosahedronGeometry(bw, 1) : M.rbox(bw * 1.4, bw * 1.1, bw * 2, 0.18), kind === 2 ? mat(C[0], { flat: true, r: 1 }) : body), 0, 0.75 * s, 0, b).scale.set(kind === 2 ? 1.1 : 1, 1, kind === 2 ? 1.4 : 1);
    if (kind === 1) for (const [x, z] of [[0.15, 0.3], [-0.2, -0.2], [0.22, -0.35]]) at(new T.Mesh(new T.SphereGeometry(0.18, 8, 6), mat(0x2a2a2a)), x, 0.95, z, b).scale.set(1, 0.6, 1);
    const head = new T.Group(); head.position.set(0, 0.95 * s, bw * 1.1); b.add(head); at(new T.Mesh(M.rbox(0.48 * s, 0.42 * s, 0.4 * s, 0.12), kind === 2 ? mat(0x3a3a3a) : body), 0, 0, 0, head);
    if (kind === 1 || kind === 3) at(new T.Mesh(M.rbox(0.32 * s, 0.2 * s, 0.12, 0.06), mat(0xffb3c6)), 0, -0.08 * s, 0.22 * s, head);
    M.face(head, 0.04 * s, 0.21 * s, 0.38 * s, { mouth: false, cheeks: false });
    for (const sx of [-1, 1]) { at(new T.Mesh(new T.SphereGeometry(0.08, 8, 6), kind === 2 ? mat(0x3a3a3a) : body), sx * 0.27 * s, 0.14 * s, 0, head).scale.set(1.4, 0.6, 0.8); if (kind === 1) at(new T.Mesh(new T.ConeGeometry(0.04, 0.16, 5), mat(0xf4efe4)), sx * 0.14, 0.27 * s, 0, head); }
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) at(new T.Mesh(M.rbox(0.14 * s, 0.4 * s, 0.14 * s, 0.04), kind === 2 ? mat(0x3a3a3a) : body), sx * bw * 0.45, 0.2 * s, sz * bw * 0.7, b); }
  g.userData = { b, ph: rand(0, 6), tx: 0, tz: 0, t: 0 }; return g;
}
function buildWorld(G) {
  const sc = G.scene; world = new T.Group(); sc.add(world);
  M.ground(sc, 140, 140, 0x6fcf6a, { y: -0.02 });
  M.scatter(sc, 'tree', 22, { area: [34, 26], avoid: (x, z) => Math.abs(x) < 13 && Math.abs(z) < 10 });
  M.scatter(sc, 'flower', 30, { area: [14, 10], avoid: (x, z) => Math.abs(x) < 9 && Math.abs(z) < 6 });
  for (let i = 0; i < 5; i++) { const c = M.cloud(); c.position.set(-30 + i * 15, 14 + (i % 2) * 2, -28); c.scale.setScalar(1.7); sc.add(c); c.userData.cl = 1; world.userData.cl = (world.userData.cl || []).concat(c); }
  tileGroup = new T.Group(); world.add(tileGroup);
  // barn
  const barn = new T.Group(); barn.position.set(-8.6, 0, -3.4); barn.rotation.y = 0.35; world.add(barn);
  at(new T.Mesh(M.rbox(3.4, 2.6, 2.8, 0.1), mat(0xc8402e)), 0, 1.3, 0, barn); for (const sx of [-1, 1]) { const r = at(new T.Mesh(M.rbox(2.25, 0.18, 3.1, 0.06), mat(0x5a2a24)), sx * 0.88, 3.05, 0, barn); r.rotation.z = -sx * 0.62; }
  at(new T.Mesh(new T.CylinderGeometry(0.01, 1.7, 0.95, 4, 1), mat(0xc8402e)), 0, 3.0, 1.32, barn).visible = false;
  at(new T.Mesh(M.rbox(1.4, 1.7, 0.1, 0.04), mat(0xf4efe4)), 0, 0.85, 1.42, barn); for (const r of [0.75, -0.75]) { const x = at(new T.Mesh(new T.BoxGeometry(0.12, 1.9, 0.05), mat(0xf4efe4)), 0, 0.85, 1.48, barn); x.rotation.z = r; }
  at(new T.Mesh(M.rbox(0.8, 0.6, 0.1, 0.04), mat(0xf4efe4)), 0, 2.2, 1.42, barn);
  const silo = new T.Group(); silo.position.set(-10.9, 0, -4.6); world.add(silo); at(new T.Mesh(new T.CylinderGeometry(0.8, 0.8, 3.6, 14), mat(0xb8c0cc, { m: 0.4 })), 0, 1.8, 0, silo); at(new T.Mesh(new T.SphereGeometry(0.8, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), mat(0x8a93a8, { m: 0.4 })), 0, 3.6, 0, silo);
  // pen
  const pen = new T.Group(); pen.position.set(8.2, 0, 0.5); world.add(pen); world.userData.pen = pen;
  for (const [x, z, r] of [[0, -2.6, 0], [0, 2.6, 0], [-2.6, 0, Math.PI / 2], [2.6, 0, Math.PI / 2]]) { const f = M.fence(5); f.position.set(x, 0, z); f.rotation.y = r; pen.add(f); }
  at(new T.Mesh(new T.CircleGeometry(2.5, 20), mat(0x9adf6a)), 0, 0.02, 0, pen).rotation.x = -Math.PI / 2;
  const trough = at(new T.Mesh(M.rbox(1.4, 0.4, 0.5, 0.08), mat(0x8a5a2b)), 1.4, 0.2, -1.9, pen); at(new T.Mesh(M.rbox(1.2, 0.08, 0.35, 0.03), mat(0xe8c05a)), 1.4, 0.4, -1.9, pen);
  animalsG = new T.Group(); pen.add(animalsG);
  // scarecrow
  const sc2 = person({ shirt: 0x3d7bff, pants: 0x8a5a2b, hat: true, skin: 0xe8c05a }); sc2.position.set(-6.2, 0, 2.8); sc2.rotation.y = 0.4; sc2.scale.setScalar(1.1); sc2.userData.arm.rotation.z = 1.4; sc2.userData.arm2.rotation.z = -1.4; world.add(sc2);
  // sun disc + particles
  sunL = at(new T.Mesh(new T.SphereGeometry(2.2, 16, 12), new T.MeshBasicMaterial({ color: 0xfff0a0 })), 0, 30, -60, sc);
  const pm = new T.InstancedMesh(new T.BoxGeometry(0.14, 0.14, 0.14), new T.MeshBasicMaterial(), 160); for (let i = 0; i < 160; i++) pm.setColorAt(i, new T.Color(1, 1, 1)); pm.count = 0; world.add(pm); world.userData.pm = pm;
  G.shade(world);
}
const soilDry = mat(0x9a6a40, { r: 0.95 }), soilWet = mat(0x5a3a22, { r: 0.6 }), soilGeo = M.rbox(1.25, 0.32, 1.25, 0.1);
function tileXZ(i) { const n = N(), c = i % n, r = Math.floor(i / n), sp = 1.45; return [(c - (n - 1) / 2) * sp, (r - (n - 1) / 2) * sp + 0.5]; }
function syncTiles() {
  G0.clear(tileGroup); tiles = [];
  const n = N(); const border = at(new T.Mesh(M.rbox(n * 1.45 + 0.5, 0.18, n * 1.45 + 0.5, 0.1), mat(0x7a5232)), 0, 0.09, 0.5, tileGroup);
  for (let i = 0; i < n * n; i++) { const [x, z] = tileXZ(i); const m = at(new T.Mesh(soilGeo, soilDry), x, 0.25, z, tileGroup); m.userData.tile = i; const crop = new T.Group(); crop.position.set(x, 0.41, z); tileGroup.add(crop);
    const drop = at(new T.Mesh(new T.SphereGeometry(0.12, 8, 6), mat(0x4fb8ff, { e: 0x2a6aff, ei: 0.4 })), x, 1.3, z, tileGroup); drop.scale.y = 1.4; drop.visible = false;
    const spark = at(new T.Mesh(new T.OctahedronGeometry(0.14, 0), new T.MeshBasicMaterial({ color: 0xfff3a0 })), x, 1.5, z, tileGroup); spark.visible = false;
    tiles.push({ m, crop, drop, spark, key: '' }); }
  G0.shade(tileGroup); syncCrops();
}
function stageOf(p) { return p.c < 0 ? -1 : p.g >= 1 ? 2 : p.g >= 0.35 ? 1 : 0; }
function syncCrops() { tiles.forEach((t, i) => { const p = S.plot[i], st = stageOf(p), k = p.c + '_' + st; t.m.material = p.w ? soilWet : soilDry; if (t.key !== k) { t.key = k; G0.clear(t.crop); if (st >= 0) { const cm = cropModel(p.c, st); G0.shade(cm); t.crop.add(cm); t.crop.userData.pop = 0; } } t.drop.visible = p.c >= 0 && st < 2 && !p.w; t.spark.visible = st === 2; }); }
function syncAnimals() { G0.clear(animalsG); S.an.forEach((a, k) => { const m = animal(a.k); m.position.set(rand(-1.8, 1.8), 0, rand(-1.6, 1.8)); G0.shade(m); animalsG.add(m); }); }
// ---------- actions ----------
function burst(p, c, n = 8) { for (let k = 0; k < n; k++) parts.push({ p: p.clone(), v: new T.Vector3(rand(-1.5, 1.5), rand(1.5, 4), rand(-1.5, 1.5)), life: rand(0.5, 0.9), c: new T.Color(c) }); if (parts.length > 160) parts.splice(0, parts.length - 160); }
const tv = new T.Vector3(); function scrXY(v) { tv.copy(v).project(G0.camera); return [(tv.x + 1) / 2 * innerWidth, (1 - tv.y) / 2 * innerHeight]; }
function tapTile(i) {
  const p = S.plot[i], st = stageOf(p), [x, z] = tileXZ(i), w = new T.Vector3(x, 1.2, z), [sx, sy] = scrXY(w);
  if (st === 2) { const k = CROPS[p.c][0]; S.inv[k] = (S.inv[k] || 0) + 1; S.harvests++; burst(w, CROPS[p.c][4], 12); U.pop(sx, sy, '+1 ' + k, '#ffffff', 15); if (!quiet) G0.fx.sfx('coin');
    if (Math.random() < 0.08) { const g = Math.max(5, Math.round(priceOf(k) * 3)); earn(g); setTimeout(() => U.pop(sx, sy - 24, 'GOLDEN +' + g, '#ffd23f', 18), 200); burst(w, 0xffd23f, 16); G0.fx.sfx('power'); G0.fx.flash('#ffd23f', 0.15); } S.plot[i] = { c: -1, g: 0, w: 0 }; save(); syncCrops(); return 'harvest'; }
  if (st >= 0 && !p.w) { p.w = 1; burst(w, 0x4fb8ff, 10); if (!quiet) G0.fx.sfx('tap'); syncCrops(); return 'water'; }
  if (st < 0) { const c = CROPS[S.sel]; if (!S.seeds[S.sel]) { U.toast('Unlock ' + c[0] + ' seeds first'); return ''; } if (S.coins < c[1]) { U.toast('Not enough coins for ' + c[0] + ' seeds'); return ''; } S.coins -= c[1]; S.plot[i] = { c: S.sel, g: 0, w: S.sprink ? 1 : 0 }; burst(w, 0x8a5a2b, 6); if (!quiet) G0.fx.sfx('step'); syncCrops(); save(); return 'plant'; }
  return '';
}
function doAll() { // keyboard / Space: harvest ripe, water dry, plant empty
  const n = N() * N(); let did = 0; quiet = true;
  for (let i = 0; i < n; i++) if (stageOf(S.plot[i]) === 2) { tapTile(i); did++; }
  for (let i = 0; i < n; i++) if (S.plot[i].c >= 0 && !S.plot[i].w) { tapTile(i); did++; }
  for (let i = 0; i < n; i++) if (S.plot[i].c < 0 && S.coins >= CROPS[S.sel][1] && S.seeds[S.sel]) { tapTile(i); did++; }
  quiet = false; if (did) { G0.fx.sfx(did >= 4 ? 'combo' : 'select'); if (did >= 3) G0.fx.combo(did); }
  return did;
}
function sellAll() { let v = 0; for (const k in S.inv) { v += priceOf(k) * S.inv[k]; S.inv[k] = 0; } if (v) { earn(v); U.toast('Sold everything for ' + fmtN(v) + ' coins!'); save(); G0.fx.sfx('power'); G0.fx.flash('#ffd23f', 0.15); } return v; }
function newDay(silent) {
  S.day++; S.dayT = 0; let fed = 0, made = [];
  S.an.forEach(a => { const A = ANIMALS[a.k]; if ((S.inv.Wheat || 0) > 0) { S.inv.Wheat--; fed++; S.inv[A[2]] = (S.inv[A[2]] || 0) + 1; made.push(A[2]); } });
  S.plot.forEach(p => { p.w = S.sprink && p.c >= 0 ? 1 : 0; });
  if (!silent) { syncCrops(); dayFlash = 1.5; U.toast('Day ' + S.day + (made.length ? ' \u00b7 animals made ' + made.length + ' goods' : S.an.length ? ' \u00b7 animals need wheat to produce!' : '') + (S.sprink ? '' : ' \u00b7 crops need water')); save(); }
}
function grow(dt) { const n = N() * N(); for (let i = 0; i < n; i++) { const p = S.plot[i]; if (p.c >= 0 && p.w && p.g < 1) { p.g = Math.min(1, p.g + dt / CROPS[p.c][3]); } } }
// ---------- UI ----------
function cropIcon(ci) { return icon('crop' + ci, g => { const c = CROPS[ci][4]; g.translate(40, 44); g.fillStyle = '#4cbb4a'; g.beginPath(); g.ellipse(-8, -18, 6, 12, -0.5, 0, 7); g.ellipse(8, -18, 6, 12, 0.5, 0, 7); g.fill(); g.fillStyle = c; g.beginPath(); g.arc(0, 6, 18, 0, 7); g.fill(); g.fillStyle = 'rgba(255,255,255,.4)'; g.beginPath(); g.arc(-6, 0, 5, 0, 7); g.fill(); }, '#5a8a4a'); }
function tabs() {
  U.tabFns.Seeds = () => CROPS.map((c, i) => ({ k: 'c' + i, ic: { img: cropIcon(i) }, n: c[0] + (S.sel === i ? ' \u2713' : ''), d: S.seeds[i] ? 'Seed ' + c[1] + ' \u00b7 sells ~' + priceOf(c[0]) + ' \u00b7 ' + c[3] + 's watered' : 'Unlock to plant', lock: !S.seeds[i],
    b: S.seeds[i] ? { t: S.sel === i ? 'Planting' : 'Plant', cls: S.sel === i ? 'g' : 'b', dis: S.sel === i, fn: () => { S.sel = i; save(); } } : { t: fmtN(c[5]), s: 'unlock', dis: S.coins < c[5], fn: () => { if (S.coins < c[5]) return; S.coins -= c[5]; S.seeds[i] = 1; S.sel = i; save(); U.toast(c[0] + ' seeds unlocked!'); } } }));
  U.tabFns.Market = () => { const ks = Object.keys(S.inv).filter(k => S.inv[k] > 0); const tot = ks.reduce((a, k) => a + priceOf(k) * S.inv[k], 0);
    return [{ k: 'all', ic: { c: '#ffd23f', t: '$' }, n: 'Sell everything', d: ks.length ? 'Worth ' + fmtN(tot) + ' coins today' : 'Harvest crops to sell them', b: { t: 'Sell all', cls: 'g', dis: !ks.length, fn: sellAll } }]
      .concat(ks.map(k => { const ci = CROPS.findIndex(c => c[0] === k); const m = ci >= 0 ? mult(ci) : 1; return { k: 'i' + k, ic: ci >= 0 ? { img: cropIcon(ci) } : { c: '#f4efe4', t: k[0] }, n: k, lv: '\u00d7' + S.inv[k], d: priceOf(k) + ' each today' + (m > 1.05 ? ' \u2191 good price' : m < 0.95 ? ' \u2193 low' : ''), b: { t: 'Sell', s: fmtN(priceOf(k) * S.inv[k]), fn: () => { const v = priceOf(k) * S.inv[k]; S.inv[k] = 0; earn(v); save(); } }, b2: k === 'Wheat' && S.an.length ? { t: 'Keep', s: 'feed', dis: true } : null }; }))
      .concat([{ k: 'tip', html: 'Prices change every day \u2014 sell when they\u2019re high. Animals eat <b>1 wheat</b> each per day to make goods.' }]); };
  U.tabFns.Farm = () => { const out = ANIMALS.map((a, k) => { const c = Math.ceil(a[1] * Math.pow(1.6, S.an.filter(x => x.k === k).length)); return { k: 'a' + k, ic: { c: ['#f4efe4', '#2a2a2a', '#d8d2c4', '#ffb3c6'][k], t: a[0][0] }, n: a[0], lv: S.an.filter(x => x.k === k).length || '', d: 'Makes ' + a[2] + ' (~' + priceOf(a[2]) + ') daily, eats wheat', b: { t: fmtN(c), dis: S.coins < c || S.an.length >= 8, fn: () => { if (S.coins < c) return; S.coins -= c; S.an.push({ k }); syncAnimals(); save(); U.toast('A ' + a[0].toLowerCase() + ' joined the farm!'); } } }; });
    out.push({ k: 'spr', ic: { c: '#4fb8ff', t: '\u2614' }, n: 'Sprinklers', d: 'Waters every crop each morning (and while away)', b: S.sprink ? { t: 'Owned', cls: 'g', dis: true } : { t: '450', dis: S.coins < 450, fn: () => { if (S.coins < 450) return; S.coins -= 450; S.sprink = 1; S.plot.forEach(p => { if (p.c >= 0) p.w = 1; }); syncCrops(); save(); U.toast('Sprinklers installed!'); } } });
    if (S.sz < SIZES.length - 1) { const c = EXP_COST[S.sz + 1]; out.push({ k: 'exp', ic: { c: '#9a6a40', t: '+' }, n: 'Bigger field', d: SIZES[S.sz + 1] + '\u00d7' + SIZES[S.sz + 1] + ' plot', b: { t: fmtN(c), cls: 'g', dis: S.coins < c, fn: () => { if (S.coins < c) return; S.coins -= c; const old = N(), keep = S.plot.slice(0, old * old); S.sz++; const n = N(); S.plot = Array(36).fill(null).map(() => ({ c: -1, g: 0, w: 0 })); keep.forEach((p, i) => { S.plot[Math.floor(i / old) * n + i % old] = p; }); syncTiles(); save(); placeCam(); U.toast('Field expanded!'); } } }); }
    out.push({ k: 'day', ic: { c: '#ffb000', t: '\u263c' }, n: 'Sleep till morning', d: 'Skip to day ' + (S.day + 1), b: { t: 'Sleep', cls: 'b', fn: () => newDay() } });
    return out; };
  U.tabFns.More = () => moreItems(U, { scoreName: 'total coins earned', score: S.total, extra: `Day <b>${S.day}</b> \u00b7 Harvests <b>${fmtN(S.harvests)}</b> \u00b7 Animals <b>${S.an.length}</b><br>`, end: () => { save(); G0.over(Math.floor(S.total), 'Farm saved'); }, reset: () => { S = fresh(); syncTiles(); syncAnimals(); save(); placeCam(); U.toast('A fresh field!'); U.show('Seeds'); } });
  U.tabs(['Seeds', 'Market', 'Farm', 'More']);
}
function placeCam() { const r = U.dockRect(), ff = (innerWidth - r.side) / innerWidth, a = G0.aspect * ff, n = N(), wd = 22 + n * 0.6, d = Math.max(14, (a < 0.8 ? wd * 0.5 : wd * 0.55) / (0.75 * Math.min(a, 1.3))); G0.camera.position.set(0, d * 0.62, d * 0.8 + 0.5); G0.camera.lookAt(0, 0, -0.2); frameCam(G0, U); }
function fx(dt, t) {
  const pm = world.userData.pm, m4 = new T.Matrix4(); let n = 0; for (const p of parts) { p.life -= dt; if (p.life <= 0) continue; p.v.y -= 9 * dt; p.p.addScaledVector(p.v, dt); m4.makeTranslation(p.p.x, p.p.y, p.p.z); pm.setMatrixAt(n, m4); pm.setColorAt(n, p.c); n++; } parts = parts.filter(p => p.life > 0); pm.count = n; pm.instanceMatrix.needsUpdate = true; if (pm.instanceColor) pm.instanceColor.needsUpdate = true;
  tiles.forEach((tl, i) => { tl.drop.position.y = 1.2 + Math.sin(t * 3 + i) * 0.1; tl.spark.rotation.y = t * 2; tl.spark.position.y = 1.5 + Math.sin(t * 4 + i) * 0.12; const c = tl.crop.children[0]; if (c) { tl.crop.userData.pop = Math.min(1, (tl.crop.userData.pop || 0) + dt * 4); const s = tl.crop.userData.pop; c.scale.setScalar(s < 1 ? 0.5 + Math.sin(s * Math.PI * 0.75) * 0.7 : 1); c.rotation.z = Math.sin(t * 1.5 + i) * 0.04; } });
  animalsG.children.forEach(a => { const u = a.userData; u.t -= dt; if (u.t <= 0) { u.t = rand(1.5, 4); u.tx = rand(-1.8, 1.8); u.tz = rand(-1.6, 1.8); } const dx = u.tx - a.position.x, dz = u.tz - a.position.z, L = Math.hypot(dx, dz); if (L > 0.1) { a.position.x += dx / L * dt * 0.6; a.position.z += dz / L * dt * 0.6; a.rotation.y = Math.atan2(dx, dz); u.b.position.y = Math.abs(Math.sin(t * 8 + u.ph)) * 0.06; } else u.b.position.y = 0; });
  (world.userData.cl || []).forEach(c => { c.position.x += dt * 0.5; if (c.position.x > 40) c.position.x = -40; });
  // day light
  const f = S.dayT / DAY, sunA = f * Math.PI, el = Math.sin(sunA); sunL.position.set(Math.cos(sunA) * -50, 6 + el * 30, -60); const L = 0.35 + 0.65 * Math.min(1, el * 1.6 + 0.15);
  G0.sun.intensity = 2.1 * L; sunL.material.color.setHSL(0.12, 1, 0.6 + el * 0.25);
  if (!world.userData.hemi) G0.scene.traverse(o => { if (o.isHemisphereLight) world.userData.hemi = o; }); if (world.userData.hemi) world.userData.hemi.intensity = 0.5 + 0.85 * L;
  dayFlash = Math.max(0, dayFlash - dt);
}
game({
  id: ID, title: 'Tiny Farm', sky: 0x8fd3ff, fov: 42, shadowSize: 14,
  howto: 'Tap empty soil to plant, tap dry crops to water them, tap ripe crops (sparkles) to harvest. Sell at the Market when prices are good, unlock new seeds, raise animals and build sprinklers. <b>Space</b> harvests, waters and plants everything at once. Lucky harvests turn GOLDEN for bonus coins.<br><b>Keys:</b> arrows/WASD move the field cursor · Enter tends that plot · Q/E switch seeds · X sell all · 1–4 tabs · Tab + Enter use the side panel.',
  keys: '[Arrows] cursor · [Enter] tend plot · [Space] tend all · [Q] / [E] seed · [X] sell all · [1-4] tabs · [Tab] panel',
  init(G) {
    G0 = G; S = Object.assign(fresh(), loadS(ID) || {}); buildWorld(G); syncTiles(); syncAnimals();
    U = mkUI(); U.chips([['c', '#ffd23f'], ['d', '#ffb000'], ['s', '#3fd65a']]); tabs(); U.show('Seeds');
    G.onResize = placeCam; placeCam();
    G.onTap((nx, ny) => { ray.setFromCamera(new T.Vector2(nx, ny), G.camera); const h = ray.intersectObjects(tiles.map(t => t.m), false)[0]; if (h) { tapTile(h.object.userData.tile); return; }
      const p = new T.Vector3(); if (ray.ray.intersectPlane(new T.Plane(new T.Vector3(0, 1, 0), -0.4), p)) { let best = -1, bd = 0.9; tiles.forEach((t, i) => { const d = Math.hypot(t.m.position.x - p.x, t.m.position.z - p.z); if (d < bd) { bd = d; best = i; } }); if (best >= 0) tapTile(best); } });
    curM = new T.Group(); { const fm = new T.MeshBasicMaterial({ color: 0xffe14a }); for (const [w, d, x, z] of [[1.3, 0.1, 0, -0.62], [1.3, 0.1, 0, 0.62], [0.1, 1.3, -0.62, 0], [0.1, 1.3, 0.62, 0]]) { const b = new T.Mesh(new T.BoxGeometry(w, 0.08, d), fm); b.position.set(x, 0, z); curM.add(b); } const ar = new T.Mesh(new T.ConeGeometry(0.18, 0.4, 4), fm); ar.rotation.x = Math.PI; ar.position.y = 1.9; curM.add(ar); } G.scene.add(curM);
    const nextSeed = d => { for (let k = 1; k <= CROPS.length; k++) { const j = (S.sel + d * k + CROPS.length * 9) % CROPS.length; if (S.seeds[j]) { S.sel = j; save(); U.refresh(); U.toast('Planting ' + CROPS[j][0]); G.fx.sfx('tap'); return; } } };
    G.onPress(k => { const n = N(), c = cur % n, r = Math.floor(cur / n);
      if (k === 'left' && c > 0) cur--; else if (k === 'right' && c < n - 1) cur++; else if (k === 'up' && r > 0) cur -= n; else if (k === 'down' && r < n - 1) cur += n; else if (k === 'alt') nextSeed(-1); else if (k === 'use') nextSeed(1); });
    addEventListener('keydown', e => { if (G.state !== 'play' || e.repeat) return; const a = document.activeElement, inPanel = a && a.tagName === 'BUTTON' && U.root.contains(a);
      if ((e.code === 'Enter' || e.code === 'Space' || e.code === 'NumpadEnter') && inPanel) { a.click(); e.preventDefault(); e.stopImmediatePropagation(); return; }
      if (e.code === 'Enter' || e.code === 'NumpadEnter') { const n = N(); cur = Math.min(cur, n * n - 1); const r = tapTile(cur); if (!r) G.fx.sfx('hurt'); e.preventDefault(); e.stopImmediatePropagation(); return; }
      if (e.code === 'Space') { const d = doAll(); if (!d) U.toast('Nothing to do right now'); e.preventDefault(); e.stopImmediatePropagation(); return; }
      if (e.code === 'KeyX') { if (!sellAll()) U.toast('Nothing to sell yet'); U.refresh(); }
      const m = /^Digit([1-4])$/.exec(e.code); if (m) { U.show(['Seeds', 'Market', 'Farm', 'More'][+m[1] - 1]); G.fx.sfx('tap'); }
      if (e.code === 'Escape' && inPanel) a.blur(); }, true);
    addEventListener('pagehide', () => { save(); bumpBest(ID, S.total); });
    document.addEventListener('visibilitychange', () => { if (document.hidden) { save(); bumpBest(ID, S.total); } });
    setInterval(() => { if (G.state === 'play') U.refresh(); }, 300);
  },
  start(G) {
    S = Object.assign(fresh(), loadS(ID) || {});
    let away = Math.min((Date.now() - (S.t || Date.now())) / 1000, 2 * 3600);
    if (away > 30) { const days = Math.min(5, Math.floor((S.dayT + away) / DAY)); let rem = away; const before = Object.assign({}, S.inv);
      for (let d = 0; d < days; d++) { const step = DAY - S.dayT; grow(Math.min(step, rem)); rem -= step; newDay(true); } grow(Math.max(0, Math.min(rem, DAY))); S.dayT = (S.dayT + Math.max(0, rem)) % DAY;
      const ripe = S.plot.filter(p => p.c >= 0 && p.g >= 1).length, goods = Object.keys(S.inv).reduce((a, k) => a + Math.max(0, (S.inv[k] || 0) - (before[k] || 0)), 0);
      setTimeout(() => U.toast('Welcome back! ' + (days ? days + ' day' + (days > 1 ? 's' : '') + ' passed \u00b7 ' : '') + ripe + ' crops ripe' + (goods ? ' \u00b7 ' + goods + ' animal goods' : ''), 3800), 300); }
    syncTiles(); syncAnimals(); placeCam(); save(); U.show(U.tab || 'Seeds');
    window.__dbg = { get s() { return JSON.parse(JSON.stringify(S)); }, tapTile, doAll, sellAll, newDay, tick(sec) { for (let k = 0; k < sec * 10; k++) { grow(0.1); S.dayT += 0.1; if (S.dayT >= DAY) newDay(); } syncCrops(); }, tileScreen(i) { return scrXY(tiles[i].m.position); }, get cur() { return cur; }, get planted() { return S.plot.filter(p => p.c >= 0).length; } };
  },
  update(G, dt, t) {
    grow(dt); S.dayT += dt; if (S.dayT >= DAY) newDay();
    if (S.coins < 2 && !S.plot.some(p => p.c >= 0) && !Object.values(S.inv).some(v => v > 0)) { S.coins += 10; U.toast('A neighbour gifted you 10 coins for seeds!'); }
    if (Math.floor(t * 4) !== Math.floor((t - dt) * 4)) syncCrops();
    fx(dt, t); { const n = N(); cur = Math.min(cur, n * n - 1); const [cx, cz] = tileXZ(cur); curM.visible = true; curM.position.set(cx, 0.48 + Math.sin(t * 5) * 0.05, cz); curM.children[4].position.y = 1.9 + Math.sin(t * 5) * 0.15; curM.children[4].rotation.y = t * 2; } saveT += dt; if (saveT > 3) { saveT = 0; save(); }
    const hr = 6 + Math.floor(S.dayT / DAY * 14);
    U.chip('c', fmtN(S.coins) + ' coins'); U.chip('d', 'Day ' + S.day + ' \u00b7 ' + (hr > 12 ? hr - 12 + 'pm' : hr + (hr === 12 ? 'pm' : 'am'))); U.chip('s', 'Planting ' + CROPS[S.sel][0]);
    G.setScore(S.total, fmtN(S.coins));
    U.alert('Market', Object.values(S.inv).some(v => v > 0));
  },
  idle(G, dt, t) { fx(dt, t); if (curM) curM.visible = false; },
});
