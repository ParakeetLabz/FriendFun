// Seed Pits — sow seeds around the board, land in your store for another turn, capture across. Play a real person online or the Bot.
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
const COLS = ['#3fd65a', '#b05cff'], SEED_COLS = ['#ff5d73', '#ffd23f', '#21d4c4', '#3d7bff', '#ff9a3d', '#f2f2ff', '#7dff6a'];
const STORE = [6, 13], START = 4;
// pure sowing on a 14-array; returns {extra, cap, log}
function sow(b, p, i, log) {
  const from = p * 7 + i; let n = b[from]; if (!n) return null; b[from] = 0; let k = from;
  while (n) { k = (k + 1) % 14; if (k === STORE[1 - p]) continue; b[k]++; n--; if (log) log.push([from, k, 1]); }
  let extra = k === STORE[p], cap = 0;
  if (!extra && k >= p * 7 && k < p * 7 + 6 && b[k] === 1 && b[12 - k] > 0) {
    cap = b[12 - k] + 1; if (log) { log.push([12 - k, STORE[p], b[12 - k]]); log.push([k, STORE[p], 1]); }
    b[STORE[p]] += cap; b[12 - k] = 0; b[k] = 0;
  }
  return { extra, cap, last: k };
}
const sideEmpty = (b, p) => { for (let i = 0; i < 6; i++) if (b[p * 7 + i]) return false; return true; };
function sweep(b, log) {
  if (!sideEmpty(b, 0) && !sideEmpty(b, 1)) return false;
  for (let p = 0; p < 2; p++) for (let i = 0; i < 6; i++) { const k = p * 7 + i; if (b[k]) { if (log) log.push([k, STORE[p], b[k]]); b[STORE[p]] += b[k]; b[k] = 0; } }
  return true;
}
const R = {
  init() { const b = Array(14).fill(START); b[6] = b[13] = 0; return { b, t: 0, res: null, log: [], n: 0 }; },
  toMove: s => s.res ? 0 : s.t,
  result: s => s.res,
  apply(s, mv) {
    if (s.res || mv.p !== s.t || !(mv.i >= 0 && mv.i < 6)) return false;
    const log = [], r = sow(s.b, s.t, mv.i, log); if (!r) return false;
    s.n++; mv.x = r.extra ? 1 : 0; mv.c = r.cap;
    if (sweep(s.b, log)) { const a = s.b[6], c = s.b[13]; s.res = { w: a === c ? -1 : a > c ? 0 : 1 }; }
    else if (!r.extra) s.t = 1 - s.t;
    s.log = log; return true;
  },
  ai(s, level, p) { return { i: think(s, level, p) }; },
};
function moves(b, p) { const a = []; for (let i = 0; i < 6; i++) if (b[p * 7 + i]) a.push(i); return a; }
function evalB(b, p) { return (b[STORE[p]] - b[STORE[1 - p]]) * 4 + (moves(b, p).reduce((n, i) => n + b[p * 7 + i], 0) - moves(b, 1 - p).reduce((n, i) => n + b[(1 - p) * 7 + i], 0)) * 0.25; }
function search(b, mover, me, d, al, be) {
  if (sideEmpty(b, 0) || sideEmpty(b, 1)) { const c = b.slice(); sweep(c); return (c[STORE[me]] - c[STORE[1 - me]]) * 100; }
  if (d <= 0) return evalB(b, me);
  const ms = moves(b, mover); const maxi = mover === me; let v = maxi ? -1e9 : 1e9;
  for (const i of ms) {
    const c = b.slice(), r = sow(c, mover, i); const nx = r.extra ? mover : 1 - mover;
    const sc = search(c, nx, me, r.extra ? d : d - 1, al, be);
    if (maxi) { v = Math.max(v, sc); al = Math.max(al, v); } else { v = Math.min(v, sc); be = Math.min(be, v); }
    if (be <= al) break;
  }
  return v;
}
function think(s, level, p) {
  const ms = moves(s.b, p); if (!ms.length) return null;
  if (level === 0 && Math.random() < 0.5) return ms[Math.floor(Math.random() * ms.length)];
  const depth = [1, 3, 7][level]; let best = ms[0], bv = -1e9;
  for (const i of ms) { const c = s.b.slice(), r = sow(c, p, i); const v = search(c, r.extra ? p : 1 - p, p, r.extra ? depth : depth - 1, -1e9, 1e9) + Math.random() * 0.5; if (v > bv) { bv = v; best = i; } }
  return best;
}
// ---------- view ----------
let lay = null, disp = Array(14).fill(0), anim = [], animT = 0, hand = null, cur = 0, flash = [];
function layout(G) {
  const vert = G.W < 560;
  if (vert) { // board standing up: my pits on the right column? keep rows: two columns of 6 pits, stores top/bottom
    const top = G.top + 96, H = G.H - top - 64, cell = Math.floor(Math.min(H / 8.2, (G.W - 60) / 2.6, 84));
    const w = cell * 2.4, h = cell * 8.2; return (lay = { vert, cell, x0: (G.W - w) / 2, y0: top + Math.max(0, (H - h) / 2), w, h });
  }
  const top = G.top + 100, cell = Math.floor(Math.min((G.W - 60) / 8.2, (G.H - top - 80) / 2.6, 96));
  const w = cell * 8.2, h = cell * 2.4; return (lay = { vert, cell, x0: (G.W - w) / 2, y0: top + Math.max(0, (G.H - top - 80 - h) / 2), w, h });
}
// screen position of pit k (my side drawn near me: bottom (horizontal) / right column (vertical))
function pitPos(k) {
  const L = lay, me = K.me, c = L.cell; const mine = (k < 7) === (me === 0);
  const isStore = k === 6 || k === 13; const idx = k % 7; // 0..5 pits, 6 store
  if (!L.vert) {
    if (isStore) return { x: mine ? L.x0 + L.w - c * 0.6 : L.x0 + c * 0.6, y: L.y0 + L.h / 2, store: true };
    return { x: L.x0 + c * (1.6 + (mine ? idx : 5 - idx)), y: L.y0 + (mine ? L.h - c * 0.62 : c * 0.62) };
  }
  if (isStore) return { x: L.x0 + L.w / 2, y: mine ? L.y0 + c * 0.6 : L.y0 + L.h - c * 0.6, store: true };
  return { x: L.x0 + (mine ? L.w - c * 0.62 : c * 0.62), y: L.y0 + c * (1.6 + (mine ? 5 - idx : idx)) };
}
function pitAt(x, y) { if (!lay || !K.s) return -1; for (let i = 0; i < 6; i++) { const q = pitPos(K.me * 7 + i); if (Math.hypot(x - q.x, y - q.y) < lay.cell * 0.5) return i; } return -1; }
let hintI = -1, hintT = 0, pvKey = '', pv = null;
function preview(i) { const k = K.s.t + ':' + K.s.b.join(',') + ':' + i; if (k === pvKey) return pv; pvKey = k; pv = null;
  if (i < 0 || !K.s.b[K.me * 7 + i]) return null; const c = K.s.b.slice(), log = [], r = sow(c, K.me, i, log); if (!r) return null; const fr = K.me * 7 + i, sl = log.filter(e => e[0] === fr), last = sl.length ? sl[sl.length - 1][1] : -1; return (pv = { to: last, extra: r.extra, cap: r.cap }); }
