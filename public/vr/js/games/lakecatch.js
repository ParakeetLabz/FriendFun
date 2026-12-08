// Lake Catch — 3-minute fishing session: cast, wait for the bite, then keep the line tension in the green while you reel.
import { game as _game, T, rand, pick } from '../vr.js?v=1';
import { M } from '../models.js?v=1';
import { buildPlayer, animatePlayer } from '../player.js?v=1';
// ---- local visual/input kit (inlined per game file) ----
const _g = {}, _m = {};
const geo = (k, f) => _g[k] || (_g[k] = f());
function mat(c, o) { const k = c + (o ? JSON.stringify(o) : ''); if (_m[k]) return _m[k]; const { basic, ...r } = o || {}; return (_m[k] = basic ? new T.MeshBasicMaterial({ color: c, ...r }) : new T.MeshStandardMaterial({ color: c, roughness: 0.55, metalness: 0.04, ...r })); }
const rgeo = (w, h, d, r = 0.08) => geo('r' + [w, h, d, r], () => new T.RoundedBoxGeometry(w, h, d, 2, Math.max(0.001, Math.min(r, Math.min(w, h, d) / 2 - 0.002))));
const M_ = (g, c, o, x, y, z, p) => { const m = new T.Mesh(g, c && c.isMaterial ? c : mat(c, o)); m.position.set(x || 0, y || 0, z || 0); if (p) p.add(m); return m; };
const rb = (w, h, d, c, x, y, z, p, r, o) => M_(rgeo(w, h, d, r), c, o, x, y, z, p);
const bx = (w, h, d, c, x, y, z, p, o) => M_(geo('b' + [w, h, d], () => new T.BoxGeometry(w, h, d)), c, o, x, y, z, p);
const cy = (a, b, h, c, x, y, z, p, n = 16, o) => M_(geo('c' + [a, b, h, n], () => new T.CylinderGeometry(a, b, h, n)), c, o, x, y, z, p);
const sp = (r, c, x, y, z, p, o, n = 16) => M_(geo('s' + [r, n], () => new T.SphereGeometry(r, n, Math.max(6, n * 0.7 | 0))), c, o, x, y, z, p);
const cn = (r, h, c, x, y, z, p, n = 8, o) => M_(geo('k' + [r, h, n], () => new T.ConeGeometry(r, h, n)), c, o, x, y, z, p);
const tor = (r, t, c, x, y, z, p, o, arc = 6.2832) => M_(geo('t' + [r, t, arc], () => new T.TorusGeometry(r, t, 10, 28, arc)), c, o, x, y, z, p);
function skyDome(G, stops, R = 300) {
  const c = document.createElement('canvas'); c.width = 4; c.height = 256; const g = c.getContext('2d'), gr = g.createLinearGradient(0, 0, 0, 256);
  stops.forEach(([p, col]) => gr.addColorStop(p, col)); g.fillStyle = gr; g.fillRect(0, 0, 4, 256);
  const tx = new T.CanvasTexture(c); tx.colorSpace = T.SRGBColorSpace;
  const m = new T.Mesh(new T.SphereGeometry(R, 24, 16), new T.MeshBasicMaterial({ map: tx, side: T.BackSide, fog: false, depthWrite: false }));
  m.renderOrder = -1; G.scene.add(m); G.scene.background = null; return m;
}
function blobShadow(p, r = 1, op = 0.3, y = 0.02) { const m = new T.Mesh(geo('blob', () => new T.CircleGeometry(1, 20)), mat(0, { basic: 1, transparent: true, opacity: op, depthWrite: false })); m.scale.setScalar(r); m.rotation.x = -Math.PI / 2; m.position.y = y; if (p) p.add(m); return m; }
function canvasTex(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; return t; }
function label(txt, o = {}) {
  const fs = o.fs || 44, pad = 16, c = document.createElement('canvas'), g = c.getContext('2d'); g.font = `900 ${fs}px system-ui,sans-serif`;
  c.width = Math.ceil(g.measureText(txt).width + pad * 2); c.height = fs + pad * 1.4 | 0; g.font = `900 ${fs}px system-ui,sans-serif`;
  if (o.bg !== null) { g.fillStyle = o.bg || 'rgba(12,16,34,.78)'; const r = 14; g.beginPath(); g.roundRect ? g.roundRect(0, 0, c.width, c.height, r) : g.rect(0, 0, c.width, c.height); g.fill(); }
  g.fillStyle = o.color || '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(txt, c.width / 2, c.height / 2 + 2);
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace;
  const s = new T.Sprite(new T.SpriteMaterial({ map: t, transparent: true, depthTest: o.depth !== false })); const h = o.h || 0.8; s.scale.set(h * c.width / c.height, h, 1); return s;
}
const FX = [];
function burst(G, x, y, z, color, n = 10, spd = 4, size = 0.18, life = 0.6, grav = 6) {
  for (let i = 0; i < n; i++) { let p = FX.find(f => f.l <= 0); if (!p) { if (FX.length > 240) break; p = { m: new T.Mesh(geo('fx', () => new T.BoxGeometry(1, 1, 1)), mat(0xffffff, { basic: 1 })), l: 0 }; G.scene.add(p.m); FX.push(p); }
    p.m.material = mat(color, { basic: 1 }); p.m.visible = true; p.m.position.set(x, y, z); p.m.scale.setScalar(size * (0.6 + Math.random() * 0.8));
    const a = Math.random() * 6.283, b = Math.random() * 2 - 1, s = spd * (0.4 + Math.random() * 0.8), q = Math.sqrt(1 - b * b);
    p.v = [Math.cos(a) * q * s, Math.abs(b) * s + spd * 0.3, Math.sin(a) * q * s]; p.l = p.L = life * (0.6 + Math.random() * 0.6); p.g = grav; p.s0 = p.m.scale.x; }
}
function fxStep(dt) { for (const p of FX) { if (p.l <= 0) continue; p.l -= dt; if (p.l <= 0) { p.m.visible = false; continue; } p.v[1] -= p.g * dt; p.m.position.x += p.v[0] * dt; p.m.position.y += p.v[1] * dt; p.m.position.z += p.v[2] * dt; p.m.rotation.x += dt * 5; p.m.rotation.y += dt * 4; p.m.scale.setScalar(p.s0 * Math.max(0.05, p.l / p.L)); } }
function fxClear() { for (const p of FX) { p.l = 0; p.m.visible = false; } }
// DOM overlay helpers
const css = (el, s) => (Object.assign(el.style, s), el);
function ui(html, s) { const d = document.createElement('div'); d.innerHTML = html || ''; css(d, Object.assign({ position: 'fixed', zIndex: 5, pointerEvents: 'none', color: '#eef2ff', fontFamily: 'system-ui,sans-serif', fontWeight: 800, textShadow: '0 2px 6px rgba(0,0,0,.45)' }, s || {})); document.body.appendChild(d); return d; }
let _toastEl, _toastT;
function toast(msg, color = '#ffd23f', ms = 1100) {
  if (!_toastEl) _toastEl = ui('', { left: 0, right: 0, top: '22%', textAlign: 'center', fontSize: '34px', fontWeight: 900, transition: 'opacity .25s, transform .25s', opacity: 0 });
  _toastEl.textContent = msg; _toastEl.style.color = color; _toastEl.style.opacity = 1; _toastEl.style.transform = 'scale(1.08)';
  setTimeout(() => _toastEl && (_toastEl.style.transform = 'scale(1)'), 120); clearTimeout(_toastT); _toastT = setTimeout(() => (_toastEl.style.opacity = 0), ms);
}
// pointer drag on the 3D canvas (only while playing): h.down(x,y,e) h.move(x,y,e) h.up(x,y,e)  — CSS px
function drag(G, h) {
  const cv = G.renderer.domElement; let id = null;
  cv.addEventListener('pointerdown', e => { if (G.state !== 'play' || id !== null) return; id = e.pointerId; try { cv.setPointerCapture(id); } catch (_) {} h.down && h.down(e.clientX, e.clientY, e); });
  cv.addEventListener('pointermove', e => { if (G.state !== 'play') return; if (id === null) { h.hover && h.hover(e.clientX, e.clientY, e); return; } if (e.pointerId === id) h.move && h.move(e.clientX, e.clientY, e); });
  const end = e => { if (e.pointerId !== id) return; id = null; if (G.state === 'play') h.up && h.up(e.clientX, e.clientY, e); };
  cv.addEventListener('pointerup', end); cv.addEventListener('pointercancel', end);
}
const _rc = new T.Raycaster(), _v2 = new T.Vector2();
function rayY(G, x, y, py = 0, out = new T.Vector3()) {
  _v2.set(x / innerWidth * 2 - 1, -(y / innerHeight) * 2 + 1); _rc.setFromCamera(_v2, G.camera);
  const r = _rc.ray; if (Math.abs(r.direction.y) < 1e-5) return null; const t = (py - r.origin.y) / r.direction.y; if (t < 0) return null; return out.copy(r.origin).addScaledVector(r.direction, t);
}
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const lerp = (a, b, k) => a + (b - a) * k;
const keys = new Set(); addEventListener('keydown', e => keys.add(e.code)); addEventListener('keyup', e => keys.delete(e.code));
// ---- end kit ----
// test hook: page hash containing "fast" runs several sim steps per rendered frame (headless tests only)
const FAST = /fast/.test(location.hash) ? 6 : 1;
const game = o => { if (FAST > 1 && o.update) { const u = o.update; o.update = (G, dt, t) => { for (let i = 0; i < FAST && G.state === 'play'; i++) u(G, 0.05, t + i * 0.05); }; } return _game(o); };

