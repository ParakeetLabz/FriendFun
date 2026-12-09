// Sky Roll — steer a rolling ball down an endless floating track. Dodge the gaps, fly off the ramps.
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

const COLS = 5, CW = 2, RL = 2, AHEAD = 70, MAXI = AHEAD * COLS + 20;
const PALS = [[0x7fe3ff, 0x5cc0f0, 0x3a7fb0], [0xffb36b, 0xff9248, 0xb0602a], [0xb69bff, 0x9a7cff, 0x5a40b0], [0x8af0a0, 0x5cd47a, 0x2f8a4a], [0xff8fb8, 0xff6a9e, 0xa83a64]];
let rows, rowBase, safe, pat, patLeft, tilesIM, edgeIM, rampIM, ball, ballM, shadow, x, y, z, vx, vy, speed, dist, orbs, falling, fallT, coins, decor, fx, steerTouch, camX, tmpM, tmpQ, tmpS, tmpP, tmpC, tmpE, flash;
function genRow() {
  const k = rowBase + rows.length; let cells = [1, 1, 1, 1, 1], orb = -1;
  if (patLeft <= 0) { const r = Math.random(), d = Math.min(1, k / 300);
    pat = k < 14 ? 'open' : r < 0.2 ? 'open' : r < 0.45 ? 'holes' : r < 0.62 + d * 0.05 ? 'narrow' : r < 0.82 ? 'ramp' : 'split';
    patLeft = { open: 6, holes: 14, narrow: 12, ramp: 18, split: 12 }[pat] + Math.floor(rand(0, 6)); rows.patStart = patLeft; }
  const pos = rows.patStart - patLeft;
  if (pat === 'holes') { cells = cells.map((c, i) => (i === safe || Math.random() > 0.34 + Math.min(0.2, k / 1500)) ? 1 : 0); cells[safe] = 1; if (pos % 3 === 2 && Math.random() < 0.7) { safe = Math.max(0, Math.min(4, safe + pick([-1, 1]))); cells[safe] = 1; } }
  else if (pat === 'narrow') { cells = [0, 0, 0, 0, 0]; cells[safe] = 1; if (pos % 3 === 2) { const ns = Math.max(0, Math.min(4, safe + pick([-1, 1]))); cells[ns] = 1; safe = ns; } }
  else if (pat === 'split') { cells = [1, 0, 0, 0, 1]; if (pos < 2) cells = [1, 1, 1, 1, 1]; safe = safe < 2 ? 0 : 4; if (pos === 0) safe = pick([0, 4]); cells[2] = pos === 6 ? 1 : 0; }
  else if (pat === 'ramp') { const gap = speed > 20 ? 3 : 2; cells = pos === 3 ? [2, 2, 2, 2, 2] : pos > 3 && pos <= 3 + gap ? [0, 0, 0, 0, 0] : [1, 1, 1, 1, 1]; if (pos > 3 && pos <= 3 + gap) orb = 2; }
  if (pat !== 'ramp' && (pos < 3 || (pat === 'split' && patLeft <= 2))) cells = [1, 1, 1, 1, 1];
  if (orb < 0 && Math.random() < 0.12) { const c = cells.map((v, i) => v ? i : -1).filter(i => i >= 0); if (c.length) orb = pick(c); }
  const row = { k, cells, orb: null };
  if (orb >= 0) { const isMag = k > 30 && Math.random() < 0.08; const o = isMag ? M.gem(0x5ad8ff) : M.coin(0xffd23f); o.userData.mag = isMag; o.position.set((orb - 2) * CW, pat === 'ramp' && cells[orb] === 0 ? 3.2 : 0.9, -k * RL); o.scale.setScalar(0.9); G_.scene.add(o); row.orb = o; }
  rows.push(row); patLeft--;
}
let G_, hopCd = 0, magT = 0, streak = 0, streakT = 0, trailT = 0;
function cellAt(px, pz) { const k = Math.round(-pz / RL), c = Math.round(px / CW) + 2; if (c < 0 || c >= COLS || Math.abs(px - (c - 2) * CW) > CW * 0.55) return 0; const r = rows[k - rowBase]; return r ? r.cells[c] : 0; }
function syncInstances() {
  let n = 0, ne = 0, nr = 0;
  for (const r of rows) { const p = PALS[Math.floor(r.k / 120) % PALS.length];
    for (let c = 0; c < COLS; c++) { const v = r.cells[c]; if (!v) continue; const X = (c - 2) * CW, Z = -r.k * RL;
      if (v === 1) { tmpP.set(X, -0.3, Z); tmpE.set(0, 0, 0); tmpQ.setFromEuler(tmpE); tmpS.set(1, 1, 1); tmpM.compose(tmpP, tmpQ, tmpS); tilesIM.setMatrixAt(n, tmpM); tmpC.setHex((r.k + c) % 2 ? p[0] : p[1]); tilesIM.setColorAt(n, tmpC); n++;
        tmpP.set(X, -1.25, Z); tmpM.compose(tmpP, tmpQ, tmpS); edgeIM.setMatrixAt(ne, tmpM); tmpC.setHex(p[2]); edgeIM.setColorAt(ne, tmpC); ne++; }
      else { tmpP.set(X, 0.05, Z); tmpE.set(0.42, 0, 0); tmpQ.setFromEuler(tmpE); tmpS.set(1, 1, 1); tmpM.compose(tmpP, tmpQ, tmpS); rampIM.setMatrixAt(nr, tmpM); nr++; } } }
  tilesIM.count = n; edgeIM.count = ne; rampIM.count = nr;
  tilesIM.instanceMatrix.needsUpdate = edgeIM.instanceMatrix.needsUpdate = rampIM.instanceMatrix.needsUpdate = true;
  if (tilesIM.instanceColor) tilesIM.instanceColor.needsUpdate = true; if (edgeIM.instanceColor) edgeIM.instanceColor.needsUpdate = true;
}
function makeIsland() { const g = new T.Group(), w = rand(3, 6);
  rb(w, 0.9, w * rand(0.8, 1.2), 0x5cc85a, 0, 0, 0, g, 0.3); rb(w * 0.8, 1.8, w * 0.75, 0x8a5a33, 0, -1.3, 0, g, 0.3); rb(w * 0.45, 1.4, w * 0.45, 0x6b4426, 0, -2.8, 0, g, 0.25);
  for (let i = 0; i < 2; i++) if (Math.random() < 0.75) { const tr = (Math.random() < 0.5 ? M.tree : M.pine)(); tr.position.set(rand(-w / 3, w / 3), 0.45, rand(-w / 3, w / 3)); tr.scale.setScalar(rand(0.7, 1.1)); g.add(tr); }
  if (Math.random() < 0.4) { const h = new T.Group(); rb(1.4, 1.1, 1.2, 0xf1e3c6, 0, 0.55, 0, h, 0.1); const roof = new T.Mesh(new T.ConeGeometry(1.15, 0.9, 4), mat(0xe0533a, { flatShading: true })); roof.position.y = 1.5; roof.rotation.y = Math.PI / 4; h.add(roof); rb(0.35, 0.6, 0.05, 0x7a4a26, 0, 0.3, 0.61, h, 0.03); h.position.set(w * 0.25, 0.45, 0); g.add(h); }
  return g; }
