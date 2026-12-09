// Tidewake — procedural audio: engine synth, water, wind, gulls, foghorn, thunder, SFX and calm generative music. No files.
export class Sound {
  constructor() { this.ac = null; this.vol = 0.8; this.musicOn = true; this.ready = false; }
  init() {
    if (this.ac) { if (this.ac.state === 'suspended') this.ac.resume().catch(() => { }); return; }
    try { this.ac = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return; }
    const a = this.ac; this.master = a.createGain(); this.master.gain.value = this.vol * 0.7; this.master.connect(a.destination);
    // reverb
    const len = a.sampleRate * 2.6, ir = a.createBuffer(2, len, a.sampleRate); for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.6); }
    this.verb = a.createConvolver(); this.verb.buffer = ir; this.verbIn = a.createGain(); this.verbIn.gain.value = 0.5; this.verbIn.connect(this.verb); this.verb.connect(this.master);
    this.nb = a.createBuffer(1, a.sampleRate * 2, a.sampleRate); const nd = this.nb.getChannelData(0); for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
    const loopNoise = (type, f, q) => { const s = a.createBufferSource(); s.buffer = this.nb; s.loop = true; const fl = a.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q; const g = a.createGain(); g.gain.value = 0; s.connect(fl); fl.connect(g); g.connect(this.master); s.start(); return { fl, g }; };
    // engine: saw + square through lowpass, chug LFO
    this.eng = { o1: a.createOscillator(), o2: a.createOscillator(), lp: a.createBiquadFilter(), g: a.createGain(), chug: a.createGain(), lfo: a.createOscillator(), lfoG: a.createGain() };
    const E = this.eng; E.o1.type = 'sawtooth'; E.o2.type = 'square'; E.lp.type = 'lowpass'; E.lp.Q.value = 2.5; E.g.gain.value = 0;
    E.o1.connect(E.lp); E.o2.connect(E.lp); E.lp.connect(E.chug); E.chug.connect(E.g); E.g.connect(this.master); E.lfo.connect(E.lfoG); E.lfoG.connect(E.chug.gain); E.chug.gain.value = 0.7; E.lfoG.gain.value = 0.3;
    E.o1.start(); E.o2.start(); E.lfo.start();
    this.rush = loopNoise('lowpass', 500, 0.7); this.wind = loopNoise('bandpass', 700, 0.8); this.rain = loopNoise('highpass', 2500, 0.5);
    this.music = a.createGain(); this.music.gain.value = 0.42; this.music.connect(this.master); this.music.connect(this.verbIn);
    this.nextBar = a.currentTime + 0.5; this.bar = 0; this.ready = true;
  }
  setVol(v) { this.vol = v; if (this.master) this.master.gain.value = v * 0.7; }
  // per-frame continuous sounds
  update(dt, s) {
    if (!this.ready || this.ac.state !== 'running') return; const a = this.ac, t = a.currentTime, E = this.eng, r = s.rpm;
    const base = s.type === 'bess' ? 38 : s.type === 'windlass' ? 55 : 62, f = base * (1 + r * (s.type === 'bess' ? 1.3 : 2.6));
    E.o1.frequency.setTargetAtTime(f, t, 0.08); E.o2.frequency.setTargetAtTime(f * 0.5, t, 0.08); E.lp.frequency.setTargetAtTime(220 + r * 1600 + (s.boost ? 900 : 0), t, 0.1);
    E.lfo.frequency.setTargetAtTime(s.type === 'bess' ? 5 + r * 9 : 18 + r * 30, t, 0.1); E.g.gain.setTargetAtTime((s.type === 'windlass' && s.sail ? 0.02 : 0.05 + r * 0.1) * s.on, t, 0.1);
    this.rush.g.gain.setTargetAtTime(Math.min(0.3, s.speed * 0.018) * s.on, t, 0.15); this.rush.fl.frequency.setTargetAtTime(300 + s.speed * 60, t, 0.2);
    this.wind.g.gain.setTargetAtTime((0.015 + s.wind * 0.012 + s.speed * 0.004) * s.on, t, 0.4); this.wind.fl.frequency.setTargetAtTime(500 + Math.sin(t * 0.7) * 200 + s.wind * 40, t, 0.3);
    this.rain.g.gain.setTargetAtTime(s.rain * 0.09 * s.on, t, 0.5);
    this.music.gain.setTargetAtTime(this.musicOn ? (0.42 - s.rain * 0.25) : 0, t, 1);
    if (this.musicOn) while (this.nextBar < t + 0.6) { this.playBar(this.nextBar, s.night); this.nextBar += 60 / 72 * 4; this.bar++; }
    if (s.nearLand && Math.random() < dt * 0.12) this.gull();
  }
  tone(f, dur, { type = 'sine', vol = 0.2, at = 0, attack = 0.01, dest, f2 } = {}) {
    if (!this.ready) return; const a = this.ac, t = (at || a.currentTime), o = a.createOscillator(), g = a.createGain();
    o.type = type; o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(dest || this.master); o.start(t); o.stop(t + dur + 0.05); return g;
  }
  noise(dur, { vol = 0.3, type = 'lowpass', f = 600, at = 0, q = 0.7, f2 } = {}) {
    if (!this.ready) return; const a = this.ac, t = at || a.currentTime, s = a.createBufferSource(), fl = a.createBiquadFilter(), g = a.createGain();
    s.buffer = this.nb; fl.type = type; fl.frequency.setValueAtTime(f, t); if (f2) fl.frequency.exponentialRampToValueAtTime(f2, t + dur); fl.Q.value = q;
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); s.connect(fl); fl.connect(g); g.connect(this.master); s.start(t, Math.random()); s.stop(t + dur + 0.05);
  }
  // music: pentatonic chord pads + gentle arpeggio + bass, generative
  playBar(t, night) {
    const day = [[62, 66, 69, 74], [59, 62, 66, 71], [55, 59, 62, 67], [57, 61, 64, 69]], nite = [[57, 60, 64, 69], [53, 57, 60, 65], [55, 59, 62, 67], [52, 55, 59, 64]];
    const P = night ? nite : day, ch = P[this.bar % 4], mtof = m => 440 * Math.pow(2, (m - 69) / 12), beat = 60 / 72;
    for (const n of ch.slice(0, 3)) { this.tone(mtof(n - 12), beat * 4.2, { type: 'triangle', vol: 0.035, at: t, attack: 1.2, dest: this.music }); this.tone(mtof(n - 12) * 1.004, beat * 4.2, { type: 'sine', vol: 0.03, at: t, attack: 1.4, dest: this.music }); }
    this.tone(mtof(ch[0] - 24), beat * 3.6, { type: 'sine', vol: 0.09, at: t, attack: 0.05, dest: this.music });
    const scale = night ? [0, 3, 5, 7, 10] : [0, 2, 4, 7, 9], root = ch[0] + 12;
    for (let i = 0; i < 8; i++) { if (Math.random() < (i % 2 ? 0.35 : 0.75)) { const n = root + scale[Math.floor(Math.random() * 5)] + (Math.random() < 0.3 ? 12 : 0); this.tone(mtof(n), beat * 1.6, { type: 'triangle', vol: 0.045, at: t + i * beat / 2, attack: 0.005, dest: this.music }); } }
  }
  gull() { if (!this.ready) return; const t = this.ac.currentTime; for (let i = 0; i < 2 + Math.floor(Math.random() * 3); i++) this.tone(1700 + Math.random() * 300, 0.18, { type: 'triangle', vol: 0.025, at: t + i * 0.2, f2: 1100 }); }
  slap(k) { this.noise(0.25 + k * 0.2, { vol: Math.min(0.5, 0.12 + k * 0.08), f: 380 + k * 120, f2: 140 }); }
  bump(k) { this.noise(0.3, { vol: Math.min(0.6, 0.2 + k * 0.08), f: 260 }); this.tone(90, 0.25, { type: 'sine', vol: Math.min(0.4, 0.1 + k * 0.05), f2: 50 }); }
  foghorn() { if (!this.ready) return; const t = this.ac.currentTime; for (const [f, v] of [[98, 0.16], [73.4, 0.12]]) { const g = this.tone(f, 2.6, { type: 'sawtooth', vol: v, attack: 0.25 }); } this.noise(2.4, { vol: 0.04, f: 300, at: t }); }
  horn() { this.tone(330, 0.55, { type: 'sawtooth', vol: 0.12, attack: 0.03 }); this.tone(415, 0.55, { type: 'sawtooth', vol: 0.09, attack: 0.03 }); }
  thunder(delay, k = 1) { if (!this.ready) return; const t = this.ac.currentTime + delay; this.noise(3.2, { vol: 0.5 * k, f: 220, at: t, f2: 60 }); this.noise(0.4, { vol: 0.3 * k, f: 900, at: t, f2: 200 }); }
  boost() { this.noise(0.6, { vol: 0.12, type: 'bandpass', f: 800, f2: 2400 }); }
  sail(up) { this.noise(0.7, { vol: 0.1, type: 'bandpass', f: up ? 900 : 1600, f2: up ? 1800 : 600, q: 2 }); }
  gybe() { this.tone(120, 0.3, { type: 'square', vol: 0.08, f2: 70 }); this.noise(0.2, { vol: 0.15, f: 700 }); }
  coin() { this.tone(988, 0.08, { type: 'square', vol: 0.06 }); this.tone(1319, 0.2, { type: 'square', vol: 0.06, at: this.ac ? this.ac.currentTime + 0.08 : 0 }); }
  ding() { this.tone(1046, 0.5, { type: 'sine', vol: 0.12 }); this.tone(1568, 0.6, { type: 'sine', vol: 0.06 }); }
  shutter() { this.noise(0.05, { vol: 0.3, type: 'highpass', f: 3000 }); this.noise(0.08, { vol: 0.2, type: 'highpass', f: 2000, at: this.ac ? this.ac.currentTime + 0.09 : 0 }); }
  win() { if (!this.ready) return; const t = this.ac.currentTime; [523, 659, 784, 1047, 1319].forEach((f, i) => this.tone(f, 0.5, { type: 'triangle', vol: 0.09, at: t + i * 0.1, dest: this.music })); }
  click() { this.tone(700, 0.05, { type: 'triangle', vol: 0.06 }); }
}
