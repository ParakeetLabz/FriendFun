// Bug Crawl — blast the segmented crawler as it winds down through the mushroom patch.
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
const CW = 15, CH = 22, ZONE = 16;
const PAL = [[0x7cff4f, 0x3fd65a], [0xffd23f, 0xff8a1a], [0x21d4c4, 0x3d7bff], [0xff7ad9, 0xb05cff], [0xff5a5a, 0xffd23f]];
const MCOL = [[0xff4f6a, 0xfff1e0], [0x8a5cff, 0xffe9c4], [0xff8a1a, 0xfff6d0], [0x21b4ff, 0xe9fbff], [0x3fd65a, 0xfff1e0]];
let pierce = 0, charge = 0, kills = 0, clouds = [], G0, say, chains, mush, mushM, player, P, bullet, spider, flea, score, lives, wave, stepT, stepDur, pause, pauseFn, upp = 0.03, drag = null, mushGrp, bugGrp;
const wx = c => c - 7, wz = r => r - 10.5, key = (x, y) => x + y * CW;
function makeMush(G, x, y) {
  const g = new G.T.Group(), [cc, sc] = MCOL[(wave - 1 + 5) % 5];
  rbox(G, 0.36, 0.42, 0.36, sc, 0, 0.21, 0, g, 0.1); const cap = rbox(G, 0.82, 0.36, 0.82, cc, 0, 0.55, 0, g, 0.16);
  for (const [a, b] of [[-0.22, 0.18], [0.2, -0.15], [0.05, 0.25]]) rbox(G, 0.16, 0.06, 0.16, 0xffffff, a, 0.74, b, g, 0.03);
  g.position.set(wx(x), 0, wz(y)); g.rotation.y = rand(-0.3, 0.3); mushGrp.add(g); mushM[key(x, y)] = g; mush[key(x, y)] = 4;
}
function hitMush(G, x, y) { const k = key(x, y); if (!mush[k]) return false; mush[k]--; const m = mushM[k]; burst(G, wx(x), 0.5, wz(y), 0xffe9c4, 4, 3, 0.1, 0.4);
  if (mush[k] <= 0) { mushGrp.remove(m); delete mush[k]; delete mushM[k]; score += 1; } else { m.scale.set(1, 0.4 + mush[k] * 0.15, 1); } return true; }
