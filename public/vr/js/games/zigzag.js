// Zig Zag — tap to flip the rolling ball's direction and stay on the floating zigzag path.
import { game, T, rand, pick } from '../vr.js?v=1';
import { M } from '../models.js?v=1';
// Shared-look helpers (copied per game file; do not import). Rounded boxes, cached mats, sky dome, particles.
const _gc = {}, _mc = {};
const rgeo = (w, h, d, r) => { const k = w + ',' + h + ',' + d + ',' + r; return _gc[k] || (_gc[k] = new T.RoundedBoxGeometry(w, h, d, 2, Math.max(0.001, Math.min(r, Math.min(w, h, d) / 2 - 0.002)))); };
const mat = (c, o) => { const k = c + (o ? JSON.stringify(o) : ''); return _mc[k] || (_mc[k] = new T.MeshStandardMaterial(Object.assign({ color: c, roughness: 0.62, metalness: 0.02 }, o || {}))); };
function rb(w, h, d, c, x = 0, y = 0, z = 0, parent, r = 0.08, o) { const m = new T.Mesh(rgeo(w, h, d, r), mat(c, o)); m.position.set(x, y, z); if (parent) parent.add(m); return m; }
function skyDome(G, stops, radius = 300) {
  const c = document.createElement('canvas'); c.width = 4; c.height = 256; const g = c.getContext('2d'), gr = g.createLinearGradient(0, 0, 0, 256);
  stops.forEach(([p, col]) => gr.addColorStop(p, col)); g.fillStyle = gr; g.fillRect(0, 0, 4, 256);
  const tx = new T.CanvasTexture(c); tx.colorSpace = T.SRGBColorSpace;
  const m = new T.Mesh(new T.SphereGeometry(radius, 24, 16), new T.MeshBasicMaterial({ map: tx, side: T.BackSide, fog: false, depthWrite: false }));
  m.renderOrder = -1; G.scene.add(m); G.scene.background = null; return m;
}
function blobShadow(parent, r = 1, y = 0.02) { const m = new T.Mesh(new T.CircleGeometry(r, 20), new T.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.28, depthWrite: false })); m.rotation.x = -Math.PI / 2; m.position.y = y; parent.add(m); return m; }
function makeFx(G) {
  const geo = new T.BoxGeometry(1, 1, 1), list = [];
  return {
    burst(p, color, n = 12, sp = 6, size = 0.22, up = 3, life = 0.8) {
      const m = mat(color, { emissive: color, emissiveIntensity: 0.35 });
      for (let i = 0; i < n; i++) { const o = new T.Mesh(geo, m); o.position.copy(p); o.scale.setScalar(size * (0.6 + Math.random() * 0.8));
        o.userData = { v: new T.Vector3((Math.random() - 0.5) * sp, Math.random() * sp * 0.6 + up, (Math.random() - 0.5) * sp), life, max: life, s: o.scale.x };
        G.scene.add(o); list.push(o); }
    },
    update(dt, grav = 14) { for (let i = list.length - 1; i >= 0; i--) { const o = list[i], u = o.userData; u.life -= dt; u.v.y -= grav * dt; o.position.addScaledVector(u.v, dt); o.rotation.x += dt * 6; o.rotation.y += dt * 5;
      o.scale.setScalar(u.s * Math.max(0.01, u.life / u.max)); if (u.life <= 0) { G.scene.remove(o); list.splice(i, 1); } } },
    clear() { for (const o of list) G.scene.remove(o); list.length = 0; },
  };
}
function faceTexture(kind = 'happy', bg = null) {
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
  if (bg) { g.fillStyle = bg; g.fillRect(0, 0, 128, 128); }
  g.fillStyle = '#fff'; g.fillRect(24, 36, 30, 32); g.fillRect(74, 36, 30, 32);
  g.fillStyle = '#141414'; g.fillRect(34, 44, 16, 20); g.fillRect(84, 44, 16, 20); g.fillStyle = '#fff'; g.fillRect(38, 46, 6, 6); g.fillRect(88, 46, 6, 6);
  g.fillStyle = '#141414';
  if (kind === 'mad') { g.save(); g.translate(39, 30); g.rotate(0.35); g.fillRect(-18, -4, 36, 8); g.restore(); g.save(); g.translate(89, 30); g.rotate(-0.35); g.fillRect(-18, -4, 36, 8); g.restore(); g.fillRect(44, 92, 40, 8); }
  else if (kind === 'o') { g.fillRect(52, 84, 24, 24); }
  else { g.fillRect(40, 84, 48, 8); g.fillRect(34, 78, 8, 8); g.fillRect(86, 78, 8, 8); }
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; return t;
}
function facePlane(tex, w, h) { return new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false })); }
function voxTree(parent, x, z, s = 1, y = 0) {
  const g = new T.Group(); g.position.set(x, y, z); g.scale.setScalar(s); parent.add(g);
  rb(0.6, 2, 0.6, 0x7a4a26, 0, 1, 0, g, 0.1);
  const greens = [0x3fb24a, 0x2f9a3d, 0x58c95a];
  rb(2.4, 1.6, 2.4, greens[(x * 7 + z * 3 & 255) % 3], 0, 2.6, 0, g, 0.3); rb(1.7, 1.2, 1.7, greens[(x * 3 + z & 255) % 3], 0, 3.7, 0, g, 0.25); rb(0.9, 0.7, 0.9, 0x6ad86a, 0, 4.5, 0, g, 0.2);
  return g;
}
function voxCloud(parent, x, y, z, s = 1) { const g = new T.Group(); g.position.set(x, y, z); g.scale.setScalar(s); parent.add(g);
  const m = mat(0xffffff, { roughness: 1, emissive: 0xffffff, emissiveIntensity: 0.25 });
  for (const [a, b, c, w] of [[0, 0, 0, 2.4], [1.6, -0.2, 0.2, 1.8], [-1.5, -0.3, 0, 1.6], [0.5, 0.8, 0, 1.5]]) { const o = new T.Mesh(rgeo(w, w * 0.7, w * 0.8, 0.3), m); o.position.set(a, b, c); g.add(o); }
  return g; }
