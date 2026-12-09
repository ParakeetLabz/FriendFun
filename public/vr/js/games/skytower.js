// Sky Tower — climb an endless procedurally stacked tower before the rising lava catches you.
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
let dashT = 0, canDash = true, wasGround = false, G, cam, fx, hero, shadow, B, solids, movers, vanish, spinners, built, sec, topY, lava, lavaTex, lavaY, maxH, jumpBuf, coyote, stun, tPlay, world, cores, sky, stars;
const BANDS = [0x5b8cff, 0xff6fae, 0x3fd6a0, 0xffb02e, 0xa46bff, 0x21d4c4];
function lavaTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d');
  g.fillStyle = '#b3200c'; g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 60; i++) { const x = Math.random() * 256, y = Math.random() * 256, r = 8 + Math.random() * 30; const gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, i % 3 ? '#ffb02e' : '#fff07a'); gr.addColorStop(0.5, '#ff5a14'); gr.addColorStop(1, 'rgba(179,32,12,0)'); g.fillStyle = gr;
    for (const ox of [-256, 0, 256]) for (const oy of [-256, 0, 256]) { g.beginPath(); g.arc(x + ox, y + oy, r, 0, 7); g.fill(); } }
  const t = new T.CanvasTexture(c); t.wrapS = t.wrapT = 1000; t.repeat.set(6, 6); t.colorSpace = T.SRGBColorSpace; return t;
}
const glassMat = new T.MeshStandardMaterial({ color: 0xbfe9ff, transparent: true, opacity: 0.12, roughness: 0.1, metalness: 0.2, depthWrite: false, side: T.DoubleSide });
function plat(w, h, d, x, y, z, col, own) {
  const g = new T.Group(); g.position.set(x, y - h / 2, z); world.add(g);
  const m = new T.Mesh(M.rbox(w, h, d, 0.16), own ? M.mat(col).clone() : M.mat(col)); m.castShadow = m.receiveShadow = true; g.add(m);
  const tr = new T.Mesh(M.rbox(w + 0.08, 0.14, d + 0.08, 0.05), own ? M.mat(M.shade(col, 0.65)).clone() : M.mat(M.shade(col, 0.65))); tr.position.y = -h / 2 + 0.1; g.add(tr);
  const s = solid(x, y - h / 2, z, w, h, d, { g, m, tr }); solids.push(s); return s;
}
function shell(y0) { // core + glass + corner pillars for one 8-high band
  const c = BANDS[Math.floor(y0 / 8) % BANDS.length], h = 8;
  const core = new T.Mesh(M.rbox(3.2, h, 3.2, 0.1), M.mat(0xe7ebf5)); core.position.set(0, y0 + h / 2, 0); world.add(core); cores.push(core);
  solids.push(solid(0, y0 + h / 2, 0, 3.2, h, 3.2, { core: true, noStep: true }));
  for (const yy of [0.3, h - 0.3]) bx(3.4, 0.3, 3.4, c, 0, y0 + yy, 0, world);
  for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2; const w = bx(0.9, 1.2, 0.1, 0x253055, Math.sin(a) * 1.62, y0 + 4, Math.cos(a) * 1.62, world, { e: c, ei: 0.5 }); w.rotation.y = a; }
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) { bx(0.5, h, 0.5, 0x2a3566, sx * 10, y0 + h / 2, sz * 10, world); bx(0.56, 0.3, 0.56, c, sx * 10, y0 + 0.2, sz * 10, world, { e: c, ei: 0.8 }); }
  for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2, p = new T.Mesh(new T.PlaneGeometry(20, h), glassMat); p.position.set(Math.sin(a) * 10, y0 + h / 2, Math.cos(a) * 10); p.rotation.y = a; world.add(p); }
  for (const [x, z, w, d] of [[10.4, 0, 0.8, 21], [-10.4, 0, 0.8, 21], [0, 10.4, 21, 0.8], [0, -10.4, 21, 0.8]]) solids.push(solid(x, y0 + h / 2, z, w, h, d, { wall: true, noStep: true }));
}
let ang, rad, shellTop;
function section() {
  const d = sec, type = sec === 0 ? 'steps' : pick(d < 3 ? ['steps', 'mover', 'vanish'] : ['steps', 'mover', 'vanish', 'lift', 'spinner', 'tiny', 'mover', 'vanish']);
  const c = BANDS[sec % BANDS.length], y0 = topY;
  const n = type === 'lift' ? 2 : 6, size = type === 'tiny' ? Math.max(1.4, 2 - d * 0.02) : Math.max(1.8, 2.6 - d * 0.04), dir = sec % 2 ? 1 : -1;
  let y = y0;
  for (let i = 0; i < n; i++) {
    if (type === 'spinner' && i === 3) { // landing ring with a sweeping bar
      y += 1.2; ang += dir * 0.8; const x = Math.cos(ang) * 6.3, z = Math.sin(ang) * 6.3;
      plat(5, 0.7, 5, x, y, z, M.shade(c, 0.8)); const pivot = new T.Group(); pivot.position.set(x, y, z); world.add(pivot);
      bx(0.5, 1.1, 0.5, 0x333344, 0, 0.55, 0, pivot); bx(4.6, 0.36, 0.36, 0xff3b3b, 0, 0.5, 0, pivot, { e: 0xff2200, ei: 0.4 });
      spinners.push({ pivot, x, z, top: y, len: 2.3, spd: 1.8 + d * 0.04 }); continue;
    }
    y += type === 'lift' ? 0 : 1.25 + Math.min(0.35, d * 0.02); ang += dir * (0.62 + Math.min(0.12, d * 0.01));
    const x = Math.cos(ang) * 6.3, z = Math.sin(ang) * 6.3;
    if (type === 'lift' && i === 1) { const s = plat(2.6, 0.6, 2.6, x, y, z, 0xd7dbe6); s.home = [x, s.y, z]; movers.push({ s, axis: 'y', amp: 3, off: 3, ph: -Math.PI / 2, spd: 0.9 + d * 0.02 }); y += 6.6; ang += dir * 0.62; plat(2.8, 0.7, 2.8, Math.cos(ang) * 6.3, y, Math.sin(ang) * 6.3, c); continue; }
    if (type === 'vanish' && i % 2 === 1) { const s = plat(size, 0.5, size, x, y, z, 0x7ff3ff, true); s.m.material.transparent = s.tr.material.transparent = true; s.vt = -1; s.onLand = () => { if (s.vt < 0) s.vt = 0; }; vanish.push(s); continue; }
    if (type === 'mover' && i % 2 === 1) { const s = plat(size, 0.6, size, x, y, z, M.shade(c, 1.1)); s.home = [x, s.y, z]; const tx = -Math.sin(ang), tz = Math.cos(ang); movers.push({ s, tx, tz, amp: 1.6 + Math.min(1.2, d * 0.06), spd: 1.3 + Math.min(1.2, d * 0.05), ph: Math.random() * 6 }); continue; }
    plat(size, 0.6, size, x, y, z, i % 2 ? c : M.shade(c, 0.8));
  }
  topY = y; while (shellTop < topY + 4) { shell(shellTop); shellTop += 8; }
  // the next band always starts from the last platform height
  sec++;
}
function prune() {
  const cut = lavaY - 12;
  for (let i = world.children.length - 1; i >= 0; i--) { const o = world.children[i]; if (o.position.y < cut - 6) world.remove(o); }
  solids = solids.filter(s => s.y + s.hh > cut - 2); movers = movers.filter(m => m.s.y > cut - 2); vanish = vanish.filter(s => s.y > cut - 2); spinners = spinners.filter(s => s.top > cut); cores = cores.filter(c => c.position.y > cut - 6);
  cam.colliders = cores;
}
function reset() {
  if (world) G.scene.remove(world); world = new T.Group(); G.scene.add(world);
  solids = []; movers = []; vanish = []; spinners = []; cores = []; sec = 0; topY = 0.6; shellTop = 0.6; ang = Math.PI / 2; rad = 6.3;
  // base floor
  plat(20, 1, 20, 0, 0.6, 0, 0x5cc85a); for (let i = 0; i < 14; i++) { const r = i % 3 ? M.bush() : i % 2 ? M.flower({ color: pick([0xff6fae, 0xffd23f, 0xffffff]) }) : M.rock({ color: 0x8b93a3 }); r.position.set(rand(-9, 9), 0.6, rand(-9, 9)); if (Math.hypot(r.position.x, r.position.z) > 4 && Math.abs(Math.hypot(r.position.x, r.position.z) - 6.3) > 1.6) world.add(r); }
  while (topY < 40) section();
}
game({
  id: 'skytower', title: 'Sky Tower', sky: 0x8fd0ff, fog: [40, 140], fov: 62,
  howto: 'Climb the endless tower — every band is a new mix of steps, sliding blocks, lifts, vanishing tiles and sweeping bars. The lava keeps rising and speeds up!<br><b>Move:</b> joystick / WASD · <b>Jump:</b> JUMP / Space (hold for higher) · drag to look. <b>Dash:</b> Shift / DASH (once per jump). Score = height.',
  keys: '[WASD] move · [Space] jump (hold = higher) · [Shift] air dash · [,] [.] turn camera',
  init(g) {
    G = g; kit(G, { buttons: [{ k: 'dash', t: 'DASH' }, { k: 'jump', t: 'JUMP', cls: 'big' }], keys: { ShiftLeft: 'dash', ShiftRight: 'dash' }, help: '' });
    G.scene.background = new T.Color(0x8fd0ff); sky = { lo: new T.Color(0x8fd0ff), hi: new T.Color(0x14123a), c: new T.Color() };
    lavaTex = lavaTexture();
    lava = new T.Group(); G.scene.add(lava);
    const lp = new T.Mesh(new T.PlaneGeometry(26, 26), new T.MeshBasicMaterial({ map: lavaTex })); lp.rotation.x = -Math.PI / 2; lava.add(lp);
    const glow = new T.Mesh(new T.PlaneGeometry(26, 26), new T.MeshBasicMaterial({ color: 0xff7a1a, transparent: true, opacity: 0.25, blending: T.AdditiveBlending, depthWrite: false })); glow.rotation.x = -Math.PI / 2; glow.position.y = 1.2; lava.add(glow);
    // far scenery: floating islands and cloud decks at many heights
    for (let i = 0; i < 26; i++) { const c = M.cloud(); const a = rand(0, TAU), r = rand(26, 70); c.position.set(Math.cos(a) * r, rand(-10, 260), Math.sin(a) * r); c.scale.setScalar(rand(3, 6)); G.scene.add(c); }
    for (let i = 0; i < 8; i++) { const isl = new T.Group(), a = rand(0, TAU), r = rand(35, 60); isl.position.set(Math.cos(a) * r, rand(5, 120), Math.sin(a) * r); G.scene.add(isl);
      const rk = new T.Mesh(new T.ConeGeometry(4, 7, 6), M.mat(0x6b5a4a, { flat: true })); rk.rotation.x = Math.PI; rk.position.y = -3.5; isl.add(rk);
      const gt = new T.Mesh(new T.CylinderGeometry(4, 4, 0.8, 6), M.mat(0x56b85a, { flat: true })); isl.add(gt); const tr = M.tree(); tr.position.y = 0.4; isl.add(tr); }
    const sg = new T.BufferGeometry(), sp = []; for (let i = 0; i < 400; i++) { const a = rand(0, TAU), e = rand(0.1, 1.4), r = 180; sp.push(Math.cos(a) * Math.cos(e) * r, Math.sin(e) * r, Math.sin(a) * Math.cos(e) * r); }
    sg.setAttribute('position', new T.Float32BufferAttribute(sp, 3)); stars = new T.Points(sg, new T.PointsMaterial({ color: 0xffffff, size: 1.6, transparent: true, opacity: 0, fog: false })); G.scene.add(stars);
    fx = makeFX(G.scene, 140);
    hero = makeHero({ torso: '#21d4c4', lleg: '#3a2a66', rleg: '#3a2a66' }); G.scene.add(hero);
    shadow = blobShadow(0.55); G.scene.add(shadow);
    B = { x: 0, y: 1.2, z: 6, vx: 0, vy: 0, vz: 0, r: 0.4, h: 1.8 };
    cam = orbitCam(G, { dist: 13, pitch: 0.5, min: 3, max: 30, height: 1.6 }); cam.enabled = false;
    reset();
    kon('jump', () => { jumpBuf = 0.15; });
    kon('dash', () => { if (!canDash || stun > 0 || G.state !== 'play') return; const [ix, iz] = kinput(G); let [mx, mz] = cam.move(ix, iz); if (Math.hypot(mx, mz) < 0.2) { mx = Math.sin(hero.rotation.y); mz = Math.cos(hero.rotation.y); } const l = Math.hypot(mx, mz) || 1;
      B.vx = mx / l * 17; B.vz = mz / l * 17; B.vy = Math.max(B.vy, 4); dashT = 0.2; canDash = false; G.fx.sfx('dash'); fx.burst(B.x, B.y + 1, B.z, 0x7ff3ff, 10, 3, 0.2, 0.4, 0); });
    G.camera.position.set(20, 18, 24); G.camera.lookAt(0, 12, 0);
  },
  start() {
    reset(); lavaY = -8; maxH = 0; jumpBuf = 0; coyote = 0; stun = 0; tPlay = 0;
    dashT = 0; canDash = true; wasGround = false;
    Object.assign(B, { x: 0, y: 1.2, z: 7.5, vx: 0, vy: 0, vz: 0, plat: null, ground: false }); fx.clear();
    cam.enabled = true; cam.snap(0, 0.5, 13); cam.colliders = cores; toast('Climb!<small>The lava is rising…</small>');
  },
  idle(g, dt, t) { lavaTex.offset.x = t * 0.02; G.camera.position.set(Math.sin(t * 0.12) * 24, 22, Math.cos(t * 0.12) * 24); G.camera.lookAt(0, 14, 0); lava.position.y = -4; },
  update(g, dt, t) {
    tPlay += dt; lavaTex.offset.x = t * 0.02; lavaTex.offset.y = t * 0.013;
    const rate = tPlay < 4 ? 0 : 0.75 + Math.min(1.6, tPlay * 0.01);
    lavaY += rate * dt; if (B.y - lavaY > 26) lavaY = B.y - 26; lava.position.y = lavaY;
    while (topY < B.y + 40) section();
    if (Math.random() < dt * 2) prune();
    for (const mv of movers) { const s = mv.s, h = mv.s.home, v = Math.sin(t * mv.spd + mv.ph) * mv.amp + (mv.off || 0);
      const nx = h[0] + (mv.tx ? mv.tx * v : 0), ny = h[1] + (mv.axis === 'y' ? v : 0), nz = h[2] + (mv.tz ? mv.tz * v : 0);
      s.dx = nx - s.x; s.dy = ny - s.y; s.dz = nz - s.z; s.x = nx; s.y = ny; s.z = nz; s.g.position.set(nx, ny, nz); }
    for (const s of vanish) { if (s.vt < 0) continue; s.vt += dt; let op = 1;
      if (s.vt < 0.6) op = 0.55 + 0.45 * Math.abs(Math.cos(s.vt * 14)); else if (s.vt < 2.8) { op = 0; s.on = false; } else { s.on = true; s.vt = -1; }
      s.m.material.opacity = s.tr.material.opacity = op; s.g.visible = op > 0.02; }
    for (const sp of spinners) sp.pivot.rotation.y += sp.spd * dt;
    const [ix, iz] = kinput(G); let [mx, mz] = cam.move(ix, iz);
    if (dashT > 0) { dashT -= dt; if (Math.random() < 0.6) fx.burst(B.x, B.y + 1, B.z, 0x7ff3ff, 1, 0.5, 0.18, 0.3, 0); } else if (stun > 0) stun -= dt; else { const acc = B.ground ? 1 : 0.6; B.vx = lerp(B.vx, mx * 8, Math.min(1, dt * 14 * acc)); B.vz = lerp(B.vz, mz * 8, Math.min(1, dt * 14 * acc)); }
    jumpBuf -= dt; coyote = B.ground ? 0.12 : coyote - dt;
    if (kheld('jump') && B.vy > 0) B.vy += 9 * dt;
    if (jumpBuf > 0 && coyote > 0) { G.fx.sfx('jump'); B.vy = 12.5; jumpBuf = 0; coyote = 0; B.plat = null; B.ground = false; fx.burst(B.x, B.y + 0.1, B.z, 0xffffff, 5, 2, 0.15, 0.35, -2); }
    phys(B, solids, dt, -34);
    if (B.ground) { canDash = true; if (!wasGround) { hero.scale.set(1.15, 0.85, 1.15); } } wasGround = B.ground; hero.scale.lerp(new T.Vector3(1, 1, 1), Math.min(1, dt * 10));
    for (const sp of spinners) { const lx = B.x - sp.x, lz = B.z - sp.z; if (Math.abs(lx) > 2.8 || Math.abs(lz) > 2.8 || B.y > sp.top + 0.75 || B.y < sp.top - 0.4) continue;
      const a = sp.pivot.rotation.y, dx = Math.cos(a), dz = -Math.sin(a), along = lx * dx + lz * dz, perp = -lx * dz + lz * dx;
      if (Math.abs(along) < sp.len + 0.3 && Math.abs(perp) < 0.55) { const sg = Math.sign(along); B.vx = -dz * sg * 10; B.vz = dx * sg * 10; B.vy = 7; B.ground = false; B.plat = null; stun = 0.4; fx.burst(B.x, B.y + 1, B.z, 0xffd23f, 8, 4, 0.2, 0.4); G.fx.sfx('hit'); G.fx.shake(0.8); G.fx.buzz(50); } }
    if (B.y < lavaY + 0.3) { fx.burst(B.x, lavaY + 0.5, B.z, 0xffb02e, 26, 7, 0.35, 0.9); G.fx.sfx('boom'); G.fx.shake(1.5); G.fx.flash('#ff5a14', 0.45); G.over(Math.floor(maxH), 'The lava got you!'); }
    const h = Math.max(0, B.y - 1.1); if (h > maxH) { const old = Math.floor(maxH / 50); maxH = h; if (Math.floor(maxH / 50) > old) { toast(Math.floor(maxH / 50) * 50 + ' m!', 1000); G.fx.sfx('power'); G.fx.combo(Math.floor(maxH / 50)); } }
    // visuals
    const moving = Math.hypot(B.vx, B.vz) > 1;
    if (moving && stun <= 0) hero.rotation.y = angLerp(hero.rotation.y, Math.atan2(B.vx, B.vz), Math.min(1, dt * 14));
    hero.position.set(B.x, B.y, B.z);
    heroAnim(hero, B.ground ? (moving ? 'walk' : 'idle') : (stun > 0 || B.vy < -14 ? 'fall' : 'jump'), t, dt);
    let sy = -1e9; for (const s of solids) if (s.on && !s.wall && Math.abs(B.x - s.x) < s.hw && Math.abs(B.z - s.z) < s.hd) { const top = s.y + s.hh; if (top <= B.y + 0.05 && top > sy) sy = top; }
    shadow.visible = sy > -1e8; shadow.position.set(B.x, sy + 0.03, B.z);
    const k = clamp(B.y / 220, 0, 1); sky.c.copy(sky.lo).lerp(sky.hi, k); G.scene.background.copy(sky.c); G.scene.fog.color.copy(sky.c); stars.material.opacity = clamp((B.y - 90) / 120, 0, 1); stars.position.y = B.y;
    if (Math.random() < dt * 5) fx.burst(rand(-9, 9), lavaY + 0.4, rand(-9, 9), 0xffa02a, 2, 3, 0.25, 0.8, -6);
    fx.update(dt);
    cam.update(dt, B.x, B.y, B.z); G.sunFollow(B.x, B.z); G.sun.position.y = B.y + 34; G.sun.target.position.y = B.y;
    const gap = B.y - lavaY;
    hud(`<div class="k-row"><span class="k-pill">Lava ${gap.toFixed(0)} m below</span><span class="k-pill">${canDash ? 'Dash ready' : 'Dash used'}</span>${bar(1 - gap / 26, gap < 8 ? '#ff3b3b' : '#ff9a2a', 90)}</div>`);
    G.setScore(Math.floor(maxH), Math.floor(maxH) + ' m');
    window.__g = { B, lavaSet: v => { lavaY = v; } };
    window.__dbg = { y: +B.y.toFixed(1), lava: +lavaY.toFixed(1), max: Math.floor(maxH), solids: solids.length, kids: world.children.length };
  },
});
