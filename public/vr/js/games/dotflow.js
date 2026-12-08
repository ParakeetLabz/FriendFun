// Dot Flow — join each pair of matching dots with a path. Paths can't cross, and every cell must be filled.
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
let fxLast = 0;
function fxFrame(t) { const dt = Math.min(0.05, Math.max(0, t - fxLast)); fxLast = t; fxUpdate(dt); }
// ---- end FX ----

const LEVELS = [["..ab.", ".d.a.", ".....", "d.c..", "c.b.."], ["..bc.", "b..a.", "a.ec.", "...d.", ".ed.."], ["b...e", "c.bed", "..a..", ".cda.", "....."], ["ab....", "....cb", ".c...e", ".de..d", "......", "...a.."], ["fe..ba", "......", ".ed...", ".f..a.", "......", "dc.cb."], [".dcb..", "dc...b", "ef.fea", "......", "......", "...a.."], ["c......", "d......", "....cb.", ".....a.", ".......", ".f.fe.b", "..de..a"], ["ab.....", "..cb...", ".......", "....de.", "a.cdg..", "ef..fg.", "......."], ["...dcb.", ".....c.", "d.....b", "e.....a", "..f....", ".fga...", ".e....g"], [".ab.....", "a.d.....", "..c....b", "....e..c", "g...d...", "......fe", ".f......", ".g......"], [".gf...h.", "........", "...fe...", "..de....", "........", ".da.ab..", ".c...cb.", "......gh"], [".......c", ".cb...ad", "ed......", "....ba..", "........", "...g.h..", "e..f.gh.", "f......."]];
const COL = ['#ff4f5e', '#3d7bff', '#3fd65a', '#ffd23f', '#ff7a1a', '#21d4c4', '#ff4f9a', '#b05cff'];
let lv, n, dots, paths, drawing, lay, cur, pen, timeLeft, score, solvedT, msg, msgT, btns, lvT = 0, GG;
function load(i) {
  lv = i; const L = LEVELS[i]; n = L.length; dots = Array(n * n).fill(-1); paths = {};
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) { const ch = L[r][c]; if (ch !== '.') dots[r * n + c] = ch.charCodeAt(0) - 97; }
  const k = Math.max(...dots) + 1; for (let j = 0; j < k; j++) paths[j] = [];
  drawing = -1; pen = false; cur = 0; solvedT = 0; prevDone = {}; lvT = 0;
}
const owner = cell => { for (const k in paths) if (paths[k].includes(cell)) return +k; return -1; };
const adj = (a, b) => { const ar = Math.floor(a / n), ac = a % n, br = Math.floor(b / n), bc = b % n; return Math.abs(ar - br) + Math.abs(ac - bc) === 1; };
const complete = k => { const p = paths[k]; return p.length > 1 && dots[p[0]] === +k && dots[p[p.length - 1]] === +k && p[0] !== p[p.length - 1]; };
function startAt(cell) {
  if (dots[cell] >= 0) { const k = dots[cell]; paths[k] = [cell]; drawing = k; return true; }
  const k = owner(cell); if (k < 0) return false;
  const p = paths[k], i = p.indexOf(cell); paths[k] = p.slice(0, i + 1); drawing = k; return true;
}
function extend(cell) {
  if (drawing < 0) return;
  const p = paths[drawing], last = p[p.length - 1];
  if (cell === last) return;
  const back = p.indexOf(cell); if (back >= 0) { paths[drawing] = p.slice(0, back + 1); return; }
  if (!adj(last, cell)) return;
  if (complete(drawing)) return; // path already reached its partner
  if (dots[cell] >= 0 && dots[cell] !== drawing) return; // other color's dot blocks
  const o = owner(cell);
  if (o >= 0 && o !== drawing) { const q = paths[o]; paths[o] = q.slice(0, q.indexOf(cell)); }
  p.push(cell); lastK = drawing;
}
function extendTo(cell) {
  for (let g = 0; g < 2 * n && drawing >= 0; g++) {
    const p = paths[drawing], last = p[p.length - 1]; if (last === cell) return;
    if (p.includes(cell) || adj(last, cell)) { extend(cell); return; }
    const lr = Math.floor(last / n), lc = last % n, dr = Math.floor(cell / n) - lr, dc = cell % n - lc;
    const step = Math.abs(dc) >= Math.abs(dr) ? last + Math.sign(dc) : last + Math.sign(dr) * n;
    extend(step); if (paths[drawing][paths[drawing].length - 1] === last) return;
  }
}
// undo: drop the last cell of the pipe being drawn (or of the most recently touched pipe)
let lastK = -1;
function undo(G) { const k = drawing >= 0 ? drawing : lastK; if (k < 0 || !paths[k] || paths[k].length < 2) return; paths[k].pop(); cur = paths[k][paths[k].length - 1]; prevDone[k] = false; G.fx.sfx('tap'); check(G); }
function dotFace(ctx, cx, cy, s, happy, t) {
  const blink = Math.sin(t * 1.7) > 0.98 ? 0.15 : 1;
  ctx.fillStyle = '#fff'; for (const d of [-1, 1]) { ctx.beginPath(); ctx.ellipse(cx + d * s * 0.2, cy - s * 0.1, s * 0.12, s * 0.14 * blink, 0, 0, 7); ctx.fill(); }
  ctx.fillStyle = '#151530'; for (const d of [-1, 1]) { ctx.beginPath(); ctx.arc(cx + d * s * 0.2 + s * 0.02, cy - s * 0.08, s * 0.065 * blink, 0, 7); ctx.fill(); }
  ctx.strokeStyle = '#151530'; ctx.lineWidth = Math.max(1.5, s * 0.06); ctx.lineCap = 'round'; ctx.beginPath();
  if (happy) ctx.arc(cx, cy + s * 0.08, s * 0.14, 0.15, Math.PI - 0.15); else ctx.arc(cx, cy + s * 0.2, s * 0.06, 0, 7);
  ctx.stroke();
}
const filled = () => { let f = 0; for (let i = 0; i < n * n; i++) if (dots[i] >= 0 || owner(i) >= 0) f++; return f; };
let prevDone = {};
function check(G) {
  const ks = Object.keys(paths), allC = ks.every(complete);
  for (const k of ks) { const c = complete(k); if (c && !prevDone[k] && lay) { const e = paths[k][paths[k].length - 1]; fxBurst(lay.x0 + (e % n + 0.5) * lay.cell, lay.y0 + (Math.floor(e / n) + 0.5) * lay.cell, COL[k], 14, 150); fxPop(lay.x0 + (e % n + 0.5) * lay.cell, lay.y0 + (Math.floor(e / n) + 0.5) * lay.cell, lay.cell * 0.5, COL[k]); G.fx.sfx('coin'); G.fx.buzz(20); } prevDone[k] = c; }
  window.__dbg = { lv, n, done: ks.filter(complete).length, pairs: ks.length, filled: filled(), cells: n * n, score };
  if (allC && filled() === n * n && !solvedT) {
    solvedT = 0.001; fxConfetti(G, 80); FX.shake = 0.4; score += 100 + n * 10; timeLeft += 25; msg = 'Perfect flow! +25s'; msgT = 1.6; G.fx.sfx('power'); G.fx.flash('#3fd65a', 0.2);
    if (lvT < 10 + n * 3) { score += 50; msg = 'Speedy flow! +50 · +25s'; G.fx.combo(1 + Math.floor((10 + n * 3 - lvT) / 5)); G.fx.pop('SPEEDY +50', G.W / 2, lay ? lay.y0 - 50 : 120, '#ffd23f'); }
    G.setScore(score);
  } else if (allC) { msg = 'Every cell must be filled'; msgT = 1.8; G.fx.sfx('hurt'); }
}
function cellAt(x, y) { if (!lay) return -1; const c = Math.floor((x - lay.x0) / lay.cell), r = Math.floor((y - lay.y0) / lay.cell); return c < 0 || r < 0 || c >= n || r >= n ? -1 : r * n + c; }
function nextLevel(G) { if (lv + 1 >= LEVELS.length) { score += Math.ceil(timeLeft) * 2; G.setScore(score); G.over(score, 'All ' + LEVELS.length + ' boards flowed!'); return; } load(lv + 1); check(G); }
game2d({
  id: 'dotflow', title: 'Dot Flow',
  howto: 'Drag from a dot to its twin to draw a pipe. Pipes can\u2019t cross and must fill <b>every</b> cell. 12 boards, 5×5 to 8×8 — race the clock (each solve +25s). Solve a board fast for a <b>Speedy +50</b> bonus. Keyboard: arrows move, Space picks up / drops a pipe, Q clears, U undoes a step, N skips.',
  keys: '[Arrows] move · [Space] pick up / drop · [U] undo step · [Q] clear · [N] skip −20s',
  start(G) { score = 0; timeLeft = 120; msg = ''; msgT = 0; load(0); check(G); window.__lvl = i => { load(i); check(G); }; },
  onKey(G, e) { if (e.repeat || solvedT) return; if (e.code === 'KeyU' || e.code === 'KeyZ') undo(G); if (e.code === 'KeyN') { timeLeft -= 20; nextLevel(G); } },
  init(G) {
    GG = G;
    G.onDown((x, y) => {
      for (const b of btns || []) if (x > b.x && x < b.x + b.w && y > b.y && y < b.y + b.h) { b.fn(G); return; }
      if (solvedT) return; const c = cellAt(x, y); if (c >= 0) { startAt(c); cur = c; }
    });
    G.onMove((x, y, down) => { if (!down || drawing < 0 || solvedT) return; const c = cellAt(x, y); if (c >= 0) { extendTo(c); cur = c; } });
    G.onUp(() => { if (drawing >= 0) { drawing = -1; check(G); } });
    G.onPress(k => {
      if (solvedT) return;
      if (k === 'act') { if (pen) { pen = false; drawing = -1; check(G); G.fx.sfx('tap'); } else if (startAt(cur)) { pen = true; G.fx.sfx('select'); } return; }
      if (k === 'alt') { for (const q in paths) paths[q] = []; pen = false; drawing = -1; check(G); G.fx.sfx('dash'); return; }
      if (k === 'use') { undo(G); return; }
      const r = Math.floor(cur / n), c = cur % n;
      const nx = k === 'left' ? c - 1 : k === 'right' ? c + 1 : c, ny = k === 'up' ? r - 1 : k === 'down' ? r + 1 : r;
      if (nx < 0 || ny < 0 || nx >= n || ny >= n) return;
      cur = ny * n + nx; if (pen) G.fx.sfx('step'); if (pen) { extend(cur); const p = paths[drawing]; if (complete(drawing)) { pen = false; drawing = -1; check(G); } else if (p && p[p.length - 1] !== cur) { cur = p[p.length - 1]; } }
    });
  },
  update(G, dt) {
    if (msgT > 0) msgT -= dt;
    if (solvedT) { solvedT += dt; if (solvedT > 1.2) nextLevel(G); return; }
    timeLeft -= dt; lvT += dt; G.setScore(score, score + ' · ' + Math.max(0, Math.ceil(timeLeft)) + 's');
    if (timeLeft <= 0) G.over(score, 'Time\u2019s up — board ' + (lv + 1));
  },
  draw(G, ctx, t) {
    fxFrame(t); fxBg(G, ctx, t, '#1a1240', '#0b2035');
    if (!dots) return;
    const S = Math.min(G.W - 28, G.H - 270, 520), cell = S / n, x0 = (G.W - S) / 2, y0 = Math.max(G.top + 50, (G.H - S) / 2 - 20);
    lay = { x0, y0, cell };
    text(ctx, 'Board ' + (lv + 1) + ' / ' + LEVELS.length + '  ·  ' + n + '×' + n, G.W / 2, y0 - 26, 16, PAL.text);
    fxPlate(ctx, x0 - 8, y0 - 8, S + 16, S + 20, PAL.panel2, 14);
    for (let i = 0; i < n * n; i++) { const x = x0 + (i % n) * cell, y = y0 + Math.floor(i / n) * cell; const cg = ctx.createLinearGradient(0, y, 0, y + cell); cg.addColorStop(0, '#1d2650'); cg.addColorStop(1, '#141a38'); ctx.fillStyle = cg; rr(ctx, x + 1.5, y + 1.5, cell - 3, cell - 3, cell * 0.14); ctx.fill(); }
    // filled cell tint + path lines
    for (const k in paths) {
      const p = paths[k]; if (!p.length) continue; const col = COL[k];
      ctx.globalAlpha = complete(k) ? 0.28 : 0.14; ctx.fillStyle = col;
      for (const c of p) ctx.fillRect(x0 + (c % n) * cell + 1, y0 + Math.floor(c / n) * cell + 1, cell - 2, cell - 2);
      ctx.globalAlpha = 1;
      const trace = () => { ctx.beginPath(); p.forEach((c, j) => { const x = x0 + (c % n + 0.5) * cell, y = y0 + (Math.floor(c / n) + 0.5) * cell; j ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }); };
      ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      ctx.save(); if (complete(k)) { ctx.shadowColor = col; ctx.shadowBlur = 14; } ctx.strokeStyle = shade(col, 0.6); ctx.lineWidth = cell * 0.36; ctx.translate(0, 3); trace(); ctx.stroke(); ctx.restore();
      ctx.strokeStyle = col; ctx.lineWidth = cell * 0.34; trace(); ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,.3)'; ctx.lineWidth = cell * 0.08; ctx.save(); ctx.translate(-cell * 0.06, -cell * 0.06); trace(); ctx.stroke(); ctx.restore();
    }
    for (let i = 0; i < n * n; i++) if (dots[i] >= 0) {
      const x = x0 + (i % n) * cell, y = y0 + Math.floor(i / n) * cell, m = cell * 0.16;
      const k = dots[i], happy = complete(k), act = drawing === k, bob = act ? Math.sin(t * 10) * cell * 0.04 : 0;
      ctx.save(); ctx.shadowColor = 'rgba(0,0,0,.5)'; ctx.shadowBlur = 8; ctx.shadowOffsetY = 4; block(ctx, x + m, y + m + bob, cell - 2 * m, cell - 2 * m, COL[k], cell * 0.3); ctx.restore();
      dotFace(ctx, x + cell / 2, y + cell * 0.54 + bob, cell * 0.6, happy, t + i);
    }
    if (pen || (!G.pointer.down && cur >= 0 && !('ontouchstart' in window))) {
      const cc = pen && drawing >= 0 ? COL[drawing] : '#ffd23f', pul = 0.6 + 0.4 * Math.sin(t * 6);
      ctx.save(); ctx.shadowColor = cc; ctx.shadowBlur = 12 * pul; ctx.strokeStyle = cc; ctx.globalAlpha = pen ? 1 : 0.55 + 0.35 * pul; ctx.lineWidth = pen ? 3.5 : 2.5;
      rr(ctx, x0 + (cur % n) * cell + 3, y0 + Math.floor(cur / n) * cell + 3, cell - 6, cell - 6, cell * 0.16); ctx.stroke(); ctx.restore();
    }
    fxDraw(ctx);
    const ks = Object.keys(paths), done = ks.filter(complete).length, f = filled();
    text(ctx, 'Pairs ' + done + '/' + ks.length + '   ·   Fill ' + Math.round(f / (n * n) * 100) + '%', G.W / 2, y0 + S + 30, 14, PAL.muted, 'center', 700);
    // buttons
    const by = y0 + S + 52, bw = 118, bh = 40;
    btns = [
      { x: G.W / 2 - bw - 6, y: by, w: bw, h: bh, label: 'Clear', fn: () => { if (solvedT) return; for (const k in paths) paths[k] = []; check(G); } },
      { x: G.W / 2 + 6, y: by, w: bw, h: bh, label: 'Skip  −20s', fn: G2 => { if (solvedT) return; timeLeft -= 20; nextLevel(G2); } },
    ];
    for (const b of btns) { ctx.save(); ctx.shadowColor = 'rgba(0,0,0,.4)'; ctx.shadowBlur = 8; ctx.shadowOffsetY = 3; block(ctx, b.x, b.y, b.w, b.h, b.label === 'Clear' ? '#3a4a8a' : '#8a3a6a', 10); ctx.restore(); text(ctx, b.label, b.x + b.w / 2, b.y + b.h / 2 - 2, 14, PAL.text, 'center', 800); }
    if (msgT > 0) {
      ctx.globalAlpha = Math.min(1, msgT * 3); const w = Math.min(G.W - 40, 280);
      block(ctx, G.W / 2 - w / 2, y0 + S / 2 - 28, w, 56, solvedT ? PAL.green : PAL.hot, 14);
      text(ctx, msg, G.W / 2, y0 + S / 2 - 2, 18, '#101010', 'center', 900); ctx.globalAlpha = 1;
    }
  },
});
