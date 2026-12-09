// Sunline Drive — original car designs (lofted curved panels), wheels, physics, traffic.
import { T } from '../three-hq-load.js?v=1';
import * as X from './sunline-tex.js?v=1';
const { clamp, lerp, sstep } = X;

function curve(pts) {
  const P = pts.slice().sort((a, b) => a[0] - b[0]), n = P.length;
  return z => { if (z <= P[0][0]) return P[0][1]; if (z >= P[n - 1][0]) return P[n - 1][1]; let i = 0; while (z > P[i + 1][0]) i++;
    const p0 = P[Math.max(0, i - 1)][1], p1 = P[i][1], p2 = P[i + 1][1], p3 = P[Math.min(n - 1, i + 2)][1], t = (z - P[i][0]) / (P[i + 1][0] - P[i][0]), t2 = t * t;
    return 0.5 * (2 * p1 + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t2 * t); };
}
// Body specs: z forward (m), y up, half-widths. All original shapes.
export const SPECS = {
  gt: { name: 'Sunline GT', zf: 1.38, zr: -1.36, wr: 0.34, track: 0.8, arch: 0.42,
    top: [[2.27, 0.56], [2.17, 0.69], [1.95, 0.78], [1.4, 0.86], [0.62, 0.93], [0, 0.95], [-1.0, 0.97], [-1.75, 1.0], [-2.12, 0.95], [-2.27, 0.8]],
    bot: [[2.27, 0.36], [2.0, 0.25], [-1.95, 0.25], [-2.27, 0.4]],
    wid: [[2.27, 0.52], [2.15, 0.78], [1.85, 0.9], [1.38, 0.93], [0.5, 0.92], [-0.4, 0.91], [-1.36, 0.95], [-1.95, 0.92], [-2.18, 0.84], [-2.27, 0.64]],
    gh: { z0: 0.66, zA: -0.05, zB: -0.8, z1: -1.55, roof: 1.33, wb: 0.79, wt: 0.58 } },
  tourer: { name: 'Sunline Tourer', zf: 1.42, zr: -1.42, wr: 0.35, track: 0.81, arch: 0.43,
    top: [[2.3, 0.58], [2.2, 0.72], [1.95, 0.82], [1.4, 0.9], [0.7, 0.97], [0, 1.0], [-1.0, 1.02], [-2.0, 1.04], [-2.25, 1.0], [-2.32, 0.84]],
    bot: [[2.3, 0.37], [2.0, 0.27], [-2.0, 0.27], [-2.32, 0.42]],
    wid: [[2.3, 0.54], [2.18, 0.8], [1.85, 0.91], [1.42, 0.94], [0.5, 0.93], [-0.5, 0.93], [-1.42, 0.95], [-2.0, 0.93], [-2.25, 0.86], [-2.32, 0.7]],
    gh: { z0: 0.74, zA: 0.02, zB: -1.9, z1: -2.22, roof: 1.42, wb: 0.8, wt: 0.66 } },
  sedan: { zf: 1.42, zr: -1.4, wr: 0.33, track: 0.8, arch: 0.41,
    top: [[2.35, 0.6], [2.2, 0.74], [1.9, 0.82], [0.8, 0.95], [-1.2, 0.98], [-1.9, 1.0], [-2.25, 0.94], [-2.35, 0.8]], bot: [[2.35, 0.38], [2.0, 0.28], [-2.0, 0.28], [-2.35, 0.42]],
    wid: [[2.35, 0.6], [2.15, 0.84], [1.8, 0.9], [0, 0.91], [-1.9, 0.9], [-2.3, 0.74]], gh: { z0: 0.85, zA: 0.15, zB: -0.95, z1: -1.65, roof: 1.47, wb: 0.8, wt: 0.66 } },
  hatch: { zf: 1.25, zr: -1.2, wr: 0.31, track: 0.76, arch: 0.39,
    top: [[2.0, 0.6], [1.85, 0.74], [1.55, 0.82], [0.7, 0.95], [-1.4, 1.0], [-1.85, 1.02], [-2.0, 0.9]], bot: [[2.0, 0.38], [1.7, 0.28], [-1.7, 0.28], [-2.0, 0.42]],
    wid: [[2.0, 0.6], [1.85, 0.8], [1.5, 0.86], [0, 0.87], [-1.6, 0.86], [-2.0, 0.78]], gh: { z0: 0.75, zA: 0.05, zB: -1.55, z1: -1.92, roof: 1.5, wb: 0.77, wt: 0.66 } },
  van: { zf: 1.6, zr: -1.5, wr: 0.36, track: 0.86, arch: 0.44,
    top: [[2.45, 0.7], [2.3, 0.92], [1.9, 1.08], [1.4, 1.15], [-2.4, 1.2], [-2.45, 1.1]], bot: [[2.45, 0.42], [2.2, 0.3], [-2.2, 0.3], [-2.45, 0.45]],
    wid: [[2.45, 0.7], [2.25, 0.92], [1.6, 0.98], [-2.4, 0.98], [-2.45, 0.9]], gh: { z0: 1.35, zA: 0.6, zB: -2.3, z1: -2.42, roof: 2.05, wb: 0.92, wt: 0.86 } },
};

