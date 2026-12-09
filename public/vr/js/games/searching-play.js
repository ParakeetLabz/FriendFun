// Searching — play core: hero controller + collisions, Rift Pistol (two linked rifts on rift panels), zap bolts, carrying, interactions, camera, respawn, Tink.
import { T, U, glowTex } from './searching-gfx.js?v=1';
import { buildWorld } from './searching-world.js?v=1';
import { makeObjs } from './searching-objs.js?v=2';
import { buildHero, animChar, healChar, buildTink, animTink, SCALE } from './searching-hero.js?v=1';

const R = 0.36, HT = 1.8, STEP = 0.5, GRAV = 26, JUMP = 9.6, WALK = 4.2, RUN = 7.2, AIRC = 0.55;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const fin = (v, d = 0) => Number.isFinite(v) ? v : d;
const RC = [0xff8a2a, 0xa05cff];

// swirling rift surface
function riftMat(c) {
  return new T.ShaderMaterial({ transparent: true, depthWrite: false, side: T.DoubleSide,
    uniforms: { uT: U.time, uC: { value: new T.Color(c) }, uOpen: { value: 0 }, uLink: { value: 0 } },
    vertexShader: 'varying vec2 vU; void main(){ vU = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform float uT, uOpen, uLink; uniform vec3 uC; varying vec2 vU;
      float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(h(i), h(i+vec2(1,0)), f.x), mix(h(i+vec2(0,1)), h(i+vec2(1,1)), f.x), f.y); }
      void main(){ float r = length(vU); if (r > uOpen) discard; float a = atan(vU.y, vU.x);
        float sw = n(vec2(a * 2.0 + r * 6.0 - uT * 3.0, r * 4.0 - uT * 1.5)) * 0.6 + n(vec2(a * 5.0 - uT * 2.0, r * 9.0)) * 0.4;
        float rim = smoothstep(uOpen - 0.22, uOpen - 0.02, r);
        vec3 core = mix(uC * 0.25, uC * 1.4, sw) * (0.5 + 0.5 * uLink);
        vec3 col = mix(core, vec3(1.0) * 0.6 + uC * 1.6, rim);
        float al = mix(0.75 + 0.25 * uLink, 1.0, rim);
        gl_FragColor = vec4(col * (1.4 + rim * 1.6), al);
        #include <colorspace_fragment>
      }` });
}

export function createPlay(G, def, flags, ev) {
  const W = buildWorld(G, def);
  const O = makeObjs(G, def, W, ev, flags);
  const hero = buildHero(); G.scene.add(hero.root); G.scene.add(hero.blob);
  const tink = buildTink(); G.scene.add(tink.root); tink.root.visible = !!flags.tink;
  const sp = def.spawn || [0, 0, 0, 0];
  const P = {
    W, O, hero, tink, def, flags,
    p: new T.Vector3(sp[0], sp[1], sp[2]), v: new T.Vector3(), yaw: sp[3] || 0, grounded: true, ground: null, coyote: 0, jbuf: 0, jumps: 0,
    cp: new T.Vector3(sp[0], sp[1], sp[2]), cpYaw: sp[3] || 0, hearts: def.hearts || 4, maxHearts: def.hearts || 4, inv: 0, dead: 0, t: 0, pop: 0,
    rifts: [null, null], riftCd: 0, zapCd: 0, bolts: [], held: null, near: null, prompt: '', cine: null, done: false, dash: 0, dashCd: 0, aim: 0, lastShot: 0,
    scan: 0, scanTarget: null, stats: { rifts: 0, zaps: 0, falls: 0, time: 0 },
    cam: { yaw: (sp[3] || 0) + Math.PI, pitch: 0.28, dist: 6.2, tdist: 6.2, eff: 6.2, fov: 58, shake: 0 },
  };
  hero.root.position.copy(P.p); hero.root.rotation.y = P.yaw;
  const allSolids = () => W.solids.concat(O.dyn);
  // ---------- collision queries ----------
  P.groundAt = (x, z, yMax, rad = R * 0.6, ex) => {
    let best = -1e9, src = null;
    for (const c of W.cyls) { if (c.y1 > yMax) continue; const d = Math.hypot(x - c.x, z - c.z); if (d < c.r - 0.05 && c.y1 > best) { best = c.y1; src = c; } }
    for (const b of W.solids) { if (!b.solid || b.y1 > yMax) continue; if (x > b.x0 - rad && x < b.x1 + rad && z > b.z0 - rad && z < b.z1 + rad && b.y1 > best) { best = b.y1; src = b; } }
    for (const b of O.dyn) { if (b === ex || !b.solid || b.y1 > yMax) continue; if (x > b.x0 - rad && x < b.x1 + rad && z > b.z0 - rad && z < b.z1 + rad && b.y1 > best) { best = b.y1; src = b; } }
    P._gsrc = src; return best;
  };
  P.solidAt = (q) => { for (const b of allSolids()) if (b.solid && q.x > b.x0 && q.x < b.x1 && q.y > b.y0 && q.y < b.y1 && q.z > b.z0 && q.z < b.z1) return true; for (const c of W.cyls) if (q.y < c.y1 && q.y > c.y0 && Math.hypot(q.x - c.x, q.z - c.z) < c.r) return true; return false; };
  function pushOut(p) {
    const y0 = p.y + STEP * 0.6, y1 = p.y + HT;
    for (const b of allSolids()) { if (!b.solid || b.y1 <= p.y + STEP || b.y0 >= y1 || b === P.held?.b) continue;
      const cx = clamp(p.x, b.x0, b.x1), cz = clamp(p.z, b.z0, b.z1); let dx = p.x - cx, dz = p.z - cz; const d = Math.hypot(dx, dz);
      if (d < R) { if (d > 1e-4) { p.x = cx + dx / d * R; p.z = cz + dz / d * R; } else { // centre inside the box: push out the shortest way
          const ox = [b.x1 - p.x + R, p.x - b.x0 + R], oz = [b.z1 - p.z + R, p.z - b.z0 + R]; const m = Math.min(ox[0], ox[1], oz[0], oz[1]);
          if (m === ox[0]) p.x = b.x1 + R; else if (m === ox[1]) p.x = b.x0 - R; else if (m === oz[0]) p.z = b.z1 + R; else p.z = b.z0 - R; }
        // hitting a crate gives it a nudge
        if (b.crate && !b.crate.held) { b.crate.v.x -= dx * 0.6; b.crate.v.z -= dz * 0.6; } } }
    for (const c of W.cyls) { if (c.y1 <= p.y + STEP || c.y0 >= y1) continue; const dx = p.x - c.x, dz = p.z - c.z, d = Math.hypot(dx, dz); if (d < c.r + R && d > 1e-4) { if (c.kind === 'top' && d < c.r - 0.3) continue; p.x = c.x + dx / d * (c.r + R); p.z = c.z + dz / d * (c.r + R); } }
  }
  function ceiling(p, v) { if (v.y <= 0) return; for (const b of allSolids()) { if (!b.solid) continue; if (p.x > b.x0 - R * 0.5 && p.x < b.x1 + R * 0.5 && p.z > b.z0 - R * 0.5 && p.z < b.z1 + R * 0.5 && p.y + HT > b.y0 && p.y + HT < b.y0 + 0.5 && p.y < b.y0) { p.y = b.y0 - HT; v.y = 0; } } }

  // ---------- rifts ----------
  const riftGeoW = new T.PlaneGeometry(1.2, 2.0), riftGeoF = new T.PlaneGeometry(1.5, 1.5);
  const riftObj = [0, 1].map(k => { const g = new T.Group(); const mat = riftMat(RC[k]); const wall = new T.Mesh(riftGeoW, mat), floor = new T.Mesh(riftGeoF, mat); g.add(wall, floor); wall.renderOrder = floor.renderOrder = 5;
    const halo = new T.Sprite(new T.SpriteMaterial({ map: glowTex(), color: RC[k], transparent: true, opacity: 0.55, depthWrite: false, blending: T.AdditiveBlending })); halo.scale.set(2.6, 3.4, 1); g.add(halo);
    const lt = new T.PointLight(RC[k], 0, 7, 2); g.add(lt); g.visible = false; G.scene.add(g); return { g, mat, wall, floor, halo, lt, k: 0 }; });
  // panel markers (easy mode): a bobbing glowing arrow over every white panel so the second panel is impossible to miss.
  // Drawn on top of everything (no depth test) so a panel up on a ledge still shows its arrow from below.
  const arrowG = new T.ConeGeometry(0.42, 0.85, 4); arrowG.rotateX(Math.PI);
  const markers = W.panels.map(pn => { const g = new T.Group();
    const a = new T.Mesh(arrowG, new T.MeshBasicMaterial({ color: 0x9ff4ff, transparent: true, opacity: 0.95, depthWrite: false, depthTest: false, fog: false })); a.renderOrder = 7;
    const s = new T.Sprite(new T.SpriteMaterial({ map: glowTex(), color: 0x9ff4ff, transparent: true, opacity: 0.6, depthWrite: false, depthTest: false, blending: T.AdditiveBlending, fog: false })); s.renderOrder = 6; s.scale.setScalar(2.2); g.add(s, a);
    const base = pn.n.y ? pn.c.clone().add(new T.Vector3(0, 4.6, 0)) : pn.c.clone().addScaledVector(pn.n, 0.6).add(new T.Vector3(0, pn.h / 2 + 1.0, 0));
    pn.mk = base; g.position.copy(base); g.visible = false; G.scene.add(g); return { g, a, s, base, pn }; });
  P.nextPanel = null; P.oneRiftT = 0;
  function markStep(dt) { const show = !!flags.pistol && !P.cine; const one = (P.rifts[0] ? 1 : 0) + (P.rifts[1] ? 1 : 0) === 1;
    let near = null, nd = 1e9; if (one) for (const m of markers) { if (P.rifts.some(r => r && r.pn === m.pn)) continue; const d = m.base.distanceTo(P.p); if (d < nd) { nd = d; near = m; } }
    P.nextPanel = near && nd < 45 ? near.pn : null; P.oneRiftT = one && !P.done ? P.oneRiftT + dt : 0;
    for (const m of markers) { const used = P.rifts.some(r => r && r.pn === m.pn); const d = m.base.distanceTo(P.p); const hot = m === near;
      // the highlighted 'next' arrow is drawn on top of everything; the others only show nearby and hide behind walls
      m.g.visible = show && !used && (hot ? d < 48 : d < 26); if (!m.g.visible) continue; m.a.material.depthTest = m.s.material.depthTest = !hot; const pulse = 0.5 + 0.5 * Math.sin(P.t * (hot ? 7 : 3.5));
      m.g.position.set(m.base.x, m.base.y + Math.sin(P.t * 3 + m.pn.i) * 0.3, m.base.z); m.a.rotation.y += dt * 2.2;
      const sc = (hot ? 2.2 : 1) * (1 + pulse * 0.2) * Math.max(1, d / 14); m.a.scale.setScalar(sc); m.s.scale.setScalar(2.4 * sc * (hot ? 1.5 : 1));
      m.a.material.color.setHex(hot ? 0xffa000 : 0x9ff4ff); m.s.material.color.setHex(hot ? 0xffb030 : 0x9ff4ff); m.s.material.opacity = (hot ? 0.75 : 0.45) + pulse * 0.25; }
    // stuck with one rift for 15 s: Tink flies to the other panel and says where it is (repeats every 20 s)
    if (P.nextPanel && P.oneRiftT > 15) { P.oneRiftT = -5; P.scan = 4; P.scanTarget = P.nextPanel.mk.clone(); ev('riftHint', { pn: P.nextPanel, up: P.nextPanel.mk.y > P.p.y + 4 }); } }
  const ray = { o: new T.Vector3(), d: new T.Vector3() };
  function rayBox(o, d, b, tmax) { let t0 = 0, t1 = tmax; for (const [oa, da, a0, a1] of [[o.x, d.x, b.x0, b.x1], [o.y, d.y, b.y0, b.y1], [o.z, d.z, b.z0, b.z1]]) { if (Math.abs(da) < 1e-8) { if (oa < a0 || oa > a1) return Infinity; continue; } let ta = (a0 - oa) / da, tb = (a1 - oa) / da; if (ta > tb) [ta, tb] = [tb, ta]; t0 = Math.max(t0, ta); t1 = Math.min(t1, tb); if (t0 > t1) return Infinity; } return t0; }
  function rayWorld(o, d, tmax, skipPanels) { let best = tmax; for (const b of allSolids()) { if (!b.solid || b === P.held?.b) continue; if (skipPanels && b.panelBox) continue; const t = rayBox(o, d, b, best); if (t < best) best = t; }
    for (const c of W.cyls) { const t = rayCyl(o, d, c, best); if (t < best) best = t; } return best; }
  function rayCyl(o, d, c, tmax) { // vertical cylinder side + top
    let best = Infinity; if (Math.abs(d.y) > 1e-6) { const t = (c.y1 - o.y) / d.y; if (t > 0 && t < tmax) { const x = o.x + d.x * t, z = o.z + d.z * t; if (Math.hypot(x - c.x, z - c.z) < c.r) best = t; } }
    const ox = o.x - c.x, oz = o.z - c.z, A = d.x * d.x + d.z * d.z, Bq = 2 * (ox * d.x + oz * d.z), C = ox * ox + oz * oz - c.r * c.r, D = Bq * Bq - 4 * A * C;
    if (A > 1e-8 && D >= 0 && C > 0) { const t = (-Bq - Math.sqrt(D)) / (2 * A); if (t > 0 && t < Math.min(tmax, best)) { const y = o.y + d.y * t; if (y > c.y0 && y < c.y1) best = t; } } return best; }
  function hitPanel(o, d) { let best = null; for (const pn of W.panels) { const dn = d.dot(pn.n); if (dn > -0.05) continue; const t = pn.c.clone().sub(o).dot(pn.n) / dn; if (t <= 0 || t > 70 || (best && t > best.t)) continue; const h = o.clone().addScaledVector(d, t); const rel = h.clone().sub(pn.c); const a = rel.dot(pn.u), b = rel.dot(pn.v);
      if (Math.abs(a) <= pn.w / 2 + 0.05 && Math.abs(b) <= pn.h / 2 + 0.05) best = { pn, t, h, a, b }; } return best; }
  P.fireRift = (k) => {
    if (P.riftCd > 0 || P.cine || P.done || !flags.pistol) return; P.riftCd = 0.28; P.lastShot = 0.6; P.yaw = P.cam.yaw + Math.PI;
    const cam = G.camera; cam.getWorldDirection(ray.d); ray.o.copy(cam.position);
    let hit = hitPanel(ray.o, ray.d);
    if (hit && P.rifts[1 - k] && P.rifts[1 - k].pn === hit.pn && P.nextPanel) hit = null; // second shot hitting the same panel again → help it find the other one
    if (!hit) { // easy aim assist: snap to the panel (or its glowing arrow) nearest the aim line — ~17° on desktop, ~24° on touch
      const coarse = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches; let bestA = coarse ? 0.42 : 0.3, pick = null; const other = P.rifts[1 - k];
      for (const pn of W.panels) for (const tgt of [pn.c, pn.mk]) { if (!tgt) continue; const to = tgt.clone().sub(ray.o); const dist = to.length(); if (dist > 60 || dist < 0.5) continue; to.normalize();
        if (!pn.n.y && tgt === pn.c && to.dot(pn.n) > -0.05) continue; let ang = Math.acos(clamp(to.dot(ray.d), -1, 1)); if (other && other.pn === pn) continue; if (P.nextPanel === pn) ang -= 0.06;
        if (ang >= bestA) continue; if (rayWorld(ray.o, to, dist) < dist - (tgt === pn.c ? 0.8 : 0.3)) continue; bestA = ang; pick = pn; }
      // second rift: anything roughly toward the highlighted panel (~43°) snaps onto it
      if (!pick && other && P.nextPanel) { const m = P.nextPanel.mk, to = m.clone().sub(ray.o), dist = to.length(); to.normalize(); if (Math.acos(clamp(to.dot(ray.d), -1, 1)) < 0.8 && dist < 40) pick = P.nextPanel; }
      if (pick) hit = { pn: pick, t: pick.c.distanceTo(ray.o), h: pick.c.clone(), a: 0, b: 0, assist: true }; }
    const shotEnd = hit ? hit.h.clone() : ray.o.clone().addScaledVector(ray.d, Math.min(40, rayWorld(ray.o, ray.d, 40)));
    if (hit && !hit.assist) { const blk = rayWorld(ray.o, hit.h.clone().sub(ray.o).normalize(), hit.t); if (blk < hit.t - 0.35) hit = null; }
    tracer(k, shotEnd);
    if (!hit) { ev('fizzle', { k, at: shotEnd }); return; }
    const pn = hit.pn, floor = !!pn.n.y; const hw = floor ? 0.75 : 0.6, hh = floor ? 0.75 : 1.0;
    const a = clamp(hit.a, -pn.w / 2 + hw, pn.w / 2 - hw), b = clamp(hit.b, -pn.h / 2 + hh, pn.h / 2 - hh);
    if (pn.w < hw * 2 - 0.01 || pn.h < hh * 2 - 0.01) { ev('fizzle', { k, at: shotEnd }); return; }
    const pos = pn.c.clone().addScaledVector(pn.u, a).addScaledVector(pn.v, b);
    const other = P.rifts[1 - k]; if (other && other.pn === pn && other.pos.distanceTo(pos) < (floor ? 1.5 : 1.25)) { ev('fizzle', { k, at: shotEnd }); return; }
    P.rifts[k] = { pn, pos, n: pn.n.clone(), floor, k, born: P.t }; P.stats.rifts++;
    const o = riftObj[k]; o.g.visible = true; o.k = 0; o.wall.visible = !floor; o.floor.visible = floor; o.g.position.copy(pos).addScaledVector(pn.n, 0.03);
    o.g.lookAt(pos.clone().add(pn.n)); if (floor) { o.g.rotation.set(-Math.PI / 2, 0, 0); }
    P.oneRiftT = 0; markStep(0); if (P.nextPanel && !(P.rifts[0] && P.rifts[1])) P.lookAt = { t: 1.4, p: P.nextPanel.mk.clone() }; ev('rift', { k, pos, pn, linked: !!(P.rifts[0] && P.rifts[1]) });
  };
  function nearPanelBox(q, pn) { return q.distanceTo(pn.c) < Math.max(pn.w, pn.h) + 0.5; }
  P.clearRifts = () => { P.rifts = [null, null]; for (const o of riftObj) o.g.visible = false; };
  // tracer bolt for shots
  const tracers = [];
  function tracer(k, end) { const start = new T.Vector3(); hero.pistol.userData.tip.getWorldPosition(start); const g = new T.BufferGeometry().setFromPoints([start, end]); const l = new T.Line(g, new T.LineBasicMaterial({ color: RC[k] ?? 0x9fe8ff, transparent: true, opacity: 1, blending: T.AdditiveBlending, depthWrite: false })); G.scene.add(l);
    const fl = new T.Sprite(new T.SpriteMaterial({ map: glowTex(), color: RC[k] ?? 0x9fe8ff, transparent: true, opacity: 1, depthWrite: false, blending: T.AdditiveBlending })); fl.position.copy(end); fl.scale.setScalar(1.4); G.scene.add(fl); tracers.push({ l, fl, life: 0.25 }); }
  // teleport through rifts
  const tmp = new T.Vector3();
  function riftZone(R0, pos3) { // is a point (body centre) inside rift R0's entry zone?
    tmp.copy(pos3).sub(R0.pos); const dn = tmp.dot(R0.n); if (R0.floor) { const lat = Math.hypot(tmp.x, tmp.z); return dn > -0.6 && dn < 1.15 && lat < 0.85; }
    const a = tmp.dot(R0.pn.u), b = tmp.y; return dn > -0.4 && dn < 0.5 && Math.abs(a) < 0.62 && Math.abs(b) < 1.05; }
  function exitOf(B, speedIn) { const out = { p: new T.Vector3(), v: new T.Vector3(), yaw: null };
    if (B.floor) { out.p.copy(B.pos).addScaledVector(B.n, 0.25); out.v.copy(B.n).multiplyScalar(Math.max(speedIn, 6)); }
    else { out.p.copy(B.pos).addScaledVector(B.n, 0.75); out.p.y = B.pos.y - 0.95; out.v.copy(B.n).multiplyScalar(Math.max(speedIn, 3.5)); out.v.y = Math.max(1.5, speedIn > 8 ? 3 : 1.5); out.yaw = Math.atan2(B.n.x, B.n.z); }
    return out; }
  let riftLock = -1, riftLockT = 0;
  function riftStep(dt) {
    const [A, B] = P.rifts; const link = A && B; for (const o of riftObj) { o.k = Math.min(1, o.k + dt * 4); o.mat.uniforms.uOpen.value = 0.15 + o.k * 0.85; o.mat.uniforms.uLink.value = link ? 1 : 0; o.lt.intensity = o.g.visible ? (link ? 2.2 : 1) : 0; o.halo.material.opacity = (link ? 0.55 : 0.3) * o.k; }
    if (!link || P.dead > 0) return; riftLockT -= dt;
    const c = P.p.clone(); c.y += 0.9;
    for (let k = 0; k < 2; k++) { const S = P.rifts[k], D = P.rifts[1 - k];
      if (riftLock === k && riftLockT > 0) continue; if (riftLock === k && !riftZone(S, c)) riftLock = -1;
      if (riftLock !== k && riftZone(S, c)) { const into = -P.v.dot(S.n); if (!S.floor && into < -0.5) continue; if (S.floor && P.v.y > 2) continue;
        const sp = P.v.length(); const e = exitOf(D, S.floor ? Math.max(sp, -P.v.y) : sp); P.p.copy(e.p); P.v.copy(e.v); if (e.yaw != null) { P.yaw = e.yaw; P.cam.tyaw = P.cam.yaw = e.yaw + Math.PI; } P.grounded = false; riftLock = 1 - k; riftLockT = 0.3; P.cam.snap = true;
        if (P.held) { P.held.p.copy(P.p); } ev('through', { from: k }); break; } }
    for (const cr of O.crates) { if (cr.held) continue; const cc = cr.p.clone(); cc.y += cr.s / 2; for (let k = 0; k < 2; k++) { const S = P.rifts[k], D = P.rifts[1 - k]; if (cr.lockK === k && cr.lockT > P.t) continue;
        if (riftZone(S, cc)) { const e = exitOf(D, Math.max(cr.v.length(), 3)); cr.p.copy(e.p); if (!D.floor) cr.p.y = D.pos.y - 0.9; cr.v.copy(e.v); cr.lockK = 1 - k; cr.lockT = P.t + 0.5; ev('through', { crate: true }); break; } } }
  }
  // ---------- zap bolt ----------
  const hang = (a, b) => { const d = Math.atan2(a.x, a.z) - Math.atan2(b.x, b.z); return Math.abs(Math.atan2(Math.sin(d), Math.cos(d))) + Math.max(0, Math.abs(a.y - b.y) - 0.8) * 0.5; }; // zap aim assist: mostly horizontal
  P.zap = () => {
    if (P.zapCd > 0 || P.cine || P.done || !flags.zap) return; P.zapCd = 0.38; P.lastShot = 0.6; P.stats.zaps++;
    const cam = G.camera; cam.getWorldDirection(ray.d); const start = new T.Vector3(); hero.pistol.userData.tip.getWorldPosition(start);
    // gentle auto-aim toward the nearest awake drone/turret in front
    let dir = ray.d.clone(), best = 0.3; for (const d of O.drones.concat(O.turrets)) { if (d.down) continue; const q = d.p ? d.p : new T.Vector3(d.x, d.y, d.z); const to = q.clone().sub(start); const dist = to.length(); if (dist > 22) continue; to.normalize(); const ang = hang(to, ray.d); if (ang < best) { best = ang; dir = to; } }
    if (O.boss && O.boss.aimAt) { const q = O.boss.aimAt(); if (q) { const to = q.clone().sub(start); if (to.length() < 30) { to.normalize(); const ang = hang(to, ray.d); if (ang < 0.6) dir = to; } } }
    P.yaw = Math.atan2(dir.x, dir.z);
    const m = new T.Mesh(new T.SphereGeometry(0.12, 8, 6), new T.MeshBasicMaterial({ color: 0xbff4ff })); const s = new T.Sprite(new T.SpriteMaterial({ map: glowTex(), color: 0x7fe8ff, transparent: true, opacity: 0.9, depthWrite: false, blending: T.AdditiveBlending })); s.scale.setScalar(1.1); m.add(s); m.position.copy(start); G.scene.add(m);
    P.bolts.push({ m, v: dir.multiplyScalar(38), life: 0.7 }); ev('zap');
  };
  function boltStep(dt) { for (let i = P.bolts.length - 1; i >= 0; i--) { const b = P.bolts[i]; const prev = b.m.position.clone(); b.m.position.addScaledVector(b.v, dt); b.life -= dt; let hit = O.zapHit(b.m.position, 0.7); if (!hit && O.boss && O.boss.zapHit) hit = O.boss.zapHit(b.m.position);
      if (hit || b.life <= 0 || P.solidAt(b.m.position)) { if (hit) ev('zapHit', { at: b.m.position.clone(), hit }); G.scene.remove(b.m); P.bolts.splice(i, 1); } } }
  // ---------- interact ----------
  P.interact = () => {
    const n = P.near; if (!n || P.cine) return;
    if (n.type === 'npc') ev('talk', n.o);
    else if (n.type === 'clue') { if (!n.o.got) { n.o.got = true; ev('clue', n.o); } else ev('clueAgain', n.o); }
    else if (n.type === 'term') { if (n.o.need === 'hack' && !flags.recruit_nova) ev('locked', { why: 'nova' }); else { n.o.done = true; ev('hack', n.o); } }
    else if (n.type === 'crate') { if (n.o.heavy && !flags.recruit_kodo) { ev('locked', { why: 'kodo' }); return; } P.held = n.o; n.o.held = true; ev('grab', n.o); }
    else if (n.type === 'drop') dropCrate();
  };
  function dropCrate() { const c = P.held; if (!c) return; const f = new T.Vector3(Math.sin(P.yaw), 0, Math.cos(P.yaw)); const q = P.p.clone().addScaledVector(f, 1.15); q.y = P.p.y + 0.4;
    if (P.solidAt(new T.Vector3(q.x, q.y + 0.4, q.z))) { q.copy(P.p); q.y += 0.2; } c.p.copy(q); c.v.set(f.x * 1.5, 0, f.z * 1.5); c.held = false; P.held = null; ev('drop', c); }
  P.hurt = (why, push) => { if (P.inv > 0 || P.dead > 0 || P.cine || P.done) return; P.hearts--; P.inv = 2.0; P.cam.shake = 0.35; if (push) { const pv = push.clone(); pv.y = 0; if (pv.lengthSq() > 0.01) pv.normalize(); P.v.x = pv.x * 7; P.v.z = pv.z * 7; P.v.y = 5; P.grounded = false; } ev('hurt', { why, hearts: P.hearts }); if (P.hearts <= 0) { P.dead = 1.1; ev('down'); } };
  function respawn() {
    if (![P.cp.x, P.cp.y, P.cp.z].every(Number.isFinite)) P.cp.set(sp[0], sp[1], sp[2]);
    if (P.held) { P.held.held = false; P.held.p.copy(P.held.home); P.held = null; }
    P.p.copy(P.cp); P.v.set(0, 0, 0); P.yaw = P.cpYaw; P.grounded = true; P.jbuf = 0; P.coyote = 0; P.pop = 0.5; P.dead = 0; P.inv = 1.5; P.hearts = P.maxHearts; P.dash = 0; safeHist.length = 0;
    const c = P.cam; c.tyaw = c.yaw = P.yaw + Math.PI; c.pitch = 0.28; c.snap = true; healChar(hero); hero.root.visible = true; O.reset(); ev('respawn');
  }
  P.respawn = respawn;

  // ---------- per-frame step ----------
  const wish = new T.Vector3(), camT = new T.Vector3(), camP = new T.Vector3(), lastGood = P.p.clone(); const safeHist = []; let safeT = 0;
  P.step = (dt, I) => {
    dt = fin(dt); if (!(dt > 0)) return; dt = Math.min(dt, 0.05);
    P.t += dt; U.time.value += dt; P.stats.time += dt;
    const p = P.p, v = P.v, cam = P.cam;
    P.riftCd -= dt; P.zapCd -= dt; P.inv -= dt; P.lastShot -= dt; P.dashCd -= dt; P.scan -= dt;
    const frozen = !!P.cine || P.done || P.dead > 0;
    // easy mode camera assist: after the first rift, swing the view gently toward the other panel's arrow
    if (P.lookAt && P.lookAt.t > 0 && !P.cine) { P.lookAt.t -= dt; const vd = P.lookAt.p.clone().sub(G.camera.position).normalize(); const ty = Math.atan2(-vd.x, -vd.z), tp = clamp(Math.asin(clamp(-vd.y, -1, 1)), -0.8, 1.15); const k = Math.min(1, dt * 3.5); let dy = ty - cam.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); cam.yaw += dy * k; cam.pitch += (tp - cam.pitch) * k; if (Math.abs(I.look[0]) + Math.abs(I.look[1]) > 0.02) P.lookAt = null; }
    // camera input
    cam.yaw += -fin(I.look[0]); cam.pitch = clamp(cam.pitch + fin(I.look[1]), -0.8, 1.15); I.look[0] = I.look[1] = 0;
    if (I.zoom) { cam.tdist = clamp(cam.tdist * I.zoom, 3, 10); I.zoom = 0; }
    // movement wish (camera relative)
    let mx = frozen ? 0 : fin(I.mx), mz = frozen ? 0 : fin(I.mz); const mag = Math.min(1, Math.hypot(mx, mz));
    const sy = Math.sin(cam.yaw), cy = Math.cos(cam.yaw);
    wish.set(-(sy * mz) + cy * mx, 0, -(cy * mz) - sy * mx); if (wish.lengthSq() > 1e-6) wish.normalize().multiplyScalar(mag);
    const speed = (I.sprint ? RUN : WALK) * (P.held ? 0.8 : 1);
    if (P.dead > 0) { P.dead -= dt; v.set(0, Math.min(v.y, 0), 0); if (P.dead <= 0) respawn(); }
    // dash (Juno)
    if (I.dash && flags.recruit_juno && P.dashCd <= 0 && !frozen) { P.dash = 0.22; P.dashCd = 0.9; const f = wish.lengthSq() > 0.01 ? wish.clone().normalize() : new T.Vector3(Math.sin(P.yaw), 0, Math.cos(P.yaw)); P.dashDir = f; ev('dash'); } I.dash = false;
    if (P.dash > 0) { P.dash -= dt; v.x = P.dashDir.x * 17; v.z = P.dashDir.z * 17; v.y = Math.max(v.y, 0); }
    else { const k = P.grounded ? 1 - Math.exp(-dt * 12) : 1 - Math.exp(-dt * 12 * AIRC); v.x += (wish.x * speed - v.x) * k; v.z += (wish.z * speed - v.z) * k; }
    // jump / double jump
    if (I.jump) { P.jbuf = 0.2; I.jump = false; } P.jbuf -= dt; P.coyote -= dt;
    if (P.jbuf > 0 && !frozen) { if (P.grounded || P.coyote > 0) { v.y = JUMP; P.grounded = false; P.coyote = 0; P.jbuf = 0; P.jumps = 1; P.jumpImp = 1; ev('jump'); } else if (flags.recruit_mira && P.jumps === 1) { v.y = JUMP * 0.92; P.jumps = 2; P.jbuf = 0; P.jumpImp = 1; ev('djump'); } }
    // gravity + integrate
    if (P.dash <= 0) v.y -= GRAV * dt * (v.y < 0 ? 1.15 : (I.jumpHeld ? 1 : 1.6)); v.y = Math.max(v.y, -40);
    const wasG = P.grounded; const prevY = p.y;
    p.x += v.x * dt; p.z += v.z * dt; pushOut(p);
    const g = P.groundAt(p.x, p.z, Math.max(p.y, prevY) + STEP); const gsrc = P._gsrc;
    p.y += v.y * dt; ceiling(p, v);
    let landImp = 0;
    if (p.y <= g && v.y <= 0.01) { if (!wasG && v.y < -4) landImp = -v.y / 7; if (!wasG && v.y < -3) ev('land', landImp); p.y = g; v.y = 0; P.grounded = true; P.ground = gsrc; P.jumps = 0; }
    else if (P.grounded && p.y - g < STEP && v.y <= 0 && g > -1e8) { p.y = g; P.ground = gsrc; } // stick to slopes/steps going down
    else { if (P.grounded) P.coyote = 0.17; P.grounded = false; P.ground = null; }
    if (P.grounded && P.ground && P.ground.lift) { p.add(P.ground.lift.dv); }
    // jump pads
    for (const j of O.jumps) if (j.on !== false && P.grounded && Math.hypot(p.x - j.x, p.z - j.z) < 1.0 && Math.abs(p.y - j.y - 0.25) < 0.5) { v.y = j.v; if (j.fwd) { v.x = j.fwd.x; v.z = j.fwd.z; } P.grounded = false; ev('bounce', j); }
    // hazards
    for (const h of O.hazards) if (h.on && p.x > h.x0 && p.x < h.x1 && p.z > h.z0 && p.z < h.z1 && p.y < h.y + 0.4) P.hurt(h.kind, new T.Vector3(p.x - (h.x0 + h.x1) / 2, 0, p.z - (h.z0 + h.z1) / 2));
    // fell off
    // fell off (easy mode): pop back onto the last safe ground from ~1 s ago — no heart lost, rifts and crates stay
    if (p.y < (def.killY ?? -14) && P.dead <= 0) { P.stats.falls++; ev('fall'); const sp0 = safeHist.length > 3 ? safeHist[0] : null;
      if (sp0 && !P.held) { p.copy(sp0); v.set(0, 0, 0); P.grounded = true; P.pop = 0.5; P.inv = Math.max(P.inv, 1.2); P.cam.snap = true; P.cam.tyaw = P.cam.yaw; safeHist.length = 0; ev('respawn'); }
      else { P.dead = 0.6; P.v.set(0, 0, 0); } }
    safeT -= dt; if (P.grounded && P.dead <= 0 && !(P.ground && P.ground.lift) && safeT <= 0) { safeT = 0.25; safeHist.push(p.clone()); if (safeHist.length > 6) safeHist.shift(); }
    if (![p.x, p.y, p.z, v.x, v.y, v.z].every(Number.isFinite)) { p.copy(lastGood); v.set(0, 0, 0); } else if (P.grounded) lastGood.copy(p);
    riftStep(dt); boltStep(dt); markStep(dt);
    for (let i = tracers.length - 1; i >= 0; i--) { const tr = tracers[i]; tr.life -= dt; tr.l.material.opacity = tr.life / 0.25; tr.fl.material.opacity = tr.life / 0.25; if (tr.life <= 0) { G.scene.remove(tr.l, tr.fl); tr.l.geometry.dispose(); tracers.splice(i, 1); } }
    // facing
    if (P.lastShot > 0 || I.aiming) { P.yaw = cam.yaw + Math.PI; }
    else if (Math.hypot(v.x, v.z) > 0.6 && !frozen) { const ty = Math.atan2(v.x, v.z); let d = ty - P.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); P.yaw += d * Math.min(1, dt * 12); }
    P.yaw = fin(P.yaw, P.cpYaw);
    // held crate follows
    if (P.held) { const c = P.held; const f = new T.Vector3(Math.sin(P.yaw), 0, Math.cos(P.yaw)); c.p.set(p.x + f.x * 0.95, p.y + 0.55, p.z + f.z * 0.95); c.g.rotation.y = P.yaw; c.b.solid = false; }
    // objects
    O.update(dt, P.t, P);
    if (O.boss) O.boss.update(dt, P.t, P);
    // interactions: nearest thing within reach
    P.near = null; P.prompt = '';
    if (!frozen) {
      let best = 3.4; const consider = (type, o, x, y, z, r, txt) => { const d = Math.hypot(p.x - x, p.z - z); if (d < Math.min(best, r) && Math.abs(p.y - y) < 2.2) { best = d; P.near = { type, o }; P.prompt = txt; } };
      for (const n of O.npcs) if (n.H.root.visible && n.talk) consider('npc', n, n.x, n.y, n.z, n.r, 'Talk to ' + (n.name || n.id));
      for (const c of O.clues) consider('clue', c, c.x, c.y, c.z, 2, c.got ? 'Replay memory' : 'Play holo-memory');
      for (const tm of O.terms) if (!tm.done) consider('term', tm, tm.x, tm.y, tm.z, 2, flags.recruit_nova ? 'Nova: hack terminal' : 'Locked terminal');
      if (P.held) { P.near = { type: 'drop' }; P.prompt = 'Put down crate'; }
      else for (const c of O.crates) consider('crate', c, c.p.x, c.p.y, c.p.z, 1.6, c.heavy ? (flags.recruit_kodo ? 'Kodo: lift heavy crate' : 'Too heavy to lift') : 'Pick up crate');
      if (I.use) P.interact();
    }
    I.use = false;
    // pick-ups + beacons + triggers + exit
    for (const c of O.cells) if (!c.got && Math.hypot(p.x - c.x, p.z - c.z) < 1.1 && Math.abs(p.y + 0.9 - (c.y + 1)) < 1.6) { c.got = true; c.g.visible = false; ev('cell', c); }
    for (const b of O.beacons) if (!b.lit && Math.hypot(p.x - b.x, p.z - b.z) < 1.6 && Math.abs(p.y - b.y) < 2) { for (const q of O.beacons) q.lit = q === b ? true : q.lit; b.lit = true; b.lamp.material.emissive.setHex(0x3ab8ff); b.lamp.material.emissiveIntensity = 2.4; b.sp.material.opacity = 0.7; b.lt.intensity = 4; P.cp.set(b.x, b.y + 0.1, b.z); P.cpYaw = b.yaw; ev('beacon', b); }
    for (const tr of O.triggers) if (!tr.done && Math.hypot(p.x - tr.x, p.z - tr.z) < (tr.r || 3) && (tr.y == null || Math.abs(p.y - tr.y) < 3) && O.cond(tr.cond)) { tr.done = true; ev('trigger', tr); }
    if (O.exit && O.exit.on && !P.done && Math.hypot(p.x - O.exit.x, p.z - O.exit.z) < 1.8 && Math.abs(p.y - O.exit.y) < 2) { P.done = true; ev('exit'); }
    // ---- visuals ----
    hero.root.position.copy(p); hero.root.rotation.y = P.yaw; hero.root.visible = !(P.inv > 0 && P.dead <= 0 && Math.sin(P.t * 30) > 0.6 && P.inv < 1.2);
    if (P.dead > 0) hero.root.visible = true;
    if (P.pop > 0) { P.pop = Math.max(0, P.pop - dt); const e = 1 - P.pop / 0.5; hero.root.scale.setScalar(0.6 + 0.4 * (1 - (1 - e) * (1 - e))); } else hero.root.scale.setScalar(1);
    const gy = P.groundAt(p.x, p.z, p.y + 0.05); hero.blob.visible = gy > -1e8; if (hero.blob.visible) { hero.blob.position.set(p.x, gy + 0.03, p.z); const hgt = p.y - gy; hero.blob.scale.setScalar(Math.max(0.3, 1 - hgt * 0.12)); hero.blob.material.opacity = Math.max(0.1, 1 - hgt * 0.15); }
    animChar(hero, { speed: P.dash > 0 ? 9 : Math.hypot(v.x, v.z), grounded: P.grounded, vy: v.y, pose: P.done ? 'cheer' : P.cinePose || null, aim: (P.lastShot > 0 || I.aiming) && flags.pistol ? 1 : 0, land: landImp, jump: P.jumpImp, yaw: P.yaw, t: P.t }, dt); P.jumpImp = 0;
    healChar(hero); hero.pistol.visible = !!flags.pistol;
    const pu = hero.pistol.userData; pu.coreA.emissiveIntensity = 1.6 + (P.rifts[0] ? 1.2 : 0); pu.coreB.emissiveIntensity = 1.6 + (P.rifts[1] ? 1.2 : 0); pu.tip.material.opacity = Math.max(0, P.lastShot - 0.35) * 3;
    hero.light.intensity = 0.4;
    // Tink follows over the left shoulder, or darts to the scan target
    if (tink.root.visible) { const sideX = Math.cos(P.yaw) * 0.8, sideZ = -Math.sin(P.yaw) * 0.8; const tg = new T.Vector3(p.x + sideX - Math.sin(P.yaw) * 0.6, p.y + 2.1, p.z + sideZ - Math.cos(P.yaw) * 0.6);
      if (P.scan > 0 && P.scanTarget) { tg.lerp(P.scanTarget.clone().setY(P.scanTarget.y + 2), 0.25); tink.scanT = 0.2; } animTink(tink, dt, P.t, tg, P.scan > 0 && P.scanTarget ? P.scanTarget : G.camera.position); }
    // ---- camera (orbit + over-shoulder + collision) ----
    const sh = cam.shake > 0 ? (cam.shake -= dt, cam.shake * 0.4) : 0;
    if (P.cine && P.cine.cam) { const c = P.cine.cam; camP.lerp(c.p, cam.snap ? 1 : Math.min(1, dt * 2)); camT.lerp(c.t, cam.snap ? 1 : Math.min(1, dt * 2)); cam.snap = false; G.camera.position.copy(camP); G.camera.lookAt(camT); }
    else {
      const td = (O.boss && !O.boss.down) ? Math.max(cam.tdist, 8.5) : cam.tdist; cam.dist += (td - cam.dist) * Math.min(1, dt * 6);
      const target = new T.Vector3(p.x, p.y + 1.55, p.z); const side = 0.65; const rx = Math.cos(cam.yaw) * side, rz = -Math.sin(cam.yaw) * side;
      target.x += rx; target.z += rz;
      const dir = new T.Vector3(Math.sin(cam.yaw) * Math.cos(cam.pitch), Math.sin(cam.pitch), Math.cos(cam.yaw) * Math.cos(cam.pitch));
      const hit = rayWorld(target, dir, cam.dist + 0.3); const want = Math.max(1.2, Math.min(cam.dist, hit - 0.35));
      cam.eff = want < cam.eff ? want : cam.eff + (want - cam.eff) * Math.min(1, dt * 3);
      const pos = target.clone().addScaledVector(dir, cam.eff);
      if (cam.snap || !Number.isFinite(camP.x)) { camP.copy(pos); camT.copy(target); cam.snap = false; } else { camP.lerp(pos, 1 - Math.exp(-dt * 18)); camT.lerp(target, 1 - Math.exp(-dt * 20)); }
      G.camera.position.copy(camP); if (sh) G.camera.position.add(new T.Vector3((Math.random() - 0.5) * sh, (Math.random() - 0.5) * sh, (Math.random() - 0.5) * sh)); G.camera.lookAt(camT);
    }
    G.camera.fov += ((P.cine?.fov || cam.fov) + (P.dash > 0 ? 8 : 0) - G.camera.fov) * Math.min(1, dt * 4); G.camera.updateProjectionMatrix();
    W.update(dt, P.t, G.camera); G.sunFollow(p);
  };
  // scan: Tink points out the next goal
  P.doScan = () => { if (!flags.tink) return null; const p = P.p; let best = null, bd = 1e9; const cand = [];
    for (const c of O.cells) if (!c.got) cand.push([c.x, c.y, c.z, 'cell']); for (const c of O.clues) if (!c.got) cand.push([c.x, c.y, c.z, 'clue']); for (const n of O.npcs) if (n.recruit && !flags['recruit_' + n.recruit] && n.H.root.visible) cand.push([n.x, n.y, n.z, 'crew']);
    if (O.exit && O.exit.on) cand.push([O.exit.x, O.exit.y, O.exit.z, 'exit']); for (const b of O.beacons) if (!b.lit) cand.push([b.x, b.y, b.z, 'beacon']);
    if (P.nextPanel) { const m = P.nextPanel.mk; cand.push([m.x, m.y, m.z, 'panel']); }
    for (const c of cand) { const d = Math.hypot(c[0] - p.x, c[2] - p.z) + Math.abs(c[1] - p.y) * 2 + (c[3] === 'beacon' ? 15 : 0) - (c[3] === 'panel' ? 1000 : 0); if (d < bd) { bd = d; best = c; } }
    P.scan = 4; P.scanTarget = best ? new T.Vector3(best[0], best[1], best[2]) : null; return best; };
  P.dbg = {
    state() { return { x: +P.p.x.toFixed(2), y: +P.p.y.toFixed(2), z: +P.p.z.toFixed(2), g: P.grounded, hearts: P.hearts, dead: P.dead > 0, done: P.done, cine: !!P.cine, rifts: P.rifts.map(r => r ? r.pn.i : null), held: !!P.held, vis: hero.root.visible }; },
    tp(x, y, z) { P.p.set(x, y, z); P.v.set(0, 0, 0); P.cam.snap = true; },
    rift(k, i, a = 0, b = 0) { const pn = W.panels[i]; if (!pn) return false; const floor = !!pn.n.y; const pos = pn.c.clone().addScaledVector(pn.u, a).addScaledVector(pn.v, b); P.rifts[k] = { pn, pos, n: pn.n.clone(), floor, k, born: P.t }; const o = riftObj[k]; o.g.visible = true; o.wall.visible = !floor; o.floor.visible = floor; o.g.position.copy(pos).addScaledVector(pn.n, 0.03); o.g.lookAt(pos.clone().add(pn.n)); if (floor) o.g.rotation.set(-Math.PI / 2, 0, 0); return true; },
  };
  P.dispose = () => { W.dispose(); O.dispose(); if (O.boss) O.boss.dispose(); G.scene.remove(hero.root, hero.blob, tink.root); for (const o of riftObj) G.scene.remove(o.g); for (const b of P.bolts) G.scene.remove(b.m); for (const tr of tracers) G.scene.remove(tr.l, tr.fl); };
  return P;
}
