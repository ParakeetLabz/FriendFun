// Royal Board — full-rules chess (castling, en passant, promotion, check, mate, stalemate, 50-move & repetition draws).
// Play a real person online or the Bot (3 levels, alpha-beta search).
import { game2d, block, rr, text, shade, PAL, shuffle } from '../vr2d.js?v=1';
import { duelMenu } from '../duel.js?v=1';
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

// ---- turn-based duel glue ----
// R = { init(seed, rng) -> state, apply(s, mv) -> bool (validates mv.p), result(s) -> null|{w:0|1|-1}, ai(s, level, p) -> mv, toMove(s) -> 0|1|-1 }
// cb = { onStart(), onMove(mv), onEnd(res) }
function duelKit(o) {
  const K = { mode: null, me: 0, opp: 'Bot', level: 1, s: null, hist: [], seed: 1, d: null, ended: false, armed: false, aiBusy: false, lastMove: null, pending: false, menu: null };
  const lv = o.levels || ['Easy', 'Medium', 'Hard'];
  let lvOv = null;
  function levelPick() {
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
      let nm = names[p]; if (nm === 'Bot' && K.mode === 'bot') nm = 'Bot · ' + lv[K.level]; if (nm.length > 14) nm = nm.slice(0, 13) + '…';
      text(ctx, nm, x + 38, y + h / 2, 14, on ? '#fff' : PAL.muted, 'left', 800);
      if (on && K.s && !K.ended) { ctx.fillStyle = cols[p]; ctx.beginPath(); ctx.arc(x + w - 14, y + h / 2, 4 + Math.sin(performance.now() / 180) * 1.5, 0, 6.283); ctx.fill(); }
    }
  };
  K.status = () => { if (!K.s) return ''; if (K.ended) return ''; if (K.pending) return 'Sending…'; const t = o.R.toMove(K.s); if (t === -1) return ''; return t === K.me ? 'Your turn' : (K.mode === 'bot' ? 'Bot is thinking…' : K.opp + '\u2019s turn'); };
  return K;
}

