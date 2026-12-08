// Cube Clicker — tap the big cube, build an army of auto-producers, catch golden cubes, shatter for shards.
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
const ID = 'cubeclicker';
const PROD = [
  ['Tap Bot', 15, 0.1, '#7ad7ff', 'A tiny robot finger'], ['Cube Elf', 100, 1, '#3fd65a', 'Polishes cubes all day'], ['Pixel Press', 1100, 8, '#ffd23f', 'Stamps out pixels'],
  ['Voxel Farm', 12000, 47, '#9be15d', 'Grows cubes in rows'], ['Block Mine', 130000, 260, '#b08a5a', 'Digs raw blocks'], ['Cube Factory', 1.4e6, 1400, '#ff7a1a', 'Mass production'],
  ['Prism Bank', 2e7, 7800, '#21d4c4', 'Cubes earn interest'], ['Hex Temple', 3.3e8, 44000, '#b05cff', 'Ancient cube magic'], ['Warp Portal', 5.1e9, 2.6e5, '#ff4f9a', 'Cubes from other worlds'],
  ['Time Loom', 7.5e10, 1.6e6, '#5b8cff', 'Weaves yesterday\u2019s cubes'], ['Quantum Lab', 1e12, 1e7, '#00e5ff', 'Cubes in two places'], ['Star Forge', 1.4e13, 6.5e7, '#fff07a', 'Smelts cubes from stars'],
];
const TIER_OWN = [1, 10, 25, 50, 100], TIER_COST = [10, 60, 600, 6e4, 6e6];
const CLICK_COST = [100, 600, 8000, 9e4, 2e6, 6e7, 2e9, 8e10];
let S, U, G0, big, bigFace, orbit, orbitN = 0, gold = null, goldT = 30, frenzy = 0, squash = 0, parts = [], saveT = 0, buyN = 1, sparkle, ring;
const fresh = () => ({ cubes: 0, run: 0, life: 0, clicks: 0, own: PROD.map(() => 0), up: {}, clv: 0, shards: 0, shatters: 0, t: Date.now() });
const shardMul = () => 1 + S.shards * 0.05;
const prodMul = i => { let m = 1; for (let j = 0; j < 5; j++) if (S.up[i + '_' + j]) m *= 2; return m; };
const cpsOf = i => PROD[i][2] * S.own[i] * prodMul(i) * shardMul();
const cps = () => PROD.reduce((a, p, i) => a + cpsOf(i), 0);
const clickPow = () => (Math.pow(2, S.clv) + cps() * 0.012 * Math.max(0, S.clv - 2)) * shardMul();
const cost = (i, n = 1) => { const b = PROD[i][1], o = S.own[i]; let c = 0; for (let k = 0; k < n; k++) c += b * Math.pow(1.15, o + k); return Math.ceil(c); };
const maxBuy = i => { let n = 0, c = 0; while (n < 500) { const nc = c + PROD[i][1] * Math.pow(1.15, S.own[i] + n); if (nc > S.cubes) break; c = nc; n++; } return n; };
const shardsFor = () => Math.floor(Math.sqrt(S.run / 1e6));
const earn = v => { S.cubes += v; S.run += v; S.life += v; };
const save = () => { S.t = Date.now(); saveS(ID, S); };
function cubeIcon(col) { return icon('c' + col, g => { const c = col; g.translate(40, 44); g.fillStyle = c; g.beginPath(); g.moveTo(0, -24); g.lineTo(22, -12); g.lineTo(0, 0); g.lineTo(-22, -12); g.closePath(); g.fill(); g.fillStyle = 'rgba(0,0,0,.25)'; g.beginPath(); g.moveTo(0, 0); g.lineTo(22, -12); g.lineTo(22, 12); g.lineTo(0, 24); g.closePath(); g.fill(); g.fillStyle = 'rgba(0,0,0,.42)'; g.beginPath(); g.moveTo(0, 0); g.lineTo(-22, -12); g.lineTo(-22, 12); g.lineTo(0, 24); g.closePath(); g.fill(); g.fillStyle = c; g.globalAlpha = .55; g.beginPath(); g.moveTo(0, 0); g.lineTo(22, -12); g.lineTo(22, 12); g.lineTo(0, 24); g.closePath(); g.fill(); g.globalAlpha = 1; g.fillStyle = '#15151c'; g.fillRect(-12, -4, 5, 7); g.fillRect(-4, 0, 5, 7); }); }

