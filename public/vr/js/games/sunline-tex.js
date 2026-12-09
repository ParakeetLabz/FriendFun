// Sunline Drive — procedural textures + noise helpers (no external assets).
import { T } from '../three-hq-load.js?v=1';

export function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const S = new T.SimplexNoise({ random: rng(7) });
export const n2 = (x, y) => S.noise(x, y);
export const n3 = (x, y, z) => S.noise3d(x, y, z);
export function fbm(x, y, o = 4) { let a = 0, f = 1, w = 0.5; for (let i = 0; i < o; i++) { a += w * S.noise(x * f, y * f); f *= 2.03; w *= 0.5; } return a; }
export function ridged(x, y, o = 5) { let a = 0, f = 1, w = 0.55, p = 1; for (let i = 0; i < o; i++) { let v = 1 - Math.abs(S.noise(x * f, y * f)); v *= v; a += v * w * p; p = Math.min(1, v * 1.6); f *= 2.1; w *= 0.5; } return a; }
export const sstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
export const lerp = (a, b, t) => a + (b - a) * t;
export const clamp = (x, a, b) => x < a ? a : x > b ? b : x;

// tileable value-noise field (size x size) in [0,1]
export function tnoise(size, cells, oct, seed) {
  const r = rng(seed), out = new Float32Array(size * size); let amp = 1, tot = 0;
  for (let o = 0; o < oct; o++) {
    const c = cells << o, lat = new Float32Array(c * c); for (let i = 0; i < c * c; i++) lat[i] = r();
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const fx = x / size * c, fy = y / size * c, ix = fx | 0, iy = fy | 0, tx = fx - ix, ty = fy - iy;
      const sx = tx * tx * (3 - 2 * tx), sy = ty * ty * (3 - 2 * ty), x1 = (ix + 1) % c, y1 = (iy + 1) % c;
      const a = lat[iy * c + ix], b = lat[iy * c + x1], cc = lat[y1 * c + ix], d = lat[y1 * c + x1];
      out[y * size + x] += amp * ((a + (b - a) * sx) * (1 - sy) + (cc + (d - cc) * sx) * sy);
    }
    tot += amp; amp *= 0.5;
  }
  for (let i = 0; i < out.length; i++) out[i] /= tot; return out;
}
export function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; }
export function tex(c, { srgb = true, rep = [1, 1], aniso = 8 } = {}) {
  const t = new T.CanvasTexture(c); if (srgb) t.colorSpace = T.SRGBColorSpace; t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(rep[0], rep[1]); t.anisotropy = aniso; return t;
}
// height array -> normal map canvas
export function normalCanvas(h, w, hh, str = 2, wrap = true) {
  const [c, g] = canvas(w, hh), im = g.createImageData(w, hh), d = im.data;
  const at = (x, y) => { if (wrap) { x = (x + w) % w; y = (y + hh) % hh; } else { x = clamp(x, 0, w - 1); y = clamp(y, 0, hh - 1); } return h[y * w + x]; };
  for (let y = 0; y < hh; y++) for (let x = 0; x < w; x++) {
    const dx = (at(x + 1, y) - at(x - 1, y)) * str, dy = (at(x, y + 1) - at(x, y - 1)) * str, l = Math.hypot(dx, dy, 1), i = (y * w + x) * 4;
    d[i] = (-dx / l * 0.5 + 0.5) * 255; d[i + 1] = (dy / l * 0.5 + 0.5) * 255; d[i + 2] = (1 / l * 0.5 + 0.5) * 255; d[i + 3] = 255;
  }
  g.putImageData(im, 0, 0); return c;
}

