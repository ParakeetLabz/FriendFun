// Gear Works — factory incremental: ore rides conveyors through machines that turn it into ever better products.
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
const ID = 'gearworks';
// name, product made, product value, base rate (items/s), upgrade base cost, unlock cost, colour
const MACH = [['Drill', 'Ore', 1, 0.8, 10, 0, 0xffb000], ['Smelter', 'Ingot', 4, 0.6, 60, 120, 0xff5a2a], ['Press', 'Plate', 12, 0.5, 400, 900, 0x3d7bff], ['Cutter', 'Gear', 40, 0.4, 2500, 6500, 0x3fd65a], ['Assembler', 'Gizmo', 150, 0.3, 16000, 45000, 0xb49cff]];
const RES = [['belts', 'Faster belts', 'All machines +25% speed', 20, []], ['ore', 'Rich ore', 'Every product sells for +30%', 40, []], ['over', 'Overclock', 'Boosts run 3\u00d7 instead of 2\u00d7', 80, ['belts']], ['drone', 'Boost drones', 'A drone boosts the slowest machine every 8s', 150, ['over']], ['dock', 'Bulk dock', 'Dock sells +40%', 220, ['ore']], ['qc', 'Quality control', '15% chance a product ships double', 400, ['dock']], ['belts2', 'Mag-lev belts', 'All machines +50% speed', 700, ['drone', 'belts']], ['night', 'Night shift', 'Offline earnings 75% for up to 4h', 1000, ['qc']], ['ai', 'Smart factory', 'Upgrades cost 15% less', 1800, ['belts2', 'night']]];
let sel = 0, selM, gold = null, goldT = 20, goldM;
function grabGold() { if (!gold) return false; const v = Math.max(25, income() * 12); earn2(v); const p = new T.Vector3(gold.x, BY + 0.6, 0); burst(p, 0xffd23f, 18); const [x, y] = scr(p); U.pop(x, y, 'GOLD GEAR +$' + fmtN(v), '#ffd23f', 18); G0.fx.sfx('power'); G0.fx.flash('#ffd23f', 0.18); gold = null; goldM.visible = false; return true; }
function earn2(v) { S.money += v; S.total += v; }
function upgradeSel() { const i = sel; if (!S.lv[i]) { const m = MACH[i], prevOk = i === 0 || S.lv[i - 1]; if (prevOk && S.money >= m[5]) { S.money -= m[5]; S.lv[i] = 1; save(); U.toast(m[0] + ' online!'); G0.fx.sfx('power'); } else { U.toast(prevOk ? 'Need $' + fmtN(m[5]) + ' to unlock' : 'Unlock the machine before it first'); G0.fx.sfx('hurt'); } U.refresh(); return; } const c = upCost(i); if (S.money < c) { U.toast('Need $' + fmtN(c) + ' to upgrade'); G0.fx.sfx('hurt'); return; } S.money -= c; S.lv[i]++; save(); G0.fx.sfx('coin'); U.refresh(); }
let S, U, G0, saveT = 0, ray = new T.Raycaster(), world, mach = [], items = [], itemIM = [], parts = [], partsM, truck, drone, workers = [], spawnAcc = 0, droneT = 0, flowNow = 0;
const fresh = () => ({ money: 0, total: 0, rp: 0, shipped: 0, lv: [1, 0, 0, 0, 0], boost: [0, 0, 0, 0, 0], res: {}, t: Date.now() });
const save = () => { S.t = Date.now(); saveS(ID, S); };
const has = k => !!S.res[k];
const spd = () => (1 + (has('belts') ? 0.25 : 0) + (has('belts2') ? 0.5 : 0));
const rate = i => S.lv[i] ? MACH[i][3] * Math.pow(1.22, S.lv[i] - 1) * spd() * (S.boost[i] > 0 ? (has('over') ? 3 : 2) : 1) : 0;
const lastM = () => { let k = 0; S.lv.forEach((l, i) => { if (l) k = i; }); return k; };
const flow = () => { let f = Infinity; for (let i = 0; i <= lastM(); i++) f = Math.min(f, rate(i)); return f; };
const bottleneck = () => { let b = 0, f = Infinity; for (let i = 0; i <= lastM(); i++) if (rate(i) < f) { f = rate(i); b = i; } return b; };
const value = () => MACH[lastM()][2] * (has('ore') ? 1.3 : 1) * (has('dock') ? 1.4 : 1) * (has('qc') ? 1.15 : 1);
const upCost = i => Math.ceil(MACH[i][4] * Math.pow(1.17, S.lv[i] - 1) * (has('ai') ? 0.85 : 1));
const income = () => flow() * value();
// ---------- world ----------
const STX = i => -9 + i * 4.2, DOCKX = 12.4, BY = 0.9;
function belt(par, x0, x1) { const L = x1 - x0, g = new T.Group(); g.position.set((x0 + x1) / 2, 0, 0); par.add(g);
  at(new T.Mesh(M.rbox(L, 0.3, 1.3, 0.06), mat(0x3a404c, { m: 0.3 })), 0, BY - 0.25, 0, g); const top = at(new T.Mesh(new T.BoxGeometry(L, 0.04, 1.1), mat(0x22262e, { r: 0.9 })), 0, BY - 0.08, 0, g);
  for (const z of [-0.68, 0.68]) at(new T.Mesh(M.rbox(L, 0.16, 0.08, 0.03), mat(0xffb000)), 0, BY - 0.02, z, g);
  const rollers = []; for (let x = -L / 2 + 0.3; x < L / 2; x += 0.6) { const r = at(new T.Mesh(new T.CylinderGeometry(0.09, 0.09, 1.2, 8), mat(0x8a93a8, { m: 0.6 })), x, BY - 0.2, 0, g); r.rotation.x = Math.PI / 2; rollers.push(r); }
  for (let x = -L / 2 + 0.4; x < L / 2; x += 1.6) for (const z of [-0.55, 0.55]) at(new T.Mesh(M.rbox(0.14, BY - 0.35, 0.14, 0.03), mat(0x5a6070)), x, (BY - 0.35) / 2, z, g);
  g.userData.rollers = rollers; return g; }
