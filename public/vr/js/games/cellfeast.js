// Cell Feast — solo: a hungry cell in a petri dish. Eat pellets & little microbes, dodge (and later eat) big predator microbes.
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

const R = 55, NP = 480, MAXP = 640;
const PCOL = [0x7fffd4, 0xff9be0, 0xfff27a, 0x9bd4ff, 0xb6ff8a, 0xffb36b];
let gold = null, goldM, superT = 0, bubbles, eatChain = 0, eatT = 0, Gc;
let cells, prey, preds, pel, pelM, dummy, sky, pfx, ptr, hudEl, msgEl, msgT, peak, camD, T3, aliveT, spawnT, splitCD;
const px = new Float32Array(MAXP), pz = new Float32Array(MAXP), pa = new Uint8Array(MAXP), pcol = [];
const rad = m => 0.4 + Math.sqrt(m) * 0.32;
let geoCell, geoNuc, matCell, matNuc;
function say(t, c = '#7fffd4') { msgEl.textContent = t; msgEl.style.color = c; msgEl.style.opacity = 1; msgT = 1.3; }
function mkCellMesh(G) {
  const T = G.T, g = new T.Group();
  const b = new T.Mesh(geoCell, matCell); b.scale.set(1, 0.6, 1); g.add(b);
  const n = new T.Mesh(geoNuc, matNuc); n.position.set(-0.25, 0.1, -0.2); g.add(n);
  for (let i = 0; i < 5; i++) { const o = new T.Mesh(geoNuc, lmat(T, 0x9cf5c8)); o.scale.setScalar(0.3); const a = i * 1.3; o.position.set(Math.cos(a) * 0.6, 0.15, Math.sin(a) * 0.6); g.add(o); }
  const f = new T.Group(); f.position.set(0, 0.42, 0.62); f.rotation.x = -0.5; g.add(f); eyes(G, f, 0, 0, 0, 0.42, 0.3);
  const mouth = rb(G, 0.28, 0.06, 0.06, 0x0b3a2a, 0, -0.2, 0.05, f, 0.02);
  blobShadow(G, 1.1, g, 0.25).position.y = -0.55;
  G.scene.add(g); return g;
}
function addCell(G, x, z, m, vx = 0, vz = 0) { const c = { x, z, m, vx, vz, mergeT: 0, g: mkCellMesh(G), ang: 0 }; cells.push(c); return c; }
function mkPrey(G) {
  const T = G.T, g = new T.Group(), col = pick([0xff9be0, 0xffd23f, 0x9bd4ff, 0xb6ff8a, 0xffb36b]), m = rand(2, 14);
  const body = rb(G, 1.6, 0.8, 1.0, col, 0, 0, 0, g, 0.38);
  rb(G, 0.6, 0.3, 0.4, 0xffffff, -0.2, 0.36, 0, g, 0.12);
  const tail = new T.Group(); tail.position.x = -0.8; g.add(tail);
  const t1 = rb(G, 0.7, 0.14, 0.14, col, -0.35, 0, 0, tail, 0.05); const t2 = rb(G, 0.5, 0.1, 0.1, col, -0.95, 0, 0, tail, 0.04);
  const f = new T.Group(); f.position.set(0.82, 0.12, 0); f.rotation.y = Math.PI / 2; g.add(f); eyes(G, f, 0, 0, 0, 0.36, 0.22);
  for (let i = 0; i < 6; i++) { const c = rb(G, 0.05, 0.05, 0.3, col, -0.4 + i * 0.18, 0, (i % 2 ? 1 : -1) * 0.55, g, 0.02); }
  G.scene.add(g);
  const a = rand(0, 6.28), d = Math.sqrt(Math.random()) * (R - 5);
  return { g, tail, x: Math.cos(a) * d, z: Math.sin(a) * d, m, ang: rand(0, 6.28), sp: rand(2.5, 4.5), turn: 0 };
}
function mkPred(G, m) {
  const T = G.T, g = new T.Group();
  const body = new T.Mesh(new T.IcosahedronGeometry(1, 1), new T.MeshLambertMaterial({ color: 0xc8264a, emissive: 0x3a0010, flatShading: true })); body.scale.set(1, 0.7, 1); g.add(body);
  const spg = new T.ConeGeometry(0.12, 0.6, 5);
  for (let i = 0; i < 16; i++) { const a = i / 16 * 6.283; const s = new T.Mesh(spg, lmat(T, 0x7a1030)); s.position.set(Math.cos(a) * 0.98, 0, Math.sin(a) * 0.98); s.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), new T.Vector3(Math.cos(a), 0, Math.sin(a))); g.add(s); }
  const mouth = rb(G, 0.9, 0.3, 0.2, 0x2a0010, 0, 0.05, 0.95, g, 0.1);
  for (let i = 0; i < 4; i++) { const tth = new T.Mesh(new T.ConeGeometry(0.07, 0.18, 4), lmat(T, 0xffffff)); tth.position.set(-0.3 + i * 0.2, 0.14, 1.06); tth.rotation.x = Math.PI; g.add(tth); }
  const f = new T.Group(); f.position.set(0, 0.5, 0.72); f.rotation.x = -0.6; g.add(f); eyes(G, f, 0, 0, 0, 0.5, 0.32);
  for (const sx of [-1, 1]) { const b = rb(G, 0.38, 0.09, 0.09, 0x111111, sx * 0.26, 0.27, 0.1, f, 0.02); b.rotation.z = sx * 0.5; }
  blobShadow(G, 1.1, g, 0.3).position.y = -0.7;
  G.scene.add(g);
  let x, z; for (let k = 0; k < 30; k++) { const a = rand(0, 6.28), d = rand(10, R - 8); x = Math.cos(a) * d; z = Math.sin(a) * d; const c = centre(); if (Math.hypot(x - c.x, z - c.z) > 28) break; }
  return { g, body, x, z, m, ang: rand(0, 6.28), sp: 3, born: 0 };
}
function centre() { let x = 0, z = 0, m = 0; for (const c of cells) { x += c.x * c.m; z += c.z * c.m; m += c.m; } return m ? { x: x / m, z: z / m, m } : { x: 0, z: 0, m: 0 }; }
function addPel() { let i = -1; for (let k = 0; k < MAXP; k++) if (!pa[k]) { i = k; break; } if (i < 0) return; const a = rand(0, 6.28), d = Math.sqrt(Math.random()) * (R - 2); pa[i] = 1; px[i] = Math.cos(a) * d; pz[i] = Math.sin(a) * d; pelM.setColorAt(i, pcol[i].set(pick(PCOL))); pelM.instanceColor.needsUpdate = true; }
function clearAll(G) { for (const c of cells) G.scene.remove(c.g); for (const p of prey) G.scene.remove(p.g); for (const p of preds) G.scene.remove(p.g); cells = []; prey = []; preds = []; }
function split(G) {
  if (splitCD > 0 || cells.length >= 8) return; const add = []; let did = false;
  for (const c of cells) { if (c.m < 24 || cells.length + add.length >= 8) continue; c.m /= 2; c.mergeT = 9; const a = c.ang; add.push([c.x + Math.cos(a) * rad(c.m), c.z + Math.sin(a) * rad(c.m), c.m, Math.cos(a) * 26, Math.sin(a) * 26]); did = true; }
  for (const a of add) { const n = addCell(G, ...a); n.mergeT = 9; n.ang = Math.atan2(a[4], a[3]); }
  if (did) { splitCD = 0.4; pfx.burst(centre().x, 1, centre().z, [0x7fffd4, 0xffffff], 12, 6, 3, 0.8); }
}
let O; const G0 = game(O = {
  id: 'cellfeast', title: 'Cell Feast', sky: 0x0f2a3a, fov: 50,
  howto: 'You are a tiny cell! Gobble glowing pellets and little microbes to grow.<br>Red spiky predators hunt anything smaller — run! Once you\'re bigger than one, eat it.<br>Steer: mouse / drag / arrows. Split forward: GO, Space or click. Hold Shift to dash (burns a little mass). Grab the gold super-orb for 7s of speed + pellet magnet.',
  keys: '[WASD] / [Arrows] steer · [Space] split · [Shift] hold to dash',
  padL: ['left', 'right'], padR: ['act'],
  init(G) {
    const { T, scene } = G; T3 = T; dummy = new T.Object3D();
    sky = skyDome(G, '#0a1a2a', '#123a4a', '#1a5060'); pfx = particles(G, 260, 0.25);
    geoCell = new T.SphereGeometry(1, 24, 16); geoNuc = new T.SphereGeometry(0.32, 12, 8);
    matCell = new T.MeshLambertMaterial({ color: 0x4dffc0, emissive: 0x0a4a34, transparent: true, opacity: 0.88 }); matNuc = new T.MeshLambertMaterial({ color: 0x1a9a6a, emissive: 0x053a24 });
    // petri dish: agar disc with soft rings, glass rim, light bubbles
    const cv = document.createElement('canvas'); cv.width = cv.height = 512; const g = cv.getContext('2d');
    const rg = g.createRadialGradient(256, 256, 20, 256, 256, 256); rg.addColorStop(0, '#2d8a8a'); rg.addColorStop(0.7, '#1f6a74'); rg.addColorStop(1, '#16505e'); g.fillStyle = rg; g.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 260; i++) { g.fillStyle = `rgba(160,255,240,${rand(0.03, 0.1)})`; g.beginPath(); g.arc(rand(0, 512), rand(0, 512), rand(2, 14), 0, 7); g.fill(); }
    g.strokeStyle = 'rgba(160,255,240,.08)'; g.lineWidth = 2; for (let r = 30; r < 256; r += 30) { g.beginPath(); g.arc(256, 256, r, 0, 7); g.stroke(); }
    const tex = new T.CanvasTexture(cv); tex.colorSpace = T.SRGBColorSpace;
    const fl = new T.Mesh(new T.CircleGeometry(R + 1, 80), new T.MeshLambertMaterial({ map: tex })); fl.rotation.x = -Math.PI / 2; fl.position.y = -0.8; scene.add(fl);
    const rim = new T.Mesh(new T.TorusGeometry(R + 1.5, 1.2, 8, 80), new T.MeshLambertMaterial({ color: 0xcff8ff, transparent: true, opacity: 0.55 })); rim.rotation.x = Math.PI / 2; rim.position.y = 0; scene.add(rim);
    const tbl = new T.Mesh(new T.PlaneGeometry(900, 900), new T.MeshLambertMaterial({ color: 0x24364a })); tbl.rotation.x = -Math.PI / 2; tbl.position.y = -1.2; scene.add(tbl);
    const bg = new T.BufferGeometry(), bp = []; for (let i = 0; i < 220; i++) { const a = rand(0, 6.28), d = Math.sqrt(Math.random()) * R; bp.push(Math.cos(a) * d, rand(1, 10), Math.sin(a) * d); } bg.setAttribute('position', new T.Float32BufferAttribute(bp, 3));
    scene.add(bubbles = new T.Points(bg, new T.PointsMaterial({ color: 0xbffff0, size: 0.4, transparent: true, opacity: 0.45, depthWrite: false })));
    pelM = new T.InstancedMesh(new T.IcosahedronGeometry(0.3, 0), new T.MeshBasicMaterial({ color: 0xffffff }), MAXP); pelM.frustumCulled = false; scene.add(pelM);
    for (let i = 0; i < MAXP; i++) { pcol.push(new T.Color()); pelM.setColorAt(i, pcol[i]); }
    cells = []; prey = []; preds = [];
    ptr = { has: false, x: 0, y: 0, down: false, touch: false, sx: 0, sy: 0, st: 0 };
    const el = G.renderer.domElement;
    const upd = e => { const r = el.getBoundingClientRect(); ptr.x = (e.clientX - r.left) / r.width * 2 - 1; ptr.y = -(e.clientY - r.top) / r.height * 2 + 1; ptr.touch = e.pointerType !== 'mouse'; ptr.has = true; };
    el.addEventListener('pointerdown', e => { upd(e); ptr.down = true; if (!ptr.touch && G.state === 'play') split(G); });
    el.addEventListener('pointermove', upd);
    addEventListener('pointerup', () => { ptr.down = false; }); addEventListener('pointercancel', () => { ptr.down = false; });
    G.onPress(k => { if (k === 'act') split(G); if (k === 'dash') G.fx.sfx('dash'); });
    Gc = G; goldM = new T.Group(); { const core = new T.Mesh(new T.IcosahedronGeometry(0.9, 1), new T.MeshBasicMaterial({ color: 0xffd23f })); goldM.add(core); const halo = new T.Mesh(new T.RingGeometry(1.2, 1.6, 32), new T.MeshBasicMaterial({ color: 0xfff27a, transparent: true, opacity: 0.6, side: T.DoubleSide })); halo.rotation.x = -Math.PI / 2; goldM.add(halo); } goldM.visible = false; scene.add(goldM);
    hudEl = document.createElement('div'); hudEl.style.cssText = 'position:fixed;top:62px;left:12px;right:12px;z-index:5;display:flex;justify-content:center;gap:8px;pointer-events:none;font:800 13px system-ui;color:#fff';
    msgEl = document.createElement('div'); msgEl.style.cssText = 'position:fixed;top:24%;left:0;right:0;text-align:center;font:900 24px system-ui;text-shadow:0 3px 0 rgba(0,0,0,.4);opacity:0;transition:opacity .3s;pointer-events:none;z-index:5';
    document.body.append(hudEl, msgEl);
    pa.fill(0); for (let i = 0; i < NP; i++) addPel();
    for (let i = 0; i < 14; i++) prey.push(mkPrey(G));
    for (let i = 0; i < 3; i++) preds.push(mkPred(G, rand(30, 120)));
    camD = 30; msgT = 0;
  },
  start(G) {
    clearAll(G); pa.fill(0); for (let i = 0; i < NP; i++) addPel(); pfx.clear();
    addCell(G, 0, 0, 10); for (let i = 0; i < 22; i++) prey.push(mkPrey(G));
    preds.push(mkPred(G, rand(40, 55)));
    gold = null; goldM.visible = false; superT = 0; eatChain = 0; eatT = 0;
    peak = 10; aliveT = 0; spawnT = 18; splitCD = 0; ptr.has = false; ptr.down = false;
  },
  idle(G, dt, t) {
    const a = t * 0.1, d = G.aspect < 0.8 ? 80 : 60, c = centre();
    const fx = G.state === 'over' ? c.x || 0 : 0, fz = G.state === 'over' ? c.z || 0 : 0;
    G.camera.position.set(fx + Math.sin(a) * 10, d, fz + d * 0.5); G.camera.lookAt(fx, 0, fz); sky.position.copy(G.camera.position);
    stepCritters(G, dt, t, false); pfx.update(dt); drawAll(t);
  },
  update(G, dt, t) {
    aliveT += dt; splitCD -= dt; superT -= dt; eatT -= dt;
    if (!gold && Math.random() < dt * 0.05) { const a = rand(0, 6.28), d = Math.sqrt(Math.random()) * (R - 6); gold = { x: Math.cos(a) * d, z: Math.sin(a) * d }; goldM.position.set(gold.x, 0.6, gold.z); goldM.visible = true; }
    if (gold) { goldM.rotation.y = t * 2; goldM.children[1].scale.setScalar(1 + Math.sin(t * 6) * 0.2); goldM.position.y = 0.6 + Math.sin(t * 3) * 0.3;
      for (const c of cells) if (Math.hypot(c.x - gold.x, c.z - gold.z) < rad(c.m) + 0.9) { superT = 7; G.fx.sfx('power'); G.fx.flash('#ffd23f', 0.2); G.fx.burst(gold.x, 1, gold.z, 0xffd23f, 20); say('SUPER CELL!', '#ffd23f'); gold = null; goldM.visible = false; break; } }
    if (bubbles) { const bp = bubbles.geometry.attributes.position; for (let i = 0; i < bp.count; i++) { let y = bp.getY(i) + dt * 0.8; if (y > 10) y = 1; bp.setY(i, y); } bp.needsUpdate = true; }
    const dashing = G.held('dash') && cells.some(c => c.m > 12);
    const c0 = centre();
    // steering target
    let tx = null, tz = null;
    if (G.held('left') || G.held('right') || G.held('down') || G.held('up')) { tx = c0.x + ((G.held('right') ? 1 : 0) - (G.held('left') ? 1 : 0)) * 10; tz = c0.z + ((G.held('down') ? 1 : 0) - (G.held('up') ? 1 : 0)) * 10; }
    else if (ptr.has && (!ptr.touch || ptr.down)) { tx = c0.x + ptr.x * G.aspect * camD * 0.5; tz = c0.z - (ptr.y - 0.05) * camD * 0.5; }
    for (const c of cells) {
      const r = rad(c.m), maxV = 11 / Math.pow(c.m, 0.18) * (dashing ? 1.6 : 1) * (superT > 0 ? 1.35 : 1); if (dashing && c.m > 12) c.m -= c.m * 0.012 * dt * 3;
      let dx = 0, dz = 0; if (tx != null) { dx = tx - c.x; dz = tz - c.z; const d = Math.hypot(dx, dz); if (d > 0.3) { const k = Math.min(1, d / 4); dx = dx / d * k; dz = dz / d * k; c.ang = Math.atan2(dz, dx); } else { dx = dz = 0; } }
      c.vx += (dx * maxV - c.vx) * Math.min(1, dt * 5); c.vz += (dz * maxV - c.vz) * Math.min(1, dt * 5);
      if (c.boost) { }
      c.x += c.vx * dt; c.z += c.vz * dt;
      const dc = Math.hypot(c.x, c.z); if (dc > R - r) { c.x *= (R - r) / dc; c.z *= (R - r) / dc; }
      c.mergeT -= dt;
      // eat pellets
      const reach = r + 0.3, mag = r + (superT > 0 ? 9 : 2.5);
      for (let i = 0; i < MAXP; i++) { if (!pa[i]) continue; const ex = px[i] - c.x, ez = pz[i] - c.z; const d2 = ex * ex + ez * ez; if (d2 < reach * reach) { pa[i] = 0; c.m += 1; } else if (d2 < mag * mag) { const d = Math.sqrt(d2); px[i] -= ex / d * dt * 9; pz[i] -= ez / d * dt * 9; } }
    }
    // own cells: push apart / merge
    for (let i = 0; i < cells.length; i++) for (let j = i + 1; j < cells.length; j++) { const a = cells[i], b = cells[j], dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz) || 0.01, rr = rad(a.m) + rad(b.m);
      if (a.mergeT <= 0 && b.mergeT <= 0) { if (d < Math.max(rad(a.m), rad(b.m))) { a.m += b.m; G.scene.remove(b.g); cells.splice(j, 1); j--; } else { a.x += dx / d * dt * 4; a.z += dz / d * dt * 4; b.x -= dx / d * dt * 4; b.z -= dz / d * dt * 4; } }
      else if (d < rr) { const push = (rr - d) * 0.5; a.x -= dx / d * push; a.z -= dz / d * push; b.x += dx / d * push; b.z += dz / d * push; } }
    // split launch decay
    for (const c of cells) { }
    stepCritters(G, dt, t, true);
    if (!cells.length) { G.over(Math.floor(peak), 'Gobbled by a predator!'); return; }
    let n = 0; for (let i = 0; i < MAXP; i++) n += pa[i]; if (n < NP) for (let k = 0; k < 4; k++) addPel();
    while (prey.length < 22) prey.push(mkPrey(G));
    spawnT -= dt; const want = Math.min(7, 1 + Math.floor(aliveT / 20));
    if (spawnT < 0 && preds.length < want) { spawnT = rand(5, 9); const pm = centre().m; preds.push(mkPred(G, Math.max(40, pm * rand(1.4, 2.6)))); say('A predator appeared!', '#ff6b8a'); }
    const c = centre(); peak = Math.max(peak, c.m);
    G.setScore(Math.floor(c.m));
    const big = Math.max(...cells.map(k => rad(k.m)));
    const tgt = (G.aspect < 0.8 ? 30 : 20) + big * 5 + (cells.length > 1 ? 6 : 0); camD += (tgt - camD) * Math.min(1, dt * 2);
    G.camera.position.set(c.x, camD, c.z + camD * 0.45); G.camera.lookAt(c.x, 0, c.z); sky.position.copy(G.camera.position);
    if (msgT > 0) { msgT -= dt; if (msgT <= 0) msgEl.style.opacity = 0; }
    const pill = (txt, bg) => `<span style="background:${bg};border-radius:9px;padding:5px 9px">${txt}</span>`;
    hudEl.innerHTML = pill('Mass ' + Math.floor(c.m), 'rgba(20,120,100,.85)') + pill('Best ' + Math.floor(peak), 'rgba(20,27,51,.8)') + (cells.length > 1 ? pill('×' + cells.length + ' cells', 'rgba(20,27,51,.8)') : '');
    pfx.update(dt); drawAll(t);
    window.__dbg = { mass: +c.m.toFixed(1), cells: cells.length, prey: prey.length, preds: preds.length, x: +c.x.toFixed(1), z: +c.z.toFixed(1) };
  },
});
function stepCritters(G, dt, t, live) {
  const c0 = live ? centre() : null;
  for (let k = prey.length - 1; k >= 0; k--) { const p = prey[k];
    p.turn -= dt; if (p.turn < 0) { p.turn = rand(0.6, 2); p.ang += rand(-1.2, 1.2); }
    if (live) { for (const c of cells) { const dx = p.x - c.x, dz = p.z - c.z, d = Math.hypot(dx, dz); if (d < rad(c.m) + 6 && rad(c.m) > rad(p.m) * 1.1) { p.ang = Math.atan2(dz, dx) + Math.sin(t * 3 + k) * 0.4; break; } } }
    const sp = p.sp * (1 + 0.6 * Math.max(0, Math.sin(t * 2 + k)));
    p.x += Math.cos(p.ang) * sp * dt; p.z += Math.sin(p.ang) * sp * dt;
    const dc = Math.hypot(p.x, p.z), r = rad(p.m); if (dc > R - r - 1) { p.ang = Math.atan2(-p.z, -p.x) + rand(-0.5, 0.5); p.x *= (R - r - 1) / dc; p.z *= (R - r - 1) / dc; }
    p.g.position.set(p.x, r * 0.5, p.z); p.g.rotation.y = -p.ang; p.g.scale.setScalar(r * 0.85); p.tail.rotation.y = Math.sin(t * 14 + k) * 0.5;
    if (!live) continue;
    for (const c of cells) { const rc = rad(c.m); if (rc > r * 1.1 && Math.hypot(p.x - c.x, p.z - c.z) < rc - r * 0.3) { c.m += p.m; pfx.burst(p.x, 0.6, p.z, [0xffffff, 0xff9be0, 0xfff27a], 10, 5, 3, 0.8); eatChain = eatT > 0 ? eatChain + 1 : 1; eatT = 2.5; Gc.fx.sfx(eatChain >= 3 ? 'combo' : 'coin'); Gc.fx.pop('+' + Math.round(p.m), p.x, 1.5, p.z); if (eatChain >= 2) { Gc.fx.combo(eatChain); c.m += eatChain; } G.scene.remove(p.g); prey.splice(k, 1); break; } }
  }
  for (let k = preds.length - 1; k >= 0; k--) { const p = preds[k], r = rad(p.m); p.born = Math.min(1, p.born + dt);
    let tx = null, tz = null, flee = false;
    if (live) { let best = null, bd = 1e9; for (const c of cells) { const d = Math.hypot(c.x - p.x, c.z - p.z); if (d < bd) { bd = d; best = c; } }
      if (best && bd < (aliveT < 8 ? 0 : 22)) { if (rad(best.m) > r * 1.1) { flee = true; tx = p.x - (best.x - p.x); tz = p.z - (best.z - p.z); } else if (r > rad(best.m) * 1.1) { tx = best.x + best.vx * 0.4; tz = best.z + best.vz * 0.4; } } }
    if (tx != null) { const want = Math.atan2(tz - p.z, tx - p.x); let d = want - p.ang; d = Math.atan2(Math.sin(d), Math.cos(d)); p.ang += Math.max(-2.2 * dt, Math.min(2.2 * dt, d)); }
    else p.ang += Math.sin(t * 0.7 + k * 3) * dt * 0.8;
    const sp = (flee ? 8.5 : tx != null ? 7.4 : 3.2) / Math.pow(p.m, 0.12) * (0.6 + 0.4 * p.born);
    p.x += Math.cos(p.ang) * sp * dt; p.z += Math.sin(p.ang) * sp * dt;
    const dc = Math.hypot(p.x, p.z); if (dc > R - r) { p.x *= (R - r) / dc; p.z *= (R - r) / dc; p.ang += Math.PI * 0.7; }
    p.g.position.set(p.x, r * 0.55, p.z); p.g.rotation.y = Math.PI / 2 - p.ang; p.g.scale.setScalar(r * p.born); p.body.rotation.y = t * 0.6;
    if (!live || p.born < 1) continue;
    for (let j = cells.length - 1; j >= 0; j--) { const c = cells[j], rc = rad(c.m), d = Math.hypot(c.x - p.x, c.z - p.z);
      if (r > rc * 1.1 && d < r - rc * 0.3) { p.m += c.m * 0.5; pfx.burst(c.x, 1, c.z, [0x4dffc0, 0xffffff], 22, 7, 5, 1.2); G.scene.remove(c.g); cells.splice(j, 1); Gc.fx.sfx('hurt'); Gc.fx.shake(1); Gc.fx.flash('#ff2a55', 0.3); Gc.fx.buzz(80); }
      else if (rc > r * 1.1 && d < rc - r * 0.3) { c.m += p.m * 0.8; pfx.burst(p.x, 1, p.z, [0xff4d6d, 0xffffff, 0xffd23f], 30, 9, 6, 1.5); say('Predator eaten! +' + Math.floor(p.m * 0.8), '#ffd23f'); Gc.fx.sfx('boom'); Gc.fx.shake(0.8); G.scene.remove(p.g); preds.splice(k, 1); break; } }
  }
}
function drawAll(t) {
  if (matCell) matCell.emissive.setHex(superT > 0 ? (Math.sin(t * 12) > 0 ? 0x8a6a00 : 0x2a5a24) : 0x0a4a34);
  for (const c of cells) { const r = rad(c.m), wob = 1 + Math.sin(t * 5 + c.x) * 0.03; c.g.position.set(c.x, r * 0.6, c.z); c.g.scale.set(r * wob, r, r / wob); c.g.rotation.y = Math.PI / 2 - c.ang; }
  for (let i = 0; i < MAXP; i++) { if (pa[i]) { const s = 1 + Math.sin(t * 3 + i) * 0.2; dummy.position.set(px[i], 0.1, pz[i]); dummy.scale.set(s, s, s); dummy.rotation.set(t + i, t * 0.7, 0); } else { dummy.position.set(0, -60, 0); dummy.scale.set(0.001, 0.001, 0.001); } dummy.updateMatrix(); pelM.setMatrixAt(i, dummy.matrix); }
  pelM.instanceMatrix.needsUpdate = true;
}
testHook(G0, O);
