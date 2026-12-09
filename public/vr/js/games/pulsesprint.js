// Pulse Sprint — rhythm runner. Procedural music (WebAudio), obstacles land on the beat: jump the low walls, slide under the high bars.
import { game, rand, pick } from '../vr.js?v=1';
import { buildPlayer, animatePlayer, DEFAULT_COLORS } from '../player.js?v=1';
import { M } from '../models.js?v=1';
import { fxAudio } from '../fx.js?v=1';

const SONGS = [
  { name: 'Neon Steps', bpm: 112, root: 45, scale: [0, 3, 5, 7, 10], col: 0x21d4c4, sky: 0x120a2e, dens: 0.42 },
  { name: 'Turbo Bloom', bpm: 128, root: 48, scale: [0, 2, 4, 7, 9], col: 0xff4f9a, sky: 0x1a0820, dens: 0.5 },
  { name: 'Overclock', bpm: 144, root: 43, scale: [0, 2, 3, 7, 8], col: 0xffd23f, sky: 0x08142a, dens: 0.56 },
];
const SPEED = 16, LEN = 64;   // beats per run
const SONG_KEY = 'voxelrush_pulse_song';
let G, T, S, me, body, ac, master, t0 = 0, song = Math.min(2, +localStorage.getItem(SONG_KEY) || 0), spb, obs = [], nextNote = 0, beatN = 0, seq = [];
let hearts = [], rails = [], stars, orb;
let y = 0, vy = 0, slideT = 0, lives = 3, score = 0, combo = 0, best = 0, hitFlash = 0, ui, ended = false, tiles = [], fakeClock = null, pulses = [];

// ---------- audio ----------
const hz = m => 440 * Math.pow(2, (m - 69) / 12);
const LEAD = 0.26;   // obstacles reach you this long after their beat, so pressing ON the beat clears them
function now() { return performance.now() / 1000; }
function env(g, t, a, d, v) { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d); }
function kick(t) { const o = ac.createOscillator(), g = ac.createGain(); o.frequency.setValueAtTime(150, t); o.frequency.exponentialRampToValueAtTime(40, t + 0.16); env(g, t, 0.003, 0.22, 0.9); o.connect(g).connect(master); o.start(t); o.stop(t + 0.3); }
let noiseBuf;
function hat(t, open) { const s = ac.createBufferSource(); s.buffer = noiseBuf; const f = ac.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 7000; const g = ac.createGain(); env(g, t, 0.002, open ? 0.18 : 0.05, 0.22); s.connect(f).connect(g).connect(master); s.start(t); s.stop(t + 0.25); }
function snare(t) { const s = ac.createBufferSource(); s.buffer = noiseBuf; const f = ac.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 1800; const g = ac.createGain(); env(g, t, 0.002, 0.14, 0.45); s.connect(f).connect(g).connect(master); s.start(t); s.stop(t + 0.2); }
function tone(t, m, d, type, v, cut) { const o = ac.createOscillator(), g = ac.createGain(), f = ac.createBiquadFilter(); o.type = type; o.frequency.value = hz(m); f.type = 'lowpass'; f.frequency.value = cut; env(g, t, 0.01, d, v); o.connect(f).connect(g).connect(master); o.start(t); o.stop(t + d + 0.05); }
function makeSeq(si) {
  // procedural arrangement: per beat → obstacle kind (0 none, 1 low wall = jump, 2 high bar = slide) + melody notes
  const S0 = SONGS[si]; let r = 1 + si * 7; const rnd = () => (r = (r * 16807) % 2147483647) / 2147483647;
  const motif = Array.from({ length: 8 }, () => S0.scale[Math.floor(rnd() * S0.scale.length)] + (rnd() < 0.3 ? 12 : 0));
  const out = [];
  for (let b = 0; b < LEN + 8; b++) {
    const bar = b >> 2, inPlay = b >= 8 && b < LEN, dens = S0.dens + Math.min(0.2, bar * 0.012);
    let k = 0; if (inPlay && b % 2 === 0 && rnd() < dens) k = rnd() < 0.55 ? 1 : 2;
    if (inPlay && b % 2 === 1 && bar > 6 && rnd() < dens * 0.35 && !out[b - 1]?.k) k = rnd() < 0.5 ? 1 : 2;
    out.push({ k, mel: motif[(b + (bar % 4 === 3 ? 3 : 0)) % 8], bass: [0, 0, 5, 3][bar % 4] });
  }
  return out;
}
function schedule() {
  const S0 = SONGS[song];
  while (nextNote < now() + 0.15 && beatN < seq.length) {
    const b = beatN, s = seq[b], t = nextNote + (ac ? ac.currentTime - now() : 0);
    if (ac && ac.state === 'running' && !fxAudio.muted && t >= ac.currentTime - 0.02) {
      kick(t); if (b % 2 === 1) snare(t); hat(t + spb / 2, b % 4 === 3); hat(t, false);
      tone(t, S0.root - 12 + s.bass, spb * 0.9, 'sawtooth', 0.18, 600);
      if (b >= 4) { tone(t, S0.root + 12 + s.mel, spb * 0.45, 'square', 0.07, 2400); if (b % 2) tone(t + spb / 2, S0.root + 12 + s.mel + 7, spb * 0.3, 'triangle', 0.08, 3000); }
    }
    nextNote += spb; beatN++;
  }
}

