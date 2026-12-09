// Searching — original procedural audio: per-world synth pads + arpeggios, space ambience, and SFX (rifts, zaps, robots). WebAudio only.
let ac = null, master, music, sfx, amb, rev, noiseBuf, timer = null, mood = 0, vol = 0.8, musicOn = true, tension = 0, humG = null;
const mtof = m => 440 * Math.pow(2, (m - 69) / 12);
// per world: 4 chords [root, intervals...], scale for arps, tempo (arp step seconds), filter
const MOODS = [
  { ch: [[45, 0, 7, 12, 15, 19], [41, 0, 7, 12, 16, 19], [43, 0, 7, 11, 14, 19], [40, 0, 7, 12, 15, 22]], sc: [0, 2, 3, 7, 10], st: 0.36, lp: 900 }, // 0 Hollowmere — wistful A minor
  { ch: [[50, 0, 7, 12, 16, 21], [47, 0, 7, 12, 15, 19], [45, 0, 7, 12, 16, 23], [43, 0, 7, 14, 16, 19]], sc: [0, 2, 4, 7, 9], st: 0.3, lp: 1600 }, // 1 Glasswater — bright D
  { ch: [[40, 0, 7, 12, 15, 18], [41, 0, 7, 13, 16, 19], [40, 0, 7, 12, 15, 22], [38, 0, 7, 12, 17, 20]], sc: [0, 1, 4, 5, 7, 8], st: 0.28, lp: 1100 }, // 2 Ember Dunes — phrygian E
  { ch: [[47, 0, 7, 12, 14, 19], [43, 0, 7, 12, 16, 21], [45, 0, 7, 12, 15, 19], [42, 0, 7, 10, 15, 19]], sc: [0, 2, 3, 7, 9], st: 0.42, lp: 2000 }, // 3 Frostspire — crystalline B
  { ch: [[48, 0, 7, 10, 15, 19], [46, 0, 7, 12, 16, 19], [44, 0, 7, 12, 15, 22], [43, 0, 7, 10, 14, 17]], sc: [0, 3, 5, 7, 10], st: 0.2, lp: 2400 }, // 4 Neon Bazaar — synthwave C minor
  { ch: [[38, 0, 7, 12, 13, 19], [39, 0, 6, 12, 15, 18], [36, 0, 7, 12, 15, 20], [37, 0, 7, 13, 16, 19]], sc: [0, 1, 3, 6, 7], st: 0.24, lp: 800 }, // 5 Hollow Star — dark
  { ch: [[43, 0, 7, 12, 16, 19], [40, 0, 7, 12, 15, 19], [36, 0, 7, 12, 16, 21], [38, 0, 7, 12, 14, 17]], sc: [0, 2, 4, 7, 9], st: 0.4, lp: 1400 }, // 6 The Kettle (ship hub) — warm G
];
export function audioInit() {
  if (ac) { if (ac.state === 'suspended') ac.resume(); return; }
  try { ac = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return; }
  master = ac.createGain(); master.gain.value = vol; master.connect(ac.destination);
  const comp = ac.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 3; comp.connect(master);
  music = ac.createGain(); music.gain.value = musicOn ? 0.4 : 0; music.connect(comp);
  sfx = ac.createGain(); sfx.gain.value = 0.8; sfx.connect(comp);
  amb = ac.createGain(); amb.gain.value = 0.5; amb.connect(comp);
  rev = ac.createConvolver(); const len = ac.sampleRate * 3.5, ir = ac.createBuffer(2, len, ac.sampleRate);
  for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.4); }
  rev.buffer = ir; const rg = ac.createGain(); rg.gain.value = 0.6; rev.connect(rg); rg.connect(comp);
  noiseBuf = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate); const nd = noiseBuf.getChannelData(0); let b = 0; for (let i = 0; i < nd.length; i++) { const w = Math.random() * 2 - 1; b = (b + 0.02 * w) / 1.02; nd[i] = w * 0.5 + b * 3; }
  // soft space wind bed
  const s = ac.createBufferSource(); s.buffer = noiseBuf; s.loop = true; const fl = ac.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.value = 320; humG = ac.createGain(); humG.gain.value = 0.12; s.connect(fl); fl.connect(humG); humG.connect(amb); s.start();
  timer = setInterval(tick, 120);
}
export function setVolume(v) { vol = v; if (master) master.gain.setTargetAtTime(v, ac.currentTime, 0.1); }
export function setMusic(on) { musicOn = on; if (music) music.gain.setTargetAtTime(on ? 0.4 : 0, ac.currentTime, 0.3); }
export function setMood(m) { if (m === mood) return; mood = Math.max(0, Math.min(MOODS.length - 1, m | 0)); nextChord = 0; }
export function setTension(x) { tension = Math.max(0, Math.min(1, x)); }
export function setWind(x) { if (humG) humG.gain.setTargetAtTime(0.05 + x * 0.25, ac.currentTime, 0.8); }
export function suspend(on) { if (!ac) return; on ? ac.suspend() : ac.resume(); }
function env(g, t, a, peak, d) { g.gain.cancelScheduledValues(t); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d); }
function osc(type, f, t, dur, dest, peak = 0.2, a = 0.01, detune = 0, pan = 0) {
  const o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); o.detune.value = detune;
  let out = g; if (pan && ac.createStereoPanner) { const p = ac.createStereoPanner(); p.pan.value = pan; g.connect(p); out = p; }
  o.connect(g); out.connect(dest); env(g, t, a, peak, dur); o.start(t); o.stop(t + a + dur + 0.05); return o;
}
function noiseHit(t, f, q, dur, peak, type = 'bandpass', dest = sfx) { const s = ac.createBufferSource(); s.buffer = noiseBuf; const fl = ac.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q; const g = ac.createGain(); s.connect(fl); fl.connect(g); g.connect(dest); env(g, t, 0.005, peak, dur); s.start(t, Math.random()); s.stop(t + dur + 0.05); return fl; }
let nextChord = 0, ci = 0, nextArp = 0, ai = 0, nextBeat = 0, bi = 0, nextStar = 0;
function tick() {
  if (!ac || ac.state !== 'running') return; const t = ac.currentTime, M = MOODS[mood];
  if (t > nextChord - 0.3) {
    const ch = M.ch[ci++ % 4], root = ch[0], st = Math.max(t, nextChord);
    for (let i = 1; i < ch.length; i++) { const f = mtof(root + ch[i]);
      for (const dt of [-9, 9]) { const o = ac.createOscillator(), g = ac.createGain(), lp = ac.createBiquadFilter(); o.type = i < 3 ? 'triangle' : 'sawtooth'; o.frequency.value = f; o.detune.value = dt; lp.type = 'lowpass'; lp.frequency.setValueAtTime(M.lp * 0.6, st); lp.frequency.linearRampToValueAtTime(M.lp, st + 4); lp.frequency.linearRampToValueAtTime(M.lp * 0.6, st + 8); lp.Q.value = 0.6;
        o.connect(lp); lp.connect(g); g.connect(music); g.connect(rev); const pk = i < 3 ? 0.045 : 0.018;
        g.gain.setValueAtTime(0.0001, st); g.gain.exponentialRampToValueAtTime(pk, st + 2.2); g.gain.setValueAtTime(pk, st + 6.6); g.gain.exponentialRampToValueAtTime(0.0001, st + 10); o.start(st); o.stop(st + 10.1); } }
    osc('sine', mtof(root - 12), st, 8, music, 0.1, 1.2);
    nextChord = st + 8;
  }
  if (t > nextArp) { // gentle arpeggio, sparser when calm
    const ch = M.ch[(ci + 3) % 4], sc = M.sc; const step = ai++ % 8; const deg = [0, 2, 1, 3, 2, 4, 3, 1][step];
    const m = ch[0] + 24 + sc[deg % sc.length] + (deg >= sc.length ? 12 : 0);
    if (Math.random() < 0.55 + tension * 0.4) { const pan = Math.sin(ai * 0.7) * 0.5; osc('triangle', mtof(m), t + 0.02, 0.5, music, 0.035, 0.004, 0, pan); osc('sine', mtof(m + 12), t + 0.02, 0.35, rev, 0.015, 0.004); }
    nextArp = t + M.st;
  }
  if (tension > 0.25 && t > nextBeat) { // soft pulse when danger is near (enemies / boss)
    const k = bi++ % 4; if (k === 0 || k === 2) { const o = osc('sine', 95, t, 0.25, music, 0.18 * tension, 0.003); o.frequency.exponentialRampToValueAtTime(42, t + 0.2); }
    if (k === 1 || k === 3) noiseHit(t, 6000, 1, 0.04, 0.05 * tension, 'highpass', music);
    nextBeat = t + M.st * 1.5;
  }
  if (t > nextStar) { // distant twinkles
    const f = 2400 + Math.random() * 2600; osc('sine', f, t, 0.6, rev, 0.012, 0.2, 0, Math.random() * 1.6 - 0.8); nextStar = t + 1.5 + Math.random() * 4;
  }
}
export const SFX = {
  step(s) { if (!ac) return; const t = ac.currentTime; noiseHit(t, s === 'metal' ? 2600 + Math.random() * 600 : s === 'sand' ? 500 : 1300 + Math.random() * 500, s === 'metal' ? 4 : 1.3, 0.05, s === 'metal' ? 0.1 : 0.1); if (s === 'metal') osc('triangle', 900 + Math.random() * 200, t, 0.05, sfx, 0.02, 0.002); },
  jump() { if (!ac) return; const t = ac.currentTime; const f = noiseHit(t, 600, 0.8, 0.16, 0.1); f.frequency.exponentialRampToValueAtTime(1800, t + 0.14); },
  djump() { if (!ac) return; const t = ac.currentTime; const o = osc('sine', 500, t, 0.25, sfx, 0.1, 0.005); o.frequency.exponentialRampToValueAtTime(1400, t + 0.2); noiseHit(t, 3000, 2, 0.15, 0.06); },
  land(i) { if (!ac) return; const t = ac.currentTime; noiseHit(t, 280, 0.7, 0.12, Math.min(0.38, 0.08 + i * 0.1), 'lowpass'); },
  rift(c) { if (!ac) return; const t = ac.currentTime; const base = c ? 330 : 220; // c=0 orange, 1 violet
    const o = osc('sawtooth', base, t, 0.5, sfx, 0.06, 0.01); o.frequency.exponentialRampToValueAtTime(base * 3, t + 0.35);
    const f = noiseHit(t, 400, 3, 0.55, 0.18); f.frequency.exponentialRampToValueAtTime(5000, t + 0.4);
    [0, 7, 12].forEach((s, i) => osc('sine', mtof((c ? 76 : 72) + s), t + 0.08 + i * 0.05, 0.6, rev, 0.05, 0.004)); },
  through() { if (!ac) return; const t = ac.currentTime; const f = noiseHit(t, 3000, 1.5, 0.5, 0.3); f.frequency.exponentialRampToValueAtTime(300, t + 0.45); const o = osc('sine', 1200, t, 0.4, sfx, 0.08, 0.01); o.frequency.exponentialRampToValueAtTime(200, t + 0.35); },
  fizzle() { if (!ac) return; const t = ac.currentTime; const o = osc('square', 300, t, 0.15, sfx, 0.05, 0.003); o.frequency.exponentialRampToValueAtTime(90, t + 0.14); noiseHit(t, 2000, 2, 0.12, 0.08); },
  zap() { if (!ac) return; const t = ac.currentTime; const o = osc('square', 1800, t, 0.18, sfx, 0.06, 0.002); o.frequency.exponentialRampToValueAtTime(220, t + 0.16); noiseHit(t, 5000, 1, 0.1, 0.08, 'highpass'); },
  bonk() { if (!ac) return; const t = ac.currentTime; const o = osc('sine', 700, t, 0.3, sfx, 0.16, 0.003); o.frequency.exponentialRampToValueAtTime(160, t + 0.28); for (let i = 0; i < 4; i++) osc('triangle', 1500 + i * 400, t + 0.05 + i * 0.05, 0.08, sfx, 0.03, 0.002); },
  clue() { if (!ac) return; const t = ac.currentTime; [0, 4, 7, 11, 14].forEach((s, i) => { osc('sine', mtof(76 + s), t + i * 0.06, 1.2, sfx, 0.1, 0.004); osc('sine', mtof(88 + s), t + i * 0.06, 0.6, rev, 0.04, 0.004); }); },
  part() { if (!ac) return; const t = ac.currentTime; osc('triangle', mtof(79), t, 0.2, sfx, 0.1, 0.003); osc('triangle', mtof(86), t + 0.08, 0.35, sfx, 0.1, 0.003); },
  beacon() { if (!ac) return; const t = ac.currentTime; [0, 7, 12, 19].forEach((s, i) => osc('triangle', mtof(60 + s), t + i * 0.1, 1.6, sfx, 0.07, 0.05)); },
  solve() { if (!ac) return; const t = ac.currentTime; [0, 4, 7, 12, 16].forEach((s, i) => osc('triangle', mtof(60 + s), t + i * 0.11, 2, sfx, 0.07, 0.2)); osc('sine', mtof(84), t + 0.55, 2, rev, 0.06, 0.01); },
  door() { if (!ac) return; const t = ac.currentTime; const f = noiseHit(t, 200, 1, 1.0, 0.3, 'lowpass'); f.frequency.linearRampToValueAtTime(600, t + 0.9); osc('sine', 60, t, 0.9, sfx, 0.15, 0.1); },
  click() { if (!ac) return; const t = ac.currentTime; osc('square', 1200, t, 0.03, sfx, 0.05, 0.001); osc('sine', 300, t, 0.08, sfx, 0.1, 0.002); },
  grab() { if (!ac) return; const t = ac.currentTime; noiseHit(t, 900, 2, 0.08, 0.15); osc('sine', 200, t, 0.1, sfx, 0.12, 0.003); },
  hurt() { if (!ac) return; const t = ac.currentTime; const o = osc('sawtooth', 400, t, 0.3, sfx, 0.1, 0.003); o.frequency.exponentialRampToValueAtTime(120, t + 0.28); noiseHit(t, 500, 1, 0.2, 0.2, 'lowpass'); },
  talk(pitch = 1) { if (!ac) return; const t = ac.currentTime; for (let i = 0; i < 3; i++) osc('triangle', (420 + Math.random() * 180) * pitch, t + i * 0.06, 0.05, sfx, 0.035, 0.004); },
  beep() { if (!ac) return; const t = ac.currentTime; osc('sine', 1400, t, 0.06, sfx, 0.06, 0.002); osc('sine', 1900, t + 0.08, 0.08, sfx, 0.06, 0.002); },
  hum() { if (!ac) return; const t = ac.currentTime; osc('sawtooth', 70, t, 0.4, sfx, 0.03, 0.1); },
  boom() { if (!ac) return; const t = ac.currentTime; noiseHit(t, 160, 0.6, 1.1, 0.55, 'lowpass'); const o = osc('sine', 90, t, 0.9, sfx, 0.35, 0.005); o.frequency.exponentialRampToValueAtTime(30, t + 0.8); },
  charge() { if (!ac) return; const t = ac.currentTime; const o = osc('sawtooth', 120, t, 1.1, sfx, 0.07, 0.6); o.frequency.exponentialRampToValueAtTime(700, t + 1.1); },
  win() { if (!ac) return; const t = ac.currentTime; [0, 4, 7, 12, 7, 12, 16, 19].forEach((s, i) => { osc('triangle', mtof(64 + s), t + i * 0.13, 0.7, sfx, 0.09, 0.005); osc('sine', mtof(76 + s), t + i * 0.13, 0.5, rev, 0.04, 0.005); }); },
  warp() { if (!ac) return; const t = ac.currentTime; const o = osc('sawtooth', 80, t, 2.4, sfx, 0.08, 0.3); o.frequency.exponentialRampToValueAtTime(1600, t + 2.2); const f = noiseHit(t, 200, 2, 2.5, 0.25); f.frequency.exponentialRampToValueAtTime(7000, t + 2.3); },
  snap() { if (!ac) return; const t = ac.currentTime; noiseHit(t, 3000, 0.8, 0.06, 0.3); noiseHit(t + 0.08, 2000, 0.8, 0.05, 0.2); },
};
