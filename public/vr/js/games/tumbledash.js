// Tumble Dash — wobbly obstacle race. Original courses and art.
// Modes: Time trial (solo) · Race vs Bots (plainly labeled Bot 1–4, only when picked) · Online (real players via rooms, 8 max).
import { game, rand } from '../vr.js?v=1';
import { buildPlayer, animatePlayer, DEFAULT_COLORS, BOT_COLORS } from '../player.js?v=1';
import { orbitCam } from '../camera.js?v=1';
import { M } from '../models.js?v=1';
import { mpJoin, roomFromURL, lobbyButtons } from '../mp.js?v=1';

const COURSES = [
  { name: 'Meadow Mile', sky: 0x8fd3ff, segs: ['flat', 'sweep', 'steps', 'push', 'bumpers', 'movers', 'finish'] },
  { name: 'Spin City', sky: 0xffb3d9, segs: ['flat', 'movers', 'sweep2', 'narrow', 'lift', 'push2', 'finish'] },
  { name: 'Sky Gauntlet', sky: 0xb7a6ff, segs: ['flat', 'steps2', 'sweep2', 'moversZ', 'bumpers2', 'narrow2', 'lift', 'finish'] },
];
const W = 18, SEG = 26, GRAV = 42, JUMP = 15.5, SPEED = 11.5, LIMIT = 150, R = 0.7;
const PAL = [0xff7a1a, 0x21d4c4, 0xffd23f, 0x7c4dff, 0xff4f9a, 0x3fd65a];
const MODE_KEY = 'voxelrush_td_mode', COURSE_KEY = 'voxelrush_td_course';
const MPROOM = roomFromURL(); let net = null, mpErr = '';

let pads = [], boostT = 0, dashCD = 0, lastCount = 4, G, T, S, cam, me, runners = [], plats = [], sweeps = [], pushers = [], bumpers = [], finishZ = 0, checks = [];
let course = 0, mode = localStorage.getItem(MODE_KEY) || 'trial', raceT = 0, count = 0, ui, joy = { x: 0, y: 0 }, world, results = [], stateT = 0, ended = false;
course = Math.min(2, Math.max(0, +localStorage.getItem(COURSE_KEY) || 0));
const peers = new Map();
const fmtT = s => s == null ? '—' : s.toFixed(2) + 's';
const ord = n => n + (n % 10 === 1 && n % 100 !== 11 ? 'st' : n % 10 === 2 && n % 100 !== 12 ? 'nd' : n % 10 === 3 && n % 100 !== 13 ? 'rd' : 'th');

function label(text, color = '#fff') {
  const c = document.createElement('canvas'); c.width = 256; c.height = 64; const g = c.getContext('2d');
  g.fillStyle = 'rgba(10,14,30,.7)'; g.beginPath(); g.roundRect(4, 6, 248, 52, 16); g.fill();
  g.textAlign = 'center'; g.fillStyle = color; g.font = 'bold 30px system-ui,sans-serif'; g.fillText(text, 128, 43, 236);
  const tex = new T.CanvasTexture(c); tex.colorSpace = T.SRGBColorSpace;
  const sp = new T.Sprite(new T.SpriteMaterial({ map: tex, depthTest: false, transparent: true })); sp.scale.set(3.2, 0.8, 1); sp.renderOrder = 10; return sp;
}
function mkRunner(name, colors, kind) {
  const g = new T.Group(), body = buildPlayer(colors, kind === 'bot' ? 'grin' : 'smile'); body.scale.setScalar(0.42); g.add(body);
  const tag = label(name, kind === 'me' ? '#21d4c4' : kind === 'bot' ? '#ffd23f' : '#ffffff'); tag.position.y = 3; g.add(tag);
  const sh = new T.Mesh(new T.CircleGeometry(0.75, 16), new T.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.25, depthWrite: false })); sh.rotation.x = -Math.PI / 2; S.add(sh);
  S.add(g); return { g, body, tag, sh, name, kind, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, h: Math.PI, ground: null, stun: 0, fin: null, cp: 0, anim: 'idle', lane: rand(-4, 4), jt: 0 };
}

