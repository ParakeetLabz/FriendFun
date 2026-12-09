// Snip Snack — swing a sweet on ropes, swipe to snip, feed the hungry voxel muncher.
import { game2d, block, rr, text, shade, PAL } from '../vr2d.js?v=1';

const FW = 360, FH = 600, GRAV = 980, CR = 13;
// Level: c = candy start, r = ropes [ax, ay, len], s = stars, m = muncher, b = bubbles, p = auto-rope pins [x, y, radius, len], k = spikes [x, y, w, h]
const LEVELS = [
  { c: [180, 200], r: [[180, 80, 120]], m: [180, 540], s: [[180, 328], [180, 410], [180, 475]] },
  { c: [180, 210], r: [[70, 90, 160], [290, 90, 160]], m: [70, 545], s: [[128, 240], [90, 250], [95, 421]] },
  { c: [310, 110], r: [[150, 90, 160]], m: [300, 545], k: [[0, 586, 220, 14]], s: [[55, 220], [158, 251], [247, 356]] },
  { c: [180, 330], r: [[80, 250, 120]], m: [180, 110], b: [[180, 480]], s: [[95, 370], [181, 450], [182, 246]] },
  { c: [190, 70], r: [[60, 60, 130]], m: [300, 548], p: [[250, 300, 70, 120]], k: [[0, 586, 250, 14]], s: [[188, 415], [261, 421], [330, 390]] },
  { c: [180, 260], r: [[60, 100, 190], [300, 100, 190], [180, 60, 200]], m: [180, 545], k: [[0, 450, 110, 16], [250, 450, 110, 16]], s: [[108, 285], [134, 343], [169, 451]] },
  { c: [320, 60], r: [[200, 60, 120]], m: [90, 110], b: [[90, 420]], k: [[220, 586, 140, 14]], s: [[265, 162], [203, 181], [144, 167]] },
  { c: [150, 60], r: [[40, 60, 110]], m: [300, 548], p: [[170, 260, 60, 110], [280, 390, 60, 100]], k: [[0, 586, 240, 14]], s: [[138, 367], [234, 457], [304, 488]] },
  { c: [300, 150], r: [[300, 60, 90], [120, 120, 180]], m: [70, 548], k: [[170, 390, 16, 210]], s: [[187, 284], [36, 281], [31, 442]] },
  { c: [180, 150], r: [[100, 60, 120], [260, 60, 120]], m: [270, 110], b: [[240, 400]], k: [[0, 586, 360, 14]], s: [[140, 176], [238, 391], [264, 247]] },
  { c: [180, 150], r: [[40, 70, 160], [320, 70, 160], [180, 40, 110]], m: [300, 548], k: [[0, 586, 250, 14], [150, 380, 60, 16]], s: [[249, 265], [268, 376], [281, 480]] },
  { c: [60, 60], r: [[180, 40, 140], [40, 300, 230]], m: [300, 548], p: [[290, 300, 60, 110]], k: [[0, 586, 250, 14], [140, 430, 90, 16]], s: [[246, 165], [271, 203], [226, 391]] },
];

function makeWorld(L) {
  const w = { pts: [], cons: [], ropes: [], t: 0, res: 0, inBub: null, got: 0,
    stars: L.s.map(([x, y]) => ({ x, y, got: false })), bub: (L.b || []).map(([x, y]) => ({ x, y, st: 0 })),
    pins: (L.p || []).map(([x, y, r, len]) => ({ x, y, r, len, used: false })), spikes: L.k || [], mon: { x: L.m[0], y: L.m[1] } };
  w.candy = addPt(w, L.c[0], L.c[1], 0.05);
  for (const [ax, ay, len] of L.r) addRope(w, ax, ay, len);
  return w;
}
function addPt(w, x, y, im) { const p = { x, y, px: x, py: y, im }; w.pts.push(p); return p; }
function addRope(w, ax, ay, len) {
  const id = w.ropes.length, c = w.candy, n = Math.max(5, Math.round(len / 16)), seg = len / n;
  const a = addPt(w, ax, ay, 0); let prev = a;
  for (let i = 1; i < n; i++) { const t = i / n, p = addPt(w, ax + (c.x - ax) * t, ay + (c.y - ay) * t, 1); w.cons.push({ a: prev, b: p, len: seg, rope: id }); prev = p; }
  w.cons.push({ a: prev, b: c, len: seg, rope: id }); w.ropes.push({ ax, ay, cut: false });
}
function cutRope(w, id) { // keyboard snip: cut the middle link
  const cs = w.cons.filter(c => c.rope === id); if (!cs.length || w.ropes[id].cut) return false;
  w.cons.splice(w.cons.indexOf(cs[cs.length >> 1]), 1); w.ropes[id].cut = true; return true;
}
const segX = (a, b, c, d) => { const r = (b.x - a.x) * (d.y - c.y) - (b.y - a.y) * (d.x - c.x); if (Math.abs(r) < 1e-9) return false;
  const u = ((c.x - a.x) * (d.y - c.y) - (c.y - a.y) * (d.x - c.x)) / r, v = ((c.x - a.x) * (b.y - a.y) - (c.y - a.y) * (b.x - a.x)) / r; return u >= 0 && u <= 1 && v >= 0 && v <= 1; };
