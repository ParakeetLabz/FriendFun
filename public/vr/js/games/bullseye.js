// Bullseye — archery in the meadow: hold to draw, drag to aim, read the wind, 5 distances × 3 arrows.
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

const ROUNDS = [18, 30, 42, 55, 70], PER = 3, TR = 1.25, EYE = 1.6, GRAV = 5.5, SPD = 62;
let hot = 0, breath = 1, Gb;
let target, face, bow, string, nocked, arrows, flying, round, shot, score, wind, aim, draw, drawing, phase, phT, hudEl, windEl, crossEl, flags, sway, holdT, baseFov, lastHit, lastPts, ptr;
function makeTarget(G) {
  const g = new T.Group(); G.scene.add(g);
  const legs = mat(0x7a4b2a, { flat: true });
  for (const s of [-1, 1]) { const l = cy(0.07, 0.08, 3.2, legs, s * 0.9, 1.4, 0.3, g, 6); l.rotation.z = s * 0.18; l.rotation.x = -0.12; }
  const back = cy(0.1, 0.1, 2.6, legs, 0, 1.2, -0.9, g, 6); back.rotation.x = 0.45;
  const boss = cy(TR + 0.12, TR + 0.12, 0.5, 0xd9b56a, 0, EYE + 0.0, 0, g, 28, { roughness: 1 }); boss.rotation.x = Math.PI / 2;
  face = new T.Mesh(new T.CircleGeometry(TR, 64), new T.MeshBasicMaterial({ map: canvasTex(512, 512, (c, w, h) => {
    const cols = ['#f4f1e8', '#f4f1e8', '#20232c', '#20232c', '#2f7de1', '#2f7de1', '#e63946', '#e63946', '#ffd23f', '#ffd23f'];
    for (let i = 0; i < 10; i++) { c.beginPath(); c.arc(256, 256, 256 * (1 - i / 10), 0, 7); c.fillStyle = cols[i]; c.fill(); c.lineWidth = 2; c.strokeStyle = i === 2 || i === 3 ? '#9aa0b0' : 'rgba(0,0,0,.35)'; c.stroke(); }
    c.beginPath(); c.moveTo(250, 256); c.lineTo(262, 256); c.moveTo(256, 250); c.lineTo(256, 262); c.strokeStyle = '#000'; c.lineWidth = 1.5; c.stroke(); }) }));
  face.position.set(0, EYE, 0.26); g.add(face);
  return g;
}
function makeArrow() {
  const g = new T.Group();
  const s = cy(0.012, 0.012, 0.8, 0xc9925a, 0, 0, 0, g, 6); s.rotation.x = Math.PI / 2;
  const tip = cn(0.025, 0.08, 0x8a94a8, 0, 0, -0.44, g, 6, { metalness: 0.8, roughness: 0.3 }); tip.rotation.x = -Math.PI / 2;
  for (let i = 0; i < 3; i++) { const f = rb(0.004, 0.05, 0.14, i ? 0xff4f9a : 0xffd23f, 0, 0, 0.32, g, 0.002); const p = new T.Group(); p.rotation.z = i * 2.094; p.add(f); f.position.set(0, 0.03, 0.32); g.add(p); }
  return g;
}
function makeBow(G) {
  const g = new T.Group(); G.camera.add(g); g.position.set(0.12, -0.2, -0.75); g.rotation.z = -0.12;
  const limb = mat(0x5a2d82, { roughness: 0.4 }), grip = mat(0x2b1a10);
  const up = tor(0.42, 0.018, limb, 0, 0, 0.12, g, null, 1.1); up.rotation.set(0, Math.PI / 2, 0.98); up.position.set(0, 0.0, 0.1);
  const lo = tor(0.42, 0.018, limb, 0, 0, 0.12, g, null, 1.1); lo.rotation.set(0, Math.PI / 2, -0.98 - 1.1); lo.position.set(0, 0.0, 0.1);
  rb(0.05, 0.16, 0.05, grip, 0, 0, -0.02, g, 0.02); sp(0.02, 0xffd23f, 0, 0.09, -0.04, g, { metalness: 0.6 }, 8);
  // string
  const sg = new T.BufferGeometry(); sg.setAttribute('position', new T.Float32BufferAttribute([0, 0.4, 0.23, 0, 0, 0.23, 0, 0, 0.23, 0, -0.4, 0.23], 3));
  string = new T.LineSegments(sg, new T.LineBasicMaterial({ color: 0xf4f1e8 })); g.add(string);
  nocked = makeArrow(); nocked.position.set(0, 0, -0.17); g.add(nocked);
  G.scene.add(G.camera); return g;
}
function setString(d) { const p = string.geometry.attributes.position; p.setZ(1, 0.23 + d * 0.28); p.setZ(2, 0.23 + d * 0.28); p.needsUpdate = true; nocked.position.z = -0.17 + d * 0.28; }
function newRound(G) {
  phase = 'aim'; phT = 0; const D = ROUNDS[round]; target.position.set(0, 0, -D);
  wind = round === 0 ? rand(-0.6, 0.6) : rand(-1, 1) * (0.8 + round * 0.55);
  baseFov = clamp(2 * Math.atan((TR * 4.2) / D) * 180 / Math.PI, 7, 50); G.camera.fov = baseFov; G.camera.updateProjectionMatrix();
  aim = { x: 0, y: 0 }; toast(`${D} m · wind ${Math.abs(wind).toFixed(1)} ${wind > 0.05 ? '→' : wind < -0.05 ? '←' : ''}`, '#ffffff', 1500);
  for (const a of arrows) G.scene.remove(a); arrows = []; hud();
}
function hud() {
  hudEl.innerHTML = `Round <b style="color:#ffd23f">${round + 1}/5</b> · ${ROUNDS[round]} m · Arrow ${Math.min(shot + 1, PER)}/${PER}${hot >= 2 ? ' · <span style="color:#ff7a1a">streak ' + hot + '</span>' : ''}<br><span style="display:inline-block;width:90px;height:6px;border-radius:3px;background:rgba(0,0,0,.35);vertical-align:middle"><i style="display:block;height:100%;width:${Math.round((breath ?? 1) * 100)}%;background:#8fd3ff;border-radius:3px"></i></span> <span style="font-size:11px;opacity:.8">breath</span>`;
  const w = Math.abs(wind), dir = wind > 0 ? 1 : -1;
  windEl.innerHTML = `<div style="font-size:11px;opacity:.8">WIND</div><div style="font-size:22px;transform:scaleX(${dir})">${w < 0.05 ? '·' : '➜'}</div><div>${w.toFixed(1)}</div>`;
}
function release(G) {
  if (phase !== 'aim' || draw < 0.12) { draw = 0; drawing = false; return; }
  const power = 0.45 + draw * 0.55, D = ROUNDS[round];
  // direction from camera through the aim point
  const dir = new T.Vector3(); G.camera.getWorldDirection(dir);
  const a = { m: makeArrow(), p: G.camera.position.clone().add(new T.Vector3(0.05, -0.05, 0)), v: dir.multiplyScalar(SPD * power), t: 0 };
  a.m.position.copy(a.p); G.scene.add(a.m); G.fx.sfx('shoot'); flying = a; phase = 'fly'; phT = 0; drawing = false; draw = 0; nocked.visible = false; void D;
}
function floatB(G, dt, t) { for (const b of G.balloons || []) { b.position.y += b.userData.s * dt; b.position.x += (wind || 0) * dt * 0.6 + Math.sin(t + b.userData.s * 9) * dt * 0.3; b.rotation.z = Math.sin(t * 1.5 + b.userData.s * 5) * 0.1; if (b.position.y > 45) { b.position.y = 2; b.position.x = rand(-40, 40); } } }
function scoreAt(x, y) { const r = Math.hypot(x, y - EYE) / TR; if (r > 1) return 0; return Math.max(1, 10 - Math.floor(r * 10)); }
game({
  id: 'bullseye', title: 'Bullseye', sky: 0x8fd3ff, fov: 40, shadows: false,
  howto: '<b>Press &amp; hold</b> to draw the bow, <b>drag</b> to aim, <b>let go</b> to shoot. Full draw flies flatter. Watch the <b>wind</b> and aim a little into it.<br>5 distances × 3 arrows. Keys: arrows aim, hold Space to draw, hold Shift to steady your breath (meter refills between shots). Three 8+ shots in a row = HOT STREAK +5 per arrow.',
  keys: '[Arrows] aim · [Space] hold to draw, release to shoot · [Shift] steady breath',
  init(G) {
    skyDome(G, [[0, '#4d9be6'], [0.6, '#a8dcff'], [1, '#eaf7ff']], 380);
    M.ground(G.scene, 300, 300, 0x63b84f);
    const lane = new T.Mesh(new T.PlaneGeometry(6, 90), mat(0x74c75a, { roughness: 1 })); lane.rotation.x = -Math.PI / 2; lane.position.set(0, 0.01, -40); G.scene.add(lane);
    M.scatter(G.scene, 'tree', 70, { area: [60, 70], cz: -50, avoid: (x, z) => Math.abs(x) < 9 && z > -85, scale: 1.8 });
    M.scatter(G.scene, 'flower', 120, { area: [20, 40], cz: -35, avoid: (x, z) => Math.abs(x) < 3.5 });
    M.scatter(G.scene, 'bush', 40, { area: [25, 45], cz: -40, avoid: (x, z) => Math.abs(x) < 4 });
    for (let i = 0; i < 6; i++) { const hl = sp(30, 0x58a848, rand(-140, 140), -18, -170 - rand(0, 60), G.scene, { flat: true }, 10); hl.scale.y = rand(0.8, 1.3); }
    for (let i = 0; i < 10; i++) { const c = M.cloud(); c.position.set(rand(-120, 120), rand(30, 55), rand(-220, -90)); c.scale.setScalar(rand(3, 6)); G.scene.add(c); }
    // distance markers + wind flags along the lane
    flags = [];
    for (const d of ROUNDS) { const mk = rb(0.6, 0.35, 0.1, 0xffffff, -3.4, 0.4, -d, G.scene, 0.04); void mk; const lb = label(d + ' m', { fs: 40, h: 0.5 }); lb.position.set(-3.4, 1.0, -d); G.scene.add(lb);
      const fp = new T.Group(); fp.position.set(3.4, 0, -d); G.scene.add(fp); cy(0.04, 0.04, 3, 0xeeeeee, 0, 1.5, 0, fp, 6);
      const fl = new T.Group(); fl.position.y = 2.8; fp.add(fl); const cl = rb(0.8, 0.45, 0.02, 0xff4f2a, 0.4, 0, 0, fl, 0.01); void cl; flags.push(fl); }
    G.balloons = []; for (let i = 0; i < 7; i++) { const b = new T.Group(); const bm = new T.Mesh(new T.SphereGeometry(1.2, 14, 10), mat([0xff4f5e, 0xffd23f, 0x3d7bff, 0x3fd65a, 0xff4f9a][i % 5], { roughness: 0.3, emissive: 0x111111 })); bm.scale.y = 1.2; b.add(bm); const st = new T.Mesh(new T.CylinderGeometry(0.02, 0.02, 3, 4), mat(0xffffff)); st.position.y = -2.8; b.add(st); b.position.set(rand(-40, 40), rand(8, 30), rand(-120, -80)); b.userData.s = rand(0.6, 1.4); G.scene.add(b); G.balloons.push(b); }
    target = makeTarget(G); arrows = [];
    bow = makeBow(G);
    hudEl = ui('', { top: '60px', left: 0, right: 0, textAlign: 'center', fontSize: '15px' });
    windEl = ui('', { top: '96px', right: '14px', textAlign: 'center', fontSize: '14px', background: 'rgba(20,27,51,.75)', borderRadius: '12px', padding: '6px 10px', color: '#8fd3ff' });
    crossEl = ui('<svg width="44" height="44" viewBox="0 0 44 44"><circle cx="22" cy="22" r="14" fill="none" stroke="#fff" stroke-width="2"/><path d="M22 2v12M22 30v12M2 22h12M30 22h12" stroke="#ffd23f" stroke-width="2.5"/><circle cx="22" cy="22" r="2" fill="#ff4f2a"/></svg>', { left: '50%', top: '50%', transform: 'translate(-50%,-50%)' });
    const ph = () => { if (phase === 'aim') { drawing = true; holdT = 0; } };
    drag(G, {
      down(x, y) { ptr = { x, y }; ph(); },
      move(x, y) { if (!ptr || phase !== 'aim') return; const k = (baseFov / 40) * 0.0016 * (innerHeight / 700) * 1.1; aim.x -= (x - ptr.x) * k * -1; aim.y -= (y - ptr.y) * k; ptr = { x, y }; aim.x = clamp(aim.x, -0.4, 0.4); aim.y = clamp(aim.y, -0.12, 0.3); },
      up() { ptr = null; release(G); },
    });
    round = 0; shot = 0; score = 0; drawing = false; draw = 0; newRound(G); phase = 'menu'; holdT = 0; sway = 0;
    window.__t = { fire: () => { if (phase !== "aim") return phase; drawing = true; draw = 1; release(G); return "shot"; }, skip: () => { round = ROUNDS.length - 1; shot = 0; newRound(G); shot = PER - 1; }, S: () => ({ phase, round, shot, score, aim, wind }), setAim: (x, y) => { aim.x = x; aim.y = y; } };
  },
  start(G) { hot = 0; breath = 1; round = 0; shot = 0; score = 0; fxClear(); drawing = false; draw = 0; nocked.visible = true; newRound(G); G.setScore(0); },
  idle(G, dt, t) { fxStep(dt); floatB(G, dt, t); G.camera.position.set(0, EYE, 0); G.camera.rotation.set(0, 0, 0); flags.forEach((f, i) => f.rotation.y = Math.sin(t * 2 + i) * 0.2); crossEl.style.display = G.state === 'play' ? 'block' : 'none'; },
  update(G, dt, t) {
    fxStep(dt); floatB(G, dt, t); phT += dt; crossEl.style.display = phase === 'aim' ? 'block' : 'none';
    flags.forEach((f, i) => { f.rotation.y = (wind >= 0 ? 0 : Math.PI) + Math.sin(t * (3 + Math.abs(wind) * 2) + i) * (0.35 - Math.min(0.3, Math.abs(wind) * 0.1)); f.scale.x = 0.6 + Math.min(0.4, Math.abs(wind) * 0.2); });
    if (phase === 'aim') {
      const kx = (G.held('right') ? 1 : 0) - (G.held('left') ? 1 : 0), ky = (G.held('up') ? 1 : 0) - (G.held('down') ? 1 : 0), ks = (baseFov / 40) * 0.25;
      aim.x = clamp(aim.x + kx * dt * ks * -1 * -1, -0.4, 0.4); aim.y = clamp(aim.y + ky * dt * ks, -0.12, 0.3);
      if (G.held('act')) { if (!drawing) { drawing = true; holdT = 0; } } else if (drawing && !ptr) release(G);
      if (drawing) { draw = Math.min(1, draw + dt * 1.3); holdT += dt; } else draw = Math.max(0, draw - dt * 3);
      const steady = G.held('dash') && breath > 0; breath = steady ? Math.max(0, breath - dt * 0.4) : Math.min(1, breath + dt * 0.15);
      const tired = Math.max(0, holdT - 3) * 0.6, sw = (0.0025 + tired * 0.004) * (baseFov / 40) * (steady ? 0.15 : 1);
      if (hudEl.dataset.b !== String(Math.round(breath * 20))) { hudEl.dataset.b = String(Math.round(breath * 20)); hud(); }
      sway = { x: Math.sin(t * 1.3) * sw + Math.sin(t * 2.9) * sw * 0.5, y: Math.cos(t * 1.7) * sw };
      G.camera.position.set(0, EYE, 0); G.camera.rotation.order = 'YXZ'; G.camera.rotation.set(aim.y + sway.y, -aim.x - sway.x, 0);
      setString(draw); bow.position.z = -0.75 + draw * 0.02; nocked.visible = true;
      const fov = baseFov * (1 - draw * 0.12); if (Math.abs(G.camera.fov - fov) > 0.01) { G.camera.fov = fov; G.camera.updateProjectionMatrix(); }
      crossEl.style.opacity = 0.5 + draw * 0.5;
    }
    if (phase === 'fly') {
      const a = flying, n = 6, h = dt / n, D = ROUNDS[round];
      for (let s = 0; s < n; s++) { const pz = a.p.z; a.v.y -= GRAV * h; a.v.x += wind * 0.8 * h; a.p.addScaledVector(a.v, h); a.t += h;
        if (pz > -D + 0.26 && a.p.z <= -D + 0.26) { const k = (-D + 0.26 - pz) / (a.p.z - pz); a.p.z = -D + 0.26; a.p.x -= a.v.x * h * (1 - k); a.p.y -= a.v.y * h * (1 - k);
          const pts = scoreAt(a.p.x, a.p.y), inBoss = Math.hypot(a.p.x, a.p.y - EYE) < TR + 0.12; lastHit = a.p.clone(); lastPts = pts;
          if (inBoss) { a.stuck = true; a.p.z -= 0.25; score += pts; if (pts >= 8) hot++; else hot = 0; if (hot >= 3) { score += 5; setTimeout(() => toast('HOT STREAK +5', '#ff7a1a', 900), 600); G.fx.combo(hot); } G.setScore(score); G.fx.sfx(pts === 10 ? 'power' : pts >= 8 ? 'coin' : 'hit'); if (pts === 10) { G.fx.shake(0.5); G.fx.flash('#ffd23f', 0.25); } G.fx.buzz(pts >= 9 ? 30 : 12); burst(G, a.p.x, a.p.y, -D + 0.3, pts >= 9 ? 0xffd23f : 0xffffff, pts === 10 ? 26 : 8, 3, 0.06, 0.6, 3);
            toast(pts === 10 ? 'BULLSEYE! 10' : pts ? '+' + pts : 'Edge', pts >= 9 ? '#ffd23f' : pts >= 7 ? '#ff6b6b' : '#ffffff', 1000); }
          else { hot = 0; toast('Miss', '#9fb3ff', 900); G.fx.sfx('hurt'); }
          a.m.position.copy(a.p); a.m.lookAt(a.p.clone().sub(a.v)); arrows.push(a.m); phase = 'look'; phT = 0; break; }
        if (a.p.y < 0.05) { a.p.y = 0.05; toast('Short!', '#9fb3ff', 900); hot = 0; G.fx.sfx('hurt'); lastHit = null; arrows.push(a.m); phase = 'look'; phT = 0; break; } }
      if (phase === 'fly') { a.m.position.copy(a.p); a.m.lookAt(a.p.clone().sub(a.v)); }
      // camera follows the arrow down range a little (zoom toward target)
      G.camera.fov = lerp(G.camera.fov, baseFov * 0.75, dt * 2); G.camera.updateProjectionMatrix();
    }
    if (phase === 'look') { // brief zoom on the target to show the hit
      const D = ROUNDS[round], f = Math.min(1, phT * 3); G.camera.rotation.set(lerp(G.camera.rotation.x, Math.atan2(0, D), f * 0.2), lerp(G.camera.rotation.y, 0, f * 0.2), 0);
      G.camera.fov = lerp(G.camera.fov, clamp(2 * Math.atan((TR * 1.5) / D) * 180 / Math.PI, 3, 30), dt * 4); G.camera.updateProjectionMatrix();
      if (phT > 1.4) { shot++; if (shot >= PER) { shot = 0; round++; if (round >= ROUNDS.length) { phase = 'done'; return G.over(score, 'Final score ' + score + ' / 150'); } newRound(G); }
        else { phase = 'aim'; G.camera.fov = baseFov; G.camera.updateProjectionMatrix(); hud(); } nocked.visible = true; }
    }
    window.__dbg = { hot, breath: +breath.toFixed(2), aim: aim && [+aim.x.toFixed(3), +aim.y.toFixed(3)], phase, round, shot, score, wind: +wind.toFixed(2), draw: +draw.toFixed(2) };
  },
});
