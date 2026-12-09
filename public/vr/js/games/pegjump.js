// Peg Jump — classic cross-board peg solitaire. Jump pegs over each other; finish with as few as possible.
import { game2d, block, rr, text, shade, PAL } from '../vr2d.js?v=1';
// --- juice helpers (local to this game) ---
let parts = [];
function burst(x, y, col, n = 8, sp = 160) { for (let i = 0; i < n; i++) { const a = Math.random() * 6.283, v = sp * (0.35 + Math.random()); parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 60, l: 1, c: col, s: 3 + Math.random() * 5, r: Math.random() * 6 }); } if (parts.length > 400) parts.splice(0, parts.length - 400); }
function stepParts(dt) { for (const p of parts) { p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 420 * dt; p.l -= dt * 1.5; p.r += dt * 8; } parts = parts.filter(p => p.l > 0); }
function drawParts(ctx) { for (const p of parts) { ctx.globalAlpha = Math.max(0, p.l); ctx.fillStyle = p.c; ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.r); ctx.fillRect(-p.s / 2, -p.s / 2, p.s, p.s); ctx.restore(); } ctx.globalAlpha = 1; }
function bgGrad(ctx, G, a, b, t, deco = '#ffffff') {
  const g = ctx.createLinearGradient(0, 0, G.W * 0.3, G.H); g.addColorStop(0, a); g.addColorStop(1, b); ctx.fillStyle = g; ctx.fillRect(0, 0, G.W, G.H);
  ctx.fillStyle = deco; for (let i = 0; i < 16; i++) { const s = 14 + (i * 37) % 40, x = ((i * 173.3 + t * (6 + i % 5) * 3) % (G.W + 80)) - 40, y = ((i * 97.7) % 1) * 0 + ((i * 211) % (G.H + 60)) - 30 + Math.sin(t * 0.5 + i) * 12;
    ctx.globalAlpha = 0.035 + (i % 3) * 0.015; ctx.save(); ctx.translate(x, y); ctx.rotate(t * 0.2 + i); rr(ctx, -s / 2, -s / 2, s, s, s * 0.2); ctx.fill(); ctx.restore(); }
  ctx.globalAlpha = 1;
}
function glowPanel(ctx, x, y, w, h, col, r = 16) { ctx.save(); ctx.shadowColor = 'rgba(0,0,0,.55)'; ctx.shadowBlur = 24; ctx.shadowOffsetY = 8; block(ctx, x, y, w, h, col, r); ctx.restore(); }
let btns = [];
function btn(ctx, x, y, w, h, label, fn, col = '#2a3566', on = false) { block(ctx, x, y, w, h, on ? '#21d4c4' : col, 10); text(ctx, label, x + w / 2, y + h / 2 - 2, Math.min(15, h * 0.4), on ? '#04201d' : '#eef2ff', 'center', 800); btns.push({ x, y, w, h, fn }); }
function hitBtn(x, y) { for (const b of btns) if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) { b.fn(); return true; } return false; }
// --- end helpers ---

const N = 7, VALID = i => { const r = Math.floor(i / N), c = i % N; return (r >= 2 && r <= 4) || (c >= 2 && c <= 4); };
const PCOL = ['#ff4f5e', '#ff8a1a', '#ffd23f', '#3fd65a', '#21d4c4', '#3d7bff', '#b05cff', '#ff7fc8'];
let peg, sel, cur, hist, L, jumpA, endT, drag, hop, chain = 0, lastTo = -1, hint = null, hints = 0;
const pegsLeft = () => peg.reduce((a, v) => a + (v ? 1 : 0), 0);
function movesFrom(i) { const o = []; if (!peg[i]) return o; const r = Math.floor(i / N), c = i % N;
  for (const [dr, dc] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) { const r1 = r + dr, c1 = c + dc, r2 = r + 2 * dr, c2 = c + 2 * dc; if (r2 < 0 || r2 >= N || c2 < 0 || c2 >= N) continue;
    const m = r1 * N + c1, t = r2 * N + c2; if (VALID(t) && peg[m] && !peg[t]) o.push({ t, m }); } return o; }
