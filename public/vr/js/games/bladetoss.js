// Blade Toss — throw blades into a spinning log. Don't hit another blade!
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

const LOGY = 2.6, R = 2.3, DEPTH = 0.45, START_Y = -6.2, HIT_GAP = 0.2;
let slowT = 0, slowCharges = 1, streak = 0, log, logBody, bossBody, logFaces, bossFace, spinner, flying, falling, stuck, gems, chunks, angle, stage, toThrow, score, tStage, pattern, bossStage, phase, phT, queued, hud, shakeT, fx, eyesL, clouds, bladeProto, goldProto, ready;

function bladeModel(gold) {
  const g = new T.Group();
  const steel = mat(gold ? 0xffc93a : 0xe4ebf7, { metalness: 0.75, roughness: 0.22 });
  const tip = new T.Mesh(new T.ConeGeometry(0.19, 0.5, 4), steel); tip.position.y = -0.25; tip.rotation.y = Math.PI / 4; tip.scale.z = 0.35; g.add(tip);
  const bl = new T.Mesh(rgeo(0.38, 1.3, 0.1, 0.03), steel); bl.position.y = -1.15; g.add(bl);
  rb(0.06, 1.1, 0.12, 0x9aa6c0, 0.1, -1.15, 0, g, 0.02, { metalness: 0.6, roughness: 0.3 });
  rb(0.9, 0.18, 0.24, gold ? 0x7b2cff : 0x3a3f55, 0, -1.88, 0, g, 0.07, { metalness: 0.5, roughness: 0.4 });
  const hc = gold ? 0x7b2cff : 0xff4f9a;
  rb(0.26, 0.95, 0.26, hc, 0, -2.45, 0, g, 0.1);
  for (let i = 0; i < 3; i++) rb(0.3, 0.07, 0.3, 0x2a2340, 0, -2.15 - i * 0.28, 0, g, 0.03);
  const pom = new T.Mesh(new T.OctahedronGeometry(0.2), mat(gold ? 0xff4f9a : 0x21d4c4, { emissive: gold ? 0x661030 : 0x0a5f58, roughness: 0.2 })); pom.position.y = -3.0; g.add(pom);
  return g;
}
const cloneBlade = gold => (gold ? goldProto : bladeProto).clone();
function canvasTex(draw, w = 256, h = 256) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; return t; }
function buildLog() {
  const g = new T.Group();
  const bark = canvasTex((x, w, h) => { x.fillStyle = '#8a5528'; x.fillRect(0, 0, w, h); for (let i = 0; i < 60; i++) { x.fillStyle = pick(['#6f4220', '#9c6532', '#7a4a24']); x.fillRect(rand(0, w), 0, rand(3, 9), h); }
    for (let i = 0; i < 14; i++) { x.fillStyle = '#5a3418'; x.fillRect(rand(0, w), rand(0, h), rand(8, 18), rand(4, 8)); } }, 256, 64);
  const face = canvasTex((x, w) => { const c = w / 2; x.fillStyle = '#8a5528'; x.fillRect(0, 0, w, w); x.fillStyle = '#e6b878'; x.beginPath(); x.arc(c, c, c - 10, 0, 7); x.fill();
    for (let r = 16; r < c - 12; r += 15) { x.strokeStyle = r % 2 ? '#c8935a' : '#b98348'; x.lineWidth = 3 + (r % 3); x.beginPath(); x.arc(c + rand(-2, 2), c + rand(-2, 2), r, 0, 7); x.stroke(); }
    x.fillStyle = '#7a4a22'; x.beginPath(); x.arc(c, c, 6, 0, 7); x.fill(); x.strokeStyle = 'rgba(90,50,20,.5)'; x.lineWidth = 2; for (let i = 0; i < 4; i++) { const a = rand(0, 6.28); x.beginPath(); x.moveTo(c, c); x.lineTo(c + Math.cos(a) * (c - 14), c + Math.sin(a) * (c - 14)); x.stroke(); } });
  const geo = new T.CylinderGeometry(R, R, 1.4, 44, 1); geo.rotateX(Math.PI / 2);
  const body = new T.Mesh(geo, [new T.MeshStandardMaterial({ map: bark, roughness: 0.9 }), new T.MeshStandardMaterial({ map: face, roughness: 0.8 }), new T.MeshStandardMaterial({ map: face, roughness: 0.8 })]);
  g.add(body);
  // little leafy sprout + a cheeky face on the front ring
  const sprout = new T.Group(); sprout.position.set(0, R - 0.05, 0.3); g.add(sprout);
  rb(0.1, 0.5, 0.1, 0x5a8a2a, 0, 0.25, 0, sprout, 0.03); rb(0.4, 0.12, 0.25, 0x58c95a, 0.2, 0.5, 0, sprout, 0.05); rb(0.35, 0.12, 0.22, 0x3fb24a, -0.18, 0.42, 0, sprout, 0.05);
  const f = facePlane(faceTexture('happy'), 1.6, 1.6); f.position.set(0, 0, 0.72); g.add(f);
  return { g, body, face: f };
}
function buildBoss() {
  const g = new T.Group();
  const geo = new T.CylinderGeometry(R, R, 1.5, 12, 1); geo.rotateX(Math.PI / 2);
  g.add(new T.Mesh(geo, mat(0x5b6078, { metalness: 0.55, roughness: 0.4, flatShading: true })));
  const rim = new T.Mesh(new T.TorusGeometry(R - 0.1, 0.16, 6, 24), mat(0xff6b3a, { metalness: 0.6, roughness: 0.35, emissive: 0x401000 })); rim.position.z = 0.76; g.add(rim);
  for (let i = 0; i < 8; i++) { const a = i / 8 * 6.283; rb(0.4, 0.4, 0.3, 0x3c4058, Math.cos(a) * (R - 0.55), Math.sin(a) * (R - 0.55), 0.8, g, 0.08, { metalness: 0.7, roughness: 0.3 }); }
  const f = facePlane(faceTexture('mad', null), 1.8, 1.8); f.position.set(0, 0, 0.8); g.add(f);
  const horns = [-1, 1].map(sx => { const h = new T.Mesh(new T.ConeGeometry(0.3, 0.9, 5), mat(0xeae0c8)); h.position.set(sx * 1.2, R + 0.25, 0); h.rotation.z = -sx * 0.35; g.add(h); return h; });
  return { g, face: f };
}
const PATTERNS = [
  t => 1.6, t => -1.9, t => 1.4 + Math.sin(t * 1.3) * 1.2, t => (Math.floor(t / 2.2) % 2 ? -1 : 1) * 2.2,
  t => 0.6 + Math.max(0, Math.sin(t * 2.2)) * 4.2, t => -1.2 - Math.sin(t * 0.9) * 2.4, t => Math.sin(t * 0.8) * 3.4,
];
const angDist = (a, b) => { let d = (a - b) % 6.283; if (d < 0) d += 6.283; return Math.min(d, 6.283 - d); };
function clearSpinner() { while (spinner.children.length) spinner.remove(spinner.children[0]); }
function setupStage(G) {
  slowCharges = 1; slowT = 0;
  clearSpinner(); stuck = []; gems = []; flying = null; queued = false; tStage = 0; phase = 'aim';
  bossStage = stage % 5 === 0;
  logBody.g.visible = !bossStage; bossBody.g.visible = bossStage;
  const base = PATTERNS[Math.min(PATTERNS.length - 1, (stage - 1) % PATTERNS.length + (stage > 7 ? 1 : 0))];
  const mult = 1 + Math.min(0.8, stage * 0.05) + (bossStage ? 0.3 : 0);
  pattern = bossStage ? (t => (Math.sin(t * 1.7) > 0 ? 1 : -1) * (2 + Math.abs(Math.sin(t * 0.6)) * 2.6) * mult) : (t => base(t) * mult);
  toThrow = bossStage ? 9 + Math.min(3, Math.floor(stage / 5)) : Math.min(10, 5 + Math.floor(stage / 2));
  const pre = bossStage ? 3 : Math.min(4, Math.floor((stage - 1) / 2));
  for (let i = 0; i < pre; i++) { let a, tries = 0; do { a = rand(0, 6.283); tries++; } while (tries < 50 && stuck.some(s => angDist(s.a, a) < 0.6)); addStuck(a, false); }
  const ng = Math.random() < 0.75 ? 1 + (stage % 3 === 0 ? 1 : 0) : 0;
  for (let i = 0; i < ng; i++) { let a, tries = 0; do { a = rand(0, 6.283); tries++; } while (tries < 50 && stuck.some(s => angDist(s.a, a) < 0.5));
    const m = new T.Group(); m.position.set(Math.cos(a) * (R + 0.38), Math.sin(a) * (R + 0.38), 0);
    const gem = M.gem(0x21d4c4); gem.scale.setScalar(0.8); m.add(gem);
    spinner.add(m); gems.push({ a, m, gem }); }
  log.scale.setScalar(0.2); updHud();
}
function addStuck(a, mine) { const b = cloneBlade(!mine); b.rotation.z = a + Math.PI / 2; b.position.set(Math.cos(a) * (R - DEPTH), Math.sin(a) * (R - DEPTH), 0); spinner.add(b); stuck.push({ a, m: b }); }
function updHud() { if (!hud) return;
  hud.innerHTML = `<div style="font-weight:900;font-size:15px;color:${bossStage ? '#ff6b5a' : '#ffd23f'}">${bossStage ? 'BOSS \u2022 ' : ''}Stage ${stage}</div>` +
    `<div style="font-size:12px;margin-top:4px;color:${slowT > 0 ? '#21d4c4' : slowCharges ? '#bfe8ff' : '#667'}">${slowT > 0 ? 'SLOW-MO!' : slowCharges ? 'Slow-mo ready [Shift]' : 'Slow-mo used'}</div>` +
    `<div style="display:flex;flex-direction:column-reverse;gap:4px;margin-top:8px">${Array.from({ length: toThrow }, () => `<i style="display:block;width:9px;height:24px;border-radius:3px;background:linear-gradient(#fff,#9aa6c0);box-shadow:0 2px 0 #4a5270"></i>`).join('')}</div>`; }
