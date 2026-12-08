// Blade Arena — sword combat against waves of slimes and skeleton cubes, with a boss every fifth wave.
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
const AR = 17;
let G, cam, fx, hero, shadow, B, solids, mons, pickups, world, swordP, torches, slash;
let hp, wave, phase, phaseT, toSpawn, spawnT, score, comboN, comboT, swingT, swingKind, rollT, rollCd, rollDir, hurtT, bossRef;
function stoneTex() {
  const c = document.createElement('canvas'); c.width = c.height = 512; const g = c.getContext('2d');
  g.fillStyle = '#d8c39a'; g.fillRect(0, 0, 512, 512); for (let i = 0; i < 4000; i++) { g.fillStyle = Math.random() < 0.5 ? 'rgba(255,255,255,.12)' : 'rgba(90,60,30,.1)'; g.fillRect(Math.random() * 512, Math.random() * 512, 3, 3); }
  g.strokeStyle = 'rgba(120,90,50,.35)'; g.lineWidth = 3; for (let r = 60; r < 256; r += 50) { g.beginPath(); g.arc(256, 256, r, 0, 7); g.stroke(); }
  for (let a = 0; a < 16; a++) { g.beginPath(); g.moveTo(256 + Math.cos(a / 16 * TAU) * 60, 256 + Math.sin(a / 16 * TAU) * 60); g.lineTo(256 + Math.cos(a / 16 * TAU) * 256, 256 + Math.sin(a / 16 * TAU) * 256); g.stroke(); }
  g.fillStyle = 'rgba(160,40,40,.5)'; g.beginPath(); g.arc(256, 256, 40, 0, 7); g.fill();
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; return t;
}
function slime(s = 1, c = 0x5fd35a, boss) {
  const g = M.blob(c, { s, brows: true, cheeks: false }); g.userData.body.material = g.userData.body.material.clone();
  if (boss) { const cr = new T.Group(); cr.position.y = 1.65 * s; g.add(cr); const gold = M.mat(0xffcc33, { m: 0.8, r: 0.25 }); const ring = new T.Mesh(new T.CylinderGeometry(0.55 * s, 0.6 * s, 0.3 * s, 10, 1, true), gold); cr.add(ring);
    for (let i = 0; i < 5; i++) { const sp = new T.Mesh(new T.ConeGeometry(0.12 * s, 0.4 * s, 5), gold); const a = i / 5 * TAU; sp.position.set(Math.cos(a) * 0.55 * s, 0.3 * s, Math.sin(a) * 0.55 * s); cr.add(sp); } }
  return g;
}
function skelCube(s = 1) {
  const g = new T.Group(), b = new T.Group(); b.scale.setScalar(s); g.add(b); const bone = 0xf1ead8;
  const head = bx(1.2, 1.1, 1.1, bone, 0, 1.75, 0, b); head.material = head.material.clone();
  for (const sx of [-1, 1]) { bx(0.32, 0.3, 0.06, 0x15151c, sx * 0.26, 1.85, 0.56, b); bx(0.1, 0.1, 0.04, 0xff3b3b, sx * 0.26, 1.85, 0.6, b, { e: 0xff2020, ei: 1.5 }); }
  bx(0.14, 0.18, 0.05, 0x15151c, 0, 1.6, 0.56, b); const jaw = bx(0.9, 0.25, 0.9, bone, 0, 1.1, 0.05, b); for (let i = 0; i < 4; i++) bx(0.12, 0.12, 0.04, 0x15151c, -0.27 + i * 0.18, 1.12, 0.51, b);
  bx(0.2, 0.5, 0.2, bone, 0, 0.8, 0, b); for (let i = 0; i < 3; i++) bx(0.7, 0.07, 0.35, bone, 0, 0.62 + i * 0.12, 0, b);
  const legs = []; for (const sx of [-1, 1]) { const p = new T.Group(); p.position.set(sx * 0.2, 0.55, 0); b.add(p); bx(0.12, 0.5, 0.12, bone, 0, -0.25, 0, p); bx(0.2, 0.08, 0.28, bone, 0, -0.52, 0.05, p); legs.push(p); }
  const arm = new T.Group(); arm.position.set(0.45, 0.85, 0); b.add(arm); bx(0.1, 0.5, 0.1, bone, 0, -0.2, 0, arm); const club = new T.Group(); club.position.y = -0.45; arm.add(club); bx(0.14, 0.9, 0.14, 0xd8cdb0, 0, 0, 0.45, club).rotation.x = Math.PI / 2; bx(0.32, 0.32, 0.32, 0xd8cdb0, 0, 0, 0.9, club);
  const larm = new T.Group(); larm.position.set(-0.45, 0.85, 0); b.add(larm); bx(0.1, 0.5, 0.1, bone, 0, -0.2, 0, larm);
  g.userData = { b, legs, arm, mats: [head.material] }; return g;
}
function buildArena() {
  world = new T.Group(); G.scene.add(world);
  const fl = new T.Mesh(new T.CircleGeometry(AR + 2, 48), new T.MeshStandardMaterial({ map: stoneTex(), roughness: 0.95 })); fl.rotation.x = -Math.PI / 2; fl.receiveShadow = true; world.add(fl);
  M.ground(world, 260, 260, 0x8fae6a).position.y = -0.05;
  const n = 40; for (let i = 0; i < n; i++) { const a = i / n * TAU, r = AR + 2.6; const w = bx(3, 3.2, 1.2, i % 2 ? 0xb8a07a : 0xc8b08a, Math.cos(a) * r, 1.6, Math.sin(a) * r, world); w.rotation.y = -a + Math.PI / 2;
    for (let tier = 0; tier < 4; tier++) { const tr = r + 2 + tier * 1.6; const st = bx(3.3 + tier * 0.25, 1, 1.6, tier % 2 ? 0x9a8462 : 0xa88f6a, Math.cos(a) * tr, 3.4 + tier, Math.sin(a) * tr, world); st.rotation.y = -a + Math.PI / 2; } }
  torches = [];
  for (let i = 0; i < 8; i++) { const a = i / 8 * TAU + 0.2, r = AR + 1.6, x = Math.cos(a) * r, z = Math.sin(a) * r; const p = new T.Group(); p.position.set(x, 0, z); world.add(p);
    const col = new T.Mesh(new T.CylinderGeometry(0.6, 0.7, 6, 10), M.mat(0xe8dcc0)); col.position.y = 3; p.add(col); bx(1.6, 0.4, 1.6, 0xd0c4a8, 0, 6.2, 0, p);
    const bowl = new T.Mesh(new T.CylinderGeometry(0.5, 0.3, 0.4, 10), M.mat(0x3a3040, { m: 0.5 })); bowl.position.y = 6.6; p.add(bowl);
    const fl2 = new T.Mesh(new T.ConeGeometry(0.4, 0.9, 8), new T.MeshBasicMaterial({ color: 0xffa02a, transparent: true, opacity: 0.9, blending: T.AdditiveBlending })); fl2.position.y = 7.2; p.add(fl2); torches.push({ x, z, fl: fl2 });
    const ban = bx(1.3, 2.4, 0.08, [0xe53950, 0x3d7bff, 0xffd23f, 0x3fae7a][i % 4], 0, 4.2, 0, p); ban.position.set(-Math.cos(a) * 0.65, 4.2, -Math.sin(a) * 0.65); ban.rotation.y = -a + Math.PI / 2;
    bx(0.5, 0.5, 0.1, 0xffffff, -Math.cos(a) * 0.7, 4.6, -Math.sin(a) * 0.7, p).rotation.y = -a + Math.PI / 2; }
  for (let i = 0; i < 5; i++) { const r = M.rock({ color: 0xa8957a, r: rand(0.4, 0.7) }); const a = rand(0, TAU), d = rand(9, 15); r.position.set(Math.cos(a) * d, 0, Math.sin(a) * d); world.add(r); }
  const sl = new T.Mesh(new T.RingGeometry(1.6, 2.6, 24, 1, -0.9, 1.8), new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, side: T.DoubleSide, depthWrite: false, blending: T.AdditiveBlending })); sl.rotation.x = -Math.PI / 2; slash = sl; G.scene.add(sl);
  cloudDeck(G, 10, 120, 40, 60, 4, 7);
}
function spawn(kind) {
  const a = rand(0, TAU), x = Math.cos(a) * (AR - 1.5), z = Math.sin(a) * (AR - 1.5);
  let g, m;
  if (kind === 'slime' || kind === 'big' || kind === 'mini') { const s = kind === 'big' ? 1.5 : kind === 'mini' ? 0.6 : 1; g = slime(s, kind === 'big' ? 0x3fb8a0 : 0x5fd35a); m = { r: 0.85 * s, h: 1.6 * s, hp: kind === 'big' ? 7 : kind === 'mini' ? 1 : 3, spd: kind === 'mini' ? 4.2 : 3, dmg: kind === 'big' ? 14 : 8, s }; }
  else if (kind === 'skel') { g = skelCube(1); m = { r: 0.6, h: 2.3, hp: 5, spd: 2.6, dmg: 14 }; }
  else { const king = (wave / 5) % 2 === 1; g = king ? slime(3, 0x9b4dff, true) : skelCube(2.6); m = { r: king ? 2.4 : 1.6, h: king ? 4.8 : 6, hp: 50 + wave * 5, spd: king ? 2.2 : 2.4, dmg: 25, boss: king ? 'king' : 'colossus' }; }
  world.add(g);
  Object.assign(m, { g, kind, x, z, y: 0, vx: 0, vy: 0, vz: 0, flash: 0, hitT: rand(0.4, 1.2), wind: 0, ph: rand(0, 6), hop: 0, act: null, actT: 0, kb: 0 });
  m.max = m.hp; m.shadow = blobShadow(m.r * 1.1, world); if (!m.boss) m.ring = hpRing(g, 1.3, m.h + 0.4); mons.push(m);
  fx.burst(x, 1, z, kind === 'skel' || m.boss === 'colossus' ? 0xf1ead8 : 0x5fd35a, 12, 4, 0.25, 0.6);
  if (m.boss) { bossRef = m; toast((m.boss === 'king' ? 'King Slime' : 'Cube Colossus') + '!<small>BOSS</small>', 1800); }
  return m;
}
let rage = 0, rageT = 0;
function rageBlast() { if (rage < 100 || hp <= 0) { if (rage < 100) G.fx.toast('Rage ' + Math.floor(rage) + '% — land hits to fill it'); return; } rage = 0; rageT = 0.5; G.fx.sfx('boom'); G.fx.shake(1.4); G.fx.flash('#ff7a1a', 0.35); G.fx.buzz([40, 30, 60]); fx.burst(B.x, 0.6, B.z, 0xff7a1a, 40, 10, 0.3, 0.8);
  for (const m of mons) { const dx = m.x - B.x, dz = m.z - B.z, d = Math.hypot(dx, dz) || 1; if (d - m.r > 7) continue; m.hp -= m.boss ? 8 : 6; m.flash = 0.2; m.vx += dx / d * 16; m.vz += dz / d * 16; m.kb = 0.4; } }
