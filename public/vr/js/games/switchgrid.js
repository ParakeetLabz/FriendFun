// Switch Grid — tap a lamp to flip it and its four neighbours. Switch every lamp off.
import { game2d, block, rr, text, shade, PAL, randi, shuffle } from '../vr2d.js?v=1';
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

let N, on, level, moves, par, score, banner, L, flip, cur, hintCell, hints, ripple, streak = 0, lvT = 0, G2, kbUsed = 0;
function sizeFor(lv) { return lv <= 2 ? 3 : lv <= 5 ? 4 : lv <= 9 ? 5 : lv <= 14 ? 6 : 7; }
function press(i, real = true) { const r = Math.floor(i / N), c = i % N; for (const [dr, dc] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) { const a = r + dr, b = c + dc; if (a >= 0 && a < N && b >= 0 && b < N) { on[a * N + b] ^= 1; if (real) flip[a * N + b] = 0; } } }
function load(lv) { level = lv; lvT = 0; N = sizeFor(lv); on = new Uint8Array(N * N); flip = new Float32Array(N * N).fill(1); moves = 0; banner = null; hintCell = -1; ripple = [];
  const k = Math.min(Math.floor(N * N / 2), 2 + lv); do { on.fill(0); shuffle([...Array(N * N).keys()]).slice(0, k).forEach(i => press(i, false)); } while (!on.some(v => v)); par = k; cur = Math.floor(N * N / 2); }
function solve() { // GF(2) Gaussian elimination: find presses that clear the board
  const n = N * N, M = []; for (let i = 0; i < n; i++) { const row = new Uint8Array(n + 1); const r = Math.floor(i / N), c = i % N;
    for (const [dr, dc] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) { const a = r + dr, b = c + dc; if (a >= 0 && a < N && b >= 0 && b < N) row[a * N + b] = 1; } row[n] = on[i]; M.push(row); }
  const piv = []; let rI = 0; for (let col = 0; col < n && rI < n; col++) { let p = -1; for (let k = rI; k < n; k++) if (M[k][col]) { p = k; break; } if (p < 0) continue; [M[rI], M[p]] = [M[p], M[rI]];
    for (let k = 0; k < n; k++) if (k !== rI && M[k][col]) for (let j = col; j <= n; j++) M[k][j] ^= M[rI][j]; piv.push(col); rI++; }
  const x = new Uint8Array(n); piv.forEach((col, k) => x[col] = M[k][n]); return x; }
function tapCell(i) { if (banner || i < 0) return; press(i); moves++; G2 && G2.fx.sfx('tap'); hintCell = -1; const r = Math.floor(i / N), c = i % N; ripple.push({ r, c, t: 0 });
  if (!on.some(v => v)) { let pts = 100 + N * 20 + Math.max(0, 60 - Math.max(0, moves - par) * 10); const atPar = moves <= par; streak = atPar ? streak + 1 : 0;
    const fast = lvT < 4 + N * 2 ? 40 : 0; pts += fast + (atPar ? 20 * streak : 0); score += pts; window.__vr.setScore(score); banner = { t: 0, pts, fast, atPar };
    if (G2) { G2.fx.sfx('power'); G2.fx.flash('#ffd23f', 0.18); G2.fx.shake(0.4); if (atPar && streak > 1) G2.fx.combo(streak); if (fast) G2.fx.toast('Speed bonus +40'); }
    if (L) for (let k = 0; k < 6; k++) burst(L.x0 + Math.random() * N * L.c, L.y0 + Math.random() * N * L.c, ['#ffd23f', '#21d4c4', '#ff4f9a'][k % 3], 14, 220); } }
