// Pool Lounge — world builder: mansion, giant pool, deck props, slides, diving boards, floaties, control kiosk.
// Original art, all drawn in code.
export const POOL = { x0: -22, x1: 22, z0: -13, z1: 13, floor: -4.2, wy: -0.35 };
export const TUB = { x: 33, z: -17, r: 3.0, rim: 3.7, top: 0.9, wy: 0.6 };
export const BOARDS = [{ z: -8, y: 1.0, x0: -26.5, x1: -19, name: 'low board' }, { z: -1, y: 3.6, x0: -26.5, x1: -18.5, high: true, name: 'high board' }];
export const KIOSK = { x: 12, z: -18.5 };
export const BOUNDS = { x0: -54, x1: 54, z0: -30.6, z1: 44 };
export const BTN_DEFS = [
  { k: 'wave', label: 'WAVES', c: '#21a4ff' }, { k: 'fount', label: 'FOUNTAINS', c: '#3fe0ff' }, { k: 'night', label: 'DAY/NIGHT', c: '#7c4dff' },
  { k: 'disco', label: 'DISCO', c: '#ff4f9a' }, { k: 'boom', label: 'CONFETTI', c: '#ffd23f' }, { k: 'music', label: 'MUSIC', c: '#3fd65a' },
  { k: 'color', label: 'POOL LIGHTS', c: '#ff7a1a' }, { k: 'bub', label: 'BUBBLES', c: '#b3e5fc' }, { k: 'speed', label: 'SLIDE SPEED', c: '#ff3d3d' },
];
export const POOL_COLORS = [0x2fd2ff, 0xff4fd8, 0x7cff6b, 0xffb020, 0x8a6bff, 0xff3d5a];
export const POOL_COLOR_NAMES = ['Aqua', 'Pink', 'Lime', 'Gold', 'Violet', 'Ruby'];

let T, S, HQ;
const MC = {}, GC = {};
export function mat(c, o = {}) {
  const k = c + JSON.stringify(o);
  return MC[k] || (MC[k] = new T.MeshStandardMaterial({ color: c, roughness: o.r ?? 0.55, metalness: o.m ?? 0.02, emissive: o.e ?? 0x000000, emissiveIntensity: o.ei ?? 1, transparent: !!o.op, opacity: o.op ?? 1, side: o.ds ? T.DoubleSide : T.FrontSide, map: o.map || null, vertexColors: !!o.vc, flatShading: !!o.flat }));
}
const g = (k, f) => GC[k] || (GC[k] = f());
const rb = (w, h, d, r = 0.1) => g(`rb${w},${h},${d},${r}`, () => new T.RoundedBoxGeometry(w, h, d, 2, Math.min(r, Math.min(w, h, d) / 2 - 0.01)));
const bx = (w, h, d) => g(`b${w},${h},${d}`, () => new T.BoxGeometry(w, h, d));
const cy = (a, b, h, n = 16) => g(`c${a},${b},${h},${n}`, () => new T.CylinderGeometry(a, b, h, n));
const sp = (r, a = 16, b = 12) => g(`s${r},${a},${b}`, () => new T.SphereGeometry(r, a, b));
function add(geo, m, x, y, z, p, rot) { const o = new T.Mesh(geo, m); o.position.set(x, y, z); if (rot) o.rotation.set(rot[0] || 0, rot[1] || 0, rot[2] || 0); (p || S).add(o); return o; }
function shadow(o, cast = true) { if (!HQ) return o; o.traverse(m => { if (m.isMesh) { m.castShadow = cast; m.receiveShadow = true; } }); return o; }
function canvasTex(w, h, draw, rep) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; if (rep) { t.wrapS = t.wrapT = 1000; t.repeat.set(rep[0], rep[1]); } return t; }
function rnd(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }

