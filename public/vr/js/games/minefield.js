// Mine Field — clear the field without touching a mine. First dig is always safe.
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

const SIZES = [{ n: 'Small', c: 9, r: 9, m: 10 }, { n: 'Medium', c: 12, r: 12, m: 24 }, { n: 'Large', c: 14, r: 18, m: 40 }];
const NUMC = ['', '#3d7bff', '#2e9e44', '#e53935', '#6a3dc9', '#b3541e', '#00838f', '#222', '#777'];
let phase, cfg, C, R, mine, rev, flag, num, first, t0, secs, mode, cur, press, L, hitCell, endT, shake, popT, pickI = 0, scouts = 3, scoutCell = -1, scoutT = 0, GG;
function setup(i) { cfg = SIZES[i]; C = cfg.c; R = cfg.r; const n = C * R; mine = new Uint8Array(n); rev = new Uint8Array(n); flag = new Uint8Array(n); num = new Uint8Array(n); popT = new Float32Array(n).fill(1); first = true; secs = 0; t0 = 0; phase = 'play'; scouts = 3; scoutCell = -1; GG && GG.fx.sfx('select'); cur = [Math.floor(R / 2), Math.floor(C / 2)]; hitCell = -1; }
const nb = i => { const r = Math.floor(i / C), c = i % C, o = []; for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) { if (!dr && !dc) continue; const rr2 = r + dr, cc = c + dc; if (rr2 >= 0 && rr2 < R && cc >= 0 && cc < C) o.push(rr2 * C + cc); } return o; };
function plant(safe) { const ban = new Set([safe, ...nb(safe)]); let k = 0; while (k < cfg.m) { const i = Math.floor(Math.random() * C * R); if (mine[i] || ban.has(i)) continue; mine[i] = 1; k++; } for (let i = 0; i < C * R; i++) num[i] = nb(i).filter(j => mine[j]).length; }
const cx = i => L.x0 + (i % C + 0.5) * L.c, cy = i => L.y0 + (Math.floor(i / C) + 0.5) * L.c;
function dig(i) {
  if (phase !== 'play' || flag[i]) return;
  if (first) { plant(i); first = false; t0 = performance.now(); }
  if (rev[i]) { // chord
    if (num[i] && nb(i).filter(j => flag[j]).length === num[i]) nb(i).forEach(j => { if (!rev[j] && !flag[j]) open(j); });
  } else open(i);
  if (phase === 'play' && rev.reduce((a, b) => a + b, 0) === C * R - cfg.m) win();
}
function open(i) {
  if (phase !== 'play') return;
  if (mine[i]) { lose(i); return; }
  const q = [i]; let d = 0;
  while (q.length) { const j = q.shift(); if (rev[j] || flag[j]) continue; rev[j] = 1; popT[j] = -d * 0.012; d++; if (!num[j]) nb(j).forEach(k => { if (!rev[k]) q.push(k); }); }
  if (L && d > 8) { burst(cx(i), cy(i), '#e8c78a', 10, 120); GG.fx.sfx('coin'); GG.fx.pop('+' + d, cx(i), cy(i) - 10, '#ffd23f'); if (d > 25) GG.fx.combo(Math.min(9, Math.floor(d / 10))); } else if (GG) GG.fx.sfx('tap');
}
// Scout: safely reveal one hidden safe square next to the cleared area (3 per field)
function scout() { if (phase !== 'play' || first || scouts <= 0) return; const cand = []; for (let i = 0; i < C * R; i++) if (!rev[i] && !mine[i] && !flag[i] && nb(i).some(j => rev[j])) cand.push(i); if (!cand.length) return; const i = cand[Math.floor(Math.random() * cand.length)]; scouts--; scoutCell = i; scoutT = 1.2; cur = [Math.floor(i / C), i % C]; open(i); GG.fx.sfx('power'); GG.fx.burst(cx(i), cy(i), '#7fe6ff', 14); GG.fx.pop('SCOUT', cx(i), cy(i) - 14, '#7fe6ff'); if (rev.reduce((a, b) => a + b, 0) === C * R - cfg.m) win(); }
function toggleFlag(i) { if (phase !== 'play' || rev[i]) return; flag[i] ^= 1; popT[i] = 0; navigator.vibrate && navigator.vibrate(12); GG && GG.fx.sfx(flag[i] ? 'select' : 'tap'); }
function lose(i) { phase = 'boom'; hitCell = i; endT = 0; shake = 0.5; for (let j = 0; j < C * R; j++) if (mine[j]) rev[j] = 1; if (L) { burst(cx(i), cy(i), '#ff7a1a', 30, 320); burst(cx(i), cy(i), '#ffd23f', 20, 220); } GG.fx.sfx('boom'); GG.fx.shake(1.4); GG.fx.flash('#ff5a1a', 0.45); GG.fx.buzz(200); }
function win() { phase = 'won'; endT = 0; secs = (performance.now() - t0) / 1000; for (let j = 0; j < C * R; j++) if (mine[j]) flag[j] = 1; if (L) for (let k = 0; k < 6; k++) burst(L.x0 + Math.random() * C * L.c, L.y0 + Math.random() * R * L.c, ['#3fd65a', '#ffd23f', '#21d4c4'][k % 3], 14, 220); GG.fx.sfx('power'); GG.fx.flash('#3fd65a', 0.25); }
const cellAt = (x, y) => { if (!L || phase !== 'play') return -1; const c = Math.floor((x - L.x0) / L.c), r = Math.floor((y - L.y0) / L.c); return r >= 0 && r < R && c >= 0 && c < C ? r * C + c : -1; };
function drawMine(ctx, x, y, s, t) {
  ctx.strokeStyle = '#1b1b24'; ctx.lineWidth = Math.max(2, s * 0.1); ctx.beginPath(); for (let k = 0; k < 4; k++) { const a = k * Math.PI / 4; ctx.moveTo(x - Math.cos(a) * s * 0.42, y - Math.sin(a) * s * 0.42); ctx.lineTo(x + Math.cos(a) * s * 0.42, y + Math.sin(a) * s * 0.42); } ctx.stroke();
  const g = ctx.createRadialGradient(x - s * 0.1, y - s * 0.1, 1, x, y, s * 0.3); g.addColorStop(0, '#666'); g.addColorStop(1, '#111'); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, s * 0.28, 0, 7); ctx.fill();
  ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(x - s * 0.09, y - s * 0.09, s * 0.06, 0, 7); ctx.fill();
}
function drawFlag(ctx, x, y, s, t, k) {
  ctx.fillStyle = 'rgba(0,0,0,.25)'; ctx.beginPath(); ctx.ellipse(x, y + s * 0.3, s * 0.2, s * 0.06, 0, 0, 7); ctx.fill();
  ctx.fillStyle = '#5b3a1a'; ctx.fillRect(x - s * 0.03, y - s * 0.32, s * 0.06, s * 0.62);
  const w = Math.sin(t * 6 + k) * s * 0.04; ctx.fillStyle = '#ff3b4f'; ctx.beginPath(); ctx.moveTo(x + s * 0.03, y - s * 0.32); ctx.quadraticCurveTo(x + s * 0.2, y - s * 0.25 + w, x + s * 0.34, y - s * 0.18); ctx.quadraticCurveTo(x + s * 0.2, y - s * 0.12 - w, x + s * 0.03, y - s * 0.04); ctx.fill();
}
const fmt = s => s;
game2d({
  id: 'minefield', title: 'Mine Field',
  keys: '[Arrows] move · [Space] dig · [F] / [E] flag · [Q] dig/flag mode · [H] scout', howto: 'Dig every safe square. Numbers tell how many mines touch that square. Long-press, right-click or switch to Flag mode to mark a mine. Tap a number whose flags are all placed to dig around it. Faster wins score more. You get 3 Scouts per field (H or the Scout button) that safely uncover a square next to the cleared area.',
  start(G) { GG = G; phase = 'pick'; pickI = 0; parts = []; shake = 0; mode = 'dig'; cfg = null; G.setScore(0); window.__dbg = { get phase() { return phase; }, get L() { return L; }, get C() { return C; }, get R() { return R; }, setup: i => setup(i), mines: () => mine && [...mine], rev: () => rev && rev.reduce((a, b) => a + b, 0), get cur() { return cur; }, get flags() { return flag && flag.reduce((a, b) => a + b, 0); }, get pickI() { return pickI; }, get scouts() { return scouts; }, dig: i => dig(i), flag: i => toggleFlag(i) }; },
  init(G) {
    addEventListener('contextmenu', e => e.preventDefault());
    G.onDown((x, y, e) => { if (phase !== 'play') return; const i = cellAt(x, y); if (i < 0) { press = null; return; } if (e && e.button === 2) { toggleFlag(i); press = null; return; } press = { i, t: performance.now(), x, y, done: false }; });
    G.onMove((x, y) => { if (press && Math.hypot(x - press.x, y - press.y) > 14) press = null; });
    G.onUp((x, y) => { if (!press) return; const p = press; press = null; if (p.done) return; cur = [Math.floor(p.i / C), p.i % C]; if (mode === 'flag' && !rev[p.i]) toggleFlag(p.i); else dig(p.i); });
    G.onTap((x, y) => { hitBtn(x, y); });
    G.onPress(k => { if (phase === 'pick') { if (k === 'up' || k === 'left') pickI = (pickI + 2) % 3; else if (k === 'down' || k === 'right') pickI = (pickI + 1) % 3; else if (k === 'act') setup(pickI); if (k !== 'act') G.fx.sfx('tap'); return; }
      if (phase !== 'play') return; if (k === 'use') return toggleFlag(cur[0] * C + cur[1]); if (k === 'alt') { mode = mode === 'dig' ? 'flag' : 'dig'; G.fx.sfx('tap'); return; } const d = { left: [0, -1], right: [0, 1], up: [-1, 0], down: [1, 0] }[k]; if (d) { cur = [Math.max(0, Math.min(R - 1, cur[0] + d[0])), Math.max(0, Math.min(C - 1, cur[1] + d[1]))]; } else if (k === 'act') { if (mode === 'flag' && !rev[cur[0] * C + cur[1]]) toggleFlag(cur[0] * C + cur[1]); else dig(cur[0] * C + cur[1]); } });
  },
  onKey(G, e) { if (phase === 'pick' && /^Digit[123]$/.test(e.code)) setup(+e.code[5] - 1); if (phase === 'play' && e.code === 'KeyH') scout(); },
  update(G, dt) {
    stepParts(dt); shake = Math.max(0, shake - dt); scoutT = Math.max(0, scoutT - dt);
    if (popT) for (let i = 0; i < popT.length; i++) if (popT[i] < 1) popT[i] = Math.min(1, popT[i] + dt * 5);
    if (phase === 'play' && !first) { secs = (performance.now() - t0) / 1000; G.setScore(Math.floor(secs), Math.floor(secs) + 's'); }
    if (press && !press.done && performance.now() - press.t > 380) { press.done = true; toggleFlag(press.i); }
    if (phase === 'boom' || phase === 'won') { endT += dt; if (endT > 1.6 && G.state === 'play') { if (phase === 'won') { const sc = Math.round(cfg.m * 600 / Math.max(10, secs)); G.over(sc, `Field cleared in ${Math.round(secs)}s!`); } else G.over(0, 'Boom! You hit a mine'); } }
  },
  draw(G, ctx, t) {
    bgGrad(ctx, G, '#13361f', '#0b1a2a', t, '#9fe870'); btns = [];
    if (!phase) return;
    if (phase === 'pick') {
      text(ctx, 'Choose a field', G.W / 2, G.top + 60, 26, PAL.text, 'center', 900);
      SIZES.forEach((s, i) => { const w = Math.min(300, G.W - 60), y = G.top + 110 + i * 84, pul = i === pickI ? Math.sin(t * 5) * 3 : 0; if (i === pickI) { ctx.save(); ctx.shadowColor = PAL.yel; ctx.shadowBlur = 18; ctx.strokeStyle = PAL.yel; ctx.lineWidth = 3; rr(ctx, (G.W - w) / 2 - 5 - pul, y - 5 - pul, w + 10 + pul * 2, 76 + pul * 2, 14); ctx.stroke(); ctx.restore(); } btn(ctx, (G.W - w) / 2, y, w, 66, `${i + 1}  ${s.n} · ${s.c}×${s.r} · ${s.m} mines`, () => setup(i), ['#2e7d32', '#c77700', '#b3261e'][i]); });
      for (let k = 0; k < 3; k++) drawFlag(ctx, G.W / 2 - 60 + k * 60, G.top + 400, 60, t, k);
      return;
    }
    const top = G.top + 50, avH = G.H - top - 76, c = Math.floor(Math.min((G.W - 16) / C, avH / R, 44));
    const x0 = Math.round((G.W - c * C) / 2) + (shake ? Math.sin(t * 70) * 6 * shake : 0), y0 = Math.round(top + (avH - c * R) / 2); L = { x0, y0, c };
    const left = cfg.m - flag.reduce((a, b) => a + b, 0);
    drawMine(ctx, G.W / 2 - 80, G.top + 22, 26, t); text(ctx, String(left), G.W / 2 - 58, G.top + 22, 20, PAL.text, 'left', 900);
    text(ctx, (first ? 0 : Math.floor(secs)) + 's', G.W / 2 + 60, G.top + 22, 20, PAL.yel, 'center', 900);
    glowPanel(ctx, x0 - 6, y0 - 6, c * C + 12, c * R + 12, '#2a4a2a', 12);
    for (let i = 0; i < C * R; i++) {
      const x = x0 + (i % C) * c, y = y0 + Math.floor(i / C) * c, r = Math.floor(i / C), col = i % C;
      if (rev[i] && popT[i] > 0.5) {
        ctx.fillStyle = (r + col) % 2 ? '#e8cf9a' : '#dcc08a'; if (i === hitCell) ctx.fillStyle = '#ff5a4a'; ctx.fillRect(x, y, c, c);
        if (mine[i]) drawMine(ctx, x + c / 2, y + c / 2, c, t);
        else if (num[i]) text(ctx, String(num[i]), x + c / 2, y + c / 2 + 1, c * 0.58, NUMC[num[i]], 'center', 900);
      } else {
        const s = rev[i] ? Math.min(1, Math.max(0, 1 - popT[i] * 2)) : 1, o = (c - c * s) / 2;
        if (rev[i]) { ctx.fillStyle = (r + col) % 2 ? '#e8cf9a' : '#dcc08a'; ctx.fillRect(x, y, c, c); }
        if (s > 0) { block(ctx, x + 1 + o, y + 1 + o, (c - 2) * s, (c - 2) * s, (r + col) % 2 ? '#4caf50' : '#5cbf55', c * 0.16); if (s === 1 && c > 18 && (i * 7) % 5 < 2) { const sw = Math.sin(t * 2 + i) * c * 0.04; ctx.strokeStyle = '#8ee07a'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(x + c * 0.3, y + c * 0.72); ctx.lineTo(x + c * 0.26 + sw, y + c * 0.52); ctx.moveTo(x + c * 0.36, y + c * 0.72); ctx.lineTo(x + c * 0.4 + sw, y + c * 0.48); ctx.stroke(); } }
        if (flag[i] && !rev[i]) { const b = popT[i] < 1 ? 1 + Math.sin(popT[i] * Math.PI) * 0.4 : 1; drawFlag(ctx, x + c / 2, y + c / 2, c * b, t, i); }
      }
      if (phase === 'won' && mine[i]) drawFlag(ctx, x + c / 2, y + c / 2, c, t, i);
    }
    if (matchMedia('(hover:hover)').matches && phase === 'play') { const pu = 1 + Math.sin(t * 6) * 1.2; ctx.save(); ctx.shadowColor = PAL.yel; ctx.shadowBlur = 10; ctx.strokeStyle = mode === 'flag' ? '#ff6b7a' : PAL.yel; ctx.lineWidth = 3; rr(ctx, x0 + cur[1] * c + 1 - pu, y0 + cur[0] * c + 1 - pu, c - 2 + pu * 2, c - 2 + pu * 2, 7); ctx.stroke(); ctx.restore(); }
    if (scoutT > 0 && scoutCell >= 0) { ctx.globalAlpha = scoutT / 1.2; ctx.strokeStyle = '#7fe6ff'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(cx(scoutCell), cy(scoutCell), c * (1.6 - scoutT), 0, 7); ctx.stroke(); ctx.globalAlpha = 1; }
    if (press && !press.done) { const k = Math.min(1, (performance.now() - press.t) / 380); ctx.strokeStyle = '#fff'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(cx(press.i), cy(press.i), c * 0.45, -Math.PI / 2, -Math.PI / 2 + k * 6.283); ctx.stroke(); }
    drawParts(ctx);
    const bw = Math.min(120, (G.W - 40) / 3); btn(ctx, G.W / 2 - bw * 1.5 - 8, G.H - 64, bw, 42, 'Dig', () => mode = 'dig', '#2a3566', mode === 'dig'); btn(ctx, G.W / 2 - bw / 2, G.H - 64, bw, 42, 'Flag', () => mode = 'flag', '#2a3566', mode === 'flag'); btn(ctx, G.W / 2 + bw / 2 + 8, G.H - 64, bw, 42, 'Scout ×' + scouts, () => scout(), scouts && !first ? '#1f6f8b' : '#333a55');
  },
});
