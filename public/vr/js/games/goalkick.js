// Goal Kick — 10-shot penalty challenge vs a robot goal machine: swipe to shoot, curve the swipe to bend it, hit the corner targets.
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

const GZ = -11, GW = 3.66, GH = 2.44, BRR = 0.11, SHOTS = 10;
let ballG, B, keeper, K, kicker, targets, phase, shotN, score, path, hudEl, aimEl, aim, kbPow, phT, netMesh, resultEl, goalsN;
function robot(G) {
  const g = new T.Group(); G.scene.add(g);
  const base = new T.Group(); g.add(base);
  rb(1.3, 0.28, 0.7, 0x2b3350, 0, 0.18, 0, base, 0.1, { metalness: 0.5 }); for (const x of [-0.45, 0.45]) { const w = cy(0.17, 0.17, 0.2, 0x15151c, x, 0.17, 0.36, base, 14); w.rotation.x = Math.PI / 2; const w2 = w.clone(); w2.position.z = -0.36; base.add(w2); }
  const body = new T.Group(); body.position.y = 0.35; g.add(body); K.body = body;
  cy(0.12, 0.16, 0.5, 0x8a94a8, 0, 0.25, 0, body, 10, { metalness: 0.7, roughness: 0.3 });
  rb(1.0, 0.95, 0.6, 0xff7a1a, 0, 0.95, 0, body, 0.16, { metalness: 0.25, roughness: 0.4 }); rb(0.7, 0.36, 0.05, 0x15151c, 0, 1.0, 0.31, body, 0.04);
  const scr = new T.Mesh(new T.PlaneGeometry(0.62, 0.3), new T.MeshBasicMaterial({ map: canvasTex(128, 64, (c, w, h) => { c.fillStyle = '#071a14'; c.fillRect(0, 0, w, h); c.fillStyle = '#4dffb0'; c.font = '900 18px monospace'; c.textAlign = 'center'; c.fillText('GOAL', 64, 26); c.fillText('MACHINE', 64, 50); }) }));
  scr.position.set(0, 1.0, 0.34); body.add(scr);
  const head = new T.Group(); head.position.y = 1.62; body.add(head); K.head = head;
  rb(0.62, 0.42, 0.5, 0xe9edf5, 0, 0, 0, head, 0.12, { metalness: 0.4, roughness: 0.3 }); rb(0.5, 0.14, 0.06, 0x15151c, 0, 0.03, 0.25, head, 0.04);
  K.eyes = []; for (const x of [-0.12, 0.12]) K.eyes.push(sp(0.045, 0x4dffb0, x, 0.03, 0.29, head, { emissive: 0x4dffb0, emissiveIntensity: 1.2 }, 10));
  cy(0.015, 0.015, 0.3, 0x8a94a8, 0.18, 0.35, 0, head, 6); sp(0.05, 0xff3d3d, 0.18, 0.52, 0, head, { emissive: 0xff0000, emissiveIntensity: 0.8 }, 8);
  K.arms = [];
  for (const s of [-1, 1]) { const sh = new T.Group(); sh.position.set(s * 0.58, 1.3, 0); body.add(sh); sp(0.14, 0x8a94a8, 0, 0, 0, sh, { metalness: 0.7 }, 10);
    const arm = new T.Group(); sh.add(arm); rb(0.16, 0.7, 0.16, 0x8a94a8, 0, -0.38, 0, arm, 0.06, { metalness: 0.7, roughness: 0.3 }); rb(0.34, 0.36, 0.14, 0xffd23f, 0, -0.85, 0, arm, 0.08); arm.rotation.z = s * 2.3; K.arms.push(arm); }
  const tag = label('GOAL MACHINE', { fs: 34, color: '#4dffb0', h: 0.28 }); tag.position.y = 2.6; body.add(tag);
  return g;
}
function stadium(G) {
  skyDome(G, [[0, '#0b1240'], [0.5, '#24307a'], [1, '#4a5aa8']]);
  const pitch = canvasTex(512, 512, (g, w, h) => { for (let i = 0; i < 8; i++) { g.fillStyle = i % 2 ? '#3fae4f' : '#37a047'; g.fillRect(0, i * 64, w, 64); }
    g.strokeStyle = 'rgba(255,255,255,.9)'; g.lineWidth = 4; g.strokeRect(96, 0, 320, 180); g.strokeRect(186, 0, 140, 64); g.beginPath(); g.arc(256, 140, 4, 0, 7); g.fill(); g.beginPath(); g.arc(256, 140, 90, 0.65, Math.PI - 0.65); g.stroke(); });
  const p = new T.Mesh(new T.PlaneGeometry(40, 40), new T.MeshStandardMaterial({ map: pitch, roughness: 0.9 })); p.rotation.x = -Math.PI / 2; p.position.set(0, 0, GZ + 20 * 0.9); p.rotation.z = 0; G.scene.add(p);
  // fix texture orientation: goal line at top edge (z = GZ)
  p.position.z = GZ + 20;
  M.ground(G.scene, 160, 160, 0x2f8f3f, { y: -0.01 });
  // goal frame
  const wm = mat(0xffffff, { roughness: 0.3, metalness: 0.2 });
  for (const s of [-1, 1]) cy(0.06, 0.06, GH, wm, s * GW, GH / 2, GZ, G.scene, 12); const bar = cy(0.06, 0.06, GW * 2 + 0.12, wm, 0, GH, GZ, G.scene, 12); bar.rotation.z = Math.PI / 2;
  const np = [], D = 1.5; const L = (a, b) => np.push(...a, ...b);
  for (let x = -GW; x <= GW + 0.01; x += 0.3) { L([x, GH, GZ], [x, GH * 0.8, GZ - D]); L([x, GH * 0.8, GZ - D], [x, 0, GZ - D]); }
  for (let y = 0; y <= GH * 0.8 + 0.01; y += 0.3) L([-GW, y, GZ - D], [GW, y, GZ - D]);
  for (let k = 0; k <= 1; k += 0.2) { const y = GH * (1 - 0.2 * k), z = GZ - D * k; L([-GW, y, z], [GW, y, z]); }
  for (const s of [-1, 1]) { for (let y = 0; y <= GH; y += 0.3) L([s * GW, y, GZ], [s * GW, Math.min(y, GH * 0.8), GZ - D]); for (let z = 0; z <= D; z += 0.3) L([s * GW, 0, GZ - z], [s * GW, GH - (GH * 0.2) * (z / D), GZ - z]); }
  const ng = new T.BufferGeometry(); ng.setAttribute('position', new T.Float32BufferAttribute(np, 3)); netMesh = new T.LineSegments(ng, new T.LineBasicMaterial({ color: 0xdfe6f5, transparent: true, opacity: 0.7 })); G.scene.add(netMesh);
  // stands with crowd (instanced)
  const cg = new T.BoxGeometry(0.5, 0.7, 0.4), cols = [0xff4f9a, 0x21d4c4, 0xffd23f, 0xffffff, 0x3d7bff, 0xff7a1a];
  const n = 900, im = new T.InstancedMesh(cg, new T.MeshLambertMaterial(), n), m4 = new T.Matrix4(), c = new T.Color(); let k = 0;
  for (let row = 0; row < 9; row++) for (let i = 0; i < 100 && k < n; i++, k++) { const x = -30 + i * 0.6 + (row % 2) * 0.3; m4.makeTranslation(x, 1.2 + row * 0.8, GZ - 9 - row * 0.9); im.setMatrixAt(k, m4); im.setColorAt(k, c.setHex(pick(cols)).multiplyScalar(rand(0.6, 1))); }
  G.scene.add(im); K.crowd = im;
  for (let row = 0; row < 9; row++) bx(62, 0.8, 0.9, row % 2 ? 0x2a2f55 : 0x343a66, 0, 0.4 + row * 0.8, GZ - 9 - row * 0.9, G.scene);
  bx(62, 1, 0.3, 0x15151c, 0, 0.5, GZ - 7, G.scene); // ad boards
  const ad = new T.Mesh(new T.PlaneGeometry(62, 0.9), new T.MeshBasicMaterial({ map: canvasTex(1024, 32, (g, w, h) => { const t = ['VOXELRUSH', 'GOAL KICK', 'PLAY FAIR', 'SHOOT!']; for (let i = 0; i < 16; i++) { g.fillStyle = i % 2 ? '#ff4f9a' : '#21d4c4'; g.fillRect(i * 64, 0, 64, h); g.fillStyle = '#0b1020'; g.font = '900 12px sans-serif'; g.textAlign = 'center'; g.fillText(t[i % 4], i * 64 + 32, 21); } }) }));
  ad.position.set(0, 0.5, GZ - 6.84); G.scene.add(ad);
  for (const s of [-1, 1]) { const tw = new T.Group(); tw.position.set(s * 24, 0, GZ - 4); G.scene.add(tw); cy(0.3, 0.4, 18, 0x5a6280, 0, 9, 0, tw, 8); rb(3, 1.6, 0.4, 0x2b3350, 0, 18, 0, tw, 0.1);
    for (let i = 0; i < 6; i++) sp(0.25, 0xffffe0, -1.1 + (i % 3) * 1.1, 17.6 + Math.floor(i / 3) * 0.8, 0.25, tw, { basic: 1 }, 8); }
}
function newTargets(G) {
  for (const t of targets) t.g.visible = false; const spots = [[-1, 1], [1, 1], [-1, 0], [1, 0]];
  const pickN = shotN < 4 ? 2 : 3, use = spots.sort(() => Math.random() - 0.5).slice(0, pickN);
  use.forEach(([sx, top], i) => { const t = targets[i]; t.x = sx * (GW - 0.55); t.y = top ? GH - 0.5 : 0.5; t.g.position.set(t.x, t.y, GZ + 0.05); t.g.visible = true; t.on = true; });
}
function resetShot(G) {
  phase = 'aim'; B = { p: new T.Vector3(0, BRR, 0), v: new T.Vector3(), curve: 0, t: 0, done: false };
  ballG.position.copy(B.p); ballG.visible = true; Object.assign(K, { x: 0, y: 0, tx: 0, dive: 0, dvx: 0, react: 0, plan: null, saved: false, lean: 0 });
  kicker.position.set(-2.1, 0, 1.3); kicker.rotation.y = 2.2; phT = 0; newTargets(G); hud();
}
function hud() { hudEl.innerHTML = `Shot <b style="color:#ffd23f">${Math.min(shotN + 1, SHOTS)}/${SHOTS}</b> · Goals ${goalsN} · <b>${score} pts</b>`; }
function shoot(G, tx, ty, curve, speed) {
  if (phase !== 'aim') return; phase = 'run'; phT = 0; aimEl.style.display = 'none';
  const err = 0.12; tx += rand(-err, err); ty += rand(-err, err) * 0.6; ty = Math.max(0.12, ty);
  const Tf = clamp(1.05 - speed * 0.28, 0.42, 0.95), dz = GZ - 0.0;
  const ax = curve * 7; // sideways (curl) acceleration
  B.pending = { v: new T.Vector3((tx - 0) / Tf - 0.5 * ax * Tf, 0, dz / Tf), ty, Tf, ax };
  B.pending.v.y = (ty - BRR + 0.5 * 9.8 * Tf * Tf) / Tf;
}
function kick() {
  const P = B.pending; B.v.copy(P.v); B.curve = P.ax; phase = 'fly'; B.t = 0;
  // keeper reads the INITIAL line (curve fools it) after a reaction delay
  const lx = P.v.x * P.Tf, ly = clamp(P.ty, 0.2, GH);
  const skill = Math.min(1, 0.55 + shotN * 0.05);
  K.react = rand(0.24, 0.36) - shotN * 0.01; K.plan = { x: lx + rand(-0.6, 0.6) * (1 - skill), y: ly, guess: Math.random() < 0.25 - shotN * 0.012 ? pick([-1, 1]) * rand(1.5, 3) : null };
}
let kbCurve = 0, gstreak = 0;
function finish(G, kind, bonus) {
  if (B.done) return; B.done = true; phase = 'result'; phT = 0;
  if (kind === 'goal') { gstreak++; G.fx.sfx(bonus ? 'power' : 'coin'); G.fx.shake(bonus ? 0.8 : 0.4); G.fx.flash(bonus ? '#ffd23f' : '#7dff9a', 0.2); G.fx.buzz(40); if (gstreak > 1) G.fx.combo(gstreak); if (gstreak > 0 && gstreak % 3 === 0) { bonus += 1; setTimeout(() => toast('HAT-TRICK STREAK +1', '#21d4c4', 1200), 900); } }
  else { gstreak = 0; G.fx.combo(0); G.fx.sfx(kind === 'save' ? 'hit' : 'lose'); if (kind !== 'wide') G.fx.shake(0.4); }
  if (kind === 'goal') { goalsN++; const pts = 1 + bonus; score += pts; G.setScore(score); toast(bonus ? 'TOP BINS! +' + pts : 'GOAL! +1', bonus ? '#ffd23f' : '#7dff9a', 1200);
    burst(G, B.p.x, B.p.y, GZ - 0.6, 0xffffff, 20, 4, 0.08, 0.8); K.cheer = 1; }
  else if (kind === 'save') toast('SAVED by the machine', '#ff9a7a', 1200); else toast(kind === 'post' ? 'Off the post!' : 'Wide!', '#ff9a7a', 1100);
  shotN++; hud();
}
game({
  id: 'goalkick', title: 'Goal Kick', sky: 0x24307a, fov: 42, shadows: false,
  howto: '10 penalties vs the <b>Goal Machine</b>. <b>Swipe toward the goal</b> where you want the ball — faster swipe = harder shot, <b>curve your swipe</b> to bend it past the machine. Glowing corner targets = +2 bonus. Score 3 in a row for a streak bonus.<br>Keys: arrows aim, Q / E bend the curve, hold Space for power.',
  keys: '[Arrows] / [WASD] aim · [Q] / [E] curve left / right · hold [Space] power, release to shoot',
  init(G) {
    K = {}; stadium(G); keeper = robot(G);
    ballG = new T.Group(); G.scene.add(ballG); const bm = sp(BRR, 0xffffff, 0, 0, 0, ballG, { roughness: 0.4 }, 18);
    for (let i = 0; i < 6; i++) { const pp = sp(0.04, 0x15151c, 0, 0, 0, ballG, null, 6); const a = i * 1.1, b = i * 2.3; pp.position.set(Math.cos(a) * Math.sin(b) * BRR * 0.92, Math.cos(b) * BRR * 0.92, Math.sin(a) * Math.sin(b) * BRR * 0.92); pp.scale.set(1, 1, 0.4); pp.lookAt(0, 0, 0); }
    void bm; ballG.userData.sh = blobShadow(G.scene, 0.13, 0.35, 0.011);
    kicker = buildPlayer({ head: '#c68642', torso: '#21d4c4', larm: '#c68642', rarm: '#c68642', lleg: '#ffffff', rleg: '#ffffff' }); kicker.scale.setScalar(0.34); G.scene.add(kicker);
    targets = []; for (let i = 0; i < 3; i++) { const g = new T.Group(); G.scene.add(g); const r1 = tor(0.36, 0.05, 0xffd23f, 0, 0, 0, g, { emissive: 0xffaa00, emissiveIntensity: 0.9 }); const r2 = tor(0.2, 0.035, 0xff4f9a, 0, 0, 0, g, { emissive: 0xff2266, emissiveIntensity: 0.8 }); void r1; void r2; targets.push({ g, on: false }); }
    hudEl = ui('', { top: '60px', left: 0, right: 0, textAlign: 'center', fontSize: '16px' });
    aimEl = ui('<div style="width:26px;height:26px;border:3px solid #ffd23f;border-radius:50%;box-shadow:0 0 8px #000"></div>', { left: 0, top: 0, display: 'none' });
    G.onResize = () => { const p = G.aspect < 0.8; G.camera.fov = p ? 58 : 42; G.camera.updateProjectionMatrix(); G.camera.position.set(p ? 0.2 : 0.4, p ? 2.4 : 2.0, p ? 6.4 : 5.2); G.camera.lookAt(0, p ? 1.1 : 0.95, GZ); }; G.onResize();
    drag(G, {
      down(x, y) { if (phase !== 'aim') return; path = [[x, y, performance.now()]]; },
      move(x, y) { if (path) { path.push([x, y, performance.now()]); if (path.length > 50) path.splice(1, 1); } },
      up(x, y) { if (!path) return; const p = path; path = null; const [x0, y0, t0] = p[0]; const dx = x - x0, dy = y0 - y, Ls = Math.hypot(dx, dy); if (dy < 40) return;
        // target = where the swipe points, extended: ray from camera through the swipe end (pushed a bit further)
        const ex = x + dx * 0.15, ey = y;
        _v2.set(ex / innerWidth * 2 - 1, -(ey / innerHeight) * 2 + 1); _rc.setFromCamera(_v2, G.camera); const r = _rc.ray, tt = (GZ - r.origin.z) / r.direction.z; const hit = r.origin.clone().addScaledVector(r.direction, tt);
        let dev = 0; for (const q of p) { const lat = ((q[0] - x0) * dy - (y0 - q[1]) * dx) / Ls; if (Math.abs(lat) > Math.abs(dev)) dev = lat; }
        const speed = clamp(Ls / Math.max(60, performance.now() - t0), 0.4, 2.6);
        shoot(G, hit.x, hit.y, clamp(dev / (innerWidth * 0.1), -1, 1) * (Math.abs(dev) > 12 ? 1 : 0), speed); },
    });
    G.onPress(k => { if (phase !== 'aim') return; if (k === 'alt') kbCurve = kbCurve === 1 ? 0 : -1; else if (k === 'use') kbCurve = kbCurve === -1 ? 0 : 1; else return; G.fx.sfx('select'); toast(kbCurve ? 'Curve ' + (kbCurve < 0 ? '◀ left' : 'right ▶') : 'Straight shot', '#cfd6ff', 700); });
    window.__t = { shoot: (x, y, c, s) => shoot(G, x, y, c || 0, s || 1.5), S: () => ({ phase, shotN, score }), last: () => { shotN = SHOTS - 1; } };
    shotN = 0; score = 0; goalsN = 0; resetShot(G); phase = 'menu';
  },
  start(G) { shotN = 0; score = 0; goalsN = 0; fxClear(); aim = { x: 0, y: 1.2 }; kbPow = 0; kbCurve = 0; gstreak = 0; resetShot(G); G.setScore(0); },
  idle(G, dt, t) { fxStep(dt); animatePlayer(kicker, 'idle', t, dt); K.head && (K.head.rotation.y = Math.sin(t) * 0.4); aimEl.style.display = 'none'; },
  update(G, dt, t) {
    fxStep(dt); phT += dt;
    // keyboard aim
    if (phase === 'aim') {
      const kx = (G.held('right') ? 1 : 0) - (G.held('left') ? 1 : 0), ky = (G.held('up') ? 1 : 0) - (G.held('down') ? 1 : 0);
      if (kx || ky || kbPow > 0) { aim.x = clamp(aim.x + kx * dt * 3, -GW - 0.4, GW + 0.4); aim.y = clamp(aim.y + ky * dt * 2, 0.15, GH + 0.4); }
      if (G.held('act')) kbPow = Math.min(1, kbPow + dt * 1.4); else if (kbPow > 0) { G.fx.sfx('shoot'); shoot(G, aim.x, aim.y, kbCurve, 0.6 + kbPow * 1.8); kbPow = 0; }
      const v = new T.Vector3(aim.x, aim.y, GZ).project(G.camera); aimEl.style.display = 'block'; aimEl.style.transform = `translate(${(v.x + 1) / 2 * innerWidth - 16}px,${(1 - v.y) / 2 * innerHeight - 16}px)`;
      aimEl.firstChild.style.borderColor = kbPow > 0 ? `hsl(${120 - kbPow * 120},100%,55%)` : '#ffd23f';
      aimEl.firstChild.style.transform = `scale(${1 + kbPow * 0.5 + Math.sin(t * 6) * 0.06})`; aimEl.firstChild.style.borderRadius = kbCurve ? (kbCurve < 0 ? '50% 10% 50% 10%' : '10% 50% 10% 50%') : '50%';
      animatePlayer(kicker, 'idle', t, dt);
    }
    if (phase === 'run') { // run-up then kick
      const k = Math.min(1, phT / 0.5); kicker.position.set(lerp(-2.1, -0.45, k), 0, lerp(1.3, 0.3, k)); kicker.rotation.y = Math.PI + 0.75; animatePlayer(kicker, 'walk', t * 1.4, dt);
      if (phT >= 0.5) { kick(); const L = kicker.userData.limbs; L.rleg.rotation.x = -1.2; }
    }
    if (phase === 'fly' || phase === 'result') {
      if (phT < 3) { kicker.position.x = lerp(kicker.position.x, -1.6, dt * 3); kicker.position.z = lerp(kicker.position.z, 1.0, dt * 3); } const L = kicker.userData.limbs; if (phase === 'fly') { L.rleg.rotation.x = lerp(L.rleg.rotation.x, 0.3, dt * 4); } else animatePlayer(kicker, K.cheer ? 'cheer' : 'idle', t, dt);
    }
    if (phase === 'fly') {
      B.t += dt; const n = 4, h = dt / n;
      for (let s = 0; s < n && !B.done; s++) { const pz = B.p.z; B.v.y -= 9.8 * h; B.v.x += B.curve * h; B.p.addScaledVector(B.v, h);
        if (B.p.y < BRR) { B.p.y = BRR; B.v.y *= -0.5; }
        // keeper collision (two boxes: body + reach of the arms)
        if (B.p.z < GZ + 0.9 && pz >= GZ + 0.25 && !K.saved) { const kx = K.x, ky = K.y, dvd = K.dive;
          const reachX = 0.55 + Math.abs(dvd) * 0.75, inX = Math.abs(B.p.x - (kx + dvd * 0.6)) < reachX, inY = B.p.y < 2.1 + ky && B.p.y > ky - 0.1 + (Math.abs(dvd) > 0.5 ? 0.3 : 0);
          if (inX && inY && Math.abs(B.p.z - (GZ + 0.45)) < 0.3) { K.saved = true; B.v.set((B.p.x - kx) * 2, 3, 6); burst(G, B.p.x, B.p.y, B.p.z, 0x4dffb0, 14, 3, 0.07, 0.5); finish(G, 'save', 0); } }
        if (!B.done && pz > GZ && B.p.z <= GZ) {
          const inGoal = Math.abs(B.p.x) < GW - 0.06 && B.p.y < GH - 0.06;
          const post = !inGoal && (Math.abs(Math.abs(B.p.x) - GW) < 0.17 && B.p.y < GH + 0.1 || Math.abs(B.p.y - GH) < 0.17 && Math.abs(B.p.x) < GW + 0.1);
          if (inGoal) { let bonus = 0; for (const tg of targets) if (tg.on && Math.hypot(B.p.x - tg.x, B.p.y - tg.y) < 0.45) { bonus = 2; tg.on = false; burst(G, tg.x, tg.y, GZ, 0xffd23f, 26, 5, 0.09, 0.9); tg.g.visible = false; } finish(G, 'goal', bonus); B.netT = 0; }
          else if (post) { B.v.z *= -0.5; B.v.x *= -0.4; finish(G, 'post', 0); } else finish(G, 'wide', 0);
        }
      }
      if (B.t > 2.5 && !B.done) finish(G, 'wide', 0);
    }
    if (phase === 'result' && !B.done2) { const h = dt; B.v.y -= 9.8 * h; if (B.p.z < GZ - 1.3 && B.netT !== undefined) { B.v.set(0, Math.min(B.v.y, 0), 0); B.p.z = GZ - 1.3; } if (B.netT !== undefined) B.p.x = clamp(B.p.x, -GW + 0.15, GW - 0.15); B.p.addScaledVector(B.v, h); if (B.p.y < BRR) { B.p.y = BRR; B.v.y *= -0.4; B.v.x *= 0.8; B.v.z *= 0.8; } }
    ballG.position.copy(B.p); ballG.rotation.x -= (B.v.z) * dt * 5; ballG.rotation.y += B.curve * dt * 2;
    ballG.userData.sh.position.set(B.p.x, 0.011, B.p.z);
    // keeper motion
    if (phase === 'fly' && !K.saved) { K.react -= dt; if (K.react <= 0 && K.plan) { const tx = K.plan.guess != null ? K.plan.guess : K.plan.x, far = Math.abs(tx - K.x) > 1.1;
        K.x += clamp(tx - K.x, -1, 1) * dt * 4.6; K.dive = lerp(K.dive, far ? Math.sign(tx - K.x) * 1 : 0, dt * 6); K.y = lerp(K.y, K.plan.y > 1.6 ? 0.45 : 0, dt * 5); K.x = clamp(K.x, -GW + 0.5, GW - 0.5); } }
    else if (phase === 'aim' || phase === 'run') { K.x = Math.sin(t * 1.7) * 0.35; K.dive = lerp(K.dive, 0, dt * 5); K.y = lerp(K.y, 0, dt * 5); }
    keeper.position.set(K.x, K.y * 0.6, GZ + 0.45); K.body.rotation.z = -K.dive * 1.0; K.body.position.y = 0.35 + K.y * 0.5;
    K.arms[0].rotation.z = -2.3 + (K.dive < 0 ? K.dive * 0.6 : 0) - (phase === 'fly' ? 0.4 : Math.sin(t * 4) * 0.2); K.arms[1].rotation.z = 2.3 + (K.dive > 0 ? K.dive * 0.6 : 0) + (phase === 'fly' ? 0.4 : Math.sin(t * 4) * 0.2);
    K.head.rotation.y = phase === 'fly' ? clamp(B.p.x - K.x, -0.8, 0.8) * 0.5 : Math.sin(t * 2) * 0.3;
    K.eyes.forEach(e => e.material.color.setHex(phase === 'result' && K.saved ? 0xff4f4f : 0x4dffb0));
    for (const tg of targets) if (tg.g.visible) { tg.g.rotation.z = t; tg.g.scale.setScalar(1 + Math.sin(t * 5) * 0.06); }
    if (phase === 'result' && phT > 1.7) { K.cheer = 0; if (shotN >= SHOTS) return G.over(score, `${goalsN}/${SHOTS} scored`); resetShot(G); }
    if (phase !== 'aim') aimEl.style.display = 'none';
    window.__dbg = { phase, shotN, score, goals: goalsN, bx: +B.p.x.toFixed(2), by: +B.p.y.toFixed(2), bz: +B.p.z.toFixed(2) };
  },
});
