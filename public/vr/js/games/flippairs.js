// Flip Pairs — memory match. Flip two tiles, find every pair. Combos and speed earn more points.
import { game2d, block, rr, text, shade, PAL, shuffle } from '../vr2d.js?v=1';
// ---- b09 local kit (inlined per game file): backdrop, particles, canvas buttons, cards, turn-based duel glue ----
const FX = { parts: [], pops: [], shake: 0 };
function burst(x, y, c, n = 14, sp = 160) { for (let k = 0; k < n; k++) { const a = Math.random() * 6.283, v = 40 + Math.random() * sp; FX.parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 70, life: 0.6 + Math.random() * 0.4, c, s: 4 + Math.random() * 5 }); } }
function floatText(s, x, y, c = '#ffd23f', size = 22) { FX.pops.push({ s, x, y, c, size, life: 1.2 }); }
function fxUpdate(dt) {
  FX.shake = Math.max(0, FX.shake - dt);
  for (const p of FX.parts) { p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 420 * dt; p.life -= dt; }
  FX.parts = FX.parts.filter(p => p.life > 0);
  for (const p of FX.pops) { p.y -= 34 * dt; p.life -= dt; } FX.pops = FX.pops.filter(p => p.life > 0);
}
function fxDraw(ctx) {
  for (const p of FX.parts) { ctx.globalAlpha = Math.max(0, Math.min(1, p.life / 0.6)); ctx.fillStyle = p.c; rr(ctx, p.x - p.s / 2, p.y - p.s / 2, p.s, p.s, 2); ctx.fill(); }
  for (const p of FX.pops) { ctx.globalAlpha = Math.max(0, Math.min(1, p.life)); ctx.lineWidth = 5; ctx.strokeStyle = 'rgba(0,0,0,.55)'; ctx.font = `900 ${p.size}px system-ui,sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.strokeText(p.s, p.x, p.y); text(ctx, p.s, p.x, p.y, p.size, p.c, 'center', 900); }
  ctx.globalAlpha = 1;
}
function backdrop(G, ctx, t, c1 = '#1b1446', c2 = '#07101f', cols = ['#3d7bff', '#ff7a1a', '#21d4c4', '#ff4f9a']) {
  const g = ctx.createLinearGradient(0, 0, 0, G.H); g.addColorStop(0, c1); g.addColorStop(1, c2); ctx.fillStyle = g; ctx.fillRect(0, 0, G.W, G.H);
  const rg = ctx.createRadialGradient(G.W / 2, G.H * 0.35, 10, G.W / 2, G.H * 0.35, Math.max(G.W, G.H) * 0.7); rg.addColorStop(0, 'rgba(255,255,255,.07)'); rg.addColorStop(1, 'rgba(0,0,0,0)'); ctx.fillStyle = rg; ctx.fillRect(0, 0, G.W, G.H);
  for (let i = 0; i < 16; i++) { const x = (i * 97 + t * 10 * (1 + i % 3)) % (G.W + 60) - 30, y = (i * 173 + Math.sin(t * 0.5 + i) * 8) % G.H, s = 10 + (i % 4) * 8; ctx.globalAlpha = 0.06; block(ctx, x, y, s, s, cols[i % cols.length]); }
  ctx.globalAlpha = 1;
}
// canvas buttons (rebuilt every frame; tap hit-test)
let BTN = [];
function btnReset() { BTN = []; }
function button(ctx, id, x, y, w, h, label, color = PAL.blue, on = true, size) {
  const hov = G_ && G_.pointer && G_.pointer.x > x && G_.pointer.x < x + w && G_.pointer.y > y && G_.pointer.y < y + h;
  ctx.globalAlpha = on ? 1 : 0.4; block(ctx, x, y + (hov && on ? 1 : 0), w, h, color, Math.min(12, h * 0.3));
  text(ctx, label, x + w / 2, y + h * 0.45 + (hov && on ? 1 : 0), size || Math.min(16, h * 0.42), '#fff', 'center', 900); ctx.globalAlpha = 1;
  if (on) BTN.push({ id, x, y, w, h });
}
function btnHit(x, y) { for (let i = BTN.length - 1; i >= 0; i--) { const b = BTN[i]; if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) return b.id; } return null; }
let G_ = null;
// playing cards (drawn in code)
const SUITS = ['s', 'h', 'd', 'c'], RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
const isRed = s => s === 'h' || s === 'd';
function suitPath(ctx, s, x, y, r) {
  ctx.beginPath();
  if (s === 'h') { ctx.moveTo(x, y + r * 0.9); ctx.bezierCurveTo(x - r * 1.5, y - r * 0.1, x - r * 0.6, y - r * 1.2, x, y - r * 0.35); ctx.bezierCurveTo(x + r * 0.6, y - r * 1.2, x + r * 1.5, y - r * 0.1, x, y + r * 0.9); }
  else if (s === 'd') { ctx.moveTo(x, y - r); ctx.lineTo(x + r * 0.72, y); ctx.lineTo(x, y + r); ctx.lineTo(x - r * 0.72, y); ctx.closePath(); }
  else if (s === 's') { ctx.moveTo(x, y - r); ctx.bezierCurveTo(x + r * 1.5, y + r * 0.1, x + r * 0.5, y + r * 0.95, x + r * 0.08, y + r * 0.35); ctx.lineTo(x + r * 0.35, y + r); ctx.lineTo(x - r * 0.35, y + r); ctx.lineTo(x - r * 0.08, y + r * 0.35); ctx.bezierCurveTo(x - r * 0.5, y + r * 0.95, x - r * 1.5, y + r * 0.1, x, y - r); }
  else { ctx.arc(x, y - r * 0.45, r * 0.42, 0, 6.283); ctx.moveTo(x - r * 0.42 + r * 0.42, y + r * 0.1); ctx.arc(x - r * 0.48, y + r * 0.12, r * 0.42, 0, 6.283); ctx.moveTo(x + r * 0.9, y + r * 0.12); ctx.arc(x + r * 0.48, y + r * 0.12, r * 0.42, 0, 6.283); ctx.moveTo(x, y); ctx.rect(x - r * 0.12, y, r * 0.24, r * 0.6); ctx.moveTo(x - r * 0.4, y + r); ctx.lineTo(x + r * 0.4, y + r); ctx.lineTo(x, y + r * 0.45); ctx.closePath(); }
}
function suitIcon(ctx, s, x, y, r) { suitPath(ctx, s, x, y, r); ctx.fillStyle = isRed(s) ? '#e8344e' : '#1d2340'; ctx.fill(); }
function cardBack(ctx, x, y, w, h, hue = '#3d7bff') {
  const r = w * 0.12; ctx.fillStyle = 'rgba(0,0,0,.35)'; rr(ctx, x + 1, y + 3, w, h, r); ctx.fill();
  const g = ctx.createLinearGradient(x, y, x + w, y + h); g.addColorStop(0, hue); g.addColorStop(1, shade(hue, 0.55)); ctx.fillStyle = g; rr(ctx, x, y, w, h, r); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,.85)'; ctx.lineWidth = Math.max(1.5, w * 0.04); rr(ctx, x + w * 0.08, y + w * 0.08, w * 0.84, h - w * 0.16, r * 0.6); ctx.stroke();
  const s = w * 0.16; for (let i = 0; i < 3; i++) for (let j = 0; j < 4; j++) { if ((i + j) % 2) continue; ctx.globalAlpha = 0.35; block(ctx, x + w * 0.2 + i * s * 1.1, y + h * 0.16 + j * h * 0.18, s, s, '#ffffff'); }
  ctx.globalAlpha = 1;
}
function cardFace(ctx, x, y, w, h, rank, suit, opt = {}) {
  const r = w * 0.12; ctx.fillStyle = 'rgba(0,0,0,.35)'; rr(ctx, x + 1, y + 3, w, h, r); ctx.fill();
  const g = ctx.createLinearGradient(x, y, x, y + h); g.addColorStop(0, '#ffffff'); g.addColorStop(1, '#e4e8f5'); ctx.fillStyle = g; rr(ctx, x, y, w, h, r); ctx.fill();
  ctx.strokeStyle = opt.hl ? '#ffd23f' : 'rgba(20,27,51,.25)'; ctx.lineWidth = opt.hl ? 3 : 1; rr(ctx, x, y, w, h, r); ctx.stroke();
  const col = isRed(suit) ? '#e8344e' : '#1d2340', fs = Math.max(10, w * 0.3);
  text(ctx, rank, x + w * 0.07 + (rank === '10' ? fs * 0.6 : fs * 0.36), y + fs * 0.62, fs, col, 'center', 900);
  suitIcon(ctx, suit, x + w * 0.2, y + fs * 1.45, fs * 0.32);
  if (h > w * 1.2 && !opt.small) {
    if ('JQK'.includes(rank)) { // voxel face court card
      const cx = x + w * 0.58, cy = y + h * 0.6, s = w * 0.36;
      block(ctx, cx - s / 2, cy - s * 0.4, s, s * 0.9, isRed(suit) ? '#ffb38a' : '#f1c27d', s * 0.15);
      ctx.fillStyle = '#1d2340'; ctx.fillRect(cx - s * 0.22, cy - s * 0.05, s * 0.1, s * 0.12); ctx.fillRect(cx + s * 0.12, cy - s * 0.05, s * 0.1, s * 0.12);
      ctx.fillStyle = '#c0392b'; ctx.fillRect(cx - s * 0.15, cy + s * 0.22, s * 0.3, s * 0.06);
      const hc = rank === 'K' ? '#ffd23f' : rank === 'Q' ? '#ff4f9a' : '#21d4c4';
      ctx.fillStyle = hc; ctx.beginPath(); ctx.moveTo(cx - s / 2, cy - s * 0.4); ctx.lineTo(cx - s / 2, cy - s * 0.75); ctx.lineTo(cx - s * 0.25, cy - s * 0.55); ctx.lineTo(cx, cy - s * 0.85); ctx.lineTo(cx + s * 0.25, cy - s * 0.55); ctx.lineTo(cx + s / 2, cy - s * 0.75); ctx.lineTo(cx + s / 2, cy - s * 0.4); ctx.closePath(); ctx.fill();
      suitIcon(ctx, suit, cx + s * 0.45, cy + s * 0.6, s * 0.22);
    } else suitIcon(ctx, suit, x + w * 0.58, y + h * 0.62, w * 0.24);
  }
}
// wins counter (best score = total wins)
const winsKey = id => 'voxelrush_b09wins_' + id;
const getWins = id => +(localStorage.getItem(winsKey(id)) || 0);
const addWin = id => { const n = getWins(id) + 1; localStorage.setItem(winsKey(id), n); return n; };
// seeded rng
function rngOf(seed) { let a = seed >>> 0 || 1; return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function frame(ctx, x, y, w, h, color, r = 14) {
  ctx.shadowColor = 'rgba(0,0,0,.55)'; ctx.shadowBlur = 24; ctx.fillStyle = shade(color, 0.6); rr(ctx, x, y + 8, w, h, r); ctx.fill(); ctx.shadowBlur = 0;
  const g = ctx.createLinearGradient(0, y, 0, y + h); g.addColorStop(0, shade(color, 1.25)); g.addColorStop(1, color); ctx.fillStyle = g; rr(ctx, x, y, w, h, r); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,.16)'; ctx.lineWidth = 2; rr(ctx, x + 1, y + 1, w - 2, h - 2, r); ctx.stroke();
}

const SIZES = [{ n: 'Easy', c: 4, r: 4 }, { n: 'Normal', c: 4, r: 6 }, { n: 'Hard', c: 6, r: 6 }];
const ICOL = ['#ffd23f', '#ff4f6a', '#21d4c4', '#b05cff', '#ff7a1a', '#cfe8ff', '#3fd65a', '#3d7bff', '#ffb38a', '#e9ecff', '#e8344e', '#ff4f9a', '#ffd23f', '#ffc83d', '#c0c8e0', '#ff7ac8', '#ff4f6a', '#4fc3ff'];
function icon(ctx, k, x, y, s) { // s = size of square
  const cx = x + s / 2, cy = y + s / 2, r = s * 0.34, c = ICOL[k];
  ctx.save(); ctx.fillStyle = c; ctx.strokeStyle = shade(c, 0.55); ctx.lineWidth = Math.max(1.5, s * 0.04); ctx.lineJoin = 'round';
  const P = () => { ctx.fill(); ctx.stroke(); }, eyes = (ex, ey, sp = 0.13) => { ctx.fillStyle = '#1d2340'; ctx.fillRect(cx - s * sp - s * 0.03 + ex, cy + ey, s * 0.06, s * 0.07); ctx.fillRect(cx + s * sp - s * 0.03 + ex, cy + ey, s * 0.06, s * 0.07); };
  ctx.beginPath();
  switch (k) {
    case 0: for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, rr2 = i % 2 ? r * 0.45 : r; ctx.lineTo(cx + Math.cos(a) * rr2, cy + Math.sin(a) * rr2); } ctx.closePath(); P(); eyes(0, 0); break; // star
    case 1: ctx.moveTo(cx, cy + r * 0.9); ctx.bezierCurveTo(cx - r * 1.6, cy - r * 0.2, cx - r * 0.6, cy - r * 1.3, cx, cy - r * 0.4); ctx.bezierCurveTo(cx + r * 0.6, cy - r * 1.3, cx + r * 1.6, cy - r * 0.2, cx, cy + r * 0.9); P(); eyes(0, -s * 0.06); break; // heart
    case 2: ctx.moveTo(cx - r, cy - r * 0.3); ctx.lineTo(cx - r * 0.5, cy - r * 0.8); ctx.lineTo(cx + r * 0.5, cy - r * 0.8); ctx.lineTo(cx + r, cy - r * 0.3); ctx.lineTo(cx, cy + r); ctx.closePath(); P(); ctx.beginPath(); ctx.moveTo(cx - r, cy - r * 0.3); ctx.lineTo(cx + r, cy - r * 0.3); ctx.stroke(); break; // gem
    case 3: ctx.arc(cx, cy, r, 0.6, 5.7); ctx.arc(cx + r * 0.55, cy - r * 0.2, r * 0.75, 5.0, 1.0, true); ctx.closePath(); P(); eyes(-s * 0.1, -s * 0.02, 0.07); break; // moon
    case 4: for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; ctx.moveTo(cx + Math.cos(a) * r * 0.75, cy + Math.sin(a) * r * 0.75); ctx.lineTo(cx + Math.cos(a) * r * 1.1, cy + Math.sin(a) * r * 1.1); } ctx.stroke(); ctx.beginPath(); ctx.arc(cx, cy, r * 0.62, 0, 6.2832); P(); eyes(0, -s * 0.04); break; // sun
    case 5: ctx.arc(cx - r * 0.45, cy + r * 0.1, r * 0.45, Math.PI * 0.5, Math.PI * 1.5); ctx.arc(cx, cy - r * 0.25, r * 0.55, Math.PI, 0); ctx.arc(cx + r * 0.5, cy + r * 0.1, r * 0.45, Math.PI * 1.5, Math.PI * 0.5); ctx.closePath(); P(); eyes(0, 0); break; // cloud
    case 6: ctx.moveTo(cx - r, cy + r); ctx.quadraticCurveTo(cx - r, cy - r, cx + r, cy - r); ctx.quadraticCurveTo(cx + r, cy + r, cx - r, cy + r); P(); ctx.beginPath(); ctx.moveTo(cx - r, cy + r); ctx.lineTo(cx + r * 0.4, cy - r * 0.4); ctx.stroke(); break; // leaf
    case 7: ctx.ellipse(cx - r * 0.1, cy, r * 0.75, r * 0.5, 0, 0, 6.2832); ctx.moveTo(cx + r * 0.6, cy); ctx.lineTo(cx + r, cy - r * 0.45); ctx.lineTo(cx + r, cy + r * 0.45); ctx.closePath(); P(); ctx.fillStyle = '#1d2340'; ctx.fillRect(cx - r * 0.55, cy - r * 0.15, s * 0.06, s * 0.06); break; // fish
    case 8: block(ctx, cx - r, cy - r * 0.6, r * 2, r * 1.5, c, r * 0.3); ctx.beginPath(); ctx.moveTo(cx - r, cy - r * 0.4); ctx.lineTo(cx - r * 0.8, cy - r * 1.05); ctx.lineTo(cx - r * 0.3, cy - r * 0.6); ctx.moveTo(cx + r, cy - r * 0.4); ctx.lineTo(cx + r * 0.8, cy - r * 1.05); ctx.lineTo(cx + r * 0.3, cy - r * 0.6); ctx.fillStyle = c; ctx.fill(); eyes(0, -s * 0.05, 0.15); ctx.fillStyle = '#ff4f9a'; ctx.fillRect(cx - s * 0.03, cy + s * 0.06, s * 0.06, s * 0.04); break; // cat
    case 9: ctx.arc(cx, cy - r * 0.2, r * 0.75, Math.PI, 0); ctx.lineTo(cx + r * 0.75, cy + r * 0.8); for (let i = 0; i < 3; i++) { ctx.lineTo(cx + r * 0.75 - (i + 0.5) * r * 0.5, cy + r * 0.55); ctx.lineTo(cx + r * 0.75 - (i + 1) * r * 0.5, cy + r * 0.8); } ctx.closePath(); P(); eyes(0, -s * 0.1, 0.1); break; // ghost
    case 10: ctx.arc(cx, cy, r, Math.PI, 0); ctx.closePath(); P(); block(ctx, cx - r * 0.35, cy, r * 0.7, r * 0.8, '#f3e6c8', r * 0.2); ctx.fillStyle = '#fff'; for (const [a, b] of [[-0.5, -0.5], [0.3, -0.7], [0.55, -0.25]]) { ctx.beginPath(); ctx.arc(cx + a * r, cy + b * r, r * 0.14, 0, 6.2832); ctx.fill(); } break; // mushroom
    case 11: ctx.arc(cx - r * 0.35, cy + r * 0.1, r * 0.62, 0, 6.2832); ctx.arc(cx + r * 0.35, cy + r * 0.1, r * 0.62, 0, 6.2832); P(); ctx.fillStyle = '#3fd65a'; ctx.beginPath(); ctx.ellipse(cx + r * 0.25, cy - r * 0.7, r * 0.3, r * 0.14, -0.5, 0, 6.2832); ctx.fill(); eyes(0, 0); break; // apple
    case 12: ctx.moveTo(cx + r * 0.2, cy - r); ctx.lineTo(cx - r * 0.6, cy + r * 0.1); ctx.lineTo(cx, cy + r * 0.1); ctx.lineTo(cx - r * 0.2, cy + r); ctx.lineTo(cx + r * 0.6, cy - r * 0.2); ctx.lineTo(cx, cy - r * 0.2); ctx.closePath(); P(); break; // bolt
    case 13: ctx.moveTo(cx - r, cy + r * 0.6); ctx.lineTo(cx - r, cy - r * 0.5); ctx.lineTo(cx - r * 0.5, cy); ctx.lineTo(cx, cy - r * 0.8); ctx.lineTo(cx + r * 0.5, cy); ctx.lineTo(cx + r, cy - r * 0.5); ctx.lineTo(cx + r, cy + r * 0.6); ctx.closePath(); P(); ctx.fillStyle = '#ff4f6a'; ctx.fillRect(cx - s * 0.04, cy + r * 0.1, s * 0.08, s * 0.08); break; // crown
    case 14: ctx.arc(cx - r * 0.45, cy, r * 0.45, 0, 6.2832); ctx.moveTo(cx, cy); P(); ctx.beginPath(); ctx.rect(cx - r * 0.05, cy - r * 0.12, r * 1.05, r * 0.24); ctx.rect(cx + r * 0.6, cy + r * 0.1, r * 0.18, r * 0.35); ctx.rect(cx + r * 0.25, cy + r * 0.1, r * 0.18, r * 0.25); P(); ctx.fillStyle = '#1d2340'; ctx.beginPath(); ctx.arc(cx - r * 0.45, cy, r * 0.16, 0, 6.2832); ctx.fill(); break; // key
    case 15: for (let i = 0; i < 5; i++) { const a = i * Math.PI * 0.4 - Math.PI / 2; ctx.moveTo(cx + Math.cos(a) * r * 0.55 + r * 0.42, cy + Math.sin(a) * r * 0.55); ctx.arc(cx + Math.cos(a) * r * 0.55, cy + Math.sin(a) * r * 0.55, r * 0.42, 0, 6.2832); } P(); ctx.fillStyle = '#ffd23f'; ctx.beginPath(); ctx.arc(cx, cy, r * 0.35, 0, 6.2832); ctx.fill(); break; // flower
    case 16: ctx.moveTo(cx, cy - r); ctx.quadraticCurveTo(cx + r * 0.6, cy - r * 0.3, cx + r * 0.4, cy + r * 0.5); ctx.lineTo(cx - r * 0.4, cy + r * 0.5); ctx.quadraticCurveTo(cx - r * 0.6, cy - r * 0.3, cx, cy - r); P(); ctx.fillStyle = '#ffd23f'; ctx.beginPath(); ctx.moveTo(cx - r * 0.25, cy + r * 0.5); ctx.lineTo(cx, cy + r * 1.05); ctx.lineTo(cx + r * 0.25, cy + r * 0.5); ctx.fill(); ctx.fillStyle = '#cfe8ff'; ctx.beginPath(); ctx.arc(cx, cy - r * 0.2, r * 0.2, 0, 6.2832); ctx.fill(); break; // rocket
    default: ctx.moveTo(cx, cy - r); ctx.quadraticCurveTo(cx + r * 0.9, cy + r * 0.1, cx + r * 0.6, cy + r * 0.55); ctx.arc(cx, cy + r * 0.35, r * 0.65, 0.3, Math.PI - 0.3); ctx.quadraticCurveTo(cx - r * 0.9, cy + r * 0.1, cx, cy - r); P(); eyes(0, s * 0.04); break; // drop
  }
  ctx.restore();
}
let peeks = 1, peekT = 0, kbN = 0, size = 1, phase = 'pick', tiles = [], open = [], lockT = 0, moves = 0, time = 0, score = 0, combo = 0, found = 0, L = null, cursor = 0, endT = 0;
function setup() { const S = SIZES[size], n = S.c * S.r / 2; const ids = shuffle([...Array(18).keys()]).slice(0, n); tiles = shuffle(ids.concat(ids)).map(k => ({ k, up: false, gone: false, f: 0, pop: 0 })); open = []; moves = 0; time = 0; score = 0; combo = 0; found = 0; lockT = 0; endT = 0; phase = 'play'; cursor = 0; peeks = 1; peekT = 0; }
function peek() { if (phase !== 'play' || peeks <= 0 || peekT > 0) return; peeks--; peekT = 1.2; G_.fx.sfx('power'); G_.fx.flash('#b05cff', 0.18); }
function lay(G) { const S = SIZES[size], top = G.top + 50, portrait = G.H > G.W, cols = portrait ? S.c : S.r, rows = portrait ? S.r : S.c, gap = 8, cell = Math.min((G.W - 24 - gap * (cols - 1)) / cols, (G.H - top - 70 - gap * (rows - 1)) / rows, 120); const w = cols * cell + gap * (cols - 1); return (L = { cols, rows, cell, gap, x0: (G.W - w) / 2, y0: top + 8 }); }
const tXY = i => [L.x0 + (i % L.cols) * (L.cell + L.gap), L.y0 + Math.floor(i / L.cols) * (L.cell + L.gap)];
function flip(i) {
  if (phase !== 'play' || i < 0 || i >= tiles.length) return; const t = tiles[i]; if (t.up || t.gone) return;
  if (open.length === 2) { if (lockT > 0) { for (const j of open) tiles[j].up = false; open = []; lockT = 0; } else return; }
  t.up = true; open.push(i); G_.fx.sfx('tap');
  if (open.length === 2) { moves++; const [a, b] = open;
    if (tiles[a].k === tiles[b].k) { combo++; const pts = 100 * combo, cb = combo; score += pts; found++; G_.fx.sfx(combo > 1 ? 'combo' : 'coin'); G_.fx.buzz(20); if (combo > 1) G_.fx.combo(combo); if (combo === 3) { peeks++; G_.fx.toast('Combo x3 — extra Peek!'); } setTimeout(() => { for (const j of [a, b]) { tiles[j].gone = true; tiles[j].pop = 1; if (L) { const [x, y] = tXY(j); burst(x + L.cell / 2, y + L.cell / 2, ICOL[tiles[j].k], 14, 160); } } if (L) { const [x, y] = tXY(b); floatText('+' + pts + (cb > 1 ? '  x' + cb : ''), x + L.cell / 2, y, '#ffd23f', 22); } }, 260); open = [];
      if (found === tiles.length / 2) { phase = 'done'; setTimeout(() => { const n = tiles.length / 2, bonus = Math.max(0, Math.round((n * 6 - time) * 10)); score += bonus; floatText('Time bonus +' + bonus, G_.W / 2, G_.H / 2, '#3fd65a', 28); G_.setScore(score); setTimeout(() => G_.over(score, `All ${n} pairs in ${moves} moves!`), 1300); }, 500); } }
    else { combo = 0; lockT = 0.9; G_.fx.sfx('hurt'); G_.fx.shake(0.3); } }
}
game2d({
  id: 'flippairs', title: 'Flip Pairs',
  howto: 'Flip two tiles at a time and find every matching pair. Matches in a row multiply your points, and finishing fast adds a time bonus! Use PEEK (P) to glimpse every tile for a moment — a x3 combo earns another.',
  keys: '[Arrows] / [WASD] move · [Space] / [Enter] flip · [P] peek · board pick: [←] [→] + [Space]',
  init(G) {
    G_ = G;
    G.onTap((x, y) => { const id = btnHit(x, y); if (id === 'peek') return peek(); if (phase === 'pick') { if (id && id.startsWith('sz')) { size = +id[2]; setup(); } return; } if (!L) return; for (let i = 0; i < tiles.length; i++) { const [tx, ty] = tXY(i); if (x >= tx && x <= tx + L.cell && y >= ty && y <= ty + L.cell) { cursor = i; flip(i); return; } } });
    G.onPress(k => { kbN++; if (phase === 'pick') { if (k === 'left') size = (size + 2) % 3; if (k === 'right') size = (size + 1) % 3; if (k === 'act') setup(); return; } if (!L) return; let c = cursor % L.cols, r = Math.floor(cursor / L.cols); if (k === 'left') c--; if (k === 'right') c++; if (k === 'up') r--; if (k === 'down') r++; c = Math.max(0, Math.min(L.cols - 1, c)); r = Math.max(0, Math.min(L.rows - 1, r)); cursor = r * L.cols + c; if (k === 'act') flip(cursor); });
  },
  start(G) { phase = 'pick'; tiles = []; FX.parts.length = 0; G.setScore(0); },
  update(G, dt) {
    fxUpdate(dt);
    if (phase === 'play') { time += dt; G.setScore(score, score + ' · ' + Math.floor(time) + 's'); }
    if (peekT > 0) peekT -= dt;
    if (lockT > 0) { lockT -= dt; if (lockT <= 0) { for (const j of open) tiles[j].up = false; open = []; lockT = 0; } }
    for (const t of tiles) { t.f += ((t.up || t.gone ? 1 : 0) - t.f) * Math.min(1, dt * 14); if (t.pop > 0) t.pop = Math.max(0, t.pop - dt * 2.5); }
    window.__dbg = { phase, moves, found, score, n: tiles.length, cursor, kb: kbN, up: tiles.filter(t => t.up).length };
  },
  draw(G, ctx, t) {
    backdrop(G, ctx, t, '#241748', '#090616', ['#ffd23f', '#21d4c4', '#ff4f9a', '#b05cff']);
    btnReset(); if (G.state !== 'play' && !tiles.length) return;
    if (phase === 'pick') {
      text(ctx, 'Pick a board', G.W / 2, G.H * 0.26, 24, '#fff', 'center', 900);
      const bw = Math.min(240, G.W - 60); SIZES.forEach((S, i) => button(ctx, 'sz' + i, (G.W - bw) / 2, G.H * 0.33 + i * 70, bw, 56, `${S.n} · ${S.c * S.r / 2} pairs`, i === size ? ['#3fd65a', '#3d7bff', '#ff7a1a'][i] : '#3a4270', true, 18));
      for (let k = 0; k < 5; k++) { const s = 52, x = G.W / 2 + (k - 2) * 62 - s / 2, y = G.H * 0.33 + 230 + Math.sin(t * 2 + k) * 6; block(ctx, x, y, s, s, '#e9ecff', 10); icon(ctx, (k * 4 + Math.floor(t / 2)) % 18, x, y, s); }
      return;
    }
    lay(G); const { cell } = L;
    tiles.forEach((tl, i) => {
      let [x, y] = tXY(i); if (tl.gone && tl.pop <= 0) { ctx.fillStyle = 'rgba(255,255,255,.04)'; rr(ctx, x, y, cell, cell, cell * 0.16); ctx.fill(); return; }
      const sc = tl.gone ? 1 + (1 - tl.pop) * 0.3 : 1, alpha = tl.gone ? tl.pop : 1, sx = Math.abs(Math.cos(tl.f * Math.PI)), face = tl.f > 0.5 || peekT > 0;
      if (!tl.gone && !tl.up) y += Math.sin(t * 2 + i * 0.7) * 1.5;
      ctx.save(); ctx.globalAlpha = alpha; ctx.translate(x + cell / 2, y + cell / 2); ctx.scale(Math.max(0.04, sx) * sc, sc); ctx.translate(-cell / 2, -cell / 2);
      if (face) { block(ctx, 0, 0, cell, cell, '#f4f1ff', cell * 0.16); icon(ctx, tl.k, cell * 0.06, cell * 0.02, cell * 0.88); }
      else { block(ctx, 0, 0, cell, cell, '#5b3fd6', cell * 0.16); ctx.fillStyle = 'rgba(255,255,255,.14)'; for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) if ((a + b) % 2 === 0) rr(ctx, cell * (0.2 + a * 0.22), cell * (0.18 + b * 0.22), cell * 0.16, cell * 0.16, 3), ctx.fill(); text(ctx, '?', cell / 2, cell * 0.46, cell * 0.36, 'rgba(255,255,255,.55)', 'center', 900); }
      ctx.restore();
      if (!('ontouchstart' in window) && i === cursor && phase === 'play') { ctx.save(); ctx.shadowColor = '#21d4c4'; ctx.shadowBlur = 10 + 6 * Math.sin(t * 6); ctx.strokeStyle = '#21d4c4'; ctx.lineWidth = 3; rr(ctx, x - 2, y - 2, cell + 4, cell + 4, cell * 0.18); ctx.stroke(); ctx.restore(); }
    });
    text(ctx, `${SIZES[size].n} · ${found}/${tiles.length / 2} pairs · ${moves} moves${combo > 1 ? ' · combo x' + combo : ''}`, G.W / 2, G.top + 26, 14, '#cfd6ff', 'center', 800);
    { const bw = 130, by = G.H - 54; button(ctx, 'peek', (G.W - bw) / 2, by, bw, 40, peekT > 0 ? 'Peeking…' : `Peek (${peeks})`, peeks > 0 ? '#b05cff' : '#3a4270', peeks > 0, 15); }
    fxDraw(ctx);
  },
  onKey(G, e) { if (e.code === 'KeyP' || e.code === 'KeyH') peek(); if (phase === 'pick' && /^Digit[123]$/.test(e.code)) { size = +e.code.slice(-1) - 1; setup(); } },
});
window.__t = { solve() { // flips pairs in order (test helper)
  const seen = {}; tiles.forEach((t, i) => { if (!t.gone) (seen[t.k] = seen[t.k] || []).push(i); }); return Object.values(seen); }, flip, st: () => window.__dbg };
