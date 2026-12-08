// Ember Hollow — drawing kit: critters (NPCs + enemies), the lantern-carrier, tiles, the flame soul, icons.
// Everything is drawn in code (no image files).
import { rr, shade } from '../vr2d.js?v=1';

const TAU = Math.PI * 2;
const ell = (c, x, y, rx, ry) => { c.beginPath(); c.ellipse(x, y, Math.max(0.1, rx), Math.max(0.1, ry), 0, 0, TAU); };
export function hash(x, y, s = 0) { let h = (x * 374761393 + y * 668265263 + s * 2147483647) | 0; h = (h ^ (h >>> 13)) * 1274126177; h = h ^ (h >>> 16); return ((h >>> 0) % 10000) / 10000; }

// ---------- critter: composable creature (origin = feet centre, ~100 units tall) ----------
// spec: { body, belly, shape:'blob'|'round'|'tall'|'pear', w, h, ears:'round'|'point'|'long', earC, cap, spots, wings:'moth'|'bat', wingC,
//   spikes, claws, fins, horns, hat:'sailor'|'helmet'|'crown'|'chef'|'cap', hatC, antenna, tail:'flame'|'fish'|'curl', shards, feet, arms,
//   eyes:'dot'|'big'|'sleepy'|'shades'|'one'|'wide', mouth:'smile'|'o'|'flat'|'fang'|'beak'|'grin'|'w', blush, nose, whisk, glow, scarf, apron, glasses, float, beard }
// o: { mood:'happy'|'angry'|'hurt'|'calm'|'sad', t, flash, alpha, talk, squash }
export function critter(c, x, y, size, sp, o = {}) {
  const t = o.t || 0, s = size / 100;
  c.save(); c.translate(x, y); c.scale(s, s); if (o.alpha != null) c.globalAlpha *= o.alpha;
  const W = sp.w || 70, H = sp.h || 70, bob = sp.float ? Math.sin(t * 3) * 5 - 14 : 0;
  const sq = o.squash || (Math.sin(t * 2.2) * 0.025);
  // ground shadow
  c.fillStyle = 'rgba(0,0,0,.28)'; ell(c, 0, 0, W * 0.48 * (sp.float ? 0.8 : 1), 7); c.fill();
  c.translate(0, bob); c.scale(1 + sq, 1 - sq);
  if (sp.glow) { const g = c.createRadialGradient(0, -H * 0.5, 4, 0, -H * 0.5, W * 1.1); g.addColorStop(0, sp.glow + '88'); g.addColorStop(1, sp.glow + '00'); c.fillStyle = g; ell(c, 0, -H * 0.5, W * 1.1, W * 1.1); c.fill(); }
  const B = sp.body, dk = shade(B, 0.62), lt = shade(B, 1.25);
  // wings behind
  if (sp.wings) { const wc = sp.wingC || lt, fl = Math.sin(t * (sp.wings === 'bat' ? 14 : 9)) * 0.35;
    for (const k of [-1, 1]) { c.save(); c.translate(k * W * 0.32, -H * 0.62); c.rotate(k * (0.35 + fl)); c.fillStyle = wc; c.strokeStyle = shade(wc, 0.6); c.lineWidth = 3;
      c.beginPath(); if (sp.wings === 'bat') { c.moveTo(0, 0); c.lineTo(k * 46, -22); c.lineTo(k * 40, 0); c.lineTo(k * 30, -6); c.lineTo(k * 24, 10); c.lineTo(k * 12, 4); c.closePath(); }
      else { c.ellipse(k * 26, -12, 28, 20, k * 0.4, 0, TAU); } c.fill(); c.stroke();
      if (sp.wings === 'moth') { c.fillStyle = 'rgba(255,255,255,.35)'; ell(c, k * 28, -14, 8, 6); c.fill(); c.fillStyle = shade(wc, 0.7); ell(c, k * 18, 8, 14, 11); c.fill(); }
      c.restore(); } }
  if (sp.tail === 'flame') { const f = Math.sin(t * 10) * 4; c.fillStyle = '#ff8a1f'; c.beginPath(); c.moveTo(W * 0.3, -12); c.quadraticCurveTo(W * 0.62, -30 + f, W * 0.55, -52 + f); c.quadraticCurveTo(W * 0.45, -26, W * 0.2, -22); c.fill(); c.fillStyle = '#ffd23f'; ell(c, W * 0.52, -40 + f, 5, 8); c.fill(); }
  if (sp.tail === 'fish') { c.fillStyle = dk; c.beginPath(); c.moveTo(W * 0.4, -H * 0.45); c.lineTo(W * 0.72, -H * 0.7 + Math.sin(t * 6) * 5); c.lineTo(W * 0.72, -H * 0.2 + Math.sin(t * 6) * 5); c.closePath(); c.fill(); }
  if (sp.tail === 'curl') { c.strokeStyle = dk; c.lineWidth = 7; c.lineCap = 'round'; c.beginPath(); c.arc(W * 0.48, -20, 10, Math.PI, TAU * 0.9); c.stroke(); }
  if (sp.spikes) { c.fillStyle = sp.spikes; const n = 9; for (let i = 0; i < n; i++) { const a = Math.PI + (i / (n - 1)) * Math.PI, r0 = W * 0.42, r1 = W * 0.42 + 18 + (i % 2) * 6;
      const cx = Math.cos(a), cy = Math.sin(a); c.beginPath(); c.moveTo(cx * r0 - cy * 8, -H * 0.5 + cy * r0 * (H / W) + cx * 8); c.lineTo(cx * r1, -H * 0.5 + cy * r1 * (H / W)); c.lineTo(cx * r0 + cy * 8, -H * 0.5 + cy * r0 * (H / W) - cx * 8); c.fill(); } }
  if (sp.claws) { const cl = sp.claws, sn = Math.sin(t * 5) * 0.25; for (const k of [-1, 1]) { c.save(); c.translate(k * (W * 0.55 + 8), -H * 0.45); c.rotate(k * sn);
      c.fillStyle = shade(cl, 0.7); rr(c, -6, 0, 12, 22, 5); c.fill(); c.fillStyle = cl; ell(c, 0, -6, 15, 13); c.fill(); c.fillStyle = shade(cl, 0.55); c.beginPath(); c.moveTo(-2, -16); c.lineTo(k * 4, -2); c.lineTo(14 * k, -18); c.closePath(); c.fill(); c.restore(); } }
  // feet
  if (sp.feet !== false && !sp.float) { c.fillStyle = sp.feet || dk; const st = Math.sin(t * 8) * (o.walk ? 4 : 0); rr(c, -W * 0.3 - 7, -9 + st, 16, 10, 5); c.fill(); rr(c, W * 0.3 - 9, -9 - st, 16, 10, 5); c.fill(); }
  // body
  const g = c.createLinearGradient(0, -H, 0, 0); g.addColorStop(0, lt); g.addColorStop(1, B); c.fillStyle = g; c.strokeStyle = dk; c.lineWidth = 4;
  if (sp.shape === 'tall') { rr(c, -W / 2, -H, W, H - 4, W * 0.32); }
  else if (sp.shape === 'pear') { c.beginPath(); c.moveTo(-W * 0.3, -H); c.quadraticCurveTo(-W * 0.62, -4, 0, -4); c.quadraticCurveTo(W * 0.62, -4, W * 0.3, -H); c.quadraticCurveTo(0, -H * 1.12, -W * 0.3, -H); }
  else if (sp.shape === 'round') { ell(c, 0, -H / 2 - 2, W / 2, H / 2); }
  else if (sp.shape === 'rock') { c.beginPath(); c.moveTo(-W * 0.5, -6); c.lineTo(-W * 0.44, -H * 0.7); c.lineTo(-W * 0.1, -H); c.lineTo(W * 0.32, -H * 0.9); c.lineTo(W * 0.5, -H * 0.45); c.lineTo(W * 0.42, -4); c.closePath(); }
  else { ell(c, 0, -H * 0.46, W / 2, H * 0.46); }
  c.fill(); c.stroke();
  if (sp.belly) { c.fillStyle = sp.belly; ell(c, 0, -H * 0.32, W * 0.3, H * 0.24); c.fill(); }
  if (sp.shards) { for (const [sx, h2, a] of [[-W * 0.25, 26, -0.3], [W * 0.05, 34, 0.05], [W * 0.3, 22, 0.4]]) { c.save(); c.translate(sx, -H * 0.86); c.rotate(a); const gg = c.createLinearGradient(0, -h2, 0, 0); gg.addColorStop(0, '#ffffff'); gg.addColorStop(1, sp.shards); c.fillStyle = gg; c.beginPath(); c.moveTo(-7, 2); c.lineTo(0, -h2); c.lineTo(7, 2); c.closePath(); c.fill(); c.restore(); } }
  // highlight
  c.fillStyle = 'rgba(255,255,255,.18)'; ell(c, -W * 0.16, -H * 0.78, W * 0.16, H * 0.09); c.fill();
  if (sp.apron) { c.fillStyle = sp.apron; rr(c, -W * 0.26, -H * 0.42, W * 0.52, H * 0.36, 8); c.fill(); c.fillStyle = 'rgba(255,255,255,.3)'; rr(c, -W * 0.12, -H * 0.3, W * 0.24, 8, 3); c.fill(); }
  if (sp.arms) { c.fillStyle = dk; const wv = o.talk ? Math.sin(t * 9) * 6 : 0; ell(c, -W * 0.5, -H * 0.38 + wv, 8, 11); c.fill(); ell(c, W * 0.5, -H * 0.38, 8, 11); c.fill(); }
  if (sp.fins) { c.fillStyle = sp.fins; for (const k of [-1, 1]) { c.beginPath(); c.moveTo(k * W * 0.44, -H * 0.5); c.lineTo(k * (W * 0.7), -H * 0.38 + Math.sin(t * 6 + k) * 5); c.lineTo(k * W * 0.44, -H * 0.28); c.fill(); } c.beginPath(); c.moveTo(-12, -H * 0.9); c.lineTo(0, -H * 1.18); c.lineTo(14, -H * 0.9); c.fill(); }
  // ears
  if (sp.ears) { const ec = sp.earC || B; c.fillStyle = ec; c.strokeStyle = dk; c.lineWidth = 3;
    for (const k of [-1, 1]) { c.beginPath();
      if (sp.ears === 'round') ell(c, k * W * 0.3, -H * 0.88, 11, 11);
      else if (sp.ears === 'long') { c.save(); c.translate(k * W * 0.2, -H * 0.86); c.rotate(k * (0.25 + Math.sin(t * 2) * 0.05)); ell(c, 0, -22, 9, 26); c.restore(); }
      else { c.moveTo(k * W * 0.12, -H * 0.9); c.lineTo(k * W * 0.34, -H * 1.18); c.lineTo(k * W * 0.42, -H * 0.78); c.closePath(); }
      c.fill(); c.stroke(); } }
  if (sp.horns) { c.fillStyle = sp.horns; for (const k of [-1, 1]) { c.beginPath(); c.moveTo(k * W * 0.14, -H * 0.92); c.quadraticCurveTo(k * W * 0.4, -H * 1.12, k * W * 0.44, -H * 1.32); c.quadraticCurveTo(k * W * 0.26, -H * 1.04, k * W * 0.3, -H * 0.86); c.fill(); } }
  if (sp.antenna) { c.strokeStyle = shade(sp.antenna, 0.6); c.lineWidth = 3; c.fillStyle = sp.antenna; for (const k of [-1, 1]) { const sw = Math.sin(t * 3 + k) * 4; c.beginPath(); c.moveTo(k * 8, -H * 0.95); c.quadraticCurveTo(k * 14, -H * 1.2, k * 22 + sw, -H * 1.28); c.stroke(); ell(c, k * 22 + sw, -H * 1.28, 5, 5); c.fill(); } }
  if (sp.cap) { const cc = sp.cap; const cg = c.createLinearGradient(0, -H * 1.25, 0, -H * 0.7); cg.addColorStop(0, shade(cc, 1.3)); cg.addColorStop(1, cc); c.fillStyle = cg; c.strokeStyle = shade(cc, 0.6); c.lineWidth = 4;
    c.beginPath(); c.moveTo(-W * 0.7, -H * 0.72); c.quadraticCurveTo(-W * 0.6, -H * 1.3, 0, -H * 1.32); c.quadraticCurveTo(W * 0.6, -H * 1.3, W * 0.7, -H * 0.72); c.quadraticCurveTo(0, -H * 0.84, -W * 0.7, -H * 0.72); c.fill(); c.stroke();
    if (sp.spots !== false) { c.fillStyle = sp.spots || 'rgba(255,255,255,.85)'; ell(c, -W * 0.3, -H * 1.04, 8, 6); c.fill(); ell(c, W * 0.18, -H * 1.16, 10, 7); c.fill(); ell(c, W * 0.42, -H * 0.88, 6, 5); c.fill(); } }
  // face
  face(c, 0, -H * (sp.eyeY || 0.58), W, sp, o, t);
  if (sp.hat) hat(c, 0, -H * (sp.cap ? 1.28 : 0.96), W, sp, t);
  if (sp.scarf) { c.fillStyle = sp.scarf; rr(c, -W * 0.42, -H * 0.36, W * 0.84, 12, 6); c.fill(); rr(c, W * 0.1, -H * 0.36, 12, 28, 5); c.fill(); }
  if (sp.beard) { c.fillStyle = sp.beard; c.beginPath(); c.moveTo(-W * 0.22, -H * 0.4); c.quadraticCurveTo(0, -H * 0.02, W * 0.22, -H * 0.4); c.closePath(); c.fill(); }
  if (o.flash) { c.globalCompositeOperation = 'source-atop'; c.fillStyle = `rgba(255,255,255,${o.flash})`; c.fillRect(-W, -H * 1.5, W * 2, H * 1.6); }
  c.restore();
}
function face(c, x, y, W, sp, o, t) {
  const mood = o.mood || '', blink = (Math.sin(t * 1.3 + (sp.w || 1)) > 0.985), ex = W * (sp.eyeGap || 0.17);
  c.save(); c.translate(x, y);
  if (sp.glasses) { c.strokeStyle = '#2a2240'; c.lineWidth = 3; ell(c, -ex, 0, 11, 10); c.stroke(); ell(c, ex, 0, 11, 10); c.stroke(); c.beginPath(); c.moveTo(-ex + 11, 0); c.lineTo(ex - 11, 0); c.stroke(); }
  const eye = (k) => { const cx = k * ex;
    if (mood === 'hurt') { c.strokeStyle = '#1a1226'; c.lineWidth = 4; c.beginPath(); c.moveTo(cx - 6, -6); c.lineTo(cx + 6, 6); c.moveTo(cx + 6, -6); c.lineTo(cx - 6, 6); c.stroke(); return; }
    if (mood === 'happy' || sp.eyes === 'sleepy' && mood !== 'angry') { c.strokeStyle = '#1a1226'; c.lineWidth = 4; c.lineCap = 'round'; c.beginPath(); if (mood === 'happy') c.arc(cx, 3, 7, Math.PI * 1.1, Math.PI * 1.9); else { c.moveTo(cx - 7, 1); c.lineTo(cx + 7, 1); } c.stroke(); return; }
    if (blink) { c.fillStyle = '#1a1226'; rr(c, cx - 7, -1, 14, 3, 1); c.fill(); return; }
    if (sp.eyes === 'shades') { c.fillStyle = '#16121f'; rr(c, cx - 11, -7, 22, 13, 4); c.fill(); c.fillStyle = 'rgba(255,255,255,.4)'; rr(c, cx - 8, -5, 7, 3, 1); c.fill(); return; }
    const big = sp.eyes === 'big' || sp.eyes === 'wide', r = big ? 9 : 6;
    c.fillStyle = big ? '#fff' : '#1a1226'; ell(c, cx, 0, r, r * (sp.eyes === 'wide' ? 1.25 : 1.1)); c.fill();
    if (big) { c.fillStyle = sp.iris || '#1a1226'; ell(c, cx + (o.look || 0) * 2, 1, r * 0.6, r * 0.7); c.fill(); }
    c.fillStyle = '#fff'; ell(c, cx - r * 0.3 + (o.look || 0) * 2, -r * 0.35, r * 0.3, r * 0.3); c.fill(); };
  if (sp.eyes === 'one') { const r = 13; c.fillStyle = '#fff'; ell(c, 0, 0, r, r); c.fill(); c.fillStyle = sp.iris || '#1a1226'; ell(c, 0, 1, 7, 8); c.fill(); c.fillStyle = '#fff'; ell(c, -3, -3, 3, 3); c.fill(); }
  else { eye(-1); eye(1); }
  if (mood === 'angry') { c.strokeStyle = '#1a1226'; c.lineWidth = 4; c.beginPath(); c.moveTo(-ex - 9, -14); c.lineTo(-ex + 7, -8); c.moveTo(ex + 9, -14); c.lineTo(ex - 7, -8); c.stroke(); }
  if (mood === 'sad') { c.strokeStyle = '#1a1226'; c.lineWidth = 3; c.beginPath(); c.moveTo(-ex - 7, -9); c.lineTo(-ex + 7, -14); c.moveTo(ex + 7, -9); c.lineTo(ex - 7, -14); c.stroke(); }
  if (sp.blush || mood === 'happy') { c.fillStyle = (sp.blush || '#ff7aa8') + 'aa'; ell(c, -ex - 9, 11, 7, 4); c.fill(); ell(c, ex + 9, 11, 7, 4); c.fill(); }
  if (sp.nose === 'mole') { c.fillStyle = '#ff9fb8'; ell(c, 0, 9, 9, 7); c.fill(); c.fillStyle = 'rgba(255,255,255,.6)'; ell(c, -3, 6, 3, 2); c.fill(); }
  if (sp.whisk) { c.strokeStyle = 'rgba(30,20,40,.6)'; c.lineWidth = 2; for (const k of [-1, 1]) for (const d of [-3, 3]) { c.beginPath(); c.moveTo(k * 12, 12 + d); c.lineTo(k * 30, 9 + d * 2); c.stroke(); } }
  const my = sp.nose === 'mole' ? 20 : 14, m = o.talk && Math.sin(t * 16) > 0 ? 'o' : (mood === 'angry' ? 'flat' : mood === 'sad' || mood === 'hurt' ? 'frown' : sp.mouth || 'smile');
  c.strokeStyle = '#1a1226'; c.fillStyle = '#5a1f2e'; c.lineWidth = 3.5; c.lineCap = 'round'; c.beginPath();
  if (m === 'beak') { c.fillStyle = '#ffb347'; c.moveTo(-8, my - 6); c.lineTo(8, my - 6); c.lineTo(0, my + 6); c.closePath(); c.fill(); }
  else if (m === 'o') { ell(c, 0, my, 5, 6); c.fill(); }
  else if (m === 'flat') { c.moveTo(-7, my); c.lineTo(7, my); c.stroke(); }
  else if (m === 'frown') { c.arc(0, my + 7, 7, Math.PI * 1.2, Math.PI * 1.8); c.stroke(); }
  else if (m === 'fang') { c.arc(0, my - 3, 8, 0.2, Math.PI - 0.2); c.stroke(); c.fillStyle = '#fff'; c.beginPath(); c.moveTo(-5, my + 3); c.lineTo(-2, my + 9); c.lineTo(0, my + 4); c.fill(); }
  else if (m === 'grin') { c.moveTo(-11, my - 3); c.quadraticCurveTo(0, my + 11, 11, my - 3); c.closePath(); c.fill(); c.stroke(); }
  else if (m === 'w') { c.moveTo(-9, my - 2); c.quadraticCurveTo(-4.5, my + 5, 0, my - 1); c.quadraticCurveTo(4.5, my + 5, 9, my - 2); c.stroke(); }
  else { c.arc(0, my - 4, 7, 0.25, Math.PI - 0.25); c.stroke(); }
  c.restore();
}
function hat(c, x, y, W, sp, t) {
  const hc = sp.hatC || '#2b3a8f'; c.save(); c.translate(x, y);
  if (sp.hat === 'sailor') { c.fillStyle = '#f4f1ea'; rr(c, -W * 0.34, -14, W * 0.68, 16, 6); c.fill(); c.fillStyle = hc; rr(c, -W * 0.38, -2, W * 0.76, 7, 3); c.fill(); c.fillStyle = '#ffd23f'; ell(c, 0, -7, 5, 5); c.fill(); }
  else if (sp.hat === 'helmet') { c.fillStyle = hc; c.beginPath(); c.arc(0, 6, W * 0.4, Math.PI, 0); c.fill(); c.fillStyle = shade(hc, 1.3); rr(c, -W * 0.44, 2, W * 0.88, 8, 4); c.fill(); c.fillStyle = '#ff4f6a'; rr(c, -4, -W * 0.4 - 8, 8, 14, 3); c.fill(); }
  else if (sp.hat === 'crown') { c.fillStyle = '#ffd23f'; c.beginPath(); c.moveTo(-20, 4); c.lineTo(-20, -12); c.lineTo(-10, -3); c.lineTo(0, -16); c.lineTo(10, -3); c.lineTo(20, -12); c.lineTo(20, 4); c.closePath(); c.fill(); }
  else if (sp.hat === 'chef') { c.fillStyle = '#fff'; rr(c, -16, -10, 32, 14, 4); c.fill(); ell(c, -10, -16, 12, 10); c.fill(); ell(c, 10, -16, 12, 10); c.fill(); ell(c, 0, -22, 12, 10); c.fill(); }
  else if (sp.hat === 'cap') { c.fillStyle = hc; c.beginPath(); c.arc(0, 4, 22, Math.PI, 0); c.fill(); rr(c, 0, 0, 34, 6, 3); c.fill(); }
  else if (sp.hat === 'lamp') { c.fillStyle = '#5a4630'; rr(c, -14, -6, 28, 8, 3); c.fill(); c.fillStyle = '#ffd27a'; ell(c, 0, -14, 8, 10 + Math.sin(t * 8)); c.fill(); }
  c.restore();
}

