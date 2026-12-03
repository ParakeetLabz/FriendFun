// Shared synthesized Web Audio SFX, master volume bus, haptics, and procedural ambient music.
let ctx = null;
let masterGain = null;
let ambientGain = null;

const memStore = new Map();
const memFallbackKeys = new Set();
const volumeListeners = new Set();

function safeGetItem(key) {
  if (!memFallbackKeys.has(key)) {
    try {
      const v = localStorage.getItem(key);
      if (v !== null) return v;
    } catch { /* storage blocked */ }
  }
  return memStore.has(key) ? memStore.get(key) : null;
}

function safeSetItem(key, value) {
  const str = String(value);
  memStore.set(key, str);
  try {
    localStorage.setItem(key, str);
    memFallbackKeys.delete(key);
  } catch {
    memFallbackKeys.add(key);
  }
}

function notifyVolumeChange() {
  if (volumeListeners.size === 0) return;
  const detail = {
    volume: getVolume(),
    muted: isMuted(),
    effectiveGain: getEffectiveGain(1),
  };
  for (const fn of volumeListeners) {
    try { fn(detail); } catch { /* ignore listener error */ }
  }
}

export function getVolume() {
  const stored = safeGetItem('bv_volume');
  if (stored === null || stored === '') return 0.7;
  const raw = Number(stored);
  return Number.isFinite(raw) ? Math.max(0, Math.min(1, raw)) : 0.7;
}

export function setVolume(vol) {
  const n = Number(vol);
  const clamped = Number.isFinite(n) ? Math.max(0, Math.min(1, n)) : 0;
  safeSetItem('bv_volume', String(clamped));
  syncMasterGain();
  notifyVolumeChange();
  return clamped;
}

export function isMuted() {
  return safeGetItem('bv_muted') === '1';
}

export function setMuted(val) {
  const next = !!val;
  safeSetItem('bv_muted', next ? '1' : '0');
  syncMasterGain();
  if (next) {
    stopAmbient();
    stopRetroArcadeMusic();
  }
  notifyVolumeChange();
  return next;
}

export function toggleMute() {
  return setMuted(!isMuted());
}

export function getEffectiveGain(baseGain = 1) {
  if (isMuted()) return 0;
  const g = Number(baseGain);
  const base = Number.isFinite(g) ? Math.max(0, g) : 1;
  return base * getVolume();
}

export function onVolumeChange(listener) {
  if (typeof listener !== 'function') return () => {};
  volumeListeners.add(listener);
  return () => volumeListeners.delete(listener);
}

function ac() {
  if (!ctx) {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    masterGain = ctx.createGain();
    ambientGain = ctx.createGain();
    ambientGain.gain.setValueAtTime(1, ctx.currentTime);
    ambientGain.connect(masterGain);
    masterGain.connect(ctx.destination);
    syncMasterGain();
  }
  if (ctx.state === 'suspended') ctx.resume().catch(() => {});
  return ctx;
}

function syncMasterGain() {
  if (!ctx || !masterGain) return;
  const muted = isMuted();
  const target = muted ? 0.0001 : Math.max(0.0001, getVolume());
  masterGain.gain.setTargetAtTime(target, ctx.currentTime, 0.02);
}

function tone(freq, dur, { type = 'sine', vol = 0.16, slide = 0, delay = 0 } = {}) {
  const c = ac();
  const t = c.currentTime + delay;
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, freq * slide), t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.008);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(masterGain);
  o.start(t);
  o.stop(t + dur + 0.04);
}

function noiseBurst(dur, { vol = 0.12, filterFreq = 1200, filterType = 'bandpass', delay = 0 } = {}) {
  const c = ac();
  const t = c.currentTime + delay;
  const len = Math.max(1, Math.floor(c.sampleRate * dur));
  const buf = c.createBuffer(1, len, c.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);

  const src = c.createBufferSource();
  src.buffer = buf;
  const flt = c.createBiquadFilter();
  flt.type = filterType;
  flt.frequency.setValueAtTime(filterFreq, t);
  const g = c.createGain();
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(flt).connect(g).connect(masterGain);
  src.start(t);
}

