// Five in Row — place stones on a 15×15 grid; first to line up five wins. Play a real person online or the Bot.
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
const S = 15, COLS = ['#ffd23f', '#3d7bff'], DIRS = [[0, 1], [1, 0], [1, 1], [1, -1]];
const R = {
  init() { return { b: Array(S * S).fill(-1), t: 0, res: null, line: null, n: 0 }; },
  toMove: s => s.res ? 0 : s.t,
  result: s => s.res,
  apply(s, mv) {
    if (s.res || mv.p !== s.t || !(mv.i >= 0 && mv.i < S * S) || s.b[mv.i] >= 0) return false;
    s.b[mv.i] = s.t; s.n++;
    const line = fiveAt(s.b, mv.i);
    if (line) { s.res = { w: s.t }; s.line = line; } else if (s.n === S * S) s.res = { w: -1 };
    s.t = 1 - s.t; return true;
  },
  ai(s, level, p) { return { i: think(s.b, level, p) }; },
};
function fiveAt(b, i) {
  const v = b[i], r0 = Math.floor(i / S), c0 = i % S;
  for (const [dr, dc] of DIRS) {
    const cells = [i];
    for (const sg of [1, -1]) { let r = r0 + dr * sg, c = c0 + dc * sg; while (r >= 0 && r < S && c >= 0 && c < S && b[r * S + c] === v) { cells.push(r * S + c); r += dr * sg; c += dc * sg; } }
    if (cells.length >= 5) return cells;
  }
  return null;
}
// pattern scoring: 'x' = mover, 'o' = blocked (opponent/wall), '.' = empty; patterns must include the centre
const PAT = [
  ['xxxxx', 1e6], ['.xxxx.', 6e4], ['xxxx.', 9e3], ['.xxxx', 9e3], ['xx.xx', 9e3], ['x.xxx', 9e3], ['xxx.x', 9e3],
  ['.xxx..', 3e3], ['..xxx.', 3e3], ['.xx.x.', 2.6e3], ['.x.xx.', 2.6e3],
  ['xxx..', 260], ['..xxx', 260], ['xx.x.', 220], ['.x.xx', 220], ['x..xx', 160], ['xx..x', 160], ['x.x.x', 160],
  ['..xx..', 240], ['.xx..', 90], ['..xx.', 90], ['.x.x.', 80], ['.x..x.', 50],
];
function lineStr(b, i, p, dr, dc) {
  const r0 = Math.floor(i / S), c0 = i % S; let s = '';
  for (let k = -5; k <= 5; k++) { if (!k) { s += 'x'; continue; } const r = r0 + dr * k, c = c0 + dc * k; if (r < 0 || r >= S || c < 0 || c >= S) s += 'o'; else { const v = b[r * S + c]; s += v < 0 ? '.' : v === p ? 'x' : 'o'; } }
  return s;
}
function cellScore(b, i, p) {
  let tot = 0, fours = 0, threes = 0;
  for (const [dr, dc] of DIRS) {
    const s = lineStr(b, i, p, dr, dc); let best = 8;
    for (const [pt, v] of PAT) { let k = s.indexOf(pt); while (k >= 0) { if (k <= 5 && k + pt.length > 5) { if (v > best) best = v; break; } k = s.indexOf(pt, k + 1); } if (best >= v) { /* patterns sorted mostly desc */ } }
    if (best >= 9e3 && best < 1e6) fours++; else if (best >= 2.6e3 && best < 9e3) threes++;
    tot += best;
  }
  if (fours >= 2 || (fours && threes)) tot += 5e4; else if (threes >= 2) tot += 1.2e4;
  return tot;
}
function cands(b) {
  const a = [], seen = new Uint8Array(S * S); let any = false;
  for (let i = 0; i < S * S; i++) if (b[i] >= 0) { any = true; const r = Math.floor(i / S), c = i % S; for (let dr = -2; dr <= 2; dr++) for (let dc = -2; dc <= 2; dc++) { const rr2 = r + dr, cc = c + dc; if (rr2 < 0 || rr2 >= S || cc < 0 || cc >= S) continue; const j = rr2 * S + cc; if (b[j] < 0 && !seen[j]) { seen[j] = 1; a.push(j); } } }
  return any ? a : [112];
}
function ranked(b, p) {
  return cands(b).map(i => ({ i, v: cellScore(b, i, p) + cellScore(b, i, 1 - p) * 0.92 + Math.random() * 3 })).sort((a, c) => c.v - a.v);
}
function wins(b, i, p) { if (b[i] >= 0) return false; b[i] = p; const f = fiveAt(b, i); b[i] = -1; return !!f; }
// cells along the 4 lines through m (within 4) where p would complete five
function fiveSpots(b, m, p) {
  const out = [], r0 = Math.floor(m / S), c0 = m % S;
  for (const [dr, dc] of DIRS) for (let k = -4; k <= 4; k++) { if (!k) continue; const r = r0 + dr * k, c = c0 + dc * k; if (r < 0 || r >= S || c < 0 || c >= S) continue; const j = r * S + c; if (b[j] < 0 && !out.includes(j) && wins(b, j, p)) out.push(j); }
  return out;
}
// victory by continuous fours: returns first move or -1
function vcf(b, p, depth, budget) {
  if (depth <= 0 || budget.n-- <= 0) return -1;
  for (const i of cands(b)) {
    if (cellScore4(b, i, p) === 0) continue;
    b[i] = p; const sp = fiveSpots(b, i, p);
    if (sp.length >= 2) { b[i] = -1; return i; }
    if (sp.length === 1) { const j = sp[0]; if (!wins(b, j, 1 - p)) { b[j] = 1 - p; const opWin = fiveSpots(b, j, 1 - p).length > 0; const r = opWin ? -1 : vcf(b, p, depth - 1, budget); b[j] = -1; if (r >= 0) { b[i] = -1; return i; } } }
    b[i] = -1;
  }
  return -1;
}
function lineCells(b, m) { const out = [], r0 = Math.floor(m / S), c0 = m % S; for (const [dr, dc] of DIRS) for (let k = -4; k <= 4; k++) { if (!k) continue; const r = r0 + dr * k, c = c0 + dc * k; if (r < 0 || r >= S || c < 0 || c >= S) continue; const j = r * S + c; if (b[j] < 0) out.push(j); } return out; }
function threeMade(b, i, p) { for (const [dr, dc] of DIRS) { const s = lineStr(b, i, p, dr, dc); for (const pt of ['.xxx..', '..xxx.', '.xx.x.', '.x.xx.']) { let k = s.indexOf(pt); while (k >= 0) { if (k <= 5 && k + pt.length > 5) return true; k = s.indexOf(pt, k + 1); } } } return false; }
// victory by continuous threats (fours + open threes), AND-OR search; returns first move or -1
function vct(b, p, depth, budget) {
  if (depth <= 0 || budget.n <= 0) return -1;
  const cs = cands(b), o = 1 - p;
  const oppFour = cs.some(j => cellScore4(b, j, o) > 0);
  for (const i of cs) {
    if (budget.n-- <= 0) return -1;
    const four = cellScore4(b, i, p) > 0, three = !four && !oppFour && threeMade(b, i, p);
    if (!four && !three) continue;
    b[i] = p; let ok = false;
    const sp = fiveSpots(b, i, p);
    if (sp.length >= 2) ok = true;
    else if (sp.length === 1) { const j = sp[0]; if (!wins(b, j, o)) { b[j] = o; ok = !fiveSpots(b, j, o).length && vct(b, p, depth - 1, budget) >= 0; b[j] = -1; } }
    else if (three) {
      const ln = lineCells(b, i);
      const defs = ln.filter(j => { b[j] = o; const still = ln.some(k => b[k] < 0 && cellScore(b, k, p) >= 5e4); b[j] = -1; return !still; });
      ok = defs.length > 0 && defs.length <= 6;
      for (const j of defs) { if (!ok) break; b[j] = o; ok = !fiveSpots(b, j, o).length && vct(b, p, depth - 1, budget) >= 0; b[j] = -1; }
    }
    b[i] = -1; if (ok) return i;
  }
  return -1;
}
function cellScore4(b, i, p) { let n = 0; for (const [dr, dc] of DIRS) { const s = lineStr(b, i, p, dr, dc); for (const pt of ['xxxx.', '.xxxx', 'xx.xx', 'x.xxx', 'xxx.x']) { let k = s.indexOf(pt); while (k >= 0) { if (k <= 5 && k + pt.length > 5) { n++; break; } k = s.indexOf(pt, k + 1); } } } return n; }
function danger(b, i, p) { // would playing i leave the opponent a forced win?
  const o = 1 - p; b[i] = p; let bad = false;
  const cs = cands(b);
  if (!cs.some(j => wins(b, j, p))) { for (const j of cs) if (cellScore(b, j, o) >= 5e4) { bad = true; break; } if (!bad) bad = vcf(b, o, 8, { n: 200 }) >= 0; }
  b[i] = -1; return bad;
}
function pickSafe(b, p, list) { const bb = b.slice(); for (const c of list.slice(0, 8)) if (!danger(bb, c.i, p)) return c.i; return list[0].i; }
function think(b, level, p) {
  const cs = cands(b); if (!cs.length) return null;
  const sc = cs.map(i => ({ i, a: cellScore(b, i, p), d: cellScore(b, i, 1 - p), r: Math.random() }));
  const top = (f, min = -1) => { let best = null, bv = -1e18; for (const c of sc) { const v = f(c); if (v > bv && v >= min) { bv = v; best = c; } } return best; };
  const A = top(c => c.a + c.r), D = top(c => c.d + c.r);
  if (A.a >= 1e6) return A.i;
  if (D.d >= 1e6) return D.i;
  if (level === 0) { const pool = sc.map(c => ({ i: c.i, v: c.a + c.d * 0.9 + c.r * 400 })).sort((x, y) => y.v - x.v).slice(0, D.d >= 5e4 ? 2 : 6); return pool[Math.floor(Math.random() * pool.length)].i; }
  if (A.a >= 5e4) return A.i;
  if (level >= 2) { const v = vcf(b.slice(), p, 10, { n: 400 }); if (v >= 0) return v; }
  if (level >= 2 && D.d < 9e3) { const v = vct(b.slice(), p, 6, { n: 1500 }); if (v >= 0) return v; }
  if (level >= 2 && D.d >= 5e4) return pickSafe(b, p, sc.filter(c => c.d >= 5e4).sort((x, y) => (y.d + y.a * 0.6) - (x.d + x.a * 0.6)));
  if (D.d >= 5e4) return top(c => c.d >= 5e4 ? c.d + c.a * 0.6 + c.r : -1).i;
  if (A.a >= 1.5e4) return A.i;
  if (D.d >= 1.5e4) return top(c => c.d >= 1.5e4 ? c.d + c.a * 0.6 + c.r : -1).i;
  if (level >= 3) { // block the opponent's continuous-four win if they have one
    const ov = vcf(b.slice(), 1 - p, 8, { n: 250 }); if (ov >= 0) return top(c => c.i === ov ? 1e9 : c.a + c.d * 0.8 + c.r).i;
  }
  if (level >= 2) return pickSafe(b, p, sc.slice().sort((x, y) => (y.a + y.d * 0.9 + y.r * 5) - (x.a + x.d * 0.9 + x.r * 5)));
  return top(c => c.a + c.d * 0.9 + c.r * 5).i;
}
// ---------- view ----------
let lay = null, cur = 112, pops = [], winT = 0, wasSel = false, hints = 3, hintI = -1, hintT = 0, G2 = null;
function hint() { if (!K.myTurn()) return; if (K.mode !== 'bot') { G2.fx.toast('Hints are for Bot games'); return; } if (hints <= 0) { G2.fx.toast('No hints left'); return; } const i = think(K.s.b.slice(), 2, K.me); if (i == null || i < 0) return; hints--; hintI = cur = i; hintT = 2.5; G2.fx.sfx('power'); G2.fx.toast('Hint: try the glowing spot (' + hints + ' left)'); }
function layout(G) {
  const top = G.top + 100, avail = Math.min(G.W - 20, G.H - top - 56);
  const cell = Math.floor(Math.min(40, avail / S)), w = cell * S;
  return (lay = { cell, x0: Math.round((G.W - w) / 2), y0: top + Math.max(0, Math.round((G.H - top - 56 - w) / 2)), w });
}
function cellAt(x, y) { const L = lay; if (!L) return -1; const c = Math.floor((x - L.x0) / L.cell), r = Math.floor((y - L.y0) / L.cell); return c >= 0 && c < S && r >= 0 && r < S ? r * S + c : -1; }
function tryPlay(i) { if (!K.myTurn() || i < 0 || K.s.b[i] >= 0) return; K.play({ i }); }
function stone(ctx, x, y, s, col, k = 1) {
  s *= k; ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.beginPath(); ctx.ellipse(x + s * 0.06, y + s * 0.18, s * 0.46, s * 0.36, 0, 0, 6.28); ctx.fill();
  block(ctx, x - s * 0.42, y - s * 0.42, s * 0.84, s * 0.84, col, s * 0.32);
  ctx.fillStyle = 'rgba(255,255,255,.55)'; ctx.beginPath(); ctx.ellipse(x - s * 0.16, y - s * 0.2, s * 0.12, s * 0.07, -0.6, 0, 6.28); ctx.fill();
}
K = duelKit({
  id: 'fiveinrow', title: 'Five in Row', R, botFirst: true,
  onStart() { pops = []; cur = 112; winT = 0; hints = 3; hintI = -1; hintT = 0; window.__dbg = { n: 0 }; },
  onMove(mv) { pops.push({ i: mv.i, t: 0 }); hintI = -1; if (G2) { G2.fx.sfx(mv.p === K.me ? 'tap' : 'select'); G2.fx.buzz(12); } const L = lay; if (L) { const x = L.x0 + (mv.i % S + 0.5) * L.cell, y = L.y0 + (Math.floor(mv.i / S) + 0.5) * L.cell; burst(x, y, COLS[mv.p], 6, 60); } window.__dbg = { n: K.hist.length, b: K.s.b.map(v => v < 0 ? '.' : v).join('') }; },
  onSync() { pops = []; K.s.b.forEach((v, i) => { if (v >= 0) pops.push({ i, t: 1 }); }); },
  onEnd(r) { winT = 0.001; if (G2 && r && r.w === K.me) { G2.fx.flash('#ffd23f', 0.25); G2.fx.shake(0.4); } },
});
game2d({
  id: 'fiveinrow', title: 'Five in Row',
  howto: 'Take turns placing stones. Get five in a row — across, down or diagonal — to win. On touch: tap a spot, tap again to place. Keys: arrows + Space, Shift jumps to the last move. Stuck vs the Bot? Q / E or the Hint button (3 per game).',
  keys: '[←] [↑] [→] [↓] / [W] [A] [S] [D] move · [Space] / [Enter] place · [Shift] jump to last move · [Q] / [E] hint (vs Bot)',
  init(G) {
    K.init(G); G2 = G;
    G.onDown((x, y) => { const i = cellAt(x, y); wasSel = i >= 0 && i === cur; });
    G.onTap((x, y) => { if (btnHit(x, y) === 'hint') return hint(); const i = cellAt(x, y); if (i < 0) return; if (wasSel || !matchMedia('(pointer: coarse)').matches) tryPlay(i); cur = i; });
    G.onMove((x, y, down, e) => { if (e && e.pointerType === 'mouse') { const i = cellAt(x, y); if (i >= 0) cur = i; } });
    G.onPress(k => {
      if (!K.s) return; if (k === 'act') return tryPlay(cur);
      if (k === 'use' || k === 'alt') return hint();
      if (k === 'dash') { if (K.lastMove && K.lastMove.i != null) { cur = K.lastMove.i; G.fx.sfx('select'); } return; }
      const r = Math.floor(cur / S), c = cur % S, d = { left: [0, -1], right: [0, 1], up: [-1, 0], down: [1, 0] }[k]; if (!d) return;
      cur = Math.max(0, Math.min(S - 1, r + d[0])) * S + Math.max(0, Math.min(S - 1, c + d[1])); G.fx.sfx('step'); window.__dbg = Object.assign(window.__dbg || {}, { cur, hints });
    });
  },
  start(G) { K.start(G); },
  update(G, dt) { K.update(G, dt); fxUpdate(dt); hintT = Math.max(0, hintT - dt); if (!hintT) hintI = -1; for (const p of pops) p.t = Math.min(1, p.t + dt * 4); if (winT) { winT += dt; const L = lay; if (L && K.s.line && winT > 0.3 && winT < 0.35) for (const i of K.s.line) burst(L.x0 + (i % S + 0.5) * L.cell, L.y0 + (Math.floor(i / S) + 0.5) * L.cell, COLS[K.s.res.w], 12, 180); } },
  draw(G, ctx, t) {
    backdrop(G, ctx, t, '#2b1f3d', '#0b0814', ['#ffd23f', '#3d7bff', '#ff4f9a']);
    btnReset(); if (!K.s) return;
    const L = layout(G), { cell, x0, y0, w } = L;
    K.bar(ctx, G, G.top + 30, COLS, (c, p, x, y) => stone(c, x, y, 22, COLS[p]));
    // board
    ctx.shadowColor = 'rgba(0,0,0,.6)'; ctx.shadowBlur = 24;
    ctx.fillStyle = '#7a4d22'; rr(ctx, x0 - 8, y0 - 4, w + 16, w + 16, 14); ctx.fill();
    const g = ctx.createLinearGradient(x0, y0, x0 + w, y0 + w); g.addColorStop(0, '#e9b86a'); g.addColorStop(1, '#c98f45');
    ctx.fillStyle = g; rr(ctx, x0 - 8, y0 - 8, w + 16, w + 16, 14); ctx.fill(); ctx.shadowBlur = 0;
    ctx.strokeStyle = 'rgba(120,70,20,.18)'; ctx.lineWidth = 3; for (let i = 0; i < 7; i++) { ctx.beginPath(); ctx.moveTo(x0, y0 + w * (i + 0.5) / 7); ctx.bezierCurveTo(x0 + w * 0.3, y0 + w * (i + 0.5) / 7 + 8, x0 + w * 0.6, y0 + w * (i + 0.5) / 7 - 8, x0 + w, y0 + w * (i + 0.5) / 7); ctx.stroke(); }
    ctx.strokeStyle = 'rgba(70,40,10,.55)'; ctx.lineWidth = 1;
    for (let k = 0; k < S; k++) { const a = x0 + (k + 0.5) * cell; ctx.beginPath(); ctx.moveTo(a, y0 + cell / 2); ctx.lineTo(a, y0 + w - cell / 2); ctx.stroke(); const b2 = y0 + (k + 0.5) * cell; ctx.beginPath(); ctx.moveTo(x0 + cell / 2, b2); ctx.lineTo(x0 + w - cell / 2, b2); ctx.stroke(); }
    for (const [r, c] of [[3, 3], [3, 11], [7, 7], [11, 3], [11, 11]]) { ctx.fillStyle = 'rgba(70,40,10,.7)'; ctx.beginPath(); ctx.arc(x0 + (c + 0.5) * cell, y0 + (r + 0.5) * cell, Math.max(2, cell * 0.1), 0, 6.28); ctx.fill(); }
    // cursor
    const mine = K.myTurn();
    if (mine) { const cr = Math.floor(cur / S), cc = cur % S; ctx.fillStyle = 'rgba(255,255,255,.10)'; ctx.fillRect(x0, y0 + cr * cell, w, cell); ctx.fillRect(x0 + cc * cell, y0, cell, w); }
    if (hintI >= 0 && K.s.b[hintI] < 0) { const hx = x0 + (hintI % S + 0.5) * cell, hy = y0 + (Math.floor(hintI / S) + 0.5) * cell; ctx.save(); ctx.shadowColor = '#ffd23f'; ctx.shadowBlur = 16; ctx.strokeStyle = '#ffd23f'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(hx, hy, cell * 0.45 + Math.sin(t * 8) * 2, 0, 6.28); ctx.stroke(); ctx.restore(); }
    if (K.mode === 'bot' && !K.ended) button(ctx, 'hint', G.W > 700 ? G.W - 100 : G.W / 2 - 44, G.W > 700 ? G.top + 62 : Math.min(G.H - 34, y0 + w + 52), 88, 28, 'Hint \u00d7' + hints, '#b8860b', hints > 0, 13);
    if (mine && cur >= 0 && K.s.b[cur] < 0) { const cx = x0 + (cur % S + 0.5) * cell, cy = y0 + (Math.floor(cur / S) + 0.5) * cell; ctx.globalAlpha = 0.45 + 0.2 * Math.sin(t * 6); stone(ctx, cx, cy, cell, COLS[K.me]); ctx.globalAlpha = 1; ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; rr(ctx, cx - cell / 2 + 1, cy - cell / 2 + 1, cell - 2, cell - 2, 5); ctx.stroke(); }
    for (const p of pops) { const v = K.s.b[p.i]; if (v < 0) continue; const k = p.t < 1 ? 1 + Math.sin(p.t * Math.PI) * 0.3 : 1; stone(ctx, x0 + (p.i % S + 0.5) * cell, y0 + (Math.floor(p.i / S) + 0.5) * cell, cell, COLS[v], Math.min(1, p.t * 2) * k); }
    const lm = K.lastMove; if (lm && lm.i != null && K.s.b[lm.i] >= 0) { ctx.fillStyle = '#ff4f6a'; ctx.beginPath(); ctx.arc(x0 + (lm.i % S + 0.5) * cell, y0 + (Math.floor(lm.i / S) + 0.5) * cell, Math.max(2.5, cell * 0.1), 0, 6.28); ctx.fill(); }
    if (K.s.line && winT > 0.2) { const a = K.s.line.slice().sort((p, q) => p - q); ctx.strokeStyle = '#fff'; ctx.lineWidth = Math.max(4, cell * 0.18); ctx.lineCap = 'round'; ctx.globalAlpha = 0.6 + 0.4 * Math.sin(t * 8); ctx.beginPath(); ctx.moveTo(x0 + (a[0] % S + 0.5) * cell, y0 + (Math.floor(a[0] / S) + 0.5) * cell); const z = a[a.length - 1]; ctx.lineTo(x0 + (z % S + 0.5) * cell, y0 + (Math.floor(z / S) + 0.5) * cell); ctx.stroke(); ctx.globalAlpha = 1; }
    text(ctx, K.status() + (mine && matchMedia('(pointer: coarse)').matches ? '  ·  tap twice to place' : ''), G.W / 2, Math.min(G.H - 22, y0 + w + 34), 16, mine ? COLS[K.me] : PAL.muted, 'center', 900);
    fxDraw(ctx);
  },
});
