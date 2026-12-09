// Prism Party — art (characters, enemies, portraits, tiles) + original WebAudio music. All drawn in code.
import { rr, shade } from '../vr2d.js?v=1';
import { fxAudio } from '../fx.js?v=1';
export const TS = 32;
const TAU = Math.PI * 2, S = Math.sin, C = Math.cos;
export function circ(ctx, x, y, r, c) { ctx.fillStyle = c; ctx.beginPath(); ctx.arc(x, y, Math.max(0.1, r), 0, TAU); ctx.fill(); }
export function ell(ctx, x, y, rx, ry, c, rot = 0) { ctx.fillStyle = c; ctx.beginPath(); ctx.ellipse(x, y, Math.max(0.1, rx), Math.max(0.1, ry), rot, 0, TAU); ctx.fill(); }
export function shadow(ctx, x, y, w) { ell(ctx, x, y, w, w * 0.32, 'rgba(10,6,30,.25)'); }
function grad(ctx, x0, y0, x1, y1, a, b) { const g = ctx.createLinearGradient(x0, y0, x1, y1); g.addColorStop(0, a); g.addColorStop(1, b); return g; }
function rgrad(ctx, x, y, r, a, b) { const g = ctx.createRadialGradient(x, y - r * 0.35, r * 0.1, x, y, r); g.addColorStop(0, a); g.addColorStop(1, b); return g; }

// ---------- faces ----------
export function face(ctx, cx, cy, r, ex = 'neutral', o = {}) {
  const ink = o.ink || '#211738', ew = r * 0.15, dx = r * 0.36, lk = (o.look || 0) * r * 0.14, my = cy + r * 0.36;
  ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.strokeStyle = ink; ctx.lineWidth = Math.max(1.1, r * 0.085);
  const big = ex === 'surprised' || ex === 'scared' ? 1.3 : 1;
  if (ex === 'happy' || ex === 'proud') {
    for (const s of [-1, 1]) { ctx.beginPath(); ctx.arc(cx + s * dx + lk, cy + ew * 0.5, ew * 1.05, Math.PI * 1.15, Math.PI * 1.85); ctx.stroke(); }
  } else if (ex === 'shy') {
    for (const s of [-1, 1]) { ell(ctx, cx + s * dx + lk, cy + ew * 0.5, ew * 0.8, ew * 0.7, ink); }
  } else {
    for (const s of [-1, 1]) { ell(ctx, cx + s * dx + lk, cy, ew * 0.85 * big, ew * 1.2 * big, ink); circ(ctx, cx + s * dx + lk - ew * 0.3, cy - ew * 0.5, ew * 0.38 * big, '#fff'); if (ex === 'scared') circ(ctx, cx + s * dx + lk, cy + ew * 0.2, ew * 0.25, '#fff'); }
  }
  const brow = { sad: -1, worried: -1, scared: -1.2, determined: 1, angry: 1.4, proud: -0.4, surprised: -0.7 }[ex];
  if (brow) for (const s of [-1, 1]) { const by = cy - ew * 2.3; ctx.beginPath(); ctx.moveTo(cx + s * (dx - ew * 1.2) + lk, by + brow * ew * 0.8); ctx.lineTo(cx + s * (dx + ew * 1.2) + lk, by - brow * ew * 0.6); ctx.stroke(); }
  if (o.blush !== false && ex !== 'angry') { ctx.globalAlpha = ex === 'shy' ? 0.65 : 0.35; for (const s of [-1, 1]) ell(ctx, cx + s * dx * 1.45 + lk, cy + ew * 1.8, ew * 1.1, ew * 0.6, '#ff6f9c'); ctx.globalAlpha = 1; }
  const mx = cx + lk, w = r * 0.22;
  ctx.beginPath();
  if (ex === 'grin' || ex === 'happy' && o.wide) { ctx.moveTo(mx - w * 1.3, my - ew * 0.4); ctx.quadraticCurveTo(mx, my + w * 2.2, mx + w * 1.3, my - ew * 0.4); ctx.closePath(); ctx.fillStyle = ink; ctx.fill(); ctx.fillStyle = '#fff'; ctx.fillRect(mx - w * 0.9, my - ew * 0.3, w * 1.8, w * 0.35); }
  else if (ex === 'happy' || ex === 'proud') { ctx.moveTo(mx - w, my - ew * 0.2); ctx.quadraticCurveTo(mx, my + w * 1.3, mx + w, my - ew * 0.2); ctx.stroke(); }
  else if (ex === 'sad' || ex === 'angry') { ctx.moveTo(mx - w * 0.8, my + w * 0.5); ctx.quadraticCurveTo(mx, my - w * 0.5, mx + w * 0.8, my + w * 0.5); ctx.stroke(); }
  else if (ex === 'surprised') { ell(ctx, mx, my + w * 0.2, w * 0.45, w * 0.6, ink); }
  else if (ex === 'scared' || ex === 'worried') { ctx.moveTo(mx - w * 0.8, my + w * 0.2); for (let i = 1; i <= 4; i++) ctx.lineTo(mx - w * 0.8 + i * w * 0.4, my + w * 0.2 + (i % 2 ? -1 : 1) * w * 0.2); ctx.stroke(); }
  else if (ex === 'shy') { ctx.moveTo(mx - w * 0.5, my); ctx.quadraticCurveTo(mx, my + w * 0.6, mx + w * 0.5, my); ctx.stroke(); }
  else { ctx.moveTo(mx - w * 0.6, my + w * 0.1); ctx.lineTo(mx + w * 0.6, my + w * 0.1); ctx.stroke(); }
  ctx.restore();
}