function play(fn) {
  if (isMuted()) return;
  try { fn(); } catch { /* audio unavailable */ }
}

const jitter = () => 0.94 + Math.random() * 0.12;
const PENTATONIC = [1, 1.122, 1.26, 1.498, 1.682, 2, 2.245, 2.52, 2.997, 3.364, 4];
const sfxCooldowns = new Map();

function canPlay(key, minMs = 40) {
  const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const prev = sfxCooldowns.get(key) || 0;
  if (now - prev < minMs) return false;
  sfxCooldowns.set(key, now);
  return true;
}

export function haptic(ms = 12) {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      if (!navigator.userActivation || navigator.userActivation.hasBeenActive) {
        navigator.vibrate(ms);
      }
    }
  } catch { /* haptics unsupported */ }
}

const HAPTIC_PATTERNS = {
  tap: 8,
  collect: 10,
  combo: [10, 22, 16],
  hit: 22,
  crash: [35, 30, 50],
  win: [15, 25, 15, 25, 35],
};

export function hapticPattern(kind = 'tap') {
  haptic(HAPTIC_PATTERNS[kind] ?? 10);
}

export const sfx = {
  get muted() {
    return isMuted();
  },
  set muted(val) {
    setMuted(val);
  },
  unlock() {
    try {
      ac();
      syncMasterGain();
    } catch { /* ignore */ }
  },
  toggleMute() {
    return toggleMute();
  },
  isMuted() {
    return isMuted();
  },
  getEffectiveGain(baseGain = 1) {
    return getEffectiveGain(baseGain);
  },
  setVolume(vol) {
    return setVolume(vol);
  },
  getVolume() {
    return getVolume();
  },

  // Movement & Platforming
  jump() { play(() => tone(290 * jitter(), 0.14, { type: 'triangle', vol: 0.11, slide: 1.85 })); },
  land() { play(() => tone(95 * jitter(), 0.09, { type: 'triangle', vol: 0.11, slide: 0.55 })); },
  dodge() {
    play(() => {
      noiseBurst(0.14, { vol: 0.13, filterFreq: 1800 * jitter(), filterType: 'bandpass' });
      tone(420 * jitter(), 0.12, { type: 'sine', vol: 0.08, slide: 0.45 });
    });
  },
  launch() { play(() => tone(240 * jitter(), 0.25, { type: 'sine', vol: 0.14, slide: 2.6 })); },

  // Combat & Action
  swing(pitch = 1) {
    const p = pitch * jitter();
    play(() => {
      noiseBurst(0.11, { vol: 0.12, filterFreq: 950 * p, filterType: 'bandpass' });
      tone(220 * p, 0.09, { type: 'triangle', vol: 0.08, slide: 0.48 });
    });
  },
  hit(heavy = false) {
    const j = jitter();
    play(() => {
      tone((heavy ? 115 : 165) * j, heavy ? 0.22 : 0.12, { type: 'sawtooth', vol: heavy ? 0.18 : 0.13, slide: 0.32 });
      noiseBurst(heavy ? 0.16 : 0.08, { vol: heavy ? 0.18 : 0.12, filterFreq: (heavy ? 600 : 1400) * j, filterType: 'lowpass' });
    });
  },
  parry() {
    play(() => {
      tone(1046, 0.38, { type: 'triangle', vol: 0.2, slide: 1.03 });
      tone(1568, 0.34, { type: 'sine', vol: 0.16, delay: 0.015 });
      tone(2093, 0.25, { type: 'sine', vol: 0.1, delay: 0.03 });
      noiseBurst(0.07, { vol: 0.16, filterFreq: 3200, filterType: 'highpass' });
    });
  },
  block() {
    play(() => {
      tone(240 * jitter(), 0.12, { type: 'square', vol: 0.1, slide: 0.65 });
      noiseBurst(0.06, { vol: 0.09, filterFreq: 900, filterType: 'lowpass' });
    });
  },
  chargedSlam() {
    play(() => {
      tone(92, 0.35, { type: 'sawtooth', vol: 0.22, slide: 0.28 });
      tone(330, 0.26, { type: 'triangle', vol: 0.14, slide: 0.5, delay: 0.02 });
      noiseBurst(0.24, { vol: 0.2, filterFreq: 750, filterType: 'lowpass' });
    });
  },
  ringOut() {
    play(() => {
      tone(780, 0.26, { type: 'sine', vol: 0.12, slide: 0.32 });
      tone(1174, 0.22, { type: 'triangle', vol: 0.13, delay: 0.14 });
    });
  },
  hurt() {
    play(() => {
      tone(180 * jitter(), 0.22, { type: 'sawtooth', vol: 0.15, slide: 0.4 });
      noiseBurst(0.1, { vol: 0.12, filterFreq: 500, filterType: 'lowpass' });
    });
  },
  oof() {
    play(() => {
      tone(380 * jitter(), 0.26, { type: 'sawtooth', vol: 0.13, slide: 0.42 });
      tone(190, 0.28, { type: 'triangle', vol: 0.09, slide: 0.5 });
    });
  },

  // Rewards, Collectibles & Progression
  coin(combo = 1) {
    if (!canPlay('coin', 38)) return;
    const idx = Math.max(0, Math.min(PENTATONIC.length - 1, Math.floor(combo) - 1));
    const mult = PENTATONIC[idx] * (0.98 + Math.random() * 0.04);
    play(() => {
      tone(740 * mult, 0.08, { type: 'triangle', vol: 0.11 });
      tone(1108 * mult, 0.18, { type: 'sine', vol: 0.11, delay: 0.055 });
    });
  },
  comboStep(combo = 1) {
    if (!canPlay('comboStep', 45)) return;
    const idx = Math.max(0, Math.min(PENTATONIC.length - 1, Math.floor(combo) - 1));
    const mult = PENTATONIC[idx] * (0.98 + Math.random() * 0.04);
    play(() => {
      tone(520 * mult, 0.09, { type: 'triangle', vol: 0.11, slide: 1.08 });
      tone(780 * mult, 0.14, { type: 'sine', vol: 0.09, delay: 0.03 });
    });
  },
  whoosh(intensity = 1) {
    if (!canPlay('whoosh', 60)) return;
    const k = Math.max(0.4, Math.min(1.8, intensity));
    play(() => {
      noiseBurst(0.11, { vol: 0.08 * k, filterFreq: 1400 * jitter(), filterType: 'bandpass' });
      tone(340 * jitter(), 0.09, { type: 'sine', vol: 0.05 * k, slide: 0.52 });
    });
  },
  impact(heavy = false) {
    if (!canPlay('impact', 40)) return;
    const j = jitter();
    play(() => {
      tone((heavy ? 88 : 135) * j, heavy ? 0.2 : 0.1, { type: 'triangle', vol: heavy ? 0.18 : 0.12, slide: 0.35 });
      noiseBurst(heavy ? 0.14 : 0.06, { vol: heavy ? 0.16 : 0.1, filterFreq: (heavy ? 520 : 1200) * j, filterType: 'lowpass' });
    });
  },
  shard() {
    const j = jitter();
    play(() => {
      tone(880 * j, 0.09, { type: 'sine', vol: 0.1 });
      tone(1320 * j, 0.16, { type: 'triangle', vol: 0.1, delay: 0.05 });
    });
  },
  checkpoint() {
    play(() => [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.18, { type: 'triangle', vol: 0.14, delay: i * 0.075 })));
  },
  win() {
    play(() => [523, 659, 784, 1047, 784, 1047, 1319].forEach((f, i) => tone(f, 0.22, { type: 'triangle', vol: 0.15, delay: i * 0.1 })));
  },
  levelUp() {
    play(() => {
      [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((f, i) => {
        tone(f, 0.24, { type: 'triangle', vol: 0.15, delay: i * 0.065 });
      });
      tone(1567.98, 0.35, { type: 'sine', vol: 0.12, delay: 0.32 });
    });
  },
  reward() {
    play(() => {
      [587.33, 739.99, 880, 1174.66].forEach((f, i) => {
        tone(f, 0.2, { type: 'sine', vol: 0.13, delay: i * 0.06 });
      });
    });
  },
  forge() {
    play(() => {
      tone(523, 0.16, { type: 'triangle', vol: 0.14 });
      tone(784, 0.22, { type: 'sine', vol: 0.13, delay: 0.06 });
    });
  },
  relic() {
    play(() => [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.22, { type: 'triangle', vol: 0.12, delay: i * 0.07 })));
  },
  portal() {
    play(() => [440, 554, 659, 880, 1108].forEach((f, i) => tone(f, 0.26, { type: 'sine', vol: 0.13, delay: i * 0.08 })));
  },

  // Build & UI
  place() { play(() => tone(600 * jitter(), 0.07, { type: 'triangle', vol: 0.13, slide: 1.4 })); },
  del() { play(() => tone(300 * jitter(), 0.12, { type: 'triangle', vol: 0.13, slide: 0.5 })); },
  click() {
    if (!canPlay('click', 25)) return;
    play(() => {
      tone(280 * jitter(), 0.045, { type: 'triangle', vol: 0.08, slide: 0.36 });
      noiseBurst(0.018, { vol: 0.045, filterFreq: 2400 * jitter(), filterType: 'bandpass' });
    });
  },
  hover() {
    if (!canPlay('hover', 45)) return;
    play(() => {
      tone(1080 * jitter(), 0.024, { type: 'sine', vol: 0.018, slide: 0.55 });
    });
  },
  equip() {
    play(() => {
      tone(440, 0.06, { type: 'triangle', vol: 0.08 });
      tone(660, 0.09, { type: 'triangle', vol: 0.08, delay: 0.04 });
    });
  },
  buy() {
    play(() => {
      tone(587, 0.07, { type: 'sine', vol: 0.1 });
      tone(880, 0.14, { type: 'sine', vol: 0.1, delay: 0.055 });
    });
  },
  error() {
    play(() => {
      tone(190, 0.1, { type: 'triangle', vol: 0.12, slide: 0.85 });
      tone(150, 0.14, { type: 'sawtooth', vol: 0.09, slide: 0.8, delay: 0.09 });
    });
  },

  // Word / Boggle Micro-Feedback
  tileSelect(step = 0) {
    if (!canPlay('tileSelect', 24)) return;
    const idx = Math.max(0, Math.min(PENTATONIC.length - 1, step));
    const freq = 392 * PENTATONIC[idx];
    play(() => {
      tone(freq, 0.085, { type: 'triangle', vol: 0.11, slide: 1.03 });
      tone(freq * 2, 0.055, { type: 'sine', vol: 0.035, delay: 0.008 });
      noiseBurst(0.015, { vol: 0.03, filterFreq: 2600 + idx * 180, filterType: 'bandpass' });
    });
  },
  tileUndo(step = 0) {
    if (!canPlay('tileUndo', 24)) return;
    const idx = Math.max(0, Math.min(PENTATONIC.length - 1, step));
    const freq = 392 * PENTATONIC[idx];
    play(() => {
      tone(freq, 0.06, { type: 'sine', vol: 0.075, slide: 0.78 });
    });
  },
  wordValid(len = 3, streak = 1) {
    if (!canPlay('wordValid', 45)) return;
    const pitchBoost = 1 + Math.min(6, Math.max(0, streak - 1)) * 0.04;
    const base = 523.25 * pitchBoost;
    play(() => {
      tone(base, 0.09, { type: 'triangle', vol: 0.12 });
      tone(base * 1.25, 0.11, { type: 'triangle', vol: 0.12, delay: 0.045 });
      tone(base * 1.5, 0.18, { type: 'sine', vol: 0.13, delay: 0.09 });
    });
  },
  wordLong(len = 5, streak = 1) {
    if (!canPlay('wordLong', 60)) return;
    const pitchBoost = 1 + Math.min(5, Math.max(0, streak - 1)) * 0.035;
    const root = (len >= 7 ? 587.33 : 523.25) * pitchBoost;
    const ratios = len >= 6 ? [1, 1.25, 1.5, 2, 2.5] : [1, 1.25, 1.5, 2];
    play(() => {
      ratios.forEach((r, i) => {
        tone(root * r, 0.22 + i * 0.02, {
          type: i % 2 === 0 ? 'triangle' : 'sine',
          vol: 0.13 - i * 0.012,
          delay: i * 0.048,
        });
      });
      noiseBurst(0.08, { vol: 0.06, filterFreq: 4200, filterType: 'highpass', delay: 0.06 });
    });
  },
  wordDuplicate() {
    if (!canPlay('wordDup', 60)) return;
    play(() => {
      tone(330, 0.065, { type: 'sine', vol: 0.1, slide: 0.92 });
      tone(310, 0.08, { type: 'triangle', vol: 0.09, slide: 0.88, delay: 0.075 });
    });
  },
  wordInvalid() {
    if (!canPlay('wordErr', 60)) return;
    play(() => {
      tone(185, 0.09, { type: 'triangle', vol: 0.12, slide: 0.82 });
      tone(138, 0.14, { type: 'sawtooth', vol: 0.085, slide: 0.72, delay: 0.07 });
    });
  },
  comboUp(streak = 2) {
    if (!canPlay('comboUp', 80)) return;
    const tier = Math.min(5, Math.max(0, streak - 2));
    const root = 587.33 * (1 + tier * 0.06);
    play(() => {
      tone(root, 0.12, { type: 'sine', vol: 0.09, delay: 0.11 });
      tone(root * 1.5, 0.18, { type: 'triangle', vol: 0.1, delay: 0.16 });
    });
  },
  timerTick(rem = 10) {
    if (!canPlay('timerTick', 180)) return;
    const urgent = rem <= 3;
    play(() => {
      noiseBurst(0.02, { vol: urgent ? 0.09 : 0.055, filterFreq: urgent ? 3400 : 2400, filterType: 'bandpass' });
      tone(urgent ? 988 : 740, 0.045, { type: 'triangle', vol: urgent ? 0.09 : 0.055, slide: 0.85 });
      if (urgent) {
        tone(1174, 0.05, { type: 'sine', vol: 0.075, delay: 0.11 });
      }
    });
  },
  diceRoll() {
    if (!canPlay('diceRoll', 120)) return;
    play(() => {
      [0, 0.045, 0.095, 0.15].forEach((d, i) => {
        noiseBurst(0.028, { vol: 0.07 - i * 0.01, filterFreq: 1400 + i * 320, filterType: 'bandpass', delay: d });
        tone(210 + i * 38, 0.035, { type: 'triangle', vol: 0.06, slide: 0.65, delay: d });
      });
    });
  },
};