function burstLog(G) {
  const col = bossStage ? [0x6f7590, 0x4c5068, 0xff6b3a] : [0xb9813f, 0xe6b878, 0x8a5528];
  for (let i = 0; i < 20; i++) { const m = rb(rand(0.5, 1.1), rand(0.5, 1.1), rand(0.4, 0.9), pick(col), rand(-1.5, 1.5), LOGY + rand(-1.5, 1.5), rand(-0.5, 0.5), G.scene, 0.12);
    chunks.push({ m, v: new T.Vector3(rand(-7, 7), rand(2, 10), rand(-3, 6)), r: new T.Vector3(rand(-6, 6), rand(-6, 6), rand(-6, 6)), life: 1.6 }); }
  fx.burst(new T.Vector3(0, LOGY, 0.5), bossStage ? 0xff6b3a : 0xffd23f, 24, 10, 0.25, 2, 1);
  for (const s of stuck) { const wp = new T.Vector3(); s.m.getWorldPosition(wp); spinner.remove(s.m); s.m.position.copy(wp); s.m.rotation.z += angle; G.scene.add(s.m);
    chunks.push({ m: s.m, v: new T.Vector3(rand(-6, 6), rand(3, 9), rand(-2, 4)), r: new T.Vector3(0, 0, rand(-8, 8)), life: 1.6 }); }
  stuck = [];
}
function throwBlade(G) {
  if (phase !== 'aim') return; if (flying) { queued = true; return; } if (toThrow <= 0) return;
  flying = cloneBlade(false); flying.position.set(0, START_Y, 0); G.scene.add(flying); toThrow--; updHud(); G.fx.sfx('shoot');
}
function buildWorld(G) {
  const S = G.scene;
  skyDome(G, [[0, '#2b1a5a'], [0.45, '#7a3f8f'], [0.7, '#ff8a5c'], [1, '#ffd08a']]);
  S.fog = new T.Fog(0x7a3f8f, 30, 90);
  const ground = new T.Mesh(new T.CylinderGeometry(30, 30, 2, 40), mat(0x3a7a3a, { roughness: 1 })); ground.position.set(0, -10.2, -16); S.add(ground);
  M.scatter(S, 'tree', 14, { area: [26, 7], cz: -20, y: -9.2, scale: 1.6 });
  M.scatter(S, 'pine', 12, { area: [30, 6], cz: -28, y: -9.2, scale: 1.8 });
  M.scatter(S, 'bush', 10, { area: [16, 3], cz: -10, y: -9.2, scale: 1.3 });
  for (let i = 0; i < 6; i++) { const r = M.rock({ r: rand(0.6, 1.1) }); r.position.set(rand(-14, 14), -9.2, rand(-6, -16)); S.add(r); }
  for (let i = 0; i < 9; i++) rb(rand(8, 14), rand(5, 12), 6, pick([0x3d2d6e, 0x4a3780, 0x35275f]), -36 + i * 9, -6, -48, S, 1.2);
  clouds = [];
  for (let i = 0; i < 7; i++) { const c = M.cloud({ color: 0xffe6f0 }); c.position.set(rand(-26, 26), rand(7, 14), rand(-30, -16)); c.scale.setScalar(rand(1, 1.8)); S.add(c); clouds.push(c); }
  // stump pedestal under thrower
  rb(2.2, 1.2, 2.2, 0x7a4a26, 0, -9.0, 0, S, 0.3); rb(2.0, 0.2, 2.0, 0xe6b878, 0, -8.35, 0, S, 0.1);
}
game({
  id: 'bladetoss', title: 'Blade Toss', sky: 0x2b1a5a, tapIsAct: true, padR: ['act'],
  howto: 'Tap, click or press Space to throw a blade into the spinning log.<br>Hit another blade and it\u2019s over. Snag the gems, beat the boss wheels!<br>Once per stage, press Shift (or tap SLOW) for 2.5 s of slow-mo.',
  keys: '[Space] / [↑] throw · [Shift] / [E] slow-mo (once per stage)', padL: ['dash'],
  init(G) {
    const { scene, camera } = G;
    bladeProto = bladeModel(false); goldProto = bladeModel(true);
    buildWorld(G); fx = makeFx(G); ready = cloneBlade(false); ready.position.set(0, START_Y - 0.4, 0); scene.add(ready); ready.visible = false;
    log = new T.Group(); log.position.set(0, LOGY, 0); scene.add(log);
    logBody = buildLog(); bossBody = buildBoss(); log.add(logBody.g); log.add(bossBody.g); bossBody.g.visible = false;
    spinner = new T.Group(); log.add(spinner);
    chunks = []; falling = []; stuck = []; gems = []; angle = 0; stage = 1; toThrow = 0;
    hud = document.createElement('div'); hud.style.cssText = 'position:fixed;left:14px;top:70px;z-index:5;pointer-events:none;font-family:system-ui,sans-serif;color:#eef2ff;text-shadow:0 2px 4px #000;display:none';
    document.body.appendChild(hud);
    G.onPress(k => { if (k === 'act' || k === 'up') throwBlade(G); if ((k === 'dash' || k === 'use') && phase === 'aim' && slowCharges > 0 && slowT <= 0) { slowCharges--; slowT = 2.5; G.fx.sfx('power'); G.fx.flash('#21d4c4', 0.2); updHud(); } });
    const sb = document.querySelector('#padL button[aria-label=dash]'); if (sb) { sb.textContent = 'SLOW'; sb.style.fontSize = '13px'; }
    G.onResize = () => { camera.position.set(0, 0, G.aspect < 0.7 ? 14.5 : 13); camera.lookAt(0, -0.6, 0); };
    G.onResize();
    window.__dbg = { stage: 1, stuck: 0 };
    window.__btTest = () => addStuck((((-Math.PI / 2 - angle) % 6.283) + 6.283) % 6.283, false); // test hook: plant a blade where the next throw lands
  },
  start(G) { for (const c of chunks) G.scene.remove(c.m); chunks = []; for (const f of falling) G.scene.remove(f.m); falling = []; if (flying) G.scene.remove(flying); fx.clear();
    stage = 1; score = 0; streak = 0; angle = 0; shakeT = 0; log.visible = true; setupStage(G); hud.style.display = 'block'; },
  idle(G, dt, t) { ready.visible = false; angle += dt * 1.2; spin(); log.scale.setScalar(Math.min(1, log.scale.x + dt * 3)); physics(G, dt, t); },
  update(G, dt, t) {
    tStage += dt; physics(G, dt, t);
    ready.visible = phase === 'aim' && !flying && toThrow > 0; ready.position.y += (START_Y - ready.position.y) * Math.min(1, dt * 14); if (flying) ready.position.y = START_Y - 1.2;
    log.scale.setScalar(Math.min(1, log.scale.x + dt * 4));
    if (slowT > 0) { slowT -= dt; if (slowT <= 0) updHud(); }
    if (phase === 'aim' || phase === 'fail') { angle += pattern(tStage) * dt * (slowT > 0 ? 0.35 : 1); spin(); }
    shakeT = Math.max(0, shakeT - dt); G.camera.position.x = shakeT ? rand(-0.15, 0.15) : 0;
    if (flying) {
      flying.position.y += 46 * dt;
      if (flying.position.y >= LOGY - R + DEPTH) {
        const a = -Math.PI / 2 - angle, aN = ((a % 6.283) + 6.283) % 6.283, hitP = new T.Vector3(0, LOGY - R, 0.4);
        if (stuck.some(s => angDist(s.a, aN) < HIT_GAP)) {
          falling.push({ m: flying, v: new T.Vector3(rand(-3, 3), -8, 4), r: rand(-14, 14) }); flying = null; phase = 'fail'; phT = 0; shakeT = 0.3; G.fx.sfx('hurt'); G.fx.shake(1); G.fx.flash('#ff4f5e', 0.35); G.fx.buzz(120);
          fx.burst(hitP, 0xfff2a0, 18, 9, 0.14, 2, 0.5); fx.burst(hitP, 0xff7a1a, 8, 6, 0.12, 1, 0.5);
        } else {
          G.scene.remove(flying); flying = null; addStuck(aN, true); score++; G.fx.sfx('hit'); streak++; if (streak % 10 === 0) { score += 5; G.fx.combo(streak); G.fx.pop('STREAK +5', 0, LOGY - R - 0.6, 1, '#ffd23f'); } log.position.y = LOGY + 0.18; shakeT = 0.06;
          fx.burst(hitP, bossStage ? 0x9aa0bc : 0xe6b878, 7, 5, 0.16, 0, 0.45);
          for (let i = gems.length - 1; i >= 0; i--) if (angDist(gems[i].a, aN) < 0.32) { const g = gems[i]; const wp = new T.Vector3(); g.m.getWorldPosition(wp); spinner.remove(g.m);
            fx.burst(wp, 0x21d4c4, 16, 7, 0.18, 3, 0.7); gems.splice(i, 1); score += 5; G.fx.sfx('coin'); G.fx.pop('+5', wp.x, wp.y, wp.z, '#21d4c4'); }
          if (toThrow <= 0) { phase = 'clear'; phT = 0; score += bossStage ? 25 : 10; burstLog(G); log.visible = false; G.fx.sfx(bossStage ? 'boom' : 'power'); G.fx.shake(bossStage ? 1.2 : 0.6); G.fx.pop(bossStage ? 'BOSS DOWN +25' : 'CLEAR +10', 0, LOGY + 1, 1, '#ffd23f'); }
          else if (queued) { queued = false; throwBlade(G); }
        }
        G.setScore(score);
      }
    }
    log.position.y += (LOGY - log.position.y) * Math.min(1, dt * 12);
    if (phase === 'clear') { phT += dt; if (phT > 1.1) { stage++; log.visible = true; setupStage(G); } }
    if (phase === 'fail') { phT += dt; if (phT > 0.9) { hud.style.display = 'none'; G.over(score, bossStage ? 'The boss wheel won!' : 'Clang!'); } }
    window.__dbg = { stage, stuck: stuck.length, toThrow, phase, score };
  },
});
function spin() { spinner.rotation.z = angle; logBody.body.rotation.z = angle; logBody.face.rotation.z = 0; bossBody.g.rotation.z = angle; }
function physics(G, dt, t) {
  fx.update(dt);
  for (const g of gems) { g.gem.rotation.y += dt * 3; g.gem.scale.setScalar(0.8 + 0.08 * Math.sin(t * 6 + g.a * 3)); }
  for (const c of clouds) { c.position.x += dt * 0.6; if (c.position.x > 30) c.position.x = -30; }
  logBody.face.position.y = Math.sin(t * 3) * 0.05;
  for (let i = chunks.length - 1; i >= 0; i--) { const c = chunks[i]; c.v.y -= 22 * dt; c.m.position.addScaledVector(c.v, dt); c.m.rotation.x += c.r.x * dt; c.m.rotation.y += c.r.y * dt; c.m.rotation.z += c.r.z * dt; c.life -= dt;
    if (c.life <= 0) { G.scene.remove(c.m); chunks.splice(i, 1); } }
  for (let i = falling.length - 1; i >= 0; i--) { const f = falling[i]; f.v.y -= 26 * dt; f.m.position.addScaledVector(f.v, dt); f.m.rotation.z += f.r * dt; if (f.m.position.y < -14) { G.scene.remove(f.m); falling.splice(i, 1); } }
}