// ---------- party (x,y = feet; s = scale, 1 ≈ 32px tall) ----------
export function drawLumi(ctx, x, y, s, o = {}) {
  const t = o.t || 0, wk = o.walk || 0, dir = o.dir || 'down', bob = -Math.abs(S(wk)) * 2 * s, lk = dir === 'left' ? -1 : dir === 'right' ? 1 : 0;
  ctx.save(); ctx.translate(x, y + bob);
  for (const sd of [-1, 1]) { const lift = S(wk + (sd > 0 ? Math.PI : 0)) * 2.5 * s; ctx.fillStyle = '#2b2350'; rr(ctx, sd * 3.2 * s - 2.2 * s, -7 * s - Math.max(0, lift), 4.4 * s, 7 * s, 1.6 * s); ctx.fill(); ell(ctx, sd * 3.2 * s, -0.6 * s - Math.max(0, lift), 3 * s, 1.6 * s, '#ff4f9a'); }
  // cape
  const sw = S(t * 3) * 1.5 * s;
  ctx.fillStyle = grad(ctx, 0, -20 * s, 0, -4 * s, '#3fd4ff', '#2a7bd8'); ctx.beginPath(); ctx.moveTo(-6 * s, -19 * s); ctx.lineTo(6 * s, -19 * s); ctx.lineTo(9 * s + sw, -5 * s); ctx.lineTo(-9 * s + sw, -5 * s); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#ffd23f'; rr(ctx, -5.5 * s, -19.5 * s, 11 * s, 3 * s, 1.5 * s); ctx.fill();
  // pendant
  if (dir !== 'up') { ctx.save(); ctx.translate(0, -12.5 * s); ctx.rotate(Math.PI / 4); const g = 1.8 + S(t * 4) * 0.5; ctx.shadowColor = '#fff'; ctx.shadowBlur = 6 * s; ctx.fillStyle = `hsl(${(t * 90) % 360},90%,70%)`; ctx.fillRect(-g * s, -g * s, g * 2 * s, g * 2 * s); ctx.restore(); }
  // head
  const hy = -26 * s, hr = 8.5 * s;
  circ(ctx, 0, hy, hr, '#d99a6c'); ell(ctx, 0, hy + hr * 0.25, hr * 0.95, hr * 0.8, '#d99a6c');
  // hair poofs
  const hc = '#4b3bb8', hl = '#6a5cff';
  for (const [hx, hy2, r] of [[-6, -4, 4.6], [6, -4, 4.6], [0, -7.5, 5.5], [-3.8, -8, 4], [3.8, -8, 4]]) circ(ctx, hx * s, hy + hy2 * s, r * s, hc);
  circ(ctx, -2 * s, hy - 9 * s, 2.2 * s, hl);
  if (dir === 'up') { circ(ctx, 0, hy + 0.5 * s, hr * 1.02, hc); circ(ctx, 0, hy - 2 * s, hr * 0.8, hl); }
  else face(ctx, 0, hy + 1.2 * s, hr, o.ex || 'neutral', { look: lk });
  // star clip
  ctx.save(); ctx.translate((dir === 'left' ? -5 : 5) * s, hy - 7 * s); ctx.rotate(t * 0.5); star(ctx, 0, 0, 2.6 * s, 1.1 * s, '#ffd23f'); ctx.restore();
  ctx.restore();
}
export function star(ctx, x, y, r1, r2, c, n = 5) { ctx.fillStyle = c; ctx.beginPath(); for (let i = 0; i < n * 2; i++) { const a = -Math.PI / 2 + i * Math.PI / n, r = i % 2 ? r2 : r1; ctx.lineTo(x + C(a) * r, y + S(a) * r); } ctx.closePath(); ctx.fill(); }
export function drawRook(ctx, x, y, s, o = {}) {
  const t = o.t || 0, wk = o.walk || 0, dir = o.dir || 'down', bob = -Math.abs(S(wk)) * 1.5 * s, lk = dir === 'left' ? -1 : dir === 'right' ? 1 : 0;
  ctx.save(); ctx.translate(x, y + bob);
  for (const sd of [-1, 1]) { const lift = Math.max(0, S(wk + (sd > 0 ? Math.PI : 0)) * 2.5 * s); ctx.fillStyle = '#8a4a20'; rr(ctx, sd * 6 * s - 3.5 * s, -5 * s - lift, 7 * s, 5 * s, 1.8 * s); ctx.fill(); }
  // arms
  for (const sd of [-1, 1]) { const sw = S(wk + (sd > 0 ? 0 : Math.PI)) * 2 * s; ctx.fillStyle = '#c86a28'; rr(ctx, sd * 13 * s - 3 * s, -16 * s + sw, 6 * s, 8 * s, 2.5 * s); ctx.fill(); }
  // body block
  ctx.fillStyle = shade('#ff8a3c', 0.65); rr(ctx, -12 * s, -27 * s, 24 * s, 23 * s, 6 * s); ctx.fill();
  ctx.fillStyle = grad(ctx, 0, -28 * s, 0, -6 * s, '#ffa860', '#e0702a'); rr(ctx, -12 * s, -28 * s, 24 * s, 21 * s, 6 * s); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,.22)'; rr(ctx, -9 * s, -26.5 * s, 18 * s, 4 * s, 2 * s); ctx.fill();
  ctx.strokeStyle = 'rgba(110,50,10,.55)'; ctx.lineWidth = 1.1 * s; ctx.beginPath(); ctx.moveTo(8 * s, -27 * s); ctx.lineTo(6 * s, -22 * s); ctx.lineTo(8.5 * s, -19 * s); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(-10 * s, -12 * s); ctx.lineTo(-7 * s, -10 * s); ctx.stroke();
  // moss tuft
  for (const [mx, r] of [[-5, 3.4], [-1, 4.2], [3.5, 3.2], [7, 2.4]]) circ(ctx, mx * s, -28 * s, r * s, '#5fc85a');
  circ(ctx, -1 * s, -29.5 * s, 1.8 * s, '#9cf08a');
  if (dir !== 'up') face(ctx, 0, -18 * s, 10 * s, o.ex || 'grin', { look: lk, blush: false });
  ctx.restore();
}
export function drawFen(ctx, x, y, s, o = {}) {
  const t = o.t || 0, dir = o.dir || 'down', hov = S(t * 4) * 2 * s - 4 * s, fl = 0.75 + 0.25 * S(t * 18), lk = dir === 'left' ? -1 : dir === 'right' ? 1 : 0;
  ctx.save(); shadow(ctx, x, y, 7 * s); ctx.translate(x, y + hov);
  // wings
  ctx.save(); ctx.globalAlpha = 0.92;
  for (const sd of [-1, 1]) { ctx.save(); ctx.scale(sd * fl, 1);
    ell(ctx, 10 * s, -22 * s, 9 * s, 7 * s, '#ffb3d9', -0.5); ell(ctx, 8 * s, -12 * s, 6 * s, 5 * s, '#d9b8ff', 0.4);
    circ(ctx, 11 * s, -23 * s, 2.4 * s, '#fff3a6'); circ(ctx, 8.5 * s, -12 * s, 1.6 * s, '#fff'); ctx.restore(); }
  ctx.restore();
  // body
  ell(ctx, 0, -9 * s, 6 * s, 8 * s, grad(ctx, 0, -17 * s, 0, -1 * s, '#e2ccff', '#a988e8'));
  for (let i = -2; i <= 2; i++) circ(ctx, i * 2.6 * s, -16 * s + Math.abs(i) * 0.6 * s, 2.6 * s, '#fffaf0');
  // head
  const hy = -23 * s; circ(ctx, 0, hy, 7.2 * s, '#cdb2ff'); circ(ctx, -2 * s, hy - 3 * s, 2.5 * s, '#e6d8ff');
  ctx.strokeStyle = '#8b6fd0'; ctx.lineWidth = 1.2 * s; ctx.lineCap = 'round';
  for (const sd of [-1, 1]) { ctx.beginPath(); ctx.moveTo(sd * 2.5 * s, hy - 6 * s); ctx.quadraticCurveTo(sd * 5 * s, hy - 13 * s, sd * 8 * s, hy - 12 * s); ctx.stroke(); circ(ctx, sd * 8 * s, hy - 12 * s, 1.6 * s, '#ffb3d9'); }
  if (dir !== 'up') face(ctx, 0, hy + 1 * s, 7.5 * s, o.ex || 'shy', { look: lk });
  // lantern
  const lx = (dir === 'left' ? -9 : 9) * s, ly = -6 * s + S(t * 3) * s;
  ctx.strokeStyle = '#6b5aa0'; ctx.lineWidth = 0.9 * s; ctx.beginPath(); ctx.moveTo(lx, ly - 5 * s); ctx.lineTo(lx, ly - 2.5 * s); ctx.stroke();
  ctx.save(); ctx.shadowColor = '#ffd27a'; ctx.shadowBlur = 10 * s; circ(ctx, lx, ly, 2.8 * s, '#ffe9a8'); ctx.restore();
  ctx.fillStyle = '#6b5aa0'; ctx.fillRect(lx - 2.2 * s, ly - 3.4 * s, 4.4 * s, 1.2 * s);
  ctx.restore();
}
export function drawMember(ctx, id, x, y, s, o) { if (id === 'lumi') { shadow(ctx, x, y, 8 * s); drawLumi(ctx, x, y, s, o); } else if (id === 'rook') { shadow(ctx, x, y, 12 * s); drawRook(ctx, x, y, s, o); } else drawFen(ctx, x, y, s, o); }

