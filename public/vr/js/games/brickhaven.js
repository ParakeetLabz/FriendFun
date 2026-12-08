// Brick Haven — voxel sandbox. Break and place blocks, build anything. World saves on this device.
// Original terrain, blocks and art. Third-person (FunTopia player) with orbit camera; zoom all the way in for first person.
import { game, rand } from '../vr.js?v=1';
import { buildPlayer, animatePlayer, DEFAULT_COLORS } from '../player.js?v=1';
import { orbitCam } from '../camera.js?v=1';
import { M } from '../models.js?v=1';

const SX = 56, SY = 28, SZ = 56, CH = 14, WATER = 6;
const SAVE = 'voxelrush_brickhaven_v1';
// id: [name, top, side, bottom]
const B = [null,
  ['Grass', 0x62c94f, 0x8a6a45, 0x7a5a38], ['Dirt', 0x8a6a45, 0x8a6a45, 0x7a5a38], ['Stone', 0x8d939c, 0x8d939c, 0x7d838c],
  ['Sand', 0xe8d79a, 0xe1cd8b, 0xd8c47f], ['Log', 0xa47a46, 0x6e4c2a, 0xa47a46], ['Leaves', 0x3fa34d, 0x37943f, 0x2f8436],
  ['Planks', 0xc99a5b, 0xbb8b4c, 0xb07f42], ['Brick', 0xc2523c, 0xb44a35, 0xa8432f], ['Glass', 0xbfe9ff, 0xa9e0ff, 0x9fd6f5],
  ['Gold', 0xffd23f, 0xf5c22e, 0xe8b21f], ['Water', 0x3d8bff, 0x3a80ea, 0x3577d9], ['Snow', 0xf4f8ff, 0xe8eef8, 0xdfe6f2],
  ['Cyan', 0x21d4c4, 0x1cbfb0, 0x17a99c], ['Pink', 0xff4f9a, 0xf0438c, 0xe23a80], ['Purple', 0x7c4dff, 0x6f42ef, 0x6438e0],
];
const HOT = [1, 2, 3, 4, 7, 8, 9, 10, 5, 6, 13, 14, 15, 12];
const vox = new Uint8Array(SX * SY * SZ);
const I = (x, y, z) => x + SX * (z + SZ * y);
const inb = (x, y, z) => x >= 0 && y >= 0 && z >= 0 && x < SX && y < SY && z < SZ;
const get = (x, y, z) => inb(x, y, z) ? vox[I(x, y, z)] : (y < 0 ? 3 : 0);
const solid = (x, y, z) => { const v = get(x, y, z); return v !== 0 && v !== 11; };

let clouds = [], gold = 0, xhair = null, G, T, S, cam, me, chunks = {}, chunkMeshes = [], mat, glassMat, waterMat, ui, sel = 0, mode = 'place', placed = 0, dirty = false, saveT = 0, joy = { x: 0, y: 0 }, cursor, jumpQ = false;

