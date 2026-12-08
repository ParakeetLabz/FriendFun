// Cue Break — solo pool practice: pot all 15 balls in as few shots as you can. Aim on the table, pull the power bar, release.
import { game2d, block, rr, text, shade, PAL, rand } from '../vr2d.js?v=1';
const R = 0.03, PR = 0.058, COLS = ['#f5c518', '#1f4fd1', '#d62828', '#6a2c91', '#f77f00', '#138a36', '#8a2323', '#15151c'];
const POCKETS = [[-0.005, -0.005], [1.005, -0.005], [-0.02, 1], [1.02, 1], [-0.005, 2.005], [1.005, 2.005]];
let lucky = 0, luckyHit = false, G2, balls, cue, aim, pow, moving, shots, potted, L, parts, rings, shake, drag, kb, msg, msgT, scratchPending, firstHit, tray, lastShotPots;
const FAST = /fast/.test(location.hash);
function rack() {
  balls = []; const nums = [1, 2, 3, 4, 5, 6, 7, 9, 10, 11, 12, 13, 14, 15].sort(() => Math.random() - 0.5); let k = 0;
  for (let row = 0; row < 5; row++) for (let i = 0; i <= row; i++) { const n = row === 2 && i === 1 ? 8 : nums[k++]; balls.push({ n, u: 0.5 + (i - row / 2) * R * 2.04, v: 0.52 - row * R * 1.77, vu: 0, vv: 0, in: false, sc: 1 }); }
  cue = { n: 0, u: 0.5, v: 1.5, vu: 0, vv: 0, in: false, sc: 1 }; balls.push(cue);
}
function layout(G) {
  const top = G.top + 46, portrait = G.W / G.H < 1;
  if (portrait) { const s = Math.min((G.W - 36), (G.H - top - 100) / 2.14); L = { portrait, s, rail: s * 0.075, x0: (G.W - s) / 2, y0: top + s * 0.075 + 4 }; L.bar = { x: G.W / 2 - Math.min(150, G.W * 0.38), y: L.y0 + s * 2 + L.rail + 18, w: Math.min(300, G.W * 0.76), h: 34 }; }
  else { const s = Math.min((G.H - top - 30) / 1.15, (G.W - 160) / 2.15); L = { portrait, s, rail: s * 0.075, x0: (G.W - s * 2) / 2 - 40, y0: top + s * 0.075 + 6 }; L.bar = { x: L.x0 + s * 2 + L.rail + 22, y: L.y0, w: 40, h: s, vert: true }; }
}
const toS = (u, v) => L.portrait ? [L.x0 + u * L.s, L.y0 + v * L.s] : [L.x0 + v * L.s, L.y0 + (1 - u) * L.s];
const toT = (x, y) => L.portrait ? [(x - L.x0) / L.s, (y - L.y0) / L.s] : [1 - (y - L.y0) / L.s, (x - L.x0) / L.s];
const inBar = (x, y) => x > L.bar.x - 14 && x < L.bar.x + L.bar.w + 14 && y > L.bar.y - 14 && y < L.bar.y + L.bar.h + 14;
function say(m, c = '#ffd23f', s = 1.2) { msg = { m, c }; msgT = s; }
function shoot(p) {
  if (moving || p < 0.03) return; const sp = 0.25 + p * 4.3; cue.vu = Math.cos(aim) * sp; cue.vv = Math.sin(aim) * sp; moving = true; shots++; firstHit = null; lastShotPots = 0; shake = p > 0.8 ? 0.15 : 0;
  window.__vr.setScore(shots);
}
function step(h) {
  const live = balls.filter(b => !b.in);
  for (const b of live) { b.u += b.vu * h; b.v += b.vv * h; const s = Math.hypot(b.vu, b.vv); if (s > 0) { const ns = Math.max(0, s - (0.22 + s * 0.42) * h); b.vu *= ns / s; b.vv *= ns / s; } }
  for (let i = 0; i < live.length; i++) for (let j = i + 1; j < live.length; j++) { const a = live[i], b = live[j], du = b.u - a.u, dv = b.v - a.v, d = Math.hypot(du, dv);
    if (d < 2 * R && d > 1e-7) { const nu = du / d, nv = dv / d, rel = (a.vu - b.vu) * nu + (a.vv - b.vv) * nv, o = (2 * R - d) / 2; a.u -= nu * o; a.v -= nv * o; b.u += nu * o; b.v += nv * o;
      if (rel > 0) { if (rel > 0.3 && G2 && Math.random() < 0.5) G2.fx.sfx('tap'); const j2 = rel * 0.975; a.vu -= j2 * nu; a.vv -= j2 * nv; b.vu += j2 * nu; b.vv += j2 * nv; if (!firstHit && (a === cue || b === cue)) firstHit = a === cue ? b : a; if (rel > 0.6) shake = Math.max(shake, Math.min(0.12, rel * 0.03)); } } }
  for (const b of live) {
    let nearP = false; for (const [pu, pv] of POCKETS) { const d = Math.hypot(b.u - pu, b.v - pv); if (d < PR * 1.6) nearP = true; if (d < PR) { pot(b, pu, pv); break; } }
    if (b.in || nearP) continue;
    if (b.u < R) { b.u = R; b.vu = Math.abs(b.vu) * 0.78; } if (b.u > 1 - R) { b.u = 1 - R; b.vu = -Math.abs(b.vu) * 0.78; }
    if (b.v < R) { b.v = R; b.vv = Math.abs(b.vv) * 0.78; } if (b.v > 2 - R) { b.v = 2 - R; b.vv = -Math.abs(b.vv) * 0.78; }
  }
  // balls that slip past the rail near a pocket get swallowed
  for (const b of live) if (!b.in && (b.u < -0.01 || b.u > 1.01 || b.v < -0.01 || b.v > 2.01)) { let best = POCKETS[0], bd = 9; for (const p of POCKETS) { const d = Math.hypot(b.u - p[0], b.v - p[1]); if (d < bd) { bd = d; best = p; } } pot(b, best[0], best[1]); }
}
function pot(b, pu, pv) {
  b.in = true; b.vu = b.vv = 0; b.pu = pu; b.pv = pv; b.sc = 1;
  const [x, y] = toS(pu, pv); rings.push({ x, y, t: 0, c: b.n ? COLS[(b.n - 1) % 8] : '#ffffff' });
  for (let k = 0; k < 14; k++) { const a = Math.random() * 6.28, v = 40 + Math.random() * 120; parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0.6, c: b.n ? COLS[(b.n - 1) % 8] : '#fff' }); }
  if (b === cue) { scratchPending = true; say('Scratch! +1 shot', '#ff8a8a'); G2 && (G2.fx.sfx('hurt'), G2.fx.shake(0.5)); } else { potted++; tray.push(b.n); lastShotPots++;
    if (G2) { G2.fx.sfx('coin'); G2.fx.buzz(25); G2.fx.pop(lastShotPots > 1 ? 'x' + lastShotPots : 'IN!', x, y - 10, COLS[(b.n - 1) % 8]); if (lastShotPots > 1) G2.fx.combo(lastShotPots); }
    if (POCKETS[lucky][0] === pu && POCKETS[lucky][1] === pv && !luckyHit) { luckyHit = true; } }
}
function settle(G) {
  moving = false;
  if (luckyHit && !scratchPending && shots > 1) { shots--; G.setScore(shots); say('Lucky pocket! −1 shot', '#ffd23f'); G.fx.sfx('power'); G.fx.flash('#ffd23f', 0.2); } luckyHit = false; lucky = Math.floor(Math.random() * POCKETS.length);
  if (scratchPending) { scratchPending = false; shots++; G.setScore(shots); cue.in = false; cue.sc = 1; let v = 1.5; const free = (u, vv) => balls.every(b => b === cue || b.in || Math.hypot(b.u - u, b.v - vv) > R * 2.2); while (!free(0.5, v) && v < 1.95) v += 0.02; cue.u = 0.5; cue.v = v; }
  else if (lastShotPots >= 2) say(lastShotPots + ' in one shot!', '#7dff9a'); else if (lastShotPots === 1 && Math.random() < 0.5) say('Nice pot', '#ffffff', 0.8); else if (!firstHit) say('Missed everything', '#9fb3ff', 0.9);
  if (potted >= 15) return G.over(shots, `Table cleared in ${shots} shots!`);
  if (shots >= 60) return G.over(shots + (15 - potted) * 4, `Out of shots — ${15 - potted} left (+4 each)`);
}
function predict() { // first ball hit along the aim line
  const du = Math.cos(aim), dv = Math.sin(aim); let bestT = 9, hit = null;
  for (const b of balls) { if (b === cue || b.in) continue; const ru = b.u - cue.u, rv = b.v - cue.v, tc = ru * du + rv * dv; if (tc < 0) continue; const perp2 = ru * ru + rv * rv - tc * tc, rr2 = 4 * R * R; if (perp2 > rr2) continue; const t = tc - Math.sqrt(rr2 - perp2); if (t < bestT) { bestT = t; hit = b; } }
  let tw = 9; if (du > 1e-6) tw = Math.min(tw, (1 - R - cue.u) / du); if (du < -1e-6) tw = Math.min(tw, (R - cue.u) / du); if (dv > 1e-6) tw = Math.min(tw, (2 - R - cue.v) / dv); if (dv < -1e-6) tw = Math.min(tw, (R - cue.v) / dv);
  return hit && bestT < tw ? { t: bestT, b: hit } : { t: tw, b: null };
}
function drawBall(ctx, b, x, y, r) {
  const c = b.n === 0 ? '#f4f1e8' : COLS[(b.n - 1) % 8];
  ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.beginPath(); ctx.ellipse(x + r * 0.25, y + r * 0.35, r, r * 0.9, 0, 0, 7); ctx.fill();
  ctx.save(); ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.clip();
  if (b.n > 8) { ctx.fillStyle = '#f4f1e8'; ctx.fillRect(x - r, y - r, r * 2, r * 2); ctx.fillStyle = c; ctx.fillRect(x - r, y - r * 0.55, r * 2, r * 1.1); } else { ctx.fillStyle = c; ctx.fillRect(x - r, y - r, r * 2, r * 2); }
  const g = ctx.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.1, x, y, r * 1.1); g.addColorStop(0, 'rgba(255,255,255,.55)'); g.addColorStop(0.4, 'rgba(255,255,255,0)'); g.addColorStop(1, 'rgba(0,0,0,.35)'); ctx.fillStyle = g; ctx.fillRect(x - r, y - r, r * 2, r * 2);
  ctx.restore();
  if (b.n) { ctx.fillStyle = '#f4f1e8'; ctx.beginPath(); ctx.arc(x, y, r * 0.48, 0, 7); ctx.fill(); text(ctx, String(b.n), x, y + 0.5, Math.max(7, r * 0.62), '#15151c', 'center', 900); }
}
game2d({
  id: 'cuebreak', title: 'Cue Break', lowerBetter: true, fmt: n => n + (n === 1 ? ' shot' : ' shots'), bg: '#0b1020',
  howto: 'Pot all 15 balls in as few shots as possible.<br><b>Touch the table</b> to aim (the cue points at your finger), then <b>pull the power bar</b> and let go to shoot. Or drag back from the white ball like a slingshot.<br>Keys: ◀ ▶ aim (hold ▼ or use Q/E for fine aim), hold Space for power. Scratch = +1 shot. Pot a ball in the glowing gold pocket to get a shot back!',
  keys: '[←] [→] aim · [Q] [E] fine aim · hold [Space] power, release to shoot',
  init(G) {
    parts = []; rings = []; tray = []; shake = 0; rack(); aim = -Math.PI / 2; pow = 0; moving = false; shots = 0; potted = 0; G.onResize = layout; layout(G);
    G.onDown((x, y) => { if (moving) return; if (inBar(x, y)) { drag = { mode: 'bar', x, y }; return; } const [u, v] = toT(x, y), [cx, cy] = toS(cue.u, cue.v);
      if (Math.hypot(x - cx, y - cy) < Math.max(26, R * L.s * 2.5)) { drag = { mode: 'sling', x, y }; return; } drag = { mode: 'aim' }; aim = Math.atan2(v - cue.v, u - cue.u); });
    G.onMove((x, y, down) => { if (!drag || moving) return; if (drag.mode === 'aim') { const [u, v] = toT(x, y); if (Math.hypot(u - cue.u, v - cue.v) > 0.01) aim = Math.atan2(v - cue.v, u - cue.u); }
      if (drag.mode === 'bar') { const d = L.bar.vert ? (y - drag.y) : (y - drag.y) + Math.abs(x - drag.x) * 0.3; pow = Math.max(0, Math.min(1, d / (L.bar.vert ? L.bar.h * 0.9 : 170))); }
      if (drag.mode === 'sling') { const [u, v] = toT(x, y), du = cue.u - u, dv = cue.v - v, d = Math.hypot(du, dv); if (d > 0.02) { aim = Math.atan2(dv, du); pow = Math.max(0, Math.min(1, (d - 0.02) / 0.45)); } } });
    G.onUp(() => { if (!drag) return; const m = drag.mode; drag = null; if ((m === 'bar' || m === 'sling') && pow > 0.03) { shoot(pow); } pow = 0; });
    window.__t = { S: () => ({ shots, potted, moving, aim }), shoot: (a, p) => { aim = a; shoot(p); }, potAll: () => { for (const b of balls) if (b !== cue && !b.in) pot(b, 0, 0); } };
  },
  start(G) { G2 = G; lucky = Math.floor(Math.random() * 6); luckyHit = false; rack(); parts = []; rings = []; tray = []; aim = -Math.PI / 2; pow = 0; moving = false; shots = 0; potted = 0; kb = 0; scratchPending = false; layout(G); say('Break!', '#ffffff', 1); G.setScore(0); },
  update(G, dt) {
    const k = FAST ? 6 : 1;
    for (let rep = 0; rep < k; rep++) {
      if (!moving) { if (G.held('alt')) aim -= dt * 0.25; if (G.held('use')) aim += dt * 0.25; if (G.held('left')) aim -= dt * 1.2 * (G.held('down') ? 0.25 : 1); if (G.held('right')) aim += dt * 1.2 * (G.held('down') ? 0.25 : 1);
        if (G.held('act')) { kb = (kb || 0) + dt * 0.8; pow = 1 - Math.abs(1 - (kb % 2)); } else if (kb) { G.fx.sfx(pow > 0.7 ? 'hit' : 'tap'); shoot(pow); kb = 0; pow = 0; } }
      if (moving) { const n = 8; for (let i = 0; i < n; i++) step(dt / n); if (balls.every(b => b.in || Math.hypot(b.vu, b.vv) < 0.004)) { balls.forEach(b => { b.vu = b.vv = 0; }); settle(G); if (G.state !== 'play') return; } }
    }
    for (const b of balls) if (b.in && b.sc > 0) b.sc = Math.max(0, b.sc - dt * 5);
    for (const p of parts) { p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= 0.94; p.vy *= 0.94; p.life -= dt; } parts = parts.filter(p => p.life > 0);
    for (const r of rings) r.t += dt; rings = rings.filter(r => r.t < 0.6); shake = Math.max(0, shake - dt); if (msgT > 0) msgT -= dt;
    window.__dbg = { shots, potted, moving, left: 15 - potted };
  },
  draw(G, ctx, t) {
    const bg = ctx.createLinearGradient(0, 0, 0, G.H); bg.addColorStop(0, '#1a1438'); bg.addColorStop(1, '#070b18'); ctx.fillStyle = bg; ctx.fillRect(0, 0, G.W, G.H);
    for (let i = 0; i < 14; i++) { ctx.globalAlpha = 0.05; block(ctx, (i * 131 + t * 8) % (G.W + 40) - 20, (i * 197) % G.H, 18, 18, i % 2 ? '#21d4c4' : '#ff4f9a'); } ctx.globalAlpha = 1;
    if (!balls || !L) return;
    ctx.save(); if (shake) ctx.translate((Math.random() - 0.5) * 8 * shake / 0.15, (Math.random() - 0.5) * 8 * shake / 0.15);
    const tw = L.portrait ? L.s : L.s * 2, th = L.portrait ? L.s * 2 : L.s, rl = L.rail;
    // frame
    ctx.shadowColor = 'rgba(0,0,0,.6)'; ctx.shadowBlur = 26; const wd = ctx.createLinearGradient(L.x0 - rl, 0, L.x0 + tw + rl, 0); wd.addColorStop(0, '#5a2e14'); wd.addColorStop(0.5, '#8a4a22'); wd.addColorStop(1, '#5a2e14');
    ctx.fillStyle = wd; rr(ctx, L.x0 - rl * 1.6, L.y0 - rl * 1.6, tw + rl * 3.2, th + rl * 3.2, rl * 0.9); ctx.fill(); ctx.shadowBlur = 0;
    ctx.fillStyle = '#0f5a34'; rr(ctx, L.x0 - rl * 0.7, L.y0 - rl * 0.7, tw + rl * 1.4, th + rl * 1.4, rl * 0.4); ctx.fill();
    const fg = ctx.createRadialGradient(L.x0 + tw / 2, L.y0 + th / 2, 10, L.x0 + tw / 2, L.y0 + th / 2, Math.max(tw, th) * 0.7); fg.addColorStop(0, '#1fa060'); fg.addColorStop(1, '#127a46'); ctx.fillStyle = fg; ctx.fillRect(L.x0, L.y0, tw, th);
    ctx.fillStyle = '#f4e6c8'; for (let i = 1; i < 8; i++) { if (i === 4) continue; const f = i / 8; for (const [u, v] of [[-0.06, f * 2], [1.06, f * 2]]) { const [x, y] = toS(u, v); ctx.beginPath(); ctx.arc(x, y, 2.2, 0, 7); ctx.fill(); } } for (let i = 1; i < 4; i++) for (const [u, v] of [[i / 4, -0.06], [i / 4, 2.06]]) { const [x, y] = toS(u, v); ctx.beginPath(); ctx.arc(x, y, 2.2, 0, 7); ctx.fill(); }
    { const [x1, y1] = toS(0, 1.5), [x2, y2] = toS(1, 1.5); ctx.strokeStyle = 'rgba(255,255,255,.18)'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke(); const [fx, fy] = toS(0.5, 0.52); ctx.fillStyle = 'rgba(255,255,255,.25)'; ctx.beginPath(); ctx.arc(fx, fy, 2.5, 0, 7); ctx.fill(); }
    for (const [pu, pv] of POCKETS) { const [x, y] = toS(pu, pv); ctx.fillStyle = '#2b1a10'; ctx.beginPath(); ctx.arc(x, y, PR * L.s * 1.25, 0, 7); ctx.fill(); const pg = ctx.createRadialGradient(x, y, 1, x, y, PR * L.s); pg.addColorStop(0, '#000'); pg.addColorStop(1, '#1a1a1a'); ctx.fillStyle = pg; ctx.beginPath(); ctx.arc(x, y, PR * L.s, 0, 7); ctx.fill(); }
    if (POCKETS[lucky]) { const [x, y] = toS(POCKETS[lucky][0], POCKETS[lucky][1]); ctx.save(); ctx.shadowColor = '#ffd23f'; ctx.shadowBlur = 18; ctx.strokeStyle = `rgba(255,210,63,${0.6 + 0.4 * Math.sin(t * 5)})`; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(x, y, PR * L.s * (1.4 + 0.1 * Math.sin(t * 5)), 0, 7); ctx.stroke(); ctx.restore(); }
    for (const r of rings) { ctx.strokeStyle = r.c; ctx.globalAlpha = 1 - r.t / 0.6; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(r.x, r.y, 8 + r.t * 70, 0, 7); ctx.stroke(); } ctx.globalAlpha = 1;
    // aim guide
    const rpx = R * L.s;
    if (!moving && G.state === 'play') { const pr = predict(), du = Math.cos(aim), dv = Math.sin(aim), [cx, cy] = toS(cue.u, cue.v), [gx, gy] = toS(cue.u + du * pr.t, cue.v + dv * pr.t);
      ctx.setLineDash([6, 6]); ctx.strokeStyle = 'rgba(255,255,255,.7)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(gx, gy); ctx.stroke(); ctx.setLineDash([]);
      ctx.strokeStyle = 'rgba(255,255,255,.8)'; ctx.beginPath(); ctx.arc(gx, gy, rpx, 0, 7); ctx.stroke();
      if (pr.b) { const gu = cue.u + du * pr.t, gv = cue.v + dv * pr.t, nu = pr.b.u - gu, nv = pr.b.v - gv, d = Math.hypot(nu, nv) || 1, [bx, by] = toS(pr.b.u, pr.b.v), [ex, ey] = toS(pr.b.u + nu / d * 0.25, pr.b.v + nv / d * 0.25); ctx.strokeStyle = 'rgba(255,210,63,.85)'; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(ex, ey); ctx.stroke(); } }
    for (const b of balls) { if (b.in && b.sc <= 0) continue; let u = b.u, v = b.v, r = rpx; if (b.in) { u = lerpN(b.pu, b.u, b.sc); v = lerpN(b.pv, b.v, b.sc); r *= b.sc; } const [x, y] = toS(u, v); drawBall(ctx, b, x, y, r); }
    // cue stick
    if (!moving && G.state === 'play') { const du = Math.cos(aim), dv = Math.sin(aim), back = 0.04 + pow * 0.22, [sx, sy] = toS(cue.u - du * back, cue.v - dv * back), [ex, ey] = toS(cue.u - du * (back + 1.0), cue.v - dv * (back + 1.0));
      const g = ctx.createLinearGradient(sx, sy, ex, ey); g.addColorStop(0, '#f4f1e8'); g.addColorStop(0.03, '#3d7bff'); g.addColorStop(0.06, '#e8c38a'); g.addColorStop(0.7, '#b07a3a'); g.addColorStop(0.72, '#15151c'); g.addColorStop(1, '#2a1a10');
      ctx.strokeStyle = 'rgba(0,0,0,.35)'; ctx.lineWidth = 9; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(sx + 4, sy + 5); ctx.lineTo(ex + 4, ey + 5); ctx.stroke(); ctx.strokeStyle = g; ctx.lineWidth = 7; ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(ex, ey); ctx.stroke(); ctx.lineCap = 'butt'; }
    for (const p of parts) { ctx.globalAlpha = Math.max(0, p.life / 0.6); ctx.fillStyle = p.c; ctx.fillRect(p.x - 2, p.y - 2, 4, 4); } ctx.globalAlpha = 1;
    ctx.restore();
    // power bar
    const B = L.bar; ctx.fillStyle = 'rgba(20,27,51,.9)'; rr(ctx, B.x, B.y, B.w, B.h, 12); ctx.fill(); ctx.strokeStyle = PAL.line; ctx.lineWidth = 1.5; ctx.stroke();
    const pg = B.vert ? ctx.createLinearGradient(0, B.y, 0, B.y + B.h) : ctx.createLinearGradient(B.x, 0, B.x + B.w, 0); pg.addColorStop(0, '#3fd65a'); pg.addColorStop(0.6, '#ffd23f'); pg.addColorStop(1, '#ff4f4f'); ctx.fillStyle = pg;
    if (B.vert) { rr(ctx, B.x + 4, B.y + 4, B.w - 8, (B.h - 8) * pow, 8); } else rr(ctx, B.x + 4, B.y + 4, (B.w - 8) * pow, B.h - 8, 8); ctx.fill();
    if (!pow) { if (B.vert) { ctx.save(); ctx.translate(B.x + B.w / 2, B.y + B.h / 2); ctx.rotate(Math.PI / 2); text(ctx, 'PULL DOWN TO SHOOT ▼', 0, 0, 12, PAL.muted); ctx.restore(); } else text(ctx, 'PULL DOWN ON THIS BAR TO SHOOT ▼', B.x + B.w / 2, B.y + B.h / 2, 12, PAL.muted); }
    // tray + status
    const ty = G.top + 14; text(ctx, `Shots ${shots ?? 0} · Potted ${potted ?? 0}/15`, G.W / 2, ty, 14, PAL.text); const ts = 9, tx0 = G.W / 2 - (15 * (ts * 2 + 3)) / 2;
    for (let i = 0; i < 15; i++) { const x = tx0 + i * (ts * 2 + 3) + ts, y = ty + 16; if (tray && tray[i]) drawBall(ctx, { n: tray[i] }, x, y, ts); else { ctx.strokeStyle = 'rgba(255,255,255,.15)'; ctx.beginPath(); ctx.arc(x, y, ts - 1, 0, 7); ctx.stroke(); } }
    if (msgT > 0 && msg) { ctx.globalAlpha = Math.min(1, msgT * 3); text(ctx, msg.m, G.W / 2, L.y0 + (L.portrait ? L.s * 2 : L.s) * 0.5, 28, msg.c); ctx.globalAlpha = 1; }
  },
});
function lerpN(a, b, k) { return a + (b - a) * k; }
