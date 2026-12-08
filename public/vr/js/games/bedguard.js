// Bed Guard — protect your bed on a floating sky island from waves of void monsters.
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
.k-help{display:none!important}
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
const S = 1.2, R = 7.4;
let G, cam, fx, hero, shadow, B, solids, cells, wool, ores, mons, bed, kiosk, portals, shopEl, world, swordM, swordPivot;
let gold, woolN, swordLv, bedHp, hp, wave, phase, phaseT, toSpawn, spawnT, kills, atkT, swingT, deadT, jumpBuf, coyote, score;
const SWORDS = [{ n: 'Wood', c: 0xb07a45, d: 1 }, { n: 'Iron', c: 0xd9dee8, d: 2, cost: 15 }, { n: 'Gold', c: 0xffcc33, d: 3, cost: 35 }, { n: 'Crystal', c: 0x7ff3ff, d: 5, cost: 70 }];
const key = (i, j) => i + ',' + j;
const onIsland = (i, j) => Math.hypot(i, j) <= R;
function gloomling(big) {
  const g = new T.Group(), c = big ? 0x6a4a8a : 0x9b4dff, s = big ? 1.7 : 1;
  const body = bx(1 * s, 0.8 * s, 1.1 * s, c, 0, 0.62 * s, 0, g); body.material = body.material.clone();
  bx(0.9 * s, 0.25 * s, 0.9 * s, M.shade(c, 0.6), 0, 1.08 * s, -0.05 * s, g);
  eyes(g, 0.75 * s, 0.56 * s, s, big ? 0xff5a2a : 0x7dff4a, 0.24);
  bx(0.5 * s, 0.1 * s, 0.05 * s, 0x1a0a22, 0, 0.45 * s, 0.56 * s, g);
  for (const sx of [-1, 1]) { const h = new T.Mesh(new T.ConeGeometry(0.12 * s, 0.4 * s, 6), M.mat(0xf2e6c8)); h.position.set(sx * 0.32 * s, 1.3 * s, 0.25 * s); h.rotation.z = -sx * 0.4; g.add(h);
    for (const z of [-0.3, 0.3]) bx(0.18 * s, 0.3 * s, 0.18 * s, M.shade(c, 0.5), sx * 0.45 * s, 0.15 * s, z * s, g); }
  if (big) for (const sx of [-1, 1]) bx(0.4 * s, 0.9 * s, 0.4 * s, M.shade(c, 0.8), sx * 0.7 * s, 0.7 * s, 0.1 * s, g);
  g.userData.body = body; return g;
}
function batwing() {
  const g = new T.Group(), body = new T.Mesh(new T.SphereGeometry(0.42, 14, 10), M.mat(0x3b2a55).clone()); g.add(body);
  eyes(g, 0.08, 0.38, 0.9, 0xffd23f, 0.2);
  const wings = [];
  for (const sx of [-1, 1]) { const p = new T.Group(); p.position.x = sx * 0.3; g.add(p); const w = bx(0.9, 0.06, 0.55, 0x5a3f80, sx * 0.45, 0, 0, p); wings.push(p);
    const ear = new T.Mesh(new T.ConeGeometry(0.1, 0.28, 4), M.mat(0x3b2a55)); ear.position.set(sx * 0.18, 0.42, 0); g.add(ear); }
  g.userData.body = body; g.userData.wings = wings; return g;
}
function buildBed() {
  const g = new T.Group(); world.add(g);
  bx(1.4, 0.35, 2.4, 0x8a5a2b, 0, 0.35, 0, g); for (const z of [-1.1, 1.1]) bx(1.5, 0.9, 0.18, 0x6d4422, 0, 0.55, z, g);
  bx(1.25, 0.25, 2.1, 0xf4f1ea, 0, 0.63, 0, g); bx(1.3, 0.12, 1.35, 0xe53950, 0, 0.78, 0.35, g); bx(1.32, 0.1, 0.18, 0xffffff, 0, 0.8, -0.3, g);
  bx(0.9, 0.22, 0.45, 0xffffff, 0, 0.86, -0.75, g);
  g.position.set(0, 0, 0); return g;
}
function buildKiosk(x, z) {
  const g = new T.Group(); g.position.set(x, 0, z); world.add(g);
  bx(2.2, 1.1, 1.1, 0x8a5a2b, 0, 0.55, 0, g); bx(2.3, 0.12, 1.2, 0xd9b38c, 0, 1.15, 0, g);
  for (const sx of [-1, 1]) bx(0.14, 2.2, 0.14, 0x6d4422, sx * 1.05, 1.1, -0.45, g);
  for (let i = 0; i < 6; i++) bx(0.4, 0.16, 1.3, i % 2 ? 0xffffff : 0x2ec4b6, -1.0 + i * 0.4, 2.3, -0.1, g).rotation.x = 0.25;
  const gem = M.gem(0xffd23f); gem.position.set(0, 3.1, -0.3); g.add(gem); g.userData.gem = gem;
  const w = bx(0.5, 0.5, 0.5, 0xf5f5f5, -0.55, 1.45, 0, g); const s2 = bx(0.2, 0.7, 0.08, 0xd9dee8, 0.5, 1.6, 0, g);
  solids.push(solid(x, 0.6, z, 2.2, 1.2, 1.1, { kiosk: true })); return g;
}
function oreNode(i, j, kind) {
  const g = new T.Group(), x = i * S, z = j * S; g.position.set(x, 0, z); world.add(g);
  const base = M.rock({ color: 0x77808f, r: 0.75 }); g.add(base);
  const c = kind ? 0xffcc33 : 0xcfd6e2;
  for (let k = 0; k < 4; k++) { const cr = new T.Mesh(new T.OctahedronGeometry(0.28, 0), M.mat(c, { m: 0.6, r: 0.2, e: c, ei: 0.25, flat: true })); cr.position.set(rand(-0.4, 0.4), 0.6 + rand(0, 0.3), rand(-0.4, 0.4)); cr.scale.y = 1.6; cr.rotation.set(rand(-0.4, 0.4), rand(0, 3), rand(-0.4, 0.4)); g.add(cr); }
  const o = { g, x, z, i, j, kind, hp: 3, t: 0, s: solid(x, 0.45, z, 1.1, 0.9, 1.1, { ore: true }) }; solids.push(o.s); cells.add(key(i, j)); return o;
}
function placeWool(i, j) {
  const lv = wool.filter(w => w.i === i && w.j === j).length; if (lv >= 2) return false;
  const x = i * S, z = j * S, y = S / 2 + lv * S, c = pick([0xffffff, 0xf2f2f2, 0xe8e8ff]);
  const m = new T.Mesh(M.rbox(S, S, S, 0.22, 3), M.mat(c, { r: 1 }).clone()); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; world.add(m);
  for (let k = 0; k < 3; k++) { const p = new T.Mesh(M.rbox(0.35, 0.35, 0.06, 0.08), M.mat(0xdedbe8)); p.position.set(rand(-0.35, 0.35), rand(-0.35, 0.35), S / 2 + 0.01); m.add(p); }
  const w = { i, j, m, hp: 4, s: solid(x, y, z, S, S, S, { wool: true }) }; w.s.ref = w; solids.push(w.s); wool.push(w); return true;
}
function breakWool(w) { world.remove(w.m); solids.splice(solids.indexOf(w.s), 1); wool.splice(wool.indexOf(w), 1); fx.burst(w.m.position.x, w.m.position.y, w.m.position.z, 0xffffff, 12, 4, 0.3, 0.7); }
function reset() {
  if (world) G.scene.remove(world); world = new T.Group(); G.scene.add(world);
  solids = []; cells = new Set(); wool = []; ores = []; mons = []; portals = [];
  // island ground (instanced)
  const pts = []; for (let i = -8; i <= 8; i++) for (let j = -8; j <= 8; j++) if (onIsland(i, j)) pts.push([i, j]);
  const grass = new T.InstancedMesh(M.rbox(S, 0.36, S, 0.08), M.mat(0x5cc85a), pts.length), dirt = new T.InstancedMesh(M.rbox(S * 0.98, 1, S * 0.98, 0.06), M.mat(0x8a5a3b), pts.length);
  const m4 = new T.Matrix4(), col = new T.Color();
  pts.forEach(([i, j], n) => { m4.makeTranslation(i * S, -0.18, j * S); grass.setMatrixAt(n, m4); col.set(0x5cc85a).multiplyScalar(0.9 + ((i * 7 + j * 13) % 5) * 0.04); grass.setColorAt(n, col);
    const edge = Math.hypot(i, j) > R - 1.5, depth = edge ? 1 : 1 + (R - Math.hypot(i, j)) * 0.5; m4.makeScale(1, depth, 1).setPosition(i * S, -0.36 - depth / 2, j * S); dirt.setMatrixAt(n, m4); });
  grass.receiveShadow = dirt.receiveShadow = true; world.add(grass, dirt);
  for (let j = -8; j <= 8; j++) { const row = pts.filter(p => p[1] === j); if (!row.length) continue; const a = row[0][0], b = row[row.length - 1][0]; solids.push(solid((a + b) / 2 * S, -0.5, j * S, (b - a + 1) * S, 1, S, { floor: true })); }
  // bed, kiosk, ores
  bed = buildBed(); solids.push(solid(0, 0.45, 0, 1.5, 0.9, 2.5, { bed: true })); for (const j of [-1, 0, 1]) cells.add(key(0, j));
  kiosk = buildKiosk(-3 * S, -3.6 * S); for (const i of [-4, -3, -2]) for (const j of [-4, -3]) cells.add(key(i, j));
  [[4, -4, 0], [-5, 2, 0], [3, 5, 1], [6, 1, 1]].forEach(([i, j, k]) => ores.push(oreNode(i, j, k)));
  for (const [i, j] of [[-6, -3], [5, -5], [-3, 6], [1, -7], [-7, 1]]) { if (!onIsland(i, j)) continue; const t = M.tree({ color: pick([0x3fae4f, 0x4cbb5a, 0x2f9a48]) }); t.position.set(i * S, 0, j * S); world.add(t); solids.push(solid(i * S, 1.2, j * S, 0.6, 2.4, 0.6)); cells.add(key(i, j)); }
  for (const [i, j] of [[2, -2], [-2, 3], [4, 3], [-4, -1]]) { const f = M.flower({ color: pick([0xff6fae, 0xffd23f, 0x7fb7ff]) }); f.position.set(i * S + 0.3, 0, j * S); world.add(f); }
  // portals at the edge
  for (const a of [Math.PI * 0.5, -Math.PI * 0.5, 0, Math.PI]) { const p = new T.Group(), r = (R - 0.6) * S; p.position.set(Math.cos(a) * r, 0, Math.sin(a) * r); p.rotation.y = -a + Math.PI / 2; world.add(p);
    const ringM = new T.Mesh(new T.TorusGeometry(1.1, 0.16, 8, 24), M.mat(0x3a1d5e, { e: 0x9b4dff, ei: 0.8 })); ringM.position.y = 1.3; p.add(ringM);
    const disc = new T.Mesh(new T.CircleGeometry(1, 24), new T.MeshBasicMaterial({ color: 0x9b4dff, transparent: true, opacity: 0.55, side: T.DoubleSide })); disc.position.y = 1.3; p.add(disc);
    portals.push({ g: p, x: p.position.x, z: p.position.z, disc }); }
  cam.colliders = [];
}
function shopUI() {
  const near = Math.hypot(B.x - kiosk.position.x, B.z - kiosk.position.z) < 3.4 && hp > 0;
  shopEl.style.display = near ? 'flex' : 'none'; if (!near) return;
  const sw = SWORDS[swordLv + 1];
  const html = `<button data-b="w">Wool x4<small>8 gold</small></button><button data-b="s">${sw ? sw.n + ' sword<small>' + sw.cost + ' gold</small>' : 'Sword<small>max</small>'}</button><button data-b="h">Fix bed<small>12 gold</small></button>`;
  if (shopEl.dataset.h !== html) { shopEl.innerHTML = html; shopEl.dataset.h = html; }
}
function buy(k) {
  if (G.state !== 'play' || shopEl.style.display === 'none') return;
  if (k === 'w' && gold >= 8) { gold -= 8; woolN += 4; toast('+4 wool', 700); G.fx.sfx('select'); }
  else if (k === 's' && SWORDS[swordLv + 1] && gold >= SWORDS[swordLv + 1].cost) { gold -= SWORDS[swordLv + 1].cost; swordLv++; swordM.material = M.mat(SWORDS[swordLv].c, { m: 0.6, r: 0.25, e: SWORDS[swordLv].c, ei: swordLv === 3 ? 0.5 : 0.05 }); toast(SWORDS[swordLv].n + ' sword!', 900); G.fx.sfx('power'); G.fx.flash('#ffd23f', 0.2); }
  else if (k === 'h' && gold >= 12 && bedHp < 100) { gold -= 12; bedHp = Math.min(100, bedHp + 30); fx.burst(0, 1, 0, 0x3fd65a, 14, 3, 0.2, 0.8); G.fx.sfx('power'); }
  else { toast('<small>Not enough gold</small>', 600); G.fx.sfx('hurt'); }
}
let dashCd = 0, kstreak = 0, kstreakT = 0, flyC = [];
function coinFly(x, y, z) { const c = M.coin(); c.scale.setScalar(0.7); c.position.set(x, y + 1, z); G.scene.add(c); flyC.push({ c, t: 0 }); }
function dash() { if (dashCd > 0 || hp <= 0) return; dashCd = 1.2; const h = hero.rotation.y; B.vx += Math.sin(h) * 16; B.vz += Math.cos(h) * 16; G.fx.sfx('dash'); fx.burst(B.x, B.y + 0.5, B.z, 0xe8f3ff, 8, 3, 0.15, 0.35); }
function skipWait() { if (phase !== 'build' || G.state !== 'play') return; const b = Math.ceil(phaseT); gold += b; phaseT = 0.01; G.fx.sfx('power'); G.fx.toast('Early start! +' + b + ' gold'); }
function swing() {
  if (atkT > 0 || hp <= 0) return; atkT = 0.36; swingT = 0.25;
  const h = hero.rotation.y, fxv = Math.sin(h), fzv = Math.cos(h), dmg = SWORDS[swordLv].d;
  let hit = false;
  for (const m of mons) { const dx = m.x - B.x, dz = m.z - B.z, d = Math.hypot(dx, dz); if (d > 2.6 || (dx * fxv + dz * fzv) / (d || 1) < 0.25 || Math.abs((m.y || 0) - B.y) > 2.6) continue;
    m.hp -= dmg; m.flash = 0.15; m.vx += dx / (d || 1) * 7; m.vz += dz / (d || 1) * 7; fx.burst(m.x, (m.y || 0) + 0.8, m.z, 0xffffff, 6, 3, 0.18, 0.35); hit = true; }
  if (hit) { G.fx.sfx('hit'); G.fx.shake(0.25); } else G.fx.sfx('tap');
  for (const o of ores) { if (o.t > 0) continue; const dx = o.x - B.x, dz = o.z - B.z, d = Math.hypot(dx, dz); if (d > 2.2 || (dx * fxv + dz * fzv) / (d || 1) < 0.2) continue;
    o.hp--; fx.burst(o.x, 0.8, o.z, o.kind ? 0xffcc33 : 0xcfd6e2, 6, 3, 0.15, 0.4); o.g.scale.setScalar(0.85);
    if (o.hp <= 0) { const v = o.kind ? 6 : 3; gold += v; o.t = 6; o.g.visible = false; o.s.on = false; fx.burst(o.x, 0.8, o.z, 0xffd23f, 14, 5, 0.2, 0.7); toast(`<small>+${v} gold</small>`, 500); G.fx.sfx('coin'); G.fx.pop('+' + v + ' gold', o.x, 2, o.z, '#ffd23f'); coinFly(o.x, 0.5, o.z); } }
  if (!hit) fx.burst(B.x + fxv * 1.5, B.y + 1, B.z + fzv * 1.5, 0xe8f3ff, 3, 1.5, 0.12, 0.2, 0);
}
function build() {
  if (woolN <= 0 || hp <= 0) { toast('<small>Buy wool at the shop</small>', 700); return; }
  const h = hero.rotation.y, i = Math.round((B.x + Math.sin(h) * 1.5) / S), j = Math.round((B.z + Math.cos(h) * 1.5) / S);
  if (!onIsland(i, j) || cells.has(key(i, j)) || ores.some(o => o.i === i && o.j === j)) return;
  if (Math.abs(i * S - B.x) < S / 2 + 0.4 && Math.abs(j * S - B.z) < S / 2 + 0.4) return;
  if (mons.some(m => !m.fly && Math.abs(i * S - m.x) < S / 2 + m.r && Math.abs(j * S - m.z) < S / 2 + m.r)) return;
  if (placeWool(i, j)) { woolN--; G.fx.sfx('step'); fx.burst(i * S, 0.6, j * S, 0xffffff, 6, 2, 0.15, 0.4); }
}
function spawn() {
  const p = pick(portals), r = Math.random(), kind = wave >= 4 && r < 0.18 ? 'brute' : wave >= 2 && r < 0.42 ? 'bat' : 'gloom';
  const g = kind === 'bat' ? batwing() : gloomling(kind === 'brute'); world.add(g);
  const m = { g, kind, x: p.x * 0.92, z: p.z * 0.92, y: kind === 'bat' ? 2.4 : 0.1, vx: 0, vy: 0, vz: 0, r: kind === 'brute' ? 0.8 : 0.45, h: kind === 'brute' ? 2 : 1.1,
    hp: (kind === 'brute' ? 9 : kind === 'bat' ? 1 : 3) + Math.floor(wave / 4), spd: kind === 'bat' ? 3.6 : kind === 'brute' ? 1.6 : 2.3 + Math.min(1, wave * 0.08), fly: kind === 'bat', hitT: 0, flash: 0, shadow: blobShadow(kind === 'brute' ? 1 : 0.5, world) };
  m.ring = hpRing(g, kind === 'brute' ? 2 : 1.1, kind === 'brute' ? 3.6 : 1.9); m.max = m.hp; mons.push(m);
  fx.burst(m.x, 1.3, m.z, 0x9b4dff, 10, 3, 0.2, 0.6);
}
function hurtPlayer(d) { if (hp <= 0) return; hp -= d; hurtFlash(); G.fx.sfx('hurt'); G.fx.shake(0.6); G.fx.buzz(60); if (hp <= 0) { hp = 0; deadT = 3; fx.burst(B.x, B.y + 1, B.z, 0xff4f9a, 16, 5, 0.25, 0.8); hero.visible = false; toast('Knocked out!<small>Respawning at your bed…</small>', 2000); } }
game({
  id: 'bedguard', title: 'Bed Guard', sky: 0x87c8ff, fog: [45, 120], fov: 60,
  keys: '[WASD] move · [Mouse] look · [F] / [Click] swing · [E] build · [Space] jump · [Shift] dash · [Q] start wave early · [1] [2] [3] shop',
  howto: 'Shift dashes. During the break, press Q (or EARLY) to start the next wave now for bonus gold. Kill monsters fast for a streak bonus.<br>Void monsters want to break your bed! Swing at the crystal rocks for gold, buy wool walls and better swords at the shop stall, and survive every wave. If the bed breaks, it\'s over.<br><b>Move:</b> joystick / WASD · <b>Swing:</b> SWING / F or click · <b>Build wool:</b> BUILD / E · <b>Jump:</b> Space · shop: 1 2 3',
  init(g) {
    G = g; kit(G, { buttons: [{ k: 'b3', t: 'EARLY', cls: 'alt' }, { k: 'b2', t: 'BUILD', cls: 'alt' }, { k: 'jump', t: 'JUMP' }, { k: 'atk', t: 'SWING', cls: 'big' }], tapAtk: true, keys: { Digit1: 'buy1', Digit2: 'buy2', Digit3: 'buy3' }, help: 'WASD move · F / click swing · E build wool · Space jump · Shift dash · Q early wave · 1-3 shop',
      css: `.k-shop{position:fixed;left:50%;transform:translateX(-50%);bottom:calc(178px + env(safe-area-inset-bottom));z-index:6;gap:8px}.k-shop button{background:rgba(20,27,51,.9);border:2px solid #ffd23f;color:#fff;border-radius:12px;padding:8px 10px;font:900 13px system-ui;min-width:86px}.k-shop small{display:block;color:#ffd23f;font-size:11px}@media (hover:hover) and (pointer:fine){.k-shop{bottom:46px}}` });
    shopEl = el('div', 'k-shop'); shopEl.style.display = 'none';
    shopEl.addEventListener('pointerdown', e => { const b = e.target.closest('button'); if (b) { e.preventDefault(); e.stopPropagation(); buy(b.dataset.b); } });
    kon('buy1', () => buy('w')); kon('buy2', () => buy('s')); kon('buy3', () => buy('h'));
    skyDome(G, 0x4a8fe8, 0xbfe6ff, 0xe9f6ff);
    cloudDeck(G, 14, 80, -30, -8, 4, 8); cloudDeck(G, 8, 90, 18, 34, 3, 6);
    for (let i = 0; i < 6; i++) { const isl = new T.Group(), a = i / 6 * TAU + 0.3, r = rand(26, 40); isl.position.set(Math.cos(a) * r, rand(-6, 6), Math.sin(a) * r); G.scene.add(isl);
      const rk = new T.Mesh(new T.ConeGeometry(2.6, 5, 6), M.mat(0x8a5a3b, { flat: true })); rk.rotation.x = Math.PI; rk.position.y = -2.5; isl.add(rk);
      isl.add(new T.Mesh(new T.CylinderGeometry(2.6, 2.6, 0.5, 6), M.mat(0x5cc85a, { flat: true }))); if (i % 2) { const t = M.tree(); t.position.y = 0.25; isl.add(t); } }
    fx = makeFX(G.scene, 180);
    hero = makeHero({ torso: '#e53950', lleg: '#2a3566', rleg: '#2a3566' }); G.scene.add(hero);
    const arm = hero.userData.rig.userData.limbs.rarm; swordPivot = new T.Group(); swordPivot.position.set(0, -1.9, 0.2); arm.add(swordPivot);
    swordM = new T.Mesh(M.rbox(0.35, 3.2, 0.12, 0.05), M.mat(SWORDS[0].c)); swordM.position.set(0, 0, 1.6); swordM.rotation.x = Math.PI / 2; swordPivot.add(swordM);
    const guard = bx(1.1, 0.25, 0.3, 0x5a3a22, 0, 0, 0, swordPivot); guard.position.z = 0;
    shadow = blobShadow(0.55); G.scene.add(shadow);
    B = { x: 0, y: 0, z: 3, vx: 0, vy: 0, vz: 0, r: 0.4, h: 1.8 };
    cam = orbitCam(G, { dist: 14, pitch: 0.62, min: 3, max: 32, height: 1.4 }); cam.enabled = false;
    reset();
    kon('jump', () => { jumpBuf = 0.15; }); kon('atk', swing); kon('b2', build); kon('b3', skipWait); G.onPress(k => { if (k === 'dash') dash(); });
    G.camera.position.set(16, 14, 18); G.camera.lookAt(0, 0, 0);
  },
  start() {
    reset(); dashCd = 0; kstreak = 0; flyC.forEach(f => G.scene.remove(f.c)); flyC = []; gold = 6; woolN = 4; swordLv = 0; bedHp = 100; hp = 100; wave = 0; phase = 'build'; phaseT = 10; toSpawn = 0; spawnT = 0; kills = 0; atkT = 0; swingT = 0; deadT = 0; jumpBuf = 0; coyote = 0; score = 0;
    swordM.material = M.mat(SWORDS[0].c); hero.visible = true;
    Object.assign(B, { x: 0, y: 0.05, z: 3, vx: 0, vy: 0, vz: 0 }); fx.clear(); cam.enabled = true; cam.snap(0, 0.62, 14);
    toast('Guard your bed!<small>Mine rocks · buy wool · build walls</small>', 2200);
  },
  idle(g, dt, t) { G.camera.position.set(Math.sin(t * 0.15) * 20, 13, Math.cos(t * 0.15) * 20); G.camera.lookAt(0, 0, 0); fx.update(dt); },
  update(g, dt, t) {
    atkT -= dt; swingT -= dt; jumpBuf -= dt; dashCd -= dt; kstreakT -= dt; if (kstreakT <= 0) kstreak = 0;
    for (let i = flyC.length - 1; i >= 0; i--) { const f = flyC[i]; f.t += dt; f.c.rotation.y += dt * 10; const k = Math.min(1, dt * 6); f.c.position.x += (B.x - f.c.position.x) * k; f.c.position.y += (B.y + 1.5 + Math.sin(f.t * 8) * 0.3 - f.c.position.y) * k; f.c.position.z += (B.z - f.c.position.z) * k; if (f.t > 0.6) { G.scene.remove(f.c); flyC.splice(i, 1); } }
    if (K.btn.b3) K.btn.b3.style.display = phase === 'build' ? '' : 'none';
    // waves
    if (phase === 'build') { phaseT -= dt; if (phaseT <= 0) { wave++; phase = 'fight'; toSpawn = 3 + wave * 2; spawnT = 0.5; toast('Wave ' + wave + '!', 1200); G.fx.sfx('power'); G.fx.shake(0.4); } }
    else { spawnT -= dt; if (toSpawn > 0 && spawnT <= 0) { spawn(); toSpawn--; spawnT = Math.max(0.5, 1.8 - wave * 0.1); }
      if (toSpawn <= 0 && !mons.length) { phase = 'build'; phaseT = 10; score += wave * 50; gold += 4 + wave; toast('Wave ' + wave + ' cleared!<small>+' + (4 + wave) + ' gold</small>', 1600); G.fx.sfx('combo'); G.fx.flash('#3fd65a', 0.2); } }
    // player
    if (hp > 0) {
      const [ix, iz] = kinput(G), [mx, mz] = cam.move(ix, iz), acc = B.ground ? 1 : 0.6;
      B.vx = lerp(B.vx, mx * 7, Math.min(1, dt * 14 * acc)); B.vz = lerp(B.vz, mz * 7, Math.min(1, dt * 14 * acc));
      coyote = B.ground ? 0.12 : coyote - dt;
      if (jumpBuf > 0 && coyote > 0) { B.vy = 11; jumpBuf = 0; coyote = 0; B.ground = false; }
      B.hitWall = null; phys(B, solids, dt, -32);
      if (B.y < -14) { hurtPlayer(999); }
      if (Math.hypot(mx, mz) > 0.1) hero.rotation.y = angLerp(hero.rotation.y, Math.atan2(mx, mz), Math.min(1, dt * 14));
      hp = Math.min(100, hp + dt * 2);
    } else { deadT -= dt; if (deadT <= 0) { hp = 100; hero.visible = true; Object.assign(B, { x: 0, y: 1.2, z: 2.2, vx: 0, vy: 0, vz: 0 }); } }
    hero.position.set(B.x, B.y, B.z);
    heroAnim(hero, !B.ground ? 'jump' : Math.hypot(B.vx, B.vz) > 1 ? 'walk' : 'idle', t, dt);
    const L = hero.userData.rig.userData.limbs; if (swingT > 0) { const k = 1 - swingT / 0.25; L.rarm.rotation.x = -2.6 + k * 2.9; L.rarm.rotation.z = -0.5 + k * 0.7; } else if (B.ground) { L.rarm.rotation.x = -0.5; }
    shadow.position.set(B.x, 0.02, B.z); shadow.visible = hero.visible && B.y > -1;
    // ores regrow
    for (const o of ores) { o.g.scale.setScalar(lerp(o.g.scale.x, 1, dt * 8)); if (o.t > 0) { o.t -= dt; if (o.t <= 0) { o.hp = 3; o.g.visible = true; o.s.on = true; o.g.scale.setScalar(0.2); } } }
    // monsters
    for (let n = mons.length - 1; n >= 0; n--) {
      const m = mons[n]; m.hitT -= dt; m.flash -= dt;
      const dx = -m.x, dz = -m.z, d = Math.hypot(dx, dz) || 1, pd = Math.hypot(B.x - m.x, B.z - m.z);
      let tx = dx / d, tz = dz / d;
      const chase = hp > 0 && pd < 3.2 && m.kind !== 'bat';
      if (chase) { tx = (B.x - m.x) / pd; tz = (B.z - m.z) / pd; }
      const nearBed = Math.abs(m.x) < 0.75 + m.r + 0.35 && Math.abs(m.z) < 1.25 + m.r + 0.35;
      if (m.fly) { m.y = lerp(m.y, nearBed ? 1.2 : 2.4, dt * 2); m.vx = lerp(m.vx, tx * m.spd, dt * 3); m.vz = lerp(m.vz, tz * m.spd, dt * 3); if (!nearBed) { m.x += m.vx * dt; m.z += m.vz * dt; } }
      else { const stop = nearBed || (chase && pd < 1.1); m.vx = lerp(m.vx, stop ? 0 : tx * m.spd, dt * 6); m.vz = lerp(m.vz, stop ? 0 : tz * m.spd, dt * 6); m.hitWall = null; phys(m, solids, dt, -30); if (m.y < -14) m.hp = 0; }
      if (m.hitT <= 0) {
        if (nearBed) { bedHp -= m.kind === 'brute' ? 9 : m.kind === 'bat' ? 3 : 5; m.hitT = 1.1; fx.burst(0, 0.9, 0, 0xe53950, 6, 3, 0.18, 0.5); bed.position.y = 0.1; G.fx.sfx('hurt'); G.fx.flash('#e53950', 0.18); }
        else if (m.hitWall && m.hitWall.wool) { const w = m.hitWall.ref; w.hp -= m.kind === 'brute' ? 3 : 1; m.hitT = 0.9; fx.burst(w.m.position.x, w.m.position.y, w.m.position.z, 0xffffff, 4, 2, 0.15, 0.4); w.m.scale.setScalar(0.9); if (w.hp <= 0) breakWool(w); }
        else if (hp > 0 && pd < m.r + 0.9 && Math.abs(B.y - m.y) < 1.8) { hurtPlayer(m.kind === 'brute' ? 18 : 8); m.hitT = 1; B.vx += (B.x - m.x) / pd * 6; B.vz += (B.z - m.z) / pd * 6; }
      }
      const head = Math.atan2(chase ? B.x - m.x : tx, chase ? B.z - m.z : tz);
      m.g.position.set(m.x, m.y + (m.fly ? Math.sin(t * 6 + n) * 0.2 : Math.abs(Math.sin(t * 9 + n)) * 0.12), m.z); m.g.rotation.y = angLerp(m.g.rotation.y, head, dt * 8);
      if (m.g.userData.wings) m.g.userData.wings.forEach((w, k) => w.rotation.z = Math.sin(t * 18) * 0.7 * (k ? -1 : 1));
      m.g.userData.body.material.emissive.setHex(m.flash > 0 ? 0xffffff : 0x000000); m.g.userData.body.material.emissiveIntensity = 0.6;
      m.shadow.position.set(m.x, 0.03, m.z); setHp(m.ring, m.hp / m.max, G.camera);
      if (m.hp <= 0) { fx.burst(m.x, m.y + 0.8, m.z, m.kind === 'bat' ? 0x5a3f80 : 0x9b4dff, 16, 5, 0.25, 0.7); fx.burst(m.x, m.y + 0.8, m.z, 0xffd23f, 5, 3, 0.15, 0.6); world.remove(m.g); world.remove(m.shadow); mons.splice(n, 1); kills++; score += m.kind === 'brute' ? 40 : 10; gold += m.kind === 'brute' ? 5 : 1; kstreak++; kstreakT = 2.5; const sb = kstreak >= 3 ? kstreak * 2 : 0; score += sb; G.fx.sfx(m.kind === 'brute' ? 'boom' : 'coin'); if (m.kind === 'brute') G.fx.shake(0.8); G.fx.pop('+' + ((m.kind === 'brute' ? 40 : 10) + sb), m.x, m.y + 2.2, m.z, '#ffd23f'); if (kstreak >= 2) G.fx.combo(kstreak); coinFly(m.x, m.y, m.z); }
    }
    for (const w of wool) w.m.scale.setScalar(lerp(w.m.scale.x, 1, dt * 8));
    bed.position.y = lerp(bed.position.y, 0, dt * 10);
    for (const p of portals) { p.disc.material.opacity = phase === 'fight' ? 0.5 + Math.sin(t * 6) * 0.2 : 0.25; p.disc.rotation.z = t; }
    kiosk.userData.gem.rotation.y += dt * 2; kiosk.userData.gem.position.y = 3.1 + Math.sin(t * 2) * 0.15;
    fx.update(dt); shopUI();
    if (bedHp <= 0) { bedHp = 0; fx.burst(0, 1, 0, 0xe53950, 30, 7, 0.3, 1); bed.visible = false; G.over(score, 'Your bed was broken!'); }
    cam.update(dt, B.x, Math.max(-2, B.y), B.z); G.sunFollow(B.x, B.z);
    const info = phase === 'build' ? `Wave ${wave + 1} in ${Math.ceil(phaseT)}` : `Wave ${wave} · ${mons.length + toSpawn} left`;
    hud(`<div class="k-row"><span class="k-pill">${info}</span><span class="k-pill">Gold ${gold}</span><span class="k-pill">Wool ${woolN}</span></div><div class="k-row"><span class="k-pill">Bed ${bar(bedHp / 100, '#e53950', 80)}</span><span class="k-pill">You ${bar(hp / 100, '#3fd65a', 70)}</span></div>`);
    if (K.btn.b2) K.btn.b2.innerHTML = 'BUILD<small>' + woolN + ' wool</small>';
    G.setScore(score);
    window.__g = { setBed: v => { bedHp = v; }, addGold: v => { gold += v; } };
    window.__dbg = { wave, phase, mons: mons.length, gold, wool: woolN, bed: bedHp, hp: Math.round(hp), x: +B.x.toFixed(1), z: +B.z.toFixed(1), y: +B.y.toFixed(1) };
  },
});