// ---------- course ----------
function plat(x, y, z, w, d, color, mv) {
  const h = 1.2, m = G.vox(w, h, d, color, x, y - h / 2, z, world); G.shade(m);
  const p = { x, y, z, w, d, bx: x, by: y, bz: z, m, mv, dx: 0, dy: 0, dz: 0 }; plats.push(p); return p;
}
function stripe(z, color) { const m = new T.Mesh(new T.PlaneGeometry(W, 1.2), new T.MeshBasicMaterial({ color })); m.rotation.x = -Math.PI / 2; m.position.set(0, 0.03, z); world.add(m); return m; }
function sweeper(cx, cz, len, sp, y = 0.9) {
  const g = new T.Group(); g.position.set(cx, 0, cz); world.add(g);
  const post = new T.Mesh(new T.CylinderGeometry(0.6, 0.8, 2.2, 14), new T.MeshStandardMaterial({ color: 0x2b3352, roughness: 0.5 })); post.position.y = 1.1; g.add(post);
  const bar = G.vox(len * 2, 0.7, 0.7, 0xff4f9a, 0, y, 0, g); G.shade(bar);
  for (const s of [-1, 1]) { const cap = new T.Mesh(new T.SphereGeometry(0.55, 12, 8), new T.MeshStandardMaterial({ color: 0xffd23f })); cap.position.set(s * len, y, 0); g.add(cap); }
  sweeps.push({ cx, cz, len, sp, y, g });
}
function pusher(z, amp, sp, ph, w = 3.4, d = 2.4) {
  const m = G.vox(w, 2.6, d, 0x7c4dff, 0, 1.3, z, world); G.shade(m);
  const face = G.vox(w * 0.7, 0.5, 0.06, 0xffffff, 0, 0.5, d / 2 + 0.03, m);
  pushers.push({ z, amp, sp, ph, w, d, m, x: 0, px: 0 });
}
function bumper(x, z) {
  const g = new T.Group(); g.position.set(x, 0, z); world.add(g);
  const c = new T.Mesh(new T.CylinderGeometry(1.1, 1.3, 1.6, 20), new T.MeshStandardMaterial({ color: 0x21d4c4, roughness: 0.3, emissive: 0x0b4f49 })); c.position.y = 0.8; g.add(c);
  const r = new T.Mesh(new T.TorusGeometry(1.15, 0.18, 8, 24), new T.MeshStandardMaterial({ color: 0xffffff })); r.rotation.x = Math.PI / 2; r.position.y = 1.6; g.add(r);
  bumpers.push({ x, z, g, pop: 0 });
}
function buildCourse(ci) {
  if (world) { S.remove(world); }
  world = new T.Group(); S.add(world); plats = []; sweeps = []; pushers = []; bumpers = []; checks = []; pads = [];
  const C = COURSES[ci]; S.background && S.background.isColor && S.background.set(C.sky);
  let z = 0; const col = i => PAL[(i + ci) % PAL.length];
  plat(0, 0, 8, W, 22, 0x6fcf5a); stripe(-2, 0xffffff); z = -3;   // start pad
  C.segs.forEach((s, i) => {
    const z0 = z, zc = z - SEG / 2; checks.push(z0 - 1);
    const floor = (len = SEG, c = 0xe9eef7) => plat(0, 0, z0 - len / 2, W, len, c);
    if (s === 'flat') { floor(SEG, 0x9be37f); for (const px of [-4.5, 4.5]) boostPad(px, zc + (px > 0 ? 4 : -4)); }
    else if (s === 'sweep' || s === 'sweep2') { floor(); sweeper(0, zc + 5, 7.5, s === 'sweep2' ? 2.1 : 1.5); if (s === 'sweep2') sweeper(0, zc - 6, 7.5, -2.4); else sweeper(0, zc - 6, 7.5, -1.2, 0.55); }
    else if (s === 'steps' || s === 'steps2') { const n = 6; for (let k = 0; k < n; k++) { const zz = z0 - 2 - k * 4.2, xx = s === 'steps2' ? ((k % 2) ? 4 : -4) : rand(-4, 4); plat(xx, 0.4 + k * 0.35, zz, 6, 3, col(k), s === 'steps2' ? { ax: 'x', amp: 2.5, sp: 1.3, ph: k } : null); } plat(0, 0, z0 - SEG + 1.5, W, 3, 0xe9eef7); }
    else if (s === 'push' || s === 'push2') { floor(SEG, 0xf3e3c3); const n = s === 'push2' ? 5 : 4; for (let k = 0; k < n; k++) pusher(z0 - 3.5 - k * (SEG - 5) / (n - 1), 6.5, 1.4 + k * 0.25, k * 1.7); }
    else if (s === 'bumpers' || s === 'bumpers2') { floor(SEG, 0xd7f6ff); const n = s === 'bumpers2' ? 14 : 9; for (let k = 0; k < n; k++) bumper(rand(-7, 7), z0 - 3 - (k / n) * (SEG - 6) + rand(-1, 1)); }
    else if (s === 'movers' || s === 'moversZ') { for (let k = 0; k < 4; k++) plat(0, 0, z0 - 3 - k * 6, 7, 4, col(k), s === 'moversZ' ? { ax: 'x', amp: 5.5, sp: 0.9 + k * 0.2, ph: k * 1.4 } : { ax: 'x', amp: 4.5, sp: 1 + k * 0.15, ph: k * 2 }); plat(0, 0, z0 - SEG + 1, W, 2, 0xe9eef7); }
    else if (s === 'narrow' || s === 'narrow2') { plat(0, 0, z0 - SEG / 2, 3, SEG, 0xffd23f); sweeper(0, zc, 6, s === 'narrow2' ? 2.6 : 1.8, 1.1); }
    else if (s === 'lift') { plat(-4, 0, z0 - 4, 7, 7, col(1), { ax: 'y', amp: 1.6, sp: 1.4, ph: 0 }); plat(4, 2.2, z0 - 12, 7, 7, col(2), { ax: 'y', amp: 1.6, sp: 1.4, ph: 2 }); plat(0, 3.2, z0 - 20, 9, 7, col(3)); plat(0, 0, z0 - SEG + 1, W, 2, 0xe9eef7); }
    else if (s === 'finish') { floor(14, 0x6fcf5a); finishZ = z0 - 5; const arch = new T.Group(); arch.position.z = finishZ; world.add(arch);
      for (const sx of [-1, 1]) G.vox(1.2, 8, 1.2, 0xffffff, sx * (W / 2 - 0.6), 4, 0, arch); G.vox(W, 1.6, 1.2, 0xff7a1a, 0, 8, 0, arch);
      for (let k = 0; k < 18; k++) G.vox(1, 0.05, 1.2, (k % 2) ? 0x111111 : 0xffffff, -W / 2 + 0.5 + k, 0.02, 0, arch); z -= 14; return; }
    z -= SEG;
  });
  // rails + decor
  for (let k = 0; k < 6; k++) { const cl = M.cloud(); cl.position.set(rand(-60, 60), rand(-10, 18), rand(finishZ - 20, 20)); cl.scale.setScalar(rand(1.6, 3)); world.add(cl); }
}
function boostPad(x, z) { // glowing speed pad: run over it for a short burst
  const g = new T.Group(); g.position.set(x, 0.05, z); world.add(g);
  const base = new T.Mesh(new T.BoxGeometry(3.2, 0.1, 3.2), new T.MeshStandardMaterial({ color: 0x1a2a55, emissive: 0x0a3a66, roughness: 0.4 })); g.add(base);
  const am = new T.MeshBasicMaterial({ color: 0x55f0ff, transparent: true, opacity: 0.9 });
  for (let k = 0; k < 2; k++) { const a = new T.Mesh(new T.ConeGeometry(0.9, 1.1, 3), am); a.rotation.x = -Math.PI / 2; a.rotation.y = Math.PI; a.scale.y = 0.3; a.position.set(0, 0.12, 0.6 - k * 1.1); g.add(a); }
  pads.push({ x, z, g, am, cd: 0 });
}
function platAt(p, t) {
  const mv = p.mv; let x = p.bx, y = p.by, z = p.bz;
  if (mv) { const o = Math.sin(t * mv.sp + mv.ph) * mv.amp; if (mv.ax === 'x') x += o; else if (mv.ax === 'y') y += o; else z += o; }
  p.dx = x - p.x; p.dy = y - p.y; p.dz = z - p.z; p.x = x; p.y = y; p.z = z; p.m.position.set(x, y - 0.6, z);
}
function groundUnder(x, z, y) {
  let best = null;
  for (const p of plats) if (Math.abs(x - p.x) <= p.w / 2 + 0.15 && Math.abs(z - p.z) <= p.d / 2 + 0.15 && p.y <= y + 0.6 && (!best || p.y > best.y)) best = p;
  return best;
}

