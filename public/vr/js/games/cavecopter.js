// Cave Copter — hold to climb, let go to drop. How deep into the shrinking crystal cave can you fly?
import { game, rand, pick } from '../vr.js?v=1';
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
const NCOL = 56;
let nearCd = 0, nearChain = 0, nearT = 0, G0, say, cop, rotor, trot, C, cols = [], data = new Map(), gems = [], score, dist, bonus, hold = false, HW = 14, HH = 11, gen, smokeT = 0, crashed, bgMesh;
const ROCK = [0x5a3f6a, 0x4f3a5e, 0x634870, 0x55406a];
function genCol(i) {
  if (data.has(i)) return data.get(i);
  const d = Math.max(0, i - 20), gap = Math.max(5.4, 15 - d * 0.006), lim = 10.2 - gap / 2;
  gen.slope += rand(-0.08, 0.08); gen.slope = Math.max(-0.45, Math.min(0.45, gen.slope)) * 0.98; if (i < 25) gen.slope *= 0.5;
  gen.c += gen.slope; if (gen.c > lim) { gen.c = lim; gen.slope = -Math.abs(gen.slope); } if (gen.c < -lim) { gen.c = -lim; gen.slope = Math.abs(gen.slope); }
  const wob = Math.sin(i * 0.9) * 0.25 + rand(-0.15, 0.15);
  const o = { top: gen.c + gap / 2 + wob, bot: gen.c - gap / 2 + wob * 0.7, obs: null, c: gen.c, gap };
  if (i > 40 && i >= gen.nextObs) { gen.nextObs = i + Math.floor(rand(Math.max(9, 26 - d * 0.01), 34)); const h = Math.min(gap * 0.42, rand(2.2, 3.8)); const y = rand(o.bot + h / 2 + 1.6, o.top - h / 2 - 1.6); if (o.top - o.bot > h + 3.4) o.obs = { y0: y - h / 2, y1: y + h / 2 }; }
  data.set(i, o); return o;
}
function makeCol(G) {
  const g = new G.T.Group(); G.scene.add(g); const c = pick(ROCK);
  const top = pbox(G, 1.02, 30, 4, c, 0, 15, 0, g, { roughness: 0.95 }), bot = pbox(G, 1.02, 30, 4, c, 0, -15, 0, g, { roughness: 0.95 });
  const tc = rbox(G, 1.1, 0.7, 4.2, 0x8a6aa0, 0, 0, 0, g, 0.2), bc = rbox(G, 1.1, 0.7, 4.2, 0x7a9a5a, 0, 0, 0, g, 0.2);
  const cry = new G.T.Mesh(_geo.cr || (_geo.cr = new G.T.OctahedronGeometry(0.4, 0)), mat(G, 0x7ff3ff, { emissive: 0x2aa0c0, emissiveIntensity: 1, flatShading: true })); g.add(cry);
  const obs = new G.T.Group(); g.add(obs); rbox(G, 1.6, 1, 2.4, 0xa0522d, 0, 0, 0, obs, 0.3); const ob = obs.children[0];
  return { g, top, bot, tc, bc, cry, obs, ob, i: -1 };
}
function placeCol(c, i) {
  const o = genCol(i); c.i = i; c.g.position.x = i;
  c.top.position.y = o.top + 15; c.bot.position.y = o.bot - 15; c.tc.position.y = o.top + 0.1; c.bc.position.y = o.bot - 0.1;
  const s = Math.sin(i * 12.9898) * 43758.5453, fr = s - Math.floor(s);
  c.cry.visible = fr < 0.18; c.cry.position.set(0, fr < 0.09 ? o.top + 0.1 : o.bot - 0.1, 1.6); c.cry.scale.set(0.8, 1.6 + fr * 6, 0.8); c.cry.rotation.z = fr < 0.09 ? Math.PI : 0;
  c.obs.visible = !!o.obs; if (o.obs) { c.obs.position.y = (o.obs.y0 + o.obs.y1) / 2; c.ob.scale.set(1, o.obs.y1 - o.obs.y0, 1); }
  if (i > 30 && fr > 0.982 && !o.obs) { gems.push(makeGem(G0, i, o.c + rand(-o.gap * 0.25, o.gap * 0.25))); }
}
function makeGem(G, x, y) { const g = M.gem(0xffd23f); g.scale.setScalar(0.9); g.position.set(x, y, 0); G.scene.add(g); return g; }
function makeCopter(G) {
  const g = new G.T.Group(); G.scene.add(g);
  rbox(G, 2.2, 1.2, 1.2, 0xff4f6a, 0, 0, 0, g, 0.45); rbox(G, 1.6, 0.4, 1.0, 0xffd23f, -0.1, -0.45, 0, g, 0.15);
  const gl = new G.T.Mesh(new G.T.SphereGeometry(0.62, 16, 12), mat(G, 0x9fe3ff, { transparent: true, opacity: 0.55, roughness: 0.05, metalness: 0.2 })); gl.position.set(0.55, 0.12, 0); gl.scale.set(1, 0.9, 0.95); g.add(gl);
  const pilot = new G.T.Group(); pilot.position.set(0.45, -0.1, 0); g.add(pilot); rbox(G, 0.45, 0.45, 0.45, 0xffd9b0, 0, 0.2, 0, pilot, 0.15); rbox(G, 0.5, 0.18, 0.5, 0x3d7bff, 0, 0.45, 0, pilot, 0.08);
  const f = M.face(pilot, 0.2, 0.0, 0.32, { cheeks: false }); f.rotation.y = Math.PI / 2; f.position.set(0.23, 0.2, 0);
  rbox(G, 2.2, 0.32, 0.32, 0xff4f6a, -1.8, 0.2, 0, g, 0.12); rbox(G, 0.3, 0.8, 0.2, 0xffd23f, -2.8, 0.5, 0, g, 0.08);
  trot = new G.T.Group(); trot.position.set(-2.85, 0.45, 0.2); g.add(trot); for (const r of [0, Math.PI / 2]) { const b = pbox(G, 0.08, 1.0, 0.04, 0x333344, 0, 0, 0, trot); b.rotation.z = r; }
  rbox(G, 0.18, 0.4, 0.18, 0x333344, 0, 0.75, 0, g, 0.05);
  rotor = new G.T.Group(); rotor.position.y = 0.95; g.add(rotor); for (const r of [0, Math.PI / 2]) { const b = rbox(G, 4.2, 0.06, 0.26, 0x2a2a38, 0, 0, 0, rotor, 0.03); b.rotation.y = r; }
  const disc = new G.T.Mesh(new G.T.CircleGeometry(2.1, 24), mat(G, 0xffffff, { basic: 1, transparent: true, opacity: 0.12, depthWrite: false })); disc.rotation.x = -Math.PI / 2; rotor.add(disc);
  for (const z of [-0.5, 0.5]) { rbox(G, 2.0, 0.1, 0.1, 0x333344, 0, -0.95, z, g, 0.04); for (const x of [-0.5, 0.5]) rbox(G, 0.08, 0.4, 0.08, 0x333344, x, -0.75, z, g, 0.03); }
  const lamp = rbox(G, 0.2, 0.2, 0.2, 0xfff6c0, 1.15, -0.25, 0, g, 0.06, { emissive: 0xfff0a0, emissiveIntensity: 1 });
  return g;
}
function fit(G) { const v = G.camera.fov * Math.PI / 360; const hf = Math.atan(Math.tan(v) * G.aspect); const D = Math.max(11.5 / Math.tan(v), (G.aspect < 0.8 ? 8.5 : 13) / Math.tan(hf)); HH = D * Math.tan(v); HW = D * Math.tan(hf); G.camera.userData.D = D; }
function crash(G) { if (crashed) return; crashed = 1.1; burst(G, C.x, C.y, 0, 0xff4f6a, 24, 8, 0.25, 1, 10); burst(G, C.x, C.y, 0, 0xffd23f, 16, 6, 0.2, 0.8, 8); burst(G, C.x, C.y, 0, 0x555566, 12, 4, 0.3, 1.2, -1); cop.visible = false; say('CRASH!', 1); G.fx.sfx('boom'); G.fx.shake(1.6); G.fx.flash('#ff4f6a', 0.4); G.fx.buzz(150); }
function reset(G) {
  data.clear(); gen = { c: 0, slope: 0, nextObs: 50 }; for (const g of gems) G.scene.remove(g); gems = [];
  C = { x: 0, y: 0, vy: 0, sp: 10 }; cols.forEach((c, k) => placeCol(c, k - 25)); cop.visible = true; cop.rotation.set(0, 0, 0);
}
const OPT = {
  id: 'cavecopter', title: 'Cave Copter', sky: 0x1a1030, shadows: false, fog: [40, 90],
  howto: 'Hold anywhere (or hold Space / ▲) to climb, let go to drop. Dodge the cave walls and boulders as the cave narrows.<br>Grab gold gems for bonus points! Skim close to walls for <b>CLOSE CALL</b> bonuses — chain them!',
  keys: '[Space] / [W] / [↑] hold to climb',
  padR: ['act'],
  init(G) {
    const { T } = G; G0 = G; say = banner();
    const c = document.createElement('canvas'); c.width = 64; c.height = 256; const x = c.getContext('2d'); const gr = x.createLinearGradient(0, 0, 0, 256); gr.addColorStop(0, '#1a0f2e'); gr.addColorStop(0.5, '#3a2260'); gr.addColorStop(1, '#140c24'); x.fillStyle = gr; x.fillRect(0, 0, 64, 256);
    for (let i = 0; i < 40; i++) { x.fillStyle = `rgba(127,243,255,${Math.random() * 0.4})`; x.fillRect(Math.random() * 64, Math.random() * 256, 2, 2); }
    const tx = new T.CanvasTexture(c); tx.colorSpace = T.SRGBColorSpace; tx.wrapS = 1000; tx.repeat.set(8, 1);
    bgMesh = new T.Mesh(new T.PlaneGeometry(260, 60), new T.MeshBasicMaterial({ map: tx, fog: false })); bgMesh.position.z = -14; G.scene.add(bgMesh);
    for (let i = 0; i < NCOL; i++) cols.push(makeCol(G));
    cop = makeCopter(G); cop.scale.setScalar(0.85);
    const cv = G.renderer.domElement;
    cv.addEventListener('pointerdown', () => { hold = true; }); addEventListener('pointerup', () => { hold = false; }); addEventListener('pointercancel', () => { hold = false; });
    G.onResize = () => fit(G); fit(G); reset(G);
    window.__test = { S: () => ({ C, data, crashed }), hold(v) { hold = v; } };
  },
  start(G) { score = 0; dist = 0; bonus = 0; nearCd = 0; nearChain = 0; nearT = 0; crashed = 0; hold = false; fxClear(); reset(G); say('HOLD TO CLIMB', 1.2); },
  idle(G, dt, t) { fxStep(dt); rotor.rotation.y += dt * 25; trot.rotation.z += dt * 30; cop.position.set(C.x, C.y + Math.sin(t * 2) * 0.6, 0); G.camera.position.set(C.x + HW * 0.4, 0, G.camera.userData.D); G.camera.lookAt(C.x + HW * 0.4, 0, 0); },
  update(G, dt, t) {
    fxStep(dt); rotor.rotation.y += dt * 30; trot.rotation.z += dt * 36;
    { const cm = cols[0] && cols[0].cry.material; if (cm) cm.emissiveIntensity = 0.7 + 0.5 * Math.sin(t * 3); }
    if (crashed) { crashed -= dt; if (crashed <= 0) return G.over(score, `Crashed after ${Math.floor(dist)} m`); G.setScore(score, `${score} m`); return; }
    const up = hold || G.held('act') || G.held('up');
    C.vy += (up ? 30 : -24) * dt; C.vy = Math.max(-13, Math.min(11, C.vy)); C.y += C.vy * dt;
    C.sp = Math.min(21, 10 + dist * 0.006); C.x += C.sp * dt; dist += C.sp * dt;
    cop.position.set(C.x, C.y, 0); cop.rotation.z = C.vy * 0.03 - 0.08;
    smokeT -= dt; if (smokeT <= 0) { smokeT = 0.05; burst(G, C.x - 2, C.y + 0.1, 0, up ? 0xc0c8d8 : 0x8890a0, 1, 0.6, 0.35, 0.6, -0.5); }
    // recycle columns
    const first = Math.floor(C.x - HW * 0.6 - 4);
    for (const c of cols) if (c.i < first) placeCol(c, c.i + NCOL);
    for (const k of data.keys()) if (k < first - 5) data.delete(k);
    // collision
    for (let i = Math.floor(C.x - 1.1); i <= Math.ceil(C.x + 1.1); i++) { const o = genCol(i); if (Math.abs(i - C.x) > 1.3) continue;
      if (C.y + 0.6 > o.top - 0.1 || C.y - 0.6 < o.bot + 0.15) { crash(G); break; }
      if (o.obs && Math.abs(i - C.x) < 1.4 && C.y + 0.5 > o.obs.y0 && C.y - 0.5 < o.obs.y1) { crash(G); break; } }
    // near-miss bonus: skim a wall or boulder without touching it
    nearCd -= dt; nearT -= dt; if (nearT < 0) nearChain = 0;
    if (!crashed && nearCd <= 0 && dist > 30) { const o = genCol(Math.round(C.x)); let cl = Math.min(o.top - 0.1 - (C.y + 0.6), (C.y - 0.6) - (o.bot + 0.15));
      if (o.obs) cl = Math.min(cl, Math.max(o.obs.y0 - (C.y + 0.5), (C.y - 0.5) - o.obs.y1));
      if (cl > 0 && cl < 0.55) { nearCd = 0.7; nearChain++; nearT = 2.5; const b = 5 * Math.min(5, nearChain); bonus += b; G.fx.sfx(nearChain > 2 ? 'combo' : 'select'); G.fx.pop('CLOSE! +' + b, C.x, C.y + 1.5, 0, '#7ff3ff'); if (nearChain > 1) G.fx.combo(nearChain); } }
    for (let i = gems.length - 1; i >= 0; i--) { const g = gems[i]; g.rotation.y += dt * 3; g.scale.setScalar(0.9 + Math.sin(t * 6 + i) * 0.12); if (Math.hypot(g.position.x - C.x, g.position.y - C.y) < 1.4) { bonus += 50; burst(G, g.position.x, g.position.y, 0, 0xffd23f, 14, 5, 0.14, 0.6, 0); G.fx.sfx('coin'); G.fx.pop('+50', g.position.x, g.position.y + 1, 0, '#ffd23f'); G.scene.remove(g); gems.splice(i, 1); } else if (g.position.x < first) { G.scene.remove(g); gems.splice(i, 1); } }
    const cx = C.x + HW * (G.aspect < 0.8 ? 0.6 : 0.4); G.camera.position.set(cx, C.y * 0.25, G.camera.userData.D); G.camera.lookAt(cx, C.y * 0.25, 0); bgMesh.position.x = cx * 0.7;
    score = Math.floor(dist) + bonus; G.setScore(score, `${score} m`);
    window.__dbg = { dist: Math.floor(dist), y: +C.y.toFixed(1), bonus, nearChain };
  },
};
game(OPT); simHook(OPT);
