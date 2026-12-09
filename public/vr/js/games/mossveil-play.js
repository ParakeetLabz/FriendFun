// Mossveil — gameplay runtime: chapter loading, hero physics (walk/run/jump/climb/mantle/push), puzzles + pickups,
// hazards + checkpoints, orbit camera with collision, cinematic intro pans, photo mode.
import { T, U } from './mossveil-gfx.js?v=1';
import { buildWorld } from './mossveil-world.js?v=1';
import { makeLevel, DIRS } from './mossveil-ruins.js?v=2';
import { buildHero, animHero, buildMoth, animMoth } from './mossveil-hero.js?v=2';

const RAD = 0.36, HGT = 1.75, STEP = 0.45, GRAV = 25, JUMP = 8.4;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const wrapA = a => Math.atan2(Math.sin(a), Math.cos(a));

// self-heal: any non-finite value in the hero rig/animator would make the hero vanish for good (NaN transforms never recover)
function healHero(h, force) {
  const A = h.a; let bad = force;
  const fin = v => Number.isFinite(v);
  if (!bad) { const vals = [A.ph, A.sq, A.sqv, A.yawV, A.lastYaw, A.hatLag, A.cph, ...A.sat, ...A.lan, ...Object.values(A.w)]; if (!vals.every(fin)) bad = true; }
  if (!bad) h.root.traverse(o => { if (bad) return; const p = o.position, r = o.rotation, q = o.scale; if (!(fin(p.x) && fin(p.y) && fin(p.z) && fin(r.x) && fin(r.y) && fin(r.z) && fin(q.x) && fin(q.y) && fin(q.z))) bad = true; });
  if (!bad) return false;
  A.ph = 0; A.sq = 0; A.sqv = 0; A.yawV = 0; A.lastYaw = fin(h.root.rotation.y) ? h.root.rotation.y : 0; A.hatLag = 0; A.cph = 0; A.look = 0;
  A.sat.fill(0); A.lan.fill(0); for (const n in A.w) A.w[n] = n === 'idle' ? 1 : 0;
  const L = h.L; for (const k of ['larm', 'rarm', 'lleg', 'rleg', 'head', 'torso', 'body']) if (L[k]) { L[k].rotation.set(0, 0, 0); L[k].scale.set(1, 1, 1); }
  if (L.body) L.body.position.set(0, 0, 0);
  h.satP.rotation.set(0, 0, 0); h.lanP.rotation.set(0, 0, 0); h.tail.rotation.set(0, 0, 0.25); h.hat.rotation.set(0, 0, 0); h.hat.position.y = 1.18;
  h.rig.scale.setScalar(0.36);
  h.root.traverse(o => { const p = o.position, r = o.rotation, q = o.scale; if (!(fin(p.x) && fin(p.y) && fin(p.z))) p.set(0, 0, 0); if (!(fin(r.x) && fin(r.y) && fin(r.z))) r.set(0, 0, 0); if (!(fin(q.x) && fin(q.y) && fin(q.z))) q.set(1, 1, 1); o.visible = o === h.root ? true : o.visible; });
  h.rig.scale.setScalar(0.36);
  return true;
}
export function createPlay(G, ev) {
  const hero = buildHero(); G.scene.add(hero.root, hero.blob);
  const moth = buildMoth(); G.scene.add(moth.g);
  const cpLight = new T.PointLight(0xffa850, 0, 12, 1.7); G.scene.add(cpLight);
  const P = {
    hero, moth, ch: null, lv: null, world: null,
    p: new T.Vector3(), v: new T.Vector3(), yaw: 0, grounded: false, coyote: 0, jbuf: 0, climb: null, mantle: null, pushT: 0, pushing: false, push: null,
    cp: new T.Vector3(), cpYaw: 0, dead: 0, t: 0, land: 0, jumpI: 0, lastVy: 0, prevV: new T.Vector3(),
    cam: { yaw: 0, pitch: 0.32, dist: 6.5, tyaw: 0, tpitch: 0.32, tdist: 6.5, pos: new T.Vector3(), look: new T.Vector3(), lastDrag: -9, eff: 6.5 },
    cine: null, photo: null, prompt: '', near: null, stats: { jumps: 0, falls: 0 }, done: false,
  };
  const H = (x, z) => P.lv.def.height(x, z);
  // ---------- loading ----------
  P.load = (ch, save) => {
    if (P.world) P.world.dispose(); if (P.lv) P.lv.dispose();
    P.ch = ch; G.setSky(ch.sky);
    const lv = makeLevel(G, ch); P.lv = lv;
    const box = lv.boxes, cyl = lv.cyls;
    const onBox = (x, z, pad) => box.some(b => x > b.x0 - pad && x < b.x1 + pad && z > b.z0 - pad && z < b.z1 + pad && b.y1 > H(x, z) - 0.4);
    const w = Object.assign({}, ch.world, {
      height: ch.height, pathMask: ch.pathMask, wetMask: ch.wetMask,
      vegOK: (x, z, cl) => !onBox(x, z, cl) && !cyl.some(c => Math.hypot(x - c.x, z - c.z) < c.r + cl) && (!ch.clearAt || !ch.clearAt(x, z, cl)),
      grassOK: (x, z) => !onBox(x, z, 0.05) && (!ch.wetMask || ch.wetMask(x, z) < 0.5) && (!ch.noGrass || !ch.noGrass(x, z)),
    });
    P.world = buildWorld(G, w);
    for (const c of P.world.colliders) cyl.push({ x: c.x, z: c.z, r: c.r, y0: -99, y1: 99, tree: 1 });
    // restore collected glyphs
    const got = new Set(save?.glyphs || []);
    for (const g of lv.glyphs) if (got.has(g.idx)) { g.got = true; g.g.visible = false; }
    P.p.set(ch.spawn[0], H(ch.spawn[0], ch.spawn[2]) + 0.1, ch.spawn[2]); P.yaw = ch.spawn[3] || 0; P.v.set(0, 0, 0);
    if (ch.spawn[1] != null) P.p.y = ch.spawn[1];
    P.cp.copy(P.p); P.cpYaw = P.yaw; P.climb = P.mantle = null; P.done = false; P.dead = 0; P.pop = 0; hero.root.visible = true; hero.root.scale.setScalar(1);
    P.cam.yaw = P.cam.tyaw = P.yaw + Math.PI; P.cam.pitch = P.cam.tpitch = 0.32; P.cam.dist = P.cam.tdist = P.cam.eff = 6.5;
    hero.lit = !!ch.lantern; hero.light.intensity = 0; hero.light.visible = hero.lit;
    moth.pos.copy(P.p).add(new T.Vector3(1, 2, 1));
    for (const t of lv.talks) t.done = false;
    P.cine = ch.cine ? { t: 0, dur: ch.cine.dur || 9, pc: new T.CatmullRomCurve3(ch.cine.pos.map(a => new T.Vector3(...a))), lc: new T.CatmullRomCurve3(ch.cine.look.map(a => new T.Vector3(...a))) } : null;
    U.mossAmt.value = ch.moss ?? 1;
    P.t = 0; P.dbgSolveHooks = ch.solve || null; P.maxHp = ch.hearts || 0; P.hp = P.maxHp; P.inv = 0; P.flashCD = 0;
    G.sunFollow(P.p);
  };
  // ---------- collision helpers ----------
  function groundAt(x, z, footY, r = RAD * 0.75) {
    let g = H(x, z), src = null;
    for (const b of P.lv.boxes) { if (!b.solid) continue; if (x + r > b.x0 && x - r < b.x1 && z + r > b.z0 && z - r < b.z1 && b.y1 <= footY + STEP && b.y1 > g) { g = b.y1; src = b; } }
    for (const c of P.lv.cyls) { if (c.tree) continue; if (Math.hypot(x - c.x, z - c.z) < c.r + r * 0.4 && c.y1 <= footY + STEP && c.y1 > g) { g = c.y1; src = c; } }
    return [g, src];
  }
  function collideXZ(wish) {
    const p = P.p; let hitClimb = null; P.pushing = false;
    for (const b of P.lv.boxes) {
      if (!b.solid) continue; if (p.y + STEP >= b.y1 || p.y + HGT <= b.y0) continue;
      const cx = clamp(p.x, b.x0, b.x1), cz = clamp(p.z, b.z0, b.z1); let dx = p.x - cx, dz = p.z - cz; const d2 = dx * dx + dz * dz;
      if (d2 >= RAD * RAD) continue;
      let nx, nz, pen;
      if (d2 > 1e-8) { const d = Math.sqrt(d2); nx = dx / d; nz = dz / d; pen = RAD - d; }
      else { const o = [[p.x - b.x0, -1, 0], [b.x1 - p.x, 1, 0], [p.z - b.z0, 0, -1], [b.z1 - p.z, 0, 1]].sort((a, c) => a[0] - c[0])[0]; nx = o[1]; nz = o[2]; pen = o[0] + RAD; }
      p.x += nx * pen; p.z += nz * pen; const vn = P.v.x * nx + P.v.z * nz; if (vn < 0) { P.v.x -= vn * nx; P.v.z -= vn * nz; }
      const into = -(wish.x * nx + wish.z * nz);
      if (b.climb && into > 0.5 && b.y1 - p.y > 0.6) { const face = Math.abs(nx) > Math.abs(nz) ? (nx > 0 ? 'x+' : 'x-') : (nz > 0 ? 'z+' : 'z-'); if (b.climb === true || String(b.climb).includes(face)) hitClimb = { b, nx: Math.round(nx), nz: Math.round(nz) }; }
      if (b.kind === 'push' && into > 0.7 && P.grounded && (Math.abs(nx) > 0.9 || Math.abs(nz) > 0.9)) { P.pushing = true; P.push = { o: b.ref, ax: -Math.round(nx), az: -Math.round(nz) }; }
    }
    for (const c of P.lv.cyls) {
      if (!c.tree && (p.y + STEP >= c.y1 || p.y + HGT <= c.y0)) continue;
      const dx = p.x - c.x, dz = p.z - c.z, d = Math.hypot(dx, dz), m = RAD + c.r; if (d >= m || d < 1e-6) continue;
      const nx = dx / d, nz = dz / d; p.x = c.x + nx * m; p.z = c.z + nz * m; const vn = P.v.x * nx + P.v.z * nz; if (vn < 0) { P.v.x -= vn * nx; P.v.z -= vn * nz; }
    }
    return hitClimb;
  }
  function tryPush(o, ax, az) {
    if (o.anim) return false; const s = o.s, nx = o.x + ax * s, nz = o.z + az * s;
    const bb = P.lv.def.pushBounds; if (bb && (nx < bb[0] || nx > bb[2] || nz < bb[1] || nz > bb[3])) return false;
    for (const b of P.lv.boxes) { if (b === o.box || !b.solid) continue; if (b.y1 <= o.y + 0.05 || b.y0 >= o.y + s - 0.05) continue; if (nx + s / 2 - 0.05 > b.x0 && nx - s / 2 + 0.05 < b.x1 && nz + s / 2 - 0.05 > b.z0 && nz - s / 2 + 0.05 < b.z1) return false; }
    for (const c of P.lv.cyls) { if (c.y1 <= o.y + 0.05 || c.y0 >= o.y + s) continue; if (Math.abs(nx - c.x) < s / 2 + c.r - 0.1 && Math.abs(nz - c.z) < s / 2 + c.r - 0.1) return false; }
    // landing height under the new cell
    let gy = Math.max(H(nx, nz), H(nx - s * 0.4, nz - s * 0.4), H(nx + s * 0.4, nz + s * 0.4));
    for (const b of P.lv.boxes) { if (b === o.box || !b.solid) continue; if (nx > b.x0 && nx < b.x1 && nz > b.z0 && nz < b.z1 && b.y1 <= o.y + 0.1) gy = Math.max(gy, b.y1); }
    if (gy > o.y + 0.1 || gy < o.y - 2.2) return false;
    o.anim = { t: 0, d: 0.6, x0: o.x, z0: o.z, y0: o.y, x1: nx, z1: nz, y1: gy }; ev('push', o); return true;
  }
  // ---------- respawn ----------
  // hearts (chapters with creatures): a hit costs a heart + knockback; at zero hearts Ilvi carries you back to the lantern
  P.damage = (n, fx, fz) => {
    if (P.dead > 0 || P.inv > 0 || !P.maxHp || P.done) return false;
    P.hp = Math.max(0, P.hp - n); P.inv = 2.0; let dx = P.p.x - fx, dz = P.p.z - fz; const d = Math.hypot(dx, dz) || 1; dx /= d; dz /= d;
    if (Number.isFinite(dx) && Number.isFinite(dz)) { P.v.set(dx * 5, 4.5, dz * 5); P.grounded = false; P.climb = P.mantle = null; }
    ev('ouch', P.hp); if (P.hp <= 0) P.hurt('foe'); return true;
  };
  // Chapter II (easy mode): slipping into water / off an edge puts you back on the last safe ground from ~1 s ago instead of the lantern. Ch1 (no hearts) unchanged.
  const safeHist = []; let safeT = 0, safeUse = false;
  P.hurt = (why) => { if (P.dead > 0) return; safeUse = !!P.maxHp && (why === 'fall' || why === 'water') && safeHist.length > 3; P.dead = 0.9; P.stats.falls++; ev('hurt', why); };
  function respawn() {
    if (![P.cp.x, P.cp.y, P.cp.z].every(Number.isFinite)) P.cp.set(P.ch.spawn[0], H(P.ch.spawn[0], P.ch.spawn[2]) + 0.1, P.ch.spawn[2]);
    if (safeUse) { P.p.copy(safeHist[0]); safeUse = false; } else P.p.copy(P.cp); safeHist.length = 0; P.p.y = Math.max(P.p.y, groundAt(P.p.x, P.p.z, P.p.y + 1.5)[0]); P.v.set(0, 0, 0); P.prevV.set(0, 0, 0); P.yaw = P.cpYaw;
    P.climb = P.mantle = null; P.pushing = false; P.push = null; P.grounded = true; P.ground = null; P.jbuf = 0; P.coyote = 0; P.pop = 0.5; P.hp = P.maxHp; P.inv = 1.2;
    // reset the hero rig + snap the camera straight behind the hero so it is framed the moment it reappears
    hero.root.visible = true; healHero(hero, true); { const th = H(P.p.x, P.p.z); if (!(P.p.y >= th - 0.05)) P.p.y = th + 0.1; }
    const c = P.cam; c.tyaw = c.yaw = P.yaw + Math.PI; c.tpitch = c.pitch = 0.32; c.dist = c.tdist; c.eff = c.tdist; c.blend = 0;
  }
  // ---------- per-frame ----------
  const wish = new T.Vector3();
  P.step = (dt, I) => {
    if (!(dt > 0) || !Number.isFinite(dt)) dt = 1 / 60; if (dt > 0.05) dt = 0.05;
    P.t += dt; U.time.value += dt; P.inv -= dt; P.flashCD -= dt;
    const p = P.p, v = P.v, lv = P.lv, cam = P.cam;
    const frozen = !!P.cine || !!P.photo || P.done;
    // input → world wish direction (camera relative)
    let mx = frozen ? 0 : I.mx, mz = frozen ? 0 : I.mz; const mag = Math.min(1, Math.hypot(mx, mz));
    const sy = Math.sin(cam.yaw), cy = Math.cos(cam.yaw);
    // mz>0 = forward; the camera sits at (sin yaw, cos yaw) from the hero, so forward = -(sin, cos), right = (cos, -sin)
    wish.set(-(sy * mz) + cy * mx, 0, -(cy * mz) - sy * mx);
    if (P.dead > 0) { P.dead -= dt; if (P.dead <= 0.45 && P.dead + dt > 0.45) respawn(); else if (P.dead > 0.45) v.set(0, 0, 0); wish.set(0, 0, 0); }
    if (![p.x, p.y, p.z].every(Number.isFinite)) respawn();
    const sprint = I.sprint && !frozen, maxS = (sprint ? 8.6 : 5.4) * mag;
    let landImp = 0, jumpImp = 0;
    if (P.mantle) { // animated climb onto a ledge
      const m = P.mantle; m.t += dt / 0.42; const k = Math.min(1, m.t), e = k * k * (3 - 2 * k);
      p.set(m.x0 + (m.x1 - m.x0) * e, m.y0 + (m.y1 - m.y0) * Math.min(1, e * 1.6), m.z0 + (m.z1 - m.z0) * e); v.set(0, 0, 0);
      if (k >= 1) { P.mantle = null; P.grounded = true; landImp = 2; }
    } else if (P.climb) {
      const c = P.climb, b = c.b; const up = frozen ? 0 : clamp(I.mz, -1, 1), side = frozen ? 0 : I.mx;
      // lateral axis along the face (screen-right from the hero's view of the wall)
      const lx = -c.nz, lz = c.nx; // perpendicular
      const camRight = new T.Vector3(cy, 0, -sy); const sgn = Math.sign(camRight.x * lx + camRight.z * lz) || 1;
      p.y += up * 2.8 * dt; p.x += lx * side * sgn * 2.0 * dt; p.z += lz * side * sgn * 2.0 * dt;
      if (c.nx) { p.x = c.nx > 0 ? b.x1 + RAD : b.x0 - RAD; p.z = clamp(p.z, b.z0 + 0.2, b.z1 - 0.2); } else { p.z = c.nz > 0 ? b.z1 + RAD : b.z0 - RAD; p.x = clamp(p.x, b.x0 + 0.2, b.x1 - 0.2); }
      P.yaw = Math.atan2(-c.nx, -c.nz); c.v = up;
      const g = H(p.x, p.z);
      if (p.y + 0.15 >= b.y1 - 0.6 && up > 0) { P.mantle = { t: 0, x0: p.x, y0: p.y, z0: p.z, x1: p.x - c.nx * 0.75, y1: b.y1, z1: p.z - c.nz * 0.75 }; P.climb = null; ev('mantle'); }
      else if (p.y <= g + 0.02 && up < 0) { p.y = g; P.climb = null; }
      else if (I.jump) { P.climb = null; v.set(c.nx * 4.5, 6.5, c.nz * 4.5); jumpImp = 1; ev('jump'); }
      if (!b.solid) P.climb = null;
      v.set(P.climb ? 0 : v.x, P.climb ? 0 : v.y, P.climb ? 0 : v.z);
    } else {
      const acc = P.grounded ? 46 : 14;
      const wx = mag > 0.01 ? wish.x / Math.hypot(wish.x, wish.z) * maxS : 0, wz = mag > 0.01 ? wish.z / Math.hypot(wish.x, wish.z) * maxS : 0;
      const dvx = wx - v.x, dvz = wz - v.z, dl = Math.hypot(dvx, dvz), mxa = acc * dt;
      if (dl > mxa) { v.x += dvx / dl * mxa; v.z += dvz / dl * mxa; } else { v.x = wx; v.z = wz; }
      // jump (buffer + coyote)
      if (I.jump && !frozen) P.jbuf = 0.2; else P.jbuf -= dt;
      P.coyote = P.grounded ? 0.17 : P.coyote - dt;
      if (P.jbuf > 0 && P.coyote > 0 && P.dead <= 0) { v.y = JUMP; P.grounded = false; P.coyote = 0; P.jbuf = 0; jumpImp = 1; P.stats.jumps++; ev('jump'); }
      if (!I.jumpHeld && v.y > 2) v.y -= 30 * dt; // short hop when released
      v.y -= (v.y < 0 ? GRAV * 1.25 : GRAV) * dt; if (v.y < -30) v.y = -30;
      // substeps for horizontal motion
      const n = Math.ceil(Math.hypot(v.x, v.z) * dt / 0.25) || 1; let climbHit = null;
      for (let i = 0; i < n; i++) { const ox = p.x, oz = p.z; p.x += v.x * dt / n; p.z += v.z * dt / n;
        // steep terrain acts like a wall (slope > ~48°)
        const lim = (x, z) => H(x, z) - p.y > Math.hypot(x - ox, z - oz) * 1.1 + 0.08;
        if (lim(p.x, p.z)) { if (!lim(p.x, oz)) { p.z = oz; v.z = 0; } else if (!lim(ox, p.z)) { p.x = ox; v.x = 0; } else { p.x = ox; p.z = oz; v.x = v.z = 0; } }
        const ch = collideXZ(wish); if (ch) climbHit = ch; }
      // step-up onto low boxes while grounded
      // vertical
      const prevY = p.y; p.y += v.y * dt;
      const [g, src] = groundAt(p.x, p.z, Math.max(prevY, p.y));
      if (p.y <= g) { if (!P.grounded && v.y < -3) landImp = -v.y / 6; p.y = g; if (v.y < 0) v.y = 0; P.grounded = true; P.ground = src; }
      else if (P.grounded && v.y <= 0 && p.y - g < 0.5) { p.y = g; v.y = 0; P.ground = src; } // stick to stairs/slopes going down
      else P.grounded = false;
      // ceilings
      if (v.y > 0) for (const b of lv.boxes) { if (!b.solid) continue; if (p.x + RAD * 0.7 > b.x0 && p.x - RAD * 0.7 < b.x1 && p.z + RAD * 0.7 > b.z0 && p.z - RAD * 0.7 < b.z1 && p.y + HGT > b.y0 && prevY + HGT <= b.y0 + 0.05) { p.y = b.y0 - HGT; v.y = 0; } }
      if (climbHit && !frozen) { P.climb = climbHit; v.set(0, 0, 0); ev('climb'); }
      // facing
      if (mag > 0.05) { const ty = Math.atan2(wish.x, wish.z); P.yaw += wrapA(ty - P.yaw) * Math.min(1, dt * 12); }
      // pushing
      if (P.pushing && P.push) { P.pushT += dt; if (P.pushT > 0.32) { tryPush(P.push.o, P.push.ax, P.push.az); P.pushT = 0; } } else P.pushT = 0;
    }
    // hazards
    if (P.dead <= 0) {
      safeT -= dt; if (P.maxHp && P.grounded && P.dead <= 0 && (!P.ground || !P.ground.kind) && safeT <= 0 && !lv.thorns.some(th => Math.hypot(p.x - th.x, p.z - th.z) < th.r + 1.2)) { safeT = 0.25; safeHist.push(p.clone()); if (safeHist.length > 6) safeHist.shift(); }
      if (p.y < (P.ch.killY ?? -12)) P.hurt('fall');
      for (const th of lv.thorns) if (Math.hypot(p.x - th.x, p.z - th.z) < th.r && p.y < H(p.x, p.z) + 1.1) P.hurt('thorns');
      for (const d of lv.deeps) if (p.x > d.x0 && p.x < d.x1 && p.z > d.z0 && p.z < d.z1 && p.y < d.y - 0.7) P.hurt('water');
    }
    // pickups / checkpoints / talk / exit
    for (const g of lv.glyphs) if (!g.got && Math.hypot(p.x - g.x, p.z - g.z) < 1.1 && Math.abs(p.y + 0.9 - g.y) < 1.6) { g.got = true; g.g.visible = false; ev('glyph', g); }
    for (const c of lv.cps) if (!c.lit && Math.hypot(p.x - c.x, p.z - c.z) < 2.4 && Math.abs(p.y - c.y) < 2) { lv.cps.forEach(o => o.lit = false); c.lit = true; P.cp.set(c.x + 1.2, c.y + 0.05, c.z); P.cpYaw = P.yaw; cpLight.position.set(c.x, c.y + 1.9, c.z); ev('checkpoint', c); }
    // lanterns refill hearts (easy mode): standing at any lantern tops you back up
    if (P.maxHp && P.hp < P.maxHp && P.dead <= 0) for (const c of lv.cps) if (Math.hypot(p.x - c.x, p.z - c.z) < 2.6 && Math.abs(p.y - c.y) < 2) { P.hp = P.maxHp; ev('heal', c); break; }
    cpLight.intensity = lv.cps.some(c => c.lit) ? (P.ch.lantern ? 9 : 4) * (0.9 + Math.sin(P.t * 12) * 0.08) : 0;
    for (const t of lv.talks) if (!t.done && Math.hypot(p.x - t.x, p.z - t.z) < t.r && (!t.need || lv.cond(t.need))) { t.done = true; ev('talk', t); }
    for (const e of lv.exits) { e.light.intensity = e.k * 8; if (e.on && !P.done && Math.hypot(p.x - e.x, p.z - e.z) < 1.8 && Math.abs(p.y - e.y) < 2) { P.done = true; ev('exit', e); } }
    // nearest interactable
    P.near = null; P.prompt = '';
    if (!frozen) {
      let best = 2.4;
      for (const m of lv.mirrors) { const d = Math.hypot(p.x - m.x, p.z - m.z); if (d < best) { best = d; P.near = m; P.prompt = 'Turn statue'; } }
      for (const l of lv.levers) { const d = Math.hypot(p.x - l.x, p.z - l.z); if (d < Math.min(best, 2)) { best = d; P.near = l; P.prompt = 'Pull lever'; } }
      if (lv.x && lv.x.near) { const n = lv.x.near(P); if (n) { P.near = n; P.prompt = n.prompt; } }
      if (P.pushing) P.prompt = P.prompt || 'Pushing…';
      if (I.use && P.near) P.interact(P.near);
    }
    lv.update(dt, P.t, { x: p.x, y: p.y, z: p.z, grounded: P.grounded }, ev);
    if (lv.x) { if (I.flash && !frozen && P.dead <= 0 && P.flashCD <= 0) { P.flashCD = 0.9; lv.x.flash(P, ev); ev('flash'); } lv.x.update(dt, P, ev); }
    // riding a moving bridge slab
    if (P.grounded && P.ground && P.ground.kind === 'bridge' && P.ground.solid) p.y = Math.max(p.y, P.ground.y1);
    // ---- visuals ----
    if (!Number.isFinite(P.yaw)) P.yaw = Number.isFinite(P.cpYaw) ? P.cpYaw : 0;
    hero.root.position.copy(p); hero.root.rotation.y = P.yaw; hero.root.visible = true; if (P.pop > 0) { P.pop = Math.max(0, P.pop - dt); const e = 1 - P.pop / 0.5; hero.root.scale.setScalar(0.6 + 0.4 * (1 - (1 - e) * (1 - e))); } else hero.root.scale.setScalar(1);
    const gy = groundAt(p.x, p.z, p.y + 0.05)[0]; hero.blob.position.set(p.x, gy + 0.03, p.z); const hgt = p.y - gy; hero.blob.scale.setScalar(Math.max(0.3, 1 - hgt * 0.15)); hero.blob.material.opacity = Math.max(0.1, 1 - hgt * 0.2);
    const sp = Math.hypot(v.x, v.z);
    const lyaw = P.yaw, acx = (v.x - P.prevV.x) / Math.max(dt, 1e-3), acz = (v.z - P.prevV.z) / Math.max(dt, 1e-3); P.prevV.copy(v);
    const lax = acx * Math.cos(lyaw) - acz * Math.sin(lyaw), laz = acx * Math.sin(lyaw) + acz * Math.cos(lyaw);
    healHero(hero, false);
    animHero(hero, { speed: P.climb || P.mantle ? 0 : sp, grounded: P.grounded || !!P.mantle, vy: v.y, climb: !!(P.climb || P.mantle), climbV: P.climb ? (P.climb.v || 0) + 0.0001 : 1, push: P.pushing && P.grounded, pose: P.photo?.pose || (P.done ? 'cheer' : null), land: landImp, jump: jumpImp, ax: clamp(lax, -40, 40) * 0.05, az: clamp(laz, -40, 40) * 0.05, t: P.t, yaw: P.yaw }, dt);
    if (hero.lit) hero.light.intensity = Math.max(hero.light.intensity, 1);
    // moth follows over the shoulder (or leads toward the current goal)
    const mt = p.clone().add(new T.Vector3(Math.sin(P.yaw + 2.2) * 1.1, 2.1, Math.cos(P.yaw + 2.2) * 1.1));
    if (P.mothGoal) mt.lerp(P.mothGoal, 0.35);
    animMoth(moth, dt, P.t, mt);
    P.world.update(dt, P.t, p, cam);
    // ---- camera ----
    updateCam(dt, I);
    G.sunFollow(p);
  };
  P.interact = (o) => {
    if (o.kind === 'mirror') { o.dir = (o.dir + 1) % 4; P.lv.dirtyBeam(); ev('turn', o); }
    else if (o.kind === 'lever') { o.pulse = 0.6; ev('lever', o); }
    else if (o.kind === 'x') o.use(P, ev);
  };
  // ray vs boxes (3D slab)
  function camRay(o, d, far) {
    let best = far;
    for (const b of P.lv.boxes) { if (!b.solid || b.kind === 'push') continue; let t0 = 0, t1 = best;
      for (const [oo, dd, lo, hi] of [[o.x, d.x, b.x0, b.x1], [o.y, d.y, b.y0, b.y1], [o.z, d.z, b.z0, b.z1]]) { if (Math.abs(dd) < 1e-6) { if (oo < lo || oo > hi) { t0 = 1e9; break; } continue; } let a = (lo - oo) / dd, c = (hi - oo) / dd; if (a > c) [a, c] = [c, a]; t0 = Math.max(t0, a); t1 = Math.min(t1, c); if (t0 > t1) break; }
      if (t0 <= t1 && t0 < best) best = Math.max(0.3, t0); }
    for (let s = 0.5; s < best; s += 0.5) { const y = o.y + d.y * s; if (y < H(o.x + d.x * s, o.z + d.z * s) + 0.35) { best = Math.max(0.4, s - 0.4); break; } }
    return best;
  }
  const tgt = new T.Vector3(), dir = new T.Vector3();
  function updateCam(dt, I) {
    const c = P.cam, cm = G.camera;
    if (P.cine) {
      const q = P.cine; q.t += dt; const u = Math.min(1, q.t / q.dur), e = u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2;
      cm.position.copy(q.pc.getPoint(e)); cm.lookAt(q.lc.getPoint(e)); cm.fov = 50; cm.updateProjectionMatrix();
      if (u >= 1 || I.skip) { P.cine = null; c.blend = 1; c.from = cm.position.clone(); c.fromLook = q.lc.getPoint(e); ev('cineEnd'); }
      return;
    }
    if (I.look) { c.tyaw -= I.look[0]; c.tpitch = clamp(c.tpitch + I.look[1], P.photo ? -0.6 : -0.25, 1.25); if (Math.abs(I.look[0]) + Math.abs(I.look[1]) > 0) c.lastDrag = P.t; }
    if (I.zoom) c.tdist = clamp(c.tdist * I.zoom, P.photo ? 1.5 : 2.5, P.photo ? 22 : 13);
    // gentle auto-follow behind the hero on touch / when not steering the camera
    if (I.autoCam && !P.photo && P.t - c.lastDrag > 1.6 && Math.hypot(P.v.x, P.v.z) > 1 && !P.climb) { const want = P.yaw + Math.PI; c.tyaw += wrapA(want - c.tyaw) * Math.min(1, dt * 1.2); }
    if (P.climb) { const want = P.yaw + Math.PI; c.tyaw += wrapA(want - c.tyaw) * Math.min(1, dt * 2); c.tpitch += (0.15 - c.tpitch) * Math.min(1, dt * 2); }
    const k = 1 - Math.exp(-dt * 12);
    c.yaw += wrapA(c.tyaw - c.yaw) * k; c.pitch += (c.tpitch - c.pitch) * k; c.dist += (c.tdist - c.dist) * (1 - Math.exp(-dt * 8));
    tgt.set(P.p.x, P.p.y + 1.55, P.p.z);
    if (P.photo) tgt.y = P.p.y + 1.1;
    dir.set(Math.sin(c.yaw) * Math.cos(c.pitch), Math.sin(c.pitch), Math.cos(c.yaw) * Math.cos(c.pitch));
    const want = camRay(tgt, dir, c.dist + 0.3) - 0.25;
    c.eff = want < c.eff ? want : c.eff + (want - c.eff) * Math.min(1, dt * 3);
    c.pos.copy(tgt).addScaledVector(dir, Math.max(0.6, c.eff));
    // shoulder offset for a cinematic framing
    const rx = Math.cos(c.yaw), rz = -Math.sin(c.yaw); const sh = P.photo ? 0 : 0.45; c.pos.x += rx * sh; c.pos.z += rz * sh; const lk = tgt.clone(); lk.x += rx * sh; lk.z += rz * sh;
    if (c.blend > 0) { c.blend = Math.max(0, c.blend - dt * 1.1); const e = c.blend * c.blend; cm.position.copy(c.pos).lerp(c.from, e); cm.lookAt(lk.lerp(c.fromLook, e)); }
    else { cm.position.copy(c.pos); cm.lookAt(lk); }
    const tf = P.photo ? (P.photo.fov || 45) : (Math.hypot(P.v.x, P.v.z) > 7 ? 60 : 55); cm.fov += (tf - cm.fov) * Math.min(1, dt * 3); cm.updateProjectionMatrix();
  }
  // ---------- debug hooks for tests ----------
  P.dbg = {
    tp(x, z, y) { P.p.set(x, y ?? groundAt(x, z, 99)[0], z); P.v.set(0, 0, 0); P.climb = P.mantle = null; },
    glyphs() { return P.lv.glyphs.map(g => ({ i: g.idx, x: g.x, y: g.y, z: g.z, got: g.got })); },
    sig() { return { ...P.lv.sig }; },
    gates() { return P.lv.gates.map(g => ({ open: g.open, k: +g.k.toFixed(2) })); },
    pushes() { return P.lv.pushes.map(o => ({ x: o.x, z: o.z, y: o.y })); },
    mirrors() { return P.lv.mirrors.map(m => m.dir); },
    state() { return { x: +P.p.x.toFixed(2), y: +P.p.y.toFixed(2), z: +P.p.z.toFixed(2), g: P.grounded, climb: !!P.climb, mantle: !!P.mantle, dead: P.dead > 0, done: P.done, cine: !!P.cine, hp: P.hp }; },
  };
  return P;
}
