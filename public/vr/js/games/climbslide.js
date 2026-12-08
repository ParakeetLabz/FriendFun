// Climb & Slide — roll the die and race to square 100: climb the vines, watch out for the slides. Play a real person online or the Bot.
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
const COLS = ['#ffd23f', '#ff4f9a'];
function rnd(s) { s.r = (s.r + 0x6D2B79F5) | 0; let t = Math.imul(s.r ^ (s.r >>> 15), 1 | s.r); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }
const rowOf = n => Math.floor((n - 1) / 10);
function makeBoard(s) {
  const jump = {}, used = new Set([1, 100]);
  const ri = (a, b) => a + Math.floor(rnd(s) * (b - a + 1));
  let vines = 0, slides = 0, guard = 0;
  while ((vines < 6 || slides < 6) && guard++ < 2000) {
    const up = vines < 6 && (slides >= 6 || rnd(s) < 0.5);
    const a = up ? ri(2, 80) : ri(20, 98), len = ri(11, up ? 38 : 40), b = up ? Math.min(99, a + len) : Math.max(2, a - len);
    if (used.has(a) || used.has(b) || rowOf(a) === rowOf(b)) continue;
    used.add(a); used.add(b); jump[a] = b; if (up) vines++; else slides++;
  }
  return jump;
}
const R = {
  init(seed) { const s = { pos: [0, 0], t: 0, d: 0, r: seed | 0, res: null, n: 0, ev: null }; s.j = makeBoard(s); return s; },
  toMove: s => s.res ? 0 : s.t,
  result: s => s.res,
  apply(s, mv) {
    if (s.res || mv.p !== s.t || !mv.roll) return false;
    const p = s.t, d = 1 + Math.floor(rnd(s) * 6), from = s.pos[p]; s.d = d; s.n++;
    let land = from + d, bounce = 0; if (land > 100) { bounce = land - 100; land = 100 - bounce; }
    const to = s.j[land] ?? land; s.pos[p] = to;
    s.ev = { p, from, d, land, to, bounce };
    if (to === 100) s.res = { w: p }; else if (d !== 6) s.t = 1 - p;
    return true;
  },
  ai() { return { roll: 1 }; },
};
// ---------- view ----------
let guess = 0, lucky = 0, calls = 0, pendCall = 0, lay = null, disp = [0, 0], queue = [[], []], roll = 0, rollFace = 1, toast = null, trail = [];
function layout(G) {
  const top = G.top + 92, avail = Math.min(G.W - 16, G.H - top - 118);
  const cell = Math.floor(Math.min(62, avail / 10)), w = cell * 10;
  return (lay = { cell, x0: Math.round((G.W - w) / 2), y0: top, w });
}
function sqXY(n) {
  const L = lay; if (n <= 0) return [L.x0 - L.cell * 0.15, L.y0 + L.w - L.cell * 0.5];
  const r = rowOf(n), i = (n - 1) % 10, c = r % 2 ? 9 - i : i;
  return [L.x0 + (c + 0.5) * L.cell, L.y0 + (9 - r + 0.5) * L.cell];
}
function curveOf(a, b) { const [x1, y1] = sqXY(a), [x2, y2] = sqXY(b), dx = x2 - x1, dy = y2 - y1, len = Math.hypot(dx, dy), nx = -dy / len, ny = dx / len, bend = len * 0.18 * ((a % 2) ? 1 : -1); return [x1, y1, x1 + dx * 0.33 + nx * bend, y1 + dy * 0.33 + ny * bend, x1 + dx * 0.66 - nx * bend, y1 + dy * 0.66 - ny * bend, x2, y2]; }
const bz = (c, t) => { const u = 1 - t; return [u * u * u * c[0] + 3 * u * u * t * c[2] + 3 * u * t * t * c[4] + t * t * t * c[6], u * u * u * c[1] + 3 * u * u * t * c[3] + 3 * u * t * t * c[5] + t * t * t * c[7]]; };
const animating = () => roll > 0 || queue[0].length > 0 || queue[1].length > 0;
const dieBox = () => { const L = lay, s = Math.min(64, L.cell * 1.2); return { x: G_.W / 2 - s / 2, y: L.y0 + L.w + 14, s }; };
function act() { if (!K.myTurn() || animating()) return; K.play({ roll: 1 }); }
function pawn(ctx, x, y, s, col, hop) {
  ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.beginPath(); ctx.ellipse(x, y + s * 0.32, s * 0.34, s * 0.12, 0, 0, 6.28); ctx.fill();
  y -= hop;
  block(ctx, x - s * 0.3, y - s * 0.05, s * 0.6, s * 0.4, shade(col, 0.85), s * 0.1);
  block(ctx, x - s * 0.24, y - s * 0.5, s * 0.48, s * 0.48, col, s * 0.12);
  ctx.fillStyle = '#10142a'; ctx.fillRect(x - s * 0.13, y - s * 0.33, s * 0.07, s * 0.1); ctx.fillRect(x + s * 0.06, y - s * 0.33, s * 0.07, s * 0.1);
  ctx.fillStyle = '#fff'; ctx.fillRect(x - s * 0.12, y - s * 0.33, s * 0.03, s * 0.03); ctx.fillRect(x + s * 0.07, y - s * 0.33, s * 0.03, s * 0.03);
  ctx.fillStyle = '#5b3a1e'; rr(ctx, x - s * 0.28, y - s * 0.6, s * 0.56, s * 0.12, 3); ctx.fill(); ctx.fillRect(x - s * 0.18, y - s * 0.72, s * 0.36, s * 0.14);
}
function die(ctx, x, y, s, v, col, spin) {
  ctx.save(); ctx.translate(x + s / 2, y + s / 2); ctx.rotate(spin); ctx.translate(-s / 2, -s / 2);
  ctx.fillStyle = 'rgba(0,0,0,.35)'; rr(ctx, 3, 6, s, s, s * 0.2); ctx.fill(); block(ctx, 0, 0, s, s, '#f6f7ff', s * 0.2);
  ctx.fillStyle = col; const P = { 1: [[1, 1]], 2: [[0, 0], [2, 2]], 3: [[0, 0], [1, 1], [2, 2]], 4: [[0, 0], [2, 0], [0, 2], [2, 2]], 5: [[0, 0], [2, 0], [1, 1], [0, 2], [2, 2]], 6: [[0, 0], [0, 1], [0, 2], [2, 0], [2, 1], [2, 2]] }[v] || [];
  for (const [a, b] of P) { ctx.beginPath(); ctx.arc(s * (0.27 + a * 0.23), s * (0.25 + b * 0.22), s * 0.085, 0, 6.28); ctx.fill(); }
  ctx.restore();
}
function drawVine(ctx, a, b, cell, t) {
  const c = curveOf(a, b);
  ctx.lineCap = 'round'; ctx.strokeStyle = 'rgba(0,0,0,.3)'; ctx.lineWidth = cell * 0.2; ctx.beginPath(); ctx.moveTo(c[0] + 2, c[1] + 4); ctx.bezierCurveTo(c[2] + 2, c[3] + 4, c[4] + 2, c[5] + 4, c[6] + 2, c[7] + 4); ctx.stroke();
  ctx.strokeStyle = '#2f8a3a'; ctx.lineWidth = cell * 0.17; ctx.beginPath(); ctx.moveTo(c[0], c[1]); ctx.bezierCurveTo(c[2], c[3], c[4], c[5], c[6], c[7]); ctx.stroke();
  ctx.strokeStyle = '#5fd06a'; ctx.lineWidth = cell * 0.06; ctx.beginPath(); ctx.moveTo(c[0] - 2, c[1] - 1); ctx.bezierCurveTo(c[2] - 2, c[3] - 1, c[4] - 2, c[5] - 1, c[6] - 2, c[7] - 1); ctx.stroke();
  const n = 9; for (let i = 1; i < n; i++) { const [x, y] = bz(c, i / n), [x2, y2] = bz(c, i / n + 0.01), ang = Math.atan2(y2 - y, x2 - x) + (i % 2 ? 1.1 : -1.1) + Math.sin(t * 2 + i) * 0.15;
    ctx.save(); ctx.translate(x, y); ctx.rotate(ang); ctx.fillStyle = i % 3 ? '#44b84f' : '#7ee07f'; ctx.beginPath(); ctx.ellipse(cell * 0.16, 0, cell * 0.15, cell * 0.07, 0, 0, 6.28); ctx.fill(); ctx.restore(); }
  const [fx, fy] = bz(c, 1); for (let k = 0; k < 5; k++) { const a2 = k * 1.256 + t; ctx.fillStyle = '#ff8fd0'; ctx.beginPath(); ctx.arc(fx + Math.cos(a2) * cell * 0.1, fy - cell * 0.1 + Math.sin(a2) * cell * 0.1, cell * 0.07, 0, 6.28); ctx.fill(); } ctx.fillStyle = '#ffd23f'; ctx.beginPath(); ctx.arc(fx, fy - cell * 0.1, cell * 0.06, 0, 6.28); ctx.fill();
}
function drawSlide(ctx, a, b, cell, k) {
  const c = curveOf(a, b), col = ['#3d7bff', '#ff7a1a', '#21d4c4', '#b05cff'][k % 4];
  ctx.lineCap = 'round'; ctx.strokeStyle = 'rgba(0,0,0,.3)'; ctx.lineWidth = cell * 0.36; ctx.beginPath(); ctx.moveTo(c[0] + 2, c[1] + 5); ctx.bezierCurveTo(c[2] + 2, c[3] + 5, c[4] + 2, c[5] + 5, c[6] + 2, c[7] + 5); ctx.stroke();
  ctx.strokeStyle = shade(col, 0.7); ctx.lineWidth = cell * 0.34; ctx.beginPath(); ctx.moveTo(c[0], c[1]); ctx.bezierCurveTo(c[2], c[3], c[4], c[5], c[6], c[7]); ctx.stroke();
  ctx.strokeStyle = col; ctx.lineWidth = cell * 0.22; ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,.45)'; ctx.lineWidth = cell * 0.05; ctx.setLineDash([cell * 0.18, cell * 0.22]); ctx.stroke(); ctx.setLineDash([]);
  const [sx, sy] = bz(c, 0); block(ctx, sx - cell * 0.22, sy - cell * 0.22, cell * 0.44, cell * 0.34, shade(col, 0.85), cell * 0.1);
  const [ex, ey] = bz(c, 1); ctx.fillStyle = '#7fd4ff'; ctx.globalAlpha = 0.7; ctx.beginPath(); ctx.ellipse(ex, ey + cell * 0.12, cell * 0.26, cell * 0.1, 0, 0, 6.28); ctx.fill(); ctx.globalAlpha = 1;
}
K = duelKit({
  id: 'climbslide', title: 'Climb & Slide', R, botFirst: true, levels: ['Bot'], aiDelay: 650, endDelay: 1600,
  onStart() { guess = 0; lucky = 0; calls = 0; pendCall = 0; disp = [0, 0]; queue = [[], []]; roll = 0; toast = null; window.__dbg = { n: 0 }; },
  onMove() {
    const e = K.s.ev; if (!e) return; roll = 0.5; G_.fx.sfx('tap'); pendCall = e.p === K.me && guess ? guess : 0;
    const q = [];
    for (let i = 1; i <= e.d; i++) { const v = e.from + i; q.push({ sq: v > 100 ? 200 - v : v }); }
    if (e.to !== e.land) q.push({ jump: [e.land, e.to], up: e.to > e.land });
    queue[e.p] = q;
    window.__dbg = { n: K.hist.length, pos: K.s.pos.join(','), d: K.s.d };
  },
  onSync() { disp = K.s.pos.slice(); queue = [[], []]; roll = 0; },
});
const mv = [{ t: 0 }, { t: 0 }];
game2d({
  id: 'climbslide', title: 'Climb & Slide',
  howto: 'Tap the die (or Space) to roll and race to square 100. Land at the foot of a vine to climb it; land at the top of a slide and down you go! A 6 rolls again. You need the exact number to finish — extra steps bounce back.<br><b>Call it!</b> On a keyboard, press 1–6 (or ← →) before you roll to call the number — every correct call earns a lucky star.',
  keys: '[Space] / [Enter] roll · [1-6] or [←] [→] call your number · [0] clear call',
  onKey(G, e) { if (!K.myTurn() || animating()) return; const m = /^Digit([0-6])$/.exec(e.code) || /^Numpad([0-6])$/.exec(e.code); if (m) { guess = +m[1]; if (guess) G.fx.sfx('select'); } },
  init(G) {
    K.init(G);
    G.onTap(() => act());
    G.onPress(k => { if (k === 'act') act(); if ((k === 'left' || k === 'right') && K.myTurn() && !animating()) { guess = k === 'right' ? (guess % 6) + 1 : ((guess + 4) % 6) + 1; G.fx.sfx('select'); } });
  },
  start(G) { K.start(G); },
  update(G, dt) {
    fxUpdate(dt); if (toast) { toast.t -= dt; if (toast.t <= 0) toast = null; }
    if (roll > 0) { roll -= dt; rollFace = roll > 0 ? 1 + Math.floor(Math.random() * 6) : K.s.d;
      if (roll <= 0 && pendCall) { calls++; const d = dieBox(); if (K.s.d === pendCall) { lucky++; G.fx.sfx('power'); G.fx.combo(lucky); G.fx.flash('#ffd23f', 0.25); burst(d.x + d.s / 2, d.y + d.s / 2, '#ffd23f', 22, 200); floatText('Called it! ★' + lucky, d.x + d.s / 2, d.y - 10, '#ffd23f', 22); } else floatText('Called ' + pendCall + '…', d.x + d.s / 2, d.y - 10, '#9fb3ff', 16); pendCall = 0; guess = 0; } }
    else for (let p = 0; p < 2; p++) {
      const q = queue[p]; if (!q.length) { mv[p].t = 0; continue; }
      const h = q[0]; mv[p].t += dt * (h.jump ? 0.9 : 6.5);
      if (mv[p].t >= 1) {
        mv[p].t = 0; q.shift();
        if (h.jump) { G.fx.sfx(h.up ? 'jump' : 'dash'); if (!h.up && p === K.me) G.fx.buzz(50); disp[p] = h.jump[1]; const [x, y] = sqXY(h.jump[1]); burst(x, y, h.up ? '#5fd06a' : '#7fd4ff', 16, 170); floatText(h.up ? 'Climb!' : 'Wheee!', x, y - 26, h.up ? '#7ee07f' : '#7fd4ff'); if (!h.up) FX.shake = 0.12; }
        else { G.fx.sfx('step'); disp[p] = h.sq; if (h.sq === 100) { G.fx.sfx(p === K.me ? 'win' : 'lose'); const [x, y] = sqXY(100); burst(x, y, '#ffd23f', 30, 240); } }
      }
    }
    if (!animating()) K.update(G, dt);
  },
  draw(G, ctx, t) {
    backdrop(G, ctx, t, '#13324d', '#071321', ['#ffd23f', '#ff4f9a', '#5fd06a']);
    btnReset(); if (!K.s) return;
    const L = layout(G), { cell, x0, y0, w } = L;
    ctx.save(); if (FX.shake) ctx.translate((Math.random() - 0.5) * 7, (Math.random() - 0.5) * 7);
    K.bar(ctx, G, G.top + 28, COLS, (c, p, x, y) => pawn(c, x, y + 4, 22, COLS[p], 0));
    ctx.shadowColor = 'rgba(0,0,0,.55)'; ctx.shadowBlur = 22; ctx.fillStyle = '#5b3a1e'; rr(ctx, x0 - 8, y0 - 4, w + 16, w + 16, 14); ctx.fill();
    ctx.fillStyle = '#7a4f28'; rr(ctx, x0 - 8, y0 - 8, w + 16, w + 16, 14); ctx.fill(); ctx.shadowBlur = 0;
    const TILE = ['#ffe9a8', '#bfe7ff', '#d8f5c2', '#ffd1e3', '#e3d6ff'];
    for (let n = 1; n <= 100; n++) {
      const [x, y] = sqXY(n), r = rowOf(n), col = n === 100 ? '#ffd23f' : TILE[(r + (n % 2)) % TILE.length];
      block(ctx, x - cell / 2 + 1.5, y - cell / 2 + 1.5, cell - 3, cell - 3, (n + r) % 2 ? col : shade(col, 0.93), cell * 0.16);
      text(ctx, String(n), x - cell * 0.42, y - cell * 0.3, Math.max(8, cell * 0.22), 'rgba(40,40,70,.6)', 'left', 800);
    }
    { const [x, y] = sqXY(100); star5(ctx, x, y + 2, cell * 0.28, '#fff'); }
    let si = 0; for (const a in K.s.j) { const b = K.s.j[a]; if (b < a) drawSlide(ctx, +a, b, cell, si++); }
    for (const a in K.s.j) { const b = K.s.j[a]; if (b > a) drawVine(ctx, +a, b, cell, t); }
    if (K.myTurn() && !animating()) { const [x, y] = sqXY(disp[K.me]); const gl = ctx.createRadialGradient(x, y, 2, x, y, cell * 0.9); gl.addColorStop(0, `rgba(255,255,255,${0.35 + 0.2 * Math.sin(t * 5)})`); gl.addColorStop(1, 'rgba(255,255,255,0)'); ctx.fillStyle = gl; ctx.fillRect(x - cell, y - cell, cell * 2, cell * 2);
      if (guess) { const tg = Math.min(100, disp[K.me] + guess), [gx, gy] = sqXY(tg > 100 ? 200 - tg : tg); ctx.strokeStyle = '#ffd23f'; ctx.lineWidth = 2; ctx.setLineDash([4, 4]); ctx.lineDashOffset = -t * 20; ctx.strokeRect(gx - cell / 2 + 3, gy - cell / 2 + 3, cell - 6, cell - 6); ctx.setLineDash([]); } }
    // pawns
    for (let p = 0; p < 2; p++) {
      const q = queue[p], h = q[0], tt = mv[p].t; let x, y, hop = 0;
      if (h && roll <= 0) { if (h.jump) [x, y] = bz(curveOf(h.jump[0], h.jump[1]), h.up ? tt : tt * tt); else { const [ax, ay] = sqXY(disp[p]), [bx, by] = sqXY(h.sq); x = ax + (bx - ax) * tt; y = ay + (by - ay) * tt; hop = Math.sin(tt * Math.PI) * cell * 0.35; } }
      else [x, y] = sqXY(disp[p]);
      const off = disp[0] === disp[1] && !queue[0].length && !queue[1].length ? (p ? 1 : -1) * cell * 0.18 : 0;
      pawn(ctx, x + off, y + cell * 0.12, cell * 0.78, COLS[p], hop);
    }
    const d = dieBox(), myRoll = K.myTurn() && !animating();
    if (myRoll) { ctx.strokeStyle = COLS[K.me]; ctx.lineWidth = 3; ctx.globalAlpha = 0.5 + 0.5 * Math.sin(t * 6); rr(ctx, d.x - 6, d.y - 6, d.s + 12, d.s + 12, 14); ctx.stroke(); ctx.globalAlpha = 1; }
    die(ctx, d.x, d.y, d.s, roll > 0 ? rollFace : (K.s.d || 6), shade(COLS[K.s.ev ? K.s.ev.p : 0], 0.8), roll > 0 ? Math.sin(roll * 30) * 0.3 : 0);
    if (!('ontouchstart' in window) && K.s && !K.s.res) { const cy = d.y + d.s / 2, gx = d.x + d.s + 18; for (let i = 1; i <= 6; i++) { const on = guess === i, x = gx + (i - 1) * 22; ctx.globalAlpha = myRoll ? 1 : 0.45; block(ctx, x, cy - 10, 18, 20, on ? '#ffd23f' : 'rgba(255,255,255,.14)', 5); text(ctx, String(i), x + 9, cy, 12, on ? '#1d2340' : '#fff', 'center', 900); } ctx.globalAlpha = 1; text(ctx, 'CALL IT', gx + 66, cy - 18, 10, PAL.muted, 'center', 800); }
    if (lucky || calls) { text(ctx, `★ ${lucky}/${calls} called`, d.x - 14, d.y + d.s / 2, 14, '#ffd23f', 'right', 900); }
    let msg = K.status(); if (myRoll) msg = 'Your turn — tap to roll'; else if (animating()) msg = '';
    text(ctx, msg, G.W / 2, Math.min(G.H - 14, d.y + d.s + 20), 15, myRoll ? COLS[K.me] : PAL.muted, 'center', 900);
    fxDraw(ctx); ctx.restore();
  },
});
function star5(ctx, x, y, r, col) { ctx.fillStyle = col; ctx.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, q = i % 2 ? r * 0.45 : r; ctx.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); } ctx.closePath(); ctx.fill(); }
