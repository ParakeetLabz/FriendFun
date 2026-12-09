// Slide 15 — classic 4×4 sliding tile puzzle. Tap a tile (or a whole row/column) to slide it into the gap.
import { game2d, block, rr, text, PAL, randi, shade } from '../vr2d.js?v=1';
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
let fxLast = 0;
function fxFrame(t) { const dt = Math.min(0.05, Math.max(0, t - fxLast)); fxLast = t; fxUpdate(dt); }
// ---- end FX ----

const N = 4;
const COLS = ['#3d7bff', '#21d4c4', '#3fd65a', '#ffd23f', '#ff7a1a', '#ff4f9a', '#b05cff'];
let tiles, moves, time, solved, anim, lay, flash, peek = 0, rowsDone = 0, homeCount = 0;
const goalAt = v => v === 0 ? N * N - 1 : v - 1;
const colorOf = v => { const r = Math.floor((v - 1) / N); return COLS[r % COLS.length]; };
function isSolved() { for (let i = 0; i < N * N - 1; i++) if (tiles[i] !== i + 1) return false; return true; }
function shuffleBoard() {
  // random walk of the blank from the solved state = always solvable
  tiles = []; for (let i = 1; i < N * N; i++) tiles.push(i); tiles.push(0);
  let b = N * N - 1, prev = -1;
  for (let s = 0; s < 400 || isSolved(); s++) {
    const r = Math.floor(b / N), c = b % N, opts = [];
    if (r > 0) opts.push(b - N); if (r < N - 1) opts.push(b + N); if (c > 0) opts.push(b - 1); if (c < N - 1) opts.push(b + 1);
    const o2 = opts.filter(x => x !== prev), n = o2[randi(0, o2.length - 1)];
    tiles[b] = tiles[n]; tiles[n] = 0; prev = b; b = n;
  }
}
// slide tile at index i (and everything between it and the gap, if in the same line)
function slideFrom(i) {
  const b = tiles.indexOf(0), br = Math.floor(b / N), bc = b % N, r = Math.floor(i / N), c = i % N;
  if (i === b || (r !== br && c !== bc)) return false;
  const step = r === br ? (c > bc ? 1 : -1) : (r > br ? N : -N);
  let g = b;
  while (g !== i) { const n = g + step; tiles[g] = tiles[n]; anim[g] = { from: n, t: 0 }; if (lay && goalAt(tiles[g]) === g) { const gr = Math.floor(g / N), gc = g % N; fxBurst(lay.x0 + (gc + 0.5) * lay.cell, lay.y0 + (gr + 0.5) * lay.cell, colorOf(tiles[g]), 10, 120); } tiles[n] = 0; g = n; moves++; }
  return true;
}
function face(ctx, cx, cy, s, happy, t) {
  const blink = Math.sin(t * 1.3) > 0.985 ? 0.15 : 1;
  ctx.fillStyle = 'rgba(10,10,30,.75)';
  for (const d of [-1, 1]) { ctx.beginPath(); ctx.ellipse(cx + d * s * 0.22, cy - s * 0.05, s * 0.055, s * 0.075 * blink, 0, 0, 7); ctx.fill(); }
  ctx.strokeStyle = 'rgba(10,10,30,.75)'; ctx.lineWidth = Math.max(1.5, s * 0.05); ctx.lineCap = 'round'; ctx.beginPath();
  if (happy) ctx.arc(cx, cy, s * 0.12, 0.2, Math.PI - 0.2); else { ctx.moveTo(cx - s * 0.08, cy + s * 0.1); ctx.lineTo(cx + s * 0.08, cy + s * 0.1); }
  ctx.stroke();
  if (happy) { ctx.fillStyle = 'rgba(255,120,160,.55)'; for (const d of [-1, 1]) { ctx.beginPath(); ctx.arc(cx + d * s * 0.36, cy + s * 0.06, s * 0.06, 0, 7); ctx.fill(); } }
}
const fmtT = s => Math.floor(s / 60) + ':' + String(Math.floor(s % 60)).padStart(2, '0');
function hud(G) { G.setScore(moves, moves + ' moves · ' + fmtT(time)); }
function rowsOk() { let n = 0; for (let r = 0; r < N - 1; r++) { let ok = true; for (let c = 0; c < N; c++) if (tiles[r * N + c] !== r * N + c + 1) ok = false; if (ok) n++; else break; } return n; }
function after(G) {
  window.__dbg = { tiles: tiles.slice(), moves };
  hud(G); G.fx.sfx('step');
  let hc = 0; for (let i = 0; i < N * N - 1; i++) if (tiles[i] === i + 1) hc++;
  if (hc > homeCount && lay) { G.fx.sfx('coin'); } homeCount = hc;
  const rd = rowsOk(); if (rd > rowsDone && lay) { G.fx.sfx('power'); G.fx.combo(rd + 1); G.fx.pop('Row ' + rd + ' locked!', G.W / 2, lay.y0 + (rd - 0.5) * lay.cell, '#3fd65a'); G.fx.shake(0.4); } rowsDone = rd;
  if (isSolved()) { solved = true; flash = 0; fxConfetti(G, 90); G.fx.shake(0.8); G.fx.flash('#ffd23f', 0.25); setTimeout(() => G.over(moves, 'Solved in ' + fmtT(time) + '!'), 700); }
}
game2d({
  id: 'slide15', title: 'Slide 15', lowerBetter: true, fmt: n => n + ' moves',
  howto: 'Put the tiles back in order 1–15. Tap a tile in the gap\u2019s row or column to slide it (and its neighbours) into the gap. Arrow keys / WASD slide the tile next to the gap. Hold H (or tap the eye) to peek at the finished board. Locked rows glow green. Fewer moves = better.',
  keys: '[Arrows] / [WASD] slide a tile into the gap · [H] / [Q] peek at the goal',
  start(G) { shuffleBoard(); moves = 0; time = 0; solved = false; anim = {}; flash = -1; peek = 0; homeCount = 0; rowsDone = rowsOk(); hud(G); window.__dbg = { tiles: tiles.slice(), moves };
    window.__nearSolve = () => { tiles = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 0, 15]; }; },
  init(G) {
    G.onTap((x, y) => {
      if (!lay || solved) return;
      if (lay.eye && x > lay.eye.x && x < lay.eye.x + lay.eye.w && y > lay.eye.y && y < lay.eye.y + lay.eye.h) { peek = 1.6; G.fx.sfx('select'); return; }
      const c = Math.floor((x - lay.x0) / lay.cell), r = Math.floor((y - lay.y0) / lay.cell);
      if (c < 0 || r < 0 || c >= N || r >= N) return;
      if (slideFrom(r * N + c)) after(G);
    });
    G.onPress(k => {
      if (solved) return;
      if (k === 'alt') { peek = 1.6; G.fx.sfx('select'); return; }
      const b = tiles.indexOf(0), r = Math.floor(b / N), c = b % N;
      // arrow = direction the tile moves, so the tile is on the opposite side of the gap
      const t = k === 'left' && c < N - 1 ? b + 1 : k === 'right' && c > 0 ? b - 1 : k === 'up' && r < N - 1 ? b + N : k === 'down' && r > 0 ? b - N : -1;
      if (t >= 0 && slideFrom(t)) after(G);
    });
  },
  onKey(G, e) { if (e.code === 'KeyH') { peek = Math.max(peek, 0.3); } },
  update(G, dt) {
    peek = Math.max(0, peek - dt);
    if (!solved) { const before = Math.floor(time); time += dt; if (Math.floor(time) !== before) hud(G); }
    for (const k in anim) { anim[k].t += dt * 9; if (anim[k].t >= 1) delete anim[k]; }
    if (flash >= 0) flash += dt;
  },
  draw(G, ctx, t) {
    fxFrame(t); fxBg(G, ctx, t, '#0f1a3d', '#2b0f3f');
    if (!tiles) return;
    const S = Math.min(G.W - 28, G.H - 220, 480), x0 = (G.W - S) / 2, y0 = Math.max(G.top + 40, (G.H - S) / 2 - 10), cell = S / N, gap = cell * 0.07;
    lay = { x0, y0, cell, eye: { x: x0 + S - 44, y: y0 - 44, w: 44, h: 34 } };
    block(ctx, lay.eye.x, lay.eye.y, lay.eye.w, lay.eye.h, peek > 0 ? '#21d4c4' : '#2a3566', 9);
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(lay.eye.x + 22, lay.eye.y + 15, 11, 6, 0, 0, 7); ctx.stroke(); ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(lay.eye.x + 22, lay.eye.y + 15, 3, 0, 7); ctx.fill();
    const gi = tiles.indexOf(0), gr0 = Math.floor(gi / N), gc0 = gi % N, pul = 0.5 + 0.5 * Math.sin(t * 5);
    text(ctx, 'Order the tiles 1 → 15', G.W / 2, y0 - 22, 15, PAL.muted, 'center', 700);
    fxPlate(ctx, x0 - 10, y0 - 10, S + 20, S + 26, PAL.panel2, 16);
    ctx.fillStyle = PAL.panel; rr(ctx, x0 - 2, y0 - 2, S + 4, S + 4, 10); ctx.fill();
    for (let r = 0; r < rowsOk(); r++) { ctx.save(); ctx.shadowColor = '#3fd65a'; ctx.shadowBlur = 16; ctx.strokeStyle = 'rgba(63,214,90,.7)'; ctx.lineWidth = 3; rr(ctx, x0 + 1, y0 + r * cell + 1, S - 2, cell - 2, 10); ctx.stroke(); ctx.restore(); }
    { const gx = x0 + gc0 * cell + gap / 2, gy = y0 + gr0 * cell + gap / 2; const rg = ctx.createRadialGradient(gx + cell / 2, gy + cell / 2, 2, gx + cell / 2, gy + cell / 2, cell * 0.6); rg.addColorStop(0, 'rgba(255,210,63,' + (0.12 + pul * 0.12) + ')'); rg.addColorStop(1, 'rgba(255,210,63,0)'); ctx.fillStyle = rg; ctx.fillRect(gx, gy, cell - gap, cell - gap); }
    for (let i = 0; i < N * N; i++) {
      const v = tiles[i]; if (!v) continue;
      let r = Math.floor(i / N), c = i % N;
      const a = anim[i]; if (a) { const e = 1 - Math.pow(1 - a.t, 3), fr = Math.floor(a.from / N), fc = a.from % N; r = fr + (r - fr) * e; c = fc + (c - fc) * e; }
      const x = x0 + c * cell + gap / 2, y = y0 + r * cell + gap / 2, w = cell - gap;
      const right = goalAt(v) === i;
      let col = colorOf(v);
      if (flash >= 0) { const p = Math.max(0, Math.sin(flash * 10 - (v * 0.4))); col = p > 0.5 ? '#ffffff' : col; }
      const sq = a ? Math.sin(a.t * Math.PI) * 0.08 : 0, ww = w * (1 + sq), hh = w * (1 - sq);
      const bx = x + (w - ww) / 2, by = y + (w - hh);
      ctx.save(); ctx.shadowColor = 'rgba(0,0,0,.45)'; ctx.shadowBlur = 10; ctx.shadowOffsetY = 5; block(ctx, bx, by, ww, hh, col); ctx.restore();
      const gg = ctx.createLinearGradient(0, by, 0, by + hh); gg.addColorStop(0, 'rgba(255,255,255,.18)'); gg.addColorStop(0.6, 'rgba(255,255,255,0)'); ctx.fillStyle = gg; rr(ctx, bx, by, ww, hh * 0.88, w * 0.18); ctx.fill();
      ctx.save(); ctx.shadowColor = 'rgba(0,0,0,.35)'; ctx.shadowOffsetY = 2; text(ctx, String(v), bx + ww / 2, by + hh * 0.42, w * 0.36, '#fff', 'center', 900); ctx.restore();
      face(ctx, bx + ww / 2, by + hh * 0.75, w * 0.5, right, t + v);
      if (!a && !solved && ((r === gr0 && Math.abs(c - gc0) === 1) || (c === gc0 && Math.abs(r - gr0) === 1))) { ctx.strokeStyle = 'rgba(255,210,63,' + (0.35 + pul * 0.5) + ')'; ctx.lineWidth = 2.5; rr(ctx, bx + 2, by + 2, ww - 4, hh - 8, w * 0.16); ctx.stroke(); }
    }
    if (peek > 0) { ctx.save(); ctx.globalAlpha = Math.min(1, peek * 3) * 0.88; ctx.fillStyle = '#0b1020'; rr(ctx, x0 - 2, y0 - 2, S + 4, S + 4, 10); ctx.fill();
      for (let i = 0; i < N * N - 1; i++) { const x = x0 + (i % N) * cell + gap / 2, y = y0 + Math.floor(i / N) * cell + gap / 2; block(ctx, x, y, cell - gap, cell - gap, colorOf(i + 1)); text(ctx, String(i + 1), x + (cell - gap) / 2, y + (cell - gap) * 0.45, cell * 0.36, '#fff', 'center', 900); }
      text(ctx, 'GOAL', G.W / 2, y0 + S - cell / 2, 22, PAL.yel, 'center', 900); ctx.restore(); }
    let ok = 0; for (let i = 0; i < N * N - 1; i++) if (tiles[i] === i + 1) ok++;
    text(ctx, ok + ' / 15 tiles home', G.W / 2, y0 + S + 34, 15, ok === 15 ? PAL.green : PAL.muted, 'center', 700);
    fxDraw(ctx);
  },
});
