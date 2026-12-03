// 2P Battle Arena — Procedural Web Audio SFX (respects core/audio.js volume & mute)
import { getVolume, isMuted } from '../core/audio.js';

let audioCtx = null;

function getCtx() {
  if (isMuted()) return null;
  const vol = getVolume();
  if (vol <= 0) return null;
  if (!audioCtx) {
    try {
      audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    } catch {
      return null;
    }
  }
  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

function gainLevel(base) {
  return Math.max(0.0001, base * getVolume());
}

function tone(freq, dur, { type = 'triangle', vol = 0.14, slide = null, delay = 0 } = {}) {
  const c = getCtx();
  if (!c) return;
  const t = c.currentTime + delay;
  const osc = c.createOscillator();
  const g = c.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(Math.max(30, freq), t);
  if (slide) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(25, slide), t + dur);
  }
  const peak = gainLevel(vol);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(peak, t + 0.008);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(g).connect(c.destination);
  osc.start(t);
  osc.stop(t + dur + 0.03);
}

function noise(dur, { vol = 0.12, freq = 1400, filterType = 'bandpass', delay = 0 } = {}) {
  const c = getCtx();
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
  flt.frequency.setValueAtTime(freq, t);
  const g = c.createGain();
  g.gain.setValueAtTime(gainLevel(vol), t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(flt).connect(g).connect(c.destination);
  src.start(t);
}

const jitter = () => 0.94 + Math.random() * 0.12;

export const battleSfx = {
  unlock() {
    getCtx();
  },

  jump(isDouble = false) {
    const base = isDouble ? 420 : 270;
    tone(base * jitter(), 0.13, { type: 'triangle', vol: 0.11, slide: base * 1.9 });
  },

  swing() {
    const j = jitter();
    noise(0.09, { vol: 0.12, freq: 1800 * j, filterType: 'bandpass' });
    tone(260 * j, 0.09, { type: 'triangle', vol: 0.09, slide: 120 });
  },

  projectile(style = 'fireball') {
    const j = jitter();
    if (style === 'laser') {
      tone(980 * j, 0.22, { type: 'sawtooth', vol: 0.12, slide: 280 });
      tone(1480 * j, 0.18, { type: 'sine', vol: 0.08, slide: 620, delay: 0.02 });
    } else if (style === 'lightning') {
      noise(0.18, { vol: 0.18, freq: 2600, filterType: 'highpass' });
      tone(620 * j, 0.18, { type: 'sawtooth', vol: 0.13, slide: 110 });
    } else if (style === 'icewave') {
      tone(880 * j, 0.16, { type: 'sine', vol: 0.11, slide: 1320 });
      noise(0.12, { vol: 0.09, freq: 3400, filterType: 'highpass' });
    } else if (style === 'slam' || style === 'meteor') {
      tone(135 * j, 0.24, { type: 'sawtooth', vol: 0.16, slide: 48 });
      noise(0.18, { vol: 0.15, freq: 650, filterType: 'lowpass' });
    } else if (style === 'dash') {
      noise(0.12, { vol: 0.12, freq: 2200, filterType: 'bandpass' });
      tone(520 * j, 0.11, { type: 'sine', vol: 0.09, slide: 220 });
    } else if (style === 'whirlwind') {
      noise(0.22, { vol: 0.13, freq: 1100, filterType: 'bandpass' });
      tone(320 * j, 0.2, { type: 'triangle', vol: 0.1, slide: 640 });
    } else {
      tone(460 * j, 0.14, { type: 'sawtooth', vol: 0.1, slide: 240 });
      noise(0.08, { vol: 0.08, freq: 1400, filterType: 'bandpass' });
    }
  },

  hit(heavy = false) {
    const j = jitter();
    tone((heavy ? 120 : 185) * j, heavy ? 0.18 : 0.11, {
      type: 'sawtooth',
      vol: heavy ? 0.18 : 0.13,
      slide: 45,
    });
    noise(heavy ? 0.14 : 0.08, {
      vol: heavy ? 0.18 : 0.12,
      freq: (heavy ? 700 : 1400) * j,
      filterType: 'lowpass',
    });
  },

  crit() {
    const j = jitter();
    tone(110 * j, 0.24, { type: 'sawtooth', vol: 0.2, slide: 42 });
    tone(740 * j, 0.16, { type: 'triangle', vol: 0.14, slide: 1240, delay: 0.02 });
    noise(0.16, { vol: 0.2, freq: 1900, filterType: 'bandpass' });
  },

  ko() {
    tone(220, 0.48, { type: 'sawtooth', vol: 0.22, slide: 38 });
    tone(110, 0.55, { type: 'square', vol: 0.16, slide: 32, delay: 0.04 });
    noise(0.42, { vol: 0.22, freq: 520, filterType: 'lowpass' });
  },

  bossEnrage() {
    tone(150, 0.35, { type: 'sawtooth', vol: 0.18, slide: 75 });
    tone(300, 0.42, { type: 'sawtooth', vol: 0.14, slide: 520, delay: 0.12 });
    noise(0.28, { vol: 0.16, freq: 900, filterType: 'lowpass', delay: 0.08 });
  },

  chestShake(step = 0) {
    const base = 260 + step * 55;
    tone(base, 0.06, { type: 'triangle', vol: 0.11, slide: base * 1.25 });
    noise(0.035, { vol: 0.06, freq: 1800 + step * 250, filterType: 'bandpass' });
  },

  rarityReveal(rarityId = 'common') {
    const tiers = {
      common: [440, 554.37, 659.25],
      rare: [523.25, 659.25, 783.99, 1046.5],
      epic: [587.33, 739.99, 880, 1174.66, 1479.98],
      legendary: [523.25, 659.25, 783.99, 1046.5, 1318.51, 1567.98, 2093.0],
    };
    const notes = tiers[rarityId] || tiers.common;
    const step = rarityId === 'legendary' ? 0.065 : 0.075;
    notes.forEach((f, i) => {
      tone(f, 0.26 + (i === notes.length - 1 ? 0.22 : 0), {
        type: i % 2 === 0 ? 'triangle' : 'sine',
        vol: rarityId === 'legendary' ? 0.16 : 0.13,
        delay: i * step,
      });
    });
    if (rarityId === 'epic' || rarityId === 'legendary') {
      noise(0.18, { vol: 0.12, freq: 3800, filterType: 'highpass', delay: 0.05 });
    }
  },

  victory() {
    const notes = [523.25, 659.25, 783.99, 1046.5, 783.99, 1046.5, 1318.51];
    notes.forEach((f, i) => {
      tone(f, i === notes.length - 1 ? 0.42 : 0.18, {
        type: 'triangle',
        vol: 0.14,
        delay: i * 0.095,
      });
    });
  },

  click() {
    tone(360 * jitter(), 0.045, { type: 'triangle', vol: 0.08, slide: 180 });
  },

  error() {
    tone(190, 0.1, { type: 'triangle', vol: 0.11, slide: 150 });
    tone(145, 0.14, { type: 'sawtooth', vol: 0.09, slide: 110, delay: 0.08 });
  },
};