// ---------- the lantern-carrier (player) ----------
export function hero(c, x, y, size, dir, t, walking, lanternOn = true) {
  const s = size / 100; c.save(); c.translate(x, y); c.scale(s, s);
  const step = walking ? Math.sin(t * 12) : 0, bob = walking ? Math.abs(Math.sin(t * 12)) * 4 : Math.sin(t * 2) * 1.5;
  c.fillStyle = 'rgba(0,0,0,.3)'; ell(c, 0, 0, 26, 7); c.fill();
  const side = dir === 'left' ? -1 : dir === 'right' ? 1 : 0;
  // boots
  c.fillStyle = '#3a2a22'; rr(c, -16, -12 + step * 3, 13, 12, 5); c.fill(); rr(c, 3, -12 - step * 3, 13, 12, 5); c.fill();
  c.translate(0, -bob);
  // lantern behind when facing up
  const lx = dir === 'up' ? 18 : side ? side * 30 : 28, ly = -40 + step * 2;
  const drawLantern = () => { c.strokeStyle = '#6b5434'; c.lineWidth = 3; c.beginPath(); c.moveTo(lx, ly - 18); c.lineTo(lx, ly - 26); c.stroke();
    c.fillStyle = '#4a3a28'; rr(c, lx - 10, ly - 18, 20, 5, 2); c.fill(); rr(c, lx - 10, ly + 6, 20, 5, 2); c.fill();
    const fl = lanternOn ? 0.85 + Math.sin(t * 13) * 0.08 + Math.sin(t * 7.3) * 0.07 : 0.15; c.fillStyle = `rgba(255,${190 + fl * 40 | 0},90,${0.55 + fl * 0.35})`; rr(c, lx - 8, ly - 13, 16, 19, 4); c.fill();
    if (lanternOn) { c.fillStyle = '#fff4c2'; ell(c, lx, ly - 2, 3.5, 6 * fl); c.fill(); } c.strokeStyle = '#4a3a28'; c.lineWidth = 2; c.strokeRect(lx - 8, ly - 13, 16, 19); };
  if (dir === 'up') drawLantern();
  // cloak
  const cg = c.createLinearGradient(0, -78, 0, -8); cg.addColorStop(0, '#2fb3a5'); cg.addColorStop(1, '#1b6f78');
  c.fillStyle = cg; c.strokeStyle = '#124650'; c.lineWidth = 4;
  c.beginPath(); c.moveTo(-14, -70); c.quadraticCurveTo(-30, -30, -26, -10); c.lineTo(26, -10); c.quadraticCurveTo(30, -30, 14, -70); c.closePath(); c.fill(); c.stroke();
  c.fillStyle = '#ffd23f'; rr(c, -20, -16, 40, 5, 2); c.fill(); // hem stitch
  // head / hood
  c.fillStyle = cg; c.beginPath(); c.arc(0, -72, 26, 0, TAU); c.fill(); c.stroke();
  c.fillStyle = '#2fb3a5'; c.beginPath(); c.moveTo(-8, -96); c.quadraticCurveTo(4, -112, 16 + Math.sin(t * 3) * 2, -104); c.quadraticCurveTo(8, -98, 8, -92); c.fill(); // hood tip
  if (dir !== 'up') { // face
    c.fillStyle = '#ffe1c4'; ell(c, side * 7, -69, 18, 16); c.fill();
    c.fillStyle = '#1a1226'; const bl = Math.sin(t * 1.7) > 0.97;
    if (bl) { rr(c, side * 7 - 11, -71, 7, 2, 1); c.fill(); rr(c, side * 7 + 4, -71, 7, 2, 1); c.fill(); }
    else { ell(c, side * 9 - 7, -70, 3.2, 4.2); c.fill(); ell(c, side * 9 + 7, -70, 3.2, 4.2); c.fill(); c.fillStyle = '#fff'; ell(c, side * 9 - 8, -72, 1.2, 1.2); c.fill(); ell(c, side * 9 + 6, -72, 1.2, 1.2); c.fill(); }
    c.fillStyle = '#ff9fb0aa'; ell(c, side * 7 - 12, -63, 4, 2.5); c.fill(); ell(c, side * 7 + 12, -63, 4, 2.5); c.fill();
    c.strokeStyle = '#7a3a3a'; c.lineWidth = 2; c.beginPath(); c.arc(side * 8, -64, 3, 0.3, Math.PI - 0.3); c.stroke();
    c.fillStyle = '#5a3b2a'; c.beginPath(); c.moveTo(side * 7 - 17, -74); c.quadraticCurveTo(side * 7, -90, side * 7 + 17, -74); c.quadraticCurveTo(side * 7 + 6, -80, side * 7 - 17, -74); c.fill(); // fringe
  }
  if (dir !== 'up') drawLantern();
  c.restore();
}

