// Target Rush — 30-second aim trainer. Hit the targets before they shrink away.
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

const DUR = 30;
const DESK = matchMedia('(hover:hover) and (pointer:fine)').matches;
let aim = { x: 0, y: 0.15 }, reticle, timeTex;
let targets, timeLeft, shots, hits, points, combo, hud, ray, ndc, spawnT, fx, pops, eyeTex, bullTex, goldTex, popCache, started;
function bullseye(gold) {
  const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d');
  const cols = gold === 'time' ? ['#e6f6ff', '#3d9bff', '#e6f6ff', '#3d9bff', '#ffffff'] : gold ? ['#fff3b0', '#ffd23f', '#ff9a1a', '#ffd23f', '#fff8d8'] : ['#ffffff', '#ff4f5e', '#ffffff', '#ff4f5e', '#ffffff'];
  for (let i = 0; i < 5; i++) { g.fillStyle = cols[i]; g.beginPath(); g.arc(128, 128, 124 - i * 24, 0, 7); g.fill(); }
  g.fillStyle = gold === 'time' ? '#0a3c8a' : gold ? '#b35a00' : '#c01830'; g.beginPath(); g.arc(128, 128, 14, 0, 7); g.fill();
  if (gold === 'time') { g.strokeStyle = '#0a3c8a'; g.lineWidth = 12; g.lineCap = 'round'; g.beginPath(); g.moveTo(128, 128); g.lineTo(128, 62); g.moveTo(128, 128); g.lineTo(176, 150); g.stroke(); }
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; return t;
}
function makeTarget(gold, time) {
  const g = new T.Group();
  const face = new T.Mesh(new T.CylinderGeometry(1, 1, 0.22, 32), [mat(time ? 0x2a6bd0 : gold ? 0xb37a10 : 0x8a5a2b), new T.MeshStandardMaterial({ map: time ? timeTex : gold ? goldTex : bullTex, roughness: 0.5, emissive: time ? 0x1a4fff : gold ? 0x553300 : 0x000000, emissiveIntensity: 0.25 }), mat(0x6b4426)]);
  face.rotation.x = Math.PI / 2; g.add(face); face.userData.hit = g;
  const rim = new T.Mesh(new T.TorusGeometry(1.02, 0.07, 8, 32), mat(gold ? 0xffd23f : 0xeef2ff, { metalness: 0.5, roughness: 0.3 })); rim.position.z = 0.1; g.add(rim);
  // little cartoon eyes peeking over the top
  for (const sx of [-0.32, 0.32]) { const e = new T.Mesh(new T.SphereGeometry(0.17, 12, 8), mat(0xffffff)); e.position.set(sx, 0.98, 0.05); g.add(e);
    const p = new T.Mesh(new T.SphereGeometry(0.08, 8, 6), mat(0x15151c)); p.position.set(sx, 0.99, 0.19); g.add(p); }
  rb(0.16, 1.6, 0.16, 0x7a4a26, 0, -1.6, -0.1, g, 0.05);
  return g;
}
function spawn(G) {
  const lvl = 1 - timeLeft / DUR, time = Math.random() < 0.06 && timeLeft > 4, gold = !time && Math.random() < 0.12;
  const tg = makeTarget(gold, time); const x = rand(-6.5, 6.5) * (G.aspect < 0.8 ? 0.55 : 1), y = rand(1.6, 6.8), z = rand(-3, 1);
  tg.position.set(x, y, z); G.scene.add(tg);
  const life = (gold ? 1.1 : 1.9) - lvl * 0.7;
  targets.push({ g: tg, life, max: life, gold, time, vx: gold ? rand(-3, 3) : 0, s0: G.aspect < 0.8 ? 0.85 : 0.95, born: 0 });
}
function popText(G, s, pos, color) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 96; const g = c.getContext('2d'); g.font = '900 64px system-ui,sans-serif'; g.textAlign = 'center'; g.lineWidth = 10; g.strokeStyle = '#1a1030'; g.strokeText(s, 128, 70); g.fillStyle = color; g.fillText(s, 128, 70);
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; const sp = new T.Sprite(new T.SpriteMaterial({ map: t, transparent: true, depthTest: false })); sp.scale.set(2.4, 0.9, 1); sp.position.copy(pos); sp.position.z += 0.6; G.scene.add(sp); pops.push({ sp, t: 0 });
}
function shoot(G, nx, ny) {
  if (G.state !== 'play' || timeLeft <= 0) return;
  started = true; shots++; G.fx.sfx('shoot'); ndc.set(nx, ny); ray.setFromCamera(ndc, G.camera);
  const meshes = targets.map(t => t.g.children[0]); const hit = ray.intersectObjects(meshes, false)[0];
  if (hit) { const i = targets.findIndex(t => t.g === hit.object.userData.hit), t = targets[i];
    const local = t.g.worldToLocal(hit.point.clone()), d = Math.hypot(local.x, local.y), bull = d < 0.25;
    combo++; hits++; const pts = Math.round((t.gold ? 250 : 100) * (0.5 + 0.5 * t.life / t.max) * (bull ? 1.5 : 1) * (1 + Math.min(1, combo * 0.05)));
    points += pts; if (t.time) { timeLeft += 3; G.fx.toast('+3 seconds!'); G.fx.sfx('power'); G.fx.flash('#3d9bff', 0.2); } else G.fx.sfx(t.gold || bull ? 'coin' : 'hit'); if (t.gold || bull) G.fx.shake(0.35); if (combo >= 2) G.fx.combo(combo); G.fx.buzz(12);
    fx.burst(t.g.position, t.gold ? 0xffd23f : 0xff4f5e, 16, 8, 0.18, 2, 0.6); fx.burst(t.g.position, 0xffffff, 8, 6, 0.12, 2, 0.5);
    popText(G, (bull ? 'BULL +' : '+') + pts, t.g.position, bull || t.gold ? '#ffd23f' : '#ffffff');
    G.scene.remove(t.g); targets.splice(i, 1); if (!targets.length) spawnT = Math.min(spawnT, 0.05);
  } else { if (combo >= 3) G.fx.toast('Combo lost'); combo = 0; G.fx.combo(0); const p = new T.Vector3(); ray.ray.at(14, p); fx.burst(p, 0x98a3c7, 5, 3, 0.1, 0, 0.3); }
  G.setScore(final()); upd();
}
const acc = () => shots ? hits / shots : 1;
const final = () => Math.round(points * (0.5 + 0.5 * acc()));
function upd() { if (!hud) return; hud.innerHTML = `<b style="font-size:22px;color:${timeLeft < 5 ? '#ff6b6b' : '#ffd23f'}">${Math.max(0, timeLeft).toFixed(1)}s</b><br><span style="font-size:13px;color:#cfd6ff">Hits ${hits} \u2022 Accuracy ${Math.round(acc() * 100)}%${combo > 2 ? ' \u2022 Combo x' + combo : ''}</span>`; }
game({
  id: 'targetrush', title: 'Target Rush', sky: 0x7cc6ff, fov: 55,
  howto: 'Tap or click the targets before they shrink away. 30 seconds!<br>Faster hits and bullseyes score more, gold targets are worth extra. Misses lower your accuracy bonus. Blue clock targets add +3 seconds.<br>Keyboard: arrows/WASD move the crosshair, Space fires, E snaps to the nearest target.',
  keys: '[Arrows] / [WASD] aim · [Space] fire · [E] snap to target',
  init(G) {
    bullTex = bullseye(false); goldTex = bullseye(true); timeTex = bullseye('time');
    reticle = document.createElement('div'); reticle.style.cssText = 'position:fixed;width:44px;height:44px;margin:-22px 0 0 -22px;border:3px solid #ffd23f;border-radius:50%;box-shadow:0 0 0 2px #1a1030,0 0 14px #ffd23f;pointer-events:none;z-index:5;display:none;transition:transform .08s'; reticle.innerHTML = '<div style="position:absolute;left:50%;top:50%;width:6px;height:6px;margin:-3px;background:#ff4f5e;border-radius:50%"></div>'; document.body.appendChild(reticle);
    G.onPress(k => { if (k === 'act') { shoot(G, aim.x, aim.y); reticle.style.transform = 'scale(.75)'; setTimeout(() => reticle.style.transform = '', 90); }
      if (k === 'use' && targets.length) { let b = null, bd = 9; for (const tg of targets) { const v = tg.g.position.clone().project(G.camera), d = Math.hypot(v.x - aim.x, v.y - aim.y); if (d < bd) { bd = d; b = v; } } if (b) { aim.x = b.x; aim.y = b.y; G.fx.sfx('tap'); } } });
    skyDome(G, [[0, '#3f8fff'], [0.55, '#9fd4ff'], [0.8, '#e7f4ff'], [1, '#ffe9c8']]);
    G.scene.fog = new T.Fog(0xcfe6ff, 30, 90);
    M.ground(G.scene, 140, 140, 0x5cc85a, { y: -1.8 });
    M.scatter(G.scene, 'tree', 18, { area: [40, 10], cz: -26, y: -1.8, scale: 1.4 });
    M.scatter(G.scene, 'pine', 14, { area: [46, 8], cz: -36, y: -1.8, scale: 1.7 });
    M.scatter(G.scene, 'bush', 12, { area: [16, 4], cz: -8, y: -1.8 });
    M.scatter(G.scene, 'flower', 30, { area: [14, 4], cz: 2, y: -1.8 });
    for (let i = 0; i < 6; i++) { const c = M.cloud(); c.position.set(rand(-30, 30), rand(12, 18), rand(-50, -30)); c.scale.setScalar(rand(1.5, 2.6)); G.scene.add(c); }
    // range backdrop: wooden wall with posts and bunting
    for (let i = -5; i <= 5; i++) rb(2.1, 8, 0.4, i % 2 ? 0xb9813f : 0xa8713a, i * 2.1, 2.2, -5, G.scene, 0.1);
    for (let i = -6; i <= 6; i += 3) rb(0.5, 9, 0.6, 0x7a4a26, i * 1.75, 2.6, -4.6, G.scene, 0.12);
    rb(23.5, 0.5, 0.8, 0x7a4a26, 0, 6.4, -4.6, G.scene, 0.12);
    for (let i = 0; i < 16; i++) { const fl = new T.Mesh(new T.ConeGeometry(0.4, 0.8, 3), mat(pick([0xff4f9a, 0xffd23f, 0x21d4c4, 0x3d7bff]), { flatShading: true })); fl.rotation.z = Math.PI; fl.position.set(-11 + i * 1.47, 5.8, -4.3); G.scene.add(fl); }
    const fence = M.fence(20); fence.position.set(0, -1.8, 4); G.scene.add(fence);
    rb(26, 0.6, 3, 0x8a5a33, 0, -1.6, 3.2, G.scene, 0.15);
    fx = makeFx(G); ray = new T.Raycaster(); ndc = new T.Vector2(); targets = []; pops = []; hits = shots = points = combo = 0; timeLeft = DUR;
    hud = document.createElement('div'); hud.style.cssText = 'position:fixed;top:64px;left:0;right:0;text-align:center;z-index:5;pointer-events:none;font-family:system-ui,sans-serif;color:#fff;text-shadow:0 2px 6px rgba(0,0,0,.6);display:none'; document.body.appendChild(hud);
    const cv = G.renderer.domElement; cv.style.cursor = 'crosshair';
    cv.addEventListener('pointerdown', e => { const r = cv.getBoundingClientRect(); shoot(G, (e.clientX - r.left) / r.width * 2 - 1, -(e.clientY - r.top) / r.height * 2 + 1); });
    G.onResize = () => { const m = G.aspect < 0.8; G.camera.position.set(0, 3.6, m ? 17 : 12.5); G.camera.lookAt(0, 3.6, 0); };
    G.onResize();
    window.__dbg = {}; window.__trTest = () => { timeLeft = 0.3; }; // test hook: end the round now
  },
  start(G) { for (const t of targets) G.scene.remove(t.g); targets = []; for (const p of pops) G.scene.remove(p.sp); pops = []; fx.clear();
    timeLeft = DUR; hits = shots = points = combo = 0; spawnT = 0.4; started = false; hud.style.display = 'block'; aim.x = 0; aim.y = 0.15; upd(); },
  idle(G, dt, t) { fx.update(dt); },
  update(G, dt, t) {
    fx.update(dt); timeLeft -= dt;
    const ax = (G.held('right') ? 1 : 0) - (G.held('left') ? 1 : 0), ay = (G.held('up') ? 1 : 0) - (G.held('down') ? 1 : 0), sp = G.held('dash') ? 0.7 : 1.5;
    aim.x = Math.max(-0.98, Math.min(0.98, aim.x + ax * sp * dt / Math.max(0.6, G.aspect) * 1.2)); aim.y = Math.max(-0.95, Math.min(0.9, aim.y + ay * sp * dt));
    reticle.style.display = DESK ? 'block' : 'none'; reticle.style.left = ((aim.x + 1) / 2 * innerWidth) + 'px'; reticle.style.top = ((1 - aim.y) / 2 * innerHeight) + 'px';
    for (const tg of targets) if (tg.time) tg.g.children[1].rotation.z = t * 3;
    for (let i = pops.length - 1; i >= 0; i--) { const p = pops[i]; p.t += dt; p.sp.position.y += dt * 1.5; p.sp.material.opacity = 1 - p.t; if (p.t > 1) { G.scene.remove(p.sp); pops.splice(i, 1); } }
    spawnT -= dt; const maxT = timeLeft > 20 ? 2 : timeLeft > 10 ? 3 : 4;
    if (spawnT <= 0 && targets.length < maxT) { spawn(G); spawnT = rand(0.35, 0.8) - (1 - timeLeft / DUR) * 0.2; }
    for (let i = targets.length - 1; i >= 0; i--) { const tg = targets[i]; tg.life -= dt; tg.born = Math.min(1, tg.born + dt * 6);
      const s = tg.s0 * Math.max(0.02, tg.life / tg.max) * (tg.born < 1 ? 1 - Math.pow(1 - tg.born, 3) : 1); tg.g.scale.setScalar(s);
      if (tg.vx) { tg.g.position.x += tg.vx * dt; if (Math.abs(tg.g.position.x) > 6.5 * (G.aspect < 0.8 ? 0.55 : 1)) tg.vx *= -1; }
      tg.g.rotation.y = Math.sin(t * 4 + i) * 0.15;
      if (tg.life <= 0) { G.scene.remove(tg.g); targets.splice(i, 1); combo = 0; } }
    upd();
    window.__dbg = { aim: [+aim.x.toFixed(2), +aim.y.toFixed(2)], timeLeft: +timeLeft.toFixed(1), hits, shots, points, targets: targets.map(t => { const v = t.g.position.clone().project(G.camera); return [+v.x.toFixed(3), +v.y.toFixed(3)]; }) };
    if (timeLeft <= 0) { hud.style.display = 'none'; reticle.style.display = 'none'; G.over(final(), `${hits} hits \u2022 ${Math.round(acc() * 100)}% accuracy`); }
  },
});
