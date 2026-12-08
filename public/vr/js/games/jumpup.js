// Jump Up — bounce ever higher on platforms: springs, movers, crumbly ledges, and monsters to stomp.
import { game, rand, pick } from '../vr.js?v=1';
// ---- local visual helpers (self-contained) ----
const _geo = {}, _mat = {};
function rgeo(T, w, h, d, r) { const k = w + ',' + h + ',' + d + ',' + r; return _geo[k] || (_geo[k] = new T.RoundedBoxGeometry(w, h, d, 2, Math.min(r, w / 2 - 0.001, h / 2 - 0.001, d / 2 - 0.001))); }
function lmat(T, color, emi) { const k = color + ':' + (emi || 0); return _mat[k] || (_mat[k] = new T.MeshLambertMaterial({ color, emissive: emi || 0 })); }
// rounded voxel part
function rb(G, w, h, d, color, x = 0, y = 0, z = 0, parent, r = 0.12, emi) {
  const m = new G.T.Mesh(rgeo(G.T, w, h, d, r), lmat(G.T, color, emi)); m.position.set(x, y, z); (parent || G.scene).add(m); return m;
}
// googly eyes facing +z of parent
function eyes(G, parent, x, y, z, gap, s = 0.3) {
  const T = G.T, out = [];
  for (const sx of [-1, 1]) { const e = rb(G, s, s * 1.15, s * 0.5, 0xffffff, x + sx * gap / 2, y, z, parent, s * 0.2);
    const p = rb(G, s * 0.55, s * 0.62, s * 0.2, 0x15151f, 0, -s * 0.08, s * 0.22, e, s * 0.12);
    rb(G, s * 0.18, s * 0.18, s * 0.08, 0xffffff, s * 0.12, s * 0.12, s * 0.1, p, 0.02); out.push(e); }
  return out;
}
// gradient sky dome (follow camera each frame with sky.position.copy(camera.position))
function skyDome(G, top, mid, bot) {
  const T = G.T, c = document.createElement('canvas'); c.width = 4; c.height = 256; const g = c.getContext('2d');
  const gr = g.createLinearGradient(0, 0, 0, 256); gr.addColorStop(0, top); gr.addColorStop(0.5, mid); gr.addColorStop(1, bot || mid); g.fillStyle = gr; g.fillRect(0, 0, 4, 256);
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace;
  const m = new T.Mesh(new T.SphereGeometry(280, 24, 16), new T.MeshBasicMaterial({ map: t, side: T.BackSide, fog: false, depthWrite: false }));
  m.renderOrder = -1; G.scene.add(m); return m;
}
let _shGeo, _shMat;
function blobShadow(G, r, parent, op = 0.28) {
  const T = G.T; _shGeo = _shGeo || new T.CircleGeometry(1, 18); _shMat = _shMat || new T.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: op, depthWrite: false });
  const m = new T.Mesh(_shGeo, _shMat); m.rotation.x = -Math.PI / 2; m.scale.setScalar(r); (parent || G.scene).add(m); return m;
}
// particle bursts: one InstancedMesh pool
function particles(G, max = 260, size = 0.25) {
  const T = G.T, im = new T.InstancedMesh(new T.BoxGeometry(size, size, size), new T.MeshBasicMaterial({ color: 0xffffff }), max);
  im.frustumCulled = false; G.scene.add(im); const P = [], d = new T.Object3D(), col = new T.Color();
  for (let i = 0; i < max; i++) { P.push({ life: 0, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, s: 1 }); im.setColorAt(i, col.set(0xffffff)); }
  let next = 0;
  const api = {
    mesh: im, grav: 14,
    burst(x, y, z, color, n = 12, sp = 6, up = 4, s = 1) { for (let k = 0; k < n; k++) { const p = P[next]; im.setColorAt(next, col.set(Array.isArray(color) ? color[k % color.length] : color)); next = (next + 1) % max;
      p.life = 0.6 + Math.random() * 0.5; p.x = x; p.y = y; p.z = z; const a = Math.random() * 6.283, v = sp * (0.4 + Math.random() * 0.6);
      p.vx = Math.cos(a) * v; p.vz = Math.sin(a) * v; p.vy = up * (0.5 + Math.random()); p.s = s * (0.6 + Math.random() * 0.8); } im.instanceColor.needsUpdate = true; },
    clear() { for (const p of P) p.life = 0; },
    update(dt) { for (let i = 0; i < max; i++) { const p = P[i];
      if (p.life > 0) { p.life -= dt; p.vy -= api.grav * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; const s = Math.max(0, Math.min(1, p.life * 2)) * p.s; d.position.set(p.x, p.y, p.z); d.rotation.set(p.life * 7, p.life * 5, 0); d.scale.set(s, s, s); }
      else { d.position.set(0, -999, 0); d.scale.set(0.001, 0.001, 0.001); }
      d.updateMatrix(); im.setMatrixAt(i, d.matrix); } im.instanceMatrix.needsUpdate = true; },
  };
  return api;
}
function cloud(G, x, y, z, s = 1, parent) {
  const g = new G.T.Group(); g.position.set(x, y, z); g.scale.setScalar(s);
  rb(G, 3, 1.2, 1.6, 0xffffff, 0, 0, 0, g, 0.5); rb(G, 1.8, 1.4, 1.4, 0xf4f7ff, -0.6, 0.6, 0, g, 0.5); rb(G, 1.4, 1, 1.2, 0xffffff, 0.9, 0.45, 0.1, g, 0.4);
  (parent || G.scene).add(g); return g;
}
function tree(G, x, z, s = 1, parent, c1 = 0x3fae4a, c2 = 0x2e8b3d) {
  const g = new G.T.Group(); g.position.set(x, 0, z); g.scale.setScalar(s);
  rb(G, 0.5, 1.4, 0.5, 0x8a5a33, 0, 0.7, 0, g, 0.08); rb(G, 1.8, 1.2, 1.8, c1, 0, 1.9, 0, g, 0.25); rb(G, 1.2, 0.9, 1.2, c2, 0, 2.8, 0, g, 0.22);
  (parent || G.scene).add(g); return g;
}
// ---- end helpers ----
// test hook: advance game logic quickly without rendering (used by headless tests only)
function testHook(G, O) { window.__tick = (n, dt = 1 / 30) => { for (let i = 0; i < n && G.state === 'play'; i++) O.update(G, dt, performance.now() / 1000 + i * dt); return G.state; }; }

