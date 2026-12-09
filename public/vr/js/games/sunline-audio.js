// Sunline Drive — synthesized engine, tyres, weather, horn, UI blips and a 3-station procedural radio.
import { rng } from './sunline-tex.js?v=1';

const CH = { M: [0, 4, 7], m: [0, 3, 7], m7: [0, 3, 7, 10], 7: [0, 4, 7, 10], M7: [0, 4, 7, 11], add9: [0, 4, 7, 14] };
export const STATIONS = [
  { name: 'Coastline 88.1', tag: 'Sunwave', bpm: 100, swing: 0, chords: [[57, 'm'], [53, 'M'], [60, 'M'], [55, 'M']], scale: [0, 2, 3, 5, 7, 8, 10], root: 57, style: 0 },
  { name: 'Summit 94.7', tag: 'Bright Pop', bpm: 122, swing: 0, chords: [[60, 'add9'], [55, 'M'], [57, 'm'], [53, 'M7']], scale: [0, 2, 4, 5, 7, 9, 11], root: 60, style: 1 },
  { name: 'Nightdrift 101.3', tag: 'Lo-fi Cruise', bpm: 78, swing: 0.62, chords: [[50, 'm7'], [55, '7'], [48, 'M7'], [57, 'm7']], scale: [0, 2, 3, 5, 7, 9, 10], root: 50, style: 2 },
];
const mtof = n => 440 * Math.pow(2, (n - 69) / 12);

