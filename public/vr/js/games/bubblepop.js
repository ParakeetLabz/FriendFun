// Bubble Pop — aim, bounce and pop groups of 3+ critter bubbles before the ceiling sinks too low.
import { game2d, block, rr, text, shade, PAL, randi, pick } from '../vr2d.js?v=1';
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

const COLS = ['#ff4f5e', '#3d7bff', '#3fd65a', '#ffd23f', '#b05cff', '#ff8a1a'];
const NC = 10, MAXR = 16;
let bombHit = false, starBtn = null;
let grid, R, rowH, bx, by, ceil, shooter, aim, cur, nxt, shot, shots, level, score, falling, popping, L, drop, deadY, aimHeld, sprites, spriteR, overT, banner;
const ncols = r => (r % 2 ? NC - 1 : NC);
const cxy = (r, c) => [bx + R + c * 2 * R + (r % 2 ? R : 0), by + ceil + R + r * rowH];
function sprite(ci) {
  if (spriteR !== R) { sprites = {}; spriteR = R; }
  if (sprites[ci]) return sprites[ci];
  const d = Math.min(2, devicePixelRatio || 1), s = Math.ceil(R * 2 + 4), cv = document.createElement('canvas'); cv.width = cv.height = s * d; const g = cv.getContext('2d'); g.scale(d, d);
  const c = s / 2, col = COLS[ci];
  const gr = g.createRadialGradient(c - R * 0.35, c - R * 0.4, R * 0.1, c, c, R); gr.addColorStop(0, shade(col, 1.45)); gr.addColorStop(0.7, col); gr.addColorStop(1, shade(col, 0.6));
  g.fillStyle = gr; g.beginPath(); g.arc(c, c, R - 0.5, 0, 7); g.fill();
  g.fillStyle = 'rgba(255,255,255,.55)'; g.beginPath(); g.ellipse(c - R * 0.38, c - R * 0.42, R * 0.24, R * 0.13, -0.6, 0, 7); g.fill();
  g.fillStyle = '#1a1030'; for (const k of [-1, 1]) { g.beginPath(); g.ellipse(c + k * R * 0.28, c + R * 0.02, R * 0.1, R * 0.15, 0, 0, 7); g.fill(); }
  g.fillStyle = '#fff'; for (const k of [-1, 1]) { g.beginPath(); g.arc(c + k * R * 0.28 + R * 0.03, c - R * 0.04, R * 0.04, 0, 7); g.fill(); }
  g.strokeStyle = '#1a1030'; g.lineWidth = Math.max(1, R * 0.07); g.beginPath(); g.arc(c, c + R * 0.22, R * 0.16, 0.25, Math.PI - 0.25); g.stroke();
  return (sprites[ci] = { cv, s });
}
function ball(ctx, ci, x, y, sc = 1) { const sp = sprite(ci); const w = sp.s * sc; ctx.drawImage(sp.cv, x - w / 2, y - w / 2, w, w); }
function layout(G) { const bw = Math.min(G.W - 16, 520); by = G.top + 34; R = Math.min(bw / (2 * NC + 1), (G.H - 70 - by) / 25.1); bx = (G.W - (2 * NC + 1) * R) / 2; rowH = R * Math.sqrt(3);
  shooter = { x: G.W / 2, y: Math.min(G.H - 70, by + 14 * rowH + 4 * R) }; deadY = shooter.y - 2.6 * R; }
function colorsLeft() { const s = new Set(); for (const row of grid) for (const v of row) if (v >= 0) s.add(v); return [...s]; }
function nextColor() { const c = colorsLeft(); return c.length ? pick(c) : randi(0, Math.min(COLS.length, 3 + level) - 1); }
function newLevel() { const nc = Math.min(COLS.length, 3 + level), rows = Math.min(9, 4 + level);
  grid = []; for (let r = 0; r < MAXR; r++) { grid.push(new Array(ncols(r)).fill(-1)); if (r < rows) for (let c = 0; c < ncols(r); c++) grid[r][c] = Math.random() < 0.45 && c > 0 && grid[r][c - 1] >= 0 ? grid[r][c - 1] : randi(0, nc - 1); }
  ceil = 0; shots = 0; cur = nextColor(); nxt = nextColor(); shot = null; }
