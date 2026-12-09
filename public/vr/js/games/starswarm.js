// Star Swarm — the alien swarm flies in, forms up and dives at you. Blast them, grab power-ups, survive the waves.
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
const PZ = 15, XW = 12;
const KIND = [{ k: 2, c: 0xb05cff, pts: 150, dpts: 400, hp: 2, s: 1.2 }, { k: 0, c: 0xff4f6a, pts: 80, dpts: 160, hp: 1, s: 0.95 }, { k: 1, c: 0xffd23f, pts: 50, dpts: 100, hp: 1, s: 0.92 }];
let chain = 0, chainT = 0, rollT = 0, rollCd = 0, planet;
let G0, say, ship, S, foes, shots, bombs, pups, score, lives, wave, queue, entT, diveT, sway = 0, cool, drag = null, upp = 0.03, kills, stars, pupM = {};
const bez = (p, t) => { const u = 1 - t; return [u * u * u * p[0][0] + 3 * u * u * t * p[1][0] + 3 * u * t * t * p[2][0] + t * t * t * p[3][0], u * u * u * p[0][1] + 3 * u * u * t * p[1][1] + 3 * u * t * t * p[2][1] + t * t * t * p[3][1]]; };
function slotPos(f) { return [(f.col - 4.5) * 2.15 + Math.sin(sway) * 1.6, -15 + f.row * 2.3 + Math.sin(sway * 2) * 0.3]; }
function makeShip(G) {
  const g = new G.T.Group(); G.scene.add(g); const body = new G.T.Group(); g.add(body);
  rbox(G, 0.9, 0.55, 2.0, 0xeef2ff, 0, 0, 0, body, 0.24); rbox(G, 0.5, 0.35, 0.8, 0xeef2ff, 0, 0, -1.2, body, 0.15);
  const ck = new G.T.Mesh(new G.T.SphereGeometry(0.34, 14, 10), mat(G, 0xffd23f, { roughness: 0.05, metalness: 0.3, emissive: 0x6a4a00 })); ck.position.set(0, 0.3, -0.3); ck.scale.set(1, 0.8, 1.6); body.add(ck);
  for (const s of [-1, 1]) { const w = rbox(G, 1.5, 0.16, 1.1, 0xff4f9a, s * 1.0, -0.05, 0.3, body, 0.06); w.rotation.y = s * 0.2; rbox(G, 0.24, 0.5, 0.8, 0x21d4c4, s * 1.65, 0.12, 0.5, body, 0.08);
    rbox(G, 0.3, 0.3, 0.1, 0xffa040, s * 0.4, 0, 1.05, body, 0.05, { emissive: 0xff7a1a, emissiveIntensity: 1 });
    const gun = rbox(G, 0.14, 0.14, 0.7, 0xc0c8d8, s * 1.65, 0.05, -0.2, body, 0.04); gun.visible = false; (g.userData.guns = g.userData.guns || []).push(gun); }
  const fl = new G.T.Mesh(new G.T.ConeGeometry(0.22, 1, 8), mat(G, 0xffb040, { basic: 1, transparent: true, opacity: 0.85, blending: G.T.AdditiveBlending, depthWrite: false })); fl.rotation.x = Math.PI / 2; fl.position.z = 1.6; body.add(fl); g.userData.flame = fl;
  const sh = new G.T.Mesh(new G.T.SphereGeometry(1.8, 18, 12), mat(G, 0x7dff9a, { basic: 1, transparent: true, opacity: 0.25, depthWrite: false })); g.add(sh); sh.visible = false; g.userData.shield = sh;
  g.userData.body = body; return g;
}
function makeFoe(G, kind, row, col) {
  const K = KIND[kind]; const g = new G.T.Group(); const m = M.invader(K.k, K.c); m.scale.setScalar(K.s); m.rotation.x = -0.9; g.add(m); G.scene.add(g);
  if (kind === 0) { for (const s of [-1, 0, 1]) rbox(G, 0.2, 0.35, 0.2, 0xffd23f, s * 0.3, 0.7, -0.2, m, 0.06, { emissive: 0xa07000, emissiveIntensity: 0.5 }); }
  return { g, m, kind, row, col, hp: K.hp, st: 'wait', t: 0, x: 0, z: -40, path: null, shotT: 0 };
}
function buildWave(G) {
  foes.forEach(f => G.scene.remove(f.g)); foes = []; queue = [];
  const groups = [];
  const rows = [[0, 0, [3, 4, 5, 6]], [1, 1, [1, 2, 3, 4, 5, 6, 7, 8]], [2, 2, [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]], [3, 2, [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]]];
  for (const [row, kind, cols] of rows) { const half = Math.ceil(cols.length / 2); groups.push(cols.slice(0, half).map(c => makeFoe(G, kind, row, c)), cols.slice(half).map(c => makeFoe(G, kind, row, c))); }
  groups.sort(() => Math.random() - 0.5);
  groups.forEach((gr, gi) => { const s = gi % 2 ? 1 : -1, sx = s * rand(12, 15), loop = Math.random() < 0.5;
    gr.forEach((f, i) => { f.delay = gi * 1.6 + i * 0.22; f.side = s; f.loop = loop; f.sx = sx; foes.push(f); }); });
  entT = 0; diveT = 4;
}
function shoot(G, x, z, vx, vz, foe) {
  const m = new G.T.Mesh(_geo[foe ? 'eb' : 'pb'] || (_geo[foe ? 'eb' : 'pb'] = foe ? new G.T.OctahedronGeometry(0.28) : new G.T.CylinderGeometry(0.1, 0.1, 0.9, 6)), mat(G, foe ? 0xff4f6a : 0x7ff3ff, { basic: 1 }));
  if (!foe) m.rotation.x = Math.PI / 2; m.position.set(x, 0, z); G.scene.add(m); (foe ? bombs : shots).push({ m, x, z, vx, vz });
}
function killFoe(G, f, i) {
  const K = KIND[f.kind], diving = f.st === 'dive', pts = diving ? K.dpts : K.pts; score += pts; kills++;
  burst(G, f.x, 0.3, f.z, K.c, 16, 6, 0.2, 0.6, 0); burst(G, f.x, 0.3, f.z, 0xffffff, 6, 4, 0.12, 0.4, 0);
  G.scene.remove(f.g); foes.splice(i, 1);
  chain = chainT > 0 ? chain + 1 : 1; chainT = 1.3; const cb = chain >= 3 ? chain * 10 : 0; score += cb; G.fx.sfx(chain >= 3 ? 'combo' : 'hit'); if (chain >= 2) G.fx.combo(chain); G.fx.pop('+' + (pts + cb), f.x, 0.6, f.z, diving ? '#ffd23f' : '#fff'); if (diving) G.fx.shake(0.25);
  if ((diving && Math.random() < 0.3) || kills % 14 === 0) dropPup(G, f.x, f.z);
}
function dropPup(G, x, z) {
  const type = pick(['double', 'rapid', 'shield']), c = { double: 0x21d4c4, rapid: 0xff8a1a, shield: 0x7dff9a }[type];
  const g = new G.T.Group(); rbox(G, 1, 1, 1, c, 0, 0, 0, g, 0.3, { emissive: c, emissiveIntensity: 0.5 });
  if (type === 'double') { pbox(G, 0.15, 0.2, 0.6, 0xffffff, -0.2, 0.55, 0, g); pbox(G, 0.15, 0.2, 0.6, 0xffffff, 0.2, 0.55, 0, g); }
  if (type === 'rapid') { for (let i = 0; i < 3; i++) pbox(G, 0.5, 0.2, 0.12, 0xffffff, 0, 0.55, -0.25 + i * 0.25, g); }
  if (type === 'shield') { const r = new G.T.Mesh(new G.T.TorusGeometry(0.32, 0.08, 6, 16), mat(G, 0xffffff)); r.rotation.x = Math.PI / 2; r.position.y = 0.55; g.add(r); }
  g.position.set(x, 0, z); G.scene.add(g); pups.push({ g, x, z, type });
}
function hitShip(G) {
  if (S.inv > 0 || S.dead) return; if (S.shield) { G.fx.sfx('hit'); G.fx.flash('#7dff9a', 0.2); S.shield = false; ship.userData.shield.visible = false; S.inv = 1; burst(G, S.x, 0, PZ, 0x7dff9a, 18, 6, 0.16); return; }
  G.fx.sfx('boom'); G.fx.shake(1.4); G.fx.flash('#ff2a55', 0.35); G.fx.buzz(120); chain = 0; lives--; S.dead = true; S.rt = 1.8; ship.visible = false; S.double = 0; S.rapid = 0; burst(G, S.x, 0, PZ, 0xff4f9a, 28, 8, 0.22, 0.9, 0); burst(G, S.x, 0, PZ, 0xffd23f, 14, 5, 0.16, 0.6, 0);
}
function fit(G) { const d = fitCam(G, XW + 1, 19.5, G.aspect < 0.8 ? 0.12 : 0.25, 0, 0, 0.5); upp = 2 * d * Math.tan(G.camera.fov * Math.PI / 360) / innerHeight; }
const OPT = {
  id: 'starswarm', title: 'Star Swarm', sky: 0x060818, shadows: false,
  howto: 'The swarm flies in, forms up — then dives! Blast them all to clear each wave. Divers are worth double.<br>Drag or ◀ ▶ to move · hold GO / Space to fire. Catch power cubes: twin guns, rapid fire, shield. Chain quick kills for combo bonus points. Shift = barrel roll (dodge through bullets, short cooldown).',
  keys: '[A][D] / [←][→] move · [Space] hold to fire · [Shift] barrel roll',
  padL: ['left', 'right'], padR: ['act'],
  init(G) {
    const { T } = G; G0 = G; say = banner();
    const c = document.createElement('canvas'); c.width = 512; c.height = 1024; const x = c.getContext('2d'); const gr = x.createLinearGradient(0, 0, 0, 1024); gr.addColorStop(0, '#120a30'); gr.addColorStop(1, '#03040c'); x.fillStyle = gr; x.fillRect(0, 0, 512, 1024);
    for (const [cx, cy, r, col] of [[120, 300, 260, 'rgba(176,92,255,0.25)'], [400, 700, 300, 'rgba(33,212,196,0.18)']]) { const rg = x.createRadialGradient(cx, cy, 0, cx, cy, r); rg.addColorStop(0, col); rg.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = rg; x.fillRect(0, 0, 512, 1024); }
    const tx = new T.CanvasTexture(c); tx.colorSpace = T.SRGBColorSpace; const bg = new T.Mesh(new T.PlaneGeometry(420, 420), new T.MeshBasicMaterial({ map: tx })); bg.rotation.x = -Math.PI / 2; bg.position.y = -40; G.scene.add(bg);
    const sp = []; for (let i = 0; i < 500; i++) sp.push(rand(-50, 50), rand(-30, -3), rand(-60, 60));
    const sg = new T.BufferGeometry(); sg.setAttribute('position', new T.Float32BufferAttribute(sp, 3)); stars = new T.Points(sg, new T.PointsMaterial({ color: 0xffffff, size: 0.22 })); G.scene.add(stars);
    const pl = new T.Mesh(new T.SphereGeometry(7, 28, 18), new T.MeshStandardMaterial({ color: 0x2a7a9a, roughness: 0.7, emissive: 0x0a2030 })); pl.position.set(22, -18, -10); G.scene.add(pl); planet = pl;
    const rg = new T.Mesh(new T.RingGeometry(9, 12.5, 48), new T.MeshBasicMaterial({ color: 0xffc27a, transparent: true, opacity: 0.35, side: T.DoubleSide })); rg.rotation.x = -1.2; rg.rotation.y = 0.3; pl.add(rg);
    const moon = new T.Mesh(new T.SphereGeometry(2.2, 18, 12), new T.MeshStandardMaterial({ color: 0xb05cff, roughness: 0.8, emissive: 0x200a40 })); moon.position.set(-24, -22, -30); G.scene.add(moon);
    ship = makeShip(G); foes = []; shots = []; bombs = []; pups = [];
    S = { x: 0, inv: 0, dead: false, double: 0, rapid: 0, shield: false };
    const cv = G.renderer.domElement;
    cv.addEventListener('pointerdown', e => { drag = { x: e.clientX, sx: S.x }; }); cv.addEventListener('pointermove', e => { if (drag && G.state === 'play') S.x = Math.max(-XW, Math.min(XW, drag.sx + (e.clientX - drag.x) * upp * 1.3)); });
    addEventListener('pointerup', () => drag = null); addEventListener('pointercancel', () => drag = null);
    G.onResize = () => fit(G); fit(G);
    window.__test = { die() { lives = 1; S.inv = 0; S.shield = false; hitShip(G); }, S: () => ({ S, foes }), clear() { foes.forEach(f => G.scene.remove(f.g)); foes.length = 0; } };
    wave = 1; buildWave(G); foes.forEach(f => { f.st = 'form'; });
  },
  start(G) { [...shots, ...bombs].forEach(s => G.scene.remove(s.m)); pups.forEach(p => G.scene.remove(p.g)); shots = []; bombs = []; pups = []; fxClear();
    chain = 0; chainT = 0; rollT = 0; rollCd = 0; score = 0; lives = 3; wave = 1; kills = 0; cool = 0; Object.assign(S, { x: 0, inv: 2, dead: false, double: 0, rapid: 0, shield: false }); ship.visible = true; ship.userData.shield.visible = false; buildWave(G); say('WAVE 1', 1.2); },
  idle(G, dt, t) { sway += dt; stars.position.z = (stars.position.z + dt * 4) % 30; for (const f of foes) { const [x, z] = slotPos(f); f.g.position.set(x, 0, z); f.m.rotation.z = Math.sin(t * 3 + f.col) * 0.15; } ship.position.set(Math.sin(t) * 5, 0, PZ); },
  update(G, dt, t) {
    fxStep(dt); chainT -= dt; rollCd -= dt; if (planet) planet.rotation.y += dt * 0.05;
    if (G.held('dash') && rollCd <= 0 && !S.dead) { rollT = 0.5; rollCd = 2.5; S.inv = Math.max(S.inv, 0.55); G.fx.sfx('dash'); }
    if (rollT > 0) { rollT -= dt; ship.userData.body.rotation.z = (1 - rollT / 0.5) * Math.PI * 2; }
    sway += dt * (0.7 + wave * 0.05); stars.position.z = (stars.position.z + dt * 6) % 30;
    // ship
    if (!S.dead) { const ix = (G.held('right') ? 1 : 0) - (G.held('left') ? 1 : 0); if (ix) S.x = Math.max(-XW, Math.min(XW, S.x + ix * 15 * dt)); if (rollT <= 0) ship.userData.body.rotation.z += ((-ix * 0.4) - ship.userData.body.rotation.z) * 0.2; else S.x = Math.max(-XW, Math.min(XW, S.x + ix * 9 * dt));
      ship.position.set(S.x, 0, PZ); S.inv -= dt; ship.visible = S.inv > 0 && rollT <= 0 ? Math.sin(t * 30) > 0 : true; ship.userData.flame.scale.y = 0.7 + Math.random() * 0.6;
      S.double -= dt; S.rapid -= dt; ship.userData.guns.forEach(g => g.visible = S.double > 0);
      cool -= dt; const maxShots = S.double > 0 ? 6 : 3;
      if (G.held('act') && cool <= 0 && shots.length < maxShots) { cool = S.rapid > 0 ? 0.11 : 0.24; G.fx.sfx('shoot'); if (S.double > 0) { shoot(G, S.x - 1.65, PZ - 0.8, 0, -38); shoot(G, S.x + 1.65, PZ - 0.8, 0, -38); } else shoot(G, S.x, PZ - 1.4, 0, -38); }
    } else { S.rt -= dt; if (S.rt <= 0) { if (lives <= 0) return G.over(score, 'The swarm got you'); S.dead = false; S.inv = 2.2; ship.visible = true; } }
    // foes
    entT += dt; const diving = foes.filter(f => f.st === 'dive').length;
    if (foes.length && foes.every(f => f.st !== 'wait' && f.st !== 'enter')) { diveT -= dt; if (diveT <= 0 && diving < 2 + Math.floor(wave / 2)) { diveT = Math.max(0.7, 2.6 - wave * 0.18); const cands = foes.filter(f => f.st === 'form'); if (cands.length) { const n = Math.random() < 0.3 ? 2 : 1; for (let k = 0; k < n && cands.length; k++) startDive(cands.splice(Math.floor(rand(0, cands.length)), 1)[0]); } } }
    for (let i = foes.length - 1; i >= 0; i--) { const f = foes[i]; let x, z;
      if (f.st === 'wait') { if (entT >= f.delay) { f.st = 'enter'; f.t = 0; } else { f.g.visible = false; continue; } }
      f.g.visible = true;
      if (f.st === 'enter') { f.t += dt / 2.6; const [sxp, szp] = slotPos(f); const s = f.side; const p = [[f.sx, -26], f.loop ? [s * -9, 8] : [s * 4, -2], f.loop ? [s * 9, 6] : [-s * 8, -8], [sxp, szp]]; [x, z] = bez(p, Math.min(1, f.t)); if (f.t >= 1) f.st = 'form'; if (Math.random() < dt * 0.15 * wave && z > -10) shoot(G, x, z, 0, 12 + wave, true); }
      else if (f.st === 'form') [x, z] = slotPos(f);
      else if (f.st === 'dive') { f.t += dt / f.dur; [x, z] = bez(f.path, Math.min(1, f.t)); f.shotT -= dt; if (f.shotT <= 0 && z < PZ - 4 && z > -8) { f.shotT = rand(0.7, 1.4); const a = Math.atan2(S.x - x, PZ - z); shoot(G, x, z, Math.sin(a) * (13 + wave), Math.cos(a) * (13 + wave), true); } if (f.t >= 1) { f.st = 'return'; f.t = 0; } }
      else if (f.st === 'return') { f.t += dt / 1.3; const [sxp, szp] = slotPos(f); x = sxp; z = -30 + (szp + 30) * Math.min(1, f.t); if (f.t >= 1) f.st = 'form'; }
      const dx = x - f.x, dz = z - f.z; f.x = x; f.z = z; f.g.position.set(x, 0, z);
      if (f.st !== 'form') f.g.rotation.y = Math.atan2(-dx, -dz) + Math.PI; else f.g.rotation.y *= 0.9; f.m.position.y = Math.sin(t * 4 + f.col) * 0.15;
      if (!S.dead && S.inv <= 0 && Math.abs(x - S.x) < 1.6 && Math.abs(z - PZ) < 1.3) { killFoe(G, f, i); hitShip(G); }
    }
    // shots
    for (let i = shots.length - 1; i >= 0; i--) { const s = shots[i]; s.z += s.vz * dt; s.m.position.set(s.x, 0, s.z); let hit = false;
      for (let j = foes.length - 1; j >= 0; j--) { const f = foes[j]; if (!f.g.visible) continue; const r = KIND[f.kind].s * 1.1; if (Math.abs(f.x - s.x) < r + 0.1 && Math.abs(f.z - s.z) < r * 0.8) { f.hp--; hit = true; if (f.hp <= 0) killFoe(G, f, j); else { f.m.traverse(o => { if (o.isMesh && o.material.emissive) { o.material = o.material.clone(); o.material.color.setHex(0x21d4c4); } }); burst(G, f.x, 0, f.z, 0x21d4c4, 6, 3, 0.12); } break; } }
      if (hit || s.z < -30) { G.scene.remove(s.m); shots.splice(i, 1); } }
    for (let i = bombs.length - 1; i >= 0; i--) { const b = bombs[i]; b.x += b.vx * dt; b.z += b.vz * dt; b.m.position.set(b.x, 0, b.z); b.m.rotation.y += dt * 8;
      let gone = b.z > PZ + 6 || Math.abs(b.x) > 30; if (!gone && !S.dead && S.inv <= 0 && Math.abs(b.x - S.x) < 1.1 && Math.abs(b.z - PZ) < 1.0) { gone = true; hitShip(G); }
      if (gone) { G.scene.remove(b.m); bombs.splice(i, 1); } }
    for (let i = pups.length - 1; i >= 0; i--) { const p = pups[i]; p.z += 6 * dt; p.g.position.set(p.x, 0, p.z); p.g.rotation.y += dt * 3; p.g.rotation.x = 0.5;
      let gone = p.z > PZ + 5; if (!gone && !S.dead && Math.abs(p.x - S.x) < 1.6 && Math.abs(p.z - PZ) < 1.4) { gone = true; score += 100; burst(G, p.x, 0, p.z, 0xffffff, 14, 5, 0.14); G.fx.sfx('power'); G.fx.pop('+100', p.x, 0.8, p.z, '#7dff9a'); if (p.type === 'double') { S.double = 20; say('TWIN GUNS!', 1); } else if (p.type === 'rapid') { S.rapid = 15; say('RAPID FIRE!', 1); } else { S.shield = true; ship.userData.shield.visible = true; say('SHIELD!', 1); } }
      if (gone) { G.scene.remove(p.g); pups.splice(i, 1); } }
    if (S.shield) ship.userData.shield.material.opacity = 0.18 + Math.sin(t * 6) * 0.08;
    if (!foes.length) { wave++; score += 300; G.fx.sfx('power'); G.fx.flash('#ffd23f', 0.2); say('WAVE ' + wave, 1.3); buildWave(G); }
    G.setScore(score, `${score} · ♥${Math.max(0, lives)} · W${wave}`);
    window.__dbg = { foes: foes.length, lives, wave, dive: diving, x: +S.x.toFixed(2), chain, roll: rollCd > 0 };
  },
};
function startDive(f) { const s = f.x > S.x ? -1 : 1; f.st = 'dive'; f.t = 0; f.dur = Math.max(2.0, 3.2 - wave * 0.1); f.shotT = rand(0.3, 0.9);
  f.path = [[f.x, f.z], [f.x - s * 7, f.z - 6], [S.x + rand(-3, 3), 6], [S.x + rand(-8, 8), PZ + 9]]; }
game(OPT); simHook(OPT);
