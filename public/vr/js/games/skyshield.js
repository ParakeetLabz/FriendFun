// Sky Shield — tap the sky to burst interceptors and shield six voxel towns from falling meteors.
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
const CITYX = [-11.5, -7.5, -3.6, 3.6, 7.5, 11.5], BASEX = [-15.2, 0, 15.2], GY = 2.2;
let crate = null, crateT = 0, chain = 0, chainT = 0, G0, say, HW = 17, HH = 11, CY = 9, TOP = 18, cities, bases, foes, mine, booms, cross, cur, score, wave, mult, toSpawn, spawnT, waveEnd, nextCity, D = 30, overT;
function city(G, x) {
  const g = new G.T.Group(); g.position.set(x, GY, 0); G.scene.add(g); const parts = [];
  const cols = [0xff9e6a, 0x8fc7ff, 0xffe28a, 0xc6a0ff, 0x9df0c8];
  for (let i = 0; i < 4; i++) { const h = rand(1.1, 3.2), w = rand(0.7, 1.0), bx = -1.3 + i * 0.85; const b = rbox(G, w, h, 1.1, pick(cols), bx, h / 2, rand(-0.3, 0.3), g, 0.08); parts.push(b);
    for (let wy = 0.4; wy < h - 0.2; wy += 0.45) for (const wxx of [-0.18, 0.18]) pbox(G, 0.16, 0.18, 0.02, Math.random() < 0.7 ? 0xfff2a0 : 0x334, wxx, wy - h / 2, 0.56, b, { emissive: 0xffd060, emissiveIntensity: Math.random() < 0.7 ? 0.9 : 0 });
    if (Math.random() < 0.5) rbox(G, 0.06, 0.5, 0.06, 0xdddddd, 0, h / 2 + 0.25, 0, b, 0.02); }
  const tree = M.tree({ h: 0.5 }); tree.scale.setScalar(0.45); tree.position.set(1.7, 0, 0.3); g.add(tree);
  const ruin = new G.T.Group(); g.add(ruin); ruin.visible = false; for (let i = 0; i < 6; i++) rbox(G, rand(0.3, 0.7), rand(0.2, 0.5), rand(0.4, 0.8), 0x3a3440, rand(-1.4, 1.4), 0.15, rand(-0.3, 0.3), ruin, 0.06).rotation.y = rand(0, 3);
  return { g, x, alive: true, ruin, parts };
}
function setCity(c, alive) { c.alive = alive; c.parts.forEach(p => p.visible = alive); c.g.children.forEach(ch => { if (ch !== c.ruin && !c.parts.includes(ch)) ch.visible = alive; }); c.ruin.visible = !alive; }
function base(G, x) {
  const g = new G.T.Group(); g.position.set(x, GY, 0); G.scene.add(g);
  rbox(G, 2.6, 0.7, 1.6, 0x6f7789, 0, 0.35, 0, g, 0.15); rbox(G, 1.8, 0.5, 1.3, 0x8b93a3, 0, 0.9, 0, g, 0.12);
  const dome = new G.T.Mesh(new G.T.SphereGeometry(0.7, 16, 10, 0, 6.29, 0, 1.6), mat(G, 0x21d4c4, { metalness: 0.3, roughness: 0.3 })); dome.position.y = 1.15; g.add(dome);
  const gun = new G.T.Group(); gun.position.y = 1.5; g.add(gun); const br = new G.T.Mesh(new G.T.CylinderGeometry(0.12, 0.16, 1.2, 10), mat(G, 0xeef2ff, { metalness: 0.5 })); br.position.y = 0.5; gun.add(br);
  const ammo = []; for (let row = 0; row < 4; row++) for (let i = 0; i < 4 - row; i++) ammo.push(rbox(G, 0.24, 0.36, 0.24, 0xffd23f, -0.75 + i * 0.5 + row * 0.25, 0.2 + row * 0.2, 0.9, g, 0.07, { emissive: 0x806000, emissiveIntensity: 0.3 }));
  return { g, x, gun, ammo, n: 10, alive: true };
}
function trailM(G, c) { const m = new G.T.Mesh(_geo.tr || (_geo.tr = new G.T.BoxGeometry(1, 1, 1)), mat(G, c, { basic: 1, transparent: true, opacity: 0.8 })); m.scale.set(0.12, 1, 0.12); G.scene.add(m); return m; }
function headM(G, c, r = 0.28) { const m = new G.T.Mesh(_geo['hd' + r] || (_geo['hd' + r] = new G.T.IcosahedronGeometry(r, 1)), mat(G, c, { basic: 1 })); G.scene.add(m); return m; }
function setTrail(m, x0, y0, x1, y1) { const dx = x1 - x0, dy = y1 - y0, l = Math.hypot(dx, dy); m.position.set((x0 + x1) / 2, (y0 + y1) / 2, 0); m.scale.y = Math.max(0.01, l); m.rotation.z = -Math.atan2(dx, dy); }
function boom(G, x, y, r, foe) {
  const m = new G.T.Mesh(_geo.boom || (_geo.boom = new G.T.IcosahedronGeometry(1, 2)), new G.T.MeshBasicMaterial({ color: 0xffd23f, transparent: true, opacity: 0.85, depthWrite: false }));
  m.position.set(x, y, 0.2); m.scale.setScalar(0.01); G.scene.add(m); booms.push({ m, x, y, r, t: 0, cur: 0, foe }); burst(G, x, y, 0, foe ? 0xff8040 : 0x7ff3ff, 8, 5, 0.16, 0.5, 4);
}
function spawnFoe(G, x0, y0, tx, sp, split) {
  const list = [...cities.filter(c => c.alive).map(c => c.x), ...bases.filter(b => b.alive).map(b => b.x)];
  const target = tx != null ? tx : list.length ? pick(list) : rand(-14, 14);
  foes.push({ x0, y0, x: x0, y: y0, tx: target + rand(-0.6, 0.6), ty: GY, sp, split, trail: trailM(G, 0xff5a5a), head: headM(G, 0xffb0a0, 0.3) });
}
function fit(G) {
  const v = G.camera.fov * Math.PI / 360; HH = Math.max(11.5, 17.5 / G.aspect); HW = HH * G.aspect; D = HH / Math.tan(v); CY = HH - GY - 0.6 + 0.0; G.camera.position.set(0, CY, D); G.camera.lookAt(0, CY, 0);
  TOP = CY + HH - (80 / innerHeight) * 2 * HH;
}
function fire(G, x, y) {
  if (y < GY + 2.2) y = GY + 2.2;
  let b = null, bd = 1e9; for (const s of bases) if (s.alive && s.n > 0 && Math.abs(s.x - x) < bd) { bd = Math.abs(s.x - x); b = s; }
  if (!b) { say('NO AMMO', 0.6); return; }
  b.n--; b.ammo[b.n].visible = false; const sx = b.x, sy = GY + 2.4; G.fx.sfx('shoot');
  b.gun.rotation.z = -Math.atan2(x - sx, y - sy);
  const mk = new G.T.Group(); for (const r of [0.785, -0.785]) { const l = pbox(G, 0.9, 0.12, 0.12, 0x7ff3ff, 0, 0, 0, mk, { basic: 1 }); l.rotation.z = r; } mk.position.set(x, y, 0); G.scene.add(mk);
  mine.push({ x0: sx, y0: sy, x: sx, y: sy, tx: x, ty: y, sp: 34 * HH / 12, trail: trailM(G, 0x7ff3ff), head: headM(G, 0xffffff, 0.22), mk });
}
const OPT = {
  id: 'skyshield', title: 'Sky Shield', sky: 0x2a2a6a, shadows: false,
  keys: '[Arrows] aim · [Shift] fast aim · [Space] fire', howto: 'Meteors are raining on the towns! Tap or click the sky to launch an interceptor — its burst blows up anything nearby (chain reactions!).<br>Blow up a falling green supply crate for +3 ammo at every base. Chain several meteors for a combo bonus.<br>Keyboard: arrows aim (Shift = fast) · Space fire. Ammo refills each wave.',
  init(G) {
    const { T } = G; G0 = G; say = banner();
    skyDome(G, '#0b0a2e', '#ff9a6a', '#3a2a7a');
    const sp = []; for (let i = 0; i < 400; i++) sp.push(rand(-120, 120), rand(10, 90), rand(-80, -40));
    const sg = new T.BufferGeometry(); sg.setAttribute('position', new T.Float32BufferAttribute(sp, 3)); G.scene.add(new T.Points(sg, new T.PointsMaterial({ color: 0xffffff, size: 0.4 })));
    const moon = new T.Mesh(new T.SphereGeometry(4, 24, 16), new T.MeshBasicMaterial({ color: 0xfff1c8 })); moon.position.set(18, 34, -50); G.scene.add(moon);
    // ground: voxel terrain strip
    for (let x = -60; x <= 60; x += 1.5) { const h = GY + Math.sin(x * 0.3) * 0.25 + (Math.abs(x) > 18 ? Math.abs(x) * 0.12 - 2 : 0); rbox(G, 1.52, Math.max(1, h + 10), 3, (Math.round(x / 1.5) % 2) ? 0x4a8a3e : 0x55994a, x, (h - 10) / 2, -0.5, null, 0.12); rbox(G, 1.52, 0.3, 3, 0x6cc85a, x, h - 0.1, -0.5, null, 0.1); }
    for (let i = 0; i < 14; i++) { const p = M.pine({}); p.scale.setScalar(rand(0.5, 0.9)); const x = pick([-1, 1]) * rand(18, 40); p.position.set(x, GY + (Math.abs(x) > 18 ? Math.abs(x) * 0.12 - 2 : 0), rand(-2, -1)); G.scene.add(p); }
    for (let i = 0; i < 6; i++) { const c = M.cloud({ op: 0.7 }); c.position.set(rand(-60, 60), rand(25, 50), rand(-90, -70)); c.scale.setScalar(rand(3, 5)); G.scene.add(c); }
    cities = CITYX.map(x => city(G, x)); bases = BASEX.map(x => base(G, x));
    cross = new T.Group(); for (const r of [0, Math.PI / 2]) { const l = pbox(G, 1.4, 0.1, 0.1, 0xffffff, 0, 0, 0, cross, { basic: 1 }); l.rotation.z = r; } const ring = new T.Mesh(new T.RingGeometry(0.5, 0.6, 20), mat(G, 0xffffff, { basic: 1 })); cross.add(ring); G.scene.add(cross);
    foes = []; mine = []; booms = []; cur = { x: 0, y: 10 };
    G.onResize = () => fit(G); fit(G);
    G.onTap((nx, ny) => { const x = nx * HW, y = CY + ny * HH; cur.x = x; cur.y = y; fire(G, x, y); });
    G.onPress(k => { if (k === 'act') fire(G, cur.x, cur.y); });
    window.__test = { S: () => ({ foes, cities, bases, HW, HH, CY }), die() { cities.forEach(c => setCity(c, false)); } };
  },
  start(G) {
    for (const a of [...foes, ...mine]) { G.scene.remove(a.trail, a.head); a.mk && G.scene.remove(a.mk); } for (const b of booms) G.scene.remove(b.m); foes = []; mine = []; booms = []; fxClear();
    if (crate) { G.scene.remove(crate.g); crate = null; } crateT = rand(12, 20); chain = 0; chainT = 0;
    score = 0; wave = 0; nextCity = 10000; overT = 0; cities.forEach(c => setCity(c, true)); cur = { x: 0, y: CY + 2 }; nextWave(G);
  },
  idle(G, dt, t) { fxStep(dt); cross.position.set(Math.sin(t) * 6, CY + 3 + Math.cos(t * 1.3) * 2, 0.3); },
  update(G, dt, t) {
    fxStep(dt);
    const ix = (G.held('right') ? 1 : 0) - (G.held('left') ? 1 : 0), iy = (G.held('up') ? 1 : 0) - (G.held('down') ? 1 : 0);
    const asp = G.held('dash') ? 30 : 16; cur.x = Math.max(-HW, Math.min(HW, cur.x + ix * asp * dt)); cur.y = Math.max(GY + 2, Math.min(TOP, cur.y + iy * asp * dt)); cross.position.set(cur.x, cur.y, 0.3); cross.rotation.z = t; cross.scale.setScalar(1 + Math.sin(t * 6) * 0.08);
    chainT -= dt; if (chainT <= 0) chain = 0;
    crateT -= dt; if (!crate && crateT <= 0 && toSpawn > 0) spawnCrate(G);
    if (crate) { crate.y -= dt * 1.4; crate.g.position.set(crate.x + Math.sin(t * 1.5) * 0.8, crate.y, 0.2); crate.g.rotation.z = Math.sin(t * 1.5) * 0.15; crate.box.rotation.y += dt; if (crate.y < GY + 0.5) { G.scene.remove(crate.g); crate = null; crateT = rand(14, 22); } }
    // spawn
    if (toSpawn > 0) { spawnT -= dt; if (spawnT <= 0) { const n = Math.min(toSpawn, 1 + Math.floor(rand(0, 1 + wave * 0.35))); for (let i = 0; i < n; i++) { const sp = (TOP - GY) / rand(9, 12) * (1 + wave * 0.1); spawnFoe(G, rand(-HW * 0.95, HW * 0.95), TOP + 1, null, sp, wave >= 3 && Math.random() < 0.2 + wave * 0.03); } toSpawn -= n; spawnT = rand(1.6, 3.2) / (1 + wave * 0.08); } }
    // enemy meteors
    for (let i = foes.length - 1; i >= 0; i--) { const f = foes[i], dx = f.tx - f.x0, dy = f.ty - f.y0, l = Math.hypot(dx, dy);
      f.x += dx / l * f.sp * dt; f.y += dy / l * f.sp * dt; setTrail(f.trail, f.x0, f.y0, f.x, f.y); f.head.position.set(f.x, f.y, 0.1); f.head.rotation.x += dt * 5;
      if (Math.random() < dt * 12) burst(G, f.x, f.y, 0, pick([0xff8040, 0xffd060, 0xff4040]), 1, 0.6, 0.14, 0.5, -1);
      if (f.split && f.y < (TOP + GY) * 0.55) { f.split = false; for (let k = 0; k < 2; k++) spawnFoe(G, f.x, f.y, null, f.sp, false); }
      if (f.y <= f.ty) { remove(G, foes, i); boom(G, f.x, GY + 0.5, 2.2, true); hitGround(G, f.x); }
    }
    // interceptors
    for (let i = mine.length - 1; i >= 0; i--) { const f = mine[i], dx = f.tx - f.x0, dy = f.ty - f.y0, l = Math.hypot(dx, dy) || 1;
      f.x += dx / l * f.sp * dt; f.y += dy / l * f.sp * dt; setTrail(f.trail, f.x0, f.y0, f.x, f.y); f.head.position.set(f.x, f.y, 0.1);
      if ((f.x - f.x0) * dx + (f.y - f.y0) * dy >= l * l) { remove(G, mine, i); boom(G, f.tx, f.ty, 2.7, false); } }
    // explosions
    for (let i = booms.length - 1; i >= 0; i--) { const b = booms[i]; b.t += dt; const g = 0.45, h = 0.7; b.cur = b.t < g ? b.r * b.t / g : b.r * Math.max(0, 1 - (b.t - g) / h);
      b.m.scale.setScalar(Math.max(0.01, b.cur)); b.m.material.color.setHex((b.foe ? [0xffd23f, 0xff8a1a, 0xff4040, 0xffffff] : [0x7ff3ff, 0xffffff, 0xff7ad9, 0xffd23f])[Math.floor(t * 20 + b.x) % 4]); b.m.material.opacity = 0.85 * Math.min(1, b.cur / b.r + 0.3);
      if (b.cur > 0.2) for (let j = foes.length - 1; j >= 0; j--) { const f = foes[j]; if (Math.hypot(f.x - b.x, f.y - b.y) < b.cur + 0.2) { remove(G, foes, j); chain++; chainT = 1.2; const pts = 25 * mult + (chain > 1 ? 10 * (chain - 1) * mult : 0); score += pts; boom(G, f.x, f.y, 2.0, true); G.fx.sfx(chain > 2 ? 'combo' : 'hit'); G.fx.pop('+' + pts, f.x, f.y + 0.8, 0, chain > 1 ? '#ffd23f' : '#ffffff'); if (chain > 1) G.fx.combo(chain); if (chain === 5) { G.fx.flash('#ffd23f', 0.2); G.fx.shake(0.5); } } }
      if (crate && !b.foe && b.cur > 0.2 && Math.hypot(crate.g.position.x - b.x, crate.y - b.y) < b.cur + 0.7) { for (const sb of bases) if (sb.alive) { sb.n = Math.min(10, sb.n + 3); sb.ammo.forEach((a, k) => a.visible = k < sb.n); } score += 100 * mult; G.fx.sfx('power'); G.fx.pop('+3 AMMO', crate.g.position.x, crate.y + 1, 0, '#3fd65a'); burst(G, crate.g.position.x, crate.y, 0, 0x3fd65a, 18, 5); say('SUPPLY DROP!', 0.9); G.scene.remove(crate.g); crate = null; crateT = rand(16, 26); }
      if (b.t > g + h) { G.scene.remove(b.m); b.m.material.dispose(); booms.splice(i, 1); } }
    if (score >= nextCity) { nextCity += 10000; const d = cities.find(c => !c.alive); if (d) { setCity(d, true); say('TOWN REBUILT!', 1.2); G.fx.sfx('power'); } }
    if (!cities.some(c => c.alive)) { overT += dt; if (overT > 1.2) return G.over(score, 'The towns have fallen'); }
    else if (toSpawn <= 0 && !foes.length && !booms.length && !mine.length) { waveEnd += dt; if (waveEnd > 0.8) { const ammo = bases.reduce((a, b) => a + (b.alive ? b.n : 0), 0), cs = cities.filter(c => c.alive).length, bonus = (ammo * 5 + cs * 100) * mult; score += bonus; say(`WAVE ${wave} CLEAR  +${bonus}`, 1.6); G.fx.sfx('power'); nextWave(G); } }
    G.setScore(score, `${score} · W${wave} · x${mult}`);
    window.__dbg = { wave, foes: foes.length, cities: cities.filter(c => c.alive).length, ammo: bases.map(b => b.n).join('/') };
  },
};
function remove(G, arr, i) { const a = arr[i]; G.scene.remove(a.trail); G.scene.remove(a.head); if (a.mk) G.scene.remove(a.mk); arr.splice(i, 1); }
function hitGround(G, x) {
  for (const c of cities) if (c.alive && Math.abs(c.x - x) < 1.9) { setCity(c, false); burst(G, c.x, GY + 1, 0, 0xffa040, 26, 6, 0.22, 1, 8); say('TOWN HIT!', 0.8); G.fx.sfx('hurt'); G.fx.shake(1); G.fx.flash('#ff4040', 0.3); G.fx.buzz(120); }
  G.fx.sfx('boom');
  for (const b of bases) if (b.alive && Math.abs(b.x - x) < 1.6) { b.alive = false; b.n = 0; b.ammo.forEach(a => a.visible = false); b.g.position.y = GY - 0.6; burst(G, b.x, GY + 1, 0, 0x8b93a3, 20, 5, 0.2, 1, 8); }
}
function spawnCrate(G) { const T = G.T, g = new T.Group(); const box = rbox(G, 1, 1, 1, 0x3fd65a, 0, 0, 0, g, 0.12, { emissive: 0x1a8a2a, emissiveIntensity: 0.6 }); pbox(G, 1.04, 0.18, 1.04, 0xffffff, 0, 0, 0, box); pbox(G, 0.18, 1.04, 1.04, 0xffffff, 0, 0, 0, box);
  const chute = new T.Mesh(new T.SphereGeometry(1.2, 14, 8, 0, 6.29, 0, 1.3), mat(G, 0xffffff, { side: T.DoubleSide })); chute.position.y = 2.2; g.add(chute);
  for (const sx of [-0.9, 0.9]) { const l = pbox(G, 0.04, 1.9, 0.04, 0xdddddd, sx * 0.55, 1.2, 0, g); l.rotation.z = -sx * 0.35; }
  crate = { g, box, x: rand(-HW * 0.7, HW * 0.7), y: TOP + 1 }; g.position.set(crate.x, crate.y, 0.2); G.scene.add(g); }
function nextWave(G) {
  wave++; mult = Math.min(6, 1 + Math.floor((wave - 1) / 2)); toSpawn = 8 + wave * 3; spawnT = 1.2; waveEnd = 0;
  for (const b of bases) { b.alive = true; b.n = 10; b.ammo.forEach(a => a.visible = true); b.g.position.y = GY; }
  setTimeout(() => say('WAVE ' + wave + (mult > 1 ? '  x' + mult : ''), 1.2), 50);
}
game(OPT); simHook(OPT);
