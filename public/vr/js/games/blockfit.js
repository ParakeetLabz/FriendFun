// Block Fit — drag the three pieces onto the 10×10 board. Fill a whole row or column to clear it. No room for any piece = game over.
import { game2d, block, rr, text, PAL, shade, pick, randi } from '../vr2d.js?v=1';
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
const N = 10;
const SHAPES = [
  [[0, 0]], [[0, 0], [1, 0]], [[0, 0], [0, 1]], [[0, 0], [1, 0], [2, 0]], [[0, 0], [0, 1], [0, 2]],
  [[0, 0], [1, 0], [0, 1]], [[0, 0], [1, 0], [1, 1]], [[0, 0], [0, 1], [1, 1]], [[1, 0], [0, 1], [1, 1]],
  [[0, 0], [1, 0], [0, 1], [1, 1]], [[0, 0], [1, 0], [2, 0], [3, 0]], [[0, 0], [0, 1], [0, 2], [0, 3]],
  [[0, 0], [1, 0], [2, 0], [3, 0], [4, 0]], [[0, 0], [0, 1], [0, 2], [0, 3], [0, 4]],
  [[0, 0], [1, 0], [2, 0], [0, 1], [0, 2]], [[0, 0], [1, 0], [2, 0], [2, 1], [2, 2]], [[0, 0], [0, 1], [0, 2], [1, 2], [2, 2]], [[2, 0], [2, 1], [2, 2], [1, 2], [0, 2]],
  [[0, 0], [1, 0], [2, 0], [1, 1]], [[1, 0], [0, 1], [1, 1], [2, 1]], [[0, 0], [0, 1], [0, 2], [1, 1]], [[1, 0], [1, 1], [1, 2], [0, 1]],
  [[1, 0], [2, 0], [0, 1], [1, 1]], [[0, 0], [1, 0], [1, 1], [2, 1]], [[0, 0], [0, 1], [1, 1], [1, 2]], [[1, 0], [1, 1], [0, 1], [0, 2]],
  [[0, 0], [1, 0], [2, 0], [0, 1], [1, 1], [2, 1], [0, 2], [1, 2], [2, 2]], [[0, 0], [1, 0], [2, 0], [0, 1], [1, 1], [2, 1]], [[0, 0], [1, 0], [0, 1], [1, 1], [0, 2], [1, 2]],
  [[0, 0], [1, 0], [2, 0], [0, 1]], [[0, 0], [1, 0], [2, 0], [2, 1]], [[0, 0], [0, 1], [1, 1], [2, 1]], [[2, 0], [0, 1], [1, 1], [2, 1]],
];
const COLS = ['#ff4f5e', '#3d7bff', '#3fd65a', '#ffc21a', '#ff7a1a', '#21d4c4', '#ff4f9a', '#b05cff'];
let board, tray, sel, drag, ghost, score, combo, lay, clearing, overT, kb, best3, star = -1, G2, kbN = 0;
function moveStar() { const e = []; for (let i = 0; i < N * N; i++) if (!board[i]) e.push(i); star = e.length ? e[Math.floor(Math.random() * e.length)] : -1; }
const fits = (sh, gx, gy) => sh.every(([x, y]) => { const X = gx + x, Y = gy + y; return X >= 0 && Y >= 0 && X < N && Y < N && !board[Y * N + X]; });
const anyFit = sh => { for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (fits(sh, x, y)) return true; return false; };
const dims = sh => [Math.max(...sh.map(c => c[0])) + 1, Math.max(...sh.map(c => c[1])) + 1];
function refill() {
  // bias toward pieces that fit so the run feels fair, but big ones still show up
  tray = [];
  for (let i = 0; i < 3; i++) {
    let sh; for (let a = 0; a < 8; a++) { sh = pick(SHAPES); if (anyFit(sh)) break; }
    tray.push({ sh, col: pick(COLS), pop: 0 });
  }
}
function wouldClear(sh, gx, gy) {
  const b = board.slice(); for (const [x, y] of sh) b[(gy + y) * N + gx + x] = 1;
  const rows = [], cols = [];
  for (let r = 0; r < N; r++) { let f = true; for (let c = 0; c < N; c++) if (!b[r * N + c]) { f = false; break; } if (f) rows.push(r); }
  for (let c = 0; c < N; c++) { let f = true; for (let r = 0; r < N; r++) if (!b[r * N + c]) { f = false; break; } if (f) cols.push(c); }
  return { rows, cols };
}
function place(G, i, gx, gy) {
  const p = tray[i]; if (!p || !fits(p.sh, gx, gy)) return false;
  const { rows, cols } = wouldClear(p.sh, gx, gy);
  for (const [x, y] of p.sh) board[(gy + y) * N + gx + x] = { col: p.col, pop: 1 };
  score += p.sh.length; G.fx.sfx('tap');
  if (star >= 0 && board[star]) { score += 25; const sx = lay ? lay.x0 + (star % N + 0.5) * lay.cell : 0, sy = lay ? lay.y0 + (Math.floor(star / N) + 0.5) * lay.cell : 0; G.fx.sfx('coin'); G.fx.pop('+25 STAR', sx, sy, '#ffd23f'); G.fx.burst(sx, sy, '#ffd23f', 14); star = -2; }
  const lines = rows.length + cols.length;
  if (lines) {
    combo++; const pts = lines * 10 * lines * combo; score += pts;
    const cells = new Set(); rows.forEach(r => { for (let c = 0; c < N; c++) cells.add(r * N + c); }); cols.forEach(c => { for (let r = 0; r < N; r++) cells.add(r * N + c); });
    clearing = { cells: [...cells].map(k => ({ k, col: board[k].col })), t: 0, txt: (lines > 1 ? lines + ' lines! ' : '') + (combo > 1 ? 'Combo ×' + combo + '  ' : '') + '+' + pts };
    for (const k of cells) { if (lay) fxBurst(lay.x0 + (k % N + 0.5) * lay.cell, lay.y0 + (Math.floor(k / N) + 0.5) * lay.cell, board[k].col, 3, 140); board[k] = 0; }
    FX.shake = Math.min(1, 0.25 + lines * 0.15); G.fx.sfx(lines > 1 ? 'boom' : 'combo'); G.fx.buzz(30); if (combo > 1) G.fx.combo(combo); if (lines > 1) G.fx.flash('#ffd23f', 0.2);
  } else combo = 0;
  if (star < 0 || board[star]) moveStar();
  tray[i] = null;
  if (tray.every(t => !t)) refill();
  G.setScore(score);
  sel = tray.findIndex(t => t); if (sel < 0) sel = 0;
  dbg();
  if (!tray.some(t => t && anyFit(t.sh))) { overT = 0.001; G.fx.shake(1); }
  return true;
}
const dbg = () => { window.__dbg = { kb: kbN, star, score, filled: board.filter(Boolean).length, tray: tray.map(t => t ? t.sh.length : 0), combo, over: !!overT }; };
function boardCellFromDrag(x, y) {
  const p = tray[drag.i], [w, h] = dims(p.sh);
  const px = x - (w * lay.cell) / 2, py = y - drag.lift - (h * lay.cell) / 2;
  return [Math.round((px - lay.x0) / lay.cell), Math.round((py - lay.y0) / lay.cell)];
}
function eyes(ctx, cx, cy, s, t, happy) {
  const bl = Math.sin(t * 1.4) > 0.97 ? 0.2 : 1;
  ctx.fillStyle = '#fff'; for (const d of [-1, 1]) { ctx.beginPath(); ctx.ellipse(cx + d * s * 0.18, cy - s * 0.06, s * 0.11, s * 0.13 * bl, 0, 0, 7); ctx.fill(); }
  ctx.fillStyle = '#141433'; for (const d of [-1, 1]) { ctx.beginPath(); ctx.arc(cx + d * s * 0.18 + s * 0.02, cy - s * 0.04, s * 0.06 * bl, 0, 7); ctx.fill(); }
  ctx.strokeStyle = '#141433'; ctx.lineWidth = Math.max(1.2, s * 0.06); ctx.lineCap = 'round'; ctx.beginPath();
  if (happy) ctx.arc(cx, cy + s * 0.1, s * 0.1, 0.2, Math.PI - 0.2); else { ctx.moveTo(cx - s * 0.08, cy + s * 0.2); ctx.lineTo(cx + s * 0.08, cy + s * 0.2); } ctx.stroke();
}
let fxLast = 0;
game2d({
  id: 'blockfit', title: 'Block Fit',
  keys: '[1] [2] [3] / [Q] [E] pick piece · [Arrows] / [WASD] move · [Space] / [Enter] drop',
  howto: 'Drag pieces from the tray onto the board. Cover the gold star for +25. Fill a full row or column to clear it — clear several at once or in a row for combo points. When no piece fits, the run ends. Keyboard: 1/2/3 pick, arrows move, Space drops.',
  start(G) { G2 = G; board = Array(N * N).fill(0); score = 0; moveStar(); combo = 0; clearing = null; overT = 0; drag = null; sel = 0; kb = { x: 3, y: 3, on: false }; refill(); dbg();
    window.__jam = () => { board = Array(N * N).fill(0).map((_, i) => (i % N + Math.floor(i / N)) % 2 ? 0 : { col: '#3d7bff', pop: 0 }); tray = [{ sh: [[0, 0]], col: '#ffc21a', pop: 0 }, { sh: SHAPES[9], col: '#ff4f5e', pop: 0 }, { sh: SHAPES[9], col: '#ff4f5e', pop: 0 }]; sel = 0; kb = { x: 1, y: 0, on: true }; }; },
  init(G) {
    G.onDown((x, y, e) => {
      if (!lay || overT) return;
      for (let i = 0; i < 3; i++) { const s = lay.slots[i]; if (tray[i] && x >= s.x && x <= s.x + s.w && y >= s.y && y <= s.y + s.h) { drag = { i, x, y, lift: e.pointerType === 'touch' ? lay.cell * 2.2 : 0 }; sel = i; return; } }
    });
    G.onMove((x, y) => { if (drag) { drag.x = x; drag.y = y; const [gx, gy] = boardCellFromDrag(x, y); ghost = fits(tray[drag.i].sh, gx, gy) ? [gx, gy] : null; } });
    G.onUp((x, y) => { if (!drag) return; const [gx, gy] = boardCellFromDrag(x, y); const i = drag.i; drag = null; ghost = null; if (!place(G, i, gx, gy) && tray[i]) tray[i].pop = 1; });
    G.onPress(k => {
      if (overT) return;
      if (!tray[sel]) sel = tray.findIndex(t => t);
      kb.on = true; kbN++; const [w, h] = dims(tray[sel].sh);
      if (k === 'left') kb.x--; if (k === 'right') kb.x++; if (k === 'up') kb.y--; if (k === 'down') kb.y++;
      kb.x = Math.max(0, Math.min(N - w, kb.x)); kb.y = Math.max(0, Math.min(N - h, kb.y));
      if (k === 'act') { if (!place(G, sel, kb.x, kb.y) && tray[sel]) { tray[sel].pop = 1; FX.shake = 0.15; G.fx.sfx('hurt'); } } else G.fx.sfx('step');
    });
  },
  onKey(G, e) {
    const d = { Digit1: 0, Digit2: 1, Digit3: 2, KeyQ: -1, KeyE: -2 }[e.code];
    if (d == null || overT) return;
    if (d >= 0) { if (tray[d]) sel = d; } else { for (let s = 1; s <= 3; s++) { const j = (sel + (d === -1 ? -s : s) + 3) % 3; if (tray[j]) { sel = j; break; } } }
    kb.on = true; kbN++; G.fx.sfx('select'); if (tray[sel]) tray[sel].pop = 0.6;
  },
  update(G, dt) {
    for (let i = 0; i < N * N; i++) if (board[i] && board[i].pop) board[i].pop = Math.max(0, board[i].pop - dt * 5);
    for (const t of tray) if (t && t.pop) t.pop = Math.max(0, t.pop - dt * 4);
    if (clearing) { clearing.t += dt; if (clearing.t > 1.1) clearing = null; }
    if (overT) { overT += dt; if (overT > 1.2) G.over(score, 'No room left!'); }
  },
  draw(G, ctx, t) {
    const dtf = Math.min(0.05, Math.max(0, t - fxLast)); fxLast = t; fxUpdate(dtf);
    fxBg(G, ctx, t, '#1b1446', '#0c2a3a');
    if (!board) return;
    const sh = fxShakeBegin(ctx);
    const trayH = Math.min(150, G.H * 0.2);
    const S = Math.min(G.W - 24, G.H - G.top - trayH - 50, 520), cell = S / N, x0 = (G.W - S) / 2, y0 = G.top + 16 + Math.max(0, (G.H - G.top - S - trayH - 80) / 2);
    const ty = y0 + S + 22, sw = Math.min(170, (G.W - 24) / 3), tx0 = (G.W - sw * 3) / 2;
    lay = { x0, y0, cell, slots: [0, 1, 2].map(i => ({ x: tx0 + i * sw, y: ty, w: sw, h: trayH })) };
    window.__lay = lay;
    fxPlate(ctx, x0 - 8, y0 - 8, S + 16, S + 22, '#2a2f66', 14);
    // preview: ghost + lines it would clear
    let gpos = null, gsh = null, gcol = null;
    if (drag && ghost) { gpos = ghost; gsh = tray[drag.i].sh; gcol = tray[drag.i].col; }
    else if (!drag && kb.on && tray[sel]) { gsh = tray[sel].sh; gcol = tray[sel].col; gpos = [kb.x, kb.y]; }
    let hl = null; if (gpos && fits(gsh, gpos[0], gpos[1])) hl = wouldClear(gsh, gpos[0], gpos[1]);
    for (let i = 0; i < N * N; i++) {
      const c = i % N, r = Math.floor(i / N), x = x0 + c * cell, y = y0 + r * cell;
      const lit = hl && (hl.rows.includes(r) || hl.cols.includes(c));
      ctx.fillStyle = lit ? 'rgba(255,255,255,.16)' : (c + r) % 2 ? '#191d48' : '#1d2252'; rr(ctx, x + 1.5, y + 1.5, cell - 3, cell - 3, cell * 0.16); ctx.fill();
      const b = board[i]; if (!b) continue;
      const s = 1 + (b.pop || 0) * 0.18, w = cell * s, o = (cell - w) / 2;
      block(ctx, x + o + 1, y + o + 1, w - 2, w - 2, lit ? shade(b.col, 1.25) : b.col);
    }
    if (star >= 0 && !board[star]) { const cx = x0 + (star % N + 0.5) * cell, cy = y0 + (Math.floor(star / N) + 0.5) * cell, R = cell * (0.34 + 0.04 * Math.sin(t * 5));
      ctx.save(); ctx.translate(cx, cy); ctx.rotate(Math.sin(t * 2) * 0.2); ctx.shadowColor = '#ffd23f'; ctx.shadowBlur = 14; ctx.fillStyle = '#ffd23f'; ctx.beginPath(); for (let j = 0; j < 10; j++) { const r = j % 2 ? R * 0.45 : R, a = j * Math.PI / 5 - Math.PI / 2; ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r); } ctx.closePath(); ctx.fill(); ctx.restore(); }
    if (gpos) {
      const ok = fits(gsh, gpos[0], gpos[1]);
      ctx.globalAlpha = ok ? 0.45 : 0.25;
      for (const [x, y] of gsh) { const X = gpos[0] + x, Y = gpos[1] + y; if (X < N && Y < N) block(ctx, x0 + X * cell + 2, y0 + Y * cell + 2, cell - 4, cell - 4, ok ? gcol : '#ff3b3b'); }
      ctx.globalAlpha = 1;
    }
    if (clearing) {
      const k = clearing.t;
      for (const q of clearing.cells) { const x = x0 + (q.k % N) * cell, y = y0 + Math.floor(q.k / N) * cell, s = Math.max(0, 1 - k * 2.4); if (s <= 0) continue; ctx.globalAlpha = s; ctx.fillStyle = '#fff'; rr(ctx, x + cell * (1 - s) / 2, y + cell * (1 - s) / 2, cell * s, cell * s, 6); ctx.fill(); }
      ctx.globalAlpha = Math.min(1, (1.1 - k) * 3);
      ctx.save(); ctx.shadowColor = 'rgba(0,0,0,.6)'; ctx.shadowBlur = 10; text(ctx, clearing.txt, G.W / 2, y0 + S / 2 - k * 30, Math.min(30, G.W / 13), PAL.yel, 'center', 900); ctx.restore();
      ctx.globalAlpha = 1;
    }
    // tray
    const tc = Math.min(cell * 0.62, sw / 5.6, trayH / 5.6);
    for (let i = 0; i < 3; i++) {
      const s = lay.slots[i], p = tray[i];
      ctx.fillStyle = i === sel && kb.on ? 'rgba(255,210,63,.14)' : 'rgba(255,255,255,.05)'; rr(ctx, s.x + 4, s.y, s.w - 8, s.h, 14); ctx.fill();
      if (i === sel && kb.on) { ctx.strokeStyle = 'rgba(255,210,63,.6)'; ctx.lineWidth = 2; rr(ctx, s.x + 4, s.y, s.w - 8, s.h, 14); ctx.stroke(); }
      if (!p || (drag && drag.i === i)) continue;
      const [w, h] = dims(p.sh), wob = p.pop ? Math.sin(p.pop * 20) * 5 * p.pop : 0, fitsNow = anyFit(p.sh);
      const ox = s.x + (s.w - w * tc) / 2 + wob, oy = s.y + (s.h - h * tc) / 2;
      ctx.globalAlpha = fitsNow ? 1 : 0.35;
      for (const [x, y] of p.sh) block(ctx, ox + x * tc + 1, oy + y * tc + 1, tc - 2, tc - 2, p.col);
      eyes(ctx, ox + p.sh[0][0] * tc + tc / 2, oy + p.sh[0][1] * tc + tc * 0.48, tc, t + i * 2, fitsNow);
      ctx.globalAlpha = 1;
    }
    if (drag) {
      const p = tray[drag.i], [w, h] = dims(p.sh), px = drag.x - (w * cell) / 2, py = drag.y - drag.lift - (h * cell) / 2;
      ctx.save(); ctx.shadowColor = 'rgba(0,0,0,.5)'; ctx.shadowBlur = 16; ctx.shadowOffsetY = 10;
      for (const [x, y] of p.sh) block(ctx, px + x * cell + 1, py + y * cell + 1, cell - 2, cell - 2, p.col);
      ctx.restore(); eyes(ctx, px + p.sh[0][0] * cell + cell / 2, py + p.sh[0][1] * cell + cell * 0.48, cell, t, true);
    }
    if (combo > 1 && !clearing) text(ctx, 'Combo ×' + combo, G.W / 2, y0 + S + 10, 13, PAL.yel, 'center', 800);
    fxDraw(ctx);
    if (overT) { ctx.globalAlpha = Math.min(1, overT * 2); const w = Math.min(G.W - 40, 260); block(ctx, G.W / 2 - w / 2, y0 + S / 2 - 30, w, 60, '#e53950', 14); text(ctx, 'No room left!', G.W / 2, y0 + S / 2 - 2, 22, '#fff', 'center', 900); ctx.globalAlpha = 1; }
    if (sh) ctx.restore();
  },
});
