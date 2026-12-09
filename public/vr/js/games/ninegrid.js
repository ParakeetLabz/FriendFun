// Nine Grid — sudoku with a built-in puzzle generator, notes, mistakes counter and timer.
import { game2d, block, rr, text, shade, PAL, shuffle } from '../vr2d.js?v=1';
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

const DIFF = [{ n: 'Easy', clues: 40, base: 1000, c: '#3fd65a' }, { n: 'Medium', clues: 32, base: 2000, c: '#ffb020' }, { n: 'Hard', clues: 26, base: 3000, c: '#ff4f5e' }];
let pickI = 0, hints = 3, streak = 0, Gx;
let phase, dif, sol, given, val, notes, sel, notesMode, mistakes, t0, secs, L, errFlash, doneT, score, cellPop;
function full() { const g = new Array(81).fill(0);
  const ok = (i, v) => { const r = Math.floor(i / 9), c = i % 9, br = r - r % 3, bc = c - c % 3; for (let k = 0; k < 9; k++) { if (g[r * 9 + k] === v || g[k * 9 + c] === v || g[(br + Math.floor(k / 3)) * 9 + bc + k % 3] === v) return false; } return true; };
  const rec = i => { if (i === 81) return true; for (const v of shuffle([1, 2, 3, 4, 5, 6, 7, 8, 9])) if (ok(i, v)) { g[i] = v; if (rec(i + 1)) return true; } g[i] = 0; return false; };
  rec(0); return g; }
function count(g, lim) { // number of solutions up to lim
  let n = 0; const cand = i => { const r = Math.floor(i / 9), c = i % 9, br = r - r % 3, bc = c - c % 3; let m = 0x3fe; for (let k = 0; k < 9; k++) { m &= ~(1 << g[r * 9 + k]); m &= ~(1 << g[k * 9 + c]); m &= ~(1 << g[(br + Math.floor(k / 3)) * 9 + bc + k % 3]); } return m; };
  const rec = () => { let bi = -1, bm = 0, bc = 10; for (let i = 0; i < 81; i++) if (!g[i]) { const m = cand(i); let c = 0; for (let v = 1; v <= 9; v++) if (m >> v & 1) c++; if (c < bc) { bc = c; bi = i; bm = m; if (!c) return; } }
    if (bi < 0) { n++; return; } for (let v = 1; v <= 9 && n < lim; v++) if (bm >> v & 1) { g[bi] = v; rec(); g[bi] = 0; } };
  rec(); return n; }
function make(d) { sol = full(); const g = sol.slice(); let filled = 81; const order = shuffle([...Array(81).keys()]); const t = performance.now();
  for (const i of order) { if (filled <= DIFF[d].clues || performance.now() - t > 1500) break; const v = g[i]; g[i] = 0; if (count(g.slice(), 2) !== 1) g[i] = v; else filled--; }
  given = g.map(v => v > 0); val = g.slice(); notes = new Uint16Array(81); }