const HW = 5.2, G_ = 30, JV = 15.5, SPRING = 27;
let coins = [], ncoin = 0, cstreak = 0, edgeGlow = [], edges, hero, body, legs, P, x, y, vx, vy, plats, mons, world, camY, maxY, score, nextY, sky, pfx, ptr, face, dead, hudEl, bg, stomps, facing;
function mkPlat(G, kind, px, py) {
  const T = G.T, g = new T.Group(); g.position.set(px, py, 0); world.add(g);
  const C = { normal: [0x8a5a33, 0x58c24f], move: [0x3d5a9a, 0x6fd3ff], crumble: [0x8a6a4a, 0xc8a070], once: [0xdfe6ff, 0xffffff] }[kind];
  rb(G, 1.9, 0.35, 0.9, C[0], 0, -0.12, 0, g, 0.12); rb(G, 2.0, 0.16, 0.95, C[1], 0, 0.1, 0, g, 0.06);
  if (kind === 'crumble') for (const sx of [-0.45, 0.35]) rb(G, 0.06, 0.4, 0.96, 0x4a3020, sx, -0.05, 0, g, 0.02);
  if (kind === 'normal') for (let i = 0; i < 3; i++) rb(G, 0.12, 0.14, 0.12, pick([0xff6fae, 0xffd23f, 0xffffff]), rand(-0.8, 0.8), 0.24, rand(-0.3, 0.3), g, 0.03);
  if (kind === 'once') { for (const sx of [-1, 1]) rb(G, 0.7, 0.4, 0.8, 0xffffff, sx * 0.7, 0.05, 0, g, 0.2); }
  const p = { g, kind, x: px, y: py, w: 1.0, alive: true, t: rand(0, 6), sp: kind === 'move' ? rand(1.5, 3) * (Math.random() < 0.5 ? 1 : -1) : 0, spring: null, fall: 0 };
  plats.push(p); return p;
}
function addSpring(G, p) { const T = G.T, s = new T.Group(); s.position.set(rand(-0.5, 0.5), 0.18, 0); p.g.add(s);
  for (let i = 0; i < 3; i++) rb(G, 0.42, 0.08, 0.42, 0xb8bfd0, 0, i * 0.12 + 0.05, 0, s, 0.03); rb(G, 0.56, 0.1, 0.56, 0xff3355, 0, 0.42, 0, s, 0.04); p.spring = s; }