// ---------- world ----------
function buildWorld() {
  const S0 = SONGS[song]; S.background.set(S0.sky); if (S.fog) S.fog.color.set(S0.sky);
  for (const t of tiles) S.remove(t); tiles = []; rails = [];
  for (let i = 0; i < 26; i++) { const g = new T.Group(); g.position.z = -i * 4;
    const base = G.vox(6, 0.4, 3.9, 0x1c2547, 0, -0.2, 0, g); base.material.emissive = new T.Color(0x060a18);
    for (const sx of [-1, 1]) { const rail = G.vox(0.3, 0.3, 3.9, S0.col, sx * 3.2, 0.1, 0, g); rail.material.emissive = new T.Color(S0.col); rail.material.emissiveIntensity = 0.6; rails.push(rail.material); }
    const ln = G.vox(5.8, 0.02, 0.12, S0.col, 0, 0.01, -1.9, g); ln.material.emissive = new T.Color(S0.col); ln.material.emissiveIntensity = 0.4;
    S.add(g); tiles.push(g); }
  for (let i = 0; i < 18; i++) { const side = i % 2 ? 1 : -1, h = rand(4, 16), c = G.vox(rand(2, 4), h, rand(2, 4), pick([0x2b2058, 0x1b3a5c, 0x3a1f4f]), side * rand(9, 22), h / 2 - 3, -i * 6 - rand(0, 4)); c.userData.tower = true; tiles.push(c);
    const cap = G.vox(c.geometry.parameters ? 1 : 1, 0.3, 1, S0.col, 0, h / 2 + 0.2, 0, c); cap.material.emissive = new T.Color(S0.col); }
}
function spawnObs(b, kind) {
  const g = new T.Group(), S0 = SONGS[song];
  if (kind === 1) { const w = G.vox(5.6, 1.0, 0.6, 0xff7a1a, 0, 0.5, 0, g); w.material.emissive = new T.Color(0x7a2e00); const c = M.crate(); c.scale.setScalar(0.6); c.position.set(-2.2, 1, 0); g.add(c); }
  else { for (const sx of [-1, 1]) G.vox(0.4, 3.2, 0.4, 0x8d939c, sx * 2.9, 1.6, 0, g); const bar = G.vox(6.2, 0.8, 0.5, S0.col, 0, 2.05, 0, g); bar.material.emissive = new T.Color(S0.col); bar.material.emissiveIntensity = 0.5; }
  S.add(g); obs.push({ b, kind, g, t: t0 + b * spb, done: false });
}
function spawnHeart(b) {
  const g = new T.Group(), m = new T.MeshStandardMaterial({ color: 0xff3d7f, emissive: 0xff3d7f, emissiveIntensity: 0.7, roughness: 0.3 });
  for (const sx of [-1, 1]) { const s = new T.Mesh(new T.SphereGeometry(0.32, 14, 10), m); s.position.set(sx * 0.24, 0.12, 0); g.add(s); }
  const c = new T.Mesh(new T.ConeGeometry(0.5, 0.62, 16), m); c.rotation.z = Math.PI; c.position.y = -0.26; g.add(c);
  const ring = new T.Mesh(new T.TorusGeometry(0.7, 0.05, 8, 24), new T.MeshBasicMaterial({ color: 0xffb3cf, transparent: true, opacity: 0.7 })); g.add(ring);
  g.position.y = 2.3; S.add(g); hearts.push({ b, g, t: t0 + b * spb, done: false });
}