// ---------- physics ----------
function step(r, ix, iz, jump, dt) {
  if (r.fin != null) { r.anim = 'cheer'; return; }
  if (r.ground) { r.x += r.ground.dx; r.y += r.ground.dy; r.z += r.ground.dz; }
  if (r.stun > 0) { r.stun -= dt; ix = iz = 0; jump = false; }
  const l = Math.hypot(ix, iz); if (l > 1) { ix /= l; iz /= l; }
  const sp = SPEED * (r === me && boostT > 0 ? 1.45 : 1), ax = ix * sp, az = iz * sp, k = r.ground ? 12 : 3.5;
  r.vx += (ax - r.vx) * Math.min(1, dt * k); r.vz += (az - r.vz) * Math.min(1, dt * k);
  if (l > 0.1) { const want = Math.atan2(ix, iz); r.h += Math.atan2(Math.sin(want - r.h), Math.cos(want - r.h)) * Math.min(1, dt * 12); }
  if (jump && r.ground) { r.vy = JUMP; r.ground = null; if (r === me) G.fx.sfx('jump'); }
  r.vy -= GRAV * dt; const nx = r.x + r.vx * dt, nz = r.z + r.vz * dt, ny = r.y + r.vy * dt;
  r.x = Math.max(-W / 2 - 6, Math.min(W / 2 + 6, nx)); r.z = nz;
  const g = groundUnder(r.x, r.z, r.y);
  if (g && ny <= g.y && r.vy <= 0) { r.y = g.y; r.vy = 0; r.ground = g; } else { r.y = ny; r.ground = g && r.y - g.y < 0.05 ? g : null; if (!g || r.y > g.y + 0.05) r.ground = null; }
  // obstacles
  for (const s of sweeps) {
    const a = s.g.rotation.y, ux = Math.cos(a), uz = -Math.sin(a); const px = r.x - s.cx, pz = r.z - s.cz;
    const tt = Math.max(-s.len, Math.min(s.len, px * ux + pz * uz)), qx = px - ux * tt, qz = pz - uz * tt, d = Math.hypot(qx, qz);
    if (d < R + 0.4 && r.y < s.y + 0.6 && r.y > s.y - 1.6) { if (r === me && r.stun <= 0) hitFx(0.9, 'hurt'); const sg = Math.sign(s.sp) * Math.sign(tt || 1); const kx = -uz * sg, kz = ux * sg; r.vx = kx * 20 * Math.abs(s.sp) / 1.6 + qx / (d || 1) * 4; r.vz = kz * 20 * Math.abs(s.sp) / 1.6 + qz / (d || 1) * 4; r.vy = 9; r.ground = null; r.stun = 0.45; }
  }
  for (const p of pushers) if (Math.abs(r.z - p.z) < p.d / 2 + R && Math.abs(r.x - p.x) < p.w / 2 + R && r.y < 2.6) { const dir = Math.sign(r.x - p.x) || 1; r.x = p.x + dir * (p.w / 2 + R + 0.05); r.vx = dir * 14; r.vy = 6; r.ground = null; if (r === me && r.stun <= 0) hitFx(0.7, 'hit'); r.stun = 0.3; }
  for (const b of bumpers) { const dx = r.x - b.x, dz = r.z - b.z, d = Math.hypot(dx, dz); if (d < 1.25 + R && r.y < 1.6) { r.vx = dx / (d || 1) * 17; r.vz = dz / (d || 1) * 17; r.vy = 7; r.ground = null; r.stun = 0.25; b.pop = 0.25; if (r === me) { G.fx.sfx('jump'); G.fx.burst(b.x, 1.6, b.z, 0x55f0ff, 10, { speed: 5 }); } } }
  // checkpoints / falls
  for (let i = checks.length - 1; i > r.cp; i--) if (r.z < checks[i] && r.ground) { r.cp = i; if (r === me) { G.fx.sfx('coin'); G.fx.pop('Checkpoint ' + i, r.x, r.y + 3, r.z, '#3fd65a'); G.fx.burst(r.x, r.y + 1, r.z, [0x3fd65a, 0xffd23f], 12); } break; }
  if (r === me) for (const p of pads) if (p.cd <= 0 && r.ground && Math.abs(r.x - p.x) < 1.8 && Math.abs(r.z - p.z) < 1.8) { p.cd = 1; boostT = 1.6; G.fx.sfx('power'); G.fx.pop('BOOST!', r.x, r.y + 3, r.z, '#55f0ff'); G.fx.burst(r.x, r.y + 0.5, r.z, 0x55f0ff, 14, { speed: 6 }); }
  if (r.y < -14) { if (r === me) { G.fx.sfx('hurt'); G.fx.flash('#ffffff', 0.3); } respawn(r); }
  r.anim = r.stun > 0 || !r.ground && r.vy < -12 ? 'fall' : !r.ground ? 'jump' : Math.hypot(r.vx, r.vz) > 1.2 ? 'walk' : 'idle';
  if (r.z < finishZ && r.ground) finish(r);
}
function hitFx(s, snd) { G.fx.sfx(snd); G.fx.shake(s); G.fx.buzz(40); G.fx.burst(me.x, me.y + 1.5, me.z, [0xff4f9a, 0xffd23f], 10); }
function dive() { // Shift: forward dive-dash (short cooldown)
  if (dashCD > 0 || me.fin != null || me.stun > 0 || count > 0) return; dashCD = 1.1; const f = Math.hypot(me.vx, me.vz) > 1 ? Math.atan2(me.vx, me.vz) : me.h; me.vx = Math.sin(f) * 21; me.vz = Math.cos(f) * 21; if (!me.ground) me.vy = Math.max(me.vy, 4); G.fx.sfx('dash'); G.fx.burst(me.x, me.y + 0.8, me.z, 0xffffff, 8, { speed: 3, up: 1 }); }
