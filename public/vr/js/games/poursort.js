// Pour Sort — pour coloured layers between tubes until every tube holds a single colour.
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

const CAP = 4;
const COLS = ['#ff4f5e', '#3d7bff', '#3fd65a', '#ffd23f', '#b05cff', '#ff8a1a', '#21d4c4', '#ff7fc8', '#8a5a2b', '#e8eef9'];
let hintMv = null, streak = 0, tubes, level, sel, cur, hist, moves, score, banner, L, anim, extra, lvStart, stuck;
const top = t => t[t.length - 1];
const run = t => { let n = 0; for (let i = t.length - 1; i >= 0 && t[i] === top(t); i--) n++; return n; };
const can = (a, b) => a !== b && tubes[a].length && tubes[b].length < CAP && (!tubes[b].length || top(tubes[b]) === top(tubes[a]));
const doneTube = t => !t.length || (t.length === CAP && t.every(v => v === t[0]));
function solvable(ts) {
  const seen = new Set(); let budget = 40000;
  const keyOf = s => s.map(t => t.join('')).sort().join('|');
  const rec = s => { if (s.every(doneTube)) return true; if (--budget < 0) return false; const k = keyOf(s); if (seen.has(k)) return false; seen.add(k);
    for (let a = 0; a < s.length; a++) { const A = s[a]; if (!A.length || doneTube(A)) continue; const ra = run(A);
      for (let b = 0; b < s.length; b++) { if (a === b) continue; const B = s[b]; if (B.length >= CAP || (B.length && top(B) !== top(A))) continue; if (!B.length && ra === A.length) continue;
        const n = Math.min(ra, CAP - B.length); const ns = s.map(t => t.slice()); for (let i = 0; i < n; i++) ns[b].push(ns[a].pop()); if (rec(ns)) return true; } }
    return false; };
  return rec(ts.map(t => t.slice()));
}
function gen(lv) {
  const nc = Math.min(9, 2 + Math.ceil(lv / 2)), empt = 2;
  for (let tries = 0; tries < 60; tries++) { const pool = []; for (let c = 0; c < nc; c++) for (let k = 0; k < CAP; k++) pool.push(c); shuffle(pool);
    const ts = []; for (let i = 0; i < nc; i++) ts.push(pool.slice(i * CAP, i * CAP + CAP)); for (let i = 0; i < empt; i++) ts.push([]);
    if (ts.some(t => t.length && doneTube(t))) continue; if (solvable(ts)) return ts; }
  return null;
}
function load(lv) { level = lv; let ts = gen(lv); while (!ts) ts = gen(lv); tubes = ts; sel = null; cur = 0; hist = []; moves = 0; banner = null; anim = null; extra = false; stuck = false; lvStart = JSON.stringify(ts); }
function pour(a, b) {
  if (!can(a, b) || banner) return false;
  hist.push(JSON.stringify(tubes)); const n = Math.min(run(tubes[a]), CAP - tubes[b].length), col = top(tubes[a]);
  for (let i = 0; i < n; i++) tubes[b].push(tubes[a].pop()); moves++; anim = { a, b, col, t: 0, n }; sel = null; hintMv = null;
  const V = window.__vr; V.fx.sfx('dash');
  if (doneTube(tubes[b]) && tubes[b].length) { anim.fin = b; streak++; V.fx.sfx('coin'); const bonus = 10 * streak; score += bonus; V.setScore(score); if (L) V.fx.pop('+' + bonus, L.pos[b].x + L.w / 2, L.pos[b].y - 20, '#ffd23f'); if (streak > 1) V.fx.combo(streak); } else streak = 0;
  if (tubes.every(doneTube)) { const pts = 100 + level * 20 + Math.max(0, 60 - moves * 2); score += pts; window.__vr.setScore(score); banner = { t: 0, pts }; V.fx.sfx('power'); V.fx.flash('#3fd65a', 0.2); V.fx.shake(0.4); }
  else stuck = !tubes.some((_, i) => tubes.some((__, j) => can(i, j) && !(tubes[j].length === 0 && run(tubes[i]) === tubes[i].length)));
  return true;
}
function undo() { const h = hist.pop(); if (!h || banner) return; tubes = JSON.parse(h); moves++; sel = null; stuck = false; streak = 0; window.__vr.fx.sfx('tap'); }
function findHint() { for (let i = 0; i < tubes.length; i++) for (let j = 0; j < tubes.length; j++) if (can(i, j) && !doneTube(tubes[i]) && !(tubes[j].length === 0 && run(tubes[i]) === tubes[i].length)) return [i, j]; return null; }
function restartLv() { if (!banner) { tubes = JSON.parse(lvStart); hist = []; moves = 0; sel = null; extra = false; stuck = false; streak = 0; } }
function addTube() { if (extra || banner) return; extra = true; tubes.push([]); score = Math.max(0, score - 40); window.__vr.setScore(score); stuck = false; }
function tap(i) { if (banner || i == null) return; cur = i; if (sel == null) { if (tubes[i].length && !doneTube(tubes[i])) sel = i; else if (tubes[i].length) sel = i; } else if (sel === i) sel = null; else if (!pour(sel, i)) { sel = tubes[i].length ? i : null; } }
function tubePos(i) { return L.pos[i]; }
function drawTube(ctx, x, y, w, h, t, i, tm) {
  const lift = i === sel ? -h * 0.12 : 0; y += lift;
  ctx.fillStyle = 'rgba(0,0,0,.25)'; ctx.beginPath(); ctx.ellipse(x + w / 2, y + h - lift + 6, w * 0.55, 6, 0, 0, 7); ctx.fill();
  const seg = (h - w * 0.35) / CAP;
  ctx.save(); rr(ctx, x, y, w, h, w * 0.48); ctx.clip();
  ctx.fillStyle = 'rgba(255,255,255,.06)'; ctx.fillRect(x, y, w, h);
  t.forEach((c, k) => { const yy = y + h - (k + 1) * seg - w * 0.05; const g = ctx.createLinearGradient(x, 0, x + w, 0); g.addColorStop(0, shade(COLS[c], 0.75)); g.addColorStop(0.45, shade(COLS[c], 1.15)); g.addColorStop(1, shade(COLS[c], 0.7));
    ctx.fillStyle = g; ctx.fillRect(x, yy, w, seg + (k === 0 ? w : 0.6)); if (k === t.length - 1) { ctx.fillStyle = shade(COLS[c], 1.3); ctx.beginPath(); ctx.moveTo(x, yy + 3); for (let q = 0; q <= 8; q++) ctx.lineTo(x + w * q / 8, yy + Math.sin(tm * 4 + q * 0.9 + i) * 1.8); ctx.lineTo(x + w, yy + 4); ctx.closePath(); ctx.fill(); } });
  for (let k = 0; k < 3 && t.length; k++) { const by = y + h - ((tm * 30 + k * 37 + i * 11) % (t.length * seg)) - 6; ctx.fillStyle = 'rgba(255,255,255,.35)'; ctx.beginPath(); ctx.arc(x + w * (0.3 + 0.2 * k), by, 2, 0, 7); ctx.fill(); }
  ctx.restore();
  ctx.strokeStyle = i === sel ? '#ffd23f' : 'rgba(220,235,255,.75)'; ctx.lineWidth = 2.5; rr(ctx, x, y, w, h, w * 0.48); ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,.28)'; rr(ctx, x + w * 0.16, y + w * 0.4, w * 0.14, h * 0.6, 4); ctx.fill();
  block(ctx, x - 3, y - 6, w + 6, 10, '#c8d4ee', 4);
  if (t.length === CAP && doneTube(t)) { block(ctx, x + w * 0.18, y - 14, w * 0.64, 12, '#a0703a', 3); const s = (Math.sin(tm * 5 + i) + 1) / 2; ctx.fillStyle = `rgba(255,255,255,${s})`; ctx.beginPath(); ctx.arc(x + w * 0.8, y + h * 0.2, 2.5 + s * 1.5, 0, 7); ctx.fill(); }
  if (matchMedia('(hover:hover)').matches && i === cur) { ctx.fillStyle = '#ffd23f'; ctx.beginPath(); ctx.moveTo(x + w / 2 - 7, y + h + 16); ctx.lineTo(x + w / 2 + 7, y + h + 16); ctx.lineTo(x + w / 2, y + h + 8); ctx.fill(); }
}
game2d({
  id: 'poursort', title: 'Pour Sort',
  howto: 'Tap a tube, then tap another to pour. You can only pour onto the same colour or into an empty tube, and only while there\u2019s room. Sort every colour into its own tube! Undo is free; an extra tube costs 40 points. Keys: ◀ ▶ choose, Space picks/pours, Z = undo.',
  start(G) { score = 0; parts = []; load(1); streak = 0; hintMv = null; G.setScore(0);
    window.__dbg = { get level() { return level; }, get moves() { return moves; }, get L() { return L; }, tubes: () => JSON.parse(JSON.stringify(tubes)), pour, solve: () => { const s = tubes.map(t => t.slice()); /* cheat for tests */ const all = s.flat(); const n = s.length; tubes = []; const cnt = {}; all.forEach(c => cnt[c] = (cnt[c] || 0) + 1); Object.keys(cnt).forEach(c => tubes.push(Array(CAP).fill(+c))); while (tubes.length < n) tubes.push([]); const a = tubes.findIndex(t => t.length); const b = tubes.findIndex(t => !t.length); tubes[b].push(tubes[a].pop()); pour(b, a); }, get stuck() { return stuck; }, get cur() { return cur; }, get sel() { return sel; } }; },
  init(G) {
    G.onTap((x, y) => { if (hitBtn(x, y) || !L) return; let hit = null; L.pos.forEach((p, i) => { if (x >= p.x - 8 && x <= p.x + L.w + 8 && y >= p.y - 30 && y <= p.y + L.h + 14) hit = i; }); if (hit != null) tap(hit); else sel = null; });
    G.onPress(k => { if (!tubes) return; if (k === 'left') cur = (cur - 1 + tubes.length) % tubes.length; if (k === 'right') cur = (cur + 1) % tubes.length; if (k === 'up' || k === 'down') { const pr = L ? L.per : 5; cur = Math.max(0, Math.min(tubes.length - 1, cur + (k === 'down' ? pr : -pr))); } if (k === 'act') tap(cur); });
  },
  keys: '[←] [→] choose tube · [1] - [9] jump to tube · [Space] pick / pour · [Z] / [U] undo · [H] hint · [T] +tube · [L] restart level · [X] end run',
  onKey(G, e) { if (e.repeat) return; const c = e.code;
    if (c === 'KeyZ' || c === 'KeyU') undo(); else if (c === 'KeyL') restartLv(); else if (c === 'KeyT') addTube(); else if (c === 'KeyX') G.over(score, `Reached level ${level}`);
    else if (c === 'KeyH') { hintMv = findHint(); if (hintMv) { cur = hintMv[sel == null ? 0 : 1]; } G.fx.sfx('tap'); }
    else if (/^Digit[1-9]$/.test(c) && tubes) { const i = +c[5] - 1; if (i < tubes.length) { if (cur === i) tap(i); else cur = i; } } },
  update(G, dt) { stepParts(dt); if (anim) { anim.t += dt * 3; if (anim.t >= 1) { if (anim.fin != null && L) { const p = L.pos[anim.fin]; burst(p.x + L.w / 2, p.y, COLS[anim.col], 14, 180); } anim = null; } }
    if (banner) { banner.t += dt; if (banner.t > 1.7) load(level + 1); } },
  draw(G, ctx, tm) {
    bgGrad(ctx, G, '#0e2b4d', '#2b1446', tm, '#9fd0ff'); btns = [];
    if (!tubes) return;
    const n = tubes.length, per = n <= 6 ? n : Math.ceil(n / 2), rows = Math.ceil(n / per);
    const avW = G.W - 20, avH = G.H - G.top - 150, slot = Math.min(avW / per, 90), w = Math.min(slot * 0.62, 54), h = Math.min(w * 3.6, (avH / rows) - 40);
    const pos = []; for (let i = 0; i < n; i++) { const r = Math.floor(i / per), inRow = Math.min(per, n - r * per), c = i - r * per;
      pos.push({ x: G.W / 2 + (c - (inRow - 1) / 2) * slot - w / 2, y: G.top + 70 + r * (h + 50) + (avH - rows * (h + 50)) / 2 }); }
    L = { pos, w, h, per };
    text(ctx, `Level ${level}`, G.W / 2 - 60, G.top + 18, 16, PAL.text, 'center', 900); text(ctx, `Moves ${moves}`, G.W / 2 + 60, G.top + 18, 14, PAL.cool, 'center', 800);
    tubes.forEach((t, i) => drawTube(ctx, pos[i].x, pos[i].y, w, h, t, i, tm));
    if (matchMedia('(hover:hover)').matches) tubes.forEach((t, i) => { if (i < 9) text(ctx, String(i + 1), pos[i].x + w / 2, pos[i].y + h + 28, 11, i === cur ? PAL.yel : PAL.muted, 'center', 800); });
    if (hintMv && !banner) { const pu = 0.5 + 0.5 * Math.sin(tm * 8); hintMv.forEach((hi, k) => { const p = pos[hi]; ctx.strokeStyle = k ? `rgba(63,214,90,${pu})` : `rgba(255,210,63,${pu})`; ctx.lineWidth = 4; rr(ctx, p.x - 6, p.y - 10, w + 12, h + 16, w * 0.5); ctx.stroke(); }); }
    if (anim) { const a = pos[anim.a], b = pos[anim.b], k = anim.t; ctx.strokeStyle = COLS[anim.col]; ctx.lineWidth = w * 0.22 * (1 - Math.abs(k - 0.5)); ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(a.x + w / 2, a.y - 4); ctx.quadraticCurveTo((a.x + b.x) / 2 + w / 2, Math.min(a.y, b.y) - 60, b.x + w / 2, b.y + 4); ctx.stroke(); ctx.lineCap = 'butt'; }
    drawParts(ctx);
    if (stuck && !banner) text(ctx, 'No moves left — undo, restart or add a tube', G.W / 2, G.H - 96, 13, PAL.pink, 'center', 800);
    const bw = Math.min(88, (G.W - 50) / 4), by = G.H - 70;
    btn(ctx, G.W / 2 - bw * 2 - 12, by, bw, 40, 'Undo', undo);
    btn(ctx, G.W / 2 - bw - 4, by, bw, 40, 'Restart', restartLv);
    btn(ctx, G.W / 2 + 4, by, bw, 40, extra ? 'Used' : '+Tube', addTube, extra ? '#222a44' : '#2a3566');
    btn(ctx, G.W / 2 + bw + 12, by, bw, 40, 'End run', () => G.over(score, `Reached level ${level}`), '#5a2a3a');
    if (banner) { const s = Math.min(1, banner.t * 4); ctx.save(); ctx.translate(G.W / 2, G.H / 2); ctx.scale(s, s); glowPanel(ctx, -120, -42, 240, 84, '#3fd65a', 16); text(ctx, 'Sorted!', 0, -12, 26, '#06240c', 'center', 900); text(ctx, `+${banner.pts} pts`, 0, 18, 15, '#06240c', 'center', 800); ctx.restore(); }
  },
});