function voxRock(parent, x, y, z, s = 1, c = 0x8a8fa8) { const g = new T.Group(); g.position.set(x, y, z); g.scale.setScalar(s); parent.add(g);
  rb(1.4, 0.9, 1.2, c, 0, 0.45, 0, g, 0.25); rb(0.8, 0.6, 0.8, 0xa3a8c0, 0.4, 0.9, 0.1, g, 0.2); return g; }

const PAL = [[0x7fe3ff, 0x3a8fc0], [0xffb36b, 0xc0703a], [0xb69bff, 0x6a4fc0], [0x8af0a0, 0x3aa060], [0xff8fb8, 0xc04a78], [0xffe27a, 0xc09a30]];
let perfect = 0, trailT = 0, trail = null, trailI = 0, GG, tiles, cellMap, head, hdir, segLeft, pathIdx, ball, ballMesh, eyes, dir, px, pz, py, vy, speed, score, gemsGot, curIdx, falling, fallT, decor, fx, camT, shadow, started;
const key = (i, j) => i + ',' + j;
function tileMesh(idx) {
  const g = new T.Group(), p = PAL[Math.floor(idx / 40) % PAL.length];
  rb(1, 0.3, 1, p[0], 0, -0.15, 0, g, 0.08);
  rb(0.92, 2.6, 0.92, p[1], 0, -1.6, 0, g, 0.06);
  rb(0.7, 0.6, 0.7, 0x6b4a2a, 0, -3.1, 0, g, 0.1);
  return g;
}
function addTile(G, i, j) {
  const idx = pathIdx++, m = tileMesh(idx); m.position.set(i, 0, j); G.scene.add(m);
  const t = { i, j, idx, m, vy: 0, drop: false, gem: null };
  if (idx > 12 && Math.random() < 0.13) { const gm = M.gem(0xff4f9a); gm.scale.setScalar(0.5); gm.position.set(i, 0.55, j); G.scene.add(gm); t.gem = gm; }
  m.position.y = -6; m.userData.rise = true;
  tiles.push(t); cellMap.set(key(i, j), t);
}
function extend(G) {
  // head walks +x (dir 0) or -z (dir 1); keep the path inside a diagonal band
  if (segLeft <= 0) { hdir = 1 - hdir; segLeft = 1 + Math.floor(Math.random() * Math.random() * 6); const band = head[0] + head[1]; if (band > 3) hdir = 1; if (band < -3) hdir = 0; }
  if (hdir === 0) head[0]++; else head[1]--;
  segLeft--; addTile(G, head[0], head[1]);
}
function buildDecor(G) {
  decor = [];
  for (let k = 0; k < 12; k++) { const g = new T.Group();
    const w = rand(2.5, 5); rb(w, 0.8, w * rand(0.7, 1.2), 0x5cc85a, 0, 0, 0, g, 0.3); rb(w * 0.85, 1.6, w * 0.8, 0x8a5a33, 0, -1.1, 0, g, 0.3); rb(w * 0.5, 1.2, w * 0.5, 0x6b4426, 0, -2.4, 0, g, 0.25);
    if (Math.random() < 0.8) { const tr = (Math.random() < 0.5 ? M.tree : M.pine)(); tr.position.set(rand(-0.6, 0.6), 0.4, rand(-0.5, 0.5)); tr.scale.setScalar(rand(0.6, 0.9)); g.add(tr); }
    if (Math.random() < 0.5) { const r = M.rock({ r: 0.4 }); r.position.set(w * 0.3, 0.4, 0.3); g.add(r); }
    place(g, k * 6 - 30, true); G.scene.add(g); decor.push(g); }
  for (let k = 0; k < 10; k++) { const c = M.cloud(); c.scale.setScalar(rand(1.2, 2.2)); c.userData.cloud = true; place(c, k * 7 - 30, true); G.scene.add(c); decor.push(c); }
}
function place(o, along, init) { // position relative to ball's diagonal progress
  const side = (Math.random() < 0.5 ? -1 : 1) * rand(6, 16), base = init ? 0 : (px - pz) / 2;
  const a = base + along; o.position.set(a + side * 0.7, o.userData.cloud ? rand(-6, -2) : rand(-12, -6), -a + side * 0.7);
}
game({
  id: 'zigzag', title: 'Zig Zag', sky: 0x9fd8ff, tapIsAct: true, fov: 42,
  howto: 'The ball rolls by itself. Tap, click or press any key to switch direction.<br>Stay on the path, grab pink gems, don\u2019t fall off the edge!<br>Turn right in the middle of a tile for a <b>PERFECT</b> bonus — chain them!',
  keys: '[Space] / [Enter] / any arrow switch direction',
  init(G) {
    skyDome(G, [[0, '#4aa8ff'], [0.5, '#9fd8ff'], [0.75, '#ffe1f0'], [1, '#ffc4a8']]);
    G.scene.fog = new T.Fog(0xcfe6ff, 22, 60);
    fx = makeFx(G);
    ball = new T.Group(); G.scene.add(ball);
    ballMesh = new T.Mesh(new T.SphereGeometry(0.3, 24, 16), mat(0xffffff, { roughness: 0.25 })); ball.add(ballMesh);
    const band = new T.Mesh(new T.TorusGeometry(0.3, 0.05, 8, 24), mat(0xff4f9a)); ballMesh.add(band);
    shadow = blobShadow(G.scene, 0.32);
    tiles = []; cellMap = new Map();
    buildDecor(G);
    GG = G;
    G.onPress(() => flip(G));
    addEventListener('keydown', e => { if (G.state === 'play' && !e.repeat && !['Space', 'Enter', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'KeyA', 'KeyD', 'KeyW', 'KeyS', 'KeyE', 'KeyQ', 'KeyF', 'KeyR', 'KeyM'].includes(e.code) && e.key.length === 1) flip(G); });
    reset(G); camT = new T.Vector3();
    G.onResize = () => {}; window.__dbg = {};
  },
  start(G) { reset(G); },
  idle(G, dt, t) { fx.update(dt); ball.position.y = 0.3 + Math.abs(Math.sin(t * 3)) * 0.25; cam(G, dt, true); for (const tl of tiles) rise(tl, dt); },
  update(G, dt, t) {
    fx.update(dt);
    speed = Math.min(9, 3.6 + curIdx * 0.025);
    const step = speed * dt;
    if (!falling) {
      if (dir === 0) px += step; else pz -= step;
      ballMesh.rotation[dir === 0 ? 'z' : 'x'] += (dir === 0 ? -1 : -1) * step / 0.3;
      const t0 = cellMap.get(key(Math.round(px), Math.round(pz)));
      if (!t0 || t0.drop && t0.m.position.y < -0.4) { falling = true; fallT = 0; vy = 0; }
      else { if (t0.idx > curIdx) { score += t0.idx - curIdx; curIdx = t0.idx; G.setScore(score); }
        if (t0.gem && Math.hypot(px - t0.i, pz - t0.j) < 0.5) { fx.burst(t0.gem.position, 0xff4f9a, 14, 5, 0.12, 2, 0.6); G.fx.sfx('coin'); G.fx.pop('+3', t0.i, 1.3, t0.j, '#ff7ab8'); G.scene.remove(t0.gem); t0.gem = null; score += 3; gemsGot++; G.setScore(score); } }
    } else { if (fallT === 0) { G.fx.sfx('hurt'); G.fx.shake(0.8); } vy -= 26 * dt; py += vy * dt; fallT += dt; ballMesh.rotation.x += dt * 5; if (fallT > 0.9) { G.over(score, 'Off the edge!'); } }
    ball.position.set(px, py, pz); shadow.visible = !falling; shadow.position.set(px, 0.01, pz);
    while (pathIdx < curIdx + 40) extend(G);
    for (let k = tiles.length - 1; k >= 0; k--) { const tl = tiles[k]; rise(tl, dt);
      if (!tl.drop && tl.idx < curIdx - 3 && curIdx > 12) { tl.drop = true; }
      if (tl.drop) { tl.vy -= 20 * dt; tl.m.position.y += tl.vy * dt; tl.m.rotation.x += dt * 0.8; if (tl.gem) tl.gem.position.y += tl.vy * dt;
        if (tl.m.position.y < -22) { G.scene.remove(tl.m); if (tl.gem) G.scene.remove(tl.gem); cellMap.delete(key(tl.i, tl.j)); tiles.splice(k, 1); } } }
    for (const tl of tiles) if (tl.gem) { tl.gem.rotation.y += dt * 3; if (!tl.drop) tl.gem.position.y = 0.55 + Math.sin(t * 4 + tl.idx) * 0.12; }
    ballMesh.scale.lerp(new T.Vector3(1, 1, 1), Math.min(1, dt * 10));
    if (!trail) { trail = []; const tg = new T.BoxGeometry(0.12, 0.12, 0.12); for (let i = 0; i < 8; i++) { const m = new T.Mesh(tg, new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0 })); G.scene.add(m); trail.push(m); } }
    trailT -= dt; if (!falling && trailT <= 0) { trailT = 0.07; const m = trail[trailI++ % 8]; m.position.set(px, 0.12, pz); m.material.color.setHex(perfect >= 3 ? 0xffd23f : 0xffffff); m.material.opacity = 0.8; m.scale.setScalar(1); }
    for (const m of trail) if (m.material.opacity > 0) { m.material.opacity = Math.max(0, m.material.opacity - dt * 2.2); m.scale.multiplyScalar(1 - dt * 1.5); }
    const prog = (px - pz) / 2;
    for (const o of decor) { const op = (o.position.x - o.position.z) / 2; if (op < prog - 26) place(o, 34 + rand(0, 10), false); }
    cam(G, dt, false);
    window.__dbg = { curIdx, dir, px: +px.toFixed(2), pz: +pz.toFixed(2), falling, score, perfect, next: nextTurn() };
  },
});
function flip(G) {
  if (falling) return; dir = 1 - dir; started = true;
  const d = dir === 1 ? Math.abs(px - Math.round(px)) : Math.abs(pz - Math.round(pz));
  if (d < 0.14) { perfect++; const b = Math.min(5, perfect); score += b; G.setScore(score); G.fx.sfx(perfect >= 3 ? 'combo' : 'select'); G.fx.pop('PERFECT +' + b, px, 1.2, pz, '#ffd23f');
    fx.burst(new T.Vector3(px, 0.1, pz), 0xffd23f, 6, 3, 0.1, 1.5, 0.4); if (perfect >= 3) G.fx.combo(perfect); }
  else { perfect = 0; G.fx.sfx('tap'); }
  ballMesh.scale.set(1.25, 0.8, 1.25);
}
function nextTurn() { // for the automated test: steps until the path turns
  const c = cellMap.get(key(Math.round(px), Math.round(pz))); if (!c) return null; const nx = dir === 0 ? [c.i + 1, c.j] : [c.i, c.j - 1];
  return cellMap.has(key(nx[0], nx[1])) ? 'go' : 'turn';
}
function rise(tl, dt) { if (tl.m.userData.rise) { tl.m.position.y += (0 - tl.m.position.y) * Math.min(1, dt * 7); if (tl.m.position.y > -0.01) { tl.m.position.y = 0; tl.m.userData.rise = false; } } }
function cam(G, dt, idle) {
  const tx = px, tz = pz; camT.lerp(new T.Vector3(tx, 0, tz), idle ? 1 : Math.min(1, dt * 4));
  const d = G.aspect < 0.8 ? 1.35 : 1;
  G.camera.position.set(camT.x - 7 * d, 11 * d, camT.z + 7 * d); G.camera.lookAt(camT.x + 1.5, 0, camT.z - 1.5);
}
function reset(G) {
  for (const t of tiles) { G.scene.remove(t.m); if (t.gem) G.scene.remove(t.gem); }
  tiles = []; cellMap = new Map(); pathIdx = 0; head = [1, 0]; hdir = 0; segLeft = 4;
  for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) addTile(G, i, j);
  for (const t of tiles) { t.m.position.y = 0; t.m.userData.rise = false; }
  while (pathIdx < 45) extend(G);
  for (const t of tiles) { t.m.position.y = 0; t.m.userData.rise = false; }
  perfect = 0; dir = 0; px = 0; pz = 0; py = 0.3; vy = 0; speed = 3.6; score = 0; gemsGot = 0; curIdx = 8; falling = false; started = false;
  if (fx) fx.clear(); if (camT) camT.set(0, 0, 0);
  ball.position.set(0, 0.3, 0);
}