function respawn(r) { const z = r.cp > 0 ? checks[r.cp] + 0.5 : 4; const g = groundUnder(0, z - 1, 50); r.x = r.kind === 'bot' ? r.lane * 0.5 : 0; r.z = z - 1; r.y = (g ? g.y : 0) + 2; r.vx = r.vy = r.vz = 0; r.stun = 0.4; r.ground = null; }
function finish(r) {
  if (r.fin != null) return; r.fin = raceT; results.push({ name: r.name, t: raceT, me: r === me });
  if (r === me) { if (net) net.event({ k: 'fin', t: +raceT.toFixed(3) }); endRace(); }
}
function botBrain(r) {
  // follow the lane, aim for the nearest platform ahead, jump at gaps/obstacles
  let tx = r.lane, ahead = null;
  for (const p of plats) if (p.z < r.z - 0.5 && p.z > r.z - 9 && (!ahead || Math.abs(p.z - (r.z - 4)) < Math.abs(ahead.z - (r.z - 4)))) ahead = p;
  if (ahead && ahead.w < W - 1) tx = Math.max(ahead.x - ahead.w / 2 + 1, Math.min(ahead.x + ahead.w / 2 - 1, ahead.x + r.lane * 0.2));
  const fz = r.z - 2.2, gAhead = groundUnder(r.x, fz, r.y + 0.5), up = ahead && ahead.y > r.y + 0.3 && ahead.z > r.z - 4.5;
  const jump = r.ground && (!gAhead || up || (r.jt <= 0 && Math.random() < 0.004));
  if (jump) r.jt = 1;
  return [(tx - r.x) * 0.35, -0.92, jump];
}