export const ruinsSfx = sfx;

// Procedural WebAudio Ambient Pad + Gentle Arpeggiator
const AMBIENT_MODES = {
  obby: { chord: [130.81, 164.81, 196.0, 246.94], arp: [523.25, 659.25, 783.99, 987.77, 783.99], stepMs: 520 },
  ruins: { chord: [110.0, 130.81, 164.81, 196.0], arp: [440.0, 523.25, 659.25, 783.99, 659.25], stepMs: 580 },
  planet: { chord: [98.0, 123.47, 146.83, 185.0], arp: [392.0, 493.88, 587.33, 739.99, 587.33], stepMs: 640 },
  tycoon: { chord: [146.83, 174.61, 220.0, 261.63], arp: [587.33, 698.46, 880.0, 1046.5, 880.0], stepMs: 480 },
  adoption: { chord: [130.81, 164.81, 196.0, 220.0], arp: [523.25, 659.25, 783.99, 880.0, 659.25], stepMs: 600 },
  hub: { chord: [130.81, 164.81, 196.0, 246.94], arp: [523.25, 659.25, 783.99, 987.77, 659.25], stepMs: 680 },
  grandma: { chord: [130.81, 155.56, 196.0, 233.08], arp: [523.25, 622.25, 783.99, 739.99, 622.25], stepMs: 460 },
  forest: { chord: [146.83, 164.81, 220.0, 293.66], arp: [587.33, 659.25, 880.0, 1174.66, 880.0], stepMs: 560 },
};

