class AudioEngine {
  constructor() {
    this.ctx = null;
    this.masterGain = null;
    this.volume = this._readStoredVolume();
    this.bgmInterval = null;
    
    // BGM state
    this.bpm = 125;
    this.step = 0;
    this.isPlayingBGM = false;
    this.lastTickTime = 0;
    
    // Bass line notes (midi numbers mapped to frequency)
    this.bassLine = [36, 36, 39, 39, 43, 43, 41, 41]; // C2, C2, Eb2, Eb2, G2, G2, F2, F2
    this.noiseBuffer = null;
  }

  _readStoredVolume() {
    try {
      if (typeof localStorage === 'undefined') return 0.8;
      const stored = localStorage.getItem('bv_volume');
      if (stored === null || stored === '') return 0.8;
      const v = Number(stored);
      return Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : 0.8;
    } catch {
      return 0.8;
    }
  }

  _isMuted() {
    try {
      return typeof localStorage !== 'undefined' && localStorage.getItem('bv_muted') === '1';
    } catch {
      return false;
    }
  }

  _effectiveGain() {
    return this._isMuted() ? 0 : this.volume;
  }

  init() {
    if (this.ctx) return;
    
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) return;

    this.ctx = new AudioContextClass();
    this.masterGain = this.ctx.createGain();
    this.masterGain.gain.setValueAtTime(this._effectiveGain(), this.ctx.currentTime);
    this.masterGain.connect(this.ctx.destination);

