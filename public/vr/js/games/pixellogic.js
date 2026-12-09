// Pixel Logic — paint the grid from row/column number clues to reveal a hidden pixel picture.
import { game2d, block, rr, text, shade, PAL } from '../vr2d.js?v=1';
const PICS = [{"n":"Heart","g":"...........##....##.####..########################.########...######.....####.......##..............","c":"#ff4f6e"},{"n":"Cat","g":".#......#..##....##..########.##.####.###############.##.###.###..###...######.....####.....##..##..","c":"#ff9a3d"},{"n":"House","g":"....##.......####.....######...########.##########.#.####.#..#.####.#..########..###..###..###..###.","c":"#e0574a"},{"n":"Tree","g":"....##.......####.....######.....####....########...######..##########....##........##......######..","c":"#3fd65a"},{"n":"Rocket","g":"....##.......####......#..#......####......####.....######...###..###..##.##.##.##..##..##...####...","c":"#b0b8d0"},{"n":"Fish","g":"..............####..#..######.##.###.#########################.########..######.....####............","c":"#3d9bff"},{"n":"Mushroom","g":"...####....##.####..####..###.###....#######..##############...#..#......#..#......####.....######..","c":"#e53935"},{"n":"Sailboat","g":"....#.........##........###.......####......#####.....#.....##########.########...######..##########","c":"#f5f0e0"},{"n":"Mug","g":"..#..#.....#..#.......#..#....#######...#######.#########..########.#########....#####....##########","c":"#c77b3a"},{"n":"Umbrella","g":"....##......######...########.###########.#.##.#.#....##........##........##.....#..##......###.....","c":"#b05cff"}];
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

const N = 10;
let pi, sol, cell, rowC, colC, mode, drag, t0, secs, score, banner, L, cur, solvedCount, hist, okSet = new Set(), hints = 0, flashCell = null;
const clue = a => { const o = []; let k = 0; for (const v of a) { if (v) k++; else if (k) { o.push(k); k = 0; } } if (k) o.push(k); return o.length ? o : [0]; };
const eq = (a, b) => a.length === b.length && a.every((v, i) => v === b[i]);
function load(i) { pi = i; sol = [...PICS[i].g].map(ch => ch === '#' ? 1 : 0); cell = new Uint8Array(N * N); hist = [];
  rowC = []; colC = []; for (let r = 0; r < N; r++) rowC.push(clue(sol.slice(r * N, r * N + N))); for (let c = 0; c < N; c++) colC.push(clue(sol.filter((_, k) => k % N === c)));
  t0 = performance.now(); secs = 0; banner = null; cur = [0, 0]; okSet = new Set(); hints = 0; flashCell = null; }
const lineOk = (r, isRow) => { const a = []; for (let k = 0; k < N; k++) a.push(cell[isRow ? r * N + k : k * N + r] === 1 ? 1 : 0); return eq(clue(a), isRow ? rowC[r] : colC[r]); };
function lines() { const G = window.__vr; let n = 0; for (let r = 0; r < N; r++) for (const isRow of [true, false]) { const k = (isRow ? 'r' : 'c') + r, ok = lineOk(r, isRow) && (isRow ? rowC : colC)[r][0] > 0; if (ok && !okSet.has(k)) { okSet.add(k); n++; if (L && G) { const cx = isRow ? L.x0 + L.c * N / 2 : L.x0 + (r + 0.5) * L.c, cy = isRow ? L.y0 + (r + 0.5) * L.c : L.y0 + L.c * N / 2; G.fx.pop('✓', cx, cy, '#3fd65a'); } } else if (!ok) okSet.delete(k); }
  if (n && G) { G.fx.sfx('coin'); if (n > 1) G.fx.combo(n); } }
function hint() { const G = window.__vr; if (banner) return; const bad = []; for (let i = 0; i < N * N; i++) if ((cell[i] === 1) !== !!sol[i]) bad.push(i); if (!bad.length) return;
  const i = bad[Math.floor(Math.random() * bad.length)]; hist.push(cell.slice()); cell[i] = sol[i] ? 1 : 2; hints++; t0 -= 15000; flashCell = { i, t: 1 }; cur = [Math.floor(i / N), i % N];
  G.fx.sfx('power'); if (L) { G.fx.pop('HINT −15s', L.x0 + (i % N + 0.5) * L.c, L.y0 + Math.floor(i / N) * L.c, '#ffd23f'); G.fx.burst(L.x0 + (i % N + 0.5) * L.c, L.y0 + (Math.floor(i / N) + 0.5) * L.c, '#ffd23f', 10); } check(); }
