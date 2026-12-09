// Sunline Drive — island road, terrain, sea and roadside world (procedural).
import { T } from '../three-hq-load.js?v=1';
import * as X from './sunline-tex.js?v=1';
const { sstep, lerp, clamp, fbm, ridged, n2 } = X;
const TW = Math.PI * 2;
export const STEP = 2, HALF = 6, LANE = 2.3;

// ---------------- road centreline ----------------
const BUMPS = [[0.95, 24, 0.055], [1.05, -20, 0.05], [3.3, 22, 0.06], [3.45, -18, 0.05], [4.6, 20, 0.05], [5.6, -16, 0.06]];
const wrapA = d => ((d % TW) + TW * 1.5) % TW - TW / 2;
export function radius(t) {
  let r = 1150 + 130 * Math.sin(2 * t + 0.7) + 70 * Math.sin(3 * t + 2.1) + 35 * Math.sin(5 * t + 0.3) + 14 * Math.sin(9 * t + 1.7) + 8 * Math.sin(14 * t + 0.9) + 5 * Math.sin(19 * t + 2.5);
  for (const [c, a, w] of BUMPS) { const d = wrapA(t - c); r += a * Math.exp(-((d / w) ** 2)); } return r;
}
const elev = t => 30 + 14 * Math.sin(2 * t + 1.3) + 7 * Math.sin(4 * t + 0.2) + 3.5 * Math.sin(9 * t + 2.0) + 1.2 * Math.sin(17 * t);
export const ZONES = { villageA: [0.06, 0.11], beachA: [0.135, 0.2], bridge: [0.27, 0.30], tunnel: [0.47, 0.505], beachB: [0.6, 0.66], villageB: [0.68, 0.73] };
export const LIGHTHOUSE = 0.84;

export function makeRoad() {
  const M = 48000, cx = new Float64Array(M + 1), cz = new Float64Array(M + 1), cl = new Float64Array(M + 1);
  for (let i = 0; i <= M; i++) { const t = i / M * TW, r = radius(t); cx[i] = r * Math.cos(t); cz[i] = r * Math.sin(t); if (i) cl[i] = cl[i - 1] + Math.hypot(cx[i] - cx[i - 1], cz[i] - cz[i - 1]); }
  const L0 = cl[M], N = Math.round(L0 / STEP), step = L0 / N;
  const R = { N, step, L: L0, P: new Float32Array(N * 3), F: new Float32Array(N * 3), RT: new Float32Array(N * 3), UP: new Float32Array(N * 3), RF: new Float32Array(N * 2), bank: new Float32Array(N), curv: new Float32Array(N), th: new Float32Array(N) };
  let k = 0;
  for (let i = 0; i < N; i++) { const s = i * step; while (cl[k + 1] < s) k++; const f = (s - cl[k]) / (cl[k + 1] - cl[k]); R.P[i * 3] = lerp(cx[k], cx[k + 1], f); R.P[i * 3 + 2] = lerp(cz[k], cz[k + 1], f); R.th[i] = (k + f) / M * TW; }
  R.zone = {}; for (const z in ZONES) R.zone[z] = [ZONES[z][0] * R.L, ZONES[z][1] * R.L];
  // elevation with zone shaping, then smoothing
  const y = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    const s = i * step; let v = elev(R.th[i]);
    const [b0, b1] = R.zone.bridge; v = lerp(v, 24, sstep(b0 - 420, b0 - 40, s) * (1 - sstep(b1 + 40, b1 + 420, s)));
    for (const z of ['villageA', 'villageB']) { const [a, b] = R.zone[z]; v = lerp(v, 13, sstep(a - 420, a, s) * (1 - sstep(b, b + 420, s))); }
    y[i] = Math.max(9, v);
  }
  for (let pass = 0; pass < 3; pass++) { const c = y.slice(); for (let i = 0; i < N; i++) { let a = 0; for (let j = -20; j <= 20; j++) a += c[(i + j + N) % N]; y[i] = a / 41; } }
  for (let i = 0; i < N; i++) R.P[i * 3 + 1] = y[i];
  // frames
  const hd = new Float32Array(N);
  for (let i = 0; i < N; i++) { const a = (i + 1) % N, b = (i - 1 + N) % N; const dx = R.P[a * 3] - R.P[b * 3], dz = R.P[a * 3 + 2] - R.P[b * 3 + 2], l = Math.hypot(dx, dz); R.RF[i * 2] = -dz / l; R.RF[i * 2 + 1] = dx / l; hd[i] = Math.atan2(dz, dx); }
  for (let i = 0; i < N; i++) R.curv[i] = -wrapA(hd[(i + 1) % N] - hd[(i - 1 + N) % N]) / (2 * step); // + = turning right
  const cs = R.curv.slice(); for (let i = 0; i < N; i++) { let a = 0; for (let j = -12; j <= 12; j++) a += cs[(i + j + N) % N]; R.bank[i] = clamp(a / 25 * 22, -0.085, 0.085); }
  const f = new T.Vector3(), u = new T.Vector3(), r = new T.Vector3();
  for (let i = 0; i < N; i++) {
    const a = (i + 1) % N, b = (i - 1 + N) % N;
    f.set(R.P[a * 3] - R.P[b * 3], R.P[a * 3 + 1] - R.P[b * 3 + 1], R.P[a * 3 + 2] - R.P[b * 3 + 2]).normalize();
    const bk = R.bank[i]; r.set(R.RF[i * 2] * Math.cos(bk), -Math.sin(bk), R.RF[i * 2 + 1] * Math.cos(bk));
    u.crossVectors(r, f).normalize(); r.crossVectors(f, u).normalize();
    f.toArray(R.F, i * 3); r.toArray(R.RT, i * 3); u.toArray(R.UP, i * 3);
  }
  // spatial hash (every 2nd sample) for nearest-road queries
  const B = 40, G = 92, off = G * B / 2, cells = Array.from({ length: G * G }, () => []);
  for (let i = 0; i < N; i += 2) { const gx = Math.floor((R.P[i * 3] + off) / B), gz = Math.floor((R.P[i * 3 + 2] + off) / B); cells[gz * G + gx].push(i); }
  R.near = (x, z, rad = 4) => { // -> {i,f,s,d,lat,yc} | null (within ~rad*40 m)
    const gx = Math.floor((x + off) / B), gz = Math.floor((z + off) / B); let best = 1e18, bi = -1;
    for (let j = -rad; j <= rad; j++) { const zz = gz + j; if (zz < 0 || zz >= G) continue; for (let i2 = -rad; i2 <= rad; i2++) { const xx = gx + i2; if (xx < 0 || xx >= G) continue; const c = cells[zz * G + xx]; for (let q = 0; q < c.length; q++) { const id = c[q], dx = R.P[id * 3] - x, dz = R.P[id * 3 + 2] - z, d = dx * dx + dz * dz; if (d < best) { best = d; bi = id; } } } }
    if (bi < 0) return null; return R.refine(x, z, bi);
  };
  R.refine = (x, z, bi) => { // local search + segment projection
    let best = 1e18, b2 = bi;
    for (let j = -3; j <= 3; j++) { const id = (bi + j + N) % N, dx = R.P[id * 3] - x, dz = R.P[id * 3 + 2] - z, d = dx * dx + dz * dz; if (d < best) { best = d; b2 = id; } }
    const fx = R.F[b2 * 3], fz = R.F[b2 * 3 + 2], fl = Math.hypot(fx, fz), dx = x - R.P[b2 * 3], dz = z - R.P[b2 * 3 + 2];
    let t = (dx * fx + dz * fz) / fl / step; t = clamp(t, -1, 1);
    let s = (b2 + t) * step; s = ((s % R.L) + R.L) % R.L; const q = R.at(s);
    const ex = x - q.x, ez = z - q.z, lat = ex * q.rfx + ez * q.rfz; return { i: q.i, s, d: Math.abs(lat), lat, yc: q.y, q };
  };
  R.track = (x, z, hint) => { // fast local track for moving objects
    let best = 1e18, bi = hint | 0;
    for (let j = -30; j <= 30; j++) { const id = ((hint | 0) + j + N) % N, dx = R.P[id * 3] - x, dz = R.P[id * 3 + 2] - z, d = dx * dx + dz * dz; if (d < best) { best = d; bi = id; } }
    return R.refine(x, z, bi);
  };
  R.at = (s, o = {}) => { // interpolated frame at arc length s
    s = ((s % R.L) + R.L) % R.L; const fi = s / step, i = Math.floor(fi) % N, j = (i + 1) % N, t = fi - Math.floor(fi);
    const L3 = (A, k) => A[i * 3 + k] + (A[j * 3 + k] - A[i * 3 + k]) * t;
    o.i = i; o.s = s; o.x = L3(R.P, 0); o.y = L3(R.P, 1); o.z = L3(R.P, 2); o.fx = L3(R.F, 0); o.fy = L3(R.F, 1); o.fz = L3(R.F, 2);
    o.rx = L3(R.RT, 0); o.ry = L3(R.RT, 1); o.rz = L3(R.RT, 2); o.ux = L3(R.UP, 0); o.uy = L3(R.UP, 1); o.uz = L3(R.UP, 2);
    o.rfx = R.RF[i * 2] + (R.RF[j * 2] - R.RF[i * 2]) * t; o.rfz = R.RF[i * 2 + 1] + (R.RF[j * 2 + 1] - R.RF[i * 2 + 1]) * t;
    o.bank = R.bank[i] + (R.bank[j] - R.bank[i]) * t; o.curv = R.curv[i]; return o;
  };
  R.surfY = (q, lat) => q.y - lat * Math.tan(q.bank) + 0.06 * (1 - Math.min(1, (lat / HALF) ** 2));
  R.zw = (s, z, ramp = 0) => { const [a, b] = R.zone[z]; if (!ramp) return s >= a && s <= b ? 1 : 0; return sstep(a - ramp, a, s) * (1 - sstep(b, b + ramp, s)); };
  R.zoneAt = s => { for (const z of ['tunnel', 'bridge', 'villageA', 'villageB']) if (R.zw(s, z)) return z; return ''; };
  return R;
}