const anyMove = () => peg.some((v, i) => v && movesFrom(i).length);
function jump(i, t) { const mv = movesFrom(i).find(m => m.t === t); if (!mv) return false; hist.push(peg.slice()); const col = peg[i]; peg[t] = col; peg[i] = 0; const cap = peg[mv.m]; peg[mv.m] = 0; sel = null; cur = t;
  chain = lastTo === i ? chain + 1 : 1; lastTo = t; const G = window.__vr; G.fx.sfx(chain > 1 ? 'combo' : 'jump'); if (chain > 1) G.fx.combo(chain); hint = null;
  hop = { from: i, to: t, col, t: 0 }; if (L) { const px = L.x0 + (mv.m % N + 0.5) * L.c, py = L.y0 + (Math.floor(mv.m / N) + 0.5) * L.c; G.fx.pop(chain > 1 ? 'CHAIN x' + chain : '-1', px, py - 12, chain > 1 ? '#21d4c4' : '#ffd23f'); } if (L) burst(L.x0 + (mv.m % N + 0.5) * L.c, L.y0 + (Math.floor(mv.m / N) + 0.5) * L.c, PCOL[cap - 1], 10, 150);
  window.__vr.setScore(pegsLeft(), pegsLeft() + ' pegs'); if (!anyMove()) { endT = performance.now(); const n = pegsLeft(); if (n <= 3) { G.fx.sfx('power'); G.fx.flash('#ffd23f', 0.25); if (L) for (let k = 0; k < 5; k++) burst(L.x0 + Math.random() * L.c * N, L.y0 + Math.random() * L.c * N, PCOL[k], 14, 220); } } return true; }
