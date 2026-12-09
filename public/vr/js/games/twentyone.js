// Twenty-One — beat the house dealer to 21 without busting. Play points only (no real money). 10 rounds, score = chips left.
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

const ROUNDS = 10, START = 1000, CHIPS = [10, 25, 50, 100], CHC = { 10: '#3d7bff', 25: '#3fd65a', 50: '#ff4f6a', 100: '#1d2340' };
let streak = 0, shoe = [], phase = 'bet', bank = START, bet = 0, lastBet = 50, round = 0, hands = [], hi = 0, dealer = [], hole = true, q = [], qT = 0, msg = '', msgC = '#fff', msgT = 0, L = null, results = [], flyIn = {};
const val = id => { const r = id % 13; return r === 0 ? 11 : r >= 9 ? 10 : r + 1; };
function total(cs) { let t = 0, a = 0; for (const c of cs) { const v = val(c); t += v; if (v === 11) a++; } while (t > 21 && a) { t -= 10; a--; } return { t, soft: a > 0 }; }
const isBJ = cs => cs.length === 2 && total(cs).t === 21;
function newShoe() { shoe = shuffle([...Array(52 * 6).keys()].map(i => i % 52)); }
function take() { if (shoe.length < 80) { newShoe(); say('Fresh shoe shuffled', '#cfe8ff'); } return shoe.pop(); }
function say(s, c = '#fff') { msg = s; msgC = c; msgT = 2.2; }
const later = (d, f) => q.push({ d, f });
function deal() {
  if (phase !== 'bet' || q.length || bet <= 0 || bet > bank) return; G_.fx.sfx('select'); bank -= bet; lastBet = bet; round++; hands = [{ cs: [], bet, done: false, dbl: false }]; dealer = []; hole = true; hi = 0; results = []; phase = 'deal';
  later(0.25, () => card(hands[0].cs)); later(0.25, () => card(dealer)); later(0.25, () => card(hands[0].cs)); later(0.25, () => card(dealer));
  later(0.3, () => {
    const pb = isBJ(hands[0].cs), db = isBJ(dealer);
    if (pb || db) { hole = false; finish(); } else { phase = 'player'; }
  });
}
function card(arr) { const id = take(); arr.push(id); flyIn[arr.length + ':' + (arr === dealer ? 'd' : hands.indexOf(hands.find(h => h.cs === arr)))] = 0; }
function hit() { if (phase !== 'player' || q.length) return; const h = hands[hi]; card(h.cs); G_.fx.sfx('tap'); const t = total(h.cs).t; if (t > 21) { say('Bust!', '#ff4f6a'); FX.shake = 0.15; G_.fx.sfx('hurt'); G_.fx.buzz(40); later(0.5, nextHand); } else if (t === 21) later(0.35, nextHand); }
function stand() { if (phase !== 'player' || q.length) return; nextHand(); }
function canDouble() { const h = hands[hi]; return phase === 'player' && h && h.cs.length === 2 && bank >= h.bet && !q.length; }
function canSplit() { const h = hands[hi]; return phase === 'player' && hands.length === 1 && h.cs.length === 2 && val(h.cs[0]) === val(h.cs[1]) && bank >= h.bet && !q.length; }
function double() { if (!canDouble()) return; const h = hands[hi]; bank -= h.bet; h.bet *= 2; h.dbl = true; card(h.cs); if (total(h.cs).t > 21) { say('Bust!', '#ff4f6a'); FX.shake = 0.15; } later(0.55, nextHand); }
function split() { if (!canSplit()) return; const h = hands[0]; bank -= h.bet; const b = { cs: [h.cs.pop()], bet: h.bet, done: false, split: true }; h.split = true; hands.push(b); later(0.25, () => card(h.cs)); later(0.25, () => card(b.cs)); later(0.1, () => { if (val(h.cs[0]) === 11) { hi = 1; nextHand(); } }); }
function nextHand() { hands[hi].done = true; if (hi < hands.length - 1) { hi++; if (total(hands[hi].cs).t === 21) later(0.3, nextHand); return; } dealerPlay(); }
function dealerPlay() {
  phase = 'dealer'; later(0.45, () => { hole = false; });
  const live = hands.some(h => total(h.cs).t <= 21);
  const stepD = () => { const d = total(dealer); if (live && (d.t < 17)) { later(0.55, () => { card(dealer); stepD(); }); } else later(0.5, finish); };
  later(0.1, stepD);
}
function finish() {
  phase = 'settle'; hole = false; const d = total(dealer).t, dbj = isBJ(dealer); let net = 0;
  results = hands.map(h => { const t = total(h.cs).t, bj = isBJ(h.cs) && !h.split; let r, pay = 0;
    if (t > 21) r = 'Bust'; else if (bj && !dbj) { r = 'Twenty-One!'; pay = h.bet * 2.5; } else if (dbj && !bj) r = 'House 21'; else if (bj && dbj) { r = 'Push'; pay = h.bet; }
    else if (d > 21) { r = 'Win'; pay = h.bet * 2; } else if (t > d) { r = 'Win'; pay = h.bet * 2; } else if (t === d) { r = 'Push'; pay = h.bet; } else r = 'Lose';
    bank += pay; net += pay - h.bet; return r; });
  if (net > 0) { streak++; const bonus = streak >= 2 ? Math.min(100, (streak - 1) * 10) : 0; if (bonus) { bank += bonus; net += bonus; G_.fx.combo(streak); G_.fx.toast(`Hot streak ×${streak}: +${bonus} bonus chips`); } G_.fx.sfx(results.includes('Twenty-One!') ? 'power' : 'coin'); if (results.includes('Twenty-One!')) G_.fx.flash('#ffd23f', 0.3);
    say(`+${net} chips!`, '#3fd65a'); if (L) for (let k = 0; k < 3; k++) burst(G_.W / 2 + (k - 1) * 60, L.py, '#ffd23f', 14, 200); } else if (net < 0) { streak = 0; G_.fx.sfx('lose'); say(`${net} chips`, '#ff4f6a'); } else say('Push — bet back', '#cfe8ff');
  bank = Math.round(bank);
  later(1.6, () => { if (round >= ROUNDS || bank < CHIPS[0]) { const sc = bank; phase = 'end'; G_.over(sc, bank < CHIPS[0] ? 'Out of chips!' : `Table closed — ${sc} chips`); } else { phase = 'bet'; bet = Math.min(lastBet, bank); hands = []; dealer = []; } });
}
function lay(G) { const cw = Math.min(78, G.W / 5.6), ch = cw * 1.42; return (L = { cw, ch, dy: G.top + 64, py: G.H * 0.5 + 10, cy: G.H - 150 }); }
function chip(ctx, x, y, r, v, n = 1) {
  for (let k = 0; k < n; k++) { const yy = y - k * r * 0.22, c = CHC[v];
    ctx.fillStyle = shade(c, 0.6); ctx.beginPath(); ctx.ellipse(x, yy + r * 0.18, r, r * 0.55, 0, 0, 6.2832); ctx.fill(); ctx.fillRect(x - r, yy, r * 2, r * 0.18);
    ctx.fillStyle = c; ctx.beginPath(); ctx.ellipse(x, yy, r, r * 0.55, 0, 0, 6.2832); ctx.fill();
    ctx.strokeStyle = '#fff'; ctx.lineWidth = r * 0.16; ctx.setLineDash([r * 0.35, r * 0.35]); ctx.beginPath(); ctx.ellipse(x, yy, r * 0.82, r * 0.44, 0, 0, 6.2832); ctx.stroke(); ctx.setLineDash([]);
    if (k === n - 1) text(ctx, String(v), x, yy, r * 0.6, '#fff', 'center', 900); }
}
function chipStack(ctx, x, y, amt, r) { let left = amt; const cols = []; for (const v of [100, 50, 25, 10]) { const n = Math.min(8, Math.floor(left / v)); if (n) { cols.push([v, n]); left -= n * v; } } cols.forEach(([v, n], i) => chip(ctx, x + (i - (cols.length - 1) / 2) * r * 2.3, y, r, v, n)); }
function handRow(ctx, cs, x, y, hideSecond, key, t) {
  const { cw, ch } = L, gap = Math.min(cw * 0.6, 260 / Math.max(1, cs.length));
  cs.forEach((id, i) => { const fk = (i + 1) + ':' + key, f = flyIn[fk]; let cx = x + i * gap, cy = y; if (f != null && f < 1) { const e = 1 - Math.pow(1 - f, 3); cx = G_.W - 40 + (cx - G_.W + 40) * e; cy = L.dy - 30 + (cy - L.dy + 30) * e; }
    if (hideSecond && i === 1) cardBack(ctx, cx, cy, cw, ch, '#b03a3a'); else cardFace(ctx, cx, cy, cw, ch, RANKS[id % 13], SUITS[(id / 13) | 0]); });
  return x + (cs.length - 1) * gap + cw;
}
function pill(ctx, s, x, y, c) { ctx.font = '900 15px system-ui,sans-serif'; const w = ctx.measureText(s).width + 20; ctx.fillStyle = 'rgba(8,10,24,.82)'; rr(ctx, x - w / 2, y - 13, w, 26, 13); ctx.fill(); ctx.strokeStyle = c; ctx.lineWidth = 2; rr(ctx, x - w / 2, y - 13, w, 26, 13); ctx.stroke(); text(ctx, s, x, y, 15, c, 'center', 900); }
game2d({
  id: 'twentyone', title: 'Twenty-One',
  howto: 'Get closer to 21 than the House without going over. Tap chips to bet, then Deal. Hit, Stand, Double or Split. 10 rounds, 1000 play chips (just points). Most chips wins!<br>Win rounds in a row for a <b>hot streak</b> bonus.',
  keys: 'Bet: [←] [→] ±10 · [↑] [↓] ±50 · [C] clear · [X] max · [Space] deal — Hand: [H] / [Space] hit · [S] stand · [D] double · [P] split',
  init(G) {
    G_ = G;
    G.onTap((x, y) => { const id = btnHit(x, y); if (!id) return;
      if (phase === 'bet') { if (id.startsWith('chip')) { const v = +id.slice(4); if (bet + v <= bank) { bet += v; burst(x, y, CHC[v], 6, 60); } } if (id === 'clear') bet = 0; if (id === 'deal') deal(); if (id === 'max') bet = Math.min(bank, 500); }
      if (id === 'hit') hit(); if (id === 'stand') stand(); if (id === 'double') double(); if (id === 'split') split(); });
    G.onPress(k => { if (phase === 'bet') { if (k === 'right' && bet + 10 <= bank) bet += 10; if (k === 'left') bet = Math.max(0, bet - 10); if (k === 'up' && bet + 50 <= bank) bet += 50; if (k === 'down') bet = Math.max(0, bet - 50); if (k === 'act') deal(); return; }
      if (k === 'up' || k === 'act') hit(); if (k === 'down') stand(); if (k === 'right') double(); if (k === 'left') split(); });
  },
  onKey(G, e) { const k = e.key.toLowerCase(); if (k === 'h') hit(); if (k === 's') stand(); if (k === 'd') { if (phase === 'bet') deal(); else double(); } if (k === 'p') split(); if (phase === 'bet' && !q.length) { if (k === 'c') bet = 0; if (k === 'x') bet = Math.min(bank, 500); } },
  start(G) { streak = 0; bank = START; bet = 50; lastBet = 50; round = 0; hands = []; dealer = []; phase = 'bet'; q = []; results = []; msg = ''; flyIn = {}; newShoe(); FX.parts.length = 0; G.setScore(bank, bank + ' chips'); },
  update(G, dt) {
    fxUpdate(dt); msgT = Math.max(0, msgT - dt); for (const k in flyIn) { flyIn[k] += dt * 4; if (flyIn[k] > 1) delete flyIn[k]; }
    if (q.length) { qT += dt; if (qT >= q[0].d) { qT = 0; const s = q.shift(); s.f(); } }
    G.setScore(bank, bank + ' chips');
    window.__dbg = { phase, bank, bet, round, hands: hands.map(h => total(h.cs).t), dealer: hole ? '?' : total(dealer).t, q: q.length };
  },
  draw(G, ctx, t) {
    const g = ctx.createRadialGradient(G.W / 2, G.H * 0.35, 30, G.W / 2, G.H * 0.4, Math.max(G.W, G.H) * 0.8); g.addColorStop(0, '#1c7a4e'); g.addColorStop(0.6, '#0d4a2f'); g.addColorStop(1, '#05170f'); ctx.fillStyle = g; ctx.fillRect(0, 0, G.W, G.H);
    ctx.globalAlpha = 0.05; ctx.fillStyle = '#ffffff'; for (let yy = 0; yy < G.H; yy += 18) for (let xx = (yy / 18 % 2) * 9; xx < G.W; xx += 18) ctx.fillRect(xx, yy, 2, 2); ctx.globalAlpha = 1;
    btnReset(); if (G.state !== 'play') return; lay(G); const { cw, ch, dy, py, cy } = L;
    { const sg = ctx.createRadialGradient(G.W / 2, py + ch / 2, 10, G.W / 2, py + ch / 2, G.W * 0.45); sg.addColorStop(0, 'rgba(255,240,180,.10)'); sg.addColorStop(1, 'rgba(0,0,0,0)'); ctx.fillStyle = sg; ctx.fillRect(0, 0, G.W, G.H); }
    // table arc + rail
    ctx.strokeStyle = 'rgba(255,210,63,.35)'; ctx.lineWidth = 3; ctx.beginPath(); ctx.ellipse(G.W / 2, G.top - 40, G.W * 0.7, py - 46 - (G.top - 40), 0, 0.15, Math.PI - 0.15); ctx.stroke();
    text(ctx, 'HOUSE STANDS ON SOFT 17 · TWENTY-ONE PAYS 3 TO 2', G.W / 2, dy - 22, Math.min(12, G.W / 34), 'rgba(255,210,63,.55)', 'center', 800);
    // shoe
    block(ctx, G.W - 64, dy - 52, 52, 40, '#4a3526', 8); cardBack(ctx, G.W - 56, dy - 48, 34, 26, '#b03a3a');
    // House (machine dealer)
    const robX = 28, robY = dy + 10; block(ctx, robX - 16, robY - 16, 32, 26, '#8b97b8', 6); ctx.fillStyle = '#21d4c4'; ctx.fillRect(robX - 9, robY - 8, 6, 6); ctx.fillRect(robX + 3, robY - 8, 6, 6); ctx.fillStyle = '#1d2340'; ctx.fillRect(robX - 6, robY + 2, 12, 3); ctx.fillStyle = '#ffd23f'; ctx.fillRect(robX - 1.5, robY - 24, 3, 8);
    text(ctx, 'House', robX, robY + 22, 12, '#cfe8d8', 'center', 800);
    if (dealer.length) { const w = cw + Math.min(cw * 0.6, 260 / dealer.length) * (dealer.length - 1); handRow(ctx, dealer, G.W / 2 - w / 2, dy, hole, 'd', t); const tt = hole ? total([dealer[0]]).t : total(dealer).t; pill(ctx, hole ? String(tt) : (tt > 21 ? 'Bust ' + tt : String(tt)), G.W / 2, dy + ch + 18, tt > 21 && !hole ? '#ff4f6a' : '#fff'); }
    // player hands
    hands.forEach((h, k) => { const n = hands.length, span = G.W / n, cx = span * (k + 0.5), w = cw + Math.min(cw * 0.6, 260 / h.cs.length) * (h.cs.length - 1), x = Math.max(6, cx - w / 2);
      if (n > 1 && phase === 'player' && k === hi) { ctx.strokeStyle = `rgba(33,212,196,${0.6 + 0.3 * Math.sin(t * 5)})`; ctx.lineWidth = 3; rr(ctx, x - 8, py - 8, w + 16, ch + 16, 12); ctx.stroke(); }
      handRow(ctx, h.cs, x, py, false, k, t); const tt = total(h.cs); if (h.cs.length) pill(ctx, (tt.t > 21 ? 'Bust ' : '') + (tt.soft && tt.t < 21 ? 'soft ' : '') + tt.t + (results[k] ? ' · ' + results[k] : ''), cx, py + ch + 18, results[k] ? (/Win|Twenty/.test(results[k]) ? '#3fd65a' : results[k] === 'Push' ? '#cfe8ff' : '#ff4f6a') : tt.t > 21 ? '#ff4f6a' : '#21d4c4');
      chipStack(ctx, cx, py - 18, h.bet, 10); });
    // HUD
    text(ctx, `Round ${Math.min(ROUNDS, round + (phase === 'bet' ? 1 : 0))}/${ROUNDS}`, 14, G.top + 14, 14, '#cfe8d8', 'left', 800);
    if (streak >= 1) { ctx.save(); ctx.shadowColor = '#ff7a1a'; ctx.shadowBlur = 8 + 6 * Math.sin(t * 5); text(ctx, `Streak ${streak}`, 14, G.top + 34, 14, '#ffb24a', 'left', 900); ctx.restore(); }
    // controls
    const bw = Math.min(110, (G.W - 50) / 4), by = cy + 40;
    if (phase === 'bet') {
      text(ctx, 'Place your bet', G.W / 2, py + 10, 22, '#fff', 'center', 900); if (bet) chipStack(ctx, G.W / 2, py + ch * 0.6, bet, 14); text(ctx, bet + ' chips', G.W / 2, py + ch * 0.6 + 34, 16, '#ffd23f', 'center', 900);
      const r = Math.min(26, G.W / 16); CHIPS.forEach((v, i) => { const x = G.W / 2 + (i - 1.5) * r * 2.8, y = cy; ctx.globalAlpha = bet + v <= bank ? 1 : 0.35; chip(ctx, x, y, r, v); ctx.globalAlpha = 1; BTN.push({ id: 'chip' + v, x: x - r, y: y - r, w: r * 2, h: r * 1.6 }); });
      button(ctx, 'clear', G.W / 2 - bw * 1.5 - 10, by, bw, 44, 'Clear', '#3a4270', bet > 0); button(ctx, 'max', G.W / 2 - bw / 2, by, bw, 44, 'Max', '#3a4270', bank > 0); button(ctx, 'deal', G.W / 2 + bw / 2 + 10, by, bw, 44, 'Deal', '#ff7a1a', bet > 0 && bet <= bank);
    } else if (phase === 'player') {
      const on = !q.length; button(ctx, 'hit', G.W / 2 - bw * 2 - 15, by, bw, 48, 'Hit', '#3fd65a', on); button(ctx, 'stand', G.W / 2 - bw - 5, by, bw, 48, 'Stand', '#ff4f6a', on); button(ctx, 'double', G.W / 2 + 5, by, bw, 48, 'Double', '#3d7bff', canDouble()); button(ctx, 'split', G.W / 2 + bw + 15, by, bw, 48, 'Split', '#b05cff', canSplit());
      if (!('ontouchstart' in window)) text(ctx, 'H hit · S stand · D double · P split', G.W / 2, by + 64, 12, '#9fc7b2', 'center', 700);
    }
    // bank
    chip(ctx, 26, G.H - 26, 13, 100); text(ctx, bank + ' chips', 46, G.H - 27, 16, '#ffd23f', 'left', 900);
    fxDraw(ctx);
    if (msgT > 0) { ctx.globalAlpha = Math.min(1, msgT * 2); pill(ctx, msg, G.W / 2, (dy + ch + py) / 2 + 6, msgC); ctx.globalAlpha = 1; }
  },
});
window.__t = { st: () => window.__dbg, deal: () => deal(), hit: () => hit(), stand: () => stand(), setBet: v => { bet = v; } };