// ---------------- terrain height ----------------
export function makeTerrainFn(R) {
  const lhq = R.at(LIGHTHOUSE * R.L), LH = { x: lhq.x - lhq.rfx * 95, z: lhq.z - lhq.rfz * 95 };
  R.LH = LH;
  const h = (x, z, rad = 4, pre) => {
    const q = pre === undefined ? R.near(x, z, rad) : pre; let d, side, yc, s;
    if (q) { d = q.d; side = q.lat >= 0 ? 1 : -1; yc = q.yc; s = q.s; }
    else { const t = (Math.atan2(z, x) + TW) % TW, rr = Math.hypot(x, z), Rr = radius(t); side = rr < Rr ? 1 : -1; d = Math.max(160, Math.abs(rr - Rr)); yc = 30; s = t / TW * R.L; }
    const vil = Math.max(R.zw(s, 'villageA', 60), R.zw(s, 'villageB', 60)), beach = Math.max(R.zw(s, 'beachA', 80), R.zw(s, 'beachB', 80), vil * 0.6);
    let y;
    if (side > 0) {
      const fl = 9 + vil * 40, w = sstep(fl, fl + 70, d), base = lerp(yc - 0.6, 30, sstep(40, 150, d));
      const big = ridged(x / 760, z / 760) * 240 * sstep(90, 800, d), mid = (fbm(x / 210, z / 210, 4) * 0.5 + 0.5) * 46 * (1 - vil * 0.75);
      y = base + (5 + mid + big) * w + fbm(x / 36, z / 36, 3) * 2.2 * sstep(fl - 2, fl + 25, d);
    } else {
      const fl = 8 + vil * 24, drop = sstep(fl, fl + 24 + beach * 70, d), sea = -5 - 12 * sstep(120, 420, d);
      y = lerp(yc - 0.6, sea, drop) + fbm(x / 28, z / 28, 3) * 4.5 * Math.sin(drop * Math.PI) * (1 - beach * 0.8);
      if (beach > 0) y = lerp(y, lerp(yc - 0.6, 1.2 - (d - fl) * 0.03, sstep(fl, fl + 30, d)) + fbm(x / 60, z / 60) * 0.6, beach * (1 - sstep(70, 130, d)) * sstep(fl, fl + 12, d));
    }
    const br = R.zw(s, 'bridge', 50); if (br > 0) y = lerp(y, -7 + fbm(x / 40, z / 40) * 2, br * (1 - sstep(80, 150, d)));
    const [t0, t1] = R.zone.tunnel;
    if (s >= t0 && s <= t1) y = Math.max(y, lerp(yc + 18 + fbm(x / 50, z / 50) * 5, y, sstep(45, 80, d)));
    else { const ds = s < t0 ? t0 - s : s - t1; if (ds < 60 && q) y = Math.max(y, yc + 18 * (1 - ds / 60) * sstep(10, 26, d)); }
    const lhd = Math.hypot(x - LH.x, z - LH.z); if (lhd < 90) y = Math.max(y, 14 - (lhd / 70) ** 2 * 18 + fbm(x / 20, z / 20) * 1.2);
    return Number.isFinite(y) ? y : 0;
  };
  return h;
}
const C = (r, g, b) => [r, g, b];
function groundColor(x, y, z, ny, d, out) {
  const v = fbm(x / 90, z / 90, 3), v2 = n2(x / 14, z / 14);
  let c = y < 2.4 ? (y < -1.2 ? C(0.42, 0.42, 0.34) : C(0.78, 0.71, 0.55)) : // sand / wet sand
    C(lerp(0.27, 0.5, sstep(-0.3, 0.6, v)), lerp(0.36, 0.44, sstep(-0.3, 0.6, v)), lerp(0.13, 0.22, sstep(-0.3, 0.6, v)));
  const rock = sstep(0.82, 0.62, ny) * (y > 0.5 ? 1 : 0.6); const rc = 0.44 + v2 * 0.06;
  c = [lerp(c[0], rc, rock), lerp(c[1], rc * 0.97, rock), lerp(c[2], rc * 0.9, rock)];
  if (y > 175 && ny > 0.55) { const s = sstep(175, 215, y + v2 * 15); c = [lerp(c[0], 0.93, s), lerp(c[1], 0.95, s), lerp(c[2], 0.98, s)]; }
  if (d < 11 && y > 2.4) { const s = sstep(11, 7, d); c = [lerp(c[0], 0.42, s), lerp(c[1], 0.38, s), lerp(c[2], 0.31, s)]; }
  out[0] = c[0]; out[1] = c[1]; out[2] = c[2];
}

