// Color Hop — tap to hop up through spinning rings, only through the part that matches your color.
import { game, rand, pick } from '../vr.js?v=1';
// ---- local visual helpers (self-contained) ----
const _geo = {}, _mat = {};
function rgeo(T, w, h, d, r) { const k = w + ',' + h + ',' + d + ',' + r; return _geo[k] || (_geo[k] = new T.RoundedBoxGeometry(w, h, d, 2, Math.min(r, w / 2 - 0.001, h / 2 - 0.001, d / 2 - 0.001))); }
function lmat(T, color, emi) { const k = color + ':' + (emi || 0); return _mat[k] || (_mat[k] = new T.MeshLambertMaterial({ color, emissive: emi || 0 })); }
// rounded voxel part
function rb(G, w, h, d, color, x = 0, y = 0, z = 0, parent, r = 0.12, emi) {
  const m = new G.T.Mesh(rgeo(G.T, w, h, d, r), lmat(G.T, color, emi)); m.position.set(x, y, z); (parent || G.scene).add(m); return m;
}
// googly eyes facing +z of parent
function eyes(G, parent, x, y, z, gap, s = 0.3) {
  const T = G.T, out = [];
  for (const sx of [-1, 1]) { const e = rb(G, s, s * 1.15, s * 0.5, 0xffffff, x + sx * gap / 2, y, z, parent, s * 0.2);
    const p = rb(G, s * 0.55, s * 0.62, s * 0.2, 0x15151f, 0, -s * 0.08, s * 0.22, e, s * 0.12);
    rb(G, s * 0.18, s * 0.18, s * 0.08, 0xffffff, s * 0.12, s * 0.12, s * 0.1, p, 0.02); out.push(e); }
  return out;
}
// gradient sky dome (follow camera each frame with sky.position.copy(camera.position))
function skyDome(G, top, mid, bot) {
  const T = G.T, c = document.createElement('canvas'); c.width = 4; c.height = 256; const g = c.getContext('2d');
  const gr = g.createLinearGradient(0, 0, 0, 256); gr.addColorStop(0, top); gr.addColorStop(0.5, mid); gr.addColorStop(1, bot || mid); g.fillStyle = gr; g.fillRect(0, 0, 4, 256);
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace;
  const m = new T.Mesh(new T.SphereGeometry(280, 24, 16), new T.MeshBasicMaterial({ map: t, side: T.BackSide, fog: false, depthWrite: false }));
  m.renderOrder = -1; G.scene.add(m); return m;
}
let _shGeo, _shMat;
function blobShadow(G, r, parent, op = 0.28) {
  const T = G.T; _shGeo = _shGeo || new T.CircleGeometry(1, 18); _shMat = _shMat || new T.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: op, depthWrite: false });
  const m = new T.Mesh(_shGeo, _shMat); m.rotation.x = -Math.PI / 2; m.scale.setScalar(r); (parent || G.scene).add(m); return m;
}
// particle bursts: one InstancedMesh pool
function particles(G, max = 260, size = 0.25) {
  const T = G.T, im = new T.InstancedMesh(new T.BoxGeometry(size, size, size), new T.MeshBasicMaterial({ color: 0xffffff }), max);
  im.frustumCulled = false; G.scene.add(im); const P = [], d = new T.Object3D(), col = new T.Color();
  for (let i = 0; i < max; i++) { P.push({ life: 0, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, s: 1 }); im.setColorAt(i, col.set(0xffffff)); }
  let next = 0;
  const api = {
    mesh: im, grav: 14,
    burst(x, y, z, color, n = 12, sp = 6, up = 4, s = 1) { for (let k = 0; k < n; k++) { const p = P[next]; im.setColorAt(next, col.set(Array.isArray(color) ? color[k % color.length] : color)); next = (next + 1) % max;
      p.life = 0.6 + Math.random() * 0.5; p.x = x; p.y = y; p.z = z; const a = Math.random() * 6.283, v = sp * (0.4 + Math.random() * 0.6);
      p.vx = Math.cos(a) * v; p.vz = Math.sin(a) * v; p.vy = up * (0.5 + Math.random()); p.s = s * (0.6 + Math.random() * 0.8); } im.instanceColor.needsUpdate = true; },
    clear() { for (const p of P) p.life = 0; },
    update(dt) { for (let i = 0; i < max; i++) { const p = P[i];
      if (p.life > 0) { p.life -= dt; p.vy -= api.grav * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; const s = Math.max(0, Math.min(1, p.life * 2)) * p.s; d.position.set(p.x, p.y, p.z); d.rotation.set(p.life * 7, p.life * 5, 0); d.scale.set(s, s, s); }
      else { d.position.set(0, -999, 0); d.scale.set(0.001, 0.001, 0.001); }
      d.updateMatrix(); im.setMatrixAt(i, d.matrix); } im.instanceMatrix.needsUpdate = true; },
  };
  return api;
}
function cloud(G, x, y, z, s = 1, parent) {
  const g = new G.T.Group(); g.position.set(x, y, z); g.scale.setScalar(s);
  rb(G, 3, 1.2, 1.6, 0xffffff, 0, 0, 0, g, 0.5); rb(G, 1.8, 1.4, 1.4, 0xf4f7ff, -0.6, 0.6, 0, g, 0.5); rb(G, 1.4, 1, 1.2, 0xffffff, 0.9, 0.45, 0.1, g, 0.4);
  (parent || G.scene).add(g); return g;
}
function tree(G, x, z, s = 1, parent, c1 = 0x3fae4a, c2 = 0x2e8b3d) {
  const g = new G.T.Group(); g.position.set(x, 0, z); g.scale.setScalar(s);
  rb(G, 0.5, 1.4, 0.5, 0x8a5a33, 0, 0.7, 0, g, 0.08); rb(G, 1.8, 1.2, 1.8, c1, 0, 1.9, 0, g, 0.25); rb(G, 1.2, 0.9, 1.2, c2, 0, 2.8, 0, g, 0.22);
  (parent || G.scene).add(g); return g;
}
// ---- end helpers ----
// test hook: advance game logic quickly without rendering (used by headless tests only)
function testHook(G, O) { window.__tick = (n, dt = 1 / 30) => { for (let i = 0; i < n && G.state === 'play'; i++) O.update(G, dt, performance.now() / 1000 + i * dt); return G.state; }; }

