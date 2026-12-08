// Lumen Path — the hero: a little paper-lantern spirit with a physics cloth cape.
// makeHero(T, scene, q) -> { root, light, update(dt, h, ctx), event(name, h), reset(h) }
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const lerp = (a, b, k) => a + (b - a) * k;
const damp = (a, b, l, dt) => a + (b - a) * (1 - Math.exp(-l * dt));

function paperTex(T, hq) {
  const S = hq ? 256 : 128, c = document.createElement('canvas'); c.width = S * 2; c.height = S; const g = c.getContext('2d');
  // warm glowing paper: bright centre band, darker at poles, vertical ribs, fibres
  const gr = g.createLinearGradient(0, 0, 0, S); gr.addColorStop(0, '#8a3d12'); gr.addColorStop(0.18, '#ff9d3f'); gr.addColorStop(0.5, '#ffe2a6'); gr.addColorStop(0.82, '#ff9d3f'); gr.addColorStop(1, '#7a3410');
  g.fillStyle = gr; g.fillRect(0, 0, S * 2, S);
  for (let i = 0; i < 900; i++) { g.strokeStyle = `rgba(${Math.random() < 0.5 ? '255,250,230' : '160,70,20'},${Math.random() * 0.08})`; g.lineWidth = Math.random() * 1.5; const x = Math.random() * S * 2, y = Math.random() * S; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (Math.random() - 0.5) * 30, y + (Math.random() - 0.5) * 8); g.stroke(); }
  for (let k = 0; k < 12; k++) { const x = (k + 0.5) / 12 * S * 2; const rg = g.createLinearGradient(x - 6, 0, x + 6, 0); rg.addColorStop(0, 'rgba(90,30,5,0)'); rg.addColorStop(0.5, 'rgba(90,30,5,0.55)'); rg.addColorStop(1, 'rgba(90,30,5,0)'); g.fillStyle = rg; g.fillRect(x - 6, 0, 12, S); }
  // painted swirl motif on the back side
  g.strokeStyle = 'rgba(200,80,30,0.35)'; g.lineWidth = 3; g.beginPath(); for (let a = 0; a < 12; a += 0.1) { const r = a * 3; g.lineTo(S * 1.5 + Math.cos(a) * r, S / 2 + Math.sin(a) * r * 0.8); } g.stroke();
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.wrapS = T.RepeatWrapping; t.anisotropy = 4; return t;
}
function capeTex(T) {
  const c = document.createElement('canvas'); c.width = 128; c.height = 128; const g = c.getContext('2d');
  const gr = g.createLinearGradient(0, 0, 0, 128); gr.addColorStop(0, '#1d5662'); gr.addColorStop(1, '#2f8e8a'); g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  for (let y = 0; y < 128; y += 2) { g.fillStyle = `rgba(255,255,255,${0.03 + 0.03 * Math.sin(y)})`; g.fillRect(0, y, 128, 1); }
  for (let x = 0; x < 128; x += 2) { g.fillStyle = 'rgba(0,0,0,0.05)'; g.fillRect(x, 0, 1, 128); }
  g.fillStyle = '#e8b64a'; g.fillRect(0, 112, 128, 6); g.fillStyle = '#ffd77a'; for (let x = 4; x < 128; x += 16) { g.beginPath(); g.moveTo(x, 118); g.lineTo(x + 8, 128); g.lineTo(x + 16, 118); g.fill(); }
  g.fillStyle = 'rgba(255,215,120,0.5)'; for (let i = 0; i < 6; i++) { const x = 14 + i * 20, y = 60 + (i % 2) * 18; g.beginPath(); g.arc(x, y, 3, 0, 7); g.fill(); }
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; return t;
}

