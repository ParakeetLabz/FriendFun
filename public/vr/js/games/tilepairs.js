// Tile Pairs — mahjong-style solitaire: clear the layered stack by matching free pairs.
import { game2d, block, rr, text, shade, PAL, shuffle } from '../vr2d.js?v=1';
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

const COLS = ['#e0393e', '#2f6fdc', '#2e9e4f'];
// layout in half-tile units [x, y, z]
const LAY = (() => { const o = [];
  [6, 8, 8, 8, 8, 8, 8, 6].forEach((w, r) => { const x0 = (8 - w) / 2; for (let k = 0; k < w; k++) o.push([(x0 + k) * 2, r * 2, 0]); });
  for (let r = 1; r <= 6; r++) for (let k = 2; k <= 5; k++) o.push([k * 2, r * 2, 1]);
  for (let r = 2; r <= 5; r++) for (let k = 3; k <= 4; k++) o.push([k * 2, r * 2, 2]);
  o.push([7, 5, 3], [7, 7, 3]);
  return o; })();
let tiles, sel, hint, shuffles, score, t0, secs, combo, lastMatch, L, msg, kb, over, gold, G2;
const overlap = (a, b) => Math.abs(a.x - b.x) < 2 && Math.abs(a.y - b.y) < 2;
function isFree(t, set) {
  let l = false, r = false;
  for (const o of set) { if (o === t || o.gone) continue;
    if (o.z === t.z + 1 && overlap(o, t)) return false;
    if (o.z === t.z && Math.abs(o.y - t.y) < 2) { if (o.x === t.x - 2) l = true; if (o.x === t.x + 2) r = true; } }
  return !(l && r);
}
function assign(set, syms) { // syms: array of pair symbols. Reverse-build a guaranteed-solvable deal.
  for (let tries = 0; tries < 200; tries++) {
    const left = set.slice(); left.forEach(t => t.gone = false); const order = shuffle(syms.slice()); let ok = true;
    for (const s of order) { const free = left.filter(t => !t.gone && isFree(t, left)); if (free.length < 2) { ok = false; break; }
      shuffle(free); free[0].s = s; free[1].s = s; free[0].gone = free[1].gone = true; }
    if (ok) { set.forEach(t => t.gone = false); return true; }
  }
  set.forEach(t => t.gone = false); return false;
}
const alive = () => tiles.filter(t => !t.gone);
function deal() { tiles = LAY.map(([x, y, z]) => ({ x, y, z, s: 0, gone: false, pop: 0 })); const syms = []; for (let i = 0; i < tiles.length / 2; i++) syms.push(i % 18); assign(tiles, syms); pickGold(); }
// bonus: one symbol is "golden" — matching it pays +50, then a new golden symbol is chosen
function pickGold() { const a = tiles.filter(t => !t.gone); gold = a.length ? a[Math.floor(Math.random() * a.length)].s : -1; }
function findPair() { const a = alive(), f = a.filter(t => isFree(t, a)); for (let i = 0; i < f.length; i++) for (let j = i + 1; j < f.length; j++) if (f[i].s === f[j].s) return [f[i], f[j]]; return null; }
function doShuffle() { if (shuffles <= 0 || over) return; const a = alive(); const syms = []; const cnt = {}; a.forEach(t => cnt[t.s] = (cnt[t.s] || 0) + 1); for (const s in cnt) for (let k = 0; k < cnt[s] / 2; k++) syms.push(+s);
  const ok = assign(a, syms); pickGold(); G2 && (G2.fx.sfx('dash'), G2.fx.shake(0.4)); shuffles--; sel = null; hint = null; msg = { s: ok ? 'Shuffled!' : 'Tiles are locked!', t: 1.4 }; a.forEach(t => t.pop = -Math.random() * 0.3);
  if (!ok || !findPair()) { if (ok && shuffles > 0) setTimeout(doShuffle, 700); else { over = performance.now(); msg = { s: 'No more pairs', t: 3 }; } } }
