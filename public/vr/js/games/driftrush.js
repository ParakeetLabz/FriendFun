// Drift Rush — drift time trial over three tracks. Drift meter scoring + a ghost of your own best lap.
import { game, T, rand, pick, HQ } from '../vr.js?v=1';
import { buildPlayer, animatePlayer } from '../player.js?v=1';
import { orbitCam } from '../camera.js?v=1';
import { M } from '../models.js?v=1';
// ---- shared action kit (touch joystick, buttons, hud, fx, physics) ----
const clamp = (v, a, b) => v < a ? a : v > b ? b : v, lerp = (a, b, k) => a + (b - a) * k, TAU = Math.PI * 2;
const wrapA = a => Math.atan2(Math.sin(a), Math.cos(a)), angLerp = (a, b, k) => a + wrapA(b - a) * k;
const el = (tag, cls, html, parent = document.body) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; parent.appendChild(e); return e; };
const K = { joy: { x: 0, y: 0 }, hold: new Set(), fns: {}, btn: {} };
const kon = (k, f) => (K.fns[k] = K.fns[k] || []).push(f);
const kheld = k => K.hold.has(k);
const kfire = k => (K.fns[k] || []).forEach(f => f());
function kitCSS(extra = '') {
  el('style', '', `
.k-ui{display:none}body.k-on .k-ui{display:block}
.k-joy{position:fixed;left:16px;bottom:calc(26px + env(safe-area-inset-bottom));width:136px;height:136px;border-radius:50%;background:radial-gradient(circle,rgba(255,255,255,.10),rgba(20,27,51,.55) 70%);border:2px solid rgba(255,255,255,.28);z-index:6;touch-action:none}
.k-joy i{position:absolute;left:41px;top:41px;width:54px;height:54px;border-radius:50%;background:radial-gradient(circle at 35% 30%,#7ff3ea,#21d4c4 60%,#118f86);box-shadow:0 3px 10px rgba(0,0,0,.4);pointer-events:none}
.k-btns{position:fixed;right:12px;bottom:calc(24px + env(safe-area-inset-bottom));width:178px;z-index:6;touch-action:none}
body.k-on .k-btns{display:flex;flex-wrap:wrap-reverse;justify-content:flex-end;gap:10px}
.k-btn{width:76px;height:76px;border-radius:50%;border:2px solid rgba(255,255,255,.35);background:rgba(28,37,71,.72);color:#fff;font:900 13px system-ui,sans-serif;letter-spacing:.5px;touch-action:none;box-shadow:0 4px 12px rgba(0,0,0,.35);user-select:none;-webkit-user-select:none}
.k-btn.big{width:88px;height:88px;background:rgba(255,122,26,.85);color:#1a0a00;font-size:15px}
.k-btn.alt{background:rgba(33,212,196,.8);color:#04201d}.k-btn.down{transform:scale(.92);filter:brightness(1.3)}
.k-btn small{display:block;font-size:10px;opacity:.85;font-weight:800}
@media (hover:hover) and (pointer:fine){.k-joy,.k-btns,body.k-on .k-btns{display:none}}
.k-hud{position:fixed;top:calc(58px + env(safe-area-inset-top));left:50%;transform:translateX(-50%);z-index:5;pointer-events:none;text-align:center;font:800 14px system-ui,sans-serif;color:#fff;text-shadow:0 2px 4px rgba(0,0,0,.7);width:min(94vw,520px)}
body.k-on .k-hud{display:block}
.k-row{display:flex;gap:8px;justify-content:center;align-items:center;flex-wrap:wrap;margin-bottom:4px}
.k-pill{background:rgba(10,14,30,.6);border:1px solid rgba(255,255,255,.18);border-radius:999px;padding:4px 10px}
.k-bar{display:inline-block;vertical-align:middle;width:120px;height:12px;border-radius:7px;background:rgba(0,0,0,.45);overflow:hidden;border:1px solid rgba(255,255,255,.25)}
.k-bar i{display:block;height:100%;border-radius:6px}
.k-toast{position:fixed;left:50%;top:34%;transform:translate(-50%,-50%);z-index:7;pointer-events:none;font:900 30px system-ui,sans-serif;color:#ffd23f;text-shadow:0 3px 0 #7a3b00,0 6px 14px rgba(0,0,0,.6);text-align:center;opacity:0;transition:opacity .25s;white-space:nowrap}
.k-toast.on{opacity:1}.k-toast small{display:block;font-size:15px;color:#fff;text-shadow:0 2px 4px #000}
.k-help{position:fixed;bottom:10px;left:50%;transform:translateX(-50%);z-index:5;pointer-events:none;font:700 12px system-ui,sans-serif;color:rgba(255,255,255,.75);text-shadow:0 1px 3px #000;white-space:nowrap}
@media (pointer:coarse){.k-help{display:none!important}}
body.k-on .k-help{display:block}
.k-flash{position:fixed;inset:0;z-index:4;pointer-events:none;background:radial-gradient(circle,transparent 45%,rgba(255,30,30,.55));opacity:0;transition:opacity .35s}
${extra}`, document.head);
}
// opts: { joy:true, buttons:[{k,t,sub,cls}], keys:{KeyF:'atk'}, tapAtk:false, help:'' }
function kit(G, o = {}) {
  kitCSS(o.css);
  K.G = G;
  K.hud = el('div', 'k-ui k-hud');
  K.toastEl = el('div', 'k-toast'); K.flashEl = el('div', 'k-flash');
  if (o.help) el('div', 'k-ui k-help', o.help);
  if (o.joy !== false) {
    const J = el('div', 'k-ui k-joy', '<i></i>'), knob = J.firstChild; let id = null;
    const upd = e => { const r = J.getBoundingClientRect(); let x = (e.clientX - r.left - r.width / 2) / 52, y = (e.clientY - r.top - r.height / 2) / 52; const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; } K.joy.x = x; K.joy.y = y; knob.style.transform = `translate(${x * 42}px,${y * 42}px)`; };
    J.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); id = e.pointerId; J.setPointerCapture?.(id); upd(e); });
    J.addEventListener('pointermove', e => { if (e.pointerId === id) upd(e); });
    const end = e => { if (e.pointerId !== id) return; id = null; K.joy.x = K.joy.y = 0; knob.style.transform = ''; };
    J.addEventListener('pointerup', end); J.addEventListener('pointercancel', end); J.addEventListener('lostpointercapture', end);
  }
  if (o.buttons) {
    const W = el('div', 'k-ui k-btns');
    for (const b of o.buttons) {
      const e = el('button', 'k-btn ' + (b.cls || ''), b.t + (b.sub ? `<small>${b.sub}</small>` : ''), W); K.btn[b.k] = e;
      const dn = ev => { ev.preventDefault(); ev.stopPropagation(); e.classList.add('down'); if (G.state !== 'play') return; if (!K.hold.has(b.k)) { K.hold.add(b.k); kfire(b.k); } };
      const up = ev => { ev.preventDefault(); e.classList.remove('down'); K.hold.delete(b.k); };
      e.addEventListener('pointerdown', dn); e.addEventListener('pointerup', up); e.addEventListener('pointerleave', up); e.addEventListener('pointercancel', up);
    }
  }
  const keys = Object.assign({ Space: 'jump', KeyJ: 'atk', KeyF: 'atk', KeyK: 'b2', KeyE: 'b2', KeyL: 'b3', KeyQ: 'b3' }, o.keys || {});
  addEventListener('keydown', e => { const k = keys[e.code]; if (!k || G.state !== 'play') return; e.preventDefault(); if (!K.hold.has(k)) { K.hold.add(k); kfire(k); } });
  addEventListener('keyup', e => { const k = keys[e.code]; if (k) K.hold.delete(k); });
  if (o.tapAtk) G.onTap(() => kfire('atk'));
  const tick = () => { document.body.classList.toggle('k-on', G.state === 'play'); if (G.state !== 'play') { K.hold.clear(); } requestAnimationFrame(tick); };
  tick();
}
function kinput(G) { // camera-relative stick: [ix (right +), iz (back +)]
  let ix = (G.held('right') ? 1 : 0) - (G.held('left') ? 1 : 0) + K.joy.x, iz = (G.held('down') ? 1 : 0) - (G.held('up') ? 1 : 0) + K.joy.y;
  const l = Math.hypot(ix, iz); if (l > 1) { ix /= l; iz /= l; } return [ix, iz];
}
let toastT = 0;
function toast(msg, ms = 1400) { K.toastEl.innerHTML = msg; K.toastEl.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => K.toastEl.classList.remove('on'), ms); }
function hurtFlash() { K.flashEl.style.transition = 'none'; K.flashEl.style.opacity = 1; requestAnimationFrame(() => { K.flashEl.style.transition = 'opacity .45s'; K.flashEl.style.opacity = 0; }); }
const bar = (f, c = '#3fd65a', w = 120) => `<span class="k-bar" style="width:${w}px"><i style="width:${clamp(f, 0, 1) * 100}%;background:linear-gradient(${c},${c}cc)"></i></span>`;
let hudLast = '';
function hud(html) { if (html !== hudLast) { K.hud.innerHTML = html; hudLast = html; } }
// particles: pooled little cubes
function makeFX(scene, n = 200) {
  const geo = new T.BoxGeometry(1, 1, 1), mats = {}, pool = []; let idx = 0;
  for (let i = 0; i < n; i++) { const m = new T.Mesh(geo); m.visible = false; m.frustumCulled = false; scene.add(m); pool.push({ m, life: 0, v: [0, 0, 0] }); }
  return {
    burst(x, y, z, color, cnt = 10, spd = 5, size = 0.25, life = 0.7, grav = -14) {
      const mt = mats[color] || (mats[color] = new T.MeshBasicMaterial({ color }));
      for (let i = 0; i < cnt; i++) { const p = pool[idx++ % n]; p.m.material = mt; p.m.position.set(x, y, z); p.v[0] = rand(-1, 1) * spd; p.v[1] = rand(0.2, 1.2) * spd; p.v[2] = rand(-1, 1) * spd; p.life = p.max = life * rand(0.6, 1.2); p.s = size * rand(0.6, 1.3); p.g = grav; p.m.visible = true; }
    },
    trail(x, y, z, color, size = 0.2, life = 0.35, vx = 0, vy = 0, vz = 0) {
      const mt = mats[color] || (mats[color] = new T.MeshBasicMaterial({ color })); const p = pool[idx++ % n];
      p.m.material = mt; p.m.position.set(x, y, z); p.v[0] = vx; p.v[1] = vy; p.v[2] = vz; p.life = p.max = life; p.s = size; p.g = 0; p.m.visible = true;
    },
    update(dt) {
      for (const p of pool) { if (p.life <= 0) continue; p.life -= dt; if (p.life <= 0) { p.m.visible = false; continue; }
        p.v[1] += p.g * dt; p.m.position.x += p.v[0] * dt; p.m.position.y += p.v[1] * dt; p.m.position.z += p.v[2] * dt;
        p.m.scale.setScalar(p.s * Math.max(0.05, p.life / p.max)); p.m.rotation.x += dt * 6; p.m.rotation.y += dt * 4; }
    },
    clear() { for (const p of pool) { p.life = 0; p.m.visible = false; } },
  };
}
const shGeo = new T.CircleGeometry(1, 20), shMat = new T.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.3, depthWrite: false });
function blobShadow(r = 0.6, parent) { const m = new T.Mesh(shGeo, shMat); m.rotation.x = -Math.PI / 2; m.scale.setScalar(r); m.renderOrder = 1; if (parent) parent.add(m); return m; }
function makeHero(colors, s = 0.35, face = 'grin') { const g = new T.Group(), rig = buildPlayer(colors, face); rig.scale.setScalar(s); g.add(rig); g.userData.rig = rig; rig.traverse(m => { if (m.isMesh) { m.castShadow = true; } }); return g; }
const heroAnim = (h, st, t, dt) => animatePlayer(h.userData.rig, st, t, dt);
// colored cached rounded box mesh
function bx(w, h, d, c, x = 0, y = 0, z = 0, parent, o) { const m = new T.Mesh(M.rbox(w, h, d, Math.min(0.14, Math.min(w, h, d) * 0.2)), o ? M.mat(c, o) : M.mat(c)); m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true; if (parent) parent.add(m); return m; }
// AABB solids: {x,y,z (center), hw,hh,hd, dx,dy,dz (moved this frame)}
const solid = (x, y, z, w, h, d, extra) => Object.assign({ x, y, z, hw: w / 2, hh: h / 2, hd: d / 2, dx: 0, dy: 0, dz: 0, on: true }, extra || {});
// body: {x,y(feet),z,vx,vy,vz,r,h,ground,plat}
function phys(b, list, dt, grav = -32) {
  if (b.plat && b.plat.on) { b.x += b.plat.dx; b.z += b.plat.dz; if (b.plat.dy) b.y += b.plat.dy; }
  b.vy = Math.max(-45, b.vy + grav * dt);
  const r = b.r, h = b.h, near = [];
  for (const s of list) if (s.on && Math.abs(s.x - b.x) < s.hw + r + 3 && Math.abs(s.z - b.z) < s.hd + r + 3 && Math.abs(s.y - b.y) < s.hh + h + 4) near.push(s);
  const ov = s => Math.abs(b.x - s.x) < s.hw + r && Math.abs(b.z - s.z) < s.hd + r && b.y < s.y + s.hh - 0.001 && b.y + h > s.y - s.hh;
  const wasG = b.ground;
  for (const ax of ['x', 'z']) {
    b[ax] += b['v' + ax] * dt;
    for (const s of near) if (ov(s)) {
      const top = s.y + s.hh;
      if (wasG && top - b.y < 0.45 && !s.noStep) { b.y = top; continue; }
      const half = ax === 'x' ? s.hw : s.hd; b[ax] = s[ax] + Math.sign(b[ax] - s[ax] || 1) * (half + r + 0.001); b.hitWall = s;
    }
  }
  const py = b.y; b.y += b.vy * dt; b.ground = false; b.plat = null;
  for (const s of near) if (ov(s)) {
    const top = s.y + s.hh;
    if (b.vy <= 0.01 && py >= top - 0.35 - Math.max(0, s.dy)) { b.y = top; b.vy = 0; b.ground = true; b.plat = s; if (s.onLand) s.onLand(b); }
    else if (b.vy > 0 && py + h <= s.y - s.hh + 0.3) { b.y = s.y - s.hh - h; b.vy = 0; }
  }
  return b.ground;
}
function cloudDeck(G, n, area, y0, y1, s0 = 2, s1 = 4) { for (let i = 0; i < n; i++) { const c = M.cloud(); c.position.set(rand(-area, area), rand(y0, y1), rand(-area, area)); c.scale.setScalar(rand(s0, s1)); G.scene.add(c); } }
function skyDome(G, top, mid, bot, r = 300) { // vertex-colour gradient sphere
  const g = new T.SphereGeometry(r, 24, 16), p = g.attributes.position, cs = [], a = new T.Color(top), b = new T.Color(mid), c = new T.Color(bot), t = new T.Color();
  for (let i = 0; i < p.count; i++) { const y = p.getY(i) / r; if (y > 0) t.copy(b).lerp(a, Math.pow(y, 0.7)); else t.copy(b).lerp(c, Math.min(1, -y * 3)); cs.push(t.r, t.g, t.b); }
  g.setAttribute('color', new T.Float32BufferAttribute(cs, 3));
  const m = new T.Mesh(g, new T.MeshBasicMaterial({ vertexColors: true, side: T.BackSide, fog: false, depthWrite: false })); m.renderOrder = -1; G.scene.add(m); return m;
}
// generic monster helpers
function eyes(parent, y, z, s = 1, c = 0xff3b3b, sep = 0.28) { const m = M.mat(c, { e: c, ei: 1.2 }); for (const sx of [-1, 1]) bx(0.2 * s, 0.14 * s, 0.06 * s, c, sx * sep * s, y, z, parent, { e: c, ei: 1.3 }); }
function hpRing(parent, w = 1.4, y = 2.4) { const g = new T.Group(); g.position.y = y; const bg = new T.Mesh(new T.PlaneGeometry(w, 0.16), new T.MeshBasicMaterial({ color: 0x220000, depthTest: false })); const fg = new T.Mesh(new T.PlaneGeometry(w, 0.16), new T.MeshBasicMaterial({ color: 0xff3b3b, depthTest: false })); fg.position.z = 0.001; bg.renderOrder = fg.renderOrder = 5; g.add(bg, fg); parent.add(g); g.userData.fg = fg; g.userData.w = w; g.visible = false; return g; }
function setHp(ring, f, cam) { ring.visible = f < 0.999 && f > 0; if (!ring.visible) return; const fg = ring.userData.fg; fg.scale.x = Math.max(0.001, f); fg.position.x = -ring.userData.w * (1 - f) / 2; ring.quaternion.copy(cam.quaternion); if (ring.parent) { ring.parent.updateWorldMatrix(true, false); const q = new T.Quaternion(); ring.parent.getWorldQuaternion(q); ring.quaternion.premultiply(q.invert()); } }
const telegraphMat = new T.MeshBasicMaterial({ color: 0xff2a2a, transparent: true, opacity: 0.35, depthWrite: false });
function ring(r) { const m = new T.Mesh(new T.RingGeometry(r * 0.9, r, 32), telegraphMat); m.rotation.x = -Math.PI / 2; return m; }
// ---- end kit ----
const TRACKS = [
  { name: 'Sunset Loop', pts: [[0, -50], [40, -50], [60, -30], [60, 10], [40, 30], [10, 25], [-5, 45], [-40, 50], [-60, 20], [-55, -30], [-30, -50]], sky: [0x3a2a6e, 0xffa36b, 0xffc58a], ground: 0x6fbf5a, fog: 0xffb98a, prop: 'tree' },
  { name: 'Canyon Snake', pts: [[0, -60], [50, -55], [70, -20], [40, 0], [70, 25], [50, 55], [0, 50], [-20, 20], [-50, 45], [-75, 10], [-50, -20], [-60, -50]], sky: [0x2a6fd8, 0xf3c08a, 0xe0a070], ground: 0xc98a55, fog: 0xf0c090, prop: 'rock' },
  { name: 'Harbor Hairpins', pts: [[0, -40], [60, -45], [75, -10], [30, -5], [25, 20], [70, 30], [60, 60], [-10, 60], [-30, 25], [-70, 30], [-75, -15], [-40, -50]], sky: [0x1d4fa8, 0x9fd8ff, 0xd8f0ff], ground: 0x8fae7a, fog: 0xbfe0f5, prop: 'pine' },
];
const SC = 1.35, W = 13, N = 360;
let nitro = 0, nitroT = 0, lastCd = 4, lastMult = 1, G, cam, fx, car, ghost, world, skids, skidI, trackI, path, cum, len, near, prog, lapT, cd, state, rec, recT, ghostRun, drift, chain, chainT, mult, banked, total, trackScores, offT, smokeT, dome;
const ctl = { h: 0, x: 0, z: 0, vx: 0, vz: 0 };
function catmull(pts, n) { // closed Catmull-Rom
  const out = [], L = pts.length;
  for (let i = 0; i < n; i++) { const f = i / n * L, k = Math.floor(f), t = f - k; const p0 = pts[(k - 1 + L) % L], p1 = pts[k % L], p2 = pts[(k + 1) % L], p3 = pts[(k + 2) % L];
    const q = (a, b, c, d) => 0.5 * ((2 * b) + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (-a + 3 * b - 3 * c + d) * t * t * t);
    out.push([q(p0[0], p1[0], p2[0], p3[0]) * SC, q(p0[1], p1[1], p2[1], p3[1]) * SC]); }
  return out;
}
function roadTex() {
  const c = document.createElement('canvas'); c.width = 64; c.height = 128; const g = c.getContext('2d');
  g.fillStyle = '#3a3d48'; g.fillRect(0, 0, 64, 128); for (let i = 0; i < 300; i++) { g.fillStyle = Math.random() < 0.5 ? '#44475a' : '#30333d'; g.fillRect(Math.random() * 64, Math.random() * 128, 2, 2); }
  g.fillStyle = '#e8e8e8'; g.fillRect(30, 0, 4, 60); g.fillRect(2, 0, 2, 128); g.fillRect(60, 0, 2, 128);
  const t = new T.CanvasTexture(c); t.wrapS = t.wrapT = 1000; t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; return t;
}
let RT;
function ribbon(off0, off1, y, mat, colorsFn) {
  const pos = [], uv = [], idx = [], col = [];
  for (let i = 0; i <= N; i++) { const a = path[i % N], b = path[(i + 1) % N], dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1, nx = dz / l, nz = -dx / l;
    pos.push(a[0] + nx * off0, y, a[1] + nz * off0, a[0] + nx * off1, y, a[1] + nz * off1); const v = (cum[i % N] + (i === N ? len : 0)) / 8; uv.push(0, v, 1, v);
    if (colorsFn) { const c = colorsFn(i); col.push(c.r, c.g, c.b, c.r, c.g, c.b); }
    if (i < N) { const k = i * 2; idx.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); } }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); if (colorsFn) g.setAttribute('color', new T.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals();
  const m = new T.Mesh(g, mat); m.receiveShadow = true; world.add(m); return m;
}
function buildCar(c, isGhost) {
  const g = new T.Group(), body = new T.Group(); g.add(body);
  bx(1.9, 0.5, 4, c, 0, 0.6, 0, body); bx(1.7, 0.35, 1.4, M.shade(c, 1.1), 0, 0.95, 1.1, body); bx(1.8, 0.4, 1.2, M.shade(c, 0.9), 0, 0.95, -1.3, body);
  bx(1.6, 0.5, 0.08, 0xaee0ff, 0, 1.25, 0.35, body, { r: 0.1, m: 0.3 }).rotation.x = -0.5;
  bx(2.1, 0.08, 0.5, 0x1a1d26, 0, 1.45, -1.85, body); for (const sx of [-0.7, 0.7]) bx(0.08, 0.4, 0.15, 0x1a1d26, sx, 1.2, -1.85, body);
  for (const sx of [-0.6, 0.6]) { bx(0.4, 0.18, 0.06, 0xfff6c0, sx, 0.72, 2.01, body, { e: 0xffffaa, ei: 1 }); bx(0.4, 0.15, 0.06, 0xff2a2a, sx, 0.75, -2.01, body, { e: 0xff0000, ei: 1 }); }
  bx(0.5, 0.06, 2.6, 0xffffff, 0, 0.86, 0, body);
  const wheels = [];
  for (const [x, z] of [[-0.95, 1.3], [0.95, 1.3], [-0.95, -1.3], [0.95, -1.3]]) { const p = new T.Group(); p.position.set(x, 0.42, z); g.add(p); const w = new T.Mesh(new T.CylinderGeometry(0.42, 0.42, 0.36, 14), M.mat(0x15151c)); w.rotation.z = Math.PI / 2; p.add(w);
    const rim = new T.Mesh(new T.CylinderGeometry(0.24, 0.24, 0.38, 8), M.mat(0xd0d6e2, { m: 0.7, r: 0.3 })); rim.rotation.z = Math.PI / 2; p.add(rim); wheels.push(p); }
  if (!isGhost) { const d = makeHero({ torso: '#ffd23f', head: '#ffd8a8', larm: '#ffd8a8', rarm: '#ffd8a8' }, 0.24); d.position.set(0, 0.55, -0.35); body.add(d); const L = d.userData.rig.userData.limbs; L.lleg.rotation.x = L.rleg.rotation.x = -1.5; L.larm.rotation.x = L.rarm.rotation.x = -1.2;
    bx(0.5, 0.18, 0.5, 0xe53950, 0, 1.73, -0.35, body); }
  if (isGhost) g.traverse(m => { if (m.isMesh) { m.material = m.material.clone(); m.material.transparent = true; m.material.opacity = 0.32; m.material.depthWrite = false; m.castShadow = false; } });
  g.userData = { body, wheels }; return g;
}
function buildTrack(i) {
  if (world) G.scene.remove(world); world = new T.Group(); G.scene.add(world);
  const tr = TRACKS[i]; path = catmull(tr.pts, N); cum = [0]; for (let k = 1; k < N; k++) cum.push(cum[k - 1] + Math.hypot(path[k][0] - path[k - 1][0], path[k][1] - path[k - 1][1])); len = cum[N - 1] + Math.hypot(path[0][0] - path[N - 1][0], path[0][1] - path[N - 1][1]);
  if (dome) G.scene.remove(dome); dome = skyDome(G, ...tr.sky); G.scene.fog.color.set(tr.fog);
  const gr = M.ground(world, 520, 520, tr.ground); gr.position.y = -0.02;
  ribbon(-W / 2, W / 2, 0.02, new T.MeshStandardMaterial({ map: RT, roughness: 0.9 }));
  const red = new T.Color(0xe53950), wht = new T.Color(0xffffff), cm = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.7 });
  ribbon(-W / 2 - 1.1, -W / 2, 0.06, cm, k => (Math.floor(k / 3) % 2 ? red : wht)); ribbon(W / 2, W / 2 + 1.1, 0.06, cm, k => (Math.floor(k / 3) % 2 ? red : wht));
  // start gantry
  const a = path[0], b = path[1], h = Math.atan2(b[0] - a[0], b[1] - a[1]);
  const gan = new T.Group(); gan.position.set(a[0], 0, a[1]); gan.rotation.y = h; world.add(gan);
  for (const sx of [-1, 1]) bx(0.6, 6, 0.6, 0x2a3040, sx * (W / 2 + 1.6), 3, 0, gan); bx(W + 4, 1.2, 0.5, 0x2a3040, 0, 6, 0, gan);
  for (let k = 0; k < 12; k++) for (let r = 0; r < 2; r++) bx((W + 3) / 12, 0.5, 0.08, (k + r) % 2 ? 0x111111 : 0xffffff, -(W + 3) / 2 + (k + 0.5) * (W + 3) / 12, 5.8 + r * 0.5, 0.3, gan);
  const line = new T.Mesh(new T.PlaneGeometry(W, 1.2), new T.MeshBasicMaterial({ color: 0xffffff })); line.rotation.x = -Math.PI / 2; line.position.y = 0.05; gan.add(line);
  // tyre stacks + cones on the outside of tight corners, grandstand by the start
  for (let k = 0; k < N; k += 6) { const p0 = path[(k - 6 + N) % N], p1 = path[k], p2 = path[(k + 6) % N]; const a1 = Math.atan2(p1[0] - p0[0], p1[1] - p0[1]), a2 = Math.atan2(p2[0] - p1[0], p2[1] - p1[1]), turn = wrapA(a2 - a1);
    if (Math.abs(turn) > 0.22) { const dx = p2[0] - p1[0], dz = p2[1] - p1[1], l = Math.hypot(dx, dz), nx = dz / l, nz = -dx / l, side = turn > 0 ? 1 : -1, off = W / 2 + 3;
      for (let s = 0; s < 3; s++) { const ty = new T.Mesh(new T.CylinderGeometry(0.55, 0.55, 0.45, 12), M.mat(s % 2 ? 0xe53950 : 0x1a1d26)); ty.position.set(p1[0] + nx * off * side, 0.25 + s * 0.45, p1[1] + nz * off * side); world.add(ty); } } }
  const st = new T.Group(), sp = path[N - 25], sp2 = path[N - 24]; const sh = Math.atan2(sp2[0] - sp[0], sp2[1] - sp[1]); st.position.set(sp[0] + Math.cos(sh) * (W / 2 + 7), 0, sp[1] - Math.sin(sh) * (W / 2 + 7)); st.rotation.y = sh + Math.PI / 2; world.add(st);
  for (let r = 0; r < 4; r++) { bx(14, 0.5, 1.2, 0x9aa3b5, 0, 0.5 + r * 0.8, r * 1.2, st); for (let s = 0; s < 14; s++) bx(0.7, 0.4, 0.6, [0xe53950, 0x3d7bff, 0xffd23f][(s + r) % 3], -6.5 + s, 0.95 + r * 0.8, r * 1.2 - 0.1, st); }
  bx(15, 0.3, 6, 0xe8e8e8, 0, 4.4, 1.8, st);
  const avoid = (x, z) => { for (let k = 0; k < N; k += 3) if (Math.hypot(x - path[k][0], z - path[k][1]) < W / 2 + 5) return true; return false; };
  M.scatter(world, tr.prop, 70, { area: [130, 120], avoid, scale: tr.prop === 'rock' ? 3 : 1.6 });
  M.scatter(world, i === 1 ? 'rock' : 'bush', 50, { area: [120, 110], avoid, scale: 1.2 });
  if (i === 1) for (let k = 0; k < 8; k++) { const m = new T.Mesh(new T.CylinderGeometry(rand(8, 14), rand(12, 18), rand(14, 26), 7), M.mat(0xb06a3a, { flat: true })); m.position.set(rand(-1, 1) * 160, 6, (k % 2 ? 1 : -1) * rand(110, 170)); world.add(m); }
  if (i === 2) { const sea = new T.Mesh(new T.PlaneGeometry(400, 160), M.mat(0x2a7fd8, { r: 0.2, m: 0.2 })); sea.rotation.x = -Math.PI / 2; sea.position.set(0, 0.01, 190); world.add(sea);
    for (let k = 0; k < 10; k++) bx(6, 2.6, 2.6, pick([0xe53950, 0x3d7bff, 0x3fae7a, 0xff7a1a]), -60 + k * 12 + rand(-2, 2), 1.3 + (k % 3 === 0 ? 2.6 : 0), 105, world); }
  // skid marks pool
  skids = new T.InstancedMesh(new T.PlaneGeometry(0.35, 0.9).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ color: 0x15151a, transparent: true, opacity: 0.45, depthWrite: false }), 500); skids.count = 500; skidI = 0;
  const z0 = new T.Matrix4().makeTranslation(0, -10, 0); for (let k = 0; k < 500; k++) skids.setMatrixAt(k, z0); world.add(skids);
  ghost = buildCar(0xffffff, true); world.add(ghost); ghost.visible = false;
}
function nearest(x, z, full) { let best = near, bd = 1e9; const span = full ? N : 30;
  for (let k = -span; k <= span; k++) { const i = ((near + k) % N + N) % N, p = path[i], d = (p[0] - x) ** 2 + (p[1] - z) ** 2; if (d < bd) { bd = d; best = i; } } return [best, Math.sqrt(bd)]; }