let ambientState = null;

export function stopAmbient() {
  if (!ambientState) return;
  clearInterval(ambientState.timer);
  clearInterval(ambientState.arpTimer);
  try {
    const c = ac();
    ambientState.padGain.gain.setTargetAtTime(0.0001, c.currentTime, 0.25);
    const old = ambientState;
    setTimeout(() => {
      old.oscs.forEach((o) => { try { o.stop(); o.disconnect(); } catch {} });
      try { old.padGain.disconnect(); } catch {}
    }, 600);
  } catch {}
  ambientState = null;
}

export function setAmbientIntensity(level = 1) {
  if (!ambientState) return;
  ambientState.intensity = Math.max(0.5, Math.min(2, Number(level) || 1));
}

export function startAmbient(mode = 'obby', intensity = 1) {
  if (isMuted()) return false;
  if (ambientState && ambientState.mode === mode) {
    setAmbientIntensity(intensity);
    return true;
  }
  stopAmbient();
  try {
    const c = ac();
    syncMasterGain();

    const padGain = c.createGain();
    padGain.gain.setValueAtTime(0.0001, c.currentTime);
    padGain.gain.setTargetAtTime(0.04, c.currentTime, 0.8);

    const filter = c.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(540, c.currentTime);
    filter.connect(padGain).connect(ambientGain);

    const cfg = AMBIENT_MODES[mode] || AMBIENT_MODES.obby;
    const notes = cfg.chord;
    const oscs = [0, 1].map((idx) => {
      const o = c.createOscillator();
      o.type = idx === 0 ? 'sine' : 'triangle';
      o.frequency.setValueAtTime(notes[idx], c.currentTime);
      o.connect(filter);
      o.start();
      return o;
    });

    let step = 0;
    const timer = setInterval(() => {
      if (sfx.muted) { stopAmbient(); return; }
      step = (step + 1) % notes.length;
      const t = c.currentTime;
      oscs[0].frequency.setTargetAtTime(notes[step], t, 0.45);
      oscs[1].frequency.setTargetAtTime(notes[(step + 2) % notes.length] * 1.5, t, 0.45);
    }, 4200);

    let arpStep = 0;
    const arpTimer = setInterval(() => {
      if (sfx.muted || !ambientState || c.state !== 'running') return;
      if (Math.random() < 0.25) return; // gentle breathing room
      const freq = cfg.arp[arpStep % cfg.arp.length];
      arpStep++;
      const t = c.currentTime;
      const o = c.createOscillator();
      const g = c.createGain();
      o.type = 'sine';
      o.frequency.setValueAtTime(freq, t);
      const v = 0.014 * Math.min(1.5, ambientState.intensity || 1);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(v, t + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.34);
      o.connect(g).connect(ambientGain);
      o.start(t);
      o.stop(t + 0.38);
    }, cfg.stepMs);

    ambientState = { mode, intensity, padGain, oscs, timer, arpTimer };
    return true;
  } catch {
    return false;
  }
}