function match(a, b) {
  a.gone = b.gone = true; a.dieT = b.dieT = 0; sel = null; hint = null;
  const now = performance.now(); combo = now - lastMatch < 3500 ? Math.min(5, combo + 1) : 1; lastMatch = now;
  const isGold = a.s === gold; const pts = 20 + (combo - 1) * 10 + (isGold ? 50 : 0); score += pts; window.__vr.setScore(score);
  const G = G2; if (G) { const p = tileXY(b); G.fx.sfx(isGold ? 'power' : combo > 1 ? 'combo' : 'coin'); if (p) G.fx.pop('+' + pts, p.x + L.tw / 2, p.y, isGold ? '#ffd23f' : '#ffffff'); if (combo > 1) G.fx.combo(combo); if (isGold) { G.fx.flash('#ffd23f', 0.25); G.fx.toast('Golden pair! +50'); if (p) G.fx.burst(p.x + L.tw / 2, p.y + L.th / 2, '#ffd23f', 18); } }
  if (isGold) setTimeout(pickGold, 0);
  for (const t of [a, b]) { const p = tileXY(t); if (p) burst(p.x + L.tw / 2, p.y + L.th / 2, COLS[t.s % 3], 10, 160); }
  if (!alive().length) { over = performance.now(); secs = (now - t0) / 1000; score += Math.max(0, Math.round(900 - secs * 2)) + shuffles * 100; window.__vr.setScore(score); msg = { s: 'Stack cleared!', t: 3 }; return; }
  if (!findPair()) { if (shuffles > 0) { msg = { s: 'No pairs — shuffling', t: 1.5 }; setTimeout(doShuffle, 600); } else { over = performance.now(); msg = { s: 'No more pairs', t: 3 }; } }
}
function tileXY(t) { if (!L) return null; return { x: L.x0 + t.x / 2 * L.tw - t.z * L.dz, y: L.y0 + t.y / 2 * L.th - t.z * L.dz * 1.2 }; }
function tileAt(x, y) { const a = alive().sort((p, q) => q.z - p.z || q.y - p.y || q.x - p.x); for (const t of a) { const p = tileXY(t); if (x >= p.x && x < p.x + L.tw && y >= p.y && y < p.y + L.th) return t; } return null; }
function choose(t) { if (!t || over) return; const a = alive(); if (!isFree(t, a)) { t.wig = 0.3; G2 && (G2.fx.sfx('hurt'), G2.fx.buzz(30)); return; }
  if (sel === t) { sel = null; return; } if (sel && sel.s === t.s) { match(sel, t); return; } sel = t; G2 && G2.fx.sfx('select'); }
// spatial keyboard navigation: nearest free tile in the pressed direction (wraps to the far side)
function nav(k) { const a = alive(), f = a.filter(t => isFree(t, a)); if (!f.length) return; if (!kb || kb.gone || !f.includes(kb)) { kb = kb && !kb.gone ? nearest(f, kb) : f.sort((p, q) => p.y - q.y || p.x - q.x)[0]; return; }
  const dx = k === 'left' ? -1 : k === 'right' ? 1 : 0, dy = k === 'up' ? -1 : k === 'down' ? 1 : 0; let best = null, bs = 1e9;
  for (const t of f) { if (t === kb) continue; const ex = t.x - kb.x, ey = t.y - kb.y, along = ex * dx + ey * dy, side = Math.abs(ex * dy) + Math.abs(ey * dx); if (along <= 0) continue; const sc = along + side * 2.5; if (sc < bs) { bs = sc; best = t; } }
  if (!best) for (const t of f) { const ex = t.x - kb.x, ey = t.y - kb.y, along = -(ex * dx + ey * dy), side = Math.abs(ex * dy) + Math.abs(ey * dx); const sc = -along * 0.01 + side * 3 - along; if (t !== kb && sc < bs) { bs = sc; best = t; } }
  if (best) { kb = best; G2 && G2.fx.sfx('tap'); } }
