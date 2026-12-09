// Stack Up — drop sliding slabs; overhang gets sliced off, perfect drops grow the slab.
import { game, rand } from '../vr.js?v=1';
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

let sky, pfx, isle;
const sgeo = (G, w, d) => new G.T.RoundedBoxGeometry(w, H, d, 2, 0.07);
const H = 0.6, BASE = 4.2, RANGE = 6.5;
let slowN = 1, slowT = 0, tower, debris, fx, cur, prev, axis, dir, speed, score, combo, hue0, camY, dropped, zoom, flashT;
function hsl(G, i) { return new G.T.Color().setHSL(((hue0 + i * 0.022) % 1 + 1) % 1, 0.62, 0.58); }
function slab(G, w, d, x, y, z, i, parent) {
  const m = new G.T.Mesh(sgeo(G, w, d), new G.T.MeshLambertMaterial({ color: hsl(G, i) }));
  m.position.set(x, y, z); m.userData = { w, d }; (parent || tower).add(m); return m;
}
function spawn(G) {
  axis = score % 2 === 0 ? 'x' : 'z';
  const y = (score + 1) * H;
  const w = prev.userData.w, d = prev.userData.d;
  const start = RANGE * (Math.random() < 0.5 ? -1 : 1);
  dir = -Math.sign(start);
  cur = slab(G, w, d, axis === 'x' ? start : prev.position.x, y, axis === 'z' ? start : prev.position.z, score + 1);
}
function drop(G) {
  if (!cur || dropped) return;
  const a = axis, size = a === 'x' ? cur.userData.w : cur.userData.d;
  const delta = cur.position[a] - prev.position[a], over = Math.abs(delta);
  if (over < 0.14) {
    cur.position[a] = prev.position[a]; combo++;
    if (combo >= 3) { // reward: grow back a little
      const g = 0.3; const nw = Math.min(BASE, cur.userData.w + (a === 'x' ? g : 0)), nd = Math.min(BASE, cur.userData.d + (a === 'z' ? g : 0));
      cur.geometry.dispose(); cur.geometry = sgeo(G, nw, nd); cur.userData.w = nw; cur.userData.d = nd;
    }
    flash(G, cur, combo); G.fx.sfx(combo > 1 ? 'combo' : 'coin'); if (combo > 1) G.fx.combo(combo); G.fx.buzz(20);
  } else if (over >= size) {
    // total miss
    dropped = true; tower.remove(cur); debris.add(cur); cur.userData.v = new G.T.Vector3(0, 0, 0); cur.userData.r = rand(-2, 2);
    G.fx.sfx('boom'); G.fx.shake(1); G.over(score, score >= 30 ? 'Sky high!' : 'Missed!'); cur = null; return;
  } else {
    combo = 0;
    const keep = size - over, sgn = Math.sign(delta);
    const keepC = prev.position[a] + delta / 2;
    const cutC = keepC + sgn * (keep / 2 + over / 2);
    const w = a === 'x' ? keep : cur.userData.w, d = a === 'z' ? keep : cur.userData.d;
    const cw = a === 'x' ? over : cur.userData.w, cd = a === 'z' ? over : cur.userData.d;
    const y = cur.position.y;
    const piece = slab(G, cw, cd, a === 'x' ? cutC : cur.position.x, y, a === 'z' ? cutC : cur.position.z, score + 1, debris);
    piece.userData.v = new G.T.Vector3(a === 'x' ? sgn * 1.5 : 0, 0, a === 'z' ? sgn * 1.5 : 0); piece.userData.r = sgn * 2.5; piece.userData.ax = a;
    pfx.burst(piece.position.x, y, piece.position.z, hsl(G, score + 1).getHex(), 8, 3, 2, 0.8);
    cur.geometry.dispose(); cur.geometry = sgeo(G, w, d); cur.userData.w = w; cur.userData.d = d; cur.position[a] = keepC;
    G.fx.sfx('hit'); G.fx.shake(0.25);
  }
  if (cur.material.emissive) cur.material.emissive.setHex(0);
  score++; prev = cur; G.setScore(score);
  if (score % 10 === 0) { slowN = Math.min(3, slowN + 1); G.fx.sfx('power'); G.fx.flash('#ffffff', 0.25); G.fx.toast(score + ' floors! +1 slow-mo (Shift / Slow button)'); G.fx.pop(score + 'F', cur.position.x, cur.position.y + 1.2, cur.position.z, '#ffd23f'); }
  speed = Math.min(11, 4.2 + score * 0.12);
  spawn(G);
}
function flash(G, m, c) {
  const r = new G.T.Mesh(new G.T.PlaneGeometry(m.userData.w + 0.3, m.userData.d + 0.3), new G.T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.8, depthWrite: false }));
  r.rotation.x = -Math.PI / 2; r.position.set(m.position.x, m.position.y - H / 2 + 0.01, m.position.z); r.userData.t = 0; fx.add(r);
  pfx.burst(m.position.x, m.position.y + 0.3, m.position.z, [0xffffff, 0xfff3a0, hsl(G, score).getHex()], 18 + c * 4, 5, 5, 1.2);
  const el = document.getElementById('su-msg'); el.textContent = c >= 3 ? 'PERFECT x' + c + '  +GROW' : 'PERFECT' + (c > 1 ? ' x' + c : ''); el.style.opacity = 1; flashT = 0.9;
}
let O; const G0 = game(O = {
  id: 'stackup', title: 'Stack Up', sky: 0x2a2350, fov: 45,
  keys: '[Space] / [Enter] drop · [Shift] / [E] slow-mo',
  howto: 'Tap, click or press Space to drop the sliding slab. Shift or E (or the clock button) slows the slab for 3 seconds — you start with one and earn another every 10 floors.<br>Overhang gets sliced off. Land 3 perfect drops in a row to grow it back!',
  padR: ['act'],
  init(G) {
    const { T, scene } = G; window.__T = T.Color;
    sky = skyDome(G, '#ffffff', '#d9dcf0', '#9aa0c8'); pfx = particles(G, 220, 0.22);
    isle = new T.Group(); scene.add(isle);
    rb(G, 9, 1.6, 9, 0x6dbb5a, 0, -8 * H - 0.6, 0, isle, 0.4); rb(G, 7.6, 3, 7.6, 0x8a6a4a, 0, -8 * H - 2.6, 0, isle, 0.5); rb(G, 5, 2.4, 5, 0x6e5238, 0, -8 * H - 4.8, 0, isle, 0.6); rb(G, 2.4, 1.6, 2.4, 0x5a4230, 0, -8 * H - 6.4, 0, isle, 0.5);
    for (const [x, z, sc] of [[-3.5, -3.2, 0.7], [3.4, -3.4, 0.55], [-3.4, 3.3, 0.6], [3.5, 3, 0.75]]) { const t = tree(G, x, z, sc, isle); t.position.y = -8 * H + 0.2; }
    for (const [x, z] of [[-2, 3.8], [3.9, 0.5]]) rb(G, 0.8, 0.5, 0.7, 0x9a9aa8, x, -8 * H + 0.4, z, isle, 0.2);
    for (let i = 0; i < 26; i++) { const a = rand(0, 6.28), r = rand(12, 30); cloud(G, Math.cos(a) * r, rand(-6, 70), Math.sin(a) * r, rand(0.8, 1.8)); }
    tower = new T.Group(); debris = new T.Group(); fx = new T.Group(); scene.add(tower, debris, fx);
    const m = document.createElement('div'); m.id = 'su-msg';
    m.style.cssText = 'position:fixed;top:22%;left:0;right:0;text-align:center;font:900 26px system-ui;color:#fff;text-shadow:0 3px 0 rgba(0,0,0,.35);opacity:0;transition:opacity .3s;pointer-events:none;z-index:5';
    document.body.appendChild(m);
    const sb = document.createElement('button'); sb.className = 'touch-only'; sb.textContent = 'Slow-mo'; sb.style.cssText = 'position:fixed;left:14px;bottom:22px;z-index:6;font:900 15px system-ui;color:#fff;background:rgba(40,60,120,.85);border:2px solid #9fd8ff;border-radius:14px;padding:12px 16px';
    sb.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); if (G.state === 'play') G._slow(); }); if (!matchMedia('(hover:hover) and (pointer:fine)').matches) document.body.appendChild(sb);
    G._slow = () => { if (slowT > 0) return; if (slowN > 0) { slowN--; slowT = 3; G.fx.sfx('dash'); G.fx.flash('#9fd8ff', 0.2); } else G.fx.toast('No slow-mo left — every 10 floors earns one'); };
    G.onPress(k => { if (k === 'act' || k === 'up' || k === 'down') drop(G); if (k === 'dash' || k === 'use') G._slow(); });
    G.renderer.domElement.addEventListener('pointerdown', e => { if (G.state === 'play') { e.preventDefault(); drop(G); } });
    hue0 = Math.random(); this.reset(G);
  },
  reset(G) {
    G.clear(tower); G.clear(debris); G.clear(fx);
    for (let i = 0; i < 8; i++) slab(G, BASE, BASE, 0, -i * H, 0, -i); pfx && pfx.clear();
    sky && sky.material.color.setHSL((hue0 + 0.5) % 1, 0.55, 0.62);
    prev = tower.children[0]; slowN = 1; slowT = 0; score = 0; combo = 0; cur = null; dropped = false; camY = 0; zoom = 1; flashT = 0; speed = 4.2;
    window.__dbg = { score: 0 };
  },
  start(G) { hue0 = Math.random(); this.reset(G); spawn(G); },
  idle(G, dt, t) {
    const R = 13 * zoomFor(G) * (G.state === 'over' ? Math.max(1, 0.4 + score * 0.045) : 1);
    const cy = G.state === 'over' ? score * H * 0.5 : camY + 2;
    G.camera.position.set(Math.cos(t * 0.3) * R, cy + R * 0.55, Math.sin(t * 0.3) * R); G.camera.lookAt(0, cy, 0);
    sky.position.copy(G.camera.position); pfx.update(dt); tickFx(G, dt);
  },
  update(G, dt, t) {
    if (cur) {
      slowT = Math.max(0, slowT - dt); cur.position[axis] += dir * speed * (slowT > 0 ? 0.4 : 1) * dt;
      if (cur.material.emissive) cur.material.emissive.setHSL(slowT > 0 ? 0.55 : 0.12, 0.8, 0.12 + 0.08 * Math.sin(t * 8));
      if (Math.abs(cur.position[axis]) > RANGE) { cur.position[axis] = Math.sign(cur.position[axis]) * RANGE; dir *= -1; }
    }
    camY += (score * H - camY) * Math.min(1, dt * 4);
    const R = 13 * zoomFor(G);
    G.camera.position.set(R * 0.72, camY + 1 + R * 0.6, R * 0.72); G.camera.lookAt(0, camY + 0.3, 0);
    sky.material.color.setHSL(((hue0 + score * 0.022 + 0.5) % 1), 0.55, 0.62); sky.position.copy(G.camera.position); pfx.update(dt);
    tickFx(G, dt);
    G.setScore(score, score + (slowN ? ' · slow-mo ' + slowN : '') + (slowT > 0 ? ' slow' : '')); window.__dbg = { score, combo, slowN, slowT: +slowT.toFixed(1), del: cur ? +(cur.position[axis] - prev.position[axis]).toFixed(2) : 0, w: prev.userData.w.toFixed(2), d: prev.userData.d.toFixed(2) };
  },
});
function zoomFor(G) { return G.aspect < 0.8 ? 1.55 : 1; }
function tickFx(G, dt) {
  for (let i = debris.children.length - 1; i >= 0; i--) { const p = debris.children[i]; const v = p.userData.v; v.y -= 22 * dt; p.position.addScaledVector(v, dt);
    if (p.userData.ax === 'x') p.rotation.z -= p.userData.r * dt; else p.rotation.x += p.userData.r * dt;
    if (p.position.y < camY - 30) { debris.remove(p); p.geometry.dispose(); } }
  for (let i = fx.children.length - 1; i >= 0; i--) { const r = fx.children[i]; r.userData.t += dt; r.scale.setScalar(1 + r.userData.t * 1.2); r.material.opacity = Math.max(0, 0.8 - r.userData.t * 1.6); if (r.userData.t > 0.5) fx.remove(r); }
  if (flashT > 0) { flashT -= dt; if (flashT <= 0) document.getElementById('su-msg').style.opacity = 0; }
}
testHook(G0, O);
