// Crate Shove — push every crate onto a glowing pad. 12 original levels, undo, move counter.
import { game2d, block, rr, text, shade, PAL } from '../vr2d.js?v=1';
const LV = [{"r":["#######","#     #","# @$ .#","#     #","#######"],"par":2},{"r":["########","# .  . #","# $##$ #","#  @   #","# $##$ #","# .  . #","########"],"par":11},{"r":["  ######","  #    #","### $$ #","#  .@. #","# #  ###","#   ##","#####"],"par":10},{"r":["#######","#.  # #","# $   #","## #$ #"," # .@ #"," ######"],"par":14},{"r":["########","#  .   #","# #$## #","# $ @  #","##  .# #"," #     #"," #######"],"par":20},{"r":["########","#  . ###","# .  $ #","#$   # #","# $#$  #","#.     #","#  .@ ##","########"],"par":29},{"r":["#######","# .  .#","# ##  #","#   @ #","#  $ .#","# $  $#","#     #","#######"],"par":35},{"r":["########","##  .$ #","#  . $ #","##     #","#@  $# #","# .   ##","########"],"par":27},{"r":["########","#  .  ##","#  # $.#","# $  $ #","# #. $ #","# .   @#","########"],"par":27},{"r":["#########","#  # #  #","#  .    #","#       #","## #$# .#","##@ $  ##","# .$ # ##","#########"],"par":37},{"r":["#########","#.#   # #","#.  @$ .#","# .  $###","#$      #","#     $ #","#       #","#########"],"par":38},{"r":["########","#  # ..#","#.#  $ #","#  @$ ##","# $$   #","#. # # #","########"],"par":49}];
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

let li, walls, inside, goals, boxes, pl, vis, face, hist, moves, score, banner, W0, H0, L, bump, walkT, levelPts, parStreak = 0, squash = null, G2;
const key = (x, y) => y * 64 + x;
function load(i) {
  li = i; const rows = LV[i].r; H0 = rows.length; W0 = Math.max(...rows.map(r => r.length));
  walls = new Set(); goals = new Set(); boxes = []; inside = new Set(); hist = []; moves = 0; banner = null; bump = 0;
  rows.forEach((r, y) => [...r].forEach((ch, x) => { if (ch === '#') walls.add(key(x, y)); if ('.*+'.includes(ch)) goals.add(key(x, y)); if ('$*'.includes(ch)) boxes.push({ x, y, vx: x, vy: y }); if ('@+'.includes(ch)) pl = { x, y, vx: x, vy: y }; }));
  const q = [[pl.x, pl.y]]; inside.add(key(pl.x, pl.y));
  while (q.length) { const [x, y] = q.pop(); for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const k = key(x + dx, y + dy); if (x + dx < 0 || y + dy < 0 || x + dx >= W0 || y + dy >= H0 || walls.has(k) || inside.has(k)) continue; inside.add(k); q.push([x + dx, y + dy]); } }
  face = [0, 1]; parts = [];
}
const boxAt = (x, y) => boxes.find(b => b.x === x && b.y === y);
const solved = () => boxes.every(b => goals.has(key(b.x, b.y)));
function step(dx, dy) {
  if (banner) return; face = [dx, dy];
  const nx = pl.x + dx, ny = pl.y + dy; if (walls.has(key(nx, ny))) { bump = 0.15; G2 && G2.fx.sfx('tap'); return; }
  const b = boxAt(nx, ny);
  if (b) { const bx = nx + dx, by = ny + dy; if (walls.has(key(bx, by)) || boxAt(bx, by)) { bump = 0.15; G2 && (G2.fx.sfx('hit'), G2.fx.buzz(20)); return; } }
  hist.push({ p: [pl.x, pl.y], b: boxes.map(o => [o.x, o.y]), m: moves });
  if (b) { b.x += dx; b.y += dy; squash = { b, t: 0.18, dx, dy }; if (L) burst(L.x0 + (b.x + 0.5 - dx * 0.5) * L.c, L.y0 + (b.y + 0.8) * L.c, '#c9b8e0', 4, 60);
    if (goals.has(key(b.x, b.y)) && L) { burst(L.x0 + (b.x + 0.5) * L.c, L.y0 + (b.y + 0.5) * L.c, '#ffd23f', 12, 140); if (G2) { G2.fx.sfx('coin'); G2.fx.pop('ON PAD', L.x0 + (b.x + 0.5) * L.c, L.y0 + b.y * L.c, '#ffd23f'); } } else G2 && G2.fx.sfx('step'); } else G2 && G2.fx.sfx('step');
  pl.x = nx; pl.y = ny; moves++; walkT = 0.18;
  if (solved()) { levelPts = 100 + Math.max(0, 100 - 5 * (moves - LV[li].par)); const atPar = moves <= LV[li].par;
    if (atPar) { parStreak++; levelPts += 25 * parStreak; } else parStreak = 0; banner = { t: 0, par: atPar };
    score += levelPts; window.__vr.setScore(score);
    if (G2) { G2.fx.sfx('power'); G2.fx.shake(0.5); G2.fx.flash('#21d4c4', 0.2); if (atPar) { G2.fx.combo(parStreak); G2.fx.toast(parStreak > 1 ? `Par streak x${parStreak}! +${25 * parStreak}` : 'Par! +25 bonus'); } }
    if (L) for (let i = 0; i < 4; i++) burst(L.x0 + Math.random() * W0 * L.c, L.y0 + Math.random() * H0 * L.c, ['#ffd23f', '#21d4c4', '#ff4f9a', '#3fd65a'][i], 14, 220); }
}
function undo() { const h = hist.pop(); if (!h || banner) return; G2 && G2.fx.sfx('select'); pl.x = h.p[0]; pl.y = h.p[1]; boxes.forEach((o, i) => { o.x = h.b[i][0]; o.y = h.b[i][1]; }); moves = h.m; }
function restart() { if (!banner) { const s = score; load(li); score = s; } }

