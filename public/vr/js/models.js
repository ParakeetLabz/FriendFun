// VoxelRush shared models — original procedural low-poly/voxel models for any 3D game.
// import { M } from '../models.js?v=1';   then e.g.  const k = M.kart(0x21d4c4); scene.add(k);
// Every builder returns a THREE.Group (feet/base at y=0, facing +z unless noted). Pass a colour as number or '#hex'.
// Props: M.tree(), M.pine(), M.rock(), M.bush(), M.cloud(), M.flower(); M.scatter(scene, 'tree', n, {area, avoid}) uses instancing.
// Creatures/things: M.blob(), M.bird(), M.invader(kind), M.ship(), M.kart(color, driverColors?), M.tower(level), M.creep(color),
// M.coin(), M.gem(), M.snakeHead(), M.snakeBody(), M.paddle(), M.ball(), M.brick(color), M.crate(), M.fence(len).
import { T } from './three-load.js?v=1';
import { buildPlayer } from './player.js?v=1';

const G = {}, Mt = {};
const geo = (k, f) => G[k] || (G[k] = f());
const col = c => (c instanceof T.Color ? c : new T.Color(c));
export function mat(c, o = {}) {
  const k = col(c).getHexString() + JSON.stringify(o);
  return Mt[k] || (Mt[k] = new T.MeshStandardMaterial({ color: col(c), roughness: o.r ?? 0.55, metalness: o.m ?? 0.02, emissive: o.e != null ? col(o.e) : 0x000000, emissiveIntensity: o.ei ?? 1, transparent: !!o.op, opacity: o.op ?? 1, flatShading: !!o.flat }));
}
const basic = c => Mt['b' + c] || (Mt['b' + c] = new T.MeshBasicMaterial({ color: c }));
export const shade = (c, f) => col(c).clone().multiplyScalar(f);
const mesh = (g, m, x = 0, y = 0, z = 0, parent) => { const o = new T.Mesh(g, m); o.position.set(x, y, z); o.castShadow = true; o.receiveShadow = true; if (parent) parent.add(o); return o; };
export const rbox = (w, h, d, r = 0.12, s = 2) => geo(`rb${w},${h},${d},${r},${s}`, () => new T.RoundedBoxGeometry(w, h, d, s, Math.min(r, Math.min(w, h, d) / 2 - 0.005)));
const sph = (r, a = 18, b = 12) => geo(`s${r},${a},${b}`, () => new T.SphereGeometry(r, a, b));
const cyl = (a, b, h, n = 16) => geo(`c${a},${b},${h},${n}`, () => new T.CylinderGeometry(a, b, h, n));
const cone = (r, h, n = 8) => geo(`k${r},${h},${n}`, () => new T.ConeGeometry(r, h, n));
const ico = (r, d = 0) => geo(`i${r},${d}`, () => new T.IcosahedronGeometry(r, d));
const BLK = 0x15151c, WHT = 0xffffff;

// a cartoon face (two eyes with shine, optional mouth/cheeks) on a +z surface at (0,y,z)
export function face(parent, y, z, s = 1, o = {}) {
  const g = new T.Group(); g.position.set(0, y, z); parent.add(g);
  for (const sx of [-1, 1]) {
    const e = mesh(sph(0.13 * s, 12, 8), mat(BLK, { r: 0.2 }), sx * 0.3 * s, 0.05 * s, 0, g); e.scale.set(1, 1.25, 0.6);
    const w = mesh(sph(0.045 * s, 8, 6), basic(WHT), sx * 0.3 * s + 0.04 * s, 0.11 * s, 0.07 * s, g); w.castShadow = false;
    if (o.cheeks !== false) { const c = mesh(sph(0.08 * s, 10, 6), mat(o.cheek ?? 0xff8fa8, { op: 0.75 }), sx * 0.48 * s, -0.13 * s, -0.02 * s, g); c.scale.set(1, 0.6, 0.3); c.castShadow = false; }
    if (o.brows) { const b = mesh(rbox(0.22 * s, 0.05 * s, 0.05 * s, 0.02), mat(BLK), sx * 0.3 * s, 0.26 * s, 0.02 * s, g); b.rotation.z = -sx * 0.35; }
  }
  if (o.mouth !== false) { const m = mesh(geo('mouth' + s, () => new T.TorusGeometry(0.11 * s, 0.025 * s, 6, 12, Math.PI)), mat(BLK), 0, -0.14 * s, 0.01 * s, g); m.rotation.z = Math.PI; }
  return g;
}

