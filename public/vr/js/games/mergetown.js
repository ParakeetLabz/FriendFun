// Merge Town — drag identical buildings together to merge them into bigger ones that earn more coins.
import { game2d, block, rr, text, shade, PAL, rand, randi, pick } from '../vr2d.js?v=1';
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
const ID = 'mergetown';
// name, wall, roof, kind, floors
const B = [
  ['Tent', '#ff7a7a', '#ffd23f', 'tent', 0], ['Hut', '#c99a62', '#e6c35c', 'hut', 1], ['Cabin', '#9a6a3f', '#6b3f22', 'tri', 1], ['Cottage', '#f3e2c0', '#e0533a', 'tri', 1],
  ['House', '#8fd3ff', '#3d5bd6', 'tri', 2], ['Villa', '#ffe9a8', '#ff8a3d', 'tri', 2], ['Shop', '#ffb3d1', '#ff4f9a', 'shop', 1], ['Bakery', '#ffd8a8', '#b0582a', 'shop', 2],
  ['Apartments', '#b7c4e8', '#5b6aa8', 'flat', 3], ['Hotel', '#ffcf6b', '#c4402e', 'flat', 4], ['Office', '#9fe6e0', '#21857c', 'flat', 5], ['Tower', '#c9b6ff', '#7a4dff', 'spire', 6],
  ['Skyscraper', '#a9d8ff', '#2f6fd1', 'spire', 8], ['Castle', '#d8d2c4', '#7a4dff', 'castle', 3], ['Sky Palace', '#fff3b0', '#ffb000', 'dome', 4], ['Star Citadel', '#ffe1ff', '#ff4fd8', 'dome', 6],
];
const inc = t => 0.8 * Math.pow(2.75, t); // coins per second for tier t (0-based)
const SIZES = [[3, 4], [4, 4], [4, 5], [5, 5], [5, 6], [6, 6]], EXP_COST = [0, 400, 6000, 9e4, 1.5e6, 3e7];
let cur = 0, held = -1, gold = -1, goldT = 0, curOn = false, S, U, G0, cells = [], drag = null, parts = [], saveT = 0, coinT = 0, crateT = 0, anim = {}, area = { x: 0, y: 0, w: 0, h: 0, cs: 0 };
const fresh = () => ({ coins: 25, total: 0, grid: Array(36).fill(-1), sz: 0, best: 0, bought: 0, incLv: 0, crateLv: 0, merges: 0, t: Date.now() });
const dims = () => SIZES[S.sz];
const nCells = () => dims()[0] * dims()[1];
const buyTier = () => Math.max(0, S.best - 4);
const buyCost = () => Math.ceil(6 * Math.pow(2.75, buyTier()) * Math.pow(1.075, S.bought));
const mult = () => Math.pow(1.5, S.incLv);
const rate = () => { let r = 0; for (let i = 0; i < nCells(); i++) if (S.grid[i] >= 0 && S.grid[i] < 100) r += inc(S.grid[i]); return r * mult(); };
const crateEvery = () => Math.max(8, 30 * Math.pow(0.85, S.crateLv));
const incCost = () => Math.ceil(150 * Math.pow(6, S.incLv));
const crateCost = () => Math.ceil(300 * Math.pow(5, S.crateLv));
const save = () => { S.t = Date.now(); saveS(ID, S); };
const earn = v => { S.coins += v; S.total += v; };
const empty = () => { const e = []; for (let i = 0; i < nCells(); i++) if (S.grid[i] < 0) e.push(i); return e; };
// grid stored as a 6-wide array regardless of size; map visible index → storage
const cw = () => dims()[0];
function layout(G) {
  const r = U ? U.dockRect() : { side: 0, bottom: 0 }; const [c, rw] = dims();
  const top = 108, bot = G.H - r.bottom - 14, w = G.W - r.side - 20, h = bot - top;
  const cs = Math.min(w / c, h / rw, 118); area = { cs, x: (G.W - r.side - cs * c) / 2, y: top + (h - cs * rw) / 2, w: cs * c, h: cs * rw };
}
const cellAt = (x, y) => { const [c, rw] = dims(); const i = Math.floor((x - area.x) / area.cs), j = Math.floor((y - area.y) / area.cs); return i >= 0 && j >= 0 && i < c && j < rw ? j * c + i : -1; };
const cellXY = k => [area.x + (k % cw()) * area.cs + area.cs / 2, area.y + Math.floor(k / cw()) * area.cs + area.cs / 2];
function resize(old) { // re-pack buildings when the grid grows
  const items = S.grid.slice(0, old).filter(v => v >= 0); S.grid = Array(36).fill(-1); items.forEach((v, i) => S.grid[i] = v);
}
function burst(x, y, c, n = 16) { for (let k = 0; k < n; k++) { const a = Math.random() * 6.28, v = 50 + Math.random() * 170; parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 80, life: 0.8, c, s: rand(4, 9) }); } }
function buy() {
  const c = buyCost(), e = empty(); if (!e.length) { U.toast('No room! Merge or expand.'); return; } if (S.coins < c) return;
  S.coins -= c; S.bought++; const k = e.includes(cur) && curOn ? cur : e[0]; if (G0 && G0.fx) G0.fx.sfx('coin'); S.grid[k] = buyTier(); anim[k] = 0; const [x, y] = cellXY(k); burst(x, y, '#ffffff', 8); save();
}
function merge(a, b) { // a dragged onto b
  const t = S.grid[a]; S.grid[a] = -1; S.grid[b] = t + 1; S.merges++; anim[b] = 0;
  const [x, y] = cellXY(b); burst(x, y, B[Math.min(t + 1, B.length - 1)][2], 26); if (G0 && G0.fx) { G0.fx.sfx('combo'); G0.fx.buzz(20); }
  if (b === gold) { const bonus = Math.max(20, rate() * 12); earn(bonus); U.pop(x, y - area.cs * 0.7, '+' + fmtN(bonus) + ' golden lot!', '#ffd23f', 16); burst(x, y, '#ffd23f', 30); if (G0 && G0.fx) { G0.fx.sfx('power'); G0.fx.flash('#ffd23f', 0.25); } moveGold(); }
  if (t + 1 > S.best) { S.best = t + 1; U.toast('New building: ' + B[t + 1][0] + '!'); if (G0 && G0.fx) G0.fx.sfx('win'); }
  U.pop(x, y - area.cs * 0.4, B[t + 1][0], '#ffffff', 15); save();
}
function autoMerge() {
  const n = nCells(); for (let t = 0; t < B.length - 1; t++) { const idx = []; for (let i = 0; i < n; i++) if (S.grid[i] === t) idx.push(i); if (idx.length >= 2) { merge(idx[1], idx[0]); return true; } } return false;
}
function moveGold() { const n = nCells(); let k = Math.floor(Math.random() * n); if (k === gold) k = (k + 1) % n; gold = k; goldT = 0; }
function kbAct() {
  const n = nCells(); if (cur >= n) cur = 0; const v = S.grid[cur];
  if (held >= 0) { const a = held; held = -1; if (a === cur) return; const va = S.grid[a], vb = S.grid[cur]; if (va < 0 || va >= 100) return;
    if (vb === va && va < B.length - 1) merge(a, cur); else if (vb >= 100) { G0.fx.sfx('hurt'); return; } else { S.grid[cur] = va; S.grid[a] = vb; anim[cur] = 0.5; G0.fx.sfx('tap'); save(); } return; }
  if (v >= 100) { openCrate(cur); return; } if (v >= 0) { held = cur; G0.fx.sfx('select'); return; } buy();
}
function openCrate(k) { if (G0 && G0.fx) G0.fx.sfx('coin'); const t = S.grid[k] - 100; S.grid[k] = t; anim[k] = 0; const [x, y] = cellXY(k); burst(x, y, '#c58a4a', 18); save(); }
function tabs() {
  U.tabFns.Build = () => {
    const t = buyTier(), c = buyCost();
    return [
      { k: 'buy', ic: { img: bIcon(t) }, n: 'Buy ' + B[t][0], d: fmtN(inc(t) * mult()) + ' coins/s \u00b7 ' + empty().length + ' free lots', b: { t: fmtN(c), s: 'B', dis: S.coins < c || !empty().length, fn: buy } },
      { k: 'am', ic: { c: '#21d4c4', t: '\u21c4' }, n: 'Merge a pair', d: 'Merges the lowest matching pair (E key)', b: { t: 'Merge', cls: 'b', fn: () => { if (!autoMerge()) U.toast('No matching pair yet'); } } },
      { k: 'tip', html: 'Drag a building onto an <b>identical</b> one to merge it into the next tier. Bigger buildings earn far more. Crates drop in for free \u2014 tap to open.' },
    ];
  };
  U.tabFns.Upgrades = () => {
    const out = [
      { k: 'inc', ic: { c: '#ffd23f', t: '$' }, n: 'Town Pride', lv: 'Lv ' + S.incLv, d: 'All income +50% (now x' + mult().toFixed(2) + ')', b: { t: fmtN(incCost()), dis: S.coins < incCost(), fn: () => { if (S.coins < incCost()) return; S.coins -= incCost(); S.incLv++; save(); } } },
      { k: 'cr', ic: { c: '#c58a4a', t: '\u25a3' }, n: 'Delivery Drones', lv: 'Lv ' + S.crateLv, d: 'Free crate every ' + Math.round(crateEvery()) + 's', b: { t: fmtN(crateCost()), dis: S.coins < crateCost() || crateEvery() <= 8, fn: () => { if (S.coins < crateCost()) return; S.coins -= crateCost(); S.crateLv++; save(); } } },
    ];
    if (S.sz < SIZES.length - 1) { const c = EXP_COST[S.sz + 1], d = SIZES[S.sz + 1]; out.push({ k: 'exp', ic: { c: '#3fd65a', t: '+' }, n: 'Expand town', d: 'Grow to ' + d[0] + '\u00d7' + d[1] + ' lots', b: { t: fmtN(c), cls: 'g', dis: S.coins < c, fn: () => { if (S.coins < c) return; S.coins -= c; const old = nCells(); S.sz++; resize(old); layout(G0); save(); U.toast('Town expanded!'); } } }); }
    return out;
  };
  U.tabFns.Town = () => B.map((b, t) => t <= S.best ? { k: 't' + t, ic: { img: bIcon(t) }, n: b[0], lv: 'T' + (t + 1), d: fmtN(inc(t) * mult()) + ' coins/s' } : { k: 't' + t, ic: { c: '#2a3566', t: '?' }, n: '???', d: 'Merge two ' + B[t - 1][0] + (t <= S.best + 1 ? 's' : '') + ' to discover', lock: true }).slice(0, S.best + 2);
  U.tabFns.More = () => moreItems(U, { scoreName: 'total coins earned', score: S.total, extra: `Merges: <b>${S.merges}</b> \u00b7 Best building: <b>${B[S.best][0]}</b><br>`, end: () => { save(); G0.over(Math.floor(S.total), 'Town saved'); }, reset: () => { S = fresh(); starter(); save(); layout(G0); U.toast('New town!'); U.show('Build'); } });
  U.tabs(['Build', 'Upgrades', 'Town', 'More']);
}
function starter() { S.grid[0] = 0; S.grid[1] = 0; S.grid[2] = 0; }