// ---------- NPCs ----------
export function drawNPC(ctx, kind, x, y, s, t, ex = 'neutral') {
  ctx.save(); shadow(ctx, x, y, 9 * s); ctx.translate(x, y); const b = S(t * 2) * s;
  if (kind === 'fen') { ctx.restore(); drawFen(ctx, x, y, s, { t, ex: ex === 'neutral' ? 'scared' : ex }); return; }
  if (kind === 'tulip') {
    ctx.fillStyle = '#3fae4e'; ctx.fillRect(-1.5 * s, -18 * s, 3 * s, 18 * s); ell(ctx, -6 * s, -8 * s, 6 * s, 2.5 * s, '#5fd068', -0.5); ell(ctx, 6 * s, -11 * s, 6 * s, 2.5 * s, '#5fd068', 0.5);
    const hy = -26 * s + b; for (const a of [-0.5, 0, 0.5]) ell(ctx, S(a) * 7 * s, hy - 2 * s, 6 * s, 10 * s, a ? '#ff4f6e' : '#ff6f88', a);
    circ(ctx, 0, hy + 1 * s, 7 * s, '#ffe0c0'); face(ctx, 0, hy + 1 * s, 7 * s, ex);
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 1 * s; ctx.beginPath(); ctx.arc(-2 * s, hy + 5 * s, 3 * s, 0, Math.PI); ctx.stroke();
  } else if (kind === 'dew') {
    ell(ctx, 0, -8 * s + b, 11 * s, 9 * s, grad(ctx, 0, -18 * s, 0, 0, '#7ee07a', '#3aa14a')); ell(ctx, 0, -5 * s + b, 7 * s, 5 * s, '#d9f7b0');
    for (const sd of [-1, 1]) { circ(ctx, sd * 6 * s, -16 * s + b, 4.5 * s, '#5fd068'); circ(ctx, sd * 6 * s, -16.5 * s + b, 2.8 * s, '#fff'); circ(ctx, sd * 6 * s, -16 * s + b, 1.6 * s, '#211738'); }
    ctx.strokeStyle = '#1f6b2a'; ctx.lineWidth = 1.3 * s; ctx.beginPath(); ctx.arc(0, -10 * s + b, 5 * s, 0.2, Math.PI - 0.2); ctx.stroke();
  } else if (kind === 'marble') {
    ell(ctx, 2 * s, -3 * s, 13 * s, 4 * s, '#f2c36b'); circ(ctx, -9 * s, -10 * s + b, 5.5 * s, '#f2c36b'); face(ctx, -9 * s, -10 * s + b, 5.5 * s, ex);
    ctx.strokeStyle = '#f2c36b'; ctx.lineWidth = 1.2 * s; for (const sd of [-1, 1]) { ctx.beginPath(); ctx.moveTo(-9 * s + sd * 2 * s, -15 * s + b); ctx.lineTo(-9 * s + sd * 4 * s, -20 * s + b); ctx.stroke(); circ(ctx, -9 * s + sd * 4 * s, -20 * s + b, 1.3 * s, '#ff4f9a'); }
    const g = ctx.createRadialGradient(1 * s, -16 * s, 1, 4 * s, -12 * s, 11 * s); g.addColorStop(0, '#ffffff'); g.addColorStop(0.3, '#7fe8ff'); g.addColorStop(0.7, '#6a5cff'); g.addColorStop(1, '#3a2a8a');
    circ(ctx, 4 * s, -12 * s, 10 * s, g); ctx.strokeStyle = 'rgba(255,255,255,.6)'; ctx.lineWidth = 1.4 * s; ctx.beginPath(); for (let a = 0; a < 10; a += 0.3) ctx.lineTo(4 * s + C(a + t) * a * 0.9 * s, -12 * s + S(a + t) * a * 0.9 * s); ctx.stroke();
  } else if (kind === 'wick') {
    ctx.fillStyle = grad(ctx, 0, -20 * s, 0, 0, '#fff4e0', '#f0c9a0'); rr(ctx, -6 * s, -20 * s, 12 * s, 20 * s, 3 * s); ctx.fill(); face(ctx, 0, -12 * s, 6 * s, ex);
    ctx.save(); ctx.shadowColor = '#ffb347'; ctx.shadowBlur = 12 * s; ell(ctx, 0, -26 * s, 3.5 * s + S(t * 9) * 0.5 * s, 6 * s, '#ffb347'); ell(ctx, 0, -25 * s, 1.8 * s, 3.5 * s, '#fff3a6'); ctx.restore();
  } else if (kind === 'hoot') {
    ell(ctx, 0, -12 * s + b, 10 * s, 12 * s, grad(ctx, 0, -24 * s, 0, 0, '#9a7bd0', '#5a3f8f')); ell(ctx, 0, -8 * s + b, 6 * s, 7 * s, '#e8d9ff');
    for (const sd of [-1, 1]) { circ(ctx, sd * 4.5 * s, -16 * s + b, 4.2 * s, '#fff'); circ(ctx, sd * 4.5 * s, -16 * s + b, 2 * s, '#211738'); ctx.fillStyle = '#5a3f8f'; ctx.beginPath(); ctx.moveTo(sd * 3 * s, -23 * s + b); ctx.lineTo(sd * 9 * s, -27 * s + b); ctx.lineTo(sd * 8 * s, -21 * s + b); ctx.fill(); }
    ctx.fillStyle = '#ffb347'; ctx.beginPath(); ctx.moveTo(-1.5 * s, -12 * s + b); ctx.lineTo(1.5 * s, -12 * s + b); ctx.lineTo(0, -9 * s + b); ctx.fill();
    ctx.strokeStyle = '#3dfcff'; ctx.lineWidth = 2 * s; ctx.beginPath(); ctx.arc(0, -16 * s + b, 10 * s, Math.PI * 1.05, Math.PI * 1.95); ctx.stroke(); for (const sd of [-1, 1]) circ(ctx, sd * 9.5 * s, -15 * s + b, 3 * s, '#ff4f9a');
  } else if (kind === 'flurry') {
    for (const sd of [-1, 1]) ell(ctx, sd * 3.5 * s, -27 * s + b, 2.6 * s, 8 * s, '#fff', sd * 0.15);
    for (const sd of [-1, 1]) ell(ctx, sd * 3.5 * s, -27 * s + b, 1.2 * s, 6 * s, '#ffc8dc', sd * 0.15);
    ell(ctx, 0, -8 * s, 9 * s, 8 * s, '#f4f6ff'); circ(ctx, 0, -17 * s + b, 7 * s, '#ffffff'); face(ctx, 0, -16 * s + b, 7 * s, ex);
  } else if (kind === 'stone') {
    ctx.fillStyle = grad(ctx, 0, -30 * s, 0, 0, '#a8afc0', '#6f778c'); rr(ctx, -10 * s, -30 * s, 20 * s, 30 * s, 8 * s); ctx.fill();
    for (const [mx, my] of [[-6, -29], [-2, -31], [3, -30]]) circ(ctx, mx * s, my * s, 3 * s, '#86a88a');
    face(ctx, 0, -18 * s, 8 * s, ex === 'neutral' ? 'shy' : ex, { blush: false });
  }
  ctx.restore();
}

