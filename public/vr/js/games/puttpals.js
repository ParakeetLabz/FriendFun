// Putt Pals — 9 original mini-golf holes: drag back to aim & power, sink it in as few strokes as you can.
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

const C = 2, BR = 0.3, CUP = 0.42;
const HOLES = [
  { n: 'Warm Up', par: 2, m: ['#######', '###H###', '##...##', '##...##', '##...##', '##.S.##', '#######'] },
  { n: 'Dogleg', par: 3, m: ['#######', '#H...##', '#.##.##', '####.##', '####.##', '####..#', '#####S#', '#######'] },
  { n: 'Windmill', par: 3, m: ['#######', '###H###', '##...##', '##...##', '#..O..#', '##...##', '##...##', '##.S.##', '#######'] },
  { n: 'Slide Gates', par: 3, m: ['#######', '#..H..#', '#.....#', '#MMMMM#', '#.....#', '#.....#', '#MMMMM#', '#.....#', '#..S..#', '#######'] },
  { n: 'Hill Climb', par: 3, m: ['#######', '##.H.##', '##...##', '##vvv##', '##vvv##', '##...##', '##.S.##', '#######'] },
  { n: 'Pinball Park', par: 3, m: ['#########', '#...H...#', '#.B...B.#', '#...B...#', '#.B...B.#', '#...B...#', '#.......#', '#...S...#', '#########'] },
  { n: 'Lily Pond', par: 3, m: ['#######', '#..H..#', '#.....#', '#~~.~~#', '#~~.~~#', '#~...~#', '#..S..#', '#######'] },
  { n: 'Twin Mills', par: 4, m: ['#######', '#H....#', '#..O..#', '#.....#', '#>>>..#', '#..O..#', '#.....#', '#...S.#', '#######'] },
  { n: 'Grand Finale', par: 4, m: ['#########', '#.H.....#', '#.......#', '##MMMMM##', '#...~...#', '#.B.~.B.#', '#...O...#', '#.......#', '#...S...#', '#########'] },
];
const SLOPE = { '^': [0, -1], v: [0, 1], '<': [-1, 0], '>': [1, 0] };
let G0p, course, hole, map, rows, cols, ball, ballShadow, vel, moving, strokes, total, cupPos, startPos, lastPos, spinners, movers, bumpers, slopeTex, golfer, putter, aimGrp, aimDots, ring, flag;
let pow0 = 0.5, star = null, starGot = false, charging = false, chargeT = 0, powEl, transEnd = 0, aimAng = -Math.PI / 2, aimPow = 0.5, dragging = null, swing = 0, transition = 0, kbAim = false, results, hudEl, waterMeshes, mill;
const cellX = c => (c - (cols - 1) / 2) * C, cellZ = r => (r - (rows - 1) / 2) * C;
const cellAt = (x, z) => { const c = Math.round(x / C + (cols - 1) / 2), r = Math.round(z / C + (rows - 1) / 2); return [r, c]; };
const ch = (r, c) => (r < 0 || c < 0 || r >= rows || c >= cols) ? '#' : map[r][c];
const solid = (r, c) => ch(r, c) === '#';

