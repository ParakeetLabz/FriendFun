// Glow Worm — solo score attack: steer a glowing worm, eat orbs, bump spiky urchins into your body to pop them.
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

const R = 60, SP = 0.3, MAXSEG = 420, NORB = 320, MAXORB = 900, ROUND = 150, MAXU = 18;
const COLS = [0x39ff88, 0xff3df2, 0x3dd9ff, 0xffe83d, 0xff7a2e, 0xa46bff, 0x5dffef, 0xb6ff3d];
let frenzy = 0, frenzyT = 8, G2, me, orbM, dummy, ptr, msgEl, msgT, pops, timeLeft, camH, sky, pfx, urch = [], uGroup, spawnU, hudEl, score;
const ox = new Float32Array(MAXORB), oz = new Float32Array(MAXORB), ov = new Float32Array(MAXORB), oa = new Uint8Array(MAXORB), ocol = [];
const rad = () => Math.min(1.6, 0.55 + me.len * 0.004);
const nSeg = () => Math.min(MAXSEG, Math.max(4, Math.floor(me.len)));
function segPos(i) { const sp = rad() * 0.75; return me.path[Math.min(me.path.length - 1, Math.round(i * sp / SP))]; }
function addOrb(x, z, v, color) {
  let i = -1; for (let k = 0; k < MAXORB; k++) if (!oa[k]) { i = k; break; } if (i < 0) return;
  oa[i] = 1; ox[i] = x; oz[i] = z; ov[i] = v; orbM.setColorAt(i, ocol[i].set(color)); orbM.instanceColor.needsUpdate = true;
}
function rndOrb() { const a = rand(0, 6.28), d = Math.sqrt(Math.random()) * (R - 3); addOrb(Math.cos(a) * d, Math.sin(a) * d, 1, pick(COLS)); }
function say(t, c = '#39ff88') { msgEl.textContent = t; msgEl.style.textShadow = '0 0 14px ' + c; msgEl.style.opacity = 1; msgT = 1.4; }
const angDiff = (a, b) => { let d = (a - b) % 6.2832; if (d > 3.1416) d -= 6.2832; if (d < -3.1416) d += 6.2832; return d; };
let uCore, uSpike, uMatA, uMatB;
function mkUrchin(G, big) {
  const T = G.T, g = new T.Group(), s = big ? 2.1 : 1.4, m = big ? uMatB : uMatA;
  g.add(new T.Mesh(uCore, m));
  for (let i = 0; i < 14; i++) { const sp = new T.Mesh(uSpike, m); const a = i / 14 * 6.283, e = (i % 2 ? 0.5 : -0.2);
    const dir = new T.Vector3(Math.cos(a) * Math.cos(e), Math.sin(e), Math.sin(a) * Math.cos(e)); sp.position.copy(dir).multiplyScalar(0.85);
    sp.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), dir); g.add(sp); }
  const top = new T.Mesh(uSpike, m); top.position.y = 0.85; g.add(top);
  const face = new T.Group(); face.position.set(0, 0.15, 0.8); g.add(face); eyes(G, face, 0, 0, 0, 0.5, 0.32);
  for (const sx of [-1, 1]) { const b = rb(G, 0.34, 0.08, 0.08, 0x111111, sx * 0.25, 0.28, 0.05, face, 0.02); b.rotation.z = sx * 0.45; }
  rb(G, 0.3, 0.07, 0.07, 0x111111, 0, -0.22, 0.05, face, 0.02);
  const sh = blobShadow(G, 1, g, 0.35); sh.position.y = -0.95;
  uGroup.add(g);
  const a = rand(0, 6.28), d = rand(R * 0.35, R - 6); let x = Math.cos(a) * d, z = Math.sin(a) * d;
  if (me.path[0] && Math.hypot(x - me.path[0].x, z - me.path[0].z) < 16) { x = -x; z = -z; }
  const sp = big ? 2.2 : 3.4, va = rand(0, 6.28);
  const u = { g, x, z, vx: Math.cos(va) * sp, vz: Math.sin(va) * sp, r: s * 1.15, big, born: 0, hp: big ? 2 : 1, hit: 0 };
  g.position.set(x, s, z); g.scale.setScalar(0.01); urch.push(u); return u;
}
function popUrchin(G, u) {
  pfx.burst(u.x, 1.2, u.z, u.big ? [0xff4d6d, 0xffb84d, 0xffffff] : [0xff3df2, 0xffe83d, 0xffffff], 26, 9, 6, 1.6);
  const n = u.big ? 16 : 9; for (let i = 0; i < n; i++) { const a = i / n * 6.283; addOrb(u.x + Math.cos(a) * rand(0.5, 2.5), u.z + Math.sin(a) * rand(0.5, 2.5), 3, pick(COLS)); }
  uGroup.remove(u.g); urch.splice(urch.indexOf(u), 1); pops++; score += u.big ? 60 : 25; G.fx.sfx('boom'); G.fx.shake(u.big ? 0.9 : 0.5); G.fx.pop(u.big ? '+60' : '+25', u.x, 2, u.z, '#ff3df2'); if (pops > 1) G.fx.combo(pops); say(u.big ? 'MEGA POP! +60' : 'POP! +25', '#ff3df2');
}
let O; const G0 = game(O = {
  id: 'glowworm', title: 'Glow Worm', sky: 0x050914, fov: 50,
  howto: 'Eat glowing orbs to grow. Spiky urchins roam the reef: touch one with your HEAD and you\'re done — but bump one into your BODY to pop it for big points!<br>Steer: move the mouse, drag, or ◀ ▶. Boost: hold click, GO or Space. Eat a big gold FRENZY orb for 6 s of double points and a super magnet! 2½ minutes on the clock.',
  keys: '[A] [D] / [←] [→] steer · [Space] / [W] / [Shift] boost',
  padL: ['left', 'right'], padR: ['act'],
  init(G) {
    const { T, scene } = G; dummy = new T.Object3D();
    sky = skyDome(G, '#02030a', '#0a1430', '#0d1d3c'); pfx = particles(G, 300, 0.3);
    const cv = document.createElement('canvas'); cv.width = cv.height = 128; const g = cv.getContext('2d');
    g.fillStyle = '#0b1530'; g.fillRect(0, 0, 128, 128); g.fillStyle = '#0f1d40'; for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) if ((i + j) % 2) g.fillRect(i * 32 + 2, j * 32 + 2, 28, 28);
    g.strokeStyle = '#1a2d5e'; g.lineWidth = 2; for (let i = 0; i <= 4; i++) { g.beginPath(); g.moveTo(i * 32, 0); g.lineTo(i * 32, 128); g.moveTo(0, i * 32); g.lineTo(128, i * 32); g.stroke(); }
    const tex = new T.CanvasTexture(cv); tex.wrapS = tex.wrapT = 1000; tex.repeat.set(R / 4, R / 4);
    const fl = new T.Mesh(new T.CircleGeometry(R, 72), new T.MeshBasicMaterial({ map: tex })); fl.rotation.x = -Math.PI / 2; fl.position.y = -0.3; scene.add(fl);
    const out = new T.Mesh(new T.RingGeometry(R, R + 120, 72), new T.MeshBasicMaterial({ color: 0x0a1a3a })); out.rotation.x = -Math.PI / 2; out.position.y = -0.29; scene.add(out);
    const wm1 = new T.MeshBasicMaterial({ color: 0xff2d77 }), wm2 = new T.MeshBasicMaterial({ color: 0xff9a3d }), wg = new T.OctahedronGeometry(1, 0);
    for (let i = 0; i < 110; i++) { const a = i / 110 * 6.2832; const m = new T.Mesh(wg, i % 2 ? wm1 : wm2); m.position.set(Math.cos(a) * (R + 0.9), 0.6, Math.sin(a) * (R + 0.9)); m.scale.set(0.9, i % 3 ? 1.6 : 2.3, 0.9); m.rotation.y = a; scene.add(m); }
    const coralC = [0xff6fae, 0x9b6bff, 0x3dd9ff, 0xffd23f];
    for (let i = 0; i < 46; i++) { const a = rand(0, 6.28), d = rand(R + 4, R + 22), grp = new T.Group(); grp.position.set(Math.cos(a) * d, -0.3, Math.sin(a) * d); scene.add(grp); const c = pick(coralC);
      for (let k = 0; k < 4; k++) { const h = rand(1, 4); rb(G, 0.6, h, 0.6, c, rand(-1, 1), h / 2, rand(-1, 1), grp, 0.25, c); } }
    const mg = new T.BufferGeometry(), mp = []; for (let i = 0; i < 260; i++) mp.push(rand(-R, R), rand(2, 18), rand(-R, R)); mg.setAttribute('position', new T.Float32BufferAttribute(mp, 3));
    scene.add(new T.Points(mg, new T.PointsMaterial({ color: 0x7fffd4, size: 0.35, transparent: true, opacity: 0.6, blending: T.AdditiveBlending, depthWrite: false })));
    orbM = new T.InstancedMesh(new T.OctahedronGeometry(0.55), new T.MeshBasicMaterial({ color: 0xffffff }), MAXORB); orbM.frustumCulled = false; scene.add(orbM);
    for (let i = 0; i < MAXORB; i++) { ocol.push(new T.Color(0xffffff)); orbM.setColorAt(i, ocol[i]); }
    const body = new T.InstancedMesh(new T.RoundedBoxGeometry(1, 1, 1, 2, 0.3), new T.MeshLambertMaterial({ color: 0xffffff, emissive: 0x0d4a2a }), MAXSEG);
    const c1 = new T.Color(0x39ff88), c2 = new T.Color(0x18c46a), c3 = new T.Color(0xc6ffe0);
    for (let i = 0; i < MAXSEG; i++) body.setColorAt(i, i % 6 === 0 ? c3 : ((i >> 1) % 2 ? c2 : c1));
    body.frustumCulled = false; body.count = 0; scene.add(body);
    const head = new T.Group(); scene.add(head);
    rb(G, 1.3, 1.1, 1.3, 0x5dffa6, 0, 0, 0, head, 0.4, 0x0d5a32);
    const ef = new T.Group(); ef.rotation.y = Math.PI / 2; ef.position.set(0.62, 0.22, 0); head.add(ef); eyes(G, ef, 0, 0, 0, 0.55, 0.36);
    for (const s of [-1, 1]) { const an = rb(G, 0.1, 0.7, 0.1, 0x5dffa6, 0.1, 0.8, s * 0.3, head, 0.04); an.rotation.x = s * 0.4; rb(G, 0.26, 0.26, 0.26, 0xfff27a, 0, 0.4, 0, an, 0.1, 0x7a6a00); }
    const halo = new T.Mesh(new T.CircleGeometry(1.4, 24), new T.MeshBasicMaterial({ color: 0x39ff88, transparent: true, opacity: 0.25, blending: T.AdditiveBlending, depthWrite: false }));
    halo.rotation.x = -Math.PI / 2; halo.position.y = -0.5; head.add(halo);
    me = { body, head, halo, path: [], len: 10, ang: 0, tgt: 0, boost: false, dropT: 0 };
    uGroup = new T.Group(); scene.add(uGroup);
    uCore = new T.IcosahedronGeometry(0.9, 1); uSpike = new T.ConeGeometry(0.16, 0.9, 5);
    uMatA = new T.MeshLambertMaterial({ color: 0xb03bff, emissive: 0x3a0060, flatShading: true }); uMatB = new T.MeshLambertMaterial({ color: 0xff3355, emissive: 0x5a0010, flatShading: true });
    ptr = { has: false, x: 0, y: 0, down: false, touch: false };
    const el = G.renderer.domElement;
    const upd = e => { const r = el.getBoundingClientRect(); ptr.x = (e.clientX - r.left) / r.width * 2 - 1; ptr.y = -(e.clientY - r.top) / r.height * 2 + 1; ptr.touch = e.pointerType !== 'mouse'; ptr.has = true; };
    el.addEventListener('pointerdown', e => { upd(e); ptr.down = true; }); el.addEventListener('pointermove', upd);
    addEventListener('pointerup', () => { ptr.down = false; }); addEventListener('pointercancel', () => { ptr.down = false; });
    hudEl = document.createElement('div'); hudEl.style.cssText = 'position:fixed;top:62px;right:12px;z-index:5;background:rgba(8,12,30,.72);border:1px solid #2a3566;border-radius:10px;padding:6px 10px;font:800 13px system-ui;color:#cfe;pointer-events:none;line-height:1.5;text-align:right';
    msgEl = document.createElement('div'); msgEl.style.cssText = 'position:fixed;top:24%;left:0;right:0;text-align:center;font:900 24px system-ui;color:#fff;opacity:0;transition:opacity .3s;pointer-events:none;z-index:5';
    document.body.append(hudEl, msgEl);
    oa.fill(0); for (let i = 0; i < NORB; i++) rndOrb();
    me.path = [{ x: 0, z: 0 }]; for (let i = 0; i < 60; i++) me.path.push({ x: -i * SP, z: 0 });
    for (let i = 0; i < 5; i++) mkUrchin(G, i === 0);
    camH = 34; msgT = 0;
  },
  start(G) {
    oa.fill(0); for (let i = 0; i < NORB; i++) rndOrb();
    for (const u of urch) uGroup.remove(u.g); urch.length = 0; pfx.clear();
    me.len = 10; me.ang = -Math.PI / 2; me.tgt = me.ang; me.path = []; for (let i = 0; i < 60; i++) me.path.push({ x: 0, z: i * SP });
    me.head.visible = true; frenzy = 0; frenzyT = 8; G2 = G; pops = 0; score = 0; timeLeft = ROUND; spawnU = 3; ptr.down = false; ptr.has = false;
    for (let i = 0; i < 4; i++) mkUrchin(G, false);
  },
  idle(G, dt, t) {
    const f = me.path[0] || { x: 0, z: 0 }; const a = t * 0.15;
    const cx = G.state === 'over' ? f.x : Math.cos(a) * 18, cz = G.state === 'over' ? f.z : Math.sin(a) * 18;
    G.camera.position.set(cx, 42, cz + 20); G.camera.lookAt(cx, 0, cz); sky.position.copy(G.camera.position);
    moveUrchins(G, dt, t, false); pfx.update(dt); drawAll(t);
  },
  update(G, dt, t) {
    timeLeft -= dt; if (timeLeft <= 0) { timeLeft = 0; finish(G, 'Time!'); return; }
    if (G.held('left')) me.tgt = me.ang - 1.2; else if (G.held('right')) me.tgt = me.ang + 1.2;
    else if (ptr.has && (!ptr.touch || ptr.down)) { const dx = ptr.x * G.aspect, dz = -(ptr.y - 0.08); if (Math.hypot(dx, dz) > 0.04) me.tgt = Math.atan2(dz, dx); }
    me.boost = G.held('act') || G.held('up') || G.held('dash') || (ptr.down && !ptr.touch);
    frenzy = Math.max(0, frenzy - dt); frenzyT -= dt; if (frenzyT <= 0) { frenzyT = rand(12, 18); let has = false; for (let i = 0; i < MAXORB; i++) if (oa[i] && ov[i] === 7) has = true; if (!has) { const a = rand(0, 6.28), d = Math.sqrt(Math.random()) * (R - 8); addOrb(Math.cos(a) * d, Math.sin(a) * d, 7, 0xffd23f); } }
    me.halo.material.color.setHex(frenzy > 0 ? 0xffd23f : 0x39ff88);
    const r = rad(), turn = 4.4 - Math.min(1.6, me.len * 0.007);
    me.ang += Math.max(-turn * dt, Math.min(turn * dt, angDiff(me.tgt, me.ang)));
    const boosting = me.boost && me.len > 12; me.boosting = boosting; const sp = boosting ? 16 : 8.5;
    if (boosting) { me.len -= 1.5 * dt; me.dropT -= dt; if (me.dropT < 0) { me.dropT = 0.25; const tl = segPos(nSeg() - 1); addOrb(tl.x, tl.z, 1, 0x39ff88); } }
    const h0 = me.path[0], nx = h0.x + Math.cos(me.ang) * sp * dt, nz = h0.z + Math.sin(me.ang) * sp * dt;
    const l1 = me.path[1], dx = nx - l1.x, dz = nz - l1.z, dist = Math.hypot(dx, dz);
    me.path[0] = { x: nx, z: nz };
    if (dist >= SP) { const steps = Math.floor(dist / SP), pts = []; for (let s = steps; s >= 1; s--) pts.push({ x: l1.x + dx / dist * SP * s, z: l1.z + dz / dist * SP * s }); me.path.splice(1, 0, ...pts); }
    const need = Math.ceil(nSeg() * r * 0.75 / SP) + 4; if (me.path.length > need) me.path.length = need;
    const h = me.path[0], mag = r + (frenzy > 0 ? 9 : 2.8), ed = r + 0.6;
    for (let i = 0; i < MAXORB; i++) { if (!oa[i]) continue; const ddx = ox[i] - h.x, ddz = oz[i] - h.z; if (Math.abs(ddx) > mag || Math.abs(ddz) > mag) continue; const d = Math.hypot(ddx, ddz);
      if (d < ed) { oa[i] = 0; me.len += ov[i] * 0.5; score += ov[i] * (frenzy > 0 ? 2 : 1); if (ov[i] > 1) pfx.burst(ox[i], 0.5, oz[i], 0xfff27a, 3, 3, 3, 0.6);
        if (ov[i] === 7) { frenzy = 6; G.fx.sfx('power'); G.fx.flash('#ffd23f', 0.3); G.fx.shake(0.5); say('FRENZY! x2', '#ffd23f'); G.fx.burst(ox[i], 1, oz[i], 0xffd23f, 30, { speed: 9 }); } else if (ov[i] > 1) G.fx.sfx('coin'); else if (Math.random() < 0.3) G.fx.sfx('step'); } else if (d < mag) { ox[i] -= ddx / d * 0.4; oz[i] -= ddz / d * 0.4; } }
    if (Math.hypot(h.x, h.z) > R - r * 0.6) { finish(G, 'Zapped by the reef wall!'); return; }
    spawnU -= dt; const maxNow = Math.min(MAXU, 4 + Math.floor((ROUND - timeLeft) / 12));
    if (spawnU < 0 && urch.length < maxNow) { spawnU = rand(2, 4); mkUrchin(G, Math.random() < 0.3); }
    if (moveUrchins(G, dt, t, true)) { finish(G, 'Spiked by an urchin!'); return; }
    let n = 0; for (let i = 0; i < MAXORB; i++) n += oa[i]; if (n < NORB) for (let k = 0; k < 3; k++) rndOrb();
    G.setScore(score + Math.floor(me.len));
    const want = (G.aspect < 0.8 ? 30 : 21) + r * 10; camH += (want - camH) * dt * 2;
    G.camera.position.set(h.x, camH, h.z + camH * 0.42); G.camera.lookAt(h.x, 0, h.z); sky.position.copy(G.camera.position);
    if (msgT > 0) { msgT -= dt; if (msgT <= 0) msgEl.style.opacity = 0; }
    const m = Math.floor(timeLeft / 60), s = Math.floor(timeLeft % 60);
    hudEl.innerHTML = `<span style="color:${timeLeft < 15 ? '#ff6b8a' : '#fff'}">⏱ ${m}:${String(s).padStart(2, '0')}</span><br>Length ${Math.floor(me.len)}<br>Pops ${pops}${frenzy > 0 ? `<br><span style="color:#ffd23f">FRENZY x2 ${frenzy.toFixed(1)}s</span>` : ''}`;
    pfx.update(dt); drawAll(t);
    window.__dbg = { len: +me.len.toFixed(1), x: +h.x.toFixed(1), z: +h.z.toFixed(1), urch: urch.length, pops, time: Math.round(timeLeft) };
  },
});
function finish(G, msg) {
  G.fx.sfx('boom'); G.fx.shake(1.4); G.fx.flash('#ff3df2', 0.35); G.fx.buzz(120);
  const h = me.path[0]; pfx.burst(h.x, 1, h.z, [0x39ff88, 0xffffff, 0xfff27a], 40, 10, 7, 1.6); me.head.visible = false;
  G.over(score + Math.floor(me.len), msg);
}
function moveUrchins(G, dt, t, live) {
  let dead = false; const r = rad(), h = me.path[0], n = live ? nSeg() : 0;
  for (let k = urch.length - 1; k >= 0; k--) { const u = urch[k];
    u.born = Math.min(1, u.born + dt * 1.5); u.g.scale.setScalar(Math.max(0.01, u.born * u.r / 1.15));
    if (live && h) { const dx = h.x - u.x, dz = h.z - u.z, d = Math.hypot(dx, dz) || 1; if (d < 30) { u.vx += dx / d * dt * (u.big ? 1.2 : 0.8); u.vz += dz / d * dt * (u.big ? 1.2 : 0.8); } }
    const spd = Math.hypot(u.vx, u.vz), mx = u.big ? 2.6 : 3.8; if (spd > mx) { u.vx *= mx / spd; u.vz *= mx / spd; }
    u.x += u.vx * dt; u.z += u.vz * dt;
    const dc = Math.hypot(u.x, u.z); if (dc > R - u.r - 1) { const nx = u.x / dc, nz = u.z / dc, dot = u.vx * nx + u.vz * nz; u.vx -= 2 * dot * nx; u.vz -= 2 * dot * nz; u.x = nx * (R - u.r - 1.1); u.z = nz * (R - u.r - 1.1); }
    u.g.position.set(u.x, u.r * 0.9 + Math.sin(t * 3 + k) * 0.2, u.z); u.g.rotation.y = Math.atan2(u.vx, u.vz);
    u.hit = Math.max(0, u.hit - dt);
    if (!live || u.born < 1) continue;
    if (Math.hypot(h.x - u.x, h.z - u.z) < u.r + r * 0.55) { dead = true; continue; }
    if (u.hit > 0) continue;
    for (let i = 3; i < n; i += 2) { const p = segPos(i); if (Math.abs(p.x - u.x) > u.r + r || Math.abs(p.z - u.z) > u.r + r) continue;
      if (Math.hypot(p.x - u.x, p.z - u.z) < u.r + r * 0.6) { u.hp--; u.hit = 0.6; if (u.hp <= 0) popUrchin(G, u); else { pfx.burst(u.x, 1, u.z, 0xffffff, 10, 6, 4, 1); const dx = u.x - p.x, dz = u.z - p.z, d = Math.hypot(dx, dz) || 1; u.vx = dx / d * 6; u.vz = dz / d * 6; } break; } }
  }
  return dead;
}
function drawAll(t) {
  if (me.path.length > 1 && me.head.visible) { const n = nSeg(), r = rad(), pul = me.boosting ? 1 + Math.sin(t * 30) * 0.08 : 1;
    for (let i = 0; i < n; i++) { const p = segPos(i), q = segPos(i + 1), s = r * 1.5 * (1 - (i / n) * 0.4) * pul;
      dummy.position.set(p.x, s / 2 - 0.2 + Math.sin(t * 6 - i * 0.5) * 0.08, p.z); dummy.scale.set(s, s, s); dummy.rotation.set(0, -Math.atan2(p.z - q.z, p.x - q.x), 0); dummy.updateMatrix(); me.body.setMatrixAt(i, dummy.matrix); }
    me.body.count = n; me.body.instanceMatrix.needsUpdate = true;
    const h = me.path[0]; me.head.position.set(h.x, r * 0.9, h.z); me.head.rotation.y = -me.ang; me.head.scale.setScalar(r * 1.5 * pul);
    me.halo.material.opacity = me.boosting ? 0.6 : 0.25;
  } else me.body.count = 0;
  for (let i = 0; i < MAXORB; i++) { if (oa[i]) { const s = ov[i] === 7 ? 2.4 + Math.sin(t * 6) * 0.4 : 0.6 + ov[i] * 0.3 + Math.sin(t * 4 + i) * 0.12; dummy.position.set(ox[i], 0.25 + Math.sin(t * 2 + i) * 0.1, oz[i]); dummy.rotation.set(0, t * 2 + i, 0); dummy.scale.set(s, s, s); } else { dummy.position.set(0, -50, 0); dummy.scale.set(0.001, 0.001, 0.001); }
    dummy.updateMatrix(); orbM.setMatrixAt(i, dummy.matrix); }
  orbM.instanceMatrix.needsUpdate = true;
}
testHook(G0, O);
