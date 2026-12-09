// VoxelRush 2D game shell (canvas 2D): HUD, start/game-over screens, input and best scores (no footer on game pages),
// for board, card and puzzle games that don't need three.js.
import { fx2d, fxAudio, buzz } from './fx.js?v=1';
import { kbMenus, kbHint, kbd, DESKTOP } from './keys.js?v=1';
export const FOOTER = ''; // copyright lives only on the hub home page
const KEYMAP = { ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down', Space: 'act', Enter: 'act', ShiftLeft: 'dash', ShiftRight: 'dash', KeyE: 'use', KeyQ: 'alt', KeyF: 'use' };
const EXT = { ShiftLeft: 1, ShiftRight: 1, KeyE: 1, KeyQ: 1, KeyF: 1 }; // only for games that declare a keys: hint (newer games)
const LABEL = { left: '◀', right: '▶', up: '▲', down: '▼', act: 'GO' };
export const PAL = { bg: '#0b1020', panel: '#141b33', panel2: '#1c2547', line: '#2a3566', text: '#eef2ff', muted: '#98a3c7', hot: '#ff7a1a', cool: '#21d4c4', pink: '#ff4f9a', yel: '#ffd23f', green: '#3fd65a', blue: '#3d7bff', purple: '#b05cff' };

export function bestOf(id) { const v = localStorage.getItem('voxelrush_best_' + id); return v == null || +v === 0 ? null : +v; }

// Draw a voxel-style cube tile (top highlight + darker bottom edge) for the VoxelRush look.
export function block(ctx, x, y, w, h, color, r = Math.min(w, h) * 0.18) {
  ctx.fillStyle = shade(color, 0.62); rr(ctx, x, y, w, h, r); ctx.fill();
  ctx.fillStyle = color; rr(ctx, x, y, w, h - Math.max(2, h * 0.12), r); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,.18)'; rr(ctx, x + w * 0.08, y + h * 0.07, w * 0.84, h * 0.22, r * 0.6); ctx.fill();
}
export function rr(ctx, x, y, w, h, r) { r = Math.max(0, Math.min(r, w / 2, h / 2)); ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }
export function shade(hex, f) { const n = parseInt(hex.slice(1), 16); const c = v => Math.max(0, Math.min(255, Math.round(v * f))); return '#' + ((c(n >> 16) << 16) | (c((n >> 8) & 255) << 8) | c(n & 255)).toString(16).padStart(6, '0'); }
export function text(ctx, s, x, y, size = 16, color = PAL.text, align = 'center', weight = 800) { ctx.font = `${weight} ${size}px system-ui,-apple-system,Segoe UI,Roboto,sans-serif`; ctx.fillStyle = color; ctx.textAlign = align; ctx.textBaseline = 'middle'; ctx.fillText(s, x, y); }

