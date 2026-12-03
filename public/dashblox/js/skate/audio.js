// Procedural Web Audio synthesizer for Neon SkateBlox.
import { ruinsSfx } from '../ruins/audio.js';

class SkateAudio {
  constructor() {
    this.ac = null;
    this.masterGain = null;
    this.rollGain = null;
    this.rollFilter = null;
    this.grindGain = null;
    let vol = 0.7;
    try {
      const stored = localStorage.getItem('bv_volume');
      if (stored !== null && stored !== '') {
        const n = Number(stored);
        if (Number.isFinite(n)) vol = Math.max(0, Math.min(1, n));
      }
    } catch { /* storage blocked */ }
    this.volume = vol;
  }

  ctx() {
    if (ruinsSfx.muted) return null;
    try {
      this.ac = this.ac || new (window.AudioContext || window.webkitAudioContext)();
      if (this.ac.state === 'suspended') this.ac.resume().catch(() => {});
      if (!this.masterGain) {
        this.masterGain = this.ac.createGain();
        this.masterGain.connect(this.ac.destination);
      }
      this.masterGain.gain.value = this.volume;
      this.ensureLoops();
      return this.ac;
    } catch {
      return null;
    }
  }

  ensureLoops() {
    if (!this.ac || this.rollGain) return;
    // Continuous rolling/grinding noise buffer
    const sr = this.ac.sampleRate;
    const buf = this.ac.createBuffer(1, sr * 2, sr);
    const data = buf.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;

    const src = this.ac.createBufferSource();
    src.buffer = buf;
    src.loop = true;

    this.rollFilter = this.ac.createBiquadFilter();
    this.rollFilter.type = 'lowpass';
    this.rollFilter.frequency.value = 340;

    this.rollGain = this.ac.createGain();
    this.rollGain.gain.value = 0;

    src.connect(this.rollFilter);
    this.rollFilter.connect(this.rollGain);
    this.rollGain.connect(this.masterGain);

    // Metallic grind filter
    const gFilter = this.ac.createBiquadFilter();
    gFilter.type = 'bandpass';
    gFilter.frequency.value = 1850;
    gFilter.Q.value = 4.5;

    this.grindGain = this.ac.createGain();
    this.grindGain.gain.value = 0;

    src.connect(gFilter);
    gFilter.connect(this.grindGain);
    this.grindGain.connect(this.masterGain);

    src.start();
  }

  updateContinuous(speed, onGround, isGrinding) {
    const ac = this.ctx();
    if (!ac || !this.rollGain) {
      if (this.rollGain) this.rollGain.gain.value = 0;
      if (this.grindGain) this.grindGain.gain.value = 0;
      return;
    }
    const now = ac.currentTime;
    const rollTarget = onGround && !isGrinding ? Math.min(0.11, speed * 0.0045) : 0;
    const grindTarget = isGrinding ? Math.min(0.16, 0.05 + speed * 0.005) : 0;
    this.rollGain.gain.setTargetAtTime(rollTarget, now, 0.04);
    this.rollFilter.frequency.setTargetAtTime(220 + speed * 24, now, 0.05);
    this.grindGain.gain.setTargetAtTime(grindTarget, now, 0.03);
  }

  pop(power = 0.8) {
    const ac = this.ctx();
    if (!ac) return;
    const now = ac.currentTime;
    const osc = ac.createOscillator();
    const gain = ac.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(260 + power * 90, now);
    osc.frequency.exponentialRampToValueAtTime(75, now + 0.09);
    gain.gain.setValueAtTime(0.24, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.11);
  }

  land(clean = true) {
    const ac = this.ctx();
    if (!ac) return;
    const now = ac.currentTime;
    const osc = ac.createOscillator();
    const gain = ac.createGain();
    osc.type = clean ? 'sine' : 'sawtooth';
    osc.frequency.setValueAtTime(clean ? 130 : 95, now);
    osc.frequency.exponentialRampToValueAtTime(38, now + 0.12);
    gain.gain.setValueAtTime(clean ? 0.22 : 0.28, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.15);
  }

  comboCash(count = 1) {
    const ac = this.ctx();
    if (!ac) return;
    const now = ac.currentTime;
    const base = 440 + Math.min(count, 8) * 55;
    [base, base * 1.25, base * 1.5].forEach((f, i) => {
      const osc = ac.createOscillator();
      const gain = ac.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, now + i * 0.045);
      gain.gain.setValueAtTime(0.11, now + i * 0.045);
      gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.045 + 0.22);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now + i * 0.045);
      osc.stop(now + i * 0.045 + 0.24);
    });
  }

  specialReady() {
    const ac = this.ctx();
    if (!ac) return;
    const now = ac.currentTime;
    [330, 440, 660, 880].forEach((f, i) => {
      const osc = ac.createOscillator();
      const g = ac.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(f, now + i * 0.04);
      g.gain.setValueAtTime(0.06, now + i * 0.04);
      g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.04 + 0.25);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(now + i * 0.04);
      osc.stop(now + i * 0.04 + 0.27);
    });
  }

  skateLetter(idx = 0) {
    const ac = this.ctx();
    if (!ac) return;
    const now = ac.currentTime;
    const notes = [523.25, 587.33, 659.25, 783.99, 1046.5];
    const osc = ac.createOscillator();
    const g = ac.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(notes[idx % notes.length], now);
    g.gain.setValueAtTime(0.16, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.3);
  }
}

export const skateSfx = new SkateAudio();