// ---------- enemies (x,y = feet/center-bottom; s=1 ≈ 64px) ----------
export function drawEnemy(ctx, id, x, y, s, t, o = {}) {
  ctx.save(); if (o.alpha != null) ctx.globalAlpha = o.alpha;
  if (o.hurt) ctx.translate((Math.random() - 0.5) * 6 * s, 0);
  shadow(ctx, x, y, 20 * s); ctx.translate(x, y);
  const b = S(t * 2.5) * 2 * s, ex = o.ex || (o.mercy >= 100 ? 'happy' : o.hurt ? 'sad' : null);
  if (o.ready) { ctx.save(); ctx.globalAlpha *= 0.35 + 0.2 * S(t * 6); circ(ctx, 0, -28 * s, 34 * s, '#ffe066'); ctx.restore(); }
  switch (id) {
    case 'sproutling': { ell(ctx, 0, -16 * s + b, 15 * s, 17 * s, grad(ctx, 0, -33 * s, 0, 0, '#f6d7a0', '#c7965a')); const sw = S(t * 3) * 0.25;
      ctx.save(); ctx.translate(0, -32 * s + b); ctx.rotate(sw); ell(ctx, -8 * s, -6 * s, 9 * s, 4.5 * s, '#62d26f', -0.6); ell(ctx, 8 * s, -6 * s, 9 * s, 4.5 * s, '#4fbf5c', 0.6); ctx.fillStyle = '#3c9a46'; ctx.fillRect(-1 * s, -8 * s, 2 * s, 8 * s); ctx.restore();
      face(ctx, 0, -16 * s + b, 11 * s, ex || 'neutral'); break; }
    case 'puddlepop': { const w = 1 + S(t * 4) * 0.06; ctx.save(); ctx.scale(w, 2 - w);
      ctx.fillStyle = grad(ctx, 0, -40 * s, 0, 0, '#a8e8ff', '#2f9be0'); ctx.beginPath(); ctx.moveTo(0, -42 * s); ctx.bezierCurveTo(14 * s, -24 * s, 22 * s, -12 * s, 18 * s, -4 * s); ctx.quadraticCurveTo(0, 4 * s, -18 * s, -4 * s); ctx.bezierCurveTo(-22 * s, -12 * s, -14 * s, -24 * s, 0, -42 * s); ctx.fill();
      ell(ctx, -7 * s, -24 * s, 3 * s, 6 * s, 'rgba(255,255,255,.7)', 0.4); ctx.restore(); face(ctx, 0, -13 * s, 11 * s, ex || 'happy'); break; }
    case 'buzzbit': { const yy = -28 * s + S(t * 5) * 5 * s; ctx.save(); ctx.globalAlpha *= 0.8; const f = 0.6 + 0.4 * Math.abs(S(t * 30)); for (const sd of [-1, 1]) ell(ctx, sd * 10 * s, yy - 14 * s, 9 * s * f, 6 * s, '#e8f8ff', sd * 0.6); ctx.restore();
      ell(ctx, 0, yy, 16 * s, 14 * s, '#ffd23f'); ctx.save(); ctx.beginPath(); ctx.ellipse(0, yy, 16 * s, 14 * s, 0, 0, TAU); ctx.clip(); ctx.fillStyle = '#3a2a20'; for (const k of [-6, 4]) ctx.fillRect(k * s, yy - 15 * s, 4 * s, 30 * s); ctx.restore();
      ctx.fillStyle = '#3a2a20'; ctx.beginPath(); ctx.moveTo(15 * s, yy); ctx.lineTo(22 * s, yy + 2 * s); ctx.lineTo(15 * s, yy + 4 * s); ctx.fill(); circ(ctx, -8 * s, yy, 9 * s, '#ffe680'); face(ctx, -8 * s, yy, 8 * s, ex || 'determined'); break; }
    case 'mossmole': { ell(ctx, 0, -15 * s + b * 0.5, 17 * s, 16 * s, grad(ctx, 0, -31 * s, 0, 0, '#c49a78', '#80583c')); ell(ctx, 0, -10 * s, 11 * s, 9 * s, '#e8c8a8');
      for (const sd of [-1, 1]) { ctx.fillStyle = '#f4e8d8'; for (let k = 0; k < 3; k++) { ctx.beginPath(); ctx.moveTo(sd * (14 + k * 2) * s, -6 * s); ctx.lineTo(sd * (16 + k * 2) * s, 0); ctx.lineTo(sd * (12 + k * 2) * s, -2 * s); ctx.fill(); } }
      for (const [mx, r] of [[-9, 6], [-2, 7.5], [6, 6.5], [11, 4.5]]) circ(ctx, mx * s, -29 * s + b * 0.5, r * s, '#5fb35a'); ell(ctx, 0, -33 * s, 4 * s, 2 * s, '#ff8ad0');
      face(ctx, 0, -17 * s, 9 * s, ex || 'proud'); circ(ctx, 0, -12.5 * s, 2.5 * s, '#ff7a9a'); break; }
    case 'thistle': { const yy = b;
      ctx.fillStyle = '#7a7f9a'; for (const sd of [-1, 1]) { rr(ctx, sd * 8 * s - 4 * s, -14 * s, 8 * s, 14 * s, 2 * s); ctx.fill(); }
      ctx.fillStyle = grad(ctx, -18 * s, 0, 18 * s, 0, '#e8ecff', '#8d93b8'); rr(ctx, -16 * s, -40 * s + yy, 32 * s, 28 * s, 9 * s); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,.5)'; rr(ctx, -12 * s, -38 * s + yy, 10 * s, 20 * s, 4 * s); ctx.fill();
      circ(ctx, 0, -50 * s + yy, 13 * s, grad(ctx, 0, -63 * s, 0, -37 * s, '#f0f2ff', '#9aa0c0')); ctx.fillStyle = '#2a2350'; rr(ctx, -9 * s, -53 * s + yy, 18 * s, 7 * s, 3 * s); ctx.fill();
      for (const sd of [-1, 1]) circ(ctx, sd * 4 * s, -49.5 * s + yy, 2 * s, ex === 'happy' ? '#ffd23f' : '#9cf0ff');
      for (let k = 0; k < 9; k++) { const a = -Math.PI / 2 + (k - 4) * 0.22; ctx.strokeStyle = k % 2 ? '#b87cf0' : '#8a4fd0'; ctx.lineWidth = 3 * s; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(0, -62 * s + yy); ctx.lineTo(C(a) * 16 * s, -62 * s + yy + S(a) * 16 * s + S(t * 2 + k) * s); ctx.stroke(); }
      circ(ctx, 0, -62 * s + yy, 5 * s, '#5fc85a');
      ctx.save(); ctx.translate(22 * s, -26 * s + yy); ell(ctx, 0, 0, 10 * s, 13 * s, '#c58aff'); star(ctx, 0, 0, 6 * s, 3 * s, '#ffd23f', 6); ctx.restore();
      ctx.strokeStyle = '#d0d4ee'; ctx.lineWidth = 3 * s; ctx.beginPath(); ctx.moveTo(-20 * s, -10 * s + yy); ctx.lineTo(-26 * s, -62 * s + yy); ctx.stroke(); circ(ctx, -26 * s, -64 * s + yy, 3 * s, '#a06ae0'); break; }
    case 'jellamp': { const yy = -36 * s + S(t * 2) * 5 * s; ctx.save(); ctx.shadowColor = '#ff7ad9'; ctx.shadowBlur = 18 * s;
      ctx.fillStyle = grad(ctx, 0, yy - 18 * s, 0, yy + 6 * s, '#ffd1f2', '#ff58c8'); ctx.beginPath(); ctx.arc(0, yy, 18 * s, Math.PI, 0); ctx.quadraticCurveTo(0, yy + 9 * s, -18 * s, yy); ctx.fill(); ctx.restore();
      ctx.strokeStyle = '#ff9ae4'; ctx.lineWidth = 2.4 * s; ctx.lineCap = 'round'; for (let k = -2; k <= 2; k++) { ctx.beginPath(); ctx.moveTo(k * 6 * s, yy + 4 * s); for (let j = 1; j <= 4; j++) ctx.lineTo(k * 6 * s + S(t * 4 + j + k) * 3 * s, yy + 4 * s + j * 6 * s); ctx.stroke(); }
      face(ctx, 0, yy - 6 * s, 10 * s, ex || 'happy'); break; }
    case 'neonnib': { const fl = S(t * 20) > -0.85 ? 1 : 0.4; ctx.save(); ctx.globalAlpha *= fl; ctx.shadowColor = '#3dfcff'; ctx.shadowBlur = 16 * s; ctx.strokeStyle = '#3dfcff'; ctx.lineWidth = 5 * s; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      ctx.beginPath(); ctx.moveTo(-16 * s, -8 * s + b); ctx.lineTo(-16 * s, -46 * s + b); ctx.lineTo(16 * s, -8 * s + b); ctx.lineTo(16 * s, -46 * s + b); ctx.stroke(); ctx.strokeStyle = '#e8ffff'; ctx.lineWidth = 1.6 * s; ctx.stroke(); ctx.restore();
      ctx.strokeStyle = '#ff4f9a'; ctx.lineWidth = 1.5 * s; ctx.beginPath(); ctx.moveTo(16 * s, -8 * s + b); ctx.quadraticCurveTo(26 * s, 0, 22 * s, -14 * s + S(t * 5) * 4 * s); ctx.stroke();
      circ(ctx, 0, -27 * s + b, 9 * s, '#102a3a'); face(ctx, 0, -27 * s + b, 8 * s, ex || 'surprised', { ink: '#3dfcff', blush: false }); break; }
    case 'tockbox': { ctx.fillStyle = '#8a4a20'; for (const sd of [-1, 1]) ctx.fillRect(sd * 9 * s - 2 * s, -6 * s, 4 * s, 6 * s);
      ctx.fillStyle = shade('#ffb347', 0.7); rr(ctx, -18 * s, -44 * s + b, 36 * s, 38 * s, 7 * s); ctx.fill(); ctx.fillStyle = grad(ctx, 0, -44 * s, 0, -8 * s, '#ffd08a', '#ff9a2f'); rr(ctx, -18 * s, -45 * s + b, 36 * s, 35 * s, 7 * s); ctx.fill();
      circ(ctx, 0, -28 * s + b, 13 * s, '#fff8e8'); ctx.strokeStyle = '#3a2a20'; ctx.lineWidth = 2 * s; ctx.lineCap = 'round';
      for (const [a, l] of [[t * 2, 10], [t * 0.2, 7]]) { ctx.beginPath(); ctx.moveTo(0, -28 * s + b); ctx.lineTo(C(a) * l * s, -28 * s + b + S(a) * l * s); ctx.stroke(); }
      for (const sd of [-1, 1]) { circ(ctx, sd * 6 * s, -38 * s + b, 2 * s, '#3a2a20'); } ctx.save(); ctx.translate(0, -47 * s + b); ctx.rotate(t * 3); ctx.fillStyle = '#c0c4d8'; ctx.fillRect(-6 * s, -1.5 * s, 12 * s, 3 * s); ctx.restore(); break; }
    case 'ribbonwyrm': { ctx.lineCap = 'round'; for (let k = 0; k < 14; k++) { const px = -24 * s + k * 3.6 * s, py = -22 * s + S(t * 4 + k * 0.6) * 8 * s; circ(ctx, px, py, (6 - k * 0.25) * s, k % 2 ? '#ff5a6e' : '#ff8090'); }
      const hx = -26 * s, hy = -22 * s + S(t * 4) * 8 * s; circ(ctx, hx, hy, 9 * s, '#ff6f80'); face(ctx, hx, hy, 8 * s, ex || 'neutral');
      for (const sd of [-1, 1]) ell(ctx, hx + sd * 6 * s, hy - 10 * s, 5 * s, 3.4 * s, '#ffd23f', sd * 0.5); circ(ctx, hx, hy - 10 * s, 2.4 * s, '#ffb000'); break; }
    case 'marquee': { const yy = b * 0.6; ctx.fillStyle = '#5a1030'; for (const sd of [-1, 1]) ctx.fillRect(sd * 18 * s - 3 * s, -14 * s, 6 * s, 14 * s);
      ctx.fillStyle = grad(ctx, 0, -78 * s, 0, -12 * s, '#ff3d6e', '#9a0f3c'); rr(ctx, -32 * s, -78 * s + yy, 64 * s, 64 * s, 10 * s); ctx.fill();
      ctx.fillStyle = '#2a0a22'; rr(ctx, -24 * s, -70 * s + yy, 48 * s, 48 * s, 6 * s); ctx.fill();
      for (let k = 0; k < 20; k++) { const per = k / 20, side = Math.floor(per * 4), f = per * 4 - side; const px = [-28 + f * 56, 28, 28 - f * 56, -28][side] * s, py = ([-74, -74 + f * 56, -18, -18 - f * 56][side]) * s + yy; const on = ((k + Math.floor(t * 6)) % 3) !== 0; ctx.save(); if (on) { ctx.shadowColor = '#ffd23f'; ctx.shadowBlur = 8 * s; } circ(ctx, px, py, 2.6 * s, on ? '#fff3a6' : '#806020'); ctx.restore(); }
      face(ctx, 0, -46 * s + yy, 17 * s, ex || 'proud', { ink: '#ffd23f', blush: false });
      ctx.fillStyle = '#222'; rr(ctx, -14 * s, -96 * s + yy, 28 * s, 18 * s, 3 * s); ctx.fill(); ctx.fillRect(-20 * s, -80 * s + yy, 40 * s, 4 * s); ctx.fillStyle = '#ff4f9a'; ctx.fillRect(-14 * s, -84 * s + yy, 28 * s, 4 * s);
      for (const sd of [-1, 1]) { ctx.strokeStyle = '#9a0f3c'; ctx.lineWidth = 4 * s; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(sd * 32 * s, -50 * s + yy); ctx.lineTo(sd * 44 * s, -62 * s + yy + S(t * 3 * sd) * 6 * s); ctx.stroke(); circ(ctx, sd * 44 * s, -62 * s + yy + S(t * 3 * sd) * 6 * s, 4 * s, '#fff'); } break; }
    case 'smudgel': { ctx.fillStyle = grad(ctx, 0, -36 * s, 0, 0, '#b0b6c8', '#6a7088'); ctx.beginPath(); for (let k = 0; k <= 24; k++) { const a = k / 24 * TAU, r = (17 + S(a * 3 + t * 2) * 2.5) * s; ctx.lineTo(C(a) * r * 1.1, -18 * s + S(a) * r); } ctx.fill();
      for (const k of [-10, 2, 11]) ell(ctx, k * s, -2 * s + Math.abs(S(t * 2 + k)) * 4 * s, 3 * s, 5 * s, '#7a8098'); for (const sd of [-1, 1]) ell(ctx, sd * 14 * s, -30 * s, 4 * s, 6 * s, '#8a90a8', sd * 0.5);
      face(ctx, 0, -18 * s, 10 * s, ex || 'sad'); break; }
    case 'staticlamb': { for (let k = 0; k < 10; k++) { const a = k / 10 * TAU; circ(ctx, C(a) * 13 * s, -22 * s + S(a) * 11 * s, 8 * s, '#f4f4fa'); } circ(ctx, 0, -22 * s, 13 * s, '#ffffff');
      ell(ctx, -16 * s, -20 * s, 8 * s, 9 * s, '#5a5f78'); face(ctx, -16 * s, -20 * s, 7 * s, ex || 'shy', { ink: '#fff', blush: false });
      ctx.strokeStyle = '#ffe94a'; ctx.lineWidth = 1.6 * s; for (let k = 0; k < 3; k++) { const a = t * 3 + k * 2.1; if (S(t * 13 + k) > 0.2) { ctx.beginPath(); let px = C(a) * 22 * s, py = -22 * s + S(a) * 18 * s; ctx.moveTo(px, py); for (let j = 0; j < 3; j++) { px += (Math.random() - 0.5) * 9 * s; py += (Math.random() - 0.5) * 9 * s; ctx.lineTo(px, py); } ctx.stroke(); } }
      ctx.fillStyle = '#5a5f78'; for (const sd of [-1, 1]) ctx.fillRect(sd * 7 * s - 2 * s, -8 * s, 4 * s, 8 * s); break; }
    case 'inkwisp': { const yy = -24 * s; ctx.fillStyle = grad(ctx, 0, yy - 24 * s, 0, yy + 20 * s, '#8a9cff', '#24307a'); ctx.beginPath(); ctx.moveTo(0, yy - 26 * s + S(t * 4) * 3 * s);
      ctx.quadraticCurveTo(20 * s, yy - 6 * s, 14 * s, yy + 10 * s); ctx.quadraticCurveTo(4 * s + S(t * 3) * 6 * s, yy + 24 * s, -6 * s, yy + 18 * s); ctx.quadraticCurveTo(-20 * s, yy + 6 * s, -14 * s, yy - 8 * s); ctx.quadraticCurveTo(-8 * s, yy - 18 * s, 0, yy - 26 * s + S(t * 4) * 3 * s); ctx.fill();
      face(ctx, 0, yy, 9 * s, ex || 'scared', { ink: '#e8ecff', blush: false }); break; }
    case 'hushling': case 'hush': { const big = id === 'hush' ? 2 : 1, yy = -30 * s * big + S(t * 1.5) * 3 * s; const silver = o.silver;
      const c1 = silver ? '#ffffff' : '#d0d3de', c2 = silver ? '#c8d4ff' : '#8a90a6';
      if (big > 1) { ctx.save(); ctx.globalAlpha *= 0.35; for (let k = 0; k < 6; k++) { const a = t * 0.4 + k; ell(ctx, C(a) * 44 * s, yy + S(a * 1.3) * 20 * s, 20 * s, 9 * s, '#b8bccb'); } ctx.restore(); }
      const puffs = [[-14, 4, 12], [14, 4, 12], [0, -6, 16], [-8, -10, 10], [9, -11, 10], [0, 8, 13]];
      for (const [px, py, r] of puffs) circ(ctx, px * s * big, yy + py * s * big, (r + 1.5) * s * big, c2);
      for (const [px, py, r] of puffs) circ(ctx, px * s * big, yy + py * s * big - 1.5 * s, r * s * big, rgrad(ctx, px * s * big, yy + py * s * big, r * s * big, c1, c2));
      if (silver) { ctx.save(); ctx.globalAlpha *= 0.5 + 0.3 * S(t * 5); for (let k = 0; k < 6; k++) star(ctx, C(k + t) * 30 * s * big, yy + S(k * 2 + t) * 16 * s * big, 4 * s, 1.5 * s, ['#ff6f9c', '#ffd23f', '#3fd4ff', '#7bd66a', '#c9a7ff', '#fff'][k]); ctx.restore(); }
      face(ctx, 0, yy, 11 * s * big, ex || 'sad'); if (big === 1) { ctx.fillStyle = '#9ab0e0'; for (let k = -1; k <= 1; k++) { const dy = ((t * 30 + k * 13) % 18); ell(ctx, k * 8 * s, yy + 14 * s + dy * s, 1.2 * s, 2.4 * s, '#9ab0e0'); } } break; }
  }
  ctx.restore();
}