// ---------- multiplayer ----------
const H = {
  onJoin: p => { addPeer(p); toast(p.name + ' joined'); paintMenu(); },
  onLeave: p => { const q = peers.get(p.id); if (!q) return; S.remove(q.r.g); S.remove(q.r.sh); runners.splice(runners.indexOf(q.r), 1); peers.delete(p.id); toast((q.r.name || 'A player') + ' left'); paintMenu(); },
  onHost: () => paintMenu(),
  onState: (id, d) => { const q = peers.get(id); if (!q) return; q.r.tx = d.x; q.r.ty = d.y; q.r.tz = d.z; q.r.th = d.h; q.r.anim = d.a || 'idle'; q.seen = performance.now(); },
  onEvent: (id, d) => { const q = peers.get(id); if (!d) return;
    if (d.k === 'go' && id === net.host() && G.state !== 'play') { course = Math.min(2, Math.max(0, d.c | 0)); document.getElementById('go').click(); }
    else if (d.k === 'fin' && q && q.r.fin == null && G.state === 'play') { q.r.fin = +d.t; results.push({ name: q.r.name, t: +d.t }); } },
  onClose: () => { mpErr = 'Disconnected'; toast('Disconnected from the room'); },
};
if (MPROOM) { try { net = await mpJoin('tumbledash', MPROOM, { ...H, look: DEFAULT_COLORS }); mode = 'online'; } catch (e) { mpErr = e.message || 'Could not join'; net = null; } }
function addPeer(p) { if (peers.has(p.id)) return; const r = mkRunner(p.name, p.look || BOT_COLORS[p.seat % BOT_COLORS.length], 'peer'); r.remote = true; r.tx = r.x; r.ty = r.y; r.tz = r.z; r.th = r.h; runners.push(r); peers.set(p.id, { ...p, r }); r.g.visible = r.sh.visible = false; }

