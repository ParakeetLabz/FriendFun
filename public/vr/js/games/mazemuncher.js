// Maze Muncher — gobble every crumb in the voxel maze while four Grumbles hunt you.
import { game, rand, pick } from '../vr.js?v=1';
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

const MAP = `###################
#o.......#.......o#
#.###.##.#.##.###.#
#.#.............#.#
#.#.##.#####.##.#.#
#......#...#......#
###.##.#.#.#.##.###
  #.#.........#.#  
###.#.###-###.#.###
......##GGG##......
###.#.#######.#.###
  #.#.........#.#  
###.#.###.###.#.###
#.................#
#.##.###...###.##.#
#o.#.....P.....#.o#
##.#.#.#####.#.#.##
#....#...#...#....#
#.##...#.#.#...##.#
#.................#
###################`.split('\n');
const W = 19, H = 21, DIRS = { left: [-1, 0], right: [1, 0], up: [0, -1], down: [0, 1] };
const GH = [
  { name: 'Snarl', col: 0xff3b3b, corner: [18, -3], home: [9, 7], wait: 0 },
  { name: 'Fizz', col: 0xff7ad9, corner: [0, -3], home: [9, 9], wait: 2.5 },
  { name: 'Gloop', col: 0x2ee6ff, corner: [18, 23], home: [8, 9], wait: 5 },
  { name: 'Dozer', col: 0xffa531, corner: [0, 23], home: [10, 9], wait: 7.5 },
];
const SCHED = [7, 20, 7, 20, 5, 20, 5, 1e9];
let boost = 0, boostCd = 0, crumbSfx = 0, G0, dots, dotMap, wallGrp, dotGrp, muncher, upper, lower, ghosts = [], P, score, lives, level, left, pause, pauseFn, fright, chain, modeIdx, modeT, eaten, gem, gemT, say, wallMats = [];
const cell = (x, y) => (y < 0 || y >= H) ? '#' : MAP[y][((x % W) + W) % W];
const openP = (x, y) => '.oP'.includes(cell(x, y)) && !(y !== 9 && (x < 0 || x >= W));
const openG = (x, y) => openP(x, y);
const wx = x => x - 9, wz = y => y - 10;
function mzFit(G) {
  const v = G.camera.fov * Math.PI / 360, hf = Math.atan(Math.tan(v) * G.aspect), tilt = G.aspect < 0.8 ? 0.32 : 0.5;
  const d = Math.max(10.2 / Math.tan(hf), 12.2 / Math.tan(v)) * 1.06;
  G.camera.position.set(0, d * Math.cos(tilt), 0.6 + d * Math.sin(tilt)); G.camera.lookAt(0, 0, 0.6);
}
function buildDots(G) {
  while (dotGrp.children.length) dotGrp.remove(dotGrp.children[0]);
  dotMap = {}; left = 0;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const c = MAP[y][x];
    if (c === '.' || c === 'o') { const big = c === 'o'; const m = big ? rbox(G, 0.46, 0.46, 0.46, 0xfff2a8, wx(x), 0.45, wz(y), dotGrp, 0.1, { emissive: 0xffc000, emissiveIntensity: 0.9 }) : pbox(G, 0.2, 0.2, 0.2, 0xffe9c4, wx(x), 0.3, wz(y), dotGrp, { emissive: 0xffb070, emissiveIntensity: 0.6 }); m.userData = { big, ph: x * 0.7 + y }; dotMap[x + ',' + y] = m; left++; }
  }
}
function makeGhost(G, d, idx) {
  const g = new G.T.Group(); G.scene.add(g); blob(G, 0.5, g, 0.4);
  const mt = new G.T.MeshStandardMaterial({ color: d.col, roughness: 0.4, emissive: d.col, emissiveIntensity: 0.12 });
  const body = new G.T.Mesh(rgeo(G, 0.86, 0.72, 0.84, 0.22), mt); body.position.y = 0.56; g.add(body);
  const top = new G.T.Mesh(rgeo(G, 0.62, 0.24, 0.6, 0.1), mt); top.position.y = 0.98; g.add(top);
  const feet = []; for (let i = 0; i < 4; i++) { const f = new G.T.Mesh(rgeo(G, 0.2, 0.24, 0.24, 0.07), mt); f.position.set(-0.3 + i * 0.2, 0.13, 0.26 - (i % 2) * 0.5); g.add(f); feet.push(f); }
  const acc = new G.T.Group(); g.add(acc);
  if (idx === 0) for (const s of [-1, 1]) { const h = rbox(G, 0.12, 0.3, 0.12, 0xfff1d6, s * 0.3, 1.18, 0, acc, 0.05); h.rotation.z = -s * 0.4; }
  if (idx === 1) { rbox(G, 0.22, 0.18, 0.14, 0xffffff, -0.12, 1.16, 0, acc, 0.06); rbox(G, 0.22, 0.18, 0.14, 0xffffff, 0.12, 1.16, 0, acc, 0.06); rbox(G, 0.1, 0.12, 0.16, 0xff3b7a, 0, 1.16, 0, acc, 0.04); }
  if (idx === 2) { rbox(G, 0.14, 0.26, 0.14, d.col, 0.26, 0.12, 0.45, acc, 0.06); rbox(G, 0.1, 0.18, 0.1, d.col, -0.3, 0.2, 0.44, acc, 0.04); }
  if (idx === 3) { rbox(G, 0.7, 0.14, 0.72, 0xffd23f, 0, 1.12, 0.02, acc, 0.06); rbox(G, 0.46, 0.06, 0.2, 0xffd23f, 0, 1.06, 0.4, acc, 0.03); rbox(G, 0.14, 0.12, 0.08, 0xff3b3b, 0, 1.12, 0.38, acc, 0.03); }
  const ant = rbox(G, 0.06, 0.3, 0.06, 0x333344, 0.18, 1.2, -0.15, g, 0.02); const bulb = rbox(G, 0.16, 0.16, 0.16, 0xffffff, 0.18, 1.4, -0.15, g, 0.07, { emissive: 0xffffff, emissiveIntensity: 0.8 });
  const eyes = new G.T.Group(); g.add(eyes); const pupils = [];
  for (const s of [-1, 1]) { const e = eye(G, eyes, s * 0.19, 0.68, 0.43, 1.05); pupils.push(e.userData.pupil); }
  rbox(G, 0.3, 0.06, 0.04, 0x15122a, 0, 0.42, 0.43, eyes, 0.02);
  const scared = new G.T.Group(); g.add(scared); scared.visible = false;
  for (const s of [-1, 1]) rbox(G, 0.14, 0.14, 0.06, 0xffe0e0, s * 0.18, 0.7, 0.44, scared, 0.04);
  for (let i = 0; i < 4; i++) rbox(G, 0.12, 0.06, 0.06, 0xffe0e0, -0.2 + i * 0.13, 0.44 + (i % 2) * 0.06, 0.44, scared, 0.02);
  return { ...d, g, mat: mt, body, top, feet, acc, ant, bulb, eyes, pupils, scared, x: 0, y: 0, tx: 0, ty: 0, moving: false, dir: [0, 0], st: 'house', t: 0, scaredOn: false };
}
function walk(e, dt, sp, choose) {
  let rem = sp * dt, guard = 6;
  while (rem > 1e-6 && guard--) {
    if (!e.moving) { choose(e); if (!e.moving) return; }
    const dx = e.tx - e.x, dy = e.ty - e.y, d = Math.abs(dx) + Math.abs(dy);
    if (d <= rem) { e.x = e.tx; e.y = e.ty; rem -= d; e.moving = false; }
    else { e.x += Math.sign(dx) * rem; e.y += Math.sign(dy) * rem; rem = 0; }
    if (e.x < -0.5) { e.x += W; e.tx += W; } else if (e.x > W - 0.5) { e.x -= W; e.tx -= W; }
  }
}
function go(e, d) { e.dir = d; e.tx = e.x + d[0]; e.ty = e.y + d[1]; e.moving = true; }
function choosePlayer(e) {
  const w = DIRS[P.want];
  if (w && openP(e.x + w[0], e.y + w[1])) go(e, w);
  else if ((e.dir[0] || e.dir[1]) && openP(e.x + e.dir[0], e.y + e.dir[1])) go(e, e.dir);
}
function ghostTarget(g) {
  if (g.st === 'eyes') return [9, 7];
  if (modeIdx % 2 === 0) return g.corner;
  const px = Math.round(P.x), py = Math.round(P.y), pd = P.dir;
  if (g.name === 'Snarl') return [px, py];
  if (g.name === 'Fizz') return [px + pd[0] * 4, py + pd[1] * 4];
  if (g.name === 'Gloop') { const s = ghosts[0]; const ax = px + pd[0] * 2, ay = py + pd[1] * 2; return [ax * 2 - s.x, ay * 2 - s.y]; }
  return Math.hypot(px - g.x, py - g.y) > 7 ? [px, py] : g.corner;
}
function chooseGhost(g) {
  if (g.st === 'leave') { if (g.x !== 9) go(g, [Math.sign(9 - g.x), 0]); else if (g.y > 7) go(g, [0, -1]); else { g.st = 'roam'; g.dir = [-1, 0]; chooseGhost(g); } return; }
  if (g.st === 'enter') { if (g.y < 9) go(g, [0, 1]); else { g.st = 'leave'; g.scaredOn = false; g.t = 0; } return; }
  if (g.st === 'eyes' && g.x === 9 && g.y === 7) { g.st = 'enter'; go(g, [0, 1]); return; }
  const opts = [];
  for (const d of Object.values(DIRS)) { if (d[0] === -g.dir[0] && d[1] === -g.dir[1]) continue; if (openG(g.x + d[0], g.y + d[1])) opts.push(d); }
  if (!opts.length) { const r = [-g.dir[0], -g.dir[1]]; if (openG(g.x + r[0], g.y + r[1])) go(g, r); return; }
  if (g.scaredOn && g.st === 'roam') return go(g, pick(opts));
  const [tx, ty] = ghostTarget(g); let best = opts[0], bd = 1e9;
  for (const d of opts) { const dd = (g.x + d[0] - tx) ** 2 + (g.y + d[1] - ty) ** 2; if (dd < bd) { bd = dd; best = d; } }
  go(g, best);
}
function reverseAll() { for (const g of ghosts) if (g.st === 'roam' && g.moving) { const d = g.dir; g.dir = [-d[0], -d[1]]; g.tx -= d[0]; g.ty -= d[1]; } }
function resetActors() {
  P.x = 9; P.y = 15; P.tx = 9; P.ty = 15; P.moving = false; P.dir = [-1, 0]; P.want = 'left'; P.dying = 0;
  muncher.scale.setScalar(1); muncher.rotation.set(0, -Math.PI / 2, 0);
  for (const g of ghosts) { [g.x, g.y] = g.home; g.tx = g.x; g.ty = g.y; g.moving = false; g.dir = [0, -1]; g.st = g.wait === 0 ? 'roam' : 'house'; g.t = Math.max(0, g.wait - level * 0.4); g.scaredOn = false; if (g.st === 'roam') g.dir = [-1, 0]; }
  fright = 0; modeIdx = 0; modeT = SCHED[0]; gem.visible = false; gemT = 0;
  pause = 1.4; pauseFn = null; say('READY!', 1.4);
}
function newLevel(G) { buildDots(G); eaten = 0; resetActors(); for (const m of wallMats) m.emissive.setHex(m.userData.base); fxClear(); }
const OPT = {
  id: 'mazemuncher', title: 'Maze Muncher', sky: 0x070818, swipe: true,
  howto: 'Munch every crumb in the maze. Swipe or use arrow keys to steer.<br>Grab a glowing power cube to turn the Grumbles scared — then chase them down for big points!<br><b>Turbo</b>: Shift (or the GO button) for a 1.5s speed burst, recharges in 6s.',
  keys: '[Arrows] / [WASD] steer · [Shift] / [Space] turbo',
  padR: ['act'],
  init(G) {
    const { T, scene } = G; G0 = G;
    say = banner('top:42%');
    skyDome(G, '#1a0b3d', '#04050f', '#0b0a2a');
    const fc = document.createElement('canvas'); fc.width = fc.height = 64; const fg = fc.getContext('2d'); fg.fillStyle = '#0d1033'; fg.fillRect(0, 0, 64, 64); fg.fillStyle = '#141a4a'; fg.fillRect(0, 0, 32, 32); fg.fillRect(32, 32, 32, 32);
    const ft = new T.CanvasTexture(fc); ft.colorSpace = T.SRGBColorSpace; ft.wrapS = ft.wrapT = 1000; ft.repeat.set((W + 1) / 2, (H + 1) / 2); ft.magFilter = 1003;
    const floor = new T.Mesh(new T.PlaneGeometry(W + 1, H + 1), new T.MeshStandardMaterial({ map: ft, roughness: 0.9 })); floor.rotation.x = -Math.PI / 2; scene.add(floor);
    rbox(G, W + 3, 0.6, H + 3, 0x1b1446, 0, -0.32, 0, null, 0.3);
    for (let i = 0; i < 60; i++) { const a = rand(0, 6.28), r = rand(16, 40); const c = pbox(G, 0.6, 0.6, 0.6, pick([0x6f8bff, 0xff7ad9, 0x2ee6ff, 0xffd23f]), Math.cos(a) * r, rand(-6, -1), Math.sin(a) * r, null, { emissive: 0x222266 }); c.rotation.set(rand(0, 3), rand(0, 3), 0); }
    wallGrp = new T.Group(); scene.add(wallGrp);
    const walls = []; for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const c = MAP[y][x]; if (c === '#') walls.push([x, y]); if (c === '-') rbox(G, 0.98, 0.15, 0.25, 0xff7ad9, wx(x), 0.5, wz(y), null, 0.05, { emissive: 0xff7ad9, emissiveIntensity: 0.6 }); }
    const wm1 = new T.MeshStandardMaterial({ color: 0x2338c8, roughness: 0.5, emissive: 0x0a1460, emissiveIntensity: 0.5 }), wm2 = new T.MeshStandardMaterial({ color: 0x6f9bff, roughness: 0.3, emissive: 0x3050ff, emissiveIntensity: 0.45 });
    wm1.userData.base = 0x0a1460; wm2.userData.base = 0x3050ff; wallMats = [wm1, wm2];
    const im1 = new T.InstancedMesh(rgeo(G, 0.96, 0.7, 0.96, 0.16, 1), wm1, walls.length), im2 = new T.InstancedMesh(rgeo(G, 0.66, 0.12, 0.66, 0.05, 1), wm2, walls.length);
    const o3 = new T.Object3D(), col = new T.Color();
    walls.forEach(([x, y], i) => { o3.position.set(wx(x), 0.35, wz(y)); o3.updateMatrix(); im1.setMatrixAt(i, o3.matrix); o3.position.y = 0.74; o3.updateMatrix(); im2.setMatrixAt(i, o3.matrix);
      col.setHSL(0.66 - (x + y) / 40 * 0.14, 0.8, 0.3);  col.setHSL(0.6 - (x + y) / 40 * 0.14, 0.95, 0.62);  });
    wallGrp.add(im1, im2);
    for (const [x, y] of [[0, 0], [18, 0], [0, 20], [18, 20]]) { rbox(G, 0.5, 0.5, 0.5, 0xffd23f, wx(x), 1.1, wz(y), null, 0.12, { emissive: 0xffa000, emissiveIntensity: 0.7 }); }
    dotGrp = new T.Group(); scene.add(dotGrp);
    muncher = new T.Group(); scene.add(muncher); blob(G, 0.5, muncher, 0.45);
    const mk = (sign) => { const pv = new T.Group(); pv.position.set(0, 0.5, -0.42); muncher.add(pv);
      rbox(G, 0.88, 0.42, 0.88, 0xffd23f, 0, sign * 0.21, 0.44, pv, 0.16); rbox(G, 0.72, 0.06, 0.72, 0xb3203a, 0, sign * 0.02, 0.46, pv, 0.02);
      for (let i = 0; i < 3; i++) rbox(G, 0.12, 0.1, 0.08, 0xffffff, -0.24 + i * 0.24, sign * 0.06, 0.84, pv, 0.02);
      if (sign > 0) { eye(G, pv, -0.22, 0.36, 0.72, 0.9); eye(G, pv, 0.22, 0.36, 0.72, 0.9); rbox(G, 0.24, 0.06, 0.06, 0x6b3a00, -0.22, 0.54, 0.76, pv, 0.02).rotation.z = 0.25; rbox(G, 0.24, 0.06, 0.06, 0x6b3a00, 0.22, 0.54, 0.76, pv, 0.02).rotation.z = -0.25;
        rbox(G, 0.5, 0.1, 0.5, 0xff4f9a, 0, 0.46, 0.28, pv, 0.04); rbox(G, 0.06, 0.18, 0.06, 0x333344, 0, 0.6, 0.28, pv, 0.02); const pr = rbox(G, 0.5, 0.04, 0.1, 0x2ee6ff, 0, 0.7, 0.28, pv, 0.02); muncher.userData.prop = pr; }
      return pv; };
    upper = mk(1); lower = mk(-1);
    P = { x: 9, y: 15, tx: 9, ty: 15, moving: false, dir: [-1, 0], want: 'left' };
    ghosts = GH.map((d, i) => makeGhost(G, d, i));
    gem = new T.Group(); scene.add(gem); const gm = new T.Mesh(new T.OctahedronGeometry(0.38), new T.MeshStandardMaterial({ color: 0x3fff8a, emissive: 0x16a050, roughness: 0.2, metalness: 0.3, flatShading: true })); gm.position.y = 0.7; gem.add(gm); blob(G, 0.35, gem); gem.position.set(wx(9), 0, wz(11)); gem.visible = false;
    G.onPress(k => {
      if ((k === 'dash' || k === 'act') && boostCd <= 0 && pause <= 0) { boost = 1.5; boostCd = 7.5; G.fx.sfx('dash'); G.fx.flash('#2ee6ff', 0.15); return; }
      if (!DIRS[k]) return; P.want = k; const w = DIRS[k];
      if (P.moving && w[0] === -P.dir[0] && w[1] === -P.dir[1]) { P.tx -= P.dir[0]; P.ty -= P.dir[1]; P.dir = w; }
    });
    G.onResize = () => mzFit(G); mzFit(G);
    buildDots(G); resetActors(); pause = 0; say('');
  },
  start(G) { score = 0; lives = 3; level = 1; chain = 0; boost = 0; boostCd = 0; newLevel(G); },
  idle(G, dt, t) { animate(G, dt, t, true); },
  update(G, dt, t) {
    animate(G, dt, t, false);
    if (pause > 0) { pause -= dt; if (pause <= 0 && pauseFn) { const f = pauseFn; pauseFn = null; f(); } return hud(G); }
    // player
    boost = Math.max(0, boost - dt); boostCd = Math.max(0, boostCd - dt);
    const sp = Math.min(7.6, 6.3 + level * 0.15) * (fright > 0 ? 1.08 : 1) * (boost > 0 ? 1.45 : 1);
    if (boost > 0 && Math.random() < 0.5) burst(G, wx(P.x), 0.4, wz(P.y), 0x2ee6ff, 1, 1, 0.1, 0.35, 0);
    walk(P, dt, sp, choosePlayer);
    const cx = Math.round(P.x), cy = Math.round(P.y), key = (((cx % W) + W) % W) + ',' + cy, dm = dotMap[key];
    if (dm && Math.abs(P.x - cx) + Math.abs(P.y - cy) < 0.45) {
      dotGrp.remove(dm); delete dotMap[key]; burst(G, dm.position.x, 0.4, dm.position.z, dm.userData.big ? 0xffd23f : 0xffe9c4, dm.userData.big ? 18 : 3, dm.userData.big ? 5 : 2.5, dm.userData.big ? 0.16 : 0.08, 0.5); left--; eaten++;
      if (!dm.userData.big) { crumbSfx -= 1; if (crumbSfx <= 0) { G.fx.sfx('step'); crumbSfx = 3; } }
      if (dm.userData.big) { G.fx.sfx('power'); G.fx.flash('#ffd23f', 0.2); G.fx.buzz(30); score += 50; fright = Math.max(1.5, 7 - level * 0.6); chain = 0; reverseAll(); for (const g of ghosts) if (g.st !== 'eyes' && g.st !== 'enter') g.scaredOn = true; }
      else score += 10;
      if (eaten === 70 || eaten === 140) { gem.visible = true; gemT = 9; }
      if (left <= 0) { G.fx.sfx('combo'); G.fx.shake(0.6); pause = 1.8; say('MAZE CLEAR!', 1.6); score += 500; pauseFn = () => { level++; newLevel(G); }; return hud(G); }
    }
    if (gem.visible) { gemT -= dt; if (gemT <= 0) gem.visible = false; else if (Math.abs(P.x - 9) + Math.abs(P.y - 11) < 0.6) { gem.visible = false; burst(G, wx(9), 0.7, wz(11), 0x3fff8a, 20, 5, 0.14); score += 300 * level; say('+' + 300 * level, 0.8); G.fx.sfx('coin'); } }
    // modes
    if (fright > 0) { fright -= dt; if (fright <= 0) for (const g of ghosts) g.scaredOn = false; }
    else { modeT -= dt; if (modeT <= 0) { modeIdx = Math.min(SCHED.length - 1, modeIdx + 1); modeT = SCHED[modeIdx]; reverseAll(); } }
    // ghosts
    const gsp = Math.min(7.4, 5.5 + level * 0.25);
    for (const g of ghosts) {
      if (g.st === 'house') { g.t -= dt; if (g.t <= 0) g.st = 'leave'; continue; }
      let s = g.st === 'eyes' ? 13 : g.st === 'leave' || g.st === 'enter' ? 4 : g.scaredOn ? 3.6 : gsp;
      if (g.st === 'roam' && Math.round(g.y) === 9 && (g.x < 4 || g.x > 14)) s *= 0.55;
      walk(g, dt, s, chooseGhost);
      if (g.st === 'roam' && Math.abs(g.x - P.x) + Math.abs(g.y - P.y) < 0.7) {
        if (g.scaredOn) { g.scaredOn = false; g.st = 'eyes'; chain++; burst(G, wx(g.x), 0.6, wz(g.y), g.col, 22, 6, 0.18, 0.7); const pts = 100 * 2 ** chain; score += pts; say('+' + pts, 0.7); pause = 0.45; G.fx.sfx('hit'); G.fx.shake(0.5); if (chain > 1) G.fx.combo(chain); }
        else { lives--; G.fx.sfx('hurt'); G.fx.shake(1.4); G.fx.flash('#ff3b3b', 0.35); G.fx.buzz(120); P.dying = 1.3; burst(G, wx(P.x), 0.6, wz(P.y), 0xffd23f, 26, 5, 0.16, 1); pause = 1.4; say(lives > 0 ? 'OUCH!' : '', 1.2); pauseFn = () => { if (lives <= 0) G.over(score, 'Caught by the Grumbles!'); else resetActors(); }; break; }
      }
    }
    hud(G);
  },
};
game(OPT); simHook(OPT);
function hud(G) { window.__test = { die() { lives = 1; const g = ghosts[0]; g.st = 'roam'; g.scaredOn = false; g.x = P.x; g.y = P.y; g.tx = g.x; g.ty = g.y; g.moving = false; } }; G.setScore(score, `${score} · ♥${lives} · L${level}` + (boostCd <= 0 ? ' · ⚡' : '')); window.__dbg = { left, lives, level, px: P.x, py: P.y, fright: +fright.toFixed(1) }; }
function animate(G, dt, t, idle) {
  for (const m of dotGrp.children) { const u = m.userData; m.position.y = (u.big ? 0.45 : 0.3) + Math.sin(t * 4 + u.ph) * 0.06; if (u.big) { m.rotation.y = t * 2; m.scale.setScalar(1 + Math.sin(t * 8) * 0.15); } }
  fxStep(dt); if (muncher.userData.prop) muncher.userData.prop.rotation.y = t * (boost > 0 ? 40 : 14);
  if (!(pauseFn && left <= 0) && wallMats[1]) wallMats[1].emissiveIntensity = 0.35 + 0.2 * Math.sin(t * 2.2);
  if (pauseFn && left <= 0) { const f = Math.sin(t * 20) > 0; wallMats[0].emissive.setHex(f ? 0x8899ff : 0x0a1460); }
  muncher.position.set(wx(P.x), 0, wz(P.y));
  if (P.dying > 0) { P.dying -= dt; muncher.rotation.y += dt * 14; muncher.scale.setScalar(Math.max(0.01, P.dying / 1.3)); }
  else { const d = P.dir; const target = Math.atan2(d[0], d[1]); muncher.rotation.y = target; }
  const open = (idle || P.moving || P.dying > 0) ? (Math.sin(t * 18) * 0.5 + 0.5) * 0.65 : 0.25;
  upper.rotation.x = -open; lower.rotation.x = open;
  gem.rotation.y = t * 3; gem.position.y = Math.sin(t * 5) * 0.1;
  for (const g of ghosts) {
    g.g.position.set(wx(g.x), g.st === 'house' ? Math.abs(Math.sin(t * 5 + g.wait)) * 0.25 : 0, wz(g.y));
    const eyesOnly = g.st === 'eyes' || g.st === 'enter';
    g.body.visible = g.top.visible = g.acc.visible = g.ant.visible = g.bulb.visible = !eyesOnly; g.feet.forEach((f, i) => { f.visible = !eyesOnly; f.position.y = 0.12 + Math.sin(t * 16 + i * 1.6) * 0.05; });
    const sc = g.scaredOn && !eyesOnly; g.scared.visible = sc; g.eyes.visible = !sc;
    if (sc) { const flash = fright < 2 && Math.sin(t * 18) > 0; g.mat.color.setHex(flash ? 0xf2f2ff : 0x2a3cff); } else g.mat.color.setHex(g.col);
    g.pupils.forEach(p => { p.position.x = g.dir[0] * 0.05; p.position.y = -0.02 - g.dir[1] * 0.06; });
    g.bulb.position.y = 1.4 + Math.sin(t * 6 + g.wait) * 0.05;
  }
}
