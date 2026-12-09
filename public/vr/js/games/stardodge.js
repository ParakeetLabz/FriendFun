// Star Dodge — weave through bullet storms from an orbital station. Graze shots for bonus points.
import { game2d, rr, text, PAL, rand } from '../vr2d.js?v=1';
const FW = 360, FH = 640; // logical field
let S, sc = 1, ox = 0, oy = 0, stars, sprites = {}, drag = null, G_;
const COLS = { pink: '#ff4f9a', cyan: '#21d4c4', yel: '#ffd23f', blue: '#3d7bff', orange: '#ff7a1a', purple: '#b05cff', white: '#eef2ff', green: '#3fd65a' };
function sprite(col, r) {
  const k = col + r; if (sprites[k]) return sprites[k];
  const s = Math.ceil(r * 2.5), c = document.createElement('canvas'); c.width = c.height = s * 2; const x = c.getContext('2d');
  const g = x.createRadialGradient(s, s, 0, s, s, s); g.addColorStop(0, '#ffffff'); g.addColorStop(0.28, '#ffffff'); g.addColorStop(0.36, col); g.addColorStop(0.55, col + '88'); g.addColorStop(1, col + '00');
  x.fillStyle = g; x.fillRect(0, 0, s * 2, s * 2); return (sprites[k] = { c, s });
}
const PHASES = [
  { name: 'Ring Volley', hp: 340 }, { name: 'Spiral Arms', hp: 400 }, { name: 'Aimed Fans', hp: 400 }, { name: 'Mine Field', hp: 440 },
  { name: 'Curtain Rain', hp: 440 }, { name: 'Twin Vortex', hp: 500 }, { name: 'Core Overload', hp: 620 },
];
function fit(G) { sc = Math.min(G.W / FW, (G.H - G.top - 8) / FH); ox = (G.W - FW * sc) / 2; oy = G.top + Math.max(0, (G.H - G.top - FH * sc) / 2); }
function shoot(x, y, ang, sp, col = 'pink', r = 5, o = {}) { if (S.b.length > 900) return; S.b.push({ x, y, vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp, r, col, g: false, acc: o.acc || 0, turn: o.turn || 0, life: o.life || 0, burst: o.burst || 0, t: 0 }); }
function ring(n, sp, col, r, off = 0, o) { for (let i = 0; i < n; i++) shoot(S.bx, S.by + 30, off + i * Math.PI * 2 / n, sp, col, r, o); }
function aim() { return Math.atan2(S.py - (S.by + 30), S.px - S.bx); }
function hard() { return 1 + S.loop * 0.25; }
function pattern(dt) {
  const P = S.phase, k = hard(), t = S.pt; S.cd -= dt;
  if (S.cd > 0) return;
  switch (P) {
    case 0: ring(Math.round(18 * k), 95 * k, 'pink', 6, t * 0.7); if (Math.floor(t * 1.2) % 3 === 0) ring(10, 60 * k, 'yel', 9, t); S.cd = 0.9 / k; break;
    case 1: for (let a = 0; a < 4; a++) shoot(S.bx, S.by + 30, t * 2.1 + a * Math.PI / 2, 110 * k, 'cyan', 5); for (let a = 0; a < 4; a++) shoot(S.bx, S.by + 30, -t * 1.6 + a * Math.PI / 2 + 0.4, 80 * k, 'purple', 5); S.cd = 0.085 / Math.sqrt(k); break;
    case 2: { const a0 = aim(), n = 5 + 2 * Math.round(k); for (let i = 0; i < n; i++) shoot(S.bx, S.by + 30, a0 + (i - (n - 1) / 2) * 0.16, 150 * k, 'orange', 5, { acc: 30 }); if (Math.floor(t * 2) % 2) ring(14, 70, 'blue', 4, t); S.cd = 0.62 / k; break; }
    case 3: { for (let i = 0; i < 2; i++) shoot(S.bx + rand(-90, 90), S.by + 30, rand(0.6, 2.5), rand(50, 90), 'yel', 10, { life: rand(1.1, 1.9), burst: Math.round(10 * k) }); S.cd = 0.55 / k; break; }
    case 4: { for (let i = 0; i < 3; i++) shoot(rand(0, FW), -6, Math.PI / 2 + rand(-0.08, 0.08), rand(90, 150) * k, 'blue', 4); if (Math.floor(t * 3) % 6 === 0) { const a0 = aim(); for (let i = -2; i <= 2; i++) shoot(S.bx, S.by + 30, a0 + i * 0.1, 160 * k, 'pink', 6); } S.cd = 0.06 / k; break; }
    case 5: { for (const sgn of [1, -1]) for (let a = 0; a < 3; a++) shoot(S.bx + sgn * 70, S.by + 10, sgn * t * 1.9 + a * 2.094, 95 * k, sgn > 0 ? 'cyan' : 'pink', 5, { turn: sgn * 0.35 }); S.cd = 0.11 / Math.sqrt(k); break; }
    default: { ring(Math.round(24 * k), 85 * k, 'white', 5, t * 1.3); ring(12, 120 * k, 'orange', 7, -t); const a0 = aim(); for (let i = -1; i <= 1; i++) shoot(S.bx, S.by + 30, a0 + i * 0.22, 190 * k, 'yel', 5); S.cd = 0.75 / k; }
  }
}
function boom(x, y, col, n = 16, sp = 160) { for (let i = 0; i < n; i++) { const a = rand(0, 6.283), v = rand(0.3, 1) * sp; S.fx.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: rand(0.4, 0.9), max: 0.9, col, r: rand(1.5, 3.5) }); } }
function float(x, y, s, col) { S.fl.push({ x, y, s, col, life: 1 }); }
function hud() { G_.setScore(Math.floor(S.score), Math.floor(S.score).toLocaleString() + '  ' + '♥'.repeat(Math.max(0, S.lives)) + '  ' + '✦'.repeat(Math.max(0, S.bombs || 0))); }
game2d({
  id: 'stardodge', title: 'Star Dodge', bg: '#05060f',
  howto: 'Drag anywhere (your ship follows your finger, not under it), or use arrows/WASD — hold Shift for slow focus. Your ship fires on its own. Only the tiny glowing core is your hitbox: slip close to bullets to GRAZE for bonus points. Break all 7 station phases; 3 lives. Space (or GO) fires a STAR BOMB that wipes every bullet — you get 1 per life plus 1 for every 40 grazes.',
  keys: '[WASD] / [Arrows] move · [Shift] slow focus · [Space] star bomb · fires on its own',
  padAlways: false, padR: ['act'],
  init(G) {
    G_ = G; G.onResize = fit; fit(G);
    stars = Array.from({ length: 140 }, () => ({ x: Math.random() * FW, y: Math.random() * FH, z: Math.random() * 0.9 + 0.1 }));
    G.onDown((x, y) => { drag = { x, y }; });
    G.onMove((x, y, down) => { if (!down || !drag || !S) return; S.px += (x - drag.x) / sc * 1.25; S.py += (y - drag.y) / sc * 1.25; drag = { x, y }; });
    G.onUp(() => { drag = null; });
    addEventListener('keydown', e => { if (e.key === 'Shift' && S) S.focus = true; }); addEventListener('keyup', e => { if (e.key === 'Shift' && S) S.focus = false; });
    S = null;
    G.onPress(k => { if (k === 'act' && S && S.bombs > 0 && S.bombT <= 0) { S.bombs--; S.bombT = 1; S.inv = Math.max(S.inv, 1); for (const b of S.b) { S.score += 2; S.fx.push({ x: b.x, y: b.y, vx: 0, vy: -60, life: 0.4, max: 0.4, col: '#9ff7ff', r: 2.5 }); } S.b = []; S.shake = 0.3; G.fx.sfx('boom'); G.fx.flash('#9ff7ff', 0.45); G.fx.shake(1); G.fx.buzz(80); float(S.px, S.py - 30, 'STAR BOMB', '#9ff7ff'); } });
  },
  start(G) {
    S = { px: FW / 2, py: FH - 90, b: [], shots: [], fx: [], fl: [], score: 0, lives: 3, inv: 2, phase: 0, loop: 0, hp: PHASES[0].hp, pt: 0, cd: 1.2, bx: FW / 2, by: 110, grazes: 0, t: 0, fire: 0, flash: 0, banner: 2, focus: false, shake: 0, bombs: 1, bombT: 0 };
    hud(); window.__dbg = { phase: 0, lives: 3 };
  },
  update(G, dt) {
    S.t += dt; S.pt += dt; S.bombT -= dt; if (G.held('dash')) S.focus = true; else if (!G.held('dash') && S.focus && !S._shiftKey) S.focus = false;
    // movement (keyboard)
    const spd = S.focus ? 95 : 210; let dx = 0, dy = 0; if (G.held('left')) dx--; if (G.held('right')) dx++; if (G.held('up')) dy--; if (G.held('down')) dy++;
    S.px += dx * spd * dt; S.py += dy * spd * dt; S.px = Math.max(8, Math.min(FW - 8, S.px)); S.py = Math.max(170, Math.min(FH - 14, S.py));
    // boss drift
    S.bx = FW / 2 + Math.sin(S.t * 0.6) * 70; S.by = 105 + Math.sin(S.t * 1.1) * 12;
    // player fire
    S.fire -= dt; if (S.fire <= 0) { S.fire = 0.08; S.shots.push({ x: S.px - 6, y: S.py - 12 }, { x: S.px + 6, y: S.py - 12 }); }
    for (let i = S.shots.length - 1; i >= 0; i--) { const s = S.shots[i]; s.y -= 560 * dt; if (Math.abs(s.x - S.bx) < 60 && Math.abs(s.y - S.by) < 34 && S.banner <= 0.8) { S.shots.splice(i, 1); S.hp -= 1; S.score += 2; S.flash = 0.06; if (Math.random() < 0.3) boom(s.x, s.y, '#ffd23f', 2, 80); continue; } if (s.y < -10) S.shots.splice(i, 1); }
    // phases
    if (S.banner > 0) S.banner -= dt; else pattern(dt);
    if (S.hp <= 0) {
      boom(S.bx, S.by, '#ff7a1a', 40, 260); boom(S.bx, S.by, '#ffd23f', 30, 180); S.shake = 0.5;
      for (const b of S.b) { S.score += 5; S.fx.push({ x: b.x, y: b.y, vx: 0, vy: -40, life: 0.4, max: 0.4, col: '#ffd23f', r: 2.5 }); } S.b = [];
      const bonus = 1000 * (S.phase + 1) * (1 + S.loop); S.score += bonus; float(S.bx, S.by + 60, 'PHASE BREAK +' + bonus, '#ffd23f'); G.fx.sfx('boom'); G.fx.shake(1.2); G.fx.flash('#ffd23f', 0.3); G.fx.buzz([40, 30, 40]);
      S.phase++; if (S.phase >= PHASES.length) { S.phase = 0; S.loop++; S.lives = Math.min(5, S.lives + 1); float(FW / 2, FH / 2, 'STATION MK ' + (S.loop + 1) + '  +1 ♥', '#3fd65a'); }
      S.hp = Math.round(PHASES[S.phase].hp * (1 + S.loop * 0.4)); S.pt = 0; S.cd = 0; S.banner = 1.8; S.inv = Math.max(S.inv, 1);
    }
    // bullets
    const HR = 2.6, GR = 15;
    for (let i = S.b.length - 1; i >= 0; i--) {
      const b = S.b[i]; b.t += dt;
      if (b.turn) { const a = Math.atan2(b.vy, b.vx) + b.turn * dt, v = Math.hypot(b.vx, b.vy); b.vx = Math.cos(a) * v; b.vy = Math.sin(a) * v; }
      if (b.acc) { const v = Math.hypot(b.vx, b.vy); b.vx *= (v + b.acc * dt) / v; b.vy *= (v + b.acc * dt) / v; }
      b.x += b.vx * dt; b.y += b.vy * dt;
      if (b.burst && b.t >= b.life) { const n = b.burst, o = rand(0, 6.28); for (let j = 0; j < n; j++) shoot(b.x, b.y, o + j * 6.283 / n, 85 * hard(), 'orange', 4); boom(b.x, b.y, '#ffd23f', 8, 90); S.b.splice(i, 1); continue; }
      if (b.x < -30 || b.x > FW + 30 || b.y < -40 || b.y > FH + 30) { S.b.splice(i, 1); continue; }
      const d = Math.hypot(b.x - S.px, b.y - S.py);
      if (d < HR + b.r * 0.72 && S.inv <= 0) {
        S.lives--; S.inv = 2.2; S.shake = 0.4; S.bombs = Math.max(S.bombs, 1); G.fx.sfx('hurt'); G.fx.flash('#ff3b4f', 0.35); G.fx.buzz(120); boom(S.px, S.py, '#21d4c4', 30, 200); hud();
        for (const q of S.b) if (Math.hypot(q.x - S.px, q.y - S.py) < 110) { q.x = -999; } // clear nearby bullets
        if (S.lives <= 0) { window.__dbg = { phase: S.phase, lives: 0, score: Math.floor(S.score) }; return G.over(Math.floor(S.score), `Ship lost in phase ${S.phase + 1 + S.loop * 7} · ${S.grazes} grazes`); }
        break;
      }
      if (!b.g && d < GR + b.r && S.inv <= 0) { b.g = true; S.grazes++; S.score += 25 * (1 + S.loop); if (S.grazes % 5 === 0) G.fx.sfx('tap'); if (S.grazes % 40 === 0) { S.bombs = Math.min(3, S.bombs + 1); float(S.px, S.py - 40, '+1 STAR BOMB', '#9ff7ff'); G.fx.sfx('power'); G.fx.combo(S.grazes); } S.fx.push({ x: (b.x + S.px) / 2, y: (b.y + S.py) / 2, vx: rand(-40, 40), vy: rand(-60, -20), life: 0.35, max: 0.35, col: '#eef2ff', r: 2 }); }
    }
    S.inv = Math.max(0, S.inv - dt); S.score += dt * 10; S.flash = Math.max(0, S.flash - dt); S.shake = Math.max(0, S.shake - dt);
    for (let i = S.fx.length - 1; i >= 0; i--) { const f = S.fx[i]; f.life -= dt; f.x += f.vx * dt; f.y += f.vy * dt; f.vx *= 0.96; f.vy *= 0.96; if (f.life <= 0) S.fx.splice(i, 1); }
    for (let i = S.fl.length - 1; i >= 0; i--) { const f = S.fl[i]; f.life -= dt * 0.7; f.y -= 25 * dt; if (f.life <= 0) S.fl.splice(i, 1); }
    hud(); window.__dbg = { px: Math.round(S.px), py: Math.round(S.py), phase: S.phase, loop: S.loop, hp: S.hp, lives: S.lives, bullets: S.b.length, grazes: S.grazes, score: Math.floor(S.score) };
  },
  draw(G, ctx, now) {
    // deep space backdrop
    const g = ctx.createLinearGradient(0, 0, 0, G.H); g.addColorStop(0, '#0d0a2a'); g.addColorStop(0.6, '#070b1e'); g.addColorStop(1, '#03040a'); ctx.fillStyle = g; ctx.fillRect(0, 0, G.W, G.H);
    const neb = ctx.createRadialGradient(G.W * 0.25, G.H * 0.35, 10, G.W * 0.25, G.H * 0.35, G.W * 0.7); neb.addColorStop(0, 'rgba(176,92,255,.22)'); neb.addColorStop(1, 'rgba(176,92,255,0)'); ctx.fillStyle = neb; ctx.fillRect(0, 0, G.W, G.H);
    const neb2 = ctx.createRadialGradient(G.W * 0.85, G.H * 0.8, 10, G.W * 0.85, G.H * 0.8, G.W * 0.6); neb2.addColorStop(0, 'rgba(33,212,196,.14)'); neb2.addColorStop(1, 'rgba(33,212,196,0)'); ctx.fillStyle = neb2; ctx.fillRect(0, 0, G.W, G.H);
    ctx.save();
    const sh = S && S.shake > 0 ? S.shake * 14 : 0; ctx.translate(ox + rand(-sh, sh), oy + rand(-sh, sh)); ctx.scale(sc, sc);
    ctx.beginPath(); ctx.rect(0, 0, FW, FH); ctx.clip();
    for (const s of stars) { const y = (s.y + now * 40 * s.z) % FH; ctx.fillStyle = `rgba(220,230,255,${0.25 + s.z * 0.7})`; ctx.fillRect(s.x, y, s.z * 2.2, s.z * 2.2 + (s.z > 0.8 ? 3 : 0)); }
    // planet
    const pg = ctx.createRadialGradient(300, 560, 10, 320, 600, 150); pg.addColorStop(0, '#3d7bff'); pg.addColorStop(0.7, '#1b2f7a'); pg.addColorStop(1, 'rgba(10,20,60,0)'); ctx.fillStyle = pg; ctx.beginPath(); ctx.arc(330, 610, 140, 0, 6.283); ctx.fill();
    const bx = S ? S.bx : FW / 2, by = S ? S.by : 110, rot = now * 0.5;
    drawStation(ctx, bx, by, rot, S ? S.flash > 0 : false, now);
    if (!S) { ctx.restore(); return; }
    // player shots
    ctx.fillStyle = '#9ff6ff'; for (const s of S.shots) { ctx.fillRect(s.x - 1.5, s.y - 8, 3, 12); }
    // fx under bullets
    ctx.globalCompositeOperation = 'lighter';
    for (const f of S.fx) { ctx.globalAlpha = Math.max(0, f.life / f.max); ctx.fillStyle = f.col; ctx.beginPath(); ctx.arc(f.x, f.y, f.r, 0, 6.283); ctx.fill(); }
    ctx.globalAlpha = 1;
    for (const b of S.b) { const sp = sprite(COLS[b.col], b.r); ctx.drawImage(sp.c, b.x - sp.s, b.y - sp.s); }
    ctx.globalCompositeOperation = 'source-over';
    // player ship
    if (G.state === 'play' && (S.inv <= 0 || Math.floor(now * 12) % 2)) drawShip(ctx, S.px, S.py, now, S.focus || !!drag);
    // boss hp + phase
    const P = PHASES[S.phase], max = Math.round(P.hp * (1 + S.loop * 0.4));
    rr(ctx, 20, 12, FW - 40, 10, 5); ctx.fillStyle = 'rgba(255,255,255,.12)'; ctx.fill();
    rr(ctx, 20, 12, (FW - 40) * Math.max(0, S.hp) / max, 10, 5); const hg = ctx.createLinearGradient(20, 0, FW - 20, 0); hg.addColorStop(0, '#ff4f9a'); hg.addColorStop(1, '#ffd23f'); ctx.fillStyle = hg; ctx.fill();
    text(ctx, `${S.phase + 1}/7 · ${P.name}${S.loop ? '  MK ' + (S.loop + 1) : ''}`, FW / 2, 34, 12, '#cfd6ff');
    text(ctx, `Grazes ${S.grazes}`, FW - 14, FH - 14, 12, '#eef2ff', 'right');
    if (S.banner > 0) { ctx.globalAlpha = Math.min(1, S.banner); text(ctx, 'PHASE ' + (S.phase + 1), FW / 2, FH * 0.42, 34, '#fff', 'center', 900); text(ctx, P.name, FW / 2, FH * 0.42 + 34, 18, '#ffd23f'); ctx.globalAlpha = 1; }
    for (const f of S.fl) { ctx.globalAlpha = Math.min(1, f.life * 2); text(ctx, f.s, f.x, f.y, 16, f.col, 'center', 900); } ctx.globalAlpha = 1;
    ctx.restore();
  },
});
function drawShip(ctx, x, y, t, focus) {
  ctx.save(); ctx.translate(x, y);
  const fl = 8 + Math.sin(t * 40) * 3; const eg = ctx.createLinearGradient(0, 8, 0, 8 + fl * 2); eg.addColorStop(0, '#ffd23f'); eg.addColorStop(1, 'rgba(255,79,154,0)'); ctx.fillStyle = eg;
  ctx.beginPath(); ctx.moveTo(-5, 8); ctx.lineTo(0, 10 + fl * 2); ctx.lineTo(5, 8); ctx.fill();
  ctx.fillStyle = '#1b6f8a'; ctx.beginPath(); ctx.moveTo(0, -16); ctx.lineTo(13, 10); ctx.lineTo(4, 7); ctx.lineTo(0, 11); ctx.lineTo(-4, 7); ctx.lineTo(-13, 10); ctx.closePath(); ctx.fill();
  const bg = ctx.createLinearGradient(-8, -16, 8, 10); bg.addColorStop(0, '#9ff6ff'); bg.addColorStop(1, '#21d4c4'); ctx.fillStyle = bg;
  ctx.beginPath(); ctx.moveTo(0, -16); ctx.lineTo(8, 6); ctx.lineTo(0, 9); ctx.lineTo(-8, 6); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#0b1020'; ctx.beginPath(); ctx.ellipse(0, -4, 2.6, 5, 0, 0, 6.283); ctx.fill();
  // hitbox core
  ctx.globalCompositeOperation = 'lighter'; const cg = ctx.createRadialGradient(0, 2, 0, 0, 2, focus ? 9 : 6); cg.addColorStop(0, '#ffffff'); cg.addColorStop(0.4, '#ff4f9a'); cg.addColorStop(1, 'rgba(255,79,154,0)'); ctx.fillStyle = cg; ctx.beginPath(); ctx.arc(0, 2, focus ? 9 : 6, 0, 6.283); ctx.fill();
  ctx.globalCompositeOperation = 'source-over'; ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(0, 2, 2.6, 0, 6.283); ctx.fill();
  if (focus) { ctx.strokeStyle = 'rgba(255,255,255,.25)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(0, 2, 15, 0, 6.283); ctx.stroke(); }
  ctx.restore();
}
function drawStation(ctx, x, y, rot, hit, t) {
  ctx.save(); ctx.translate(x, y);
  // solar wings
  for (const s of [-1, 1]) {
    ctx.fillStyle = '#5b6488'; ctx.fillRect(s * 30 - (s < 0 ? 10 : 0), -3, 10, 6);
    for (let k = 0; k < 3; k++) { const px = s * (42 + k * 18) - 8; const g = ctx.createLinearGradient(px, -14, px + 16, 14); g.addColorStop(0, '#3d7bff'); g.addColorStop(1, '#1b2f7a'); ctx.fillStyle = g; ctx.fillRect(px, -14, 16, 28); ctx.strokeStyle = '#9fb6ff'; ctx.lineWidth = 0.8; ctx.strokeRect(px, -14, 16, 28); ctx.beginPath(); ctx.moveTo(px + 8, -14); ctx.lineTo(px + 8, 14); ctx.moveTo(px, 0); ctx.lineTo(px + 16, 0); ctx.stroke(); }
  }
  // rotating ring
  ctx.save(); ctx.rotate(rot); ctx.strokeStyle = '#c8d0ec'; ctx.lineWidth = 6; ctx.beginPath(); ctx.ellipse(0, 0, 40, 40, 0, 0, 6.283); ctx.stroke();
  for (let k = 0; k < 6; k++) { ctx.rotate(Math.PI / 3); ctx.fillStyle = k % 2 ? '#ff7a1a' : '#eef2ff'; rr(ctx, 34, -6, 12, 12, 3); ctx.fill(); ctx.fillStyle = '#ffd23f'; ctx.fillRect(38, -2, 4, 4); }
  ctx.restore();
  // hull
  const hg = ctx.createRadialGradient(-8, -10, 4, 0, 0, 30); hg.addColorStop(0, hit ? '#ffffff' : '#eef2ff'); hg.addColorStop(1, hit ? '#ffb0c8' : '#6b7499'); ctx.fillStyle = hg; ctx.beginPath(); ctx.arc(0, 0, 26, 0, 6.283); ctx.fill();
  ctx.fillStyle = '#2a3566'; ctx.fillRect(-26, -3, 52, 6);
  // glowing core eye
  ctx.globalCompositeOperation = 'lighter'; const pulse = 0.7 + 0.3 * Math.sin(t * 6); const cg = ctx.createRadialGradient(0, 4, 0, 0, 4, 22 * pulse); cg.addColorStop(0, '#ffffff'); cg.addColorStop(0.3, '#ff4f9a'); cg.addColorStop(1, 'rgba(255,79,154,0)'); ctx.fillStyle = cg; ctx.beginPath(); ctx.arc(0, 4, 22, 0, 6.283); ctx.fill();
  ctx.globalCompositeOperation = 'source-over';
  ctx.fillStyle = '#0b1020'; ctx.beginPath(); ctx.arc(0, 4, 5, 0, 6.283); ctx.fill(); ctx.fillStyle = '#ff4f9a'; ctx.beginPath(); ctx.arc(0, 4, 2.5, 0, 6.283); ctx.fill();
  // antenna
  ctx.strokeStyle = '#c8d0ec'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(0, -26); ctx.lineTo(0, -42); ctx.stroke(); ctx.fillStyle = Math.floor(t * 2) % 2 ? '#ff4f6a' : '#3fd65a'; ctx.beginPath(); ctx.arc(0, -43, 3, 0, 6.283); ctx.fill();
  ctx.restore();
}