// ---------- terrain ----------
function hash(x, z, s) { let h = (x * 374761393 + z * 668265263 + s * 982451653) | 0; h = (h ^ (h >>> 13)) * 1274126177; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
function noise(x, z, s) { const xi = Math.floor(x), zi = Math.floor(z), xf = x - xi, zf = z - zi, u = xf * xf * (3 - 2 * xf), v = zf * zf * (3 - 2 * zf);
  const a = hash(xi, zi, s), b = hash(xi + 1, zi, s), c = hash(xi, zi + 1, s), d = hash(xi + 1, zi + 1, s); return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v; }
function generate(seed) {
  vox.fill(0);
  for (let x = 0; x < SX; x++) for (let z = 0; z < SZ; z++) {
    const n = noise(x / 16, z / 16, seed) * 0.6 + noise(x / 7, z / 7, seed + 1) * 0.3 + noise(x / 3, z / 3, seed + 2) * 0.1;
    const edge = Math.min(x, z, SX - 1 - x, SZ - 1 - z) / 6, h = Math.max(2, Math.min(SY - 6, Math.round(3 + n * 13 * Math.min(1, edge + 0.35))));
    for (let y = 0; y <= h; y++) vox[I(x, y, z)] = y === h ? (h <= WATER ? 4 : h > 14 ? 12 : 1) : y > h - 3 ? (h <= WATER ? 4 : 2) : 3;
    for (let y = h + 1; y <= WATER; y++) vox[I(x, y, z)] = 11;
    if (h > WATER + 1 && h < 14 && hash(x, z, seed + 9) < 0.018 && x > 2 && z > 2 && x < SX - 3 && z < SZ - 3 && Math.hypot(x - SX / 2, z - SZ / 2) > 9) tree(x, h + 1, z, seed);
    if (h > 9 && hash(x, z, seed + 7) < 0.01) vox[I(x, h - 1, z)] = 10;
  }
}
function tree(x, y, z, seed) {
  const th = 4 + Math.floor(hash(x, z, seed + 3) * 2);
  for (let dy = -2; dy <= 1; dy++) for (let dx = -2; dx <= 2; dx++) for (let dz = -2; dz <= 2; dz++) {
    if (Math.abs(dx) + Math.abs(dz) + Math.max(0, dy) * 2 > 3) continue; const X = x + dx, Y = y + th + dy, Z = z + dz; if (inb(X, Y, Z) && !vox[I(X, Y, Z)]) vox[I(X, Y, Z)] = 6; }
  for (let k = 0; k < th; k++) if (inb(x, y + k, z)) vox[I(x, y + k, z)] = 5;
}

// ---------- meshing ----------
const FACES = [ // dir, 4 corners, shade, which colour (0 top 1 side 2 bottom)
  [[0, 1, 0], [[0, 1, 1], [1, 1, 1], [1, 1, 0], [0, 1, 0]], 1.0, 0], [[0, -1, 0], [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]], 0.55, 2],
  [[1, 0, 0], [[1, 0, 1], [1, 0, 0], [1, 1, 0], [1, 1, 1]], 0.8, 1], [[-1, 0, 0], [[0, 0, 0], [0, 0, 1], [0, 1, 1], [0, 1, 0]], 0.8, 1],
  [[0, 0, 1], [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]], 0.9, 1], [[0, 0, -1], [[1, 0, 0], [0, 0, 0], [0, 1, 0], [1, 1, 0]], 0.68, 1],
];
const colCache = {};
function buildChunk(cx, cz) {
  const key = cx + ',' + cz, old = chunks[key];
  if (old) for (const m of old) { S.remove(m); m.geometry.dispose(); const i = chunkMeshes.indexOf(m); if (i >= 0) chunkMeshes.splice(i, 1); }
  const out = [];
  for (const pass of [0, 1, 2]) { // 0 opaque, 1 glass, 2 water
    const pos = [], col = [], idx = []; let n = 0;
    for (let y = 0; y < SY; y++) for (let z = cz * CH; z < Math.min(SZ, cz * CH + CH); z++) for (let x = cx * CH; x < Math.min(SX, cx * CH + CH); x++) {
      const v = vox[I(x, y, z)]; if (!v) continue; const p = v === 9 ? 1 : v === 11 ? 2 : 0; if (p !== pass) continue;
      for (const [d, cs, sh, ci] of FACES) {
        const nv = get(x + d[0], y + d[1], z + d[2]);
        if (nv && !((nv === 9 || nv === 11) && nv !== v)) continue;
        const k = v * 8 + ci, base = colCache[k] || (colCache[k] = new T.Color(B[v][1 + ci]));
        const jit = 0.94 + hash(x * 3 + ci, z * 5 + y * 7, 1) * 0.08, s = sh * jit;
        const top = v === 11 && d[1] === 1 ? -0.12 : 0;
        for (const c of cs) { pos.push(x + c[0], y + c[1] + (c[1] ? top : 0), z + c[2]); col.push(base.r * s, base.g * s, base.b * s); }
        idx.push(n, n + 1, n + 2, n, n + 2, n + 3); n += 4;
      }
    }
    if (!n) continue;
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new T.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals();
    const m = new T.Mesh(g, pass === 0 ? mat : pass === 1 ? glassMat : waterMat); m.renderOrder = pass; if (G.shadows && pass === 0) { m.castShadow = m.receiveShadow = true; }
    S.add(m); out.push(m); if (pass === 0) chunkMeshes.push(m);
  }
  chunks[key] = out;
}
function buildAll() { for (let cx = 0; cx < Math.ceil(SX / CH); cx++) for (let cz = 0; cz < Math.ceil(SZ / CH); cz++) buildChunk(cx, cz); }
function touch(x, z) { const cx = Math.floor(x / CH), cz = Math.floor(z / CH); buildChunk(cx, cz);
  if (x % CH === 0 && cx > 0) buildChunk(cx - 1, cz); if (x % CH === CH - 1 && x < SX - 1) buildChunk(cx + 1, cz);
  if (z % CH === 0 && cz > 0) buildChunk(cx, cz - 1); if (z % CH === CH - 1 && z < SZ - 1) buildChunk(cx, cz + 1); }

