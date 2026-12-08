// Block City — zone homes, shops and factories, lay roads and power, and grow your population.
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
const mat = M.mat;
const ID = 'blockcity', N = 12;
// key, name, cost, colour
const TOOLS = [['road', 'Road', 10, '#5a6070'], ['home', 'Homes zone', 30, '#3fd65a'], ['shop', 'Shops zone', 45, '#3d7bff'], ['fact', 'Factory zone', 60, '#ffb000'], ['power', 'Power plant', 450, '#ff4f6a'], ['park', 'Park', 90, '#2fae5a'], ['doze', 'Bulldoze', 0, '#8a93a8']];
const DESC = { road: 'Zones must touch a road to grow', home: 'People live here \u2014 needs jobs nearby', shop: 'Jobs + tax \u2014 needs shoppers', fact: 'Lots of jobs, but pollutes nearby homes', power: 'Powers everything within 5 tiles', park: 'Makes homes within 3 tiles happier', doze: 'Clear a tile (25% refund)' };
const MILES = [[50, 'Hamlet'], [200, 'Village'], [600, 'Town'], [1200, 'City'], [2200, 'Big City'], [3500, 'Metropolis']];
const TAX = [['Low', 0.7, 8], ['Normal', 1, 0], ['High', 1.4, -12]];
let kbMoves = 0, S, U, G0, saveT = 0, tickT = 0, ray = new T.Raycaster(), cityG, tileG = [], cursor, cur = [5, 5], parts = [], partsM, cars = [], carG, stats = { pop: 0, jobs: 0, work: 0, happy: 60, income: 0, demand: { home: 1, shop: 0, fact: 0 } }, painted = false, warnG = [];
const fresh = () => ({ money: 1200, total: 0, best: 0, tool: 0, tax: 1, g: Array(N * N).fill(null).map(() => ({ t: '', l: 0 })), mile: 0, day: 0, t: Date.now() });
const save = () => { S.t = Date.now(); saveS(ID, S); };
const idx = (x, z) => z * N + x, inB = (x, z) => x >= 0 && z >= 0 && x < N && z < N;
const T_ = (x, z) => inB(x, z) ? S.g[idx(x, z)] : null;
const wpos = (x, z) => [(x - (N - 1) / 2) * 1.6, (z - (N - 1) / 2) * 1.6];
const isZone = t => t === 'home' || t === 'shop' || t === 'fact';
function nearRoad(x, z) { return [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => { const c = T_(x + a, z + b); return c && c.t === 'road'; }); }
function powered(x, z) { for (let i = 0; i < N * N; i++) { const c = S.g[i]; if (c.t === 'power' && Math.max(Math.abs(i % N - x), Math.abs(Math.floor(i / N) - z)) <= 5) return true; } return false; }
function within(x, z, t, r) { let n = 0; for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) { const c = T_(x + dx, z + dz); if (c && c.t === t) n += c.t === 'fact' ? Math.max(1, c.l) : 1; } return n; }
const POP = [0, 10, 30, 70], SHOPJ = [0, 6, 16, 34], FACTJ = [0, 14, 32, 65], JR = 0.4;
function compute() {
  let pop = 0, sj = 0, fj = 0, hap = 0, hn = 0, unpowered = 0;
  S.g.forEach((c, i) => { if (c.t === 'home') { pop += POP[c.l]; } if (c.t === 'shop') sj += SHOPJ[c.l]; if (c.t === 'fact') fj += FACTJ[c.l]; });
  const jobs = sj + fj, work = Math.min(pop * JR, jobs), unemp = pop > 0 ? Math.max(0, 1 - jobs / (pop * JR)) : 0;
  S.g.forEach((c, i) => { if (c.t !== 'home' || !c.l) return; const x = i % N, z = Math.floor(i / N); hap += localHappy(x, z); hn++; });
  const happy = hn ? hap / hn : 60 + TAX[S.tax][2];
  const shopFill = sj ? Math.min(1, pop / (sj * 2.2)) : 0;
  const income = 0.45 * (pop * 0.045 + sj * 0.07 * shopFill + fj * 0.05 * Math.min(1, work / Math.max(1, jobs))) * TAX[S.tax][1] * (0.6 + happy / 250);
  const demand = { home: Math.max(0, Math.min(1, (jobs - pop * JR) / 40 + 0.35)), shop: Math.max(0, Math.min(1, (pop * 0.12 - sj) / 25)), fact: Math.max(0, Math.min(1, (pop * 0.3 - fj) / 30 + (pop < 20 ? 0.2 : 0))) };
  stats = { pop, jobs, work, happy, income, demand, unemp, sj, fj };
}
function localHappy(x, z) { return Math.max(0, Math.min(100, 62 + TAX[S.tax][2] + within(x, z, 'park', 3) * 9 - within(x, z, 'fact', 2) * 7 - (stats.unemp || 0) * 30 + (within(x, z, 'shop', 3) ? 6 : 0))); }
function growTick() {
  compute(); let changed = false;
  S.g.forEach((c, i) => { if (!isZone(c.t)) return; const x = i % N, z = Math.floor(i / N); const ok = nearRoad(x, z) && powered(x, z); c.np = ok ? 0 : (!nearRoad(x, z) ? 1 : 2);
    if (!ok) { if (c.l > 0 && Math.random() < 0.04) { c.l--; changed = true; } return; }
    const d = stats.demand[c.t], cap = c.t === 'home' ? (localHappy(x, z) > 70 ? 3 : localHappy(x, z) > 45 ? 2 : 1) : 3;
    if (c.l < cap && Math.random() < 0.08 + d * 0.3) { c.l++; changed = true; burst(x, z, TOOLS.find(t => t[0] === c.t)[3]); dropCoin(i, c.l); }
    else if (c.l > cap && Math.random() < 0.05) { c.l--; changed = true; } });
  if (changed) { compute(); syncAll(); }
  const v = stats.income; S.money += v; S.total += v; S.day++;
  if (stats.pop > S.best) S.best = stats.pop;
  const m = MILES.filter(m => stats.pop >= m[0]).length; if (m > S.mile) { S.mile = m; G0.fx.sfx('win'); G0.fx.flash('#ffd23f', 0.25); G0.fx.shake(0.4); const bonus = m * 150; S.money += bonus; U.toast('Your town is now a ' + MILES[m - 1][1] + '! +$' + bonus + ' grant', 3500); for (let k = 0; k < 6; k++) burst(rand(0, N - 1) | 0, rand(0, N - 1) | 0, '#ffd23f'); }
}
// ---------- models ----------
const G_ = (w, h, d, r = 0.06) => M.rbox(w, h, d, r);
function window_(par, x, y, z, w = 0.16, h = 0.16, ry = 0) { const m = at(new T.Mesh(new T.PlaneGeometry(w, h), mat(0xbfe8ff, { e: 0x8fd3ff, ei: 0.25 })), x, y, z, par); m.rotation.y = ry; return m; }
function roofPyr(par, w, d, h, y, c) { const r = at(new T.Mesh(new T.ConeGeometry(Math.hypot(w, d) / 2, h, 4), mat(c, { flat: true })), 0, y + h / 2, 0, par); r.rotation.y = Math.PI / 4; r.scale.set(w / Math.hypot(w, d) * 1.414, 1, d / Math.hypot(w, d) * 1.414); return r; }
const HCOL = [0xfff0d8, 0xffd8c0, 0xd8ecff, 0xe8ffd8, 0xffe8f4];
function building(c, x, z) {
  const g = new T.Group(), v = (x * 7 + z * 13) % 5;
  if (c.t === 'road') { at(new T.Mesh(new T.BoxGeometry(1.6, 0.06, 1.6), mat(0x4a5060, { r: 0.9 })), 0, 0.03, 0, g); const h = [[1, 0], [-1, 0]].some(([a, b]) => (T_(x + a, z + b) || {}).t === 'road'), vv = [[0, 1], [0, -1]].some(([a, b]) => (T_(x + a, z + b) || {}).t === 'road');
    const dm = mat(0xffe680); if (h || !vv) for (const o of [-0.45, 0.45]) at(new T.Mesh(new T.BoxGeometry(0.3, 0.01, 0.06), dm), o, 0.065, 0, g); if (vv) for (const o of [-0.45, 0.45]) at(new T.Mesh(new T.BoxGeometry(0.06, 0.01, 0.3), dm), 0, 0.065, o, g);
    for (const [a, b] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) at(new T.Mesh(new T.BoxGeometry(0.2, 0.08, 0.2), mat(0xb8c0cc)), a * 0.7, 0.04, b * 0.7, g); return g; }
  if (c.t === 'power') { at(new T.Mesh(G_(1.5, 0.2, 1.5), mat(0x8a93a8)), 0, 0.1, 0, g); const tw = at(new T.Mesh(new T.CylinderGeometry(0.42, 0.6, 1.6, 16), mat(0xd8dde8)), -0.25, 1.0, -0.2, g); at(new T.Mesh(new T.TorusGeometry(0.43, 0.04, 6, 16), mat(0xff4f6a)), -0.25, 1.5, -0.2, g).rotation.x = Math.PI / 2;
    at(new T.Mesh(G_(0.6, 0.6, 0.7), mat(0x5a6aa8)), 0.4, 0.5, 0.35, g); at(new T.Mesh(new T.CylinderGeometry(0.06, 0.06, 1.2, 8), mat(0x3a3a4a)), 0.55, 1.1, 0.2, g); const bolt = at(new T.Mesh(new T.OctahedronGeometry(0.16), mat(0xffd23f, { e: 0xffd23f, ei: 0.8 })), 0.4, 0.95, 0.72, g); bolt.scale.set(0.6, 1.2, 0.3); g.userData.smoke = [-0.25, 1.9, -0.2]; return g; }
  if (c.t === 'park') { at(new T.Mesh(G_(1.5, 0.1, 1.5), mat(0x7ad86a)), 0, 0.05, 0, g); const pond = at(new T.Mesh(new T.CircleGeometry(0.32, 16), mat(0x4fb8ff, { r: 0.1 })), 0.3, 0.11, 0.3, g); pond.rotation.x = -Math.PI / 2;
    for (const [a, b, s] of [[-0.4, -0.4, 0.5], [0.45, -0.35, 0.4], [-0.45, 0.35, 0.42]]) { const t = M.tree(); t.scale.setScalar(s); t.position.set(a, 0.1, b); g.add(t); } at(new T.Mesh(G_(0.4, 0.08, 0.14, 0.03), mat(0x8a5a2b)), -0.05, 0.25, 0.05, g); for (const f of [[0.0, 0.5], [0.6, -0.1]]) { const fl = M.flower({ color: pick([0xff6fae, 0xffd23f, 0xff7a1a]) }); fl.scale.setScalar(0.5); fl.position.set(f[0], 0.1, f[1]); g.add(fl); } return g; }
  // zones
  const zc = { home: 0x8fe08a, shop: 0x8fc0ff, fact: 0xffd27a }[c.t]; const pad = at(new T.Mesh(G_(1.5, 0.08, 1.5, 0.03), mat(zc, { op: c.l ? 1 : 0.75 })), 0, 0.04, 0, g);
  if (!c.l) { for (const [a, b] of [[-0.5, -0.5], [0.5, -0.5], [-0.5, 0.5], [0.5, 0.5]]) at(new T.Mesh(new T.CylinderGeometry(0.03, 0.03, 0.3, 4), mat(0xffffff)), a, 0.2, b, g); const sg = at(new T.Mesh(G_(0.4, 0.28, 0.04, 0.02), mat(0xffffff)), 0, 0.42, 0, g); at(new T.Mesh(new T.CylinderGeometry(0.02, 0.02, 0.3, 4), mat(0x8a5a2b)), 0, 0.2, 0, g); at(new T.Mesh(new T.PlaneGeometry(0.3, 0.18), mat(zc)), 0, 0.42, 0.025, g); return g; }
  const L = c.l;
  if (c.t === 'home') { const col = HCOL[v];
    if (L === 1) { at(new T.Mesh(G_(0.9, 0.6, 0.8), mat(col)), 0, 0.38, 0, g); roofPyr(g, 1.05, 0.95, 0.5, 0.68, [0xc8402e, 0x5a6aa8, 0x3fae4f][v % 3]); at(new T.Mesh(G_(0.2, 0.34, 0.04, 0.02), mat(0x8a5a2b)), 0, 0.25, 0.41, g); window_(g, -0.27, 0.45, 0.405); window_(g, 0.27, 0.45, 0.405); const fence = at(new T.Mesh(G_(1.4, 0.12, 0.05, 0.02), mat(0xffffff)), 0, 0.12, 0.68, g); const t = M.tree(); t.scale.setScalar(0.35); t.position.set(0.55, 0.08, -0.5); g.add(t); }
    else if (L === 2) { at(new T.Mesh(G_(1.1, 1.1, 0.95), mat(col)), 0, 0.62, 0, g); roofPyr(g, 1.25, 1.1, 0.55, 1.17, [0x5a2a24, 0x3d4a8a, 0x2f8a3a][v % 3]); for (const y of [0.4, 0.85]) for (const xx of [-0.3, 0.3]) window_(g, xx, y, 0.48, 0.2, 0.2); at(new T.Mesh(G_(1.2, 0.06, 0.3, 0.02), mat(0xffffff)), 0, 0.62, 0.55, g); }
    else { const h = 2.2 + v * 0.15; at(new T.Mesh(G_(1.2, h, 1.1, 0.08), mat(col)), 0, h / 2 + 0.08, 0, g); for (let y = 0.45; y < h; y += 0.42) for (const xx of [-0.35, 0, 0.35]) window_(g, xx, y, 0.56, 0.2, 0.22); at(new T.Mesh(G_(1.3, 0.12, 1.2), mat(0x8a93a8)), 0, h + 0.12, 0, g); at(new T.Mesh(G_(0.3, 0.25, 0.3), mat(0xb8c0cc)), 0.3, h + 0.3, -0.25, g); } }
  if (c.t === 'shop') { const sc = [0xff4f6a, 0xffd23f, 0x3fd65a, 0xff7a1a, 0xb49cff][v];
    if (L === 1) { at(new T.Mesh(G_(1.0, 0.65, 0.8), mat(0xfff6e8)), 0, 0.4, 0, g); const aw = at(new T.Mesh(G_(1.1, 0.06, 0.4, 0.02), mat(sc)), 0, 0.68, 0.52, g); aw.rotation.x = 0.35; window_(g, 0, 0.36, 0.405, 0.7, 0.34); at(new T.Mesh(G_(0.6, 0.18, 0.06), mat(sc)), 0, 0.86, 0.3, g); }
    else if (L === 2) { at(new T.Mesh(G_(1.3, 1.2, 1.1), mat(0xe8ecf4)), 0, 0.68, 0, g); window_(g, 0, 0.4, 0.555, 1.1, 0.45); window_(g, 0, 0.95, 0.555, 1.1, 0.3); at(new T.Mesh(G_(1.35, 0.2, 0.1), mat(sc, { e: sc, ei: 0.3 })), 0, 1.3, 0.55, g); }
    else { const h = 2.8 + v * 0.2; at(new T.Mesh(G_(1.2, h, 1.2, 0.08), mat(0x8fb0d8, { m: 0.3, r: 0.25 })), 0, h / 2 + 0.08, 0, g); for (let y = 0.35; y < h; y += 0.3) at(new T.Mesh(new T.BoxGeometry(1.22, 0.04, 1.22), mat(0xeef2ff)), 0, y, 0, g); at(new T.Mesh(G_(0.9, 0.35, 0.08), mat(sc, { e: sc, ei: 0.5 })), 0, h - 0.2, 0.62, g); at(new T.Mesh(new T.CylinderGeometry(0.02, 0.02, 0.6, 4), mat(0xb8c0cc)), 0, h + 0.4, 0, g); } }
  if (c.t === 'fact') { const fc = [0xb8a890, 0xa8b0bc, 0xc8b8a0][v % 3];
    at(new T.Mesh(G_(1.3, 0.7 + L * 0.2, 1.0), mat(fc)), 0, (0.7 + L * 0.2) / 2 + 0.08, -0.05, g); const rh = 0.78 + L * 0.2; for (let k = 0; k < 3; k++) { const s = at(new T.Mesh(new T.CylinderGeometry(0.25, 0.25, 1.0, 3, 1, false, 0, Math.PI), mat(0x8a93a8, { flat: true })), -0.42 + k * 0.42, rh, -0.05, g); s.rotation.set(Math.PI / 2, 0, -Math.PI / 2); s.scale.set(1, 1, 0.7); }
    at(new T.Mesh(G_(0.4, 0.5, 0.06), mat(0x5a6070)), 0.3, 0.33, 0.47, g); g.userData.smoke = []; for (let k = 0; k < Math.min(2, L); k++) { const cx = -0.45 + k * 0.3; at(new T.Mesh(new T.CylinderGeometry(0.1, 0.12, 1.0 + L * 0.3, 10), mat(0xc8402e)), cx, rh + 0.2 + L * 0.15, -0.35, g); at(new T.Mesh(new T.TorusGeometry(0.11, 0.025, 4, 10), mat(0xffffff)), cx, rh + 0.4 + L * 0.3, -0.35, g).rotation.x = Math.PI / 2; g.userData.smoke.push([cx, rh + 0.7 + L * 0.3, -0.35]); }
    if (L >= 3) { const tank = at(new T.Mesh(new T.CylinderGeometry(0.22, 0.22, 0.6, 12), mat(0xd8dde8, { m: 0.5 })), 0.5, 0.4, 0.45, g); } }
  return g;
}
function warnSprite(kind) { const k = 'w' + kind; if (!warnSprite[k]) { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'); g.fillStyle = kind === 1 ? '#5a6070' : '#ff4f6a'; g.beginPath(); g.arc(32, 32, 28, 0, 7); g.fill(); g.strokeStyle = '#fff'; g.lineWidth = 4; g.stroke(); g.fillStyle = kind === 1 ? '#fff' : '#ffd23f';
    if (kind === 2) { g.beginPath(); g.moveTo(36, 10); g.lineTo(20, 36); g.lineTo(31, 36); g.lineTo(26, 54); g.lineTo(44, 27); g.lineTo(33, 27); g.closePath(); g.fill(); } else { g.fillRect(14, 28, 36, 8); g.fillRect(30, 16, 4, 8); g.fillRect(30, 40, 4, 8); }
    warnSprite[k] = new T.SpriteMaterial({ map: new T.CanvasTexture(c), transparent: true, depthTest: false }); } const s = new T.Sprite(warnSprite[k]); s.scale.setScalar(0.55); return s; }