// ---------- drawing ----------
function drawBuilding(ctx, t, x, y, s, t0) { // x,y = bottom centre, s = cell size
  const b = B[t], [nm, wall, roof, kind, fl] = b, w = s * (0.56 + Math.min(t, 8) * 0.025), unit = Math.min(s * 0.11, s * 0.5 / Math.max(fl, 1));
  const h = kind === 'tent' ? 0 : s * 0.2 + fl * unit * (kind === 'spire' ? 0.72 : 1);
  ctx.save(); ctx.translate(x, y);
  ctx.fillStyle = 'rgba(0,0,0,.25)'; ctx.beginPath(); ctx.ellipse(0, -s * 0.02, w * 0.62, s * 0.07, 0, 0, 7); ctx.fill();
  if (kind === 'tent') {
    const g = ctx.createLinearGradient(-w / 2, 0, w / 2, 0); g.addColorStop(0, wall); g.addColorStop(1, shade(wall, 0.7)); ctx.fillStyle = g;
    ctx.beginPath(); ctx.moveTo(-w * 0.55, 0); ctx.lineTo(0, -s * 0.5); ctx.lineTo(w * 0.55, 0); ctx.closePath(); ctx.fill();
    ctx.fillStyle = roof; ctx.beginPath(); ctx.moveTo(-w * 0.15, 0); ctx.lineTo(0, -s * 0.28); ctx.lineTo(w * 0.15, 0); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#7a4b2a'; ctx.fillRect(-1.5, -s * 0.58, 3, s * 0.1); ctx.fillStyle = roof; ctx.fillRect(1.5, -s * 0.58, s * 0.1, s * 0.05);
    ctx.restore(); return;
  }
  // walls
  block(ctx, -w / 2, -h, w, h, wall, s * 0.04);
  ctx.fillStyle = 'rgba(0,0,0,.12)'; ctx.fillRect(w * 0.2, -h, w * 0.3, h * 0.88);
  // windows
  const wn = Math.max(1, Math.round(w / (s * 0.14))), gap = w / wn;
  for (let f = 0; f < fl; f++) for (let i = 0; i < wn; i++) {
    const wx = -w / 2 + gap * i + gap * 0.25, wy = -h + s * 0.06 + f * unit * (kind === 'spire' ? 0.72 : 1);
    if (f === fl - 1 && kind !== 'flat' && kind !== 'spire' && Math.abs(i - (wn - 1) / 2) < 0.6) continue;
    const lit = ((i * 7 + f * 3 + t) % 5 === 0) && Math.sin(t0 * 0.7 + i + f) > 0;
    ctx.fillStyle = lit ? '#fff3a0' : '#2c3f7a'; rr(ctx, wx, wy, gap * 0.5, unit * 0.55 * (kind === 'spire' ? 0.72 : 1), 2); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,.35)'; ctx.fillRect(wx + 1, wy + 1, gap * 0.15, unit * 0.18);
  }
  // door
  if (kind !== 'spire') { ctx.fillStyle = shade(roof, 0.75); rr(ctx, -s * 0.06, -s * 0.15, s * 0.12, s * 0.15, 3); ctx.fill(); ctx.fillStyle = '#ffd23f'; ctx.fillRect(s * 0.025, -s * 0.08, 2, 2); }
  // roof
  ctx.fillStyle = roof;
  if (kind === 'tri' || kind === 'hut') {
    const rh = s * (kind === 'hut' ? 0.2 : 0.24); ctx.beginPath(); ctx.moveTo(-w * 0.62, -h + 2); ctx.lineTo(0, -h - rh); ctx.lineTo(w * 0.62, -h + 2); ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,.22)'; ctx.beginPath(); ctx.moveTo(-w * 0.62, -h + 2); ctx.lineTo(0, -h - rh); ctx.lineTo(0, -h - rh + 5); ctx.lineTo(-w * 0.5, -h + 2); ctx.closePath(); ctx.fill();
    if (kind === 'tri' && t >= 3) { ctx.fillStyle = '#8a5a4a'; ctx.fillRect(w * 0.22, -h - rh * 0.8, s * 0.06, rh * 0.5); smoke(ctx, w * 0.25, -h - rh * 0.85, t0); }
  } else if (kind === 'shop') {
    for (let i = 0; i < 5; i++) { ctx.fillStyle = i % 2 ? '#ffffff' : roof; ctx.beginPath(); const x0 = -w * 0.58 + i * w * 1.16 / 5; ctx.moveTo(x0, -h + s * 0.02); ctx.lineTo(x0 + w * 1.16 / 5, -h + s * 0.02); ctx.lineTo(x0 + w * 1.16 / 5, -h + s * 0.1); ctx.arc(x0 + w * 1.16 / 10, -h + s * 0.1, w * 0.58 / 5, 0, Math.PI); ctx.fill(); }
    block(ctx, -w * 0.4, -h - s * 0.12, w * 0.8, s * 0.12, shade(wall, 1.1), 4); text(ctx, nm.toUpperCase(), 0, -h - s * 0.062, Math.max(7, s * 0.07), shade(roof, 0.6));
  } else if (kind === 'flat' || kind === 'spire') {
    block(ctx, -w * 0.56, -h - s * 0.05, w * 1.12, s * 0.06, roof, 3);
    if (kind === 'spire') { ctx.fillStyle = roof; ctx.beginPath(); ctx.moveTo(-w * 0.25, -h - s * 0.04); ctx.lineTo(0, -h - s * 0.26); ctx.lineTo(w * 0.25, -h - s * 0.04); ctx.fill(); ctx.fillStyle = Math.sin(t0 * 4) > 0 ? '#ff4f4f' : '#7a1f1f'; ctx.beginPath(); ctx.arc(0, -h - s * 0.27, 3, 0, 7); ctx.fill(); }
    else { ctx.fillStyle = '#8a93b8'; ctx.fillRect(w * 0.18, -h - s * 0.12, s * 0.09, s * 0.07); }
  } else if (kind === 'castle' || kind === 'dome') {
    for (const sx of [-1, 1]) { block(ctx, sx * w * 0.5 - w * 0.13, -h - s * 0.1, w * 0.26, h + s * 0.1, shade(wall, 0.92), 3); ctx.fillStyle = roof; ctx.beginPath(); ctx.moveTo(sx * w * 0.5 - w * 0.16, -h - s * 0.09); ctx.lineTo(sx * w * 0.5, -h - s * 0.27); ctx.lineTo(sx * w * 0.5 + w * 0.16, -h - s * 0.09); ctx.fill(); }
    if (kind === 'dome') { const g = ctx.createRadialGradient(-w * 0.1, -h - s * 0.12, 2, 0, -h, w * 0.4); g.addColorStop(0, '#ffffff'); g.addColorStop(1, roof); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, -h, w * 0.32, Math.PI, 0); ctx.fill(); }
    ctx.fillStyle = '#7a4b2a'; ctx.fillRect(-1, -h - s * (kind === 'dome' ? 0.5 : 0.34), 2, s * 0.17); ctx.fillStyle = roof; const fx = Math.sin(t0 * 5) * 2; ctx.beginPath(); ctx.moveTo(1, -h - s * (kind === 'dome' ? 0.5 : 0.34)); ctx.lineTo(s * 0.12 + fx, -h - s * (kind === 'dome' ? 0.46 : 0.3)); ctx.lineTo(1, -h - s * (kind === 'dome' ? 0.42 : 0.26)); ctx.fill();
    if (kind === 'dome') for (let i = 0; i < 3; i++) { const a = t0 * 2 + i * 2.1; ctx.fillStyle = '#fff7c0'; ctx.globalAlpha = 0.6 + Math.sin(a * 2) * 0.3; ctx.beginPath(); ctx.arc(Math.cos(a) * w * 0.7, -h * 0.6 + Math.sin(a) * s * 0.1, 2, 0, 7); ctx.fill(); ctx.globalAlpha = 1; }
  }
  ctx.restore();
}
function smoke(ctx, x, y, t) { for (let i = 0; i < 3; i++) { const p = (t * 0.6 + i / 3) % 1; ctx.fillStyle = `rgba(230,235,255,${0.5 * (1 - p)})`; ctx.beginPath(); ctx.arc(x + Math.sin(p * 5 + i) * 4, y - p * 26, 3 + p * 5, 0, 7); ctx.fill(); } }
function bIcon(t) { return icon('b' + t, g => drawBuilding(g, t, 40, 72, 84, 0), '#4a7a5a'); }
function drawCrate(ctx, x, y, s, t) { const w = s * 0.5, b = Math.abs(Math.sin(t * 4)) * s * 0.05; block(ctx, x - w / 2, y - w - b, w, w, '#c58a4a', 5); ctx.strokeStyle = '#8a5a2b'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(x - w / 2 + 4, y - w - b + 4); ctx.lineTo(x + w / 2 - 4, y - b - 6); ctx.moveTo(x + w / 2 - 4, y - w - b + 4); ctx.lineTo(x - w / 2 + 4, y - b - 6); ctx.stroke(); text(ctx, '?', x, y - w / 2 - b, s * 0.2, '#fff3d0'); }

