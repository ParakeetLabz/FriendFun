// Flip Disc — reversi/othello: outflank to flip discs, most discs wins. Real player online or the Bot.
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
    const msg = (o.endMsg && o.endMsg(r, win)) || r.msg || (r.w === -1 ? 'Draw!' : win ? (K.mode === 'bot' ? 'You beat the Bot!' : `You beat ${K.opp}!`) : (K.mode === 'bot' ? 'Bot wins' : `${K.opp} wins`));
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

const D8 = [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]];
function flipsFor(b, i, p) {
  if (b[i] >= 0) return null; const r = i >> 3, c = i & 7, out = [];
  for (const [dr, dc] of D8) { const line = []; let y = r + dr, x = c + dc; while (y >= 0 && y < 8 && x >= 0 && x < 8 && b[y * 8 + x] === 1 - p) { line.push(y * 8 + x); y += dr; x += dc; } if (line.length && y >= 0 && y < 8 && x >= 0 && x < 8 && b[y * 8 + x] === p) out.push(...line); }
  return out.length ? out : null;
}
function movesOf(b, p) { const m = []; for (let i = 0; i < 64; i++) if (b[i] < 0 && flipsFor(b, i, p)) m.push(i); return m; }
const count = (b, p) => b.reduce((n, v) => n + (v === p), 0);
const R = {
  init() { const b = Array(64).fill(-1); b[27] = 1; b[36] = 1; b[28] = 0; b[35] = 0; return { b, t: 0, res: null, last: -1, flips: [], pass: -1 }; },
  toMove: s => s.res ? 0 : s.t,
  result: s => s.res,
  apply(s, mv) {
    if (s.res || mv.p !== s.t) return false;
    if (mv.resign) { s.res = { w: 1 - s.t }; return true; }
    const f = flipsFor(s.b, mv.i, s.t); if (!(mv.i >= 0 && mv.i < 64) || !f) return false;
    s.b[mv.i] = s.t; for (const j of f) s.b[j] = s.t; s.last = mv.i; s.flips = f; s.pass = -1;
    s.t = 1 - s.t;
    if (!movesOf(s.b, s.t).length) {
      if (movesOf(s.b, 1 - s.t).length) { s.pass = s.t; s.t = 1 - s.t; }
      else { const a = count(s.b, 0), z = count(s.b, 1); s.res = { w: a === z ? -1 : a > z ? 0 : 1, score: [a, z] }; }
    }
    return true;
  },
  ai(s, level, p) { return { i: think(s.b, p, level) } },
};
// ---- Bot ----
const W = [120, -20, 20, 5, 5, 20, -20, 120, -20, -40, -5, -5, -5, -5, -40, -20, 20, -5, 15, 3, 3, 15, -5, 20, 5, -5, 3, 3, 3, 3, -5, 5, 5, -5, 3, 3, 3, 3, -5, 5, 20, -5, 15, 3, 3, 15, -5, 20, -20, -40, -5, -5, -5, -5, -40, -20, 120, -20, 20, 5, 5, 20, -20, 120];
function evalB(b, p) {
  let s = 0, empt = 0; for (let i = 0; i < 64; i++) { if (b[i] === p) s += W[i]; else if (b[i] === 1 - p) s -= W[i]; else empt++; }
  if (empt < 12) s += (count(b, p) - count(b, 1 - p)) * 6;
  s += (movesOf(b, p).length - movesOf(b, 1 - p).length) * 5;
  return s;
}
let deadline = 0;
function play(b, i, p) { const c = b.slice(); c[i] = p; for (const j of flipsFor(b, i, p)) c[j] = p; return c; }
function ab(b, p, d, a, be, passed) {
  if (performance.now() > deadline) throw 0;
  const ms = movesOf(b, p);
  if (!ms.length) { if (passed) { const df = count(b, p) - count(b, 1 - p); return df > 0 ? 10000 + df : df < 0 ? -10000 + df : 0; } return -ab(b, 1 - p, d, -be, -a, true); }
  if (d <= 0) return evalB(b, p);
  ms.sort((x, y) => W[y] - W[x]);
  let best = -1e9; for (const i of ms) { const v = -ab(play(b, i, p), 1 - p, d - 1, -be, -a, false); if (v > best) best = v; if (v > a) a = v; if (a >= be) break; }
  return best;
}
function think(b, p, level) {
  let ms = shuffle(movesOf(b, p)); if (!ms.length) return -1;
  if (level === 0) { if (Math.random() < 0.4) return ms[0]; return ms.map(i => [flipsFor(b, i, p).length + W[i] * 0.05 + Math.random() * 2, i]).sort((a, c) => c[0] - a[0])[0][1]; }
  const maxD = level === 1 ? 3 : 7; deadline = performance.now() + (level === 1 ? 500 : 1300);
  let best = ms[0];
  for (let d = 1; d <= maxD; d++) { try { let a = -1e9, bm = ms[0]; const sc = []; for (const i of ms) { const v = -ab(play(b, i, p), 1 - p, d - 1, -1e9, -a, false); sc.push([v, i]); if (v > a) { a = v; bm = i; } } best = bm; ms = sc.sort((x, y) => y[0] - x[0]).map(x => x[1]); } catch (e) { break; } }
  return best;
}
// ---- drawing ----
const COLS = ['#2b2f55', '#f6f3ff'], RIM = ['#14162c', '#b9bfe0'];
function disc(ctx, x, y, r, p, flipT = 1) { // flipT 0..1 (0 = showing old colour edge-on)
  const sy = Math.abs(Math.cos((1 - flipT) * Math.PI)), col = flipT < 0.5 ? 1 - p : p;
  ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.beginPath(); ctx.ellipse(x, y + r * 0.22, r, r * Math.max(0.2, sy) * 0.95, 0, 0, 6.2832); ctx.fill();
  const lift = (1 - sy) * r * 0.6; y -= lift;
  ctx.fillStyle = RIM[col]; ctx.beginPath(); ctx.ellipse(x, y + r * 0.12, r, r * Math.max(0.12, sy), 0, 0, 6.2832); ctx.fill();
  const g = ctx.createRadialGradient(x - r * 0.35, y - r * 0.35 * sy, r * 0.1, x, y, r); g.addColorStop(0, col ? '#ffffff' : '#4a5190'); g.addColorStop(1, COLS[col]);
  ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(x, y, r, r * Math.max(0.1, sy), 0, 0, 6.2832); ctx.fill();
  if (sy > 0.5) { ctx.globalAlpha = (sy - 0.5) * 2; block(ctx, x - r * 0.32, y - r * 0.32 * sy, r * 0.64, r * 0.64 * sy, col ? '#dcd8f5' : '#3c427a', r * 0.14); ctx.globalAlpha = 1; }
}
let hov = -1, kbUsed = 0, L = null, anim = {}, cursor = 19, legal = null, confirmR = 0, passMsg = 0;
function lay(G) { const top = G.top + 84, avail = Math.min(G.W - 34, G.H - top - 96), S = Math.floor(Math.max(200, Math.min(avail, 560)) / 8) * 8; return (L = { S, sq: S / 8, x0: Math.round((G.W - S) / 2), y0: top + 10 }); }
const sqXY = i => [L.x0 + (i & 7) * L.sq, L.y0 + (i >> 3) * L.sq];
const hitSq = (x, y) => { if (!L) return -1; const c = Math.floor((x - L.x0) / L.sq), r = Math.floor((y - L.y0) / L.sq); return c < 0 || c > 7 || r < 0 || r > 7 ? -1 : r * 8 + c; };
const myMoves = () => { if (!legal) legal = K.s && K.s.t === K.me && !K.s.res ? movesOf(K.s.b, K.me) : []; return legal; };
function place(i) { if (!K.myTurn() || i < 0) return; cursor = i; if (myMoves().includes(i)) K.play({ i }); }
const K = duelKit({
  id: 'flipdisc', title: 'Flip Disc', R, aiDelay: 500, endDelay: 1800,
  endMsg(r, win) { if (!r.score) return null; const m = r.score[K.me], o = r.score[1 - K.me]; return r.w === -1 ? `Draw ${m}–${o}` : win ? `You win ${m}–${o}!` : `${K.mode === 'bot' ? 'Bot' : K.opp} wins ${o}–${m}`; },
  onStart() { anim = {}; legal = null; confirmR = 0; passMsg = 0; },
  onMove(mv) {
    legal = null; const s = K.s; if (mv.resign) return;
    anim[mv.i] = { t: 0.4, p: mv.p, drop: 1 };
    const r0 = mv.i >> 3, c0 = mv.i & 7;
    for (const j of s.flips) { const d = Math.max(Math.abs((j >> 3) - r0), Math.abs((j & 7) - c0)); anim[j] = { t: -d * 0.09, p: mv.p }; }
    if (L) { const [x, y] = sqXY(mv.i); burst(x + L.sq / 2, y + L.sq / 2, mv.p ? '#ffffff' : '#7c86ff', 8 + s.flips.length * 2, 120); if (s.flips.length >= 5) floatText('+' + s.flips.length, x + L.sq / 2, y, '#ffd23f', 24); }
    if (G_) { const mine = mv.p === K.me, nf = s.flips.length, corner = [0, 7, 56, 63].includes(mv.i); G_.fx.sfx(corner ? 'power' : nf >= 5 ? 'combo' : mine ? 'tap' : 'step'); if (nf >= 4) G_.fx.combo(nf); if (nf >= 6) G_.fx.shake(0.4 + nf * 0.04);
      if (corner && L) { const [x, y] = sqXY(mv.i); floatText(mine ? 'CORNER!' : 'Corner lost', x + L.sq / 2, y - 10, mine ? '#21d4c4' : '#ff8a8a', 20); if (mine) G_.fx.flash('#21d4c4', 0.15); } }
    if (s.pass >= 0) passMsg = 2.2;
    window.__dbg = { n: K.hist.length, b: s.b.map(v => v + 1).join(''), t: s.t };
  },
  onSync() { legal = null; anim = {}; },
});
// online: no pause / restart mid-match (the other player keeps going)
addEventListener('keydown', e => { if (K.mode === 'online' && G_ && G_.state === 'play' && (e.code === 'Escape' || e.code === 'KeyR')) { e.stopImmediatePropagation(); e.preventDefault(); } }, true);
game2d({
  id: 'flipdisc', title: 'Flip Disc',
  howto: 'Place a disc so it traps a line of the other colour between two of yours — they all flip! Most discs at the end wins. Hover (or move the keyboard cursor) over a glowing spot to preview which discs will flip — corners can never be flipped back!',
  keys: '[Arrows] / [WASD] move cursor · [Space] place disc · [X] resign',
  init(G) {
    K.init(G);
    G.onTap((x, y) => { const id = btnHit(x, y); if (id === 'resign') { if (confirmR > 0) { K.play({ resign: 1 }); confirmR = 0; } else confirmR = 3; return; } place(hitSq(x, y)); });
    G.onPress(k => { let r = cursor >> 3, c = cursor & 7; if (k === 'left') c--; if (k === 'right') c++; if (k === 'up') r--; if (k === 'down') r++; cursor = Math.max(0, Math.min(7, r)) * 8 + Math.max(0, Math.min(7, c)); if (k === 'act') place(cursor); else G.fx.sfx('step'); kbUsed = 1; });
    G.onMove((x, y) => { hov = hitSq(x, y); kbUsed = 0; });
  },
  onKey(G, e) { if (e.code === 'KeyX' && !e.repeat && K.s && !K.s.res) { if (confirmR > 0) { K.play({ resign: 1 }); confirmR = 0; } else confirmR = 3; } },
  start(G) { K.start(G); },
  update(G, dt) { K.update(G, dt); fxUpdate(dt); confirmR = Math.max(0, confirmR - dt); passMsg = Math.max(0, passMsg - dt); for (const k in anim) { anim[k].t += dt * 2.6; if (anim[k].t >= 1) delete anim[k]; } },
  draw(G, ctx, t) {
    backdrop(G, ctx, t, '#0f2a22', '#050c0a', ['#21d4c4', '#f6f3ff', '#3fd65a']);
    btnReset(); if (!K.s) return;
    lay(G); const { S, sq, x0, y0 } = L, s = K.s;
    K.bar(ctx, G, G.top + 36, ['#7c86ff', '#f6f3ff'], (c, p, x, y) => disc(c, x, y, 10, p));
    frame(ctx, x0 - 12, y0 - 12, S + 24, S + 24, '#3b2a1f');
    for (let i = 0; i < 64; i++) {
      const [x, y] = sqXY(i), alt = ((i >> 3) + (i & 7)) % 2;
      block(ctx, x + 1.5, y + 1.5, sq - 3, sq - 3, alt ? '#2d8a5a' : '#329663', sq * 0.12);
      if (i === s.last) { ctx.fillStyle = 'rgba(255,210,63,.28)'; rr(ctx, x + 2, y + 2, sq - 4, sq - 4, sq * 0.12); ctx.fill(); }
    }
    for (const [r, c] of [[2, 2], [2, 6], [6, 2], [6, 6]]) { ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.beginPath(); ctx.arc(x0 + c * sq, y0 + r * sq, 3.5, 0, 6.2832); ctx.fill(); }
    if (K.myTurn()) for (const i of myMoves()) { const [x, y] = sqXY(i); ctx.globalAlpha = 0.35 + 0.15 * Math.sin(t * 5 + i); disc(ctx, x + sq / 2, y + sq / 2, sq * 0.16, K.me); ctx.globalAlpha = 1; }
    for (let i = 0; i < 64; i++) {
      const v = s.b[i]; if (v < 0) continue; const [x, y] = sqXY(i), a = anim[i];
      if (a && a.drop) { const e = Math.max(0, Math.min(1, (a.t - 0.4) / 0.6)); disc(ctx, x + sq / 2, y + sq / 2, sq * 0.4 * (1 + 0.25 * Math.sin(e * Math.PI)), v); }
      else disc(ctx, x + sq / 2, y + sq / 2, sq * 0.4, v, a ? Math.max(0, Math.min(1, a.t)) : 1);
    }
    if (!('ontouchstart' in window) && K.myTurn()) { const pv = kbUsed || hov < 0 ? cursor : hov, f = myMoves().includes(pv) ? flipsFor(s.b, pv, K.me) : null, pu = 0.5 + 0.5 * Math.sin(t * 6);
      if (f) { ctx.save(); ctx.strokeStyle = 'rgba(255,210,63,' + (0.45 + pu * 0.45) + ')'; ctx.lineWidth = 3; for (const j of f) { const [fx, fy] = sqXY(j); ctx.beginPath(); ctx.arc(fx + sq / 2, fy + sq / 2, sq * 0.44, 0, 6.2832); ctx.stroke(); } ctx.restore(); const [px, py] = sqXY(pv); ctx.globalAlpha = 0.6; disc(ctx, px + sq / 2, py + sq / 2, sq * 0.36, K.me); ctx.globalAlpha = 1; text(ctx, '+' + f.length, px + sq * 0.8, py + sq * 0.18, sq * 0.3, '#ffd23f', 'center', 900); }
      const [x, y] = sqXY(cursor); ctx.save(); ctx.shadowColor = '#fff'; ctx.shadowBlur = 6 + pu * 8; ctx.strokeStyle = 'rgba(255,255,255,.85)'; ctx.lineWidth = 2.5; rr(ctx, x + 3, y + 3, sq - 6, sq - 6, sq * 0.12); ctx.stroke(); ctx.restore(); }
    const a = count(s.b, K.me), z = count(s.b, 1 - K.me);
    disc(ctx, x0 + 14, y0 + S + 36, 11, K.me); text(ctx, String(a), x0 + 32, y0 + S + 36, 18, '#fff', 'left', 900);
    disc(ctx, x0 + 80, y0 + S + 36, 11, 1 - K.me); text(ctx, String(z), x0 + 98, y0 + S + 36, 18, '#fff', 'left', 900);
    let st = K.status(); if (passMsg > 0 && s.pass >= 0) st = (s.pass === K.me ? 'No moves — you pass' : (K.mode === 'bot' ? 'Bot' : K.opp) + ' has no moves — passes');
    text(ctx, st, x0 + 4, y0 + S + 66, 15, K.myTurn() ? '#21d4c4' : PAL.muted, 'left', 900);
    if (!s.res) button(ctx, 'resign', x0 + S - 96, y0 + S + 22, 96, 32, confirmR ? 'Sure?' : 'Resign', confirmR ? '#e8344e' : '#3a4270', K.myTurn(), 14);
    fxDraw(ctx);
  },
});