// ---------- portraits ----------
const SPK = { lumi: ['Lumi', '#3fd4ff'], rook: ['Rook', '#ff8a3c'], fen: ['Fen', '#c9a7ff'], tulip: ['Old Tulip', '#ff6f88'], dew: ['Dewdrop', '#5fd068'], marble: ['Mx. Marble', '#7fe8ff'], wick: ['Wick', '#ffb347'], hoot: ['Hoot', '#9a7bd0'], flurry: ['Flurry', '#ffffff'], stone: ['Old Stone', '#a8afc0'], thistle: ['Thistle Knight', '#a06ae0'], marquee: ['Madame Marquee', '#ffd23f'], hush: ['The Hush', '#c8ccd8'] };
export const speakerName = id => (SPK[id] || [''])[0];
export function portrait(ctx, id, x, y, sz, ex, t, silver) {
  const col = (SPK[id] || ['', '#888'])[1];
  ctx.save(); ctx.fillStyle = grad(ctx, x, y, x, y + sz, shade(col, 0.55), shade(col, 0.25)); rr(ctx, x, y, sz, sz, sz * 0.16); ctx.fill();
  ctx.strokeStyle = col; ctx.lineWidth = 2; ctx.stroke(); ctx.beginPath(); rr(ctx, x + 2, y + 2, sz - 4, sz - 4, sz * 0.14); ctx.clip();
  ctx.globalAlpha = 0.18; for (let k = 0; k < 6; k++) star(ctx, x + ((k * 37 + t * 8) % sz), y + (k * 53) % sz, 4, 1.6, '#fff'); ctx.globalAlpha = 1;
  const cx = x + sz / 2, by = y + sz * 1.02, s = sz / 34;
  if (id === 'lumi') drawLumi(ctx, cx, by + sz * 0.3, s * 1.5, { t, ex });
  else if (id === 'rook') drawRook(ctx, cx, by + sz * 0.05, s * 1.15, { t, ex });
  else if (id === 'fen') drawFen(ctx, cx, by + sz * 0.25, s * 1.45, { t, ex });
  else if (ENEMY_IDS.has(id)) drawEnemy(ctx, id, cx, by + (id === 'hush' ? sz * 0.55 : id === 'marquee' ? sz * 0.35 : sz * 0.1), s * (id === 'hush' ? 0.5 : id === 'marquee' ? 0.55 : 0.75), t, { ex, silver });
  else drawNPC(ctx, id, cx, by + sz * 0.05, s * 1.5, t, ex);
  ctx.restore();
}
const ENEMY_IDS = new Set(['thistle', 'marquee', 'hush']);

