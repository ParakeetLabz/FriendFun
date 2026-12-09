// Tunnel Dash — race through a spinning neon tube. Rotate around it to dodge the walls.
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

const RAD = 6, PR = 4.9, SEG = 2.2, NR = 56, NP = 20, TAU = Math.PI * 2;
let tube, tunnel, panels, shipG, ship, flame, obst, gems, theta, avel, speed, dist, gemN, spawnZ, alive, deadT, fx, offset, trailT, hueBase, tmpM, tmpQ, tmpS, tmpP, tmpC, tmpE, bank, bonus = 0, phaseT = 0, charge = 0, ghostMat, G2;
const norm = a => { a %= TAU; return a < 0 ? a + TAU : a; };
const inSector = (a, s0, w) => norm(a - s0) <= w;
function buildShip() {
  const g = new T.Group();
  rb(0.9, 0.45, 1.8, 0xeef2ff, 0, 0, 0, g, 0.18);
  rb(0.6, 0.3, 0.9, 0x3d7bff, 0, 0.02, -0.95, g, 0.12);
  const nose = new T.Mesh(new T.ConeGeometry(0.3, 0.7, 6), mat(0xff4f9a, { flatShading: true })); nose.rotation.x = -Math.PI / 2; nose.position.z = -1.55; g.add(nose);
  const dome = new T.Mesh(new T.SphereGeometry(0.32, 16, 10, 0, TAU, 0, Math.PI / 2), mat(0x7fe3ff, { roughness: 0.05, metalness: 0.4, emissive: 0x1a6080, emissiveIntensity: 0.6 })); dome.position.set(0, 0.2, -0.25); dome.scale.z = 1.5; g.add(dome);
  for (const sx of [-1, 1]) { const w = rb(1.1, 0.12, 0.8, 0x3d7bff, sx * 0.9, -0.05, 0.25, g, 0.05); w.rotation.z = sx * -0.15;
    rb(0.14, 0.4, 0.6, 0xff4f9a, sx * 1.4, 0.12, 0.4, g, 0.05); rb(0.3, 0.3, 0.5, 0x2a2f48, sx * 0.4, -0.05, 0.9, g, 0.08); }
  rb(0.12, 0.5, 0.6, 0xff4f9a, 0, 0.35, 0.6, g, 0.05);
  const fm = mat(0xffb03a, { emissive: 0xff7a1a, emissiveIntensity: 1.2, transparent: true, opacity: 0.9 });
  const fl = new T.Group(); for (const sx of [-0.4, 0.4]) { const c = new T.Mesh(new T.ConeGeometry(0.16, 0.9, 8), fm); c.rotation.x = Math.PI / 2; c.position.set(sx, -0.05, 1.55); fl.add(c); } g.add(fl);
  return { g, fl };
}
function sectorMesh(s0, w, col) { // tube-local group of rounded blocks covering angles [s0, s0+w]
  const g = new T.Group(), n = Math.max(1, Math.round(w / 0.26)), step = w / n;
  for (let i = 0; i < n; i++) { const a = s0 + step * (i + 0.5), r = (RAD + 3.5) / 2 + 0.1;
    const b = rb(2 * r * Math.sin(step / 2) + 0.06, RAD - 3.4, 1.3, i % 2 ? col : shade(col, 0.82), Math.cos(a) * r, Math.sin(a) * r, 0, g, 0.16, { emissive: col, emissiveIntensity: 0.18 });
    b.rotation.z = a + Math.PI / 2;
    if (i === 0 || i === n - 1) { const s = rb(0.12, RAD - 3.4, 1.34, 0xffffff, 0, 0, 0, b, 0.04, { emissive: 0xffffff, emissiveIntensity: 0.8 }); s.position.x = (i === 0 ? -1 : 1) * (r * Math.sin(step / 2)); } }
  return g;
}
const shade = (c, f) => { const k = new T.Color(c); k.multiplyScalar(f); return k.getHex(); };
const OCOL = [0xff4f9a, 0xffd23f, 0x21d4c4, 0xb05cff, 0xff7a1a];
function spawn(G, z) {
  const lvl = Math.min(1, dist / 3000), col = pick(OCOL), o = { z, secs: [], g: new T.Group(), spin: 0 };
  const r = Math.random(), base = rand(0, TAU);
  if (r < 0.28) { const w = rand(1.2, 2.2 + lvl); o.secs.push([base, w]); }
  else if (r < 0.5) { const gap = rand(1.5, 1.9) - lvl * 0.35; o.secs.push([base, TAU - gap]); }
  else if (r < 0.7) { const n = 3, w = rand(0.8, 1.1 + lvl * 0.4); for (let i = 0; i < n; i++) o.secs.push([base + i * TAU / n, w]); }
  else if (r < 0.86) { o.secs.push([base, Math.PI]); }
  else { o.secs.push([base, rand(1.4, 2)]); o.secs.push([base + Math.PI, rand(1.4, 2)]); o.spin = (Math.random() < 0.5 ? -1 : 1) * rand(0.8, 1.4 + lvl); }
  for (const [s, w] of o.secs) o.g.add(sectorMesh(s, w, col));
  o.g.position.z = z; tube.add(o.g); obst.push(o);
  // a gem in the open space
  if (Math.random() < 0.55) { let a, tries = 0; do { a = rand(0, TAU); tries++; } while (tries < 30 && o.secs.some(([s, w]) => inSector(a, s - 0.4, w + 0.8)));
    if (tries < 30) { const gm = M.gem(0x7ff3ff); gm.scale.setScalar(0.8); const gg = new T.Group(); gg.add(gm); gm.position.set(Math.cos(a) * PR, Math.sin(a) * PR, 0); gg.position.z = z + 6; tube.add(gg); gems.push({ z: z + 6, a, g: gg, m: gm }); } }
}
let lastRing = -1, placed = false;
function syncTunnel() {
  panels.position.z = offset;
  if (!placed) { placed = true; let n = 0;
    for (let i = 0; i < NR; i++) for (let j = 0; j < NP; j++) { const a = j / NP * TAU; tmpP.set(Math.cos(a) * (RAD + 0.3), Math.sin(a) * (RAD + 0.3), -i * SEG); tmpE.set(0, 0, a + Math.PI / 2); tmpQ.setFromEuler(tmpE); tmpS.set(1, 1, 1); tmpM.compose(tmpP, tmpQ, tmpS); panels.setMatrixAt(n++, tmpM); }
    panels.instanceMatrix.needsUpdate = true; }
  const ringBase = Math.floor(dist / SEG); if (ringBase === lastRing) return; lastRing = ringBase; let n = 0;
  for (let i = 0; i < NR; i++) { const ring = i + ringBase, stripe = ring % 6 === 0;
    for (let j = 0; j < NP; j++) { tmpC.setHSL(((hueBase + ring * 0.004) % 1 + 1) % 1, stripe ? 0.9 : 0.55, stripe ? 0.62 : (j % 2 ? 0.2 : 0.25)); panels.setColorAt(n++, tmpC); } }
  if (panels.instanceColor) panels.instanceColor.needsUpdate = true;
}
game({
  id: 'tunneldash', title: 'Tunnel Dash', sky: 0x050414, fov: 70, padL: ['left'], padR: ['dash', 'right'],
  keys: '[A] [D] / [←] [→] rotate · [Shift] / [Space] phase through a wall (5 crystals charge it)',
  howto: 'Rotate around the tunnel with \u2190 \u2192 / A D, or hold the left or right side of the screen.<br>Slip through the gaps, grab crystals. Skim a wall for a near-miss bonus. 5 crystals charge a PHASE (Shift / Space / ⚡) that lets you pass through walls for a moment. It keeps getting faster!',
  init(G) {
    skyDome(G, [[0, '#0a0620'], [0.5, '#2a0f50'], [1, '#050414']]);
    G.scene.fog = new T.Fog(0x0b0620, 30, 115);
    fx = makeFx(G);
    tmpM = new T.Matrix4(); tmpQ = new T.Quaternion(); tmpS = new T.Vector3(); tmpP = new T.Vector3(); tmpC = new T.Color(); tmpE = new T.Euler();
    tube = new T.Group(); G.scene.add(tube);
    const pw = 2 * (RAD + 0.3) * Math.sin(Math.PI / NP) + 0.02;
    panels = new T.InstancedMesh(new T.BoxGeometry(pw - 0.12, 0.4, SEG - 0.12), new T.MeshStandardMaterial({ roughness: 0.5, emissive: 0x150a30 }), NR * NP);
    panels.setColorAt(0, new T.Color()); panels.frustumCulled = false; tube.add(panels);
    const end = new T.Mesh(new T.CircleGeometry(RAD + 1, 32), new T.MeshBasicMaterial({ color: 0xffffff, fog: false, transparent: true, opacity: 0.18 })); end.position.z = -NR * SEG; tube.add(end);
    const s = buildShip(); shipG = new T.Group(); ship = s.g; flame = s.fl; shipG.add(ship); G.scene.add(shipG); shipG.position.set(0, -PR + 0.35, 0);
    obst = []; gems = [];
    const cv = G.renderer.domElement; G.touch = 0;
    const setT = e => { G.touch = e.clientX < innerWidth / 2 ? -1 : 1; };
    cv.addEventListener('pointerdown', setT); cv.addEventListener('pointermove', e => { if (G.touch) setT(e); });
    const off = () => { G.touch = 0; }; cv.addEventListener('pointerup', off); cv.addEventListener('pointercancel', off); cv.addEventListener('pointerleave', off);
    G.onResize = () => { const f = G.aspect < 0.8 ? 1.15 : 1; G.camera.position.set(0, -PR + 2.4 * f, 6.5 * f); G.camera.lookAt(0, -PR + 1.2, -12); };
    G.onResize(); reset(G); window.__dbg = {}; G2 = G;
    G.onPress(k => { if ((k === 'dash' || k === 'act') && charge >= 5 && phaseT <= 0 && alive) { charge = 0; phaseT = 1.2; G.fx.sfx('dash'); G.fx.flash('#7ff3ff', 0.25); G.fx.toast('PHASE!'); } });
    window.__tdTest = () => { const o = { z: -4, secs: [[theta - 0.5, 1]], g: new T.Group(), spin: 0 }; o.g.add(sectorMesh(theta - 0.5, 1, 0xffffff)); o.g.position.z = -4; tube.add(o.g); obst.push(o); }; // test hook: wall right ahead
  },
  start(G) { reset(G); },
  idle(G, dt, t) { fx.update(dt); offset = (offset + dt * 8) % SEG; dist += dt * 8; hueBase += dt * 0.02; tube.rotation.z += dt * 0.2; syncTunnel(); ship.position.y = Math.sin(t * 2) * 0.12; flame.scale.z = 1 + Math.sin(t * 30) * 0.2; },
  update(G, dt, t) {
    fx.update(dt);
    if (!alive) { deadT += dt; if (deadT > 1) G.over(Math.floor(dist / 4) + gemN * 10 + bonus, 'Wall hit!'); return; }
    phaseT -= dt; ship.traverse(m => { if (m.isMesh && m.material) { m.material.transparent = true; m.material.opacity = phaseT > 0 ? 0.35 + 0.25 * Math.sin(t * 30) : (m.material.userData.o ?? (m.material.userData.o = m.material.opacity)); } });
    speed = Math.min(46, 18 + dist * 0.006);
    const inp = (G.held('left') ? -1 : 0) + (G.held('right') ? 1 : 0) || G.touch;
    avel += (inp * 3.4 - avel) * Math.min(1, dt * 10);
    theta = norm(theta + avel * dt);
    const dz = speed * dt; dist += dz; offset = (offset + dz) % SEG; hueBase += dt * 0.01;
    tube.rotation.z = -Math.PI / 2 - theta;
    bank += (-avel * 0.18 - bank) * Math.min(1, dt * 8); ship.rotation.z = bank; ship.position.y = Math.sin(t * 3) * 0.06;
    flame.scale.z = 1 + Math.sin(t * 40) * 0.25 + speed / 60;
    for (let i = obst.length - 1; i >= 0; i--) { const o = obst[i], pz = o.z; o.z += dz; o.g.position.z = o.z;
      if (o.spin) { o.g.rotation.z += o.spin * dt; }
      if (pz < 0 && o.z >= 0) {
        const rotOff = o.g.rotation.z;
        if (o.secs.some(([s, w]) => inSector(theta, s + rotOff - 0.17, w + 0.34))) { if (phaseT > 0) { bonus += 15; G.fx.pop('PHASED +15', innerWidth / 2, innerHeight * 0.55, '#7ff3ff'); G.fx.sfx('power'); } else { alive = false; deadT = 0; crash(G); } }
        else if (o.secs.some(([s, w]) => inSector(theta, s + rotOff - 0.5, w + 1.0))) { bonus += 5; G.fx.pop('NEAR MISS +5', innerWidth / 2, innerHeight * 0.6, '#ffd23f'); G.fx.sfx('combo'); }
      }
      if (o.z > 12) { tube.remove(o.g); obst.splice(i, 1); } }
    for (let i = gems.length - 1; i >= 0; i--) { const g = gems[i]; g.z += dz; g.g.position.z = g.z; g.m.rotation.y += dt * 4;
      if (Math.abs(g.z) < 1.2 && inSector(theta, g.a - 0.3, 0.6)) { const wp = new T.Vector3(); g.m.getWorldPosition(wp); fx.burst(wp, 0x7ff3ff, 14, 6, 0.14, 1, 0.5); tube.remove(g.g); gems.splice(i, 1); gemN++; charge = Math.min(5, charge + 1); G.fx.sfx('coin'); G.fx.pop('+10', innerWidth / 2, innerHeight * 0.62, '#7ff3ff'); if (charge === 5) G.fx.toast('Phase ready — Shift'); continue; }
      if (g.z > 12) { tube.remove(g.g); gems.splice(i, 1); } }
    spawnZ += dz;
    const gapZ = Math.max(13, 26 - dist * 0.004);
    while (spawnZ > -NR * SEG + gapZ + 10) { spawnZ -= gapZ; spawn(G, spawnZ); }
    trailT -= dt; if (trailT <= 0) { trailT = 0.04; fx.burst(new T.Vector3(rand(-0.3, 0.3), shipG.position.y - 0.05, 1.8), pick([0xffb03a, 0xff4f9a]), 1, 0.6, 0.12, 0, 0.35); }
    syncTunnel();
    const sc = Math.floor(dist / 4) + gemN * 10 + bonus; G.setScore(sc, `${sc}${charge >= 5 ? ' · PHASE READY' : ' · ' + '▮'.repeat(charge) + '▯'.repeat(5 - charge)}`);
    window.__dbg = { theta: +theta.toFixed(2), speed: +speed.toFixed(1), obst: obst.length, near: obst.filter(o => o.z < 0).sort((a, b) => b.z - a.z)[0]?.z?.toFixed(1), alive, gemN };
  },
});
function crash(G) {
  G.fx.sfx('boom'); G.fx.shake(1.5); G.fx.flash('#ff7a1a', 0.4); G.fx.buzz(150);
  const p = shipG.position.clone(); fx.burst(p, 0xff7a1a, 24, 12, 0.25, 2, 0.9); fx.burst(p, 0xffffff, 12, 8, 0.15, 2, 0.6); fx.burst(p, 0x3d7bff, 10, 9, 0.2, 2, 0.8);
  ship.visible = false;
}
function reset(G) {
  for (const o of obst) tube.remove(o.g); for (const g of gems) tube.remove(g.g); obst = []; gems = [];
  theta = 0; avel = 0; bonus = 0; phaseT = 0; charge = 0; speed = 18; dist = 0; gemN = 0; alive = true; deadT = 0; offset = 0; trailT = 0; hueBase = 0.72; bank = 0;
  spawnZ = -40; if (ship) ship.visible = true; if (fx) fx.clear();
  tube.rotation.z = -Math.PI / 2;
  for (let z = -40; z > -NR * SEG + 10; z -= 24) spawn(G, z);
  spawnZ = obst.length ? obst[obst.length - 1].z : -40;
  syncTunnel();
}
