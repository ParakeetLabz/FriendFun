// Lemon Stand — 30-day lemonade season: set the recipe and price, read the weather, buy supplies, grow popularity.
import { game2d, block, rr, text, shade, PAL, rand, randi, pick } from '../vr2d.js?v=1';
// ---- shared sim/idle UI kit (inlined per game) ----
const DESK = matchMedia('(hover:hover) and (pointer:fine)').matches;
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
const ID = 'lemonstand', DAYS = 30;
const WX = [['Sunny', 80, '#8fd3ff', 1.0], ['Hot', 95, '#ffc46b', 1.35], ['Cloudy', 66, '#a9b8cc', 0.75], ['Rainy', 56, '#7a8aa0', 0.45]];
const SUP = [['lemons', 'Lemons', 12, 4.8, '#ffd23f'], ['sugar', 'Sugar', 10, 3.2, '#f4efe4'], ['ice', 'Ice cubes', 60, 2.4, '#9fe6ff'], ['cups', 'Cups', 25, 1.2, '#ff7a7a']];
const UPG = [['umb', 'Sun umbrella', 25, 'More customers on hot & sunny days'], ['sign', 'Painted sign', 40, '+15% people stop by'], ['cool', 'Ice cooler', 60, 'Half your ice survives the night'], ['juicer', 'Hand juicer', 90, '1 less lemon needed per pitcher']];
let S, U, G0, saveT = 0, walkers = [], parts = [], spawnT = 0, speed = 1, dayT = 0, DAYLEN = 24, bigBtn, rainP = [];
const fresh = () => ({ day: 1, cash: 20, inv: { lemons: 0, sugar: 0, ice: 0, cups: 0 }, rec: { lemons: 4, sugar: 4, ice: 3, price: 1.0 }, pop: 10, phase: 'prep', wx: rollWx(1), up: {}, rep: null, hist: [], pitcher: 0, t: Date.now() });
function rollWx(d) { const r = Math.random(); const w = r < 0.38 ? 0 : r < 0.58 ? 1 : r < 0.82 ? 2 : 3; return { f: w, a: Math.random() < 0.8 ? w : pick([0, 1, 2, 3]), temp: WX[w][1] + randi(-4, 4) }; }
const save = () => { S.t = Date.now(); saveS(ID, S); };
const lemNeed = () => Math.max(1, S.rec.lemons - (S.up.juicer ? 1 : 0));
const supPrice = i => SUP[i][3] * (1 + 0.12 * Math.sin(S.day * 1.7 + i * 2));
function quality(w) { // 0..1
  const temp = S.wx.temp, idealIce = temp > 88 ? 5 : temp > 75 ? 3 : temp > 62 ? 2 : 1;
  const ql = 1 - Math.abs(S.rec.lemons - 5) / 5, qs = 1 - Math.abs(S.rec.sugar - 4) / 5, qi = 1 - Math.abs(S.rec.ice - idealIce) / 5;
  return Math.max(0, Math.min(1, ql * 0.4 + qs * 0.35 + qi * 0.25));
}
const fairPrice = () => 0.55 + (S.wx.temp - 50) / 45 * 0.9 + quality() * 0.6;
function buyChance() { const q = quality(), d = S.rec.price - fairPrice(); return Math.max(0.02, Math.min(0.95, 0.25 + q * 0.6 - d * 0.9 + S.pop / 400)); }
function crowd() { const w = WX[S.wx.a]; let n = (22 + S.pop * 0.55) * w[3]; if (S.up.umb && S.wx.a <= 1) n *= 1.2; if (S.up.sign) n *= 1.15; return Math.round(n); }
function feedback() { const q = quality(), d = S.rec.price - fairPrice(); const temp = S.wx.temp, idealIce = temp > 88 ? 5 : temp > 75 ? 3 : temp > 62 ? 2 : 1;
  if (d > 0.45) return 'Too pricey!'; if (S.rec.lemons < 3) return 'Too watery'; if (S.rec.lemons > 7) return 'Too sour!'; if (S.rec.sugar < 3) return 'Needs sugar'; if (S.rec.sugar > 6) return 'Too sweet!'; if (S.rec.ice < idealIce - 1) return 'Not cold enough'; if (S.rec.ice > idealIce + 1) return 'Too icy'; return q > 0.8 ? 'Delicious!' : 'Pretty good'; }