const TIERS = { C: ['Common', '#d8dee9'], U: ['Uncommon', '#5dff8a'], R: ['Rare', '#5aa8ff'], E: ['Epic', '#c77dff'], L: ['Legendary', '#ffd23f'] };
const FISH = [
  { n: 'Mud Minnow', t: 'C', w: 22, p: 6, s: 1, c: 0x8a8f6a, kg: [0.1, 0.3], sz: 0.5, mk: 'plain' },
  { n: 'Pebble Perch', t: 'C', w: 20, p: 10, s: 1.4, c: 0x9bb06a, kg: [0.3, 1.1], sz: 0.7, mk: 'stripes', c2: 0x4a5a2a },
  { n: 'Reed Bream', t: 'C', w: 16, p: 12, s: 1.6, c: 0xc9b98a, kg: [0.5, 1.8], sz: 0.8, mk: 'plain' },
  { n: 'Sunny Gill', t: 'C', w: 15, p: 14, s: 1.5, c: 0xffb03a, kg: [0.2, 0.8], sz: 0.6, mk: 'spots', c2: 0x3d7bff },
  { n: 'Old Boot', t: 'C', w: 6, p: 1, s: 0.6, c: 0x5a3a22, kg: [0.6, 0.9], sz: 0.6, boot: true },
  { n: 'Freckled Trout', t: 'U', w: 9, p: 25, s: 2.2, c: 0x8fbf9f, kg: [0.8, 3], sz: 0.9, mk: 'spots', c2: 0x2a3a2a },
  { n: 'Stripe Bass', t: 'U', w: 8, p: 30, s: 2.5, c: 0xb8c4cc, kg: [1, 4], sz: 1, mk: 'stripes', c2: 0x2b3350 },
  { n: 'Lantern Carp', t: 'U', w: 7, p: 28, s: 2.3, c: 0xff8a3a, kg: [1.5, 5], sz: 1.05, mk: 'plain', glow: 0x552200 },
  { n: 'Glass Pike', t: 'R', w: 4, p: 60, s: 3.2, c: 0x9fe8ff, kg: [2, 7], sz: 1.3, mk: 'stripes', c2: 0x3a8aa8, op: 0.8, long: true },
  { n: 'Velvet Catfish', t: 'R', w: 3.5, p: 70, s: 3.4, c: 0x4a3a5a, kg: [3, 10], sz: 1.25, mk: 'whisk' },
  { n: 'Ember Salmon', t: 'R', w: 3, p: 80, s: 3.6, c: 0xff4f3a, kg: [2.5, 8], sz: 1.2, mk: 'spots', c2: 0xffd23f, glow: 0x441100 },
  { n: 'Moonscale Koi', t: 'E', w: 1.4, p: 150, s: 4, c: 0xf4f1ff, kg: [3, 9], sz: 1.25, mk: 'spots', c2: 0xff3d6e, glow: 0x223355 },
  { n: 'Thunder Gar', t: 'E', w: 1.1, p: 170, s: 4.4, c: 0x3d5aff, kg: [5, 14], sz: 1.5, mk: 'stripes', c2: 0xffd23f, long: true, glow: 0x0a1a66 },
  { n: 'Crowned Sturgeon', t: 'L', w: 0.45, p: 400, s: 4.8, c: 0x6a7a8a, kg: [12, 40], sz: 1.8, mk: 'crown', long: true },
  { n: 'Starfin Leviathan', t: 'L', w: 0.3, p: 500, s: 5, c: 0x1a1446, kg: [20, 60], sz: 1.9, mk: 'stars', glow: 0x3322aa },
];
let streak = 0, sparkle, flies, GG, angler, rod, rodTip, bobber, line, phase, phT, charge, chDir, aimX, cast, fish, tension, prog, slackT, runT, running, timeLeft, lastT, score, caught, hudEl, timeEl, reelEl, cardEl, show, ripples, shadows, ptrDown, dex, biteWin, nibT, waterMat, tipV = new T.Vector3();
function fishModel(f) {
  const g = new T.Group(), s = f.sz;
  if (f.boot) { rb(0.5, 0.7, 0.35, f.c, 0, 0.2, 0, g, 0.12); rb(0.85, 0.3, 0.38, f.c, 0.18, -0.15, 0, g, 0.12); rb(0.9, 0.08, 0.4, 0x2a1a10, 0.18, -0.32, 0, g, 0.03); for (let i = 0; i < 3; i++) bx(0.02, 0.02, 0.36, 0xeeeeee, -0.05, 0.25 - i * 0.12, 0.02, g); return g; }
  const o = { roughness: 0.35, metalness: 0.15, emissive: f.glow || 0, emissiveIntensity: f.glow ? 0.8 : 0 }; if (f.op) Object.assign(o, { transparent: true, opacity: f.op });
  const L = f.long ? 1.9 : 1.4, body = sp(0.5 * s, mat(f.c, o), 0, 0, 0, g, null, 20); body.scale.set(L, 0.72, 0.5);
  const belly = sp(0.42 * s, mat(new T.Color(f.c).lerp(new T.Color(0xffffff), 0.5).getHex(), { roughness: 0.4 }), 0.05 * s, -0.12 * s, 0, g, null, 16); belly.scale.set(L * 0.95, 0.5, 0.46);
  const tail = cn(0.32 * s, 0.5 * s, mat(new T.Color(f.c).multiplyScalar(0.8).getHex(), o), -0.5 * s * L - 0.18 * s, 0, 0, g, 4); tail.rotation.z = -Math.PI / 2; tail.scale.z = 0.18;
  const dors = cn(0.2 * s, 0.35 * s, mat(new T.Color(f.c).multiplyScalar(0.75).getHex(), o), 0, 0.38 * s, 0, g, 4); dors.scale.z = 0.15; dors.rotation.z = 0.4;
  for (const z of [-1, 1]) { const fin = cn(0.1 * s, 0.25 * s, mat(new T.Color(f.c).multiplyScalar(0.8).getHex()), 0.15 * s, -0.15 * s, z * 0.22 * s, g, 4); fin.rotation.set(z * 0.8, 0, 2.2); fin.scale.z = 0.3;
    sp(0.07 * s, 0xffffff, 0.45 * s * L * 0.82, 0.08 * s, z * 0.17 * s, g, null, 10); sp(0.04 * s, 0x15151c, 0.47 * s * L * 0.84, 0.08 * s, z * 0.2 * s, g, null, 8); }
  const c2 = f.c2 ?? 0x15151c;
  if (f.mk === 'stripes') for (let i = -2; i <= 2; i++) { const st = rb(0.06 * s, 0.6 * s, 0.52 * s, c2, i * 0.17 * s * L, 0.02 * s, 0, g, 0.02); st.scale.z = 1; st.material = mat(c2); }
  if (f.mk === 'spots' || f.mk === 'stars') for (let i = 0; i < 12; i++) { const a = rand(-0.7, 0.7) * L * 0.5 * s, b = rand(-0.12, 0.25) * s; for (const z of [-1, 1]) sp(f.mk === 'stars' ? 0.035 * s : 0.05 * s, f.mk === 'stars' ? mat(0xfff6a0, { emissive: 0xfff6a0, emissiveIntensity: 1 }) : c2, a, b, z * 0.23 * s, g, null, 6); }
  if (f.mk === 'whisk') for (const z of [-1, 1]) for (const y of [-0.05, -0.15]) { const w = cy(0.012, 0.006, 0.6 * s, 0x2a2030, 0.62 * s * L * 0.9, y * s, z * 0.1 * s, g, 4); w.rotation.set(z * 0.5, 0, 1.2); }
  if (f.mk === 'crown') { for (let i = -2; i <= 2; i++) { const k = cn(0.06 * s, 0.22 * s, mat(0xffd23f, { metalness: 0.8, roughness: 0.25, emissive: 0x553300 }), i * 0.08 * s + 0.25 * s, 0.42 * s, 0, g, 5); void k; } for (let i = -3; i <= 3; i++) rb(0.1 * s, 0.1 * s, 0.1 * s, 0xdfe6f5, i * 0.2 * s, 0.33 * s, 0, g, 0.03); }
  return g;
}
function rollFish(dist) {
  const far = clamp((dist - 6) / 18, 0, 1), boost = { C: 1 - far * 0.45, U: 1 + far * 0.5, R: 1 + far * 1.5, E: 1 + far * 2.5, L: 1 + far * 3.5 };
  const tot = FISH.reduce((a, f) => a + f.w * boost[f.t], 0); let r = Math.random() * tot;
  for (const f of FISH) { r -= f.w * boost[f.t]; if (r <= 0) return f; } return FISH[0];
}
function world(G) {
  skyDome(G, [[0, '#3a7fd8'], [0.55, '#9ed2ff'], [0.85, '#ffe3b8'], [1, '#ffd6a0']]);
  waterMat = new T.MeshStandardMaterial({ color: 0x2f8fc8, roughness: 0.12, metalness: 0.35, transparent: true, opacity: 0.92 });
  const w = new T.Mesh(new T.CircleGeometry(70, 48), waterMat); w.rotation.x = -Math.PI / 2; w.position.set(0, 0, -20); G.scene.add(w);
  const deep = new T.Mesh(new T.CircleGeometry(70, 48), mat(0x14466e, { basic: 1 })); deep.rotation.x = -Math.PI / 2; deep.position.set(0, -1.2, -20); G.scene.add(deep);
  // shore ring
  const sh = new T.Mesh(new T.RingGeometry(46, 140, 48), mat(0x5aa84a, { roughness: 1 })); sh.rotation.x = -Math.PI / 2; sh.position.set(0, 0.06, -20); G.scene.add(sh);
  const sand = new T.Mesh(new T.RingGeometry(42, 47, 48), mat(0xe8d49a, { roughness: 1 })); sand.rotation.x = -Math.PI / 2; sand.position.set(0, 0.03, -20); G.scene.add(sand);
  const land = new T.Mesh(new T.PlaneGeometry(60, 30), mat(0x5aa84a, { roughness: 1 })); land.rotation.x = -Math.PI / 2; land.position.set(0, 0.07, 14); G.scene.add(land);
  M.scatter(G.scene, 'pine', 80, { area: [90, 90], cz: -20, avoid: (x, z) => Math.hypot(x, z + 20) < 49, scale: 2.2 });
  M.scatter(G.scene, 'tree', 30, { area: [30, 8], cz: 12, avoid: (x, z) => Math.abs(x) < 5, scale: 1.6 });
  for (let i = 0; i < 7; i++) { const m = cn(rand(25, 45), rand(30, 55), 0x6a7fa8, rand(-150, 150), 10, -150 - rand(0, 40), G.scene, 6, { flat: true }); const cap = cn(m.geometry.parameters.radius * 0.35, m.geometry.parameters.height * 0.35, 0xf4f6ff, m.position.x, m.position.y + m.geometry.parameters.height * 0.33, m.position.z, G.scene, 6, { flat: true }); void cap; }
  for (let i = 0; i < 8; i++) { const c = M.cloud(); c.position.set(rand(-100, 100), rand(28, 45), rand(-160, -80)); c.scale.setScalar(rand(3, 5)); G.scene.add(c); }
  // dock
  const wood = [mat(0xa8743f), mat(0x95653a)];
  for (let i = 0; i < 14; i++) rb(2.4, 0.14, 0.42, wood[i & 1], 0, 0.55, 6 - i * 0.46, G.scene, 0.04);
  for (const x of [-1.05, 1.05]) for (let z = 6; z >= -0.4; z -= 1.6) cy(0.12, 0.12, 1.6, 0x6b4426, x, -0.2, z, G.scene, 8);
  rb(0.6, 0.5, 0.5, 0x3d7bff, -0.7, 0.87, 0.2, G.scene, 0.08); rb(0.64, 0.08, 0.54, 0xffffff, -0.7, 1.13, 0.2, G.scene, 0.03); // tackle box
  const bucket = cy(0.22, 0.18, 0.4, 0xd9d9e0, 0.75, 0.82, 0.6, G.scene, 14, { metalness: 0.5 }); void bucket;
  // lily pads + reeds
  for (let i = 0; i < 26; i++) { const a = rand(0, 6.28), r = rand(4, 30), x = Math.cos(a) * r, z = -20 + Math.sin(a) * r; if (z > -3 && Math.abs(x) < 4) continue; const lp = cy(rand(0.3, 0.6), 0.5, 0.03, 0x4cbb5a, x, 0.02, z, G.scene, 12); void lp; if (Math.random() < 0.3) sp(0.12, 0xff8fc8, x, 0.1, z, G.scene, null, 8); }
  for (let i = 0; i < 60; i++) { const a = rand(0, 6.28), x = Math.cos(a) * rand(40, 44), z = -20 + Math.sin(a) * rand(40, 44); const h = rand(0.8, 1.8); cy(0.03, 0.04, h, 0x6a8a3a, x, h / 2, z, G.scene, 4); if (Math.random() < 0.5) cy(0.07, 0.07, 0.3, 0x6b4426, x, h, z, G.scene, 6); }
  // fish shadows for ambience
  shadows = []; for (let i = 0; i < 9; i++) { const s = new T.Mesh(geo('fsh', () => new T.CircleGeometry(1, 14)), mat(0x0a2a44, { basic: 1, transparent: true, opacity: 0.35, depthWrite: false })); s.rotation.x = -Math.PI / 2; s.scale.set(rand(0.4, 1.1), rand(0.15, 0.3), 1); s.position.set(rand(-15, 15), 0.01, rand(-30, -5)); G.scene.add(s); shadows.push({ m: s, a: rand(0, 6), sp: rand(0.3, 1), r: rand(2, 6), cx: s.position.x, cz: s.position.z }); }
}
function setLine(G) {
  rodTip.getWorldPosition(tipV);
  const p = line.geometry.attributes.position, N = 16, e = bobber.position; let sag = phase === 'reel' ? 0.1 : phase === 'cast' ? 0.2 : 0.9 + (tension ? -tension : 0);
  const pt = i => { const k = i / (N - 1); return bobber.visible ? [lerp(tipV.x, e.x, k), lerp(tipV.y, e.y + 0.1, k) - Math.sin(k * Math.PI) * sag * Math.hypot(e.z - tipV.z, e.x - tipV.x) * 0.06, lerp(tipV.z, e.z, k)] : [tipV.x, tipV.y - i * 0.05, tipV.z]; };
  for (let i = 0; i < N - 1; i++) { p.setXYZ(i * 2, ...pt(i)); p.setXYZ(i * 2 + 1, ...pt(i + 1)); }
  p.needsUpdate = true;
}
function ripple(G, x, z, big) { const r = ripples.find(q => q.l <= 0) || (ripples.length < 10 && (ripples[ripples.length] = { m: (() => { const m = new T.Mesh(geo('rip', () => new T.RingGeometry(0.85, 1, 28)), new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.7, depthWrite: false })); m.rotation.x = -Math.PI / 2; G.scene.add(m); return m; })(), l: 0 }));
  if (!r) return; r.m.position.set(x, 0.02, z); r.l = 1; r.big = big ? 2.2 : 1; r.m.visible = true; }
