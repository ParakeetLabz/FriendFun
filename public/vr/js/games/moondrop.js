// Moon Drop — pilot the lander down onto a glowing pad. Gentle and level wins; narrow pads pay more.
import { game, rand, pick } from '../vr.js?v=1';
import { M } from '../models.js?v=1';
// ---- local visual kit (inline per game) ----
const _geo = {}, _mat = {};
function mat(G, color, o) { const k = color + (o ? JSON.stringify(o) : ''); if (_mat[k]) return _mat[k]; const { basic, ...r } = o || {}; return (_mat[k] = basic ? new G.T.MeshBasicMaterial({ color, ...r }) : new G.T.MeshStandardMaterial({ color, roughness: 0.55, metalness: 0.05, ...r })); }
function rgeo(G, w, h, d, r, seg = 2) { const k = 'r' + [w, h, d, r, seg]; return _geo[k] || (_geo[k] = new G.T.RoundedBoxGeometry(w, h, d, seg, Math.min(r ?? 0.12, Math.min(w, h, d) / 2 - 0.005))); }
function pbox(G, w, h, d, color, x = 0, y = 0, z = 0, parent, mo) { const k = 'b' + [w, h, d]; const m = new G.T.Mesh(_geo[k] || (_geo[k] = new G.T.BoxGeometry(w, h, d)), mat(G, color, mo)); m.position.set(x, y, z); (parent || G.scene).add(m); return m; }
function rbox(G, w, h, d, color, x = 0, y = 0, z = 0, parent, r, mo) { const m = new G.T.Mesh(rgeo(G, w, h, d, r), mat(G, color, mo)); m.position.set(x, y, z); (parent || G.scene).add(m); return m; }
function skyDome(G, top, bot, mid) {
  const c = document.createElement('canvas'); c.width = 4; c.height = 256; const g = c.getContext('2d'); const gr = g.createLinearGradient(0, 0, 0, 256);
  gr.addColorStop(0, top); if (mid) gr.addColorStop(0.5, mid); gr.addColorStop(1, bot); g.fillStyle = gr; g.fillRect(0, 0, 4, 256);
  const tx = new G.T.CanvasTexture(c); tx.colorSpace = G.T.SRGBColorSpace;
  const m = new G.T.Mesh(new G.T.SphereGeometry(320, 24, 16), new G.T.MeshBasicMaterial({ map: tx, side: G.T.BackSide, fog: false, depthWrite: false })); G.scene.add(m); G.scene.background = null; return m;
}
function blob(G, r, parent, op = 0.35) { const m = new G.T.Mesh(_geo.blob || (_geo.blob = new G.T.CircleGeometry(1, 20)), mat(G, 0x000000, { basic: 1, transparent: true, opacity: op, depthWrite: false })); m.scale.setScalar(r); m.rotation.x = -Math.PI / 2; m.position.y = 0.02; (parent || G.scene).add(m); return m; }
const FX = [];
function burst(G, x, y, z, color, n = 10, sp = 4, size = 0.18, life = 0.6, grav = 6) {
  for (let i = 0; i < n; i++) { let p = FX.find(f => f.l <= 0); if (!p) { if (FX.length > 260) break; p = { m: new G.T.Mesh(_geo.fx || (_geo.fx = new G.T.BoxGeometry(1, 1, 1)), mat(G, 0xffffff, { basic: 1 })), l: 0 }; G.scene.add(p.m); FX.push(p); }
    p.m.material = mat(G, color, { basic: 1 }); p.m.visible = true; p.m.position.set(x, y, z); p.m.scale.setScalar(size * (0.6 + Math.random() * 0.8));
    const a = Math.random() * 6.283, b = Math.random() * 2 - 1, s = sp * (0.4 + Math.random() * 0.8), q = Math.sqrt(1 - b * b);
    p.v = [Math.cos(a) * q * s, Math.abs(b) * s + sp * 0.3, Math.sin(a) * q * s]; p.l = p.L = life * (0.6 + Math.random() * 0.6); p.g = grav; p.s0 = p.m.scale.x; }
}
function fxStep(dt) { for (const p of FX) { if (p.l <= 0) continue; p.l -= dt; if (p.l <= 0) { p.m.visible = false; continue; } p.v[1] -= p.g * dt; p.m.position.x += p.v[0] * dt; p.m.position.y += p.v[1] * dt; p.m.position.z += p.v[2] * dt; p.m.rotation.x += dt * 6; p.m.rotation.y += dt * 5; p.m.scale.setScalar(p.s0 * Math.max(0.05, p.l / p.L)); } }
function fxClear() { for (const p of FX) { p.l = 0; p.m.visible = false; } }
function eye(G, parent, x, y, z, s = 1, pc = 0x15122a) { const e = new G.T.Group(); e.position.set(x, y, z); parent.add(e); rbox(G, 0.26 * s, 0.3 * s, 0.1 * s, 0xffffff, 0, 0, 0, e, 0.04 * s); const p = rbox(G, 0.13 * s, 0.16 * s, 0.06 * s, pc, 0, -0.02 * s, 0.05 * s, e, 0.03 * s); rbox(G, 0.05 * s, 0.05 * s, 0.03 * s, 0xffffff, 0.03 * s, 0.03 * s, 0.085 * s, e, 0.01); e.userData.pupil = p; return e; }
function fitCam(G, hw, hd, tilt, lx = 0, ly = 0, lz = 0, m = 1.06) { const v = G.camera.fov * Math.PI / 360, hf = Math.atan(Math.tan(v) * G.aspect); const d = Math.max(hw / Math.tan(hf), hd / Math.tan(v)) * m; G.camera.position.set(lx, ly + d * Math.cos(tilt), lz + d * Math.sin(tilt)); G.camera.lookAt(lx, ly, lz); return d; }
function banner(css) { const b = document.createElement('div'); b.style.cssText = 'position:fixed;left:0;right:0;top:40%;text-align:center;font:900 34px system-ui;color:#ffd23f;text-shadow:0 3px 0 #7a3b00,0 0 18px #000;z-index:6;pointer-events:none;opacity:0;transition:opacity .2s;' + (css || ''); document.body.appendChild(b);
  return (t, secs) => { b.textContent = t; b.style.opacity = t ? 1 : 0; clearTimeout(b._t); if (secs) b._t = setTimeout(() => { b.style.opacity = 0; }, secs * 1000); }; }
