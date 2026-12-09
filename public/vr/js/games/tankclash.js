// Tank Clash — drive a voxel tank against waves of hover-drone tanks in a crate-filled arena.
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
@media (hover:hover) and (pointer:fine){.k-joy,.k-btns,body.k-on .k-btns,body.k-on .k-joy,body.k-on .k-help{display:none!important}}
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
let G, cam, fx, tank, shadow, B, solids, crates, drones, shells, pickups, world, shake;
let boostCd = 0, boostT = 0, streak = 0, streakT = 0, hp, wave, phase, phaseT, toSpawn, spawnT, score, fireT, dblT, shieldT, turretA, bubble, hurtT;
const shellGeo = new T.SphereGeometry(0.28, 10, 8), pMat = new T.MeshBasicMaterial({ color: 0xffe14a }), eMat = new T.MeshBasicMaterial({ color: 0xff3b5c });
function buildTank() {
  const g = new T.Group(), body = new T.Group(); g.add(body);
  const c = 0x3fae7a;
  bx(2.3, 0.75, 3.1, c, 0, 0.85, 0, body); bx(2.0, 0.3, 1.1, M.shade(c, 1.15), 0, 1.25, 1.0, body); bx(2.45, 0.18, 0.4, 0x2a3040, 0, 0.65, 1.62, body);
  for (const sx of [-1, 1]) { bx(0.62, 0.8, 3.5, 0x2a2d38, sx * 1.35, 0.5, 0, body); for (let i = 0; i < 5; i++) { const w = new T.Mesh(new T.CylinderGeometry(0.3, 0.3, 0.66, 10), M.mat(0x6b7085, { m: 0.5 })); w.rotation.z = Math.PI / 2; w.position.set(sx * 1.35, 0.42, -1.3 + i * 0.65); body.add(w); }
    bx(0.7, 0.1, 3.6, 0x3a3f50, sx * 1.35, 0.93, 0, body); }
  const tur = new T.Group(); tur.position.y = 1.25; g.add(tur);
  bx(1.5, 0.6, 1.7, M.shade(c, 0.9), 0, 0.3, -0.1, tur); bx(1.1, 0.15, 1.1, 0x2a3040, 0, 0.66, -0.3, tur);
  const barrel = new T.Mesh(new T.CylinderGeometry(0.15, 0.17, 2.2, 10), M.mat(0x2a3040, { m: 0.5 })); barrel.rotation.x = Math.PI / 2; barrel.position.set(0, 0.35, 1.7); tur.add(barrel);
  bx(0.4, 0.4, 0.4, 0x2a3040, 0, 0.35, 2.75, tur);
  bx(0.06, 1.4, 0.06, 0x222222, 0.55, 1.2, -0.7, tur); const flag = bx(0.5, 0.3, 0.04, 0xffd23f, 0.8, 1.75, -0.7, tur);
  const pilot = makeHero({ torso: '#3fae7a', head: '#ffd8a8', larm: '#3fae7a', rarm: '#3fae7a' }, 0.2); pilot.position.set(0, 0.0, -0.3); tur.add(pilot);
  const helm = bx(0.36, 0.14, 0.36, 0x2f6b4a, 0, 1.12, -0.3, tur);
  g.userData = { tur, body, barrel, flag, pilot }; return g;
}
function buildDrone(kind) {
  const g = new T.Group(), hov = new T.Group(); g.add(hov);
  const c = kind === 'boss' ? 0x5a2a6b : kind === 'heavy' ? 0x8a2a3a : kind === 'scout' ? 0xd9682a : 0xb03050, s = kind === 'boss' ? 2.1 : kind === 'heavy' ? 1.4 : kind === 'scout' ? 0.8 : 1;
  const body = bx(2 * s, 0.7 * s, 2.4 * s, c, 0, 0, 0, hov); body.material = body.material.clone();
  bx(1.6 * s, 0.25 * s, 1.8 * s, 0x2a2d38, 0, -0.45 * s, 0, hov);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const pad = new T.Mesh(new T.CylinderGeometry(0.35 * s, 0.25 * s, 0.25 * s, 12), M.mat(0x2a2d38)); pad.position.set(sx * 0.9 * s, -0.5 * s, sz * 1.0 * s); hov.add(pad);
    const glow = new T.Mesh(new T.CircleGeometry(0.28 * s, 12), new T.MeshBasicMaterial({ color: 0xff6a2a })); glow.rotation.x = Math.PI / 2; glow.position.set(sx * 0.9 * s, -0.64 * s, sz * 1.0 * s); hov.add(glow); }
  const tur = new T.Group(); tur.position.y = 0.45 * s; hov.add(tur);
  bx(1.2 * s, 0.5 * s, 1.2 * s, M.shade(c, 0.8), 0, 0.1 * s, 0, tur);
  bx(1.0 * s, 0.22 * s, 0.1, 0x0a0a12, 0, 0.12 * s, 0.6 * s, tur); bx(0.7 * s, 0.1 * s, 0.06, 0xff3b3b, 0, 0.12 * s, 0.66 * s, tur, { e: 0xff2020, ei: 1.6 });
  const n = kind === 'boss' ? 2 : 1;
  for (let i = 0; i < n; i++) { const b = new T.Mesh(new T.CylinderGeometry(0.1 * s, 0.12 * s, 1.4 * s, 8), M.mat(0x1a1d26, { m: 0.5 })); b.rotation.x = Math.PI / 2; b.position.set((n > 1 ? (i ? 0.35 : -0.35) : 0) * s, 0.1 * s, 1.1 * s); tur.add(b); }
  const ant = bx(0.05, 0.8 * s, 0.05, 0x222222, 0.4 * s, 0.6 * s, -0.4 * s, tur); bx(0.14, 0.14, 0.14, 0xff3b3b, 0.4 * s, 1.0 * s, -0.4 * s, tur, { e: 0xff2020, ei: 1.5 });
  g.userData = { hov, tur, body, s }; return g;
}
function crate(x, z) { const g = M.crate({ s: 1.8 }); g.position.set(x, 0, z); world.add(g); const s = solid(x, 0.9, z, 1.8, 1.8, 1.8, { crate: true }); const c = { g, s, hp: 2, x, z }; s.ref = c; solids.push(s); crates.push(c); }
function block(x, z, w, d) { const g = new T.Group(); g.position.set(x, 0, z); world.add(g); bx(w, 1.6, d, 0x9aa3b5, 0, 0.8, 0, g); bx(w + 0.05, 0.3, d + 0.05, 0xffd23f, 0, 1.2, 0, g); for (let i = 0; i < Math.floor(w / 1.2); i++) bx(0.5, 0.31, d + 0.07, 0x2a2d38, -w / 2 + 0.6 + i * 1.2, 1.2, 0, g); solids.push(solid(x, 0.8, z, w, 1.6, d, { hard: true })); }
function reset() {
  if (world) G.scene.remove(world); world = new T.Group(); G.scene.add(world);
  solids = []; crates = []; drones = []; shells = []; pickups = [];
  for (const [x, z, w, d] of [[HALF + 1, 0, 2, HALF * 2 + 4], [-HALF - 1, 0, 2, HALF * 2 + 4], [0, HALF + 1, HALF * 2 + 4, 2], [0, -HALF - 1, HALF * 2 + 4, 2]]) { const m = bx(w, 2.4, d, 0x6b7085, x, 1.2, z, world); solids.push(solid(x, 1.2, z, w, 2.4, d, { hard: true })); }
  for (let i = -HALF; i <= HALF; i += 6) for (const [x, z] of [[i, HALF + 1], [i, -HALF - 1], [HALF + 1, i], [-HALF - 1, i]]) bx(0.8, 0.5, 0.8, 0xff7a1a, x, 2.6, z, world, { e: 0xff7a1a, ei: 0.4 });
  for (const [x, z, w, d] of [[-12, -12, 6, 1.6], [12, 12, 6, 1.6], [12, -12, 1.6, 6], [-12, 12, 1.6, 6], [0, -20, 8, 1.6], [0, 20, 8, 1.6], [-22, 0, 1.6, 8], [22, 0, 1.6, 8]]) block(x, z, w, d);
  for (const [x, z] of [[-6, -6], [6, 6], [-6, 6], [6, -6], [-18, -18], [18, 18], [-18, 18], [18, -18], [0, -10], [0, 10], [-10, 0], [10, 0], [-26, -12], [26, 12], [-12, 26], [12, -26], [-26, 20], [26, -20]]) crate(x, z);
  M.scatter(world, 'rock', 10, { area: [HALF - 3, HALF - 3], avoid: (x, z) => solids.some(s => Math.abs(s.x - x) < s.hw + 2 && Math.abs(s.z - z) < s.hd + 2) || Math.hypot(x, z) < 6 });
}
function shoot(from, ang, own, spd, dmg) {
  const m = new T.Mesh(shellGeo, own ? pMat : eMat); m.position.copy(from); world.add(m); shells.push({ m, vx: Math.sin(ang) * spd, vz: Math.cos(ang) * spd, own, dmg, t: 1.6 });
}
function boom(x, y, z, big) { fx.burst(x, y, z, 0xffb02e, big ? 26 : 10, big ? 8 : 4, big ? 0.45 : 0.25, 0.7); fx.burst(x, y, z, 0x55505a, big ? 14 : 5, big ? 5 : 3, big ? 0.5 : 0.3, 0.9, -4); if (big) shake = 0.35; }
function fire() {
  if (fireT > 0 || hp <= 0) return; fireT = 0.42; const u = tank.userData, a = turretA;
  const n = dblT > 0 ? 2 : 1;
  for (let i = 0; i < n; i++) { const off = n > 1 ? (i ? 0.35 : -0.35) : 0; const p = new T.Vector3(B.x + Math.sin(a) * 2.9 + Math.cos(a) * off, 1.6, B.z + Math.cos(a) * 2.9 - Math.sin(a) * off); shoot(p, a, true, 34, 2); }
  fx.burst(B.x + Math.sin(a) * 3, 1.6, B.z + Math.cos(a) * 3, 0xfff2a0, 6, 3, 0.25, 0.2, 0); u.barrel.position.z = 1.35; G.fx.sfx('shoot');
}
function spawn(kind) {
  const spots = [[-28, -28], [28, 28], [-28, 28], [28, -28], [0, -30], [0, 30], [-30, 0], [30, 0]];
  const sp = spots.filter(p => Math.hypot(p[0] - B.x, p[1] - B.z) > 18), p = pick(sp.length ? sp : spots);
  const g = buildDrone(kind); world.add(g);
  const st = { scout: [2, 7.5, 3.4, 10], gunner: [4, 4.8, 2.4, 20], heavy: [9, 3.2, 2.0, 40], boss: [30 + wave * 2, 2.6, 0.9, 250] }[kind];
  const d = { g, kind, x: p[0], z: p[1], y: 0.9, vx: 0, vy: 0, vz: 0, r: g.userData.s * 1.2, h: 1, hp: st[0] + Math.floor(wave / 4), spd: st[1], rate: st[2], pts: st[3], fireT: rand(1, 2.5), orbit: Math.random() < 0.5 ? 1 : -1, flash: 0, burst: 0 };
  d.max = d.hp; d.ring = hpRing(g, kind === 'boss' ? 4 : 2, kind === 'boss' ? 3.4 : 2); d.shadow = blobShadow(d.r * 1.1, world); drones.push(d);
  fx.burst(d.x, 1.5, d.z, 0xff6a2a, 10, 4, 0.25, 0.6);
}
function hit(dmg) { if (shieldT > 0 || hurtT > 0) { G.fx.sfx('tap'); return; } hp -= dmg; hurtT = 0.15; hurtFlash(); shake = 0.2; G.fx.sfx('hurt'); G.fx.buzz(60); streak = 0; }
function drop(x, z) { const r = Math.random(); if (r > 0.45) return; const kind = r < 0.2 ? 'fix' : r < 0.33 ? 'shield' : 'double';
  const g = new T.Group(); g.position.set(x, 0.9, z); world.add(g); const c = { fix: 0x3fd65a, shield: 0x7fb7ff, double: 0xffd23f }[kind];
  bx(0.9, 0.9, 0.9, 0x2a3040, 0, 0, 0, g); bx(0.95, 0.3, 0.95, c, 0, 0, 0, g, { e: c, ei: 0.6 }); pickups.push({ g, x, z, kind, t: 15 }); }