function swipeCut(w, p1, p2) { let n = 0;
  for (let i = w.cons.length - 1; i >= 0; i--) { const c = w.cons[i]; if (segX(p1, p2, c.a, c.b)) { w.cons.splice(i, 1); w.ropes[c.rope].cut = true; n++; } } return n; }
function popBubble(w) { if (!w.inBub) return false; w.inBub.st = 2; w.inBub = null; return true; }
function step(w, dt) {
  const c = w.candy, bub = !!w.inBub;
  for (const p of w.pts) { if (!p.im) continue;
    const damp = p === c && bub ? 0.985 : 0.998, vx = (p.x - p.px) * damp, vy = (p.y - p.py) * damp;
    p.px = p.x; p.py = p.y; p.x += vx; p.y += vy + (p === c && bub ? -520 : GRAV) * dt * dt; }
  if (bub) { c.x += (w.inBub.x - c.x) * 0.02; }
  for (let it = 0; it < 16; it++) for (const k of w.cons) {
    const dx = k.b.x - k.a.x, dy = k.b.y - k.a.y, d = Math.hypot(dx, dy); if (d <= k.len || d < 1e-6) continue;
    const s = k.a.im + k.b.im; if (!s) continue; const f = (d - k.len) / d / s;
    k.a.x += dx * f * k.a.im; k.a.y += dy * f * k.a.im; k.b.x -= dx * f * k.b.im; k.b.y -= dy * f * k.b.im; }
  w.t += dt;
  if (w.inBub) { w.inBub.x = c.x; w.inBub.y = c.y; }
  for (const s of w.stars) if (!s.got && Math.hypot(s.x - c.x, s.y - c.y) < 26) { s.got = true; w.got++; w.ev = 'star'; }
  for (const p of w.pins) if (!p.used && Math.hypot(p.x - c.x, p.y - c.y) < p.r) { p.used = true; addRope(w, p.x, p.y, Math.max(p.len, Math.hypot(p.x - c.x, p.y - c.y) + 2)); w.ev = 'pin'; }
  for (const b of w.bub) if (b.st === 0 && !w.inBub && Math.hypot(b.x - c.x, b.y - c.y) < 26) { b.st = 1; w.inBub = b; c.py = c.y - (c.y - c.py) * 0.15; c.px = c.x - (c.x - c.px) * 0.7; w.ev = 'bub'; }
  for (const [x, y, sw, sh] of w.spikes) if (c.x > x - CR + 3 && c.x < x + sw + CR - 3 && c.y > y - CR + 3 && c.y < y + sh + CR - 3) w.res = -1;
  if (Math.hypot(w.mon.x - c.x, w.mon.y - 8 - c.y) < 30) w.res = 1;
  if (c.x < -60 || c.x > FW + 60 || c.y > FH + 60 || c.y < -60) w.res = -1;
}
export const __sim = { LEVELS, makeWorld, step, cutRope, popBubble };

