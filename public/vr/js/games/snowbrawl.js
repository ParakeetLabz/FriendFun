// Snow Brawl — snowball fight against waves of snow monsters. Build snow walls to hold the line.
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
const HALF = 30;
let G, cam, fx, hero, shadow, B, solids, mons, balls, icicles, walls, pickups, world, snowPts;
let rollT = 0, rollCd = 0, kchain = 0, kchainT = 0, hp, wave, phase, phaseT, toSpawn, spawnT, score, snow, snowT, throwT, megaT, hurtT;
const ballGeo = new T.SphereGeometry(0.28, 12, 10), ballMat = M.mat(0xffffff, { r: 0.6 }), iceGeo = new T.ConeGeometry(0.16, 0.8, 6).rotateX(Math.PI / 2), iceMat = M.mat(0x9fe8ff, { e: 0x4fb8ff, ei: 0.6, r: 0.1 });
function frostling() {
  const g = new T.Group(), b = new T.Group(); g.add(b);
  const body = new T.Mesh(new T.SphereGeometry(0.7, 18, 14), M.mat(0xeaf6ff, { r: 0.7 }).clone()); body.position.y = 0.7; body.scale.y = 0.9; b.add(body);
  for (const s of [-1, 1]) { const h = new T.Mesh(new T.ConeGeometry(0.13, 0.55, 6), M.mat(0x7fd8ff, { e: 0x3fa8ff, ei: 0.5 })); h.position.set(s * 0.35, 1.35, 0.1); h.rotation.z = -s * 0.5; b.add(h);
    bx(0.22, 0.12, 0.06, 0x2a7fff, s * 0.24, 0.85, 0.66, b, { e: 0x2a7fff, ei: 1.4 }); bx(0.2, 0.3, 0.2, 0xcfe6f5, s * 0.3, 0.12, 0.2, b); }
  for (let i = 0; i < 3; i++) bx(0.1, 0.14, 0.05, 0xffffff, -0.12 + i * 0.12, 0.52, 0.66, b);
  bx(0.4, 0.06, 0.05, 0x1a2a4a, 0, 0.58, 0.65, b);
  g.userData = { b, mats: [body.material] }; return g;
}
function yeti() {
  const g = new T.Group(), b = new T.Group(); g.add(b); const fur = 0xdfe8f2;
  const body = bx(1.6, 1.7, 1.2, fur, 0, 1.6, 0, b); body.material = body.material.clone();
  const head = bx(1.1, 0.9, 1, fur, 0, 2.85, 0.1, b); head.material = body.material;
  bx(0.8, 0.5, 0.1, 0x5a7a9a, 0, 2.75, 0.62, b); for (const s of [-1, 1]) { bx(0.16, 0.12, 0.05, 0xff3b3b, s * 0.2, 2.85, 0.68, b, { e: 0xff2020, ei: 1.3 }); const hn = new T.Mesh(new T.ConeGeometry(0.15, 0.6, 6), M.mat(0xc8b890)); hn.position.set(s * 0.5, 3.4, 0); hn.rotation.z = -s * 0.6; b.add(hn); }
  bx(0.5, 0.1, 0.05, 0xffffff, 0, 2.58, 0.68, b);
  const arms = []; for (const s of [-1, 1]) { const p = new T.Group(); p.position.set(s * 1.0, 2.2, 0); b.add(p); bx(0.55, 1.6, 0.55, fur, 0, -0.7, 0, p); bx(0.6, 0.35, 0.6, 0x5a7a9a, 0, -1.55, 0.05, p); arms.push(p); }
  for (const s of [-1, 1]) bx(0.6, 0.8, 0.6, fur, s * 0.45, 0.4, 0, b);
  g.userData = { b, arms, mats: [body.material] }; return g;
}
function imp() {
  const g = new T.Group(), b = new T.Group(); g.add(b);
  const body = bx(0.8, 0.9, 0.7, 0x5fb8e8, 0, 0.95, 0, b); body.material = body.material.clone();
  const hat = new T.Mesh(new T.ConeGeometry(0.45, 0.9, 8), M.mat(0x2a4a8a)); hat.position.y = 1.85; hat.rotation.z = 0.2; b.add(hat);
  for (const s of [-1, 1]) { bx(0.16, 0.12, 0.05, 0xffffff, s * 0.18, 1.1, 0.36, b, { e: 0xffffff, ei: 1 }); bx(0.2, 0.5, 0.2, 0x3a7ab0, s * 0.22, 0.25, 0, b); const e = new T.Mesh(new T.ConeGeometry(0.1, 0.4, 4), M.mat(0x5fb8e8)); e.position.set(s * 0.48, 1.2, 0); e.rotation.z = -s * 1.2; b.add(e); }
  const staff = bx(0.08, 1.4, 0.08, 0x6d4422, 0.55, 1, 0.2, b); const gem = new T.Mesh(new T.OctahedronGeometry(0.18), M.mat(0x9fe8ff, { e: 0x4fb8ff, ei: 1 })); gem.position.set(0.55, 1.8, 0.2); b.add(gem);
  g.userData = { b, mats: [body.material] }; return g;
}
function snowWall(x, z, rot) {
  const g = new T.Group(); g.position.set(x, 0, z); g.rotation.y = rot; world.add(g);
  for (let i = 0; i < 3; i++) for (let r = 0; r < 2; r++) { const m = new T.Mesh(M.rbox(0.95, 0.65, 0.9, 0.25, 3), M.mat(r ? 0xf4fbff : 0xe6f2fb, { r: 0.8 })); m.position.set(-0.95 + i * 0.95 + (r ? 0.3 : 0), 0.33 + r * 0.66, 0); m.rotation.y = rand(-0.08, 0.08); g.add(m); }
  const sw = Math.abs(Math.sin(rot)) > 0.5, s = solid(x, 0.65, z, sw ? 1 : 2.9, 1.3, sw ? 2.9 : 1, { wall: true });
  const w = { g, s, hp: 6 }; s.ref = w; solids.push(s); walls.push(w); fx.burst(x, 0.8, z, 0xffffff, 12, 3, 0.25, 0.5);
}
function reset() {
  if (world) G.scene.remove(world); world = new T.Group(); G.scene.add(world);
  solids = [solid(0, -0.5, 0, 200, 1, 200, { floor: true })]; mons = []; balls = []; icicles = []; walls = []; pickups = [];
  for (const [x, z, w, d] of [[HALF + 0.5, 0, 1, HALF * 2], [-HALF - 0.5, 0, 1, HALF * 2], [0, HALF + 0.5, HALF * 2, 1], [0, -HALF - 0.5, HALF * 2, 1]]) solids.push(solid(x, 1, z, w, 2, d, { edge: true }));
  const fence = M.fence(HALF * 2, { color: 0x8a6a4a }); for (let s = 0; s < 4; s++) { const f = fence.clone(); f.rotation.y = s * Math.PI / 2; f.position.set(Math.sin(s * Math.PI / 2) * HALF, 0, Math.cos(s * Math.PI / 2) * HALF); world.add(f); }
  // cabins
  for (const [x, z, r] of [[-20, -18, 0.3], [21, 19, -2.6], [22, -20, 2.2]]) { const c = new T.Group(); c.position.set(x, 0, z); c.rotation.y = r; world.add(c);
    bx(5, 3, 4, 0x8a5a3b, 0, 1.5, 0, c); const rf = new T.Mesh(new T.ConeGeometry(4, 2.2, 4), M.mat(0xf4fbff)); rf.rotation.y = Math.PI / 4; rf.scale.z = 0.85; rf.position.y = 4.1; c.add(rf);
    bx(1, 1.8, 0.1, 0x5a3a22, 0, 0.9, 2.02, c); for (const s of [-1, 1]) bx(0.9, 0.8, 0.1, 0xffd77a, s * 1.6, 1.8, 2.02, c, { e: 0xffb84a, ei: 0.7 }); bx(0.6, 1.4, 0.6, 0x7a4b3a, 1.3, 4.5, -0.5, c);
    solids.push(solid(x, 1.5, z, 5.6, 3, 5.6, { hard: true })); }
  // snow-capped pines
  const pts = [[-8, -22], [9, -24], [-24, 4], [25, 2], [-12, 22], [8, 24], [-26, -8], [26, 10], [0, -26], [-3, 26], [15, -10], [-16, 11]];
  for (const [x, z] of pts) { const p = M.pine({ color: 0x2f7a52 }); p.scale.setScalar(rand(1.1, 1.6)); p.position.set(x, 0, z); world.add(p); const cap = new T.Mesh(new T.ConeGeometry(0.7, 0.8, 7), M.mat(0xffffff)); cap.position.y = 3.8; p.add(cap); solids.push(solid(x, 1.5, z, 0.8, 3, 0.8, { hard: true })); }
  // frozen pond + rocks
  const pond = new T.Mesh(new T.CircleGeometry(5, 28), M.mat(0xa8dcf5, { r: 0.08, m: 0.3 })); pond.rotation.x = -Math.PI / 2; pond.position.set(-8, 0.03, 6); world.add(pond);
  for (let i = 0; i < 8; i++) { const r = M.rock({ color: 0xb8c4d4, r: rand(0.5, 1) }); r.position.set(rand(-26, 26), 0, rand(-26, 26)); if (Math.hypot(r.position.x, r.position.z) > 7) world.add(r); }
}
function throwBall() {
  if (throwT > 0 || hp <= 0) return; throwT = megaT > 0 ? 0.3 : 0.38;
  let tg = null, bd = 20; for (const m of mons) { const d = Math.hypot(m.x - B.x, m.z - B.z); if (d < bd) { bd = d; tg = m; } }
  const sx = B.x + Math.sin(hero.rotation.y) * 0.6, sz = B.z + Math.cos(hero.rotation.y) * 0.6, sy = B.y + 1.9;
  let tx, tz, ty; if (tg) { const T0 = bd / 20; tx = tg.x + tg.vx * T0; tz = tg.z + tg.vz * T0; ty = tg.h * 0.5; hero.rotation.y = Math.atan2(tg.x - B.x, tg.z - B.z); } else { tx = B.x + Math.sin(hero.rotation.y) * 14; tz = B.z + Math.cos(hero.rotation.y) * 14; ty = 0; }
  const d = Math.hypot(tx - sx, tz - sz), Tt = Math.max(0.25, d / 20), g = 20;
  const m = new T.Mesh(ballGeo, ballMat); m.position.set(sx, sy, sz); if (megaT > 0) m.scale.setScalar(1.8); world.add(m);
  G.fx.sfx('shoot');
  balls.push({ m, vx: (tx - sx) / Tt, vz: (tz - sz) / Tt, vy: (ty - sy + 0.5 * g * Tt * Tt) / Tt, mega: megaT > 0 });
  hero.userData.throwA = 0.25;
}
function spawn() {
  const a = rand(0, TAU), r = HALF - 2; let x = Math.cos(a) * r, z = Math.sin(a) * r; x = clamp(x, -HALF + 2, HALF - 2); z = clamp(z, -HALF + 2, HALF - 2);
  const q = Math.random(), kind = wave >= 3 && q < 0.15 ? 'yeti' : wave >= 2 && q < 0.4 ? 'imp' : 'frost';
  const g = kind === 'yeti' ? yeti() : kind === 'imp' ? imp() : frostling(); world.add(g);
  const m = { g, kind, x, z, y: 0, vx: 0, vy: 0, vz: 0, r: kind === 'yeti' ? 0.9 : 0.5, h: kind === 'yeti' ? 3.2 : 1.4, hp: (kind === 'yeti' ? 9 : 2) + Math.floor(wave / 3), spd: kind === 'yeti' ? 2 : kind === 'imp' ? 2.8 : 3.4 + Math.min(1.2, wave * 0.1), hitT: rand(0.5, 2), flash: 0, ph: rand(0, 6), side: Math.random() < 0.5 ? 1 : -1, stuck: 0 };
  m.max = m.hp; m.shadow = blobShadow(m.r + 0.2, world); m.ring = hpRing(g, 1.3, m.h + 0.5); mons.push(m); fx.burst(x, 1, z, 0xffffff, 10, 3, 0.25, 0.5);
}
function hurt(d) { if (hurtT > 0 || rollT > 0) return; hp -= d; hurtT = 0.35; hurtFlash(); G.fx.sfx('hurt'); G.fx.shake(0.9); G.fx.buzz(60); }
function roll() { if (rollCd > 0 || hp <= 0) return; const h = hero.rotation.y; B.vx = Math.sin(h) * 16; B.vz = Math.cos(h) * 16; rollT = 0.3; rollCd = 1.2; G.fx.sfx('dash'); fx.burst(B.x, 0.3, B.z, 0xffffff, 10, 3, 0.2, 0.4); }
function build() {
  if (snow < 3) { toast('<small>Need 3 snow</small>', 600); return; }
  const h = hero.rotation.y, x = B.x + Math.sin(h) * 2.2, z = B.z + Math.cos(h) * 2.2, rot = Math.abs(Math.sin(h)) > Math.abs(Math.cos(h)) ? Math.PI / 2 : 0;
  if (Math.abs(x) > HALF - 1.5 || Math.abs(z) > HALF - 1.5 || solids.some(s => s.hard && Math.abs(s.x - x) < s.hw + 1.4 && Math.abs(s.z - z) < s.hd + 1.4)) return;
  snow -= 3; snowWall(x, z, rot); G.fx.sfx('step'); G.fx.shake(0.3);
}
game({
  id: 'snowbrawl', title: 'Snow Brawl', sky: 0xbfdcf5, fog: [35, 100], fov: 60,
  howto: 'Snow monsters are invading the park! Throw snowballs (they aim at the closest monster), build snow walls to block them and their icicles, and grab hot cocoa and mega-snowballs. Snow refills over time.<br><b>Move:</b> joystick / WASD · <b>Throw:</b> THROW / F / click · <b>Wall:</b> WALL / E · <b>Jump:</b> Space · <b>Roll:</b> ROLL / Shift (dodges hits). Quick kills chain a <b>combo bonus</b>!',
  keys: '[WASD] move · [F] / [Enter] / click throw · [E] snow wall (3 snow) · [Space] jump · [Shift] roll',
  init(g) {
    G = g; kit(G, { buttons: [{ k: 'b2', t: 'WALL', cls: 'alt' }, { k: 'roll', t: 'ROLL' }, { k: 'jump', t: 'JUMP' }, { k: 'atk', t: 'THROW', cls: 'big' }], keys: { Enter: 'atk', NumpadEnter: 'atk', ShiftLeft: 'roll', ShiftRight: 'roll' }, tapAtk: true, help: '' });
    skyDome(G, 0x7fa8d8, 0xdcecfa, 0xf0f8ff);
    M.ground(G.scene, 220, 220, 0xf2f8ff);
    for (let i = 0; i < 10; i++) { const h = new T.Mesh(new T.ConeGeometry(rand(14, 24), rand(14, 26), 6), M.mat(0xdfeaf5, { flat: true })); const a = rand(0, TAU); h.position.set(Math.cos(a) * rand(70, 100), 5, Math.sin(a) * rand(70, 100)); G.scene.add(h); }
    const sg = new T.BufferGeometry(), sp = []; for (let i = 0; i < 700; i++) sp.push(rand(-30, 30), rand(0, 22), rand(-30, 30)); sg.setAttribute('position', new T.Float32BufferAttribute(sp, 3));
    snowPts = new T.Points(sg, new T.PointsMaterial({ color: 0xffffff, size: 0.18, transparent: true, opacity: 0.9 })); G.scene.add(snowPts);
    fx = makeFX(G.scene, 200);
    hero = makeHero({ torso: '#e53950', lleg: '#2a3566', rleg: '#2a3566', head: '#ffd8a8', larm: '#e53950', rarm: '#e53950' }); G.scene.add(hero);
    const hd = hero.userData.rig.userData.limbs.head; bx(1.4, 0.5, 1.4, 0x2ec4b6, 0, 1.35, 0, hd); const pom = new T.Mesh(new T.SphereGeometry(0.32, 10, 8), M.mat(0xffffff)); pom.position.y = 1.8; hd.add(pom);
    const torso = hero.userData.rig.userData.limbs.torso; bx(2.1, 0.4, 1.1, 0x2ec4b6, 0, 0.75, 0, torso);
    shadow = blobShadow(0.55); G.scene.add(shadow);
    B = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, r: 0.4, h: 1.8 };
    cam = orbitCam(G, { dist: 15, pitch: 0.65, min: 4, max: 32, height: 1.4 }); cam.enabled = false;
    reset();
    kon('atk', throwBall); kon('b2', build); kon('roll', roll); kon('jump', () => { if (B.ground) B.vy = 10; });
    G.camera.position.set(22, 18, 26); G.camera.lookAt(0, 0, 0);
  },
  start() {
    reset(); hp = 100; wave = 0; phase = 'calm'; phaseT = 3; toSpawn = 0; spawnT = 0; score = 0; snow = 6; snowT = 0; throwT = 0; megaT = 0; hurtT = 0; rollT = 0; rollCd = 0; kchain = 0; kchainT = 0;
    Object.assign(B, { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0 }); fx.clear(); cam.enabled = true; cam.snap(0, 0.65, 15); toast('Snowball fight!', 1300);
  },
  idle(g, dt, t) { G.camera.position.set(Math.sin(t * 0.1) * 28, 18, Math.cos(t * 0.1) * 28); G.camera.lookAt(0, 0, 0); fx.update(dt); snowPts.position.y = -((t * 1.5) % 22) + 11; },
  update(g, dt, t) {
    throwT -= dt; megaT -= dt; hurtT -= dt; rollT -= dt; rollCd -= dt; kchainT -= dt; if (kchainT <= 0) kchain = 0; snowT += dt; if (snowT > 1.4) { snowT = 0; snow = Math.min(12, snow + 1); }
    snowPts.position.set(B.x, -((t * 1.5) % 22) + 11, B.z);
    if (phase === 'calm') { phaseT -= dt; if (phaseT <= 0) { wave++; phase = 'wave'; toSpawn = 4 + wave * 3; spawnT = 0; toast('Wave ' + wave, 1200); G.fx.sfx('power'); } }
    else { spawnT -= dt; if (toSpawn > 0 && spawnT <= 0 && mons.length < 22) { spawn(); toSpawn--; spawnT = Math.max(0.4, 1.5 - wave * 0.08); }
      if (toSpawn <= 0 && !mons.length) { phase = 'calm'; phaseT = 6; score += wave * 25; snow = Math.min(12, snow + 4); toast('Wave ' + wave + ' melted!<small>+4 snow</small>', 1600); G.fx.sfx('combo'); G.fx.flash('#bfe9ff', 0.25); } }
    const [ix, iz] = kinput(G), [mx, mz] = cam.move(ix, iz), acc = B.ground ? 1 : 0.6;
    if (rollT <= 0) { B.vx = lerp(B.vx, mx * 7.5, Math.min(1, dt * 12 * acc)); B.vz = lerp(B.vz, mz * 7.5, Math.min(1, dt * 12 * acc)); } phys(B, solids, dt, -30);
    hero.userData.rig.rotation.x = rollT > 0 ? (0.3 - rollT) / 0.3 * Math.PI * 2 : 0; if (rollT > 0) hero.userData.rig.position.y = 0.6; else hero.userData.rig.position.y = 0;
    const ta = hero.userData.throwA || 0; hero.userData.throwA = ta - dt;
    if (Math.hypot(mx, mz) > 0.1 && ta <= 0) hero.rotation.y = angLerp(hero.rotation.y, Math.atan2(mx, mz), Math.min(1, dt * 14));
    hero.position.set(B.x, B.y, B.z); heroAnim(hero, !B.ground ? 'jump' : Math.hypot(B.vx, B.vz) > 1 ? 'walk' : 'idle', t, dt);
    if (ta > 0) { const L = hero.userData.rig.userData.limbs; L.rarm.rotation.x = -Math.PI + (0.25 - ta) * 8; }
    shadow.position.set(B.x, 0.03, B.z);
    // snowballs
    for (let i = balls.length - 1; i >= 0; i--) { const b = balls[i], p = b.m.position; b.vy -= 20 * dt; p.x += b.vx * dt; p.y += b.vy * dt; p.z += b.vz * dt; let dead = false;
      for (const m of mons) if (Math.hypot(p.x - m.x, p.z - m.z) < m.r + (b.mega ? 0.7 : 0.35) && p.y < m.h + 0.3) { dead = true; break; }
      if (!dead) for (const s of solids) if (s.hard && Math.abs(p.x - s.x) < s.hw && Math.abs(p.z - s.z) < s.hd && p.y < s.y + s.hh) { dead = true; break; }
      if (p.y < 0.1 || dead) { const R = b.mega ? 2.2 : 0.9; for (const m of mons) if (Math.hypot(p.x - m.x, p.z - m.z) < m.r + R && p.y < m.h + 1) { m.hp -= b.mega ? 2 : 1; m.flash = 0.12; G.fx.sfx('hit'); m.vx += b.vx * 0.12; m.vz += b.vz * 0.12; if (m.kind !== 'yeti') m.stun = 0.25; }
        fx.burst(p.x, Math.max(0.2, p.y), p.z, 0xffffff, b.mega ? 18 : 8, b.mega ? 5 : 3, 0.2, 0.5); world.remove(b.m); balls.splice(i, 1); } }
    // icicles
    for (let i = icicles.length - 1; i >= 0; i--) { const c = icicles[i], p = c.m.position; c.t -= dt; p.x += c.vx * dt; p.z += c.vz * dt; let dead = c.t <= 0;
      if (!dead) for (const s of solids) if ((s.wall || s.hard) && Math.abs(p.x - s.x) < s.hw + 0.1 && Math.abs(p.z - s.z) < s.hd + 0.1) { dead = true; if (s.wall) { s.ref.hp -= 0.5; } fx.burst(p.x, p.y, p.z, 0x9fe8ff, 4, 2, 0.12, 0.3); break; }
      if (!dead && Math.hypot(p.x - B.x, p.z - B.z) < 0.7 && B.y < 1.6) { hurt(9); dead = true; fx.burst(p.x, p.y, p.z, 0x9fe8ff, 6, 3, 0.15, 0.4); }
      if (dead) { world.remove(c.m); icicles.splice(i, 1); } }
    // monsters
    for (let n = mons.length - 1; n >= 0; n--) { const m = mons[n], u = m.g.userData; m.hitT -= dt; m.flash -= dt; m.stun = (m.stun || 0) - dt;
      const dx = B.x - m.x, dz = B.z - m.z, d = Math.hypot(dx, dz) || 1; let tx = dx / d, tz = dz / d, sp = m.spd;
      if (m.kind === 'imp') { const want = 9; if (d < want - 1) { tx = -tx; tz = -tz; } else if (d < want + 2) { const o = tx; tx = -tz * m.side; tz = o * m.side; sp *= 0.6; } }
      if (m.stuck > 0.25) { const o = tx; tx = tx * 0.3 - tz * m.side; tz = tz * 0.3 + o * m.side; }
      for (const o of mons) if (o !== m) { const ex = m.x - o.x, ez = m.z - o.z, e = Math.hypot(ex, ez); if (e < m.r + o.r && e > 0.01) { tx += ex / e * 0.8; tz += ez / e * 0.8; } }
      const stop = m.kind !== 'imp' && d < m.r + 0.7 || m.stun > 0; m.vx = lerp(m.vx, stop ? 0 : tx * sp, dt * 5); m.vz = lerp(m.vz, stop ? 0 : tz * sp, dt * 5);
      m.hitWall = null; const px = m.x, pz = m.z; phys(m, solids, dt, -30);
      const moved = Math.hypot(m.x - px, m.z - pz) / dt; if (m.hitWall && !m.hitWall.wall && moved < sp * 0.5) m.stuck += dt; else m.stuck = Math.max(0, m.stuck - dt * 0.5); if (m.stuck > 1.6) m.stuck = 0.3;
      if (m.hitT <= 0 && m.stun <= 0) {
        if (m.hitWall && m.hitWall.wall) { const w = m.hitWall.ref; w.hp -= m.kind === 'yeti' ? 3 : 1; m.hitT = 0.8; fx.burst(w.s.x, 1, w.s.z, 0xffffff, 6, 3, 0.2, 0.4); }
        else if (m.kind === 'imp' && d < 15) { const a = Math.atan2(dx, dz), c = new T.Mesh(iceGeo, iceMat); c.position.set(m.x + Math.sin(a) * 0.6, 1.2, m.z + Math.cos(a) * 0.6); c.rotation.y = a; world.add(c); icicles.push({ m: c, vx: Math.sin(a) * 13, vz: Math.cos(a) * 13, t: 1.6 }); m.hitT = 2.2 + rand(0, 1); }
        else if (m.kind !== 'imp' && d < m.r + 1) { hurt(m.kind === 'yeti' ? 22 : 9); m.hitT = 1; B.vx += dx / d * 8; B.vz += dz / d * 8; } }
      const w = t * 9 + m.ph; m.g.position.set(m.x, m.y, m.z); m.g.rotation.y = angLerp(m.g.rotation.y, Math.atan2(dx, dz), dt * 6);
      if (m.kind === 'frost') { u.b.position.y = Math.abs(Math.sin(w)) * 0.4; u.b.scale.set(1 + Math.sin(w * 2) * 0.05, 1 - Math.sin(w * 2) * 0.05, 1); }
      else if (m.kind === 'yeti') { u.b.rotation.z = Math.sin(w * 0.5) * 0.08; u.arms[0].rotation.x = Math.sin(w * 0.5) * 0.5 - (m.hitT > 0.7 ? 1.5 : 0); u.arms[1].rotation.x = -Math.sin(w * 0.5) * 0.5; }
      else u.b.position.y = Math.sin(w * 0.5) * 0.12;
      for (const mt of u.mats) mt.emissive.setHex(m.flash > 0 ? 0x88aaff : 0x000000);
      m.shadow.position.set(m.x, 0.03, m.z); setHp(m.ring, m.hp / m.max, G.camera);
      if (m.hp <= 0) { fx.burst(m.x, 1, m.z, 0xffffff, 20, 6, 0.3, 0.8); fx.burst(m.x, 1, m.z, 0x9fe8ff, 8, 4, 0.2, 0.6); world.remove(m.g); world.remove(m.shadow); mons.splice(n, 1); kchain++; kchainT = 2.2; const base = m.kind === 'yeti' ? 50 : m.kind === 'imp' ? 20 : 10, kb = base + (kchain > 1 ? 5 * Math.min(6, kchain - 1) : 0); score += kb;
        G.fx.sfx(m.kind === 'yeti' ? 'boom' : 'coin'); if (m.kind === 'yeti') G.fx.shake(1.2); G.fx.pop('+' + kb, m.x, m.h + 1, m.z, '#ffd23f'); if (kchain > 1) G.fx.combo(kchain);
        const r = Math.random(); if (r < 0.1 || (m.kind === 'yeti' && r < 0.5)) { const kind = Math.random() < 0.6 ? 'cocoa' : 'mega', g2 = new T.Group(); g2.position.set(m.x, 0.6, m.z); world.add(g2);
          if (kind === 'cocoa') { const cup = new T.Mesh(new T.CylinderGeometry(0.3, 0.25, 0.5, 12), M.mat(0xe53950)); g2.add(cup); const top = new T.Mesh(new T.CylinderGeometry(0.27, 0.27, 0.05, 12), M.mat(0x6d3a1a)); top.position.y = 0.24; g2.add(top); const cr = new T.Mesh(new T.SphereGeometry(0.15, 8, 6), M.mat(0xffffff)); cr.position.y = 0.3; g2.add(cr); }
          else { const s = new T.Mesh(new T.SphereGeometry(0.45, 14, 10), M.mat(0xffffff, { e: 0x7fd8ff, ei: 0.6 })); g2.add(s); }
          pickups.push({ g: g2, x: m.x, z: m.z, kind, t: 12 }); } } }
    for (let i = walls.length - 1; i >= 0; i--) { const w = walls[i]; if (w.hp <= 0) { fx.burst(w.s.x, 0.8, w.s.z, 0xffffff, 18, 5, 0.3, 0.7); world.remove(w.g); solids.splice(solids.indexOf(w.s), 1); walls.splice(i, 1); } else w.g.scale.y = 0.55 + 0.45 * Math.min(1, w.hp / 6); }
    for (let i = pickups.length - 1; i >= 0; i--) { const p = pickups[i]; p.t -= dt; p.g.rotation.y += dt * 2; p.g.position.y = 0.6 + Math.sin(t * 3 + i) * 0.12;
      if (Math.hypot(p.x - B.x, p.z - B.z) < 1.3) { if (p.kind === 'cocoa') hp = Math.min(100, hp + 30); else megaT = 8; toast(`<small>${p.kind === 'cocoa' ? 'Hot cocoa +30' : 'Mega snowballs!'}</small>`, 800); G.fx.sfx('power'); G.fx.flash(p.kind === 'cocoa' ? '#ff9a7a' : '#7fd8ff', 0.2); world.remove(p.g); pickups.splice(i, 1); }
      else if (p.t <= 0) { world.remove(p.g); pickups.splice(i, 1); } }
    fx.update(dt);
    if (hp <= 0) { hp = 0; G.over(score, `Snowed under on wave ${wave}`); }
    cam.update(dt, B.x, B.y, B.z); G.sunFollow(B.x, B.z);
    hud(`<div class="k-row"><span class="k-pill">${phase === 'calm' ? 'Next wave ' + Math.ceil(phaseT) : 'Wave ' + wave + ' · ' + (mons.length + toSpawn) + ' left'}</span><span class="k-pill">Snow ${snow}</span>${megaT > 0 ? '<span class="k-pill" style="color:#7fd8ff">MEGA</span>' : ''}</div><div class="k-row">${bar(hp / 100, hp < 30 ? '#ff3b3b' : '#3fd65a', 150)}</div>`);
    if (K.btn.b2) K.btn.b2.innerHTML = 'WALL<small>' + snow + ' snow</small>';
    G.setScore(score);
    window.__g = { kill: () => { hp = 0; } };
    window.__dbg = { wave, mons: mons.length, hp: Math.round(hp), snow, balls: balls.length, walls: walls.length };
  },
});
