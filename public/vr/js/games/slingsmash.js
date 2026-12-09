// Sling Smash — pull back the sling, launch the Puffs and knock over the grumpy cubes' block forts.
import { game2d, block, rr, text, shade, PAL, rand } from '../vr2d.js?v=1';

const GY = 520, WW = 1040, SX = 150, SY = GY - 120, MAXP = 95, POW = 9.2, GRAV = 900, H = 1 / 120;
const MAT = { wood: { c: '#c98a4b', hp: 55, d: 1 }, glass: { c: '#9fe3ff', hp: 22, d: 0.6 }, stone: { c: '#9aa3b8', hp: 160, d: 2.6 }, rock: { c: '#6f7590', hp: 1e9, d: 0 } };
// level builders: x = centre, b = bottom (height above ground)
const P = (x, b, h = 90, m = 'wood') => ({ x, y: GY - b - h / 2, w: 18, h, m });
const L_ = (x, b, w = 120, m = 'wood') => ({ x, y: GY - b - 9, w, h: 18, m });
const B = (x, b, s = 40, m = 'wood') => ({ x, y: GY - b - s / 2, w: s, h: s, m });
const C = (x, b, s = 34) => ({ x, y: GY - b - s / 2, w: s, h: s, m: 'cube' });
const R = (x, b, w, h) => ({ x, y: GY - b - h / 2, w, h, m: 'rock' });
const LEVELS = [
  { p: 'rrr', o: [P(700, 0), P(780, 0), L_(740, 90), C(740, 108), C(860, 0)] },
  { p: 'rrr', o: [P(660, 0), P(740, 0), P(820, 0), L_(700, 90, 100), L_(780, 90, 100), C(700, 0), C(780, 0), P(700, 108, 70), P(780, 108, 70), L_(740, 178, 120), C(740, 196)] },
  { p: 'rrr', o: [B(700, 0, 40, 'glass'), B(700, 40, 40, 'glass'), B(700, 80, 40, 'glass'), C(700, 120), P(780, 0, 120, 'glass'), P(860, 0, 120, 'glass'), L_(820, 120, 110, 'glass'), C(820, 0), C(820, 138)] },
  { p: 'rsr', o: [B(680, 0, 40, 'stone'), B(720, 0, 40, 'stone'), B(840, 0, 40, 'stone'), B(880, 0, 40, 'stone'), L_(700, 40, 90, 'stone'), L_(860, 40, 90, 'stone'), P(670, 58, 80), P(730, 58, 80), L_(700, 138, 90), C(700, 58), P(830, 58, 80), P(890, 58, 80), L_(860, 138, 90), C(860, 58), C(780, 0)] },
  { p: 'rsrs', o: [B(640, 0), B(680, 0), B(720, 0), B(760, 0), B(800, 0), C(660, 40), B(700, 40), C(740, 40), B(780, 40), B(680, 80), B(720, 80, 40, 'glass'), B(760, 80), C(720, 120), B(700, 120, 30, 'glass'), C(880, 0)] },
  { p: 'srsr', o: [R(780, 0, 160, 60), P(730, 60, 100), P(830, 60, 100), L_(780, 160, 130), C(780, 60), P(740, 178, 80, 'glass'), P(820, 178, 80, 'glass'), L_(780, 258, 110, 'glass'), C(780, 178), C(780, 276)] },
  { p: 'rrss', o: [P(640, 0, 110), P(700, 0, 110), L_(670, 110, 90), C(670, 0), C(670, 128), P(860, 0, 110), P(920, 0, 110), L_(890, 110, 90), C(890, 0), L_(780, 128, 300, 'wood'), B(780, 146, 36, 'glass'), C(890, 128)] },
  { p: 'ssrs', o: [B(700, 0, 40, 'stone'), B(700, 40, 40, 'stone'), B(700, 80, 40, 'stone'), B(860, 0, 40, 'stone'), B(860, 40, 40, 'stone'), B(860, 80, 40, 'stone'), L_(780, 120, 220, 'stone'), C(760, 0), C(800, 0), B(780, 34, 34, 'glass'), C(780, 138), P(740, 138, 60, 'glass'), P(820, 138, 60, 'glass'), L_(780, 198, 110)] },
  { p: 'rsrsr', o: [R(820, 0, 240, 40), P(720, 40, 120, 'stone'), P(920, 40, 120, 'stone'), P(790, 40, 120), P(850, 40, 120), L_(755, 160, 90), L_(885, 160, 90), L_(820, 178, 140, 'stone'), C(755, 40), C(885, 40), C(820, 40), P(780, 196, 70, 'glass'), P(860, 196, 70, 'glass'), L_(820, 266, 110, 'glass'), C(820, 196), C(620, 0)] },
  { p: 'srsrs', o: [B(620, 0, 40, 'stone'), B(620, 40, 40, 'stone'), C(620, 80), P(700, 0, 140), P(760, 0, 140), P(880, 0, 140), P(940, 0, 140), L_(730, 140, 90), L_(910, 140, 90), C(730, 0), C(910, 0), B(820, 0, 40, 'glass'), C(820, 40), L_(820, 158, 260, 'stone'), P(760, 176, 90, 'glass'), P(880, 176, 90, 'glass'), L_(820, 266, 150), C(820, 176), B(820, 284, 34, 'glass'), C(820, 318)] },
];
let shotCombo = 0, comboT = 0, GG, bodies, puffsLeft, cur, phase, phT, aim, camX, score, lvl, lives, parts, shake, dots, lvlStart, settleT, pops, keyAim, popped, broken, introT, lvlScore, ability;
const im = b => (b.m === 'rock' ? 0 : 1 / b.mass);
function mk(o) { const b = { ...o, vx: 0, vy: 0, sleep: 0, hp: o.m === 'cube' ? 18 : MAT[o.m].hp, max: 0, flash: 0, sup0: 1e9, sup1: -1e9, hit: 0 };
  b.mass = o.m === 'cube' ? 0.9 : o.m === 'rock' ? 1e9 : Math.max(0.3, (o.w * o.h) / 1600 * MAT[o.m].d); b.max = b.hp; return b; }