// ---------- textures ----------
function marbleTex(rep) {
  return canvasTex(256, 256, (x, w, h) => {
    const r = rnd(7); x.fillStyle = '#f4f1ea'; x.fillRect(0, 0, w, h);
    for (let i = 0; i < 14; i++) { x.strokeStyle = `rgba(150,150,165,${0.12 + r() * 0.22})`; x.lineWidth = 0.6 + r() * 1.6; x.beginPath(); let px = r() * w, py = r() * h; x.moveTo(px, py); for (let k = 0; k < 5; k++) { const nx = px + (r() - 0.3) * 90, ny = py + (r() - 0.5) * 90; x.quadraticCurveTo(px + (r() - 0.5) * 60, py + (r() - 0.5) * 60, nx, ny); px = nx; py = ny; } x.stroke(); }
    x.fillStyle = 'rgba(210,190,140,.25)'; for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) if ((i + j) % 2) x.fillRect(i * 128, j * 128, 128, 128);
    x.strokeStyle = 'rgba(120,110,100,.45)'; x.lineWidth = 2; x.strokeRect(1, 1, 127, 127); x.strokeRect(129, 1, 126, 127); x.strokeRect(1, 129, 127, 126); x.strokeRect(129, 129, 126, 126);
  }, rep);
}
function tileTex(rep, base = '#3ec6f0') {
  return canvasTex(128, 128, (x, w, h) => {
    const r = rnd(3); for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) { const c = new T.Color(base).offsetHSL((r() - 0.5) * 0.03, 0, (r() - 0.5) * 0.12); x.fillStyle = '#' + c.getHexString(); x.fillRect(i * 16, j * 16, 16, 16); }
    x.strokeStyle = 'rgba(255,255,255,.55)'; x.lineWidth = 1.5; for (let i = 0; i <= 8; i++) { x.beginPath(); x.moveTo(i * 16, 0); x.lineTo(i * 16, h); x.moveTo(0, i * 16); x.lineTo(w, i * 16); x.stroke(); }
  }, rep);
}
export function causticTex(rep) {
  return canvasTex(256, 256, (x, w, h) => {
    x.fillStyle = '#000'; x.fillRect(0, 0, w, h); const r = rnd(11);
    x.strokeStyle = 'rgba(255,255,255,.75)'; x.lineCap = 'round';
    for (let i = 0; i < 60; i++) { const cx = r() * w, cy = r() * h, rr = 10 + r() * 22; x.lineWidth = 1 + r() * 2.5; x.beginPath(); for (let a = 0; a <= 6.3; a += 0.5) { const q = rr * (0.7 + 0.3 * Math.sin(a * 3 + i)); const px = cx + Math.cos(a) * q, py = cy + Math.sin(a) * q; a ? x.lineTo(px, py) : x.moveTo(px, py); } x.stroke(); }
  }, rep);
}
function stripeTex(cols, n = 8, vertical) { return canvasTex(64, 64, (x, w, h) => { for (let i = 0; i < n; i++) { x.fillStyle = cols[i % cols.length]; vertical ? x.fillRect(0, i * h / n, w, h / n + 1) : x.fillRect(i * w / n, 0, w / n + 1, h); } }); }
export function labelTex(text, bg = 'rgba(10,14,30,.78)', fg = '#fff', w = 256, h = 64, font = 30) {
  return canvasTex(w, h, (x) => { x.fillStyle = bg; x.beginPath(); x.roundRect(4, 4, w - 8, h - 8, 14); x.fill(); x.fillStyle = fg; x.font = `900 ${font}px system-ui,sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(text, w / 2, h / 2 + 2, w - 20); });
}
export function skyTexture(top, mid, low, stars) {
  return canvasTex(8, 256, (x, w, h) => { const gr = x.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, top); gr.addColorStop(0.6, mid); gr.addColorStop(1, low); x.fillStyle = gr; x.fillRect(0, 0, w, h); });
}

// ---------- slides ----------
function catmull(pts, n) { // centripetal-ish uniform Catmull-Rom through pts → dense polyline
  const out = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(pts.length - 1, i + 2)];
    for (let k = 0; k < n; k++) { const t = k / n, t2 = t * t, t3 = t2 * t; const f = j => 0.5 * ((2 * p1[j]) + (-p0[j] + p2[j]) * t + (2 * p0[j] - 5 * p1[j] + 4 * p2[j] - p3[j]) * t2 + (-p0[j] + 3 * p1[j] - 3 * p2[j] + p3[j]) * t3); out.push(new T.Vector3(f(0), f(1), f(2))); }
  }
  out.push(new T.Vector3(...pts[pts.length - 1])); return out;
}
export const SLIDE_DEFS = [
  { name: 'Twister', tower: [-34, 20], top: 11, cols: ['#ff4f9a', '#ffd23f'], pts: null },
  { name: 'Comet', tower: [0, 31], top: 9.5, cols: ['#21d4c4', '#ffffff'], pts: [[0, 9.6, 28.2], [5.5, 8.2, 25], [6.5, 6.6, 20.5], [2, 5, 18], [-5, 3.6, 18.4], [-7, 2.2, 15.6], [-3.5, 0.9, 14], [-1, 0.15, 11.6]] },
  { name: 'Rainbow', tower: [36, 20], top: 10.5, cols: ['#ff3d3d', '#ff9100', '#ffea00', '#3fd65a', '#2979ff', '#b14dff'], pts: [[36, 10.6, 16.6], [31.5, 9.2, 13], [36.5, 7.6, 8.5], [32, 6, 4], [36.5, 4.4, 0], [31, 2.8, -3.5], [25.5, 1.4, -5.5], [20.6, 0.15, -5]] },
];
(() => { // the Twister spirals around its tower then runs into the pool's west end
  const c = SLIDE_DEFS[0].tower, p = []; const turns = 1.6, n = 14;
  for (let i = 0; i <= n; i++) { const a = -Math.PI / 2 + i / n * turns * Math.PI * 2; p.push([c[0] + Math.cos(a) * 5.2, 11.1 - i / n * 7.6, c[1] + Math.sin(a) * 5.2]); }
  p.push([-27, 2.4, 14], [-23.6, 1.0, 10.2], [-20.6, 0.15, 7.6]); SLIDE_DEFS[0].pts = p;
})();
function buildSlide(def, i) {
  const pts = catmull(def.pts, 10), N = pts.length, R = 1.15, SEGS = 12;
  const len = [0]; for (let k = 1; k < N; k++) len.push(len[k - 1] + pts[k].distanceTo(pts[k - 1]));
  const tan = pts.map((p, k) => pts[Math.min(N - 1, k + 1)].clone().sub(pts[Math.max(0, k - 1)]).normalize());
  const up0 = new T.Vector3(0, 1, 0), side = [], upn = [];
  for (let k = 0; k < N; k++) { const s = new T.Vector3().crossVectors(tan[k], up0).normalize(); side.push(s); upn.push(new T.Vector3().crossVectors(s, tan[k]).normalize()); }
  const pos = [], col = [], idx = [], wpos = [], wuv = [], widx = [], cs = def.cols.map(c => new T.Color(c));
  for (let k = 0; k < N; k++) {
    const stripe = cs[Math.floor(len[k] / 2.2) % cs.length];
    for (let j = 0; j <= SEGS; j++) { const th = Math.PI + j / SEGS * Math.PI, p = pts[k].clone().addScaledVector(side[k], Math.cos(th) * R).addScaledVector(upn[k], Math.sin(th) * R); pos.push(p.x, p.y, p.z); const lip = j < 2 || j > SEGS - 2; const cc = lip ? new T.Color(0xffffff) : stripe; col.push(cc.r, cc.g, cc.b); }
    for (const s of [-0.55, 0.55]) { const p = pts[k].clone().addScaledVector(side[k], s).addScaledVector(upn[k], -R * 0.86 + 0.06); wpos.push(p.x, p.y, p.z); wuv.push(s > 0 ? 1 : 0, len[k] / 3); }
    if (k < N - 1) { for (let j = 0; j < SEGS; j++) { const a = k * (SEGS + 1) + j, b = a + SEGS + 1; idx.push(a, b, a + 1, b, b + 1, a + 1); } const a = k * 2; widx.push(a, a + 2, a + 1, a + 2, a + 3, a + 1); }
  }
  const geo = new T.BufferGeometry(); geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); geo.setAttribute('color', new T.Float32BufferAttribute(col, 3)); geo.setIndex(idx); geo.computeVertexNormals();
  const m = add(geo, new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.25, metalness: 0.05, side: T.DoubleSide }), 0, 0, 0); shadow(m);
  const wg = new T.BufferGeometry(); wg.setAttribute('position', new T.Float32BufferAttribute(wpos, 3)); wg.setAttribute('uv', new T.Float32BufferAttribute(wuv, 2)); wg.setIndex(widx); wg.computeVertexNormals();
  const wt = canvasTex(32, 64, (x, w, h) => { x.fillStyle = '#7fe3ff'; x.fillRect(0, 0, w, h); x.fillStyle = 'rgba(255,255,255,.8)'; for (let k = 0; k < 6; k++) x.fillRect(4 + (k * 11) % 24, k * 11, 3, 8); }); wt.wrapS = wt.wrapT = 1000;
  const wm = add(wg, new T.MeshBasicMaterial({ map: wt, transparent: true, opacity: 0.7, side: T.DoubleSide, depthWrite: false }), 0, 0, 0);
  // supports
  const pm = mat(0xe8e8f0, { m: 0.5, r: 0.3 });
  for (let k = 6; k < N - 3; k += 9) { const p = pts[k]; const h = p.y - R; if (h < 1.2) continue; const d = Math.hypot(p.x - def.tower[0], p.z - def.tower[1]); if (d < 2.6) continue; add(cy(0.18, 0.22, h, 8), pm, p.x, h / 2, p.z); }
  // tower
  const tw = new T.Group(); tw.position.set(def.tower[0], 0, def.tower[1]); S.add(tw); const H = def.top, c0 = new T.Color(def.cols[0]).getHex();
  for (const [sx, sz] of [[-1.6, -1.6], [1.6, -1.6], [-1.6, 1.6], [1.6, 1.6]]) add(cy(0.22, 0.26, H + 2.6, 10), pm, sx, (H + 2.6) / 2, sz, tw);
  add(rb(4, 0.4, 4, 0.12), mat(0xffffff), 0, H - 0.2, 0, tw);
  for (let y = 1.5; y < H; y += 2.6) add(rb(3.4, 0.14, 3.4, 0.05), mat(c0), 0, y, 0, tw).material = mat(c0, { op: 0.55 });
  const roof = add(g('roofc', () => new T.ConeGeometry(3.2, 2, 4)), mat(c0, { r: 0.4 }), 0, H + 3.4, 0, tw); roof.rotation.y = Math.PI / 4;
  add(cy(0.05, 0.05, 2, 6), mat(0xffffff), 0, H + 5.2, 0, tw); const flag = add(bx(1.2, 0.7, 0.04), mat(new T.Color(def.cols[1 % def.cols.length]).getHex(), { ds: true }), 0.6, H + 5.8, 0, tw);
  // ladder on the side facing the pool center
  const lad = new T.Group(); const ang = Math.atan2(-def.tower[0], -def.tower[1]); lad.rotation.y = ang; tw.add(lad);
  for (const sx of [-0.6, 0.6]) add(cy(0.08, 0.08, H, 6), mat(0xb0bec5, { m: 0.6, r: 0.3 }), sx, H / 2, 2.1, lad);
  for (let y = 0.6; y < H; y += 0.7) add(cy(0.05, 0.05, 1.2, 6), mat(0xb0bec5, { m: 0.6, r: 0.3 }), 0, y, 2.1, lad, [0, 0, Math.PI / 2]);
  const sign = new T.Mesh(g('signp', () => new T.PlaneGeometry(3.4, 0.85)), new T.MeshBasicMaterial({ map: labelTex(def.name.toUpperCase(), def.cols[0], '#fff'), transparent: true })); sign.position.set(0, 3.2, 2.3); lad.add(sign);
  shadow(tw); flag.userData.dyn = true;
  const base = [def.tower[0] + Math.sin(ang) * 3.2, def.tower[1] + Math.cos(ang) * 3.2];
  return { def, i, pts, tan, upn, side, len, total: len[N - 1], R, base, water: wt, flag,
    at(s) { // position + frame at arclength s
      let lo = 0, hi = N - 1; while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (len[mid] > s) hi = mid; else lo = mid; }
      const f = Math.min(1, Math.max(0, (s - len[lo]) / Math.max(1e-6, len[hi] - len[lo])));
      return { p: pts[lo].clone().lerp(pts[hi], f), t: tan[lo].clone().lerp(tan[hi], f).normalize(), u: upn[lo].clone().lerp(upn[hi], f).normalize() };
    } };
}

// ---------- floaties (original designs) ----------
export const FLOATIE_DEFS = [
  { kind: 'ring', name: 'Candy Ring', r: 1.5, seat: 0.55, pose: 'sit', at: [-8, -5] },
  { kind: 'donut', name: 'Sprinkle Donut', r: 1.5, seat: 0.55, pose: 'sit', at: [6, 4] },
  { kind: 'bird', name: 'Lulu the Sky Bird', r: 1.8, seat: 0.9, pose: 'sit', at: [-3, 7] },
  { kind: 'raft', name: 'Lazy Raft', r: 1.9, seat: 0.5, pose: 'recline', at: [12, -6] },
  { kind: 'duck', name: 'Big Duck', r: 1.7, seat: 1.05, pose: 'sit', at: [-14, 4] },
  { kind: 'pizza', name: 'Pizza Slice', r: 1.8, seat: 0.45, pose: 'recline', at: [15, 6] },
  { kind: 'raft2', name: 'Lime Raft', r: 1.9, seat: 0.5, pose: 'recline', at: [0, -8] },
];
function eye(p, x, y, z, s = 1) { add(sp(0.16 * s, 10, 8), mat(0x15151c, { r: 0.2 }), x, y, z, p); add(sp(0.05 * s, 6, 4), mat(0xffffff), x + 0.04 * s, y + 0.06 * s, z + 0.12 * s, p); }
export function buildFloatie(def) {
  const gp = new T.Group(), k = def.kind;
  if (k === 'ring' || k === 'donut') {
    const n = 8, cA = k === 'ring' ? 0xff4f9a : 0x8d5a3c, cB = k === 'ring' ? 0xffffff : 0xffb3d9;
    for (let i = 0; i < n; i++) { const tor = add(g('tor' + n, () => new T.TorusGeometry(1.15, 0.48, 10, 6, Math.PI * 2 / n + 0.01)), mat(k === 'ring' ? (i % 2 ? cA : cB) : cA, { r: 0.3 }), 0, 0, 0, gp); tor.rotation.set(Math.PI / 2, 0, i / n * Math.PI * 2); }
    if (k === 'donut') { const ic = add(g('icing', () => new T.TorusGeometry(1.15, 0.36, 8, 24)), mat(cB, { r: 0.35 }), 0, 0.18, 0, gp); ic.rotation.x = Math.PI / 2; ic.scale.z = 0.7;
      const r = rnd(5), SC = [0xffea00, 0x21d4c4, 0xffffff, 0x7c4dff, 0x3fd65a]; for (let i = 0; i < 26; i++) { const a = r() * 6.28, rr = 0.85 + r() * 0.6; const s = add(bx(0.24, 0.06, 0.06), mat(SC[i % 5]), Math.cos(a) * rr, 0.48, Math.sin(a) * rr, gp); s.rotation.y = r() * 3; } }
    else for (let i = 0; i < 2; i++) add(cy(0.12, 0.12, 0.2, 8), mat(0xffd23f), Math.cos(i * 3.14) * 1.15, 0.5, Math.sin(i * 3.14) * 1.15, gp);
  } else if (k === 'raft' || k === 'raft2') {
    const c = k === 'raft' ? 0x2979ff : 0x7cdb3a;
    for (let i = 0; i < 4; i++) { const t = add(cy(0.36, 0.36, 3.6, 12), mat(i % 2 ? 0xffffff : c, { r: 0.3 }), 0, 0.05, -0.95 + i * 0.63, gp); t.rotation.z = Math.PI / 2; }
    add(rb(1.0, 0.36, 2.3, 0.16), mat(c, { r: 0.3 }), -1.45, 0.4, 0, gp);
  } else if (k === 'bird') {
    const body = add(sp(1, 18, 12), mat(0xd9c6ff, { r: 0.35 }), 0, 0.35, -0.2, gp); body.scale.set(1.35, 0.7, 1.8);
    for (const s of [-1, 1]) { const w = add(sp(0.8, 12, 8), mat(0xffffff, { r: 0.35 }), s * 1.25, 0.6, -0.4, gp); w.scale.set(0.35, 0.5, 1.1); w.rotation.z = s * 0.5; }
    let px = 0, py = 0.9, pz = 1.4; for (let i = 0; i < 6; i++) { add(sp(0.32 - i * 0.015, 10, 8), mat(0xd9c6ff, { r: 0.35 }), px, py, pz, gp); py += 0.36; pz += i < 3 ? 0.12 : -0.02; }
    const hx = 0, hy = py + 0.15, hz = pz + 0.15; add(sp(0.5, 14, 10), mat(0xd9c6ff, { r: 0.35 }), hx, hy, hz, gp);
    const bk = add(g('beak', () => new T.ConeGeometry(0.18, 0.6, 8)), mat(0xff9100), hx, hy - 0.08, hz + 0.65, gp); bk.rotation.x = Math.PI / 2;
    eye(gp, -0.22, hy + 0.14, hz + 0.38); eye(gp, 0.22, hy + 0.14, hz + 0.38);
    for (let i = 0; i < 3; i++) { const cr = add(sp(0.12, 8, 6), mat(0xffd23f, { e: 0x664400, ei: 0.3 }), (i - 1) * 0.15, hy + 0.55, hz - 0.05, gp); cr.scale.y = 1.6; }
    const tail = add(g('tailc', () => new T.ConeGeometry(0.5, 1, 6)), mat(0xffffff), 0, 0.7, -2.1, gp); tail.rotation.x = -2.2;
  } else if (k === 'duck') {
    const body = add(sp(1, 18, 12), mat(0xffd23f, { r: 0.3 }), 0, 0.4, 0, gp); body.scale.set(1.3, 0.85, 1.7);
    const tail = add(sp(0.5, 10, 8), mat(0xffd23f, { r: 0.3 }), 0, 0.9, -1.55, gp); tail.scale.set(1, 1.2, 0.8);
    add(sp(0.78, 16, 12), mat(0xffd23f, { r: 0.3 }), 0, 1.75, 1.15, gp);
    const bk = add(sp(0.38, 12, 8), mat(0xff7a1a), 0, 1.62, 1.85, gp); bk.scale.set(1.2, 0.45, 1);
    eye(gp, -0.3, 1.95, 1.75, 1.2); eye(gp, 0.3, 1.95, 1.75, 1.2);
    for (const s of [-1, 1]) { const w = add(sp(0.6, 10, 8), mat(0xffc400, { r: 0.3 }), s * 1.2, 0.65, -0.1, gp); w.scale.set(0.3, 0.55, 1); }
  } else if (k === 'pizza') {
    const wedge = add(g('pz', () => new T.CylinderGeometry(3, 3, 0.4, 10, 1, false, -0.42, 0.84)), mat(0xffc93c, { r: 0.6 }), 0, 0.1, -1.4, gp);
    const crust = add(g('crust', () => new T.TorusGeometry(3, 0.32, 8, 10, 0.84)), mat(0xd08b3a, { r: 0.7 }), 0, 0.25, -1.4, gp); crust.rotation.set(Math.PI / 2, 0, -Math.PI / 2 - 0.42);
    for (const [px, pz] of [[0, 0.6], [-0.5, -0.4], [0.55, -0.5], [0, -1.1], [-0.25, 0.1]]) add(cy(0.3, 0.3, 0.08, 14), mat(0xd7263d, { r: 0.5 }), px, 0.33, pz, gp);
    for (const [px, pz] of [[0.35, 0.25], [-0.45, 0.6], [0.1, -0.6]]) add(bx(0.18, 0.06, 0.32), mat(0x2e7d32), px, 0.33, pz, gp);
  }
  gp.traverse(m => { if (m.isMesh) m.castShadow = HQ; });
  return gp;
}

// ---------- palms, loungers, lamps ----------
function palm(x, z, s = 1, lean = 0) {
  const p = new T.Group(); p.position.set(x, 0, z); p.scale.setScalar(s); p.rotation.y = lean; S.add(p);
  const tm = mat(0x9c6b3e, { r: 0.8 }), tr = mat(0x7a5230, { r: 0.8 });
  let px = 0, py = 0; for (let i = 0; i < 7; i++) { add(cy(0.36 - i * 0.025, 0.4 - i * 0.025, 1.3, 9), i % 2 ? tm : tr, px, py + 0.65, 0, p, [0, 0, -0.06 * i]); px += 0.09 * i * 0.5; py += 1.25; }
  const top = new T.Group(); top.position.set(px, py, 0); top.userData.dyn = true; p.add(top);
  const lm = mat(0x2fae4f, { r: 0.6, ds: true }), lm2 = mat(0x3fcf5f, { r: 0.6, ds: true });
  for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; const piv = new T.Group(); piv.rotation.y = a; top.add(piv); const lf = add(g('leaf', () => { const ge = new T.SphereGeometry(1, 10, 6); ge.scale(0.5, 0.06, 2.4); ge.translate(0, 0, 2.2); return ge; }), i % 2 ? lm : lm2, 0, 0, 0, piv); lf.rotation.x = 0.45 + (i % 3) * 0.12; piv.userData.lf = lf; }
  for (let i = 0; i < 3; i++) add(sp(0.26, 10, 8), mat(0x5d3a1a, { r: 0.6 }), Math.cos(i * 2.1) * 0.35, -0.3, Math.sin(i * 2.1) * 0.35, top);
  shadow(p); return { p, top, ph: Math.random() * 6 };
}
function lounger(x, z, ry, c) {
  const l = new T.Group(); l.position.set(x, 0, z); l.rotation.y = ry; S.add(l);
  const fr = mat(0xffffff, { r: 0.35 }), cu = mat(c, { r: 0.6 });
  add(rb(1.5, 0.18, 2.6, 0.06), fr, 0, 0.55, -0.3, l); add(rb(1.3, 0.2, 2.4, 0.08), cu, 0, 0.72, -0.3, l);
  const back = add(rb(1.3, 0.2, 1.4, 0.08), cu, 0, 1.15, 1.25, l); back.rotation.x = -0.75;
  add(rb(0.9, 0.3, 0.4, 0.12), mat(0xffffff), 0, 1.65, 1.6, l).rotation.x = -0.75;
  for (const [sx, sz] of [[-0.62, -1.4], [0.62, -1.4], [-0.62, 0.8], [0.62, 0.8]]) add(cy(0.06, 0.06, 0.55, 6), fr, sx, 0.27, sz, l);
  shadow(l); l.userData.dyn = true; return { x, z, ry, l };
}
function umbrella(x, z, c) {
  const u = new T.Group(); u.position.set(x, 0, z); S.add(u);
  add(cy(0.07, 0.07, 4, 8), mat(0xffffff), 0, 2, 0, u);
  const tx = stripeTex(['#ffffff', c], 8); const top = add(g('umb', () => new T.ConeGeometry(2.4, 0.9, 16, 1, true)), new T.MeshStandardMaterial({ map: tx, roughness: 0.7, side: T.DoubleSide }), 0, 3.9, 0, u);
  add(sp(0.14), mat(0xffd23f), 0, 4.4, 0, u); add(cy(0.6, 0.7, 0.2, 14), mat(0x9e9e9e), 0, 0.1, 0, u); shadow(u);
}
function lamp(x, z) {
  const l = new T.Group(); l.position.set(x, 0, z); S.add(l);
  add(cy(0.12, 0.18, 3.8, 8), mat(0x2b2b35, { m: 0.6, r: 0.3 }), 0, 1.9, 0, l); add(cy(0.3, 0.38, 0.25, 10), mat(0x2b2b35, { m: 0.6 }), 0, 0.12, 0, l);
  const globe = add(sp(0.42, 14, 10), MC.globe || (MC.globe = new T.MeshStandardMaterial({ color: 0xfff6d8, emissive: 0xffe2a0, emissiveIntensity: 0.2, roughness: 0.2 })), 0, 4.1, 0, l);
  const glow = new T.Sprite(new T.SpriteMaterial({ map: glowTex(), color: 0xffd98a, transparent: true, opacity: 0, depthWrite: false, blending: T.AdditiveBlending })); glow.scale.set(3.2, 3.2, 1); glow.position.y = 4.1; l.add(glow);
  return { globe, glow };
}
let _glow; export function glowTex() { return _glow || (_glow = canvasTex(64, 64, (x) => { const gr = x.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.35, 'rgba(255,255,255,.35)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = gr; x.fillRect(0, 0, 64, 64); })); }

// ---------- mansion ----------
function mansion(W) {
  const wall = mat(0xf6ecd9, { r: 0.75 }), trim = mat(0xffffff, { r: 0.5 }), gold = mat(0xe0b44c, { r: 0.3, m: 0.6 }), roofM = mat(0x3b4a6b, { r: 0.6 });
  const box = (w, h, d, x, y, z, m = wall) => shadow(add(bx(w, h, d), m, x, y, z));
  box(52, 16, 19, 0, 8, -40.5); box(14, 11, 15, -33, 5.5, -40.5); box(14, 11, 15, 33, 5.5, -40.5);
  for (const [w, x, y] of [[53, 0, 5.4], [53, 0, 10.6], [53.6, 0, 16.2], [14.6, -33, 5.4], [14.6, 33, 5.4], [14.8, -33, 11.1], [14.8, 33, 11.1]]) box(w, 0.4, 0.9, x, y, x === 0 ? -31 : -33, trim);
  // roofs (triangular prisms)
  const PG = g('prism', () => { const ge = new T.CylinderGeometry(1, 1, 1, 3); ge.rotateZ(Math.PI / 2); ge.rotateX(-Math.PI / 2); return ge; });
  const prism = (len, h, d, x, by, z, m = roofM) => { const o = add(PG, m, x, by + 0.5 * h / 1.5, z); o.scale.set(len, h / 1.5, d / 1.732); shadow(o); return o; };
  prism(53, 5.5, 19.4, 0, 16.4, -40.5); prism(15, 4, 15.4, -33, 11.3, -40.5); prism(15, 4, 15.4, 33, 11.3, -40.5);
  for (const x of [-18, 18]) { box(2.2, 5, 2.2, x, 20.5, -44, mat(0xb85c3a, { r: 0.8 })); box(2.6, 0.5, 2.6, x, 23.1, -44, trim); }
  // windows (instanced glass + frames)
  const wins = [];
  for (const y of [7.8, 13.2]) for (let i = -5; i <= 5; i++) { if (y < 9 && Math.abs(i) < 2) continue; wins.push([i * 4.4, y, -31.02, 2.2, 3.2]); }
  for (const cx of [-33, 33]) for (const y of [2.6, 8.2]) for (const dx of [-4, 0, 4]) wins.push([cx + dx, y, -33.02, 2, 3]);
  const gm = new T.MeshStandardMaterial({ color: 0x24405e, emissive: 0xffc46b, emissiveIntensity: 0.05, roughness: 0.1, metalness: 0.4 });
  const fm = trim, glass = new T.InstancedMesh(g('win', () => new T.BoxGeometry(1, 1, 0.1)), gm, wins.length), frame = new T.InstancedMesh(g('winf', () => new T.BoxGeometry(1, 1, 0.12)), fm, wins.length * 2);
  const m4 = new T.Matrix4(), q = new T.Quaternion(), v = new T.Vector3(), sc = new T.Vector3();
  wins.forEach((w, i) => { m4.compose(v.set(w[0], w[1], w[2] + 0.04), q, sc.set(w[3], w[4], 1)); glass.setMatrixAt(i, m4);
    m4.compose(v.set(w[0], w[1] - w[4] / 2 - 0.15, w[2] + 0.2), q, sc.set(w[3] + 0.6, 0.3, 4)); frame.setMatrixAt(i * 2, m4);
    m4.compose(v.set(w[0], w[1] + w[4] / 2 + 0.2, w[2] + 0.15), q, sc.set(w[3] + 0.5, 0.4, 3)); frame.setMatrixAt(i * 2 + 1, m4); });
  S.add(glass, frame);
  // terrace + stairs + doors + columns + balcony
  box(32, 2.4, 6, 0, 1.2, -28, mat(0xece6da, { map: marbleTex([6, 1.2]), r: 0.4 }));
  for (let k = 0; k < 6; k++) box(16, 0.4 * (k + 1), 0.67, 0, 0.2 * (k + 1), -21.33 - k * 0.67, mat(0xf4f1ea, { r: 0.45 }));
  for (const sx of [-8.3, 8.3]) { box(0.6, 1.6, 4.4, sx, 0.8 + 0.6, -23, trim); add(sp(0.5, 14, 10), mat(0x8fd16b), sx, 2.8, -21.2); add(cy(0.4, 0.3, 0.6, 12), gold, sx, 2.25, -21.2); }
  for (let x = -15.5; x <= 15.5; x += 1) if (Math.abs(x) > 8.4) add(cy(0.12, 0.16, 1.1, 8), trim, x, 2.95, -25.2);
  box(15.6, 0.18, 0.4, -12.2, 3.55, -25.2, trim); box(15.6, 0.18, 0.4, 12.2, 3.55, -25.2, trim);
  const door = mat(0x6b3f2a, { r: 0.5 });
  box(5.6, 6.2, 0.4, 0, 2.4 + 3.1, -30.9, door); add(g('arch', () => new T.CylinderGeometry(2.8, 2.8, 0.4, 20, 1, false, -Math.PI / 2, Math.PI)), mat(0x24405e, { e: 0xffc46b, ei: 0.08, r: 0.1 }), 0, 8.5, -30.9).rotation.x = Math.PI / 2;
  box(0.2, 6.2, 0.5, 0, 5.5, -30.7, gold); for (const sx of [-1.2, 1.2]) add(sp(0.16), gold, sx, 5.4, -30.6);
  W.colliders = [];
  for (let i = 0; i < 6; i++) { const x = -10 + i * 4; const c = shadow(add(cy(0.65, 0.75, 8.6, 18), trim, x, 2.4 + 4.3, -25.9)); add(rb(1.8, 0.5, 1.8, 0.1), trim, x, 2.65, -25.9); add(rb(1.8, 0.5, 1.8, 0.1), gold, x, 10.9, -25.9); W.cols.push([x, -25.9, 0.95]); W.colliders.push(c); }
  box(26, 0.8, 6.4, 0, 11.5, -28.4, trim); // balcony slab
  for (let x = -12.6; x <= 12.6; x += 0.9) add(cy(0.12, 0.16, 1.2, 8), trim, x, 12.5, -25.4);
  box(26, 0.2, 0.4, 0, 13.15, -25.4, gold);
  prism(28, 3.6, 1.4, 0, 16.4, -31.2, trim);
  // crest above the pediment
  const crest = add(g('crest', () => new T.TorusGeometry(1.1, 0.2, 8, 20)), gold, 0, 17.6, -30.4); crest.userData.dyn = true; W.crest = crest;
  add(sp(0.55), gold, 0, 17.6, -30.4);
  // planters + flowers along the facade
  for (const x of [-22, -17, 17, 22]) { add(rb(3, 1, 1.4, 0.15), mat(0xd8c9ae), x, 0.5, -30.2); for (let k = 0; k < 4; k++) add(sp(0.35, 8, 6), mat([0xff4f9a, 0xffd23f, 0xff7a1a, 0xb14dff][k]), x - 1.1 + k * 0.75, 1.2, -30.2); }
  W.glass = gm; W.doorGlass = MC;
}

// ---------- the build ----------
export function buildWorld(G) {
  T = G.T; S = G.scene; HQ = G.hq;
  const W = { cols: [], solids: [], palms: [], lamps: [], loungers: [], slides: [], floaties: [], kioskBtns: [], jets: [], boardMesh: [] };
  // ground: lawn + marble deck
  const lawnM = mat(0x5cc85a, { r: 0.95 }); // lawn around (not under) the deck so the pool basin stays visible
  for (const [x0, x1, z0, z1] of [[-200, 200, -200, -31], [-200, 200, 46, 200], [-200, -56, -31, 46], [56, 200, -31, 46]]) { const l = add(new T.PlaneGeometry(x1 - x0, z1 - z0), lawnM, (x0 + x1) / 2, -0.05, (z0 + z1) / 2); l.rotation.x = -Math.PI / 2; l.receiveShadow = HQ; }
  const mt = marbleTex([24, 16]);
  const deckM = new T.MeshStandardMaterial({ map: mt, roughness: 0.35, metalness: 0.05 });
  // deck = 4 planes around the pool hole
  const D = { x0: -56, x1: 56, z0: -31, z1: 46 };
  const plane = (x0, x1, z0, z1, y = 0) => { const p = new T.Mesh(new T.PlaneGeometry(x1 - x0, z1 - z0), deckM); p.rotation.x = -Math.PI / 2; p.position.set((x0 + x1) / 2, y, (z0 + z1) / 2); p.receiveShadow = HQ; S.add(p); return p; };
  plane(D.x0, D.x1, D.z0, POOL.z0); plane(D.x0, D.x1, POOL.z1, D.z1); plane(D.x0, POOL.x0, POOL.z0, POOL.z1); plane(POOL.x1, D.x1, POOL.z0, POOL.z1);
  // hedges + outer wall
  const hedge = mat(0x2f8f3f, { r: 0.9 });
  for (const [w, d, x, z] of [[114, 1.6, 0, 46.8], [1.6, 78, -56.8, 8], [1.6, 78, 56.8, 8]]) shadow(add(rb(w, 1.8, d, 0.6), hedge, x, 0.9, z));
  // pool basin
  const pw = POOL.x1 - POOL.x0, pd = POOL.z1 - POOL.z0, depth = POOL.floor;
  const tiles = new T.MeshStandardMaterial({ map: tileTex([pw / 2, pd / 2]), roughness: 0.3 });
  const floor = new T.Mesh(new T.PlaneGeometry(pw, pd), tiles); floor.rotation.x = -Math.PI / 2; floor.position.y = depth; S.add(floor);
  const wallT = new T.MeshStandardMaterial({ map: tileTex([pw / 2, 2], '#2fb4e6'), roughness: 0.3 }), wallT2 = new T.MeshStandardMaterial({ map: tileTex([pd / 2, 2], '#2fb4e6'), roughness: 0.3 });
  for (const [w, x, z, ry, m] of [[pw, 0, POOL.z0, 0, wallT], [pw, 0, POOL.z1, Math.PI, wallT], [pd, POOL.x0, 0, Math.PI / 2, wallT2], [pd, POOL.x1, 0, -Math.PI / 2, wallT2]]) { const p = new T.Mesh(new T.PlaneGeometry(w, -depth), m); p.position.set(x, depth / 2, z); p.rotation.y = ry; S.add(p); }
  // floor mosaic: a big sun-star + lane stripes
  const mos = canvasTex(256, 256, (x) => { x.translate(128, 128); for (let i = 0; i < 16; i++) { x.fillStyle = i % 2 ? '#ffd23f' : '#ff7a1a'; x.beginPath(); x.moveTo(0, 0); x.lineTo(Math.cos(i / 16 * 6.283) * 120, Math.sin(i / 16 * 6.283) * 120); x.lineTo(Math.cos((i + 0.5) / 16 * 6.283) * 60, Math.sin((i + 0.5) / 16 * 6.283) * 60); x.fill(); } x.fillStyle = '#fff'; x.beginPath(); x.arc(0, 0, 34, 0, 7); x.fill(); x.fillStyle = '#21d4c4'; x.beginPath(); x.arc(0, 0, 24, 0, 7); x.fill(); });
  const mm = new T.Mesh(new T.PlaneGeometry(12, 12), new T.MeshStandardMaterial({ map: mos, transparent: true, roughness: 0.3 })); mm.rotation.x = -Math.PI / 2; mm.position.set(0, depth + 0.02, 0); S.add(mm);
  for (const z of [-8, 8]) { const st = new T.Mesh(new T.PlaneGeometry(pw - 6, 0.6), mat(0x13508a)); st.rotation.x = -Math.PI / 2; st.position.set(0, depth + 0.02, z); S.add(st); }
  // caustics on the pool floor (scrolls; additive)
  const ct = causticTex([5, 3]); const caus = new T.Mesh(new T.PlaneGeometry(pw, pd), new T.MeshBasicMaterial({ map: ct, transparent: true, opacity: 0.32, blending: T.AdditiveBlending, depthWrite: false, color: 0xbff4ff })); caus.rotation.x = -Math.PI / 2; caus.position.y = depth + 0.05; S.add(caus); W.caustic = ct; W.causticMat = caus.material;
  // coping
  const cop = mat(0xffffff, { r: 0.35 });
  for (const [w, d, x, z] of [[pw + 2.4, 1.2, 0, POOL.z0 - 0.6], [pw + 2.4, 1.2, 0, POOL.z1 + 0.6], [1.2, pd, POOL.x0 - 0.6, 0], [1.2, pd, POOL.x1 + 0.6, 0]]) shadow(add(rb(w, 0.24, d, 0.08), cop, x, 0.06, z), false);
  // pool lights (small glowing lenses on the walls)
  W.poolLights = new T.MeshBasicMaterial({ color: POOL_COLORS[0] });
  for (let i = 0; i < 8; i++) { const x = POOL.x0 + 3 + i * (pw - 6) / 7; for (const z of [POOL.z0 + 0.03, POOL.z1 - 0.03]) add(g('pl', () => new T.CircleGeometry(0.45, 14)), W.poolLights, x, -2.2, z, null, [0, z > 0 ? Math.PI : 0, 0]); }
  for (const z of [-7, 0, 7]) for (const x of [POOL.x0 + 0.03, POOL.x1 - 0.03]) add(g('pl', () => new T.CircleGeometry(0.45, 14)), W.poolLights, x, -2.2, z, null, [0, x < 0 ? Math.PI / 2 : -Math.PI / 2, 0]);
  // pool steps + chrome ladders
  for (let k = 0; k < 4; k++) add(bx(5, 0.6, 0.9), tiles, 15, -0.75 - k * 0.6, POOL.z1 - 0.45 - k * 0.9);
  for (const [x, z, ry] of [[-10, POOL.z0, 0], [8, POOL.z0, 0]]) { const l = new T.Group(); l.position.set(x, 0, z); l.rotation.y = ry; S.add(l); const cm = mat(0xdfe6ee, { m: 0.9, r: 0.15 }); for (const sx of [-0.5, 0.5]) { add(cy(0.07, 0.07, 3.6, 8), cm, sx, -1.4, 0.15, l); const t = add(g('lt', () => new T.TorusGeometry(0.5, 0.07, 6, 12, Math.PI)), cm, sx, 0.4, -0.35, l); t.rotation.y = Math.PI / 2; } for (let y = -0.5; y > -3; y -= 0.7) add(bx(1, 0.08, 0.3), cm, 0, y, 0.2, l); }

  // water surface (displaced plane)
  const segX = HQ ? 66 : 34, segZ = HQ ? 40 : 20;
  const wg = new T.PlaneGeometry(pw, pd, segX, segZ); wg.rotateX(-Math.PI / 2);
  const wmat = new T.MeshStandardMaterial({ color: 0x46d2ff, transparent: true, opacity: 0.72, roughness: 0.08, metalness: 0.15, emissive: POOL_COLORS[0], emissiveIntensity: 0.12, map: causticTex([4, 2.5]), depthWrite: false });
  const water = new T.Mesh(wg, wmat); water.userData.dyn = true; water.position.y = POOL.wy; water.renderOrder = 2; S.add(water);
  W.water = water; W.waterMat = wmat; W.waterBase = Float32Array.from(wg.attributes.position.array);
  // hot tub
  const tub = new T.Group(); tub.position.set(TUB.x, 0, TUB.z); S.add(tub);
  const stone = mat(0xcfc2a8, { r: 0.7 });
  add(new T.CylinderGeometry(TUB.rim, TUB.rim + 0.1, TUB.top, 28, 1, true), stone, 0, TUB.top / 2, 0, tub);
  add(new T.CylinderGeometry(TUB.r, TUB.r, TUB.top + 0.6, 28, 1, true), mat(0x2fb4e6, { ds: true, r: 0.3 }), 0, TUB.top / 2 - 0.3, 0, tub);
  const rim = add(new T.RingGeometry(TUB.r, TUB.rim, 28), mat(0xffffff, { r: 0.35 }), 0, TUB.top, 0, tub); rim.rotation.x = -Math.PI / 2;
  const tw = add(new T.CircleGeometry(TUB.r, 28), new T.MeshStandardMaterial({ color: 0x5fe8ff, emissive: 0x21d4c4, emissiveIntensity: 0.25, transparent: true, opacity: 0.8, roughness: 0.1, map: causticTex([1.5, 1.5]) }), 0, TUB.wy, 0, tub); tw.rotation.x = -Math.PI / 2; W.tubWater = tw; tw.userData.dyn = true;
  const sgn = new T.Mesh(new T.PlaneGeometry(3, 0.75), new T.MeshBasicMaterial({ map: labelTex('HOT TUB', '#21a4ff'), transparent: true })); sgn.position.set(0, 2.2, TUB.rim + 0.1); tub.add(sgn); add(cy(0.06, 0.06, 1.8, 6), mat(0xffffff), 0, 0.9, TUB.rim + 0.05, tub);
  shadow(tub);

  mansion(W);
  // slides
  SLIDE_DEFS.forEach((d, i) => W.slides.push(buildSlide(d, i)));
  W.slides.forEach(s => W.solids.push([s.def.tower[0], s.def.tower[1], 2.5]));
  // diving boards
  for (const b of BOARDS) {
    const st = new T.Group(); st.position.set(b.x0, 0, b.z); S.add(st);
    if (b.high) { // platform tower + ladder
      for (const [sx, sz] of [[-1.4, -1.2], [1.4, -1.2], [-1.4, 1.2], [1.4, 1.2]]) add(cy(0.14, 0.14, b.y, 8), mat(0xdfe6ee, { m: 0.8, r: 0.2 }), sx - 0.6, b.y / 2, sz, st);
      add(rb(3.4, 0.3, 3, 0.1), mat(0x1e88e5), -0.6, b.y - 0.15, 0, st);
      for (let y = 0.5; y < b.y; y += 0.6) add(bx(0.1, 0.08, 1.3), mat(0xdfe6ee, { m: 0.8 }), -2.35, y, 0, st);
      for (const sz of [-0.65, 0.65]) add(cy(0.07, 0.07, b.y + 1, 6), mat(0xdfe6ee, { m: 0.8 }), -2.35, (b.y + 1) / 2, sz, st);
      for (const sz of [-1.5, 1.5]) add(bx(3.4, 0.08, 0.08), mat(0xdfe6ee, { m: 0.8 }), -0.6, b.y + 1, sz, st);
      W.solids.push([b.x0 - 0.6, b.z, 1.9]);
    } else add(rb(1.6, b.y, 1.6, 0.1), mat(0x90a4ae), 0.2, b.y / 2, 0, st);
    const piv = new T.Group(); piv.position.set(1, b.y + 0.12, 0); piv.userData.dyn = true; st.add(piv);
    const len = b.x1 - b.x0 - 1; add(rb(len, 0.24, 1.5, 0.1), mat(0xffffff, { r: 0.35 }), len / 2, 0, 0, piv); add(bx(len - 0.4, 0.02, 1.2), mat(0x1e88e5, { r: 0.8 }), len / 2 + 0.1, 0.13, 0, piv);
    shadow(st); W.boardMesh.push({ b, piv, flex: 0, vel: 0 });
  }
  // loungers + umbrellas + towels along the south (+z) side, and by the hot tub
  const LC = [0x21d4c4, 0xff4f9a, 0xffd23f, 0x7c4dff, 0xff7a1a, 0x3fd65a];
  [-16, -11, -6, 6, 11, 21].forEach((x, i) => W.loungers.push(lounger(x, 18.5, Math.PI, LC[i])));
  [-13.5, 8.5].forEach((x, i) => umbrella(x, 19, ['#ff4f9a', '#21a4ff'][i]));
  [[42, -10, -Math.PI / 2], [42, -6, -Math.PI / 2], [-44, -14, Math.PI / 2], [-44, -9, Math.PI / 2]].forEach(([x, z, r], i) => W.loungers.push(lounger(x, z, r, LC[(i + 2) % 6])));
  umbrella(42, -13.5, '#3fd65a'); umbrella(-44, -11.5, '#ffd23f');
  // palms + lamps
  for (const [x, z, s] of [[-30, -22, 1.1], [30, -24, 1.05], [-48, -24, 1], [48, -22, 1.15], [-50, 6, 1.2], [50, 2, 1], [-46, 36, 1.1], [46, 34, 1.15], [-24, 34, 0.95], [22, 36, 1.05], [-14, 40, 1], [12, 41, 1.1], [26, 22, 0.9], [-26, 26, 0.9], [42, -30, 1]])
    { const p = palm(x, z, s, Math.random() * 6); W.palms.push(p); W.solids.push([x, z, 0.6 * s]); }
  for (const x of [-26, -12, 0, 12, 26]) for (const z of [-15.5, 15.5]) { if ((Math.abs(x) === 12 || x === 0) && z < 0) continue; W.lamps.push(lamp(x, z)); W.solids.push([x, z, 0.35]); }
  for (const z of [-6, 6]) { W.lamps.push(lamp(-30, z)); W.lamps.push(lamp(28, z)); }
  // fountain jets (seashell nozzles at the corners spraying arcs into the pool)
  for (const [x, z] of [[POOL.x0 + 0.6, POOL.z0 + 0.6], [POOL.x1 - 0.6, POOL.z0 + 0.6], [POOL.x0 + 0.6, POOL.z1 - 0.6], [POOL.x1 - 0.6, POOL.z1 - 0.6], [-11, POOL.z0 - 0.2], [11, POOL.z1 + 0.2]]) {
    const sh = add(g('shell', () => { const ge = new T.SphereGeometry(0.7, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2); ge.scale(1, 0.7, 1); return ge; }), mat(0xffc6d9, { r: 0.4 }), x, 0.2, z); shadow(sh);
    const tx = -x * 0.45, tz = -z * 0.45; W.jets.push({ x, y: 0.6, z, tx: x + (tx - x) * 0.25, tz: z + (tz - z) * 0.25 });
  }
  // tiered fountain on the deck (mirror of the kiosk)
  const tf = new T.Group(); tf.position.set(-KIOSK.x, 0, KIOSK.z); S.add(tf);
  add(cy(3.2, 3.4, 0.8, 28), stone, 0, 0.4, 0, tf); const fw = add(new T.CircleGeometry(2.9, 28), new T.MeshStandardMaterial({ color: 0x5fd8ff, emissive: 0x2196f3, emissiveIntensity: 0.2, roughness: 0.1 }), 0, 0.72, 0, tf); fw.rotation.x = -Math.PI / 2;
  add(cy(0.4, 0.5, 2.4, 12), stone, 0, 1.6, 0, tf); add(cy(1.7, 0.9, 0.4, 20), stone, 0, 2.9, 0, tf); add(cy(0.25, 0.35, 1.4, 10), stone, 0, 3.6, 0, tf); add(cy(0.9, 0.5, 0.3, 16), stone, 0, 4.3, 0, tf); add(sp(0.35), mat(0xe0b44c, { m: 0.6, r: 0.3 }), 0, 4.8, 0, tf);
  shadow(tf); W.tiered = { x: -KIOSK.x, z: KIOSK.z }; W.solids.push([-KIOSK.x, KIOSK.z, 3.5]);
  // control kiosk with 9 big buttons
  const k = new T.Group(); k.position.set(KIOSK.x, 0, KIOSK.z); S.add(k); W.kiosk = k;
  add(rb(6.4, 2.2, 1.8, 0.2), mat(0x1c2547, { r: 0.4, m: 0.3 }), 0, 1.1, 0, k);
  const top = new T.Group(); top.position.set(0, 2.35, 0.1); top.rotation.x = 0.55; k.add(top);
  add(rb(6.2, 0.3, 3.4, 0.12), mat(0x2b3566, { r: 0.35, m: 0.3 }), 0, 0, 0, top);
  BTN_DEFS.forEach((d, i) => { const c = i % 3, r = Math.floor(i / 3); const x = (c - 1) * 2, z = (r - 1) * 1.05;
    const base = add(cy(0.48, 0.52, 0.16, 18), mat(0x11162c), x, 0.2, z, top);
    const cap = new T.Mesh(cy(0.4, 0.42, 0.22, 18), new T.MeshStandardMaterial({ color: d.c, emissive: d.c, emissiveIntensity: 0.15, roughness: 0.3 })); cap.position.set(x, 0.33, z); cap.userData.dyn = true; top.add(cap);
    const lbl = new T.Mesh(g('btnl', () => new T.PlaneGeometry(1.8, 0.34)), new T.MeshBasicMaterial({ map: labelTex(d.label, 'rgba(0,0,0,0)', '#ffffff', 256, 48, 30), transparent: true })); lbl.rotation.x = -Math.PI / 2; lbl.position.set(x, 0.17, z + 0.46); top.add(lbl);
    cap.userData.btn = d.k; base.userData.btn = d.k; W.kioskBtns.push({ k: d.k, cap, base, push: 0 }); });
  const sg = new T.Mesh(new T.PlaneGeometry(6, 1.2), new T.MeshBasicMaterial({ map: labelTex('POOL CONTROLS', '#ff7a1a', '#fff', 512, 100, 58), transparent: true })); sg.position.set(0, 4.6, -0.6); k.add(sg);
  for (const sx of [-2.9, 2.9]) add(cy(0.1, 0.1, 2.4, 8), mat(0xdfe6ee, { m: 0.8 }), sx, 3.5, -0.6, k);
  shadow(k); W.solids.push([KIOSK.x - 2, KIOSK.z, 1.4], [KIOSK.x, KIOSK.z, 1.4], [KIOSK.x + 2, KIOSK.z, 1.4]);
  // confetti cannons
  W.cannons = [];
  for (const [x, z] of [[-20, -20], [20, -20], [-20, 21], [20, 21]]) { const c = new T.Group(); c.position.set(x, 0, z); S.add(c);
    add(cy(0.9, 1.1, 0.7, 14), mat(0x2b3566, { m: 0.4 }), 0, 0.35, 0, c); const barrel = add(cy(0.45, 0.6, 2.4, 14), mat(0xff4f9a, { r: 0.35 }), 0, 1.6, 0, c); barrel.rotation.x = z < 0 ? 0.35 : -0.35; barrel.userData.dyn = true;
    add(g('cr', () => new T.TorusGeometry(0.5, 0.1, 6, 16)), mat(0xffd23f, { m: 0.5, r: 0.3 }), 0, 1.0, 0, c).rotation.x = Math.PI / 2;
    shadow(c); W.cannons.push({ x, z, barrel, dz: z < 0 ? 1 : -1 }); W.solids.push([x, z, 1.1]); }
  // disco mirror ball on the balcony
  const ball = add(new T.IcosahedronGeometry(1.4, 1), new T.MeshStandardMaterial({ color: 0xdde6f0, metalness: 0.95, roughness: 0.15, flatShading: true }), 0, 16.2, -24.6); W.disco = ball; ball.userData.dyn = true;
  add(cy(0.04, 0.04, 2.2, 4), mat(0x888888), 0, 18, -24.6);
  // floaties
  FLOATIE_DEFS.forEach((d, i) => { const m = buildFloatie(d); m.userData.dyn = true; m.position.set(d.at[0], POOL.wy, d.at[1]); S.add(m); W.floaties.push({ ...d, i, m, x: d.at[0], z: d.at[1], vx: 0, vz: 0, h: Math.random() * 6, vh: 0, y: POOL.wy }); });
  // distant scenery
  const hillM = mat(0x47a84a, { r: 1 });
  for (let i = 0; i < 9; i++) { const a = i / 9 * Math.PI * 2; const h = add(sp(30, 16, 8), hillM, Math.cos(a) * 170, -14, Math.sin(a) * 170 + 10); h.scale.set(1.6, 0.8, 1); }
  mergeStatic(S);
  return W;
}

// bake every static mesh (per material) into one geometry — 900+ meshes → ~100 draw calls
export function mergeStatic(root) {
  root.updateMatrixWorld(true);
  const inv = new T.Matrix4().copy(root.matrixWorld).invert(), m4 = new T.Matrix4(), groups = new Map(), kill = [];
  const walk = o => { for (const c of o.children) {
    if (c.userData.dyn) { if (!c.isMesh) mergeStatic(c); continue; }
    if (c.isMesh && !c.isInstancedMesh && !c.children.length && !Array.isArray(c.material) && c.geometry.attributes.position) {
      let ge = c.geometry.index ? c.geometry.toNonIndexed() : c.geometry.clone(); if (!ge.attributes.normal) ge.computeVertexNormals();
      ge.applyMatrix4(m4.multiplyMatrices(inv, c.matrixWorld)); const k = c.material.uuid + (c.castShadow ? 'c' : '') + (c.renderOrder || '');
      if (!groups.has(k)) groups.set(k, { mat: c.material, cast: c.castShadow, recv: c.receiveShadow, ro: c.renderOrder, list: [] }); groups.get(k).list.push(ge); kill.push(c);
    } else walk(c); } };
  walk(root);
  if (kill.length < 2) return;
  for (const c of kill) c.parent.remove(c);
  for (const gr of groups.values()) {
    const hasUv = gr.list.some(x => x.attributes.uv), hasCol = gr.list.every(x => x.attributes.color);
    let n = 0; for (const x of gr.list) n += x.attributes.position.count;
    const P = new Float32Array(n * 3), N = new Float32Array(n * 3), U = hasUv ? new Float32Array(n * 2) : null, C = hasCol ? new Float32Array(n * 3) : null; let o = 0;
    for (const x of gr.list) { const c = x.attributes.position.count; P.set(x.attributes.position.array, o * 3); N.set(x.attributes.normal.array, o * 3); if (U && x.attributes.uv) U.set(x.attributes.uv.array, o * 2); if (C) C.set(x.attributes.color.array, o * 3); o += c; x.dispose(); }
    const geo = new T.BufferGeometry(); geo.setAttribute('position', new T.Float32BufferAttribute(P, 3)); geo.setAttribute('normal', new T.Float32BufferAttribute(N, 3)); if (U) geo.setAttribute('uv', new T.Float32BufferAttribute(U, 2)); if (C) geo.setAttribute('color', new T.Float32BufferAttribute(C, 3));
    geo.computeBoundingSphere(); const mesh = new T.Mesh(geo, gr.mat); mesh.castShadow = gr.cast; mesh.receiveShadow = gr.recv; mesh.renderOrder = gr.ro; root.add(mesh);
  }
}

// ground height under (x,z) for something currently at height y; null = open water (pool)
export function groundAt(x, z, y = 99) {
  for (const b of BOARDS) if (Math.abs(z - b.z) < 0.8 && x >= b.x0 && x <= b.x1 && y >= b.y - 0.35) return b.y + 0.12;
  if (x > BOARDS[1].x0 - 1.9 && x < BOARDS[1].x0 + 0.7 && Math.abs(z - BOARDS[1].z) < 1.5 && y >= BOARDS[1].y - 0.4) return BOARDS[1].y;
  if (x > POOL.x0 && x < POOL.x1 && z > POOL.z0 && z < POOL.z1) { if (x > 12.5 && x < 17.5 && z > POOL.z1 - 3.6) { const k = Math.min(4, Math.floor((POOL.z1 - z) / 0.9)); return -0.45 - k * 0.6; } return POOL.floor; }
  const dt = Math.hypot(x - TUB.x, z - TUB.z); if (dt < TUB.r) return -0.1; if (dt < TUB.rim) return TUB.top;
  if (x > -16 && x < 16 && z < -25) return 2.4;
  if (Math.abs(x) < 8 && z < -21 && z >= -25) return 2.4 * (-21 - z) / 4;
  return 0;
}
export const inPool = (x, z, m = 0) => x > POOL.x0 + m && x < POOL.x1 - m && z > POOL.z0 + m && z < POOL.z1 - m;
export const inTub = (x, z) => Math.hypot(x - TUB.x, z - TUB.z) < TUB.r;
