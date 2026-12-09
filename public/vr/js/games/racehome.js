// Race Home — roll the die, march your 4 pawns round the loop and up your lane to the house. Bump rivals back to their yard. Play a real person online or the Bot.
import { game2d, block, rr, text, shade, PAL } from '../vr2d.js?v=1';
import { duelMenu } from '../duel.js?v=1';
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

// ---- turn-based duel glue ----
// R = { init(seed, rng) -> state, apply(s, mv) -> bool (validates mv.p), result(s) -> null|{w:0|1|-1}, ai(s, level, p) -> mv, toMove(s) -> 0|1|-1 }
// cb = { onStart(), onMove(mv), onEnd(res) }
function duelKit(o) {
  const K = { mode: null, me: 0, opp: 'Bot', level: 1, s: null, hist: [], seed: 1, d: null, ended: false, armed: false, aiBusy: false, lastMove: null, pending: false, menu: null };
  const lv = o.levels || ['Easy', 'Medium', 'Hard'];
  let lvOv = null;
  function levelPick() {
    if (lv.length === 1) { K.level = 0; K.mode = 'bot'; K.opp = 'Bot'; K.d = null; K.seed = (Math.random() * 2 ** 31) | 0; K.me = o.botFirst ? (Math.random() < 0.5 ? 0 : 1) : 0; go(); return; }
    if (!lvOv) { lvOv = document.createElement('div'); lvOv.className = 'dl-ov'; document.body.appendChild(lvOv); }
    lvOv.classList.remove('hide');
    lvOv.innerHTML = `<div class="dl-p"><h2>Play vs Bot</h2><p>Pick how tough the Bot plays.</p>${lv.map((l, i) => `<button class="dl-b ${i === lv.length - 1 ? 'dl-bt' : i ? 'dl-pl' : 'dl-s'}" data-l="${i}">${l}</button>`).join('')}<button class="dl-b dl-s" id="lvX" style="margin-top:16px">Back</button></div>`;
    lvOv.querySelectorAll('[data-l]').forEach(b => b.onclick = () => { lvOv.classList.add('hide'); K.level = +b.dataset.l; K.mode = 'bot'; K.opp = 'Bot'; K.d = null; K.seed = (Math.random() * 2 ** 31) | 0; K.me = o.botFirst ? (Math.random() < 0.5 ? 0 : 1) : 0; go(); });
    lvOv.querySelector('#lvX').onclick = () => { lvOv.classList.add('hide'); K.menu.show(); };
  }
  const go = () => { K.armed = true; document.getElementById('go').click(); };
  K.levelName = () => lv[K.level];
  K.init = G => {
    G_ = G;
    K.menu = duelMenu({
      game: o.id, title: o.title,
      onBot() { K.menu.setTag('You vs Bot'); levelPick(); },
      onOnline(d) { K.mode = 'online'; K.d = d; K.opp = d.opp || 'Player'; K.ended = false;
        if (d.side === 0) { K.seed = (Math.random() * 2 ** 31) | 0; K.me = Math.random() < 0.5 ? 0 : 1; go(); d.send({ start: { seed: K.seed, p1: 1 - K.me } }); }
        else { K.started1 = false; d.send({ hello: 1 }); K.helloT = setInterval(() => { if (K.started1 || K.d !== d) clearInterval(K.helloT); else d.send({ hello: 1 }); }, 1500); } },
      onMsg(d, m) { onMsg(d, m); },
      onOppLeft() { if (K.mode !== 'online') return; K.d = null; if (G.state === 'play' && !K.ended) { K.ended = true; o.onEnd && o.onEnd({ w: K.me, left: true }); G.over(getWins(o.id), 'Opponent left'); setTimeout(() => { if (G.state !== 'play') K.menu.show(); }, 2200); } },
    });
    window.__t = Object.assign(window.__t || {}, { auto(l = 1) { if (!K.myTurn()) return false; const mv = o.R.ai(structuredClone(K.s), l, K.me); return mv ? K.play(mv) : false; } });
    window.__duel = { K, st: () => ({ mode: K.mode, side: K.d && K.d.side, me: K.me, n: K.hist.length, turn: K.s && o.R.toMove(K.s), res: K.s && o.R.result(K.s), state: G.state, ended: K.ended }) };
  };
  K.start = G => {
    if (!K.armed) { G.state = 'menu'; const ov = document.querySelector('.dl-ov'); if (ov && ov.classList.contains('hide')) K.menu.show(); return false; }
    K.armed = false; K.ended = false; K.aiBusy = false; K.pending = false; K.lastMove = null; FX.parts.length = 0; FX.pops.length = 0;
    reset(); G.setScore(getWins(o.id), 'Wins ' + getWins(o.id)); return true;
  };
  function reset() { K.hist = []; K.s = o.R.init(K.seed, rngOf(K.seed)); o.onStart && o.onStart(); }
  function commit(mv) { K.hist.push(mv); K.lastMove = mv; o.onMove && o.onMove(mv); checkEnd(); }
  function checkEnd() {
    const r = o.R.result(K.s); if (!r || K.ended) return; K.ended = true;
    const G = G_, win = r.w === K.me; let n = getWins(o.id); if (win) n = addWin(o.id);
    o.onEnd && o.onEnd(r);
    const msg = r.msg || (r.w === -1 ? 'Draw!' : win ? (K.mode === 'bot' ? 'You beat the Bot!' : `You beat ${K.opp}!`) : (K.mode === 'bot' ? 'Bot wins' : `${K.opp} wins`));
    setTimeout(() => { if (G.state === 'play') { G.setScore(n, 'Wins ' + n); G.over(n, msg); } }, o.endDelay ?? 1400);
    if (K.mode === 'online') setTimeout(() => { try { K.menu._net && K.menu._net.close(); } catch { } }, 4000);
  }
  K.myTurn = () => K.s && !K.ended && !K.pending && (o.R.toMove(K.s) === K.me || o.R.toMove(K.s) === -1) && G_.state === 'play';
  K.turn = () => K.s ? o.R.toMove(K.s) : 0;
  K.isMine = p => p === K.me;
  K.canPlay = mv => { if (!K.s) return false; const c = structuredClone(K.s); return o.R.apply(c, { ...mv, p: K.me }); };
  // local player makes a move; returns true if accepted (or sent)
  K.play = mv => {
    if (!K.s || K.ended || G_.state !== 'play') return false;
    mv = { ...mv, p: K.me };
    if (K.mode === 'online' && K.d && K.d.side === 1) { if (!K.canPlay(mv) || K.pending) return false; K.pending = true; K.d.send({ try: mv, n: K.hist.length }); return true; }
    if (!o.R.apply(K.s, mv)) return false;
    commit(mv); if (K.mode === 'online' && K.d) K.d.send({ mv, n: K.hist.length });
    return true;
  };
  function onMsg(d, m) {
    if (K.mode !== 'online' || d !== K.d) return;
    if (d.side === 0) {
      if (m.hello && G_.state === 'play') d.send({ start: { seed: K.seed, p1: 1 - K.me }, hist: K.hist });
      if (m.need) d.send({ sync: { seed: K.seed, p1: 1 - K.me, hist: K.hist } });
      if (m.try && !K.ended) { const mv = { ...m.try, p: 1 - K.me }; if (o.R.apply(K.s, mv)) { commit(mv); d.send({ mv, n: K.hist.length }); } else d.send({ rej: 1, sync: { seed: K.seed, p1: 1 - K.me, hist: K.hist } }); }
    } else {
      if (m.start && !K.started1) { K.started1 = true; K.seed = m.start.seed; K.me = m.start.p1; go(); if (m.hist && m.hist.length) replay(m.hist); return; }
      if (m.sync) { K.pending = false; if (!K.started1) { K.started1 = true; K.seed = m.sync.seed; K.me = m.sync.p1; go(); } replay(m.sync.hist); return; }
      if (m.mv) { if (m.n !== K.hist.length + 1) { d.send({ need: 1 }); return; } if (m.mv.p === K.me) K.pending = false; if (o.R.apply(K.s, m.mv)) commit(m.mv); else d.send({ need: 1 }); }
    }
  }
  function replay(h) { K.seed = K.seed; reset(); K.ended = false; for (const mv of h) { o.R.apply(K.s, mv); K.hist.push(mv); K.lastMove = mv; } o.onSync && o.onSync(); checkEnd(); }
  // bot driver: call every frame from update
  K.update = (G, dt) => {
    if (K.mode !== 'bot' || K.ended || !K.s || K.aiBusy) return;
    const tm = o.R.toMove(K.s); if (tm !== 1 - K.me && !(tm === -1 && o.R.botPending && o.R.botPending(K.s, 1 - K.me))) return;
    K.aiBusy = true;
    setTimeout(() => {
      if (K.ended || K.mode !== 'bot' || G.state !== 'play') { K.aiBusy = false; return; }
      const mv = o.R.ai(structuredClone(K.s), K.level, 1 - K.me);
      if (mv) { mv.p = 1 - K.me; if (o.R.apply(K.s, mv)) commit(mv); }
      K.aiBusy = false;
    }, o.aiDelay ?? 420);
  };
  // two player pills
  K.bar = (ctx, G, y, cols = [PAL.cool, PAL.hot], icons) => {
    const w = Math.min(170, (G.W - 36) / 2), h = 38, t = K.s ? o.R.toMove(K.s) : 0;
    const names = [K.me === 0 ? 'You' : K.opp, K.me === 1 ? 'You' : K.opp];
    for (let p = 0; p < 2; p++) {
      const x = p === 0 ? G.W / 2 - w - 6 : G.W / 2 + 6, on = !K.ended && (t === p || t === -1);
      ctx.fillStyle = on ? 'rgba(255,255,255,.14)' : 'rgba(20,27,51,.75)'; rr(ctx, x, y, w, h, 12); ctx.fill();
      ctx.strokeStyle = on ? cols[p] : 'rgba(255,255,255,.1)'; ctx.lineWidth = on ? 2.5 : 1; rr(ctx, x, y, w, h, 12); ctx.stroke();
      if (icons) icons(ctx, p, x + 20, y + h / 2); else block(ctx, x + 9, y + 9, 20, 20, cols[p]);
      let nm = names[p]; if (nm === 'Bot' && K.mode === 'bot' && lv.length > 1) nm = 'Bot · ' + lv[K.level]; if (nm.length > 14) nm = nm.slice(0, 13) + '…';
      text(ctx, nm, x + 38, y + h / 2, 14, on ? '#fff' : PAL.muted, 'left', 800);
      if (on && K.s && !K.ended) { ctx.fillStyle = cols[p]; ctx.beginPath(); ctx.arc(x + w - 14, y + h / 2, 4 + Math.sin(performance.now() / 180) * 1.5, 0, 6.283); ctx.fill(); }
    }
  };
  K.status = () => { if (!K.s) return ''; if (K.ended) return ''; if (K.pending) return 'Sending…'; const t = o.R.toMove(K.s); if (t === -1) return ''; return t === K.me ? 'Your turn' : (K.mode === 'bot' ? 'Bot is thinking…' : K.opp + '\u2019s turn'); };
  return K;
}