function simHook(o) { let t = 0; window.__sim = (n, dt = 1 / 30, keys) => { const G = window.__vr; for (let i = 0; i < n && G.state === 'play'; i++) { t += dt; o.update(G, dt, t); } return { st: G.state, dbg: window.__dbg, score: G.scoreVal }; }; }
// ---- end kit ----
let G0, say, L, lander, flame, sideL, sideR, terr = null, pads = [], pts = [], W = 26, score, fuel, level, grav, state2, waitT, hudEl, camC = { x: 0, y: 14, d: 40 }, stars, padObjs = [], earth, dustT = 0;
const STEP = 2, FUEL0 = 1000; let cells = [];
function spawnCells(G) { const { T } = G; cells.forEach(c => G.scene.remove(c)); cells = []; for (let i = 0; i < 2; i++) { const x = rand(-W + 3, W - 3), g = new T.Group(); rbox(G, 0.55, 0.9, 0.55, 0x3fd65a, 0, 0, 0, g, 0.15, { emissive: 0x20ff60, emissiveIntensity: 0.7 }); rbox(G, 0.3, 0.15, 0.3, 0xe8ecf4, 0, 0.55, 0, g, 0.05);
  const ring = new T.Mesh(new T.TorusGeometry(0.75, 0.06, 6, 24), mat(G, 0x7dff9a, { basic: 1, transparent: true, opacity: 0.7 })); g.add(ring); g.userData.ring = ring; g.position.set(x, hAt(x) + rand(5, 10), 0.5); G.scene.add(g); cells.push(g); } }