// ---------------- build everything ----------------
export async function buildWorld(scene, R, H, tier, prog = () => { }) {
  const W = { R, H, objs: {}, lamps: [], tunnelLamps: [], nightMats: [] };
  const hq = tier >= 2, PROF = /prof/.test(location.search), t0 = performance.now(), tick = async (p, m) => { if (PROF) console.log('[prof]', m, Math.round(performance.now() - t0)); prog(p, m); await new Promise(r => setTimeout(r, 0)); };
  const det = X.detailTexture(); det.map.repeat.set(1, 1); det.nrm.repeat.set(1, 1);
  const groundMat = new T.MeshStandardMaterial({ vertexColors: true, map: det.map, normalMap: det.nrm, normalScale: new T.Vector2(0.6, 0.6), roughness: 0.95, metalness: 0 });
  W.groundMat = groundMat;
  // --- terrain grid (chunks), triangles near road removed (the road ribbon owns that strip)
  const EXT = 1850, SEG = tier >= 2 ? 300 : tier === 1 ? 240 : 192, CH = 6, cell = EXT * 2 / SEG, V = SEG + 1;
  const hv = new Float32Array(V * V), nearF = new Uint8Array(V * V), dv = new Float32Array(V * V);
  for (let j = 0; j < V; j++) {
    for (let i = 0; i < V; i++) { const x = -EXT + i * cell, z = -EXT + j * cell, q = R.near(x, z, 4); const k = j * V + i; dv[k] = q ? q.d : 999; nearF[k] = q && q.d < 14 ? 1 : 0; hv[k] = H(x, z, 4, q) || 0; }
    if (j % 30 === 0) await tick(0.05 + j / V * 0.35, 'Shaping the island');
  }
  const hAt = (i, j) => hv[clamp(j, 0, SEG) * V + clamp(i, 0, SEG)], col = [0, 0, 0];
  const per = SEG / CH;
  for (let cj = 0; cj < CH; cj++) for (let ci = 0; ci < CH; ci++) {
    const pos = [], nor = [], cols = [], uv = [], idx = [], map = new Map();
    const vid = (i, j) => { const k = j * V + i; if (map.has(k)) return map.get(k); const x = -EXT + i * cell, z = -EXT + j * cell, y = hv[k];
      const nx = hAt(i - 1, j) - hAt(i + 1, j), nz = hAt(i, j - 1) - hAt(i, j + 1), ny = 2 * cell, l = Math.hypot(nx, ny, nz);
      pos.push(x, y - (dv[k] < 50 ? 0.25 : 0), z); nor.push(nx / l, ny / l, nz / l); groundColor(x, y, z, ny / l, dv[k], col); cols.push(...col); uv.push(x / 9, z / 9); map.set(k, pos.length / 3 - 1); return pos.length / 3 - 1; };
    for (let j = cj * per; j < (cj + 1) * per; j++) for (let i = ci * per; i < (ci + 1) * per; i++) {
      const a = j * V + i, b = a + 1, c = a + V, d = c + 1;
      if (nearF[a] || nearF[b] || nearF[c] || nearF[d]) continue;
      if (hv[a] < -4 && hv[b] < -4 && hv[c] < -4 && hv[d] < -4 && dv[a] > 300) continue; // deep sea floor never seen
      const A = vid(i, j), Bv = vid(i + 1, j), Cv = vid(i, j + 1), D = vid(i + 1, j + 1); idx.push(A, Cv, Bv, Bv, Cv, D);
    }
    if (!idx.length) continue;
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3));
    g.setAttribute('color', new T.Float32BufferAttribute(cols, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setIndex(idx); { const pa = g.attributes.position.array; let nb = 0; for (let i = 0; i < pa.length; i++) if (!isFinite(pa[i])) { pa[i] = 0; nb++; } } g.computeBoundingSphere();
    const m = new T.Mesh(g, groundMat); m.receiveShadow = true; scene.add(m);
  }
  await tick(0.45, 'Paving the coast road');
  // --- road ribbons (chunks of 50 samples)
  await tick(0.46, 'Paving the coast road (tex)');
  const rt = X.roadTextures(hq), roadMat = new T.MeshStandardMaterial({ map: rt.map, roughnessMap: rt.rough, normalMap: rt.nrm, normalScale: new T.Vector2(0.5, 0.5), roughness: 1, metalness: 0, envMapIntensity: 0.6 });
  W.roadMat = roadMat;
  const vergeMat = groundMat.clone(); vergeMat.polygonOffset = true; vergeMat.polygonOffsetFactor = -1; vergeMat.polygonOffsetUnits = -2; W.vergeMat = vergeMat;
  const AS = [-6, -4.8, -2.4, 0, 2.4, 4.8, 6], VL = [-42, -34, -26, -18, -12, -8, -6.02], VR = [6.02, 8, 12, 18, 26, 34, 42], CAP = [-42, -32, -22, -14, -8, -3, 3, 8, 14, 22, 32, 42];
  await tick(0.47, 'Paving the coast road');
  const N = R.N, typ = new Uint8Array(N), q = {};
  for (let i = 0; i < N; i++) { const s = i * R.step; typ[i] = R.zw(s, 'tunnel') ? 2 : R.zw(s, 'bridge') ? 3 : 0; }
  W.typ = typ;
  const strip = (lats, i0, i1, fnY, uvf) => { // generic ribbon over samples i0..i1 (inclusive)
    const pos = [], uv = [], idx = [], cols = [], n = lats.length;
    for (let i = i0; i <= i1; i++) { const ii = i % N; R.at(ii * R.step, q); const sv = i * R.step;
      for (let k = 0; k < n; k++) { const lat = lats[k], x = q.x + q.rfx * lat, z = q.z + q.rfz * lat, y = fnY(q, lat, x, z); pos.push(x, y, z); uvf(uv, lat, sv, x, z); if (cols) { groundColor(x, y, z, 0.9, Math.abs(lat), col); cols.push(...col); } }
    }
    for (let i = 0; i < i1 - i0; i++) for (let k = 0; k < n - 1; k++) { const a = i * n + k, b = a + 1, c = a + n, d = c + 1; idx.push(a, b, c, b, d, c); }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
    g.setAttribute('color', new T.Float32BufferAttribute(cols, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
  };
  const roadY = (q, lat) => R.surfY(q, lat), vergeY = (q, lat, x, z) => (Math.abs(lat) < 6.1 ? R.surfY(q, Math.sign(lat) * 6) - 0.03 : H(x, z)) || 0;
  const roadUV = (uv, lat, s) => uv.push((lat + 6) / 12, s / 12), wuv = (uv, lat, s, x, z) => uv.push(x / 9, z / 9);
  const CHUNK = 50;
  for (let c0 = 0; c0 < N; c0 += CHUNK) {
    const c1 = Math.min(N, c0 + CHUNK); // inclusive end sample c1 (wraps to 0)
    const rg = strip(AS, c0, c1, roadY, roadUV); const rm = new T.Mesh(rg, roadMat); rm.receiveShadow = true; scene.add(rm);
    // verge / cap runs by type
    let a = c0; while (a < c1) { const ty = typ[a]; let b = a; while (b < c1 && typ[b] === ty) b++; const e = Math.min(b, c1);
      if (ty === 0) { for (const L of [VL, VR]) { const vg = strip(L, a, e, vergeY, wuv); const vm = new T.Mesh(vg, vergeMat); vm.receiveShadow = true; scene.add(vm); } }
      else if (ty === 2) { const cg = strip(CAP, a, e, (q, lat, x, z) => H(x, z), wuv); const cm = new T.Mesh(cg, groundMat); cm.castShadow = true; scene.add(cm); }
      a = b; }
    if (c0 % 400 === 0) await tick(0.45 + c0 / N * 0.15, 'Paving the coast road');
  }
  // --- ocean
  const on = X.oceanNormal(); on.repeat.set(900, 900);
  const sea = new T.Mesh(new T.PlaneGeometry(16000, 16000), new T.MeshStandardMaterial({ color: 0x0d3f57, roughness: 0.09, metalness: 0.0, normalMap: on, normalScale: new T.Vector2(0.45, 0.45), envMapIntensity: 1.1 }));
  sea.rotation.x = -Math.PI / 2; sea.receiveShadow = !!hq; scene.add(sea); W.sea = sea; W.seaN = on;
  await tick(0.62, 'Bolting guardrails');
  buildRoadside(scene, W, tier);
  await tick(0.7, 'Building the viaduct and tunnel');
  buildBridge(scene, W); buildTunnel(scene, W);
  await tick(0.76, 'Growing pines and cypress');
  buildTrees(scene, W, tier);
  await tick(0.86, 'Whitewashing the villages');
  buildVillages(scene, W, tier); buildLighthouse(scene, W); buildBoats(scene, W);
  await tick(0.95, 'Warming up the sun');
  return W;
}

// ---------- helpers ----------
const M4 = new T.Matrix4(), V1 = new T.Vector3(), V2 = new T.Vector3(), V3 = new T.Vector3(), Q1 = new T.Quaternion(), S1 = new T.Vector3();
function placeMat(q, lat, dy, yaw, sc, R, H, onRoad = true) { // matrix at road frame (flat up, facing forward rotated by yaw)
  const x = q.x + q.rfx * lat, z = q.z + q.rfz * lat, y = (onRoad ? R.surfY(q, clamp(lat, -6, 6)) : H(x, z)) + dy;
  const ang = Math.atan2(q.fx, q.fz) + yaw; Q1.setFromAxisAngle(V1.set(0, 1, 0), ang); return M4.compose(V2.set(x, y, z), Q1, S1.set(sc[0], sc[1], sc[2]));
}
function inst(geo, mat, n, shadow) { const m = new T.InstancedMesh(geo, mat, n); m.count = 0; m.castShadow = !!shadow; m.receiveShadow = true; return m; }
function push(m, mat4, color) { if (m.count >= m.instanceMatrix.count) return; m.setMatrixAt(m.count, mat4); if (color) m.setColorAt(m.count, color); m.count++; }
function finish(m, scene) { m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; m.computeBoundingSphere(); scene.add(m); return m; }
export function glowPoints(posArr, color, size, tex) {
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(posArr, 3));
  const m = new T.PointsMaterial({ color, size, map: tex, transparent: true, depthWrite: false, blending: T.AdditiveBlending, sizeAttenuation: true, opacity: 1, fog: true });
  const p = new T.Points(g, m); p.frustumCulled = false; return p;
}

function buildRoadside(scene, W, tier) {
  const { R, H } = W, q = {}, N = R.N, typ = W.typ;
  const metal = new T.MeshStandardMaterial({ color: 0xb9bec4, metalness: 0.85, roughness: 0.33 });
  // W-beam guardrail on the sea side (ribbon per run)
  const prof = [[0, 0.5], [0.07, 0.56], [0.0, 0.66], [0.07, 0.76], [0, 0.82]];
  const runs = []; let a = -1;
  for (let i = 0; i <= N; i++) { const ok = i < N && typ[i] === 0; if (ok && a < 0) a = i; if (!ok && a >= 0) { runs.push([a, i - 1]); a = -1; } }
  const pos = [], idx = []; let base = 0;
  for (const [i0, i1] of runs) for (let c = i0; c < i1; c += 60) { const e = Math.min(i1, c + 60);
    for (let i = c; i <= e; i++) { R.at(i * R.step, q); const y0 = R.surfY(q, -6.3); for (const [dl, hy] of prof) pos.push(q.x + q.rfx * (-6.3 + dl), y0 + hy, q.z + q.rfz * (-6.3 + dl)); }
    const n = prof.length; for (let i = 0; i < e - c; i++) for (let k = 0; k < n - 1; k++) { const A = base + i * n + k, B = A + 1, Cc = A + n, D = Cc + 1; idx.push(A, Cc, B, B, Cc, D); }
    base += (e - c + 1) * n; }
  const rg = new T.BufferGeometry(); rg.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); rg.setIndex(idx); rg.computeVertexNormals();
  const rail = new T.Mesh(rg, new T.MeshStandardMaterial({ color: 0xc4c9ce, metalness: 0.9, roughness: 0.28, side: T.DoubleSide })); rail.castShadow = tier >= 2; scene.add(rail); rail.frustumCulled = false;
  const posts = inst(new T.BoxGeometry(0.12, 0.85, 0.16).translate(0, 0.42, 0), metal, Math.ceil(N / 2) + 10, tier >= 2);
  const refl = inst(new T.BoxGeometry(0.03, 0.08, 0.1), new T.MeshStandardMaterial({ color: 0x331a00, emissive: 0xff9a20, emissiveIntensity: 0.6 }), Math.ceil(N / 10) + 10);
  const deli = inst(new T.CylinderGeometry(0.07, 0.07, 1.1, 6).translate(0, 0.55, 0), new T.MeshStandardMaterial({ color: 0xf2f2ee, roughness: 0.5 }), Math.ceil(N / 12) + 10);
  const deliB = inst(new T.CylinderGeometry(0.075, 0.075, 0.12, 6).translate(0, 0.95, 0), new T.MeshStandardMaterial({ color: 0x220800, emissive: 0xff3a10, emissiveIntensity: 0.5 }), Math.ceil(N / 12) + 10);
  const chevT = X.chevronTexture(), chev = inst(new T.PlaneGeometry(1.4, 0.7).translate(0, 1.6, 0), new T.MeshStandardMaterial({ map: chevT, side: T.DoubleSide, emissive: 0xffffff, emissiveMap: chevT, emissiveIntensity: 0.15, roughness: 0.6 }), 400);
  const chevP = inst(new T.CylinderGeometry(0.05, 0.05, 1.3, 5).translate(0, 0.65, 0), metal, 400);
  for (let i = 0; i < N; i += 2) {
    if (typ[i] !== 0) continue; R.at(i * R.step, q);
    push(posts, placeMat(q, -6.36, 0, 0, [1, 1, 1], R, H));
    if (i % 10 === 0) push(refl, placeMat(q, -6.28, 0.66, 0, [1, 1, 1], R, H));
    if (i % 12 === 0) { push(deli, placeMat(q, 6.7, 0, 0, [1, 1, 1], R, H)); push(deliB, placeMat(q, 6.7, 0, 0, [1, 1, 1], R, H)); }
    const k = R.curv[i]; if (Math.abs(k) > 1 / 140 && i % 9 === 0) { const side = k > 0 ? -1 : 1, lat = side * 7.2; // outer side of the bend
      push(chev, placeMat(q, lat, 0, k > 0 ? Math.PI : 0, [1, 1, 1], R, H)); push(chevP, placeMat(q, lat, 0, 0, [1, 1, 1], R, H)); }
  }
  for (const m of [posts, refl, deli, deliB, chev, chevP]) finish(m, scene);
  // street lamps: villages + bridge + tunnel approaches dense, elsewhere sparse on the land side
  const lampG = T.mergeGeometries([new T.CylinderGeometry(0.09, 0.14, 7.6, 8).translate(0, 3.8, 0), new T.BoxGeometry(2.2, 0.1, 0.12).translate(1.0, 7.55, 0), new T.BoxGeometry(0.7, 0.16, 0.34).translate(2.1, 7.5, 0)]);
  const lampM = inst(lampG, new T.MeshStandardMaterial({ color: 0x51565c, metalness: 0.7, roughness: 0.45 }), 500, tier >= 2);
  const bulbs = [];
  for (let s = 10; s < R.L; s += 2) {
    const z = R.zoneAt(s), near = Math.min(Math.abs(s - R.zone.tunnel[0]), Math.abs(s - R.zone.tunnel[1])) < 90;
    const gap = z === 'villageA' || z === 'villageB' || z === 'bridge' || near ? 30 : 110; if (Math.round(s) % gap > 1) continue;
    R.at(s, q); const both = gap === 30, sides = both ? [1, -1] : [1];
    if (z === 'tunnel') continue;
    for (const sd of sides) { const lat = sd * 7.0; const m = placeMat(q, lat, 0, sd > 0 ? 0 : Math.PI, [1, 1, 1], R, H); push(lampM, m);
      V3.set(2.1, 7.38, 0).applyMatrix4(m); bulbs.push(V3.x, V3.y, V3.z); W.lamps.push([V3.x, V3.y, V3.z]); }
    s += gap - 3;
  }
  finish(lampM, scene);
  const glow = X.glowTexture(); W.glowTex = glow; W.flareTex = X.flareTexture();
  W.lampGlow = glowPoints(bulbs, 0xffd59a, 5.5, W.flareTex); scene.add(W.lampGlow);
  // light pools on the road under lamps (additive decals)
  const pool = inst(new T.CircleGeometry(1, 24).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ map: glow, color: 0xffb867, transparent: true, depthWrite: false, blending: T.AdditiveBlending, opacity: 0, polygonOffset: true, polygonOffsetFactor: -4 }), W.lamps.length);
  for (const [x, y, z] of W.lamps) { const nq = R.near(x, z, 1); if (!nq) continue; const lat = clamp(nq.lat, -5.5, 5.5), qq = nq.q; const px = qq.x + qq.rfx * lat, pz = qq.z + qq.rfz * lat;
    M4.compose(V2.set(px, R.surfY(qq, lat) + 0.04, pz), Q1.setFromUnitVectors(V1.set(0, 1, 0), V3.set(qq.ux, qq.uy, qq.uz)), S1.set(6.5, 1, 6.5)); push(pool, M4); }
  W.pool = finish(pool, scene); W.pool.renderOrder = 2;
}

