// Hill Rider — balance a voxel buggy over endless hills. Watch the fuel, grab coins, don't flip!
import { game2d, block, rr, text, shade, PAL, rand } from '../vr2d.js?v=1';

const GR = 900, WR = 15, KS = 95, CS = 9, MB = 1, MW = 0.35, IB = 2200, H = 1 / 240;
const ANCH = [[-36, 16], [36, 16]], HEAD = [-4, -44];
let nitro = 100, boosting = false, airAcc = 0, prevA = 0, wasAir = false, car, wheels, fuel, coins, cans, coinsGot, dist, best0, camX, camY, zoom, parts, state, stT, gas, brake, ptrs, lowT, flipT, shakeT, popups, nextCan, nextCoin, startX;
// terrain: smooth rolling hills that get bigger the further you go
function hy(x) {
  if (x < 400) return 0;
  const d = x - 400, a = Math.min(1, d / 3000), b = Math.min(1, d / 9000);
  return -(Math.sin(d * 0.0042) * 60 * (0.4 + a) + Math.sin(d * 0.011 + 1.3) * 26 * a + Math.sin(d * 0.0017 + 0.4) * 110 * (0.3 + b) + Math.sin(d * 0.023 + 2) * 8 * b) + (d < 200 ? 0 : 0);
}
const ground = x => 420 + hy(x) * (x < 600 ? Math.max(0, (x - 400) / 200) : 1);
const slope = x => (ground(x + 1) - ground(x - 1)) / 2;
function rot(lx, ly) { const c = Math.cos(car.a), s = Math.sin(car.a); return [car.x + lx * c - ly * s, car.y + lx * s + ly * c]; }
function reset() {
  car = { x: 200, y: 420 - 60, vx: 0, vy: 0, a: 0, av: 0 };
  wheels = ANCH.map(([lx, ly]) => { const [x, y] = rot(lx, ly); return { x, y, vx: 0, vy: 0, w: 0, phi: 0, g: false }; });
  fuel = 100; nitro = 100; boosting = false; airAcc = 0; prevA = 0; wasAir = false; coinsGot = 0; dist = 0; camX = 200; camY = 380; parts = []; popups = []; state = 'drive'; stT = 0; lowT = 0; flipT = 0; shakeT = 0;
  cans = []; coins = []; nextCan = 1100; nextCoin = 600; startX = 200; spawnAhead();
}
function spawnAhead() {
  while (nextCan < car.x + 2500) { cans.push({ x: nextCan, got: false }); nextCan += 1100 + Math.min(1400, nextCan * 0.06); }
  while (nextCoin < car.x + 2500) { const n = 4 + Math.floor(Math.random() * 4), v = Math.random() < 0.15 ? 5 : 1; for (let i = 0; i < n; i++) coins.push({ x: nextCoin + i * 34, got: false, v, t: Math.random() * 6 }); nextCoin += 380 + Math.random() * 420; }
  cans = cans.filter(c => c.x > car.x - 800); coins = coins.filter(c => c.x > car.x - 800);
}
function stepPhys(G) {
  const g = gas && fuel > 0, b = brake;
  for (const w of wheels) w.g = false;
  car.vy += GR * H;
  for (let i = 0; i < 2; i++) { const w = wheels[i], [lx, ly] = ANCH[i], [ax, ay] = rot(lx, ly), rx = ax - car.x, ry = ay - car.y;
    const avx = car.vx - car.av * ry, avy = car.vy + car.av * rx;
    const fx = KS * (ax - w.x) + CS * (avx - w.vx), fy = KS * (ay - w.y) + CS * (avy - w.vy);
    w.vx += fx / MW * H * MW; w.vy += fy / MW * H * MW; // spring scaled for unit-mass feel
    car.vx -= fx / MB * H * MW; car.vy -= fy / MB * H * MW;
    car.av += (rx * -fy - ry * -fx) / IB * H * MW * 26;
    w.vy += GR * H;
    // drive torque on wheel spin
    if (g) w.w = Math.min(49, w.w + 70 * H); else if (b) { w.w = w.w > 2 ? w.w - 160 * H : Math.max(-22, w.w - 60 * H); } else w.w *= 0.9995;
    w.x += w.vx * H; w.y += w.vy * H;
    const s = slope(w.x), L = Math.hypot(1, s), nx = s / L, ny = -1 / L, dd = (ground(w.x) - w.y) / L;
    if (dd < WR) { const pen = WR - dd; w.x += nx * pen; w.y += ny * pen; const vn = w.vx * nx + w.vy * ny; if (vn < 0) { w.vx -= nx * vn * 1.05; w.vy -= ny * vn * 1.05; }
      w.g = true; const tx = 1 / L, ty = s / L, vt = w.vx * tx + w.vy * ty, slip = w.w * WR - vt, k = Math.max(-1, Math.min(1, slip / 60)) * 26 * (g || b ? 1 : 0.35);
      w.vx += tx * k; w.vy += ty * k; w.w -= slip * 0.08 / WR; }
    w.phi += w.w * H;
  }
  // air control + wheelie torque
  const air = !wheels[0].g && !wheels[1].g;
  if (air) car.av += ((g ? -1 : 0) + (b ? 1 : 0)) * 3.6 * H; else if (g) car.av -= 0.4 * H;
  if (boosting) { car.vx += Math.cos(car.a) * 520 * H; car.vy += Math.sin(car.a) * 520 * H; }
  car.av *= air ? 0.999 : 0.996;
  car.x += car.vx * H; car.y += car.vy * H; car.a += car.av * H;
  // chassis corners must not sink into the ground
  for (const [lx, ly] of [[-46, 8], [46, 8], [-30, -26], [30, -26]]) { const [px, py] = rot(lx, ly), gy = ground(px); if (py > gy) { car.y -= (py - gy); if (car.vy > 0) car.vy *= 0.3; car.vx *= 0.995; car.av *= 0.9; } }
  const [hx, hyy] = rot(HEAD[0], HEAD[1]); if (hyy + 9 > ground(hx)) return 'head';
  return null;
}
function puff(x, y, col, n, sp = 80, life = 0.6, size = 5) { for (let i = 0; i < n; i++) { const a = rand(0, 6.28), v = rand(0.3, 1) * sp; parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - sp * 0.3, life, max: life, col, s: size * rand(0.6, 1.3) }); } }
function popup(G, s, x, y, col) { popups.push({ s, x, y, t: 0, col }); }
game2d({
  id: 'hillrider', title: 'Hill Rider', bg: '#8fd0ff',
  howto: 'Hold GAS to drive, BRAKE to slow or reverse. In the air, GAS tips you back and BRAKE tips you forward.<br>Grab fuel cans before you run dry \u2014 and land on your wheels! Keys: \u2192/D gas, \u2190/A brake, Shift nitro.<br>Do a full flip in the air for a +10 bonus (and nitro refill)!',
  keys: '[→] / [D] gas · [←] / [A] brake (tilt in the air) · [Shift] nitro boost',
  init(G) {
    ptrs = new Map();
    const cv = G.cv;
    const pedal = (x, y) => (y > G.H - 190 && x > G.W * 0.38 && x < G.W * 0.62 ? 'n' : x < G.W / 2 ? 'b' : 'g');
    cv.addEventListener('pointerdown', e => { if (G.state !== 'play') return; const r = cv.getBoundingClientRect(); ptrs.set(e.pointerId, pedal(e.clientX - r.left, e.clientY - r.top)); });
    const up = e => ptrs.delete(e.pointerId); cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up); cv.addEventListener('pointerleave', up);
    reset(); state = 'menu';
  },
  start(G) { reset(); ptrs.clear(); window.__hrTest = () => { fuel = 0; }; },
  update(G, dt) {
    const tp = [...ptrs.values()];
    boosting = (G.held('dash') || tp.includes('n')) && nitro > 0 && state === 'drive' && fuel > 0; if (boosting) { nitro = Math.max(0, nitro - dt * 35); if (Math.random() < 0.6) { const [ex, ey] = rot(-50, 0); puff(ex, ey, Math.random() < 0.5 ? '#21d4c4' : '#bff6ff', 1, 60, 0.35, 7); } }
    gas = G.held('right') || G.held('up') || tp.includes('g') || boosting; brake = G.held('left') || G.held('down') || tp.includes('b');
    for (const p of parts) { p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 200 * dt; p.life -= dt; } parts = parts.filter(p => p.life > 0);
    for (const p of popups) p.t += dt; popups = popups.filter(p => p.t < 1);
    shakeT = Math.max(0, shakeT - dt);
    if (state === 'drive') {
      const n = Math.max(1, Math.round(dt / H));
      for (let i = 0; i < n; i++) { const r = stepPhys(G); if (r === 'head') { state = 'crash'; stT = 0; shakeT = 0.5; G.fx.sfx('boom'); G.fx.shake(1); G.fx.buzz(150); const [hx, hyy] = rot(HEAD[0], HEAD[1]); puff(hx, hyy, '#ffd23f', 18, 160, 0.8, 6); puff(hx, hyy, '#ffffff', 10, 120, 0.6, 5); break; } }
      const air = !wheels[0].g && !wheels[1].g;
      if (air) { airAcc += car.a - prevA; } else if (wasAir) { const fl = Math.floor(Math.abs(airAcc) / (Math.PI * 2 - 0.7)); if (fl > 0 && state === 'drive') { coinsGot += 2 * fl; nitro = Math.min(100, nitro + 40 * fl); popup(G, (fl > 1 ? fl + 'x ' : '') + 'FLIP! +' + 10 * fl, car.x, car.y - 80, '#21d4c4'); G.fx.sfx('power'); G.fx.combo(fl); G.fx.flash('#21d4c4', 0.18); } airAcc = 0; }
      wasAir = air; prevA = car.a;
      fuel = Math.max(0, fuel - dt * (gas ? 6.5 : 2.2));
      dist = Math.max(dist, (car.x - startX) / 10);
      const sp = Math.hypot(car.vx, car.vy);
      if (gas && fuel > 0 && (wheels[0].g || wheels[1].g) && Math.random() < 0.5) puff(wheels[0].x - 10, wheels[0].y + 10, 'rgba(180,140,90,.8)', 1, 50, 0.5, 6);
      if (fuel <= 0 && sp < 25) { lowT += dt; if (lowT > 1.6) { state = 'empty'; stT = 0; } } else lowT = 0;
      if (Math.cos(car.a) < -0.3 && (wheels[0].g || wheels[1].g) && sp < 60) { flipT += dt; if (flipT > 1.2) { state = 'crash'; stT = 0; shakeT = 0.4; } } else flipT = 0;
      for (const c of cans) if (!c.got && Math.abs(c.x - car.x) < 50 && Math.abs(ground(c.x) - 30 - car.y) < 80) { c.got = true; fuel = 100; G.fx.sfx('power'); puff(c.x, ground(c.x) - 30, '#ff4f5e', 14, 140); popup(G, 'FUEL!', c.x, ground(c.x) - 60, '#ff6b6b'); }
      for (const c of coins) if (!c.got && Math.abs(c.x - car.x) < 42 && Math.abs(ground(c.x) - 46 - car.y) < 60) { c.got = true; coinsGot += c.v; nitro = Math.min(100, nitro + 4); G.fx.sfx('coin'); puff(c.x, ground(c.x) - 46, '#ffd23f', 6, 90, 0.4, 4); if (c.v > 1) popup(G, '+5', c.x, ground(c.x) - 70, '#ffd23f'); }
      spawnAhead();
    } else if (state === 'crash' || state === 'empty') {
      stT += dt; if (stT < 0.8) for (let i = 0; i < Math.round(dt / H); i++) stepPhys(G);
      if (stT > 1.3 && G.state === 'play') G.over(score(), state === 'crash' ? 'Flipped!' : 'Out of fuel!');
    }
    G.setScore(score(), Math.floor(dist) + 'm \u2022 ' + coinsGot + '\u25cf');
    window.__dbg = { nitro: Math.round(nitro), x: Math.round(car.x), a: +car.a.toFixed(2), fuel: Math.round(fuel), state, dist: Math.floor(dist), coins: coinsGot, g: wheels.map(w => w.g) };
  },
  draw(G, ctx, t) {
    if (!car) reset();
    zoom = Math.max(0.62, Math.min(1.1, Math.min(G.W / 900, G.H / 620)));
    const vx = car.vx || 0;
    camX += (car.x + Math.max(-60, Math.min(160, vx * 0.35)) - camX) * 0.08; camY += (car.y - camY) * 0.06;
    const sx = shakeT ? rand(-6, 6) * shakeT : 0, sy = shakeT ? rand(-6, 6) * shakeT : 0;
    // sky
    const sg = ctx.createLinearGradient(0, 0, 0, G.H); sg.addColorStop(0, '#4f9cff'); sg.addColorStop(0.6, '#a9dcff'); sg.addColorStop(1, '#ffe8c8'); ctx.fillStyle = sg; ctx.fillRect(0, 0, G.W, G.H);
    ctx.fillStyle = 'rgba(255,240,180,.35)'; ctx.beginPath(); ctx.arc(G.W * 0.8, G.H * 0.2, 70, 0, 7); ctx.fill(); ctx.fillStyle = '#fff3b8'; ctx.beginPath(); ctx.arc(G.W * 0.8, G.H * 0.2, 40, 0, 7); ctx.fill();
    // clouds
    for (let i = 0; i < 6; i++) { const cx = ((i * 260 - camX * 0.08) % (G.W + 300) + G.W + 300) % (G.W + 300) - 150, cy = 90 + (i * 53) % 120;
      ctx.fillStyle = 'rgba(255,255,255,.9)'; rr(ctx, cx, cy, 120, 30, 15); ctx.fill(); rr(ctx, cx + 25, cy - 18, 60, 30, 15); ctx.fill(); }
    // parallax voxel mountains
    for (const [f, col, base, amp] of [[0.15, '#7aa7d9', 0.55, 120], [0.3, '#5f9a6a', 0.68, 80]]) {
      const bw = 40; ctx.fillStyle = col; const off = camX * f;
      for (let x = -bw - (off % bw); x < G.W + bw; x += bw) { const k = Math.floor((x + off) / bw); const h = (Math.sin(k * 0.37) * 0.5 + Math.sin(k * 0.13 + 1) * 0.5 + 1) * amp * 0.5 + 20; const y = G.H * base - h;
        ctx.fillRect(x, y, bw + 1, G.H - y); ctx.fillStyle = 'rgba(255,255,255,.12)'; ctx.fillRect(x, y, bw + 1, 6); ctx.fillStyle = col; } }
    ctx.save(); ctx.translate(G.W / 2 + sx, G.H * 0.56 + sy); ctx.scale(zoom, zoom); ctx.translate(-camX, -camY);
    const x0 = camX - G.W / 2 / zoom - 20, x1 = camX + G.W / 2 / zoom + 20, yb = camY + G.H / zoom + 200;
    // terrain
    ctx.beginPath(); ctx.moveTo(x0, yb); for (let x = x0; x <= x1; x += 8) ctx.lineTo(x, ground(x)); ctx.lineTo(x1, yb); ctx.closePath();
    const dg = ctx.createLinearGradient(0, camY, 0, camY + 500); dg.addColorStop(0, '#a8703c'); dg.addColorStop(1, '#6b4426'); ctx.fillStyle = dg; ctx.fill();
    for (let x = Math.floor(x0 / 28) * 28; x < x1; x += 28) { const gy = ground(x + 14); for (let r = 1; r < 5; r++) if (((x / 28) * 7 + r * 3) % 5 === 0) { ctx.fillStyle = r % 2 ? 'rgba(0,0,0,.12)' : 'rgba(255,255,255,.08)'; ctx.fillRect(x + 4, gy + r * 26, 20, 20); } }
    ctx.lineJoin = 'round'; ctx.beginPath(); for (let x = x0; x <= x1; x += 8) x === x0 ? ctx.moveTo(x, ground(x) + 6) : ctx.lineTo(x, ground(x) + 6);
    ctx.strokeStyle = '#3fa34d'; ctx.lineWidth = 16; ctx.stroke(); ctx.beginPath(); for (let x = x0; x <= x1; x += 8) x === x0 ? ctx.moveTo(x, ground(x)) : ctx.lineTo(x, ground(x)); ctx.strokeStyle = '#6fdc6a'; ctx.lineWidth = 6; ctx.stroke();
    // tufts + distance posts
    for (let x = Math.floor(x0 / 90) * 90; x < x1; x += 90) { const gy = ground(x); ctx.fillStyle = '#58c95a'; ctx.fillRect(x - 6, gy - 8, 4, 8); ctx.fillRect(x, gy - 11, 4, 11); ctx.fillRect(x + 6, gy - 7, 4, 7); }
    for (let m = Math.ceil((x0 - startX) / 1000) * 1000; m * 1 + startX < x1; m += 1000) { if (m <= 0) continue; const x = m + startX, gy = ground(x); block(ctx, x - 4, gy - 70, 8, 70, '#eef2ff', 2); block(ctx, x - 26, gy - 92, 52, 26, '#ff7a1a', 6); text(ctx, m / 10 + 'm', x, gy - 80, 14, '#1a0a00'); }
    // coins + cans
    for (const c of coins) { if (c.got || c.x < x0 || c.x > x1) continue; const cy = ground(c.x) - 46 + Math.sin(t * 3 + c.t) * 4, w = Math.abs(Math.cos(t * 3 + c.t)) * 11 + 3;
      ctx.fillStyle = c.v > 1 ? '#c07a00' : '#c99a00'; ctx.beginPath(); ctx.ellipse(c.x, cy + 2, w, 13, 0, 0, 7); ctx.fill(); ctx.fillStyle = c.v > 1 ? '#ff9a1a' : '#ffd23f'; ctx.beginPath(); ctx.ellipse(c.x, cy, w, 13, 0, 0, 7); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,.6)'; ctx.fillRect(c.x - w * 0.3, cy - 7, Math.max(1, w * 0.25), 10); }
    for (const c of cans) { if (c.got || c.x < x0 || c.x > x1) continue; const cy = ground(c.x) - 30 + Math.sin(t * 2.5) * 3;
      ctx.save(); ctx.translate(c.x, cy); ctx.rotate(Math.sin(t * 2) * 0.08); block(ctx, -15, -20, 30, 40, '#e8353f', 5); block(ctx, -6, -28, 12, 9, '#3a3f55', 2); ctx.fillStyle = '#ffd23f'; ctx.fillRect(-8, -6, 16, 10); text(ctx, 'F', 0, -1, 11, '#3a1010'); ctx.restore(); }
    // car
    drawCar(ctx, t);
    for (const p of parts) { ctx.globalAlpha = Math.max(0, p.life / p.max); ctx.fillStyle = p.col; ctx.fillRect(p.x - p.s / 2, p.y - p.s / 2, p.s, p.s); } ctx.globalAlpha = 1;
    for (const p of popups) { ctx.globalAlpha = 1 - p.t; text(ctx, p.s, p.x, p.y - p.t * 40, 22, p.col, 'center', 900); } ctx.globalAlpha = 1;
    ctx.restore();
    // HUD: fuel gauge + pedals
    const fx = 12, fy = G.top + 4; block(ctx, fx, fy, 150, 26, '#1c2547', 8); const fw = 138 * fuel / 100;
    const fg = ctx.createLinearGradient(fx, 0, fx + 150, 0); fg.addColorStop(0, '#ff4f5e'); fg.addColorStop(0.5, '#ffd23f'); fg.addColorStop(1, '#3fd65a'); ctx.fillStyle = fuel < 25 && Math.floor(t * 4) % 2 ? '#ff4f5e' : fg; rr(ctx, fx + 6, fy + 6, Math.max(0, fw), 12, 5); ctx.fill();
    text(ctx, 'FUEL', fx + 75, fy + 12, 10, '#0b1020');
    block(ctx, fx, fy + 32, 150, 20, '#1c2547', 7); const ng = ctx.createLinearGradient(fx, 0, fx + 150, 0); ng.addColorStop(0, '#1a8cff'); ng.addColorStop(1, '#21f4e4'); ctx.fillStyle = boosting && Math.floor(t * 10) % 2 ? '#ffffff' : ng; rr(ctx, fx + 5, fy + 37, Math.max(0, 140 * nitro / 100), 9, 4); ctx.fill(); text(ctx, 'NITRO', fx + 75, fy + 42, 9, '#0b1020');
    if (G.state === 'play' && (navigator.maxTouchPoints > 0 || !matchMedia('(pointer:fine)').matches)) {
      const ph = Math.min(130, G.H * 0.17), pw = Math.min(150, G.W * 0.36), py = G.H - ph - 28;
      const tp = [...ptrs.values()];
      ctx.globalAlpha = 0.82; block(ctx, 14, py, pw, ph, tp.includes('b') ? '#ff6b6b' : '#c8323f', 16); text(ctx, 'BRAKE', 14 + pw / 2, py + ph / 2, 18, '#fff');
      block(ctx, G.W - pw - 14, py, pw, ph, tp.includes('g') ? '#6fff8a' : '#2fa846', 16); text(ctx, 'GAS', G.W - 14 - pw / 2, py + ph / 2, 20, '#fff');
      const nw = Math.min(70, G.W * 0.2); block(ctx, G.W / 2 - nw / 2, py + ph - nw, nw, nw, tp.includes('n') ? '#bff6ff' : '#1a8cff', 14); text(ctx, 'NOS', G.W / 2, py + ph - nw / 2, 14, '#fff'); ctx.globalAlpha = 1;
    }
  },
});
const score = () => Math.floor(dist) + coinsGot * 5;
function drawWheel(ctx, w) {
  ctx.save(); ctx.translate(w.x, w.y); ctx.rotate(w.phi);
  ctx.fillStyle = '#1b1d2a'; ctx.beginPath(); ctx.arc(0, 0, WR + 1, 0, 7); ctx.fill();
  ctx.fillStyle = '#2e3246'; for (let i = 0; i < 10; i++) { ctx.save(); ctx.rotate(i * 0.628); ctx.fillRect(-3, -WR - 2, 6, 5); ctx.restore(); }
  ctx.fillStyle = '#c9d0e8'; ctx.beginPath(); ctx.arc(0, 0, WR * 0.5, 0, 7); ctx.fill(); ctx.fillStyle = '#ff7a1a'; ctx.fillRect(-2, -WR * 0.5, 4, WR); ctx.fillRect(-WR * 0.5, -2, WR, 4);
  ctx.fillStyle = '#3a3f55'; ctx.beginPath(); ctx.arc(0, 0, 3, 0, 7); ctx.fill(); ctx.restore();
}
function drawCar(ctx, t) {
  // suspension struts
  ctx.strokeStyle = '#3a3f55'; ctx.lineWidth = 5;
  for (let i = 0; i < 2; i++) { const [ax, ay] = rot(ANCH[i][0], ANCH[i][1] - 8); ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(wheels[i].x, wheels[i].y); ctx.stroke(); }
  ctx.save(); ctx.translate(car.x, car.y); ctx.rotate(car.a);
  ctx.fillStyle = 'rgba(0,0,0,.15)'; rr(ctx, -46, 6, 92, 10, 4); ctx.fill();
  // roll cage
  ctx.strokeStyle = '#2e3246'; ctx.lineWidth = 5; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(-24, -6); ctx.lineTo(-18, -38); ctx.lineTo(10, -38); ctx.lineTo(18, -6); ctx.stroke();
  // driver
  block(ctx, -14, -24, 16, 18, '#3d7bff', 4);
  block(ctx, -16, -52, 22, 22, '#ffd23f', 6); ctx.fillStyle = '#e53a4a'; rr(ctx, -18, -56, 26, 10, 4); ctx.fill(); ctx.fillStyle = '#fff'; ctx.fillRect(-12, -55, 14, 3);
  ctx.fillStyle = '#111'; ctx.fillRect(-2, -45, 3, 4); ctx.fillRect(3, -45, 3, 4); ctx.fillRect(-1, -37, 7, 2);
  ctx.fillStyle = '#ffd23f'; ctx.fillRect(2, -20, 14, 5);
  // body
  block(ctx, -46, -10, 92, 22, '#ff7a1a', 7); block(ctx, 20, -20, 26, 14, '#ff9a3a', 5); block(ctx, -46, -18, 18, 12, '#e8602a', 4);
  ctx.fillStyle = '#fff3b0'; ctx.fillRect(41, -5, 6, 6); ctx.fillStyle = '#ff4f5e'; ctx.fillRect(-47, -5, 4, 6);
  ctx.fillStyle = 'rgba(255,255,255,.35)'; ctx.fillRect(-36, -6, 50, 4);
  ctx.fillStyle = '#3a3f55'; ctx.fillRect(-50, -2, 6, 8);
  ctx.restore();
  drawWheel(ctx, wheels[0]); drawWheel(ctx, wheels[1]);
}