// ---------- flame soul ----------
export function soul(c, x, y, t, hurt) {
  c.save(); c.translate(x, y);
  const g = c.createRadialGradient(0, 0, 1, 0, 0, 16); g.addColorStop(0, 'rgba(255,200,90,.6)'); g.addColorStop(1, 'rgba(255,120,30,0)'); c.fillStyle = g; ell(c, 0, 0, 16, 16); c.fill();
  if (hurt && Math.sin(t * 40) > 0) c.globalAlpha = 0.35;
  const f = Math.sin(t * 14) * 1.5;
  c.fillStyle = '#ff6a1a'; c.beginPath(); c.moveTo(0, -10 - f); c.quadraticCurveTo(8, -3, 7, 3); c.quadraticCurveTo(6, 8, 0, 8); c.quadraticCurveTo(-6, 8, -7, 3); c.quadraticCurveTo(-8, -3, 0, -10 - f); c.fill();
  c.fillStyle = '#ffd23f'; c.beginPath(); c.moveTo(0, -4 - f * 0.6); c.quadraticCurveTo(4, 0, 3.5, 3.5); c.quadraticCurveTo(0, 6.5, -3.5, 3.5); c.quadraticCurveTo(-4, 0, 0, -4 - f * 0.6); c.fill();
  c.fillStyle = '#fff8dc'; ell(c, 0, 3, 1.6, 2.2); c.fill();
  c.restore();
}

