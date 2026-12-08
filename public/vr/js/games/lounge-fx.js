// Pool Lounge — living effects: water waves + ripples, splashes, fountains, bubbles, confetti, disco, day/night, music loop.
import { fxAudio } from '../fx.js?v=1';
import { POOL, TUB, POOL_COLORS, glowTex } from './lounge-world.js?v=1';

export function createFx(G, W) {
  const T = G.T, S = G.scene, HQ = G.hq;
  const m4 = new T.Matrix4(), q = new T.Quaternion(), v = new T.Vector3(), sc = new T.Vector3(), e = new T.Euler(), col = new T.Color();
  const F = { waveK: 0, nightK: 0, discoK: 0, ripples: [], t: 0 };
  // ---------- sky dome (vertex-colored, lerps day ↔ night) ----------
  const dome = new T.Mesh(new T.SphereGeometry(320, 24, 16), new T.MeshBasicMaterial({ vertexColors: true, side: T.BackSide, fog: false, depthWrite: false }));
  const dg = dome.geometry, dn = dg.attributes.position.count; dg.setAttribute('color', new T.Float32BufferAttribute(new Float32Array(dn * 3), 3)); S.add(dome); S.background = null;
  const SKY = { day: [new T.Color(0x3d9bff), new T.Color(0x9fe0ff), new T.Color(0xfff1d6)], night: [new T.Color(0x060a24), new T.Color(0x1a1f5c), new T.Color(0x4a2a6a)], disco: [new T.Color(0x22063a), new T.Color(0x5a1070), new T.Color(0xff4f9a)] };
  const cb = new T.Color(), cc = new T.Color();
  function paintSky() {
    const n = F.nightK, d = F.discoK * F.nightK;
    const arr = dg.attributes.color.array, p = dg.attributes.position.array;
    for (let i = 0; i < dn; i++) { const y = p[i * 3 + 1] / 320, top = y > 0.25, mid = !top && y > -0.05, hk = top ? (y - 0.25) / 0.75 : mid ? (y + 0.05) / 0.3 : 0;
      const pick = s => top ? cb.copy(SKY[s][1]).lerp(SKY[s][0], hk) : mid ? cb.copy(SKY[s][2]).lerp(SKY[s][1], hk) : cb.copy(SKY[s][2]);
      pick('day'); cc.copy(cb); pick('night'); cc.lerp(cb, n); if (d > 0.01) { pick('disco'); cc.lerp(cb, d * 0.6); }
      arr[i * 3] = cc.r; arr[i * 3 + 1] = cc.g; arr[i * 3 + 2] = cc.b; }
    dg.attributes.color.needsUpdate = true;
    if (S.fog) S.fog.color.copy(cc.copy(SKY.day[1]).lerp(SKY.night[1], n));
  }
  let skyKey = -1;
  // stars + moon
  const sg = new T.BufferGeometry(), sp = [];
  for (let i = 0; i < 420; i++) { const a = Math.random() * 6.283, y = 0.12 + Math.random() * 0.88, r = Math.sqrt(1 - y * y); sp.push(Math.cos(a) * r * 300, y * 300, Math.sin(a) * r * 300); }
  sg.setAttribute('position', new T.Float32BufferAttribute(sp, 3));
  const stars = new T.Points(sg, new T.PointsMaterial({ color: 0xffffff, size: 2, sizeAttenuation: false, transparent: true, opacity: 0, fog: false, depthWrite: false })); S.add(stars);
  const moon = new T.Mesh(new T.SphereGeometry(9, 20, 14), new T.MeshBasicMaterial({ color: 0xfff6d0, fog: false, transparent: true, opacity: 0 })); moon.position.set(-120, 140, -220); S.add(moon);
  const sunGlow = new T.Sprite(new T.SpriteMaterial({ map: glowTex(), color: 0xfff1c0, transparent: true, opacity: 0.9, fog: false, depthWrite: false, blending: T.AdditiveBlending })); sunGlow.scale.set(90, 90, 1); sunGlow.position.set(140, 150, -200); S.add(sunGlow);
  const hemi = S.children.find(o => o.isHemisphereLight);

  // ---------- water ----------
  function waterH(x, z, t = F.t) {
    let h = Math.sin(x * 0.42 + t * 1.7) * 0.035 + Math.sin(z * 0.55 - t * 1.3) * 0.03;
    if (F.waveK > 0.01) h += F.waveK * (Math.sin(x * 0.32 - t * 2.4) * 0.5 + Math.sin(x * 0.17 + z * 0.12 - t * 1.6) * 0.32);
    for (const r of F.ripples) { const age = t - r.t0, dx = x - r.x, dz = z - r.z, d = Math.sqrt(dx * dx + dz * dz), front = age * 5.5;
      if (d < front + 1 && d > front - 6) h += r.a * Math.exp(-age * 1.1) * Math.sin(d * 1.7 - age * 8) * Math.exp(-d * 0.12); }
    return h;
  }
  F.waterH = waterH; F.surf = (x, z) => POOL.wy + waterH(x, z);
  const wpos = W.water.geometry.attributes.position, base = W.waterBase; let wf = 0;
  function updWater(t) {
    if (!HQ && (wf++ & 1)) return;
    const a = wpos.array; for (let i = 0; i < a.length; i += 3) a[i + 1] = waterH(base[i], base[i + 2], t);
    wpos.needsUpdate = true; W.water.geometry.computeVertexNormals();
  }
  F.ripple = (x, z, a = 0.3) => { F.ripples.push({ x, z, a, t0: F.t }); if (F.ripples.length > 8) F.ripples.shift(); };
  // ring decals
  const rings = []; const rgeo = new T.RingGeometry(0.8, 1, 28);
  for (let i = 0; i < 10; i++) { const m = new T.Mesh(rgeo, new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false })); m.rotation.x = -Math.PI / 2; m.visible = false; S.add(m); rings.push({ m, t: 9, s: 1 }); }
  let ri = 0;
  F.splash = (x, z, s = 1, y) => {
    const wy = y ?? F.surf(x, z); F.ripple(x, z, 0.22 * s + 0.1);
    for (let k = 0; k < (s > 1.4 ? 2 : 1); k++) { const r = rings[ri++ % rings.length]; r.t = -k * 0.18; r.s = s; r.m.position.set(x, wy + 0.06, z); r.m.visible = true; }
    G.fx.burst(x, wy + 0.2, z, [0xffffff, 0xbff4ff, 0x6fd6ff], Math.round(12 * s), { speed: 3 + 2.5 * s, up: 4 + 4 * s, gravity: 18, size: 0.26, life: 0.9 });
    fxAudio.noise(0.25 + 0.15 * s, 0.25 + 0.15 * s, 500); fxAudio.tone(420, 140, 0.18, 'sine', 0.18);
  };
  // ---------- instanced particle helpers ----------
  const inst = (geo, matl, n) => { const im = new T.InstancedMesh(geo, matl, n); im.frustumCulled = false; S.add(im); return im; };
  // fountains
  const NJ = HQ ? 34 : 14, drop = inst(new T.SphereGeometry(0.13, 6, 4), new T.MeshStandardMaterial({ color: 0xcff6ff, emissive: 0x3fb4ff, emissiveIntensity: 0.25, transparent: true, opacity: 0.85, roughness: 0.1 }), W.jets.length * NJ + (HQ ? 72 : 30));
  // bubbles
  const BJ = [[-14, -6], [-6, 5], [3, -4], [10, 6], [16, -3], [-18, 6]];
  const NB = HQ ? 16 : 7, NT = HQ ? 30 : 14, bub = inst(new T.SphereGeometry(0.12, 6, 4), new T.MeshStandardMaterial({ color: 0xffffff, transparent: true, opacity: 0.55, roughness: 0.05, emissive: 0x9fe8ff, emissiveIntensity: 0.3 }), BJ.length * NB + NT);
  const jetDisc = []; for (const [x, z] of BJ) { const d = new T.Mesh(new T.CircleGeometry(0.4, 12), new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.25 })); d.rotation.x = -Math.PI / 2; d.position.set(x, POOL.wy + 0.04, z); S.add(d); jetDisc.push(d); }
  F.bubbleJets = BJ;
  // confetti
  const NC = HQ ? 280 : 110, conf = inst(new T.PlaneGeometry(0.34, 0.2), new T.MeshBasicMaterial({ side: T.DoubleSide }), NC);
  const CC = [0xff4f9a, 0xffd23f, 0x21d4c4, 0x7c4dff, 0x3fd65a, 0xff7a1a, 0xffffff];
  const cp = []; for (let i = 0; i < NC; i++) { conf.setColorAt(i, col.set(CC[i % CC.length])); cp.push({ life: 0, x: 0, y: -99, z: 0, vx: 0, vy: 0, vz: 0, r: Math.random() * 6, s: Math.random() * 6 }); m4.makeScale(0, 0, 0); conf.setMatrixAt(i, m4); }
  let cIdx = 0;
  F.confetti = () => {
    for (const c of W.cannons) { c.kick = 1; const per = Math.floor(NC / W.cannons.length);
      for (let k = 0; k < per; k++) { const p = cp[cIdx++ % NC]; const a = (Math.random() - 0.5) * 1.2; p.x = c.x; p.y = 2.6; p.z = c.z; const sp2 = 8 + Math.random() * 9; p.vx = Math.sin(a) * sp2 * 0.5 - c.x * 0.08; p.vz = c.dz * sp2 * 0.55; p.vy = 12 + Math.random() * 9; p.life = 5 + Math.random() * 3; } }
    G.fx.sfx('boom'); G.fx.shake(0.5); [523, 659, 784, 1047].forEach((f, i) => fxAudio.tone(f, f, 0.12, 'triangle', 0.25, 0.25 + i * 0.07));
  };
  // disco beams
  const beams = new T.Group(); beams.position.copy(W.disco.position); S.add(beams); const bms = [];
  const bgeo = new T.ConeGeometry(3.2, 26, 16, 1, true); bgeo.translate(0, -13, 0);
  for (let i = 0; i < 8; i++) { const m = new T.Mesh(bgeo, new T.MeshBasicMaterial({ color: CC[i % 6], transparent: true, opacity: 0, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide, fog: false })); const pv = new T.Group(); pv.rotation.y = i / 8 * Math.PI * 2; pv.add(m); m.rotation.x = 0.75 + (i % 2) * 0.25; beams.add(pv); bms.push(m); }
  beams.visible = false;
  // ---------- music: original island-pop loop (scheduled through the shared sfx bus, respects M mute) ----------
  const NOTE = n => 261.63 * Math.pow(2, n / 12);
  const CH = [[0, 4, 7], [-3, 0, 4], [-7, -3, 0], [-5, -1, 2]]; // C, Am, F, G
  const MEL = [[12, -1, 9, 7, -1, 9, 12, -1, 14, -1, 12, 9, -1, 7, -1, -1], [9, -1, 7, 4, -1, 7, 9, -1, 12, -1, 9, -1, 7, -1, 4, -1], [5, -1, 9, 12, -1, 9, 5, -1, 7, 9, -1, 12, -1, 14, -1, -1], [14, -1, 12, 11, -1, 7, -1, 11, 14, -1, 16, -1, 14, 12, -1, -1]];
  const mus = { on: false, step: 0, next: 0, timer: 0 };
  function sched() {
    const now = performance.now() / 1000, sp16 = 60 / 104 / 4;
    if (mus.next < now) mus.next = now + 0.05;
    while (mus.next < now + 0.35) {
      const d = mus.next - now, st = mus.step % 16, bar = Math.floor(mus.step / 16) % 4, ch = CH[bar];
      const mn = MEL[bar][st]; if (mn >= 0) { fxAudio.tone(NOTE(mn), NOTE(mn) * 0.995, 0.32, 'triangle', 0.16, d); fxAudio.tone(NOTE(mn + 12), NOTE(mn + 12), 0.12, 'sine', 0.05, d); }
      if (st === 0 || st === 6 || st === 8 || st === 14) fxAudio.tone(NOTE(ch[0] - 24), NOTE(ch[0] - 24), 0.3, 'sine', 0.32, d);
      if (st === 10) fxAudio.tone(NOTE(ch[0] - 17), NOTE(ch[0] - 17), 0.2, 'sine', 0.22, d);
      if (st === 4 || st === 12 || st === 7) for (const n of ch) fxAudio.tone(NOTE(n), NOTE(n), 0.14, 'square', 0.035, d);
      if (st % 2 === 1) fxAudio.noise(0.05, 0.08, 6000, d);
      if (F.discoK > 0.5 && st % 4 === 0) fxAudio.tone(130, 42, 0.22, 'sine', 0.45, d);
      mus.step++; mus.next += sp16;
    }
  }
  F.music = on => { if (on === mus.on) return; mus.on = on; clearInterval(mus.timer); if (on) { mus.next = 0; sched(); mus.timer = setInterval(sched, 120); } };
  F.musicOn = () => mus.on;

  // ---------- per-frame ----------
  F.update = (dt, t, ws, camPos) => {
    F.t = t;
    const kk = k => Math.min(1, dt * k);
    F.waveK += ((ws.wave ? 1 : 0) - F.waveK) * kk(1.2);
    F.nightK += ((ws.night ? 1 : 0) - F.nightK) * kk(1.5);
    F.discoK += ((ws.disco ? 1 : 0) - F.discoK) * kk(3);
    F.ripples = F.ripples.filter(r => t - r.t0 < 3.5);
    updWater(t);
    W.waterMat.map.offset.set(t * 0.02, t * 0.013); W.caustic.offset.set(-t * 0.03, t * 0.02); for (const s of W.slides) s.water.offset.y = -t * (1.4 + ws.speed * 0.6);
    // lighting
    const n = F.nightK, key = Math.round(n * 40) + Math.round(F.discoK * n * 20) * 100;
    if (key !== skyKey) { skyKey = key; paintSky(); }
    if (hemi) { hemi.intensity = 1.35 - n * 0.95; hemi.color.set(0xe4ecff).lerp(col.set(0x7f8cff), n); }
    G.sun.intensity = 2.1 - n * 1.75; G.sun.color.set(0xfff4e0).lerp(col.set(0x9fb4ff), n);
    stars.material.opacity = n; moon.material.opacity = n; sunGlow.material.opacity = 0.9 * (1 - n);
    W.glass.emissiveIntensity = 0.05 + n * 1.1;
    for (const l of W.lamps) { l.globe.material.emissiveIntensity = 0.2 + n * 2.2; l.glow.material.opacity = n * 0.85; }
    // pool color + glow
    const pc = POOL_COLORS[ws.color % POOL_COLORS.length];
    col.set(pc); W.waterMat.emissive.lerp(col, kk(3)); W.poolLights.color.lerp(col, kk(3));
    if (F.discoK > 0.05) { col.setHSL((t * 0.25) % 1, 1, 0.55); W.waterMat.emissive.lerp(col, F.discoK * 0.6); }
    W.waterMat.emissiveIntensity = 0.1 + n * 0.3 + F.discoK * 0.12; W.causticMat.opacity = 0.32 + n * 0.12;
    // disco
    beams.visible = F.discoK > 0.02; W.disco.rotation.y += dt * (0.4 + F.discoK * 2);
    if (beams.visible) { beams.rotation.y = t * 0.8; bms.forEach((m, i) => { m.material.opacity = F.discoK * (0.05 + n * 0.06); m.material.color.setHSL((t * 0.2 + i / 8) % 1, 1, 0.55); m.rotation.x = 0.7 + Math.sin(t * 1.3 + i) * 0.3; }); }
    W.disco.material.emissive.setHSL((t * 0.3) % 1, 1, 0.5); W.disco.material.emissiveIntensity = F.discoK * 0.8;
    // fountains
    let di = 0; const fOn = ws.fount ? 1 : 0; F.fountK = (F.fountK ?? 1) + (fOn - (F.fountK ?? 1)) * kk(3);
    const fk = F.fountK;
    for (const j of W.jets) for (let i = 0; i < NJ; i++) { const u = (t * 0.75 + i / NJ) % 1; const x = j.x + (j.tx - j.x) * u, z = j.z + (j.tz - j.z) * u, y = j.y + 4 * 3.2 * u * (1 - u) - (j.y - POOL.wy) * u;
      m4.compose(v.set(x, y, z), q, sc.setScalar(fk > 0.05 ? fk * (1 - u * 0.4) : 0)); drop.setMatrixAt(di++, m4);
      if (fk > 0.5 && i === 0 && u < 0.02) F.ripple(j.tx, j.tz, 0.05); }
    const tw = W.tiered, NTF = HQ ? 72 : 30;
    for (let i = 0; i < NTF; i++) { const u = (t * 0.9 + (i * 7 % NTF) / NTF) % 1, a = i / NTF * Math.PI * 2 * 3, top = i % 2;
      const r = top ? 0.9 + u * 0.6 : 1.7 + u * 0.9, y = top ? 4.3 - u * u * 1.4 : 2.95 - u * u * 2.2;
      m4.compose(v.set(tw.x + Math.cos(a) * r, y, tw.z + Math.sin(a) * r), q, sc.setScalar(fk * 0.8)); drop.setMatrixAt(di++, m4); }
    drop.instanceMatrix.needsUpdate = true;
    // bubbles
    let bi = 0; F.bubK = (F.bubK ?? 0) + ((ws.bub ? 1 : 0) - (F.bubK ?? 0)) * kk(3);
    BJ.forEach(([x, z], j) => { jetDisc[j].material.opacity = F.bubK * (0.35 + Math.sin(t * 9 + j) * 0.15); jetDisc[j].position.y = F.surf(x, z) + 0.04;
      for (let i = 0; i < NB; i++) { const u = (t * 0.55 + i / NB + j * 0.13) % 1; const y = POOL.floor + u * (POOL.wy - POOL.floor); m4.compose(v.set(x + Math.sin(t * 3 + i * 1.7) * 0.35 * u, y, z + Math.cos(t * 2.4 + i) * 0.35 * u), q, sc.setScalar(F.bubK * (0.6 + u))); bub.setMatrixAt(bi++, m4); } });
    for (let i = 0; i < NT; i++) { const u = (t * 0.8 + i / NT * 3.7) % 1, a = i * 2.4; const r = (i % 5) / 5 * (TUB.r - 0.4); m4.compose(v.set(TUB.x + Math.cos(a) * r, -0.2 + u * 0.8, TUB.z + Math.sin(a) * r), q, sc.setScalar(0.5 + u)); bub.setMatrixAt(bi++, m4); }
    bub.instanceMatrix.needsUpdate = true;
    W.tubWater.position.y = TUB.wy + Math.sin(t * 7) * 0.02;
    // confetti
    let any = false;
    for (let i = 0; i < NC; i++) { const p = cp[i]; if (p.life <= 0) continue; any = true; p.life -= dt; p.vy -= 9 * dt; p.vx *= 1 - dt * 0.9; p.vz *= 1 - dt * 0.9; if (p.vy < -2.2) p.vy = -2.2; p.x += (p.vx + Math.sin(t * 3 + p.s) * 0.8) * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.r += dt * 5;
      if (p.y < 0.05) { p.y = 0.05; p.vx = p.vz = 0; }
      e.set(p.r, p.r * 0.7, p.s); q.setFromEuler(e); m4.compose(v.set(p.x, p.y, p.z), q, sc.setScalar(p.life < 1 ? p.life : 1)); conf.setMatrixAt(i, m4);
      if (p.life <= 0) { m4.makeScale(0, 0, 0); conf.setMatrixAt(i, m4); } }
    if (any || F._confAny) conf.instanceMatrix.needsUpdate = true; F._confAny = any;
    q.identity();
    for (const c of W.cannons) if (c.kick > 0) { c.kick = Math.max(0, c.kick - dt * 3); c.barrel.scale.y = 1 - c.kick * 0.25; }
    // rings
    for (const r of rings) if (r.m.visible) { r.t += dt; if (r.t < 0) continue; const k = r.t / 1.3; if (k >= 1) { r.m.visible = false; continue; } const s = (0.6 + k * 4.5) * r.s; r.m.scale.set(s, s, s); r.m.material.opacity = (1 - k) * 0.7; }
    // palms sway, crest spin, slide flags
    for (const p of W.palms) { p.top.rotation.z = Math.sin(t * 0.9 + p.ph) * 0.05 * (1 + F.waveK); p.top.rotation.x = Math.cos(t * 0.7 + p.ph) * 0.04; }
    if (W.crest) W.crest.rotation.y = t * 0.8;
    for (const s of W.slides) s.flag.rotation.y = Math.sin(t * 3 + s.i) * 0.4;
    // underwater tint
    const under = camPos && camPos.y < F.surf(camPos.x, camPos.z) && camPos.x > POOL.x0 && camPos.x < POOL.x1 && camPos.z > POOL.z0 && camPos.z < POOL.z1;
    if (under !== F.under) { F.under = under; uw.style.opacity = under ? 1 : 0; }
  };
  const uw = document.createElement('div'); uw.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:2;opacity:0;transition:opacity .25s;background:radial-gradient(ellipse at 50% 30%,rgba(60,200,255,.25),rgba(0,70,160,.55))'; document.body.appendChild(uw);
  paintSky();
  return F;
}