function buildBridge(scene, W) {
  const { R } = W, q = {}, [b0, b1] = R.zone.bridge;
  const stone = X.detailTexture(); stone.map.repeat.set(0.25, 0.25);
  const stoneMat = new T.MeshStandardMaterial({ color: 0xcdbb9d, map: stone.map, normalMap: stone.nrm, roughness: 0.9 });
  const parts = [];
  // deck underside + parapets as ribbons
  const dp = [[-7, -0.05], [-7, -1.7], [7, -1.7], [7, -0.05]], pp = [[-6.2, 0], [-6.2, 1.05], [-6.9, 1.05], [-6.9, -0.4]], ppR = pp.map(([l, h]) => [-l, h]).reverse();
  const i0 = Math.floor((b0 - 12) / R.step), i1 = Math.ceil((b1 + 12) / R.step);
  for (const P of [dp, pp, ppR]) { const pos = [], idx = []; const n = P.length;
    for (let i = i0; i <= i1; i++) { R.at(i * R.step, q); for (const [l, hy] of P) pos.push(q.x + q.rfx * l, R.surfY(q, clamp(l, -6, 6)) + hy, q.z + q.rfz * l); }
    for (let i = 0; i < i1 - i0; i++) for (let k = 0; k < n - 1; k++) { const A = i * n + k, B = A + 1, Cc = A + n, D = Cc + 1; idx.push(A, B, Cc, B, D, Cc); }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
    const uv = []; for (let i = 0; i < pos.length / 3; i++) uv.push(pos[i * 3] / 4, pos[i * 3 + 1] / 4 + pos[i * 3 + 2] / 4); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); parts.push(g); }
  // arched spandrels between piers
  const spans = 5, len = (b1 - b0) / spans;
  for (let k = 0; k < spans; k++) {
    const sa = b0 + k * len, sb = sa + len, A = R.at(sa), B = R.at(sb);
    const top = Math.min(A.y, B.y) - 1.7, Hh = top + 7, dx = B.x - A.x, dz = B.z - A.z, cl = Math.hypot(dx, dz);
    const sh = new T.Shape(); sh.moveTo(0, -Hh); sh.lineTo(cl, -Hh); sh.lineTo(cl, 0); sh.lineTo(0, 0); sh.lineTo(0, -Hh);
    const hole = new T.Path(); const rx = cl / 2 - 2.2, ry = Hh - 5; hole.moveTo(2.2, -Hh); hole.absellipse(cl / 2, -Hh, rx, ry, Math.PI, 0, true); hole.lineTo(2.2, -Hh); sh.holes.push(hole);
    const ang = Math.atan2(dz, dx);
    for (const sd of [-1, 1]) { const g = new T.ExtrudeGeometry(sh, { depth: 1.3, bevelEnabled: false, curveSegments: 20 }); g.translate(0, 0, -0.65);
      const rfx = (A.rfx + B.rfx) / 2, rfz = (A.rfz + B.rfz) / 2; g.applyMatrix4(new T.Matrix4().makeRotationY(-ang)); g.translate(A.x + rfx * sd * 6.4, top, A.z + rfz * sd * 6.4); parts.push(g); }
    // pier
    if (k > 0) { const pg = new T.BoxGeometry(3.2, Hh + 2, 15).translate(0, -(Hh + 2) / 2, 0); pg.applyMatrix4(new T.Matrix4().makeRotationY(-ang)); pg.translate(A.x, top, A.z); parts.push(pg); }
  }
  const all = T.mergeGeometries(parts.map(g => { const n = g.index ? g.toNonIndexed() : g; for (const k of Object.keys(n.attributes)) if (!['position', 'normal', 'uv'].includes(k)) n.deleteAttribute(k); if (!n.attributes.uv) n.setAttribute('uv', new T.Float32BufferAttribute(new Float32Array(n.attributes.position.count * 2), 2)); return n; }));
  const m = new T.Mesh(all, stoneMat); m.castShadow = true; m.receiveShadow = true; scene.add(m); W.bridge = m;
}