// ---------------- props ----------------
export function tree(o = {}) {
  const g = new T.Group(), h = o.h ?? 2.2, c = o.color ?? 0x3fae4f;
  mesh(cyl(0.22, 0.3, h, 7), mat(0x7a4b2a, { flat: true }), 0, h / 2, 0, g);
  [[0, h + 0.7, 0, 1.25], [0.55, h + 0.2, 0.25, 0.85], [-0.5, h + 0.35, -0.2, 0.9], [0.05, h + 1.45, 0.1, 0.8]].forEach(([x, y, z, r], i) => mesh(ico(r, 0), mat(shade(c, 0.9 + i * 0.07), { flat: true, r: 0.8 }), x, y, z, g));
  return g;
}
export function pine(o = {}) {
  const g = new T.Group(), c = o.color ?? 0x2f8a52;
  mesh(cyl(0.18, 0.24, 1.2, 6), mat(0x6b4226, { flat: true }), 0, 0.6, 0, g);
  for (let i = 0; i < 3; i++) mesh(cone(1.3 - i * 0.32, 1.5, 7), mat(shade(c, 0.85 + i * 0.12), { flat: true, r: 0.8 }), 0, 1.5 + i * 0.85, 0, g);
  return g;
}
export function rock(o = {}) { const g = new T.Group(); const r = mesh(ico(o.r ?? 0.8, 0), mat(o.color ?? 0x8b93a3, { flat: true, r: 0.9 }), 0, (o.r ?? 0.8) * 0.5, 0, g); r.scale.set(1.2, 0.75, 1); r.rotation.y = Math.random() * 6; return g; }
export function bush(o = {}) { const g = new T.Group(), c = o.color ?? 0x4cbb5a; [[0, 0.45, 0, 0.6], [0.5, 0.35, 0.1, 0.45], [-0.45, 0.35, 0, 0.45]].forEach(([x, y, z, r]) => mesh(ico(r, 1), mat(c, { flat: true, r: 0.85 }), x, y, z, g)); return g; }
export function flower(o = {}) { const g = new T.Group(); mesh(cyl(0.03, 0.03, 0.5, 4), mat(0x3d9b46), 0, 0.25, 0, g); mesh(sph(0.12, 8, 6), mat(o.color ?? 0xff6fae), 0, 0.55, 0, g); mesh(sph(0.06, 6, 4), mat(0xffe066), 0, 0.58, 0.08, g); return g; }
export function cloud(o = {}) {
  const g = new T.Group(), m = mat(o.color ?? 0xffffff, { r: 1, op: o.op ?? 0.95 });
  [[0, 0, 0, 1.4], [1.3, -0.2, 0.1, 1], [-1.3, -0.25, 0, 1.05], [0.5, 0.55, -0.2, 0.9], [-0.6, 0.4, 0.2, 0.8]].forEach(([x, y, z, r]) => { const s = mesh(ico(r, 1), m, x, y, z, g); s.castShadow = false; s.scale.y = 0.8; });
  return g;
}
export function crate(o = {}) { const g = new T.Group(), s = o.s ?? 1; mesh(rbox(s, s, s, 0.06), mat(o.color ?? 0xc58a4a), 0, s / 2, 0, g); for (const z of [-1, 1]) { const b = mesh(rbox(s * 1.02, s * 0.16, s * 0.06, 0.02), mat(0x8a5a2b), 0, s / 2, z * s * 0.5, g); const b2 = b.clone(); b2.rotation.z = Math.PI / 4; b2.scale.x = 1.3; g.add(b2); } return g; }
export function fence(len = 4, o = {}) { const g = new T.Group(), m = mat(o.color ?? 0xf1e3c6); for (let x = 0; x <= len; x += 1) mesh(rbox(0.18, 1, 0.18, 0.05), m, x - len / 2, 0.5, 0, g); for (const y of [0.35, 0.75]) mesh(rbox(len + 0.2, 0.12, 0.1, 0.03), m, 0, y, 0, g); return g; }