function begin(d) { hints = 3; streak = 0; Gx && Gx.fx.sfx('select'); dif = d; make(d); phase = 'play'; sel = 40; notesMode = false; mistakes = 0; t0 = performance.now(); secs = 0; errFlash = new Float32Array(81); cellPop = new Float32Array(81).fill(1); }
const peers = (a, b) => { const ra = Math.floor(a / 9), ca = a % 9, rb = Math.floor(b / 9), cb = b % 9; return ra === rb || ca === cb || (Math.floor(ra / 3) === Math.floor(rb / 3) && Math.floor(ca / 3) === Math.floor(cb / 3)); };
function enter(v) {
  if (phase !== 'play' || sel == null || given[sel] || val[sel] === sol[sel]) return;
  if (v === 0) { val[sel] = 0; notes[sel] = 0; return; }
  if (notesMode) { notes[sel] ^= 1 << v; return; }
  if (sol[sel] !== v) { streak = 0; if (Gx) { Gx.fx.sfx('hurt'); Gx.fx.shake(0.6); Gx.fx.flash('#ff3b5e', 0.18); } mistakes++; errFlash[sel] = 1; val[sel] = v; navigator.vibrate && navigator.vibrate(30); if (mistakes >= 3) { phase = 'lost'; doneT = performance.now(); } return; }
  streak++; if (Gx) { Gx.fx.sfx(streak >= 3 ? 'combo' : 'coin'); Gx.fx.combo(streak); if (L && streak >= 3) Gx.fx.pop('x' + streak, L.x0 + (sel % 9 + 0.5) * L.c, L.y0 + Math.floor(sel / 9) * L.c, '#ffd23f'); }
  val[sel] = v; notes[sel] = 0; cellPop[sel] = 0; for (let i = 0; i < 81; i++) if (peers(i, sel)) notes[i] &= ~(1 << v);
  if (L) burst(L.x0 + (sel % 9 + 0.5) * L.c, L.y0 + (Math.floor(sel / 9) + 0.5) * L.c, DIFF[dif].c, 6, 110);
  const r = Math.floor(sel / 9), c = sel % 9; const unit = idx => idx.every(i => val[i] === sol[i]);
  const rowI = [...Array(9)].map((_, k) => r * 9 + k), colI = [...Array(9)].map((_, k) => k * 9 + c), boxI = [...Array(9)].map((_, k) => (r - r % 3 + Math.floor(k / 3)) * 9 + c - c % 3 + k % 3);
  for (const u of [rowI, colI, boxI]) if (unit(u)) { u.forEach((i, k) => { cellPop[i] = -k * 0.04; }); if (Gx) { Gx.fx.sfx('power'); if (L) Gx.fx.burst(L.x0 + (c + 0.5) * L.c, L.y0 + (r + 0.5) * L.c, '#ffd23f', 18); } }
  if (val.every((x, i) => x === sol[i])) { phase = 'won'; doneT = performance.now(); secs = (performance.now() - t0) / 1000; score = Math.max(100, Math.round(DIFF[dif].base - secs * 2 - mistakes * 150 - (3 - hints) * 100)); Gx && Gx.fx.shake(0.8);
    if (L) for (let k = 0; k < 8; k++) burst(L.x0 + Math.random() * 9 * L.c, L.y0 + Math.random() * 9 * L.c, ['#ffd23f', '#21d4c4', '#ff4f9a', '#3fd65a'][k % 4], 14, 230); }
}
function hint() { if (phase !== 'play' || sel == null || given[sel] || val[sel] === sol[sel]) return; if (hints <= 0) { Gx && Gx.fx.toast('No hints left'); return; } hints--; const keep = notesMode; notesMode = false; const st = streak; enter(sol[sel]); streak = st; notesMode = keep; Gx && Gx.fx.pop('HINT −100', L.x0 + (sel % 9 + 0.5) * L.c, L.y0 + Math.floor(sel / 9) * L.c, '#8fd3ff'); }
const fmtT = s => Math.floor(s / 60) + ':' + String(Math.floor(s % 60)).padStart(2, '0');
game2d({
  id: 'ninegrid', title: 'Nine Grid',
  howto: 'Fill every row, column and 3×3 box with 1–9, no repeats. Tap a square then a number. Notes mode lets you pencil in candidates. Three mistakes and the round ends. Faster, cleaner solves on harder grids score more. Keys: arrows, 1–9, N = notes, H = hint (3 per grid, −100 each), Backspace = erase. Get 3+ right in a row for a streak combo.',
  keys: '[Arrows] move · [1-9] number · [N] notes · [H] hint · [Bksp] erase',
  start(G) { phase = 'pick'; parts = []; score = 0; G.setScore(0); window.__dbg = { get phase() { return phase; }, get L() { return L; }, get sel() { return sel; }, get mistakes() { return mistakes; }, sol: () => sol && sol.slice(), given: () => given && given.slice(), get val() { return val && val.join(''); }, get pickI() { return pickI; }, begin, setSel: i => sel = i, enter }; },
  init(G) {
    Gx = G;
    G.onTap((x, y) => { if (hitBtn(x, y)) return; if (phase !== 'play' || !L) return; const c = Math.floor((x - L.x0) / L.c), r = Math.floor((y - L.y0) / L.c); if (r >= 0 && r < 9 && c >= 0 && c < 9) sel = r * 9 + c; });
    G.onPress(k => { if (phase === 'pick' && !btn.busy) { if (k === 'up' || k === 'left') { pickI = (pickI + 2) % 3; G.fx.sfx('tap'); } if (k === 'down' || k === 'right') { pickI = (pickI + 1) % 3; G.fx.sfx('tap'); } if (k === 'act') { btn.busy = true; setTimeout(() => begin(pickI), 30); } return; } if (phase !== 'play') return; const d = { left: [0, -1], right: [0, 1], up: [-1, 0], down: [1, 0] }[k]; if (d) { const r = (Math.floor(sel / 9) + d[0] + 9) % 9, c = (sel % 9 + d[1] + 9) % 9; sel = r * 9 + c; } });
  },
  onKey(G, e) { if (phase === 'pick' && /^Digit[123]$/.test(e.code)) { begin(+e.code[5] - 1); return; }
    const m = /^(Digit|Numpad)([0-9])$/.exec(e.code); if (m) enter(+m[2]); if (e.code === 'Backspace' || e.code === 'Delete') enter(0); if (e.code === 'KeyN') { notesMode = !notesMode; G.fx.sfx('tap'); } if (e.code === 'KeyH') hint(); },
  update(G, dt) {
    stepParts(dt); if (errFlash) for (let i = 0; i < 81; i++) { errFlash[i] = Math.max(0, errFlash[i] - dt * 1.2); if (cellPop[i] < 1) cellPop[i] = Math.min(1, cellPop[i] + dt * 4); }
    if (phase === 'play') { secs = (performance.now() - t0) / 1000; G.setScore(Math.floor(secs), fmtT(secs)); }
    if (phase === 'won' || phase === 'lost') { if (performance.now() - doneT > 1500) { if (phase === 'won') { G.setScore(score); G.over(score, `${DIFF[dif].n} solved in ${fmtT(secs)}`); } else G.over(0, 'Three mistakes — round over'); phase = 'end'; } }
  },
  draw(G, ctx, t) {
    bgGrad(ctx, G, '#0f2a3f', '#1a1238', t, '#8fd3ff'); btns = [];
    if (!phase) return;
    if (phase === 'pick') { text(ctx, 'Pick a difficulty', G.W / 2, G.top + 60, 26, PAL.text, 'center', 900);
      DIFF.forEach((d, i) => { const w = Math.min(300, G.W - 60); const bx = (G.W - w) / 2, by = G.top + 110 + i * 84; if (i === pickI) { ctx.save(); ctx.shadowColor = d.c; ctx.shadowBlur = 18 + Math.sin(t * 4) * 6; ctx.strokeStyle = '#ffd23f'; ctx.lineWidth = 3; rr(ctx, bx - 5, by - 5, w + 10, 76, 14); ctx.stroke(); ctx.restore(); } btn(ctx, bx, by, w, 66, `${i + 1}  ${d.n} · ${d.clues} clues`, () => { btn.busy = true; setTimeout(() => begin(i), 30); }, shade(d.c, i === pickI ? 0.85 : 0.7)); });
      if (btn.busy) text(ctx, 'Building a fresh grid…', G.W / 2, G.top + 380, 15, PAL.muted, 'center', 700); return; }
    btn.busy = false;
    const S = Math.min(G.W - 20, G.H - G.top - 200, 520), c = S / 9, x0 = (G.W - S) / 2, y0 = G.top + 46; L = { x0, y0, c };
    text(ctx, DIFF[dif].n, x0 + 4, G.top + 20, 15, DIFF[dif].c, 'left', 900);
    text(ctx, 'Mistakes ' + '●'.repeat(mistakes) + '○'.repeat(Math.max(0, 3 - mistakes)), G.W / 2, G.top + 20, 14, mistakes ? PAL.pink : PAL.muted, 'center', 800);
    text(ctx, fmtT(secs), x0 + S - 4, G.top + 20, 15, PAL.yel, 'right', 900);
    glowPanel(ctx, x0 - 6, y0 - 6, S + 12, S + 12, '#26345f', 12);
    const sv = sel != null ? val[sel] : 0;
    for (let i = 0; i < 81; i++) { const r = Math.floor(i / 9), cc = i % 9, x = x0 + cc * c, y = y0 + r * c;
      let bg = (Math.floor(r / 3) + Math.floor(cc / 3)) % 2 ? '#eef2fb' : '#e2e8f6';
      if (sel != null && peers(i, sel)) bg = '#d3dcf5'; if (sv && val[i] === sv) bg = '#bfd0ff'; if (i === sel) bg = '#ffe58a';
      ctx.fillStyle = bg; ctx.fillRect(x, y, c, c);
      if (errFlash[i] > 0) { ctx.fillStyle = `rgba(255,70,90,${errFlash[i] * 0.6})`; ctx.fillRect(x, y, c, c); }
      if (val[i]) { const wrong = val[i] !== sol[i], p = cellPop[i] < 1 && cellPop[i] > 0 ? 1 + Math.sin(cellPop[i] * Math.PI) * 0.35 : 1;
        text(ctx, String(val[i]), x + c / 2, y + c / 2 + 1, c * 0.6 * p, given[i] ? '#1b2547' : wrong ? '#e0283f' : '#2f62e0', 'center', given[i] ? 900 : 800); }
      else if (notes[i]) for (let v = 1; v <= 9; v++) if (notes[i] >> v & 1) text(ctx, String(v), x + ((v - 1) % 3 + 0.5) * c / 3, y + (Math.floor((v - 1) / 3) + 0.5) * c / 3, c * 0.24, '#5b6790', 'center', 700); }
    ctx.strokeStyle = 'rgba(27,37,71,.25)'; ctx.lineWidth = 1; for (let k = 1; k < 9; k++) { ctx.beginPath(); ctx.moveTo(x0 + k * c, y0); ctx.lineTo(x0 + k * c, y0 + S); ctx.moveTo(x0, y0 + k * c); ctx.lineTo(x0 + S, y0 + k * c); ctx.stroke(); }
    ctx.strokeStyle = '#1b2547'; ctx.lineWidth = 2.5; for (const k of [0, 3, 6, 9]) { ctx.beginPath(); ctx.moveTo(x0 + k * c, y0); ctx.lineTo(x0 + k * c, y0 + S); ctx.moveTo(x0, y0 + k * c); ctx.lineTo(x0 + S, y0 + k * c); ctx.stroke(); }
    if (sel != null) { const sx = x0 + (sel % 9) * c, sy = y0 + Math.floor(sel / 9) * c; ctx.save(); ctx.strokeStyle = notesMode ? '#21d4c4' : '#ff9d1a'; ctx.shadowColor = ctx.strokeStyle; ctx.shadowBlur = 10 + Math.sin(t * 5) * 5; ctx.lineWidth = 3; rr(ctx, sx + 1.5, sy + 1.5, c - 3, c - 3, 5); ctx.stroke(); ctx.restore(); }
    drawParts(ctx);
    // number pad
    const py = y0 + S + 16, bw = Math.min(54, (G.W - 20) / 9 - 4), gap = 4, tw = 9 * bw + 8 * gap, px = (G.W - tw) / 2;
    for (let v = 1; v <= 9; v++) { const left = 9 - val.filter((x, i) => x === v && x === sol[i]).length;
      if (left === 0) { ctx.globalAlpha = 0.3; } btn(ctx, px + (v - 1) * (bw + gap), py, bw, 52, String(v), () => enter(v), notesMode ? '#3a4a7a' : '#3d5bd6'); ctx.globalAlpha = 1;
      text(ctx, left ? String(left) : '', px + (v - 1) * (bw + gap) + bw - 8, py + 10, 9, 'rgba(255,255,255,.6)', 'center', 700); }
    const b2 = Math.min(140, (tw - 8) / 2);
    const b3 = Math.min(110, (tw - 16) / 3);
    btn(ctx, G.W / 2 - b3 * 1.5 - 6, py + 62, b3, 40, notesMode ? 'Notes: ON' : 'Notes: off', () => notesMode = !notesMode, '#2a3566', notesMode);
    btn(ctx, G.W / 2 - b3 / 2, py + 62, b3, 40, 'Hint ×' + hints, hint, hints ? '#6a3fd6' : '#2a3566');
    btn(ctx, G.W / 2 + b3 / 2 + 6, py + 62, b3, 40, 'Erase', () => enter(0));
    if (streak >= 2) text(ctx, 'Streak ' + streak, x0 + S - 4, py - 6 - 0, 11, PAL.yel, 'right', 800);
  },
});