// Road surface: u spans lateral -6..6 m, v = 12 m of road. Dashed centre, solid edges, gravel shoulders.
export function roadTextures(hq) {
  const W = hq ? 512 : 256, H = W, n = tnoise(W, 32, 4, 11), n2_ = tnoise(W, 8, 3, 12);
  const [c, g] = canvas(W, H), [rc, rg] = canvas(W, H), im = g.createImageData(W, H), rim = rg.createImageData(W, H), hgt = new Float32Array(W * H), r = rng(5);
  const m = x => (x + 6) / 12 * W; // metres -> px
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x, lat = x / W * 12 - 6, al = Math.abs(lat); let v = n[i], grain = r();
    let col, rough, ht = v * 0.6 + grain * 0.4;
    if (al > 4.75) { // gravel shoulder
      const s = 0.32 + v * 0.25 + grain * 0.25 - (al > 5.7 ? 0.08 : 0); col = [s * 0.95, s * 0.9, s * 0.82]; rough = 0.95; ht = grain;
    } else {
      const wear = sstep(0.3, 1, n2_[i]) * 0.07, track = Math.exp(-(((al - 2.35) % 2.35) ** 2) / 0.15) * 0.0; // tyre tracks subtle
      const s = 0.16 + v * 0.07 + grain * 0.07 + wear - track; col = [s, s * 1.01, s * 1.04]; rough = 0.72 + grain * 0.18 - wear;
      if (grain > 0.985) { col = [0.42, 0.42, 0.42]; rough = 0.5; } // aggregate chips
    }
    const pv = y / H * 12; // metres along
    const edge = Math.abs(al - 4.45) < 0.08, centre = al < 0.07 && (pv % 12) < 4.5;
    if (edge || centre) { const fade = 0.75 + v * 0.25; col = centre ? [0.92 * fade, 0.72 * fade, 0.18 * fade] : [0.88 * fade, 0.88 * fade, 0.86 * fade]; rough = 0.45; ht += 0.6; }
    hgt[i] = ht; const o = i * 4;
    im.data[o] = col[0] * 255; im.data[o + 1] = col[1] * 255; im.data[o + 2] = col[2] * 255; im.data[o + 3] = 255;
    rim.data[o] = rim.data[o + 1] = rim.data[o + 2] = rough * 255; rim.data[o + 3] = 255;
  }
  g.putImageData(im, 0, 0); rg.putImageData(rim, 0, 0);
  const map = tex(c), rough = tex(rc, { srgb: false }), nrm = tex(normalCanvas(hgt, W, H, 1.6), { srgb: false });
  for (const t of [map, rough, nrm]) t.wrapS = T.ClampToEdgeWrapping;
  return { map, rough, nrm };
}
export function detailTexture() { // grayscale ground detail (multiplies vertex colours)
  const W = 256, n = tnoise(W, 16, 5, 21), [c, g] = canvas(W, W), im = g.createImageData(W, W), r = rng(3), h = new Float32Array(W * W);
  for (let i = 0; i < W * W; i++) { const v = 0.72 + n[i] * 0.4 + (r() - 0.5) * 0.12; h[i] = v; im.data[i * 4] = im.data[i * 4 + 1] = im.data[i * 4 + 2] = clamp(v, 0, 1) * 255; im.data[i * 4 + 3] = 255; }
  g.putImageData(im, 0, 0); return { map: tex(c, { srgb: false }), nrm: tex(normalCanvas(h, W, W, 3), { srgb: false }) };
}
export function oceanNormal() {
  const W = 256, a = tnoise(W, 8, 4, 31), b = tnoise(W, 24, 3, 32), h = new Float32Array(W * W);
  for (let i = 0; i < W * W; i++) h[i] = a[i] * 0.7 + b[i] * 0.5;
  return tex(normalCanvas(h, W, W, 6), { srgb: false });
}
export function glowTexture(inner = 'rgba(255,255,255,1)', soft = 0.5) {
  const [c, g] = canvas(64, 64), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, inner); gr.addColorStop(soft * 0.35, 'rgba(255,255,255,0.55)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; return t;
}
export function flareTexture() { // star-ish lamp flare for night bloom on low tiers
  const [c, g] = canvas(128, 128), gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.08, 'rgba(255,250,235,0.9)'); gr.addColorStop(0.3, 'rgba(255,220,170,0.25)'); gr.addColorStop(1, 'rgba(255,200,150,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128); g.globalCompositeOperation = 'lighter';
  for (const a of [0, Math.PI / 2]) { g.save(); g.translate(64, 64); g.rotate(a); const l = g.createLinearGradient(-64, 0, 64, 0); l.addColorStop(0, 'rgba(255,255,255,0)'); l.addColorStop(0.5, 'rgba(255,255,255,0.35)'); l.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = l; g.fillRect(-64, -1.2, 128, 2.4); g.restore(); }
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; return t;
}
// car paint detail: panel gaps, door handles, fuel cap (u = 0 front .. 1 rear, v around section)
export function paintDetail() {
  const W = 1024, H = 256, [c, g] = canvas(W, H); g.fillStyle = '#fff'; g.fillRect(0, 0, W, H);
  g.strokeStyle = 'rgba(30,30,34,0.85)'; g.lineWidth = 2.2;
  const line = (x1, y1, x2, y2) => { g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke(); };
  for (const side of [0, 1]) { // v 0..0.5 one side, 0.5..1 other (mirrored); u: z = 2.25 - u*4.5
    const Y = v => side ? H - v * H : v * H;
    g.beginPath(); g.moveTo(0.36 * W, Y(0.1)); g.quadraticCurveTo(0.352 * W, Y(0.26), 0.362 * W, Y(0.4)); g.stroke(); // door front
    g.beginPath(); g.moveTo(0.6 * W, Y(0.1)); g.quadraticCurveTo(0.606 * W, Y(0.26), 0.612 * W, Y(0.4)); g.stroke(); // door rear
    line(0.36 * W, Y(0.1), 0.6 * W, Y(0.1)); // sill
    g.fillStyle = 'rgba(40,40,44,0.75)'; g.fillRect(0.54 * W, Y(side ? 0.36 : 0.345), 0.036 * W, 5); // handle
    g.fillStyle = 'rgba(255,255,255,0.55)'; g.fillRect(0.54 * W, Y(side ? 0.345 : 0.34), 0.036 * W, 2);
    line(0.045 * W, Y(0.43), 0.36 * W, Y(0.43)); // bonnet side seam
  }
  g.strokeStyle = 'rgba(30,30,34,0.8)'; line(0.045 * W, 0.43 * H, 0.045 * W, 0.57 * H); line(0.36 * W, 0.43 * H, 0.36 * W, 0.57 * H); // bonnet front/rear
  line(0.9 * W, 0.4 * H, 0.9 * W, 0.6 * H); line(0.9 * W, 0.4 * H, 0.985 * W, 0.4 * H); line(0.9 * W, 0.6 * H, 0.985 * W, 0.6 * H); // boot lid
  g.beginPath(); g.arc(0.74 * W, 0.37 * H, 8, 0, 7); g.stroke(); // fuel cap
  return tex(c, { rep: [1, 1] });
}
export function tyreTexture() { // sidewall + tread on lathe uv (v = profile)
  const W = 512, H = 64, [c, g] = canvas(W, H); g.fillStyle = '#121214'; g.fillRect(0, 0, W, H);
  for (let x = 0; x < W; x += 8) { g.fillStyle = '#0a0a0b'; g.fillRect(x, 26, 4, 12); g.fillRect(x + 2, 20, 2, 24); }
  g.fillStyle = '#1c1c1f'; g.fillRect(0, 6, W, 3); g.fillRect(0, H - 9, W, 3);
  return tex(c, { rep: [1, 1] });
}
export function grilleTexture() {
  const [c, g] = canvas(256, 64); g.fillStyle = '#060607'; g.fillRect(0, 0, 256, 64);
  for (let y = 0; y < 64; y += 8) for (let x = (y / 8 % 2) * 6; x < 256; x += 12) { g.fillStyle = '#26272b'; g.beginPath(); g.moveTo(x, y + 4); g.lineTo(x + 6, y); g.lineTo(x + 12, y + 4); g.lineTo(x + 6, y + 8); g.closePath(); g.fill(); g.fillStyle = '#0b0b0c'; g.fillRect(x + 4, y + 3, 4, 2); }
  return tex(c, { rep: [1, 1] });
}
export function plateTexture(txt) {
  const [c, g] = canvas(256, 64); g.fillStyle = '#f4f2ea'; g.fillRect(0, 0, 256, 64); g.strokeStyle = '#223'; g.lineWidth = 4; g.strokeRect(3, 3, 250, 58);
  g.fillStyle = '#1f6fb2'; g.fillRect(6, 6, 24, 52); g.fillStyle = '#1b1d24'; g.font = 'bold 40px system-ui,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(txt, 140, 34);
  return tex(c);
}
export function chevronTexture() {
  const [c, g] = canvas(128, 64); g.fillStyle = '#111'; g.fillRect(0, 0, 128, 64); g.fillStyle = '#ffd21a';
  for (let i = 0; i < 3; i++) { const x = 18 + i * 34; g.beginPath(); g.moveTo(x, 8); g.lineTo(x + 22, 32); g.lineTo(x, 56); g.lineTo(x + 10, 56); g.lineTo(x + 32, 32); g.lineTo(x + 10, 8); g.closePath(); g.fill(); }
  return tex(c);
}
export function tunnelTexture() { // baked-light tile wall, u around the arch, v along 10 m
  const W = 256, H = 256, [c, g] = canvas(W, H), n = tnoise(W, 16, 3, 41), im = g.createImageData(W, H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x, u = x / W; let s;
    if (u < 0.28 || u > 0.72) { const tile = ((x % 16) < 1 || (y % 16) < 1) ? 0.55 : 1; s = (0.78 + n[i] * 0.12) * tile; } // tiled lower walls
    else s = 0.34 + n[i] * 0.2; // sprayed concrete crown
    const lamp = Math.exp(-((y / H - 0.5) ** 2) / 0.02) * (u > 0.45 && u < 0.55 ? 1 : 0.55); // light from ceiling lamp
    const k = 0.35 + 0.65 * lamp + (u < 0.04 || u > 0.96 ? -0.15 : 0);
    const o = i * 4; im.data[o] = clamp(s * k * 1.05, 0, 1) * 255; im.data[o + 1] = clamp(s * k * 0.9, 0, 1) * 255; im.data[o + 2] = clamp(s * k * 0.7, 0, 1) * 255; im.data[o + 3] = 255;
  }
  g.putImageData(im, 0, 0); return tex(c);
}
export function stripeTexture() { // lighthouse red/white bands
  const [c, g] = canvas(8, 256); for (let i = 0; i < 8; i++) { g.fillStyle = i % 2 ? '#c8252b' : '#f3f1ea'; g.fillRect(0, i * 32, 8, 32); }
  return tex(c);
}
export function bannerTexture(text, col) {
  const [c, g] = canvas(512, 96); const gr = g.createLinearGradient(0, 0, 512, 0); gr.addColorStop(0, col[0]); gr.addColorStop(1, col[1]);
  g.fillStyle = gr; g.fillRect(0, 0, 512, 96); g.fillStyle = 'rgba(0,0,0,.25)'; for (let x = 0; x < 512; x += 32) g.fillRect(x, 0, 16, 8), g.fillRect(x + 16, 88, 16, 8);
  g.fillStyle = '#fff'; g.font = '900 54px system-ui,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, 256, 50); return tex(c);
}
export function windowTexture() { // house facade window grid (alpha = glass)
  const [c, g] = canvas(64, 64); g.fillStyle = '#3a3f47'; g.fillRect(0, 0, 64, 64); g.fillStyle = '#f6f1e3'; g.fillRect(0, 0, 64, 4); g.fillRect(0, 60, 64, 4); g.fillRect(0, 0, 4, 64); g.fillRect(60, 0, 4, 64); g.fillRect(30, 0, 4, 64); g.fillRect(0, 30, 64, 4);
  return tex(c);
}
