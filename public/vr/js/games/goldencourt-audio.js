// Golden Court — synthesized arena audio (WebAudio only, no files).
// sfx: squeak dribble swish clank board buzzer whistle cheer ooh horn tick meter perfect pick dunk
let ac = null, master = null, sfxBus = null, musicBus = null, crowdGain = null, crowdLvl = 0.1, vol = 0.8, musicOn = true;
let noiseBuf = null, musicTimer = 0, musicStep = 0, musicNext = 0, musicMode = 0;

export function audioInit() {
  if (ac) { if (ac.state === 'suspended') ac.resume(); return; }
  try { ac = new (window.AudioContext || window.webkitAudioContext)(); } catch { return; }
  master = ac.createGain(); master.gain.value = vol;
  const comp = ac.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 4;
  master.connect(comp); comp.connect(ac.destination);
  sfxBus = ac.createGain(); sfxBus.connect(master);
  musicBus = ac.createGain(); musicBus.gain.value = 0.32; musicBus.connect(master);
  // pink-ish noise buffer
  const n = ac.sampleRate * 2; noiseBuf = ac.createBuffer(1, n, ac.sampleRate);
  const d = noiseBuf.getChannelData(0); let b0 = 0, b1 = 0, b2 = 0;
  for (let i = 0; i < n; i++) { const w = Math.random() * 2 - 1; b0 = 0.997 * b0 + w * 0.029; b1 = 0.985 * b1 + w * 0.032; b2 = 0.95 * b2 + w * 0.048; d[i] = (b0 + b1 + b2 + w * 0.05) * 0.9; }
  // crowd bed: noise through two vowel-ish formant bands, slowly breathing
  const src = ac.createBufferSource(); src.buffer = noiseBuf; src.loop = true;
  const f1 = ac.createBiquadFilter(); f1.type = 'bandpass'; f1.frequency.value = 520; f1.Q.value = 0.9;
  const f2 = ac.createBiquadFilter(); f2.type = 'bandpass'; f2.frequency.value = 1300; f2.Q.value = 1.4;
  const mix = ac.createGain(); crowdGain = ac.createGain(); crowdGain.gain.value = 0;
  src.connect(f1); src.connect(f2); f1.connect(mix); f2.connect(mix); mix.connect(crowdGain); crowdGain.connect(master);
  const lfo = ac.createOscillator(); lfo.frequency.value = 0.23; const lg = ac.createGain(); lg.gain.value = 140; lfo.connect(lg); lg.connect(f1.frequency); lfo.start();
  src.start();
  crowdGain.gain.setTargetAtTime(crowdLvl, ac.currentTime, 0.8);
  if (ac.state === 'suspended') ac.resume();
}
export function setVolume(v) { vol = v; if (master) master.gain.setTargetAtTime(v, ac.currentTime, 0.05); }
export function setMusic(on) { musicOn = on; if (musicBus) musicBus.gain.setTargetAtTime(on ? 0.32 : 0, ac.currentTime, 0.1); }
export function crowdBase(l) { crowdLvl = l; if (crowdGain) crowdGain.gain.setTargetAtTime(l, ac.currentTime, 0.6); }
export function crowdSwell(amt = 1, dur = 2) {
  if (!ac) return; const t = ac.currentTime, g = crowdGain.gain;
  g.cancelScheduledValues(t); g.setValueAtTime(g.value, t); g.linearRampToValueAtTime(crowdLvl + 0.35 * amt, t + 0.25);
  g.setTargetAtTime(crowdLvl, t + 0.25 + dur * 0.4, dur * 0.35);
  if (amt > 0.6) cheer(amt);
}

const now = () => ac.currentTime;
function env(g, t, a, peak, d) { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d); }
function osc(type, f, t, dur, peak, dest = sfxBus, a = 0.004) { const o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); env(g, t, a, peak, dur); o.connect(g); g.connect(dest); o.start(t); o.stop(t + a + dur + 0.05); return o; }
function noise(t, dur, peak, type, f, q = 1, dest = sfxBus, a = 0.004) {
  const s = ac.createBufferSource(); s.buffer = noiseBuf; s.playbackRate.value = 1 + Math.random() * 0.3;
  const fl = ac.createBiquadFilter(); fl.type = type; fl.frequency.setValueAtTime(f, t); fl.Q.value = q; const g = ac.createGain(); env(g, t, a, peak, dur);
  s.connect(fl); fl.connect(g); g.connect(dest); s.start(t, Math.random()); s.stop(t + a + dur + 0.05); return fl;
}
function cheer(amt) {
  const t = now();
  for (let i = 0; i < 3; i++) { const f = noise(t + i * 0.05, 1.4 + amt, 0.12 * amt, 'bandpass', 700 + i * 450, 3, master, 0.15); f.frequency.linearRampToValueAtTime(900 + i * 500, t + 0.6); }
  for (let i = 0; i < 6; i++) { const o = osc('sawtooth', 300 + Math.random() * 500, t + Math.random() * 0.4, 0.5, 0.008 * amt, master, 0.1); o.frequency.linearRampToValueAtTime(380 + Math.random() * 600, t + 0.6); }
}