// ---------- save ----------
function save() {
  let s = '', run = 0, cur = vox[0];
  const parts = []; for (let i = 0; i <= vox.length; i++) { const v = i < vox.length ? vox[i] : -1; if (v === cur && run < 65535) run++; else { parts.push(cur, run); cur = v; run = 1; } }
  const u = new Uint8Array(parts.length / 2 * 3); for (let i = 0, j = 0; i < parts.length; i += 2, j += 3) { u[j] = parts[i]; u[j + 1] = parts[i + 1] >> 8; u[j + 2] = parts[i + 1] & 255; }
  for (let i = 0; i < u.length; i += 4096) s += String.fromCharCode.apply(null, u.subarray(i, i + 4096));
  try { localStorage.setItem(SAVE, JSON.stringify({ v: 1, w: btoa(s), p: [me.x, me.y, me.z], placed, gold })); dirty = false; } catch (e) { toast('Could not save (storage full)'); }
}
function load() {
  try { const d = JSON.parse(localStorage.getItem(SAVE) || 'null'); if (!d || d.v !== 1) return false; const s = atob(d.w); let k = 0;
    for (let j = 0; j < s.length; j += 3) { const v = s.charCodeAt(j), r = (s.charCodeAt(j + 1) << 8) | s.charCodeAt(j + 2); vox.fill(v, k, k + r); k += r; }
    placed = d.placed | 0; gold = d.gold | 0; return d.p; } catch (e) { return false; }
}

// ---------- player physics ----------
const PW = 0.3, PH = 1.75;
function collides(x, y, z) {
  for (let X = Math.floor(x - PW); X <= Math.floor(x + PW); X++) for (let Y = Math.floor(y); Y <= Math.floor(y + PH - 0.01); Y++) for (let Z = Math.floor(z - PW); Z <= Math.floor(z + PW); Z++) if (solid(X, Y, Z)) return true;
  return false;
}
function physics(dt, ix, iz) {
  const inWater = get(Math.floor(me.x), Math.floor(me.y + 0.5), Math.floor(me.z)) === 11, sp = (inWater ? 3.2 : 5.4) * (G.held('dash') ? 1.6 : 1);
  me.vx += (ix * sp - me.vx) * Math.min(1, dt * 12); me.vz += (iz * sp - me.vz) * Math.min(1, dt * 12);
  if (jumpQ && (me.ground || inWater)) { if (me.ground && !inWater) G.fx.sfx('jump'); me.vy = inWater ? 4.5 : 8.6; me.ground = false; }
  me.vy -= (inWater ? 9 : 26) * dt; if (inWater) me.vy = Math.max(me.vy, -3);
  const mv = (ax, d) => { const n = { x: me.x, y: me.y, z: me.z }; n[ax] += d; if (!collides(n.x, n.y, n.z)) { me[ax] = n[ax]; return true; }
    if (ax !== 'y' && me.ground && !collides(n.x, n.y + 1.01, n.z) && !collides(me.x, me.y + 1.01, me.z)) { me.y += 1.01; me[ax] = n[ax]; return true; } return false; };   // auto step-up
  mv('x', me.vx * dt); mv('z', me.vz * dt);
  me.ground = false; if (!mv('y', me.vy * dt)) { if (me.vy < 0) me.ground = true; me.vy = 0; }
  me.x = Math.max(0.4, Math.min(SX - 0.4, me.x)); me.z = Math.max(0.4, Math.min(SZ - 0.4, me.z));
  if (me.y < -10) spawn();
  if (Math.hypot(ix, iz) > 0.1) { const want = Math.atan2(ix, iz); me.h += Math.atan2(Math.sin(want - me.h), Math.cos(want - me.h)) * Math.min(1, dt * 12); }
  me.anim = !me.ground && !inWater ? 'jump' : Math.hypot(me.vx, me.vz) > 0.6 ? 'walk' : 'idle';
}
function topY(x, z) { for (let y = SY - 1; y >= 0; y--) if (solid(x, y, z)) return y + 1; return 1; }
function spawn() { const x = SX >> 1, z = SZ >> 1; me.x = x + 0.5; me.z = z + 0.5; me.y = topY(x, z) + 0.05; me.vx = me.vy = me.vz = 0; }