function makeShape(sp) {
  const top = curve(sp.top), bot0 = curve(sp.bot), wid0 = curve(sp.wid);
  const zs = sp.top.map(p => p[0]), zmax = Math.max(...zs), zmin = Math.min(...zs), wy = sp.wr;
  const bot = z => { let b = bot0(z); for (const zw of [sp.zf, sp.zr]) { const d = z - zw; if (Math.abs(d) < sp.arch) b = Math.max(b, wy + Math.sqrt(sp.arch * sp.arch - d * d) * 1.02); } return Math.min(b, top(z) - 0.06); };
  const wid = z => wid0(z) + 0.028 * (Math.exp(-(((z - sp.zf) / 0.45) ** 2)) + Math.exp(-(((z - sp.zr) / 0.5) ** 2)));
  const sect = (z, phi) => { // phi: -pi/2 bottom, 0 +x side, pi/2 top
    const c = Math.cos(phi), s = Math.sin(phi), p = s > 0 ? 3.2 : 8, yb = bot(z), yt = top(z), ym = (yb + yt) / 2, hh = (yt - yb) / 2;
    const x = Math.sign(c) * Math.pow(Math.abs(c), 2 / p) * wid(z) * (1 - 0.1 * Math.max(0, s) ** 2), y = ym + Math.sign(s) * Math.pow(Math.abs(s), 2 / p) * hh; return [x, y];
  };
  const sill = (z, w) => { let lo = 0, hi = Math.PI / 2; for (let k = 0; k < 22; k++) { const m = (lo + hi) / 2; if (sect(z, m)[0] > w) lo = m; else hi = m; } return sect(z, lo)[1]; };
  return { top, bot, wid, sect, sill, zmax, zmin };
}
const geo = (pos, idx, uv) => { const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); if (uv) g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g; };

function bodyGeo(S, NS, K) {
  const pos = [], uv = [], idx = [];
  for (let i = 0; i <= NS; i++) { const z = lerp(S.zmax, S.zmin, i / NS); for (let k = 0; k < K; k++) { const [x, y] = S.sect(z, -Math.PI / 2 + k / K * Math.PI * 2); pos.push(x, y, z); uv.push((S.zmax - z) / (S.zmax - S.zmin), k / K); } }
  for (let i = 0; i < NS; i++) for (let k = 0; k < K; k++) { const a = i * K + k, b = i * K + (k + 1) % K, c = a + K, d = b + K; idx.push(a, c, b, b, c, d); }
  const g = geo(pos, idx, uv);
  // end caps (separate vertices, flat)
  const cp = [], ci = []; for (const [i, dir] of [[0, 1], [NS, -1]]) { const base = cp.length / 3, z = lerp(S.zmax, S.zmin, i / NS); let cx = 0, cy = 0;
    for (let k = 0; k < K; k++) { const [x, y] = S.sect(z, -Math.PI / 2 + k / K * Math.PI * 2); cp.push(x, y, z); cy += y / K; } cp.push(cx, cy, z);
    for (let k = 0; k < K; k++) { const a = base + k, b = base + (k + 1) % K; dir > 0 ? ci.push(base + K, a, b) : ci.push(base + K, b, a); } }
  const cg = geo(cp, ci, new Array(cp.length / 3 * 2).fill(0.5)); return [g, cg];
}
function cabinGeo(S, gh, NS, K) { // returns {glass, paint, trim} geometries sharing a lofted canopy
  const pos = [], uv = [], lists = { glass: [], paint: [], trim: [] };
  const yt = z => { if (z > gh.zA) { const t = sstep(gh.z0, gh.zA, z); return t; } if (z > gh.zB) return 1; return sstep(gh.z1, gh.zB, z); };
  const zAt = i => lerp(gh.z0, gh.z1, i / NS);
  for (let i = 0; i <= NS; i++) { const z = zAt(i), taper = 1 - 0.06 * (1 - yt(z)), wb = Math.min(gh.wb * taper, S.wid(z) * 0.9), yb = S.sill(z, wb) - 0.015, ytop = lerp(yb, gh.roof + (z > gh.zB && z < gh.zA ? 0.012 * Math.sin((z - gh.zB) / (gh.zA - gh.zB) * Math.PI) : 0), yt(z));
    for (let k = 0; k <= K; k++) { const t = k / K, a = t * Math.PI, c = Math.cos(a), s = Math.sin(a); const x = Math.sign(c) * Math.pow(Math.abs(c), 2 / 3.6) * lerp(wb, gh.wt, Math.pow(s, 1.6)) , y = yb + Math.pow(s, 2 / 4) * (ytop - yb); pos.push(x, y, z); uv.push(i / NS, t); } }
  for (let i = 0; i < NS; i++) for (let k = 0; k < K; k++) {
    const a = i * (K + 1) + k, b = a + 1, c = a + K + 1, d = c + 1, z = (zAt(i) + zAt(i + 1)) / 2, t = (k + 0.5) / K, side = Math.min(t, 1 - t);
    let m = 'glass';
    if (side < 0.05) m = 'trim';
    else if (side > 0.3 && z < gh.zA + 0.04 && z > gh.zB - 0.06) m = 'paint';
    else if (side >= 0.15 && side <= 0.3 && z > gh.zA - 0.05) m = 'paint'; // A-pillar
    else if (side < 0.3 && Math.abs(z - (gh.zA + gh.zB) * 0.5 - 0.08) < 0.05 && gh.zA - gh.zB < 1.2) m = 'trim'; // B-pillar
    else if (side >= 0.1 && side <= 0.3 && z < gh.zB - 0.12) m = 'paint'; // C-pillar
    lists[m].push(a, c, b, b, c, d);
  }
  const out = {}; for (const m in lists) out[m] = geo(pos, lists[m], uv); return out;
}
function surfZ(S, x, y, front) { // z of body surface along a ray at (x,y)
  const n = 200; for (let i = 0; i <= n; i++) { const z = front ? lerp(S.zmax, 0, i / n) : lerp(S.zmin, 0, i / n);
    if (y < S.bot(z) || y > S.top(z)) continue; let lo = -Math.PI / 2, hi = Math.PI / 2; // find section width at height y (side +x)
    for (let k = 0; k < 20; k++) { const m = (lo + hi) / 2; if (S.sect(z, m)[1] < y) lo = m; else hi = m; } if (S.sect(z, lo)[0] >= Math.abs(x)) return z; }
  return 0;
}