// ---------- icons for battle buttons ----------
export function icon(c, k, x, y, s, col) {
  c.save(); c.translate(x, y); c.scale(s / 20, s / 20); c.fillStyle = col; c.strokeStyle = col; c.lineWidth = 2.6; c.lineCap = 'round'; c.lineJoin = 'round';
  if (k === 'fight') { c.beginPath(); c.moveTo(-7, 7); c.lineTo(7, -7); c.stroke(); c.beginPath(); c.moveTo(-9, 3); c.lineTo(-3, 9); c.stroke(); c.beginPath(); c.moveTo(5, -9); c.lineTo(9, -9); c.lineTo(9, -5); c.stroke(); }
  else if (k === 'act') { rr(c, -9, -8, 18, 12, 4); c.stroke(); c.beginPath(); c.moveTo(-3, 4); c.lineTo(-6, 9); c.lineTo(2, 4); c.stroke(); c.beginPath(); c.arc(-4, -2, 1, 0, TAU); c.arc(0, -2, 1, 0, TAU); c.arc(4, -2, 1, 0, TAU); c.fill(); }
  else if (k === 'item') { rr(c, -8, -4, 16, 13, 3); c.stroke(); c.beginPath(); c.moveTo(-4, -4); c.quadraticCurveTo(0, -11, 4, -4); c.stroke(); c.beginPath(); c.moveTo(-8, 1); c.lineTo(8, 1); c.stroke(); }
  else if (k === 'mercy') { c.beginPath(); c.moveTo(0, 8); c.bezierCurveTo(-12, -1, -7, -10, 0, -4); c.bezierCurveTo(7, -10, 12, -1, 0, 8); c.fill(); }
  c.restore();
}

