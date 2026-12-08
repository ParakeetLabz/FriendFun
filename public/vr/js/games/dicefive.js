// Dice Five — roll five dice up to three times a turn, hold the keepers, and fill all 13 boxes for the best total.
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

const CATS = [
  { k: 'u1', n: 'Ones', f: d => sumOf(d, 1) }, { k: 'u2', n: 'Twos', f: d => sumOf(d, 2) }, { k: 'u3', n: 'Threes', f: d => sumOf(d, 3) },
  { k: 'u4', n: 'Fours', f: d => sumOf(d, 4) }, { k: 'u5', n: 'Fives', f: d => sumOf(d, 5) }, { k: 'u6', n: 'Sixes', f: d => sumOf(d, 6) },
  { k: 'trio', n: 'Trio', h: '3 alike: sum', f: d => maxCount(d) >= 3 ? total(d) : 0 },
  { k: 'quad', n: 'Quad', h: '4 alike: sum', f: d => maxCount(d) >= 4 ? total(d) : 0 },
  { k: 'hut', n: 'Full Hut', h: '3 + 2 : 25', f: d => { const c = counts(d).filter(x => x).sort(); return (c.length === 2 && c[0] === 2) || c[0] === 5 ? 25 : 0; } },
  { k: 'short', n: 'Short Run', h: '4 in a row: 30', f: d => run(d) >= 4 ? 30 : 0 },
  { k: 'long', n: 'Long Run', h: '5 in a row: 40', f: d => run(d) >= 5 ? 40 : 0 },
  { k: 'five', n: 'Five Alike', h: 'all 5 same: 50', f: d => maxCount(d) === 5 ? 50 : 0 },
  { k: 'any', n: 'Any', h: 'sum of dice', f: d => total(d) },
];
const counts = d => { const c = [0, 0, 0, 0, 0, 0, 0]; d.forEach(v => c[v]++); return c.slice(1); };
const sumOf = (d, v) => d.filter(x => x === v).length * v;
const total = d => d.reduce((a, b) => a + b, 0);
const maxCount = d => Math.max(...counts(d));
const run = d => { const s = new Set(d); let best = 0, cur = 0; for (let v = 1; v <= 6; v++) { cur = s.has(v) ? cur + 1 : 0; best = Math.max(best, cur); } return best; };
const DIE_COLS = ['#ff4f6a', '#ff9a3d', '#ffd23f', '#3fd65a', '#21d4c4', '#3d7bff'];
let S = null, lay = null, cur = 6, lucky = 0, usedLucky = false;
function newGame() { S = { dice: [1, 2, 3, 4, 5], hold: [0, 0, 0, 0, 0], rolls: 0, sc: {}, turn: 1, bonus5: 0, anim: [0, 0, 0, 0, 0], face: [1, 2, 3, 4, 5], done: false, lastCat: null, flash: 0 }; }
const upper = () => CATS.slice(0, 6).reduce((a, c) => a + (S.sc[c.k] ?? 0), 0);
const upperBonus = () => upper() >= 63 ? 35 : 0;
const grand = () => Object.values(S.sc).reduce((a, b) => a + b, 0) + upperBonus() + S.bonus5;
function rollDice() {
  if (!S || S.done || S.anim.some(a => a > 0)) return;
  if (S.rolls >= 3) { if (lucky <= 0 || usedLucky) return; lucky--; usedLucky = true; S.rolls = 2; G_.fx.sfx('power'); G_.fx.toast('Lucky roll!'); }
  if (S.rolls > 0 && S.hold.every(h => h)) return;
  S.rolls++; G_.fx.sfx('dash'); G_.fx.buzz(20);
  for (let i = 0; i < 5; i++) if (!S.hold[i] || S.rolls === 1) { S.hold[i] = 0; S.dice[i] = 1 + Math.floor(Math.random() * 6); S.anim[i] = 0.45 + i * 0.07; }
  FX.shake = 0.06;
}
function preview(c) { if (!S.rolls) return null; return c.f(S.dice); }
function choose(i) {
  const c = CATS[i]; if (!c || !S || S.done || !S.rolls || S.sc[c.k] != null || S.anim.some(a => a > 0)) return;
  const five = maxCount(S.dice) === 5;
  if (five) { G_.fx.sfx('power'); G_.fx.flash('#ffd23f', 0.3); G_.fx.shake(0.6); }
  if (five && S.sc.five === 50) { S.bonus5 += 100; floatText('Five Alike bonus +100!', G_.W / 2, lay.dy - 10, '#ffd23f', 22); }
  const v = c.f(S.dice); S.sc[c.k] = v; S.lastCat = c.k; S.flash = 1; usedLucky = false; G_.fx.sfx(v ? 'coin' : 'tap');
  if (v >= 25 && lucky < 2) { lucky++; G_.fx.toast('+1 Lucky roll (use after your 3rd roll)'); G_.fx.combo(lucky); }
  const r = rowRect(i); if (r) { burst(r.x + r.w - 30, r.y + r.h / 2, v ? '#ffd23f' : '#98a3c7', v ? 16 : 6, v ? 160 : 60); floatText(v ? '+' + v : '0', r.x + r.w - 30, r.y, v ? '#ffd23f' : '#98a3c7'); }
  const was = upperBonus(); if (i < 6 && upperBonus() && !S._ub) { S._ub = 1; floatText('Top bonus +35!', G_.W / 2, lay.dy - 10, '#3fd65a', 22); }
  G_.setScore(grand());
  S.rolls = 0; S.hold = [0, 0, 0, 0, 0];
  if (Object.keys(S.sc).length === 13) { S.done = true; setTimeout(() => G_.over(grand(), grand() >= 250 ? 'Dice master!' : 'Card complete'), 1100); }
  else { S.turn++; cur = CATS.findIndex(c => S.sc[c.k] == null); }
  window.__dbg = { turn: S.turn, total: grand(), filled: Object.keys(S.sc).length };
}
function layout(G) {
  const W = Math.min(G.W - 20, 560), x0 = (G.W - W) / 2;
  const ds = Math.min(72, (W - 40) / 5.6), dy = G.top + 34;
  const by = dy + ds + 18, bh = 46;
  const cardY = by + bh + 16, rowsH = G.H - cardY - 54;
  const two = W < 520 || true, rh = Math.max(34, Math.min(50, rowsH / 8));
  return (lay = { W, x0, ds, dy, by, bh, cardY, rh, two });
}
function rowRect(i) { const L = lay; if (!L) return null; const cw = (L.W - 10) / 2; const col = i < 6 ? 0 : 1, r = i < 6 ? i : i - 6; return { x: L.x0 + col * (cw + 10), y: L.cardY + 28 + r * L.rh, w: cw, h: L.rh - 5 }; }
function dieAt(i) { const L = lay, gap = (L.W - L.ds * 5) / 4; return { x: L.x0 + i * (L.ds + gap), y: L.dy, s: L.ds }; }
function drawDie(ctx, x, y, s, v, held, t, a, i) {
  const spin = a > 0 ? Math.sin(a * 25) * 0.4 : 0, hop = a > 0 ? Math.abs(Math.sin(a * 12)) * s * 0.25 : held ? s * 0.08 : 0;
  ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.beginPath(); ctx.ellipse(x + s / 2, y + s + 6, s * 0.42 * (1 - hop / s), s * 0.1, 0, 0, 6.28); ctx.fill();
  ctx.save(); ctx.translate(x + s / 2, y + s / 2 - hop); ctx.rotate(spin);
  block(ctx, -s / 2, -s / 2, s, s, held ? '#ffe9a8' : '#f6f7ff', s * 0.2);
  if (held) { ctx.strokeStyle = '#ffd23f'; ctx.lineWidth = 3; rr(ctx, -s / 2 - 3, -s / 2 - 3, s + 6, s + 6, s * 0.22); ctx.stroke(); }
  const P = { 1: [[1, 1]], 2: [[0, 0], [2, 2]], 3: [[0, 0], [1, 1], [2, 2]], 4: [[0, 0], [2, 0], [0, 2], [2, 2]], 5: [[0, 0], [2, 0], [1, 1], [0, 2], [2, 2]], 6: [[0, 0], [0, 1], [0, 2], [2, 0], [2, 1], [2, 2]] }[v];
  ctx.fillStyle = DIE_COLS[v - 1]; for (const [p, q] of P) { ctx.beginPath(); ctx.arc(-s / 2 + s * (0.27 + p * 0.23), -s / 2 + s * (0.25 + q * 0.22), s * 0.085, 0, 6.28); ctx.fill(); }
  ctx.restore();
  if (held) text(ctx, 'HELD', x + s / 2, y + s + 14, 11, '#ffd23f', 'center', 900);
}
game2d({
  id: 'dicefive', title: 'Dice Five', useR: true,
  keys: '[Space] / [R] roll · [1] – [5] hold dice · [↑] [↓] / [W] [S] pick box · [←] [→] switch column · [Enter] score',
  howto: 'Roll five dice up to 3 times per turn — tap dice to hold them between rolls. Then tap an empty box to score it. Fill all 13 boxes; 63+ in the top half earns +35. Keys: Space roll, 1–5 hold, ↑↓ pick, Enter score. Scoring 25+ in a box earns a Lucky roll — a free 4th roll on a later turn.',
  init(G) {
    G_ = G;
    G.onTap((x, y) => {
      if (!S || !lay) return;
      const b = btnHit(x, y); if (b === 'roll') return rollDice();
      for (let i = 0; i < 5; i++) { const d = dieAt(i); if (x > d.x && x < d.x + d.s && y > d.y - 6 && y < d.y + d.s + 18) { if (S.rolls) { S.hold[i] ^= 1; G.fx.sfx('select'); } return; } }
      for (let i = 0; i < 13; i++) { const r = rowRect(i); if (x > r.x && x < r.x + r.w && y > r.y && y < r.y + r.h) { cur = i; choose(i); return; } }
    });
    G.onMove((x, y) => { if (!lay) return; for (let i = 0; i < 13; i++) { const r = rowRect(i); if (x > r.x && x < r.x + r.w && y > r.y && y < r.y + r.h) cur = i; } });
  },
  onKey(G, e) {
    if (!S) return;
    if (/^Digit[1-5]$/.test(e.code)) { const i = +e.code[5] - 1; if (S.rolls) { S.hold[i] ^= 1; G.fx.sfx('select'); } }
    else if (e.code === 'Space' || e.code === 'KeyR') { e.preventDefault(); rollDice(); }
    else if (e.code === 'Enter') { e.preventDefault(); choose(cur); }
    else if (/^Arrow|^Key[WASD]$/.test(e.code)) {
      const dir = e.code === 'ArrowDown' || e.code === 'KeyS' ? 1 : e.code === 'ArrowUp' || e.code === 'KeyW' ? -1 : 0; G.fx.sfx('step');
      if (dir) cur = (cur + dir + 13) % 13; else cur = cur < 6 ? Math.min(12, cur + 6) : Math.max(0, cur - 6);
    }
  },
  start(G) { newGame(); cur = 6; lucky = 0; usedLucky = false; FX.parts.length = 0; FX.pops.length = 0; G.setScore(0); window.__dbg = { turn: 1, total: 0, filled: 0 }; window.__t = { roll: rollDice, choose, best() { let b = -1, bv = -1e9; CATS.forEach((c, i) => { if (S.sc[c.k] == null) { const v = c.f(S.dice) - (i >= 6 ? 3 : 0); if (v > bv) { bv = v; b = i; } } }); return b; } }; },
  update(G, dt) {
    fxUpdate(dt); if (!S) return; S.flash = Math.max(0, S.flash - dt);
    for (let i = 0; i < 5; i++) if (S.anim[i] > 0) { S.anim[i] -= dt; S.face[i] = S.anim[i] > 0 ? 1 + Math.floor(Math.random() * 6) : S.dice[i]; if (S.anim[i] <= 0) { const d = dieAt(i); burst(d.x + d.s / 2, d.y + d.s, '#ffffff', 4, 60); } }
  },
  draw(G, ctx, t) {
    backdrop(G, ctx, t, '#3a1240', '#0d0616', ['#ff4f6a', '#ffd23f', '#3d7bff', '#3fd65a']);
    btnReset(); if (!S) return;
    const L = layout(G);
    ctx.save(); if (FX.shake) ctx.translate((Math.random() - 0.5) * 6, (Math.random() - 0.5) * 6);
    // felt tray
    const tg = ctx.createLinearGradient(0, L.dy - 14, 0, L.dy + L.ds + 26); tg.addColorStop(0, '#1f7a52'); tg.addColorStop(1, '#145238');
    ctx.fillStyle = '#0c3826'; rr(ctx, L.x0 - 8, L.dy - 12, L.W + 16, L.ds + 42, 18); ctx.fill(); ctx.fillStyle = tg; rr(ctx, L.x0 - 6, L.dy - 10, L.W + 12, L.ds + 36, 16); ctx.fill();
    for (let i = 0; i < 5; i++) { const d = dieAt(i); drawDie(ctx, d.x, d.y, d.s, S.anim[i] > 0 ? S.face[i] : S.dice[i], !!S.hold[i] && S.rolls > 0, t, S.anim[i], i); }
    if (!S.rolls) text(ctx, 'Roll to start turn ' + S.turn, G.W / 2, L.dy + L.ds / 2, 18, 'rgba(255,255,255,.85)', 'center', 900);
    // roll button + pips
    const luckyOk = S.rolls >= 3 && lucky > 0 && !usedLucky, canRoll = !S.done && (S.rolls < 3 || luckyOk) && !S.anim.some(a => a > 0);
    const bw = Math.min(220, L.W * 0.55);
    button(ctx, 'roll', G.W / 2 - bw / 2, L.by, bw, L.bh, S.rolls === 0 ? 'ROLL' : S.rolls < 3 ? 'ROLL AGAIN' : luckyOk ? `LUCKY ROLL (${lucky})` : 'PICK A BOX', S.rolls < 3 ? PAL.hot : luckyOk ? PAL.purple : PAL.panel2, canRoll, 18);
    for (let k = 0; k < 3; k++) { ctx.fillStyle = k < 3 - S.rolls ? '#ffd23f' : 'rgba(255,255,255,.18)'; ctx.beginPath(); ctx.arc(G.W / 2 + bw / 2 + 18 + k * 14, L.by + L.bh / 2, 5, 0, 6.28); ctx.fill(); }
    text(ctx, 'Turn ' + Math.min(13, S.turn) + '/13', L.x0 + 4, L.by + L.bh / 2, 13, PAL.muted, 'left', 800);
    // score card
    const cw = (L.W - 10) / 2;
    for (let col = 0; col < 2; col++) {
      const x = L.x0 + col * (cw + 10), h = 28 + (col ? 7 : 7) * L.rh + 6;
      ctx.fillStyle = 'rgba(12,16,34,.82)'; rr(ctx, x - 4, L.cardY - 4, cw + 8, h, 14); ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,.08)'; ctx.lineWidth = 1; rr(ctx, x - 4, L.cardY - 4, cw + 8, h, 14); ctx.stroke();
      text(ctx, col ? 'BOTTOM' : 'TOP', x + 8, L.cardY + 12, 12, col ? PAL.pink : PAL.cool, 'left', 900);
      if (!col) text(ctx, upper() + '/63', x + cw - 8, L.cardY + 12, 12, upper() >= 63 ? PAL.green : PAL.muted, 'right', 900);
    }
    CATS.forEach((c, i) => {
      const r = rowRect(i), done = S.sc[c.k] != null, pv = preview(c), sel = i === cur && !done && S.rolls > 0;
      const fl = S.lastCat === c.k && S.flash > 0;
      ctx.fillStyle = fl ? `rgba(255,210,63,${0.35 * S.flash})` : sel ? 'rgba(255,255,255,.14)' : done ? 'rgba(255,255,255,.03)' : 'rgba(255,255,255,.07)';
      rr(ctx, r.x, r.y, r.w, r.h, 9); ctx.fill();
      if (sel) { ctx.strokeStyle = PAL.yel; ctx.lineWidth = 2; rr(ctx, r.x, r.y, r.w, r.h, 9); ctx.stroke(); }
      if (i < 6) { const s2 = Math.min(20, r.h * 0.6); drawMini(ctx, r.x + 6, r.y + (r.h - s2) / 2, s2, i + 1); }
      const tx = i < 6 ? r.x + 32 : r.x + 8, small = r.w < 170;
      text(ctx, c.n, tx, r.y + r.h / 2 - (c.h && !small && r.h > 38 ? 6 : 0), small ? 13 : 14, done ? PAL.muted : '#fff', 'left', 800);
      if (c.h && !small && r.h > 38) text(ctx, c.h, tx, r.y + r.h / 2 + 9, 10, PAL.muted, 'left', 600);
      if (done) text(ctx, String(S.sc[c.k]), r.x + r.w - 10, r.y + r.h / 2, 16, S.sc[c.k] ? '#fff' : PAL.muted, 'right', 900);
      else if (pv != null) text(ctx, String(pv), r.x + r.w - 10, r.y + r.h / 2, 16, pv ? PAL.yel : 'rgba(255,255,255,.3)', 'right', 900);
    });
    // totals row under top column
    const r6 = rowRect(5), ty = r6.y + L.rh;
    ctx.fillStyle = 'rgba(63,214,90,.12)'; rr(ctx, r6.x, ty, r6.w, L.rh - 5, 9); ctx.fill();
    text(ctx, 'Top bonus', r6.x + 8, ty + (L.rh - 5) / 2, 13, PAL.green, 'left', 800); text(ctx, upperBonus() ? '+35' : '—', r6.x + r6.w - 10, ty + (L.rh - 5) / 2, 15, upperBonus() ? PAL.green : PAL.muted, 'right', 900);
    const gy = L.cardY + 28 + 7 * L.rh + 12;
    text(ctx, 'Total ' + grand() + (S.bonus5 ? '  (incl. +' + S.bonus5 + ' bonus)' : ''), G.W / 2, Math.min(G.H - 16, gy + 6), 18, '#fff', 'center', 900);
    fxDraw(ctx); ctx.restore();
  },
});
function drawMini(ctx, x, y, s, v) {
  block(ctx, x, y, s, s, '#f6f7ff', s * 0.22);
  const P = { 1: [[1, 1]], 2: [[0, 0], [2, 2]], 3: [[0, 0], [1, 1], [2, 2]], 4: [[0, 0], [2, 0], [0, 2], [2, 2]], 5: [[0, 0], [2, 0], [1, 1], [0, 2], [2, 2]], 6: [[0, 0], [0, 1], [0, 2], [2, 0], [2, 1], [2, 2]] }[v];
  ctx.fillStyle = DIE_COLS[v - 1]; for (const [p, q] of P) { ctx.beginPath(); ctx.arc(x + s * (0.27 + p * 0.23), y + s * (0.25 + q * 0.22), s * 0.08, 0, 6.28); ctx.fill(); }
}