function machineModel(i) {
  const g = new T.Group(), c = MACH[i][6], body = mat(0xd8dde8, { m: 0.25, r: 0.4 }), acc = mat(c, { r: 0.35 }), dark = mat(0x3a404c, { m: 0.4 }), u = {};
  at(new T.Mesh(M.rbox(2.6, 0.2, 2.4, 0.06), dark), 0, 0.1, 0, g);
  if (i === 0) { // drill rig over ore pile
    for (let k = 0; k < 7; k++) { const r = at(new T.Mesh(new T.IcosahedronGeometry(rand(0.25, 0.4), 0), mat(pick([0x8a7a6a, 0x6a5a4a, 0xa08a6a]), { flat: true })), rand(-0.9, -0.2), 0.3, rand(-0.7, 0.7), g); r.rotation.set(rand(0, 3), rand(0, 3), 0); }
    for (const [x, z] of [[-1.1, -0.9], [-1.1, 0.9], [0.1, -0.9], [0.1, 0.9]]) at(new T.Mesh(M.rbox(0.16, 3.2, 0.16, 0.04), acc), x, 1.7, z, g);
    at(new T.Mesh(M.rbox(1.5, 0.25, 2.0, 0.06), acc), -0.5, 3.3, 0, g); const head = new T.Group(); head.position.set(-0.5, 2.4, 0); g.add(head); at(new T.Mesh(M.rbox(0.7, 0.6, 0.7, 0.1), body), 0, 0.2, 0, head); const bit = at(new T.Mesh(new T.ConeGeometry(0.24, 0.9, 8), mat(0x9aa3b5, { m: 0.8, r: 0.25 })), 0, -0.45, 0, head); bit.rotation.x = Math.PI; u.head = head; u.bit = bit;
    at(new T.Mesh(M.rbox(0.9, 0.5, 1.0, 0.1), body), 0.75, 1.0, 0, g); }
  if (i === 1) { // furnace
    at(new T.Mesh(M.rbox(2.0, 2.0, 1.8, 0.2), mat(0xa04a3a, { r: 0.8 })), 0, 1.1, -0.1, g); for (let y = 0.5; y < 2; y += 0.4) at(new T.Mesh(new T.BoxGeometry(2.02, 0.04, 1.82), mat(0x7a3a2a)), 0, y, -0.1, g);
    const mouth = at(new T.Mesh(M.rbox(1.0, 0.7, 0.1, 0.1), mat(0xff7a1a, { e: 0xff5a00, ei: 1.2 })), 0, 1.0, 0.82, g); u.glow = mouth; at(new T.Mesh(new T.CylinderGeometry(0.28, 0.34, 1.6, 12), mat(0x5a6070, { m: 0.4 })), 0.55, 2.8, -0.4, g); u.smoke = [0.55, 3.7, -0.4]; }
  if (i === 2) { // press
    for (const x of [-0.9, 0.9]) at(new T.Mesh(M.rbox(0.35, 2.8, 1.4, 0.08), acc), x, 1.5, 0, g); at(new T.Mesh(M.rbox(2.2, 0.45, 1.5, 0.1), acc), 0, 3.0, 0, g);
    const ram = new T.Group(); ram.position.set(0, 2.2, 0); g.add(ram); at(new T.Mesh(new T.CylinderGeometry(0.18, 0.18, 1.0, 10), mat(0xb8c0cc, { m: 0.8, r: 0.2 })), 0, 0.3, 0, ram); at(new T.Mesh(M.rbox(1.2, 0.3, 1.0, 0.05), dark), 0, -0.2, 0, ram); u.ram = ram;
    for (let k = 0; k < 5; k++) at(new T.Mesh(new T.BoxGeometry(0.2, 0.06, 0.02), mat(k % 2 ? 0x1a1a2a : 0xffd23f)), -0.5 + k * 0.2, 3.0, 0.76, g); }
  if (i === 3) { // cutter with spinning saw
    at(new T.Mesh(M.rbox(2.0, 1.0, 1.6, 0.12), body), 0, 2.4, -0.2, g); for (const x of [-0.8, 0.8]) at(new T.Mesh(M.rbox(0.3, 1.9, 0.3, 0.06), acc), x, 1.0, -0.7, g);
    const saw = new T.Group(); saw.position.set(0, 1.7, 0.1); g.add(saw); at(new T.Mesh(new T.CylinderGeometry(0.6, 0.6, 0.05, 20), mat(0xc8d0dc, { m: 0.9, r: 0.15 })), 0, 0, 0, saw).rotation.x = Math.PI / 2; for (let k = 0; k < 10; k++) { const tth = at(new T.Mesh(new T.ConeGeometry(0.07, 0.18, 3), mat(0xc8d0dc, { m: 0.9 })), Math.cos(k * 0.628) * 0.64, Math.sin(k * 0.628) * 0.64, 0, saw); tth.rotation.z = k * 0.628 - Math.PI / 2; } at(new T.Mesh(new T.CylinderGeometry(0.15, 0.15, 0.1, 10), acc), 0, 0, 0, saw).rotation.x = Math.PI / 2; u.saw = saw;
    const lamp = at(new T.Mesh(new T.SphereGeometry(0.12, 8, 6), mat(0x3fd65a, { e: 0x3fd65a, ei: 1 })), 0.7, 3.0, 0.2, g); u.lamp = lamp; }
  if (i === 4) { // robot arm
    at(new T.Mesh(new T.CylinderGeometry(0.6, 0.7, 0.5, 16), dark), 0, 0.45, -0.75, g); const yaw = new T.Group(); yaw.position.set(0, 0.7, -0.75); g.add(yaw); at(new T.Mesh(M.rbox(0.5, 0.5, 0.5, 0.12), acc), 0, 0.2, 0, yaw);
    const sh = new T.Group(); sh.position.y = 0.4; yaw.add(sh); at(new T.Mesh(M.rbox(0.28, 1.5, 0.28, 0.08), acc), 0, 0.75, 0, sh); const el = new T.Group(); el.position.y = 1.5; sh.add(el); at(new T.Mesh(new T.SphereGeometry(0.2, 10, 8), dark), 0, 0, 0, el); at(new T.Mesh(M.rbox(0.22, 1.2, 0.22, 0.06), acc), 0, 0.6, 0, el); const cl = at(new T.Mesh(M.rbox(0.4, 0.15, 0.3, 0.04), dark), 0, 1.25, 0, el);
    sh.rotation.x = 0.6; el.rotation.x = 1.4; u.yaw = yaw; u.sh = sh; u.el = el;
    const scr = at(new T.Mesh(M.rbox(0.7, 0.5, 0.1, 0.05), dark), 1.0, 1.3, -0.9, g); at(new T.Mesh(new T.PlaneGeometry(0.55, 0.36), mat(0x3fd65a, { e: 0x3fd65a, ei: 0.6 })), 1.0, 1.3, -0.84, g); at(new T.Mesh(new T.CylinderGeometry(0.05, 0.05, 1.0, 6), dark), 1.0, 0.6, -0.9, g); }
  const sign = at(new T.Mesh(M.rbox(1.5, 0.42, 0.08, 0.06), acc), 0, 0.5, 1.25, g); g.userData = u; return g;
}
function lockedPad(i) { const g = new T.Group(); at(new T.Mesh(M.rbox(2.6, 0.2, 2.4, 0.06), mat(0x5a6070)), 0, 0.1, 0, g); for (let k = -3; k <= 3; k++) { const s = at(new T.Mesh(new T.BoxGeometry(0.25, 0.02, 2.4), mat(k % 2 ? 0xffd23f : 0x1a1a2a)), k * 0.36, 0.21, 0, g); }
  const lk = new T.Group(); lk.position.set(0, 1.7, 0); g.add(lk); at(new T.Mesh(M.rbox(0.7, 0.6, 0.3, 0.08), mat(0xffd23f, { m: 0.6, r: 0.3 })), 0, 0, 0, lk); at(new T.Mesh(new T.TorusGeometry(0.22, 0.07, 6, 14, Math.PI), mat(0xb8c0cc, { m: 0.8 })), 0, 0.3, 0, lk); g.userData.lock = lk; return g; }
