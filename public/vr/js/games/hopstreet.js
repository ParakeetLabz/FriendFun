// Hop Street — endless hopping across roads, rivers and rails with Pip the puffball.
import { game, rand, pick } from '../vr.js?v=1';
// ---- local visual helpers (self-contained) ----
const _geo = {}, _mat = {};
function rgeo(T, w, h, d, r) { const k = w + ',' + h + ',' + d + ',' + r; return _geo[k] || (_geo[k] = new T.RoundedBoxGeometry(w, h, d, 2, Math.min(r, w / 2 - 0.001, h / 2 - 0.001, d / 2 - 0.001))); }
function lmat(T, color, emi) { const k = color + ':' + (emi || 0); return _mat[k] || (_mat[k] = new T.MeshLambertMaterial({ color, emissive: emi || 0 })); }
// rounded voxel part
function rb(G, w, h, d, color, x = 0, y = 0, z = 0, parent, r = 0.12, emi) {
  const m = new G.T.Mesh(rgeo(G.T, w, h, d, r), lmat(G.T, color, emi)); m.position.set(x, y, z); (parent || G.scene).add(m); return m;
}
// googly eyes facing +z of parent
function eyes(G, parent, x, y, z, gap, s = 0.3) {
  const T = G.T, out = [];
  for (const sx of [-1, 1]) { const e = rb(G, s, s * 1.15, s * 0.5, 0xffffff, x + sx * gap / 2, y, z, parent, s * 0.2);
    const p = rb(G, s * 0.55, s * 0.62, s * 0.2, 0x15151f, 0, -s * 0.08, s * 0.22, e, s * 0.12);
    rb(G, s * 0.18, s * 0.18, s * 0.08, 0xffffff, s * 0.12, s * 0.12, s * 0.1, p, 0.02); out.push(e); }
  return out;
}
// gradient sky dome (follow camera each frame with sky.position.copy(camera.position))
function skyDome(G, top, mid, bot) {
  const T = G.T, c = document.createElement('canvas'); c.width = 4; c.height = 256; const g = c.getContext('2d');
  const gr = g.createLinearGradient(0, 0, 0, 256); gr.addColorStop(0, top); gr.addColorStop(0.5, mid); gr.addColorStop(1, bot || mid); g.fillStyle = gr; g.fillRect(0, 0, 4, 256);
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace;
  const m = new T.Mesh(new T.SphereGeometry(280, 24, 16), new T.MeshBasicMaterial({ map: t, side: T.BackSide, fog: false, depthWrite: false }));
  m.renderOrder = -1; G.scene.add(m); return m;
}
let _shGeo, _shMat;
function blobShadow(G, r, parent, op = 0.28) {
  const T = G.T; _shGeo = _shGeo || new T.CircleGeometry(1, 18); _shMat = _shMat || new T.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: op, depthWrite: false });
  const m = new T.Mesh(_shGeo, _shMat); m.rotation.x = -Math.PI / 2; m.scale.setScalar(r); (parent || G.scene).add(m); return m;
}
// particle bursts: one InstancedMesh pool
function particles(G, max = 260, size = 0.25) {
  const T = G.T, im = new T.InstancedMesh(new T.BoxGeometry(size, size, size), new T.MeshBasicMaterial({ color: 0xffffff }), max);
  im.frustumCulled = false; G.scene.add(im); const P = [], d = new T.Object3D(), col = new T.Color();
  for (let i = 0; i < max; i++) { P.push({ life: 0, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, s: 1 }); im.setColorAt(i, col.set(0xffffff)); }
  let next = 0;
  const api = {
    mesh: im, grav: 14,
    burst(x, y, z, color, n = 12, sp = 6, up = 4, s = 1) { for (let k = 0; k < n; k++) { const p = P[next]; im.setColorAt(next, col.set(Array.isArray(color) ? color[k % color.length] : color)); next = (next + 1) % max;
      p.life = 0.6 + Math.random() * 0.5; p.x = x; p.y = y; p.z = z; const a = Math.random() * 6.283, v = sp * (0.4 + Math.random() * 0.6);
      p.vx = Math.cos(a) * v; p.vz = Math.sin(a) * v; p.vy = up * (0.5 + Math.random()); p.s = s * (0.6 + Math.random() * 0.8); } im.instanceColor.needsUpdate = true; },
    clear() { for (const p of P) p.life = 0; },
    update(dt) { for (let i = 0; i < max; i++) { const p = P[i];
      if (p.life > 0) { p.life -= dt; p.vy -= api.grav * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; const s = Math.max(0, Math.min(1, p.life * 2)) * p.s; d.position.set(p.x, p.y, p.z); d.rotation.set(p.life * 7, p.life * 5, 0); d.scale.set(s, s, s); }
      else { d.position.set(0, -999, 0); d.scale.set(0.001, 0.001, 0.001); }
      d.updateMatrix(); im.setMatrixAt(i, d.matrix); } im.instanceMatrix.needsUpdate = true; },
  };
  return api;
}
function cloud(G, x, y, z, s = 1, parent) {
  const g = new G.T.Group(); g.position.set(x, y, z); g.scale.setScalar(s);
  rb(G, 3, 1.2, 1.6, 0xffffff, 0, 0, 0, g, 0.5); rb(G, 1.8, 1.4, 1.4, 0xf4f7ff, -0.6, 0.6, 0, g, 0.5); rb(G, 1.4, 1, 1.2, 0xffffff, 0.9, 0.45, 0.1, g, 0.4);
  (parent || G.scene).add(g); return g;
}
function tree(G, x, z, s = 1, parent, c1 = 0x3fae4a, c2 = 0x2e8b3d) {
  const g = new G.T.Group(); g.position.set(x, 0, z); g.scale.setScalar(s);
  rb(G, 0.5, 1.4, 0.5, 0x8a5a33, 0, 0.7, 0, g, 0.08); rb(G, 1.8, 1.2, 1.8, c1, 0, 1.9, 0, g, 0.25); rb(G, 1.2, 0.9, 1.2, c2, 0, 2.8, 0, g, 0.22);
  (parent || G.scene).add(g); return g;
}
// ---- end helpers ----
// test hook: advance game logic quickly without rendering (used by headless tests only)
function testHook(G, O) { window.__tick = (n, dt = 1 / 30) => { for (let i = 0; i < n && G.state === 'play'; i++) O.update(G, dt, performance.now() / 1000 + i * dt); return G.state; }; }