function buildTunnel(scene, W) {
  const { R, H } = W, q = {}, [t0, t1] = R.zone.tunnel;
  const P = [[-6.4, -0.3], [-6.4, 4.2]]; for (let k = 1; k < 12; k++) { const a = Math.PI - k / 12 * Math.PI; P.push([Math.cos(a) * 6.4, 4.2 + Math.sin(a) * 3.4]); } P.push([6.4, 4.2], [6.4, -0.3]);
  const pos = [], uv = [], idx = [], n = P.length, i0 = Math.floor(t0 / R.step), i1 = Math.ceil(t1 / R.step);
  for (let i = i0; i <= i1; i++) { R.at(i * R.step, q); P.forEach(([l, hy], k) => { pos.push(q.x + q.rfx * l, R.surfY(q, clamp(l, -6, 6)) + hy, q.z + q.rfz * l); uv.push(k / (n - 1), i * R.step / 12); }); }
  for (let i = 0; i < i1 - i0; i++) for (let k = 0; k < n - 1; k++) { const A = i * n + k, B = A + 1, Cc = A + n, D = Cc + 1; idx.push(A, B, Cc, B, D, Cc); }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
  const tube = new T.Mesh(g, new T.MeshBasicMaterial({ map: X.tunnelTexture(), side: T.DoubleSide })); scene.add(tube); W.tube = tube;
  // ceiling lamps (always on) + portals
  const lampG = new T.BoxGeometry(0.5, 0.12, 1.6), lamps = inst(lampG, new T.MeshBasicMaterial({ color: 0xffe2b0 }), 80), lp = [];
  for (let s = t0 + 6; s < t1; s += 12) { R.at(s, q); const m = placeMat(q, 0, 7.5, 0, [1, 1, 1], R, H); push(lamps, m); V3.setFromMatrixPosition(m); lp.push(V3.x, V3.y - 0.1, V3.z); W.tunnelLamps.push([V3.x, V3.y - 0.6, V3.z]); }
  finish(lamps, scene); const gl = glowPoints(lp, 0xffd8a0, 3.2, X.glowTexture()); scene.add(gl);
  const conc = X.detailTexture(); conc.map.repeat.set(0.2, 0.2);
  const cm = new T.MeshStandardMaterial({ color: 0xb8b4aa, map: conc.map, normalMap: conc.nrm, roughness: 0.85 });
  for (const [s, dir] of [[t0, -1], [t1, 1]]) {
    R.at(s, q); let top = 0; for (let l = -42; l <= 42; l += 6) top = Math.max(top, H(q.x + q.rfx * l, q.z + q.rfz * l) - q.y);
    const sh = new T.Shape(); sh.moveTo(-44, -6); sh.lineTo(44, -6); sh.lineTo(44, top + 2); sh.lineTo(-44, top + 2); sh.lineTo(-44, -6);
    const hole = new T.Path(); hole.moveTo(-6.4, -0.3); hole.lineTo(-6.4, 4.2); hole.absellipse(0, 4.2, 6.4, 3.4, Math.PI, 0, true); hole.lineTo(6.4, -0.3); hole.lineTo(-6.4, -0.3); sh.holes.push(hole);
    const eg = new T.ExtrudeGeometry(sh, { depth: 4, bevelEnabled: true, bevelSize: 0.3, bevelThickness: 0.3, bevelSegments: 2, curveSegments: 18 });
    eg.translate(0, 0, dir < 0 ? -4 : 0); // extrude into the hill
    const m = new T.Mesh(eg, cm); // local x = right, y = up, z = -forward
    const yaw = Math.atan2(q.fx, q.fz); m.position.set(q.x, q.y, q.z); m.rotation.y = yaw; m.rotateY(Math.PI); m.castShadow = true; m.receiveShadow = true; scene.add(m);
    // reflective band + name plate
    const band = new T.Mesh(new T.BoxGeometry(14.5, 0.6, 0.3), new T.MeshStandardMaterial({ color: 0xf5c21b, roughness: 0.5 })); band.position.set(0, 8.3, dir < 0 ? 0.5 : -0.5); m.add(band);
  }
}

