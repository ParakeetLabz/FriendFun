// Grid Wars — ultimate tic-tac-toe: 9 little boards; where you play sends your rival to that board. Real player online or the Bot.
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

const LINES = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]];
const lineWin = (a, p) => LINES.some(l => l.every(i => a[i] === p));
function legal(s) {
  const out = [];
  const boards = s.next >= 0 && s.small[s.next] < 0 ? [s.next] : [0, 1, 2, 3, 4, 5, 6, 7, 8].filter(b => s.small[b] < 0);
  for (const b of boards) for (let c = 0; c < 9; c++) if (s.cells[b * 9 + c] < 0) out.push(b * 9 + c);
  return out;
}
function doMove(s, i) {
  const b = (i / 9) | 0, c = i % 9, p = s.t; s.cells[i] = p;
  const sub = s.cells.slice(b * 9, b * 9 + 9); let claimed = false;
  if (lineWin(sub, p)) { s.small[b] = p; claimed = true; } else if (sub.every(v => v >= 0)) s.small[b] = 2;
  s.next = s.small[c] < 0 ? c : -1; s.t = 1 - p;
  if (claimed && lineWin(s.small, p)) s.res = { w: p };
  else if (s.small.every(v => v >= 0)) { const a = s.small.filter(v => v === 0).length, z = s.small.filter(v => v === 1).length; s.res = { w: a === z ? -1 : a > z ? 0 : 1, boards: [a, z] }; }
  return claimed;
}
const R = {
  init() { return { cells: Array(81).fill(-1), small: Array(9).fill(-1), next: -1, t: 0, res: null, last: -1, claimed: -1 }; },
  toMove: s => s.res ? 0 : s.t,
  result: s => s.res,
  apply(s, mv) {
    if (s.res || mv.p !== s.t) return false;
    if (mv.resign) { s.res = { w: 1 - s.t }; return true; }
    if (!legal(s).includes(mv.i)) return false;
    const b = (mv.i / 9) | 0; s.claimed = doMove(s, mv.i) ? b : -1; s.last = mv.i; return true;
  },
  ai(s, level, p) { return { i: think(s, level) }; },
};
// ---- Bot ----
const PW = [3, 2, 3, 2, 4, 2, 3, 2, 3];
function lineScore(a, p) { let sc = 0; for (const l of LINES) { let m = 0, o = 0; for (const i of l) { if (a[i] === p) m++; else if (a[i] === 1 - p) o++; else if (a[i] === 2) { m = -9; } } if (m < 0) continue; if (o === 0 && m === 2) sc += 1; if (m === 0 && o === 2) sc -= 1; } return sc; }
function evalS(s, p) {
  if (s.res) return s.res.w === p ? 100000 : s.res.w === -1 ? 0 : -100000;
  let sc = 0;
  for (let b = 0; b < 9; b++) {
    if (s.small[b] === p) sc += 60 * PW[b]; else if (s.small[b] === 1 - p) sc -= 60 * PW[b];
    else if (s.small[b] < 0) { const sub = s.cells.slice(b * 9, b * 9 + 9); sc += lineScore(sub, p) * 8 * PW[b] / 3; if (sub[4] === p) sc += 3; else if (sub[4] === 1 - p) sc -= 3; }
  }
  sc += lineScore(s.small, p) * 120;
  if (s.next < 0) sc += s.t === p ? 20 : -20; // free move is valuable
  return sc;
}
let deadline = 0;
const cloneS = s => ({ cells: s.cells.slice(), small: s.small.slice(), next: s.next, t: s.t, res: s.res });
function ab(s, d, a, be) {
  if (performance.now() > deadline) throw 0;
  if (s.res || d <= 0) return evalS(s, s.t) + (s.res ? d : 0) * (s.res && s.res.w === s.t ? 1 : -1);
  let best = -1e9;
  for (const i of legal(s)) { const c = cloneS(s); doMove(c, i); const v = -ab(c, d - 1, -be, -a); if (v > best) best = v; if (v > a) a = v; if (a >= be) break; }
  return best;
}
function think(s0, level) {
  const s = cloneS(s0); let ms = shuffle(legal(s)); if (!ms.length) return -1;
  if (level === 0 && Math.random() < 0.45) return ms[0];
  const maxD = [2, 4, 8][level]; deadline = performance.now() + [150, 500, 1300][level];
  let best = ms[0];
  for (let d = 1; d <= maxD; d++) { try { let a = -1e9, bm = ms[0]; const sc = []; for (const i of ms) { const c = cloneS(s); doMove(c, i); const v = -ab(c, d - 1, -1e9, -a); sc.push([v, i]); if (v > a) { a = v; bm = i; } } best = bm; ms = sc.sort((x, y) => y[0] - x[0]).map(x => x[1]); if (a > 50000) break; } catch (e) { break; } }
  return best;
}
// ---- drawing ----
const COLS = ['#21d4c4', '#ff4f9a'];
function markX(ctx, x, y, s, alpha = 1) { ctx.globalAlpha = alpha; const n = 5, u = s / n; for (let k = 0; k < n; k++) { block(ctx, x + k * u, y + k * u, u * 1.05, u * 1.05, COLS[0], u * 0.2); if (k !== 2) block(ctx, x + (n - 1 - k) * u, y + k * u, u * 1.05, u * 1.05, COLS[0], u * 0.2); } ctx.globalAlpha = 1; }
function markO(ctx, x, y, s, alpha = 1) { ctx.globalAlpha = alpha; const n = 5, u = s / n, ring = [[1, 0], [2, 0], [3, 0], [4, 1], [4, 2], [4, 3], [3, 4], [2, 4], [1, 4], [0, 3], [0, 2], [0, 1]]; for (const [cx, cy] of ring) block(ctx, x + cx * u, y + cy * u, u * 1.05, u * 1.05, COLS[1], u * 0.2); ctx.globalAlpha = 1; }
const mark = (ctx, p, x, y, s, a) => p === 0 ? markX(ctx, x, y, s, a) : markO(ctx, x, y, s, a);
let L = null, pop = {}, cursor = 40, confirmR = 0, hints = 3, hintI = -1, hintT = 0;
function snapCursor() { if (!K.s || !K.myTurn()) return; const lg = legal(K.s); if (lg.length && !lg.includes(cursor)) { const b = (cursor / 9) | 0, inB = lg.filter(i => ((i / 9) | 0) === b); cursor = (inB.length ? inB : lg).includes(b * 9 + 4) ? b * 9 + 4 : (inB.length ? inB : lg)[0]; } }
function useHint() { if (!K.s || K.mode !== 'bot' || !K.myTurn()) return; if (hints <= 0) { G_.fx.toast('No hints left this game'); G_.fx.sfx('hurt'); return; } const i = think(K.s, 1); if (i < 0) return; hints--; hintI = i; hintT = 4; cursor = i; G_.fx.sfx('power'); G_.fx.toast('Hint: the glowing square (' + hints + ' left)'); }
function gwKey(e) { if (e.repeat || !K.s) return; if (e.code === 'KeyH') useHint();
  if (e.code === 'Tab' || e.code === 'KeyB') { e.preventDefault(); const lg = legal(K.s); if (!lg.length) return; const bs = [...new Set(lg.map(i => (i / 9) | 0))], cb = (cursor / 9) | 0, nb = bs[(bs.indexOf(cb) + 1) % bs.length]; cursor = lg.includes(nb * 9 + 4) ? nb * 9 + 4 : lg.find(i => ((i / 9) | 0) === nb); G_.fx.sfx('step'); }
  const m = /^(?:Digit|Numpad)([1-9])$/.exec(e.code); if (m && K.myTurn()) { const b = (cursor / 9) | 0; cursor = b * 9 + (+m[1] - 1); playAt(cursor); } }
