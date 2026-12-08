// Gem Swap — swap neighbouring gems to line up 3+, chain cascades, build specials. 30 moves per round.
import { game2d, block, rr, text, shade, PAL, randi } from '../vr2d.js?v=1';
const N = 8, MOVES = 30, TYPES = 6;
const COL = ['#ff4f5e', '#3d7bff', '#3fd65a', '#ffd23f', '#b05cff', '#ff8a1a'];
let grid, phase, pt, score, moves, combo, sel, cur, swapA, swapB, idleT, hint, drag, L, floats, shake, msg;

const gem = (t, s = 0, r = 0, c = 0) => ({ t, s, y: r, x: c, pop: 0 });
const at = (r, c) => (r >= 0 && r < N && c >= 0 && c < N ? grid[r][c] : null);
const same = (a, b) => a && b && a.t >= 0 && a.t === b.t;

function fill() {
  grid = [];
  for (let r = 0; r < N; r++) { grid.push([]); for (let c = 0; c < N; c++) {
    let t; do { t = randi(0, TYPES - 1); } while ((c >= 2 && grid[r][c - 1].t === t && grid[r][c - 2].t === t) || (r >= 2 && grid[r - 1][c].t === t && grid[r - 2][c].t === t));
    grid[r].push(gem(t, 0, r - N - 1, c));
  } }
  if (!findMove()) fill();
}
function runs() {
  const out = [];
  for (let r = 0; r < N; r++) for (let c = 0; c < N;) { let e = c + 1; while (e < N && same(grid[r][c], grid[r][e])) e++; if (e - c >= 3) out.push({ h: true, cells: Array.from({ length: e - c }, (_, i) => [r, c + i]) }); c = e; }
  for (let c = 0; c < N; c++) for (let r = 0; r < N;) { let e = r + 1; while (e < N && same(grid[r][c], grid[e][c])) e++; if (e - r >= 3) out.push({ h: false, cells: Array.from({ length: e - r }, (_, i) => [r + i, c]) }); r = e; }
  return out;
}
function findMove() {
  for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) for (const [dr, dc] of [[0, 1], [1, 0]]) {
    const r2 = r + dr, c2 = c + dc; if (r2 >= N || c2 >= N) continue;
    if (grid[r][c].s === 4 || grid[r2][c2].s === 4) return [[r, c], [r2, c2]];
    swapCells(r, c, r2, c2); const ok = runs().length > 0; swapCells(r, c, r2, c2);
    if (ok) return [[r, c], [r2, c2]];
  }
  return null;
}
function swapCells(r, c, r2, c2) { const t = grid[r][c]; grid[r][c] = grid[r2][c2]; grid[r2][c2] = t; }
function trySwap(a, b) {
  if (phase !== 'idle' || moves <= 0) return;
  if (Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) !== 1) return;
  swapCells(a[0], a[1], b[0], b[1]); swapA = a; swapB = b; sel = null; hint = null; idleT = 0;
  phase = 'swap'; pt = 0;
}
function afterSwap() {
  const A = at(...swapA), B = at(...swapB);
  if (A.s === 4 || B.s === 4) {
    moves--; combo = 1; const kill = new Set();
    const pr = A.s === 4 ? A : B, other = A.s === 4 ? B : A;
    if (other.s === 4) { for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) kill.add(r * N + c); }
    else { for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) if (grid[r][c].t === other.t) kill.add(r * N + c); kill.add(idx(pr)); }
    pr.s = 0; return clearSet(kill, []);
  }
  if (!runs().length) { swapCells(swapA[0], swapA[1], swapB[0], swapB[1]); phase = 'unswap'; pt = 0; shake = 0.25; window.__vr && window.__vr.fx.sfx('hurt'); return; }
  moves--; combo = 1; resolve();
}
function idx(g) { for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) if (grid[r][c] === g) return r * N + c; return -1; }
function resolve() {
  const rs = runs();
  if (!rs.length) { phase = 'idle'; swapA = swapB = null; combo = 0;
    if (moves <= 0) { phase = 'done'; setTimeout(() => window.__vr && window.__vr.over(score, score >= 3000 ? 'Dazzling round!' : 'Out of moves'), 500); return; }
    if (!findMove()) { msg = { s: 'No moves — reshuffle!', t: 1.6 }; fill(); phase = 'fall'; pt = 0; }
    return; }
  const kill = new Set(), make = [], count = {};
  rs.forEach(run => run.cells.forEach(([r, c]) => { count[r * N + c] = (count[r * N + c] || 0) + 1; kill.add(r * N + c); }));
  const used = new Set();
  const prefer = cells => { for (const s of [swapA, swapB]) if (s && cells.some(([r, c]) => r === s[0] && c === s[1])) return s; return cells[Math.floor(cells.length / 2)]; };
  for (const run of rs) {
    let p = null, s = 0;
    const cross = run.cells.find(([r, c]) => count[r * N + c] > 1);
    if (run.cells.length >= 5) { p = prefer(run.cells); s = 4; }
    else if (cross) { p = cross; s = 3; }
    else if (run.cells.length === 4) { p = prefer(run.cells); s = run.h ? 1 : 2; }
    if (p && !used.has(p[0] * N + p[1])) { used.add(p[0] * N + p[1]); make.push({ r: p[0], c: p[1], s, t: s === 4 ? -1 : grid[p[0]][p[1]].t }); }
  }
  clearSet(kill, make);
}
function clearSet(kill, make) {
  // chain-activate specials inside the cleared set
  const q = [...kill];
  while (q.length) { const i = q.pop(), r = Math.floor(i / N), c = i % N, g = grid[r][c]; if (!g || g.s <= 0) continue;
    const add = j => { if (!kill.has(j)) { kill.add(j); q.push(j); } };
    if (g.s === 1) for (let k = 0; k < N; k++) add(r * N + k);
    else if (g.s === 2) for (let k = 0; k < N; k++) add(k * N + c);
    else if (g.s === 3) { for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) if (at(r + dr, c + dc)) add((r + dr) * N + c + dc); }
    else if (g.s === 4) { const t = randi(0, TYPES - 1); for (let rr2 = 0; rr2 < N; rr2++) for (let cc = 0; cc < N; cc++) if (grid[rr2][cc].t === t) add(rr2 * N + cc); }
    g.s = -g.s; // mark as used so it won't be re-placed
  }
  const gained = kill.size * 10 * combo + make.length * 40;
  score += gained; const V = window.__vr; if (V) { V.setScore(score);
    V.fx.sfx(kill.size >= 10 ? 'boom' : make.length ? 'power' : combo > 1 ? 'combo' : 'coin'); if (combo > 1) V.fx.combo(combo); if (kill.size >= 10) { V.fx.shake(0.8); V.fx.flash('#ffffff', 0.25); }
    if (combo === 3 && moves > 0) { moves++; msg = { s: 'Cascade bonus: +1 move!', t: 1.2 }; V.fx.sfx('power'); } }
  let sr = 0, sc = 0; kill.forEach(i => { sr += Math.floor(i / N); sc += i % N; });
  floats.push({ s: '+' + gained + (combo > 1 ? '  x' + combo : ''), r: sr / kill.size, c: sc / kill.size, t: 0 });
  kill.forEach(i => { const g = grid[Math.floor(i / N)][i % N]; g.pop = 0.001; if (L) burst(L.x0 + (i % N + 0.5) * L.cell, L.y0 + (Math.floor(i / N) + 0.5) * L.cell, g.t >= 0 ? COL[g.t] : '#fff', 6, 150); });
  if (kill.size >= 8) shake = 0.2;
  phase = 'clear'; pt = 0; pendingKill = kill; pendingMake = make;
}
let pendingKill, pendingMake;
// --- juice helpers (local to this game) ---
let parts = [];
function burst(x, y, col, n = 8, sp = 160) { for (let i = 0; i < n; i++) { const a = Math.random() * 6.283, v = sp * (0.35 + Math.random()); parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 60, l: 1, c: col, s: 3 + Math.random() * 5, r: Math.random() * 6 }); } if (parts.length > 400) parts.splice(0, parts.length - 400); }
function stepParts(dt) { for (const p of parts) { p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 420 * dt; p.l -= dt * 1.5; p.r += dt * 8; } parts = parts.filter(p => p.l > 0); }
function drawParts(ctx) { for (const p of parts) { ctx.globalAlpha = Math.max(0, p.l); ctx.fillStyle = p.c; ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.r); ctx.fillRect(-p.s / 2, -p.s / 2, p.s, p.s); ctx.restore(); } ctx.globalAlpha = 1; }
function bgGrad(ctx, G, a, b, t, deco = '#ffffff') {
  const g = ctx.createLinearGradient(0, 0, G.W * 0.3, G.H); g.addColorStop(0, a); g.addColorStop(1, b); ctx.fillStyle = g; ctx.fillRect(0, 0, G.W, G.H);
  ctx.fillStyle = deco; for (let i = 0; i < 16; i++) { const s = 14 + (i * 37) % 40, x = ((i * 173.3 + t * (6 + i % 5) * 3) % (G.W + 80)) - 40, y = ((i * 97.7) % 1) * 0 + ((i * 211) % (G.H + 60)) - 30 + Math.sin(t * 0.5 + i) * 12;
    ctx.globalAlpha = 0.035 + (i % 3) * 0.015; ctx.save(); ctx.translate(x, y); ctx.rotate(t * 0.2 + i); rr(ctx, -s / 2, -s / 2, s, s, s * 0.2); ctx.fill(); ctx.restore(); }
  ctx.globalAlpha = 1;
}
function glowPanel(ctx, x, y, w, h, col, r = 16) { ctx.save(); ctx.shadowColor = 'rgba(0,0,0,.55)'; ctx.shadowBlur = 24; ctx.shadowOffsetY = 8; block(ctx, x, y, w, h, col, r); ctx.restore(); }
let btns = [];
function btn(ctx, x, y, w, h, label, fn, col = '#2a3566', on = false) { block(ctx, x, y, w, h, on ? '#21d4c4' : col, 10); text(ctx, label, x + w / 2, y + h / 2 - 2, Math.min(15, h * 0.4), on ? '#04201d' : '#eef2ff', 'center', 800); btns.push({ x, y, w, h, fn }); }
function hitBtn(x, y) { for (const b of btns) if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) { b.fn(); return true; } return false; }
// --- end helpers ---

