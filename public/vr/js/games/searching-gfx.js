// Searching — graphics core (adapted from the VoxelRush HQ pipeline): quality tiers, renderer + post, sky/env, procedural PBR textures.
import { T } from '../three-hq-load.js?v=1';
export { T };

// ---------- quality ----------
const COARSE = matchMedia('(pointer: coarse)').matches;
export function autoTier() {
  const q = new URLSearchParams(location.search).get('q'); if (q) return q;
  try { const gl = document.createElement('canvas').getContext('webgl2'); const e = gl && gl.getExtension('WEBGL_debug_renderer_info'); const r = e ? gl.getParameter(e.UNMASKED_RENDERER_WEBGL) : ''; if (/swiftshader|llvmpipe|software/i.test(r)) return 'soft'; } catch (e) { }
  if (!COARSE) return 'high';
  return Math.min(screen.width, screen.height) < 700 ? 'low' : 'med';
}
export const TIER = {
  low: { pr: 1, shadow: 0, shadowMap: 0, bloom: 0, aa: 'msaa', grassR: 13, grassStep: 1.0, trees: 0.45, tex: 256, terrSeg: 90, ferns: 0.5, post: 0, motes: 60, ff: 40 },
  soft: { pr: 0.5, shadow: 0, shadowMap: 0, bloom: 0, aa: 'none', grassR: 7, grassStep: 1.4, trees: 0.25, tex: 128, terrSeg: 60, ferns: 0.3, post: 0, motes: 20, ff: 15 },
  med: { pr: 1.5, shadow: 1, shadowMap: 1024, bloom: 0, aa: 'msaa', grassR: 18, grassStep: 0.85, trees: 0.7, tex: 512, terrSeg: 120, ferns: 0.75, post: 0, motes: 120, ff: 70 },
  high: { pr: 2, shadow: 1, shadowMap: 2048, bloom: 1, aa: 'smaa', grassR: 26, grassStep: 0.62, trees: 1, tex: 512, terrSeg: 170, ferns: 1, post: 1, motes: 220, ff: 110 },
};

// ---------- seeded noise ----------
export function rng(seed = 1) { let s = seed >>> 0 || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; }
function hash(x, y, s) { let h = (x * 374761393 + y * 668265263 + s * 982451653) | 0; h = (h ^ (h >>> 13)) * 1274126177 | 0; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
const fade = t => t * t * (3 - 2 * t);
// value noise, tileable with integer period p (0 = no wrap)
export function vnoise(x, y, p = 0, s = 0) {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
  const w = v => p ? ((v % p) + p) % p : v;
  const a = hash(w(xi), w(yi), s), b = hash(w(xi + 1), w(yi), s), c = hash(w(xi), w(yi + 1), s), d = hash(w(xi + 1), w(yi + 1), s);
  const u = fade(xf), v = fade(yf);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
export function fbm(x, y, oct = 4, p = 0, s = 0) { let t = 0, a = 0.5, f = 1, n = 0; for (let i = 0; i < oct; i++) { t += vnoise(x * f, y * f, p ? p * f : 0, s + i) * a; n += a; a *= 0.5; f *= 2; } return t / n; }

// ---------- canvas helpers ----------
const cv = n => { const c = document.createElement('canvas'); c.width = c.height = n; return c; };
function toTex(c, srgb = true, rep = true) { const t = new T.CanvasTexture(c); if (srgb) t.colorSpace = T.SRGBColorSpace; if (rep) t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = 4; t.needsUpdate = true; return t; }
// height field (Float32Array n*n) → normal map texture
function normalFrom(h, n, str = 2) {
  const c = cv(n), g = c.getContext('2d'), im = g.createImageData(n, n), d = im.data;
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const l = h[y * n + (x - 1 + n) % n], r = h[y * n + (x + 1) % n], u = h[((y - 1 + n) % n) * n + x], dn = h[((y + 1) % n) * n + x];
    let nx = (l - r) * str, ny = (dn - u) * str, nz = 1; const L = Math.hypot(nx, ny, nz); nx /= L; ny /= L; nz /= L;
    const i = (y * n + x) * 4; d[i] = (nx * 0.5 + 0.5) * 255; d[i + 1] = (ny * 0.5 + 0.5) * 255; d[i + 2] = (nz * 0.5 + 0.5) * 255; d[i + 3] = 255;
  }
  g.putImageData(im, 0, 0); return toTex(c, false);
}
function field(n, fn) { const h = new Float32Array(n * n); for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) h[y * n + x] = fn(x / n, y / n); return h; }
function paint(n, h, col) { const c = cv(n), g = c.getContext('2d'), im = g.createImageData(n, n), d = im.data; for (let i = 0; i < n * n; i++) { const [r, gg, b] = col(h[i], i % n / n, Math.floor(i / n) / n); d[i * 4] = r; d[i * 4 + 1] = gg; d[i * 4 + 2] = b; d[i * 4 + 3] = 255; } g.putImageData(im, 0, 0); return c; }