export function game2d(o) {
  const lower = !!o.lowerBetter;
  document.body.className = 'game-body';
  document.title = o.title + ' — VoxelRush';
  document.body.innerHTML = `
  <div id="stage"><canvas id="cv"></canvas></div>
  <div class="hud"><a class="back" href="../index.html">← VoxelRush</a><span class="title">${o.title}</span><span class="score" id="score">0</span></div>
  <div class="pad ${o.padAlways ? '' : 'touch-only'}" id="pad"><div class="grp" id="padL"></div><div class="grp" id="padR"></div></div>
  <div class="over" id="over"><div class="panel">
    <h2 id="oh"></h2><div class="big" id="ob"></div><p id="op"></p><p id="obest"></p>
    <button class="btn" id="go">Play</button></div></div>
`;
  const pz = document.createElement('div'); pz.className = 'over vr-pause hide'; pz.id = 'pz';
  pz.innerHTML = '<div class="panel"><h2>Paused</h2><button class="btn" id="pzr">Resume</button><br><button class="btn" id="pzs" style="background:var(--panel2);color:var(--text)">Restart</button><br><button class="btn" id="pzq" style="background:var(--panel2);color:var(--text)">Back to VoxelRush</button></div>';
  document.body.appendChild(pz);
  const $ = id => document.getElementById(id);
  import('./social.js?v=1').then(m => m.presence(o.id)).catch(() => { });
  const cv = $('cv'), ctx = cv.getContext('2d');
  const fit = () => { const d = Math.min(2, devicePixelRatio || 1); G.W = innerWidth; G.H = innerHeight; cv.width = G.W * d; cv.height = G.H * d; cv.style.width = G.W + 'px'; cv.style.height = G.H + 'px'; ctx.setTransform(d, 0, 0, d, 0, 0); G.onResize && G.onResize(G); };

  const held = new Set(), pressFns = [], tapFns = [], downFns = [], moveFns = [], upFns = [];
  const press = k => { if (G.state === 'play') pressFns.forEach(f => f(k)); };
  const canPause = o.pause !== false;
  function pause() { if (G.state !== 'play') return; if (!canPause || (window.__vrOnline > 0 && o.pause !== true)) return; G.state = 'pause'; held.clear(); $('pz').classList.remove('hide'); o.onPause && o.onPause(G, true); }
  function resume() { if (G.state !== 'pause') return; $('pz').classList.add('hide'); G.state = 'play'; o.onPause && o.onPause(G, false); lockPtr(); }
  function lockPtr() { if (G.wantLock && DESKTOP) { try { const p = G.renderer && G.renderer.domElement.requestPointerLock?.(); p && p.catch && p.catch(() => { }); } catch (e) { } } }
  addEventListener('keydown', e => {
    if (e.code === 'Escape' && !e.repeat) { if (G.state === 'play') { pause(); e.preventDefault(); return; } if (G.state === 'pause') { resume(); e.preventDefault(); return; } }
    if (e.code === 'KeyR' && !e.repeat && (G.state === 'pause' || G.state === 'over' || (G.state === 'play' && o.restartKey)) && !(e.target && /INPUT|TEXTAREA/.test(e.target.tagName))) { e.preventDefault(); begin(); return; }
    if (G.state === 'pause') return;
    const k = KEYMAP[e.code] && (EXT[e.code] && typeof o.keys !== 'string' ? null : KEYMAP[e.code]); if (o.onKey && G.state === 'play') o.onKey(G, e);
    if (!k) return; e.preventDefault();
    if (G.state !== 'play') { if (k === 'act' && !e.repeat) begin(); return; }
    if (!held.has(k)) { held.add(k); press(k); }
  });
  addEventListener('keyup', e => { const k = KEYMAP[e.code]; if (k) held.delete(k); });
  const mk = (grp, k) => { const b = document.createElement('button'); b.textContent = LABEL[k]; if (k === 'act') b.className = 'act'; b.setAttribute('aria-label', k);
    const dn = e => { e.preventDefault(); b.classList.add('down'); held.add(k); press(k); };
    const up = e => { e.preventDefault(); b.classList.remove('down'); held.delete(k); };
    b.addEventListener('pointerdown', dn); b.addEventListener('pointerup', up); b.addEventListener('pointerleave', up); b.addEventListener('pointercancel', up);
    $(grp).appendChild(b); };
  (o.padL || []).forEach(k => mk('padL', k)); (o.padR || []).forEach(k => mk('padR', k));
  let sx = 0, sy = 0, st = 0, isDown = false;
  const pos = e => { const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  cv.addEventListener('pointerdown', e => { e.preventDefault(); [sx, sy] = pos(e); st = performance.now(); isDown = true; G.pointer = { x: sx, y: sy, down: true }; if (G.state === 'play') downFns.forEach(f => f(sx, sy, e)); });
  cv.addEventListener('pointermove', e => { const [x, y] = pos(e); G.pointer = { x, y, down: isDown }; if (G.state === 'play') moveFns.forEach(f => f(x, y, isDown, e)); });
  const end = e => { if (!isDown) return; isDown = false; const [x, y] = pos(e); G.pointer = { x, y, down: false };
    if (G.state !== 'play') return; upFns.forEach(f => f(x, y, e));
    const dx = x - sx, dy = y - sy;
    if (o.swipe && Math.hypot(dx, dy) > 30) { press(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up')); return; }
    if (performance.now() - st < 600 && Math.hypot(dx, dy) < 30) { tapFns.forEach(f => f(x, y, e)); if (o.tapIsAct) press('act'); } };
  cv.addEventListener('pointerup', end); cv.addEventListener('pointercancel', end);

  const best = () => bestOf(o.id);
  const showBest = () => { const b = best(); $('obest').textContent = b == null ? '' : 'Best: ' + (o.fmt ? o.fmt(b) : b); };
  function begin() { $('over').classList.add('hide'); $('pz').classList.add('hide'); fxAudio.sfx('select'); held.clear(); G.state = 'play'; G.setScore(0); o.start(G); lockPtr(); }
  $('go').addEventListener('click', begin);
  $('pzr').addEventListener('click', () => resume()); $('pzs').addEventListener('click', () => begin()); $('pzq').addEventListener('click', () => { location.href = '../index.html'; });
  kbMenus({ onEscMenu: m => { if (m.id === 'over' || m.id === 'pz') { if (m.id === 'pz') resume(); else location.href = '../index.html'; return true; } return false; } });
  const padKeys = new Set([...(o.padL || []), ...(o.padR || [])]);
  const hintDefault = (padKeys.has('up') || padKeys.has('down') ? '[WASD] / [Arrows] move' : padKeys.has('left') || padKeys.has('right') ? '[A][D] / [←][→] move' : '') + (padKeys.has('act') || o.tapIsAct ? ' · [Space] action' : '');
  kbHint(kbd(((o.keys || hintDefault) + (canPause ? ' · [Esc] pause' : '') + '' + ' · [M] sound').replace(/^ · /, '')));
  $('oh').textContent = o.title; $('op').innerHTML = o.howto; $('ob').textContent = ''; showBest();

  const G = {
    ctx, cv, W: 0, H: 0, state: 'menu', frames: 0, scoreVal: 0, pointer: { x: 0, y: 0, down: false }, top: 64,
    held: k => held.has(k), onPress: f => pressFns.push(f), onTap: f => tapFns.push(f),
    onDown: f => downFns.push(f), onMove: f => moveFns.push(f), onUp: f => upFns.push(f),
    setScore(n, label) { if (n > G.scoreVal && G.state === 'play') { const el = $('score'); const now = performance.now(); if (now - (G._bump || 0) > 180) { G._bump = now; el.classList.remove('bump'); void el.offsetWidth; el.classList.add('bump'); } } G.scoreVal = n; $('score').textContent = label ?? (o.fmt ? o.fmt(n) : n); },
    over(final, msg) {
      if (G.state !== 'play') return; G.state = 'over';
      const b = best(), better = final != null && final > 0 && (b == null || (lower ? final < b : final > b));
      if (better) localStorage.setItem('voxelrush_best_' + o.id, final);
      fxAudio.sfx(better || /win|clear|victory|you won/i.test(msg || '') ? 'win' : 'lose'); buzz(better ? [30, 40, 30] : 120); if (document.pointerLockElement) document.exitPointerLock();
      $('oh').textContent = msg || 'Game over'; $('ob').textContent = final == null ? '—' : (o.fmt ? o.fmt(final) : final) + (better ? '  NEW BEST' : '');
      $('op').textContent = ''; showBest(); $('go').textContent = 'Play again';
      import('./social.js?v=1').then(m => m.earn(o.id, final, $('op'))).catch(() => { });
      setTimeout(() => $('over').classList.remove('hide'), 350);
    },
  };
  G.fx = fx2d(G); G.pause = pause; G.resume = resume;
  window.__vr = G;
  addEventListener('resize', fit); fit();
  if (o.init) o.init(G);
  let last = performance.now();
  const loop = now => {
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (G.state === 'play' && o.update) o.update(G, dt, now / 1000);
    ctx.fillStyle = o.bg || PAL.bg; ctx.fillRect(0, 0, G.W, G.H);
    const shk = G.fx._pre(ctx, dt);
    if (o.draw) o.draw(G, ctx, now / 1000);
    G.fx._post(ctx, G.state === 'pause' ? 0 : dt); if (shk) ctx.restore();
    G.frames++; requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
  return G;
}

export const rand = (a, b) => a + Math.random() * (b - a);
export const randi = (a, b) => Math.floor(rand(a, b + 1));
export const pick = a => a[Math.floor(Math.random() * a.length)];
export const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