function hAt(x) { const i = Math.max(0, Math.min(pts.length - 2, Math.floor((x + W) / STEP))); const a = pts[i], b = pts[i + 1]; const f = Math.max(0, Math.min(1, (x - a[0]) / (b[0] - a[0]))); return a[1] + (b[1] - a[1]) * f; }
function padAt(x) { return pads.find(p => x >= p.x0 && x <= p.x1); }
function buildTerrain(G) {
  const { T } = G; if (terr) { G.scene.remove(terr); terr.geometry.dispose(); } padObjs.forEach(o => G.scene.remove(o)); padObjs = [];
  const n = Math.round(W * 2 / STEP); pts = []; pads = [];
  const want = W < 20 ? [[3, 2], [2, 5]] : [[4, 2], [3, 3], [2, 5]]; const slots = [];
  const segs = want.map(() => 0); let tries = 0;
  while (slots.length < want.length && tries++ < 200) { const s = Math.floor(rand(2, n - 3)); if (slots.every(o => Math.abs(o - s) > 5)) slots.push(s); }
  let y = rand(4, 9);
  for (let i = 0; i <= n; i++) { y += rand(-3.2, 3.2) * (level > 2 ? 1.2 : 1); y = Math.max(1.5, Math.min(W < 20 ? 13 : 15, y)); pts.push([-W + i * STEP, y]); }
  slots.forEach((s, k) => { const [wd, mult] = want[k]; const yy = Math.max(2, Math.min(11, pts[s][1])); const x0 = pts[s][0]; const segN = Math.max(1, Math.round(wd / STEP)); for (let j = 0; j <= segN && s + j < pts.length; j++) pts[s + j][1] = yy; pads.push({ x0, x1: pts[Math.min(pts.length - 1, s + segN)][0], y: yy, mult }); });
  const pos = [], col = [], Z0 = 2.5, Z1 = -7; const c1 = new T.Color(0x9a98a8), c2 = new T.Color(0x6b6878), c3 = new T.Color(0x4a4858);
  const quad = (a, b, c, d, cc) => { pos.push(...a, ...b, ...c, ...a, ...c, ...d); for (let k = 0; k < 6; k++) col.push(cc.r, cc.g, cc.b); };
  for (let i = 0; i < pts.length - 1; i++) { const [xa, ya] = pts[i], [xb, yb] = pts[i + 1]; const shade = c1.clone().lerp(c2, Math.random() * 0.6);
    quad([xa, -30, Z0], [xb, -30, Z0], [xb, yb, Z0], [xa, ya, Z0], c3.clone().lerp(c2, 0.3));
    quad([xa, ya, Z0], [xb, yb, Z0], [xb, yb - 0.3, Z1], [xa, ya - 0.3, Z1], shade); }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new T.Float32BufferAttribute(col, 3)); g.computeVertexNormals();
  terr = new T.Mesh(g, new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, flatShading: true })); G.scene.add(terr);
  for (let i = 0; i < 14; i++) { const x = rand(-W, W); if (padAt(x)) continue; const cr = new T.Mesh(_geo.crat || (_geo.crat = new T.TorusGeometry(0.7, 0.18, 5, 12)), mat(G, 0x7a7888)); cr.rotation.x = Math.PI / 2; cr.position.set(x, hAt(x) - 0.1, rand(-4, 1)); cr.scale.setScalar(rand(0.6, 1.6)); G.scene.add(cr); padObjs.push(cr); }
  for (let i = 0; i < 10; i++) { const x = rand(-W, W); if (padAt(x) || padAt(x + 1) || padAt(x - 1)) continue; const r = M.rock({ r: rand(0.4, 0.9) }); r.position.set(x, hAt(x) - 0.1, rand(-5, 1.6)); G.scene.add(r); padObjs.push(r); }
  for (const p of pads) {
    const c = { 2: 0x21d4c4, 3: 0xffd23f, 5: 0xff4f9a }[p.mult]; const g2 = new T.Group(); G.scene.add(g2); padObjs.push(g2);
    rbox(G, p.x1 - p.x0, 0.3, 3, 0xd8dce8, (p.x0 + p.x1) / 2, p.y + 0.05, 0.5, g2, 0.08);
    rbox(G, p.x1 - p.x0 - 0.2, 0.08, 2.6, c, (p.x0 + p.x1) / 2, p.y + 0.22, 0.5, g2, 0.03, { emissive: c, emissiveIntensity: 0.8 });
    for (const x of [p.x0 + 0.15, p.x1 - 0.15]) { rbox(G, 0.15, 1.1, 0.15, 0xc0c8d8, x, p.y + 0.6, 1.8, g2, 0.04); const l = rbox(G, 0.3, 0.3, 0.3, c, x, p.y + 1.25, 1.8, g2, 0.08, { emissive: c, emissiveIntensity: 1 }); l.userData.blink = 1; }
    const cv = document.createElement('canvas'); cv.width = 128; cv.height = 64; const x = cv.getContext('2d'); x.font = '900 46px system-ui'; x.textAlign = 'center'; x.fillStyle = '#' + c.toString(16).padStart(6, '0'); x.strokeStyle = '#0a0a1a'; x.lineWidth = 8; x.strokeText('x' + p.mult, 64, 48); x.fillText('x' + p.mult, 64, 48);
    const sp = new T.Sprite(new T.SpriteMaterial({ map: new T.CanvasTexture(cv), transparent: true, depthTest: false })); sp.scale.set(2.4, 1.2, 1); sp.position.set((p.x0 + p.x1) / 2, p.y - 1.1, 2.6); g2.add(sp);
  }
}
function makeLander(G) {
  const { T } = G; const g = new T.Group(); G.scene.add(g); const body = new T.Group(); body.position.y = 1.15; g.add(body);
  rbox(G, 1.7, 0.9, 1.5, 0xe8b830, 0, 0, 0, body, 0.18, { metalness: 0.6, roughness: 0.35 });
  for (let i = 0; i < 6; i++) pbox(G, 0.3, 0.3, 0.02, pick([0xf5d040, 0xc89020, 0xffe070]), rand(-0.6, 0.6), rand(-0.3, 0.3), 0.76, body, { metalness: 0.7, roughness: 0.3 });
  rbox(G, 1.3, 0.75, 1.2, 0xe8ecf4, 0, 0.8, 0, body, 0.25);
  const win = new T.Mesh(new T.SphereGeometry(0.34, 14, 10), mat(G, 0x9fe3ff, { roughness: 0.05, metalness: 0.3, transparent: true, opacity: 0.7 })); win.position.set(0, 0.85, 0.5); win.scale.set(1, 0.9, 0.5); body.add(win);
  const pilot = new T.Group(); pilot.position.set(0, 0.8, 0.42); body.add(pilot); rbox(G, 0.36, 0.34, 0.2, 0xffffff, 0, 0, 0, pilot, 0.12); M.face(pilot, 0.0, 0.1, 0.22, { cheeks: true });
  const ant = rbox(G, 0.05, 0.6, 0.05, 0xc0c8d8, 0.4, 1.45, 0, body, 0.02); const dish = new T.Mesh(new T.ConeGeometry(0.22, 0.12, 10, 1, true), mat(G, 0xe8ecf4, { side: 2 })); dish.position.set(0.4, 1.78, 0); dish.rotation.x = Math.PI; body.add(dish);
  rbox(G, 0.12, 0.12, 0.12, 0xff4f6a, -0.45, 1.25, 0, body, 0.04, { emissive: 0xff2040, emissiveIntensity: 1 });
  for (const s of [-1, 1]) for (const z of [-0.5, 0.5]) { const leg = rbox(G, 0.09, 1.0, 0.09, 0xc0c8d8, s * 1.0, -0.65, z, body, 0.03); leg.rotation.z = s * 0.45; rbox(G, 0.42, 0.08, 0.32, 0x8890a0, s * 1.22, -1.12, z, body, 0.03); }
  const noz = new T.Mesh(new T.CylinderGeometry(0.22, 0.42, 0.45, 12), mat(G, 0x50586a, { metalness: 0.6 })); noz.position.y = -0.6; body.add(noz);
  flame = new T.Mesh(new T.ConeGeometry(0.36, 1.6, 10), mat(G, 0xffa040, { basic: 1, transparent: true, opacity: 0.85, blending: T.AdditiveBlending, depthWrite: false })); flame.rotation.x = Math.PI; flame.position.y = -1.6; body.add(flame);
  const sideFl = s => { const f = new T.Mesh(new T.ConeGeometry(0.12, 0.6, 8), mat(G, 0xc0f0ff, { basic: 1, transparent: true, opacity: 0.8, depthWrite: false })); f.rotation.z = s * Math.PI / 2; f.position.set(s * 1.1, 0.75, 0); body.add(f); f.visible = false; return f; };
  sideL = sideFl(1); sideR = sideFl(-1);
  return g;
}
function resetLander() { const s = Math.random() < 0.5 ? -1 : 1; L = { x: s * (W - 3), y: W < 20 ? 22 : 21, vx: -s * rand(1.5, 3), vy: 0, a: 0 }; state2 = 'fly'; lander.visible = true; }
function fitWhole(G) { const v = G.camera.fov * Math.PI / 360, hf = Math.atan(Math.tan(v) * G.aspect); const d = Math.max(13.5 / Math.tan(v), (W - 0.6) / Math.tan(hf)), hh = d * Math.tan(v); return { x: 0, y: Math.max(11, 26 - hh * 0.95), d }; }
function crash(G, why) {
  state2 = 'crash'; waitT = 2.2; lander.visible = false; fuel = Math.max(0, fuel - 200);
  burst(G, L.x, L.y + 1, 0.5, 0xffa040, 30, 9, 0.25, 1.1, 6); burst(G, L.x, L.y + 1, 0.5, 0xe8b830, 16, 7, 0.2, 1.0, 6); burst(G, L.x, L.y + 0.5, 0.5, 0x9a98a8, 18, 4, 0.3, 1.4, 1);
  say(why + (fuel > 0 ? '  −200 fuel' : ''), 2); G.fx.sfx('boom'); G.fx.shake(1.3); G.fx.flash('#ffa040', 0.35); G.fx.buzz([60, 40, 80]);
}
function land(G, p) {
  const soft = L.vy > -1.4 && Math.abs(L.vx) < 0.8; const pts2 = 50 * p.mult * (soft ? 2 : 1) * (1 + (level - 1) * 0.25) | 0; score += pts2;
  state2 = 'landed'; waitT = 2.4; fuel = Math.min(FUEL0, fuel + 120); burst(G, L.x, L.y, 0.5, 0xffffff, 16, 4, 0.15, 0.7, 2);
  say(`${soft ? 'PERFECT! ' : 'Landed! '}+${pts2}`, 2); G.fx.sfx(soft ? 'win' : 'coin'); G.fx.pop('+' + pts2, L.x, L.y + 3, 0.5, soft ? '#7dff9a' : '#ffd23f'); G.fx.burst(L.x, L.y + 0.4, 0.5, [0xffd23f, 0x21d4c4, 0xff4f9a], 22, { up: 4 }); if (soft) G.fx.combo(p.mult);
}
function hud(G) {
  const alt = Math.max(0, L.y - hAt(L.x)); const ok = v => v ? '#7dff9a' : '#ff8a8a';
  hudEl.innerHTML = `<b style="color:${ok(fuel > 200)}">FUEL ${Math.ceil(fuel)}</b><span>ALT ${alt.toFixed(1)}</span><span style="color:${ok(Math.abs(L.vx) < 1.6)}">→ ${L.vx.toFixed(1)}</span><span style="color:${ok(L.vy > -3)}">↓ ${(-L.vy).toFixed(1)}</span><span style="color:${ok(Math.abs(L.a) < 0.3)}">∠ ${Math.round(L.a * 57)}°</span>`;
  G.setScore(score, `${score} · L${level}`);
  window.__dbg = { st: state2, fuel: Math.ceil(fuel), level, x: +L.x.toFixed(1), y: +L.y.toFixed(1), vx: +L.vx.toFixed(2), vy: +L.vy.toFixed(2), a: +L.a.toFixed(2) };
}
const OPT = {
  id: 'moondrop', title: 'Moon Drop', sky: 0x05060f, shadows: false, fov: 50,
  keys: '[A] [D] / [←] [→] rotate · [W] / [↑] / [Space] thrust · [Shift] auto-level',
  howto: 'Hold Shift (keyboard) to auto-level the lander. Grab floating green fuel cells for +150 fuel.<br>Rotate with ◀ ▶ and fire the engine with ▲ / Space (or hold GO). Touch down on a glowing pad slowly and level — the speed readout turns green when it’s safe.<br>Narrow pads pay x3 and x5. Crashing costs fuel; out of fuel = game over.',
  padL: ['left', 'right'], padR: ['act'],
  init(G) {
    const { T } = G; G0 = G; say = banner();
    const sp = [], sc = []; for (let i = 0; i < 700; i++) { sp.push(rand(-120, 120), rand(-20, 90), rand(-80, -30)); const w = rand(0.6, 1); sc.push(w, w, rand(0.8, 1)); }
    const sg = new T.BufferGeometry(); sg.setAttribute('position', new T.Float32BufferAttribute(sp, 3)); stars = new T.Points(sg, new T.PointsMaterial({ color: 0xffffff, size: 0.35 })); G.scene.add(stars);
    const ec = document.createElement('canvas'); ec.width = 128; ec.height = 128; const ex = ec.getContext('2d'); ex.fillStyle = '#2a6ad0'; ex.fillRect(0, 0, 128, 128); ex.fillStyle = '#3fa050'; for (let i = 0; i < 14; i++) { ex.beginPath(); ex.ellipse(rand(0, 128), rand(20, 108), rand(6, 20), rand(4, 12), rand(0, 3), 0, 7); ex.fill(); } ex.fillStyle = 'rgba(255,255,255,0.7)'; for (let i = 0; i < 10; i++) { ex.beginPath(); ex.ellipse(rand(0, 128), rand(0, 128), rand(8, 24), rand(2, 5), 0, 0, 7); ex.fill(); }
    const et = new T.CanvasTexture(ec); et.colorSpace = T.SRGBColorSpace;
    earth = new T.Mesh(new T.SphereGeometry(5, 32, 20), new T.MeshStandardMaterial({ map: et, roughness: 0.8, emissive: 0x0a1a3a })); earth.position.set(-18, 36, -50); G.scene.add(earth);
    const glow = new T.Mesh(new T.SphereGeometry(5.6, 24, 16), new T.MeshBasicMaterial({ color: 0x6fb0ff, transparent: true, opacity: 0.15 })); earth.add(glow);
    lander = makeLander(G);
    hudEl = document.createElement('div'); hudEl.style.cssText = 'position:fixed;left:12px;top:64px;z-index:5;display:flex;flex-wrap:wrap;gap:4px 10px;max-width:calc(100% - 24px);font:800 13px system-ui;color:#e8ecff;background:rgba(10,14,30,.7);border:1px solid rgba(255,255,255,.12);border-radius:10px;padding:6px 10px;pointer-events:none'; document.body.appendChild(hudEl);
    G.onResize = () => { W = G.aspect < 0.8 ? 14 : 26; }; G.onResize();
    level = 1; score = 0; fuel = FUEL0; buildTerrain(G); resetLander(); camC = fitWhole(G); hud(G);
    window.__test = { S: () => ({ L, pads, hAt, state2 }), die() { fuel = 1; crash(G, 'Test'); } };
  },
  start(G) { fxClear(); score = 0; fuel = FUEL0; level = 1; grav = 1.6; G.onResize(); buildTerrain(G); spawnCells(G); resetLander(); camC = fitWhole(G); say('Land on a pad!', 1.5); },
  idle(G, dt, t) { fxStep(dt); earth.rotation.y += dt * 0.05; const c = fitWhole(G); G.camera.position.set(c.x, c.y, c.d); G.camera.lookAt(c.x, c.y, 0); lander.position.set(L.x, L.y + Math.sin(t) * 0.5, 0.5); flame.visible = false; },
  update(G, dt, t) {
    fxStep(dt); earth.rotation.y += dt * 0.05;
    for (const c of cells) { c.rotation.y += dt * 1.5; c.position.y += Math.sin(t * 2 + c.position.x) * dt * 0.4; c.userData.ring.rotation.x = t * 2; }
    if (stars) stars.material.size = 0.33 + Math.sin(t * 3) * 0.05;
    padObjs.forEach(o => o.children && o.children.forEach(m => { if (m.userData.blink) m.visible = Math.sin(t * 5) > -0.3; }));
    if (state2 === 'fly') {
      let r = (G.held('left') ? 1 : 0) - (G.held('right') ? 1 : 0); if (!r && G.held('dash') && Math.abs(L.a) > 0.01) { const d = -Math.sign(L.a) * Math.min(Math.abs(L.a), 2.4 * dt); L.a += d; } L.a = Math.max(-1.45, Math.min(1.45, L.a + r * 2.4 * dt));
      for (let i = cells.length - 1; i >= 0; i--) { const c = cells[i]; if (Math.hypot(c.position.x - L.x, c.position.y - (L.y + 1.2)) < 1.6) { fuel = Math.min(FUEL0, fuel + 150); G.fx.sfx('power'); G.fx.pop('+150 FUEL', c.position.x, c.position.y + 1, 0.5, '#7dff9a'); G.fx.burst(c.position.x, c.position.y, 0.5, 0x3fd65a, 16, { up: 2 }); G.scene.remove(c); cells.splice(i, 1); } }
      const th = (G.held('act') || G.held('up')) && fuel > 0;
      if (th) { fuel -= 38 * dt; L.vx += -Math.sin(L.a) * 4.3 * dt; L.vy += Math.cos(L.a) * 4.3 * dt; }
      if (r) fuel -= 3 * dt; fuel = Math.max(0, fuel);
      L.vy -= grav * dt; L.x += L.vx * dt; L.y += L.vy * dt;
      if (L.x < -W + 1) { L.x = -W + 1; L.vx = Math.abs(L.vx) * 0.3; } if (L.x > W - 1) { L.x = W - 1; L.vx = -Math.abs(L.vx) * 0.3; } if (L.y > 34) { L.y = 34; L.vy = Math.min(0, L.vy); }
      flame.visible = th; flame.scale.set(1, 0.7 + Math.random() * 0.5, 1); flame.material.color.setHex(Math.random() < 0.5 ? 0xffa040 : 0xffd060); sideL.visible = r < 0; sideR.visible = r > 0;
      const alt = L.y - hAt(L.x); dustT -= dt; if (th && alt < 5 && dustT <= 0) { dustT = 0.06; burst(G, L.x + rand(-1, 1), hAt(L.x) + 0.2, 0.8, 0xb0aec0, 2, 3, 0.25, 0.6, -0.3); }
      // contact: feet (rotated) and hull corners
      const ca = Math.cos(L.a), sa = Math.sin(L.a); const P = (px, py) => [L.x + px * ca - py * sa, L.y + px * sa + py * ca];
      const feet = [P(-1.25, 0), P(1.25, 0)], hull = [P(-0.85, 0.8), P(0.85, 0.8), P(-0.6, 2.4), P(0.6, 2.4), P(0, 0.4)];
      if (hull.some(([x, y]) => y < hAt(x))) crash(G, 'CRASH!');
      else if (feet.some(([x, y]) => y < hAt(x))) {
        const p1 = padAt(feet[0][0]), p2 = padAt(feet[1][0]);
        if (p1 && p1 === p2 && L.vy > -3 && Math.abs(L.vx) < 1.6 && Math.abs(L.a) < 0.3) { L.y = p1.y + 0.22; L.a = 0; land(G, p1); }
        else crash(G, !p1 || p1 !== p2 ? 'Missed the pad!' : (Math.abs(L.a) >= 0.3 ? 'Not level!' : 'Too fast!'));
        L.vx = L.vy = 0;
      }
    } else {
      flame.visible = sideL.visible = sideR.visible = false; waitT -= dt;
      if (waitT <= 0) {
        if (fuel <= 0) { hud(G); return G.over(score, state2 === 'landed' ? 'Out of fuel' : 'Out of fuel — crashed'); }
        if (state2 === 'landed') { level++; grav = Math.min(2.6, 1.6 + (level - 1) * 0.12); buildTerrain(G); spawnCells(G); say(`Level ${level}`, 1.2); }
        resetLander();
      }
    }
    lander.position.set(L.x, L.y, 0.5); lander.rotation.z = L.a;
    // camera: whole view high up, zoom near the ground
    const whole = fitWhole(G), alt = Math.max(0, L.y - hAt(L.x)); const z = state2 === 'fly' ? Math.max(0, Math.min(1, (10 - alt) / 6)) : (state2 === 'landed' ? 1 : 0);
    const v = G.camera.fov * Math.PI / 360, hf = Math.atan(Math.tan(v) * G.aspect); const near = { x: L.x, y: L.y + 1, d: Math.max(6 / Math.tan(v), 8 / Math.tan(hf)) };
    const tg = { x: whole.x + (near.x - whole.x) * z, y: whole.y + (near.y - whole.y) * z, d: whole.d + (near.d - whole.d) * z };
    const k = Math.min(1, dt * 2.5); camC.x += (tg.x - camC.x) * k; camC.y += (tg.y - camC.y) * k; camC.d += (tg.d - camC.d) * k;
    G.camera.position.set(camC.x, camC.y, camC.d); G.camera.lookAt(camC.x, camC.y, 0);
    hud(G);
  },
};
game(OPT); simHook(OPT);