// ---------- tiles (static layer) ----------
// pal: { floor, floor2, wall, wallTop, grass, water, accent, deco }
export function drawTile(c, ch, x, y, ts, pal, tx, ty, nb) {
  const r = hash(tx, ty), r2 = hash(ty, tx, 7);
  const floorAt = (col) => { c.fillStyle = (tx + ty) % 2 ? pal.floor : pal.floor2; c.fillRect(x, y, ts, ts);
    c.fillStyle = 'rgba(0,0,0,.10)'; if (r > 0.5) c.fillRect(x + r * ts * 0.7, y + r2 * ts * 0.7, ts * 0.12, ts * 0.08);
    c.fillStyle = 'rgba(255,255,255,.05)'; if (r2 > 0.6) c.fillRect(x + r2 * ts * 0.6, y + r * ts * 0.5, ts * 0.18, ts * 0.06); if (col) { c.fillStyle = col; c.fillRect(x, y, ts, ts); } };
  if (ch === '#' || ch === ' ') {
    if (ch === ' ' || nb.solidBelow && nb.solidAbove) { c.fillStyle = pal.void; c.fillRect(x, y, ts, ts); if (ch === '#') { c.fillStyle = shade(pal.wallTop, 0.55); if (!nb.solidAbove) c.fillRect(x, y, ts, ts * 0.2); } return; }
    // wall front face (when floor below) or top
    const top = shade(pal.wallTop, 0.9 + r * 0.2);
    c.fillStyle = pal.void; c.fillRect(x, y, ts, ts);
    if (!nb.solidBelow) { // visible voxel face
      c.fillStyle = shade(pal.wall, 0.62); rr(c, x, y, ts, ts, ts * 0.12); c.fill();
      c.fillStyle = pal.wall; rr(c, x, y, ts, ts * 0.86, ts * 0.12); c.fill();
      c.fillStyle = top; rr(c, x, y, ts, ts * 0.34, ts * 0.12); c.fill();
      c.fillStyle = 'rgba(255,255,255,.14)'; c.fillRect(x + ts * 0.1, y + ts * 0.06, ts * 0.8, ts * 0.06);
      c.fillStyle = 'rgba(0,0,0,.16)'; c.fillRect(x + ts * (0.2 + r * 0.4), y + ts * 0.5, ts * 0.22, ts * 0.08); c.fillRect(x + ts * (0.1 + r2 * 0.5), y + ts * 0.66, ts * 0.3, ts * 0.06);
    } else { c.fillStyle = shade(pal.wallTop, 0.5 + r * 0.08); c.fillRect(x, y, ts, ts); c.fillStyle = 'rgba(255,255,255,.06)'; c.fillRect(x + r * ts * 0.6, y + r2 * ts * 0.6, ts * 0.22, ts * 0.12); if (!nb.solidAbove) { c.fillStyle = shade(pal.wallTop, 0.8); c.fillRect(x, y, ts, ts * 0.14); } }
    return;
  }
  if (ch === '~' || ch === 'L') { c.fillStyle = ch === '~' ? pal.water : '#c2410c'; c.fillRect(x, y, ts, ts); if (!nb.liqAbove) { c.fillStyle = 'rgba(0,0,0,.25)'; c.fillRect(x, y, ts, ts * 0.16); } return; }
  floorAt();
  if (ch === ',') { c.fillStyle = shade(pal.grass, 0.8); c.fillRect(x, y, ts, ts); c.fillStyle = 'rgba(0,0,0,.12)'; c.fillRect(x, y + ts * 0.8, ts, ts * 0.2); }
  else if (ch === '=') { c.fillStyle = '#8a5a34'; c.fillRect(x, y, ts, ts); c.fillStyle = '#a8703f'; for (let i = 0; i < 3; i++) c.fillRect(x + 1, y + i * ts / 3 + 1, ts - 2, ts / 3 - 3); c.fillStyle = '#5a3a20'; c.fillRect(x + ts * 0.15, y, 2, ts); c.fillRect(x + ts * 0.82, y, 2, ts); }
  else if (ch === 'f') { const cols = [pal.accent, '#ff7aa8', '#fff3a8']; for (let i = 0; i < 3; i++) { const fx = x + ts * (0.2 + hash(tx, ty, i) * 0.6), fy = y + ts * (0.2 + hash(ty, tx, i + 3) * 0.6); c.fillStyle = '#2f6b33'; c.fillRect(fx - 1, fy, 2, ts * 0.12); c.fillStyle = cols[i]; c.beginPath(); c.arc(fx, fy, ts * 0.07, 0, TAU); c.fill(); } }
  else if (ch === '*') { c.fillStyle = 'rgba(255,236,170,.22)'; c.fillRect(x, y, ts, ts); }
  else if (ch === 'p') { c.fillStyle = 'rgba(255,240,210,.07)'; c.fillRect(x, y, ts, ts); c.fillStyle = 'rgba(255,240,210,.10)'; const q = ts / 2; for (let i = 0; i < 4; i++) { const sx = x + (i % 2) * q + 2 + hash(tx, ty, i) * 3, sy = y + (i >> 1) * q + 2 + hash(ty, tx, i) * 3; rr(c, sx, sy, q - 6, q - 6, q * 0.3); c.fill(); } }
  else if (ch === 'o') { c.fillStyle = 'rgba(0,0,0,.25)'; c.beginPath(); c.ellipse(x + ts / 2, y + ts * 0.85, ts * 0.42, ts * 0.14, 0, 0, TAU); c.fill(); const rc = pal.rock || '#8a8197'; c.fillStyle = shade(rc, 0.65); rr(c, x + ts * 0.1, y + ts * 0.2, ts * 0.8, ts * 0.68, ts * 0.25); c.fill(); c.fillStyle = rc; rr(c, x + ts * 0.1, y + ts * 0.14, ts * 0.8, ts * 0.58, ts * 0.25); c.fill(); c.fillStyle = 'rgba(255,255,255,.22)'; rr(c, x + ts * 0.22, y + ts * 0.2, ts * 0.36, ts * 0.12, ts * 0.06); c.fill(); }
  else if (ch === 'T') tree(c, x, y, ts, pal, r);
  else if (ch === 'c') { c.fillStyle = 'rgba(0,0,0,.25)'; c.beginPath(); c.ellipse(x + ts / 2, y + ts * 0.88, ts * 0.38, ts * 0.12, 0, 0, TAU); c.fill();
    for (const [dx, h, a] of [[-0.18, 0.55, -0.3], [0.05, 0.75, 0.05], [0.22, 0.45, 0.35]]) { c.save(); c.translate(x + ts * (0.5 + dx), y + ts * 0.88); c.rotate(a); const g = c.createLinearGradient(0, -ts * h, 0, 0); g.addColorStop(0, '#fff'); g.addColorStop(1, pal.crystal || '#7cf3ff'); c.fillStyle = g; c.beginPath(); c.moveTo(-ts * 0.1, 0); c.lineTo(0, -ts * h); c.lineTo(ts * 0.1, 0); c.closePath(); c.fill(); c.restore(); } }
}
function tree(c, x, y, ts, pal, r) {
  const k = pal.tree || 'pine';
  c.fillStyle = 'rgba(0,0,0,.28)'; c.beginPath(); c.ellipse(x + ts / 2, y + ts * 0.88, ts * 0.42, ts * 0.13, 0, 0, TAU); c.fill();
  if (k === 'mush') { c.fillStyle = '#e9dcc8'; rr(c, x + ts * 0.38, y + ts * 0.4, ts * 0.24, ts * 0.5, ts * 0.08); c.fill(); const cc = r > 0.5 ? '#ff6fb0' : '#a46bff';
    c.fillStyle = shade(cc, 0.7); c.beginPath(); c.ellipse(x + ts / 2, y + ts * 0.44, ts * 0.48, ts * 0.2, 0, 0, TAU); c.fill(); c.fillStyle = cc; c.beginPath(); c.ellipse(x + ts / 2, y + ts * 0.36, ts * 0.46, ts * 0.3, 0, Math.PI, 0); c.fill();
    c.fillStyle = 'rgba(255,255,255,.75)'; c.beginPath(); c.arc(x + ts * 0.36, y + ts * 0.26, ts * 0.06, 0, TAU); c.arc(x + ts * 0.62, y + ts * 0.2, ts * 0.05, 0, TAU); c.fill(); return; }
  if (k === 'reed') { c.strokeStyle = '#4f7a3a'; c.lineWidth = Math.max(2, ts * 0.07); for (let i = 0; i < 4; i++) { const bx = x + ts * (0.2 + i * 0.2); c.beginPath(); c.moveTo(bx, y + ts * 0.9); c.quadraticCurveTo(bx + ts * 0.05, y + ts * 0.4, bx + ts * (i % 2 ? 0.1 : -0.06), y + ts * 0.08); c.stroke(); c.fillStyle = '#6b4a2a'; rr(c, bx - ts * 0.04, y + ts * 0.18, ts * 0.08, ts * 0.22, ts * 0.04); c.fill(); } return; }
  if (k === 'spire') { c.fillStyle = '#3a2a2a'; c.beginPath(); c.moveTo(x + ts * 0.15, y + ts * 0.9); c.lineTo(x + ts * 0.5, y - ts * 0.1); c.lineTo(x + ts * 0.85, y + ts * 0.9); c.closePath(); c.fill(); c.fillStyle = '#ff7a1a'; c.fillRect(x + ts * 0.44, y + ts * 0.35, ts * 0.12, ts * 0.12); c.fillStyle = '#5a3a3a'; c.beginPath(); c.moveTo(x + ts * 0.5, y - ts * 0.1); c.lineTo(x + ts * 0.85, y + ts * 0.9); c.lineTo(x + ts * 0.6, y + ts * 0.9); c.closePath(); c.fill(); return; }
  c.fillStyle = '#5a3a24'; c.fillRect(x + ts * 0.42, y + ts * 0.55, ts * 0.16, ts * 0.35);
  const lc = pal.leaf || '#3f8f4a';
  for (let i = 0; i < 3; i++) { const w = ts * (0.86 - i * 0.2), yy = y + ts * (0.62 - i * 0.24); c.fillStyle = shade(lc, 0.7 + i * 0.15); c.beginPath(); c.moveTo(x + ts / 2 - w / 2, yy); c.lineTo(x + ts / 2, yy - ts * 0.36); c.lineTo(x + ts / 2 + w / 2, yy); c.closePath(); c.fill(); }
}