export function makeMaterials(tier) {
  const M = {
    paint: new T.MeshPhysicalMaterial({ color: 0xe8541c, metalness: 0.55, roughness: 0.32, clearcoat: 1, clearcoatRoughness: 0.04, map: X.paintDetail(), envMapIntensity: 1.25 }),
    glass: new T.MeshPhysicalMaterial(tier >= 2 ? { color: 0x9fb3bd, metalness: 0, roughness: 0.02, transmission: 0.82, thickness: 0.05, ior: 1.5, transparent: true, opacity: 1, envMapIntensity: 1.6 } : { color: 0x1c262c, metalness: 0.2, roughness: 0.03, transparent: true, opacity: 0.55, envMapIntensity: 1.8 }),
    trim: new T.MeshStandardMaterial({ color: 0x0c0c0e, metalness: 0.3, roughness: 0.22 }),
    chrome: new T.MeshStandardMaterial({ color: 0xffffff, metalness: 1, roughness: 0.06 }),
    rim: new T.MeshPhysicalMaterial({ color: 0xc9ccd1, metalness: 0.92, roughness: 0.24, clearcoat: 0.6 }),
    tyre: new T.MeshStandardMaterial({ color: 0xffffff, map: X.tyreTexture(), roughness: 0.88, metalness: 0 }),
    dark: new T.MeshStandardMaterial({ color: 0x08080a, roughness: 0.85 }),
    interior: new T.MeshStandardMaterial({ color: 0x2a2421, roughness: 0.75 }),
    head: new T.MeshPhysicalMaterial({ color: 0xffffff, metalness: 0, roughness: 0.02, clearcoat: 1, transparent: true, opacity: 0.35, envMapIntensity: 2 }),
    headLED: new T.MeshStandardMaterial({ color: 0xdfe8ff, emissive: 0xeaf2ff, emissiveIntensity: 1.2 }),
    tail: new T.MeshStandardMaterial({ color: 0x3a0306, emissive: 0xff1020, emissiveIntensity: 0.25, roughness: 0.2, metalness: 0.1 }),
    disc: new T.MeshStandardMaterial({ color: 0x6d6f73, metalness: 0.85, roughness: 0.38 }),
    caliper: new T.MeshStandardMaterial({ color: 0xd91f26, roughness: 0.35, metalness: 0.2 }),
    grille: new T.MeshStandardMaterial({ map: X.grilleTexture(), roughness: 0.5, metalness: 0.4 }),
  };
  M.grille.map.repeat.set(2, 1); M.plate = new T.MeshStandardMaterial({ map: X.plateTexture('SUN 26'), roughness: 0.5 });
  return M;
}

