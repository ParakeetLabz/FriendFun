// Paddle Duel — neon pong. Play a real person online, or the Bot: first to 7 wins.
import { game, rand, pick } from '../vr.js?v=1';
import { duelMenu } from '../duel.js?v=1';
import { M } from '../models.js?v=1';
// ---- local visual kit (inline per game) ----
const _geo = {}, _mat = {};
function mat(G, color, o) { const k = color + (o ? JSON.stringify(o) : ''); if (_mat[k]) return _mat[k]; const { basic, ...r } = o || {}; return (_mat[k] = basic ? new G.T.MeshBasicMaterial({ color, ...r }) : new G.T.MeshStandardMaterial({ color, roughness: 0.55, metalness: 0.05, ...r })); }
function rgeo(G, w, h, d, r, seg = 2) { const k = 'r' + [w, h, d, r, seg]; return _geo[k] || (_geo[k] = new G.T.RoundedBoxGeometry(w, h, d, seg, Math.min(r ?? 0.12, Math.min(w, h, d) / 2 - 0.005))); }
function pbox(G, w, h, d, color, x = 0, y = 0, z = 0, parent, mo) { const k = 'b' + [w, h, d]; const m = new G.T.Mesh(_geo[k] || (_geo[k] = new G.T.BoxGeometry(w, h, d)), mat(G, color, mo)); m.position.set(x, y, z); (parent || G.scene).add(m); return m; }
function rbox(G, w, h, d, color, x = 0, y = 0, z = 0, parent, r, mo) { const m = new G.T.Mesh(rgeo(G, w, h, d, r), mat(G, color, mo)); m.position.set(x, y, z); (parent || G.scene).add(m); return m; }
function skyDome(G, top, bot, mid) {
  const c = document.createElement('canvas'); c.width = 4; c.height = 256; const g = c.getContext('2d'); const gr = g.createLinearGradient(0, 0, 0, 256);
  gr.addColorStop(0, top); if (mid) gr.addColorStop(0.5, mid); gr.addColorStop(1, bot); g.fillStyle = gr; g.fillRect(0, 0, 4, 256);
  const tx = new G.T.CanvasTexture(c); tx.colorSpace = G.T.SRGBColorSpace;
  const m = new G.T.Mesh(new G.T.SphereGeometry(320, 24, 16), new G.T.MeshBasicMaterial({ map: tx, side: G.T.BackSide, fog: false, depthWrite: false })); G.scene.add(m); G.scene.background = null; return m;
}
function blob(G, r, parent, op = 0.35) { const m = new G.T.Mesh(_geo.blob || (_geo.blob = new G.T.CircleGeometry(1, 20)), mat(G, 0x000000, { basic: 1, transparent: true, opacity: op, depthWrite: false })); m.scale.setScalar(r); m.rotation.x = -Math.PI / 2; m.position.y = 0.02; (parent || G.scene).add(m); return m; }
const FX = [];
function burst(G, x, y, z, color, n = 10, sp = 4, size = 0.18, life = 0.6, grav = 6) {
  for (let i = 0; i < n; i++) { let p = FX.find(f => f.l <= 0); if (!p) { if (FX.length > 260) break; p = { m: new G.T.Mesh(_geo.fx || (_geo.fx = new G.T.BoxGeometry(1, 1, 1)), mat(G, 0xffffff, { basic: 1 })), l: 0 }; G.scene.add(p.m); FX.push(p); }
    p.m.material = mat(G, color, { basic: 1 }); p.m.visible = true; p.m.position.set(x, y, z); p.m.scale.setScalar(size * (0.6 + Math.random() * 0.8));
    const a = Math.random() * 6.283, b = Math.random() * 2 - 1, s = sp * (0.4 + Math.random() * 0.8), q = Math.sqrt(1 - b * b);
    p.v = [Math.cos(a) * q * s, Math.abs(b) * s + sp * 0.3, Math.sin(a) * q * s]; p.l = p.L = life * (0.6 + Math.random() * 0.6); p.g = grav; p.s0 = p.m.scale.x; }
}
function fxStep(dt) { for (const p of FX) { if (p.l <= 0) continue; p.l -= dt; if (p.l <= 0) { p.m.visible = false; continue; } p.v[1] -= p.g * dt; p.m.position.x += p.v[0] * dt; p.m.position.y += p.v[1] * dt; p.m.position.z += p.v[2] * dt; p.m.rotation.x += dt * 6; p.m.rotation.y += dt * 5; p.m.scale.setScalar(p.s0 * Math.max(0.05, p.l / p.L)); } }
function fxClear() { for (const p of FX) { p.l = 0; p.m.visible = false; } }
function eye(G, parent, x, y, z, s = 1, pc = 0x15122a) { const e = new G.T.Group(); e.position.set(x, y, z); parent.add(e); rbox(G, 0.26 * s, 0.3 * s, 0.1 * s, 0xffffff, 0, 0, 0, e, 0.04 * s); const p = rbox(G, 0.13 * s, 0.16 * s, 0.06 * s, pc, 0, -0.02 * s, 0.05 * s, e, 0.03 * s); rbox(G, 0.05 * s, 0.05 * s, 0.03 * s, 0xffffff, 0.03 * s, 0.03 * s, 0.085 * s, e, 0.01); e.userData.pupil = p; return e; }
function fitCam(G, hw, hd, tilt, lx = 0, ly = 0, lz = 0, m = 1.06) { const v = G.camera.fov * Math.PI / 360, hf = Math.atan(Math.tan(v) * G.aspect); const d = Math.max(hw / Math.tan(hf), hd / Math.tan(v)) * m; G.camera.position.set(lx, ly + d * Math.cos(tilt), lz + d * Math.sin(tilt)); G.camera.lookAt(lx, ly, lz); return d; }
function banner(css) { const b = document.createElement('div'); b.style.cssText = 'position:fixed;left:0;right:0;top:40%;text-align:center;font:900 34px system-ui;color:#ffd23f;text-shadow:0 3px 0 #7a3b00,0 0 18px #000;z-index:6;pointer-events:none;opacity:0;transition:opacity .2s;' + (css || ''); document.body.appendChild(b);
  return (t, secs) => { b.textContent = t; b.style.opacity = t ? 1 : 0; clearTimeout(b._t); if (secs) b._t = setTimeout(() => { b.style.opacity = 0; }, secs * 1000); }; }
