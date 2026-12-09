// Tidewake — archipelago: terrain heightfield, PBR terrain blending, palms, town, docks, lighthouses, arch, buoys, gulls, dolphins, whale.
import { T } from '../three-hq-load.js?v=1';
import { vnoise, fbm, tfbm, tnoise, smooth, Waves, Particles, softDot } from './tidewake-ocean.js?v=2';

export const BOUNDS = { x: 80, z: 380, size: 2700 };
export const ISLANDS = [
  { name: 'Port Mariel', x: 0, z: -292, rx: 330, rz: 246, rot: 0, h: 46, kind: 'main' },
  { name: 'Gull Rock', x: 390, z: 215, rx: 56, rz: 46, rot: 0.4, h: 15, kind: 'rock' },
  { name: 'Palm Key', x: -470, z: 320, rx: 120, rz: 88, rot: 0.3, h: 7, kind: 'palm' },
  { name: 'Arch Isle', x: 110, z: 680, rx: 84, rz: 70, rot: -0.2, h: 32, kind: 'rock' },
  { name: 'Cedar Bluff', x: -770, z: -250, rx: 190, rz: 160, rot: 0.5, h: 70, kind: 'green' },
  { name: 'Twin Sisters', x: 720, z: -70, rx: 82, rz: 70, rot: 0.2, h: 27, kind: 'green' },
  { name: 'Little Sister', x: 830, z: -225, rx: 60, rz: 54, rot: 0, h: 21, kind: 'green' },
  { name: 'Far Light', x: -230, z: 1090, rx: 76, rz: 64, rot: 0.6, h: 16, kind: 'palm' },
  { name: 'Coral Cay', x: 930, z: 620, rx: 74, rz: 58, rot: -0.4, h: 5, kind: 'palm' },
  { name: '', x: 262, z: 430, rx: 14, rz: 11, rot: 0, h: 8, kind: 'rock' },
  { name: '', x: -190, z: 540, rx: 16, rz: 13, rot: 1, h: 6, kind: 'rock' },
  { name: '', x: 580, z: 330, rx: 12, rz: 12, rot: 0, h: 9, kind: 'rock' },
  { name: '', x: -420, z: -20, rx: 18, rz: 14, rot: 0.3, h: 7, kind: 'rock' },
];
const PREP = ISLANDS.map(I => ({ ...I, c: Math.cos(I.rot), s: Math.sin(I.rot), R: Math.max(I.rx, I.rz) * 1.75 }));
// signed-distance-ish smooth box helper for the harbor plate
const box = (x, z, x0, x1, z0, z1, e) => smooth(-e, e, Math.min(x - x0, x1 - x, z - z0, z1 - z));
export function H(x, z) {
  let best = -24; const cn = fbm(x * 0.0085 + 3, z * 0.0085 - 7, 3) - 0.5;
  for (const I of PREP) {
    const dx = x - I.x, dz = z - I.z; if (dx * dx + dz * dz > I.R * I.R) continue;
    const lx = dx * I.c - dz * I.s, lz = dx * I.s + dz * I.c, t = Math.hypot(lx / I.rx, lz / I.rz) * (1 + cn * (I.kind === 'main' ? 0.22 : 0.42));
    let y;
    if (t < 1) { const u = 1 - t; y = I.h * Math.pow(u, 1.45) + 1.3 * smooth(1, 0.82, t); if (I.kind === 'palm') y = Math.min(y, 1.4 + I.h * Math.pow(u, 2.2)); }
    else y = -Math.pow((t - 1) / 0.5, 1.1) * 15;
    if (y > best) best = y;
  }
  if (best > 1.5) { const d = fbm(x * 0.03, z * 0.03, 4) - 0.5, r = Math.abs(fbm(x * 0.012 + 9, z * 0.012, 3) - 0.5); best += d * Math.min(best, 30) * 0.45 + (0.5 - r) * Math.min(best * 0.3, 10); }
  // Port Mariel: flat town plate, quay wall at z=-50, deep harbor basin
  const plate = box(x, z, -200, 200, -185, -48, 6);
  if (plate > 0) best = best * (1 - plate) + (3.0 + Math.max(0, -z - 120) * 0.12) * plate;
  const basin = box(x, z, -230, 260, -47, 70, 5);
  if (basin > 0) best = Math.min(best, best * (1 - basin) - 7 * basin);
  // breakwater ridge east of the harbor
  const bw = box(x, z, 236, 252, -60, 52, 4); if (bw > 0) best = Math.max(best, 1.6 * bw - 6 * (1 - bw));
  return best;
}
export function grid(N) { const a = new Float32Array(N * N); for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) a[y * N + x] = H(BOUNDS.x + (x / N - 0.5) * BOUNDS.size, BOUNDS.z + (y / N - 0.5) * BOUNDS.size); return a; }

