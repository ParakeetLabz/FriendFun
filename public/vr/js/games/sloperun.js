// Slope Run — downhill snowboard time trial: carve through the gates, dodge the pines, hit the kickers. Missed gate = +3 s.
import { game as _game, T, rand, pick } from '../vr.js?v=1';
import { M } from '../models.js?v=1';
import { buildPlayer } from '../player.js?v=1';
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

const L = 960, HALF = 17, GATE_W = 2.6;
let orbs = [], gstreak = 0, hopCD = 0, rng, gates, trees, jumps, rocks, P, rider, board, groundM, hudEl, gateEl, elapsed, pen, gi, steer, ptr, trail, ti, finish, started, spray, crashT, lastMs;
function mulberry(a) { return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function buildCourse(G) {
  rng = mulberry(77031); const R = (a, b) => a + rng() * (b - a);
  gates = []; jumps = []; trees = []; rocks = [];
  let x = 0;
  for (let z = -45, i = 0; z > -L + 30; z -= R(26, 34), i++) { x = clamp(x + R(-7, 7), -10, 10); gates.push({ x, z, red: i % 2 === 0, done: false }); }
  for (let z = -140; z > -L + 60; z -= R(110, 150)) { const near = gates.reduce((a, g) => Math.abs(g.z - z) < Math.abs(a.z - z) ? g : a); jumps.push({ x: near.x + R(-3, 3), z: z, w: 3.2, len: 5, h: 1.3 }); }
  const okSpot = (x, z) => { for (const g of gates) if (Math.abs(g.z - z) < 9 && Math.abs(g.x - x) < 5) return false; for (const j of jumps) if (Math.abs(j.z - z) < 14 && Math.abs(j.x - x) < 6) return false; return Math.abs(z) > 20; };
  for (let i = 0; i < 900; i++) { const side = rng() < 0.5 ? -1 : 1, x = side * R(HALF + 1.5, 55), z = -R(-20, L + 40); trees.push({ x, z, s: R(0.8, 1.6), hit: false }); }
  for (let i = 0; i < 75; i++) { const x = R(-HALF + 2, HALF - 2), z = -R(40, L - 30); if (okSpot(x, z)) trees.push({ x, z, s: R(0.9, 1.4), field: true }); }
  for (let i = 0; i < 40; i++) { const x = R(-HALF + 2, HALF - 2), z = -R(40, L - 30); if (okSpot(x, z)) rocks.push({ x, z, r: R(0.5, 0.9) }); }
  orbs = []; for (let k = 0; k + 1 < gates.length; k += 2) { const a = gates[k], b = gates[k + 1]; orbs.push({ x: (a.x + b.x) / 2 + R(-2, 2), z: (a.z + b.z) / 2, got: false }); }
  // instanced pines
  const parts = [[new T.CylinderGeometry(0.2, 0.28, 1.2, 6), mat(0x6b4226, { flat: true }), 0.6, 1], [new T.ConeGeometry(1.4, 1.7, 7), mat(0x2f7a4a, { flat: true }), 1.6, 1], [new T.ConeGeometry(1.1, 1.5, 7), mat(0x388a55, { flat: true }), 2.5, 1], [new T.ConeGeometry(0.75, 1.3, 7), mat(0x42995f, { flat: true }), 3.3, 1], [new T.ConeGeometry(0.55, 0.5, 7), mat(0xf4f8ff, { flat: true }), 3.85, 1]];
  const m4 = new T.Matrix4(), q = new T.Quaternion(), sc = new T.Vector3(), ps = new T.Vector3();
  for (const [g, m, y] of parts) { const im = new T.InstancedMesh(g, m, trees.length); trees.forEach((t, i) => { sc.setScalar(t.s * 1.3); ps.set(t.x, y * t.s * 1.3, t.z); q.setFromAxisAngle(new T.Vector3(0, 1, 0), i); m4.compose(ps, q, sc); im.setMatrixAt(i, m4); }); G.scene.add(im); }
  for (const r of rocks) { const m = sp(r.r, 0x8b93a3, r.x, r.r * 0.35, r.z, G.scene, { flat: true }, 6); m.scale.set(1.3, 0.7, 1); const cap = sp(r.r * 0.8, 0xf4f8ff, r.x, r.r * 0.6, r.z, G.scene, { flat: true }, 6); cap.scale.set(1.2, 0.35, 1); }
  // gates: two flags each
  for (const g of gates) { const c = g.red ? 0xff3d4e : 0x3d7bff; g.flags = [];
    for (const s of [-1, 1]) { const f = new T.Group(); f.position.set(g.x + s * GATE_W, 0, g.z); G.scene.add(f); cy(0.05, 0.05, 2.2, 0xffffff, 0, 1.1, 0, f, 6); const fl = rb(0.05, 0.8, 0.9, c, 0, 1.75, 0.45 * -s * 0, f, 0.02); fl.position.x = -s * 0.45; fl.rotation.y = Math.PI / 2; fl.scale.set(1, 1, 1); g.flags.push(fl); }
    const lineM = new T.Mesh(geo('gl', () => new T.PlaneGeometry(GATE_W * 2, 0.15)), mat(c, { basic: 1, transparent: true, opacity: 0.35 })); lineM.rotation.x = -Math.PI / 2; lineM.position.set(g.x, 0.02, g.z); G.scene.add(lineM); g.line = lineM; }
  // jumps: wedge ramp (tilted box) with stripes
  for (const j of jumps) { const r = new T.Group(); r.position.set(j.x, 0, j.z); G.scene.add(r); const ang = Math.atan2(j.h, j.len);
    const slab = rb(j.w * 2, 0.4, Math.hypot(j.len, j.h), 0xe8f0ff, 0, j.h / 2 - 0.1, -j.len / 2, r, 0.12); slab.rotation.x = ang;
    const side = bx(j.w * 2, j.h, 0.3, 0xcad8f0, 0, j.h / 2, -j.len + 0.15, r); void side;
    for (const s of [-1, 1]) { const st = rb(0.25, 0.42, Math.hypot(j.len, j.h), 0xff7a1a, s * (j.w - 0.15), j.h / 2 - 0.08, -j.len / 2, r, 0.06); st.rotation.x = ang; } }
  // course fences (orange netting) on both sides
  for (const s of [-1, 1]) for (let z = 0; z > -L - 40; z -= 8) { cy(0.06, 0.06, 1.2, 0x5a6280, s * HALF, 0.6, z, G.scene, 5); bx(0.04, 0.7, 8, 0xff7a1a, s * HALF, 0.7, z - 4, G.scene, { transparent: true, opacity: 0.75 }); }
  // start + finish arches
  const arch = (z, txt, c) => { const a = new T.Group(); a.position.set(0, 0, z); G.scene.add(a); for (const s of [-1, 1]) rb(0.8, 6, 0.8, c, s * 12, 3, 0, a, 0.15); rb(25, 1.4, 0.6, c, 0, 6.4, 0, a, 0.15); const lb = label(txt, { fs: 70, color: '#ffffff', bg: null, h: 1.1 }); lb.position.set(0, 6.4, 0.4); a.add(lb); return a; };
  for (const o of orbs) { const g = new T.Group(); g.position.set(o.x, 1.1, o.z); G.scene.add(g); sp(0.38, 0x7fe6ff, 0, 0, 0, g, { emissive: 0x2a8acc, emissiveIntensity: 0.9, roughness: 0.2 }, 12); const r = tor(0.6, 0.04, 0xffffff, 0, 0, 0, g, { basic: 1, transparent: true, opacity: 0.7 }); r.rotation.x = Math.PI / 2; o.g = g; o.r = r; }
  arch(-4, 'START', 0x3d7bff); finish = arch(-L, 'FINISH', 0xff3d6e);
  for (let i = 0; i < 40; i++) { const z = -rng() * L, s = rng() < 0.5 ? -1 : 1, m = cn(R(25, 45), R(40, 80), 0xb8c8e8, s * R(80, 140), 0, z, G.scene, 6, { flat: true }); m.position.y = m.geometry.parameters.height / 2 - 5;
    const cap = cn(m.geometry.parameters.radius * 0.4, m.geometry.parameters.height * 0.4, 0xffffff, m.position.x, m.position.y + m.geometry.parameters.height * 0.3, z, G.scene, 6, { flat: true }); void cap; }
}
function makeRider(G) {
  const g = new T.Group(); G.scene.add(g);
  board = new T.Group(); g.add(board); rb(0.75, 0.1, 2.7, 0x21d4c4, 0, 0.08, 0, board, 0.04); rb(0.6, 0.11, 0.5, 0xffd23f, 0, 0.09, -1.0, board, 0.04); rb(0.6, 0.11, 0.5, 0xffd23f, 0, 0.09, 1.0, board, 0.04);
  for (const z of [-0.45, 0.45]) rb(0.55, 0.2, 0.3, 0x15151c, 0, 0.22, z, board, 0.05);
  rider = buildPlayer({ head: '#f2b38a', torso: '#ff4f9a', larm: '#ff4f9a', rarm: '#ff4f9a', lleg: '#2b3350', rleg: '#2b3350' }); rider.scale.setScalar(0.34); rider.rotation.y = -Math.PI / 2; rider.position.y = 0.16; g.add(rider);
  const hd = rider.userData.limbs.head; const hat = new T.Group(); hat.position.y = 1.0; hd.add(hat); cy(0.66, 0.66, 0.5, 0x3d7bff, 0, 0, 0, hat, 18); sp(0.25, 0xffffff, 0, 0.45, 0, hat, null, 10);
  rb(1.0, 0.35, 0.2, 0xffb03a, 0, 0.62, 0.6, hd, 0.1, { metalness: 0.5, roughness: 0.2, emissive: 0x552200 });
  const L_ = rider.userData.limbs; L_.lleg.position.z = 0; L_.lleg.rotation.x = 0; L_.lleg.position.x = -0.6; L_.rleg.position.x = 0.6; L_.lleg.rotation.z = -0.18; L_.rleg.rotation.z = 0.18;
  L_.larm.rotation.z = 0.9; L_.rarm.rotation.z = -0.9;
  g.userData.sh = blobShadow(G.scene, 1.1, 0.3, 0.02); g.userData.sh.scale.set(0.7, 1.6, 1);
  return g;
}
const fmt = n => (n / 100).toFixed(2) + ' s';
function hud() { const gp = gates.filter(g => g.done === 'ok').length; hudEl.innerHTML = `Gates <b style="color:#7dff9a">${gp}</b>/${gates.length} · Penalty <b style="color:#ff8a8a">${pen >= 0 ? '+' : ''}${pen.toFixed(1)}s</b> · Streak <b style="color:#ffd23f">${gstreak}</b> · ${Math.max(0, Math.round(-P.z))}/${L} m`; }
game({
  id: 'sloperun', title: 'Slope Run', sky: 0x9cc8ff, fog: [60, 230], fov: 62, shadows: false, lowerBetter: true, fmt, padL: ['left'], padR: ['right'],
  keys: '[←] [→] carve · hold [↓] / [Shift] tuck (faster) · [Space] hop', howto: 'Race down the mountain! <b>Drag left/right</b> (or hold ◀ ▶ / arrow keys) to carve. Pass <b>between each pair of flags</b> — a missed gate adds <b>+3 s</b>. Dodge the pines and rocks, hit the kickers for big air. Grab glowing ice orbs for −0.5 s, and string clean gates together for a streak bonus. Tuck (▼ / Shift) for speed, Space to hop over rocks.<br>Lowest time wins.',
  init(G) {
    skyDome(G, [[0, '#3a76d8'], [0.6, '#a8d4ff'], [1, '#f4f9ff']], 360);
    groundM = M.ground(G.scene, 400, 400, 0xf2f6ff); groundM.material.roughness = 0.75; { const tx = canvasTex(256, 256, (g, w, h) => { g.fillStyle = '#f2f6ff'; g.fillRect(0, 0, w, h); for (let i = 0; i < 2500; i++) { g.fillStyle = Math.random() < 0.5 ? 'rgba(190,205,235,.35)' : 'rgba(255,255,255,.8)'; g.fillRect(Math.random() * w, Math.random() * h, 2 + Math.random() * 3, 1 + Math.random() * 2); } for (let i = 0; i < 14; i++) { g.strokeStyle = 'rgba(170,190,230,.25)'; g.lineWidth = 3; g.beginPath(); const x = Math.random() * w; g.moveTo(x, 0); g.bezierCurveTo(x + 30, h / 3, x - 30, h * 2 / 3, x, h); g.stroke(); } }); tx.wrapS = tx.wrapT = 1000; tx.repeat.set(40, 40); groundM.material.map = tx; groundM.material.color.setHex(0xffffff); groundM.material.needsUpdate = true; }
    buildCourse(G); P = { x: 0, z: 0, y: 0, vy: 0, sp: 0, hd: 0, air: false, crash: 0 };
    const r = makeRider(G); P.g = r;
    trail = []; for (let i = 0; i < 70; i++) { const m = new T.Mesh(geo('trl', () => new T.PlaneGeometry(0.55, 0.9)), mat(0xc9d6ee, { basic: 1, transparent: true, opacity: 0.55, depthWrite: false })); m.rotation.x = -Math.PI / 2; m.position.y = 0.015; m.visible = false; G.scene.add(m); trail.push(m); } ti = 0;
    hudEl = ui('', { top: '60px', left: 0, right: 0, textAlign: 'center', fontSize: '14px' });
    gateEl = ui('', { top: '82px', left: 0, right: 0, textAlign: 'center', fontSize: '28px', fontWeight: 900 });
    for (let i = 0; i < 6; i++) { const c = M.cloud(); c.position.set(rand(-150, 150), rand(45, 70), rand(-300, -100)); c.scale.setScalar(rand(4, 7)); G.scene.add(c); }
    drag(G, { down(x) { ptr = { x }; }, move(x) { if (ptr) steer = clamp((x - ptr.x) / (innerWidth * 0.22), -1, 1); }, up() { ptr = null; steer = 0; } });
    steer = 0; elapsed = 0; pen = 0; gi = 0;
    G.camera.position.set(0, 5, 9); G.camera.lookAt(0, 0, -20);
    window.__t = { S: () => ({ z: P.z, x: P.x, sp: P.sp, pen, elapsed }), warp: z => { P.z = z; } };
  },
  start(G) {
    Object.assign(P, { x: 0, z: 0, y: 0, vy: 0, sp: 3, hd: 0, air: false, crash: 0 }); gates.forEach(g => { g.done = false; g.line.material = mat(g.red ? 0xff3d4e : 0x3d7bff, { basic: 1, transparent: true, opacity: 0.35 }); });
    trees.forEach(t => t.hit = false); orbs.forEach(o => { o.got = false; o.g.visible = true; }); gstreak = 0; hopCD = 0; elapsed = 0; pen = 0; gi = 0; steer = 0; fxClear(); trail.forEach(m => m.visible = false); lastMs = performance.now(); G.setScore(0); hud(); toast('GO!', '#ffffff', 700);
  },
  idle(G, dt, t) { fxStep(dt); if (G.state !== 'play') { P.g.position.set(P.x, P.y, P.z); G.camera.position.set(P.x + Math.sin(t * 0.3) * 3, P.y + 4.5, P.z + 9); G.camera.lookAt(P.x, P.y + 1, P.z - 12); } },
  update(G, dt, t) {
    fxStep(dt); elapsed += dt;
    const kin = (G.held('right') ? 1 : 0) - (G.held('left') ? 1 : 0), s = kin || steer;
    if (P.crash > 0) { P.crash -= dt; P.sp = Math.max(2, P.sp - 20 * dt); }
    const tuck = G.held('down') || G.held('dash'); hopCD = Math.max(0, hopCD - dt);
    if (G.held('act') && !P.air && hopCD <= 0 && P.crash <= 0) { P.air = true; P.vy = 7; hopCD = 0.8; G.fx.sfx('jump'); }
    if (!P.air) { P.hd = lerp(P.hd, s * (tuck ? 0.45 : 0.75), Math.min(1, dt * 5)); const vmax = (tuck ? 37 : 31) * (1 - Math.abs(P.hd) * 0.28); P.sp += (P.sp < vmax ? 7.5 : -6) * dt; }
    const vx = Math.sin(P.hd) * P.sp, vz = Math.cos(P.hd) * P.sp; const pz = P.z;
    P.x += vx * dt; P.z -= vz * dt;
    if (Math.abs(P.x) > HALF - 0.8) { P.x = Math.sign(P.x) * (HALF - 0.8); P.sp *= 0.97; P.hd *= 0.5; }
    // jumps
    let gy = 0; for (const j of jumps) { const u = (j.z - P.z) / j.len; if (u >= 0 && u <= 1 && Math.abs(P.x - j.x) < j.w) gy = Math.max(gy, u * j.h); if (!P.air && pz >= j.z - j.len && P.z < j.z - j.len && Math.abs(P.x - j.x) < j.w && P.y > j.h * 0.7) { P.air = true; P.vy = P.sp * 0.32; burst(G, P.x, P.y, P.z, 0xffffff, 10, 3, 0.1, 0.5); toast('BIG AIR!', '#8fd3ff', 700); G.fx.sfx('power'); } }
    if (P.air) { P.vy -= 22 * dt; P.y += P.vy * dt; if (P.y <= gy) { P.y = gy; P.air = false; burst(G, P.x, 0.2, P.z, 0xffffff, 14, 4, 0.12, 0.6); G.fx.sfx('step'); } } else P.y = gy;
    for (const o of orbs) { if (o.got || Math.abs(o.z - P.z) > 30) continue; o.g.position.y = 1.1 + Math.sin(t * 3 + o.z) * 0.2; o.r.rotation.z += dt * 2; o.g.rotation.y += dt; if (Math.abs(o.z - P.z) < 1.2 && Math.abs(o.x - P.x) < 1.3 && P.y < 2.6) { o.got = true; o.g.visible = false; pen -= 0.5; G.fx.sfx('coin'); G.fx.pop('−0.5 s', o.x, 2, o.z, '#7fe6ff'); G.fx.burst(o.x, 1.1, o.z, [0x7fe6ff, 0xffffff], 12); hud(); } }
    // trees + rocks
    if (!P.air || P.y < 1.5) for (const tr of trees) { if (Math.abs(tr.z - P.z) > 1.6 || Math.abs(tr.x - P.x) > 1.6) continue; if (Math.hypot(tr.x - P.x, tr.z - P.z) < 0.55 + tr.s * 0.35 && P.crash <= 0) { P.crash = 0.9; P.sp = Math.min(P.sp, 4); P.x += Math.sign(P.x - tr.x || 1) * 0.8; toast('Crash!', '#ff8a8a', 800); G.fx.sfx('hit'); G.fx.shake(0.8); G.fx.buzz(60); gstreak = 0; burst(G, P.x, 1, P.z, 0xffffff, 16, 4, 0.12, 0.7); burst(G, tr.x, 2.5, tr.z, 0x2f7a4a, 6, 2, 0.15, 0.6); } }
    if (!P.air) for (const r of rocks) { if (Math.abs(r.z - P.z) < 1.2 && Math.hypot(r.x - P.x, r.z - P.z) < r.r + 0.4 && P.crash <= 0) { P.crash = 0.7; P.sp = Math.min(P.sp, 5); toast('Bonk!', '#ff8a8a', 700); G.fx.sfx('hit'); G.fx.shake(0.6); burst(G, P.x, 0.5, P.z, 0xffffff, 12, 3, 0.1, 0.6); } }
    // gates
    while (gi < gates.length && P.z < gates[gi].z) { const g = gates[gi]; if (Math.abs(P.x - g.x) < GATE_W) { g.done = 'ok'; gstreak++; G.fx.sfx(gstreak >= 3 ? 'combo' : 'tap'); if (gstreak >= 3) G.fx.combo(gstreak); if (gstreak % 5 === 0) { pen -= 1; G.fx.pop('STREAK −1 s', P.x, 2.4, P.z, '#ffd23f'); G.fx.sfx('power'); } gateEl.textContent = '✓'; gateEl.style.color = '#7dff9a'; g.line.material = mat(0x3fd65a, { basic: 1, transparent: true, opacity: 0.55 }); }
      else { g.done = 'miss'; pen += 3; gstreak = 0; G.fx.sfx('hurt'); G.fx.flash('#ff6b6b', 0.2); gateEl.textContent = 'MISSED +3 s'; gateEl.style.color = '#ff6b6b'; g.line.material = mat(0x666666, { basic: 1, transparent: true, opacity: 0.4 }); }
      clearTimeout(gateEl._t); gateEl._t = setTimeout(() => gateEl.textContent = '', 700); gi++; hud(); }
    if (Math.floor(-P.z) % 10 === 0) hud();
    for (const g of gates) if (Math.abs(g.z - P.z) < 60) g.flags.forEach((f, k) => f.rotation.x = Math.sin(t * 6 + k + g.z) * 0.15);
    // trail + spray
    if (!P.air && (Math.abs(P.z - (trail.lastZ ?? 1)) > 0.9)) { const m = trail[ti++ % trail.length]; m.visible = true; m.position.set(P.x, 0.015 + P.y, P.z); m.rotation.z = -P.hd; trail.lastZ = P.z; }
    if (!P.air && Math.abs(s) > 0.5 && Math.random() < 0.6) burst(G, P.x - Math.sign(s) * 0.5, 0.2, P.z + 0.6, 0xffffff, 1, 2.5, 0.12, 0.4, 8);
    // pose
    const roll = P.air ? Math.sin(elapsed * 6) * 0.1 : -P.hd * 0.6;
    P.g.position.set(P.x, P.y, P.z); P.g.rotation.set(P.air ? -0.15 : 0, -P.hd, roll, 'YXZ'); rider.position.y = 0.16 + (P.crash > 0 ? -0.3 : 0); rider.rotation.z = P.crash > 0 ? Math.sin(elapsed * 20) * 0.3 : 0;
    const Lm = rider.userData.limbs; Lm.larm.rotation.x = P.air ? -2.4 : -0.3 + roll * 0.5; Lm.rarm.rotation.x = P.air ? -2.4 : -0.3 - roll * 0.5;
    P.g.userData.sh.position.set(P.x, 0.02 + (P.air ? 0 : P.y), P.z); P.g.userData.sh.rotation.z = -P.hd;
    groundM.position.z = Math.round(P.z / 20) * 20; groundM.position.x = 0;
    const cz = P.z + 8.5 + P.sp * 0.05, cy_ = P.y * 0.6 + 4.2; G.camera.position.lerp(new T.Vector3(P.x * 0.85, cy_, cz), Math.min(1, dt * 6)); G.camera.lookAt(P.x * 0.9, P.y * 0.5 + 1.2, P.z - 14);
    const total = elapsed + pen; G.setScore(Math.round(total * 100));
    if (P.z <= -L) { burst(G, P.x, 2, P.z, 0xffd23f, 30, 6, 0.14, 1); return G.over(Math.round(Math.max(0, total) * 100), `Finished! ${elapsed.toFixed(2)} s ${pen >= 0 ? '+' : '−'} ${Math.abs(pen).toFixed(1)} s`); }
    window.__dbg = { z: Math.round(P.z), x: +P.x.toFixed(1), sp: +P.sp.toFixed(1), pen, gi };
  },
});