function simHook(o) { let t = 0; window.__sim = (n, dt = 1 / 30, keys) => { const G = window.__vr; for (let i = 0; i < n && G.state === 'play'; i++) { t += dt; o.update(G, dt, t); } return { st: G.state, dbg: window.__dbg, score: G.scoreVal }; }; }
// ---- end kit ----
const TW = 7, TZ = 12, PW = 1.45, BR = 0.36, WIN = 7;
let mode = 'bot', armed = false, menu = null, D = null, opp = 'Bot', oppX = 0, oppTgt = 0, sendT = 0, net1 = null, tagSet, lastVz = 0, ended = false;
let G0, say, me, cpu, ball, trail = [], B, you, comp, total, level, serveT, servingTo, mx = 0, myV = 0, lastMx = 0, cpuTarget = 0, ray, plane, hitV, shakeT = 0, camBase, cpuErr = 0, rally = 0, lights = [];
function paddle(G, c) { const g = M.paddle(c); g.scale.set(PW * 2 / 2.6, 1, 1); g.position.y = 0.45; const w = new G.T.Group(); w.add(g); G.scene.add(w); blob(G, 1, w, 0.35).scale.set(PW * 1.1, 1, 0.6); return w; }
function predictX(zTarget) { let x = B.x, z = B.z, vx = B.vx, vz = B.vz; if (Math.sign(zTarget - z) !== Math.sign(vz) || !vz) return 0; const t = (zTarget - z) / vz; x += vx * t; const L = TW - BR; const span = 4 * L; let m = ((x + L) % span + span) % span; return m > 2 * L ? 3 * L - m : m - L; }
function serve(toYou) { B.x = 0; B.z = 0; const a = rand(-0.5, 0.5), s = 11 + level * 0.6; B.vx = Math.sin(a) * s; B.vz = Math.cos(a) * s * (toYou ? 1 : -1); B.sp = s; B.live = true; rally = 0; }
function hitPaddle(G, px, pvel, side) {
  const off = Math.max(-1, Math.min(1, (B.x - px) / (PW + BR))); B.sp = Math.min(22 + level, B.sp + 0.6);
  const perfect = Math.abs(off) < 0.14 && rally >= 1; B.smash = perfect ? 1 : 0; const spd = perfect ? Math.min(26 + level, B.sp * 1.3) : B.sp;
  let vx = off * B.sp * 0.72 + pvel * 0.25, vz = Math.sqrt(Math.max(0.2, B.sp * B.sp - vx * vx)) * (side > 0 ? -1 : 1); const l = Math.hypot(vx, vz); B.vx = vx / l * spd; B.vz = vz / l * spd;
  burst(G, B.x, 0.5, B.z, side > 0 ? 0x21d4c4 : 0xff4f9a, perfect ? 22 : 10, perfect ? 7 : 4, 0.12, 0.4, 3); rally++; hitV = 0.12; (side > 0 ? me : cpu).userData.sq = 1;
  G.fx.sfx(perfect ? 'dash' : 'hit'); if (perfect) { G.fx.pop('SMASH!', B.x, 1.5, B.z, '#ffd23f'); G.fx.shake(0.5); G.fx.flash('#ffd23f', 0.15); }
  if (rally >= 4) G.fx.combo(rally);
  if (mode === 'bot' && side > 0 && rally > 0 && rally % 8 === 0) { total++; G.fx.sfx('coin'); G.fx.pop('Rally bonus +1', B.x, 1.8, B.z, '#21d4c4'); }
}
function point(G, toYou) {
  B.live = false; ball.visible = false; burst(G, B.x, 0.5, B.z, toYou ? 0x21d4c4 : 0xff4f9a, 30, 7, 0.18, 0.8, 4); shakeT = 0.35;
  if (toYou) { you++; total++; G.fx.sfx('coin'); } else { comp++; G.fx.sfx('hurt'); G.fx.buzz(60); } G.fx.combo(0);
  if (mode === 'online') { netSend(true); if (you >= WIN || comp >= WIN) { serveT = 1e9; endOnline(G); } else { say(toYou ? 'POINT!' : opp + ' scores', 0.8); serveT = 1.0; servingTo = !toYou; } return; }
  if (you >= WIN) { total += 3; level++; G.fx.sfx('win'); G.fx.flash('#21d4c4', 0.25); say(`YOU WIN!  Level ${level} next`, 2); you = comp = 0; serveT = 2.2; servingTo = true; }
  else if (comp >= WIN) { serveT = 1e9; G.over(total, `Bot wins ${WIN}–${you}`); }
  else { say(toYou ? 'POINT!' : 'Bot scores', 0.8); serveT = 1.0; servingTo = !toYou; }
}
function hud(G) { const on = mode === 'online', on2 = on ? '' : ` · L${level}`, nm = on ? 'Them' : 'Bot'; G.setScore(total, innerWidth < 520 ? `You ${you}:${comp} ${nm}` : `You ${you} : ${comp} ${on ? opp.slice(0, 14) : 'Bot'}${on2}`); window.__dbg = { you, comp, level, total, sp: +(B.sp || 0).toFixed(1), live: B.live }; }
const OPT = {
  id: 'paddleduel', title: 'Paddle Duel', sky: 0x140a2e, shadowSize: 16,
  howto: 'Play a real person online, or the Bot. First to 7 wins — beat the Bot and it levels up.<br>Drag or move the mouse to slide your paddle (or ◀ ▶). Hit the ball off the paddle edge to angle it — dead-centre hits SMASH it faster. Long rallies vs the Bot earn bonus points.',
  padL: ['left'], padR: ['right'],
  keys: '[←][→] / [A][D] move paddle · [Shift] fast slide · centre hit = SMASH',
  init(G) {
    const { T } = G; G0 = G; say = banner();
    skyDome(G, '#05030f', '#2a0f4a', '#120828');
    // arena floor
    const fc = document.createElement('canvas'); fc.width = fc.height = 128; const fx = fc.getContext('2d'); fx.fillStyle = '#120a26'; fx.fillRect(0, 0, 128, 128); fx.strokeStyle = '#3a1f6a'; fx.lineWidth = 3; fx.strokeRect(0, 0, 128, 128);
    const ft = new T.CanvasTexture(fc); ft.colorSpace = T.SRGBColorSpace; ft.wrapS = ft.wrapT = 1000; ft.repeat.set(20, 20);
    const floor = new T.Mesh(new T.PlaneGeometry(120, 120), new T.MeshStandardMaterial({ map: ft, roughness: 0.6, metalness: 0.2 })); floor.rotation.x = -Math.PI / 2; floor.position.y = -1.2; floor.receiveShadow = true; G.scene.add(floor);
    // table
    const tc = document.createElement('canvas'); tc.width = 140; tc.height = 240; const tx = tc.getContext('2d'); const gr = tx.createLinearGradient(0, 0, 0, 240); gr.addColorStop(0, '#2a1a6a'); gr.addColorStop(0.5, '#1d3a9a'); gr.addColorStop(1, '#2a1a6a'); tx.fillStyle = gr; tx.fillRect(0, 0, 140, 240);
    tx.strokeStyle = 'rgba(255,255,255,0.85)'; tx.lineWidth = 3; tx.strokeRect(3, 3, 134, 234); tx.setLineDash([8, 8]); tx.beginPath(); tx.moveTo(0, 120); tx.lineTo(140, 120); tx.stroke(); tx.setLineDash([]); tx.strokeStyle = 'rgba(127,243,255,0.25)'; for (const x of [35, 105]) { tx.beginPath(); tx.moveTo(x, 0); tx.lineTo(x, 240); tx.stroke(); }
    tx.beginPath(); tx.arc(70, 120, 22, 0, 7); tx.stroke(); for (let i = 0; i < 40; i++) { tx.fillStyle = `rgba(255,255,255,${Math.random() * 0.08})`; tx.fillRect(Math.random() * 140, Math.random() * 240, 6, 6); }
    const tt = new T.CanvasTexture(tc); tt.colorSpace = T.SRGBColorSpace;
    const top = new T.Mesh(new T.PlaneGeometry(TW * 2, TZ * 2 + 1), new T.MeshStandardMaterial({ map: tt, roughness: 0.35, metalness: 0.1 })); top.rotation.x = -Math.PI / 2; top.position.y = 0.01; top.receiveShadow = true; G.scene.add(top);
    rbox(G, TW * 2 + 0.6, 0.8, TZ * 2 + 1.6, 0x1a1238, 0, -0.4, 0, null, 0.2);
    for (const s of [-1, 1]) { rbox(G, 0.35, 0.6, TZ * 2 + 1, 0xff4f9a, s * (TW + 0.18), 0.3, 0, null, 0.12, { emissive: 0xff2a7a, emissiveIntensity: 0.6 }); rbox(G, 0.12, 0.08, TZ * 2 + 1, 0xffffff, s * (TW + 0.18), 0.64, 0, null, 0.03, { emissive: 0xffffff, emissiveIntensity: 0.6 });
      for (const z of [-1, 1]) { const leg = rbox(G, 0.7, 2.4, 0.7, 0x2a2050, s * (TW - 0.6), -1.2, z * (TZ - 1), null, 0.15); } }
    rbox(G, TW * 2, 0.12, 0.1, 0x7ff3ff, 0, 0.08, 0, null, 0.03, { emissive: 0x7ff3ff, emissiveIntensity: 0.8 });
    for (const s of [-1, 1]) { rbox(G, 0.12, 0.5, 0.12, 0xdddddd, s * TW, 0.3, 0, null, 0.04); }
    // goal glows
    for (const [z, c] of [[TZ + 0.5, 0x21d4c4], [-TZ - 0.5, 0xff4f9a]]) rbox(G, TW * 2, 0.08, 0.3, c, 0, 0.05, z, null, 0.03, { emissive: c, emissiveIntensity: 0.9 });
    // neon pillars and floating cubes
    for (let i = 0; i < 12; i++) { const a = i / 12 * 6.283, r = 26; const c = [0xff4f9a, 0x21d4c4, 0xffd23f][i % 3]; rbox(G, 1.2, 10, 1.2, 0x1d1540, Math.cos(a) * r, 3.8, Math.sin(a) * r, null, 0.2); const l = rbox(G, 1.3, 0.4, 1.3, c, Math.cos(a) * r, 9, Math.sin(a) * r, null, 0.1, { emissive: c, emissiveIntensity: 1 }); lights.push(l); }
    for (let i = 0; i < 30; i++) { const c = pbox(G, rand(0.4, 1.2), rand(0.4, 1.2), rand(0.4, 1.2), pick([0xff4f9a, 0x21d4c4, 0xffd23f, 0xb05cff]), rand(-30, 30), rand(4, 14), rand(-40, -14), null, { emissive: 0x221144 }); c.rotation.set(rand(0, 3), rand(0, 3), 0); lights.push(c); }
    me = paddle(G, 0x21d4c4); cpu = paddle(G, 0xff4f9a); me.position.z = TZ - 0.2; cpu.position.z = -TZ + 0.2; G.shade(me); G.shade(cpu);
    const tag = (txt, c) => { const cv = document.createElement('canvas'); cv.width = 256; cv.height = 64; const x = cv.getContext('2d'); x.font = '900 40px system-ui'; x.textAlign = 'center'; x.fillStyle = c; x.fillText(txt, 128, 46); const s = new T.Sprite(new T.SpriteMaterial({ map: new T.CanvasTexture(cv), transparent: true })); s.scale.set(4, 1, 1); return s; };
    let ct = null; tagSet = txt => { if (ct) G.scene.remove(ct); ct = tag(txt.toUpperCase().slice(0, 14), '#ff8fc2'); ct.position.set(0, 1.9, -TZ - 0.8); G.scene.add(ct); }; tagSet('Bot');
    ball = M.ball(0xfff6c0, BR); G.scene.add(ball); G.shade(ball);
    for (let i = 0; i < 8; i++) { const s = new T.Mesh(_geo.tb || (_geo.tb = new T.SphereGeometry(BR, 10, 8)), new T.MeshBasicMaterial({ color: 0xfff27a, transparent: true, opacity: 0.4 * (1 - i / 8), depthWrite: false })); G.scene.add(s); trail.push(s); }
    B = { x: 0, z: 0, vx: 0, vz: 0, sp: 0, live: false, hist: [] };
    ray = new T.Raycaster(); plane = new T.Plane(new T.Vector3(0, 1, 0), -0.4); const v2 = new T.Vector2(), hitp = new T.Vector3();
    const cv = G.renderer.domElement;
    const pm = e => { if (G.state !== 'play') return; const r = cv.getBoundingClientRect(); v2.set((e.clientX - r.left) / r.width * 2 - 1, -(e.clientY - r.top) / r.height * 2 + 1); ray.setFromCamera(v2, G.camera); if (ray.ray.intersectPlane(plane, hitp)) mx = Math.max(-TW + PW, Math.min(TW - PW, hitp.x)); };
    cv.addEventListener('pointermove', pm); cv.addEventListener('pointerdown', pm);
    G.onResize = () => { const p = G.aspect < 0.8; fitCam(G, p ? 8.3 : 7.8, 13.4, p ? 0.5 : 0.8, 0, 0, p ? 1.2 : 1.4, p ? 1.02 : 1.0); camBase = G.camera.position.clone(); }; G.onResize();
    window.__test = { S: () => ({ B, me: me.position.x }), setX(x) { mx = x; }, die() { comp = WIN - 1; you = 0; B.x = 0; B.z = 11.5; B.vx = 0; B.vz = 20; mx = 6; } };
    you = comp = 0; level = 1; total = 0;
  },
  start(G) { if (!armed) { G.state = 'menu'; const ov = document.querySelector('.dl-ov'); if (ov && ov.classList.contains('hide')) menu.show(); return; } armed = false; ended = false; oppX = oppTgt = 0; lastVz = 0;
    you = 0; comp = 0; total = 0; level = 1; mx = 0; me.position.x = 0; cpu.position.x = 0; serveT = 1.2; servingTo = true; B.live = false; ball.visible = false; fxClear(); say('First to 7!', 1.2); },
  idle(G, dt, t) { fxStep(dt); lights.forEach((l, i) => l.rotation.y = t * 0.5 + i); cpu.position.x = Math.sin(t * 1.3) * 3; me.position.x = Math.sin(t * 1.1 + 2) * 3; ball.position.set(Math.sin(t * 1.7) * 5, 0.5 + Math.abs(Math.sin(t * 4)), Math.cos(t * 0.9) * 9); },
  update(G, dt, t) {
    fxStep(dt); lights.forEach((l, i) => l.rotation.y = t * 0.5 + i);
    const kx = (G.held('right') ? 1 : 0) - (G.held('left') ? 1 : 0); if (kx) mx = Math.max(-TW + PW, Math.min(TW - PW, mx + kx * (G.held('dash') ? 27 : 17) * dt));
    for (const pd of [me, cpu]) { const q = pd.userData.sq || 0; pd.userData.sq = Math.max(0, q - dt * 5); pd.scale.set(1 + q * 0.18, 1 - q * 0.3, 1 + q * 0.1); }
    trail.forEach(s => s.material.color.set(B.smash ? 0xff7a1a : 0xfff27a));
    const old = me.position.x; me.position.x += (mx - me.position.x) * Math.min(1, dt * 22); myV = (me.position.x - old) / dt;
    if (mode === 'online') { sendT -= dt; if (sendT <= 0) { sendT = 0.055; netSend(false); } oppX += (oppTgt - oppX) * Math.min(1, dt * 14); }
    if (mode === 'online' && D.side === 1) { follower(G, dt); hud(G); return; }
    // computer
    const cs = mode === 'online' ? 0 : 6.5 + level * 1.3;
    if (B.live && B.vz < 0 && B.z < 1 + level * 1.6) { if (B.newDir) { B.newDir = false; cpuErr = rand(-1, 1) * Math.max(0.7, 2.9 - level * 0.25); } cpuTarget = predictX(-TZ + 0.5) + cpuErr; } else cpuTarget = B.live ? B.x * 0.3 : 0;
    const d = cpuTarget - cpu.position.x, oc = cpu.position.x; cpu.position.x += Math.sign(d) * Math.min(Math.abs(d), cs * dt); if (mode === 'online') cpu.position.x = oppX; cpu.position.x = Math.max(-TW + PW, Math.min(TW - PW, cpu.position.x)); const cpuV = (cpu.position.x - oc) / dt;
    cpu.rotation.z = -cpuV * 0.01; me.rotation.z = -myV * 0.006;
    if (!B.live) { serveT -= dt; if (serveT <= 0 && serveT > -50) { serve(servingTo); ball.visible = true; B.newDir = true; } }
    else {
      const pz = B.z; B.x += B.vx * dt; B.z += B.vz * dt;
      if (Math.abs(B.x) > TW - BR) { B.x = Math.sign(B.x) * (TW - BR); B.vx = -B.vx; burst(G, B.x, 0.5, B.z, 0xff4f9a, 5, 3, 0.1, 0.3, 3); }
      const pzMe = TZ - 0.2 - 0.45 - BR, pzC = -TZ + 0.2 + 0.45 + BR;
      if (B.vz > 0 && pz <= pzMe && B.z > pzMe && Math.abs(B.x - me.position.x) < PW + BR) { B.z = pzMe; hitPaddle(G, me.position.x, myV, 1); B.newDir = true; }
      if (B.vz < 0 && pz >= pzC && B.z < pzC && Math.abs(B.x - cpu.position.x) < PW + BR) { B.z = pzC; hitPaddle(G, cpu.position.x, cpuV, -1); }
      if (B.z > TZ + 1.2) point(G, false); else if (B.z < -TZ - 1.2) point(G, true);
    }
    const bob = 0.45 + Math.abs(Math.sin(B.z * 0.35)) * 0.4; ball.position.set(B.x, bob, B.z); ball.rotation.x += dt * B.vz * 0.5; ball.rotation.z -= dt * B.vx * 0.5;
    B.hist.unshift([B.x, bob, B.z]); B.hist.length = 9; trail.forEach((s, i) => { const h = B.hist[i + 1]; s.visible = !!h && B.live; if (h) s.position.set(...h); s.scale.setScalar(1 - i / 10); });
    if (hitV > 0) { hitV -= dt; }
    if (shakeT > 0) { shakeT -= dt; G.camera.position.set(camBase.x + rand(-0.3, 0.3) * shakeT * 3, camBase.y + rand(-0.3, 0.3) * shakeT * 3, camBase.z); } else if (camBase) G.camera.position.copy(camBase);
    hud(G);
  },
};
function netSend(force) {
  if (mode !== 'online' || !D) return;
  if (D.side === 0) D.send({ b: [+B.x.toFixed(2), +B.z.toFixed(2), +B.vx.toFixed(2), +B.vz.toFixed(2)], l: B.live ? 1 : 0, p: +me.position.x.toFixed(2), s: [you, comp] });
  else D.send({ p: +me.position.x.toFixed(2) });
}
// side 1: mirror of side 0's world (x → -x, z → -z), ball extrapolated and eased toward each update
function follower(G, dt) {
  cpu.position.x = oppX;
  if (net1) { net1.age += dt; const tx = net1.x + net1.vx * net1.age, tz = net1.z + net1.vz * net1.age; const k = Math.min(1, dt * 12);
    if (Math.hypot(tx - B.x, tz - B.z) > 4) { B.x = tx; B.z = tz; } else { B.x += (tx - B.x) * k + net1.vx * dt * (1 - k); B.z += (tz - B.z) * k + net1.vz * dt * (1 - k); }
    B.x = Math.max(-TW + BR, Math.min(TW - BR, B.x)); B.vx = net1.vx; B.vz = net1.vz; B.sp = Math.hypot(B.vx, B.vz); }
  ball.visible = B.live;
  if (B.live && lastVz && Math.sign(B.vz) !== Math.sign(lastVz)) burst(G, B.x, 0.5, B.z, B.vz < 0 ? 0x21d4c4 : 0xff4f9a, 10, 4, 0.12, 0.4, 3);
  lastVz = B.vz;
  const bob = 0.45 + Math.abs(Math.sin(B.z * 0.35)) * 0.4; ball.position.set(B.x, bob, B.z);
  B.hist.unshift([B.x, bob, B.z]); B.hist.length = 9; trail.forEach((s, i) => { const h = B.hist[i + 1]; s.visible = !!h && B.live; if (h) s.position.set(...h); s.scale.setScalar(1 - i / 10); });
  if (shakeT > 0) { shakeT -= dt; G.camera.position.set(camBase.x + rand(-0.3, 0.3) * shakeT * 3, camBase.y + rand(-0.3, 0.3) * shakeT * 3, camBase.z); } else if (camBase) G.camera.position.copy(camBase);
}
function onMsg(G, m) {
  if (m.p != null) oppTgt = -m.p;
  if (D.side === 1 && m.b) {
    const wasLive = B.live; B.live = !!m.l; net1 = { x: -m.b[0], z: -m.b[1], vx: -m.b[2], vz: -m.b[3], age: 0 };
    if (!wasLive && B.live) { B.x = net1.x; B.z = net1.z; B.hist.length = 0; lastVz = 0; }
    const ny = m.s[1], nc = m.s[0];
    if (ny !== you || nc !== comp) { const toMe = ny > you; if (B.x != null) burst(G, B.x, 0.5, B.z, toMe ? 0x21d4c4 : 0xff4f9a, 30, 7, 0.18, 0.8, 4); shakeT = 0.35; you = ny; comp = nc; total = you;
      if (you >= WIN || comp >= WIN) endOnline(G); else say(toMe ? 'POINT!' : opp + ' scores', 0.8); }
  }
}
function endOnline(G) {
  if (ended) return; ended = true; const win = you > comp;
  setTimeout(() => { if (G.state === 'play') G.over(you, win ? `You beat ${opp} ${you}–${comp}!` : `${opp} wins ${comp}–${you}`); }, 700);
  setTimeout(() => { try { menu._net && menu._net.close(); } catch { } }, 2500);
}
const OPT0 = OPT.init;
OPT.init = G => {
  OPT0(G);
  const go = () => { armed = true; document.getElementById('go').click(); };
  menu = duelMenu({
    game: 'paddleduel', title: 'Paddle Duel',
    onBot() { mode = 'bot'; D = null; opp = 'Bot'; tagSet('Bot'); go(); },
    onOnline(d) { mode = 'online'; D = d; opp = d.opp || 'Player'; net1 = null; tagSet(opp); level = 1; go(); },
    onMsg(d, m) { if (mode === 'online' && G.state === 'play') onMsg(G, m); },
    onOppLeft() { if (mode !== 'online') return; D = null; if (G.state === 'play' && !ended) { ended = true; B.live = false; ball.visible = false; G.over(you, 'Opponent left'); setTimeout(() => menu.show(), 2200); } },
  });
  window.__duel = { menu, st: () => ({ mode, side: D && D.side, you, comp, bx: +B.x.toFixed(2), bz: +B.z.toFixed(2), live: B.live, me: +me.position.x.toFixed(2), opp: +cpu.position.x.toFixed(2), state: G.state }) };
};
// online matches can't pause or restart mid-rally (the other player keeps going); vs Bot Esc / R work as usual
addEventListener('keydown', e => { if (mode === 'online' && G0 && G0.state === 'play' && (e.code === 'Escape' || e.code === 'KeyR')) { e.stopImmediatePropagation(); e.preventDefault(); } }, true);
game(OPT); simHook(OPT);
