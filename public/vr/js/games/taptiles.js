// Tap Tiles — tap only the dark tiles as the columns speed up. Every tap plays the tune.
import { game2d, block, rr, text, shade, PAL, randi } from '../vr2d.js?v=1';

const COLS = 4, KEYCOL = { KeyD: 0, KeyF: 1, KeyJ: 2, KeyK: 3, Digit1: 0, Digit2: 1, Digit3: 2, Digit4: 3, ArrowLeft: 0, ArrowDown: 1, ArrowUp: 2, ArrowRight: 3 };
const HUES = ['#3d7bff', '#b05cff', '#ff4f9a', '#21d4c4'];
let rows, nextStart, off, speed, started, score, tiles, bx, cw, rh, bottomY, topY, flash, failRow, failCol, phase, phT, holding, keysDown, pops, ac, noteI, combo;
const CHORDS = [[48, 55, 60, 64, 67], [43, 50, 55, 59, 62], [45, 52, 57, 60, 64], [41, 48, 53, 57, 60], [48, 52, 55, 60, 64], [50, 57, 62, 65, 69], [43, 47, 50, 55, 59], [48, 55, 60, 64, 72]];
const STEP = [2, 3, 4, 3, 2, 4, 3, 4, 1, 2, 3, 2, 4, 3, 2, 3];
const mtof = m => 440 * Math.pow(2, (m - 69) / 12);
function tone(f, dur, vol, type = 'triangle', delay = 0) {
  if (!ac) return; const t0 = ac.currentTime + delay, o = ac.createOscillator(), g = ac.createGain();
  o.type = type; o.frequency.value = f; g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(vol, t0 + 0.01); g.gain.exponentialRampToValueAtTime(0.0008, t0 + dur);
  o.connect(g); g.connect(ac.destination); o.start(t0); o.stop(t0 + dur + 0.05);
}
function playNote(long) {
  try { if (!ac) ac = new (window.AudioContext || window.webkitAudioContext)(); if (ac.state === 'suspended') ac.resume(); } catch (e) { return; }
  const ch = CHORDS[Math.floor(noteI / 8) % CHORDS.length], st = noteI % 16;
  tone(mtof(ch[STEP[st]] + 12), long ? 0.9 : 0.45, 0.16); tone(mtof(ch[STEP[st]] + 24), 0.25, 0.04, 'sine');
  if (st % 4 === 0) tone(mtof(ch[0] - 12), 0.8, 0.14, 'sine');
  noteI++;
}
function buzz() { if (!ac) return; tone(110, 0.5, 0.2, 'sawtooth'); tone(104, 0.5, 0.16, 'square'); }
function addRow() { const last = rows[rows.length - 1]; let col; do col = randi(0, COLS - 1); while (last && col === last.col && Math.random() < 0.6);
  const len = tiles > 25 && Math.random() < 0.16 ? 2 + (Math.random() < 0.3 ? 1 : 0) : 1;
  rows.push({ col, s: nextStart, len, hit: false, prog: 0, hue: HUES[col], gold: len === 1 && tiles > 5 && Math.random() < 0.08 }); nextStart += len; }