// ---------- UI ----------
function el(tag, cls, html) { const d = document.createElement(tag); d.className = cls; if (html) d.innerHTML = html; document.body.appendChild(d); return d; }
function toast(m) { if (!ui) return; const d = document.createElement('div'); d.className = 'td-toast'; d.textContent = m; ui.toasts.prepend(d); setTimeout(() => d.remove(), 2400); while (ui.toasts.children.length > 3) ui.toasts.lastChild.remove(); }
function paintMenu() {
  const box = ui && ui.menu; if (!box) return;
  const btn = (k, txt, on) => `<button class="td-opt ${on ? 'on' : ''}" data-${k}>${txt}</button>`;
  let h = `<div class="td-row">${COURSES.map((c, i) => btn('c="' + i + '"', c.name, i === course)).join('')}</div>`;
  if (net) {
    const n = peers.size + 1; h += `<div class="td-info"><b>${net.room.startsWith('QP') ? 'Online (quick play)' : 'Room ' + net.room}</b> · ${n} player${n > 1 ? 's' : ''} (max 8)<br>${net.isHost() ? 'You are the host — press Play to start the race for everyone.' : 'Waiting for the host to start…'}<br><a href="tumbledash.html">Leave room</a></div>`;
  } else h += `<div class="td-row">${btn('m="trial"', 'Time trial', mode === 'trial')}${btn('m="bots"', 'Race vs Bots', mode === 'bots')}</div><div class="td-info">${mode === 'bots' ? '4 computer racers (Bot 1–4) join this race.' : 'Just you and the clock.'}</div>`;
  box.innerHTML = h;
  box.querySelectorAll('[data-c]').forEach(b => b.onclick = () => { if (net && !net.isHost()) return; course = +b.dataset.c; localStorage.setItem(COURSE_KEY, course); buildCourse(course); paintMenu(); });
  box.querySelectorAll('[data-m]').forEach(b => b.onclick = () => { mode = b.dataset.m; localStorage.setItem(MODE_KEY, mode); paintMenu(); });
  const go = document.getElementById('go'); if (go) go.style.display = net && !net.isHost() ? 'none' : '';
}
function buildUI() {
  const css = document.createElement('style'); css.textContent = `
  .td-top{position:fixed;top:58px;left:50%;transform:translateX(-50%);display:flex;gap:6px;z-index:5;pointer-events:none}
  .td-pill{background:rgba(10,14,30,.7);color:#fff;border-radius:999px;padding:6px 12px;font:800 14px system-ui,sans-serif}
  .td-count{position:fixed;inset:0;display:flex;align-items:center;justify-content:center;font:900 96px system-ui,sans-serif;color:#fff;text-shadow:0 6px 0 #ff7a1a,0 10px 24px rgba(0,0,0,.4);z-index:6;pointer-events:none}
  .td-toasts{position:fixed;top:96px;left:50%;transform:translateX(-50%);display:flex;flex-direction:column;gap:4px;align-items:center;z-index:6;pointer-events:none}
  .td-toast{background:rgba(10,14,30,.8);color:#fff;border-radius:10px;padding:6px 12px;font:700 13px system-ui,sans-serif}
  .td-joy{position:fixed;left:18px;bottom:40px;width:130px;height:130px;border-radius:50%;background:rgba(28,37,71,.55);border:2px solid var(--line);z-index:6;touch-action:none}
  .td-joy i{position:absolute;left:40px;top:40px;width:50px;height:50px;border-radius:50%;background:var(--cool,#21d4c4);opacity:.9}
  .td-jump{position:fixed;right:22px;bottom:54px;width:96px;height:96px;border-radius:50%;border:0;background:#ff7a1a;color:#fff;font:900 18px system-ui,sans-serif;z-index:6;touch-action:none;box-shadow:0 6px 0 #b8520c}
  .td-dive{right:128px;bottom:40px;width:72px;height:72px;font-size:14px;background:#21a4d4;box-shadow:0 5px 0 #136a8a}
  .td-help{position:fixed;bottom:10px;left:50%;transform:translateX(-50%);color:#fff;font:600 12px system-ui,sans-serif;opacity:.8;z-index:5;pointer-events:none}
  @media (hover:hover) and (pointer:fine){.td-joy,.td-jump{display:none}}
  @media not ((hover:hover) and (pointer:fine)){.td-help{display:none}}
  .td-menu{margin:10px 0 4px}.td-row{display:flex;flex-wrap:wrap;gap:6px;justify-content:center;margin:6px 0}
  .td-opt{background:var(--panel2,#1c2547);color:var(--text,#fff);border:1px solid var(--line,#33406b);border-radius:10px;padding:8px 12px;font:700 14px system-ui,sans-serif;cursor:pointer}
  .td-opt.on{background:#ff7a1a;border-color:#ff7a1a;color:#fff}.td-info{font-size:13px;color:var(--muted,#aab);margin:4px 0}.td-info a{color:var(--cool,#21d4c4)}
  .td-res{margin:8px auto;max-width:260px;text-align:left;font:600 14px system-ui,sans-serif}.td-res div{display:flex;justify-content:space-between;padding:2px 0}.td-res .me{color:#21d4c4}
  .play-hide{display:none!important}`;
  document.head.appendChild(css);
  ui = { top: el('div', 'td-top'), toasts: el('div', 'td-toasts'), count: el('div', 'td-count'), joy: el('div', 'td-joy play-hide', '<i></i>'), jump: el('button', 'td-jump play-hide', 'JUMP'), dive: el('button', 'td-jump td-dive play-hide', 'DIVE'), help: el('div', 'td-help play-hide', 'WASD move · Space jump · Shift dive · mouse look · wheel zoom') };
  const panel = document.querySelector('#over .panel'), go = document.getElementById('go');
  ui.res = document.createElement('div'); ui.res.className = 'td-res'; panel.insertBefore(ui.res, go);
  ui.menu = document.createElement('div'); ui.menu.className = 'td-menu'; panel.insertBefore(ui.menu, go);
  if (!net) { lobbyButtons(panel, 'tumbledash', 'Race real players online'); if (mpErr) { const e = document.createElement('div'); e.className = 'mp-err'; e.textContent = mpErr === 'full' ? 'That room is full (8 max).' : 'Multiplayer: ' + mpErr; panel.appendChild(e); } }
  const J = ui.joy, knob = J.firstChild; let id = null;
  const upd = e => { const r = J.getBoundingClientRect(); let x = (e.clientX - r.left - 65) / 50, y = (e.clientY - r.top - 65) / 50; const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; } joy.x = x; joy.y = y; knob.style.transform = `translate(${x * 40}px,${y * 40}px)`; };
  J.addEventListener('pointerdown', e => { id = e.pointerId; J.setPointerCapture(id); upd(e); });
  J.addEventListener('pointermove', e => { if (e.pointerId === id) upd(e); });
  const end = () => { id = null; joy.x = joy.y = 0; knob.style.transform = ''; }; J.addEventListener('pointerup', end); J.addEventListener('pointercancel', end);
  ui.jump.addEventListener('pointerdown', e => { e.preventDefault(); ui.jumpQ = true; });
  ui.dive.addEventListener('pointerdown', e => { e.preventDefault(); if (G.state === 'play') dive(); });
  paintMenu();
}
const playUI = on => { for (const k of ['joy', 'jump', 'dive', 'help']) ui[k].classList.toggle('play-hide', !on); };
function endRace(msg) {
  if (ended) return; ended = true; playUI(false);
  const place = results.findIndex(r => r.me) + 1, total = runners.length;
  setTimeout(() => {
    const rows = results.slice().sort((a, b) => a.t - b.t).map((r, i) => `<div class="${r.me ? 'me' : ''}"><span>${ord(i + 1)} ${r.name}</span><span>${fmtT(r.t)}</span></div>`).join('');
    const dnf = runners.filter(r => r.fin == null).map(r => `<div><span>— ${r.name}</span><span>racing…</span></div>`).join('');
    ui.res.innerHTML = total > 1 ? rows + dnf : '';
  }, 400);
  if (msg) G.over(null, msg); else G.over(+me.fin.toFixed(2), total > 1 ? `You finished ${ord(place)}!` : 'Finished!');
  paintMenu();
}