const TX = {}; let TEXN = 512;
export function setTexSize(n) { TEXN = n; }
export function stoneTex() {
  if (TX.stone) return TX.stone; const n = TEXN;
  const h = field(n, (u, v) => {
    const blot = fbm(u * 4, v * 4, 5, 4, 3), fine = fbm(u * 24, v * 24, 3, 24, 7);
    const crack = Math.abs(fbm(u * 3, v * 3, 4, 3, 11) - 0.5); const cr = Math.max(0, 1 - crack * 22);
    return blot * 0.7 + fine * 0.3 - cr * 0.35;
  });
  const c = paint(n, h, (x, u, v) => { const tint = fbm(u * 2, v * 2, 3, 2, 21); const b = 60 + x * 120; return [b * (0.95 + tint * 0.15), b * (0.93 + tint * 0.08), b * (0.86 + (1 - tint) * 0.1)]; });
  const rough = paint(n, h, x => { const r = 170 + (1 - x) * 70; return [r, r, r]; });
  return (TX.stone = { map: toTex(c), normal: normalFrom(h, n, 3.2), rough: toTex(rough, false) });
}
export function barkTex(kind = 'oak') {
  const k = 'bark' + kind; if (TX[k]) return TX[k]; const n = TEXN >> (kind === 'birch' ? 1 : 0);
  const h = field(n, (u, v) => {
    if (kind === 'birch') { const len = fbm(u * 6, v * 30, 2, 6, 5); return 0.8 - (len > 0.72 ? 0.6 : 0) - fbm(u * 8, v * 8, 3, 8, 9) * 0.2; }
    const gro = fbm(u * 14, v * 2.2, 4, 14, 2); const ridge = 1 - Math.abs(gro - 0.5) * 2; return Math.pow(ridge, 1.6) * 0.8 + fbm(u * 30, v * 30, 2, 30, 4) * 0.2;
  });
  const c = paint(n, h, (x, u, v) => {
    if (kind === 'birch') { const w = 150 + x * 100; return x < 0.35 ? [40, 36, 32] : [w, w * 0.97, w * 0.9]; }
    const m = fbm(u * 3, v * 3, 3, 3, 8); const b = 30 + x * 85; const mo = m > 0.62 ? (m - 0.62) * 2.5 : 0;
    return [b * (1 - mo * 0.4) + 10, b * 0.78 + mo * 60, b * 0.6 + mo * 10];
  });
  return (TX[k] = { map: toTex(c), normal: normalFrom(h, n, kind === 'birch' ? 1.5 : 4) });
}
export function groundTex() {
  if (TX.ground) return TX.ground; const n = TEXN;
  const h = field(n, (u, v) => fbm(u * 8, v * 8, 5, 8, 31) * 0.7 + fbm(u * 40, v * 40, 2, 40, 33) * 0.3);
  const c = paint(n, h, (x, u, v) => { const m = fbm(u * 3, v * 3, 3, 3, 35); const b = 0.55 + x * 0.6; return m > 0.55 ? [92 * b, 72 * b, 46 * b] : [70 * b, 96 * b, 40 * b]; });
  const g = c.getContext('2d'), r = rng(7);
  for (let i = 0; i < n * 1.4; i++) { // leaf litter + pebbles
    const x = r() * n, y = r() * n, s = 1.5 + r() * 4; g.save(); g.translate(x, y); g.rotate(r() * 6.3);
    g.fillStyle = r() < 0.5 ? `rgba(${120 + r() * 60 | 0},${70 + r() * 40 | 0},${25},${0.55})` : `rgba(${60 + r() * 40 | 0},${90 + r() * 50 | 0},${30},0.5)`;
    g.beginPath(); g.ellipse(0, 0, s, s * 0.45, 0, 0, 7); g.fill(); g.restore();
  }
  return (TX.ground = { map: toTex(c), normal: normalFrom(h, n, 3) });
}
export function fabricTex() {
  if (TX.fab) return TX.fab; const n = 128;
  const h = field(n, (u, v) => (Math.sin(u * n * Math.PI * 0.5) * 0.5 + 0.5) * (Math.sin(v * n * Math.PI * 0.5) > 0 ? 1 : 0.6) * 0.6 + fbm(u * 16, v * 16, 2, 16, 41) * 0.4);
  const c = paint(n, h, x => { const b = 200 + x * 55; return [b, b, b]; });
  return (TX.fab = { map: toTex(c), normal: normalFrom(h, n, 1.2) });
}
export function waterNormalTex() {
  if (TX.water) return TX.water; const n = 256;
  const h = field(n, (u, v) => fbm(u * 6, v * 6, 5, 6, 51));
  return (TX.water = normalFrom(h, n, 5));
}
// leaf / foliage cards (transparent)
export function leafTex(kind = 'oak') {
  const k = 'leaf' + kind; if (TX[k]) return TX[k]; const n = 256, c = cv(n), g = c.getContext('2d'), r = rng(kind.length * 99 + 3);
  const pal = { oak: [[52, 98, 32], [74, 122, 38], [96, 140, 46], [40, 80, 30]], birch: [[120, 160, 52], [150, 180, 60], [96, 140, 40]], pine: [[28, 62, 34], [38, 80, 42], [24, 52, 30]], fern: [[58, 118, 40], [82, 142, 48]], gold: [[190, 140, 40], [210, 110, 30], [160, 120, 40], [120, 130, 40]] }[kind];
  const col = (f = 1) => { const p = pal[r() * pal.length | 0]; return `rgb(${p[0] * f | 0},${p[1] * f | 0},${p[2] * f | 0})`; };
  if (kind === 'pine') {
    for (let b = 0; b < 7; b++) { const x0 = n / 2 + (r() - 0.5) * 60, y0 = n - 10 - b * 30; g.strokeStyle = '#3b2a1a'; g.lineWidth = 2; g.beginPath(); g.moveTo(n / 2, n); g.lineTo(x0, y0); g.stroke();
      for (let i = 0; i < 60; i++) { const t = r(), x = n / 2 + (x0 - n / 2) * t, y = n + (y0 - n) * t; const a = -Math.PI / 2 + (r() - 0.5) * 2.4; g.strokeStyle = col(0.8 + r() * 0.5); g.lineWidth = 1.6; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * 22, y + Math.sin(a) * 22); g.stroke(); } }
  } else if (kind === 'fern') {
    g.strokeStyle = '#3d6a26'; g.lineWidth = 3; g.beginPath(); g.moveTo(n / 2, n); g.quadraticCurveTo(n / 2 + 10, n / 2, n / 2, 6); g.stroke();
    for (let i = 0; i < 26; i++) { const t = i / 26, y = n - t * (n - 10), w = (1 - t) * 70 + 8; for (const s of [-1, 1]) { g.fillStyle = col(0.85 + r() * 0.3); g.beginPath(); g.ellipse(n / 2 + s * w / 2, y - 4, w / 2, 5, s * -0.35, 0, 7); g.fill(); } }
  } else {
    g.strokeStyle = '#4a3420'; g.lineWidth = 3;
    for (let b = 0; b < 5; b++) { g.beginPath(); g.moveTo(n / 2, n); g.quadraticCurveTo(n / 2 + (r() - 0.5) * 80, n * 0.6, 20 + r() * (n - 40), 20 + r() * n * 0.5); g.stroke(); }
    const cnt = kind === 'birch' ? 150 : 120;
    for (let i = 0; i < cnt; i++) {
      const a = r() * 6.28, d = Math.sqrt(r()) * n * 0.44, x = n / 2 + Math.cos(a) * d, y = n * 0.46 + Math.sin(a) * d * 0.9, s = kind === 'birch' ? 7 + r() * 5 : 10 + r() * 8;
      g.save(); g.translate(x, y); g.rotate(r() * 6.28); g.fillStyle = col(0.75 + r() * 0.5);
      g.beginPath(); g.moveTo(0, -s); g.quadraticCurveTo(s * 0.6, 0, 0, s); g.quadraticCurveTo(-s * 0.6, 0, 0, -s); g.fill();
      g.strokeStyle = 'rgba(20,40,10,.35)'; g.lineWidth = 1; g.beginPath(); g.moveTo(0, -s); g.lineTo(0, s); g.stroke(); g.restore();
    }
  }
  const t = toTex(c, true, false); t.generateMipmaps = true; return (TX[k] = t);
}
export function glowTex() {
  if (TX.glow) return TX.glow; const c = cv(128), g = c.getContext('2d'), gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.25, 'rgba(255,255,255,.55)'); gr.addColorStop(0.6, 'rgba(255,255,255,.12)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128); return (TX.glow = toTex(c, true, false));
}
export function rayTex() {
  if (TX.ray) return TX.ray; const c = cv(128), g = c.getContext('2d');
  for (let x = 0; x < 128; x++) { const e = Math.sin(x / 127 * Math.PI); const gr = g.createLinearGradient(0, 0, 0, 128); gr.addColorStop(0, `rgba(255,255,255,${0.0})`); gr.addColorStop(0.15, `rgba(255,255,255,${e * e * 0.9})`); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(x, 0, 1, 128); }
  return (TX.ray = toTex(c, true, false));
}
// rune symbols for glyph stones (index 0..23)
export function runeTex(i) {
  const k = 'rune' + i; if (TX[k]) return TX[k]; const c = cv(128), g = c.getContext('2d'), r = rng(i * 7919 + 17);
  g.strokeStyle = '#fff'; g.lineWidth = 7; g.lineCap = 'round'; g.lineJoin = 'round'; g.shadowColor = '#fff'; g.shadowBlur = 10;
  g.beginPath(); g.arc(64, 64, 50, 0, 7); g.lineWidth = 4; g.stroke(); g.lineWidth = 7; g.beginPath();
  const kind = i % 4;
  if (kind === 0) { for (let a = 0; a < 14; a += 0.2) { const rr = 4 + a * 2.6; g.lineTo(64 + Math.cos(a + i) * rr, 64 + Math.sin(a + i) * rr); } }
  else if (kind === 1) { g.moveTo(64, 22); g.lineTo(64, 106); for (let j = 0; j < 3; j++) { const y = 38 + j * 22, w = 14 + r() * 18; g.moveTo(64, y + 8); g.lineTo(64 - w, y - 6); g.moveTo(64, y + 8); g.lineTo(64 + w, y - 6); } }
  else if (kind === 2) { g.ellipse(64, 64, 30, 16, 0, 0, 7); g.moveTo(70, 64); g.arc(64, 64, 6, 0, 7); g.moveTo(30, 30 + r() * 10); g.lineTo(46, 46); g.moveTo(98, 30 + r() * 10); g.lineTo(82, 46); }
  else { for (let j = 0; j < 5; j++) { const a = j / 5 * 6.283 + i, b = a + 2.5; g.moveTo(64 + Math.cos(a) * 36, 64 + Math.sin(a) * 36); g.lineTo(64 + Math.cos(b) * 36, 64 + Math.sin(b) * 36); } }
  g.stroke(); return (TX[k] = toTex(c, true, false));
}