function drawPlayer(ctx, x, y, c, t) {
  const bob = walkT > 0 ? Math.abs(Math.sin(walkT * 30)) * c * 0.06 : Math.sin(t * 3) * c * 0.02;
  ctx.fillStyle = 'rgba(0,0,0,.3)'; ctx.beginPath(); ctx.ellipse(x + c / 2, y + c * 0.86, c * 0.3, c * 0.09, 0, 0, 7); ctx.fill();
  const bx = x + c * 0.2, by = y + c * 0.12 - bob, bw = c * 0.6, bh = c * 0.7;
  block(ctx, bx + bw * 0.1, by + bh * 0.62, bw * 0.8, bh * 0.38, '#3d7bff', 4);
  block(ctx, bx, by, bw, bh * 0.66, '#ffcf9e', bw * 0.2);
  ctx.fillStyle = '#ff7a1a'; rr(ctx, bx - 2, by - 2, bw + 4, bh * 0.2, 5); ctx.fill(); ctx.fillRect(bx + bw * (face[0] < 0 ? -0.15 : 0.55), by + bh * 0.08, bw * 0.6, bh * 0.07);
  const ex = face[0] * bw * 0.12, ey = face[1] * bh * 0.04;
  if (face[1] !== -1) { ctx.fillStyle = '#1a1a2e'; for (const k of [-1, 1]) { ctx.beginPath(); ctx.ellipse(bx + bw / 2 + k * bw * 0.18 + ex, by + bh * 0.34 + ey, bw * 0.07, bw * (Math.sin(t * 2.3) > 0.97 ? 0.015 : 0.09), 0, 0, 7); ctx.fill(); }
    ctx.strokeStyle = '#a0522d'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(bx + bw / 2 + ex, by + bh * 0.44 + ey, bw * 0.1, 0.2, Math.PI - 0.2); ctx.stroke(); }
}
function drawCrate(ctx, x, y, c, on, t) {
  const p = c * 0.08, w = c - p * 2; x += p; y += p;
  ctx.fillStyle = 'rgba(0,0,0,.28)'; rr(ctx, x + 3, y + 6, w, w, 6); ctx.fill();
  block(ctx, x, y, w, w, on ? '#e0a526' : '#b86b2e', 6);
  ctx.strokeStyle = on ? '#7a5300' : '#6b3a12'; ctx.lineWidth = Math.max(2, c * 0.06);
  rr(ctx, x + w * 0.12, y + w * 0.1, w * 0.76, w * 0.72, 3); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(x + w * 0.14, y + w * 0.12); ctx.lineTo(x + w * 0.86, y + w * 0.8); ctx.stroke();
  ctx.fillStyle = on ? '#fff2b3' : '#e0b07a'; for (const [a, b2] of [[0.14, 0.12], [0.86, 0.12], [0.14, 0.8], [0.86, 0.8]]) { ctx.beginPath(); ctx.arc(x + w * a, y + w * b2, c * 0.035, 0, 7); ctx.fill(); }
  if (on) { ctx.fillStyle = `rgba(255,240,150,${0.25 + 0.15 * Math.sin(t * 4)})`; rr(ctx, x, y, w, w, 6); ctx.fill(); }
}
game2d({
  id: 'crateshove', title: 'Crate Shove', swipe: true, useR: true,
  keys: '[WASD] / [Arrows] walk & push · [Z] / [U] undo · [R] restart level · [X] end run',
  howto: 'Push every crate onto a glowing pad. You can only push, never pull — one crate at a time. Swipe, tap beside the worker, or use arrows/WASD. Z = undo, R = restart. 12 levels; fewer moves = more points. Finish at or under par for a growing par-streak bonus!',
  start(G) { G2 = G; score = 0; parStreak = 0; load(0); G.setScore(0); window.__dbg = { get li() { return li; }, get moves() { return moves; }, get pl() { return [pl.x, pl.y]; }, get L() { return L; }, solved, skip: () => { boxes.forEach((b, i) => { const g = [...goals][i]; b.x = g % 64; b.y = Math.floor(g / 64); }); step(0, 0); } }; },
  init(G) {
    G.onPress(k => { const d = { left: [-1, 0], right: [1, 0], up: [0, -1], down: [0, 1] }[k]; if (d) step(...d); });
    G.onTap((x, y) => { if (hitBtn(x, y) || !L || banner) return; const dx = (x - L.x0) / L.c - (pl.x + 0.5), dy = (y - L.y0) / L.c - (pl.y + 0.5); if (Math.hypot(dx, dy) < 0.5) return; if (Math.abs(dx) > Math.abs(dy)) step(Math.sign(dx), 0); else step(0, Math.sign(dy)); });
  },
  onKey(G, e) { if (e.code === 'KeyZ' || e.code === 'KeyU' || e.code === 'Backspace') undo(); if (e.code === 'KeyR') { restart(); G.fx.sfx('select'); } if (e.code === 'KeyX') G.over(score, 'Run ended'); },
  update(G, dt) {
    stepParts(dt); if (squash) { squash.t -= dt; if (squash.t <= 0) squash = null; } bump = Math.max(0, bump - dt); walkT = Math.max(0, (walkT || 0) - dt);
    const sl = o => { o.vx += (o.x - o.vx) * Math.min(1, dt * 18); o.vy += (o.y - o.vy) * Math.min(1, dt * 18); };
    if (pl) { sl(pl); boxes.forEach(sl); }
    if (banner) { banner.t += dt; if (banner.t > 1.6) { if (li + 1 >= LV.length) { banner = null; G.over(score, 'All crates home!'); } else { const s = score; load(li + 1); score = s; } } }
  },
  draw(G, ctx, t) {
    bgGrad(ctx, G, '#24163a', '#0a1a2c', t, '#ffb36b'); btns = [];
    if (!pl) return;
    const top = G.top + 56, avW = G.W - 20, avH = G.H - top - 80, c = Math.floor(Math.min(avW / W0, avH / H0, 64));
    const x0 = Math.round((G.W - c * W0) / 2) + (bump ? Math.sin(t * 90) * 3 : 0), y0 = Math.round(top + (avH - c * H0) / 2); L = { x0, y0, c };
    text(ctx, `Level ${li + 1}/${LV.length}`, G.W / 2, G.top + 8, 16, PAL.text, 'center', 900);
    text(ctx, `Moves ${moves} · par ${LV[li].par}${parStreak ? ' · par streak ' + parStreak : ''}`, G.W / 2, G.top + 28, 13, moves > LV[li].par ? PAL.muted : PAL.cool, 'center', 700);
    const bw = Math.min(110, (G.W - 40) / 3);
    btn(ctx, G.W / 2 - bw * 1.5 - 8, G.H - 70, bw, 38, 'Undo', undo); btn(ctx, G.W / 2 - bw / 2, G.H - 70, bw, 38, 'Restart', restart); btn(ctx, G.W / 2 + bw / 2 + 8, G.H - 70, bw, 38, 'End run', () => G.over(score, 'Run ended'), '#5a2a3a');
    // floor
    ctx.save(); ctx.shadowColor = 'rgba(0,0,0,.6)'; ctx.shadowBlur = 30; ctx.shadowOffsetY = 10; ctx.fillStyle = '#3b2f4a';
    inside.forEach(k => ctx.fillRect(x0 + (k % 64) * c - 1, y0 + Math.floor(k / 64) * c - 1, c + 2, c + 2)); ctx.restore();
    inside.forEach(k => { const x = k % 64, y = Math.floor(k / 64); ctx.fillStyle = (x + y) % 2 ? '#4a3d5e' : '#544669'; ctx.fillRect(x0 + x * c, y0 + y * c, c, c); ctx.fillStyle = 'rgba(255,255,255,.04)'; ctx.fillRect(x0 + x * c, y0 + y * c, c, 2); });
    goals.forEach(k => { const x = x0 + (k % 64 + 0.5) * c, y = y0 + (Math.floor(k / 64) + 0.5) * c, g = ctx.createRadialGradient(x, y, 1, x, y, c * 0.45);
      g.addColorStop(0, 'rgba(255,230,120,.9)'); g.addColorStop(1, 'rgba(255,180,40,0)'); ctx.fillStyle = g; ctx.fillRect(x - c / 2, y - c / 2, c, c);
      ctx.strokeStyle = '#ffd23f'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(x, y, c * (0.22 + 0.03 * Math.sin(t * 4)), 0, 7); ctx.stroke(); });
    walls.forEach(k => { const x = k % 64, y = Math.floor(k / 64); let adj = false; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (inside.has(key(x + dx, y + dy))) adj = true; if (!adj) return;
      const px = x0 + x * c, py = y0 + y * c; block(ctx, px + 1, py - c * 0.12, c - 2, c + c * 0.1, '#6d7fa8', c * 0.14);
      ctx.strokeStyle = 'rgba(30,40,70,.35)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(px + 3, py + c * 0.35); ctx.lineTo(px + c - 3, py + c * 0.35); ctx.moveTo(px + c / 2, py + c * 0.35); ctx.lineTo(px + c / 2, py + c * 0.75); ctx.stroke(); });
    const ents = [...boxes.map(b => ({ y: b.vy, f: () => { const sq = squash && squash.b === b ? squash.t / 0.18 : 0; if (!sq) return drawCrate(ctx, x0 + b.vx * c, y0 + b.vy * c, c, goals.has(key(b.x, b.y)), t);
      const cx = x0 + (b.vx + 0.5) * c, cy = y0 + (b.vy + 1) * c, sx = 1 + (squash.dx ? -0.12 : 0.1) * sq, sy = 1 + (squash.dy ? -0.12 : 0.1) * sq; ctx.save(); ctx.translate(cx, cy); ctx.scale(sx, sy); drawCrate(ctx, -c / 2, -c, c, goals.has(key(b.x, b.y)), t); ctx.restore(); } })), { y: pl.vy + 0.01, f: () => drawPlayer(ctx, x0 + pl.vx * c, y0 + pl.vy * c, c, t) }];
    ents.sort((a, b) => a.y - b.y).forEach(e => e.f());
    drawParts(ctx);
    if (banner) { const s = Math.min(1, banner.t * 4); ctx.save(); ctx.translate(G.W / 2, y0 + H0 * c / 2); ctx.scale(s, s); glowPanel(ctx, -130, -46, 260, 92, '#21d4c4', 18);
      text(ctx, li + 1 >= LV.length ? 'All done!' : 'Level clear!', 0, -14, 26, '#04201d', 'center', 900); text(ctx, `+${levelPts} pts · ${moves} moves${banner.par ? ' · PAR' : ''}`, 0, 18, 15, '#04201d', 'center', 800);
      if (banner.par) for (let i = 0; i < 3; i++) { ctx.save(); ctx.translate(-30 + i * 30, -58 - Math.abs(Math.sin(t * 5 + i)) * 6); ctx.fillStyle = '#ffd23f'; ctx.beginPath(); for (let j = 0; j < 10; j++) { const r = j % 2 ? 5 : 12, a = j * Math.PI / 5 - Math.PI / 2; ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r); } ctx.fill(); ctx.restore(); }
      ctx.restore(); }
  },
});