// ---------- game ----------
game({
  pause: !net, keys: net ? '[WASD] move · [Space] jump · [Shift] dive-dash · [Mouse] look · [Wheel] zoom' : '[WASD] move · [Space] jump · [Shift] dive-dash · [Mouse] look · [Wheel] zoom · menu: [1] - [9] pick',
  id: 'tumbledash', title: 'Tumble Dash', sky: 0x8fd3ff, fov: 58, fog: [90, 260], lowerBetter: true, fmt: v => v.toFixed(2) + 's', shadowSize: 34, padL: [], padR: [],
  howto: 'Race to the finish arch! Dodge spinning bars, pushers and bouncers. Hit glowing blue pads for a speed boost, and press Shift (or the DIVE button) to dive-dash forward. Fall off and you restart at the last checkpoint.<br>Pick a course and a mode below.',
  init(g) {
    G = g; T = g.T; S = g.scene;
    me = mkRunner(net ? net.name : 'You', DEFAULT_COLORS, 'me'); runners = [me];
    buildCourse(course); buildUI();
    const gy = -26, gr = M.ground(S, 260, 420, 0x5cc85a, { y: gy }); gr.position.z = -90;
    M.scatter(S, 'tree', 70, { area: [120, 200], cz: -90, y: gy, scale: 2.2, avoid: (x) => Math.abs(x) < 16 });
    M.scatter(S, 'rock', 30, { area: [120, 200], cz: -90, y: gy, scale: 2, avoid: (x) => Math.abs(x) < 14 });
    // side flags along the course
    for (let z = 4; z > finishZ; z -= 13) for (const sx of [-1, 1]) { const f = new T.Group(); f.position.set(sx * (W / 2 + 0.6), 0, z); S.add(f);
      const pole = new T.Mesh(new T.CylinderGeometry(0.08, 0.08, 4, 6), new T.MeshStandardMaterial({ color: 0xffffff })); pole.position.y = 2; f.add(pole);
      const fl = new T.Mesh(new T.PlaneGeometry(1.4, 0.9), new T.MeshStandardMaterial({ color: PAL[Math.abs(z) % PAL.length], side: T.DoubleSide })); fl.position.set(sx * -0.7, 3.5, 0); f.add(fl); }
    if (net) for (const p of net.players.values()) addPeer(p);
    G.onPress(k => { if (k === 'act') ui.jumpQ = true; if (k === 'dash' || k === 'use') dive(); });
    cam = orbitCam(G, { dist: 13, pitch: 0.42, min: 1.2, max: 40, height: 1.6, autoBehind: true }); cam.enabled = false;
    G.camera.position.set(0, 12, 26); G.camera.lookAt(0, 0, -10);
    if (/[?&]vrtest=1/.test(location.search)) { G.renderer.render = () => {}; window.__td = { get me() { return me; }, get runners() { return runners; }, get raceT() { return raceT; }, get count() { return count; }, get results() { return results; }, get finishZ() { return finishZ; }, get net() { return net; }, get state() { return G.state; }, peers, setMode: m => { mode = m; paintMenu(); } }; }
  },
  start() {
    if (net && net.isHost()) net.event({ k: 'go', c: course });
    buildCourse(course); results = []; ended = false; raceT = 0; count = 3.2; lastCount = 4; boostT = 0; dashCD = 0; ui.res.innerHTML = '';
    for (const r of runners.filter(r => r.kind === 'bot')) { S.remove(r.g); S.remove(r.sh); }
    runners = runners.filter(r => r.kind !== 'bot');
    if (!net && mode === 'bots') for (let i = 0; i < 4; i++) { const b = mkRunner('Bot ' + (i + 1), BOT_COLORS[i], 'bot'); b.lane = [-6, -2, 2, 6][i]; runners.push(b); }
    const lanes = runners.length;
    runners.forEach((r, i) => { r.fin = null; r.cp = 0; r.stun = 0; r.vx = r.vy = r.vz = 0; r.h = Math.PI; r.ground = null; r.y = 0.5;
      if (!r.remote) { r.x = r.kind === 'bot' ? r.lane : (net ? -7 + ((net.seat % 8) * 2) : 0); r.z = 6 + (r.kind === 'bot' ? 1.5 : 0); } r.g.visible = r.sh.visible = true; void lanes; });
    for (const q of peers.values()) q.r.fin = null;
    cam.enabled = true; cam.snap(0, 0.42, 13); playUI(true); paintMenu();
  },
  idle(g, dt, t) { if (!world) return; for (const p of plats) platAt(p, t); for (const s of sweeps) s.g.rotation.y = t * s.sp; for (const p of pushers) { p.x = Math.sin(t * p.sp + p.ph) * p.amp; p.m.position.x = p.x; }
    if (!ended) { G.camera.position.set(Math.sin(t * 0.2) * 22, 16, 18 + Math.cos(t * 0.2) * 6); G.camera.lookAt(0, 0, -20); }
    animateAll(dt, t); netTick(dt); },
  update(g, dt, t) {
    if (count > 0) { count -= dt; ui.count.textContent = count > 0.2 ? Math.ceil(count - 0.2) : 'GO!'; const cn = count > 0.2 ? Math.ceil(count - 0.2) : 0; if (cn !== lastCount) { lastCount = cn; G.fx.sfx(cn ? 'tap' : 'power'); } if (count <= 0) setTimeout(() => { if (count <= 0) ui.count.textContent = ''; }, 500); }
    else raceT += dt;
    const rt = Math.max(0, raceT);
    for (const p of plats) platAt(p, rt); for (const s of sweeps) s.g.rotation.y = rt * s.sp;
    for (const p of pushers) { p.x = Math.sin(rt * p.sp + p.ph) * p.amp; p.m.position.x = p.x; }
    for (const b of bumpers) { b.pop = Math.max(0, b.pop - dt); const s = 1 + b.pop * 1.2; b.g.scale.set(s, 1, s); b.g.children[0].material.emissiveIntensity = 1 + b.pop * 6 + Math.sin(t * 4 + b.x) * 0.3; }
    for (const p of pads) { p.cd = Math.max(0, p.cd - dt); p.am.opacity = 0.55 + 0.45 * Math.sin(t * 8 + p.z); p.g.children[1].position.z = 0.6 - ((t * 1.5) % 0.6); }
    boostT = Math.max(0, boostT - dt); dashCD = Math.max(0, dashCD - dt);
    if (boostT > 0 && Math.random() < 0.5) G.fx.burst(me.x, me.y + 0.4, me.z, 0x55f0ff, 1, { speed: 1, up: 1, life: 0.4, size: 0.18 });
    const go = count <= 0;
    // me
    const ix = (G.held('right') ? 1 : 0) - (G.held('left') ? 1 : 0) + joy.x, iz = (G.held('down') ? 1 : 0) - (G.held('up') ? 1 : 0) + joy.y;
    const [mx, mz] = cam.move(ix, iz); const jq = ui.jumpQ; ui.jumpQ = false;
    step(me, go ? mx : 0, go ? mz : 0, go && jq, dt);
    for (const r of runners) if (r.kind === 'bot') { r.jt -= dt; if (!go) { step(r, 0, 0, false, dt); continue; } const [bx, bz, bj] = botBrain(r); step(r, bx, bz, bj, dt); }
    animateAll(dt, t);
    cam.update(dt, me.x, me.y, me.z, me.h, me.anim === 'walk'); me.body.visible = me.tag.visible = !cam.first;
    G.sunFollow(me.x, me.z);
    netTick(dt);
    // HUD: place by progress
    const live = runners.slice().sort((a, b) => (a.fin ?? 1e9) - (b.fin ?? 1e9) || (a.remote ? a.tz : a.z) - (b.remote ? b.tz : b.z));
    const place = live.indexOf(me) + 1;
    ui.top.innerHTML = `<span class="td-pill">${COURSES[course].name}</span><span class="td-pill">${fmtT(rt)}</span>${runners.length > 1 ? `<span class="td-pill">${ord(place)} / ${runners.length}</span>` : ''}<span class="td-pill">${Math.max(0, Math.round((me.z - finishZ)))}m</span>`;
    G.setScore(+rt.toFixed(2), fmtT(rt));
    if (rt > LIMIT && me.fin == null) endRace('Out of time');
  },
});
function animateAll(dt, t) {
  for (const r of runners) {
    if (r.remote) { const k = Math.min(1, dt * 10); r.x += ((r.tx ?? r.x) - r.x) * k; r.y += ((r.ty ?? r.y) - r.y) * k; r.z += ((r.tz ?? r.z) - r.z) * k; r.h += Math.atan2(Math.sin((r.th ?? r.h) - r.h), Math.cos((r.th ?? r.h) - r.h)) * k; }
    r.g.position.set(r.x, r.y, r.z); r.g.rotation.y = r.h; animatePlayer(r.body, r.anim, t, dt);
    const g = groundUnder(r.x, r.z, r.y + 0.1); r.sh.visible = r.g.visible && !!g; if (g) r.sh.position.set(r.x, g.y + 0.04, r.z);
  }
}
function netTick(dt) {
  if (!net) return; stateT -= dt; if (stateT > 0) return; stateT = 0.07;
  if (G.state === 'play') net.state({ x: +me.x.toFixed(2), y: +me.y.toFixed(2), z: +me.z.toFixed(2), h: +me.h.toFixed(2), a: me.anim });
  for (const q of peers.values()) q.r.g.visible = q.r.sh.visible = q.seen && performance.now() - q.seen < 3000;
}