function wheel(sp, M, side, hq) {
  const pivot = new T.Group(), spin = new T.Group(); pivot.add(spin);
  const r = sp.wr, w = 0.25, prof = [[r * 0.7, -w / 2], [r * 0.94, -w / 2], [r * 0.99, -w * 0.42], [r, -w * 0.2], [r * 1.005, 0], [r, w * 0.2], [r * 0.99, w * 0.42], [r * 0.94, w / 2], [r * 0.7, w / 2]].map(([a, b]) => new T.Vector2(a, b));
  const tyre = new T.Mesh(new T.LatheGeometry(prof, hq ? 40 : 18).rotateZ(Math.PI / 2), M.tyre); tyre.castShadow = true; spin.add(tyre);
  const R0 = r * 0.7;
  if (hq) {
    const sh = new T.Shape(); sh.absarc(0, 0, R0, 0, Math.PI * 2, false); const N = 10;
    for (let k = 0; k < N; k++) { const a0 = k / N * Math.PI * 2 + 0.11, a1 = (k + 1) / N * Math.PI * 2 - 0.11 - (k % 2 ? 0.0 : 0.12), h = new T.Path(); const ri = 0.075, ro = R0 * 0.86;
      h.moveTo(Math.cos(a0) * ri * 1.3, Math.sin(a0) * ri * 1.3); h.lineTo(Math.cos(a0) * ro, Math.sin(a0) * ro); h.absarc(0, 0, ro, a0, a1, false); h.lineTo(Math.cos(a1) * ri * 1.3, Math.sin(a1) * ri * 1.3); h.absarc(0, 0, ri * 1.3, a1, a0, true); sh.holes.push(h); }
    const rg = new T.ExtrudeGeometry(sh, { depth: 0.03, bevelEnabled: true, bevelSize: 0.008, bevelThickness: 0.012, bevelSegments: 2, curveSegments: 10 }).rotateY(side * Math.PI / 2);
    const rim = new T.Mesh(rg, M.rim); rim.position.x = side * (w / 2 - 0.05); spin.add(rim);
    const barrel = new T.Mesh(new T.CylinderGeometry(R0, R0, w * 0.86, 28, 1, true).rotateZ(Math.PI / 2), M.dark); spin.add(barrel);
    const cap = new T.Mesh(new T.CylinderGeometry(0.05, 0.055, 0.03, 16).rotateZ(Math.PI / 2), M.chrome); cap.position.x = side * (w / 2 - 0.02); spin.add(cap);
    for (let k = 0; k < 5; k++) { const a = k / 5 * Math.PI * 2, n = new T.Mesh(new T.CylinderGeometry(0.009, 0.009, 0.02, 6).rotateZ(Math.PI / 2), M.chrome); n.position.set(side * (w / 2 - 0.02), Math.cos(a) * 0.075, Math.sin(a) * 0.075); spin.add(n); }
    const disc = new T.Mesh(new T.CylinderGeometry(R0 * 0.88, R0 * 0.88, 0.028, 32).rotateZ(Math.PI / 2), M.disc); disc.position.x = side * 0.0; spin.add(disc);
    const cal = new T.Mesh(new T.RoundedBoxGeometry(0.07, 0.16, 0.11, 2, 0.02), M.caliper); cal.position.set(side * 0.03, R0 * 0.62, -R0 * 0.35); cal.rotation.x = 0.5; pivot.add(cal);
  } else {
    const face = new T.Mesh(new T.CylinderGeometry(R0, R0, w * 0.9, 12).rotateZ(Math.PI / 2), M.rim); spin.add(face);
  }
  return { pivot, spin };
}

