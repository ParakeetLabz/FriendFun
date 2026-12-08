// Land Grab — solo: leave a trail outside your land and loop back to claim it. Beetles chew trails!
import { game, rand, pick } from '../vr.js?v=1';
import { buildPlayer, animatePlayer } from '../player.js?v=1';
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

const N = 44, STEP0 = 7.5;
const DIRS = [[0, -1], [1, 0], [0, 1], [-1, 0]]; // up right down left (screen)
let gems = [], gemGeo, gemMat, sprintT = 0, sprintCD = 0, own, tiles, dummy, colN1, colN2, colOwn, colOwn2, colTrail, hero, P, cx, cz, dir, qdir, prog, trail, mons, mGroup, level, timeLeft, score, claimed, target, sky, pfx, hudEl, msgEl, msgT, moving, stepT, deadT;
const idx = (x, z) => z * N + x;
const inb = (x, z) => x >= 0 && z >= 0 && x < N && z < N;
const wx = x => x - N / 2 + 0.5;
function setTile(i) {
  const x = i % N, z = (i / N) | 0, o = own[i];
  const h = o === 1 ? 0.7 : o === 2 ? 0.5 : 0.35;
  dummy.position.set(wx(x), h / 2 - 0.3, wx(z)); dummy.scale.set(0.98, h, 0.98); dummy.updateMatrix(); tiles.setMatrixAt(i, dummy.matrix);
  tiles.setColorAt(i, o === 1 ? ((x + z) % 2 ? colOwn : colOwn2) : o === 2 ? colTrail : ((x + z) % 2 ? colN1 : colN2));
  tiles.instanceMatrix.needsUpdate = true; tiles.instanceColor.needsUpdate = true;
}
function say(t, c = '#ffd23f') { msgEl.textContent = t; msgEl.style.color = c; msgEl.style.opacity = 1; msgT = 1.6; }
function countOwn() { let n = 0; for (let i = 0; i < N * N; i++) if (own[i] === 1) n++; return n; }
// ---- beetle monster ----
function mkBeetle(G, kind) {
  const T = G.T, g = new T.Group(), c = kind ? 0xff4d6d : 0xb05cff, c2 = kind ? 0x8a1030 : 0x4a1a8a;
  const body = new T.Group(); g.add(body);
  rb(G, 1.0, 0.55, 1.2, c, 0, 0.5, -0.05, body, 0.25);
  rb(G, 0.08, 0.5, 1.1, c2, 0, 0.6, -0.05, body, 0.03);
  for (const s of [-1, 1]) rb(G, 0.18, 0.2, 0.3, 0xffd23f, s * 0.32, 0.72, -0.25, body, 0.08);
  const head = rb(G, 0.7, 0.45, 0.45, c2, 0, 0.45, 0.65, body, 0.15);
  const ef = new T.Group(); ef.position.set(0, 0.62, 0.88); body.add(ef); eyes(G, ef, 0, 0, 0, 0.32, 0.2);
  for (const s of [-1, 1]) { const m = rb(G, 0.1, 0.1, 0.4, 0xeeeeee, s * 0.2, 0.32, 0.95, body, 0.04); m.rotation.y = -s * 0.5; }
  const legs = [];
  for (const s of [-1, 1]) for (const z of [-0.4, 0, 0.4]) { const l = rb(G, 0.5, 0.1, 0.1, 0x222233, s * 0.6, 0.25, z, body, 0.04); l.rotation.z = s * 0.4; legs.push(l); }
  const sh = blobShadow(G, 0.8, g, 0.3); sh.position.y = -0.28;
  mGroup.add(g);
  return { g, body, legs, x: 0, z: 0, vx: 0, vz: 0, sp: kind ? 4.2 : 3, kind, think: 0 };
}
function placeBeetle(m) {
  for (let k = 0; k < 60; k++) { const x = rand(2, N - 2), z = rand(2, N - 2); if (own[idx(x | 0, z | 0)]) continue; if (Math.hypot(x - cx, z - cz) < 12) continue; m.x = x; m.z = z; break; }
  const a = rand(0, 6.28); m.vx = Math.cos(a) * m.sp; m.vz = Math.sin(a) * m.sp;
}
function newLevel(G) {
  own.fill(0); trail = [];
  const c = N / 2 | 0; for (let z = c - 3; z <= c + 2; z++) for (let x = c - 3; x <= c + 2; x++) own[idx(x, z)] = 1;
  for (let i = 0; i < N * N; i++) setTile(i);
  cx = c; cz = c; dir = 0; qdir = 0; prog = 0; moving = true;
  for (const m of mons) mGroup.remove(m.g); mons = [];
  const n = 2 + level; for (let i = 0; i < n; i++) { const m = mkBeetle(G, i >= 3 ? 1 : 0); placeBeetle(m); mons.push(m); }
  for (const g of gems) G.scene.remove(g.m); gems = []; for (let k = 0; k < 5; k++) spawnGem(G); sprintT = 0; sprintCD = 0;
  target = Math.min(75, 35 + level * 5); timeLeft = 75 + level * 5; claimed = countOwn();
  P.position.set(wx(cx), 0.4, wx(cz));
}
function spawnGem(G) { // time crystal on wild land: +5 s and +10 points
  if (!gemGeo) { gemGeo = new G.T.OctahedronGeometry(0.42, 0); gemMat = new G.T.MeshLambertMaterial({ color: 0xffd23f, emissive: 0x8a6a00 }); }
  for (let k = 0; k < 40; k++) { const x = (rand(1, N - 1)) | 0, z = (rand(1, N - 1)) | 0; if (own[idx(x, z)]) continue; if (Math.hypot(x - cx, z - cz) < 5) continue; const m = new G.T.Mesh(gemGeo, gemMat); m.position.set(wx(x), 0.9, wx(z)); G.scene.add(m); gems.push({ m, x, z }); return; } }