// ---------- UI ----------
function el(tag, cls, html) { const d = document.createElement(tag); d.className = cls; if (html) d.innerHTML = html; document.body.appendChild(d); return d; }
function judge(txt, col) { ui.judge.textContent = txt; ui.judge.style.color = col; ui.judge.classList.remove('pop'); void ui.judge.offsetWidth; ui.judge.classList.add('pop'); }
function buildUI() {
  const css = document.createElement('style'); css.textContent = `
  .ps-top{position:fixed;top:58px;left:50%;transform:translateX(-50%);display:flex;gap:6px;z-index:5;pointer-events:none}
  .ps-pill{background:rgba(10,14,30,.7);color:#fff;border-radius:999px;padding:6px 12px;font:800 14px system-ui,sans-serif}
  .ps-judge{position:fixed;top:34%;left:50%;transform:translateX(-50%);font:900 34px system-ui,sans-serif;z-index:5;pointer-events:none;opacity:0;text-shadow:0 3px 12px rgba(0,0,0,.5)}
  .ps-judge.pop{animation:pspop .6s ease-out}@keyframes pspop{0%{opacity:1;transform:translateX(-50%) scale(1.3)}100%{opacity:0;transform:translateX(-50%) scale(1) translateY(-20px)}}
  .ps-songs{display:flex;gap:6px;justify-content:center;flex-wrap:wrap;margin:8px 0}.ps-songs button{background:var(--panel2,#1c2547);color:var(--text,#fff);border:1px solid var(--line,#33406b);border-radius:10px;padding:8px 12px;font:700 14px system-ui,sans-serif;cursor:pointer}
  .ps-songs button.on{background:#ff4f9a;border-color:#ff4f9a}
  .ps-btns{position:fixed;right:14px;bottom:30px;display:flex;flex-direction:column;gap:12px;z-index:6}
  .ps-btns button{width:92px;height:76px;border-radius:18px;border:0;color:#fff;font:900 16px system-ui,sans-serif;touch-action:none}
  .ps-btns .j{background:#21d4c4;box-shadow:0 5px 0 #138a7f}.ps-btns .s{background:#7c4dff;box-shadow:0 5px 0 #4b2bb0}
  .ps-hint{position:fixed;bottom:10px;left:50%;transform:translateX(-50%);color:#fff;opacity:.8;font:600 12px system-ui,sans-serif;z-index:5;pointer-events:none}
  @media (hover:hover) and (pointer:fine){.ps-btns{display:none}} .ps-hide{display:none!important}`;
  document.head.appendChild(css);
  ui = { top: el('div', 'ps-top'), judge: el('div', 'ps-judge'), btns: el('div', 'ps-btns ps-hide', '<button class="j">JUMP</button><button class="s">SLIDE</button>'), hint: el('div', 'ps-hint ps-hide', '↑ / W / Space jump · ↓ / S slide · swipe up / down') };
  ui.btns.children[0].addEventListener('pointerdown', e => { e.preventDefault(); input('up'); });
  ui.btns.children[1].addEventListener('pointerdown', e => { e.preventDefault(); input('down'); });
  const panel = document.querySelector('#over .panel'), go = document.getElementById('go');
  ui.songs = document.createElement('div'); ui.songs.className = 'ps-songs'; panel.insertBefore(ui.songs, go); paintSongs();
}
function paintSongs() { ui.songs.innerHTML = SONGS.map((s, i) => `<button class="${i === song ? 'on' : ''}" data-i="${i}">${s.name} · ${s.bpm} BPM</button>`).join('');
  ui.songs.querySelectorAll('button').forEach(b => b.onclick = () => { song = +b.dataset.i; localStorage.setItem(SONG_KEY, song); paintSongs(); buildWorld(); }); }

// ---------- input / judge ----------
function input(k) {
  if (G.state !== 'play' || ended) return;
  if (k === 'up' || k === 'act') { if (y < 0.05) { vy = 11.5; slideT = 0; rate(1); G.fx.sfx('jump'); } }
  else if (k === 'down') { G.fx.sfx('dash'); slideT = Math.max(0.55, spb * 1.1); if (y > 0.05) vy = -18; rate(2); }
}
function rate(kind) {   // timing judge vs the nearest upcoming obstacle of this kind
  const n = now(); const o = obs.find(o => !o.rated && o.kind === kind && Math.abs(o.t - n) < 0.45 + spb * 0.2); if (!o) return;
  o.rated = true; const off = Math.abs(o.t - n);
  o.grade = off < 0.1 ? 3 : off < 0.22 ? 2 : 1;
}