// Detailed player car (or lighter traffic car when hq=false)
export function buildCar(key, M, hq) {
  const sp = SPECS[key], S = makeShape(sp), root = new T.Group(), body = new T.Group(); root.add(body);
  const NS = hq ? 120 : 34, K = hq ? 30 : 14;
  const [bg, cg] = bodyGeo(S, NS, K);
  const add = (g, m, parent = body, shadow = true) => { const o = new T.Mesh(g, m); o.castShadow = shadow; o.receiveShadow = hq; parent.add(o); return o; };
  add(bg, M.paint); add(cg, M.trim);
  const cab = cabinGeo(S, sp.gh, hq ? 60 : 18, hq ? 24 : 10); add(cab.glass, M.glass, body, false); add(cab.paint, M.paint); add(cab.trim, M.trim);
  // wheel wells (dark liners) + underbody
  for (const zw of [sp.zf, sp.zr]) add(new T.BoxGeometry(sp.track * 2 - 0.28, sp.arch + 0.1, sp.arch * 1.9).translate(0, sp.wr + 0.08, zw), M.dark, body, false);
  // lights
  const zH = surfZ(S, 0.6, S.top(S.zmax - 0.15) - 0.06, true), yH = S.top(S.zmax - 0.15) - 0.06;
  const R = { body, root, spec: sp, S, wheels: [], headLights: [], tailMat: M.tail };
  for (const sd of [1, -1]) {
    const lens = add(new T.SphereGeometry(1, hq ? 20 : 8, hq ? 12 : 6).scale(0.2, 0.055, 0.13), M.head, body, false); lens.position.set(sd * 0.56, yH, zH - 0.08); lens.rotation.y = sd * 0.42; lens.rotation.x = 0.28;
    const led = add(new T.SphereGeometry(1, hq ? 16 : 6, 6).scale(0.17, 0.035, 0.1), M.headLED, body, false); led.position.copy(lens.position).add(new T.Vector3(0, -0.005, -0.015)); led.rotation.copy(lens.rotation);
    const drl = add(new T.BoxGeometry(0.26, 0.014, 0.03), M.headLED, body, false); drl.position.set(sd * 0.55, yH + 0.05, zH - 0.08); drl.rotation.y = sd * 0.42;
    R.headLights.push(led.position.clone().setZ(zH + 0.06));
    const yT = S.top(S.zmin + 0.12) - 0.08, zT = surfZ(S, 0.66, yT, false);
    const tl = add(new T.RoundedBoxGeometry(0.34, 0.075, 0.09, 2, 0.025), M.tail, body, false); tl.position.set(sd * 0.62, yT, zT + 0.03); tl.rotation.y = -sd * 0.3;
  }
  const yT = S.top(S.zmin + 0.12) - 0.08, zT0 = surfZ(S, 0, yT, false);
  add(new T.BoxGeometry(0.95, 0.03, 0.04), M.tail, body, false).position.set(0, yT + 0.005, zT0 + 0.0);
  R.tailPos = [new T.Vector3(0.62, yT, zT0 - 0.02), new T.Vector3(-0.62, yT, zT0 - 0.02)];
  // grille, splitter, plates, diffuser, exhausts
  const zG = surfZ(S, 0, 0.42, true); const gr = add(new T.BoxGeometry(1.0, 0.16, 0.05), [M.trim, M.trim, M.trim, M.trim, M.grille, M.trim], body, false); gr.position.set(0, 0.43, zG - 0.015);
  add(new T.BoxGeometry(1.5, 0.035, 0.18), M.trim, body, false).position.set(0, 0.27, S.zmax - 0.12);
  const pf = add(new T.PlaneGeometry(0.42, 0.105), M.plate, body, false); pf.position.set(0, 0.56 - 0.15, surfZ(S, 0, 0.41, true) + 0.025); pf.visible = hq;
  const zP = surfZ(S, 0, 0.58, false); const pr = add(new T.PlaneGeometry(0.42, 0.105), M.plate, body, false); pr.position.set(0, 0.58, zP - 0.02); pr.rotation.y = Math.PI;
  add(new T.BoxGeometry(1.3, 0.09, 0.3), M.trim, body, false).position.set(0, 0.29, S.zmin + 0.17);
  if (hq) {
    for (const sd of [1, -1]) { const ex = add(new T.CylinderGeometry(0.045, 0.05, 0.16, 18, 1, true).rotateX(Math.PI / 2), M.chrome, body, false); ex.position.set(sd * 0.42, 0.29, S.zmin + 0.05);
      const exi = add(new T.CircleGeometry(0.04, 14), M.dark, body, false); exi.position.set(sd * 0.42, 0.29, S.zmin + 0.02); exi.rotation.y = Math.PI;
      // mirrors
      const zm = sp.gh.z0 - 0.18, wbm = Math.min(sp.gh.wb, S.wid(zm) * 0.9), ym = S.sill(zm, wbm) + 0.1;
      const arm = add(new T.BoxGeometry(0.12, 0.03, 0.05), M.trim, body, false); arm.position.set(sd * (wbm + 0.06), ym - 0.03, zm);
      const cap = add(new T.RoundedBoxGeometry(0.17, 0.1, 0.09, 2, 0.03), M.paint, body); cap.position.set(sd * (wbm + 0.14), ym, zm - 0.01);
      const gl = add(new T.PlaneGeometry(0.14, 0.075), M.chrome, body, false); gl.position.set(sd * (wbm + 0.14), ym, zm - 0.06); gl.rotation.y = Math.PI;
      // side skirt
      add(new T.BoxGeometry(0.03, 0.06, Math.abs(sp.zf - sp.zr) - sp.arch * 2.1), M.trim, body, false).position.set(sd * (S.wid(0) - 0.012), 0.3, (sp.zf + sp.zr) / 2);
    }
    // ducktail lip + roof fin
    if (key === 'gt') { const lip = add(new T.RoundedBoxGeometry(1.42, 0.05, 0.2, 2, 0.02), M.paint, body); lip.position.set(0, S.top(-2.05) + 0.015, -2.08); lip.rotation.x = -0.18; }
    const fin = add(new T.SphereGeometry(1, 10, 6).scale(0.03, 0.04, 0.12), M.trim, body, false); fin.position.set(0, sp.gh.roof, sp.gh.zB - 0.05);
    // interior silhouette
    const inner = new T.Group(); body.add(inner);
    const seat = new T.RoundedBoxGeometry(0.46, 0.62, 0.14, 2, 0.05);
    for (const sx of [0.37, -0.37]) { const s1 = new T.Mesh(seat, M.interior); s1.position.set(sx, 0.78, sp.gh.zA - 0.62); s1.rotation.x = -0.25; inner.add(s1); const s2 = new T.Mesh(new T.RoundedBoxGeometry(0.46, 0.12, 0.5, 2, 0.04), M.interior); s2.position.set(sx, 0.52, sp.gh.zA - 0.38); inner.add(s2);
      const hr = new T.Mesh(new T.RoundedBoxGeometry(0.26, 0.16, 0.1, 2, 0.04), M.interior); hr.position.set(sx, 1.16, sp.gh.zA - 0.72); inner.add(hr); }
    const dash = new T.Mesh(new T.RoundedBoxGeometry(1.5, 0.22, 0.42, 2, 0.06), M.trim); dash.position.set(0, 0.86, sp.gh.z0 - 0.12); inner.add(dash);
    const sw = new T.Mesh(new T.TorusGeometry(0.17, 0.022, 8, 28), M.trim); sw.position.set(0.37, 0.92, sp.gh.z0 - 0.38); sw.rotation.x = -0.35; inner.add(sw); R.steeringWheel = sw;
    const scr = new T.Mesh(new T.PlaneGeometry(0.22, 0.12), new T.MeshBasicMaterial({ color: 0x1b5d8a })); scr.position.set(0, 0.99, sp.gh.z0 - 0.33); scr.rotation.x = -0.4; scr.rotation.y = Math.PI; inner.add(scr);
    // wipers (pivot at windshield base)
    R.wipers = [];
    for (const wx of [0.42, -0.1]) { const p = new T.Group(), zb = sp.gh.z0 - 0.05, yb = S.sill(zb, 0.3) + 0.025; p.position.set(wx, yb, zb); body.add(p);
      p.rotation.x = Math.atan2(sp.gh.roof - yb, sp.gh.z0 - sp.gh.zA); const arm = new T.Group(); p.add(arm);
      arm.add(new T.Mesh(new T.BoxGeometry(0.6, 0.012, 0.022).translate(-0.31, 0.01, 0), M.trim)); R.wipers.push(arm); }
  }
  // wheels
  for (const [zw, front] of [[sp.zf, 1], [sp.zr, 0]]) for (const sd of [1, -1]) { const w = wheel(sp, M, sd, hq); w.pivot.position.set(sd * sp.track, sp.wr, zw); root.add(w.pivot); R.wheels.push({ ...w, front, side: sd }); }
  return R;
}

