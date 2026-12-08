// Lava Obby — three-stage parkour course over a lava sea. Fastest time wins.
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
const fmtT = s => { const m = Math.floor(s / 60), r = s - m * 60; return m + ':' + (r < 10 ? '0' : '') + r.toFixed(1); };
let G, cam, fx, hero, shadow, B, solids = [], movers = [], spinners = [], vanish = [], kills = [], cps = [], finish, lavaTex, course;
let coins = [], got = 0;
let time, deaths, cp, stage, jumpBuf, coyote, stun, done, lastSafe;
const STAGE_COL = [[0x2ed39a, 0x1f9d74], [0xa46bff, 0x6f3fd6], [0xffc23a, 0xe0802a]];
function lavaTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d');
  g.fillStyle = '#b3200c'; g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 70; i++) { const x = Math.random() * 256, y = Math.random() * 256, r = 8 + Math.random() * 34; const gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, i % 3 ? '#ffb02e' : '#fff07a'); gr.addColorStop(0.5, '#ff5a14'); gr.addColorStop(1, 'rgba(179,32,12,0)'); g.fillStyle = gr;
    for (const ox of [-256, 0, 256]) for (const oy of [-256, 0, 256]) { g.beginPath(); g.arc(x + ox, y + oy, r, 0, 7); g.fill(); } }
  g.strokeStyle = 'rgba(60,8,4,.55)'; g.lineWidth = 3; for (let i = 0; i < 5; i++) { g.beginPath(); let x = Math.random() * 256, y = Math.random() * 256; g.moveTo(x, y); for (let k = 0; k < 5; k++) { x += (Math.random() - 0.5) * 50; y += (Math.random() - 0.5) * 50; g.lineTo(x, y); } g.stroke(); }
  const t = new T.CanvasTexture(c); t.wrapS = t.wrapT = 1000; t.repeat.set(28, 28); t.colorSpace = T.SRGBColorSpace; return t;
}
function plat(w, h, d, x, y, z, col, opt = {}) { // y = top height
  const g = new T.Group(); g.position.set(x, y - h / 2, z); course.add(g);
  const mt = opt.own ? M.mat(col).clone() : M.mat(col);
  const m = new T.Mesh(M.rbox(w, h, d, 0.18), mt); m.castShadow = m.receiveShadow = true; g.add(m);
  const trim = new T.Mesh(M.rbox(w + 0.06, 0.16, d + 0.06, 0.06), opt.own ? M.mat(M.shade(col, 0.7)).clone() : M.mat(M.shade(col, 0.7))); trim.position.y = -h / 2 + 0.1; g.add(trim);
  if (w * d > 5) for (let i = 0; i < 3; i++) { const s = new T.Mesh(M.rbox(0.5, 0.06, 0.5, 0.02), M.mat(M.shade(col, 1.15))); s.position.set((Math.random() - 0.5) * (w - 1), h / 2 + 0.02, (Math.random() - 0.5) * (d - 1)); g.add(s); }
  if (opt.pillar) { const p = new T.Mesh(M.rbox(Math.min(w, d) * 0.45, y + 1, Math.min(w, d) * 0.45, 0.1), M.mat(0x3a2a33, { flat: true, r: 0.95 })); p.position.y = -h / 2 - (y + 1) / 2 + 0.2; g.add(p); }
  const s = solid(x, y - h / 2, z, w, h, d, { g, m, trim }); solids.push(s); return s;
}
function build() {
  if (course) { G.scene.remove(course); }
  course = new T.Group(); G.scene.add(course);
  solids = []; movers = []; spinners = []; vanish = []; kills = []; cps = [];
  let z = 0, y = 4, x = 0;
  const C = () => STAGE_COL[cps.length - 1] || STAGE_COL[0];
  const checkpoint = (label) => {
    z -= 2.6; const s = plat(7, 1.2, 6, 0, y, z - 3, 0x9aa3b5, { pillar: true });
    const pole = bx(0.18, 3.2, 0.18, 0xeeeeee, 2.6, y + 1.6, z - 3, course);
    const flag = bx(1.3, 0.8, 0.08, 0xd84a4a, 3.3, y + 2.8, z - 3, course, {}); flag.material = M.mat(0xd84a4a).clone();
    const cpo = { x: 0, y, z: z - 3, flag, idx: cps.length, label }; cps.push(cpo); z -= 6;
  };
  const stones = (n, gap, size = 2.2, dy = 0, wob = 2.2) => { for (let i = 0; i < n; i++) { z -= gap + size / 2; y += dy; x = (i % 2 ? 1 : -1) * wob * Math.random(); plat(size, 1, size, x, y, z, C()[i % 2], { pillar: true }); z -= size / 2; } x = 0; };
  const beam = (len, w = 0.9) => { z -= 2.4 + len / 2; plat(w, 0.7, len, 0, y, z, C()[1], { pillar: false }); z -= len / 2; };
  const mover = (amp, spd, axis = 'x', size = 3) => { z -= 2.6 + size / 2; const s = plat(size, 0.8, size, 0, y, z, C()[0]); s.home = [0, s.y, z]; movers.push({ s, amp, spd, axis, ph: Math.random() * 6 }); z -= size / 2 + (axis === 'z' ? amp : 0); };
  const lift = (dh, spd = 1) => { z -= 2.8 + 1.6; const s = plat(3.2, 0.8, 3.2, 0, y, z, 0xd7dbe6); s.home = [0, s.y, z]; movers.push({ s, amp: dh / 2, spd, axis: 'y', ph: -Math.PI / 2, off: dh / 2 }); y += dh; z -= 1.6; };
  const disappear = (n, gap = 2.2) => { for (let i = 0; i < n; i++) { z -= gap + 1.2; x = (i % 2 ? 1.6 : -1.6); const s = plat(2.4, 0.6, 2.4, x, y, z, 0xffffff, { own: true }); s.m.material.color.set(0x7ff3ff); s.m.material.transparent = true; s.trim.material.transparent = true; s.vt = -1; s.onLand = () => { if (s.vt < 0) s.vt = 0; }; vanish.push(s); z -= 1.2; } x = 0; };
  const spinner = (spd, len = 3.2, n = 1) => { z -= 2.8 + 4; const s = plat(8, 1, 8, 0, y, z, C()[1], { pillar: true }); const pivot = new T.Group(); pivot.position.set(0, y, z); course.add(pivot);
    bx(0.7, 1.4, 0.7, 0x333344, 0, 0.7, 0, pivot); for (let k = 0; k < n; k++) { const b = new T.Group(); b.rotation.y = k * Math.PI / n; pivot.add(b); const bar = bx(len * 2, 0.42, 0.42, 0xff3b3b, 0, 0.55, 0, b, { e: 0xff2a00, ei: 0.4 }); for (const sx of [-1, 1]) bx(0.5, 0.5, 0.5, 0xffd23f, sx * len, 0.55, 0, b); }
    spinners.push({ pivot, spd, len, n, top: y, x: 0, z }); z -= 4; };
  const killPad = () => { z -= 2.6 + 4; plat(5, 1, 8, 0, y, z, C()[0], { pillar: true }); for (let i = 0; i < 2; i++) { const kz = z - 2 + i * 4, kx = i ? 1.2 : -1.2; const m = bx(2.6, 0.3, 0.9, 0xff3300, kx, y + 0.15, kz, course, { e: 0xff2200, ei: 1.1 }); kills.push({ x: kx, z: kz, hw: 1.3, hd: 0.45, y }); } z -= 4; };
  // stage 1
  plat(8, 1.2, 9, 0, y, -2, 0x9aa3b5, { pillar: true }); z = -6.5;
  cps.push({ x: 0, y, z: -1, idx: 0, flag: null });
  stones(4, 2.4); mover(3, 1.4); beam(7); stones(3, 2.6, 2, 0.6); disappear(3); checkpoint('Stage 2');
  // stage 2
  stones(4, 2.2, 2.2, 0.9); spinner(1.6); mover(3.2, 1.6, 'z'); lift(4, 0.9); killPad(); disappear(4, 2.4); beam(8, 0.8); checkpoint('Stage 3');
  // stage 3
  spinner(2.1, 3.2, 2); mover(3.5, 2.1); mover(3.5, 2.4, 'x', 2.6); beam(6, 0.75); stones(4, 2.8, 1.7, 0.4, 2.6); disappear(5, 2.5); lift(5, 1.1); spinner(2.6, 3.4, 1);
  // finish
  z -= 3 + 4; plat(8, 1.2, 8, 0, y, z, 0xffd23f, { pillar: true }); finish = { x: 0, y, z };
  const arch = new T.Group(); arch.position.set(0, y, z - 2.5); course.add(arch);
  for (const sx of [-1, 1]) bx(0.6, 4.4, 0.6, 0xffd23f, sx * 3, 2.2, 0, arch, { m: 0.6, r: 0.3 }); bx(6.6, 0.7, 0.7, 0xffd23f, 0, 4.6, 0, arch, { m: 0.6, r: 0.3 });
  for (let i = 0; i < 8; i++) bx(0.8, 0.5, 0.06, i % 2 ? 0x111111 : 0xffffff, -2.8 + i * 0.8, 4.6, 0.38, arch);
  const cup = new T.Group(); cup.position.set(0, y + 1, z); course.add(cup);
  const gold = M.mat(0xffcc33, { m: 0.8, r: 0.25, e: 0x664400, ei: 0.4 });
  [[new T.CylinderGeometry(0.7, 0.3, 1, 16), 1.3], [new T.CylinderGeometry(0.12, 0.12, 0.6, 8), 0.55], [new T.CylinderGeometry(0.5, 0.6, 0.25, 16), 0.12]].forEach(([gm, yy]) => { const m = new T.Mesh(gm, gold); m.position.y = yy; cup.add(m); });
  finish.cup = cup;
  // decor around course
  const zMin = z;
  for (let i = 0; i < 14; i++) { const isl = new T.Group(), side = i % 2 ? 1 : -1, r = rand(2, 4); isl.position.set(side * rand(16, 34), rand(2, 9), rand(zMin, 10)); course.add(isl);
    const rk = new T.Mesh(new T.ConeGeometry(r, r * 2, 6), M.mat(0x4a3640, { flat: true })); rk.rotation.x = Math.PI; rk.position.y = -r; isl.add(rk);
    const top = new T.Mesh(new T.CylinderGeometry(r, r * 0.95, 0.5, 6), M.mat(0x5a4652, { flat: true })); isl.add(top);
    if (i % 3) { const p = M.pine({ color: 0x3b6b4a }); p.scale.setScalar(rand(0.6, 1)); p.position.y = 0.25; isl.add(p); } else { const rr = M.rock({ color: 0x6d5a66 }); rr.position.y = 0.2; isl.add(rr); } }
  for (let i = 0; i < 6; i++) { const v = new T.Group(), h = rand(20, 34); v.position.set((i % 2 ? 1 : -1) * rand(60, 90), 0, rand(zMin - 40, 30)); course.add(v);
    { const vc = new T.Mesh(new T.ConeGeometry(h * 0.8, h, 7), M.mat(0x3d2a30, { flat: true })); vc.position.y = h / 2; v.add(vc); }
    const tip = new T.Mesh(new T.CylinderGeometry(h * 0.18, h * 0.24, 1.5, 7), M.mat(0xff6a1a, { e: 0xff4400, ei: 1.5 })); tip.position.y = h - 0.6; v.add(tip); }
}
function respawn() {
  const c = cps[cp]; Object.assign(B, { x: c.x, y: c.y + 0.05, z: c.z, vx: 0, vy: 0, vz: 0, plat: null, ground: false }); stun = 0; hero.rotation.y = Math.PI;
}
function placeCoins() { coins = []; const mv = new Set(movers.map(m => m.s)), vn = new Set(vanish); for (const s of solids) { if (mv.has(s) || vn.has(s) || s.hw > 1.3) continue; const c = M.coin(); c.position.set(s.x, s.y + s.hh + 1.1, s.z); course.add(c); coins.push({ m: c, x: s.x, y: s.y + s.hh + 1.1, z: s.z, on: true }); } }
function die() { G.fx.sfx('hurt'); G.fx.shake(0.9); G.fx.flash('#ff4400', 0.35); G.fx.buzz(80); fx.burst(B.x, 0.6, B.z, 0xffb02e, 22, 7, 0.35, 0.9); fx.burst(B.x, 0.6, B.z, 0x552222, 10, 5, 0.3, 0.8); deaths++; respawn(); toast('Splash!', 700); }
game({
  id: 'lavaobby', title: 'Lava Obby', sky: 0xff8a5c, fog: [70, 230], fov: 60, lowerBetter: true, fmt: fmtT,
  howto: 'Race across three stages of floating platforms above the lava. Moving, spinning and vanishing blocks — touch the lava or red bricks and you go back to the last checkpoint flag.<br><b>Move:</b> joystick / WASD · <b>Jump:</b> JUMP / Space · drag to look. Lowest time wins! Grab gold coins on the narrow blocks — each one takes 0.5s off your time. Hold Shift to sprint.',
  keys: '[WASD] move · [Space] jump (hold = higher) · [Shift] sprint · [Mouse] look',
  init(g) {
    G = g; kit(G, { buttons: [{ k: 'jump', t: 'JUMP', cls: 'big' }], help: 'WASD move · Space jump · Shift sprint · mouse look · wheel zoom' });
    skyDome(G, 0x3b1d5e, 0xff8a5c, 0xff5a2a);
    lavaTex = lavaTexture();
    const lava = new T.Mesh(new T.PlaneGeometry(600, 600), new T.MeshBasicMaterial({ map: lavaTex, color: 0xffffff })); lava.rotation.x = -Math.PI / 2; G.scene.add(lava);
    cloudDeck(G, 10, 120, 40, 60, 4, 7);
    fx = makeFX(G.scene, 160);
    hero = makeHero({ torso: '#ff7a1a', lleg: '#2a3566', rleg: '#2a3566' }); G.scene.add(hero);
    shadow = blobShadow(0.55); G.scene.add(shadow);
    B = { x: 0, y: 4, z: 0, vx: 0, vy: 0, vz: 0, r: 0.4, h: 1.8 };
    build();
    cam = orbitCam(G, { dist: 12, pitch: 0.42, min: 3, max: 30, height: 1.6 }); cam.enabled = false;
    kon('jump', () => { jumpBuf = 0.15; });
    G.camera.position.set(14, 14, 16); G.camera.lookAt(0, 4, -20);
  },
  start() {
    time = 0; deaths = 0; cp = 0; jumpBuf = 0; coyote = 0; stun = 0; done = false;
    build(); placeCoins(); got = 0; fx.clear(); respawn(); cam.enabled = true; cam.snap(0, 0.42, 12); toast('Stage 1<small>Reach the flag!</small>');
  },
  idle(g, dt, t) { lavaTex.offset.x = t * 0.01; lavaTex.offset.y = t * 0.006; G.camera.position.set(Math.sin(t * 0.15) * 18, 16, 8 + Math.cos(t * 0.15) * 10); G.camera.lookAt(0, 4, -18); fx.update(dt); },
  update(g, dt, t) {
    lavaTex.offset.x = t * 0.01; lavaTex.offset.y = t * 0.006;
    if (!done) time += dt;
    // moving things
    for (const mv of movers) { const s = mv.s, h = s.home, v = Math.sin(t * mv.spd + mv.ph) * mv.amp + (mv.off || 0);
      const nx = h[0] + (mv.axis === 'x' ? v : 0), ny = h[1] + (mv.axis === 'y' ? v : 0), nz = h[2] + (mv.axis === 'z' ? v : 0);
      s.dx = nx - s.x; s.dy = ny - s.y; s.dz = nz - s.z; s.x = nx; s.y = ny; s.z = nz; s.g.position.set(nx, ny, nz); }
    for (const s of vanish) { if (s.vt < 0) continue; s.vt += dt; const k = s.vt; let op = 1;
      if (k < 0.7) op = 0.55 + 0.45 * Math.abs(Math.cos(k * 14)); else if (k < 3.2) { op = 0.0; s.on = false; } else { s.on = true; s.vt = -1; op = 1; }
      s.m.material.opacity = s.trim.material.opacity = op; s.g.visible = op > 0.02; }
    for (const sp of spinners) sp.pivot.rotation.y += sp.spd * dt;
    // player
    const [ix, iz] = kinput(G); let [mx, mz] = cam.move(ix, iz); const spd = G.held('dash') ? 11.5 : 8.5;
    if (stun > 0) { stun -= dt; mx = mz = 0; }
    else { const acc = B.ground ? 1 : 0.55; B.vx = lerp(B.vx, mx * spd, Math.min(1, dt * 14 * acc)); B.vz = lerp(B.vz, mz * spd, Math.min(1, dt * 14 * acc)); }
    jumpBuf -= dt; coyote = B.ground ? 0.12 : coyote - dt;
    if (kheld('jump') && B.vy > 0) B.vy += 9 * dt; // hold for a little extra height
    if (jumpBuf > 0 && coyote > 0) { G.fx.sfx('jump'); B.vy = 12.5; jumpBuf = 0; coyote = 0; B.plat = null; B.ground = false; fx.burst(B.x, B.y + 0.1, B.z, 0xffffff, 5, 2, 0.15, 0.35, -2); }
    phys(B, solids, dt, -34);
    // spinner knock
    for (const sp of spinners) { const lx = B.x - sp.x, lz = B.z - sp.z; if (Math.abs(lx) > 4.2 || Math.abs(lz) > 4.2 || B.y > sp.top + 0.85 || B.y < sp.top - 0.5) continue;
      for (let k = 0; k < sp.n; k++) { const a = sp.pivot.rotation.y + k * Math.PI / sp.n, dx = Math.cos(a), dz = -Math.sin(a); const along = lx * dx + lz * dz, perp = -lx * dz + lz * dx;
        if (Math.abs(along) < sp.len + 0.3 && Math.abs(perp) < 0.6) { const sg = Math.sign(along) * Math.sign(sp.spd), tx = -dz * sg, tz = dx * sg; B.vx = tx * 12 + lx * 1.5; B.vz = tz * 12 + lz * 1.5; B.vy = 8; B.ground = false; B.plat = null; stun = 0.45; fx.burst(B.x, B.y + 1, B.z, 0xffd23f, 8, 4, 0.2, 0.4); } } }
    for (const k of kills) if (Math.abs(B.x - k.x) < k.hw + 0.3 && Math.abs(B.z - k.z) < k.hd + 0.3 && B.y < k.y + 0.35) { die(); break; }
    if (B.y < 0.4) die();
    // checkpoints
    for (const c of cps) if (c.idx > cp && Math.abs(B.x - c.x) < 3.5 && Math.abs(B.z - c.z) < 3 && Math.abs(B.y - c.y) < 0.6) { cp = c.idx; c.flag.material.color.set(0x3fd65a); fx.burst(c.x + 3, c.y + 2.8, c.z, 0x3fd65a, 24, 6, 0.25, 0.9); toast(c.label + '<small>Checkpoint!</small>'); G.fx.sfx('power'); G.fx.flash('#3fd65a', 0.18); }
    for (const c of coins) { if (!c.on) continue; c.m.rotation.y = t * 3; c.m.position.y = c.y + Math.sin(t * 3 + c.x) * 0.15; if (Math.abs(B.x - c.x) < 1 && Math.abs(B.z - c.z) < 1 && Math.abs(B.y + 0.9 - c.y) < 1.4) { c.on = false; c.m.visible = false; got++; time = Math.max(0, time - 0.5); G.fx.sfx('coin'); G.fx.burst(c.x, c.y, c.z, 0xffd23f, 12); G.fx.pop('-0.5s', c.x, c.y + 0.6, c.z, '#ffd23f'); G.fx.combo(got); } }
    if (!done && Math.abs(B.x - finish.x) < 4 && Math.abs(B.z - finish.z) < 4 && Math.abs(B.y - finish.y) < 0.6) {
      done = true; for (let i = 0; i < 4; i++) fx.burst(finish.x + rand(-3, 3), finish.y + 3, finish.z + rand(-3, 3), pick([0xff4f9a, 0xffd23f, 0x21d4c4, 0x3fd65a]), 14, 7, 0.25, 1.2);
      G.over(+time.toFixed(1), deaths ? `Finished! (${deaths} splash${deaths > 1 ? 'es' : ''})` : 'Flawless run!');
    }
    finish.cup.rotation.y += dt * 1.5;
    // hero visuals
    const moving = Math.hypot(B.vx, B.vz) > 1;
    if (moving && stun <= 0) hero.rotation.y = angLerp(hero.rotation.y, Math.atan2(B.vx, B.vz), Math.min(1, dt * 14));
    hero.position.set(B.x, B.y, B.z);
    heroAnim(hero, B.ground ? (moving ? 'walk' : 'idle') : (stun > 0 || B.vy < -14 ? 'fall' : 'jump'), t, dt);
    // shadow onto the surface below
    let sy = -1; for (const s of solids) if (s.on && Math.abs(B.x - s.x) < s.hw && Math.abs(B.z - s.z) < s.hd) { const top = s.y + s.hh; if (top <= B.y + 0.05 && top > sy) sy = top; }
    shadow.visible = sy > 0; shadow.position.set(B.x, sy + 0.03, B.z); shadow.scale.setScalar(clamp(0.6 - (B.y - sy) * 0.04, 0.25, 0.6));
    if (Math.random() < dt * 6) fx.burst(B.x + rand(-14, 14), 0.3, B.z + rand(-14, 14), 0xffa02a, 3, 2.5, 0.2, 0.8, -6);
    fx.update(dt);
    cam.update(dt, B.x, B.y, B.z); G.sunFollow(B.x, B.z);
    const st = cp + 1;
    hud(`<div class="k-row"><span class="k-pill">Stage ${st}/3</span><span class="k-pill">Splashes ${deaths}</span><span class="k-pill">Coins ${got}/${coins.length}</span></div>`);
    G.setScore(time);
    window.__g = { B, finish }; window.__dbg = { coins: got, x: +B.x.toFixed(1), y: +B.y.toFixed(1), z: +B.z.toFixed(1), cp, deaths, finZ: finish.z };
  },
});
