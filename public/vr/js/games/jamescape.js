// Jam Escape — slide the cars and trucks along their lanes to clear a path for the red cube to drive out the gate.
import { game2d, block, rr, text, PAL, shade } from '../vr2d.js?v=1';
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
const LEVELS = [[3,[[2,2,2,1],[1,4,2,0],[1,1,3,1],[5,3,3,1],[3,4,2,0],[0,4,2,1],[2,1,2,0],[4,2,2,0],[4,0,2,1]]],[4,[[2,2,2,1],[4,2,2,1],[3,1,2,1],[4,5,2,0],[2,4,3,0],[1,0,3,0],[0,5,2,0],[5,3,2,1],[0,3,2,1],[0,2,2,0],[5,1,2,1],[0,1,3,0]]],[5,[[2,0,2,1],[5,3,2,1],[1,0,2,1],[3,5,3,0],[0,4,2,0],[1,3,2,0],[0,2,2,1],[4,1,2,1],[1,2,2,0],[3,3,2,0],[4,0,2,0],[0,0,2,1]]],[6,[[2,2,2,1],[0,2,2,1],[1,4,3,0],[0,5,3,0],[3,0,2,1],[5,4,2,1],[1,0,2,0],[4,3,2,1],[4,1,2,1],[3,2,2,1]]],[7,[[2,0,2,1],[4,2,3,1],[2,5,2,0],[0,3,3,1],[3,2,3,1],[5,1,2,1],[1,3,2,0],[1,0,3,1],[0,1,2,1],[5,3,2,1],[4,5,2,0]]],[8,[[2,1,2,1],[4,3,3,1],[1,3,2,1],[5,0,2,1],[5,3,3,1],[4,2,2,0],[0,2,2,1],[1,5,3,0],[0,1,2,0],[2,4,2,0],[3,0,2,0],[0,0,2,0]]],[9,[[2,2,2,1],[3,1,3,0],[0,1,3,1],[5,2,3,1],[3,3,2,1],[4,5,2,0],[3,2,2,0],[0,4,2,1],[1,4,2,0],[1,1,2,0],[1,0,2,0],[1,5,2,0]]],[10,[[2,0,2,1],[0,0,2,0],[0,1,2,0],[0,3,2,1],[0,2,3,0],[1,5,2,0],[4,0,3,1],[3,1,2,1],[3,3,2,0],[5,4,2,1]]],[11,[[2,0,2,1],[2,4,2,0],[4,3,2,1],[4,1,2,0],[3,0,2,1],[1,5,2,0],[2,2,2,0],[1,3,2,1],[0,1,2,1],[0,3,2,1],[0,0,2,0],[1,1,2,1],[5,3,2,1]]],[12,[[2,0,2,1],[4,3,2,1],[0,4,3,0],[0,2,3,0],[3,0,2,0],[2,5,2,0],[1,3,2,0],[0,0,2,1]]],[13,[[2,2,2,1],[1,1,2,1],[3,1,3,0],[1,4,2,0],[3,3,2,1],[4,4,2,1],[1,0,3,0],[4,2,2,0],[0,3,2,1],[0,0,2,1],[0,5,3,0],[4,3,2,0]]],[15,[[2,1,2,1],[0,3,3,1],[1,3,2,0],[4,3,2,1],[4,1,2,1],[1,0,2,0],[5,0,3,1],[2,5,2,0],[0,1,2,0],[5,3,2,1],[1,4,2,0],[3,0,3,1],[0,2,2,0]]],[17,[[2,0,2,1],[3,1,2,0],[2,5,2,0],[1,3,3,0],[4,2,2,0],[3,0,2,0],[5,0,2,1],[0,2,2,0],[4,3,2,1],[0,5,2,0],[0,0,2,1],[2,4,2,0]]],[19,[[2,0,2,1],[3,1,2,0],[3,5,2,0],[1,3,3,0],[2,2,2,0],[4,0,2,0],[5,1,2,1],[0,2,2,0],[4,3,2,1],[0,5,2,0],[0,0,2,1],[5,3,2,1]]],[20,[[2,0,2,1],[3,1,2,0],[2,5,2,0],[1,3,3,0],[2,2,2,0],[4,0,2,0],[5,3,2,1],[0,2,2,0],[4,3,2,1],[0,5,2,0],[0,0,2,1],[0,4,2,0]]]]; // [optimal moves, [[row, col, len, horizontal], ...]] — car 0 is the red cube
const N = 6;
const BODY = ['#3d7bff', '#3fd65a', '#ffc21a', '#b05cff', '#21d4c4', '#ff7a1a', '#ff4f9a', '#8bc34a', '#00a6ff', '#e0a060', '#7c6cff', '#4dd0a0', '#f06292'];
let lv, cars, opt, moves, hist, sel, drag, lay, score, winT, outT, btns, total, hintMv = null, hintT = 0, perfStreak = 0;
function load(i) {
  lv = i; opt = LEVELS[i][0]; cars = LEVELS[i][1].map(([r, c, l, h], k) => ({ r, c, l, h: !!h, col: k ? BODY[(k * 5 + i) % BODY.length] : '#ff3b4e', off: 0, wob: 0 }));
  moves = 0; hist = []; sel = 0; drag = null; winT = 0; outT = 0; hintMv = null; hintT = 0; dbg();
}
const dbg = () => { window.__dbg = { lv, opt, moves, score, sel, hint: hintMv, cars: cars.map(c => [c.r, c.c, c.l, c.h ? 1 : 0]), won: !!winT }; };
function occ(skip) { const g = Array(N * N).fill(-1); cars.forEach((c, i) => { if (i === skip) return; for (let k = 0; k < c.l; k++) g[(c.r + (c.h ? 0 : k)) * N + c.c + (c.h ? k : 0)] = i; }); return g; }
function range(i) { // min/max lead position along axis
  const c = cars[i], g = occ(i); let lo = c.h ? c.c : c.r, hi = lo;
  while (lo - 1 >= 0 && g[c.h ? c.r * N + lo - 1 : (lo - 1) * N + c.c] < 0) lo--;
  while (hi + c.l < N && g[c.h ? c.r * N + hi + c.l : (hi + c.l) * N + c.c] < 0) hi++;
  if (i === 0 && hi + c.l === N) hi = N; // the exit gate lets the red cube drive off the board
  return [lo, hi];
}
function setPos(G, i, p) {
  const c = cars[i], cur = c.h ? c.c : c.r; if (p === cur) return;
  hist.push([i, cur]); if (c.h) c.c = p; else c.r = p; moves++; c.wob = 1; hintMv = null; G.fx.sfx('step');
  if (i === 0 && c.c + c.l >= N) { c.c = N - c.l; winT = 0.001; outT = 0; let pts = Math.max(10, 100 - (moves - opt) * 5); if (moves <= opt) { perfStreak++; pts += 10 * (perfStreak - 1); G.fx.combo(perfStreak); } else perfStreak = 0; score += pts; G.fx.sfx('power'); G.fx.flash('#ffd23f', 0.2); fxConfetti(G, 50); if (lay) G.fx.pop('+' + pts, lay.x0 + (N - 1) * lay.cell, lay.y0 + 2 * lay.cell, '#ffd23f'); G.setScore(score); if (lay) fxBurst(lay.x0 + N * lay.cell, lay.y0 + 2.5 * lay.cell, '#ffd23f', 30, 220); FX.shake = 0.3; }
  hud(G); dbg();
}
const hud = G => G.setScore(score, score + ' · ' + moves + ' mv');
function car(ctx, x, y, w, h, c, isRed, t, chosen) {
  const m = 3, X = x + m, Y = y + m, W = w - 2 * m, H = h - 2 * m;
  ctx.save(); ctx.shadowColor = 'rgba(0,0,0,.5)'; ctx.shadowBlur = 10; ctx.shadowOffsetY = 5;
  block(ctx, X, Y, W, H, c.col, Math.min(W, H) * 0.28); ctx.restore();
  if (chosen) { ctx.strokeStyle = '#fff'; ctx.lineWidth = 3; rr(ctx, X - 2, Y - 2, W + 4, H + 4, Math.min(W, H) * 0.3); ctx.stroke(); }
  const s = Math.min(W, H);
  if (isRed) { // the red cube hero: big eyes looking toward the gate
    const cx = X + W * 0.62, cy = Y + H * 0.44, bl = Math.sin(t * 1.5) > 0.97 ? 0.2 : 1;
    ctx.fillStyle = '#fff'; for (const d of [-1, 1]) { ctx.beginPath(); ctx.ellipse(cx + d * s * 0.2, cy, s * 0.13, s * 0.16 * bl, 0, 0, 7); ctx.fill(); }
    ctx.fillStyle = '#1a1030'; for (const d of [-1, 1]) { ctx.beginPath(); ctx.arc(cx + d * s * 0.2 + s * 0.05, cy + s * 0.02, s * 0.07 * bl, 0, 7); ctx.fill(); }
    ctx.strokeStyle = '#1a1030'; ctx.lineWidth = s * 0.06; ctx.lineCap = 'round'; ctx.beginPath(); ctx.arc(cx, cy + s * 0.2, s * 0.12, 0.2, Math.PI - 0.2); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,.35)'; rr(ctx, X + W * 0.08, Y + H * 0.3, W * 0.18, H * 0.4, 4); ctx.fill();
    return;
  }
  // vehicle details: windshield, roof, lights, wheels (oriented along the lane)
  ctx.save(); ctx.translate(X + W / 2, Y + H / 2); if (!c.h) ctx.rotate(Math.PI / 2);
  const L = c.h ? W : H, T = c.h ? H : W;
  ctx.fillStyle = 'rgba(15,20,45,.85)';
  for (const sx of [-1, 1]) for (const f of c.l === 3 ? [-0.32, 0.32] : [-0.25, 0.25]) { rr(ctx, f * L - T * 0.1, sx * T * 0.5 - T * 0.08 * (sx > 0 ? 1.4 : 0.4), T * 0.2, T * 0.12, 3); ctx.fill(); }
  ctx.fillStyle = 'rgba(190,230,255,.9)'; rr(ctx, L * 0.2, -T * 0.3, L * (c.l === 3 ? 0.1 : 0.14), T * 0.6, 4); ctx.fill();
  if (c.l === 3) { ctx.fillStyle = 'rgba(255,255,255,.18)'; rr(ctx, -L * 0.44, -T * 0.32, L * 0.56, T * 0.64, 5); ctx.fill(); ctx.fillStyle = 'rgba(0,0,0,.18)'; for (let k = 0; k < 3; k++) ctx.fillRect(-L * 0.4 + k * L * 0.18, -T * 0.32, 2, T * 0.64); }
  else { ctx.fillStyle = 'rgba(190,230,255,.6)'; rr(ctx, -L * 0.3, -T * 0.26, L * 0.1, T * 0.52, 3); ctx.fill(); ctx.fillStyle = shade(c.col, 1.15); rr(ctx, -L * 0.17, -T * 0.3, L * 0.34, T * 0.6, 4); ctx.fill(); }
  ctx.fillStyle = '#fff6a0'; for (const sy of [-1, 1]) { ctx.beginPath(); ctx.arc(L * 0.45, sy * T * 0.28, T * 0.06, 0, 7); ctx.fill(); }
  ctx.fillStyle = '#ff5a5a'; for (const sy of [-1, 1]) ctx.fillRect(-L * 0.48, sy * T * 0.28 - T * 0.05, T * 0.06, T * 0.1);
  ctx.restore();
}
let fxLast = 0;
game2d({
  id: 'jamescape', title: 'Jam Escape',
  useR: true, keys: '[Arrows] slide / pick car · [Tab] / [Space] next car · [H] hint · [Z] undo · [R] reset jam', howto: 'Cars and trucks only slide along their own lane. Clear the way so the <b style="color:#ff3b4e">red cube</b> can drive out of the gate on the right. 15 jams, easy to tricky — fewer moves = more points. Drag to slide. Keyboard: arrows along a car\'s lane slide it, arrows across it jump to the next car that way; Space/Tab cycles cars. Stuck? Hint shows the best next move. Perfect escapes in a row stack a streak bonus.',
  start(G) { score = 0; perfStreak = 0; load(0); hud(G); window.__lvl = i => { load(i); hud(G); }; },
  init(G) {
    G.onDown((x, y) => {
      if (!lay) return;
      for (const b of btns || []) if (x > b.x && x < b.x + b.w && y > b.y && y < b.y + b.h) { b.fn(G); return; }
      if (winT) return;
      const cc = Math.floor((x - lay.x0) / lay.cell), r = Math.floor((y - lay.y0) / lay.cell);
      if (cc < 0 || r < 0 || cc >= N || r >= N) return;
      const i = occ(-1)[r * N + cc]; if (i < 0) return;
      sel = i; const c = cars[i]; drag = { i, sx: x, sy: y, base: c.h ? c.c : c.r, rng: range(i) };
    });
    G.onMove((x, y) => {
      if (!drag) return; const c = cars[drag.i], d = (c.h ? x - drag.sx : y - drag.sy) / lay.cell;
      c.off = Math.max(drag.rng[0] - drag.base, Math.min(drag.rng[1] - drag.base, d));
    });
    G.onUp(() => {
      if (!drag) return; const c = cars[drag.i], p = drag.base + Math.round(c.off); c.off = 0; const i = drag.i; drag = null; setPos(G, i, Math.max(range(i)[0], Math.min(range(i)[1], p)));
    });
    G.onPress(k => {
      if (winT) return;
      if (k === 'act' || k === 'alt') { sel = (sel + (k === 'alt' ? cars.length - 1 : 1)) % cars.length; cars[sel].wob = 0.6; G.fx.sfx('tap'); dbg(); return; }
      if (k === 'use') return showHint(G);
      const c = cars[sel], dir = c.h ? (k === 'left' ? -1 : k === 'right' ? 1 : 0) : (k === 'up' ? -1 : k === 'down' ? 1 : 0);
      if (!dir) { const dv = { left: [0, -1], right: [0, 1], up: [-1, 0], down: [1, 0] }[k]; if (dv) pickToward(dv); return; }
      const [lo, hi] = range(sel), p = (c.h ? c.c : c.r) + dir; if (p >= lo && p <= hi) setPos(G, sel, p); else { c.wob = 0.5; G.fx.sfx('tap'); }
    });
  },
  onKey(G, e) { if (e.code === 'Tab') { e.preventDefault(); sel = (sel + (e.shiftKey ? cars.length - 1 : 1)) % cars.length; cars[sel].wob = 0.6; dbg(); } if (e.code === 'KeyH') showHint(G); if (e.code === 'KeyZ' || e.code === 'KeyU') undo(G); if (e.code === 'KeyR') { load(lv); hud(G); } },
  update(G, dt) {
    for (const c of cars) c.wob = Math.max(0, c.wob - dt * 4); hintT = Math.max(0, hintT - dt);
    if (winT) {
      winT += dt; outT = Math.min(4, outT + dt * dt * 0 + winT * dt * 9);
      if (winT > 1.5) { if (lv + 1 >= LEVELS.length) G.over(score, 'All 15 jams cleared!'); else { load(lv + 1); hud(G); } }
    }
  },
  draw(G, ctx, t) {
    const dtf = Math.min(0.05, Math.max(0, t - fxLast)); fxLast = t; fxUpdate(dtf);
    fxBg(G, ctx, t, '#163030', '#1d1a3c');
    if (!cars) return;
    const sh = fxShakeBegin(ctx);
    const S = Math.min(G.W - 60, G.H - G.top - 190, 500), cell = S / N, x0 = (G.W - S) / 2 - 8, y0 = G.top + 60 + Math.max(0, (G.H - G.top - S - 200) / 2);
    lay = { x0, y0, cell }; window.__lay = lay;
    text(ctx, 'Jam ' + (lv + 1) + ' / ' + LEVELS.length, G.W / 2, y0 - 40, 18, PAL.text);
    text(ctx, 'Moves ' + moves + '   ·   Best possible ' + opt, G.W / 2, y0 - 18, 13, PAL.muted, 'center', 700);
    fxPlate(ctx, x0 - 10, y0 - 10, S + 20, S + 26, '#4b5468', 16);
    // asphalt
    const ag = ctx.createLinearGradient(0, y0, 0, y0 + S); ag.addColorStop(0, '#30364a'); ag.addColorStop(1, '#262b3c'); ctx.fillStyle = ag; rr(ctx, x0, y0, S, S, 8); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,.07)'; ctx.lineWidth = 1;
    for (let k = 1; k < N; k++) { ctx.setLineDash([cell * 0.2, cell * 0.2]); ctx.beginPath(); ctx.moveTo(x0 + k * cell, y0); ctx.lineTo(x0 + k * cell, y0 + S); ctx.moveTo(x0, y0 + k * cell); ctx.lineTo(x0 + S, y0 + k * cell); ctx.stroke(); }
    ctx.setLineDash([]);
    // exit gate
    const gy = y0 + 2 * cell; ctx.fillStyle = '#262b3c'; ctx.fillRect(x0 + S - 2, gy + 3, 14, cell - 6);
    for (let k = 0; k < 3; k++) { ctx.globalAlpha = 0.4 + 0.6 * Math.max(0, Math.sin(t * 5 - k)); text(ctx, '›', x0 + S + 16 + k * 9, gy + cell / 2 - 2, 26, PAL.yel, 'center', 900); } ctx.globalAlpha = 1;
    cars.forEach((c, i) => {
      const off = c.off + (i === 0 && winT ? outT : 0), wob = Math.sin(c.wob * 14) * c.wob * 3;
      const x = x0 + (c.c + (c.h ? off : 0)) * cell + (c.h ? 0 : wob), y = y0 + (c.r + (c.h ? 0 : off)) * cell + (c.h ? wob : 0);
      car(ctx, x, y, c.h ? c.l * cell : cell, c.h ? cell : c.l * cell, c, i === 0, t, i === sel && !('ontouchstart' in window) && !winT);
    });
    // buttons
    const by = y0 + S + 30, bw = Math.min(110, (G.W - 40) / 3), bx = G.W / 2 - bw * 1.5 - 8;
    btns = [
      { x: bx, y: by, w: bw, h: 42, label: 'Undo', col: '#3a4a8a', fn: G2 => undo(G2) },
      { x: bx + bw + 8, y: by, w: bw, h: 42, label: 'Reset', col: '#5a3a8a', fn: G2 => { if (!winT) { load(lv); hud(G2); } } },
      { x: bx + 2 * (bw + 8), y: by, w: bw, h: 42, label: 'End run', col: '#8a3a4a', fn: G2 => { if (!winT) G2.over(score, 'Run ended on jam ' + (lv + 1)); } },
      { x: bx + bw + 8, y: by + 50, w: bw, h: 36, label: 'Hint', col: '#1f6f8b', fn: G2 => showHint(G2) },
    ];
    for (const b of btns) { block(ctx, b.x, b.y, b.w, b.h, b.col, 10); text(ctx, b.label, b.x + b.w / 2, b.y + b.h / 2 - 2, 15, '#fff', 'center', 800); }
    if (hintMv && hintT > 0) { const c = cars[hintMv[0]], cur = c.h ? c.c : c.r, d = hintMv[1] - cur, cx = x0 + (c.c + (c.h ? c.l / 2 : 0.5)) * cell, cy = y0 + (c.r + (c.h ? 0.5 : c.l / 2)) * cell; ctx.save(); ctx.globalAlpha = Math.min(1, hintT); ctx.strokeStyle = '#7fe6ff'; ctx.shadowColor = '#7fe6ff'; ctx.shadowBlur = 14; ctx.lineWidth = 5; ctx.lineCap = 'round'; const ex = cx + (c.h ? d * cell : 0), ey = cy + (c.h ? 0 : d * cell); ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(ex, ey); ctx.stroke(); const a = Math.atan2(ey - cy, ex - cx); ctx.beginPath(); ctx.moveTo(ex, ey); ctx.lineTo(ex - Math.cos(a - 0.5) * 14, ey - Math.sin(a - 0.5) * 14); ctx.moveTo(ex, ey); ctx.lineTo(ex - Math.cos(a + 0.5) * 14, ey - Math.sin(a + 0.5) * 14); ctx.stroke(); ctx.restore(); }
    if (perfStreak > 1) text(ctx, 'Perfect streak x' + perfStreak, G.W / 2, by + 104, 13, PAL.yel, 'center', 800);
    if (winT) { const w = Math.min(G.W - 40, 260), pts = Math.max(10, 100 - (moves - opt) * 5); block(ctx, G.W / 2 - w / 2, y0 + S / 2 - 34, w, 68, PAL.green, 14); text(ctx, moves <= opt ? 'Perfect escape!' : 'Escaped!', G.W / 2, y0 + S / 2 - 12, 22, '#06240c', 'center', 900); text(ctx, '+' + pts + ' points', G.W / 2, y0 + S / 2 + 14, 15, '#06240c', 'center', 800); }
    fxDraw(ctx);
    if (sh) ctx.restore();
  },
});
function pickToward([dr, dc]) { const c0 = cars[sel], r0 = c0.r + (c0.h ? 0 : (c0.l - 1) / 2), q0 = c0.c + (c0.h ? (c0.l - 1) / 2 : 0); let best = -1, bd = 1e9;
  cars.forEach((c, i) => { if (i === sel) return; const r = c.r + (c.h ? 0 : (c.l - 1) / 2), q = c.c + (c.h ? (c.l - 1) / 2 : 0), along = (r - r0) * dr + (q - q0) * dc, side = Math.abs((r - r0) * dc) + Math.abs((q - q0) * dr); if (along <= 0.1) return; const d = along + side * 2; if (d < bd) { bd = d; best = i; } });
  if (best >= 0) { sel = best; cars[sel].wob = 0.6; window.__vr.fx.sfx('tap'); dbg(); } }
