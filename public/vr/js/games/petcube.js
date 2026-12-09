// Pet Cube — a little cube pet to feed, play with, clean and tuck into bed; it grows up through five stages.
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
.b8btn.kbsel{outline:3px solid #fff;outline-offset:2px}.b8btn small{display:block;font-size:10px;font-weight:800;opacity:.8}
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
const ID = 'petcube';
const STAGES = [['Egg', 0, 0xf4efe4], ['Baby', 25, 0x8fd3ff], ['Kid', 180, 0x7ae08a], ['Teen', 650, 0xffb36b], ['Adult', 1800, 0xb49cff], ['Star', 5000, 0xffd23f]];
const FOODS = [['Apple', 0, 18, 0, '#ff4f4f'], ['Berry Bowl', 6, 30, 6, '#8a5aff'], ['Pancakes', 14, 45, 10, '#e0a050'], ['Cube Cake', 30, 70, 25, '#ff9ec0'], ['Feast', 70, 100, 40, '#ffd23f']];
const HATS = [['None', 0], ['Party hat', 40], ['Bow', 80], ['Shades', 150], ['Beanie', 260], ['Crown', 600]];
const NAMES = ['Bloop', 'Pixel', 'Mochi', 'Nib', 'Dot', 'Tofu', 'Pip', 'Zuzu'];
let S, U, G0, saveT = 0, ray = new T.Raycaster(), room, pet, petRoot, poopG, partsM, parts = [], zzz = [], mini = null, starG, lampL, winM, lastStage = -1, lastHat = -1, react = 0, reactKind = '', tapCD = 0, kbI = -1, lastKey = '', motes = null, cudN = 0, cudT = 0;
const fresh = () => ({ name: pick(NAMES), care: 0, coins: 10, m: { food: 80, fun: 80, clean: 90, energy: 90 }, poop: [], sleep: 0, hat: 0, hats: [1, 0, 0, 0, 0, 0], bestCatch: 0, age: 0, poopT: 60, t: Date.now() });
const save = () => { S.t = Date.now(); saveS(ID, S); };
const stageIdx = () => { let i = 0; STAGES.forEach((s, k) => { if (S.care >= s[1]) i = k; }); return i; };
const mood = () => { const m = S.m, lo = Math.min(m.food, m.fun, m.clean, m.energy); return lo < 15 ? 0 : lo < 40 ? 1 : 2; };
const cl = v => Math.max(0, Math.min(100, v));
// ---------- models ----------
function buildRoom(G) {
  const sc = G.scene; room = new T.Group(); sc.add(room);
  const floor = at(new T.Mesh(new T.PlaneGeometry(30, 30), mat(0xd9a46a, { r: 0.8 })), 0, 0, 0, room); floor.rotation.x = -Math.PI / 2;
  for (let i = -7; i <= 7; i++) at(new T.Mesh(new T.BoxGeometry(0.04, 0.01, 30), mat(0xb8834a)), i * 1.2, 0.005, 0, room);
  const wall = at(new T.Mesh(new T.PlaneGeometry(30, 14), mat(0xffe4d0)), 0, 7, -6, room); const wall2 = at(new T.Mesh(new T.PlaneGeometry(30, 14), mat(0xffd8c0)), -9, 7, 0, room); wall2.rotation.y = Math.PI / 2;
  for (let i = -12; i <= 12; i += 1.5) at(new T.Mesh(new T.BoxGeometry(0.5, 14, 0.02), mat(0xfff0e4)), i, 7, -5.98, room);
  at(new T.Mesh(M.rbox(30, 0.4, 0.15, 0.04), mat(0xffffff)), 0, 0.2, -5.9, room);
  // window
  const wg = new T.Group(); wg.position.set(2.6, 4.4, -5.9); room.add(wg); winM = at(new T.Mesh(new T.PlaneGeometry(3.2, 2.4), new T.MeshBasicMaterial({ color: 0x8fd3ff })), 0, 0, 0.02, wg);
  for (const [w, h, x, y] of [[3.6, 0.22, 0, 1.3], [3.6, 0.22, 0, -1.3], [0.22, 2.8, 1.7, 0], [0.22, 2.8, -1.7, 0], [3.4, 0.1, 0, 0], [0.1, 2.6, 0, 0]]) at(new T.Mesh(M.rbox(w, h, 0.16, 0.04), mat(0xffffff)), x, y, 0.08, wg);
  const sunD = at(new T.Mesh(new T.CircleGeometry(0.35, 16), new T.MeshBasicMaterial({ color: 0xfff3a0 })), 0.9, 0.6, 0.04, wg); room.userData.sunD = sunD;
  for (const sx of [-1, 1]) { const c = at(new T.Mesh(M.rbox(0.7, 3.0, 0.12, 0.05), mat(0xff7a9a)), sx * 2.1, -0.1, 0.2, wg); }
  // bed
  const bed = new T.Group(); bed.position.set(-5.6, 0, -3.4); room.add(bed); room.userData.bed = bed;
  at(new T.Mesh(M.rbox(3.2, 0.6, 2.4, 0.2), mat(0x8a5a2b)), 0, 0.3, 0, bed); at(new T.Mesh(M.rbox(3.0, 0.4, 2.2, 0.2), mat(0x7ab8ff)), 0, 0.75, 0, bed); at(new T.Mesh(M.rbox(1.0, 0.35, 0.8, 0.15), mat(0xffffff)), -0.9, 1.05, 0, bed); at(new T.Mesh(M.rbox(1.9, 0.2, 2.25, 0.08), mat(0xff9ec0)), 0.5, 0.95, 0, bed);
  // rug, bowl, toys, lamp, plant, shelf
  const rug = at(new T.Mesh(new T.CircleGeometry(3.2, 28), mat(0xff9ec0)), 0, 0.02, 0.3, room); rug.rotation.x = -Math.PI / 2; const rug2 = at(new T.Mesh(new T.RingGeometry(2.4, 2.7, 28), mat(0xffffff)), 0, 0.03, 0.3, room); rug2.rotation.x = -Math.PI / 2;
  const bowl = new T.Group(); bowl.position.set(3.4, 0, 1.6); room.add(bowl); room.userData.bowl = bowl; at(new T.Mesh(new T.CylinderGeometry(0.6, 0.45, 0.35, 16), mat(0x3d7bff, { r: 0.3 })), 0, 0.18, 0, bowl); const kib = at(new T.Mesh(new T.CylinderGeometry(0.5, 0.5, 0.06, 16), mat(0xc0703a)), 0, 0.33, 0, bowl); room.userData.kib = kib;
  const ballT = at(new T.Mesh(new T.SphereGeometry(0.4, 16, 12), mat(0xff4f4f, { r: 0.4 })), -3, 0.4, 2.6, room); at(new T.Mesh(new T.TorusGeometry(0.4, 0.06, 6, 20), mat(0xffffff)), -3, 0.4, 2.6, room).rotation.y = 0.6;
  const blk = [[0x3fd65a, 0], [0xffd23f, 0.5], [0x3d7bff, 1]]; blk.forEach(([c, y], i) => at(new T.Mesh(M.rbox(0.5, 0.5, 0.5, 0.08), mat(c)), 4.6 + (i === 1 ? 0.15 : 0), 0.25 + y, -1.6, room).rotation.y = i * 0.4);
  const lamp = new T.Group(); lamp.position.set(6.4, 0, -4); room.add(lamp); at(new T.Mesh(new T.CylinderGeometry(0.06, 0.06, 3.4, 8), mat(0x3a3a4a, { m: 0.5 })), 0, 1.7, 0, lamp); at(new T.Mesh(new T.CylinderGeometry(0.5, 0.5, 0.1, 16), mat(0x3a3a4a)), 0, 0.05, 0, lamp); const shade = at(new T.Mesh(new T.ConeGeometry(0.8, 0.9, 16, 1, true), mat(0xffe08a, { e: 0xffc040, ei: 0.4 })), 0, 3.6, 0, lamp); room.userData.shade = shade;
  const plant = new T.Group(); plant.position.set(-7.6, 0, 1.4); room.add(plant); at(new T.Mesh(new T.CylinderGeometry(0.5, 0.38, 0.8, 12), mat(0xc8602e)), 0, 0.4, 0, plant); for (let i = 0; i < 6; i++) { const l = at(new T.Mesh(new T.SphereGeometry(0.4, 8, 6), mat(0x3fae4f, { flat: true })), Math.cos(i) * 0.35, 1.2 + (i % 3) * 0.35, Math.sin(i) * 0.35, plant); l.scale.set(0.6, 1.4, 0.6); l.rotation.z = Math.cos(i) * 0.5; }
  const shelf = at(new T.Mesh(M.rbox(3, 0.15, 0.7, 0.04), mat(0x8a5a2b)), -3.2, 4.2, -5.6, room); for (let i = 0; i < 5; i++) at(new T.Mesh(M.rbox(0.25, 0.7 + (i % 2) * 0.2, 0.5, 0.03), mat([0xff4f6a, 0x3d7bff, 0xffd23f, 0x3fd65a, 0xb49cff][i])), -4.3 + i * 0.32, 4.65 + (i % 2) * 0.1, -5.55, room);
  const frame = at(new T.Mesh(M.rbox(1.6, 1.2, 0.1, 0.05), mat(0xffd23f)), -3.2, 6.1, -5.9, room); at(new T.Mesh(new T.PlaneGeometry(1.3, 0.9), mat(0x7ae08a)), -3.2, 6.1, -5.83, room); at(new T.Mesh(M.rbox(0.5, 0.5, 0.05, 0.1), mat(0x8fd3ff)), -3.2, 6.05, -5.8, room);
  lampL = new T.HemisphereLight(0xffffff, 0xffd8b0, 0); sc.add(lampL);
  poopG = new T.Group(); room.add(poopG); starG = new T.Group(); room.add(starG);
  partsM = new T.InstancedMesh(new T.BoxGeometry(0.16, 0.16, 0.16), new T.MeshBasicMaterial(), 200); for (let i = 0; i < 200; i++) partsM.setColorAt(i, new T.Color(1, 1, 1)); partsM.count = 0; room.add(partsM);
  const zt = document.createElement('canvas'); zt.width = zt.height = 64; const g = zt.getContext('2d'); g.font = '900 52px sans-serif'; g.textAlign = 'center'; g.fillStyle = '#ffffff'; g.strokeStyle = '#3d4a8a'; g.lineWidth = 6; g.strokeText('Z', 32, 52); g.fillText('Z', 32, 52); const zm = new T.SpriteMaterial({ map: new T.CanvasTexture(zt), transparent: true });
  for (let i = 0; i < 3; i++) { const s = new T.Sprite(zm); s.scale.setScalar(0.6); s.visible = false; room.add(s); zzz.push(s); }
  petRoot = new T.Group(); room.add(petRoot);
  G.shade(room);
}
function buildPet() {
  const st = stageIdx(); G0.clear(petRoot); const g = new T.Group(); petRoot.add(g); pet = { g, st };
  const col = STAGES[st][2], body = new T.Group(); g.add(body); pet.body = body;
  const shadow = at(new T.Mesh(new T.CircleGeometry(1, 20), new T.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.22 })), 0, 0.03, 0, g); shadow.rotation.x = -Math.PI / 2; pet.shadow = shadow;
  if (st === 0) { const e = at(new T.Mesh(new T.SphereGeometry(0.9, 24, 18), mat(0xf4efe4, { r: 0.5 })), 0, 1.05, 0, body); e.scale.set(1, 1.25, 1); for (let i = 0; i < 9; i++) { const a = i * 2.4, y = 0.5 + (i % 4) * 0.35; const sp = at(new T.Mesh(new T.SphereGeometry(0.14, 8, 6), mat([0x7ae08a, 0x8fd3ff, 0xff9ec0][i % 3])), Math.cos(a) * 0.86 * Math.sin(y * 1.4), y + 0.3, Math.sin(a) * 0.86 * Math.sin(y * 1.4), body); sp.scale.set(1, 1, 0.4); sp.lookAt(0, y + 0.3, 0); }
    const f = STAGES[1][1] ? S.care / STAGES[1][1] : 0; if (f > 0.5) for (let i = 0; i < 3; i++) { const c = at(new T.Mesh(new T.BoxGeometry(0.28, 0.05, 0.05), mat(0x5a4a3a)), -0.2 + i * 0.2, 1.5 + (i % 2) * 0.12, 0.83, body); c.rotation.z = i % 2 ? 0.6 : -0.6; }
    pet.face = null; pet.h = 2.3; return; }
  const sz = [0, 1.0, 1.25, 1.45, 1.6, 1.7][st];
  const b = at(new T.Mesh(M.rbox(1.6 * sz, 1.45 * sz, 1.45 * sz, 0.38 * sz, 3), mat(col, { r: 0.45 })), 0, 0.78 * sz + (st >= 2 ? 0.2 : 0), 0, body); pet.cube = b;
  at(new T.Mesh(M.rbox(1.0 * sz, 0.5 * sz, 0.1, 0.2 * sz), mat(M.shade(col, 1.18))), 0, 0.55 * sz + (st >= 2 ? 0.2 : 0), 0.71 * sz, body);
  pet.face = M.face(body, 0.95 * sz + (st >= 2 ? 0.2 : 0), 0.74 * sz, sz * 1.05, { brows: st >= 3 }); pet.mouth = pet.face.children[pet.face.children.length - 1]; pet.mouthY = pet.mouth.position.y; pet.sz = sz; pet.eyes = pet.face.children.filter(c => Math.abs(c.scale.z - 0.6) < 0.01);
  const top = 1.5 * sz + (st >= 2 ? 0.2 : 0); pet.h = top;
  if (st === 1) { const sp = at(new T.Mesh(new T.CylinderGeometry(0.03, 0.03, 0.4, 5), mat(0x3fae4f)), 0, top + 0.18, 0, body); for (const sx of [-1, 1]) { const l = at(new T.Mesh(new T.SphereGeometry(0.12, 8, 6), mat(0x4cbb4a)), sx * 0.12, top + 0.38, 0, body); l.scale.set(1.4, 0.5, 0.8); } }
  if (st >= 2) for (const sx of [-1, 1]) at(new T.Mesh(M.rbox(0.45 * sz, 0.3, 0.6 * sz, 0.12), mat(M.shade(col, 0.8))), sx * 0.45 * sz, 0.15, 0.1, body);
  if (st >= 2) { pet.arms = []; for (const sx of [-1, 1]) { const a = at(new T.Mesh(M.rbox(0.25, 0.55 * sz, 0.3, 0.1), mat(M.shade(col, 0.9))), sx * 0.88 * sz, 0.75 * sz + 0.1, 0.1, body); a.rotation.z = sx * 0.4; pet.arms.push(a); } }
  if (st >= 3) for (const sx of [-1, 1]) { const e = at(new T.Mesh(new T.ConeGeometry(0.22 * sz, 0.55 * sz, 4), mat(M.shade(col, 0.85), { flat: true })), sx * 0.5 * sz, top + 0.2 * sz, 0, body); e.rotation.z = -sx * 0.25; }
  if (st >= 4) for (const sx of [-1, 1]) { const w = at(new T.Mesh(M.rbox(0.9, 0.6, 0.08, 0.2), mat(0xffffff, { op: 0.85 })), sx * 0.95 * sz, 0.95 * sz, -0.6 * sz, body); w.rotation.set(0.2, sx * 0.6, sx * 0.4); pet.wings = (pet.wings || []).concat(w); }
  if (st >= 5) { const halo = at(new T.Mesh(new T.TorusGeometry(0.5, 0.06, 8, 24), mat(0xffd23f, { e: 0xffd23f, ei: 0.8 })), 0, top + 0.75, 0, body); halo.rotation.x = Math.PI / 2; pet.halo = halo; }
  // hat
  const hy = top + (st >= 3 ? 0.05 : 0), H = S.hat; const hat = new T.Group(); hat.position.y = hy; body.add(hat);
  if (H === 1) { at(new T.Mesh(new T.ConeGeometry(0.35, 0.8, 16), mat(0xff4f9a)), 0, 0.4, 0, hat); at(new T.Mesh(new T.SphereGeometry(0.1, 8, 6), mat(0xffd23f)), 0, 0.82, 0, hat); for (let i = 0; i < 3; i++) at(new T.Mesh(new T.TorusGeometry(0.3 - i * 0.08, 0.03, 4, 16), mat(0xffd23f)), 0, 0.15 + i * 0.22, 0, hat).rotation.x = Math.PI / 2; }
  if (H === 2) { for (const sx of [-1, 1]) { const l = at(new T.Mesh(new T.ConeGeometry(0.22, 0.4, 4), mat(0xff4f6a)), sx * 0.22, 0.12, 0.3 * sz, hat); l.rotation.z = sx * Math.PI / 2; } at(new T.Mesh(new T.SphereGeometry(0.1, 8, 6), mat(0xff2a4a)), 0, 0.12, 0.3 * sz, hat); }
  if (H === 3) { const gl = new T.Group(); gl.position.set(0, 0.95 * sz + (st >= 2 ? 0.2 : 0) + 0.05, 0.76 * sz); body.add(gl); for (const sx of [-1, 1]) at(new T.Mesh(M.rbox(0.42 * sz, 0.26 * sz, 0.06, 0.06), mat(0x1a1a2a, { m: 0.6, r: 0.2 })), sx * 0.3 * sz, 0, 0, gl); at(new T.Mesh(new T.BoxGeometry(0.2 * sz, 0.05, 0.05), mat(0x1a1a2a)), 0, 0.05, 0, gl); }
  if (H === 4) { const bn = at(new T.Mesh(new T.SphereGeometry(0.62 * sz, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2), mat(0x3d7bff)), 0, -0.05, 0, hat); at(new T.Mesh(new T.CylinderGeometry(0.64 * sz, 0.64 * sz, 0.18, 18), mat(0xffffff)), 0, 0, 0, hat); at(new T.Mesh(new T.SphereGeometry(0.15, 8, 6), mat(0xffffff)), 0, 0.6 * sz, 0, hat); }
  if (H === 5) { at(new T.Mesh(new T.CylinderGeometry(0.42, 0.42, 0.3, 8, 1, true), mat(0xffd23f, { m: 0.8, r: 0.25, e: 0x8a6a00, ei: 0.2 })), 0, 0.15, 0, hat); for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; at(new T.Mesh(new T.ConeGeometry(0.08, 0.22, 4), mat(0xffd23f, { m: 0.8, r: 0.25 })), Math.cos(a) * 0.4, 0.38, Math.sin(a) * 0.4, hat); } at(new T.Mesh(new T.OctahedronGeometry(0.09), mat(0xff2a4a, { e: 0xff2a4a, ei: 0.4 })), 0, 0.17, 0.42, hat); }
  G0.shade(g);
}
function poopMesh() { const g = new T.Group(); for (const [y, r] of [[0.12, 0.25], [0.3, 0.18], [0.44, 0.1]]) at(new T.Mesh(M.rbox(r * 2, r * 1.2, r * 2, r * 0.5), mat(0x7a4a2a, { r: 0.4 })), 0, y, 0, g); M.face(g, 0.25, 0.25, 0.25, { mouth: true, cheeks: false }); return g; }
function syncPoop() { G0.clear(poopG); S.poop.forEach(([x, z], i) => { const p = poopMesh(); p.position.set(x, 0, z); p.userData.i = i; poopG.add(p); }); G0.shade(poopG); }
// ---------- care ----------
function burst(v, c, n = 10, sp = 2) { for (let k = 0; k < n; k++) parts.push({ p: v.clone(), v: new T.Vector3(rand(-sp, sp), rand(1.5, 4.5), rand(-sp, sp)), life: rand(0.5, 1), c: new T.Color(c) }); if (parts.length > 200) parts.splice(0, parts.length - 200); }
const headPos = () => new T.Vector3(0, (pet ? pet.h : 2) + 0.4, 0);
const tv = new T.Vector3(); const scr = v => { tv.copy(v).project(G0.camera); return [(tv.x + 1) / 2 * innerWidth, (1 - tv.y) / 2 * innerHeight]; };
function say(txt, col = '#ffffff') { const [x, y] = scr(headPos()); U.pop(x, y - 10, txt, col, 17); }
function awake(what) { if (S.sleep) { U.toast(S.name + ' is asleep \u2014 wake them first'); return false; } if (stageIdx() === 0 && what !== 'pet') { U.toast('It\u2019s still an egg \u2014 keep it warm by petting it!'); return false; } return true; }
function feed(i) { if (!awake()) return; const f = FOODS[i]; if (S.coins < f[1]) return U.toast('Not enough coins'); if (S.m.food > 96) { say('Full!'); return; } S.coins -= f[1]; S.m.food = cl(S.m.food + f[2]); S.m.fun = cl(S.m.fun + f[3]); S.care += 2 + i * 2; S.poopT = Math.min(S.poopT, 25); react = 1; reactKind = 'eat'; G0.fx.sfx('coin'); G0.fx.buzz(20); burst(headPos(), f[4], 12, 1.5); say('Yum!', '#ffd23f'); save(); }
function clean() { if (!awake()) return; const n = S.poop.length; S.poop = []; syncPoop(); S.m.clean = 100; S.care += 3 + n * 2; react = 1; reactKind = 'bath'; G0.fx.sfx('power'); for (let k = 0; k < 4; k++) burst(new T.Vector3(rand(-1, 1), 1 + rand(0, 1), rand(-0.5, 0.5)), 0xbfe8ff, 8, 1.2); say('Sparkly!', '#8fd3ff'); save(); }
function toggleSleep() { if (stageIdx() === 0) return U.toast('Eggs just rest. Pet it to help it hatch!'); if (mini) return; S.sleep = S.sleep ? 0 : 1; if (S.sleep) { say('Night night'); } else { say(S.m.energy > 70 ? 'Good morning!' : 'Five more minutes\u2026'); } save(); U.refresh(); }
function petTap() { if (tapCD > 0) return; tapCD = 0.35; if (S.sleep) { say('zzz\u2026'); return; } S.m.fun = cl(S.m.fun + 2); S.care += 1; react = 1; reactKind = 'pet'; burst(headPos(), 0xff7aa8, 5, 1); G0.fx.sfx('tap'); cudN = cudT > 0 ? cudN + 1 : 1; cudT = 1.2; if (cudN % 8 === 0) { S.coins += 1; S.care += 3; G0.fx.sfx('combo'); G0.fx.combo(cudN / 8); burst(headPos(), 0xffd23f, 14, 2); say('Cuddle combo! +1 coin', '#ffd23f'); return; } say(pick(['\u2665', '\u2665', 'Hehe!', '\u2665'])); }
function poopTap(i) { S.poop.splice(i, 1); S.m.clean = cl(S.m.clean + 12); S.care += 2; syncPoop(); burst(new T.Vector3(0, 0.6, 0), 0xffffff, 6); G0.fx.sfx('select'); }
// ---------- star-catch mini game ----------
function startMini() { if (!awake()) return; if (S.m.energy < 15) return U.toast(S.name + ' is too tired to play \u2014 time for bed'); S.m.energy = cl(S.m.energy - 12); mini = { t: 20, caught: 0, missed: 0, x: 0, spawn: 0, stars: [], R: G0.aspect < 0.8 ? 3.3 : 4.5 }; G0.clear(starG); U.dock && (U.dock.style.display = 'none'); U.layout(); placeCam(); mini.streak = 0; G0.fx.sfx('jump'); U.toast('Catch the stars! Drag or use \u2190 \u2192 \u00b7 5 in a row = bonus', 2500); }
function endMini() { const c = mini.caught, coins = c * 2 + (c >= 15 ? 10 : 0); S.coins += coins; S.m.fun = cl(S.m.fun + c * 4); S.care += c * 2; S.bestCatch = Math.max(S.bestCatch, c); G0.clear(starG); mini = null; if (U.dock) U.dock.style.display = ''; U.layout(); placeCam(); petRoot.position.x = 0; G0.fx.sfx(c >= 15 ? 'win' : 'coin'); if (c >= 15) G0.fx.flash('#ffd23f', 0.3); U.toast('Caught ' + c + ' stars! +' + coins + ' coins', 3000); save(); U.show('Play'); }
function starMesh(gold) { const g = new T.Group(); const c = gold ? 0xffd23f : 0x8fd3ff; const m = at(new T.Mesh(new T.OctahedronGeometry(0.32, 0), mat(c, { e: c, ei: 0.6, flat: true })), 0, 0, 0, g); m.scale.set(1, 1, 0.45); for (let i = 0; i < 5; i++) { const s = at(new T.Mesh(new T.ConeGeometry(0.12, 0.35, 4), mat(c, { e: c, ei: 0.6 })), Math.cos(i * 1.257 + 1.57) * 0.3, Math.sin(i * 1.257 + 1.57) * 0.3, 0, g); s.rotation.z = i * 1.257; } return g; }
function simMini(dt) {
  const m = mini; m.t -= dt; m.spawn -= dt; if (G0.held('left')) m.x -= dt * 7; if (G0.held('right')) m.x += dt * 7; m.x = Math.max(-m.R, Math.min(m.R, m.x));
  petRoot.position.x += (m.x - petRoot.position.x) * Math.min(1, dt * 12);
  if (m.spawn <= 0 && m.t > 1) { m.spawn = rand(0.45, 0.8); const gold = Math.random() < 0.15, s = starMesh(gold); s.position.set(rand(-m.R, m.R), 8, 0.8); s.userData = { v: rand(2.8, 4.2) + (20 - m.t) * 0.08, gold }; starG.add(s); }
  for (const s of [...starG.children]) { s.position.y -= s.userData.v * dt; s.rotation.z += dt * 2; const dx = Math.abs(s.position.x - petRoot.position.x), cy = (pet ? pet.h : 2);
    if (s.position.y < cy + 0.4 && s.position.y > cy - 0.8 && dx < 1.1) { m.caught += s.userData.gold ? 3 : 1; m.streak++; G0.fx.sfx(s.userData.gold ? 'coin' : 'tap'); if (m.streak % 5 === 0) { m.caught += 2; G0.fx.sfx('combo'); G0.fx.combo(m.streak / 5); const [qx, qy] = scr(s.position); U.pop(qx, qy - 26, 'Streak +2', '#3fd65a', 18); } burst(s.position, s.userData.gold ? 0xffd23f : 0x8fd3ff, 10); const [x, y] = scr(s.position); U.pop(x, y, s.userData.gold ? '+3' : '+1', s.userData.gold ? '#ffd23f' : '#8fd3ff', 18); starG.remove(s); react = 1; reactKind = 'pet'; continue; }
    if (s.position.y < 0) { m.missed++; m.streak = 0; starG.remove(s); } }
  if (m.t <= 0) endMini();
}
// ---------- sim ----------
function sim(dt) {
  const st = stageIdx(), egg = st === 0, rate = dt / 60; // per minute
  if (egg) { S.care += dt * 0.25; S.m.energy = 90; S.m.food = Math.max(S.m.food, 60); }
  else if (S.sleep) { S.m.energy = cl(S.m.energy + rate * 30); S.m.food = cl(S.m.food - rate * 2); S.m.fun = cl(S.m.fun - rate * 1); if (S.m.energy >= 100) { S.sleep = 0; U.toast(S.name + ' woke up full of energy!'); } }
  else { S.m.food = cl(S.m.food - rate * 5); S.m.fun = cl(S.m.fun - rate * 4.5); S.m.energy = cl(S.m.energy - rate * 3.5); S.m.clean = cl(S.m.clean - rate * (2 + S.poop.length * 3)); if (S.m.energy <= 0) { S.sleep = 1; if (U) U.toast(S.name + ' got so tired they fell asleep!'); }
    S.poopT -= dt; if (S.poopT <= 0) { S.poopT = rand(70, 120); if (S.poop.length < 5) { S.poop.push([rand(-4.5, 4.5), rand(1.2, 3.6)]); if (U) { syncPoop(); } } } }
  if (!egg) { const md = mood(); S.care += dt * [0, 0.15, 0.5][md] * (S.sleep ? 0.5 : 1); if (md === 2) S.coins += dt * 0.05; }
  S.age += dt;
}
function placeCam() { const r = U.dockRect(), a = G0.aspect * (innerWidth - r.side) / innerWidth, ph = a < 0.8; const d = mini ? (ph ? 21 : 14) : (ph ? 15 : 11); G0.camera.position.set(0, mini ? 4.8 : 4.2, d); G0.camera.lookAt(0, mini ? 3.6 : 1.9, 0); G0.camera.userData.ly = mini ? 3.6 : 1.9; camX = 0; frameCam(G0, U); }
let camX = 0;
function fx(dt, t) {
  tapCD -= dt; cudT -= dt;
  if (motes) { const a = motes.geometry.attributes.position; for (let i = 0; i < a.count; i++) { let y = a.getY(i) + dt * (0.15 + (i % 5) * 0.04); if (y > 5) y = 0.2; a.setY(i, y); a.setX(i, a.getX(i) + Math.sin(t + i) * dt * 0.08); } a.needsUpdate = true; motes.material.opacity = S.sleep ? 0.25 : 0.7; }
  const st = stageIdx(); if (st !== lastStage || S.hat !== lastHat) { const grew = lastStage >= 0 && st > lastStage; lastStage = st; lastHat = S.hat; buildPet(); if (grew) { for (let k = 0; k < 4; k++) burst(new T.Vector3(0, 1.5, 0), [0xffd23f, 0xff9ec0, 0x8fd3ff, 0x7ae08a][k], 12, 3); U.toast(st === 1 ? 'It hatched! Say hi to ' + S.name + '!' : S.name + ' grew into a ' + STAGES[st][0] + '!', 3500); save(); } }
  if (pet) { const b = pet.body, sl = S.sleep && !mini; react = Math.max(0, react - dt * 1.5);
    if (st === 0) { b.rotation.z = Math.sin(t * 3) * 0.06 * (1 + react * 3); b.position.y = 0; }
    else { const hop = mini ? Math.abs(Math.sin(t * 9)) * 0.15 : react ? Math.abs(Math.sin(react * 9)) * 0.35 : 0, br = sl ? Math.sin(t * 1.5) * 0.04 : Math.sin(t * 2.5) * 0.03;
      b.position.y = hop; b.scale.set(1 + br, 1 - br, 1 + br); b.rotation.y = mini ? 0 : sl ? 0 : Math.sin(t * 0.5) * 0.25; b.rotation.z = sl ? 0.12 : 0;
      if (pet.face) { const blink = sl ? 0.15 : (t % 3.4 < 0.12 ? 0.15 : 1); pet.eyes.forEach(c => c.scale.y = 1.25 * blink); const md = mood(); pet.mouth.rotation.z = md === 0 ? 0 : Math.PI; pet.mouth.position.y = pet.mouthY - (md === 0 ? 0.1 * pet.sz : 0); pet.mouth.scale.setScalar(reactKind === 'eat' && react ? 1 + Math.abs(Math.sin(react * 20)) * 0.6 : 1); }
      if (pet.arms) pet.arms.forEach((a, i) => { a.rotation.x = react || mini ? Math.sin(t * 14 + i * 3) * 0.6 : Math.sin(t * 2 + i) * 0.1; });
      if (pet.wings) pet.wings.forEach((w, i) => w.rotation.y = (i ? -1 : 1) * (0.6 + Math.sin(t * 6) * 0.25));
      if (pet.halo) pet.halo.rotation.z = t; }
    pet.shadow.scale.setScalar(1 - b.position.y * 0.6); }
  const bedP = room.userData.bed.position; const target = S.sleep && !mini ? [bedP.x + 0.4, 1.0, bedP.z] : [mini ? petRoot.position.x : 0, 0, mini ? 0.8 : 0.4];
  if (!mini) { petRoot.position.x += (target[0] - petRoot.position.x) * Math.min(1, dt * 4); petRoot.position.z += (target[2] - petRoot.position.z) * Math.min(1, dt * 4); petRoot.position.y += (target[1] - petRoot.position.y) * Math.min(1, dt * 4); } else { petRoot.position.y = 0; petRoot.position.z = 0.8; }
  zzz.forEach((z, i) => { z.visible = !!(S.sleep && !mini); const ph = (t * 0.5 + i / 3) % 1; z.position.set(petRoot.position.x + 0.6 + ph * 0.8, petRoot.position.y + (pet ? pet.h : 2) + 0.4 + ph * 1.6, petRoot.position.z); z.material.opacity = 1 - ph; z.scale.setScalar(0.4 + ph * 0.5); });
  { const tx = S.sleep && !mini && G0.aspect < 1.2 ? petRoot.position.x * 0.85 : 0; if (Math.abs(tx - camX) > 0.01) { camX += (tx - camX) * Math.min(1, dt * 3); const c = G0.camera; c.position.x = camX; c.lookAt(camX, c.userData.ly, 0); } }
  const night = S.sleep && !mini; G0.sun.intensity += ((night ? 0.4 : 2.1) - G0.sun.intensity) * Math.min(1, dt * 3); if (!room.userData.hemi) G0.scene.traverse(o => { if (o.isHemisphereLight && o !== lampL) room.userData.hemi = o; }); if (room.userData.hemi) { const h = room.userData.hemi; h.userData.base = h.userData.base || h.intensity; h.intensity += ((night ? h.userData.base * 0.35 : h.userData.base) - h.intensity) * Math.min(1, dt * 3); } lampL.intensity = night ? 0.25 : 0; winM.material.color.setHex(night ? 0x1a2350 : 0x8fd3ff); room.userData.sunD.material.color.setHex(night ? 0xf4efe4 : 0xfff3a0);
  room.userData.kib.visible = S.m.food > 50;
  poopG.children.forEach((p, i) => { p.scale.y = 1 + Math.sin(t * 4 + i) * 0.05; });
  let n = 0; const m4 = new T.Matrix4(); for (const p of parts) { p.life -= dt; if (p.life <= 0) continue; p.v.y -= 9 * dt; p.p.addScaledVector(p.v, dt); m4.makeTranslation(p.p.x, p.p.y, p.p.z); partsM.setMatrixAt(n, m4); partsM.setColorAt(n, p.c); n++; } parts = parts.filter(p => p.life > 0); partsM.count = n; partsM.instanceMatrix.needsUpdate = true; if (partsM.instanceColor) partsM.instanceColor.needsUpdate = true;
}
// ---------- UI ----------
const MC = { food: ['#ff7a1a', 'Food'], fun: ['#ff4f9a', 'Fun'], clean: ['#4fb8ff', 'Clean'], energy: ['#3fd65a', 'Energy'] };
function foodIcon(i) { return icon('food' + i, g => { g.translate(40, 42); const c = FOODS[i][4]; if (i === 0) { g.fillStyle = c; g.beginPath(); g.arc(-7, 4, 15, 0, 7); g.arc(7, 4, 15, 0, 7); g.fill(); g.fillStyle = '#3fae4f'; g.beginPath(); g.ellipse(6, -16, 8, 4, -0.5, 0, 7); g.fill(); } else if (i === 2) { for (let k = 0; k < 3; k++) { g.fillStyle = '#e0a050'; g.beginPath(); g.ellipse(0, 12 - k * 9, 22, 7, 0, 0, 7); g.fill(); } g.fillStyle = '#ffd23f'; g.fillRect(-5, -14, 10, 6); } else { g.fillStyle = '#f4efe4'; g.beginPath(); g.ellipse(0, 10, 24, 10, 0, 0, 7); g.fill(); g.fillStyle = c; g.beginPath(); g.arc(0, 0, 16, Math.PI, 0); g.fill(); for (let k = -1; k <= 1; k++) { g.fillStyle = i === 4 ? '#ff4f4f' : '#ffffff'; g.beginPath(); g.arc(k * 8, -8, 4, 0, 7); g.fill(); } } }, '#3a2a5a'); }
function tabs() {
  const meterHtml = () => '<div class="pcm">' + Object.keys(MC).map(k => `<div><span>${MC[k][1]}</span><div class="pcb"><i style="width:${S.m[k]}%;background:${MC[k][0]}"></i></div></div>`).join('') + '</div>';
  U.tabFns.Care = () => { const st = stageIdx(), nx = STAGES[st + 1];
    return [{ k: 'meters', html: `<b>${S.name}</b> \u00b7 ${STAGES[st][0]} \u00b7 ${['Grumpy', 'Okay', 'Happy'][mood()]}${S.sleep ? ' \u00b7 sleeping' : ''}<br>` + meterHtml() },
      { k: 'grow', ic: { c: '#ffd23f', t: '\u2605' }, n: 'Growing up', d: nx ? fmtN(Math.floor(S.care)) + ' / ' + fmtN(nx[1]) + ' care to become a ' + nx[0] : 'Fully grown superstar!', bar: nx ? (S.care - STAGES[st][1]) / (nx[1] - STAGES[st][1]) : 1 },
      { k: 'clean', ic: { c: '#4fb8ff', t: '\u2726' }, n: 'Bath time', d: S.poop.length ? 'Clean up ' + S.poop.length + ' mess' + (S.poop.length > 1 ? 'es' : '') + ' (or tap them)' : 'Scrub-a-dub', b: { t: 'Clean', cls: 'b', fn: clean } },
      { k: 'sleep', ic: { c: '#3d4a8a', t: 'Z' }, n: S.sleep ? 'Wake up' : 'Bedtime', d: S.sleep ? 'Energy ' + Math.round(S.m.energy) + '% \u2014 wakes at 100%' : 'Rest to refill energy', b: { t: S.sleep ? 'Wake' : 'Sleep', cls: 'g', fn: toggleSleep } }]; };
  U.tabFns.Feed = () => [{ k: 'fm', html: meterHtml() }].concat(FOODS.map((f, i) => ({ k: 'f' + i, ic: { img: foodIcon(i) }, n: f[0], d: '+' + f[2] + ' food' + (f[3] ? ' \u00b7 +' + f[3] + ' fun' : ''), b: { t: f[1] ? f[1] + ' coins' : 'Free', cls: i ? '' : 'g', dis: S.coins < f[1] || !!S.sleep, fn: () => feed(i) } })));
  U.tabFns.Play = () => [{ k: 'pm', html: meterHtml() }, { k: 'mini', ic: { c: '#ffd23f', t: '\u2605' }, n: 'Star catch', d: 'Catch falling stars for coins and fun (\u221212 energy) \u00b7 best ' + S.bestCatch, b: { t: 'Play', cls: 'g', dis: !!S.sleep || stageIdx() === 0, fn: startMini } }, { k: 'pt', ic: { c: '#ff7aa8', t: '\u2665' }, n: 'Pet ' + S.name, d: 'Tap your pet any time (Space works too)', b: { t: 'Pet', cls: 'b', fn: petTap } }];
  U.tabFns.Shop = () => HATS.map((h, i) => ({ k: 'h' + i, ic: { c: ['#5a6aa8', '#ff4f9a', '#ff4f6a', '#1a1a2a', '#3d7bff', '#ffd23f'][i], t: h[0][0] }, n: h[0], d: i ? 'A hat for ' + S.name : 'No hat', b: S.hats[i] ? { t: S.hat === i ? 'Wearing' : 'Wear', cls: S.hat === i ? 'g' : 'b', dis: S.hat === i, fn: () => { S.hat = i; save(); } } : { t: h[1] + ' coins', dis: S.coins < h[1], fn: () => { if (S.coins < h[1]) return; S.coins -= h[1]; S.hats[i] = 1; S.hat = i; save(); U.toast(h[0] + ' unlocked!'); } } }));
  U.tabFns.More = () => moreItems(U, { scoreName: 'care points', score: Math.floor(S.care), extra: `Stage <b>${STAGES[stageIdx()][0]}</b> \u00b7 Best star catch <b>${S.bestCatch}</b><br>`, end: () => { save(); G0.over(Math.floor(S.care), S.name + ' says bye for now!'); }, reset: () => { S = fresh(); lastStage = -1; syncPoop(); save(); U.toast('A brand new egg appeared!'); U.show('Care'); } });
  U.tabs(['Care', 'Feed', 'Play', 'Shop', 'More']);
}
game({
  id: ID, title: 'Pet Cube', keys: '[Space] pet · [1] – [5] / [←] [→] tabs · [↑] [↓] pick · [Enter] / [E] press · star catch: [←] [→]', sky: 0xffd8c0, fov: 45, shadowSize: 10,
  howto: 'Look after your cube pet! Feed it, play star catch, clean up messes and put it to bed. Happy pets earn care points and grow from an egg all the way to a Star. Tap your pet (or press <b>Space</b>) for cuddles \u2014 8 quick cuddles in a row earn a coin. Progress saves; time keeps passing while you\u2019re away (gently).',
  init(G) {
    G0 = G; S = Object.assign(fresh(), loadS(ID) || {}); buildRoom(G); syncPoop();
    { const n = 70, pos = new Float32Array(n * 3); for (let i = 0; i < n; i++) { pos[i * 3] = rand(-5, 5); pos[i * 3 + 1] = rand(0.2, 5); pos[i * 3 + 2] = rand(-3, 2); } const gm = new T.BufferGeometry(); gm.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); motes = new T.Points(gm, new T.PointsMaterial({ color: 0xfff1c0, size: 0.07, transparent: true, opacity: 0.7, depthWrite: false })); G.scene.add(motes); }
    U = mkUI({ css: '.pcm{display:grid;grid-template-columns:1fr 1fr;gap:6px 12px;margin-top:6px}.pcm span{font-size:12px;opacity:.85}.pcb{height:9px;border-radius:6px;background:rgba(255,255,255,.12);overflow:hidden}.pcb i{display:block;height:100%;border-radius:6px;transition:width .3s}' });
    U.chips([['c', '#ffd23f'], ['s', '#ff7aa8'], ['m', '#3fd65a']]); tabs(); U.show('Care');
    // keyboard: 1-5 tabs, W/S or ↑/↓ pick a button, Enter/E/F press it, Space pets
    const kbBtns = () => U.list ? [...U.list.querySelectorAll('button.b8btn')].filter(b => b.style.display !== 'none' && !b.disabled) : [];
    const kbMark = () => { const bs = U.list ? [...U.list.querySelectorAll('button.b8btn')] : []; bs.forEach(b => b.classList.remove('kbsel')); const v = kbBtns(); if (kbI >= v.length) kbI = v.length - 1; if (kbI >= 0 && v[kbI]) { v[kbI].classList.add('kbsel'); v[kbI].scrollIntoView({ block: 'nearest' }); } };
    U._kbMark = kbMark;
    addEventListener('keydown', e => { lastKey = e.code; if (G.state !== 'play' || mini || e.repeat) return; const tn = ['Care', 'Feed', 'Play', 'Shop', 'More'];
      if (/^Digit[1-5]$/.test(e.code)) { U.show(tn[+e.code[5] - 1]); kbI = 0; kbMark(); G.fx.sfx('select'); }
      else if (e.code === 'ArrowDown' || e.code === 'KeyS') { e.preventDefault(); kbI = Math.min(kbBtns().length - 1, kbI + 1); kbMark(); G.fx.sfx('step'); }
      else if (e.code === 'ArrowUp' || e.code === 'KeyW') { e.preventDefault(); kbI = Math.max(0, kbI - 1); kbMark(); G.fx.sfx('step'); }
      else if (e.code === 'ArrowRight' || e.code === 'ArrowLeft' || e.code === 'KeyA' || e.code === 'KeyD') { const i = Math.max(0, tn.indexOf(U.tab)), d = (e.code === 'ArrowRight' || e.code === 'KeyD') ? 1 : -1; U.show(tn[(i + d + 5) % 5]); kbI = 0; kbMark(); G.fx.sfx('select'); }
      else if (e.code === 'Enter' || e.code === 'NumpadEnter' || e.code === 'KeyE' || e.code === 'KeyF') { const b = kbBtns()[kbI]; if (b) { e.preventDefault(); b.click(); setTimeout(kbMark, 0); } }
    }, true);
    G.onResize = placeCam; placeCam();
    G.onTap((nx, ny) => { if (mini) { mini.x += nx > 0 ? 1.5 : -1.5; return; } ray.setFromCamera(new T.Vector2(nx, ny), G.camera);
      const hp = ray.intersectObjects(poopG.children, true)[0]; if (hp) { let o = hp.object; while (o.parent !== poopG) o = o.parent; poopTap(poopG.children.indexOf(o)); return; }
      if (ray.intersectObjects(petRoot.children, true).length || ray.ray.distanceToPoint(new T.Vector3(petRoot.position.x, 1, petRoot.position.z)) < 1.4) petTap(); });
    const cv = G.renderer.domElement; cv.addEventListener('pointermove', e => { if (!mini || !(e.buttons || e.pointerType === 'touch')) return; const r = cv.getBoundingClientRect(), nx = (e.clientX - r.left) / r.width * 2 - 1; mini.x = nx * mini.R * 1.3; });
    G.onPress(k => { if (k === 'act' && !mini && !(lastKey === 'Enter' && kbI >= 0)) petTap(); });
    addEventListener('pagehide', () => { save(); bumpBest(ID, S.care); });
    document.addEventListener('visibilitychange', () => { if (document.hidden) { save(); bumpBest(ID, S.care); } });
    setInterval(() => { if (G.state === 'play' && !mini) { U.refresh(); if (kbI >= 0) kbMark(); } }, 400);
  },
  start(G) {
    S = Object.assign(fresh(), loadS(ID) || {}); mini = null; G.clear(starG); if (U.dock) U.dock.style.display = '';
    const away = Math.min((Date.now() - (S.t || Date.now())) / 1000, 3 * 3600);
    if (away > 30) { const before = Math.floor(S.care), m0 = Object.assign({}, S.m); // gentle offline: needs fall at half speed and never below 25
      for (let k = 0; k < away; k += 10) { sim(10 * 0.5); for (const q of ['food', 'fun', 'clean']) S.m[q] = Math.max(S.m[q], Math.min(m0[q], 25)); }
      S.poop = S.poop.slice(0, 3);
      setTimeout(() => U.toast('Welcome back! ' + S.name + ' missed you' + (Math.floor(S.care) > before ? ' \u00b7 +' + (Math.floor(S.care) - before) + ' care' : '') + (S.sleep ? ' (still asleep)' : ''), 3500), 300); }
    lastStage = -1; syncPoop(); save(); placeCam(); U.show('Care');
    window.__dbg = { get s() { return JSON.parse(JSON.stringify(S)); }, set(o) { Object.assign(S, o); }, feed, clean, toggleSleep, petTap, startMini, get mini() { return mini && { t: mini.t, caught: mini.caught, x: mini.x }; }, tick(sec) { for (let k = 0; k < sec * 10; k++) { if (mini) simMini(0.1); sim(0.1); } }, endMini: () => mini && (mini.t = 0) };
  },
  update(G, dt, t) {
    if (mini) simMini(dt); sim(dt); fx(dt, t);
    saveT += dt; if (saveT > 3) { saveT = 0; save(); }
    U.chip('c', fmtN(Math.floor(S.coins)) + ' coins'); U.chip('s', S.name + ' \u00b7 ' + STAGES[stageIdx()][0]); U.chip('m', mini ? 'Stars ' + mini.caught + ' \u00b7 ' + Math.ceil(mini.t) + 's' : ['Grumpy', 'Okay', 'Happy'][mood()] + (S.sleep ? ' \u00b7 zzz' : ''));
    G.setScore(Math.floor(S.care), fmtN(Math.floor(S.care)) + ' care');
    U.alert('Feed', S.m.food < 35 && !S.sleep); U.alert('Care', (S.m.clean < 35 || S.m.energy < 25 || S.poop.length > 1) && stageIdx() > 0); U.alert('Play', S.m.fun < 35 && !S.sleep && stageIdx() > 0);
  },
  idle(G, dt, t) { fx(dt, t); },
});
