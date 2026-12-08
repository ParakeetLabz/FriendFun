// Lumen Path — world builder: procedural PBR textures, tile mesher, platforms, hazards, skies, parallax backdrops, weather.
// buildWorld(T, scene, lv, q, sim) -> { group, update(dt, t, sim, camX, camY, hero), lightning, wind, emit[] }
export const WSTYLE = [
  { name: 'meadow', fog: 0x8a5a7a, fogN: 30, fogF: 170, sky: [0x2b2a6b, 0xd36b6b, 0xffc27a], sun: 0xffb070, sunI: 2.2, hemi: [0xffd0b0, 0x40305a, 0.9], sunDir: [-0.55, 0.32, -0.75], exp: 1.05 },
  { name: 'caves', fog: 0x0b1a2a, fogN: 16, fogF: 70, sky: [0x020812, 0x0a2030, 0x153848], sun: 0x7fd8ff, sunI: 0.7, hemi: [0x6fb8ff, 0x1a1410, 0.55], sunDir: [0.3, 0.9, 0.3], exp: 1.2 },
  { name: 'storm', fog: 0x2a3048, fogN: 22, fogF: 120, sky: [0x0c0f20, 0x2e3556, 0x5a5f80], sun: 0xa8b8ff, sunI: 1.0, hemi: [0x9fb0e0, 0x1c1a28, 0.8], sunDir: [0.4, 0.8, 0.45], exp: 1.15 },
  { name: 'dawn', fog: 0xc0806a, fogN: 30, fogF: 160, sky: [0x3a3c8a, 0xff8a6a, 0xffe0a0], sun: 0xffd090, sunI: 2.4, hemi: [0xffe0c0, 0x503858, 1.0], sunDir: [0.5, 0.25, -0.8], exp: 1.05 },
];
const ZF = 0.62, ZB = -2.6;
// ---------- noise ----------
function hash(x, y, s) { let h = (x * 374761393 + y * 668265263 + s * 982451653) | 0; h = (h ^ (h >>> 13)) * 1274126177 | 0; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
function vnoise(x, y, per, s) { const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
  const m = a => ((a % per) + per) % per; const a = hash(m(ix), m(iy), s), b = hash(m(ix + 1), m(iy), s), c = hash(m(ix), m(iy + 1), s), d = hash(m(ix + 1), m(iy + 1), s);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v; }
export function fbm(x, y, per, oct, s = 1) { let f = 0, a = 0.5, n = 0; for (let o = 0; o < oct; o++) { f += a * vnoise(x, y, per, s + o * 17); n += a; x *= 2; y *= 2; per *= 2; a *= 0.5; } return f / n; }
export function n1(x, s = 3) { return vnoise(x, 0.5, 1e6, s); }
// ---------- texture generator: albedo + normal + roughness from a height field ----------
const texCache = {};
export function genTex(T, key, S, heightFn, colorFn, roughFn, nStr = 2.2) {
  if (texCache[key + S]) return texCache[key + S];
  const hgt = new Float32Array(S * S);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) hgt[y * S + x] = heightFn(x / S, y / S);
  const mk = () => { const c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d'); return [c, g, g.createImageData(S, S)]; };
  const [ca, ga, da] = mk(), [cn, gn, dn] = mk(), [cr, gr, dr] = mk();
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const i = y * S + x, h = hgt[i], o = i * 4;
    const col = colorFn(h, x / S, y / S); da.data[o] = col[0]; da.data[o + 1] = col[1]; da.data[o + 2] = col[2]; da.data[o + 3] = 255;
    const hx = hgt[y * S + (x + 1) % S] - hgt[y * S + (x - 1 + S) % S], hy = hgt[((y + 1) % S) * S + x] - hgt[((y - 1 + S) % S) * S + x];
    let nx = -hx * nStr * S / 64, ny = hy * nStr * S / 64, nz = 1; const l = Math.hypot(nx, ny, nz); dn.data[o] = (nx / l * 0.5 + 0.5) * 255; dn.data[o + 1] = (ny / l * 0.5 + 0.5) * 255; dn.data[o + 2] = (nz / l * 0.5 + 0.5) * 255; dn.data[o + 3] = 255;
    const r = roughFn(h) * 255; dr.data[o] = dr.data[o + 1] = dr.data[o + 2] = r; dr.data[o + 3] = 255; }
  ga.putImageData(da, 0, 0); gn.putImageData(dn, 0, 0); gr.putImageData(dr, 0, 0);
  const tx = (c, srgb) => { const t = new T.CanvasTexture(c); t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = 4; if (srgb) t.colorSpace = T.SRGBColorSpace; return t; };
  return (texCache[key + S] = { map: tx(ca, true), normalMap: tx(cn), roughnessMap: tx(cr) });
}
const mix = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
function cellular(u, v, n, s) { let d = 9; const x = u * n, y = v * n, ix = Math.floor(x), iy = Math.floor(y); for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const cx = ix + i, cy = iy + j, w = ((cx % n) + n) % n, z = ((cy % n) + n) % n; const px = cx + hash(w, z, s), py = cy + hash(w, z, s + 9); d = Math.min(d, Math.hypot(px - x, py - y)); } return d; }
function bricks(u, v, rows, cols) { const y = v * rows, r = Math.floor(y), x = u * cols + (r % 2) * 0.5, fx = x - Math.floor(x), fy = y - r; const e = Math.min(fx, 1 - fx, fy * 0.5, (1 - fy) * 0.5); return { e, id: hash(Math.floor(x) % cols, r, 5) }; }
export function rockTex(T, w, S) {
  if (w === 0) return genTex(T, 'soil', S, (u, v) => { const p = cellular(u, v, 7, 3); return fbm(u * 4, v * 4, 4, 5) * 0.6 + Math.max(0, 0.22 - p) * 1.6 + Math.sin(v * 30 + fbm(u * 3, v * 3, 3, 3) * 6) * 0.08; },
    (h, u, v) => { const band = 0.5 + 0.5 * Math.sin(v * 25 + fbm(u * 2, v * 2, 2, 3) * 5); let c = mix([44, 30, 30], [104, 74, 58], h * 0.85 + band * 0.15); if (h > 0.62) c = mix(c, [128, 120, 112], Math.min(1, (h - 0.62) * 2.2)); return c; }, h => 0.95 - h * 0.35);
  if (w === 1) return genTex(T, 'slate', S, (u, v) => { const r = 1 - Math.abs(fbm(u * 5, v * 5, 5, 4, 7) * 2 - 1); return fbm(u * 3, v * 6, 3, 5) * 0.6 + Math.pow(r, 6) * -0.35 + Math.max(0, 0.3 - cellular(u, v, 5, 4)) * 0.8; },
    (h, u, v) => { let c = mix([22, 30, 44], [78, 92, 112], h); const vein = Math.pow(1 - Math.abs(fbm(u * 4, v * 4, 4, 3, 11) * 2 - 1), 14); return mix(c, [60, 170, 190], vein * 0.8); }, h => 0.5 + h * 0.35);
  return genTex(T, w === 2 ? 'brick' : 'sand', S, (u, v) => { const b = bricks(u, v, 6, 3); return Math.min(1, b.e * 9) * 0.6 + fbm(u * 6, v * 6, 6, 4, 2) * 0.35 + b.id * 0.08; },
    (h, u, v) => { const b = bricks(u, v, 6, 3); const base = w === 2 ? mix([48, 46, 64], [96, 92, 116], b.id) : mix([150, 104, 70], [206, 160, 110], b.id); let c = mix(base.map(x => x * 0.55), base, Math.min(1, h * 1.4)); if (b.e < 0.04) c = c.map(x => x * 0.5); return c; }, h => w === 2 ? 0.35 + h * 0.3 : 0.8 - h * 0.2);
}
// ---------- tile mesher ----------
import { SOLID, BOUNCE, ONEWAY, SPK, SPKD, HAZ } from './lumenpath-phys.js?v=1';
function distField(lv) { const { W, H, grid } = lv, d = new Uint8Array(W * H).fill(255), q = [];
  const sol = (x, y) => x < 0 || x >= W || y < 0 ? true : y >= H ? true : (grid[y * W + x] === SOLID || grid[y * W + x] === BOUNCE);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (!sol(x, y)) { d[y * W + x] = 0; q.push(y * W + x); }
  for (let k = 0; k < q.length; k++) { const i = q[k], x = i % W, y = i / W | 0; for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue; const j = ny * W + nx; if (d[j] > d[i] + 1) { d[j] = d[i] + 1; q.push(j); } } }
  return d; }