function blob(r, det, amp, seed, sq = 1) { // noisy smooth sphere
  let g = new T.IcosahedronGeometry(r, det); g.deleteAttribute('normal'); g.deleteAttribute('uv'); g = T.mergeVertices(g); const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { V1.fromBufferAttribute(p, i); const k = 1 + amp * X.n3(V1.x * 1.7 + seed, V1.y * 1.7, V1.z * 1.7); V1.multiplyScalar(k); V1.y *= sq; p.setXYZ(i, V1.x, V1.y, V1.z); }
  g.computeVertexNormals(); return g;
}
function vcol(g, top, bot, y0, y1) { const p = g.attributes.position, c = []; const A = new T.Color(top), B = new T.Color(bot), t = new T.Color();
  for (let i = 0; i < p.count; i++) { t.copy(B).lerp(A, clamp((p.getY(i) - y0) / (y1 - y0), 0, 1)); c.push(t.r, t.g, t.b); } g.setAttribute('color', new T.Float32BufferAttribute(c, 3)); return g; }
const strip2 = g => { for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'color'].includes(k)) g.deleteAttribute(k); return g.index ? g.toNonIndexed() : g; };
function buildTrees(scene, W, tier) {
  const { R, H } = W, r = X.rng(99), q = {};
  const trunk = (h, r0) => vcol(new T.CylinderGeometry(r0 * 0.6, r0, h, 7).translate(0, h / 2, 0), 0x6a4a32, 0x3b2a1e, 0, h);
  const umb = T.mergeGeometries([trunk(7.5, 0.32), ...[[0, 8.2, 0, 3.6], [1.8, 7.9, 0.6, 2.6], [-1.6, 8.0, -0.8, 2.7], [0.4, 8.6, -1.6, 2.4]].map(([x, y, z, rr], k) => vcol(blob(rr, 1, 0.28, k * 3.1, 0.42).translate(x, y, z), 0x4f6b2c, 0x1f3315, y - 1.2, y + 1.2))].map(strip2));
  const cyp = T.mergeGeometries([trunk(1.6, 0.25), vcol(blob(1, 1, 0.12, 5.2).scale(1.1, 6, 1.1).translate(0, 6.4, 0), 0x3e5a28, 0x182812, 1, 12)].map(strip2));
  const oak = T.mergeGeometries([trunk(3, 0.3), ...[[0, 4.8, 0, 2.9], [1.5, 4.2, 0.8, 2.1], [-1.4, 4.4, -0.6, 2.2], [0.2, 5.8, 0.3, 2.0]].map(([x, y, z, rr], k) => vcol(blob(rr, 1, 0.3, 9 + k, 0.8).translate(x, y, z), 0x6d8a3a, 0x2a3e18, 2.5, 7))].map(strip2));
  const bush = vcol(blob(1.3, 1, 0.3, 17, 0.7), 0x6f8442, 0x34431e, -1, 1);
  const mat = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.92 });
  const sc = tier >= 2 ? 0.7 : tier === 1 ? 0.4 : 0.22;
  const kinds = [[umb, 1500 * sc], [cyp, 1200 * sc], [oak, 1700 * sc], [bush, 1400 * sc]].map(([g, n]) => inst(g, mat, Math.round(n), tier >= 2));
  const tc = new T.Color();
  let tries = 0; const total = kinds.reduce((a, m) => a + m.instanceMatrix.count, 0);
  while (tries++ < total * 4) {
    const s = r() * R.L; R.at(s, q); const inland = r() < 0.82, d = 13 + Math.pow(r(), 2.2) * (inland ? 420 : 90), lat = (inland ? 1 : -1) * d;
    const x = q.x + q.rfx * lat + (r() - 0.5) * 10, z = q.z + q.rfz * lat + (r() - 0.5) * 10; const nq = R.near(x, z, 1); if (nq && nq.d < 12) continue;
    const y = H(x, z); if (y < 2.5 || y > 185) continue; const sl = Math.abs(H(x + 2, z) - y) + Math.abs(H(x, z + 2) - y); if (sl > 2.2) continue;
    const zz = R.zoneAt(s); let k = r(); k = k < 0.28 ? 0 : k < 0.5 ? 1 : k < 0.78 ? 2 : 3;
    if (zz === 'villageA' || zz === 'villageB') { if (d < 70 && k !== 1) continue; }
    if (y > 120 && k !== 1) k = 1; const m = kinds[k]; if (m.count >= m.instanceMatrix.count) continue;
    const s1 = 0.75 + r() * 0.6; M4.compose(V2.set(x, y - 0.3, z), Q1.setFromAxisAngle(V1.set(0, 1, 0), r() * 7), S1.set(s1, s1 * (0.85 + r() * 0.3), s1));
    tc.setHSL(0.22 + (r() - 0.5) * 0.08, 0.35 + r() * 0.3, 0.42 + r() * 0.2); push(m, M4, tc);
  }
  for (const m of kinds) finish(m, scene);
  // rocks on cliffs / beaches
  const rock = blob(1, 1, 0.35, 3.3, 0.7), rm = inst(rock, new T.MeshStandardMaterial({ color: 0x9a948a, roughness: 0.9, flatShading: true }), Math.round(700 * sc + 120), tier >= 2);
  for (let k = 0; k < 3000 && rm.count < rm.instanceMatrix.count; k++) {
    const s = r() * R.L; R.at(s, q); const lat = -(14 + r() * 80), x = q.x + q.rfx * lat, z = q.z + q.rfz * lat, y = H(x, z); if (y < -2.5 || y > 30) continue;
    const s1 = 0.6 + r() * r() * 4; M4.compose(V2.set(x, y, z), Q1.setFromEuler(new T.Euler(r() * 3, r() * 3, r() * 3)), S1.set(s1, s1 * 0.8, s1 * 1.2)); tc.setHSL(0.08, 0.08, 0.45 + r() * 0.2); push(rm, M4, tc);
  }
  finish(rm, scene);
}