function lay(G) { const top = G.top + 84, avail = Math.min(G.W - 28, G.H - top - 90), S = Math.max(240, Math.min(avail, 560)); const gap = S * 0.03, bs = (S - gap * 2) / 3, cs = bs / 3; return (L = { S, gap, bs, cs, x0: Math.round((G.W - S) / 2), y0: top + 8 }); }
const cellXY = i => { const b = (i / 9) | 0, c = i % 9; return [L.x0 + (b % 3) * (L.bs + L.gap) + (c % 3) * L.cs, L.y0 + ((b / 3) | 0) * (L.bs + L.gap) + ((c / 3) | 0) * L.cs]; };
function hit(x, y) { if (!L) return -1; const bx = Math.floor((x - L.x0) / (L.bs + L.gap)), by = Math.floor((y - L.y0) / (L.bs + L.gap)); if (bx < 0 || bx > 2 || by < 0 || by > 2) return -1; const lx = x - L.x0 - bx * (L.bs + L.gap), ly = y - L.y0 - by * (L.bs + L.gap); if (lx > L.bs || ly > L.bs) return -1; const cx = Math.min(2, Math.floor(lx / L.cs)), cy = Math.min(2, Math.floor(ly / L.cs)); return (by * 3 + bx) * 9 + cy * 3 + cx; }
function playAt(i) { if (!K.myTurn() || i < 0) return; cursor = i; if (legal(K.s).includes(i)) K.play({ i }); else { G_.fx.sfx('hurt'); G_.fx.buzz(15); } }
const K = duelKit({
  id: 'gridwars', title: 'Grid Wars', R, aiDelay: 450, endDelay: 1600,
  endMsg(r, win) { if (!r.boards) return null; const m = r.boards[K.me], o = r.boards[1 - K.me]; return r.w === -1 ? `Draw — ${m} boards each` : win ? `You win on boards ${m}–${o}!` : `${K.mode === 'bot' ? 'Bot' : K.opp} wins on boards ${o}–${m}`; },
  onStart() { pop = {}; confirmR = 0; cursor = 40; hints = 3; hintI = -1; hintT = 0; window.__dbg = { get cursor() { return cursor; }, get hints() { return hints; }, get n() { return K.hist.length; } }; },
  onMove(mv) {
    if (mv.resign) return; const s = K.s; pop[mv.i] = 0; hintI = -1;
    if (G_ && G_.fx) { G_.fx.sfx(s.claimed >= 0 ? 'combo' : mv.p === K.me ? 'tap' : 'select'); if (s.claimed >= 0) G_.fx.buzz(30); const r = R.result(s); if (r) G_.fx.sfx(r.w === K.me ? 'win' : r.w === -1 ? 'select' : 'lose'); }
    if (L) { const [x, y] = cellXY(mv.i); burst(x + L.cs / 2, y + L.cs / 2, COLS[mv.p], 8, 90);
      if (s.claimed >= 0) { const b = s.claimed, bx = L.x0 + (b % 3) * (L.bs + L.gap) + L.bs / 2, by = L.y0 + ((b / 3) | 0) * (L.bs + L.gap) + L.bs / 2; pop['b' + b] = 0; burst(bx, by, COLS[mv.p], 26, 220); FX.shake = 0.14; floatText('Board taken!', bx, by - L.bs * 0.3, '#ffd23f', 20); } }
    window.__dbg = { n: K.hist.length, c: s.cells.map(v => v + 1).join(''), sm: s.small.join(','), next: s.next, get cursor() { return cursor; }, get hints() { return hints; } };
  },
  onSync() { pop = {}; },
});
game2d({
  id: 'gridwars', title: 'Grid Wars',
  howto: 'Win three little boards in a row. The square you pick decides which little board your rival must play in next — hover a square to see where you would send them. If no one gets a line, most boards wins. Vs the Bot you get 3 hints.<br><b>Keys:</b> arrows/WASD move · Space/Enter play · 1–9 play that square of the current board · Tab/B jump to the next open board · H hint (vs Bot).',
  keys: '[Arrows] move · [Space] play · [1-9] square · [Tab] next board · [H] hint (Bot)', onKey: (g, e) => gwKey(e),
  init(G) {
    K.init(G);
    G.onTap((x, y) => { const id = btnHit(x, y); if (id === 'hint') { useHint(); return; } if (id === 'resign') { if (confirmR > 0) { K.play({ resign: 1 }); confirmR = 0; } else confirmR = 3; return; } playAt(hit(x, y)); });
    G.onPress(k => { const b = (cursor / 9) | 0, c = cursor % 9; let gx = (b % 3) * 3 + c % 3, gy = ((b / 3) | 0) * 3 + ((c / 3) | 0); if (k === 'left') gx--; if (k === 'right') gx++; if (k === 'up') gy--; if (k === 'down') gy++; gx = Math.max(0, Math.min(8, gx)); gy = Math.max(0, Math.min(8, gy)); cursor = (((gy / 3) | 0) * 3 + ((gx / 3) | 0)) * 9 + (gy % 3) * 3 + gx % 3; if (k === 'act') playAt(cursor); else G.fx.sfx('step'); });
  },
  start(G) { K.start(G); },
  update(G, dt) { K.update(G, dt); fxUpdate(dt); confirmR = Math.max(0, confirmR - dt); hintT = Math.max(0, hintT - dt); if (!hintT) hintI = -1; if (K.myTurn() && !G.__gwSnap) { G.__gwSnap = 1; snapCursor(); } else if (!K.myTurn()) G.__gwSnap = 0; for (const k in pop) { pop[k] += dt * 4; if (pop[k] > 1) delete pop[k]; } },
  draw(G, ctx, t) {
    backdrop(G, ctx, t, '#151a3d', '#070914', COLS.concat('#ffd23f'));
    btnReset(); if (!K.s) return;
    lay(G); const { S, gap, bs, cs, x0, y0 } = L, s = K.s;
    ctx.save(); if (FX.shake) ctx.translate((Math.random() - 0.5) * 6 * FX.shake / 0.14, (Math.random() - 0.5) * 6 * FX.shake / 0.14);
    K.bar(ctx, G, G.top + 36, COLS, (c, p, x, y) => mark(c, p, x - 9, y - 9, 18));
    frame(ctx, x0 - 10, y0 - 10, S + 20, S + 20, '#2a3566');
    const act = new Set(s.res ? [] : legal(s).map(i => (i / 9) | 0));
    for (let b = 0; b < 9; b++) {
      const bx = x0 + (b % 3) * (bs + gap), by = y0 + ((b / 3) | 0) * (bs + gap), on = act.has(b);
      ctx.fillStyle = on ? (s.t === K.me && !K.ended ? 'rgba(33,212,196,.16)' : 'rgba(255,79,154,.12)') : 'rgba(8,12,30,.55)'; rr(ctx, bx, by, bs, bs, 10); ctx.fill();
      if (on) { ctx.strokeStyle = COLS[s.t]; ctx.globalAlpha = 0.55 + 0.35 * Math.sin(t * 4); ctx.lineWidth = 2.5; rr(ctx, bx + 1, by + 1, bs - 2, bs - 2, 10); ctx.stroke(); ctx.globalAlpha = 1; }
      for (let c = 0; c < 9; c++) {
        const i = b * 9 + c, [x, y] = cellXY(i), v = s.cells[i];
        ctx.fillStyle = 'rgba(255,255,255,.06)'; rr(ctx, x + 2, y + 2, cs - 4, cs - 4, cs * 0.18); ctx.fill();
        if (i === s.last) { ctx.fillStyle = 'rgba(255,210,63,.28)'; rr(ctx, x + 2, y + 2, cs - 4, cs - 4, cs * 0.18); ctx.fill(); }
        if (v >= 0) { const k = pop[i] != null ? 0.6 + 0.4 * Math.sin(Math.min(1, pop[i]) * Math.PI / 2) + Math.sin(pop[i] * Math.PI) * 0.15 : 1, m = cs * 0.62 * k; mark(ctx, v, x + (cs - m) / 2, y + (cs - m) / 2, m, s.small[b] >= 0 ? 0.35 : 1); }
      }
      if (s.small[b] === 0 || s.small[b] === 1) { const k = pop['b' + b] != null ? Math.min(1, pop['b' + b] * 1.3) : 1, m = bs * 0.78 * (0.5 + 0.5 * k); ctx.shadowColor = COLS[s.small[b]]; ctx.shadowBlur = 16; mark(ctx, s.small[b], bx + (bs - m) / 2, by + (bs - m) / 2, m); ctx.shadowBlur = 0; }
      else if (s.small[b] === 2) text(ctx, 'draw', bx + bs / 2, by + bs / 2, bs * 0.16, PAL.muted, 'center', 900);
    }
    if (hintI >= 0) { const [x, y] = cellXY(hintI); ctx.save(); ctx.globalAlpha = Math.min(1, hintT) * (0.6 + 0.3 * Math.sin(t * 8)); ctx.fillStyle = '#ffd23f'; ctx.shadowColor = '#ffd23f'; ctx.shadowBlur = 18; rr(ctx, x + 3, y + 3, cs - 6, cs - 6, cs * 0.18); ctx.fill(); ctx.restore(); }
    if (!('ontouchstart' in window) && K.myTurn()) { const [x, y] = cellXY(cursor), ok = legal(s).includes(cursor);
      if (ok) { const tb = cursor % 9, tx = x0 + (tb % 3) * (bs + gap), ty = y0 + ((tb / 3) | 0) * (bs + gap); ctx.save(); ctx.setLineDash([8, 6]); ctx.lineDashOffset = -t * 30; ctx.strokeStyle = COLS[1 - K.me]; ctx.globalAlpha = 0.8; ctx.lineWidth = 3; rr(ctx, tx - 3, ty - 3, bs + 6, bs + 6, 12); ctx.stroke(); ctx.restore(); if (s.small[tb] < 0) text(ctx, 'sends them here', tx + bs / 2, ty - 10, 11, COLS[1 - K.me], 'center', 800); }
      ctx.save(); ctx.strokeStyle = ok ? '#ffffff' : 'rgba(255,90,110,.8)'; ctx.shadowColor = ok ? COLS[K.me] : '#ff4f6a'; ctx.shadowBlur = 12; ctx.lineWidth = 3; rr(ctx, x + 2, y + 2, cs - 4, cs - 4, cs * 0.18); ctx.stroke(); ctx.restore();
      if (ok && s.cells[cursor] < 0) mark(ctx, K.me, x + cs * 0.24, y + cs * 0.24, cs * 0.52, 0.3); }
    const nb = p => s.small.filter(v => v === p).length;
    text(ctx, `Boards: you ${nb(K.me)} · ${K.mode === 'bot' ? 'Bot' : 'them'} ${nb(1 - K.me)}`, x0 + 4, y0 + S + 34, 14, PAL.muted, 'left', 800);
    const hint = !s.res && K.myTurn() ? (s.next >= 0 && s.small[s.next] < 0 ? 'Your turn — play in the glowing board' : 'Your turn — play in any open board') : K.status();
    text(ctx, hint, x0 + 4, y0 + S + 58, 15, K.myTurn() ? '#21d4c4' : PAL.muted, 'left', 900);
    if (!s.res && K.mode === 'bot') button(ctx, 'hint', G.W >= S + 260 ? x0 + S + 22 : S > 470 ? x0 + S - 190 : x0 + S - 90, G.W >= S + 260 ? y0 + S - 30 : S > 470 ? y0 + S + 22 : y0 + S + 66, 90, 30, 'Hint ' + hints, '#b08a1a', K.myTurn() && hints > 0, 13);
    if (!s.res) button(ctx, 'resign', x0 + S - 90, y0 + S + 22, 90, 30, confirmR ? 'Sure?' : 'Resign', confirmR ? '#e8344e' : '#3a4270', K.myTurn(), 13);
    fxDraw(ctx); ctx.restore();
  },
});