function hint() { if (!K.myTurn() || anim.length) return; const i = think(K.s, 1, K.me); if (i == null) return; cur = hintI = i; hintT = 1.8; G_.fx.sfx('tap'); floatText('Try this pit!', G_.W / 2, lay ? lay.y0 - 6 : 120, '#21d4c4', 18); }
function tryPlay(i) { if (!K.myTurn() || anim.length || i < 0 || !K.s.b[K.me * 7 + i]) return; K.play({ i }); }
const seedXY = (k, j, c) => { const a = j * 2.399 + k, r = c * (k === 6 || k === 13 ? 0.11 : 0.09) * Math.sqrt(j) ; return [Math.cos(a) * r, Math.sin(a) * r * (k === 6 || k === 13 ? (lay.vert ? 0.7 : 2.4) : 1)]; };
function seed(ctx, x, y, r, col) {
  ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.beginPath(); ctx.ellipse(x + 1, y + r * 0.5, r, r * 0.6, 0, 0, 6.28); ctx.fill();
  const g = ctx.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.1, x, y, r); g.addColorStop(0, '#fff'); g.addColorStop(0.25, col); g.addColorStop(1, shade(col, 0.55));
  ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(x, y, r, r * 0.82, 0.5, 0, 6.28); ctx.fill();
}
K = duelKit({
  id: 'seedpits', title: 'Seed Pits', R, botFirst: true, endDelay: 1400,
  onStart() { disp = K.s.b.slice(); anim = []; hand = null; flash = []; cur = 0; window.__dbg = { n: 0 }; },
  onMove(mv) {
    anim.push(...K.s.log.map(([f, t, n]) => ({ f, t, n })));
    const mineMv = mv.p === K.me; G_.fx.sfx(mineMv ? 'select' : 'tap'); hintT = 0;
    if (mv.x) { floatText('Again!', G_.W / 2, lay ? lay.y0 + lay.h / 2 : 300, COLS[mv.p], 22); if (mineMv) G_.fx.sfx('combo'); }
    if (mv.c) { G_.fx.sfx(mineMv ? 'coin' : 'hurt'); if (mineMv) { G_.fx.shake(0.4); G_.fx.combo(mv.c); } floatText('Capture +' + mv.c, G_.W / 2, lay ? lay.y0 + lay.h / 2 + 26 : 330, '#ffd23f', 22); }
    window.__dbg = { n: K.hist.length, b: K.s.b.join(',') };
  },
  onSync() { disp = K.s.b.slice(); anim = []; hand = null; },
});
game2d({
  id: 'seedpits', title: 'Seed Pits',
  howto: 'Tap one of your pits to sow its seeds one by one around the board. Last seed in your store = another turn. Last seed in an empty pit of yours captures the pit across. Most seeds in your store wins. A glowing ring shows where your last seed will land — gold tag = another turn or a capture. Stuck? Press H for a hint.',
  keys: '[←] [→] / [↑] [↓] choose pit · [Space] sow · [1] - [6] sow that pit · [H] hint',
  onKey(G, e) { if (e.repeat || !K.s) return; if (e.code === 'KeyH') return hint(); const m = /^Digit([1-6])$/.exec(e.code); if (m) { cur = +m[1] - 1; tryPlay(cur); } },
  init(G) {
    K.init(G);
    G.onTap((x, y) => tryPlay(pitAt(x, y)));
    G.onMove((x, y) => { const i = pitAt(x, y); if (i >= 0) cur = i; });
    G.onPress(k => {
      if (!K.s) return; if (k === 'act') return tryPlay(cur);
      const fwd = lay && lay.vert ? (k === 'up' ? 1 : k === 'down' ? -1 : 0) : (k === 'right' ? 1 : k === 'left' ? -1 : 0);
      if (fwd) cur = Math.max(0, Math.min(5, cur + fwd));
    });
  },
  start(G) { K.start(G); },
  update(G, dt) {
    fxUpdate(dt); hintT = Math.max(0, hintT - dt); for (const f of flash) f.t -= dt; flash = flash.filter(f => f.t > 0);
    if (anim.length) {
      animT += dt; const step = anim.length > 30 ? 0.05 : 0.12;
      if (animT >= step) { animT = 0; const a = anim.shift(); disp[a.f] -= a.n; disp[a.t] += a.n; if (lay) { const q = pitPos(a.t); hand = { x: q.x, y: q.y, t: 0.25 }; if (a.n > 1 || a.t === 6 || a.t === 13) burst(q.x, q.y, a.n > 1 ? '#ffd23f' : COLS[a.t === 6 ? 0 : 1], a.n > 1 ? 16 : 5, a.n > 1 ? 170 : 80); } flash.push({ k: a.t, t: 0.3 }); if (a.n > 1) FX.shake = 0.1; }
    } else { disp = K.s ? K.s.b.slice() : disp; K.update(G, dt); }
    if (hand) { hand.t -= dt; if (hand.t <= 0) hand = null; }
  },
  draw(G, ctx, t) {
    backdrop(G, ctx, t, '#2a1d12', '#0d0905', ['#3fd65a', '#b05cff', '#ffd23f']);
    btnReset(); if (!K.s) return;
    const L = layout(G), c = L.cell;
    ctx.save(); if (FX.shake) ctx.translate((Math.random() - 0.5) * 6, (Math.random() - 0.5) * 6);
    const pc = [COLS[0], COLS[1]];
    K.bar(ctx, G, G.top + 30, pc);
    // wooden board
    ctx.shadowColor = 'rgba(0,0,0,.6)'; ctx.shadowBlur = 26;
    const wg = ctx.createLinearGradient(L.x0, L.y0, L.x0 + L.w, L.y0 + L.h); wg.addColorStop(0, '#a8682e'); wg.addColorStop(0.5, '#8a5222'); wg.addColorStop(1, '#6e3f18');
    ctx.fillStyle = shade('#6e3f18', 0.6); rr(ctx, L.x0 - 6, L.y0 + 2, L.w + 12, L.h + 10, c * 0.4); ctx.fill();
    ctx.fillStyle = wg; rr(ctx, L.x0 - 6, L.y0 - 6, L.w + 12, L.h + 12, c * 0.4); ctx.fill(); ctx.shadowBlur = 0;
    ctx.strokeStyle = 'rgba(60,30,10,.25)'; ctx.lineWidth = 2;
    for (let i = 1; i < 9; i++) { ctx.beginPath(); if (L.vert) { ctx.moveTo(L.x0 + L.w * i / 9, L.y0); ctx.bezierCurveTo(L.x0 + L.w * i / 9 + 6, L.y0 + L.h * 0.3, L.x0 + L.w * i / 9 - 6, L.y0 + L.h * 0.7, L.x0 + L.w * i / 9, L.y0 + L.h); } else { ctx.moveTo(L.x0, L.y0 + L.h * i / 9); ctx.bezierCurveTo(L.x0 + L.w * 0.3, L.y0 + L.h * i / 9 + 5, L.x0 + L.w * 0.7, L.y0 + L.h * i / 9 - 5, L.x0 + L.w, L.y0 + L.h * i / 9); } ctx.stroke(); }
    ctx.fillStyle = 'rgba(255,230,180,.18)'; rr(ctx, L.x0, L.y0 - 2, L.w, 6, 3); ctx.fill();
    const mine = K.myTurn() && !anim.length;
    for (let k = 0; k < 14; k++) {
      const q = pitPos(k), store = q.store, owner = k < 7 ? 0 : 1;
      const rw = store ? (L.vert ? c * 1.0 : c * 0.48) : c * 0.42, rh = store ? (L.vert ? c * 0.48 : c * 1.0) : c * 0.42;
      const fl = flash.find(f => f.k === k), sel = mine && owner === K.me && !store && (k % 7) === cur;
      ctx.fillStyle = 'rgba(40,18,4,.65)'; ctx.beginPath(); ctx.ellipse(q.x, q.y, rw, rh, 0, 0, 6.28); ctx.fill();
      const ig = ctx.createRadialGradient(q.x, q.y - rh * 0.4, 2, q.x, q.y, Math.max(rw, rh)); ig.addColorStop(0, '#3a1f0b'); ig.addColorStop(1, '#5a3314');
      ctx.fillStyle = ig; ctx.beginPath(); ctx.ellipse(q.x, q.y + 2, rw * 0.9, rh * 0.9, 0, 0, 6.28); ctx.fill();
      ctx.lineWidth = sel ? 4 : 2.5; ctx.strokeStyle = sel ? '#fff' : (fl ? '#ffd23f' : shade(pc[owner], 0.8)); ctx.globalAlpha = sel ? 0.7 + 0.3 * Math.sin(t * 7) : (store || owner === K.me ? 0.9 : 0.45);
      ctx.beginPath(); ctx.ellipse(q.x, q.y, rw, rh, 0, 0, 6.28); ctx.stroke(); ctx.globalAlpha = 1;
      const n = disp[k];
      for (let j = 0; j < Math.min(n, 48); j++) { const [dx, dy] = seedXY(k, j, c); seed(ctx, q.x + dx, q.y + dy, c * 0.075, SEED_COLS[(j * 5 + k) % SEED_COLS.length]); }
      // count badge
            if (store) { const lx = L.vert ? q.x + rw + 18 : q.x, ly = L.vert ? q.y : q.y - rh - 14; block(ctx, lx - 16, ly - 12, 32, 24, pc[owner], 8); text(ctx, String(n), lx, ly - 1, 15, '#fff', 'center', 900); }
      else { const ox = q.x + rw * 0.78, oy = q.y - rh * 0.78; ctx.fillStyle = n ? shade(pc[owner], 0.55) : 'rgba(0,0,0,.6)'; ctx.beginPath(); ctx.arc(ox, oy, 11, 0, 6.28); ctx.fill(); ctx.strokeStyle = 'rgba(255,255,255,.5)'; ctx.lineWidth = 1.5; ctx.stroke(); text(ctx, String(n), ox, oy + 0.5, 12, n ? '#fff' : PAL.muted, 'center', 900); }
    }
    if (mine) { const p = preview(cur); if (p && p.to >= 0) { const q = pitPos(p.to), gold = p.extra || p.cap; ctx.save(); ctx.setLineDash([6, 5]); ctx.lineDashOffset = -t * 30; ctx.strokeStyle = gold ? '#ffd23f' : 'rgba(255,255,255,.55)'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(q.x, q.y, c * (q.store ? 0.62 : 0.5) + Math.sin(t * 5) * 2, 0, 6.28); ctx.stroke(); ctx.restore();
      if (gold) { const tag = p.extra ? 'AGAIN' : 'CAPTURE +' + (p.cap); ctx.font = '900 12px system-ui,sans-serif'; const tw = ctx.measureText(tag).width + 14; block(ctx, q.x - tw / 2, q.y - c * 0.62 - 18, tw, 18, '#ffd23f', 7); text(ctx, tag, q.x, q.y - c * 0.62 - 9, 11, '#3a2400', 'center', 900); } } }
    if (hintT > 0 && hintI >= 0) { const q = pitPos(K.me * 7 + hintI); ctx.strokeStyle = `rgba(33,212,196,${0.5 + 0.5 * Math.sin(t * 10)})`; ctx.lineWidth = 5; ctx.beginPath(); ctx.arc(q.x, q.y, c * 0.55, 0, 6.28); ctx.stroke(); }
    if (hand) { ctx.globalAlpha = Math.min(1, hand.t * 6); ctx.strokeStyle = '#fff'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(hand.x, hand.y, c * (0.5 - hand.t), 0, 6.28); ctx.stroke(); ctx.globalAlpha = 1; }
    const msg = anim.length ? 'Sowing…' : K.status();
    text(ctx, msg, G.W / 2, Math.min(G.H - 22, L.y0 + L.h + 40), 18, mine ? pc[K.me] : PAL.muted, 'center', 900);
    text(ctx, L.vert ? 'Your store ▲  ·  your pits on the right' : 'Your pits along the bottom  ·  your store on the right ▶', G.W / 2, G.top + 86, 12, PAL.muted, 'center', 700);
    fxDraw(ctx); ctx.restore();
  },
});
