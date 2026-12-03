// Procedural Web Audio chiptune SFX for Regular Dave (respects DashBlox master volume & mute).
import { getVolume, isMuted } from '../core/audio.js';

let ctx = null;
let lastSkidAt = 0;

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

function playOsc(freqStart, freqEnd, dur, { type = 'square', vol = 0.11, delay = 0, filterFreq = 0 } = {}) {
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
    g.gain.exponentialRampToValueAtTime(scaled, t + 0.005);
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

function playNoise(dur, { vol = 0.11, filterFreq = 1200, filterType = 'bandpass', delay = 0 } = {}) {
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

export const daveAudio = {
  unlock() {
    try { ensureCtx(); } catch { /* ignore */ }
  },

  jump(isSuper = false) {
    if (isSuper) {
      playOsc(195, 590, 0.17, { type: 'square', vol: 0.095, filterFreq: 2400 });
      playOsc(290, 740, 0.13, { type: 'triangle', vol: 0.06, delay: 0.015 });
    } else {
      playOsc(260, 680, 0.14, { type: 'square', vol: 0.09, filterFreq: 2600 });
    }
  },

  coin() {
    // Classic B5 -> E6 two-note arcade coin ding
    playOsc(987.77, 987.77, 0.075, { type: 'square', vol: 0.085, filterFreq: 3400 });
    playOsc(1318.51, 1318.51, 0.24, { type: 'square', vol: 0.085, delay: 0.068, filterFreq: 3400 });
  },

  bump() {
    playOsc(150, 72, 0.09, { type: 'triangle', vol: 0.14 });
    playOsc(115, 62, 0.08, { type: 'square', vol: 0.06, filterFreq: 420 });
  },

  brickBreak() {
    playNoise(0.14, { vol: 0.15, filterFreq: 950, filterType: 'lowpass' });
    playOsc(320, 110, 0.07, { type: 'square', vol: 0.09 });
    playOsc(240, 85, 0.08, { type: 'square', vol: 0.08, delay: 0.045 });
  },

  stomp(combo = 1) {
    const boost = Math.min(2.0, 1 + (Math.max(1, combo) - 1) * 0.14);
    playOsc(210 * boost, 520 * boost, 0.09, { type: 'square', vol: 0.095, filterFreq: 2400 });
    playOsc(420 * boost, 180 * boost, 0.07, { type: 'triangle', vol: 0.08, delay: 0.04 });
    playNoise(0.05, { vol: 0.08, filterFreq: 1400 * boost, filterType: 'bandpass' });
  },

  kick() {
    playOsc(360, 140, 0.08, { type: 'square', vol: 0.1 });
    playOsc(540, 880, 0.065, { type: 'triangle', vol: 0.08, delay: 0.03 });
  },

  powerUpSpawn() {
    const notes = [330, 392, 494, 587, 659];
    notes.forEach((f, i) => {
      playOsc(f, f * 1.04, 0.075, { type: 'square', vol: 0.07, delay: i * 0.048, filterFreq: 2600 });
    });
  },

  powerUp() {
    // Upbeat 3-tier coffee power-up fanfare
    const notes = [
      392.0, 493.88, 587.33,
      440.0, 554.37, 659.25,
      523.25, 659.25, 783.99, 1046.5,
    ];
    notes.forEach((f, i) => {
      const isLast = i === notes.length - 1;
      playOsc(f, f, isLast ? 0.24 : 0.065, {
        type: 'square',
        vol: 0.085,
        delay: i * 0.052,
        filterFreq: 3000,
      });
    });
  },

  espressoThrow() {
    playOsc(860, 340, 0.085, { type: 'square', vol: 0.075, filterFreq: 2600 });
    playOsc(520, 980, 0.055, { type: 'triangle', vol: 0.055, delay: 0.02 });
  },

  hurt() {
    // Classic shrink/pipe-down warble
    const steps = [520, 390, 440, 310, 350, 220, 150];
    steps.forEach((f, i) => {
      playOsc(f, f * 0.85, 0.065, { type: 'sawtooth', vol: 0.09, delay: i * 0.045, filterFreq: 1600 });
    });
  },

  oneUp() {
    // Classic E6-G6-E7-C7-D7-G7 1-UP chime
    const notes = [659.25, 783.99, 1318.51, 1046.5, 1174.66, 1567.98];
    notes.forEach((f, i) => {
      playOsc(f, f, i === notes.length - 1 ? 0.22 : 0.085, {
        type: 'square',
        vol: 0.09,
        delay: i * 0.08,
        filterFreq: 3600,
      });
    });
  },

  flagpole() {
    playOsc(980, 290, 0.48, { type: 'triangle', vol: 0.11 });
    playOsc(660, 210, 0.45, { type: 'square', vol: 0.055, delay: 0.03, filterFreq: 2000 });
  },

  stageClear() {
    const melody = [
      [392.0, 0.09], [523.25, 0.09], [659.25, 0.09], [783.99, 0.11],
      [659.25, 0.09], [783.99, 0.24],
      [880.0, 0.1], [987.77, 0.1], [1046.5, 0.34],
    ];
    let t = 0;
    for (const [f, d] of melody) {
      playOsc(f, f, d, { type: 'square', vol: 0.09, delay: t, filterFreq: 3200 });
      playOsc(f * 0.5, f * 0.5, d, { type: 'triangle', vol: 0.07, delay: t });
      t += d * 0.94;
    }
  },

  gameOver() {
    const notes = [
      [523.25, 0.15], [392.0, 0.15], [329.63, 0.18],
      [440.0, 0.14], [493.88, 0.14], [440.0, 0.14],
      [415.3, 0.18], [466.16, 0.18], [415.3, 0.18], [392.0, 0.42],
    ];
    let t = 0;
    for (const [f, d] of notes) {
      playOsc(f, f * 0.985, d, { type: 'square', vol: 0.085, delay: t, filterFreq: 2200 });
      playOsc(f * 0.5, f * 0.5, d, { type: 'triangle', vol: 0.065, delay: t });
      t += d * 0.96;
    }
  },

  skid() {
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (now - lastSkidAt < 140) return;
    lastSkidAt = now;
    playNoise(0.065, { vol: 0.06, filterFreq: 2200, filterType: 'bandpass' });
  },
};
