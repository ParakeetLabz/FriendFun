// Four Drop — drop discs into a 7×6 grid, line up four in a row. Play a real person online or the Bot.
import { game2d, block, rr, text, shade, PAL } from '../vr2d.js?v=1';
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

const C = 7, Rr = 6, COLS = ['#ffd23f', '#ff4f6a'];
const R = {
  init() { return { b: Array(C * Rr).fill(-1), t: 0, res: null, line: null, n: 0 }; },
  toMove: s => s.res ? 0 : s.t,
  result: s => s.res,
  apply(s, mv) {
    if (s.res || mv.p !== s.t || !(mv.c >= 0 && mv.c < C)) return false;
    let r = -1; for (let y = Rr - 1; y >= 0; y--) if (s.b[y * C + mv.c] < 0) { r = y; break; }
    if (r < 0) return false;
    s.b[r * C + mv.c] = s.t; s.n++; mv.r = r;
    const line = winAt(s.b, r, mv.c);
    if (line) { s.res = { w: s.t }; s.line = line; } else if (s.n === C * Rr) s.res = { w: -1 };
    s.t = 1 - s.t; return true;
  },
  ai(s, level, p) { return { c: think(s.b, p, level) }; },
};
function winAt(b, r, c) {
  const v = b[r * C + c];
  for (const [dr, dc] of [[0, 1], [1, 0], [1, 1], [1, -1]]) {
    const cells = [[r, c]];
    for (const sg of [1, -1]) { let y = r + dr * sg, x = c + dc * sg; while (y >= 0 && y < Rr && x >= 0 && x < C && b[y * C + x] === v) { cells.push([y, x]); y += dr * sg; x += dc * sg; } }
    if (cells.length >= 4) return cells;
  }
  return null;
}
// ---- Bot: negamax with alpha-beta and window scoring ----
const ORDER = [3, 2, 4, 1, 5, 0, 6];
const WINS = []; for (let r = 0; r < Rr; r++) for (let c = 0; c < C; c++) for (const [dr, dc] of [[0, 1], [1, 0], [1, 1], [1, -1]]) { const er = r + dr * 3, ec = c + dc * 3; if (er < 0 || er >= Rr || ec < 0 || ec >= C) continue; WINS.push([0, 1, 2, 3].map(k => (r + dr * k) * C + c + dc * k)); }
function evalB(b, p) {
  let s = 0; for (const w of WINS) { let m = 0, o = 0; for (const i of w) { if (b[i] === p) m++; else if (b[i] === 1 - p) o++; } if (m && o) continue; if (m === 3) s += 50; else if (m === 2) s += 6; else if (m === 1) s += 1; if (o === 3) s -= 60; else if (o === 2) s -= 6; else if (o === 1) s -= 1; }
  for (let r = 0; r < Rr; r++) { if (b[r * C + 3] === p) s += 4; else if (b[r * C + 3] === 1 - p) s -= 4; }
  return s;
}
function topRow(b, c) { for (let y = Rr - 1; y >= 0; y--) if (b[y * C + c] < 0) return y; return -1; }
function nega(b, p, d, a, be, n) {
  if (n === C * Rr) return 0;
  if (d === 0) return evalB(b, p);
  for (const c of ORDER) { const r = topRow(b, c); if (r < 0) continue; b[r * C + c] = p; const w = winAt(b, r, c); b[r * C + c] = -1; if (w) return 100000 + d; }
  let best = -1e9;
  for (const c of ORDER) {
    const r = topRow(b, c); if (r < 0) continue;
    b[r * C + c] = p; const v = -nega(b, 1 - p, d - 1, -be, -a, n + 1); b[r * C + c] = -1;
    if (v > best) best = v; if (v > a) a = v; if (a >= be) break;
  }
  return best;
}
function think(board, p, level) {
  const b = board.slice(), n = b.filter(v => v >= 0).length, depth = [2, 4, 7][level];
  const moves = ORDER.filter(c => topRow(b, c) >= 0);
  if (level === 0 && Math.random() < 0.3) return moves[Math.floor(Math.random() * moves.length)];
  let best = moves[0], bv = -1e9;
  for (const c of moves) {
    const r = topRow(b, c); b[r * C + c] = p; let v;
    if (winAt(b, r, c)) v = 1e6; else v = -nega(b, 1 - p, depth - 1, -1e9, 1e9, n + 1);
    b[r * C + c] = -1; v += (level === 0 ? Math.random() * 30 : Math.random() * 0.5);
    if (v > bv) { bv = v; best = c; }
  }
  return best;
}
// ---- game ----
let K, cur = 3, drops = [], lay = null, winT = 0, hints = 3, hintC = -1, hintT = 0, G2 = null;
function hint() { if (!K.myTurn()) return; if (K.mode !== 'bot') { G2.fx.toast('Hints are for Bot games'); return; } if (hints <= 0) { G2.fx.toast('No hints left'); return; } hints--; hintC = R.ai(structuredClone(K.s), 2, K.me).c; hintT = 2.5; cur = hintC; G2.fx.sfx('power'); G2.fx.toast('Try column ' + (hintC + 1) + ' (' + hints + ' hints left)'); }
const coll = () => K.me;
function layout(G) {
  const top = G.top + 96, avail = G.H - top - 70, cell = Math.floor(Math.min((G.W - 28) / C, avail / (Rr + 0.6), 74));
  const w = cell * C, h = cell * Rr, x0 = (G.W - w) / 2, y0 = top + cell * 0.6;
  return (lay = { cell, w, h, x0, y0 });
}
function disc(ctx, x, y, r, col, alpha = 1, mine) {
  ctx.globalAlpha = alpha; ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.beginPath(); ctx.arc(x, y + r * 0.12, r, 0, 6.283); ctx.fill();
  const g = ctx.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.1, x, y, r); g.addColorStop(0, shade(col, 1.25)); g.addColorStop(0.7, col); g.addColorStop(1, shade(col, 0.6));
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, 6.283); ctx.fill();
  ctx.strokeStyle = shade(col, 0.7); ctx.lineWidth = r * 0.12; ctx.beginPath(); ctx.arc(x, y, r * 0.66, 0, 6.283); ctx.stroke();
  block(ctx, x - r * 0.28, y - r * 0.28, r * 0.56, r * 0.56, shade(col, 1.08), r * 0.12); // voxel stud
  ctx.globalAlpha = 1;
}
function tapCol(G, x) { const L = lay || layout(G); const c = Math.floor((x - L.x0) / L.cell); return c >= 0 && c < C ? c : -1; }
function tryDrop(c) { if (!K.myTurn()) return; if (c >= 0) cur = c; K.play({ c: cur }); }
K = duelKit({
  id: 'fourdrop', title: 'Four Drop', R,
  onStart() { drops = []; cur = 3; winT = 0; hints = 3; hintC = -1; hintT = 0; },
  onMove(mv) { const L = lay; if (G2) G2.fx.sfx(mv.p === K.me ? 'tap' : 'select'); hintC = -1; drops.push({ c: mv.c, r: mv.r, p: mv.p, y: -1, v: 0, done: false }); window.__dbg = { n: K.hist.length, b: K.s.b.join('') }; },
  onSync() { drops = []; for (let i = 0; i < C * Rr; i++) if (K.s.b[i] >= 0) drops.push({ c: i % C, r: Math.floor(i / C), p: K.s.b[i], y: Math.floor(i / C), v: 0, done: true }); },
  onEnd(r) { winT = 0.001; if (G2) { const won = r && r.w === K.me; if (won) { G2.fx.flash('#ffd23f', 0.25); G2.fx.shake(0.5); } else if (r && r.w >= 0) G2.fx.shake(0.3); } },
});
game2d({
  id: 'fourdrop', title: 'Four Drop',
  keys: '[←] [→] / [A] [D] pick column · [1] – [7] jump to column · [Space] / [↓] drop · [Q] / [E] hint (vs Bot, 3 per game)',
  howto: 'Tap a column (or ← → and Space, or press 1–7) to drop a disc. Stuck vs the Bot? Press Q / E or tap Hint (3 per game). Line up four in a row — across, down or diagonal — before your rival does.',
  init(G) {
    K.init(G); G2 = G;
    G.onTap((x, y) => { const hb = BTN.find(b => b.id === 'hint'); if (hb && x >= hb.x && x <= hb.x + hb.w && y >= hb.y && y <= hb.y + hb.h) { hint(); return; } const c = tapCol(G, x); if (c >= 0) tryDrop(c); });
    G.onMove((x) => { const c = tapCol(G, x); if (c >= 0) cur = c; });
    G.onPress(k => { if (k === 'left') { cur = Math.max(0, cur - 1); G.fx.sfx('step'); } if (k === 'right') { cur = Math.min(C - 1, cur + 1); G.fx.sfx('step'); } if (k === 'act' || k === 'down') tryDrop(-1); if (k === 'use' || k === 'alt') hint(); window.__dbg = Object.assign(window.__dbg || {}, { cur, hints }); });
  },
  onKey(G, e) { const m = /^(Digit|Numpad)([1-7])$/.exec(e.code); if (m && K.myTurn()) { cur = +m[2] - 1; tryDrop(-1); } },
  start(G) { K.start(G); },
  update(G, dt) {
    K.update(G, dt); fxUpdate(dt);
    const L = lay || layout(G);
    for (const d of drops) if (!d.done) { d.v += 40 * dt; d.y += d.v * dt; if (d.y >= d.r) { d.y = d.r; if (d.v > 6) { d.v = -d.v * 0.28; FX.shake = 0.08; G.fx.sfx('hit'); } else { d.done = true; d.v = 0; burst(L.x0 + (d.c + 0.5) * L.cell, L.y0 + (d.r + 0.5) * L.cell, COLS[d.p], 6, 70); } } }
    hintT = Math.max(0, hintT - dt); if (!hintT) hintC = -1;
    if (winT) { winT += dt; if (K.s.line && winT > 0.5 && winT < 0.55) for (const [r, c] of K.s.line) burst(L.x0 + (c + 0.5) * L.cell, L.y0 + (r + 0.5) * L.cell, COLS[K.s.res.w], 14, 200); }
  },
  draw(G, ctx, t) {
    backdrop(G, ctx, t, '#13204a', '#070d1c', ['#3d7bff', '#ffd23f', '#ff4f6a']);
    btnReset(); if (!K.s) return;
    const L = layout(G), { cell, x0, y0, w, h } = L;
    ctx.save(); if (FX.shake) ctx.translate((Math.random() - 0.5) * 8 * FX.shake / 0.08, (Math.random() - 0.5) * 8 * FX.shake / 0.08);
    K.bar(ctx, G, G.top + 36, COLS, (c, p, x, y) => disc(c, x, y, 10, COLS[p]));
    // ghost disc
    if (K.myTurn()) { const gx = x0 + (cur + 0.5) * cell; disc(ctx, gx, y0 - cell * 0.45 + Math.sin(t * 5) * 3, cell * 0.36, COLS[K.me], 0.85); }
    // discs behind frame
    for (const d of drops) disc(ctx, x0 + (d.c + 0.5) * cell, y0 + (d.y + 0.5) * cell, cell * 0.4, COLS[d.p]);
    // frame with holes (even-odd)
    ctx.shadowColor = 'rgba(0,0,0,.5)'; ctx.shadowBlur = 20;
    const fg = ctx.createLinearGradient(0, y0, 0, y0 + h); fg.addColorStop(0, '#4f8bff'); fg.addColorStop(1, '#2a56c9'); ctx.fillStyle = fg;
    ctx.beginPath(); rr(ctx, x0 - 10, y0 - 8, w + 20, h + 18, 16);
    for (let r = 0; r < Rr; r++) for (let c = 0; c < C; c++) { const cx = x0 + (c + 0.5) * cell, cy = y0 + (r + 0.5) * cell; ctx.moveTo(cx + cell * 0.41, cy); ctx.arc(cx, cy, cell * 0.41, 0, 6.2832); }
    ctx.fill('evenodd'); ctx.shadowBlur = 0;
    ctx.fillStyle = 'rgba(255,255,255,.16)'; rr(ctx, x0 - 6, y0 - 5, w + 12, 6, 3); ctx.fill();
    for (let r = 0; r < Rr; r++) for (let c = 0; c < C; c++) { const cx = x0 + (c + 0.5) * cell, cy = y0 + (r + 0.5) * cell; ctx.strokeStyle = 'rgba(10,20,60,.55)'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(cx, cy, cell * 0.41, 0, 6.283); ctx.stroke(); }
    // stand feet
    block(ctx, x0 - 18, y0 + h + 4, 26, 20, '#2a56c9'); block(ctx, x0 + w - 8, y0 + h + 4, 26, 20, '#2a56c9');
    if (K.myTurn()) { ctx.fillStyle = `rgba(255,255,255,${0.08 + 0.04 * Math.sin(t * 6)})`; rr(ctx, x0 + cur * cell + 3, y0, cell - 6, h, 10); ctx.fill(); ctx.strokeStyle = COLS[K.me]; ctx.globalAlpha = 0.6; ctx.lineWidth = 2; rr(ctx, x0 + cur * cell + 3, y0, cell - 6, h, 10); ctx.stroke(); ctx.globalAlpha = 1; }
    if (hintC >= 0) { ctx.save(); ctx.shadowColor = '#ffd23f'; ctx.shadowBlur = 18; ctx.strokeStyle = '#ffd23f'; ctx.lineWidth = 4; rr(ctx, x0 + hintC * cell + 2, y0 - 2, cell - 4, h + 4, 10); ctx.stroke(); ctx.restore(); }
    for (let c = 0; c < C; c++) text(ctx, String(c + 1), x0 + (c + 0.5) * cell, y0 + h + 14, 11, c === cur ? '#fff' : 'rgba(255,255,255,.4)', 'center', 800);
    if (K.mode === 'bot' && !K.ended) button(ctx, 'hint', G.W > 700 ? G.W - 100 : G.W / 2 - 44, G.W > 700 ? G.top + 62 : Math.min(G.H - 34, y0 + h + 66), 88, 28, 'Hint \u00d7' + hints, '#b8860b', hints > 0, 13);
    if (K.s.line && winT > 0.3) { ctx.strokeStyle = '#fff'; ctx.lineWidth = 6; ctx.lineCap = 'round'; ctx.globalAlpha = 0.6 + 0.4 * Math.sin(t * 8); const a = K.s.line.slice().sort((p, q) => p[0] - q[0] || p[1] - q[1]); ctx.beginPath(); ctx.moveTo(x0 + (a[0][1] + 0.5) * cell, y0 + (a[0][0] + 0.5) * cell); const z = a[a.length - 1]; ctx.lineTo(x0 + (z[1] + 0.5) * cell, y0 + (z[0] + 0.5) * cell); ctx.stroke(); ctx.globalAlpha = 1; }
    text(ctx, K.status(), G.W / 2, Math.min(G.H - 26, y0 + h + 48), 18, K.myTurn() ? COLS[K.me] : PAL.muted, 'center', 900);
    fxDraw(ctx); ctx.restore();
  },
});
