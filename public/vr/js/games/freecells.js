// Free Cells — numbered patience deals: use four free cells to sort every card onto the foundations, Ace to King by suit.
import { game2d, block, rr, text, shade, PAL } from '../vr2d.js?v=1';
// ---- b10 local kit (inlined per game file): backdrop, particles, canvas buttons, cards, turn-based duel glue ----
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
const winsKey = id => 'voxelrush_b10wins_' + id;
const getWins = id => +(localStorage.getItem(winsKey(id)) || 0);
const addWin = id => { const n = getWins(id) + 1; localStorage.setItem(winsKey(id), n); return n; };
// seeded rng
function rngOf(seed) { let a = seed >>> 0 || 1; return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

const SU = ['c', 'd', 'h', 's'];
let S = null, lay = null, drag = null, sel = 8, disp = {}, endArm = 0, autoT = 0;
const UNSOLVABLE = new Set([11982]);
function dealNo(n) { // classic numbered deal generator (LCG), deals 1..32000
  let seed = n; const rnd = () => { seed = (seed * 214013 + 2531011) % 2147483648; return Math.floor(seed / 65536); };
  const deck = Array.from({ length: 52 }, (_, i) => i), cols = Array.from({ length: 8 }, () => []);
  for (let k = 0, i = 52; i > 0; i--, k++) { const j = rnd() % i; const c = deck[j]; deck[j] = deck[i - 1]; cols[k % 8].push({ id: c, r: (c >> 2) + 1, s: SU[c & 3] }); }
  return cols;
}
function newDeal(n) { S = { no: n, cols: dealNo(n), cells: [null, null, null, null], fnd: { c: 0, d: 0, h: 0, s: 0 }, moves: 0, hist: [], won: false }; disp = {}; G_.setScore(0, '0 moves'); window.__dbg = dbg(); autoT = 0.4; }
const dbg = () => ({ no: S.no, moves: S.moves, fnd: Object.values(S.fnd).reduce((a, b) => a + b, 0), cols: S.cols.map(c => c.length).join(',') });
const red = s => s === 'h' || s === 'd';
function save() { S.hist.push(JSON.stringify({ cols: S.cols, cells: S.cells, fnd: S.fnd, moves: S.moves })); if (S.hist.length > 400) S.hist.shift(); }
function undo() { if (!S || !S.hist.length || S.won) return; const o = JSON.parse(S.hist.pop()); Object.assign(S, o); setHud(); window.__dbg = dbg(); }
const setHud = () => G_.setScore(S.moves, S.moves + ' moves');
const freeCells = () => S.cells.filter(c => !c).length;
const emptyCols = ex => S.cols.filter((c, i) => !c.length && i !== ex).length;
const maxRun = toEmpty => (freeCells() + 1) * 2 ** Math.max(0, emptyCols() - (toEmpty ? 1 : 0));
function seqOk(col, i) { for (let k = i; k < col.length - 1; k++) { const a = col[k], b = col[k + 1]; if (a.r !== b.r + 1 || red(a.s) === red(b.s)) return false; } return true; }
const fits = (card, col) => !col.length || (col[col.length - 1].r === card.r + 1 && red(col[col.length - 1].s) !== red(card.s));
// src: {t:'col',c,i} | {t:'cell',c}; dst: {t:'col',c} | {t:'cell',c} | {t:'fnd'}
function cardsOf(src) { return src.t === 'cell' ? (S.cells[src.c] ? [S.cells[src.c]] : []) : S.cols[src.c].slice(src.i); }
function legal(src, dst) {
  const cs = cardsOf(src); if (!cs.length) return false;
  if (src.t === 'col' && !seqOk(S.cols[src.c], src.i)) return false;
  if (dst.t === 'fnd') return cs.length === 1 && S.fnd[cs[0].s] === cs[0].r - 1;
  if (dst.t === 'cell') return cs.length === 1 && !S.cells[dst.c];
  if (src.t === 'col' && src.c === dst.c) return false;
  const col = S.cols[dst.c]; if (!fits(cs[0], col)) return false;
  return cs.length <= maxRun(!col.length);
}
function doMove(src, dst, auto) {
  if (!legal(src, dst)) return false;
  if (!auto) save();
  const cs = src.t === 'cell' ? [S.cells[src.c]] : S.cols[src.c].splice(src.i); if (src.t === 'cell') S.cells[src.c] = null;
  if (dst.t === 'fnd') { S.fnd[cs[0].s]++; const p = fndXY(cs[0].s); burst(p.x + lay.cw / 2, p.y + lay.ch / 2, red(cs[0].s) ? '#ff4f6a' : '#ffd23f', 8, 90); }
  else if (dst.t === 'cell') S.cells[dst.c] = cs[0]; else S.cols[dst.c].push(...cs);
  if (dst.t === 'fnd') { fstreak++; G_.fx.sfx(fstreak > 2 ? 'combo' : 'coin'); if (fstreak > 1) G_.fx.combo(fstreak); } else { if (!auto) fstreak = 0; G_.fx.sfx(dst.t === 'cell' ? 'select' : 'tap'); }
  hintMv = null; if (!auto) S.moves++; setHud(); autoT = 0.18; window.__dbg = dbg();
  if (Object.values(S.fnd).every(v => v === 13) && !S.won) { S.won = true; G_.fx.sfx('win'); G_.fx.flash('#ffd23f', 0.3); G_.fx.shake(0.5); const m = S.moves; for (let k = 0; k < 10; k++) setTimeout(() => burst(Math.random() * G_.W, G_.H * 0.35, ['#ffd23f', '#ff4f6a', '#21d4c4'][k % 3], 30, 260), k * 110); setTimeout(() => G_.over(m, `Deal #${S.no} solved!`), 1600); }
  return true;
}
// safe auto-play to foundations
function autoStep() {
  const safe = card => { const opp = red(card.s) ? ['c', 's'] : ['d', 'h']; return card.r <= 2 || (S.fnd[opp[0]] >= card.r - 1 && S.fnd[opp[1]] >= card.r - 1); };
  for (let c = 0; c < 4; c++) { const k = S.cells[c]; if (k && S.fnd[k.s] === k.r - 1 && safe(k)) return doMove({ t: 'cell', c }, { t: 'fnd' }, true); }
  for (let c = 0; c < 8; c++) { const col = S.cols[c]; if (!col.length) continue; const k = col[col.length - 1]; if (S.fnd[k.s] === k.r - 1 && safe(k)) return doMove({ t: 'col', c, i: col.length - 1 }, { t: 'fnd' }, true); }
  return false;
}
function smart(src) {
  const cs = cardsOf(src); if (!cs.length) return false;
  if (doMove(src, { t: 'fnd' })) return true;
  let best = null, bv = -1;
  for (let c = 0; c < 8; c++) { const d = { t: 'col', c }; if (!legal(src, d)) continue; const v = S.cols[c].length ? 3 + (S.cols[c].length > 0 ? 1 : 0) : 1; if (v > bv) { bv = v; best = d; } }
  if (best && (bv > 1 || src.t === 'cell' || cs.length > 1)) return doMove(src, best);
  if (cs.length === 1 && src.t === 'col') { const f = S.cells.indexOf(null); if (f >= 0) return doMove(src, { t: 'cell', c: f }); }
  if (best) return doMove(src, best);
  // try a shorter tail of the run
  if (src.t === 'col' && cs.length > 1) return smart({ t: 'col', c: src.c, i: src.i + 1 });
  FX.shake = 0.05; G_.fx.sfx('step'); return false;
}
// ---------- keyboard pick-up / drop + hints ----------
let held = -1, fstreak = 0, hintMv = null, hintT = 0, kbs = { press: 0, moves: 0 };
const topOf = c => { const col = S.cols[c]; let i = col.length - 1; if (i < 0) return -1; while (i > 0 && seqOk(col, i - 1)) i--; return i; };
function srcAt(k) { if (k >= 8 && k < 12) return S.cells[k - 8] ? { t: 'cell', c: k - 8 } : null; if (k < 8) { const i = topOf(k); return i < 0 ? null : { t: 'col', c: k, i }; } return null; }
function dstAt(k) { return k === 12 ? { t: 'fnd' } : k >= 8 ? { t: 'cell', c: k - 8 } : { t: 'col', c: k }; }
function tryDrop(src, dst) { // longest legal tail first
  if (src.t === 'col') { const col = S.cols[src.c]; for (let i = src.i; i < col.length; i++) if (legal({ t: 'col', c: src.c, i }, dst)) return doMove({ t: 'col', c: src.c, i }, dst); return false; }
  return doMove(src, dst);
}
function kbAct() {
  if (held < 0) { const s0 = srcAt(sel); if (s0) { held = sel; G_.fx.sfx('select'); } else G_.fx.sfx('step'); return; }
  const src = srcAt(held), h = held; held = -1; if (!src) return;
  let ok; if (h === sel) ok = smart(src); else { let d = dstAt(sel); if (d.t === 'cell' && S.cells[d.c]) { const f = S.cells.indexOf(null); if (f >= 0) d = { t: 'cell', c: f }; } ok = tryDrop(src, d); }
  if (ok) kbs.moves++; else { FX.shake = 0.05; G_.fx.sfx('step'); }
}
function findHint() {
  const srcs = []; for (let c = 0; c < 4; c++) if (S.cells[c]) srcs.push({ t: 'cell', c }); for (let c = 0; c < 8; c++) { const col = S.cols[c]; for (let i = topOf(c); i >= 0 && i < col.length; i++) srcs.push({ t: 'col', c, i }); }
  for (const a of srcs) if (legal(a, { t: 'fnd' })) return { a, d: { t: 'fnd' } };
  for (const a of srcs) for (let c = 0; c < 8; c++) { if (!S.cols[c].length) continue; if (a.t === 'col' && (a.i > 0 && a.i === topOf(a.c) && false)) continue; if (legal(a, { t: 'col', c })) { if (a.t === 'col' && a.i > 0 && fits(S.cols[a.c][a.i], [S.cols[a.c][a.i - 1]])) continue; return { a, d: { t: 'col', c } }; } }
  for (const a of srcs) for (let c = 0; c < 8; c++) if (!S.cols[c].length && legal(a, { t: 'col', c }) && !(a.t === 'col' && a.i === 0)) return { a, d: { t: 'col', c } };
  const f = S.cells.indexOf(null); if (f >= 0) for (let c = 0; c < 8; c++) { const col = S.cols[c]; if (col.length) return { a: { t: 'col', c, i: col.length - 1 }, d: { t: 'cell', c: f } }; }
  return null;
}
function showHint() { if (!S || S.won) return; const h = findHint(); if (!h) { G_.fx.toast('No moves — try Undo'); return; } hintMv = h; hintT = 2.5; held = -1; sel = h.a.t === 'cell' ? h.a.c + 8 : h.a.c; G_.fx.sfx('power'); }
function spotXY(a) { if (a.t === 'fnd') return fndXY(SU[0]); if (a.t === 'cell') return cellXY(a.c); const ys = offsets(a.c), i = a.i == null ? S.cols[a.c].length - 1 : a.i; return { x: colX(a.c), y: i >= 0 ? ys[i] : lay.top }; }
function ring(ctx, x, y, w, h, c, blur) { ctx.save(); ctx.shadowColor = c; ctx.shadowBlur = blur; ctx.strokeStyle = c; ctx.lineWidth = 3; rr(ctx, x - 3, y - 3, w + 6, h + 6, 10); ctx.stroke(); ctx.restore(); }
// ---------- layout ----------
function layout(G) {
  const W = Math.min(G.W - 8, 820), gap = Math.max(4, W * 0.012), cw = (W - gap * 9) / 8, x0 = (G.W - W) / 2 + gap;
  const ch = Math.min(cw * 1.42, (G.H - G.top - 140) / 4.2), topRow = G.top + 60, top = topRow + ch + 16;
  return (lay = { W, gap, cw, ch, x0, topRow, top, bottom: G.H - 30 });
}
const colX = c => lay.x0 + c * (lay.cw + lay.gap);
const cellXY = c => ({ x: colX(c), y: lay.topRow });
const fndXY = s => ({ x: colX(4 + SU.indexOf(s)), y: lay.topRow });
function offsets(c) { const col = S.cols[c], L = lay, avail = L.bottom - L.top - L.ch; let o = Math.min(L.ch * 0.42, 32); if ((col.length - 1) * o > avail && col.length > 1) o = avail / (col.length - 1); return col.map((_, i) => L.top + i * o); }
function hit(x, y) {
  const L = lay;
  if (y >= L.topRow && y <= L.topRow + L.ch) { for (let c = 0; c < 8; c++) if (x >= colX(c) && x <= colX(c) + L.cw) return c < 4 ? { t: 'cell', c } : { t: 'fnd', s: SU[c - 4] }; return null; }
  for (let c = 0; c < 8; c++) { const cx = colX(c); if (x < cx - L.gap / 2 || x > cx + L.cw + L.gap / 2) continue; const ys = offsets(c); for (let i = S.cols[c].length - 1; i >= 0; i--) if (y >= ys[i] && y <= ys[i] + L.ch) return { t: 'col', c, i }; return { t: 'col', c, i: -1 }; }
  return null;
}
function dropAt(x, y) { const L = lay; if (y < L.top - 6) { for (let c = 0; c < 8; c++) if (x >= colX(c) - L.gap && x <= colX(c) + L.cw + L.gap) return c < 4 ? { t: 'cell', c } : { t: 'fnd' }; return null; } let to = -1, bd = 1e9; for (let c = 0; c < 8; c++) { const d = Math.abs(colX(c) + L.cw / 2 - x); if (d < bd) { bd = d; to = c; } } return { t: 'col', c: to }; }
let chooser = true, kbUsed = 0;
function pick(n) { chooser = false; newDeal(n); }
const randomNo = () => { let n; do n = 1 + Math.floor(Math.random() * 32000); while (UNSOLVABLE.has(n)); return n; };
game2d({
  id: 'freecells', title: 'Free Cells', lowerBetter: true, fmt: v => v + ' moves',
  howto: 'Move cards onto the next higher card of the other colour, park single cards in the 4 free cells, and build each suit Ace→King on the right. Tap a card to send it to the best spot or drag it. Every deal is numbered — fewest moves wins. Stuck? Hint shows a useful move.',
  keys: '[Arrows] / [WASD] cursor · [Space] pick up / drop · [E] quick move · [H] hint · [Z] / [U] undo · menu: [Space] random deal, [N] pick number',
  init(G) {
    G_ = G;
    G.onDown((x, y) => { if (!S || chooser || S.won || btnHit(x, y)) return; const h = hit(x, y); if (!h || h.t === 'fnd') return; if (h.t === 'col' && (h.i < 0 || !seqOk(S.cols[h.c], h.i))) return; if (h.t === 'cell' && !S.cells[h.c]) return;
      const p = h.t === 'cell' ? cellXY(h.c) : { x: colX(h.c), y: offsets(h.c)[h.i] }; drag = { src: h, dx: x - p.x, dy: y - p.y, x, y, sx: x, sy: y, moved: false }; });
    G.onMove((x, y) => { if (drag) { drag.x = x; drag.y = y; if (Math.hypot(x - drag.sx, y - drag.sy) > 8) drag.moved = true; } });
    G.onUp((x, y) => { if (!drag) return; const d = drag; drag = null; if (!d.moved) return; const dst = dropAt(x - d.dx + lay.cw / 2, y - d.dy + lay.ch / 3); if (dst) { if (dst.t === 'cell' && S.cells[dst.c]) { const f = S.cells.indexOf(null); if (f >= 0) dst.c = f; } doMove(d.src, dst); } });
    G.onTap((x, y) => {
      if (!S) return; const b = btnHit(x, y); kbUsed = 0;
      if (chooser) { if (b === 'rand') pick(randomNo()); else if (b === 'num') { const v = prompt('Deal number (1–32000)?', String(randomNo())); const n = parseInt(v, 10); if (n >= 1 && n <= 32000) pick(n); } return; }
      if (b === 'undo') return undo(); if (b === 'hint') return showHint(); held = -1; if (b === 'new') { if (endArm > 0) { G.over(null, 'Deal #' + S.no + ' unfinished'); } else { endArm = 2; floatText('Tap again to give up this deal', G.W / 2, G.H * 0.5, '#ffd23f', 18); } return; }
      if (b === 'restart') { if (S.hist.length) { const h0 = S.hist[0]; S.hist = [h0]; undo(); S.moves = 0; setHud(); } return; }
      const h = hit(x, y); if (!h || h.t === 'fnd') return; sel = h.t === 'cell' ? h.c + 8 : h.c;
      if (h.t === 'cell') { if (S.cells[h.c]) smart(h); return; }
      if (h.i < 0) return; let i = h.i; if (!seqOk(S.cols[h.c], i)) return; smart({ t: 'col', c: h.c, i });
    });
  },
  onKey(G, e) {
    if (!S) return; const c = e.code;
    if (chooser) { if (e.repeat) return; if (c === 'Space' || c === 'Enter') { e.preventDefault(); pick(randomNo()); } else if (c === 'KeyN') { const n = parseInt(prompt('Deal number (1–32000)?', String(randomNo())), 10); if (n >= 1 && n <= 32000) pick(n); } return; }
    if (S.won) return; kbs.press++; kbUsed = 1;
    // row 0 = 4 cells + foundations (12), row 1 = 8 columns
    const top = sel >= 8;
    if (c === 'ArrowLeft' || c === 'KeyA') { sel = top ? (sel === 12 ? 11 : sel === 8 ? 12 : sel - 1) : (sel + 7) % 8; G.fx.sfx('step'); }
    else if (c === 'ArrowRight' || c === 'KeyD') { sel = top ? (sel === 12 ? 8 : sel === 11 ? 12 : sel + 1) : (sel + 1) % 8; G.fx.sfx('step'); }
    else if (c === 'ArrowUp' || c === 'KeyW') { if (!top) { sel = sel < 4 ? sel + 8 : 12; G.fx.sfx('step'); } }
    else if (c === 'ArrowDown' || c === 'KeyS') { if (top) { sel = sel === 12 ? 5 : sel - 8; G.fx.sfx('step'); } }
    else if (c === 'Space' || c === 'Enter') { e.preventDefault(); if (!e.repeat) kbAct(); }
    else if (c === 'KeyE' && !e.repeat) { const s0 = held >= 0 ? srcAt(held) : srcAt(sel); held = -1; if (s0 && smart(s0)) kbs.moves++; }
    else if (c === 'KeyH' && !e.repeat) showHint();
    else if ((c === 'KeyZ' || c === 'KeyU') && !e.repeat) { held = -1; undo(); }
  },
  start(G) { S = { cols: [], cells: [], hist: [] }; chooser = true; held = -1; hintMv = null; fstreak = 0; sel = 0; drag = null; FX.parts.length = 0; FX.pops.length = 0; G.setScore(0, '—');
    window.__t = { pick, st: () => S && S.cols.length ? dbg() : null, kbs: () => kbs, auto() { for (let c = 0; c < 8; c++) { const col = S.cols[c]; if (col.length && smart({ t: 'col', c, i: col.length - 1 })) return true; } return false; }, S: () => S }; },
  update(G, dt) { fxUpdate(dt); if (hintT > 0) { hintT -= dt; if (hintT <= 0) hintMv = null; } if (S && S.cols.length) window.__dbg = Object.assign(dbg(), { kbs, sel, held }); endArm = Math.max(0, endArm - dt); if (S && S.cols.length && !S.won && !drag) { autoT -= dt; if (autoT <= 0) { autoT = 0.12; autoStep(); } } },
  draw(G, ctx, t) {
    const g = ctx.createRadialGradient(G.W / 2, G.H * 0.4, 20, G.W / 2, G.H * 0.5, Math.max(G.W, G.H) * 0.8); g.addColorStop(0, '#24456e'); g.addColorStop(1, '#0a1428'); ctx.fillStyle = g; ctx.fillRect(0, 0, G.W, G.H);
    ctx.globalAlpha = 0.05; for (let i = 0; i < 18; i++) block(ctx, (i * 131) % G.W, (i * 197) % G.H, 30, 30, '#ffffff'); ctx.globalAlpha = 1;
    btnReset(); if (!S) return;
    const L = layout(G);
    if (chooser) {
      ctx.fillStyle = 'rgba(8,12,26,.82)'; rr(ctx, G.W / 2 - 150, G.H / 2 - 130, 300, 260, 20); ctx.fill();
      text(ctx, 'Pick a deal', G.W / 2, G.H / 2 - 92, 22, '#fff', 'center', 900);
      text(ctx, 'Deals are numbered 1–32000 — share one with a friend!', G.W / 2, G.H / 2 - 62, 12, PAL.muted, 'center', 700);
      button(ctx, 'rand', G.W / 2 - 120, G.H / 2 - 36, 240, 50, 'Random deal  [Space]', PAL.green, true, 17);
      button(ctx, 'num', G.W / 2 - 120, G.H / 2 + 26, 240, 50, 'Choose deal #  [N]', PAL.blue, true, 17);
      for (let k = 0; k < 4; k++) cardFace(ctx, G.W / 2 - 70 + k * 36, G.H / 2 + 92, 40, 56, 'A', SU[k], {});
      return;
    }
    ctx.save(); if (FX.shake) ctx.translate((Math.random() - 0.5) * 6, (Math.random() - 0.5) * 6);
    const bw = Math.min(100, (G.W - 44) / 4); [['undo', 'Undo', PAL.panel2], ['hint', 'Hint', '#1d7a6a'], ['restart', 'Restart', PAL.purple], ['new', 'Give up', '#5a2a3a']].forEach(([id, l, c], k) => button(ctx, id, G.W / 2 - (bw * 4 + 24) / 2 + k * (bw + 8), G.top + 8, bw, 38, l, c, true, 14));
    for (let c = 0; c < 4; c++) { const p = cellXY(c); ctx.fillStyle = 'rgba(0,0,0,.25)'; rr(ctx, p.x, p.y, L.cw, L.ch, L.cw * 0.12); ctx.fill(); ctx.strokeStyle = sel === c + 8 ? '#ffd23f' : 'rgba(255,255,255,.25)'; ctx.lineWidth = 1.5; rr(ctx, p.x, p.y, L.cw, L.ch, L.cw * 0.12); ctx.stroke(); text(ctx, 'FREE', p.x + L.cw / 2, p.y + L.ch / 2, Math.max(9, L.cw * 0.2), 'rgba(255,255,255,.25)', 'center', 900);
      const k = S.cells[c]; if (k && !(drag && drag.src.t === 'cell' && drag.src.c === c)) cardFace(ctx, p.x, p.y, L.cw, L.ch, RANKS[k.r - 1], k.s, { small: L.cw < 50 }); }
    for (const s of SU) { const p = fndXY(s); ctx.fillStyle = 'rgba(255,210,63,.08)'; rr(ctx, p.x, p.y, L.cw, L.ch, L.cw * 0.12); ctx.fill(); ctx.strokeStyle = 'rgba(255,210,63,.4)'; ctx.lineWidth = 1.5; rr(ctx, p.x, p.y, L.cw, L.ch, L.cw * 0.12); ctx.stroke(); ctx.globalAlpha = 0.3; suitIcon(ctx, s, p.x + L.cw / 2, p.y + L.ch / 2, L.cw * 0.22); ctx.globalAlpha = 1; if (S.fnd[s]) cardFace(ctx, p.x, p.y, L.cw, L.ch, RANKS[S.fnd[s] - 1], s, { small: L.cw < 50 }); }
    for (let c = 0; c < 8; c++) {
      const x = colX(c), col = S.cols[c], ys = offsets(c);
      ctx.strokeStyle = sel === c ? 'rgba(255,210,63,.8)' : 'rgba(255,255,255,.14)'; ctx.lineWidth = sel === c ? 2.5 : 1.5; rr(ctx, x, L.top, L.cw, L.ch, L.cw * 0.12); ctx.stroke();
      for (let i = 0; i < col.length; i++) { if (drag && drag.src.t === 'col' && drag.src.c === c && i >= drag.src.i) continue; const k = col[i], p = disp[k.id] || (disp[k.id] = { x: G.W / 2, y: -L.ch }); p.x += (x - p.x) * 0.3; p.y += (ys[i] - p.y) * 0.3; cardFace(ctx, p.x, p.y, L.cw, L.ch, RANKS[k.r - 1], k.s, { small: L.cw < 50 }); }
    }
    { const pu = 0.5 + 0.5 * Math.sin(t * 6);
      if (hintMv) { ctx.globalAlpha = Math.min(1, hintT); const a = spotXY(hintMv.a), d = hintMv.d.t === 'col' ? spotXY({ t: 'col', c: hintMv.d.c }) : spotXY(hintMv.d); ring(ctx, a.x, a.y, L.cw, L.ch, '#21d4c4', 14); ctx.setLineDash([6, 5]); ring(ctx, d.x, d.y, hintMv.d.t === 'fnd' ? L.cw * 4 + L.gap * 3 : L.cw, L.ch, '#21d4c4', 8); ctx.setLineDash([]); ctx.globalAlpha = 1; }
      if (held >= 0) { const sh = srcAt(held); if (sh) { const p = spotXY(sh), ys = sh.t === 'col' ? offsets(sh.c) : null, h = ys ? ys[ys.length - 1] + L.ch - p.y : L.ch; ring(ctx, p.x, p.y, L.cw, h, '#3fd65a', 16); } }
      if (kbUsed && !('ontouchstart' in window)) { const p = sel === 12 ? fndXY(SU[0]) : sel >= 8 ? cellXY(sel - 8) : spotXY({ t: 'col', c: sel }); ring(ctx, p.x, p.y, sel === 12 ? L.cw * 4 + L.gap * 3 : L.cw, L.ch, '#ffd23f', 8 + pu * 10); } }
    if (drag) { const cs = cardsOf(drag.src), o = drag.src.t === 'col' ? (offsets(drag.src.c)[1] - offsets(drag.src.c)[0] || L.ch * 0.36) : 0; cs.forEach((k, j) => { const x = drag.x - drag.dx, y = drag.y - drag.dy + j * (o || L.ch * 0.3); disp[k.id] = { x, y }; ctx.shadowColor = 'rgba(0,0,0,.5)'; ctx.shadowBlur = 14; cardFace(ctx, x, y, L.cw, L.ch, RANKS[k.r - 1], k.s, { small: L.cw < 50 }); ctx.shadowBlur = 0; }); }
    text(ctx, `Deal #${S.no} · ${S.moves} moves · can move ${maxRun(false)} at once`, G.W / 2, G.H - 14, 12, 'rgba(255,255,255,.7)', 'center', 800);
    fxDraw(ctx); ctx.restore();
  },
});