// light traffic cars: merged per material to keep draw calls low
export function buildTraffic(key, color, M) {
  const R = buildCar(key, M, false), g = new T.Group(), byMat = new Map();
  R.root.updateMatrixWorld(true);
  R.root.traverse(o => { if (!o.isMesh) return; const mats = Array.isArray(o.material) ? [o.material[0]] : [o.material]; const m = mats[0] === M.paint ? 'paint' : mats[0] === M.glass ? 'glass' : mats[0] === M.tail ? 'tail' : mats[0] === M.headLED || mats[0] === M.head ? 'head' : 'dark';
    let gg = o.geometry.clone().applyMatrix4(o.matrixWorld); gg = gg.index ? gg.toNonIndexed() : gg; for (const k of Object.keys(gg.attributes)) if (k !== 'position' && k !== 'normal') gg.deleteAttribute(k); gg.clearGroups();
    if (!byMat.has(m)) byMat.set(m, []); byMat.get(m).push(gg); });
  const paint = new T.MeshPhysicalMaterial({ color, metalness: 0.5, roughness: 0.35, clearcoat: 0.8, clearcoatRoughness: 0.1 });
  const mm = { paint, glass: M.tglass || (M.tglass = new T.MeshStandardMaterial({ color: 0x141a1e, metalness: 0.4, roughness: 0.05 })), tail: M.tail2 || (M.tail2 = new T.MeshStandardMaterial({ color: 0x400408, emissive: 0xff1424, emissiveIntensity: 0.4 })), head: M.head2 || (M.head2 = new T.MeshStandardMaterial({ color: 0xe8eef5, emissive: 0xfff6e8, emissiveIntensity: 0.6 })), dark: M.tdark || (M.tdark = new T.MeshStandardMaterial({ color: 0x151517, roughness: 0.7 })) };
  for (const [k, list] of byMat) { const m = new T.Mesh(T.mergeGeometries(list), mm[k]); m.castShadow = k === 'paint'; g.add(m); }
  g.userData.spec = R.spec; g.userData.paint = paint; return g;
}

