// Spiral Drop — rotate the tower so the bouncing ball drops through the gaps. Avoid red!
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

const SEG = 12, SPACING = 4, BR = 0.42, RB = 2.3, NPLAT = 14;
const PAL = [[0xffd23f, 0xff8a3d], [0x6fd3ff, 0x3d7bff], [0xb6ff8a, 0x3fd65a], [0xff9be0, 0xb05cff], [0x7fffd4, 0x21d4c4]];
let stars = [], slamT = 0, tower, plats, ball, bface, by, vy, rotY, rotV, level, score, combo, camY, sky, pfx, segGeo, pole, ptr, msgEl, msgT, nextIdx, splats, hudEl, finish, flying, squash, matRed, matCol, matCol2, matGold;
function say(t, c = '#fff') { msgEl.textContent = t; msgEl.style.color = c; msgEl.style.opacity = 1; msgT = 1.1; }
function buildLevel(G) {
  const T = G.T; G.clear(tower); plats = []; flying = flying || []; splats = []; stars = [];
  const pal = PAL[(level - 1) % PAL.length];
  matCol = new T.MeshLambertMaterial({ color: pal[0] }); matCol2 = new T.MeshLambertMaterial({ color: pal[1] });
  const nP = NPLAT + Math.min(10, level * 2);
  pole = new T.Group(); tower.add(pole);
  const pg = new T.CylinderGeometry(0.95, 0.95, SPACING, 16);
  for (let i = -1; i <= nP + 1; i++) { const m = new T.Mesh(pg, lmat(T, i % 2 ? 0xf4f0ff : 0xe0d8ff)); m.position.y = -i * SPACING - SPACING / 2; pole.add(m); }
  for (let i = 0; i < nP; i++) {
    const g = new T.Group(); g.position.y = -i * SPACING; tower.add(g);
    const segs = new Array(SEG).fill(1); // 1 normal, 2 red, 0 gap
    const gapStart = (Math.random() * SEG) | 0, gapLen = i === 0 ? 3 : pick([2, 2, 3]);
    for (let k = 0; k < gapLen; k++) segs[(gapStart + k) % SEG] = 0;
    if (i === 0) { // first gap not directly under the ball start
    }
    const nRed = i < 1 ? 0 : Math.min(5, Math.floor(rand(0, 1.5 + level * 0.6)));
    for (let k = 0; k < nRed; k++) { const s = (Math.random() * SEG) | 0; if (segs[s] === 1) segs[s] = 2; }
    const meshes = [];
    for (let s = 0; s < SEG; s++) { if (!segs[s]) { meshes.push(null); continue; }
      const m = new T.Mesh(segGeo, segs[s] === 2 ? matRed : (s % 2 ? matCol : matCol2)); m.rotation.y = s * Math.PI * 2 / SEG; g.add(m); meshes.push(m);
      if (segs[s] === 2) { const sp = new T.Mesh(new T.ConeGeometry(0.16, 0.4, 4), matRed); const a = (s + 0.5) * Math.PI * 2 / SEG; sp.position.set(Math.sin(a) * 2.4, 0.4, Math.cos(a) * 2.4); g.add(sp); } }
    let star = null;
    if (i > 0 && Math.random() < 0.4) { star = new T.Mesh(_geo.star || (_geo.star = new T.OctahedronGeometry(0.34)), _mat.star || (_mat.star = new T.MeshLambertMaterial({ color: 0xffe066, emissive: 0xb07a00 }))); const a = (gapStart + gapLen / 2) * Math.PI * 2 / SEG; star.position.set(Math.sin(a) * RB, 1.1, Math.cos(a) * RB); g.add(star); stars.push(star); }
    plats.push({ g, segs, meshes, y: -i * SPACING, passed: false, star });
  }
  // finish platform
  const fy = -nP * SPACING; finish = new T.Group(); finish.position.y = fy; tower.add(finish);
  const fm = new T.Mesh(new T.CylinderGeometry(3.5, 3.5, 0.6, 32), matGold); finish.add(fm);
  for (let s = 0; s < 16; s++) { const a = s / 16 * 6.283; rb(G, 0.3, 0.3, 0.3, s % 2 ? 0xffffff : 0xff4d6d, Math.sin(a) * 3.2, 0.45, Math.cos(a) * 3.2, finish, 0.08); }
  plats.push({ g: finish, finish: true, y: fy, passed: false });
  // rotate first platform so the ball starts above solid ground
  const p0 = plats[0]; let solid = 0; for (let s = 0; s < SEG; s++) if (p0.segs[s] === 1 && p0.segs[(s + 1) % SEG] === 1) { solid = s; break; }
  rotY = -(solid + 1) * Math.PI * 2 / SEG; tower.rotation.y = rotY;
  by = 1.6; vy = 0; combo = 0; nextIdx = 0; camY = 0;
}
function segUnderBall() { let th = -rotY; th = ((th % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2); return Math.floor(th / (Math.PI * 2 / SEG)) % SEG; }
function breakPlat(G, p) {
  for (let s = 0; s < SEG; s++) { const m = p.meshes[s]; if (!m) continue; const wp = new G.T.Vector3(); m.getWorldPosition(wp);
    p.g.remove(m); G.scene.add(m); m.position.copy(wp); m.position.y = p.y; m.rotation.y = s * Math.PI * 2 / SEG + rotY;
    const a = (s + 0.5) * Math.PI * 2 / SEG + rotY; flying.push({ m, vx: Math.sin(a) * rand(5, 9), vz: Math.cos(a) * rand(5, 9), vy: rand(2, 6), r: rand(-6, 6), t: 0 }); }
  tower.remove(p.g);
}
let O; const G0 = game(O = {
  id: 'spiraldrop', title: 'Spiral Drop', sky: 0x2a2350, fov: 50,
  howto: 'Drag left/right (or ◀ ▶ arrows) to spin the tower. The ball bounces on its own — line up the gaps to drop through!<br>Red is deadly. Fall through 3 floors in a row to turn into a fireball and smash anything. Drop through gaps with a gold star for +5. Space / ▼ slams the ball down early.',
  keys: '[←] [→] / [A] [D] spin tower · [Shift] fast spin · [Space] / [↓] slam down',
  padL: ['left'], padR: ['down', 'right'],
  init(G) {
    const { T, scene } = G;
    sky = skyDome(G, '#ffb3d9', '#b9a8ff', '#6f8cff'); pfx = particles(G, 260, 0.2); pfx.grav = 18;
    segGeo = new T.CylinderGeometry(3.4, 3.4, 0.5, 4, 1, false, 0.01, Math.PI * 2 / SEG - 0.02);
    matRed = new T.MeshLambertMaterial({ color: 0xff2d55, emissive: 0x5a0012 }); matGold = new T.MeshLambertMaterial({ color: 0xffd23f, emissive: 0x4a3a00 });
    tower = new T.Group(); scene.add(tower);
    for (let i = 0; i < 30; i++) { const a = rand(0, 6.28), d = rand(16, 40); cloud(G, Math.cos(a) * d, rand(-200, 20), Math.sin(a) * d - 10, rand(1.5, 3)); }
    // ball with face
    ball = new T.Group(); scene.add(ball);
    const bm = new T.Mesh(new T.SphereGeometry(BR, 20, 14), new T.MeshLambertMaterial({ color: 0xffffff, emissive: 0x222222 })); ball.add(bm); ball.userData.m = bm;
    bface = new T.Group(); bface.position.set(0, 0.05, BR * 0.92); ball.add(bface); eyes(G, bface, 0, 0, 0, 0.26, 0.15);
    ptr = { down: false, lx: 0 };
    G.onPress(k => { if ((k === 'act' || k === 'down') && vy > -14) { vy = -16; G.fx.sfx('dash'); } });
    const el = G.renderer.domElement;
    el.addEventListener('pointerdown', e => { ptr.down = true; ptr.lx = e.clientX; });
    addEventListener('pointermove', e => { if (!ptr.down || G.state !== 'play') return; const dx = e.clientX - ptr.lx; ptr.lx = e.clientX; rotY += dx * 0.012; });
    addEventListener('pointerup', () => { ptr.down = false; }); addEventListener('pointercancel', () => { ptr.down = false; });
    msgEl = document.createElement('div'); msgEl.style.cssText = 'position:fixed;top:20%;left:0;right:0;text-align:center;font:900 26px system-ui;text-shadow:0 3px 0 rgba(0,0,0,.35);opacity:0;transition:opacity .3s;pointer-events:none;z-index:5';
    hudEl = document.createElement('div'); hudEl.style.cssText = 'position:fixed;top:62px;left:0;right:0;display:flex;justify-content:center;pointer-events:none;z-index:5';
    document.body.append(msgEl, hudEl);
    level = 1; score = 0; flying = []; buildLevel(G); squash = 0; msgT = 0;
  },
  start(G) { level = 1; score = 0; slamT = 0; for (const f of flying) G.scene.remove(f.m); flying = []; buildLevel(G); pfx.clear(); ball.visible = true; },
  idle(G, dt, t) { tower.rotation.y = rotY + Math.sin(t * 0.5) * 0.3; ball.position.set(0, 1.2 + Math.abs(Math.sin(t * 3)) * 1.4, RB); camera(G, dt, true); tick(G, dt); },
  update(G, dt, t) {
    const spd = G.held('dash') ? 5.6 : 3.2; if (G.held('left')) rotY -= spd * dt; if (G.held('right')) rotY += spd * dt;
    for (const st of stars) { st.rotation.y += dt * 3; st.position.y = 1.1 + Math.sin(performance.now() / 300 + st.position.x) * 0.15; }
    tower.rotation.y = rotY;
    vy = Math.max(-22, vy - 32 * dt); const oy = by; by += vy * dt;
    const fire = combo >= 3;
    // landing check against next platform
    const p = plats[nextIdx];
    if (p && vy < 0 && oy - BR >= p.y + 0.25 - 0.001 && by - BR < p.y + 0.25) {
      if (p.finish) { score += 10 * level; pfx.burst(0, p.y + 1, RB, [0xffd23f, 0xffffff, 0xff4d6d, 0x6fd3ff], 50, 9, 9, 1.4); say('Level ' + level + ' clear!', '#ffd23f'); G.fx.sfx('win'); G.fx.flash('#ffd23f', 0.25); level++; for (const f of flying) G.scene.remove(f.m); flying = []; buildLevel(G); G.setScore(score); return; }
      const s = segUnderBall(), kind = p.segs[s];
      if (kind === 0) { // fall through
        p.passed = true; nextIdx++; combo++; score += combo; breakPlat(G, p); pfx.burst(0, p.y, RB, 0xffffff, 6, 4, 2, 0.6); G.fx.sfx(combo >= 3 ? 'dash' : 'step'); if (combo > 1) G.fx.combo(combo);
        if (p.star) { score += 5; G.fx.sfx('coin'); G.fx.pop('+5', 0, p.y + 1.5, RB, '#ffe066'); pfx.burst(0, p.y + 1, RB, 0xffe066, 14, 6, 4, 0.8); }
        if (combo === 3) say('FIREBALL!', '#ff8a3d'); else if (combo > 1) say('+' + combo, '#fff');
      } else if (fire) { // smash
        p.passed = true; nextIdx++; score += combo + 2; breakPlat(G, p); combo = 0; by = p.y + 0.25 + BR; vy = 11; squash = 1; G.fx.sfx('boom'); G.fx.shake(0.7);
        pfx.burst(0, p.y + 0.5, RB, [0xff8a3d, 0xffd23f, 0xff2d55], 34, 9, 6, 1.4); say('SMASH!', '#ffd23f');
      } else if (kind === 2) { ball.visible = false; G.fx.sfx('hurt'); G.fx.shake(1); G.fx.flash('#ff2d55', 0.35); pfx.burst(0, p.y + 0.5, RB, [0xffffff, 0xff2d55], 30, 7, 5, 1.2); G.over(score, 'Hit a red zone!'); return; }
      else { by = p.y + 0.25 + BR; vy = 11; combo = 0; squash = 1; G.fx.sfx('jump');
        const sp = new G.T.Mesh(new G.T.CircleGeometry(0.42 + Math.random() * 0.15, 10), new G.T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85 }));
        sp.rotation.x = -Math.PI / 2; const a = -rotY; sp.position.set(Math.sin(a) * RB, 0.26, Math.cos(a) * RB); p.g.add(sp); splats.push(sp); if (splats.length > 10) { const o = splats.shift(); o.parent && o.parent.remove(o); }
        pfx.burst(0, p.y + 0.3, RB, 0xffffff, 5, 2.5, 2.5, 0.5); }
    }
    ball.position.set(0, by, RB);
    squash = Math.max(0, squash - dt * 6); const sq = Math.sin(squash * Math.PI) * 0.3;
    ball.scale.set(1 + sq, 1 - sq, 1 + sq);
    ball.userData.m.material.color.set(fire ? 0xff8a3d : 0xffffff); ball.userData.m.material.emissive.set(fire ? 0x7a2a00 : 0x222222);
    if (fire && Math.random() < 0.6) pfx.burst(0, by, RB, [0xff8a3d, 0xffd23f], 1, 1, 2, 0.6);
    camera(G, dt, false); tick(G, dt);
    G.setScore(score);
    const tot = plats.length - 1, prog = Math.min(1, nextIdx / tot);
    hudEl.innerHTML = `<div style="display:flex;align-items:center;gap:8px;font:800 13px system-ui;color:#fff"><span>${level}</span><div style="width:160px;height:10px;border-radius:6px;background:rgba(0,0,0,.3);overflow:hidden"><div style="width:${prog * 100}%;height:100%;background:#ffd23f"></div></div><span>${level + 1}</span></div>`;
    window.__dbg = { by: +by.toFixed(2), vy: +vy.toFixed(1), next: nextIdx, combo, level, seg: segUnderBall(), kind: plats[nextIdx]?.segs?.[segUnderBall()] };
  },
});
function camera(G, dt, idle) {
  const target = Math.min(camY, by); camY += (target - camY) * Math.min(1, dt * 5); if (!idle) camY = Math.min(camY, by + 0.5);
  const d = G.aspect < 0.8 ? 1.45 : 1;
  G.camera.position.set(0, camY + 5.5 * d, 12 * d); G.camera.lookAt(0, camY - 2, 0); sky.position.copy(G.camera.position);
}
function tick(G, dt) {
  for (let i = flying.length - 1; i >= 0; i--) { const f = flying[i]; f.t += dt; f.vy -= 20 * dt; f.m.position.x += f.vx * dt; f.m.position.y += f.vy * dt; f.m.position.z += f.vz * dt; f.m.rotation.x += f.r * dt; f.m.rotation.z += f.r * dt * 0.6; f.m.scale.setScalar(Math.max(0.01, 1 - f.t * 0.8));
    if (f.t > 1.2) { G.scene.remove(f.m); flying.splice(i, 1); } }
  pfx.update(dt);
  if (msgT > 0) { msgT -= dt; if (msgT <= 0) msgEl.style.opacity = 0; }
}
testHook(G0, O);