function meshTiles(T, lv, world) {
  const { W, H, grid } = lv, pos = [], nor = [], uv = [], col = [], idx = [];
  const sol = (x, y) => x < 0 || x >= W ? true : y < 0 ? false : y >= H ? (world !== 0 && world !== 3) : (grid[y * W + x] === SOLID || grid[y * W + x] === BOUNCE);
  const df = distField(lv);
  const dAt = (x, y) => { let m = 9; for (const [a, b] of [[x, y], [x - 1, y], [x, y - 1], [x - 1, y - 1]]) if (a >= 0 && b >= 0 && a < W && b < H && sol(a, b)) m = Math.min(m, df[b * W + a]); return m === 9 ? 0 : m; };
  const jit = (x, y) => [(hash(x, y, 1) - 0.5) * 0.18, (hash(x, y, 2) - 0.5) * 0.18, (hash(x, y, 3) - 0.5) * 0.35];
  const exposedCorner = (x, y) => !(sol(x, y) && sol(x - 1, y) && sol(x, y - 1) && sol(x - 1, y - 1));
  const V = (x, y, z, n, u, v, shade) => { pos.push(x, y, z); nor.push(...n); uv.push(u, v); col.push(shade, shade, shade); return pos.length / 3 - 1; };
  const shadeOf = d => 0.28 + 0.72 * Math.max(0, 1 - (d - 1) / 3.2);
  const bottomTop = world === 0 ? 0 : 0;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (!sol(x, y)) continue;
    // front face with jittered corners (only exposed corners keep exact grid xy)
    const c = [[x, y], [x + 1, y], [x + 1, y + 1], [x, y + 1]].map(([a, b]) => { const j = jit(a, b), ex = exposedCorner(a, b); const sh = shadeOf(dAt(a, b));
      return V(a + (ex ? 0 : j[0]), b + (ex ? 0 : j[1]), ZF + j[2] * (ex ? 0.4 : 1) - (ex ? 0 : 0.05), [0, 0, 1], a * 0.5, b * 0.5, sh); });
    idx.push(c[0], c[1], c[2], c[0], c[2], c[3]);
    const side = (ax, ay, bx, by, n, isTop) => { // quad from front z to back z along edge a-b
      const ja = jit(ax, ay), jb = jit(bx, by);
      const za = ZF + ja[2] * 0.4, zb = ZF + jb[2] * 0.4;
      const s = isTop ? 1 : 0.75;
      const i0 = V(ax, ay, za, n, ax * 0.5, za * 0.5, s), i1 = V(bx, by, zb, n, bx * 0.5, zb * 0.5, s), i2 = V(bx, by, ZB, n, bx * 0.5, ZB * 0.5, s * 0.4), i3 = V(ax, ay, ZB, n, ax * 0.5, ZB * 0.5, s * 0.4);
      idx.push(i0, i2, i1, i0, i3, i2); };
    if (!sol(x, y + 1)) side(x + 1, y + 1, x, y + 1, [0, 1, 0], true);
    if (!sol(x, y - 1)) side(x, y, x + 1, y, [0, -1, 0]);
    if (!sol(x - 1, y)) side(x, y + 1, x, y, [-1, 0, 0]);
    if (!sol(x + 1, y)) side(x + 1, y, x + 1, y + 1, [1, 0, 0]);
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new T.Float32BufferAttribute(col, 3)); g.setIndex(idx);
  g.computeVertexNormals(); return g;
}
function runs(lv, test) { const out = []; for (let y = 0; y < lv.H; y++) { let s = -1; for (let x = 0; x <= lv.W; x++) { const ok = x < lv.W && test(x, y); if (ok && s < 0) s = x; if (!ok && s >= 0) { out.push({ x0: s, x1: x, y }); s = -1; } } } return out; }
function capMat(T, world, S) {
  if (world === 0) { const t = genTex(T, 'grass', S, (u, v) => fbm(u * 8, v * 8, 8, 4, 4) * 0.7 + Math.pow(hash(Math.floor(u * 64), Math.floor(v * 64), 2), 6) * 0.3, (h) => mix([46, 92, 38], [126, 176, 70], h), h => 0.85, 1.5); return new T.MeshStandardMaterial({ ...t, vertexColors: true }); }
  if (world === 1) { const t = genTex(T, 'brass', S, (u, v) => { const b = bricks(u, v, 2, 2); return Math.min(1, b.e * 12) * 0.6 + fbm(u * 10, v * 10, 10, 3, 8) * 0.4 + (Math.hypot((u * 4 % 1) - 0.5, (v * 2 % 1) - 0.5) < 0.06 ? 0.5 : 0); }, h => mix([90, 62, 30], [212, 160, 80], h), h => 0.45 - h * 0.25, 2); return new T.MeshStandardMaterial({ ...t, metalness: 0.85, vertexColors: true }); }
  if (world === 2) { const t = genTex(T, 'slab', S, (u, v) => fbm(u * 6, v * 6, 6, 5, 9) * 0.8 + bricks(u, v, 1, 2).e * 2, h => mix([40, 44, 60], [92, 98, 120], h), h => 0.18 + (1 - h) * 0.25, 2); return new T.MeshStandardMaterial({ ...t, metalness: 0.15, vertexColors: true }); }
  const t = genTex(T, 'goldcap', S, (u, v) => fbm(u * 6, v * 6, 6, 4, 9) * 0.8, h => mix([190, 140, 80], [255, 220, 150], h), h => 0.5, 1.5); return new T.MeshStandardMaterial({ ...t, metalness: 0.4, vertexColors: true });
}
function colorize(g, fn) { const p = g.attributes.position, c = new Float32Array(p.count * 3); for (let i = 0; i < p.count; i++) { const k = fn(p.getX(i), p.getY(i), p.getZ(i)); c[i * 3] = k[0]; c[i * 3 + 1] = k[1]; c[i * 3 + 2] = k[2]; } g.setAttribute('color', new T_.Float32BufferAttribute(c, 3)); return g; }
let T_ = null;
function merge(T, gs) { const clean = gs.map(g => { const n = g.index ? g.toNonIndexed() : g; for (const k of Object.keys(n.attributes)) if (!['position', 'normal', 'uv', 'color'].includes(k)) n.deleteAttribute(k); if (!n.attributes.color) colorize(n, () => [1, 1, 1]); return n; }); return T.mergeGeometries(clean, false); }

