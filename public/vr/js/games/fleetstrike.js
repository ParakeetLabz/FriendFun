// Fleet Strike — hide your fleet, then take turns firing at the enemy grid. Sink every ship to win.
// Real player online or the Bot (3 levels: random, hunt-and-target, probability map).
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

const N = 10, SHIPS = [5, 4, 3, 3, 2], NAMES = ['Titan', 'Cruiser', 'Raider', 'Scout', 'Skiff'];
const cellsOf = sh => { const o = []; for (let k = 0; k < sh.len; k++) o.push((sh.y + (sh.d ? k : 0)) * N + sh.x + (sh.d ? 0 : k)); return o; };
function validFleet(f) {
  if (!Array.isArray(f) || f.length !== SHIPS.length) return false; const used = new Set();
  for (let i = 0; i < f.length; i++) { const s = f[i]; if (!s || s.len !== SHIPS[i] || !(s.d === 0 || s.d === 1)) return false; if (s.x < 0 || s.y < 0 || (s.d ? s.y + s.len > N || s.x >= N : s.x + s.len > N || s.y >= N)) return false;
    for (const c of cellsOf(s)) { if (used.has(c)) return false; used.add(c); } }
  return true;
}
function randomFleet(rnd = Math.random) {
  for (;;) { const f = []; const used = new Set(); let ok = true;
    for (const len of SHIPS) { let placed = false; for (let tries = 0; tries < 200 && !placed; tries++) { const d = rnd() < 0.5 ? 0 : 1, x = Math.floor(rnd() * (d ? N : N - len + 1)), y = Math.floor(rnd() * (d ? N - len + 1 : N)), s = { x, y, len, d }; const cs = cellsOf(s); if (cs.some(c => used.has(c))) continue; cs.forEach(c => used.add(c)); f.push(s); placed = true; } if (!placed) { ok = false; break; } }
    if (ok) return f; }
}
const shipAt = (f, c) => f.findIndex(s => cellsOf(s).includes(c));
const sunkList = (s, p) => s.fleet[1 - p] ? s.fleet[1 - p].map(sh => cellsOf(sh).every(c => s.shots[p][c] === 2)) : []; // ships of p's enemy sunk by p
const R = {
  init() { return { phase: 0, fleet: [null, null], shots: [Array(100).fill(0), Array(100).fill(0)], t: 0, res: null, last: null }; },
  toMove: s => s.res ? 0 : s.phase === 0 ? -1 : s.t,
  result: s => s.res,
  botPending: (s, p) => s.phase === 0 && !s.fleet[p],
  apply(s, mv) {
    if (s.res) return false; const p = mv.p;
    if (mv.resign) { s.res = { w: 1 - p }; return true; }
    if (s.phase === 0) {
      if (!mv.fleet || s.fleet[p] || !validFleet(mv.fleet)) return false;
      s.fleet[p] = mv.fleet.map(({ x, y, len, d }) => ({ x, y, len, d })); if (s.fleet[0] && s.fleet[1]) s.phase = 1; s.last = null; return true;
    }
    if (p !== s.t || !(mv.i >= 0 && mv.i < 100) || s.shots[p][mv.i]) return false;
    const si = shipAt(s.fleet[1 - p], mv.i), hit = si >= 0; s.shots[p][mv.i] = hit ? 2 : 1;
    const sunk = hit && cellsOf(s.fleet[1 - p][si]).every(c => s.shots[p][c] === 2);
    s.last = { p, i: mv.i, hit, sunk: sunk ? si : -1 };
    if (sunkList(s, p).every(Boolean)) s.res = { w: p };
    s.t = 1 - s.t; return true;
  },
  ai(s, level, p) {
    if (s.phase === 0) return { fleet: randomFleet() };
    return { i: aim(s, p, level) };
  },
};
// ---- Bot targeting ----
function aim(s, p, level) {
  const sh = s.shots[p], open = []; for (let i = 0; i < 100; i++) if (!sh[i]) open.push(i);
  const sunkCells = new Set(); const sl = sunkList(s, p); s.fleet[1 - p].forEach((f, k) => { if (sl[k]) cellsOf(f).forEach(c => sunkCells.add(c)); });
  const live = []; for (let i = 0; i < 100; i++) if (sh[i] === 2 && !sunkCells.has(i)) live.push(i);
  if (level === 0) { if (live.length && Math.random() < 0.5) { const nb = nbrs(live[Math.floor(Math.random() * live.length)]).filter(c => !sh[c]); if (nb.length) return nb[Math.floor(Math.random() * nb.length)]; } return open[Math.floor(Math.random() * open.length)]; }
  if (level === 1) {
    if (live.length) { for (const h of shuffle(live.slice())) { const nb = shuffle(nbrs(h).filter(c => !sh[c])); if (nb.length) return nb[0]; } }
    const par = open.filter(i => ((i % N) + ((i / N) | 0)) % 2 === 0); return (par.length ? par : open)[Math.floor(Math.random() * (par.length || open.length))];
  }
  // hard: probability density of remaining ships
  const remaining = SHIPS.filter((_, k) => !sl[k]), dens = Array(100).fill(0);
  for (const len of remaining) for (let d = 0; d < 2; d++) for (let y = 0; y < (d ? N - len + 1 : N); y++) for (let x = 0; x < (d ? N : N - len + 1); x++) {
    const cs = cellsOf({ x, y, len, d }); if (cs.some(c => sh[c] === 1 || sunkCells.has(c))) continue;
    const hits = cs.filter(c => sh[c] === 2).length, w = hits ? 1 + hits * 40 : 1; for (const c of cs) if (!sh[c]) dens[c] += w;
  }
  let best = open[0], bv = -1; for (const i of open) { const v = dens[i] + Math.random() * 0.5; if (v > bv) { bv = v; best = i; } }
  return best;
}
const nbrs = i => { const x = i % N, y = (i / N) | 0, o = []; if (x > 0) o.push(i - 1); if (x < N - 1) o.push(i + 1); if (y > 0) o.push(i - N); if (y < N - 1) o.push(i + N); return o; };
// ---- drawing ----
function ocean(ctx, x, y, S, t, tint = '#1b5fa8') {
  const g = ctx.createLinearGradient(x, y, x, y + S); g.addColorStop(0, shade(tint, 1.2)); g.addColorStop(1, shade(tint, 0.7)); ctx.fillStyle = g; rr(ctx, x, y, S, S, 10); ctx.fill();
  ctx.save(); rr(ctx, x, y, S, S, 10); ctx.clip(); ctx.strokeStyle = 'rgba(255,255,255,.09)'; ctx.lineWidth = 2;
  for (let k = 0; k < 9; k++) { ctx.beginPath(); for (let i = 0; i <= 20; i++) { const px = x + i * S / 20, py = y + (k + 0.5) * S / 9 + Math.sin(i * 0.9 + t * 1.6 + k) * 3; i ? ctx.lineTo(px, py) : ctx.moveTo(px, py); } ctx.stroke(); }
  ctx.restore();
  const c = S / N; ctx.strokeStyle = 'rgba(255,255,255,.14)'; ctx.lineWidth = 1; ctx.beginPath(); for (let k = 1; k < N; k++) { ctx.moveTo(x + k * c, y); ctx.lineTo(x + k * c, y + S); ctx.moveTo(x, y + k * c); ctx.lineTo(x + S, y + k * c); } ctx.stroke();
}
function ship(ctx, x, y, c, sh, alpha = 1, col = '#8b97b8', sunk = false) {
  ctx.globalAlpha = alpha; const w = sh.d ? c : c * sh.len, h = sh.d ? c * sh.len : c, px = x + sh.x * c, py = y + sh.y * c, m = c * 0.12;
  const hull = sunk ? '#4a4f63' : col;
  ctx.fillStyle = 'rgba(0,0,0,.3)'; rr(ctx, px + m + 2, py + m + 3, w - m * 2, h - m * 2, c * 0.4); ctx.fill();
  block(ctx, px + m, py + m, w - m * 2, h - m * 2, hull, c * 0.38);
  // deck details
  ctx.fillStyle = shade(hull, 0.75);
  for (let k = 0; k < sh.len; k++) { const cx = px + (sh.d ? c / 2 : (k + 0.5) * c), cy = py + (sh.d ? (k + 0.5) * c : c / 2);
    if (k === 0 || k === sh.len - 1) continue;
    if (k % 2) block(ctx, cx - c * 0.2, cy - c * 0.2, c * 0.4, c * 0.4, shade(hull, 1.18), c * 0.1); else { ctx.beginPath(); ctx.arc(cx, cy, c * 0.15, 0, 6.2832); ctx.fill(); }
  }
  const bx = sh.d ? px + c / 2 : px + w - c * 0.4, by = sh.d ? py + h - c * 0.4 : py + c / 2; ctx.fillStyle = sunk ? '#333' : '#ffd23f'; ctx.beginPath(); ctx.arc(bx, by, c * 0.08, 0, 6.2832); ctx.fill();
  ctx.globalAlpha = 1;
}
function marks(ctx, x, y, c, shots, t, big) {
  for (let i = 0; i < 100; i++) { const v = shots[i]; if (!v) continue; const cx = x + (i % N + 0.5) * c, cy = y + (((i / N) | 0) + 0.5) * c;
    if (v === 1) { ctx.strokeStyle = 'rgba(255,255,255,.7)'; ctx.lineWidth = Math.max(1.2, c * 0.08); ctx.beginPath(); ctx.arc(cx, cy, c * 0.18, 0, 6.2832); ctx.stroke(); ctx.fillStyle = 'rgba(255,255,255,.5)'; ctx.beginPath(); ctx.arc(cx, cy, c * 0.07, 0, 6.2832); ctx.fill(); }
    else { block(ctx, cx - c * 0.3, cy - c * 0.3, c * 0.6, c * 0.6, '#e8344e', c * 0.15); const f = Math.sin(t * 9 + i) * 0.5 + 0.5; ctx.fillStyle = `rgba(255,${170 + f * 60 | 0},40,.95)`; ctx.beginPath(); ctx.moveTo(cx - c * 0.15, cy - c * 0.05); ctx.quadraticCurveTo(cx, cy - c * (0.45 + f * 0.12), cx + c * 0.15, cy - c * 0.05); ctx.closePath(); ctx.fill(); }
  }
}
let GG = null, selS = 0, hitRun = 0, L = null, myFleet = null, dragS = null, confirmR = 0, banner = null, bannerT = 0, cursor = 44, aimFx = null;
function lay(G) {
  const top = G.top + 84, wide = G.W > G.H * 1.1;
  if (wide) { const S = Math.min((G.W - 70) / 2, G.H - top - 70, 440); return (L = { wide, S, c: S / N, ex: G.W / 2 + 12, ey: top + 22, ms: S, mx: G.W / 2 - 12 - S, my: top + 22 }); }
  const S = Math.min(G.W - 28, (G.H - top - 90) * 0.66, 440), ms = Math.min(S * 0.5, G.H - top - S - 110);
  return (L = { wide, S, c: S / N, ex: (G.W - S) / 2, ey: top + 22, ms, mx: (G.W - S) / 2, my: top + 22 + S + 34 });
}
const placeLay = G => { const top = G.top + 84, S = Math.min(G.W - 28, G.H - top - 150, 460); return { S, c: S / N, x: (G.W - S) / 2, y: top + 30 }; };
const myPlaced = () => K.s && K.s.fleet[K.me];
function flash(s, c = '#ffd23f') { banner = { s, c }; bannerT = 1.6; }
const K = duelKit({
  id: 'fleetstrike', title: 'Fleet Strike', R, aiDelay: 650, endDelay: 2000,
  onStart() { myFleet = randomFleet(); dragS = null; confirmR = 0; banner = null; cursor = 44; selS = 0; hitRun = 0; },
  onMove(mv) {
    const s = K.s; if (mv.resign) return;
    if (mv.fleet) { if (GG) GG.fx.sfx(mv.p === K.me ? 'select' : 'tap'); if (mv.p !== K.me) flash(K.mode === 'bot' ? 'Bot fleet ready' : K.opp + ' is ready', '#21d4c4'); if (s.phase === 1) flash('Battle stations!', '#ffd23f'); }
    else if (s.last && L) {
      const mine = s.last.p === K.me, bx = mine ? L.ex : L.mx, by = mine ? L.ey : L.my, c = mine ? L.c : L.ms / N, i = s.last.i, cx = bx + (i % N + 0.5) * c, cy = by + (((i / N) | 0) + 0.5) * c;
      if (s.last.hit) { burst(cx, cy, '#ff7a1a', 20, 200); burst(cx, cy, '#ffd23f', 10, 120); FX.shake = 0.15; } else burst(cx, cy, '#cfe8ff', 10, 90);
      if (GG) { if (mine) { hitRun = s.last.hit ? hitRun + 1 : 0; if (hitRun >= 2) { GG.fx.combo(hitRun); floatText('STREAK ×' + hitRun, cx, cy - 26, '#ffd23f', 18); } } if (s.last.sunk >= 0) { GG.fx.sfx(mine ? 'power' : 'lose'); GG.fx.shake(0.35); GG.fx.flash(mine ? '#3fd65a' : '#ff4f6a', 0.25); GG.fx.buzz(80); } else if (s.last.hit) { GG.fx.sfx(mine ? 'boom' : 'hurt'); GG.fx.buzz(40); if (!mine) GG.fx.shake(0.2); } else GG.fx.sfx('step'); }
      if (s.last.sunk >= 0) flash((mine ? 'You sank the ' : 'They sank your ') + NAMES[s.last.sunk] + '!', mine ? '#3fd65a' : '#ff4f6a');
      else flash(s.last.hit ? (mine ? 'Hit!' : 'You were hit!') : 'Miss', s.last.hit ? '#ff7a1a' : '#cfe8ff');
    }
    window.__dbg = { n: K.hist.length, ph: s.phase, sh: s.shots.map(a => a.join('')).join('|'), t: s.t };
  },
  onSync() { },
});
function placeHit(G, x, y) { const P = placeLay(G), cx = Math.floor((x - P.x) / P.c), cy = Math.floor((y - P.y) / P.c); return { P, cx, cy, in: cx >= 0 && cx < N && cy >= 0 && cy < N }; }
function tryShip(k, ns) { const f = myFleet.slice(); f[k] = ns; if (validFleet(f)) { myFleet = f; return true; } return false; }
game2d({
  id: 'fleetstrike', title: 'Fleet Strike',
  keys: 'Placing: [Tab] / [Q] pick ship · [Arrows] move · [E] turn · [H] shuffle · [Enter] ready — Battle: [Arrows] aim · [Space] fire', howto: 'Hide your 5 ships (drag to move, tap to turn). Then take turns firing at the enemy grid. Sink the whole enemy fleet to win! Glowing rings mark smart follow-up shots next to your un-sunk hits.',
  onKey(G, e) { if (!K.s || K.s.phase !== 0 || myPlaced()) return; if (e.code === 'Tab') { e.preventDefault(); selS = (selS + (e.shiftKey ? SHIPS.length - 1 : 1)) % SHIPS.length; G.fx.sfx('tap'); } if (e.code === 'KeyH') { myFleet = randomFleet(); G.fx.sfx('dash'); } },
  init(G) {
    K.init(G); GG = G;
    G.onDown((x, y) => {
      const id = btnHit(x, y);
      if (id === 'shuffle') { myFleet = randomFleet(); return; }
      if (id === 'ready') { K.play({ fleet: myFleet }); return; }
      if (id === 'resign') { if (confirmR > 0) { K.play({ resign: 1 }); confirmR = 0; } else confirmR = 3; return; }
      if (!K.s) return;
      if (K.s.phase === 0 && !myPlaced()) { const h = placeHit(G, x, y); if (!h.in) return; const k = shipAt(myFleet, h.cy * N + h.cx); if (k >= 0) dragS = { k, sx: x, sy: y, ox: myFleet[k].x, oy: myFleet[k].y, moved: false, P: h.P }; return; }
      if (K.s.phase === 1 && L) { const cx = Math.floor((x - L.ex) / L.c), cy = Math.floor((y - L.ey) / L.c); if (cx >= 0 && cx < N && cy >= 0 && cy < N) fire(cy * N + cx); }
    });
    G.onMove((x, y, down) => { if (!dragS || !down) return; const dx = Math.round((x - dragS.sx) / dragS.P.c), dy = Math.round((y - dragS.sy) / dragS.P.c); if (Math.hypot(x - dragS.sx, y - dragS.sy) > 8) dragS.moved = true; const sh = myFleet[dragS.k]; if (sh.x !== dragS.ox + dx || sh.y !== dragS.oy + dy) tryShip(dragS.k, { ...sh, x: dragS.ox + dx, y: dragS.oy + dy }); });
    G.onUp(() => { if (!dragS) return; const d = dragS; dragS = null; if (!d.moved) { const sh = myFleet[d.k]; if (!tryShip(d.k, { ...sh, d: 1 - sh.d })) { for (const [ox, oy] of [[0, -1], [-1, 0], [0, -2], [-2, 0], [-1, -1], [0, -3], [-3, 0], [0, -4], [-4, 0]]) if (tryShip(d.k, { ...sh, d: 1 - sh.d, x: sh.x + ox, y: sh.y + oy })) break; } } });
    G.onPress(k => { if (!K.s) return; if (K.s.phase === 0) { if (myPlaced()) return; if (k === 'act') { K.play({ fleet: myFleet }); return; } if (k === 'alt') { selS = (selS + 1) % SHIPS.length; G.fx.sfx('tap'); return; } if (k === 'dash') { myFleet = randomFleet(); G.fx.sfx('dash'); return; }
        const sh = myFleet[selS]; if (k === 'use') { if (!tryShip(selS, { ...sh, d: 1 - sh.d })) { for (const [ox, oy] of [[0, -1], [-1, 0], [0, -2], [-2, 0], [-1, -1], [0, -3], [-3, 0], [0, -4], [-4, 0]]) if (tryShip(selS, { ...sh, d: 1 - sh.d, x: sh.x + ox, y: sh.y + oy })) break; } G.fx.sfx('select'); return; }
        const dx = k === 'left' ? -1 : k === 'right' ? 1 : 0, dy = k === 'up' ? -1 : k === 'down' ? 1 : 0; if (dx || dy) { if (tryShip(selS, { ...sh, x: sh.x + dx, y: sh.y + dy })) G.fx.sfx('step'); else { for (let j = 2; j < N; j++) if (tryShip(selS, { ...sh, x: sh.x + dx * j, y: sh.y + dy * j })) { G.fx.sfx('step'); break; } } } return; }
      let x = cursor % N, y = (cursor / N) | 0; if (k === 'left') x--; if (k === 'right') x++; if (k === 'up') y--; if (k === 'down') y++; cursor = Math.max(0, Math.min(N - 1, y)) * N + Math.max(0, Math.min(N - 1, x)); if (k === 'act') fire(cursor); });
  },
  start(G) { K.start(G); },
  update(G, dt) { K.update(G, dt); fxUpdate(dt); confirmR = Math.max(0, confirmR - dt); bannerT = Math.max(0, bannerT - dt); },
  draw(G, ctx, t) {
    backdrop(G, ctx, t, '#0b2440', '#040a14', ['#21d4c4', '#3d7bff', '#cfe8ff']);
    btnReset(); if (!K.s) return; const s = K.s;
    K.bar(ctx, G, G.top + 36, ['#21d4c4', '#ff7a1a'], (c, p, x, y) => block(c, x - 9, y - 6, 18, 12, p === K.me ? '#8b97b8' : '#b0623c', 4));
    if (s.phase === 0) {
      const P = placeLay(G); frame(ctx, P.x - 8, P.y - 8, P.S + 16, P.S + 16, '#2a3566'); ocean(ctx, P.x, P.y, P.S, t);
      const f = myPlaced() || myFleet;
      f.forEach((sh, k) => ship(ctx, P.x, P.y, P.c, sh, dragS && dragS.k === k ? 0.8 : 1, '#8b97b8'));
      if (!myPlaced() && !('ontouchstart' in window)) { const sh = myFleet[selS], w = sh.d ? P.c : P.c * sh.len, h = sh.d ? P.c * sh.len : P.c; ctx.strokeStyle = '#ffd23f'; ctx.lineWidth = 2.5; ctx.shadowColor = '#ffd23f'; ctx.shadowBlur = 8 + Math.sin(t * 5) * 4; rr(ctx, P.x + sh.x * P.c + 1, P.y + sh.y * P.c + 1, w - 2, h - 2, P.c * 0.35); ctx.stroke(); ctx.shadowBlur = 0; }
      if (!(bannerT > 0 && banner)) text(ctx, myPlaced() ? 'Fleet hidden. ' + (K.mode === 'bot' ? 'Bot is placing…' : 'Waiting for ' + K.opp + '…') : 'Place your fleet — drag to move, tap to turn', G.W / 2, P.y - 18, 14, myPlaced() ? PAL.muted : '#21d4c4', 'center', 800);
      if (!myPlaced()) { const bw = Math.min(160, (P.S - 12) / 2); button(ctx, 'shuffle', G.W / 2 - bw - 6, P.y + P.S + 18, bw, 44, 'Shuffle', '#3a4270'); button(ctx, 'ready', G.W / 2 + 6, P.y + P.S + 18, bw, 44, 'Ready!', '#3fd65a'); }
    } else {
      lay(G); const { S, c, ex, ey, ms, mx, my } = L;
      ctx.save(); if (FX.shake) ctx.translate((Math.random() - 0.5) * 8 * FX.shake / 0.15, (Math.random() - 0.5) * 8 * FX.shake / 0.15);
      // enemy waters (where you fire)
      frame(ctx, ex - 8, ey - 8, S + 16, S + 16, K.myTurn() ? '#2f7d6e' : '#2a3566'); ocean(ctx, ex, ey, S, t, '#1d4f8a');
      const sl = sunkList(s, K.me); s.fleet[1 - K.me].forEach((sh, k) => { if (sl[k] || s.res) ship(ctx, ex, ey, c, sh, sl[k] ? 0.9 : 0.55, '#b0623c', sl[k]); });
      marks(ctx, ex, ey, c, s.shots[K.me], t);
      if (K.myTurn() && !s.res) { const sh = s.shots[K.me], sunkC = new Set(); s.fleet[1 - K.me].forEach((f, k) => { if (sl[k]) cellsOf(f).forEach(q => sunkC.add(q)); }); const sug = new Set(); sh.forEach((v, i) => { if (v > 1 && !sunkC.has(i)) { const x = i % N, y = (i / N) | 0; [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(([a, b]) => { const nx = x + a, ny = y + b; if (nx >= 0 && ny >= 0 && nx < N && ny < N && !sh[ny * N + nx]) sug.add(ny * N + nx); }); } }); ctx.strokeStyle = `rgba(33,212,196,${0.45 + Math.sin(t * 4) * 0.25})`; ctx.lineWidth = 2; sug.forEach(i => { ctx.beginPath(); ctx.arc(ex + (i % N + 0.5) * c, ey + (((i / N) | 0) + 0.5) * c, c * 0.22, 0, 6.2832); ctx.stroke(); }); }
      if (K.myTurn()) { const hx = G.pointer && G.pointer.x, hy = G.pointer && G.pointer.y; let hc = cursor; if (hx > ex && hx < ex + S && hy > ey && hy < ey + S) hc = Math.floor((hy - ey) / c) * N + Math.floor((hx - ex) / c);
        if (!('ontouchstart' in window) || hc !== cursor) { const cx = ex + (hc % N + 0.5) * c, cy = ey + (((hc / N) | 0) + 0.5) * c; ctx.strokeStyle = '#ffd23f'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(cx, cy, c * 0.36, 0, 6.2832); ctx.moveTo(cx - c * 0.5, cy); ctx.lineTo(cx + c * 0.5, cy); ctx.moveTo(cx, cy - c * 0.5); ctx.lineTo(cx, cy + c * 0.5); ctx.stroke(); } }
      text(ctx, (K.mode === 'bot' ? 'Bot' : 'Enemy') + ' waters', ex + 4, ey - 15, 13, '#cfe8ff', 'left', 800);
      text(ctx, `Sunk ${sl.filter(Boolean).length}/5`, ex + S - 4, ey - 15, 13, '#3fd65a', 'right', 800);
      // my waters
      const mc = ms / N; frame(ctx, mx - 6, my - 6, ms + 12, ms + 12, '#2a3566'); ocean(ctx, mx, my, ms, t, '#16467c');
      s.fleet[K.me].forEach((sh, k) => ship(ctx, mx, my, mc, sh, 1, '#8b97b8', sunkList(s, 1 - K.me)[k]));
      marks(ctx, mx, my, mc, s.shots[1 - K.me], t);
      text(ctx, 'Your fleet', mx + 4, my - 15, 13, '#cfe8ff', 'left', 800);
      const sx = L.wide ? ex : mx + ms + 16, sy = L.wide ? ey + S + 30 : my + 12;
      text(ctx, K.status(), sx, sy, 16, K.myTurn() ? '#21d4c4' : PAL.muted, 'left', 900);
      if (!L.wide) SHIPS.forEach((len, k) => { const sunk = sunkList(s, K.me)[k]; text(ctx, (sunk ? '✕ ' : '• ') + NAMES[k] + ' ' + len, sx, sy + 26 + k * 18, 12, sunk ? '#3fd65a' : PAL.muted, 'left', 700); });
      if (!s.res) button(ctx, 'resign', L.wide ? ex + S - 90 : sx, L.wide ? ey + S + 16 : my + ms - 30, 90, 30, confirmR ? 'Sure?' : 'Resign', confirmR ? '#e8344e' : '#3a4270', K.myTurn(), 13);
      fxDraw(ctx); ctx.restore();
    }
    if (bannerT > 0 && banner) { ctx.globalAlpha = Math.min(1, bannerT * 2); const place = s.phase === 0, w = Math.min(G.W - 40, place ? 300 : 360), bh = place ? 24 : 56, by = place ? placeLay(G).y - 19 : G.H * 0.42; ctx.fillStyle = 'rgba(10,14,30,.9)'; rr(ctx, (G.W - w) / 2, by - bh / 2, w, bh, 14); ctx.fill(); ctx.strokeStyle = banner.c; ctx.lineWidth = 2; rr(ctx, (G.W - w) / 2, by - bh / 2, w, bh, 14); ctx.stroke(); text(ctx, banner.s, G.W / 2, by, place ? 14 : 22, banner.c, 'center', 900); ctx.globalAlpha = 1; }
  },
});
function fire(i) { if (!K.myTurn() || K.s.phase !== 1 || K.s.shots[K.me][i]) return; cursor = i; K.play({ i }); }