function syncTile(i) { const x = i % N, z = Math.floor(i / N), c = S.g[i], key = c.t + c.l + (c.t === 'road' ? [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([a, b]) => (T_(x + a, z + b) || {}).t === 'road' ? 1 : 0).join('') : '');
  const slot = tileG[i]; if (slot.userData.key === key) return; slot.userData.key = key; G0.clear(slot); if (c.t) { const b = building(c, x, z); G0.shade(b); slot.add(b); slot.userData.pop = c.t === 'road' ? 1 : 0; slot.userData.smoke = b.userData.smoke; } }
function syncAll() { for (let i = 0; i < N * N; i++) syncTile(i); syncWarn(); }
function syncWarn() { S.g.forEach((c, i) => { const w = warnG[i]; const want = isZone(c.t) && c.np ? c.np : 0; if ((w.userData.k || 0) !== want) { G0.clear(w); w.userData.k = want; if (want) w.add(warnSprite(want)); } }); }
function burst(x, z, c, n = 10) { const [wx, wz] = wpos(x, z); const col = new T.Color(c); for (let k = 0; k < n; k++) parts.push({ p: new T.Vector3(wx, 0.8, wz), v: new T.Vector3(rand(-1.5, 1.5), rand(2, 4), rand(-1.5, 1.5)), life: rand(0.5, 0.9), c: col, g: 9 }); if (parts.length > 220) parts.splice(0, parts.length - 220); }
function buildWorld(G) {
  const sc = G.scene; cityG = new T.Group(); sc.add(cityG);
  M.ground(sc, 160, 160, 0x7ac86a, { y: -0.05 });
  const base = at(new T.Mesh(G_(N * 1.6 + 0.8, 0.3, N * 1.6 + 0.8, 0.1), mat(0x9adf7a)), 0, -0.14, 0, cityG);
  const lines = []; for (let k = 0; k <= N; k++) { const o = (k - N / 2) * 1.6; lines.push(-N * 0.8, 0.012, o, N * 0.8, 0.012, o, o, 0.012, -N * 0.8, o, 0.012, N * 0.8); }
  const lg = new T.BufferGeometry(); lg.setAttribute('position', new T.Float32BufferAttribute(lines, 3)); cityG.add(new T.LineSegments(lg, new T.LineBasicMaterial({ color: 0x5aa04a, transparent: true, opacity: 0.45 })));
  M.scatter(sc, 'tree', 40, { area: [40, 34], avoid: (x, z) => Math.abs(x) < N * 0.85 + 1 && Math.abs(z) < N * 0.85 + 1 });
  M.scatter(sc, 'rock', 10, { area: [40, 34], avoid: (x, z) => Math.abs(x) < N * 0.85 + 1 && Math.abs(z) < N * 0.85 + 1 });
  const lake = at(new T.Mesh(new T.CircleGeometry(6, 24), mat(0x4fb8ff, { r: 0.15 })), -17, -0.03, -6, sc); lake.rotation.x = -Math.PI / 2; lake.scale.set(1, 1.6, 1);
  for (let i = 0; i < 5; i++) { const c = M.cloud(); c.position.set(-30 + i * 14, 16 + (i % 2) * 3, -24 + (i % 3) * 6); c.scale.setScalar(1.6); sc.add(c); }
  for (let i = 0; i < N * N; i++) { const [x, z] = wpos(i % N, Math.floor(i / N)); const s = at(new T.Group(), x, 0, z, cityG); s.userData = {}; tileG.push(s); const w = at(new T.Group(), x, 1.2, z, cityG); w.userData = {}; warnG.push(w); }
  cursor = at(new T.Mesh(new T.RingGeometry(0.72, 0.82, 4, 1), new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9, depthTest: false })), 0, 0.1, 0, cityG); cursor.rotation.set(-Math.PI / 2, 0, Math.PI / 4); cursor.renderOrder = 5;
  partsM = new T.InstancedMesh(new T.BoxGeometry(0.12, 0.12, 0.12), new T.MeshBasicMaterial({ transparent: true, opacity: 0.9 }), 260); for (let i = 0; i < 260; i++) partsM.setColorAt(i, new T.Color(1, 1, 1)); partsM.count = 0; cityG.add(partsM);
  carG = new T.Group(); cityG.add(carG);
}
function carMesh() { const g = new T.Group(), c = pick([0xff4f6a, 0x3d7bff, 0xffd23f, 0xffffff, 0x3fd65a, 0xff7a1a]); at(new T.Mesh(G_(0.26, 0.12, 0.46, 0.04), mat(c, { m: 0.3, r: 0.35 })), 0, 0.12, 0, g); at(new T.Mesh(G_(0.22, 0.1, 0.24, 0.04), mat(0xbfe8ff)), 0, 0.22, -0.02, g); for (const [a, b] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) at(new T.Mesh(new T.CylinderGeometry(0.05, 0.05, 0.04, 8), mat(0x1a1a2a)), a * 0.13, 0.05, b * 0.15, g).rotation.z = Math.PI / 2; return g; }
function roadNbrs(x, z) { return [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([a, b]) => [x + a, z + b]).filter(([a, b]) => (T_(a, b) || {}).t === 'road'); }
function simCars(dt) {
  const roads = []; S.g.forEach((c, i) => { if (c.t === 'road') roads.push(i); });
  const want = Math.min(14, Math.floor(roads.length / 3), Math.floor(stats.pop / 15) + (roads.length > 3 ? 1 : 0));
  while (cars.length < want && roads.length) { const i = pick(roads), m = carMesh(); carG.add(m); const x = i % N, z = Math.floor(i / N); cars.push({ m, x, z, nx: x, nz: z, f: 1, px: x, pz: z }); }
  while (cars.length > want) { const c = cars.pop(); carG.remove(c.m); }
  for (const c of cars) { if ((T_(c.x, c.z) || {}).t !== 'road') { const i = pick(roads); c.x = c.nx = i % N; c.z = c.nz = Math.floor(i / N); c.f = 1; }
    c.f += dt * 1.6; if (c.f >= 1) { c.px = c.x; c.pz = c.z; c.x = c.nx; c.z = c.nz; let ns = roadNbrs(c.x, c.z); if (ns.length > 1) ns = ns.filter(([a, b]) => a !== c.px || b !== c.pz); const n = ns.length ? pick(ns) : [c.x, c.z]; c.nx = n[0]; c.nz = n[1]; c.f = 0; }
    const [ax, az] = wpos(c.x, c.z), [bx, bz] = wpos(c.nx, c.nz), dx = bx - ax, dz = bz - az, L = Math.hypot(dx, dz) || 1, side = 0.3;
    c.m.position.set(ax + dx * c.f + (dz / L) * side, 0.04, az + dz * c.f - (dx / L) * side); if (L > 0.01) c.m.rotation.y = Math.atan2(dx, dz); }
}
// ---------- actions ----------
// ---------- bonus coins: a building that grows drops a coin; tap it or move the cursor onto it ----------
let coins = [], coinGeo = null, coinMat = null, coinN = 0;
function dropCoin(i, lv) { if (coins.length >= 6 || coins.some(c => c.i === i)) return; if (!coinGeo) { coinGeo = new T.CylinderGeometry(0.32, 0.32, 0.08, 18); coinGeo.userData.cached = true; coinMat = new T.MeshStandardMaterial({ color: 0xffd23f, metalness: 0.6, roughness: 0.25, emissive: 0xa87400, emissiveIntensity: 0.6 }); }
  const m = new T.Mesh(coinGeo, coinMat); m.rotation.x = Math.PI / 2; const [wx, wz] = wpos(i % N, Math.floor(i / N)); m.position.set(wx, 2.6, wz); cityG.add(m); coins.push({ i, m, v: 12 + lv * 10, life: 14, ph: Math.random() * 6 }); }