// ---------- sky ----------
function skyMesh(T, st) {
  const m = new T.ShaderMaterial({ side: T.BackSide, depthWrite: false, fog: false, uniforms: { top: { value: new T.Color(st.sky[0]) }, mid: { value: new T.Color(st.sky[1]) }, bot: { value: new T.Color(st.sky[2]) }, sunDir: { value: new T.Vector3(...st.sunDir).normalize() }, sunC: { value: new T.Color(st.sun) }, flash: { value: 0 }, t: { value: 0 } },
    vertexShader: 'varying vec3 vD; void main(){ vD = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); gl_Position.z = gl_Position.w; }',
    fragmentShader: `uniform vec3 top, mid, bot, sunC, sunDir; uniform float flash, t; varying vec3 vD;
      float h(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }
      void main(){ float y = vD.y; vec3 c = y > 0.08 ? mix(mid, top, smoothstep(0.08, 0.7, y)) : mix(bot, mid, smoothstep(-0.25, 0.08, y));
        float s = max(dot(vD, sunDir), 0.); c += sunC * (pow(s, 600.) * 6. + pow(s, 22.) * 0.45 + pow(s, 4.) * 0.18);
        vec2 sp = floor(vD.xz / max(0.2, vD.y + 0.3) * 160.); float st = step(0.997, h(sp)) * smoothstep(0.25, 0.8, y) * (0.6 + 0.4 * sin(t * 2. + h(sp) * 40.));
        c += vec3(st) * (1. - smoothstep(0., 0.6, length(mid)));
        c += vec3(0.75, 0.8, 1.) * flash * (0.6 + 0.4 * y);
        gl_FragColor = vec4(c, 1.); }` });
  const s = new T.Mesh(new T.SphereGeometry(500, 32, 16), m); s.frustumCulled = false; s.renderOrder = -10; return s;
}
export function envFor(T, renderer, world) {
  const st = WSTYLE[world], sc = new T.Scene(); const sk = skyMesh(T, st); sk.scale.setScalar(0.1); sc.add(sk);
  // a warm ground bounce so metals/caps read nicely
  const gnd = new T.Mesh(new T.PlaneGeometry(200, 200), new T.MeshBasicMaterial({ color: new T.Color(st.hemi[1]).multiplyScalar(1.4) })); gnd.rotation.x = -Math.PI / 2; gnd.position.y = -5; sc.add(gnd);
  const pm = new T.PMREMGenerator(renderer); const rt = pm.fromScene(sc, 0.03); pm.dispose(); return rt.texture;
}
// ---------- silhouettes ----------
function ridge(T, x0, x1, base, amp, freq, seed, color, z, op = 1) {
  const sh = new T.Shape(); sh.moveTo(x0, base - 60); const n = 160;
  for (let i = 0; i <= n; i++) { const x = x0 + (x1 - x0) * i / n; sh.lineTo(x, base + amp * (fbm(x * freq, seed, 1e6, 4, seed) - 0.3) * 2); }
  sh.lineTo(x1, base - 60);
  const m = new T.Mesh(new T.ShapeGeometry(sh), new T.MeshBasicMaterial({ color, fog: true, transparent: op < 1, opacity: op })); m.position.z = z; return m;
}
function gearShape(T, R, teeth, hole) { const sh = new T.Shape(); const n = teeth * 4;
  for (let i = 0; i <= n; i++) { const a = i / n * Math.PI * 2, k = i % 4, r = k === 1 || k === 2 ? R : R * 0.84; const x = Math.cos(a) * r, y = Math.sin(a) * r; i ? sh.lineTo(x, y) : sh.moveTo(x, y); }
  const hp = new T.Path(); hp.absarc(0, 0, R * hole, 0, Math.PI * 2, true); sh.holes.push(hp);
  for (let k = 0; k < 5; k++) { const a = k / 5 * Math.PI * 2, p = new T.Path(); p.absarc(Math.cos(a) * R * 0.58, Math.sin(a) * R * 0.58, R * 0.13, 0, Math.PI * 2, true); sh.holes.push(p); }
  return sh; }