function buildHole(G, i, quiet) {
  G.clear(course); hole = i; const H = HOLES[i]; map = H.m; rows = map.length; cols = map[0].length;
  spinners = []; movers = []; bumpers = []; waterMeshes = [];
  const fg = geo('floor', () => new T.BoxGeometry(C, 0.3, C)), fA = mat(0x41b85a, { roughness: 0.9 }), fB = mat(0x3aa952, { roughness: 0.9 });
  const wallM = [mat(0xc9814a), mat(0xb87040)], cap = mat(0xf4e6c8);
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const k = map[r][c], x = cellX(c), z = cellZ(r);
    if (k === '#') { let near = false; for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) if (!solid(r + dr, c + dc)) near = true;
      if (near) bx(C, 0.3, C, 0x2f7d3e, x, -0.33, z, course);
      if (near) for (const [dr, dc] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) if (!solid(r + dr, c + dc)) { const W = 0.36, ox = dc * (C / 2 - W / 2), oz = dr * (C / 2 - W / 2), hz = dr !== 0;
        rb(hz ? C + W : W, 0.5, hz ? W : C + W, wallM[(r + c) & 1], x + ox, 0.1, z + oz, course, 0.08); rb(hz ? C + W + 0.04 : W + 0.06, 0.08, hz ? W + 0.06 : C + W + 0.04, cap, x + ox, 0.38, z + oz, course, 0.03); }
      continue; }
    if (k === '~') { const w = bx(C, 0.1, C, 0x2e8fe0, x, -0.12, z, course, { roughness: 0.15, metalness: 0.2, emissive: 0x0a3b70, emissiveIntensity: 0.5 }); waterMeshes.push(w);
      const lp = cy(0.35, 0.35, 0.04, 0x5cc85a, x + rand(-0.5, 0.5), -0.05, z + rand(-0.5, 0.5), course, 10); waterMeshes.push(lp); continue; }
    M_(fg, (r + c) & 1 ? fA : fB, 0, x, -0.15, z, course);
    if (SLOPE[k]) { const [dx, dz] = SLOPE[k]; const p = new T.Mesh(geo('slp', () => new T.PlaneGeometry(C * 0.96, C * 0.96)), new T.MeshBasicMaterial({ map: slopeTex, transparent: true, opacity: 0.85, depthWrite: false }));
      p.rotation.x = -Math.PI / 2; p.rotation.z = Math.atan2(dx, dz) + Math.PI; p.position.set(x, 0.011, z); course.add(p); }
    if (k === 'S') { startPos = new T.Vector3(x, 0, z); }
    if (k === 'H') { cupPos = new T.Vector3(x, 0, z);
      cy(CUP, CUP, 0.02, 0x101418, x, 0.006, z, course, 24, { basic: 1 }); tor(CUP, 0.04, 0xffffff, x, 0.01, z, course).rotation.x = Math.PI / 2;
      flag = new T.Group(); flag.position.set(x, 0, z); course.add(flag); cy(0.04, 0.04, 2.4, 0xeeeeee, 0, 1.2, 0, flag, 8, { metalness: 0.5 });
      const f = new T.Mesh(geo('flag', () => { const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute([0, 0, 0, 0, -0.55, 0, 0.9, -0.27, 0], 3)); g.computeVertexNormals(); return g; }), mat(0xff3d6e, { side: T.DoubleSide }));
      f.position.y = 2.35; flag.add(f); flag.userData.f = f; sp(0.07, 0xffd23f, 0, 2.43, 0, flag); }
    if (k === 'O') { const s = new T.Group(); s.position.set(x, 0, z); course.add(s); cy(0.32, 0.4, 0.7, 0x8a5cff, 0, 0.35, 0, s, 12); cn(0.42, 0.45, 0xff4f9a, 0, 0.9, 0, s, 12);
      const arms = new T.Group(); arms.position.y = 0.3; s.add(arms);
      for (let a = 0; a < 4; a++) { const arm = new T.Group(); arm.rotation.y = a * Math.PI / 2; arms.add(arm); rb(1.75, 0.34, 0.26, a & 1 ? 0xffd23f : 0xffffff, 1.1, 0, 0, arm, 0.08); rb(0.5, 0.36, 0.3, 0xff4f9a, 1.85, 0, 0, arm, 0.08); }
      spinners.push({ x, z, a: rand(0, 6), w: (i === 7 && spinners.length ? -1.7 : 1.5), arms, L: 2.05 }); }
    if (k === 'M' && (c === 0 || map[r][c - 1] !== 'M')) { let c2 = c; while (map[r][c2 + 1] === 'M') c2++;
      const b = rb(C * 1.3, 0.6, C * 0.55, 0x3d7bff, x, 0.3, z, course, 0.12); rb(C * 1.32, 0.12, C * 0.2, 0xffd23f, 0, 0.1, C * 0.2, b, 0.04);
      movers.push({ m: b, x0: cellX(c) - C / 2 + C * 0.65, x1: cellX(c2) + C / 2 - C * 0.65, z, hw: C * 0.65, hd: C * 0.275, ph: r * 1.3, sp: 0.55 + r * 0.03, x, vx: 0 }); }
    if (k === 'B') { const b = new T.Group(); b.position.set(x, 0, z); course.add(b); cy(0.5, 0.55, 0.5, 0xff7a1a, 0, 0.25, 0, b, 18); tor(0.5, 0.09, 0xffffff, 0, 0.42, 0, b).rotation.x = Math.PI / 2; sp(0.2, 0xffd23f, 0, 0.55, 0, b, { emissive: 0xffaa00, emissiveIntensity: 0.4 });
      bumpers.push({ x, z, r: 0.55, g: b, hit: 0 }); }
  }
  const free = []; for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) if (map[r][c] === '.') { const x = cellX(c), z = cellZ(r); if (Math.hypot(x - startPos.x, z - startPos.z) > C * 1.4 && Math.hypot(x - cupPos.x, z - cupPos.z) > C * 1.4) free.push([x, z]); }
  starGot = false; star = null; charging = false;
  if (free.length) { const [x, z] = pick(free); star = new T.Group(); star.position.set(x, 0.55, z); course.add(star); const m = new T.Mesh(geo('star', () => new T.OctahedronGeometry(0.32)), mat(0xffe066, { emissive: 0xffb000, emissiveIntensity: 0.7 })); m.scale.y = 1.3; star.add(m); star.userData.m = m; blobShadow(course, 0.3, 0.25).position.set(x, 0.01, z); }
  ball.position.copy(startPos); ball.position.y = BR; lastPos = startPos.clone(); vel.set(0, 0, 0); moving = false; strokes = 0;
  aimAng = Math.atan2(cupPos.z - startPos.z, cupPos.x - startPos.x); aimPow = 0.45; placeGolfer(); fitCam(G); hud();
  if (!quiet) toast('Hole ' + (i + 1) + ' · ' + H.n + ' · Par ' + H.par, '#ffffff', 1600);
}
function fitCam(G) {
  const w = (cols - 1) * C, h = (rows - 1) * C, f = Math.tan(G.camera.fov * Math.PI / 360);
  const d = Math.max(h * 0.62 / f, w * 0.58 / (f * G.aspect)) * 1.02, el = 1.05;
  G.camera.position.set(0, Math.sin(el) * d, Math.cos(el) * d + h * 0.08); G.camera.lookAt(0, 0, h * 0.06);
}
function placeGolfer() {
  const dx = Math.cos(aimAng), dz = Math.sin(aimAng), px = -dz, pz = dx; // golfer stands left of the aim line
  golfer.position.set(ball.position.x + px * 0.75, 0, ball.position.z + pz * 0.75); golfer.rotation.y = Math.atan2(-px, -pz); golfer.visible = true;
}
function hud() {
  const H = HOLES[hole]; hudEl.innerHTML = `<b style="color:#ffd23f">Hole ${hole + 1}/9</b> · ${H.n}<br><span style="font-size:13px;opacity:.9">Par ${H.par} · Strokes ${strokes} · Total ${total + strokes}</span>`;
  window.__dbg = { hole, strokes, total, moving };
}
function shoot(pow) {
  if (moving || transition > 0 || pow < 0.04) return;
  const s = 2 + pow * 15; vel.set(Math.cos(aimAng) * s, 0, Math.sin(aimAng) * s); lastPos.copy(ball.position); moving = true; strokes++; swing = 1; hud(); G0p.fx.sfx('hit'); G0p.fx.buzz(20);
}
function collideBox(cx, cz, hw, hd, bvx = 0, e = 0.72) {
  const p = ball.position, qx = clamp(p.x, cx - hw, cx + hw), qz = clamp(p.z, cz - hd, cz + hd), dx = p.x - qx, dz = p.z - qz, d2 = dx * dx + dz * dz;
  if (d2 >= BR * BR) return false;
  let nx, nz, d = Math.sqrt(d2);
  if (d < 1e-6) { const ox = hw - Math.abs(p.x - cx), oz = hd - Math.abs(p.z - cz); if (ox < oz) { nx = Math.sign(p.x - cx) || 1; nz = 0; d = -ox; } else { nx = 0; nz = Math.sign(p.z - cz) || 1; d = -oz; } }
  else { nx = dx / d; nz = dz / d; }
  p.x += nx * (BR - d); p.z += nz * (BR - d);
  const rvx = vel.x - bvx, vn = rvx * nx + vel.z * nz; if (vn < 0) { vel.x -= (1 + e) * vn * nx; vel.z -= (1 + e) * vn * nz; }
  return true;
}
function physStep(G, h) {
  const p = ball.position;
  const [r, c] = cellAt(p.x, p.z), k = ch(r, c);
  if (SLOPE[k]) { vel.x += SLOPE[k][0] * 7 * h; vel.z += SLOPE[k][1] * 7 * h; }
  const sp0 = Math.hypot(vel.x, vel.z); if (sp0 > 0) { const ns = Math.max(0, sp0 - (2.1 + sp0 * 0.55) * h); vel.multiplyScalar(ns / sp0); }
  // cup pull
  const cdx = cupPos.x - p.x, cdz = cupPos.z - p.z, cd = Math.hypot(cdx, cdz);
  if (cd < 0.75 && cd > 0.02 && sp0 < 5.5) { vel.x += cdx / cd * 9 * h; vel.z += cdz / cd * 9 * h; }
  p.x += vel.x * h; p.z += vel.z * h;
  for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) if (solid(r + dr, c + dc)) collideBox(cellX(c + dc), cellZ(r + dr), C / 2, C / 2);
  for (const m of movers) if (Math.abs(m.z - p.z) < 2) collideBox(m.x, m.z, m.hw, m.hd, m.vx, 0.8);
  for (const b of bumpers) { const dx = p.x - b.x, dz = p.z - b.z, d = Math.hypot(dx, dz); if (d < b.r + BR && d > 0) { const nx = dx / d, nz = dz / d; p.x = b.x + nx * (b.r + BR); p.z = b.z + nz * (b.r + BR);
    const vn = vel.x * nx + vel.z * nz; if (vn < 0) { vel.x -= 2 * vn * nx; vel.z -= 2 * vn * nz; vel.x += nx * 2.5; vel.z += nz * 2.5; b.hit = 1; burst(G, p.x, 0.4, p.z, 0xffd23f, 6, 3, 0.1, 0.4); G.fx.sfx('tap'); } } }
  for (const s of spinners) for (let a = 0; a < 4; a++) {
    const ang = s.a + a * Math.PI / 2, ux = Math.cos(ang), uz = -Math.sin(ang);
    const rx = p.x - s.x, rz = p.z - s.z, t = clamp(rx * ux + rz * uz, 0, s.L), qx = ux * t, qz = uz * t, dx = rx - qx, dz = rz - qz, d = Math.hypot(dx, dz), R = BR + 0.16;
    if (d < R && d > 1e-5) { const nx = dx / d, nz = dz / d; p.x += nx * (R - d); p.z += nz * (R - d);
      const bvx = s.w * qz, bvz = -s.w * qx; // arm velocity (rotation about y)
      const rvx = vel.x - bvx, rvz = vel.z - bvz, vn = rvx * nx + rvz * nz; if (vn < 0) { vel.x -= 1.6 * vn * nx; vel.z -= 1.6 * vn * nz; } }
  }
}
function sink(G) {
  moving = false; ball.visible = false; burst(G, cupPos.x, 0.3, cupPos.z, 0xffd23f, 22, 5, 0.14, 0.9); burst(G, cupPos.x, 0.3, cupPos.z, 0xff4f9a, 14, 4, 0.12, 0.8);
  if (starGot && strokes > 1) { strokes--; G.fx.pop('STAR -1', cupPos.x, 1.5, cupPos.z, '#ffe066'); }
  const H = HOLES[hole], d = strokes - H.par; G.fx.sfx(d < 0 ? 'win' : 'coin'); if (strokes === 1) { G.fx.flash('#ffd23f', 0.35); G.fx.shake(0.6); }
  const words = { '-3': 'Albatross!', '-2': 'Eagle!', '-1': 'Birdie!', '0': 'Par', '1': 'Bogey', '2': 'Double bogey' };
  toast(strokes === 1 ? 'HOLE IN ONE!' : (words[d] || '+' + d), d < 0 ? '#ffd23f' : d === 0 ? '#7dff9a' : '#ffb07a', 1400);
  total += strokes; results.push(strokes); G.setScore(total); transition = 1; transEnd = performance.now() + 1700;
}
game({
  id: 'puttpals', title: 'Putt Pals', sky: 0x8fd3ff, fov: 50, lowerBetter: true, fmt: n => n + (n === 1 ? ' stroke' : ' strokes'),
  howto: '9 holes of mini golf. <b>Drag back</b> from anywhere (like a slingshot) to aim &amp; set power, release to putt.<br>Keys: ◀ ▶ aim (Shift = fine aim), hold Space to charge the power meter and release to putt (▲ ▼ also set power, Enter putts at that power). Roll through the gold star on each hole to knock 1 stroke off it. Fewest total strokes wins!',
  keys: '[←] [→] aim · [Shift] fine aim · hold [Space] charge, release to putt (tap = putt at set power) · [↑] [↓] power',
  init(G) {
    skyDome(G, [[0, '#3f8fe0'], [0.55, '#9fd8ff'], [1, '#e8f6ff']]);
    M.ground(G.scene, 220, 220, 0x4fae4c, { y: -0.6 });
    M.scatter(G.scene, 'tree', 46, { area: [60, 60], avoid: (x, z) => Math.abs(x) < 13 && Math.abs(z) < 14, y: -0.6, scale: 1.4 });
    M.scatter(G.scene, 'bush', 30, { area: [40, 40], avoid: (x, z) => Math.abs(x) < 11 && Math.abs(z) < 12, y: -0.6 });
    M.scatter(G.scene, 'flower', 60, { area: [30, 30], avoid: (x, z) => Math.abs(x) < 10.5 && Math.abs(z) < 11.5, y: -0.6 });
    for (let i = 0; i < 8; i++) { const c = M.cloud(); c.position.set(rand(-60, 60), rand(18, 30), rand(-80, -30)); c.scale.setScalar(rand(1.5, 2.6)); G.scene.add(c); }
    mill = new T.Group(); mill.position.set(-17, -0.6, -16); G.scene.add(mill); cy(1.4, 2, 5, 0xf4e6c8, 0, 2.5, 0, mill, 8); cn(1.9, 1.8, 0xd94848, 0, 5.9, 0, mill, 8); rb(0.8, 1.3, 0.2, 0x7a4b2a, 0, 0.65, 1.85, mill);
    const blades = new T.Group(); blades.position.set(0, 4.8, 1.6); mill.add(blades); for (let a = 0; a < 4; a++) { const b = new T.Group(); b.rotation.z = a * Math.PI / 2; blades.add(b); rb(0.3, 3.2, 0.1, 0x8a5a2b, 0, 1.6, 0, b, 0.04); rb(0.9, 2.4, 0.06, 0xffffff, 0.45, 1.9, 0, b, 0.02); }
    mill.userData.b = blades;
    slopeTex = canvasTex(64, 64, (g, w, h) => { g.strokeStyle = 'rgba(255,255,255,.85)'; g.lineWidth = 7; g.lineCap = 'round'; for (const y of [14, 40]) { g.beginPath(); g.moveTo(14, y + 12); g.lineTo(32, y); g.lineTo(50, y + 12); g.stroke(); } });
    slopeTex.wrapT = 1000; // RepeatWrapping
    course = new T.Group(); G.scene.add(course);
    ball = new T.Group(); G.scene.add(ball); sp(BR, 0xffffff, 0, 0, 0, ball, { roughness: 0.3, emissive: 0x333333 }, 20);
    ballShadow = blobShadow(G.scene, 0.34, 0.35, 0.012);
    ring = tor(0.55, 0.05, 0xffd23f, 0, 0.03, 0, G.scene, { basic: 1, transparent: true, opacity: 0.8 }); ring.rotation.x = Math.PI / 2;
    vel = new T.Vector3();
    golfer = buildPlayer({ head: '#f2b38a', torso: '#ff7a1a', larm: '#f2b38a', rarm: '#f2b38a', lleg: '#2f3b66', rleg: '#2f3b66' }); golfer.scale.setScalar(0.27); G.scene.add(golfer);
    const capG = new T.Group(); capG.position.y = 1.25; golfer.userData.limbs.head.add(capG); cy(0.66, 0.66, 0.25, 0x21d4c4, 0, 0, 0, capG, 20); rb(1.1, 0.12, 0.7, 0x21d4c4, 0, -0.08, 0.7, capG, 0.05);
    putter = new T.Group(); putter.position.set(0, 3.2, 1.3); golfer.add(putter); cy(0.09, 0.09, 3.2, 0xcfd6e6, 0, -1.6, 0, putter, 8, { metalness: 0.7, roughness: 0.3 }); rb(0.9, 0.35, 0.35, 0x2b2f3a, 0, -3.2, 0, putter, 0.1, { metalness: 0.6 }); rb(0.3, 0.7, 0.3, 0x15151c, 0, 0, 0, putter, 0.1);
    aimGrp = new T.Group(); G.scene.add(aimGrp); aimDots = [];
    for (let i = 0; i < 9; i++) aimDots.push(sp(0.09, 0xffffff, 0, 0.12, 0, aimGrp, { basic: 1, transparent: true, opacity: 0.9 }, 8));
    const head = cn(0.22, 0.4, 0xffd23f, 0, 0.12, 0, aimGrp, 8, { basic: 1 }); head.rotation.x = Math.PI / 2; aimDots.push(head);
    hudEl = ui('', { top: '62px', left: 0, right: 0, textAlign: 'center', fontSize: '16px', display: 'none' });
    drag(G, {
      down(x, y) { if (moving || transition > 0) return; dragging = { x, y }; kbAim = false; },
      move(x, y) { if (!dragging) return; const a = rayY(G, dragging.x, dragging.y, 0, new T.Vector3()), b = rayY(G, x, y, 0, new T.Vector3()); if (!a || !b) return;
        const dx = a.x - b.x, dz = a.z - b.z, px = Math.hypot(x - dragging.x, y - dragging.y); if (px > 8) { aimAng = Math.atan2(dz, dx); aimPow = clamp(px / (Math.min(innerWidth, innerHeight) * 0.42), 0, 1); placeGolfer(); } },
      up(x, y) { if (!dragging) return; const px = Math.hypot(x - dragging.x, y - dragging.y); dragging = null; if (px > 14) shoot(aimPow); },
    });
    G0p = G;
    powEl = ui('<div style="font-size:11px;letter-spacing:1px;margin-bottom:4px">POWER</div><div style="width:160px;height:14px;border-radius:8px;background:rgba(0,0,0,.45);border:2px solid rgba(255,255,255,.6);overflow:hidden"><i style="display:block;height:100%;width:50%;background:linear-gradient(90deg,#3fd65a,#ffd23f,#ff4f5e)"></i></div>', { bottom: '64px', left: '50%', transform: 'translateX(-50%)', textAlign: 'center', display: 'none' });
    addEventListener('keydown', e => { if (e.code === 'Enter' && !e.repeat && G.state === 'play') { e.stopImmediatePropagation(); e.preventDefault(); kbAim = true; shoot(aimPow); } }, true);
    G.onPress(k => { if (k === 'act') { if (!moving && transition <= 0) { charging = true; chargeT = 0; pow0 = aimPow; } } kbAim = true; });
    total = 0; results = []; buildHole(G, 0, true);
  },
  start(G) { if (location.hash.startsWith('#test')) window.__t = { jump: i => buildHole(G, i), aim: () => { aimAng = Math.atan2(cupPos.z - ball.position.z, cupPos.x - ball.position.x); }, warp: () => { if (transition > 0) return; strokes++; sink(window.__vr); } };
    total = 0; results = []; transition = 0; fxClear(); ball.visible = true; hudEl.style.display = 'block'; buildHole(G, 0); G.setScore(0); },
  idle(G, dt, t) { fxStep(dt); mill.userData.b.rotation.z += dt * 0.8; if (G.state !== 'play') { aimGrp.visible = false; ring.visible = false; } if (G.state === 'over') hudEl.style.display = 'none'; if (powEl && G.state !== 'play' && G.state !== 'pause') powEl.style.display = 'none'; },
  update(G, dt, t) {
    fxStep(dt); mill.userData.b.rotation.z += dt * 0.8;
    for (const s of spinners) { s.a += s.w * dt; s.arms.rotation.y = s.a; }
    for (const m of movers) { const nx = lerp(m.x0, m.x1, 0.5 + 0.5 * Math.sin(t * m.sp * 2 + m.ph)); m.vx = (nx - m.x) / Math.max(dt, 1e-4); m.x = nx; m.m.position.x = nx; }
    for (const b of bumpers) { b.hit = Math.max(0, b.hit - dt * 4); b.g.scale.setScalar(1 + b.hit * 0.25); }
    for (const w of waterMeshes) w.position.y = (w.geometry.type === 'CylinderGeometry' ? -0.05 : -0.12) + Math.sin(t * 2 + w.position.x) * 0.015;
    if (flag) flag.userData.f.rotation.y = Math.sin(t * 3) * 0.35;
    const asp = G.held('dash') ? 0.35 : 1.6; if (G.held('left')) aimAng -= dt * asp, kbAim = true, placeGolfer(); if (G.held('right')) aimAng += dt * asp, kbAim = true, placeGolfer();
    if (charging) { chargeT += dt; if (chargeT > 0.2) { const ph = ((chargeT - 0.2) * 0.8) % 2; aimPow = clamp(0.05 + 0.95 * (ph < 1 ? ph : 2 - ph), 0.05, 1); } if (!G.held('act')) { charging = false; if (chargeT <= 0.2) aimPow = pow0; shoot(aimPow); } }
    if (star && !starGot) { star.rotation.y += dt * 3; star.position.y = 0.55 + Math.sin(t * 4) * 0.1; if (moving && Math.hypot(ball.position.x - star.position.x, ball.position.z - star.position.z) < 0.6) { starGot = true; star.visible = false; G.fx.sfx('power'); G.fx.pop('LUCKY STAR!', star.position.x, 1.2, star.position.z, '#ffe066'); burst(G, star.position.x, 0.6, star.position.z, 0xffe066, 16, 4, 0.12, 0.7); } }
    powEl.style.display = (kbAim || dragging || charging) && !moving && transition <= 0 ? 'block' : 'none'; powEl.querySelector('i').style.width = Math.round(aimPow * 100) + '%';
    if (G.held('up')) aimPow = clamp(aimPow + dt * 0.7, 0.05, 1), kbAim = true; if (G.held('down')) aimPow = clamp(aimPow - dt * 0.7, 0.05, 1), kbAim = true;
    // putter swing
    if (swing > 0) { swing = Math.max(0, swing - dt * 2.5); }
    const L = golfer.userData.limbs, sw = moving ? -Math.sin((1 - swing) * Math.PI) * 0.0 + (swing > 0 ? -0.6 * swing : 0) : (dragging || kbAim ? 0.55 * aimPow : 0);
    putter.rotation.set(-0.42, 0, sw); L.larm.rotation.set(-0.55, 0, sw * 0.9 + 0.25); L.rarm.rotation.set(-0.55, 0, sw * 0.9 - 0.25); L.torso.rotation.x = 0.25;
    if (transition > 0) { if (performance.now() >= transEnd) { transition = 0; if (hole >= 8) { hudEl.style.display = 'none'; return G.over(total, 'Course complete! (' + (total - HOLES.reduce((a, h) => a + h.par, 0) >= 0 ? '+' : '') + (total - HOLES.reduce((a, h) => a + h.par, 0)) + ')'); } ball.visible = true; buildHole(G, hole + 1); } }
    if (moving) {
      const n = Math.ceil(Math.hypot(vel.x, vel.z) * dt / 0.1) + 1; for (let i = 0; i < n && moving; i++) {
        physStep(G, dt / n);
        const p = ball.position, [r, c] = cellAt(p.x, p.z);
        if (ch(r, c) === '~' && Math.abs(p.x - cellX(c)) < C * 0.45 && Math.abs(p.z - cellZ(r)) < C * 0.45) { burst(G, p.x, 0.1, p.z, 0x8fd3ff, 16, 4, 0.12, 0.7); G.fx.sfx('hurt'); toast('Splash! +1', '#8fd3ff'); strokes++; p.copy(lastPos); p.y = BR; vel.set(0, 0, 0); moving = false; placeGolfer(); hud(); break; }
        const cd = Math.hypot(p.x - cupPos.x, p.z - cupPos.z), s = Math.hypot(vel.x, vel.z);
        if (cd < CUP - 0.12 && s < 5.5) { sink(G); break; }
        if (s < 0.06 && !SLOPE[ch(r, c)]) { vel.set(0, 0, 0); moving = false; if (strokes >= 8) { toast('Picked up (max 8)', '#ffb07a'); strokes = 8; sink(G); } else placeGolfer(); hud(); }
      }
      const s = Math.hypot(vel.x, vel.z); ball.rotation.x += vel.z * dt / BR; ball.rotation.z -= vel.x * dt / BR; ball.position.y = BR; void s;
    }
    ballShadow.position.set(ball.position.x + 0.06, 0.012, ball.position.z + 0.06); ballShadow.visible = ball.visible;
    const ready = !moving && transition <= 0 && ball.visible;
    ring.visible = ready; ring.position.set(ball.position.x, 0.03, ball.position.z); ring.scale.setScalar(1 + Math.sin(t * 5) * 0.12);
    aimGrp.visible = ready && (dragging || kbAim);
    if (aimGrp.visible) { const dx = Math.cos(aimAng), dz = Math.sin(aimAng), len = 0.8 + aimPow * 5, col = new T.Color().setHSL(0.33 - aimPow * 0.33, 1, 0.55);
      aimDots.forEach((d, i) => { const k = (i + 1) / aimDots.length; d.position.set(ball.position.x + dx * len * k, 0.12, ball.position.z + dz * len * k); if (i < aimDots.length - 1) d.material.color.copy(col); });
      aimDots[aimDots.length - 1].rotation.set(Math.PI / 2, Math.atan2(dx, dz), 0, 'YXZ'); }
    window.__dbg = { hole, strokes, total, moving, x: +ball.position.x.toFixed(2), z: +ball.position.z.toFixed(2) };
  },
});