// ---------- tiles ----------
export const THEMES = [
  { sky: ['#bff3ff', '#8fe3c0'], floor: ['#79d77f', '#6acb72'], path: '#f4dca4', wall: '#3f9a4f', water: ['#5ccfff', '#2a8fd8'], tree: ['#3fae55', '#2e8a44', '#7a4a2a'], rock: '#a8b0c0', deco: ['#ff6f9c', '#ffd23f', '#ffffff', '#b05cff'], bridge: '#c08a52' },
  { sky: ['#2a1650', '#120a2a'], floor: ['#3a2a66', '#33245c'], path: '#5b3fa0', wall: '#241a48', water: ['#1d3e6a', '#0e2244'], tree: ['#ff4f9a', '#3dfcff', '#5a3a2a'], rock: '#8a5a3a', deco: ['#ffd23f', '#ff4f9a', '#3dfcff', '#7bd66a'], bridge: '#7a5aa0' },
  { sky: ['#e6eaf2', '#b8c0d0'], floor: ['#e8ecf4', '#dde2ec'], path: '#c4cad8', wall: '#8b93a6', water: ['#cfe6f5', '#9fc4e0'], tree: ['#9fb4cc', '#7d93ad', '#6a5a5a'], rock: '#9aa2b4', deco: ['#ffffff', '#cfe6f5', '#ffd6e8', '#e0f0ff'], bridge: '#a8a0a0' },
];
function hash(x, y) { const h = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return h - Math.floor(h); }
export function renderMap(grid, th, K, grey) {
  const H = grid.length, W = grid[0].length, cv = document.createElement('canvas'); cv.width = W * TS * K; cv.height = H * TS * K;
  const c = cv.getContext('2d'); c.scale(K, K); const T = THEMES[th];
  const at = (x, y) => (grid[y] || '')[x] || '#';
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const ch = at(x, y), px = x * TS, py = y * TS, h = hash(x, y);
    c.fillStyle = T.floor[(x + y) % 2]; c.fillRect(px, py, TS, TS);
    if (th === 0) { c.fillStyle = 'rgba(40,120,50,.25)'; for (let k = 0; k < 3; k++) { const gx = px + hash(x + k, y) * 28, gy = py + hash(x, y + k) * 28; c.fillRect(gx, gy, 2, 5); } }
    if (th === 1) { c.strokeStyle = 'rgba(255,255,255,.05)'; c.strokeRect(px + 0.5, py + 0.5, TS - 1, TS - 1); }
    if (th === 2) { c.fillStyle = 'rgba(255,255,255,.6)'; c.fillRect(px + h * 26, py + hash(y, x) * 26, 3, 2); }
    if (ch === ',') { c.fillStyle = T.path; rr(c, px - 1, py - 1, TS + 2, TS + 2, 6); c.fill(); c.fillStyle = 'rgba(0,0,0,.08)'; circ(c, px + h * 24 + 4, py + hash(y, x) * 24 + 4, 2.5, 'rgba(0,0,0,.1)'); if (th === 1) { c.fillStyle = 'rgba(61,252,255,.18)'; c.fillRect(px, py + 15, TS, 2); } }
    if (ch === '~') { c.fillStyle = grad(c, 0, py, 0, py + TS, T.water[0], T.water[1]); c.fillRect(px, py, TS, TS); if (at(x, y - 1) !== '~' && at(x, y - 1) !== 'B' && at(x, y - 1) !== 'b') { c.fillStyle = 'rgba(255,255,255,.35)'; c.fillRect(px, py, TS, 3); } }
    if (ch === 'b') { c.fillStyle = T.water[1]; c.fillRect(px, py, TS, TS); c.fillStyle = T.bridge; c.fillRect(px + 2, py, TS - 4, TS); c.fillStyle = 'rgba(0,0,0,.18)'; for (let k = 0; k < 4; k++) c.fillRect(px + 2, py + k * 8 + 7, TS - 4, 1.5); c.fillStyle = shade(T.bridge, 0.6); c.fillRect(px, py, 3, TS); c.fillRect(px + TS - 3, py, 3, TS); }
    if (ch === '#') {
      if (th === 0) { c.fillStyle = shade(T.wall, 0.7); rr(c, px, py + 4, TS, TS - 2, 8); c.fill(); for (const [ox, oy, r] of [[8, 12, 10], [22, 10, 11], [15, 20, 11]]) circ(c, px + ox, py + oy, r, T.wall); circ(c, px + 12, py + 8, 4, '#5fc06a'); if (h > 0.7) circ(c, px + 20, py + 14, 2, '#ff6f9c'); }
      else if (th === 1) { c.fillStyle = grad(c, 0, py, 0, py + TS, '#34265e', T.wall); c.fillRect(px, py, TS, TS); if (h > 0.45) { const wc = ['#ffd23f', '#ff4f9a', '#3dfcff'][Math.floor(h * 30) % 3]; c.fillStyle = wc; c.globalAlpha = 0.75; rr(c, px + 8, py + 8, 7, 9, 2); c.fill(); rr(c, px + 18, py + 8, 7, 9, 2); c.fill(); c.globalAlpha = 1; } c.fillStyle = 'rgba(255,255,255,.06)'; c.fillRect(px, py, TS, 2); }
      else { c.fillStyle = grad(c, 0, py, 0, py + TS, '#a4abbc', T.wall); rr(c, px, py, TS, TS, 4); c.fill(); c.fillStyle = 'rgba(255,255,255,.7)'; rr(c, px + 2, py, TS - 4, 6, 3); c.fill(); c.strokeStyle = 'rgba(60,66,90,.25)'; c.beginPath(); c.moveTo(px + h * 20 + 4, py + 8); c.lineTo(px + h * 20 + 10, py + 22); c.stroke(); }
    }
  }
  if (th !== 1) for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (at(x, y) === 'f') drawProp(c, 'f', x * TS, y * TS, th, 0, x, y);
  return cv;
}
// solid props drawn live (with sway), sorted with characters
export function drawProp(c, ch, px, py, th, t, x, y) {
  const T = THEMES[th], h = hash(x, y);
  if (ch === 'T') {
    if (th === 1) { // market stall
      c.fillStyle = '#5a3a2a'; c.fillRect(px + 3, py + 8, 3, 24); c.fillRect(px + TS - 6, py + 8, 3, 24);
      c.fillStyle = '#3a2a20'; rr(c, px + 1, py + 18, TS - 2, 12, 3); c.fill(); const cols = [T.tree[0], '#fff', T.tree[1], '#ffd23f'];
      for (let k = 0; k < 4; k++) { c.fillStyle = cols[(k + Math.floor(h * 4)) % 4]; c.beginPath(); c.moveTo(px - 2 + k * 9, py + 2); c.lineTo(px + 7 + k * 9, py + 2); c.lineTo(px + 7 + k * 9, py + 12); c.arc(px + 2.5 + k * 9, py + 12, 4.5, 0, Math.PI); c.fill(); }
      circ(c, px + 10, py + 20, 3, '#ff7a1a'); circ(c, px + 18, py + 21, 3, '#7bd66a'); circ(c, px + 24, py + 20, 2.6, '#ffd23f'); return; }
    shadow(c, px + 16, py + 30, 13); c.fillStyle = T.tree[2]; c.fillRect(px + 13, py + 14, 6, 17);
    const sw = S(t * 1.6 + x) * 1.5;
    if (th === 2) { for (let k = 0; k < 3; k++) { c.fillStyle = k ? T.tree[0] : T.tree[1]; c.beginPath(); c.moveTo(px + 16 + sw, py - 14 + k * 9); c.lineTo(px + 4 + k * 1, py + 10 + k * 6); c.lineTo(px + 28 - k, py + 10 + k * 6); c.fill(); } c.fillStyle = '#fff'; c.beginPath(); c.moveTo(px + 16 + sw, py - 14); c.lineTo(px + 11, py - 4); c.lineTo(px + 21, py - 4); c.fill(); return; }
    circ(c, px + 16 + sw, py + 2, 15, T.tree[1]); circ(c, px + 9 + sw, py - 2, 10, T.tree[0]); circ(c, px + 22 + sw, py - 3, 10, T.tree[0]); circ(c, px + 15 + sw, py - 9, 9, '#5fd06a');
    if (h > 0.5) { circ(c, px + 10 + sw, py + 4, 2.6, '#ff4f6e'); circ(c, px + 21 + sw, py, 2.6, '#ff4f6e'); }
  } else if (ch === 'r') {
    if (th === 1) { c.fillStyle = '#8a5a3a'; rr(c, px + 4, py + 6, 24, 22, 3); c.fill(); c.strokeStyle = '#5a3a20'; c.lineWidth = 2; c.strokeRect(px + 6, py + 8, 20, 18); c.beginPath(); c.moveTo(px + 6, py + 8); c.lineTo(px + 26, py + 26); c.stroke(); return; }
    shadow(c, px + 16, py + 28, 12); c.fillStyle = shade(T.rock, 0.7); rr(c, px + 3, py + 10, 26, 19, 9); c.fill(); c.fillStyle = T.rock; rr(c, px + 4, py + 8, 24, 17, 8); c.fill(); c.fillStyle = 'rgba(255,255,255,.3)'; rr(c, px + 8, py + 10, 10, 4, 2); c.fill();
  } else if (ch === 'f') {
    if (th === 1) { const yb = py + 8 + S(t * 2 + x) * 2; c.strokeStyle = '#3a2a50'; c.beginPath(); c.moveTo(px + 16, py); c.lineTo(px + 16, yb - 6); c.stroke(); c.save(); c.shadowColor = T.deco[Math.floor(h * 4)]; c.shadowBlur = 12; ell(c, px + 16, yb, 7, 9, T.deco[Math.floor(h * 4)]); c.restore(); c.fillStyle = 'rgba(0,0,0,.25)'; c.fillRect(px + 9, yb - 1, 14, 2); return; }
    for (let k = 0; k < 3; k++) { const fx = px + 6 + hash(x + k, y) * 20, fy = py + 8 + hash(x, y + k) * 18, sw = S(t * 2 + k + x) * 1.5; c.strokeStyle = th === 2 ? '#b0b8c8' : '#3a9a48'; c.lineWidth = 1.2; c.beginPath(); c.moveTo(fx, fy + 6); c.lineTo(fx + sw, fy); c.stroke(); const col = T.deco[(k + Math.floor(h * 4)) % 4]; for (let p = 0; p < 5; p++) circ(c, fx + sw + C(p * 1.256) * 2.6, fy + S(p * 1.256) * 2.6, 2, col); circ(c, fx + sw, fy, 1.6, '#ffd23f'); }
  }
}
export function drawSave(c, x, y, t) { c.save(); const yy = y - 18 + S(t * 3) * 3; c.globalAlpha = 0.35; circ(c, x, y - 2, 12 + S(t * 3) * 2, '#fff8b0'); c.globalAlpha = 1; c.shadowColor = '#fff3a6'; c.shadowBlur = 16; c.translate(x, yy); c.rotate(t); star(c, 0, 0, 10, 4.5, `hsl(${(t * 60) % 360},95%,72%)`); c.rotate(-t * 2); star(c, 0, 0, 5, 2.4, '#fff'); c.restore(); }
export function drawChest(c, x, y, open) { shadow(c, x, y, 12); c.fillStyle = '#8a4a20'; rr(c, x - 11, y - 16, 22, 16, 3); c.fill(); c.fillStyle = open ? '#5a2a10' : '#c8742c'; rr(c, x - 12, y - (open ? 24 : 20), 24, open ? 6 : 9, 4); c.fill(); c.fillStyle = '#ffd23f'; c.fillRect(x - 2, y - 13, 4, 5); }
export function drawPrism(c, x, y, s, t, lit) {
  c.save(); c.translate(x, y); c.shadowColor = lit ? '#fff' : '#9aa0b4'; c.shadowBlur = lit ? 30 : 6;
  const cols = lit ? ['#ff4f6e', '#ffd23f', '#5fd068', '#3fd4ff', '#b05cff'] : ['#b8bccb', '#a0a6b8', '#c8ccd8', '#9096aa', '#aeb3c4'];
  for (let k = 0; k < 5; k++) { c.fillStyle = cols[k]; c.beginPath(); c.moveTo(0, -50 * s); c.lineTo((-14 + k * 7) * s, 0); c.lineTo((-7 + k * 7) * s, 0); c.closePath(); c.fill(); }
  c.restore();
  if (lit) { c.save(); c.globalAlpha = 0.25 + 0.1 * S(t * 3); for (let k = 0; k < 5; k++) { c.fillStyle = ['#ff4f6e', '#ffd23f', '#5fd068', '#3fd4ff', '#b05cff'][k]; c.beginPath(); c.moveTo(x, y - 30 * s); c.lineTo(x + 300 * C(-2.6 + k * 0.25 + S(t) * 0.05), y - 30 * s + 300 * S(-2.6 + k * 0.25)); c.lineTo(x + 300 * C(-2.5 + k * 0.25), y - 30 * s + 300 * S(-2.5 + k * 0.25)); c.fill(); } c.restore(); }
}