function hud() { hudEl.innerHTML = `Caught <b style="color:#ffd23f">${caught}</b> · Species ${dex.size}/${FISH.length - 1}` + (streak > 1 ? ` · <b style="color:#7ff3ff">Streak ${streak}</b>` : ''); }
function reelUI() {
  if (phase !== 'reel') { reelEl.style.display = 'none'; return; } reelEl.style.display = 'block';
  const tc = tension > 0.85 ? '#ff4f4f' : tension < 0.12 ? '#9fb3ff' : '#5dff8a';
  reelEl.innerHTML = `<div style="font-size:13px;margin-bottom:4px">${running ? '<span style="color:#ff8a5a">The fish is running! Ease off</span>' : 'Hold to reel · let go to ease'}</div>
  <div style="position:relative;height:18px;border-radius:9px;background:linear-gradient(90deg,#6a7ab8 0 12%,#2fae5a 12% 85%,#d33 85%);overflow:hidden;box-shadow:inset 0 0 0 2px rgba(0,0,0,.35)">
  <div style="position:absolute;top:-2px;bottom:-2px;left:calc(${(tension * 100).toFixed(1)}% - 3px);width:6px;background:#fff;border-radius:3px;box-shadow:0 0 6px ${tc}"></div></div>
  <div style="margin-top:8px;height:10px;border-radius:5px;background:rgba(255,255,255,.18);overflow:hidden"><div style="height:100%;width:${(prog * 100).toFixed(1)}%;background:linear-gradient(90deg,#ffd23f,#ff7a1a)"></div></div>
  <div style="font-size:11px;opacity:.8;margin-top:3px">TENSION &nbsp;·&nbsp; REEL IN</div>`;
}
function press(G) {
  if (G.state !== 'play') return;
  if (phase === 'ready') { phase = 'charge'; charge = 0; chDir = 1; }
  else if (phase === 'wait') { // struck too early
    if (nibT > 0) { G.fx.sfx('hurt'); toast('Too early — it got spooked', '#9fb3ff', 1000); cast.wait = rand(2.5, 4.5); nibT = 0; } else { toast('Nothing yet…', '#9fb3ff', 700); } }
  else if (phase === 'bite') { phase = 'reel'; tension = 0.4; prog = 0.3; slackT = 0; runT = rand(1, 2.5); running = false; toast('Hooked! ' , '#ffd23f', 700); G.fx.sfx('hit'); G.fx.buzz(40); G.fx.shake(0.4); burst(G, bobber.position.x, 0.2, bobber.position.z, 0xffffff, 12, 3, 0.08, 0.5); }
}
function releasePress(G) { if (phase === 'charge') doCast(G); }
function doCast(G) {
  const dist = 6 + charge * 20; phase = 'cast'; phT = 0;
  cast = { from: new T.Vector3(), to: new T.Vector3(clamp(aimX * dist * 0.5, -14, 14), 0, -2.4 - dist), dist, wait: rand(2, 5.5) - charge * 0.6, dur: 0.5 + charge * 0.5 };
  rodTip.getWorldPosition(cast.from); bobber.visible = true; G.fx.sfx('dash');
}
function land(G) { G.fx.sfx('tap'); phase = 'wait'; phT = 0; ripple(G, bobber.position.x, bobber.position.z, true); burst(G, bobber.position.x, 0.1, bobber.position.z, 0xbfe8ff, 8, 2.5, 0.07, 0.4); nibT = 0; }
function endFish(G, msg, col) { streak = 0; G.fx.sfx('hurt'); if (/SNAP/.test(msg)) { G.fx.shake(1); G.fx.flash('#ff4f4f', 0.3); } phase = 'ready'; bobber.visible = false; fish = null; toast(msg, col, 1200); reelUI(); hud(); }
function landFish(G) {
  const f = fish, kg = rand(f.kg[0], f.kg[1]), k = (kg - f.kg[0]) / (f.kg[1] - f.kg[0] || 1), pts0 = Math.round(f.p * (0.8 + 0.5 * k));
  if (!f.boot) streak++; const mult = 1 + Math.min(5, Math.max(0, streak - 1)) * 0.2, pts = Math.round(pts0 * (f.boot ? 1 : mult));
  G.fx.sfx(f.t === 'L' ? 'power' : 'coin'); if (f.t === 'L') { G.fx.flash('#ffd23f', 0.35); G.fx.shake(0.6); } if (streak > 1 && !f.boot) G.fx.combo(streak);
  score += pts; caught++; G.setScore(score); const isNew = !f.boot && !dex.has(f.n); if (!f.boot) dex.add(f.n); hud();
  phase = 'show'; phT = 0; bobber.visible = false; reelUI();
  if (show) G.camera.remove(show); show = fishModel(f); const sc = 1.1 / Math.max(0.6, f.sz * (f.long ? 1.4 : 1)); show.scale.setScalar(sc); show.position.set(0, -0.15, -3.2); show.rotation.y = 0.4; G.camera.add(show);
  const [tn, tc] = TIERS[f.t];
  cardEl.innerHTML = `<div style="font-size:13px;color:${tc};letter-spacing:2px">${tn.toUpperCase()}${isNew ? ' · NEW!' : ''}</div><div style="font-size:26px;font-weight:900">${f.n}</div><div style="font-size:14px;opacity:.9">${f.boot ? 'Well… it’s a boot.' : kg.toFixed(2) + ' kg'} · <b style="color:#ffd23f">+${pts}</b>${mult > 1 && !f.boot ? ` <span style="color:#7ff3ff">(streak x${mult.toFixed(1)})</span>` : ''}</div>`;
  cardEl.style.display = 'block'; burst(G, 0, 1.5, -1, f.t === 'L' ? 0xffd23f : 0xffffff, f.t === 'L' ? 30 : 10, 3, 0.08, 0.8);
}
game({
  id: 'lakecatch', title: 'Lake Catch', sky: 0x9ed2ff, fov: 55, shadows: false,
  howto: '3-minute session. <b>Hold</b> to power up, <b>let go</b> to cast (drag sideways to aim). When the bobber <b>dunks</b>, tap fast to hook. Then <b>hold to reel</b> but keep the needle in the <b>green</b> — ease off when the fish runs.<br>Cast far for rarer fish! Land fish in a row for a <b>streak multiplier</b>. Keys: Space / Enter / ◀ ▶.',
  keys: '[Space] / [Enter] hold = power, release = cast · [←] [→] aim · tap to hook · hold to reel',
  init(G) {
    world(G); ripples = []; dex = new Set();
    { const g = new T.BufferGeometry(), p = []; for (let i = 0; i < 90; i++) p.push(rand(-18, 18), 0.06, rand(-34, -3)); g.setAttribute('position', new T.Float32BufferAttribute(p, 3));
      sparkle = new T.Points(g, new T.PointsMaterial({ color: 0xffffff, size: 0.18, transparent: true, opacity: 0.6, depthWrite: false })); G.scene.add(sparkle);
      const fg = new T.BufferGeometry(), fp = []; for (let i = 0; i < 24; i++) fp.push(rand(-12, 12), rand(0.6, 2.5), rand(-20, -4)); fg.setAttribute('position', new T.Float32BufferAttribute(fp, 3));
      flies = new T.Points(fg, new T.PointsMaterial({ color: 0xfff27a, size: 0.14, transparent: true, opacity: 0.9, depthWrite: false })); G.scene.add(flies); }
    angler = buildPlayer({ head: '#f2b38a', torso: '#3fae4f', larm: '#f2b38a', rarm: '#f2b38a', lleg: '#3a4a7a', rleg: '#3a4a7a' }); angler.scale.setScalar(0.33); angler.position.set(0.15, 0.62, -0.1); angler.rotation.y = Math.PI; G.scene.add(angler);
    const hat = new T.Group(); hat.position.y = 1.25; angler.userData.limbs.head.add(hat); cy(1.1, 1.1, 0.12, 0xe8d49a, 0, 0, 0, hat, 20); cy(0.65, 0.7, 0.55, 0xe8d49a, 0, 0.3, 0, hat, 20); cy(0.71, 0.71, 0.14, 0xd94848, 0, 0.12, 0, hat, 20);
    rod = new T.Group(); G.scene.add(rod); rod.position.set(0.55, 1.45, -0.45);
    const shaft = cy(0.025, 0.045, 3.2, 0x3a2a1a, 0, 1.6, 0, rod, 6); void shaft; cy(0.05, 0.05, 0.5, 0x15151c, 0, 0.05, 0, rod, 8); const reel = cy(0.1, 0.1, 0.08, 0xc0c8d8, 0.08, 0.35, 0, rod, 12, { metalness: 0.7 }); reel.rotation.z = Math.PI / 2;
    rodTip = new T.Object3D(); rodTip.position.y = 3.2; rod.add(rodTip);
    bobber = new T.Group(); G.scene.add(bobber); sp(0.12, 0xff3d3d, 0, 0, 0, bobber, null, 12); const bt = sp(0.12, 0xffffff, 0, 0.0, 0, bobber, null, 12); bt.scale.set(1.02, 0.5, 1.02); bt.position.y = -0.06; cy(0.015, 0.015, 0.2, 0x15151c, 0, 0.16, 0, bobber, 4); bobber.visible = false;
    const lg = new T.BufferGeometry(); lg.setAttribute('position', new T.Float32BufferAttribute(new Array(30 * 3).fill(0), 3)); line = new T.LineSegments(lg, new T.LineBasicMaterial({ color: 0xeef2ff, transparent: true, opacity: 0.85 })); line.frustumCulled = false; G.scene.add(line);
    G.scene.add(G.camera); G.camera.position.set(2.2, 3.4, 3.6); G.camera.lookAt(0, 0.2, -12);
    hudEl = ui('', { top: '60px', left: 0, right: 0, textAlign: 'center', fontSize: '15px' });
    timeEl = ui('', { top: '82px', left: 0, right: 0, textAlign: 'center', fontSize: '26px', fontWeight: 900 });
    reelEl = ui('', { left: '50%', bottom: '40px', width: 'min(330px,86vw)', transform: 'translateX(-50%)', background: 'rgba(12,16,34,.8)', borderRadius: '16px', padding: '10px 14px', textAlign: 'center', display: 'none' });
    cardEl = ui('', { left: '50%', top: '22%', transform: 'translateX(-50%)', textAlign: 'center', background: 'rgba(12,16,34,.78)', borderRadius: '16px', padding: '10px 18px', display: 'none', whiteSpace: 'nowrap' });
    drag(G, { down(x) { ptrDown = { x, a: aimX }; press(G); }, move(x) { if (ptrDown && (phase === 'charge')) aimX = clamp(ptrDown.a + (x - ptrDown.x) / innerWidth * 2.2, -1, 1); }, up() { ptrDown = null; releasePress(G); } });
    GG = G; const isK = c => c === 'Space' || c === 'Enter' || c === 'NumpadEnter';
    let sp_ = false; addEventListener('keydown', e => { if (isK(e.code) && !e.repeat && !sp_) { sp_ = true; press(G); } }); addEventListener('keyup', e => { if (isK(e.code)) { sp_ = false; releasePress(G); } });
    phase = 'menu'; aimX = 0; tension = 0; prog = 0;
    window.__t = { end: () => { timeLeft = 1; }, S: () => ({ phase, score, caught, tension, prog }), hook: () => { if (phase === 'wait') { cast.wait = 0; } } };
  },
  start(G) { phase = 'ready'; score = 0; caught = 0; streak = 0; dex.clear(); timeLeft = 180; lastT = performance.now(); aimX = 0; bobber.visible = false; cardEl.style.display = 'none'; if (show) { G.camera.remove(show); show = null; } fxClear(); hud(); G.setScore(0); toast('Hold to cast!', '#ffffff', 1100); },
  idle(G, dt, t) { fxStep(dt); animatePlayer(angler, 'idle', t, dt); setLine(G); shadowsStep(dt, t); if (G.state === 'over') { reelEl.style.display = 'none'; cardEl.style.display = 'none'; timeEl.textContent = ''; } },
  update(G, dt, t) {
    fxStep(dt); phT += dt; shadowsStep(dt, t);
    const now = performance.now(); timeLeft -= (now - lastT) / 1000; lastT = now;
    if (timeLeft <= 0 && phase !== 'reel' && phase !== 'show') { timeLeft = 0; reelEl.style.display = 'none'; cardEl.style.display = 'none'; if (show) { G.camera.remove(show); show = null; } return G.over(score, `Time! ${caught} ${caught === 1 ? "catch" : "catches"} · ${dex.size} species`); }
    timeEl.textContent = timeLeft > 0 ? Math.floor(timeLeft / 60) + ':' + String(Math.floor(timeLeft % 60)).padStart(2, '0') : 'Last fish!'; timeEl.style.color = timeLeft < 20 ? '#ff6b6b' : '#ffffff';
    if (G.held('left')) aimX = Math.max(-1, aimX - dt * 1.2); if (G.held('right')) aimX = Math.min(1, aimX + dt * 1.2);
    let rodPitch = -0.35, rodYaw = -aimX * 0.4;
    if (phase === 'ready') rodPitch = -0.3 + Math.sin(t * 2) * 0.03;
    if (phase === 'charge') { charge += chDir * dt * 0.9; if (charge > 1) { charge = 1; chDir = -1; } if (charge < 0) { charge = 0; chDir = 1; } rodPitch = 0.4 + charge * 0.8;
      reelEl.style.display = 'block'; reelEl.innerHTML = `<div style="font-size:13px">Let go to cast · ${(6 + charge * 20).toFixed(0)} m</div><div style="margin-top:6px;height:14px;border-radius:7px;background:rgba(255,255,255,.18);overflow:hidden"><div style="height:100%;width:${charge * 100}%;background:linear-gradient(90deg,#5dff8a,#ffd23f,#ff7a1a)"></div></div>`; }
    else if (phase !== 'reel') reelEl.style.display = 'none';
    if (phase === 'cast') { const k = Math.min(1, phT / cast.dur); rodPitch = lerp(1.2, -0.7, Math.min(1, k * 3));
      bobber.position.lerpVectors(cast.from, cast.to, k); bobber.position.y = lerp(cast.from.y, 0, k) + Math.sin(k * Math.PI) * (2 + cast.dist * 0.15); if (k >= 1) land(G); }
    if (phase === 'wait') { rodPitch = -0.55; bobber.position.y = Math.sin(t * 2.2) * 0.03;
      cast.wait -= dt; if (nibT > 0) { nibT -= dt; bobber.position.y -= Math.sin(nibT * 25) * 0.05; } else if (Math.random() < dt * 0.35 && cast.wait > 0.8) { nibT = 0.35; ripple(G, bobber.position.x, bobber.position.z); }
      if (cast.wait <= 0) { phase = 'bite'; phT = 0; fish = rollFish(cast.dist); biteWin = 0.95 - FISH.indexOf(fish) * 0.012; ripple(G, bobber.position.x, bobber.position.z, true); burst(G, bobber.position.x, 0.1, bobber.position.z, 0xffffff, 10, 3, 0.07, 0.4); toast('!', '#ffd23f', 500); G.fx.sfx('select'); G.fx.buzz(30); } }
    if (phase === 'bite') { rodPitch = -0.7 + Math.sin(t * 30) * 0.05; bobber.position.y = -0.18 + Math.sin(t * 20) * 0.04; if (phT > biteWin) { phase = 'wait'; cast.wait = rand(2, 4); fish = null; toast('Missed the bite…', '#9fb3ff', 900); } }
    if (window.__auto && phase === 'bite') press(G);
    if (phase === 'reel') {
      const reeling = !!ptrDown || keys.has('Space') || keys.has('Enter') || keys.has('NumpadEnter') || (window.__auto && tension < 0.7), s = fish.s;
      runT -= dt; if (runT <= 0) { running = !running; runT = running ? rand(0.6, 1.3) + s * 0.1 : rand(1.2, 2.6) - s * 0.15; if (running) ripple(G, bobber.position.x, bobber.position.z, true); }
      tension += (reeling ? 0.38 + s * 0.08 : -0.75) * dt + (running ? (0.22 + s * 0.09) * dt : 0); tension = clamp(tension, 0, 1.01);
      if (reeling && tension < 0.86) prog += (0.24 - s * 0.022) * dt * (running ? 0.35 : 1); else prog -= (running ? 0.07 : 0.03) * dt;
      slackT = tension < 0.12 ? slackT + dt : 0;
      bobber.position.x += (running ? Math.sin(t * 3) * 1.5 : 0) * dt; bobber.position.y = -0.1 + Math.sin(t * 14) * 0.05;
      const toDock = new T.Vector3(0.3, 0, -2.6).sub(bobber.position); bobber.position.addScaledVector(toDock, reeling ? dt * 0.12 * (1 - prog * 0.3) : 0);
      rodPitch = 0.2 + tension * 0.5; rodYaw += Math.sin(t * 9) * tension * 0.05;
      if (tension >= 1) endFish(G, 'SNAP! The line broke', '#ff6b6b');
      else if (prog <= 0) endFish(G, 'It got away…', '#9fb3ff');
      else if (slackT > 2.2) endFish(G, 'Slack line — it slipped off', '#9fb3ff');
      else if (prog >= 1) landFish(G);
      reelUI();
    }
    if (phase === 'show') { show.rotation.y += dt * 1.2; show.position.y = -0.15 + Math.sin(t * 3) * 0.05; rodPitch = 0.8;
      if (phT > 2) { G.camera.remove(show); show = null; cardEl.style.display = 'none'; phase = 'ready'; } }
    rod.rotation.set(-0.95 + rodPitch * 0.55, rodYaw, 0, 'YXZ');
    const L = angler.userData.limbs; animatePlayer(angler, 'idle', t, dt); L.rarm.rotation.x = -1.1 - rodPitch * 0.3; L.larm.rotation.x = -0.9 - (phase === 'reel' ? Math.sin(t * 12) * 0.3 : 0);
    for (const r of ripples) if (r.l > 0) { r.l -= dt * 0.9; r.m.scale.setScalar((1 - r.l) * r.big + 0.1); r.m.material.opacity = r.l * 0.7; if (r.l <= 0) r.m.visible = false; }
    waterMat.color.setHSL(0.56, 0.6, 0.4 + Math.sin(t * 0.5) * 0.02);
    sparkle.material.opacity = 0.35 + 0.3 * Math.sin(t * 3.1); sparkle.position.x = Math.sin(t * 0.3) * 0.6; flies.position.set(Math.sin(t * 0.7) * 0.8, Math.sin(t * 1.3) * 0.25, Math.cos(t * 0.5) * 0.6);
    setLine(G);
    window.__dbg = { phase, score, caught, t: +timeLeft.toFixed(0), tension: +(tension || 0).toFixed(2), prog: +(prog || 0).toFixed(2) };
  },
});
function shadowsStep(dt, t) { if (!shadows) return; for (const s of shadows) { s.a += dt * s.sp * 0.4; s.m.position.set(s.cx + Math.cos(s.a) * s.r, 0.01, s.cz + Math.sin(s.a) * s.r); s.m.rotation.z = -s.a - Math.PI / 2; } }