// ---------- rules engine ----------
const side = p => p === p.toUpperCase() ? 0 : 1;
const KN = [[-2, -1], [-2, 1], [-1, -2], [-1, 2], [1, -2], [1, 2], [2, -1], [2, 1]], KG = [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]];
const DIAG = [[-1, -1], [-1, 1], [1, -1], [1, 1]], ORTH = [[-1, 0], [1, 0], [0, -1], [0, 1]];
const START = 'rnbqkbnrpppppppp' + '.'.repeat(32) + 'PPPPPPPPRNBQKBNR';
function attacked(b, sq, by) {
  const r = sq >> 3, c = sq & 7, P = by === 0 ? 'P' : 'p', Nn = by === 0 ? 'N' : 'n', Kk = by === 0 ? 'K' : 'k';
  const pr = by === 0 ? r + 1 : r - 1;
  if (pr >= 0 && pr < 8) { if (c > 0 && b[pr * 8 + c - 1] === P) return true; if (c < 7 && b[pr * 8 + c + 1] === P) return true; }
  for (const [dr, dc] of KN) { const y = r + dr, x = c + dc; if (y >= 0 && y < 8 && x >= 0 && x < 8 && b[y * 8 + x] === Nn) return true; }
  for (const [dr, dc] of KG) { const y = r + dr, x = c + dc; if (y >= 0 && y < 8 && x >= 0 && x < 8 && b[y * 8 + x] === Kk) return true; }
  const BQ = by === 0 ? 'BQ' : 'bq', RQ = by === 0 ? 'RQ' : 'rq';
  for (const [dr, dc] of DIAG) { let y = r + dr, x = c + dc; while (y >= 0 && y < 8 && x >= 0 && x < 8) { const q = b[y * 8 + x]; if (q !== '.') { if (BQ.includes(q)) return true; break; } y += dr; x += dc; } }
  for (const [dr, dc] of ORTH) { let y = r + dr, x = c + dc; while (y >= 0 && y < 8 && x >= 0 && x < 8) { const q = b[y * 8 + x]; if (q !== '.') { if (RQ.includes(q)) return true; break; } y += dr; x += dc; } }
  return false;
}
const kingSq = (b, t) => b.indexOf(t === 0 ? 'K' : 'k');
const inCheck = (s, t) => attacked(s.b, kingSq(s.b, t), 1 - t);
function pseudo(s, caps) {
  const b = s.b, t = s.t, out = [];
  for (let f = 0; f < 64; f++) {
    const p = b[f]; if (p === '.' || side(p) !== t) continue;
    const r = f >> 3, c = f & 7, u = p.toUpperCase();
    const add = (to, x = {}) => { const q = b[to]; if (caps && q === '.' && !x.ep && !x.pr) return; out.push({ f, to, cap: q !== '.' ? q : x.ep ? (t ? 'P' : 'p') : '', ...x }); };
    if (u === 'P') {
      const dir = t === 0 ? -1 : 1, r1 = r + dir, last = t === 0 ? 0 : 7, home = t === 0 ? 6 : 1;
      const push = (to) => { if ((to >> 3) === last) for (const pr of 'qrbn') add(to, { pr }); else add(to); };
      if (r1 >= 0 && r1 < 8) {
        if (b[r1 * 8 + c] === '.') { push(r1 * 8 + c); if (r === home && b[(r + 2 * dir) * 8 + c] === '.' && !caps) add((r + 2 * dir) * 8 + c, { dbl: 1 }); }
        for (const dc of [-1, 1]) { const x = c + dc; if (x < 0 || x > 7) continue; const to = r1 * 8 + x, q = b[to]; if (q !== '.' && side(q) !== t) push(to); else if (to === s.ep) add(to, { ep: 1 }); }
      }
    } else if (u === 'N' || u === 'K') {
      for (const [dr, dc] of (u === 'N' ? KN : KG)) { const y = r + dr, x = c + dc; if (y < 0 || y > 7 || x < 0 || x > 7) continue; const q = b[y * 8 + x]; if (q === '.' || side(q) !== t) add(y * 8 + x); }
      if (u === 'K' && !caps) {
        const row = t === 0 ? 7 : 0, Kc = t === 0 ? 'K' : 'k', Qc = t === 0 ? 'Q' : 'q';
        if (f === row * 8 + 4 && !attacked(b, f, 1 - t)) {
          if (s.cs.includes(Kc) && b[row * 8 + 5] === '.' && b[row * 8 + 6] === '.' && b[row * 8 + 7] === (t ? 'r' : 'R') && !attacked(b, row * 8 + 5, 1 - t) && !attacked(b, row * 8 + 6, 1 - t)) add(row * 8 + 6, { ck: [row * 8 + 7, row * 8 + 5] });
          if (s.cs.includes(Qc) && b[row * 8 + 3] === '.' && b[row * 8 + 2] === '.' && b[row * 8 + 1] === '.' && b[row * 8] === (t ? 'r' : 'R') && !attacked(b, row * 8 + 3, 1 - t) && !attacked(b, row * 8 + 2, 1 - t)) add(row * 8 + 2, { ck: [row * 8, row * 8 + 3] });
        }
      }
    } else {
      const dirs = u === 'B' ? DIAG : u === 'R' ? ORTH : DIAG.concat(ORTH);
      for (const [dr, dc] of dirs) { let y = r + dr, x = c + dc; while (y >= 0 && y < 8 && x >= 0 && x < 8) { const q = b[y * 8 + x]; if (q === '.') add(y * 8 + x); else { if (side(q) !== t) add(y * 8 + x); break; } y += dr; x += dc; } }
    }
  }
  return out;
}
function make(s, m) {
  const b = s.b, p = b[m.f], u = { cs: s.cs, ep: s.ep, half: s.half, moved: p, capSq: m.to, capP: b[m.to] };
  if (m.ep) { u.capSq = m.to + (s.t === 0 ? 8 : -8); u.capP = b[u.capSq]; b[u.capSq] = '.'; }
  b[m.to] = m.pr ? (s.t === 0 ? m.pr.toUpperCase() : m.pr) : p; b[m.f] = '.';
  if (m.ck) { b[m.ck[1]] = b[m.ck[0]]; b[m.ck[0]] = '.'; }
  s.ep = m.dbl ? (m.f + m.to) / 2 : -1;
  const strip = (ch) => { s.cs = s.cs.replace(ch, ''); };
  if (p === 'K') { strip('K'); strip('Q'); } if (p === 'k') { strip('k'); strip('q'); }
  for (const [sq, ch] of [[63, 'K'], [56, 'Q'], [7, 'k'], [0, 'q']]) if (m.f === sq || m.to === sq) strip(ch);
  s.half = (p === 'P' || p === 'p' || u.capP !== '.') ? 0 : s.half + 1;
  s.t = 1 - s.t; return u;
}
function unmake(s, m, u) {
  const b = s.b; s.t = 1 - s.t; b[m.f] = u.moved; b[m.to] = '.'; b[u.capSq] = u.capP;
  if (m.ck) { b[m.ck[0]] = b[m.ck[1]]; b[m.ck[1]] = '.'; }
  s.cs = u.cs; s.ep = u.ep; s.half = u.half;
}
function legalMoves(s, caps) { const out = []; const t = s.t; for (const m of pseudo(s, caps)) { const u = make(s, m); if (!attacked(s.b, kingSq(s.b, t), 1 - t)) out.push(m); unmake(s, m, u); } return out; }
const posKey = s => s.b.join('') + s.t + s.cs + s.ep;
function insufficient(b) { const left = b.filter(p => p !== '.' && p.toUpperCase() !== 'K'); if (!left.length) return true; if (left.length === 1 && 'NnBb'.includes(left[0])) return true; return false; }
const R = {
  init() { const s = { b: START.split(''), t: 0, cs: 'KQkq', ep: -1, half: 0, res: null, last: null, rep: {}, caps: [[], []], chk: false }; s.rep[posKey(s)] = 1; return s; },
  toMove: s => s.res ? 0 : s.t,
  result: s => s.res,
  apply(s, mv) {
    if (s.res || mv.p !== s.t) return false;
    if (mv.resign) { s.res = { w: 1 - s.t, msg: null, resign: s.t }; return true; }
    const m = legalMoves(s).find(m => m.f === mv.f && m.to === mv.to && (!m.pr || m.pr === (mv.pr || 'q')));
    if (!m) return false;
    const mover = s.t, u = make(s, m);
    if (u.capP !== '.') s.caps[mover].push(u.capP);
    s.last = { f: m.f, to: m.to, cap: u.capP !== '.', ck: !!m.ck, pr: !!m.pr };
    const k = posKey(s); s.rep[k] = (s.rep[k] || 0) + 1;
    s.chk = inCheck(s, s.t);
    const any = legalMoves(s).length;
    if (!any) s.res = s.chk ? { w: mover, mate: 1 } : { w: -1, msg: 'Stalemate — draw' };
    else if (s.half >= 100) s.res = { w: -1, msg: 'Draw — 50 moves without a capture or pawn move' };
    else if (s.rep[k] >= 3) s.res = { w: -1, msg: 'Draw — same position three times' };
    else if (insufficient(s.b)) s.res = { w: -1, msg: 'Draw — not enough pieces to mate' };
    return true;
  },
  ai(s, level, p) { return think(s, level); },
};
// ---------- Bot: alpha-beta + quiescence, material + piece-square tables ----------
const VAL = { P: 100, N: 320, B: 335, R: 500, Q: 900, K: 0 };
const PST = {
  P: [0, 0, 0, 0, 0, 0, 0, 0, 50, 50, 50, 50, 50, 50, 50, 50, 10, 10, 20, 30, 30, 20, 10, 10, 5, 5, 10, 25, 25, 10, 5, 5, 0, 0, 0, 22, 22, 0, 0, 0, 5, -5, -10, 0, 0, -10, -5, 5, 5, 10, 10, -20, -20, 10, 10, 5, 0, 0, 0, 0, 0, 0, 0, 0],
  N: [-50, -40, -30, -30, -30, -30, -40, -50, -40, -20, 0, 0, 0, 0, -20, -40, -30, 0, 10, 15, 15, 10, 0, -30, -30, 5, 15, 20, 20, 15, 5, -30, -30, 0, 15, 20, 20, 15, 0, -30, -30, 5, 10, 15, 15, 10, 5, -30, -40, -20, 0, 5, 5, 0, -20, -40, -50, -40, -30, -30, -30, -30, -40, -50],
  B: [-20, -10, -10, -10, -10, -10, -10, -20, -10, 0, 0, 0, 0, 0, 0, -10, -10, 0, 5, 10, 10, 5, 0, -10, -10, 5, 5, 10, 10, 5, 5, -10, -10, 0, 10, 10, 10, 10, 0, -10, -10, 10, 10, 10, 10, 10, 10, -10, -10, 5, 0, 0, 0, 0, 5, -10, -20, -10, -10, -10, -10, -10, -10, -20],
  R: [0, 0, 0, 0, 0, 0, 0, 0, 5, 10, 10, 10, 10, 10, 10, 5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, 0, 0, 0, 5, 5, 0, 0, 0],
  Q: [-20, -10, -10, -5, -5, -10, -10, -20, -10, 0, 0, 0, 0, 0, 0, -10, -10, 0, 5, 5, 5, 5, 0, -10, -5, 0, 5, 5, 5, 5, 0, -5, 0, 0, 5, 5, 5, 5, 0, -5, -10, 5, 5, 5, 5, 5, 0, -10, -10, 0, 5, 0, 0, 0, 0, -10, -20, -10, -10, -5, -5, -10, -10, -20],
  K: [-30, -40, -40, -50, -50, -40, -40, -30, -30, -40, -40, -50, -50, -40, -40, -30, -30, -40, -40, -50, -50, -40, -40, -30, -30, -40, -40, -50, -50, -40, -40, -30, -20, -30, -30, -40, -40, -30, -30, -20, -10, -20, -20, -20, -20, -20, -20, -10, 20, 20, 0, 0, 0, 0, 20, 20, 20, 30, 10, 0, 0, 10, 30, 20],
  KE: [-50, -40, -30, -20, -20, -30, -40, -50, -30, -20, -10, 0, 0, -10, -20, -30, -30, -10, 20, 30, 30, 20, -10, -30, -30, -10, 30, 40, 40, 30, -10, -30, -30, -10, 30, 40, 40, 30, -10, -30, -30, -10, 20, 30, 30, 20, -10, -30, -30, -30, 0, 0, 0, 0, -30, -30, -50, -30, -30, -30, -30, -30, -30, -50],
};
function evaluate(s) { // from side-to-move's view
  let sc = 0, mat = 0; const b = s.b;
  for (let i = 0; i < 64; i++) { const p = b[i]; if (p !== '.' && p !== 'K' && p !== 'k' && p !== 'P' && p !== 'p') mat += VAL[p.toUpperCase()]; }
  const end = mat < 2600;
  for (let i = 0; i < 64; i++) {
    const p = b[i]; if (p === '.') continue; const u = p.toUpperCase(), w = p === u, idx = w ? i : (7 - (i >> 3)) * 8 + (i & 7);
    const v = VAL[u] + (u === 'K' && end ? PST.KE : PST[u])[idx]; sc += w ? v : -v;
  }
  return s.t === 0 ? sc : -sc;
}
let nodes = 0, deadline = 0;
const order = (ms) => ms.sort((a, b) => ((b.cap ? VAL[b.cap.toUpperCase()] * 10 : 0) + (b.pr ? 800 : 0)) - ((a.cap ? VAL[a.cap.toUpperCase()] * 10 : 0) + (a.pr ? 800 : 0)));
function qs(s, a, be, d) {
  nodes++; const stand = evaluate(s); if (stand >= be) return stand; if (stand > a) a = stand; if (d <= 0) return stand;
  let best = stand;
  for (const m of order(legalMoves(s, true))) { const u = make(s, m); const v = -qs(s, -be, -a, d - 1); unmake(s, m, u); if (v >= be) return v; if (v > best) best = v; if (v > a) a = v; }
  return best;
}
function search(s, d, a, be, ply) {
  if (performance.now() > deadline) throw 0;
  if (d <= 0) return qs(s, a, be, 4);
  nodes++;
  const ms = order(legalMoves(s)); if (!ms.length) return inCheck(s, s.t) ? -100000 + ply : 0;
  if (s.half >= 100) return 0;
  let best = -1e9;
  for (const m of ms) { const u = make(s, m); const v = -search(s, d - 1, -be, -a, ply + 1); unmake(s, m, u); if (v > best) best = v; if (v > a) a = v; if (a >= be) break; }
  return best;
}
function think(s0, level) {
  const s = { b: s0.b.slice(), t: s0.t, cs: s0.cs, ep: s0.ep, half: s0.half };
  let ms = legalMoves(s); if (!ms.length) return null;
  if (level === 0) { // easy: shallow + noisy
    const sc = ms.map(m => { const u = make(s, m); const v = -qs(s, -1e9, 1e9, 1) + Math.random() * 120; unmake(s, m, u); return [v, m]; }).sort((a, b) => b[0] - a[0]);
    return pk(sc[0][1]);
  }
  const maxD = level === 1 ? 3 : 5, budget = level === 1 ? 600 : 1500; deadline = performance.now() + budget;
  ms = shuffle(ms); let best = order(ms)[0];
  for (let d = 1; d <= maxD; d++) {
    try {
      let a = -1e9, bm = null, scored = [];
      for (const m of ms) { const u = make(s, m); const v = -search(s, d - 1, -1e9, -a, 1); unmake(s, m, u); scored.push([v, m]); if (v > a) { a = v; bm = m; } }
      best = bm; ms = scored.sort((x, y) => y[0] - x[0]).map(x => x[1]);
      if (a > 90000) break;
    } catch (e) { break; }
  }
  if (level === 1 && ms.length > 1 && Math.random() < 0.2) return pk(ms[1]);
  return pk(best);
}
const pk = m => ({ f: m.f, to: m.to, pr: m.pr || undefined });
// ---------- drawing ----------
const LIGHT = ['#fff8ec', '#d9c6a2', '#7a6748'], DARK = ['#5d6488', '#262a40', '#0d0f1a'];
function pieceShape(ctx, u, x, y, s) { // path in a box (x,y) top-left, size s
  const P = (px, py) => [x + px * s, y + py * s];
  ctx.beginPath();
  const poly = pts => { pts.forEach(([a, b], i) => { const [X, Y] = P(a, b); i ? ctx.lineTo(X, Y) : ctx.moveTo(X, Y); }); ctx.closePath(); };
  const circ = (cx, cy, r) => { const [X, Y] = P(cx, cy); ctx.moveTo(X + r * s, Y); ctx.arc(X, Y, r * s, 0, 6.2832); };
  if (u === 'P') { poly([[0.36, 0.8], [0.42, 0.55], [0.38, 0.5], [0.62, 0.5], [0.58, 0.55], [0.64, 0.8]]); circ(0.5, 0.38, 0.15); }
  else if (u === 'R') poly([[0.28, 0.8], [0.33, 0.42], [0.27, 0.42], [0.27, 0.2], [0.37, 0.2], [0.37, 0.28], [0.45, 0.28], [0.45, 0.2], [0.55, 0.2], [0.55, 0.28], [0.63, 0.28], [0.63, 0.2], [0.73, 0.2], [0.73, 0.42], [0.67, 0.42], [0.72, 0.8]]);
  else if (u === 'N') poly([[0.27, 0.8], [0.33, 0.6], [0.45, 0.48], [0.3, 0.5], [0.22, 0.42], [0.36, 0.26], [0.42, 0.14], [0.48, 0.22], [0.6, 0.2], [0.72, 0.32], [0.76, 0.55], [0.72, 0.8]]);
  else if (u === 'B') { poly([[0.34, 0.8], [0.42, 0.6], [0.34, 0.5], [0.36, 0.36], [0.5, 0.2], [0.64, 0.36], [0.66, 0.5], [0.58, 0.6], [0.66, 0.8]]); circ(0.5, 0.15, 0.06); }
  else if (u === 'Q') { poly([[0.3, 0.8], [0.38, 0.56], [0.24, 0.26], [0.38, 0.42], [0.42, 0.2], [0.5, 0.4], [0.58, 0.2], [0.62, 0.42], [0.76, 0.26], [0.62, 0.56], [0.7, 0.8]]); circ(0.24, 0.24, 0.05); circ(0.42, 0.17, 0.05); circ(0.58, 0.17, 0.05); circ(0.76, 0.24, 0.05); }
  else if (u === 'K') { poly([[0.3, 0.8], [0.36, 0.55], [0.27, 0.42], [0.36, 0.32], [0.46, 0.33], [0.46, 0.25], [0.4, 0.25], [0.4, 0.18], [0.46, 0.18], [0.46, 0.1], [0.54, 0.1], [0.54, 0.18], [0.6, 0.18], [0.6, 0.25], [0.54, 0.25], [0.54, 0.33], [0.64, 0.32], [0.73, 0.42], [0.64, 0.55], [0.7, 0.8]]); }
}
function drawPiece(ctx, p, x, y, s, lift = 0) {
  const u = p.toUpperCase(), w = p === u, C = w ? LIGHT : DARK;
  ctx.fillStyle = 'rgba(0,0,0,.3)'; ctx.beginPath(); ctx.ellipse(x + s / 2, y + s * 0.86 + lift * 0.3, s * 0.28, s * 0.07, 0, 0, 6.2832); ctx.fill();
  y -= lift;
  block(ctx, x + s * 0.22, y + s * 0.74, s * 0.56, s * 0.14, w ? '#e8d6b0' : '#3a3f5c', s * 0.04); // voxel base
  pieceShape(ctx, u, x, y, s);
  const g = ctx.createLinearGradient(x + s * 0.25, y, x + s * 0.8, y + s); g.addColorStop(0, C[0]); g.addColorStop(1, C[1]);
  ctx.fillStyle = g; ctx.fill(); ctx.lineJoin = 'round'; ctx.strokeStyle = C[2]; ctx.lineWidth = Math.max(1.2, s * 0.035); ctx.stroke();
  // highlight stripe + details
  ctx.save(); pieceShape(ctx, u, x, y, s); ctx.clip(); ctx.fillStyle = 'rgba(255,255,255,.28)'; ctx.fillRect(x + s * 0.3, y, s * 0.08, s); ctx.restore();
  ctx.fillStyle = w ? '#2b2416' : '#e9ecff';
  if (u === 'N') { ctx.beginPath(); ctx.arc(x + s * 0.52, y + s * 0.3, s * 0.035, 0, 6.2832); ctx.fill(); ctx.fillRect(x + s * 0.3, y + s * 0.42, s * 0.05, s * 0.025); }
  if (u === 'B') { ctx.strokeStyle = w ? '#7a6748' : '#9aa3d6'; ctx.lineWidth = s * 0.03; ctx.beginPath(); ctx.moveTo(x + s * 0.54, y + s * 0.3); ctx.lineTo(x + s * 0.46, y + s * 0.42); ctx.stroke(); }
  if (u === 'Q' || u === 'K') { ctx.fillStyle = u === 'Q' ? '#ff4f9a' : '#ffd23f'; ctx.beginPath(); ctx.arc(x + s * 0.5, y + s * 0.5, s * 0.04, 0, 6.2832); ctx.fill(); }
}
// ---------- game ----------
let rbKey = () => {}, hints = 3, hintMv = null, hintT = 0, promoI = 0;
function useHint() { if (!K.s || K.mode !== 'bot' || !K.myTurn() || promo) return; if (hints <= 0) { G_.fx.toast('No hints left this game'); G_.fx.sfx('hurt'); return; } const m = think(structuredClone(K.s), 1); if (!m) return; hints--; hintMv = m; hintT = 4; cursor = m.f; sel = m.f; G_.fx.sfx('power'); G_.fx.toast('Hint: try the glowing move (' + hints + ' left)'); }
let sel = -1, drag = null, cursor = 52, promo = null, anim = null, L = null, legalCache = null, flashChk = 0, confirmResign = 0;
function lay(G) {
  const top = G.top + 84, cap = 28, avail = Math.min(G.W - 34, G.H - top - cap * 2 - 62), S = Math.floor(Math.max(200, Math.min(avail, 600)) / 8) * 8, sq = S / 8;
  return (L = { S, sq, x0: Math.round((G.W - S) / 2), y0: top + cap });
}
const flip = () => K.me === 1;
const sqXY = i => { let r = i >> 3, c = i & 7; if (flip()) { r = 7 - r; c = 7 - c; } return [L.x0 + c * L.sq, L.y0 + r * L.sq]; };
const hitSq = (x, y) => { if (!L) return -1; let c = Math.floor((x - L.x0) / L.sq), r = Math.floor((y - L.y0) / L.sq); if (c < 0 || c > 7 || r < 0 || r > 7) return -1; if (flip()) { r = 7 - r; c = 7 - c; } return r * 8 + c; };
const myLegal = () => { if (!legalCache) legalCache = K.s && K.s.t === K.me && !K.s.res ? legalMoves(structuredClone(K.s)) : []; return legalCache; };
const targets = f => myLegal().filter(m => m.f === f);
function tryMove(f, to) {
  const ms = targets(f).filter(m => m.to === to); if (!ms.length) return false;
  if (ms[0].pr) { promo = { f, to }; return true; }
  if (K.play({ f, to })) { sel = -1; return true; } return false;
}
const K = duelKit({
  id: 'royalboard', title: 'Royal Board', R, aiDelay: 350, endDelay: 1800,
  onStart() { sel = -1; drag = null; promo = null; anim = null; legalCache = null; cursor = K.me === 0 ? 52 : 12; confirmResign = 0; hints = 3; hintMv = null; hintT = 0; window.__dbg = { get cursor() { return cursor; }, get sel() { return sel; }, get hints() { return hints; }, get n() { return K.hist.length; } }; },
  onMove(mv) {
    legalCache = null; sel = -1; const s = K.s;
    anim = { f: mv.f, to: mv.to, t: 0 }; hintMv = null;
    if (G_ && G_.fx) { if (s.res) G_.fx.sfx(s.res.w === K.me ? 'win' : s.res.w === -1 ? 'select' : 'lose'); else if (s.chk) { G_.fx.sfx('combo'); G_.fx.buzz(30); } else G_.fx.sfx(s.last && s.last.cap ? 'hit' : 'tap'); if (s.last && s.last.cap) G_.fx.shake(0.12); }
    if (L) { const [x, y] = sqXY(mv.to); if (s.last && s.last.cap) { burst(x + L.sq / 2, y + L.sq / 2, s.t === 0 ? '#e9ecff' : '#fff1d6', 16, 160); FX.shake = 0.12; } }
    if (s.chk && !s.res) { flashChk = 1.2; if (L) floatText('Check!', G_.W / 2, L.y0 + L.S / 2, '#ff4f6a', 34); }
    if (s.res && s.res.mate && L) floatText('Checkmate!', G_.W / 2, L.y0 + L.S / 2, '#ffd23f', 38);
    window.__dbg = { n: K.hist.length, fen: s.b.join(''), t: s.t, chk: s.chk, res: s.res, get cursor() { return cursor; }, get sel() { return sel; }, get hints() { return hints; } };
  },
  onSync() { legalCache = null; anim = null; },
});
function onDown(G, x, y) {
  if (promo) { const id = btnHit(x, y); if (id && id.startsWith('pr')) { const pr = id[2]; if (K.play({ ...promo, pr })) sel = -1; promo = null; } else if (id !== 'promoBg') promo = null; return; }
  const id = btnHit(x, y);
  if (id === 'hint') { useHint(); return; }
  if (id === 'resign') { if (confirmResign > 0) { K.play({ resign: 1 }); confirmResign = 0; } else confirmResign = 3; return; }
  const sq = hitSq(x, y); if (sq < 0 || !K.myTurn()) { sel = -1; return; }
  cursor = sq;
  if (sel >= 0 && sel !== sq && tryMove(sel, sq)) return;
  const p = K.s.b[sq];
  if (p !== '.' && side(p) === K.me) { sel = sq; drag = { sq, x, y, sx: x, sy: y, moved: false }; } else sel = -1;
}
game2d({
  id: 'royalboard', title: 'Royal Board', onKey: (g, e) => rbKey(e),
  howto: 'Tap a piece, then tap where it goes (or drag it). Checkmate the other king to win. Stuck vs the Bot? Use one of your 3 hints per game.<br><b>Keys:</b> arrows/WASD move the cursor · Space/Enter pick up / place · X drop the piece · H hint (vs Bot) · promotion: ←/→ + Enter or 1–4.',
  keys: '[Arrows] cursor · [Space] pick / place · [X] drop · [H] hint (Bot) · [1-4] promote',
  init(G) {
    K.init(G);
    G.onDown((x, y) => onDown(G, x, y));
    G.onMove((x, y, down) => { if (drag && down) { drag.x = x; drag.y = y; if (Math.hypot(x - drag.sx, y - drag.sy) > 8) drag.moved = true; } });
    G.onUp((x, y) => { if (!drag) return; const sq = hitSq(x, y), d = drag; drag = null; if (sq >= 0 && sq !== d.sq) tryMove(d.sq, sq); });
    G.onPress(k => {
      if (promo) { if (k === 'left') promoI = (promoI + 3) % 4; if (k === 'right') promoI = (promoI + 1) % 4; if (k === 'act') { const pr = 'qrbn'[promoI]; if (K.play({ ...promo, pr })) sel = -1; promo = null; } return; }
      if (!K.s) return; const d = flip() ? -1 : 1; let r = cursor >> 3, c = cursor & 7;
      if (k === 'left') c = Math.max(0, Math.min(7, c - d)); if (k === 'right') c = Math.max(0, Math.min(7, c + d)); if (k === 'up') r = Math.max(0, Math.min(7, r - d)); if (k === 'down') r = Math.max(0, Math.min(7, r + d));
      cursor = r * 8 + c;
      if (k === 'act' && K.myTurn()) { if (sel >= 0 && tryMove(sel, cursor)) return; const p = K.s.b[cursor]; const ns = p !== '.' && side(p) === K.me ? cursor : -1; G.fx.sfx(ns >= 0 ? 'select' : sel >= 0 ? 'hurt' : 'tap'); sel = ns; }
      else if (k !== 'act') G.fx.sfx('step');
    });
    rbKey = e => { if (e.repeat) return; if (promo) { const m = /^Digit([1-4])$/.exec(e.code); if (m) { const pr = 'qrbn'[+m[1] - 1]; if (K.play({ ...promo, pr })) sel = -1; promo = null; } if (e.code === 'KeyX' || e.code === 'Backspace') promo = null; return; }
      if (e.code === 'KeyH') useHint(); if ((e.code === 'KeyX' || e.code === 'Backspace') && sel >= 0) { sel = -1; G.fx.sfx('tap'); } };
  },
  start(G) { K.start(G); },
  update(G, dt) { K.update(G, dt); fxUpdate(dt); if (anim) { anim.t += dt * 5; if (anim.t >= 1) anim = null; } flashChk = Math.max(0, flashChk - dt); hintT = Math.max(0, hintT - dt); if (!hintT) hintMv = null; confirmResign = Math.max(0, confirmResign - dt); },
  draw(G, ctx, t) {
    backdrop(G, ctx, t, '#1d1838', '#0a0912', ['#ffd23f', '#b05cff', '#21d4c4']);
    btnReset(); if (!K.s) return;
    lay(G); const { S, sq, x0, y0 } = L, s = K.s;
    ctx.save(); if (FX.shake) ctx.translate((Math.random() - 0.5) * 6 * FX.shake / 0.12, (Math.random() - 0.5) * 6 * FX.shake / 0.12);
    K.bar(ctx, G, G.top + 36, ['#fff1d6', '#5d6488'], (c, p, x, y) => drawPiece(c, p === 0 ? 'K' : 'k', x - 13, y - 15, 26));
    // frame
    frame(ctx, x0 - 12, y0 - 12, S + 24, S + 24, '#6b4425');
    const files = 'abcdefgh';
    for (let i = 0; i < 64; i++) {
      const [x, y] = sqXY(i), lt = ((i >> 3) + (i & 7)) % 2 === 0;
      ctx.fillStyle = lt ? '#ecd9b4' : '#9a6b45'; ctx.fillRect(x, y, sq, sq);
      ctx.fillStyle = lt ? 'rgba(255,255,255,.22)' : 'rgba(255,255,255,.1)'; ctx.fillRect(x + 2, y + 2, sq - 4, sq * 0.14);
      ctx.fillStyle = 'rgba(0,0,0,.12)'; ctx.fillRect(x, y + sq - sq * 0.07, sq, sq * 0.07);
      if (s.last && (i === s.last.f || i === s.last.to)) { ctx.fillStyle = 'rgba(255,210,63,.38)'; ctx.fillRect(x, y, sq, sq); }
      if (i === sel) { ctx.fillStyle = 'rgba(33,212,196,.5)'; ctx.fillRect(x, y, sq, sq); }
      const vr = flip() ? 7 - (i >> 3) : i >> 3, vc = flip() ? 7 - (i & 7) : i & 7;
      if (vc === 0) text(ctx, String(8 - (i >> 3)), x + 7, y + 9, Math.max(9, sq * 0.17), lt ? '#9a6b45' : '#ecd9b4', 'center', 800);
      if (vr === 7) text(ctx, files[i & 7], x + sq - 7, y + sq - 9, Math.max(9, sq * 0.17), lt ? '#9a6b45' : '#ecd9b4', 'center', 800);
    }
    // check glow
    if (s.chk && !s.res || (s.res && s.res.mate)) { const [x, y] = sqXY(kingSq(s.b, s.t)); const g = ctx.createRadialGradient(x + sq / 2, y + sq / 2, 2, x + sq / 2, y + sq / 2, sq * 0.7); g.addColorStop(0, 'rgba(255,40,70,.95)'); g.addColorStop(1, 'rgba(255,40,70,0)'); ctx.fillStyle = g; ctx.fillRect(x - sq * 0.2, y - sq * 0.2, sq * 1.4, sq * 1.4); }
    // pieces
    for (let i = 0; i < 64; i++) {
      const p = s.b[i]; if (p === '.') continue; if (drag && drag.sq === i && drag.moved) continue;
      let [x, y] = sqXY(i);
      if (anim && anim.to === i) { const [fx, fy] = sqXY(anim.f), e = 1 - Math.pow(1 - anim.t, 3); x = fx + (x - fx) * e; y = fy + (y - fy) * e; }
      drawPiece(ctx, p, x, y, sq, i === sel ? 4 + Math.sin(t * 6) * 2 : 0);
    }
    // move hints
    if (sel >= 0 && K.myTurn()) for (const m of targets(sel)) { const [x, y] = sqXY(m.to); ctx.fillStyle = 'rgba(20,30,60,.4)'; ctx.beginPath(); if (s.b[m.to] !== '.' || m.ep) { ctx.lineWidth = sq * 0.08; ctx.strokeStyle = 'rgba(20,30,60,.45)'; ctx.arc(x + sq / 2, y + sq / 2, sq * 0.43, 0, 6.2832); ctx.stroke(); } else { ctx.arc(x + sq / 2, y + sq / 2, sq * 0.15, 0, 6.2832); ctx.fill(); } }
    if (hintMv) { const [ax, ay] = sqXY(hintMv.f), [bx, by] = sqXY(hintMv.to), h = sq / 2, al = Math.min(1, hintT) * (0.7 + Math.sin(t * 8) * 0.2); ctx.save(); ctx.globalAlpha = al; ctx.strokeStyle = '#ffd23f'; ctx.lineWidth = sq * 0.12; ctx.lineCap = 'round'; ctx.shadowColor = '#ffd23f'; ctx.shadowBlur = 14; ctx.beginPath(); ctx.moveTo(ax + h, ay + h); ctx.lineTo(bx + h, by + h); ctx.stroke(); ctx.beginPath(); ctx.arc(bx + h, by + h, sq * 0.2, 0, 6.283); ctx.fillStyle = '#ffd23f'; ctx.fill(); ctx.restore(); }
    if (!('ontouchstart' in window) && K.myTurn()) { const [x, y] = sqXY(cursor), p = 2 + Math.sin(t * 6) * 1.5, b = sq * 0.28; ctx.save(); ctx.strokeStyle = sel >= 0 ? '#ffd23f' : '#21d4c4'; ctx.lineWidth = 3; ctx.shadowColor = ctx.strokeStyle; ctx.shadowBlur = 10; ctx.beginPath(); for (const [cx, cy, dx, dy] of [[x + p, y + p, 1, 1], [x + sq - p, y + p, -1, 1], [x + p, y + sq - p, 1, -1], [x + sq - p, y + sq - p, -1, -1]]) { ctx.moveTo(cx + dx * b, cy); ctx.lineTo(cx, cy); ctx.lineTo(cx, cy + dy * b); } ctx.stroke(); ctx.restore(); }
    if (drag && drag.moved) drawPiece(ctx, s.b[drag.sq], drag.x - sq / 2, drag.y - sq * 0.7, sq * 1.1, 6);
    // captured rows
    const capRow = (list, y, mine) => { const cs = 22; list.forEach((p, i) => drawPiece(ctx, p, x0 + i * cs * 0.62, y, cs)); };
    capRow(s.caps[1 - K.me], y0 - 30); capRow(s.caps[K.me], y0 + S + 16);
    // status & resign
    const st = s.res ? '' : (s.chk && K.myTurn() ? 'Check! ' : '') + K.status();
    text(ctx, st, x0 + 4, y0 + S + 52, 16, K.myTurn() ? '#21d4c4' : PAL.muted, 'left', 900);
    if (!s.res && K.mode === 'bot') button(ctx, 'hint', G.W >= S + 260 ? x0 + S + 26 : S > 470 ? x0 + S - 200 : x0 + S - 96, G.W >= S + 260 ? y0 + S - 32 : S > 470 ? y0 + S + 36 : y0 + S + 72, 96, 32, 'Hint ' + hints, '#b08a1a', K.myTurn() && hints > 0, 14);
    if (!s.res) button(ctx, 'resign', x0 + S - 96, y0 + S + 36, 96, 32, confirmResign ? 'Sure?' : 'Resign', confirmResign ? '#e8344e' : '#3a4270', K.myTurn(), 14);
    fxDraw(ctx); ctx.restore();
    // promotion picker
    if (promo) {
      ctx.fillStyle = 'rgba(5,8,18,.7)'; ctx.fillRect(0, 0, G.W, G.H); BTN.push({ id: 'promoBg', x: 0, y: 0, w: G.W, h: G.H });
      const bw = Math.min(84, (G.W - 50) / 4), tot = bw * 4 + 30, bx = (G.W - tot) / 2, by = G.H / 2 - bw / 2;
      text(ctx, 'Promote to…', G.W / 2, by - 30, 22, '#fff', 'center', 900);
      'qrbn'.split('').forEach((pr, i) => { const x = bx + i * (bw + 10); block(ctx, x, by, bw, bw, i === promoI ? '#21d4c4' : '#3d7bff', 14); text(ctx, String(i + 1), x + 10, by + 12, 12, '#fff', 'center', 900); drawPiece(ctx, K.me === 0 ? pr.toUpperCase() : pr, x + bw * 0.08, by + bw * 0.02, bw * 0.84); BTN.push({ id: 'pr' + pr, x, y: by, w: bw, h: bw }); });
    }
  },
});
window.__t = Object.assign(window.__t || {}, { legal: () => myLegal().length, perft(d) { const s = R.init(); const f = (d) => { if (!d) return 1; let n = 0; for (const m of legalMoves(s)) { const u = make(s, m); n += f(d - 1); unmake(s, m, u); } return n; }; return f(d); } });