function tabs() {
  U.tabFns.Shop = () => {
    const out = [{ k: 'bn', ic: { c: '#2a3566', t: 'x' + (buyN === 0 ? '∞' : buyN) }, n: 'Buy amount', d: 'Tap to switch x1 / x10 / max', b: { t: buyN === 0 ? 'Max' : 'x' + buyN, cls: 'b', fn: () => { buyN = buyN === 1 ? 10 : buyN === 10 ? 0 : 1; } } }];
    PROD.forEach((p, i) => {
      if (i > 0 && S.own[i - 1] === 0 && S.own[i] === 0 && S.life < p[1] * 0.5) { if (i === 1 || S.own[i - 2] > 0) out.push({ k: 'p' + i, ic: { c: '#2a3566', t: '?' }, n: '???', d: 'Unlocks soon', lock: true, b: { t: fmtN(p[1]), dis: true } }); return; }
      const n = buyN === 0 ? Math.max(1, maxBuy(i)) : buyN, c = cost(i, n);
      out.push({ k: 'p' + i, ic: { img: cubeIcon(p[3]) }, n: p[0], lv: S.own[i] || '', d: p[4] + ' \u00b7 ' + fmtN(p[2] * prodMul(i) * shardMul()) + '/s each', b: { t: fmtN(c), s: 'buy ' + n, dis: S.cubes < c, fn: () => buy(i, n) } });
    });
    return out;
  };
  U.tabFns.Upgrades = () => {
    const ups = [];
    if (S.clv < CLICK_COST.length) ups.push({ id: 'click', c: CLICK_COST[S.clv], n: 'Power Tap ' + (S.clv + 1), d: S.clv >= 2 ? 'Taps x2, +1.2% of /s per tap' : 'Taps give double', col: '#ff4f9a' });
    PROD.forEach((p, i) => { for (let j = 0; j < 5; j++) if (!S.up[i + '_' + j]) { if (S.own[i] >= TIER_OWN[j]) ups.push({ id: i + '_' + j, c: p[1] * TIER_COST[j], n: p[0] + ' Boost ' + (j + 1), d: p[0] + 's make twice as much', col: p[3] }); break; } });
    ups.sort((a, b) => a.c - b.c);
    const out = ups.slice(0, 14).map(u => ({ k: 'u' + u.id, ic: { img: icon('up' + u.col, g => { g.fillStyle = u.col; g.beginPath(); g.moveTo(40, 12); g.lineTo(64, 40); g.lineTo(50, 40); g.lineTo(50, 66); g.lineTo(30, 66); g.lineTo(30, 40); g.lineTo(16, 40); g.closePath(); g.fill(); g.fillStyle = 'rgba(255,255,255,.4)'; g.fillRect(32, 42, 6, 22); }) }, n: u.n, d: u.d, b: { t: fmtN(u.c), dis: S.cubes < u.c, fn: () => { if (S.cubes < u.c) return; S.cubes -= u.c; if (u.id === 'click') S.clv++; else S.up[u.id] = 1; save(); U.toast(u.n + '!'); } } }));
    if (!out.length) out.push({ k: 'none', html: 'Buy more producers to unlock new upgrades.' });
    return out;
  };
  U.tabFns.Shatter = () => {
    const s = shardsFor();
    return [{ k: 'sh-t', html: `<b>Shatter</b> resets your cubes, producers and upgrades, but turns this run into <b>Shards</b>. Each shard gives <b>+5%</b> to everything, forever.<br>You have <b>${S.shards}</b> shards (+${S.shards * 5}%). Shards from this run: <b>${s}</b> (needs 1M cubes this run).` },
      { k: 'sh-b', ic: { img: icon('shard', g => { g.fillStyle = '#7ff3ff'; g.beginPath(); g.moveTo(40, 10); g.lineTo(62, 38); g.lineTo(40, 70); g.lineTo(18, 38); g.closePath(); g.fill(); g.fillStyle = 'rgba(255,255,255,.5)'; g.beginPath(); g.moveTo(40, 10); g.lineTo(30, 38); g.lineTo(40, 70); g.closePath(); g.fill(); }, '#305a8a') }, n: 'Shatter now', d: s ? '+' + s + ' shards' : 'Not enough cubes yet', b: { t: 'Shatter', cls: 'b', dis: !s, fn: () => U.confirm('shatter', shatter) } }];
  };
  U.tabFns.More = () => moreItems(U, { scoreName: 'lifetime cubes', score: S.life, extra: `Taps: <b>${fmtN(S.clicks)}</b> \u00b7 Shatters: <b>${S.shatters}</b><br>`, end: () => { save(); bumpBest(ID, 0); G0.over(Math.floor(S.life), 'Session saved'); }, reset: () => { S = fresh(); save(); rebuildOrbit(); U.toast('Fresh start!'); U.show('Shop'); } });
  U.tabs(['Shop', 'Upgrades', 'Shatter', 'More']);
}
function buy(i, n) { const c = cost(i, n); if (S.cubes < c) { G0 && G0.fx.sfx('step'); return; } S.cubes -= c; S.own[i] += n; save(); rebuildOrbit(); squash = 0.25; if (G0) { G0.fx.sfx('coin'); G0.fx.burst(0, 3.4, 0, PROD[i][3], 12); } }
// keyboard: highlight a dock card, buy it with B
let kbI = 0, kbOn = 0, heat = 0, heatT = 0, waves = [];
const kbCards = () => U && U.list ? [...U.list.children].filter(c => c.classList.contains('b8card')) : [];
function kbMark() { const cs = kbCards(); kbI = Math.max(0, Math.min(cs.length - 1, kbI)); cs.forEach((c, i) => c.classList.toggle('b8kb', kbOn && i === kbI)); const c = cs[kbI]; if (kbOn && c) c.scrollIntoView({ block: 'nearest' }); }
function kbTab(d) { const names = ['Shop', 'Upgrades', 'Shatter', 'More'], i = names.indexOf(U.tab); U.show(names[(i + d + 4) % 4]); kbI = 0; kbOn = 1; kbMark(); G0.fx.sfx('select'); }
function kbBuy(second) { const c = kbCards()[kbI]; if (!c) return; const b = second ? c.children[2] : c.lastChild; if (b && b.style.display !== 'none') { if (b.disabled) G0.fx.sfx('step'); else b.click(); } kbMark(); }
function shatter() { const s = shardsFor(); if (!s) return; const keep = { life: S.life, clicks: S.clicks, shards: S.shards + s, shatters: S.shatters + 1 }; S = Object.assign(fresh(), keep); save(); rebuildOrbit(); U.toast('Shattered! +' + s + ' shards'); burst(new T.Vector3(0, 3, 0), 60, 0x7ff3ff); U.show('Shop'); }

