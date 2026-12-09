// Pipe Link — rotate pipe tiles so water flows from the pump to the drain before the clock runs dry.
import { game2d, block, rr, text, PAL, randi, shuffle, shade } from '../vr2d.js?v=1';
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

const DX = [0, 1, 0, -1], DY = [-1, 0, 1, 0]; // N E S W -> bits 1 2 4 8
const rot = m => ((m << 1) | (m >> 3)) & 15;
let star = -1, streakL = 0;
let n, mask, spin, src, dst, level, timeLeft, score, wet, won, cur, lay, winT, splash;
function gen() {
  n = Math.min(8, 4 + Math.floor((level - 1) / 2));
  mask = Array(n * n).fill(0); spin = Array(n * n).fill(0);
  // random DFS spanning tree -> every tile carries a pipe and a solution always exists
  const seen = Array(n * n).fill(false), st = [randi(0, n * n - 1)]; seen[st[0]] = true;
  while (st.length) {
    const c = st[st.length - 1], x = c % n, y = Math.floor(c / n);
    const dirs = shuffle([0, 1, 2, 3]).filter(d => { const nx = x + DX[d], ny = y + DY[d]; return nx >= 0 && ny >= 0 && nx < n && ny < n && !seen[ny * n + nx]; });
    if (!dirs.length) { st.pop(); continue; }
    const d = dirs[0], nc = (y + DY[d]) * n + x + DX[d];
    mask[c] |= 1 << d; mask[nc] |= 1 << ((d + 2) % 4); seen[nc] = true; st.push(nc);
  }
  src = randi(0, n - 1) * n; dst = randi(0, n - 1) * n + n - 1;
  mask[src] |= 8; mask[dst] |= 2;
  const sol = mask.slice();
  window.__taps = () => mask.map((m, i) => { for (let r = 0; r < 4; r++) { if (m === sol[i]) return r; m = rot(m); } return 0; });
  // scramble rotations (make sure it doesn't start solved)
  do { for (let i = 0; i < n * n; i++) { const k = randi(0, 3); for (let j = 0; j < k; j++) mask[i] = rot(mask[i]); } flow(); } while (won);
  cur = 0; winT = 0;
  do { star = randi(0, n * n - 1); } while (star === src || star === dst);
  timeLeft = Math.max(timeLeft || 0, 0) * 0.4 + 15 + n * n * 1.2;
}
function flow() {
  wet = Array(n * n).fill(0); won = false;
  if (!(mask[src] & 8)) return;
  const q = [src]; wet[src] = 1;
  while (q.length) {
    const c = q.shift(), x = c % n, y = Math.floor(c / n);
    for (let d = 0; d < 4; d++) {
      if (!(mask[c] & (1 << d))) continue;
      const nx = x + DX[d], ny = y + DY[d];
      if (nx < 0 || ny < 0 || nx >= n || ny >= n) continue;
      const nc = ny * n + nx;
      if (!wet[nc] && (mask[nc] & (1 << ((d + 2) % 4)))) { wet[nc] = wet[c] + 1; q.push(nc); }
    }
  }
  won = !!wet[dst] && !!(mask[dst] & 2);
}
function machine(ctx, x, y, w, h, col, t, on, pump) {
  ctx.save(); ctx.shadowColor = 'rgba(0,0,0,.5)'; ctx.shadowBlur = 10; ctx.shadowOffsetY = 4; block(ctx, x, y, w, h, col, 6); ctx.restore();
  const cx = x + w / 2, cy = y + h * 0.42;
  ctx.fillStyle = '#10142a'; ctx.beginPath(); ctx.arc(cx - w * 0.2, cy, w * 0.1, 0, 7); ctx.arc(cx + w * 0.2, cy, w * 0.1, 0, 7); ctx.fill();
  ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(cx - w * 0.17, cy - w * 0.04, w * 0.04, 0, 7); ctx.arc(cx + w * 0.23, cy - w * 0.04, w * 0.04, 0, 7); ctx.fill();
  ctx.strokeStyle = '#10142a'; ctx.lineWidth = 2; ctx.beginPath(); if (on) ctx.arc(cx, cy + h * 0.12, w * 0.16, 0.2, Math.PI - 0.2); else { ctx.moveTo(cx - w * 0.12, cy + h * 0.2); ctx.lineTo(cx + w * 0.12, cy + h * 0.2); } ctx.stroke();
  if (pump) { const bob = Math.sin(t * 6) * 2; ctx.fillStyle = 'rgba(95,241,255,.8)'; ctx.beginPath(); ctx.arc(cx, y - 6 + bob, 4, 0, 7); ctx.fill(); }
}
const dbg = () => { window.__dbg = { level, n, won, cur, mask: mask.join(','), star, timeLeft: Math.round(timeLeft), score, wet: wet.filter(Boolean).length }; };
function turn(G, i, back) {
  if (won) return;
  if (back) { mask[i] = rot(rot(rot(mask[i]))); spin[i] = 1; } else { mask[i] = rot(mask[i]); spin[i] = -1; } G.fx.sfx(wet[i] ? 'tap' : 'step'); flow(); dbg();
  if (lay) { const cx = lay.x0 + (i % n + 0.5) * lay.cell, cy = lay.y0 + (Math.floor(i / n) + 0.5) * lay.cell; fxPop(cx, cy, lay.cell * 0.4, wet[i] ? PAL.cool : '#9aa6c8'); if (wet[i]) fxBurst(cx, cy, '#5ff1ff', 5, 90); }
  if (won) { fxConfetti(G, 60); FX.shake = 0.5; if (lay) { const cx = lay.x0 + lay.cell * n + 18, cy = lay.y0 + (Math.floor(dst / n) + 0.5) * lay.cell; fxBurst(cx, cy, '#5ff1ff', 30, 220); } const bonus = Math.ceil(timeLeft); const sb = wet[star] ? 50 * level : 0; score += 100 * level + bonus + sb; G.setScore(score); winT = 0.001; splash = bonus; G.fx.sfx('power'); G.fx.shake(0.6); G.fx.flash('#5ff1ff', 0.2); streakL++; G.fx.combo(streakL);
    if (lay) { G.fx.pop('+' + (100 * level + bonus), G.W / 2, lay.y0 - 50, '#5ff1ff'); if (sb) { const sx = lay.x0 + (star % n + 0.5) * lay.cell, sy = lay.y0 + (Math.floor(star / n) + 0.5) * lay.cell; G.fx.burst(sx, sy, '#ffd23f', 24); setTimeout(() => G.fx.pop('STAR +' + sb, sx, sy, '#ffd23f'), 250); } } }
}
game2d({
  id: 'pipelink', title: 'Pipe Link', bg: '#0a1424',
  howto: 'Tap a pipe to turn it. Link the pump (left) to the drain (right) so water runs through. Every level is bigger — beat the clock! Water through the gold star valve when you link = big bonus. Keyboard: arrows move, Space/E turn, Q turns back.',
  keys: '[Arrows] move · [Space] turn · [Q] turn back',
  start(G) { level = 1; score = 0; streakL = 0; timeLeft = 0; gen(); flow(); dbg(); window.__time0 = () => { timeLeft = 0.3; }; },
  init(G) {
    G.onTap((x, y) => {
      if (!lay) return;
      const c = Math.floor((x - lay.x0) / lay.cell), r = Math.floor((y - lay.y0) / lay.cell);
      if (c < 0 || r < 0 || c >= n || r >= n) return;
      cur = r * n + c; turn(G, cur);
    });
    G.onPress(k => {
      const x = cur % n, y = Math.floor(cur / n);
      if (k === 'left' && x > 0) cur--; if (k === 'right' && x < n - 1) cur++;
      if (k === 'up' && y > 0) cur -= n; if (k === 'down' && y < n - 1) cur += n;
      if (k === 'act' || k === 'use') turn(G, cur); if (k === 'alt') turn(G, cur, true);
      if (['left', 'right', 'up', 'down'].includes(k)) dbg();
    });
  },
  update(G, dt) {
    for (let i = 0; i < n * n; i++) { if (spin[i] < 0) spin[i] = Math.min(0, spin[i] + dt * 9); else if (spin[i] > 0) spin[i] = Math.max(0, spin[i] - dt * 9); }
    if (won) {
      winT += dt;
      if (winT > 1.4) { level++; gen(); flow(); dbg(); }
      return;
    }
    timeLeft -= dt;
    G.setScore(score, score + ' · ' + Math.max(0, Math.ceil(timeLeft)) + 's');
    if (timeLeft < 5 && Math.ceil(timeLeft) !== Math.ceil(timeLeft + dt)) G.fx.sfx('tap');
    if (timeLeft <= 0) { timeLeft = 0; G.fx.shake(0.8); G.over(score, 'Out of time — level ' + level); }
  },
  draw(G, ctx, t) {
    fxFrame(t); fxBg(G, ctx, t, '#06223a', '#0b1030');
    if (!mask) return;
    const S = Math.min(G.W - 64, G.H - 230, 520), cell = S / n, x0 = (G.W - S) / 2, y0 = Math.max(G.top + 56, (G.H - S) / 2);
    lay = { x0, y0, cell };
    text(ctx, 'Level ' + level + '  ·  ' + n + '×' + n, G.W / 2, y0 - 38, 17, PAL.text);
    const low = timeLeft < 10 && !won;
    // time bar
    const tb = Math.min(1, timeLeft / (15 + n * n * 1.2));
    ctx.fillStyle = PAL.panel; rr(ctx, x0, y0 - 22, S, 8, 4); ctx.fill();
    ctx.fillStyle = low ? (Math.sin(t * 12) > 0 ? PAL.pink : PAL.hot) : PAL.cool; rr(ctx, x0, y0 - 22, S * tb, 8, 4); ctx.fill();
    fxPlate(ctx, x0 - 8, y0 - 8, S + 16, S + 20, '#1b2a4a', 14);
    // pump & drain
    const sy = y0 + Math.floor(src / n) * cell, dy = y0 + Math.floor(dst / n) * cell;
    machine(ctx, x0 - 30, sy + cell * 0.12, 24, cell * 0.76, PAL.hot, t, true, true);
    machine(ctx, x0 + S + 6, dy + cell * 0.12, 24, cell * 0.76, won ? PAL.cool : PAL.green, t, won, false);
    const maxWet = Math.max(1, ...wet);
    for (let i = 0; i < n * n; i++) {
      const c = i % n, r = Math.floor(i / n), x = x0 + c * cell, y = y0 + r * cell, w = cell;
      const cg = ctx.createLinearGradient(0, y, 0, y + w); cg.addColorStop(0, (c + r) % 2 ? '#1a2a4d' : '#1e3158'); cg.addColorStop(1, (c + r) % 2 ? '#111d38' : '#142443'); ctx.fillStyle = cg; rr(ctx, x + 1.5, y + 1.5, w - 3, w - 3, w * 0.12); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,.05)'; ctx.fillRect(x + 3, y + 3, w - 6, 2);
      for (const [bx, by] of [[0.14, 0.14], [0.86, 0.14], [0.14, 0.86], [0.86, 0.86]]) { ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.beginPath(); ctx.arc(x + w * bx, y + w * by, w * 0.03, 0, 7); ctx.fill(); }
      const isWet = wet[i] && (!won || winT * maxWet * 1.6 >= wet[i] - 1 || true);
      const col = isWet ? (won ? '#5ff1ff' : PAL.cool) : '#7d89ad';
      ctx.save(); ctx.translate(x + w / 2, y + w / 2); ctx.rotate(spin[i] * Math.PI / 2);
      const L = w / 2, th = w * 0.26;
      ctx.fillStyle = '#0c1630';
      for (let d = 0; d < 4; d++) if (mask[i] & (1 << d)) { ctx.save(); ctx.rotate(d * Math.PI / 2); ctx.fillRect(-th / 2 - 2, -L, th + 4, L + th / 2); ctx.restore(); }
      ctx.fillStyle = col;
      for (let d = 0; d < 4; d++) if (mask[i] & (1 << d)) { ctx.save(); ctx.rotate(d * Math.PI / 2); ctx.fillRect(-th / 2, -L, th, L + th / 2); ctx.fillStyle = 'rgba(255,255,255,.25)'; ctx.fillRect(-th / 2, -L, th * 0.3, L); ctx.fillStyle = col; ctx.restore(); }
      ctx.beginPath(); ctx.arc(0, 0, th * 0.62, 0, 7); ctx.fill();
      if (isWet) { ctx.fillStyle = 'rgba(255,255,255,.75)'; for (let d = 0; d < 4; d++) if (mask[i] & (1 << d)) { const ph = (t * 1.6 + wet[i] * 0.37 + d * 0.21) % 1; ctx.save(); ctx.rotate(d * Math.PI / 2); ctx.beginPath(); ctx.arc(th * 0.12, -L * (won ? ph : 1 - ph), th * 0.14, 0, 7); ctx.fill(); ctx.restore(); } }
      const deg = [1, 2, 4, 8].filter(b => mask[i] & b).length;
      if (deg === 1) { ctx.fillStyle = isWet ? '#fff' : '#a9b3d2'; ctx.beginPath(); ctx.arc(0, 0, th * 0.35, 0, 7); ctx.fill(); }
      ctx.restore();
      if (i === star) { ctx.save(); ctx.translate(x + w * 0.82, y + w * 0.18); ctx.rotate(t); ctx.fillStyle = wet[i] ? '#ffd23f' : '#a8913a'; ctx.shadowColor = '#ffd23f'; ctx.shadowBlur = wet[i] ? 12 : 0; ctx.beginPath(); for (let k = 0; k < 10; k++) { const rr2 = k % 2 ? w * 0.06 : w * 0.14, a = k * Math.PI / 5; ctx.lineTo(Math.sin(a) * rr2, -Math.cos(a) * rr2); } ctx.closePath(); ctx.fill(); ctx.restore(); }
      if (i === cur && !won) { ctx.save(); ctx.strokeStyle = PAL.yel; ctx.shadowColor = PAL.yel; ctx.shadowBlur = 8 + Math.sin(t * 6) * 4; ctx.lineWidth = 3; rr(ctx, x + 3, y + 3, w - 6, w - 6, w * 0.14); ctx.stroke(); ctx.restore(); }
    }
    if (won) {
      const a = Math.min(1, winT * 3);
      ctx.globalAlpha = a; block(ctx, G.W / 2 - 120, y0 + S / 2 - 40, 240, 80, PAL.green, 16);
      text(ctx, 'Linked!', G.W / 2, y0 + S / 2 - 12, 28, '#04200b', 'center', 900);
      text(ctx, '+' + (100 * level) + '  +' + splash + 's bonus', G.W / 2, y0 + S / 2 + 18, 15, '#04200b', 'center', 800);
      ctx.globalAlpha = 1;
    } else text(ctx, 'Tap pipes to turn them', G.W / 2, y0 + S + 34, 14, PAL.muted, 'center', 700);
    fxDraw(ctx);
  },
});
