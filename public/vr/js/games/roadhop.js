// Road Hop — hop a bunny across busy roads and a rushing river to the five burrows.
import { game, rand, pick } from '../vr.js?v=1';
import { M } from '../models.js?v=1';
// ---- local visual kit (inline per game) ----
const _geo = {}, _mat = {};
function mat(G, color, o) { const k = color + (o ? JSON.stringify(o) : ''); if (_mat[k]) return _mat[k]; const { basic, ...r } = o || {}; return (_mat[k] = basic ? new G.T.MeshBasicMaterial({ color, ...r }) : new G.T.MeshStandardMaterial({ color, roughness: 0.55, metalness: 0.05, ...r })); }
function rgeo(G, w, h, d, r, seg = 2) { const k = 'r' + [w, h, d, r, seg]; return _geo[k] || (_geo[k] = new G.T.RoundedBoxGeometry(w, h, d, seg, Math.min(r ?? 0.12, Math.min(w, h, d) / 2 - 0.005))); }
function pbox(G, w, h, d, color, x = 0, y = 0, z = 0, parent, mo) { const k = 'b' + [w, h, d]; const m = new G.T.Mesh(_geo[k] || (_geo[k] = new G.T.BoxGeometry(w, h, d)), mat(G, color, mo)); m.position.set(x, y, z); (parent || G.scene).add(m); return m; }
function rbox(G, w, h, d, color, x = 0, y = 0, z = 0, parent, r, mo) { const m = new G.T.Mesh(rgeo(G, w, h, d, r), mat(G, color, mo)); m.position.set(x, y, z); (parent || G.scene).add(m); return m; }
function skyDome(G, top, bot, mid) {
  const c = document.createElement('canvas'); c.width = 4; c.height = 256; const g = c.getContext('2d'); const gr = g.createLinearGradient(0, 0, 0, 256);
  gr.addColorStop(0, top); if (mid) gr.addColorStop(0.5, mid); gr.addColorStop(1, bot); g.fillStyle = gr; g.fillRect(0, 0, 4, 256);
  const tx = new G.T.CanvasTexture(c); tx.colorSpace = G.T.SRGBColorSpace;
  const m = new G.T.Mesh(new G.T.SphereGeometry(320, 24, 16), new G.T.MeshBasicMaterial({ map: tx, side: G.T.BackSide, fog: false, depthWrite: false })); G.scene.add(m); G.scene.background = null; return m;
}
function blob(G, r, parent, op = 0.35) { const m = new G.T.Mesh(_geo.blob || (_geo.blob = new G.T.CircleGeometry(1, 20)), mat(G, 0x000000, { basic: 1, transparent: true, opacity: op, depthWrite: false })); m.scale.setScalar(r); m.rotation.x = -Math.PI / 2; m.position.y = 0.02; (parent || G.scene).add(m); return m; }
const FX = [];
function burst(G, x, y, z, color, n = 10, sp = 4, size = 0.18, life = 0.6, grav = 6) {
  for (let i = 0; i < n; i++) { let p = FX.find(f => f.l <= 0); if (!p) { if (FX.length > 260) break; p = { m: new G.T.Mesh(_geo.fx || (_geo.fx = new G.T.BoxGeometry(1, 1, 1)), mat(G, 0xffffff, { basic: 1 })), l: 0 }; G.scene.add(p.m); FX.push(p); }
    p.m.material = mat(G, color, { basic: 1 }); p.m.visible = true; p.m.position.set(x, y, z); p.m.scale.setScalar(size * (0.6 + Math.random() * 0.8));
    const a = Math.random() * 6.283, b = Math.random() * 2 - 1, s = sp * (0.4 + Math.random() * 0.8), q = Math.sqrt(1 - b * b);
    p.v = [Math.cos(a) * q * s, Math.abs(b) * s + sp * 0.3, Math.sin(a) * q * s]; p.l = p.L = life * (0.6 + Math.random() * 0.6); p.g = grav; p.s0 = p.m.scale.x; }
}
function fxStep(dt) { for (const p of FX) { if (p.l <= 0) continue; p.l -= dt; if (p.l <= 0) { p.m.visible = false; continue; } p.v[1] -= p.g * dt; p.m.position.x += p.v[0] * dt; p.m.position.y += p.v[1] * dt; p.m.position.z += p.v[2] * dt; p.m.rotation.x += dt * 6; p.m.rotation.y += dt * 5; p.m.scale.setScalar(p.s0 * Math.max(0.05, p.l / p.L)); } }
function fxClear() { for (const p of FX) { p.l = 0; p.m.visible = false; } }
function eye(G, parent, x, y, z, s = 1, pc = 0x15122a) { const e = new G.T.Group(); e.position.set(x, y, z); parent.add(e); rbox(G, 0.26 * s, 0.3 * s, 0.1 * s, 0xffffff, 0, 0, 0, e, 0.04 * s); const p = rbox(G, 0.13 * s, 0.16 * s, 0.06 * s, pc, 0, -0.02 * s, 0.05 * s, e, 0.03 * s); rbox(G, 0.05 * s, 0.05 * s, 0.03 * s, 0xffffff, 0.03 * s, 0.03 * s, 0.085 * s, e, 0.01); e.userData.pupil = p; return e; }
function fitCam(G, hw, hd, tilt, lx = 0, ly = 0, lz = 0, m = 1.06) { const v = G.camera.fov * Math.PI / 360, hf = Math.atan(Math.tan(v) * G.aspect); const d = Math.max(hw / Math.tan(hf), hd / Math.tan(v)) * m; G.camera.position.set(lx, ly + d * Math.cos(tilt), lz + d * Math.sin(tilt)); G.camera.lookAt(lx, ly, lz); return d; }
function banner(css) { const b = document.createElement('div'); b.style.cssText = 'position:fixed;left:0;right:0;top:40%;text-align:center;font:900 34px system-ui;color:#ffd23f;text-shadow:0 3px 0 #7a3b00,0 0 18px #000;z-index:6;pointer-events:none;opacity:0;transition:opacity .2s;' + (css || ''); document.body.appendChild(b);
  return (t, secs) => { b.textContent = t; b.style.opacity = t ? 1 : 0; clearTimeout(b._t); if (secs) b._t = setTimeout(() => { b.style.opacity = 0; }, secs * 1000); }; }