// ---------- game ----------
game({
  id: 'pulsesprint', title: 'Pulse Sprint', sky: 0x120a2e, fov: 62, fog: [30, 110], flatSky: true, swipe: true, padL: [], padR: [], shadows: false,
  howto: 'Run to the beat! Walls and bars arrive exactly on the music.<br>Jump over low walls, slide under high bars. Hit them on the beat for PERFECT and a bigger combo. Three hits and the run ends. Jump through floating hearts to heal (or +150 when full); every 10-combo gives a FEVER score boost.<br>Keys: ↑ / W / Space jump · ↓ / S slide.',
  keys: '[↑] / [W] / [Space] jump · [↓] / [S] slide',
  init(g) {
    G = g; T = g.T; S = g.scene;
    me = new T.Group(); body = buildPlayer(DEFAULT_COLORS, 'grin'); body.scale.setScalar(0.38); body.rotation.y = Math.PI; me.add(body); S.add(me);
    buildWorld(); buildUI();
    { const n = 400, p = new Float32Array(n * 3); for (let i = 0; i < n; i++) { p[i * 3] = rand(-120, 120); p[i * 3 + 1] = rand(8, 70); p[i * 3 + 2] = rand(-160, -40); } const gg = new T.BufferGeometry(); gg.setAttribute('position', new T.Float32BufferAttribute(p, 3)); stars = new T.Points(gg, new T.PointsMaterial({ color: 0xffffff, size: 0.6, transparent: true, opacity: 0.8, fog: false })); S.add(stars); }
    orb = new T.Group(); { const core = new T.Mesh(new T.CircleGeometry(14, 40), new T.MeshBasicMaterial({ color: 0xff7ac8, fog: false })); orb.add(core); for (let i = 1; i <= 4; i++) { const r = new T.Mesh(new T.RingGeometry(14 + i * 2.2, 14.6 + i * 2.2, 48), new T.MeshBasicMaterial({ color: 0xffd23f, transparent: true, opacity: 0.35 / i, fog: false })); orb.add(r); } } orb.position.set(-6, 16, -150); S.add(orb);
    G.onPress(input);
      G.camera.position.set(2.6, 4.2, 7.5); G.camera.lookAt(0, 1.4, -8);
    if (/[?&]vrtest=1/.test(location.search)) { G.renderer.render = () => {}; window.__ps = { get obs() { return obs; }, get score() { return score; }, get lives() { return lives; }, get combo() { return combo; }, get y() { return y; }, get slide() { return slideT; }, now, get t0() { return t0; }, get spb() { return spb; }, input, get state() { return G.state; } }; }
  },
  start() {
    const S0 = SONGS[song]; spb = 60 / S0.bpm;
    try { if (!ac) { ac = new (window.AudioContext || window.webkitAudioContext)(); master = ac.createGain(); master.gain.value = 0.5; master.connect(ac.destination);
      noiseBuf = ac.createBuffer(1, ac.sampleRate * 0.3, ac.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; } ac.resume(); } catch (e) { ac = null; }
    for (const o of obs) S.remove(o.g); obs = [];
    seq = makeSeq(song); t0 = now() + 0.6; nextNote = t0; beatN = 0;
    seq.forEach((s, b) => { if (s.k) spawnObs(b, s.k); });
    for (const h of hearts) S.remove(h.g); hearts = []; for (let b = 14; b < LEN; b += 11) { let bb = b; while (bb < LEN && (seq[bb].k || seq[bb - 1]?.k || seq[bb + 1]?.k)) bb++; if (bb < LEN) spawnHeart(bb); }
    y = 0; vy = 0; slideT = 0; lives = 3; score = 0; combo = 0; best = 0; ended = false;
    ui.btns.classList.remove('ps-hide'); ui.hint.classList.remove('ps-hide'); buildWorld();
  },
  idle(g, dt, t) { body.rotation.y = Math.PI + Math.sin(t) * 0.3; animatePlayer(body, 'idle', t, dt); },
  update(g, dt, t) {
    schedule();
    const n = now(), beatF = (n - t0) / spb;
    // track scroll
    const off = ((n - t0) * SPEED) % 4;
    for (const tl of tiles) if (!tl.userData.tower) { tl.position.z = tl.userData.z0 ?? (tl.userData.z0 = tl.position.z); tl.position.z = tl.userData.z0 + off; }
      else { tl.userData.z0 ??= tl.position.z; tl.position.z = ((tl.userData.z0 + (n - t0) * SPEED * 0.6) % 110 + 110) % 110 - 100; }
    // player
    vy -= 34 * dt; y = Math.max(0, y + vy * dt); if (y === 0) vy = Math.max(vy, 0);
    slideT = Math.max(0, slideT - dt);
    me.position.y = y; body.rotation.x = slideT > 0 ? -1.25 : 0; body.position.y = slideT > 0 ? 0.45 : 0;
    animatePlayer(body, y > 0.05 ? 'jump' : slideT > 0 ? 'fall' : 'walk', t * (SONGS[song].bpm / 120), dt);
    // obstacles
    for (const o of obs) {
      const z = -(o.t + LEAD - n) * SPEED; o.g.position.z = z; o.g.visible = z > -110 && z < 12;
      if (!o.done && z > -0.3) {
        o.done = true; const clear = o.kind === 1 ? y > 0.9 : slideT > 0 && y < 0.6;
        if (clear) { const gr = o.grade || 1; combo++; best = Math.max(best, combo); const pts = [0, 50, 100, 200][gr] * (1 + Math.floor(combo / 10)); score += pts; judge(['', 'OK', 'GREAT', 'PERFECT'][gr], ['', '#fff', '#21d4c4', '#ffd23f'][gr]);
          if (gr === 3) { G.fx.sfx('coin'); G.fx.burst(0, 1.6, -0.5, SONGS[song].col, 10, { speed: 5 }); } else G.fx.sfx('step'); G.fx.pop('+' + pts, 0, 2.6, 0, gr === 3 ? '#ffd23f' : '#fff');
          if (combo % 10 === 0) { G.fx.sfx('power'); G.fx.combo(combo); G.fx.flash('#' + SONGS[song].col.toString(16).padStart(6, '0'), 0.2); judge('FEVER x' + (1 + combo / 10), '#ff4f9a'); } }
        else { G.fx.sfx('hurt'); G.fx.shake(0.9); G.fx.flash('#ff2244', 0.3); G.fx.buzz(60); lives--; combo = 0; hitFlash = 0.4; judge('MISS', '#ff4f6a'); if (lives <= 0) { ended = true; ui.btns.classList.add('ps-hide'); ui.hint.classList.add('ps-hide'); G.over(score, 'Out of hearts'); } }
      }
    }
    for (const h of hearts) { const z = -(h.t + LEAD - n) * SPEED; h.g.position.z = z; if (h.got) continue; h.g.visible = z > -110 && z < 12; if (h.done) continue; h.g.rotation.y = t * 3; h.g.children[3].scale.setScalar(1 + Math.sin(t * 8) * 0.12);
      if (z > -0.4 && y <= 0.9) { h.done = true; continue; }
      if (z > -0.4) { h.done = h.got = true; h.g.visible = false; if (lives < 3) { lives++; G.fx.toast('+1 heart'); } else { score += 150; G.fx.pop('+150', 0, 3, 0, '#ff8fc4'); } G.fx.sfx('power'); G.fx.burst(0, 2.3, 0, 0xff3d7f, 18); }}
    { const pl = Math.max(0, 1 - (beatF % 1) * 3); for (const m of rails) m.emissiveIntensity = 0.4 + pl * 1.2; if (stars) stars.material.opacity = 0.55 + pl * 0.35; if (orb) orb.scale.setScalar(1 + pl * 0.04); }
    hitFlash = Math.max(0, hitFlash - dt); me.position.x = hitFlash > 0 ? Math.sin(t * 60) * 0.15 : 0;
    // camera pump on the beat
    const pulse = Math.max(0, 1 - (beatF % 1) * 4); G.camera.position.set(2.6, 4.2 + pulse * 0.08, 7.5 - pulse * 0.15); G.camera.lookAt(0, 1.4, -8);
    G.setScore(score, score + (combo > 1 ? ' ×' + combo : ''));
    ui.top.innerHTML = `<span class="ps-pill">${SONGS[song].name}</span><span class="ps-pill">${'♥'.repeat(Math.max(0, lives))}${'♡'.repeat(Math.max(0, 3 - lives))}</span><span class="ps-pill">Combo ${combo}</span><span class="ps-pill">${Math.min(100, Math.max(0, Math.round(beatF / LEN * 100)))}%</span>`;
    if (!ended && beatF > LEN + 2) { ended = true; ui.btns.classList.add('ps-hide'); ui.hint.classList.add('ps-hide'); G.over(score, `Track clear! Best combo ${best}`); }
  },
});