// ---------- picking ----------
const rc = { o: null, d: null };
function pick(nx, ny) {
  rc.o = G.camera.position.clone(); rc.d = new T.Vector3(nx, ny, 0.5).unproject(G.camera).sub(rc.o).normalize();
  // start past the player when in third person so we don't hit the avatar's own column first
  let x = Math.floor(rc.o.x), y = Math.floor(rc.o.y), z = Math.floor(rc.o.z); const d = rc.d;
  const st = [Math.sign(d.x), Math.sign(d.y), Math.sign(d.z)], td = [Math.abs(1 / d.x), Math.abs(1 / d.y), Math.abs(1 / d.z)];
  const tm = [d.x > 0 ? (x + 1 - rc.o.x) * td[0] : (rc.o.x - x) * td[0], d.y > 0 ? (y + 1 - rc.o.y) * td[1] : (rc.o.y - y) * td[1], d.z > 0 ? (z + 1 - rc.o.z) * td[2] : (rc.o.z - z) * td[2]];
  let n = [0, 0, 0], t = 0; const reach = cam.dist + 9;
  while (t < reach) {
    const v = get(x, y, z); if (v && v !== 11 && inb(x, y, z)) return { x, y, z, n };
    const a = tm[0] < tm[1] ? (tm[0] < tm[2] ? 0 : 2) : (tm[1] < tm[2] ? 1 : 2); t = tm[a]; tm[a] += td[a];
    if (a === 0) x += st[0]; else if (a === 1) y += st[1]; else z += st[2]; n = [0, 0, 0]; n[a] = -st[a];
  }
  return null;
}
function act(nx, ny, m = mode) {
  const h = pick(nx, ny); if (!h) return;
  if (m === 'break') { if (h.y === 0) return toast('That\u2019s bedrock'); const was = vox[I(h.x, h.y, h.z)]; vox[I(h.x, h.y, h.z)] = 0; touch(h.x, h.z); burst(h.x + 0.5, h.y + 0.5, h.z + 0.5, B[was || 3][1]); dirty = true;
    if (was === 10) { gold++; G.fx.sfx('coin'); G.fx.burst(h.x + 0.5, h.y + 0.7, h.z + 0.5, [0xffd23f, 0xfff3a0], 18, { speed: 4 }); G.fx.pop('+1 gold', h.x + 0.5, h.y + 1.2, h.z + 0.5, '#ffd23f'); toast('Gold found: ' + gold); } else G.fx.sfx('hit'); return; }
  const x = h.x + h.n[0], y = h.y + h.n[1], z = h.z + h.n[2]; if (!inb(x, y, z) || (vox[I(x, y, z)] && vox[I(x, y, z)] !== 11)) return;
  vox[I(x, y, z)] = HOT[sel];
  if (collides(me.x, me.y, me.z)) { vox[I(x, y, z)] = 0; return toast('You\u2019re standing there'); }
  touch(x, z); placed++; dirty = true; G.setScore(placed, placed + ' placed'); G.fx.sfx('tap'); G.fx.burst(x + 0.5, y + 0.5, z + 0.5, B[HOT[sel]][1], 6, { speed: 2.5, up: 1.5 });
  if (placed % 50 === 0) { G.fx.sfx('power'); G.fx.toast(placed + ' blocks placed!'); }
}
// keyboard / mouse-look aim: screen centre when the pointer is locked or the mouse isn't hovering
const DESK = matchMedia('(hover:hover) and (pointer:fine)').matches;
const aimNow = () => (document.pointerLockElement || !hover) ? [0, 0.08] : hover;
let parts = [];
function burst(x, y, z, c) { for (let i = 0; i < 8; i++) { const m = new T.Mesh(pgeo, new T.MeshLambertMaterial({ color: c })); m.position.set(x, y, z); S.add(m); parts.push({ m, vx: rand(-3, 3), vy: rand(2, 6), vz: rand(-3, 3), t: 0.8 }); } }
let pgeo;