export function makeAudio() {
  const A = { ready: false, vol: 0.8, music: 0.55, station: 0, radioOn: true, muted: false };
  let C, master, sfx, mus, noiseBuf, eng = {}, sq = {}, wind, rumble, rainG, rainF, hornG, verbSend, verb, crackle;
  const nz = (len = 2) => { const b = C.createBuffer(1, C.sampleRate * len, C.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; return b; };
  const noiseSrc = () => { const s = C.createBufferSource(); s.buffer = noiseBuf; s.loop = true; s.start(); return s; };
  const filt = (type, f, q = 1) => { const x = C.createBiquadFilter(); x.type = type; x.frequency.value = f; x.Q.value = q; return x; };
  const gain = v => { const g = C.createGain(); g.gain.value = v; return g; };
  const osc = (type, f) => { const o = C.createOscillator(); o.type = type; o.frequency.value = f; o.start(); return o; };
  A.init = () => {
    if (A.ready) { if (C.state !== 'running') C.resume(); return; }
    try { C = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return; }
    A.ready = true; noiseBuf = nz(2);
    const comp = C.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 4; comp.connect(C.destination);
    master = gain(A.vol); master.connect(comp); sfx = gain(1); sfx.connect(master); mus = gain(A.music); const radioEQ = filt('peaking', 2500, 0.8); radioEQ.gain.value = 2; mus.connect(radioEQ); radioEQ.connect(master);
    // tunnel reverb
    verb = C.createConvolver(); const ir = C.createBuffer(2, C.sampleRate * 2.2, C.sampleRate);
    for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 3.2); }
    verb.buffer = ir; verbSend = gain(0); verbSend.connect(verb); verb.connect(sfx);
    // engine: three oscillators through a soft clipper and a throttle-tracking low-pass
    eng.a = osc('sawtooth', 60); eng.b = osc('square', 30); eng.c = osc('sawtooth', 120); eng.c.detune.value = 9;
    const ga = gain(0.5), gb = gain(0.32), gc = gain(0.18), mix = gain(1); eng.a.connect(ga); eng.b.connect(gb); eng.c.connect(gc); ga.connect(mix); gb.connect(mix); gc.connect(mix);
    const sh = C.createWaveShaper(), cv = new Float32Array(512); for (let i = 0; i < 512; i++) { const x = i / 256 - 1; cv[i] = Math.tanh(x * 2.4); } sh.curve = cv;
    eng.lp = filt('lowpass', 800, 3.5); eng.g = gain(0); mix.connect(sh); sh.connect(eng.lp); eng.lp.connect(eng.g); eng.g.connect(sfx); eng.g.connect(verbSend);
    eng.intake = filt('bandpass', 400, 2.5); eng.ig = gain(0); noiseSrc().connect(eng.intake); eng.intake.connect(eng.ig); eng.ig.connect(sfx);
    eng.lfo = osc('sine', 9); eng.lfoG = gain(0); eng.lfo.connect(eng.lfoG); eng.lfoG.connect(eng.g.gain);
    // tyre squeal: tonal + noisy
    sq.n = filt('bandpass', 1900, 9); sq.g = gain(0); noiseSrc().connect(sq.n); sq.n.connect(sq.g); sq.g.connect(sfx);
    sq.o = osc('triangle', 1150); sq.og = gain(0); sq.o.connect(sq.og); sq.og.connect(sfx); sq.vib = osc('sine', 13); const vg = gain(35); sq.vib.connect(vg); vg.connect(sq.o.frequency);
    wind = gain(0); const wf = filt('lowpass', 700, 0.6); noiseSrc().connect(wf); wf.connect(wind); wind.connect(sfx);
    rumble = gain(0); const rf = filt('lowpass', 140, 1.2); noiseSrc().connect(rf); rf.connect(rumble); rumble.connect(sfx);
    rainG = gain(0); rainF = filt('highpass', 1400, 0.5); const rl = filt('lowpass', 7500, 0.5); noiseSrc().connect(rainF); rainF.connect(rl); rl.connect(rainG); rainG.connect(sfx);
    hornG = gain(0); const hf = filt('lowpass', 2400, 1); for (const f of [349, 440]) { const o = osc('square', f); o.connect(hf); } hf.connect(hornG); hornG.connect(sfx);
    crackle = gain(0); const cf = filt('bandpass', 3000, 0.7); noiseSrc().connect(cf); cf.connect(crackle); crackle.connect(mus);
    radioLoop();
  };
  const T0 = () => C.currentTime;
  A.update = s => {
    if (!A.ready) return; const t = T0(), k = 0.04;
    const live = s.live ? 1 : 0, f = s.rpm / 60 * 3;
    eng.a.frequency.setTargetAtTime(f, t, 0.015); eng.b.frequency.setTargetAtTime(f / 2, t, 0.015); eng.c.frequency.setTargetAtTime(f * 2, t, 0.015);
    eng.lp.frequency.setTargetAtTime(260 + s.throttle * 1700 + s.rpm / 7800 * 1700, t, 0.04);
    const dip = s.shifting ? 0.35 : 1; eng.g.gain.setTargetAtTime(live * (0.07 + s.throttle * 0.12 + s.rpm / 7800 * 0.05) * dip, t, s.shifting ? 0.01 : 0.05);
    eng.lfoG.gain.setTargetAtTime(live * (s.rpm < 1300 ? 0.025 : 0), t, 0.1);
    eng.intake.frequency.setTargetAtTime(f * 3, t, k); eng.ig.gain.setTargetAtTime(live * s.throttle * 0.05 * s.rpm / 7800, t, k);
    sq.g.gain.setTargetAtTime(live * s.skid * 0.18, t, 0.05); sq.og.gain.setTargetAtTime(live * s.skid * 0.035, t, 0.05); sq.n.frequency.setTargetAtTime(1700 + s.skid * 500, t, 0.1);
    const sp = Math.min(1, s.speed / 70); wind.gain.setTargetAtTime(live * sp * sp * 0.22 * (s.hood ? 0.6 : 1), t, 0.1);
    rumble.gain.setTargetAtTime(live * (sp * 0.12 + s.gravel * sp * 0.6), t, 0.08);
    rainG.gain.setTargetAtTime(s.rain * (1 - s.tunnel) * 0.09, t, 0.3);
    verbSend.gain.setTargetAtTime(s.tunnel * 0.6, t, 0.2);
    mus.gain.setTargetAtTime(A.radioOn && !A.muted ? A.music * (s.photo ? 0.7 : 1) : 0, t, 0.2);
    master.gain.setTargetAtTime(A.muted ? 0 : A.vol, t, 0.05);
  };
  A.horn = on => { if (A.ready) hornG.gain.setTargetAtTime(on ? 0.16 : 0, T0(), 0.01); };
  const blip = (f, d, type = 'sine', v = 0.2, at = 0, dest) => { if (!A.ready) return; const t = T0() + at, o = C.createOscillator(), g = C.createGain(); o.type = type; o.frequency.value = f; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0008, t + d); o.connect(g); g.connect(dest || sfx); o.start(t); o.stop(t + d + 0.05); };
  const burst = (f, d, v, q = 1, type = 'bandpass', dest, at = 0) => { if (!A.ready) return; const t = T0() + at, s = C.createBufferSource(); s.buffer = noiseBuf; const fl = filt(type, f, q), g = C.createGain(); g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.0005, t + d); s.connect(fl); fl.connect(g); g.connect(dest || sfx); s.start(t, Math.random()); s.stop(t + d + 0.05); };
  A.shift = up => { if (up) { burst(380, 0.12, 0.12, 1.5, 'lowpass'); burst(900, 0.06, 0.06, 2, 'bandpass', null, 0.05); } };
  A.impact = v => { const k = Math.min(1, v / 14); burst(600, 0.35, 0.25 * k + 0.05, 0.8, 'lowpass'); blip(70, 0.3, 'sine', 0.35 * k + 0.06); burst(3500, 0.25, 0.08 * k, 1.5, 'bandpass'); };
  A.beep = (hi) => blip(hi ? 1320 : 660, hi ? 0.5 : 0.22, 'square', 0.08);
  A.chime = good => { [0, 4, 7, 12].forEach((n, i) => blip(mtof((good ? 76 : 69) + n), 0.5, 'triangle', 0.12, i * 0.07)); };
  A.click = () => blip(1800, 0.04, 'square', 0.04);
  A.shutter = () => { burst(4000, 0.05, 0.2, 1, 'highpass'); burst(2500, 0.08, 0.15, 1, 'highpass', null, 0.09); };
  A.tune = n => { A.station = n; A.radioOn = n >= 0; if (A.ready) burst(2000, 0.35, 0.12, 0.4, 'bandpass', master); resetSong(); };
  A.setVol = v => { A.vol = v; }; A.setMusic = v => { A.music = v; };

  // ---------------- radio ----------------
  let next = 0, step = 0, bar = 0, phrase = null, songSeed = 1;
  function resetSong() { step = 0; bar = 0; phrase = null; songSeed = (songSeed * 7 + 3) % 997; if (A.ready) next = T0() + 0.15; }
  function makePhrase(st) { // generative 2-bar hook, reused for structure
    const r = rng(songSeed * 31 + st.style * 7), notes = [];
    const rh = st.style === 1 ? [0, 2, 3, 6, 8, 10, 11, 14] : st.style === 0 ? [0, 3, 6, 8, 12, 14] : [0, 3, 7, 10, 14];
    for (let b = 0; b < 2; b++) for (const s of rh) if (r() < 0.82) notes.push([b * 16 + s, (r() * 5 | 0) - 1, r() < 0.3 ? 2 : 1]);
    return notes;
  }
  function voice(t, n, d, type, v, lp, dest, det = 0) {
    const o = C.createOscillator(), g = C.createGain(), f = filt('lowpass', lp, 0.8); o.type = type; o.frequency.value = mtof(n); o.detune.value = det;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + Math.min(0.02, d * 0.2)); g.gain.setTargetAtTime(0, t + d * 0.6, d * 0.25);
    o.connect(f); f.connect(g); g.connect(dest || mus); o.start(t); o.stop(t + d * 1.6 + 0.1); return f;
  }
  function pad(t, notes, d, v, soft) { for (const n of notes) for (const det of [-8, 8]) { const o = C.createOscillator(), g = C.createGain(), f = filt('lowpass', soft ? 900 : 1500, 0.5); o.type = soft ? 'triangle' : 'sawtooth'; o.frequency.value = mtof(n); o.detune.value = det;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + d * 0.25); g.gain.setTargetAtTime(0, t + d * 0.85, 0.25); o.connect(f); f.connect(g); g.connect(mus); o.start(t); o.stop(t + d + 1.2); } }
  function kick(t, v = 0.7) { const o = C.createOscillator(), g = C.createGain(); o.frequency.setValueAtTime(150, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.14); g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.38); o.connect(g); g.connect(mus); o.start(t); o.stop(t + 0.4); }
  function snare(t, v = 0.25) { burst(1900, 0.16, v, 0.9, 'bandpass', mus, t - T0()); blip(190, 0.08, 'triangle', v * 0.5, t - T0(), mus); }
  function hat(t, v = 0.08, open) { burst(8000, open ? 0.18 : 0.035, v, 0.7, 'highpass', mus, t - T0()); }
  function radioLoop() {
    setInterval(() => {
      if (!A.ready || !A.radioOn || A.station < 0) { crackle && crackle.gain.setTargetAtTime(0, T0(), 0.1); return; }
      const st = STATIONS[A.station], sd = 60 / st.bpm / 4; if (next < T0()) next = T0() + 0.05;
      crackle.gain.setTargetAtTime(st.style === 2 ? 0.012 : 0, T0(), 0.3);
      while (next < T0() + 0.14) {
        const s16 = step % 16, swing = (s16 % 2) ? sd * (st.swing ? st.swing - 0.5 : 0) : 0, t = next + swing;
        if (s16 === 0) { bar = Math.floor(step / 16); if (!phrase || bar % 8 === 0) phrase = makePhrase(st); }
        const [cr, ty] = st.chords[bar % 4], tones = CH[ty].map(x => cr + x), sec = (bar % 8) >= 4 && (bar % 16) >= 12;
        if (st.style === 0) { // sunwave: pulsing bass, plucked arp, big pad
          if (s16 === 0) pad(t, tones.map(n => n + 12), sd * 16, 0.022);
          if (s16 % 2 === 0) voice(t, cr - 12 + (s16 % 4 ? 12 : 0), sd * 1.8, 'sawtooth', 0.09, 420);
          voice(t, tones[[0, 1, 2, 1][s16 % 4]] + 24 - (s16 >= 8 ? 0 : 12), sd * 1.5, 'sawtooth', 0.03, 2600);
          if (s16 % 8 === 0) kick(t); if (s16 === 4 || s16 === 12) snare(t, 0.22); if (s16 % 2 === 1) hat(t, 0.05);
        } else if (st.style === 1) { // bright pop: four on the floor, claps, offbeat open hats, bouncy bass
          if (s16 % 4 === 0) kick(t, 0.75); if (s16 === 4 || s16 === 12) { snare(t, 0.18); burst(1200, 0.1, 0.12, 1, 'bandpass', mus, t - T0() + 0.01); }
          if (s16 % 4 === 2) hat(t, 0.06, true); else if (s16 % 2) hat(t, 0.03);
          if ([0, 3, 6, 10, 12].includes(s16)) voice(t, cr - 12 + (s16 === 6 ? 7 : 0), sd * 1.6, 'square', 0.06, 700);
          if (s16 === 0 || s16 === 8) pad(t, tones.map(n => n + 12), sd * 8, 0.016, true);
        } else { // lo-fi: lazy kick/snare, warm keys, sine bass
          if (s16 === 0 || s16 === 10) kick(t, 0.55); if (s16 === 4 || s16 === 12) snare(t, 0.12); if (s16 % 2 === 0) hat(t, 0.025 + (s16 % 4 ? 0 : 0.01));
          if (s16 === 0 || s16 === 7) for (const n of tones) voice(t + Math.random() * 0.02, n + 12, sd * 7, 'triangle', 0.045, 1400);
          if (s16 === 0 || s16 === 11) voice(t, cr - 12, sd * 6, 'sine', 0.18, 300);
        }
        const p = phrase && phrase.filter(n => n[0] === (step % 32)); // hook melody
        if (p && p.length && (bar % 8) >= 2) for (const [_, deg, len] of p) { const chordTone = tones[(deg + 8) % tones.length] + 12 + (sec ? 12 : 0); voice(t, chordTone + (st.style === 2 ? 0 : 12), sd * 2 * len, st.style === 1 ? 'square' : 'triangle', st.style === 1 ? 0.03 : 0.05, st.style === 1 ? 2200 : 1800); }
        next += sd; step++;
      }
    }, 30);
  }
  return A;
}