function load() {
  const L = LEVELS[lvl]; bodies = L.o.map(mk); puffsLeft = L.p.split(''); cur = null; phase = 'intro'; introT = 0; camX = 1e9; parts = []; pops = []; dots = []; settleT = 0; popped = 0; broken = 0; lvlScore = 0; ability = false;
  keyAim = { ang: -0.6, pow: 0.8 }; aim = null;
  // let the fort settle before play
  for (let i = 0; i < 240; i++) stepPhys(true);
  for (const b of bodies) { b.vx = b.vy = 0; b.hp = b.max; }
}
function newPuff() { const t = puffsLeft.shift(); if (!t) return null; return { x: SX, y: SY, vx: 0, vy: 0, r: t === 's' ? 14 : 19, mass: t === 's' ? 2 : 3, t, flying: false, alive: true, life: 0, still: 0, kids: false, rot: 0 }; }
function damage(b, j) { if (b.m === 'rock') return; const d = Math.max(0, j - 55) * 0.05; if (d <= 0) return; b.hp -= d; b.flash = 0.15; if (d > 6) shake = Math.max(shake, Math.min(0.5, d / 120)); }
function collideBox(a, b) {
  const dx = b.x - a.x, dy = b.y - a.y, ox = (a.w + b.w) / 2 - Math.abs(dx), oy = (a.h + b.h) / 2 - Math.abs(dy);
  if (ox <= 0 || oy <= 0) return;
  let nx = 0, ny = 0, pen; if (ox < oy) { nx = Math.sign(dx) || 1; pen = ox; } else { ny = Math.sign(dy) || 1; pen = oy; }
  const ia = im(a), ib = im(b), s = ia + ib; if (!s) return;
  const rvx = b.vx - a.vx, rvy = b.vy - a.vy, vn = rvx * nx + rvy * ny;
  if (vn < 0) { const j = -(1.08) * vn / s; a.vx -= nx * j * ia; a.vy -= ny * j * ia; b.vx += nx * j * ib; b.vy += ny * j * ib;
    const tx = -ny, ty = nx, vt = rvx * tx + rvy * ty, jt = Math.max(-0.6 * j, Math.min(0.6 * j, -vt / s)); a.vx -= tx * jt * ia; a.vy -= ty * jt * ia; b.vx += tx * jt * ib; b.vy += ty * jt * ib;
    if (j > 55) { damage(a, j); damage(b, j); a.sleep = b.sleep = 0; } }
  const corr = Math.max(0, pen - 0.3) * 0.7 / s; a.x -= nx * corr * ia; a.y -= ny * corr * ia; b.x += nx * corr * ib; b.y += ny * corr * ib;
  // record support from below (for tipping)
  if (ny === 1) { b.sup0 = Math.min(b.sup0, Math.max(a.x - a.w / 2, b.x - b.w / 2)); b.sup1 = Math.max(b.sup1, Math.min(a.x + a.w / 2, b.x + b.w / 2)); }
  else if (ny === -1) { a.sup0 = Math.min(a.sup0, Math.max(a.x - a.w / 2, b.x - b.w / 2)); a.sup1 = Math.max(a.sup1, Math.min(a.x + a.w / 2, b.x + b.w / 2)); }
}
function collidePuff(p, b) {
  const cx = Math.max(b.x - b.w / 2, Math.min(p.x, b.x + b.w / 2)), cy = Math.max(b.y - b.h / 2, Math.min(p.y, b.y + b.h / 2));
  let dx = p.x - cx, dy = p.y - cy, d = Math.hypot(dx, dy); if (d >= p.r) return;
  let nx, ny, pen; if (d > 0.01) { nx = dx / d; ny = dy / d; pen = p.r - d; } else { const ox = b.w / 2 + p.r - Math.abs(p.x - b.x), oy = b.h / 2 + p.r - Math.abs(p.y - b.y); if (ox < oy) { nx = Math.sign(p.x - b.x) || -1; ny = 0; pen = ox; } else { nx = 0; ny = Math.sign(p.y - b.y) || -1; pen = oy; } }
  const ip = 1 / p.mass, ib = im(b), s = ip + ib, vn = (p.vx - b.vx) * nx + (p.vy - b.vy) * ny;
  if (vn < 0) { const j = -(1.25) * vn / s; p.vx += nx * j * ip; p.vy += ny * j * ip; b.vx -= nx * j * ib; b.vy -= ny * j * ib; damage(b, j * 1.15); b.sleep = 0;
    p.vx *= 0.8; if (j > 300) puffBits(p.x - nx * p.r, p.y - ny * p.r, b.m === 'cube' ? '#7dff8a' : MAT[b.m]?.c || '#fff', 5); }
  p.x += nx * pen; p.y += ny * pen;
}
function stepPhys(settle) {
  for (const b of bodies) { if (b.m === 'rock') continue; b.sup0 = 1e9; b.sup1 = -1e9; if (b.sleep > 0.6 && !settle) continue; b.vy += GRAV * H; b.x += b.vx * H; b.y += b.vy * H; }
  for (let it = 0; it < 6; it++) {
    for (let i = 0; i < bodies.length; i++) for (let k = i + 1; k < bodies.length; k++) collideBox(bodies[i], bodies[k]);
    for (const b of bodies) { if (b.m === 'rock') continue; const bot = b.y + b.h / 2; if (bot > GY) { b.y -= bot - GY; if (b.vy > 0) { const j = b.vy * b.mass; if (j > 55) damage(b, j); b.vy = -b.vy * 0.08; } b.vx *= 0.97; b.sup0 = Math.min(b.sup0, b.x - b.w / 2); b.sup1 = Math.max(b.sup1, b.x + b.w / 2); } }
  }
  for (const b of bodies) { if (b.m === 'rock') continue;
    // tipping: centre of mass beyond what holds it up -> slide/fall that way
    if (b.sup1 > b.sup0 && (b.x < b.sup0 || b.x > b.sup1)) { const dir = b.x < b.sup0 ? -1 : 1; b.vx += dir * 260 * H * (b.h > b.w ? 1.6 : 1); b.sleep = 0; }
    const sp = Math.abs(b.vx) + Math.abs(b.vy); if (sp < 6) b.sleep += H; else b.sleep = 0; if (b.sleep > 0.3) { b.vx *= 0.8; } }
}
function puffBits(x, y, col, n) { for (let i = 0; i < n; i++) { const a = rand(0, 6.28), v = rand(60, 260); parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 120, life: rand(0.4, 0.9), max: 0.9, col, s: rand(4, 9), rot: rand(0, 6), vr: rand(-10, 10) }); } }
function poof(x, y, n = 8, col = '#ffffff') { for (let i = 0; i < n; i++) { const a = rand(0, 6.28), v = rand(20, 90); parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0.7, max: 0.7, col, s: rand(12, 22), cloud: true }); } }
function launch(vx, vy) { shotCombo = 0; GG && (GG.fx.sfx('shoot'), GG.fx.buzz(20)); cur.vx = vx; cur.vy = vy; cur.flying = true; phase = 'fly'; ability = cur.t === 's'; aim = null; }
function trajectory(vx, vy) { const d = []; let x = SX, y = SY; for (let i = 0; i < 26; i++) { x += vx * 0.035; vy += GRAV * 0.035; y += vy * 0.035; d.push([x, y]); if (y > GY) break; } return d; }
function useAbility() { if (!ability || !cur || !cur.flying) return; ability = false; const kids = [-0.22, 0.22].map(a => { const c = Math.cos(a), s = Math.sin(a); return { ...cur, vx: cur.vx * c - cur.vy * s, vy: cur.vx * s + cur.vy * c, kids: true }; }); cur.extra = kids; poof(cur.x, cur.y, 6, '#bfe8ff'); GG && GG.fx.sfx('dash'); }
let S = 1, OX = 0, OY = 0;
function layout(G) { const port = G.H > G.W * 1.2; S = Math.min(Math.max(G.W / (port ? 860 : WW), 0.42), (G.H - G.top - 10) / (port ? 520 : 600)); OY = Math.min(G.H - 70 * S - 10, G.top + (G.H - G.top) * (port ? 0.74 : 0.86)) - GY * S; }
const view = G => G.W / S;
game2d({
  id: 'slingsmash', title: 'Sling Smash', bg: '#8fd0ff',
  keys: '[↑] [↓] aim · [←] [→] power · [Space] launch · [Space] / [Shift] split blue Puff', howto: 'Drag back anywhere and let go to launch a Puff. Knock out every grumpy cube!<br>Blue Puffs split in three \u2014 tap in mid-air. Pop several cubes with one shot for a COMBO multiplier! Keys: \u2191\u2193 aim, \u2190\u2192 power, Space launch/split.',
  init(G) {
    G.onResize = layout;
    G.onDown((x, y) => { if (phase === 'fly' && cur && cur.flying) { useAbility(); return; } if (phase !== 'aim') return; aim = { x0: x, y0: y, dx: 0, dy: 0 }; });
    G.onMove((x, y, down) => { if (!aim || !down) return; let dx = (x - aim.x0) / S, dy = (y - aim.y0) / S; const d = Math.hypot(dx, dy); if (d > MAXP) { dx *= MAXP / d; dy *= MAXP / d; } aim.dx = dx; aim.dy = dy; });
    G.onUp(() => { if (!aim) return; const d = Math.hypot(aim.dx, aim.dy); if (phase === 'aim' && d > 18) launch(-aim.dx * POW, -aim.dy * POW); aim = null; });
    G.onPress(k => {
      if (k === 'dash' || k === 'use') useAbility();
      if (k === 'act') { if (phase === 'aim') { const p = keyAim.pow * MAXP; launch(Math.cos(keyAim.ang) * p * POW, Math.sin(keyAim.ang) * p * POW); } else useAbility(); }
    });
  },
  start(G) { GG = G; shotCombo = 0; window.__slTest = () => { lives = 1; puffsLeft = []; }; layout(G); lvl = 0; lives = 3; score = 0; shake = 0; load(); },
  update(G, dt) {
    if (!bodies) return;
    for (const p of parts) { p.x += p.vx * dt; p.y += p.vy * dt; if (!p.cloud) p.vy += 600 * dt; else { p.vx *= 0.95; p.vy *= 0.95; } p.life -= dt; if (p.rot != null) p.rot += p.vr * dt; } parts = parts.filter(p => p.life > 0);
    for (const p of pops) p.t += dt; pops = pops.filter(p => p.t < 1.2);
    shake = Math.max(0, shake - dt * 1.5); comboT = Math.max(0, comboT - dt);
    if (phase === 'aim') { if (G.held('up')) keyAim.ang -= dt * 1.2; if (G.held('down')) keyAim.ang += dt * 1.2; if (G.held('left')) keyAim.pow -= dt * 0.8; if (G.held('right')) keyAim.pow += dt * 0.8;
      keyAim.ang = Math.max(-1.45, Math.min(0.5, keyAim.ang)); keyAim.pow = Math.max(0.25, Math.min(1, keyAim.pow)); }
    const n = Math.max(1, Math.round(dt / H));
    for (let s = 0; s < n; s++) {
      stepPhys(false);
      const fl = cur && cur.flying ? [cur, ...(cur.extra || [])] : [];
      for (const p of fl) { if (!p.alive) continue; p.vy += GRAV * H; p.x += p.vx * H; p.y += p.vy * H; p.rot += p.vx * H * 0.05; p.life += H;
        for (const b of bodies) collidePuff(p, b);
        if (p.y + p.r > GY) { p.y = GY - p.r; if (p.vy > 0) p.vy *= -0.35; p.vx *= 0.92; }
        if (Math.abs(p.vx) + Math.abs(p.vy) < 25) p.still += H; else p.still = 0;
        if (p.x > WW + 150 || p.x < -150 || p.still > 0.6 || p.life > 8) { p.alive = false; poof(p.x, p.y, 8); } }
    }
    // pop cubes / break blocks
    for (let i = bodies.length - 1; i >= 0; i--) { const b = bodies[i]; b.flash = Math.max(0, b.flash - dt);
      if (b.hp <= 0 || b.y > GY + 200 || b.x < -200 || b.x > WW + 200) { bodies.splice(i, 1);
        if (b.m === 'cube') { popped++; shotCombo++; comboT = 1.2; const pts = 500 * Math.min(4, shotCombo); lvlScore += pts; poof(b.x, b.y, 12, '#9dffa8'); pops.push({ x: b.x, y: b.y, t: 0, s: shotCombo > 1 ? pts + ' x' + Math.min(4, shotCombo) : String(pts), c: shotCombo > 1 ? '#ffd23f' : '#7dff8a' }); shake = Math.max(shake, 0.3); G.fx.sfx(shotCombo > 1 ? 'combo' : 'boom'); G.fx.combo(shotCombo); G.fx.buzz(40); if (shotCombo >= 3) G.fx.flash('#ffd23f', 0.2); }
        else { broken++; lvlScore += 50; puffBits(b.x, b.y, MAT[b.m].c, 10); G.fx.sfx('hit'); } } }
    const cubes = bodies.filter(b => b.m === 'cube').length;
    G.setScore(score + lvlScore);
    if (phase === 'intro') { introT += dt; if (introT > 1.6) { phase = 'aim'; cur = newPuff(); } }
    else if (phase === 'fly') {
      const all = [cur, ...(cur.extra || [])]; const done = all.every(p => !p.alive);
      const calm = bodies.every(b => b.sleep > 0.25 || b.m === 'rock');
      if (done) { settleT += dt; if (cubes === 0 && settleT > 0.6) { phase = 'win'; phT = 0; G.fx.sfx('power'); const bonus = puffsLeft.length * 1000; lvlScore += bonus; if (bonus) pops.push({ x: SX, y: SY - 60, t: 0, s: '+' + bonus, c: '#ffd23f' }); }
        else if (settleT > 0.8 && (calm || settleT > 3)) { if (puffsLeft.length) { cur = newPuff(); phase = 'aim'; settleT = 0; } else { phase = 'fail'; phT = 0; } } }
    } else if (phase === 'win') { phT += dt; if (phT > 1.8) { score += lvlScore; lvl++; if (lvl >= LEVELS.length) { phase = 'done'; G.over(score + lives * 1500, 'All forts smashed!'); } else load(); } }
    else if (phase === 'fail') { phT += dt; if (phT > 1.6) { lives--; if (lives <= 0) { phase = 'done'; G.over(score + lvlScore, 'The cubes held out!'); } else load(); } }
    // camera: show the fort during intro, the sling while aiming, follow the Puff in flight
    const vw = view(G), maxC = Math.max(0, WW - vw);
    let tx = phase === 'intro' ? (introT < 0.9 ? maxC : 0) : phase === 'fly' && cur ? cur.x - vw * 0.35 : phase === 'aim' ? 0 : maxC;
    if (phase === 'fly' && cur && !cur.alive) tx = maxC;
    tx = Math.max(0, Math.min(maxC, tx)); if (camX > 1e8) camX = maxC; camX += (tx - camX) * Math.min(1, dt * (phase === 'fly' ? 5 : 2.5));
    window.__dbg = { lvl, phase, lives, cubes, puffs: puffsLeft.length, score: score + lvlScore, bodies: bodies.length };
  },
  draw(G, ctx, t) {
    if (!bodies) { layout(G); lvl = 0; lives = 3; score = 0; shake = 0; load(); phase = 'menu'; }
    const sg = ctx.createLinearGradient(0, 0, 0, G.H); sg.addColorStop(0, '#5aa8ff'); sg.addColorStop(0.65, '#bfe6ff'); sg.addColorStop(1, '#fff0d2'); ctx.fillStyle = sg; ctx.fillRect(0, 0, G.W, G.H);
    const shx = shake ? rand(-8, 8) * shake : 0, shy = shake ? rand(-6, 6) * shake : 0;
    ctx.save(); ctx.translate(shx, OY + shy); ctx.scale(S, S); ctx.translate(-camX, 0);
    // sun, parallax hills & clouds
    { const sx = camX * 0.85 + view(G) * 0.8, sy = 40; ctx.save(); ctx.translate(sx, sy); ctx.rotate(t * 0.15); ctx.fillStyle = 'rgba(255,240,170,.35)'; for (let k = 0; k < 10; k++) { ctx.rotate(Math.PI / 5); ctx.fillRect(-4, 34, 8, 26 + Math.sin(t * 2 + k) * 5); } ctx.restore(); const sg2 = ctx.createRadialGradient(sx, sy, 4, sx, sy, 34); sg2.addColorStop(0, '#fffbe0'); sg2.addColorStop(1, '#ffd84a'); ctx.fillStyle = sg2; ctx.beginPath(); ctx.arc(sx, sy, 30, 0, 7); ctx.fill(); }
    for (let i = 0; i < 7; i++) { const x = i * 220 + camX * 0.5 - 100 + ((t * 8 + i * 40) % 220) - 110, y = 70 + (i * 37) % 90; ctx.fillStyle = 'rgba(255,255,255,.9)'; rr(ctx, x, y, 130, 32, 16); ctx.fill(); rr(ctx, x + 30, y - 20, 64, 32, 16); ctx.fill(); }
    for (const [f, col, hgt] of [[0.6, '#9cc9a6', 140], [0.3, '#76b86f', 90]]) { ctx.fillStyle = col; for (let i = -2; i < 12; i++) { const x = i * 160 + camX * f; ctx.beginPath(); ctx.ellipse(x, GY, 130, hgt + (i * 31 % 40), 0, Math.PI, 0); ctx.fill(); } }
    // ground
    const gg = ctx.createLinearGradient(0, GY, 0, GY + 200); gg.addColorStop(0, '#5cc85a'); gg.addColorStop(0.12, '#3fa34d'); gg.addColorStop(0.13, '#a8703c'); gg.addColorStop(1, '#6b4426'); ctx.fillStyle = gg; ctx.fillRect(camX - 200, GY, view(G) + 400, 400);
    for (let x = Math.floor((camX - 100) / 40) * 40; x < camX + view(G) + 100; x += 40) { ctx.fillStyle = 'rgba(0,0,0,.08)'; if ((x / 40) % 3 === 0) ctx.fillRect(x + 6, GY + 50, 24, 24); ctx.fillStyle = '#6fdc6a'; ctx.fillRect(x, GY - 4, 6, 6); ctx.fillRect(x + 18, GY - 6, 5, 8); }
    // sling back arm
    ctx.fillStyle = '#7a4a26'; rr(ctx, SX - 8, SY + 10, 16, GY - SY - 10, 5); ctx.fill(); ctx.save(); ctx.translate(SX, SY + 14); ctx.rotate(-0.35); block(ctx, -6, -42, 12, 44, '#8a5a2b', 4); ctx.restore();
    const pull = aim ? [SX + aim.dx, SY + aim.dy] : phase === 'aim' && cur && !aim && G.pointer ? null : null;
    const kp = phase === 'aim' && !aim ? [SX - Math.cos(keyAim.ang) * keyAim.pow * MAXP * 0.25, SY - Math.sin(keyAim.ang) * keyAim.pow * MAXP * 0.25] : null;
    const hold = pull || kp || [SX, SY];
    if (phase === 'aim' && cur) { ctx.strokeStyle = '#4a2a14'; ctx.lineWidth = 6; ctx.beginPath(); ctx.moveTo(SX - 16, SY - 22); ctx.lineTo(hold[0], hold[1]); ctx.stroke(); }
    // trajectory preview
    if (phase === 'aim' && cur) { const v = aim ? [-aim.dx * POW, -aim.dy * POW] : [Math.cos(keyAim.ang) * keyAim.pow * MAXP * POW, Math.sin(keyAim.ang) * keyAim.pow * MAXP * POW];
      if (!aim || Math.hypot(aim.dx, aim.dy) > 18) trajectory(v[0], v[1]).forEach(([x, y], i) => { if (i % 2) return; ctx.fillStyle = `rgba(255,255,255,${0.9 - i * 0.03})`; ctx.beginPath(); ctx.arc(x, y, 4.5 - i * 0.1, 0, 7); ctx.fill(); }); }
    // waiting puffs
    puffsLeft.forEach((tp, i) => drawPuff(ctx, { x: SX - 46 - i * 34, y: GY - (tp === 's' ? 14 : 19), r: tp === 's' ? 14 : 19, t: tp, rot: 0 }, t + i));
    // bodies
    for (const b of bodies) drawBody(ctx, b, t);
    // active puff
    if (cur && phase === 'aim') drawPuff(ctx, { ...cur, x: hold[0], y: hold[1] }, t);
    if (cur && cur.flying) for (const p of [cur, ...(cur.extra || [])]) if (p.alive) drawPuff(ctx, p, t);
    if (phase === 'aim' && cur && !aim) { const pw = keyAim.pow, bx = SX - 40, by2 = SY + 40; ctx.fillStyle = 'rgba(20,30,60,.55)'; rr(ctx, bx, by2, 80, 12, 6); ctx.fill(); const pg = ctx.createLinearGradient(bx, 0, bx + 80, 0); pg.addColorStop(0, '#3fd65a'); pg.addColorStop(0.6, '#ffd23f'); pg.addColorStop(1, '#ff4f5e'); ctx.fillStyle = pg; rr(ctx, bx + 2, by2 + 2, 76 * pw, 8, 4); ctx.fill(); }
    if (phase === 'aim' && cur) { ctx.strokeStyle = '#5a341a'; ctx.lineWidth = 6; ctx.beginPath(); ctx.moveTo(SX + 14, SY - 24); ctx.lineTo(hold[0], hold[1]); ctx.stroke(); }
    ctx.save(); ctx.translate(SX, SY + 14); ctx.rotate(0.35); block(ctx, -6, -42, 12, 44, '#a8703c', 4); ctx.restore();
    // particles
    for (const p of parts) { ctx.globalAlpha = Math.max(0, p.life / p.max); if (p.cloud) { ctx.fillStyle = p.col; ctx.beginPath(); ctx.arc(p.x, p.y, p.s * (1.4 - p.life / p.max * 0.4), 0, 7); ctx.fill(); }
      else { ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot); ctx.fillStyle = p.col; ctx.fillRect(-p.s / 2, -p.s / 4, p.s, p.s / 2); ctx.restore(); } } ctx.globalAlpha = 1;
    for (const p of pops) { ctx.globalAlpha = Math.max(0, 1 - p.t / 1.2); text(ctx, p.s, p.x, p.y - 30 - p.t * 50, 30, p.c, 'center', 900); } ctx.globalAlpha = 1;
    ctx.restore();
    // HUD
    if (G.state === 'play' || phase === 'menu') {
      text(ctx, 'Fort ' + (lvl + 1) + '/' + LEVELS.length, 14, G.top + 14, 15, '#14203a', 'left');
      for (let i = 0; i < lives; i++) { const x = 18 + i * 20, y = G.top + 36; ctx.fillStyle = '#ff4f5e'; ctx.beginPath(); ctx.arc(x - 3, y, 5, 0, 7); ctx.arc(x + 3, y, 5, 0, 7); ctx.moveTo(x - 8, y + 1); ctx.lineTo(x, y + 9); ctx.lineTo(x + 8, y + 1); ctx.fill(); }
      if (phase === 'win') text(ctx, 'Fort smashed!', G.W / 2, G.H * 0.35, 34, '#ffd23f', 'center', 900);
      if (phase === 'fail') text(ctx, 'Out of Puffs!', G.W / 2, G.H * 0.35, 34, '#ff4f5e', 'center', 900);
      if (comboT > 0 && shotCombo > 1) { ctx.globalAlpha = Math.min(1, comboT * 2); text(ctx, 'COMBO x' + Math.min(4, shotCombo), G.W / 2, G.H * 0.25, 30 + comboT * 6, '#ffd23f', 'center', 900); ctx.globalAlpha = 1; }
      if (ability && cur && cur.flying) text(ctx, matchMedia('(hover:hover)').matches ? 'SPACE to split!' : 'TAP to split!', G.W / 2, G.top + 30, 18, '#ffffff');
    }
  },
});
function drawPuff(ctx, p, t) {
  const blue = p.t === 's', c = blue ? '#4fb3ff' : '#ff5a4f', r = p.r;
  ctx.save(); ctx.translate(p.x, p.y);
  ctx.fillStyle = 'rgba(0,0,0,.18)'; ctx.beginPath(); ctx.ellipse(0, r * 0.9, r * 0.8, r * 0.25, 0, 0, 7); ctx.fill();
  ctx.rotate(p.flying ? p.rot : Math.sin(t * 3) * 0.08);
  const g = ctx.createRadialGradient(-r * 0.3, -r * 0.4, r * 0.2, 0, 0, r); g.addColorStop(0, shade(c, 1.3)); g.addColorStop(1, c); ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(0, 0, r, 0, 7); ctx.fill();
  ctx.fillStyle = shade(c, 0.8); for (const a of [-0.5, 0, 0.5]) { ctx.beginPath(); ctx.ellipse(Math.sin(a) * r * 0.4, -r * 0.95, r * 0.18, r * 0.32, a, 0, 7); ctx.fill(); }
  ctx.fillStyle = '#fff3e0'; ctx.beginPath(); ctx.ellipse(0, r * 0.35, r * 0.6, r * 0.45, 0, 0, 7); ctx.fill();
  for (const sx of [-1, 1]) { ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(sx * r * 0.32, -r * 0.12, r * 0.24, 0, 7); ctx.fill(); ctx.fillStyle = '#15151c'; ctx.beginPath(); ctx.arc(sx * r * 0.32 + r * 0.06, -r * 0.1, r * 0.11, 0, 7); ctx.fill();
    ctx.fillStyle = '#15151c'; ctx.save(); ctx.translate(sx * r * 0.32, -r * 0.42); ctx.rotate(sx * 0.35); ctx.fillRect(-r * 0.22, -r * 0.05, r * 0.44, r * 0.11); ctx.restore(); }
  ctx.fillStyle = '#ffb02e'; ctx.beginPath(); ctx.moveTo(-r * 0.15, r * 0.12); ctx.lineTo(r * 0.15, r * 0.12); ctx.lineTo(0, r * 0.38); ctx.fill();
  ctx.restore();
}
function drawBody(ctx, b, t) {
  const x = b.x - b.w / 2, y = b.y - b.h / 2;
  if (b.m === 'cube') {
    const sq = 1 + Math.sin(t * 4 + b.x) * 0.04;
    ctx.save(); ctx.translate(b.x, b.y + b.h / 2); ctx.scale(1 / sq, sq); const w = b.w, h = b.h;
    block(ctx, -w / 2, -h, w, h, b.flash ? '#e8ffe8' : '#57c24a', 7);
    ctx.fillStyle = '#3f9a36'; ctx.fillRect(-w * 0.3, -h * 0.98, w * 0.15, h * 0.12); ctx.fillRect(w * 0.12, -h * 0.98, w * 0.2, h * 0.1);
    for (const sx of [-1, 1]) { ctx.fillStyle = '#fff'; ctx.fillRect(sx * w * 0.2 - w * 0.12, -h * 0.68, w * 0.24, h * 0.22); ctx.fillStyle = '#111'; ctx.fillRect(sx * w * 0.2 - w * 0.05, -h * 0.62, w * 0.11, h * 0.13);
      ctx.save(); ctx.translate(sx * w * 0.2, -h * 0.74); ctx.rotate(sx * 0.4); ctx.fillStyle = '#1f4a1a'; ctx.fillRect(-w * 0.16, -h * 0.04, w * 0.32, h * 0.08); ctx.restore(); }
    ctx.fillStyle = '#1f4a1a'; ctx.fillRect(-w * 0.18, -h * 0.3, w * 0.36, h * 0.07); ctx.fillStyle = '#fff'; ctx.fillRect(-w * 0.12, -h * 0.3, w * 0.07, h * 0.07); ctx.fillRect(w * 0.05, -h * 0.3, w * 0.07, h * 0.07);
    if (b.hp < b.max * 0.6) { ctx.fillStyle = 'rgba(80,40,120,.5)'; ctx.beginPath(); ctx.arc(w * 0.22, -h * 0.58, w * 0.14, 0, 7); ctx.fill(); }
    ctx.restore(); return;
  }
  const M = MAT[b.m], col = b.flash ? '#ffffff' : M.c;
  if (b.m === 'glass') { ctx.globalAlpha = 0.78; block(ctx, x, y, b.w, b.h, col, 4); ctx.globalAlpha = 1; ctx.strokeStyle = 'rgba(255,255,255,.8)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x + b.w * 0.2, y + b.h * 0.8); ctx.lineTo(x + b.w * 0.5, y + b.h * 0.2); ctx.stroke(); }
  else { block(ctx, x, y, b.w, b.h, col, b.m === 'rock' ? 10 : 4);
    if (b.m === 'wood') { ctx.strokeStyle = 'rgba(110,60,20,.45)'; ctx.lineWidth = 1.5; const horiz = b.w > b.h; for (let i = 1; i < 3; i++) { ctx.beginPath(); if (horiz) { ctx.moveTo(x + 4, y + b.h * i / 3); ctx.lineTo(x + b.w - 4, y + b.h * i / 3); } else { ctx.moveTo(x + b.w * i / 3, y + 4); ctx.lineTo(x + b.w * i / 3, y + b.h - 4); } ctx.stroke(); } }
    else { ctx.fillStyle = 'rgba(40,50,70,.25)'; for (let i = 0; i < 4; i++) ctx.fillRect(x + ((i * 37 + b.w * 3) % (b.w - 6)) + 2, y + ((i * 23 + b.h * 7) % (b.h - 6)) + 2, 4, 4); if (b.m === 'rock') { ctx.fillStyle = '#5cc85a'; rr(ctx, x, y - 4, b.w, 10, 5); ctx.fill(); } } }
  if (b.m !== 'rock' && b.hp < b.max * 0.65) { ctx.strokeStyle = 'rgba(30,20,10,.6)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x + b.w * 0.3, y); ctx.lineTo(x + b.w * 0.45, y + b.h * 0.5); ctx.lineTo(x + b.w * 0.35, y + b.h); if (b.hp < b.max * 0.35) { ctx.moveTo(x + b.w * 0.45, y + b.h * 0.5); ctx.lineTo(x + b.w * 0.8, y + b.h * 0.6); } ctx.stroke(); }
}