function itemGeo(k) { return [new T.IcosahedronGeometry(0.22, 0), M.rbox(0.5, 0.18, 0.24, 0.05), M.rbox(0.5, 0.08, 0.5, 0.03), new T.TorusGeometry(0.2, 0.08, 6, 10), M.rbox(0.36, 0.36, 0.36, 0.1)][k]; }
const ITEMC = [0x8a7a6a, 0xff8a3a, 0x8fb0d8, 0x3fd65a, 0xb49cff];
function buildWorld(G) {
  const sc = G.scene; world = new T.Group(); sc.add(world);
  const fl = at(new T.Mesh(new T.PlaneGeometry(60, 26), mat(0x9aa3b0, { r: 0.85 })), 1.5, 0, 0, world); fl.rotation.x = -Math.PI / 2;
  for (let x = -28; x <= 30; x += 3) at(new T.Mesh(new T.BoxGeometry(0.04, 0.01, 26), mat(0x8a93a0)), x, 0.005, 0, world);
  for (const z of [-1.6, 1.6]) at(new T.Mesh(new T.BoxGeometry(32, 0.012, 0.18), mat(0xffd23f)), 1.5, 0.008, z, world);
  M.ground(sc, 200, 200, 0x6fbf5a, { y: -0.03 }); M.scatter(sc, 'tree', 26, { area: [46, 34], avoid: (x, z) => Math.abs(x - 1.5) < 31 && z > -14 && z < 30 });
  const wall = at(new T.Mesh(M.rbox(60, 7, 0.4, 0.1), mat(0xc8b8a0)), 1.5, 3.5, -8, world); for (let x = -24; x <= 27; x += 6) { at(new T.Mesh(M.rbox(3.6, 2.2, 0.1, 0.05), mat(0xbfe8ff, { e: 0x8fd3ff, ei: 0.25 })), x, 4.6, -7.75, world); at(new T.Mesh(M.rbox(0.4, 7, 0.6, 0.05), mat(0x8a5a2b)), x + 3, 3.5, -7.8, world); }
  at(new T.Mesh(M.rbox(8, 1.2, 0.2, 0.08), mat(0x1a2350)), -4, 6.2, -7.7, world);
  for (let i = 0; i < 4; i++) { const c = M.cloud(); c.position.set(-20 + i * 14, 15, -26); c.scale.setScalar(1.8); sc.add(c); }
  for (let i = 0; i < 4; i++) { const x0 = STX(i) + 1.3, x1 = STX(i + 1) - 1.3; belt(world, x0, x1); } belt(world, STX(4) + 1.3, DOCKX - 1.4); belt(world, STX(0) - 0.4, STX(0) + 1.3);
  for (let i = 0; i < 5; i++) { const slot = at(new T.Group(), STX(i), 0, 0, world); slot.userData.i = i; mach.push({ slot, m: null, lv: -1 }); }
  // dock + truck
  const dock = new T.Group(); dock.position.set(DOCKX, 0, 0); world.add(dock); at(new T.Mesh(M.rbox(3, 1.0, 3.2, 0.08), mat(0x8a93a8)), 0, 0.5, 0, dock); for (let k = 0; k < 4; k++) { const cr = M.crate({ s: 0.6 }); cr.position.set(-0.9 + (k % 2) * 0.7, 1.0 + Math.floor(k / 2) * 0.6, -1.1); dock.add(cr); }
  truck = new T.Group(); truck.position.set(DOCKX + 3.4, 0, 0); world.add(truck); const tb = new T.Group(); truck.add(tb); truck.userData.b = tb;
  at(new T.Mesh(M.rbox(3.2, 1.8, 1.9, 0.12), mat(0xf4efe4)), 0.3, 1.5, 0, tb); at(new T.Mesh(M.rbox(1.3, 1.4, 1.8, 0.2), mat(0x3d7bff)), 2.5, 1.2, 0, tb); at(new T.Mesh(M.rbox(0.08, 0.6, 1.4, 0.04), mat(0xbfe8ff)), 3.15, 1.5, 0, tb); at(new T.Mesh(M.rbox(1.6, 0.5, 0.06, 0.04), mat(0x3d7bff)), 0.3, 1.6, 0.96, tb);
  for (const x of [-0.7, 0.9, 2.5]) for (const z of [-0.85, 0.85]) at(new T.Mesh(new T.CylinderGeometry(0.36, 0.36, 0.28, 14), mat(0x1a1a2a)), x, 0.36, z, tb).rotation.x = Math.PI / 2;
  // workers
  const wk = [[STX(0) + 1.4, 1.8, 0xff7a1a], [STX(2) - 1.4, 1.9, 0x3d7bff], [DOCKX - 0.8, 2.1, 0x3fd65a]]; wk.forEach(([x, z, c], k) => { const p = person({ shirt: c, helmet: true, straps: true }); p.position.set(x, 0, z); p.rotation.y = Math.PI + 0.4; world.add(p); workers.push(p); });
  // drone (unlockable)
  drone = new T.Group(); world.add(drone); at(new T.Mesh(M.rbox(0.6, 0.25, 0.6, 0.1), mat(0x3a404c)), 0, 0, 0, drone); for (const [a, b] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) { at(new T.Mesh(new T.CylinderGeometry(0.03, 0.03, 0.2, 4), mat(0x3a404c)), a * 0.35, 0.1, b * 0.35, drone); const r = at(new T.Mesh(new T.CylinderGeometry(0.25, 0.25, 0.02, 10), mat(0xb8c0cc, { op: 0.6 })), a * 0.35, 0.2, b * 0.35, drone); r.name = 'r'; } at(new T.Mesh(new T.SphereGeometry(0.09, 8, 6), mat(0x3fd65a, { e: 0x3fd65a, ei: 1 })), 0, -0.1, 0.3, drone); drone.position.set(0, 5, 2); drone.visible = false;
  for (let k = 0; k < 5; k++) { const im = new T.InstancedMesh(itemGeo(k), mat(ITEMC[k], { m: k ? 0.6 : 0.05, r: k ? 0.3 : 0.9, flat: !k }), 80); im.count = 0; world.add(im); itemIM.push(im); }
  partsM = new T.InstancedMesh(new T.BoxGeometry(0.14, 0.14, 0.14), new T.MeshBasicMaterial({ transparent: true, opacity: 0.85 }), 220); for (let i = 0; i < 220; i++) partsM.setColorAt(i, new T.Color(1, 1, 1)); partsM.count = 0; world.add(partsM);
}
function labelTex(txt, sub, col) { const c = document.createElement('canvas'); c.width = 256; c.height = 72; const g = c.getContext('2d'); g.fillStyle = col; g.fillRect(0, 0, 256, 72); g.fillStyle = '#fff'; g.font = '900 30px sans-serif'; g.textAlign = 'center'; g.fillText(txt, 128, 34); g.font = '700 22px sans-serif'; g.fillText(sub, 128, 62); return new T.CanvasTexture(c); }
function syncMachines() { mach.forEach((o, i) => { const lv = S.lv[i]; if (o.lv === lv) return; const was = o.lv; o.lv = lv; G0.clear(o.slot); o.m = lv ? machineModel(i) : lockedPad(i); o.slot.add(o.m);
  if (lv) { const pl = at(new T.Mesh(new T.PlaneGeometry(1.45, 0.4), new T.MeshBasicMaterial({ map: labelTex(MACH[i][0], 'Lv ' + lv, '#' + new T.Color(MACH[i][6]).getHexString()) })), 0, 0.5, 1.3, o.m); }
  G0.shade(o.m); if (was >= 0 && lv > was) { burst(new T.Vector3(STX(i), 2, 0), MACH[i][6], 14); o.m.scale.setScalar(0.7); } }); }