function simHook(o) { let t = 0; window.__sim = (n, dt = 1 / 30, keys) => { const G = window.__vr; for (let i = 0; i < n && G.state === 'play'; i++) { t += dt; o.update(G, dt, t); } return { st: G.state, dbg: window.__dbg, score: G.scoreVal }; }; }
// ---- end kit ----

const COLS = 13, HALF = 6, SPAN = 28, SLOTS = [-4.8, -2.4, 0, 2.4, 4.8];
const LANES = {
  1: { t: 'car', sp: -2.0, len: 1.7, n: 3 }, 2: { t: 'car', sp: 2.8, len: 1.7, n: 3 }, 3: { t: 'truck', sp: -1.5, len: 3.2, n: 2 },
  4: { t: 'racer', sp: 4.4, len: 1.6, n: 2 }, 5: { t: 'van', sp: -2.5, len: 2.3, n: 3 },
  7: { t: 'log', sp: 1.7, len: 3.2, n: 3 }, 8: { t: 'raft', sp: -2.1, len: 2.2, n: 4 }, 9: { t: 'log', sp: 2.7, len: 5, n: 2 },
  10: { t: 'raft', sp: -1.5, len: 3.2, n: 3 }, 11: { t: 'log', sp: 2.1, len: 3.6, n: 3 },
};
const CARC = [0xff4f6a, 0x3d7bff, 0xffd23f, 0x21d4c4, 0xb05cff, 0xff8a1a];
let carrot, carT = 4, lanes = {}, bunny, B, score, lives, level, timer, best, homes, homeMarks, fly, flyT, dead, say, G0;
const rz = r => HALF - r;
function car(G, t, len) {
  const g = new G.T.Group(), c = pick(CARC);
  if (t === 'truck') {
    rbox(G, 1.0, 1.0, 0.95, c, len / 2 - 0.55, 0.65, 0, g, 0.14); rbox(G, 0.5, 0.36, 0.86, 0x9fe3ff, len / 2 - 0.42, 0.9, 0, g, 0.06, { roughness: 0.1, metalness: 0.4 });
    rbox(G, len - 1.2, 1.2, 1.0, 0xeef2ff, -0.55, 0.78, 0, g, 0.1); rbox(G, len - 1.3, 0.25, 1.02, c, -0.55, 0.5, 0, g, 0.04);
  } else {
    const h = t === 'van' ? 0.95 : 0.55; rbox(G, len, 0.5, 0.95, c, 0, 0.5, 0, g, 0.18);
    rbox(G, t === 'van' ? len * 0.8 : len * 0.55, h * 0.75, 0.86, t === 'van' ? c : 0xffffff, t === 'van' ? -0.1 : -0.05, 0.75 + h * 0.37, 0, g, 0.16);
    rbox(G, t === 'van' ? len * 0.2 : len * 0.5, h * 0.45, 0.9, 0x9fe3ff, (t === 'van' ? len * 0.32 : 0), 0.78 + h * 0.4, 0, g, 0.05, { roughness: 0.1, metalness: 0.4 });
    if (t === 'racer') { rbox(G, 0.2, 0.3, 1.0, 0x222233, -len / 2 + 0.1, 0.95, 0, g, 0.05); rbox(G, len * 0.9, 0.06, 0.2, 0xffffff, 0, 0.76, 0, g, 0.02); }
  }
  for (const x of [-len / 2 + 0.4, len / 2 - 0.4]) for (const z of [-0.45, 0.45]) { const w = new G.T.Mesh(_geo.wheel || (_geo.wheel = new G.T.CylinderGeometry(0.24, 0.24, 0.18, 12)), mat(G, 0x1b1d26)); w.rotation.x = Math.PI / 2; w.position.set(x, 0.24, z); g.add(w); }
  for (const z of [-0.3, 0.3]) rbox(G, 0.06, 0.12, 0.18, 0xfff6c0, len / 2 + 0.01, 0.55, z, g, 0.02, { emissive: 0xfff2a0, emissiveIntensity: 0.8 });
  for (const z of [-0.32, 0.32]) rbox(G, 0.05, 0.1, 0.16, 0xff2a3a, -len / 2 - 0.01, 0.55, z, g, 0.02, { emissive: 0xff0000, emissiveIntensity: 0.6 });
  blob(G, 1, g, 0.3).scale.set(len * 0.62, 0.7, 1);
  return g;
}
function logM(G, len) {
  const g = new G.T.Group(); const b = new G.T.Mesh(new G.T.CylinderGeometry(0.42, 0.42, len, 10), mat(G, 0x8a5a2b, { flatShading: true })); b.rotation.z = Math.PI / 2; b.position.y = 0.1; g.add(b);
  for (const s of [-1, 1]) { const e = new G.T.Mesh(new G.T.CylinderGeometry(0.36, 0.36, 0.04, 10), mat(G, 0xe0b27a)); e.rotation.z = Math.PI / 2; e.position.set(s * len / 2, 0.1, 0); g.add(e); }
  for (let i = 0; i < len; i += 1.3) rbox(G, 0.12, 0.08, 0.6, 0x6b4220, -len / 2 + 0.6 + i, 0.5, 0, g, 0.03);
  if (len > 4) { rbox(G, 0.3, 0.2, 0.3, 0x3fae4f, len / 4, 0.56, 0.1, g, 0.08); }
  return g;
}
function raftM(G, len) {
  const g = new G.T.Group(); const n = Math.round(len / 1.05);
  for (let i = 0; i < n; i++) { const p = new G.T.Mesh(_geo.pad || (_geo.pad = new G.T.CylinderGeometry(0.5, 0.5, 0.12, 14, 1, false, 0.4, 5.6)), mat(G, i % 2 ? 0x3fbf5a : 0x55d06a)); p.position.set(-len / 2 + 0.52 + i * 1.05, 0.05, 0); g.add(p);
    if (i % 2 === 0) { rbox(G, 0.16, 0.16, 0.16, 0xff8fd0, p.position.x + 0.15, 0.17, 0.1, g, 0.06); rbox(G, 0.08, 0.08, 0.08, 0xffe066, p.position.x + 0.15, 0.27, 0.1, g, 0.03); } }
  return g;
}
function makeBunny(G) {
  const g = new G.T.Group(), body = new G.T.Group(); g.add(body);
  rbox(G, 0.62, 0.5, 0.7, 0xf7f2ea, 0, 0.32, -0.05, body, 0.2); rbox(G, 0.5, 0.46, 0.48, 0xffffff, 0, 0.72, 0.18, body, 0.18);
  for (const s of [-1, 1]) { const e = rbox(G, 0.13, 0.46, 0.08, 0xffffff, s * 0.13, 1.12, 0.12, body, 0.05); e.rotation.z = s * -0.18; rbox(G, 0.07, 0.34, 0.03, 0xff9ec4, s * 0.13, 1.12, 0.165, body, 0.02).rotation.z = s * -0.18;
    rbox(G, 0.18, 0.12, 0.24, 0xf0e6da, s * 0.18, 0.06, 0.18, body, 0.05); }
  rbox(G, 0.2, 0.2, 0.2, 0xffffff, 0, 0.4, -0.44, body, 0.09);
  const f = M.face(body, 0.74, 0.43, 0.55, { cheek: 0xff9ec4 }); rbox(G, 0.08, 0.06, 0.05, 0xff6f9a, 0, 0.7, 0.44, body, 0.02);
  blob(G, 0.42, g, 0.4); G.scene.add(g); g.userData.body = body; return g;
}
function buildLanes(G) {
  for (const k in lanes) for (const o of lanes[k].objs) G.scene.remove(o.m);
  lanes = {};
  for (const r in LANES) {
    const L = LANES[r], objs = [], sp = L.sp * (1 + (level - 1) * 0.16), off = rand(0, SPAN);
    const N = Math.round(L.n * SPAN / 21); for (let i = 0; i < N; i++) {
      const m = L.t === 'log' ? logM(G, L.len) : L.t === 'raft' ? raftM(G, L.len) : car(G, L.t, L.len);
      if (sp < 0 && L.t !== 'log' && L.t !== 'raft') m.rotation.y = Math.PI;
      G.shade(m, true, false); G.scene.add(m);
      objs.push({ m, x: ((off + i * SPAN / N) % SPAN) - SPAN / 2, len: L.len, sinks: L.t === 'raft' && i % 2 === 0, ph: rand(0, 6), sunk: false });
    }
    lanes[r] = { ...L, sp, objs, river: L.t === 'log' || L.t === 'raft' };
  }
}
function respawn() { B = { x: 0, r: 0, hop: 0, fx: 0, fr: 0, tx: 0, tr: 0, q: null, maxR: 0 }; timer = 30; dead = 0; bunny.visible = true; bunny.rotation.set(0, Math.PI, 0); bunny.scale.set(1, 1, 1); }
function hop(k) {
  if (dead) return; if (B.hop > 0) { B.q = k; return; }
  const d = { up: [0, 1], down: [0, -1], left: [-1, 0], right: [1, 0], act: [0, 1] }[k]; if (!d) return;
  let nx = Math.max(-HALF, Math.min(HALF, B.x + d[0])), nr = Math.max(0, Math.min(12, B.r + d[1]));
  if (nr === B.r && nx === B.x) return;
  if (!(lanes[nr] && lanes[nr].river) && nr !== 12) nx = Math.round(nx);
  B.fx = B.x; B.fr = B.r; B.tx = nx; B.tr = nr; B.hop = 0.14; G0.fx.sfx('step');
  bunny.rotation.y = { up: Math.PI, act: Math.PI, down: 0, left: -Math.PI / 2, right: Math.PI / 2 }[k];
}
function die(how) {
  if (dead) return; dead = 1.2; lives--;
  const x = B.x, z = rz(B.r); G0.fx.sfx(how === 'drown' ? 'hit' : 'hurt'); G0.fx.shake(how === 'splat' ? 1 : 0.6); G0.fx.flash('#ff4f6a', 0.25); G0.fx.buzz(90);
  if (how === 'splat') { bunny.scale.set(1.4, 0.15, 1.4); burst(G0, x, 0.4, z, 0xffffff, 18, 4, 0.14); say('SPLAT!', 1); }
  else if (how === 'drown') { burst(G0, x, 0.2, z, 0x7fd8ff, 24, 5, 0.14, 0.8); bunny.visible = false; say('SPLASH!', 1); }
  else if (how === 'time') { burst(G0, x, 0.6, z, 0xffd23f, 16, 3); say("TIME'S UP!", 1); }
  else { burst(G0, x, 0.5, z, 0x3fae4f, 16, 4); say('BONK!', 1); }
}
function land(G) {
  B.x = B.tx; B.r = B.tr; bunny.position.y = 0;
  if (B.r > B.maxR) { score += 10 * (B.r - B.maxR); B.maxR = B.r; }
  if (carrot.visible && carrot.userData.r === B.r && Math.abs(carrot.position.x - B.x) < 0.6) { carrot.visible = false; carT = rand(6, 10); score += 25; timer = Math.min(30, timer + 5); G.fx.sfx('coin'); G.fx.pop('+25  +5s', B.x, 1.4, rz(B.r), '#ff9a2a'); G.fx.burst(B.x, 0.6, rz(B.r), [0xff8a1a, 0x3fd65a], 14, { up: 3 }); }
  if (B.r === 12) {
    const i = SLOTS.findIndex(s => Math.abs(s - B.x) < 0.8);
    if (i < 0 || homes[i]) return die('bonk');
    homes[i] = true; homeMarks[i].visible = true; score += 50 + Math.floor(timer) * 2;
    if (fly.visible && fly.userData.slot === i) { score += 200; fly.visible = false; say('+200 FIREFLY!', 1); G.fx.sfx('power'); G.fx.combo(2); } else say('HOME!', 0.8);
    G.fx.sfx('coin'); G.fx.pop('+' + (50 + Math.floor(timer) * 2), SLOTS[i], 1.6, rz(12), '#ffd23f'); G.fx.buzz(25);
    burst(G, SLOTS[i], 0.6, rz(12), 0xffd23f, 18, 4, 0.13);
    if (homes.every(Boolean)) { score += 1000; level++; say('LEVEL ' + level + '!', 1.5); G.fx.sfx('win'); G.fx.flash('#ffd23f', 0.3); G.fx.shake(0.4); homes = homes.map(() => false); homeMarks.forEach(m => m.visible = false); buildLanes(G); }
    respawn(); return;
  }
  if (B.q) { const q = B.q; B.q = null; hop(q); }
}
const OPT = {
  id: 'roadhop', title: 'Road Hop', sky: 0x8fd3ff, swipe: true, shadowSize: 16, keys: '[WASD] / [Arrows] hop · [Space] hop forward',
  howto: 'Get Bun-Bun home! Swipe or use arrows to hop — tap to hop forward.<br>Dodge the traffic, ride logs and lily rafts (watch for sinking rafts!) and fill all 5 burrows. Grab carrots on the road for +25 points and +5 seconds!',
  init(G) {
    const { T } = G; G0 = G; say = banner();
    const strip = (r, c, h = 0.2, y = -0.1) => { const m = rbox(G, 40, h, 1, c, 0, y, rz(r), null, 0.02); m.receiveShadow = true; return m; };
    strip(0, 0x5cc85a); strip(6, 0xc9b28a); strip(12, 0x3c9a46, 0.6, 0.0);
    for (let r = 1; r <= 5; r++) { strip(r, r % 2 ? 0x3a3d4a : 0x34374a); if (r < 5) for (let x = -19; x < 20; x += 2) rbox(G, 0.9, 0.02, 0.08, 0xf2f2f2, x, 0.01, rz(r) - 0.5, null, 0.01); }
    rbox(G, 40, 0.05, 0.12, 0xffd23f, 0, 0.0, rz(5) - 0.5, null, 0.01); rbox(G, 40, 0.05, 0.12, 0xffd23f, 0, 0.0, rz(1) + 0.5, null, 0.01);
    const water = new T.Mesh(new T.PlaneGeometry(40, 5), new T.MeshStandardMaterial({ color: 0x2f9bea, roughness: 0.15, metalness: 0.1, transparent: true, opacity: 0.92 })); water.rotation.x = -Math.PI / 2; water.position.set(0, -0.12, rz(9)); G.scene.add(water); G.water = water;
    rbox(G, 40, 0.3, 5, 0x1d5fa8, 0, -0.5, rz(9), null, 0.02);
    for (let i = 0; i < 40; i++) rbox(G, rand(0.4, 1.2), 0.02, 0.06, 0xbfe8ff, rand(-19, 19), -0.09, rz(7) + rand(-4.4, 0.4), null, 0.01, { emissive: 0x88ccff, emissiveIntensity: 0.4 });
    // home row: hedge with burrows
    homeMarks = [];
    for (let x = -9; x <= 9; x += 0.6) { if (SLOTS.some(s => Math.abs(s - x) < 0.75)) continue; rbox(G, 0.62, 0.9, 0.9, (Math.round(x * 5) % 2) ? 0x2f8a3a : 0x37a046, x, 0.65, rz(12), null, 0.2); }
    SLOTS.forEach((s, i) => { rbox(G, 1.3, 0.1, 0.9, 0x5a3a22, s, 0.33, rz(12), null, 0.05); const c = new T.Mesh(new T.CircleGeometry(0.42, 18), mat(G, 0x24160c, { basic: 1 })); c.rotation.x = -Math.PI / 2; c.position.set(s, 0.39, rz(12)); G.scene.add(c);
      const h = new T.Group(); rbox(G, 0.42, 0.34, 0.42, 0xffffff, 0, 0.55, 0, h, 0.14); for (const e of [-1, 1]) rbox(G, 0.1, 0.32, 0.06, 0xffffff, e * 0.1, 0.85, 0, h, 0.04); M.face(h, 0.6, 0.22, 0.4, { cheek: 0xff9ec4 }); h.position.set(s, 0, rz(12)); h.visible = false; G.scene.add(h); homeMarks.push(h); });
    fly = new T.Group(); rbox(G, 0.24, 0.2, 0.3, 0xffe066, 0, 0, 0, fly, 0.08, { emissive: 0xffd000, emissiveIntensity: 1 }); for (const s of [-1, 1]) rbox(G, 0.3, 0.03, 0.18, 0xe8f6ff, s * 0.2, 0.1, 0, fly, 0.01, { transparent: true, opacity: 0.7 }); G.scene.add(fly); fly.visible = false;
    // scenery
    M.scatter(G.scene, 'tree', 10, { area: [4, 1.6], cx: -10.5, cz: rz(0) + 1.8 }); M.scatter(G.scene, 'tree', 10, { area: [4, 1.6], cx: 10.5, cz: rz(0) + 1.8 });
    M.scatter(G.scene, 'bush', 14, { area: [20, 1.2], cz: rz(0) + 3.5 }); M.scatter(G.scene, 'flower', 30, { area: [18, 0.4], cz: rz(0) });
    M.scatter(G.scene, 'pine', 18, { area: [20, 1.5], cz: rz(12) - 3.2, scale: 0.7 }); M.scatter(G.scene, 'rock', 5, { area: [3, 0.2], cx: -10, cz: rz(6), scale: 0.45 }); M.scatter(G.scene, 'rock', 5, { area: [3, 0.2], cx: 10, cz: rz(6), scale: 0.45 });
    rbox(G, 60, 0.2, 30, 0x4cb24f, 0, -0.25, rz(0) + 15.5, null, 0.02); rbox(G, 60, 0.2, 30, 0x3c9a46, 0, -0.25, rz(12) - 15.5, null, 0.02);
    for (let i = 0; i < 6; i++) { const c = M.cloud(); c.position.set(rand(-25, 25), rand(9, 13), rand(-20, 0)); c.scale.setScalar(rand(1, 1.8)); G.scene.add(c); }
    for (const sx of [-1, 1]) { const sh = new T.Mesh(new T.PlaneGeometry(14, 16), mat(G, 0x0a1020, { basic: 1, transparent: true, opacity: 0.38, depthWrite: false })); sh.rotation.x = -Math.PI / 2; sh.position.set(sx * 14, 1.3, rz(6)); G.scene.add(sh); }
    carrot = new T.Group(); { const c = new T.Mesh(new T.ConeGeometry(0.16, 0.6, 8), mat(G, 0xff8a1a, { emissive: 0xff6a00, emissiveIntensity: 0.25 })); c.rotation.x = Math.PI; c.position.y = 0.3; carrot.add(c); for (let i = 0; i < 3; i++) { const l = rbox(G, 0.07, 0.3, 0.04, 0x3fd65a, (i - 1) * 0.07, 0.72, 0, carrot, 0.02); l.rotation.z = (i - 1) * 0.4; }
      const ring = new T.Mesh(new T.RingGeometry(0.32, 0.42, 20), mat(G, 0xffd23f, { basic: 1, transparent: true, opacity: 0.6, side: T.DoubleSide })); ring.rotation.x = -Math.PI / 2; ring.position.y = 0.03; carrot.add(ring); carrot.userData.ring = ring; }
    carrot.visible = false; G.scene.add(carrot);
    bunny = makeBunny(G); G.shade(bunny, true, false);
    homes = [false, false, false, false, false]; level = 1; buildLanes(G); respawn();
    G.onPress(k => hop(k)); G.onTap(() => hop('up'));
    G.onResize = () => fitCam(G, 7.0, 7.6, G.aspect < 0.8 ? 0.3 : 0.62, 0, 0, -0.3); G.onResize();
    window.__test = { die() { lives = 1; die('splat'); }, S: () => ({ lanes, B, homes, dead }) };
  },
  start(G) { score = 0; lives = 4; level = 1; homes = homes.map(() => false); homeMarks.forEach(m => m.visible = false); fxClear(); buildLanes(G); respawn(); flyT = 6; fly.visible = false; carrot.visible = false; carT = 4; },
  idle(G, dt, t) { moveLanes(G, dt, t); fxStep(dt); bunny.position.set(0, Math.abs(Math.sin(t * 4)) * 0.3, rz(0)); },
  update(G, dt, t) {
    moveLanes(G, dt, t); fxStep(dt);
    if (dead) { dead -= dt; if (dead <= 0) { if (lives <= 0) return G.over(score, 'Out of hops!'); respawn(); } return hud(G); }
    timer -= dt; if (timer <= 0) { die('time'); return hud(G); }
    flyT -= dt; if (flyT <= 0) { const free = homes.map((h, i) => h ? -1 : i).filter(i => i >= 0); if (fly.visible || !free.length) { fly.visible = false; flyT = rand(5, 9); } else { const i = pick(free); fly.userData.slot = i; fly.position.set(SLOTS[i], 0.9, rz(12)); fly.visible = true; flyT = 5; } }
    if (fly.visible) fly.position.y = 0.9 + Math.sin(t * 8) * 0.12;
    if (!carrot.visible) { carT -= dt; if (carT <= 0) { const r = pick([1, 2, 3, 4, 5, 6]); carrot.userData.r = r; carrot.position.set(Math.round(rand(-5, 5)), 0, rz(r)); carrot.visible = true; carT = 0; } }
    else { carrot.rotation.y += dt * 2.5; carrot.children[0].position.y = 0.3 + Math.sin(t * 5) * 0.08; carrot.userData.ring.scale.setScalar(1 + Math.sin(t * 6) * 0.15); }
    if (G.water) G.water.material.opacity = 0.86 + Math.sin(t * 2) * 0.06;
    if (B.hop > 0) {
      B.hop -= dt; const k = 1 - Math.max(0, B.hop) / 0.14;
      B.x = B.fx + (B.tx - B.fx) * k; const r = B.fr + (B.tr - B.fr) * k; bunny.position.set(B.x, Math.sin(k * Math.PI) * 0.55, rz(r));
      bunny.userData.body.scale.set(1, 1 + Math.sin(k * Math.PI) * 0.15, 1);
      if (B.hop <= 0) land(G);
      if (dead) return hud(G);
    } else {
      bunny.position.set(B.x, 0, rz(B.r)); bunny.userData.body.scale.y += (1 - bunny.userData.body.scale.y) * 0.3;
      const L = lanes[B.r];
      if (L && L.river) { const on = L.objs.find(o => !o.sunk && Math.abs(o.x - B.x) < o.len / 2 + 0.05); if (!on) return die('drown'), hud(G); B.x += L.sp * dt; if (Math.abs(B.x) > HALF + 0.4) return die('drown'), hud(G); bunny.position.x = B.x; bunny.position.y = on.m.position.y + 0.12; }
    }
    const rr = Math.round(B.hop > 0 ? B.fr + (B.tr - B.fr) * (1 - B.hop / 0.14) : B.r), L = lanes[rr];
    if (L && !L.river && L.objs.some(o => Math.abs(o.x - B.x) < o.len / 2 + 0.25)) die('splat');
    hud(G);
  },
};
game(OPT); simHook(OPT);
function moveLanes(G, dt, t) {
  G.water.position.y = -0.12 + Math.sin(t * 2) * 0.02;
  for (const r in lanes) { const L = lanes[r];
    for (const o of L.objs) { o.x += L.sp * dt; if (o.x > SPAN / 2) o.x -= SPAN; if (o.x < -SPAN / 2) o.x += SPAN;
      let y = 0; if (L.river) { y = Math.sin(t * 2.5 + o.ph) * 0.04 - 0.08; if (o.sinks) { const c = ((t * 0.9 + o.ph) % 6); o.sunk = c > 4.6; y = c > 4.6 ? -0.7 : c > 3.8 ? -0.1 - Math.abs(Math.sin(t * 20)) * 0.12 : y; } }
      o.m.position.set(o.x, y, rz(+r)); } }
}
function hud(G) { G.setScore(score, `${score} · ♥${Math.max(0, lives)} · ⏱${Math.max(0, Math.ceil(timer))}`); window.__dbg = { r: B.r, x: +B.x.toFixed(2), lives, level, homes: homes.filter(Boolean).length }; }