function neighbors(r, c) { const o = r % 2 ? [[-1, 0], [-1, 1], [0, -1], [0, 1], [1, 0], [1, 1]] : [[-1, -1], [-1, 0], [0, -1], [0, 1], [1, -1], [1, 0]]; return o.map(([dr, dc]) => [r + dr, c + dc]).filter(([a, b]) => a >= 0 && a < MAXR && b >= 0 && b < ncols(a)); }
function fire() { if (shot || overT || banner) return; const a = aim; shot = { x: shooter.x, y: shooter.y, vx: Math.cos(a) * 1100, vy: -Math.sin(a) * 1100, c: cur, bomb: armed }; if (armed) { armed = false; bombs--; } G0.fx.sfx('shoot'); cur = nxt; nxt = nextColor(); }
function snap(x, y) {
  let best = null, bd = 1e9;
  const r0 = Math.round((y - by - ceil - R) / rowH);
  for (let r = Math.max(0, r0 - 1); r <= Math.min(MAXR - 1, r0 + 1); r++) for (let c = 0; c < ncols(r); c++) { if (grid[r][c] >= 0) continue;
    const [px, py] = cxy(r, c), d = (px - x) ** 2 + (py - y) ** 2; if (d < bd && (r === 0 || neighbors(r, c).some(([a, b]) => grid[a][b] >= 0))) { bd = d; best = [r, c]; } }
  if (!best) for (let r = Math.max(0, r0 - 2); r <= Math.min(MAXR - 1, r0 + 2); r++) for (let c = 0; c < ncols(r); c++) if (grid[r][c] < 0) { const [px, py] = cxy(r, c), d = (px - x) ** 2 + (py - y) ** 2; if (d < bd) { bd = d; best = [r, c]; } }
  return best;
}
function land(r, c, col) {
  grid[r][c] = col; shots++;
  const seen = new Set([r * 100 + c]), q = [[r, c]], grp = [];
  while (q.length) { const [a, b] = q.pop(); grp.push([a, b]); for (const [na, nb] of neighbors(a, b)) if (!seen.has(na * 100 + nb) && grid[na][nb] === col) { seen.add(na * 100 + nb); q.push([na, nb]); } }
  let gained = 0;
  if (bombHit) { bombHit = false; const [x0, y0] = cxy(r, c); grp.length = 0; for (let a = 0; a < MAXR; a++) for (let b = 0; b < ncols(a); b++) if (grid[a][b] >= 0) { const [x, y] = cxy(a, b); if ((x - x0) ** 2 + (y - y0) ** 2 < (R * 4.3) ** 2) grp.push([a, b]); }
    G0.fx.sfx('boom'); G0.fx.shake(1.2); G0.fx.flash('#ffd23f', 0.3); G0.fx.buzz(60); G0.fx.burst(x0, y0, '#ffd23f', 30, { speed: 300 }); }
  if (grp.length >= 3) {
    grp.forEach(([a, b], i) => { const [x, y] = cxy(a, b); popping.push({ x, y, c: grid[a][b], t: -i * 0.03 }); grid[a][b] = -1; }); gained += grp.length * 10;
    // drop orphans
    const keep = new Set(), q2 = []; for (let b = 0; b < ncols(0); b++) if (grid[0][b] >= 0) { keep.add(b); q2.push([0, b]); }
    while (q2.length) { const [a, b] = q2.pop(); for (const [na, nb] of neighbors(a, b)) if (grid[na][nb] >= 0 && !keep.has(na * 100 + nb)) { keep.add(na * 100 + nb); q2.push([na, nb]); } }
    let dropped = 0; for (let a = 0; a < MAXR; a++) for (let b = 0; b < ncols(a); b++) if (grid[a][b] >= 0 && !keep.has(a * 100 + b)) { const [x, y] = cxy(a, b); falling.push({ x, y, vy: -60 - Math.random() * 120, vx: (Math.random() - 0.5) * 120, c: grid[a][b] }); grid[a][b] = -1; dropped++; }
    gained += dropped * 25 * (dropped > 4 ? 2 : 1);
    if (dropped) { drop = { s: `${dropped} dropped!`, t: 1.2, x: G0.W / 2, y: deadY - 40 }; G0.fx.shake(0.5 + Math.min(1, dropped / 8)); G0.fx.sfx('power'); }
    combo++; const [px, py] = cxy(r, c); G0.fx.pop('+' + gained, px, py, COLS[col]); G0.fx.sfx(combo > 1 ? 'combo' : 'coin'); if (combo > 1) { G0.fx.combo(combo); gained += combo * 10; }
    if (combo % 3 === 0) { bombs = Math.min(3, bombs + 1); G0.fx.toast('Star bomb earned! Press Q / E or tap \u2605 to arm'); }
  } else { combo = 0; G0.fx.sfx('step'); if (shots % 8 === 0) { ceil += rowH; G0.fx.shake(0.4); G0.fx.sfx('hurt'); } }
  if (shots % 8 === 0 && grp.length >= 3) ceil += rowH;
  score += gained; G0.setScore(score);
  if (!colorsLeft().length) { const bonus = 500 + level * 250; score += bonus; G0.setScore(score); banner = { t: 0, s: `Board clear! +${bonus}` }; return; }
  if (!colorsLeft().includes(cur)) cur = nextColor(); if (!colorsLeft().includes(nxt)) nxt = nextColor();
  for (let a = 0; a < MAXR; a++) for (let b = 0; b < ncols(a); b++) if (grid[a][b] >= 0 && cxy(a, b)[1] + R > deadY) { overT = performance.now(); return; }
}
let G0, combo = 0, bombs = 0, armed = false;
game2d({
  id: 'bubblepop', title: 'Bubble Pop',
  keys: '[←] [→] aim · [Shift] fine aim · [Space] shoot · [↑] [↓] swap · [Q] / [E] star bomb',
  howto: 'Pop 3 shots in a row to earn a \u2605 star bomb that blasts everything nearby. Drag to aim, release to shoot (or ◀ ▶ and Space). Join 3+ bubbles of a colour to pop them — anything left hanging drops for bonus points. Bounce shots off the walls. Every 8 shots the ceiling sinks a row; if bubbles cross the line, it\u2019s over. Tap the shooter to swap bubbles.',
  start(G) { G0 = G; combo = 0; bombs = 0; armed = false; level = 1; score = 0; falling = []; popping = []; parts = []; drop = null; overT = 0; banner = null; aim = Math.PI / 2; layout(G); newLevel(); G.setScore(0);
    window.__dbg = { get shots() { return shots; }, get left() { let n = 0; for (const r of grid) for (const v of r) if (v >= 0) n++; return n; }, get ceil() { return ceil; }, get level() { return level; }, get aim() { return aim; }, shooter: () => shooter, fire, sink: n => { ceil += n * rowH; }, setAim: a => aim = a, get shot() { return !!shot; }, get combo() { return combo; }, get bombs() { return bombs; } }; },
  init(G) {
    G.onResize = g => { if (grid) layout(g); };
    const setAim = (x, y) => { const dx = x - shooter.x, dy = shooter.y - y; if (dy < 10) return; aim = Math.max(0.12, Math.min(Math.PI - 0.12, Math.atan2(dy, dx))); };
    G.onDown((x, y) => { if (starBtn && Math.hypot(x - starBtn[0], y - starBtn[1]) < R * 1.6) { if (bombs > 0 || armed) { armed = !armed; G.fx.sfx('select'); } aimHeld = false; return; } if (Math.hypot(x - shooter.x, y - shooter.y) < R * 2.2) { aimHeld = 'swap'; return; } aimHeld = true; setAim(x, y); });
    G.onMove((x, y, down) => { if (down && aimHeld === true) setAim(x, y); else if (!down && matchMedia('(hover:hover)').matches) setAim(x, y); });
    G.onUp((x, y) => { if (aimHeld === 'swap') { if (Math.hypot(x - shooter.x, y - shooter.y) < R * 2.2 && !shot) { const t = cur; cur = nxt; nxt = t; } } else if (aimHeld) { setAim(x, y); fire(); } aimHeld = false; });
    G.onPress(k => { if ((k === 'use' || k === 'alt') && !shot) { if (bombs > 0 || armed) { armed = !armed; G.fx.sfx('select'); } else G.fx.toast('No star bombs yet — pop 3 shots in a row'); } if (k === 'act') fire(); if (k === 'up' || k === 'down') { const t = cur; cur = nxt; nxt = t; } });
  },
  update(G, dt) {
    stepParts(dt);
    const as = G.held('dash') ? 0.45 : 1.6; if (G.held('left')) aim = Math.min(Math.PI - 0.12, aim + dt * as); if (G.held('right')) aim = Math.max(0.12, aim - dt * as);
    for (const f of falling) { f.vy += 1400 * dt; f.y += f.vy * dt; f.x += f.vx * dt; if (f.y > G.H + 40 && !f.done) { f.done = true; } }
    falling = falling.filter(f => !f.done); for (const p of popping) { p.t += dt * 4; if (p.t > 0 && !p.burst) { p.burst = true; burst(p.x, p.y, COLS[p.c], 6, 160); } } popping = popping.filter(p => p.t < 1);
    if (drop) { drop.t -= dt; if (drop.t <= 0) drop = null; }
    if (banner) { banner.t += dt; if (banner.t > 1.8) { banner = null; level++; newLevel(); } }
    if (shot) { const steps = 6; for (let i = 0; i < steps && shot; i++) { shot.x += shot.vx * dt / steps; shot.y += shot.vy * dt / steps;
      const minX = bx + R, maxX = bx + (2 * NC) * R; if (shot.x < minX) { shot.x = minX; shot.vx *= -1; } if (shot.x > maxX) { shot.x = maxX; shot.vx *= -1; }
      let hit = shot.y - R <= by + ceil;
      if (!hit) outer: for (let r = 0; r < MAXR; r++) for (let c = 0; c < ncols(r); c++) if (grid[r][c] >= 0) { const [x, y] = cxy(r, c); if ((x - shot.x) ** 2 + (y - shot.y) ** 2 < (R * 1.7) ** 2) { hit = true; break outer; } }
      if (hit) { const p = snap(shot.x, shot.y); const s = shot; shot = null; bombHit = !!s.bomb; if (p) land(p[0], p[1], s.c); else overT = performance.now(); } } }
    if (overT && performance.now() - overT > 900 && G.state === 'play') G.over(score, `Reached level ${level}`);
  },
  draw(G, ctx, t) {
    const g = ctx.createLinearGradient(0, 0, 0, G.H); g.addColorStop(0, '#1d2b6b'); g.addColorStop(1, '#3a1650'); ctx.fillStyle = g; ctx.fillRect(0, 0, G.W, G.H); btns = [];
    if (!grid) return;
    const W2 = (2 * NC + 1) * R;
    ctx.save(); ctx.shadowColor = 'rgba(0,0,0,.5)'; ctx.shadowBlur = 22; const pg = ctx.createLinearGradient(0, by, 0, shooter.y); pg.addColorStop(0, '#2a2468'); pg.addColorStop(1, '#171640'); ctx.fillStyle = pg; rr(ctx, bx - 6, by - 6, W2 + 12, shooter.y - by + 3 * R, 14); ctx.fill(); ctx.restore();
    // descending ceiling
    const cg = ctx.createLinearGradient(0, by, 0, by + ceil + 8); cg.addColorStop(0, '#6d4ba8'); cg.addColorStop(1, '#4a2f80'); ctx.fillStyle = cg; ctx.fillRect(bx, by, W2, ceil + 6);
    for (let x = bx; x < bx + W2; x += 18) { ctx.fillStyle = '#8f6fd0'; ctx.beginPath(); ctx.moveTo(x, by + ceil + 6); ctx.lineTo(x + 9, by + ceil + 14); ctx.lineTo(x + 18, by + ceil + 6); ctx.fill(); }
    ctx.setLineDash([8, 6]); ctx.strokeStyle = `rgba(255,80,100,${0.5 + 0.3 * Math.sin(t * 4)})`; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(bx, deadY); ctx.lineTo(bx + W2, deadY); ctx.stroke(); ctx.setLineDash([]);
    for (let r = 0; r < MAXR; r++) for (let c = 0; c < ncols(r); c++) if (grid[r][c] >= 0) { const [x, y] = cxy(r, c); ball(ctx, grid[r][c], x + Math.sin(t * 1.7 + r * 0.9 + c) * R * 0.04, y + Math.sin(t * 2.1 + c * 1.3 + r) * R * 0.05); }
    for (const p of popping) if (p.t < 1) { ctx.globalAlpha = Math.max(0, 1 - Math.max(0, p.t)); ball(ctx, p.c, p.x, p.y, 1 + Math.max(0, p.t) * 0.6); ctx.globalAlpha = 1; }
    for (const f of falling) ball(ctx, f.c, f.x, f.y);
    // aim guide with one bounce
    if (!shot && !overT) { let x = shooter.x, y = shooter.y, vx = Math.cos(aim), vy = -Math.sin(aim), len = 0; ctx.fillStyle = armed ? '#ffd23f' : COLS[cur];
      for (let i = 0; i < 60 && len < 900; i++) { x += vx * 14; y += vy * 14; len += 14; if (x < bx + R) { x = bx + R; vx *= -1; } if (x > bx + 2 * NC * R) { x = bx + 2 * NC * R; vx *= -1; } if (y < by + ceil + R) break;
        ctx.globalAlpha = 0.8 - len / 1200; ctx.beginPath(); ctx.arc(x, y, 2.5, 0, 7); ctx.fill(); } ctx.globalAlpha = 1; }
    // shooter
    ctx.save(); ctx.translate(shooter.x, shooter.y); ctx.rotate(-aim + Math.PI / 2); block(ctx, -R * 0.5, -R * 2.2, R, R * 1.8, '#9aa6d8', R * 0.3); ctx.restore();
    block(ctx, shooter.x - R * 1.7, shooter.y + R * 0.2, R * 3.4, R * 1.4, '#5a63a8', R * 0.5);
    ctx.save(); ctx.globalAlpha = 0.35 + 0.15 * Math.sin(t * 5); ctx.shadowColor = armed ? '#ffd23f' : COLS[cur]; ctx.shadowBlur = 24; ctx.fillStyle = ctx.shadowColor; ctx.beginPath(); ctx.arc(shooter.x, shooter.y, R * 1.25, 0, 7); ctx.fill(); ctx.restore();
    if (shot) { ball(ctx, shot.c, shot.x, shot.y); if (shot.bomb) text(ctx, '\u2605', shot.x, shot.y, R * 1.3, '#ffd23f'); } else { ball(ctx, cur, shooter.x, shooter.y); if (armed) text(ctx, '\u2605', shooter.x, shooter.y, R * 1.3, '#ffd23f'); }
    starBtn = [shooter.x - R * 3.2, shooter.y + R * 0.6]; ctx.globalAlpha = bombs || armed ? 1 : 0.35; block(ctx, starBtn[0] - R * 1.1, starBtn[1] - R * 1.1, R * 2.2, R * 2.2, armed ? '#ffd23f' : '#3a4680', R * 0.5); text(ctx, '\u2605' + bombs, starBtn[0], starBtn[1] - 1, R * 0.8, armed ? '#2a1a00' : '#ffd23f'); ctx.globalAlpha = 1;
    ball(ctx, nxt, shooter.x + R * 3.2, shooter.y + R * 0.6, 0.7); text(ctx, 'next', shooter.x + R * 3.2, shooter.y + R * 1.7, 11, PAL.muted, 'center', 700);
    text(ctx, `Level ${level}`, bx + 4, shooter.y + R * 2.6, 14, PAL.text, 'left', 900);
    text(ctx, `sink in ${8 - shots % 8}`, bx + W2 - 4, shooter.y + R * 2.6, 13, 8 - shots % 8 <= 2 ? PAL.pink : PAL.muted, 'right', 800);
    drawParts(ctx);
    if (drop) text(ctx, drop.s, drop.x, drop.y - (1.2 - drop.t) * 30, 22, PAL.yel, 'center', 900);
    if (banner) { glowPanel(ctx, G.W / 2 - 130, G.H / 2 - 34, 260, 64, '#ffd23f', 16); text(ctx, banner.s, G.W / 2, G.H / 2 - 4, 20, '#2a1a00', 'center', 900); }
  },
});
