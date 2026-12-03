// Procedural Web Audio synthesizer for Star Invaders (respects DashBlox master volume & mute).
import { getVolume, isMuted } from '../core/audio.js';

let ctx = null;

function ensureCtx() {
  if (!ctx && typeof window !== 'undefined') {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (AudioCtx) ctx = new AudioCtx();
  }
  if (ctx && ctx.state === 'suspended') {
    ctx.resume().catch(() => {});
  }
  return ctx;
}

function gainScale(baseVol) {
  if (isMuted()) return 0;
  const vol = getVolume();
  if (vol <= 0) return 0;
  return Math.max(0, baseVol * vol);
}

function playOsc(freqStart, freqEnd, dur, { type = 'square', vol = 0.12, delay = 0, filterFreq = 0 } = {}) {
  const scaled = gainScale(vol);
  if (scaled <= 0.0001) return;
  try {
    const c = ensureCtx();
    if (!c) return;
    const t = c.currentTime + delay;
    const osc = c.createOscillator();
    const g = c.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(24, freqStart), t);
    if (freqEnd && freqEnd !== freqStart) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(24, freqEnd), t + dur);
    }
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(scaled, t + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);

    if (filterFreq > 0) {
      const flt = c.createBiquadFilter();
      flt.type = 'lowpass';
      flt.frequency.setValueAtTime(filterFreq, t);
      osc.connect(flt).connect(g).connect(c.destination);
    } else {
      osc.connect(g).connect(c.destination);
    }
    osc.start(t);
    osc.stop(t + dur + 0.03);
  } catch { /* audio unavailable */ }
}

