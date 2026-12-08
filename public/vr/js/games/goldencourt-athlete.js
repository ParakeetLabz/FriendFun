// Golden Court — rounded segmented athletes with procedural, blended animation + 2-bone arm IK onto the ball.
// makeAthlete(T, W, teamIndex, opts) → A. Drive it with A.animate(st, dt): st = sim state (x,z,y,yaw,speed,act,actT,hand,...)
import { TEAMS, C } from './goldencourt-arena.js?v=1';
const PI = Math.PI, clamp = (v, a, b) => v < a ? a : v > b ? b : v, sm = t => t * t * (3 - 2 * t), lerp = (a, b, t) => a + (b - a) * t;
const POSE0 = { by: 0, lean: 0.05, lean2: 0, twist: 0, roll: 0, hdx: 0, hdy: 0, tL: 0.06, tR: 0.06, tLz: 0.05, tRz: 0.05, kL: 0.14, kR: 0.14, fL: 0, fR: 0,
  aL: 0.05, aR: 0.05, aLz: 0.12, aRz: 0.12, eL: 0.3, eR: 0.3, wL: 0.1, wR: 0.1 };
const KEYS = Object.keys(POSE0);
const HIP = 0.98, L1 = 0.3, L2 = 0.32;

function jerseyTex(T, tm, num) {
  const c = document.createElement('canvas'); c.width = c.height = 512; const x = c.getContext('2d');
  x.fillStyle = tm.main; x.fillRect(0, 0, 512, 512);
  // fabric mesh dots
  x.fillStyle = 'rgba(0,0,0,.06)'; for (let i = 0; i < 512; i += 4) for (let j = (i / 4 % 2) * 2; j < 512; j += 4) x.fillRect(j, i, 1.5, 1.5);
  // side panels
  for (const u of [128, 384]) { const g = x.createLinearGradient(u - 40, 0, u + 40, 0); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(0.5, tm.trim); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.globalAlpha = 0.85; x.fillRect(u - 40, 0, 80, 512); x.globalAlpha = 1; }
  x.fillStyle = tm.alt; x.fillRect(0, 0, 512, 22); x.fillStyle = tm.trim; x.fillRect(0, 22, 512, 8);
  x.fillStyle = tm.trim; x.fillRect(0, 488, 512, 24);
  x.textAlign = 'center'; x.textBaseline = 'middle';
  const word = tm.name.split(' ')[1].toUpperCase();
  const draw = (u, front) => {
    if (front) { x.font = '900 40px system-ui,sans-serif'; x.fillStyle = tm.alt; x.strokeStyle = tm.trim; x.lineWidth = 5; x.strokeText(word, u, 100); x.fillText(word, u, 100); }
    x.font = `900 ${front ? 120 : 150}px system-ui,sans-serif`; x.lineWidth = 10; x.strokeStyle = tm.trim; x.fillStyle = tm.alt;
    x.strokeText(num, u, front ? 205 : 190); x.fillText(num, u, front ? 205 : 190);
  };
  draw(256, true); draw(0, false); draw(512, false);
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; return t;
}