function removeMush(x, y) { const k = key(x, y); if (mushM[k]) mushGrp.remove(mushM[k]); delete mush[k]; delete mushM[k]; }
function segMesh(G, head, i) {
  const g = new G.T.Group(), [c1, c2] = PAL[(wave - 1) % 5], c = i % 2 ? c2 : c1;
  rbox(G, 0.86, 0.66, 0.86, c, 0, 0.42, 0, g, 0.28); rbox(G, 0.5, 0.08, 0.6, 0xffffff, 0, 0.77, 0, g, 0.03, { transparent: true, opacity: 0.35 });
  const legs = []; for (const s of [-1, 1]) { const l = rbox(G, 0.12, 0.3, 0.12, 0x2a2238, s * 0.32, 0.12, 0.38 * (s > 0 ? 1 : 1), g, 0.04); l.position.z = 0; l.position.x = s * 0.48; legs.push(l); }
  if (head) { M.face(g, 0.5, 0.44, 0.7, { brows: true, cheeks: true }); for (const s of [-1, 1]) { const a = rbox(G, 0.06, 0.5, 0.06, 0x2a2238, s * 0.2, 0.95, 0.2, g, 0.02); a.rotation.x = 0.4; a.rotation.z = -s * 0.3; rbox(G, 0.14, 0.14, 0.14, c2, s * 0.3, 1.18, 0.32, g, 0.06); } }
  g.userData.legs = legs; bugGrp.add(g); return g;
}
function newChain(G, len, x, dir) { const segs = []; for (let i = 0; i < len; i++) { const sx = x - dir * i; segs.push({ x: sx, y: 0, px: sx, py: -1, m: segMesh(G, i === 0, i) }); } chains.push({ segs, dir, ydir: 1 }); }
function stepChains() {
  for (const c of chains) {
    const h = c.segs[0]; const old = c.segs.map(s => [s.x, s.y]);
    let nx = h.x + c.dir, ny = h.y;
    if (nx < 0 || nx >= CW || mush[key(nx, h.y)] || h.y < 0) {
      ny = h.y + c.ydir; if (ny >= CH) { c.ydir = -1; ny = h.y - 1; } else if (c.ydir < 0 && ny < ZONE) { c.ydir = 1; ny = h.y + 1; }
      nx = h.x; c.dir = -c.dir; if (h.y < 0) ny = 0;
    }
    c.segs.forEach((s, i) => { s.px = s.x; s.py = s.y; if (i === 0) { s.x = nx; s.y = ny; } else { s.x = old[i - 1][0]; s.y = old[i - 1][1]; } });
  }
}
function killSeg(G, ci, si) {
  const c = chains[ci], s = c.segs[si]; const pts = si === 0 ? 100 : 10; score += pts; kills++; if (pierce <= 0) charge = Math.min(10, charge + 1);
  G.fx.sfx(si === 0 ? 'boom' : 'hit'); G.fx.pop('+' + pts, wx(s.x), 1, wz(s.y), si === 0 ? '#ffd23f' : '#fff'); if (si === 0) G.fx.shake(0.4); if (kills % 10 === 0) G.fx.combo(kills);
  if (charge === 10 && pierce <= 0) G.fx.toast('Laser ready — Space / Shift'); burst(G, wx(s.x), 0.5, wz(s.y), PAL[(wave - 1) % 5][si % 2], 12, 4, 0.14, 0.6);
  bugGrp.remove(s.m); if (s.y >= 0 && s.y < CH && !mush[key(s.x, s.y)] && !(Math.abs(s.x - P.x) < 1 && Math.abs(s.y - P.y) < 1)) makeMush(G, s.x, s.y);
  const A = c.segs.slice(0, si), B = c.segs.slice(si + 1); chains.splice(ci, 1);
  if (A.length) chains.push({ segs: A, dir: c.dir, ydir: c.ydir });
  if (B.length) { const b = B[0]; const d = Math.sign(b.x - b.px) || -c.dir; const g = B[0].m; bugGrp.remove(g); B[0].m = segMesh(G, true, 0); chains.push({ segs: B, dir: d, ydir: c.ydir }); }
}
function startWave(G) {
  const len = Math.min(12, 9 + wave), d = 1; newChain(G, len, 7, d);
  for (let i = 0; i < Math.min(4, wave - 2); i++) newChain(G, 1, Math.floor(rand(1, 14)), pick([-1, 1]));
  stepDur = 1 / Math.min(16, 8 + wave * 0.8); stepT = 0; say('WAVE ' + wave, 1.1);
}
function clearBugs() { for (const c of chains) for (const s of c.segs) bugGrp.remove(s.m); chains = []; }
function makePlayer(G) {
  const g = new G.T.Group(); G.scene.add(g); blob(G, 0.6, g, 0.4);
  rbox(G, 0.9, 0.3, 0.9, 0x3d7bff, 0, 0.2, 0, g, 0.12); for (const s of [-1, 1]) for (const z of [-0.3, 0.3]) { const w = new G.T.Mesh(_geo.wh || (_geo.wh = new G.T.CylinderGeometry(0.16, 0.16, 0.14, 12)), mat(G, 0x1b1d26)); w.rotation.z = Math.PI / 2; w.position.set(s * 0.5, 0.16, z); g.add(w); }
  const dome = new G.T.Mesh(new G.T.SphereGeometry(0.34, 14, 10, 0, 6.29, 0, 1.6), mat(G, 0xbfe9ff, { transparent: true, opacity: 0.5, roughness: 0.05 })); dome.position.y = 0.35; g.add(dome);
  const pilot = new G.T.Group(); pilot.position.set(0, 0.36, 0.05); g.add(pilot); rbox(G, 0.32, 0.3, 0.3, 0xffd23f, 0, 0.15, 0, pilot, 0.12); M.face(pilot, 0.17, 0.16, 0.3, { cheeks: false });
  const barrel = new G.T.Mesh(new G.T.CylinderGeometry(0.1, 0.13, 0.7, 10), mat(G, 0xd0d6e4, { metalness: 0.5, roughness: 0.3 })); barrel.rotation.x = Math.PI / 2; barrel.position.set(0, 0.45, -0.45); g.add(barrel);
  rbox(G, 0.16, 0.16, 0.1, 0xffd23f, 0, 0.45, -0.82, g, 0.04, { emissive: 0xffa000, emissiveIntensity: 0.8 });
  return g;
}
function makeSpider(G) {
  const g = new G.T.Group(); G.scene.add(g); const legs = [];
  rbox(G, 0.9, 0.5, 1.0, 0x3a2a4a, 0, 0.5, 0, g, 0.22); rbox(G, 0.6, 0.4, 0.5, 0x52406a, 0, 0.55, 0.6, g, 0.16);
  for (const s of [-1, 1]) { rbox(G, 0.14, 0.14, 0.06, 0xff3040, s * 0.14, 0.64, 0.86, g, 0.03, { emissive: 0xff0000, emissiveIntensity: 0.8 }); rbox(G, 0.08, 0.08, 0.06, 0xff3040, s * 0.26, 0.5, 0.86, g, 0.02, { emissive: 0xff0000, emissiveIntensity: 0.8 });
    for (let i = 0; i < 4; i++) { const p = new G.T.Group(); p.position.set(s * 0.4, 0.5, -0.35 + i * 0.25); g.add(p); const l = rbox(G, 0.7, 0.08, 0.08, 0x221830, s * 0.35, 0, 0, p, 0.03); rbox(G, 0.08, 0.5, 0.08, 0x221830, s * 0.68, -0.22, 0, p, 0.03); p.userData.s = s; legs.push(p); } }
  g.visible = false; g.userData.legs = legs; return g;
}
function makeFlea(G) { const g = new G.T.Group(); G.scene.add(g); rbox(G, 0.6, 0.7, 0.6, 0xff7ad9, 0, 0.5, 0, g, 0.22); M.face(g, 0.6, 0.31, 0.5, { brows: true }); for (const s of [-1, 1]) rbox(G, 0.1, 0.4, 0.4, 0xb03a8a, s * 0.32, 0.25, -0.1, g, 0.04); g.visible = false; return g; }
function fit(G) { const tilt = G.aspect < 0.8 ? 0.22 : 0.38; const d = fitCam(G, 8.2, 11.6, tilt, 0, 0, 0.3); const v = G.camera.fov * Math.PI / 360; upp = 2 * d * Math.tan(v) / innerHeight; }
function loseLife(G) { if (pause > 0) return; G.fx.sfx('hurt'); G.fx.shake(1.3); G.fx.flash('#ff3040', 0.35); G.fx.buzz(120); pierce = 0;
  lives--; burst(G, wx(P.x), 0.5, wz(P.y), 0x3d7bff, 26, 6, 0.18, 1); player.visible = false; pause = 1.6;
  pauseFn = () => { if (lives <= 0) return G.over(score, 'Overrun by bugs!');
    let left = 0; for (const c of chains) left += c.segs.length; clearBugs(); spider.visible = false; flea.visible = false; spider.on = flea.on = false;
    for (const k in mush) if (mush[k] < 4) { mush[k] = 4; mushM[k].scale.set(1, 1, 1); score += 5; }
    newChain(G, Math.max(1, left), 7, 1); P.x = 7; P.y = 20.5; player.visible = true; say('READY', 0.8); };
}
const OPT = {
  id: 'bugcrawl', title: 'Bug Crawl', sky: 0x9fd8ff, padR: ['act'],
  keys: '[WASD] / [Arrows] move (fires on its own) · [Space] / [Shift] laser when charged',
  howto: 'A giant crawler is winding through the mushroom patch!<br>Drag anywhere (or use arrow keys) to move your blaster — it fires on its own. Shoot every segment; hits leave mushrooms behind. Every 10 hits charges a LASER (Space / Shift / GO) that pierces straight through for 4 s.',
  init(G) {
    const { T } = G; G0 = G; say = banner();
    skyDome(G, '#6fb8ff', '#d9f1ff');
    const gc = document.createElement('canvas'); gc.width = 15 * 16; gc.height = 22 * 16; const gx = gc.getContext('2d');
    for (let y = 0; y < 22; y++) for (let x = 0; x < 15; x++) { gx.fillStyle = y >= ZONE ? ((x + y) % 2 ? '#8a5a35' : '#7e5230') : ((x + y) % 2 ? '#6f9a3a' : '#679233'); gx.fillRect(x * 16, y * 16, 16, 16); }
    gx.fillStyle = 'rgba(255,255,255,0.5)'; gx.fillRect(0, ZONE * 16 - 2, 240, 3);
    const gt = new T.CanvasTexture(gc); gt.colorSpace = T.SRGBColorSpace; gt.magFilter = T.MathUtils ? 1003 : 1003;
    const fl = new T.Mesh(new T.PlaneGeometry(CW, CH), new T.MeshStandardMaterial({ map: gt, roughness: 1 })); fl.rotation.x = -Math.PI / 2; fl.position.set(0, 0.01, 0); G.scene.add(fl); fl.receiveShadow = true;
    rbox(G, CW + 1.4, 0.6, CH + 1.4, 0x6b4a2a, 0, -0.3, 0, null, 0.2);
    for (const sx of [-1, 1]) for (let r = 0; r < CH; r += 1) rbox(G, 0.5, 0.5 + (r % 3) * 0.15, 0.9, (r % 2) ? 0x9aa3b5 : 0x8b93a3, sx * (CW / 2 + 0.45), 0.25, wz(r), null, 0.15);
    M.ground(G.scene, 120, 120, 0x5cc85a, { y: -0.6 });
    M.scatter(G.scene, 'tree', 18, { area: [30, 30], avoid: (x, z) => Math.abs(x) < 11 && Math.abs(z) < 15, y: -0.6 });
    M.scatter(G.scene, 'flower', 50, { area: [14, 16], avoid: (x, z) => Math.abs(x) < 8.6 && Math.abs(z) < 11.6, y: -0.6 });
    M.scatter(G.scene, 'bush', 16, { area: [14, 16], avoid: (x, z) => Math.abs(x) < 9 && Math.abs(z) < 12, y: -0.6 });
    mushGrp = new T.Group(); bugGrp = new T.Group(); G.scene.add(mushGrp, bugGrp);
    player = makePlayer(G); G.shade(player); spider = makeSpider(G); flea = makeFlea(G);
    bullet = new T.Mesh(new T.CylinderGeometry(0.08, 0.08, 0.7, 6), mat(G, 0xfff27a, { basic: 1 })); bullet.rotation.x = Math.PI / 2; G.scene.add(bullet); bullet.visible = false;
    P = { x: 7, y: 20.5 }; chains = []; mush = {}; mushM = {}; wave = 1;
    for (let i = 0; i < 34; i++) { const x = Math.floor(rand(0, CW)), y = Math.floor(rand(1, ZONE + 3)); if (!mush[key(x, y)]) makeMush(G, x, y); }
    const cv = G.renderer.domElement;
    cv.addEventListener('pointerdown', e => { drag = { x: e.clientX, y: e.clientY, px: P.x, py: P.y }; });
    cv.addEventListener('pointermove', e => { if (!drag || G.state !== 'play') return; tryMove(drag.px + (e.clientX - drag.x) * upp * 1.4 - P.x, drag.py + (e.clientY - drag.y) * upp * 1.4 - P.y); });
    addEventListener('pointerup', () => drag = null); addEventListener('pointercancel', () => drag = null);
    G.onResize = () => fit(G); fit(G);
    for (let i = 0; i < 5; i++) { const c = M.cloud(); c.position.set(rand(-30, 30), rand(9, 14), rand(-30, -10)); c.scale.setScalar(rand(1.2, 2)); G.scene.add(c); clouds.push(c); }
    G.onPress(k => { if ((k === 'act' || k === 'dash') && charge >= 10 && pierce <= 0) { pierce = 4; charge = 0; G.fx.sfx('power'); G.fx.flash('#fff27a', 0.25); bullet.material = mat(G, 0xff4fd8, { basic: 1 }); bullet.scale.set(2, 1.6, 2); } });
    window.__test = { die() { lives = 1; loseLife(G); }, S: () => ({ chains, P }) };
  },
  start(G) {
    clearBugs(); for (const k in mushM) mushGrp.remove(mushM[k]); mush = {}; mushM = {}; fxClear();
    score = 0; lives = 3; wave = 1; pierce = 0; charge = 0; kills = 0; pause = 0; pauseFn = null; P.x = 7; P.y = 20.5; player.visible = true; spider.on = flea.on = false; spider.visible = flea.visible = false; spider.t = 5; bullet.on = false; bullet.visible = false;
    for (let i = 0; i < 36; i++) { const x = Math.floor(rand(0, CW)), y = Math.floor(rand(1, ZONE + 3)); if (!mush[key(x, y)]) makeMush(G, x, y); }
    startWave(G);
  },
  idle(G, dt, t) { fxStep(dt); clouds.forEach((c, i) => c.position.x = ((c.position.x + dt * (0.6 + i * 0.1) + 40) % 80) - 40); player.position.set(wx(P.x), 0, wz(P.y)); },
  update(G, dt, t) {
    fxStep(dt); clouds.forEach((c, i) => c.position.x = ((c.position.x + dt * (0.6 + i * 0.1) + 40) % 80) - 40);
    if (pierce > 0) { pierce -= dt; if (pierce <= 0) { bullet.material = mat(G, 0xfff27a, { basic: 1 }); bullet.scale.set(1, 1, 1); } }
    if (pause > 0) { pause -= dt; if (pause <= 0 && pauseFn) { const f = pauseFn; pauseFn = null; f(); } return hud(G); }
    const ix = (G.held('right') ? 1 : 0) - (G.held('left') ? 1 : 0), iy = (G.held('down') ? 1 : 0) - (G.held('up') ? 1 : 0);
    if (ix || iy) tryMove(ix * 11 * dt, iy * 11 * dt);
    player.position.set(wx(P.x), 0, wz(P.y)); player.rotation.z = -ix * 0.15;
    // bullet (auto-fire)
    if (!bullet.on) { bullet.on = true; bullet.bx = P.x; bullet.by = P.y - 0.6; }
    const prev = bullet.by; bullet.by -= 46 * dt; bullet.visible = true; bullet.position.set(wx(bullet.bx), 0.45, wz(bullet.by));
    if (bullet.by < -1) bullet.on = false;
    else { const cx = Math.round(bullet.bx);
      for (let yy = prev; yy >= bullet.by && bullet.on; yy -= 0.25) {
        const fr = stepT / stepDur;
        for (let ci = 0; ci < chains.length && bullet.on; ci++) { const c = chains[ci]; for (let si = 0; si < c.segs.length; si++) { const s = c.segs[si]; const sx = s.px + (s.x - s.px) * fr, sy = s.py + (s.y - s.py) * fr;
          if (Math.abs(sx - bullet.bx) < 0.55 && Math.abs(sy - yy) < 0.5) { killSeg(G, ci, si); if (pierce <= 0) bullet.on = false; break; } } }
        if (!bullet.on) break;
        if (spider.on && Math.abs(spider.x - bullet.bx) < 0.7 && Math.abs(spider.y - yy) < 0.6) { const d = Math.abs(spider.y - P.y), pts = d < 1.5 ? 900 : d < 3 ? 600 : 300; score += pts; say('+' + pts, 0.7); G.fx.sfx('boom'); G.fx.shake(0.7); G.fx.flash('#ffd23f', 0.2); burst(G, wx(spider.x), 0.5, wz(spider.y), 0x52406a, 20, 5, 0.15); spider.on = false; spider.visible = false; spider.t = rand(3, 6); bullet.on = false; break; }
        if (flea.on && Math.abs(flea.x - bullet.bx) < 0.6 && Math.abs(flea.y - yy) < 0.6) { flea.hp--; if (flea.hp <= 0) { score += 200; burst(G, wx(flea.x), 0.5, wz(flea.y), 0xff7ad9, 16, 5, 0.14); flea.on = false; flea.visible = false; } bullet.on = false; break; }
        const ry = Math.round(yy); if (ry >= 0 && ry < CH && hitMush(G, cx, ry)) { if (pierce <= 0) { bullet.on = false; break; } }
      } }
    // bug steps
    stepT += dt; while (stepT >= stepDur) { stepT -= stepDur; stepChains(); }
    const fr = stepT / stepDur;
    for (const c of chains) c.segs.forEach((s, i) => { const x = s.px + (s.x - s.px) * fr, y = s.py + (s.y - s.py) * fr; s.m.position.set(wx(x), Math.abs(Math.sin((t * 12) + i * 0.8)) * 0.08, wz(y));
      s.m.rotation.y = Math.atan2(s.x - s.px, s.y - s.py); s.m.userData.legs.forEach((l, k) => l.rotation.x = Math.sin(t * 20 + i + k * 3) * 0.6);
      if (Math.abs(x - P.x) < 0.75 && Math.abs(y - P.y) < 0.75 && pause <= 0) loseLife(G); });
    if (pause > 0) return hud(G);
    // spider
    if (!spider.on) { spider.t -= dt; if (spider.t <= 0) { spider.on = true; spider.visible = true; const s = Math.random() < 0.5; spider.x = s ? -1 : CW; spider.vx = (s ? 1 : -1) * (3 + wave * 0.3); spider.y = rand(ZONE, CH - 1); spider.vy = 4; } }
    else { spider.x += spider.vx * dt; spider.y += spider.vy * dt; if (spider.y > CH - 0.6) spider.vy = -Math.abs(spider.vy) * rand(0.8, 1.2); if (spider.y < ZONE - 1) spider.vy = Math.abs(spider.vy);
      if (Math.random() < dt * 0.8) spider.vy = -spider.vy;
      removeMush(Math.round(spider.x), Math.round(spider.y));
      spider.position.set(wx(spider.x), 0, wz(spider.y)); spider.rotation.y = Math.atan2(spider.vx, spider.vy); spider.userData.legs.forEach((l, k) => l.rotation.x = Math.sin(t * 22 + k) * 0.5);
      if (spider.x < -2 || spider.x > CW + 1) { spider.on = false; spider.visible = false; spider.t = rand(3, 7); }
      if (Math.hypot(spider.x - P.x, spider.y - P.y) < 0.9) loseLife(G); }
    // flea
    let zoneM = 0; for (const k in mush) if (Math.floor(k / CW) >= ZONE) zoneM++;
    if (!flea.on && wave >= 2 && zoneM < 5 && Math.random() < dt * 0.5) { flea.on = true; flea.visible = true; flea.x = Math.floor(rand(0, CW)); flea.y = -1; flea.hp = 2; }
    if (flea.on) { const py = flea.y; flea.y += (flea.hp > 1 ? 9 : 16) * dt; if (Math.floor(flea.y) !== Math.floor(py) && flea.y < CH - 1 && Math.random() < 0.3 && !mush[key(flea.x, Math.floor(flea.y))]) makeMush(G, flea.x, Math.floor(flea.y));
      flea.position.set(wx(flea.x), 0.3 + Math.abs(Math.sin(t * 18)) * 0.3, wz(flea.y)); if (flea.y > CH) { flea.on = false; flea.visible = false; }
      if (Math.abs(flea.x - P.x) < 0.7 && Math.abs(flea.y - P.y) < 0.7) loseLife(G); }
    if (!chains.length && pause <= 0) { wave++; score += 500; G.fx.sfx('power'); G.fx.pop('WAVE CLEAR +500', 0, 2, 0, '#3fd65a'); for (const k in mushM) { const m = mushM[k], [cc] = MCOL[(wave - 1) % 5]; m.children[1].material = mat(G, cc); } startWave(G); }
    hud(G);
  },
};
function tryMove(dx, dy) {
  const ok = (x, y) => { for (let yy = Math.floor(y); yy <= Math.ceil(y); yy++) for (let xx = Math.floor(x); xx <= Math.ceil(x); xx++) if (mush[key(xx, yy)] && Math.abs(xx - x) < 0.8 && Math.abs(yy - y) < 0.8) return false; return true; };
  const nx = Math.max(0, Math.min(CW - 1, P.x + dx)); if (ok(nx, P.y)) P.x = nx;
  const ny = Math.max(ZONE, Math.min(CH - 0.5, P.y + dy)); if (ok(P.x, ny)) P.y = ny;
}
function hud(G) { let n = 0; for (const c of chains) n += c.segs.length; G.setScore(score, `${score} · ♥${Math.max(0, lives)} · W${wave} · ${pierce > 0 ? 'LASER!' : charge >= 10 ? 'LASER READY' : 'laser ' + charge + '/10'}`); window.__dbg = { segs: n, chains: chains.length, lives, wave, mush: Object.keys(mush).length }; }
game(OPT); simHook(OPT);
