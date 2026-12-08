// Match Cards — shed your hand by matching colour or symbol. Action cards: Hop, Flip, Take 2, Rainbow, Rainbow +4.
// 2 players: a real person online or the Bot (3 levels).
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

const CC = ['#ff4f6a', '#ffd23f', '#3fd65a', '#3d7bff'], CN = ['Red', 'Yellow', 'Green', 'Blue'];
const CARDS = []; // {c:0-3|4, v:0-9|'hop'|'flip'|'t2'|'rb'|'rb4'}
for (let c = 0; c < 4; c++) { CARDS.push({ c, v: 0 }); for (let k = 0; k < 2; k++) { for (let v = 1; v <= 9; v++) CARDS.push({ c, v }); CARDS.push({ c, v: 'hop' }, { c, v: 'flip' }, { c, v: 't2' }); } }
for (let k = 0; k < 4; k++) CARDS.push({ c: 4, v: 'rb' }, { c: 4, v: 'rb4' });
const step = s => { let t = (s.rs = (s.rs + 0x6D2B79F5) | 0); t = Math.imul(t ^ t >>> 15, 1 | t); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
function shuf(s, a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(step(s) * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
function drawOne(s, p) {
  if (!s.pile.length) { const top = s.disc.pop(); s.pile = shuf(s, s.disc); s.disc = [top]; }
  if (!s.pile.length) return -1; const id = s.pile.pop(); s.hands[p].push(id); return id;
}
const canOn = (s, id) => { const k = CARDS[id], top = CARDS[s.disc[s.disc.length - 1]]; return k.c === 4 || k.c === s.col || k.v === top.v; };
const R = {
  init(seed) {
    const s = { rs: seed | 0, pile: [], disc: [], hands: [[], []], col: 0, t: 0, res: null, drew: -1, last: null };
    s.pile = shuf(s, CARDS.map((_, i) => i));
    for (let k = 0; k < 7; k++) { drawOne(s, 0); drawOne(s, 1); }
    let f; do { f = s.pile.pop(); if (CARDS[f].c === 4 || typeof CARDS[f].v !== 'number') { s.pile.unshift(f); f = -1; } } while (f < 0);
    s.disc.push(f); s.col = CARDS[f].c; return s;
  },
  toMove: s => s.res ? 0 : s.t,
  result: s => s.res,
  apply(s, mv) {
    if (s.res || mv.p !== s.t) return false; const p = s.t, o = 1 - p;
    if (mv.resign) { s.res = { w: o }; return true; }
    if (mv.draw) { if (s.drew >= 0) return false; const id = drawOne(s, p); s.last = { p, draw: 1 }; if (id < 0 || !canOn(s, id)) { s.drew = -1; s.t = o; } else s.drew = id; return true; }
    if (mv.pass) { if (s.drew < 0) return false; s.drew = -1; s.last = { p, pass: 1 }; s.t = o; return true; }
    const id = mv.id, h = s.hands[p], at = h.indexOf(id); if (at < 0 || !canOn(s, id)) return false;
    if (s.drew >= 0 && id !== s.drew) return false;
    const k = CARDS[id]; if (k.c === 4 && !(mv.col >= 0 && mv.col < 4)) return false;
    h.splice(at, 1); s.disc.push(id); s.col = k.c === 4 ? mv.col : k.c; s.drew = -1; s.last = { p, id, col: s.col, took: 0 };
    if (!h.length) { s.res = { w: p }; return true; }
    if (k.v === 'hop' || k.v === 'flip') { s.t = p; }
    else if (k.v === 't2' || k.v === 'rb4') { const n = k.v === 't2' ? 2 : 4; for (let i = 0; i < n; i++) drawOne(s, o); s.last.took = n; s.t = p; }
    else s.t = o;
    return true;
  },
  ai(s, level, p) { return think(s, level ? 2 : 0, p); },
};
// ---- Bot ----
const again = k => k.v === 'hop' || k.v === 'flip' || k.v === 't2' || k.v === 'rb4';
function chain(hand, col, topV, depth) { // most cards we can shed this turn starting from this situation
  if (depth <= 0) return 0; let best = 0;
  for (let i = 0; i < hand.length; i++) { const k = CARDS[hand[i]]; if (!(k.c === 4 || k.c === col || k.v === topV)) continue;
    let v = 1; if (again(k)) { const rest = hand.slice(0, i).concat(hand.slice(i + 1)); const cols = k.c === 4 ? [0, 1, 2, 3] : [k.c]; let m = 0; for (const c of cols) m = Math.max(m, chain(rest, c, k.v, depth - 1)); v += m; }
    if (v > best) best = v; }
  return best;
}
function think(s, level, p) {
  const h = s.hands[p], o = s.hands[1 - p].length;
  let opts = (s.drew >= 0 ? [s.drew] : h).filter(id => canOn(s, id));
  if (!opts.length) return s.drew >= 0 ? { pass: 1 } : { draw: 1 };
  const counts = [0, 0, 0, 0]; for (const id of h) if (CARDS[id].c < 4) counts[CARDS[id].c]++;
  const colFor = (rest) => { const c = [0, 0, 0, 0]; for (const id of rest) if (CARDS[id].c < 4) c[CARDS[id].c] += 1 + (again(CARDS[id]) ? 0.5 : 0); return c.indexOf(Math.max(...c)); };
  if (level === 0) { if (s.drew < 0 && Math.random() < 0.25) return { draw: 1 }; const id = opts[Math.floor(Math.random() * opts.length)]; return { id, col: CARDS[id].c === 4 ? Math.floor(Math.random() * 4) : undefined }; }
  const score = id => { const k = CARDS[id], rest = h.filter(x => x !== id); let v = 0;
    if (level === 2 && again(k)) { const cols = k.c === 4 ? [colFor(rest)] : [k.c]; v += 12 * chain(rest, cols[0], k.v, 5); }
    if (k.c === 4) v -= (o <= 2 ? -20 : 18) + (rest.length ? 0 : -100); else v += counts[k.c] * 2;
    if (k.v === 't2' || k.v === 'rb4') v += o <= 3 ? 10 : 2; if (typeof k.v === 'number') v += k.v * 0.2;
    if (level === 1) v = (k.c === 4 ? -5 : counts[k.c]) + (again(k) ? 3 : 0);
    return v + Math.random() * 0.5; };
  opts.sort((a, b) => score(b) - score(a));
  if (s.drew >= 0 && level === 2 && CARDS[opts[0]].c === 4 && CARDS[opts[0]].v === 'rb' && o > 3 && h.length > 2) return { pass: 1 };
  const id = opts[0]; return { id, col: CARDS[id].c === 4 ? colFor(h.filter(x => x !== id)) : undefined };
}
// ---- drawing ----
function icon(ctx, k, x, y, s, col) {
  ctx.fillStyle = col; ctx.strokeStyle = col; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  if (typeof k.v === 'number') { text(ctx, String(k.v), x, y + s * 0.04, s * 0.95, col, 'center', 900); return; }
  if (k.v === 'hop') { ctx.lineWidth = s * 0.13; ctx.beginPath(); ctx.arc(x, y, s * 0.34, 0, 6.2832); ctx.stroke(); ctx.beginPath(); ctx.moveTo(x - s * 0.24, y + s * 0.24); ctx.lineTo(x + s * 0.24, y - s * 0.24); ctx.stroke(); return; }
  if (k.v === 'flip') { ctx.lineWidth = s * 0.11; for (const sg of [1, -1]) { ctx.beginPath(); ctx.arc(x, y, s * 0.3, sg > 0 ? 3.6 : 0.46, sg > 0 ? 5.9 : 2.75); ctx.stroke(); const a = sg > 0 ? 5.9 : 2.75, ex = x + Math.cos(a) * s * 0.3, ey = y + Math.sin(a) * s * 0.3; ctx.beginPath(); ctx.moveTo(ex + s * 0.13 * sg, ey - s * 0.06 * sg); ctx.lineTo(ex, ey); ctx.lineTo(ex - s * 0.02 * sg, ey - s * 0.16 * sg); ctx.stroke(); } return; }
  if (k.v === 't2') { for (const [dx, dy] of [[-0.12, 0.08], [0.1, -0.1]]) { block(ctx, x + dx * s - s * 0.16, y + dy * s - s * 0.24, s * 0.32, s * 0.46, col, s * 0.06); ctx.strokeStyle = 'rgba(0,0,0,.3)'; ctx.lineWidth = 1.5; rr(ctx, x + dx * s - s * 0.16, y + dy * s - s * 0.24, s * 0.32, s * 0.46, s * 0.06); ctx.stroke(); } text(ctx, '+2', x, y + s * 0.42, s * 0.3, col, 'center', 900); return; }
  // rainbow pinwheel
  const r = s * 0.36; for (let q = 0; q < 4; q++) { ctx.fillStyle = CC[q]; ctx.beginPath(); ctx.moveTo(x, y); ctx.arc(x, y, r, q * 1.5708 - 0.785, (q + 1) * 1.5708 - 0.785); ctx.closePath(); ctx.fill(); }
  ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(x, y, r * 0.3, 0, 6.2832); ctx.fill();
  if (k.v === 'rb4') text(ctx, '+4', x, y + s * 0.5, s * 0.32, '#fff', 'center', 900);
}
function card(ctx, id, x, y, w, h, opt = {}) {
  const k = CARDS[id], col = k.c === 4 ? '#1d2340' : CC[k.c], r = w * 0.14;
  ctx.fillStyle = 'rgba(0,0,0,.38)'; rr(ctx, x + 2, y + 4, w, h, r); ctx.fill();
  ctx.fillStyle = '#ffffff'; rr(ctx, x, y, w, h, r); ctx.fill();
  const m = w * 0.07; const g = ctx.createLinearGradient(x, y, x + w, y + h); g.addColorStop(0, shade(col, 1.15)); g.addColorStop(1, shade(col, 0.8)); ctx.fillStyle = g; rr(ctx, x + m, y + m, w - m * 2, h - m * 2, r * 0.7); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,.18)'; rr(ctx, x + m * 1.5, y + m * 1.5, w - m * 3, h * 0.12, r * 0.5); ctx.fill();
  ctx.save(); ctx.translate(x + w / 2, y + h / 2); ctx.rotate(-0.45); ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.ellipse(0, 0, w * 0.36, h * 0.38, 0, 0, 6.2832); ctx.fill(); ctx.restore();
  icon(ctx, k, x + w / 2, y + h / 2, w * 0.55, k.c === 4 ? '#1d2340' : col);
  if (w > 40) { const sm = k, lab = typeof sm.v === 'number' ? String(sm.v) : { hop: '⊘', flip: '⇄', t2: '+2', rb: '★', rb4: '+4' }[sm.v]; text(ctx, lab, x + w * 0.2, y + h * 0.13, w * 0.17, '#fff', 'center', 900); }
  if (opt.hl) { ctx.strokeStyle = '#ffd23f'; ctx.lineWidth = 3; rr(ctx, x - 1, y - 1, w + 2, h + 2, r); ctx.stroke(); }
  if (opt.dim) { ctx.fillStyle = 'rgba(8,10,24,.45)'; rr(ctx, x, y, w, h, r); ctx.fill(); }
}
function backC(ctx, x, y, w, h) { cardBack(ctx, x, y, w, h, '#b05cff'); ctx.fillStyle = '#fff'; const r = w * 0.2; for (let q = 0; q < 4; q++) { ctx.fillStyle = CC[q]; ctx.beginPath(); ctx.moveTo(x + w / 2, y + h / 2); ctx.arc(x + w / 2, y + h / 2, r, q * 1.5708, (q + 1) * 1.5708); ctx.closePath(); ctx.fill(); } }
let hintT = 0, L = null, picking = -1, sel = 0, fly = [], lastCall = 0, confirmR = 0, banner = null, bannerT = 0;
function lay(G) {
  const cw = Math.min(84, G.W / 6.2), ch = cw * 1.45, top = G.top + 84;
  const ow = Math.min(cw * 0.7, ch * 0.9), oppY = top + 6, ob = oppY + ow * 1.45 + 34, handY = G.H - ch - 40;
  return (L = { cw, ch, oppY, midY: Math.max(ob, Math.min((ob + handY - 60 - ch) / 2, handY - 70 - ch * 1.6)), handY });
}
function handPos(G, n, i) { const maxW = G.W - 24 - L.cw, gap = Math.min(L.cw * 0.78, n > 1 ? maxW / (n - 1) : 0), w = gap * (n - 1) + L.cw, x0 = (G.W - w) / 2; return [x0 + i * gap, L.handY]; }
const pilePos = G => [G.W / 2 - L.cw - 14, L.midY], discPos = G => [G.W / 2 + 14, L.midY];
function myHandSorted() { const h = K.s.hands[K.me].slice(); return h.sort((a, b) => (CARDS[a].c - CARDS[b].c) || String(CARDS[a].v).localeCompare(String(CARDS[b].v), undefined, { numeric: true })); }
function playCard(id) { if (!K.myTurn()) return; if (!canOn(K.s, id) || (K.s.drew >= 0 && id !== K.s.drew)) { const k = CARDS[id]; floatText('Doesn\u2019t match', G_.W / 2, L.handY - 20, '#ff8a8a', 18); return; } if (CARDS[id].c === 4) { picking = id; return; } K.play({ id }); }
function hint() { if (!K.myTurn()) return; const h = myHandSorted(); const i = h.findIndex(id => canOn(K.s, id) && (K.s.drew < 0 || id === K.s.drew)); G_.fx.sfx('tap');
  if (i >= 0) { sel = i; hintT = 1.5; floatText('Try this one!', G_.W / 2, L.handY - 60, '#21d4c4', 18); } else floatText('No match — draw a card', G_.W / 2, L.handY - 60, '#ff8a8a', 18); }
function flash(s, c) { banner = { s, c }; bannerT = 1.4; }
const K = duelKit({
  id: 'matchcards', title: 'Match Cards', R, aiDelay: 750, endDelay: 1600, levels: ['Easy', 'Hard'],
  onStart() { picking = -1; sel = 0; fly = []; confirmR = 0; banner = null; },
  onMove(mv) {
    const s = K.s, last = s.last; if (!last || mv.resign) return; picking = -1;
    const who = last.p === K.me ? 'You' : (K.mode === 'bot' ? 'Bot' : K.opp);
    G_.fx.sfx(last.p === K.me ? 'tap' : 'select'); if (last.took) { G_.fx.sfx(last.p === K.me ? 'coin' : 'hurt'); G_.fx.shake(0.4); } if (last.id != null && CARDS[last.id].c === 4) G_.fx.sfx('power');
    if (last.id != null && L) { const from = last.p === K.me ? [G_.W / 2 - L.cw / 2, L.handY] : [G_.W / 2 - L.cw / 2, L.oppY]; fly.push({ id: last.id, from, to: discPos(G_), t: 0 }); const k = CARDS[last.id];
      if (k.c === 4) flash(who + ' picked ' + CN[last.col], CC[last.col]); if (last.took) flash((last.p === K.me ? (K.mode === 'bot' ? 'Bot' : K.opp) + ' takes ' : 'You take ') + last.took + '!', '#ff7a1a'); else if (k.v === 'hop' || k.v === 'flip') flash(who + (last.p === K.me ? ' go again' : ' goes again'), '#21d4c4');
      const [dx, dy] = discPos(G_); setTimeout(() => burst(dx + L.cw / 2, dy + L.ch / 2, k.c === 4 ? CC[last.col] : CC[k.c], 12, 140), 250); if (s.hands[last.p].length === 1) floatText(last.p === K.me ? 'Last card!' : who + ': last card!', G_.W / 2, L.midY - 16, '#ffd23f', 26); }
    if (last.draw && L) fly.push({ back: true, from: pilePos(G_), to: last.p === K.me ? [G_.W / 2, L.handY] : [G_.W / 2, L.oppY], t: 0 });
    window.__dbg = { n: K.hist.length, h: s.hands.map(h => h.length), top: s.disc[s.disc.length - 1], col: s.col, t: s.t, pile: s.pile.length };
  },
  onSync() { fly = []; picking = -1; },
});
game2d({
  id: 'matchcards', title: 'Match Cards',
  howto: 'Match the top card by colour or symbol. Hop/Flip = go again, Take 2 = rival draws 2, Rainbow = pick a colour, Rainbow +4 = rival draws 4. Empty your hand to win! Stuck? Press H (or tap Hint) to find a playable card.',
  keys: '[←] [→] choose card · [Space] play · [↑] draw (or keep) · [K] keep · [H] hint · [1] - [4] pick colour',
  onKey(G, e) { if (e.repeat || !K.s) return; const c = e.code;
    if (picking >= 0 && /^Digit[1-4]$/.test(c)) { K.play({ id: picking, col: +c[5] - 1 }); picking = -1; return; }
    if (c === 'KeyH') hint();
    if (c === 'KeyK' && K.myTurn() && K.s.drew >= 0) K.play({ pass: 1 }); },
  init(G) {
    K.init(G);
    G.onTap((x, y) => {
      const id = btnHit(x, y); if (!K.s) return;
      if (picking >= 0) { if (id && id.startsWith('col')) { K.play({ id: picking, col: +id[3] }); } picking = -1; return; }
      if (id === 'resign') { if (confirmR > 0) { K.play({ resign: 1 }); confirmR = 0; } else confirmR = 3; return; }
      if (id === 'hint') { hint(); return; }
      if (id === 'draw') { if (K.myTurn() && K.s.drew < 0) K.play({ draw: 1 }); return; }
      if (id === 'keep') { K.play({ pass: 1 }); return; }
      if (id && id.startsWith('c')) playCard(+id.slice(1));
    });
    G.onPress(k => { if (!K.s) return; const h = myHandSorted();
      if (picking >= 0) { if (k === 'left') sel = (sel + 3) % 4; if (k === 'right') sel = (sel + 1) % 4; if (k === 'act') { K.play({ id: picking, col: sel }); picking = -1; } return; }
      if (k === 'left') sel = Math.max(0, sel - 1); if (k === 'right') sel = Math.min(h.length - 1, sel + 1);
      if (k === 'up' && K.myTurn()) { if (K.s.drew >= 0) K.play({ pass: 1 }); else K.play({ draw: 1 }); }
      if (k === 'act' && h[sel] != null) { const c = h[sel]; if (CARDS[c].c === 4 && canOn(K.s, c) && K.myTurn()) { picking = c; sel = 0; } else playCard(c); } });
  },
  start(G) { K.start(G); },
  update(G, dt) { K.update(G, dt); fxUpdate(dt); confirmR = Math.max(0, confirmR - dt); hintT = Math.max(0, hintT - dt); bannerT = Math.max(0, bannerT - dt); for (const f of fly) f.t += dt * 3.2; fly = fly.filter(f => f.t < 1); },
  draw(G, ctx, t) {
    backdrop(G, ctx, t, '#2a1240', '#0b0716', CC);
    btnReset(); if (!K.s) return; lay(G); const s = K.s, { cw, ch } = L;
    // felt table
    const tg = ctx.createRadialGradient(G.W / 2, L.midY + ch / 2, 20, G.W / 2, L.midY + ch / 2, Math.max(G.W, G.H) * 0.6); tg.addColorStop(0, 'rgba(176,92,255,.22)'); tg.addColorStop(1, 'rgba(0,0,0,0)'); ctx.fillStyle = tg; ctx.fillRect(0, 0, G.W, G.H);
    K.bar(ctx, G, G.top + 36, ['#21d4c4', '#ff7a1a'], (c, p, x, y) => backC(c, x - 7, y - 10, 14, 20));
    // opponent hand
    const on = s.hands[1 - K.me].length, ow = Math.min(cw * 0.7, ch * 0.9), og = Math.min(ow * 0.45, (G.W - 60) / Math.max(1, on)), ox = (G.W - (og * (on - 1) + ow)) / 2;
    for (let i = 0; i < on; i++) backC(ctx, ox + i * og, L.oppY + Math.abs(i - (on - 1) / 2) * 1.5, ow, ow * 1.45);
    text(ctx, on + (on === 1 ? ' card' : ' cards'), G.W / 2, L.oppY + ow * 1.45 + 14, 13, PAL.muted, 'center', 800);
    // pile + discard
    const [px, py] = pilePos(G), [dx, dy] = discPos(G);
    for (let k = 3; k >= 0; k--) backC(ctx, px - k * 1.5, py - k * 2, cw, ch);
    if (K.myTurn() && s.drew < 0) { ctx.strokeStyle = `rgba(255,210,63,${0.5 + 0.4 * Math.sin(t * 5)})`; ctx.lineWidth = 3; rr(ctx, px - 3, py - 3, cw + 6, ch + 6, cw * 0.15); ctx.stroke(); BTN.push({ id: 'draw', x: px - 6, y: py - 8, w: cw + 10, h: ch + 12 }); }
    text(ctx, 'Draw', px + cw / 2, py + ch + 14, 12, PAL.muted, 'center', 800);
    const flying = new Set(fly.filter(f => f.id != null).map(f => f.id));
    const vis = s.disc.filter(id => !flying.has(id)).slice(-3);
    vis.forEach((id, i) => { ctx.save(); ctx.translate(dx + cw / 2, dy + ch / 2); ctx.rotate(((id * 37) % 21 - 10) * 0.012 * (i === vis.length - 1 ? 1 : 2)); card(ctx, id, -cw / 2, -ch / 2, cw, ch); ctx.restore(); });
    // current colour gem
    ctx.shadowColor = CC[s.col]; ctx.shadowBlur = 14; block(ctx, dx + cw + 10, dy + ch / 2 - 13, 26, 26, CC[s.col], 7); ctx.shadowBlur = 0;
    // my hand
    const h = myHandSorted(); sel = Math.min(sel, h.length - 1);
    h.forEach((id, i) => { const [x, y] = handPos(G, h.length, i), playable = K.myTurn() && canOn(s, id) && (s.drew < 0 || id === s.drew); const hov = G.pointer && G.pointer.x > x && G.pointer.x < x + cw * 0.78 && G.pointer.y > y;
      const lift = playable ? 10 + (hov || (!('ontouchstart' in window) && i === sel) ? 10 : 0) : 0;
      if (playable) { ctx.save(); ctx.shadowColor = CC[CARDS[id].c] || '#fff'; ctx.shadowBlur = 10 + 6 * Math.sin(t * 4 + i); ctx.fillStyle = 'rgba(0,0,0,.01)'; rr(ctx, x, y - lift, cw, ch, cw * 0.12); ctx.fill(); ctx.restore(); }
      card(ctx, id, x, y - lift, cw, ch, { dim: K.myTurn() && !playable, hl: (!('ontouchstart' in window) || hintT > 0) && i === sel });
      if (hintT > 0 && i === sel) { ctx.strokeStyle = `rgba(33,212,196,${0.6 + 0.4 * Math.sin(t * 10)})`; ctx.lineWidth = 4; rr(ctx, x - 3, y - lift - 3, cw + 6, ch + 6, cw * 0.14); ctx.stroke(); }
      BTN.push({ id: 'c' + id, x, y: y - lift, w: i === h.length - 1 ? cw : handPos(G, h.length, i + 1)[0] - x, h: ch + lift }); });
    // status / buttons
    let st = K.status(); if (K.myTurn() && s.drew >= 0) st = 'You drew a card that fits — play it or keep it'; else if (K.myTurn() && !h.some(id => canOn(s, id))) st = 'No match — tap the pile to draw';
    text(ctx, st, G.W / 2, L.handY - 36, 15, K.myTurn() ? '#21d4c4' : PAL.muted, 'center', 900);
    if (K.myTurn() && s.drew >= 0) button(ctx, 'keep', G.W / 2 - 50, L.midY + ch + 26, 100, 34, 'Keep it', '#3a4270', true, 14);
    if (!s.res && K.myTurn()) button(ctx, 'hint', 12, G.H - 36, 70, 28, 'Hint', '#2a6a70', true, 12);
    if (!s.res) button(ctx, 'resign', G.W - 92, G.H - 36, 80, 28, confirmR ? 'Sure?' : 'Resign', confirmR ? '#e8344e' : '#3a4270', K.myTurn(), 12);
    for (const f of fly) { const e = 1 - Math.pow(1 - f.t, 3), x = f.from[0] + (f.to[0] - f.from[0]) * e, y = f.from[1] + (f.to[1] - f.from[1]) * e; if (f.back) backC(ctx, x, y, cw * 0.8, ch * 0.8); else card(ctx, f.id, x, y, cw, ch); }
    fxDraw(ctx);
    if (bannerT > 0 && banner) { ctx.globalAlpha = Math.min(1, bannerT * 2); const w = Math.min(G.W - 40, 320), by = L.midY + ch * 0.5 - 20; ctx.fillStyle = 'rgba(10,14,30,.85)'; rr(ctx, (G.W - w) / 2, by, w, 40, 14); ctx.fill(); ctx.strokeStyle = banner.c; ctx.lineWidth = 2; rr(ctx, (G.W - w) / 2, by, w, 40, 14); ctx.stroke(); text(ctx, banner.s, G.W / 2, by + 20, 17, banner.c, 'center', 900); ctx.globalAlpha = 1; }
    if (picking >= 0) {
      ctx.fillStyle = 'rgba(5,8,18,.72)'; ctx.fillRect(0, 0, G.W, G.H); BTN.push({ id: 'pickbg', x: 0, y: 0, w: G.W, h: G.H });
      text(ctx, 'Pick a colour', G.W / 2, G.H / 2 - 80, 24, '#fff', 'center', 900);
      const bw = Math.min(80, (G.W - 60) / 4); CC.forEach((c, i) => { const x = G.W / 2 - (bw * 4 + 30) / 2 + i * (bw + 10), y = G.H / 2 - bw / 2; block(ctx, x, y, bw, bw, c, 14); if (!('ontouchstart' in window) && i === sel) { ctx.strokeStyle = '#fff'; ctx.lineWidth = 3; rr(ctx, x - 3, y - 3, bw + 6, bw + 6, 16); ctx.stroke(); } text(ctx, CN[i], x + bw / 2, y + bw + 16, 13, c, 'center', 800); BTN.push({ id: 'col' + i, x, y, w: bw, h: bw }); });
    }
  },
});