export function sfx(name, p = 1) {
  if (!ac || ac.state !== 'running') return;
  const t = now();
  switch (name) {
    case 'squeak': { const f0 = 1700 + Math.random() * 900; const o = osc('sine', f0, t, 0.09, 0.05 * p); o.frequency.exponentialRampToValueAtTime(f0 * 1.6, t + 0.07);
      const m = ac.createOscillator(), mg = ac.createGain(); m.frequency.value = 95; mg.gain.value = 260; m.connect(mg); mg.connect(o.frequency); m.start(t); m.stop(t + 0.12); break; }
    case 'dribble': { const o = osc('sine', 120, t, 0.13, 0.32 * p); o.frequency.exponentialRampToValueAtTime(52, t + 0.12); noise(t, 0.04, 0.08 * p, 'lowpass', 900); break; }
    case 'swish': { const f = noise(t, 0.38, 0.22 * p, 'bandpass', 2600, 1.2, sfxBus, 0.03); f.frequency.exponentialRampToValueAtTime(5200, t + 0.3); noise(t + 0.05, 0.25, 0.08 * p, 'highpass', 6000); break; }
    case 'clank': { [523, 1117, 1691, 2389, 3150].forEach((f, i) => osc(i % 2 ? 'triangle' : 'sine', f * (0.97 + Math.random() * 0.06), t, 0.5 - i * 0.06, 0.09 * p / (1 + i * 0.4)));
      noise(t, 0.05, 0.15 * p, 'bandpass', 1800, 2); break; }
    case 'board': { const o = osc('sine', 180, t, 0.18, 0.3 * p); o.frequency.exponentialRampToValueAtTime(90, t + 0.16); noise(t, 0.08, 0.18 * p, 'bandpass', 700, 1.5); osc('triangle', 1400, t, 0.12, 0.03 * p); break; }
    case 'buzzer': { [220, 223, 330].forEach(f => { const o = osc('sawtooth', f, t, 1.0, 0.09, sfxBus, 0.02); }); noise(t, 1, 0.03, 'lowpass', 1200, 1, sfxBus, 0.02); break; }
    case 'whistle': { const o = osc('sine', 2900, t, 0.42, 0.12, sfxBus, 0.01); const m = ac.createOscillator(), mg = ac.createGain(); m.frequency.value = 38; mg.gain.value = 140; m.connect(mg); mg.connect(o.frequency); m.start(t); m.stop(t + 0.5); break; }
    case 'cheer': crowdSwell(p, 2.5); break;
    case 'ooh': { const f = noise(t, 1.1, 0.12 * p, 'bandpass', 900, 4, master, 0.12); f.frequency.exponentialRampToValueAtTime(420, t + 1); break; }
    case 'horn': { [196, 247, 294].forEach(f => osc('square', f, t, 0.7, 0.05, sfxBus, 0.03)); break; }
    case 'tick': osc('square', 1500, t, 0.03, 0.03 * p); break;
    case 'meter': osc('sine', 500 + 900 * p, t, 0.05, 0.02); break;
    case 'perfect': { [880, 1320, 1760].forEach((f, i) => osc('sine', f, t + i * 0.05, 0.2, 0.06)); break; }
    case 'pick': { osc('triangle', 300, t, 0.06, 0.08); noise(t, 0.04, 0.05, 'lowpass', 700); break; }
    case 'dunk': { const o = osc('sine', 90, t, 0.4, 0.5); o.frequency.exponentialRampToValueAtTime(40, t + 0.35); sfx('clank', 1.3); noise(t, 0.3, 0.25, 'lowpass', 400); break; }
    case 'select': osc('triangle', 660, t, 0.07, 0.07); osc('triangle', 990, t + 0.05, 0.07, 0.05); break;
    case 'block': { noise(t, 0.12, 0.3, 'lowpass', 600); osc('sine', 140, t, 0.15, 0.3); break; }
  }
}

// --- light procedural music (title / timeouts): kick, snare, hats, bass, warm chords ---
const CH = [[57, 60, 64, 67], [53, 57, 60, 64], [55, 59, 62, 65], [52, 55, 59, 62]];
const mt = n => 440 * Math.pow(2, (n - 69) / 12);
function musicTick() {
  if (!ac || !musicMode) return;
  while (musicNext < ac.currentTime + 0.25) {
    const s = musicStep % 16, bar = Math.floor(musicStep / 16) % 4, t = musicNext, ch = CH[bar];
    const lvl = musicMode === 2 ? 0.55 : 1;
    if (s % 8 === 0 || s === 11) { const o = osc('sine', 130, t, 0.22, 0.5 * lvl, musicBus); o.frequency.exponentialRampToValueAtTime(45, t + 0.18); }
    if (s % 8 === 4) { noise(t, 0.16, 0.22 * lvl, 'bandpass', 1900, 0.8, musicBus); osc('triangle', 200, t, 0.08, 0.1 * lvl, musicBus); }
    if (s % 2 === 0) noise(t, 0.03, (s % 4 === 2 ? 0.07 : 0.035) * lvl, 'highpass', 8000, 1, musicBus);
    if (s % 4 === 0 || s === 7 || s === 14) osc('triangle', mt(ch[0] - 24), t, 0.22, 0.2 * lvl, musicBus, 0.01);
    if (s === 0 || s === 10) ch.forEach((n, i) => osc('sine', mt(n), t + i * 0.012, 0.9, 0.025 * lvl, musicBus, 0.04));
    if (musicMode === 1 && (s === 3 || s === 6 || s === 13)) osc('square', mt(ch[(s >> 1) % 4] + 12), t, 0.1, 0.012, musicBus);
    musicStep++; musicNext += 60 / 92 / 4;
  }
}
export function music(mode) { // 0 off, 1 title, 2 soft in-game
  musicMode = mode; if (!ac) return;
  if (mode && !musicTimer) { musicNext = ac.currentTime + 0.05; musicTimer = setInterval(musicTick, 90); }
  if (!mode && musicTimer) { clearInterval(musicTimer); musicTimer = 0; }
}