game({
  id: 'tankclash', title: 'Tank Clash', sky: 0xffc78a, fog: [50, 140], fov: 60,
  keys: '[WASD] / [Arrows] drive · [Space] / [F] / [Enter] fire (hold) · [Shift] turbo dash · [[] / []] turn camera',
  howto: 'Chain kills fast for a streak bonus! Shift = turbo dash.<br>Hover-drone tanks attack in waves — with a big boss drone every 5th wave. Your turret locks on to the closest drone; you drive and fire. Smash crates for repair kits, shields and double shot.<br><b>Drive:</b> joystick / WASD · <b>Fire:</b> FIRE / Space / F / click · drag to look.',
  init(g) {
    G = g; kit(G, { buttons: [{ k: 'atk', t: 'FIRE', cls: 'big' }], tapAtk: true, keys: { Space: 'atk', KeyF: 'atk', Enter: 'atk', NumpadEnter: 'atk' }, help: 'WASD drive · Space / F / click fire · turret auto-aims' });
    skyDome(G, 0x4a7fd8, 0xffc78a, 0xe8a070);
    M.ground(G.scene, 220, 220, 0xc9a66b);
    const pad = new T.Mesh(new T.PlaneGeometry(HALF * 2, HALF * 2), M.mat(0xb8955c, { r: 1 })); pad.rotation.x = -Math.PI / 2; pad.position.y = 0.01; pad.receiveShadow = true; G.scene.add(pad);
    for (let i = -HALF + 6; i < HALF; i += 12) for (const v of [0, 1]) { const l = new T.Mesh(new T.PlaneGeometry(v ? HALF * 2 : 0.3, v ? 0.3 : HALF * 2), M.mat(0xa58652)); l.rotation.x = -Math.PI / 2; l.position.set(v ? 0 : i, 0.02, v ? i : 0); G.scene.add(l); }
    M.scatter(G.scene, 'rock', 30, { area: [100, 100], avoid: (x, z) => Math.abs(x) < HALF + 4 && Math.abs(z) < HALF + 4, scale: 2.2 });
    M.scatter(G.scene, 'pine', 30, { area: [100, 100], avoid: (x, z) => Math.abs(x) < HALF + 8 && Math.abs(z) < HALF + 8, scale: 2 });
    cloudDeck(G, 10, 100, 30, 45, 4, 7);
    fx = makeFX(G.scene, 220);
    tank = buildTank(); G.scene.add(tank); shadow = blobShadow(2, tank); shadow.position.y = 0.03; shadow.scale.set(1.6, 2, 1);
    bubble = new T.Mesh(new T.SphereGeometry(2.6, 20, 14), new T.MeshBasicMaterial({ color: 0x7fb7ff, transparent: true, opacity: 0.25, depthWrite: false })); bubble.position.y = 1; tank.add(bubble);
    B = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, r: 1.5, h: 2, h0: 0 };
    cam = orbitCam(G, { dist: 18, pitch: 0.62, min: 6, max: 36, height: 1.5 }); cam.enabled = false;
    reset();
    kon('atk', fire);
    G.onPress(k => { if (k === 'dash' && boostCd <= 0 && hp > 0) { boostCd = 3; boostT = 0.45; G.fx.sfx('dash'); fx.burst(B.x, 0.6, B.z, 0xfff2a0, 12, 5, 0.3, 0.5); } });
    G.camera.position.set(26, 20, 30); G.camera.lookAt(0, 0, 0);
  },
  start() {
    reset(); boostCd = 0; boostT = 0; streak = 0; streakT = 0; hp = 100; wave = 0; phase = 'calm'; phaseT = 2.5; toSpawn = []; spawnT = 0; score = 0; fireT = 0; dblT = 0; shieldT = 0; turretA = 0; shake = 0; hurtT = 0;
    Object.assign(B, { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, h0: Math.PI }); tank.rotation.y = 0; fx.clear(); cam.enabled = true; cam.snap(0, 0.62, 18); toast('Roll out!', 1200);
  },
  idle(g, dt, t) { G.camera.position.set(Math.sin(t * 0.1) * 34, 22, Math.cos(t * 0.1) * 34); G.camera.lookAt(0, 0, 0); fx.update(dt); },
  update(g, dt, t) {
    fireT -= dt; dblT -= dt; shieldT -= dt; hurtT -= dt; boostCd -= dt; boostT -= dt; streakT -= dt; if (streakT <= 0) streak = 0;
    if (kheld('atk')) fire();
    if (phase === 'calm') { phaseT -= dt; if (phaseT <= 0) { wave++; phase = 'wave'; const boss = wave % 5 === 0; toSpawn = [];
        for (let i = 0; i < 2 + wave; i++) toSpawn.push(wave >= 3 && Math.random() < 0.25 ? 'heavy' : Math.random() < 0.35 ? 'scout' : 'gunner'); if (boss) toSpawn.unshift('boss'); spawnT = 0; toast(boss ? 'BOSS WAVE ' + wave : 'Wave ' + wave, 1400); } }
    else { spawnT -= dt; if (toSpawn.length && spawnT <= 0 && drones.length < 9) { spawn(toSpawn.shift()); spawnT = 1.4; }
      if (!toSpawn.length && !drones.length) { phase = 'calm'; phaseT = 4; score += wave * 30; toast('Wave ' + wave + ' cleared!', 1400); if (crates.length < 10) for (const [x, z] of [[-6, -6], [6, 6], [-6, 6], [6, -6], [0, -10], [0, 10]]) if (!crates.some(c => c.x === x && c.z === z) && Math.hypot(B.x - x, B.z - z) > 3) crate(x, z); } }
    // drive
    const [ix, iz] = kinput(G), [mx, mz] = cam.move(ix, iz), mag = Math.hypot(mx, mz), u = tank.userData;
    if (mag > 0.15 && hp > 0) { const want = Math.atan2(mx, mz), diff = wrapA(want - tank.rotation.y); let target = want, back = false;
      if (Math.abs(diff) > 2.3 && mag > 0.15) { target = want + Math.PI; back = true; }
      tank.rotation.y = angLerp(tank.rotation.y, target, Math.min(1, dt * 3.2)); const align = Math.max(0, Math.cos(wrapA(target - tank.rotation.y)));
      const sp = 9 * mag * align * (back ? -0.7 : 1); B.vx = lerp(B.vx, Math.sin(tank.rotation.y) * sp, dt * 5); B.vz = lerp(B.vz, Math.cos(tank.rotation.y) * sp, dt * 5); }
    else { B.vx = lerp(B.vx, 0, dt * 6); B.vz = lerp(B.vz, 0, dt * 6); }
    if (boostT > 0) { B.vx = Math.sin(tank.rotation.y) * 24; B.vz = Math.cos(tank.rotation.y) * 24; if (Math.random() < 0.7) fx.burst(B.x - Math.sin(tank.rotation.y) * 2, 0.4, B.z - Math.cos(tank.rotation.y) * 2, 0x7fdcff, 2, 2, 0.3, 0.4, 1); }
    B.y = 0; B.vy = 0; phys(B, solids, dt, 0); B.y = 0;
    tank.position.set(B.x, 0, B.z);
    // turret aim
    let tg = null, bd = 26; for (const d of drones) { const dd = Math.hypot(d.x - B.x, d.z - B.z); if (dd < bd) { bd = dd; tg = d; } }
    const aimW = tg ? Math.atan2(tg.x - B.x, tg.z - B.z) : tank.rotation.y; turretA = angLerp(turretA, aimW, Math.min(1, dt * 7)); u.tur.rotation.y = turretA - tank.rotation.y;
    u.barrel.position.z = lerp(u.barrel.position.z, 1.7, dt * 10); u.flag.rotation.y = Math.sin(t * 6) * 0.3; u.body.position.y = Math.sin(t * 20) * 0.02 * Math.min(1, Math.hypot(B.vx, B.vz));
    if (Math.hypot(B.vx, B.vz) > 2 && Math.random() < dt * 14) fx.burst(B.x - Math.sin(tank.rotation.y) * 1.8, 0.2, B.z - Math.cos(tank.rotation.y) * 1.8, 0xd9b98a, 1, 1.2, 0.35, 0.6, 1);
    bubble.visible = shieldT > 0; bubble.material.opacity = 0.18 + Math.sin(t * 8) * 0.07;
    // shells
    for (let i = shells.length - 1; i >= 0; i--) { const s = shells[i], p = s.m.position; s.t -= dt; p.x += s.vx * dt; p.z += s.vz * dt; let dead = s.t <= 0;
      if (Math.random() < 0.6) fx.trail(p.x, p.y, p.z, s.own ? 0xfff2a0 : 0xff8a9a, 0.18, 0.25);
      if (!dead) for (const so of solids) if (Math.abs(p.x - so.x) < so.hw + 0.2 && Math.abs(p.z - so.z) < so.hd + 0.2) { dead = true; boom(p.x, p.y, p.z, false);
          if (so.crate) { const c = so.ref; c.hp--; c.g.scale.setScalar(0.85); if (c.hp <= 0) { world.remove(c.g); solids.splice(solids.indexOf(so), 1); crates.splice(crates.indexOf(c), 1); fx.burst(c.x, 1, c.z, 0xc58a4a, 16, 6, 0.35, 0.8); drop(c.x, c.z); } } break; }
      if (!dead && s.own) for (const d of drones) if (Math.hypot(p.x - d.x, p.z - d.z) < d.r + 0.3) { d.hp -= s.dmg; d.flash = 0.12; dead = true; boom(p.x, p.y, p.z, false); break; }
      if (!dead && !s.own && Math.hypot(p.x - B.x, p.z - B.z) < 1.7) { hit(s.dmg); dead = true; boom(p.x, p.y, p.z, false); }
      if (dead) { world.remove(s.m); shells.splice(i, 1); } }
    for (const c of crates) c.g.scale.setScalar(lerp(c.g.scale.x, 1, dt * 8));
    // drones
    for (let n = drones.length - 1; n >= 0; n--) { const d = drones[n], du = d.g.userData; d.flash -= dt; d.fireT -= dt;
      const dx = B.x - d.x, dz = B.z - d.z, dist = Math.hypot(dx, dz) || 1, want = d.kind === 'scout' ? 8 : d.kind === 'boss' ? 14 : 12;
      let tx = dx / dist * Math.sign(dist - want) * Math.min(1, Math.abs(dist - want) / 4), tz = dz / dist * Math.sign(dist - want) * Math.min(1, Math.abs(dist - want) / 4);
      tx += -dz / dist * d.orbit * 0.7; tz += dx / dist * d.orbit * 0.7;
      for (const o of drones) if (o !== d) { const ex = d.x - o.x, ez = d.z - o.z, e = Math.hypot(ex, ez); if (e < d.r + o.r + 1 && e > 0.01) { tx += ex / e; tz += ez / e; } }
      const tl = Math.hypot(tx, tz) || 1; d.vx = lerp(d.vx, tx / tl * d.spd, dt * 2); d.vz = lerp(d.vz, tz / tl * d.spd, dt * 2);
      d.hitWall = null; d.y = 0; phys(d, solids, dt, 0); d.y = 0; if (d.hitWall) d.orbit *= -1;
      const aim = Math.atan2(dx, dz); du.tur.rotation.y = angLerp(du.tur.rotation.y, aim - d.g.rotation.y, dt * 4);
      if (Math.hypot(d.vx, d.vz) > 0.5) d.g.rotation.y = angLerp(d.g.rotation.y, Math.atan2(d.vx, d.vz), dt * 3);
      if (d.fireT <= 0 && dist < 30 && hp > 0) { const shots = d.kind === 'heavy' ? 3 : d.kind === 'boss' ? 5 : 1; const ta = du.tur.rotation.y + d.g.rotation.y;
        for (let k = 0; k < shots; k++) { const aa = ta + (k - (shots - 1) / 2) * 0.13, pp = new T.Vector3(d.x + Math.sin(aa) * (d.r + 0.6), 1.3, d.z + Math.cos(aa) * (d.r + 0.6)); shoot(pp, aa, false, d.kind === 'boss' ? 13 : 15, d.kind === 'boss' ? 12 : d.kind === 'heavy' ? 9 : 7); }
        d.fireT = d.rate + rand(0, 1.2); }
      d.g.position.set(d.x, 0, d.z); du.hov.position.y = 1.1 * du.s + Math.sin(t * 3 + n) * 0.15; du.body.material.emissive.setHex(d.flash > 0 ? 0xffffff : 0x000000);
      d.shadow.position.set(d.x, 0.03, d.z); setHp(d.ring, d.hp / d.max, G.camera); d.ring.position.y = du.hov.position.y + 1.3 * du.s;
      if (d.hp <= 0) { boom(d.x, 1.2, d.z, true); fx.burst(d.x, 1.2, d.z, 0xffffff, 8, 6, 0.2, 0.5); world.remove(d.g); world.remove(d.shadow); drones.splice(n, 1); score += d.pts; streak++; streakT = 3.5; const bonus = streak > 1 ? streak * 5 : 0; score += bonus; G.fx.sfx('boom'); G.fx.pop('+' + (d.pts + bonus), d.x, 2.5, d.z, '#ffd23f'); if (streak > 1) G.fx.combo(streak); if (d.kind === 'boss') { toast('Boss down!<small>+250</small>', 1500); G.fx.flash('#ffd23f', 0.3); G.fx.shake(1.2); } if (Math.random() < 0.15) drop(d.x, d.z); }
    }
    for (let i = pickups.length - 1; i >= 0; i--) { const p = pickups[i]; p.t -= dt; p.g.rotation.y += dt * 2; p.g.position.y = 0.9 + Math.sin(t * 3 + i) * 0.15;
      if (Math.hypot(p.x - B.x, p.z - B.z) < 2.2) { if (p.kind === 'fix') hp = Math.min(100, hp + 30); else if (p.kind === 'shield') shieldT = 6; else dblT = 10; toast(`<small>${{ fix: 'Repaired +30', shield: 'Shield!', double: 'Double shot!' }[p.kind]}</small>`, 800); G.fx.sfx('coin'); fx.burst(p.x, 1, p.z, 0xffd23f, 10, 3, 0.2, 0.5); world.remove(p.g); pickups.splice(i, 1); }
      else if (p.t <= 0) { world.remove(p.g); pickups.splice(i, 1); } }
    fx.update(dt);
    if (hp <= 0) { hp = 0; boom(B.x, 1, B.z, true); G.fx.sfx('boom'); G.fx.shake(1.5); G.over(score, `Tank destroyed on wave ${wave}`); }
    cam.update(dt, B.x, 0, B.z); G.sunFollow(B.x, B.z);
    if (shake > 0) { shake -= dt; G.camera.position.x += rand(-1, 1) * shake; G.camera.position.y += rand(-1, 1) * shake; }
    const boss = drones.find(d => d.kind === 'boss');
    hud(`<div class="k-row"><span class="k-pill">${phase === 'calm' ? 'Next wave ' + Math.ceil(phaseT) : 'Wave ' + wave + ' · ' + (drones.length + toSpawn.length) + ' drones'}</span>${dblT > 0 ? '<span class="k-pill" style="color:#ffd23f">DOUBLE</span>' : ''}${shieldT > 0 ? '<span class="k-pill" style="color:#7fb7ff">SHIELD</span>' : ''}${streak > 1 ? `<span class="k-pill" style="color:#ff7a1a">STREAK x${streak}</span>` : ''}<span class="k-pill" style="color:${boostCd <= 0 ? '#7fdcff' : '#667'}">TURBO</span></div><div class="k-row">Armor ${bar(hp / 100, hp < 30 ? '#ff3b3b' : '#3fd65a', 140)}</div>${boss ? `<div class="k-row">Boss ${bar(boss.hp / boss.max, '#b04dff', 160)}</div>` : ''}`);
    G.setScore(score);
    window.__g = { kill: () => { hp = 0; shieldT = 0; } };
    window.__dbg = { wave, drones: drones.length, hp: Math.round(hp), shells: shells.length, crates: crates.length, x: +B.x.toFixed(1), z: +B.z.toFixed(1) };
  },
});
