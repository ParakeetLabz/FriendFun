// Dart Pop — aim a dart, pierce rows of drifting balloons, chain pops for combos. Limited darts!
import { game2d, block, rr, text, shade, rand, randi, pick } from '../vr2d.js?v=1';

const COLS = ['#ff4f5e', '#ffb02e', '#3fd65a', '#21d4c4', '#3d7bff', '#b05cff', '#ff4f9a'];
const BW = 400, BH = 560, BR = 19; // board in world units
let blimp = null, blimpT = 6, rows, darts, dart, aimA, aimHeld, round, score, parts, pops, phase, phT, combo, lastPopT, shake, kidsLeft;
function makeRound(r) {
  rows = []; let bombs = 0, golds = 0; const nR = Math.min(4 + Math.floor(r / 2), 7);
  for (let i = 0; i < nR; i++) {
    const y = 60 + i * 64, sp = (i % 2 ? -1 : 1) * rand(28, 40 + r * 7), gap = 52 + (i % 3) * 6, n = Math.floor((BW + 80) / gap);
    const list = []; for (let k = 0; k < n; k++) { if (Math.random() < 0.18 + r * 0.01) continue; const roll = Math.random();
      let kind = roll < 0.05 ? 'gold' : roll < 0.1 ? 'bomb' : roll < 0.12 + Math.min(0.25, r * 0.04) ? 'tough' : 'plain';
      if (kind === 'bomb' && ++bombs > 2) kind = 'plain'; if (kind === 'gold' && ++golds > 2) kind = 'plain';
      list.push({ x: k * gap, kind, hp: kind === 'tough' ? 2 : 1, c: kind === 'gold' ? '#ffd23f' : kind === 'bomb' ? '#2a2f45' : pick(COLS), wob: rand(0, 6), alive: true, pop: 0 }); }
    rows.push({ y, sp, span: n * gap, list });
  }
  darts = Math.max(6, 10 - Math.floor(r / 2)) + (r === 0 ? 1 : 0); dart = null; phase = 'aim'; phT = 0;
}
function balloonsLeft() { let n = 0; for (const r of rows) for (const b of r.list) if (b.alive) n++; return n; }
function bx(row, b) { let x = (b.x + row.off) % row.span; if (x < 0) x += row.span; return x - 40; }
function burst(x, y, c, n = 12) { for (let i = 0; i < n; i++) { const a = rand(0, 6.28), v = rand(80, 300); parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: rand(0.4, 0.8), max: 0.8, c, s: rand(3, 7), rot: rand(0, 6) }); } }
function popB(row, b, x, y, G) {
  if (!b.alive) return; b.hp--; if (b.hp > 0) { b.pop = 0.2; burst(x, y, '#ffffff', 5); return; }
  b.alive = false; combo++; const pts = 10 * combo; score += pts; G.fx.sfx(combo > 2 ? 'combo' : 'hit'); if (combo > 1) G.fx.combo(combo); burst(x, y, b.c, 14); pops.push({ x, y, t: 0, s: '+' + pts, c: combo > 2 ? '#ffd23f' : '#fff' }); shake = Math.min(0.4, shake + 0.06);
  if (b.kind === 'gold') { G.fx.sfx('coin'); darts += 2; pops.push({ x, y: y + 22, t: 0, s: '+2 darts', c: '#ffd23f' }); }
  if (b.kind === 'bomb') { shake = 0.6; G.fx.sfx('boom'); G.fx.flash('#ff7a1a', 0.25); G.fx.buzz(60); burst(x, y, '#ff7a1a', 26); for (const r2 of rows) for (const o of r2.list) { if (!o.alive) continue; const ox = bx(r2, o), oy = r2.y; if (Math.hypot(ox - x, oy - y) < 95) { o.hp = 1; popB(r2, o, ox, oy, G); } } }
  G.setScore(score);
}
let S = 1, OX = 0, OY = 0;
function layout(G) { const avH = G.H - G.top - 20; S = Math.min(G.W / (BW + 20), avH / (BH + 140)); OX = (G.W - BW * S) / 2; OY = G.top + 10 + (avH - (BH + 140) * S) / 2; }
const LX = BW / 2, LY = BH + 50; // launcher
function throwDart() { if (phase !== 'aim' || dart || darts <= 0) return; darts--; window.__vr.fx.sfx('shoot'); combo = 0; dart = { x: LX, y: LY - 20, vx: Math.cos(aimA) * 900, vy: Math.sin(aimA) * 900, hit: new Set(), trail: [] }; }
function setAimFrom(G, x, y) { const wx = (x - OX) / S, wy = (y - OY) / S; let a = Math.atan2(wy - LY, wx - LX); if (wy > LY - 10) a = wx < LX ? -Math.PI + 0.25 : -0.25; aimA = Math.max(-Math.PI + 0.25, Math.min(-0.25, a)); }
game2d({
  id: 'dartpop', title: 'Dart Pop', bg: '#1b1240',
  howto: 'Aim and let go to throw. Darts fly straight through every balloon in their path \u2014 line up rows for combos!<br>Gold = +2 darts, black = bomb, striped = needs 2 hits. Hit the passing star blimp for +1 dart and 50 points. Keys: \u2190\u2192 aim (\u2191\u2193 fine aim), Space throw.',
  keys: '[←][→] / [A][D] aim · [↑][↓] fine aim · [Space] throw',
  init(G) {
    G.onResize = layout;
    G.onDown((x, y) => { if (G.state !== 'play') return; aimHeld = true; setAimFrom(G, x, y); });
    G.onMove((x, y, down, e) => { if (down || (e && e.pointerType === 'mouse')) setAimFrom(G, x, y); });
    G.onUp(() => { if (G.state !== 'play' || !aimHeld) return; aimHeld = false; throwDart(); });
    G.onPress(k => { if (k === 'act') throwDart(); });
  },
  start(G) { window.__dpTest = () => { darts = 0; }; layout(G); round = 0; score = 0; parts = []; pops = []; shake = 0; aimA = -Math.PI / 2; aimHeld = false; makeRound(0); for (const r of rows) r.off = 0; blimp = null; blimpT = 6; G.setScore(0); },
  update(G, dt) {
    if (!rows) return;
    if (G.held('left')) aimA -= dt * 1.6; if (G.held('right')) aimA += dt * 1.6; if (G.held('up')) aimA -= dt * 0.35; if (G.held('down')) aimA += dt * 0.35;
    blimpT -= dt; if (!blimp && blimpT <= 0 && phase === 'aim') { const d = Math.random() < 0.5 ? 1 : -1; blimp = { x: d > 0 ? -50 : BW + 50, y: 22, vx: d * 70, hit: false }; }
    if (blimp) { blimp.x += blimp.vx * dt; if (blimp.x < -70 || blimp.x > BW + 70) { blimp = null; blimpT = rand(9, 14); } } aimA = Math.max(-Math.PI + 0.25, Math.min(-0.25, aimA));
    for (const r of rows) { r.off = (r.off || 0) + r.sp * dt * (phase === 'aim' || phase === 'fly' ? 1 : 0.3); for (const b of r.list) { b.wob += dt * 2; b.pop = Math.max(0, b.pop - dt); } }
    for (const p of parts) { p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 500 * dt; p.vx *= 0.98; p.life -= dt; p.rot += dt * 8; } parts = parts.filter(p => p.life > 0);
    for (const p of pops) p.t += dt; pops = pops.filter(p => p.t < 1); shake = Math.max(0, shake - dt * 2);
    if (dart) {
      const steps = 4; for (let s = 0; s < steps; s++) { dart.x += dart.vx * dt / steps; dart.y += dart.vy * dt / steps;
        if (dart.x < 6 || dart.x > BW - 6) { dart.vx *= -1; dart.x = Math.max(6, Math.min(BW - 6, dart.x)); burst(dart.x, dart.y, '#cfd8ff', 4); }
        for (const r of rows) { if (Math.abs(r.y - dart.y) > BR + 4) continue; for (const b of r.list) { if (!b.alive || dart.hit.has(b)) continue; const x = bx(r, b); if (Math.hypot(x - dart.x, r.y - dart.y) < BR + 3) { dart.hit.add(b); popB(r, b, x, r.y, G); } } } }
      if (blimp && !blimp.hit && Math.abs(dart.x - blimp.x) < 34 && Math.abs(dart.y - blimp.y) < 16) { blimp.hit = true; darts++; score += 50; G.setScore(score); burst(blimp.x, blimp.y, '#ffd23f', 24); G.fx.sfx('power'); G.fx.shake(0.5); pops.push({ x: blimp.x, y: blimp.y + 30, t: 0, s: '+50 · +1 dart', c: '#ffd23f', big: 1 }); blimp = null; blimpT = rand(10, 15); }
      dart.trail.push([dart.x, dart.y]); if (dart.trail.length > 8) dart.trail.shift();
      if (dart.y < -30) { if (combo >= 3) pops.push({ x: BW / 2, y: BH / 2, t: 0, s: combo + 'x COMBO!', c: '#ff4f9a', big: 1 }); dart = null; }
    }
    if (phase === 'aim' && !dart) {
      if (!balloonsLeft()) { phase = 'clear'; phT = 0; const bonus = darts * 25; score += bonus; G.setScore(score); pops.push({ x: BW / 2, y: BH / 2 + 40, t: -0.4, s: '+' + bonus + ' dart bonus', c: '#ffd23f', big: 1 }); }
      else if (darts <= 0) { phase = 'out'; phT = 0; }
    }
    if (phase === 'clear') { phT += dt; if (phT > 1.6) { round++; makeRound(round); for (const r of rows) r.off = 0; } }
    if (phase === 'out') { phT += dt; if (phT > 1.2) { phase = 'done'; G.over(score, 'Out of darts on board ' + (round + 1)); } }
    window.__dbg = { round, darts, left: balloonsLeft(), score, phase, aim: +aimA.toFixed(2) };
  },
  draw(G, ctx, t) {
    if (!rows) { layout(G); round = 0; score = 0; parts = []; pops = []; shake = 0; aimA = -Math.PI / 2; makeRound(0); for (const r of rows) r.off = 0; }
    const g = ctx.createLinearGradient(0, 0, 0, G.H); g.addColorStop(0, '#2b1a66'); g.addColorStop(0.6, '#4a2a8a'); g.addColorStop(1, '#ff7a6a'); ctx.fillStyle = g; ctx.fillRect(0, 0, G.W, G.H);
    for (let i = 0; i < 30; i++) { ctx.fillStyle = `rgba(255,255,255,${0.2 + (i % 3) * 0.15})`; ctx.fillRect((i * 97) % G.W, (i * 53) % (G.H * 0.5), 2, 2); }
    const sx = shake ? rand(-5, 5) * shake : 0, sy = shake ? rand(-5, 5) * shake : 0;
    ctx.save(); ctx.translate(OX + sx, OY + sy); ctx.scale(S, S);
    // board: cork panel with wooden frame
    ctx.shadowColor = 'rgba(0,0,0,.45)'; ctx.shadowBlur = 24; ctx.shadowOffsetY = 10; block(ctx, -10, -10, BW + 20, BH + 20, '#8a5a2b', 14); ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
    const cg = ctx.createLinearGradient(0, 0, 0, BH); cg.addColorStop(0, '#e9c79a'); cg.addColorStop(1, '#cfa576'); ctx.fillStyle = cg; rr(ctx, 0, 0, BW, BH, 8); ctx.fill();
    ctx.fillStyle = 'rgba(120,70,30,.18)'; for (let i = 0; i < 120; i++) ctx.fillRect((i * 71) % BW, (i * 113) % BH, 3, 3);
    ctx.save(); rr(ctx, 0, 0, BW, BH, 8); ctx.clip();
    for (const r of rows) { ctx.strokeStyle = 'rgba(90,50,20,.35)'; ctx.lineWidth = 2; ctx.setLineDash([6, 8]); ctx.beginPath(); ctx.moveTo(0, r.y - BR - 8); ctx.lineTo(BW, r.y - BR - 8); ctx.stroke(); ctx.setLineDash([]);
      for (const b of r.list) { if (!b.alive) continue; drawBalloon(ctx, bx(r, b), r.y + Math.sin(b.wob) * 3, b, t); } }
    if (blimp) drawBlimp(ctx, blimp.x, blimp.y + Math.sin(t * 3) * 3, blimp.vx > 0, t);
    ctx.restore();
    // aim guide
    if (G.state === 'play' && !dart && phase === 'aim' && darts > 0) { const c = Math.cos(aimA), s2 = Math.sin(aimA); for (let i = 1; i < 14; i++) { ctx.fillStyle = `rgba(255,255,255,${0.75 - i * 0.05})`; ctx.beginPath(); ctx.arc(LX + c * (20 + i * 28), LY - 20 + s2 * (20 + i * 28), 4, 0, 7); ctx.fill(); } }
    // flying dart
    if (dart) { dart.trail.forEach(([x, y], i) => { ctx.fillStyle = `rgba(255,255,255,${i / 16})`; ctx.beginPath(); ctx.arc(x, y, 3, 0, 7); ctx.fill(); }); drawDart(ctx, dart.x, dart.y, Math.atan2(dart.vy, dart.vx)); }
    // launcher
    ctx.save(); ctx.translate(LX, LY); block(ctx, -46, 8, 92, 34, '#3b2a6e', 10); ctx.fillStyle = '#ffd23f'; ctx.beginPath(); ctx.arc(0, 0, 26, 0, 7); ctx.fill(); ctx.fillStyle = '#fff3c4'; ctx.beginPath(); ctx.arc(-7, -7, 9, 0, 7); ctx.fill();
    if (!dart && darts > 0) drawDart(ctx, Math.cos(aimA) * 18, -20 + Math.sin(aimA) * 18 + 20, aimA);
    ctx.restore();
    // dart stock
    for (let i = 0; i < Math.min(darts, 14); i++) drawDart(ctx, 14 + i * 16, BH + 92, -Math.PI / 2, 0.55);
    if (darts > 14) text(ctx, '+' + (darts - 14), 14 + 14 * 16, BH + 92, 16, '#fff', 'left');
    // particles
    for (const p of parts) { ctx.globalAlpha = Math.max(0, p.life / p.max); ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot); ctx.fillStyle = p.c; ctx.fillRect(-p.s, -p.s / 2, p.s * 2, p.s); ctx.restore(); } ctx.globalAlpha = 1;
    for (const p of pops) { if (p.t < 0) continue; ctx.globalAlpha = Math.max(0, 1 - p.t); text(ctx, p.s, p.x, p.y - 20 - p.t * 40, p.big ? 30 : 18, p.c, 'center', 900); } ctx.globalAlpha = 1;
    ctx.restore();
    text(ctx, 'Board ' + (round + 1), 14, G.top + 14, 15, '#fff', 'left');
    text(ctx, darts + ' darts', G.W - 14, G.top + 14, 15, darts <= 2 ? '#ff8a8a' : '#fff', 'right');
    if (phase === 'clear') text(ctx, 'Board cleared!', G.W / 2, G.H * 0.42, 32, '#ffd23f', 'center', 900);
    if (phase === 'out') text(ctx, 'No darts left!', G.W / 2, G.H * 0.42, 32, '#ff8a8a', 'center', 900);
  },
});
function drawBalloon(ctx, x, y, b, t) {
  const sq = b.pop ? 1.15 : 1, r = BR * sq;
  ctx.strokeStyle = 'rgba(60,40,30,.55)'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(x, y + r); ctx.quadraticCurveTo(x + Math.sin(t * 3 + x) * 5, y + r + 12, x, y + r + 22); ctx.stroke();
  ctx.fillStyle = 'rgba(0,0,0,.18)'; ctx.beginPath(); ctx.ellipse(x + 4, y + 5, r * 0.9, r * 1.05, 0, 0, 7); ctx.fill();
  const g = ctx.createRadialGradient(x - r * 0.35, y - r * 0.45, r * 0.1, x, y, r * 1.1); g.addColorStop(0, shade(b.c, 1.6)); g.addColorStop(0.5, b.c); g.addColorStop(1, shade(b.c, 0.7));
  ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(x, y, r * 0.9, r * 1.05, 0, 0, 7); ctx.fill();
  ctx.fillStyle = shade(b.c, 0.75); ctx.beginPath(); ctx.moveTo(x - 4, y + r * 1.05 + 4); ctx.lineTo(x + 4, y + r * 1.05 + 4); ctx.lineTo(x, y + r * 1.0); ctx.fill();
  if (b.kind === 'tough' && b.hp > 1) { ctx.save(); ctx.beginPath(); ctx.ellipse(x, y, r * 0.9, r * 1.05, 0, 0, 7); ctx.clip(); ctx.strokeStyle = 'rgba(255,255,255,.55)'; ctx.lineWidth = 4; for (let i = -3; i < 4; i++) { ctx.beginPath(); ctx.moveTo(x - r + i * 10, y - r); ctx.lineTo(x + i * 10 + r * 0.2, y + r); ctx.stroke(); } ctx.restore(); }
  ctx.fillStyle = 'rgba(255,255,255,.7)'; ctx.beginPath(); ctx.ellipse(x - r * 0.35, y - r * 0.45, r * 0.17, r * 0.28, -0.5, 0, 7); ctx.fill();
  if (b.kind === 'bomb') { ctx.strokeStyle = '#ffb02e'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x, y - r); ctx.quadraticCurveTo(x + 6, y - r - 8, x + 2, y - r - 12); ctx.stroke(); ctx.fillStyle = Math.sin(t * 20) > 0 ? '#ffd23f' : '#ff4f5e'; ctx.beginPath(); ctx.arc(x + 2, y - r - 13, 3, 0, 7); ctx.fill();
    text(ctx, '!', x, y + 1, 16, '#ff7a1a', 'center', 900); return; }
  if (b.kind === 'gold') { text(ctx, '\u2605', x, y + 1, 16, '#fff7d0', 'center', 900); return; }
  // little face
  ctx.fillStyle = '#1a1530'; ctx.beginPath(); ctx.arc(x - 5, y - 2, 2.2, 0, 7); ctx.arc(x + 5, y - 2, 2.2, 0, 7); ctx.fill();
  ctx.strokeStyle = '#1a1530'; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.arc(x, y + 3, 4, 0.2, Math.PI - 0.2); ctx.stroke();
}
function drawBlimp(ctx, x, y, right, t) {
  ctx.save(); ctx.translate(x, y); if (!right) ctx.scale(-1, 1);
  ctx.fillStyle = 'rgba(0,0,0,.18)'; ctx.beginPath(); ctx.ellipse(3, 6, 32, 13, 0, 0, 7); ctx.fill();
  const g = ctx.createLinearGradient(0, -14, 0, 14); g.addColorStop(0, '#fff1a8'); g.addColorStop(1, '#e8a400'); ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(0, 0, 32, 13, 0, 0, 7); ctx.fill();
  ctx.fillStyle = '#ff4f5e'; ctx.beginPath(); ctx.moveTo(-28, 0); ctx.lineTo(-40, -11); ctx.lineTo(-40, 11); ctx.fill();
  block(ctx, -9, 11, 18, 8, '#3b2a6e', 3); ctx.fillStyle = '#fff'; ctx.save(); ctx.translate(6, -1); ctx.rotate(t * 2); text(ctx, '\u2605', 0, 0, 15, '#fff', 'center', 900); ctx.restore();
  ctx.fillStyle = '#1a1530'; ctx.beginPath(); ctx.arc(22, -3, 2.2, 0, 7); ctx.fill(); ctx.restore();
}
function drawDart(ctx, x, y, a, sc = 1) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(a); ctx.scale(sc, sc);
  ctx.fillStyle = '#d8dde8'; ctx.beginPath(); ctx.moveTo(22, 0); ctx.lineTo(12, -2.5); ctx.lineTo(12, 2.5); ctx.fill();
  block(ctx, -8, -3, 21, 6, '#ff4f5e', 3);
  ctx.fillStyle = '#ffd23f'; ctx.beginPath(); ctx.moveTo(-8, 0); ctx.lineTo(-18, -8); ctx.lineTo(-14, 0); ctx.lineTo(-18, 8); ctx.fill();
  ctx.restore();
}