// ---------- UI ----------
function el(tag, cls, html, parent = document.body) { const d = document.createElement(tag); d.className = cls; if (html) d.innerHTML = html; parent.appendChild(d); return d; }
function toast(m) { if (!ui) return; const d = el('div', 'bh-toast', '', ui.toasts); d.textContent = m; setTimeout(() => d.remove(), 2000); while (ui.toasts.children.length > 3) ui.toasts.lastChild.remove(); }
function hex(c) { return '#' + c.toString(16).padStart(6, '0'); }
function paintHot() { ui.hot.innerHTML = HOT.map((v, i) => `<button class="bh-slot ${i === sel ? 'on' : ''}" data-i="${i}" title="${B[v][0]}"><i style="background:linear-gradient(${hex(B[v][1])} 45%, ${hex(B[v][2])} 45%)"></i></button>`).join('');
  ui.hot.querySelectorAll('button').forEach(b => b.onclick = () => { sel = +b.dataset.i; if (mode !== 'place') setMode('place'); paintHot(); toast(B[HOT[sel]][0]); }); }
function setMode(m) { mode = m; ui.mode.textContent = m === 'place' ? 'Mode: Place' : 'Mode: Break'; ui.mode.classList.toggle('brk', m === 'break'); }
function buildUI() {
  const css = document.createElement('style'); css.textContent = `
  .bh-hot{position:fixed;left:50%;bottom:10px;transform:translateX(-50%);display:flex;gap:4px;z-index:6;background:rgba(10,14,30,.6);padding:5px;border-radius:12px;max-width:96vw;overflow-x:auto}
  .bh-slot{width:38px;height:38px;flex:0 0 auto;border-radius:8px;border:2px solid transparent;background:rgba(255,255,255,.08);padding:4px;cursor:pointer}.bh-slot.on{border-color:#ffd23f}
  .bh-slot i{display:block;width:100%;height:100%;border-radius:4px;box-shadow:inset 0 -3px 0 rgba(0,0,0,.25)}
  .bh-side{position:fixed;right:12px;top:64px;display:flex;flex-direction:column;gap:6px;z-index:6}
  .bh-side button{background:rgba(10,14,30,.75);color:#fff;border:1px solid rgba(255,255,255,.2);border-radius:10px;padding:8px 10px;font:800 13px system-ui,sans-serif;cursor:pointer}
  .bh-side .brk{background:#c2523c}
  .bh-toasts{position:fixed;top:64px;left:50%;transform:translateX(-50%);display:flex;flex-direction:column;gap:4px;align-items:center;z-index:6;pointer-events:none}
  .bh-toast{background:rgba(10,14,30,.8);color:#fff;border-radius:10px;padding:5px 12px;font:700 13px system-ui,sans-serif}
  .bh-joy{position:fixed;left:14px;bottom:70px;width:120px;height:120px;border-radius:50%;background:rgba(28,37,71,.5);border:2px solid var(--line,#33406b);z-index:6;touch-action:none}
  .bh-joy i{position:absolute;left:35px;top:35px;width:50px;height:50px;border-radius:50%;background:#21d4c4;opacity:.9}
  .bh-jump{position:fixed;right:16px;bottom:80px;width:84px;height:84px;border-radius:50%;border:0;background:#ff7a1a;color:#fff;font:900 16px system-ui,sans-serif;z-index:6;touch-action:none;box-shadow:0 5px 0 #b8520c}
  .bh-help{position:fixed;bottom:64px;left:50%;transform:translateX(-50%);color:#fff;font:600 12px system-ui,sans-serif;opacity:.85;z-index:5;pointer-events:none;text-shadow:0 1px 2px #000;white-space:nowrap}
  @media (hover:hover) and (pointer:fine){.bh-joy,.bh-jump{display:none}.bh-hot{bottom:50px}.bh-help{bottom:108px}} @media not ((hover:hover) and (pointer:fine)){.bh-help{display:none}}
  .bh-x{position:fixed;left:50%;top:calc(50% - 4vh);width:22px;height:22px;margin:-11px 0 0 -11px;z-index:5;pointer-events:none}.bh-x:before,.bh-x:after{content:'';position:absolute;background:#fff;box-shadow:0 0 3px #000}.bh-x:before{left:10px;top:2px;width:2px;height:18px}.bh-x:after{top:10px;left:2px;height:2px;width:18px}
  @media not ((hover:hover) and (pointer:fine)){.bh-x{display:none}}
  .bh-hide{display:none!important}`;
  document.head.appendChild(css);
  ui = { hot: el('div', 'bh-hot bh-hide'), side: el('div', 'bh-side bh-hide'), toasts: el('div', 'bh-toasts'), joy: el('div', 'bh-joy bh-hide', '<i></i>'), jump: el('button', 'bh-jump bh-hide', 'JUMP'),
    help: el('div', 'bh-help bh-hide', 'WASD move · Space jump · E place · F break · Q mode · 1–9 / Z X blocks · mouse look · wheel zoom') };
  ui.x = el('div', 'bh-x bh-hide');
  ui.mode = el('button', '', 'Mode: Place', ui.side); ui.mode.onclick = () => setMode(mode === 'place' ? 'break' : 'place');
  el('button', '', 'Save', ui.side).onclick = () => { save(); toast('World saved'); };
  el('button', '', 'Menu', ui.side).onclick = () => { save(); G.over(placed, 'World saved'); };
  paintHot();
  const J = ui.joy, knob = J.firstChild; let id = null;
  const upd = e => { const r = J.getBoundingClientRect(); let x = (e.clientX - r.left - 60) / 45, y = (e.clientY - r.top - 60) / 45; const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; } joy.x = x; joy.y = y; knob.style.transform = `translate(${x * 35}px,${y * 35}px)`; };
  J.addEventListener('pointerdown', e => { id = e.pointerId; J.setPointerCapture(id); upd(e); }); J.addEventListener('pointermove', e => { if (e.pointerId === id) upd(e); });
  const end = () => { id = null; joy.x = joy.y = 0; knob.style.transform = ''; }; J.addEventListener('pointerup', end); J.addEventListener('pointercancel', end);
  ui.jump.addEventListener('pointerdown', e => { e.preventDefault(); jumpQ = true; }); ui.jump.addEventListener('pointerup', () => { jumpQ = false; });
  const panel = document.querySelector('#over .panel'), go = document.getElementById('go');
  const nw = document.createElement('button'); nw.className = 'btn'; nw.textContent = 'New world'; nw.style.cssText = 'margin-left:8px;background:var(--panel2,#1c2547)';
  nw.onclick = () => { if (!confirm('Start a new world? Your current world will be replaced.')) return; localStorage.removeItem(SAVE); generate((Math.random() * 1e6) | 0); placed = 0; buildAll(); spawn(); save(); toast('New world'); };
  go.after(nw);
  addEventListener('keydown', e => { if (G.state !== 'play' || e.repeat) return; if (e.code === 'KeyQ') { setMode(mode === 'place' ? 'break' : 'place'); G.fx.sfx('select'); }
    if (e.code === 'KeyE') { const a = aimNow(); act(a[0], a[1], 'place'); } if (e.code === 'KeyF') { const a = aimNow(); act(a[0], a[1], 'break'); }
    if (e.code === 'KeyX' || e.code === 'KeyZ') { sel = (sel + (e.code === 'KeyX' ? 1 : HOT.length - 1)) % HOT.length; paintHot(); toast(B[HOT[sel]][0]); G.fx.sfx('select'); }
    const n = /^Digit[1-9]$/.test(e.code) ? +e.code.slice(5) : 0; if (n) { sel = n - 1; paintHot(); toast(B[HOT[sel]][0]); } });
  G.renderer.domElement.addEventListener('mousedown', e => { if (e.button === 2 && G.state === 'play') { const r = G.renderer.domElement.getBoundingClientRect(); right = [(e.clientX - r.left) / r.width * 2 - 1, -(e.clientY - r.top) / r.height * 2 + 1, e.clientX, e.clientY]; } });
  G.renderer.domElement.addEventListener('mouseup', e => { if (e.button === 2 && right && Math.hypot(e.clientX - right[2], e.clientY - right[3]) < 6) { const a = document.pointerLockElement ? [0, 0.08] : right; act(a[0], a[1], 'break'); } right = null; });
}
let right = null, hover = null;
const playUI = on => { for (const k of ['hot', 'side', 'joy', 'jump', 'help', 'x']) ui[k].classList.toggle('bh-hide', !on); };

