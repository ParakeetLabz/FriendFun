// Hoop Shot — 60-second arcade basketball: swipe up to shoot, chain makes for streak multipliers, the hoop starts moving.
import { game as _game, T, rand, pick } from '../vr.js?v=1';
import { M } from '../models.js?v=1';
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

const RIM_Y = 2.75, RIM_R = 0.36, BRR = 0.19, GRAV = 9.8, HZ0 = -5.2, SPAWN = new T.Vector3(0, 1.15, -0.7);
let ballN = 0, aimDots = [], hoop, rim, net, board, balls, held, timeLeft, score, streak, best, mult, aimX, kbPow, kbDir, path, hudEl, timeEl, hx, hz, hvx, prevHX, fireT, lastT, shotId, results, popEl;
function ballMesh(parent) {
  const g = new T.Group(); sp(BRR, 0xff7a1a, 0, 0, 0, g, { roughness: 0.6 }, 20);
  const seam = mat(0x2a1306); [0, 1, 2].forEach(i => { const t = tor(BRR * 1.005, 0.008, seam, 0, 0, 0, g); if (i === 0) t.rotation.x = Math.PI / 2; if (i === 2) t.rotation.y = Math.PI / 2; });
  parent.add(g); return g;
}
function spawnBall(G) {
  ballN++; const gold = ballN % 5 === 0; const b = { gold, m: ballMesh(G.scene), p: SPAWN.clone(), v: new T.Vector3(), live: false, rim: false, scored: false, id: 0, t: 0, sh: blobShadow(G.scene, 0.22, 0.3, 0.012) };
  if (gold) { b.m.children[0].material = mat(0xffd23f, { emissive: 0x806000, emissiveIntensity: 0.8, metalness: 0.6, roughness: 0.3 }); toast('MONEY BALL ×2', '#ffd23f', 800); }
  b.m.position.copy(b.p); balls.push(b); held = b; return b;
}
function shoot(G, sideFrac, powFrac) {
  if (!held || G.state !== 'play') return; const b = held; held = null;
  const tx = hx + sideFrac * 2.6, dist = Math.abs(hz - b.p.z), tz = b.p.z - dist * powFrac, ty = RIM_Y + 0.05;
  const T_ = 0.82 + dist * 0.045;
  b.v.set((tx - b.p.x) / T_ + hvx * 0.0, 0, (tz - b.p.z) / T_); b.v.y = (ty - b.p.y + 0.5 * GRAV * T_ * T_) / T_;
  b.live = true; b.id = ++shotId; b.spin = rand(-4, -8); fireT = 0.28; G.fx.sfx('shoot');
}
function scoreBall(G, b) {
  b.scored = true; streak++; mult = streak >= 6 ? 3 : streak >= 3 ? 2 : 1;
  const swish = !b.rim, pts = (2 * mult + (swish ? 1 : 0)) * (b.gold ? 2 : 1); score += pts; G.setScore(score); if (b.gold) { timeLeft += 2; G.fx.flash('#ffd23f', 0.2); } G.fx.sfx(mult > 1 ? 'combo' : 'coin'); G.fx.combo(streak); if (swish) G.fx.buzz(30);
  net.userData.sw = 1; burst(G, hx, RIM_Y - 0.2, hz, mult > 1 ? 0xff4f2a : 0xffd23f, 16 + mult * 6, 3.5, 0.08, 0.7, 5);
  pop((b.gold ? 'MONEY +2s ' : '') + (swish ? 'SWISH! ' : '') + '+' + pts, mult === 3 ? '#ff5a2a' : mult === 2 ? '#ffb03a' : '#ffd23f');
  if (streak === 3) { toast('HEATING UP ×2', '#ffb03a'); G.fx.sfx('power'); } if (streak === 6) { toast('ON FIRE ×3', '#ff4f2a'); G.fx.sfx('power'); G.fx.shake(0.4); }
}
function pop(t, c) { popEl.textContent = t; popEl.style.color = c; popEl.style.transition = 'none'; popEl.style.opacity = 1; popEl.style.transform = 'translateY(0) scale(1.15)';
  requestAnimationFrame(() => { popEl.style.transition = 'opacity .9s, transform .9s'; popEl.style.opacity = 0; popEl.style.transform = 'translateY(-40px) scale(1)'; }); }