export function makeHero(T, scene, q) {
  const hq = q >= 2;
  const root = new T.Group(); scene.add(root);
  const body = new T.Group(); root.add(body); // squash pivot at feet
  const spin = new T.Group(); body.add(spin); // facing rotation
  // --- lantern body (lathe with ribs) ---
  const prof = []; const N = 14;
  for (let i = 0; i <= N; i++) { const t = i / N, y = t * 0.6; const r = 0.07 + 0.3 * Math.pow(Math.sin(Math.PI * t), 0.75); prof.push(new T.Vector2(r, y)); }
  const lg = new T.LatheGeometry(prof, hq ? 48 : 28);
  { const p = lg.attributes.position, v = new T.Vector3(); for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const a = Math.atan2(v.z, v.x); const k = 1 - 0.035 * Math.pow(Math.abs(Math.cos(a * 6)), 6); p.setXYZ(i, v.x * k, v.y, v.z * k); } lg.computeVertexNormals(); }
  const ptex = paperTex(T, hq);
  const paper = new T.MeshStandardMaterial({ map: ptex, emissiveMap: ptex, emissive: 0xffffff, emissiveIntensity: 0.9, roughness: 0.75, metalness: 0 });
  const lantern = new T.Mesh(lg, paper); lantern.position.y = 0.17; lantern.castShadow = true; spin.add(lantern);
  const wood = new T.MeshStandardMaterial({ color: 0x3a1e12, roughness: 0.35, metalness: 0.1 });
  const gold = new T.MeshStandardMaterial({ color: 0xd9a441, roughness: 0.3, metalness: 0.85 });
  const capT = new T.Mesh(new T.CylinderGeometry(0.12, 0.15, 0.06, 20), wood); capT.position.y = 0.78; spin.add(capT);
  const capB = new T.Mesh(new T.CylinderGeometry(0.14, 0.1, 0.06, 20), wood); capB.position.y = 0.16; spin.add(capB);
  const ring = new T.Mesh(new T.TorusGeometry(0.135, 0.012, 6, 24), gold); ring.rotation.x = Math.PI / 2; ring.position.y = 0.81; spin.add(ring);
  // sprout tuft on top (secondary motion)
  const tuft = new T.Group(); tuft.position.y = 0.82; spin.add(tuft);
  const leafG = new T.SphereGeometry(0.07, 10, 6); leafG.scale(0.55, 1.4, 0.25); leafG.translate(0, 0.09, 0);
  const leafM = new T.MeshStandardMaterial({ color: 0x7fd36a, roughness: 0.6, emissive: 0x2a5a10, emissiveIntensity: 0.4 });
  const leaf1 = new T.Mesh(leafG, leafM); leaf1.rotation.z = 0.5; tuft.add(leaf1); const leaf2 = new T.Mesh(leafG, leafM); leaf2.rotation.z = -0.6; leaf2.scale.setScalar(0.8); tuft.add(leaf2);
  // eyes
  const face = new T.Group(); spin.add(face);
  const eyeM = new T.MeshStandardMaterial({ color: 0x1a0d08, roughness: 0.15, metalness: 0 });
  const hiM = new T.MeshBasicMaterial({ color: 0xffffff });
  const eyes = [];
  for (const sx of [-1, 1]) {
    const e = new T.Group(); e.position.set(sx * 0.115, 0.5, 0.33); e.rotation.y = sx * 0.3; face.add(e);
    const ball = new T.Mesh(new T.SphereGeometry(0.075, 16, 12), eyeM); ball.scale.set(0.85, 1.15, 0.45); e.add(ball);
    const h1 = new T.Mesh(new T.SphereGeometry(0.022, 8, 6), hiM); h1.position.set(0.022, 0.035, 0.03); e.add(h1);
    const h2 = new T.Mesh(new T.SphereGeometry(0.011, 6, 4), hiM); h2.position.set(-0.02, -0.03, 0.03); e.add(h2);
    eyes.push(e);
  }
  const blushM = new T.MeshBasicMaterial({ color: 0xff5a6a, transparent: true, opacity: 0.45, depthWrite: false });
  for (const sx of [-1, 1]) { const b = new T.Mesh(new T.CircleGeometry(0.045, 14), blushM); b.position.set(sx * 0.2, 0.4, 0.3); b.rotation.y = sx * 0.55; b.scale.y = 0.6; face.add(b); }
  const mouth = new T.Mesh(new T.TorusGeometry(0.03, 0.009, 5, 12, Math.PI), eyeM); mouth.position.set(0, 0.41, 0.345); mouth.rotation.z = Math.PI; face.add(mouth);
  // feet
  const footG = new T.SphereGeometry(0.075, 12, 8); footG.scale(1.2, 0.7, 1);
  const feet = [-1, 1].map(sx => { const f = new T.Mesh(footG, wood); f.position.set(sx * 0.11, 0.05, 0); f.castShadow = true; body.add(f); return f; });
  // tassel (pendulum)
  const tas = new T.Group(); tas.position.y = 0.13; spin.add(tas);
  const cord = new T.Mesh(new T.CylinderGeometry(0.008, 0.008, 0.1, 4), gold); cord.position.y = -0.05; tas.add(cord);
  const bead = new T.Mesh(new T.SphereGeometry(0.03, 10, 8), new T.MeshStandardMaterial({ color: 0xff4f6a, roughness: 0.3, emissive: 0x501018 })); bead.position.y = -0.11; tas.add(bead);
  // light
  const light = new T.PointLight(0xffb060, hq ? 22 : 16, 11, 1.6); light.position.set(0, 0.5, 0.6); root.add(light);
  // glow sprite (soft halo)
  const hc = document.createElement('canvas'); hc.width = hc.height = 64; { const g = hc.getContext('2d'), rg = g.createRadialGradient(32, 32, 0, 32, 32, 32); rg.addColorStop(0, 'rgba(255,220,150,0.9)'); rg.addColorStop(0.35, 'rgba(255,160,70,0.35)'); rg.addColorStop(1, 'rgba(255,120,40,0)'); g.fillStyle = rg; g.fillRect(0, 0, 64, 64); }
  const haloT = new T.CanvasTexture(hc); haloT.colorSpace = T.SRGBColorSpace;
  const halo = new T.Sprite(new T.SpriteMaterial({ map: haloT, blending: T.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.55 })); halo.scale.set(2.4, 2.4, 1); halo.position.set(0, 0.48, -0.1); root.add(halo);
  // --- cloth cape (verlet) in world space ---
  const CW = 6, CHn = 9, capeL = 0.62;
  const cg = new T.PlaneGeometry(1, 1, CW - 1, CHn - 1);
  const cape = new T.Mesh(cg, new T.MeshStandardMaterial({ map: capeTex(T), side: T.DoubleSide, roughness: 0.85, metalness: 0, emissive: 0x0b2a2e, emissiveIntensity: 0.4 }));
  cape.castShadow = true; cape.frustumCulled = false; scene.add(cape);
  const NP = CW * CHn, px = new Float32Array(NP * 3), pp = new Float32Array(NP * 3);
  const anchor = new T.Vector3(), tmp = new T.Vector3();
  function anchorPos(i, out, st) { // anchors arc around the back of the neck
    const u = i / (CW - 1) - 0.5; const spread = st.glide ? 1.75 : 1;
    out.set(st.x + u * 0.36 * spread, st.y + 0.74 * st.sq, -0.12 - Math.cos(u * Math.PI) * 0.12 * (st.glide ? 0.4 : 1)); return out; }
  function capeReset(x, y) { for (let r = 0; r < CHn; r++) for (let c = 0; c < CW; c++) { const i = (r * CW + c) * 3; px[i] = pp[i] = x + (c / (CW - 1) - 0.5) * 0.36; px[i + 1] = pp[i + 1] = y + 0.74 - r * capeL / (CHn - 1); px[i + 2] = pp[i + 2] = -0.22; } }
  capeReset(0, 0);
  const rest = capeL / (CHn - 1), restW = 0.36 / (CW - 1);
  function capeStep(dt, st) {
    const g = st.glide ? -1.2 : -9.5, drag = st.glide ? 0.9 : 0.965;
    const wx = st.wind * 3 - st.vx * (st.glide ? 0.4 : 0.15), wy = st.glide ? 9 + Math.max(0, -st.vy) * 0.8 : 0;
    for (let r = 0; r < CHn; r++) for (let c = 0; c < CW; c++) { const i = (r * CW + c) * 3;
      if (r === 0) { anchorPos(c, anchor, st); px[i] = pp[i] = anchor.x; px[i + 1] = pp[i + 1] = anchor.y; px[i + 2] = pp[i + 2] = anchor.z; continue; }
      const x = px[i], y = px[i + 1], z = px[i + 2];
      const flutter = Math.sin(st.t * 9 + r * 0.9 + c * 0.7) * (0.6 + Math.abs(st.vx) * 0.12) * (r / CHn);
      px[i] += (x - pp[i]) * drag + (wx + flutter * 0.6) * dt * dt * 6; px[i + 1] += (y - pp[i + 1]) * drag + (g + wy * (r / CHn)) * dt * dt; px[i + 2] += (z - pp[i + 2]) * drag + flutter * dt * dt * 4;
      pp[i] = x; pp[i + 1] = y; pp[i + 2] = z;
    }
    for (let it = 0; it < 4; it++) {
      for (let r = 0; r < CHn; r++) for (let c = 0; c < CW; c++) {
        if (r > 0) cons((r * CW + c) * 3, ((r - 1) * CW + c) * 3, rest, r - 1 === 0);
        if (c > 0) cons((r * CW + c) * 3, (r * CW + c - 1) * 3, restW * (st.glide ? 1.7 : 1) * (1 + r * 0.06), false);
      }
      // keep the cape behind/around the lantern ball
      const bx = st.x, by = st.y + 0.47 * st.sq, R = 0.4;
      for (let k = CW * 3; k < NP * 3; k += 3) { const dx = px[k] - bx, dy = px[k + 1] - by, dz = px[k + 2]; const d = Math.hypot(dx, dy, dz); if (d < R && d > 1e-4) { const s = R / d; px[k] = bx + dx * s; px[k + 1] = by + dy * s; px[k + 2] = dz * s; }
        if (px[k + 2] > -0.05) px[k + 2] = -0.05; if (px[k + 1] < st.floor + 0.02) px[k + 1] = st.floor + 0.02; }
    }
    const pa = cg.attributes.position; for (let k = 0; k < NP; k++) pa.setXYZ(k, px[k * 3], px[k * 3 + 1], px[k * 3 + 2]); pa.needsUpdate = true; cg.computeVertexNormals();
  }
  function cons(a, b, len, pinB) { const dx = px[a] - px[b], dy = px[a + 1] - px[b + 1], dz = px[a + 2] - px[b + 2], d = Math.hypot(dx, dy, dz) || 1e-6, diff = (d - len) / d;
    if (pinB) { px[a] -= dx * diff; px[a + 1] -= dy * diff; px[a + 2] -= dz * diff; } else { const h = diff * 0.5; px[a] -= dx * h; px[a + 1] -= dy * h; px[a + 2] -= dz * h; px[b] += dx * h; px[b + 1] += dy * h; px[b + 2] += dz * h; } }
  // --- dash afterimages ---
  const ghostM = new T.MeshBasicMaterial({ color: 0xffc070, transparent: true, opacity: 0.4, blending: T.AdditiveBlending, depthWrite: false });
  const ghostG = new T.SphereGeometry(0.33, 14, 10); ghostG.scale(1, 0.95, 0.6);
  const ghosts = Array.from({ length: 7 }, () => { const m = new T.Mesh(ghostG, ghostM.clone()); m.visible = false; scene.add(m); return { m, life: 0 }; }); let gi = 0, gAcc = 0;

  const A = { sq: 1, sqV: 0, sx: 1, yaw: 0.5, lean: 0, run: 0, blinkT: 2, blink: 0, look: 0, lookT: 3, lookTarget: 0, fidT: 6, fid: 0, fidKind: 0, tas: 0, tasV: 0, tuft: 0, tuftV: 0, prevVx: 0, hop: 0, deadK: 0, eyeOpen: 1, t: 0, glideK: 0, wallK: 0, hangK: 0, winK: 0, stepAcc: 0 };
  const api = { root, light, cape, steps: 0 };
  api.reset = h => { capeReset(h.x, h.y); A.sq = 1; A.sqV = 0; A.deadK = 0; };
  api.event = (e, h) => {
    if (e === 'jump' || e === 'walljump' || e === 'bounce') { A.sq = 0.78; A.sqV = 9; }
    if (e === 'land') { const k = clamp(h.fallV / 18, 0.15, 0.6); A.sq = 1 - k * 0.55; A.sqV = -2; }
    if (e === 'dash') { A.sx = 1.35; }
    if (e === 'grab') { A.sq = 1.15; A.sqV = -3; }
    if (e === 'climb') { A.sq = 0.8; A.sqV = 6; }
  };
  api.update = (dt, h, cx) => {
    A.t += dt; const t = A.t;
    const dead = h.dead > 0; A.deadK = damp(A.deadK, dead ? 1 : 0, dead ? 10 : 30, dt);
    root.position.set(h.x, h.y, 0);
    const speed = Math.abs(h.vx), running = h.ground && speed > 0.6 && h.dash <= 0;
    // squash spring
    let sqT = 1;
    if (h.ground && !running) sqT = 1 + Math.sin(t * 2.2) * 0.018; // breathing
    if (running) sqT = 1 - 0.05 * Math.abs(Math.sin(A.run * Math.PI * 2));
    if (!h.ground && h.vy > 2) sqT = 1.1; else if (!h.ground && h.vy < -6) sqT = 1.06;
    if (h.glide) sqT = 0.94; if (h.ledge) sqT = 1.08;
    A.sqV += (sqT - A.sq) * 260 * dt; A.sqV *= Math.exp(-14 * dt); A.sq += A.sqV * dt; A.sq = clamp(A.sq, 0.5, 1.45);
    A.sx = damp(A.sx, h.dash > 0 ? 1.3 : 1, 12, dt);
    const sq = A.sq * (1 - A.deadK * 0.8);
    const sxz = (1 / Math.sqrt(Math.max(0.4, A.sq))) * (1 - A.deadK * 0.8);
    body.scale.set(sxz * (h.dash > 0 ? A.sx : 1), sq / (h.dash > 0 ? A.sx * 0.9 : 1), sxz);
    // run cycle
    if (running) A.run += dt * (1.2 + speed * 0.28); else A.run = damp(A.run, Math.round(A.run * 2) / 2, 8, dt);
    const ph = A.run * Math.PI * 2;
    const bob = running ? Math.abs(Math.sin(ph)) * 0.08 : 0;
    body.position.y = bob + (A.hop > 0 ? Math.sin(A.hop * Math.PI) * 0.18 : 0);
    if (A.hop > 0) A.hop = Math.max(0, A.hop - dt * 2.6);
    feet.forEach((f, i) => { const s = i ? 1 : -1;
      if (running) { const p = ph + (i ? Math.PI : 0); f.position.set(s * 0.1 + Math.cos(p) * 0.03 * 0, 0.05 + Math.max(0, Math.sin(p)) * 0.12, Math.cos(p) * 0.16); f.rotation.x = -Math.sin(p) * 0.5; }
      else if (!h.ground) { f.position.set(s * 0.11, h.vy > 0 ? 0.0 : 0.03 + (i ? 0.05 : 0), h.glide ? -0.08 : (i ? 0.06 : -0.04)); f.rotation.x = h.vy > 0 ? 0.4 : -0.3; }
      else { f.position.set(s * 0.11, 0.05, 0); f.rotation.x = 0; } });
    // facing / lean
    let yawT = h.face * 0.62; if (h.ground && speed < 0.3 && h.dash <= 0) yawT = h.face * 0.32 + A.look * 0.4;
    if (h.wall) yawT = -h.wall * 0.9; if (h.ledge) yawT = h.ledge * 1.25;
    A.yaw = damp(A.yaw, yawT, 12, dt); spin.rotation.y = A.yaw;
    const accel = (h.vx - A.prevVx) / Math.max(dt, 1e-3); A.prevVx = h.vx;
    let leanT = -clamp(h.vx * 0.045, -0.35, 0.35) - clamp(accel * 0.002, -0.15, 0.15);
    if (h.glide) leanT = -h.face * 0.12 + Math.sin(t * 3) * 0.05; if (h.wall) leanT = h.wall * 0.18; if (h.dash > 0) leanT = -h.dashDX * 0.4;
    A.lean = damp(A.lean, leanT, 10, dt); body.rotation.z = A.lean + (h.ledge ? -h.ledge * 0.12 : 0);
    // win dance
    if (cx.won) { A.winK += dt; spin.rotation.y = A.yaw + Math.min(1, A.winK) * Math.PI * 2 * Math.min(1, A.winK * 0.8); body.position.y += Math.abs(Math.sin(A.winK * 5)) * 0.25 * Math.max(0, 1 - A.winK * 0.4); }
    else A.winK = 0;
    // eyes: blink / look / expressions
    A.blinkT -= dt; if (A.blinkT < 0) { A.blink = 0.14; A.blinkT = 1.8 + Math.random() * 3.2; if (Math.random() < 0.2) A.blinkT = 0.25; }
    if (A.blink > 0) A.blink -= dt;
    A.lookT -= dt; if (A.lookT < 0) { A.lookTarget = Math.random() < 0.4 ? 0 : (Math.random() - 0.5) * 2; A.lookT = 1.2 + Math.random() * 2.5; }
    A.look = damp(A.look, h.ground && speed < 0.3 ? A.lookTarget : 0, 6, dt);
    // idle fidgets
    if (h.ground && speed < 0.3 && !dead && !cx.won) { A.fidT -= dt; if (A.fidT < 0) { A.fidT = 4 + Math.random() * 4; A.fidKind = (Math.random() * 3) | 0; A.fid = 1; if (A.fidKind === 0) A.hop = 1; if (A.fidKind === 1) A.tasV += 14; if (A.fidKind === 2) { A.sq = 1.18; A.sqV = 0; } } } else A.fidT = Math.max(A.fidT, 2.5);
    if (A.fid > 0) A.fid -= dt;
    let eyeY = 1, eyeX = 1;
    if (A.blink > 0) eyeY = 0.1; if (!h.ground && h.vy < -9) { eyeY = 1.25; eyeX = 1.15; } if (h.wall) eyeY = 0.55; if (h.dash > 0) eyeY = 0.6; if (A.fidKind === 2 && A.fid > 0.3) eyeY = 0.15; if (dead) eyeY = 0.1; if (cx.won) eyeY = 0.35;
    A.eyeOpen = damp(A.eyeOpen, eyeY, 30, dt);
    eyes.forEach((e, i) => { e.scale.set(eyeX, A.eyeOpen, 1); e.position.x = (i ? 1 : -1) * 0.115 + A.look * 0.05; e.position.y = 0.5 + (h.vy > 3 && !h.ground ? 0.02 : 0) - (h.vy < -4 && !h.ground ? -0.02 : 0); });
    mouth.scale.set(cx.won || A.fidKind === 1 && A.fid > 0 ? 1.4 : 1, !h.ground && h.vy < -9 ? -1.3 : 1, 1); mouth.position.x = A.look * 0.05;
    // pendulum tassel + tuft (secondary motion follows acceleration)
    const push = -accel * 0.0025 - (h.ground ? 0 : h.vy * 0.004);
    A.tasV += (-A.tas * 60 + push * 60) * dt; A.tasV *= Math.exp(-3 * dt); A.tas += A.tasV * dt; tas.rotation.z = clamp(A.tas, -1.2, 1.2);
    A.tuftV += (-A.tuft * 90 + (accel * 0.003 + (h.ground ? 0 : h.vy * 0.02)) * 40) * dt; A.tuftV *= Math.exp(-5 * dt); A.tuft += A.tuftV * dt; tuft.rotation.z = clamp(A.tuft, -0.9, 0.9) + Math.sin(t * 2.3) * 0.06;
    // glow pulse
    const pulse = 0.9 + Math.sin(t * 2.4) * 0.08 + (h.dash > 0 ? 0.6 : 0) + (cx.won ? 0.6 : 0);
    paper.emissiveIntensity = pulse * (1 - A.deadK * 0.85); light.intensity = (hq ? 22 : 16) * pulse * (1 - A.deadK * 0.9) * (cx.lightMul || 1);
    halo.material.opacity = 0.5 * pulse * (1 - A.deadK);
    // cape
    const floorY = h.ground ? h.y : h.y - 3;
    capeStep(Math.min(dt, 1 / 30), { x: h.x, y: h.y, vx: h.vx, vy: h.vy, glide: h.glide, sq: A.sq, t, wind: cx.wind || 0, floor: floorY });
    cape.visible = A.deadK < 0.8;
    // ghosts
    if (h.dash > 0) { gAcc += dt; if (gAcc > 0.022) { gAcc = 0; const g = ghosts[gi++ % ghosts.length]; g.life = 0.3; g.m.position.set(h.x, h.y + 0.47, -0.05); g.m.visible = true; } }
    for (const g of ghosts) if (g.life > 0) { g.life -= dt; g.m.material.opacity = Math.max(0, g.life / 0.3) * 0.45; g.m.scale.setScalar(0.8 + g.life); if (g.life <= 0) g.m.visible = false; }
    // footstep cue for audio/particles
    if (running) { A.stepAcc += dt * (1.2 + speed * 0.28) * 2; if (A.stepAcc > 1) { A.stepAcc -= 1; cx.onStep && cx.onStep(); } }
  };
  api.dispose = () => { scene.remove(root, cape); ghosts.forEach(g => scene.remove(g.m)); };
  return api;
}