export function gearGeo(T, R, teeth, depth) { const g = new T.ExtrudeGeometry(gearShape(T, R, teeth, 0.16), { depth, bevelEnabled: true, bevelSize: Math.min(0.06, R * 0.05), bevelThickness: Math.min(0.06, R * 0.05), bevelSegments: 1, curveSegments: 6 }); g.translate(0, 0, -depth / 2); return g; }
function windmill(T, mats, s) {
  const g = new T.Group();
  const tower = new T.Mesh(new T.CylinderGeometry(0.9 * s, 1.6 * s, 9 * s, 6), mats.tower); tower.position.y = 4.5 * s; g.add(tower);
  const roof = new T.Mesh(new T.ConeGeometry(1.25 * s, 2.2 * s, 6), mats.roof); roof.position.y = 10 * s; g.add(roof);
  const win = new T.Mesh(new T.PlaneGeometry(0.5 * s, 0.8 * s), mats.win); win.position.set(0, 6 * s, 1.25 * s); g.add(win);
  const hub = new T.Group(); hub.position.set(0, 8.4 * s, 1.3 * s); g.add(hub);
  for (let k = 0; k < 4; k++) { const b = new T.Group(); b.rotation.z = k * Math.PI / 2; hub.add(b);
    const arm = new T.Mesh(new T.BoxGeometry(0.15 * s, 6 * s, 0.1 * s), mats.roof); arm.position.y = 3 * s; b.add(arm);
    const sail = new T.Mesh(new T.PlaneGeometry(1.2 * s, 4.6 * s), mats.sail); sail.position.set(0.68 * s, 3.5 * s, 0.05); b.add(sail); }
  g.userData.hub = hub; return g;
}
function spire(T, mats, h, r, win) {
  const g = new T.Group();
  const body = new T.Mesh(new T.CylinderGeometry(r * 0.7, r, h, 8), mats.stone); body.position.y = h / 2; g.add(body);
  const ring = new T.Mesh(new T.CylinderGeometry(r * 0.95, r * 0.95, h * 0.04, 8), mats.trim); ring.position.y = h * 0.78; g.add(ring);
  const top = new T.Mesh(new T.ConeGeometry(r * 0.95, h * 0.35, 8), mats.roof); top.position.y = h + h * 0.17; g.add(top);
  if (win) for (let k = 0; k < 4; k++) { const w = new T.Mesh(new T.PlaneGeometry(r * 0.25, r * 0.45), mats.win); const y = h * (0.3 + k * 0.15); w.position.set(Math.sin(k * 2.1) * r * 0.2, y, r * (0.98 - (y / h) * 0.28)); g.add(w); }
  return g;
}
function cloudTex(T) { const S = 256, c = document.createElement('canvas'); c.width = S * 2; c.height = S; const g = c.getContext('2d'), d = g.createImageData(S * 2, S);
  for (let y = 0; y < S; y++) for (let x = 0; x < S * 2; x++) { const v = fbm(x / S * 3, y / S * 3, 6, 5, 21); const fall = Math.sin(Math.PI * y / S); const a = Math.max(0, v * 1.6 - 0.55) * fall; const o = (y * S * 2 + x) * 4; const sh = 150 + v * 105; d.data[o] = sh; d.data[o + 1] = sh; d.data[o + 2] = sh + 12; d.data[o + 3] = Math.min(255, a * 400); }
  g.putImageData(d, 0, 0); const t = new T.CanvasTexture(c); t.wrapS = T.RepeatWrapping; t.colorSpace = T.SRGBColorSpace; return t; }
function shaftTex(T) { const c = document.createElement('canvas'); c.width = 64; c.height = 256; const g = c.getContext('2d');
  const gr = g.createLinearGradient(0, 0, 64, 0); gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.5, 'rgba(255,255,255,1)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 256);
  g.globalCompositeOperation = 'destination-in'; const g2 = g.createLinearGradient(0, 0, 0, 256); g2.addColorStop(0, 'rgba(0,0,0,1)'); g2.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = g2; g.fillRect(0, 0, 64, 256);
  const t = new T.CanvasTexture(c); return t; }
export function softDot(T) { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), rg = g.createRadialGradient(32, 32, 0, 32, 32, 32); rg.addColorStop(0, 'rgba(255,255,255,1)'); rg.addColorStop(0.25, 'rgba(255,255,255,0.6)'); rg.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = rg; g.fillRect(0, 0, 64, 64); return new T.CanvasTexture(c); }

