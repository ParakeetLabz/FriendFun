// Black Hole — solo 2-minute time trial: swallow a voxel city, grow, and eat bigger things.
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

const BP = 18, NB = 5, ROAD = 6, HALF = BP * NB / 2, ROUND = 120;
let orb, orbT = 10, streak = 0, streakT = 0, dashCd = 0, dashT = 0, kinds, objs, hole, hx, hz, hr, area, score, timeLeft, sky, pfx, ptr, hudEl, msgEl, msgT, M4, Q, E, S, V, cars, ate, camD, swirl, total;
const PALS = { car: [0xff4d6d, 0x3d7bff, 0xffd23f, 0x21d4c4, 0xffffff, 0x8a5cff, 0xff8a3d], wall: [0xf2e6d0, 0xffc9a8, 0xbfe3ff, 0xd8f5c8, 0xffe08a, 0xe8d0ff], shirt: [0xff4d6d, 0x3d7bff, 0x3fd65a, 0xffd23f, 0xff8a3d, 0xb05cff, 0x21d4c4] };
function defKinds(T) {
  const R = (w, h, d, r = 0.08) => new T.RoundedBoxGeometry(w, h, d, 2, Math.min(r, Math.min(w, h, d) / 2 - 0.01));
  const B = (w, h, d) => new T.BoxGeometry(w, h, d), C = (a, b, h, n = 10) => new T.CylinderGeometry(a, b, h, n);
  const p = (geo, color, x, y, z, rx = 0, ry = 0, rz = 0) => ({ geo, color, m: new T.Matrix4().compose(new T.Vector3(x, y, z), new T.Quaternion().setFromEuler(new T.Euler(rx, ry, rz)), new T.Vector3(1, 1, 1)) });
  const k = {};
  k.person = { size: 0.5, pts: 1, tint: 'shirt', parts: [p(R(0.36, 0.42, 0.24, 0.06), null, 0, 0.55, 0), p(R(0.3, 0.3, 0.3, 0.08), 0xf5cd8a, 0, 0.92, 0), p(B(0.14, 0.34, 0.16), 0x2a3566, -0.09, 0.17, 0), p(B(0.14, 0.34, 0.16), 0x2a3566, 0.09, 0.17, 0), p(B(0.06, 0.06, 0.02), 0x111111, -0.07, 0.96, 0.15), p(B(0.06, 0.06, 0.02), 0x111111, 0.07, 0.96, 0.15)] };
  k.cone = { size: 0.45, pts: 1, parts: [p(C(0.04, 0.2, 0.55, 8), 0xff7a1a, 0, 0.32, 0), p(C(0.13, 0.15, 0.08, 8), 0xffffff, 0, 0.3, 0), p(B(0.45, 0.06, 0.45), 0xff7a1a, 0, 0.03, 0)] };
  k.hydrant = { size: 0.45, pts: 1, parts: [p(C(0.14, 0.16, 0.5, 10), 0xff3355, 0, 0.25, 0), p(C(0.08, 0.15, 0.14, 10), 0xff3355, 0, 0.56, 0), p(C(0.05, 0.05, 0.42, 6), 0xd02040, 0, 0.32, 0, 0, 0, Math.PI / 2)] };
  k.bench = { size: 1.2, pts: 2, parts: [p(R(1.2, 0.1, 0.4, 0.03), 0xb07a4a, 0, 0.4, 0), p(R(1.2, 0.35, 0.08, 0.03), 0xb07a4a, 0, 0.62, -0.18), p(B(0.08, 0.4, 0.4), 0x333344, -0.5, 0.2, 0), p(B(0.08, 0.4, 0.4), 0x333344, 0.5, 0.2, 0)] };
  k.lamp = { size: 0.8, pts: 2, parts: [p(C(0.06, 0.08, 2.6, 6), 0x3a4256, 0, 1.3, 0), p(R(0.5, 0.14, 0.24, 0.05), 0x3a4256, 0.18, 2.6, 0), p(B(0.3, 0.06, 0.16), 0xfff2a8, 0.25, 2.52, 0), p(C(0.16, 0.2, 0.12, 8), 0x3a4256, 0, 0.06, 0)] };
  k.tree = { size: 1.4, pts: 3, tint: 'leaf', parts: [p(R(0.3, 1.2, 0.3, 0.06), 0x8a5a33, 0, 0.6, 0), p(R(1.4, 1.0, 1.4, 0.25), null, 0, 1.55, 0), p(R(0.9, 0.7, 0.9, 0.2), null, 0, 2.3, 0)] };
  k.car = { size: 2.0, pts: 6, tint: 'car', parts: [p(R(1.0, 0.45, 2.0, 0.14), null, 0, 0.42, 0), p(R(0.86, 0.38, 1.0, 0.12), 0xcfe8ff, 0, 0.8, -0.1), p(R(0.9, 0.08, 1.04, 0.03), null, 0, 1.0, -0.1),
    ...[[-0.5, 0.65], [0.5, 0.65], [-0.5, -0.65], [0.5, -0.65]].map(([x, z]) => p(C(0.2, 0.2, 0.16, 10), 0x1e2230, x, 0.2, z, 0, 0, Math.PI / 2)), p(B(0.2, 0.1, 0.04), 0xfff6c0, -0.3, 0.45, 1.0), p(B(0.2, 0.1, 0.04), 0xfff6c0, 0.3, 0.45, 1.0)] };
  k.bus = { size: 3.4, pts: 14, parts: [p(R(1.4, 1.4, 3.6, 0.2), 0xffc93d, 0, 0.95, 0), p(B(1.44, 0.45, 3.0), 0x2a3d66, 0, 1.25, 0.1), p(B(1.2, 0.5, 0.04), 0x2a3d66, 0, 1.2, 1.8),
    ...[[-0.65, 1.1], [0.65, 1.1], [-0.65, -1.1], [0.65, -1.1]].map(([x, z]) => p(C(0.3, 0.3, 0.2, 10), 0x1e2230, x, 0.3, z, 0, 0, Math.PI / 2))] };
  k.house = { size: 4.2, pts: 22, tint: 'wall', parts: [p(R(3.4, 2.4, 3.4, 0.15), null, 0, 1.2, 0), p(new T.ConeGeometry(2.8, 1.6, 4), 0xd2553d, 0, 3.2, 0, 0, Math.PI / 4), p(B(0.7, 1.2, 0.06), 0x7a4b2a, 0, 0.6, 1.71),
    p(B(0.6, 0.6, 0.06), 0x9fd8ff, -1.0, 1.5, 1.71), p(B(0.6, 0.6, 0.06), 0x9fd8ff, 1.0, 1.5, 1.71), p(R(0.4, 0.9, 0.4, 0.05), 0x8a8a96, 0.9, 3.7, 0.2)] };
  k.shop = { size: 6.0, pts: 40, tint: 'wall', parts: [p(R(5.2, 3.6, 4.6, 0.15), null, 0, 1.8, 0), p(B(5.4, 0.4, 4.8), 0x4a5068, 0, 3.7, 0), p(B(4.6, 1.4, 0.06), 0x9fd8ff, 0, 1.0, 2.31),
    p(B(5.2, 0.5, 0.9), 0xff4d6d, 0, 2.15, 2.6, 0.4), p(B(2.6, 0.6, 0.1), 0xffffff, 0, 3.2, 2.32), p(R(1, 0.6, 1, 0.1), 0xb8bfd0, -1.5, 4.2, -1)] };
  k.tower = { size: 7.6, pts: 70, tint: 'glass', parts: [p(R(6, 12, 6, 0.2), null, 0, 6, 0), ...[2.5, 5, 7.5, 10].map(y => p(B(6.08, 0.5, 6.08), 0xe8eef8, 0, y, 0)), p(R(3, 1.2, 3, 0.15), 0x9aa3b5, 0, 12.6, 0), p(C(0.08, 0.08, 2.2, 6), 0xdddddd, 0.8, 14.2, 0.8)] };
  k.sky = { size: 9.6, pts: 130, tint: 'glass', parts: [p(R(7.5, 20, 7.5, 0.25), null, 0, 10, 0), p(R(5.5, 5, 5.5, 0.2), null, 0, 22.5, 0), ...[3, 6, 9, 12, 15, 18].map(y => p(B(7.58, 0.4, 7.58), 0xffffff, 0, y, 0)), p(C(0.1, 0.25, 4, 6), 0xdddddd, 0, 27, 0), p(new T.SphereGeometry(0.3, 8, 6), 0xff3355, 0, 29.1, 0)] };
  return k;
}
const TINT = { shirt: PALS.shirt, car: PALS.car, wall: PALS.wall, leaf: [0x3fae4a, 0x58c24f, 0x2e9a50, 0x7cc94a], glass: [0x6fa8ff, 0x5ad0e0, 0x8a9cff, 0x7ad3a0, 0xb0c4de] };
function addObj(kind, x, z, rot = rand(0, 6.28), s = 1) { objs.push({ kind, x, z, y: 0, rot, s, st: 0, t: 0, tilt: 0, sc: 1, idx: -1 }); return objs[objs.length - 1]; }
function genCity() {
  objs = []; cars = [];
  for (let bi = 0; bi < NB; bi++) for (let bj = 0; bj < NB; bj++) {
    const x0 = -HALF + bi * BP + ROAD / 2, z0 = -HALF + bj * BP + ROAD / 2, w = BP - ROAD, cx = x0 + w / 2, cz = z0 + w / 2;
    const dc = Math.hypot(cx, cz) / HALF; const r = Math.random();
    // block content: parks near center (good start), skyscrapers far
    if (dc < 0.3) { for (let i = 0; i < 8; i++) addObj('tree', cx + rand(-5, 5), cz + rand(-5, 5)); for (let i = 0; i < 4; i++) addObj('bench', cx + rand(-4, 4), cz + rand(-4, 4)); for (let i = 0; i < 10; i++) addObj('person', cx + rand(-5, 5), cz + rand(-5, 5)); }
    else if (dc < 0.75 || r < 0.35) { for (const [dx, dz] of [[-3, -3], [3, -3], [-3, 3], [3, 3]]) { const big = Math.random() < 0.35; addObj(big ? 'shop' : 'house', cx + dx * (big ? 0.95 : 1), cz + dz * (big ? 0.95 : 1), [0, Math.PI / 2, Math.PI, -Math.PI / 2][(Math.random() * 4) | 0]); }
      for (let i = 0; i < 3; i++) addObj('tree', cx + rand(-6, 6), cz + rand(-6, 6)); }
    else { addObj(Math.random() < 0.55 ? 'sky' : 'tower', cx, cz, 0); for (const [dx, dz] of [[-5, -5], [5, 5], [-5, 5], [5, -5]]) addObj('tree', cx + dx, cz + dz); }
    // sidewalk props
    for (let i = 0; i < 4; i++) addObj(pick(['lamp', 'hydrant', 'cone', 'person', 'person']), x0 + rand(0, w), z0 - 0.9 + (i % 2) * (w + 1.8));
  }
  // roads: parked + moving cars, buses, people crossing
  for (let i = 0; i <= NB; i++) { const c = -HALF + i * BP;
    for (let k = 0; k < 4; k++) { const o = addObj(Math.random() < 0.18 ? 'bus' : 'car', c + (k % 2 ? 1.4 : -1.4), rand(-HALF, HALF), k % 2 ? 0 : Math.PI); o.mv = { ax: 'z', sp: (k % 2 ? 1 : -1) * rand(4, 7) }; cars.push(o); }
    for (let k = 0; k < 4; k++) { const o = addObj(Math.random() < 0.18 ? 'bus' : 'car', rand(-HALF, HALF), c + (k % 2 ? -1.4 : 1.4), k % 2 ? Math.PI / 2 : -Math.PI / 2); o.mv = { ax: 'x', sp: (k % 2 ? 1 : -1) * rand(4, 7) }; cars.push(o); }
    for (let k = 0; k < 4; k++) addObj(pick(['person', 'cone', 'person']), c + rand(-2.5, 2.5), rand(-HALF, HALF));
  }
}
function buildMeshes(G) {
  const T = G.T; if (kinds.meshes) for (const m of kinds.meshes) { G.scene.remove(m); m.dispose && m.dispose(); }
  kinds.meshes = []; const cnt = {}; for (const o of objs) { o.idx = cnt[o.kind] = (cnt[o.kind] || 0); cnt[o.kind]++; }
  const col = new T.Color();
  for (const [name, K] of Object.entries(kinds)) { if (name === 'meshes') continue; K.ims = []; const n = cnt[name] || 0; if (!n) continue;
    const tints = []; for (let i = 0; i < n; i++) tints.push(K.tint ? pick(TINT[K.tint]) : 0xffffff);
    for (const part of K.parts) { const im = new T.InstancedMesh(part.geo, new T.MeshLambertMaterial({ color: part.color ?? 0xffffff }), n);
      if (part.color == null) for (let i = 0; i < n; i++) im.setColorAt(i, col.set(tints[i]));
      im.frustumCulled = false; G.scene.add(im); K.ims.push(im); kinds.meshes.push(im); } }
  for (const o of objs) place(o);
  for (const m of kinds.meshes) m.instanceMatrix.needsUpdate = true;
}
function place(o) {
  const K = kinds[o.kind]; E.set(o.tilt, o.rot, o.tilt * 0.6); Q.setFromEuler(E); S.setScalar(o.st === 2 ? 0.0001 : o.s * o.sc); V.set(o.x, o.y, o.z); M4.compose(V, Q, S);
  for (let i = 0; i < K.parts.length; i++) { K.ims[i].setMatrixAt(o.idx, _t.multiplyMatrices(M4, K.parts[i].m)); K.ims[i].instanceMatrix.needsUpdate = true; }
}
let _t;
const hrFromArea = () => Math.sqrt(area / Math.PI);
function say(t, c = '#c9a8ff') { msgEl.textContent = t; msgEl.style.color = c; msgEl.style.opacity = 1; msgT = 1.3; }
let O; const G0 = game(O = {
  id: 'blackhole', title: 'Black Hole', sky: 0x9ad4ff, fov: 50,
  howto: 'You are a hole in the city! Glide under things smaller than you to swallow them and grow. Bigger hole = bigger snacks: cars, buses, houses, then towers.<br>2 minutes — eat as much as you can! Quick swallow streaks give bonus points, golden clocks add +8 s, Shift dashes.<br>Move: drag / mouse / arrows.',
  padL: ['left', 'right'], padR: ['up', 'down'],
  keys: '[WASD] / [Arrows] move · [Shift] dash',
  init(G) {
    const { T, scene } = G; M4 = new T.Matrix4(); Q = new T.Quaternion(); E = new T.Euler(); S = new T.Vector3(); V = new T.Vector3(); _t = new T.Matrix4();
    sky = skyDome(G, '#3f8fff', '#bfe4ff', '#f2f8ff'); pfx = particles(G, 260, 0.22);
    // ground texture: grass blocks, roads with dashes, sidewalks
    const cv = document.createElement('canvas'), PX = 1024; cv.width = cv.height = PX; const g = cv.getContext('2d'), u = PX / (BP * NB);
    g.fillStyle = '#4a4f5e'; g.fillRect(0, 0, PX, PX);
    for (let i = 0; i < NB; i++) for (let j = 0; j < NB; j++) { const x = (i * BP + ROAD / 2) * u, y = (j * BP + ROAD / 2) * u, w = (BP - ROAD) * u;
      g.fillStyle = '#c8c9d2'; g.fillRect(x - 1.2 * u, y - 1.2 * u, w + 2.4 * u, w + 2.4 * u); const cxp = i - 2, cyp = j - 2; g.fillStyle = Math.hypot(cxp, cyp) < 1 ? '#6fc95a' : '#8fd06e'; g.fillRect(x, y, w, w); }
    g.strokeStyle = '#ffe680'; g.lineWidth = 0.25 * u; g.setLineDash([1.6 * u, 1.6 * u]);
    for (let i = 0; i <= NB; i++) { const c = i * BP * u; g.beginPath(); g.moveTo(c, 0); g.lineTo(c, PX); g.moveTo(0, c); g.lineTo(PX, c); g.stroke(); }
    const tex = new T.CanvasTexture(cv); tex.colorSpace = T.SRGBColorSpace; tex.anisotropy = 4;
    const gr = new T.Mesh(new T.PlaneGeometry(BP * NB, BP * NB), new T.MeshLambertMaterial({ map: tex })); gr.rotation.x = -Math.PI / 2; scene.add(gr);
    const out = new T.Mesh(new T.PlaneGeometry(800, 800), new T.MeshLambertMaterial({ color: 0x5fb24e })); out.rotation.x = -Math.PI / 2; out.position.y = -0.05; scene.add(out);
    for (let i = 0; i < 70; i++) { const a = rand(0, 6.28), d = rand(HALF + 6, HALF + 40); tree(G, Math.cos(a) * d, Math.sin(a) * d, rand(1.2, 2.2)); }
    for (let i = 0; i < 16; i++) cloud(G, rand(-150, 150), rand(55, 75), rand(-150, 150), rand(2.5, 4));
    // the hole
    hole = new T.Group(); scene.add(hole);
    const disc = new T.Mesh(new T.CircleGeometry(1, 40), new T.MeshBasicMaterial({ color: 0x05030c })); disc.rotation.x = -Math.PI / 2; disc.position.y = 0.04; hole.add(disc);
    const rim = new T.Mesh(new T.RingGeometry(1, 1.12, 40), new T.MeshBasicMaterial({ color: 0xb06bff })); rim.rotation.x = -Math.PI / 2; rim.position.y = 0.05; hole.add(rim);
    const glow = new T.Mesh(new T.RingGeometry(1.1, 1.45, 40), new T.MeshBasicMaterial({ color: 0x8a4dff, transparent: true, opacity: 0.35, depthWrite: false })); glow.rotation.x = -Math.PI / 2; glow.position.y = 0.045; hole.add(glow);
    swirl = new T.Group(); hole.add(swirl);
    for (let i = 0; i < 3; i++) { const s = new T.Mesh(new T.RingGeometry(0.35 + i * 0.2, 0.42 + i * 0.2, 24, 1, i * 2, 2.2), new T.MeshBasicMaterial({ color: 0x3a1a6a, transparent: true, opacity: 0.7 })); s.rotation.x = -Math.PI / 2; s.position.y = 0.06; swirl.add(s); }
    orb = new T.Group(); const og = new T.Mesh(new T.IcosahedronGeometry(0.9, 1), new T.MeshStandardMaterial({ color: 0xffd23f, emissive: 0xffa400, emissiveIntensity: 0.8, roughness: 0.3 })); orb.add(og);
    const oh = new T.Mesh(new T.TorusGeometry(1.3, 0.12, 8, 24), new T.MeshBasicMaterial({ color: 0xfff3a0 })); orb.add(oh); orb.userData.ring = oh;
    for (const a of [0, 1.9]) { const hd = new T.Mesh(new T.BoxGeometry(0.12, 0.6, 0.12), new T.MeshBasicMaterial({ color: 0x5a3a00 })); hd.position.set(0, 0.25, 0.85); hd.rotation.z = a; orb.add(hd); }
    orb.visible = false; scene.add(orb);
    kinds = defKinds(T);
    ptr = { down: false, has: false, sx: 0, sy: 0, x: 0, y: 0, touch: false, mx: 0, my: 0 };
    const el = G.renderer.domElement;
    el.addEventListener('pointerdown', e => { ptr.down = true; ptr.touch = e.pointerType !== 'mouse'; ptr.sx = ptr.x = e.clientX; ptr.sy = ptr.y = e.clientY; });
    el.addEventListener('pointermove', e => { ptr.x = e.clientX; ptr.y = e.clientY; if (e.pointerType === 'mouse') { ptr.has = true; ptr.touch = false; } });
    addEventListener('pointerup', () => { ptr.down = false; }); addEventListener('pointercancel', () => { ptr.down = false; });
    hudEl = document.createElement('div'); hudEl.style.cssText = 'position:fixed;top:62px;left:12px;right:12px;z-index:5;display:flex;justify-content:center;gap:8px;pointer-events:none;font:800 13px system-ui;color:#fff';
    msgEl = document.createElement('div'); msgEl.style.cssText = 'position:fixed;top:24%;left:0;right:0;text-align:center;font:900 24px system-ui;text-shadow:0 3px 0 rgba(0,0,0,.4);opacity:0;transition:opacity .3s;pointer-events:none;z-index:5';
    document.body.append(hudEl, msgEl);
    genCity(); buildMeshes(G); hx = 0; hz = 0; area = Math.PI * 1.2 * 1.2; hr = hrFromArea(); camD = 22; msgT = 0;
  },
  start(G) { genCity(); buildMeshes(G); hx = 0; hz = 0; area = Math.PI * 1.25 * 1.25; hr = hrFromArea(); score = 0; ate = 0; timeLeft = ROUND; pfx.clear(); orb.visible = false; orbT = 10; streak = 0; streakT = 0; dashCd = 0; dashT = 0; total = objs.length; ptr.down = false; ptr.has = false; },
  idle(G, dt, t) {
    const a = t * 0.1, d = G.aspect < 0.8 ? 95 : 70;
    G.camera.position.set(Math.sin(a) * d * 0.6, d * 0.75, Math.cos(a) * d * 0.6); G.camera.lookAt(0, 0, 0); sky.position.copy(G.camera.position);
    moveCars(dt); hole.position.set(hx, 0, hz); hole.scale.setScalar(hr); swirl.rotation.y -= dt * 2; pfx.update(dt);
  },
  update(G, dt, t) {
    timeLeft -= dt; if (timeLeft <= 0) { timeLeft = 0; G.over(score, 'Time! ' + ate + ' things swallowed'); return; }
    // input
    let ix = 0, iz = 0;
    if (G.held('left')) ix -= 1; if (G.held('right')) ix += 1; if (G.held('up')) iz -= 1; if (G.held('down')) iz += 1;
    if (!ix && !iz) {
      if (ptr.down && ptr.touch) { const dx = ptr.x - ptr.sx, dy = ptr.y - ptr.sy, d = Math.hypot(dx, dy); if (d > 8) { const k = Math.min(1, d / 60); ix = dx / d * k; iz = dy / d * k; } if (d > 70) { ptr.sx = ptr.x - dx / d * 70; ptr.sy = ptr.y - dy / d * 70; } }
      else if (ptr.has) { const w = innerWidth, h = innerHeight, dx = (ptr.x - w / 2), dy = (ptr.y - h * 0.52), d = Math.hypot(dx, dy); if (d > 20) { const k = Math.min(1, d / 160); ix = dx / d * k; iz = dy / d * k; } }
    }
    dashCd = Math.max(0, dashCd - dt); dashT = Math.max(0, dashT - dt);
    if (G.held('dash') && dashCd <= 0 && (ix || iz)) { dashT = 0.45; dashCd = 2.5; G.fx.sfx('dash'); pfx.burst(hx, 0.3, hz, [0xb06bff, 0x6fd3ff], 10, 3 + hr, 2); }
    streakT -= dt; if (streakT <= 0 && streak) { if (streak >= 5) { const b = streak * 2; score += b; say('STREAK x' + streak + '  +' + b, '#ffd23f'); G.fx.sfx('combo'); } streak = 0; G.fx.combo(0); }
    orbT -= dt; if (!orb.visible && orbT <= 0) { orb.visible = true; orb.position.set(rand(-HALF + 6, HALF - 6), 1.6, rand(-HALF + 6, HALF - 6)); }
    if (orb.visible) { orb.position.y = 1.6 + Math.sin(t * 3) * 0.4; orb.rotation.y += dt * 2; orb.userData.ring.rotation.x = t * 1.5; orb.scale.setScalar(Math.max(1, hr * 0.5));
      if (Math.hypot(orb.position.x - hx, orb.position.z - hz) < hr + 0.8) { orb.visible = false; orbT = rand(14, 20); timeLeft += 8; say('+8 SECONDS!', '#ffd23f'); G.fx.sfx('power'); G.fx.flash('#ffd23f', 0.2); pfx.burst(hx, 1, hz, [0xffd23f, 0xffffff], 18, 4 + hr, 6); } }
    const sp = (8 + hr * 1.6) * (dashT > 0 ? 2.2 : 1);
    hx = Math.max(-HALF + hr * 0.5, Math.min(HALF - hr * 0.5, hx + ix * sp * dt)); hz = Math.max(-HALF + hr * 0.5, Math.min(HALF - hr * 0.5, hz + iz * sp * dt));
    moveCars(dt);
    // swallow
    for (const o of objs) {
      if (o.st === 2) continue;
      const K = kinds[o.kind];
      if (o.st === 0) {
        if (Math.abs(o.x - hx) > hr + 6 || Math.abs(o.z - hz) > hr + 6) continue;
        const d = Math.hypot(o.x - hx, o.z - hz);
        if (K.size * o.s < hr * 1.85 && d < hr - K.size * o.s * 0.25) { o.st = 1; o.t = 0; o.mv = null; }
        else if (K.size * o.s >= hr * 1.85 && d < hr + K.size * 0.5 && Math.random() < dt * 3) { o.wob = 0.3; }
        if (o.wob > 0) { o.wob -= dt; o.tilt = Math.sin(t * 40) * 0.03; place(o); if (o.wob <= 0) { o.tilt = 0; place(o); } }
      } else if (o.st === 1) {
        o.t += dt; const k = Math.min(1, dt * 6);
        o.x += (hx - o.x) * k * 0.6; o.z += (hz - o.z) * k * 0.6; o.y -= (2 + o.t * 14) * dt * (1 + K.size * 0.15); o.tilt += dt * 3; o.sc = Math.max(0.05, 1 - o.t * 0.9);
        if (o.t > 0.75 || o.y < -K.size * 2.4) { o.st = 2; ate++; const pts = K.pts; score += pts; area += pts * 0.42; hr = hrFromArea();
          streak++; streakT = 1.1; if (streak >= 3) G.fx.combo(streak); G.fx.sfx(pts >= 40 ? 'boom' : pts >= 6 ? 'coin' : 'tap'); if (pts >= 14) G.fx.shake(Math.min(1.2, pts / 60)); if (pts >= 40) G.fx.buzz(50);
          pfx.burst(hx, 0.4, hz, [0xb06bff, 0xffffff, 0x6fd3ff], Math.min(14, 3 + pts / 4), 2 + hr, 4, 0.6 + Math.min(1.5, hr * 0.15));
          if (pts >= 40) say((o.kind === 'sky' ? 'SKYSCRAPER!' : o.kind === 'tower' ? 'TOWER!' : 'GULP!') + ' +' + pts); }
        place(o);
      }
    }
    hole.position.set(hx, 0, hz); hole.scale.setScalar(hr * (1 + Math.sin(t * 4) * 0.025 + (dashT > 0 ? 0.08 : 0))); swirl.rotation.y -= dt * (dashT > 0 ? 9 : 3);
    G.setScore(score);
    const tgt = (G.aspect < 0.8 ? 26 : 17) + hr * 5.5; camD += (tgt - camD) * Math.min(1, dt * 2);
    G.camera.position.set(hx, camD, hz + camD * 0.75); G.camera.lookAt(hx, 0, hz - 1); sky.position.copy(G.camera.position);
    if (msgT > 0) { msgT -= dt; if (msgT <= 0) msgEl.style.opacity = 0; }
    const m = Math.floor(timeLeft / 60), s = Math.floor(timeLeft % 60);
    const pill = (txt, bg) => `<span style="background:${bg};border-radius:9px;padding:5px 9px">${txt}</span>`;
    hudEl.innerHTML = pill('⏱ ' + m + ':' + String(s).padStart(2, '0'), timeLeft < 15 ? 'rgba(200,40,70,.9)' : 'rgba(20,27,51,.8)') + pill('Size ' + hr.toFixed(1) + 'm', 'rgba(110,60,200,.85)') + pill('City ' + Math.floor(ate / total * 100) + '%', 'rgba(20,27,51,.8)');
    pfx.update(dt);
    if (ate >= total) { score += Math.ceil(timeLeft) * 10; G.over(score, 'You ate the whole city!'); }
    window.__dbg = { hx: +hx.toFixed(1), hz: +hz.toFixed(1), hr: +hr.toFixed(2), ate, total, time: Math.round(timeLeft) };
  },
});
function moveCars(dt) {
  for (const o of cars) { if (!o.mv || o.st) continue; o[o.mv.ax] += o.mv.sp * dt; if (o[o.mv.ax] > HALF) o[o.mv.ax] = -HALF; if (o[o.mv.ax] < -HALF) o[o.mv.ax] = HALF; place(o); }
}
testHook(G0, O);
