// Blink Lab — first-person two-doorway puzzle game (original rooms, art and text).
// Shoot a cyan and an orange blink door onto WHITE panels; step into one, come out the other.
// Momentum carries through: fall into a floor door and fly out of a wall door.
import { game } from '../vr.js?v=1';

const GRAV = 18, JUMP = 6.5, WALK = 5.5, PH = 0.9, PR = 0.3, EYE = 0.7;
const SAVE = 'voxelrush_blinklab_level';
// ---------- rooms ----------
// box: [x0,y0,z0,x1,y1,z1,type]  type 'w' white (door-able), 'd' dark
function room(x0, z0, x1, z1, y0, h, o = {}) {
  const t = k => o[k] || 'd', B = [];
  if (o.floor !== null) B.push([x0 - 0.5, y0 - 0.5, z0 - 0.5, x1 + 0.5, y0, z1 + 0.5, t('floor')]);
  B.push([x0 - 0.5, h, z0 - 0.5, x1 + 0.5, h + 0.5, z1 + 0.5, t('ceil')]);
  B.push([x0 - 0.5, y0, z0, x0, h, z1, t('x0')], [x1, y0, z0, x1 + 0.5, h, z1, t('x1')]);
  B.push([x0, y0, z0 - 0.5, x1, h, z0, t('z0')], [x0, y0, z1, x1, h, z1 + 0.5, t('z1')]);
  return B;
}
const booth = (x0, z0, door) => ({ walls: [[x0 + 3, 0, z0 + 3, x0 + 3.4, 4, z0 + 3.4, 'd'], [x0, 0, z0 + 3, x0 + 3, 4, z0 + 3.4, 'd']], door: [x0 + 3, 0, z0, x0 + 3.4, 4, z0 + 3, door], exit: [x0 + 0.3, 0, z0 + 0.3, x0 + 2.7, 2, z0 + 2.7] });
const LEVELS = [
  { name: 'First Blink', hint: 'The orange door is already placed past the wall. Shoot the WHITE wall (left click / CYAN), then walk into it.', spawn: [4, 0, 5, -1, 0], onlyCyan: true,
    boxes: [...room(0, 0, 20, 10, 0, 7, { x0: 'w' }), [9.5, 0, 0, 10.5, 7, 10, 'd']], fixedOrange: [[19.99, 1.07, 5], [-1, 0, 0]], exit: [11, 0, 7.2, 13, 2, 9.8] },
  { name: 'Goo Gap', hint: 'Too far to jump. Put one door on the white panel near you and one on the far white panel.', spawn: [3, 0, 5, 1, 0],
    boxes: [...room(0, 0, 24, 10, -3.5, 8, { floor: null }), [-0.5, -3.5, -0.5, 7, 0, 10.5, 'd'], [17, -3.5, -0.5, 24.5, 0, 10.5, 'd'], [7, -3.5, -0.5, 17, -3, 10.5, 'd'], [1, 0, 0, 6, 6, 0.05, 'w'], [18, 0, 9.95, 23, 6, 10, 'w']],
    goo: [[7, -3, 0, 17, -2.5, 10]], exit: [21.5, 0, 3, 23.8, 2, 7] },
  { name: 'Box Job', hint: 'Get up on the ledge, grab the cube (E / GRAB), drop it on the button to open the booth.', spawn: [8, 0, 4, 0, 1],
    boxes: [...room(0, 0, 16, 16, 0, 9), [4, 0, 0, 16, 9, 0.05, 'w'], [10, 0, 10, 16, 4, 16, 'd'], [15.95, 4, 10, 16, 9, 16, 'w']], booth: booth(0, 0, 1),
    cubes: [[13, 4.4, 13]], buttons: [[6, 0, 11]] },
  { name: 'Floor It', hint: 'Only the floor takes doors down here — the wall up on the balcony does too. Look down and shoot!', spawn: [3, 0, 6, 1, 0],
    boxes: [...room(0, 0, 16, 12, 0, 12, { floor: 'w' }), [10, 0, 0, 16, 6, 12, 'd'], [15.95, 6, 0, 16, 12, 12, 'w']], exit: [10.4, 6, 4, 12.5, 8, 8] },
  { name: 'Ceiling Drop', hint: 'Turn around: the wall behind you is white. So is the ceiling over the far platform.', spawn: [2.5, 0, 4, 1, 0],
    boxes: [...room(0, 0, 30, 8, -4, 10, { floor: null, x0: 'w' }), [-0.5, -4.5, -0.5, 5, 0, 8.5, 'd'], [25, -4.5, -0.5, 30.5, 0, 8.5, 'd'], [5, -4.5, -0.5, 25, -4, 8.5, 'd'], [25, 9.95, 0, 30, 10, 8, 'w']],
    goo: [[5, -4, 0, 25, -3.5, 8]], exit: [27, 0, 2.5, 29.5, 2, 5.5] },
  { name: 'Long Jump', hint: 'Speedy thing goes in, speedy thing comes out. Door on the pit floor, other door HIGH on the white wall behind you. Then jump in!', spawn: [3, 0, 5, 1, 0],
    boxes: [...room(0, 0, 30, 10, -14, 16, { floor: null, x0: 'w' }), [-0.5, -14.5, -0.5, 6, 0, 10.5, 'd'], [6, -14.5, -0.5, 16, -14, 10.5, 'w'], [16, -14.5, -0.5, 22, -14, 10.5, 'd'], [22, -14.5, -0.5, 30.5, 0, 10.5, 'd']],
    goo: [[16, -14, 0, 22, -13.5, 10]], exit: [24, 0, 2, 29.95, 2, 8] },
  { name: 'Double Trouble', hint: 'Two buttons, two cubes, two ledges. The booth needs both buttons held down.', spawn: [9, 0, 2.5, 0, 1],
    boxes: [...room(0, 0, 18, 18, 0, 9), [4, 0, 0, 18, 9, 0.05, 'w'], [12, 0, 12, 18, 4, 18, 'd'], [17.95, 4, 12, 18, 9, 18, 'w'], [0, 0, 14, 6, 5, 18, 'd'], [0, 5, 17.95, 6, 9, 18, 'w']],
    booth: booth(0, 0, 2), cubes: [[15, 4.4, 15], [3, 5.4, 16]], buttons: [[8, 0, 8], [12, 0, 5]] },
  { name: 'Special Delivery', hint: 'Bring the cube with you through the long jump. Hold it while you fly!', spawn: [3, 0, 7, 1, 0],
    boxes: [...room(0, 0, 30, 10, -14, 16, { floor: null, x0: 'w' }), [-0.5, -14.5, -0.5, 6, 0, 10.5, 'd'], [6, -14.5, -0.5, 16, -14, 10.5, 'w'], [16, -14.5, -0.5, 22, -14, 10.5, 'd'], [22, -14.5, -0.5, 30.5, 0, 10.5, 'd'], [26.6, 0, 3, 30, 3.5, 3.4, 'd']],
    goo: [[16, -14, 0, 22, -13.5, 10]], cubes: [[4, 0.4, 3]], buttons: [[24, 0, 6]], door: [26.6, 0, 0, 27, 3.5, 3, 1], exit: [27.3, 0, 0.3, 29.7, 2, 2.7] },
];

