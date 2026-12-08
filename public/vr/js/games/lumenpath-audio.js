// Lumen Path — procedural music (one theme per world) + sound effects, pure WebAudio.
let ac = null, master, musicBus, sfxBus, verb, comp, noiseBuf;
const vol = { music: 0.7, sfx: 0.8 };
let muted = localStorage.getItem('voxelrush_mute') === '1';
export function audioInit() {
  if (ac) { if (ac.state === 'suspended') ac.resume().catch(() => { }); return ac; }
  try { ac = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return null; }
  comp = ac.createDynamicsCompressor(); comp.threshold.value = -16; comp.ratio.value = 4; comp.connect(ac.destination);
  master = ac.createGain(); master.gain.value = muted ? 0 : 0.8; master.connect(comp);
  musicBus = ac.createGain(); musicBus.gain.value = vol.music * 0.55; musicBus.connect(master);
  sfxBus = ac.createGain(); sfxBus.gain.value = vol.sfx; sfxBus.connect(master);
  // generated reverb impulse
  const len = ac.sampleRate * 2.6, ir = ac.createBuffer(2, len, ac.sampleRate);
  for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3.2); }
  verb = ac.createConvolver(); verb.buffer = ir; const vg = ac.createGain(); vg.gain.value = 0.5; verb.connect(vg); vg.connect(master);
  noiseBuf = ac.createBuffer(1, ac.sampleRate, ac.sampleRate); const nd = noiseBuf.getChannelData(0); for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
  return ac;
}
export function setVolumes(m, s) { vol.music = m; vol.sfx = s; if (ac) { musicBus.gain.value = m * 0.55; sfxBus.gain.value = s; } }
export function setMuted(m) { muted = m; localStorage.setItem('voxelrush_mute', m ? '1' : '0'); if (ac) master.gain.setTargetAtTime(m ? 0 : 0.8, ac.currentTime, 0.05); }
export const isMuted = () => muted;
const mtof = m => 440 * Math.pow(2, (m - 69) / 12);
function env(g, t, a, peak, d, sus = 0.0001) { g.gain.cancelScheduledValues(t); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(Math.max(0.0001, sus), t + a + d); }
function osc(type, f, t, dur, peak, out, a = 0.005, wet = 0.3, det = 0) {
  const o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); o.detune.value = det; env(g, t, a, peak, dur); o.connect(g); g.connect(out); if (wet) { const w = ac.createGain(); w.gain.value = wet; g.connect(w); w.connect(verb); } o.start(t); o.stop(t + a + dur + 0.05); return o; }
function noise(t, dur, peak, type, freq, q, out, wet = 0.2) { const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = noiseBuf; f.type = type; f.frequency.setValueAtTime(freq, t); f.Q.value = q || 1; env(g, t, 0.005, peak, dur); s.connect(f); f.connect(g); g.connect(out); if (wet) { const w = ac.createGain(); w.gain.value = wet; g.connect(w); w.connect(verb); } s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.05); return { s, f, g }; }
// ---------- instruments ----------
function pad(notes, t, dur, bright, out) { for (const n of notes) { const f = mtof(n); const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.setValueAtTime(bright * 0.6, t); lp.frequency.linearRampToValueAtTime(bright, t + dur * 0.5); lp.frequency.linearRampToValueAtTime(bright * 0.5, t + dur); lp.Q.value = 0.7;
  const g = ac.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.05, t + dur * 0.35); g.gain.linearRampToValueAtTime(0.0001, t + dur + 0.6); lp.connect(g); g.connect(out); const w = ac.createGain(); w.gain.value = 0.7; g.connect(w); w.connect(verb);
  for (const d of [-9, 8]) { const o = ac.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; o.detune.value = d; o.connect(lp); o.start(t); o.stop(t + dur + 0.7); } } }