    // Create a 1-second white noise buffer for dash & hit sound synthesis
    const bufferSize = this.ctx.sampleRate;
    this.noiseBuffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = this.noiseBuffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = Math.random() * 2 - 1;
    }
  }

  setVolume(vol) {
    const n = Number(vol);
    this.volume = Math.max(0, Math.min(1, Number.isFinite(n) ? n : 0));
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem('bv_volume', String(this.volume));
      }
    } catch { /* ignore */ }
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this._effectiveGain(), this.ctx.currentTime, 0.05);
    }
  }

  // --- Sound Effects Synthesizers ---

  playJump() {
    if (this._isMuted()) return;
    if (!this.ctx) this.init();
    if (!this.ctx) return;
    if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(150, this.ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(600, this.ctx.currentTime + 0.15);

    gain.gain.setValueAtTime(0.3, this.ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.01, this.ctx.currentTime + 0.15);

    osc.connect(gain);
    gain.connect(this.masterGain);

    osc.start();
    osc.stop(this.ctx.currentTime + 0.16);
  }

  playDoubleJump() {
    if (this._isMuted()) return;
    if (!this.ctx) this.init();
    if (!this.ctx) return;
    if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(300, this.ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(900, this.ctx.currentTime + 0.18);

    gain.gain.setValueAtTime(0.25, this.ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.01, this.ctx.currentTime + 0.18);

    osc.connect(gain);
    gain.connect(this.masterGain);

    osc.start();
    osc.stop(this.ctx.currentTime + 0.19);
  }

  playDash() {
    if (this._isMuted()) return;
    if (!this.ctx) this.init();
    if (!this.ctx || !this.noiseBuffer) return;
    if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});

    // Noise buffer source for cyber swoosh
    const source = this.ctx.createBufferSource();
    source.buffer = this.noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.value = 3.0;
    
    // Sweep the bandpass filter frequency up
    filter.frequency.setValueAtTime(100, this.ctx.currentTime);
    filter.frequency.exponentialRampToValueAtTime(3000, this.ctx.currentTime + 0.25);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.5, this.ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.01, this.ctx.currentTime + 0.25);

    source.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);

    source.start();
    source.stop(this.ctx.currentTime + 0.26);
  }

  playSmash() {
    if (this._isMuted()) return;
    if (!this.ctx) this.init();
    if (!this.ctx) return;
    if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});

    const now = this.ctx.currentTime;
    const notes = [523.25, 659.25, 783.99, 1046.50]; // C5, E5, G5, C6 (satisfying chime arpeggio)
    const duration = 0.05;

    notes.forEach((freq, idx) => {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * duration);

      gain.gain.setValueAtTime(0.15, now + idx * duration);
      gain.gain.exponentialRampToValueAtTime(0.01, now + (idx + 1) * duration);

      osc.connect(gain);
      gain.connect(this.masterGain);

      osc.start(now + idx * duration);
      osc.stop(now + (idx + 1) * duration);
    });
  }

  playHit() {
    if (this._isMuted()) return;
    if (!this.ctx) this.init();
    if (!this.ctx || !this.noiseBuffer) return;
    if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});

    // Play a low frequency pitch drop along with crash noise
    const osc = this.ctx.createOscillator();
    const oscGain = this.ctx.createGain();

    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(180, this.ctx.currentTime);
    osc.frequency.linearRampToValueAtTime(30, this.ctx.currentTime + 0.4);

    oscGain.gain.setValueAtTime(0.4, this.ctx.currentTime);
    oscGain.gain.exponentialRampToValueAtTime(0.01, this.ctx.currentTime + 0.4);

    osc.connect(oscGain);
    oscGain.connect(this.masterGain);

    osc.start();
    osc.stop(this.ctx.currentTime + 0.45);

    // Noise component
    const source = this.ctx.createBufferSource();
    source.buffer = this.noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(800, this.ctx.currentTime);
    filter.frequency.linearRampToValueAtTime(100, this.ctx.currentTime + 0.45);

    const noiseGain = this.ctx.createGain();
    noiseGain.gain.setValueAtTime(0.5, this.ctx.currentTime);
    noiseGain.gain.exponentialRampToValueAtTime(0.01, this.ctx.currentTime + 0.45);

    source.connect(filter);
    filter.connect(noiseGain);
    noiseGain.connect(this.masterGain);

    source.start();
    source.stop(this.ctx.currentTime + 0.46);
  }

  // --- Dynamic Procedural BGM Engine ---

  startBGM() {
    if (this._isMuted()) return;
    this.init();
    if (!this.ctx) return;
    if (this.masterGain) {
      this.masterGain.gain.setTargetAtTime(this._effectiveGain(), this.ctx.currentTime, 0.02);
    }
    if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
    
    if (this.isPlayingBGM) return;
    this.isPlayingBGM = true;
    this.step = 0;
    this.bpm = 125;
    this.lastTickTime = this.ctx.currentTime;
    
    // Start Web Audio scheduler loop
    this.scheduler();
  }

  stopBGM() {
    this.isPlayingBGM = false;
    if (this.bgmInterval) {
      clearTimeout(this.bgmInterval);
      this.bgmInterval = null;
    }
  }

  setBPM(speedFactor) {
    if (!Number.isFinite(speedFactor)) return;
    // Accelerate music dynamically based on platform speed multiplier
    this.bpm = 125 + Math.min(65, Math.max(0, (speedFactor - 1) * 75)); // Caps around 190 BPM
  }

  scheduler() {
    if (!this.isPlayingBGM) return;

    const lookahead = 100; // ms
    const stepDuration = 60 / this.bpm / 2; // Eighth notes (8 steps per loop)
    const now = this.ctx.currentTime;

    while (this.lastTickTime < now + lookahead / 1000) {
      if (this.lastTickTime < now) {
        this.lastTickTime = now;
      }
      this.playSequencerStep(this.step, this.lastTickTime);
      this.step = (this.step + 1) % 8;
      this.lastTickTime += stepDuration;
    }

    this.bgmInterval = setTimeout(() => this.scheduler(), 25);
  }

  playSequencerStep(step, time) {
    if (!this.ctx || !this.isPlayingBGM) return;

    // 1. Kick Drum: plays on steps 0, 2, 4, 6 (Four-on-the-floor beat)
    if (step % 2 === 0) {
      this.synthKick(time);
    }

    // 2. Synthesized Bass: plays a simple rolling bassline
    const bassMidiNote = this.bassLine[step];
    const bassFreq = Math.pow(2, (bassMidiNote - 69) / 12) * 440;
    
    // Truncate some steps to create groove
    if (step !== 3 && step !== 7) {
      this.synthBass(bassFreq, time);
    }

    // 3. Hi-Hat: plays on steps 1, 3, 5, 7 (Off-beats)
    if (step % 2 === 1) {
      this.synthHihat(time);
    }
  }

  synthKick(time) {
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    
    osc.type = 'sine';
    // Pitch sweep downwards
    osc.frequency.setValueAtTime(120, time);
    osc.frequency.exponentialRampToValueAtTime(35, time + 0.12);
    
    gain.gain.setValueAtTime(0.35, time);
    gain.gain.exponentialRampToValueAtTime(0.01, time + 0.12);
    
    osc.connect(gain);
    gain.connect(this.masterGain);
    
    osc.start(time);
    osc.stop(time + 0.13);
  }

  synthBass(freq, time) {
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    const filter = this.ctx.createBiquadFilter();
    
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(freq, time);
    
    // Lowpass filter envelope for standard techno bass pluck
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(150, time);
    filter.frequency.exponentialRampToValueAtTime(450, time + 0.05);
    filter.frequency.exponentialRampToValueAtTime(100, time + 0.15);
    
    gain.gain.setValueAtTime(0.12, time);
    gain.gain.exponentialRampToValueAtTime(0.01, time + 0.16);
    
    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    
    osc.start(time);
    osc.stop(time + 0.17);
  }

  synthHihat(time) {
    if (!this.noiseBuffer) return;
    
    const source = this.ctx.createBufferSource();
    source.buffer = this.noiseBuffer;
    
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.setValueAtTime(7000, time);
    
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.03, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + 0.05);
    
    source.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    
    source.start(time);
    source.stop(time + 0.06);
  }
}

// Instantiate globally
window.audio = new AudioEngine();