function mkMonster(G, py) {
  const T = G.T, g = new T.Group(), c = pick([0xb05cff, 0xff6b3d, 0x21d4c4]); g.position.set(rand(-HW + 1, HW - 1), py, 0); world.add(g);
  rb(G, 1.4, 1.1, 1.0, c, 0, 0, 0, g, 0.35);
  for (const sx of [-1, 1]) { rb(G, 0.5, 0.25, 0.3, new T.Color(c).multiplyScalar(0.7).getHex(), sx * 0.9, 0.15, 0, g, 0.1); const h = new T.Mesh(new T.ConeGeometry(0.14, 0.4, 5), lmat(T, 0xfff2d6)); h.position.set(sx * 0.4, 0.7, 0); g.add(h); }
  const f = new T.Group(); f.position.set(0, 0.1, 0.5); g.add(f); eyes(G, f, 0, 0.12, 0, 0.42, 0.26);
  for (const sx of [-1, 1]) { const b = rb(G, 0.3, 0.07, 0.05, 0x111111, sx * 0.2, 0.36, 0.02, f, 0.02); b.rotation.z = sx * 0.45; }
  for (let i = 0; i < 3; i++) { const tth = new T.Mesh(new T.ConeGeometry(0.06, 0.14, 4), lmat(T, 0xffffff)); tth.position.set(-0.14 + i * 0.14, -0.2, 0.03); tth.rotation.x = Math.PI; f.add(tth); }
  rb(G, 0.5, 0.06, 0.04, 0x2a0010, 0, -0.17, 0.02, f, 0.02);
  const wings = []; for (const sx of [-1, 1]) { const w = rb(G, 0.7, 0.08, 0.5, 0xe8f0ff, sx * 0.95, 0.45, -0.1, g, 0.04); wings.push(w); }
  const m = { g, x: g.position.x, y: py, bx: g.position.x, t: rand(0, 6), wings, alive: true, fall: 0 }; mons.push(m); return m;
}
function genUpTo(G, top) {
  while (nextY < top) {
    const h = nextY, diff = Math.min(1, h / 400);
    const gap = rand(1.4, 1.9 + diff * 1.6);
    nextY += gap;
    const r = Math.random();
    let kind = 'normal';
    if (h > 25 && r < 0.12 + diff * 0.18) kind = 'move'; else if (h > 40 && r < 0.3 + diff * 0.15) kind = 'once';
    const p = mkPlat(G, kind, rand(-HW + 1, HW - 1), nextY);
    if (kind === 'normal' && h > 15 && Math.random() < 0.08) addSpring(G, p);
    if (h > 20 && Math.random() < 0.18 + diff * 0.15) { const c = mkPlat(G, 'crumble', rand(-HW + 1, HW - 1), nextY - gap * 0.5); if (Math.abs(c.x - p.x) < 2) { c.x = c.x > 0 ? c.x - 3 : c.x + 3; c.g.position.x = c.x; } }
    if (h > 6 && Math.random() < 0.28) { const cx = rand(-HW + 1, HW - 1), cy = nextY - gap * 0.5 + 0.4, n = Math.random() < 0.3 ? 3 : 1; for (let i = 0; i < n; i++) mkCoin(G, Math.max(-HW + 0.6, Math.min(HW - 0.6, cx + (i - (n - 1) / 2) * 0.9)), cy + Math.abs(i - (n - 1) / 2) * -0.3); }
    if (h > 60 && Math.random() < 0.05 + diff * 0.06 && nextY - (mons.at(-1)?.y || 0) > 14) mkMonster(G, nextY + gap * 0.5 + 0.8);
  }
}
function mkCoin(G, cx, cy) { const T = G.T, g = new T.Group(); g.position.set(cx, cy, 0); world.add(g);
  const c = new T.Mesh(_geo.coin || (_geo.coin = new T.CylinderGeometry(0.32, 0.32, 0.1, 16)), _mat.coin || (_mat.coin = new T.MeshStandardMaterial({ color: 0xffd23f, emissive: 0xb07a00, emissiveIntensity: 0.6, metalness: 0.4, roughness: 0.35 }))); c.rotation.x = Math.PI / 2; g.add(c);
  rb(G, 0.12, 0.3, 0.14, 0xfff3a0, 0, 0, 0, g, 0.04, 0x806000);
  coins.push({ g, x: cx, y: cy, t: rand(0, 6), alive: true }); }