// ---------- music (original, procedural) ----------
// tracks: bpm, root midi, scale, chord roots per bar (scale degrees), lead melody per 8th (scale degree chars, '.' rest, '-' hold), drum pattern per 8th
const SC = { maj: [0, 2, 4, 5, 7, 9, 11], min: [0, 2, 3, 5, 7, 8, 10], dor: [0, 2, 3, 5, 7, 9, 10], pent: [0, 2, 4, 7, 9, 12, 14] };
const TRACKS = {
  title: { bpm: 84, root: 60, sc: 'maj', bars: [0, 5, 3, 4], lead: '4-2-0-2-4-5-4---2-4-5-7-6-4---', drum: 'k.......k...s...', pad: 1 },
  meadow: { bpm: 112, root: 62, sc: 'maj', bars: [0, 3, 4, 0, 5, 3, 1, 4], lead: '0.2.4.4-5.4.2---3.4.5.7-6.5.4---2.4.5.7.9.7.5.4-2.3.4.2-0-----', drum: 'k.h.s.h.k.h.s.hh' },
  bazaar: { bpm: 104, root: 57, sc: 'dor', bars: [0, 0, 3, 4, 0, 0, 5, 4], lead: '7.7.9.7-5.4.2.4-..4.5.7.4.2---0.0.2.4-5.4.2.0-..2.4.2.1.0---', drum: 'k..hs.h.k.khs.h.', swing: 1 },
  peak: { bpm: 76, root: 57, sc: 'min', bars: [0, 5, 3, 6, 0, 5, 4, 4], lead: '4---2---0---1-2-4---5---7-----..9---7---5---4-2-1---0-------....', drum: 'k.......', pad: 1 },
  battle: { bpm: 148, root: 57, sc: 'min', bars: [0, 0, 5, 6, 0, 0, 3, 4], lead: '0.0.7.0.6.0.5.4-0.0.7.0.9.7.6.7-4.4.5.4.2.4.5.7-9.7.6.4.2.1.0---', drum: 'k.hsk.hsk.hsk.ss' },
  boss: { bpm: 160, root: 55, sc: 'min', bars: [0, 6, 5, 4, 0, 6, 3, 4], lead: '7.7.7.9.7.6.5.4-0.2.3.4.5.4.3.2-7.7.7.9.a.9.7.6-5.4.5.6.7-----', drum: 'kkhskhhskkhsk.ss' },
  hush: { bpm: 96, root: 52, sc: 'min', bars: [0, 5, 2, 6, 0, 3, 4, 4], lead: '0---4---7---6-5-4-------2-3-4---5---4---2---1-0-------......', drum: 'k...s...k.k.s...' },
  win: { bpm: 120, root: 60, sc: 'maj', bars: [0, 3, 4, 0], lead: '0.2.4.7-9.7.a---7.9.a.b-c-------', drum: 'k.h.s.h.' },
};
let ac = null, mg = null, cur = null, step = 0, nextT = 0;
export function musicUnlock() { try { if (!ac) { ac = new (window.AudioContext || window.webkitAudioContext)(); mg = ac.createGain(); mg.gain.value = 0.16; mg.connect(ac.destination); } if (ac.state === 'suspended') ac.resume(); } catch (e) { ac = null; } }
export function setMusic(name) { if (cur === TRACKS[name]) return; cur = TRACKS[name] || null; step = 0; if (ac) nextT = ac.currentTime + 0.05; }
export function stopMusic() { cur = null; }
const mf = m => 440 * Math.pow(2, (m - 69) / 12);
function note(f, t, d, type, v) { const o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + 0.015); g.gain.exponentialRampToValueAtTime(0.0001, t + d); o.connect(g); g.connect(mg); o.start(t); o.stop(t + d + 0.03); }
let nb = null;
function hit(t, kind) { if (!nb) { nb = ac.createBuffer(1, ac.sampleRate * 0.3, ac.sampleRate); const d = nb.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
  if (kind === 'k') { const o = ac.createOscillator(), g = ac.createGain(); o.frequency.setValueAtTime(150, t); o.frequency.exponentialRampToValueAtTime(45, t + 0.12); g.gain.setValueAtTime(0.7, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.14); o.connect(g); g.connect(mg); o.start(t); o.stop(t + 0.16); return; }
  const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = nb; f.type = 'highpass'; f.frequency.value = kind === 'h' ? 7000 : 1500; g.gain.setValueAtTime(kind === 'h' ? 0.12 : 0.3, t); g.gain.exponentialRampToValueAtTime(0.001, t + (kind === 'h' ? 0.04 : 0.12)); s.connect(f); f.connect(g); g.connect(mg); s.start(t); s.stop(t + 0.15); }
const deg = (tr, d) => { const sc = SC[tr.sc], n = sc.length; return tr.root + sc[((d % n) + n) % n] + 12 * Math.floor(d / n); };
export function musicTick() {
  if (!ac || !cur || ac.state !== 'running') return;
  const tr = cur, e8 = 60 / tr.bpm / 2;
  if (nextT < ac.currentTime - 0.3) nextT = ac.currentTime + 0.02;
  while (nextT < ac.currentTime + 0.18) {
    const t = nextT + (tr.swing && step % 2 ? e8 * 0.25 : 0);
    if (!fxAudio.muted) {
      const bar = Math.floor(step / 8) % tr.bars.length, br = tr.bars[bar], inBar = step % 8;
      if (inBar === 0 || inBar === 4 || (inBar === 6 && !tr.pad)) note(mf(deg(tr, br) - 12), t, e8 * (inBar === 6 ? 1.6 : 3.6), 'triangle', 0.5);
      if (tr.pad && inBar === 0) for (const k of [0, 2, 4]) note(mf(deg(tr, br + k)), t, e8 * 7.5, 'sine', 0.09);
      else if (inBar % 2 === 1) for (const k of [2, 4]) note(mf(deg(tr, br + k)), t, e8 * 0.5, 'square', 0.035);
      const L = tr.lead, ch = L[step % L.length];
      if (ch !== '.' && ch !== '-') { let len = 1; while (L[(step + len) % L.length] === '-' && len < 8) len++; note(mf(deg(tr, parseInt(ch, 36)) + 12), t, e8 * len * 0.95, tr.pad ? 'triangle' : 'square', tr.pad ? 0.16 : 0.07); }
      const dc = tr.drum[step % tr.drum.length]; if (dc !== '.') hit(t, dc);
    }
    step++; nextT += e8;
  }
}