const kc = new Set(); let aimM, roomT = 0, stars = 0, sparks;
let G, T, S, L, lv, solids, goo, exitBox, cubes, buttons, doors, portals, pl, carry, yaw = 0, pitch = 0, look = { x: 0, y: 0 }, joy = { x: 0, y: 0 }, ui, t0, tpCd = 0, mats, ray, msgT = 0;
const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z);

function mkBox(b, kind) {
  const [x0, y0, z0, x1, y1, z1, ty] = b;
  const m = new T.Mesh(new T.BoxGeometry(x1 - x0, y1 - y0, z1 - z0), kind === 'door' ? mats.door : ty === 'w' ? mats.white : mats.dark);
  m.position.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2); L.add(m);
  const e = new T.LineSegments(new T.EdgesGeometry(m.geometry), ty === 'w' && kind !== 'door' ? mats.lineW : mats.lineD); m.add(e);
  const rec = { min: V(x0, y0, z0), max: V(x1, y1, z1), type: kind === 'door' ? 'door' : ty, mesh: m }; m.userData.rec = rec; return rec;
}
function load(i) {
  lv = i; localStorage.setItem(SAVE, i);
  if (L) S.remove(L); L = new T.Group(); S.add(L);
  const D = LEVELS[i]; solids = []; goo = []; cubes = []; buttons = []; doors = []; carry = null;
  for (const b of D.boxes) solids.push(mkBox(b));
  let dlist = [];
  if (D.booth) { for (const w of D.booth.walls) solids.push(mkBox(w)); dlist.push(D.booth.door); }
  if (D.door) dlist.push(D.door);
  for (const d of dlist) { const r = mkBox(d, 'door'); r.need = d[6]; r.open = 0; doors.push(r); solids.push(r); }
  for (const g of D.goo || []) { const m = new T.Mesh(new T.BoxGeometry(g[3] - g[0], g[4] - g[1], g[5] - g[2]), mats.goo); m.position.set((g[0] + g[3]) / 2, (g[1] + g[4]) / 2, (g[2] + g[5]) / 2); L.add(m); goo.push({ min: V(g[0], g[1] - 5, g[2]), max: V(g[3], g[4], g[5]) }); }
  const ex = D.exit || D.booth.exit; exitBox = { min: V(ex[0], ex[1], ex[2]), max: V(ex[3], ex[4], ex[5]) };
  const em = new T.Mesh(new T.BoxGeometry(ex[3] - ex[0], 0.06, ex[5] - ex[2]), mats.exit); em.position.set((ex[0] + ex[3]) / 2, ex[1] + 0.04, (ex[2] + ex[5]) / 2); L.add(em);
  const beam = new T.Mesh(new T.CylinderGeometry(0.5, 0.5, 3, 16, 1, true), mats.beam); beam.position.set((ex[0] + ex[3]) / 2, ex[1] + 1.5, (ex[2] + ex[5]) / 2); L.add(beam); exitBox.beam = beam;
  for (const [x, y, z] of D.buttons || []) { const base = new T.Mesh(new T.CylinderGeometry(0.85, 0.95, 0.12, 24), mats.dark); base.position.set(x, y + 0.06, z); L.add(base); const top = new T.Mesh(new T.CylinderGeometry(0.65, 0.65, 0.12, 24), mats.btn.clone()); top.position.set(x, y + 0.16, z); L.add(top); buttons.push({ x, y, z, top, on: false }); }
  for (const [x, y, z] of D.cubes || []) {
    const m = new T.Group(); const core = new T.Mesh(new T.BoxGeometry(0.8, 0.8, 0.8), mats.cube); m.add(core);
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const sz of [-1, 1]) { const c = new T.Mesh(new T.BoxGeometry(0.24, 0.24, 0.24), mats.corner); c.position.set(sx * 0.33, sy * 0.33, sz * 0.33); m.add(c); }
    const glow = new T.Mesh(new T.BoxGeometry(0.82, 0.3, 0.3), mats.cubeGlow); m.add(glow); const glow2 = glow.clone(); glow2.rotation.y = Math.PI / 2; m.add(glow2);
    m.position.set(x, y, z); L.add(m); core.userData.cube = true; cubes.push({ m, core, p: V(x, y, z), v: V(), home: V(x, y, z) });
  }
  for (const k of ['cyan', 'orange']) { portals[k].on = false; portals[k].g.visible = false; L.add(portals[k].g); }
  if (D.fixedOrange) placePortal('orange', V(...D.fixedOrange[0]), V(...D.fixedOrange[1]), null, true);
  const [sx, sy, sz, fx, fz] = D.spawn; pl = { p: V(sx, sy + PH, sz), v: V(), ground: false }; yaw = Math.atan2(-fx, -fz); pitch = 0; tpCd = 0;
  roomT = 0;
  ui.lvl.textContent = `Room ${i + 1}/${LEVELS.length}: ${D.name}`; showMsg(D.hint, 9);
  G.setScore(i, `Room ${i + 1}/${LEVELS.length}`);
}
function showMsg(t, s = 3) { ui.msg.textContent = t; ui.msg.style.opacity = 1; msgT = s; }