function grabCoin(x, z) { const k = coins.findIndex(c => c.i === idx(x, z)); if (k < 0) return false; const c = coins[k]; coins.splice(k, 1); cityG.remove(c.m); S.money += c.v; S.total += c.v; coinN++;
  G0.fx.sfx('coin'); G0.fx.combo(coinN); G0.fx.pop('+$' + c.v, c.m.position.x, c.m.position.y, c.m.position.z, '#ffd23f'); G0.fx.burst(c.m.position.x, c.m.position.y, c.m.position.z, 0xffd23f, 10); return true; }
function coinFx(dt, t) { for (const c of coins) { c.life -= dt; c.m.rotation.z += dt * 3; c.m.position.y = 2.6 + Math.sin(t * 3 + c.ph) * 0.2; c.m.scale.setScalar(c.life < 3 ? Math.max(0.05, c.life / 3) : 1); if (c.life <= 0) cityG.remove(c.m); } coins = coins.filter(c => c.life > 0); if (!coins.length && coinN) { coinN = 0; G0.fx.combo(0); } }
function apply(x, z, quiet) {
  if (!inB(x, z)) return false; const tl = TOOLS[S.tool], c = S.g[idx(x, z)];
  if (tl[0] === 'doze') { if (!c.t) return false; const refund = Math.floor((TOOLS.find(t => t[0] === c.t) || [0, 0, 0])[2] * 0.25); S.money += refund; S.g[idx(x, z)] = { t: '', l: 0 }; burst(x, z, '#c8b8a0', 12); G0.fx.sfx('hit'); G0.fx.shake(0.15); after(x, z); return true; }
  if (c.t === tl[0]) return false; if (c.t) { if (!quiet) U.toast('Tile in use \u2014 bulldoze it first'); return false; }
  if (S.money < tl[2]) { if (!quiet) { U.toast('Not enough money for ' + tl[1]); G0.fx.sfx('step'); } return false; }
  S.money -= tl[2]; S.g[idx(x, z)] = { t: tl[0], l: 0 }; burst(x, z, tl[3], 6); G0.fx.sfx(tl[0] === 'road' ? 'step' : tl[0] === 'power' ? 'power' : 'tap'); after(x, z); return true;
}
function after(x, z) { for (const [a, b] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) if (inB(x + a, z + b)) syncTile(idx(x + a, z + b)); compute(); S.g.forEach((c, i) => { if (isZone(c.t)) { const xx = i % N, zz = Math.floor(i / N); c.np = nearRoad(xx, zz) && powered(xx, zz) ? 0 : !nearRoad(xx, zz) ? 1 : 2; } }); syncWarn(); save(); }
function tileAt(nx, ny) { ray.setFromCamera(new T.Vector2(nx, ny), G0.camera); const p = new T.Vector3(); if (!ray.ray.intersectPlane(new T.Plane(new T.Vector3(0, 1, 0), 0), p)) return null; const x = Math.round(p.x / 1.6 + (N - 1) / 2), z = Math.round(p.z / 1.6 + (N - 1) / 2); return inB(x, z) ? [x, z] : null; }
// ---------- UI ----------
function toolIcon(i) { return icon('tool' + i, g => { const k = TOOLS[i][0]; g.translate(40, 44); g.fillStyle = 'rgba(255,255,255,.95)';
  if (k === 'road') { g.fillStyle = '#3a404c'; g.fillRect(-26, -12, 52, 24); g.fillStyle = '#ffe680'; for (let j = -2; j <= 1; j++) g.fillRect(j * 12 + 2, -2, 7, 4); }
  if (k === 'home') { g.beginPath(); g.moveTo(-20, -2); g.lineTo(0, -20); g.lineTo(20, -2); g.fill(); g.fillRect(-15, -2, 30, 22); g.fillStyle = '#3fd65a'; g.fillRect(-4, 6, 8, 14); }
  if (k === 'shop') { g.fillRect(-18, -6, 36, 26); g.fillStyle = '#ff4f6a'; for (let j = 0; j < 4; j++) { g.beginPath(); g.arc(-13.5 + j * 9, -8, 4.5, 0, Math.PI); g.fill(); } g.fillRect(-18, -16, 36, 8); }
  if (k === 'fact') { g.beginPath(); g.moveTo(-22, 20); g.lineTo(-22, -2); g.lineTo(-10, -10); g.lineTo(-10, -2); g.lineTo(2, -10); g.lineTo(2, -2); g.lineTo(22, -10); g.lineTo(22, 20); g.fill(); g.fillRect(10, -24, 7, 14); }
  if (k === 'power') { g.fillStyle = '#ffd23f'; g.beginPath(); g.moveTo(5, -24); g.lineTo(-12, 4); g.lineTo(0, 4); g.lineTo(-5, 24); g.lineTo(13, -4); g.lineTo(1, -4); g.closePath(); g.fill(); }
  if (k === 'park') { g.fillStyle = '#c8ffb0'; g.beginPath(); g.arc(-6, -6, 13, 0, 7); g.arc(9, -2, 10, 0, 7); g.fill(); g.fillStyle = '#8a5a2b'; g.fillRect(-2, 4, 5, 16); }
  if (k === 'doze') { g.fillStyle = '#ffd23f'; g.fillRect(-20, -2, 30, 14); g.fillRect(-6, -14, 14, 12); g.fillStyle = '#3a404c'; g.fillRect(-22, 12, 34, 8); g.fillStyle = '#b8c0cc'; g.beginPath(); g.moveTo(12, -10); g.lineTo(24, -6); g.lineTo(24, 22); g.lineTo(12, 18); g.fill(); }
}, TOOLS[i][3]); }
const bar = v => '<span class="bcb"><i style="width:' + Math.round(v * 100) + '%"></i></span>';
function tabs() {
  U.tabFns.Build = () => [{ k: 'dem', html: `Demand: Homes ${bar(stats.demand.home)} Shops ${bar(stats.demand.shop)} Factories ${bar(stats.demand.fact)}` }].concat(TOOLS.map((t, i) => ({ k: 't' + i, ic: { img: toolIcon(i) }, n: (i + 1) + ' \u00b7 ' + t[1], d: DESC[t[0]] + (t[2] ? ' \u00b7 $' + t[2] : ''), b: { t: S.tool === i ? 'Selected' : 'Use', cls: S.tool === i ? 'g' : 'b', dis: S.tool === i, fn: () => { S.tool = i; } } })));
  U.tabFns.City = () => { const nx = MILES.find(m => stats.pop < m[0]);
    return [{ k: 'st', html: `<b>${S.mile ? MILES[S.mile - 1][1] : 'Empty land'}</b> \u00b7 population <b>${fmtN(stats.pop)}</b> \u00b7 best <b>${fmtN(S.best)}</b><br>Jobs <b>${fmtN(stats.jobs)}</b> (${Math.round((stats.unemp || 0) * 100)}% unemployed) \u00b7 Happiness <b>${Math.round(stats.happy)}%</b><br>Taxes <b>$${stats.income.toFixed(1)}/s</b>` },
      { k: 'next', ic: { c: '#ffd23f', t: '\u2605' }, n: nx ? 'Next: ' + nx[1] : 'Top city!', d: nx ? fmtN(stats.pop) + ' / ' + fmtN(nx[0]) + ' people' : 'You built a metropolis', bar: nx ? stats.pop / nx[0] : 1 }]
      .concat(TAX.map((t, i) => ({ k: 'tax' + i, ic: { c: ['#3fd65a', '#3d7bff', '#ff4f6a'][i], t: '%' }, n: t[0] + ' taxes', d: 'Income \u00d7' + t[1] + ' \u00b7 happiness ' + (t[2] > 0 ? '+' : '') + t[2], b: { t: S.tax === i ? 'Active' : 'Set', cls: S.tax === i ? 'g' : 'b', dis: S.tax === i, fn: () => { S.tax = i; compute(); save(); } } })))
      .concat([{ k: 'tip', html: 'Tips: every zone needs a <b>road</b> next to it and a <b>power plant</b> within 5 tiles (warning icons show what\u2019s missing). Keep factories away from homes and add parks so homes grow tall.' }]); };
  U.tabFns.More = () => moreItems(U, { scoreName: 'best population', score: S.best, extra: `Money <b>$${fmtN(S.money)}</b> \u00b7 Total taxes <b>$${fmtN(S.total)}</b><br>`, end: () => { save(); G0.over(Math.floor(S.best), 'City saved'); }, reset: () => { S = fresh(); syncAll(); compute(); save(); U.toast('Fresh land, mayor!'); U.show('Build'); } });
  U.tabs(['Build', 'City', 'More']);
}
function placeCam() { const r = U.dockRect(), a = G0.aspect * (innerWidth - r.side) / innerWidth, d = Math.max(26, 10.4 / (0.364 * Math.min(a, 1.2))); G0.camera.position.set(0, d * 0.82, d * 0.6); G0.camera.lookAt(0, 0, 0.6); frameCam(G0, U); }
function fx(dt, t) {
  coinFx(dt, t); if (cursor.userData.gx == null) { cursor.userData.gx = cursor.position.x; cursor.userData.gz = cursor.position.z; }
  const [cx0, cz0] = wpos(cur[0], cur[1]), ck = Math.min(1, dt * 18); cursor.userData.gx += (cx0 - cursor.userData.gx) * ck; cursor.userData.gz += (cz0 - cursor.userData.gz) * ck; const cx = cursor.userData.gx, cz = cursor.userData.gz; cursor.position.set(cx, 0.12, cz); cursor.material.opacity = 0.7 + Math.sin(t * 6) * 0.25; cursor.material.color.set(TOOLS[S.tool][3]); cursor.scale.setScalar(1 + Math.sin(t * 5) * 0.04);
  tileG.forEach((s, i) => { if (s.userData.pop < 1) { s.userData.pop = Math.min(1, s.userData.pop + dt * 3); const p = s.userData.pop; s.scale.set(1, 0.3 + 0.7 * p + Math.sin(p * Math.PI) * 0.15, 1); }
    if (s.userData.smoke && Math.random() < dt * 1.4) for (const sm of s.userData.smoke) parts.push({ p: new T.Vector3(s.position.x + sm[0], sm[1], s.position.z + sm[2]), v: new T.Vector3(rand(-0.1, 0.1), 0.6, rand(-0.1, 0.1)), life: 2, c: new T.Color(0xdde2ea), g: -0.05 }); });
  warnG.forEach((w, i) => { if (w.children[0]) w.position.y = 1.4 + Math.sin(t * 3 + i) * 0.12; });
  let n = 0; const m4 = new T.Matrix4(); for (const p of parts) { p.life -= dt; if (p.life <= 0) continue; p.v.y -= p.g * dt; p.p.addScaledVector(p.v, dt); m4.makeScale(p.g < 0 ? 1 + (2 - p.life) * 1.5 : 1, p.g < 0 ? 1 + (2 - p.life) * 1.5 : 1, p.g < 0 ? 1 + (2 - p.life) * 1.5 : 1); m4.setPosition(p.p); partsM.setMatrixAt(n++, m4); partsM.setColorAt(n - 1, p.c); if (n >= 260) break; } parts = parts.filter(p => p.life > 0); partsM.count = n; partsM.instanceMatrix.needsUpdate = true; if (partsM.instanceColor) partsM.instanceColor.needsUpdate = true;
  simCars(dt);
}
game({
  id: ID, title: 'Block City', sky: 0x8fd3ff, fov: 40, shadows: false,
  howto: 'Pick a tool, then tap the land (drag to paint roads). Zone homes, shops and factories next to roads, power them with a plant, and add parks. Cities grow on their own and pay taxes. When a building grows it drops a gold coin \u2014 tap it (or move the cursor onto it) for bonus cash.<br>Keys: <b>1\u20137</b> or <b>Q</b>/<b>E</b> tools, arrows move the cursor, <b>Space</b> builds, hold <b>Shift</b> while moving to paint, <b>T</b> tax rate, <b>C</b> switches Build/City.',
  keys: '[Arrows] cursor · [Space] build · [Shift]+move paint · [1]-[7] [Q] [E] tool · [T] tax · [C] tab',
  init(G) {
    G0 = G; S = Object.assign(fresh(), loadS(ID) || {}); buildWorld(G);
    U = mkUI({ css: '.bcb{display:inline-block;width:46px;height:8px;border-radius:5px;background:rgba(255,255,255,.14);margin:0 8px 0 4px;vertical-align:middle;overflow:hidden}.bcb i{display:block;height:100%;background:#3fd65a}' });
    U.chips([['m', '#3fd65a'], ['p', '#3d7bff'], ['h', '#ffd23f']]); tabs(); U.show('Build');
    G.onResize = placeCam; placeCam();
    G.onTap((nx, ny) => { if (painted) { painted = false; return; } const p = tileAt(nx, ny); if (p) { cur = p; if (grabCoin(p[0], p[1])) return; apply(p[0], p[1]); } });
    const cv = G.renderer.domElement; let down = null;
    const ndc = e => { const r = cv.getBoundingClientRect(); return [(e.clientX - r.left) / r.width * 2 - 1, -(e.clientY - r.top) / r.height * 2 + 1]; };
    cv.addEventListener('pointerdown', e => { painted = false; down = tileAt(...ndc(e)); });
    cv.addEventListener('pointermove', e => { if (!down || G.state !== 'play' || !['road', 'doze'].includes(TOOLS[S.tool][0])) return; const p = tileAt(...ndc(e)); if (!p || (p[0] === down[0] && p[1] === down[1] && !painted)) return; if (!painted) { painted = true; apply(down[0], down[1], true); } cur = p; apply(p[0], p[1], true); });
    addEventListener('pointerup', () => { down = null; setTimeout(() => painted = false, 50); });
    G.onPress(k => { const o = cur.join(); if (k === 'left') cur[0] = Math.max(0, cur[0] - 1); if (k === 'right') cur[0] = Math.min(N - 1, cur[0] + 1); if (k === 'up') cur[1] = Math.max(0, cur[1] - 1); if (k === 'down') cur[1] = Math.min(N - 1, cur[1] + 1);
      if (cur.join() !== o) { kbMoves++; if (!grabCoin(cur[0], cur[1])) G.fx.sfx('step'); if (G.held('dash') && ['road', 'doze'].includes(TOOLS[S.tool][0])) apply(cur[0], cur[1], true); }
      if (k === 'act') { kbMoves++; if (!grabCoin(cur[0], cur[1])) apply(cur[0], cur[1]); }
      if (k === 'use' || k === 'alt') { S.tool = (S.tool + (k === 'use' ? 1 : TOOLS.length - 1)) % TOOLS.length; U.show('Build'); G.fx.sfx('select'); G.fx.toast(TOOLS[S.tool][1]); } });
    addEventListener('keydown', e => { if (G.state !== 'play') return; if (/^Digit[1-7]$/.test(e.code)) { S.tool = +e.code.slice(5) - 1; U.show('Build'); G.fx.sfx('select'); }
      if (e.repeat) return; if (e.code === 'KeyT') { S.tax = (S.tax + 1) % TAX.length; compute(); save(); G.fx.sfx('select'); G.fx.toast(TAX[S.tax][0] + ' taxes'); U.refresh(); }
      if (e.code === 'KeyC') { U.show(U.tab === 'Build' ? 'City' : 'Build'); G.fx.sfx('tap'); } });
    addEventListener('pagehide', () => { save(); bumpBest(ID, S.best); });
    document.addEventListener('visibilitychange', () => { if (document.hidden) { save(); bumpBest(ID, S.best); } });
    setInterval(() => { if (G.state === 'play') U.refresh(); }, 400);
  },
  start(G) {
    S = Object.assign(fresh(), loadS(ID) || {}); syncAll(); compute(); for (const c of coins) cityG.remove(c.m); coins = []; coinN = 0;
    const away = Math.min((Date.now() - (S.t || Date.now())) / 1000, 2 * 3600);
    if (away > 30) { const v = stats.income * away * 0.5; S.money += v; S.total += v; if (v >= 1) setTimeout(() => U.toast('Welcome back, mayor! Taxes collected while away: $' + fmtN(v), 3800), 300); }
    save(); placeCam(); U.show('Build');
    window.__dbg = { get s() { return JSON.parse(JSON.stringify(S)); }, get stats() { return stats; }, apply, setTool: i => S.tool = i, tick(sec) { for (let k = 0; k < sec; k++) growTick(); }, scr(x, z) { const [wx, wz] = wpos(x, z), v = new T.Vector3(wx, 0, wz).project(G0.camera); return [(v.x + 1) / 2 * innerWidth, (1 - v.y) / 2 * innerHeight]; }, set(o) { Object.assign(S, o); syncAll(); compute(); }, get kb() { return { moves: kbMoves, cur: cur.slice(), tool: S.tool, coins: coins.length }; } };
  },
  update(G, dt, t) {
    tickT += dt; if (tickT >= 1) { tickT -= 1; growTick(); }
    fx(dt, t); saveT += dt; if (saveT > 3) { saveT = 0; save(); }
    U.chip('m', '$' + fmtN(S.money) + ' \u00b7 +' + stats.income.toFixed(1) + '/s'); U.chip('p', fmtN(stats.pop) + ' people'); U.chip('h', Math.round(stats.happy) + '% happy');
    G.setScore(Math.floor(S.best), fmtN(stats.pop) + ' pop');
  },
  idle(G, dt, t) { fx(dt, t); },
});
