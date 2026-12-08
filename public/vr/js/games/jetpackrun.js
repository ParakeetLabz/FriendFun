// Jetpack Run — side-view lab runner: hold to fly, dodge zappers, missiles and laser walls, grab coins.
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
const CEIL = 11;
let G, cam, fx, hero, pack, flame, world, bgTiles, obs, coins, missiles, lasers, items;
let magT = 0, mags = [], streak = 0, streakT = 0, coinSfxT = 0, dashT = 0, dashCd = 0;
let P, dist, coinN, spd, nextX, holdPtr, shield, bubble, deadT, tPlay;
const coinGeo = new T.CylinderGeometry(0.4, 0.4, 0.12, 16).rotateX(Math.PI / 2), coinMat = M.mat(0xffcc33, { m: 0.8, r: 0.25, e: 0x664400, ei: 0.5 });
const beamMat = new T.MeshBasicMaterial({ color: 0x9ff6ff, transparent: true, opacity: 0.9, blending: T.AdditiveBlending, depthWrite: false });
const glowMat = new T.MeshBasicMaterial({ color: 0x21d4c4, transparent: true, opacity: 0.35, blending: T.AdditiveBlending, depthWrite: false });
function bgTile(x) {
  const g = new T.Group(); g.position.x = x; world.add(g);
  bx(20, 8, 6, 0x3a4058, 0, -4, 0, g); bx(20, 8, 6, 0x3a4058, 0, CEIL + 4, 0, g); bx(20, 0.3, 6.1, 0x2a3040, 0, -0.12, 0, g); bx(20, 0.3, 6.1, 0x2a3040, 0, CEIL + 0.12, 0, g);
  for (let i = 0; i < 5; i++) bx(1.6, 0.06, 0.4, i % 2 ? 0xffd23f : 0x1a1d26, -8 + i * 4, 0.02, 2.4, g);
  bx(20, CEIL, 0.4, 0x4a5272, 0, CEIL / 2, -3, g);
  for (const px of [-6, 4]) { const win = bx(5, 4, 0.1, 0x8fd0ff, px, 6, -2.75, g, { e: 0x4a9fd8, ei: 0.5 }); bx(5.4, 0.3, 0.3, 0x2a3040, px, 8.1, -2.7, g); bx(5.4, 0.3, 0.3, 0x2a3040, px, 3.9, -2.7, g); bx(0.2, 4, 0.2, 0x2a3040, px, 6, -2.65, g); }
  const pipe = new T.Mesh(new T.CylinderGeometry(0.25, 0.25, 20, 10), M.mat(0x9aa3b5, { m: 0.6, r: 0.3 })); pipe.rotation.z = Math.PI / 2; pipe.position.set(0, 10, -2.4); g.add(pipe);
  const pipe2 = pipe.clone(); pipe2.material = M.mat(0xe85a3a, { m: 0.4 }); pipe2.position.y = 1.4; g.add(pipe2);
  for (const px of [-9, 1]) { bx(0.8, CEIL, 0.6, 0x2a3040, px, CEIL / 2, -2.6, g); bx(0.5, 0.5, 0.1, 0xff3b3b, px, 9, -2.25, g, { e: 0xff2020, ei: 1 }); }
  bx(1.4, 1.6, 1.2, pick([0x5a6fcc, 0x3fae7a, 0xc0503a]), 7, 0.8, -1.8, g); bx(1.0, 0.3, 0.06, 0x21d4c4, 7, 1.2, -1.18, g, { e: 0x21d4c4, ei: 1 });
  for (let i = 0; i < 4; i++) bx(1.6, 0.25, 0.8, 0xfff6c0, -7.5 + i * 5, CEIL - 0.1, 0, g, { e: 0xfff0c0, ei: 1 });
  return g;
}
function zapper(x, y, lenU, ang, rot) {
  const g = new T.Group(); g.position.set(x, y, 0); g.rotation.z = ang; world.add(g);
  for (const s of [-1, 1]) { const n = new T.Mesh(new T.SphereGeometry(0.42, 14, 10), M.mat(0x2a3040, { m: 0.6, r: 0.3 })); n.position.x = s * lenU / 2; g.add(n); const r = new T.Mesh(new T.TorusGeometry(0.42, 0.08, 6, 16), M.mat(0x21d4c4, { e: 0x21d4c4, ei: 1.2 })); r.position.x = s * lenU / 2; g.add(r); }
  const beam = new T.Mesh(new T.CylinderGeometry(0.12, 0.12, lenU - 0.6, 8), beamMat); beam.rotation.z = Math.PI / 2; g.add(beam);
  const glow = new T.Mesh(new T.CylinderGeometry(0.35, 0.35, lenU - 0.6, 8), glowMat); glow.rotation.z = Math.PI / 2; g.add(glow);
  obs.push({ g, len: lenU, rot: rot || 0, beam });
}
function coinPattern(x0, y0, kind) {
  const add = (x, y) => { const m = new T.Mesh(coinGeo, coinMat); m.position.set(x, clamp(y, 0.8, CEIL - 0.8), 0); world.add(m); coins.push(m); };
  if (kind === 0) for (let i = 0; i < 10; i++) add(x0 + i * 1.1, y0);
  else if (kind === 1) for (let i = 0; i < 12; i++) add(x0 + i * 1.1, y0 + Math.sin(i * 0.6) * 2);
  else if (kind === 2) for (let r = 0; r < 3; r++) for (let i = 0; i < 6; i++) add(x0 + i * 1.1, y0 - 1 + r * 1.1);
  else for (let i = 0; i < 10; i++) add(x0 + i * 1.1, y0 - 3 + Math.abs(i - 4.5) * 0.8);
}
function spawnChunk() {
  const x = nextX, d = dist, r = Math.random();
  if (r < 0.5) { const n = 1 + (d > 300 ? 1 : 0); for (let k = 0; k < n; k++) { const l = rand(3, 5.5), ang = pick([0, Math.PI / 2, Math.PI / 4, -Math.PI / 4]), y = ang === 0 ? rand(1, CEIL - 1) : rand(2.8, CEIL - 2.8); zapper(x + k * 9, y, l, ang, d > 200 && Math.random() < 0.3 ? rand(1, 2) * (Math.random() < 0.5 ? 1 : -1) : 0); }
    if (Math.random() < 0.7) coinPattern(x + 4, rand(2, CEIL - 2), Math.floor(Math.random() * 4)); nextX += 14 + n * 6 - Math.min(5, d / 150); }
  else if (r < 0.68) { coinPattern(x, rand(2.5, CEIL - 2.5), Math.floor(Math.random() * 4)); nextX += 16; if (d > 80) missiles.push({ t: 1.4, warn: null, m: null, y: P.y + 1 }); }
  else if (r < 0.82 && d > 120) { const ys = Math.random() < 0.5 ? [rand(1.5, 4), rand(7, 9.5)] : [rand(2, 9)]; for (const y of ys) lasers.push({ y, t: 1.6, on: 1.1, mesh: null, warn: null }); nextX += 20; }
  else { zapper(x, CEIL / 2 + rand(-1, 1), 4.5, Math.PI / 2, 0); zapper(x + 7, rand(1.5, 3), 4, 0, 0); zapper(x + 7, rand(8, 9.5), 4, 0, 0); if (Math.random() < 0.25) item(x + 12, rand(3, 8)); else if (Math.random() < 0.3) magnet(x + 12, rand(3, 8)); nextX += 22; }
}
function magnet(x, y) { const g = new T.Group(); g.position.set(x, y, 0); world.add(g); const mm = M.mat(0xb05cff, { e: 0x7a2cff, ei: 0.9 }); for (const s of [-1, 1]) { bx(0.28, 0.9, 0.3, 0xb05cff, s * 0.35, 0.1, 0, g, { e: 0x7a2cff, ei: 0.9 }); bx(0.3, 0.25, 0.32, 0xeeeeee, s * 0.35, -0.42, 0, g); } bx(0.98, 0.28, 0.3, 0xb05cff, 0, 0.62, 0, g, { e: 0x7a2cff, ei: 0.9 }); const h = new T.Mesh(new T.TorusGeometry(0.9, 0.06, 6, 24), glowMat); g.add(h); mags.push(g); }
function item(x, y) { const g = new T.Group(); g.position.set(x, y, 0); world.add(g); const s = new T.Mesh(new T.SphereGeometry(0.6, 16, 12), new T.MeshStandardMaterial({ color: 0x7fb7ff, transparent: true, opacity: 0.55, emissive: 0x3060ff, emissiveIntensity: 0.6 })); g.add(s); bx(0.4, 0.4, 0.4, 0xffffff, 0, 0, 0, g, { e: 0x7fb7ff, ei: 1 }); items.push(g); }
function segDist(px, py, ax, ay, bx2, by) { const dx = bx2 - ax, dy = by - ay, l2 = dx * dx + dy * dy, u = clamp(((px - ax) * dx + (py - ay) * dy) / l2, 0, 1); return Math.hypot(px - ax - dx * u, py - ay - dy * u); }
function hitPlayer(why) {
  if (deadT > 0) return; if (dashT > 0) return; if (shield) { G.fx.sfx('hit'); G.fx.flash('#7fb7ff', 0.25); shield = false; bubble.visible = false; fx.burst(P.x, P.y + 1, 0, 0x7fb7ff, 20, 6, 0.25, 0.7); toast('<small>Shield popped!</small>', 700); P.inv = 1; return; }
  if (P.inv > 0) return;
  G.fx.sfx('boom'); G.fx.shake(1.3); G.fx.flash('#ff3b3b', 0.35); G.fx.buzz(120); deadT = 1.4; fx.burst(P.x, P.y + 1, 0, 0xffffff, 20, 7, 0.25, 0.8); fx.burst(P.x, P.y + 1, 0, 0x9ff6ff, 14, 6, 0.2, 0.6); hurtFlash(); toast(why, 1200);
}
function reset() {
  if (world) G.scene.remove(world); world = new T.Group(); G.scene.add(world);
  bgTiles = []; for (let i = -1; i < 5; i++) bgTiles.push(bgTile(i * 20));
  obs = []; coins = []; missiles = []; lasers = []; items = []; mags = [];
}
function view(dt) { const d = clamp(11 / (0.52 * G.aspect), 17, 30), hw = d * 0.52 * G.aspect; cam.snap(0, 0.06, d); cam.update(dt, P.x + Math.min(6, hw * 0.55), 5.2, 0); }
game({
  id: 'jetpackrun', title: 'Jetpack Run', sky: 0x1d2440, fog: [45, 110], fov: 55, padAlways: false,
  howto: 'Blast through the lab! Hold to fire your jetpack up, let go to drop. Dodge the electric zappers, homing-height missiles and laser walls, and scoop up coins. Shield bubbles save you once.<br><b>Fly:</b> hold anywhere on screen / Space / ▲ · Score = metres + coins. Purple magnets pull coins in for 8s; chain coins fast for a streak bonus. Shift = turbo dash (blasts through hazards, short cooldown).',
  keys: '[Space] / [↑] / [W] hold to fly · [Shift] turbo dash',
  init(g) {
    G = g; kit(G, { joy: false, buttons: [{ k: 'jump', t: 'FLY', sub: 'hold', cls: 'big' }], help: 'Hold Space / ▲ / mouse to fly · Shift turbo dash' });
    G.scene.background = new T.Color(0x1d2440);
    fx = makeFX(G.scene, 220);
    hero = makeHero({ torso: '#ff7a1a', lleg: '#2a3566', rleg: '#2a3566', head: '#ffd8a8', larm: '#ffd8a8', rarm: '#ffd8a8' }, 0.4); hero.rotation.y = Math.PI / 2; G.scene.add(hero);
    pack = new T.Group(); pack.position.set(0, 1.05, -0.3); hero.add(pack);
    bx(0.7, 0.75, 0.3, 0x9aa3b5, 0, 0, 0, pack, { m: 0.5 }); for (const s of [-1, 1]) { const tk = new T.Mesh(new T.CylinderGeometry(0.17, 0.17, 0.85, 10), M.mat(0xe53950, { m: 0.3 })); tk.position.set(s * 0.25, 0, -0.18); pack.add(tk); const nz = new T.Mesh(new T.CylinderGeometry(0.1, 0.16, 0.2, 10), M.mat(0x2a3040)); nz.position.set(s * 0.25, -0.52, -0.18); pack.add(nz); }
    flame = new T.Group(); flame.position.set(0, -0.65, -0.18); pack.add(flame);
    for (const s of [-1, 1]) { const f = new T.Mesh(new T.ConeGeometry(0.14, 0.7, 10), new T.MeshBasicMaterial({ color: 0xffb02e, transparent: true, opacity: 0.9, blending: T.AdditiveBlending })); f.rotation.x = Math.PI; f.position.set(s * 0.25, -0.3, 0); flame.add(f); }
    bubble = new T.Mesh(new T.SphereGeometry(1.3, 18, 12), new T.MeshBasicMaterial({ color: 0x7fb7ff, transparent: true, opacity: 0.25, depthWrite: false })); bubble.position.y = 0.95; hero.add(bubble); bubble.visible = false;
    cam = orbitCam(G, { dist: 17, pitch: 0.06, min: 10, max: 40, height: 0, shiftLock: false, mouseLook: false }); cam.enabled = false;
    G.renderer.domElement.addEventListener('pointerdown', e => { holdPtr = true; }); addEventListener('pointerup', () => { holdPtr = false; }); addEventListener('pointercancel', () => { holdPtr = false; });
    P = { x: 0, y: 0, vy: 0, inv: 0 }; reset();
    view(0.016);
  },
  start() { reset(); Object.assign(P, { x: 0, y: 0, vy: 0, inv: 0 }); dist = 0; coinN = 0; spd = 10; nextX = 30; shield = false; bubble.visible = false; deadT = 0; tPlay = 0; holdPtr = false; magT = 0; streak = 0; streakT = 0; dashT = 0; dashCd = 0; fx.clear(); hero.visible = true; },
  idle(g, dt, t) { view(dt); hero.position.set(P.x, P.y, 0); heroAnim(hero, 'idle', t, dt); fx.update(dt); },
  update(g, dt, t) {
    tPlay += dt; P.inv -= dt;
    if (deadT > 0) { deadT -= dt; P.vy -= 30 * dt; P.y = Math.max(0, P.y + P.vy * dt); hero.rotation.z = lerp(hero.rotation.z, -1.3, dt * 5); heroAnim(hero, 'fall', t, dt); fx.update(dt);
      if (deadT <= 0) G.over(Math.floor(dist) + coinN, `${Math.floor(dist)} m · ${coinN} coins`); view(dt); return; }
    hero.rotation.z = 0; magT -= dt; streakT -= dt; coinSfxT -= dt; dashT -= dt; dashCd -= dt;
    if (G.held('dash') && dashCd <= 0) { dashT = 0.6; dashCd = 4; G.fx.sfx('dash'); G.fx.flash('#ffb02e', 0.12); }
    if (dashT > 0) { P.x += spd * 1.2 * dt; dist += spd * 1.2 * dt * 0.5; fx.trail(P.x - 0.6, P.y + 1, 0, 0xffd23f, 0.3, 0.3, -spd, rand(-1, 1), 0); }
    hero.visible = !(P.inv > 0 && Math.sin(t * 30) < 0);
    const hold = kheld('jump') || G.held('up') || G.held('act') || holdPtr;
    spd = Math.min(24, 10 + dist * 0.012); P.x += spd * dt; dist += spd * dt * 0.5;
    P.vy += (hold ? 40 : -32) * dt; P.vy = clamp(P.vy, -17, 12); P.y += P.vy * dt;
    if (P.y < 0) { P.y = 0; P.vy = 0; } if (P.y > CEIL - 2) { P.y = CEIL - 2; P.vy = Math.min(0, P.vy); }
    flame.visible = hold; flame.scale.y = 0.8 + Math.random() * 0.5;
    if (hold) for (const s of [-1, 1]) fx.trail(P.x - 0.35, P.y + 0.25, s * 0.25 - 0.1, Math.random() < 0.5 ? 0xffb02e : 0xff6a1a, 0.22, 0.3, -spd * 0.3 - 2, -6, 0);
    hero.position.set(P.x, P.y, 0); heroAnim(hero, P.y < 0.05 ? 'walk' : 'jump', t * 1.4, dt);
    if (P.y > 0.05) { const L = hero.userData.rig.userData.limbs; L.larm.rotation.x = L.rarm.rotation.x = -0.4; L.lleg.rotation.x = 0.2; L.rleg.rotation.x = -0.2; }
    // world recycle + spawning
    for (const tl of bgTiles) if (tl.position.x < P.x - 30) tl.position.x += bgTiles.length * 20;
    while (nextX < P.x + 45) spawnChunk();
    const cx = P.x, cy1 = P.y + 0.55, cy2 = P.y + 1.45;
    for (let i = obs.length - 1; i >= 0; i--) { const o = obs[i]; if (o.g.position.x < P.x - 20) { world.remove(o.g); obs.splice(i, 1); continue; }
      if (o.rot) o.g.rotation.z += o.rot * dt; o.beam.scale.x = 0.7 + Math.random() * 0.6;
      const a = o.g.rotation.z, hx = Math.cos(a) * (o.len / 2 - 0.1), hy = Math.sin(a) * (o.len / 2 - 0.1), ox = o.g.position.x, oy = o.g.position.y;
      if (Math.abs(ox - cx) < o.len / 2 + 1 && (segDist(cx, cy1, ox - hx, oy - hy, ox + hx, oy + hy) < 0.6 || segDist(cx, cy2, ox - hx, oy - hy, ox + hx, oy + hy) < 0.6)) hitPlayer('Zapped!'); }
    for (let i = mags.length - 1; i >= 0; i--) { const it = mags[i]; it.rotation.y += dt * 2; it.position.y += Math.sin(t * 4) * dt * 0.5; if (it.position.x < P.x - 20) { world.remove(it); mags.splice(i, 1); continue; }
      if (Math.abs(it.position.x - cx) < 1.2 && Math.abs(it.position.y - (P.y + 1)) < 1.4) { magT = 8; G.fx.sfx('power'); G.fx.toast('Coin magnet!'); fx.burst(it.position.x, it.position.y, 0, 0xb05cff, 16, 5, 0.2, 0.6); world.remove(it); mags.splice(i, 1); } }
    for (let i = coins.length - 1; i >= 0; i--) { const c = coins[i]; c.rotation.y = Math.sin(t * 3 + c.position.x) * 0.9;
      if (magT > 0) { const dx = P.x - c.position.x, dy = P.y + 1 - c.position.y, d = Math.hypot(dx, dy); if (d < 9 && d > 0.01) { c.position.x += dx / d * dt * 22; c.position.y += dy / d * dt * 22; } } if (c.position.x < P.x - 20) { world.remove(c); coins.splice(i, 1); continue; }
      if (Math.abs(c.position.x - cx) < 0.9 && c.position.y > P.y - 0.2 && c.position.y < P.y + 2.1) { coinN++; streak = streakT > 0 ? streak + 1 : 1; streakT = 0.6; if (streak % 10 === 0) { coinN += 5; G.fx.pop('+5 STREAK', c.position.x, c.position.y + 1, 0, '#ffd23f'); G.fx.sfx('combo'); G.fx.combo(streak); } else if (coinSfxT <= 0) { G.fx.sfx('coin'); coinSfxT = 0.09; } fx.burst(c.position.x, c.position.y, 0, 0xffd23f, 4, 2.5, 0.15, 0.35, 0); world.remove(c); coins.splice(i, 1); } }
    for (let i = items.length - 1; i >= 0; i--) { const it = items[i]; it.rotation.y += dt * 2; if (it.position.x < P.x - 20) { world.remove(it); items.splice(i, 1); continue; }
      if (Math.abs(it.position.x - cx) < 1.2 && Math.abs(it.position.y - (P.y + 1)) < 1.4) { shield = true; bubble.visible = true; toast('<small>Shield!</small>', 700); G.fx.sfx('power'); world.remove(it); items.splice(i, 1); } }
    // missiles: warn (tracks height) → lock → fly in from the right
    for (let i = missiles.length - 1; i >= 0; i--) { const m = missiles[i];
      if (!m.m) { m.t -= dt; if (!m.warn) { m.warn = new T.Group(); world.add(m.warn); bx(0.9, 0.9, 0.1, 0xff3b3b, 0, 0, 0, m.warn, { e: 0xff2020, ei: 1.2 }); bx(0.15, 0.45, 0.12, 0xffffff, 0, 0.08, 0.02, m.warn); bx(0.15, 0.12, 0.12, 0xffffff, 0, -0.28, 0.02, m.warn); }
        if (m.t > 0.45) m.y = lerp(m.y, P.y + 1, dt * 3); m.warn.position.set(P.x + 13, m.y, 1); m.warn.visible = m.t > 0.45 || Math.sin(t * 40) > 0; m.warn.rotation.z = Math.PI / 4;
        if (m.t <= 0) { world.remove(m.warn); m.m = new T.Group(); world.add(m.m); const body = new T.Mesh(new T.CylinderGeometry(0.22, 0.22, 1.5, 10), M.mat(0xd0d6e2, { m: 0.5 })); body.rotation.z = Math.PI / 2; m.m.add(body);
          const nose = new T.Mesh(new T.ConeGeometry(0.22, 0.5, 10), M.mat(0xe53950)); nose.rotation.z = Math.PI / 2; nose.position.x = -1; m.m.add(nose); for (const s of [-1, 1]) bx(0.4, 0.06, 0.4, 0xe53950, 0.6, s * 0.22, 0, m.m);
          m.x = P.x + 26; } }
      else { m.x -= (spd + 22) * dt; m.m.position.set(m.x, m.y, 0); fx.trail(m.x + 0.9, m.y, 0, Math.random() < 0.5 ? 0xffb02e : 0x9aa3b5, 0.3, 0.4, 2, rand(-1, 1), 0);
        if (Math.abs(m.x - cx) < 0.9 && m.y > P.y && m.y < P.y + 2) { hitPlayer('Missile!'); fx.burst(m.x, m.y, 0, 0xffb02e, 16, 6, 0.3, 0.6); world.remove(m.m); missiles.splice(i, 1); continue; }
        if (m.x < P.x - 20) { world.remove(m.m); missiles.splice(i, 1); } } }
    // laser walls: thin warning, then full beam
    for (let i = lasers.length - 1; i >= 0; i--) { const L = lasers[i];
      if (!L.warn) { L.warn = new T.Mesh(new T.BoxGeometry(40, 0.06, 0.06), new T.MeshBasicMaterial({ color: 0xff3b3b, transparent: true, opacity: 0.6 })); world.add(L.warn); }
      L.warn.position.set(P.x + 6, L.y, 0.2);
      if (L.t > 0) { L.t -= dt; L.warn.visible = Math.sin(t * 25) > -0.3; if (L.t <= 0) { L.mesh = new T.Mesh(new T.BoxGeometry(40, 0.5, 0.3), new T.MeshBasicMaterial({ color: 0xff5a7a, transparent: true, opacity: 0.85, blending: T.AdditiveBlending })); world.add(L.mesh); } }
      else { L.on -= dt; L.mesh.position.set(P.x + 6, L.y, 0.2); L.mesh.scale.y = 0.8 + Math.random() * 0.4; if (L.y > P.y + 0.1 && L.y < P.y + 1.9) hitPlayer('Laser wall!');
        if (L.on <= 0) { world.remove(L.mesh); world.remove(L.warn); lasers.splice(i, 1); } } }
    fx.update(dt);
    view(dt);
    G.setScore(Math.floor(dist) + coinN, `${Math.floor(dist)} m · ${coinN}c`);
    hud(`${shield ? '<div class="k-row"><span class="k-pill" style="color:#7fb7ff">SHIELD</span></div>' : ''}`);
    window.__dbg = { x: +P.x.toFixed(1), y: +P.y.toFixed(2), dist: Math.floor(dist), coins: coinN, obs: obs.length, hold };
    window.__g = { die: () => { shield = false; P.inv = 0; hitPlayer('test'); deadT = 0.01; } };
  },
});