// ---------------- physics ----------------
export const GEARS = [3.4, 2.25, 1.65, 1.27, 1.0, 0.82], FINAL = 3.6;
export function makePhys() {
  return { x: 0, z: 0, y: 0, psi: 0, vx: 0, vy: 0, w: 0, steer: 0, gear: 1, rpm: 900, shiftT: 0, throttle: 0, brake: 0, hb: 0, slipF: 0, slipR: 0, ax: 0, ay: 0, wheelRot: 0, hint: 0, lat: 0, s: 0, gravel: 0, hit: 0, roll: 0, pitch: 0, rollV: 0, pitchV: 0, bob: 0, skid: 0, rev: false, onShift: null };
}
const m = 1380, Iz = 2150, A = 1.3, B = 1.32, HCG = 0.5, G = 9.81;
const torque = rpm => 300 + 150 * sstep(1000, 4200, rpm) - 140 * sstep(6000, 7600, rpm);
export function stepPhys(P, inp, dt, env) {
  const wet = env.wet || 0, grip = (1.18 - wet * 0.3) * (P.gravel ? 0.8 : 1), speed = Math.abs(P.vx);
  // steering: speed sensitive, smoothed, light auto counter-steer
  const maxSt = lerp(0.6, 0.11, sstep(0, 55, speed)), beta = Math.atan2(P.vy, Math.max(2, Math.abs(P.vx)));
  const target = clamp(inp.steer * maxSt + (P.vx > 3 ? clamp(beta, -0.5, 0.5) * 0.55 * (1 - Math.abs(inp.steer) * 0.5) : 0), -0.62, 0.62);
  P.steer += (target - P.steer) * Math.min(1, dt * (inp.steer ? 7 : 10));
  const d = P.steer, rev = P.rev;
  // weight transfer
  const Nf = m * G * B / (A + B) - m * P.ax * HCG / (A + B), Nr = m * G * A / (A + B) + m * P.ax * HCG / (A + B);
  // engine & gearbox
  const ratio = rev ? 3.2 : GEARS[P.gear - 1], wheelRpm = P.vx / 0.34 * 60 / (2 * Math.PI);
  let rpm = Math.abs(wheelRpm) * ratio * FINAL; if (!rev && P.vx < 7) rpm = Math.max(rpm, 900 + inp.gas * 3400 * (1 - P.vx / 7)); rpm = clamp(rpm, 850, 7800);
  P.rpm += (rpm - P.rpm) * Math.min(1, dt * 12);
  if (P.shiftT > 0) P.shiftT -= dt;
  else if (!rev) { if (P.rpm > 7000 && P.gear < 6) { P.gear++; P.shiftT = 0.2; P.onShift && P.onShift(1); } else if (P.rpm < 3000 && P.gear > 1) { P.gear--; P.shiftT = 0.12; P.onShift && P.onShift(-1); } }
  // reverse logic: brake held while (almost) stopped -> reverse
  if (!rev && inp.brake > 0.5 && P.vx < 0.6 && !inp.gas) { P.revT = (P.revT || 0) + dt; if (P.revT > 0.35) { P.rev = true; P.gear = 1; } } else if (!inp.brake) P.revT = 0;
  if (rev && (inp.gas > 0.1 || (!inp.brake && P.vx > -0.3))) { if (P.vx > -0.6) P.rev = false; }
  const gasIn = P.rev ? inp.brake : inp.gas, brakeIn = P.rev ? inp.gas : inp.brake;
  let Fx = 0; const tq = torque(P.rpm) * (P.rpm > 7650 ? 0.2 : 1);
  if (P.shiftT <= 0 && gasIn > 0) Fx = gasIn * tq * ratio * FINAL * 0.88 / 0.34 * (P.rev ? -0.5 : 1);
  Fx = clamp(Fx, -grip * Nr, grip * Nr * 1.02); // traction control
  P.wheelspin = gasIn > 0.8 && P.vx < 14 && !P.rev ? 1 - P.vx / 14 : 0;
  const sgn = Math.sign(P.vx) || 0;
  if (brakeIn > 0) Fx -= sgn * Math.min(16000 * brakeIn, grip * (Nf + Nr)) * (Math.abs(P.vx) > 0.3 ? 1 : Math.abs(P.vx) / 0.3);
  if (inp.hb) Fx -= sgn * Math.min(grip * Nr * 0.7, 6000);
  Fx -= 0.62 * P.vx * Math.abs(P.vx) + 14 * P.vx + (P.gravel ? 30 * P.vx : 0); // aero + rolling
  if (!gasIn && !brakeIn) Fx -= sgn * 260; // engine braking
  Fx -= m * G * (env.grade || 0);
  // tyre lateral forces
  const vxa = Math.max(Math.abs(P.vx), 0.5);
  const aF = Math.atan2(P.vy + A * P.w, vxa) - d * Math.sign(P.vx || 1), aR = Math.atan2(P.vy - B * P.w, vxa);
  const Cf = 95000, Cr = 105000, hbK = inp.hb ? 0.42 : 1, limF = grip * Nf, limR0 = grip * Nr * hbK, limR = Math.sqrt(Math.max(0, limR0 * limR0 - (Fx * 0.6) ** 2));
  const Fyf = clamp(-Cf * aF, -limF, limF), Fyr = clamp(-Cr * aR, -limR, limR);
  P.slipF = Math.abs(-Cf * aF) / limF; P.slipR = Math.abs(-Cr * aR) / Math.max(1, limR);
  const ax = (Fx - Fyf * Math.sin(d)) / m + P.w * P.vy, ay = (Fyf * Math.cos(d) + Fyr) / m - P.w * P.vx, aw = (A * Fyf * Math.cos(d) - B * Fyr) / Iz;
  P.vx += ax * dt; P.vy += ay * dt; P.w += aw * dt;
  if (brakeIn > 0 && Math.abs(P.vx) < 0.25 && !P.rev) P.vx = 0;
  // low speed: blend to kinematic model (stable, no jitter)
  const kb = sstep(1.5, 5, Math.abs(P.vx)), wk = P.vx * Math.tan(d) / (A + B);
  P.w = lerp(wk, P.w, kb); P.vy *= lerp(0.2, 1, kb) ** (dt * 60);
  P.w *= 1 - dt * 0.6; // yaw damping (arcade stability)
  if (Math.abs(beta) > 0.9) P.vy *= 1 - dt * 2;
  P.ax = lerp(P.ax, (Fx) / m, Math.min(1, dt * 8)); P.ay = lerp(P.ay, ay + P.w * P.vx, Math.min(1, dt * 8));
  // integrate world
  P.psi -= P.w * dt;
  const fx = Math.sin(P.psi), fz = Math.cos(P.psi), rx = -fz, rz = fx;
  P.x += (fx * P.vx + rx * P.vy) * dt; P.z += (fz * P.vx + rz * P.vy) * dt;
  P.wheelRot += P.vx / 0.34 * dt + (P.wheelspin || 0) * 30 * dt;
  P.skid = clamp(Math.max(P.slipR - 0.85, P.slipF - 0.95, (inp.hb && speed > 4) ? 0.8 : 0, (P.wheelspin || 0) * 0.9) * 1.3, 0, 1) * sstep(1, 6, speed);
  // body motion (springs)
  const rT = clamp(-P.ay * 0.0095, -0.07, 0.07), pT = clamp(-P.ax * 0.0085, -0.06, 0.06);
  P.rollV += ((rT - P.roll) * 90 - P.rollV * 11) * dt; P.roll += P.rollV * dt; P.pitchV += ((pT - P.pitch) * 80 - P.pitchV * 10) * dt; P.pitch += P.pitchV * dt;
}
// keep the car on the road corridor: guardrails / rock walls. returns impact speed
export function constrain(P, R, q) {
  const LIM_L = -5.05, LIM_R = 5.35; let imp = 0;
  if (q.lat < LIM_L || q.lat > LIM_R) {
    const lim = q.lat < LIM_L ? LIM_L : LIM_R, pen = q.lat - lim, nx = q.q.rfx, nz = q.q.rfz;
    P.x -= nx * pen; P.z -= nz * pen;
    const fx = Math.sin(P.psi), fz = Math.cos(P.psi), rx = -fz, rz = fx;
    let wx = fx * P.vx + rx * P.vy, wz = fz * P.vx + rz * P.vy; const vn = wx * nx + wz * nz;
    if (vn * Math.sign(pen) > 0) { imp = Math.abs(vn); wx -= nx * vn * 1.25; wz -= nz * vn * 1.25; wx *= 0.985; wz *= 0.985; P.vx = wx * fx + wz * fz; P.vy = wx * rx + wz * rz; P.w *= 0.6;
      // nudge heading toward the road direction
      const ra = Math.atan2(q.q.fx, q.q.fz); let dpsi = ra - P.psi; dpsi = Math.atan2(Math.sin(dpsi), Math.cos(dpsi)); if (Math.abs(dpsi) < 1.2) P.psi += dpsi * Math.min(1, imp * 0.03); }
  }
  P.gravel = Math.abs(q.lat) > 4.75 ? 1 : 0; return imp;
}

// simple autopilot (title backdrop + tests): follow the right lane
export function autopilot(P, R, q, out, vmax = 34) {
  const look = 10 + Math.abs(P.vx) * 0.75, a = R.at(q.s + look), lat = 2.2, tx = a.x + a.rfx * lat, tz = a.z + a.rfz * lat;
  const want = Math.atan2(tx - P.x, tz - P.z); let e = want - P.psi; e = Math.atan2(Math.sin(e), Math.cos(e));
  let kmax = 0; for (let k = 10; k < 120; k += 10) kmax = Math.max(kmax, Math.abs(R.at(q.s + k + P.vx * 0.5).curv));
  const vt = Math.min(vmax, Math.sqrt(8.5 / Math.max(kmax, 1e-4)));
  out.steer = clamp(-e * 2.6, -1, 1); out.gas = P.vx < vt - 1 ? 1 : P.vx < vt ? 0.4 : 0; out.brake = P.vx > vt + 3 ? 0.6 : 0; out.hb = 0; return out;
}