function hurt(d) { if (hurtT > 0 || rollT > 0) return; hp -= d; hurtT = 0.5; hurtFlash(); G.fx.sfx('hurt'); G.fx.shake(0.7); G.fx.buzz(70); fx.burst(B.x, 1.2, B.z, 0xff4f5e, 6, 3, 0.18, 0.4); }
function attack() {
  if (swingT > 0.12 || rollT > 0 || hp <= 0) return;
  comboN = comboT > 0 ? (comboN % 3) + 1 : 1; comboT = 0.65; swingKind = comboN; swingT = comboN === 3 ? 0.42 : 0.28;
  let tg = null, bd = 5; for (const m of mons) { const d = Math.hypot(m.x - B.x, m.z - B.z) - m.r; if (d < bd) { bd = d; tg = m; } }
  if (tg) hero.rotation.y = Math.atan2(tg.x - B.x, tg.z - B.z);
  const h = hero.rotation.y, fxv = Math.sin(h), fzv = Math.cos(h), dmg = comboN === 3 ? 3 : 1.5, reach = comboN === 3 ? 3.4 : 2.9;
  B.vx += fxv * 4; B.vz += fzv * 4; let hitAny = false;
  for (const m of mons) { const dx = m.x - B.x, dz = m.z - B.z, d = Math.hypot(dx, dz) || 1; if (d - m.r > reach) continue; if (comboN !== 3 && (dx * fxv + dz * fzv) / d < 0.15) continue;
    m.hp -= dmg; m.flash = 0.12; const kb = (m.boss ? 1.5 : comboN === 3 ? 12 : 7); m.vx += dx / d * kb; m.vz += dz / d * kb; m.kb = 0.2; if (m.wind > 0 && !m.boss) m.wind = 0;
    hitAny = true; rage = Math.min(100, rage + (comboN === 3 ? 9 : 5)); fx.burst(m.x - dx / d * m.r, 1.1, m.z - dz / d * m.r, 0xffffff, 6, 4, 0.18, 0.3); fx.burst(m.x, 1, m.z, m.kind === 'skel' || m.boss === 'colossus' ? 0xf1ead8 : 0x5fd35a, 5, 4, 0.2, 0.5); }
  G.fx.sfx(hitAny ? (comboN === 3 ? 'boom' : 'hit') : 'dash'); if (hitAny) G.fx.shake(comboN === 3 ? 0.6 : 0.25); if (comboN === 3 && hitAny) G.fx.combo(3);
  slash.position.set(B.x, 1.1, B.z); slash.rotation.z = h - Math.PI / 2; slash.scale.setScalar(comboN === 3 ? 1.4 : 1); slash.material.opacity = 0.7; slash.userData.full = comboN === 3;
}
function roll() { if (rollCd > 0 || hp <= 0) return; const [ix, iz] = kinput(G), [mx, mz] = cam.move(ix, iz), l = Math.hypot(mx, mz); rollDir = l > 0.15 ? [mx / l, mz / l] : [Math.sin(hero.rotation.y), Math.cos(hero.rotation.y)]; rollT = 0.36; rollCd = 0.75; G.fx.sfx('dash'); hero.rotation.y = Math.atan2(rollDir[0], rollDir[1]); fx.burst(B.x, 0.3, B.z, 0xd8c39a, 8, 2.5, 0.25, 0.4, -4); }
game({
  id: 'bladearena', title: 'Blade Arena', sky: 0x8fc4ff, fog: [50, 140], fov: 60,
  keys: '[WASD] move · [Mouse] look · [F] / [Click] attack · [Space] / [Shift] roll · [Q] rage blast',
  howto: 'Hits fill your RAGE meter — when it\'s full press Q (or RAGE) for a shockwave that blasts every monster around you.<br>Fight wave after wave of slimes and skeleton cubes in the arena — every 5th wave a boss shows up. Chain three swings for a spinning finisher, and dodge-roll through attacks (you can\'t be hit mid-roll). Watch for red warning circles!<br><b>Move:</b> joystick / WASD · <b>Attack:</b> ATTACK / F / click · <b>Roll:</b> ROLL / Space',
  init(g) {
    G = g; kit(G, { buttons: [{ k: 'b3', t: 'RAGE', cls: 'alt' }, { k: 'jump', t: 'ROLL', cls: 'alt' }, { k: 'atk', t: 'ATTACK', cls: 'big' }], tapAtk: true, help: 'WASD move · F / click attack (3-hit combo) · Space / Shift roll · Q rage blast' });
    G.onPress(k => { if (k === 'dash') roll(); });
    skyDome(G, 0x3d7fd8, 0xbfe0ff, 0xf0e0c0);
    buildArena(); fx = makeFX(G.scene, 220);
    hero = makeHero({ torso: '#3d5bd8', lleg: '#3a2a22', rleg: '#3a2a22', head: '#f2b38a', larm: '#f2b38a', rarm: '#f2b38a' }); G.scene.add(hero);
    const L = hero.userData.rig.userData.limbs; swordP = new T.Group(); swordP.position.set(0, -1.9, 0.2); L.rarm.add(swordP);
    const blade = new T.Mesh(M.rbox(0.4, 3.6, 0.12, 0.05), M.mat(0xe8ecf5, { m: 0.8, r: 0.2 })); blade.rotation.x = Math.PI / 2; blade.position.z = 2.1; swordP.add(blade);
    bx(1.3, 0.28, 0.3, 0xffcc33, 0, 0, 0.25, swordP, { m: 0.7 }); bx(0.25, 0.25, 0.7, 0x5a3a22, 0, 0, -0.15, swordP);
    const sh = new T.Group(); sh.position.set(-0.6, -1.2, 0); L.larm.add(sh); bx(0.2, 1.6, 1.4, 0xc0503a, 0, 0, 0, sh); bx(0.24, 0.5, 0.5, 0xffcc33, -0.05, 0, 0, sh, { m: 0.7 });
    const helm = new T.Group(); L.head.add(helm); bx(1.4, 0.5, 1.4, 0xb8c0d0, 0, 1.3, 0, helm, { m: 0.6, r: 0.3 }); bx(0.2, 0.6, 1.2, 0xe53950, 0, 1.75, 0, helm);
    shadow = blobShadow(0.6); G.scene.add(shadow);
    B = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, r: 0.45, h: 1.8 };
    solids = [solid(0, -0.5, 0, 80, 1, 80)];
    cam = orbitCam(G, { dist: 14, pitch: 0.62, min: 4, max: 30, height: 1.4 }); cam.enabled = false;
    mons = []; pickups = [];
    kon('atk', attack); kon('jump', roll); kon('b3', rageBlast);
    G.camera.position.set(18, 16, 22); G.camera.lookAt(0, 0, 0);
  },
  start() { rage = 0; rageT = 0;
    for (const m of mons) { world.remove(m.g); world.remove(m.shadow); if (m.tele) world.remove(m.tele); } for (const p of pickups) world.remove(p.g);
    mons = []; pickups = []; hp = 100; wave = 0; phase = 'calm'; phaseT = 2.5; toSpawn = []; spawnT = 0; score = 0; comboN = 0; comboT = 0; swingT = 0; rollT = 0; rollCd = 0; hurtT = 0; bossRef = null;
    Object.assign(B, { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0 }); fx.clear(); cam.enabled = true; cam.snap(0, 0.62, 14); toast('Enter the arena!', 1300);
  },
  idle(g, dt, t) { G.camera.position.set(Math.sin(t * 0.12) * 26, 16, Math.cos(t * 0.12) * 26); G.camera.lookAt(0, 0, 0); fx.update(dt); for (const tc of torches) tc.fl.scale.y = 0.8 + Math.random() * 0.4; },
  update(g, dt, t) {
    comboT -= dt; swingT -= dt; rollCd -= dt; hurtT -= dt;
    if (phase === 'calm') { phaseT -= dt; if (phaseT <= 0) { wave++; phase = 'wave'; toSpawn = [];
        if (wave % 5 === 0) { toSpawn.push('boss'); for (let i = 0; i < 2; i++) toSpawn.push('slime'); }
        else for (let i = 0; i < 3 + wave * 2; i++) toSpawn.push(wave >= 2 && Math.random() < 0.35 ? 'skel' : wave >= 3 && Math.random() < 0.2 ? 'big' : 'slime');
        spawnT = 0; if (wave % 5) toast('Wave ' + wave, 1100); } }
    else { spawnT -= dt; if (toSpawn.length && spawnT <= 0 && mons.length < 14) { spawn(toSpawn.shift()); spawnT = Math.max(0.45, 1.3 - wave * 0.06); }
      if (!toSpawn.length && !mons.length) { phase = 'calm'; phaseT = 4; score += wave * 30; toast('Wave ' + wave + ' cleared!', 1300); if (hp < 100) hp = Math.min(100, hp + 15); } }
    // hero
    const [ix, iz] = kinput(G), [mx, mz] = cam.move(ix, iz);
    if (rollT > 0) { rollT -= dt; B.vx = rollDir[0] * 15; B.vz = rollDir[1] * 15; if (Math.random() < 0.5) fx.burst(B.x, 0.2, B.z, 0xd8c39a, 1, 1.5, 0.3, 0.4, -2); }
    else { const sp = swingT > 0 ? 3 : 7.5; B.vx = lerp(B.vx, mx * sp, Math.min(1, dt * 12)); B.vz = lerp(B.vz, mz * sp, Math.min(1, dt * 12)); if (Math.hypot(mx, mz) > 0.1 && swingT <= 0) hero.rotation.y = angLerp(hero.rotation.y, Math.atan2(mx, mz), Math.min(1, dt * 14)); }
    phys(B, solids, dt, -30); const rr = Math.hypot(B.x, B.z); if (rr > AR) { B.x *= AR / rr; B.z *= AR / rr; }
    hero.position.set(B.x, B.y, B.z);
    const rig = hero.userData.rig, L = rig.userData.limbs;
    heroAnim(hero, Math.hypot(B.vx, B.vz) > 1 ? 'walk' : 'idle', t, dt);
    if (rollT > 0) { rig.rotation.x = (1 - rollT / 0.36) * TAU; rig.position.y = 0.9 * Math.sin((1 - rollT / 0.36) * Math.PI) * 0.6; rig.scale.setScalar(0.3); } else { rig.rotation.x = 0; rig.position.y = 0; rig.scale.setScalar(0.35); }
    if (swingT > 0) { const k = 1 - swingT / (swingKind === 3 ? 0.42 : 0.28);
      if (swingKind === 1) { L.rarm.rotation.x = -1.6; L.rarm.rotation.z = -1.4 + k * 2.6; } else if (swingKind === 2) { L.rarm.rotation.x = -1.6; L.rarm.rotation.z = 1.2 - k * 2.6; } else { L.rarm.rotation.x = -1.5; L.rarm.rotation.z = -1.2; rig.rotation.y = k * TAU; } }
    else { rig.rotation.y = 0; L.rarm.rotation.x = Math.min(L.rarm.rotation.x, -0.5); }
    L.larm.rotation.x = -0.9; L.larm.rotation.z = 0.3;
    shadow.position.set(B.x, 0.03, B.z);
    slash.material.opacity = Math.max(0, slash.material.opacity - dt * 3.5); slash.position.set(B.x, 1.1, B.z); if (slash.userData.full) slash.rotation.z += dt * 18;
    // monsters
    for (let n = mons.length - 1; n >= 0; n--) { const m = mons[n], u = m.g.userData; m.flash -= dt; m.hitT -= dt; m.kb -= dt;
      const dx = B.x - m.x, dz = B.z - m.z, d = Math.hypot(dx, dz) || 1; let tx = dx / d, tz = dz / d;
      for (const o of mons) if (o !== m) { const ex = m.x - o.x, ez = m.z - o.z, e = Math.hypot(ex, ez); if (e < m.r + o.r && e > 0.01) { tx += ex / e * 0.7; tz += ez / e * 0.7; } }
      let sp = m.spd, slimeLike = m.kind === 'slime' || m.kind === 'big' || m.kind === 'mini' || m.boss === 'king';
      if (m.boss) { // boss pattern: chase, then telegraphed slam at the player's spot, sometimes a charge
        m.actT -= dt;
        if (!m.act && m.actT <= 0) { m.act = Math.random() < 0.6 ? 'slam' : 'charge'; m.actT = m.act === 'slam' ? 1.1 : 0.7; if (m.act === 'slam') { m.tx = B.x; m.tz = B.z; m.tele = ring(3.6); m.tele.position.set(m.tx, 0.05, m.tz); world.add(m.tele); m.sx = m.x; m.sz = m.z; } else { m.cdx = tx; m.cdz = tz; } }
        if (m.act === 'slam') { const k = 1 - m.actT / 1.1; sp = 0; m.tele.material.opacity = 0.25 + k * 0.4; m.tele.scale.setScalar(0.3 + k * 0.7); m.x = lerp(m.sx, m.tx, k); m.z = lerp(m.sz, m.tz, k); m.y = Math.sin(k * Math.PI) * 6;
          if (m.actT <= 0) { m.y = 0; world.remove(m.tele); m.tele = null; m.act = null; m.actT = rand(1.6, 2.8); fx.burst(m.x, 0.4, m.z, m.boss === 'king' ? 0x9b4dff : 0xd8c39a, 30, 8, 0.35, 0.8); if (Math.hypot(B.x - m.x, B.z - m.z) < 3.8) hurt(m.dmg);
            if (m.boss === 'king' && mons.length < 10) for (let i = 0; i < 2; i++) { const s = spawn('mini'); s.x = m.x + rand(-2, 2); s.z = m.z + rand(-2, 2); } } }
        else if (m.act === 'charge') { if (m.actT > 0.35) { sp = 0; m.flash = Math.sin(t * 40) > 0 ? 0.05 : 0; } else { tx = m.cdx; tz = m.cdz; sp = 16; } if (m.actT <= 0) { m.act = null; m.actT = rand(1.4, 2.4); } if (m.actT < 0.35 && d < m.r + 0.9 && m.hitT <= 0) { hurt(18); m.hitT = 0.6; } }
        else if (m.actT > 3.5) m.actT = 3;
      } else if (m.kind === 'skel') {
        if (m.wind > 0) { m.wind -= dt; sp = 0; u.arm.rotation.x = -2.6; m.flash = Math.sin(t * 30) > 0.3 ? 0.04 : 0; if (m.wind <= 0) { u.arm.rotation.x = 1; if (d < 2.6 && m.kb <= 0) hurt(m.dmg); m.hitT = 1.2; fx.burst(m.x + tx * 1.3, 0.6, m.z + tz * 1.3, 0xd8c39a, 6, 3, 0.2, 0.4); } }
        else { u.arm.rotation.x = lerp(u.arm.rotation.x, 0, dt * 5); if (d < 2.2 && m.hitT <= 0) m.wind = 0.55; if (d < 1.6) sp = 0; }
      } else { // slimes hop
        m.hop -= dt; if (m.hop <= 0 && m.y <= 0.01) { m.hop = rand(0.5, 0.9); m.vy = 7; } if (m.y > 0.01 || m.vy > 0) { m.vy -= 25 * dt; m.y = Math.max(0, m.y + m.vy * dt); if (m.y <= 0) { m.vy = 0; m.squash = 0.2; } } else sp *= 0.15;
        if (d < m.r + 0.7 && m.hitT <= 0) { hurt(m.dmg); m.hitT = 0.9; } }
      if (m.kb > 0) sp = 0;
      if (m.act !== 'slam') { m.vx = lerp(m.vx, tx * sp, dt * (m.kb > 0 ? 1.5 : 6)); m.vz = lerp(m.vz, tz * sp, dt * (m.kb > 0 ? 1.5 : 6)); m.x += m.vx * dt; m.z += m.vz * dt; }
      const mr = Math.hypot(m.x, m.z); if (mr > AR) { m.x *= AR / mr; m.z *= AR / mr; }
      m.g.position.set(m.x, m.y, m.z); m.g.rotation.y = angLerp(m.g.rotation.y, Math.atan2(dx, dz), dt * 6);
      if (slimeLike) { m.squash = (m.squash || 0) - dt; const sq = m.squash > 0 ? 1 - m.squash : 1; m.g.scale.set(1 + (1 - sq) * 0.6, sq * (m.vy > 0 ? 1.15 : 1), 1 + (1 - sq) * 0.6); m.g.userData.body.material.emissive.setHex(m.flash > 0 ? 0xffffff : 0x000000); }
      else { u.legs[0].rotation.x = Math.sin(t * 10 + m.ph) * 0.6 * (sp > 0 ? 1 : 0); u.legs[1].rotation.x = -u.legs[0].rotation.x; u.b.position.y = Math.abs(Math.sin(t * 10 + m.ph)) * 0.08; for (const mt of u.mats) mt.emissive.setHex(m.flash > 0 ? 0xffffff : 0x000000); }
      m.shadow.position.set(m.x, 0.03, m.z); m.shadow.scale.setScalar(m.r * 1.1 * clamp(1 - m.y * 0.08, 0.4, 1)); if (m.ring) setHp(m.ring, m.hp / m.max, G.camera);
      if (m.hp <= 0) { const c = m.kind === 'skel' || m.boss === 'colossus' ? 0xf1ead8 : m.boss ? 0x9b4dff : 0x5fd35a; fx.burst(m.x, 1, m.z, c, m.boss ? 40 : 16, m.boss ? 9 : 5, 0.3, 0.8); world.remove(m.g); world.remove(m.shadow); if (m.tele) world.remove(m.tele); mons.splice(n, 1);
        const pts = m.boss ? 300 : m.kind === 'big' ? 30 : m.kind === 'skel' ? 25 : m.kind === 'mini' ? 5 : 10; score += pts; G.fx.pop('+' + pts, m.x, m.h + 1, m.z, '#ffd23f'); G.fx.sfx(m.boss ? 'win' : 'coin'); if (m.boss) { bossRef = null; toast('Boss defeated!<small>+300</small>', 1600); G.fx.shake(1.5); G.fx.flash('#ffd23f', 0.35); }
        if (m.kind === 'big') for (let i = 0; i < 2; i++) { const s = spawn('mini'); s.x = m.x + rand(-1, 1); s.z = m.z + rand(-1, 1); }
        if (Math.random() < (m.boss ? 1 : 0.12)) { const g2 = new T.Group(); g2.position.set(m.x, 0.8, m.z); world.add(g2); for (const sx of [-1, 1]) { const s = new T.Mesh(new T.SphereGeometry(0.28, 12, 10), M.mat(0xff3b5c, { e: 0xff2040, ei: 0.4 })); s.position.set(sx * 0.2, 0.1, 0); g2.add(s); } const c2 = new T.Mesh(new T.ConeGeometry(0.47, 0.5, 12), M.mat(0xff3b5c, { e: 0xff2040, ei: 0.4 })); c2.rotation.x = Math.PI; c2.position.y = -0.22; g2.add(c2); pickups.push({ g: g2, x: m.x, z: m.z, t: 12 }); } } }
    for (let i = pickups.length - 1; i >= 0; i--) { const p = pickups[i]; p.t -= dt; p.g.rotation.y += dt * 2.5; p.g.position.y = 0.8 + Math.sin(t * 3 + i) * 0.15;
      if (Math.hypot(p.x - B.x, p.z - B.z) < 1.3) { hp = Math.min(100, hp + 25); toast('<small>+25 health</small>', 700); G.fx.sfx('power'); G.fx.pop('+25 HP', p.x, 2, p.z, '#ff6b8a'); fx.burst(p.x, 1, p.z, 0xff3b5c, 10, 3, 0.18, 0.5); world.remove(p.g); pickups.splice(i, 1); } else if (p.t <= 0) { world.remove(p.g); pickups.splice(i, 1); } }
    for (const tc of torches) { tc.fl.scale.y = 0.8 + Math.random() * 0.4; if (Math.random() < dt * 3) fx.burst(tc.x, 7.5, tc.z, 0xffb02e, 1, 0.8, 0.15, 0.6, 3); }
    fx.update(dt);
    if (hp <= 0) { hp = 0; G.over(score, `Fell on wave ${wave}`); }
    cam.update(dt, B.x, 0, B.z); G.sunFollow(B.x, B.z);
    const bb = bossRef && bossRef.hp > 0 ? `<div class="k-row">${bossRef.boss === 'king' ? 'King Slime' : 'Cube Colossus'} ${bar(bossRef.hp / bossRef.max, '#b04dff', 170)}</div>` : '';
    hud(`<div class="k-row"><span class="k-pill">${phase === 'calm' ? 'Next wave ' + Math.ceil(phaseT) : 'Wave ' + wave + ' · ' + (mons.length + toSpawn.length) + ' left'}</span>${comboT > 0 && comboN > 1 ? `<span class="k-pill" style="color:#ffd23f">Combo ${comboN}</span>` : ''}</div><div class="k-row">${bar(hp / 100, hp < 30 ? '#ff3b3b' : '#3fd65a', 150)}</div><div class="k-row"><span class="k-pill" style="color:${rage >= 100 ? '#ffd23f' : '#ffb07a'}">${rage >= 100 ? 'RAGE READY [Q]' : 'Rage'} ${bar(rage / 100, '#ff7a1a', 80)}</span></div>${bb}`);
    if (K.btn.b3) K.btn.b3.style.opacity = rage >= 100 ? 1 : 0.45;
    if (rageT > 0) { rageT -= dt; } hero.userData.rig.scale.setScalar(0.35 * (rage >= 100 ? 1 + Math.sin(t * 10) * 0.03 : 1));
    G.setScore(score);
    window.__g = { kill: () => { hp = 0; rollT = 0; hurtT = 0; }, wave: w => { wave = w - 1; phaseT = 0; } };
    window.__dbg = { wave, mons: mons.length, hp: Math.round(hp), score, boss: bossRef ? bossRef.hp : null };
  },
});
