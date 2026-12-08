// Jump Kings — checkers/draughts: diagonal moves, forced captures, multi-jumps, crowned kings.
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

// board: 64 cells, 0 empty, 1/2 = men of player 0/1, 3/4 = kings of player 0/1
const own = (v, p) => v && ((v - 1) & 1) === p, isK = v => v > 2;
const DIRS = [[-1, -1], [-1, 1], [1, -1], [1, 1]];
function initBoard() { const b = Array(64).fill(0); for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) if ((r + c) % 2) { if (r < 3) b[r * 8 + c] = 2; if (r > 4) b[r * 8 + c] = 1; } return b; }
function jumpsFrom(b, f, p, king, path, caps, out) {
  const r = f >> 3, c = f & 7; let any = false;
  for (const [dr, dc] of DIRS) {
    if (!king && dr !== (p === 0 ? -1 : 1)) continue;
    const mr = r + dr, mc = c + dc, tr = r + 2 * dr, tc = c + 2 * dc;
    if (tr < 0 || tr > 7 || tc < 0 || tc > 7) continue;
    const m = mr * 8 + mc, t = tr * 8 + tc;
    if (!own(b[m], 1 - p) || b[t] || caps.includes(m)) continue;
    any = true;
    const crowned = !king && (tr === (p === 0 ? 0 : 7));
    const v0 = b[f]; b[f] = 0; b[t] = v0;
    if (crowned) out.push({ path: [...path, t], caps: [...caps, m] });
    else jumpsFrom(b, t, p, king, [...path, t], [...caps, m], out);
    b[t] = 0; b[f] = v0;
  }
  if (!any && caps.length) out.push({ path, caps });
}
function genMoves(b, p) {
  const jumps = [], steps = [];
  for (let f = 0; f < 64; f++) {
    const v = b[f]; if (!own(v, p)) continue; const king = isK(v);
    jumpsFrom(b, f, p, king, [f], [], jumps);
    if (jumps.length) continue;
    const r = f >> 3, c = f & 7;
    for (const [dr, dc] of DIRS) { if (!king && dr !== (p === 0 ? -1 : 1)) continue; const y = r + dr, x = c + dc; if (y < 0 || y > 7 || x < 0 || x > 7) continue; if (!b[y * 8 + x]) steps.push({ path: [f, y * 8 + x], caps: [] }); }
  }
  return jumps.length ? jumps : steps;
}
function doMove(b, m, p) {
  const f = m.path[0], t = m.path[m.path.length - 1]; let v = b[f]; b[f] = 0; for (const c of m.caps) b[c] = 0;
  if (v <= 2 && (t >> 3) === (p === 0 ? 0 : 7)) v += 2; b[t] = v; return v;
}
const same = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);
const R = {
  init() { return { b: initBoard(), t: 0, res: null, quiet: 0, last: null, taken: [0, 0] }; },
  toMove: s => s.res ? 0 : s.t,
  result: s => s.res,
  apply(s, mv) {
    if (s.res || mv.p !== s.t) return false;
    if (mv.resign) { s.res = { w: 1 - s.t }; return true; }
    if (!Array.isArray(mv.path)) return false;
    const m = genMoves(s.b, s.t).find(m => same(m.path, mv.path)); if (!m) return false;
    const wasK = isK(s.b[m.path[0]]), nv = doMove(s.b, m, s.t);
    s.last = { path: m.path, caps: m.caps, crown: !wasK && isK(nv) }; s.taken[s.t] += m.caps.length;
    s.quiet = m.caps.length || !wasK ? 0 : s.quiet + 1;
    s.t = 1 - s.t;
    if (!genMoves(s.b, s.t).length) s.res = { w: 1 - s.t, msg: null };
    else if (s.quiet >= 80) s.res = { w: -1, msg: 'Draw — 40 king moves with no capture' };
    return true;
  },
  ai(s, level, p) { return think(s.b, p, level); },
};
// ---- Bot ----
function evalB(b, p) {
  let sc = 0;
  for (let i = 0; i < 64; i++) {
    const v = b[i]; if (!v) continue; const q = (v - 1) & 1, r = i >> 3, c = i & 7;
    let x = isK(v) ? 175 : 100 + (q === 0 ? 7 - r : r) * 4;
    if (!isK(v) && (q === 0 ? r === 7 : r === 0)) x += 10; // back-row guard
    if (c >= 2 && c <= 5 && r >= 2 && r <= 5) x += 6;
    if (c === 0 || c === 7) x -= 3;
    sc += q === p ? x : -x;
  }
  return sc;
}
let deadline = 0;
function ab(b, p, d, a, be, ply) {
  if (performance.now() > deadline) throw 0;
  const ms = genMoves(b, p); if (!ms.length) return -10000 + ply;
  if (d <= 0 && !ms[0].caps.length) return evalB(b, p);
  if (d < -6) return evalB(b, p);
  ms.sort((x, y) => y.caps.length - x.caps.length);
  let best = -1e9;
  for (const m of ms) { const c = b.slice(); doMove(c, m, p); const v = -ab(c, 1 - p, d - 1, -be, -a, ply + 1); if (v > best) best = v; if (v > a) a = v; if (a >= be) break; }
  return best;
}
function think(b0, p, level) {
  let ms = shuffle(genMoves(b0, p)); if (!ms.length) return null; if (ms.length === 1) return { path: ms[0].path };
  if (level === 0 && Math.random() < 0.35) return { path: ms[0].path };
  const maxD = [2, 5, 9][level]; deadline = performance.now() + [200, 600, 1400][level];
  let best = ms[0];
  for (let d = 1; d <= maxD; d++) {
    try {
      let a = -1e9, bm = null; const sc = [];
      for (const m of ms) { const c = b0.slice(); doMove(c, m, p); const v = -ab(c, 1 - p, d - 1, -1e9, -a, 1); sc.push([v, m]); if (v > a) { a = v; bm = m; } }
      best = bm; ms = sc.sort((x, y) => y[0] - x[0]).map(x => x[1]);
    } catch (e) { break; }
  }
  return { path: best.path };
}
// ---- drawing ----
const COLS = ['#ff4f6a', '#e9ecff'], DK = ['#9e1d33', '#7d86b8'];
function piece(ctx, x, y, r, p, king, lift = 0, alpha = 1) {
  ctx.globalAlpha = alpha;
  ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.beginPath(); ctx.ellipse(x, y + r * 0.35 + lift * 0.3, r * 1.02, r * 0.5, 0, 0, 6.2832); ctx.fill();
  y -= lift;
  const stack = king ? 2 : 1;
  for (let k = 0; k < stack; k++) {
    const yy = y - k * r * 0.34;
    ctx.fillStyle = DK[p]; ctx.beginPath(); ctx.ellipse(x, yy + r * 0.18, r, r * 0.62, 0, 0, 6.2832); ctx.fill();
    ctx.fillRect(x - r, yy, r * 2, r * 0.18);
    const g = ctx.createRadialGradient(x - r * 0.3, yy - r * 0.3, r * 0.1, x, yy, r); g.addColorStop(0, shade(COLS[p], 1.15)); g.addColorStop(1, COLS[p]);
    ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(x, yy, r, r * 0.62, 0, 0, 6.2832); ctx.fill();
    ctx.strokeStyle = DK[p]; ctx.lineWidth = r * 0.08; ctx.beginPath(); ctx.ellipse(x, yy, r * 0.68, r * 0.42, 0, 0, 6.2832); ctx.stroke();
  }
  const ty = y - (stack - 1) * r * 0.34;
  if (king) { // voxel crown
    ctx.fillStyle = '#ffd23f'; const w = r * 0.9, h = r * 0.5, cx = x - w / 2, cy = ty - h * 0.75;
    ctx.beginPath(); ctx.moveTo(cx, cy + h); ctx.lineTo(cx, cy); ctx.lineTo(cx + w * 0.25, cy + h * 0.45); ctx.lineTo(cx + w * 0.5, cy - h * 0.1); ctx.lineTo(cx + w * 0.75, cy + h * 0.45); ctx.lineTo(cx + w, cy); ctx.lineTo(cx + w, cy + h); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#a87b00'; ctx.lineWidth = 1.5; ctx.stroke(); ctx.fillStyle = '#ff4f9a'; ctx.fillRect(x - r * 0.08, cy + h * 0.55, r * 0.16, r * 0.16);
  } else { // little face
    ctx.fillStyle = 'rgba(0,0,0,.45)'; ctx.fillRect(x - r * 0.3, ty - r * 0.12, r * 0.14, r * 0.14); ctx.fillRect(x + r * 0.16, ty - r * 0.12, r * 0.14, r * 0.14);
    ctx.fillRect(x - r * 0.15, ty + r * 0.14, r * 0.3, r * 0.07);
  }
  ctx.globalAlpha = 1;
}
let hintPath = null, hints = 3, confirmR = 0, L = null, sel = -1, partial = null, anim = null, cursor = 40, legal = null, ghost = [];
function lay(G) { const top = G.top + 84, avail = Math.min(G.W - 34, G.H - top - 90), S = Math.floor(Math.max(200, Math.min(avail, 600)) / 8) * 8; return (L = { S, sq: S / 8, x0: Math.round((G.W - S) / 2), y0: top + 8 }); }
const flip = () => K.me === 1;
const sqXY = i => { let r = i >> 3, c = i & 7; if (flip()) { r = 7 - r; c = 7 - c; } return [L.x0 + c * L.sq, L.y0 + r * L.sq]; };
const hitSq = (x, y) => { if (!L) return -1; let c = Math.floor((x - L.x0) / L.sq), r = Math.floor((y - L.y0) / L.sq); if (c < 0 || c > 7 || r < 0 || r > 7) return -1; if (flip()) { r = 7 - r; c = 7 - c; } return r * 8 + c; };
const myMoves = () => { if (!legal) legal = K.s && K.s.t === K.me && !K.s.res ? genMoves(K.s.b, K.me) : []; return legal; };
function candidates() { const pp = partial || (sel >= 0 ? [sel] : null); if (!pp) return []; return myMoves().filter(m => m.path.length > pp.length && same(m.path.slice(0, pp.length), pp)); }
function giveHint(G) { if (!K.myTurn() || hints <= 0 || !K.s) return; if (K.mode !== 'bot') { floatText('Hints are for Bot games', G.W / 2, (L ? L.y0 : 200) + 20, '#9fb3ff', 18); return; } const mv = think(K.s.b.slice(), K.me, 1); if (!mv) return; hintPath = mv.path; hints--; G.fx.sfx('select'); cursor = mv.path[0]; floatText('Hint! (' + hints + ' left)', G.W / 2, (L ? L.y0 : 200) + 20, '#21d4c4', 20); }
function clickSq(sq) {
  if (!K.myTurn() || sq < 0) { sel = -1; partial = null; return; }
  cursor = sq;
  const pp = partial || (sel >= 0 ? [sel] : null);
  if (pp) {
    const next = candidates().filter(m => m.path[pp.length] === sq);
    if (next.length) {
      const np = [...pp, sq], done = next.find(m => m.path.length === np.length);
      if (done && next.length === 1) { K.play({ path: done.path }); sel = -1; partial = null; } else if (done) { K.play({ path: done.path }); sel = -1; partial = null; } else { partial = np; }
      return;
    }
    if (partial && partial.length > 1) return; // mid-jump: must continue
  }
  if (myMoves().some(m => m.path[0] === sq)) { sel = sq; partial = null; G_.fx.sfx('tap'); } else { sel = -1; partial = null; if (own(K.s.b[sq], K.me) && myMoves().length && myMoves()[0].caps.length) floatText('You must jump!', G_.W / 2, L.y0 + L.S / 2, '#ffd23f', 26); }
}
const K = duelKit({
  id: 'jumpkings', title: 'Jump Kings', R, aiDelay: 450,
  onStart() { hintPath = null; hints = 3; sel = -1; partial = null; anim = null; legal = null; cursor = K.me === 0 ? 40 : 23; ghost = []; },
  onMove(mv) {
    legal = null; sel = -1; partial = null; hintPath = null; const s = K.s, last = s.last;
    { const G = G_, mine = mv.p === K.me; if (G && G.fx) { G.fx.sfx(last.caps.length ? 'hit' : 'step'); if (last.caps.length > 1) { G.fx.combo(last.caps.length); G.fx.sfx('combo'); } if (last.crown) G.fx.sfx('power'); if (last.caps.length && !mine) G.fx.buzz(40); } }
    const pv = s.b[last.path[last.path.length - 1]];
    ghost = last.caps.map(c => ({ c, p: 1 - mv.p }));
    anim = { path: last.path, t: 0, v: pv, caps: last.caps };
    if (last.caps.length > 1) floatText(last.caps.length + '× jump!', G_.W / 2, (L ? L.y0 : 200) + 40, '#ffd23f', 28);
    window.__dbg = { n: K.hist.length, b: s.b.join(''), t: s.t };
  },
  onSync() { legal = null; anim = null; ghost = []; },
});
game2d({
  id: 'jumpkings', title: 'Jump Kings',
  howto: 'Tap a piece, then tap where it lands (or arrow keys + Space). Jumps are forced — chain them! Reach the far side to crown a king.<br>Stuck vs the Bot? <b>H</b> shows a hint (3 per game).',
  keys: '[Arrows] move cursor · [Space] / [Enter] pick / drop · [H] hint (3) · [X] resign',
  onKey(G, e) { if (e.repeat) return; if (e.code === 'KeyH') giveHint(G); if (e.code === 'KeyX' && K.myTurn() && K.s && !K.s.res) { if (confirmR > 0) { K.play({ resign: 1 }); confirmR = 0; } else confirmR = 3; } },
  init(G) {
    K.init(G);
    G.onTap((x, y) => { const id = btnHit(x, y); if (id === 'resign') { if (confirmR > 0) { K.play({ resign: 1 }); confirmR = 0; } else confirmR = 3; return; } clickSq(hitSq(x, y)); });
    G.onPress(k => { if (!K.s) return; const d = flip() ? -1 : 1; let r = cursor >> 3, c = cursor & 7; if (k === 'left') c -= d; if (k === 'right') c += d; if (k === 'up') r -= d; if (k === 'down') r += d; cursor = Math.max(0, Math.min(7, r)) * 8 + Math.max(0, Math.min(7, c)); if (k === 'act') clickSq(cursor); });
  },
  start(G) { K.start(G); },
  update(G, dt) {
    K.update(G, dt); fxUpdate(dt); confirmR = Math.max(0, confirmR - dt);
    if (anim) { const segs = anim.path.length - 1, old = Math.floor(anim.t); anim.t += dt * 4.5; const now = Math.floor(anim.t);
      if (now > old && now <= segs && L && anim.caps[now - 1] != null) { const [x, y] = sqXY(anim.caps[now - 1]); burst(x + L.sq / 2, y + L.sq / 2, COLS[ghost[0] ? ghost[0].p : 0], 16, 170); FX.shake = 0.1; ghost = ghost.filter(g => g.c !== anim.caps[now - 1]); }
      if (anim.t >= segs) { if (K.s.last && K.s.last.crown && L) { const [x, y] = sqXY(anim.path[segs]); burst(x + L.sq / 2, y + L.sq / 2, '#ffd23f', 22, 200); floatText('Crowned!', x + L.sq / 2, y, '#ffd23f', 22); } anim = null; ghost = []; } }
  },
  draw(G, ctx, t) {
    backdrop(G, ctx, t, '#2a1030', '#0b0714', ['#ff4f6a', '#ffd23f', '#e9ecff']);
    btnReset(); if (!K.s) return;
    lay(G); const { S, sq, x0, y0 } = L, s = K.s;
    ctx.save(); if (FX.shake) ctx.translate((Math.random() - 0.5) * 6 * FX.shake / 0.1, (Math.random() - 0.5) * 6 * FX.shake / 0.1);
    K.bar(ctx, G, G.top + 36, COLS, (c, p, x, y) => piece(c, x, y + 2, 9, p, false));
    frame(ctx, x0 - 12, y0 - 12, S + 24, S + 24, '#4a3526');
    const cand = candidates(), forced = myMoves().length && myMoves()[0].caps.length;
    for (let i = 0; i < 64; i++) {
      const [x, y] = sqXY(i), dark = ((i >> 3) + (i & 7)) % 2 === 1;
      if (dark) { ctx.fillStyle = '#2f6b4f'; ctx.fillRect(x, y, sq, sq); ctx.fillStyle = 'rgba(255,255,255,.07)'; ctx.fillRect(x + 2, y + 2, sq - 4, sq * 0.12); ctx.fillStyle = 'rgba(0,0,0,.18)'; ctx.fillRect(x, y + sq * 0.92, sq, sq * 0.08); }
      else { ctx.fillStyle = '#f0e2c4'; ctx.fillRect(x, y, sq, sq); ctx.fillStyle = 'rgba(255,255,255,.3)'; ctx.fillRect(x + 2, y + 2, sq - 4, sq * 0.12); }
      if (s.last && s.last.path.includes(i)) { ctx.fillStyle = 'rgba(255,210,63,.25)'; ctx.fillRect(x, y, sq, sq); }
      if (K.myTurn() && forced && sel < 0 && myMoves().some(m => m.path[0] === i)) { ctx.strokeStyle = `rgba(255,210,63,${0.5 + 0.4 * Math.sin(t * 6)})`; ctx.lineWidth = 3; ctx.strokeRect(x + 3, y + 3, sq - 6, sq - 6); }
    }
    for (const m of cand) { const pp = partial || [sel]; const to = m.path[pp.length]; const [x, y] = sqXY(to); ctx.fillStyle = 'rgba(33,212,196,.55)'; ctx.beginPath(); ctx.arc(x + sq / 2, y + sq / 2, sq * 0.17 + Math.sin(t * 6) * 2, 0, 6.2832); ctx.fill(); }
    if (partial) for (const q of partial) { const [x, y] = sqXY(q); ctx.strokeStyle = '#21d4c4'; ctx.lineWidth = 3; ctx.strokeRect(x + 4, y + 4, sq - 8, sq - 8); }
    // pieces
    const animTo = anim ? anim.path[anim.path.length - 1] : -1;
    for (const g of ghost) { const [x, y] = sqXY(g.c); piece(ctx, x + sq / 2, y + sq * 0.52, sq * 0.36, g.p, false); }
    for (let i = 0; i < 64; i++) {
      const v = s.b[i]; if (!v || i === animTo) continue; const [x, y] = sqXY(i);
      const lift = (i === sel || (partial && partial[0] === i)) ? 5 + Math.sin(t * 7) * 2 : 0;
      piece(ctx, x + sq / 2, y + sq * 0.52, sq * 0.36, (v - 1) & 1, isK(v), lift);
    }
    if (anim) { const segs = anim.path.length - 1, k = Math.min(segs - 1, Math.floor(anim.t)), f = anim.t - k, [ax, ay] = sqXY(anim.path[k]), [bx, by] = sqXY(anim.path[k + 1]), e = Math.min(1, f);
      const v = anim.v, hop = Math.sin(e * Math.PI) * sq * 0.45;
      piece(ctx, ax + (bx - ax) * e + sq / 2, ay + (by - ay) * e + sq * 0.52, sq * 0.36, (v - 1) & 1, isK(v) && !(K.s.last.crown && anim.t < segs - 0.05), hop); }
    if (hintPath && K.myTurn()) { ctx.save(); ctx.strokeStyle = '#21d4c4'; ctx.lineWidth = 4; ctx.setLineDash([8, 6]); ctx.lineDashOffset = -t * 30; ctx.beginPath(); hintPath.forEach((q, j) => { const [x, y] = sqXY(q); j ? ctx.lineTo(x + sq / 2, y + sq / 2) : ctx.moveTo(x + sq / 2, y + sq / 2); }); ctx.stroke(); ctx.restore(); }
    if (!('ontouchstart' in window) && K.myTurn()) { const [x, y] = sqXY(cursor), pul = 0.6 + 0.4 * Math.sin(t * 6); ctx.save(); ctx.shadowColor = '#ffd23f'; ctx.shadowBlur = 10 * pul; ctx.strokeStyle = `rgba(255,210,63,${0.6 + 0.4 * pul})`; ctx.lineWidth = 3; ctx.strokeRect(x + 2, y + 2, sq - 4, sq - 4); ctx.restore(); }
    const cnt = p => s.b.filter(v => own(v, p)).length;
    text(ctx, (forced && K.myTurn() ? 'Jump! ' : '') + K.status(), x0 + 4, y0 + S + 40, 16, K.myTurn() ? '#21d4c4' : PAL.muted, 'left', 900);
    text(ctx, `${cnt(K.me)} vs ${cnt(1 - K.me)} pieces · hints ${hints}`, x0 + 4, y0 + S + 62, 13, PAL.muted, 'left', 700);
    if (!s.res) button(ctx, 'resign', x0 + S - 96, y0 + S + 30, 96, 32, confirmR ? 'Sure?' : 'Resign', confirmR ? '#e8344e' : '#3a4270', K.myTurn(), 14);
    fxDraw(ctx); ctx.restore();
  },
});
