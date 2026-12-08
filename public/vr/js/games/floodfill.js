// Flood Fill — recolor your corner blob to swallow neighbours of that color. Paint the whole board one color within the move limit.
import { game2d, block, rr, text, PAL, shade, randi } from '../vr2d.js?v=1';
// ---- b03 visual FX helpers (local copy per game) ----
const FX = { parts: [], shake: 0, pops: [] };
function fxBg(G, ctx, t, c1, c2) {
  const g = ctx.createLinearGradient(0, 0, G.W * 0.3, G.H);
  g.addColorStop(0, c1); g.addColorStop(1, c2); ctx.fillStyle = g; ctx.fillRect(0, 0, G.W, G.H);
  const rg = ctx.createRadialGradient(G.W / 2, G.H * 0.08, 10, G.W / 2, G.H * 0.08, Math.max(G.W, G.H) * 0.7);
  rg.addColorStop(0, 'rgba(255,255,255,.10)'); rg.addColorStop(1, 'rgba(255,255,255,0)'); ctx.fillStyle = rg; ctx.fillRect(0, 0, G.W, G.H);
  for (let i = 0; i < 14; i++) { // drifting voxel cubes
    const s = 8 + (i * 7) % 18, x = ((i * 137.5 + t * (6 + i % 5)) % (G.W + 60)) - 30, y = ((i * 89.3 + t * (4 + i % 3) * (i % 2 ? 1 : -1)) % (G.H + 60) + G.H + 60) % (G.H + 60) - 30;
    ctx.save(); ctx.translate(x, y); ctx.rotate(t * 0.3 + i); ctx.globalAlpha = 0.07; ctx.fillStyle = '#fff'; ctx.fillRect(-s / 2, -s / 2, s, s); ctx.restore();
  }
  ctx.globalAlpha = 1;
}
function fxPlate(ctx, x, y, w, h, c, r = 14) {
  ctx.save(); ctx.shadowColor = 'rgba(0,0,0,.45)'; ctx.shadowBlur = 24; ctx.shadowOffsetY = 8;
  ctx.fillStyle = shade(c, 0.55); rr(ctx, x, y, w, h, r); ctx.fill(); ctx.restore();
  const g = ctx.createLinearGradient(0, y, 0, y + h); g.addColorStop(0, shade(c, 1.25)); g.addColorStop(1, c);
  ctx.fillStyle = g; rr(ctx, x, y, w, h - 6, r); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,.12)'; ctx.lineWidth = 1.5; rr(ctx, x + 1, y + 1, w - 2, h - 8, r); ctx.stroke();
}
function fxBurst(x, y, color, n = 14, sp = 160) {
  for (let i = 0; i < n; i++) { const a = Math.random() * Math.PI * 2, v = sp * (0.3 + Math.random()); FX.parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - sp * 0.3, life: 0.5 + Math.random() * 0.5, t: 0, s: 3 + Math.random() * 5, c: color, r: Math.random() * 6 }); }
}
function fxPop(x, y, s, color) { FX.pops.push({ x, y, s, c: color, t: 0 }); }
function fxUpdate(dt) {
  for (const p of FX.parts) { p.t += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 420 * dt; p.vx *= 0.98; p.r += dt * 8; }
  FX.parts = FX.parts.filter(p => p.t < p.life);
  for (const p of FX.pops) p.t += dt; FX.pops = FX.pops.filter(p => p.t < 0.6);
  FX.shake = Math.max(0, FX.shake - dt * 3);
}
function fxShakeBegin(ctx) { if (FX.shake > 0) { const m = FX.shake * 8; ctx.save(); ctx.translate((Math.random() - 0.5) * m, (Math.random() - 0.5) * m); return true; } return false; }
function fxDraw(ctx) {
  for (const p of FX.pops) { const k = p.t / 0.6; ctx.globalAlpha = 1 - k; ctx.strokeStyle = p.c; ctx.lineWidth = 4 * (1 - k) + 1; ctx.beginPath(); ctx.arc(p.x, p.y, p.s * (0.5 + k), 0, 7); ctx.stroke(); }
  for (const p of FX.parts) { ctx.globalAlpha = Math.max(0, 1 - p.t / p.life); ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.r); ctx.fillStyle = p.c; ctx.fillRect(-p.s / 2, -p.s / 2, p.s, p.s); ctx.fillStyle = 'rgba(255,255,255,.4)'; ctx.fillRect(-p.s / 2, -p.s / 2, p.s, p.s * 0.3); ctx.restore(); }
  ctx.globalAlpha = 1;
}
function fxConfetti(G, n = 70) { const C = ['#ff4f5e', '#3d7bff', '#3fd65a', '#ffd23f', '#ff7a1a', '#21d4c4', '#ff4f9a', '#b05cff']; for (let i = 0; i < n; i++) FX.parts.push({ x: Math.random() * G.W, y: G.top - Math.random() * 60, vx: (Math.random() - 0.5) * 80, vy: 60 + Math.random() * 120, life: 1.6 + Math.random(), t: 0, s: 5 + Math.random() * 5, c: C[i % C.length], r: Math.random() * 6 }); }
// ---- end FX ----
const COLS = ['#ff4f5e', '#3d7bff', '#3fd65a', '#ffc21a', '#b05cff', '#21d4c4'];
let lastPts = 0, n, g, own, limit, used, board, score, lay, wave, doneT, outcome, kcur, btns, pressA;
function region(grid) { const seen = new Uint8Array(n * n), c0 = grid[0], st = [0]; seen[0] = 1; while (st.length) { const i = st.pop(), x = i % n, y = (i / n) | 0; for (const j of [x > 0 ? i - 1 : -1, x < n - 1 ? i + 1 : -1, y > 0 ? i - n : -1, y < n - 1 ? i + n : -1]) if (j >= 0 && !seen[j] && grid[j] === c0) { seen[j] = 1; st.push(j); } } return seen; }
function paint(grid, c) { const r = region(grid); for (let i = 0; i < n * n; i++) if (r[i]) grid[i] = c; return grid; }
const count = r => r.reduce((a, b) => a + b, 0);
function greedy(grid) { // estimate a good solution length with 2-step lookahead
  grid = grid.slice(); let m = 0;
  while (count(region(grid)) < n * n && m < 200) {
    let best = -1, bc = 0;
    for (let c = 0; c < 6; c++) { if (c === grid[0]) continue; const a = paint(grid.slice(), c); let v = count(region(a)) * 10;
      let v2 = 0; for (let d = 0; d < 6; d++) if (d !== c) v2 = Math.max(v2, count(region(paint(a.slice(), d)))); v += v2; if (v > best) { best = v; bc = c; } }
    paint(grid, bc); m++;
  }
  return m;
}
function newBoard() {
  n = Math.min(14, 8 + board * 2 - 2); if (board > 4) n = 14;
  g = Array.from({ length: n * n }, () => randi(0, 5));
  const est = greedy(g);
  limit = est + Math.max(0, 3 - Math.floor(board / 2));
  used = 0; own = region(g); wave = new Float32Array(n * n).fill(-1); doneT = 0; outcome = null; dbg();
}
const dbg = () => { window.__dbg = { board, n, used, limit, own: count(own), score, outcome, kcur }; };
let prevKey = '', prevSet = null;
function preview(c) { const k = c + ':' + used + ':' + board; if (k === prevKey) return prevSet; prevKey = k; if (c === g[0]) return prevSet = null; const r = region(paint(g.slice(), c)); for (let i = 0; i < n * n; i++) if (own[i]) r[i] = 0; return prevSet = r; }
function choose(G, c) {
  if (doneT || c === g[0]) return;
  const before = own; paint(g, c); own = region(g); used++;
  // wave: newly swallowed cells pop in by distance from the corner
  for (let i = 0; i < n * n; i++) if (own[i]) { if (!before[i]) wave[i] = -((i % n) + ((i / n) | 0)) * 0.025; else wave[i] = -0.01; }
  const gain = count(own) - count(before);
  if (gain > 6 && lay) { FX.shake = Math.min(0.5, gain / 60); }
  G.fx.sfx(gain > 0 ? 'tap' : 'step');
  if (gain >= 10 && lay) { const b = 5 * Math.floor(gain / 10); score += b; G.setScore(score); G.fx.sfx('combo'); G.fx.combo(Math.floor(gain / 5)); G.fx.pop('BIG GULP +' + b, G.W / 2, lay.y0 + lay.cell * n / 2, '#ffd23f'); }
  if (count(own) === n * n) { outcome = 'win'; doneT = 0.001; const left = limit - used; const pts = 100 + left * 25 + board * 20; lastPts = pts; score += pts; G.setScore(score); fxConfetti(G, 70); G.fx.sfx('power'); G.fx.flash('#3fd65a', 0.2); }
  else if (used >= limit) { outcome = 'lose'; doneT = 0.001; FX.shake = 0.6; G.fx.sfx('hurt'); G.fx.buzz(80); }
  dbg();
}
let fxLast = 0;
game2d({
  id: 'floodfill', title: 'Flood Fill',
  howto: 'Your blob starts in the top-left corner. Pick a color and the blob turns that color, swallowing every touching tile that matches. Fill the whole board before you run out of moves! Boards get bigger and tighter. Swallow 10+ tiles in one move for a Big Gulp bonus. The highlighted color previews what it would swallow. Keys 1–6, or ◀ ▶ + Space.',
  keys: '[1]-[6] pick color · [←][→] / [A][D] choose · [Space] paint',
  start(G) { board = 1; score = 0; kcur = 0; newBoard(); G.setScore(0); window.__solveTo = k => { while (count(own) < n * n && used < limit - k) { let bc = 0, bv = -1; for (let c = 0; c < 6; c++) { if (c === g[0]) continue; const v = count(region(paint(g.slice(), c))); if (v > bv) { bv = v; bc = c; } } return bc; } return -1; }; },
  init(G) {
    G.onDown((x, y) => { for (const b of btns || []) if (Math.hypot(x - b.x, y - b.y) < b.r + 6) { pressA = { i: b.i, t: 1 }; kcur = b.i; choose(G, b.i); if (lay) fxBurst(b.x, b.y, COLS[b.i], 8, 120); return; } });
    G.onPress(k => { if (k === 'left' || k === 'up') { kcur = (kcur + 5) % 6; G.fx.sfx('select'); } if (k === 'right' || k === 'down') { kcur = (kcur + 1) % 6; G.fx.sfx('select'); } if (k === 'act') { pressA = { i: kcur, t: 1 }; choose(G, kcur); } });
  },
  onKey(G, e) { const m = /^Digit([1-6])$/.exec(e.code); if (m) { const i = +m[1] - 1; kcur = i; pressA = { i, t: 1 }; choose(G, i); dbg(); } },
  update(G, dt) {
    if (wave) for (let i = 0; i < n * n; i++) if (wave[i] < 1 && wave[i] !== -1) wave[i] = Math.min(1, wave[i] + dt * 4);
    if (pressA) { pressA.t -= dt * 4; if (pressA.t <= 0) pressA = null; }
    if (doneT) { doneT += dt; if (doneT > 1.6) { if (outcome === 'win') { board++; newBoard(); } else G.over(score, 'Out of moves on board ' + board); } }
  },
  draw(G, ctx, t) {
    const dtf = Math.min(0.05, Math.max(0, t - fxLast)); fxLast = t; fxUpdate(dtf);
    fxBg(G, ctx, t, '#1a1640', '#2a0f2a');
    if (!g) return;
    const sh = fxShakeBegin(ctx);
    const S = Math.min(G.W - 24, G.H - G.top - 200, 520), cell = S / n, x0 = (G.W - S) / 2, y0 = G.top + 54 + Math.max(0, (G.H - G.top - S - 220) / 2);
    lay = { x0, y0, cell };
    text(ctx, 'Board ' + board + '  ·  ' + n + '×' + n, G.W / 2, y0 - 36, 17, PAL.text);
    const left = limit - used;
    text(ctx, 'Moves ' + used + ' / ' + limit, G.W / 2, y0 - 14, 14, left <= 2 ? PAL.pink : PAL.muted, 'center', 800);
    fxPlate(ctx, x0 - 8, y0 - 8, S + 16, S + 22, '#2b2760', 14);
    for (let i = 0; i < n * n; i++) {
      const x = x0 + (i % n) * cell, y = y0 + ((i / n) | 0) * cell, col = COLS[g[i]], w = wave[i];
      let s = 1; if (w >= 0 && w < 1) s = 1 + Math.sin(w * Math.PI) * 0.25;
      const ww = cell * s, o = (cell - ww) / 2;
      if (own[i]) { ctx.fillStyle = shade(col, 0.75); ctx.fillRect(x, y, cell, cell); block(ctx, x + o + 0.5, y + o + 0.5, ww - 1, ww - 1, shade(col, 1.08), cell * 0.12); }
      else block(ctx, x + o + 1, y + o + 1, ww - 2, ww - 2, col, cell * 0.22);
    }
    { const pv = !doneT && preview(kcur); if (pv) { const pu = 0.45 + 0.35 * Math.sin(t * 6); ctx.save(); ctx.strokeStyle = 'rgba(255,255,255,' + pu + ')'; ctx.lineWidth = Math.max(1.5, cell * 0.09); for (let i = 0; i < n * n; i++) if (pv[i]) { const x = x0 + (i % n) * cell, y = y0 + ((i / n) | 0) * cell; rr(ctx, x + cell * 0.18, y + cell * 0.18, cell * 0.64, cell * 0.64, cell * 0.18); ctx.stroke(); } ctx.restore(); } }
    // corner hero face
    { const cx = x0 + cell * 0.5, cy = y0 + cell * 0.5, s = Math.max(cell, 22), bl = Math.sin(t * 1.4) > 0.97 ? 0.2 : 1;
      ctx.fillStyle = '#fff'; for (const d of [-1, 1]) { ctx.beginPath(); ctx.ellipse(cx + d * s * 0.18, cy - s * 0.05, s * 0.12, s * 0.15 * bl, 0, 0, 7); ctx.fill(); }
      ctx.fillStyle = '#121230'; for (const d of [-1, 1]) { ctx.beginPath(); ctx.arc(cx + d * s * 0.18 + s * 0.04, cy - s * 0.02, s * 0.065 * bl, 0, 7); ctx.fill(); }
      ctx.strokeStyle = '#121230'; ctx.lineWidth = Math.max(1.5, s * 0.06); ctx.lineCap = 'round'; ctx.beginPath(); ctx.arc(cx, cy + s * 0.16, s * 0.1, 0.2, Math.PI - 0.2); ctx.stroke(); }
    // progress
    const pct = count(own) / (n * n);
    ctx.fillStyle = 'rgba(0,0,0,.3)'; rr(ctx, x0, y0 + S + 22, S, 8, 4); ctx.fill();
    ctx.fillStyle = COLS[g[0]]; rr(ctx, x0, y0 + S + 22, S * pct, 8, 4); ctx.fill();
    // color buttons (blobs)
    const r = Math.min(26, (G.W - 40) / 14), gap = (Math.min(G.W - 24, 460) - 12 * r) / 5, bx0 = G.W / 2 - (12 * r + 5 * gap) / 2 + r, by = Math.min(G.H - r - 30, y0 + S + 50 + r);
    btns = []; window.__btn = c => { const b = btns[c]; return [b.x, b.y]; };
    for (let i = 0; i < 6; i++) {
      const x = bx0 + i * (2 * r + gap), y = by, cur = i === g[0], pr = pressA && pressA.i === i ? pressA.t : 0, s = r * (1 - pr * 0.15) * (cur ? 0.8 : 1);
      btns.push({ x, y, r, i });
      ctx.save(); ctx.shadowColor = 'rgba(0,0,0,.45)'; ctx.shadowBlur = 8; ctx.shadowOffsetY = 4; ctx.globalAlpha = cur ? 0.4 : 1;
      block(ctx, x - s, y - s, 2 * s, 2 * s, COLS[i], s * 0.6); ctx.restore();
      ctx.globalAlpha = cur ? 0.4 : 1;
      ctx.fillStyle = '#fff'; for (const d of [-1, 1]) { ctx.beginPath(); ctx.arc(x + d * s * 0.3, y - s * 0.1, s * 0.16, 0, 7); ctx.fill(); }
      ctx.fillStyle = '#121230'; for (const d of [-1, 1]) { ctx.beginPath(); ctx.arc(x + d * s * 0.3 + s * 0.04, y - s * 0.07, s * 0.08, 0, 7); ctx.fill(); }
      text(ctx, String(i + 1), x, y + s * 0.42, s * 0.42, 'rgba(255,255,255,.8)', 'center', 900);
      ctx.globalAlpha = 1;
      if (i === kcur && !('ontouchstart' in window)) { ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(x, y, r + 5, 0, 7); ctx.stroke(); }
    }
    if (doneT) { const w = Math.min(G.W - 40, 270), win = outcome === 'win'; block(ctx, G.W / 2 - w / 2, y0 + S / 2 - 32, w, 64, win ? PAL.green : '#e53950', 14);
      text(ctx, win ? 'Board flooded!' : 'Out of moves!', G.W / 2, y0 + S / 2 - 10, 22, win ? '#06240c' : '#fff', 'center', 900);
      text(ctx, win ? '+' + lastPts + ' points' : Math.round(pct * 100) + '% filled', G.W / 2, y0 + S / 2 + 15, 14, win ? '#06240c' : '#fff', 'center', 800); }
    fxDraw(ctx);
    if (sh) ctx.restore();
  },
});