// ---------- canvas textures ----------
function canvasTex(N, fn, srgb = true) {
  const c = document.createElement('canvas'); c.width = c.height = N; const g = c.getContext('2d'), img = g.createImageData(N, N), d = img.data;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const o = (y * N + x) * 4, v = fn(x / N, y / N); d[o] = v[0]; d[o + 1] = v[1]; d[o + 2] = v[2]; d[o + 3] = v[3] ?? 255; }
  g.putImageData(img, 0, 0); const t = new T.CanvasTexture(c); t.wrapS = t.wrapT = T.RepeatWrapping; if (srgb) t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; return t;
}
const mix3 = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
export function terrainTex(N) {
  const sand = canvasTex(N, (u, v) => { const n = tfbm(u * 8, v * 8, 8, 4, 1), g = tnoise(u * 64, v * 64, 64, 2); return mix3([206, 186, 140], [236, 220, 178], n * 0.8 + g * 0.3).map(c => c * (0.92 + g * 0.12)); });
  const grass = canvasTex(N, (u, v) => { const n = tfbm(u * 6, v * 6, 6, 4, 4), b = tnoise(u * 90, v * 90, 90, 5), d = tnoise(u * 3, v * 3, 3, 6); return mix3(mix3([52, 92, 36], [104, 140, 56], n), [128, 120, 70], smooth(0.62, 0.9, d) * 0.5).map(c => c * (0.82 + b * 0.3)); });
  const rock = canvasTex(N, (u, v) => { const n = tfbm(u * 5, v * 5, 5, 5, 7), s = Math.abs(Math.sin((v * 9 + n * 2.2) * Math.PI)), cr = tnoise(u * 40, v * 40, 40, 8); return mix3([92, 88, 82], [150, 144, 132], n * 0.9 + s * 0.15).map(c => c * (0.8 + cr * 0.3) * (s < 0.08 ? 0.7 : 1)); });
  const nrm = (() => { const hf = (u, v) => tfbm(u * 10, v * 10, 10, 5, 12); const e = 1 / N; return canvasTex(N, (u, v) => { const dx = (hf(u + e, v) - hf(u - e, v)) * 6, dy = (hf(u, v + e) - hf(u, v - e)) * 6, l = Math.hypot(dx, dy, 1); return [(-dx / l * 0.5 + 0.5) * 255, (-dy / l * 0.5 + 0.5) * 255, (1 / l * 0.5 + 0.5) * 255]; }, false); })();
  return { sand, grass, rock, nrm };
}
export function woodTex(N = 256, tone = [150, 96, 56]) {
  return canvasTex(N, (u, v) => { const plank = Math.floor(v * 8), pv = v * 8 - plank, seam = pv < 0.05 || pv > 0.95 ? 0.45 : 1, g = tnoise(u * 3 + plank * 7.1, pv * 24, 3, plank + 30);
    const grain = 0.8 + 0.2 * Math.sin((u * 40 + g * 6 + plank * 3) * 2), shade = 0.85 + (hash1(plank) * 0.3), endc = ((u * 2 + hash1(plank + 9)) % 1) < 0.008 ? 0.5 : 1;
    return tone.map(c => c * grain * shade * seam * endc); });
}
const hash1 = n => { const x = Math.sin(n * 127.1) * 43758.5453; return x - Math.floor(x); };
function plasterTex(N = 256) { // 3m x 3m wall tile: plaster + one window with shutters
  return canvasTex(N, (u, v) => { const n = tfbm(u * 8, v * 8, 8, 4, 21) * 0.15 + 0.88; const wx = Math.abs(u - 0.5), wy = v - 0.48;
    if (wx < 0.17 && wy > -0.2 && wy < 0.24) { if (wx > 0.15 || wy < -0.18 || wy > 0.22 || Math.abs(u - 0.5) < 0.012 || Math.abs(wy) < 0.012) return [235, 232, 222]; return [42 + v * 30, 58 + v * 30, 72 + v * 30]; }
    if (wx < 0.3 && wx > 0.19 && wy > -0.2 && wy < 0.24) { const sl = ((wy * 40) % 1 + 1) % 1 < 0.25 ? 0.75 : 1; return [64 * sl, 120 * sl, 110 * sl]; }
    if (v > 0.93) return [200 * n, 196 * n, 186 * n]; return [248 * n, 244 * n, 236 * n]; });
}
function glowTex(N = 128) { return canvasTex(N, (u, v) => { const wx = Math.abs(u - 0.5), wy = v - 0.48; const on = wx < 0.15 && wy > -0.18 && wy < 0.22; return on ? [255, 200, 120] : [0, 0, 0]; }); }

// ---------- geometry helpers ----------
function tint(geo, col) { const c = new T.Color(col), n = geo.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; } geo.setAttribute('color', new T.BufferAttribute(a, 3)); return geo; }
function place(geo, x, y, z, ry = 0, sx = 1, sy = 1, sz = 1) { const m = new T.Matrix4().compose(new T.Vector3(x, y, z), new T.Quaternion().setFromEuler(new T.Euler(0, ry, 0)), new T.Vector3(sx, sy, sz)); return geo.applyMatrix4(m); }
const clean = g => { const n = g.index ? g.toNonIndexed() : g; for (const k of Object.keys(n.attributes)) if (!['position', 'normal', 'uv', 'color'].includes(k)) n.deleteAttribute(k); if (!n.attributes.uv) n.setAttribute('uv', new T.BufferAttribute(new Float32Array(n.attributes.position.count * 2), 2)); return n; };
export const merge = gs => T.mergeGeometries(gs.map(clean));
function wallBox(w, h, d) { // box with UVs in 3 m tiles (window texture)
  const g = new T.BoxGeometry(w, h, d), uv = g.attributes.uv, p = g.attributes.position, nr = g.attributes.normal;
  for (let i = 0; i < uv.count; i++) { const ax = Math.abs(nr.getX(i)) > 0.5; uv.setXY(i, ((ax ? p.getZ(i) : p.getX(i)) + 50) / 3, (p.getY(i) + h / 2) / 3); }
  return g;
}
function prism(w, h, d) { // gable roof, ridge along x
  const hw = w / 2 + 0.4, hd = d / 2 + 0.5, s = new T.Shape(); s.moveTo(-hd, 0); s.lineTo(0, h); s.lineTo(hd, 0); s.lineTo(-hd, 0);
  const g = new T.ExtrudeGeometry(s, { depth: hw * 2, bevelEnabled: false }); g.translate(0, 0, -hw); g.rotateY(Math.PI / 2); return g;
}