function lamp(ctx, x, y, w, lit, k, tm, i) {
  const s = k < 1 ? Math.abs(Math.cos(k * Math.PI)) * 0.25 + 0.75 : 1, ww = w * s, o = (w - ww) / 2; x += o; y += o;
  const showLit = k < 0.5 ? !lit : lit;
  if (showLit) { ctx.save(); ctx.shadowColor = 'rgba(255,200,60,.9)'; ctx.shadowBlur = ww * 0.45; block(ctx, x, y, ww, ww, '#ffc93c', ww * 0.22); ctx.restore();
    const g = ctx.createRadialGradient(x + ww / 2, y + ww * 0.42, 1, x + ww / 2, y + ww / 2, ww * 0.5); g.addColorStop(0, 'rgba(255,255,230,.95)'); g.addColorStop(1, 'rgba(255,200,60,0)'); ctx.fillStyle = g; rr(ctx, x, y, ww, ww * 0.9, ww * 0.22); ctx.fill();
    ctx.fillStyle = '#7a4a00'; const bl = Math.sin(tm * 2 + i) > 0.96 ? 0.2 : 1; for (const d of [-1, 1]) { ctx.beginPath(); ctx.ellipse(x + ww / 2 + d * ww * 0.16, y + ww * 0.42, ww * 0.05, ww * 0.08 * bl, 0, 0, 7); ctx.fill(); }
    ctx.strokeStyle = '#7a4a00'; ctx.lineWidth = Math.max(1.5, ww * 0.04); ctx.beginPath(); ctx.arc(x + ww / 2, y + ww * 0.53, ww * 0.1, 0.2, Math.PI - 0.2); ctx.stroke(); }
  else { block(ctx, x, y, ww, ww, '#27346b', ww * 0.22); ctx.fillStyle = 'rgba(160,180,255,.25)'; for (const d of [-1, 1]) { ctx.fillRect(x + ww / 2 + d * ww * 0.16 - ww * 0.06, y + ww * 0.42, ww * 0.12, ww * 0.03); } }
}
function useHint(G) { if (banner) return; const x = solve(); const i = x.findIndex(v => v); if (i >= 0) { hintCell = i; cur = i; score = Math.max(0, score - 30); G.setScore(score); G.fx.sfx('select'); } }
game2d({
  id: 'switchgrid', title: 'Switch Grid',
  keys: '[Arrows] / [WASD] move cursor · [Space] / [Enter] flip · [H] hint · [N] new grid · [X] end run',
  howto: 'Tapping a lamp flips it AND its four neighbours. Switch every lamp off to clear the level. Each level is beatable within par; Hint shows one press (−30 pts). Grids grow from 3×3 to 7×7. Clear fast for a speed bonus, and within par to build a par streak. Keys: arrows + Space, H hint, N new grid.',
  start(G) { G2 = G; score = 0; hints = 0; streak = 0; parts = []; load(1); G.setScore(0);
    window.__dbg = { get level() { return level; }, get N() { return N; }, get lit() { return on.reduce((a, b) => a + b, 0); }, get moves() { return moves; }, get L() { return L; }, get cur() { return cur; }, get kb() { return kbUsed; }, sol: () => [...solve()], tapCell }; },
  init(G) {
    G.onTap((x, y) => { if (hitBtn(x, y) || !L) return; const c = Math.floor((x - L.x0) / L.c), r = Math.floor((y - L.y0) / L.c); if (r >= 0 && r < N && c >= 0 && c < N) { cur = r * N + c; tapCell(cur); } });
    G.onPress(k => { if (!on) return; const d = { left: [0, -1], right: [0, 1], up: [-1, 0], down: [1, 0] }[k]; if (d) { const r = Math.max(0, Math.min(N - 1, Math.floor(cur / N) + d[0])), c = Math.max(0, Math.min(N - 1, cur % N + d[1])); cur = r * N + c; kbUsed++; G.fx.sfx('step'); } else if (k === 'act') { kbUsed++; tapCell(cur); } });
  },
  onKey(G, e) { if (e.code === 'KeyH') useHint(G); if (e.code === 'KeyN' && !banner) { load(level); G.fx.sfx('select'); } if (e.code === 'KeyX') G.over(score, `Reached level ${level}`); },
  update(G, dt) { stepParts(dt); if (!banner) lvT += dt; if (flip) for (let i = 0; i < flip.length; i++) if (flip[i] < 1) flip[i] = Math.min(1, flip[i] + dt * 5);
    ripple.forEach(r => r.t += dt * 2); ripple = ripple.filter(r => r.t < 1);
    if (banner) { banner.t += dt; if (banner.t > 1.6) load(level + 1); } },
  draw(G, ctx, tm) {
    bgGrad(ctx, G, '#0b1440', '#1c0d33', tm, '#ffd23f'); btns = [];
    for (let i = 0; i < 40; i++) { const x = (i * 97.3) % G.W, y = (i * 53.7 + i * i * 3.1) % G.H, a = 0.25 + 0.25 * Math.sin(tm * 2 + i * 1.7); ctx.fillStyle = `rgba(255,240,200,${a})`; ctx.fillRect(x, y, 2, 2); }
    if (!on) return;
    const S = Math.min(G.W - 30, G.H - G.top - 170, 480), c = S / N, x0 = (G.W - S) / 2, y0 = G.top + 60 + (G.H - G.top - 170 - S) / 2; L = { x0, y0, c };
    text(ctx, `Level ${level} · ${N}×${N}`, G.W / 2, G.top + 14, 16, PAL.text, 'center', 900);
    text(ctx, `Moves ${moves} · par ${par} · lit ${on.reduce((a, b) => a + b, 0)}`, G.W / 2, G.top + 36, 13, moves > par ? PAL.muted : PAL.cool, 'center', 700);
    glowPanel(ctx, x0 - 10, y0 - 10, S + 20, S + 20, '#151d4a', 18);
    const pad = c * 0.08;
    for (let i = 0; i < N * N; i++) { const r = Math.floor(i / N), cc = i % N; lamp(ctx, x0 + cc * c + pad, y0 + r * c + pad, c - pad * 2, !!on[i], flip[i], tm, i);
      if (i === hintCell) { ctx.strokeStyle = `rgba(33,212,196,${0.6 + 0.4 * Math.sin(tm * 8)})`; ctx.lineWidth = 3; rr(ctx, x0 + cc * c + 2, y0 + r * c + 2, c - 4, c - 4, c * 0.2); ctx.stroke(); }
      if (i === cur && matchMedia('(hover:hover)').matches) { const pr = 0.5 + 0.5 * Math.sin(tm * 6); ctx.save(); ctx.shadowColor = '#ff7a1a'; ctx.shadowBlur = 12; ctx.strokeStyle = '#ff7a1a'; ctx.lineWidth = 3 + pr; rr(ctx, x0 + cc * c + 1, y0 + r * c + 1, c - 2, c - 2, c * 0.2); ctx.stroke(); ctx.restore();
        ctx.strokeStyle = `rgba(255,122,26,${0.35 + 0.2 * pr})`; ctx.lineWidth = 2; ctx.setLineDash([5, 4]);
        for (const [dr, dc] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const a = r + dr, b = cc + dc; if (a >= 0 && a < N && b >= 0 && b < N) { rr(ctx, x0 + b * c + 4, y0 + a * c + 4, c - 8, c - 8, c * 0.18); ctx.stroke(); } } ctx.setLineDash([]); } }
    for (const rp of ripple) { ctx.strokeStyle = `rgba(255,230,140,${1 - rp.t})`; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(x0 + (rp.c + 0.5) * c, y0 + (rp.r + 0.5) * c, c * (0.3 + rp.t * 1.4), 0, 7); ctx.stroke(); }
    drawParts(ctx);
    const bw = Math.min(110, (G.W - 40) / 3), by = G.H - 70;
    btn(ctx, G.W / 2 - bw * 1.5 - 8, by, bw, 40, 'Hint −30', () => useHint(G));
    btn(ctx, G.W / 2 - bw / 2, by, bw, 40, 'New grid', () => { if (!banner) load(level); });
    btn(ctx, G.W / 2 + bw / 2 + 8, by, bw, 40, 'End run', () => G.over(score, `Reached level ${level}`), '#5a2a3a');
    if (banner) { const s = Math.min(1, banner.t * 4); ctx.save(); ctx.translate(G.W / 2, y0 + S / 2); ctx.scale(s, s); glowPanel(ctx, -120, -42, 240, 84, '#21d4c4', 16); text(ctx, 'Lights out!', 0, -12, 26, '#04201d', 'center', 900); text(ctx, `+${banner.pts} pts · ${moves} moves${banner.fast ? ' · FAST' : ''}${banner.atPar ? ' · PAR' : ''}`, 0, 18, 15, '#04201d', 'center', 800); ctx.restore(); }
  },
});