const nearest = (f, r) => f.reduce((b, t) => Math.hypot(t.x - r.x, t.y - r.y) < Math.hypot(b.x - r.x, b.y - r.y) ? t : b, f[0]);
const doHint = () => { hint = findPair(); if (hint) { score = Math.max(0, score - 10); window.__vr.setScore(score); G2 && G2.fx.sfx('select'); } };
function sym(ctx, s, cx, cy, r) {
  const col = COLS[s % 3], k = Math.floor(s / 3); ctx.fillStyle = col; ctx.strokeStyle = col; ctx.lineWidth = Math.max(1.5, r * 0.18); ctx.beginPath();
  if (k === 0) { ctx.arc(cx, cy, r * 0.45, 0, 7); ctx.fill(); ctx.beginPath(); for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; ctx.moveTo(cx + Math.cos(a) * r * 0.62, cy + Math.sin(a) * r * 0.62); ctx.lineTo(cx + Math.cos(a) * r * 0.92, cy + Math.sin(a) * r * 0.92); } ctx.stroke(); }
  else if (k === 1) { ctx.moveTo(cx, cy - r * 0.9); ctx.quadraticCurveTo(cx + r * 0.9, cy - r * 0.1, cx, cy + r * 0.9); ctx.quadraticCurveTo(cx - r * 0.9, cy - r * 0.1, cx, cy - r * 0.9); ctx.fill(); ctx.strokeStyle = '#fff8e6'; ctx.lineWidth = r * 0.1; ctx.beginPath(); ctx.moveTo(cx, cy - r * 0.6); ctx.lineTo(cx, cy + r * 0.7); ctx.stroke(); }
  else if (k === 2) { for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, q = i % 2 ? r * 0.4 : r * 0.92; ctx.lineTo(cx + Math.cos(a) * q, cy + Math.sin(a) * q); } ctx.closePath(); ctx.fill(); }
  else if (k === 3) { ctx.arc(cx, cy, r * 0.8, 0.6, Math.PI * 2 - 0.6 + 0.0001); ctx.arc(cx + r * 0.35, cy, r * 0.55, Math.PI * 2 - 0.9, 0.9, true); ctx.closePath(); ctx.fill(); }
  else if (k === 4) { ctx.moveTo(cx, cy - r * 0.95); ctx.bezierCurveTo(cx + r * 0.2, cy - r * 0.4, cx + r * 0.7, cy, cx + r * 0.7, cy + r * 0.3); ctx.arc(cx, cy + r * 0.3, r * 0.7, 0, Math.PI); ctx.bezierCurveTo(cx - r * 0.7, cy, cx - r * 0.2, cy - r * 0.4, cx, cy - r * 0.95); ctx.fill(); ctx.fillStyle = 'rgba(255,255,255,.6)'; ctx.beginPath(); ctx.arc(cx - r * 0.25, cy + r * 0.25, r * 0.15, 0, 7); ctx.fill(); }
  else { for (let i = 0; i < 5; i++) { const a = i * Math.PI * 2 / 5 - Math.PI / 2; ctx.beginPath(); ctx.arc(cx + Math.cos(a) * r * 0.45, cy + Math.sin(a) * r * 0.45, r * 0.36, 0, 7); ctx.fill(); } ctx.fillStyle = '#ffd23f'; ctx.beginPath(); ctx.arc(cx, cy, r * 0.28, 0, 7); ctx.fill(); }
  // tiny pips show the colour set count (1–3) for extra legibility
  ctx.fillStyle = col; for (let i = 0; i <= s % 3; i++) { ctx.beginPath(); ctx.arc(cx - r * 0.9 + i * r * 0.32, cy + r * 1.25, r * 0.1, 0, 7); ctx.fill(); }
}
function drawTile(ctx, t, x, y, w, h, free, tm) {
  const d = L.dz;
  ctx.fillStyle = 'rgba(0,0,0,.28)'; rr(ctx, x + d * 0.6, y + d * 1.4, w, h, w * 0.14); ctx.fill();
  ctx.fillStyle = '#b8935a'; rr(ctx, x + d * 0.5, y + d * 0.7, w, h, w * 0.14); ctx.fill();
  ctx.fillStyle = ['#2f8f7a', '#3b7fb8', '#8a5cc0', '#c0563b'][t.z]; rr(ctx, x + d * 0.25, y + d * 0.35, w, h, w * 0.14); ctx.fill();
  const g = ctx.createLinearGradient(x, y, x + w, y + h); g.addColorStop(0, '#fffaf0'); g.addColorStop(1, free ? '#efe3c8' : '#cfc3a8'); ctx.save(); ctx.shadowColor = 'rgba(0,0,0,.25)'; ctx.shadowBlur = t.z ? 6 : 0; ctx.fillStyle = g; rr(ctx, x, y, w, h, w * 0.14); ctx.fill(); ctx.restore();
  ctx.strokeStyle = 'rgba(120,90,40,.35)'; ctx.lineWidth = 1; rr(ctx, x + 2.5, y + 2.5, w - 5, h - 5, w * 0.1); ctx.stroke();
  sym(ctx, t.s, x + w / 2, y + h * 0.44, w * 0.32);
  if (!free) { ctx.fillStyle = 'rgba(20,30,60,.34)'; rr(ctx, x, y, w, h, w * 0.14); ctx.fill(); }
  if (t === sel || (hint && hint.includes(t))) { ctx.strokeStyle = t === sel ? '#ff7a1a' : `rgba(33,212,196,${0.6 + 0.4 * Math.sin(tm * 8)})`; ctx.lineWidth = 3; rr(ctx, x - 1, y - 1, w + 2, h + 2, w * 0.16); ctx.stroke(); }
  if (t.s === gold && free) { ctx.save(); ctx.globalAlpha = 0.5 + 0.35 * Math.sin(tm * 4 + t.x); ctx.fillStyle = '#ffd23f'; for (const [sx, sy] of [[0.82, 0.14], [0.16, 0.8]]) { const px = x + w * sx, py = y + h * sy, q = w * 0.09; ctx.beginPath(); ctx.moveTo(px, py - q); ctx.lineTo(px + q * 0.3, py - q * 0.3); ctx.lineTo(px + q, py); ctx.lineTo(px + q * 0.3, py + q * 0.3); ctx.lineTo(px, py + q); ctx.lineTo(px - q * 0.3, py + q * 0.3); ctx.lineTo(px - q, py); ctx.lineTo(px - q * 0.3, py - q * 0.3); ctx.fill(); } ctx.restore(); }
  if (kb === t) { ctx.save(); ctx.shadowColor = '#ffd23f'; ctx.shadowBlur = 14; ctx.strokeStyle = '#ffd23f'; ctx.lineWidth = 3.5; rr(ctx, x - 4, y - 4, w + 8, h + 8, w * 0.18); ctx.stroke(); ctx.restore();
    const ay = y - 10 + Math.sin(tm * 6) * 3; ctx.fillStyle = '#ffd23f'; ctx.beginPath(); ctx.moveTo(x + w / 2 - 7, ay - 8); ctx.lineTo(x + w / 2 + 7, ay - 8); ctx.lineTo(x + w / 2, ay); ctx.fill(); }
}
game2d({
  id: 'tilepairs', title: 'Tile Pairs',
  howto: 'Clear the stack by matching pairs of identical tiles. A tile is free when nothing sits on top of it and its left or right side is open. Quick matches build a combo. Stuck? Use Hint or one of 3 Shuffles. Sparkling tiles are the golden pair: +50! Keys: arrows move between free tiles, Space/Enter selects, H or E = hint, Q = shuffle, X = end.',
  keys: '[Arrows] move · [Space] select · [H] hint · [Q] shuffle · [X] end',
  start(G) { deal(); sel = null; hint = null; shuffles = 3; score = 0; combo = 0; lastMatch = 0; over = 0; t0 = performance.now(); secs = 0; parts = []; msg = null; kb = null; if (matchMedia('(hover:hover) and (pointer:fine)').matches) nav('right'); G.setScore(0);
    window.__dbg = { get left() { return alive().length; }, get L() { return L; }, get kb() { return kb ? [kb.x, kb.y, kb.z] : null; }, get sel() { return sel ? [sel.x, sel.y] : null; }, pair: () => { const p = findPair(); return p && p.map(t => { const q = tileXY(t); return [q.x + L.tw / 2, q.y + L.th / 2]; }); }, auto: () => { const p = findPair(); if (p) match(p[0], p[1]); return !!p; }, get shuffles() { return shuffles; } }; },
  init(G) {
    G.onTap((x, y) => { if (hitBtn(x, y)) return; if (!L) return; choose(tileAt(x, y)); });
    G2 = G;
    G.onPress(k => { if (over) return;
      if (k === 'left' || k === 'right' || k === 'up' || k === 'down') nav(k);
      else if (k === 'act') { if (!kb || kb.gone) { nav('right'); return; } const was = kb; choose(kb); if (was.gone) { const a = alive(), f = a.filter(t => isFree(t, a)); kb = f.length ? nearest(f, was) : null; } }
      else if (k === 'use') doHint(); else if (k === 'alt') doShuffle(); });
  },
  onKey(G, e) { if (e.repeat) return; if (e.code === 'KeyH') doHint(); if (e.code === 'KeyX' && !over) over = performance.now() - 1500; },
  update(G, dt) { stepParts(dt); if (msg) { msg.t -= dt; if (msg.t <= 0) msg = null; }
    if (!over) secs = (performance.now() - t0) / 1000;
    for (const t of tiles) { if (t.dieT != null && t.dieT < 1) t.dieT += dt * 4; if (t.pop < 1) t.pop = Math.min(1, t.pop + dt * 3); if (t.wig > 0) t.wig -= dt; }
    if (over && performance.now() - over > 1800 && G.state === 'play') G.over(score, alive().length ? `No pairs left · ${alive().length} tiles remain` : 'Stack cleared!'); },
  draw(G, ctx, tm) {
    bgGrad(ctx, G, '#123a32', '#0d1a33', tm, '#9fe8c8'); btns = [];
    if (!tiles) return;
    const avW = G.W - 24, avH = G.H - G.top - 140; let tw = Math.min(avW / 8.7, (avH / 8.5) / 1.3, 70), th = tw * 1.3; const dz = tw * 0.16;
    const x0 = (G.W - tw * 8) / 2 + dz * 1.5, y0 = G.top + 40 + (avH - th * 8) / 2 + dz * 3; L = { x0, y0, tw, th, dz };
    text(ctx, `${alive().length} tiles`, G.W / 2 - 90, G.top + 18, 14, PAL.text, 'center', 800);
    text(ctx, Math.floor(secs) + 's', G.W / 2, G.top + 18, 14, PAL.yel, 'center', 800);
    text(ctx, combo > 1 && performance.now() - lastMatch < 3500 ? 'Combo x' + combo : '', G.W / 2 + 90, G.top + 18, 14, PAL.pink, 'center', 900);
    const a = alive(); const order = tiles.slice().sort((p, q) => p.z - q.z || p.y - q.y || p.x - q.x);
    for (const t of order) { if (t.gone && !(t.dieT < 1)) continue; const p = tileXY(t); let { x, y } = p, w = tw, h = th;
      if (t.gone) { const k = t.dieT; ctx.globalAlpha = 1 - k; y -= k * 30; }
      if (t.pop < 1) { const s = Math.max(0, t.pop); x += w * (1 - s) / 2; y += h * (1 - s) / 2; w *= Math.max(0.01, s); h *= Math.max(0.01, s); }
      if (t.wig > 0) x += Math.sin(t.wig * 60) * 3;
      drawTile(ctx, t, x, y, w, h, !t.gone && isFree(t, a), tm); ctx.globalAlpha = 1; }
    drawParts(ctx);
    if (msg) { glowPanel(ctx, G.W / 2 - 120, G.H / 2 - 30, 240, 56, '#ffd23f', 14); text(ctx, msg.s, G.W / 2, G.H / 2 - 4, 20, '#2a1a00', 'center', 900); }
    const bw = Math.min(120, (G.W - 40) / 3), by = G.H - 70;
    btn(ctx, G.W / 2 - bw * 1.5 - 8, by, bw, 40, 'Hint', doHint);
    btn(ctx, G.W / 2 - bw / 2, by, bw, 40, `Shuffle (${shuffles})`, doShuffle, shuffles ? '#2a3566' : '#222a44');
    btn(ctx, G.W / 2 + bw / 2 + 8, by, bw, 40, 'End', () => { if (!over) { over = performance.now() - 1500; } }, '#5a2a3a');
  },
});
