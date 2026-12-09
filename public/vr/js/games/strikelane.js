// Strike Lane — 10-frame bowling: line up, swipe to roll (curve the swipe for hook), real pin scatter and standard scoring.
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

const LW = 1.05, PINZ = -18, BR = 0.22, PR = 0.12, PIT = -20.6;
const SPOTS = []; for (let k = 0; k < 4; k++) for (let i = 0; i <= k; i++) SPOTS.push([(i - k / 2) * 0.6, PINZ - k * 0.52]);
let kbAng = 0, strikeRun = 0, G2, ball, ballSpin, pins, phase, B, rolls, frame, rif, standing, rollT, pitT, hudEl, boardEl, meterEl, path, aimArrow, kbPow, kbDir, kbSpin, firstDown, camZ;
function mkPin(G) {
  const g = new T.Group(), w = mat(0xfaf7f0, { roughness: 0.25 }), r = mat(0xe0263a, { roughness: 0.3 });
  const body = sp(0.12, w, 0, 0.17, 0, g, null, 14); body.scale.set(1, 1.45, 1);
  cy(0.05, 0.085, 0.16, w, 0, 0.36, 0, g, 12); sp(0.065, w, 0, 0.47, 0, g, null, 12).scale.set(1, 1.15, 1);
  tor(0.058, 0.014, r, 0, 0.38, 0, g).rotation.x = Math.PI / 2; tor(0.062, 0.012, r, 0, 0.415, 0, g).rotation.x = Math.PI / 2;
  cy(0.075, 0.09, 0.04, w, 0, 0.02, 0, g, 12);
  G.scene.add(g); return g;
}
function resetPins(all) {
  pins.forEach((p, i) => { if (all) p.up = true; Object.assign(p, { x: SPOTS[i][0], z: SPOTS[i][1], vx: 0, vz: 0, tilt: 0, fall: false, gone: !p.up, dx: 0, dz: 1, moved: false });
    p.m.visible = p.up; p.m.position.set(p.x, 0, p.z); p.m.quaternion.identity(); p.m.scale.setScalar(1); });
}
function newRoll() {
  phase = 'aim'; B = { x: B ? B.x : 0, z: 0, vx: 0, vz: 0, spin: 0, gutter: false, y: BR }; rollT = 0; pitT = 0;
  ball.position.set(B.x, BR, 0); ball.visible = true; kbPow = 0; kbSpin = 0; meter();
}
function throwBall(angle, speed, spin) {
  if (phase !== 'aim') return; phase = 'roll'; B.vz = -speed * Math.cos(angle); B.vx = speed * Math.sin(angle); B.spin = clamp(spin, -1, 1); aimArrow.visible = false; meter();
}
function frameStarts(r) { const s = []; let i = 0; for (let f = 0; f < 10 && i < r.length; f++) { s.push(i); if (f < 9) i += r[i] === 10 ? 1 : 2; } return s; }
function fixRest(out, r) { // fill marks for frames after an unresolved total
  const s = frameStarts(r); out.length = 0; let tot = 0, ok = true;
  for (let f = 0; f < 10; f++) { const i = s[f]; if (i == null) { out.push([[], null]); continue; }
    const a = r[i], b = r[i + 1], c = r[i + 2], m = [];
    if (f < 9) { if (a === 10) { m.push('', 'X'); if (ok && b != null && c != null) tot += 10 + b + c; else ok = false; }
      else { m.push(a || '-', b == null ? '' : a + b === 10 ? '/' : b || '-'); if (ok && b != null && (a + b < 10 || c != null)) tot += a + b + (a + b === 10 ? c : 0); else ok = false; } }
    else { m.push(a === 10 ? 'X' : a || '-'); if (b != null) m.push(a === 10 ? (b === 10 ? 'X' : b || '-') : a + b === 10 ? '/' : b || '-'); if (c != null) m.push((a === 10 && b !== 10) ? (b + c === 10 ? '/' : c || '-') : c === 10 ? 'X' : c || '-');
      if (ok && b != null && (a + b < 10 || c != null)) tot += a + b + (c || 0); else ok = false; }
    out.push([m, ok ? tot : null]); }
  return out;
}
function totalScore() { const fm = fixRest([], rolls); let t = 0; for (const [, v] of fm) if (v != null) t = v; return t; }
function board() {
  const fm = fixRest([], rolls); let h = '<div style="display:flex;gap:2px;justify-content:center">';
  fm.forEach(([m, v], f) => { const cur = f === frame && phase !== 'done';
    h += `<div style="width:${f === 9 ? 46 : 33}px;background:${cur ? 'rgba(255,210,63,.95)' : 'rgba(20,27,51,.85)'};color:${cur ? '#1a1200' : '#eef2ff'};border-radius:6px;padding:2px 0;text-align:center;font-size:11px;line-height:1.25">
    <div style="opacity:.7;font-size:9px">${f + 1}</div><div style="font-size:12px;letter-spacing:1px;min-height:15px">${m.join(' ')}</div><div style="font-size:12px;min-height:15px">${v ?? ''}</div></div>`; });
  boardEl.innerHTML = h + '</div>';
}
function meter() {
  if (!meterEl) return; const show = phase === 'aim';
  meterEl.style.display = show ? 'block' : 'none';
  meterEl.innerHTML = `<div style="font-size:13px;opacity:.9">Swipe up to roll · curve the swipe to hook</div>
  <div style="font-size:12px;opacity:.75;margin-top:2px">Keys: ◀ ▶ move · Q E aim · ▲ ▼ spin · hold Space for power, release in the gold zone</div>
  <div style="position:relative;margin:6px auto 0;width:180px;height:10px;border-radius:6px;background:rgba(255,255,255,.18);overflow:hidden"><div style="position:absolute;left:78%;width:12%;top:0;bottom:0;background:rgba(255,210,63,.55)"></div><div style="position:relative;height:100%;width:${(kbPow * 100) | 0}%;background:linear-gradient(90deg,#3fd65a,#ffd23f,#ff4f4f)"></div></div>
  <div style="font-size:12px;margin-top:3px">Aim ${kbAng === 0 ? 'center' : (kbAng < 0 ? '◀ ' : '▶ ') + Math.round(Math.abs(kbAng) / 0.0175)}</div>
  <div style="font-size:12px;margin-top:3px">Spin ${kbSpin === 0 ? 'straight' : (kbSpin < 0 ? '◀ hook ' : 'hook ▶ ') + Math.abs(Math.round(kbSpin * 3))}</div>`;
}
function settle(G) {
  const down = pins.filter(p => p.up && (p.fall || p.moved)).length;
  pins.forEach(p => { if (p.fall || p.moved) p.up = false; });
  const left = pins.filter(p => p.up).length;
  rolls.push(down); let msg = '', col = '#ffffff', reset = false, next = false;
  if (frame < 9) {
    if (rif === 0 && down === 10) { msg = 'STRIKE!'; col = '#ffd23f'; next = true; strikeRun++; } else if (rif === 0) strikeRun = 0;
    else if (rif === 1) { next = true; if (left === 0) { msg = 'SPARE!'; col = '#7dff9a'; } else msg = down === 0 ? 'Gutter…' : down + ' pins'; }
    else msg = down === 0 ? (B.gutter ? 'Gutter ball' : 'Miss') : down + ' pins';
    if (next) { frame++; rif = 0; reset = true; } else rif = 1;
  } else {
    const t = rolls.slice(frameStarts(rolls)[9]); rif = t.length;
    if (left === 0) { msg = down === 10 ? 'STRIKE!' : 'SPARE!'; col = '#ffd23f'; reset = true; } else msg = down === 0 ? (B.gutter ? 'Gutter ball' : 'Miss') : down + ' pins';
    if ((t.length === 2 && t[0] + t[1] < 10) || t.length === 3) frame = 10;
  }
  if (down > 0 && msg) burst(G, 0, 0.6, PINZ - 0.6, col === '#ffd23f' ? 0xffd23f : 0xffffff, msg === 'STRIKE!' ? 26 : 10, 5, 0.12, 0.9);
  if (msg === 'STRIKE!') { G.fx.sfx('boom'); G.fx.shake(0.8); G.fx.flash('#ffd23f', 0.3); G.fx.buzz([30, 30, 30]); if (strikeRun >= 2) { G.fx.combo(strikeRun); if (strikeRun === 3) msg = 'TURKEY!'; } }
  else if (msg === 'SPARE!') { G.fx.sfx('power'); G.fx.flash('#7dff9a', 0.2); } else if (down > 0) G.fx.sfx('hit'); else G.fx.sfx('lose');
  toast(msg, col); board();
  const tot = totalScore(); G.setScore(tot);
  phase = 'sweep'; rollT = 0; B.reset = reset;
  if (frame >= 10) { phase = 'done'; setTimeout(() => { if (G.state === 'play') G.over(totalScore(), totalScore() === 300 ? 'PERFECT GAME!' : 'Game complete'); }, 1300); board(); }
}
function lane(G) {
  const wood = canvasTex(256, 1024, (g, w, h) => {
    for (let i = 0; i < 16; i++) { g.fillStyle = `hsl(${32 + (i % 3) * 3},${55 + (i % 2) * 8}%,${62 + ((i * 7) % 5) * 2}%)`; g.fillRect(i * 16, 0, 16, h); g.fillStyle = 'rgba(80,40,10,.25)'; g.fillRect(i * 16, 0, 1, h); }
    g.fillStyle = 'rgba(120,60,20,.25)'; for (let y = 0; y < h; y += 128) g.fillRect(0, y, w, 2);
    g.fillStyle = '#3a2a6a'; for (let i = 0; i < 7; i++) { const x = 24 + i * 34, y = 640 - Math.abs(i - 3) * 30; g.beginPath(); g.moveTo(x, y - 22); g.lineTo(x - 8, y); g.lineTo(x + 8, y); g.fill(); }
    for (let i = 0; i < 9; i++) { g.beginPath(); g.arc(20 + i * 27, 900, 4, 0, 7); g.fill(); }
  });
  const ln = new T.Mesh(new T.PlaneGeometry(LW * 2, 26), new T.MeshStandardMaterial({ map: wood, roughness: 0.25, metalness: 0.05 })); ln.rotation.x = -Math.PI / 2; ln.position.set(0, 0, -8); G.scene.add(ln);
  // pin deck + foul line
  bx(LW * 2, 0.02, 0.05, 0x1a1a22, 0, 0.005, -0.6, G.scene, { basic: 1 });
  for (const s of [-1, 1]) { bx(0.4, 0.06, 26, 0x2a2d38, s * (LW + 0.2), -0.12, -8, G.scene, { metalness: 0.4, roughness: 0.35 }); rb(0.3, 0.3, 26, 0x5a3a8a, s * (LW + 0.55), 0.05, -8, G.scene, 0.06);
    bx(0.05, 0.02, 26, 0xffd23f, s * (LW + 0.42), 0.21, -8, G.scene, { basic: 1 }); }
  bx(6, 0.1, 3, 0x111118, 0, -0.3, PIT - 1.2, G.scene); rb(5, 1.6, 0.3, 0x15151c, 0, 0.8, PIT - 2.2, G.scene, 0.1);
  const mask = rb(4.4, 1.4, 0.3, 0x3d2a7a, 0, 2.2, PIT - 0.7, G.scene, 0.12);
  const lt = label('STRIKE LANE', { fs: 60, color: '#ffd23f', bg: null, h: 0.6 }); lt.position.set(0, 2.25, PIT - 0.5); G.scene.add(lt);
  for (const s of [-1, 1]) for (const k of [1, 2]) { // neighbouring lanes (decor)
    const x = s * k * 3.1; const l2 = ln.clone(); l2.position.x = x; G.scene.add(l2);
    for (let i = 0; i < 10; i++) { const p = mkPin(G); p.position.set(x + SPOTS[i][0], 0, SPOTS[i][1]); }
    rb(4.4, 1.4, 0.3, k === 1 ? 0x21607a : 0x7a2150, x, 2.2, PIT - 0.7, G.scene, 0.12); }
  M.ground(G.scene, 60, 60, 0x2a2340, { y: -0.35 });
  for (let i = -3; i <= 3; i++) { const l = cy(0.5, 0.5, 0.1, 0xfff2c0, i * 3.1, 4.2, -6, G.scene, 16, { emissive: 0xfff2c0, emissiveIntensity: 0.9 }); void l; cy(0.5, 0.5, 0.1, 0xfff2c0, i * 3.1, 4.2, -14, G.scene, 16, { emissive: 0xfff2c0, emissiveIntensity: 0.9 }); }
  bx(30, 0.3, 40, 0x1c1830, 0, 4.5, -8, G.scene);
  // back wall with neon stripes
  bx(30, 6, 0.4, 0x241d40, 0, 2.5, PIT - 3, G.scene); [0xff4f9a, 0x21d4c4, 0xffd23f].forEach((c, i) => bx(30, 0.12, 0.1, c, 0, 3.6 + i * 0.3, PIT - 2.75, G.scene, { basic: 1 }));
  // ball return + rack near the player
  const rk = new T.Group(); rk.position.set(-2.1, 0, 1.6); G.scene.add(rk); rb(0.7, 0.6, 1.4, 0x3d3a50, 0, 0.3, 0, rk, 0.15); [0x3d7bff, 0xff7a1a, 0x3fd65a].forEach((c, i) => sp(0.2, c, 0, 0.78, -0.45 + i * 0.45, rk, { roughness: 0.15, metalness: 0.2 }, 16));
}
game({
  id: 'strikelane', title: 'Strike Lane', sky: 0x1a1430, fov: 55, flatSky: true, shadows: false,
  keys: '[←] [→] move · [Q] [E] aim · [↑] [↓] spin · hold [Space] for power, release in the gold zone',
  howto: '10 frames of bowling. Release power in the gold zone for a PERFECT roll; three strikes in a row is a TURKEY! <b>Drag sideways</b> to line up, then <b>swipe up</b> to roll — faster = harder, curve your swipe to hook.<br>Keys: ◀ ▶ move, ▲ ▼ spin, hold Space for power.',
  init(G) {
    G.scene.fog = new T.Fog(0x1a1430, 18, 45);
    lane(G);
    pins = []; for (let i = 0; i < 10; i++) pins.push({ m: mkPin(G), up: true, i });
    ball = new T.Group(); G.scene.add(ball); ballSpin = new T.Group(); ball.add(ballSpin);
    sp(BR, 0x3d7bff, 0, 0, 0, ballSpin, { roughness: 0.12, metalness: 0.25, emissive: 0x0a1a50, emissiveIntensity: 0.4 }, 24);
    for (const [x, y] of [[-0.06, 0.12], [0.06, 0.12], [0, 0.02]]) { const h = cy(0.03, 0.03, 0.06, 0x0b0b12, x, y + 0.05, 0.19, ballSpin, 10); h.rotation.x = Math.PI / 2; }
    const swirl = tor(0.215, 0.012, 0x8fd3ff, 0, 0, 0, ballSpin, { emissive: 0x3d7bff, emissiveIntensity: 0.6 }); swirl.rotation.y = 0.6;
    ball.userData.sh = blobShadow(G.scene, 0.26, 0.4, 0.01);
    aimArrow = new T.Group(); G.scene.add(aimArrow); for (let i = 0; i < 8; i++) sp(0.035, 0xffd23f, 0, 0.02, -1 - i * 0.9, aimArrow, { basic: 1, transparent: true, opacity: 0.8 - i * 0.08 }, 8);
    boardEl = ui('', { top: '58px', left: 0, right: 0 }); meterEl = ui('', { bottom: '18px', left: 0, right: 0, textAlign: 'center', fontSize: '14px' });
    resetPins(true); B = null; newRoll(); phase = 'menu'; rolls = []; frame = 0; rif = 0; board();
    drag(G, {
      down(x, y) { if (phase !== 'aim') return; path = [[x, y, performance.now()]]; firstDown = { x: B.x, px: x }; },
      move(x, y) { if (!path) return; path.push([x, y, performance.now()]); if (path.length > 60) path.splice(1, 1);
        const dy = path[0][1] - y; if (dy < 25) { B.x = clamp(firstDown.x + (x - firstDown.px) / innerWidth * 3.2, -LW + BR + 0.02, LW - BR - 0.02); } },
      up(x, y) { if (!path) return; const p = path; path = null; const [x0, y0, t0] = p[0]; const dx = x - x0, dy = y0 - y;
        if (dy < 50) return; // just repositioning
        // use the last 120ms segment for speed, whole path for curvature
        const t1 = performance.now(); let k = p.length - 1; while (k > 0 && t1 - p[k][2] < 140) k--; const seg = Math.hypot(x - p[k][0], y - p[k][1]) / Math.max(30, t1 - p[k][2]);
        const L = Math.hypot(dx, dy); let dev = 0; for (const q of p) { const c = (dx * (q[1] - y0) - dy * (q[0] - x0) * -1); void c; const lat = ((q[0] - x0) * dy - (y0 - q[1]) * dx) / L; if (Math.abs(lat) > Math.abs(dev)) dev = lat; }
        const ang = clamp(Math.atan2(dx, dy) * 0.18, -0.07, 0.07), speed = clamp(8 + seg * 4.2, 9, 17.5), spin = clamp(-dev / (innerWidth * 0.12), -1, 1);
        throwBall(ang, speed, Math.abs(spin) < 0.15 ? 0 : spin); },
    });
    G.onPress(k => { if (phase !== 'aim') return; if (k === 'alt' || k === 'use') { kbAng = clamp(kbAng + (k === 'use' ? 0.0175 : -0.0175), -0.07, 0.07); G.fx.sfx('step'); meter(); } if (k === 'up') kbSpin = clamp(Math.round((kbSpin + 1 / 3) * 3) / 3, -1, 1); if (k === 'down') kbSpin = clamp(Math.round((kbSpin - 1 / 3) * 3) / 3, -1, 1); meter(); });
    G.onResize = () => {};
    window.__dbg = {};
  },
  start(G) { G2 = G; kbAng = 0; strikeRun = 0; rolls = []; frame = 0; rif = 0; fxClear(); resetPins(true); B = null; newRoll(); board(); G.setScore(0); camZ = 3.2; },
  idle(G, dt, t) { fxStep(dt); G.camera.position.set(Math.sin(t * 0.3) * 0.6, 1.6, 3.4); G.camera.lookAt(0, 0.3, -12); },
  update(G, dt, t) {
    fxStep(dt);
    if (phase === 'aim') {
      if (G.held('left')) B.x = Math.max(-LW + BR + 0.02, B.x - dt * 1.3); if (G.held('right')) B.x = Math.min(LW - BR - 0.02, B.x + dt * 1.3);
      if (G.held('act')) { kbDir = kbDir || 1; kbPow += kbDir * dt * 1.1; if (kbPow > 1) { kbPow = 1; kbDir = -1; } if (kbPow < 0) { kbPow = 0; kbDir = 1; } meter(); }
      else if (kbPow > 0) { const perfect = kbPow >= 0.78 && kbPow <= 0.9; if (perfect) { toast('PERFECT!', '#ffd23f', 700); G.fx.sfx('power'); } else G.fx.sfx('dash'); throwBall(kbAng, perfect ? 15.5 : 9 + kbPow * 8.5, -kbSpin); kbPow = 0; kbDir = 1; }
      ball.position.set(B.x, BR + Math.abs(Math.sin(t * 3)) * 0.01, 0); ballSpin.rotation.y = Math.sin(t * 1.5) * 0.4; aimArrow.visible = true; aimArrow.position.set(B.x, 0, 0); aimArrow.rotation.y = -kbAng * 1.0;
      aimArrow.children.forEach((d, i) => { d.position.x = (kbSpin ? -kbSpin : 0) * Math.pow(i / 7, 2) * 0.9 * (i > 2 ? 1 : 0); });
    }
    if (phase === 'roll') {
      rollT += dt; const n = 4, h = dt / n;
      for (let s = 0; s < n; s++) {
        if (!B.gutter) { if (B.z < -6) B.vx += B.spin * 1.7 * h; }
        B.x += B.vx * h; B.z += B.vz * h;
        if (!B.gutter && Math.abs(B.x) > LW - 0.02) { B.gutter = true; B.vx = 0; B.x = Math.sign(B.x) * (LW + 0.2); toast('Gutter!', '#ff8a8a', 700); }
        if (!B.gutter && B.z > PIT) for (const p of pins) { if (p.gone) continue; const dx = p.x - B.x, dz = p.z - B.z, d = Math.hypot(dx, dz), R = BR + (p.fall ? 0.2 : PR);
          if (d < R && d > 1e-4) { const nx = dx / d, nz = dz / d, rv = (B.vx - p.vx) * nx + (B.vz - p.vz) * nz; if (rv > 0) { const m1 = 7, m2 = 1.5, j = (1 + 0.85) * rv / (1 / m1 + 1 / m2);
            B.vx -= j / m1 * nx; B.vz -= j / m1 * nz; p.vx += j / m2 * nx; p.vz += j / m2 * nz; p.vx += rand(-0.6, 0.6); } p.x += nx * (R - d); p.z += nz * (R - d); } }
        for (let i = 0; i < 10; i++) { const p = pins[i]; if (p.gone) continue; for (let j = i + 1; j < 10; j++) { const q = pins[j]; if (q.gone) continue;
          const dx = q.x - p.x, dz = q.z - p.z, d = Math.hypot(dx, dz), R = (p.fall ? 0.17 : PR) + (q.fall ? 0.17 : PR); if (d < R && d > 1e-4) { const nx = dx / d, nz = dz / d, rv = (p.vx - q.vx) * nx + (p.vz - q.vz) * nz;
            if (rv > 0) { const j2 = (1 + 0.8) * rv / 2; p.vx -= j2 * nx; p.vz -= j2 * nz; q.vx += j2 * nx; q.vz += j2 * nz; } const o = (R - d) / 2; p.x -= nx * o; p.z -= nz * o; q.x += nx * o; q.z += nz * o; } } }
        for (const p of pins) { if (p.gone) continue; const s2 = Math.hypot(p.vx, p.vz); if (s2 > 0) { const ns = Math.max(0, s2 - 2.6 * h); p.vx *= ns / s2; p.vz *= ns / s2; }
          p.x += p.vx * h; p.z += p.vz * h; if (s2 > 0.55 && !p.fall) { p.fall = true; p.dx = p.vx / s2; p.dz = p.vz / s2; burst(G, p.x, 0.3, p.z, 0xffffff, 3, 2, 0.06, 0.3); }
          if (Math.hypot(p.x - SPOTS[p.i][0], p.z - SPOTS[p.i][1]) > 0.2) p.moved = true;
          if (Math.abs(p.x) > LW + 0.15 || p.z < PIT - 0.4) { p.fall = true; p.moved = true; } }
      }
      for (const p of pins) { if (p.gone) continue; if (p.fall) p.tilt = Math.min(Math.PI / 2, p.tilt + dt * 7); const ax = new T.Vector3(p.dz, 0, -p.dx).normalize();
        p.m.position.set(p.x, (Math.abs(p.x) > LW + 0.15 ? -0.15 : 0) + Math.sin(p.tilt) * 0.08, p.z); p.m.quaternion.setFromAxisAngle(ax, p.tilt); if (p.z < PIT - 0.4) p.m.visible = false; }
      if (B.z < PIT) { B.vz *= 0.9; ball.visible = B.z > PIT - 1.2; }
      ball.position.set(B.x, B.gutter ? BR - 0.12 : BR, B.z); ballSpin.rotation.x += B.vz * dt / BR; ballSpin.rotation.z -= B.vx * dt / BR;
      if (B.z < PINZ + 0.5) pitT += dt;
      const still = pins.every(p => p.gone || Math.hypot(p.vx, p.vz) < 0.05);
      if ((B.z < PIT - 1 && (still || pitT > 2.5)) || rollT > 7) settle(G);
    } else if (phase === 'sweep') {
      rollT += dt; pins.forEach(p => { if (!p.up && !p.gone) { p.m.position.y -= dt * 0.8; p.m.scale.setScalar(Math.max(0.01, 1 - rollT * 1.4)); } });
      if (rollT > 1.1) { if (B.reset) resetPins(true); else { pins.forEach(p => { if (!p.up) { p.gone = true; p.m.visible = false; } else { p.x = SPOTS[p.i][0]; p.z = SPOTS[p.i][1]; p.vx = p.vz = 0; p.tilt = 0; p.fall = false; p.moved = false; p.m.position.set(p.x, 0, p.z); p.m.quaternion.identity(); } }); }
        newRoll(); board(); }
    }
    ball.userData.sh.position.set(ball.position.x, 0.01, ball.position.z); ball.userData.sh.visible = ball.visible && !B.gutter;
    const tz = phase === 'roll' ? Math.max(-11, B.z + 3.2) : 3.2; camZ = lerp(camZ ?? 3.2, tz, Math.min(1, dt * 3));
    G.camera.position.set(phase === 'roll' ? B.x * 0.4 : B.x * 0.5, 1.5 + (3.2 - camZ) * 0.03, camZ); G.camera.lookAt(phase === 'roll' ? B.x * 0.3 : 0, 0.2, camZ - 12);
    window.__t = window.__t || {}; window.__t.last = () => { rolls = [10, 10, 10, 10, 10, 10, 10, 10, 10]; frame = 9; rif = 0; board(); }; window.__dbg = { phase, frame, rif, rolls: rolls.join(','), bz: +B.z.toFixed(1), standing: pins.filter(p => p.up).length };
  },
});
