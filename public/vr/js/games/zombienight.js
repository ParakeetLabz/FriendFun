// Zombie Night — survive waves of voxel zombies in a small town with an auto-aim blaster.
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
const HALF = 34;
let G, cam, fx, hero, shadow, B, solids, zs, bullets, pickups, bars, world, gun, lamps;
let kc = 0, kcT = 0, ring5, hp, wave, phase, phaseT, toSpawn, spawnT, kills, score, scrap, fireT, rapidT, spreadT, dashT, dashCd, hurtT;
const bulGeo = new T.CylinderGeometry(0.08, 0.08, 0.7, 6).rotateX(Math.PI / 2), bulMat = new T.MeshBasicMaterial({ color: 0x7ff3ff });
function house(x, z, w, d, c, roofC, rot) {
  const g = new T.Group(); g.position.set(x, 0, z); world.add(g); const h = 3.4;
  bx(w, h, d, c, 0, h / 2, 0, g);
  const roof = new T.Mesh(new T.ConeGeometry(Math.hypot(w, d) / 2 + 0.4, 2.4, 4), M.mat(roofC, { flat: true })); roof.rotation.y = Math.PI / 4; roof.scale.set(1, 1, d / w); roof.position.y = h + 1.2; g.add(roof);
  bx(0.6, 1.4, 0.6, 0x7a4b3a, w * 0.25, h + 1.4, -d * 0.15, g);
  const face = rot || 0, fx_ = Math.sin(face), fz = Math.cos(face);
  const door = bx(1, 1.8, 0.1, 0x6d4422, fx_ * (d / 2 + 0.03) * (Math.abs(fz) < 0.5 ? 0 : 0) + 0, 0.9, 0, g);
  // windows on all four sides (glowing at night)
  for (let s = 0; s < 4; s++) { const a = s * Math.PI / 2, nx = Math.sin(a), nz = Math.cos(a), len = s % 2 ? d : w, off = s % 2 ? w / 2 : d / 2;
    for (const u of [-0.28, 0.28]) { const lit = Math.random() < 0.6; const win = bx(0.9, 0.9, 0.08, lit ? 0xffd77a : 0x2a3150, nx * (off + 0.03) + nz * u * len, 2.1, nz * (off + 0.03) - nx * u * len, g, lit ? { e: 0xffb84a, ei: 0.9 } : undefined); win.rotation.y = a; } }
  door.position.set(fx_ * (d / 2 + 0.04), 0.9, fz * (d / 2 + 0.04)); door.rotation.y = face; if (Math.abs(fx_) > 0.5) door.position.set(fx_ * (w / 2 + 0.04), 0.9, 0);
  solids.push(solid(x, h / 2, z, w, h, d, { house: true }));
}
function lamp(x, z) {
  const g = new T.Group(); g.position.set(x, 0, z); world.add(g);
  bx(0.22, 4.4, 0.22, 0x2a3040, 0, 2.2, 0, g); bx(0.9, 0.18, 0.22, 0x2a3040, 0.35, 4.35, 0, g);
  bx(0.5, 0.25, 0.5, 0xfff2c0, 0.7, 4.15, 0, g, { e: 0xffe08a, ei: 1.5 });
  const cone = new T.Mesh(new T.ConeGeometry(2, 4, 16, 1, true), new T.MeshBasicMaterial({ color: 0xffe08a, transparent: true, opacity: 0.07, blending: T.AdditiveBlending, depthWrite: false })); cone.position.set(0.7, 2.05, 0); g.add(cone);
  const pool = new T.Mesh(new T.CircleGeometry(2.2, 20), new T.MeshBasicMaterial({ color: 0xffd77a, transparent: true, opacity: 0.22, blending: T.AdditiveBlending, depthWrite: false })); pool.rotation.x = -Math.PI / 2; pool.position.set(0.7, 0.03, 0); g.add(pool);
  solids.push(solid(x, 2.2, z, 0.3, 4.4, 0.3));
}
function car(x, z, rot, c) {
  const g = new T.Group(); g.position.set(x, 0, z); g.rotation.y = rot; world.add(g);
  bx(1.9, 0.8, 3.8, c, 0, 0.75, 0, g); bx(1.7, 0.7, 2, M.shade(c, 0.9), 0, 1.45, -0.2, g); bx(1.72, 0.5, 1.8, 0x9ad0ff, 0, 1.45, -0.2, g, { r: 0.1, m: 0.3 });
  for (const sx of [-1, 1]) for (const sz of [-1.2, 1.2]) { const w = new T.Mesh(new T.CylinderGeometry(0.38, 0.38, 0.3, 12), M.mat(0x1a1d26)); w.rotation.z = Math.PI / 2; w.position.set(sx * 0.95, 0.38, sz); g.add(w); }
  for (const sx of [-0.6, 0.6]) bx(0.35, 0.2, 0.06, 0xfff2c0, sx, 0.85, 1.92, g, { e: 0xffffaa, ei: 0.7 });
  const sw = Math.abs(Math.sin(rot)) > 0.5; solids.push(solid(x, 0.9, z, sw ? 3.8 : 1.9, 1.8, sw ? 1.9 : 3.8));
}
function zombie(kind) {
  const g = new T.Group(), big = kind === 2, s = big ? 1.45 : kind === 1 ? 0.92 : 1;
  const skin = kind === 1 ? 0xa8c7a0 : big ? 0x6f8f5a : 0x7fb069, shirt = pick([0x6b5a7a, 0x8a5a3b, 0x4a6b8a, 0x7a3b3b]), pants = 0x3a3f55;
  const r = new T.Group(); r.scale.setScalar(s); g.add(r);
  const legs = [], arms = [];
  for (const sx of [-1, 1]) { const p = new T.Group(); p.position.set(sx * 0.22, 0.85, 0); r.add(p); bx(0.36, 0.85, 0.38, pants, 0, -0.42, 0, p); bx(0.38, 0.14, 0.46, 0x2a2a2a, 0, -0.8, 0.04, p); legs.push(p); }
  const body = bx(0.9, 0.95, 0.5, shirt, 0, 1.3, 0, r); body.material = body.material.clone(); body.rotation.x = 0.18;
  bx(0.3, 0.25, 0.06, M.shade(shirt, 0.6), 0.18, 1.1, 0.26, r); // torn patch
  for (const sx of [-1, 1]) { const p = new T.Group(); p.position.set(sx * 0.58, 1.65, 0.05); r.add(p); bx(0.28, 0.9, 0.3, skin, 0, -0.4, 0, p); p.rotation.x = -1.35 + sx * 0.12; arms.push(p); }
  const head = new T.Group(); head.position.set(0, 2.05, 0.12); r.add(head);
  const hm = bx(0.7, 0.66, 0.66, skin, 0, 0, 0, head); hm.material = hm.material.clone();
  for (const sx of [-1, 1]) { bx(0.2, 0.16, 0.05, 0x1a1a10, sx * 0.17, 0.06, 0.33, head); bx(0.09, 0.08, 0.04, 0xffe14a, sx * 0.17, 0.06, 0.36, head, { e: 0xffd400, ei: 1.6 }); }
  bx(0.34, 0.08, 0.05, 0x2a1010, 0, -0.17, 0.33, head); bx(0.25, 0.14, 0.12, M.shade(skin, 0.7), 0.2, 0.3, 0.1, head);
  head.rotation.z = rand(-0.2, 0.2);
  g.userData = { legs, arms, head, mats: [body.material, hm.material] }; return g;
}
function barricade(x, z, rot) {
  const g = new T.Group(); g.position.set(x, 0, z); g.rotation.y = rot; world.add(g);
  for (const sx of [-1, 1]) bx(0.25, 1.5, 0.25, 0x5a3a22, sx * 1.1, 0.75, 0, g);
  for (const y of [0.45, 0.95, 1.35]) { const p = bx(2.6, 0.28, 0.12, 0xb07a45, 0, y, 0.1, g); p.rotation.z = rand(-0.12, 0.12); }
  const sw = Math.abs(Math.sin(rot)) > 0.5, s = solid(x, 0.75, z, sw ? 0.5 : 2.6, 1.5, sw ? 2.6 : 0.5, { bar: true });
  const b = { g, s, hp: 8 }; s.ref = b; solids.push(s); bars.push(b); return b;
}
function pickup(x, z, kind) {
  const g = new T.Group(); g.position.set(x, 0.6, z); world.add(g);
  if (kind === 'med') { bx(0.7, 0.5, 0.5, 0xffffff, 0, 0, 0, g); bx(0.4, 0.12, 0.52, 0xe53950, 0, 0, 0, g); bx(0.12, 0.4, 0.52, 0xe53950, 0, 0, 0, g); }
  else if (kind === 'scrap') { bx(0.5, 0.18, 0.5, 0xb07a45, 0, 0, 0, g); bx(0.4, 0.18, 0.4, 0x9aa3b5, 0.05, 0.18, 0, g, { m: 0.6 }); }
  else { const c = kind === 'rapid' ? 0xffd23f : 0xff4f9a; const gm = M.gem(c); g.add(gm); }
  const ringM = new T.Mesh(new T.RingGeometry(0.5, 0.65, 20), new T.MeshBasicMaterial({ color: kind === 'med' ? 0x3fd65a : 0xffd23f, transparent: true, opacity: 0.6, side: T.DoubleSide })); ringM.rotation.x = -Math.PI / 2; ringM.position.y = -0.55; g.add(ringM);
  pickups.push({ g, x, z, kind, t: 14 });
}
function reset() {
  if (world) G.scene.remove(world); world = new T.Group(); G.scene.add(world);
  solids = [solid(0, -0.5, 0, 200, 1, 200, { floor: true })]; zs = []; bullets = []; pickups = []; bars = []; lamps = [];
  // walls around the town
  for (const [x, z, w, d] of [[HALF + 0.5, 0, 1, HALF * 2], [-HALF - 0.5, 0, 1, HALF * 2], [0, HALF + 0.5, HALF * 2, 1], [0, -HALF - 0.5, HALF * 2, 1]]) solids.push(solid(x, 1, z, w, 2, d, { edge: true }));
  const fence = M.fence(HALF * 2, { color: 0x6d5a4a }); for (let s = 0; s < 4; s++) { const f = fence.clone(); f.rotation.y = s * Math.PI / 2; f.position.set(Math.sin(s * Math.PI / 2) * HALF, 0, Math.cos(s * Math.PI / 2) * HALF); world.add(f); }
  const spots = [[-12, -12, 7, 6, 0], [-22, -10, 6, 7, Math.PI / 2], [12, -13, 8, 6, 0], [23, -9, 6, 6, -Math.PI / 2], [-13, 12, 7, 6, Math.PI], [-23, 22, 6, 6, Math.PI], [13, 12, 6, 7, Math.PI], [22, 21, 7, 6, Math.PI], [-24, -24, 6, 6, 0], [24, -24, 6, 6, 0]];
  const cols = [0xd9a066, 0xa0c4e8, 0xe8d3a0, 0xc08aa8, 0x9ad0b0, 0xe0e0e0], roofs = [0x8a3b3b, 0x3b4a8a, 0x5a3b2a, 0x3b6b4a];
  spots.forEach(([x, z, w, d, r], i) => house(x, z, w, d, cols[i % cols.length], roofs[i % roofs.length], r));
  for (const [x, z] of [[4.5, 8], [-4.5, -8], [4.5, -20], [-4.5, 20], [10, 4.5], [-10, -4.5], [22, 4.5], [-22, -4.5]]) lamp(x, z);
  car(5, 14, 0, 0xe53950); car(-5, -15, Math.PI, 0x3d7bff); car(16, -5, Math.PI / 2, 0xffd23f); car(-17, 5, -Math.PI / 2, 0x3fd65a);
  M.scatter(world, 'tree', 16, { area: [HALF - 2, HALF - 2], scale: 1.1, avoid: (x, z) => Math.abs(x) < 6 || Math.abs(z) < 6 || spots.some(([sx, sz, w, d]) => Math.abs(x - sx) < w / 2 + 2 && Math.abs(z - sz) < d / 2 + 2) });
  M.scatter(world, 'bush', 20, { area: [HALF - 1, HALF - 1], avoid: (x, z) => Math.abs(x) < 5 || Math.abs(z) < 5 || spots.some(([sx, sz, w, d]) => Math.abs(x - sx) < w / 2 + 1 && Math.abs(z - sz) < d / 2 + 1) });
}
function nearestZ(range) { let best = null, bd = range; for (const z of zs) { const d = Math.hypot(z.x - B.x, z.z - B.z); if (d < bd) { bd = d; best = z; } } return best; }
function fire(tg) {
  const a = Math.atan2(tg.x - B.x, tg.z - B.z), n = spreadT > 0 ? 3 : 1;
  for (let i = 0; i < n; i++) { const aa = a + (i - (n - 1) / 2) * 0.16, m = new T.Mesh(bulGeo, bulMat); m.position.set(B.x + Math.sin(aa) * 0.8, B.y + 1.25, B.z + Math.cos(aa) * 0.8); m.rotation.y = aa; world.add(m);
    bullets.push({ m, vx: Math.sin(aa) * 32, vz: Math.cos(aa) * 32, t: 0.7 }); }
  fx.burst(B.x + Math.sin(a) * 1, B.y + 1.25, B.z + Math.cos(a) * 1, 0xbffaff, 3, 2, 0.15, 0.12, 0);
}
function spawnZ() {
  const edges = [[0, -HALF + 2], [0, HALF - 2], [-HALF + 2, 0], [HALF - 2, 0], [rand(-30, 30), -HALF + 2], [rand(-30, 30), HALF - 2]];
  let p; for (let k = 0; k < 6; k++) { p = pick(edges); if (Math.hypot(p[0] - B.x, p[1] - B.z) > 16) break; }
  const r = Math.random(), kind = wave >= 3 && r < 0.15 ? 2 : wave >= 2 && r < 0.4 ? 1 : 0;
  const g = zombie(kind); world.add(g);
  const z = { g, kind, x: p[0] + rand(-2, 2), z: p[1] + rand(-2, 2), y: 0, vx: 0, vy: 0, vz: 0, r: kind === 2 ? 0.7 : 0.45, h: 2, hp: (kind === 2 ? 10 : kind === 1 ? 2 : 3) + Math.floor(wave / 3), spd: (kind === 1 ? 4.6 : kind === 2 ? 1.7 : 2.4) + Math.min(1, wave * 0.07), hitT: 0, flash: 0, side: Math.random() < 0.5 ? 1 : -1, stuck: 0, ph: rand(0, 6) };
  z.max = z.hp; z.shadow = blobShadow(z.r + 0.2, world); z.ring = hpRing(g, 1.2, kind === 2 ? 3.9 : 2.9); zs.push(z);
}
function hurt(d) { if (hurtT > 0) return; hp -= d; hurtT = 0.4; hurtFlash(); G.fx.sfx('hurt'); G.fx.shake(0.4); G.fx.buzz(40); }
function blast() { if (scrap < 3) { toast('<small>Need 3 scrap</small>', 700); G.fx.sfx('hurt'); return; } scrap -= 3; G.fx.sfx('boom'); G.fx.shake(0.8); G.fx.flash('#7ff3ff', 0.3); fx.burst(B.x, 0.8, B.z, 0x7ff3ff, 24, 9, 0.22, 0.6);
  ring5.visible = true; ring5.scale.setScalar(0.3); ring5.userData.t = 0.4; let n = 0;
  for (const z of zs) { const dx = z.x - B.x, dz = z.z - B.z, d = Math.hypot(dx, dz); if (d < 5) { z.hp -= 4; z.flash = 0.2; z.vx += dx / (d || 1) * 14; z.vz += dz / (d || 1) * 14; n++; } }
  if (n) G.fx.pop('SHOCK x' + n, B.x, 2.5, B.z, '#7ff3ff'); }