function layout(G) { const bw = Math.min(G.W, 460); bx = (G.W - bw) / 2; cw = bw / COLS; topY = G.top; bottomY = G.H - 22; rh = (bottomY - topY) / 4.2; }
const rowBot = r => bottomY - (r.s * rh - off), rowTop = r => rowBot(r) - r.len * rh;
function hit(G, r) {
  if (!started) started = true;
  r.hit = true; tiles++; combo++; score += 1; laneFlash[r.col] = 1; playNote(r.len > 1);
  const cx = bx + r.col * cw + cw / 2, cy = (rowTop(r) + rowBot(r)) / 2;
  if (r.gold) { score += 5; G.fx.sfx('coin'); G.fx.pop('+5', cx, cy, '#ffd23f'); G.fx.burst(cx, cy, '#ffd23f', 16); }
  if (combo % 25 === 0) { score += 10; G.fx.combo(combo); G.fx.sfx('combo'); G.fx.pop('STREAK +10', G.W / 2, topY + 60, '#21d4c4'); G.fx.flash(r.hue, 0.15); }
  G.setScore(score);
  pops.push({ x: bx + r.col * cw + cw / 2, y: (rowTop(r) + rowBot(r)) / 2, t: 0, c: r.hue });
  for (let i = 0; i < 10; i++) { const a = Math.random() * 6.28, v = 60 + Math.random() * 160; sparks.push({ x: bx + r.col * cw + cw / 2, y: Math.min(bottomY, rowBot(r)) - 20, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 80, l: 0.6, c: r.hue }); }
  if (r.len > 1) holding = r;
}
function fail(G, row, col) { if (phase !== 'play') return; phase = 'fail'; phT = 0; failRow = row; failCol = col; buzz(); G.fx.shake(1.2); G.fx.flash('#ff3b4f', 0.3); G.fx.buzz(120); }
function lowestPending() { return rows.find(r => !r.hit); }
game2d({
  id: 'taptiles', title: 'Tap Tiles', bg: '#0e1226',
  keys: '[D] [F] [J] [K] hit the 4 lanes · also [1] – [4] or [←] [↓] [↑] [→] · hold for long tiles',
  howto: 'Gold tiles are worth +5, every 25 in a row gives a streak bonus.<br>Tap only the dark tiles \u2014 never the light ones \u2014 and don\u2019t let one slip past. Hold the long tiles!<br>Keys: D F J K (or \u2190 \u2193 \u2191 \u2192) for the 4 columns.',
  init(G) {
    G.onResize = layout; keysDown = new Set();
    G.onDown((x, y) => {
      if (phase !== 'play' || x < bx || x > bx + cw * COLS || y < topY) return;
      const col = Math.floor((x - bx) / cw);
      for (const r of rows) { const b = rowBot(r), t = rowTop(r); if (y < t - 6 || y > b + 6) continue;
        if (r.col === col) { if (!r.hit) return hit(G, r); return; }
      }
      for (const r of rows) { const b = rowBot(r), t = rowTop(r); if (y >= t && y <= b && !r.hit && r.col !== col) return fail(G, { s: r.s, len: r.len }, col); }
    });
    G.onUp(() => { holding = null; });
    addEventListener('keyup', e => { keysDown.delete(e.code); if (holding && KEYCOL[e.code] === holding.col) holding = null; });
  },
  onKey(G, e) {
    const c = KEYCOL[e.code]; if (c == null || e.repeat || phase !== 'play') return; e.preventDefault(); keysDown.add(e.code);
    const r = lowestPending(); if (!r) return;
    if (r.col === c && rowTop(r) > topY - rh * 0.6) hit(G, r); else fail(G, { s: r.s, len: r.len }, c);
  },
  start(G) { G2 = G; laneFlash = [0, 0, 0, 0]; layout(G); rows = []; nextStart = 0.8; off = 0; speed = 2.4; started = false; score = 0; tiles = 0; combo = 0; flash = 0; phase = 'play'; holding = null; pops = []; noteI = 0;
    for (let i = 0; i < 8; i++) addRow(); window.__dbg = { tiles: 0, phase }; },
  update(G, dt) {
    for (let i = 0; i < 4; i++) laneFlash[i] = Math.max(0, laneFlash[i] - dt * 4);
    window.__dbg = { tiles, phase, speed: +speed.toFixed(2), rows: rows.map(r => [r.col, Math.round(rowTop(r)), Math.round(rowBot(r)), r.hit]).slice(0, 4), bx, cw };
    for (const p of pops) p.t += dt; pops = pops.filter(p => p.t < 0.4);
    for (const sp of sparks) { sp.x += sp.vx * dt; sp.y += sp.vy * dt; sp.vy += 400 * dt; sp.l -= dt; } sparks = sparks.filter(sp => sp.l > 0);
    if (phase === 'fail') { phT += dt; if (phT > 1.1 && G.state === 'play') G.over(score, 'Wrong tile!'); return; }
    if (phase === 'miss') { phT += dt; off += (failOff - off) * Math.min(1, dt * 10); if (phT > 1.1) G.over(score, 'Missed one!'); return; }
    if (!started) return;
    speed = Math.min(8.5, 2.4 + tiles * 0.035);
    off += speed * rh * dt;
    if (holding) { holding.prog = Math.min(1, (off - (holding.s * rh - (bottomY - topY) + rh)) / (holding.len * rh)); const extra = Math.floor(Math.max(0, (bottomY - rowTop(holding)) / rh - 1) * 2);
      if (extra > (holding.bonus || 0)) { score += extra - (holding.bonus || 0); holding.bonus = extra; G.setScore(score); }
      if (rowTop(holding) > bottomY) holding = null; }
    while (rows.length && rowTop(rows[0]) > bottomY + 4) { if (!rows[0].hit) { G.fx.shake(1); G.fx.flash('#ff3b4f', 0.3); const r = rows[0]; failRow = r; failCol = r.col; phase = 'miss'; phT = 0; failOff = r.s * rh - (bottomY - topY) * 0.5 + r.len * rh / 2; buzz(); return; } rows.shift(); }
    while (rows.length < 10 || rowTop(rows[rows.length - 1]) > topY - rh * 2) addRow();
  },
  draw(G, ctx, t) {
    if (!rows) layout(G);
    const bw = cw * COLS;
    const bgg = ctx.createLinearGradient(0, 0, 0, G.H); bgg.addColorStop(0, '#1a1440'); bgg.addColorStop(1, '#3a1f5c'); ctx.fillStyle = bgg; ctx.fillRect(0, 0, G.W, G.H);
    for (let i = 0; i < 40; i++) { ctx.fillStyle = `rgba(255,255,255,${0.15 + 0.25 * Math.abs(Math.sin(t * 1.5 + i))})`; ctx.fillRect((i * 89) % G.W, (i * 61 + t * 12) % G.H, 2, 2); }
    ctx.save(); ctx.shadowColor = 'rgba(0,0,0,.5)'; ctx.shadowBlur = 20; const lg = ctx.createLinearGradient(0, topY, 0, bottomY + 22); lg.addColorStop(0, '#dfe5ff'); lg.addColorStop(1, '#f7f8ff'); ctx.fillStyle = lg; ctx.fillRect(bx, topY, bw, bottomY - topY + 22); ctx.restore();
    for (let c = 1; c < COLS; c++) { ctx.fillStyle = '#c7cde6'; ctx.fillRect(bx + c * cw - 1, topY, 2, bottomY - topY + 22); }
    if (laneFlash) for (let c = 0; c < COLS; c++) if (laneFlash[c] > 0) { const lg2 = ctx.createLinearGradient(0, bottomY, 0, topY); lg2.addColorStop(0, HUES[c] + Math.round(laneFlash[c] * 120).toString(16).padStart(2, '0')); lg2.addColorStop(1, HUES[c] + '00'); ctx.fillStyle = lg2; ctx.fillRect(bx + c * cw, topY, cw, bottomY - topY + 22); }
    for (const sp of sparks) { ctx.globalAlpha = Math.max(0, sp.l); ctx.fillStyle = sp.c; ctx.fillRect(sp.x - 3, sp.y - 3, 6, 6); } ctx.globalAlpha = 1;
    if (!rows) { for (let i = 0; i < 4; i++) block(ctx, bx + ((i * 3 + 1) % 4) * cw + 3, bottomY - (i + 1) * rh + 3, cw - 6, rh - 6, '#1c2547', 10); return; }
    for (const r of rows) { const b = rowBot(r), tp = rowTop(r); if (b < topY - 2 || tp > G.H) continue;
      const x = bx + r.col * cw + 3, h = b - tp - 6;
      if (r.hit) { ctx.fillStyle = shade(r.hue, 1) + '44'; rr(ctx, x, tp + 3, cw - 6, h, 10); ctx.fill(); if (r.len > 1 && r === holding) { ctx.fillStyle = r.hue; rr(ctx, x, tp + 3 + h * (1 - Math.min(1, (bottomY - tp) / (b - tp))), cw - 6, h * Math.min(1, (bottomY - tp) / (b - tp)), 10); ctx.fill(); } continue; }
      { const tg = ctx.createLinearGradient(0, tp, 0, b); tg.addColorStop(0, '#2c3770'); tg.addColorStop(1, '#141a38'); ctx.save(); ctx.shadowColor = 'rgba(20,20,60,.45)'; ctx.shadowBlur = 8; ctx.shadowOffsetY = 4; ctx.fillStyle = tg; rr(ctx, x, tp + 3, cw - 6, h, 10); ctx.fill(); ctx.restore();
        ctx.fillStyle = 'rgba(255,255,255,.12)'; rr(ctx, x + 5, tp + 7, cw - 16, Math.min(18, h * 0.25), 7); ctx.fill(); }
      ctx.fillStyle = r.hue; rr(ctx, x + 6, b - 13, cw - 18, 5, 3); ctx.fill();
      if (r.gold) { const cx = x + (cw - 6) / 2, cy = tp + 3 + h / 2, R = Math.min(cw, h) * (0.22 + 0.03 * Math.sin(t * 8)); ctx.save(); ctx.shadowColor = '#ffd23f'; ctx.shadowBlur = 16; ctx.fillStyle = '#ffd23f'; ctx.beginPath(); for (let j = 0; j < 10; j++) { const rr2 = j % 2 ? R * 0.45 : R, a = j * Math.PI / 5 - Math.PI / 2 + t; ctx.lineTo(cx + Math.cos(a) * rr2, cy + Math.sin(a) * rr2); } ctx.closePath(); ctx.fill(); ctx.restore(); }
      if (r.len > 1) { ctx.fillStyle = 'rgba(255,255,255,.25)'; ctx.fillRect(x + cw / 2 - 5, tp + 14, 4, h - 34); text(ctx, 'HOLD', x + (cw - 6) / 2, b - 26, 12, '#cfd6ff'); }
      if (!started && r === rows[0]) text(ctx, 'TAP', x + (cw - 6) / 2, tp + h / 2, 20, PAL.yel);
    }
    if ((phase === 'fail' || phase === 'miss') && failRow) { const fr = rows.find(r => r.s === failRow.s) || failRow; const on = Math.floor(phT * 8) % 2 === 0;
      if (on) { ctx.fillStyle = '#ff3b4f'; const tp = rowTop(fr), b = rowBot(fr); rr(ctx, bx + failCol * cw + 3, tp + 3, cw - 6, b - tp - 6, 10); ctx.fill(); } }
    for (const p of pops) { ctx.strokeStyle = p.c; ctx.globalAlpha = 1 - p.t / 0.4; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(p.x, p.y, 20 + p.t * 120, 0, 7); ctx.stroke(); } ctx.globalAlpha = 1;
    { const hg = ctx.createLinearGradient(bx, 0, bx + bw, 0); hg.addColorStop(0, 'rgba(255,79,154,.6)'); hg.addColorStop(0.5, 'rgba(61,123,255,.6)'); hg.addColorStop(1, 'rgba(33,212,196,.6)'); ctx.fillStyle = hg; ctx.fillRect(bx, bottomY - 1, bw, 4); }
    if (started) text(ctx, speed.toFixed(1) + '\u00d7', bx + bw - 10, topY + 16, 13, '#6b74a0', 'right');
    if (combo > 4 && phase === 'play') text(ctx, combo + ' in a row', bx + 10, topY + 16, 13, '#6b74a0', 'left', 800);
    if (DESK) ['D', 'F', 'J', 'K'].forEach((k, c) => { const x = bx + c * cw + cw / 2, y = bottomY + 11; ctx.fillStyle = laneFlash && laneFlash[c] > 0 ? HUES[c] : 'rgba(30,37,80,.75)'; rr(ctx, x - 12, y - 9, 24, 18, 5); ctx.fill(); text(ctx, k, x, y, 12, '#fff', 'center', 900); });
  },
});
let failOff = 0, sparks = [], laneFlash = [0, 0, 0, 0], G2;
const DESK = matchMedia('(hover:hover) and (pointer:fine)').matches;