function burst(p, c, n = 10) { const col = new T.Color(c); for (let k = 0; k < n; k++) parts.push({ p: p.clone(), v: new T.Vector3(rand(-2, 2), rand(2, 5), rand(-2, 2)), life: rand(0.5, 1), c: col, g: 9, s: 1 }); if (parts.length > 220) parts.splice(0, parts.length - 220); }
// ---------- sim ----------
function econ(dt) { const v = income() * dt; S.money += v; S.total += v; const n = flow() * dt; S.shipped += n; S.rp += n * (lastM() + 1) * 0.08; for (let i = 0; i < 5; i++) S.boost[i] = Math.max(0, S.boost[i] - dt); }
function boost(i, sec) { if (!S.lv[i]) return; S.boost[i] = Math.min(30, S.boost[i] + sec); }
function tapMachine(i) { if (!S.lv[i]) { U.show('Machines'); U.toast('Unlock the ' + MACH[i][0] + ' in Machines'); return; } boost(i, 4); burst(new T.Vector3(STX(i), 2.6, 0.5), 0xffd23f, 6); G0.fx.sfx('tap'); const [x, y] = scr(new T.Vector3(STX(i), 3.4, 0)); U.pop(x, y, 'BOOST!', '#ffd23f', 16); }
const tv = new T.Vector3(); const scr = v => { tv.copy(v).project(G0.camera); return [(tv.x + 1) / 2 * innerWidth, (1 - tv.y) / 2 * innerHeight]; };
function simItems(dt) {
  const f = flow(), vis = Math.min(f, 3.5), speed = 2.2; spawnAcc += vis * dt;
  while (spawnAcc >= 1) { spawnAcc -= 1; items.push({ x: STX(0) - 0.3, k: 0, z: rand(-0.15, 0.15), r: rand(0, 6) }); }
  const lm = lastM();
  for (const it of items) { it.x += speed * dt; for (let i = 1; i <= lm; i++) if (it.k < i && it.x >= STX(i)) { it.k = i; if (Math.random() < 0.4) burst(new T.Vector3(STX(i), BY + 0.3, 0), MACH[i][6], 2); } }
  const done = items.filter(it => it.x >= DOCKX - 1.0); if (done.length) { truck.userData.load = (truck.userData.load || 0) + done.length; const [x, y] = scr(new T.Vector3(DOCKX, 2.2, 0)); if (Math.random() < 0.5) U.pop(x + rand(-14, 14), y, '+$' + fmtN(value() * Math.max(1, f / Math.max(0.01, vis))), '#3fd65a', 14); }
  items = items.filter(it => it.x < DOCKX - 1.0); if (items.length > 300) items.splice(0, items.length - 300);
  const cnt = [0, 0, 0, 0, 0], m4 = new T.Matrix4(), q = new T.Quaternion(), e = new T.Euler(), one = new T.Vector3(1.6, 1.6, 1.6), pv = new T.Vector3();
  for (const it of items) { const im = itemIM[it.k]; if (cnt[it.k] >= 80) continue; e.set(0, it.r + (it.k === 0 ? it.x : 0), it.k === 3 ? Math.PI / 2 : 0); q.setFromEuler(e); pv.set(it.x, BY + 0.2 + (it.k === 4 ? 0.16 : 0), it.z); m4.compose(pv, q, one); im.setMatrixAt(cnt[it.k]++, m4); }
  itemIM.forEach((im, k) => { im.count = cnt[k]; im.instanceMatrix.needsUpdate = true; });
}
function fx(dt, t) {
  syncMachines();
  const bn = bottleneck();
  mach.forEach((o, i) => { const u = o.m && o.m.userData; if (!u) return; o.m.scale.setScalar(Math.min(1, o.m.scale.x + dt * 2)); const r = rate(i), ph = t * (2 + r * 3), b = S.boost[i] > 0;
    if (u.lock) { u.lock.rotation.y = t; u.lock.position.y = 1.7 + Math.sin(t * 2 + i) * 0.1; }
    if (u.head) { u.head.position.y = 2.2 + Math.sin(ph) * 0.35; u.bit.rotation.y = t * 20; }
    if (u.glow) u.glow.material.emissiveIntensity = 0.9 + Math.sin(t * 6) * 0.3 + (b ? 0.8 : 0);
    if (u.smoke && Math.random() < dt * 3) parts.push({ p: new T.Vector3(STX(i) + u.smoke[0], u.smoke[1], u.smoke[2]), v: new T.Vector3(rand(-0.1, 0.1), 0.9, rand(-0.1, 0.1)), life: 2.2, c: new T.Color(0xd8dde8), g: -0.1, s: 2.5 });
    if (u.ram) u.ram.position.y = 1.9 + Math.max(0, Math.sin(ph)) * 0.6;
    if (u.saw) u.saw.rotation.z = -t * (8 + r * 10);
    if (u.lamp) u.lamp.material.emissiveIntensity = 0.6 + Math.sin(t * 8) * 0.4;
    if (u.yaw) { u.yaw.rotation.y = Math.sin(ph * 0.6) * 1.1; u.sh.rotation.x = 0.5 + Math.sin(ph * 0.6 + 1) * 0.25; u.el.rotation.x = 1.3 + Math.sin(ph * 0.6) * 0.3; }
    if (b && Math.random() < dt * 8) parts.push({ p: new T.Vector3(STX(i) + rand(-1, 1), rand(0.5, 3), rand(-1, 1)), v: new T.Vector3(0, 1.5, 0), life: 0.5, c: new T.Color(0xffd23f), g: 0, s: 0.8 }); });
  // truck: drives off when loaded
  const tk = truck.userData; tk.load = tk.load || 0; tk.ph = tk.ph || 0;
  if (tk.away) { tk.ph += dt; truck.position.x = DOCKX + 3.4 + (tk.ph < 2 ? tk.ph * tk.ph * 6 : 24 - (tk.ph - 2) * 8); if (tk.ph > 5) { tk.away = 0; tk.ph = 0; truck.position.x = DOCKX + 3.4; } } else if (tk.load > 24) { tk.away = 1; tk.load = 0; tk.ph = 0; }
  tk.b.position.y = Math.abs(Math.sin(t * 9)) * 0.03 * (tk.away ? 1 : 0.3);
  workers.forEach((w, k) => { w.userData.arm.rotation.x = Math.sin(t * 3 + k * 2) * 0.6 - 0.4; w.userData.head.rotation.y = Math.sin(t * 0.7 + k) * 0.4; });
  if (has('drone')) { drone.visible = true; droneT += dt; const tx = STX(bn); drone.position.x += (tx - drone.position.x) * Math.min(1, dt * 2); drone.position.y = 4.4 + Math.sin(t * 2) * 0.2; drone.position.z = 1.2; drone.children.forEach(c => { if (c.name === 'r') c.rotation.y = t * 30; }); if (droneT > 8) { droneT = 0; boost(bn, 6); burst(new T.Vector3(STX(bn), 3, 0.5), 0x3fd65a, 8); } }
  mach.forEach(o => o.slot.children[0] && o.slot.children[0].userData && 0);
  let n = 0; const m4 = new T.Matrix4(); for (const p of parts) { p.life -= dt; if (p.life <= 0) continue; p.v.y -= p.g * dt; p.p.addScaledVector(p.v, dt); const sc = p.g < 0 ? 1 + (2.2 - p.life) * 1.2 : p.s; m4.makeScale(sc, sc, sc); m4.setPosition(p.p); partsM.setMatrixAt(n, m4); partsM.setColorAt(n, p.c); if (++n >= 220) break; } parts = parts.filter(p => p.life > 0); partsM.count = n; partsM.instanceMatrix.needsUpdate = true; if (partsM.instanceColor) partsM.instanceColor.needsUpdate = true;
}
// ---------- UI ----------
function machIcon(i) { return icon('m' + i, g => { g.translate(40, 42); const c = '#' + new T.Color(ITEMC[i]).getHexString(); g.fillStyle = c; g.strokeStyle = 'rgba(0,0,0,.35)'; g.lineWidth = 3;
  if (i === 0) { g.beginPath(); g.moveTo(-18, 10); g.lineTo(-8, -14); g.lineTo(12, -10); g.lineTo(20, 8); g.lineTo(2, 18); g.closePath(); g.fill(); g.stroke(); }
  if (i === 1) { g.beginPath(); g.moveTo(-22, 8); g.lineTo(-14, -8); g.lineTo(22, -8); g.lineTo(14, 8); g.closePath(); g.fill(); g.stroke(); }
  if (i === 2) { g.fillRect(-20, -14, 40, 28); g.strokeRect(-20, -14, 40, 28); g.fillStyle = 'rgba(255,255,255,.4)'; g.fillRect(-16, -10, 14, 6); }
  if (i === 3) { for (let k = 0; k < 8; k++) { g.save(); g.rotate(k * Math.PI / 4); g.fillRect(-5, -22, 10, 10); g.restore(); } g.beginPath(); g.arc(0, 0, 15, 0, 7); g.fill(); g.fillStyle = '#1a2350'; g.beginPath(); g.arc(0, 0, 6, 0, 7); g.fill(); }
  if (i === 4) { g.fillRect(-16, -16, 32, 32); g.fillStyle = '#1a1a2a'; g.fillRect(-9, -6, 6, 6); g.fillRect(3, -6, 6, 6); g.fillRect(-8, 6, 16, 3); g.fillStyle = '#ffd23f'; g.fillRect(-2, -24, 4, 9); }
}, '#2a3460'); }
function tabs() {
  U.tabFns.Machines = () => { const bn = bottleneck();
    return [{ k: 'sum', html: `Line makes <b>${MACH[lastM()][1]}s</b> \u00b7 <b>${flow().toFixed(2)}/s</b> \u00d7 $${fmtN(value())} = <b>$${fmtN(income())}/s</b><br>Slowest machine: <b>${MACH[bn][0]}</b> \u2014 tap machines to boost them (Space boosts all)` }]
      .concat(MACH.map((m, i) => { const lv = S.lv[i], prevOk = i === 0 || S.lv[i - 1];
        if (!lv) return { k: 'm' + i, ic: { img: machIcon(i) }, n: m[0], d: 'Turns ' + (i ? MACH[i - 1][1] : 'rock') + ' into ' + m[1] + ' ($' + m[2] + ')', lock: !prevOk, b: { t: '$' + fmtN(m[5]), s: 'unlock', cls: 'g', dis: !prevOk || S.money < m[5], fn: () => { if (S.money < m[5] || !prevOk) return; S.money -= m[5]; S.lv[i] = 1; save(); U.toast(m[0] + ' online! Now shipping ' + m[1] + 's'); } } };
        const c = upCost(i); return { k: 'm' + i, ic: { img: machIcon(i) }, n: m[0] + (i === bn ? ' \u26a0' : ''), lv: 'Lv ' + lv, d: rate(i).toFixed(2) + ' ' + m[1].toLowerCase() + 's/s' + (S.boost[i] > 0 ? ' \u00b7 boosted ' + Math.ceil(S.boost[i]) + 's' : ''), bar: rate(i) / Math.max(...MACH.map((_, k) => rate(k))), b: { t: '$' + fmtN(c), s: 'upgrade', dis: S.money < c, fn: () => { if (S.money < c) return; S.money -= c; S.lv[i]++; save(); } }, b2: { t: 'Boost', cls: 'b', fn: () => tapMachine(i) } }; })); };
  U.tabFns.Research = () => [{ k: 'rp', html: `<b>${fmtN(Math.floor(S.rp))} research points</b> \u2014 earned from every product shipped (better products give more).` }]
    .concat(RES.map(r => { const own = has(r[0]), ok = r[4].every(has); return { k: 'r' + r[0], ic: { c: own ? '#3fd65a' : ok ? '#3d7bff' : '#5a6070', t: own ? '\u2713' : 'R' }, n: r[1], d: r[2] + (ok || own ? '' : ' \u00b7 needs ' + r[4].map(k => RES.find(x => x[0] === k)[1]).join(' + ')), lock: !ok && !own, b: own ? { t: 'Done', cls: 'g', dis: true } : { t: fmtN(r[3]) + ' RP', dis: !ok || S.rp < r[3], fn: () => { if (!ok || S.rp < r[3]) return; S.rp -= r[3]; S.res[r[0]] = 1; save(); U.toast('Researched: ' + r[1] + '!'); } } }; }));
  U.tabFns.More = () => moreItems(U, { scoreName: 'total money earned', score: S.total, extra: `Products shipped <b>${fmtN(Math.floor(S.shipped))}</b> \u00b7 Research <b>${Object.keys(S.res).length}/${RES.length}</b><br>`, end: () => { save(); G0.over(Math.floor(S.total), 'Shift saved'); }, reset: () => { S = fresh(); mach.forEach(o => o.lv = -1); items = []; save(); U.toast('A fresh factory floor!'); U.show('Machines'); } });
  U.tabs(['Machines', 'Research', 'More']);
}
function placeCam() { const r = U.dockRect(), a = G0.aspect * (innerWidth - r.side) / innerWidth, ph = a < 0.8; if (ph) { G0.camera.position.set(-27, 29, 22); G0.camera.lookAt(2.2, 0.6, -0.6); } else { const d = Math.max(0.9, 1.32 / a); G0.camera.position.set(1.4 - 3 * d, 11 * d + 3, 17 * d + 2); G0.camera.lookAt(1.4, 0.5, -2.2); } frameCam(G0, U); }
game({
  id: ID, title: 'Gear Works', sky: 0x8fd3ff, fov: 42, shadows: false,
  howto: 'Rock rides the conveyor through your machines and ships from the dock. Unlock machines to make better products, upgrade the slowest one, tap machines to boost them (<b>Space</b> boosts every machine) and spend research points on the tech tree. Catch the GOLD GEAR when it rolls down the belt for a big cash bonus. The factory keeps running while you\u2019re away.<br><b>Keys:</b> ←/→ pick a machine · Enter boost it · U upgrade/unlock it · G catch the gold gear · Space boost all · 1–3 tabs · Tab + Enter use the side panel.',
  keys: '[←/→] machine · [Enter] boost · [U] upgrade · [G] gold gear · [Space] boost all · [1-3] tabs',
  init(G) {
    G0 = G; S = Object.assign(fresh(), loadS(ID) || {}); buildWorld(G); syncMachines();
    U = mkUI(); U.chips([['m', '#3fd65a'], ['r', '#b49cff'], ['p', '#ffb000']]); tabs(); U.show('Machines');
    G.onResize = placeCam; placeCam();
    G.onTap((nx, ny) => { ray.setFromCamera(new T.Vector2(nx, ny), G.camera); let best = -1, bd = 2.4; mach.forEach((o, i) => { const d = ray.ray.distanceToPoint(new T.Vector3(STX(i), 1.4, 0)); if (d < bd) { bd = d; best = i; } }); if (best >= 0) tapMachine(best); });
    selM = new T.Group(); { const rm = new T.MeshBasicMaterial({ color: 0xffe14a, transparent: true, opacity: 0.9 }); const ring = new T.Mesh(new T.TorusGeometry(1.7, 0.07, 8, 40), rm); ring.rotation.x = Math.PI / 2; selM.add(ring); const ar = new T.Mesh(new T.ConeGeometry(0.3, 0.6, 4), rm); ar.rotation.x = Math.PI; ar.position.y = 4.4; selM.add(ar); } G.scene.add(selM);
    goldM = new T.Mesh(new T.TorusGeometry(0.28, 0.12, 8, 12), new T.MeshStandardMaterial({ color: 0xffd23f, emissive: 0xffa000, emissiveIntensity: 0.8, metalness: 0.6, roughness: 0.3 })); goldM.visible = false; G.scene.add(goldM);
    G.onTap((nx, ny) => { if (!gold) return; ray.setFromCamera(new T.Vector2(nx, ny), G.camera); if (ray.ray.distanceToPoint(new T.Vector3(gold.x, BY + 0.4, 0)) < 1.4) grabGold(); });
    G.onPress(k => { if (k === 'act') { for (let i = 0; i < 5; i++) if (S.lv[i]) boost(i, 1.5); burst(new T.Vector3(0, 3, 0), 0xffd23f, 10); G.fx.sfx('dash'); G.fx.shake(0.15); }
      if (k === 'left') { sel = (sel + 4) % 5; G.fx.sfx('step'); } if (k === 'right') { sel = (sel + 1) % 5; G.fx.sfx('step'); } });
    addEventListener('keydown', e => { if (G.state !== 'play' || e.repeat) return; const a = document.activeElement, inPanel = a && a.tagName === 'BUTTON' && U.root.contains(a);
      if ((e.code === 'Enter' || e.code === 'Space' || e.code === 'NumpadEnter') && inPanel) { a.click(); e.preventDefault(); e.stopImmediatePropagation(); return; }
      if (e.code === 'Enter' || e.code === 'NumpadEnter') { tapMachine(sel); e.preventDefault(); e.stopImmediatePropagation(); return; }
      if (e.code === 'KeyU') upgradeSel();
      if (e.code === 'KeyG') { if (!grabGold()) U.toast('No gold gear on the belt right now'); }
      const m = /^Digit([1-3])$/.exec(e.code); if (m) { U.show(['Machines', 'Research', 'More'][+m[1] - 1]); G.fx.sfx('tap'); }
      if (e.code === 'Escape' && inPanel) a.blur(); }, true);
    addEventListener('pagehide', () => { save(); bumpBest(ID, S.total); });
    document.addEventListener('visibilitychange', () => { if (document.hidden) { save(); bumpBest(ID, S.total); } });
    setInterval(() => { if (G.state === 'play') U.refresh(); }, 300);
  },
  start(G) {
    S = Object.assign(fresh(), loadS(ID) || {}); S.boost = [0, 0, 0, 0, 0];
    const cap = has('night') ? 4 * 3600 : 2 * 3600, pct = has('night') ? 0.75 : 0.5, away = Math.min((Date.now() - (S.t || Date.now())) / 1000, cap);
    if (away > 30) { const v = income() * away * pct; S.money += v; S.total += v; S.rp += flow() * away * pct * (lastM() + 1) * 0.08; S.shipped += flow() * away * pct; if (v >= 1) setTimeout(() => U.toast('Welcome back! The night crew earned $' + fmtN(v) + ' (' + fmtT(away) + ')', 3800), 300); }
    mach.forEach(o => o.lv = -1); syncMachines(); save(); placeCam(); U.show('Machines');
    window.__dbg = { get s() { return JSON.parse(JSON.stringify(S)); }, set(o) { Object.assign(S, o); }, flow, income, bottleneck, tapMachine, tick(sec) { for (let k = 0; k < sec * 10; k++) { econ(0.1); simItems(0.1); } }, scr: i => scr(new T.Vector3(STX(i), 1.4, 0)), items: () => items.length, get sel() { return sel; }, get gold() { return !!gold; }, spawnGold() { goldT = 0; } };
  },
  update(G, dt, t) {
    econ(dt); simItems(dt); fx(dt, t);
    selM.visible = true; selM.position.set(STX(sel), 0.15, 0); selM.children[0].rotation.z = t; selM.children[1].position.y = 4.4 + Math.sin(t * 5) * 0.2; selM.children[0].material.color.set(S.lv[sel] ? 0xffe14a : 0x9aa3b5);
    goldT -= dt; if (!gold && goldT <= 0) { gold = { x: STX(0) - 0.3 }; goldT = 25 + Math.random() * 15; goldM.visible = true; U.toast('A GOLD GEAR is on the belt \u2014 tap it (or press G)!'); G.fx.sfx('select'); }
    if (gold) { gold.x += 1.6 * dt; goldM.position.set(gold.x, BY + 0.45 + Math.abs(Math.sin(t * 6)) * 0.15, 0.55); goldM.rotation.set(t * 2, t * 3, 0); if (Math.random() < dt * 10) burst(goldM.position, 0xffe58a, 1); if (gold.x >= DOCKX - 1) { gold = null; goldM.visible = false; } }
    saveT += dt; if (saveT > 3) { saveT = 0; save(); }
    U.chip('m', '$' + fmtN(S.money) + ' \u00b7 +' + fmtN(income()) + '/s'); U.chip('r', fmtN(Math.floor(S.rp)) + ' RP'); U.chip('p', MACH[lastM()][1] + 's ' + flow().toFixed(2) + '/s');
    G.setScore(Math.floor(S.total), '$' + fmtN(S.money));
    U.alert('Research', RES.some(r => !has(r[0]) && r[4].every(has) && S.rp >= r[3]));
  },
  idle(G, dt, t) { fx(dt, t); if (selM) selM.visible = false; },
});