export const roofGeo = () => new T.CylinderGeometry(0.72, 0.72, 1, 3, 1).rotateZ(Math.PI / 2).rotateX(-Math.PI / 2).scale(1, 0.926, 0.802).translate(0, 0.333, 0);
function buildVillages(scene, W, tier) {
  const { R, H } = W, r = X.rng(7), q = {};
  const wallM = new T.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85, map: X.detailTexture().map });
  const roofM = new T.MeshStandardMaterial({ color: 0xffffff, roughness: 0.75 });
  const roofG = roofGeo();
  const walls = inst(new T.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), wallM, 220, true), roofs = inst(roofG, roofM, 220, true);
  const winM = new T.MeshBasicMaterial({ color: 0xffffff, map: X.windowTexture(), fog: true }), wins = inst(new T.PlaneGeometry(1.1, 1.3), winM, 1600);
  const doorM = inst(new T.PlaneGeometry(1.2, 2.2).translate(0, 1.1, 0), new T.MeshStandardMaterial({ color: 0x2f5d7c, roughness: 0.6 }), 220);
  const awn = inst(new T.BoxGeometry(2.6, 0.08, 1.2), new T.MeshStandardMaterial({ color: 0xffffff, roughness: 0.8 }), 220);
  W.winLit = []; const palette = [0xf4efe4, 0xf7f3ea, 0xefe0c4, 0xe8c9a0, 0xd9e6ec, 0xf1d7c6, 0xfbfaf6], roofs2 = [0xb5532f, 0xc0643a, 0xa84a2c, 0x9b3f28], awnC = [0x2b7bb8, 0xd24a3a, 0x2f9c6a, 0xf0b53a];
  const tc = new T.Color(), Mw = new T.Matrix4(), Mi = new T.Matrix4(), Vh = new T.Vector3();
  for (const z of ['villageA', 'villageB']) {
    const [a, b] = R.zone[z];
    for (let s = a + 10; s < b; s += 13 + r() * 9) for (const side of [1, -1]) {
      if (r() < 0.15) continue; R.at(s, q); const d = 15 + r() * 8 + (side < 0 ? 0 : r() * 6), lat = side * d;
      const wdt = 6 + r() * 4, dep = 6 + r() * 3, hgt = 4.6 + Math.floor(r() * 2.4) * 2.8, x = q.x + q.rfx * lat, zz = q.z + q.rfz * lat;
      const y = Math.min(H(x, zz), H(x + q.rfx * side * dep * 0.6, zz + q.rfz * side * dep * 0.6)) - 0.4;
      const yaw = Math.atan2(q.fx, q.fz) + (side > 0 ? Math.PI / 2 : -Math.PI / 2) + (r() - 0.5) * 0.15; // local +Z faces road
      Q1.setFromAxisAngle(V1.set(0, 1, 0), yaw); Mw.compose(V2.set(x, y, zz), Q1, S1.set(1, 1, 1));
      const add = (m, lx, ly, lz, sx, sy, sz, col, ry = 0) => { Mi.compose(Vh.set(lx, ly, lz), new T.Quaternion().setFromAxisAngle(V1.set(0, 1, 0), ry), S1.set(sx, sy, sz)); Mi.premultiply(Mw); push(m, Mi, col); };
      add(walls, 0, 0, 0, wdt, hgt, dep, tc.setHex(palette[(r() * palette.length) | 0]));
      if (r() < 0.7) add(roofs, 0, hgt, 0, wdt * 1.08, 2.2, dep * 1.08, tc.setHex(roofs2[(r() * 4) | 0]).offsetHSL(0, 0, (r() - 0.5) * 0.08));
      else add(walls, 0, hgt, 0, wdt, 0.5, dep, tc.setHex(0xe9e4da)); // flat roof parapet
      add(doorM, (r() - 0.5) * (wdt - 2.5), 0.02, dep / 2 + 0.02, 1, 1, 1, null);
      if (r() < 0.6) add(awn, (r() - 0.5) * (wdt - 3), 2.6, dep / 2 + 0.6, 1, 1, 1, tc.setHex(awnC[(r() * 4) | 0]));
      const floors = Math.round((hgt - 1.6) / 2.8);
      for (let f = 0; f < floors; f++) for (let c = 0; c < Math.floor(wdt / 2.4); c++) {
        const wx = -wdt / 2 + 1.4 + c * 2.4, wy = 2.2 + f * 2.8; if (f === 0 && r() < 0.4) continue; const lit = r() < 0.55;
        W.winLit.push(lit); add(wins, wx, wy, dep / 2 + 0.02, 1, 1, 1, tc.setRGB(0.25, 0.28, 0.33));
        if (r() < 0.6) { W.winLit.push(r() < 0.5); add(wins, wdt / 2 + 0.02, wy, (r() - 0.5) * (dep - 2), 1, 1, 1, tc.setRGB(0.25, 0.28, 0.33), Math.PI / 2); }
      }
    }
  }
  for (const m of [walls, roofs, doorM, awn]) finish(m, scene); W.wins = finish(wins, scene);
}