// Instanced scatter of a prop: one draw call per part. avoid(x,z) → true to skip a spot.
export function scatter(scene, kind, n, o = {}) {
  const proto = ({ tree, pine, rock, bush, flower, cloud })[kind](o), parts = [];
  proto.updateMatrixWorld(true); proto.traverse(m => { if (m.isMesh) parts.push(m); });
  const [ax, az] = o.area ?? [60, 60], cx = o.cx ?? 0, cz = o.cz ?? 0, y = o.y ?? 0, pts = [];
  for (let tries = 0; pts.length < n && tries < n * 20; tries++) { const x = cx + (Math.random() - 0.5) * ax * 2, z = cz + (Math.random() - 0.5) * az * 2; if (o.avoid && o.avoid(x, z)) continue; pts.push([x, z]); }
  const grp = new T.Group(), M4 = new T.Matrix4(), Q = new T.Quaternion(), S = new T.Vector3(), P = new T.Vector3(), E = new T.Euler();
  for (const p of parts) {
    const im = new T.InstancedMesh(p.geometry, p.material, pts.length); im.castShadow = kind !== 'cloud' && kind !== 'flower'; im.receiveShadow = true;
    pts.forEach(([x, z], i) => { const s = (o.scale ?? 1) * (0.75 + ((i * 7919) % 100) / 200); E.set(0, ((i * 104729) % 628) / 100, 0); Q.setFromEuler(E); S.setScalar(s); P.set(x, y, z);
      M4.compose(P, Q, S).multiply(p.matrixWorld); im.setMatrixAt(i, M4); });
    grp.add(im);
  }
  scene.add(grp); return grp;
}
// big ground with soft colour variation (vertex colours) — replaces a flat slab
export function ground(scene, w, d, c = 0x5cc85a, o = {}) {
  const g = new T.PlaneGeometry(w, d, Math.min(60, Math.ceil(w / 4)), Math.min(60, Math.ceil(d / 4))); g.rotateX(-Math.PI / 2);
  const base = col(c), cs = [], p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const n = Math.sin(p.getX(i) * 0.21) * Math.cos(p.getZ(i) * 0.17) * 0.5 + Math.sin(p.getX(i) * 0.05 + p.getZ(i) * 0.07) * 0.5; const k = 0.92 + n * 0.08; cs.push(base.r * k, base.g * k, base.b * k); }
  g.setAttribute('color', new T.Float32BufferAttribute(cs, 3));
  const m = new T.Mesh(g, new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 })); m.receiveShadow = true; m.position.y = o.y ?? 0; scene.add(m); return m;
}