function buildBar() {
  if (scrap < 4) { toast('<small>Need 4 scrap</small>', 700); return; }
  const h = hero.rotation.y, x = B.x + Math.sin(h) * 2, z = B.z + Math.cos(h) * 2;
  const rot = Math.abs(Math.sin(h)) > Math.abs(Math.cos(h)) ? Math.PI / 2 : 0;
  if (solids.some(s => !s.edge && Math.abs(s.x - x) < s.hw + 1.3 && Math.abs(s.z - z) < s.hd + 1.3 && s.house)) { toast('<small>No room</small>', 600); return; }
  scrap -= 4; barricade(x, z, rot); G.fx.sfx('step'); fx.burst(x, 0.8, z, 0xb07a45, 10, 3, 0.2, 0.5);
}
game({
  id: 'zombienight', title: 'Zombie Night', sky: 0x1a2048, fog: [30, 90], fov: 60,
  howto: 'The zombies come at night! Your blaster aims and fires by itself — you just keep moving. Grab drops (med kits, rapid fire, triple shot, scrap) and spend scrap on wooden barricades.<br><b>Move:</b> joystick / WASD · <b>Barricade:</b> BUILD / E · <b>Dash:</b> DASH / Space / Shift · <b>Shock blast:</b> BLAST / Q (3 scrap — knocks back and hurts every zombie close by) · drag to look. Quick kills in a row build a combo bonus.',
  keys: '[WASD] move · auto-fire · [Space] / [Shift] dash · [E] barricade (4 scrap) · [Q] shock blast (3 scrap)',
  init(g) {
    G = g; kit(G, { buttons: [{ k: 'b3', t: 'BLAST', cls: 'alt' }, { k: 'b2', t: 'BUILD', cls: 'alt' }, { k: 'jump', t: 'DASH', cls: 'big' }], keys: { ShiftLeft: 'jump', ShiftRight: 'jump' } });
    G.scene.traverse(o => { if (o.isHemisphereLight) { o.intensity = 0.75; o.color.set(0x8fa0ff); o.groundColor.set(0x2a2440); } });
    G.sun.color.set(0xb8c6ff); G.sun.intensity = 1.1;
    skyDome(G, 0x070a1e, 0x2a2a5e, 0x1a1a3a);
    const moon = new T.Mesh(new T.SphereGeometry(6, 20, 14), new T.MeshBasicMaterial({ color: 0xfff6d8, fog: false })); moon.position.set(-80, 70, -120); G.scene.add(moon);
    const sg = new T.BufferGeometry(), sp = []; for (let i = 0; i < 300; i++) { const a = rand(0, TAU), e = rand(0.15, 1.4), r = 200; sp.push(Math.cos(a) * Math.cos(e) * r, Math.sin(e) * r, Math.sin(a) * Math.cos(e) * r); }
    sg.setAttribute('position', new T.Float32BufferAttribute(sp, 3)); G.scene.add(new T.Points(sg, new T.PointsMaterial({ color: 0xffffff, size: 1.4, fog: false })));
    M.ground(G.scene, 200, 200, 0x2f5a3a);
    const road = (x, z, w, d) => { const m = new T.Mesh(new T.PlaneGeometry(w, d), M.mat(0x2a2d38, { r: 0.9 })); m.rotation.x = -Math.PI / 2; m.position.set(x, 0.02, z); m.receiveShadow = true; G.scene.add(m); };
    road(0, 0, 7, HALF * 2); road(0, 0, HALF * 2, 7);
    for (let i = -HALF + 2; i < HALF; i += 4) { if (Math.abs(i) < 4) continue; const a = new T.Mesh(new T.PlaneGeometry(0.25, 1.8), M.mat(0xffd23f)); a.rotation.x = -Math.PI / 2; a.position.set(0, 0.03, i); G.scene.add(a); const b = a.clone(); b.rotation.z = Math.PI / 2; b.position.set(i, 0.03, 0); G.scene.add(b); }
    for (const s of [-1, 1]) { road(s * 4.4, 0, 1.6, HALF * 2); road(0, s * 4.4, HALF * 2, 1.6); }
    G.scene.children.slice(-4).forEach(m => m.material = M.mat(0x6b6f80));
    fx = makeFX(G.scene, 200);
    hero = makeHero({ torso: '#ff7a1a', lleg: '#2a3566', rleg: '#2a3566', head: '#ffd8a8', larm: '#ffd8a8', rarm: '#ffd8a8' }); G.scene.add(hero);
    const arm = hero.userData.rig.userData.limbs.rarm; gun = new T.Group(); gun.position.set(0, -2, 0.3); arm.add(gun);
    bx(0.6, 0.6, 1.6, 0x2a3040, 0, 0, 0.6, gun); bx(0.3, 0.3, 0.8, 0x21d4c4, 0, 0.1, 1.5, gun, { e: 0x21d4c4, ei: 0.8 }); bx(0.3, 0.7, 0.4, 0x1a1d26, 0, -0.5, 0.1, gun);
    shadow = blobShadow(0.55); G.scene.add(shadow);
    B = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, r: 0.4, h: 1.8 };
    cam = orbitCam(G, { dist: 15, pitch: 0.7, min: 4, max: 32, height: 1.4 }); cam.enabled = false;
    ring5 = new T.Mesh(new T.RingGeometry(4.2, 5, 40), new T.MeshBasicMaterial({ color: 0x7ff3ff, transparent: true, opacity: 0.7, side: T.DoubleSide, depthWrite: false })); ring5.rotation.x = -Math.PI / 2; ring5.visible = false; G.scene.add(ring5);
    reset();
    kon('b3', blast); kon('b2', buildBar); kon('jump', () => { if (dashCd <= 0) { dashT = 0.18; dashCd = 1.6; G.fx.sfx('dash'); fx.burst(B.x, B.y + 0.5, B.z, 0xbffaff, 8, 3, 0.2, 0.4); } });
    G.camera.position.set(22, 18, 26); G.camera.lookAt(0, 0, 0);
  },
  start() {
    reset(); hp = 100; wave = 0; phase = 'calm'; phaseT = 3; toSpawn = 0; spawnT = 0; kills = 0; score = 0; scrap = 4; fireT = 0; rapidT = 0; spreadT = 0; dashT = 0; dashCd = 0; hurtT = 0; kc = 0; kcT = 0;
    Object.assign(B, { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0 }); fx.clear(); cam.enabled = true; cam.snap(0, 0.7, 15); toast('Survive the night!', 1500);
  },
  idle(g, dt, t) { G.camera.position.set(Math.sin(t * 0.1) * 30, 20, Math.cos(t * 0.1) * 30); G.camera.lookAt(0, 0, 0); fx.update(dt); },
  update(g, dt, t) {
    fireT -= dt; rapidT -= dt; spreadT -= dt; dashCd -= dt; hurtT -= dt;
    if (phase === 'calm') { phaseT -= dt; if (phaseT <= 0) { wave++; phase = 'wave'; toSpawn = 5 + wave * 3; spawnT = 0; toast('Wave ' + wave, 1200); G.fx.sfx('power'); } }
    else { spawnT -= dt; if (toSpawn > 0 && spawnT <= 0 && zs.length < 28) { spawnZ(); toSpawn--; spawnT = Math.max(0.35, 1.3 - wave * 0.08); }
      if (toSpawn <= 0 && !zs.length) { phase = 'calm'; phaseT = 6; score += wave * 25; toast('Wave ' + wave + ' survived!<small>Next wave soon…</small>', 1800); G.fx.sfx('win'); } }
    // player
    const [ix, iz] = kinput(G), [mx, mz] = cam.move(ix, iz);
    let spd = 7; if (dashT > 0) { dashT -= dt; spd = 22; }
    const dl = Math.hypot(mx, mz), dashDir = dl > 0.1 ? [mx / dl, mz / dl] : [Math.sin(hero.rotation.y), Math.cos(hero.rotation.y)];
    if (dashT > 0) { B.vx = dashDir[0] * spd; B.vz = dashDir[1] * spd; } else { B.vx = lerp(B.vx, mx * spd, Math.min(1, dt * 12)); B.vz = lerp(B.vz, mz * spd, Math.min(1, dt * 12)); }
    phys(B, solids, dt, -30);
    const tg = nearestZ(15);
    if (tg && fireT <= 0) { fire(tg); fireT = rapidT > 0 ? 0.11 : 0.28; }
    const face = tg ? Math.atan2(tg.x - B.x, tg.z - B.z) : dl > 0.1 ? Math.atan2(mx, mz) : hero.rotation.y;
    hero.rotation.y = angLerp(hero.rotation.y, face, Math.min(1, dt * 14)); hero.position.set(B.x, B.y, B.z);
    heroAnim(hero, Math.hypot(B.vx, B.vz) > 1 ? 'walk' : 'idle', t, dt);
    const L = hero.userData.rig.userData.limbs; if (tg) { L.rarm.rotation.x = -Math.PI / 2 + (fireT > 0.2 ? -0.15 : 0); L.rarm.rotation.z = 0; }
    shadow.position.set(B.x, 0.03, B.z);
    // bullets
    for (let i = bullets.length - 1; i >= 0; i--) { const b = bullets[i]; b.t -= dt; b.m.position.x += b.vx * dt; b.m.position.z += b.vz * dt; const p = b.m.position;
      let dead = b.t <= 0;
      if (!dead) for (const s of solids) if ((s.house || s.edge) && Math.abs(p.x - s.x) < s.hw && Math.abs(p.z - s.z) < s.hd) { dead = true; fx.burst(p.x, p.y, p.z, 0x7ff3ff, 3, 2, 0.1, 0.25); break; }
      if (!dead) for (const z of zs) if (Math.hypot(p.x - z.x, p.z - z.z) < z.r + 0.35) { z.hp--; z.flash = 0.1; z.vx += b.vx * 0.06; z.vz += b.vz * 0.06; fx.burst(p.x, p.y, p.z, 0x7fb069, 4, 3, 0.15, 0.35); dead = true; break; }
      if (dead) { world.remove(b.m); bullets.splice(i, 1); } }
    // zombies
    for (let n = zs.length - 1; n >= 0; n--) {
      const z = zs[n]; z.hitT -= dt; z.flash -= dt;
      const dx = B.x - z.x, dz = B.z - z.z, d = Math.hypot(dx, dz) || 1; let tx = dx / d, tz = dz / d;
      if (z.stuck > 0.25) { const ox = tx; tx = tx * 0.3 - tz * z.side; tz = tz * 0.3 + ox * z.side; }
      for (const o of zs) if (o !== z) { const ex = z.x - o.x, ez = z.z - o.z, e = Math.hypot(ex, ez); if (e < z.r + o.r && e > 0.01) { tx += ex / e * 0.8; tz += ez / e * 0.8; } }
      const stop = d < z.r + 0.6; z.vx = lerp(z.vx, stop ? 0 : tx * z.spd, dt * 5); z.vz = lerp(z.vz, stop ? 0 : tz * z.spd, dt * 5);
      z.hitWall = null; const px = z.x, pz = z.z; phys(z, solids, dt, -30);
      const moved = Math.hypot(z.x - px, z.z - pz) / dt; if (z.hitWall && !z.hitWall.bar && moved < z.spd * 0.5) z.stuck += dt; else z.stuck = Math.max(0, z.stuck - dt * 0.5); if (z.stuck > 1.6) z.stuck = 0.3;
      if (z.hitT <= 0) { if (z.hitWall && z.hitWall.bar) { const b = z.hitWall.ref; b.hp -= z.kind === 2 ? 3 : 1; z.hitT = 0.8; fx.burst(b.s.x, 1, b.s.z, 0xb07a45, 5, 3, 0.18, 0.4); if (b.hp <= 0) { world.remove(b.g); solids.splice(solids.indexOf(b.s), 1); bars.splice(bars.indexOf(b), 1); fx.burst(b.s.x, 1, b.s.z, 0xb07a45, 14, 5, 0.25, 0.7); } }
        else if (d < z.r + 0.85) { hurt(z.kind === 2 ? 20 : 10); z.hitT = 0.9; } }
      const u = z.g.userData, w = t * z.spd * 2.4 + z.ph;
      u.legs[0].rotation.x = Math.sin(w) * 0.7; u.legs[1].rotation.x = -Math.sin(w) * 0.7; u.arms[0].rotation.x = -1.35 + Math.sin(w) * 0.15; u.arms[1].rotation.x = -1.25 - Math.sin(w) * 0.15; u.head.rotation.x = Math.sin(w * 0.5) * 0.15;
      z.g.position.set(z.x, Math.abs(Math.sin(w)) * 0.06, z.z); z.g.rotation.y = angLerp(z.g.rotation.y, Math.atan2(z.vx, z.vz), dt * 6);
      for (const m of u.mats) m.emissive.setHex(z.flash > 0 ? 0xffffff : 0x000000);
      z.shadow.position.set(z.x, 0.03, z.z); setHp(z.ring, z.hp / z.max, G.camera);
      if (z.hp <= 0) { fx.burst(z.x, 1.2, z.z, 0x7fb069, 14, 5, 0.25, 0.7); fx.burst(z.x, 1.2, z.z, 0x3a3f55, 6, 4, 0.2, 0.6); world.remove(z.g); world.remove(z.shadow); zs.splice(n, 1); kills++; score += z.kind === 2 ? 50 : 10; G.fx.sfx(z.kind === 2 ? 'boom' : 'hit');
        kc = kcT > 0 ? kc + 1 : 1; kcT = 1.2; if (kc >= 3) { score += kc * 5; G.fx.combo(kc); G.fx.pop('+' + kc * 5, z.x, 2.2, z.z, '#ffd23f'); }
        const r = Math.random(); if (r < 0.45) pickup(z.x, z.z, 'scrap'); else if (r < 0.55) pickup(z.x, z.z, 'med'); else if (r < 0.62) pickup(z.x, z.z, 'rapid'); else if (r < 0.68) pickup(z.x, z.z, 'spread'); }
    }
    for (let i = pickups.length - 1; i >= 0; i--) { const p = pickups[i]; p.t -= dt; p.g.rotation.y += dt * 2; p.g.position.y = 0.6 + Math.sin(t * 3 + i) * 0.12; p.g.visible = p.t > 3 || Math.sin(t * 20) > 0;
      if (Math.hypot(p.x - B.x, p.z - B.z) < 1.3) { if (p.kind === 'med') hp = Math.min(100, hp + 35); else if (p.kind === 'scrap') scrap += 2; else if (p.kind === 'rapid') rapidT = 8; else spreadT = 8;
        toast(`<small>${{ med: '+35 health', scrap: '+2 scrap', rapid: 'Rapid fire!', spread: 'Triple shot!' }[p.kind]}</small>`, 700); fx.burst(p.x, 0.8, p.z, 0xffd23f, 10, 3, 0.18, 0.5); G.fx.sfx(p.kind === 'scrap' ? 'coin' : 'power'); world.remove(p.g); pickups.splice(i, 1); }
      else if (p.t <= 0) { world.remove(p.g); pickups.splice(i, 1); } }
    kcT -= dt; if (ring5.visible) { ring5.userData.t -= dt; ring5.position.set(B.x, 0.1, B.z); ring5.scale.setScalar(1.2 - ring5.userData.t * 2); ring5.material.opacity = Math.max(0, ring5.userData.t * 1.8); if (ring5.userData.t <= 0) ring5.visible = false; }
    fx.update(dt);
    if (hp <= 0) { G.fx.sfx('lose'); hp = 0; heroAnim(hero, 'fall', t, dt); G.over(score, `Overrun on wave ${wave}`); }
    cam.update(dt, B.x, B.y, B.z); G.sunFollow(B.x, B.z);
    const pw = (rapidT > 0 ? '<span class="k-pill" style="color:#ffd23f">RAPID</span>' : '') + (spreadT > 0 ? '<span class="k-pill" style="color:#ff4f9a">TRIPLE</span>' : '');
    hud(`<div class="k-row"><span class="k-pill">${phase === 'calm' ? 'Next wave ' + Math.ceil(phaseT) : 'Wave ' + wave + ' · ' + (zs.length + toSpawn) + ' left'}</span><span class="k-pill">Scrap ${scrap}</span>${pw}</div><div class="k-row">${bar(hp / 100, hp < 30 ? '#ff3b3b' : '#3fd65a', 150)}</div>`);
    if (K.btn.b2) K.btn.b2.innerHTML = 'BUILD<small>' + scrap + '/4 scrap</small>'; if (K.btn.b3 && !K.btn.b3._s) { K.btn.b3._s = 1; K.btn.b3.innerHTML = 'BLAST<small>3 scrap</small>'; }
    G.setScore(score);
    window.__g = { kill: () => { hp = 0; } };
    window.__dbg = { wave, zs: zs.length, hp: Math.round(hp), kills, scrap, bullets: bullets.length };
  },
});