// ---------- object sprites in the overworld ----------
export function savePoint(c, x, y, ts, t) {
  c.save(); c.translate(x, y);
  const g = c.createRadialGradient(0, -ts * 0.4, 2, 0, -ts * 0.4, ts * 0.9); g.addColorStop(0, 'rgba(255,200,90,.55)'); g.addColorStop(1, 'rgba(255,140,40,0)'); c.fillStyle = g; c.beginPath(); c.arc(0, -ts * 0.4, ts * 0.9, 0, TAU); c.fill();
  c.fillStyle = 'rgba(0,0,0,.3)'; c.beginPath(); c.ellipse(0, 0, ts * 0.3, ts * 0.1, 0, 0, TAU); c.fill();
  c.fillStyle = '#4a3a2a'; rr(c, -ts * 0.07, -ts * 0.7, ts * 0.14, ts * 0.7, 3); c.fill(); rr(c, -ts * 0.2, -ts * 0.08, ts * 0.4, ts * 0.1, 3); c.fill();
  const f = Math.sin(t * 9) * ts * 0.03, s = ts / 20;
  c.translate(0, -ts * 0.82); c.fillStyle = '#ff7a1a'; c.beginPath(); c.moveTo(0, -9 * s - f); c.quadraticCurveTo(7 * s, -2 * s, 6 * s, 3 * s); c.quadraticCurveTo(0, 8 * s, -6 * s, 3 * s); c.quadraticCurveTo(-7 * s, -2 * s, 0, -9 * s - f); c.fill();
  c.fillStyle = '#ffe27a'; c.beginPath(); c.arc(0, 2 * s, 3 * s, 0, TAU); c.fill(); c.restore();
}
export function sign(c, x, y, ts) {
  c.fillStyle = 'rgba(0,0,0,.25)'; c.beginPath(); c.ellipse(x, y, ts * 0.3, ts * 0.09, 0, 0, TAU); c.fill();
  c.fillStyle = '#5a3a20'; c.fillRect(x - ts * 0.05, y - ts * 0.5, ts * 0.1, ts * 0.5);
  c.fillStyle = '#7a4f2c'; rr(c, x - ts * 0.38, y - ts * 0.82, ts * 0.76, ts * 0.42, 4); c.fill(); c.fillStyle = '#a8703f'; rr(c, x - ts * 0.34, y - ts * 0.8, ts * 0.68, ts * 0.32, 3); c.fill();
  c.fillStyle = '#5a3a20'; for (let i = 0; i < 3; i++) c.fillRect(x - ts * 0.24, y - ts * (0.74 - i * 0.08), ts * (0.48 - i * 0.1), 2);
}
export function chest(c, x, y, ts, open, t) {
  c.fillStyle = 'rgba(0,0,0,.28)'; c.beginPath(); c.ellipse(x, y, ts * 0.36, ts * 0.1, 0, 0, TAU); c.fill();
  c.fillStyle = '#7a4a24'; rr(c, x - ts * 0.34, y - ts * 0.5, ts * 0.68, ts * 0.48, 4); c.fill();
  c.fillStyle = '#ffd23f'; c.fillRect(x - ts * 0.34, y - ts * 0.32, ts * 0.68, 3);
  if (open) { c.fillStyle = '#3a2210'; rr(c, x - ts * 0.3, y - ts * 0.62, ts * 0.6, ts * 0.14, 3); c.fill(); }
  else { c.fillStyle = '#9a6030'; rr(c, x - ts * 0.36, y - ts * 0.66, ts * 0.72, ts * 0.22, 5); c.fill(); c.fillStyle = '#ffd23f'; rr(c, x - ts * 0.05, y - ts * 0.42 + Math.sin(t * 4), ts * 0.1, ts * 0.12, 2); c.fill(); }
}
export function glow(c, x, y, r, col, a = 1) { const g = c.createRadialGradient(x, y, 1, x, y, r); g.addColorStop(0, col); g.addColorStop(1, 'rgba(0,0,0,0)'); c.globalAlpha = a; c.fillStyle = g; c.fillRect(x - r, y - r, r * 2, r * 2); c.globalAlpha = 1; }