// ---------- doors (portals) ----------
function makePortalMesh(color) {
  const g = new T.Group();
  const ring = new T.Mesh(new T.TorusGeometry(1, 0.09, 10, 40), new T.MeshBasicMaterial({ color }));
  const fill = new T.Mesh(new T.CircleGeometry(1, 40), new T.MeshBasicMaterial({ color, transparent: true, opacity: 0.55, side: T.DoubleSide }));
  const swirl = new T.Mesh(new T.RingGeometry(0.35, 0.55, 30, 1, 0, 4), new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.5, side: T.DoubleSide }));
  swirl.position.z = 0.01; g.add(ring, fill, swirl); g.userData.swirl = swirl; return g;
}
function faceRect(rec, n) { // 2 lateral axes of the face, as [axisIndex, min, max]
  const ax = [0, 1, 2].filter(a => Math.abs(n.getComponent(a)) < 0.5);
  return ax.map(a => [a, rec.min.getComponent(a), rec.max.getComponent(a)]);
}
function placePortal(k, point, n, rec, fixed) {
  const P = portals[k], O = portals[k === 'cyan' ? 'orange' : 'cyan'];
  const wall = Math.abs(n.y) < 0.5;
  const up = wall ? V(0, 1, 0) : V(-Math.sin(yaw), 0, -Math.cos(yaw)).multiplyScalar(n.y > 0 ? 1 : -1);
  if (!wall) { if (Math.abs(up.x) > Math.abs(up.z)) up.set(Math.sign(up.x), 0, 0); else up.set(0, 0, Math.sign(up.z)); }
  const hw = wall ? 0.65 : 1.0, hh = wall ? 1.05 : 1.0, c = point.clone();
  if (rec) {
    const right = V().crossVectors(up, n);
    for (const [a, lo, hi] of faceRect(rec, n)) {
      const half = Math.abs(up.getComponent(a)) > 0.5 ? hh : Math.abs(right.getComponent(a)) > 0.5 ? hw : 0;
      if (hi - lo < half * 2) return false;
      c.setComponent(a, Math.min(hi - half, Math.max(lo + half, c.getComponent(a))));
    }
    if (wall) { // sit the door on the floor below when it's close
      ray.set(c.clone().addScaledVector(n, 0.3), V(0, -1, 0)); ray.far = 3;
      const h = ray.intersectObjects(solids.map(s => s.mesh), false)[0];
      if (h && c.y - hh - h.point.y < 1.2) c.y = Math.max(c.y, h.point.y + hh + 0.01);
      if (c.y + hh > rec.max.y + 0.01 && rec.max.y - rec.min.y >= hh * 2) c.y = rec.max.y - hh;
      if (c.y - hh < rec.min.y - 0.01) return false;
    }
    if (O.on && O.n.dot(n) > 0.9 && O.c.distanceTo(c) < (wall ? 1.3 : 1.7)) return false;
  }
  c.addScaledVector(n, 0.002);
  Object.assign(P, { on: true, c, n: n.clone(), up, wall, hw, hh, fixed });
  P.g.visible = true; P.g.position.copy(c).addScaledVector(n, 0.03);
  const m = new T.Matrix4().makeBasis(V().crossVectors(up, n), up, n); P.g.quaternion.setFromRotationMatrix(m);
  P.g.scale.set(hw, hh, 1); P.pop = 0; return true;
}
function shoot(k) {
  if (G.state !== 'play') return;
  if (LEVELS[lv].onlyCyan && k === 'orange') return showMsg('This room only needs the cyan door.');
  const dir = V(-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch));
  ray.set(eye(), dir); ray.far = 200;
  const hit = ray.intersectObjects([...solids.map(s => s.mesh), ...cubes.map(c => c.core)], false)[0];
  flash(k);
  if (!hit || !hit.object.userData.rec) return;
  const rec = hit.object.userData.rec, n = hit.face.normal.clone().round();
  if (rec.type !== 'w') { G.fx.sfx('step'); return showMsg('Doors only stick to WHITE panels.', 1.6); }
  if (!placePortal(k, hit.point, n, rec)) { showMsg('Not enough room there.', 1.4); G.fx.sfx('hurt'); }
  else { G.fx.sfx('shoot'); G.fx.burst(hit.point.x, hit.point.y, hit.point.z, k === 'cyan' ? 0x21d4c4 : 0xff7a1a, 14, { speed: 3 }); }
}
function flash(k) { ui.cross.style.borderColor = k === 'cyan' ? '#21d4c4' : '#ff7a1a'; setTimeout(() => ui.cross.style.borderColor = '', 120); }
function basis(P, entering) { const f = entering ? P.n.clone().negate() : P.n.clone(); const u = P.up.clone(); const r = V().crossVectors(f, u); return [f, u, r]; }
function mapVec(v, A, B) { const [fa, ua, ra] = basis(A, true), [fb, ub, rb] = basis(B, false); return V().addScaledVector(fb, v.dot(fa)).addScaledVector(ub, v.dot(ua)).addScaledVector(rb, v.dot(ra)); }
function inFoot(P, p, pad = 0) { const d = V().subVectors(p, P.c), r = V().crossVectors(P.up, P.n); return Math.abs(d.dot(r)) < P.hw + pad - (P.wall ? PR : 0) * 0 && Math.abs(d.dot(P.up)) < P.hh + pad; }
function behind(P, rec) { // box sits behind the door's plane
  const a = [0, 1, 2].find(i => Math.abs(P.n.getComponent(i)) > 0.5), s = P.n.getComponent(a), pc = P.c.getComponent(a);
  return s > 0 ? rec.max.getComponent(a) <= pc + 0.02 : rec.min.getComponent(a) >= pc - 0.02;
}
const both = () => portals.cyan.on && portals.orange.on;
function ignored(rec, p) { if (!both()) return false; for (const k of ['cyan', 'orange']) { const P = portals[k]; if (rec.type !== 'door' && inFoot(P, p, 0.05) && Math.abs(V().subVectors(p, P.c).dot(P.n)) < 1.6 && behind(P, rec)) return true; } return false; }
function tryTeleport() {
  if (!both() || tpCd > 0) return;
  for (const k of ['cyan', 'orange']) {
    const A = portals[k], B = portals[k === 'cyan' ? 'orange' : 'cyan'];
    const rel = V().subVectors(pl.p, A.c), d = rel.dot(A.n);
    if (d < 0.05 && d > -1.2 && inFoot(A, pl.p, 0.1) && pl.v.dot(A.n) < 0.5) {
      const nv = mapVec(pl.v, A, B), look = mapVec(V(-Math.sin(yaw), 0, -Math.cos(yaw)), A, B);
      let np;
      if (B.wall) { np = B.c.clone().addScaledVector(B.n, PR + 0.35); np.y = B.c.y - B.hh + PH + 0.06; if (nv.dot(B.n) < 2.5) nv.addScaledVector(B.n, 2.5 - nv.dot(B.n)); }
      else if (B.n.y > 0) { np = B.c.clone().addScaledVector(B.n, PH + 0.1); if (nv.y < 3) nv.y = 3; }
      else { np = B.c.clone().addScaledVector(B.n, PH + 0.15); }
      pl.p.copy(np); pl.v.copy(nv); tpCd = 0.25;
      if (B.wall && !A.wall) yaw = Math.atan2(-B.n.x, -B.n.z); else if (Math.hypot(look.x, look.z) > 0.2) yaw = Math.atan2(-look.x, -look.z);
      if (carry) carry.p.copy(holdPos());
      B.pop = 1; G.fx.sfx('dash'); G.fx.flash(k === 'cyan' ? '#ff7a1a' : '#21d4c4', 0.22); G.fx.buzz(20); return;
    }
  }
}

