// Blast Grid — solo bomber maze: blow up crates, pop every monster critter, then find the exit.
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
const E = 0, WALL = 1, CRATE = 2;
let kcombo = 0, kcT = 0, G0, say, C, R, grid, crates, pillarMesh, floorMesh, wallGrp, P, pm, mons, bombs, fires, items, firePool = [], exitCell, exitObj, score, lives, level, maxB, range, speed, deadT, clearT, touchDir = null, padEl, bombBtn, crateMat, crateGeo, inv;
const ix = (c, r) => r * C + c, wx = c => c - (C - 1) / 2, wz = r => r - (R - 1) / 2;
const MON = [
  { name: 'Blobble', c: 0x7cff4f, sp: 1.6, pts: 100, smart: 0 },
  { name: 'Zippo', c: 0xff8a1a, sp: 2.6, pts: 200, smart: 0.15 },
  { name: 'Spiker', c: 0xb05cff, sp: 2.1, pts: 400, smart: 0.6 },
];
function solid(c, r, forMon) {
  if (c < 0 || r < 0 || c >= C || r >= R) return true; const g = grid[ix(c, r)]; if (g !== E) return true;
  if (bombs.some(b => b.c === c && b.r === r)) { if (forMon) return true; const pc = Math.round(P.x), pr = Math.round(P.z); return !(pc === c && pr === r); }
  return false;
}
function makeCrateTex(G) {
  const cv = document.createElement('canvas'); cv.width = cv.height = 64; const x = cv.getContext('2d'); x.fillStyle = '#c58a4a'; x.fillRect(0, 0, 64, 64);
  for (let i = 0; i < 6; i++) { x.fillStyle = `rgba(90,50,20,${0.15 + Math.random() * 0.2})`; x.fillRect(0, i * 11 + 2, 64, 2); }
  x.strokeStyle = '#7a4a1f'; x.lineWidth = 7; x.strokeRect(3, 3, 58, 58); x.beginPath(); x.moveTo(6, 6); x.lineTo(58, 58); x.stroke();
  const t = new G.T.CanvasTexture(cv); t.colorSpace = G.T.SRGBColorSpace; return t;
}
function buildLevel(G) {
  const { T } = G; const port = G.aspect < 0.8; C = port ? 11 : 15; R = port ? 13 : 11;
  [floorMesh, pillarMesh, wallGrp].forEach(o => o && G.scene.remove(o)); crates && crates.forEach(m => m && G.scene.remove(m)); items && items.forEach(i => G.scene.remove(i.g)); mons && mons.forEach(m => G.scene.remove(m.g)); bombs && bombs.forEach(b => G.scene.remove(b.g)); if (exitObj) G.scene.remove(exitObj);
  grid = new Array(C * R).fill(E); crates = new Array(C * R).fill(null); items = []; mons = []; bombs = []; fires = []; firePool.forEach(f => f.visible = false);
  for (let r = 0; r < R; r++) for (let c = 0; c < C; c++) if (r === 0 || c === 0 || r === R - 1 || c === C - 1 || (r % 2 === 0 && c % 2 === 0)) grid[ix(c, r)] = WALL;
  const safe = (c, r) => c + r <= 3 && c <= 2 && r <= 2 || (c === 1 && r <= 3) || (r === 1 && c <= 3);
  const dens = Math.min(0.62, 0.45 + level * 0.03), freeCells = [];
  for (let r = 1; r < R - 1; r++) for (let c = 1; c < C - 1; c++) { if (grid[ix(c, r)] !== E || safe(c, r)) continue; if (Math.random() < dens) grid[ix(c, r)] = CRATE; else freeCells.push([c, r]); }
  // floor
  const fc = document.createElement('canvas'); fc.width = fc.height = 64; const fx = fc.getContext('2d'); fx.fillStyle = '#5cc85a'; fx.fillRect(0, 0, 64, 64); fx.fillStyle = '#52b850'; fx.fillRect(0, 0, 32, 32); fx.fillRect(32, 32, 32, 32);
  for (let i = 0; i < 30; i++) { fx.fillStyle = 'rgba(255,255,255,0.08)'; fx.fillRect(Math.random() * 64, Math.random() * 64, 2, 4); }
  const ft = new T.CanvasTexture(fc); ft.colorSpace = T.SRGBColorSpace; ft.wrapS = ft.wrapT = 1000; ft.repeat.set(C / 2, R / 2); ft.magFilter = 1003;
  floorMesh = new T.Mesh(new T.PlaneGeometry(C, R), new T.MeshStandardMaterial({ map: ft, roughness: 0.9 })); floorMesh.rotation.x = -Math.PI / 2; floorMesh.receiveShadow = true; G.scene.add(floorMesh);
  // pillars + border as one instanced mesh
  const wallCells = []; for (let r = 0; r < R; r++) for (let c = 0; c < C; c++) if (grid[ix(c, r)] === WALL) wallCells.push([c, r]);
  pillarMesh = new T.InstancedMesh(rgeo(G, 0.98, 1, 0.98, 0.12, 1), new T.MeshStandardMaterial({ color: 0xffffff, roughness: 0.75 }), wallCells.length);
  const m4 = new T.Matrix4(), col = new T.Color(); wallCells.forEach(([c, r], i) => { const edge = r === 0 || c === 0 || r === R - 1 || c === C - 1; m4.makeTranslation(wx(c), edge ? 0.6 : 0.5, wz(r)); if (edge) m4.scale(new T.Vector3(1, 1.2, 1)); pillarMesh.setMatrixAt(i, m4); pillarMesh.setColorAt(i, col.setHex(edge ? 0x9a8cc0 : pick([0xc8cede, 0xbcc3d4, 0xd2d8e6]))); });
  G.shade(pillarMesh); G.scene.add(pillarMesh);
  wallGrp = new T.Group(); G.scene.add(wallGrp);
  for (let i = 0; i < 26; i++) { const a = rand(0, 6.283), rr = Math.max(C, R) * 0.5 + rand(2, 8); const k = Math.random(); const o = k < 0.5 ? M.tree({}) : k < 0.8 ? M.bush({}) : M.rock({ r: rand(0.5, 1) }); o.position.set(Math.cos(a) * rr * (C / Math.max(C, R)) * 1.3, 0, Math.sin(a) * rr * (R / Math.max(C, R)) * 1.3); if (Math.abs(o.position.x) < C / 2 + 1 && Math.abs(o.position.z) < R / 2 + 1) continue; wallGrp.add(o); }
  const gr = new T.Mesh(new T.PlaneGeometry(120, 120), new T.MeshStandardMaterial({ color: 0x3f9a44, roughness: 1 })); gr.rotation.x = -Math.PI / 2; gr.position.y = -0.02; wallGrp.add(gr);
  // crates
  const crIdx = []; for (let i = 0; i < C * R; i++) if (grid[i] === CRATE) { const c = i % C, r = (i / C) | 0; const m = new T.Mesh(crateGeo, crateMat); m.position.set(wx(c), 0.44, wz(r)); m.rotation.y = pick([0, Math.PI / 2]); G.shade(m); G.scene.add(m); crates[i] = m; crIdx.push(i); }
  // hide exit + power-ups under crates
  crIdx.sort(() => Math.random() - 0.5); const far = crIdx.slice().sort((a, b) => ((b % C) + (b / C | 0)) - ((a % C) + (a / C | 0)));
  exitCell = far[Math.floor(rand(0, Math.min(8, far.length)))]; exitObj = makeExit(G); exitObj.position.set(wx(exitCell % C), 0.02, wz(exitCell / C | 0)); exitObj.visible = false;
  const hidden = {}; let k = 0; for (const i of crIdx) { if (i === exitCell) continue; if (k < 3) hidden[i] = 'bomb'; else if (k < 6) hidden[i] = 'fire'; else if (k < 7 + (level > 2 ? 1 : 0)) hidden[i] = 'speed'; else break; k++; } G0.hidden = hidden;
  // monsters on free cells far from start
  const n = Math.min(9, 3 + level), spots = freeCells.filter(([c, r]) => c + r > 6).sort(() => Math.random() - 0.5);
  for (let i = 0; i < n && i < spots.length; i++) { const t = level < 2 ? 0 : level < 4 ? (Math.random() < 0.35 ? 1 : 0) : pick([0, 1, 1, 2, 2]); mons.push(makeMon(G, t, ...spots[i])); }
  P = { x: 1, z: 1, face: 0, walk: 0 }; deadT = 0; clearT = 0; inv = 2;
  const p = G.aspect < 0.8; const d = fitCam(G, C / 2, R / 2, p ? 0.5 : 0.8, 0, 0, p ? 1.6 : 0.6, p ? 1.08 : 1.16); G.sunFollow(0, 0);
}
function makeExit(G) {
  const g = new G.T.Group(); G.scene.add(g);
  rbox(G, 0.9, 0.08, 0.9, 0x2a2050, 0, 0.04, 0, g, 0.03);
  const ring = new G.T.Mesh(new G.T.TorusGeometry(0.34, 0.07, 8, 20), mat(G, 0x7ff3ff, { emissive: 0x2aa0c0, emissiveIntensity: 1 })); ring.rotation.x = -Math.PI / 2; ring.position.y = 0.12; g.add(ring);
  const core = new G.T.Mesh(new G.T.CircleGeometry(0.3, 20), mat(G, 0x7ff3ff, { basic: 1, transparent: true, opacity: 0.4 })); core.rotation.x = -Math.PI / 2; core.position.y = 0.1; g.add(core);
  for (const s of [-1, 1]) rbox(G, 0.14, 0.9, 0.14, 0xc0c8d8, s * 0.4, 0.45, -0.38, g, 0.04);
  const sign = rbox(G, 0.95, 0.3, 0.08, 0x21d4c4, 0, 0.95, -0.38, g, 0.05, { emissive: 0x108070, emissiveIntensity: 0.6 });
  g.userData.ring = ring; g.userData.core = core; return g;
}
function makePlayer(G) {
  const g = new G.T.Group(); G.scene.add(g); const b = new G.T.Group(); g.add(b);
  rbox(G, 0.52, 0.42, 0.42, 0x3d7bff, 0, 0.36, 0, b, 0.14);
  rbox(G, 0.56, 0.08, 0.46, 0xffd23f, 0, 0.3, 0, b, 0.03);
  const head = new G.T.Group(); head.position.y = 0.78; b.add(head);
  rbox(G, 0.5, 0.46, 0.46, 0xffffff, 0, 0, 0, head, 0.18);
  rbox(G, 0.38, 0.26, 0.04, 0xffd9b0, 0, -0.01, 0.23, head, 0.08); M.face(head, -0.02, 0.25, 0.3, { cheeks: true });
  rbox(G, 0.06, 0.24, 0.06, 0xd0d4e0, 0, 0.34, 0, head, 0.02); const ball = new G.T.Mesh(new G.T.SphereGeometry(0.09, 10, 8), mat(G, 0xff4f6a, { emissive: 0xc02040, emissiveIntensity: 0.6 })); ball.position.y = 0.5; head.add(ball);
  const feet = []; for (const s of [-1, 1]) { feet.push(rbox(G, 0.2, 0.14, 0.26, 0xff4f6a, s * 0.14, 0.07, 0.03, b, 0.05)); rbox(G, 0.14, 0.14, 0.14, 0xffffff, s * 0.32, 0.4, 0.02, b, 0.05); }
  blob(G, 0.36, g, 0.3); g.userData.feet = feet; g.userData.b = b; return g;
}
function makeMon(G, t, c, r) {
  const T0 = MON[t]; const g = new G.T.Group(); G.scene.add(g); let body;
  if (t === 0) { body = M.blob(T0.c, { s: 0.36, cheeks: true }); g.add(body); }
  else if (t === 1) { body = new G.T.Group(); g.add(body); const m = M.creep(T0.c, 0.85); m.position.y = 0.12; body.add(m); for (const s of [-1, 1]) { const w = rbox(G, 0.36, 0.05, 0.22, 0xffc070, s * 0.4, 0.5, 0, body, 0.02); w.rotation.z = s * 0.4; (g.userData.wings = g.userData.wings || []).push(w); } }
  else { body = new G.T.Group(); g.add(body); rbox(G, 0.6, 0.55, 0.6, T0.c, 0, 0.36, 0, body, 0.16); M.face(body, 0.42, 0.31, 0.5, { brows: true, cheeks: false }); for (const [x, y, z] of [[0, 0.7, 0], [0.33, 0.4, 0], [-0.33, 0.4, 0], [0, 0.4, -0.33], [0.2, 0.68, 0.15], [-0.2, 0.68, 0.15]]) { const s = new G.T.Mesh(_geo.spk || (_geo.spk = new G.T.ConeGeometry(0.08, 0.22, 6)), mat(G, 0xffffff)); s.position.set(x, y, z); s.lookAt(x * 4, y * 2 + 0.2, z * 4); s.rotateX(Math.PI / 2); body.add(s); } }
  blob(G, 0.33, g, 0.3); G.shade(g); g.position.set(wx(c), 0, wz(r));
  return { g, body, t, c, r, x: c, z: r, dc: 0, dr: 0, sp: T0.sp * (1 + level * 0.03), pts: T0.pts, smart: T0.smart };
}
function dropBomb(G) {
  if (deadT || clearT) return; const c = Math.round(P.x), r = Math.round(P.z);
  if (bombs.length >= maxB || bombs.some(b => b.c === c && b.r === r) || grid[ix(c, r)] !== E) return;
  const g = new G.T.Group(); G.scene.add(g); const s = new G.T.Mesh(_geo.bomb || (_geo.bomb = new G.T.SphereGeometry(0.34, 18, 12)), mat(G, 0x22263a, { roughness: 0.3, metalness: 0.4 })); s.position.y = 0.36; g.add(s);
  rbox(G, 0.16, 0.12, 0.16, 0x8890a0, 0, 0.72, 0, g, 0.04); const fuse = rbox(G, 0.05, 0.16, 0.05, 0xc89060, 0.04, 0.84, 0, g, 0.02); fuse.rotation.z = -0.4;
  const sp = new G.T.Mesh(_geo.spark || (_geo.spark = new G.T.SphereGeometry(0.08, 8, 6)), mat(G, 0xffd23f, { basic: 1 })); sp.position.set(0.09, 0.93, 0); g.add(sp);
  const shine = new G.T.Mesh(_geo.bsh || (_geo.bsh = new G.T.SphereGeometry(0.08, 8, 6)), mat(G, 0xffffff, { basic: 1, transparent: true, opacity: 0.6 })); shine.position.set(-0.13, 0.5, 0.22); g.add(shine);
  blob(G, 0.36, g, 0.3); g.position.set(wx(c), 0, wz(r)); bombs.push({ g, s, sp, c, r, t: 2.3, range }); G.fx.sfx('tap');
}
function fireAt(G, c, r) {
  let f = firePool.find(f => !f.visible); if (!f) { f = new G.T.Mesh(_geo.fire || (_geo.fire = new G.T.BoxGeometry(0.94, 0.6, 0.94)), mat(G, 0xffa020, { basic: 1, transparent: true, opacity: 0.85, depthWrite: false })); G.scene.add(f); firePool.push(f); }
  f.visible = true; f.position.set(wx(c), 0.35, wz(r)); f.scale.set(1, 1, 1); fires.push({ m: f, c, r, t: 0.55 });
}
function explode(G, b) {
  bombs.splice(bombs.indexOf(b), 1); G.scene.remove(b.g); fireAt(G, b.c, b.r); G.fx.sfx('boom'); G.fx.shake(0.45); burst(G, wx(b.c), 0.5, wz(b.r), 0xffd23f, 12, 6, 0.2, 0.5, 4); burst(G, wx(b.c), 0.5, wz(b.r), 0x555566, 6, 3, 0.25, 0.8, -1);
  for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) for (let k = 1; k <= b.range; k++) {
    const c = b.c + dc * k, r = b.r + dr * k, g = grid[ix(c, r)]; if (g === WALL) break;
    fireAt(G, c, r);
    if (g === CRATE) { breakCrate(G, c, r); break; }
    const ob = bombs.find(o => o.c === c && o.r === r); if (ob) { ob.t = Math.min(ob.t, 0.06); }
    const it = items.find(i => i.c === c && i.r === r && i.age > 0.6); if (it) { G.scene.remove(it.g); items.splice(items.indexOf(it), 1); }
  }
}
function breakCrate(G, c, r) {
  const i = ix(c, r); grid[i] = E; G.scene.remove(crates[i]); crates[i] = null; score += 10; G.fx.sfx('hit');
  burst(G, wx(c), 0.5, wz(r), 0xc58a4a, 10, 4, 0.16, 0.7, 8);
  if (i === exitCell) { exitObj.visible = true; say('EXIT FOUND!', 1); G.fx.sfx('power'); }
  const h = G0.hidden[i]; if (h) {
    const col = { bomb: 0x3d7bff, fire: 0xff4f2a, speed: 0x21d4c4 }[h]; const g = new G.T.Group(); G.scene.add(g);
    rbox(G, 0.6, 0.6, 0.6, col, 0, 0.42, 0, g, 0.16, { emissive: col, emissiveIntensity: 0.45 });
    const ic = h === 'bomb' ? new G.T.Mesh(_geo.ib || (_geo.ib = new G.T.SphereGeometry(0.17, 12, 8)), mat(G, 0x22263a)) : h === 'fire' ? new G.T.Mesh(_geo.ifl || (_geo.ifl = new G.T.ConeGeometry(0.15, 0.36, 8)), mat(G, 0xffd23f, { emissive: 0xc08000 })) : new G.T.Mesh(_geo.isp || (_geo.isp = new G.T.TorusGeometry(0.13, 0.05, 6, 12)), mat(G, 0xffffff));
    ic.position.y = 0.82; g.add(ic); g.position.set(wx(c), 0, wz(r)); items.push({ g, c, r, type: h, age: 0 });
  }
}
function killMon(G, m) { mons.splice(mons.indexOf(m), 1); G.scene.remove(m.g); score += m.pts; kcombo = kcT > 0 ? kcombo + 1 : 1; kcT = 0.9; const bonus = kcombo > 1 ? 50 * kcombo : 0; score += bonus; G.fx.sfx(kcombo > 1 ? 'combo' : 'coin'); G.fx.pop('+' + (m.pts + bonus), wx(m.c), 1.2, wz(m.r), kcombo > 1 ? '#ff4f9a' : '#ffd23f'); if (kcombo > 1) G.fx.combo(kcombo); burst(G, wx(m.c), 0.5, wz(m.r), MON[m.t].c, 18, 5, 0.18, 0.8, 5); burst(G, wx(m.c), 0.7, wz(m.r), 0xffffff, 6, 3, 0.1, 0.5, 2); if (!mons.length) { say(exitObj.visible ? 'ALL CLEAR — TO THE EXIT!' : 'ALL CLEAR — FIND THE EXIT!', 1.6); } }
function hurt(G) {
  if (deadT || inv > 0 || clearT) return; lives--; deadT = 1.8; G.fx.sfx('hurt'); G.fx.shake(1); G.fx.flash('#ff4f5e', 0.35); G.fx.buzz(150); pm.visible = false; burst(G, wx(P.x), 0.5, wz(P.z), 0x3d7bff, 22, 6, 0.2, 0.9, 6); burst(G, wx(P.x), 0.6, wz(P.z), 0xffd23f, 10, 5, 0.14, 0.7, 4);
  say(lives > 0 ? 'OUCH!' : 'GAME OVER', 1.2);
}
function monStep(G, m, dt) {
  const tgtX = m.c + m.dc, tgtZ = m.r + m.dr; const atC = Math.abs(m.x - m.c) < 0.001 && Math.abs(m.z - m.r) < 0.001;
  if (atC) {
    const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]].filter(([dc, dr]) => !solid(m.c + dc, m.r + dr, true) && !fires.some(f => f.c === m.c + dc && f.r === m.r + dr));
    if (!dirs.length) { m.dc = m.dr = 0; return; }
    const pc = Math.round(P.x), pr = Math.round(P.z); let ch = null;
    if (m.smart && Math.random() < m.smart) { ch = dirs.slice().sort((a, b) => Math.hypot(m.c + a[0] - pc, m.r + a[1] - pr) - Math.hypot(m.c + b[0] - pc, m.r + b[1] - pr))[0]; }
    else { const cont = dirs.find(([dc, dr]) => dc === m.dc && dr === m.dr); const back = dirs.filter(([dc, dr]) => !(dc === -m.dc && dr === -m.dr)); ch = cont && Math.random() < 0.75 ? cont : pick(back.length ? back : dirs); }
    m.dc = ch[0]; m.dr = ch[1]; m.c += m.dc; m.r += m.dr;
  } else if (solid(m.c, m.r, true) && !(Math.round(m.x) === m.c && Math.round(m.z) === m.r)) { // a bomb appeared ahead: turn back
    m.c -= m.dc; m.r -= m.dr; m.dc = -m.dc; m.dr = -m.dr;
  }
  const s = m.sp * dt, dx = m.c - m.x, dz = m.r - m.z; const d = Math.hypot(dx, dz); if (d <= s) { m.x = m.c; m.z = m.r; } else { m.x += dx / d * s; m.z += dz / d * s; }
  m.g.position.set(wx(m.x), 0, wz(m.z)); if (m.dc || m.dr) m.g.rotation.y = Math.atan2(m.dc, m.dr);
}
function movePlayer(G, dt) {
  let dx = 0, dz = 0; const d = touchDir || (G.held('left') ? 'l' : G.held('right') ? 'r' : G.held('up') ? 'u' : G.held('down') ? 'd' : null);
  if (d === 'l') dx = -1; else if (d === 'r') dx = 1; else if (d === 'u') dz = -1; else if (d === 'd') dz = 1;
  if (!dx && !dz) { P.walk = 0; return; }
  const s = speed * dt; P.face = Math.atan2(dx, dz); P.walk += dt * 14;
  const axis = dx ? 'x' : 'z', perp = dx ? 'z' : 'x', dir = dx || dz;
  const pc = Math.round(P[perp]), off = P[perp] - pc, cur = Math.round(P[axis]);
  const cellFree = (a, p) => !(dx ? solid(a, p) : solid(p, a));
  if (Math.abs(off) > 0.02) { // corner assist: slide toward lane centre if the way ahead is open
    if (cellFree(cur + dir, pc) || Math.abs(P[axis] - cur) > 0.02) { P[perp] -= Math.sign(off) * Math.min(Math.abs(off), s); return; }
    const pc2 = pc + Math.sign(off); if (cellFree(cur + dir, pc2) && cellFree(cur, pc2)) { P[perp] += Math.sign(off) * Math.min(1 - Math.abs(off), s); } return;
  }
  P[perp] = pc; let n = P[axis] + dir * s;
  if (!cellFree(cur + dir, pc)) n = dir > 0 ? Math.min(n, cur) : Math.max(n, cur);
  P[axis] = n;
}
function setupPad(G) {
  const touch = matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;
  padEl = document.createElement('div'); padEl.style.cssText = `position:fixed;left:14px;bottom:18px;z-index:6;width:168px;height:168px;display:${touch ? 'block' : 'none'};touch-action:none`;
  const B = (k, x, y, txt) => { const b = document.createElement('button'); b.textContent = txt; b.dataset.k = k; b.setAttribute('aria-label', k); b.style.cssText = `position:absolute;left:${x}px;top:${y}px;width:58px;height:58px;border-radius:14px;border:1px solid rgba(255,255,255,.18);background:rgba(20,27,51,.78);color:#fff;font:900 22px system-ui;touch-action:none`; padEl.appendChild(b); return b; };
  B('u', 55, 0, '▲'); B('l', 0, 55, '◀'); B('r', 110, 55, '▶'); B('d', 55, 110, '▼');
  const pick2 = e => { const r = padEl.getBoundingClientRect(); const x = e.clientX - r.left - 84, y = e.clientY - r.top - 84; if (Math.hypot(x, y) < 14) return null; return Math.abs(x) > Math.abs(y) ? (x > 0 ? 'r' : 'l') : (y > 0 ? 'd' : 'u'); };
  const show = () => padEl.querySelectorAll('button').forEach(b => b.style.background = b.dataset.k === touchDir ? 'rgba(61,123,255,.85)' : 'rgba(20,27,51,.78)');
  padEl.addEventListener('pointerdown', e => { e.preventDefault(); padEl.setPointerCapture(e.pointerId); touchDir = pick2(e); show(); });
  padEl.addEventListener('pointermove', e => { if (touchDir === null && !e.buttons && e.pointerType === 'mouse') return; if (e.buttons || e.pointerType !== 'mouse') { touchDir = pick2(e); show(); } });
  const up = () => { touchDir = null; show(); }; padEl.addEventListener('pointerup', up); padEl.addEventListener('pointercancel', up);
  bombBtn = document.createElement('button'); bombBtn.textContent = 'BOMB'; bombBtn.setAttribute('aria-label', 'bomb');
  bombBtn.style.cssText = `position:fixed;right:18px;bottom:40px;z-index:6;width:96px;height:96px;border-radius:50%;border:0;background:#ff8a1a;color:#1a0a00;font:900 20px system-ui;display:${touch ? 'block' : 'none'};touch-action:none;box-shadow:0 6px 0 #b55a00`;
  bombBtn.addEventListener('pointerdown', e => { e.preventDefault(); if (G.state === 'play') dropBomb(G); });
  const det = document.createElement('button'); det.textContent = 'BOOM'; det.setAttribute('aria-label', 'detonate');
  det.style.cssText = `position:fixed;right:124px;bottom:30px;z-index:6;width:64px;height:64px;border-radius:50%;border:0;background:#ff4f5e;color:#fff;font:900 14px system-ui;display:none;touch-action:none;box-shadow:0 5px 0 #8a1a2a`;
  det.addEventListener('pointerdown', e => { e.preventDefault(); if (G.state === 'play' && bombs.length) { const ob = bombs.reduce((a, b) => (b.t < a.t ? b : a)); ob.t = Math.min(ob.t, 0.01); } });
  document.body.append(padEl, bombBtn, det); G._det = det; G._touch = touch;
}
function hud(G) { G.setScore(score, `${score} · ♥${Math.max(0, lives)} · L${level} · ${mons.length} left`); window.__dbg = { lvl: level, lives, mons: mons.length, bombs: bombs.length, crates: grid.filter(g => g === CRATE).length, exit: exitObj.visible, maxB, range, p: [+P.x.toFixed(2), +P.z.toFixed(2)] }; }
const OPT = {
  id: 'blastgrid', title: 'Blast Grid', sky: 0x7fc8ff, shadowSize: 12,
  howto: 'Drop bombs to blast crates and pop every monster critter in the maze — then find the exit hidden under a crate.<br>Arrows / WASD to move, Space to drop a bomb, Shift / E to detonate your oldest bomb early (on phone: the d-pad, BOMB and BOOM buttons). Pop several critters in quick succession for a combo bonus. Don’t stand in the blast!',
  keys: '[WASD] / [Arrows] move · [Space] drop bomb · [Shift] / [E] detonate now',
  init(G) {
    const { T } = G; G0 = G; say = banner(); crateMat = new T.MeshStandardMaterial({ map: makeCrateTex(G), roughness: 0.8 }); crateGeo = rgeo(G, 0.88, 0.88, 0.88, 0.08, 1);
    skyDome(G, '#4aa8ff', '#d8f0ff');
    pm = makePlayer(G); G.shade(pm); level = 1; maxB = 1; range = 2; speed = 3.4; score = 0; lives = 3; buildLevel(G);
    setupPad(G); G.onPress(k => { if (k === 'act') dropBomb(G); if ((k === 'dash' || k === 'use') && bombs.length && !deadT) { const ob = bombs.reduce((a, b) => (b.t < a.t ? b : a)); ob.t = Math.min(ob.t, 0.01); } });
    G.onResize = () => { const p = G.aspect < 0.8; fitCam(G, C / 2, R / 2, p ? 0.5 : 0.8, 0, 0, p ? 1.6 : 0.6, p ? 1.08 : 1.16); };
    window.__test = { S: () => ({ P, mons, bombs, grid, C, R, fires, exitCell, items }), die() { lives = 1; inv = 0; hurt(G); }, bomb: () => dropBomb(G), dir(d) { touchDir = d; }, killAll() { [...mons].forEach(m => killMon(G, m)); }, openExit() { const c = exitCell % C, r = exitCell / C | 0; if (grid[exitCell] === CRATE) breakCrate(G, c, r); }, tp(x, z) { P.x = x; P.z = z; } };
  },
  start(G) { fxClear(); level = 1; maxB = 1; range = 2; speed = 3.4; score = 0; lives = 3; touchDir = null; buildLevel(G); pm.visible = true; say('Level 1 — pop the critters!', 1.6); },
  idle(G, dt, t) { if (G._det) G._det.style.display = 'none'; fxStep(dt); pm.position.set(wx(P.x), Math.abs(Math.sin(t * 3)) * 0.1, wz(P.z)); for (const m of mons) m.body.position.y = Math.abs(Math.sin(t * 5 + m.c)) * 0.08; if (exitObj) exitObj.userData.ring.rotation.z = t; },
  update(G, dt, t) {
    if (G._touch) { const v = G.state === 'play' ? 'block' : 'none'; if (G._det.style.display !== v) G._det.style.display = v; }
    fxStep(dt); inv -= dt; kcT -= dt;
    if (deadT) { deadT -= dt; if (deadT <= 0) { deadT = 0; if (lives <= 0) { hud(G); return G.over(score, `Reached level ${level}`); } P.x = 1; P.z = 1; inv = 2.5; pm.visible = true; } }
    else if (clearT) { clearT -= dt; pm.rotation.y += dt * 12; pm.position.y += dt * 1.5; pm.scale.setScalar(Math.max(0.01, clearT / 1.5)); if (clearT <= 0) { clearT = 0; level++; pm.scale.setScalar(1); pm.rotation.set(0, 0, 0); if (level === 3 || level === 6) maxB++; buildLevel(G); say(`Level ${level}`, 1.4); } hud(G); return; }
    else movePlayer(G, dt);
    // player visuals
    if (!deadT) { pm.position.set(wx(P.x), Math.abs(Math.sin(P.walk)) * 0.08, wz(P.z)); pm.rotation.y += ((P.face - pm.rotation.y + Math.PI * 3) % (Math.PI * 2) - Math.PI) * 0.3; pm.userData.feet.forEach((f, i) => f.position.z = 0.03 + Math.sin(P.walk + i * Math.PI) * 0.08 * (P.walk ? 1 : 0)); pm.visible = inv > 0 ? Math.sin(t * 25) > -0.2 : true; }
    // bombs
    for (const b of [...bombs]) { b.t -= dt; const pul = 1 + Math.sin(t * (b.t < 0.8 ? 30 : 12)) * 0.07; b.s.scale.setScalar(pul); b.sp.visible = Math.sin(t * 40) > 0; if (b.t <= 0 && bombs.includes(b)) explode(G, b); }
    // fires
    for (let i = fires.length - 1; i >= 0; i--) { const f = fires[i]; f.t -= dt; f.m.scale.set(0.7 + f.t, 0.5 + f.t * 1.2, 0.7 + f.t); f.m.material.color.setHex(f.t > 0.3 ? 0xffd23f : 0xff6a1a); if (f.t <= 0) { f.m.visible = false; fires.splice(i, 1); } }
    const pc = Math.round(P.x), pr = Math.round(P.z);
    if (!deadT && fires.some(f => f.c === pc && f.r === pr)) hurt(G);
    // monsters
    for (const m of [...mons]) { monStep(G, m, dt); m.body.position.y = Math.abs(Math.sin(t * 6 + m.c)) * 0.1; if (m.g.userData.wings) m.g.userData.wings.forEach((w, i) => w.rotation.z = (i ? -1 : 1) * (0.4 + Math.sin(t * 30) * 0.5));
      const mc = Math.round(m.x), mr = Math.round(m.z); if (fires.some(f => f.c === mc && f.r === mr)) { killMon(G, m); continue; }
      if (!deadT && Math.hypot(m.x - P.x, m.z - P.z) < 0.62) hurt(G); }
    // items
    for (let i = items.length - 1; i >= 0; i--) { const it = items[i]; it.age += dt; it.g.rotation.y += dt * 2; it.g.children[1].position.y = 0.82 + Math.sin(t * 4) * 0.06;
      if (!deadT && it.c === pc && it.r === pr) { if (it.type === 'bomb') { maxB = Math.min(6, maxB + 1); say('+1 BOMB', 0.8); } else if (it.type === 'fire') { range = Math.min(7, range + 1); say('+1 BLAST', 0.8); } else { speed = Math.min(5.6, speed + 0.55); say('SPEED UP', 0.8); } score += 50; G.fx.sfx('power'); burst(G, wx(pc), 0.6, wz(pr), 0xffffff, 12, 4, 0.12, 0.5, 2); G.scene.remove(it.g); items.splice(i, 1); } }
    // exit
    if (exitObj.visible) { const open = !mons.length; exitObj.userData.ring.rotation.z = t * (open ? 4 : 0.5); exitObj.userData.core.material.opacity = open ? 0.5 + Math.sin(t * 6) * 0.3 : 0.12;
      if (open && !deadT && pc === exitCell % C && pr === (exitCell / C | 0)) { clearT = 1.5; score += 500 + level * 100; say(`LEVEL ${level} CLEAR!`, 1.4); G.fx.sfx('win'); G.fx.flash('#7ff3ff', 0.3); burst(G, wx(pc), 0.8, wz(pr), 0x7ff3ff, 30, 5, 0.16, 1, -2); } }
    hud(G);
  },
};
game(OPT); simHook(OPT);
