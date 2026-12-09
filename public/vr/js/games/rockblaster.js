// Rock Blaster — spin, thrust and blast drifting space rocks into smaller and smaller bits.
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
const RAD = [0, 0.95, 1.8, 3.0], PTS = [0, 100, 50, 20], SPD = [0, [7, 11], [4.5, 7.5], [2.5, 4.5]];
let pups = [], triT = 0, combo = 0, comboT = 0, G0, ship, flame, shield, S, rocks, shots, saucer, sauc, score, lives, wave, nextLife, cool, respawnT, waveT, say, HW = 20, HH = 12, rockGeos = {}, stars, sfxT = 0;
const ROCKC = [0x8b8fa3, 0x9a7f6a, 0x7f7397, 0x6f8a8a];
function rockGeo(G, size, v) {
  const k = size + '_' + v; if (rockGeos[k]) return rockGeos[k];
  const g = new G.T.IcosahedronGeometry(RAD[size], 1), p = g.attributes.position, ph = [rand(0, 6), rand(0, 6), rand(0, 6)];
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), l = Math.hypot(x, y, z), nx = x / l, ny = y / l, nz = z / l;
    const f = 1 + 0.22 * Math.sin(nx * 3.1 + ph[0]) * Math.cos(ny * 2.7 + ph[1]) + 0.14 * Math.sin(nz * 4.3 + ph[2] + nx * 2);
    p.setXYZ(i, x * f, y * f * 0.82, z * f); }
  g.computeVertexNormals(); return (rockGeos[k] = g);
}
function makeRock(G, size, x, z, vx, vz) {
  const g = new G.T.Group(), c = pick(ROCKC);
  const m = new G.T.Mesh(rockGeo(G, size, Math.floor(rand(0, 4))), mat(G, c, { flatShading: true, roughness: 0.9 })); g.add(m);
  const n = size + 1; for (let i = 0; i < n; i++) { const a = rand(0, 6.28), b = rand(-0.6, 0.9), r = RAD[size] * 0.92;
    const cr = new G.T.Mesh(_geo.cry || (_geo.cry = new G.T.OctahedronGeometry(0.35, 0)), mat(G, pick([0x7ff3ff, 0xff7ad9, 0xffd23f]), { emissive: 0x335566, emissiveIntensity: 0.9, flatShading: true }));
    cr.position.set(Math.cos(a) * r * Math.cos(b), Math.sin(b) * r, Math.sin(a) * r * Math.cos(b)); cr.scale.set(0.7, 1.4, 0.7).multiplyScalar(0.5 + size * 0.3); cr.lookAt(0, 0, 0); m.add(cr); }
  for (let i = 0; i < size; i++) { const a = rand(0, 6.28); const cv = pbox(G, RAD[size] * 0.35, 0.1, RAD[size] * 0.35, 0x55586a, Math.cos(a) * RAD[size] * 0.5, RAD[size] * 0.7, Math.sin(a) * RAD[size] * 0.5, m); cv.rotation.y = a; }
  G.scene.add(g); const r = { g, m, size, x, z, vx, vz, sx: rand(-1.5, 1.5), sy: rand(-1.5, 1.5) }; rocks.push(r); return r;
}
function makeShip(G) {
  const g = new G.T.Group(); G.scene.add(g);
  rbox(G, 0.9, 0.5, 2.2, 0xeef2ff, 0, 0, 0, g, 0.22); rbox(G, 0.5, 0.3, 0.9, 0xeef2ff, 0, 0, 1.25, g, 0.14);
  const ck = new G.T.Mesh(new G.T.SphereGeometry(0.36, 14, 10), mat(G, 0x6fd3ff, { roughness: 0.05, metalness: 0.3, emissive: 0x1a5070 })); ck.position.set(0, 0.28, 0.35); ck.scale.set(1, 0.8, 1.5); g.add(ck);
  for (const s of [-1, 1]) { const w = rbox(G, 1.4, 0.16, 1.1, 0x21d4c4, s * 0.95, -0.05, -0.35, g, 0.06); w.rotation.y = -s * 0.25; rbox(G, 0.22, 0.4, 0.6, 0xff4f9a, s * 1.55, 0.1, -0.6, g, 0.08);
    const en = new G.T.Mesh(new G.T.CylinderGeometry(0.2, 0.26, 0.5, 10), mat(G, 0x2a3566)); en.rotation.x = Math.PI / 2; en.position.set(s * 0.42, 0, -1.15); g.add(en);
    rbox(G, 0.26, 0.26, 0.08, 0xffa040, s * 0.42, 0, -1.42, g, 0.05, { emissive: 0xff7a1a, emissiveIntensity: 1 }); }
  rbox(G, 0.12, 0.06, 1.2, 0xff4f9a, 0, 0.27, -0.3, g, 0.02);
  flame = new G.T.Group(); g.add(flame);
  for (const s of [-1, 1]) { const f = new G.T.Mesh(_geo.fl || (_geo.fl = new G.T.ConeGeometry(0.2, 1.2, 8)), mat(G, 0xffb040, { basic: 1, transparent: true, opacity: 0.9, blending: G.T.AdditiveBlending, depthWrite: false })); f.rotation.x = -Math.PI / 2; f.position.set(s * 0.42, 0, -2.05); flame.add(f); }
  shield = new G.T.Mesh(new G.T.TorusGeometry(1.9, 0.08, 6, 32), mat(G, 0x7ff3ff, { basic: 1, transparent: true, opacity: 0.6 })); shield.rotation.x = Math.PI / 2; g.add(shield);
  return g;
}
function makeSaucer(G) {
  const g = new G.T.Group(); G.scene.add(g);
  const d = new G.T.Mesh(new G.T.CylinderGeometry(1.6, 1.1, 0.45, 20), mat(G, 0xb0b8cc, { metalness: 0.5, roughness: 0.3 })); g.add(d);
  const rim = new G.T.Mesh(new G.T.TorusGeometry(1.6, 0.12, 6, 24), mat(G, 0xff4f9a, { emissive: 0xff2a7a, emissiveIntensity: 0.6 })); rim.rotation.x = Math.PI / 2; g.add(rim);
  const pilot = new G.T.Group(); pilot.position.y = 0.2; g.add(pilot);
  const head = new G.T.Mesh(new G.T.SphereGeometry(0.42, 14, 10), mat(G, 0x7dff6a)); head.position.y = 0.3; pilot.add(head);
  for (const s of [-1, 1]) { const e = new G.T.Mesh(new G.T.SphereGeometry(0.14, 10, 8), mat(G, 0x111111)); e.scale.set(1, 1.4, 0.6); e.position.set(s * 0.17, 0.42, 0.33); pilot.add(e); const a = rbox(G, 0.05, 0.35, 0.05, 0x7dff6a, s * 0.18, 0.8, 0, pilot, 0.02); a.rotation.z = -s * 0.4; }
  const dome = new G.T.Mesh(new G.T.SphereGeometry(0.85, 16, 10, 0, 6.29, 0, 1.57), mat(G, 0xbfe9ff, { transparent: true, opacity: 0.35, roughness: 0.05 })); dome.position.y = 0.2; g.add(dome);
  const lights = []; for (let i = 0; i < 8; i++) { const a = i / 8 * 6.283; lights.push(pbox(G, 0.2, 0.15, 0.2, 0xffe066, Math.cos(a) * 1.3, -0.1, Math.sin(a) * 1.3, g, { emissive: 0xffd000, emissiveIntensity: 1 })); }
  g.visible = false; g.userData.lights = lights; return g;
}
const wrap = o => { const mx = HW + 1.5, mz = HH + 1.5; if (o.x > mx) o.x -= mx * 2; else if (o.x < -mx) o.x += mx * 2; if (o.z > mz) o.z -= mz * 2; else if (o.z < -mz) o.z += mz * 2; };
function shot(G, x, z, vx, vz, foe) {
  const m = new G.T.Mesh(_geo.sh || (_geo.sh = new G.T.SphereGeometry(0.26, 8, 6)), mat(G, foe ? 0xff4f6a : 0xfff27a, { basic: 1 }));
  const glow = new G.T.Mesh(_geo.sg || (_geo.sg = new G.T.SphereGeometry(0.55, 8, 6)), mat(G, foe ? 0xff2040 : 0xffc040, { basic: 1, transparent: true, opacity: 0.35, blending: G.T.AdditiveBlending, depthWrite: false })); m.add(glow);
  m.position.set(x, 0, z); G.scene.add(m); shots.push({ m, x, z, vx, vz, life: foe ? 1.6 : 0.95, foe });
}
function explode(G, x, z, c, n, sp) { burst(G, x, 0, z, c, n, sp, 0.3, 0.8, 0); burst(G, x, 0, z, 0xffd27a, Math.ceil(n / 2), sp * 1.3, 0.18, 0.4, 0); }
function splitRock(G, r) {
  G.scene.remove(r.g); rocks.splice(rocks.indexOf(r), 1); score += PTS[r.size]; explode(G, r.x, r.z, 0xaab0c0, 6 + r.size * 4, 4 + r.size);
  G.fx.sfx(r.size >= 3 ? 'boom' : 'hit'); if (r.size >= 3) G.fx.shake(0.35);
  if (G.state === 'play') { combo = comboT > 0 ? combo + 1 : 1; comboT = 1.2; if (combo >= 3) { G.fx.combo(combo); score += 10 * combo; } }
  if (r.size >= 2 && G.state === 'play' && Math.random() < (r.size === 3 ? 0.22 : 0.08) && pups.length < 2) {
    const m = new G.T.Mesh(_geo.pup || (_geo.pup = new G.T.OctahedronGeometry(0.8)), mat(G, 0xffd23f, { emissive: 0xff9a1a, emissiveIntensity: 0.8 })); m.position.set(r.x, 0, r.z); G.scene.add(m); pups.push({ x: r.x, z: r.z, m, life: 9 }); }
  if (r.size > 1) for (let i = 0; i < 2; i++) { const a = Math.atan2(r.vz, r.vx) + (i ? 1 : -1) * rand(0.4, 1.1), [lo, hi] = SPD[r.size - 1], s = rand(lo, hi) * (1 + wave * 0.04); makeRock(G, r.size - 1, r.x, r.z, Math.cos(a) * s, Math.sin(a) * s); }
}
function newWave(G) {
  wave++; const n = Math.min(10, 3 + wave);
  for (let i = 0; i < n; i++) { let x, z; do { x = rand(-HW, HW); z = rand(-HH, HH); } while (Math.hypot(x - S.x, z - S.z) < 9); const a = rand(0, 6.28), s = rand(...SPD[3]) * (1 + wave * 0.05); makeRock(G, 3, x, z, Math.cos(a) * s, Math.sin(a) * s); }
  say('WAVE ' + wave, 1.3);
}
function killShip(G) {
  explode(G, S.x, S.z, 0x21d4c4, 24, 7); explode(G, S.x, S.z, 0xffffff, 10, 4); ship.visible = false; S.dead = true; lives--; respawnT = 1.6; triT = 0; G.fx.sfx('boom'); G.fx.shake(1.2); G.fx.flash('#ff4f5e', 0.35); G.fx.buzz(160);
}
const OPT = {
  id: 'rockblaster', title: 'Rock Blaster', sky: 0x050713, shadows: false,
  howto: 'Smash every space rock! Big rocks split into smaller, faster ones.<br>◀ ▶ turn · ▲ thrust · GO / Space fire (hold) · ▼ / Shift warp (keyboard). Watch out for saucers!<br>Grab gold crystals for 8 s of triple shot; quick chains of hits build a combo bonus.',
  keys: '[←] [→] turn · [↑] thrust · [Space] fire (hold) · [↓] / [Shift] warp',
  padL: ['left', 'right'], padR: ['up', 'act'],
  init(G) {
    const { T } = G; G0 = G; say = banner();
    const c = document.createElement('canvas'); c.width = c.height = 1024; const x = c.getContext('2d');
    const gr = x.createLinearGradient(0, 0, 1024, 1024); gr.addColorStop(0, '#0a0620'); gr.addColorStop(0.5, '#060a1c'); gr.addColorStop(1, '#120a26'); x.fillStyle = gr; x.fillRect(0, 0, 1024, 1024);
    for (const [cx, cy, r, col] of [[260, 300, 340, 'rgba(120,60,200,0.35)'], [760, 680, 420, 'rgba(30,140,200,0.28)'], [640, 220, 220, 'rgba(255,80,150,0.18)'], [200, 820, 260, 'rgba(40,200,170,0.15)']]) { const rg = x.createRadialGradient(cx, cy, 0, cx, cy, r); rg.addColorStop(0, col); rg.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = rg; x.fillRect(0, 0, 1024, 1024); }
    for (let i = 0; i < 900; i++) { x.fillStyle = `rgba(255,255,255,${Math.random() * 0.8})`; const s = Math.random() < 0.05 ? 2.5 : 1.2; x.fillRect(Math.random() * 1024, Math.random() * 1024, s, s); }
    const tx = new T.CanvasTexture(c); tx.colorSpace = T.SRGBColorSpace;
    const bg = new T.Mesh(new T.PlaneGeometry(200, 200), new T.MeshBasicMaterial({ map: tx })); bg.rotation.x = -Math.PI / 2; bg.position.y = -30; G.scene.add(bg);
    const sp = []; for (let i = 0; i < 300; i++) sp.push(rand(-60, 60), rand(-20, -6), rand(-40, 40));
    const sg = new T.BufferGeometry(); sg.setAttribute('position', new T.Float32BufferAttribute(sp, 3));
    stars = new T.Points(sg, new T.PointsMaterial({ color: 0xcfe0ff, size: 0.25, transparent: true, opacity: 0.8 })); G.scene.add(stars);
    const planet = new T.Mesh(new T.SphereGeometry(9, 32, 20), new T.MeshStandardMaterial({ color: 0x5a3aa8, roughness: 0.8, emissive: 0x1a0a40 })); planet.position.set(-30, -14, -20); G.scene.add(planet);
    const ring = new T.Mesh(new T.RingGeometry(11, 15, 40), new T.MeshBasicMaterial({ color: 0xffb070, transparent: true, opacity: 0.35, side: T.DoubleSide })); ring.position.copy(planet.position); ring.rotation.x = -1.2; G.scene.add(ring);
    ship = makeShip(G); ship.scale.setScalar(1.25); saucer = makeSaucer(G); rocks = []; shots = [];
    S = { x: 0, z: 0, vx: 0, vz: 0, a: Math.PI, inv: 0, dead: false };
    G.onResize = () => { const D = 40; G.camera.position.set(0, D, 0.001); G.camera.lookAt(0, 0, 0); HH = D * Math.tan(G.camera.fov * Math.PI / 360); HW = HH * G.aspect; };
    G.onResize();
    G.onPress(k => { if ((k === 'down' || k === 'dash') && !S.dead) { G.fx.sfx('dash'); explode(G, S.x, S.z, 0x7ff3ff, 10, 4); S.x = rand(-HW * 0.8, HW * 0.8); S.z = rand(-HH * 0.8, HH * 0.8); S.vx = S.vz = 0; S.inv = Math.max(S.inv, 0.6); } });
    for (let i = 0; i < 5; i++) { const a = rand(0, 6.28); makeRock(G, pick([1, 2, 3]), rand(-HW, HW), rand(-HH, HH), Math.cos(a) * 2, Math.sin(a) * 2); }
    window.__test = { die() { lives = 1; S.inv = 0; if (!S.dead) killShip(G); }, S: () => ({ S, rocks: rocks.length }) };
  },
  start(G) {
    for (const r of rocks) G.scene.remove(r.g); for (const s of shots) G.scene.remove(s.m); for (const u of pups) G.scene.remove(u.m); rocks = []; shots = []; pups = []; triT = 0; combo = 0; comboT = 0; fxClear();
    score = 0; lives = 3; wave = 0; nextLife = 10000; cool = 0; respawnT = 0; waveT = 0; sauc = { on: false, t: rand(14, 20) }; saucer.visible = false;
    Object.assign(S, { x: 0, z: 0, vx: 0, vz: 0, a: Math.PI, inv: 2, dead: false }); ship.visible = true; newWave(G);
  },
  idle(G, dt, t) { fxStep(dt); for (const r of rocks) { r.x += r.vx * dt; r.z += r.vz * dt; wrap(r); r.g.position.set(r.x, 0, r.z); r.m.rotation.x += r.sx * dt; r.m.rotation.y += r.sy * dt; } ship.rotation.y = t * 0.6; ship.position.set(0, 2, 0); flame.visible = false; shield.visible = false; },
  update(G, dt, t) {
    fxStep(dt); stars.rotation.y += dt * 0.01; comboT -= dt;
    // ship
    if (!S.dead) {
      const turn = (G.held('left') ? 1 : 0) - (G.held('right') ? 1 : 0); S.a += turn * 4.2 * dt;
      const fx = Math.sin(S.a), fz = Math.cos(S.a), th = G.held('up');
      if (th) { S.vx += fx * 22 * dt; S.vz += fz * 22 * dt; sfxT -= dt; if (sfxT <= 0) { sfxT = 0.05; burst(G, S.x - fx * 2, 0, S.z - fz * 2, pick([0xffa040, 0xff5020, 0xffe080]), 1, 2, 0.22, 0.35, 0); } }
      const sp = Math.hypot(S.vx, S.vz); if (sp > 19) { S.vx *= 19 / sp; S.vz *= 19 / sp; }
      const drag = Math.exp(-0.55 * dt); S.vx *= drag; S.vz *= drag; S.x += S.vx * dt; S.z += S.vz * dt; wrap(S);
      cool -= dt; triT -= dt; if (G.held('act') && cool <= 0 && shots.filter(s => !s.foe).length < (triT > 0 ? 12 : 6)) { cool = 0.17; G.fx.sfx('shoot'); for (const da of triT > 0 ? [-0.22, 0, 0.22] : [0]) { const gx = Math.sin(S.a + da), gz = Math.cos(S.a + da); shot(G, S.x + gx * 1.6, S.z + gz * 1.6, gx * 32 + S.vx * 0.5, gz * 32 + S.vz * 0.5, false); } }
      for (let i = pups.length - 1; i >= 0; i--) { const u = pups[i]; u.life -= dt; u.m.rotation.y += dt * 3; u.m.position.y = Math.sin(t * 4 + i) * 0.4; u.m.visible = u.life > 2 || Math.sin(t * 20) > 0; if (Math.hypot(u.x - S.x, u.z - S.z) < 2) { triT = 8; G.fx.sfx('power'); G.fx.pop('TRIPLE SHOT!', u.x, 1, u.z, '#ffd23f'); burst(G, u.x, 0, u.z, 0xffd23f, 14, 5); u.life = 0; } if (u.life <= 0) { G.scene.remove(u.m); pups.splice(i, 1); } }
      S.inv -= dt;
      ship.position.set(S.x, 0, S.z); ship.rotation.set(0, S.a, -turn * 0.35); flame.visible = th; flame.scale.z = 0.7 + Math.random() * 0.6;
      shield.visible = S.inv > 0; shield.material.opacity = 0.3 + 0.3 * Math.sin(t * 20); ship.visible = true;
    } else {
      respawnT -= dt;
      if (respawnT <= 0) { if (lives <= 0) return G.over(score, 'Ship lost in the rock field');
        if (!rocks.some(r => Math.hypot(r.x, r.z) < RAD[r.size] + 5) || respawnT < -3) { Object.assign(S, { x: 0, z: 0, vx: 0, vz: 0, a: Math.PI, inv: 2.5, dead: false }); ship.visible = true; } }
    }
    // rocks
    for (const r of rocks) { r.x += r.vx * dt; r.z += r.vz * dt; wrap(r); r.g.position.set(r.x, 0, r.z); r.m.rotation.x += r.sx * dt; r.m.rotation.y += r.sy * dt;
      if (!S.dead && S.inv <= 0 && Math.hypot(r.x - S.x, r.z - S.z) < RAD[r.size] + 0.8) { splitRock(G, r); killShip(G); break; } }
    // saucer
    if (!sauc.on) { sauc.t -= dt; if (sauc.t <= 0) { const small = score > 8000 || wave > 4; Object.assign(sauc, { on: true, small, dir: Math.random() < 0.5 ? 1 : -1, ft: 1, zt: 0 }); sauc.x = -sauc.dir * (HW + 1); sauc.z = rand(-HH * 0.7, HH * 0.7); sauc.vz = 0; saucer.scale.setScalar(small ? 0.65 : 1); saucer.visible = true; say(small ? 'SCOUT SAUCER!' : 'SAUCER!', 1); } }
    else {
      sauc.x += sauc.dir * (sauc.small ? 7 : 5) * dt; sauc.zt -= dt; if (sauc.zt <= 0) { sauc.zt = rand(0.8, 1.6); sauc.vz = rand(-4, 4); } sauc.z = Math.max(-HH + 1, Math.min(HH - 1, sauc.z + sauc.vz * dt));
      saucer.position.set(sauc.x, 0.5, sauc.z); saucer.rotation.y += dt * 2; saucer.userData.lights.forEach((l, i) => l.visible = Math.sin(t * 12 + i) > 0);
      sauc.ft -= dt; if (sauc.ft <= 0 && !S.dead) { sauc.ft = sauc.small ? 0.9 : 1.3; let a = sauc.small ? Math.atan2(S.z - sauc.z, S.x - sauc.x) + rand(-0.15, 0.15) : rand(0, 6.28); shot(G, sauc.x, sauc.z, Math.cos(a) * 16, Math.sin(a) * 16, true); }
      const R = sauc.small ? 1.1 : 1.6;
      if (Math.abs(sauc.x) > HW + 2) { sauc.on = false; saucer.visible = false; sauc.t = rand(12, 20); }
      else { if (!S.dead && S.inv <= 0 && Math.hypot(sauc.x - S.x, sauc.z - S.z) < R + 0.8) { killShip(G); endSaucer(G, 0); }
        for (const r of rocks) if (sauc.on && Math.hypot(r.x - sauc.x, r.z - sauc.z) < RAD[r.size] + R) { splitRock(G, r); endSaucer(G, 0); break; } }
    }
    // shots
    for (let i = shots.length - 1; i >= 0; i--) { const s = shots[i]; s.x += s.vx * dt; s.z += s.vz * dt; wrap(s); s.life -= dt; s.m.position.set(s.x, 0, s.z);
      let hit = s.life <= 0;
      if (!hit && !s.foe && sauc.on && Math.hypot(s.x - sauc.x, s.z - sauc.z) < (sauc.small ? 1.2 : 1.8)) { hit = true; endSaucer(G, sauc.small ? 1000 : 200); }
      if (!hit) for (const r of rocks) if (Math.hypot(r.x - s.x, r.z - s.z) < RAD[r.size] + 0.25) { hit = true; if (!s.foe) splitRock(G, r); else { splitRock(G, r); score -= PTS[r.size]; } break; }
      if (!hit && s.foe && !S.dead && S.inv <= 0 && Math.hypot(s.x - S.x, s.z - S.z) < 1) { hit = true; killShip(G); }
      if (hit) { G.scene.remove(s.m); shots.splice(i, 1); } }
    if (score >= nextLife) { lives++; nextLife += 10000; say('EXTRA SHIP!', 1); G.fx.sfx('win'); }
    if (!rocks.length) { waveT += dt; if (waveT > 1.5) { waveT = 0; score += 250 * wave; newWave(G); } }
    G.setScore(score, `${score} · ♥${Math.max(0, lives)} · W${wave}`);
    window.__dbg = { rocks: rocks.length, lives, wave, dead: S.dead };
  },
};
function endSaucer(G, pts) { score += pts; if (pts) { G.fx.sfx('power'); G.fx.pop('+' + pts, sauc.x, 1, sauc.z, '#ff4f9a'); } explode(G, sauc.x, sauc.z, 0xff4f9a, 20, 6); if (pts) say('+' + pts, 0.8); sauc.on = false; saucer.visible = false; sauc.t = rand(12, 20); }
game(OPT); simHook(OPT);
