// Word Hunt — themed word search. Drag across letters in any of 8 directions to circle hidden words before time runs out.
import { game2d, block, rr, text, PAL, shade, randi, pick, shuffle } from '../vr2d.js?v=1';
// ---- b03 visual FX helpers (local copy per game) ----
const FX = { parts: [], shake: 0, pops: [] };
function fxBg(G, ctx, t, c1, c2) {
  const g = ctx.createLinearGradient(0, 0, G.W * 0.3, G.H);
  g.addColorStop(0, c1); g.addColorStop(1, c2); ctx.fillStyle = g; ctx.fillRect(0, 0, G.W, G.H);
  const rg = ctx.createRadialGradient(G.W / 2, G.H * 0.08, 10, G.W / 2, G.H * 0.08, Math.max(G.W, G.H) * 0.7);
  rg.addColorStop(0, 'rgba(255,255,255,.10)'); rg.addColorStop(1, 'rgba(255,255,255,0)'); ctx.fillStyle = rg; ctx.fillRect(0, 0, G.W, G.H);
  for (let i = 0; i < 14; i++) { // drifting voxel cubes
    const s = 8 + (i * 7) % 18, x = ((i * 137.5 + t * (6 + i % 5)) % (G.W + 60)) - 30, y = ((i * 89.3 + t * (4 + i % 3) * (i % 2 ? 1 : -1)) % (G.H + 60) + G.H + 60) % (G.H + 60) - 30;
    ctx.save(); ctx.translate(x, y); ctx.rotate(t * 0.3 + i); ctx.globalAlpha = 0.07; ctx.fillStyle = '#fff'; ctx.fillRect(-s / 2, -s / 2, s, s); ctx.restore();
  }
  ctx.globalAlpha = 1;
}
function fxPlate(ctx, x, y, w, h, c, r = 14) {
  ctx.save(); ctx.shadowColor = 'rgba(0,0,0,.45)'; ctx.shadowBlur = 24; ctx.shadowOffsetY = 8;
  ctx.fillStyle = shade(c, 0.55); rr(ctx, x, y, w, h, r); ctx.fill(); ctx.restore();
  const g = ctx.createLinearGradient(0, y, 0, y + h); g.addColorStop(0, shade(c, 1.25)); g.addColorStop(1, c);
  ctx.fillStyle = g; rr(ctx, x, y, w, h - 6, r); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,.12)'; ctx.lineWidth = 1.5; rr(ctx, x + 1, y + 1, w - 2, h - 8, r); ctx.stroke();
}
function fxBurst(x, y, color, n = 14, sp = 160) {
  for (let i = 0; i < n; i++) { const a = Math.random() * Math.PI * 2, v = sp * (0.3 + Math.random()); FX.parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - sp * 0.3, life: 0.5 + Math.random() * 0.5, t: 0, s: 3 + Math.random() * 5, c: color, r: Math.random() * 6 }); }
}
function fxPop(x, y, s, color) { FX.pops.push({ x, y, s, c: color, t: 0 }); }
function fxUpdate(dt) {
  for (const p of FX.parts) { p.t += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 420 * dt; p.vx *= 0.98; p.r += dt * 8; }
  FX.parts = FX.parts.filter(p => p.t < p.life);
  for (const p of FX.pops) p.t += dt; FX.pops = FX.pops.filter(p => p.t < 0.6);
  FX.shake = Math.max(0, FX.shake - dt * 3);
}
function fxShakeBegin(ctx) { if (FX.shake > 0) { const m = FX.shake * 8; ctx.save(); ctx.translate((Math.random() - 0.5) * m, (Math.random() - 0.5) * m); return true; } return false; }
function fxDraw(ctx) {
  for (const p of FX.pops) { const k = p.t / 0.6; ctx.globalAlpha = 1 - k; ctx.strokeStyle = p.c; ctx.lineWidth = 4 * (1 - k) + 1; ctx.beginPath(); ctx.arc(p.x, p.y, p.s * (0.5 + k), 0, 7); ctx.stroke(); }
  for (const p of FX.parts) { ctx.globalAlpha = Math.max(0, 1 - p.t / p.life); ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.r); ctx.fillStyle = p.c; ctx.fillRect(-p.s / 2, -p.s / 2, p.s, p.s); ctx.fillStyle = 'rgba(255,255,255,.4)'; ctx.fillRect(-p.s / 2, -p.s / 2, p.s, p.s * 0.3); ctx.restore(); }
  ctx.globalAlpha = 1;
}
function fxConfetti(G, n = 70) { const C = ['#ff4f5e', '#3d7bff', '#3fd65a', '#ffd23f', '#ff7a1a', '#21d4c4', '#ff4f9a', '#b05cff']; for (let i = 0; i < n; i++) FX.parts.push({ x: Math.random() * G.W, y: G.top - Math.random() * 60, vx: (Math.random() - 0.5) * 80, vy: 60 + Math.random() * 120, life: 1.6 + Math.random(), t: 0, s: 5 + Math.random() * 5, c: C[i % C.length], r: Math.random() * 6 }); }
// ---- end FX ----
const THEMES = {
  'Animals': ['TIGER', 'ZEBRA', 'OTTER', 'PANDA', 'MOOSE', 'CAMEL', 'KOALA', 'LLAMA', 'RABBIT', 'BEAVER', 'TURTLE', 'PARROT', 'DONKEY', 'GIRAFFE', 'HAMSTER', 'PENGUIN', 'BADGER', 'FALCON'],
  'Outer Space': ['COMET', 'ORBIT', 'MOON', 'STAR', 'PLANET', 'ROCKET', 'GALAXY', 'NEBULA', 'METEOR', 'SATURN', 'MARS', 'VENUS', 'ALIEN', 'COSMOS', 'LUNAR', 'SOLAR', 'CRATER', 'PROBE'],
  'Snack Time': ['PIZZA', 'TACO', 'BAGEL', 'WAFFLE', 'NACHO', 'COOKIE', 'DONUT', 'MUFFIN', 'PRETZEL', 'POPCORN', 'CANDY', 'CHIPS', 'MANGO', 'GRAPE', 'LEMON', 'CHEESE', 'TOAST', 'HONEY'],
  'Ocean': ['WHALE', 'SHARK', 'CORAL', 'SQUID', 'WAVE', 'TIDE', 'REEF', 'OYSTER', 'DOLPHIN', 'LOBSTER', 'ANCHOR', 'SHELL', 'KELP', 'SEAL', 'CRAB', 'MARLIN', 'SALMON', 'ISLAND'],
  'Weather': ['STORM', 'CLOUD', 'RAIN', 'SNOW', 'WIND', 'FROST', 'THUNDER', 'BREEZE', 'SUNNY', 'FOGGY', 'HAIL', 'SLEET', 'RAINBOW', 'TORNADO', 'DRIZZLE', 'HUMID', 'MIST', 'GUST'],
  'Music': ['DRUM', 'GUITAR', 'PIANO', 'VIOLIN', 'FLUTE', 'TEMPO', 'CHORD', 'MELODY', 'RHYTHM', 'BANJO', 'CELLO', 'TUBA', 'BASS', 'SONG', 'BEAT', 'HARP', 'LYRICS', 'TRUMPET'],
  'Sports': ['SOCCER', 'TENNIS', 'HOCKEY', 'GOLF', 'RUGBY', 'BOXING', 'KARATE', 'SKATE', 'SURF', 'SKI', 'DIVING', 'ROWING', 'CRICKET', 'ARCHERY', 'POLO', 'JUDO', 'RELAY', 'SPRINT'],
  'Fantasy': ['DRAGON', 'WIZARD', 'CASTLE', 'KNIGHT', 'POTION', 'GOBLIN', 'ELF', 'TROLL', 'QUEST', 'SWORD', 'SHIELD', 'MAGIC', 'GIANT', 'TOWER', 'SPELL', 'CROWN', 'RUNE', 'FAIRY'],
  'Garden': ['ROSE', 'TULIP', 'DAISY', 'SEED', 'SOIL', 'SHOVEL', 'HOSE', 'LILY', 'FERN', 'MOSS', 'ORCHID', 'POPPY', 'CLOVER', 'SPROUT', 'BLOOM', 'PETAL', 'IVY', 'TOMATO'],
};
const DIRS = [[1, 0], [0, 1], [1, 1], [1, -1], [-1, 0], [0, -1], [-1, -1], [-1, 1]];
const HUES = ['#ff4f5e', '#3d7bff', '#3fd65a', '#ffb31a', '#ff7a1a', '#21d4c4', '#ff4f9a', '#b05cff', '#7bd13d', '#00a6ff'];
let n, grid, words, found, theme, sel, lay, timeLeft, score, round, cur, anchor, flashT, doneT, usedThemes;
function build() {
  n = 10;
  const names = Object.keys(THEMES).filter(k => !usedThemes.includes(k));
  theme = pick(names.length ? names : Object.keys(THEMES)); usedThemes.push(theme);
  const count = Math.min(10, 6 + round);
  for (let tries = 0; tries < 50; tries++) {
    grid = Array(n * n).fill(''); words = [];
    const pool = shuffle(THEMES[theme].filter(w => w.length <= n).slice());
    for (const w of pool) {
      if (words.length >= count) break;
      const dirs = round === 1 ? DIRS.slice(0, 4) : DIRS;
      let placed = false;
      for (let a = 0; a < 120 && !placed; a++) {
        const [dx, dy] = pick(dirs), x = randi(0, n - 1), y = randi(0, n - 1), ex = x + dx * (w.length - 1), ey = y + dy * (w.length - 1);
        if (ex < 0 || ey < 0 || ex >= n || ey >= n) continue;
        let ok = true; for (let i = 0; i < w.length; i++) { const g = grid[(y + dy * i) * n + x + dx * i]; if (g && g !== w[i]) { ok = false; break; } }
        if (!ok) continue;
        const cells = []; for (let i = 0; i < w.length; i++) { const c = (y + dy * i) * n + x + dx * i; grid[c] = w[i]; cells.push(c); }
        words.push({ w, cells, found: false, hue: HUES[words.length % HUES.length] }); placed = true;
      }
    }
    if (words.length >= count) break;
  }
  const A = 'AAABCDEEEEFGHIIIKLLMNNOOOPRRSSTTTUUWY';
  for (let i = 0; i < n * n; i++) if (!grid[i]) grid[i] = A[randi(0, A.length - 1)];
  sel = null; anchor = -1; cur = 0; doneT = 0;
  timeLeft = (timeLeft > 0 ? timeLeft * 0.5 : 0) + 60 + count * 9;
  dbg();
}
const dbg = () => { window.__dbg = { round, theme, left: words.filter(w => !w.found).length, words: words.map(w => [w.w, w.cells[0], w.cells[w.cells.length - 1], w.found]), score }; };
function lineCells(a, b) {
  const ax = a % n, ay = Math.floor(a / n), bx = b % n, by = Math.floor(b / n), dx = bx - ax, dy = by - ay;
  if (a === b) return [a];
  // snap to the nearest of 8 directions
  const ang = Math.atan2(dy, dx), k = Math.round(ang / (Math.PI / 4)), sx = Math.round(Math.cos(k * Math.PI / 4)), sy = Math.round(Math.sin(k * Math.PI / 4));
  const len = Math.max(Math.abs(dx), Math.abs(dy)), out = [];
  for (let i = 0; i <= len; i++) { const x = ax + sx * i, y = ay + sy * i; if (x < 0 || y < 0 || x >= n || y >= n) break; out.push(y * n + x); }
  return out;
}
function submit(G, cells) {
  if (!cells || cells.length < 2) return;
  const s = cells.map(c => grid[c]).join(''), r = s.split('').reverse().join('');
  const w = words.find(w => !w.found && (w.w === s || w.w === r));
  if (!w) { flashT = { cells, t: 0.4 }; G.fx.sfx('hurt'); G.fx.shake(0.3); return; }
  w.found = true; w.cells = cells; score += w.w.length * 10;
  const now = performance.now() / 1000; streak = now - lastFind < 12 ? streak + 1 : 1; lastFind = now;
  if (streak > 1) { const b = streak * 10; score += b; G.fx.combo(streak); timeLeft += 3; }
  G.setScore(score); G.fx.sfx(streak > 1 ? 'combo' : 'coin'); G.fx.buzz(20);
  if (lay) { const m = cells[Math.floor(cells.length / 2)]; G.fx.pop('+' + (w.w.length * 10 + (streak > 1 ? streak * 10 : 0)) + (streak > 1 ? ' +3s' : ''), lay.x0 + (m % n + 0.5) * lay.cell, lay.y0 + (Math.floor(m / n)) * lay.cell, w.hue); }
  if (hintC >= 0 && cells.includes(hintC)) { hintC = -1; hintT = 0; }
  if (lay) for (const c of cells) fxBurst(lay.x0 + (c % n + 0.5) * lay.cell, lay.y0 + (Math.floor(c / n) + 0.5) * lay.cell, w.hue, 4, 110);
  dbg();
  if (words.every(w => w.found)) { const b = Math.ceil(timeLeft) * 2; score += 100 + b; G.setScore(score); doneT = 0.001; fxConfetti(G, 80); FX.shake = 0.3; G.fx.sfx('win'); G.fx.flash('#3fd65a', 0.25); }
}
const cellAt = (x, y) => { if (!lay) return -1; const c = Math.floor((x - lay.x0) / lay.cell), r = Math.floor((y - lay.y0) / lay.cell); return c < 0 || r < 0 || c >= n || r >= n ? -1 : r * n + c; };
let fxLast = 0, lastCode = '', hintC = -1, hintT = 0, lastFind = -99, streak = 0, hintBtn = null, curPulse = 0;
addEventListener('keydown', e => { lastCode = e.code; }, true);
function jumpTo(L) { for (let k = 1; k <= n * n; k++) { const i = (cur + k) % (n * n); if (grid[i] === L) { cur = i; curPulse = 1; return true; } } return false; }
function hint(G) { if (doneT || !words) return; const left = words.filter(w => !w.found); if (!left.length) return; const w = pick(left); hintC = w.cells[0]; hintT = 3; timeLeft -= 5; G.fx.sfx('power'); G.fx.toast('Hint: ' + w.w + ' starts here (−5s)'); cur = hintC; }
game2d({
  id: 'wordhunt', title: 'Word Hunt', keys: '[Arrows] move · type a [Letter] to jump to it · [Space] start + end a word · [Shift] hint (−5s)',
  howto: 'Find the hidden words — across, down, diagonal and even backwards. Drag from the first letter to the last. Clear a board for a time bonus and a new theme! Find words within 12s of each other for a streak (+3s). Stuck? Tap Hint (or Shift) to light up a first letter for 5s. Keyboard: arrows move, type a letter to jump to it, Space starts and ends a word.',
  start(G) { round = 1; score = 0; hintC = -1; hintT = 0; streak = 0; lastFind = -99; timeLeft = 0; usedThemes = []; flashT = null; build(); },
  onKey(G, e) { if (/^Key[A-Z]$/.test(e.code) && !e.ctrlKey && !e.metaKey && !doneT && grid) { if (e.code === 'KeyR' || e.code === 'KeyM') return; if (jumpTo(e.code.slice(3))) G.fx.sfx('tap'); else G.fx.sfx('step'); dbg(); window.__dbg.cur = cur; window.__dbg.anchor = anchor; } },
  init(G) {
    G.onDown((x, y) => { if (doneT) return; const hb = hintBtn; if (hb && x > hb[0] && x < hb[0] + hb[2] && y > hb[1] && y < hb[1] + hb[3]) { hint(G); return; } const c = cellAt(x, y); if (c >= 0) sel = { a: c, b: c }; });
    G.onMove((x, y, down) => { if (!down || !sel) return; const c = cellAt(x, y); if (c >= 0) sel.b = c; });
    G.onUp(() => { if (!sel) return; const cells = lineCells(sel.a, sel.b); sel = null; submit(G, cells); });
    G.onPress(k => {
      if (doneT) return;
      if (k === 'dash') { hint(G); return; }
      if (/^Key[WASD]$/.test(lastCode) && k !== 'act') return; // W/A/S/D type letters here
      const x = cur % n, y = Math.floor(cur / n); if (['left', 'right', 'up', 'down'].includes(k)) { curPulse = 1; G.fx.sfx('tap'); }
      if (k === 'left' && x > 0) cur--; if (k === 'right' && x < n - 1) cur++; if (k === 'up' && y > 0) cur -= n; if (k === 'down' && y < n - 1) cur += n;
      if (k === 'act') { if (anchor < 0) { anchor = cur; G.fx.sfx('select'); } else { const cells = lineCells(anchor, cur); anchor = -1; submit(G, cells); } }
      dbg(); window.__dbg.cur = cur; window.__dbg.anchor = anchor;
    });
  },
  update(G, dt) {
    if (flashT) { flashT.t -= dt; if (flashT.t <= 0) flashT = null; }
    hintT = Math.max(0, hintT - dt); if (!hintT) hintC = -1; curPulse = Math.max(0, curPulse - dt * 4);
    if (doneT) { doneT += dt; if (doneT > 1.6) { round++; build(); } return; }
    timeLeft -= dt; G.setScore(score, score + ' · ' + Math.max(0, Math.ceil(timeLeft)) + 's');
    if (timeLeft <= 0) G.over(score, 'Time\u2019s up! ' + words.filter(w => w.found).length + '/' + words.length + ' found');
  },
  draw(G, ctx, t) {
    const dtf = Math.min(0.05, Math.max(0, t - fxLast)); fxLast = t; fxUpdate(dtf);
    fxBg(G, ctx, t, '#13263f', '#2a1340');
    if (!grid) return;
    const sh = fxShakeBegin(ctx);
    const listH = G.W < 520 ? 104 : 80;
    const S = Math.min(G.W - 24, G.H - G.top - listH - 90, 560), cell = S / n, x0 = (G.W - S) / 2, y0 = G.top + 44;
    lay = { x0, y0, cell };
    text(ctx, theme + '  ·  Board ' + round, G.W / 2, G.top + 18, 17, PAL.yel);
    const tb = Math.max(0, Math.min(1, timeLeft / 120));
    ctx.fillStyle = 'rgba(0,0,0,.3)'; rr(ctx, x0, y0 - 14, S, 6, 3); ctx.fill();
    ctx.fillStyle = timeLeft < 15 ? (Math.sin(t * 12) > 0 ? PAL.pink : PAL.hot) : PAL.cool; rr(ctx, x0, y0 - 14, S * tb, 6, 3); ctx.fill();
    fxPlate(ctx, x0 - 8, y0 - 4, S + 16, S + 16, '#f3ead7', 14);
    // found capsules
    const cap = (cells, col, alpha) => {
      const a = cells[0], b = cells[cells.length - 1];
      const ax = x0 + (a % n + 0.5) * cell, ay = y0 + 4 + (Math.floor(a / n) + 0.5) * cell, bx = x0 + (b % n + 0.5) * cell, by = y0 + 4 + (Math.floor(b / n) + 0.5) * cell;
      ctx.globalAlpha = alpha; ctx.strokeStyle = col; ctx.lineCap = 'round'; ctx.lineWidth = cell * 0.78; ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke(); ctx.globalAlpha = 1;
    };
    for (let i = 0; i < n * n; i++) { const tx = x0 + (i % n) * cell, ty = y0 + 4 + Math.floor(i / n) * cell; ctx.fillStyle = (i + Math.floor(i / n)) % 2 ? 'rgba(120,90,40,.07)' : 'rgba(255,255,255,.25)'; rr(ctx, tx + 2, ty + 2, cell - 4, cell - 4, 5); ctx.fill(); }
    if (hintC >= 0) { ctx.save(); ctx.shadowColor = '#ffd23f'; ctx.shadowBlur = 20; ctx.fillStyle = `rgba(255,210,63,${0.45 + 0.3 * Math.sin(t * 10)})`; ctx.beginPath(); ctx.arc(x0 + (hintC % n + 0.5) * cell, y0 + 4 + (Math.floor(hintC / n) + 0.5) * cell, cell * 0.48, 0, 7); ctx.fill(); ctx.restore(); }
    for (const w of words) if (w.found) cap(w.cells, w.hue, 0.55);
    if (flashT) cap(flashT.cells, '#e53935', 0.5 * flashT.t / 0.4);
    let live = null;
    if (sel) live = lineCells(sel.a, sel.b); else if (anchor >= 0) live = lineCells(anchor, cur);
    if (live) cap(live, '#ffb31a', 0.6);
    for (let i = 0; i < n * n; i++) {
      const x = x0 + (i % n + 0.5) * cell, y = y0 + 4 + (Math.floor(i / n) + 0.5) * cell;
      const hot = live && live.includes(i);
      text(ctx, grid[i], x, y + (hot ? -1 : 0), cell * (hot ? 0.6 : 0.52), hot ? '#2a1600' : '#3a3150', 'center', 900);
    }
    if (!('ontouchstart' in window)) { const g = 2 - curPulse * 3; ctx.save(); ctx.shadowColor = anchor >= 0 ? PAL.hot : '#7a5cff'; ctx.shadowBlur = 10 + 6 * Math.sin(t * 6); ctx.strokeStyle = anchor >= 0 ? PAL.hot : '#7a5cff'; ctx.lineWidth = 3; rr(ctx, x0 + (cur % n) * cell + g, y0 + 4 + Math.floor(cur / n) * cell + g, cell - g * 2, cell - g * 2, 7); ctx.stroke(); ctx.restore();
      if (anchor >= 0) { ctx.fillStyle = PAL.hot; ctx.beginPath(); ctx.arc(x0 + (anchor % n + 0.5) * cell, y0 + 4 + (Math.floor(anchor / n) + 0.15) * cell, 3.5, 0, 7); ctx.fill(); } }
    // word list chips
    let cx = 12, cy = y0 + S + 30; const fs = G.W < 520 ? 12 : 14, ch = fs + 12;
    const rows = []; let row = [], rw = 0;
    for (const w of words) { const ww = w.w.length * fs * 0.72 + 18; if (rw + ww > G.W - 24 && row.length) { rows.push([row, rw]); row = []; rw = 0; } row.push([w, ww]); rw += ww + 6; }
    if (row.length) rows.push([row, rw]);
    for (const [r, rwid] of rows) {
      cx = (G.W - rwid + 6) / 2;
      for (const [w, ww] of r) {
        block(ctx, cx, cy, ww, ch, w.found ? w.hue : '#2a3566', 8);
        text(ctx, w.w, cx + ww / 2, cy + ch / 2 - 1, fs, w.found ? '#fff' : PAL.text, 'center', 800);
        if (w.found) { ctx.strokeStyle = 'rgba(255,255,255,.85)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(cx + 8, cy + ch / 2 - 1); ctx.lineTo(cx + ww - 8, cy + ch / 2 - 1); ctx.stroke(); }
        cx += ww + 6;
      }
      cy += ch + 6;
    }
    hintBtn = [x0 + S - 76, G.top + 6, 76, 26]; block(ctx, hintBtn[0], hintBtn[1], 76, 26, '#ffb31a', 8); text(ctx, '\u2728 Hint', hintBtn[0] + 38, hintBtn[1] + 12, 13, '#2a1600', 'center', 900);
    if (streak > 1 && performance.now() / 1000 - lastFind < 12) { const k = 1 - (performance.now() / 1000 - lastFind) / 12; text(ctx, 'Streak \u00d7' + streak, x0 + 4, G.top + 18, 14, PAL.hot, 'left', 900); ctx.fillStyle = PAL.hot; rr(ctx, x0, G.top + 28, 80 * k, 3, 2); ctx.fill(); }
    if (doneT) { const w = Math.min(G.W - 40, 260); block(ctx, G.W / 2 - w / 2, y0 + S / 2 - 30, w, 60, PAL.green, 14); text(ctx, 'Board cleared!', G.W / 2, y0 + S / 2 - 2, 22, '#06240c', 'center', 900); }
    fxDraw(ctx);
    if (sh) ctx.restore();
  },
});