function showHint() { if (endT || !peg) return; const o = []; peg.forEach((v, i) => movesFrom(i).forEach(m => o.push({ f: i, t: m.t }))); if (!o.length) return; hint = o[Math.floor(Math.random() * o.length)]; hint.time = 2.2; hints++; cur = hint.f; window.__vr.fx.sfx('power'); }
function undo() { const h = hist.pop(); if (h && !endT) { peg = h; chain = 0; lastTo = -1; window.__vr.fx.sfx('tap'); sel = null; window.__vr.setScore(pegsLeft(), pegsLeft() + ' pegs'); } }
function pick(i) { if (endT || i < 0 || !VALID(i)) return; cur = i; if (peg[i]) { sel = movesFrom(i).length ? (sel === i ? null : i) : null; if (!movesFrom(i).length) { wig = { i, t: 0.3 }; window.__vr.fx.sfx('hurt'); } else window.__vr.fx.sfx('select'); } else if (sel != null) jump(sel, i); }
let wig = null;
const at = (x, y) => { if (!L) return -1; const c = Math.floor((x - L.x0) / L.c), r = Math.floor((y - L.y0) / L.c); return r >= 0 && r < N && c >= 0 && c < N ? r * N + c : -1; };
function marble(ctx, x, y, rad, col, lift = 0) {
  ctx.fillStyle = 'rgba(0,0,0,.3)'; ctx.beginPath(); ctx.ellipse(x, y + rad * 0.75, rad * 0.8 * (1 - lift * 0.3), rad * 0.28, 0, 0, 7); ctx.fill();
  y -= lift * rad * 1.2;
  const g = ctx.createRadialGradient(x - rad * 0.35, y - rad * 0.4, rad * 0.1, x, y, rad); g.addColorStop(0, shade(col, 1.5)); g.addColorStop(0.6, col); g.addColorStop(1, shade(col, 0.55));
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, rad, 0, 7); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,.6)'; ctx.beginPath(); ctx.ellipse(x - rad * 0.35, y - rad * 0.42, rad * 0.26, rad * 0.14, -0.6, 0, 7); ctx.fill();
  ctx.fillStyle = '#1a1030'; for (const k of [-1, 1]) { ctx.beginPath(); ctx.arc(x + k * rad * 0.28, y + rad * 0.05, rad * 0.11, 0, 7); ctx.fill(); }
  ctx.strokeStyle = '#1a1030'; ctx.lineWidth = Math.max(1.2, rad * 0.08); ctx.beginPath(); ctx.arc(x, y + rad * 0.22, rad * 0.17, 0.3, Math.PI - 0.3); ctx.stroke();
}
game2d({
  id: 'pegjump', title: 'Peg Jump', lowerBetter: true, fmt: n => n + (n === 1 ? ' peg' : ' pegs'),
  keys: '[Arrows] move · [Space] pick / jump · [Z] / [U] undo · [H] hint · [Q] drop peg', howto: 'Tap a peg, then an empty hole two spaces away to jump over a neighbour and remove it (or drag). Keep jumping until no moves remain. Fewer pegs left = better — finish with 1 in the middle for a perfect board! Jump the same marble again and again for a CHAIN combo. Stuck? H or the Hint button glows a legal jump.',
  start(G) { peg = new Uint8Array(N * N); for (let i = 0; i < N * N; i++) if (VALID(i) && i !== 24) peg[i] = 1 + ((Math.floor(i / N) + i % N) % PCOL.length); sel = null; cur = 24; hist = []; endT = 0; hop = null; parts = []; chain = 0; lastTo = -1; hint = null; hints = 0; G.setScore(32, '32 pegs');
    window.__dbg = { get left() { return pegsLeft(); }, get cur() { return cur; }, get sel() { return sel; }, get L() { return L; }, moves: () => { const o = []; peg.forEach((v, i) => movesFrom(i).forEach(m => o.push([i, m.t]))); return o; }, jump }; },
  init(G) {
    G.onDown((x, y) => { if (hitBtn(x, y)) { drag = null; return; } const i = at(x, y); drag = i >= 0 && peg[i] && movesFrom(i).length ? { i, x, y, prevSel: sel } : null; if (drag) { sel = i; cur = i; } });
    G.onUp((x, y) => { const i = at(x, y); if (drag && i !== drag.i && i >= 0) { if (!jump(drag.i, i)) sel = drag.i; drag = null; return; } const wasDrag = drag; drag = null;
      if (wasDrag && i === wasDrag.i) { if (wasDrag.prevSel === i) sel = null; return; } if (!wasDrag) pick(i); });
    G.onPress(k => { if (!peg) return; const d = { left: [0, -1], right: [0, 1], up: [-1, 0], down: [1, 0] }[k]; if (d) { let r = Math.floor(cur / N) + d[0], c = cur % N + d[1]; if (r >= 0 && r < N && c >= 0 && c < N && VALID(r * N + c)) cur = r * N + c; } else if (k === 'act') pick(cur); else if (k === 'alt') sel = null; });
  },
  onKey(G, e) { if (e.code === 'KeyZ' || e.code === 'KeyU' || e.code === 'Backspace') undo(); if (e.code === 'KeyH') showHint(); },
  update(G, dt) { stepParts(dt); if (hop) { hop.t += dt * 4; if (hop.t >= 1) hop = null; } if (wig) { wig.t -= dt; if (wig.t <= 0) wig = null; } if (hint) { hint.time -= dt; if (hint.time <= 0) hint = null; }
    if (endT && performance.now() - endT > 1300 && G.state === 'play') { const n = pegsLeft(); G.over(n, n === 1 ? (peg[24] ? 'Perfect board!' : 'Just one peg left!') : n <= 3 ? 'Great finish!' : 'No more jumps'); } },
  draw(G, ctx, tm) {
    bgGrad(ctx, G, '#2b1a10', '#101b33', tm, '#ffb36b'); btns = [];
    if (!peg) return;
    const S = Math.min(G.W - 24, G.H - G.top - 150, 520), c = S / N, x0 = (G.W - S) / 2, y0 = G.top + 40 + (G.H - G.top - 150 - S) / 2; L = { x0, y0, c };
    text(ctx, `${pegsLeft()} pegs left`, G.W / 2, G.top + 16, 16, PAL.text, 'center', 900);
    // wooden cross board
    const cross = (dy) => { const m = 8, r = c * 0.3; rr(ctx, x0 + 2 * c - m, y0 - m + dy, 3 * c + 2 * m, S + 2 * m, r); ctx.fill(); rr(ctx, x0 - m, y0 + 2 * c - m + dy, S + 2 * m, 3 * c + 2 * m, r); ctx.fill(); };
    ctx.save(); ctx.shadowColor = 'rgba(0,0,0,.55)'; ctx.shadowBlur = 26; ctx.shadowOffsetY = 12; ctx.fillStyle = '#6b3d1a'; cross(c * 0.14); ctx.restore();
    const wg = ctx.createLinearGradient(0, y0, 0, y0 + S); wg.addColorStop(0, '#d79a5c'); wg.addColorStop(1, '#b4733a'); ctx.fillStyle = wg; cross(0);
    ctx.strokeStyle = 'rgba(90,50,20,.18)'; ctx.lineWidth = 2; for (let k = 0; k < 14; k++) { ctx.beginPath(); const yy = y0 + k * S / 14 + Math.sin(k) * 4; ctx.moveTo(x0 + 2 * c, yy); ctx.bezierCurveTo(x0 + 3 * c, yy + 6, x0 + 4 * c, yy - 6, x0 + 5 * c, yy); ctx.stroke(); }
    const tg = sel != null ? movesFrom(sel).map(m => m.t) : [];
    for (let i = 0; i < N * N; i++) { if (!VALID(i)) continue; const x = x0 + (i % N + 0.5) * c, y = y0 + (Math.floor(i / N) + 0.5) * c;
      const hg = ctx.createRadialGradient(x, y - c * 0.05, 1, x, y, c * 0.3); hg.addColorStop(0, '#3a1e0a'); hg.addColorStop(1, '#6b3d1a'); ctx.fillStyle = hg; ctx.beginPath(); ctx.arc(x, y, c * 0.3, 0, 7); ctx.fill();
      if (tg.includes(i)) { ctx.strokeStyle = `rgba(33,212,196,${0.6 + 0.4 * Math.sin(tm * 8)})`; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(x, y, c * 0.36, 0, 7); ctx.stroke(); }
      if (i === cur && matchMedia('(hover:hover)').matches) { ctx.save(); ctx.shadowColor = '#ffd23f'; ctx.shadowBlur = 12; ctx.strokeStyle = '#ffd23f'; ctx.lineWidth = 3; ctx.setLineDash([6, 4]); ctx.lineDashOffset = -tm * 20; ctx.beginPath(); ctx.arc(x, y, c * (0.44 + 0.02 * Math.sin(tm * 6)), 0, 7); ctx.stroke(); ctx.setLineDash([]); ctx.restore(); } }
    if (hint) { const hx = i => x0 + (i % N + 0.5) * c, hy = i => y0 + (Math.floor(i / N) + 0.5) * c, a = Math.min(1, hint.time); ctx.save(); ctx.globalAlpha = a; ctx.strokeStyle = '#7fe6ff'; ctx.shadowColor = '#7fe6ff'; ctx.shadowBlur = 14; ctx.lineWidth = 5; ctx.lineCap = 'round'; const ax = hx(hint.f), ay = hy(hint.f), bx = hx(hint.t), by = hy(hint.t), mx = (ax + bx) / 2, my = (ay + by) / 2 - c * 0.7; ctx.beginPath(); ctx.moveTo(ax, ay); ctx.quadraticCurveTo(mx, my, bx, by); ctx.stroke(); ctx.beginPath(); ctx.arc(bx, by, c * 0.38 + Math.sin(tm * 10) * 2, 0, 7); ctx.stroke(); ctx.restore(); }
    for (let i = 0; i < N * N; i++) { if (!peg[i] || (hop && hop.to === i)) continue; let x = x0 + (i % N + 0.5) * c, y = y0 + (Math.floor(i / N) + 0.5) * c;
      if (wig && wig.i === i) x += Math.sin(wig.t * 60) * 3;
      if (drag && drag.i === i && G.pointer.down) { x = G.pointer.x; y = G.pointer.y; }
      marble(ctx, x, y - c * 0.06, c * 0.32, PCOL[peg[i] - 1], i === sel ? 0.35 + 0.08 * Math.sin(tm * 6) : 0); }
    if (hop) { const a = hop.from, b = hop.to, k = hop.t, ax = x0 + (a % N + 0.5) * c, ay = y0 + (Math.floor(a / N) + 0.5) * c, bx = x0 + (b % N + 0.5) * c, by = y0 + (Math.floor(b / N) + 0.5) * c;
      marble(ctx, ax + (bx - ax) * k, ay + (by - ay) * k - c * 0.06, c * 0.32, PCOL[hop.col - 1], Math.sin(k * Math.PI) * 1.2); }
    drawParts(ctx);
    const bw = Math.min(110, (G.W - 40) / 3), by = G.H - 70;
    btn(ctx, G.W / 2 - bw * 1.5 - 8, by, bw, 40, 'Undo', undo);
    btn(ctx, G.W / 2 - bw / 2, by, bw, 40, 'Restart', () => { if (!endT) { hist.length && (peg = hist[0]); hist = []; sel = null; G.setScore(pegsLeft(), pegsLeft() + ' pegs'); } });
    btn(ctx, G.W / 2 - bw / 2, by - 42, bw, 34, 'Hint', showHint, '#1f6f8b');
    btn(ctx, G.W / 2 + bw / 2 + 8, by, bw, 40, 'Finish', () => { if (!endT) endT = performance.now() - 1000; }, '#5a2a3a');
  },
});
