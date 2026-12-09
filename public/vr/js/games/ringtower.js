// Ring Tower — move the whole stack to the right-hand peg, one ring at a time, never placing a big ring on a smaller one.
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
const RC = ['#ff4f5e', '#ff7a1a', '#ffc21a', '#3fd65a', '#21d4c4', '#3d7bff', '#b05cff'];
let rings, pegs, held, from, moves, score, cur, lay, doneT, shakeP, btns, lastPts, hover, hist = [], streak = 0, GG;
const optimal = () => (1 << rings) - 1;
function load(n) { rings = n; pegs = [[], [], []]; for (let s = n; s >= 1; s--) pegs[0].push(s); held = 0; from = -1; moves = 0; doneT = 0; shakeP = [0, 0, 0]; cur = 0; hist = []; dbg(); }
// undo the last move (it still counts as a move, so it can't be used to farm points)
function undo(G) { if (doneT) return; if (held) { pegs[from].push(held); held = 0; from = -1; G.fx.sfx('tap'); dbg(); return; } const h = hist.pop(); if (!h) { G.fx.sfx('hurt'); return; } pegs[h[0]].push(pegs[h[1]].pop()); moves++; cur = h[0]; G.fx.sfx('dash'); hud(G); dbg(); }
const dbg = () => { window.__dbg = { rings, moves, score, pegs: pegs.map(p => p.slice()), held, won: !!doneT }; };
const hud = G => G.setScore(score, score + ' · ' + moves + '/' + optimal());
function act(G, i) {
  if (doneT) return;
  cur = i;
  if (!held) { if (!pegs[i].length) { shakeP[i] = 1; G.fx.sfx('hurt'); return; } held = pegs[i].pop(); from = i; G.fx.sfx('jump'); dbg(); return; }
  const top = pegs[i][pegs[i].length - 1];
  if (top && top < held) { shakeP[i] = 1; FX.shake = 0.15; G.fx.sfx('hurt'); G.fx.buzz(40); return; }
  pegs[i].push(held);
  if (i !== from) { moves++; hist.push([from, i]); G.fx.sfx('step'); if (lay) fxBurst(lay.px[i], lay.top(i, pegs[i].length - 1), RC[held - 1], 6, 90); } else G.fx.sfx('tap');
  held = 0; from = -1; hud(G); dbg();
  if (pegs[2].length === rings) {
    const eff = optimal() / moves; lastPts = Math.round(100 * rings * eff);
    if (moves === optimal()) { streak++; const b = 25 * streak; lastPts += b; G.fx.combo(streak); G.fx.toast('Perfect streak x' + streak + ' · +' + b); G.fx.sfx('power'); } else { streak = 0; G.fx.sfx('win'); }
    score += lastPts; G.fx.flash('#3fd65a', 0.2); hud(G); doneT = 0.001; fxConfetti(G, 60 + rings * 8); dbg();
  }
}
function ringShape(ctx, cx, y, w, h, col, t, face, happy) {
  ctx.save(); ctx.shadowColor = 'rgba(0,0,0,.45)'; ctx.shadowBlur = 8; ctx.shadowOffsetY = 4;
  block(ctx, cx - w / 2, y, w, h, col, h * 0.45); ctx.restore();
  const g = ctx.createLinearGradient(cx - w / 2, 0, cx + w / 2, 0); g.addColorStop(0, 'rgba(0,0,0,.18)'); g.addColorStop(0.35, 'rgba(255,255,255,.12)'); g.addColorStop(1, 'rgba(0,0,0,.22)');
  ctx.fillStyle = g; rr(ctx, cx - w / 2, y, w, h * 0.88, h * 0.45); ctx.fill();
  if (face) {
    const s = h, bl = Math.sin(t * 1.4 + w) > 0.97 ? 0.2 : 1;
    ctx.fillStyle = '#fff'; for (const d of [-1, 1]) { ctx.beginPath(); ctx.ellipse(cx + d * s * 0.42, y + h * 0.42, s * 0.17, s * 0.2 * bl, 0, 0, 7); ctx.fill(); }
    ctx.fillStyle = '#141433'; for (const d of [-1, 1]) { ctx.beginPath(); ctx.arc(cx + d * s * 0.42, y + h * 0.45, s * 0.09 * bl, 0, 7); ctx.fill(); }
    ctx.strokeStyle = '#141433'; ctx.lineWidth = Math.max(1.5, s * 0.08); ctx.lineCap = 'round'; ctx.beginPath();
    if (happy) ctx.arc(cx, y + h * 0.55, s * 0.16, 0.2, Math.PI - 0.2); else ctx.arc(cx, y + h * 0.8, s * 0.09, 0, 7); ctx.stroke();
  }
}
let fxLast = 0;
game2d({
  id: 'ringtower', title: 'Ring Tower',
  howto: 'Move every ring from the left peg to the <b>right</b> peg. Tap a peg to lift its top ring, tap another peg to drop it. A ring can never sit on a smaller one. Start with 3 rings and work up to 7 — the fewer moves, the more points. Perfect towers in a row build a <b>streak bonus</b>. Keyboard: ◀ ▶ + Space, or 1/2/3 · U undoes a move (counts as a move).',
  keys: '[←] [→] pick peg · [Space] lift / drop · [1] [2] [3] pegs · [U] undo · [Q] restart tower',
  start(G) { score = 0; lastPts = 0; streak = 0; load(3); hud(G); window.__rings = n => { load(n); hud(G); }; },
  init(G) {
    G.onDown((x, y) => {
      if (!lay) return;
      for (const b of btns || []) if (x > b.x && x < b.x + b.w && y > b.y && y < b.y + b.h) { b.fn(G); return; }
      if (y < lay.y0 - 40 || y > lay.base + 40) return;
      let i = 0, d = 1e9; lay.px.forEach((px, k) => { if (Math.abs(x - px) < d) { d = Math.abs(x - px); i = k; } }); act(G, i);
    });
    G.onPress(k => { if (k === 'left') cur = (cur + 2) % 3; if (k === 'right') cur = (cur + 1) % 3; if (k === 'left' || k === 'right') G.fx.sfx('tap'); if (k === 'act' || k === 'down' || k === 'up') act(G, cur); if (k === 'use') undo(G); if (k === 'alt' && !doneT) { load(rings); hud(G); G.fx.sfx('dash'); } });
  },
  onKey(G, e) { if (e.repeat) return; const m = /^Digit([1-3])$/.exec(e.code); if (m) act(G, +m[1] - 1); if (e.code === 'KeyU' || e.code === 'KeyZ') undo(G); },
  update(G, dt) {
    for (let i = 0; i < 3; i++) shakeP[i] = Math.max(0, shakeP[i] - dt * 3);
    if (doneT) { doneT += dt; if (doneT > 2) { if (rings >= 7) G.over(score, 'Grand tower complete!'); else { load(rings + 1); hud(G); } } }
  },
  draw(G, ctx, t) {
    const dtf = Math.min(0.05, Math.max(0, t - fxLast)); fxLast = t; fxUpdate(dtf);
    fxBg(G, ctx, t, '#1c2a4a', '#3a1d33');
    if (!pegs) return;
    const sh = fxShakeBegin(ctx);
    const W = Math.min(G.W - 16, 760), x0 = (G.W - W) / 2, colW = W / 3;
    const maxW = colW * 0.94, minW = Math.max(26, colW * 0.3);
    const rh = Math.min(30, (G.H - G.top - 260) / 8.2), base = G.top + 110 + rh * 8.6 + Math.max(0, (G.H - G.top - rh * 8.6 - 300) / 2);
    const px = [0, 1, 2].map(i => x0 + colW * (i + 0.5)), y0 = base - rh * (rings + 1.6);
    const wOf = s => minW + (maxW - minW) * (rings === 1 ? 1 : (s - 1) / (rings - 1));
    lay = { px, base, y0, top: (i, k) => base - (k + 1) * rh }; window.__lay = { px, base };
    text(ctx, rings + ' rings  ·  best possible ' + optimal() + ' moves', G.W / 2, G.top + 22, 15, PAL.muted, 'center', 700);
    if (streak) text(ctx, '★ streak x' + streak, G.W / 2 + 120, G.top + 48, 14, PAL.yel, 'center', 900);
    text(ctx, 'Moves ' + moves, G.W / 2, G.top + 48, 20, moves > optimal() ? PAL.hot : PAL.text, 'center', 900);
    // base platform
    fxPlate(ctx, x0 + 4, base, W - 8, 26, '#8a5a3a', 10);
    ctx.fillStyle = 'rgba(255,255,255,.1)'; for (let k = 0; k < 10; k++) ctx.fillRect(x0 + 14 + k * (W - 28) / 10, base + 6, (W - 28) / 20, 2);
    for (let i = 0; i < 3; i++) {
      const sx = Math.sin(shakeP[i] * 30) * 6 * shakeP[i], cx = px[i] + sx, ph = rh * (rings + 1.2);
      // peg
      const pg = ctx.createLinearGradient(cx - 6, 0, cx + 6, 0); pg.addColorStop(0, '#6b4226'); pg.addColorStop(0.5, '#c08a5a'); pg.addColorStop(1, '#5a361e');
      ctx.fillStyle = pg; rr(ctx, cx - 6, base - ph, 12, ph + 2, 6); ctx.fill();
      ctx.fillStyle = '#d9a46e'; ctx.beginPath(); ctx.arc(cx, base - ph, 7, 0, 7); ctx.fill();
      if (i === 2) { ctx.globalAlpha = 0.5 + 0.3 * Math.sin(t * 3); text(ctx, '★ GOAL', cx, base + 44, 13, PAL.yel, 'center', 900); ctx.globalAlpha = 1; }
      if (i === cur && !('ontouchstart' in window)) { const pul = 0.6 + 0.4 * Math.sin(t * 5); ctx.save(); ctx.fillStyle = 'rgba(255,210,63,.06)'; rr(ctx, px[i] - colW / 2 + 6, y0 - 70, colW - 12, base - y0 + 66, 14); ctx.fill(); ctx.shadowColor = '#ffd23f'; ctx.shadowBlur = 12 * pul; ctx.strokeStyle = `rgba(255,210,63,${0.45 + 0.4 * pul})`; ctx.lineWidth = 2.5; rr(ctx, px[i] - colW / 2 + 6, y0 - 70, colW - 12, base - y0 + 66, 14); ctx.stroke(); ctx.restore(); text(ctx, String(i + 1), px[i], y0 - 84, 13, PAL.yel, 'center', 900); }
      pegs[i].forEach((s, k) => { const w = wOf(s); ringShape(ctx, cx, base - (k + 1) * rh, w, rh - 2, RC[(s - 1) % 7], t, k === pegs[i].length - 1, doneT > 0); });
    }
    if (held) {
      const w = wOf(held), hx = px[cur], hy = y0 - 56 + Math.sin(t * 5) * 4;
      ctx.fillStyle = 'rgba(0,0,0,.25)'; ctx.beginPath(); ctx.ellipse(hx, y0 - 8, w * 0.4, 5, 0, 0, 7); ctx.fill();
      ringShape(ctx, hx, hy, w, rh - 2, RC[(held - 1) % 7], t, true, true);
    }
    // buttons
    const by = base + 60, bw = 120;
    btns = [
      { x: G.W / 2 - bw - 6, y: by, w: bw, h: 40, label: 'Restart', col: '#4a3a8a', fn: G2 => { if (!doneT) { load(rings); hud(G2); } } },
      { x: G.W / 2 + 6, y: by, w: bw, h: 40, label: 'End run', col: '#8a3a4a', fn: G2 => { if (!doneT) G2.over(score, 'Stopped at ' + rings + ' rings'); } },
    ];
    for (const b of btns) { block(ctx, b.x, b.y, b.w, b.h, b.col, 10); text(ctx, b.label, b.x + b.w / 2, b.y + 18, 15, '#fff', 'center', 800); }
    if (doneT) { const w = Math.min(G.W - 40, 280); block(ctx, G.W / 2 - w / 2, y0 - 10, w, 64, PAL.green, 14); text(ctx, moves === optimal() ? 'Perfect tower!' : 'Tower moved!', G.W / 2, y0 + 12, 22, '#06240c', 'center', 900); text(ctx, '+' + lastPts + ' points', G.W / 2, y0 + 36, 14, '#06240c', 'center', 800); }
    fxDraw(ctx);
    if (sh) ctx.restore();
  },
});