// ---------- UI helpers ----------
const wrapCache = new Map();
export const FONT = (sz, w = 700) => `${w} ${sz}px ui-monospace,"SF Mono",Menlo,Consolas,monospace`;
export function wrap(c, s, maxW, font) {
  const key = font + '|' + maxW + '|' + s; const hit = wrapCache.get(key); if (hit) return hit;
  c.font = font; const out = []; for (const para of String(s).split('\n')) { let line = '';
    for (const w of para.split(' ')) { const tst = line ? line + ' ' + w : w; if (c.measureText(tst).width > maxW && line) { out.push(line); line = w; } else line = tst; } out.push(line); }
  if (wrapCache.size > 400) wrapCache.clear(); wrapCache.set(key, out); return out;
}
// chunky voxel-edged dialogue panel
export function panel(c, x, y, w, h, border = '#f4ead2', fill = 'rgba(10,8,18,.94)') {
  c.fillStyle = 'rgba(0,0,0,.45)'; rr(c, x + 3, y + 5, w, h, 10); c.fill();
  c.fillStyle = border; rr(c, x, y, w, h, 10); c.fill();
  c.fillStyle = fill; rr(c, x + 4, y + 4, w - 8, h - 8, 7); c.fill();
  const g = c.createLinearGradient(0, y, 0, y + h); g.addColorStop(0, 'rgba(255,255,255,.06)'); g.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g; rr(c, x + 4, y + 4, w - 8, h * 0.4, 7); c.fill();
}
export function txt(c, s, x, y, size, color = '#f4ead2', align = 'left', w = 700) { c.font = FONT(size, w); c.fillStyle = color; c.textAlign = align; c.textBaseline = 'middle'; c.fillText(s, x, y); }
export function hpBar(c, x, y, w, h, v, max, col = '#ffd23f', back = '#7a1f2e') { c.fillStyle = back; rr(c, x, y, w, h, h / 2); c.fill(); c.fillStyle = col; rr(c, x, y, Math.max(h, w * Math.max(0, Math.min(1, v / max))), h, h / 2); c.fill(); c.fillStyle = 'rgba(255,255,255,.25)'; rr(c, x + 2, y + 1, Math.max(0, w * Math.max(0, Math.min(1, v / max)) - 4), h * 0.35, h / 4); c.fill(); }