function pluck(n, t, v, out, type = 'triangle', dec = 0.5) { osc(type, mtof(n), t, dec, 0.12 * v, out, 0.003, 0.45); osc('sine', mtof(n + 12), t, dec * 0.6, 0.04 * v, out, 0.002, 0.45); }
function bell(n, t, v, out) { const f = mtof(n), o = ac.createOscillator(), m = ac.createOscillator(), mg = ac.createGain(), g = ac.createGain(); o.frequency.value = f; m.frequency.value = f * 3.5; mg.gain.setValueAtTime(f * 2, t); mg.gain.exponentialRampToValueAtTime(1, t + 1.2); m.connect(mg); mg.connect(o.frequency); env(g, t, 0.004, 0.08 * v, 1.6); o.connect(g); g.connect(out); const w = ac.createGain(); w.gain.value = 0.6; g.connect(w); w.connect(verb); o.start(t); m.start(t); o.stop(t + 1.8); m.stop(t + 1.8); }
function bass(n, t, dur, out) { const o = ac.createOscillator(), g = ac.createGain(), lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 420; o.type = 'triangle'; o.frequency.value = mtof(n); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.16, t + 0.02); g.gain.exponentialRampToValueAtTime(0.06, t + dur * 0.6); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); o.connect(lp); lp.connect(g); g.connect(out); o.start(t); o.stop(t + dur + 0.05); }
function kick(t, v, out) { const o = ac.createOscillator(), g = ac.createGain(); o.frequency.setValueAtTime(130, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.18); env(g, t, 0.003, 0.32 * v, 0.28); o.connect(g); g.connect(out); o.start(t); o.stop(t + 0.35); }
function hat(t, v, out) { noise(t, 0.05, 0.05 * v, 'highpass', 7000, 0.7, out, 0.05); }
function snare(t, v, out) { noise(t, 0.16, 0.1 * v, 'bandpass', 1800, 0.8, out, 0.3); osc('triangle', 190, t, 0.08, 0.06 * v, out, 0.002, 0.1); }
function tick(t, v, out) { osc('square', 2400, t, 0.02, 0.025 * v, out, 0.001, 0.1); noise(t, 0.02, 0.04 * v, 'highpass', 5000, 1, out, 0.05); }
function taiko(t, v, out) { const o = ac.createOscillator(), g = ac.createGain(); o.frequency.setValueAtTime(90, t); o.frequency.exponentialRampToValueAtTime(55, t + 0.3); env(g, t, 0.004, 0.28 * v, 0.5); o.connect(g); g.connect(out); const w = ac.createGain(); w.gain.value = 0.5; g.connect(w); w.connect(verb); o.start(t); o.stop(t + 0.6); noise(t, 0.08, 0.06 * v, 'lowpass', 600, 1, out, 0.3); }
// ---------- themes ----------
// chords as midi note sets; scale for melodies
const THEMES = [
  { bpm: 84, root: 50, chords: [[50, 57, 62, 66], [47, 54, 59, 62], [43, 50, 55, 59], [45, 52, 57, 61]], scale: [0, 2, 4, 6, 7, 9, 11], bright: 1400, inst: 'pluck', drums: 'soft', mel: 74 },   // D lydian meadow
  { bpm: 100, root: 45, chords: [[45, 52, 57, 60], [41, 48, 53, 57], [43, 50, 55, 59], [40, 47, 52, 56]], scale: [0, 2, 3, 5, 7, 9, 10], bright: 1100, inst: 'bell', drums: 'clock', mel: 69 },   // A dorian caves
  { bpm: 92, root: 40, chords: [[40, 47, 52, 55], [36, 43, 48, 52], [38, 45, 50, 53], [35, 42, 47, 50]], scale: [0, 2, 3, 5, 7, 8, 10], bright: 900, inst: 'pluckSq', drums: 'taiko', mel: 64 },   // E aeolian storm
  { bpm: 112, root: 48, chords: [[48, 55, 60, 64], [45, 52, 57, 60], [41, 48, 53, 57], [43, 50, 55, 59]], scale: [0, 2, 4, 5, 7, 9, 11], bright: 2000, inst: 'pluck', drums: 'full', mel: 72 },  // C major finale
  { bpm: 72, root: 50, chords: [[50, 57, 62, 66], [43, 50, 55, 59], [47, 54, 59, 62], [45, 52, 57, 61]], scale: [0, 2, 4, 6, 7, 9, 11], bright: 1000, inst: 'bell', drums: 'none', mel: 74 },   // title
];
let mus = null;
function rng(seed) { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }
export function playMusic(idx) {
  if (!audioInit()) return; if (mus && mus.idx === idx) return; stopMusic();
  const th = THEMES[idx]; const r = rng(idx * 977 + 13);
  // build a 2-bar motif per chord (16 eighth notes), varied on repeats
  const motif = []; for (let c = 0; c < 4; c++) { const bar = []; for (let i = 0; i < 16; i++) bar.push(r() < (i % 4 === 0 ? 0.75 : i % 2 === 0 ? 0.45 : 0.22) ? Math.floor(r() * 5) : -1); motif.push(bar); }
  const out = ac.createGain(); out.gain.value = 0; out.connect(musicBus); out.gain.setTargetAtTime(1, ac.currentTime, 1.2);
  mus = { idx, th, motif, out, step: 0, next: ac.currentTime + 0.12, timer: null, r };
  const spb = 60 / th.bpm / 2; // eighth note
  const sched = () => {
    if (!mus || mus.out !== out) return;
    while (mus.next < ac.currentTime + 0.25) { const t = mus.next, s = mus.step, bar = Math.floor(s / 16) % 8, ci = Math.floor(bar / 2) % 4, i = s % 16, ch = th.chords[ci];
      if (s % 32 === 0) pad(ch.map(n => n + 12), t, spb * 32, th.bright, out);
      if (i % 8 === 0) bass(ch[0] - 12, t, spb * 7, out); else if (th.drums !== 'none' && i % 8 === 6 && r() < 0.5) bass(ch[0] - 12 + 7, t, spb * 2, out);
      const m = motif[ci][i]; const phrase = Math.floor(s / 128) % 2;
      if (m >= 0 && !(phrase === 1 && i > 12)) { const deg = (m + (phrase ? 2 : 0)) % 7, oct = Math.floor((m + (phrase ? 2 : 0)) / 7); const note = th.root + 24 + th.scale[deg] + oct * 12; const nn = Math.max(th.mel - 10, Math.min(th.mel + 10, note));
        if (th.inst === 'bell') bell(nn, t, 0.8, out); else pluck(nn, t, 0.9, out, th.inst === 'pluckSq' ? 'square' : 'triangle', th.inst === 'pluckSq' ? 0.25 : 0.55); }
      if (i % 2 === 0 && r() < 0.35) pluck(ch[(i / 2) % 4] + 12, t, 0.35, out, 'sine', 0.4); // arpeggio sparkle
      const d = th.drums;
      if (d === 'soft') { if (i === 0 || i === 10) kick(t, 0.5, out); if (i % 4 === 2) hat(t, 0.5, out); }
      if (d === 'clock') { tick(t, i % 4 === 0 ? 1 : 0.5, out); if (i === 0 || i === 8) kick(t, 0.6, out); if (i === 4 || i === 12) noise(t, 0.08, 0.05, 'bandpass', 3200, 6, out, 0.2); }
      if (d === 'taiko') { if (i === 0 || i === 6 || i === 10) taiko(t, i ? 0.6 : 1, out); if (i % 2 === 1) hat(t, 0.35, out); }
      if (d === 'full') { if (i % 4 === 0) kick(t, 0.8, out); if (i === 4 || i === 12) snare(t, 0.8, out); hat(t, i % 2 ? 0.4 : 0.7, out); }
      mus.next += spb; mus.step++; }
    mus.timer = setTimeout(sched, 60);
  };
  sched();
}
export function stopMusic() { if (!mus) return; const m = mus; mus = null; clearTimeout(m.timer); try { m.out.gain.setTargetAtTime(0, ac.currentTime, 0.4); setTimeout(() => m.out.disconnect(), 2500); } catch (e) { } }
// ---------- SFX ----------
export function sfx(name, p = 1) {
  if (!ac || muted || ac.state !== 'running') return; const t = ac.currentTime + 0.005, o = sfxBus;
  switch (name) {
    case 'jump': osc('sine', 420, t, 0.16, 0.12, o, 0.004, 0.2).frequency.exponentialRampToValueAtTime(880, t + 0.12); noise(t, 0.12, 0.05, 'bandpass', 1800, 1.4, o, 0.1); break;
    case 'walljump': osc('triangle', 520, t, 0.14, 0.1, o, 0.003, 0.2).frequency.exponentialRampToValueAtTime(1100, t + 0.1); noise(t, 0.06, 0.08, 'highpass', 2500, 1, o, 0.1); break;
    case 'land': noise(t, 0.09, 0.08 * p, 'lowpass', 500, 1, o, 0.05); osc('sine', 120, t, 0.08, 0.1 * p, o, 0.002, 0); break;
    case 'step': noise(t, 0.035, 0.03, 'bandpass', 900 + Math.random() * 600, 2, o, 0); break;
    case 'dash': { const n = noise(t, 0.28, 0.16, 'bandpass', 600, 2, o, 0.3); n.f.frequency.exponentialRampToValueAtTime(4000, t + 0.2); osc('sawtooth', 300, t, 0.2, 0.03, o, 0.004, 0.2).frequency.exponentialRampToValueAtTime(900, t + 0.2); break; }
    case 'star': [0, 4, 7, 12, 16].forEach((d, i) => bell(84 + d, t + i * 0.06, 0.9, o)); break;
    case 'orb': [0, 7, 12].forEach((d, i) => osc('sine', mtof(81 + d), t + i * 0.05, 0.5, 0.08, o, 0.003, 0.6)); break;
    case 'door': noise(t, 0.9, 0.12, 'lowpass', 300, 1, o, 0.4); bell(69, t + 0.1, 0.8, o); bell(76, t + 0.3, 0.8, o); break;
    case 'checkpoint': [62, 66, 69, 74].forEach((n, i) => pluck(n, t + i * 0.07, 1.2, o, 'triangle', 0.8)); break;
    case 'lamp': noise(t, 0.4, 0.1, 'bandpass', 900, 0.7, o, 0.4); bell(79, t + 0.05, 0.7, o); break;
    case 'lampoff': osc('sine', 600, t, 0.3, 0.05, o, 0.01, 0.3).frequency.exponentialRampToValueAtTime(200, t + 0.3); break;
    case 'die': osc('triangle', 600, t, 0.5, 0.12, o, 0.005, 0.4).frequency.exponentialRampToValueAtTime(140, t + 0.45); noise(t, 0.35, 0.1, 'lowpass', 1200, 1, o, 0.3); break;
    case 'respawn': [0, 5, 9, 12].forEach((d, i) => osc('sine', mtof(72 + d), t + i * 0.05, 0.4, 0.06, o, 0.01, 0.6)); break;
    case 'bounce': osc('sine', 200, t, 0.3, 0.16, o, 0.003, 0.2).frequency.exponentialRampToValueAtTime(700, t + 0.2); break;
    case 'crumble': for (let i = 0; i < 4; i++) noise(t + i * 0.04, 0.07, 0.07, 'bandpass', 500 + Math.random() * 900, 3, o, 0.1); break;
    case 'creak': osc('sawtooth', 160, t, 0.18, 0.025, o, 0.03, 0.1).frequency.linearRampToValueAtTime(120, t + 0.18); break;
    case 'gust': { const n = noise(t, 2.2, 0.09, 'bandpass', 400, 0.8, o, 0.3); n.f.frequency.linearRampToValueAtTime(900, t + 1); n.g.gain.cancelScheduledValues(t); n.g.gain.setValueAtTime(0.0001, t); n.g.gain.linearRampToValueAtTime(0.1, t + 0.4); n.g.gain.linearRampToValueAtTime(0.0001, t + 2.2); break; }
    case 'thunder': { const n = noise(t + p, 2.6, 0.3, 'lowpass', 220, 0.7, o, 0.6); n.g.gain.cancelScheduledValues(t); n.g.gain.setValueAtTime(0.0001, t + p); n.g.gain.linearRampToValueAtTime(0.3, t + p + 0.08); n.g.gain.exponentialRampToValueAtTime(0.0001, t + p + 2.6); break; }
    case 'slam': osc('sine', 90, t, 0.3, 0.25 * p, o, 0.002, 0.2).frequency.exponentialRampToValueAtTime(40, t + 0.25); noise(t, 0.2, 0.15 * p, 'lowpass', 900, 1, o, 0.2); break;
    case 'grab': noise(t, 0.05, 0.06, 'bandpass', 1400, 2, o, 0); break;
    case 'win': [0, 4, 7, 12, 16, 19, 24].forEach((d, i) => { pluck(72 + d, t + i * 0.08, 1.2, o, 'triangle', 0.9); if (i % 2 === 0) bell(72 + d, t + i * 0.08, 0.5, o); }); pad([60, 64, 67, 72], t + 0.5, 1.6, 2000, o); break;
    case 'ui': osc('triangle', 880, t, 0.06, 0.06, o, 0.002, 0.1); break;
    case 'uiback': osc('triangle', 600, t, 0.07, 0.05, o, 0.002, 0.1); break;
    case 'tick': tick(t, 1.2, o); break;
    case 'glide': noise(t, 0.4, 0.04, 'bandpass', 700, 1, o, 0.2); break;
  }
}
