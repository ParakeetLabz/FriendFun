// Echo Pads — watch the singing pads light up, then repeat the growing pattern from memory.
import { game2d, block, rr, text, PAL, shade, randi } from '../vr2d.js?v=1';
import { fxAudio } from '../fx.js?v=1';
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
const PADS = [
  { col: '#3fd65a', f: 329.63, key: 'up', name: 'Up' },
  { col: '#ff4f5e', f: 440.0, key: 'right', name: 'Right' },
  { col: '#3d7bff', f: 261.63, key: 'down', name: 'Down' },
  { col: '#ffc21a', f: 392.0, key: 'left', name: 'Left' },
];
let shields = 1, replays = 2, ripples = [];
let ac, seq, phase, idx, timer, lit, litT, round, lay, outT, mute, best;
function beep(f, dur = 0.28, type = 'triangle', vol = 0.22) {
  if (mute || fxAudio.muted) return;
  try {
    ac = ac || new (window.AudioContext || window.webkitAudioContext)(); if (ac.state === 'suspended') ac.resume();
    const t = ac.currentTime, o = ac.createOscillator(), o2 = ac.createOscillator(), gn = ac.createGain();
    o.type = type; o.frequency.value = f; o2.type = 'sine'; o2.frequency.value = f * 2; const g2 = ac.createGain(); g2.gain.value = 0.25;
    gn.gain.setValueAtTime(0.0001, t); gn.gain.exponentialRampToValueAtTime(vol, t + 0.02); gn.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(gn); o2.connect(g2); g2.connect(gn); gn.connect(ac.destination); o.start(t); o2.start(t); o.stop(t + dur + 0.05); o2.stop(t + dur + 0.05);
  } catch (e) { /* audio unavailable */ }
}
const buzz = () => { beep(110, 0.6, 'sawtooth', 0.18); setTimeout(() => beep(82, 0.6, 'sawtooth', 0.15), 120); };
const speed = () => Math.max(0.22, 0.55 - round * 0.025); // seconds per step during playback
function light(i, d) { lit = i; litT = d; if (lay) ripples.push({ i, t: 0 }); beep(PADS[i].f, Math.min(0.5, d + 0.08)); }
function nextRound() { seq.push(randi(0, 3)); round = seq.length; phase = 'show'; idx = 0; timer = 0.7; dbg(); }
const dbg = () => { window.__dbg = { round, phase, seq: seq.slice(), idx, shields, replays }; };
function replay(G) { if (phase !== 'input' || replays <= 0) return; replays--; phase = 'show'; idx = 0; timer = 0.5; G.fx.sfx('select'); G.fx.toast('Listening again (' + replays + ' left)'); dbg(); }
function hit(G, i) {
  if (phase !== 'input') return;
  light(i, 0.22);
  if (lay) { const p = lay.pads[i]; fxBurst(p.cx, p.cy, PADS[i].col, 10, 160); fxPop(p.cx, p.cy, p.s * 0.45, PADS[i].col); }
  if (seq[idx] !== i && shields > 0) { shields--; G.fx.sfx('hurt'); G.fx.shake(0.5); G.fx.flash('#3d7bff', 0.25); G.fx.toast('Shield used — watch again!'); phase = 'show'; idx = 0; timer = 1.0; dbg(); return; }
  if (seq[idx] !== i) { G.fx.sfx('hit'); G.fx.shake(1); G.fx.flash('#ff3b5e', 0.3); phase = 'fail'; outT = 0; FX.shake = 0.8; buzz(); lit = seq[idx]; litT = 1.4; dbg(); return; }
  idx++;
  if (idx >= seq.length) { G.setScore(seq.length); phase = 'good'; timer = 0.9; G.fx.sfx('coin'); G.fx.combo(seq.length); if (lay) G.fx.pop('+1', G.W / 2, lay.pads[0].cy - lay.pads[0].s * 0.7, '#ffd23f');
    if (seq.length % 5 === 0) { fxConfetti(G, 50); G.fx.sfx('power'); if (shields < 2) { shields++; G.fx.toast('Shield earned!'); } } }
  dbg();
}
let fxLast = 0;
game2d({
  id: 'echopads', title: 'Echo Pads',
  howto: 'The pads sing a pattern — watch and listen, then tap the same pads in the same order. Every round adds one more note and plays a bit faster. You start with one shield that forgives a slip (earn another every 5 rounds, max 2); after that one slip ends the run. Space = hear the pattern again (2 per run). Keyboard: arrow keys (▲ green, ▶ red, ▼ blue, ◀ gold) or 1–4.',
  keys: '[Arrows] / [1-4] pads · [Space] replay pattern',
  start(G) { shields = 1; replays = 2; ripples = []; seq = []; round = 0; lit = -1; litT = 0; outT = 0; G.setScore(0); beep(523, 0.12); nextRound(); },
  init(G) {
    G.onDown((x, y) => {
      if (!lay) return;
      if (Math.hypot(x - lay.mute.x, y - lay.mute.y) < 22) { mute = !mute; return; }
      lay.pads.forEach((p, i) => { if (Math.hypot(x - p.cx, y - p.cy) < p.s * 0.55) hit(G, i); });
    });
    G.onPress(k => { if (k === 'act') return replay(G); const i = PADS.findIndex(p => p.key === k); if (i >= 0) hit(G, i); });
  },
  onKey(G, e) { const m = /^Digit([1-4])$/.exec(e.code); if (m) hit(G, +m[1] - 1); },
  update(G, dt) {
    if (litT > 0) { litT -= dt; if (litT <= 0) lit = -1; }
    if (phase === 'show') {
      timer -= dt;
      if (timer <= 0) {
        if (idx < seq.length) { light(seq[idx], speed() * 0.7); idx++; timer = speed(); }
        else { phase = 'input'; idx = 0; dbg(); }
      }
    } else if (phase === 'good') { timer -= dt; if (timer <= 0) nextRound(); }
    else if (phase === 'fail') { outT += dt; if (outT > 1.5) G.over(seq.length - 1, 'Echo broken at ' + seq.length + ' notes'); }
  },
  draw(G, ctx, t) {
    const dtf = Math.min(0.05, Math.max(0, t - fxLast)); fxLast = t; fxUpdate(dtf);
    fxBg(G, ctx, t, '#101530', '#26103a');
    if (!seq) return;
    const sh = fxShakeBegin(ctx);
    const S = Math.min(G.W - 30, G.H - G.top - 150, 500), cx = G.W / 2, cy = G.top + 70 + S / 2 + Math.max(0, (G.H - G.top - S - 160) / 2);
    const ps = S * 0.33, off = S * 0.3;
    const pos = [[0, -1], [1, 0], [0, 1], [-1, 0]];
    lay = { pads: pos.map(([dx, dy]) => ({ cx: cx + dx * off, cy: cy + dy * off, s: ps })), mute: { x: G.W - 34, y: G.top + 24 } };
    window.__lay = lay;
    // status
    const msg = phase === 'show' ? 'Watch & listen…' : phase === 'input' ? 'Your turn!  ' + idx + ' / ' + seq.length : phase === 'good' ? 'Nice echo!' : 'Oops!';
    text(ctx, 'Round ' + round, cx, G.top + 22, 18, PAL.text);
    text(ctx, msg, cx, G.top + 48, 15, phase === 'input' ? PAL.yel : phase === 'fail' ? PAL.pink : PAL.muted, 'center', 800);
    // center hub
    ctx.save(); ctx.shadowColor = 'rgba(0,0,0,.5)'; ctx.shadowBlur = 20; ctx.fillStyle = '#1b2148'; ctx.beginPath(); ctx.arc(cx, cy, S * 0.5, 0, 7); ctx.fill(); ctx.restore();
    const hg = ctx.createRadialGradient(cx, cy - S * 0.2, 10, cx, cy, S * 0.5); hg.addColorStop(0, '#2c3570'); hg.addColorStop(1, '#161b3c'); ctx.fillStyle = hg; ctx.beginPath(); ctx.arc(cx, cy, S * 0.49, 0, 7); ctx.fill();
    // spinning dotted ring + ripples
    for (let k = 0; k < 24; k++) { const a = k / 24 * 6.283 + t * 0.4; ctx.fillStyle = `hsla(${(k * 15 + t * 40) % 360},90%,70%,${0.25 + 0.2 * Math.sin(t * 3 + k)})`; ctx.beginPath(); ctx.arc(cx + Math.cos(a) * S * 0.53, cy + Math.sin(a) * S * 0.53, 3, 0, 7); ctx.fill(); }
    ripples = ripples.filter(r => (r.t += 1 / 60) < 0.6); for (const r of ripples) { const p = lay.pads[r.i]; ctx.strokeStyle = PADS[r.i].col; ctx.globalAlpha = 1 - r.t / 0.6; ctx.lineWidth = 3; rr(ctx, p.cx - p.s * (0.5 + r.t), p.cy - p.s * (0.5 + r.t), p.s * (1 + 2 * r.t), p.s * (1 + 2 * r.t), p.s * 0.3); ctx.stroke(); } ctx.globalAlpha = 1;
    // shields + replays
    for (let k = 0; k < shields; k++) { const sx = 26 + k * 30, sy = G.top + 24; ctx.fillStyle = '#3d7bff'; ctx.beginPath(); ctx.moveTo(sx, sy - 11); ctx.lineTo(sx + 10, sy - 6); ctx.lineTo(sx + 8, sy + 6); ctx.lineTo(sx, sy + 12); ctx.lineTo(sx - 8, sy + 6); ctx.lineTo(sx - 10, sy - 6); ctx.closePath(); ctx.fill(); ctx.fillStyle = 'rgba(255,255,255,.5)'; ctx.fillRect(sx - 2, sy - 6, 4, 12); }
    text(ctx, 'Replays ' + replays, 18, G.top + 52, 12, PAL.muted, 'left', 800);
    lay.pads.forEach((p, i) => {
      const on = lit === i, pd = PADS[i], s = p.s * (on ? 1.06 : 1), x = p.cx - s / 2, y = p.cy - s / 2;
      if (on) { ctx.save(); ctx.shadowColor = pd.col; ctx.shadowBlur = 40; }
      else ctx.save();
      block(ctx, x, y, s, s, on ? shade(pd.col, 1.3) : shade(pd.col, 0.62), s * 0.28);
      ctx.restore();
      // face: sleepy when idle, singing when lit
      const fx = p.cx, fy = p.cy - s * 0.04, e = s * 0.15;
      ctx.fillStyle = '#fff';
      if (on) { for (const d of [-1, 1]) { ctx.beginPath(); ctx.ellipse(fx + d * e, fy - e * 0.4, e * 0.38, e * 0.46, 0, 0, 7); ctx.fill(); } ctx.fillStyle = '#121230'; for (const d of [-1, 1]) { ctx.beginPath(); ctx.arc(fx + d * e, fy - e * 0.35, e * 0.2, 0, 7); ctx.fill(); }
        ctx.fillStyle = '#4a0f22'; ctx.beginPath(); ctx.ellipse(fx, fy + e * 0.75, e * 0.42, e * 0.5 + Math.sin(t * 30) * e * 0.08, 0, 0, 7); ctx.fill();
        ctx.fillStyle = '#fff'; for (let k = 0; k < 3; k++) { const a = t * 3 + k * 2.1, r = s * 0.6 + ((t * 60 + k * 20) % 30); ctx.globalAlpha = 0.6; text(ctx, '♪', p.cx + Math.cos(a) * r * 0.5, p.cy - s * 0.45 - ((t * 40 + k * 15) % 30), s * 0.16, '#fff'); } ctx.globalAlpha = 1; }
      else { ctx.strokeStyle = 'rgba(255,255,255,.75)'; ctx.lineWidth = Math.max(2, s * 0.03); ctx.lineCap = 'round'; for (const d of [-1, 1]) { ctx.beginPath(); ctx.arc(fx + d * e, fy - e * 0.5, e * 0.3, 0.2, Math.PI - 0.2); ctx.stroke(); } ctx.beginPath(); ctx.arc(fx, fy + e * 0.5, e * 0.25, 0.3, Math.PI - 0.3); ctx.stroke(); }
      if (!('ontouchstart' in window)) text(ctx, ['▲', '▶', '▼', '◀'][i], p.cx, p.cy + s * 0.36, s * 0.11, 'rgba(255,255,255,.55)', 'center', 900);
    });
    // progress dots for this round
    const n = seq.length, dw = Math.min(14, (G.W - 40) / Math.max(1, n));
    for (let k = 0; k < n; k++) { const x = cx - (n - 1) * dw / 2 + k * dw, y = cy + S * 0.5 + 26; ctx.fillStyle = phase === 'input' && k < idx ? PADS[seq[k]].col : 'rgba(255,255,255,.18)'; ctx.beginPath(); ctx.arc(x, y, Math.min(5, dw * 0.35), 0, 7); ctx.fill(); }
    // mute toggle
    ctx.fillStyle = 'rgba(20,27,51,.85)'; ctx.beginPath(); ctx.arc(lay.mute.x, lay.mute.y, 18, 0, 7); ctx.fill();
    text(ctx, mute ? '×' : '♪', lay.mute.x, lay.mute.y, 18, mute ? PAL.pink : PAL.text, 'center', 900);
    fxDraw(ctx);
    if (sh) ctx.restore();
  },
});