function placeStart() {
  const a = path[N - 4], b = path[N - 3]; ctl.h = Math.atan2(b[0] - a[0], b[1] - a[1]); ctl.x = a[0]; ctl.z = a[1]; ctl.vx = ctl.vz = 0; near = N - 4; prog = -4 / N; lapT = 0; cd = 3; rec = []; recT = 0;
  drift = 0; chain = 0; chainT = 0; mult = 1; banked = 0; offT = 0; nitroT = 0; lastCd = 4;
  try { ghostRun = JSON.parse(localStorage.getItem('voxelrush_driftrush_ghost' + trackI) || 'null'); } catch (e) { ghostRun = null; }
  cam.snap(ctl.h + Math.PI, 0.3, 11);
}
function skid(x, z, h) { const m = new T.Matrix4().makeRotationY(h).setPosition(x, 0.04, z); skids.setMatrixAt(skidI++ % 500, m); skids.instanceMatrix.needsUpdate = true; }
function bank() { if (chain > 0) { const add = Math.round(chain); banked += add; nitro = Math.min(1, nitro + add / 1200); if (add > 300) toast('+' + add + '<small>drift x' + mult + '</small>', 900); if (add > 60) { G.fx.sfx('coin'); G.fx.pop('+' + add, innerWidth / 2, innerHeight * 0.45, '#ffd23f'); } } chain = 0; mult = 1; lastMult = 1; chainT = 0; }
function fireNitro() { if (state !== 'race' || nitro < 0.25 || nitroT > 0) return; nitroT = 0.6 + nitro * 1.8; nitro = 0; G.fx.sfx('dash'); G.fx.shake(0.4); G.fx.buzz(40); toast('NITRO!', 600); }
game({
  id: 'driftrush', title: 'Drift Rush', sky: 0xffb98a, fog: [90, 260], fov: 62,
  keys: '[←] [→] steer · hold [Space] drift · [↓] brake · [Shift] nitro · [Mouse] look', howto: 'Three tracks, one lap each. Hold DRIFT to slide around corners — long, fast drifts fill the meter and raise the multiplier. Go off the road mid-drift and you lose it! Quick laps earn a time bonus. A see-through ghost replays your own best lap. Banked drifts charge NITRO — fire it on a straight for a burst of speed.<br><b>Steer:</b> joystick / ◀ ▶ / A D · <b>Drift:</b> DRIFT / Space · <b>Brake:</b> ▼ / S · <b>Nitro:</b> NITRO / Shift',
  init(g) {
    G = g; kit(G, { buttons: [{ k: 'b3', t: 'NITRO', cls: 'alt' }, { k: 'b2', t: 'BRAKE' }, { k: 'jump', t: 'DRIFT', cls: 'big' }], keys: { ShiftLeft: 'b3', ShiftRight: 'b3', KeyN: 'b3' }, help: '◀ ▶ steer · hold Space to drift · ▼ brake · Shift nitro · mouse look' }); kon('b3', fireNitro);
    RT = roadTex(); cloudDeck(G, 12, 160, 40, 70, 5, 9); fx = makeFX(G.scene, 200);
    car = buildCar(0x21d4c4); G.scene.add(car); const sh = blobShadow(1, car); sh.scale.set(1.3, 2.4, 1); sh.position.y = 0.05;
    cam = orbitCam(G, { dist: 11, pitch: 0.3, min: 4, max: 30, height: 1.2, autoBehind: true, shiftLock: false }); cam.enabled = false;
    trackI = 0; buildTrack(0); near = 0; placeStart(); car.position.set(ctl.x, 0, ctl.z); car.rotation.y = ctl.h;
  },
  start() { nitro = 0; trackI = 0; total = 0; trackScores = []; buildTrack(0); state = 'count'; placeStart(); fx.clear(); cam.enabled = true; toast(TRACKS[0].name + '<small>Track 1 of 3</small>', 1800); },
  idle(g, dt, t) { G.camera.position.set(Math.sin(t * 0.08) * 120, 70, Math.cos(t * 0.08) * 110); G.camera.lookAt(0, 0, 0); },
  update(g, dt, t) {
    const fwd = [Math.sin(ctl.h), Math.cos(ctl.h)], rt = [Math.cos(ctl.h), -Math.sin(ctl.h)];
    let sF = ctl.vx * fwd[0] + ctl.vz * fwd[1], sL = ctl.vx * rt[0] + ctl.vz * rt[1];
    const [nI, off] = nearest(ctl.x, ctl.z); const dI = nI - near; near = nI; prog += ((dI + N * 1.5) % N - N / 2) / N;
    const onRoad = off < W / 2 + 0.6;
    const steer = clamp((G.held('right') ? 1 : 0) - (G.held('left') ? 1 : 0) + K.joy.x, -1, 1);
    const drifting = kheld('jump') && sF > 8;
    if (state === 'count') { cd -= dt; G.setScore(total, cd > 0 ? 'Ready ' + Math.ceil(cd) : 'GO!'); const cn = Math.max(0, Math.ceil(cd)); if (cn !== lastCd) { lastCd = cn; G.fx.sfx(cn ? 'tap' : 'power'); } if (cd <= 0) { state = 'race'; toast('GO!', 600); } }
    else if (state === 'race') {
      lapT += dt;
      nitroT = Math.max(0, nitroT - dt); const nb = nitroT > 0, top = (onRoad ? 34 : 15) + (nb ? 16 : 0), acc = kheld('b2') || G.held('down') ? -32 : (sF < top ? 17 + (nb ? 30 : 0) : -10);
      if (nb) for (const sx of [-0.6, 0.6]) fx.trail(ctl.x - fwd[0] * 2.2 + rt[0] * sx, 0.7, ctl.z - fwd[1] * 2.2 + rt[1] * sx, Math.random() < 0.5 ? 0x55f0ff : 0xffffff, 0.32, 0.25, -fwd[0] * 4, 0.5, -fwd[1] * 4);
      sF += (acc - sF * (onRoad ? 0.04 : 0.9) - (drifting ? 3 : 0)) * dt; sF = Math.max(-5, sF);
      const yaw = -steer * (drifting ? 2.5 : 1.75) * clamp(Math.abs(sF) / 9, 0, 1) * Math.sign(sF || 1) * (drifting ? 1 : clamp(1.25 - sF / 60, 0.6, 1));
      ctl.h += yaw * dt;
      const grip = drifting ? 0.9 : onRoad ? 6.5 : 4; sL *= Math.exp(-grip * dt);
      const f2 = [Math.sin(ctl.h), Math.cos(ctl.h)], r2 = [Math.cos(ctl.h), -Math.sin(ctl.h)];
      // rotate part of the velocity with the car (keeps drifts controllable)
      const keep = drifting ? 0.35 : 1; const v0x = f2[0] * sF + r2[0] * sL, v0z = f2[1] * sF + r2[1] * sL;
      ctl.vx = lerp(ctl.vx, v0x, keep * Math.min(1, dt * 60)); ctl.vz = lerp(ctl.vz, v0z, keep * Math.min(1, dt * 60));
      if (off > W / 2 + 22) { const p = path[nI]; ctl.vx += (p[0] - ctl.x) * dt * 3; ctl.vz += (p[1] - ctl.z) * dt * 3; }
      ctl.x += ctl.vx * dt; ctl.z += ctl.vz * dt;
      const spd = Math.hypot(ctl.vx, ctl.vz), slip = spd > 3 ? Math.abs(wrapA(Math.atan2(ctl.vx, ctl.vz) - ctl.h)) : 0;
      if (slip > 0.22 && spd > 12) { if (!onRoad) { if (chain > 0) { toast('<small>Off road — drift lost</small>', 800); G.fx.sfx('hurt'); G.fx.shake(0.4); } chain = 0; mult = 1; chainT = 0; }
        else { chainT += dt; mult = Math.min(5, 1 + Math.floor(chainT / 1.6)); if (mult > lastMult) { lastMult = mult; G.fx.sfx('combo'); G.fx.combo(mult); } chain += spd * Math.min(slip, 1.1) * dt * 6 * mult; drift = 0.6; }
        for (const s of [-1, 1]) { const rx = ctl.x - fwd[0] * 1.3 + rt[0] * s * 0.95, rz = ctl.z - fwd[1] * 1.3 + rt[1] * s * 0.95; if (Math.random() < 0.5) skid(rx, rz, ctl.h); if (Math.random() < 0.35) fx.burst(rx, 0.3, rz, 0xdedede, 1, 1.2, 0.6, 0.7, 1.5); } }
      else { drift -= dt; if (drift <= 0 && chain > 0) bank(); }
      if (!onRoad && spd > 6 && Math.random() < dt * 20) fx.burst(ctl.x, 0.2, ctl.z, M.shade(TRACKS[trackI].ground, 0.8).getHex(), 1, 2, 0.3, 0.5);
      recT -= dt; if (recT <= 0) { recT = 0.1; rec.push([+ctl.x.toFixed(2), +ctl.z.toFixed(2), +ctl.h.toFixed(3)]); }
      if (ghostRun) { const f = lapT / 0.1, i = Math.min(ghostRun.p.length - 1, Math.floor(f)), j = Math.min(ghostRun.p.length - 1, i + 1), u = f - Math.floor(f), P0 = ghostRun.p[i], P1 = ghostRun.p[j];
        ghost.visible = true; ghost.position.set(lerp(P0[0], P1[0], u), 0, lerp(P0[1], P1[1], u)); ghost.rotation.y = P0[2] + wrapA(P1[2] - P0[2]) * u; }
      if (prog >= 1) { // lap done
        bank(); const par = len / 24, bonus = Math.max(0, Math.round((par - lapT) * 60)), sc = banked + bonus; total += sc; trackScores.push(sc);
        const best = !ghostRun || lapT < ghostRun.t; if (best) { rec.push([ctl.x, ctl.z, ctl.h]); try { localStorage.setItem('voxelrush_driftrush_ghost' + trackI, JSON.stringify({ t: +lapT.toFixed(2), p: rec })); } catch (e) { } }
        G.fx.sfx('power'); G.fx.flash('#ffd23f', 0.2); toast(`${lapT.toFixed(2)}s${best ? ' · best lap!' : ''}<small>Drift ${banked} + time bonus ${bonus}</small>`, 2200);
        state = 'done'; cd = 2.4;
      }
    } else if (state === 'done') {
      sF *= Math.exp(-dt * 2); ctl.vx *= Math.exp(-dt * 2); ctl.vz *= Math.exp(-dt * 2); ctl.x += ctl.vx * dt; ctl.z += ctl.vz * dt; cd -= dt;
      if (cd <= 0) { if (trackI >= 2) { G.over(total, 'All 3 tracks done!'); return; } trackI++; buildTrack(trackI); state = 'count'; placeStart(); toast(TRACKS[trackI].name + `<small>Track ${trackI + 1} of 3</small>`, 1800); }
    }
    const spd = Math.hypot(ctl.vx, ctl.vz), slip = spd > 3 ? wrapA(Math.atan2(ctl.vx, ctl.vz) - ctl.h) : 0;
    car.position.set(ctl.x, 0, ctl.z); car.rotation.y = ctl.h; const u = car.userData; u.body.rotation.z = lerp(u.body.rotation.z, clamp(-slip * 0.12, -0.08, 0.08), dt * 6); u.body.rotation.x = 0;
    u.wheels.forEach((w, i) => { w.children.forEach(c => c.rotation.x += spd * dt * 2.4); if (i < 2) w.rotation.y = -steer * 0.4; });
    fx.update(dt);
    cam.update(dt, ctl.x, 0, ctl.z, ctl.h + (state === 'race' ? -slip * 0.4 : 0), spd > 2);
    G.sunFollow(ctl.x, ctl.z);
    if (state !== 'count') G.setScore(total + banked, (total + banked + Math.round(chain)) + ' pts');
    const meter = chain > 0 ? `<div class="k-row"><span class="k-pill" style="color:#ffd23f;font-size:18px">DRIFT ${Math.round(chain)} x${mult}</span></div><div class="k-row">${bar((chainT % 1.6) / 1.6, '#ffd23f', 160)}</div>` : '';
    hud(`<div class="k-row"><span class="k-pill">${TRACKS[trackI].name}</span><span class="k-pill">${lapT.toFixed(1)}s</span>${ghostRun ? `<span class="k-pill">Best ${ghostRun.t.toFixed(1)}s</span>` : ''}<span class="k-pill">${Math.round(spd * 3.6)} km/h</span><span class="k-pill" style="${nitro >= 0.25 ? 'color:#55f0ff' : ''}">NITRO ${bar(nitroT > 0 ? 1 : nitro, '#55f0ff', 70)}</span></div>${meter}`);
    window.__g = { finish: () => { prog = 1; }, all: () => { trackI = 2; buildTrack(2); placeStart(); state = 'race'; cd = 0; prog = 1; } };
    window.__dbg = { nitro: +nitro.toFixed(2), nitroT: +nitroT.toFixed(2), track: trackI, state, prog: +prog.toFixed(3), off: +off.toFixed(1), spd: +spd.toFixed(1), chain: Math.round(chain), banked, total };
  },
});