// ---------- physics ----------
function overlaps(p, h, r, rec) { return p.x + r > rec.min.x && p.x - r < rec.max.x && p.y + h > rec.min.y && p.y - h < rec.max.y && p.z + r > rec.min.z && p.z - r < rec.max.z; }
function moveBody(p, v, h, r, dt, isPlayer) {
  let ground = false;
  for (const a of ['x', 'y', 'z']) {
    p[a] += v[a] * dt;
    for (const rec of solids) {
      if (rec.open > 0.95) continue;
      if (isPlayer && ignored(rec, p)) continue;
      if (!overlaps(p, h, r, rec)) continue;
      const ext = a === 'y' ? h : r;
      if (v[a] > 0) p[a] = rec.min[a] - ext - 0.001; else if (v[a] < 0) { p[a] = rec.max[a] + ext + 0.001; if (a === 'y') ground = true; }
      else { const mid = (rec.min[a] + rec.max[a]) / 2; p[a] = p[a] < mid ? rec.min[a] - ext - 0.001 : rec.max[a] + ext + 0.001; }
      v[a] = 0;
    }
  }
  return ground;
}
const eye = () => pl.p.clone().add(V(0, EYE, 0));
const holdPos = () => eye().add(V(-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch)).multiplyScalar(1.7));
function grab() {
  if (G.state !== 'play') return;
  if (carry) { carry.v.set(pl.v.x, 0, pl.v.z); carry = null; return; }
  let best = null, bd = 2.8; for (const c of cubes) { const d = c.p.distanceTo(eye()); if (d < bd) { bd = d; best = c; } }
  if (best) { carry = best; G.fx.sfx('select'); } else showMsg('Nothing to grab — walk up to a cube.', 1.4);
}
function inBox(p, b) { return p.x > b.min.x && p.x < b.max.x && p.y > b.min.y - 0.1 && p.y < b.max.y && p.z > b.min.z && p.z < b.max.z; }
function die(msg) { G.fx.sfx('hurt'); G.fx.shake(0.8); G.fx.flash('#6b8f1a', 0.4); showMsg(msg, 2.5); const keep = portals.orange.fixed; load(lv); if (keep) { } }