// ---------- day sim ----------
function openStand() { if (S.phase !== 'prep') return; S.phase = 'sell'; dayT = 0; spawnT = 0; walkers = []; S.rep = { day: S.day, sold: 0, rev: 0, passed: 0, out: '', fb: {}, popBefore: S.pop, cost: S.spent || 0 }; S.spent = 0; S.togo = crowd(); speed = 1; save(); U.show('Today'); G0.fx.sfx('power'); G0.fx.toast('Stand open!'); }
function tryServe(w) {
  if (S.pitcher <= 0) { if (S.inv.lemons >= lemNeed() && S.inv.sugar >= S.rec.sugar) { S.inv.lemons -= lemNeed(); S.inv.sugar -= S.rec.sugar; S.pitcher = 8; } else { S.rep.out = S.inv.lemons < lemNeed() ? 'lemons' : 'sugar'; return 'out'; } }
  if (S.inv.cups < 1) { S.rep.out = 'cups'; return 'out'; } if (S.inv.ice < S.rec.ice) { S.rep.out = 'ice'; return 'out'; }
  S.inv.cups--; S.inv.ice -= S.rec.ice; S.pitcher--; S.cash += S.rec.price; S.rep.sold++; S.rep.rev += S.rec.price; return 'ok';
}
function endDay() {
  const r = S.rep; const q = quality(); const fair = S.rec.price <= fairPrice() + 0.25;
  const dp = r.sold ? (q - 0.55) * 10 * Math.min(1, r.sold / 12) + (fair ? 2 : -3) : -2; S.pop = Math.max(0, Math.min(100, S.pop + dp));
  r.popAfter = S.pop; r.wx = S.wx.a; r.temp = S.wx.temp;
  S.inv.ice = S.up.cool ? Math.floor(S.inv.ice / 2) : 0; S.pitcher = 0;
  if (S.inv.lemons > 0 && Math.random() < 0.5) { const lost = Math.ceil(S.inv.lemons * 0.15); S.inv.lemons -= lost; r.spoil = lost; }
  S.hist.push({ d: S.day, p: Math.round((r.rev - r.cost) * 100) / 100 }); S.phase = 'report'; walkers = []; save(); U.show('Today');
}
function nextDay() { if (S.phase !== 'report') return; if (S.day >= DAYS) { const sc = Math.round(S.cash); S.phase = 'done'; save(); G0.over(sc, 'Season over!'); return; } S.day++; S.wx = rollWx(S.day); G0.fx.sfx('select'); S.phase = 'prep'; S.rep = null; save(); U.show('Supplies'); }
function spawnWalker() {
  const dir = Math.random() < 0.5 ? 1 : -1, w = { x: dir > 0 ? -40 : G0.W + 40, dir, col: pick(['#ff8fa8', '#8fd3ff', '#ffd27a', '#b49cff', '#9be15d', '#ffa96b', '#f4efe4', '#7ae0c8']), kind: randi(0, 3), sz: rand(0.85, 1.15), st: 'walk', t: 0, want: Math.random() < buyChance(), bub: '', ph: rand(0, 6) };
  walkers.push(w);
}
// ---------- UI ----------
function stepper(k, name, val, d, dec, inc, col, t) { return { k, ic: { c: col, t }, n: name, lv: val, d, b2: { t: '\u2212', cls: 'b', fn: dec }, b: { t: '+', cls: 'g', fn: inc } }; }
function tabs() {
  U.tabFns.Supplies = () => {
    if (S.phase !== 'prep') return [{ k: 'np', html: 'The stand is open \u2014 shopping is done for today.' }];
    return SUP.map(([k, n, q, p, c], i) => { const pr = supPrice(i); return { k: 's' + k, ic: { img: supIcon(k) }, n, lv: S.inv[k], d: q + ' for $' + pr.toFixed(2), b: { t: '$' + pr.toFixed(2), s: '+' + q, dis: S.cash < pr, fn: () => { if (S.cash < pr) return; S.cash -= pr; S.inv[k] += q; S.spent = (S.spent || 0) + pr; save(); } }, b2: { t: 'x3', s: '$' + (pr * 3).toFixed(2), cls: 'b', dis: S.cash < pr * 3, fn: () => { if (S.cash < pr * 3) return; S.cash -= pr * 3; S.inv[k] += q * 3; S.spent = (S.spent || 0) + pr * 3; save(); } } }; })
      .concat([{ k: 'need', html: `One pitcher = 8 cups: <b>${lemNeed()} lemons</b> + <b>${S.rec.sugar} sugar</b>, and each cup needs <b>${S.rec.ice} ice</b> + 1 cup. You can pour about <b>${maxCups()}</b> cups today. Ice melts overnight.` }]);
  };
  U.tabFns.Recipe = () => { const lock = S.phase !== 'prep', R = S.rec, f = (k, d, lo, hi) => () => { if (lock) return; R[k] = Math.max(lo, Math.min(hi, Math.round((R[k] + d) * 100) / 100)); save(); };
    return [stepper('rl', 'Lemons / pitcher', R.lemons, 'More lemon = stronger', f('lemons', -1, 1, 9), f('lemons', 1, 1, 9), '#ffd23f', 'L'), stepper('rs', 'Sugar / pitcher', R.sugar, 'Sweetness', f('sugar', -1, 0, 9), f('sugar', 1, 0, 9), '#c9c2b0', 'S'),
      stepper('ri', 'Ice / cup', R.ice, 'Hot days want more ice', f('ice', -1, 0, 7), f('ice', 1, 0, 7), '#5fc8f0', 'I'), stepper('rp', 'Price / cup', '$' + R.price.toFixed(2), 'Weather and taste set what people pay', f('price', -0.05, 0.1, 4), f('price', 0.05, 0.1, 4), '#3fd65a', '$'),
      { k: 'rt', html: lock ? 'Recipe is locked while the stand is open.' : `Forecast: <b>${WX[S.wx.f][0]}, ${S.wx.temp}\u00b0</b>. Last feedback: <b>${S.lastFb || '\u2014'}</b>` }]; };
  U.tabFns.Stand = () => UPG.map(([k, n, c, d]) => ({ k: 'u' + k, ic: { c: '#ff7a1a', t: n[0] }, n, d, b: S.up[k] ? { t: 'Owned', cls: 'g', dis: true } : { t: '$' + c, dis: S.cash < c || S.phase !== 'prep', fn: () => { if (S.cash < c) return; S.cash -= c; S.up[k] = 1; S.spent = (S.spent || 0) + c; save(); U.toast(n + ' added!'); } } }));
  U.tabFns.Today = () => {
    if (S.phase === 'sell') { const r = S.rep; return [{ k: 'live', html: `<b>Day ${S.day}</b> \u00b7 ${WX[S.wx.a][0]} ${S.wx.temp}\u00b0<br>Cups sold: <b>${r.sold}</b> \u00b7 Revenue: <b>$${r.rev.toFixed(2)}</b>${r.out ? '<br><b style="color:#ff8a8a">Out of ' + r.out + '!</b>' : ''}<br>Cups left to pour: <b>${maxCups()}</b>` },
      { k: 'spd', ic: { c: '#21d4c4', t: '\u00bb' }, n: 'Speed', d: 'Hurry the day along', b: { t: 'x' + speed, cls: 'b', fn: () => { speed = speed === 1 ? 3 : speed === 3 ? 6 : 1; } } }]; }
    if (S.phase === 'report' && S.rep) { const r = S.rep, pf = r.rev - r.cost; const fb = Object.entries(r.fb).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([k, v]) => k + ' \u00d7' + v).join(', ');
      return [{ k: 'rep', html: `<b>Day ${r.day} report</b> \u00b7 ${WX[r.wx][0]} ${r.temp}\u00b0<br>Sold <b>${r.sold}</b> cups for <b>$${r.rev.toFixed(2)}</b> \u00b7 Spent $${r.cost.toFixed(2)}<br>Profit: <b style="color:${pf >= 0 ? '#3fd65a' : '#ff6a6a'}">${pf >= 0 ? '+' : '-'}$${Math.abs(pf).toFixed(2)}</b> \u00b7 Popularity ${Math.round(r.popBefore)} \u2192 <b>${Math.round(r.popAfter)}</b><br>${r.out ? 'Ran out of <b>' + r.out + '</b>. ' : ''}${r.spoil ? r.spoil + ' lemons spoiled. ' : ''}Customers said: ${fb || '\u2014'}` },
        { k: 'nx', ic: { c: '#ffd23f', t: '\u25b6' }, n: S.day >= DAYS ? 'Finish season' : 'Start day ' + (S.day + 1), d: S.day >= DAYS ? 'See your final score' : 'Plan, shop, open', b: { t: 'Next', cls: 'g', fn: nextDay } }]; }
    return [{ k: 'pr', html: `<b>Day ${S.day} of ${DAYS}</b> \u00b7 Forecast <b>${WX[S.wx.f][0]}, ${S.wx.temp}\u00b0</b><br>Buy supplies, tune your recipe, then open the stand.` }];
  };
  U.tabFns.More = () => moreItems(U, { scoreName: 'cash (final cash is the season score)', score: S.cash, extra: `Day <b>${S.day}/${DAYS}</b> \u00b7 Popularity <b>${Math.round(S.pop)}</b><br>`, end: () => { save(); G0.over(Math.round(S.cash), 'Season paused'); }, reset: () => { S = fresh(); walkers = []; save(); U.toast('New season!'); U.show('Supplies'); } }).map(it => it.k === 'm-end' ? Object.assign(it, { n: 'Save & end session', d: 'Records current cash; the season continues' }) : it.k === 'm-reset' ? Object.assign(it, { n: 'New season', d: 'Start again from day 1' }) : it);
  U.tabs(['Supplies', 'Recipe', 'Stand', 'Today', 'More']);
}
const maxCups = () => { const pitchers = Math.min(Math.floor(S.inv.lemons / lemNeed()), S.rec.sugar ? Math.floor(S.inv.sugar / S.rec.sugar) : 99); return Math.min(pitchers * 8 + S.pitcher, S.inv.cups, S.rec.ice ? Math.floor(S.inv.ice / S.rec.ice) : 999); };
function supIcon(k) { return icon('sup' + k, g => {
  if (k === 'lemons') { g.fillStyle = '#ffd23f'; g.beginPath(); g.ellipse(40, 42, 24, 18, -0.4, 0, 7); g.fill(); g.fillStyle = '#fff3a0'; g.beginPath(); g.ellipse(32, 36, 8, 5, -0.4, 0, 7); g.fill(); g.fillStyle = '#3fae4f'; g.beginPath(); g.ellipse(58, 24, 9, 4, -0.8, 0, 7); g.fill(); }
  if (k === 'sugar') { g.fillStyle = '#e8e0cc'; g.beginPath(); g.roundRect(20, 22, 40, 44, 6); g.fill(); g.fillStyle = '#3d7bff'; g.fillRect(20, 36, 40, 12); g.fillStyle = '#fff'; for (let i = 0; i < 6; i++) g.fillRect(26 + i * 5, 14 + (i % 2) * 4, 4, 4); }
  if (k === 'ice') { for (const [x, y] of [[22, 34], [42, 26], [34, 48]]) { g.fillStyle = '#bff2ff'; g.beginPath(); g.roundRect(x, y, 20, 20, 5); g.fill(); g.fillStyle = 'rgba(255,255,255,.7)'; g.fillRect(x + 4, y + 4, 6, 4); } }
  if (k === 'cups') { g.fillStyle = '#ff7a7a'; g.beginPath(); g.moveTo(22, 18); g.lineTo(58, 18); g.lineTo(52, 66); g.lineTo(28, 66); g.closePath(); g.fill(); g.fillStyle = '#fff'; g.fillRect(24, 30, 32, 6); }
}, '#5a6aa8'); }
// ---------- drawing ----------
function critter(ctx, x, y, s, col, kind, t, walking) {
  const b = walking ? Math.abs(Math.sin(t * 10)) * 4 : 0; ctx.save(); ctx.translate(x, y - b); ctx.scale(s, s);
  ctx.fillStyle = 'rgba(0,0,0,.2)'; ctx.beginPath(); ctx.ellipse(0, b / s + 2, 18, 5, 0, 0, 7); ctx.fill();
  ctx.fillStyle = shade(col, 0.75); for (const sx of [-1, 1]) { ctx.beginPath(); ctx.ellipse(sx * 8, -2, 6, 4, 0, 0, 7); ctx.fill(); }
  if (kind === 0) for (const sx of [-1, 1]) { ctx.fillStyle = col; ctx.beginPath(); ctx.ellipse(sx * 7, -48, 4.5, 13, sx * 0.15, 0, 7); ctx.fill(); ctx.fillStyle = '#ffc0d0'; ctx.beginPath(); ctx.ellipse(sx * 7, -48, 2, 8, sx * 0.15, 0, 7); ctx.fill(); }
  if (kind === 1) for (const sx of [-1, 1]) { ctx.fillStyle = col; ctx.beginPath(); ctx.arc(sx * 14, -34, 6, 0, 7); ctx.fill(); }
  if (kind === 2) for (const sx of [-1, 1]) { ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(sx * 6, -34); ctx.lineTo(sx * 15, -46); ctx.lineTo(sx * 17, -30); ctx.fill(); }
  const g = ctx.createRadialGradient(-6, -26, 3, 0, -18, 22); g.addColorStop(0, shade(col, 1.15)); g.addColorStop(1, col); ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(0, -18, 18, 19, 0, 0, 7); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,.45)'; ctx.beginPath(); ctx.ellipse(0, -12, 11, 10, 0, 0, 7); ctx.fill();
  if (kind === 3) for (const sx of [-1, 1]) { ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(sx * 7, -36, 6, 0, 7); ctx.fill(); }
  ctx.fillStyle = '#15151c'; for (const sx of [-1, 1]) { ctx.beginPath(); ctx.ellipse(sx * 6, kind === 3 ? -36 : -24, 2.6, 3.4, 0, 0, 7); ctx.fill(); } ctx.fillStyle = '#fff'; for (const sx of [-1, 1]) { ctx.beginPath(); ctx.arc(sx * 6 + 1, kind === 3 ? -37.5 : -25.5, 1, 0, 7); ctx.fill(); }
  ctx.fillStyle = 'rgba(255,120,150,.6)'; for (const sx of [-1, 1]) { ctx.beginPath(); ctx.ellipse(sx * 11, -18, 3.5, 2, 0, 0, 7); ctx.fill(); }
  ctx.strokeStyle = '#15151c'; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.arc(0, -19, 3, 0.2, Math.PI - 0.2); ctx.stroke();
  ctx.restore();
}
function drawStand(ctx, cx, gy, s, t) {
  ctx.save(); ctx.translate(cx, gy); ctx.scale(s, s);
  ctx.fillStyle = 'rgba(0,0,0,.22)'; ctx.beginPath(); ctx.ellipse(0, 4, 120, 14, 0, 0, 7); ctx.fill();
  // posts
  for (const x of [-96, 88]) block(ctx, x, -170, 10, 170, '#b8844a', 3);
  // awning
  for (let i = 0; i < 8; i++) { ctx.fillStyle = i % 2 ? '#fff6e0' : '#ffcf1a'; ctx.beginPath(); const x0 = -112 + i * 28; ctx.moveTo(x0, -196); ctx.lineTo(x0 + 28, -196); ctx.lineTo(x0 + 28, -170); ctx.arc(x0 + 14, -170, 14, 0, Math.PI); ctx.fill(); }
  block(ctx, -116, -206, 232, 14, '#e0a21a', 5);
  // counter
  const wg = ctx.createLinearGradient(0, -70, 0, 0); wg.addColorStop(0, '#d9a066'); wg.addColorStop(1, '#a8703c'); ctx.fillStyle = wg; rr(ctx, -110, -74, 220, 74, 8); ctx.fill();
  ctx.strokeStyle = 'rgba(80,40,10,.25)'; ctx.lineWidth = 2; for (let i = 1; i < 4; i++) { ctx.beginPath(); ctx.moveTo(-108, -74 + i * 18); ctx.lineTo(108, -74 + i * 18); ctx.stroke(); }
  block(ctx, -118, -84, 236, 14, '#f4efe4', 5);
  // sign
  block(ctx, -70, -58, 140, 40, '#fff6d8', 8); text(ctx, 'LEMONADE', 0, -44, 18, '#e0a21a'); text(ctx, '$' + S.rec.price.toFixed(2), 0, -26, 15, '#3fae4f');
  // pitcher
  ctx.fillStyle = 'rgba(200,240,255,.55)'; rr(ctx, -84, -128, 34, 44, 8); ctx.fill(); const lv = S.pitcher > 0 || S.phase !== 'sell' ? 0.7 : 0.1; ctx.fillStyle = '#ffe56a'; rr(ctx, -82, -86 - 38 * lv, 30, 38 * lv, 6); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,.8)'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(-46, -108, 10, -1.2, 1.2); ctx.stroke(); for (let i = 0; i < 3; i++) { ctx.fillStyle = '#e0faff'; ctx.fillRect(-78 + i * 9, -110 + Math.sin(t * 2 + i) * 2, 7, 7); }
  // lemons pile + cups
  for (let i = 0; i < Math.min(7, Math.ceil(S.inv.lemons / 4)); i++) { ctx.fillStyle = '#ffd23f'; ctx.beginPath(); ctx.ellipse(10 + (i % 4) * 14 + (i > 3 ? 7 : 0), -92 - (i > 3 ? 11 : 0), 8, 6, 0, 0, 7); ctx.fill(); ctx.fillStyle = 'rgba(255,255,255,.5)'; ctx.beginPath(); ctx.arc(7 + (i % 4) * 14 + (i > 3 ? 7 : 0), -95 - (i > 3 ? 11 : 0), 2, 0, 7); ctx.fill(); }
  for (let i = 0; i < Math.min(5, Math.ceil(S.inv.cups / 6)); i++) { ctx.fillStyle = '#ff7a7a'; ctx.beginPath(); ctx.moveTo(70, -86 - i * 5); ctx.lineTo(88, -86 - i * 5); ctx.lineTo(86, -100 - i * 5); ctx.lineTo(72, -100 - i * 5); ctx.fill(); }
  // vendor critter behind the counter
  critter(ctx, -10, -84, 1.3, '#ffd27a', 1, t * 0.3, false);
  ctx.restore();
}
function layout(G) { const r = U ? U.dockRect() : { side: 0, bottom: 0 }; return { w: G.W - r.side, gy: Math.min(G.H - r.bottom - 26, 150 + (G.H - r.bottom - 150) * 0.85) }; }
game2d({
  id: ID, title: 'Lemon Stand', bg: '#8fd3ff', fmt: n => '$' + n,
  howto: 'Run a lemonade stand for a 30-day season. Each morning check the forecast, buy lemons, sugar, ice and cups, tune your recipe and price, then open up. Happy customers raise your popularity — and sometimes leave a <b>tip</b>! Your <b>final cash</b> is your score.',
  keys: '[Q] [E] / [Tab] switch tab · [↑] [↓] pick row · [→] buy / + · [←] x3 / − · [Enter] row button · [Space] open stand / next day / speed',
  init(G) {
    G0 = G; S = Object.assign(fresh(), loadS(ID) || {}); U = mkUI({ css: '.b8big.open{background:#ffd23f;color:#2a1c00;box-shadow:0 5px 0 #b8901a;font-size:18px;padding:14px 26px}' });
    U.chips([['c', '#3fd65a'], ['d', '#ffd23f'], ['p', '#ff8fa8']]); tabs(); U.show(S.phase === 'prep' ? 'Supplies' : 'Today');
    bigBtn = document.createElement('button'); bigBtn.className = 'b8big open'; U.root.appendChild(bigBtn); bigBtn.onclick = () => { if (S.phase === 'prep') { if (maxCups() < 1) { U.toast('Buy supplies first \u2014 you can\u2019t pour a single cup!'); return; } openStand(); } else if (S.phase === 'report') nextDay(); else if (S.phase === 'sell') speed = speed === 1 ? 3 : speed === 3 ? 6 : 1; };
    G.onPress(k => { if (k === 'act' && !G._ent) bigBtn.click(); G._ent = false; });
    const kst = document.createElement('style'); kst.textContent = '.b8card.kbsel,.b8txt.kbsel{outline:3px solid #ffd23f;outline-offset:-1px;box-shadow:0 0 14px #ffd23f88}'; document.head.appendChild(kst);
    let row = 0; const rows = () => [...U.list.children].filter(c => c.classList.contains('b8card'));
    const mark = () => { const rs = rows(); U.list.querySelectorAll('.kbsel').forEach(c => c.classList.remove('kbsel')); if (!rs.length) return; row = Math.max(0, Math.min(rs.length - 1, row)); rs[row].classList.add('kbsel'); rs[row].scrollIntoView({ block: 'nearest' }); };
    const tabN = ['Supplies', 'Recipe', 'Stand', 'Today', 'More'];
    addEventListener('keydown', e => { if (G.state !== 'play' || e.target && /INPUT|TEXTAREA/.test(e.target.tagName)) return; const c = e.code; let hit = true;
      if (c === 'KeyQ' || c === 'KeyE' || c === 'Tab') { const i = tabN.indexOf(U.tab), d = (c === 'KeyQ' || (c === 'Tab' && e.shiftKey)) ? -1 : 1; U.show(tabN[(i + d + tabN.length) % tabN.length]); row = 0; G.fx.sfx('tap'); }
      else if (c === 'ArrowUp' || c === 'KeyW') { row--; G.fx.sfx('step'); } else if (c === 'ArrowDown' || c === 'KeyS') { row++; G.fx.sfx('step'); }
      else if (c === 'ArrowRight' || c === 'KeyD' || c === 'Enter' || c === 'NumpadEnter' || c === 'ArrowLeft' || c === 'KeyA') { const r = rows()[row]; if (r) { const b = (c === 'ArrowLeft' || c === 'KeyA') ? r.children[2] : r.lastChild; if (b && b.style.display !== 'none' && !b.disabled) { b.click(); G.fx.sfx('select'); } else G.fx.sfx('hurt'); } if (c === 'Enter' || c === 'NumpadEnter') G._ent = true; }
      else hit = false;
      if (hit) { e.preventDefault(); if (c !== 'Enter' && c !== 'NumpadEnter') e.stopImmediatePropagation(); requestAnimationFrame(mark); } }, true);
    new MutationObserver(() => { if (DESK) requestAnimationFrame(mark); }).observe(U.list, { childList: true });
    G.onTap(() => { if (S.phase === 'sell') speed = speed === 1 ? 3 : speed === 3 ? 6 : 1; });
    addEventListener('pagehide', () => save()); document.addEventListener('visibilitychange', () => { if (document.hidden) save(); });
    setInterval(() => { if (G.state === 'play') U.refresh(); }, 250);
    for (let i = 0; i < 60; i++) rainP.push({ x: Math.random(), y: Math.random(), v: rand(0.6, 1) });
  },
  start(G) {
    S = Object.assign(fresh(), loadS(ID) || {}); if (S.phase === 'done') { S = fresh(); }
    if (S.phase === 'sell') { if (S.rep) endDay(); else S.phase = 'prep'; } // an interrupted day closes with what was sold
    walkers = []; speed = 1; save(); U.show(S.phase === 'report' ? 'Today' : 'Supplies');
    window.__dbg = { get s() { return JSON.parse(JSON.stringify(S)); }, openStand, nextDay, endDay, tick(sec) { for (let k = 0; k < sec * 30; k++) sim(G, 1 / 30); }, maxCups };
  },
  update(G, dt) { for (let i = 0; i < speed; i++) sim(G, dt); saveT += dt; if (saveT > 4) { saveT = 0; save(); }
    U.chip('c', '$' + S.cash.toFixed(2)); U.chip('d', 'Day ' + S.day + '/' + DAYS + ' \u00b7 ' + (S.phase === 'prep' ? 'Forecast ' + WX[S.wx.f][0] : WX[S.wx.a][0]) + ' ' + S.wx.temp + '\u00b0'); U.chip('p', 'Popularity ' + Math.round(S.pop));
    G.setScore(Math.round(S.cash), '$' + S.cash.toFixed(2));
    bigBtn.textContent = S.phase === 'prep' ? 'Open the stand!' : S.phase === 'report' ? (S.day >= DAYS ? 'Finish season' : 'Next day \u25b6') : 'Speed x' + speed;
    const r = U.dockRect(); bigBtn.style.left = ((G.W - r.side) / 2) + 'px'; bigBtn.style.transform = 'translateX(-50%)'; bigBtn.style.top = (G.H - r.bottom - 64) + 'px'; bigBtn.style.display = S.phase === 'sell' ? 'none' : '';
  },
  draw(G, ctx, t) {
    if (!S) return; const w = WX[S.phase === 'prep' ? S.wx.f : S.wx.a], L = layout(G), gy = L.gy, sc = Math.min(1.25, L.w / 330, (gy - 120) / 230);
    const prog = S.phase === 'sell' ? dayT / DAYLEN : S.phase === 'report' ? 1 : 0;
    const sky = ctx.createLinearGradient(0, 0, 0, gy); sky.addColorStop(0, shade(w[2], 0.85 + 0.15 * Math.sin(prog * Math.PI))); sky.addColorStop(1, prog > 0.9 ? '#ffb38a' : '#eaf6ff'); ctx.fillStyle = sky; ctx.fillRect(0, 0, G.W, G.H);
    if (S.wx.a <= 1 || S.phase === 'prep' && S.wx.f <= 1) { const sx = L.w * (0.15 + prog * 0.7), sy = 120 + Math.sin(prog * Math.PI) * -30 + 30; ctx.fillStyle = 'rgba(255,230,120,.3)'; ctx.beginPath(); ctx.arc(sx, sy, 46 + Math.sin(t * 2) * 4, 0, 7); ctx.fill(); ctx.fillStyle = w[0] === 'Hot' ? '#ffb000' : '#ffe14a'; ctx.beginPath(); ctx.arc(sx, sy, 30, 0, 7); ctx.fill(); }
    const nCl = w[0] === 'Sunny' ? 2 : w[0] === 'Hot' ? 1 : 6; for (let i = 0; i < nCl; i++) { const cx = ((i * 197 + t * 8) % (L.w + 200)) - 100, cy = 110 + (i % 3) * 26; ctx.fillStyle = w[0] === 'Rainy' ? 'rgba(120,130,150,.9)' : 'rgba(255,255,255,.9)'; ctx.beginPath(); ctx.arc(cx, cy, 20, 0, 7); ctx.arc(cx + 24, cy - 8, 26, 0, 7); ctx.arc(cx + 50, cy, 19, 0, 7); ctx.fill(); }
    if (w[0] === 'Sunny' || w[0] === 'Hot') { const sx = L.w * (0.15 + prog * 0.7), sy = 120 + Math.sin(prog * Math.PI) * -30 + 30; ctx.save(); ctx.translate(sx, sy); ctx.rotate(t * 0.15); ctx.fillStyle = 'rgba(255,240,170,.16)'; for (let i = 0; i < 10; i++) { ctx.rotate(Math.PI / 5); ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(260, -26); ctx.lineTo(260, 26); ctx.fill(); } ctx.restore(); }
    // houses behind
    for (let i = 0; i < 7; i++) { const hx = i * 120 - 40, hh = 70 + (i * 37) % 50; block(ctx, hx, gy - 60 - hh, 90, hh + 20, ['#ffd8a8', '#b7c4e8', '#ffb3d1', '#c9f0c0'][i % 4], 6); ctx.fillStyle = ['#e0533a', '#3d5bd6', '#ff4f9a', '#3fae4f'][i % 4]; ctx.beginPath(); ctx.moveTo(hx - 6, gy - 58 - hh); ctx.lineTo(hx + 45, gy - 92 - hh); ctx.lineTo(hx + 96, gy - 58 - hh); ctx.fill(); ctx.fillStyle = '#2c3f7a'; ctx.fillRect(hx + 18, gy - 40 - hh, 18, 16); ctx.fillRect(hx + 54, gy - 40 - hh, 18, 16); }
    ctx.fillStyle = '#5cc85a'; ctx.fillRect(0, gy - 40, G.W, 40); ctx.fillStyle = '#c9ccd8'; ctx.fillRect(0, gy - 6, G.W, G.H); ctx.fillStyle = '#b0b4c4'; for (let x = 0; x < G.W; x += 46) ctx.fillRect(x, gy - 6, 3, 60);
    for (let i = 0; i < 4; i++) { const tx = 30 + i * L.w / 3.4; ctx.fillStyle = '#7a4b2a'; ctx.fillRect(tx - 4, gy - 76, 8, 40); ctx.fillStyle = '#3fae4f'; ctx.beginPath(); ctx.arc(tx, gy - 86, 24, 0, 7); ctx.arc(tx - 16, gy - 74, 16, 0, 7); ctx.arc(tx + 16, gy - 74, 16, 0, 7); ctx.fill(); }
    drawStand(ctx, L.w / 2, gy, sc, t);
    walkers.forEach(wk => { critter(ctx, wk.x, gy + 26, wk.sz * Math.max(0.8, sc), wk.col, wk.kind, t + wk.ph, wk.st === 'walk' || wk.st === 'leave'); if (wk.bub) { const by = gy - 40 * wk.sz * sc - 20; ctx.fillStyle = 'rgba(255,255,255,.95)'; rr(ctx, wk.x - 44, by - 13, 88, 24, 10); ctx.fill(); text(ctx, wk.bub, wk.x, by - 1, 11, wk.good ? '#2a8a3a' : '#c0392b'); } });
    if (S.wx.a === 3 && S.phase !== 'prep' || S.phase === 'prep' && S.wx.f === 3) { ctx.strokeStyle = 'rgba(200,220,255,.6)'; ctx.lineWidth = 1.5; rainP.forEach(p => { const x = p.x * G.W, y = ((p.y + t * p.v) % 1) * G.H; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - 3, y + 12); ctx.stroke(); }); }
    for (const p of parts) { ctx.globalAlpha = Math.min(1, p.life * 2); text(ctx, p.s, p.x, p.y, 15, p.c); } ctx.globalAlpha = 1;
    if (S.phase === 'sell') { ctx.fillStyle = 'rgba(10,16,40,.55)'; rr(ctx, 14, gy - 268 * sc - 30, L.w - 28, 10, 5); ctx.fill(); ctx.fillStyle = '#ffd23f'; rr(ctx, 14, gy - 268 * sc - 30, (L.w - 28) * prog, 10, 5); ctx.fill(); }
  },
});
function sim(G, dt) {
  for (const p of parts) { p.y -= 40 * dt; p.life -= dt; } parts = parts.filter(p => p.life > 0);
  if (S.phase !== 'sell') { walkers.forEach(w => w.x += w.dir * 60 * dt); walkers = walkers.filter(w => w.x > -60 && w.x < G.W + 60); return; }
  dayT += dt; const L = layout(G), cx = L.w / 2;
  spawnT -= dt; if (S.togo > 0 && dayT < DAYLEN - 3) { if (spawnT <= 0) { spawnT = (DAYLEN - 4) / Math.max(1, crowd()) * rand(0.5, 1.5); spawnWalker(); S.togo--; } }
  walkers.forEach(w => {
    if (w.st === 'walk') { w.x += w.dir * 70 * dt; if (Math.abs(w.x - cx) < 20 && !w.done) { w.done = 1; if (w.want) { w.st = 'buy'; w.t = 0.9; } else { const fb = S.rec.price - fairPrice() > 0.3 ? 'Too pricey!' : Math.random() < 0.5 ? feedback() : 'Not thirsty'; w.bub = fb; w.good = false; S.rep.passed++; if (fb !== 'Not thirsty') S.rep.fb[fb] = (S.rep.fb[fb] || 0) + 1; setTimeout(() => w.bub = '', 1400 / speed); } } }
    else if (w.st === 'buy') { w.t -= dt; if (w.t <= 0) { const r = tryServe(w); if (r === 'ok') { const fb = feedback(); w.bub = fb; w.good = /Delicious|good/.test(fb); S.rep.fb[fb] = (S.rep.fb[fb] || 0) + 1; S.lastFb = fb; parts.push({ x: w.x, y: L.gy - 120, s: '+$' + S.rec.price.toFixed(2), c: '#2a8a3a', life: 1 }); G.fx.sfx('coin');
          if (w.good && Math.random() < 0.25) { const tip = 0.25; S.cash += tip; S.rep.rev += tip; S.rep.tips = (S.rep.tips || 0) + tip; parts.push({ x: w.x + 30, y: L.gy - 150, s: 'TIP +$0.25', c: '#e0a21a', life: 1.2 }); G.fx.sfx('combo'); G.fx.burst(w.x, L.gy - 120, '#ffd23f', 8); } } else { w.bub = 'Sold out?!'; w.good = false; G.fx.sfx('hurt'); } w.st = 'leave'; setTimeout(() => w.bub = '', 1500 / speed); } }
    else if (w.st === 'leave') w.x += w.dir * 80 * dt;
  });
  walkers = walkers.filter(w => w.x > -60 && w.x < G.W + 60);
  if (dayT >= DAYLEN && !walkers.some(w => w.st === 'buy')) endDay();
}