const wrap = v => (v > HW + 0.6 ? v - 2 * (HW + 0.6) : v < -HW - 0.6 ? v + 2 * (HW + 0.6) : v);
let O; const G0 = game(O = {
  id: 'jumpup', title: 'Jump Up', sky: 0x9ad4ff, fov: 50, padAlways: false,
  howto: 'Boing bounces by itself — steer left and right to land on platforms and climb!<br>Red springs launch you, brown ledges crumble, cloud ledges vanish. Stomp monsters from above; touching them any other way is a fall. Grab gold coins (+10, chains build a combo).<br>◀ ▶ / A D, or hold the left / right side of the screen.',
  padL: ['left'], padR: ['right'],
  keys: '[A][D] / [←][→] steer',
  init(G) {
    const { T, scene } = G;
    sky = skyDome(G, '#3f8fff', '#9ad4ff', '#e6f6ff'); pfx = particles(G, 200, 0.18);
    world = new T.Group(); scene.add(world);
    bg = new T.Group(); scene.add(bg);
    for (let i = 0; i < 60; i++) cloud(G, rand(-26, 26), i * 9 + rand(-3, 3), rand(-50, -36), rand(1.5, 2.6), bg);
    for (let i = 0; i < 40; i++) { const s = rand(1, 3); const m = rb(G, s, s, s, pick([0xffffff, 0xd8ecff]), rand(-30, 30), 300 + i * 25, rand(-40, -25), bg, 0.3); }
    // hills at bottom
    for (let i = -4; i <= 4; i++) { const h = rand(3, 6); rb(G, 5, h, 4, i % 2 ? 0x6dbb5a : 0x58a84a, i * 4.5, -4 - 3 + h / 2, -8, scene, 0.8); tree(G, i * 4.5 + 1, -8, 1.2, scene).position.y = -7 + h; }
    rb(G, 60, 2, 10, 0x6dbb5a, 0, -5, -2, scene, 0.3);
    // glowing wrap-portal edges of the play column
    edges = new T.Group(); scene.add(edges);
    for (const sx of [-1, 1]) { const ex = sx * (HW + 0.9); rb(G, 0.25, 40, 0.25, 0x9a7bff, ex, 0, 0, edges, 0.1, 0x3a2a88);
      for (let i = 0; i < 14; i++) rb(G, 0.5, 0.18, 0.5, 0xd8ccff, ex, -20 + i * 3, 0, edges, 0.08, 0x4a3aa0);
      const glow = new T.Mesh(new T.PlaneGeometry(1.6, 40), new T.MeshBasicMaterial({ color: 0x9a7bff, transparent: true, opacity: 0.14, depthWrite: false })); glow.position.set(ex - sx * 0.5, 0, -0.2); edges.add(glow); edgeGlow.push(glow); }
    { const sun = new T.Mesh(new T.CircleGeometry(4, 32), new T.MeshBasicMaterial({ color: 0xfff2b0, fog: false })); sun.position.set(14, 10, -60); bg.add(sun); const halo = new T.Mesh(new T.CircleGeometry(7, 32), new T.MeshBasicMaterial({ color: 0xfff6d0, transparent: true, opacity: 0.35, fog: false, depthWrite: false })); halo.position.set(14, 10, -60.1); bg.add(halo); }
    // Boing — a springy voxel alien
    P = new T.Group(); scene.add(P); hero = new T.Group(); P.add(hero); body = new T.Group(); hero.add(body);
    rb(G, 0.9, 0.85, 0.75, 0x7cff6b, 0, 0.75, 0, body, 0.3);
    rb(G, 0.55, 0.3, 0.1, 0xc8ffb8, 0, 0.55, 0.36, body, 0.08);
    face = new T.Group(); face.position.set(0, 0.92, 0.38); body.add(face); eyes(G, face, 0, 0, 0, 0.32, 0.2);
    rb(G, 0.18, 0.07, 0.05, 0x1a4a10, 0, -0.18, 0.02, face, 0.02);
    for (const sx of [-1, 1]) { const an = rb(G, 0.06, 0.4, 0.06, 0x3fae4a, sx * 0.2, 1.32, 0, body, 0.02); an.rotation.z = -sx * 0.3; rb(G, 0.16, 0.16, 0.16, 0xffd23f, 0, 0.24, 0, an, 0.06, 0x5a4400); rb(G, 0.18, 0.4, 0.2, 0x7cff6b, sx * 0.55, 0.7, 0, body, 0.08); }
    legs = new T.Group(); hero.add(legs);
    for (let i = 0; i < 4; i++) rb(G, 0.34, 0.06, 0.34, i % 2 ? 0xb8bfd0 : 0x8a92a8, 0, 0.08 + i * 0.08, 0, legs, 0.02);
    rb(G, 0.5, 0.1, 0.45, 0x2a3566, 0, 0.02, 0, legs, 0.04);
    blobShadow(G, 0.4, P, 0.2).position.y = -0.02;
    ptr = new Map();
    const el = G.renderer.domElement;
    el.addEventListener('pointerdown', e => { ptr.set(e.pointerId, e.clientX < innerWidth / 2 ? -1 : 1); });
    addEventListener('pointermove', e => { if (ptr.has(e.pointerId)) ptr.set(e.pointerId, e.clientX < innerWidth / 2 ? -1 : 1); });
    const up = e => ptr.delete(e.pointerId); addEventListener('pointerup', up); addEventListener('pointercancel', up);
    hudEl = document.createElement('div'); hudEl.style.cssText = 'position:fixed;top:62px;right:12px;z-index:5;background:rgba(20,27,51,.75);border-radius:10px;padding:5px 10px;font:800 13px system-ui;color:#fff;pointer-events:none';
    document.body.append(hudEl);
    this.reset(G);
  },
  reset(G) {
    G.clear(world); plats = []; mons = []; coins = []; ncoin = 0; cstreak = 0; nextY = 0;
    mkPlat(G, 'normal', 0, 0); for (const sx of [-3, 3]) mkPlat(G, 'normal', sx, 0.8);
    nextY = 1; genUpTo(G, 30);
    x = 0; y = 0.3; vx = 0; vy = JV; camY = 0; maxY = 0; score = 0; dead = false; stomps = 0; facing = 1;
    P.position.set(0, 0.3, 0); P.visible = true; hero.rotation.set(0, 0, 0);
  },
  start(G) { this.reset(G); pfx.clear(); ptr.clear(); },
  idle(G, dt, t) { if (G.state !== 'over') { P.position.y = 0.3 + Math.abs(Math.sin(t * 3)) * 1.8; legs.scale.y = 1 + Math.sin(t * 6) * 0.3; } tickWorld(G, dt, t); cam(G, dt); pfx.update(dt); },
  update(G, dt, t) {
    let ix = 0; if (G.held('left')) ix -= 1; if (G.held('right')) ix += 1; for (const v of ptr.values()) ix += v; ix = Math.max(-1, Math.min(1, ix));
    vx += (ix * 9 - vx) * Math.min(1, dt * (ix ? 8 : 4)); if (ix) facing = ix;
    const oy = y; vy -= G_ * dt; x = wrap(x + vx * dt); y += vy * dt;
    tickWorld(G, dt, t);
    if (!dead) {
      // land on platforms
      if (vy < 0) for (const p of plats) { if (!p.alive || p.fall) continue; const top = p.y + 0.18;
        if (oy >= top - 0.05 && y <= top && Math.abs(x - p.x) < p.w + 0.3) {
          if (p.kind === 'crumble') { p.fall = 0.01; G.fx.sfx('hit'); pfx.burst(p.x, p.y, 0, [0x8a6a4a, 0xc8a070], 10, 3, 2, 0.8); continue; }
          y = top; cstreak = 0; if (p.spring && Math.abs(x - (p.x + p.spring.position.x)) < 0.6) { vy = SPRING; p.spring.scale.y = 1.8; G.fx.sfx('power'); G.fx.shake(0.3); pfx.burst(x, y, 0, [0xff3355, 0xffffff], 10, 4, 4, 0.8); }
          else { vy = JV; G.fx.sfx('jump'); }
          legs.scale.y = 0.4; body.scale.set(1.2, 0.8, 1.2);
          if (p.kind === 'once') { p.alive = false; p.fall = 0.01; pfx.burst(p.x, p.y, 0, 0xffffff, 14, 4, 2, 1); }
          else pfx.burst(x, y, 0, 0xffffff, 3, 1.5, 1, 0.5);
          break; } }
      // monsters
      for (const m of mons) { if (!m.alive) continue; const dx = Math.abs(x - m.x), dyy = y - m.y;
        if (dx < 1.1 && dyy > -1.6 && dyy < 0.9) { if (vy < 0 && dyy > 0.1) { m.alive = false; m.fall = 0.01; vy = JV * 1.15; stomps++; pfx.burst(m.x, m.y, 0, [0xffd23f, 0xffffff], 18, 6, 5, 1); G.fx.sfx('boom'); G.fx.shake(0.6); G.fx.pop('STOMP +25', m.x, m.y + 1, 0, '#ffd23f'); G.fx.buzz(40); }
          else { dead = true; vy = Math.min(vy, 2); G.fx.sfx('hurt'); G.fx.shake(1); G.fx.flash('#ff4f5e', 0.3); pfx.burst(x, y + 0.6, 0, [0x7cff6b, 0xffffff], 16, 5, 4, 0.9); } } }
    }
    P.position.set(x, y, 0); hero.rotation.y += ((facing > 0 ? 0.35 : -0.35) - hero.rotation.y) * Math.min(1, dt * 8);
    if (dead) hero.rotation.z += dt * 8;
    legs.scale.y += (1 + Math.max(-0.4, Math.min(0.6, vy * 0.04)) - legs.scale.y) * Math.min(1, dt * 10);
    body.scale.x += (1 - body.scale.x) * Math.min(1, dt * 10); body.scale.y += (1 - body.scale.y) * Math.min(1, dt * 10); body.scale.z = body.scale.x;
    body.position.y = (legs.scale.y - 1) * 0.3;
    for (const c of coins) { if (!c.alive) continue; if (!dead && Math.abs(x - c.x) < 0.75 && Math.abs(y + 0.7 - c.y) < 0.9) { c.alive = false; c.g.visible = false; ncoin++; cstreak++; G.fx.sfx('coin'); pfx.burst(c.x, c.y, 0, [0xffd23f, 0xfff3a0], 8, 3, 3, 0.7); G.fx.pop('+10', c.x, c.y + 0.6, 0, '#ffd23f'); if (cstreak > 1) G.fx.combo(cstreak); } }
    for (let i = coins.length - 1; i >= 0; i--) if (coins[i].y < camY - 16) { world.remove(coins[i].g); coins.splice(i, 1); }
    if (y > maxY) maxY = y;
    score = Math.floor(maxY * 2) + stomps * 25 + ncoin * 10;
    genUpTo(G, camY + 30);
    for (let i = plats.length - 1; i >= 0; i--) if (plats[i].y < camY - 16) { world.remove(plats[i].g); plats.splice(i, 1); }
    for (let i = mons.length - 1; i >= 0; i--) if (mons[i].y < camY - 16) { world.remove(mons[i].g); mons.splice(i, 1); }
    cam(G, dt);
    if (y < camY - visH(G) - 1.5) { G.over(score, dead ? 'Bonked by a monster!' : 'Fell!'); return; }
    G.setScore(score); hudEl.textContent = Math.floor(maxY) + ' m';
    pfx.update(dt);
    window.__plats = plats.filter(p => p.alive && !p.fall).map(p => [+p.x.toFixed(2), +p.y.toFixed(2), p.kind]); window.__dbg = { x: +x.toFixed(2), y: +y.toFixed(2), vy: +vy.toFixed(1), maxY: +maxY.toFixed(1), plats: plats.length, mons: mons.length, dead };
  },
});
function visH(G) { return Math.tan(25 * Math.PI / 180) * camDist(G); }
function camDist(G) { return Math.max(13, (HW + 1.2) / Math.tan(25 * Math.PI / 180) / G.aspect); }
function cam(G, dt) {
  if (y - 1 > camY) camY += (y - 1 - camY) * Math.min(1, dt * 8);
  const d = camDist(G); G.camera.position.set(0, camY + 1.5, d); G.camera.lookAt(0, camY + 1.5, 0); sky.position.copy(G.camera.position);
  bg.position.y = camY * 0.6; edges.position.y = camY + 1.5 - ((camY * 1) % 3);
}
function tickWorld(G, dt, t) {
  for (const c of coins) if (c.alive) { c.t += dt; c.g.rotation.y = c.t * 3; c.g.position.y = c.y + Math.sin(c.t * 2.5) * 0.12; }
  edgeGlow.forEach((g, i) => g.material.opacity = 0.12 + Math.sin(t * 3 + i) * 0.06);
  for (const p of plats) { if (p.kind === 'move' && !p.fall) { p.x += p.sp * dt; if (Math.abs(p.x) > HW - 1) { p.sp *= -1; p.x = Math.sign(p.x) * (HW - 1); } p.g.position.x = p.x; }
    if (p.spring) p.spring.scale.y += (1 - p.spring.scale.y) * Math.min(1, dt * 8);
    if (p.fall) { p.fall += dt; p.g.position.y = p.y - p.fall * p.fall * 12; p.g.rotation.z = p.fall * (p.kind === 'crumble' ? 1.5 : 0); p.g.scale.setScalar(Math.max(0.01, 1 - p.fall)); if (p.fall > 1) { p.alive = false; p.g.visible = false; } } }
  for (const m of mons) { m.t += dt; if (m.alive) { m.x = m.bx + Math.sin(m.t * 1.2) * 2.2; m.g.position.set(m.x, m.y + Math.sin(m.t * 3) * 0.25, 0); m.wings.forEach((w, i) => w.rotation.z = (i ? -1 : 1) * Math.sin(m.t * 18) * 0.6); }
    else if (m.fall) { m.fall += dt; m.g.position.y = m.y - m.fall * m.fall * 14; m.g.rotation.z += dt * 6; } }
}
testHook(G0, O);