let W, lvl, lives, score, phase, phT, trail, s, ox, oy, shake, chew, sparks, selR = 0, slowT = 0, slowUsed = false, ctrail = [], G1;
const toF = (x, y) => ({ x: (x - ox) / s, y: (y - oy) / s });
const LIVES = 5;
function load() { selR = 0; slowT = 0; slowUsed = false; ctrail = []; W = makeWorld(LEVELS[lvl]); phase = 'play'; phT = 0; trail = []; chew = 0; sparks = []; window.__dbg = { lvl, lives, score, phase, ropes: W.ropes.length }; }
function layout(G) { s = Math.min((G.W - 16) / FW, (G.H - G.top - 40) / FH); ox = (G.W - FW * s) / 2; oy = G.top + 6 + (G.H - G.top - 40 - FH * s) / 2; }
function burst(x, y, col, n = 10) { for (let i = 0; i < n; i++) { const a = Math.random() * 6.28, v = 60 + Math.random() * 140; sparks.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0.6, col }); } }
function starPath(ctx, x, y, r) { ctx.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, rr2 = i % 2 ? r * 0.45 : r; ctx.lineTo(x + Math.cos(a) * rr2, y + Math.sin(a) * rr2); } ctx.closePath(); }
const ROPEC = ['#c98a4b', '#b9773a', '#d69b5a', '#a86a32'];