function playNoise(dur, { vol = 0.12, filterFreq = 1200, filterType = 'bandpass', delay = 0 } = {}) {
  const scaled = gainScale(vol);
  if (scaled <= 0.0001) return;
  try {
    const c = ensureCtx();
    if (!c) return;
    const t = c.currentTime + delay;
    const len = Math.max(1, Math.floor(c.sampleRate * dur));
    const buf = c.createBuffer(1, len, c.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    }
    const src = c.createBufferSource();
    src.buffer = buf;
    const flt = c.createBiquadFilter();
    flt.type = filterType;
    flt.frequency.setValueAtTime(filterFreq, t);
    const g = c.createGain();
    g.gain.setValueAtTime(scaled, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(flt).connect(g).connect(c.destination);
    src.start(t);
  } catch { /* audio unavailable */ }
}

// Classic 4-note Space Invaders descending bassline (F2, Eb2, D2, C2)
const MARCH_NOTES = [92.5, 82.41, 73.42, 65.41];
let lastUfoWarbleAt = 0;

export const invadersAudio = {
  unlock() {
    try {
      ensureCtx();
    } catch { /* ignore */ }
  },

  // Synced to alien formation step cadence; urgency in [0..1] tightens punch
  marchStep(stepIndex = 0, urgency = 0) {
    const note = MARCH_NOTES[((stepIndex % 4) + 4) % 4];
    const u = Math.max(0, Math.min(1, urgency));
    const dur = 0.095 - u * 0.032;
    const pitchBoost = 1 + u * 0.12;
    playOsc(note * pitchBoost, note * 0.92 * pitchBoost, dur, {
      type: 'triangle',
      vol: 0.16,
      filterFreq: 380 + u * 260,
    });
    playOsc(note * 2 * pitchBoost, note * 1.85 * pitchBoost, dur * 0.75, {
      type: 'square',
      vol: 0.045,
      filterFreq: 520,
    });
  },

  laser(variant = 'normal') {
    const j = 0.96 + Math.random() * 0.08;
    if (variant === 'pierce') {
      playOsc(1320 * j, 360, 0.14, { type: 'sawtooth', vol: 0.09, filterFreq: 2600 });
      playOsc(880 * j, 1760, 0.08, { type: 'sine', vol: 0.06 });
    } else if (variant === 'twin') {
      playOsc(1080 * j, 310, 0.095, { type: 'square', vol: 0.075 });
      playOsc(1240 * j, 390, 0.09, { type: 'triangle', vol: 0.06, delay: 0.015 });
    } else if (variant === 'rapid') {
      playOsc(1180 * j, 420, 0.07, { type: 'square', vol: 0.065 });
    } else {
      playOsc(980 * j, 290, 0.095, { type: 'square', vol: 0.08 });
    }
  },

  // tier: 0 = Octopus (10pt), 1 = Crab (20pt), 2 = Squid (30pt)
  alienPop(tier = 0) {
    const base = tier === 2 ? 640 : tier === 1 ? 500 : 390;
    const j = 0.95 + Math.random() * 0.1;
    playOsc(base * j, base * 0.28, 0.11, { type: 'square', vol: 0.09 });
    playOsc(base * 1.45 * j, base * 0.6, 0.07, { type: 'triangle', vol: 0.06, delay: 0.018 });
    playNoise(0.065, { vol: 0.08, filterFreq: 1100 + tier * 420, filterType: 'bandpass' });
  },

  bunkerChip() {
    const j = 0.9 + Math.random() * 0.2;
    playOsc(220 * j, 95, 0.055, { type: 'square', vol: 0.065, filterFreq: 800 });
    playNoise(0.045, { vol: 0.075, filterFreq: 950 * j, filterType: 'lowpass' });
  },

  ufoWarble() {
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (now - lastUfoWarbleAt < 210) return;
    lastUfoWarbleAt = now;
    playOsc(520, 790, 0.11, { type: 'sine', vol: 0.065 });
    playOsc(790, 500, 0.11, { type: 'sine', vol: 0.06, delay: 0.105 });
  },

  ufoHit() {
    playOsc(880, 180, 0.28, { type: 'sawtooth', vol: 0.12, filterFreq: 1800 });
    playOsc(620, 1240, 0.18, { type: 'triangle', vol: 0.09, delay: 0.06 });
    playNoise(0.22, { vol: 0.12, filterFreq: 1400, filterType: 'bandpass' });
  },

  powerUp() {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((freq, i) => {
      playOsc(freq, freq * 1.03, 0.13, { type: 'triangle', vol: 0.11, delay: i * 0.055 });
    });
  },

  shieldRepair() {
    const notes = [440, 554.37, 659.25, 880];
    notes.forEach((freq, i) => {
      playOsc(freq, freq * 1.02, 0.16, { type: 'sine', vol: 0.11, delay: i * 0.06 });
    });
  },

  bossWarning() {
    for (let i = 0; i < 3; i++) {
      playOsc(220, 165, 0.16, { type: 'sawtooth', vol: 0.12, delay: i * 0.24, filterFreq: 900 });
      playOsc(440, 330, 0.14, { type: 'square', vol: 0.07, delay: i * 0.24 + 0.03, filterFreq: 1200 });
    }
  },

  bossHit(isKill = false) {
    if (isKill) {
      playNoise(0.55, { vol: 0.2, filterFreq: 700, filterType: 'lowpass' });
      playOsc(160, 36, 0.55, { type: 'sawtooth', vol: 0.18, filterFreq: 650 });
      [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((f, i) => {
        playOsc(f, f * 1.02, 0.22, { type: 'triangle', vol: 0.11, delay: 0.16 + i * 0.07 });
      });
    } else {
      playOsc(185, 92, 0.09, { type: 'sawtooth', vol: 0.11, filterFreq: 1100 });
      playNoise(0.06, { vol: 0.09, filterFreq: 1400, filterType: 'bandpass' });
    }
  },

  playerExplosion() {
    playNoise(0.45, { vol: 0.2, filterFreq: 620, filterType: 'lowpass' });
    playOsc(210, 42, 0.44, { type: 'sawtooth', vol: 0.16, filterFreq: 750 });
    playOsc(120, 34, 0.36, { type: 'square', vol: 0.1, delay: 0.05, filterFreq: 420 });
  },

  waveClear() {
    const fanfare = [523.25, 659.25, 783.99, 1046.5, 987.77, 1046.5, 1318.5];
    fanfare.forEach((f, i) => {
      playOsc(f, f, i === fanfare.length - 1 ? 0.3 : 0.12, {
        type: 'triangle',
        vol: 0.12,
        delay: i * 0.075,
      });
    });
  },
};
