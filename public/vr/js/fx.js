// VoxelRush juice kit: sound effects (WebAudio, no files), haptics, screen shake, flashes, particles, floating text.
// Shared by vr.js (3D) and vr2d.js (2D); games reach it as G.fx.
//   G.fx.sfx('coin'|'hit'|'boom'|'jump'|'power'|'win'|'lose'|'tap'|'dash'|'shoot'|'step'|'combo'|'hurt'|'select')
//   G.fx.buzz(ms|pattern)           phone vibration where supported
//   G.fx.shake(strength=1)          camera / canvas shake (decays)
//   G.fx.flash(color='#fff', a=.35) quick full-screen flash
//   G.fx.burst(x,y[,z], color, n=14, opt)  particles. 2D: CSS-pixel x,y. 3D: world x,y,z
//   G.fx.pop(text, x,y[,z], color)  floating text (combo, +10, PERFECT)
//   G.fx.combo(n)                   shows "COMBO xN" badge
// Mute: M key, saved per device.
let ac = null, master = null, muted = localStorage.getItem('voxelrush_mute') === '1';
function ctx() {
  if (ac) return ac;
  try { ac = new (window.AudioContext || window.webkitAudioContext)(); master = ac.createGain(); master.gain.value = 0.32; master.connect(ac.destination); } catch (e) { ac = null; }
  return ac;
}
const unlock = () => { const a = ctx(); if (a && a.state === 'suspended') a.resume().catch(() => { }); };
addEventListener('pointerdown', unlock, { capture: true }); addEventListener('keydown', unlock, { capture: true });
function tone(f0, f1, dur, type = 'square', vol = 0.5, delay = 0) {
  const a = ctx(); if (!a || muted || a.state !== 'running') return;
  const t = a.currentTime + delay, o = a.createOscillator(), g = a.createGain();
  o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g); g.connect(master); o.start(t); o.stop(t + dur + 0.02);
}
let noiseBuf = null;
function noise(dur, vol = 0.5, hp = 400, delay = 0) {
  const a = ctx(); if (!a || muted || a.state !== 'running') return;
  if (!noiseBuf) { noiseBuf = a.createBuffer(1, a.sampleRate * 0.6, a.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
  const t = a.currentTime + delay, s = a.createBufferSource(), f = a.createBiquadFilter(), g = a.createGain();
  s.buffer = noiseBuf; f.type = 'highpass'; f.frequency.value = hp;
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  s.connect(f); f.connect(g); g.connect(master); s.start(t); s.stop(t + dur + 0.02);
}
const SFX = {
  tap: () => tone(660, 520, 0.06, 'triangle', 0.25),
  select: () => { tone(520, 780, 0.07, 'triangle', 0.3); },
  coin: () => { tone(988, 988, 0.07, 'square', 0.22); tone(1319, 1319, 0.16, 'square', 0.22, 0.07); },
  jump: () => tone(300, 720, 0.14, 'square', 0.22),
  dash: () => { noise(0.18, 0.35, 1200); tone(500, 180, 0.16, 'sawtooth', 0.12); },
  shoot: () => { tone(900, 160, 0.1, 'square', 0.2); noise(0.06, 0.2, 2000); },
  hit: () => { tone(220, 90, 0.12, 'square', 0.35); noise(0.08, 0.3, 800); },
  hurt: () => { tone(330, 110, 0.25, 'sawtooth', 0.3); },
  boom: () => { noise(0.5, 0.7, 120); tone(140, 40, 0.45, 'sine', 0.6); },
  power: () => { [523, 659, 784, 1047].forEach((f, i) => tone(f, f * 1.01, 0.09, 'square', 0.2, i * 0.06)); },
  combo: () => { tone(784, 1175, 0.12, 'triangle', 0.3); },
  step: () => noise(0.04, 0.12, 2500),
  win: () => { [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, f, 0.16, 'triangle', 0.3, i * 0.09)); },
  lose: () => { [392, 330, 262, 196].forEach((f, i) => tone(f, f * 0.98, 0.2, 'triangle', 0.3, i * 0.12)); },
};
export const fxAudio = { sfx: (n) => { try { SFX[n] && SFX[n](); } catch (e) { } }, tone, noise, get muted() { return muted; },
  setMuted(m) { muted = m; localStorage.setItem('voxelrush_mute', m ? '1' : '0'); } };
export const buzz = p => { try { navigator.vibrate && navigator.vibrate(p); } catch (e) { } };

// DOM layer shared by both shells: flash + combo badge + floating text + mute toast
const css = `.fx-flash{position:fixed;inset:0;pointer-events:none;z-index:7;opacity:0;transition:opacity .25s}
.fx-pop{position:fixed;z-index:7;pointer-events:none;font:900 22px system-ui,sans-serif;color:#ffd23f;text-shadow:0 2px 0 #0008,0 0 12px #0006;transform:translate(-50%,-50%);animation:fxpop .9s ease-out forwards;white-space:nowrap}
@keyframes fxpop{0%{transform:translate(-50%,-30%) scale(.4);opacity:0}15%{transform:translate(-50%,-60%) scale(1.25);opacity:1}100%{transform:translate(-50%,-170%) scale(1);opacity:0}}
.fx-combo{position:fixed;top:64px;right:14px;z-index:6;pointer-events:none;font:900 18px system-ui,sans-serif;color:#1a0a00;background:linear-gradient(135deg,#ffd23f,#ff7a1a);border-radius:12px;padding:6px 12px;box-shadow:0 4px 14px #0006;transition:transform .12s,opacity .3s;opacity:0}
.fx-toast{position:fixed;left:50%;bottom:110px;transform:translateX(-50%);z-index:9;background:rgba(20,27,51,.92);border:1px solid #2a3566;border-radius:999px;padding:8px 16px;font:800 14px system-ui,sans-serif;color:#eef2ff;pointer-events:none;transition:opacity .3s}
.score.bump{animation:scbump .25s ease-out}@keyframes scbump{40%{transform:scale(1.25);color:#ffd23f}}`;
let layer = null, flashEl = null, comboEl = null, comboT = 0;
function dom() {
  if (layer) return;
  const s = document.createElement('style'); s.textContent = css; document.head.appendChild(s);
  layer = document.body; flashEl = document.createElement('div'); flashEl.className = 'fx-flash'; document.body.appendChild(flashEl);
  comboEl = document.createElement('div'); comboEl.className = 'fx-combo'; document.body.appendChild(comboEl);
}
export function toast(msg) { dom(); const t = document.createElement('div'); t.className = 'fx-toast'; t.textContent = msg; document.body.appendChild(t); setTimeout(() => t.style.opacity = '0', 1100); setTimeout(() => t.remove(), 1500); }
export function flash(color = '#fff', a = 0.35) { dom(); flashEl.style.transition = 'none'; flashEl.style.background = color; flashEl.style.opacity = a; requestAnimationFrame(() => { flashEl.style.transition = 'opacity .28s'; flashEl.style.opacity = 0; }); }
export function popAt(text, sx, sy, color) { dom(); const p = document.createElement('div'); p.className = 'fx-pop'; p.textContent = text; p.style.left = sx + 'px'; p.style.top = sy + 'px'; if (color) p.style.color = color; document.body.appendChild(p); setTimeout(() => p.remove(), 950); }
export function combo(n) { dom(); clearTimeout(comboT); if (n < 2) { comboEl.style.opacity = 0; return; } comboEl.textContent = 'COMBO x' + n; comboEl.style.opacity = 1; comboEl.style.transform = 'scale(1.25)'; setTimeout(() => comboEl.style.transform = 'scale(1)', 120); comboT = setTimeout(() => comboEl.style.opacity = 0, 1800); }

// Mute key (M) on every game page
addEventListener('keydown', e => { if (e.code === 'KeyM' && !e.repeat && !(e.target && /INPUT|TEXTAREA/.test(e.target.tagName))) { fxAudio.setMuted(!muted); toast(muted ? 'Sound off (M)' : 'Sound on (M)'); } });

// ---- 2D particles (canvas) ----
export function fx2d(G) {
  const parts = [];
  let sh = 0;
  const fx = {
    sfx: fxAudio.sfx, buzz, flash, combo, toast,
    shake(s = 1) { sh = Math.min(18, sh + 6 * s); },
    burst(x, y, color = '#ffd23f', n = 14, o = {}) {
      n = Math.min(n, 60);
      for (let i = 0; i < n; i++) { const a = Math.random() * Math.PI * 2, v = (o.speed || 220) * (0.35 + Math.random() * 0.8);
        parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - (o.up || 60), life: 0, max: (o.life || 0.7) * (0.6 + Math.random() * 0.6), s: (o.size || 6) * (0.6 + Math.random() * 0.8), c: Array.isArray(color) ? color[i % color.length] : color, g: o.gravity ?? 500 }); }
      if (parts.length > 400) parts.splice(0, parts.length - 400);
    },
    pop(text, x, y, color) { const r = G.cv.getBoundingClientRect(); popAt(text, r.left + x, r.top + y, color); },
    // called by the shell
    _pre(ctx, dt) { if (sh > 0.05) { ctx.save(); ctx.translate((Math.random() - 0.5) * sh, (Math.random() - 0.5) * sh); sh *= Math.pow(0.0008, dt); return true; } sh = 0; return false; },
    _post(ctx, dt) {
      for (let i = parts.length - 1; i >= 0; i--) { const p = parts[i]; p.life += dt; if (p.life >= p.max) { parts.splice(i, 1); continue; }
        p.vy += p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; const k = 1 - p.life / p.max;
        ctx.globalAlpha = k; ctx.fillStyle = p.c; const s = p.s * (0.5 + k * 0.5); ctx.fillRect(p.x - s / 2, p.y - s / 2, s, s); }
      ctx.globalAlpha = 1;
    },
  };
  return fx;
}