// ---------- 3D ----------
const tmpM = new T.Matrix4(), tmpQ = new T.Quaternion(), tmpE = new T.Euler(), tmpV = new T.Vector3(), tmpS = new T.Vector3(), tmpC = new T.Color();
let partMesh, partGeo;
function buildScene(G) {
  const sc = G.scene;
  big = new T.Group(); sc.add(big); big.position.y = 3.4;
  const cubeMat = new T.MeshStandardMaterial({ color: 0x4f8bff, roughness: 0.35, metalness: 0.1, emissive: 0x10224a, emissiveIntensity: 0.6 });
  const body = new T.Mesh(new T.RoundedBoxGeometry(3, 3, 3, 4, 0.42), cubeMat); big.add(body); big.userData.body = body;
  const trim = new T.MeshStandardMaterial({ color: 0x9fc4ff, roughness: 0.3 });
  [[0, 1.52, 0, 2.2, 0.06, 2.2]].forEach(([x, y, z, w, h, d]) => big.add(at(new T.Mesh(new T.RoundedBoxGeometry(w, h, d, 2, 0.03), trim), x, y, z)));
  bigFace = M.face(big, 0.15, 1.52, 2.0, { brows: false }); 
  G.shade(big);
  // pedestal
  const ped = new T.Group(); sc.add(ped);
  const stone = M.mat(0x3a4680, { r: 0.7 }), stoneL = M.mat(0x5866a8, { r: 0.6 });
  ped.add(at(new T.Mesh(new T.CylinderGeometry(2.6, 3.1, 0.8, 8), stone), 0, 0.4, 0));
  ped.add(at(new T.Mesh(new T.CylinderGeometry(2.1, 2.5, 0.4, 8), stoneL), 0, 1.0, 0));
  ped.add(at(new T.Mesh(new T.CylinderGeometry(4.2, 4.6, 0.5, 10), M.mat(0x2a3466, { r: 0.8 })), 0, -0.05, 0));
  G.shade(ped);
  ring = new T.Mesh(new T.TorusGeometry(3.6, 0.07, 8, 64), new T.MeshBasicMaterial({ color: 0xffd23f, transparent: true, opacity: 0.55 })); ring.rotation.x = Math.PI / 2; ring.position.y = 3.4; sc.add(ring);
  // floating island ring + crystals
  for (let i = 0; i < 9; i++) { const a = i / 9 * Math.PI * 2, r = 11 + (i % 3) * 2; const isl = new T.Group(); isl.position.set(Math.cos(a) * r, -1 + (i % 4) * 1.6, Math.sin(a) * r - 2);
    { const cn = at(new T.Mesh(new T.ConeGeometry(1.6, 2.2, 6), M.mat(0x6b4f8a, { flat: true })), 0, -1.1, 0, isl); cn.rotation.x = Math.PI; }
    isl.add(at(new T.Mesh(new T.CylinderGeometry(1.6, 1.6, 0.35, 6), M.mat(0x47c26b, { flat: true })), 0, 0.15, 0));
    const gm = M.gem(pick([0x7ff3ff, 0xff8ad8, 0xffe066])); gm.position.y = 1; isl.add(gm); isl.userData.ph = i; sc.add(isl); (sc.userData.isl = sc.userData.isl || []).push(isl); }
  const cl = []; for (let i = 0; i < 6; i++) { const c = M.cloud({ op: 0.5 }); c.position.set(rand(-26, 26), rand(-6, 10), rand(-30, -16)); c.scale.setScalar(rand(1, 2)); sc.add(c); cl.push(c); } sc.userData.clouds = cl;
  // orbiting producer cubes
  orbit = new T.InstancedMesh(new T.RoundedBoxGeometry(0.42, 0.42, 0.42, 2, 0.08), new T.MeshStandardMaterial({ roughness: 0.4 }), 260); for (let i = 0; i < 260; i++) orbit.setColorAt(i, tmpC.set(0xffffff)); orbit.count = 0; sc.add(orbit);
  // sparkles
  const sg = new T.BufferGeometry(), sp = []; for (let i = 0; i < 160; i++) sp.push(rand(-30, 30), rand(-8, 20), rand(-30, 8)); sg.setAttribute('position', new T.Float32BufferAttribute(sp, 3));
  sparkle = new T.Points(sg, new T.PointsMaterial({ color: 0xffffff, size: 0.18, transparent: true, opacity: 0.8 })); sc.add(sparkle);
  // particle pool
  partGeo = new T.BoxGeometry(0.22, 0.22, 0.22); partMesh = new T.InstancedMesh(partGeo, new T.MeshBasicMaterial(), 200); for (let i = 0; i < 200; i++) partMesh.setColorAt(i, tmpC.set(0xffffff)); partMesh.count = 0; sc.add(partMesh);
  // golden cube
  gold = new T.Group(); const gm = new T.Mesh(new T.RoundedBoxGeometry(1.1, 1.1, 1.1, 3, 0.2), new T.MeshStandardMaterial({ color: 0xffd23f, metalness: 0.7, roughness: 0.2, emissive: 0xb07a00, emissiveIntensity: 0.7 })); gold.add(gm);
  const halo = new T.Mesh(new T.RingGeometry(0.9, 1.3, 24), new T.MeshBasicMaterial({ color: 0xfff3a0, transparent: true, opacity: 0.5, side: T.DoubleSide, blending: T.AdditiveBlending })); gold.add(halo); gold.userData.halo = halo;
  M.face(gold, 0.05, 0.56, 0.8, { cheeks: false }); gold.visible = false; sc.add(gold);
}
function rebuildOrbit() {
  let k = 0; const per = [];
  PROD.forEach((p, i) => { const n = Math.min(S.own[i], Math.ceil(40 / (1 + i * 0.3))); for (let j = 0; j < n && k < 260; j++, k++) per.push(i); });
  orbitN = k; orbit.count = k; per.forEach((i, j) => { orbit.setColorAt(j, tmpC.set(PROD[i][3])); }); orbit.userData.per = per; if (orbit.instanceColor) orbit.instanceColor.needsUpdate = true;
}
function burst(p, n, col) { for (let i = 0; i < n; i++) parts.push({ p: p.clone(), v: new T.Vector3(rand(-1, 1), rand(0.2, 1.4), rand(-1, 1)).normalize().multiplyScalar(rand(4, 9)), life: rand(0.5, 1), c: new T.Color(col).offsetHSL(rand(-0.05, 0.05), 0, rand(-0.1, 0.15)), r: rand(0, 6) }); if (parts.length > 200) parts.splice(0, parts.length - 200); }
function anim(G, dt, t) {
  const sq = Math.max(0, squash); squash = Math.max(0, squash - dt * 1.6);
  const s = 1 + Math.sin(sq * 20) * sq * 0.5; big.scale.set(1 + sq * 0.5, 1 - sq * 0.6, 1 + sq * 0.5).multiplyScalar(1);
  big.rotation.y = Math.sin(t * 0.5) * 0.35; big.position.y = 3.4 + Math.sin(t * 1.6) * 0.15 - sq * 0.6;
  big.userData.body.material.emissiveIntensity = 0.5 + (frenzy > 0 ? 0.8 + Math.sin(t * 12) * 0.3 : 0) + sq;
  ring.rotation.z = t * 0.4; ring.scale.setScalar(1 + Math.sin(t * 2) * 0.03); ring.material.color.set(frenzy > 0 ? 0xff4f9a : 0xffd23f);
  const per = orbit.userData.per || [];
  for (let j = 0; j < orbitN; j++) { const i = per[j], layer = j % 3, a = t * (0.35 + layer * 0.12) * (layer % 2 ? -1 : 1) + j * 2.399, r = 4.6 + layer * 1.25 + (i % 4) * 0.25;
    tmpV.set(Math.cos(a) * r, 3.4 + Math.sin(a * 2 + j) * 0.6 + (layer - 1) * 0.9, Math.sin(a) * r); tmpE.set(t + j, t * 0.7 + j, 0); tmpQ.setFromEuler(tmpE); tmpS.setScalar(0.8 + (i % 3) * 0.2); tmpM.compose(tmpV, tmpQ, tmpS); orbit.setMatrixAt(j, tmpM); }
  orbit.instanceMatrix.needsUpdate = true;
  const sc = G.scene; (sc.userData.isl || []).forEach(o => { o.position.y += Math.sin(t + o.userData.ph) * dt * 0.3; o.rotation.y += dt * 0.1; });
  (sc.userData.clouds || []).forEach(c => { c.position.x += dt * 0.4; if (c.position.x > 30) c.position.x = -30; });
  for (const w of waves) { w.userData.t += dt * 2.2; const k = w.userData.t; w.scale.setScalar(1 + k * 1.6); w.material.opacity = Math.max(0, 0.7 * (1 - k)); w.lookAt(G.camera.position); if (k >= 1) { G.scene.remove(w); w.geometry.dispose(); w.material.dispose(); } } waves = waves.filter(w => w.userData.t < 1);
  big.userData.body.material.color.setHSL(0.6 - Math.min(heat, 50) * 0.0035, 0.85, 0.6);
  sparkle.rotation.y = t * 0.01; sparkle.material.opacity = 0.55 + Math.sin(t * 3) * 0.25;
  let n = 0; for (const p of parts) { p.life -= dt; if (p.life <= 0) continue; p.v.y -= 14 * dt; p.p.addScaledVector(p.v, dt); p.r += dt * 5; tmpE.set(p.r, p.r, 0); tmpQ.setFromEuler(tmpE); tmpS.setScalar(Math.min(1, p.life * 2)); tmpM.compose(p.p, tmpQ, tmpS); partMesh.setMatrixAt(n, tmpM); partMesh.setColorAt(n, p.c); n++; }
  parts = parts.filter(p => p.life > 0); partMesh.count = n; partMesh.instanceMatrix.needsUpdate = true; if (partMesh.instanceColor) partMesh.instanceColor.needsUpdate = true;
  if (gold.visible) { gold.rotation.y += dt * 2; gold.rotation.x = Math.sin(t * 2) * 0.3; gold.position.y = gold.userData.y + Math.sin(t * 3) * 0.3; gold.userData.halo.lookAt(G.camera.position); gold.userData.halo.scale.setScalar(1 + Math.sin(t * 6) * 0.15); }
}
function scr(v, G) { tmpV.copy(v).project(G.camera); return [(tmpV.x + 1) / 2 * innerWidth, (1 - tmpV.y) / 2 * innerHeight]; }
function tapCube(G, x, y) {
  heat = Math.min(50, heat + 1); heatT = 0.5; const hot = 1 + heat * 0.01;
  const v = clickPow() * (frenzy > 0 ? 7 : 1) * hot; earn(v); S.clicks++;
  G.fx.sfx(heat > 30 ? 'combo' : 'tap'); if (heat >= 5) G.fx.combo(heat);
  if (heat > 0 && heat % 25 === 0) { const b = clickPow() * 10; earn(b); G.fx.sfx('power'); G.fx.flash('#7ab0ff', 0.15); U.toast('Hot hands! +' + fmtN(b)); }
  if (waves.length < 8) { const w = new T.Mesh(new T.RingGeometry(1.6, 1.9, 40), new T.MeshBasicMaterial({ color: frenzy > 0 ? 0xff8ad8 : heat > 30 ? 0xffd23f : 0x7ab0ff, transparent: true, opacity: 0.7, blending: T.AdditiveBlending, side: T.DoubleSide, depthWrite: false })); w.position.set(0, 3.4, 1.7); w.userData.t = 0; G.scene.add(w); waves.push(w); } squash = Math.min(0.3, squash + 0.16);
  burst(new T.Vector3(rand(-1, 1), 3.4 + rand(-0.5, 1.4), 1.6), 6, frenzy > 0 ? 0xff8ad8 : 0x7ab0ff);
  if (x == null) [x, y] = scr(tmpV.set(0, 5.4, 0), G);
  U.pop(x + rand(-14, 14), y - 10, '+' + fmtN(v), frenzy > 0 ? '#ff8ad8' : '#ffffff');
}
function grabGold(G) {
  G.fx.sfx('power'); G.fx.shake(0.4); G.fx.burst(gold.position.x, gold.position.y, gold.position.z, 0xffd23f, 20);
  const [x, y] = scr(gold.position, G); gold.visible = false; goldT = rand(45, 100); burst(gold.position, 40, 0xffd23f);
  if (Math.random() < 0.5) { frenzy = 25; U.toast('Golden Frenzy! x7 for 25s'); }
  else { const v = Math.max(13, Math.min(S.cubes * 0.15, cps() * 900) + 13); earn(v); U.toast('Lucky cube! +' + fmtN(v)); U.pop(x, y, '+' + fmtN(v), '#ffd23f', 22); }
}
const ray = new T.Raycaster();
game({
  id: ID, title: 'Cube Clicker', sky: 0x241a5e, fov: 50, shadowSize: 12,
  howto: 'Tap the big cube to make cubes (or press <b>Space</b>). Tap fast to heat up: hot hands make each tap worth up to +50%, with a bonus every 25 in a row. Buy producers that make cubes for you, grab <b>golden cubes</b> (tap them or press <b>G</b>) and Shatter for permanent bonuses. Progress saves and keeps earning while you\u2019re away.',
  keys: '[Space] tap cube · [G] grab golden cube · [W] / [S] pick a card · [B] buy · [X] side button · [Q] / [E] switch tab · [1]-[9] quick-buy',
  init(G) {
    G0 = G; S = Object.assign(fresh(), loadS(ID) || {}); buildScene(G); rebuildOrbit();
    U = mkUI(); U.chips([['c', '#4f8bff'], ['s', '#3fd65a'], ['f', '#ff4f9a']]); tabs(); U.show('Shop');
    const place = () => { const a = G.aspect < 0.8; G.camera.position.set(0, a ? 7 : 6, a ? 19 : 15); G.camera.lookAt(0, 3.4, 0); frameCam(G, U); };
    G.onResize = place; place();
    G.onTap((nx, ny, e) => {
      ray.setFromCamera(new T.Vector2(nx, ny), G.camera);
      if (gold.visible && ray.intersectObject(gold, true).length) return grabGold(G);
      if (gold.visible && ray.ray.distanceToPoint(gold.position) < 1.6) return grabGold(G);
      if (ray.ray.distanceToPoint(big.position) < 3.2) tapCube(G, e.clientX, e.clientY);
    });
    const st = document.createElement('style'); st.textContent = '.b8card.b8kb{outline:3px solid #ffd23f;outline-offset:1px;box-shadow:0 0 14px #ffd23f88}'; document.head.appendChild(st);
    G.onPress(k => { if (k === 'act') tapCube(G); });
    addEventListener('keydown', e => { if (G.state !== 'play') return; const c = e.code;
      if (/^Digit[1-9]$/.test(c)) { const i = +c.slice(5) - 1; buy(i, 1); return; }
      if (e.repeat && c !== 'ArrowUp' && c !== 'ArrowDown' && c !== 'KeyW' && c !== 'KeyS') return;
      if (c === 'KeyG' || ((c === 'ArrowUp' || c === 'KeyW') && gold.visible && !kbOn)) { if (gold.visible) grabGold(G); return; }
      if (c === 'ArrowUp' || c === 'KeyW') { if (kbOn) kbI--; kbOn = 1; kbMark(); G.fx.sfx('step'); }
      else if (c === 'ArrowDown' || c === 'KeyS') { if (kbOn) kbI++; kbOn = 1; kbMark(); G.fx.sfx('step'); }
      else if (c === 'KeyB') { kbOn = 1; kbBuy(false); }
      else if (c === 'KeyX') { kbOn = 1; kbBuy(true); }
      else if (c === 'KeyQ' || c === 'ArrowLeft' || c === 'KeyA') kbTab(-1);
      else if (c === 'KeyE' || c === 'ArrowRight' || c === 'KeyD') kbTab(1);
    });
    addEventListener('pointerdown', () => { if (kbOn) { kbOn = 0; kbMark(); } });
    addEventListener('pagehide', () => { if (S) { save(); bumpBest(ID, S.life); } });
    document.addEventListener('visibilitychange', () => { if (document.hidden && S) { save(); bumpBest(ID, S.life); } });
    setInterval(() => { if (G.state === 'play') { U.refresh(); if (kbOn) kbMark(); } }, 250);
  },
  start(G) {
    S = Object.assign(fresh(), loadS(ID) || {}); rebuildOrbit(); frenzy = 0; gold.visible = false; goldT = rand(25, 50);
    const away = Math.min((Date.now() - (S.t || Date.now())) / 1000, 3 * 3600);
    if (away > 30 && cps() > 0) { const v = cps() * away * 0.5; earn(v); setTimeout(() => U.toast('Welcome back! +' + fmtN(v) + ' cubes while away (' + fmtT(away) + ')', 3500), 300); }
    save(); U.show(U.tab || 'Shop');
    window.__dbg = { get cubes() { return S.cubes; }, get own() { return S.own.slice(); }, get clicks() { return S.clicks; }, get cps() { return cps(); }, get life() { return S.life; }, get kb() { return { on: kbOn, i: kbI, tab: U.tab, heat }; } };
  },
  update(G, dt, t) {
    const c = cps() * (frenzy > 0 ? 7 : 1); earn(c * dt); frenzy = Math.max(0, frenzy - dt);
    if (!gold.visible) { goldT -= dt; if (goldT <= 0) { gold.visible = true; gold.userData.life = 12; const a = rand(0, Math.PI * 2); gold.position.set(Math.cos(a) * 5, 0, Math.sin(a) * 2 + 1.5); gold.userData.y = rand(2.5, 6); burst(gold.position.clone().setY(gold.userData.y), 16, 0xffe680); } }
    else { gold.userData.life -= dt; if (gold.userData.life <= 0) { gold.visible = false; goldT = rand(45, 100); } }
    saveT += dt; if (saveT > 3) { saveT = 0; save(); }
    U.chip('c', fmtN(S.cubes) + ' cubes'); U.chip('s', fmtN(c) + '/s'); U.chip('f', frenzy > 0 ? 'Frenzy ' + Math.ceil(frenzy) + 's' : gold.visible ? 'Golden cube!' : 'Tap: ' + fmtN(clickPow()));
    G.setScore(S.life, fmtN(S.cubes));
    U.alert('Shatter', shardsFor() > 0);
    heatT -= dt; if (heatT <= 0 && heat) { heat = Math.max(0, heat - dt * 40); if (!heat) G.fx.combo(0); }
    anim(G, dt, t);
  },
  idle(G, dt, t) { anim(G, dt, t); },
});
