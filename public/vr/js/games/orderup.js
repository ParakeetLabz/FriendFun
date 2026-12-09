// Order Up — time-management cafe: tap ingredients in the right order to fill critter orders before they run out of patience.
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
const ID = 'orderup';
const ING = [['cup', 'Cup', '#f4efe4'], ['coffee', 'Coffee', '#6a3a1e'], ['milk', 'Milk', '#ffffff'], ['choco', 'Choco', '#8a4a2a'], ['foam', 'Foam', '#fff6e0'], ['cone', 'Cone', '#e0a050'], ['scoop', 'Scoop', '#ff9ec0'], ['cherry', 'Cherry', '#e8283c']];
const REC = [['Coffee', [0, 1], 1], ['Ice Cream', [5, 6], 1], ['Cocoa', [0, 3, 2], 2], ['Latte', [0, 1, 2, 4], 3], ['Cherry Cone', [5, 6, 7], 4], ['Mocha', [0, 1, 3, 4], 5], ['Sundae', [5, 6, 3, 7], 6], ['Double Scoop', [5, 6, 6, 7], 7], ['Choco Foam', [0, 3, 4], 8], ['Grand Latte', [0, 1, 1, 2, 4], 10]];
let pickCur = -1, ingCur = 0, hintT = 0, goldN = 0, S, U, G0, run, parts = [], btns = [], seatsX = [], picking = true, lvlBtns = [], shake = 0, banner = null;
const fresh = () => ({ unlocked: 1, bestLevel: 0, served: 0, coinsAll: 0, t: Date.now() });
const save = () => { S.t = Date.now(); saveS(ID, S); };
const recipesFor = L => REC.filter(r => r[2] <= L);
const ingFor = L => { const s = new Set(); recipesFor(L).forEach(r => r[1].forEach(i => s.add(i))); return [...s].sort((a, b) => a - b); };
const seatsFor = L => L >= 6 ? 4 : 3;
function newRun(L) { run = { L, coins: 0, hearts: 3, served: 0, need: 5 + L * 2, tray: [], cust: Array(4).fill(null), spawnT: 0.8, combo: 0, missT: 0 }; picking = false; ingCur = 0; G0.fx.sfx('select'); banner = { t: 2, s: 'Level ' + L, sub: recipesFor(L).map(r => r[0]).join(' \u00b7 ') }; G0.setScore(0); }
const patienceFor = L => Math.max(10, 24 - L * 1.2);
function spawn() { const free = []; for (let i = 0; i < seatsFor(run.L); i++) if (!run.cust[i]) free.push(i); if (!free.length) return; const rs = recipesFor(run.L); const r = Math.random() < 0.45 ? rs[rs.length - 1] : pick(rs);
  const i = pick(free), P = patienceFor(run.L) + r[1].length * 1.5; run.cust[i] = { gold: ++goldN % 8 === 0, r, pat: P, P, col: pick(['#ff8fa8', '#8fd3ff', '#ffd27a', '#b49cff', '#9be15d', '#ffa96b', '#7ae0c8']), kind: randi(0, 3), enter: 0, leave: 0, happy: 0 }; }