// ---- 3D particles (three.js) ----
export function fx3d(G) {
  const T = G.T, pool = [], live = [];
  const geo = new T.BoxGeometry(1, 1, 1); geo.userData.cached = true;
  const mats = {};
  const mat = c => mats[c] || (mats[c] = new T.MeshBasicMaterial({ color: c, transparent: true }));
  let sh = 0; const off = new T.Vector3();
  const v3 = new T.Vector3();
  const fx = {
    sfx: fxAudio.sfx, buzz, flash, combo, toast,
    shake(s = 1) { sh = Math.min(1.2, sh + 0.35 * s); },
    burst(x, y, z, color = 0xffd23f, n = 14, o = {}) {
      n = Math.min(n, G.hq ? 40 : 18);
      for (let i = 0; i < n; i++) {
        const m = pool.pop() || new T.Mesh(geo, mat(color)); m.material = mat(Array.isArray(color) ? color[i % color.length] : color);
        const s = (o.size || 0.22) * (0.6 + Math.random() * 0.8); m.scale.setScalar(s); m.position.set(x, y, z);
        const a = Math.random() * Math.PI * 2, e = Math.random() * 1.2 - 0.2, v = (o.speed || 7) * (0.4 + Math.random() * 0.8);
        m.userData.v = new T.Vector3(Math.cos(a) * Math.cos(e) * v, Math.sin(e) * v + (o.up ?? 3), Math.sin(a) * Math.cos(e) * v);
        m.userData.life = 0; m.userData.max = (o.life || 0.8) * (0.6 + Math.random() * 0.6); m.userData.g = o.gravity ?? 14; m.userData.s = s;
        G.scene.add(m); live.push(m);
      }
    },
    pop(text, x, y, z, color) { v3.set(x, y, z).project(G.camera); if (v3.z > 1) return; popAt(text, (v3.x + 1) / 2 * innerWidth, (1 - v3.y) / 2 * innerHeight, color); },
    _tick(dt) {
      for (let i = live.length - 1; i >= 0; i--) { const m = live[i], u = m.userData; u.life += dt;
        if (u.life >= u.max) { G.scene.remove(m); live.splice(i, 1); if (pool.length < 120) pool.push(m); continue; }
        u.v.y -= u.g * dt; m.position.addScaledVector(u.v, dt); m.rotation.x += dt * 6; m.rotation.y += dt * 4; m.scale.setScalar(u.s * (1 - u.life / u.max)); }
    },
    _pre() { if (sh > 0.01) { off.set((Math.random() - 0.5) * sh, (Math.random() - 0.5) * sh, (Math.random() - 0.5) * sh * 0.5); G.camera.position.add(off); return true; } off.set(0, 0, 0); return false; },
    _post(dt) { G.camera.position.sub(off); off.set(0, 0, 0); sh *= Math.pow(0.002, dt); if (sh < 0.01) sh = 0; },
  };
  return fx;
}