let K;
const COLS = ['#ff4f6a', '#3d7bff'], HOME = 44, SAFE = [0, 8, 20, 28];
// perimeter of an 11×11 grid, index 0 = bottom middle, running clockwise (left along the bottom first)
const PATH = [];
for (let c = 5; c >= 0; c--) PATH.push([10, c]);
for (let r = 9; r >= 0; r--) PATH.push([r, 0]);
for (let c = 1; c <= 10; c++) PATH.push([0, c]);
for (let r = 1; r <= 10; r++) PATH.push([r, 10]);
for (let c = 9; c >= 6; c--) PATH.push([10, c]);
const LANE = [[[9, 5], [8, 5], [7, 5], [6, 5]], [[1, 5], [2, 5], [3, 5], [4, 5]]];
const abs = (p, q) => (q + p * 20) % 40;
function rnd(s) { s.r = (s.r + 0x6D2B79F5) | 0; let t = Math.imul(s.r ^ (s.r >>> 15), 1 | s.r); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }
function legal(s, p, d) {
  const out = [];
  for (let k = 0; k < 4; k++) {
    const q = s.tk[p][k];
    if (q === HOME) continue;
    if (q < 0) { if (d === 6 || d === 1) out.push(k); continue; }
    if (q + d <= HOME) out.push(k);
  }
  return out;
}
function dest(s, p, k, d) { const q = s.tk[p][k]; return q < 0 ? 0 : q + d; }
const R = {
  init(seed) { return { tk: [[-1, -1, -1, -1], [-1, -1, -1, -1]], t: 0, d: 0, ph: 0, r: seed | 0, res: null, n: 0, ev: null }; },
  toMove: s => s.res ? 0 : s.t,
  result: s => s.res,
  apply(s, mv) {
    if (s.res || mv.p !== s.t) return false;
    const p = s.t; s.ev = null;
    if (mv.roll) {
      if (s.ph !== 0) return false;
      s.d = 1 + Math.floor(rnd(s) * 6); s.n++;
      if (!legal(s, p, s.d).length) { s.ev = { pass: 1, d: s.d }; if (s.d !== 6) s.t = 1 - p; s.ph = 0; }
      else s.ph = 1;
      return true;
    }
    if (s.ph !== 1 || !(mv.k >= 0 && mv.k < 4) || !legal(s, p, s.d).includes(mv.k)) return false;
    const to = dest(s, p, mv.k, s.d); s.tk[p][mv.k] = to; s.n++;
    let cap = -1;
    if (to < 40) { const a = abs(p, to); if (!SAFE.includes(a)) for (let j = 0; j < 4; j++) { const oq = s.tk[1 - p][j]; if (oq >= 0 && oq < 40 && abs(1 - p, oq) === a) { s.tk[1 - p][j] = -1; cap = j; } } }
    s.ev = { k: mv.k, p, cap, home: to === HOME };
    if (s.tk[p].every(q => q === HOME)) { s.res = { w: p }; return true; }
    s.ph = 0; if (s.d !== 6 && cap < 0) s.t = 1 - p;
    return true;
  },
  ai(s, level, p) {
    if (s.ph === 0) return { roll: 1 };
    const L = legal(s, p, s.d); if (level === 0) return { k: L[Math.floor(Math.random() * L.length)] };
    let best = L[0], bv = -1e9;
    for (const k of L) { const v = score(s, p, k, level) + Math.random() * 0.5; if (v > bv) { bv = v; best = k; } }
    return { k: best };
  },
};
function threatAt(s, p, a) { // how many opponent pawns sit 1..6 behind absolute square a
  let n = 0; for (const oq of s.tk[1 - p]) if (oq >= 0 && oq < 40) { const oa = abs(1 - p, oq); const dd = (a - oa + 40) % 40; if (dd >= 1 && dd <= 6 && oq + dd < 40) n++; } return n;
}
function score(s, p, k, level) {
  const q = s.tk[p][k], to = dest(s, p, k, s.d); let v = to - Math.max(0, q);
  if (q < 0) v += 14;
  if (to === HOME) v += 22; else if (to >= 40) v += 10;
  if (to < 40) {
    const a = abs(p, to);
    for (const oq of s.tk[1 - p]) if (oq >= 0 && oq < 40 && abs(1 - p, oq) === a && !SAFE.includes(a)) v += 30 + oq;
    if (SAFE.includes(a)) v += 6;
    if (level >= 2 && !SAFE.includes(a)) v -= threatAt(s, p, a) * (6 + to * 0.3);
  }
  if (level >= 2 && q >= 0 && q < 40) { const a = abs(p, q); if (!SAFE.includes(a)) v += threatAt(s, p, a) * (5 + q * 0.3); }
  return v;
}
// ---------- view ----------
let lay = null, disp = [[], []], roll = 0, rollFace = 1, cur = 0, toast = null, prevC = null, prevKey = '';
function preview() { if (!K.s || K.s.ph !== 1 || !K.myTurn()) return null; const key = K.hist.length + ':' + cur; if (key === prevKey) return prevC; prevKey = key; prevC = null; try { const c = structuredClone(K.s); if (R.apply(c, { k: cur, p: K.me })) prevC = { q: c.tk[K.me][cur], cap: c.ev ? c.ev.cap : -1, home: c.ev && c.ev.home }; } catch (e) { } return prevC; }
function rhKey(e) { if (e.repeat || !K.s) return; const m = /^(?:Digit|Numpad)([1-4])$/.exec(e.code); if (m && K.s.ph === 1 && K.myTurn()) { const k = +m[1] - 1; if (legal(K.s, K.me, K.s.d).includes(k)) { cur = k; act(); } else { G_.fx.sfx('hurt'); G_.fx.toast('Pawn ' + (k + 1) + ' can\u2019t move'); } } }
function layout(G) {
  const top = G.top + 96, avail = Math.min(G.W - 30, G.H - top - 112);
  const cell = Math.floor(Math.min(56, avail / 11)), w = cell * 11;
  return (lay = { cell, x0: Math.round((G.W - w) / 2), y0: top, w });
}
const YARD = [[[7.2, 1.8], [7.2, 3.4], [8.8, 1.8], [8.8, 3.4]], [[1.2, 6.6], [1.2, 8.2], [2.8, 6.6], [2.8, 8.2]]];
// board cell (row, col as floats) for pawn p,k at progress q (view rotated so my yard is bottom-left)
function cellOf(p, k, q) {
  if (q < 0) return YARD[p][k];
  if (q >= HOME) return [p === 0 ? 5.55 : 4.45, 4.4 + k * 0.4];
  if (q >= 40) return LANE[p][q - 40];
  return PATH[abs(p, q)];
}
function viewRC(rc) { return K.me === 1 ? [10 - rc[0], 10 - rc[1]] : rc; }
function pxOf(p, k, q) {
  const L = lay; let rc;
  if (q >= 0 && q % 1) { const a = viewRC(cellOf(p, k, Math.floor(q))), b = viewRC(cellOf(p, k, Math.ceil(q))), f = q % 1; rc = [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]; }
  else rc = viewRC(cellOf(p, k, q));
  return [L.x0 + (rc[1] + 0.5) * L.cell, L.y0 + (rc[0] + 0.5) * L.cell];
}
const animating = () => roll > 0 || disp.some((a, p) => a.some((v, k) => K.s && v !== K.s.tk[p][k]));
function pawnAt(x, y) {
  if (!K.s || !lay) return -1; const L = legal(K.s, K.me, K.s.d);
  let best = -1, bd = lay.cell * 0.75;
  for (const k of L) { const [px, py] = pxOf(K.me, k, disp[K.me][k]); const dd = Math.hypot(x - px, y - py + lay.cell * 0.2); if (dd < bd) { bd = dd; best = k; } }
  return best;
}
const dieBox = () => { const L = lay, s = Math.min(64, L.cell * 1.3); return { x: G_.W / 2 - s / 2, y: L.y0 + L.w + 16, s }; };
function act() {
  if (!K.myTurn() || animating()) return;
  if (K.s.ph === 0) { K.play({ roll: 1 }); G_.fx.sfx('dash'); return; }
  const L = legal(K.s, K.me, K.s.d); if (L.includes(cur)) K.play({ k: cur });
}
function pawn(ctx, x, y, s, col, t, hop, glow) {
  ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.beginPath(); ctx.ellipse(x, y + s * 0.32, s * 0.34, s * 0.12, 0, 0, 6.28); ctx.fill();
  y -= hop;
  if (glow) { ctx.strokeStyle = '#fff'; ctx.lineWidth = 2.5; ctx.globalAlpha = 0.5 + 0.5 * Math.sin(t * 8); ctx.beginPath(); ctx.ellipse(x, y + s * 0.3, s * 0.42, s * 0.16, 0, 0, 6.28); ctx.stroke(); ctx.globalAlpha = 1; }
  block(ctx, x - s * 0.3, y - s * 0.05, s * 0.6, s * 0.4, shade(col, 0.85), s * 0.1);
  block(ctx, x - s * 0.24, y - s * 0.5, s * 0.48, s * 0.48, col, s * 0.12);
  ctx.fillStyle = '#10142a'; ctx.fillRect(x - s * 0.13, y - s * 0.33, s * 0.07, s * 0.1); ctx.fillRect(x + s * 0.06, y - s * 0.33, s * 0.07, s * 0.1);
  ctx.fillStyle = 'rgba(255,255,255,.9)'; ctx.fillRect(x - s * 0.12, y - s * 0.33, s * 0.03, s * 0.03); ctx.fillRect(x + s * 0.07, y - s * 0.33, s * 0.03, s * 0.03);
  ctx.fillStyle = shade(col, 0.6); ctx.fillRect(x - s * 0.26, y - s * 0.56, s * 0.52, s * 0.08);
}
function die(ctx, x, y, s, v, col, spin) {
  ctx.save(); ctx.translate(x + s / 2, y + s / 2); ctx.rotate(spin); ctx.translate(-s / 2, -s / 2);
  ctx.fillStyle = 'rgba(0,0,0,.35)'; rr(ctx, 3, 6, s, s, s * 0.2); ctx.fill();
  block(ctx, 0, 0, s, s, '#f6f7ff', s * 0.2);
  ctx.fillStyle = col; const P = { 1: [[1, 1]], 2: [[0, 0], [2, 2]], 3: [[0, 0], [1, 1], [2, 2]], 4: [[0, 0], [2, 0], [0, 2], [2, 2]], 5: [[0, 0], [2, 0], [1, 1], [0, 2], [2, 2]], 6: [[0, 0], [0, 1], [0, 2], [2, 0], [2, 1], [2, 2]] }[v] || [];
  for (const [a, b] of P) { ctx.beginPath(); ctx.arc(s * (0.27 + a * 0.23), s * (0.25 + b * 0.22), s * 0.085, 0, 6.28); ctx.fill(); }
  ctx.restore();
}
function star(ctx, x, y, r, col) { ctx.fillStyle = col; ctx.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, rr2 = i % 2 ? r * 0.45 : r; ctx.lineTo(x + Math.cos(a) * rr2, y + Math.sin(a) * rr2); } ctx.closePath(); ctx.fill(); }
K = duelKit({
  id: 'racehome', title: 'Race Home', R, botFirst: true, aiDelay: 520, endDelay: 1800,
  onStart() { disp = [K.s.tk[0].slice(), K.s.tk[1].slice()]; roll = 0; toast = null; cur = 0; window.__dbg = { n: 0 }; },
  onMove(mv) {
    const s = K.s, ev = s.ev;
    if (mv.roll) { roll = 0.55; if (ev && ev.pass) toast = { s: ev.d === 6 ? 'No move — roll again' : 'No move', t: 1.4 }; else { const L = legal(s, s.t, s.d); if (s.t === K.me) cur = L[0]; } }
    else if (ev) {
      if (ev.cap >= 0) { const [x, y] = pxOf(1 - ev.p, ev.cap, disp[1 - ev.p][ev.cap]); setTimeout(() => { burst(x, y, COLS[1 - ev.p], 18, 200); floatText('Bump!', x, y - 20, '#ffd23f'); FX.shake = 0.12; G_.fx.sfx(ev.p === K.me ? 'combo' : 'hurt'); G_.fx.buzz(30); }, 200); disp[1 - ev.p][ev.cap] = -1; }
      if (ev.home) { toast = { s: 'Pawn home!', t: 1.2 }; G_.fx.sfx(ev.p === K.me ? 'power' : 'select'); }
    }
    window.__dbg = { n: K.hist.length, tk: s.tk.map(a => a.join(',')).join('|'), d: s.d, get cur() { return cur; } };
  },
  onSync() { disp = [K.s.tk[0].slice(), K.s.tk[1].slice()]; roll = 0; },
});
game2d({
  id: 'racehome', title: 'Race Home',
  howto: 'Tap the die (or Space) to roll. Roll a 6 or a 1 to bring a pawn out, then tap a glowing pawn to move it. A ghost shows where the picked pawn will land (red = you bump a rival, gold = a safe star). Land on a rival to bump it back to its yard. A 6 or a bump gives another roll. Get all 4 pawns into the house!<br><b>Keys:</b> Space/Enter roll or move · arrows/WASD pick a pawn · 1–4 move that pawn.',
  keys: '[Space] roll / move · [Arrows] pick pawn · [1-4] move pawn', onKey: (g, e) => rhKey(e),
  init(G) {
    K.init(G);
    G.onTap((x, y) => {
      if (!K.s || !lay) return; const d = dieBox();
      if (x > d.x - 10 && x < d.x + d.s + 10 && y > d.y - 10 && y < d.y + d.s + 10) { if (K.s.ph === 0) act(); return; }
      if (K.s.ph === 1) { const k = pawnAt(x, y); if (k >= 0) { cur = k; act(); } } else if (K.s.ph === 0) act();
    });
    G.onPress(k => {
      if (!K.s) return; if (k === 'act') return act();
      if (K.s.ph === 1 && (k === 'left' || k === 'right' || k === 'up' || k === 'down')) { const L = legal(K.s, K.me, K.s.d); if (!L.length) return; const i = L.indexOf(cur); cur = L[(i + (k === 'left' || k === 'up' ? L.length - 1 : 1)) % L.length]; G.fx.sfx('step'); }
    });
  },
  start(G) { K.start(G); },
  update(G, dt) {
    fxUpdate(dt); if (toast) { toast.t -= dt; if (toast.t <= 0) toast = null; }
    if (roll > 0) { roll -= dt; rollFace = roll > 0 ? 1 + Math.floor(Math.random() * 6) : K.s.d; }
    if (!K.s) return;
    for (let p = 0; p < 2; p++) for (let k = 0; k < 4; k++) {
      const a = K.s.tk[p][k]; let v = disp[p][k];
      if (v === a) continue;
      if (a < 0) { disp[p][k] = -1; continue; }
      if (v < 0) { disp[p][k] = 0; burst(...pxOf(p, k, 0), COLS[p], 10, 120); continue; }
      v = Math.min(a, v + dt * 7); if (Math.floor(v) !== Math.floor(disp[p][k])) G.fx.sfx('step'); disp[p][k] = v;
      if (v === a && a === HOME) { const [x, y] = pxOf(p, k, HOME); burst(x, y, '#ffd23f', 18, 180); }
    }
    if (roll <= 0 && !animating()) K.update(G, dt);
  },
  draw(G, ctx, t) {
    backdrop(G, ctx, t, '#173a2a', '#06120c', ['#ff4f6a', '#3d7bff', '#ffd23f']);
    btnReset(); if (!K.s) return;
    const L = layout(G), { cell, x0, y0, w } = L;
    ctx.save(); if (FX.shake) ctx.translate((Math.random() - 0.5) * 7, (Math.random() - 0.5) * 7);
    K.bar(ctx, G, G.top + 30, COLS, (c, p, x, y) => pawn(c, x, y + 4, 22, COLS[p], t, 0));
    // board base
    ctx.shadowColor = 'rgba(0,0,0,.55)'; ctx.shadowBlur = 24;
    ctx.fillStyle = '#2d5a2a'; rr(ctx, x0 - 8, y0 - 4, w + 16, w + 16, 16); ctx.fill();
    const g = ctx.createLinearGradient(x0, y0, x0 + w, y0 + w); g.addColorStop(0, '#6cc04a'); g.addColorStop(1, '#3f8f35');
    ctx.fillStyle = g; rr(ctx, x0 - 8, y0 - 8, w + 16, w + 16, 16); ctx.fill(); ctx.shadowBlur = 0;
    // grass tufts + flowers in the inner field
    for (let i = 0; i < 26; i++) { const fx = x0 + cell * (1.2 + ((i * 37) % 86) / 10), fy = y0 + cell * (1.2 + ((i * 53) % 86) / 10); ctx.fillStyle = i % 5 ? 'rgba(20,70,20,.35)' : ['#ffd23f', '#ff8fb8', '#fff'][i % 3]; ctx.fillRect(fx, fy, i % 5 ? 3 : 4, i % 5 ? 6 : 4); }
    // yards
    for (let p = 0; p < 2; p++) {
      const ys = YARD[p].map(viewRC), r0 = Math.min(...ys.map(a => a[0])), c0 = Math.min(...ys.map(a => a[1]));
      const yx = x0 + (c0 - 0.15) * cell, yy = y0 + (r0 - 0.15) * cell, ys2 = cell * 2.9;
      block(ctx, yx, yy, ys2, ys2, shade(COLS[p], 0.75), cell * 0.4);
      ctx.fillStyle = 'rgba(0,0,0,.18)'; rr(ctx, yx + cell * 0.2, yy + cell * 0.2, ys2 - cell * 0.4, ys2 - cell * 0.5, cell * 0.3); ctx.fill();
      for (const rc of ys) { ctx.fillStyle = 'rgba(255,255,255,.22)'; ctx.beginPath(); ctx.ellipse(x0 + (rc[1] + 0.5) * cell, y0 + (rc[0] + 0.5) * cell + cell * 0.27, cell * 0.36, cell * 0.16, 0, 0, 6.28); ctx.fill(); }
    }
    // track
    PATH.forEach((rc0, i) => {
      const rc = viewRC(rc0), x = x0 + rc[1] * cell, y = y0 + rc[0] * cell;
      const st = i === 0 ? COLS[0] : i === 20 ? COLS[1] : null;
      block(ctx, x + 2, y + 2, cell - 4, cell - 4, st ? shade(st, 1) : (i % 2 ? '#f3e2b8' : '#e8d29f'), cell * 0.2);
      if (SAFE.includes(i)) star(ctx, x + cell / 2, y + cell * 0.46, cell * 0.24, st ? 'rgba(255,255,255,.85)' : '#f0b429');
    });
    for (let p = 0; p < 2; p++) LANE[p].forEach((rc0, i) => { const rc = viewRC(rc0); block(ctx, x0 + rc[1] * cell + 2, y0 + rc[0] * cell + 2, cell - 4, cell - 4, shade(COLS[p], 1.05 - i * 0.06), cell * 0.2); text(ctx, '▲', x0 + (rc[1] + 0.5) * cell, y0 + (rc[0] + 0.48) * cell, cell * 0.3, 'rgba(255,255,255,.55)'); });
    // house in the centre
    { const cx = x0 + 5.5 * cell, cy = y0 + 5.5 * cell, s = cell * 1.05;
      block(ctx, cx - s * 0.5, cy - s * 0.25, s, s * 0.75, '#fff3d6', s * 0.12);
      ctx.fillStyle = '#c0392b'; ctx.beginPath(); ctx.moveTo(cx - s * 0.62, cy - s * 0.2); ctx.lineTo(cx, cy - s * 0.72); ctx.lineTo(cx + s * 0.62, cy - s * 0.2); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#7a4b2a'; rr(ctx, cx - s * 0.12, cy + s * 0.12, s * 0.24, s * 0.38, 3); ctx.fill();
      ctx.fillStyle = '#7fd4ff'; ctx.fillRect(cx - s * 0.38, cy - s * 0.05, s * 0.16, s * 0.14); ctx.fillRect(cx + s * 0.22, cy - s * 0.05, s * 0.16, s * 0.14); }
    // pawns (sorted by y for overlap)
    const mineMove = K.myTurn() && K.s.ph === 1 && roll <= 0 && !animating(), LG = mineMove ? legal(K.s, K.me, K.s.d) : [];
    const list = [];
    for (let p = 0; p < 2; p++) for (let k = 0; k < 4; k++) { const q = disp[p][k]; let [x, y] = pxOf(p, k, q); const same = list.filter(o => Math.hypot(o.x - x, o.y - y) < 4).length; x += same * cell * 0.16; y -= same * cell * 0.1; const hop = q >= 0 && q % 1 ? Math.sin((q % 1) * Math.PI) * cell * 0.35 : 0; list.push({ p, k, x, y, hop }); }
    list.sort((a, b) => a.y - b.y).forEach(o => pawn(ctx, o.x, o.y, cell * 0.9, COLS[o.p], t, o.hop, o.p === K.me && LG.includes(o.k)));
    if (mineMove && LG.includes(cur)) { const pv = preview(); if (pv) { const [gx, gy] = pxOf(K.me, cur, pv.q), sq = pv.q >= 0 && pv.q < 40 ? SAFE.includes(abs(K.me, pv.q)) : false, col = pv.cap >= 0 ? '#ff4f6a' : sq || pv.home ? '#ffd23f' : '#ffffff'; ctx.save(); ctx.globalAlpha = 0.45 + 0.2 * Math.sin(t * 6); ctx.strokeStyle = col; ctx.lineWidth = 3; ctx.setLineDash([5, 4]); ctx.lineDashOffset = -t * 20; ctx.beginPath(); ctx.arc(gx, gy, cell * 0.42, 0, 6.283); ctx.stroke(); ctx.restore(); ctx.globalAlpha = 0.35; pawn(ctx, gx, gy, cell * 0.8, COLS[K.me], t, 0); ctx.globalAlpha = 1; if (pv.cap >= 0) text(ctx, 'BUMP!', gx, gy - cell * 0.8, cell * 0.3, '#ff4f6a', 'center', 900); else if (pv.home) text(ctx, 'HOME', gx, gy - cell * 0.8, cell * 0.3, '#ffd23f', 'center', 900); else if (sq) text(ctx, 'SAFE', gx, gy - cell * 0.8, cell * 0.28, '#ffd23f', 'center', 900); }
      const [x, y] = pxOf(K.me, cur, disp[K.me][cur]); text(ctx, '▼', x, y - cell * 0.85 + Math.sin(t * 6) * 3, cell * 0.36, '#fff'); }
    // die + status
    const d = dieBox(), myRoll = K.myTurn() && K.s.ph === 0 && !animating();
    if (myRoll) { ctx.strokeStyle = COLS[K.me]; ctx.lineWidth = 3; ctx.globalAlpha = 0.5 + 0.5 * Math.sin(t * 6); rr(ctx, d.x - 6, d.y - 6, d.s + 12, d.s + 12, 14); ctx.stroke(); ctx.globalAlpha = 1; }
    die(ctx, d.x, d.y, d.s, roll > 0 ? rollFace : (K.s.d || 6), COLS[K.s.t], roll > 0 ? Math.sin(roll * 30) * 0.3 : 0);
    const kb = !('ontouchstart' in window); let msg = K.status(); if (K.myTurn() && !animating()) msg = K.s.ph === 0 ? (kb ? 'Your turn — Space to roll' : 'Your turn — tap the die') : (kb ? 'Arrows pick a pawn · Space moves it' : 'Tap a glowing pawn');
    text(ctx, msg, G.W / 2, Math.min(G.H - 16, d.y + d.s + 22), 15, K.myTurn() ? COLS[K.me] : PAL.muted, 'center', 900);
    if (toast) { ctx.globalAlpha = Math.min(1, toast.t * 3); ctx.fillStyle = 'rgba(10,14,30,.85)'; rr(ctx, G.W / 2 - 110, y0 + w / 2 - 22, 220, 44, 14); ctx.fill(); text(ctx, toast.s, G.W / 2, y0 + w / 2, 18, '#ffd23f', 'center', 900); ctx.globalAlpha = 1; }
    fxDraw(ctx); ctx.restore();
  },
});