game2d({
  id: ID, title: 'Merge Town', bg: '#163a2a',
  howto: 'Drag two identical buildings together to merge them into a bigger one. Bigger buildings earn more coins every second. Merge onto the sparkling <b>golden lot</b> for a coin bonus. Your town keeps earning while you\u2019re away.<br>Keys: arrows move, <b>Space</b> picks up / drops / opens / buys, <b>B</b> buys, <b>E</b> merges a pair.',
  keys: '[Arrows] move · [Space] pick up / drop / open / buy · [B] buy · [E] or [Q] merge a pair',
  onKey(G, e) { if (e.repeat) return; if (e.code === 'KeyB') buy(); },
  init(G) {
    G0 = G; S = Object.assign(fresh(), loadS(ID) || {}); if (!loadS(ID)) starter();
    U = mkUI(); U.chips([['c', '#ffd23f'], ['r', '#3fd65a'], ['l', '#8fd3ff']]); tabs(); U.show('Build');
    G.onResize = g => layout(g); setTimeout(() => layout(G), 0); layout(G);
    G.onDown((x, y) => { curOn = false; held = -1; const k = cellAt(x, y); if (k < 0) return; const v = S.grid[k]; if (v >= 100) { openCrate(k); return; } if (v >= 0) drag = { k, x, y, sx: x, sy: y }; });
    G.onMove((x, y) => { if (drag) { drag.x = x; drag.y = y; } });
    G.onUp((x, y) => {
      if (!drag) return; const a = drag.k, b = cellAt(x, y); const moved = Math.hypot(x - drag.sx, y - drag.sy) > 12; drag = null;
      if (!moved || b < 0 || b === a) { if (!moved) { const [cx, cy] = cellXY(a); U.pop(cx, cy - area.cs * 0.4, B[S.grid[a]][0] + ' \u00b7 ' + fmtN(inc(S.grid[a]) * mult()) + '/s', '#ffffff', 13); } return; }
      const va = S.grid[a], vb = S.grid[b];
      if (vb === va && va < B.length - 1) merge(a, b); else if (vb >= 100) return; else { S.grid[b] = va; S.grid[a] = vb; anim[b] = 0.5; save(); }
    });
    G.onPress(k => { const [c, rw] = dims(), n = nCells(); if (cur >= n) cur = 0; let i = cur % c, j = Math.floor(cur / c);
      if (k === 'left' || k === 'right' || k === 'up' || k === 'down') { if (curOn) { if (k === 'left') i = (i + c - 1) % c; if (k === 'right') i = (i + 1) % c; if (k === 'up') j = (j + rw - 1) % rw; if (k === 'down') j = (j + 1) % rw; cur = j * c + i; } curOn = true; G.fx.sfx('step'); return; }
      if (k === 'act') { curOn = true; kbAct(); } if (k === 'use' || k === 'alt') { if (!autoMerge()) U.toast('No matching pair yet'); } });
    addEventListener('pagehide', () => { save(); bumpBest(ID, S.total); });
    document.addEventListener('visibilitychange', () => { if (document.hidden) { save(); bumpBest(ID, S.total); } });
    setInterval(() => { if (G.state === 'play') U.refresh(); }, 250);
  },
  start(G) {
    S = Object.assign(fresh(), loadS(ID) || {}); if (S.grid.every(v => v < 0) && !S.total) starter(); layout(G); drag = null;
    const away = Math.min((Date.now() - (S.t || Date.now())) / 1000, 2 * 3600);
    if (away > 30 && rate() > 0) { const v = rate() * away * 0.5; earn(v); setTimeout(() => U.toast('Welcome back! Your town earned ' + fmtN(v) + ' coins (' + fmtT(away) + ')', 3500), 300); }
    save(); U.show(U.tab || 'Build');
    window.__dbg = { get grid() { return S.grid.slice(0, nCells()); }, get coins() { return S.coins; }, get best() { return S.best; }, cellXY, get total() { return S.total; } };
  },
  update(G, dt, t) {
    earn(rate() * dt);
    coinT += dt; if (coinT > 2.5) { coinT = 0; for (let i = 0; i < nCells(); i++) if (S.grid[i] >= 0 && S.grid[i] < 100 && Math.random() < 0.35) { const [x, y] = cellXY(i); U.pop(x, y - area.cs * 0.45, '+' + fmtN(inc(S.grid[i]) * mult() * 2.5), '#ffd23f', 13); } }
    crateT += dt; if (crateT > crateEvery()) { crateT = 0; const e = empty(); if (e.length) { const k = pick(e); S.grid[k] = 100 + buyTier(); anim[k] = 0; } }
    for (const k in anim) anim[k] = Math.min(1, anim[k] + dt * 3);
    goldT += dt; if (gold < 0 || gold >= nCells() || goldT > 30) moveGold();
    for (const p of parts) { p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 400 * dt; p.life -= dt; } parts = parts.filter(p => p.life > 0);
    saveT += dt; if (saveT > 3) { saveT = 0; save(); }
    U.chip('c', fmtN(S.coins) + ' coins'); U.chip('r', fmtN(rate()) + '/s'); U.chip('l', (nCells() - empty().length) + '/' + nCells() + ' lots');
    G.setScore(S.total, fmtN(S.coins));
    U.alert('Upgrades', S.sz < SIZES.length - 1 && S.coins >= EXP_COST[S.sz + 1]);
  },
  draw(G, ctx, t) {
    const g = ctx.createLinearGradient(0, 0, 0, G.H); g.addColorStop(0, '#7fd3ff'); g.addColorStop(0.32, '#bfeaff'); g.addColorStop(0.33, '#4fae5c'); g.addColorStop(1, '#2d6e3a'); ctx.fillStyle = g; ctx.fillRect(0, 0, G.W, G.H);
    for (let i = 0; i < 5; i++) { const cx = ((i * 233 + t * 9) % (G.W + 200)) - 100, cy = 70 + (i % 3) * 22; ctx.fillStyle = 'rgba(255,255,255,.8)'; ctx.beginPath(); ctx.arc(cx, cy, 16, 0, 7); ctx.arc(cx + 18, cy - 6, 20, 0, 7); ctx.arc(cx + 38, cy, 15, 0, 7); ctx.fill(); }
    if (!S || !area.cs) return;
    const [c, rw] = dims(), cs = area.cs;
    ctx.save(); ctx.shadowColor = 'rgba(0,0,0,.35)'; ctx.shadowBlur = 18; ctx.shadowOffsetY = 8; ctx.fillStyle = '#6a4a2e'; rr(ctx, area.x - 10, area.y - 10, area.w + 20, area.h + 26, 18); ctx.fill(); ctx.restore();
    ctx.fillStyle = '#8a6440'; rr(ctx, area.x - 10, area.y - 10, area.w + 20, area.h + 18, 18); ctx.fill();
    ctx.fillStyle = '#4ea64e'; rr(ctx, area.x - 4, area.y - 4, area.w + 8, area.h + 8, 14); ctx.fill();
    for (let j = 0; j < rw; j++) for (let i = 0; i < c; i++) { const x = area.x + i * cs, y = area.y + j * cs; ctx.fillStyle = (i + j) % 2 ? '#63c463' : '#58b858'; rr(ctx, x + 3, y + 3, cs - 6, cs - 6, cs * 0.14); ctx.fill(); ctx.fillStyle = 'rgba(255,255,255,.08)'; rr(ctx, x + 6, y + 6, cs - 12, cs * 0.18, 5); ctx.fill(); }
    if (gold >= 0 && gold < nCells()) { const [gx, gy] = cellXY(gold); const gg = ctx.createRadialGradient(gx, gy, 4, gx, gy, cs * 0.55); gg.addColorStop(0, `rgba(255,214,80,${0.55 + 0.2 * Math.sin(t * 4)})`); gg.addColorStop(1, 'rgba(255,214,80,0)'); ctx.fillStyle = gg; ctx.fillRect(gx - cs / 2, gy - cs / 2, cs, cs);
      for (let i = 0; i < 4; i++) { const a = t * 1.6 + i * 1.57, sx = gx + Math.cos(a) * cs * 0.36, sy = gy + Math.sin(a) * cs * 0.36; ctx.fillStyle = '#fff6b0'; ctx.fillRect(sx - 2, sy - 2, 4, 4); } }
    const dt0 = drag ? S.grid[drag.k] : null, target = drag ? cellAt(drag.x, drag.y) : -1;
    for (let k = 0; k < nCells(); k++) {
      const v = S.grid[k]; if (v < 0) continue; const [x, y] = cellXY(k);
      if (drag && drag.k === k) { ctx.globalAlpha = 0.3; }
      if (drag && v === dt0 && k !== drag.k) { ctx.strokeStyle = `rgba(255,240,120,${0.6 + Math.sin(t * 8) * 0.3})`; ctx.lineWidth = 3; rr(ctx, x - cs / 2 + 5, y - cs / 2 + 5, cs - 10, cs - 10, cs * 0.14); ctx.stroke(); }
      const a = anim[k] ?? 1, sq = a < 1 ? 1 + Math.sin(a * Math.PI) * 0.25 : 1 + Math.sin(t * 2 + k) * 0.015;
      ctx.save(); ctx.translate(x, y + cs * 0.36); ctx.scale(sq, 2 - sq); if (v >= 100) drawCrate(ctx, 0, 0, cs, t); else drawBuilding(ctx, v, 0, 0, cs, t); ctx.restore();
      if (v < 100) { ctx.fillStyle = 'rgba(10,16,40,.7)'; rr(ctx, x - cs / 2 + 6, y - cs / 2 + 6, 22, 16, 5); ctx.fill(); text(ctx, '' + (v + 1), x - cs / 2 + 17, y - cs / 2 + 14.5, 11, '#ffd23f'); }
      ctx.globalAlpha = 1;
    }
    if (drag) { const v = S.grid[drag.k]; if (target >= 0 && target !== drag.k) { const [tx, ty] = cellXY(target); ctx.fillStyle = S.grid[target] === v ? 'rgba(255,240,120,.35)' : 'rgba(255,255,255,.18)'; rr(ctx, tx - cs / 2 + 3, ty - cs / 2 + 3, cs - 6, cs - 6, cs * 0.14); ctx.fill(); }
      ctx.save(); ctx.translate(drag.x, drag.y + cs * 0.3); ctx.scale(1.12, 1.12); drawBuilding(ctx, v, 0, 0, cs, t); ctx.restore(); }
    for (const p of parts) { ctx.globalAlpha = Math.min(1, p.life * 2); block(ctx, p.x - p.s / 2, p.y - p.s / 2, p.s, p.s, p.c, 2); } ctx.globalAlpha = 1;
    if (curOn && cur < nCells()) { const [x, y] = cellXY(cur), pul = 0.5 + 0.5 * Math.sin(t * 6); ctx.save(); ctx.shadowColor = '#ffffff'; ctx.shadowBlur = 12 * pul; ctx.strokeStyle = held >= 0 ? '#21d4c4' : '#ffffff'; ctx.lineWidth = 3.5; rr(ctx, x - cs / 2 + 2, y - cs / 2 + 2, cs - 4, cs - 4, cs * 0.16); ctx.stroke(); ctx.restore();
      ctx.fillStyle = held >= 0 ? '#21d4c4' : '#ffffff'; ctx.beginPath(); const ay = y - cs / 2 - 6 + Math.sin(t * 5) * 3; ctx.moveTo(x - 7, ay - 8); ctx.lineTo(x + 7, ay - 8); ctx.lineTo(x, ay); ctx.closePath(); ctx.fill();
      if (held >= 0 && S.grid[held] >= 0 && S.grid[held] < 100) { ctx.save(); ctx.globalAlpha = 0.85; ctx.translate(x, y + cs * 0.1); ctx.scale(0.8, 0.8); drawBuilding(ctx, S.grid[held], 0, 0, cs, t); ctx.restore(); } }
  },
});
