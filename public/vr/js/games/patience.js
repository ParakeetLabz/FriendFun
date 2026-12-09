// Patience — klondike solitaire. Draw 1 or 3, tap or drag to move, undo, auto-finish. Score = time (lower is better).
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

const suitOf = id => SUITS[(id / 13) | 0], rankOf = id => id % 13, red = id => isRed(suitOf(id));
let S = null, mode = 0, phase = 'pick', undo = [], moves = 0, time = 0, L = null, drag = null, pos = {}, anim = {}, autoT = 0, won = false, hint = null, winT = 0;
const fmtT = s => { s = Math.round(s); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
function deal() {
  const d = shuffle([...Array(52).keys()]); S = { stock: [], waste: [], found: [[], [], [], []], tab: [[], [], [], [], [], [], []] };
  for (let c = 0; c < 7; c++) for (let r = 0; r <= c; r++) S.tab[c].push({ id: d.pop(), up: r === c });
  S.stock = d.map(id => ({ id, up: false })); undo = []; moves = 0; time = 0; won = false; anim = {}; winT = 0;
}
const snap = () => JSON.stringify(S);
function push() { undo.push(snap()); if (undo.length > 200) undo.shift(); }
function canFound(id, f) { const p = S.found[f]; return p.length ? (suitOf(p[p.length - 1].id) === suitOf(id) && rankOf(p[p.length - 1].id) === rankOf(id) - 1) : rankOf(id) === 0; }
function canTab(id, c) { const p = S.tab[c]; if (!p.length) return rankOf(id) === 12; const t = p[p.length - 1]; return t.up && red(t.id) !== red(id) && rankOf(t.id) === rankOf(id) + 1; }
// source: {k:'w'} | {k:'f', i} | {k:'t', i, at}
function cardsOf(src) { if (src.k === 'w') return S.waste.slice(-1); if (src.k === 'f') return S.found[src.i].slice(-1); return S.tab[src.i].slice(src.at); }
function removeFrom(src) { if (src.k === 'w') S.waste.pop(); else if (src.k === 'f') S.found[src.i].pop(); else { S.tab[src.i].splice(src.at); const p = S.tab[src.i]; if (p.length && !p[p.length - 1].up) { p[p.length - 1].up = true; flipFx(p[p.length - 1].id); } } }
function flipFx(id) { anim['flip' + id] = 0; }
function moveTo(src, dst) { // dst {k:'f',i}|{k:'t',i}
  const cs = cardsOf(src); if (!cs.length) return false; const first = cs[0];
  if (dst.k === 'f') { if (cs.length !== 1 || !canFound(first.id, dst.i)) return false; } else { if (src.k === 't' && src.i === dst.i) return false; if (!canTab(first.id, dst.i)) return false; }
  push(); for (const c of cs) anim[c.id] = { from: pos[c.id] ? pos[c.id].slice() : null, t: 0 };
  removeFrom(src); (dst.k === 'f' ? S.found[dst.i] : S.tab[dst.i]).push(...cs); moves++;
  if (dst.k === 'f' && L) { const [x, y] = fPos(dst.i); burst(x + L.cw / 2, y + L.ch / 2, red(first.id) ? '#ff4f6a' : '#cfd6ff', 8, 100); }
  if (G_) { if (dst.k === 'f') { fstreak++; G_.fx.sfx(fstreak > 2 ? 'combo' : 'coin'); if (fstreak > 1) G_.fx.combo(fstreak); if (L) { const [x, y] = fPos(dst.i); G_.fx.pop(fstreak > 2 ? 'x' + fstreak : '+1', x + L.cw / 2, y + L.ch, '#ffd23f'); } } else { fstreak = 0; G_.fx.sfx('tap'); } }
  checkWin(); return true;
}
// ---- keyboard cursor ----
let kc = { r: 1, i: 0, at: -1 }, sel = null, fstreak = 0, hintMv = null, hintT = 0, kbUsed = 0;
const TOPX = [0, 1, 3, 4, 5, 6];
function clampKc() { if (!S) return; if (kc.r === 0) { kc.i = Math.max(0, Math.min(5, kc.i)); return; } kc.i = Math.max(0, Math.min(6, kc.i)); const p = S.tab[kc.i]; if (!p.length) { kc.at = -1; return; } const fu = p.findIndex(c => c.up); if (kc.at < 0 || kc.at >= p.length) kc.at = p.length - 1; kc.at = Math.max(fu < 0 ? p.length - 1 : fu, Math.min(p.length - 1, kc.at)); }
function kcSrc() { if (kc.r === 0) return kc.i === 0 ? { k: 's' } : kc.i === 1 ? (S.waste.length ? { k: 'w' } : null) : (S.found[kc.i - 2].length ? { k: 'f', i: kc.i - 2 } : null); return kc.at >= 0 ? { k: 't', i: kc.i, at: kc.at } : null; }
function kcDst() { if (kc.r === 0) return kc.i >= 2 ? { k: 'f', i: kc.i - 2 } : null; return { k: 't', i: kc.i }; }
function sameSpot(a) { return a && ((a.k === 't' && kc.r === 1 && kc.i === a.i) || (a.k === 'w' && kc.r === 0 && kc.i === 1) || (a.k === 'f' && kc.r === 0 && kc.i - 2 === a.i)); }
function kcShake(src) { if (src) for (const c of cardsOf(src)) anim['shake' + c.id] = 0; G_.fx.sfx('step'); }
function kcAct() {
  if (!sel) { if (kc.r === 0 && kc.i === 0) { drawStock(); G_.fx.sfx('tap'); return; } const src = kcSrc(); if (src && cardsOf(src).length) { sel = src; G_.fx.sfx('select'); } else kcShake(null); return; }
  const src = sel; sel = null;
  if (sameSpot(src)) { if (!autoMove(src)) kcShake(src); }
  else { const d = kcDst(); if (!d || !moveTo(src, d)) kcShake(src); }
  clampKc();
}
function kcMove(k) {
  if (k === 'left' || k === 'right') { const d = k === 'left' ? -1 : 1; if (kc.r === 0) kc.i = (kc.i + d + 6) % 6; else { kc.i = (kc.i + d + 7) % 7; kc.at = -1; } }
  else if (k === 'up') { if (kc.r === 1) { const p = S.tab[kc.i], fu = p.findIndex(c => c.up); if (kc.at > fu && fu >= 0) kc.at--; else { kc.r = 0; kc.i = kc.i <= 1 ? kc.i : kc.i === 2 ? 1 : kc.i - 2; } } }
  else if (k === 'down') { if (kc.r === 0) { kc.r = 1; kc.i = TOPX[kc.i]; kc.at = -1; } else { const p = S.tab[kc.i]; if (kc.at < p.length - 1) kc.at++; } }
  clampKc(); G_.fx.sfx('step');
}
function findHint() {
  const srcs = []; if (S.waste.length) srcs.push({ k: 'w' });
  for (let c = 0; c < 7; c++) { const p = S.tab[c]; for (let i = 0; i < p.length; i++) if (p[i].up) srcs.push({ k: 't', i: c, at: i }); }
  for (const s2 of srcs) { const cs = cardsOf(s2); if (cs.length === 1) for (let f = 0; f < 4; f++) if (canFound(cs[0].id, f)) return { src: s2, dst: { k: 'f', i: f } }; }
  for (const s2 of srcs) { const cs = cardsOf(s2), first = cs[0]; for (let c = 0; c < 7; c++) { if (s2.k === 't' && s2.i === c) continue; if (!S.tab[c].length && (rankOf(first.id) !== 12 || (s2.k === 't' && s2.at === 0))) continue; if (s2.k === 't' && s2.at > 0 && S.tab[s2.i][s2.at - 1].up) continue; if (canTab(first.id, c)) return { src: s2, dst: { k: 't', i: c } }; } }
  return (S.stock.length || S.waste.length) ? { src: { k: 's' }, dst: null } : null;
}
function showHint() { if (!S || won) return; const h = findHint(); if (!h) { G_.fx.toast('No moves left — try Undo'); return; } hintMv = h; hintT = 2; G_.fx.sfx('power'); if (h.src.k === 't') { kc = { r: 1, i: h.src.i, at: h.src.at }; } else if (h.src.k === 'w') kc = { r: 0, i: 1, at: -1 }; else kc = { r: 0, i: 0, at: -1 }; sel = null; }
function doUndo() { if (undo.length && !won) { S = JSON.parse(undo.pop()); moves++; anim = {}; sel = null; clampKc(); G_.fx.sfx('step'); } }
function slotRect(src) { if (src.k === 's') return [...stockPos()]; if (src.k === 'w') { const n = Math.min(S.waste.length, mode ? 3 : 1), [wx, wy] = wastePos(); return [wx + Math.max(0, n - 1) * L.cw * 0.28, wy]; } if (src.k === 'f') return [...fPos(src.i)]; if (src.at == null || src.at < 0) return S.tab[src.i].length ? tabCardPos(src.i, S.tab[src.i].length - 1, G_) : [colX(src.i), L.ty]; return tabCardPos(src.i, src.at, G_); }
function kcRect() { if (kc.r === 0) return slotRect(kc.i === 0 ? { k: 's' } : kc.i === 1 ? { k: 'w' } : { k: 'f', i: kc.i - 2 }); return slotRect({ k: 't', i: kc.i, at: kc.at }); }
function autoMove(src) { // tap: foundation first, then best tableau
  const cs = cardsOf(src); if (!cs.length) return false;
  if (cs.length === 1) for (let f = 0; f < 4; f++) if (moveTo(src, { k: 'f', i: f })) return true;
  const order = [...Array(7).keys()].sort((a, b) => (S.tab[b].length ? 1 : 0) - (S.tab[a].length ? 1 : 0));
  for (const c of order) { if (!S.tab[c].length && src.k === 't' && src.at === 0) continue; if (moveTo(src, { k: 't', i: c })) return true; }
  return false;
}
function drawStock() {
  if (!S.stock.length) { if (!S.waste.length) return; push(); S.stock = S.waste.reverse().map(c => ({ id: c.id, up: false })); S.waste = []; moves++; return; }
  push(); const n = Math.min(mode ? 3 : 1, S.stock.length); for (let k = 0; k < n; k++) { const c = S.stock.pop(); c.up = true; anim[c.id] = { from: pos[c.id] ? pos[c.id].slice() : null, t: 0 }; S.waste.push(c); } moves++;
}
function checkWin() { if (S.found.every(f => f.length === 13) && !won) { won = true; winT = 0; for (let k = 0; k < 6; k++) setTimeout(() => burst(rand0(G_.W), G_.H * 0.4, ['#ffd23f', '#ff4f6a', '#21d4c4', '#3fd65a'][k % 4], 30, 260), k * 180); setTimeout(() => G_.over(Math.round(time), `Solved in ${moves} moves!`), 1600); } }
const rand0 = w => w * (0.15 + Math.random() * 0.7);
const canAuto = () => S && !won && !S.stock.length && !S.waste.length && S.tab.every(p => p.every(c => c.up)) && S.tab.some(p => p.length);
// ---- layout ----
function lay(G) {
  const gap = Math.max(4, Math.min(12, G.W * 0.012)), cw = Math.min(92, (G.W - 16 - gap * 6) / 7), ch = cw * 1.42, x0 = (G.W - (cw * 7 + gap * 6)) / 2, y0 = G.top + 46;
  return (L = { gap, cw, ch, x0, y0, ty: y0 + ch + gap * 2 + 8 });
}
const colX = c => L.x0 + c * (L.cw + L.gap);
const fPos = i => [colX(3 + i), L.y0], stockPos = () => [colX(0), L.y0], wastePos = () => [colX(1), L.y0];
function tabSteps(c, G) { const p = S.tab[c]; let dn = L.ch * (G.H > G.W * 1.3 ? 0.22 : 0.16), up = L.ch * (G.H > G.W * 1.3 ? 0.45 : 0.3); const avail = G.H - L.ty - L.ch - 16; let need = 0; for (let i = 0; i < p.length - 1; i++) need += p[i].up ? up : dn; if (need > avail && need > 0) { const k = avail / need; dn *= k; up *= k; } return [dn, up]; }
function tabCardPos(c, i, G) { const [dn, up] = tabSteps(c, G), p = S.tab[c]; let y = L.ty; for (let k = 0; k < i; k++) y += p[k].up ? up : dn; return [colX(c), y]; }
function hitTest(x, y, G) {
  const inR = (px, py) => x >= px && x <= px + L.cw && y >= py && y <= py + L.ch;
  if (inR(...stockPos())) return { k: 's' };
  if (S.waste.length) { const n = Math.min(S.waste.length, mode ? 3 : 1), [wx, wy] = wastePos(), off = (n - 1) * L.cw * 0.28; if (x >= wx + off && x <= wx + off + L.cw && y >= wy && y <= wy + L.ch) return { k: 'w' }; }
  for (let f = 0; f < 4; f++) if (inR(...fPos(f))) return { k: 'f', i: f };
  for (let c = 0; c < 7; c++) { const p = S.tab[c]; if (x < colX(c) || x > colX(c) + L.cw) continue; for (let i = p.length - 1; i >= 0; i--) { const [px, py] = tabCardPos(c, i, G); if (y >= py && y <= py + L.ch) return p[i].up ? { k: 't', i: c, at: i } : { k: 'td', i: c }; } if (!p.length && y >= L.ty && y <= L.ty + L.ch) return { k: 'te', i: c }; }
  return null;
}
function dropTarget(x, y, G) {
  for (let f = 0; f < 4; f++) { const [fx, fy] = fPos(f); if (x > fx - 10 && x < fx + L.cw + 10 && y > fy - 10 && y < fy + L.ch + 10) return { k: 'f', i: f }; }
  for (let c = 0; c < 7; c++) if (x > colX(c) - L.gap / 2 && x < colX(c) + L.cw + L.gap / 2 && y > L.ty - 20) return { k: 't', i: c };
  return null;
}
function drawCard(ctx, c, x, y, opt) { if (c.up) cardFace(ctx, x, y, L.cw, L.ch, RANKS[rankOf(c.id)], suitOf(c.id), opt); else cardBack(ctx, x, y, L.cw, L.ch, '#3d7bff'); }
function slot(ctx, x, y, label) { ctx.strokeStyle = 'rgba(255,255,255,.22)'; ctx.lineWidth = 2; ctx.setLineDash([5, 4]); rr(ctx, x + 1, y + 1, L.cw - 2, L.ch - 2, L.cw * 0.12); ctx.stroke(); ctx.setLineDash([]); ctx.fillStyle = 'rgba(0,0,0,.18)'; rr(ctx, x, y, L.cw, L.ch, L.cw * 0.12); ctx.fill(); if (label) label(x + L.cw / 2, y + L.ch / 2); }
let lastTap = 0;
game2d({
  id: 'patience', title: 'Patience', lowerBetter: true, fmt: fmtT,
  howto: 'Build each suit from Ace to King on the four foundations. Stack the columns down in alternating colours. Tap a card to auto-move it, or drag it. Stuck? Hint shows a legal move. Fastest solve wins!<br>Keys: arrows move the cursor, Space picks up / drops, E sends a card home, Q draws, U undo, H hint.',
  keys: '[Arrows] / [WASD] cursor · [Space] pick up / drop · [E] quick move · [Q] draw · [U] undo · [H] hint',
  init(G) {
    G_ = G;
    G.onDown((x, y) => {
      const id = btnHit(x, y); sel = null; kbUsed = 0;
      if (phase === 'pick') { if (id === 'd1' || id === 'd3') { mode = id === 'd3' ? 1 : 0; deal(); phase = 'play'; } return; }
      if (id === 'undo') { doUndo(); return; }
      if (id === 'hint') { showHint(); return; }
      if (id === 'auto') { autoT = 0.01; return; }
      if (id === 'quit') { if (hint === 'quit') G.over(null, 'Gave up'); else { hint = 'quit'; setTimeout(() => { if (hint === 'quit') hint = null; }, 2500); } return; }
      if (won || autoT) return; const h = hitTest(x, y, G); if (!h) return;
      if (h.k === 's') { drawStock(); return; }
      if (h.k === 'w' || h.k === 'f' || h.k === 't') { const cs = cardsOf(h); if (!cs.length) return; drag = { src: h, cs, sx: x, sy: y, x, y, moved: false, ox: x - (pos[cs[0].id] || [x, y])[0], oy: y - (pos[cs[0].id] || [x, y])[1] }; }
    });
    G.onMove((x, y, down) => { if (!drag || !down) return; drag.x = x; drag.y = y; if (Math.hypot(x - drag.sx, y - drag.sy) > 8) drag.moved = true; });
    G.onUp((x, y) => { if (!drag) return; const d = drag; drag = null; if (!d.moved) { if (!autoMove(d.src)) { for (const c of d.cs) anim['shake' + c.id] = 0; } return; } const t = dropTarget(x - d.ox + L.cw / 2, y - d.oy + L.ch * 0.3, G); if (t) moveTo(d.src, t); });
    G.onPress(k => { if (phase === 'pick') { if (k === 'left' || k === 'right' || k === 'up' || k === 'down') { mode = 1 - mode; G.fx.sfx('select'); } if (k === 'act') { deal(); phase = 'play'; kc = { r: 1, i: 0, at: -1 }; sel = null; clampKc(); } return; }
      if (won || autoT) return; kbUsed++;
      if (k === 'act') kcAct(); else if (k === 'left' || k === 'right' || k === 'up' || k === 'down') kcMove(k);
      else if (k === 'use') { if (canAuto()) { autoT = 0.01; return; } const src = sel || kcSrc(); sel = null; if (src && src.k !== 's') { if (!autoMove(src)) kcShake(src); } else if (src) drawStock(); clampKc(); }
      else if (k === 'alt') { drawStock(); G.fx.sfx('tap'); clampKc(); } });
  },
  onKey(G, e) { if (phase !== 'play' || e.repeat) return; if (e.code === 'KeyU' || e.code === 'KeyZ') doUndo(); if (e.code === 'KeyH') showHint(); },
  start(G) { phase = 'pick'; sel = null; hintMv = null; fstreak = 0; kc = { r: 1, i: 0, at: -1 }; S = null; drag = null; autoT = 0; hint = null; G.setScore(0, '0:00'); window.__dbg = { phase }; },
  update(G, dt) {
    fxUpdate(dt);
    if (phase === 'play' && !won) { time += dt; G.setScore(Math.round(time), fmtT(time) + ' · ' + moves + ' moves'); }
    for (const k in anim) { if (typeof anim[k] === 'number') { anim[k] += dt * 5; if (anim[k] > 1) delete anim[k]; } else { anim[k].t += dt * 6; if (anim[k].t > 1) delete anim[k]; } }
    if (autoT && S && !won) { autoT += dt; if (autoT > 0.09) { autoT = 0.01; let done = false;
      for (let c = 0; c < 7 && !done; c++) { const p = S.tab[c]; if (p.length) for (let f = 0; f < 4 && !done; f++) if (canFound(p[p.length - 1].id, f)) { moveTo({ k: 't', i: c, at: p.length - 1 }, { k: 'f', i: f }); done = true; } }
      if (!done) autoT = 0; } }
    if (won) winT += dt; if (hintT > 0) { hintT -= dt; if (hintT <= 0) hintMv = null; }
    if (S) window.__dbg = { phase, moves, found: S.found.map(f => f.length).join(','), stock: S.stock.length, waste: S.waste.length, won, kc: { ...kc }, sel: !!sel, kbUsed };
  },
  draw(G, ctx, t) {
    const g = ctx.createLinearGradient(0, 0, 0, G.H); g.addColorStop(0, '#0f5a3e'); g.addColorStop(1, '#06281c'); ctx.fillStyle = g; ctx.fillRect(0, 0, G.W, G.H);
    const rg = ctx.createRadialGradient(G.W / 2, G.H * 0.45, 20, G.W / 2, G.H * 0.45, Math.max(G.W, G.H) * 0.7); rg.addColorStop(0, 'rgba(255,255,255,.1)'); rg.addColorStop(1, 'rgba(0,0,0,.25)'); ctx.fillStyle = rg; ctx.fillRect(0, 0, G.W, G.H);
    for (let i = 0; i < 12; i++) { ctx.globalAlpha = 0.05; block(ctx, (i * 131 + t * 8) % (G.W + 40) - 20, (i * 89) % G.H, 18, 18, '#ffffff'); } ctx.globalAlpha = 1;
    btnReset(); lay(G);
    if (G.state !== 'play') return;
    if (phase === 'pick') {
      text(ctx, 'How many cards per draw?', G.W / 2, G.H * 0.3, 22, '#fff', 'center', 900);
      const bw = Math.min(170, (G.W - 50) / 2); button(ctx, 'd1', G.W / 2 - bw - 8, G.H * 0.38, bw, 70, 'Draw 1', mode === 0 ? '#3fd65a' : '#3a4270', true, 20); button(ctx, 'd3', G.W / 2 + 8, G.H * 0.38, bw, 70, 'Draw 3', mode === 1 ? '#ff7a1a' : '#3a4270', true, 20);
      text(ctx, 'Draw 1 is easier · Draw 3 is the classic challenge', G.W / 2, G.H * 0.38 + 100, 13, '#cfe8d8', 'center', 700);
      for (let k = 0; k < 5; k++) { ctx.save(); ctx.translate(G.W / 2 + (k - 2) * 40, G.H * 0.66); ctx.rotate((k - 2) * 0.18 + Math.sin(t * 1.5 + k) * 0.03); cardFace(ctx, -30, -42, 60, 85, ['A', 'K', 'Q', 'J', '10'][k], SUITS[k % 4]); ctx.restore(); }
      return;
    }
    const newPos = {};
    const place = (c, x, y) => { newPos[c.id] = [x, y]; const a = anim[c.id]; if (a && a.from) { const e = 1 - Math.pow(1 - a.t, 3); return [a.from[0] + (x - a.from[0]) * e, a.from[1] + (y - a.from[1]) * e]; } return [x, y]; };
    const dragIds = new Set(drag && drag.moved ? drag.cs.map(c => c.id) : []);
    const flying = [];
    // stock
    const [sx, sy] = stockPos(); slot(ctx, sx, sy, (x, y) => { ctx.strokeStyle = 'rgba(255,255,255,.4)'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(x, y, L.cw * 0.2, 0.5, 5.6); ctx.stroke(); });
    S.stock.forEach((c, i) => { if (i >= S.stock.length - 3) { const [x, y] = place(c, sx - (S.stock.length - 1 - i) * 1.5, sy - (S.stock.length - 1 - i) * 1.5); drawCard(ctx, c, x, y); } else newPos[c.id] = [sx, sy]; });
    if (S.stock.length) text(ctx, String(S.stock.length), sx + L.cw / 2, sy + L.ch + 10, 11, '#cfe8d8', 'center', 800);
    // waste
    const [wx, wy] = wastePos(), n = Math.min(S.waste.length, mode ? 3 : 1);
    S.waste.forEach((c, i) => { const k = i - (S.waste.length - n); const [x, y] = place(c, wx + Math.max(0, k) * L.cw * 0.28, wy); if (k >= -1 && !dragIds.has(c.id)) { if (anim[c.id]) flying.push([c, x, y]); else drawCard(ctx, c, x, y); } });
    // foundations
    for (let f = 0; f < 4; f++) { const [fx, fy] = fPos(f); slot(ctx, fx, fy, (x, y) => { ctx.globalAlpha = 0.35; suitIcon(ctx, SUITS[f], x, y, L.cw * 0.2); ctx.globalAlpha = 1; }); const p = S.found[f]; p.forEach((c, i) => { const [x, y] = place(c, fx, fy); if (i >= p.length - 2 && !dragIds.has(c.id)) { if (anim[c.id]) flying.push([c, x, y]); else drawCard(ctx, c, x, y); } }); }
    // tableau
    for (let c = 0; c < 7; c++) { const p = S.tab[c]; slot(ctx, colX(c), L.ty, (x, y) => text(ctx, 'K', x, y, L.cw * 0.3, 'rgba(255,255,255,.25)', 'center', 900));
      p.forEach((cd, i) => { let [x, y] = tabCardPos(c, i, G); [x, y] = place(cd, x, y); if (dragIds.has(cd.id)) return; if (anim['shake' + cd.id] != null) x += Math.sin(anim['shake' + cd.id] * 20) * 4 * (1 - anim['shake' + cd.id]);
        if (anim[cd.id]) flying.push([cd, x, y]); else if (anim['flip' + cd.id] != null) { const k = anim['flip' + cd.id]; ctx.save(); ctx.translate(x + L.cw / 2, y); ctx.scale(Math.max(0.05, Math.abs(Math.cos(k * Math.PI))), 1); ctx.translate(-L.cw / 2, 0); drawCard(ctx, k < 0.5 ? { id: cd.id, up: false } : cd, 0, 0); ctx.restore(); } else drawCard(ctx, cd, x, y); }); }
    for (const [c, x, y] of flying) drawCard(ctx, c, x, y);
    if (drag && drag.moved) { drag.cs.forEach((c, i) => { const x = drag.x - drag.ox, y = drag.y - drag.oy + i * L.ch * 0.3; ctx.shadowColor = 'rgba(0,0,0,.5)'; ctx.shadowBlur = 16; drawCard(ctx, c, x, y); ctx.shadowBlur = 0; }); const tg = dropTarget(drag.x - drag.ox + L.cw / 2, drag.y - drag.oy + L.ch * 0.3, G); if (tg) { const [tx, ty] = tg.k === 'f' ? fPos(tg.i) : [colX(tg.i), L.ty]; ctx.strokeStyle = 'rgba(255,210,63,.7)'; ctx.lineWidth = 3; rr(ctx, tx - 2, ty - 2, L.cw + 4, tg.k === 'f' ? L.ch + 4 : G.H - ty - 10, 10); ctx.stroke(); } }
    pos = newPos;
    // keyboard cursor, selection and hint highlights
    { const pu = 0.5 + 0.5 * Math.sin(t * 6);
      if (hintMv) { ctx.save(); ctx.globalAlpha = Math.min(1, hintT); ctx.shadowColor = '#21d4c4'; ctx.shadowBlur = 16; ctx.strokeStyle = '#21d4c4'; ctx.lineWidth = 3; const [hx, hy] = slotRect(hintMv.src); rr(ctx, hx - 3, hy - 3, L.cw + 6, L.ch + 6, 10); ctx.stroke(); if (hintMv.dst) { const [dx, dy] = slotRect(hintMv.dst.k === 'f' ? hintMv.dst : { k: 't', i: hintMv.dst.i }); ctx.setLineDash([6, 5]); rr(ctx, dx - 3, dy - 3, L.cw + 6, L.ch + 6, 10); ctx.stroke(); ctx.setLineDash([]); ctx.beginPath(); ctx.moveTo(hx + L.cw / 2, hy + L.ch / 2); ctx.lineTo(dx + L.cw / 2, dy + L.ch / 2); ctx.stroke(); } ctx.restore(); }
      if (sel) { const [sx2, sy2] = slotRect(sel); ctx.save(); ctx.shadowColor = '#3fd65a'; ctx.shadowBlur = 14; ctx.strokeStyle = '#3fd65a'; ctx.lineWidth = 3; rr(ctx, sx2 - 3, sy2 - 3, L.cw + 6, (sel.k === 't' ? Math.max(L.ch, tabCardPos(sel.i, S.tab[sel.i].length - 1, G)[1] + L.ch - sy2) : L.ch) + 6, 10); ctx.stroke(); ctx.restore(); }
      if (matchMedia('(hover:hover) and (pointer:fine)').matches && !won && kbUsed) { const [cx, cy] = kcRect(); ctx.save(); ctx.shadowColor = '#ffd23f'; ctx.shadowBlur = 8 + pu * 10; ctx.strokeStyle = '#ffd23f'; ctx.lineWidth = 3; rr(ctx, cx - 4, cy - 4, L.cw + 8, L.ch + 8, 11); ctx.stroke(); ctx.restore(); } }
    // buttons row (inside header row gap)
    const by = L.y0 - 40, bw = Math.min(86, (G.W - 40) / 3);
    button(ctx, 'undo', 12, by, bw, 30, 'Undo', '#3a4270', undo.length > 0 && !won, 13);
    if (canAuto() && !autoT) button(ctx, 'auto', G.W / 2 - bw / 2, by, bw, 30, 'Auto finish', '#3fd65a', true, 12);
    else button(ctx, 'hint', G.W / 2 - bw / 2, by, bw, 30, 'Hint (' + (mode ? 'Draw 3' : 'Draw 1') + ')', '#2a6a5a', !won, 12);
    button(ctx, 'quit', G.W - 12 - bw, by, bw, 30, hint === 'quit' ? 'Sure?' : 'Give up', hint === 'quit' ? '#e8344e' : '#3a4270', !won, 13);
    fxDraw(ctx);
    if (won) { ctx.globalAlpha = Math.min(1, winT * 2); text(ctx, 'Solved!', G.W / 2, G.H * 0.5, 44 + Math.sin(winT * 6) * 3, '#ffd23f', 'center', 900); ctx.globalAlpha = 1; }
  },
});
window.__t = { cheatWin() { if (!S) return; for (let f = 0; f < 4; f++) S.found[f] = [...Array(13).keys()].map(r => ({ id: f * 13 + r, up: true })); S.tab = S.tab.map(() => []); S.stock = []; S.waste = []; checkWin(); }, nearWin() { if (!S) return; for (let f = 0; f < 4; f++) S.found[f] = [...Array(12).keys()].map(r => ({ id: f * 13 + r, up: true })); S.tab = [[{ id: 12, up: true }], [{ id: 25, up: true }], [{ id: 38, up: true }], [{ id: 51, up: true }], [], [], []]; S.stock = []; S.waste = []; }, tapTop(c) { const p = S.tab[c]; return p.length ? autoMove({ k: 't', i: c, at: p.length - 1 }) : false; }, draw: () => drawStock(), st: () => window.__dbg };