function placeDecor(o, zz) { const side = Math.random() < 0.5 ? -1 : 1; o.position.set(side * rand(10, 26), o.userData.cloud ? rand(-3, 6) : rand(-9, -3), zz); }
game({
  id: 'skyroll', title: 'Sky Roll', sky: 0x6fb8ff, fov: 60, padL: ['left'], padR: ['right', 'act'], keys: '[A] [D] / [←] [→] steer · [Space] / [W] hop',
  howto: 'Steer with \u2190 \u2192 / A D, or hold the left or right side of the screen.<br>Stay on the floating track, hit the ramps to fly over gaps, grab coins! Press Space / W (or GO) to hop over a gap — it recharges in 2.5s. Coins in a row build a streak; blue gems are magnets that pull coins to you.',
  init(G) {
    G_ = G;
    skyDome(G, [[0, '#2f6fe0'], [0.45, '#6fb8ff'], [0.72, '#cfe9ff'], [1, '#ffe7c4']]);
    G.scene.fog = new T.Fog(0xbfe0ff, 40, 130);
    fx = makeFx(G);
    tmpM = new T.Matrix4(); tmpQ = new T.Quaternion(); tmpS = new T.Vector3(); tmpP = new T.Vector3(); tmpC = new T.Color(); tmpE = new T.Euler();
    tilesIM = new T.InstancedMesh(new T.RoundedBoxGeometry(CW - 0.08, 0.6, RL - 0.08, 2, 0.12), new T.MeshStandardMaterial({ roughness: 0.5 }), MAXI);
    edgeIM = new T.InstancedMesh(new T.BoxGeometry(CW - 0.3, 1.4, RL - 0.3), new T.MeshStandardMaterial({ roughness: 0.8 }), MAXI);
    rampIM = new T.InstancedMesh(new T.RoundedBoxGeometry(CW - 0.1, 0.3, RL + 0.2, 2, 0.1), new T.MeshStandardMaterial({ color: 0xff7a1a, emissive: 0x803000, emissiveIntensity: 0.5, roughness: 0.4 }), 60);
    tilesIM.setColorAt(0, new T.Color()); edgeIM.setColorAt(0, new T.Color());
    for (const m of [tilesIM, edgeIM, rampIM]) { m.frustumCulled = false; G.scene.add(m); }
    ball = new T.Group(); G.scene.add(ball);
    const tex = (() => { const c = document.createElement('canvas'); c.width = 128; c.height = 64; const g = c.getContext('2d'); g.fillStyle = '#ffffff'; g.fillRect(0, 0, 128, 64); g.fillStyle = '#ff4f9a'; g.fillRect(0, 26, 128, 12); g.fillStyle = '#3d7bff'; for (let i = 0; i < 4; i++) g.fillRect(i * 32 + 10, 6, 12, 12);
      const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; return t; })();
    ballM = new T.Mesh(new T.SphereGeometry(0.5, 28, 18), new T.MeshStandardMaterial({ map: tex, roughness: 0.25, metalness: 0.1 })); ball.add(ballM);
    shadow = blobShadow(G.scene, 0.55);
    decor = [];
    for (let i = 0; i < 14; i++) { const o = makeIsland(); placeDecor(o, -i * 12); G.scene.add(o); decor.push(o); }
    for (let i = 0; i < 12; i++) { const c = M.cloud(); c.scale.setScalar(rand(1.5, 3)); c.userData.cloud = true; placeDecor(c, -i * 14); G.scene.add(c); decor.push(c); }
    const planet = new T.Mesh(new T.SphereGeometry(18, 32, 20), mat(0xffc46b, { emissive: 0xff9a3a, emissiveIntensity: 0.35, roughness: 0.9 })); planet.position.set(-60, 30, -200); G.scene.add(planet); G.planet = planet;
    const ring = new T.Mesh(new T.TorusGeometry(28, 1.5, 6, 48), mat(0xffe7c4, { emissive: 0xffe7c4, emissiveIntensity: 0.3 })); ring.rotation.x = 1.2; planet.add(ring);
    const cv = G.renderer.domElement; steerTouch = 0;
    const setT = e => { steerTouch = e.clientX < innerWidth / 2 ? -1 : 1; };
    cv.addEventListener('pointerdown', e => { if (e.pointerType !== 'mouse' || true) setT(e); });
    cv.addEventListener('pointermove', e => { if (steerTouch) setT(e); });
    const off = () => { steerTouch = 0; }; cv.addEventListener('pointerup', off); cv.addEventListener('pointercancel', off); cv.addEventListener('pointerleave', off);
    reset(G); window.__dbg = {}; window.__srTest = () => { falling = true; fallT = 0.95; }; // test hook: start the fall
  },
  start(G) { reset(G); hopCd = 0; magT = 0; streak = 0;
    if (!G._hk) { G._hk = 1; G.onPress(k => { if ((k === 'act' || k === 'up') && !falling && y <= 0.001 && vy <= 0 && hopCd <= 0) { vy = 8.5; y = 0.01; hopCd = 2.5; G.fx.sfx('jump'); fx.burst(new T.Vector3(x, 0.2, z), 0x9fe8ff, 8, 4, 0.12, 1, 0.4); } }); } },
  idle(G, dt, t) { fx.update(dt); ballM.rotation.x -= dt * 3; ball.position.y = 0.5 + Math.abs(Math.sin(t * 2.5)) * 0.4; camFollow(G, dt); for (const r of rows) if (r.orb) r.orb.rotation.y += dt * 3; },
  update(G, dt, t) {
    fx.update(dt); hopCd = Math.max(0, hopCd - dt); magT = Math.max(0, magT - dt); streakT -= dt; if (streakT <= 0) streak = 0;
    trailT -= dt; if (trailT <= 0 && !falling) { trailT = magT > 0 ? 0.05 : 0.09; G.fx.burst(x, y + 0.35, z + 0.4, magT > 0 ? 0x5ad8ff : 0xffffff, 1, { speed: 0.5, size: 0.12, life: 0.35, gravity: 0 }); }
    speed = Math.min(30, 11 + dist * 0.012);
    const steer = (G.held('left') ? -1 : 0) + (G.held('right') ? 1 : 0) || steerTouch;
    vx += (steer * 13 - vx) * Math.min(1, dt * 9);
    x += vx * dt; z -= speed * dt; dist += speed * dt;
    const under = cellAt(x, z);
    if (!falling) {
      if (y > 0 || vy > 0) { vy -= 28 * dt; y += vy * dt; if (y <= 0) { if (under) { y = 0; vy = 0; fx.burst(new T.Vector3(x, 0.1, z), 0xffffff, 6, 4, 0.12, 1, 0.4); G.fx.sfx('step'); } else falling = true; } }
      else if (under === 2) { vy = 10.5; y = 0.01; flash = 0.3; G.fx.sfx('power'); G.fx.shake(0.3); G.fx.pop('AIR!', x, 2, z, '#ff7a1a'); fx.burst(new T.Vector3(x, 0.3, z), 0xff7a1a, 10, 5, 0.15, 2, 0.5); }
      else if (!under) falling = true;
      if (falling) { fallT = 0; G.fx.sfx('hurt'); G.fx.shake(0.7); G.fx.buzz(80); }
    } else { vy -= 30 * dt; y += vy * dt; fallT += dt; if (fallT > 1) return G.over(Math.floor(dist / 2) + Math.round(orbs * 10), 'Into the clouds!'); }
    ballM.rotation.x -= speed * dt / 0.5; ballM.rotation.z = -vx * 0.05;
    ball.position.set(x, y + 0.5, z);
    shadow.visible = !falling && !!under; shadow.position.set(x, 0.02, z); shadow.scale.setScalar(Math.max(0.3, 1 - y * 0.12));
    // coins
    const k = Math.round(-z / RL);
    for (let i = Math.max(0, k - rowBase - 1); i <= Math.min(rows.length - 1, k - rowBase + 1); i++) { const r = rows[i]; if (r.orb && r.orb.position.distanceTo(ball.position) < 1.3) { const op = r.orb.position;
        if (r.orb.userData.mag) { magT = 6; G.fx.sfx('power'); G.fx.flash('#5ad8ff', 0.25); G.fx.toast('Magnet! Coins come to you'); fx.burst(op, 0x5ad8ff, 16, 6, 0.16, 2, 0.6); }
        else { streak++; streakT = 3; const bonus = streak >= 3 ? streak : 0; orbs += 1 + bonus / 10; G.fx.sfx(streak >= 3 ? 'combo' : 'coin'); G.fx.pop('+' + (10 + bonus), op.x, op.y + 0.8, op.z, '#ffd23f'); if (streak >= 3) G.fx.combo(streak); fx.burst(op, 0xffd23f, 12, 6, 0.14, 2, 0.6); }
        G.scene.remove(r.orb); r.orb = null; } }
    if (magT > 0) for (let i = Math.max(0, k - rowBase); i < Math.min(rows.length, k - rowBase + 12); i++) { const r = rows[i]; if (r.orb && !r.orb.userData.mag) { r.orb.position.x += (x - r.orb.position.x) * Math.min(1, dt * 6); r.orb.position.y += (y + 0.6 - r.orb.position.y) * Math.min(1, dt * 6); r.orb.position.z += (z - r.orb.position.z) * Math.min(1, dt * 4); } }
    for (const r of rows) if (r.orb) { r.orb.rotation.y += dt * 3; r.orb.children[0] && (r.orb.children[0].position.y = Math.sin(t * 4 + r.k) * 0.12); }
    rampIM.material.emissiveIntensity = 0.5 + 0.35 * Math.sin(t * 6);
    // recycle rows
    while (rows.length && rows[0].k < k - 6) { const r = rows.shift(); if (r.orb) G.scene.remove(r.orb); rowBase++; }
    while (rows.length < AHEAD + 6) genRow();
    syncInstances();
    for (const o of decor) if (o.position.z > z + 15) placeDecor(o, z - rand(140, 170));
    G.planet.position.z = z - 220;
    camFollow(G, dt);
    G.setScore(Math.floor(dist / 2) + Math.round(orbs * 10), (Math.floor(dist / 2) + Math.round(orbs * 10)) + (hopCd <= 0 ? ' · hop \u2191' : '') + (magT > 0 ? ' · magnet ' + Math.ceil(magT) : ''));
    window.__dbg = { x: +x.toFixed(2), y: +y.toFixed(2), z: +z.toFixed(1), falling, speed: +speed.toFixed(1), row: k, cells: rows[k - rowBase]?.cells.join(''), ahead: [1, 2, 3, 4].map(d => rows[k - rowBase + d]?.cells.join('')), safe };
  },
});
function camFollow(G, dt) {
  camX += (x * 0.65 - camX) * Math.min(1, dt * 5);
  const far = G.aspect < 0.8 ? 1.3 : 1;
  G.camera.position.set(camX, 4.2 * far + Math.max(0, y) * 0.3, z + 7.5 * far); G.camera.lookAt(camX * 0.9 + x * 0.1, 0.5, z - 9);
}
function reset(G) {
  if (rows) for (const r of rows) if (r.orb) G.scene.remove(r.orb);
  rows = []; rowBase = 0; safe = 2; pat = 'open'; patLeft = 10; rows.patStart = 10; speed = 11;
  while (rows.length < AHEAD + 6) genRow();
  x = 0; y = 0; z = 0; vx = 0; vy = 0; dist = 0; orbs = 0; falling = false; fallT = 0; camX = 0; flash = 0;
  if (fx) fx.clear(); syncInstances();
  for (let i = 0; i < decor.length; i++) placeDecor(decor[i], -i * 9 - rand(0, 6));
  ball.position.set(0, 0.5, 0);
}
