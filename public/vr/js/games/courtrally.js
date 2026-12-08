// Court Rally — tennis vs a ball machine: swipe as the ball arrives to return it, aim for the glowing target zones.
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

const HL = 11.9, HW = 4.115, NETH = 0.95, BR = 0.1, GR = 9.8, HITZ = 10.6;
let perf = 0, trailT = 0, ball, B, P, player, racket, machine, zone, zoneP, phase, phT, lives, score, rally, best, hudEl, buffered, swingT, path, lifeEl;
function court(G) {
  skyDome(G, [[0, '#1f5fb8'], [0.6, '#8cc8ff'], [1, '#dff1ff']]);
  const tex = canvasTex(256, 512, (g, w, h) => { g.fillStyle = '#2f6fd0'; g.fillRect(0, 0, w, h); const sx = w / 12, sz = h / 28, X = x => w / 2 + x * sx, Z = z => h / 2 + z * sz;
    g.strokeStyle = '#fff'; g.lineWidth = 2.5; g.strokeRect(X(-HW), Z(-HL), HW * 2 * sx, HL * 2 * sz); g.strokeRect(X(-5.485), Z(-HL), 10.97 * sx, HL * 2 * sz);
    g.beginPath(); g.moveTo(X(-HW), Z(-6.4)); g.lineTo(X(HW), Z(-6.4)); g.moveTo(X(-HW), Z(6.4)); g.lineTo(X(HW), Z(6.4)); g.moveTo(X(0), Z(-6.4)); g.lineTo(X(0), Z(6.4)); g.moveTo(X(0), Z(-HL)); g.lineTo(X(0), Z(-HL + 0.3)); g.moveTo(X(0), Z(HL)); g.lineTo(X(0), Z(HL - 0.3)); g.stroke();
    for (let i = 0; i < 900; i++) { g.fillStyle = `rgba(255,255,255,${Math.random() * 0.04})`; g.fillRect(Math.random() * w, Math.random() * h, 2, 2); } });
  const c = new T.Mesh(new T.PlaneGeometry(12, 28), new T.MeshStandardMaterial({ map: tex, roughness: 0.85 })); c.rotation.x = -Math.PI / 2; c.position.y = 0.01; G.scene.add(c);
  const sur = new T.Mesh(new T.PlaneGeometry(20, 38), mat(0x3a8a5a, { roughness: 0.9 })); sur.rotation.x = -Math.PI / 2; G.scene.add(sur);
  M.ground(G.scene, 200, 200, 0x5aa84a, { y: -0.02 });
  // net
  for (const s of [-1, 1]) cy(0.05, 0.05, 1.07, 0x2b3350, s * 5.03, 0.535, 0, G.scene, 8, { metalness: 0.5 });
  const nt = canvasTex(64, 16, (g, w, h) => { g.strokeStyle = 'rgba(20,20,30,.85)'; g.lineWidth = 1; for (let x = 0; x <= w; x += 4) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); } for (let y = 0; y <= h; y += 4) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); } });
  nt.wrapS = nt.wrapT = 1000; nt.repeat.set(10, 1);
  const net = new T.Mesh(new T.PlaneGeometry(10, 0.92), new T.MeshBasicMaterial({ map: nt, transparent: true, side: T.DoubleSide })); net.position.set(0, 0.48, 0); G.scene.add(net);
  bx(10.1, 0.07, 0.04, 0xffffff, 0, 0.95, 0, G.scene);
  // fence + windscreen
  for (const z of [-17, 17]) { bx(20, 2.6, 0.08, 0x1f5a3a, 0, 1.3, z, G.scene); for (let x = -10; x <= 10; x += 2.5) cy(0.05, 0.05, 3.2, 0x8a94a8, x, 1.6, z, G.scene, 6); }
  for (const x of [-10, 10]) { const f = bx(0.08, 2.6, 34, 0x1f5a3a, x, 1.3, 0, G.scene); void f; }
  // stands + lights + trees
  for (let r = 0; r < 4; r++) bx(22, 0.6, 1, r % 2 ? 0x3a3f66 : 0x2f3458, 0, 2.9 + r * 0.6, -18 - r, G.scene);
  const cg = new T.BoxGeometry(0.45, 0.6, 0.35), n = 140, im = new T.InstancedMesh(cg, new T.MeshLambertMaterial(), n), m4 = new T.Matrix4(), col = new T.Color();
  for (let i = 0; i < n; i++) { const r = i % 4; m4.makeTranslation(-10 + (i * 0.67) % 20, 3.5 + r * 0.6, -18 - r); im.setMatrixAt(i, m4); im.setColorAt(i, col.setHex(pick([0xff4f9a, 0xffd23f, 0x21d4c4, 0xffffff, 0xff7a1a]))); } G.scene.add(im);
  for (const x of [-11, 11]) for (const z of [-14, 14]) { cy(0.12, 0.15, 9, 0x5a6280, x, 4.5, z, G.scene, 6); rb(1.4, 0.7, 0.3, 0x2b3350, x, 9, z, G.scene, 0.06); }
  M.scatter(G.scene, 'tree', 40, { area: [45, 50], avoid: (x, z) => Math.abs(x) < 13 && Math.abs(z) < 22, scale: 1.8 });
  for (let i = 0; i < 6; i++) { const cl = M.cloud(); cl.position.set(rand(-60, 60), rand(25, 35), rand(-90, -40)); cl.scale.setScalar(rand(2.5, 4)); G.scene.add(cl); }
}
function mkMachine(G) {
  const g = new T.Group(); g.position.set(0, 0, -12.6); G.scene.add(g);
  rb(1.3, 0.8, 1.1, 0x21d4c4, 0, 0.65, 0, g, 0.14, { metalness: 0.2 }); rb(1.34, 0.12, 1.14, 0x15151c, 0, 0.28, 0, g, 0.04);
  for (const x of [-0.55, 0.55]) for (const z of [-0.4, 0.4]) { const w = cy(0.16, 0.16, 0.1, 0x15151c, x, 0.17, z, g, 12); w.rotation.z = Math.PI / 2; }
  // hopper full of balls
  rb(1.2, 0.5, 1.0, 0x2b3350, 0, 1.3, -0.1, g, 0.08, { transparent: true, opacity: 0.55 }); for (let i = 0; i < 14; i++) sp(0.1, 0xd9ff3a, rand(-0.45, 0.45), 1.2 + rand(0, 0.25), -0.1 + rand(-0.35, 0.35), g, null, 8);
  const brl = cy(0.13, 0.16, 0.7, 0x8a94a8, 0, 0.75, 0.75, g, 12, { metalness: 0.7, roughness: 0.3 }); brl.rotation.x = Math.PI / 2 - 0.25; g.userData.brl = brl;
  const scr = rb(0.6, 0.26, 0.04, 0x071a14, 0, 0.75, 0.56, g, 0.03); void scr; g.userData.leds = [-0.15, 0.15].map(x => sp(0.05, 0x4dffb0, x, 0.76, 0.6, g, { emissive: 0x4dffb0, emissiveIntensity: 1 }, 8));
  const lb = label('BALL MACHINE', { fs: 34, color: '#4dffb0', h: 0.32 }); lb.position.set(0, 2.0, 0); g.add(lb);
  return g;
}
function placeZone() { zoneP = { x: pick([-2.6, -1.3, 0, 1.3, 2.6]) + rand(-0.3, 0.3), z: rand(-10.2, -4.5), r: Math.max(0.9, 1.4 - rally * 0.03) }; zone.position.set(zoneP.x, 0.02, zoneP.z); zone.scale.setScalar(zoneP.r); }
function feed() {
  phase = 'incoming'; phT = 0; buffered = 0;
  const lx = rand(-3.2, 3.2), lz = rand(6.5, 10.2), T0 = Math.max(0.8, 1.35 - rally * 0.025), mx = machine.position.x;
  B = { p: new T.Vector3(mx, 0.95, -12), v: new T.Vector3(), bounces: 0, side: 1, hit: false, t: 0 }; let Tf = T0;
  for (let k = 0; k < 10; k++) { const vz = (lz + 12) / Tf, t0 = 12 / vz, vy = (0 - 0.95 + 0.5 * GR * Tf * Tf) / Tf, y0 = 0.95 + vy * t0 - 0.5 * GR * t0 * t0; if (y0 > NETH + 0.3) break; Tf += 0.08; }
  B.v.set((lx - mx) / Tf, (0 - 0.95 + 0.5 * GR * Tf * Tf) / Tf, (lz + 12) / Tf); ball.visible = true;
  machine.userData.kick = 1; burst(window.__vr, mx, 0.8, -11.8, 0xffffff, 5, 2, 0.06, 0.3);
}
function predictX() { // where the ball will be when it reaches the hitting plane
  const p = B.p.clone(), v = B.v.clone(); let b = B.bounces; for (let i = 0; i < 300; i++) { v.y -= GR * 0.01; p.addScaledVector(v, 0.01); if (p.y < BR && v.y < 0) { p.y = BR; v.y *= -0.72; v.x *= 0.85; v.z *= 0.85; b++; } if (p.z >= HITZ - 0.3 && b >= 1) return p.x; } return p.x;
}
function inWindow() { return phase === 'incoming' && B.bounces >= 1 && B.p.z > HITZ - 2 && B.p.z < HITZ + 0.7 && B.p.y < 2.8; }
function swing(G, sx, depth) {
  if (G.state !== 'play') return; swingT = 0.35;
  if (!inWindow()) { if (phase === 'incoming' && (B.bounces < 1 || B.p.z < HITZ - 2)) { buffered = 0.3; P.buf = { sx, depth }; } return; }
  const timing = (B.p.z - (HITZ - 0.45)) / 1.1; // <0 early, >0 late
  const tx = clamp(sx * 3.6 + timing * 2.2 + rand(-0.35, 0.35), -6, 6), tz = -(2.5 + clamp(depth, 0, 1.4) * 7.6) + rand(-0.5, 0.5);
  const Tf = 1.05 - clamp(depth, 0, 1.4) * 0.12; const y0 = B.p.y;
  B.v.set((tx - B.p.x) / Tf, (0 - y0 + 0.5 * GR * Tf * Tf) / Tf, (tz - B.p.z) / Tf); B.bounces = 0; B.side = -1; B.hit = true; phase = 'return'; phT = 0;
  burst(G, B.p.x, B.p.y, B.p.z, 0xd9ff3a, 8, 3, 0.06, 0.35); const q = Math.abs(timing); perf = q < 0.2 ? perf + 1 : 0; toast(q < 0.2 ? (perf >= 3 ? 'PERFECT x' + perf + ' — FIREBALL!' : 'PERFECT!') : q < 0.5 ? 'Nice' : timing < 0 ? 'Early' : 'Late', q < 0.2 ? '#ffd23f' : '#ffffff', 600);
  B.fire = perf >= 3; G.fx.sfx(q < 0.2 ? 'power' : 'hit'); G.fx.shake(q < 0.2 ? 0.4 : 0.15); G.fx.buzz(20); if (perf >= 2) G.fx.combo(perf);
}
function lose(G, msg) {
  if (phase === 'dead') return; lives--; rally = 0; perf = 0; G.fx.sfx('lose'); G.fx.shake(0.5); G.fx.flash('#ff6b6b', 0.2); toast(msg, '#ff8a8a', 1100); phase = 'dead'; phT = 0; hudUpd();
  if (lives <= 0) setTimeout(() => { if (G.state === 'play') G.over(score, `${score} points · best rally ${best}`); }, 900);
}
function hudUpd() { hudEl.innerHTML = `Rally <b style="color:#ffd23f">${rally}</b> · Best ${best}`; lifeEl.innerHTML = '<span style="color:#d9ff3a">●</span>'.repeat(Math.max(0, lives)) + '<span style="opacity:.3">●</span>'.repeat(Math.max(0, 3 - lives)); }
game({
  id: 'courtrally', title: 'Court Rally', sky: 0x8cc8ff, fov: 50, shadows: false,
  howto: 'The <b>Ball Machine</b> feeds you balls. Your player runs to it — you <b>swipe up</b> as it arrives (after the bounce) to hit it back.<br>Swipe sideways to aim, longer swipe = deeper. Land it in the court for +1, in the <b>gold zone</b> for +3. Out or net = lose a ball (3).<br>Keys: ◀ ▲ ▶ (or A W D) to hit left / middle / right, ▼ / S for a short drop shot, hold Shift for a deep power shot. Three PERFECT hits in a row = FIREBALL (double points).',
  keys: '[A] / [←] hit left · [W] / [↑] / [Space] hit middle · [D] / [→] hit right · [S] / [↓] drop shot · hold [Shift] deep',
  init(G) {
    court(G); machine = mkMachine(G);
    zone = new T.Group(); G.scene.add(zone); const zr = new T.Mesh(new T.CircleGeometry(1, 28), mat(0xffd23f, { basic: 1, transparent: true, opacity: 0.35, depthWrite: false })); zr.rotation.x = -Math.PI / 2; zone.add(zr);
    const zt = tor(1, 0.05, 0xffd23f, 0, 0.02, 0, zone, { basic: 1 }); zt.rotation.x = Math.PI / 2;
    ball = new T.Group(); G.scene.add(ball); sp(BR, 0xd9ff3a, 0, 0, 0, ball, { roughness: 0.7, emissive: 0x334400, emissiveIntensity: 0.5 }, 14); const sm = tor(BR * 1.01, 0.008, 0xffffff, 0, 0, 0, ball); sm.rotation.x = 0.8;
    ball.userData.sh = blobShadow(G.scene, 0.13, 0.35, 0.015);
    player = buildPlayer({ head: '#8d5524', torso: '#ffffff', larm: '#8d5524', rarm: '#8d5524', lleg: '#ffffff', rleg: '#ffffff' }); player.scale.setScalar(0.34); player.rotation.y = Math.PI; G.scene.add(player);
    const band = new T.Group(); band.position.y = 0.95; player.userData.limbs.head.add(band); cy(0.64, 0.64, 0.2, 0xff4f9a, 0, 0, 0, band, 20);
    racket = new T.Group(); racket.position.set(0, -1.9, 0); player.userData.limbs.rarm.add(racket);
    cy(0.1, 0.1, 1.2, 0x15151c, 0, -0.5, 0, racket, 8); const fr = tor(0.75, 0.08, 0xff4f2a, 0, -1.8, 0, racket, { metalness: 0.3 }); fr.rotation.y = Math.PI / 2; fr.scale.set(1, 1.25, 1);
    const str = new T.Mesh(new T.CircleGeometry(0.72, 18), mat(0xffffff, { transparent: true, opacity: 0.45, side: T.DoubleSide })); str.position.set(0, -1.8, 0); str.rotation.y = Math.PI / 2; str.scale.set(1, 1.25, 1); racket.add(str);
    P = { x: 0, z: HITZ + 0.6 };
    hudEl = ui('', { top: '60px', left: 0, right: 0, textAlign: 'center', fontSize: '15px' }); lifeEl = ui('', { top: '82px', left: 0, right: 0, textAlign: 'center', fontSize: '22px' });
    G.onResize = () => { const p = G.aspect < 0.8; G.camera.fov = p ? 62 : 50; G.camera.updateProjectionMatrix(); G.camera.position.set(0, p ? 4.8 : 3.6, HITZ + (p ? 7.2 : 6.2)); G.camera.lookAt(0, 0.6, -2); }; G.onResize();
    drag(G, { down(x, y) { path = [x, y, performance.now()]; }, up(x, y) { if (!path) return; const [x0, y0] = path; path = null; const dy = y0 - y, dx = x - x0; if (dy < 25 && Math.abs(dx) < 25) { swing(G, 0, 0.6); return; } if (dy < 10) return; swing(G, clamp(dx / (innerWidth * 0.35), -1.2, 1.2), clamp(dy / (innerHeight * 0.32), 0.15, 1.4)); } });
    G.onPress(k => { const d = G.held('dash') ? 1.3 : 0.75; if (k === 'left') swing(G, -0.8, d); if (k === 'right') swing(G, 0.8, d); if (k === 'up' || k === 'act') swing(G, 0, d + 0.05); if (k === 'down') swing(G, 0, 0.2); });
    B = { p: new T.Vector3(0, -5, 0), v: new T.Vector3(), bounces: 0 }; ball.visible = false; phase = 'menu'; best = 0; rally = 0; lives = 3; score = 0; placeZone();
    window.__t = { one: () => { lives = 1; }, S: () => ({ phase, score, lives, rally, bz: B.p.z, win: inWindow() }), auto: () => { if (inWindow() && B.p.z > HITZ - 0.7) swing(G, (zoneP.x) / 3.6 * 0.6, 0.7); } };
  },
  start(G) { perf = 0; lives = 3; score = 0; rally = 0; fxClear(); placeZone(); P.x = 0; phase = 'wait'; phT = 0.4; G.setScore(0); hudUpd(); toast('Get ready!', '#ffffff', 800); },
  idle(G, dt, t) { fxStep(dt); animatePlayer(player, 'idle', t, dt); player.position.set(P.x, 0, P.z); machine.position.x = Math.sin(t * 0.5) * 2; zone.rotation.y = t; },
  update(G, dt, t) {
    fxStep(dt); phT += dt; zone.rotation.y += dt; zone.scale.setScalar(zoneP.r * (1 + Math.sin(t * 5) * 0.06));
    machine.position.x = Math.sin(t * 0.6) * (1 + Math.min(2, rally * 0.15)); machine.userData.kick = Math.max(0, (machine.userData.kick || 0) - dt * 4); machine.userData.brl.position.z = 0.75 - machine.userData.kick * 0.15;
    if (phase === 'wait' || phase === 'dead') { if (phT > (phase === 'dead' ? 1.3 : 0.9) && lives > 0) feed(); }
    if (buffered > 0) { buffered -= dt; if (inWindow()) { buffered = 0; swing(G, P.buf.sx, P.buf.depth); } }
    if (phase === 'incoming' || phase === 'return' || phase === 'dead') {
      const n = 3, h = dt / n;
      for (let s = 0; s < n; s++) { const pz = B.p.z; B.v.y -= GR * h; B.p.addScaledVector(B.v, h);
        if ((pz < 0) !== (B.p.z < 0) && B.p.y < NETH && Math.abs(B.p.x) < 5.03 && phase !== 'dead') { B.p.z = pz; B.v.z *= -0.15; B.v.x *= 0.3; if (phase === 'return') lose(G, 'Into the net!'); }
        if (B.p.y < BR && B.v.y < 0) { B.p.y = BR; B.v.y *= -0.72; B.v.x *= 0.85; B.v.z *= 0.85; B.bounces++;
          if (phase === 'return' && B.bounces === 1) { const inC = Math.abs(B.p.x) < HW && B.p.z > -HL && B.p.z < 0;
            if (!inC) lose(G, 'Out!'); else { const inZ = Math.hypot(B.p.x - zoneP.x, B.p.z - zoneP.z) < zoneP.r; rally++; best = Math.max(best, rally); const pts = (inZ ? 3 : 1) * (B.fire ? 2 : 1); score += pts; G.setScore(score); G.fx.sfx(inZ ? 'coin' : 'step'); G.fx.pop('+' + pts, B.p.x, 0.8, B.p.z, inZ ? '#ffd23f' : '#ffffff'); if (B.fire) G.fx.burst(B.p.x, 0.2, B.p.z, [0xff7a1a, 0xffd23f], 18, { up: 4 });
              burst(G, B.p.x, 0.1, B.p.z, inZ ? 0xffd23f : 0xffffff, inZ ? 22 : 8, 3, 0.07, 0.6); if (inZ) { toast('TARGET +3', '#ffd23f', 800); placeZone(); } hudUpd(); phase = 'wait'; phT = 0; } } } }
      if (phase === 'incoming' && B.p.z > HITZ + 1.2) lose(G, 'Missed it!');
      ball.position.copy(B.p); ball.rotation.x += dt * 12;
      trailT -= dt; if (trailT <= 0 && phase === 'return') { trailT = 0.04; G.fx.burst(B.p.x, B.p.y, B.p.z, B.fire ? [0xff7a1a, 0xffd23f] : 0xd9ff3a, B.fire ? 3 : 1, { speed: 0.4, size: B.fire ? 0.12 : 0.06, life: 0.3, gravity: 0 }); }
    }
    if (phase === 'wait' && B.hit) { B.v.multiplyScalar(0.99); B.v.y -= GR * dt; B.p.addScaledVector(B.v, dt); if (B.p.y < BR) { B.p.y = BR; B.v.y = Math.abs(B.v.y) * 0.6; } ball.position.copy(B.p); }
    ball.visible = B.p.y > -1; ball.userData.sh.position.set(B.p.x, 0.015, B.p.z); ball.userData.sh.visible = ball.visible;
    // player auto-runs to the ball
    let tx = phase === 'incoming' && B.bounces >= 0 ? predictX() + 0.55 : 0; tx = clamp(tx, -5.5, 5.5);
    const dx = tx - P.x, run = Math.abs(dx) > 0.05; P.x += clamp(dx, -7 * dt, 7 * dt); player.position.set(P.x, 0, P.z);
    if (swingT > 0) { swingT -= dt; const k = 1 - swingT / 0.35; const L = player.userData.limbs; animatePlayer(player, 'idle', t, dt); L.rarm.rotation.set(-1.2, 0, 0); L.rarm.rotation.z = lerp(1.4, -1.2, k); L.torso.rotation.y = lerp(0.6, -0.6, k); }
    else { animatePlayer(player, run ? 'walk' : 'idle', t, dt); const L = player.userData.limbs; L.rarm.rotation.z = 0.5 + (inWindow() ? 0.6 : 0); L.torso.rotation.y = 0; }
    G.camera.position.x = lerp(G.camera.position.x, P.x * 0.4, dt * 3); G.camera.lookAt(P.x * 0.2, 0.6, -2);
    if (window.__auto) window.__t.auto();
    machine.userData.leds.forEach(l => l.material.color.setHex(phase === 'incoming' ? 0xffd23f : 0x4dffb0));
    window.__dbg = { phase, score, lives, rally, bz: +B.p.z.toFixed(1) };
  },
});