// ---------- world builder ----------
export function buildWorld(scene, q, env) {
  const W = { colliders: [], docks: [], slips: [], lights: [], photo: [], update: null };
  const tex = terrainTex(q.tier === 'high' ? 256 : 128);
  const tU = { uS: { value: tex.sand }, uG: { value: tex.grass }, uR: { value: tex.rock }, uNight: { value: 0 } };
  const terrMat = new T.MeshStandardMaterial({ roughness: 0.92, metalness: 0, normalMap: tex.nrm, normalScale: new T.Vector2(0.9, 0.9), envMapIntensity: 0.6 });
  terrMat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, tU);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aW; varying vec3 vW; varying vec3 vTP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvW = aW; vTP = position;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D uS; uniform sampler2D uG; uniform sampler2D uR; varying vec3 vW; varying vec3 vTP;')
      .replace('#include <map_fragment>', `vec2 tuv = vTP.xz / 9.0; vec3 w = vW / max(0.001, vW.x + vW.y + vW.z);
        vec3 cS = texture2D(uS, tuv).rgb, cG = texture2D(uG, tuv * 0.6).rgb, cR = texture2D(uR, vec2(tuv.x + tuv.y, vTP.y / 7.0) * 0.5).rgb;
        vec3 cR2 = texture2D(uR, tuv * 0.4).rgb; cR = mix(cR, cR2, 0.5);
        float wet = smoothstep(0.9, 0.0, vTP.y); diffuseColor.rgb *= (cS * (1.0 - wet * 0.35)) * w.x + cG * w.y + cR * w.z;`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.45, smoothstep(0.9, 0.0, vTP.y) * w.x); roughnessFactor = mix(roughnessFactor, 0.78, w.z);');
  };
  for (const I of PREP) {
    const ext = I.R * 1.05 * 2, seg = Math.round(Math.min(q.tier === 'high' ? 170 : q.tier === 'mid' ? 110 : 70, Math.max(24, ext / (q.tier === 'high' ? 3.6 : 5.5))));
    const g = new T.PlaneGeometry(ext, ext, seg, seg); g.rotateX(-Math.PI / 2); g.translate(I.x, 0, I.z);
    const p = g.attributes.position, wts = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) p.setY(i, H(p.getX(i), p.getZ(i)));
    g.computeVertexNormals(); const nr = g.attributes.normal;
    for (let i = 0; i < p.count; i++) {
      const h = p.getY(i), sl = 1 - nr.getY(i), x = p.getX(i), z = p.getZ(i), n = vnoise(x * 0.05, z * 0.05);
      let rock = smooth(0.32, 0.55, sl + n * 0.12) + (I.kind === 'rock' ? smooth(2, 5, h) * 0.8 : 0) + smooth(38, 55, h) * 0.6;
      let sand = smooth((I.kind === 'palm' ? 3.4 : 2.2) + n * 0.8, 1.0, h); if (I.kind === 'main' && h > 2 && h < 5 && z > -190 && z < -45 && Math.abs(x) < 200) sand = 0.15;
      const grass = Math.max(0, 1 - rock - sand);
      wts[i * 3] = sand; wts[i * 3 + 1] = grass; wts[i * 3 + 2] = Math.min(1, rock);
    }
    g.setAttribute('aW', new T.BufferAttribute(wts, 3));
    const m = new T.Mesh(g, terrMat); m.receiveShadow = true; m.castShadow = q.tier === 'high'; scene.add(m);
  }
  // ----- vegetation (instanced) -----
  const rnd = (() => { let s = 99; return () => (s = (s * 16807) % 2147483647) / 2147483647; })();
  const spots = (n, test, tries = n * 30) => { const out = []; for (let i = 0; i < tries && out.length < n; i++) { const I = PREP[Math.floor(rnd() * 9)], a = rnd() * 6.283, r = Math.sqrt(rnd()) * Math.max(I.rx, I.rz); const x = I.x + Math.cos(a) * r, z = I.z + Math.sin(a) * r, h = H(x, z); if (test(h, x, z, I)) out.push([x, h, z]); } return out; };
  const slope = (x, z) => Math.hypot(H(x + 2, z) - H(x - 2, z), H(x, z + 2) - H(x, z - 2)) / 4;
  const inTown = (x, z) => Math.abs(x) < 205 && z > -190 && z < -40;
  // palms
  const trunk = new T.CylinderGeometry(0.16, 0.26, 7, 7, 10, true); { const p = trunk.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i) + 3.5, k = 1 + Math.sin(y * 9) * 0.07; p.setX(i, p.getX(i) * k + y * y * 0.035); p.setZ(i, p.getZ(i) * k); p.setY(i, y); } trunk.computeVertexNormals(); }
  const fr = []; for (let i = 0; i < 8; i++) { const f = new T.PlaneGeometry(0.9, 3.6, 1, 6); f.translate(0, 1.8, 0); const p = f.attributes.position; for (let j = 0; j < p.count; j++) { const y = p.getY(j); p.setZ(j, -y * y * 0.11 - Math.abs(p.getX(j)) * 0.3); } f.rotateX(-Math.PI / 2 + 0.55); f.rotateY(i / 8 * Math.PI * 2 + rnd() * 0.3); f.translate(1.715, 7, 0); fr.push(f); }
  const frond = T.mergeGeometries(fr);
  const leafTex = canvasTex(128, (u, v) => { const mid = Math.abs(u - 0.5); const leaflet = ((v * 22) % 1); const w = 0.5 * (1 - Math.pow(Math.abs(v - 0.45) * 1.9, 2)); const on = mid < 0.03 || (mid < w && Math.abs(leaflet - mid * 1.4) < 0.33); return on ? [60 + v * 50, 120 + v * 40, 40, 255] : [40, 80, 30, 0]; });
  leafTex.wrapS = leafTex.wrapT = T.ClampToEdgeWrapping;
  const sway = { value: 0 };
  const palmMats = [new T.MeshStandardMaterial({ color: 0x8a6f52, roughness: 0.95, map: tex.rock }), new T.MeshStandardMaterial({ map: leafTex, alphaTest: 0.5, side: T.DoubleSide, roughness: 0.7 })];
  palmMats[1].onBeforeCompile = sh => { sh.uniforms.uSway = sway; sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uSway;').replace('#include <begin_vertex>', `#include <begin_vertex>
    float ph = 0.0;
    #ifdef USE_INSTANCING
      ph = instanceMatrix[3].x * 0.07 + instanceMatrix[3].z * 0.05;
    #endif
    float tip = max(0.0, length(position.xz) - 0.4); transformed.y += sin(uSway * 1.7 + ph + tip) * 0.12 * tip; transformed.x += sin(uSway * 1.1 + ph) * 0.06 * tip;`); };
  const palmP = spots(q.tier === 'low' ? 110 : q.tier === 'mid' ? 190 : 300, (h, x, z, I) => h > 1.2 && h < 14 && slope(x, z) < 0.35 && (I.kind !== 'rock') && !inTown(x, z) && (I.kind === 'palm' || h < 6 || rnd() < 0.25));
  const pT = new T.InstancedMesh(trunk, palmMats[0], palmP.length), pF = new T.InstancedMesh(frond, palmMats[1], palmP.length), m4 = new T.Matrix4(), qq = new T.Quaternion(), sc = new T.Vector3(), v3 = new T.Vector3();
  palmP.forEach(([x, h, z], i) => { const s = 0.75 + rnd() * 0.55; m4.compose(v3.set(x, h - 0.2, z), qq.setFromEuler(new T.Euler(0, rnd() * 6.28, 0)), sc.set(s, s * (0.85 + rnd() * 0.4), s)); pT.setMatrixAt(i, m4); pF.setMatrixAt(i, m4); });
  pT.castShadow = pF.castShadow = q.tier !== 'low'; scene.add(pT, pF);
  // pines + broadleaf
  const pine = merge([tint(new T.CylinderGeometry(0.2, 0.3, 2.4, 6).translate(0, 1.2, 0), 0x5a4030), tint(new T.ConeGeometry(2.2, 3.6, 8).translate(0, 3.4, 0), 0x2f5a2c), tint(new T.ConeGeometry(1.7, 3.0, 8).translate(0, 5.0, 0), 0x356b33), tint(new T.ConeGeometry(1.1, 2.4, 8).translate(0, 6.5, 0), 0x3d7a3a)]);
  const leafy = merge([tint(new T.CylinderGeometry(0.22, 0.32, 2.6, 6).translate(0, 1.3, 0), 0x6b4f36), tint(new T.IcosahedronGeometry(1.9, 1).translate(0, 3.6, 0), 0x4e8a3a), tint(new T.IcosahedronGeometry(1.4, 1).translate(1.1, 3.0, 0.5), 0x5c9a42), tint(new T.IcosahedronGeometry(1.3, 1).translate(-1.0, 3.2, -0.6), 0x467e34)]);
  const treeMat = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, flatShading: true });
  for (const [geo, n, test] of [[pine, q.tier === 'low' ? 160 : 380, (h, x, z, I) => h > 14 && slope(x, z) < 0.7 && (I.kind === 'green' || I.kind === 'main')], [leafy, q.tier === 'low' ? 90 : 220, (h, x, z, I) => h > 5 && h < 22 && slope(x, z) < 0.5 && I.kind !== 'rock' && !inTown(x, z)]]) {
    const P = spots(n, test), im = new T.InstancedMesh(geo, treeMat, P.length);
    P.forEach(([x, h, z], i) => { const s = 0.8 + rnd() * 0.7; m4.compose(v3.set(x, h - 0.3, z), qq.setFromEuler(new T.Euler(0, rnd() * 6.28, 0)), sc.set(s, s, s)); im.setMatrixAt(i, m4); });
    im.castShadow = q.tier === 'high'; im.receiveShadow = true; scene.add(im);
  }
  // shore rocks
  const rg = new T.IcosahedronGeometry(1, 1); { const p = rg.attributes.position; for (let i = 0; i < p.count; i++) { v3.fromBufferAttribute(p, i); const k = 0.7 + vnoise(v3.x * 2 + 5, v3.y * 2 + v3.z) * 0.6; p.setXYZ(i, v3.x * k, v3.y * k * 0.7, v3.z * k); } rg.computeVertexNormals(); }
  const rockMat = new T.MeshStandardMaterial({ color: 0x8a8580, map: tex.rock, normalMap: tex.nrm, roughness: 0.85 });
  const RP = spots(q.tier === 'low' ? 120 : 260, (h) => h > -2.5 && h < 2.5);
  const bwP = []; for (let z = -58; z < 50; z += 3.2) bwP.push([244 + (rnd() - 0.5) * 6, 0.2, z]);
  const rocks = new T.InstancedMesh(rg, rockMat, RP.length + bwP.length);
  [...RP, ...bwP].forEach(([x, h, z], i) => { const s = i >= RP.length ? 3 + rnd() * 1.5 : 0.8 + rnd() * 2.6; m4.compose(v3.set(x, h, z), qq.setFromEuler(new T.Euler(rnd(), rnd() * 6, rnd())), sc.set(s, s, s)); rocks.setMatrixAt(i, m4); });
  rocks.castShadow = q.tier === 'high'; rocks.receiveShadow = true; scene.add(rocks);

  // ----- harbor town -----
  const walls = [], roofs = [], ROOFC = [0xb4532e, 0xc2643a, 0xa84a2a, 0x9a5a3a, 0x7a4a3a], WALLC = [0xffffff, 0xf3e6c8, 0xe9c48e, 0xf2b6a0, 0xb9d8e8, 0xc4e2c6, 0xf5d77a, 0xe6e0f0];
  const town = [];
  for (let row = 0; row < 4; row++) for (let x = -185; x < 185;) {
    const w = 6 + rnd() * 5, d = 6 + rnd() * 3, fl = 1 + Math.floor(rnd() * (row < 2 ? 3 : 2)), h = fl * 3, z = -60 - row * 26 - rnd() * 4;
    if (Math.abs(x + w / 2 - 10) < 9 && row === 1) { x += 18; continue; } // plaza
    const y = H(x + w / 2, z) - 0.4; town.push({ x: x + w / 2, z, w, d, h, y });
    walls.push(tint(wallBox(w, h + 0.4, d).translate(x + w / 2, y + h / 2 + 0.2, z), WALLC[Math.floor(rnd() * WALLC.length)]));
    if (rnd() < 0.8) roofs.push(tint(prism(w, 1.6 + rnd(), d).translate(x + w / 2, y + h + 0.4, z), ROOFC[Math.floor(rnd() * ROOFC.length)]));
    else { roofs.push(tint(new T.BoxGeometry(w + 0.3, 0.5, d + 0.3).translate(x + w / 2, y + h + 0.6, z), 0xd8d0c0)); }
    x += w + 0.6 + rnd() * 2;
  }
  // bell tower + harbor office
  walls.push(tint(wallBox(6, 20, 6).translate(10, H(10, -88) + 10, -88), 0xf6efe0)); roofs.push(tint(new T.ConeGeometry(4.6, 6, 4).rotateY(Math.PI / 4).translate(10, H(10, -88) + 23, -88), 0x3c6e8a));
  const wallMat = new T.MeshStandardMaterial({ map: plasterTex(), vertexColors: true, roughness: 0.9, emissiveMap: glowTex(), emissive: 0xffc070, emissiveIntensity: 0 });
  const roofMat = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.75, flatShading: true });
  const townW = new T.Mesh(merge(walls), wallMat), townR = new T.Mesh(merge(roofs), roofMat);
  townW.castShadow = townR.castShadow = q.tier !== 'low'; townW.receiveShadow = true; scene.add(townW, townR);
  // quay wall
  const quay = new T.Mesh(new T.BoxGeometry(400, 7, 4), new T.MeshStandardMaterial({ color: 0xa49a88, map: tex.rock, roughness: 0.9 })); quay.position.set(0, -1.6, -49); quay.receiveShadow = true; scene.add(quay);
  // street lamps (glow at night)
  const lampP = []; for (let x = -180; x <= 180; x += 24) lampP.push([x, H(x, -54), -54]);
  const lampGeo = merge([tint(new T.CylinderGeometry(0.08, 0.1, 4, 6).translate(0, 2, 0), 0x2a2a2a), tint(new T.SphereGeometry(0.3, 8, 6).translate(0, 4.1, 0), 0xfff2c0)]);
  const lampMat = new T.MeshStandardMaterial({ vertexColors: true, emissive: 0xffd590, emissiveIntensity: 0, roughness: 0.5 });
  const lamps = new T.InstancedMesh(lampGeo, lampMat, lampP.length); lampP.forEach(([x, y, z], i) => { m4.makeTranslation(x, y, z); lamps.setMatrixAt(i, m4); }); scene.add(lamps);

  // ----- docks / piers -----
  const woodT = woodTex(256), deckGs = [], postP = [], bollP = [], crateP = [];
  const pier = (x0, z0, x1, z1, w = 4) => { const L = Math.hypot(x1 - x0, z1 - z0), a = Math.atan2(x1 - x0, z1 - z0), g = new T.BoxGeometry(w, 0.35, L), uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * w / 4, uv.getY(i) * L / 6); g.rotateY(a); g.translate((x0 + x1) / 2, 1.25, (z0 + z1) / 2); deckGs.push(g);
    for (let s = 0; s <= L; s += 4) for (const sd of [-1, 1]) { const px = x0 + Math.sin(a) * s + Math.cos(a) * sd * (w / 2 - 0.2), pz = z0 + Math.cos(a) * s - Math.sin(a) * sd * (w / 2 - 0.2); postP.push([px, pz]); if (s % 12 === 0 && s > 0) bollP.push([px, pz]); }
    W.colliders.push({ type: 'rect', cx: (x0 + x1) / 2, cz: (z0 + z1) / 2, hx: w / 2 + 0.3, hz: L / 2, a }); return { a, L }; };
  // dock helper: march from island center toward dir until water, then a 36 m pier
  const DOCKS = [['Port Mariel', 0, 0, 0], ['Palm Key', 2, 1.35, 0], ['Cedar Bluff', 4, 0.6, 0], ['Twin Sisters', 5, -1.9, 0], ['Far Light', 7, Math.PI + 0.25, 0], ['Coral Cay', 8, -1.5, 0], ['Gull Rock', 1, -2.6, 0]];
  for (const [name, ii, dir] of DOCKS) {
    let x0, z0, x1, z1;
    if (name === 'Port Mariel') { x0 = -60; z0 = -47; x1 = -60; z1 = -6; }
    else { const I = PREP[ii]; let r = 0; while (r < 400 && H(I.x + Math.sin(dir) * r, I.z + Math.cos(dir) * r) > 0.2) r += 2; x0 = I.x + Math.sin(dir) * (r - 6); z0 = I.z + Math.cos(dir) * (r - 6); x1 = I.x + Math.sin(dir) * (r + 34); z1 = I.z + Math.cos(dir) * (r + 34); }
    const { a } = pier(x0, z0, x1, z1); const side = 9.5;
    const d = { name, x: x1 - Math.sin(a) * 6 + Math.cos(a) * side, z: z1 - Math.cos(a) * 6 - Math.sin(a) * side, a, x1, z1 }; W.docks.push(d);
    for (let k = 0; k < 4; k++) crateP.push([x0 + Math.sin(a) * (4 + k * 1.6) + Math.cos(a) * 1.1, z0 + Math.cos(a) * (4 + k * 1.6) - Math.sin(a) * 1.1]);
  }
  pier(20, -47, 20, -12); pier(-140, -47, -140, -16);
  // marina finger slips (docking challenges) east of the piers
  pier(90, -47.5, 190, -47.5, 3); // walkway along quay
  for (let i = 0; i < 6; i++) { const x = 100 + i * 16; pier(x, -46, x, -24, 2.2); if (i < 5) W.slips.push({ name: 'Slip B' + (i + 1), x: x + 8, z: -36, a: Math.PI, w: 12.6, l: 20 }); }
  // parked boats in some slips (simple hull shapes) are added by the main module
  const deck = new T.Mesh(merge(deckGs), new T.MeshStandardMaterial({ map: woodT, roughness: 0.85 })); deck.receiveShadow = true; deck.castShadow = q.tier === 'high'; scene.add(deck);
  const posts = new T.InstancedMesh(new T.CylinderGeometry(0.22, 0.24, 6, 7).translate(0, -1.2, 0), new T.MeshStandardMaterial({ color: 0x5b4632, roughness: 0.9, map: woodT }), postP.length);
  postP.forEach(([x, z], i) => { m4.makeTranslation(x, 0, z); posts.setMatrixAt(i, m4); W.colliders.push({ type: 'circ', x, z, r: 0.3 }); }); scene.add(posts);
  const bolls = new T.InstancedMesh(merge([new T.CylinderGeometry(0.16, 0.2, 0.45, 10).translate(0, 1.65, 0), new T.CylinderGeometry(0.26, 0.26, 0.08, 10).translate(0, 1.9, 0)]), new T.MeshStandardMaterial({ color: 0x23262b, metalness: 0.7, roughness: 0.35 }), bollP.length);
  bollP.forEach(([x, z], i) => { m4.makeTranslation(x, 0, z); bolls.setMatrixAt(i, m4); }); scene.add(bolls);
  const crates = new T.InstancedMesh(new T.BoxGeometry(1.1, 1.1, 1.1).translate(0, 1.95, 0), new T.MeshStandardMaterial({ map: woodTex(128, [170, 120, 70]), roughness: 0.85 }), crateP.length);
  crateP.forEach(([x, z], i) => { m4.compose(v3.set(x, 0, z), qq.setFromEuler(new T.Euler(0, rnd(), 0)), sc.set(1, 1, 1)); crates.setMatrixAt(i, m4); }); crates.castShadow = true; scene.add(crates);

  // ----- lighthouses -----
  const stripe = (c1, c2) => canvasTex(64, (u, v) => (Math.floor(v * 5) % 2 ? c1 : c2));
  const beamMat = new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide, uniforms: { uO: { value: 0 } },
    vertexShader: 'varying float vY; void main(){ vY = position.y; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: 'uniform float uO; varying float vY; void main(){ float a = (1.0 - clamp(vY/140.0, 0., 1.)) * uO; gl_FragColor = vec4(1., .92, .7, a*0.35); }' });
  const glassMat = new T.MeshStandardMaterial({ color: 0xfff1c8, emissive: 0xffd27a, emissiveIntensity: 0.2, roughness: 0.1, metalness: 0.2, transparent: true, opacity: 0.85 });
  const lighthouse = (x, z, s, c1, c2, cap, name) => {
    const g = new T.Group(), y0 = Math.max(0.5, H(x, z)) - 0.5; g.position.set(x, y0, z); g.scale.setScalar(s);
    const st = (geo, mat, y) => { const m = new T.Mesh(geo, mat); m.position.y = y; m.castShadow = true; m.receiveShadow = true; g.add(m); return m; };
    st(new T.CylinderGeometry(3.4, 3.8, 2, 16), rockMat, 1);
    st(new T.CylinderGeometry(1.7, 2.6, 16, 20, 1, true), new T.MeshStandardMaterial({ map: stripe(c1, c2), roughness: 0.6, side: T.DoubleSide }), 10);
    st(new T.CylinderGeometry(2.5, 2.3, 0.4, 20), new T.MeshStandardMaterial({ color: 0x2a2d33, metalness: 0.6, roughness: 0.4 }), 18.2);
    for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2; const r = st(new T.CylinderGeometry(0.04, 0.04, 1, 4), new T.MeshStandardMaterial({ color: 0x222 }), 18.9); r.position.x = Math.cos(a) * 2.35; r.position.z = Math.sin(a) * 2.35; }
    st(new T.TorusGeometry(2.35, 0.05, 4, 32).rotateX(Math.PI / 2), new T.MeshStandardMaterial({ color: 0x222 }), 19.4);
    const lamp = st(new T.CylinderGeometry(1.3, 1.3, 2.2, 12), glassMat, 19.6);
    st(new T.SphereGeometry(1.45, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), new T.MeshStandardMaterial({ color: cap, metalness: 0.5, roughness: 0.35 }), 20.7);
    const beam = new T.Group(); beam.position.y = 19.6; g.add(beam);
    for (const sd of [0, Math.PI]) { const b = new T.Mesh(new T.ConeGeometry(14, 140, 16, 1, true).translate(0, 70, 0).rotateZ(-Math.PI / 2), beamMat); b.rotation.y = sd; beam.add(b); }
    scene.add(g); W.lights.push({ g, beam, lamp }); W.colliders.push({ type: 'circ', x, z, r: 4 * s });
    W.photo.push({ id: 'lh_' + name.replace(/\W/g, ''), name: name, x, y: y0 + 18 * s, z, range: 230 }); return g;
  };
  lighthouse(398, 222, 1, [235, 50, 45], [250, 248, 240], 0xb52a22, 'Gull Rock Lighthouse');
  { const I = PREP[4], x = I.x + 120, z = I.z + 40; lighthouse(x, z, 1.1, [250, 250, 245], [30, 34, 40], 0x1d2228, 'Cedar Bluff Light'); }
  lighthouse(-236, 1092, 0.9, [250, 248, 240], [240, 190, 40], 0x3a6a3a, 'Far Light');
  lighthouse(246, 48, 0.45, [60, 160, 80], [245, 245, 240], 0x2e7d32, 'Harbor Light');
  // ----- sea arch -----
  { const ag = new T.TorusGeometry(17, 5, 12, 30, Math.PI), p = ag.attributes.position; for (let i = 0; i < p.count; i++) { v3.fromBufferAttribute(p, i); const k = 1 + (fbm(v3.x * 0.15 + 4, v3.y * 0.15 + v3.z * 0.1, 3) - 0.5) * 0.5; p.setXYZ(i, v3.x + (k - 1) * 4, v3.y * (0.95 + (k - 1) * 0.3), v3.z * k); } ag.computeVertexNormals();
    const arch = new T.Group(); arch.position.set(250, -4, 600); arch.rotation.y = 0.3; const am = new T.Mesh(ag, rockMat); am.castShadow = am.receiveShadow = true; arch.add(am);
    for (const s of [-1, 1]) { const leg = new T.Mesh(new T.CylinderGeometry(5.2, 7, 12, 10), rockMat); leg.position.set(s * 17, -2, 0); arch.add(leg); const lx = 250 + Math.cos(0.3) * s * 17, lz = 600 - Math.sin(0.3) * s * 17; W.colliders.push({ type: 'circ', x: lx, z: lz, r: 6.5 }); }
    scene.add(arch); W.arch = { x: 250, z: 600, a: 0.3 }; W.photo.push({ id: 'arch', name: 'Sea Arch', x: 250, y: 8, z: 600, range: 200 }); }
  W.photo.push({ id: 'town', name: 'Port Mariel Waterfront', x: 0, y: 8, z: -80, range: 260, minDist: 90 });

  // ----- buoys (instanced, bob on the waves) -----
  const buoyG = {
    red: merge([tint(new T.CylinderGeometry(0.55, 0.7, 1.6, 12).translate(0, 0.6, 0), 0xc62828), tint(new T.CylinderGeometry(0.75, 0.75, 0.25, 12).translate(0, -0.15, 0), 0x263238), tint(new T.CylinderGeometry(0.05, 0.05, 1.2, 4).translate(0, 1.9, 0), 0x333333), tint(new T.SphereGeometry(0.16, 8, 6).translate(0, 2.55, 0), 0xff6a5a)]),
    green: merge([tint(new T.ConeGeometry(0.7, 1.9, 12).translate(0, 0.75, 0), 0x2e7d32), tint(new T.CylinderGeometry(0.75, 0.75, 0.25, 12).translate(0, -0.15, 0), 0x263238), tint(new T.SphereGeometry(0.16, 8, 6).translate(0, 1.95, 0), 0x6aff8a)]),
    orange: merge([tint(new T.SphereGeometry(0.75, 16, 12).translate(0, 0.35, 0), 0xff6d00), tint(new T.CylinderGeometry(0.77, 0.77, 0.2, 16).translate(0, 0.45, 0), 0xffffff), tint(new T.CylinderGeometry(0.06, 0.06, 1.1, 5).translate(0, 1.4, 0), 0xffffff), tint(new T.BoxGeometry(0.02, 0.45, 0.6).translate(0, 1.75, 0.3), 0xffd23f)]),
    mark: merge([tint(new T.CylinderGeometry(0.9, 1.2, 4.2, 14).translate(0, 1.9, 0), 0xffd23f), tint(new T.CylinderGeometry(0.92, 0.92, 0.6, 14).translate(0, 3.2, 0), 0x212121), tint(new T.ConeGeometry(0.9, 0.9, 14).translate(0, 4.45, 0), 0xffd23f)]),
  };
  const buoyMat = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.4, metalness: 0.05 });
  const BU = {}; for (const k in buoyG) { const im = new T.InstancedMesh(buoyG[k], buoyMat, 64); im.count = 0; im.castShadow = true; im.frustumCulled = false; scene.add(im); BU[k] = { im, list: [] }; }
  W.addBuoy = (kind, x, z) => { const b = BU[kind]; const o = { x, z, ph: rnd() * 6.28, i: b.list.length }; b.list.push(o); b.im.count = b.list.length; return o; };
  W.clearBuoys = kind => { BU[kind].list = []; BU[kind].im.count = 0; };
  // fixed channel markers around the harbor mouth + scattered hazards
  for (let i = 0; i < 4; i++) { W.addBuoy('red', -150 + i * 0, 70 + i * 50); W.addBuoy('green', 150, 70 + i * 50); }
  for (const [x, z] of [[300, 420], [-300, 600], [600, 250], [-560, 60], [480, 900]]) W.addBuoy(Math.random() < 0.5 ? 'red' : 'green', x, z);

  // ----- seagulls (instanced, wing flap in shader) -----
  const gullParts = [tint(new T.CapsuleGeometry(0.16, 0.6, 3, 6).rotateX(Math.PI / 2), 0xf6f6f2), tint(new T.SphereGeometry(0.15, 6, 5).translate(0, 0.08, 0.42), 0xffffff), tint(new T.ConeGeometry(0.05, 0.22, 4).rotateX(Math.PI / 2).translate(0, 0.06, 0.62), 0xf2b630)];
  for (const s of [-1, 1]) { const w = new T.PlaneGeometry(1.25, 0.42, 3, 1); w.translate(s * 0.68, 0, 0); const p = w.attributes.position, c = new Float32Array(p.count * 3); for (let i = 0; i < p.count; i++) { const tip = Math.abs(p.getX(i)) > 1.0; c.set(tip ? [0.15, 0.15, 0.17] : [0.78, 0.8, 0.84], i * 3); } w.setAttribute('color', new T.BufferAttribute(c, 3)); w.rotateX(-Math.PI / 2); gullParts.push(w); }
  const gullMat = new T.MeshStandardMaterial({ vertexColors: true, side: T.DoubleSide, roughness: 0.8 });
  gullMat.onBeforeCompile = sh => { sh.uniforms.uSway = sway; sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uSway;').replace('#include <begin_vertex>', `#include <begin_vertex>
    float gp = 0.0;
    #ifdef USE_INSTANCING
      gp = instanceMatrix[3].x * 0.3 + instanceMatrix[3].z * 0.2;
    #endif
    float ax = abs(position.x); float fl = sin(uSway * 7.0 + gp) * 0.55 + 0.15; transformed.y += ax * fl - max(0.0, ax - 0.8) * fl * 0.6;`); };
  const NG = q.tier === 'low' ? 8 : 16, gulls = new T.InstancedMesh(merge(gullParts), gullMat, NG); gulls.frustumCulled = false; scene.add(gulls);
  const gullS = Array.from({ length: NG }, (_, i) => { const I = PREP[i % 9]; return { cx: I.x + (rnd() - 0.5) * 60, cz: I.z + (rnd() - 0.5) * 60, r: 30 + rnd() * 60, h: 18 + rnd() * 25, sp: (0.15 + rnd() * 0.15) * (rnd() < 0.5 ? -1 : 1), a: rnd() * 6.28 }; });

  // ----- dolphins & whale -----
  const marineMat = new T.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.32, clearcoat: 0.6, clearcoatRoughness: 0.3 });
  const marine = (len, top, belly) => {
    const prof = []; for (let i = 0; i <= 16; i++) { const t = i / 16, r = Math.sin(Math.pow(t, 0.8) * Math.PI) * (t < 0.15 ? 0.85 : 1) * 0.11 * len + 0.004 * len; prof.push(new T.Vector2(r, (t - 0.5) * len)); }
    const body = new T.LatheGeometry(prof, 14); body.rotateX(Math.PI / 2); body.scale(1, 0.85, 1);
    const p = body.attributes.position, c = new Float32Array(p.count * 3), ct = new T.Color(top), cb = new T.Color(belly);
    for (let i = 0; i < p.count; i++) { const k = smooth(0.02 * len, -0.06 * len, p.getY(i)); c.set([ct.r + (cb.r - ct.r) * k, ct.g + (cb.g - ct.g) * k, ct.b + (cb.b - ct.b) * k], i * 3); }
    body.setAttribute('color', new T.BufferAttribute(c, 3));
    const fin = new T.Shape(); fin.moveTo(0, 0); fin.quadraticCurveTo(0.05 * len, 0.12 * len, -0.06 * len, 0.14 * len); fin.quadraticCurveTo(-0.07 * len, 0.06 * len, -0.12 * len, 0); fin.lineTo(0, 0);
    const dors = tint(new T.ExtrudeGeometry(fin, { depth: 0.012 * len, bevelEnabled: false }).rotateY(-Math.PI / 2).translate(0.006 * len, 0.07 * len, 0.02 * len), top);
    const fl = new T.Shape(); fl.moveTo(0, 0); fl.quadraticCurveTo(0.14 * len, 0.05 * len, 0.16 * len, -0.04 * len); fl.quadraticCurveTo(0.06 * len, -0.02 * len, 0, -0.03 * len); fl.lineTo(0, 0);
    const fR = new T.ExtrudeGeometry(fl, { depth: 0.01 * len, bevelEnabled: false }).rotateX(Math.PI / 2), fL = fR.clone().scale(-1, 1, 1);
    const flukes = tint(merge([fR, fL]).translate(0, 0, -0.5 * len), top);
    const pecs = tint(merge([fR.clone().scale(0.5, 1, 0.5).rotateZ(-0.4).translate(0.07 * len, -0.04 * len, 0.18 * len), fL.clone().scale(0.5, 1, 0.5).rotateZ(0.4).translate(-0.07 * len, -0.04 * len, 0.18 * len)]), top);
    const eye = tint(merge([new T.SphereGeometry(0.008 * len, 6, 4).translate(0.07 * len, 0.02 * len, 0.36 * len), new T.SphereGeometry(0.008 * len, 6, 4).translate(-0.07 * len, 0.02 * len, 0.36 * len)]), 0x111111);
    const m = new T.Mesh(merge([body, dors, flukes, pecs, eye]), marineMat); m.castShadow = true; return m;
  };
  const dolphins = [0, 1, 2].map(i => { const m = marine(2.6, 0x5d6f80, 0xdfe6ea); m.visible = false; scene.add(m); return { m, ph: i * 1.9, side: i % 2 ? 1 : -1, off: 6 + i * 3.5, lead: 4 + i * 4 }; });
  const whale = marine(15, 0x2f3a46, 0xc9d2d8); whale.visible = false; scene.add(whale);
  const spray = new Particles(scene, 300, { tex: softDot(), color: 0xf2f8ff, gravity: -6, drag: 0.8, alpha: 0.7, scale: 260 });
  const WH = { x: 520, z: 980, a: 1.2, ph: 0, t: 0, state: 'surf' };
  const pod = { on: false, t: 0, cool: 25 };
  W.photo.push({ id: 'whale', name: 'Humpback Whale', dyn: () => WH.state === 'surf' || WH.state === 'dive' ? WH : null, range: 170 });
  W.photo.push({ id: 'dolphins', name: 'Dolphin Pod', dyn: () => pod.on ? pod.at : null, range: 60 });
  W.whale = WH; W.pod = pod;

  // ----- per-frame -----
  const tmpM = new T.Matrix4(), e3 = new T.Euler();
  W.update = (dt, t, night, boat) => {
    sway.value = t; beamMat.uniforms.uO.value = night; glassMat.emissiveIntensity = 0.3 + night * 4;
    wallMat.emissiveIntensity = night * 1.1; lampMat.emissiveIntensity = night * 3;
    for (const L of W.lights) L.beam.rotation.y = t * 0.9;
    for (const k in BU) { const b = BU[k]; for (const o of b.list) { const h = Waves.height(o.x, o.z), hx = Waves.height(o.x + 1, o.z) - h, hz = Waves.height(o.x, o.z + 1) - h;
      e3.set(hz * 0.8 + Math.sin(t * 1.3 + o.ph) * 0.05, 0, -hx * 0.8, 'XYZ'); tmpM.compose(v3.set(o.x, h - 0.1 + Math.sin(t * 2 + o.ph) * 0.05, o.z), qq.setFromEuler(e3), sc.set(1, 1, 1)); b.im.setMatrixAt(o.i, tmpM); } b.im.instanceMatrix.needsUpdate = true; }
    gullS.forEach((g, i) => { g.a += g.sp * dt; const x = g.cx + Math.cos(g.a) * g.r, z = g.cz + Math.sin(g.a) * g.r, y = g.h + Math.sin(t * 0.5 + i) * 3; tmpM.compose(v3.set(x, y, z), qq.setFromEuler(e3.set(0, -g.a - (g.sp > 0 ? 0 : Math.PI), (g.sp > 0 ? -0.3 : 0.3))), sc.set(1, 1, 1)); gulls.setMatrixAt(i, tmpM); });
    gulls.instanceMatrix.needsUpdate = true;
    // whale: surface cruise → dive → hidden → resurface
    WH.t += dt; const wf = { x: Math.sin(WH.a), z: Math.cos(WH.a) };
    if (WH.state === 'surf') { WH.x += wf.x * 2.2 * dt; WH.z += wf.z * 2.2 * dt; WH.a += Math.sin(t * 0.05) * 0.02 * dt; const hh = Waves.height(WH.x, WH.z); whale.position.set(WH.x, hh - 1.1 + Math.sin(WH.t * 0.6) * 0.25, WH.z); whale.rotation.set(Math.sin(WH.t * 0.6) * 0.04, WH.a, 0);
      if ((WH.t % 7) < dt) for (let i = 0; i < 40; i++) spray.emit(WH.x + wf.x * 4, hh + 1.5, WH.z + wf.z * 4, (Math.random() - 0.5) * 1.5, 7 + Math.random() * 4, (Math.random() - 0.5) * 1.5, 1.6, 1.2 + Math.random());
      if (WH.t > 26) { WH.state = 'dive'; WH.t = 0; } }
    else if (WH.state === 'dive') { const k = WH.t / 5; whale.rotation.x = k * 1.3; whale.position.y = Waves.height(WH.x, WH.z) - 1.2 - k * 9; WH.x += wf.x * 2 * dt; WH.z += wf.z * 2 * dt; whale.position.x = WH.x; whale.position.z = WH.z; if (WH.t > 5) { WH.state = 'deep'; WH.t = 0; } }
    else if (WH.state === 'deep') { whale.position.y = -30; if (WH.t > 22) { WH.state = 'surf'; WH.t = 0; WH.a += (Math.random() - 0.5) * 2; const dx = WH.x - 560, dz = WH.z - 980; if (Math.hypot(dx, dz) > 220) WH.a = Math.atan2(-dx, -dz); whale.rotation.x = 0; } }
    whale.visible = WH.state !== 'deep';
    // dolphin pod escorts a moving boat in open water now and then
    pod.cool -= dt;
    if (!pod.on && pod.cool < 0 && boat && boat.speed > 4 && H(boat.x, boat.z) < -12) { pod.on = true; pod.t = 0; }
    if (pod.on) { pod.t += dt; const bf = { x: Math.sin(boat.yaw), z: Math.cos(boat.yaw) }, rt = { x: bf.z, z: -bf.x };
      pod.at = { x: boat.x + bf.x * 8, y: 0, z: boat.z + bf.z * 8 };
      for (const d of dolphins) { d.ph += dt * (2.1 + boat.speed * 0.05); const c = d.ph % (Math.PI * 2), jump = c < Math.PI * 0.9;
        const x = boat.x + bf.x * d.lead + rt.x * d.off * d.side, z = boat.z + bf.z * d.lead + rt.z * d.off * d.side, hh = Waves.height(x, z);
        const y = jump ? hh - 0.6 + Math.sin(c / 0.9) * 2.4 : hh - 1.4; d.m.position.set(x, y, z); d.m.rotation.set(jump ? -Math.cos(c / 0.9) * 0.8 : 0, boat.yaw, 0, 'YXZ'); d.m.visible = true;
        if (jump && (c < 0.08 || Math.abs(c - Math.PI * 0.9) < 0.08)) for (let i = 0; i < 6; i++) spray.emit(x, hh, z, (Math.random() - 0.5) * 2, 2 + Math.random() * 2, (Math.random() - 0.5) * 2, 0.9, 0.5); }
      if (pod.t > 24 || H(boat.x, boat.z) > -6) { pod.on = false; pod.cool = 70 + Math.random() * 40; dolphins.forEach(d => d.m.visible = false); } }
    spray.update(dt);
  };
  // collision against terrain + props: returns {nx,nz,depth} for point (x,z) with radius r, or null
  W.hit = (x, z, r, draft = 0.7) => {
    const h = H(x, z); if (h > -draft) { const gx = H(x + 1.5, z) - H(x - 1.5, z), gz = H(x, z + 1.5) - H(x, z - 1.5), l = Math.hypot(gx, gz) || 1; return { nx: -gx / l, nz: -gz / l, d: Math.min(1.5, (h + draft) * 0.5 + 0.1) }; }
    for (const c of W.colliders) {
      if (c.type === 'circ') { const dx = x - c.x, dz = z - c.z, dd = Math.hypot(dx, dz); if (dd < c.r + r && dd > 1e-4) return { nx: dx / dd, nz: dz / dd, d: c.r + r - dd }; }
      else { const dx = x - c.cx, dz = z - c.cz, ca = Math.cos(c.a), sa = Math.sin(c.a), lx = dx * ca - dz * sa, lz = dx * sa + dz * ca;
        if (Math.abs(lx) < c.hx + r && Math.abs(lz) < c.hz + r) { const px = c.hx + r - Math.abs(lx), pz = c.hz + r - Math.abs(lz); let nlx = 0, nlz = 0, d; if (px < pz) { nlx = Math.sign(lx) || 1; d = px; } else { nlz = Math.sign(lz) || 1; d = pz; } return { nx: nlx * ca + nlz * sa, nz: -nlx * sa + nlz * ca, d }; } }
    }
    return null;
  };
  W.town = town; W.woodT = woodT;
  return W;
}

// ---------- top-down map image ----------
export function mapCanvas(hg, N) {
  const c = document.createElement('canvas'); c.width = c.height = N; const g = c.getContext('2d'), img = g.createImageData(N, N), d = img.data;
  for (let i = 0; i < N * N; i++) { const h = hg[i], o = i * 4; let col;
    if (h < 0) { const k = smooth(-24, -0.5, h); col = [14 + k * 40, 70 + k * 110, 110 + k * 80]; }
    else if (h < 2.2) col = [232, 214, 160]; else if (h < 30) col = [96 - h, 150 - h * 1.2, 70]; else col = [140, 136, 126];
    d[o] = col[0]; d[o + 1] = col[1]; d[o + 2] = col[2]; d[o + 3] = 255; }
  g.putImageData(img, 0, 0); return c;
}