function buildLighthouse(scene, W) {
  const { H } = W, LH = W.R.LH, y = H(LH.x, LH.z) - 0.5, g = new T.Group(); g.position.set(LH.x, y, LH.z); scene.add(g);
  const prof = []; for (let k = 0; k <= 12; k++) { const t = k / 12; prof.push(new T.Vector2(3.4 - t * 1.2, t * 22)); }
  const tower = new T.Mesh(new T.LatheGeometry(prof, 28), new T.MeshStandardMaterial({ map: X.stripeTexture(), roughness: 0.55 })); tower.castShadow = true; g.add(tower);
  const base = new T.Mesh(new T.CylinderGeometry(4.6, 5, 2.2, 28), new T.MeshStandardMaterial({ color: 0xd8d2c4, roughness: 0.8 })); base.position.y = 1.1; g.add(base);
  const gal = new T.Mesh(new T.CylinderGeometry(3.1, 3.1, 0.4, 28), new T.MeshStandardMaterial({ color: 0x2c2f33, metalness: 0.6, roughness: 0.4 })); gal.position.y = 22.2; g.add(gal);
  const rail = new T.Mesh(new T.TorusGeometry(3.0, 0.06, 6, 40), gal.material); rail.rotation.x = Math.PI / 2; rail.position.y = 23.3; g.add(rail);
  const lantern = new T.Mesh(new T.CylinderGeometry(1.7, 1.7, 2.6, 16, 1, true), new T.MeshStandardMaterial({ color: 0x223, emissive: 0xfff1c0, emissiveIntensity: 0.2, transparent: true, opacity: 0.75, roughness: 0.1, metalness: 0.2 }));
  lantern.position.y = 23.8; g.add(lantern); W.lantern = lantern;
  const roof = new T.Mesh(new T.SphereGeometry(1.95, 20, 10, 0, TW, 0, Math.PI / 2), new T.MeshStandardMaterial({ color: 0xb02a2a, metalness: 0.4, roughness: 0.4 })); roof.position.y = 25.1; g.add(roof);
  const beamM = new T.MeshBasicMaterial({ color: 0xfff0c8, transparent: true, opacity: 0, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide, fog: false });
  const beam = new T.Group(); beam.position.y = 23.8; g.add(beam); W.beam = beam; W.beamM = beamM;
  for (const a of [0, Math.PI]) { const c = new T.Mesh(new T.ConeGeometry(14, 260, 20, 1, true).translate(0, -130, 0).rotateZ(Math.PI / 2), beamM); c.rotation.y = a; beam.add(c); }
  const glow = glowPoints([0, 23.8, 0], 0xfff0c8, 26, W.flareTex); g.add(glow); W.lhGlow = glow;
  const cot = new T.Mesh(new T.BoxGeometry(8, 4, 6).translate(0, 2, 0), new T.MeshStandardMaterial({ color: 0xf2eee5, roughness: 0.85 })); cot.position.set(9, 0, 3); cot.castShadow = true; g.add(cot);
  const cr = new T.Mesh(roofGeo().scale(8.6, 2.4, 6.6).translate(0, 4, 0), new T.MeshStandardMaterial({ color: 0xa84a2c, roughness: 0.7 })); cr.position.copy(cot.position); g.add(cr);
}
function buildBoats(scene, W) {
  const r = X.rng(55), hull = new T.SphereGeometry(1, 16, 8, 0, TW, Math.PI / 2, Math.PI / 2).scale(1.4, 1, 5); W.boats = [];
  const hm = new T.MeshStandardMaterial({ color: 0xf5f5f2, roughness: 0.4 }), sm = new T.MeshStandardMaterial({ color: 0xfdfbf4, roughness: 0.7, side: T.DoubleSide }), mm = new T.MeshStandardMaterial({ color: 0x777, metalness: 0.6 });
  for (let k = 0; k < 7; k++) {
    const a = r() * TW, rr = radius(a) + 180 + r() * 600, b = new T.Group(); b.position.set(Math.cos(a) * rr, 0, Math.sin(a) * rr); b.rotation.y = r() * 7;
    const h = new T.Mesh(hull, hm); h.rotation.x = Math.PI; h.position.y = 0.7; h.scale.y = 0.9; b.add(h);
    const mast = new T.Mesh(new T.CylinderGeometry(0.08, 0.1, 10, 6), mm); mast.position.y = 5.5; b.add(mast);
    const sg = new T.BufferGeometry(); sg.setAttribute('position', new T.Float32BufferAttribute([0, 1.2, 0.2, 0, 10.2, 0.2, 0, 1.2, -3.6], 3)); sg.computeVertexNormals();
    b.add(new T.Mesh(sg, sm)); scene.add(b); W.boats.push(b);
  }
}

// checkpoint / finish gate
export function makeGate(R, s, label, colors) {
  const q = R.at(s), g = new T.Group(), y = R.surfY(q, 0);
  g.position.set(q.x, y, q.z); g.rotation.y = Math.atan2(q.fx, q.fz);
  const pm = new T.MeshStandardMaterial({ color: 0x23262c, metalness: 0.7, roughness: 0.35 });
  for (const sd of [-1, 1]) { const p = new T.Mesh(new T.BoxGeometry(0.6, 6.4, 0.6).translate(0, 3.2, 0), pm); p.position.x = sd * 7.3; p.castShadow = true; g.add(p); }
  const bt = X.bannerTexture(label, colors), bn = new T.Mesh(new T.BoxGeometry(15.2, 1.6, 0.4), [pm, pm, pm, pm, new T.MeshStandardMaterial({ map: bt, emissive: 0xffffff, emissiveMap: bt, emissiveIntensity: 0.35 }), new T.MeshStandardMaterial({ map: bt, emissive: 0xffffff, emissiveMap: bt, emissiveIntensity: 0.35 })]);
  bn.position.y = 6.2; g.add(bn);
  const ring = new T.Mesh(new T.PlaneGeometry(14.6, 5.4).translate(0, 2.7, 0), new T.MeshBasicMaterial({ color: colors[0], transparent: true, opacity: 0.12, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide }));
  g.add(ring); g.userData.ring = ring; return g;
}