export function makeAthlete(T, W, ti, o = {}) {
  const tm = TEAMS[ti], skin = new T.Color(o.skin ?? tm.skin), hair = new T.Color(tm.hair), main = new T.Color(tm.main), alt = new T.Color(tm.alt), trim = new T.Color(tm.trim), white = new T.Color(0xf4f4f4), dark = new T.Color(0x151515);
  const root = new T.Group(), body = new T.Group(); root.add(body); W.scene.add(root);
  const G = (parent, x, y, z) => { const g = new T.Group(); g.position.set(x, y, z); parent.add(g); return g; };
  const hips = G(body, 0, HIP, 0), spine = G(hips, 0, 0.1, 0), chest = G(spine, 0, 0.2, 0), neck = G(chest, 0, 0.24, 0), head = G(neck, 0, 0.08, 0);
  const B = { hips, spine, chest, neck, head };
  for (const [s, n] of [[1, 'L'], [-1, 'R']]) {
    const sh = G(chest, s * 0.2, 0.19, -0.01), ua = G(sh, 0, 0, 0), fa = G(ua, 0, -L1, 0), ha = G(fa, 0, -0.27, 0);
    const th = G(hips, s * 0.1, -0.04, 0), shn = G(th, 0, -0.47, 0), ft = G(shn, 0, -0.45, 0);
    Object.assign(B, { ['sh' + n]: sh, ['ua' + n]: ua, ['fa' + n]: fa, ['ha' + n]: ha, ['th' + n]: th, ['sn' + n]: shn, ['ft' + n]: ft });
  }
  // --- build geometry per bone (merged, vertex-coloured) ---
  const lists = new Map();
  const add = (bone, geo, col) => { geo = geo.index ? geo.toNonIndexed() : geo; geo.deleteAttribute('uv'); const n = geo.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) col.toArray(a, i * 3); geo.setAttribute('color', new T.BufferAttribute(a, 3)); if (!lists.has(bone)) lists.set(bone, []); lists.get(bone).push(geo); };
  const cap = (r, l, ss = 10) => new T.CapsuleGeometry(r, l, 4, ss);
  const sph = (r, w = 14, h = 10) => new T.SphereGeometry(r, w, h);
  const cyl = (r1, r2, h, s = 14) => new T.CylinderGeometry(r1, r2, h, s);
  // shorts
  const sp = [[0.12, -0.2], [0.168, -0.17], [0.172, -0.06], [0.165, 0.03], [0.15, 0.08]].map(([r, y]) => new T.Vector2(r, y));
  add(hips, new T.LatheGeometry(sp, 18).scale(1, 1, 0.72), alt.clone().lerp(main, ti ? 0.0 : 0.15));
  add(hips, cyl(0.152, 0.155, 0.035, 18).scale(1, 1, 0.73).translate(0, 0.07, 0), trim);
  for (const s of [1, -1]) {
    const th = B[s > 0 ? 'thL' : 'thR'], sn = B[s > 0 ? 'snL' : 'snR'], ft = B[s > 0 ? 'ftL' : 'ftR'];
    add(th, cyl(0.098, 0.106, 0.36, 12).translate(0, -0.14, 0), alt.clone().lerp(main, ti ? 0.0 : 0.15));
    add(th, new T.BoxGeometry(0.02, 0.36, 0.05).translate(s * 0.1, -0.14, 0), main);
    add(th, cap(0.064, 0.2).translate(0, -0.36, 0.005), skin); add(th, sph(0.058).translate(0, -0.47, 0.025), skin);
    add(sn, cap(0.054, 0.3).scale(1, 1, 1.1).translate(0, -0.18, -0.008), skin);
    add(sn, cyl(0.058, 0.052, 0.17, 12).translate(0, -0.35, 0), white);
    add(sn, cyl(0.06, 0.06, 0.025, 12).translate(0, -0.27, 0), trim);
    add(ft, new T.RoundedBoxGeometry(0.115, 0.1, 0.29, 3, 0.04).translate(0, -0.02, 0.065), s > 0 ? trim : trim);
    add(ft, new T.BoxGeometry(0.12, 0.035, 0.3).translate(0, -0.075, 0.065), white);
    add(ft, new T.BoxGeometry(0.004, 0.04, 0.16).translate(s * 0.059, -0.02, 0.06), main);
  }
  // torso skin bits
  for (const s of [1, -1]) add(chest, sph(0.066).scale(1, 0.95, 1).translate(s * 0.19, 0.19, -0.01), skin);
  add(neck, cyl(0.05, 0.056, 0.13, 12).translate(0, 0.03, 0), skin);
  // head
  add(head, sph(0.1, 20, 16).scale(0.98, 1.2, 1.08).translate(0, 0.115, 0.005), skin);
  add(head, new T.SphereGeometry(0.108, 18, 10, 0, PI * 2, 0, 1.25).scale(0.97, 1.13, 1.09).translate(0, 0.122, -0.006), hair);
  add(head, sph(0.075, 12, 8).scale(1.05, 0.7, 0.9).translate(0, 0.045, 0.035), skin); // jaw
  for (const s of [1, -1]) { add(head, sph(0.022, 8, 6).scale(0.6, 1, 1).translate(s * 0.098, 0.11, 0), skin);
    add(head, sph(0.012, 8, 6).translate(s * 0.036, 0.128, 0.098), dark); add(head, new T.BoxGeometry(0.036, 0.008, 0.01).translate(s * 0.037, 0.152, 0.1), hair); }
  add(head, new T.ConeGeometry(0.016, 0.04, 6).rotateX(PI / 2).translate(0, 0.1, 0.115), skin);
  add(head, new T.BoxGeometry(0.04, 0.007, 0.01).translate(0, 0.065, 0.105), skin.clone().multiplyScalar(0.7));
  if (ti === 0) add(head, cyl(0.106, 0.106, 0.03, 18).scale(1, 1, 1.1).translate(0, 0.17, -0.002), main);
  // arms
  for (const s of [1, -1]) {
    const n = s > 0 ? 'L' : 'R';
    add(B['ua' + n], cap(0.05, 0.22).translate(0, -0.15, 0), skin);
    if (ti === 1 && s < 0) add(B['ua' + n], cyl(0.054, 0.052, 0.16, 12).translate(0, -0.2, 0), main);
    add(B['fa' + n], cap(0.042, 0.2).translate(0, -0.13, 0), ti === 1 && s < 0 ? main : skin);
    add(B['fa' + n], cyl(0.047, 0.047, 0.06, 12).translate(0, -0.235, 0), ti ? trim : alt);
    add(B['ha' + n], new T.RoundedBoxGeometry(0.035, 0.1, 0.085, 2, 0.015).translate(0, -0.045, 0.005), skin);
    add(B['ha' + n], cap(0.014, 0.04, 6).rotateX(0.5).translate(-s * 0.005, -0.03, 0.048), skin);
  }
  const bodyMat = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0 });
  for (const [bone, geos] of lists) { const m = new T.Mesh(T.mergeGeometries(geos), bodyMat); bone.add(m); }
  // jersey (two lathes so it bends at the spine and chest)
  const jt = jerseyTex(T, tm, String(o.num ?? (ti ? 7 : 23)));
  const jm = new T.MeshStandardMaterial({ map: jt, roughness: 0.78, side: T.DoubleSide });
  const lathe = (pts, v0, v1) => { const g = new T.LatheGeometry(pts.map(([r, y]) => new T.Vector2(r, y)), 24, PI); const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setY(i, v0 + uv.getY(i) * (v1 - v0)); return g.scale(1, 1, 0.62); };
  spine.add(new T.Mesh(lathe([[0.158, -0.13], [0.162, -0.02], [0.163, 0.1], [0.168, 0.205]], 0, 0.42), jm));
  chest.add(new T.Mesh(lathe([[0.168, 0.0], [0.188, 0.1], [0.192, 0.16], [0.17, 0.215], [0.11, 0.245], [0.062, 0.255]], 0.42, 1), jm));
  const blob = W.blob(1.0);
  const bones = ['hips', 'spine', 'chest', 'neck', 'head', 'shL', 'uaL', 'faL', 'haL', 'shR', 'uaR', 'faR', 'haR', 'thL', 'snL', 'ftL', 'thR', 'snR', 'ftR'].map(k => B[k]);

  // --- animation state ---
  const P = { ...POSE0 }, tgt = { ...POSE0 };
  const A = { root, B, team: ti, pose: P, phase: 0, dph: 0, armW: { L: 0, R: 0 }, ballLocal: new T.Vector3(), ballWorld: new T.Vector3(), lastDrib: 0 };
  const v1 = new T.Vector3(), v2 = new T.Vector3(), v3 = new T.Vector3(), q1 = new T.Quaternion(), q2 = new T.Quaternion(), m1 = new T.Matrix4(), S = new T.Vector3(), E = new T.Vector3();

  function ik(n, target, pole, w) {
    if (w <= 0.001) return;
    const ua = B['ua' + n], fa = B['fa' + n];
    ua.getWorldPosition(S);
    v1.copy(target).sub(S); const dist = clamp(v1.length(), 0.08, (L1 + L2) * 0.999); v1.normalize();
    const a = Math.acos(clamp((L1 * L1 + dist * dist - L2 * L2) / (2 * L1 * dist), -1, 1));
    v2.copy(pole).sub(S); v2.addScaledVector(v1, -v2.dot(v1)); if (v2.lengthSq() < 1e-6) v2.set(0, -1, 0); v2.normalize();
    const ud = v3.copy(v1).multiplyScalar(Math.cos(a)).addScaledVector(v2, Math.sin(a)).normalize();
    // basis: Y = -ud, Z = -(pole ⟂ ud), X = Y × Z
    const Y = new T.Vector3().copy(ud).negate(), Z = new T.Vector3().copy(v2).addScaledVector(ud, -v2.dot(ud)).normalize().negate(), X = new T.Vector3().crossVectors(Y, Z);
    m1.makeBasis(X, Y, Z); q1.setFromRotationMatrix(m1);
    ua.parent.getWorldQuaternion(q2); q2.invert().multiply(q1);
    ua.quaternion.slerp(q2, w);
    const inner = Math.acos(clamp((L1 * L1 + L2 * L2 - dist * dist) / (2 * L1 * L2), -1, 1));
    fa.rotation.x = lerp(fa.rotation.x, -(PI - inner), w); fa.rotation.y = lerp(fa.rotation.y, 0, w); fa.rotation.z = lerp(fa.rotation.z, 0, w);
    B['ha' + n].rotation.x = lerp(B['ha' + n].rotation.x, 0.15, w);
    ua.updateMatrixWorld(true);
  }
  const toWorld = (x, y, z, out) => out.set(x, y, z).applyMatrix4(root.matrixWorld);

  // pose builders --------------------------------------------------------------
  function idle(t, p, st) { const br = Math.sin(t * 2.2) * 0.012; Object.assign(p, POSE0); p.by = -0.02 + br; p.lean = 0.08 + br; p.kL = p.kR = 0.2; p.tL = p.tR = 0.1; p.fL = p.fR = 0; }
  function run(p, ph, amp, spd) {
    const sL = Math.sin(ph), sR = Math.sin(ph + PI), cL = Math.cos(ph), cR = Math.cos(ph + PI);
    p.tL = 0.1 + sL * amp; p.tR = 0.1 + sR * amp; p.kL = 0.3 + amp * 1.5 * Math.max(0, cL) + 0.1; p.kR = 0.3 + amp * 1.5 * Math.max(0, cR) + 0.1;
    p.fL = Math.max(0, -cL) * 0.4 * amp; p.fR = Math.max(0, -cR) * 0.4 * amp;
    p.aL = -sL * amp * 1.1; p.aR = -sR * amp * 1.1; p.eL = p.eR = 1.25; p.aLz = p.aRz = 0.14;
    p.by = -0.03 - amp * 0.05 + Math.abs(Math.cos(ph)) * 0.06 * amp; p.lean = 0.1 + spd * 0.035; p.twist = sL * 0.16 * amp; p.tLz = p.tRz = 0.03;
  }
  function defense(p, ph, lat, fwd) {
    p.by = -0.2; p.lean = 0.38; p.lean2 = 0.05; p.kL = p.kR = 0.85; p.tL = p.tR = 0.48; p.tLz = p.tRz = 0.26;
    p.aL = p.aR = 0.55; p.aLz = p.aRz = 1.05; p.eL = p.eR = 0.55; p.wL = p.wR = -0.3; p.fL = p.fR = 0; p.hdx = -0.25;
    if (Math.abs(lat) > 0.3) { const s = Math.sin(ph) * clamp(Math.abs(lat) / 4, 0, 1); p.tLz += s * 0.16; p.tRz -= s * 0.16; p.by += Math.abs(Math.cos(ph)) * 0.025; }
    if (Math.abs(fwd) > 0.5) { const s = Math.sin(ph) * 0.3; p.tL += s; p.tR -= s; }
  }

  A.animate = (st, dt, t) => {
    root.position.set(st.x, st.y || 0, st.z); root.rotation.y = st.yaw;
    const spd = st.speed || 0, act = st.act || 'idle', at = st.actT || 0, s = st.hand || -1; // hand: +1 left, -1 right (dribble/ball hand)
    A.dph = spd / (1.75 + spd * 0.13) * PI * 2; A.phase += A.dph * dt;
    const ph = A.phase, p = tgt;
    let ballMode = st.hasBall ? 'hold' : 'none', rate = 14, wantL = 0, wantR = 0;
    const BL = A.ballLocal, R = C.BALL_R; if (st.hasBall) BL.set(-0.03, 1.1, 0.3);
    idle(t, p, st);
    if (st.def && act === 'idle') defense(p, ph, st.latV || 0, st.fwdV || 0);
    else if (spd > 0.4 && (act === 'idle' || act === 'cross')) run(p, ph, clamp(spd / 6.5, 0.18, 0.75), spd);
    if (st.hasBall && act === 'idle' && st.dribble) ballMode = 'drib';
    switch (act) {
      case 'cross': { const u = clamp(at / 0.36, 0, 1), k = sm(u); p.by -= 0.12; p.lean += 0.22; p.twist += -s * 0.35 * Math.sin(PI * u); p.kL += 0.3; p.kR += 0.3; p.tLz += 0.12; p.tRz += 0.12;
        BL.set(s * 0.33 * (1 - 2 * k), R + (0.8 - R) * Math.abs(Math.cos(PI * u)), 0.36); ballMode = 'cross'; break; }
      case 'shoot': case 'fake': {
        const rel = st.relT ?? -1, air = (st.y || 0) > 0.02, g = clamp(at / 0.16, 0, 1);
        const sh = -1; // right-handed shooters
        if (act === 'fake') { const u = clamp(at / 0.5, 0, 1), up = Math.sin(PI * u); p.by = -0.1 * (1 - up) - 0.04; p.kL = p.kR = 0.5 - up * 0.25; p.tL = p.tR = 0.3 - up * 0.15; p.lean = 0.15; BL.set(sh * 0.04, lerp(1.1, 1.75, up), 0.26 - up * 0.08); ballMode = 'two'; break; }
        if (rel < 0) {
          if (!air && at < 0.18) { p.by = -0.16 * g; p.kL = p.kR = 0.75 * g + 0.2; p.tL = p.tR = 0.45 * g + 0.1; p.lean = 0.2; BL.set(sh * 0.03, 1.12 - 0.12 * g, 0.28); }
          else { const u = clamp((at - 0.16) / 0.3, 0, 1), k = sm(u); p.by = 0; p.kL = 0.35 + 0.2 * k; p.kR = 0.2 + 0.3 * k; p.tL = 0.15 + 0.15 * k; p.tR = 0.05 + 0.25 * k; p.fL = p.fR = 0.5; p.lean = 0.02;
            BL.set(lerp(sh * 0.03, sh * 0.09, k), lerp(1.12, 2.02, k), lerp(0.28, 0.1, k)); }
          ballMode = 'shot';
        } else { // follow-through: arm up, wrist flicked
          const ff = clamp(rel / 0.12, 0, 1); p.aR = lerp(2.2, 2.75, ff); p.aRz = -0.05; p.eR = lerp(1.6, 0.08, ff); p.wR = lerp(0, 1.25, ff);
          p.aL = 2.2; p.aLz = 0.45; p.eL = 0.5; p.wL = 0.4; p.kL = air ? 0.35 : 0.3; p.kR = air ? 0.45 : 0.3; p.tL = p.tR = air ? 0.2 : 0.15; p.fL = p.fR = air ? 0.5 : 0; p.lean = 0; p.hdx = -0.2;
        }
        break; }
      case 'layup': { const rel = st.relT ?? -1, u = clamp(at / 0.42, 0, 1);
        p.tR = lerp(0.3, 1.45, sm(u)); p.kR = lerp(0.5, 1.7, sm(u)); p.tL = lerp(0.2, -0.15, u); p.kL = 0.25; p.fL = 0.6; p.lean = 0.05; p.twist = 0.1;
        if (rel < 0) { BL.set(lerp(-0.12, -0.16, u), lerp(1.15, 2.42, sm(u)), lerp(0.25, 0.36, u)); ballMode = 'one'; }
        else { p.aR = 2.85; p.aRz = -0.15; p.eR = 0.1; p.wR = 0.9; p.aL = 1.2; p.aLz = 0.5; p.eL = 0.8; }
        break; }
      case 'dunk': { const sub = st.sub || 'gather', u = st.subT || 0;
        if (sub === 'gather') { const g = clamp(u / 0.2, 0, 1); p.by = -0.2 * g; p.kL = p.kR = 0.9 * g + 0.2; p.tL = p.tR = 0.6 * g + 0.1; p.lean = 0.35; BL.set(0, 1.1, 0.3); ballMode = 'two'; }
        else if (sub === 'air') { const k = clamp(u / 0.35, 0, 1); p.kL = 1.1; p.kR = 0.5; p.tL = 0.9; p.tR = 0.1; p.fL = p.fR = 0.7; p.lean = -0.1 * k; p.lean2 = -0.15 * k; BL.set(0, lerp(1.3, 2.2, k), lerp(0.25, -0.12, k)); ballMode = 'two'; }
        else if (sub === 'slam') { const k = clamp(u / 0.1, 0, 1); p.lean = 0.25; p.lean2 = 0.2; p.kL = 0.8; p.kR = 0.5; p.tL = 0.5; p.tR = 0.2; BL.set(0, lerp(2.2, 1.95, k), lerp(-0.12, 0.55, k)); ballMode = 'two'; }
        else { // hang / fall: hands to the rim front
          p.lean = -0.05; p.kL = 0.5; p.kR = 0.35; p.tL = 0.4; p.tR = 0.25; p.fL = p.fR = 0.6; p.hdx = 0.2; ballMode = 'none';
          if (sub === 'hang') { wantL = wantR = 1; } }
        break; }
      case 'block': { const u = clamp(at / 0.25, 0, 1); p.aL = p.aR = lerp(0.6, 3.0, u); p.aLz = p.aRz = 0.2; p.eL = p.eR = 0.12; p.kL = p.kR = 0.35; p.tL = p.tR = 0.2; p.fL = p.fR = 0.6; p.lean = -0.05; p.hdx = -0.3; break; }
      case 'steal': { const u = clamp(at / 0.45, 0, 1), k = Math.sin(PI * u); p.lean = 0.25 + 0.4 * k; p.by = -0.18 * k; p.tL = 0.6 * k + 0.1; p.kL = 0.7 * k + 0.2; p.tR = -0.25 * k; p.kR = 0.3; p.aR = 1.3 * k + 0.3; p.aRz = -0.15; p.eR = 0.15; p.aL = 0.4; p.aLz = 0.6; break; }
      case 'pick': { const u = clamp(at / 0.42, 0, 1), k = Math.sin(PI * clamp(u * 1.2, 0, 1)); p.by = -0.32 * k; p.lean = 0.55 * k + 0.08; p.kL = p.kR = 1.0 * k + 0.2; p.tL = p.tR = 0.7 * k + 0.1; p.tLz = p.tRz = 0.15;
        if (u < 0.5 && st.pickPos) { ballMode = 'pick'; } else { BL.set(-0.03, 1.12, 0.28); ballMode = 'two'; } break; }
      case 'cele': { const k = st.celeType || 0, b = Math.abs(Math.sin(at * 7));
        if (k === 0) { p.aL = p.aR = 2.6; p.aLz = p.aRz = 0.75; p.eL = p.eR = 1.5 + Math.sin(at * 10) * 0.2; p.by = b * 0.05; p.hdx = -0.3; }
        else if (k === 1) { p.aR = 2.9; p.aRz = -0.2; p.eR = 0.3 + 0.4 * b; p.aL = 0.4; p.eL = 1.6; p.by = -0.05; p.lean = -0.1; p.hdx = -0.4; }
        else { p.aL = p.aR = 1.0; p.aLz = p.aRz = 0.3; p.eL = p.eR = 2.0; p.lean2 = -0.15 + b * 0.1; p.by = b * 0.03; } break; }
      case 'sad': { p.lean = 0.35; p.hdx = 0.5; p.aL = p.aR = 0.1; p.eL = p.eR = 0.2; break; }
      case 'hold': { BL.set(-0.03, 1.1, 0.3); ballMode = 'two'; p.by = -0.08; p.kL = p.kR = 0.45; p.tL = p.tR = 0.28; p.lean = 0.2; break; }
      case 'stumble': { const k = Math.sin(PI * clamp(at / 0.5, 0, 1)); p.lean = 0.5 * k; p.by = -0.12 * k; p.aL = 0.9 * k; p.aR = 0.6 * k; p.aLz = p.aRz = 0.7; break; }
    }
    // dribble (ball path tied to dribble phase)
    if (ballMode === 'drib') {
      const f = 1.9 + spd * 0.13; st.dp = ((st.dp || 0) + f * dt) % 1; const u = st.dp;
      const fwd = 0.3 + spd * 0.07, hTop = 0.92 - (st.def ? 0 : 0) - (spd > 4 ? 0.04 : 0);
      BL.set(s * 0.3, R + (hTop - R) * Math.pow(Math.abs(Math.cos(PI * u)), 0.85), fwd + (0.5 - Math.abs(u - 0.5)) * 0.12);
      if (A.lastDrib < 0.5 && u >= 0.5) st.onBounce && st.onBounce(); A.lastDrib = u;
      // off-arm guard
      if (s < 0) { p.aL = 0.75; p.aLz = 0.45; p.eL = 1.2; } else { p.aR = 0.75; p.aRz = 0.45; p.eR = 1.2; }
      p.lean += 0.12; p.by -= 0.05; p.kL += 0.15; p.kR += 0.15;
    }
    // blend pose
    const k = 1 - Math.exp(-dt * rate);
    for (const key of KEYS) P[key] += (p[key] - P[key]) * k;
    // apply FK
    body.position.y = P.by; spine.rotation.set(P.lean, P.twist, P.roll); chest.rotation.set(P.lean2, P.twist * 0.5, 0); head.rotation.set(P.hdx - P.lean * 0.6, P.hdy, 0);
    B.thL.rotation.set(-P.tL, 0, P.tLz); B.thR.rotation.set(-P.tR, 0, -P.tRz); B.snL.rotation.x = P.kL; B.snR.rotation.x = P.kR;
    B.ftL.rotation.x = P.tL - P.kL + P.fL * 0.6; B.ftR.rotation.x = P.tR - P.kR + P.fR * 0.6;
    B.uaL.rotation.set(-P.aL, 0, P.aLz); B.uaR.rotation.set(-P.aR, 0, -P.aRz); B.faL.rotation.set(-P.eL, 0, 0); B.faR.rotation.set(-P.eR, 0, 0); B.haL.rotation.set(-P.wL, 0, 0); B.haR.rotation.set(-P.wR, 0, 0);
    root.updateMatrixWorld(true);
    // ball world position + hand IK
    const bw = A.ballWorld;
    if (ballMode === 'pick') bw.copy(st.pickPos);
    else if (ballMode !== 'none') toWorld(BL.x, BL.y + (ballMode === 'drib' || ballMode === 'cross' ? -(st.y || 0) * 0 : 0), BL.z, bw);
    if (ballMode === 'drib' || ballMode === 'cross') { bw.y = BL.y; }
    st.ballPos = ballMode === 'none' ? null : bw;
    let tl = null, tr = null, wl = 0, wr = 0, poleL = toWorld(0.7, 0.6, -0.6, new T.Vector3()), poleR = toWorld(-0.7, 0.6, -0.6, new T.Vector3());
    if (ballMode === 'drib') { const u = st.dp, w = clamp((Math.cos(2 * PI * u) + 0.25) / 1.25, 0, 1); const top = v1.copy(bw); top.y += R + 0.015; const rest = toWorld(s * 0.3, 0.97, 0.3 + spd * 0.06, new T.Vector3());
      const tg = rest.lerp(top, w); if (s > 0) { tl = tg; wl = 1; } else { tr = tg; wr = 1; } }
    else if (ballMode === 'cross') { const u = clamp(at / 0.36, 0, 1); const top = new T.Vector3().copy(bw); top.y += R + 0.01;
      const first = s > 0 ? 'L' : 'R'; const wF = clamp(1 - u * 2.6, 0, 1), wS = clamp((u - 0.62) * 2.6, 0, 1);
      if (first === 'L') { tl = top.clone(); wl = wF; tr = top.clone(); wr = wS; } else { tr = top.clone(); wr = wF; tl = top.clone(); wl = wS; } }
    else if (ballMode === 'two' || ballMode === 'hold' || ballMode === 'pick') { const sideV = toWorld(1, 0, 0, new T.Vector3()).sub(root.position).normalize();
      tl = bw.clone().addScaledVector(sideV, R + 0.012); tr = bw.clone().addScaledVector(sideV, -R - 0.012); wl = wr = 1; }
    else if (ballMode === 'shot') { const fwdV = toWorld(0, 0, 1, new T.Vector3()).sub(root.position).normalize(), sideV = toWorld(1, 0, 0, new T.Vector3()).sub(root.position).normalize();
      tr = bw.clone().addScaledVector(fwdV, -R - 0.02); tr.y -= 0.05; tl = bw.clone().addScaledVector(sideV, R + 0.015); wl = wr = 1; poleR = toWorld(-0.25, -0.4, 0.9, new T.Vector3()); }
    else if (ballMode === 'one') { tr = bw.clone(); tr.y -= R + 0.01; wr = 1; poleR = toWorld(-0.5, -0.3, 0.6, new T.Vector3()); }
    if (wantL && st.rimL) { tl = st.rimL; wl = 1; poleL = toWorld(0.5, 0, -1, new T.Vector3()); }
    if (wantR && st.rimR) { tr = st.rimR; wr = 1; poleR = toWorld(-0.5, 0, -1, new T.Vector3()); }
    const kk = 1 - Math.exp(-dt * 22);
    A.armW.L += ((tl ? wl : 0) - A.armW.L) * kk; A.armW.R += ((tr ? wr : 0) - A.armW.R) * kk;
    if (tl) A._tl = (A._tl || new T.Vector3()).copy(tl); if (tr) A._tr = (A._tr || new T.Vector3()).copy(tr);
    if (A._tl) ik('L', A._tl, poleL, A.armW.L); if (A._tr) ik('R', A._tr, poleR, A.armW.R);
    // blob shadow
    blob.position.set(st.x, 0.006, st.z); const hh = st.y || 0; blob.scale.setScalar(1.05 + hh * 0.6); blob.material.opacity = 1 / (1 + hh * 1.5);
  };
  A.snapshot = () => { const a = new Float32Array(5 + bones.length * 4); a[0] = root.position.x; a[1] = root.position.y; a[2] = root.position.z; a[3] = root.rotation.y; a[4] = body.position.y;
    bones.forEach((b, i) => b.quaternion.toArray(a, 5 + i * 4)); return a; };
  A.applySnap = (a) => { root.position.set(a[0], a[1], a[2]); root.rotation.y = a[3]; body.position.y = a[4]; bones.forEach((b, i) => b.quaternion.fromArray(a, 5 + i * 4));
    blob.position.set(a[0], 0.006, a[2]); blob.scale.setScalar(1.05 + a[1] * 0.6); blob.material.opacity = 1 / (1 + a[1] * 1.5); };
  A.handWorld = (n, out) => B['ha' + n].localToWorld(out.set(0, -0.05, 0));
  A.setVisible = v => { root.visible = v; blob.visible = v; };
  return A;
}