function miss() { if (streak >= 3) toast('Streak over', '#9fb3ff', 700); streak = 0; mult = 1; }
function world(G) {
  skyDome(G, [[0, '#2a2f7a'], [0.45, '#d96a8a'], [0.7, '#ffb86b'], [1, '#ffe2a8']]);
  const court = canvasTex(512, 512, (g, w, h) => { g.fillStyle = '#3b6fd1'; g.fillRect(0, 0, w, h); g.fillStyle = '#e8743b'; g.fillRect(150, 0, 212, 300);
    g.strokeStyle = '#fff'; g.lineWidth = 6; g.strokeRect(150, -6, 212, 306); g.beginPath(); g.arc(256, 300, 106, 0, Math.PI); g.stroke(); g.beginPath(); g.arc(256, 40, 230, 0.12, Math.PI - 0.12); g.stroke();
    for (let i = 0; i < 400; i++) { g.fillStyle = `rgba(255,255,255,${Math.random() * 0.05})`; g.fillRect(Math.random() * w, Math.random() * h, 3, 3); } });
  const fl = new T.Mesh(new T.PlaneGeometry(16, 16), new T.MeshStandardMaterial({ map: court, roughness: 0.8 })); fl.rotation.x = -Math.PI / 2; fl.position.set(0, 0, HZ0 + 6.6); G.scene.add(fl);
  M.ground(G.scene, 120, 120, 0x5a9a4a, { y: -0.02 });
  // fence
  const fm = mat(0x8a94a8, { metalness: 0.5, roughness: 0.4 });
  for (let x = -8; x <= 8; x += 2) cy(0.06, 0.06, 3.4, fm, x, 1.7, HZ0 - 2.6, G.scene, 6);
  const fence = new T.Mesh(new T.PlaneGeometry(16, 3.4), new T.MeshBasicMaterial({ map: canvasTex(128, 32, (g, w, h) => { g.strokeStyle = 'rgba(200,210,230,.55)'; g.lineWidth = 1; for (let i = -h; i < w; i += 6) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i + h, h); g.moveTo(i + h, 0); g.lineTo(i, h); g.stroke(); } }), transparent: true, side: T.DoubleSide }));
  fence.material.map.wrapS = fence.material.map.wrapT = 1000; fence.material.map.repeat.set(8, 2); fence.position.set(0, 1.7, HZ0 - 2.6); G.scene.add(fence);
  // city skyline + trees
  for (let i = 0; i < 22; i++) { const h = rand(6, 22), w = rand(3, 6), x = -50 + i * 4.8 + rand(-1, 1); const bd = bx(w, h, 4, pick([0x3a3560, 0x4a3f70, 0x2f2a52]), x, h / 2, -45 - rand(0, 10), G.scene);
    for (let k = 0; k < 6; k++) bx(0.5, 0.6, 0.05, 0xffd98a, x + rand(-w / 2 + 0.5, w / 2 - 0.5), rand(1, h - 1), bd.position.z + 2.03, G.scene, { basic: 1 }); }
  M.scatter(G.scene, 'tree', 18, { area: [26, 6], cz: HZ0 - 8, avoid: (x, z) => Math.abs(x) < 4, scale: 1.6 });
  for (let i = 0; i < 6; i++) { const c = M.cloud({ color: 0xffd0c0 }); c.position.set(rand(-50, 50), rand(20, 30), rand(-90, -60)); c.scale.setScalar(rand(2, 3.5)); G.scene.add(c); }
  // benches & ball rack near camera
  const rack = new T.Group(); rack.position.set(1.6, 0, -0.4); G.scene.add(rack); rb(0.9, 0.7, 0.5, 0x444b66, 0, 0.35, 0, rack, 0.08); for (let i = 0; i < 3; i++) ballMesh(rack).position.set(-0.27 + i * 0.27, 0.9, 0);
  // hoop
  hoop = new T.Group(); G.scene.add(hoop);
  cy(0.12, 0.14, RIM_Y + 1.1, 0x2b3350, 0, (RIM_Y + 1.1) / 2, -1.25, hoop, 10, { metalness: 0.4 }); rb(0.3, 0.3, 1.1, 0x2b3350, 0, RIM_Y + 1.0, -0.75, hoop, 0.06);
  rb(0.8, 1.6, 0.6, 0x1c6fe0, 0, 0.8, -1.25, hoop, 0.1); // padding base
  board = new T.Group(); board.position.set(0, RIM_Y + 0.45, -0.55); hoop.add(board);
  rb(1.8, 1.1, 0.06, 0xffffff, 0, 0, 0, board, 0.03, { transparent: true, opacity: 0.75, roughness: 0.1 }); rb(1.86, 0.06, 0.08, 0xff4f2a, 0, 0.55, 0, board, 0.02); rb(1.86, 0.06, 0.08, 0xff4f2a, 0, -0.55, 0, board, 0.02);
  rb(0.6, 0.06, 0.07, 0xff4f2a, 0, -0.3, 0.02, board, 0.02); rb(0.6, 0.06, 0.07, 0xff4f2a, 0, 0.13, 0.02, board, 0.02); rb(0.06, 0.48, 0.07, 0xff4f2a, -0.3, -0.08, 0.02, board, 0.02); rb(0.06, 0.48, 0.07, 0xff4f2a, 0.3, -0.08, 0.02, board, 0.02);
  rim = tor(RIM_R, 0.022, 0xff5a1a, 0, RIM_Y, 0, hoop, { metalness: 0.5, roughness: 0.3 }); rim.rotation.x = Math.PI / 2; rb(0.1, 0.05, 0.2, 0xff5a1a, 0, RIM_Y, -RIM_R - 0.08, hoop, 0.02);
  // net: line segments
  const pts = [], N = 12; for (let i = 0; i < N; i++) { const a = i / N * Math.PI * 2, b = (i + 0.5) / N * Math.PI * 2;
    pts.push(Math.cos(a) * RIM_R, 0, Math.sin(a) * RIM_R, Math.cos(b) * RIM_R * 0.6, -0.45, Math.sin(b) * RIM_R * 0.6);
    pts.push(Math.cos(a + Math.PI * 2 / N) * RIM_R, 0, Math.sin(a + Math.PI * 2 / N) * RIM_R, Math.cos(b) * RIM_R * 0.6, -0.45, Math.sin(b) * RIM_R * 0.6); }
  const ng = new T.BufferGeometry(); ng.setAttribute('position', new T.Float32BufferAttribute(pts, 3));
  net = new T.LineSegments(ng, new T.LineBasicMaterial({ color: 0xffffff })); net.position.y = RIM_Y; hoop.add(net); net.userData.sw = 0;
  const sc = label('HOOP SHOT', { fs: 48, color: '#ffd23f', h: 0.45 }); sc.position.set(0, RIM_Y + 1.35, -0.5); hoop.add(sc);
}
function rimCollide(b) {
  const dx = b.p.x - hx, dz = b.p.z - hz, d = Math.hypot(dx, dz) || 1e-4, px = hx + dx / d * RIM_R, pz = hz + dz / d * RIM_R;
  const ex = b.p.x - px, ey = b.p.y - RIM_Y, ez = b.p.z - pz, e = Math.hypot(ex, ey, ez), R = BRR + 0.022;
  if (e < R && e > 1e-5) { const nx = ex / e, ny = ey / e, nz = ez / e; b.p.x += nx * (R - e); b.p.y += ny * (R - e); b.p.z += nz * (R - e);
    const vn = (b.v.x - hvx) * nx + b.v.y * ny + b.v.z * nz; if (vn < -1 && !b.clang) { b.clang = 1; window.__vr.fx.sfx('tap'); } if (vn < 0) { b.v.x -= 1.55 * vn * nx; b.v.y -= 1.55 * vn * ny; b.v.z -= 1.55 * vn * nz; b.v.multiplyScalar(0.92); } b.rim = true; }
  // backboard (front face plane)
  const bz = hz - 0.52; if (b.p.z - BRR < bz && b.p.z > bz - 0.3 && Math.abs(b.p.x - hx) < 0.95 && b.p.y > RIM_Y - 0.15 && b.p.y < RIM_Y + 1.05 && b.v.z < 0) { b.p.z = bz + BRR; b.v.z *= -0.55; b.v.x *= 0.8; b.rim = true; }
}
game({
  id: 'hoopshot', title: 'Hoop Shot', sky: 0xd96a8a, fov: 58, shadows: false,
  keys: '[←] [→] aim · hold [Space] / [↑] for power, release to shoot', howto: '60 seconds on the clock. <b>Swipe up</b> to shoot — swipe length = distance, sideways = aim.<br>3 in a row = ×2, 6 = ×3. Swish = +1. The hoop starts moving at 40 s! Every 5th ball is a golden MONEY BALL: double points and +2 s.<br>Keys: ◀ ▶ aim, hold Space for power.',
  init(G) {
    world(G); balls = [];
    hudEl = ui('', { top: '60px', left: 0, right: 0, textAlign: 'center', fontSize: '15px' });
    timeEl = ui('', { top: '84px', left: 0, right: 0, textAlign: 'center', fontSize: '30px', fontWeight: 900 });
    popEl = ui('', { top: '30%', left: 0, right: 0, textAlign: 'center', fontSize: '36px', fontWeight: 900, opacity: 0 });
    G.camera.position.set(0, 1.75, 1.6); G.camera.lookAt(0, 2.2, -5);
    drag(G, {
      down(x, y) { path = [[x, y, performance.now()]]; },
      move(x, y) { if (path) { path.push([x, y, performance.now()]); if (path.length > 40) path.splice(1, 1); } },
      up(x, y) { if (!path) return; const [x0, y0] = path[0]; path = null; const dy = y0 - y, dx = x - x0; if (dy < 40) return;
        const pf = clamp(dy / (innerHeight * 0.34), 0.4, 1.7); shoot(G, clamp(dx / (innerWidth * 0.5), -1, 1) * 0.5, pf); },
    });
    hx = 0; hz = HZ0; hvx = 0; hoop.position.set(0, 0, HZ0);
    for (let i = 0; i < 12; i++) { const d = sp(0.05, 0xffffff, 0, -5, 0, G.scene, { basic: 1, transparent: true, opacity: 0.8 }, 8); d.visible = false; aimDots.push(d); }
    window.__t = { end: () => { timeLeft = 0.5; }, shootPerfect: (p = 1) => shoot(G, 0, p), S: () => ({ score, streak, timeLeft, held: !!held, bs: balls.map(b => [b.live, +b.p.x.toFixed(2), +b.p.y.toFixed(2), +b.p.z.toFixed(2), +b.t.toFixed(2)]) }) };
  },
  start(G) {
    for (const b of balls) { G.scene.remove(b.m); G.scene.remove(b.sh); } balls = []; held = null; fxClear();
    ballN = 0; timeLeft = 60; score = 0; streak = 0; mult = 1; aimX = 0; kbPow = 0; kbDir = 1; shotId = 0; fireT = 0; hx = 0; hvx = 0; lastT = performance.now();
    spawnBall(G); G.setScore(0); toast('60 seconds — go!', '#ffffff', 900);
  },
  idle(G, dt, t) { fxStep(dt); if (G.state === 'over') { hudEl.textContent = ''; timeEl.textContent = ''; } },
  update(G, dt, t) {
    fxStep(dt);
    const now = performance.now(), wd = (now - lastT) / 1000; timeLeft -= wd > 0.3 ? Math.min(dt, 0.1) : wd; lastT = now; // gaps > 0.3 s = paused/hidden tab: don't eat the clock // wall clock so the timer is honest on slow devices
    if (timeLeft <= 0) { timeLeft = 0; timeEl.textContent = '0.0'; return G.over(score, 'Time! ' + score + ' points'); }
    const el = 60 - timeLeft; prevHX = hx;
    hx = el > 40 ? Math.sin((el - 40) * (1.1 + (el - 40) * 0.03)) * 1.6 : el > 20 ? Math.sin((el - 20) * 0.9) * 0.9 : 0; hvx = (hx - prevHX) / Math.max(dt, 1e-3);
    hoop.position.set(hx, 0, HZ0); hz = HZ0;
    // keyboard aim / power
    if (G.held('left')) aimX = Math.max(-1, aimX - dt * 1.5); if (G.held('right')) aimX = Math.min(1, aimX + dt * 1.5);
    if (G.held('act') || G.held('up')) { kbPow += kbDir * dt * 1.2; if (kbPow > 1.3) { kbPow = 1.3; kbDir = -1; } if (kbPow < 0.3) { kbPow = 0.3; kbDir = 1; } }
    else if (kbPow > 0) { shoot(G, aimX * 0.5, kbPow / 1.3 * 1.4 + 0.15); kbPow = 0; kbDir = 1; }
    if (!held) { fireT -= dt; if (fireT <= 0) spawnBall(G); }
    { const show = held && (G.held('left') || G.held('right') || kbPow > 0); const pf = kbPow > 0 ? kbPow / 1.3 * 1.4 + 0.15 : 1, side = aimX * 0.5; if (show) { const tx = hx + side * 2.6, dist = Math.abs(hz - held.p.z), tz = held.p.z - dist * pf, T_ = 0.82 + dist * 0.045, vx = (tx - held.p.x) / T_, vz = (tz - held.p.z) / T_, vy = (RIM_Y + 0.05 - held.p.y + 0.5 * GRAV * T_ * T_) / T_; aimDots.forEach((d, i) => { const tt = (i + 1) / 13 * T_ * 0.9; d.visible = true; d.position.set(held.p.x + vx * tt, held.p.y + vy * tt - 0.5 * GRAV * tt * tt, held.p.z + vz * tt); d.material.color.setHex(kbPow > 0 ? 0xffd23f : 0xffffff); }); } else aimDots.forEach(d => d.visible = false); }
    if (held) { held.p.set(SPAWN.x + aimX * 0.35, SPAWN.y + Math.sin(t * 4) * 0.03 - kbPow * 0.15, SPAWN.z); held.m.position.copy(held.p); held.m.rotation.y += dt; }
    for (let i = balls.length - 1; i >= 0; i--) { const b = balls[i]; if (!b.live) continue; b.t += dt;
      const n = 4, h = dt / n; for (let s = 0; s < n; s++) { const py = b.p.y; b.v.y -= GRAV * h; b.p.addScaledVector(b.v, h);
        rimCollide(b);
        if (!b.scored && py > RIM_Y && b.p.y <= RIM_Y && Math.hypot(b.p.x - hx, b.p.z - hz) < RIM_R - BRR * 0.35 && b.v.y < 0) scoreBall(G, b);
        if (b.p.y < BRR) { b.p.y = BRR; if (b.v.y < 0) b.v.y *= -0.62; b.v.x *= 0.85; b.v.z *= 0.85; } }
      b.m.position.copy(b.p); b.m.rotation.x += b.spin * dt;
      b.sh.position.set(b.p.x, 0.012, b.p.z); b.sh.scale.setScalar(0.22 * (1 + b.p.y * 0.15)); b.sh.material.opacity = 0.3;
      if (!b.counted && (b.scored || (b.p.y < 0.6 && b.t > 0.6) || b.t > 3)) { b.counted = true; if (!b.scored) miss(); }
      if (b.t > 3.2 || b.p.z > 2.5) { G.scene.remove(b.m); G.scene.remove(b.sh); balls.splice(i, 1); } }
    if (net.userData.sw > 0) { net.userData.sw = Math.max(0, net.userData.sw - dt * 3); net.scale.set(1 - net.userData.sw * 0.25, 1 + net.userData.sw * 0.35, 1 - net.userData.sw * 0.25); }
    rim.material.emissive && rim.material.emissive.setHex(mult === 3 ? 0x992200 : mult === 2 ? 0x552200 : 0x000000);
    hudEl.innerHTML = `Streak <b style="color:#ffd23f">${streak}</b> · <b style="color:${mult > 1 ? '#ff7a3a' : '#eef2ff'}">×${mult}</b>${kbPow > 0 ? ' · power ' + '▮'.repeat(Math.round(kbPow * 6)) : ''}`;
    timeEl.textContent = timeLeft.toFixed(1); timeEl.style.color = timeLeft < 10 ? '#ff6b6b' : '#ffffff';
    window.__dbg = { score, streak, timeLeft: +timeLeft.toFixed(1), balls: balls.length };
  },
});