// ---------------- characters & things ----------------
export function blob(c = 0x6fd3ff, o = {}) {
  const g = new T.Group(), s = o.s ?? 1;
  const body = mesh(sph(0.9 * s, 28, 18), mat(c, { r: 0.18, m: o.metal ?? 0.05, e: o.glow ?? 0x000000, ei: 0.35 }), 0, 0.82 * s, 0, g); body.scale.set(1, 0.84, 1);
  const shine = mesh(sph(0.22 * s, 10, 8), new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.55 }), -0.38 * s, 1.28 * s, 0.42 * s, g); shine.scale.set(1, 0.6, 0.5); shine.castShadow = false;
  const foot = mesh(geo('blobfoot' + s, () => new T.CylinderGeometry(0.78 * s, 0.9 * s, 0.18 * s, 24)), mat(shade(c, 0.75), { r: 0.3 }), 0, 0.12 * s, 0, g);
  g.userData.face = face(g, 0.98 * s, 0.8 * s, 1.15 * s, o);
  g.userData.body = body; g.userData.mat = body.material; return g;
}
export function bird(c = 0xffd23f) {
  const g = new T.Group();
  const body = mesh(rbox(1.1, 1, 1, 0.3, 3), mat(c, { r: 0.4 }), 0, 0, 0, g);
  mesh(rbox(0.8, 0.5, 0.9, 0.2), mat(shade(c, 1.15).lerp(new T.Color(0xffffff), 0.35)), 0.1, -0.22, 0, g);
  const beak = mesh(cone(0.22, 0.5, 4), mat(0xff8a1a), 0.72, -0.05, 0, g); beak.rotation.z = -Math.PI / 2;
  for (const z of [-1, 1]) { mesh(sph(0.16, 10, 8), mat(WHT, { r: 0.2 }), 0.38, 0.22, z * 0.36, g); mesh(sph(0.08, 8, 6), mat(BLK), 0.48, 0.22, z * 0.42, g); }
  const wing = mesh(rbox(0.6, 0.16, 0.5, 0.07), mat(shade(c, 0.85)), -0.15, 0, 0.58, g);
  const tail = mesh(rbox(0.3, 0.4, 0.5, 0.08), mat(shade(c, 0.8)), -0.62, 0.15, 0, g); tail.rotation.z = 0.5;
  const tuft = mesh(rbox(0.12, 0.35, 0.12, 0.04), mat(shade(c, 0.8)), 0.05, 0.62, 0, g); tuft.rotation.z = -0.3;
  g.userData = { wing, body }; return g;
}
const INV = [0xff4f9a, 0xffd23f, 0x3fd65a, 0x21d4c4, 0xb05cff];
export function invader(kind = 0, c) {
  const g = new T.Group(); c = c ?? INV[kind % 5]; const m = mat(c, { r: 0.35, e: c, ei: 0.18 }), dark = mat(shade(c, 0.55));
  if (kind % 3 === 0) { // crab: wide body, claws, antennae
    mesh(rbox(1.6, 0.8, 0.8, 0.2), m, 0, 0, 0, g);
    for (const s of [-1, 1]) { mesh(rbox(0.4, 0.55, 0.45, 0.12), dark, s * 1.0, -0.35, 0, g); mesh(rbox(0.16, 0.5, 0.16, 0.05), m, s * 0.45, 0.6, 0, g).rotation.z = -s * 0.4; mesh(sph(0.12), mat(0xffffff, { e: 0xffffff, ei: 0.6 }), s * 0.58, 0.85, 0, g); }
  } else if (kind % 3 === 1) { // squid: dome + tentacles
    mesh(geo('dome', () => new T.SphereGeometry(0.75, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2)), m, 0, -0.1, 0, g);
    for (let i = 0; i < 4; i++) mesh(rbox(0.18, 0.55, 0.18, 0.06), dark, -0.5 + i * 0.33, -0.4, 0, g);
  } else { // saucer-bug
    mesh(cyl(0.95, 0.75, 0.35, 18), m, 0, 0, 0, g); mesh(sph(0.45, 14, 10), mat(0xbfe9ff, { op: 0.8, r: 0.1 }), 0, 0.25, 0, g);
    for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; mesh(sph(0.09, 6, 4), mat(0xffe066, { e: 0xffe066, ei: 0.8 }), Math.cos(a) * 0.85, -0.05, Math.sin(a) * 0.85, g); }
  }
  const f = face(g, 0.05, 0.42, 1.1, { cheeks: false, brows: true, mouth: false }); f.rotation.x = -0.2;
  return g;
}
export function ship(c = 0x21d4c4) {
  const g = new T.Group();
  const hull = mesh(cone(0.7, 2.4, 6), mat(0xeef2ff, { r: 0.3, m: 0.3 }), 0, 0, -0.2, g); hull.rotation.x = -Math.PI / 2;
  mesh(sph(0.38, 14, 10), mat(0x6fd3ff, { r: 0.05, m: 0.2, op: 0.9 }), 0, 0.3, -0.1, g);
  for (const s of [-1, 1]) { const w = mesh(rbox(1.3, 0.14, 0.9, 0.05), mat(c, { r: 0.35 }), s * 0.9, -0.05, 0.45, g); w.rotation.z = s * 0.12; mesh(cyl(0.16, 0.2, 0.6, 10), mat(0x2a3566), s * 0.55, 0, 0.85, g).rotation.x = Math.PI / 2; mesh(sph(0.15, 8, 6), mat(0xff7a1a, { e: 0xff7a1a, ei: 1 }), s * 0.55, 0, 1.18, g); }
  return g;
}
export function kart(c = 0x21d4c4, driver) {
  const g = new T.Group(), body = mat(c, { r: 0.3, m: 0.25 }), dark = mat(0x1e2230, { r: 0.7 });
  mesh(rbox(1.7, 0.42, 2.7, 0.14), body, 0, 0.55, 0, g);                          // chassis
  mesh(rbox(1.2, 0.35, 0.8, 0.1), body, 0, 0.62, 1.25, g).rotation.x = 0.25;        // nose
  mesh(rbox(1.9, 0.12, 0.5, 0.05), dark, 0, 0.45, 1.6, g);                          // front bumper
  mesh(rbox(1.9, 0.1, 0.45, 0.04), mat(shade(c, 0.7)), 0, 1.45, -1.25, g);          // spoiler
  for (const s of [-1, 1]) mesh(rbox(0.1, 0.65, 0.1, 0.03), dark, s * 0.7, 1.1, -1.2, g);
  mesh(rbox(0.9, 0.7, 0.2, 0.08), dark, 0, 1.05, -0.55, g);                        // seat back
  const wheels = [];
  for (const [x, z, r] of [[-0.95, -0.9, 0.42], [0.95, -0.9, 0.42], [-0.9, 1.0, 0.34], [0.9, 1.0, 0.34]]) {
    const w = new T.Group(); w.position.set(x, r, z); g.add(w);
    mesh(cyl(r, r, 0.4, 14), dark, 0, 0, 0, w).rotation.z = Math.PI / 2; mesh(cyl(r * 0.5, r * 0.5, 0.42, 10), mat(0xc9ced8, { m: 0.6, r: 0.3 }), 0, 0, 0, w).rotation.z = Math.PI / 2;
    wheels.push(w);
  }
  mesh(cyl(0.08, 0.08, 0.5, 6), dark, 0, 1.05, 0.65, g).rotation.x = -0.6;          // steering column
  mesh(geo('wheel', () => new T.TorusGeometry(0.22, 0.05, 6, 14)), dark, 0, 1.25, 0.5, g).rotation.x = -0.6;
  const d = buildPlayer(driver, 'grin'); d.scale.setScalar(0.27); d.position.set(0, 0.55, -0.35); g.add(d);
  const L = d.userData.limbs; L.lleg.rotation.x = L.rleg.rotation.x = -1.5; L.larm.rotation.x = L.rarm.rotation.x = -1.1;
  d.traverse(m => { if (m.isMesh) m.castShadow = true; });
  g.userData = { wheels, driver: d }; return g;
}
export function tower(level = 1) {
  const g = new T.Group(), stone = mat(0x9aa3b5, { flat: true, r: 0.85 }), roof = [0x21d4c4, 0xffd23f, 0xff4f9a][Math.max(0, level - 1) % 3];
  mesh(rbox(0.9, 0.3, 0.9, 0.05), mat(0x6f7789), 0, 0.15, 0, g);
  mesh(cyl(0.34, 0.4, 1.0 + level * 0.15, 8), stone, 0, 0.8, 0, g);
  const top = new T.Group(); top.position.y = 1.35 + level * 0.15; g.add(top);
  mesh(cyl(0.46, 0.4, 0.22, 8), stone, 0, 0, 0, top);
  for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; mesh(rbox(0.16, 0.18, 0.16, 0.03), stone, Math.cos(a) * 0.38, 0.18, Math.sin(a) * 0.38, top); }
  const r = mesh(cone(0.5, 0.6, 8), mat(roof, { r: 0.4 }), 0, 0.5, 0, top);
  const gun = mesh(cyl(0.08, 0.1, 0.55, 8), mat(0x2a3040, { m: 0.5 }), 0, 0.12, 0.3, top); gun.rotation.x = Math.PI / 2;
  mesh(sph(0.1, 8, 6), mat(roof, { e: roof, ei: 0.8 }), 0, 0.86, 0, top);
  g.userData = { top, roof: r }; return g;
}
export function creep(c = 0xff6b6b, s = 1) {
  const g = new T.Group(); const b = mesh(rbox(0.62 * s, 0.62 * s, 0.62 * s, 0.14 * s), mat(c, { r: 0.4 }), 0, 0.38 * s, 0, g);
  face(g, 0.42 * s, 0.32 * s, 0.75 * s, { brows: true, cheeks: false });
  for (const x of [-1, 1]) mesh(rbox(0.18 * s, 0.14 * s, 0.24 * s, 0.05 * s), mat(shade(c, 0.6)), x * 0.18 * s, 0.07 * s, 0, g);
  g.userData.body = b; return g;
}
export function coin(c = 0xffd23f) { const g = new T.Group(); const m = mesh(cyl(0.45, 0.45, 0.12, 20), mat(c, { m: 0.75, r: 0.25, e: c, ei: 0.15 }), 0, 0, 0, g); m.rotation.x = Math.PI / 2; const s = mesh(rbox(0.16, 0.42, 0.16, 0.04), mat(shade(c, 0.75), { m: 0.7 }), 0, 0, 0.06, g); return g; }
export function gem(c = 0x7ff3ff) { const g = new T.Group(); const m = mesh(geo('gem', () => new T.OctahedronGeometry(0.45, 0)), mat(c, { r: 0.08, m: 0.3, e: c, ei: 0.25, flat: true }), 0, 0, 0, g); m.scale.y = 1.3; return g; }
export function snakeHead(c = 0x9cff6b) {
  const g = new T.Group(); mesh(rbox(0.92, 0.8, 0.92, 0.3, 3), mat(c, { r: 0.35 }), 0, 0, 0, g);
  for (const x of [-1, 1]) { mesh(sph(0.16, 10, 8), mat(WHT), x * 0.25, 0.32, 0.26, g); mesh(sph(0.08, 8, 6), mat(BLK), x * 0.25, 0.4, 0.34, g); }
  const tongue = mesh(rbox(0.12, 0.04, 0.4, 0.015), mat(0xff3b5c), 0, -0.12, 0.55, g); g.userData.tongue = tongue; return g;   // faces +z
}
export function snakeBody(c = 0x3fd65a) { const g = new T.Group(); mesh(rbox(0.86, 0.72, 0.86, 0.28, 3), mat(c, { r: 0.4 }), 0, 0, 0, g); mesh(rbox(0.5, 0.06, 0.5, 0.02), mat(shade(c, 1.25)), 0, 0.37, 0, g); return g; }
export function paddle(c = 0x21d4c4) { const g = new T.Group(); mesh(rbox(2.6, 0.45, 0.9, 0.2, 3), mat(c, { r: 0.25, m: 0.35 }), 0, 0, 0, g); for (const x of [-1, 1]) mesh(rbox(0.3, 0.5, 0.95, 0.12), mat(0xeef2ff, { m: 0.4 }), x * 1.25, 0, 0, g); mesh(rbox(1.4, 0.08, 0.92, 0.03), mat(0xffffff, { e: 0xffffff, ei: 0.5 }), 0, 0.2, 0, g); return g; }
export function ball(c = 0xffffff, r = 0.3) { const g = new T.Group(); mesh(sph(r, 18, 12), mat(c, { e: c, ei: 0.5, r: 0.2 }), 0, 0, 0, g); return g; }
export function brickGeo(w, h, d) { return rbox(w, h, d, 0.1, 2); }

export const M = { tree, pine, rock, bush, flower, cloud, crate, fence, scatter, ground, blob, bird, invader, ship, kart, tower, creep, coin, gem, snakeHead, snakeBody, paddle, ball, brickGeo, rbox, mat, shade, face };