function solve() { // BFS over lead positions → first move of a shortest solution
  const key = ps => ps.join(','), start = cars.map(c => c.h ? c.c : c.r), seen = new Map([[key(start), null]]), q = [start];
  const free = (ps, skip) => { const g = new Int8Array(N * N); cars.forEach((c, i) => { if (i === skip) return; for (let k = 0; k < c.l; k++) g[(c.h ? c.r : ps[i] + k) * N + (c.h ? ps[i] + k : c.c)] = 1; }); return g; };
  for (let h = 0; h < q.length && h < 60000; h++) { const ps = q[h]; if (ps[0] + cars[0].l >= N) { let k = key(ps), prev = seen.get(k), mv = null; while (prev) { mv = prev.mv; k = prev.k; prev = seen.get(k); } return mv; }
    for (let i = 0; i < cars.length; i++) { const c = cars[i], g = free(ps, i); for (const d of [-1, 1]) { let p = ps[i]; while (true) { p += d; if (p < 0 || p + c.l > N) break; const cell = d < 0 ? p : p + c.l - 1; if (g[c.h ? c.r * N + cell : cell * N + c.c]) break; const np = ps.slice(); np[i] = p; const k = key(np); if (!seen.has(k)) { seen.set(k, { k: key(ps), mv: [i, p] }); q.push(np); } } } } }
  return null; }
function showHint(G) { if (winT) return; const mv = solve(); if (!mv) return; hintMv = mv; hintT = 2.5; sel = mv[0]; cars[sel].wob = 0.6; G.fx.sfx('power'); dbg(); }
function undo(G) { if (winT || !hist.length) return; const [i, p] = hist.pop(); const c = cars[i]; if (c.h) c.c = p; else c.r = p; moves = Math.max(0, moves - 1); c.wob = 1; hud(G); dbg(); }