function check() { lines(); if (banner) return; for (let i = 0; i < N * N; i++) if ((cell[i] === 1) !== !!sol[i]) return;
  secs = (performance.now() - t0) / 1000; const pts = 100 + Math.max(0, Math.round(300 - secs)); score += pts; solvedCount++; window.__vr.setScore(score); banner = { t: 0, pts }; window.__vr.fx.sfx('win'); window.__vr.fx.shake(0.6); window.__vr.fx.flash('#ffd23f', 0.25);
  if (L) for (let k = 0; k < 6; k++) burst(L.x0 + Math.random() * L.c * N, L.y0 + Math.random() * L.c * N, PICS[pi].c, 16, 240); }
function paint(i, v) { if (banner || cell[i] === v) return; cell[i] = v; if (window.__kbs) window.__kbs.paint++; window.__vr && window.__vr.fx.sfx(v === 1 ? 'tap' : v === 2 ? 'select' : 'step'); if (v === 1 && L) burst(L.x0 + (i % N + 0.5) * L.c, L.y0 + (Math.floor(i / N) + 0.5) * L.c, '#7fb6ff', 3, 60); }
const at = (x, y) => { if (!L) return -1; const c = Math.floor((x - L.x0) / L.c), r = Math.floor((y - L.y0) / L.c); return r >= 0 && r < N && c >= 0 && c < N ? r * N + c : -1; };
function act(i, m) { hist.push(cell.slice()); if (hist.length > 60) hist.shift(); const want = m === 'fill' ? (cell[i] === 1 ? 0 : 1) : (cell[i] === 2 ? 0 : 2); paint(i, want); return want; }
function undo() { const h = hist.pop(); if (h && !banner) { cell = h; window.__vr.fx.sfx('step'); lines(); } }
game2d({
  id: 'pixellogic', title: 'Pixel Logic',
  howto: 'The numbers beside each row and above each column are the runs of filled squares, in order. Fill squares to match every clue and reveal the hidden picture. Use Mark (×) for squares you know are empty. Drag to paint several. 10 pictures — faster solves score more. Stuck? Hint fixes one square (−15s). Keys: arrows/WASD move, Space/Enter = fill, X/E = mark, Q = switch Fill/Mark, Z/U = undo, H = hint.',
  keys: '[Arrows] / [WASD] move · [Space] fill · [X] / [E] mark · [Q] Fill/Mark · [Z] undo · [H] hint',
  start(G) { score = 0; solvedCount = 0; mode = 'fill'; parts = []; load(0); G.setScore(0);
    window.__dbg = { get pi() { return pi; }, get L() { return L; }, get filled() { return cell.reduce((a, v) => a + (v === 1), 0); }, get cur() { return cur.slice(); }, get kbs() { return window.__kbs; }, get mode() { return mode; }, sol: () => sol.slice(), solve: () => { sol.forEach((v, i) => cell[i] = v); check(); } }; },
  init(G) {
    G.onDown((x, y) => { if (hitBtn(x, y)) { drag = null; return; } const i = at(x, y); if (i < 0 || banner) { drag = null; return; } cur = [Math.floor(i / N), i % N]; const v = act(i, mode); drag = { v, r: cur[0], c: cur[1], axis: null }; });
    G.onMove((x, y, down) => { if (!drag || !down) return; const i = at(x, y); if (i < 0) return; const r = Math.floor(i / N), c = i % N;
      if (!drag.axis && (r !== drag.r || c !== drag.c)) drag.axis = r === drag.r ? 'row' : 'col';
      const ii = drag.axis === 'row' ? drag.r * N + c : drag.axis === 'col' ? r * N + drag.c : i;
      if (cell[ii] !== drag.v && (drag.v === 0 || cell[ii] === 0)) paint(ii, drag.v); });
    G.onUp(() => { if (drag) check(); drag = null; });
    G.onPress(k => { const ks = window.__kbs || (window.__kbs = { press: 0, paint: 0 }); ks.press++; const d = { left: [0, -1], right: [0, 1], up: [-1, 0], down: [1, 0] }[k]; if (d) cur = [(cur[0] + d[0] + N) % N, (cur[1] + d[1] + N) % N]; else if (k === 'act') { act(cur[0] * N + cur[1], mode); check(); } else if (k === 'use') { act(cur[0] * N + cur[1], 'mark'); check(); } else if (k === 'alt') { mode = mode === 'fill' ? 'mark' : 'fill'; G.fx.sfx('select'); G.fx.toast(mode === 'fill' ? 'Fill mode' : 'Mark × mode'); } });
  },
  onKey(G, e) { if (e.repeat) return; if (e.code === 'KeyX') { act(cur[0] * N + cur[1], 'mark'); check(); } if (e.code === 'KeyZ' || e.code === 'KeyU') undo(); if (e.code === 'KeyH') hint(); },
  update(G, dt) { stepParts(dt); if (flashCell) { flashCell.t -= dt; if (flashCell.t <= 0) flashCell = null; } if (!banner && pi != null) secs = (performance.now() - t0) / 1000;
    if (banner) { banner.t += dt; if (banner.t > 2.4) { if (pi + 1 >= PICS.length) { banner = null; G.over(score, 'All 10 pictures solved!'); } else load(pi + 1); } } },
  draw(G, ctx, t) {
    bgGrad(ctx, G, '#10234a', '#1d0f33', t, '#7fb6ff'); btns = [];
    if (pi == null || !sol) return;
    const rw = Math.max(...rowC.map(c => c.length)), ch = Math.max(...colC.map(c => c.length));
    const avW = G.W - 16, avH = G.H - G.top - 130;
    const c = Math.floor(Math.min(avW / (N + rw * 0.55 + 0.3), avH / (N + ch * 0.6 + 0.3), 46));
    const cw = rw * c * 0.55 + 6, chh = ch * c * 0.6 + 6;
    const x0 = Math.round((G.W - (cw + N * c)) / 2 + cw), y0 = Math.round(G.top + 40 + chh); L = { x0, y0, c };
    text(ctx, `Picture ${pi + 1}/${PICS.length}`, G.W / 2 - 60, G.top + 14, 15, PAL.text, 'center', 900);
    text(ctx, Math.floor(secs) + 's', G.W / 2 + 70, G.top + 14, 15, PAL.yel, 'center', 900);
    glowPanel(ctx, x0 - cw, y0 - chh, cw + N * c + 6, chh + N * c + 6, '#1e2a55', 12);
    for (let r = 0; r < N; r++) { const ok = lineOk(r, true);
      if (cur[0] === r) { ctx.fillStyle = 'rgba(255,210,63,.14)'; ctx.fillRect(x0 - cw + 2, y0 + r * c, cw - 4, c); }
      rowC[r].forEach((v, k) => text(ctx, String(v), x0 - 6 - (rowC[r].length - 1 - k) * c * 0.55 - c * 0.22, y0 + (r + 0.5) * c, c * 0.42, ok ? '#5d6a99' : PAL.text, 'center', 800)); }
    for (let col = 0; col < N; col++) { const ok = lineOk(col, false);
      if (cur[1] === col) { ctx.fillStyle = 'rgba(255,210,63,.14)'; ctx.fillRect(x0 + col * c, y0 - chh + 2, c, chh - 4); }
      colC[col].forEach((v, k) => text(ctx, String(v), x0 + (col + 0.5) * c, y0 - 6 - (colC[col].length - 1 - k) * c * 0.6 - c * 0.25, c * 0.42, ok ? '#5d6a99' : PAL.text, 'center', 800)); }
    const done = !!banner, col = PICS[pi].c;
    for (let i = 0; i < N * N; i++) { const x = x0 + (i % N) * c, y = y0 + Math.floor(i / N) * c;
      ctx.fillStyle = ((i % N) + Math.floor(i / N)) % 2 ? '#e9edf8' : '#dfe4f3'; ctx.fillRect(x, y, c, c);
      if (cell[i] === 1) { const k = done ? banner.t * 3 - ((i % N) + Math.floor(i / N)) * 0.06 : 0; const s = done && k > 0 && k < 1 ? 1 + Math.sin(k * Math.PI) * 0.25 : 1, o = (c - 2) * (1 - s) / 2;
        block(ctx, x + 1 + o, y + 1 + o, (c - 2) * s, (c - 2) * s, done && k > 0 ? col : '#2b3a7a', c * 0.15); }
      else if (cell[i] === 2 && !done) { ctx.strokeStyle = '#d0506a'; ctx.lineWidth = Math.max(2, c * 0.08); ctx.beginPath(); ctx.moveTo(x + c * 0.28, y + c * 0.28); ctx.lineTo(x + c * 0.72, y + c * 0.72); ctx.moveTo(x + c * 0.72, y + c * 0.28); ctx.lineTo(x + c * 0.28, y + c * 0.72); ctx.stroke(); } }
    ctx.strokeStyle = 'rgba(30,40,80,.25)'; ctx.lineWidth = 1; for (let k = 0; k <= N; k++) { ctx.beginPath(); ctx.moveTo(x0 + k * c, y0); ctx.lineTo(x0 + k * c, y0 + N * c); ctx.moveTo(x0, y0 + k * c); ctx.lineTo(x0 + N * c, y0 + k * c); ctx.stroke(); }
    ctx.strokeStyle = 'rgba(30,40,80,.75)'; ctx.lineWidth = 2; for (const k of [0, 5, 10]) { ctx.beginPath(); ctx.moveTo(x0 + k * c, y0); ctx.lineTo(x0 + k * c, y0 + N * c); ctx.moveTo(x0, y0 + k * c); ctx.lineTo(x0 + N * c, y0 + k * c); ctx.stroke(); }
    if (flashCell) { const x = x0 + (flashCell.i % N) * c, y = y0 + Math.floor(flashCell.i / N) * c; ctx.save(); ctx.globalAlpha = flashCell.t; ctx.shadowColor = '#ffd23f'; ctx.shadowBlur = 18; ctx.strokeStyle = '#ffd23f'; ctx.lineWidth = 4; ctx.strokeRect(x - 2, y - 2, c + 4, c + 4); ctx.restore(); }
    if (matchMedia('(hover:hover)').matches && !done) { const pu = 0.5 + 0.5 * Math.sin(t * 6); ctx.save(); ctx.shadowColor = PAL.hot; ctx.shadowBlur = 8 + pu * 10; ctx.strokeStyle = PAL.hot; ctx.lineWidth = 3; ctx.strokeRect(x0 + cur[1] * c + 1, y0 + cur[0] * c + 1, c - 2, c - 2); ctx.restore(); ctx.fillStyle = mode === 'fill' ? 'rgba(43,58,122,.25)' : 'rgba(208,80,106,.25)'; ctx.fillRect(x0 + cur[1] * c + 3, y0 + cur[0] * c + 3, c - 6, c - 6); }
    const ts = Math.min(56, chh - 10, cw - 10); if (ts > 20) { const tx = x0 - cw + 6, ty = y0 - chh + 6; ctx.fillStyle = 'rgba(255,255,255,.07)'; ctx.fillRect(tx, ty, ts, ts); for (let i = 0; i < N * N; i++) if (cell[i] === 1) { ctx.fillStyle = col; ctx.fillRect(tx + (i % N) * ts / N, ty + Math.floor(i / N) * ts / N, ts / N + 0.4, ts / N + 0.4); } }
    drawParts(ctx);
    const by = Math.min(G.H - 64, y0 + N * c + 18), bw = Math.min(90, (G.W - 56) / 5);
    const bx = G.W / 2 - (bw * 5 + 32) / 2, st = bw + 8;
    btn(ctx, bx, by, bw, 40, 'Fill', () => mode = 'fill', '#2a3566', mode === 'fill');
    btn(ctx, bx + st, by, bw, 40, 'Mark ×', () => mode = 'mark', '#2a3566', mode === 'mark');
    btn(ctx, bx + st * 2, by, bw, 40, 'Undo', undo);
    btn(ctx, bx + st * 3, by, bw, 40, 'Hint', hint, '#5a4a1a');
    btn(ctx, bx + st * 4, by, bw, 40, 'End run', () => G.over(score, solvedCount + ' pictures solved'), '#5a2a3a');
    if (banner) { const s = Math.min(1, banner.t * 3); ctx.save(); ctx.translate(G.W / 2, y0 + N * c + 6); ctx.scale(s, s); glowPanel(ctx, -120, -40, 240, 80, '#ffd23f', 18);
      text(ctx, PICS[pi].n + '!', 0, -12, 26, '#2a1a00', 'center', 900); text(ctx, `+${banner.pts} pts · ${Math.round(secs)}s`, 0, 18, 15, '#2a1a00', 'center', 800); ctx.restore(); }
  },
});