function finishClear() {
  pendingKill.forEach(i => { grid[Math.floor(i / N)][i % N] = null; });
  for (const m of pendingMake) grid[m.r][m.c] = gem(m.t, m.s, m.r, m.c);
  for (let c = 0; c < N; c++) {
    let w = N - 1;
    for (let r = N - 1; r >= 0; r--) if (grid[r][c]) { const g = grid[r][c]; grid[r][c] = null; grid[w][c] = g; w--; }
    let k = 1; for (let r = w; r >= 0; r--) { grid[r][c] = gem(randi(0, TYPES - 1), 0, -k, c); k++; }
  }
  phase = 'fall'; pt = 0; combo++;
}
function settled() { for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) { const g = grid[r][c]; if (Math.abs(g.y - r) > 0.01 || Math.abs(g.x - c) > 0.01) return false; } return true; }
function cellAt(x, y) { if (!L) return null; const c = Math.floor((x - L.x0) / L.cell), r = Math.floor((y - L.y0) / L.cell); return r >= 0 && r < N && c >= 0 && c < N ? [r, c] : null; }

function shape(ctx, t, cx, cy, s, col) {
  ctx.fillStyle = col; ctx.beginPath();
  if (t === 0) { ctx.moveTo(cx, cy - s); ctx.lineTo(cx + s * 0.8, cy); ctx.lineTo(cx, cy + s); ctx.lineTo(cx - s * 0.8, cy); }
  else if (t === 1) ctx.arc(cx, cy, s * 0.82, 0, 7);
  else if (t === 2) { ctx.moveTo(cx, cy - s * 0.9); ctx.lineTo(cx + s * 0.9, cy + s * 0.7); ctx.lineTo(cx - s * 0.9, cy + s * 0.7); }
  else if (t === 3) { rr(ctx, cx - s * 0.7, cy - s * 0.7, s * 1.4, s * 1.4, s * 0.25); }
  else if (t === 4) { for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3; ctx.lineTo(cx + Math.cos(a) * s * 0.85, cy + Math.sin(a) * s * 0.85); } }
  else { for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, q = i % 2 ? s * 0.42 : s * 0.95; ctx.lineTo(cx + Math.cos(a) * q, cy + Math.sin(a) * q); } }
  ctx.closePath(); ctx.fill();
}
function drawGem(ctx, g, x, y, w, t) {
  const sc = g.pop ? Math.max(0, 1 - g.pop * 1.2) : 1, o = (w - w * sc) / 2; if (sc <= 0) return;
  x += o; y += o; w *= sc;
  if (g.s === 4 || g.s === -4) {
    const gr = ctx.createLinearGradient(x, y, x + w, y + w); COL.forEach((c, i) => gr.addColorStop(i / 5, c));
    block(ctx, x, y, w, w, '#ffffff'); ctx.fillStyle = gr; rr(ctx, x + 3, y + 3, w - 6, w - 9, w * 0.16); ctx.fill();
    shape(ctx, 5, x + w / 2, y + w / 2 - 1, w * (0.3 + 0.04 * Math.sin(t * 6)), '#fff'); return;
  }
  const gr = ctx.createLinearGradient(x, y, x, y + w); gr.addColorStop(0, shade(COL[g.t], 1.25)); gr.addColorStop(1, shade(COL[g.t], 0.8));
  ctx.fillStyle = shade(COL[g.t], 0.5); rr(ctx, x, y + 2, w, w - 2, w * 0.22); ctx.fill();
  ctx.fillStyle = gr; rr(ctx, x, y, w, w - Math.max(3, w * 0.1), w * 0.22); ctx.fill();
  shape(ctx, g.t, x + w / 2, y + w / 2, w * 0.31, shade(COL[g.t], 0.45));
  shape(ctx, g.t, x + w / 2 - w * 0.04, y + w / 2 - w * 0.05, w * 0.24, shade(COL[g.t], 1.5));
  ctx.fillStyle = 'rgba(255,255,255,.35)'; ctx.beginPath(); ctx.ellipse(x + w * 0.3, y + w * 0.22, w * 0.16, w * 0.07, -0.5, 0, 7); ctx.fill();
  const tw = (Math.sin(t * 2 + g.x * 1.7 + g.y * 2.3) + 1) / 2; if (tw > 0.93) { ctx.fillStyle = `rgba(255,255,255,${(tw - 0.93) * 12})`; shape(ctx, 5, x + w * 0.75, y + w * 0.25, w * 0.12, ctx.fillStyle); }
  const s = Math.abs(g.s);
  if (s === 1 || s === 2) { ctx.fillStyle = 'rgba(255,255,255,.85)'; for (const k of [-1, 1]) { if (s === 1) ctx.fillRect(x + 3, y + w / 2 - 1 + k * w * 0.16, w - 6, w * 0.06); else ctx.fillRect(x + w / 2 - 1 + k * w * 0.16, y + 3, w * 0.06, w - 8); } }
  if (s === 3) { ctx.strokeStyle = '#fff'; ctx.lineWidth = Math.max(2, w * 0.07); ctx.beginPath(); ctx.arc(x + w / 2, y + w / 2 - 1, w * (0.38 + 0.03 * Math.sin(t * 7)), 0, 7); ctx.stroke(); }
}

