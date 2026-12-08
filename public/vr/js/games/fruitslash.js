// Fruit Slash — swipe to slice tossed voxel fruit. Avoid bombs! 3 misses and you're out.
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

let kb = { x: 0, y: 0, on: false, dx: 1, dy: 0 }, frenzyT = 0, queue = [], fruits, halves, splats, wall, ov, octx, trail, ptr, misses, score, combo, comboT, spawnT, wave, sky, pfx, msgEl, msgT, hudEl, V3, flashT, tm, dead;
const FR = {
  melon: { skin: 0x2f9a3d, flesh: 0xff4d6d, juice: 0xff4d6d, s: 1.25, pts: 1 },
  orange: { skin: 0xff9a1a, flesh: 0xffc04d, juice: 0xffa62e, s: 0.8, pts: 1 },
  apple: { skin: 0xe8243c, flesh: 0xfff2c8, juice: 0xfff2a8, s: 0.8, pts: 1 },
  lime: { skin: 0x7ad63a, flesh: 0xd8ff9a, juice: 0xb6ff8a, s: 0.7, pts: 1 },
  plum: { skin: 0x8a3dd6, flesh: 0xffd23f, juice: 0xc77dff, s: 0.72, pts: 1 },
  pine: { skin: 0xf2b630, flesh: 0xfff07a, juice: 0xfff07a, s: 1.05, pts: 2 },
  star: { skin: 0xffd23f, flesh: 0xfff7b0, juice: 0xffd23f, s: 0.9, pts: 5 },
};
function mkFruit(G, kind) {
  const T = G.T, f = FR[kind], g = new T.Group(), s = f.s;
  if (kind === 'melon') { rb(G, 1.6 * s, 1.25 * s, 1.25 * s, f.skin, 0, 0, 0, g, 0.45 * s); for (let i = -2; i <= 2; i++) rb(G, 0.12 * s, 1.27 * s, 1.27 * s, 0x1d6a2a, i * 0.3 * s, 0, 0, g, 0.44 * s); }
  else if (kind === 'pine') { rb(G, 0.95 * s, 1.3 * s, 0.95 * s, f.skin, 0, 0, 0, g, 0.3 * s); for (let i = 0; i < 4; i++) { const l = rb(G, 0.14 * s, 0.7 * s, 0.14 * s, 0x3fae4a, 0, 0.85 * s, 0, g, 0.05); l.rotation.set(Math.cos(i * 1.57) * 0.5, 0, Math.sin(i * 1.57) * 0.5); }
    for (let i = 0; i < 6; i++) rb(G, 0.12 * s, 0.12 * s, 0.05, 0xb07a1a, (i % 3 - 1) * 0.28 * s, ((i / 3) | 0) * 0.4 * s - 0.2 * s, 0.49 * s, g, 0.03); }
  else if (kind === 'star') { const m = new T.Mesh(new T.OctahedronGeometry(0.75 * s, 0), lmat(T, f.skin, 0x5a4400)); m.scale.set(1, 1, 0.45); g.add(m); }
  else { rb(G, 1.1 * s, 1.05 * s, 1.1 * s, f.skin, 0, 0, 0, g, 0.42 * s); rb(G, 0.08, 0.3 * s, 0.08, 0x6a4020, 0, 0.62 * s, 0, g, 0.03); const lf = rb(G, 0.3 * s, 0.06, 0.16 * s, 0x3fae4a, 0.16 * s, 0.66 * s, 0, g, 0.03); lf.rotation.z = -0.4;
    if (kind === 'orange' || kind === 'lime') for (let i = 0; i < 5; i++) rb(G, 0.06, 0.06, 0.02, 0xffffff, rand(-0.3, 0.3) * s, rand(-0.3, 0.3) * s, 0.55 * s, g, 0.01); }
  // shine
  const sh = new T.Mesh(new T.SphereGeometry(0.14 * s, 8, 6), new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.6 })); sh.position.set(-0.3 * s, 0.3 * s, 0.5 * s); g.add(sh);
  G.scene.add(g); return g;
}
function mkBomb(G) {
  const T = G.T, g = new T.Group();
  g.add(new T.Mesh(new T.SphereGeometry(0.62, 18, 12), new T.MeshLambertMaterial({ color: 0x1e1e2a, emissive: 0x0a0a10 })));
  rb(G, 0.34, 0.2, 0.34, 0x555566, 0, 0.62, 0, g, 0.06); const fuse = rb(G, 0.07, 0.35, 0.07, 0xc8a070, 0.05, 0.85, 0, g, 0.02); fuse.rotation.z = -0.3;
  const spark = new T.Mesh(new T.OctahedronGeometry(0.14, 0), new T.MeshBasicMaterial({ color: 0xffd23f })); spark.position.set(0.12, 1.04, 0); g.add(spark); g.userData.spark = spark;
  const fe = new T.Group(); fe.position.set(0, 0.1, 0.58); g.add(fe);
  for (const sx of [-1, 1]) { const e = rb(G, 0.22, 0.1, 0.05, 0xff3355, sx * 0.18, 0.05, 0, fe, 0.03); e.rotation.z = sx * -0.35; }
  rb(G, 0.24, 0.05, 0.05, 0xff3355, 0, -0.16, 0, fe, 0.02);
  G.scene.add(g); return g;
}
function toss(G, bomb) {
  const kind = bomb ? 'bomb' : (Math.random() < 0.05 ? 'star' : pick(['melon', 'orange', 'apple', 'lime', 'plum', 'pine', 'orange', 'apple']));
  const g = bomb ? mkBomb(G) : mkFruit(G, kind);
  const halfW = vw() * 0.8, x = rand(-halfW, halfW), apex = rand(vh() * 0.25, vh() * 0.85);
  const y0 = -vh() - 1.5, vy = Math.sqrt(2 * 16 * (apex - y0)), tflight = vy / 16;
  const vx = (rand(-halfW * 0.5, halfW * 0.5) - x) / tflight;
  g.position.set(x, y0, 0);
  fruits.push({ g, kind, bomb, x, y: y0, vx, vy, r: bomb ? 0.65 : FR[kind].s * 0.7, rs: [rand(-3, 3), rand(-3, 3), rand(-2, 2)], up: true });
}
const vh = () => Math.tan(25 * Math.PI / 180) * 14; // half visible height at z=0
const vw = () => vh() * Math.min(1.6, tm.aspect);
function say(t, c = '#fff') { msgEl.textContent = t; msgEl.style.color = c; msgEl.style.opacity = 1; msgEl.style.transform = 'scale(1.15)'; setTimeout(() => msgEl.style.transform = 'scale(1)', 120); msgT = 0.9; }
function slice(G, f, ang) {
  const T = G.T, d = FR[f.kind], s = d.s;
  fruits.splice(fruits.indexOf(f), 1); G.scene.remove(f.g);
  for (const side of [-1, 1]) { const h = new T.Group(); h.position.set(f.x, f.y, 0); h.rotation.z = ang;
    const inner = new T.Group(); inner.position.y = side * 0.25 * s; h.add(inner);
    rb(G, 1.1 * s, 0.5 * s, 1.0 * s, d.skin, 0, 0, 0, inner, 0.2 * s); rb(G, 0.95 * s, 0.04, 0.85 * s, d.flesh, 0, -side * 0.26 * s, 0, inner, 0.02);
    if (f.kind === 'melon') for (let i = 0; i < 4; i++) rb(G, 0.08, 0.02, 0.12, 0x111111, rand(-0.3, 0.3) * s, -side * 0.285 * s, rand(-0.25, 0.25) * s, inner, 0.01);
    G.scene.add(h); halves.push({ g: h, vx: f.vx * 0.4 - Math.sin(ang) * side * 3, vy: f.vy * 0.4 + Math.cos(ang) * side * 3, vr: side * rand(2, 5), t: 0 }); }
  pfx.burst(f.x, f.y, 0.5, [d.juice, d.flesh, 0xffffff], 16, 6, 4, 1.1);
  // splat on wall
  const sp = new T.Mesh(new T.CircleGeometry(rand(0.6, 1.1) * s, 9), new T.MeshBasicMaterial({ color: d.juice, transparent: true, opacity: 0.55, depthWrite: false })); sp.position.set(f.x, f.y, -3.9); sp.rotation.z = rand(0, 6); sp.scale.x = rand(1, 1.6); G.scene.add(sp); splats.push({ m: sp, t: 0 });
  const pts = d.pts * (frenzyT > 0 ? 2 : 1); score += pts; combo++; comboT = 0.28; G.fx.sfx(combo > 1 ? 'combo' : 'hit'); if (combo > 1) G.fx.combo(combo); { const [px, py] = toScreen(G, f.x, f.y, 0); G.fx.pop('+' + pts, px, py, frenzyT > 0 ? '#ff7ad9' : '#fff'); }
  if (f.kind === 'star') { say('STAR FRUIT! FRENZY x2', '#ffd23f'); frenzyT = 5; G.fx.sfx('power'); G.fx.flash('#ffd23f', 0.25); }
}
function boom(G, f) {
  dead = true; fruits.splice(fruits.indexOf(f), 1); G.scene.remove(f.g); flashT = 1; G.fx.sfx('boom'); G.fx.shake(1.5); G.fx.buzz(250);
  pfx.burst(f.x, f.y, 0.5, [0xffffff, 0xffd23f, 0xff8a3d, 0x333333], 50, 12, 6, 1.6);
  setTimeout(() => G.over(score, 'Boom! You sliced a bomb'), 500);
}
function segHit(ax, ay, bx, by, cx, cy, r) { const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy || 1; let t = ((cx - ax) * dx + (cy - ay) * dy) / l2; t = Math.max(0, Math.min(1, t)); const x = ax + dx * t - cx, y = ay + dy * t - cy; return x * x + y * y < r * r; }
function toScreen(G, x, y, z) { V3.set(x, y, z).project(G.camera); return [(V3.x + 1) / 2 * innerWidth, (1 - V3.y) / 2 * innerHeight]; }
function checkCut(G, ax, ay, bx, by) {
  if (dead || Math.hypot(bx - ax, by - ay) < 3) return;
  const pxPerUnit = innerHeight / (2 * vh());
  for (const f of fruits.slice()) { const [sx, sy] = toScreen(G, f.x, f.y, 0); if (segHit(ax, ay, bx, by, sx, sy, f.r * pxPerUnit + 6)) { if (f.bomb) return boom(G, f); slice(G, f, Math.atan2(-(by - ay), bx - ax)); } }
}
let O; const G0 = game(O = {
  id: 'fruitslash', title: 'Fruit Slash', sky: 0x2a1a12, fov: 50,
  keys: '[Arrows] move blade · hold [Space] + arrows to slash · [Shift] dash-slash', howto: 'Swipe (or click-drag) across flying fruit to slice it. Keyboard: arrows move the blade, hold Space while moving to cut, tap Space for a quick slash, Shift for a long dash-slash. A star fruit starts a FRENZY: double points for 5 s. Slice 3+ in one swipe for a combo bonus!<br>Never touch a bomb. Let 3 fruits drop and it\'s game over.',
  init(G) {
    const { T, scene, camera } = G; tm = G; V3 = new T.Vector3();
    camera.position.set(0, 0, 14); camera.lookAt(0, 0, 0);
    sky = skyDome(G, '#ffcf8a', '#d9884a', '#7a3a1a');
    // wooden dojo wall of planks
    wall = new T.Group(); scene.add(wall);
    for (let i = -14; i <= 14; i++) { const c = [0x8a5a33, 0x9a6a3e, 0x7e5030][(i + 30) % 3]; rb(G, 0.96, 30, 0.4, c, i, 0, -4.3, wall, 0.12); }
    for (const y of [-6, 6]) rb(G, 30, 0.4, 0.5, 0x5a3a20, 0, y, -4.0, wall, 0.1);
    for (let i = 0; i < 6; i++) { const lan = new T.Group(); lan.position.set((i - 2.5) * 5, 7.1, -3.6); wall.add(lan); rb(G, 0.9, 1.2, 0.9, 0xff4d3d, 0, 0, 0, lan, 0.35, 0x5a1000); rb(G, 0.5, 0.15, 0.5, 0x222222, 0, 0.66, 0, lan, 0.05); rb(G, 0.5, 0.15, 0.5, 0x222222, 0, -0.66, 0, lan, 0.05); }
    pfx = particles(G, 300, 0.22); pfx.grav = 12;
    fruits = []; halves = []; splats = [];
    ov = document.createElement('canvas'); ov.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:3'; document.body.appendChild(ov); octx = ov.getContext('2d');
    const fit = () => { ov.width = innerWidth * Math.min(2, devicePixelRatio || 1); ov.height = innerHeight * Math.min(2, devicePixelRatio || 1); }; fit(); addEventListener('resize', fit);
    trail = []; ptr = { down: false, x: 0, y: 0 };
    const el = G.renderer.domElement;
    el.addEventListener('pointerdown', e => { ptr.down = true; ptr.x = e.clientX; ptr.y = e.clientY; trail.push({ x: e.clientX, y: e.clientY, t: performance.now(), br: true }); });
    addEventListener('pointermove', e => { if (!ptr.down || G.state !== 'play') return; checkCut(G, ptr.x, ptr.y, e.clientX, e.clientY); ptr.x = e.clientX; ptr.y = e.clientY; trail.push({ x: e.clientX, y: e.clientY, t: performance.now() }); });
    addEventListener('pointerup', () => { ptr.down = false; }); addEventListener('pointercancel', () => { ptr.down = false; });
    // keyboard blade: arrows move it, Space = quick slash / hold to cut while moving, Shift = dash-slash
    const kslash = (ax, ay, bx, by) => { for (let i = 0; i <= 8; i++) trail.push({ x: ax + (bx - ax) * i / 8, y: ay + (by - ay) * i / 8, t: performance.now() + i * 4, br: i === 0 }); checkCut(G, ax, ay, bx, by); G.fx.sfx('dash'); };
    G.onPress(k => { kb.on = true; if (k === 'act') kslash(kb.x - 70 * kb.dx - 20 * kb.dy, kb.y - 70 * kb.dy + 20 * kb.dx, kb.x + 70 * kb.dx + 20 * kb.dy, kb.y + 70 * kb.dy - 20 * kb.dx);
      if (k === 'dash') { const nx = Math.max(0, Math.min(innerWidth, kb.x + kb.dx * 260)), ny = Math.max(70, Math.min(innerHeight, kb.y + kb.dy * 260)); kslash(kb.x, kb.y, nx, ny); kb.x = nx; kb.y = ny; } });
    hudEl = document.createElement('div'); hudEl.style.cssText = 'position:fixed;top:62px;right:12px;z-index:5;font:900 22px system-ui;pointer-events:none;letter-spacing:2px';
    msgEl = document.createElement('div'); msgEl.style.cssText = 'position:fixed;top:26%;left:0;right:0;text-align:center;font:900 30px system-ui;text-shadow:0 3px 0 rgba(0,0,0,.4);opacity:0;transition:opacity .3s,transform .12s;pointer-events:none;z-index:5';
    document.body.append(hudEl, msgEl);
    misses = 0; score = 0; spawnT = 1; wave = 0; flashT = 0; msgT = 0; comboT = 0; combo = 0; dead = false;
  },
  start(G) {
    for (const f of fruits) G.scene.remove(f.g); for (const h of halves) G.scene.remove(h.g); for (const s of splats) G.scene.remove(s.m);
    kb.x = innerWidth / 2; kb.y = innerHeight / 2; frenzyT = 0;
    queue = []; fruits = []; halves = []; splats = []; misses = 0; score = 0; spawnT = 0.8; wave = 0; combo = 0; comboT = 0; dead = false; pfx.clear(); flashT = 0;
  },
  idle(G, dt, t) { if (Math.random() < dt * 0.8 && fruits.length < 4) toss(G, false); physics(G, dt, false); draw(G, dt); },
  update(G, dt, t) {
    spawnT -= dt;
    if (spawnT <= 0 && !dead) { wave++; const n = Math.min(6, 1 + Math.floor(wave / 4) + (Math.random() < 0.3 ? 1 : 0)); const bombP = Math.min(0.35, 0.05 + wave * 0.012);
      let dl = 0; for (let i = 0; i < n; i++) { queue.push({ t: dl, bomb: wave > 2 && Math.random() < bombP }); dl += rand(0.08, 0.22); }
      spawnT = Math.max(0.9, 2.4 - wave * 0.04); }
    for (let i = queue.length - 1; i >= 0; i--) { queue[i].t -= dt; if (queue[i].t <= 0) { if (!dead) toss(G, queue[i].bomb); queue.splice(i, 1); } }
    { const ix = (G.held('right') ? 1 : 0) - (G.held('left') ? 1 : 0), iy = (G.held('down') ? 1 : 0) - (G.held('up') ? 1 : 0); if (ix || iy) { const l = Math.hypot(ix, iy); kb.dx = ix / l; kb.dy = iy / l; const sp = Math.max(innerWidth, innerHeight) * 1.1 * dt, ox = kb.x, oy = kb.y; kb.x = Math.max(0, Math.min(innerWidth, kb.x + kb.dx * sp)); kb.y = Math.max(70, Math.min(innerHeight, kb.y + kb.dy * sp)); if (G.held('act')) { checkCut(G, ox, oy, kb.x, kb.y); trail.push({ x: kb.x, y: kb.y, t: performance.now() }); } } }
    if (frenzyT > 0) { frenzyT -= dt; if (frenzyT <= 0) say('Frenzy over', '#ccc'); }
    physics(G, dt, true);
    if (comboT > 0) { comboT -= dt; if (comboT <= 0) { if (combo >= 3) { score += combo; say(combo + ' FRUIT COMBO +' + combo, '#ffd23f'); G.fx.sfx('power'); } combo = 0; } }
    if (misses >= 3 && !dead) { dead = true; setTimeout(() => G.over(score, 'Three fruits dropped!'), 400); }
    G.setScore(score); hudEl.innerHTML = [0, 1, 2].map(i => `<span style="color:${i < misses ? '#ff3355' : 'rgba(255,255,255,.35)'}">✕</span>`).join('');
    draw(G, dt);
    window.__dbg = { fruits: fruits.length, score, misses, wave, blade: [Math.round(kb.x), Math.round(kb.y)], frenzy: frenzyT > 0, fs: fruits.map(f => toScreen(G, f.x, f.y, 0).map(Math.round).concat(f.bomb ? 1 : 0)) };
  },
});
function physics(G, dt, live) {
  for (let i = fruits.length - 1; i >= 0; i--) { const f = fruits[i]; f.vy -= 16 * dt; f.x += f.vx * dt; f.y += f.vy * dt; f.g.position.set(f.x, f.y, 0); f.g.rotation.x += f.rs[0] * dt; f.g.rotation.y += f.rs[1] * dt; f.g.rotation.z += f.rs[2] * dt;
    if (f.bomb && Math.random() < 0.5) { const sp = f.g.userData.spark; sp.scale.setScalar(rand(0.6, 1.4)); }
    if (f.y < -vh() - 2.5 && f.vy < 0) { G.scene.remove(f.g); fruits.splice(i, 1); if (live && !f.bomb && !dead) { misses++; G.fx.sfx('hurt'); G.fx.shake(0.4); pfx.burst(f.x, -vh() + 0.3, 0, 0xff3355, 8, 3, 6, 0.8); } } }
  for (let i = halves.length - 1; i >= 0; i--) { const h = halves[i]; h.t += dt; h.vy -= 16 * dt; h.g.position.x += h.vx * dt; h.g.position.y += h.vy * dt; h.g.rotation.z += h.vr * dt; h.g.rotation.x += h.vr * 0.4 * dt; if (h.t > 3) { G.scene.remove(h.g); halves.splice(i, 1); } }
  for (let i = splats.length - 1; i >= 0; i--) { const s = splats[i]; s.t += dt; s.m.material.opacity = Math.max(0, 0.55 - s.t * 0.12); s.m.position.y -= dt * 0.15; if (s.t > 4.5) { G.scene.remove(s.m); splats.splice(i, 1); } }
  pfx.update(dt);
  if (msgT > 0) { msgT -= dt; if (msgT <= 0) msgEl.style.opacity = 0; }
}
function draw(G, dt) {
  const now = performance.now(), k = ov.width / innerWidth; octx.setTransform(k, 0, 0, k, 0, 0); octx.clearRect(0, 0, innerWidth, innerHeight);
  while (trail.length && now - trail[0].t > 160) trail.shift();
  if (trail.length > 1) { octx.lineCap = 'round'; octx.lineJoin = 'round';
    for (let pass = 0; pass < 2; pass++) { for (let i = 1; i < trail.length; i++) { if (trail[i].br) continue; const a = trail[i - 1], b = trail[i], life = 1 - (now - b.t) / 160;
      octx.strokeStyle = pass ? `rgba(255,255,255,${life})` : `rgba(120,220,255,${life * 0.5})`; octx.lineWidth = (pass ? 4 : 12) * life + 1; octx.beginPath(); octx.moveTo(a.x, a.y); octx.lineTo(b.x, b.y); octx.stroke(); } } }
  if (kb.on && G.state === 'play') { const hot = G.held('act'), r = 16 + Math.sin(now / 120) * 2; octx.save(); octx.translate(kb.x, kb.y); octx.rotate(Math.atan2(kb.dy, kb.dx)); octx.shadowColor = hot ? '#ffffff' : '#78dcff'; octx.shadowBlur = 14; octx.strokeStyle = hot ? '#ffffff' : 'rgba(120,220,255,.9)'; octx.lineWidth = 3; octx.beginPath(); octx.arc(0, 0, r, 0, 7); octx.stroke(); octx.fillStyle = hot ? '#fff' : '#cfe9ff'; octx.beginPath(); octx.moveTo(r + 14, 0); octx.lineTo(r - 2, -6); octx.lineTo(r - 2, 6); octx.fill(); octx.restore(); }
  if (frenzyT > 0) { octx.fillStyle = `rgba(255,122,217,${0.08 + 0.05 * Math.sin(now / 90)})`; octx.fillRect(0, 0, innerWidth, innerHeight); octx.fillStyle = '#ff7ad9'; octx.font = '900 20px system-ui'; octx.textAlign = 'center'; octx.fillText('FRENZY x2  ' + frenzyT.toFixed(1) + 's', innerWidth / 2, 100); }
  if (flashT > 0) { flashT -= dt * 1.5; octx.fillStyle = `rgba(255,255,255,${Math.max(0, flashT)})`; octx.fillRect(0, 0, innerWidth, innerHeight); }
  sky.position.copy(G.camera.position);
}
testHook(G0, O);
