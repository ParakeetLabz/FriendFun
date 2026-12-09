// Puck Smash — air hockey, first to 7. Play vs a player online (side 0 runs the puck) or vs a Bot.
import { game as _game, T, rand, pick } from '../vr.js?v=1';
import { M } from '../models.js?v=1';
import { duelMenu } from '../duel.js?v=1';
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

const TW = 3, TL = 5, GW = 1.05, MR = 0.4, PR = 0.27, WIN = 7, MAXV = 15;
let smashT = 0, smashCd = 0, smashRing, puck, P, me, opp, meM, oppM, oppT, myV, oppV, you, them, serveT, mode = 'bot', armed = false, menu, D, oppName = 'Bot', sendT = 0, net1, ended, scoreEl, tagSp, glow, trail, shakeT, camBase, botT, lastHitT;
function table(G) {
  skyDome(G, [[0, '#120a2e'], [0.5, '#2a1660'], [1, '#4a2a8a']]);
  const fl = new T.Mesh(new T.PlaneGeometry(60, 60), mat(0x1a1438, { roughness: 0.9 })); fl.rotation.x = -Math.PI / 2; fl.position.y = -1.2; G.scene.add(fl);
  // body + legs
  rb(TW * 2 + 1.0, 1.0, TL * 2 + 1.0, 0x2b3350, 0, -0.55, 0, G.scene, 0.2, { metalness: 0.3 });
  for (const x of [-1, 1]) for (const z of [-1, 1]) rb(0.5, 0.8, 0.5, 0x15151c, x * (TW - 0.2), -1.0, z * (TL - 0.4), G.scene, 0.08);
  // surface with dots + markings
  const tex = canvasTex(256, 420, (g, w, h) => { const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#e9f3ff'); gr.addColorStop(0.5, '#ffffff'); gr.addColorStop(1, '#e9f3ff'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
    g.fillStyle = 'rgba(80,110,170,.25)'; for (let y = 8; y < h; y += 12) for (let x = 8 + (y / 12 % 2) * 6; x < w; x += 12) { g.beginPath(); g.arc(x, y, 1.2, 0, 7); g.fill(); }
    g.strokeStyle = '#ff3d6e'; g.lineWidth = 4; g.beginPath(); g.moveTo(0, h / 2); g.lineTo(w, h / 2); g.stroke(); g.beginPath(); g.arc(w / 2, h / 2, 40, 0, 7); g.stroke();
    g.strokeStyle = '#3d7bff'; g.lineWidth = 3; for (const y of [0, h]) { g.beginPath(); g.arc(w / 2, y, 52, 0, 7); g.stroke(); } g.fillStyle = '#ff3d6e'; g.beginPath(); g.arc(w / 2, h / 2, 6, 0, 7); g.fill(); });
  const s = new T.Mesh(new T.PlaneGeometry(TW * 2, TL * 2), new T.MeshStandardMaterial({ map: tex, roughness: 0.25, metalness: 0.05 })); s.rotation.x = -Math.PI / 2; s.position.y = 0.001; G.scene.add(s);
  // rails with goal gaps
  const railC = 0x21d4c4, rh = 0.32;
  for (const sx of [-1, 1]) rb(0.3, rh, TL * 2 + 0.6, railC, sx * (TW + 0.15), rh / 2, 0, G.scene, 0.1, { emissive: 0x0a4a44, emissiveIntensity: 0.6 });
  for (const sz of [-1, 1]) for (const sx of [-1, 1]) { const len = TW - GW; rb(len, rh, 0.3, railC, sx * (GW + len / 2), rh / 2, sz * (TL + 0.15), G.scene, 0.1, { emissive: 0x0a4a44, emissiveIntensity: 0.6 }); }
  for (const sz of [-1, 1]) { rb(GW * 2 + 0.2, 0.12, 0.5, 0x07070c, 0, -0.05, sz * (TL + 0.3), G.scene, 0.04); const gl = rb(GW * 2, 0.05, 0.08, sz > 0 ? 0x3d7bff : 0xff3d6e, 0, 0.03, sz * (TL + 0.02), G.scene, 0.02, { emissive: sz > 0 ? 0x3d7bff : 0xff3d6e, emissiveIntensity: 1.2 }); void gl; }
  // scoreboard + arcade cabinets + neon
  const sb = new T.Group(); sb.position.set(0, 1.6, -TL - 1.8); G.scene.add(sb); rb(5.2, 1.8, 0.4, 0x15151c, 0, 0, 0, sb, 0.15); rb(5.4, 0.12, 0.45, 0xff4f9a, 0, 0.95, 0, sb, 0.05, { emissive: 0xff4f9a, emissiveIntensity: 1 });
  scoreEl = { g: sb, sp: null };
  for (const x of [-7, -5, 5, 7]) { const c = new T.Group(); c.position.set(x, -1.2, -TL - 1); G.scene.add(c); rb(1.4, 2.6, 1.0, pick([0x3d7bff, 0xff7a1a, 0xb05cff, 0x3fd65a]), 0, 1.3, 0, c, 0.1); rb(1.1, 0.8, 0.05, 0x0a1030, 0, 2.0, 0.52, c, 0.04, { emissive: pick([0x21d4c4, 0xff4f9a, 0xffd23f]), emissiveIntensity: 0.7 }); rb(1.2, 0.2, 0.5, 0x15151c, 0, 1.3, 0.6, c, 0.05); }
  for (const x of [-9, 9]) { const n = cy(0.08, 0.08, 6, x < 0 ? 0x21d4c4 : 0xff4f9a, x, 1.6, -2, G.scene, 8, { emissive: x < 0 ? 0x21d4c4 : 0xff4f9a, emissiveIntensity: 1.5 }); void n; }
}
function mallet(color, ring) {
  const g = new T.Group(); cy(MR, MR * 1.05, 0.16, color, 0, 0.08, 0, g, 28, { roughness: 0.35 }); const r = tor(MR * 0.78, 0.05, ring, 0, 0.17, 0, g, { emissive: ring, emissiveIntensity: 0.8 }); r.rotation.x = Math.PI / 2;
  cy(MR * 0.42, MR * 0.5, 0.36, color, 0, 0.34, 0, g, 20, { roughness: 0.35 }); sp(MR * 0.45, ring, 0, 0.55, 0, g, { roughness: 0.3, emissive: ring, emissiveIntensity: 0.25 }, 16); return g;
}
function setBoard(G) { if (scoreEl.sp) scoreEl.g.remove(scoreEl.sp); const s = label(`${you}  :  ${them}`, { fs: 80, color: '#ffffff', bg: null, h: 1.2 }); s.position.set(0, -0.05, 0.25); scoreEl.g.add(s); scoreEl.sp = s; }
function setTag(txt) { if (tagSp) G_.scene.remove(tagSp); tagSp = label(txt.toUpperCase().slice(0, 14), { fs: 40, color: '#ff8fc2', h: 0.45 }); tagSp.position.set(0, 1.0, -TL - 0.6); G_.scene.add(tagSp); }
let G_;
function serve(toMe) { P.x = 0; P.z = toMe ? 1.6 : -1.6; P.vx = 0; P.vz = 0; P.live = true; trail.forEach(t => t.visible = false); }
function goal(G, mine) {
  P.live = false; if (mine) you++; else them++; setBoard(G); shakeT = 0.35; G.fx.sfx(mine ? 'power' : 'hurt'); G.fx.flash(mine ? '#3d7bff' : '#ff3d6e', 0.25); G.fx.buzz(60);
  burst(G, P.x, 0.3, P.z, mine ? 0x3d7bff : 0xff3d6e, 30, 6, 0.14, 0.8); toast(mine ? 'GOAL!' : (oppName + ' scores'), mine ? '#7fb0ff' : '#ff8a8a', 900); puck.visible = false;
  if (you >= WIN || them >= WIN) return endMatch(G);
  serveT = 1.1; P.toMe = !mine;
}
function endMatch(G) { if (ended) return; ended = true; const win = you > them; const sc = win ? 100 + (WIN - them) * 10 : you * 10;
  setTimeout(() => { if (G.state === 'play') G.over(sc, win ? `You beat ${oppName} ${you}–${them}!` : `${oppName} wins ${them}–${you}`); }, 800);
  if (mode === 'online') setTimeout(() => { try { menu._net && menu._net.close(); } catch { } }, 2600);
}
function collide(m, mv) { // mallet m {x,z} with velocity mv {x,z} vs puck
  const dx = P.x - m.x, dz = P.z - m.z, d = Math.hypot(dx, dz), R = MR + PR; if (d >= R || d < 1e-6) return false;
  const nx = dx / d, nz = dz / d; P.x = m.x + nx * R; P.z = m.z + nz * R;
  const rv = (P.vx - mv.x) * nx + (P.vz - mv.z) * nz; if (rv < 0) { P.vx -= 1.9 * rv * nx; P.vz -= 1.9 * rv * nz; }
  const sp = Math.hypot(P.vx, P.vz); if (sp > MAXV) { P.vx *= MAXV / sp; P.vz *= MAXV / sp; } return true;
}
function phys(G, dt) {
  const n = 6, h = dt / n;
  for (let i = 0; i < n; i++) {
    P.x += P.vx * h; P.z += P.vz * h; P.vx *= 1 - 0.18 * h; P.vz *= 1 - 0.18 * h;
    if (Math.abs(P.x) > TW - PR) { P.x = Math.sign(P.x) * (TW - PR); P.vx = -P.vx * 0.92; burst(G, P.x, 0.2, P.z, 0x21d4c4, 4, 2, 0.08, 0.3, 2); G.fx.sfx('tap'); }
    if (Math.abs(P.z) > TL - PR) { if (Math.abs(P.x) < GW - PR * 0.3) { if (Math.abs(P.z) > TL + 0.4) return goal(G, P.z < 0); } else { P.z = Math.sign(P.z) * (TL - PR); P.vz = -P.vz * 0.92; burst(G, P.x, 0.2, P.z, 0x21d4c4, 4, 2, 0.08, 0.3, 2); } }
    const hit1 = collide(meM, myV), hit2 = collide(oppM, oppV);
    if (hit1 && smashT > 0) { smashT = 0; P.vx *= 1.7; P.vz = Math.min(P.vz * 1.7, -6); burst(G, P.x, 0.2, P.z, 0xffd23f, 18, 6, 0.12, 0.5, 2); G.fx.sfx('boom'); G.fx.shake(0.6); G.fx.pop('SMASH!', P.x, 0.8, P.z, '#ffd23f'); }
    if ((hit1 || hit2) && performance.now() - lastHitT > 90) { lastHitT = performance.now(); burst(G, P.x, 0.2, P.z, 0xffffff, 6, 3, 0.08, 0.3, 2); G.fx.sfx('hit'); }
  }
}
function bot(dt) { // only in "vs Bot" mode
  const inHalf = P.z < 0.2, home = { x: clamp(P.x * 0.55, -1.2, 1.2), z: -TL + 0.9 };
  let tx = home.x, tz = home.z;
  if (P.live && inHalf && (P.vz < 2 || P.z < -2.5)) { botT += dt; tx = P.x + clamp(P.x * -0.15, -0.3, 0.3); tz = P.z - 0.55; if (P.z < oppM.z) { tx = P.x + (P.x > 0 ? -0.9 : 0.9); tz = -TL + 0.6; } }
  else if (P.live && P.vz < 0) { tx = clamp(P.x + P.vx * 0.25, -GW, GW); tz = -TL + 1.0; }
  const sp = 7.2 + Math.min(3, (you - them) * 0.5) + (P.live && inHalf ? 1.5 : 0); const dx = tx - oppM.x, dz = tz - oppM.z, d = Math.hypot(dx, dz), st = Math.min(d, sp * dt);
  const nx = d ? oppM.x + dx / d * st : oppM.x, nz = d ? oppM.z + dz / d * st : oppM.z; oppV.x = (nx - oppM.x) / dt; oppV.z = (nz - oppM.z) / dt; oppM.x = nx; oppM.z = clamp(nz, -TL + MR, -MR);
}
function netSend() {
  if (mode !== 'online' || !D) return;
  if (D.side === 0) D.send({ p: [+P.x.toFixed(2), +P.z.toFixed(2), +P.vx.toFixed(2), +P.vz.toFixed(2)], l: P.live ? 1 : 0, m: [+meM.x.toFixed(2), +meM.z.toFixed(2)], s: [you, them] });
  else D.send({ m: [+meM.x.toFixed(2), +meM.z.toFixed(2)] });
}
function onMsg(G, m) {
  if (m.m) { oppT.x = -m.m[0]; oppT.z = -m.m[1]; }
  if (D.side === 1 && m.p) { const was = P.live; P.live = !!m.l; net1 = { x: -m.p[0], z: -m.p[1], vx: -m.p[2], vz: -m.p[3], age: 0 }; if (!was && P.live) { P.x = net1.x; P.z = net1.z; puck.visible = true; trail.forEach(t => t.visible = false); }
    const ny = m.s[1], nt = m.s[0]; if (ny !== you || nt !== them) { const mine = ny > you; you = ny; them = nt; setBoard(G); shakeT = 0.35; burst(G, P.x, 0.3, P.z, mine ? 0x3d7bff : 0xff3d6e, 30, 6, 0.14, 0.8); toast(mine ? 'GOAL!' : oppName + ' scores', mine ? '#7fb0ff' : '#ff8a8a', 900); if (you >= WIN || them >= WIN) endMatch(G); } }
}
const OPT = {
  id: 'pucksmash', title: 'Puck Smash', sky: 0x1a1438, fov: 50, shadows: false,
  howto: '<b>Drag your blue mallet</b> (or use arrow keys / WASD) to smash the puck into the far goal. Stay in your half. First to <b>7</b> wins!<br>Press <b>Space / Shift</b> (or double-tap) to charge a <b>power smash</b> — your next hit flies 70% faster (4 s cooldown, vs Bot).<br>Play a real player online, or practise vs the Bot.',
  keys: '[WASD] / [Arrows] move mallet · [Space] / [Shift] power smash',
  init(G) {
    G_ = G; table(G);
    puck = new T.Group(); G.scene.add(puck); cy(PR, PR, 0.1, 0x15151c, 0, 0.05, 0, puck, 26, { roughness: 0.3 }); const pr = tor(PR * 0.75, 0.035, 0xffd23f, 0, 0.1, 0, puck, { emissive: 0xffd23f, emissiveIntensity: 1 }); pr.rotation.x = Math.PI / 2;
    glow = blobShadow(G.scene, PR * 1.4, 0.22, 0.004); trail = []; for (let i = 0; i < 8; i++) { const t = new T.Mesh(geo('ptr', () => new T.CircleGeometry(PR * 0.9, 16)), mat(0xffd23f, { basic: 1, transparent: true, opacity: 0.25 - i * 0.03, depthWrite: false })); t.rotation.x = -Math.PI / 2; t.position.y = 0.01; G.scene.add(t); trail.push(t); }
    me = mallet(0x3d7bff, 0x9fd0ff); opp = mallet(0xff3d6e, 0xffb0c8); G.scene.add(me, opp);
    meM = { x: 0, z: TL - 1 }; oppM = { x: 0, z: -TL + 1 }; oppT = { x: 0, z: -TL + 1 }; myV = { x: 0, z: 0 }; oppV = { x: 0, z: 0 }; P = { x: 0, z: 0, vx: 0, vz: 0, live: false, hist: [] };
    you = them = 0; setBoard(G); setTag('Bot'); lastHitT = 0; botT = 0;
    const target = { x: 0, z: TL - 1 }; P.tgt = target;
    smashRing = tor(MR * 1.25, 0.05, 0xffd23f, 0, 0.05, 0, me, { basic: 1, transparent: true, opacity: 0.9 }); smashRing.rotation.x = Math.PI / 2; smashRing.visible = false;
    const armSmash = () => { if (G.state === 'play' && mode !== 'online' && smashCd <= 0) { smashT = 1.2; smashCd = 4; G.fx.sfx('power'); } };
    G.onPress(k => { if (k === 'act' || k === 'dash') armSmash(); });
    let lastTap = 0; G.renderer.domElement.addEventListener('pointerdown', () => { const n = performance.now(); if (n - lastTap < 300) armSmash(); lastTap = n; });
    drag(G, { down(x, y) { const p = rayY(G, x, y, 0.1); if (p) { target.x = p.x; target.z = p.z; } }, move(x, y) { const p = rayY(G, x, y, 0.1); if (p) { target.x = p.x; target.z = p.z; } } });
    G.onResize = () => { const a = G.aspect, tf = Math.tan(25 * Math.PI / 180), H = Math.max(6.4 / tf, 3.9 / (tf * a)); G.camera.position.set(0, H * 0.94, H * 0.34); G.camera.lookAt(0, 0, 0.35); camBase = G.camera.position.clone(); }; G.onResize();
    const go = () => { armed = true; document.getElementById('go').click(); };
    menu = duelMenu({
      game: 'pucksmash', title: 'Puck Smash',
      onBot() { mode = 'bot'; D = null; oppName = 'Bot'; setTag('Bot'); go(); },
      onOnline(d) { mode = 'online'; D = d; oppName = d.opp || 'Player'; net1 = null; setTag(oppName); go(); },
      onMsg(d, m) { if (mode === 'online' && G.state === 'play' && D) onMsg(G, m); },
      onOppLeft() { if (mode !== 'online') return; D = null; if (G.state === 'play' && !ended) { ended = true; P.live = false; puck.visible = false; G.over(you * 10, 'Opponent left'); setTimeout(() => menu.show(), 2200); } },
    });
    window.__duel = { menu, st: () => ({ mode, side: D && D.side, you, them, px: +P.x.toFixed(2), pz: +P.z.toFixed(2), live: P.live, me: [+meM.x.toFixed(2), +meM.z.toFixed(2)], opp: [+oppM.x.toFixed(2), +oppM.z.toFixed(2)], state: G.state }) };
    window.__t = { S: () => ({ you, them, P: { x: P.x, z: P.z, vx: P.vx, vz: P.vz, live: P.live }, me: meM, opp: oppM }), aim: (x, z) => { target.x = x; target.z = z; }, nearWin: () => { you = WIN - 1; them = WIN - 2; setBoard(G); }, put: (x, z, vx, vz) => Object.assign(P, { x, z, vx, vz, live: true }) };
  },
  start(G) {
    if (!armed) { G.state = 'menu'; const ov = document.querySelector('.dl-ov'); if (ov && ov.classList.contains('hide')) menu.show(); return; }
    armed = false; ended = false; you = them = 0; setBoard(G); fxClear(); meM.x = 0; meM.z = TL - 1; P.tgt.x = 0; P.tgt.z = TL - 1; oppM.x = oppT.x = 0; oppM.z = oppT.z = -TL + 1; P.live = false; puck.visible = false; serveT = 1.2; P.toMe = Math.random() < 0.5; net1 = null; sendT = 0; smashT = 0; smashCd = 0;
    toast('First to 7!', '#ffffff', 1000); G.setScore(0);
  },
  idle(G, dt, t) { fxStep(dt); me.position.set(Math.sin(t * 0.9) * 1.5, 0, TL - 1.2); opp.position.set(Math.sin(t * 1.1 + 1) * 1.5, 0, -TL + 1.2); puck.position.set(Math.sin(t * 1.3) * 2.2, 0, Math.sin(t * 0.7) * 3.5); puck.visible = true; glow.position.set(puck.position.x, 0.004, puck.position.z); },
  update(G, dt, t) {
    fxStep(dt); smashT -= dt; smashCd -= dt; smashRing.visible = smashT > 0; if (smashT > 0) { smashRing.scale.setScalar(1 + Math.sin(t * 20) * 0.1); }
    const kx = (G.held('right') ? 1 : 0) - (G.held('left') ? 1 : 0), kz = (G.held('down') ? 1 : 0) - (G.held('up') ? 1 : 0); if (kx || kz) { P.tgt.x += kx * 9 * dt; P.tgt.z += kz * 9 * dt; }
    P.tgt.x = clamp(P.tgt.x, -TW + MR, TW - MR); P.tgt.z = clamp(P.tgt.z, MR, TL - MR);
    { const dx = P.tgt.x - meM.x, dz = P.tgt.z - meM.z, d = Math.hypot(dx, dz), st = Math.min(d, 26 * dt); const nx = d ? meM.x + dx / d * st : meM.x, nz = d ? meM.z + dz / d * st : meM.z; myV.x = (nx - meM.x) / dt; myV.z = (nz - meM.z) / dt; meM.x = nx; meM.z = nz; }
    if (mode === 'online') { sendT -= dt; if (sendT <= 0) { sendT = 0.05; netSend(); } const ox = oppM.x, oz = oppM.z, k = Math.min(1, dt * 16); oppM.x += (oppT.x - oppM.x) * k; oppM.z += (oppT.z - oppM.z) * k; oppV.x = (oppM.x - ox) / dt; oppV.z = (oppM.z - oz) / dt; }
    else bot(dt);
    if (mode === 'online' && D && D.side === 1) {
      if (net1) { net1.age += dt; const tx = net1.x + net1.vx * net1.age, tz = net1.z + net1.vz * net1.age, k = Math.min(1, dt * 12); if (Math.hypot(tx - P.x, tz - P.z) > 3) { P.x = tx; P.z = tz; } else { P.x += (tx - P.x) * k; P.z += (tz - P.z) * k; } P.vx = net1.vx; P.vz = net1.vz; P.x = clamp(P.x, -TW + PR, TW - PR); }
      puck.visible = P.live;
    } else {
      if (!P.live && !ended) { serveT -= dt; if (serveT <= 0) { serve(P.toMe); puck.visible = true; } }
      else if (P.live) phys(G, dt);
    }
    me.position.set(meM.x, 0, meM.z); opp.position.set(oppM.x, 0, oppM.z); me.rotation.y += myV.x * dt * 0.3;
    puck.position.set(P.x, 0, P.z); puck.rotation.y += Math.hypot(P.vx, P.vz) * dt * 0.6; glow.position.set(P.x, 0.004, P.z); glow.visible = puck.visible;
    P.hist.unshift([P.x, P.z]); P.hist.length = 9; trail.forEach((s, i) => { const h = P.hist[i + 1]; s.visible = !!h && P.live && Math.hypot(P.vx, P.vz) > 4; if (h) s.position.set(h[0], 0.01, h[1]); });
    if (shakeT > 0) { shakeT -= dt; G.camera.position.set(camBase.x + rand(-0.25, 0.25) * shakeT * 3, camBase.y, camBase.z + rand(-0.25, 0.25) * shakeT * 3); } else G.camera.position.copy(camBase);
    G.setScore(you, `${you} – ${them}`);
    window.__dbg = { mode, you, them, live: P.live, pz: +P.z.toFixed(2) };
  },
};
game(OPT);