function addIng(i) {
  if (picking || !run || run.over) return; if (!ingFor(run.L).includes(i)) return;
  run.tray.push(i); const tr = run.tray; G0.fx.sfx('tap');
  const waiting = run.cust.map((c, k) => [c, k]).filter(([c]) => c && !c.leave);
  const match = waiting.filter(([c]) => c.r[1].length === tr.length && c.r[1].every((v, j) => v === tr[j])).sort((a, b) => a[0].pat - b[0].pat)[0];
  if (match) { serve(match[1]); return; }
  if (!waiting.some(([c]) => tr.every((v, j) => c.r[1][j] === v))) { shake = 0.3; run.combo = 0; run.tray = []; U.toast('Oops \u2014 nobody ordered that!', 1200); burstAt(G0.W / 2, trayY(), '#ff6a6a'); G0.fx.sfx('hurt'); G0.fx.buzz(40); }
}
function serve(k) {
  const c = run.cust[k], base = c.r[1].length * 5, tip = Math.round(c.pat / c.P * 6); run.combo++; const mult = 1 + Math.min(4, Math.floor(run.combo / 3)) * 0.5; const v = Math.round((base + tip) * mult) * (c.gold ? 2 : 1);
  run.coins += v; run.served++; S.served++; S.coinsAll += v; c.leave = 1; c.happy = 1; run.tray = []; G0.setScore(run.coins);
  const x = seatsX[k] || G0.W / 2; U.pop(x, 170, (c.gold ? 'GOLDEN ' : '') + '+' + v + (mult > 1 ? ' x' + mult : ''), '#ffd23f', c.gold ? 22 : 18); burstAt(x, 200, '#ffd23f'); G0.fx.sfx(c.gold ? 'power' : run.combo >= 3 ? 'combo' : 'coin'); if (run.combo >= 3) G0.fx.combo(run.combo); G0.fx.burst(x, 200, c.gold ? '#ffd23f' : '#ff8fa8', c.gold ? 24 : 10);
  if (run.served >= run.need) { const L = run.L + 1; S.unlocked = Math.max(S.unlocked, L); S.bestLevel = Math.max(S.bestLevel, run.L); save(); run.coins += run.L * 20; G0.setScore(run.coins); run.L = L; run.served = 0; run.need = 5 + L * 2; run.hearts = Math.min(3, run.hearts + 1); run.cust = run.cust.map(c => c && Object.assign(c, { leave: 1, happy: 1 })); banner = { t: 2.2, s: 'Level ' + (L - 1) + ' clear! +' + (L - 1) * 20, sub: 'Next: level ' + L + (REC.find(r => r[2] === L) ? ' \u00b7 new: ' + REC.filter(r => r[2] === L).map(r => r[0]).join(', ') : '') }; run.spawnT = 2.5; G0.fx.sfx('power'); G0.fx.flash('#ffd23f', 0.2); }
}
// hint: next ingredient for the most impatient order the tray can still become
function nextIng() { if (!run) return null; const tr = run.tray, w = run.cust.filter(c => c && !c.leave && c.r[1].length > tr.length && tr.every((v, j) => c.r[1][j] === v)).sort((a, b) => a.pat - b.pat)[0]; return w ? w.r[1][tr.length] : null; }
function hint() { if (!run || picking) return; const id = nextIng(); if (id == null) { U.toast(run.tray.length ? 'No order starts like that \u2014 press X to toss' : 'Waiting for orders\u2026', 1200); return; } hintT = 1.6; const k = btns.findIndex(b => b.id === id); if (k >= 0) ingCur = k; G0.fx.sfx('select'); }
function burstAt(x, y, c) { for (let k = 0; k < 14; k++) { const a = Math.random() * 6.28, v = 60 + Math.random() * 160; parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 80, life: 0.7, c }); } }
const trayY = () => G0.H - panelH() - 70;
const panelH = () => Math.min(250, G0.H * 0.3);
// ---------- drawing ----------
function drawIng(ctx, i, x, y, s) {
  ctx.save(); ctx.translate(x, y); ctx.scale(s / 40, s / 40);
  const k = ING[i][0];
  if (k === 'cup') { ctx.fillStyle = '#f4efe4'; rr(ctx, -14, -12, 26, 28, 6); ctx.fill(); ctx.strokeStyle = '#f4efe4'; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(13, 2, 7, -1.3, 1.3); ctx.stroke(); ctx.fillStyle = '#ff7a1a'; ctx.fillRect(-14, -2, 26, 5); }
  if (k === 'coffee') { ctx.fillStyle = '#6a3a1e'; ctx.beginPath(); ctx.moveTo(0, -18); ctx.quadraticCurveTo(16, 2, 0, 16); ctx.quadraticCurveTo(-16, 2, 0, -18); ctx.fill(); ctx.fillStyle = 'rgba(255,255,255,.35)'; ctx.beginPath(); ctx.ellipse(-4, 2, 3, 6, 0, 0, 7); ctx.fill(); }
  if (k === 'milk') { ctx.fillStyle = '#ffffff'; rr(ctx, -11, -10, 22, 26, 3); ctx.fill(); ctx.fillStyle = '#3d7bff'; ctx.beginPath(); ctx.moveTo(-11, -10); ctx.lineTo(0, -19); ctx.lineTo(11, -10); ctx.fill(); ctx.fillRect(-11, 2, 22, 6); }
  if (k === 'choco') { ctx.fillStyle = '#8a4a2a'; rr(ctx, -15, -12, 30, 24, 4); ctx.fill(); ctx.strokeStyle = '#5a2a12'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(0, -12); ctx.lineTo(0, 12); ctx.moveTo(-15, 0); ctx.lineTo(15, 0); ctx.stroke(); }
  if (k === 'foam') { ctx.fillStyle = '#fff6e0'; for (const [a, b, r] of [[-8, 4, 9], [6, 4, 10], [0, -6, 10], [-2, 8, 8]]) { ctx.beginPath(); ctx.arc(a, b, r, 0, 7); ctx.fill(); } }
  if (k === 'cone') { ctx.fillStyle = '#e0a050'; ctx.beginPath(); ctx.moveTo(-13, -12); ctx.lineTo(13, -12); ctx.lineTo(0, 18); ctx.fill(); ctx.strokeStyle = '#b07028'; ctx.lineWidth = 1.5; for (let j = -2; j <= 2; j++) { ctx.beginPath(); ctx.moveTo(j * 6 - 4, -12); ctx.lineTo(j * 3, 8); ctx.stroke(); } }
  if (k === 'scoop') { ctx.fillStyle = '#ff9ec0'; ctx.beginPath(); ctx.arc(0, 0, 14, 0, 7); ctx.fill(); ctx.fillStyle = 'rgba(255,255,255,.5)'; ctx.beginPath(); ctx.arc(-5, -5, 4, 0, 7); ctx.fill(); }
  if (k === 'cherry') { ctx.strokeStyle = '#3fae4f'; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.moveTo(0, -4); ctx.quadraticCurveTo(2, -16, 10, -18); ctx.stroke(); ctx.fillStyle = '#e8283c'; ctx.beginPath(); ctx.arc(-1, 4, 10, 0, 7); ctx.fill(); ctx.fillStyle = 'rgba(255,255,255,.55)'; ctx.beginPath(); ctx.arc(-4, 1, 3, 0, 7); ctx.fill(); }
  ctx.restore();
}
function drawItem(ctx, seq, x, y, s) { // assembled item, bottom at y
  if (!seq.length) return; ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
  if (seq[0] === 0) { const fill = seq.slice(1); ctx.fillStyle = 'rgba(0,0,0,.2)'; ctx.beginPath(); ctx.ellipse(0, 0, 26, 6, 0, 0, 7); ctx.fill();
    ctx.fillStyle = '#f4efe4'; rr(ctx, -22, -50, 44, 50, 9); ctx.fill(); ctx.strokeStyle = '#f4efe4'; ctx.lineWidth = 6; ctx.beginPath(); ctx.arc(22, -26, 11, -1.3, 1.3); ctx.stroke();
    let h = 0; fill.forEach(i => { const c = { 1: '#6a3a1e', 2: '#e8d8c0', 3: '#8a4a2a', 4: '#fff6e0' }[i]; const lh = i === 4 ? 9 : 11; ctx.fillStyle = c; ctx.fillRect(-18, -8 - h - lh, 36, lh); h += lh; });
    if (fill.includes(4)) { ctx.fillStyle = '#fff6e0'; for (let j = -2; j <= 2; j++) { ctx.beginPath(); ctx.arc(j * 8, -10 - h, 7, 0, 7); ctx.fill(); } }
    ctx.fillStyle = '#ff7a1a'; ctx.fillRect(-22, -6, 44, 4);
  } else if (seq[0] === 5) { ctx.fillStyle = '#e0a050'; ctx.beginPath(); ctx.moveTo(-18, -34); ctx.lineTo(18, -34); ctx.lineTo(0, 6); ctx.fill(); ctx.strokeStyle = '#b07028'; ctx.lineWidth = 1.5; for (let j = -2; j <= 2; j++) { ctx.beginPath(); ctx.moveTo(j * 8 - 4, -34); ctx.lineTo(j * 4, -4); ctx.stroke(); }
    let h = 0; seq.slice(1).forEach(i => { if (i === 6) { ctx.fillStyle = '#ff9ec0'; ctx.beginPath(); ctx.arc(0, -42 - h, 18, 0, 7); ctx.fill(); ctx.fillStyle = 'rgba(255,255,255,.45)'; ctx.beginPath(); ctx.arc(-6, -48 - h, 5, 0, 7); ctx.fill(); h += 22; } if (i === 3) { ctx.fillStyle = '#6a2a12'; ctx.beginPath(); ctx.ellipse(0, -46 - h + 14, 17, 8, 0, Math.PI, 0); ctx.fill(); for (const d of [-10, 2, 12]) ctx.fillRect(d - 2, -46 - h + 14, 4, 9); } if (i === 7) drawIng(ctx, 7, 0, -48 - h + 6, 28); });
  }
  ctx.restore();
}
function layoutBtns(G) {
  const ids = run ? ingFor(run.L) : [], ph = panelH(), cols = ids.length <= 4 ? ids.length : 4, rows = Math.ceil(ids.length / cols) || 1, gap = 8;
  const w = Math.min(110, (G.W - 24 - gap * (cols - 1)) / cols), h = Math.min(86, (ph - 70 - gap * (rows - 1)) / rows), x0 = (G.W - (w * cols + gap * (cols - 1))) / 2, y0 = G.H - ph + 56;
  btns = ids.map((id, k) => ({ id, x: x0 + (k % cols) * (w + gap), y: y0 + Math.floor(k / cols) * (h + gap), w, h }));
  btns.trash = { x: G.W - 60, y: G.H - ph + 8, w: 50, h: 38 };
}
game2d({
  id: ID, title: 'Order Up', bg: '#3a2a4a',
  keys: '[←] [→] [↑] [↓] pick ingredient · [Space] add · [1] - [8] add directly · [H] hint · [X] toss tray', howto: 'Critters order drinks and treats. Tap ingredients <b>in order</b> (or keys <b>1\u20138</b>) to build each order \u2014 it\u2019s served the moment it matches. Wrong order? The tray is tossed. Don\u2019t let 3 customers walk out! Sparkly golden critters pay double. Stuck? <b>H</b> lights the next ingredient for the most impatient order.',
  init(G) {
    G0 = G; S = Object.assign(fresh(), loadS(ID) || {}); U = mkUI({ noDock: true }); U.chips([['h', '#ff4f6a'], ['l', '#ffd23f'], ['c', '#3fd65a']]);
    G.onDown((x, y) => {
      if (picking) { const b = lvlBtns.find(b => x > b.x && x < b.x + b.w && y > b.y && y < b.y + b.h); if (b) { if (b.reset) U.confirm('reset', () => { S = fresh(); save(); U.toast('Progress reset'); }); else newRun(b.L); } return; }
      const t = btns.trash; if (t && x > t.x && x < t.x + t.w && y > t.y && y < t.y + t.h) { run.tray = []; G.fx.sfx('dash'); return; }
      const b = btns.find(b => x > b.x && x < b.x + b.w && y > b.y && y < b.y + b.h); if (b) { b.press = 0.15; addIng(b.id); }
    });
    G.onPress(k => {
      if (picking) { const n = lvlBtns.length; if (!n) { if (k === 'act') newRun(Math.min(S.unlocked, 99)); return; } if (pickCur < 0 || pickCur >= n) pickCur = Math.max(0, n - 2); const cols = Math.min(5, Math.floor((G.W - 20) / 70));
        if (k === 'left') pickCur = Math.max(0, pickCur - 1); else if (k === 'right') pickCur = Math.min(n - 1, pickCur + 1); else if (k === 'up') pickCur = Math.max(0, pickCur - cols); else if (k === 'down') pickCur = Math.min(n - 1, pickCur + cols);
        else if (k === 'act') { const b = lvlBtns[pickCur]; if (b.reset) U.confirm('reset', () => { S = fresh(); save(); U.toast('Progress reset'); }); else newRun(b.L); return; } else return; G.fx.sfx('step'); return; }
      if (!run || !btns.length) return; const n = btns.length, cols = n <= 4 ? n : 4; ingCur = Math.min(ingCur, n - 1);
      if (k === 'left') ingCur = (ingCur + n - 1) % n; else if (k === 'right') ingCur = (ingCur + 1) % n; else if (k === 'up') ingCur = Math.max(0, ingCur - cols); else if (k === 'down') ingCur = Math.min(n - 1, ingCur + cols);
      else if (k === 'act') { const b = btns[ingCur]; b.press = 0.15; addIng(b.id); return; } else if (k === 'use' || k === 'alt') { hint(); return; } else return; G.fx.sfx('step');
    });
    G.onKey = null;
    addEventListener('keydown', e => { if (G.state !== 'play' || picking) return; if (/^Digit[1-8]$/.test(e.code)) { const ids = ingFor(run.L), i = +e.code.slice(5) - 1; if (ids[i] != null) { const b = btns.find(b => b.id === ids[i]); if (b) b.press = 0.15; addIng(ids[i]); } } if (e.code === 'Backspace' || e.code === 'KeyX') { if (run.tray.length) G.fx.sfx('dash'); run.tray = []; } if (e.code === 'KeyH') hint(); });
    addEventListener('pagehide', () => save());
  },
  start(G) { S = Object.assign(fresh(), loadS(ID) || {}); picking = true; pickCur = -1; ingCur = 0; hintT = 0; run = null; parts = []; banner = null;
    window.__dbg = { get run() { return run && { L: run.L, coins: run.coins, hearts: run.hearts, served: run.served, tray: run.tray.slice(), cust: run.cust.map(c => c && !c.leave ? c.r[1].join('') : null) }; }, get picking() { return picking; }, addIng, newRun, get S() { return S; }, btns: () => btns, lvl: () => lvlBtns, ingFor, tick(s) { for (let k = 0; k < s * 30; k++) sim(G, 1 / 30); } }; },
  update(G, dt) { sim(G, dt); U.chip('h', run ? '\u2665'.repeat(run.hearts) + '\u2661'.repeat(3 - run.hearts) : 'Pick a level'); U.chip('l', run ? 'Level ' + run.L + ' \u00b7 ' + run.served + '/' + run.need : 'Best level ' + S.bestLevel); U.chip('c', run ? run.coins + ' coins' + (run.combo >= 3 ? ' \u00b7 combo x' + (1 + Math.min(4, Math.floor(run.combo / 3)) * 0.5) : '') : S.served + ' served'); },
  draw(G, ctx, t) {
    // cafe backdrop
    const g = ctx.createLinearGradient(0, 0, 0, G.H); g.addColorStop(0, '#ffcf9e'); g.addColorStop(0.55, '#f4a978'); g.addColorStop(1, '#3a2a4a'); ctx.fillStyle = g; ctx.fillRect(0, 0, G.W, G.H);
    for (let x = 0; x < G.W; x += 36) { ctx.fillStyle = 'rgba(255,255,255,.08)'; ctx.fillRect(x, 0, 18, G.H * 0.5); }
    for (let i = 0; i < 3; i++) { const sx = G.W * (0.18 + i * 0.32); block(ctx, sx - 50, 104, 100, 10, '#a8703c', 3); for (let j = 0; j < 4; j++) { const jx = sx - 40 + j * 24; block(ctx, jx, 82, 18, 22, ['#ff7a7a', '#7ad7ff', '#ffd23f', '#9be15d'][(i + j) % 4], 4); } }
    const lamp = (x) => { ctx.strokeStyle = '#3a2a2a'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, 50); ctx.stroke(); ctx.fillStyle = '#ffd23f'; ctx.beginPath(); ctx.moveTo(x - 16, 64); ctx.lineTo(x + 16, 64); ctx.lineTo(x + 8, 48); ctx.lineTo(x - 8, 48); ctx.fill(); ctx.fillStyle = 'rgba(255,240,170,.18)'; ctx.beginPath(); ctx.moveTo(x - 16, 64); ctx.lineTo(x + 16, 64); ctx.lineTo(x + 70, 260); ctx.lineTo(x - 70, 260); ctx.fill(); };
    lamp(G.W * 0.25); lamp(G.W * 0.75);
    const counterY = G.H - panelH() - 120;
    // customers
    const n = run ? seatsFor(run.L) : 3; seatsX = []; for (let i = 0; i < n; i++) seatsX.push(G.W * (i + 0.5) / n);
    if (run) run.cust.forEach((c, i) => { if (!c || i >= n) return; const x = seatsX[i] + (c.leave ? c.leave * 220 * (i < n / 2 ? -1 : 1) : 0), y = counterY - 6 + (1 - Math.min(1, c.enter)) * 40, s = Math.min(2.1, G.W / n / 80, (G.H - panelH() - 300) / 70);
      ctx.globalAlpha = c.leave ? Math.max(0, 1 - c.leave) : Math.min(1, c.enter * 2); if (c.gold) { const gg = ctx.createRadialGradient(x, y - 30 * s, 4, x, y - 30 * s, 60 * s); gg.addColorStop(0, 'rgba(255,220,80,.55)'); gg.addColorStop(1, 'rgba(255,220,80,0)'); ctx.fillStyle = gg; ctx.beginPath(); ctx.arc(x, y - 30 * s, 60 * s, 0, 6.29); ctx.fill(); } critter(ctx, x, y, s, c.col, c.kind, t + i, !!c.leave);
      if (c.gold) for (let q = 0; q < 4; q++) { const a = t * 2 + q * 1.57, sx = x + Math.cos(a) * 38 * s, sy = y - 34 * s + Math.sin(a) * 22 * s; ctx.fillStyle = '#fff6b0'; ctx.beginPath(); ctx.moveTo(sx, sy - 5); ctx.lineTo(sx + 2, sy); ctx.lineTo(sx, sy + 5); ctx.lineTo(sx - 2, sy); ctx.fill(); }
      if (!c.leave) { // order bubble
        const bw = Math.min(G.W / n - 8, 26 * c.r[1].length + 24), bx = x - bw / 2, by = y - 64 * s - 74; ctx.fillStyle = 'rgba(255,255,255,.96)'; rr(ctx, bx, by, bw, 58, 12); ctx.fill(); ctx.beginPath(); ctx.moveTo(x - 6, by + 58); ctx.lineTo(x, by + 68); ctx.lineTo(x + 6, by + 58); ctx.fill();
        const sz = Math.min(24, (bw - 16) / c.r[1].length); c.r[1].forEach((ii, j) => { const done = run.tray.length > j && run.tray.every((v, q) => c.r[1][q] === v); ctx.globalAlpha = done ? 0.35 : 1; drawIng(ctx, ii, bx + 8 + sz / 2 + j * sz, by + 22, sz * 0.95); ctx.globalAlpha = 1; });
        text(ctx, c.r[0], x, by + 46, 10.5, '#5a3a2a'); const f = c.pat / c.P; ctx.fillStyle = '#ddd'; rr(ctx, bx + 6, by + 52, bw - 12, 4, 2); ctx.fill(); ctx.fillStyle = f > 0.5 ? '#3fd65a' : f > 0.25 ? '#ffb000' : '#ff4f4f'; rr(ctx, bx + 6, by + 52, (bw - 12) * f, 4, 2); ctx.fill();
        if (f < 0.25) { ctx.fillStyle = '#ff4f4f'; text(ctx, '!', x + 22 * s, y - 50 * s, 18 + Math.sin(t * 12) * 3, '#ff4f4f'); }
      }
      ctx.globalAlpha = 1; });
    // counter
    const cg = ctx.createLinearGradient(0, counterY, 0, counterY + 60); cg.addColorStop(0, '#c0784a'); cg.addColorStop(1, '#7a4428'); ctx.fillStyle = cg; ctx.fillRect(0, counterY, G.W, G.H - counterY);
    block(ctx, -10, counterY - 10, G.W + 20, 22, '#f4efe4', 8);
    // tray
    ctx.save(); if (shake) ctx.translate(Math.sin(t * 80) * 8 * shake / 0.3, 0); const ty = trayY(); ctx.fillStyle = 'rgba(0,0,0,.25)'; ctx.beginPath(); ctx.ellipse(G.W / 2, ty + 4, 70, 12, 0, 0, 7); ctx.fill(); block(ctx, G.W / 2 - 70, ty - 8, 140, 14, '#5a6aa8', 6);
    if (run) drawItem(ctx, run.tray, G.W / 2, ty - 6, 1.1); ctx.restore();
    // panel
    const ph = panelH(), py = G.H - ph; ctx.fillStyle = '#1a2350'; rr(ctx, 0, py, G.W, ph + 20, 18); ctx.fill(); ctx.fillStyle = '#34407a'; ctx.fillRect(0, py, G.W, 2);
    if (run && !picking) { layoutBtns(G); text(ctx, run.tray.length ? 'Building: ' + run.tray.map(i => ING[i][1]).join(' \u2192 ') : 'Tap ingredients in order', 16, py + 26, 13, '#a3add2', 'left', 700);
      const tb = btns.trash; block(ctx, tb.x, tb.y, tb.w, tb.h, '#ff4f6a', 8); text(ctx, 'Toss', tb.x + tb.w / 2, tb.y + tb.h / 2 - 2, 12, '#fff');
      const hid = hintT > 0 ? nextIng() : null; btns.forEach((b, k) => { const pr = b.press > 0 ? 3 : 0; block(ctx, b.x, b.y + pr, b.w, b.h - pr, b.id === hid ? '#3f8a5a' : '#2f3b70', 12); if (k === ingCur && !('ontouchstart' in window)) { ctx.strokeStyle = '#ffd23f'; ctx.lineWidth = 3; ctx.shadowColor = '#ffd23f'; ctx.shadowBlur = 8 + Math.sin(t * 6) * 4; rr(ctx, b.x - 2, b.y - 2 + pr, b.w + 4, b.h + 4 - pr, 13); ctx.stroke(); ctx.shadowBlur = 0; } drawIng(ctx, b.id, b.x + b.w / 2, b.y + b.h * 0.42 + pr, Math.min(b.w, b.h) * 0.5); text(ctx, (k + 1) + ' ' + ING[b.id][1], b.x + b.w / 2, b.y + b.h - 12 + pr, 11, '#eef2ff'); }); }
    for (const p of parts) { ctx.globalAlpha = Math.min(1, p.life * 2); block(ctx, p.x - 4, p.y - 4, 8, 8, p.c, 2); } ctx.globalAlpha = 1;
    if (banner) { ctx.globalAlpha = Math.min(1, banner.t * 2); ctx.fillStyle = 'rgba(10,16,40,.85)'; rr(ctx, 20, 150, G.W - 40, 74, 16); ctx.fill(); text(ctx, banner.s, G.W / 2, 176, 24, '#ffd23f'); text(ctx, banner.sub, G.W / 2, 204, 12, '#eef2ff', 'center', 700); ctx.globalAlpha = 1; }
    if (G.state === 'play' && picking) drawPicker(G, ctx, t);
  },
});
function drawPicker(G, ctx, t) {
  ctx.fillStyle = 'rgba(8,12,30,.82)'; ctx.fillRect(0, 0, G.W, G.H);
  text(ctx, 'Choose a level', G.W / 2, 110, 26, '#ffd23f'); text(ctx, 'Levels unlock as you clear them \u00b7 arrows + Space to pick', G.W / 2, 138, 12, '#a3add2', 'center', 700);
  const maxL = Math.min(20, S.unlocked), cols = Math.min(5, Math.floor((G.W - 20) / 70)), w = 62; lvlBtns = [];
  for (let L = 1; L <= maxL; L++) { const k = L - 1, x = (G.W - cols * (w + 8) + 8) / 2 + (k % cols) * (w + 8), y = 160 + Math.floor(k / cols) * (w + 8); lvlBtns.push({ L, x, y, w, h: w }); block(ctx, x, y, w, w, L === maxL ? '#ff7a1a' : '#3d7bff', 12); if (k === (pickCur < 0 ? maxL - 1 : pickCur) && !('ontouchstart' in window)) { ctx.strokeStyle = '#ffd23f'; ctx.lineWidth = 3; ctx.shadowColor = '#ffd23f'; ctx.shadowBlur = 10 + Math.sin(t * 6) * 4; rr(ctx, x - 3, y - 3, w + 6, w + 6, 14); ctx.stroke(); ctx.shadowBlur = 0; } text(ctx, '' + L, x + w / 2, y + w / 2 - 6, 22, '#fff'); text(ctx, recipesFor(L).length + ' menu', x + w / 2, y + w - 13, 9.5, 'rgba(255,255,255,.85)', 'center', 700); }
  const ry = 160 + Math.ceil(maxL / cols) * (w + 8) + 16; lvlBtns.push({ reset: 1, x: G.W / 2 - 70, y: ry, w: 140, h: 40 }); block(ctx, G.W / 2 - 70, ry, 140, 40, '#5a3a5a', 10); if (pickCur === lvlBtns.length - 1 && !('ontouchstart' in window)) { ctx.strokeStyle = '#ffd23f'; ctx.lineWidth = 3; rr(ctx, G.W / 2 - 73, ry - 3, 146, 46, 12); ctx.stroke(); } text(ctx, 'Reset progress', G.W / 2, ry + 18, 13, '#ffb0c0');
  text(ctx, 'Customers served: ' + S.served + ' \u00b7 best level cleared: ' + S.bestLevel, G.W / 2, ry + 64, 12, '#a3add2', 'center', 700);
}
function sim(G, dt) {
  shake = Math.max(0, shake - dt); for (const p of parts) { p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 420 * dt; p.life -= dt; } parts = parts.filter(p => p.life > 0);
  btns.forEach(b => b.press = Math.max(0, (b.press || 0) - dt)); hintT = Math.max(0, hintT - dt);
  if (banner) { banner.t -= dt; if (banner.t <= 0) banner = null; }
  if (!run || picking) return;
  run.spawnT -= dt; const active = run.cust.filter(c => c && !c.leave).length;
  if (run.spawnT <= 0 && !banner) { spawn(); run.spawnT = Math.max(1.6, 5.2 - run.L * 0.3) * rand(0.7, 1.2) * (active === 0 ? 0.3 : 1); }
  run.cust.forEach((c, i) => { if (!c) return; c.enter += dt * 2; if (c.leave) { c.leave += dt * 1.6; if (c.leave > 1) run.cust[i] = null; return; } if (banner) return; c.pat -= dt; if (c.pat <= 0) { c.leave = 1e-3; c.happy = 0; run.hearts--; run.combo = 0; U.toast('A customer gave up!', 1200); G.fx.sfx('hurt'); G.fx.shake(0.3); G.fx.flash('#ff4f4f', 0.2); if (run.hearts <= 0) { S.bestLevel = Math.max(S.bestLevel, run.L - 1); save(); G.over(run.coins, 'Cafe closed! Level ' + run.L); } } });
}