function capture(G) {
  for (const i of trail) own[i] = 1; trail = [];
  // flood from border through non-owned
  const seen = new Uint8Array(N * N), st = [];
  for (let i = 0; i < N; i++) for (const j of [idx(i, 0), idx(i, N - 1), idx(0, i), idx(N - 1, i)]) if (own[j] !== 1 && !seen[j]) { seen[j] = 1; st.push(j); }
  while (st.length) { const j = st.pop(), x = j % N, z = (j / N) | 0; for (const [dx, dz] of DIRS) { const nx = x + dx, nz = z + dz; if (!inb(nx, nz)) continue; const k = idx(nx, nz); if (!seen[k] && own[k] !== 1) { seen[k] = 1; st.push(k); } } }
  let got = 0;
  for (let i = 0; i < N * N; i++) { if (own[i] !== 1 && !seen[i]) { own[i] = 1; got++; } }
  for (let i = 0; i < N * N; i++) setTile(i);
  // beetles trapped inside are captured
  let caught = 0;
  for (let k = mons.length - 1; k >= 0; k--) { const m = mons[k], i = idx(Math.max(0, Math.min(N - 1, m.x | 0)), Math.max(0, Math.min(N - 1, m.z | 0)));
    if (own[i] === 1) { caught++; pfx.burst(wx(0) + m.x - 0.5, 1, wx(0) + m.z - 0.5, [0xffd23f, 0xffffff, m.kind ? 0xff4d6d : 0xb05cff], 24, 7, 6, 1.4); placeBeetle(m); m.g.scale.setScalar(0.01); } }
  const prev = claimed; claimed = countOwn(); const gain = claimed - prev;
  score += gain + caught * 50; G.fx.sfx(caught ? 'combo' : gain > 40 ? 'power' : 'coin'); if (caught) G.fx.combo(caught + 1); G.fx.pop('+' + gain, P.position.x, 1.6, P.position.z, '#7fffe0');
  for (let k = gems.length - 1; k >= 0; k--) if (own[idx(gems[k].x, gems[k].z)] === 1) { const g = gems[k]; timeLeft += 3; score += 10; G.fx.burst(g.m.position.x, 1, g.m.position.z, 0xffd23f, 10); G.scene.remove(g.m); gems.splice(k, 1); spawnGem(G); }
  pfx.burst(P.position.x, 1, P.position.z, [0x21d4c4, 0xffffff], 14, 5, 5, 1);
  if (caught) say('Beetle trapped! +' + caught * 50, '#ffd23f'); else if (gain > 40) say('+' + gain + ' land!', '#7fffe0');
  if (claimed / (N * N) * 100 >= target) {
    G.fx.flash('#7fff7a', 0.25); G.fx.sfx('win'); score += Math.ceil(timeLeft) * 5; say('Level ' + level + ' clear! +' + Math.ceil(timeLeft) * 5 + ' time bonus', '#7fff7a'); level++; newLevel(G);
  }
}
function die(G, msg) {
  if (G.state !== 'play') return;
  pfx.burst(P.position.x, 1.2, P.position.z, [0xff4d6d, 0xffffff, 0xffd23f], 40, 9, 7, 1.5);
  hero.visible = false; G.fx.sfx('hurt'); G.fx.shake(1.2); G.fx.flash('#ff4d6d', 0.35); G.over(score, msg);
}
let O; const G0 = game(O = {
  id: 'landgrab', title: 'Land Grab', sky: 0x8fd3ff, fov: 50, swipe: true,
  keys: '[Arrows] / [WASD] steer · [Shift] sprint', howto: 'Leave your land to draw a trail, then loop back home to claim everything inside. Claim the target % before time runs out!<br>Beetles bite trails — if one touches your trail or you while you\'re outside, you\'re out. Trap beetles inside a loop for +50. Gold time crystals give +5 s when you run over them (or +3 s if you claim them).<br>Arrows / WASD / swipe · Shift (or tap the sprint pill) to sprint.',
  padL: ['left', 'right'], padR: ['up', 'down'],
  init(G) {
    const { T, scene } = G; dummy = new T.Object3D();
    sky = skyDome(G, '#4aa8ff', '#bfe6ff', '#eaf6ff'); pfx = particles(G, 260, 0.25);
    colN1 = new T.Color(0x7ccf5a); colN2 = new T.Color(0x6dbf4d); colOwn = new T.Color(0x21d4c4); colOwn2 = new T.Color(0x1cbfb0); colTrail = new T.Color(0x9ffff2);
    own = new Uint8Array(N * N);
    tiles = new T.InstancedMesh(new T.BoxGeometry(1, 1, 1), new T.MeshLambertMaterial({ color: 0xffffff }), N * N); scene.add(tiles);
    for (let i = 0; i < N * N; i++) setTile(i);
    // island base + fence + scenery
    rb(G, N + 3, 2, N + 3, 0x8a6a4a, 0, -1.4, 0, scene, 0.4); rb(G, N + 1, 0.3, N + 1, 0x5aa846, 0, -0.35, 0, scene, 0.1);
    const water = new T.Mesh(new T.PlaneGeometry(600, 600), new T.MeshLambertMaterial({ color: 0x3aa0e0 })); water.rotation.x = -Math.PI / 2; water.position.y = -1.8; scene.add(water);
    for (let i = 0; i < 4; i++) for (let k = 0; k <= N + 1; k += 2) { const s = i < 2 ? 1 : -1, along = k - (N + 1) / 2, edge = s * (N / 2 + 0.6);
      const x = i % 2 ? edge : along, z = i % 2 ? along : edge; rb(G, 0.3, 0.9, 0.3, 0xf1e3c6, x, 0.15, z, scene, 0.08); }
    for (let i = 0; i < 26; i++) { const a = rand(0, 6.28), d = rand(N * 0.8, N * 1.4); const isl = new T.Group(); isl.position.set(Math.cos(a) * d, -1.6, Math.sin(a) * d); scene.add(isl);
      rb(G, rand(3, 6), 1, rand(3, 6), 0x6dbb5a, 0, 0.3, 0, isl, 0.3); tree(G, 0, 0, rand(0.8, 1.3), isl).position.y = 0.8; }
    for (let i = 0; i < 18; i++) cloud(G, rand(-120, 120), rand(50, 66), rand(-120, 120), rand(2, 3.5));
    P = new T.Group(); scene.add(P); hero = buildPlayer({ torso: '#21d4c4', lleg: '#1a3a6a', rleg: '#1a3a6a' }, 'grin'); hero.scale.setScalar(0.36); P.add(hero);
    blobShadow(G, 0.7, P, 0.3).position.y = 0.02;
    mGroup = new T.Group(); scene.add(mGroup); mons = [];
    const go = d => { if (G.state !== 'play') return; if (d === (dir + 2) % 4 && trail.length) return; qdir = d; moving = true; };
    G.onPress(k => { if (k === 'dash' || k === 'use') { if (sprintCD <= 0) { sprintT = 1.4; sprintCD = 5; G.fx.sfx('dash'); G.fx.pop('SPRINT!', P.position.x, 1.8, P.position.z, '#21d4c4'); } }
      if (k === 'up') go(0); if (k === 'right') go(1); if (k === 'down') go(2); if (k === 'left') go(3); });
    hudEl = document.createElement('div'); hudEl.style.cssText = 'position:fixed;top:62px;left:12px;right:12px;z-index:5;display:flex;justify-content:center;gap:8px;pointer-events:none;font:800 13px system-ui;color:#fff';
    msgEl = document.createElement('div'); msgEl.style.cssText = 'position:fixed;top:24%;left:0;right:0;text-align:center;font:900 24px system-ui;text-shadow:0 3px 0 rgba(0,0,0,.35);opacity:0;transition:opacity .3s;pointer-events:none;z-index:5';
    document.body.append(hudEl, msgEl);
    level = 1; score = 0; newLevel(G); msgT = 0;
  },
  start(G) { level = 1; score = 0; hero.visible = true; pfx.clear(); newLevel(G); },
  idle(G, dt, t) {
    animatePlayer(hero, G.state === 'over' ? 'fall' : 'idle', t, dt);
    const a = t * 0.12, R = G.aspect < 0.8 ? 62 : 44;
    G.camera.position.set(Math.sin(a) * R * 0.5, R * 0.9, Math.cos(a) * R * 0.5 + R * 0.4); G.camera.lookAt(0, 0, 0); sky.position.copy(G.camera.position);
    moveBeetles(G, dt, t, false); pfx.update(dt);
  },
  update(G, dt, t) {
    timeLeft -= dt; if (timeLeft <= 0) { timeLeft = 0; die(G, 'Time up!'); return; }
    sprintT = Math.max(0, sprintT - dt); sprintCD = Math.max(0, sprintCD - dt);
    for (let k = gems.length - 1; k >= 0; k--) { const g = gems[k]; g.m.rotation.y += dt * 2.5; g.m.position.y = 0.9 + Math.sin(t * 3 + g.x) * 0.15; if (g.x === cx && g.z === cz) { timeLeft += 5; score += 10; G.fx.sfx('coin'); G.fx.pop('+5s', g.m.position.x, 1.8, g.m.position.z, '#ffd23f'); G.fx.burst(g.m.position.x, 1, g.m.position.z, 0xffd23f, 12); G.scene.remove(g.m); gems.splice(k, 1); spawnGem(G); } }
    if (sprintT > 0 && Math.random() < 0.4) pfx.burst(P.position.x, 0.4, P.position.z, 0x9ffff2, 1, 1, 1, 0.6);
    const step = (STEP0 + level * 0.2) * (sprintT > 0 ? 1.6 : 1);
    if (moving) {
      prog += dt * step;
      while (prog >= 1) {
        prog -= 1; cx += DIRS[dir][0]; cz += DIRS[dir][1];
        const i = idx(cx, cz);
        if (own[i] === 1) { if (trail.length) capture(G); }
        else { own[i] = 2; trail.push(i); setTile(i); }
        if (G.state !== 'play') return;
        // decide next
        if (qdir !== (dir + 2) % 4 || !trail.length) dir = qdir;
        const nx = cx + DIRS[dir][0], nz = cz + DIRS[dir][1];
        if (!inb(nx, nz)) { moving = false; prog = 0; break; }
        if (own[idx(nx, nz)] === 2) { die(G, 'Tripped over your own trail!'); return; }
      }
      if (moving && prog === 0) { const nx = cx + DIRS[dir][0], nz = cz + DIRS[dir][1]; if (!inb(nx, nz)) moving = false; }
    } else { // waiting at wall: allow new direction
      const nx = cx + DIRS[qdir][0], nz = cz + DIRS[qdir][1];
      if (inb(nx, nz) && own[idx(nx, nz)] !== 2) { dir = qdir; moving = true; }
    }
    const fx = cx + (moving ? DIRS[dir][0] * prog : 0), fz = cz + (moving ? DIRS[dir][1] * prog : 0);
    P.position.set(wx(fx), own[idx(cx, cz)] === 1 ? 0.4 : 0.2, wx(fz));
    P.rotation.y += ((Math.atan2(DIRS[dir][0], DIRS[dir][1]) - P.rotation.y + Math.PI * 3) % (Math.PI * 2) - Math.PI) * Math.min(1, dt * 14);
    animatePlayer(hero, moving ? 'walk' : 'idle', t * 1.3, dt);
    if (moveBeetles(G, dt, t, true)) return;
    const pct = claimed / (N * N) * 100;
    G.setScore(score);
    const m = Math.floor(timeLeft / 60), s = Math.floor(timeLeft % 60);
    const pill = (txt, bg) => `<span style="background:${bg};border-radius:9px;padding:5px 9px">${txt}</span>`;
    hudEl.innerHTML = pill('Lv ' + level, 'rgba(20,27,51,.8)') + pill(pct.toFixed(1) + '% / ' + target + '%', pct >= target * 0.8 ? 'rgba(20,140,120,.9)' : 'rgba(20,27,51,.8)') + pill('⏱ ' + m + ':' + String(s).padStart(2, '0'), timeLeft < 15 ? 'rgba(200,40,70,.9)' : 'rgba(20,27,51,.8)') + pill(sprintT > 0 ? 'SPRINT!' : sprintCD > 0 ? 'Sprint ' + Math.ceil(sprintCD) + 's' : 'Sprint ready', sprintCD <= 0 ? 'rgba(20,140,120,.9)' : 'rgba(20,27,51,.8)');
    const R = G.aspect < 0.8 ? 30 : 22;
    G.camera.position.lerp(new G.T.Vector3(P.position.x, R, P.position.z + R * 0.62), Math.min(1, dt * 4)); G.camera.lookAt(G.camera.position.x, 0, G.camera.position.z - R * 0.62); sky.position.copy(G.camera.position);
    if (msgT > 0) { msgT -= dt; if (msgT <= 0) msgEl.style.opacity = 0; }
    pfx.update(dt);
    window.__dbg = { cx, cz, dir, trail: trail.length, pct: +pct.toFixed(1), level, mons: mons.length, time: Math.round(timeLeft) };
  },
});
function moveBeetles(G, dt, t, live) {
  for (const m of mons) {
    m.g.scale.setScalar(Math.min(1, m.g.scale.x + dt * 2));
    m.think -= dt;
    if (live && m.think < 0) { m.think = rand(0.3, 0.7);
      // chase the trail / player when outside
      if (trail.length) { let best = null, bd = 1e9; for (let k = 0; k < trail.length; k += 2) { const i = trail[k], x = i % N + 0.5, z = ((i / N) | 0) + 0.5, d = Math.hypot(x - m.x, z - m.z); if (d < bd) { bd = d; best = [x, z]; } }
        const hx = cx + 0.5, hz = cz + 0.5, dh = Math.hypot(hx - m.x, hz - m.z); if (dh < bd) { bd = dh; best = [hx, hz]; }
        if (bd < (m.kind ? 14 : 9)) { const d = bd || 1; m.vx = (best[0] - m.x) / d * m.sp; m.vz = (best[1] - m.z) / d * m.sp; }
      } else if (Math.random() < 0.3) { const a = rand(0, 6.28); m.vx = Math.cos(a) * m.sp; m.vz = Math.sin(a) * m.sp; }
    }
    let nx = m.x + m.vx * dt, nz = m.z + m.vz * dt;
    if (nx < 0.3 || nx > N - 0.3) { m.vx *= -1; nx = m.x; }
    if (nz < 0.3 || nz > N - 0.3) { m.vz *= -1; nz = m.z; }
    if (own[idx(nx | 0, m.z | 0)] === 1) { m.vx *= -1; nx = m.x; }
    if (own[idx(m.x | 0, nz | 0)] === 1) { m.vz *= -1; nz = m.z; }
    m.x = nx; m.z = nz;
    m.g.position.set(m.x - N / 2, 0.25 + Math.abs(Math.sin(t * 12 + m.x)) * 0.08, m.z - N / 2);
    m.g.rotation.y = Math.atan2(m.vx, m.vz);
    m.legs.forEach((l, i) => { l.rotation.x = Math.sin(t * 18 + i * 1.7) * 0.5; });
    if (!live) continue;
    const ci = idx(Math.max(0, Math.min(N - 1, m.x | 0)), Math.max(0, Math.min(N - 1, m.z | 0)));
    if (own[ci] === 2) { die(G, 'A beetle chewed through your trail!'); return true; }
    const px = P.position.x + N / 2, pz = P.position.z + N / 2;
    if (own[idx(cx, cz)] !== 1 && Math.hypot(px - m.x, pz - m.z) < 0.85) { die(G, 'Caught by a beetle!'); return true; }
  }
  return false;
}
testHook(G0, O);
