// Tile Fuse — slide number blocks, fuse equal pairs, reach 2048 and beyond.
import { game2d, block, rr, text, PAL, pick } from '../vr2d.js?v=1';
const N = 4;
const COL = { 2: '#3d7bff', 4: '#21d4c4', 8: '#3fd65a', 16: '#ffd23f', 32: '#ff7a1a', 64: '#ff4f9a', 128: '#b05cff', 256: '#7c4dff', 512: '#e53935', 1024: '#00acc1', 2048: '#fdd835' };
let grid, score, anim, parts = [], shake = 0, undo = null, undos = 1, streak = 0, best = 0;
const burst = (x, y, c) => { for (let k = 0; k < 14; k++) { const a = Math.random() * 6.28, v = 60 + Math.random() * 160; parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 60, life: 0.7, c }); } };
let lastCells = [];
const empties = () => { const e = []; for (let i = 0; i < N * N; i++) if (!grid[i]) e.push(i); return e; };
const spawn = () => { const e = empties(); if (e.length) { const i = pick(e); grid[i] = Math.random() < 0.9 ? 2 : 4; anim[i] = 0; } };
const pops = []; let undoBtn = null;
function slide(dir) {
  pops.length = 0;
  let moved = false, gained = 0;
  for (let a = 0; a < N; a++) {
    const idx = []; for (let b = 0; b < N; b++) {
      const r = dir === 'up' ? b : dir === 'down' ? N - 1 - b : a, c = dir === 'left' ? b : dir === 'right' ? N - 1 - b : a;
      idx.push(r * N + c);
    }
    const vals = idx.map(i => grid[i]).filter(Boolean), out = [];
    for (let i = 0; i < vals.length; i++) { if (vals[i] === vals[i + 1]) { out.push(vals[i] * 2); gained += vals[i] * 2; i++; } else out.push(vals[i]); }
    idx.forEach((gi, k) => { const v = out[k] || 0; if (grid[gi] !== v) { moved = true; if (v && out[k] !== vals[k]) { anim[gi] = 0; if (v > 2 && vals.filter(x => x === v / 2).length >= 2) pops.push(gi); } } grid[gi] = v; });
  }
  return moved ? gained + 0.0001 : 0;
}
const canMove = () => { if (empties().length) return true; for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) { const v = grid[r * N + c]; if (c < N - 1 && grid[r * N + c + 1] === v) return true; if (r < N - 1 && grid[(r + 1) * N + c] === v) return true; } return false; };
game2d({
  id: 'tilefuse', title: 'Tile Fuse', swipe: true, keys: '[Arrows] / [WASD] slide · [Q] / [E] undo',
  howto: 'Swipe or use the arrow keys. Equal blocks fuse into one. Fill the board and it\u2019s over! Merge 3 moves in a row for a streak bonus. Undo (Q/E or the \u21b6 button) — fuse a new 128+ to earn more.',
  start(G) { grid = Array(N * N).fill(0); anim = Array(N * N).fill(1); score = 0; undo = null; undos = 1; streak = 0; best = 0; spawn(); spawn(); window.__dbg = { grid, undos };
    if (!G._ut) { G._ut = 1; G.onTap((x, y) => { const b = undoBtn; if (b && x > b[0] && x < b[0] + b[2] && y > b[1] && y < b[1] + b[3]) { const ev = new KeyboardEvent('keydown', { code: 'KeyQ' }); dispatchEvent(ev); setTimeout(() => dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyQ' })), 30); } }); } },
  init(G) { G.onPress(k => {
    if (k === 'alt' || k === 'use') { if (undo && undos > 0) { grid = undo.g; score = undo.s; anim = Array(N * N).fill(1); undo = null; undos--; G.setScore(score); G.fx.sfx('dash'); G.fx.toast('Undo! (' + undos + ' left)'); window.__dbg = { grid: grid.slice(), undos }; } else G.fx.toast(undos ? 'Nothing to undo' : 'No undos — fuse a 128+ to earn one'); return; }
    if (!['left', 'right', 'up', 'down'].includes(k)) return; const snap = { g: grid.slice(), s: score }; const g = slide(k); if (g) { undo = snap;
      const m = pops.length; if (m) { streak++; G.fx.sfx(m > 1 ? 'combo' : 'coin'); if (m > 1) G.fx.combo(m); const top = Math.max(...pops.map(i => grid[i])); const c0 = lastCells[pops[0]]; if (c0) G.fx.pop('+' + Math.floor(g), c0[0], c0[1] - 20, COL[top] || '#fff');
        if (top >= 128 && top > best) { best = top; undos++; G.fx.sfx('power'); G.fx.flash(COL[top] || '#fff', 0.25); G.fx.toast(top + ' made! +1 undo'); G.fx.shake(0.6); }
        if (streak >= 3) { const bonus = streak * 2; score += bonus; G.fx.pop('streak +' + bonus, G.W / 2, G.top + 30, '#ffd23f'); } } else { streak = 0; G.fx.sfx('step'); } score += Math.floor(g); if (g >= 1) shake = 0.18; pops.forEach(i => { const c = lastCells[i]; if (c) burst(c[0], c[1], COL[grid[i]] || '#fff'); }); spawn(); G.setScore(score); window.__dbg = { grid: grid.slice(), undos }; if (!canMove()) G.over(score, 'No moves left'); } }); },
  update(G, dt) { shake = Math.max(0, shake - dt); for (const p of parts) { p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 420 * dt; p.life -= dt; } parts = parts.filter(p => p.life > 0); for (let i = 0; i < N * N; i++) anim[i] = Math.min(1, anim[i] + dt * 7); },
  draw(G, ctx, t) {
    const bgG = ctx.createLinearGradient(0, 0, 0, G.H); bgG.addColorStop(0, '#1b1446'); bgG.addColorStop(1, '#07101f'); ctx.fillStyle = bgG; ctx.fillRect(0, 0, G.W, G.H);
    for (let i = 0; i < 18; i++) { const x = (i * 97 + t * 12 * (1 + i % 3)) % (G.W + 60) - 30, y = (i * 173) % G.H, s = 10 + (i % 4) * 8; ctx.globalAlpha = 0.06; block(ctx, x, y, s, s, ['#3d7bff', '#ff7a1a', '#21d4c4', '#ff4f9a'][i % 4]); }
    ctx.globalAlpha = 1;
    if (!grid) return;
    ctx.save(); if (shake) ctx.translate((Math.random() - 0.5) * 6 * shake / 0.18, (Math.random() - 0.5) * 6 * shake / 0.18);
    const S = Math.min(G.W - 24, G.H - 170, 460), x0 = (G.W - S) / 2, y0 = Math.max(G.top + 10, (G.H - S) / 2), cell = S / N, gap = cell * 0.08;
    ctx.shadowColor = 'rgba(0,0,0,.5)'; ctx.shadowBlur = 24; ctx.fillStyle = PAL.panel2; rr(ctx, x0 - 8, y0 - 8, S + 16, S + 16, 18); ctx.fill(); ctx.shadowBlur = 0; ctx.strokeStyle = 'rgba(255,255,255,.08)'; ctx.lineWidth = 2; ctx.stroke();
    for (let i = 0; i < N * N; i++) {
      const r = Math.floor(i / N), c = i % N, x = x0 + c * cell + gap / 2, y = y0 + r * cell + gap / 2, w = cell - gap;
      lastCells[i] = [x + w / 2, y + w / 2]; ctx.fillStyle = 'rgba(11,16,32,.55)'; rr(ctx, x, y, w, w, w * 0.16); ctx.fill();
      const v = grid[i]; if (!v) continue;
      const s = 0.6 + 0.4 * anim[i], o = (w - w * s) / 2;
      const bob = v === Math.max(...grid) && v >= 8 ? Math.sin(t * 3) * w * 0.025 : 0; ctx.fillStyle = 'rgba(0,0,0,.25)'; rr(ctx, x + o + 3, y + o + 5, w * s, w * s, w * 0.16); ctx.fill();
      block(ctx, x + o, y + o + bob, w * s, w * s, COL[v] || '#fafafa');
      if (v >= 128) { ctx.globalAlpha = 0.35 + 0.2 * Math.sin(t * 4 + i); ctx.shadowColor = COL[v] || '#fff'; ctx.shadowBlur = 18; block(ctx, x + o, y + o, w * s, w * s, COL[v] || '#fff'); ctx.shadowBlur = 0; ctx.globalAlpha = 1; }
      // little voxel face
      const fx = x + w / 2, fy = y + w * 0.72, e = w * s * 0.05; ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.beginPath(); ctx.arc(fx - w * 0.12, fy, e, 0, 7); ctx.arc(fx + w * 0.12, fy, e, 0, 7); ctx.fill();
      text(ctx, String(v), x + w / 2, y + w * 0.42, (v < 100 ? 0.38 : v < 1000 ? 0.3 : 0.24) * w * s, v === 16 || v === 2048 ? '#2a1a00' : '#fff', 'center', 900);
    }
    for (const p of parts) { ctx.globalAlpha = Math.max(0, p.life / 0.7); ctx.fillStyle = p.c; rr(ctx, p.x - 4, p.y - 4, 8, 8, 2); ctx.fill(); }
    ctx.globalAlpha = 1; ctx.restore();
    const ux = G.W / 2, uy = y0 + S + 34; undoBtn = [ux - 70, uy - 20, 140, 40]; ctx.globalAlpha = undos && undo ? 1 : 0.45; block(ctx, ux - 70, uy - 20, 140, 40, '#3a4680'); text(ctx, '\u21b6 Undo \u00d7' + undos, ux, uy - 2, 16, '#fff'); ctx.globalAlpha = 1;
    if (streak >= 2) text(ctx, 'Streak \u00d7' + streak, G.W / 2, y0 - 22, 15, '#ffd23f');
  },
});
