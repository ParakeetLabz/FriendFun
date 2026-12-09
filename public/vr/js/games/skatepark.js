// Skate Park — 90 seconds to land the biggest combos: ramps, quarter pipes, rails, flips, spins and grabs.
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
const PR = 4, QZ = 22, EW = 27;
const kickers = [{ x: -14, z: 0, w: 3, l: 3, h: 1.3, dir: [0, 1] }, { x: 14, z: 8, w: 3, l: 3, h: 1.3, dir: [0, -1] }, { x: 0, z: -12, w: 3, l: 3.2, h: 1.5, dir: [1, 0] }, { x: -18, z: -14, w: 3, l: 3, h: 1.1, dir: [1, 0] }];
const FB = { x0: -4, x1: 4, z0: 3, z1: 9, h: 1.2, r: 2.4 };
const rails = [{ a: [-11, 14.5], b: [7, 14.5], y: 0.85, name: 'Rail' }, { a: [14, -5], b: [14, -17], y: 0.75, name: 'Ledge', ledge: true }, { a: [-1.5, 6], b: [1.5, 6], y: 1.75, name: 'Box rail' }, { a: [-20, 4], b: [-20, 12], y: 0.8, name: 'Rail' }];
let G, cam, fx, sk, board, rider, world, stars, sh;
const P = { x: 0, z: 0, y: 0, vx: 0, vz: 0, vy: 0, h: 0, mode: 'ground', vyg: 0, vert: 0, grind: null, gdir: 1, gu: 0, bail: 0 };
let timeLeft, score, combo, comboList, flipT, flipN, spinT, spinTotal, grabT, grabbing, airT, maxAirY, msgT;
function H(x, z) {
  let h = 0;
  for (const s of [1, -1]) { const d = s * z - QZ; if (d > 0) h = Math.max(h, d >= PR * 0.985 ? PR : PR - Math.sqrt(PR * PR - d * d)); }
  for (const k of kickers) { const lx = x - k.x, lz = z - k.z, along = lx * k.dir[0] + lz * k.dir[1], side = Math.abs(lx * k.dir[1] - lz * k.dir[0]);
    if (side < k.w / 2 && along > -k.l / 2 && along < k.l / 2) h = Math.max(h, (along + k.l / 2) / k.l * k.h); }
  if (z > FB.z0 && z < FB.z1 && x > FB.x0 && x < FB.x1) { const t = x < FB.x0 + FB.r ? (x - FB.x0) / FB.r : x > FB.x1 - FB.r ? (FB.x1 - x) / FB.r : 1; h = Math.max(h, t * FB.h); }
  return h;
}
const obstacles = []; // AABBs the skater bounces off when rolling (ledge box, rail posts)
function grad(x, z) { const e = 0.05; return [(H(x + e, z) - H(x - e, z)) / (2 * e), (H(x, z + e) - H(x, z - e)) / (2 * e)]; }
function concreteTex() {
  const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d'); g.fillStyle = '#c9ccd4'; g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 1500; i++) { g.fillStyle = Math.random() < 0.5 ? 'rgba(255,255,255,.18)' : 'rgba(0,0,0,.07)'; g.fillRect(Math.random() * 256, Math.random() * 256, 2, 2); }
  g.strokeStyle = 'rgba(80,85,100,.35)'; g.lineWidth = 2; g.strokeRect(1, 1, 254, 254);
  const t = new T.CanvasTexture(c); t.wrapS = t.wrapT = 1000; t.repeat.set(10, 10); t.colorSpace = T.SRGBColorSpace; return t;
}
function heightMesh(x0, x1, z0, z1, nx, nz, color) { // sample H into a mesh
  const g = new T.PlaneGeometry(x1 - x0, z1 - z0, nx, nz); g.rotateX(-Math.PI / 2); g.translate((x0 + x1) / 2, 0, (z0 + z1) / 2);
  const p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, H(p.getX(i), p.getZ(i)) + 0.01); g.computeVertexNormals();
  const m = new T.Mesh(g, M.mat(color, { r: 0.8 })); m.receiveShadow = true; world.add(m); return m;
}
function buildPark() {
  world = new T.Group(); G.scene.add(world);
  const fl = new T.Mesh(new T.PlaneGeometry(70, 70), new T.MeshStandardMaterial({ map: concreteTex(), roughness: 0.9 })); fl.rotation.x = -Math.PI / 2; fl.receiveShadow = true; world.add(fl);
  M.ground(world, 300, 300, 0x6fbf5a).position.y = -0.03;
  for (const s of [1, -1]) { const qm = heightMesh(-EW, EW, s > 0 ? QZ : -QZ - PR, s > 0 ? QZ + PR : -QZ, 30, 16, 0xa8b0c4);
    bx(EW * 2, PR, 4, 0x8a93a8, 0, PR / 2, s * (QZ + PR + 2), world); bx(EW * 2, 0.12, 4, 0x6b7085, 0, PR + 0.06, s * (QZ + PR + 2), world);
    const cop = new T.Mesh(new T.CylinderGeometry(0.12, 0.12, EW * 2, 10), M.mat(0xd0d6e2, { m: 0.8, r: 0.25 })); cop.rotation.z = Math.PI / 2; cop.position.set(0, PR + 0.05, s * (QZ + PR)); world.add(cop);
    for (let i = 0; i < 6; i++) bx(3.6, 1.2, 0.06, pick([0xff4f9a, 0x21d4c4, 0xffd23f, 0x7c5cff]), -20 + i * 8, PR + 1.2, s * (QZ + PR + 4) - s * 0.05, world, { e: 0x111111 }); }
  for (const k of kickers) { const ang = Math.atan2(k.dir[0], k.dir[1]); const m = heightMesh(k.x - 2.2, k.x + 2.2, k.z - 2.2, k.z + 2.2, 12, 12, 0xff9a3c); for (const sx of [-1, 1]) { const sd = bx(0.08, k.h, k.l, 0xc06a20, 0, 0, 0, world); sd.position.set(k.x + k.dir[1] * sx * k.w / 2 + k.dir[0] * k.l * 0.2, k.h / 2 * 0.8, k.z - k.dir[0] * sx * k.w / 2 + k.dir[1] * k.l * 0.2); sd.rotation.y = ang; sd.scale.y = 0.8; } }
  heightMesh(FB.x0, FB.x1, FB.z0, FB.z1, 16, 4, 0x7c9cff); for (const z of [FB.z0, FB.z1]) bx(FB.x1 - FB.x0 - 0.4, FB.h, 0.1, 0x5a6fcc, 0, FB.h / 2, z, world); obstacles.push({ x: 0, z: (FB.z0 + FB.z1) / 2, hw: 4, hd: 3, top: FB.h, fb: true });
  for (const r of rails) { const dx = r.b[0] - r.a[0], dz = r.b[1] - r.a[1], l = Math.hypot(dx, dz), cx = (r.a[0] + r.b[0]) / 2, cz = (r.a[1] + r.b[1]) / 2, ang = Math.atan2(dx, dz);
    if (r.ledge) { const m = bx(1.2, r.y, l, 0x9aa3b5, cx + Math.cos(ang) * 0.6, r.y / 2, cz - Math.sin(ang) * 0.6, world); m.rotation.y = ang; const e = new T.Mesh(new T.BoxGeometry(0.1, 0.1, l), M.mat(0xd0d6e2, { m: 0.8 })); e.position.set(cx, r.y, cz); e.rotation.y = ang; world.add(e);
      obstacles.push({ x: cx + 0.6, z: cz, hw: 0.6, hd: l / 2, top: r.y }); }
    else { const p = new T.Mesh(new T.CylinderGeometry(0.08, 0.08, l, 10), M.mat(0xe8ecf5, { m: 0.85, r: 0.2 })); p.rotation.x = Math.PI / 2; p.rotation.y = ang; p.position.set(cx, r.y, cz); world.add(p);
      if (r.y < 1.5) for (const t of [0.1, 0.5, 0.9]) { const px = r.a[0] + dx * t, pz = r.a[1] + dz * t; bx(0.12, r.y, 0.12, 0x6b7085, px, r.y / 2, pz, world); obstacles.push({ x: px, z: pz, hw: 0.15, hd: 0.15, top: r.y }); } } }
  for (const s of [-1, 1]) { bx(1, 1, QZ * 2 + 9, 0x8a93a8, s * (EW + 0.5), 0.5, 0, world); obstacles.push({ x: s * (EW + 0.5), z: 0, hw: 0.5, hd: QZ + 5, top: 9, wall: true }); }
  // decor: trees, benches, graffiti-ish blocks, light towers
  M.scatter(world, 'tree', 30, { area: [70, 70], avoid: (x, z) => Math.abs(x) < EW + 3 && Math.abs(z) < QZ + 9, scale: 1.6 });
  for (const s of [-1, 1]) for (const z of [-15, 0, 15]) { const t = new T.Group(); t.position.set(s * (EW + 4), 0, z); world.add(t); bx(0.3, 9, 0.3, 0x2a3040, 0, 4.5, 0, t); bx(1.4, 0.6, 0.5, 0xfff6c0, 0, 9, 0, t, { e: 0xfff0a0, ei: 1 }); }
  for (const z of [-8, 8]) { const b = new T.Group(); b.position.set(-EW - 2.5, 0, z); world.add(b); bx(0.8, 0.12, 2.4, 0xb07a45, 0, 0.6, 0, b); for (const zz of [-1, 1]) bx(0.7, 0.6, 0.12, 0x2a3040, 0, 0.3, zz, b); }
  cloudDeck(G, 10, 120, 35, 55, 4, 7);
}
function buildSkater() {
  sk = new T.Group(); G.scene.add(sk);
  const tilt = new T.Group(); sk.add(tilt); sk.userData.tilt = tilt;
  const spin = new T.Group(); tilt.add(spin); sk.userData.spin = spin;
  board = new T.Group(); board.position.y = 0.2; spin.add(board);
  const deck = new T.Group(); board.add(deck); board.userData.deck = deck;
  bx(0.62, 0.08, 1.7, 0xff4f9a, 0, 0.1, 0, deck); bx(0.6, 0.02, 1.68, 0x1a1a22, 0, 0.15, 0, deck);
  for (const s of [-1, 1]) { const tl = bx(0.62, 0.08, 0.4, 0xff4f9a, 0, 0.15, s * 1.0, deck); tl.rotation.x = -s * 0.35; bx(0.5, 0.06, 0.12, 0xd0d6e2, 0, 0.02, s * 0.6, deck, { m: 0.7 });
    for (const sx of [-1, 1]) { const w = new T.Mesh(new T.CylinderGeometry(0.09, 0.09, 0.09, 10), M.mat(0xfff2a0)); w.rotation.z = Math.PI / 2; w.position.set(sx * 0.28, -0.06, s * 0.6); deck.add(w); } }
  rider = makeHero({ torso: '#7c5cff', lleg: '#2a3566', rleg: '#2a3566', head: '#c68642', larm: '#c68642', rarm: '#c68642' }, 0.3); rider.rotation.y = Math.PI / 2; rider.position.y = 0.36; spin.add(rider);
  const cap = new T.Group(); rider.userData.rig.userData.limbs.head.add(cap); bx(1.35, 0.35, 1.35, 0xff4f9a, 0, 1.25, 0, cap); bx(1.0, 0.12, 0.8, 0xff4f9a, 0, 1.12, 0.8, cap);
  sh = blobShadow(0.8); G.scene.add(sh);
}
let pushCd = 0;
function addTrick(name, pts) { combo += pts; comboList.push(name); msgT = 1.6; G.fx.sfx(comboList.length > 2 ? 'combo' : 'select'); if (comboList.length > 1) G.fx.combo(comboList.length); G.fx.pop(name, P.x, P.y + 2.6, P.z, '#ffd23f'); }
function bank() {
  if (!comboList.length) return; const mult = comboList.length, tot = Math.round(combo * mult); score += tot; G.fx.sfx(mult > 2 ? 'power' : 'coin'); if (mult > 2) { G.fx.shake(0.5); G.fx.flash('#ffd23f', 0.18); } G.fx.combo(0);
  toast(tot + `<small>${comboList.slice(-4).join(' + ')}${mult > 1 ? ' · x' + mult : ''}</small>`, 1300); fx.burst(P.x, P.y + 2, P.z, 0xffd23f, 10, 4, 0.2, 0.6);
  combo = 0; comboList = [];
}
function bailOut() {
  G.fx.sfx('hurt'); G.fx.shake(1); G.fx.buzz(90); G.fx.combo(0); P.mode = 'bail'; P.bail = 1.3; P.vx *= 0.2; P.vz *= 0.2; P.vy = 0; if (comboList.length) toast('BAIL!<small>combo lost</small>', 1000); combo = 0; comboList = [];
  fx.burst(P.x, P.y + 0.5, P.z, 0xdedede, 10, 3, 0.25, 0.6); flipT = spinT = 0; grabbing = false;
}
function goAir(vy) { P.mode = 'air'; P.vy = vy; airT = 0; maxAirY = P.y; flipN = 0; spinTotal = 0; }
function ollie() {
  if (P.mode === 'ground') { G.fx.sfx('jump'); goAir(8.5 + Math.max(0, P.vyg) * 0.4); fx.burst(P.x, P.y + 0.1, P.z, 0xdedede, 5, 2, 0.15, 0.35, -2); }
  else if (P.mode === 'grind') { goAir(8); }
}
function landCheck() {
  const sa = spinTotal % Math.PI, midSpin = spinT > 0 && spinT < 0.32, midFlip = flipT > 0.12;
  if (midFlip || midSpin) { bailOut(); return; }
  if (maxAirY - H(P.x, P.z) > 3.2) addTrick('Big air', 120);
  if (comboList.length && P.mode !== 'grind') bank();
  P.mode = 'ground';
}
function placeStars() { for (const s of stars) if (!s.g.visible) { s.g.visible = true; const spots = [[-14, 3.5, 2.5], [14, 3.5, 5.5], [3, 4, -12], [0, 4.5, 6], [-2, 6, 24], [10, 6, -24], [-15, 6, -24], [12, 6, 24], [-20, 3.5, -10], [-4, 2.8, 14.5]]; const p = pick(spots); s.g.position.set(p[0], p[1], p[2]); } }
game({
  id: 'skatepark', title: 'Skate Park', sky: 0x7fc4ff, fog: [60, 200], fov: 62,
  howto: '90 seconds in the park. Roll into kickers and quarter pipes to launch, then FLIP, SPIN and GRAB in the air. Land clean to bank the combo (more tricks = bigger multiplier) — land mid-trick and you bail. Ollie onto rails to grind. Grab the floating stars for bonus points. Kick-push (Shift / PUSH) for a burst of speed.<br><b>Steer:</b> joystick / WASD · <b>Ollie:</b> Space · <b>Flip:</b> F · <b>Spin:</b> E · <b>Grab:</b> Q · <b>Push:</b> Shift',
  keys: '[WASD] steer · [Space] ollie · [F] flip · [E] spin · hold [Q] grab · [Shift] push · mouse look',
  init(g) {
    G = g; kit(G, { buttons: [{ k: 'b3', t: 'GRAB' }, { k: 'b2', t: 'SPIN', cls: 'alt' }, { k: 'atk', t: 'FLIP', cls: 'alt' }, { k: 'push', t: 'PUSH', cls: 'alt' }, { k: 'jump', t: 'OLLIE', cls: 'big' }], keys: { ShiftLeft: 'push', ShiftRight: 'push' }, help: 'WASD steer · Space ollie · F flip · E spin · hold Q grab · Shift push · mouse look' });
    skyDome(G, 0x3d8fe8, 0xbfe6ff, 0xe8f6ff);
    buildPark(); buildSkater(); fx = makeFX(G.scene, 160);
    stars = []; for (let i = 0; i < 4; i++) { const g2 = new T.Group(); const s = M.gem(0xffd23f); s.scale.setScalar(1.6); g2.add(s); const r = new T.Mesh(new T.TorusGeometry(0.9, 0.06, 6, 24), new T.MeshBasicMaterial({ color: 0xfff2a0 })); g2.add(r); g2.visible = false; G.scene.add(g2); stars.push({ g: g2 }); }
    cam = orbitCam(G, { dist: 11, pitch: 0.35, min: 4, max: 30, height: 1.4, autoBehind: true, shiftLock: false }); cam.enabled = false;
    kon('jump', ollie);
    kon('push', () => { if (P.mode !== 'ground' || pushCd > 0) return; pushCd = 1.2; const sp = Math.hypot(P.vx, P.vz), a = sp > 0.5 ? Math.atan2(P.vx, P.vz) : P.h, ns = Math.min(16, sp + 6); P.vx = Math.sin(a) * ns; P.vz = Math.cos(a) * ns; G.fx.sfx('dash'); fx.burst(P.x, P.y + 0.1, P.z, 0xdedede, 8, 3, 0.18, 0.4, -2); });
    kon('atk', () => { if (P.mode === 'air' && flipT <= 0) { flipT = 0.42; flipN++; addTrick(flipN % 2 ? 'Kickflip' : 'Heelflip', 100); } });
    kon('b2', () => { if (P.mode === 'air' && spinT <= 0) { spinT = 0.4; spinTotal += Math.PI; const deg = Math.round(spinTotal / Math.PI) * 180; addTrick(deg + ' spin', deg >= 540 ? 300 : deg >= 360 ? 200 : 150); } });
    G.camera.position.set(30, 24, 34); G.camera.lookAt(0, 0, 0);
  },
  start() {
    Object.assign(P, { x: 0, z: -18, y: 0, vx: 0, vz: 6, vy: 0, h: 0, mode: 'ground', vyg: 0, vert: 0, grind: null, bail: 0 });
    timeLeft = 90; score = 0; combo = 0; comboList = []; flipT = spinT = grabT = 0; grabbing = false; msgT = 0; spinTotal = 0;
    for (const s of stars) s.g.visible = false; placeStars(); placeStars(); fx.clear(); cam.enabled = true; cam.snap(Math.PI, 0.35, 11); toast('Skate!<small>90 seconds</small>', 1200);
  },
  idle(g, dt, t) { G.camera.position.set(Math.sin(t * 0.1) * 40, 22, Math.cos(t * 0.1) * 40); G.camera.lookAt(0, 0, 0); },
  update(g, dt, t) {
    timeLeft -= dt; flipT -= dt; spinT -= dt; pushCd -= dt;
    const [ix, iz] = kinput(G), [mx, mz] = cam.move(ix, iz), mag = Math.hypot(mx, mz);
    const spd = Math.hypot(P.vx, P.vz);
    if (P.mode === 'ground') {
      const ho = H(P.x, P.z);
      if (mag > 0.2) { const want = Math.atan2(mx, mz), cur = spd > 0.5 ? Math.atan2(P.vx, P.vz) : P.h, back = Math.abs(wrapA(want - cur)) > 2.6 && spd > 3;
        if (!back) { const na = angLerp(cur, want, Math.min(1, dt * 3.2)); const ns = Math.min(14, spd + mag * 9 * dt * (spd < 13 ? 1 : 0)); P.vx = Math.sin(na) * ns; P.vz = Math.cos(na) * ns; }
        else { P.vx *= 1 - dt * 2.5; P.vz *= 1 - dt * 2.5; } }
      const [gx, gz] = grad(P.x, P.z), gg = 1 + gx * gx + gz * gz; P.vx += -22 * gx / gg * dt; P.vz += -22 * gz / gg * dt;
      P.vx *= 1 - dt * 0.12; P.vz *= 1 - dt * 0.12;
      let nx = P.x + P.vx * dt, nz = P.z + P.vz * dt;
      for (const o of obstacles) if (Math.abs(nx - o.x) < o.hw + 0.4 && Math.abs(nz - o.z) < o.hd + 0.4 && !(o.fb && H(nx, nz) > 0.05)) { if (Math.abs(P.x - o.x) >= o.hw + 0.4) { P.vx *= -0.5; nx = P.x; } else { P.vz *= -0.5; nz = P.z; } }
      // forced vertical launch off the quarter pipes
      for (const s of [1, -1]) { const d = s * nz - QZ; if (d > PR * 0.86 && s * P.vz > 0) { P.vert = s; const vin = Math.abs(P.vz); P.vz = 0; nz = s * (QZ + PR * 0.86); P.x = nx; P.z = nz; P.y = H(nx, nz); goAir(vin * 1.05 + 1); maxAirY = P.y; } }
      if (P.mode === 'ground') {
        const hn = H(nx, nz), vyg = (hn - ho) / dt;
        if (hn - ho > 0.35) { P.vx *= -0.4; P.vz *= -0.4; }
        else { P.x = nx; P.z = nz;
          if (hn - ho < -0.25 || (P.vyg > 2 && vyg < P.vyg * 0.4)) { goAir(Math.max(0, P.vyg)); }
          else { P.y = hn; P.vyg = vyg; } }
      }
      if (Math.abs(P.vz) < 0.01 && Math.abs(P.vx) < 0.01) P.vyg = 0;
    } else if (P.mode === 'air') {
      airT += dt; P.vy -= 22 * dt; P.x += P.vx * dt; P.z += P.vz * dt; P.y += P.vy * dt; maxAirY = Math.max(maxAirY, P.y);
      if (mag > 0.2) { P.vx += mx * 3 * dt; P.vz += mz * 3 * dt; }
      grabbing = kheld('b3'); if (grabbing) { grabT += dt; if (grabT > 0.3) { grabT = 0; addTrick(comboList.includes('Grab') ? 'Grab+' : 'Grab', 60); } }
      for (const o of obstacles) if (o.wall && Math.abs(P.x - o.x) < o.hw + 0.4) { P.x = o.x - Math.sign(o.x) * (o.hw + 0.41); P.vx *= -0.5; }
      if (Math.abs(P.z) > QZ + PR + 0.2) { P.z = Math.sign(P.z) * (QZ + PR); P.vz = -P.vz * 0.3; }
      // rails
      if (P.vy < 0) for (const r of rails) { const ax = r.b[0] - r.a[0], az = r.b[1] - r.a[1], l2 = ax * ax + az * az, u = clamp(((P.x - r.a[0]) * ax + (P.z - r.a[1]) * az) / l2, 0, 1);
        const cx = r.a[0] + ax * u, cz = r.a[1] + az * u; if (u > 0.02 && u < 0.98 && Math.hypot(P.x - cx, P.z - cz) < 0.7 && P.y < r.y + 0.6 && P.y > r.y - 0.4) {
          const l = Math.sqrt(l2), dx = ax / l, dz = az / l, along = P.vx * dx + P.vz * dz; P.mode = 'grind'; P.grind = r; P.gu = u; P.gdir = along >= 0 ? 1 : -1; P.gs = Math.max(7, Math.abs(along)); P.y = r.y; grabbing = false;
          if (flipT > 0.12 || (spinT > 0 && spinT < 0.32)) { bailOut(); break; }
          addTrick(r.name + ' grind', 80); grabT = 0; break; } }
      const hg = H(P.x, P.z);
      if (P.mode === 'air' && P.y <= hg) {
        P.y = hg;
        if (P.vert) { const s = P.vert; P.vert = 0; P.vz = -s * (Math.abs(P.vy) * 0.95 + 1); P.vyg = 0; }
        else { const [gx, gz] = grad(P.x, P.z); if (Math.hypot(gx, gz) > 0.05) { const into = -(P.vx * gx + P.vz * gz); P.vx += gx * Math.min(0, P.vy) * 0.2; P.vz += gz * Math.min(0, P.vy) * 0.2; } P.vyg = 0; }
        P.vy = 0; landCheck(); if (P.mode === 'ground') fx.burst(P.x, P.y + 0.1, P.z, 0xdedede, 6, 2.5, 0.18, 0.4, -2);
      }
    } else if (P.mode === 'grind') {
      const r = P.grind, ax = r.b[0] - r.a[0], az = r.b[1] - r.a[1], l = Math.hypot(ax, az);
      P.gu += P.gdir * P.gs * dt / l; P.x = r.a[0] + ax * P.gu; P.z = r.a[1] + az * P.gu; P.y = r.y; P.vx = ax / l * P.gdir * P.gs; P.vz = az / l * P.gdir * P.gs;
      grabT += dt; if (grabT > 0.25) { grabT = 0; combo += 40; }
      if (Math.random() < 0.6) fx.burst(P.x, P.y, P.z, 0xffd27a, 1, 2.5, 0.1, 0.25);
      if (P.gu <= 0 || P.gu >= 1) goAir(3);
    } else if (P.mode === 'bail') {
      P.bail -= dt; P.vx *= 1 - dt * 3; P.vz *= 1 - dt * 3; P.x += P.vx * dt; P.z += P.vz * dt; P.y = H(P.x, P.z); if (P.bail <= 0) { P.mode = 'ground'; P.vyg = 0; }
    }
    // stars
    for (const s of stars) if (s.g.visible) { s.g.rotation.y += dt * 2; s.g.scale.setScalar(1 + Math.sin(t * 4) * 0.12); s.g.position.y += Math.sin(t * 2) * dt * 0.5; if (Math.hypot(P.x - s.g.position.x, P.z - s.g.position.z) < 1.6 && Math.abs(P.y + 1 - s.g.position.y) < 2) { s.g.visible = false; score += 250; toast('+250<small>star</small>', 800); G.fx.sfx('power'); G.fx.flash('#fff3a0', 0.15); fx.burst(s.g.position.x, s.g.position.y, s.g.position.z, 0xffd23f, 18, 5, 0.25, 0.8); placeStars(); } }
    // visuals
    const sp2 = Math.hypot(P.vx, P.vz); if (sp2 > 0.6 && P.mode !== 'bail') P.h = angLerp(P.h, Math.atan2(P.vx, P.vz), Math.min(1, dt * (P.mode === 'air' ? 2 : 10)));
    sk.position.set(P.x, P.y, P.z); sk.rotation.y = P.h;
    const tilt = sk.userData.tilt, spin = sk.userData.spin;
    if (P.mode === 'ground' || P.mode === 'bail') { const [gx, gz] = grad(P.x, P.z), n = new T.Vector3(-gx, 1, -gz).normalize(); const q = new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), n); const inv = new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), -P.h); const yq = new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), P.h); tilt.quaternion.slerp(inv.multiply(q).multiply(yq), Math.min(1, dt * 12)); }
    else tilt.quaternion.slerp(new T.Quaternion(), Math.min(1, dt * 6));
    const sTarget = spinT > 0 ? spinTotal - Math.PI * (spinT / 0.4) : spinTotal; spin.rotation.y = P.mode === 'air' || spinT > 0 ? sTarget : (spin.rotation.y = 0);
    if (P.mode !== 'air') spinTotal = 0;
    board.userData.deck.rotation.z = flipT > 0 ? (1 - flipT / 0.42) * TAU : 0;
    board.position.y = 0.2 + (grabbing ? 0.25 : 0);
    const L = rider.userData.rig.userData.limbs;
    if (P.mode === 'bail') { heroAnim(rider, 'fall', t, dt); rider.rotation.z = lerp(rider.rotation.z, 1.2, dt * 6); }
    else { rider.rotation.z = lerp(rider.rotation.z, 0, dt * 8); heroAnim(rider, P.mode === 'air' ? 'jump' : 'idle', t, dt);
      L.lleg.rotation.z = 0.35; L.rleg.rotation.z = -0.35; if (grabbing) { L.rarm.rotation.x = 0.6; L.lleg.rotation.x = -0.9; L.rleg.rotation.x = -0.9; }
      else if (P.mode === 'grind') { L.larm.rotation.z = 1.2; L.rarm.rotation.z = -1.2; } else if (P.mode === 'ground') { L.larm.rotation.z = 0.5; L.rarm.rotation.z = -0.5; } }
    sh.position.set(P.x, H(P.x, P.z) + 0.04, P.z); sh.scale.setScalar(clamp(0.9 - (P.y - H(P.x, P.z)) * 0.08, 0.3, 0.9));
    fx.update(dt);
    cam.update(dt, P.x, P.mode === 'air' ? lerp(P.y, H(P.x, P.z), 0.4) : P.y, P.z, P.h, sp2 > 2 && P.mode !== 'air');
    G.sunFollow(P.x, P.z);
    G.setScore(score);
    const cl = comboList.length ? `<div class="k-row"><span class="k-pill" style="color:#ffd23f">${comboList.slice(-3).join(' + ')} · ${Math.round(combo)} x${comboList.length}</span></div>` : '';
    hud(`<div class="k-row"><span class="k-pill" style="${timeLeft < 10 ? 'color:#ff6b6b' : ''}">${Math.max(0, Math.ceil(timeLeft))}s</span><span class="k-pill">${Math.round(sp2 * 3.6)} km/h</span></div>${cl}`);
    if (timeLeft <= 0) { if (P.mode === 'ground') bank(); G.over(score, "Time's up!"); }
    window.__dbg = { mode: P.mode, x: +P.x.toFixed(1), y: +P.y.toFixed(2), z: +P.z.toFixed(1), spd: +sp2.toFixed(1), combo: Math.round(combo), score };
    window.__g = { P, end: () => { timeLeft = 0; } };
  },
});