export function toggleAmbient(mode = 'obby') {
  if (ambientState) {
    stopAmbient();
    return false;
  }
  return startAmbient(mode);
}

// --- Retro Arcade Chiptune Background Music ---
let retroState = null;

export function isRetroArcadePlaying() {
  return !!retroState;
}

export function stopRetroArcadeMusic() {
  if (!retroState) return;
  clearInterval(retroState.timer);
  retroState = null;
}

export function startRetroArcadeMusic(stepMs = 150) {
  if (isMuted()) return false;
  if (retroState) return true;
  try {
    const c = ac();
    syncMasterGain();
    // Upbeat retro arcade 16-step melody + bass loop (A minor / C major chiptune)
    const lead = [
      440, 0, 523.25, 659.25, 587.33, 523.25, 659.25, 880,
      783.99, 659.25, 523.25, 587.33, 659.25, 0, 523.25, 493.88,
      440, 523.25, 659.25, 880, 783.99, 659.25, 587.33, 523.25,
      392, 493.88, 587.33, 659.25, 523.25, 440, 392, 0,
    ];
    const bass = [
      110, 110, 220, 110, 110, 110, 220, 110,
      98, 98, 196, 98, 130.81, 130.81, 261.63, 130.81,
      110, 110, 220, 110, 146.83, 146.83, 293.66, 146.83,
      98, 98, 196, 98, 110, 110, 164.81, 130.81,
    ];
    let step = 0;

    const tick = () => {
      if (!retroState || isMuted()) {
        stopRetroArcadeMusic();
        return;
      }
      if (c.state !== 'running') return;
      const t = c.currentTime;
      const idx = step % lead.length;
      step++;

      const lf = lead[idx];
      if (lf > 0) {
        const o = c.createOscillator();
        const g = c.createGain();
        o.type = 'square';
        o.frequency.setValueAtTime(lf, t);
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(0.026, t + 0.008);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.12);
        o.connect(g).connect(ambientGain);
        o.start(t);
        o.stop(t + 0.13);
      }

      const bf = bass[idx];
      if (bf > 0) {
        const b = c.createOscillator();
        const bg = c.createGain();
        b.type = 'triangle';
        b.frequency.setValueAtTime(bf, t);
        bg.gain.setValueAtTime(0.0001, t);
        bg.gain.exponentialRampToValueAtTime(0.042, t + 0.01);
        bg.gain.exponentialRampToValueAtTime(0.0001, t + 0.135);
        b.connect(bg).connect(ambientGain);
        b.start(t);
        b.stop(t + 0.145);
      }

      // Crisp 8-bit hi-hat tick every 2 steps
      if (idx % 2 === 1) {
        noiseBurst(0.032, { vol: 0.018, filterFreq: 5200, filterType: 'highpass' });
      }
    };

    const timer = setInterval(tick, stepMs);
    retroState = { timer };
    return true;
  } catch {
    return false;
  }
}

if (typeof window !== 'undefined') {
  window.addEventListener('pagehide', stopAmbient);
  window.addEventListener('pagehide', stopRetroArcadeMusic);
  window.addEventListener('storage', (e) => {
    if (!e) return;
    if (e.key === null) {
      memFallbackKeys.delete('bv_volume');
      memFallbackKeys.delete('bv_muted');
      memStore.delete('bv_volume');
      memStore.delete('bv_muted');
    } else if (e.key === 'bv_volume' || e.key === 'bv_muted') {
      memFallbackKeys.delete(e.key);
      if (e.newValue === null) memStore.delete(e.key);
      else memStore.set(e.key, e.newValue);
    } else {
      return;
    }
    syncMasterGain();
    if (isMuted()) stopAmbient();
    notifyVolumeChange();
  });
}