function drawMenuGems(ctx, G, t) { for (let i = 0; i < 6; i++) { const w = 56, x = G.W / 2 + (i - 2.5) * 66 - w / 2, y = G.H * 0.18 + Math.sin(t * 3 + i) * 8; drawGem(ctx, { t: i, s: 0, x: 0, y: 0, pop: 0 }, x, y, w, t); } }
game2d({
  id: 'gemswap', title: 'Gem Swap', bg: '#0d0b22',
  howto: 'Swap two neighbouring gems (drag, or tap one then the other) to line up 3 or more. Match 4 for a line blaster, an L or T for a bomb, 5 for a prism. You get 30 moves — chain cascades for big scores, and a 3-step cascade earns +1 move! Keys: arrows move, Space grabs, arrow swaps, H hint.',
  keys: '[Arrows] move cursor · [Space] grab gem, then [Arrow] to swap · [H] hint',
  onKey(G, e) { if (e.code === 'KeyH' && !e.repeat && phase === 'idle') { hint = findMove(); if (hint) { cur = hint[0].slice(); sel = null; } G.fx.sfx('tap'); } },
  start(G) { parts = []; score = 0; moves = MOVES; combo = 0; sel = null; cur = [3, 3]; hint = null; idleT = 0; floats = []; shake = 0; msg = null; phase = 'fall'; pt = 0; fill(); G.setScore(0);
    window.__dbg = { get phase() { return phase; }, get moves() { return moves; }, get score() { return score; }, get L() { return L; }, move: () => findMove(), swap: (a, b) => trySwap(a, b) }; },
  init(G) {
    G.onDown((x, y) => { const c = cellAt(x, y); drag = c ? { c, x, y } : null; });
    G.onUp((x, y) => {
      if (!drag) return; const d = drag; drag = null; const dx = x - d.x, dy = y - d.y;
      if (Math.hypot(dx, dy) > L.cell * 0.35) { const dir = Math.abs(dx) > Math.abs(dy) ? [0, Math.sign(dx)] : [Math.sign(dy), 0]; const b = [d.c[0] + dir[0], d.c[1] + dir[1]]; if (at(...b)) trySwap(d.c, b); return; }
      const c = cellAt(x, y); if (!c) return; cur = c;
      if (sel && Math.abs(sel[0] - c[0]) + Math.abs(sel[1] - c[1]) === 1) trySwap(sel, c);
      else sel = sel && sel[0] === c[0] && sel[1] === c[1] ? null : c;
    });
    G.onPress(k => {
      const D = { left: [0, -1], right: [0, 1], up: [-1, 0], down: [1, 0] };
      if (k === 'act') { sel = sel ? null : cur.slice(); return; }
      const d = D[k]; if (!d) return; const n = [cur[0] + d[0], cur[1] + d[1]]; if (!at(...n)) return;
      if (sel) trySwap(sel, n); cur = n;
    });
  },
  update(G, dt) {
    pt += dt; idleT += dt; stepParts(dt); shake = Math.max(0, shake - dt);
    floats.forEach(f => f.t += dt); floats = floats.filter(f => f.t < 1);
    if (msg) { msg.t -= dt; if (msg.t <= 0) msg = null; }
    for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) { const g = grid[r][c]; if (!g) continue;
      const sp = phase === 'fall' ? 14 : 9; g.y += Math.sign(r - g.y) * Math.min(Math.abs(r - g.y), dt * sp); g.x += Math.sign(c - g.x) * Math.min(Math.abs(c - g.x), dt * 9);
      if (g.pop) g.pop += dt * 4; }
    if (phase === 'swap' && pt > 0.16) afterSwap();
    else if (phase === 'unswap' && pt > 0.16) { phase = 'idle'; swapA = swapB = null; }
    else if (phase === 'clear' && pt > 0.24) finishClear();
    else if (phase === 'fall' && settled()) resolve();
    if (phase === 'idle' && idleT > 6 && !hint) hint = findMove();
  },
  draw(G, ctx, t) {
    bgGrad(ctx, G, '#1a0f3d', '#06142a', t);
    if (!grid) { drawMenuGems(ctx, G, t); return; }
    const S = Math.min(G.W - 16, G.H - G.top - 140, 540), cell = S / N, x0 = (G.W - S) / 2 + (shake ? Math.sin(t * 80) * 4 : 0), y0 = G.top + 50;
    L = { x0, y0, cell };
    text(ctx, 'Moves', G.W / 2 - 70, G.top + 12, 12, PAL.muted); text(ctx, String(moves), G.W / 2 - 70, G.top + 30, 22, moves <= 5 ? PAL.hot : PAL.yel, 'center', 900);
    text(ctx, 'Score', G.W / 2 + 70, G.top + 12, 12, PAL.muted); text(ctx, String(score), G.W / 2 + 70, G.top + 30, 22, PAL.cool, 'center', 900);
    glowPanel(ctx, x0 - 8, y0 - 8, S + 16, S + 16, '#2a2266', 16);
    for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) { ctx.fillStyle = (r + c) % 2 ? '#191540' : '#211c52'; ctx.fillRect(x0 + c * cell, y0 + r * cell, cell, cell); }
    ctx.save(); ctx.beginPath(); ctx.rect(x0 - 6, y0, S + 12, S + 6); ctx.clip();
    const pad = cell * 0.06;
    for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) { const g = grid[r][c]; if (!g) continue;
      let gx = x0 + g.x * cell + pad, gy = y0 + g.y * cell + pad, w = cell - pad * 2;
      if (hint && phase === 'idle' && hint.some(h => h[0] === r && h[1] === c)) gy += Math.sin(t * 9) * cell * 0.06;
      drawGem(ctx, g, gx, gy, w, t); }
    ctx.restore();
    const ring = (p, col, lw) => { ctx.strokeStyle = col; ctx.lineWidth = lw; rr(ctx, x0 + p[1] * cell + 1, y0 + p[0] * cell + 1, cell - 2, cell - 2, cell * 0.2); ctx.stroke(); };
    if (sel) ring(sel, '#fff', 3);
    if (cur && G.state === 'play' && !G.pointer.down && matchMedia('(hover:hover)').matches) { ctx.save(); ctx.shadowColor = '#ffd23f'; ctx.shadowBlur = 10 + 6 * Math.sin(t * 6); ring(cur, `rgba(255,210,63,${0.65 + 0.3 * Math.sin(t * 6)})`, 3); ctx.restore(); if (sel) { ctx.fillStyle = 'rgba(255,255,255,.75)'; for (const [dr, dc] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) if (at(sel[0] + dr, sel[1] + dc)) { const ax = x0 + (sel[1] + 0.5 + dc * 0.62) * cell, ay = y0 + (sel[0] + 0.5 + dr * 0.62) * cell, a = Math.atan2(dr, dc); ctx.save(); ctx.translate(ax, ay); ctx.rotate(a); ctx.beginPath(); ctx.moveTo(6, 0); ctx.lineTo(-4, -5); ctx.lineTo(-4, 5); ctx.fill(); ctx.restore(); } } }
    for (const f of floats) text(ctx, f.s, x0 + (f.c + 0.5) * cell, y0 + (f.r + 0.5) * cell - f.t * 40, 18 + Math.min(combo, 4) * 2, `rgba(255,255,255,${1 - f.t})`, 'center', 900);
    drawParts(ctx);
    if (msg) text(ctx, msg.s, G.W / 2, y0 + S / 2, 22, PAL.yel, 'center', 900);
    if (combo > 2 && phase !== 'idle') text(ctx, 'Cascade x' + (combo - 1) + '!', G.W / 2, y0 + S + 26, 18, PAL.pink, 'center', 900);
    else text(ctx, 'Match 4 = line · L/T = bomb · 5 = prism', G.W / 2, y0 + S + 26, 12, PAL.muted, 'center', 600);
  },
});
