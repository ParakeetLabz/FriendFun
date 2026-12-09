// Web Solitaire — spider-style patience with 1, 2 or 4 suits: build King-to-Ace runs of one suit to clear them off the table.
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

let held = null, selI = -1, chCur = 0, streakM = 0, S = null, lay = null, drag = null, sel = 0, mode = 0, disp = {}, hintT = 0;
const SUITSET = { 1: ['s'], 2: ['s', 'h'], 4: ['s', 'h', 'd', 'c'] };
function deal(n) {
  const suits = SUITSET[n], cards = []; let id = 0;
  for (let d = 0; d < 104 / (13 * suits.length); d++) for (const s of suits) for (let r = 1; r <= 13; r++) cards.push({ id: id++, s, r, up: false });
  shuffle(cards);
  const cols = Array.from({ length: 10 }, () => []);
  for (let i = 0; i < 54; i++) cols[i % 10].push(cards.pop());
  cols.forEach(c => c[c.length - 1].up = true);
  S = { n, cols, stock: cards, done: [], score: 500, moves: 0, hist: [], won: false, t0: performance.now() };
  disp = {}; window.__dbg = dbg();
}
const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const dbg = () => ({ score: S.score, moves: S.moves, stock: S.stock.length / 10, done: S.done.length, cols: S.cols.map(c => c.length).join(',') });
const snap = () => JSON.stringify({ cols: S.cols, stock: S.stock, done: S.done, score: S.score });
function save() { S.hist.push(snap()); if (S.hist.length > 300) S.hist.shift(); }
function undo() { if (!S || !S.hist.length || S.won) return; held = null; streakM = 0; G_.fx.sfx('tap'); const o = JSON.parse(S.hist.pop()); S.cols = o.cols; S.stock = o.stock; S.done = o.done; S.score = o.score - 1; S.moves++; G_.setScore(S.score); window.__dbg = dbg(); }
// index where the movable same-suit run of column c starts
function runStart(c) { const col = S.cols[c]; let i = col.length - 1; if (i < 0) return -1; while (i > 0 && col[i - 1].up && col[i - 1].s === col[i].s && col[i - 1].r === col[i].r + 1) i--; return i; }
function canMove(c, i) { const col = S.cols[c]; if (i < 0 || i >= col.length || !col[i].up) return false; for (let k = i; k < col.length - 1; k++) if (col[k].s !== col[k + 1].s || col[k].r !== col[k + 1].r + 1) return false; return true; }
function canDrop(card, to) { const col = S.cols[to]; return !col.length || col[col.length - 1].r === card.r + 1; }
function move(from, i, to) {
  if (from === to || !canMove(from, i) || !canDrop(S.cols[from][i], to)) return false;
  save(); const run = S.cols[from].splice(i); const tc = S.cols[to], same = tc.length && tc[tc.length - 1].s === run[0].s; S.cols[to].push(...run);
  S.score--; S.moves++; const wasDown = S.cols[from].length && !S.cols[from][S.cols[from].length - 1].up; flip(from);
  if (G_) { G_.fx.sfx(same ? 'select' : 'tap'); if (same) { streakM++; if (streakM >= 3) G_.fx.combo(streakM); } else streakM = 0; if (wasDown) G_.fx.sfx('step'); if (!S.cols[from].length) { S.score += 5; floatText('Empty column +5', colX(from) + lay.cw / 2, lay.top + 30, '#21d4c4', 16); G_.fx.sfx('coin'); } }
  checkRun(to); G_.setScore(S.score); window.__dbg = dbg(); return true;
}
function flip(c) { const col = S.cols[c]; if (col.length && !col[col.length - 1].up) { col[col.length - 1].up = true; } }
function checkRun(c) {
  const col = S.cols[c]; if (col.length < 13) return;
  const st = col.length - 13; if (col[st].r !== 13 || !canMove(c, st)) return;
  const run = col.splice(st); S.done.push(run[0].s); S.score += 100;
  const p = colX(c); burst(p, lay ? lay.top + 60 : 200, isRed(run[0].s) ? '#ff4f6a' : '#ffd23f', 30, 240); floatText('Run cleared +100', G_.W / 2, G_.H * 0.45, '#ffd23f', 24); FX.shake = 0.15; G_.fx.sfx('power'); G_.fx.flash('#ffd23f', 0.15); G_.fx.buzz(60);
  flip(c);
  if (S.done.length === 8) { S.won = true; const sc = S.score; for (let k = 0; k < 8; k++) setTimeout(() => burst(Math.random() * G_.W, G_.H * 0.4, ['#ffd23f', '#ff4f6a', '#21d4c4'][k % 3], 30, 260), k * 120); setTimeout(() => G_.over(sc, 'You cleared the table!'), 1500); }
}
function dealRow() {
  if (!S || !S.stock.length || S.won) return;
  if (S.cols.some(c => !c.length)) { floatText('Fill every column first', G_.W / 2, G_.H * 0.5, '#ff8a8a', 18); return; }
  save(); for (let c = 0; c < 10; c++) { const k = S.stock.pop(); k.up = true; S.cols[c].push(k); } G_.fx.sfx('dash'); held = null;
  S.moves++; for (let c = 0; c < 10; c++) checkRun(c); window.__dbg = dbg();
}
// best destination for a run starting at card
function bestTarget(from, i) {
  const card = S.cols[from][i]; let best = -1, bv = -1;
  for (let to = 0; to < 10; to++) { if (to === from || !canDrop(card, to)) continue; const col = S.cols[to]; let v = col.length ? (col[col.length - 1].s === card.s ? 3 : 2) : (i > 0 ? 1 : 0.5); if (v > bv) { bv = v; best = to; } }
  return best;
}
function autoMove(c) { const i = runStart(c); if (i < 0) return false; for (let k = i; k < S.cols[c].length; k++) { const to = bestTarget(c, k); if (to >= 0 && !(k === 0 && !S.cols[to].length)) return move(c, k, to); } return false; }
function hint() { for (let c = 0; c < 10; c++) { const i = runStart(c); if (i < 0) continue; const to = bestTarget(c, i); if (to >= 0 && !(i === 0 && !S.cols[to].length)) { sel = c; hintT = 1.2; return { c, i, to }; } } floatText(S.stock.length ? 'Try dealing a new row' : 'No moves left', G_.W / 2, G_.H * 0.5, '#ffd23f', 18); return null; }
// ---------- layout ----------
function layout(G) {
  const W = Math.min(G.W - 8, 900), gap = Math.max(3, W * 0.008), cw = (W - gap * 11) / 10, ch = Math.min(cw * 1.45, (G.H - G.top - 120) / 4), x0 = (G.W - W) / 2 + gap;
  const top = G.top + 64; return (lay = { W, gap, cw, ch, x0, top, bottom: G.H - 40 });
}
const colX = c => lay.x0 + c * (lay.cw + lay.gap);
function offsets(c) {
  const col = S.cols[c], L = lay, avail = L.bottom - L.top - L.ch; let dn = Math.min(L.ch * 0.14, 12), upo = Math.min(L.ch * 0.44, 34);
  const nd = col.filter(k => !k.up).length, nu = col.length - nd - 1;
  const need = nd * dn + Math.max(0, nu) * upo; if (need > avail && need > 0) { const f = avail / need; dn *= f; upo *= f; }
  const ys = []; let y = L.top; for (const k of col) { ys.push(y); y += k.up ? upo : dn; } return ys;
}
function hit(x, y) {
  const L = lay; for (let c = 0; c < 10; c++) { const cx = colX(c); if (x < cx - L.gap / 2 || x > cx + L.cw + L.gap / 2) continue; const ys = offsets(c), col = S.cols[c]; for (let i = col.length - 1; i >= 0; i--) if (y >= ys[i] && y <= ys[i] + L.ch) return { c, i }; return { c, i: -1 }; }
  return null;
}
const BTNS = () => { const L = lay, bw = Math.min(92, (G_.W - 40) / 4), y = G_.top + 10; return [['undo', 'Undo', PAL.panel2], ['hint', 'Hint', PAL.purple], ['deal', 'Deal ' + (S ? S.stock.length / 10 : 0), PAL.hot], ['end', 'End', '#5a2a3a']].map((b, k) => ({ id: b[0], label: b[1], col: b[2], x: G_.W / 2 - (bw * 4 + 24) / 2 + k * (bw + 8), y, w: bw, h: 40 })); };
let chooser = true, endArm = 0;
game2d({
  id: 'websolitaire', title: 'Web Solitaire',
  keys: '[←] [→] column · [↑] [↓] pick card · [Space] lift / drop · [Enter] auto move · [X] cancel · [D] deal · [Z] undo · [H] hint', howto: 'Pick 1, 2 or 4 suits. Move a card (and any same-suit run on top of it) onto a card one rank higher, or into an empty column. Build King→Ace in one suit to clear it. Deal adds a card to every column. Drag or tap to move. Same-suit moves build a streak; emptying a column scores +5.<br>Keys: ←→ column, ↑↓ choose card, Space lift then Space drop, Enter auto-move, D deal, Z undo, H hint.',
  init(G) {
    G_ = G;
    G.onDown((x, y) => {
      if (!S || chooser || S.won) return; if (btnHit(x, y)) return;
      const h = hit(x, y); if (!h || h.i < 0 || !canMove(h.c, h.i)) return;
      const ys = offsets(h.c); drag = { c: h.c, i: h.i, dx: x - colX(h.c), dy: y - ys[h.i], x, y, moved: false, sx: x, sy: y };
    });
    G.onMove((x, y) => { if (drag) { drag.x = x; drag.y = y; if (Math.hypot(x - drag.sx, y - drag.sy) > 8) drag.moved = true; } });
    G.onUp((x, y) => {
      if (!drag) return; const d = drag; drag = null;
      if (!d.moved) return; // tap handled by onTap
      const cx = x - d.dx + lay.cw / 2; let to = -1, bd = 1e9; for (let c = 0; c < 10; c++) { const dd = Math.abs(colX(c) + lay.cw / 2 - cx); if (dd < bd) { bd = dd; to = c; } }
      if (!move(d.c, d.i, to)) { /* snap back */ }
    });
    G.onTap((x, y) => {
      if (!S) return; const b = btnHit(x, y);
      if (chooser) { if (b && b.startsWith('n')) { chooser = false; mode = +b.slice(1); deal(mode); G.setScore(S.score); } return; }
      if (b === 'undo') return undo(); if (b === 'deal') return dealRow(); if (b === 'hint') return void hint(); if (b === 'end') { if (S.won) return; if (endArm > 0) G.over(S.score, 'Game ended'); else { endArm = 2; floatText('Tap End again to finish', G.W / 2, G.H * 0.5, '#ffd23f', 18); } return; }
      const h = hit(x, y); if (!h) return; sel = h.c;
      if (h.i >= 0 && canMove(h.c, h.i)) { const to = bestTarget(h.c, h.i); if (to >= 0) move(h.c, h.i, to); else { FX.shake = 0.05; } }
    });
  },
  onKey(G, e) {
    if (!S) return; if (chooser) { let m = { Digit1: 1, Digit2: 2, Digit4: 4 }[e.code]; if (e.code === 'ArrowUp' || e.code === 'KeyW') { chCur = (chCur + 2) % 3; G.fx.sfx('tap'); } if (e.code === 'ArrowDown' || e.code === 'KeyS') { chCur = (chCur + 1) % 3; G.fx.sfx('tap'); } if (e.code === 'Space' || e.code === 'Enter') { e.preventDefault(); m = [1, 2, 4][chCur]; } if (m) { chooser = false; mode = m; deal(m); G.setScore(S.score); G.fx.sfx('select'); } return; }
    const firstUp = c => { const col = S.cols[c]; for (let i = 0; i < col.length; i++) if (canMove(c, i)) return i; return -1; };
    const fix = () => { const f = firstUp(sel), n = S.cols[sel].length; if (f < 0) selI = -1; else if (selI < f || selI >= n) selI = runStart(sel); };
    if (e.code === 'ArrowLeft' || e.code === 'KeyA') { sel = (sel + 9) % 10; selI = -1; fix(); G.fx.sfx('step'); } else if (e.code === 'ArrowRight') { sel = (sel + 1) % 10; selI = -1; fix(); G.fx.sfx('step'); }
    else if ((e.code === 'ArrowUp' || e.code === 'KeyW') && !held) { fix(); const f = firstUp(sel); if (selI > f && f >= 0) { selI--; G.fx.sfx('tap'); } }
    else if ((e.code === 'ArrowDown' || e.code === 'KeyS') && !held) { fix(); if (selI >= 0 && selI < S.cols[sel].length - 1) { selI++; G.fx.sfx('tap'); } }
    else if (e.code === 'Space') { e.preventDefault(); if (held) { const h = held; held = null; if (!move(h.c, h.i, sel)) { FX.shake = 0.05; G.fx.sfx('hurt'); floatText(h.c === sel ? 'Dropped back' : 'Can\'t go there', colX(sel) + lay.cw / 2, lay.top - 10, '#ff8a8a', 15); } selI = -1; fix(); } else { fix(); if (selI >= 0) { held = { c: sel, i: selI }; G.fx.sfx('select'); } } }
    else if (e.code === 'Enter') { e.preventDefault(); held = null; fix(); if (selI >= 0 && canMove(sel, selI)) { const to = bestTarget(sel, selI); if (to >= 0) move(sel, selI, to); else autoMove(sel); } else autoMove(sel); selI = -1; }
    else if (e.code === 'KeyX') { if (held) { held = null; G.fx.sfx('tap'); } }
    else if (e.code === 'KeyD') dealRow(); else if (e.code === 'KeyZ' || e.code === 'KeyU') undo(); else if (e.code === 'KeyH') hint();
  },
  start(G) { S = { cols: [], stock: [], done: [], hist: [] }; chooser = true; held = null; selI = -1; streakM = 0; drag = null; FX.parts.length = 0; FX.pops.length = 0; G.setScore(0); window.__t = { pick(n) { chooser = false; mode = n; deal(n); G.setScore(S.score); }, auto() { const h = hint(); if (h) return move(h.c, h.i, h.to); dealRow(); return false; }, st: () => dbg(), S: () => S }; },
  update(G, dt) { fxUpdate(dt); endArm = Math.max(0, endArm - dt); hintT = Math.max(0, hintT - dt); },
  draw(G, ctx, t) {
    // green felt
    const g = ctx.createRadialGradient(G.W / 2, G.H * 0.4, 20, G.W / 2, G.H * 0.5, Math.max(G.W, G.H) * 0.8); g.addColorStop(0, '#1f7a52'); g.addColorStop(1, '#0a2d1f'); ctx.fillStyle = g; ctx.fillRect(0, 0, G.W, G.H);
    ctx.globalAlpha = 0.05; for (let i = 0; i < 18; i++) block(ctx, (i * 131) % G.W, (i * 197) % G.H, 30, 30, '#ffffff'); ctx.globalAlpha = 1;
    btnReset(); if (!S) return;
    const L = layout(G);
    if (chooser) {
      ctx.fillStyle = 'rgba(8,12,26,.8)'; rr(ctx, G.W / 2 - 150, G.H / 2 - 150, 300, 300, 20); ctx.fill();
      text(ctx, 'Choose your deal', G.W / 2, G.H / 2 - 110, 22, '#fff', 'center', 900);
      [[1, 'One suit · relaxed', PAL.green], [2, 'Two suits · tricky', PAL.blue], [4, 'Four suits · expert', PAL.pink]].forEach(([n, l, c], k) => { button(ctx, 'n' + n, G.W / 2 - 120, G.H / 2 - 70 + k * 64, 240, 50, l, c, true, 17); if (k === chCur && !('ontouchstart' in window)) { ctx.strokeStyle = '#ffd23f'; ctx.lineWidth = 3; ctx.shadowColor = '#ffd23f'; ctx.shadowBlur = 10 + Math.sin(t * 5) * 4; rr(ctx, G.W / 2 - 124, G.H / 2 - 74 + k * 64, 248, 58, 14); ctx.stroke(); ctx.shadowBlur = 0; } });
      for (let k = 0; k < 4; k++) cardFace(ctx, G.W / 2 - 70 + k * 36, G.H / 2 + 130 - 20, 40, 56, ['K', 'Q', 'J', '10'][k], SUITS[k], {});
      return;
    }
    ctx.save(); if (FX.shake) ctx.translate((Math.random() - 0.5) * 6, (Math.random() - 0.5) * 6);
    for (const b of BTNS()) button(ctx, b.id, b.x, b.y, b.w, b.h, b.label, b.col, b.id !== 'deal' || S.stock.length > 0, 15);
    // completed runs + info
    for (let k = 0; k < 8; k++) { const x = 10 + k * 14, y = G.H - 24; if (k < S.done.length) suitIcon(ctx, S.done[k], x + 6, y, 6); else { ctx.fillStyle = 'rgba(255,255,255,.15)'; ctx.beginPath(); ctx.arc(x + 6, y, 3, 0, 6.28); ctx.fill(); } }
    for (let c = 0; c < 10; c++) {
      const x = colX(c), col = S.cols[c], ys = offsets(c);
      ctx.strokeStyle = sel === c ? 'rgba(255,210,63,.8)' : 'rgba(255,255,255,.18)'; ctx.lineWidth = sel === c ? 2.5 : 1.5; rr(ctx, x, L.top, L.cw, L.ch, L.cw * 0.12); ctx.stroke();
      for (let i = 0; i < col.length; i++) {
        if (drag && drag.c === c && i >= drag.i) continue;
        const lift = held && held.c === c && i >= held.i ? -14 : 0;
        const k = col[i], tx = x, ty = ys[i] + lift, p = disp[k.id] || (disp[k.id] = { x: G.W - 40, y: G.H }); p.x += (tx - p.x) * 0.3; p.y += (ty - p.y) * 0.3;
        if (k.up) cardFace(ctx, p.x, p.y, L.cw, L.ch, RANKS[k.r - 1], k.s, { small: L.cw < 44, hl: hintT > 0 && sel === c && i === runStart(c) }); else cardBack(ctx, p.x, p.y, L.cw, L.ch, '#3d7bff');
      }
    }
    if (!('ontouchstart' in window) && !drag) { const ys = offsets(sel), col = S.cols[sel], pulse = 0.6 + Math.sin(t * 6) * 0.3; if (held) { const tgt = held.c !== sel && canDrop(S.cols[held.c][held.i], sel); ctx.strokeStyle = tgt ? `rgba(63,214,90,${pulse})` : `rgba(255,138,138,${pulse})`; ctx.lineWidth = 3; const yy = col.length ? ys[col.length - 1] : L.top; rr(ctx, colX(sel) - 2, yy - 2, L.cw + 4, L.ch + 4, L.cw * 0.14); ctx.stroke(); text(ctx, '▼', colX(sel) + L.cw / 2, L.top - 12, 16, tgt ? '#3fd65a' : '#ffd23f', 'center', 900); } else if (selI >= 0 && selI < col.length) { ctx.strokeStyle = `rgba(255,210,63,${pulse})`; ctx.lineWidth = 3; ctx.shadowColor = '#ffd23f'; ctx.shadowBlur = 10; rr(ctx, colX(sel) - 2, ys[selI] - 2, L.cw + 4, Math.min(L.ch, (ys[col.length - 1] + L.ch) - ys[selI]) + 4, L.cw * 0.14); ctx.stroke(); ctx.shadowBlur = 0; } }
    if (streakM >= 2) text(ctx, 'Suit streak ×' + streakM, 10, G.H - 42, 13, '#ffd23f', 'left', 900);
    if (drag) { const col = S.cols[drag.c], ys = offsets(drag.c); for (let i = drag.i; i < col.length; i++) { const k = col[i], x = drag.x - drag.dx, y = drag.y - drag.dy + (ys[i] - ys[drag.i]); disp[k.id] = { x, y }; ctx.shadowColor = 'rgba(0,0,0,.5)'; ctx.shadowBlur = 14; cardFace(ctx, x, y, L.cw, L.ch, RANKS[k.r - 1], k.s, { small: L.cw < 44 }); ctx.shadowBlur = 0; } }
    text(ctx, `${['', '1 suit', '2 suits', '', '4 suits'][S.n]} · ${S.moves} moves · score ${S.score}`, G.W - 10, G.H - 24, 12, 'rgba(255,255,255,.75)', 'right', 800);
    fxDraw(ctx); ctx.restore();
  },
});