// ---------- main builder ----------
export function buildWorld(T, scene, lv, q, renderer) {
  T_ = T;
  const world = lv.def.world, st = WSTYLE[world], S = q >= 2 ? 512 : 256, hq = q >= 2, lowQ = q === 0;
  const group = new T.Group(); scene.add(group);
  const upd = []; const W = lv.W, H = lv.H;
  scene.fog = new T.Fog(st.fog, st.fogN, st.fogF);
  const sky = skyMesh(T, st); scene.add(sky); group.userData.sky = sky;
  // lights
  const hemi = new T.HemisphereLight(st.hemi[0], st.hemi[1], st.hemi[2]); group.add(hemi);
  const sun = new T.DirectionalLight(st.sun, st.sunI); sun.position.set(...st.sunDir.map(v => v * 30)); group.add(sun, sun.target);
  if (q >= 1) { sun.castShadow = true; const ss = hq ? 2048 : 1024; sun.shadow.mapSize.set(ss, ss); Object.assign(sun.shadow.camera, { left: -18, right: 18, top: 14, bottom: -14, near: 1, far: 90 }); sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.04; sun.shadow.radius = 3; }
  const sunDir = new T.Vector3(...st.sunDir).normalize();
  // --- tiles ---
  const rt = rockTex(T, world === 3 ? 3 : world, S);
  const rockM = new T.MeshStandardMaterial({ ...rt, vertexColors: true, roughness: 1, metalness: 0, normalScale: new T.Vector2(1.3, 1.3), color: world === 1 ? 0xb8c8e0 : 0xffffff });
  const EX = 8, g2 = new Uint8Array(W * (H + EX)); for (let y = 0; y < EX; y++) for (let x = 0; x < W; x++) g2[y * W + x] = lv.grid[x] === SOLID || lv.grid[x] === BOUNCE ? SOLID : 0; g2.set(lv.grid, W * EX);
  const tgeo = meshTiles(T, { W, H: H + EX, grid: g2 }, world); tgeo.translate(0, -EX, 0);
  const tiles = new T.Mesh(tgeo, rockM); tiles.receiveShadow = true; tiles.castShadow = true; group.add(tiles);
  // caps on exposed tops
  const capM = capMat(T, world, S >> 1); const caps = [];
  const isS = (x, y) => x >= 0 && x < W && y >= 0 && y < H && (lv.grid[y * W + x] === SOLID || lv.grid[y * W + x] === BOUNCE);
  const topRuns = runs(lv, (x, y) => isS(x, y) && !isS(x, y + 1) && y < H - 1);
  for (const r of topRuns) { const w = r.x1 - r.x0, th = world === 0 ? 0.3 : 0.22;
    const g = new T.RoundedBoxGeometry(w + (isS(r.x0 - 1, r.y) ? 0 : 0.14) + (isS(r.x1, r.y) ? 0 : 0.14), th, ZF - ZB + 0.2, 2, 0.09);
    g.translate(r.x0 + w / 2 + (isS(r.x0 - 1, r.y) ? 0.07 : 0) - (isS(r.x1, r.y) ? 0.07 : 0), r.y + 1 - th / 2 + 0.06, (ZF + ZB) / 2 + 0.05);
    colorize(g, (x, y, z) => { const k = 0.75 + fbm(x * 0.3, z * 0.3 + r.y, 1e6, 2, 3) * 0.5; return world === 0 ? [k * 0.95, k, k * 0.85] : [k, k, k]; }); caps.push(g); }
  if (caps.length) { const cm = new T.Mesh(merge(T, caps), capM); cm.receiveShadow = true; cm.castShadow = q >= 2; group.add(cm); }
  // hanging moss / drips under ceilings (world 0 roots, world 1 stalactites)
  const under = runs(lv, (x, y) => isS(x, y) && y > 0 && !isS(x, y - 1) && lv.grid[(y - 1) * W + x] !== SPKD);
  if (world === 1 || world === 2) { const sg = []; for (const r of under) for (let x = r.x0; x < r.x1; x++) if (hash(x, r.y, 4) < 0.45) { const L = 0.25 + hash(x, r.y, 5) * (world === 1 ? 0.9 : 0.4); const c = new T.ConeGeometry(0.12 + hash(x, r.y, 6) * 0.1, L, 5); c.rotateX(Math.PI); c.translate(x + 0.5 + (hash(x, r.y, 7) - 0.5) * 0.6, r.y - L / 2, ZF - 0.25 - hash(x, r.y, 8) * 1.2); sg.push(c); }
    if (sg.length) { const m = new T.Mesh(merge(T, sg), rockM); group.add(m); } }
  // one-way platforms
  const owRuns = runs(lv, (x, y) => lv.grid[y * W + x] === ONEWAY);
  if (owRuns.length) { const pg = []; const pm = world === 0 ? new T.MeshStandardMaterial({ ...genTex(T, 'plank', S >> 1, (u, v) => fbm(u * 2, v * 30, 2, 4, 6) * 0.7 + (Math.abs((u * 4) % 1 - 0.5) > 0.47 ? -0.4 : 0), h => mix([70, 40, 22], [160, 104, 60], h), h => 0.8, 2) })
      : new T.MeshStandardMaterial({ color: world === 1 ? 0x9a7640 : 0x5a6078, metalness: world === 1 ? 0.8 : 0.3, roughness: 0.4 });
    for (const r of owRuns) { const w = r.x1 - r.x0; const b = new T.RoundedBoxGeometry(w + 0.1, 0.2, 1.6, 2, 0.06); b.translate(r.x0 + w / 2, r.y + 0.9, -0.3); pg.push(b);
      for (const px of [r.x0 + 0.3, r.x1 - 0.3]) { const p = new T.CylinderGeometry(0.035, 0.035, 2.6, 4); p.translate(px, r.y + 2.2, -0.3); pg.push(p); } }
    const m = new T.Mesh(merge(T, pg), pm); m.castShadow = true; m.receiveShadow = true; group.add(m); }
  // spikes + thorns (instanced)
  const spikeCells = []; for (let i = 0; i < lv.grid.length; i++) { const c = lv.grid[i]; if (c === SPK || c === SPKD || c === HAZ) spikeCells.push(i); }
  if (spikeCells.length) {
    const sm = world === 1 ? new T.MeshStandardMaterial({ color: 0x5ff0ff, emissive: 0x1a90b0, emissiveIntensity: 0.9, roughness: 0.1, metalness: 0.2, envMapIntensity: 2 })
      : world === 0 ? new T.MeshStandardMaterial({ color: 0x3a2a44, roughness: 0.5, emissive: 0x2a0a20, emissiveIntensity: 0.3 })
      : new T.MeshStandardMaterial({ color: 0x8890a8, roughness: 0.25, metalness: 0.9 });
    const cg = new T.ConeGeometry(0.13, 0.5, world === 1 ? 4 : 6); cg.translate(0, 0.25, 0);
    const per = hq ? 6 : 4, n = spikeCells.length * per; const im = new T.InstancedMesh(cg, sm, n); const m4 = new T.Matrix4(), qq = new T.Quaternion(), e = new T.Euler(), sc = new T.Vector3(), p = new T.Vector3(); let k = 0;
    for (const i of spikeCells) { const x = i % W, y = i / W | 0, c = lv.grid[i];
      for (let j = 0; j < per; j++) { const zz = ZF - 0.2 - (j / per) * 2.4 - hash(x, j, 1) * 0.3; const xx = x + 0.15 + ((j * 0.37 + hash(x, y, j)) % 1) * 0.7;
        const s = 0.7 + hash(x, y, j + 9) * 0.6; let yy = y, rx = (hash(x, j, 3) - 0.5) * 0.4, rz = (hash(x, j, 4) - 0.5) * 0.5;
        if (c === SPKD) { yy = y + 1; rx += Math.PI; } if (c === HAZ) { yy = y + hash(x, j, 6) * 0.5; rz *= 2.2; }
        p.set(xx, yy, zz); e.set(rx, hash(x, j, 5) * 3, rz); qq.setFromEuler(e); sc.set(s, s * (c === HAZ ? 1.3 : 1), s); m4.compose(p, qq, sc); im.setMatrixAt(k++, m4); } }
    im.castShadow = q >= 2; group.add(im);
    if (spikeCells.some(i => lv.grid[i] === HAZ)) { // dark bramble mass under thorn fields
      const bg = []; for (const i of spikeCells) if (lv.grid[i] === HAZ) { const x = i % W, y = i / W | 0; const s = new T.IcosahedronGeometry(0.55, 0); s.scale(1, 0.6, 2.2); s.translate(x + 0.5, y + 0.25, -0.9); bg.push(s); }
      group.add(new T.Mesh(merge(T, bg), new T.MeshStandardMaterial({ color: world === 1 ? 0x10303a : 0x22142a, roughness: 0.9, flatShading: true }))); }
  }
  // --- grass blades + flowers on meadow/dawn tops ---
  let grassMat = null;
  if (world === 0 || world === 3) {
    const bl = new T.PlaneGeometry(0.07, 0.42, 1, 3); bl.translate(0, 0.21, 0); { const p = bl.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i); p.setX(i, p.getX(i) * (1 - y / 0.45)); } }
    grassMat = new T.MeshStandardMaterial({ color: world === 0 ? 0x6fae4a : 0xd8b860, side: T.DoubleSide, roughness: 0.8 });
    const wind = { value: 0 }, gust = { value: 0 };
    grassMat.onBeforeCompile = sh => { sh.uniforms.uT = wind; sh.uniforms.uG = gust; sh.vertexShader = 'uniform float uT; uniform float uG;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      vec4 wp = instanceMatrix * vec4(0.,0.,0.,1.); float k = position.y * position.y * 4.;
      transformed.x += (sin(uT * 1.7 + wp.x * 0.6 + wp.z) * 0.08 + sin(uT * 3.1 + wp.x * 1.3) * 0.03 + uG * 0.12) * k;`); };
    const per = hq ? 14 : q === 1 ? 7 : 4; const tops = topRuns.flatMap(r => Array.from({ length: r.x1 - r.x0 }, (_, i) => [r.x0 + i, r.y + 1]));
    const n = tops.length * per, im = new T.InstancedMesh(bl, grassMat, n); const m4 = new T.Matrix4(), qq = new T.Quaternion(), e = new T.Euler(), sc = new T.Vector3(), p = new T.Vector3(), c = new T.Color(); let k = 0;
    for (const [x, y] of tops) for (let j = 0; j < per; j++) { const zz = ZF + 0.05 - Math.pow(hash(x, j, 2), 0.7) * (ZF - ZB); p.set(x + hash(x, j, 1), y + 0.04, zz); e.set(0, hash(x, j, 3) * 3, (hash(x, j, 4) - 0.5) * 0.4); qq.setFromEuler(e); const s = 0.6 + hash(x, j, 5) * 0.9; sc.set(1, s, 1); m4.compose(p, qq, sc); im.setMatrixAt(k, m4);
      c.setHSL(world === 0 ? 0.24 + hash(x, j, 6) * 0.08 : 0.11 + hash(x, j, 6) * 0.04, 0.55, 0.32 + hash(x, j, 7) * 0.2); im.setColorAt(k++, c); }
    im.receiveShadow = true; group.add(im);
    // flowers
    const fg = new T.IcosahedronGeometry(0.07, 0); fg.translate(0, 0.32, 0); const stem = new T.CylinderGeometry(0.01, 0.01, 0.32, 3); stem.translate(0, 0.16, 0);
    const fgeo = merge(T, [fg, stem]); const fm = new T.MeshStandardMaterial({ vertexColors: false, roughness: 0.6, emissive: 0x000000 });
    const nf = Math.floor(tops.length * (hq ? 1.2 : 0.6)), fim = new T.InstancedMesh(fgeo, fm, nf);
    for (let i = 0; i < nf; i++) { const [x, y] = tops[(i * 7919) % tops.length]; p.set(x + hash(i, 1, 1), y + 0.04, ZF - hash(i, 2, 2) * 2.6); qq.identity(); sc.setScalar(0.8 + hash(i, 3, 3) * 0.6); m4.compose(p, qq, sc); fim.setMatrixAt(i, m4);
      c.setHSL([0.95, 0.12, 0.6, 0.0, 0.8][i % 5], 0.8, 0.62); fim.setColorAt(i, c); }
    group.add(fim);
    upd.push((dt, t, ctx) => { wind.value = t; gust.value = damp1(gust.value, (ctx.gust || 0) * 3 + Math.sin(t * 0.7) * 0.3, 3, dt); });
  }
  // --- backdrop ---
  const X0 = -40, X1 = W + 40, mid = W / 2;
  const bgMat = c => new T.MeshStandardMaterial({ color: c, roughness: 0.9, flatShading: true });
  if (world === 0 || world === 3) {
    const dawn = world === 3;
    group.add(ridge(T, X0 - 200, X1 + 200, 18, 26, 0.012, 4, dawn ? 0x8a6a9a : 0x6a5aa0, -170));
    group.add(ridge(T, X0 - 120, X1 + 120, 8, 14, 0.02, 7, dawn ? 0x7a5070 : 0x5a3f74, -110));
    group.add(ridge(T, X0 - 60, X1 + 60, 0, 6, 0.05, 9, dawn ? 0x5a3a50 : 0x3a2d50, -48));
    { const ct = cloudTex(T); for (let k = 0; k < (lowQ ? 1 : 3); k++) { const m = new T.MeshBasicMaterial({ map: k ? ct.clone() : ct, transparent: true, opacity: 0.5 - k * 0.1, depthWrite: false, fog: false, color: new T.Color(dawn ? 0xffc8a0 : 0xff9a8a).multiplyScalar(1 - k * 0.15) }); m.map.needsUpdate = true; const pl = new T.Mesh(new T.PlaneGeometry(520, 60), m); pl.position.set(W / 2, 34 + k * 14, -120 - k * 40); group.add(pl); upd.push((dt, t) => m.map.offset.x = t * 0.003 * (k + 1)); } }
    if (!dawn) { const mats = { tower: bgMat(0x6a4a58), roof: bgMat(0x3a2230), sail: new T.MeshStandardMaterial({ color: 0xe0c8a0, side: T.DoubleSide, roughness: 0.9 }), win: new T.MeshBasicMaterial({ color: 0xffc060 }) };
      for (let i = 0; i < Math.ceil(W / 28) + 1; i++) { const near = i % 2 === 0; const m = windmill(T, mats, near ? 0.75 : 1.2); m.position.set(i * 28 + 6 + hash(i, 1, 1) * 10, near ? -2 : 1, near ? -22 : -44); m.rotation.y = (hash(i, 2, 2) - 0.5) * 0.6; group.add(m); const hub = m.userData.hub, sp = 0.25 + hash(i, 3, 3) * 0.3; upd.push((dt, t) => { hub.rotation.z = -t * sp; }); } }
    // trees
    const tg = []; const leafM = new T.MeshStandardMaterial({ color: dawn ? 0x8a6a4a : 0x4a5a4a, emissive: dawn ? 0x3a2018 : 0x1c1a34, roughness: 0.9, flatShading: true }), trunkM = bgMat(0x3a2a2a);
    const leaves = [], trunks = [];
    for (let x = X0; x < X1; x += 5 + hash(x | 0, 1, 1) * 6) { const z = -11 - hash(x | 0, 2, 2) * 16, s = 1.1 + hash(x | 0, 3, 3) * 1.5; const tr = new T.CylinderGeometry(0.12 * s, 0.2 * s, 2.4 * s, 5); tr.translate(x, 1.2 * s - 0.5, z); trunks.push(tr);
      for (let k = 0; k < 3; k++) { const b = new T.IcosahedronGeometry((0.9 + hash(x | 0, k, 4) * 0.6) * s, 1); b.translate(x + (hash(x | 0, k, 5) - 0.5) * 1.2 * s, (2.4 + k * 0.5 + hash(x | 0, k, 6) * 0.6) * s - 0.5, z + (hash(x | 0, k, 7) - 0.5)); leaves.push(b); } }
    group.add(new T.Mesh(merge(T, leaves), leafM), new T.Mesh(merge(T, trunks), trunkM));
    // sun disc + god rays
    const sunPos = sunDir.clone().multiplyScalar(260); sunPos.x += mid;
    const rays = new T.Group(); rays.position.copy(sunPos); group.add(rays);
    const sht = shaftTex(T), rm = [];
    for (let k = 0; k < (lowQ ? 3 : 6); k++) { const m = new T.MeshBasicMaterial({ map: sht, color: st.sun, transparent: true, opacity: 0.08, blending: T.AdditiveBlending, depthWrite: false, fog: false, side: T.DoubleSide });
      const pl = new T.Mesh(new T.PlaneGeometry(30 + k * 8, 420), m); pl.geometry.translate(0, -210, 0); pl.rotation.z = -0.9 + k * 0.32 + (hash(k, 1, 1) - 0.5) * 0.2; pl.lookAt(mid, 0, 40); pl.rotateZ(-0.6 + k * 0.25); rays.add(pl); rm.push(m); }
    upd.push((dt, t, ctx) => { rays.position.set(ctx.camX + sunDir.x * 260, sunDir.y * 260, sunDir.z * 260); rm.forEach((m, k) => m.opacity = 0.05 + 0.035 * Math.sin(t * 0.4 + k * 1.7)); });
  }
  if (world === 1) {
    // back wall + cave layers + giant gears + crystals + light shafts
    const bw = new T.Mesh(new T.PlaneGeometry(W + 60, 40), new T.MeshStandardMaterial({ ...rockTex(T, 1, S >> 1), color: 0x4a5a70, roughness: 1 }));
    bw.material.map = bw.material.map.clone(); bw.material.map.repeat.set((W + 60) / 6, 40 / 6); bw.material.normalMap = bw.material.normalMap.clone(); bw.material.normalMap.repeat.copy(bw.material.map.repeat); bw.material.map.needsUpdate = bw.material.normalMap.needsUpdate = true;
    bw.position.set(W / 2, H / 2, ZB - 0.05); bw.receiveShadow = true; group.add(bw);
    const brass = new T.MeshStandardMaterial({ color: 0xc8963f, metalness: 0.95, roughness: 0.32 }), dark = new T.MeshStandardMaterial({ color: 0x4a3a2a, metalness: 0.8, roughness: 0.5 });
    const gears = [];
    for (let i = 0; i < Math.ceil(W / 14); i++) { const R = 1.5 + hash(i, 1, 1) * 3.5; const g = new T.Mesh(gearGeo(T, R, Math.round(R * 5 + 6), 0.4), hash(i, 9, 9) < 0.6 ? brass : dark); g.position.set(i * 14 + hash(i, 2, 2) * 8, 3 + hash(i, 3, 3) * 8, ZB - 0.6 - hash(i, 4, 4) * 3); g.userData.sp = (hash(i, 5, 5) < 0.5 ? -1 : 1) * (0.6 / R); group.add(g); gears.push(g);
      if (i % 2 === 0) { const g2 = new T.Mesh(gearGeo(T, R * 0.5, Math.round(R * 2.5 + 4), 0.4), brass); g2.position.copy(g.position).add(new T.Vector3(R * 1.38, R * 0.3, 0.05)); g2.userData.sp = -g.userData.sp * 2 * 0.98; group.add(g2); gears.push(g2); } }
    upd.push((dt, t) => gears.forEach(g => g.rotation.z = t * g.userData.sp));
    // pipes
    const pipes = []; for (let i = 0; i < Math.ceil(W / 20); i++) { const y = 2 + hash(i, 6, 6) * 9; const p = new T.CylinderGeometry(0.22, 0.22, 16, 10); p.rotateZ(Math.PI / 2); p.translate(i * 20 + 8, y, ZB + 0.3); pipes.push(p); for (const dx of [-6, 0, 6]) { const r = new T.CylinderGeometry(0.3, 0.3, 0.25, 10); r.rotateZ(Math.PI / 2); r.translate(i * 20 + 8 + dx, y, ZB + 0.3); pipes.push(r); } }
    group.add(new T.Mesh(merge(T, pipes), brass));
    // crystal clusters (refraction look: physical material with iridescence + clearcoat on HQ)
    const cm = hq ? new T.MeshPhysicalMaterial({ color: 0x7ff6ff, emissive: 0x2ab8d8, emissiveIntensity: 0.9, roughness: 0.05, metalness: 0, clearcoat: 1, iridescence: 1, iridescenceIOR: 1.6, ior: 2.0, transparent: true, opacity: 0.88, envMapIntensity: 2.5, flatShading: true })
      : new T.MeshStandardMaterial({ color: 0x7ff6ff, emissive: 0x2ab8d8, emissiveIntensity: 1.0, roughness: 0.08, metalness: 0.1, flatShading: true, envMapIntensity: 2 });
    const cm2 = cm.clone(); cm2.color = new T.Color(0xd59aff); cm2.emissive = new T.Color(0x8a3ad0);
    const cr1 = [], cr2 = [];
    for (let i = 0; i < W; i += 4 + Math.floor(hash(i, 1, 7) * 5)) { const x = i + hash(i, 2, 7) * 3; let y = 0; for (let yy = H - 1; yy > 0; yy--) if (isS(Math.floor(x), yy - 1) && !isS(Math.floor(x), yy)) { y = yy; break; }
      if (!y) continue; const list = hash(i, 3, 7) < 0.6 ? cr1 : cr2; for (let k = 0; k < 4; k++) { const h = 0.4 + hash(i, k, 8) * 1.2; const c = new T.OctahedronGeometry(0.22, 0); c.scale(0.7, h * 2.2, 0.7); c.rotateZ((hash(i, k, 9) - 0.5) * 0.9); c.rotateX((hash(i, k, 10) - 0.5) * 0.6); c.translate(x + (k - 1.5) * 0.25, y + h * 0.3, -1.6 - hash(i, k, 11) * 0.8); list.push(c); } }
    if (cr1.length) group.add(new T.Mesh(merge(T, cr1), cm)); if (cr2.length) group.add(new T.Mesh(merge(T, cr2), cm2));
    group.userData.crystals = [...cr1.filter((_, k) => k % 4 === 0).map(g => { g.computeBoundingBox(); const c = new T.Vector3(); g.boundingBox.getCenter(c); return { x: c.x, y: c.y, c: 0x5ff0ff }; })];
    const sht = shaftTex(T), shafts = [];
    for (let i = 0; i < Math.ceil(W / 16); i++) { const m = new T.MeshBasicMaterial({ map: sht, color: 0x9fe8ff, transparent: true, opacity: 0.12, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide, fog: false });
      const pl = new T.Mesh(new T.PlaneGeometry(2.4, 14), m); pl.position.set(i * 16 + 5 + hash(i, 1, 3) * 6, H - 8, -1.2); pl.rotation.z = 0.25; group.add(pl); shafts.push(m); }
    upd.push((dt, t) => shafts.forEach((m, k) => m.opacity = 0.07 + 0.05 * Math.sin(t * 0.7 + k * 2.1)));
  }
  let lightning = null;
  if (world === 2 || world === 3) {
    const mats = { stone: bgMat(world === 2 ? 0x3a3a52 : 0x9a7060), trim: new T.MeshStandardMaterial({ color: 0xa08850, metalness: 0.8, roughness: 0.4 }), roof: bgMat(world === 2 ? 0x2a2440 : 0x7a4a48), win: new T.MeshBasicMaterial({ color: 0xffc874 }) };
    for (let i = 0; i < Math.ceil(W / 9) + 6; i++) { const far = hash(i, 1, 2); const z = -12 - far * 110; const h = 10 + hash(i, 2, 2) * 26 + far * 30; const s = spire(T, mats, h, 1.4 + hash(i, 3, 2) * 1.6 + far * 3, far < 0.6);
      s.position.set(-20 + i * 9 + hash(i, 4, 2) * 6, -6 - far * 6, z); group.add(s); }
    if (world === 2) {
      const ct = cloudTex(T); const clouds = [];
      for (let k = 0; k < (lowQ ? 2 : 4); k++) { const m = new T.MeshBasicMaterial({ map: ct.clone(), transparent: true, opacity: 0.55 - k * 0.08, depthWrite: false, color: new T.Color(0x6a7098).multiplyScalar(1 - k * 0.12), fog: false });
        m.map.needsUpdate = true; m.map.repeat.set(2, 1); const pl = new T.Mesh(new T.PlaneGeometry(500, 90), m); pl.position.set(W / 2, 22 + k * 10, -60 - k * 35); group.add(pl); clouds.push(m); }
      // lightning bolt mesh
      const boltM = new T.LineBasicMaterial({ color: 0xdfe8ff, transparent: true, opacity: 0, fog: false }); const boltG = new T.BufferGeometry(); boltG.setAttribute('position', new T.Float32BufferAttribute(new Float32Array(60 * 3), 3)); const bolt = new T.Line(boltG, boltM); bolt.frustumCulled = false; group.add(bolt);
      lightning = { t: 3 + Math.random() * 4, flash: 0, pend: [] };
      upd.push((dt, t, ctx) => { clouds.forEach((m, k) => m.map.offset.x = t * (0.004 + k * 0.002) * (ctx.gustDir || -1) + (ctx.gust || 0) * 0.002);
        lightning.t -= dt; if (lightning.t < 0) { lightning.t = 4 + Math.random() * 6; lightning.flash = 1; lightning.struck = true;
          const p = boltG.attributes.position; let x = ctx.camX + (Math.random() - 0.5) * 50, y = 50; const z = -70 - Math.random() * 40; for (let i = 0; i < 60; i++) { p.setXYZ(i, x, y, z); x += (Math.random() - 0.5) * 3.2; y -= 1.1; } p.needsUpdate = true; }
        lightning.flash = Math.max(0, lightning.flash - dt * 3.2); const f = lightning.flash > 0.85 || (lightning.flash > 0.45 && lightning.flash < 0.6) ? lightning.flash : lightning.flash * 0.3;
        boltM.opacity = f; sky.material.uniforms.flash.value = f * 0.6; sun.intensity = st.sunI + f * 5; clouds.forEach(m => m.color.setScalar(0.42 + f * 0.6)); });
    }
  }
  // updraft columns: swirling translucent shader
  const drafts = runs({ W, H, grid: lv.grid }, (x, y) => lv.grid[y * W + x] === 9 && (y === 0 || lv.grid[(y - 1) * W + x] !== 9));
  const dmat = new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide, uniforms: { t: { value: 0 }, c: { value: new T.Color(world === 1 ? 0xbfe8ff : world === 2 ? 0xb8c4ff : 0xffe6b0) } },
    vertexShader: 'varying vec2 vU; void main(){ vU = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
    fragmentShader: `uniform float t; uniform vec3 c; varying vec2 vU; float h(float x){ return fract(sin(x*91.7)*437.5); }
      void main(){ float x = vU.x; float s = 0.; for(int i=0;i<5;i++){ float fi=float(i); float px = fract(h(fi)*3. + sin(vU.y*6.+t*1.5+fi)*0.06); float ln = smoothstep(0.035,0.,abs(x-px)); float seg = smoothstep(0.3,0.7,fract(vU.y*2.5 - t*(0.9+h(fi+3.)*0.8) + h(fi+7.))); s += ln*seg; }
        float edge = smoothstep(0.,0.25,x)*smoothstep(1.,0.75,x); float fade = smoothstep(1.,0.6,vU.y)*smoothstep(0.,0.08,vU.y);
        gl_FragColor = vec4(c*(s*0.9 + 0.08*edge), (s*0.6 + 0.12*edge)*fade); }` });
  const colHeights = new Map();
  for (let x = 0; x < W; x++) { let y0 = -1, y1 = -1; for (let y = 0; y < H; y++) if (lv.grid[y * W + x] === 9) { if (y0 < 0) y0 = y; y1 = y; } if (y0 >= 0) colHeights.set(x, [y0, y1 + 1]); }
  const dgroups = []; { let s = -1; const xs = [...colHeights.keys()].sort((a, b) => a - b); for (let i = 0; i < xs.length; i++) { if (s < 0) s = xs[i]; if (i === xs.length - 1 || xs[i + 1] !== xs[i] + 1) { dgroups.push([s, xs[i] + 1, ...colHeights.get(xs[i])]); s = -1; } } }
  const vents = [];
  for (const [x0, x1, y0, y1] of dgroups) { const w = x1 - x0, h = y1 - y0 + 1.5; for (const z of [0.4, -1.0]) { const pl = new T.Mesh(new T.PlaneGeometry(w, h), dmat); pl.position.set(x0 + w / 2, y0 + h / 2 - 0.2, z); group.add(pl); }
    vents.push({ x: x0 + w / 2, y: y0, w, h }); }
  // vent bases: windmill-fan blossoms (meadow) / steam grates (caves) / storm vents
  if (vents.length) { const vg = []; const vm = world === 0 ? new T.MeshStandardMaterial({ color: 0xffb0c8, roughness: 0.6, emissive: 0x401020, side: T.DoubleSide }) : new T.MeshStandardMaterial({ color: 0x8a7a60, metalness: 0.9, roughness: 0.35 });
    const fans = [];
    for (const v of vents) { const b = new T.CylinderGeometry(v.w * 0.45, v.w * 0.52, 0.35, 16); b.translate(v.x, v.y + 0.1, -0.3); vg.push(b);
      const fan = new T.Group(); fan.position.set(v.x, v.y + 0.32, -0.3); for (let k = 0; k < 5; k++) { const p = new T.Mesh(new T.CircleGeometry(v.w * 0.22, 8, 0, 1.2), vm); p.rotation.x = -Math.PI / 2 + 0.25; p.rotation.z = 0; const holder = new T.Group(); holder.rotation.y = k / 5 * Math.PI * 2; holder.add(p); fan.add(holder); } group.add(fan); fans.push(fan); }
    group.add(new T.Mesh(merge(T, vg), world === 0 ? new T.MeshStandardMaterial({ color: 0x5a3a2a, roughness: 0.8 }) : vm));
    upd.push((dt, t) => fans.forEach((f, k) => f.rotation.y = t * 6 + k)); }
  upd.push((dt, t) => { dmat.uniforms.t.value = t; sky.material.uniforms.t.value = t; });
  return {
    group, sun, hemi, sky, vents, lightning, tiles, rockM, grassMat,
    update(dt, t, ctx) { for (const f of upd) f(dt, t, ctx); sun.position.set(ctx.camX + sunDir.x * 30, ctx.camY + sunDir.y * 30, sunDir.z * 30); sun.target.position.set(ctx.camX, ctx.camY, 0); sky.position.set(ctx.camX, ctx.camY, 0); },
    dispose() { scene.remove(group, sky); group.traverse(o => { if (o.geometry) o.geometry.dispose(); }); },
  };
}
function damp1(a, b, l, dt) { return a + (b - a) * (1 - Math.exp(-l * dt)); }