const W = 6, VIEW = 24;
let streak = 0, lastNew = 0, clock = 0, fogW, rows, world, pip, body, P, px, prow, hop, maxRow, coins, scroll, drift, idleT, sky, pfx, dead, hudEl, queue, onLog, camX, splashT;
const CAR_C = [0xff4d6d, 0x3d7bff, 0xffd23f, 0x21d4c4, 0x8a5cff, 0xff8a3d, 0xffffff];
function rowType(r) {
  if (r < 3) return 'grass';
  const prev = rows.get(r - 1)?.type;
  const x = Math.random(), d = Math.min(1, r / 120);
  if (prev === 'river' && x < 0.45) return 'river';
  if (prev === 'road' && x < 0.5) return 'road';
  if (x < 0.32) return 'grass'; if (x < 0.62 + d * 0.05) return 'road'; if (x < 0.86) return 'river'; return 'rail';
}
function mkCar(G, color, truck) {
  const g = new G.T.Group();
  if (truck) { rb(G, 1.1, 1.0, 0.95, color, 1.15, 0.65, 0, g, 0.15); rb(G, 0.5, 0.45, 0.85, 0x9fd8ff, 1.45, 0.82, 0, g, 0.08); rb(G, 2.2, 1.25, 1.0, 0xeeeeee, -0.5, 0.78, 0, g, 0.1); rb(G, 2.0, 0.08, 1.02, color, -0.5, 1.0, 0, g, 0.02); }
  else { rb(G, 1.7, 0.5, 0.95, color, 0, 0.45, 0, g, 0.18); rb(G, 0.95, 0.42, 0.85, 0xcfe8ff, -0.1, 0.86, 0, g, 0.14); rb(G, 0.98, 0.08, 0.88, color, -0.1, 1.08, 0, g, 0.03); rb(G, 0.06, 0.12, 0.22, 0xfff6c0, 0.86, 0.48, 0.28, g, 0.02); rb(G, 0.06, 0.12, 0.22, 0xfff6c0, 0.86, 0.48, -0.28, g, 0.02); }
  const L = truck ? 1.7 : 0.85;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const w = rb(G, 0.42, 0.42, 0.18, 0x1e2230, sx * L * 0.62, 0.22, sz * 0.48, g, 0.12); }
  return { g, L: truck ? 1.7 : 0.9 };
}
function mkLog(G, len) {
  const g = new G.T.Group(); const m = new G.T.Mesh(new G.T.CylinderGeometry(0.42, 0.42, len, 10), lmat(G.T, 0x8a5a33)); m.rotation.z = Math.PI / 2; m.position.y = 0.1; g.add(m);
  for (const s of [-1, 1]) { const e = new G.T.Mesh(new G.T.CylinderGeometry(0.36, 0.36, 0.04, 10), lmat(G.T, 0xd9a86a)); e.rotation.z = Math.PI / 2; e.position.set(s * len / 2, 0.1, 0); g.add(e); }
  rb(G, len * 0.6, 0.06, 0.2, 0x6e4526, 0, 0.5, 0.1, g, 0.02);
  return g;
}
function addRow(G, r) {
  const type = rowType(r), g = new G.T.Group(); g.position.z = -r; world.add(g);
  const row = { type, g, block: new Set(), movers: [], coin: null };
  if (type === 'grass') {
    rb(G, 40, 0.5, 1, r % 2 ? 0x8fd36a : 0x84c95f, 0, -0.25, 0, g, 0.02);
    rb(G, 30, 0.52, 1.02, r % 2 ? 0x6fb04e : 0x669f48, -W - 15.5, -0.24, 0, g, 0.02); rb(G, 30, 0.52, 1.02, r % 2 ? 0x6fb04e : 0x669f48, W + 15.5, -0.24, 0, g, 0.02);
    for (let x = -W - 6; x <= W + 6; x++) {
      const edge = Math.abs(x) > W;
      if ((edge && Math.random() < 0.6) || (!edge && r > 2 && x !== 0 && Math.random() < 0.18) || (!edge && r > 2 && Math.random() < 0.06)) {
        if (Math.random() < 0.75) { const t = tree(G, x, 0, rand(0.42, 0.62), g, pick([0x3fae4a, 0x58c24f, 0x7cc94a]), 0x2e8b3d); t.rotation.y = rand(0, 1); }
        else rb(G, 0.8, rand(0.5, 0.8), 0.8, 0x9aa0ad, x, 0.25, 0, g, 0.2);
        if (!edge) row.block.add(x);
      } else if (!edge && Math.random() < 0.06) { for (let k = 0; k < 3; k++) rb(G, 0.08, 0.2, 0.08, pick([0xff6fae, 0xffd23f, 0xffffff]), x + rand(-0.3, 0.3), 0.1, rand(-0.3, 0.3), g, 0.02); }
    }
    if (r > 4 && Math.random() < 0.18) { let x; for (let k = 0; k < 6; k++) { x = (rand(-W, W + 1)) | 0; if (!row.block.has(x)) break; } if (!row.block.has(x)) { const c = new G.T.Group(); c.position.set(x, 0.55, 0); const m = new G.T.Mesh(new G.T.CylinderGeometry(0.28, 0.28, 0.08, 16), lmat(G.T, 0xffd23f, 0x5a4400)); m.rotation.x = Math.PI / 2; c.add(m); g.add(c); row.coin = { x, m: c }; } }
  } else if (type === 'road') {
    rb(G, 40, 0.5, 1, 0x4a4f5e, 0, -0.27, 0, g, 0.02);
    for (let x = -18; x < 18; x += 2) rb(G, 0.8, 0.02, 0.08, 0xdfe3ea, x, 0.0, 0.48, g, 0.01);
    const dir = Math.random() < 0.5 ? 1 : -1, sp = rand(2.2, 4.2) + Math.min(3, r / 60), truck = Math.random() < 0.3, color = pick(CAR_C);
    const n = truck ? 2 : pick([2, 3, 3]), gap = 26 / n;
    for (let i = 0; i < n; i++) { const c = mkCar(G, Math.random() < 0.5 ? color : pick(CAR_C), truck); c.g.rotation.y = dir > 0 ? 0 : Math.PI; g.add(c.g); row.movers.push({ g: c.g, x: -13 + i * gap + rand(0, gap * 0.4), L: c.L, sp: sp * dir }); }
  } else if (type === 'river') {
    const wm = new G.T.Mesh(new G.T.BoxGeometry(40, 0.4, 1), new G.T.MeshLambertMaterial({ color: 0x3aa7e8, transparent: true, opacity: 0.92 })); wm.position.y = -0.45; g.add(wm);
    for (let i = 0; i < 6; i++) rb(G, rand(0.3, 0.9), 0.02, 0.06, 0xbfeaff, rand(-12, 12), -0.24, rand(-0.4, 0.4), g, 0.01);
    if (Math.random() < 0.25 && rows.get(r - 1)?.type !== 'river') { // lily pads
      for (let x = -W; x <= W; x++) if (Math.random() < 0.4 || x === 0) { const pad = new G.T.Mesh(new G.T.CylinderGeometry(0.42, 0.42, 0.06, 12), lmat(G.T, 0x3fae4a)); pad.position.set(x, -0.2, 0); g.add(pad); row.movers.push({ g: pad, x, L: 0.45, sp: 0, pad: true }); }
    } else {
      const dir = Math.random() < 0.5 ? 1 : -1, sp = rand(1.4, 2.8), len = pick([2, 3, 3, 4]), n = Math.ceil(26 / (len + 2.6));
      for (let i = 0; i < n; i++) { const lg = mkLog(G, len); g.add(lg); row.movers.push({ g: lg, x: -13 + i * (26 / n) + rand(0, 0.8), L: len / 2, sp: sp * dir, log: true }); }
    }
  } else { // rail
    rb(G, 40, 0.5, 1, 0x8a7a6a, 0, -0.27, 0, g, 0.02);
    for (let x = -18; x < 18; x += 0.9) rb(G, 0.25, 0.06, 0.9, 0x6a4a30, x, 0.0, 0, g, 0.02);
    for (const z of [-0.25, 0.25]) rb(G, 40, 0.07, 0.08, 0xc0c4cc, 0, 0.06, z, g, 0.02);
    const post = new G.T.Group(); post.position.set(W + 0.8, 0, 0.42); g.add(post); rb(G, 0.12, 1.4, 0.12, 0x333344, 0, 0.7, 0, post, 0.03); const lamp = rb(G, 0.3, 0.3, 0.2, 0x551111, 0, 1.45, 0, post, 0.08);
    row.lamp = lamp; row.lampOn = new G.T.MeshLambertMaterial({ color: 0xff2222, emissive: 0xff0000 }); row.lampOff = lamp.material;
    const train = new G.T.Group(); g.add(train); const tc = pick([0x3d7bff, 0xff4d6d, 0x21d4c4]);
    for (let i = 0; i < 6; i++) { rb(G, 2.6, 1.3, 0.95, i ? tc : 0xffd23f, -i * 2.75, 0.8, 0, train, 0.15); rb(G, 2.2, 0.3, 0.97, 0xcfe8ff, -i * 2.75, 1.05, 0, train, 0.05); }
    rb(G, 0.6, 0.6, 0.7, 0x333344, 1.2, 1.65, 0, train, 0.1);
    const dir = Math.random() < 0.5 ? 1 : -1; train.rotation.y = dir > 0 ? 0 : Math.PI;
    row.train = { g: train, dir, x: 99, t: rand(1.5, 5), L: 8.5 };
  }
  rows.set(r, row);
}
function cellFree(r, x) { const row = rows.get(r); if (!row) return false; if (Math.abs(x) > W) return row.type === 'river'; if (row.type === 'grass' && row.block.has(x)) return false; return true; }
function tryHop(G, dir) {
  if (dead || hop) { if (!dead) queue = dir; return; }
  let nx = Math.round(px), nr = prow;
  if (onLog) nx = px; // keep fractional when riding
  if (dir === 'up') nr++; else if (dir === 'down') nr--; else if (dir === 'left') nx = Math.round(px) - 1; else if (dir === 'right') nx = Math.round(px) + 1;
  if (dir === 'up' || dir === 'down') { const tr = rows.get(nr); if (tr && tr.type !== 'river') nx = Math.round(px); }
  if (nr < maxRow - 4) return;
  if (!cellFree(nr, Math.round(nx)) && rows.get(nr)?.type !== 'river') { pip.rotation.y = dirAng(dir); body.scale.set(1.1, 0.85, 1.1); return; }
  if (rows.get(nr)?.type !== 'river' && Math.abs(Math.round(nx)) > W) return;
  hop = { t: 0, fx: px, fr: prow, tx: nx, tr: nr }; pip.rotation.y = dirAng(dir); idleT = 0; onLog = null; G.fx.sfx('step');
}
const dirAng = d => ({ up: Math.PI, down: 0, left: -Math.PI / 2, right: Math.PI / 2 })[d];
function die(G, msg, how) {
  if (dead) return; dead = how; splashT = 0;
  G.fx.sfx(how === 'splash' ? 'hurt' : 'hit'); G.fx.shake(how === 'train' ? 1.8 : 1); G.fx.flash(how === 'splash' ? '#3aa7e8' : '#ff4d6d', 0.3); G.fx.buzz(120);
  if (how === 'squash') { body.scale.set(1.5, 0.18, 1.5); pfx.burst(P.position.x, 0.4, P.position.z, [0xfff2d6, 0xffb3c6, 0xffffff], 18, 5, 4, 1); }
  if (how === 'splash') pfx.burst(P.position.x, 0, P.position.z, [0xbfeaff, 0xffffff, 0x3aa7e8], 26, 4, 7, 1.1);
  if (how === 'train') pfx.burst(P.position.x, 0.6, P.position.z, [0xfff2d6, 0xffffff, 0xffd23f], 30, 12, 6, 1.2);
  if (how === 'swoop') pfx.burst(P.position.x, 0.6, P.position.z, [0x9aa0ad, 0xffffff], 20, 6, 6, 1);
  setTimeout(() => G.over(maxRow + coins * 5, msg), 450);
}
let O; const G0 = game(O = {
  id: 'hopstreet', title: 'Hop Street', sky: 0x9ad4ff, fov: 42, swipe: true, tapIsAct: true,
  howto: 'Help Pip the puffball hop as far as possible! Dodge cars and trains, ride logs across rivers, grab coins (+5).<br>Tap / ▲ / Space = hop forward · swipe or arrows to turn. Don\'t dawdle — the fog creeps up behind you!<br>Quick forward hops build a <b>hop streak</b> — every 5 pays a bonus coin.',
  keys: '[W] / [↑] / [Space] hop forward · [A] [D] / [←] [→] side-step · [S] / [↓] back',
  padL: ['left', 'right'], padR: ['down', 'up'],
  init(G) {
    const { T, scene } = G;
    sky = skyDome(G, '#5fb0ff', '#c6eaff', '#eef8ff'); pfx = particles(G, 200, 0.2);
    world = new T.Group(); scene.add(world); rows = new Map();
    // Pip
    P = new T.Group(); scene.add(P); pip = new T.Group(); P.add(pip); body = new T.Group(); pip.add(body);
    rb(G, 0.78, 0.7, 0.78, 0xfff2d6, 0, 0.38, 0, body, 0.28);
    rb(G, 0.5, 0.3, 0.1, 0xffe0b0, 0, 0.3, 0.38, body, 0.08);
    for (const s of [-1, 1]) { rb(G, 0.2, 0.26, 0.12, 0xffb3c6, s * 0.24, 0.8, 0, body, 0.06); rb(G, 0.14, 0.12, 0.14, 0xffb3c6, s * 0.3, 0.32, 0.36, body, 0.05); rb(G, 0.14, 0.1, 0.2, 0xffc890, s * 0.2, 0.04, 0.1, body, 0.04); }
    const f = new T.Group(); f.position.set(0, 0.5, 0.4); body.add(f); eyes(G, f, 0, 0, 0, 0.3, 0.17);
    rb(G, 0.1, 0.07, 0.06, 0xff7a9a, 0, -0.08, 0.02, f, 0.02);
    rb(G, 0.22, 0.22, 0.18, 0xffffff, 0, 0.3, -0.42, body, 0.08);
    rb(G, 0.06, 0.2, 0.06, 0x8a5a33, 0, 0.82, 0.05, body, 0.02); rb(G, 0.2, 0.06, 0.12, 0x58c24f, 0.08, 0.94, 0.05, body, 0.03);
    blobShadow(G, 0.42, P, 0.3).position.y = 0.02;
    pip.rotation.y = Math.PI;
    fogW = new T.Group(); scene.add(fogW);
    for (let i = 0; i < 3; i++) { const m = new T.Mesh(new T.BoxGeometry(60, 6, 1.4), new T.MeshBasicMaterial({ color: 0xf2f6ff, transparent: true, opacity: 0.35 + i * 0.2, depthWrite: false })); m.position.set(0, 2, 1.4 * i); fogW.add(m); }
    for (let i = 0; i < 14; i++) cloud(G, rand(-14, 14), rand(0.5, 2), rand(-0.5, 2.5), rand(0.6, 1), fogW);
    G.onPress(k => { if (k === 'act') tryHop(G, 'up'); else tryHop(G, k); });
    hudEl = document.createElement('div'); hudEl.style.cssText = 'position:fixed;top:62px;right:12px;z-index:5;background:rgba(20,27,51,.8);border-radius:10px;padding:5px 10px;font:800 13px system-ui;color:#ffd23f;pointer-events:none';
    document.body.append(hudEl);
    this.reset(G);
  },
  reset(G) {
    G.clear(world); rows.clear(); for (let r = -6; r < VIEW; r++) addRow(G, r);
    streak = 0; lastNew = 0; clock = 0; px = 0; prow = 0; hop = null; maxRow = 0; coins = 0; scroll = -2; drift = 0; idleT = 0; dead = null; queue = null; onLog = null; camX = 0;
    P.position.set(0, 0, 0); body.scale.set(1, 1, 1); P.visible = true; pip.rotation.y = Math.PI; hudEl.textContent = '● 0';
  },
  start(G) { this.reset(G); pfx.clear(); },
  idle(G, dt, t) { if (G.state !== 'over') { body.position.y = Math.abs(Math.sin(t * 3)) * 0.2; pip.rotation.y = Math.PI + Math.sin(t) * 0.5; } moveRows(G, dt, false); camFollow(G, dt); pfx.update(dt); },
  update(G, dt, t) {
    moveRows(G, dt, true); pfx.update(dt); clock += dt;
    if (dead) { if (dead === 'splash') { P.position.y -= dt * 2; } if (dead === 'swoop') { P.position.y += dt * 10; P.position.z += dt * 6; } camFollow(G, dt); return; }
    if (hop) {
      hop.t += dt / 0.13; const k = Math.min(1, hop.t);
      px = hop.fx + (hop.tx - hop.fx) * k; const z = hop.fr + (hop.tr - hop.fr) * k;
      P.position.set(px, Math.sin(k * Math.PI) * 0.55, -z); body.scale.set(1 - Math.sin(k * Math.PI) * 0.12, 1 + Math.sin(k * Math.PI) * 0.18, 1);
      if (k >= 1) { prow = hop.tr; px = hop.tx; hop = null; land(G); if (dead) return; if (queue) { const q = queue; queue = null; tryHop(G, q); } }
    } else { body.scale.x += (1 - body.scale.x) * Math.min(1, dt * 12); body.scale.y += (1 - body.scale.y) * Math.min(1, dt * 12); body.scale.z = body.scale.x;
      if (onLog) { px += onLog.sp * dt; P.position.x = px; if (Math.abs(px) > W + 1.2) { die(G, 'Swept downstream!', 'splash'); return; } }
      P.position.set(px, onLog ? 0.15 : 0, -prow);
    }
    // hazards on current row (car / train)
    const rr = hop && hop.t > 0.5 ? hop.tr : (hop ? hop.fr : prow), row = rows.get(rr);
    if (row && row.type === 'road') for (const m of row.movers) if (Math.abs(m.x - px) < m.L + 0.3) { die(G, 'Squashed by traffic!', 'squash'); return; }
    if (row && row.type === 'rail' && row.train && Math.abs(row.train.x - row.train.dir * 6.9 - px) < row.train.L + 0.4) { die(G, 'Flattened by a train!', 'train'); return; }
    // creeping fog
    if (maxRow > 0) drift = Math.min(1.6, 0.42 + maxRow * 0.006); scroll = Math.max(scroll + drift * dt, maxRow - 7);
    idleT += dt; if (prow < scroll - 2.2) { die(G, 'The fog swallowed Pip!', 'swoop'); return; }
    // generate / recycle rows
    for (let r = maxRow + 6; r < maxRow + VIEW; r++) if (!rows.has(r)) addRow(G, r);
    for (const [r, rw] of rows) if (r < maxRow - 12) { world.remove(rw.g); rows.delete(r); }
    G.setScore(maxRow + coins * 5); hudEl.textContent = '● ' + coins + (streak > 2 ? '  ⚡' + streak : '');
    camFollow(G, dt);
    window.__dbg = { row: prow, max: maxRow, x: +px.toFixed(2), coins, type: rows.get(prow)?.type, scroll: +scroll.toFixed(1) };
  },
});
function land(G) {
  const row = rows.get(prow);
  if (prow > maxRow) { maxRow = prow;
    if (clock - lastNew < 0.75) { streak++; if (streak % 5 === 0) { coins++; G.fx.combo(streak); G.fx.sfx('combo'); G.fx.pop('STREAK +5', px, 1.6, -prow, '#ffd23f'); } } else streak = 1;
    lastNew = clock; if (maxRow % 25 === 0) { G.fx.toast(maxRow + ' rows!'); G.fx.sfx('power'); } }
  if (row.type === 'river') {
    let best = null; for (const m of row.movers) if (Math.abs(m.x - px) < m.L + 0.1) best = m;
    if (!best) { die(G, 'Splash! Pip can\'t swim.', 'splash'); return; }
    if (best.pad) { px = best.x; onLog = null; } else onLog = best;
    pfx.burst(px, 0, -prow, 0xbfeaff, 5, 2, 2, 0.6);
  } else { px = Math.round(px); onLog = null; }
  if (row.coin && row.coin.x === px) { coins++; G.fx.sfx('coin'); G.fx.pop('+5', px, 1.4, -prow, '#ffd23f'); pfx.burst(px, 0.6, -prow, [0xffd23f, 0xffffff], 12, 4, 4, 0.8); row.g.remove(row.coin.m); row.coin = null; }
  P.position.set(px, 0, -prow);
}
function moveRows(G, dt, live) {
  for (const [r, row] of rows) {
    for (const m of row.movers) { if (!m.sp) { m.g.position.x = m.x; continue; } m.x += m.sp * dt; if (m.x > 14) m.x -= 28; if (m.x < -14) m.x += 28; m.g.position.x = m.x; }
    if (row.coin) { row.coin.m.rotation.y += dt * 3; row.coin.m.position.y = 0.55 + Math.sin(performance.now() / 200 + r) * 0.1; }
    if (row.train) { const tr = row.train;
      if (tr.x === 99) { tr.t -= dt; const warn = tr.t < 1.3; row.lamp.material = warn && Math.floor(tr.t * 6) % 2 ? row.lampOn : row.lampOff; if (tr.t <= 0) tr.x = -tr.dir * 26; tr.g.visible = false; }
      else { tr.g.visible = true; tr.x += tr.dir * 30 * dt; tr.g.position.x = tr.x; row.lamp.material = row.lampOn; if (Math.abs(tr.x) > 34) { tr.x = 99; tr.t = rand(3, 7); } }
    }
  }
}
function camFollow(G, dt) {
  fogW.position.z = -(scroll - 2.6);
  const narrow = G.aspect < 0.8, d = narrow ? 1.5 : 1;
  camX += (Math.max(-2, Math.min(2, P.position.x)) - camX) * Math.min(1, dt * 3);
  const cz = -Math.max(prow, scroll + 2);
  const tx = camX + 2.2 * d, ty = 10.5 * d, tz = cz + 8 * d;
  const c = G.camera.position; c.x += (tx - c.x) * Math.min(1, dt * 4); c.y += (ty - c.y) * Math.min(1, dt * 4); c.z += (tz - c.z) * Math.min(1, dt * 4);
  G.camera.lookAt(c.x - 2.2 * d, 0, c.z - 8 * d - 2.5); sky.position.copy(c);
}
// test helper: is hopping in a direction safe right now? (headless tests only)
window.__safe = dir => { const nr = prow + (dir === 'up' ? 1 : dir === 'down' ? -1 : 0), nx = Math.round(px) + (dir === 'left' ? -1 : dir === 'right' ? 1 : 0), row = rows.get(nr); if (!row) return false;
  if (row.type === 'grass') return !row.block.has(nx) && Math.abs(nx) <= W;
  if (row.type === 'road') return row.movers.every(m => Math.abs(m.x + m.sp * 0.15 - nx) > m.L + 1.0 && Math.abs(m.x + m.sp * 0.5 - nx) > m.L + 0.6);
  if (row.type === 'river') return row.movers.some(m => Math.abs(m.x + m.sp * 0.13 - (dir === 'up' || dir === 'down' ? px : nx)) < m.L - 0.15) ;
  if (row.type === 'rail') { const tr = row.train; return tr.x === 99 && tr.t > 1.4; } return false; };
testHook(G0, O);