// ---------- shared uniforms + shader patches ----------
export const U = { time: { value: 0 }, wind: { value: 1 }, mossAmt: { value: 1 } };
const NOISE_GLSL = `
float mv_h(vec3 p){ return fract(sin(dot(p, vec3(127.1,311.7,74.7))) * 43758.5453); }
float mv_n(vec3 p){ vec3 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f);
  return mix(mix(mix(mv_h(i),mv_h(i+vec3(1,0,0)),f.x),mix(mv_h(i+vec3(0,1,0)),mv_h(i+vec3(1,1,0)),f.x),f.y),
             mix(mix(mv_h(i+vec3(0,0,1)),mv_h(i+vec3(1,0,1)),f.x),mix(mv_h(i+vec3(0,1,1)),mv_h(i+vec3(1,1,1)),f.x),f.y),f.z); }
float mv_f(vec3 p){ return mv_n(p)*0.55 + mv_n(p*2.3)*0.3 + mv_n(p*5.1)*0.15; }`;
const WPOS_V = `
#ifdef USE_INSTANCING
  vec4 mvW = modelMatrix * instanceMatrix * vec4(transformed, 1.0); vec3 mvN = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * objectNormal);
#else
  vec4 mvW = modelMatrix * vec4(transformed, 1.0); vec3 mvN = normalize(mat3(modelMatrix) * objectNormal);
#endif
  vWP = mvW.xyz; vWN = mvN;`;
