// Box Claim — take turns drawing lines between dots; close a box to claim it and move again. Play a real person online or the Bot.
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
const N = 5, HN = (N + 1) * N, EN = HN * 2, COLS = ['#21d4c4', '#ff7a1a'];
// edges: 0..HN-1 horizontal (r 0..N, c 0..N-1) ; HN.. vertical (r 0..N-1, c 0..N)
const hE = (r, c) => r * N + c, vE = (r, c) => HN + r * (N + 1) + c;
const boxEdges = b => { const r = Math.floor(b / N), c = b % N; return [hE(r, c), hE(r + 1, c), vE(r, c), vE(r, c + 1)]; };
const BOXE = Array.from({ length: N * N }, (_, b) => boxEdges(b));
const EBOX = Array.from({ length: EN }, () => []);
BOXE.forEach((es, b) => es.forEach(e => EBOX[e].push(b)));
const sides = (s, b) => BOXE[b].reduce((n, e) => n + (s.e[e] >= 0 ? 1 : 0), 0);
const R = {
  init() { return { e: Array(EN).fill(-1), bx: Array(N * N).fill(-1), t: 0, sc: [0, 0], res: null, n: 0 }; },
  toMove: s => s.res ? 0 : s.t,
  result: s => s.res,
  apply(s, mv) {
    if (s.res || mv.p !== s.t || !(mv.e >= 0 && mv.e < EN) || s.e[mv.e] >= 0) return false;
    s.e[mv.e] = s.t; s.n++; let got = 0;
    for (const b of EBOX[mv.e]) if (s.bx[b] < 0 && sides(s, b) === 4) { s.bx[b] = s.t; s.sc[s.t]++; got++; }
    mv.got = got;
    if (s.sc[0] + s.sc[1] === N * N) s.res = { w: s.sc[0] === s.sc[1] ? -1 : s.sc[0] > s.sc[1] ? 0 : 1 };
    else if (!got) s.t = 1 - s.t;
    return true;
  },
  ai(s, level, p) { return { e: think(s, level, p) }; },
};
const free = s => { const a = []; for (let e = 0; e < EN; e++) if (s.e[e] < 0) a.push(e); return a; };
const rnd = a => a[Math.floor(Math.random() * a.length)];
function takes(s) { return free(s).filter(e => EBOX[e].some(b => s.bx[b] < 0 && sides(s, b) === 3)); }
function safe(s) { return free(s).filter(e => EBOX[e].every(b => sides(s, b) < 2)); }
// how many boxes the mover would hand over after drawing edge e (opponent greedily takes)
function giveaway(s, e) {
  const c = { e: s.e.slice(), bx: s.bx.slice() }; c.e[e] = 9;
  let n = 0;
  for (const b of EBOX[e]) if (c.bx[b] < 0 && sides(c, b) === 4) c.bx[b] = 8; // we closed it ourselves
  for (let guard = 0; guard < 60; guard++) {
    const t = free(c).find(x => EBOX[x].some(b => c.bx[b] < 0 && sides(c, b) === 3)); if (t == null) break;
    c.e[t] = 9; for (const b of EBOX[t]) if (c.bx[b] < 0 && sides(c, b) === 4) { c.bx[b] = 9; n++; }
  }
  return n;
}
function think(s, level, p) {
  const all = free(s); if (!all.length) return null;
  const tk = takes(s);
  if (level === 0) { if (tk.length && Math.random() < 0.7) return rnd(tk); const sf = safe(s); return rnd(sf.length && Math.random() < 0.6 ? sf : all); }
  const sf = safe(s);
  if (tk.length) return rnd(tk);
  if (sf.length) return rnd(sf);
  if (level === 1 && Math.random() < 0.35) return rnd(all);
  let best = null, bv = 1e9;
  for (const e of all) { const v = giveaway(s, e) + Math.random() * 0.1; if (v < bv) { bv = v; best = e; } }
  return best;
}
// ---------- view ----------
let lay = null, cur = 0, lines = [], claims = [], hints = 3, hintE = -1, hintT = 0, G2 = null, streak = 0;
function hint() { if (!K.myTurn()) return; if (K.mode !== 'bot') { G2.fx.toast('Hints are for Bot games'); return; } if (hints <= 0) { G2.fx.toast('No hints left'); return; } const e = think(structuredClone(K.s), 2, K.me); if (e == null) return; hints--; hintE = cur = e; hintT = 2.5; G2.fx.sfx('power'); G2.fx.toast('Hint: try the glowing line (' + hints + ' left)'); }
function layout(G) {
  const topY = G.top + 104, avail = Math.min(G.W - 64, G.H - topY - 70);
  const cell = Math.floor(Math.min(84, avail / N)), w = cell * N;
  return (lay = { cell, x0: Math.round((G.W - w) / 2), y0: topY + Math.max(0, Math.round((G.H - topY - 70 - w) / 2)), w });
}
function edgePts(e, L) {
  if (e < HN) { const r = Math.floor(e / N), c = e % N; return [L.x0 + c * L.cell, L.y0 + r * L.cell, L.x0 + (c + 1) * L.cell, L.y0 + r * L.cell]; }
  const i = e - HN, r = Math.floor(i / (N + 1)), c = i % (N + 1); return [L.x0 + c * L.cell, L.y0 + r * L.cell, L.x0 + c * L.cell, L.y0 + (r + 1) * L.cell];
}
function edgeAt(x, y) {
  const L = lay; if (!L || !K.s) return -1; let best = -1, bd = L.cell * 0.42;
  for (let e = 0; e < EN; e++) { const [a, b, c, d] = edgePts(e, L), mx = (a + c) / 2, my = (b + d) / 2; const dist = Math.hypot((x - mx) * (a === c ? 1.3 : 0.75), (y - my) * (a === c ? 0.75 : 1.3)); if (dist < bd) { bd = dist; best = e; } }
  return best;
}
function tryPlay(e) { if (!K.myTurn() || e < 0 || K.s.e[e] >= 0) return; K.play({ e }); }
function critter(ctx, x, y, s, col, t, k) {
  const bob = Math.sin(t * 3 + k) * s * 0.03;
  block(ctx, x + s * 0.12, y + s * 0.14 + bob, s * 0.76, s * 0.72, col, s * 0.18);
  ctx.fillStyle = '#10142a'; const ey = y + s * 0.42 + bob, blink = (Math.sin(t * 1.7 + k * 2.1) > 0.97) ? 0.15 : 1;
  ctx.fillRect(x + s * 0.32, ey, s * 0.1, s * 0.13 * blink); ctx.fillRect(x + s * 0.58, ey, s * 0.1, s * 0.13 * blink);
  ctx.fillStyle = '#fff'; ctx.fillRect(x + s * 0.34, ey + s * 0.01, s * 0.04, s * 0.04); ctx.fillRect(x + s * 0.6, ey + s * 0.01, s * 0.04, s * 0.04);
  ctx.strokeStyle = '#10142a'; ctx.lineWidth = Math.max(1.5, s * 0.04); ctx.beginPath(); ctx.arc(x + s / 2, y + s * 0.6 + bob, s * 0.09, 0.2, Math.PI - 0.2); ctx.stroke();
  ctx.fillStyle = 'rgba(255,120,150,.55)'; ctx.beginPath(); ctx.arc(x + s * 0.27, y + s * 0.62 + bob, s * 0.05, 0, 6.28); ctx.arc(x + s * 0.73, y + s * 0.62 + bob, s * 0.05, 0, 6.28); ctx.fill();
}
K = duelKit({
  id: 'boxclaim', title: 'Box Claim', R, botFirst: true,
  onStart() { lines = []; claims = []; cur = 0; hints = 3; hintE = -1; hintT = 0; streak = 0; window.__dbg = { n: 0 }; },
  onMove(mv) {
    lines.push({ e: mv.e, p: mv.p, t: 0 }); hintE = -1;
    if (G2) { if (mv.got) { streak = mv.p === K.me ? streak + 1 : 0; G2.fx.sfx('coin'); G2.fx.buzz(25); if (mv.p === K.me && streak >= 2) G2.fx.combo(streak); } else { if (mv.p === K.me) streak = 0; G2.fx.sfx(mv.p === K.me ? 'tap' : 'select'); } }
    const L = lay; if (L && mv.got) for (const b of EBOX[mv.e]) if (K.s.bx[b] === mv.p && !claims.find(c => c.b === b)) {
      claims.push({ b, p: mv.p, t: 0 }); const x = L.x0 + (b % N + 0.5) * L.cell, y = L.y0 + (Math.floor(b / N) + 0.5) * L.cell; burst(x, y, COLS[mv.p], 14, 150); floatText('+1', x, y - 10, COLS[mv.p]); FX.shake = 0.08;
    }
    window.__dbg = { n: K.hist.length, sc: K.s.sc.join('-'), e: K.s.e.map(v => v < 0 ? '.' : v).join('') };
  },
  onSync() { lines = []; claims = []; K.s.e.forEach((p, e) => { if (p >= 0) lines.push({ e, p, t: 1 }); }); K.s.bx.forEach((p, b) => { if (p >= 0) claims.push({ b, p, t: 1 }); }); },
});
game2d({
  id: 'boxclaim', title: 'Box Claim',
  keys: '[←] [↑] [→] [↓] / [W] [A] [S] [D] move cursor · [Space] / [Enter] draw line · [Q] / [E] hint (vs Bot, 3 per game)',
  howto: 'Tap between two dots to draw a line (or move the glowing cursor with the arrows and press Space). Boxes with 3 sides glow gold — grab them! Stuck vs the Bot? Q / E or the Hint button (3 per game).<br> Close the 4th side of a box to claim it and go again. Most boxes wins!',
  init(G) {
    K.init(G); G2 = G;
    G.onTap((x, y) => { if (btnHit(x, y) === 'hint') return hint(); tryPlay(edgeAt(x, y)); });
    G.onMove((x, y) => { const e = edgeAt(x, y); if (e >= 0) cur = e; });
    G.onPress(k => {
      if (!K.s) return;
      if (k === 'act') return tryPlay(cur);
      if (k === 'use' || k === 'alt') return hint();
      const L = lay; if (!L) return; const [a, b, c, d] = edgePts(cur, L); const mx = (a + c) / 2, my = (b + d) / 2;
      const dir = { left: [-1, 0], right: [1, 0], up: [0, -1], down: [0, 1] }[k]; if (!dir) return;
      let best = cur, bd = 1e9;
      for (let e = 0; e < EN; e++) { const [p, q, r, s] = edgePts(e, L), ex = (p + r) / 2 - mx, ey = (q + s) / 2 - my; const along = ex * dir[0] + ey * dir[1]; if (along <= 1) continue; const off = Math.abs(ex * dir[1] - ey * dir[0]); const sc = along + off * 2.2; if (sc < bd) { bd = sc; best = e; } }
      if (best !== cur) G.fx.sfx('step'); cur = best; window.__dbg = Object.assign(window.__dbg || {}, { cur, hints });
    });
  },
  start(G) { K.start(G); },
  update(G, dt) { K.update(G, dt); fxUpdate(dt); hintT = Math.max(0, hintT - dt); if (!hintT) hintE = -1; for (const l of lines) l.t = Math.min(1, l.t + dt * 5); for (const c of claims) c.t = Math.min(1, c.t + dt * 3.5); },
  draw(G, ctx, t) {
    backdrop(G, ctx, t, '#102a3a', '#071019', ['#21d4c4', '#ff7a1a', '#ffd23f']);
    btnReset(); if (!K.s) return;
    const L = layout(G), { cell, x0, y0, w } = L;
    ctx.save(); if (FX.shake) ctx.translate((Math.random() - 0.5) * 7 * FX.shake / 0.08, (Math.random() - 0.5) * 7 * FX.shake / 0.08);
    K.bar(ctx, G, G.top + 30, COLS);
    // score chips
    for (let p = 0; p < 2; p++) { const bw = Math.min(170, (G.W - 36) / 2), x = p === 0 ? G.W / 2 - bw - 6 : G.W / 2 + 6; text(ctx, K.s.sc[p] + (K.s.sc[p] === 1 ? ' box' : ' boxes'), x + bw / 2, G.top + 86, 15, COLS[p], 'center', 900); }
    // board plate
    ctx.shadowColor = 'rgba(0,0,0,.5)'; ctx.shadowBlur = 24;
    const pg = ctx.createLinearGradient(0, y0 - 20, 0, y0 + w + 20); pg.addColorStop(0, '#1d3c55'); pg.addColorStop(1, '#122739');
    ctx.fillStyle = pg; rr(ctx, x0 - 22, y0 - 22, w + 44, w + 44, 22); ctx.fill(); ctx.shadowBlur = 0;
    ctx.strokeStyle = 'rgba(255,255,255,.08)'; ctx.lineWidth = 2; rr(ctx, x0 - 22, y0 - 22, w + 44, w + 44, 22); ctx.stroke();
    // grid hints
    for (let b = 0; b < N * N; b++) { const bx = x0 + (b % N) * cell, by = y0 + Math.floor(b / N) * cell; ctx.fillStyle = (b + Math.floor(b / N)) % 2 ? 'rgba(255,255,255,.03)' : 'rgba(0,0,0,.08)'; ctx.fillRect(bx + 4, by + 4, cell - 8, cell - 8); }
    // claimed boxes
    for (const c of claims) { const bx = x0 + (c.b % N) * cell, by = y0 + Math.floor(c.b / N) * cell, k = c.t < 1 ? 1 + Math.sin(c.t * Math.PI) * 0.25 : 1, s = cell * 0.86 * Math.min(1, c.t * 1.6) * k; if (s > 2) critter(ctx, bx + (cell - s) / 2, by + (cell - s) / 2, s, COLS[c.p], t, c.b); }
    // ready-to-take glow (3 sides drawn)
    for (let b = 0; b < N * N; b++) if (K.s.bx[b] < 0 && sides(K.s, b) === 3) { const bx = x0 + (b % N) * cell, by = y0 + Math.floor(b / N) * cell; ctx.fillStyle = `rgba(255,210,63,${0.12 + 0.08 * Math.sin(t * 5 + b)})`; rr(ctx, bx + 6, by + 6, cell - 12, cell - 12, 8); ctx.fill(); }
    if (hintE >= 0 && K.s.e[hintE] < 0) { const [a, b, c, d] = edgePts(hintE, L); ctx.save(); ctx.shadowColor = '#ffd23f'; ctx.shadowBlur = 16; ctx.strokeStyle = '#ffd23f'; ctx.lineWidth = cell * 0.08; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(a, b); ctx.lineTo(c, d); ctx.stroke(); ctx.restore(); }
    if (K.mode === 'bot' && !K.ended) button(ctx, 'hint', G.W > 700 ? G.W - 100 : G.W / 2 - 44, G.W > 700 ? G.top + 62 : Math.min(G.H - 34, y0 + w + 64), 88, 28, 'Hint \u00d7' + hints, '#b8860b', hints > 0, 13);
    // hover / cursor
    const mine = K.myTurn();
    if (mine && cur >= 0 && K.s.e[cur] < 0) { const [a, b, c, d] = edgePts(cur, L); ctx.strokeStyle = COLS[K.me]; ctx.globalAlpha = 0.35 + 0.2 * Math.sin(t * 6); ctx.lineWidth = cell * 0.13; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(a, b); ctx.lineTo(c, d); ctx.stroke(); ctx.globalAlpha = 1; ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc((a + c) / 2, (b + d) / 2, cell * 0.12 + Math.sin(t * 6) * 2, 0, 6.28); ctx.stroke(); }
    // empty edge slots
    ctx.strokeStyle = 'rgba(255,255,255,.07)'; ctx.lineWidth = 3; ctx.setLineDash([4, 7]);
    for (let e = 0; e < EN; e++) if (K.s.e[e] < 0) { const [a, b, c, d] = edgePts(e, L); ctx.beginPath(); ctx.moveTo(a, b); ctx.lineTo(c, d); ctx.stroke(); }
    ctx.setLineDash([]);
    // drawn lines
    const last = K.lastMove ? K.lastMove.e : -1;
    for (const l of lines) {
      const [a, b, c, d] = edgePts(l.e, L), k = l.t, mx = (a + c) / 2, my = (b + d) / 2;
      const ax = mx + (a - mx) * k, ay = my + (b - my) * k, cx = mx + (c - mx) * k, cy = my + (d - my) * k;
      ctx.lineCap = 'round'; ctx.strokeStyle = shade(COLS[l.p], 0.55); ctx.lineWidth = cell * 0.14; ctx.beginPath(); ctx.moveTo(ax, ay + 2); ctx.lineTo(cx, cy + 2); ctx.stroke();
      ctx.strokeStyle = COLS[l.p]; ctx.lineWidth = cell * 0.12; ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(cx, cy); ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,.35)'; ctx.lineWidth = cell * 0.03; ctx.beginPath(); ctx.moveTo(ax, ay - cell * 0.025); ctx.lineTo(cx, cy - cell * 0.025); ctx.stroke();
      if (l.e === last) { ctx.globalAlpha = 0.5 + 0.5 * Math.sin(t * 8); ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(mx, my, cell * 0.05, 0, 6.28); ctx.fill(); ctx.globalAlpha = 1; }
    }
    // dots (voxel studs)
    const ds = Math.max(10, cell * 0.2);
    for (let r = 0; r <= N; r++) for (let c = 0; c <= N; c++) block(ctx, x0 + c * cell - ds / 2, y0 + r * cell - ds / 2, ds, ds, '#e9eefc', ds * 0.3);
    text(ctx, K.status(), G.W / 2, Math.min(G.H - 24, y0 + w + 46), 18, mine ? COLS[K.me] : PAL.muted, 'center', 900);
    fxDraw(ctx); ctx.restore();
  },
});
