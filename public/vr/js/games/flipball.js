// Flip Ball — a voxel pinball table: flippers, pop bumpers, a looping ramp, drop targets and multiball. No tilt!
import { game, T, rand } from '../vr.js?v=1';
import { M } from '../models.js?v=1';
const BR = 0.3, GRAV = 13, SUB = 8, FL = 1.55, FR = 0.17;
const segs = []; // {a:[x,z], b:[x,z], r, e, kick, id}
const bumpers = [{ x: -1.5, z: -3.4 }, { x: 1.5, z: -3.4 }, { x: 0, z: -5.4 }];
const targets = [{ z: -2.7 }, { z: -1.7 }, { z: -0.7 }];
const lanes = [{ x: -1.8 }, { x: 0 }, { x: 1.8 }];
const flips = [{ px: -1.95, pz: 7.3, side: 1, ang: 0.5, w: 0, key: 'left' }, { px: 1.95, pz: 7.3, side: -1, ang: 0.5, w: 0, key: 'right' }];
const REST = 0.5, UP = -0.48;
function seg(a, b, o = {}) { segs.push({ a, b, r: o.r ?? 0.1, e: o.e ?? 0.45, kick: o.kick || 0, vis: o.vis !== false, col: o.col }); }
// table outline
(() => {
  const arc = []; for (let i = 0; i <= 14; i++) { const a = Math.PI * i / 14; arc.push([5 * Math.cos(a), -5.6 - 3.6 * Math.sin(a)]); }
  for (let i = 0; i < arc.length - 1; i++) seg(arc[i], arc[i + 1], { col: 0x3d7bff });
  seg([-5, -5.6], [-5, 4.2], { col: 0x3d7bff }); seg([5, -5.6], [5, 8.9], { col: 0x3d7bff });
  seg([-5, 4.2], [-2.1, 7.15], { e: 0.3, col: 0xff4f9a }); seg([4.2, 4.2], [2.1, 7.15], { e: 0.3, col: 0xff4f9a });
  seg([4.2, -3.2], [4.2, 8.9], { col: 0x21d4c4 }); seg([4.2, 8.9], [5, 8.9], { col: 0x21d4c4 });
  // slingshot kickers above the inlanes
  seg([-4.1, 3.0], [-2.9, 5.0], { kick: 6, e: 0.6, col: 0xffd23f, r: 0.16 }); seg([-4.1, 3.0], [-4.1, 4.3], { col: 0xffd23f }); seg([-4.1, 4.3], [-2.9, 5.0], { col: 0xffd23f });
  seg([3.3, 3.0], [2.1, 5.0], { kick: 6, e: 0.6, col: 0xffd23f, r: 0.16 }); seg([3.3, 3.0], [3.3, 4.3], { col: 0xffd23f }); seg([3.3, 4.3], [2.1, 5.0], { col: 0xffd23f });
  // lane posts at the top
  seg([-0.9, -8.6], [-0.9, -7.2], { r: 0.13, col: 0xeef2ff }); seg([0.9, -8.6], [0.9, -7.2], { r: 0.13, col: 0xeef2ff });
})();
let nudges = 3, nudgeEl, trailM = [], G_, balls, score, mult, ballsLeft, save, plunge, lit, tDown, ramps, msg, msgT, parts, fx, bumpFlash, rampRide, stuck, holdL, holdR, plungeHeld, ballMeshes, launchQ;
const BALLMAT = () => new T.MeshStandardMaterial({ color: 0xe8eef8, metalness: 0.9, roughness: 0.18, emissive: 0x223044, emissiveIntensity: 0.4 });
function newBall(x, z, vx = 0, vz = 0) { const m = new T.Mesh(ballGeo, ballMat); m.castShadow = true; G_.scene.add(m); const b = { x, z, vx, vz, m, y: BR, ride: null, still: 0 }; balls.push(b); m.position.set(x, BR, z); return b; }
let ballGeo, ballMat, flipMeshes = [], bumperMeshes = [], targetMeshes = [], laneLights = [], multLights = [], plungerMesh, rampCurve, rampGlow;
function say(s, t = 1.6) { msg.textContent = s; msg.style.opacity = 1; msgT = t; }
function add(p, x, z) { score += p * mult; G_.setScore(score, score.toLocaleString() + '  ' + '●'.repeat(ballsLeft)); if (x != null) pop(x, z, p * mult); }
function pop(x, z, v) { const el = document.createElement('div'); el.className = 'fbpop'; el.textContent = '+' + v; G_.root.appendChild(el); const p = new T.Vector3(x, 1, z).project(G_.camera); el.style.left = (p.x * 0.5 + 0.5) * innerWidth + 'px'; el.style.top = (-p.y * 0.5 + 0.5) * innerHeight + 'px'; setTimeout(() => el.remove(), 800); }
function burst(x, y, z, c, n = 10) { for (let i = 0; i < n; i++) { const p = parts.find(q => q.life <= 0); if (!p) break; p.life = 0.5 + Math.random() * 0.3; p.m.visible = true; p.m.material.color.setHex(c); p.m.position.set(x, y, z); p.v.set(rand(-4, 4), rand(2, 6), rand(-4, 4)); } }
function collideSeg(b, a, c, r, e, kick) {
  const dx = c[0] - a[0], dz = c[1] - a[1], L2 = dx * dx + dz * dz; let t = ((b.x - a[0]) * dx + (b.z - a[1]) * dz) / L2; t = Math.max(0, Math.min(1, t));
  const px = a[0] + dx * t, pz = a[1] + dz * t; let nx = b.x - px, nz = b.z - pz; const d = Math.hypot(nx, nz), R = BR + r;
  if (d >= R || d < 1e-6) return false; nx /= d; nz /= d; b.x = px + nx * R; b.z = pz + nz * R;
  const vn = b.vx * nx + b.vz * nz; if (vn < 0) { b.vx -= (1 + e) * vn * nx; b.vz -= (1 + e) * vn * nz; if (kick && -vn > 1.5) { b.vx += nx * kick; b.vz += nz * kick; return 'kick'; } }
  return true;
}
function flipTip(f) { return [f.px + f.side * FL * Math.cos(f.ang), f.pz + FL * Math.sin(f.ang)]; }
function collideFlip(b, f) {
  const a = [f.px, f.pz], c = flipTip(f), dx = c[0] - a[0], dz = c[1] - a[1], L2 = dx * dx + dz * dz; let t = ((b.x - a[0]) * dx + (b.z - a[1]) * dz) / L2; t = Math.max(0, Math.min(1, t));
  const px = a[0] + dx * t, pz = a[1] + dz * t, r = 0.22 - 0.09 * t; let nx = b.x - px, nz = b.z - pz; const d = Math.hypot(nx, nz), R = BR + r;
  if (d >= R || d < 1e-6) return; nx /= d; nz /= d; b.x = px + nx * R; b.z = pz + nz * R;
  // surface velocity of the flipper at contact (2D: w × r), angle grows toward +z for left (side=1)
  const rx = px - f.px, rz = pz - f.pz, w = f.w * f.side; const sx = -w * rz, sz = w * rx;
  const rvx = b.vx - sx, rvz = b.vz - sz, vn = rvx * nx + rvz * nz;
  if (vn < 0) { b.vx -= (1.3) * vn * nx; b.vz -= (1.3) * vn * nz; }
}
function step(dt) {
  for (const f of flips) { const want = (f.key === 'left' ? holdL : holdR) ? UP : REST; const sp = 26; const prev = f.ang; if (f.ang > want) f.ang = Math.max(want, f.ang - sp * dt); else if (f.ang < want) f.ang = Math.min(want, f.ang + sp * 0.6 * dt); f.w = (f.ang - prev) / dt; }
  for (const b of balls) {
    if (b.ride) continue;
    b.vz += GRAV * dt; b.x += b.vx * dt; b.z += b.vz * dt;
    const sp = Math.hypot(b.vx, b.vz); if (sp > 32) { b.vx *= 32 / sp; b.vz *= 32 / sp; }
    for (const s of segs) { const r = collideSeg(b, s.a, s.b, s.r, s.e, s.kick); if (r === 'kick') { add(50, b.x, b.z); burst(b.x, 0.5, b.z, 0xffd23f, 6); } }
    for (const f of flips) collideFlip(b, f);
    bumpers.forEach((u, i) => { const dx = b.x - u.x, dz = b.z - u.z, d = Math.hypot(dx, dz); if (d < BR + 0.6 && d > 1e-6) { const nx = dx / d, nz = dz / d; b.x = u.x + nx * (BR + 0.6); b.z = u.z + nz * (BR + 0.6); const vn = b.vx * nx + b.vz * nz; if (vn < 0) { b.vx -= 2 * vn * nx; b.vz -= 2 * vn * nz; } b.vx += nx * 7; b.vz += nz * 7; if (bumpFlash[i] < 0.05) { add(100, u.x, u.z); G_.fx.sfx('hit'); burst(u.x, 1, u.z, [0xff4f6a, 0x3d7bff, 0x3fd65a][i], 10); } bumpFlash[i] = 0.18; } });
    targets.forEach((tg, i) => { if (tDown[i]) return; if (collideSeg(b, [-4.85, tg.z - 0.35], [-4.85, tg.z + 0.35], 0.14, 0.5, 0)) { tDown[i] = 1; add(250, -4.6, tg.z); G_.fx.sfx('coin'); burst(-4.6, 0.6, tg.z, 0xff7a1a, 12); if (tDown.every(v => v)) { say('MULTIBALL!'); G_.fx.sfx('power'); G_.fx.flash('#ff7a1a', 0.3); launchQ.push(0.3, 1.1); setTimeout(() => { tDown = [0, 0, 0]; }, 2500); } } });
    // rollover lanes
    lanes.forEach((ln, i) => { if (Math.abs(b.x - ln.x) < 0.45 && Math.abs(b.z + 7.9) < 0.3 && !lit[i]) { lit[i] = 1; add(200, ln.x, -7.9); G_.fx.sfx('select'); if (lit.every(v => v)) { mult = Math.min(5, mult + 1); lit = [0, 0, 0]; say('BONUS x' + mult); G_.fx.sfx('combo'); G_.fx.combo(mult); } } });
    // ramp entrance (top-left), only when travelling up
    if (Math.hypot(b.x + 3.25, b.z + 4.3) < 0.55 && b.vz < -3) { b.ride = { t: 0 }; ramps++; add(1000, -3.2, -4.3); G_.fx.sfx(ramps % 3 === 0 ? 'power' : 'dash'); G_.fx.shake(0.3); say(ramps % 3 === 0 ? 'RAMP — MULTIBALL!' : 'RAMP x' + ramps); if (ramps % 3 === 0) launchQ.push(0.4); }
    if (b.x > 4.25 && b.z > 8.2 && b.vz > 0) { b.z = Math.min(b.z, 8.55); b.vz = 0; b.vx = 0; b.x = 4.6; }
  }
}
function buildTable(G) {
  const { scene } = G;
  // playfield art
  const cv = document.createElement('canvas'); cv.width = 512; cv.height = 960; const c = cv.getContext('2d');
  const g = c.createLinearGradient(0, 0, 0, 960); g.addColorStop(0, '#2a1a5e'); g.addColorStop(0.5, '#162a6b'); g.addColorStop(1, '#0d1638'); c.fillStyle = g; c.fillRect(0, 0, 512, 960);
  for (let i = 0; i < 90; i++) { c.fillStyle = `rgba(255,255,255,${Math.random() * 0.5})`; c.fillRect(Math.random() * 512, Math.random() * 960, 2, 2); }
  const X = x => (x + 5) / 10 * 512, Z = z => (z + 9.6) / 19.2 * 960;
  c.strokeStyle = 'rgba(255,79,154,.35)'; c.lineWidth = 6; for (let r = 60; r < 300; r += 40) { c.beginPath(); c.arc(X(0), Z(-4.2), r, 0, 6.28); c.stroke(); }
  c.fillStyle = 'rgba(255,210,63,.25)'; for (let k = 0; k < 5; k++) { const y = Z(1.5 + k * 0.7); c.beginPath(); c.moveTo(X(0), y - 18); c.lineTo(X(0.6), y + 10); c.lineTo(X(-0.6), y + 10); c.closePath(); c.fill(); }
  c.font = '900 54px system-ui,sans-serif'; c.textAlign = 'center'; c.fillStyle = 'rgba(255,255,255,.12)'; c.fillText('FLIP BALL', X(0), Z(0.6));
  c.fillStyle = 'rgba(33,212,196,.18)'; c.fillRect(X(4.2), Z(-3.2), X(5) - X(4.2), Z(8.9) - Z(-3.2));
  const tex = new T.CanvasTexture(cv); tex.colorSpace = T.SRGBColorSpace;
  const floor = new T.Mesh(new T.PlaneGeometry(10, 19.2), new T.MeshStandardMaterial({ map: tex, roughness: 0.55 })); floor.rotation.x = -Math.PI / 2; floor.position.z = 0; floor.receiveShadow = true; scene.add(floor);
  // cabinet rails
  G.vox(11, 1.2, 20, 0x3a2410, 0, -0.62, 0); G.vox(0.5, 1.4, 20, 0x5a3818, -5.45, 0.2, 0); G.vox(0.5, 1.4, 20, 0x5a3818, 5.45, 0.2, 0);
  G.vox(11.4, 2.2, 0.6, 0x5a3818, 0, 0.6, -10.1);
  // walls along segments
  for (const s of segs) {
    if (!s.vis) continue; const dx = s.b[0] - s.a[0], dz = s.b[1] - s.a[1], L = Math.hypot(dx, dz);
    const m = G.vox(L + s.r * 2, 0.55, s.r * 2.2, s.col ?? 0x3d7bff, (s.a[0] + s.b[0]) / 2, 0.28, (s.a[1] + s.b[1]) / 2); m.rotation.y = -Math.atan2(dz, dx);
    if (s.kick) { m.material = new T.MeshStandardMaterial({ color: s.col, emissive: s.col, emissiveIntensity: 0.35 }); }
  }
  // bumpers
  bumpers.forEach((u, i) => {
    const grp = new T.Group(); grp.position.set(u.x, 0, u.z); scene.add(grp); const col = [0xff4f6a, 0x3d7bff, 0x3fd65a][i];
    const base = new T.Mesh(new T.CylinderGeometry(0.62, 0.7, 0.35, 20), new T.MeshStandardMaterial({ color: 0xeef2ff, roughness: 0.3 })); base.position.y = 0.17; grp.add(base);
    const ring = new T.Mesh(new T.TorusGeometry(0.5, 0.09, 8, 24), new T.MeshStandardMaterial({ color: 0xffd23f, metalness: 0.6, roughness: 0.3 })); ring.rotation.x = Math.PI / 2; ring.position.y = 0.42; grp.add(ring);
    const cap = new T.Mesh(new T.CylinderGeometry(0.45, 0.5, 0.35, 20), new T.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 0.3, roughness: 0.25 })); cap.position.y = 0.62; grp.add(cap);
    const star = new T.Mesh(new T.OctahedronGeometry(0.2, 0), new T.MeshStandardMaterial({ color: 0xffffff, emissive: 0xffffff, emissiveIntensity: 0.6 })); star.position.y = 0.92; grp.add(star);
    bumperMeshes.push({ grp, cap, star });
  });
  // drop targets
  targets.forEach(tg => { const m = G.vox(0.24, 0.7, 0.7, 0xff7a1a, -4.75, 0.35, tg.z); m.material = new T.MeshStandardMaterial({ color: 0xff7a1a, emissive: 0xff7a1a, emissiveIntensity: 0.3 }); targetMeshes.push(m); });
  // lane lights + multiplier lights
  lanes.forEach(ln => { const m = new T.Mesh(new T.CircleGeometry(0.32, 20), new T.MeshStandardMaterial({ color: 0x553300, emissive: 0xffd23f, emissiveIntensity: 0 })); m.rotation.x = -Math.PI / 2; m.position.set(ln.x, 0.02, -7.9); scene.add(m); laneLights.push(m); });
  for (let k = 0; k < 5; k++) { const m = new T.Mesh(new T.CircleGeometry(0.22, 16), new T.MeshStandardMaterial({ color: 0x222244, emissive: 0x21d4c4, emissiveIntensity: 0 })); m.rotation.x = -Math.PI / 2; m.position.set(-1.2 + k * 0.6, 0.02, 2.4); scene.add(m); multLights.push(m); }
  // flippers
  for (const f of flips) {
    const piv = new T.Group(); piv.position.set(f.px, 0.25, f.pz); scene.add(piv);
    const body = new T.Mesh(new T.RoundedBoxGeometry(FL + 0.3, 0.32, 0.36, 2, 0.12), new T.MeshStandardMaterial({ color: 0xffffff, roughness: 0.3 })); body.position.x = f.side * FL / 2; piv.add(body);
    const stripe = new T.Mesh(new T.RoundedBoxGeometry(FL, 0.1, 0.38, 1, 0.04), new T.MeshStandardMaterial({ color: 0xff4f6a, emissive: 0xff4f6a, emissiveIntensity: 0.4 })); stripe.position.set(f.side * FL / 2, 0.08, 0); piv.add(stripe);
    const cap = new T.Mesh(new T.CylinderGeometry(0.2, 0.2, 0.4, 14), new T.MeshStandardMaterial({ color: 0xffd23f, metalness: 0.5 })); piv.add(cap);
    flipMeshes.push(piv);
  }
  // plunger
  plungerMesh = new T.Group(); const rod = new T.Mesh(new T.CylinderGeometry(0.08, 0.08, 1.2, 8), new T.MeshStandardMaterial({ color: 0xc0c8d8, metalness: 0.8, roughness: 0.3 })); rod.rotation.x = Math.PI / 2; plungerMesh.add(rod);
  const knob = new T.Mesh(new T.SphereGeometry(0.26, 14, 10), new T.MeshStandardMaterial({ color: 0xff4f6a })); knob.position.z = 0.7; plungerMesh.add(knob); plungerMesh.position.set(4.6, 0.3, 9.3); scene.add(plungerMesh);
  // ramp: rises from the top-left entrance, loops over the table and lands at the right inlane
  const pts = [[-3.25, 0.25, -4.3], [-3.6, 1.2, -6.4], [-2.4, 2.4, -8.0], [0, 2.9, -8.6], [2.6, 2.6, -7.6], [3.6, 2.2, -4.5], [3.5, 1.5, -0.5], [3.1, 0.6, 2.2], [2.55, 0.25, 3.6]].map(p => new T.Vector3(...p));
  rampCurve = { pts, at(t) { const n = pts.length - 1, f = Math.min(n - 1e-6, Math.max(0, t * n)), i = Math.floor(f), u = f - i; const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(n, i + 2)]; const v = new T.Vector3(); for (const k of ['x', 'y', 'z']) { const a = p1[k], b = p2[k], m1 = (p2[k] - p0[k]) / 2, m2 = (p3[k] - p1[k]) / 2; const u2 = u * u, u3 = u2 * u; v[k] = (2 * u3 - 3 * u2 + 1) * a + (u3 - 2 * u2 + u) * m1 + (-2 * u3 + 3 * u2) * b + (u3 - u2) * m2; } return v; } };
  const railMat = new T.MeshStandardMaterial({ color: 0xdfe8ff, metalness: 0.85, roughness: 0.25 }), floorMat = new T.MeshStandardMaterial({ color: 0x21d4c4, transparent: true, opacity: 0.55, emissive: 0x21d4c4, emissiveIntensity: 0.25 });
  const railGeo = new T.CylinderGeometry(0.05, 0.05, 1, 6), deckGeo = new T.BoxGeometry(1, 0.05, 0.7);
  const N = 46; for (let i = 0; i < N; i++) {
    const a = rampCurve.at(i / N), b = rampCurve.at((i + 1) / N), d = b.clone().sub(a), L = d.length(), mid = a.clone().add(b).multiplyScalar(0.5);
    const side = new T.Vector3(-d.z, 0, d.x).normalize().multiplyScalar(0.36);
    const dn = d.clone().normalize();
    const deck = new T.Mesh(deckGeo, floorMat); deck.position.copy(mid); deck.position.y -= 0.15; deck.scale.x = L * 1.05; deck.quaternion.setFromUnitVectors(new T.Vector3(1, 0, 0), dn); scene.add(deck);
    for (const sgn of [1, -1]) { const r = new T.Mesh(railGeo, railMat); r.position.copy(mid).addScaledVector(side, sgn); r.position.y += 0.12; r.scale.y = L * 1.05; r.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), dn); scene.add(r); }
    if (i % 6 === 0 && a.y > 0.6) { const post = new T.Mesh(new T.CylinderGeometry(0.06, 0.06, a.y, 6), railMat); post.position.set(a.x, a.y / 2, a.z); scene.add(post); }
  }
  rampGlow = new T.Mesh(new T.RingGeometry(0.35, 0.55, 20), new T.MeshBasicMaterial({ color: 0x21d4c4, transparent: true, opacity: 0.8 })); rampGlow.rotation.x = -Math.PI / 2; rampGlow.position.set(-3.25, 0.03, -4.3); scene.add(rampGlow);
  // backbox + decor
  const back = new T.Group(); back.position.set(0, 0, -11.5); scene.add(back);
  G.vox(11.4, 6, 0.8, 0x2a1a5e, 0, 3, 0, back);
  const sc = document.createElement('canvas'); sc.width = 512; sc.height = 256; const s2 = sc.getContext('2d'); const sg = s2.createLinearGradient(0, 0, 512, 256); sg.addColorStop(0, '#ff4f9a'); sg.addColorStop(1, '#3d7bff'); s2.fillStyle = sg; s2.fillRect(0, 0, 512, 256);
  s2.font = '900 92px system-ui,sans-serif'; s2.textAlign = 'center'; s2.fillStyle = '#fff'; s2.fillText('FLIP', 256, 110); s2.fillStyle = '#ffd23f'; s2.fillText('BALL', 256, 210);
  const st = new T.CanvasTexture(sc); st.colorSpace = T.SRGBColorSpace; const sign = new T.Mesh(new T.PlaneGeometry(9.6, 4.8), new T.MeshBasicMaterial({ map: st })); sign.position.set(0, 3.2, 0.42); back.add(sign);
  for (let i = 0; i < 6; i++) { const cl = M.cloud(); cl.position.set(rand(-14, 14), rand(6, 10), rand(-30, -18)); cl.scale.setScalar(rand(1, 1.8)); scene.add(cl); }
  for (const x of [-9, 9]) { const t2 = M.pine({ color: 0x2f8a52 }); t2.position.set(x, -1, rand(-12, 4)); t2.scale.setScalar(1.6); scene.add(t2); }
  // particles
  const pg = new T.BoxGeometry(0.12, 0.12, 0.12); parts = []; for (let i = 0; i < 80; i++) { const m = new T.Mesh(pg, new T.MeshBasicMaterial({ color: 0xffffff })); m.visible = false; scene.add(m); parts.push({ m, v: new T.Vector3(), life: 0 }); }
}
function fitCam(G) { const a = G.aspect || 1, need = 12.2 / a; const dist = Math.max(19, Math.min(34, need / (2 * Math.tan(27.5 * Math.PI / 180)) * 1.02 + 1)); G.camera.position.set(0, dist * 0.86, 9 + dist * 0.5); G.camera.lookAt(0, 0, 0.6); }
game({
  id: 'flipball', title: 'Flip Ball', sky: 0x1b1446, fov: 55,
  keys: '[←] [→] flippers · hold [Space] / [↓] plunger · [Shift] / [↑] nudge (3 per ball)',
  howto: 'Hold the right side (or Space / ↓) to pull the plunger, release to launch. Tap/hold the left and right halves of the screen (or ← →) to flip — each flip also slides the lit top lanes. Press Shift / ↑ (or tap NUDGE) to bump the table: 3 nudges per ball. Hit all 3 orange targets or 3 ramps for MULTIBALL. Light the 3 top lanes to raise the bonus. 3 balls — no tilt!',
  init(G) {
    G_ = G; G.root = document.body;
    const css = document.createElement('style'); css.textContent = '.fbpop{position:fixed;transform:translate(-50%,-50%);color:#ffd23f;font:900 18px system-ui,sans-serif;text-shadow:0 2px 0 #000;pointer-events:none;z-index:5;animation:fbup .8s ease-out forwards}@keyframes fbup{to{transform:translate(-50%,-160%);opacity:0}}.fbmsg{position:fixed;left:50%;top:22%;transform:translateX(-50%);font:900 30px system-ui,sans-serif;color:#fff;text-shadow:0 0 18px #ff4f9a,0 3px 0 #000;pointer-events:none;z-index:5;transition:opacity .4s;white-space:nowrap}';
    document.head.appendChild(css); msg = document.createElement('div'); msg.className = 'fbmsg'; msg.style.opacity = 0; document.body.appendChild(msg);
    ballGeo = new T.SphereGeometry(BR, 20, 14); ballMat = BALLMAT(); ballMat.emissive.setHex(0x8899bb);
    buildTable(G); G.onResize = () => fitCam(G); fitCam(G);
    holdL = holdR = false; plungeHeld = false;
    const ptr = new Map(), upd = () => { let l = false, r = false; for (const v of ptr.values()) { if (v) r = true; else l = true; } holdL = l || G.held('left'); holdR = r || G.held('right'); plungeHeld = r || G.held('act') || G.held('down'); };
    const cvs = G.renderer.domElement; cvs.style.touchAction = 'none';
    cvs.addEventListener('pointerdown', e => { if (G.state !== 'play') return; ptr.set(e.pointerId, e.clientX > innerWidth / 2); upd(); });
    const off = e => { ptr.delete(e.pointerId); upd(); }; cvs.addEventListener('pointerup', off); cvs.addEventListener('pointercancel', off); cvs.addEventListener('pointerleave', off);
    G._upd = upd; G._ptr = ptr; window.__t = { drain: () => { save = 0; launchQ = []; balls.forEach(b => { b.ride = null; b.x = 0; b.z = 20; b.vz = 1; }); } };
    const nudge = () => { if (G.state !== 'play' || nudges <= 0 || !balls.length) return; nudges--; for (const b of balls) if (!b.ride && !(b.x > 4.25 && b.z > 7.6)) { b.vz -= 5.5; b.vx += rand(-1.5, 1.5); } G.fx.sfx('jump'); G.fx.shake(0.5); G.fx.buzz(30); say('NUDGE! (' + nudges + ' left)', 0.8); setNudge(); };
    const setNudge = () => { nudgeEl.textContent = 'NUDGE ' + nudges; nudgeEl.style.opacity = nudges ? 1 : 0.4; }; G._setNudge = setNudge;
    nudgeEl = document.createElement('button'); nudgeEl.textContent = 'NUDGE 3'; Object.assign(nudgeEl.style, { position: 'fixed', left: '50%', bottom: 'calc(14px + env(safe-area-inset-bottom))', transform: 'translateX(-50%)', zIndex: 6, font: '900 13px system-ui,sans-serif', color: '#fff', background: 'linear-gradient(#ff4f9a,#b02a6a)', border: '2px solid rgba(255,255,255,.7)', borderRadius: '14px', padding: '8px 14px', display: 'none', touchAction: 'none' });
    nudgeEl.addEventListener('pointerdown', e => { e.stopPropagation(); e.preventDefault(); nudge(); }); document.body.appendChild(nudgeEl);
    G.onPress(k => { if (k === 'dash' || k === 'up') nudge(); if ((k === 'left' || k === 'right') && G.state === 'play') { G.fx.sfx('step'); lit = k === 'left' ? [lit[1], lit[2], lit[0]] : [lit[2], lit[0], lit[1]]; } });
    cvs.addEventListener('pointerdown', e => { if (G.state === 'play') { G.fx.sfx('step'); lit = e.clientX > innerWidth / 2 ? [lit[2], lit[0], lit[1]] : [lit[1], lit[2], lit[0]]; } });
    for (let i = 0; i < 6; i++) { const m = new T.Mesh(new T.SphereGeometry(BR * (0.9 - i * 0.12), 10, 8), new T.MeshBasicMaterial({ color: 0x9fd0ff, transparent: true, opacity: 0.35 - i * 0.05, depthWrite: false })); m.visible = false; G.scene.add(m); trailM.push(m); }
    balls = []; bumpFlash = [0, 0, 0]; tDown = [0, 0, 0]; lit = [0, 0, 0]; launchQ = [];
  },
  start(G) {
    for (const b of balls) G.scene.remove(b.m); balls = []; score = 0; mult = 1; ballsLeft = 3; save = 0; plunge = 0; lit = [0, 0, 0]; tDown = [0, 0, 0]; ramps = 0; launchQ = []; stuck = 0; G._ptr.clear();
    nudges = 3; G._setNudge(); newBall(4.6, 8.5); G.setScore(0, '0  ●●●'); say('Pull & launch!'); window.__dbg = { balls: 1, score: 0 };
  },
  idle(G, dt, t) { if (nudgeEl) nudgeEl.style.display = 'none'; trailM.forEach(m => m.visible = false); bumperMeshes.forEach((b, i) => { b.cap.material.emissiveIntensity = 0.3 + 0.3 * Math.sin(t * 3 + i * 2); b.star.rotation.y += dt * 2; }); laneLights.forEach((m, i) => m.material.emissiveIntensity = Math.sin(t * 4 + i) > 0.3 ? 1 : 0); rampGlow.material.opacity = 0.4 + 0.4 * Math.sin(t * 5); if (msgT > 0) { msgT -= dt; if (msgT <= 0) msg.style.opacity = 0; } },
  update(G, dt, t) {
    G._upd();
    // plunger
    const inLane = balls.find(b => !b.ride && b.x > 4.25 && b.z > 7.6 && Math.abs(b.vz) < 0.5);
    if (inLane && plungeHeld) plunge = Math.min(1, plunge + dt * 2.2);
    else if (plunge > 0) { if (inLane) { inLane.vz = -(21 + plunge * 9); save = Math.max(save, 6); G.fx.sfx('shoot'); if (plunge > 0.95) { add(500, 4.6, 7); G.fx.pop('SKILL SHOT!', 4.6, 1.5, 7, '#ffd23f'); G.fx.sfx('coin'); } } plunge = 0; }
    plungerMesh.position.z = 9.3 + plunge * 0.6;
    const h = dt / SUB; for (let i = 0; i < SUB; i++) step(h);
    // ramp rides
    for (const b of balls) if (b.ride) { b.ride.t += dt / 1.15; const p = rampCurve.at(b.ride.t); b.m.position.copy(p); b.m.position.y += BR; if (b.ride.t >= 1) { b.ride = null; b.x = 2.55; b.z = 3.6; b.vx = -2.2; b.vz = 5; burst(2.55, 0.5, 3.6, 0x21d4c4, 10); } }
    // queued multiball launches
    for (let i = launchQ.length - 1; i >= 0; i--) { launchQ[i] -= dt; if (launchQ[i] <= 0) { launchQ.splice(i, 1); const nb = newBall(-3.25, -4.3); nb.ride = { t: 0.02 }; save = Math.max(save, 4); } }
    // drains
    for (let i = balls.length - 1; i >= 0; i--) { const b = balls[i]; if (!b.ride && b.z > 9.6) { G.scene.remove(b.m); balls.splice(i, 1); burst(b.x, 0.3, 9.2, 0xff4f6a, 8); G.fx.sfx('hurt'); } }
    save = Math.max(0, save - dt);
    if (!balls.length) {
      if (save > 0) { say('Ball saved!'); newBall(4.6, 8.5); save = 0; G.fx.sfx('power'); }
      else { ballsLeft--; if (ballsLeft <= 0) { G.setScore(score, score.toLocaleString()); window.__dbg = { balls: 0, score }; return G.over(score, 'Game over'); } say('Ball ' + (4 - ballsLeft)); G.fx.sfx('lose'); G.fx.shake(0.6); nudges = 3; G._setNudge(); newBall(4.6, 8.5); mult = 1; G.setScore(score, score.toLocaleString() + '  ' + '●'.repeat(ballsLeft)); }
    }
    // stuck ball nudge
    for (const b of balls) { if (b.ride) continue; const sp = Math.hypot(b.vx, b.vz); if (sp < 0.3 && !(b.x > 4.25 && b.z > 7.6)) { b.still += dt; if (b.still > 2.5) { b.vx = rand(-3, 3); b.vz = -6; b.still = 0; } } else b.still = 0; b.m.position.set(b.x, BR, b.z); b.m.rotation.x += b.vz * dt * 3; b.m.rotation.z -= b.vx * dt * 3; }
    // visuals
    flips.forEach((f, i) => { flipMeshes[i].rotation.y = -f.side * f.ang; });
    bumperMeshes.forEach((m, i) => { bumpFlash[i] = Math.max(0, bumpFlash[i] - dt); const k = bumpFlash[i] / 0.18; m.cap.material.emissiveIntensity = 0.3 + k * 1.5; m.grp.scale.setScalar(1 + k * 0.15); m.star.rotation.y += dt * 3; });
    targetMeshes.forEach((m, i) => { const ty = tDown[i] ? -0.3 : 0.35; m.position.y += (ty - m.position.y) * Math.min(1, dt * 12); });
    laneLights.forEach((m, i) => m.material.emissiveIntensity = lit[i] ? 1.4 : 0.05);
    multLights.forEach((m, i) => m.material.emissiveIntensity = i < mult ? 1.3 : 0.05);
    rampGlow.material.opacity = 0.4 + 0.4 * Math.sin(t * 6);
    for (const p of parts) if (p.life > 0) { p.life -= dt; p.v.y -= 14 * dt; p.m.position.addScaledVector(p.v, dt); p.m.rotation.x += dt * 8; if (p.life <= 0 || p.m.position.y < 0) { p.m.visible = false; p.life = 0; } }
    nudgeEl.style.display = G.state === 'play' ? 'block' : 'none';
    { const b = balls[0], sp = b ? Math.hypot(b.vx, b.vz) : 0; if (!b || !b._h) { if (b) b._h = []; } if (b) { b._h.unshift([b.m.position.x, b.m.position.y, b.m.position.z]); b._h.length = 7; } trailM.forEach((m, i) => { const h = b && b._h[i + 1]; m.visible = !!h && sp > 8; if (h) m.position.set(h[0], h[1], h[2]); }); }
    if (msgT > 0) { msgT -= dt; if (msgT <= 0) msg.style.opacity = 0; }
    window.__dbg = { balls: balls.length, left: ballsLeft, score, mult, ramps, plunge: +plunge.toFixed(2), b0: balls[0] ? [+balls[0].x.toFixed(2), +balls[0].z.toFixed(2)] : null };
  },
});