// moss: stone surfaces facing up (and noisy patches on sides) blend to a soft green moss, rougher
export function mossify(mat, amount = 1, tint = [0.16, 0.32, 0.08]) {
  mat.onBeforeCompile = sh => {
    sh.uniforms.uTime = U.time; sh.uniforms.uMoss = { value: amount }; sh.uniforms.uMossAmt = U.mossAmt;
    sh.vertexShader = 'varying vec3 vWP; varying vec3 vWN;\n' + sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n' + WPOS_V);
    sh.fragmentShader = 'varying vec3 vWP; varying vec3 vWN; uniform float uMoss; uniform float uMossAmt;\n' + NOISE_GLSL + '\n' + sh.fragmentShader
      .replace('#include <map_fragment>', `#include <map_fragment>
  float mvNs = mv_f(vWP * 0.55); float mvFine = mv_n(vWP * 6.0);
  float mvM = smoothstep(0.35, 0.85, vWN.y * 0.75 + mvNs * 0.65 - 0.12 + (vWP.y < 0.6 ? 0.25 : 0.0)) * uMoss * uMossAmt;
  vec3 mvC = vec3(${tint.join(',')}) * (0.7 + mvFine * 0.6) * (0.8 + mvNs * 0.5);
  diffuseColor.rgb = mix(diffuseColor.rgb, mvC, mvM);`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n  roughnessFactor = mix(roughnessFactor, 0.95, mvM);');
  };
  mat.customProgramCacheKey = () => 'moss' + amount + tint.join();
  return mat;
}
// wind sway for instanced vegetation: displacement grows with local height (y / h)
export function windify(mat, h = 6, amp = 0.35, flutter = 0.06) {
  const prev = mat.onBeforeCompile;
  mat.onBeforeCompile = sh => {
    prev && prev.call(mat, sh);
    sh.uniforms.uTime = U.time; sh.uniforms.uWind = U.wind;
    sh.vertexShader = 'uniform float uTime; uniform float uWind;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
  { vec3 ip = vec3(0.0);
  #ifdef USE_INSTANCING
    ip = (instanceMatrix * vec4(0,0,0,1)).xyz;
  #endif
    float hh = clamp(transformed.y / ${h.toFixed(2)}, 0.0, 1.5); hh *= hh;
    float ph = ip.x * 0.21 + ip.z * 0.17;
    float s = sin(uTime * 1.3 + ph) * 0.6 + sin(uTime * 2.1 + ph * 1.7) * 0.3 + sin(uTime * 0.37 + ph * 0.3) * 0.5;
    transformed.x += s * ${amp.toFixed(3)} * hh * uWind;
    transformed.z += cos(uTime * 1.1 + ph * 1.3) * ${(amp * 0.5).toFixed(3)} * hh * uWind;
    transformed += normal * sin(uTime * 7.0 + position.x * 3.0 + position.z * 2.0 + ph) * ${flutter.toFixed(3)} * hh * uWind; }`);
  };
  mat.customProgramCacheKey = () => 'wind' + h + amp + flutter + (prev ? 'm' : '');
  return mat;
}

// ---------- renderer / scene / post ----------
export function initGfx(tierName) {
  const Q = TIER[tierName] || TIER.med; setTexSize(Q.tex);
  const renderer = new T.WebGLRenderer({ antialias: Q.aa === 'msaa', powerPreference: 'high-performance', preserveDrawingBuffer: false });
  renderer.setPixelRatio(Math.min(Q.pr, devicePixelRatio || 1));
  renderer.toneMapping = T.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.0; renderer.outputColorSpace = T.SRGBColorSpace;
  renderer.shadowMap.enabled = !!Q.shadow; renderer.shadowMap.type = T.PCFSoftShadowMap;
  renderer.info.autoReset = false;
  const scene = new T.Scene();
  const camera = new T.PerspectiveCamera(55, 1, 0.1, 600);
  const hemi = new T.HemisphereLight(0xcfe3ff, 0x3b4a22, 0.6); scene.add(hemi);
  const sun = new T.DirectionalLight(0xfff0d8, 3.2); scene.add(sun, sun.target);
  if (Q.shadow) {
    sun.castShadow = true; sun.shadow.mapSize.set(Q.shadowMap, Q.shadowMap); const S = Q.shadowMap > 1024 ? 34 : 24;
    Object.assign(sun.shadow.camera, { left: -S, right: S, top: S, bottom: -S, near: 1, far: 220 }); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.04; sun.shadow.camera.updateProjectionMatrix();
  }
  // sky
  const sky = new T.Sky(); sky.scale.setScalar(4500); scene.add(sky);
  const su = sky.material.uniforms; su.turbidity.value = 6; su.rayleigh.value = 1.6; su.mieCoefficient.value = 0.004; su.mieDirectionalG.value = 0.86;
  const pmrem = new T.PMREMGenerator(renderer); let envRT = null;
  const skyScene = new T.Scene(); const sky2 = new T.Sky(); sky2.scale.setScalar(4500); skyScene.add(sky2);
  const sunDir = new T.Vector3();
  // post
  let composer = null, bloom = null, grade = null;
  if (Q.post) {
    const rt = new T.WebGLRenderTarget(1, 1, { type: T.HalfFloatType, samples: Q.aa === 'smaa' ? 0 : 4 });
    composer = new T.EffectComposer(renderer, rt);
    composer.addPass(new T.RenderPass(scene, camera));
    if (Q.bloom) { bloom = new T.UnrealBloomPass(new T.Vector2(256, 256), 0.55, 0.6, 0.82); composer.addPass(bloom); }
    composer.addPass(new T.OutputPass());
    grade = new T.ShaderPass({
      uniforms: { tDiffuse: { value: null }, uWarm: { value: new T.Vector3(1, 1, 1) }, uSat: { value: 1.06 }, uVig: { value: 0.32 }, uTime: U.time, uMono: { value: 0 } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: `uniform sampler2D tDiffuse; uniform vec3 uWarm; uniform float uSat, uVig, uTime, uMono; varying vec2 vUv;
        void main(){ vec4 c = texture2D(tDiffuse, vUv); vec3 col = c.rgb * uWarm; float l = dot(col, vec3(0.299,0.587,0.114));
          col = mix(vec3(l), col, uSat); col = mix(col, vec3(l) * vec3(1.05,1.0,0.9), uMono);
          vec2 d = vUv - 0.5; col *= 1.0 - dot(d, d) * uVig * 2.0;
          col += (fract(sin(dot(vUv * 913.7 + uTime, vec2(12.9898,78.233))) * 43758.5453) - 0.5) * 0.018;
          gl_FragColor = vec4(col, c.a); }`,
    });
    composer.addPass(grade);
    if (Q.aa === 'smaa') composer.addPass(new T.SMAAPass());
  }
  let W = 1, H = 1;
  const G = {
    T, Q, tier: tierName, renderer, scene, camera, sun, hemi, sky, composer, bloom, grade, sunDir, calls: 0, tris: 0,
    resize() {
      W = innerWidth; H = innerHeight; renderer.setSize(W, H, false); camera.aspect = W / H; camera.updateProjectionMatrix();
      if (composer) { composer.setPixelRatio(renderer.getPixelRatio()); composer.setSize(W, H); }
    },
    // set sun + sky + environment. elev/az in degrees
    setSky(o) {
      const phi = T.MathUtils.degToRad(90 - o.elev), th = T.MathUtils.degToRad(o.az);
      sunDir.setFromSphericalCoords(1, phi, th);
      for (const s of [sky, sky2]) { const u = s.material.uniforms; u.sunPosition.value.copy(sunDir); u.turbidity.value = o.turb ?? 6; u.rayleigh.value = o.rayleigh ?? 1.6; u.mieCoefficient.value = o.mie ?? 0.004; }
      sky.visible = o.showSky !== false;
      if (envRT) envRT.dispose();
      if (o.envColor) { const es = new T.Scene(); es.background = new T.Color(o.envColor); envRT = pmrem.fromScene(es, 0); }
      else envRT = pmrem.fromScene(skyScene, 0.02);
      scene.environment = envRT.texture; scene.environmentIntensity = o.envI ?? 1;
      scene.background = o.bg != null ? new T.Color(o.bg) : null;
      sun.color.set(o.sunColor ?? 0xfff0d8); sun.intensity = o.sunI ?? 3.2;
      hemi.color.set(o.hemiSky ?? 0xcfe3ff); hemi.groundColor.set(o.hemiGround ?? 0x3b4a22); hemi.intensity = o.hemiI ?? 0.6;
      scene.fog = new T.FogExp2(o.fog ?? 0xa8c0b0, o.fogD ?? 0.012);
      renderer.toneMappingExposure = o.exposure ?? 1;
      if (grade) { const w = o.grade || [1, 1, 1]; grade.uniforms.uWarm.value.set(w[0], w[1], w[2]); grade.uniforms.uSat.value = o.sat ?? 1.06; }
      if (bloom) { bloom.strength = o.bloom ?? 0.5; bloom.threshold = o.bloomT ?? 0.82; }
    },
    sunFollow(p) { const d = sunDir.y > 0.05 ? sunDir : new T.Vector3(0.4, 0.8, 0.3).normalize(); sun.position.set(p.x + d.x * 90, p.y + d.y * 90, p.z + d.z * 90); sun.target.position.copy(p); },
    render() {
      renderer.info.reset();
      if (composer) composer.render(); else renderer.render(scene, camera);
      G.calls = renderer.info.render.calls; G.tris = renderer.info.render.triangles;
    },
  };
  G.resize();
  return G;
}

// ---------- geometry helpers ----------
// box with UVs scaled to its size (texture tiles ~1 per `tile` metres) — for merging into ruins
export function boxUV(w, h, d, tile = 2) {
  const g = new T.BoxGeometry(w, h, d); const uv = g.attributes.uv, n = g.attributes.normal;
  for (let i = 0; i < uv.count; i++) {
    const nx = Math.abs(n.getX(i)), ny = Math.abs(n.getY(i));
    const sx = nx > 0.5 ? d : w, sy = ny > 0.5 ? d : h;
    uv.setXY(i, uv.getX(i) * sx / tile, uv.getY(i) * sy / tile);
  }
  return g;
}
export function rbox(w, h, d, r = 0.08, tile = 2) {
  const g = new T.RoundedBoxGeometry(w, h, d, 2, Math.min(r, Math.min(w, h, d) / 2 - 0.005));
  const uv = g.attributes.uv, p = g.attributes.position, n = g.attributes.normal;
  for (let i = 0; i < uv.count; i++) { // simple box projection by dominant normal
    const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i)); const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    if (ax >= ay && ax >= az) uv.setXY(i, z / tile, y / tile); else if (ay >= az) uv.setXY(i, x / tile, z / tile); else uv.setXY(i, x / tile, y / tile);
  }
  return g;
}
// jitter vertices for natural stone (keeps welded seams if geometry is indexed)
export function jitter(g, amt, seed = 1, freq = 1.3) {
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i); const n = vnoise(x * freq + 10, z * freq + y * freq * 0.7, 0, seed) - 0.5; const L = Math.hypot(x, y, z) || 1; p.setXYZ(i, x + x / L * n * amt, y + y / L * n * amt, z + z / L * n * amt); }
  g.computeVertexNormals(); return g;
}
export const merge = (arr) => { const out = T.mergeGeometries(arr.map(g => g.index ? g.toNonIndexed() : g), false); arr.forEach(g => g.dispose()); return out; };
const _m = new T.Matrix4(), _q = new T.Quaternion(), _e = new T.Euler(), _s = new T.Vector3(), _p = new T.Vector3();
export function place(g, x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) { _e.set(rx, ry, rz); _q.setFromEuler(_e); _m.compose(_p.set(x, y, z), _q, _s.set(sx, sy, sz)); g.applyMatrix4(_m); return g; }
export function matrix(x, y, z, ry = 0, s = 1, sy = s, rx = 0, rz = 0) { _e.set(rx, ry, rz); _q.setFromEuler(_e); return new T.Matrix4().compose(new T.Vector3(x, y, z), _q.clone(), new T.Vector3(s, sy, s)); }

// common PBR materials (cached)
const MC = {};
export function mats() {
  if (MC.stone) return MC;
  const st = stoneTex();
  MC.stone = mossify(new T.MeshStandardMaterial({ map: st.map, normalMap: st.normal, roughnessMap: st.rough, roughness: 0.92, color: 0xc9c3b4, normalScale: new T.Vector2(1.1, 1.1) }), 1);
  MC.stoneClean = mossify(new T.MeshStandardMaterial({ map: st.map, normalMap: st.normal, roughnessMap: st.rough, roughness: 0.85, color: 0xd8cfbd }), 0.35);
  MC.stoneDark = mossify(new T.MeshStandardMaterial({ map: st.map, normalMap: st.normal, roughness: 0.9, color: 0x8a8478 }), 0.8, [0.1, 0.22, 0.07]);
  MC.rock = mossify(new T.MeshStandardMaterial({ map: st.map, normalMap: st.normal, roughness: 0.95, color: 0xa79f90 }), 1.1);
  const fb = fabricTex();
  MC.fab = (c, r = 0.9) => new T.MeshStandardMaterial({ color: c, map: fb.map, normalMap: fb.normal, roughness: r, normalScale: new T.Vector2(0.6, 0.6) });
  MC.leather = c => new T.MeshStandardMaterial({ color: c, roughness: 0.55, metalness: 0.0, normalMap: fb.normal, normalScale: new T.Vector2(0.25, 0.25) });
  MC.brass = new T.MeshStandardMaterial({ color: 0xc9953f, roughness: 0.32, metalness: 0.9 });
  MC.wood = (() => { const b = barkTex('oak'); return new T.MeshStandardMaterial({ map: b.map, normalMap: b.normal, roughness: 0.9, color: 0xb8957a }); })();
  return MC;
}

// ---------- Searching: themed surface textures (map + normal + rough) ----------
export function surfTex(kind) {
  const k = 'surf' + kind; if (TX[k]) return TX[k]; const n = Math.min(TEXN, 512);
  let hf, col;
  if (kind === 'metal') { hf = (u, v) => { const gx = (u * 4) % 1, gy = (v * 4) % 1; const seam = (gx < 0.02 || gy < 0.02) ? 0 : 1; const riv = (Math.hypot(gx - 0.08, gy - 0.08) < 0.025 || Math.hypot(gx - 0.92, gy - 0.92) < 0.025) ? 1.3 : 0; return seam * (0.6 + fbm(u * 30, v * 30, 2, 30, 61) * 0.2) + riv * 0.2; }; col = (x, u, v) => { const s = fbm(u * 5, v * 5, 3, 5, 63); const b = 90 + x * 80 + s * 30; return [b * 0.92, b * 0.96, b]; }; }
  else if (kind === 'sand') { hf = (u, v) => Math.sin((v * 22 + fbm(u * 4, v * 4, 3, 4, 71) * 6) * Math.PI) * 0.25 + 0.5 + fbm(u * 40, v * 40, 2, 40, 73) * 0.25; col = (x, u, v) => { const t = fbm(u * 3, v * 3, 3, 3, 75); return [200 + x * 40 - t * 30, 140 + x * 35 - t * 25, 90 + x * 20 - t * 20]; }; }
  else if (kind === 'ice') { hf = (u, v) => { const c = Math.abs(fbm(u * 5, v * 5, 4, 5, 81) - 0.5); return 0.7 - Math.max(0, 1 - c * 16) * 0.4 + fbm(u * 20, v * 20, 2, 20, 83) * 0.15; }; col = (x, u, v) => { const t = fbm(u * 2, v * 2, 3, 2, 85); return [170 + x * 70, 205 + x * 45, 230 + x * 25 - t * 10]; }; }
  else if (kind === 'neon') { hf = (u, v) => { const gx = (u * 8) % 1, gy = (v * 8) % 1; return (gx < 0.04 || gy < 0.04) ? 0.2 : 0.7 + fbm(u * 24, v * 24, 2, 24, 91) * 0.2; }; col = (x, u, v) => { const gx = (u * 8) % 1, gy = (v * 8) % 1; const line = gx < 0.04 || gy < 0.04; return line ? [60, 30, 90] : [28 + x * 30, 26 + x * 28, 40 + x * 40]; }; }
  else if (kind === 'obsidian') { hf = (u, v) => { const c = Math.abs(fbm(u * 4, v * 4, 4, 4, 101) - 0.5); return 0.6 - Math.max(0, 1 - c * 20) * 0.5; }; col = (x, u, v) => { const c = Math.abs(fbm(u * 4, v * 4, 4, 4, 101) - 0.5); const g = Math.max(0, 1 - c * 20); return [20 + x * 25 + g * 120, 16 + x * 20 + g * 40, 30 + x * 35 + g * 200]; }; }
  else if (kind === 'coral') { hf = (u, v) => fbm(u * 10, v * 10, 4, 10, 111) * 0.7 + (vnoise(u * 60, v * 60, 60, 113) > 0.8 ? 0.3 : 0); col = (x, u, v) => { const t = fbm(u * 3, v * 3, 3, 3, 115); return [220 + x * 30 - t * 40, 200 + x * 30 - t * 50, 170 + x * 40]; }; }
  else { hf = (u, v) => fbm(u * 8, v * 8, 5, 8, 121) * 0.6 + fbm(u * 40, v * 40, 2, 40, 123) * 0.4; col = (x, u, v) => { const m = fbm(u * 3, v * 3, 3, 3, 125); const b = 0.55 + x * 0.6; return m > 0.6 ? [110 * b, 86 * b, 50 * b] : [62 * b, 100 * b, 46 * b]; }; } // grass
  const h = field(n, hf); const c = paint(n, h, col);
  if (kind === 'grass') { const g = c.getContext('2d'), r = rng(9); for (let i = 0; i < n * 2; i++) { const x = r() * n, y = r() * n; g.strokeStyle = `rgba(${80 + r() * 60 | 0},${120 + r() * 70 | 0},${40},0.5)`; g.lineWidth = 1; g.beginPath(); g.moveTo(x, y); g.lineTo(x + r() * 3 - 1.5, y - 2 - r() * 5); g.stroke(); } }
  const rough = paint(n, h, x => { const r = kind === 'metal' ? 90 + (1 - x) * 70 : kind === 'ice' ? 40 + (1 - x) * 60 : kind === 'neon' ? 70 + x * 60 : 190 + (1 - x) * 60; return [r, r, r]; });
  return (TX[k] = { map: toTex(c), normal: normalFrom(h, n, kind === 'metal' ? 3 : kind === 'ice' ? 2 : 2.5), rough: toTex(rough, false) });
}
