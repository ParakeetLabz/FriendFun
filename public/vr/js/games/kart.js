// Blox Kart — 3-lap time trial. Race your own ghost (best run, saved on this device).
import { game, rand } from '../vr.js?v=1';
import { M } from '../models.js?v=1';
import { orbitCam } from '../camera.js?v=1';
const GKEY = 'voxelrush_kart_ghost';
const A = 42, B = 26, W = 11, LAPS = 3, N = 140;
const ell = (a, r = 0) => [(A + r) * Math.cos(a), (B + r) * Math.sin(a)];
const angOf = (x, z) => Math.atan2(z / B, x / A);
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
const off = (x, z) => { const a = angOf(x, z), [cx, cz] = ell(a); const nx = Math.cos(a) / A, nz = Math.sin(a) / B, nl = Math.hypot(nx, nz); return ((x - cx) * nx + (z - cz) * nz) / nl; };
let me, gh, ghostRun, rec, recT, time, cdown, cam, pads = [], turbo = 1, boostT = 0, lapSeen = 1, arch, dustT = 0;
const PADA = [1.2, 2.3, 3.6, 4.8, 5.8];
function kart(G, color, ghost) {
  const g = M.kart(color); G.scene.add(g);
  if (ghost) g.traverse(m => { if (m.isMesh) { m.material = m.material.clone(); m.material.transparent = true; m.material.opacity = 0.35; m.castShadow = false; } });
  return g;
}
function place(k, x, z, h) { k.m.position.set(x, 0, z); k.m.rotation.y = h; }
const fmt = s => s.toFixed(2) + 's';
game({
  id: 'kart', title: 'Blox Kart', sky: 0x7fb7ff, fog: [60, 160], lowerBetter: true, fmt,
  howto: '3-lap time trial against the ghost of your best run. Steer with ◀ ▶ (or A/D, arrows). Hold ▼ to brake. Drive over glowing arrow pads for a speed boost, and fire your TURBO (Shift, Space or the GO button) once per lap. Stay on the track — grass is slow!',
  keys: '[A] [D] / [←] [→] steer · [S] / [↓] brake · [Shift] / [Space] turbo · [Mouse] look', padL: ['left', 'right'], padR: ['down', 'act'],
  init(G) {
    const { T } = G;
    G.vox(240, 0.2, 180, 0x3fae4f, 0, -0.15, 0);
    for (let i = 0; i < N; i++) {
      const a = i / N * Math.PI * 2, a2 = (i + 1) / N * Math.PI * 2, [x, z] = ell(a), [x2, z2] = ell(a2);
      const len = Math.hypot(x2 - x, z2 - z) + 0.3, h = Math.atan2(x2 - x, z2 - z);
      const seg = G.vox(W, 0.1, len, i < 2 ? 0xffffff : 0x3a3d4a, (x + x2) / 2, 0, (z + z2) / 2); seg.rotation.y = h;
      for (const s of [-1, 1]) { const [cx, cz] = ell(a + 0.5 / N * 6, s * W / 2); const c = G.vox(0.8, 0.4, len, (i % 2) ? 0xff3344 : 0xffffff, cx, 0.15, cz); c.rotation.y = h; }
    }
    M.scatter(G.scene, 'tree', 70, { area: [110, 85], avoid: (x, z) => Math.abs(off(x, z)) < W + 3, scale: 1.4 });
    M.scatter(G.scene, 'rock', 25, { area: [110, 85], avoid: (x, z) => Math.abs(off(x, z)) < W + 2 });
    M.scatter(G.scene, 'bush', 40, { area: [100, 80], avoid: (x, z) => Math.abs(off(x, z)) < W + 1.5 });
    for (let i = 0; i < 8; i++) { const c = M.cloud(); c.position.set(rand(-90, 90), rand(28, 40), rand(-70, 70)); c.scale.setScalar(rand(2, 3.5)); G.scene.add(c); }
    // boost pads (glowing chevrons) + finish arch
    const padMat = new T.MeshStandardMaterial({ color: 0xffa21a, emissive: 0xff7a1a, emissiveIntensity: 1.2 });
    for (const a of PADA) { const [x, z] = ell(a), [x2, z2] = ell(a + 0.01); const g = new T.Group(); g.position.set(x, 0.12, z); g.rotation.y = Math.atan2(x2 - x, z2 - z);
      for (let k = 0; k < 3; k++) for (const sd of [-1, 1]) { const b = new T.Mesh(new T.BoxGeometry(0.5, 0.06, 2.2), padMat); b.position.set(sd * 0.75, 0, k * 1.3 - 1.3); b.rotation.y = sd * 0.7; g.add(b); }
      G.scene.add(g); pads.push({ a, g, cool: 0 }); }
    { const [x, z] = ell(0.02), [x2, z2] = ell(0.04); arch = new T.Group(); arch.position.set(x, 0, z); arch.rotation.y = Math.atan2(x2 - x, z2 - z) + Math.PI / 2;
      for (const sd of [-1, 1]) { const p = G.vox(0.8, 6, 0.8, 0xeef2ff, sd * (W / 2 + 0.8), 3, 0, arch); }
      G.vox(W + 2.6, 1.3, 0.6, 0x1c2547, 0, 6.3, 0, arch);
      for (let k = 0; k < 10; k++) G.vox(0.9, 0.6, 0.65, k % 2 ? 0x111111 : 0xffffff, -W / 2 + k * 1.2 + 0.2, 6.3, 0.05, arch);
      const fl = new T.Mesh(new T.SphereGeometry(0.35, 10, 8), new T.MeshBasicMaterial({ color: 0x21d4c4 })); fl.position.set(0, 7.3, 0); arch.add(fl); arch.userData.fl = fl; G.scene.add(arch); }
    me = { m: kart(G, 0x21d4c4) }; gh = { m: kart(G, 0xffffff, true) }; gh.m.visible = false;
    cam = orbitCam(G, { dist: 10, pitch: 0.32, min: 3, max: 30, height: 1.2, autoBehind: true, shiftLock: false }); cam.enabled = false;
  },
  start(G) {
    time = 0; cdown = 2.2; rec = []; recT = 0; turbo = 1; boostT = 0; lapSeen = 1; if (!G._kb) { G._kb = 1; G.onPress(k => { if ((k === 'dash' || k === 'act') && cdown <= 0 && turbo > 0) { turbo--; boostT = 1.4; G.fx.sfx('dash'); G.fx.buzz(30); G.fx.shake(0.5); G.fx.pop('TURBO!', me.x, 2.5, me.z, '#21d4c4'); } }); }
    try { ghostRun = JSON.parse(localStorage.getItem(GKEY) || 'null'); } catch (e) { ghostRun = null; }
    const a = 0.3, [x, z] = ell(a, -3); me.x = x; me.z = z; me.v = 0; me.prog = 0; me.lastA = angOf(x, z);
    me.h = Math.atan2(-A * Math.sin(me.lastA), B * Math.cos(me.lastA)); place(me, me.x, me.z, me.h);
    gh.m.visible = !!ghostRun; if (ghostRun) place(gh, ghostRun.p[0][0], ghostRun.p[0][1], ghostRun.p[0][2]);
    cam.enabled = true; cam.snap(me.h + Math.PI, 0.32, 10);
  },
  idle(G, dt, t) { G.camera.position.set(Math.cos(t * 0.1) * 70, 40, Math.sin(t * 0.1) * 55); G.camera.lookAt(0, 0, 0); },
  update(G, dt) {
    const step = k => { const a = angOf(k.x, k.z); k.prog += wrap(a - k.lastA) / (Math.PI * 2); k.lastA = a; };
    if (cdown > 0) { cdown -= dt; G.setScore(0, cdown > 0 ? 'Ready… ' + Math.ceil(cdown) : 'GO!'); }
    else {
      time += dt;
      const steer = (G.held('left') ? 1 : 0) - (G.held('right') ? 1 : 0);
      const grass = Math.abs(off(me.x, me.z)) > W / 2;
      for (const pd of pads) { pd.cool -= dt; if (pd.cool <= 0 && !grass && Math.abs(wrap(angOf(me.x, me.z) - pd.a)) < 0.045) { pd.cool = 2; boostT = Math.max(boostT, 0.9); G.fx.sfx('power'); G.fx.burst(me.x, 0.6, me.z, 0xffa21a, 16, { up: 3 }); G.fx.pop('BOOST', me.x, 2.5, me.z, '#ffa21a'); } }
      boostT = Math.max(0, boostT - dt);
      const top = grass ? 11 : boostT > 0 ? 38 : 27;
      me.v += ((G.held('down') ? -8 : 14) + (boostT > 0 ? 30 : 0) - (me.v > top ? 25 : 0)) * dt; me.v = Math.max(0, Math.min(me.v, boostT > 0 ? 38 : 28));
      if (grass && me.v > 4) { dustT -= dt; if (dustT <= 0) { dustT = 0.12; G.fx.burst(me.x, 0.3, me.z, 0x8a6b3c, 4, { up: 1.5, speed: 2 }); } }
      if (boostT > 0) { dustT -= dt; if (dustT <= 0) { dustT = 0.06; G.fx.burst(me.x - Math.sin(me.h) * 1.6, 0.6, me.z - Math.cos(me.h) * 1.6, 0x21d4c4, 3, { speed: 1.5, life: 0.4 }); } }
      me.h += steer * dt * (1.2 + me.v / 20) * Math.min(1, me.v / 5);
      me.x += Math.sin(me.h) * me.v * dt; me.z += Math.cos(me.h) * me.v * dt; step(me);
      recT -= dt; if (recT <= 0) { recT = 0.1; rec.push([+me.x.toFixed(2), +me.z.toFixed(2), +me.h.toFixed(3)]); }
      if (ghostRun) { const f = time / 0.1, i = Math.min(ghostRun.p.length - 1, Math.floor(f)), j = Math.min(ghostRun.p.length - 1, i + 1), u = f - Math.floor(f), P0 = ghostRun.p[i], P1 = ghostRun.p[j];
        place(gh, P0[0] + (P1[0] - P0[0]) * u, P0[1] + (P1[1] - P0[1]) * u, P0[2] + wrap(P1[2] - P0[2]) * u); }
      const lap = Math.min(LAPS, Math.floor(Math.max(0, me.prog)) + 1);
      if (lap > lapSeen) { lapSeen = lap; turbo = 1; G.fx.sfx('coin'); G.fx.toast(lap === LAPS ? 'Final lap! Turbo ready' : 'Lap ' + lap + ' — turbo ready'); G.fx.flash('#21d4c4', 0.2); }
      const vs = ghostRun ? ` · ghost ${ghostRun.t.toFixed(1)}s` : '';
      G.setScore(time, `Lap ${lap}/${LAPS} · ${time.toFixed(1)}s${vs}${turbo ? ' · TURBO ready' : ''}`);
      if (me.prog >= LAPS) { const t = +time.toFixed(2); const beat = !ghostRun || t < ghostRun.t; if (beat) { rec.push([me.x, me.z, me.h]); localStorage.setItem(GKEY, JSON.stringify({ t, p: rec })); }
        G.over(t, beat ? (ghostRun ? 'You beat your ghost!' : 'Finished! Your ghost is saved') : 'Ghost wins — try again'); }
    }
    const tt = performance.now() / 1000; for (const pd of pads) pd.g.position.y = 0.12 + Math.sin(tt * 6 + pd.a) * 0.04; if (arch) arch.userData.fl.scale.setScalar(1 + Math.sin(tt * 4) * 0.25);
    G.camera.fov += ((boostT > 0 ? 66 : 55) - G.camera.fov) * Math.min(1, dt * 4); G.camera.updateProjectionMatrix();
    place(me, me.x, me.z, me.h); me.m.rotation.z = -((G.held('left') ? 1 : 0) - (G.held('right') ? 1 : 0)) * Math.min(0.12, me.v / 200); for (const w of me.m.userData.wheels) w.rotation.x += me.v * dt * 2;
    cam.update(dt, me.x, 0, me.z, me.h, me.v > 2); G.sunFollow(me.x, me.z);
  },
});
