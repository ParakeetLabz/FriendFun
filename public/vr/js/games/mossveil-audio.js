// Mossveil — original procedural audio: ambient pad music (per-chapter harmony), harp-like melody, birds / crickets / owls,
// water + wind beds, and SFX. All WebAudio, no assets.
let ac = null, master, music, sfx, amb, rev, waterG, windG, noiseBuf, timer = null, mood = 0, vol = 0.8, musicOn = true;
const HARM = [ // [root midi, chord intervals...] per chapter, 4 chords each
  [[50, 0, 7, 12, 16, 21], [47, 0, 7, 12, 15, 19], [43, 0, 7, 11, 16, 19], [45, 0, 7, 12, 14, 17]], // D lydian-ish warm
  [[45, 0, 7, 12, 15, 19], [41, 0, 7, 12, 16, 21], [48, 0, 7, 11, 16, 19], [43, 0, 7, 14, 17, 21]], // A minor, misty
  [[38, 0, 7, 12, 15, 22], [41, 0, 7, 12, 15, 19], [36, 0, 7, 14, 15, 19], [43, 0, 5, 12, 15, 19]], // D minor, night
  [[52, 0, 7, 12, 16, 23], [49, 0, 7, 12, 15, 19], [45, 0, 7, 11, 16, 19], [47, 0, 7, 12, 16, 21]], // E major, golden
];
const SCALE = [[0, 2, 4, 7, 9, 11], [0, 2, 3, 7, 8, 10], [0, 2, 3, 5, 7, 10], [0, 2, 4, 7, 9, 11]];
const mtof = m => 440 * Math.pow(2, (m - 69) / 12);
export function audioInit() {
  if (ac) { if (ac.state === 'suspended') ac.resume(); return; }
  try { ac = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return; }
  master = ac.createGain(); master.gain.value = vol; master.connect(ac.destination);
  const comp = ac.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 3; comp.connect(master);
  music = ac.createGain(); music.gain.value = musicOn ? 0.42 : 0; music.connect(comp);
  sfx = ac.createGain(); sfx.gain.value = 0.8; sfx.connect(comp);
  amb = ac.createGain(); amb.gain.value = 0.55; amb.connect(comp);
  // reverb
  rev = ac.createConvolver(); const len = ac.sampleRate * 3.2, ir = ac.createBuffer(2, len, ac.sampleRate);
  for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.6); }
  rev.buffer = ir; const rg = ac.createGain(); rg.gain.value = 0.55; rev.connect(rg); rg.connect(comp);
  // noise
  noiseBuf = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate); const nd = noiseBuf.getChannelData(0); let b = 0; for (let i = 0; i < nd.length; i++) { const w = Math.random() * 2 - 1; b = (b + 0.02 * w) / 1.02; nd[i] = w * 0.5 + b * 3; }
  const bed = (f, q, type) => { const s = ac.createBufferSource(); s.buffer = noiseBuf; s.loop = true; const fl = ac.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q; const g = ac.createGain(); g.gain.value = 0; s.connect(fl); fl.connect(g); g.connect(amb); s.start(); return g; };
  waterG = bed(900, 0.5, 'bandpass'); windG = bed(380, 0.7, 'lowpass');
  timer = setInterval(tick, 200);
}
export function setVolume(v) { vol = v; if (master) master.gain.setTargetAtTime(v, ac.currentTime, 0.1); }
export function setMusic(on) { musicOn = on; if (music) music.gain.setTargetAtTime(on ? 0.42 : 0, ac.currentTime, 0.3); }
export function setMood(m) { mood = m; nextChord = 0; }
export function setWater(x) { if (waterG) waterG.gain.setTargetAtTime(Math.min(1, x) * 0.5, ac.currentTime, 0.4); }
export function setWind(x) { if (windG) windG.gain.setTargetAtTime(x * 0.25, ac.currentTime, 0.8); }
export function suspend(on) { if (!ac) return; on ? ac.suspend() : ac.resume(); }
function env(g, t, a, peak, d) { g.gain.cancelScheduledValues(t); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d); }
function osc(type, f, t, dur, dest, peak = 0.2, a = 0.01, detune = 0, pan = 0) {
  const o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); o.detune.value = detune;
  let out = g; if (pan && ac.createStereoPanner) { const p = ac.createStereoPanner(); p.pan.value = pan; g.connect(p); out = p; }
  o.connect(g); out.connect(dest); env(g, t, a, peak, dur); o.start(t); o.stop(t + a + dur + 0.05); return o;
}
let nextChord = 0, ci = 0, nextNote = 0, nextBird = 0, nextNight = 0;
function tick() {
  if (!ac || ac.state !== 'running') return; const t = ac.currentTime;
  if (t > nextChord - 0.3) { // pad chord, 8 s each, long attack/release
    const ch = HARM[mood][ci++ % 4], root = ch[0], st = Math.max(t, nextChord);
    for (let i = 1; i < ch.length; i++) { const f = mtof(root + ch[i]);
      for (const dt of [-7, 7]) { const o = ac.createOscillator(), g = ac.createGain(), lp = ac.createBiquadFilter(); o.type = i < 3 ? 'triangle' : 'sawtooth'; o.frequency.value = f; o.detune.value = dt; lp.type = 'lowpass'; lp.frequency.value = mood === 2 ? 600 : 1100; lp.Q.value = 0.4;
        o.connect(lp); lp.connect(g); g.connect(music); g.connect(rev); const pk = (i < 3 ? 0.05 : 0.022) * (mood === 2 ? 0.8 : 1);
        g.gain.setValueAtTime(0.0001, st); g.gain.exponentialRampToValueAtTime(pk, st + 2.6); g.gain.setValueAtTime(pk, st + 6.5); g.gain.exponentialRampToValueAtTime(0.0001, st + 10.5); o.start(st); o.stop(st + 10.6); } }
    osc('sine', mtof(root - 12), st, 8, music, 0.09, 1.5);
    nextChord = st + 8;
  }
  if (t > nextNote) { // harp-like melody notes, sparse
    const ch = HARM[mood][(ci + 3) % 4], sc = SCALE[mood]; const m = ch[0] + 24 + sc[Math.random() * sc.length | 0] + (Math.random() < 0.3 ? 12 : 0);
    const f = mtof(m), pan = Math.random() * 0.8 - 0.4;
    osc('triangle', f, t + 0.05, 2.4, music, 0.05, 0.005, 0, pan); const o2 = osc('sine', f * 2, t + 0.05, 1.2, rev, 0.025, 0.005);
    nextNote = t + (Math.random() < 0.25 ? 0.25 : 0.7 + Math.random() * 1.8) * (mood === 2 ? 1.5 : 1);
  }
  if (mood !== 2 && t > nextBird) { bird(t + Math.random() * 0.3); nextBird = t + 2 + Math.random() * 6; }
  if ((mood === 2 || mood === 3) && t > nextNight) { if (mood === 2 && Math.random() < 0.25) owl(t); else crickets(t); nextNight = t + 1.5 + Math.random() * 3; }
}
function bird(t) {
  const pan = Math.random() * 1.6 - 0.8, base = 2200 + Math.random() * 2400, n = 2 + (Math.random() * 5 | 0), kind = Math.random();
  for (let i = 0; i < n; i++) { const st = t + i * (0.09 + Math.random() * 0.06); const o = ac.createOscillator(), g = ac.createGain(), p = ac.createStereoPanner ? ac.createStereoPanner() : null;
    o.type = 'sine'; const f0 = base * (kind < 0.5 ? 1 + i * 0.05 : 1.2 - i * 0.04); o.frequency.setValueAtTime(f0, st); o.frequency.exponentialRampToValueAtTime(f0 * (kind < 0.5 ? 1.35 : 0.7), st + 0.07);
    o.connect(g); if (p) { p.pan.value = pan; g.connect(p); p.connect(amb); p.connect(rev); } else g.connect(amb); env(g, st, 0.01, 0.05, 0.08); o.start(st); o.stop(st + 0.12); }
}
function crickets(t) { const f = 4300 + Math.random() * 400, pan = Math.random() * 1.4 - 0.7; for (let i = 0; i < 6; i++) osc('square', f, t + i * 0.045, 0.02, amb, 0.006, 0.003, 0, pan); }
function owl(t) { for (const [d, f] of [[0, 380], [0.42, 360], [0.62, 340]]) { const o = osc('sine', f, t + d, 0.28, amb, 0.06, 0.06); o.frequency.exponentialRampToValueAtTime(f * 0.93, t + d + 0.3); } }
function noiseHit(t, f, q, dur, peak, type = 'bandpass', dest = sfx) { const s = ac.createBufferSource(); s.buffer = noiseBuf; const fl = ac.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q; const g = ac.createGain(); s.connect(fl); fl.connect(g); g.connect(dest); env(g, t, 0.005, peak, dur); s.start(t, Math.random()); s.stop(t + dur + 0.05); return fl; }
export const SFX = {
  step(surface) { if (!ac) return; const t = ac.currentTime; noiseHit(t, surface === 'stone' ? 1800 + Math.random() * 600 : 700 + Math.random() * 400, surface === 'stone' ? 2.5 : 1.2, 0.06, surface === 'stone' ? 0.16 : 0.12); },
  jump() { if (!ac) return; const t = ac.currentTime; const f = noiseHit(t, 600, 0.8, 0.18, 0.12); f.frequency.exponentialRampToValueAtTime(1800, t + 0.15); },
  land(i) { if (!ac) return; const t = ac.currentTime; noiseHit(t, 300, 0.7, 0.12, Math.min(0.4, 0.1 + i * 0.1), 'lowpass'); },
  glyph() { if (!ac) return; const t = ac.currentTime, base = 72 + [0, 2, 4][Math.random() * 3 | 0]; [0, 4, 7, 12, 16].forEach((s, i) => { osc('sine', mtof(base + s), t + i * 0.07, 1.4, sfx, 0.12, 0.004); osc('sine', mtof(base + s) * 2.01, t + i * 0.07, 0.7, rev, 0.05, 0.004); }); },
  solve() { if (!ac) return; const t = ac.currentTime; [0, 7, 12, 16, 19].forEach((s, i) => osc('triangle', mtof(57 + s), t + i * 0.12, 2.5, sfx, 0.07, 0.3)); osc('sine', mtof(81), t + 0.6, 2, rev, 0.06, 0.01); },
  click() { if (!ac) return; const t = ac.currentTime; noiseHit(t, 220, 1.5, 0.15, 0.35, 'lowpass'); osc('sine', 120, t, 0.12, sfx, 0.2, 0.002); },
  grind() { if (!ac) return; const t = ac.currentTime; const s = ac.createBufferSource(); s.buffer = noiseBuf; const fl = ac.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.value = 260; const g = ac.createGain(); s.connect(fl); fl.connect(g); g.connect(sfx); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.35, t + 0.08); g.gain.setValueAtTime(0.35, t + 0.45); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.65); s.start(t); s.stop(t + 0.7); },
  rumble() { if (!ac) return; const t = ac.currentTime; const s = ac.createBufferSource(); s.buffer = noiseBuf; s.loop = true; const fl = ac.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.value = 140; const g = ac.createGain(); s.connect(fl); fl.connect(g); g.connect(sfx); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.5, t + 0.3); g.gain.setValueAtTime(0.5, t + 1.6); g.gain.exponentialRampToValueAtTime(0.0001, t + 2.4); s.start(t); s.stop(t + 2.5); },
  splash() { if (!ac) return; const t = ac.currentTime; const f = noiseHit(t, 1500, 0.6, 0.5, 0.35); f.frequency.exponentialRampToValueAtTime(400, t + 0.5); },
  ouch() { if (!ac) return; const t = ac.currentTime; const o = osc('triangle', 520, t, 0.25, sfx, 0.12, 0.01); o.frequency.exponentialRampToValueAtTime(300, t + 0.25); },
  talk() { if (!ac) return; const t = ac.currentTime; [88, 91, 95].forEach((m, i) => osc('sine', mtof(m), t + i * 0.06, 0.5, rev, 0.04, 0.004)); },
  checkpoint() { if (!ac) return; const t = ac.currentTime; [0, 4, 7].forEach((s, i) => osc('triangle', mtof(64 + s), t + i * 0.05, 1.6, sfx, 0.06, 0.05)); noiseHit(t, 2500, 0.5, 0.4, 0.05); },
  lever() { if (!ac) return; const t = ac.currentTime; noiseHit(t, 900, 3, 0.08, 0.3); osc('square', 90, t + 0.05, 0.1, sfx, 0.08, 0.002); },
  tick() { if (!ac) return; const t = ac.currentTime; osc('sine', 1400, t, 0.04, sfx, 0.05, 0.001); },
  win() { if (!ac) return; const t = ac.currentTime; [0, 4, 7, 12, 7, 12, 16, 19].forEach((s, i) => osc('triangle', mtof(64 + s), t + i * 0.13, 1.2, sfx, 0.08, 0.01)); [0, 7, 12, 16].forEach(s => osc('sine', mtof(52 + s), t + 1.0, 3, rev, 0.05, 0.5)); },
  snap() { if (!ac) return; const t = ac.currentTime; noiseHit(t, 3000, 0.8, 0.05, 0.2); noiseHit(t + 0.08, 2000, 0.8, 0.06, 0.15); },
};