game2d({
  id: 'snipsnack', title: 'Snip Snack', bg: '#160f2e',
  keys: '[←] [→] pick rope · [Space] snip · [↓] / [E] pop bubble · [Shift] slow-mo (once per level) · [R] retry level', useR: true,
  howto: 'Swipe across ropes to snip them and drop the sweet into Munch\u2019s mouth. Grab all 3 stars! Tap a floating bubble to pop it.<br>Keys: \u2190 \u2192 pick a rope, Space snips it, \u2193 or E pops a bubble, Shift (or the clock) = slow motion once per level, R retries.',
  init(G) {
    G.onResize = layout;
    let last = null;
    G.onDown((x, y) => { last = toF(x, y); trail = [{ ...last, t: 0 }]; });
    G.onMove((x, y, down) => { if (!down || !last || phase !== 'play') return; const p = toF(x, y);
      if (swipeCut(W, last, p)) { burst(x, y, '#ffd8a0', 6); G.fx.sfx('dash'); G.fx.buzz(15); } trail.push({ ...p, t: 0 }); if (trail.length > 14) trail.shift(); last = p; });
    G.onUp(() => { last = null; });
    G.onTap((x, y) => { if (phase !== 'play') return; const p = toF(x, y);
      if (W.inBub && Math.hypot(p.x - W.candy.x, p.y - W.candy.y) < 44) { popBubble(W); burst(x, y, '#bfe8ff', 12); G.fx.sfx('hit'); return; }
      if (x < ox + 54 * s && y > oy + 48 * s && y < oy + 96 * s) { slowMo(G); return; }
      if (x > ox + (FW - 72) * s && y > oy + 28 * s && y < oy + 66 * s) retry(G); });
    G.onPress(k => { if (phase !== 'play') return;
      const live = W.ropes.map((r, i) => i).filter(i => !W.ropes[i].cut);
      if ((k === 'left' || k === 'right') && live.length) { let j = live.indexOf(selR); j = j < 0 ? 0 : (j + (k === 'right' ? 1 : -1) + live.length) % live.length; selR = live[j]; G.fx.sfx('tap'); }
      if (k === 'act') { if (W.ropes[selR] && W.ropes[selR].cut) selR = live[0] ?? 0; if (cutRope(W, selR)) { const r = W.ropes[selR]; burst(ox + r.ax * s, oy + r.ay * s + 30 * s, '#ffd8a0', 8); G.fx.sfx('dash'); G.fx.buzz(15); const nl = W.ropes.map((r, i) => i).filter(i => !W.ropes[i].cut); selR = nl[0] ?? 0; } }
      if (k === 'down' || k === 'use') { if (popBubble(W)) { burst(ox + W.candy.x * s, oy + W.candy.y * s, '#bfe8ff', 12); G.fx.sfx('hit'); } }
      if (k === 'dash') slowMo(G);
      window.__dbg && (window.__dbg.sel = selR); });
    const slowMo = G2 => { if (slowUsed || phase !== 'play') return; slowUsed = true; slowT = 2.5; G2.fx.sfx('power'); G2.fx.flash('#7fd6ff', 0.25); G2.fx.toast('Slow motion!'); };
    const retry = G2 => { lives--; if (lives <= 0) { phase = 'dead'; G2.over(score, 'Out of sweets!'); } else load(); };
    G.retry = retry;
  },
  onKey(G, e) { if (e.code === 'KeyR' && phase === 'play') G.retry(G); },
  start(G) { layout(G); lvl = 0; lives = LIVES; score = 0; shake = 0; load(); },
  update(G, dt) {
    for (const p of sparks) { p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 300 * dt; p.life -= dt; } sparks = sparks.filter(p => p.life > 0);
    for (const t of trail) t.t += dt; trail = trail.filter(t => t.t < 0.18);
    shake = Math.max(0, shake - dt * 3); chew += dt;
    if (phase === 'play') {
      slowT = Math.max(0, slowT - dt); const n = Math.max(1, Math.round(dt * 120 * (slowT > 0 ? 0.3 : 1))); for (let i = 0; i < n && !W.res; i++) step(W, 1 / 120);
      if (W.ev === 'star') { burst(ox + W.candy.x * s, oy + W.candy.y * s, PAL.yel, 14); G.fx.sfx('coin'); G.fx.pop('\u2605 ' + W.got + '/3', ox + W.candy.x * s, oy + W.candy.y * s - 20, PAL.yel); if (W.got === 3) G.fx.combo(3); }
      else if (W.ev === 'pin') G.fx.sfx('select'); else if (W.ev === 'bub') G.fx.sfx('jump'); W.ev = null;
      ctrail.push([W.candy.x, W.candy.y]); if (ctrail.length > 12) ctrail.shift();
      if (W.res === 1) { phase = 'win'; phT = 0; chew = 0; const gain = 100 + W.got * 50 + (lives * 0); score += gain; if (!slowUsed) { score += 25; G.fx.pop('No slow-mo +25', ox + W.mon.x * s, oy + W.mon.y * s - 70, '#7fd6ff'); } G.setScore(score); burst(ox + W.mon.x * s, oy + W.mon.y * s, '#7dff8a', 20); G.fx.sfx('win'); G.fx.pop('+' + gain, ox + W.mon.x * s, oy + W.mon.y * s - 50, '#7dff8a'); G.fx.buzz([20, 30, 20]); }
      else if (W.res === -1) { phase = 'fail'; phT = 0; shake = 1; burst(ox + W.candy.x * s, oy + W.candy.y * s, PAL.pink, 16); G.fx.sfx('hurt'); G.fx.shake(0.8); G.fx.flash('#ff4f9a', 0.25); }
    } else if (phase === 'win') { phT += dt; if (phT > 1.6) { lvl++; if (lvl >= LEVELS.length) { phase = 'done'; G.over(score + lives * 50, 'All levels cleared!'); } else load(); } }
    else if (phase === 'fail') { phT += dt; if (phT > 1.1) { lives--; if (lives <= 0) { phase = 'dead'; G.over(score, 'Out of sweets!'); } else load(); } }
    window.__dbg = { lvl, lives, score, phase, ropes: W.ropes.length, cut: W.ropes.filter(r => r.cut).length, got: W.got, sel: selR, slow: slowUsed };
  },
  draw(G, ctx, t) {
    if (!W) { layout(G); W = makeWorld(LEVELS[0]); lvl = 0; lives = LIVES; score = 0; phase = 'menu'; trail = []; sparks = []; chew = 0; shake = 0; }
    const sx = shake ? (Math.random() - 0.5) * 10 * shake : 0;
    ctx.save(); ctx.translate(sx, 0);
    // backdrop: voxel wallpaper
    block(ctx, ox - 6, oy - 6, FW * s + 12, FH * s + 12, '#2b2156', 14 * s);
    ctx.save(); rr(ctx, ox, oy, FW * s, FH * s, 10 * s); ctx.clip();
    { const bg = ctx.createLinearGradient(0, oy, 0, oy + FH * s); bg.addColorStop(0, '#4b3a8f'); bg.addColorStop(0.6, '#3a2d70'); bg.addColorStop(1, '#2a1f55'); ctx.fillStyle = bg; ctx.fillRect(ox, oy, FW * s, FH * s);
      ctx.fillStyle = 'rgba(255,220,150,.08)'; ctx.beginPath(); ctx.arc(ox + FW * s * 0.5, oy + FH * s * 0.35, FH * s * 0.4, 0, 7); ctx.fill(); }
    const cs = 40 * s; for (let gy = 0; gy < FH / 40; gy++) for (let gx = 0; gx < FW / 40; gx++) if ((gx + gy) % 2) { ctx.fillStyle = 'rgba(255,255,255,.035)'; ctx.fillRect(ox + gx * cs, oy + gy * cs, cs, cs); }
    const P = (x, y) => [ox + x * s, oy + y * s];
    for (let i = 0; i < 22; i++) { const tx = ox + ((i * 97) % FW) * s, ty = oy + ((i * 151) % (FH * 0.7)) * s, a = 0.25 + 0.25 * Math.sin(t * 2 + i * 1.7); ctx.fillStyle = `rgba(255,240,200,${a})`; ctx.fillRect(tx - 1.5, ty - 1.5, 3, 3); }
    if (slowT > 0) { ctx.fillStyle = 'rgba(120,200,255,.10)'; ctx.fillRect(ox, oy, FW * s, FH * s); }
    // spikes
    for (const [x, y, w, h] of W.spikes) { const [px, py] = P(x, y); block(ctx, px, py, w * s, h * s, '#6b7391', 3 * s);
      ctx.fillStyle = '#c9d0e8'; const horiz = w >= h, n = Math.max(1, Math.round((horiz ? w : h) / 14));
      for (let i = 0; i < n; i++) { ctx.beginPath();
        if (horiz) { const bx = px + (i + 0.5) * w * s / n; ctx.moveTo(bx - 6 * s, py + 1); ctx.lineTo(bx, py - 9 * s); ctx.lineTo(bx + 6 * s, py + 1); if (y > 10) {} else { ctx.moveTo(bx - 6 * s, py + h * s); ctx.lineTo(bx, py + h * s + 9 * s); ctx.lineTo(bx + 6 * s, py + h * s); } }
        else { const by = py + (i + 0.5) * h * s / n; ctx.moveTo(px, by - 6 * s); ctx.lineTo(px - 9 * s, by); ctx.lineTo(px, by + 6 * s); ctx.moveTo(px + w * s, by - 6 * s); ctx.lineTo(px + w * s + 9 * s, by); ctx.lineTo(px + w * s, by + 6 * s); }
        ctx.fill(); } }
    // auto-rope pins
    for (const p of W.pins) { const [px, py] = P(p.x, p.y);
      if (!p.used) { ctx.setLineDash([6 * s, 6 * s]); ctx.strokeStyle = 'rgba(255,210,63,.55)'; ctx.lineWidth = 2 * s; ctx.beginPath(); ctx.arc(px, py, p.r * s, 0, 7); ctx.stroke(); ctx.setLineDash([]); }
      block(ctx, px - 8 * s, py - 8 * s, 16 * s, 16 * s, p.used ? '#8a6a3a' : '#ffd23f', 4 * s); }
    // stars
    for (const st of W.stars) { if (st.got) continue; const [px, py] = P(st.x, st.y + Math.sin(t * 3 + st.x) * 3);
      ctx.save(); ctx.translate(px, py); ctx.rotate(Math.sin(t * 2 + st.y) * 0.25); ctx.fillStyle = '#b38600'; starPath(ctx, 0, 2 * s, 15 * s); ctx.fill(); ctx.fillStyle = PAL.yel; starPath(ctx, 0, 0, 15 * s); ctx.fill(); ctx.restore(); }
    // muncher
    { const m = W.mon, [px, py] = P(m.x, m.y), c = W.candy, near = Math.max(0, 1 - Math.hypot(c.x - m.x, c.y - m.y) / 150);
      const happy = phase === 'win', sad = phase === 'fail', bob = Math.sin(t * 4) * 2 * s, bw = 64 * s, bh = 56 * s, bx = px - bw / 2, by = py - bh / 2 + 10 * s + bob;
      ctx.fillStyle = 'rgba(0,0,0,.3)'; ctx.beginPath(); ctx.ellipse(px, by + bh + 8 * s - bob, 42 * s, 8 * s, 0, 0, 7); ctx.fill();
      block(ctx, bx - 8 * s, by + bh - 6 * s, 16 * s, 12 * s, '#2f9a3d', 3 * s); block(ctx, bx + bw - 8 * s, by + bh - 6 * s, 16 * s, 12 * s, '#2f9a3d', 3 * s);
      block(ctx, bx, by, bw, bh, sad ? '#4fa35a' : '#4ad65e', 10 * s);
      block(ctx, bx + 8 * s, by - 10 * s, 12 * s, 14 * s, '#36b84a', 3 * s); block(ctx, bx + bw - 20 * s, by - 10 * s, 12 * s, 14 * s, '#36b84a', 3 * s);
      const lx = Math.max(-3, Math.min(3, (c.x - m.x) * 0.05)) * s, ly = Math.max(-3, Math.min(3, (c.y - m.y) * 0.05)) * s;
      const blink = (t % 3.2) < 0.12 ? 0.15 : 1; for (const ex of [-14, 14]) { ctx.fillStyle = '#fff'; ctx.fillRect(px + ex * s - 8 * s, by + 10 * s + 15 * s * (1 - blink) / 2, 16 * s, 15 * s * blink); if (blink < 1) continue; ctx.fillStyle = '#111'; ctx.fillRect(px + ex * s - 3.5 * s + lx, by + 14 * s + ly, 7 * s, 8 * s); }
      const open = happy ? Math.abs(Math.sin(chew * 14)) * 10 * s : sad ? 2 * s : (4 + near * 16) * s;
      ctx.fillStyle = '#3a0f1a'; rr(ctx, px - 16 * s, by + 31 * s, 32 * s, 4 * s + open, 4 * s); ctx.fill();
      if (open > 8 * s) { ctx.fillStyle = '#ff6b8a'; ctx.fillRect(px - 8 * s, by + 31 * s + open - 2 * s, 16 * s, 5 * s); ctx.fillStyle = '#fff'; ctx.fillRect(px - 12 * s, by + 31 * s, 6 * s, 5 * s); ctx.fillRect(px + 6 * s, by + 31 * s, 6 * s, 5 * s); }
      if (sad) text(ctx, '?', px + 30 * s, by - 6 * s, 20 * s, '#fff'); }
    // ropes
    ctx.lineCap = 'round';
    for (const k of W.cons) { const [ax, ay] = P(k.a.x, k.a.y), [bx2, by2] = P(k.b.x, k.b.y);
      ctx.strokeStyle = shade(ROPEC[k.rope % 4], 0.6); ctx.lineWidth = 5 * s; ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx2, by2); ctx.stroke();
      ctx.strokeStyle = ROPEC[k.rope % 4]; ctx.lineWidth = 3 * s; ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx2, by2); ctx.stroke(); }
    W.ropes.forEach((r, i) => { const [px, py] = P(r.ax, r.ay); if (i === selR && !r.cut && phase === 'play') { ctx.save(); ctx.shadowColor = '#ffd23f'; ctx.shadowBlur = 14; ctx.strokeStyle = '#ffd23f'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(px, py, (14 + Math.sin(t * 8) * 2) * s, 0, 7); ctx.stroke(); ctx.restore(); text(ctx, 'SNIP', px, py + 22 * s, 11 * s, '#ffd23f'); } block(ctx, px - 9 * s, py - 9 * s, 18 * s, 18 * s, '#9aa3c7', 4 * s); text(ctx, String(i + 1), px, py - 1, 10 * s, '#1a1f38'); });
    // bubbles
    for (const b of W.bub) { if (b.st === 2) continue; const [px, py] = P(b.x, b.y), r = (b.st ? 24 : 22 + Math.sin(t * 3) * 2) * s;
      ctx.fillStyle = 'rgba(150,210,255,.22)'; ctx.strokeStyle = 'rgba(200,235,255,.8)'; ctx.lineWidth = 2 * s; ctx.beginPath(); ctx.arc(px, py, r, 0, 7); ctx.fill(); ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,.6)'; ctx.fillRect(px - r * 0.5, py - r * 0.6, r * 0.3, r * 0.2); }
    // candy
    ctrail.forEach(([x, y], i) => { ctx.globalAlpha = i / ctrail.length * 0.35; ctx.fillStyle = '#ff9ec7'; ctx.beginPath(); ctx.arc(ox + x * s, oy + y * s, CR * s * i / ctrail.length, 0, 7); ctx.fill(); }); ctx.globalAlpha = 1;
    if (!(phase === 'win')) { const c = W.candy, [px, py] = P(c.x, c.y), a = (c.x - c.px) * 0.08 + t * 0.6;
      ctx.save(); ctx.translate(px, py); ctx.rotate(a);
      ctx.fillStyle = '#ff9ec7'; for (const sd of [-1, 1]) { ctx.beginPath(); ctx.moveTo(sd * 10 * s, 0); ctx.lineTo(sd * 22 * s, -8 * s); ctx.lineTo(sd * 22 * s, 8 * s); ctx.closePath(); ctx.fill(); }
      ctx.shadowColor = 'rgba(0,0,0,.45)'; ctx.shadowBlur = 10 * s; ctx.shadowOffsetY = 4 * s; block(ctx, -CR * s, -CR * s, CR * 2 * s, CR * 2 * s, '#ff4f9a', 5 * s); ctx.shadowBlur = 0; ctx.shadowOffsetY = 0; ctx.fillStyle = '#fff'; ctx.fillRect(-3 * s, -CR * s + 2, 6 * s, CR * 2 * s - 6 * s); ctx.restore(); }
    ctx.restore(); // clip
    // swipe trail
    if (trail.length > 1) { ctx.strokeStyle = 'rgba(255,255,255,.8)'; ctx.lineWidth = 4; ctx.beginPath(); trail.forEach((p, i) => { const [px, py] = [ox + p.x * s, oy + p.y * s]; i ? ctx.lineTo(px, py) : ctx.moveTo(px, py); }); ctx.stroke(); }
    for (const p of sparks) { ctx.globalAlpha = Math.max(0, p.life / 0.6); ctx.fillStyle = p.col; ctx.fillRect(p.x - 3, p.y - 3, 6, 6); } ctx.globalAlpha = 1;
    // overlay info
    text(ctx, 'Level ' + (lvl + 1) + '/' + LEVELS.length, ox + 12 * s, oy + 16 * s, 14 * s, PAL.text, 'left');
    for (let i = 0; i < 3; i++) { ctx.fillStyle = i < W.got ? PAL.yel : 'rgba(255,255,255,.18)'; starPath(ctx, ox + FW * s - 70 * s + i * 22 * s, oy + 17 * s, 9 * s); ctx.fill(); }
    for (let i = 0; i < lives; i++) block(ctx, ox + 12 * s + i * 16 * s, oy + 30 * s, 11 * s, 11 * s, '#ff4f9a', 3 * s);
    block(ctx, ox + (FW - 66) * s, oy + 32 * s, 54 * s, 30 * s, '#5a4aa8', 8 * s); text(ctx, '\u21bb', ox + (FW - 39) * s, oy + 46 * s, 18 * s, '#fff');
    { const cx = ox + 30 * s, cy = oy + 72 * s; ctx.globalAlpha = slowUsed && !slowT ? 0.35 : 1; block(ctx, cx - 20 * s, cy - 20 * s, 40 * s, 40 * s, slowT ? '#7fd6ff' : '#3a6ea8', 8 * s); ctx.strokeStyle = '#fff'; ctx.lineWidth = 2 * s; ctx.beginPath(); ctx.arc(cx, cy - 2 * s, 11 * s, 0, 7); ctx.moveTo(cx, cy - 2 * s); ctx.lineTo(cx, cy - 10 * s); ctx.moveTo(cx, cy - 2 * s); ctx.lineTo(cx + 6 * s, cy + 1 * s); ctx.stroke(); ctx.globalAlpha = 1; }
    if (phase === 'win') text(ctx, 'Yum! ' + '\u2605'.repeat(W.got) + '\u2606'.repeat(3 - W.got), G.W / 2, oy + FH * s * 0.4, 34 * s, PAL.yel);
    if (phase === 'fail') text(ctx, 'Oops!', G.W / 2, oy + FH * s * 0.4, 34 * s, PAL.pink);
    ctx.restore();
  },
});