game({
  id: 'brickhaven', title: 'Brick Haven', sky: 0x9ed8ff, fov: 62, fog: [45, 110], shadowSize: 36, padL: [], padR: [],
  keys: '[WASD] move · [Space] jump · [Shift] sprint · [E] place · [F] break · [Q] mode · [1]-[9] / [Z][X] block · mouse look',
  howto: 'Explore, dig and build anything you like. Dig up hidden gold blocks underground!<br>Tap a block to place your selected block on it — switch to Break mode to dig. Drag to look, pinch to zoom (all the way in for first person). Your world saves on this device.',
  init(g) {
    G = g; T = g.T; S = g.scene;
    mat = new T.MeshLambertMaterial({ vertexColors: true });
    glassMat = new T.MeshLambertMaterial({ vertexColors: true, transparent: true, opacity: 0.45, depthWrite: false });
    waterMat = new T.MeshLambertMaterial({ vertexColors: true, transparent: true, opacity: 0.72, depthWrite: false });
    pgeo = new T.BoxGeometry(0.18, 0.18, 0.18);
    const body = buildPlayer(DEFAULT_COLORS, 'smile'); body.scale.setScalar(0.34); const pg = new T.Group(); pg.add(body); S.add(pg);
    me = { g: pg, body, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, h: 0, ground: false, anim: 'idle' };
    const p = load(); if (!p) generate((Math.random() * 1e6) | 0);
    buildAll(); if (p) { me.x = p[0]; me.y = p[1]; me.z = p[2]; if (collides(me.x, me.y, me.z)) spawn(); } else spawn();
    cursor = new T.LineSegments(new T.EdgesGeometry(new T.BoxGeometry(1.02, 1.02, 1.02)), new T.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9 })); cursor.visible = false; S.add(cursor);
    buildUI(); G.setScore(placed, placed + ' placed');
    G.onPress(k => { if (k === 'act') jumpQ = true; });
    addEventListener('keyup', e => { if (e.code === 'Space') jumpQ = false; });
    let dn = null; G.renderer.domElement.addEventListener('pointerdown', e => { dn = [e.clientX, e.clientY]; });
    G.onTap((nx, ny, e) => { if (document.pointerLockElement) { if (e && e.button !== 2) act(0, 0.08); return; } if ((e && e.button === 2) || (dn && e && Math.hypot(e.clientX - dn[0], e.clientY - dn[1]) > 8)) return; act(nx, ny); });
    G.renderer.domElement.addEventListener('pointermove', e => { if (e.pointerType !== 'mouse') { hover = null; return; } const r = G.renderer.domElement.getBoundingClientRect(); hover = [(e.clientX - r.left) / r.width * 2 - 1, -(e.clientY - r.top) / r.height * 2 + 1]; });
    G.renderer.domElement.addEventListener('contextmenu', e => e.preventDefault());
    for (let i = 0; i < 9; i++) { const c = M.cloud(); c.scale.setScalar(2 + Math.random() * 2); c.position.set(Math.random() * SX * 1.6 - SX * 0.3, 34 + Math.random() * 8, Math.random() * SZ * 1.6 - SZ * 0.3); c.userData.v = 0.6 + Math.random() * 0.8; S.add(c); clouds.push(c); }
    cam = orbitCam(G, { dist: 8, pitch: 0.5, min: 0.6, max: 26, height: 1.5, colliders: chunkMeshes, autoBehind: false }); cam.enabled = false;
    G.camera.position.set(SX / 2 + 30, 30, SZ / 2 + 30); G.camera.lookAt(SX / 2, 6, SZ / 2);
    addEventListener('beforeunload', () => { if (dirty) save(); });
    if (/[?&]vrtest=1/.test(location.search)) { G.renderer.render = () => {}; window.__bh = { get me() { return me; }, get placed() { return placed; }, get mode() { return mode; }, get: (x, y, z) => get(x, y, z), act, setMode, pick, save, load: () => load(), SX, SZ, topY, get cam() { return cam; }, select: i => { sel = i; } }; }
  },
  start() { cam.enabled = true; cam.snap(me.h + Math.PI, 0.5, 8); playUI(true); toast('Tap a block to build on it'); },
  idle(g, dt, t) { for (const c of clouds) { c.position.x += c.userData.v * dt; if (c.position.x > SX * 1.4) c.position.x = -SX * 0.4; } waterMat.opacity = 0.66 + Math.sin(t * 1.5) * 0.06; G.camera.position.set(SX / 2 + Math.sin(t * 0.1) * 44, 30, SZ / 2 + Math.cos(t * 0.1) * 44); G.camera.lookAt(SX / 2, 6, SZ / 2); playUI(false); },
  update(g, dt, t) {
    const ix = (G.held('right') ? 1 : 0) - (G.held('left') ? 1 : 0) + joy.x, iz = (G.held('down') ? 1 : 0) - (G.held('up') ? 1 : 0) + joy.y;
    const [mx, mz] = cam.move(ix, iz); physics(dt, mx, mz); if (!G.held('act') && !ui.jump.matches(':active')) jumpQ = false;
    if (cam.locked || cam.first) me.h = cam.yaw + Math.PI;
    me.g.position.set(me.x, me.y, me.z); me.g.rotation.y = me.h; animatePlayer(me.body, me.anim, t, dt);
    cam.update(dt, me.x, me.y, me.z); me.body.visible = !cam.first;
    G.sunFollow(me.x, me.z);
    for (const c of clouds) { c.position.x += c.userData.v * dt; if (c.position.x > SX * 1.4) c.position.x = -SX * 0.4; } waterMat.opacity = 0.66 + Math.sin(t * 1.5) * 0.06;
    cursor.material.opacity = 0.6 + Math.sin(t * 6) * 0.3; cursor.material.color.set(mode === 'break' ? 0xff6a5a : 0xffffff);
    const am = aimNow(), h = (DESK || hover) && pick(am[0], am[1]); cursor.visible = !!h; if (h) cursor.position.set(h.x + 0.5, h.y + 0.5, h.z + 0.5);
    for (let i = parts.length - 1; i >= 0; i--) { const q = parts[i]; q.t -= dt; q.vy -= 18 * dt; q.m.position.x += q.vx * dt; q.m.position.y += q.vy * dt; q.m.position.z += q.vz * dt; if (q.t <= 0) { S.remove(q.m); parts.splice(i, 1); } }
    saveT -= dt; if (saveT <= 0) { saveT = 8; if (dirty) save(); }
  },
});
