// Stack Drop — falling-block line puzzle in voxels.
import { game } from '../vr.js?v=1';
const C = 10, R = 20;
const SHAPES = [[[0, 1], [1, 1], [2, 1], [3, 1]], [[0, 0], [1, 0], [0, 1], [1, 1]], [[1, 0], [0, 1], [1, 1], [2, 1]], [[0, 0], [0, 1], [1, 1], [2, 1]], [[2, 0], [0, 1], [1, 1], [2, 1]], [[1, 0], [2, 0], [0, 1], [1, 1]], [[0, 0], [1, 0], [1, 1], [2, 1]]];
const COLS = [0x21d4c4, 0xffd23f, 0xb05cff, 0x3d7bff, 0xff7a1a, 0x3fd65a, 0xff4f9a];
let board, cur, layer, ghost, fall, lines, score, geo, mats, G0, nextT, holdT, canHold, combo, side, stars, frameMats, rep, bag = [];
const cells = p => p.cells.map(([x, y]) => [x + p.x, y + p.y]);
const fits = p => cells(p).every(([x, y]) => x >= 0 && x < C && y < R && (y < 0 || !board[y][x]));
const wx = x => x - C / 2 + 0.5, wy = y => R - y - 0.5;
function draw7() { if (!bag.length) bag = [0, 1, 2, 3, 4, 5, 6].sort(() => Math.random() - 0.5); return bag.pop(); }
function mk(t) { return { t, cells: SHAPES[t].map(c => c.slice()), x: 3, y: -1 }; }
function spawn(t) { cur = mk(t ?? nextT); if (t == null) nextT = draw7(); canHold = true; if (!fits(cur)) G0.over(score, 'Stacked out!'); }
function rotate(dir = 1) { if (cur.t === 1) return; const n = { ...cur, cells: cur.cells.map(([x, y]) => dir > 0 ? [2 - y, x] : [y, 2 - x]) }; for (const k of [0, -1, 1, -2, 2]) { n.x = cur.x + k; if (fits(n)) { cur = n; G0.fx.sfx('tap'); return; } } }
function move(dx, dy) { const n = { ...cur, x: cur.x + dx, y: cur.y + dy }; if (fits(n)) { cur = n; return true; } return false; }
function hold() { if (!canHold) return; const t = cur.t; if (holdT == null) { holdT = t; spawn(); } else { const h = holdT; holdT = t; spawn(h); } canHold = false; G0.fx.sfx('dash'); }
function lock() {
  for (const [x, y] of cells(cur)) { if (y < 0) { G0.over(score, 'Stacked out!'); return; } board[y][x] = cur.t + 1; }
  G0.fx.sfx('step');
  let n = 0; const rows = [];
  for (let y = R - 1; y >= 0; y--) if (board[y].every(v => v)) { rows.push(y + n); board.splice(y, 1); board.unshift(Array(C).fill(0)); n++; y++; }
  if (n) {
    combo++; const mult = Math.min(5, combo);
    const pts = [0, 100, 300, 500, 800][n] * mult; score += pts; lines += n;
    for (const ry of rows) for (let x = 0; x < C; x += 2) G0.fx.burst(wx(x), wy(ry), 0.6, COLS[(x + ry) % 7], 4, { speed: 6 });
    G0.fx.pop('+' + pts, 0, wy(rows[0]) + 1, 1, n >= 4 ? '#ffd23f' : '#fff');
    if (n >= 4) { G0.fx.sfx('boom'); G0.fx.shake(1.2); G0.fx.flash('#ffd23f', 0.3); G0.fx.toast('STACK BLAST!'); } else { G0.fx.sfx(n > 1 ? 'power' : 'coin'); G0.fx.shake(0.3 * n); }
    if (combo > 1) G0.fx.combo(combo);
    if (board.every(r => r.every(v => !v))) { score += 2000; G0.fx.toast('PERFECT CLEAR +2000'); G0.fx.sfx('win'); }
  } else combo = 0;
  G0.setScore(score); spawn();
}
function hard() { let d = 0; while (move(0, 1)) d++; score += d * 2; G0.fx.shake(0.25); lock(); }
function mini(t, ox, oy, s, grp) { if (t == null) return; for (const [x, y] of SHAPES[t]) { const b = new G0.T.Mesh(geo, mats[t]); b.scale.setScalar(s); b.position.set(ox + x * s, oy - y * s, 0); grp.add(b); } }
function draw(G) {
  G.clear(layer);
  const put = (x, y, m) => { const b = new G.T.Mesh(geo, m); b.position.set(wx(x), wy(y), 0); layer.add(b); };
  for (let y = 0; y < R; y++) for (let x = 0; x < C; x++) if (board[y][x]) put(x, y, mats[board[y][x] - 1]);
  if (G.state === 'play' && cur) { const g = { ...cur }; while (fits({ ...g, y: g.y + 1 })) g.y++; for (const [x, y] of cells(g)) if (y >= 0) put(x, y, ghost); for (const [x, y] of cells(cur)) if (y >= 0) put(x, y, mats[cur.t]); }
  G.clear(side); mini(nextT, C / 2 + 1.6, R - 2.5, 0.7, side); mini(holdT, -C / 2 - 3.7, R - 2.5, 0.7, side);
}
function label(G, txt, x, y) { const c = document.createElement('canvas'); c.width = 128; c.height = 40; const g = c.getContext('2d'); g.font = '900 26px system-ui'; g.fillStyle = '#98a3c7'; g.textAlign = 'center'; g.fillText(txt, 64, 28); const t = new G.T.CanvasTexture(c); const s = new G.T.Sprite(new G.T.SpriteMaterial({ map: t, transparent: true })); s.scale.set(3, 0.95, 1); s.position.set(x, y, 0); G.scene.add(s); }
game({
  id: 'blockdrop', title: 'Stack Drop', sky: 0x101530, swipe: true,
  keys: '[←] [→] move · [↑] / [E] rotate · [Q] rotate back · [↓] soft drop · [Space] hard drop · [Shift] hold',
  howto: 'Fill rows to clear them. Clear rows back-to-back for a combo multiplier (up to ×5)!<br>◀ ▶ move · ▲ rotate · ▼ soft drop · GO / Space hard drop · Shift = hold piece.<br>Swipe left/right, swipe up = rotate, swipe down = drop, tap = rotate.',
  padL: ['left', 'right'], padR: ['up', 'down', 'act'],
  init(G) {
    const { T } = G; G0 = G;
    geo = new T.BoxGeometry(0.94, 0.94, 0.94); mats = COLS.map(c => new T.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 0.18, roughness: 0.4 }));
    ghost = new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.15 });
    frameMats = [G.vox(C + 0.6, 0.4, 1.4, 0x2a3566, 0, -0.2, 0), G.vox(0.3, R, 1.4, 0x2a3566, -C / 2 - 0.15, R / 2, 0), G.vox(0.3, R, 1.4, 0x2a3566, C / 2 + 0.15, R / 2, 0)].map(m => { m.material.emissive = new T.Color(0x3d7bff); m.material.emissiveIntensity = 0.2; return m.material; });
    G.vox(C, R, 0.2, 0x0d1128, 0, R / 2, -0.7);
    for (let y = 1; y < R; y++) { const l = new T.Mesh(new T.PlaneGeometry(C, 0.03), new T.MeshBasicMaterial({ color: 0x24305a })); l.position.set(0, y, -0.58); G.scene.add(l); }
    G.vox(3.6, 3.6, 0.3, 0x141b33, C / 2 + 2.65, R - 3.2, -0.6); G.vox(3.6, 3.6, 0.3, 0x141b33, -C / 2 - 2.65, R - 3.2, -0.6);
    label(G, 'NEXT', C / 2 + 2.65, R - 0.6); label(G, 'HOLD', -C / 2 - 2.65, R - 0.6);
    const pg = new T.BufferGeometry(), pp = []; for (let i = 0; i < 260; i++) pp.push((Math.random() - 0.5) * 90, Math.random() * 50 - 10, -20 - Math.random() * 30);
    pg.setAttribute('position', new T.Float32BufferAttribute(pp, 3)); stars = new T.Points(pg, new T.PointsMaterial({ color: 0x9fb4ff, size: 0.25 })); G.scene.add(stars);
    layer = new T.Group(); side = new T.Group(); G.scene.add(layer, side);
    G.onResize = () => { const d = G.aspect < 0.75 ? 25 / G.aspect * 0.62 + 6 : 27; G.camera.position.set(0, R / 2 + 1, d); G.camera.lookAt(0, R / 2 - 0.5, 0); };
    G.onResize();
    rep = { k: null, t: 0 };
    G.onPress(k => { if (!cur) return; if (k === 'left') move(-1, 0); if (k === 'right') move(1, 0); if (k === 'up' || k === 'use') rotate(1); if (k === 'alt') rotate(-1); if (k === 'down') { if (move(0, 1)) score += 1; else lock(); } if (k === 'act') hard(); if (k === 'dash') hold(); if (k === 'left' || k === 'right' || k === 'down') rep = { k, t: -0.17 }; draw(G); });
    G.onTap(() => { rotate(); draw(G); });
    board = Array.from({ length: R }, () => Array(C).fill(0)); draw(G);
    window.__dbg = { get x() { return cur?.x; }, get lines() { return lines; }, get score() { return score; }, get hold() { return holdT; } };
  },
  start(G) { board = Array.from({ length: R }, () => Array(C).fill(0)); bag = []; lines = 0; score = 0; fall = 0; combo = 0; holdT = null; nextT = draw7(); spawn(); draw(G); },
  idle(G, dt, t) { stars.rotation.z = t * 0.01; },
  update(G, dt, t) {
    stars.rotation.z = t * 0.01; const pulse = 0.15 + 0.12 * Math.sin(t * 2) + Math.min(0.5, combo * 0.1); frameMats.forEach(m => m.emissiveIntensity = pulse);
    if (rep.k && G.held(rep.k)) { rep.t += dt; if (rep.t > 0.05) { rep.t = 0; if (rep.k === 'left') move(-1, 0); else if (rep.k === 'right') move(1, 0); else if (move(0, 1)) score += 1; draw(G); } } else rep.k = null;
    const sp = Math.max(0.08, 0.8 - lines * 0.03);
    fall += dt; if (fall > sp) { fall = 0; if (!move(0, 1)) lock(); draw(G); }
    G.setScore(score, `${score} · ${lines} lines`);
  },
});