game({
  id: 'blinklab', title: 'Blink Lab', sky: 0x1a1f2e, fov: 72,
  fmt: n => n + ' rooms', useR: true,
  keys: '[Mouse] look · [WASD] move · [Space] jump · [Q] / [LMB] cyan door · [E] / [RMB] orange door · [F] grab · [Arrows] look · [R] restart room',
  howto: 'Shoot linked blink doors onto WHITE panels and walk through them. 8 test rooms.<br><b>Desktop:</b> the mouse looks around (no click needed) · left click or <b>Q</b> = cyan · right click or <b>E</b> = orange · WASD move · Space jump · <b>F</b> grab · ←→↑↓ also look · R restart room. Clear a room in under 60s for a ★ speed star.<br><b>Phone:</b> left thumb moves, drag on the right to look, buttons to shoot / jump / grab.',
  init(g) {
    G = g; T = g.T; S = g.scene; ray = new T.Raycaster(); G.camera.rotation.order = 'YXZ'; G.wantLock = true;
    mats = { white: new T.MeshStandardMaterial({ color: 0xeef1f6, roughness: 0.85 }), dark: new T.MeshStandardMaterial({ color: 0x3b4252, roughness: 0.7, metalness: 0.2 }),
      lineW: new T.LineBasicMaterial({ color: 0xb8c0d0 }), lineD: new T.LineBasicMaterial({ color: 0x232733 }), door: new T.MeshStandardMaterial({ color: 0x8a93a6, metalness: 0.5, roughness: 0.4 }),
      goo: new T.MeshStandardMaterial({ color: 0x6b8f1a, emissive: 0x2f4a00, roughness: 0.3 }), exit: new T.MeshBasicMaterial({ color: 0x3fd65a }), beam: new T.MeshBasicMaterial({ color: 0x3fd65a, transparent: true, opacity: 0.25, side: T.DoubleSide }),
      btn: new T.MeshStandardMaterial({ color: 0xe0303a, emissive: 0x400000 }), cube: new T.MeshStandardMaterial({ color: 0x9aa3b5, roughness: 0.5, metalness: 0.3 }), corner: new T.MeshStandardMaterial({ color: 0x4a5163 }), cubeGlow: new T.MeshBasicMaterial({ color: 0x21d4c4 }) };
    S.add(new T.AmbientLight(0xffffff, 0.6));
    portals = { cyan: { g: makePortalMesh(0x21d4c4), on: false }, orange: { g: makePortalMesh(0xff7a1a), on: false } };
    const css = document.createElement('style'); css.textContent = `
      .bl-cross{position:fixed;left:50%;top:50%;width:22px;height:22px;margin:-11px 0 0 -11px;border:2px solid #fff9;border-radius:50%;z-index:5;pointer-events:none;transition:border-color .1s}
      .bl-cross:before,.bl-cross:after{content:'';position:absolute;top:4px;width:6px;height:10px;border-radius:6px}
      .bl-cross:before{left:-10px;background:var(--c1,#21d4c455)}.bl-cross:after{right:-10px;background:var(--c2,#ff7a1a55)}
      .bl-lvl{position:fixed;top:58px;left:12px;z-index:5;font-weight:800;font-size:14px;background:rgba(20,27,51,.8);border:1px solid var(--line);border-radius:10px;padding:6px 10px}
      .bl-msg{position:fixed;left:50%;top:64%;transform:translateX(-50%);z-index:5;max-width:min(92vw,560px);text-align:center;background:rgba(10,14,30,.85);border:1px solid var(--line);border-radius:12px;padding:10px 14px;font-size:14px;font-weight:600;transition:opacity .4s;pointer-events:none}
      .bl-btns{position:fixed;right:12px;bottom:34px;z-index:6;display:grid;grid-template-columns:auto auto;gap:8px}
      .bl-btns button{width:72px;height:60px;border-radius:14px;border:1px solid var(--line);background:rgba(28,37,71,.85);color:var(--text);font-weight:900;font-size:13px;touch-action:none}
      .bl-btns .c{background:#21d4c4;color:#022}.bl-btns .o{background:#ff7a1a;color:#200}
      .bl-joy{position:fixed;left:18px;bottom:40px;width:120px;height:120px;border-radius:50%;background:rgba(28,37,71,.5);border:2px solid var(--line);z-index:6;touch-action:none}
      .bl-joy i{position:absolute;left:35px;top:35px;width:50px;height:50px;border-radius:50%;background:#eef2ff;opacity:.8}
      .bl-restart{position:fixed;top:58px;right:12px;z-index:6;border:1px solid var(--line);background:rgba(20,27,51,.85);color:var(--text);border-radius:10px;padding:6px 10px;font-weight:800}
      @media (hover:hover) and (pointer:fine){.bl-btns,.bl-joy{display:none}}`;
    document.head.appendChild(css);
    const el = (tag, cls, html = '') => { const e = document.createElement(tag); e.className = cls; e.innerHTML = html; document.body.appendChild(e); return e; };
    ui = { cross: el('div', 'bl-cross'), lvl: el('div', 'bl-lvl'), msg: el('div', 'bl-msg'), btns: el('div', 'bl-btns'), joy: el('div', 'bl-joy', '<i></i>'), restart: el('button', 'bl-restart', 'Restart room') };
    ui.restart.onclick = () => { if (G.state === 'play') load(lv); };
    const btn = (t, c, f) => { const b = document.createElement('button'); b.textContent = t; b.className = c; b.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); f(); }); ui.btns.appendChild(b); };
    btn('CYAN', 'c', () => shoot('cyan')); btn('ORANGE', 'o', () => shoot('orange')); btn('JUMP', '', () => { if (pl.ground) pl.v.y = JUMP; }); btn('GRAB', '', grab);
    // joystick
    const J = ui.joy, knob = J.firstChild; let jid = null;
    const ju = e => { const r = J.getBoundingClientRect(); let x = (e.clientX - r.left - 60) / 45, y = (e.clientY - r.top - 60) / 45; const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; } joy.x = x; joy.y = y; knob.style.transform = `translate(${x * 35}px,${y * 35}px)`; };
    J.addEventListener('pointerdown', e => { e.stopPropagation(); jid = e.pointerId; J.setPointerCapture(jid); ju(e); });
    J.addEventListener('pointermove', e => { if (e.pointerId === jid) ju(e); });
    const je = () => { jid = null; joy.x = joy.y = 0; knob.style.transform = ''; }; J.addEventListener('pointerup', je); J.addEventListener('pointercancel', je);
    // look: mouse (pointer lock) + touch drag
    const cv = G.renderer.domElement; let lid = null, lx = 0, ly = 0;
    cv.addEventListener('contextmenu', e => e.preventDefault());
    cv.addEventListener('pointerdown', e => {
      if (G.state !== 'play') return;
      if (e.pointerType === 'mouse') { if (document.pointerLockElement !== cv) { cv.requestPointerLock?.(); return; } shoot(e.button === 2 ? 'orange' : 'cyan'); return; }
      lid = e.pointerId; lx = e.clientX; ly = e.clientY;
    });
    cv.addEventListener('pointermove', e => { if (e.pointerId === lid) { yaw -= (e.clientX - lx) * 0.006; pitch -= (e.clientY - ly) * 0.006; lx = e.clientX; ly = e.clientY; } });
    cv.addEventListener('pointerup', e => { if (e.pointerId === lid) lid = null; });
    addEventListener('mousemove', e => { if (document.pointerLockElement === cv) { yaw -= e.movementX * 0.0025; pitch -= e.movementY * 0.0025; } });
    addEventListener('keydown', e => { kc.add(e.code); if (G.state !== 'play' || e.repeat) return; if (e.code === 'KeyF' || e.code === 'KeyG') grab(); if (e.code === 'KeyR') { load(lv); G.fx.sfx('select'); } if (e.code === 'KeyQ' || e.code === 'Digit1') shoot('cyan'); if (e.code === 'KeyE' || e.code === 'Digit2') shoot('orange'); });
    addEventListener('keyup', e => kc.delete(e.code)); addEventListener('blur', () => kc.clear());
    G.onPress(k => { if (k === 'act' && pl.ground) { pl.v.y = JUMP; G.fx.sfx('jump'); } });
    // aim marker on the surface under the crosshair
    aimM = new T.Mesh(new T.RingGeometry(0.16, 0.24, 24), new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.8, depthTest: false })); aimM.renderOrder = 9; S.add(aimM);
    { const n = 60, pp = new Float32Array(n * 3); const gg = new T.BufferGeometry(); gg.setAttribute('position', new T.Float32BufferAttribute(pp, 3)); sparks = new T.Points(gg, new T.PointsMaterial({ color: 0xffffff, size: 0.09, transparent: true, opacity: 0.9, blending: T.AdditiveBlending, depthWrite: false })); S.add(sparks); }
    const saved = Math.min(+localStorage.getItem(SAVE) || 0, LEVELS.length - 1);
    load(saved);
    G.camera.position.copy(eye());
  },
  start() { stars = 0; t0 = performance.now(); load(Math.min(+localStorage.getItem(SAVE) || 0, LEVELS.length - 1)); },
  idle(g, dt, t) { yaw += dt * 0.1; G.camera.position.copy(eye()); G.camera.rotation.set(0, 0, 0); G.camera.rotateY(yaw); G.camera.rotateX(-0.15); },
  update(g, dt, t) {
    tpCd -= dt; pitch = Math.max(-1.5, Math.min(1.5, pitch));
    const ix = (kc.has('KeyD') ? 1 : 0) - (kc.has('KeyA') ? 1 : 0) + joy.x, iz = (kc.has('KeyW') ? 1 : 0) - (kc.has('KeyS') ? 1 : 0) - joy.y;
    yaw -= ((kc.has('ArrowRight') ? 1 : 0) - (kc.has('ArrowLeft') ? 1 : 0)) * dt * 2.4; pitch += ((kc.has('ArrowUp') ? 1 : 0) - (kc.has('ArrowDown') ? 1 : 0)) * dt * 1.6;
    roomT += dt;
    const fw = V(-Math.sin(yaw), 0, -Math.cos(yaw)), rt = V(Math.cos(yaw), 0, -Math.sin(yaw));
    const wish = V().addScaledVector(fw, iz).addScaledVector(rt, ix); if (wish.length() > 1) wish.normalize();
    if (pl.ground) { const k = Math.min(1, dt * 12); pl.v.x += (wish.x * WALK - pl.v.x) * k; pl.v.z += (wish.z * WALK - pl.v.z) * k; }
    else { const before = Math.hypot(pl.v.x, pl.v.z); pl.v.x += wish.x * 9 * dt; pl.v.z += wish.z * 9 * dt; const after = Math.hypot(pl.v.x, pl.v.z), cap = Math.max(WALK, before); if (after > cap) { pl.v.x *= cap / after; pl.v.z *= cap / after; } }
    pl.v.y = Math.max(-32, pl.v.y - GRAV * dt);
    const steps = Math.ceil(pl.v.length() * dt / 0.25) || 1;
    pl.ground = false;
    for (let i = 0; i < steps; i++) { if (moveBody(pl.p, pl.v, PH, PR, dt / steps, true)) pl.ground = true; tryTeleport(); }
    if (goo.some(gz => inBox(pl.p.clone().setY(pl.p.y - PH + 0.05), gz)) || pl.p.y < -60) return die('Splash! Back to the start of the room.');
    // cubes
    for (const c of cubes) {
      if (c === carry) { const tgt = holdPos(); c.p.lerp(tgt, Math.min(1, dt * 18)); if (c.p.distanceTo(tgt) > 3) carry = null; c.v.set(0, 0, 0); }
      else { c.v.y = Math.max(-30, c.v.y - GRAV * dt); const gr = moveBody(c.p, c.v, 0.4, 0.4, dt, false); if (gr) { c.v.x *= 0.85; c.v.z *= 0.85; } }
      if (goo.some(gz => inBox(c.p, gz)) || c.p.y < -60) { c.p.copy(c.home); c.v.set(0, 0, 0); if (carry === c) carry = null; showMsg('The cube fizzled — a new one appeared.', 2); }
      c.m.position.copy(c.p); c.m.rotation.y = c === carry ? yaw : c.m.rotation.y;
    }
    // buttons + doors
    let on = 0;
    for (const b of buttons) {
      const press = [pl.p.clone().setY(pl.p.y - PH), ...cubes.filter(c => c !== carry).map(c => c.p.clone().setY(c.p.y - 0.4))].some(p => Math.hypot(p.x - b.x, p.z - b.z) < 0.95 && Math.abs(p.y - (b.y + 0.2)) < 0.35);
      if (press !== b.on) { b.on = press; b.top.material.color.set(press ? 0x3fd65a : 0xe0303a); b.top.position.y = b.y + (press ? 0.1 : 0.16); }
      if (press) on++;
    }
    for (const d of doors) { const want = on >= d.need ? 1 : 0; d.open += (want - d.open) * Math.min(1, dt * 4); d.mesh.position.y = (d.min.y + d.max.y) / 2 + d.open * 3.4; d.mesh.scale.y = 1 - d.open * 0.9; }
    // portals fx
    for (const k of ['cyan', 'orange']) { const P = portals[k]; if (!P.on) continue; P.g.userData.swirl.rotation.z += dt * 3; P.pop = Math.max(0, (P.pop || 0) - dt * 3); const s = 1 + P.pop * 0.25; P.g.scale.set(P.hw * s, P.hh * s, 1); }
    ui.cross.style.setProperty('--c1', portals.cyan.on ? '#21d4c4' : '#21d4c433'); ui.cross.style.setProperty('--c2', portals.orange.on ? '#ff7a1a' : '#ff7a1a33');
    exitBox.beam.rotation.y += dt;
    if (inBox(pl.p.clone().setY(pl.p.y - PH + 0.2), exitBox)) {
      if (lv + 1 >= LEVELS.length) { localStorage.setItem(SAVE, 0); G.setScore(LEVELS.length); return G.over(LEVELS.length, 'All 8 rooms cleared!'); }
      const best = +localStorage.getItem('voxelrush_best_blinklab') || 0; if (lv + 1 > best) localStorage.setItem('voxelrush_best_blinklab', lv + 1);
      const fast = roomT < 60; if (fast) stars++; G.fx.sfx(fast ? 'power' : 'win'); G.fx.flash('#3fd65a', 0.25);
      load(lv + 1); showMsg((fast ? '★ Speed star! ' : 'Room clear! ') + LEVELS[lv].hint, 9);
    }
    msgT -= dt; if (msgT < 0) ui.msg.style.opacity = 0;
    const cam = G.camera; cam.position.copy(eye()); cam.rotation.set(0, 0, 0, 'YXZ'); cam.rotation.order = 'YXZ'; cam.rotation.y = yaw; cam.rotation.x = pitch;
    // aim marker + portal sparks
    { const dir = V(-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch)); ray.set(eye(), dir); ray.far = 200; const h = ray.intersectObjects(solids.map(s => s.mesh), false)[0];
      if (h && h.face) { const n = h.face.normal.clone().round(), ok = h.object.userData.rec && h.object.userData.rec.type === 'w'; aimM.visible = true; aimM.position.copy(h.point).addScaledVector(n, 0.02); aimM.lookAt(h.point.clone().add(n)); aimM.material.color.set(ok ? 0xffffff : 0xff4a4a); aimM.scale.setScalar((ok ? 1 : 0.7) * (1 + Math.sin(t * 6) * 0.12) * Math.max(0.6, Math.min(3, h.distance * 0.25))); } else aimM.visible = false;
      const pa = sparks.geometry.attributes.position; let j = 0; for (const k of ['cyan', 'orange']) { const P = portals[k]; for (let i = 0; i < 30; i++, j++) { if (!P.on) { pa.setXYZ(j, 0, -999, 0); continue; } const a = i / 30 * 6.283 + t * (k === 'cyan' ? 1.5 : -1.5), rr = 1 + Math.sin(t * 4 + i) * 0.08, r = V().crossVectors(P.up, P.n); const q = P.c.clone().addScaledVector(r, Math.cos(a) * P.hw * rr).addScaledVector(P.up, Math.sin(a) * P.hh * rr).addScaledVector(P.n, 0.06 + (i % 3) * 0.04); pa.setXYZ(j, q.x, q.y, q.z); } } pa.needsUpdate = true; }
    ui.lvl.textContent = `Room ${lv + 1}/${LEVELS.length}: ${LEVELS[lv].name} · ${Math.floor(roomT)}s${stars ? ' · ★' + stars : ''}`;
    window.__dbg = { yaw: +yaw.toFixed(2), pitch: +pitch.toFixed(2), stars, lv, p: pl.p.toArray().map(n => +n.toFixed(2)), cy: portals.cyan.on, or: portals.orange.on };
  },
});
// test hooks (used by automated checks)
window.__bl = { shootAt(k, x, y, z, nx, ny, nz) { const rec = solids.find(r => r.type === 'w' && x >= r.min.x - 0.01 && x <= r.max.x + 0.01 && y >= r.min.y - 0.01 && y <= r.max.y + 0.01 && z >= r.min.z - 0.01 && z <= r.max.z + 0.01); return placePortal(k, V(x, y, z), V(nx, ny, nz), rec); }, load: i => load(i), get pl() { return pl; }, setLook(y, p) { yaw = y; pitch = p; }, shoot, grab, get cubes() { return cubes; }, get buttons() { return buttons; }, get doors() { return doors; } };