const COLS = [0x21e6ff, 0xff3da8, 0xffd23f, 0x8a5cff], BR = 0.36, GAP = 10;
let slowT = 0, slowCh = 0, bubble, bgp, halo, ball, bmat, by, vy, color, obs, world, camY, score, nextY, sky, pfx, started, msgEl, msgT, cubeGeo, cmats, trail, deadT, bface;
function say(t, c = '#fff') { msgEl.textContent = t; msgEl.style.color = c; msgEl.style.opacity = 1; msgT = 0.9; }
function setColor(i) { color = i; bmat.color.set(COLS[i]); bmat.emissive.set(COLS[i]).multiplyScalar(0.35); }
// ring of voxel cubes split in 4 colored arcs
function mkRing(G, y, R, speed, offset) {
  const T = G.T, g = new T.Group(); g.position.y = y; world.add(g);
  const n = Math.round(R * 11), cols = [0, 1, 2, 3].sort(() => Math.random() - 0.5);
  for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2, q = Math.floor(i / n * 4); const m = new T.Mesh(cubeGeo, cmats[cols[q]]); m.position.set(Math.cos(a) * R, Math.sin(a) * R, 0); m.rotation.z = a; g.add(m); }
  const o = { kind: 'ring', g, y, R, speed, cols, rot: offset || 0 }; obs.push(o); return o;
}
function mkBars(G, y, speed) {
  const T = G.T, g = new T.Group(); g.position.y = y; world.add(g); const cols = [0, 1, 2, 3].sort(() => Math.random() - 0.5), segW = 3;
  for (let rep = 0; rep < 4; rep++) for (let c = 0; c < 4; c++) for (let k = 0; k < 6; k++) { const m = new T.Mesh(cubeGeo, cmats[cols[c]]); m.position.x = (rep * 4 + c) * segW + k * (segW / 6) - 24 + segW / 12; g.add(m); }
  const o = { kind: 'bars', g, y, speed, cols, segW, off: rand(0, 12) }; obs.push(o); return o;
}
function mkSwitch(G, y) {
  const T = G.T, g = new T.Group(); g.position.y = y; world.add(g);
  for (let q = 0; q < 4; q++) { const m = new T.Mesh(new T.SphereGeometry(0.42, 12, 8, q * Math.PI / 2, Math.PI / 2), cmats[q]); g.add(m); }
  const o = { kind: 'switch', g, y, used: false }; obs.push(o); return o;
}
function mkStar(G, y) {
  const T = G.T, g = new T.Group(); g.position.y = y; world.add(g);
  const m = new T.Mesh(new T.OctahedronGeometry(0.45, 0), new T.MeshLambertMaterial({ color: 0xffffff, emissive: 0x777777 })); m.scale.set(1, 1.3, 0.5); g.add(m);
  const o = { kind: 'star', g, y, used: false }; obs.push(o); return o;
}
function spawnSection(G) {
  const y = nextY, lvl = Math.min(1, score / 30), r = Math.random();
  if (r < 0.55 || score < 2) { const o = mkRing(G, y, rand(2.6, 3.2), (Math.random() < 0.5 ? 1 : -1) * rand(1.0, 1.4 + lvl), rand(0, 6)); mkStar(G, y); if (Math.random() < 0.25 + lvl * 0.3) { mkRing(G, y, o.R + 0.9, -o.speed * 0.8, rand(0, 6)); } }
  else if (r < 0.8) { mkBars(G, y - 1.2, rand(2.5, 3.5 + lvl * 2)); mkBars(G, y + 1.2, -rand(2.5, 3.5 + lvl * 2)); mkStar(G, y); }
  else { const o = mkRing(G, y, 2.6, rand(1.2, 1.8 + lvl), 0); mkRing(G, y + 5.6, 2.6, -o.speed, Math.PI); mkStar(G, y); mkStar(G, y + 5.6); nextY += 5.6; }
  mkSwitch(G, nextY + GAP / 2);
  nextY += GAP;
}
function colorAt(o, worldAng) { const local = (((worldAng - o.rot) % (Math.PI * 2)) + Math.PI * 4) % (Math.PI * 2); return o.cols[Math.floor(local / (Math.PI / 2)) % 4]; }
let O; const G0 = game(O = {
  id: 'colorhop', title: 'Color Hop', sky: 0x14102a, fov: 50, tapIsAct: true,
  howto: 'Tap, click or press Space to hop. Pass only through the part of each ring that matches your color!<br>Grab stars for points. Touch a rainbow orb to change color. Every 5 stars charge SLOW-MO: press Shift (or ⏩) to slow the rings for 3 s.',
  keys: '[Space] / [W] / [↑] hop · [Shift] slow-mo when charged',
  padR: ['dash', 'act'],
  init(G) {
    const { T, scene } = G;
    sky = skyDome(G, '#0b0a2e', '#2a1a66', '#5a2a7a'); pfx = particles(G, 240, 0.18); pfx.grav = 8;
    cubeGeo = new T.RoundedBoxGeometry(0.46, 0.46, 0.46, 2, 0.1); cmats = COLS.map(c => new T.MeshLambertMaterial({ color: c, emissive: new T.Color(c).multiplyScalar(0.45) }));
    world = new T.Group(); scene.add(world);
    // background: starfield, parallax voxel planets, drifting cubes
    bgp = new T.Group(); scene.add(bgp);
    const sg = new T.BoxGeometry(0.12, 0.12, 0.12), stars = new T.InstancedMesh(sg, new T.MeshBasicMaterial({ color: 0xffffff }), 260), dm = new T.Object3D();
    for (let i = 0; i < 260; i++) { dm.position.set(rand(-40, 40), rand(-30, 260), rand(-45, -30)); dm.scale.setScalar(rand(0.6, 2.2)); dm.updateMatrix(); stars.setMatrixAt(i, dm.matrix); } bgp.add(stars);
    for (let i = 0; i < 14; i++) { const pl = new T.Group(), r = rand(1.8, 4.5), c = pick([0xff6fae, 0x6fd3ff, 0xffd23f, 0x9a7bff, 0x4dffc0]); pl.position.set(pick([-1, 1]) * rand(14, 26), i * 18 + rand(-4, 4), rand(-48, -34)); bgp.add(pl);
      rb(G, r * 2, r * 2, r * 2, c, 0, 0, 0, pl, r * 0.7, new T.Color(c).multiplyScalar(0.15).getHex()); rb(G, r * 0.6, r * 0.5, 0.2, new T.Color(c).multiplyScalar(0.7).getHex(), r * 0.3, r * 0.4, r, pl, 0.15);
      if (Math.random() < 0.5) { const ring = rb(G, r * 3.4, 0.2, r * 3.4, 0xfff2d6, 0, 0, 0, pl, 0.1); ring.rotation.set(0.5, 0, 0.3); ring.scale.z = 0.35; }
      pl.rotation.set(rand(-0.4, 0.4), rand(0, 3), rand(-0.3, 0.3)); }
    for (let i = 0; i < 90; i++) { const s = rand(0.3, 1.0); const m = new T.Mesh(cubeGeo, new T.MeshBasicMaterial({ color: pick(COLS), transparent: true, opacity: 0.28 })); m.scale.setScalar(s * 2); m.position.set(rand(-18, 18), rand(-10, 300), rand(-16, -7)); m.rotation.set(rand(0, 3), rand(0, 3), 0); bgp.add(m); }
    // glow halo behind the ball
    halo = new T.Mesh(new T.CircleGeometry(0.9, 20), new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.25, depthWrite: false })); halo.position.z = -0.4; scene.add(halo);
    ball = new T.Group(); scene.add(ball); bmat = new T.MeshLambertMaterial({ color: 0xffffff });
    ball.add(new T.Mesh(new T.SphereGeometry(BR, 20, 14), bmat));
    bface = new T.Group(); bface.position.set(0, 0.04, BR * 0.9); ball.add(bface); eyes(G, bface, 0, 0, 0, 0.22, 0.13);
    bubble = new T.Mesh(new T.RingGeometry(0.62, 0.72, 28), new T.MeshBasicMaterial({ color: 0x9ff7ff, transparent: true, opacity: 0.7, depthWrite: false })); bubble.visible = false; scene.add(bubble);
    G.onPress(k => { if (k === 'dash' && slowCh >= 5 && slowT <= 0) { slowCh = 0; slowT = 3; G.fx.sfx('power'); G.fx.flash('#9ff7ff', 0.25); say('SLOW-MO', '#9ff7ff'); } });
    G.onPress(k => { if (k === 'act' || k === 'up') { G.fx.sfx('jump'); vy = 8.4; started = true; ball.scale.set(0.85, 1.2, 0.85); pfx.burst(0, by - 0.3, 0, COLS[color], 3, 1.5, -1, 0.5); } });
    msgEl = document.createElement('div'); msgEl.style.cssText = 'position:fixed;top:22%;left:0;right:0;text-align:center;font:900 26px system-ui;text-shadow:0 0 14px rgba(255,255,255,.5);opacity:0;transition:opacity .3s;pointer-events:none;z-index:5';
    document.body.append(msgEl);
    this.reset(G); msgT = 0;
  },
  reset(G) {
    G.clear(world); obs = []; by = 0; vy = 0; camY = 0; score = 0; nextY = 7; started = false; deadT = 0;
    setColor((Math.random() * 4) | 0);
    for (let i = 0; i < 5; i++) spawnSection(G);
    // first ring: make sure bottom arc matches starting colour so the first pass is fair-ish (any is fine; ring spins)
    ball.position.set(0, 0, 0); ball.visible = true;
    // starting ledge
    const ledge = new G.T.Group(); world.add(ledge); for (let i = -3; i <= 3; i++) { const m = new G.T.Mesh(cubeGeo, new G.T.MeshLambertMaterial({ color: 0x3a3366 })); m.position.set(i * 0.5, -BR - 0.25, 0); ledge.add(m); }
  },
  start(G) { this.reset(G); pfx.clear(); slowT = 0; slowCh = 0; },
  idle(G, dt, t) { if (G.state !== 'over') ball.position.y = Math.abs(Math.sin(t * 3)) * 0.4; spin(dt); cam(G, dt); pfx.update(dt); },
  update(G, dt, t) {
    if (started) { vy -= 22 * dt; by += vy * dt; if (by < 0 && camY < 1) { by = 0; vy = 0; } }
    ball.position.y = by; ball.scale.x += (1 - ball.scale.x) * Math.min(1, dt * 10); ball.scale.y += (1 - ball.scale.y) * Math.min(1, dt * 10); ball.scale.z = ball.scale.x;
    slowT = Math.max(0, slowT - dt); spin(slowT > 0 ? dt * 0.35 : dt); bubble.visible = slowT > 0; bubble.position.set(0, by, 0.3); bubble.rotation.z += dt * 3; bubble.scale.setScalar(1 + Math.sin(t * 10) * 0.06);
    // collisions
    for (let i = obs.length - 1; i >= 0; i--) { const o = obs[i];
      if (o.kind === 'ring') { const t1 = o.y + o.R, t2 = o.y - o.R, th = 0.23 + BR;
        if (Math.abs(by - t1) < th && colorAt(o, Math.PI / 2) !== color) return die(G);
        if (Math.abs(by - t2) < th && colorAt(o, -Math.PI / 2) !== color) return die(G); }
      else if (o.kind === 'bars') { if (Math.abs(by - o.y) < 0.23 + BR) { const span = o.segW * 4, x = (((0 - o.g.position.x + 24) % span) + span) % span; const c = o.cols[Math.floor(x / o.segW) % 4]; if (c !== color) return die(G); } }
      else if (o.kind === 'switch' && !o.used && Math.abs(by - o.y) < 0.8) { o.used = true; let n; do { n = (Math.random() * 4) | 0; } while (n === color); setColor(n); world.remove(o.g); pfx.burst(0, o.y, 0, COLS, 16, 4, 2, 0.8); G.fx.sfx('select'); }
      else if (o.kind === 'star' && !o.used && Math.abs(by - o.y) < 0.8) { o.used = true; score++; if (slowT <= 0) slowCh = Math.min(5, slowCh + 1); if (slowCh === 5 && slowT <= 0) say('Slow-mo ready! Shift', '#9ff7ff'); G.fx.sfx('coin'); G.fx.pop('+1', innerWidth / 2, innerHeight * 0.45, '#ffd23f'); if (score % 5 === 0) G.fx.combo(score); world.remove(o.g); pfx.burst(0, o.y, 0, [0xffffff, COLS[color]], 12, 4, 3, 0.7); if (score % 10 === 0) say(score + ' stars!', '#ffd23f'); }
      if (o.y < camY - 14) { world.remove(o.g); obs.splice(i, 1); }
    }
    if (nextY < by + 40) spawnSection(G);
    if (started && by < camY - 7.5) return die(G, 'Fell off the screen!');
    cam(G, dt);
    if (Math.random() < 0.5) pfx.burst(0, by - 0.2, 0, COLS[color], 1, 0.3, -0.5, 0.4);
    pfx.update(dt); G.setScore(score, `${score}${slowT > 0 ? ' · SLOW' : slowCh >= 5 ? ' · SLOW READY' : ''}`);
    if (msgT > 0) { msgT -= dt; if (msgT <= 0) msgEl.style.opacity = 0; }
    const nr = obs.filter(o => o.kind === 'ring' && o.y + o.R > by - 0.6).sort((a, b) => a.y - b.y)[0];
    const nb = obs.filter(o => o.kind === 'bars' && o.y > by - 0.6).sort((a, b) => a.y - b.y)[0];
    window.__dbg = { by: +by.toFixed(2), vy: +vy.toFixed(1), score, color, obs: obs.length, ring: nr ? { lo: +(nr.y - nr.R).toFixed(2), hi: +(nr.y + nr.R).toFixed(2), cb: colorAt(nr, -Math.PI / 2), ct: colorAt(nr, Math.PI / 2) } : null, bar: nb ? +nb.y.toFixed(2) : null };
  },
});
function die(G, msg) { G.fx.sfx('boom'); G.fx.shake(1.3); G.fx.flash('#ff3da8', 0.35); G.fx.buzz(120); if (bubble) bubble.visible = false; ball.visible = false; pfx.burst(0, by, 0, COLS, 40, 7, 4, 1.2); G.over(score, msg || 'Wrong color!'); }
function spin(dt) { for (const o of obs) { if (o.kind === 'ring') { o.rot += o.speed * dt; o.g.rotation.z = o.rot; } else if (o.kind === 'bars') { o.off += o.speed * dt; const span = o.segW * 4; o.g.position.x = ((o.off % span) + span) % span - span; } else if (o.kind === 'switch' || o.kind === 'star') o.g.rotation.y += dt * 2; } }
function cam(G, dt) { if (by > camY) camY += (by - camY) * Math.min(1, dt * 6); const d = G.aspect < 0.8 ? 1.5 : 1; G.camera.position.set(0, camY + 1, 15 * d); G.camera.lookAt(0, camY + 1.5, 0); sky.position.copy(G.camera.position); bgp.position.y = camY * 0.55; halo.position.y = by; halo.material.color.setHex(COLS[color]); }
window.__ch = () => ({ obs, by, vy, color, camY, BR, colorAt });
testHook(G0, O);
