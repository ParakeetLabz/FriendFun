// Procedural Web Audio for Sunset Pool Lounge — Warm Lo-Fi Chill Synth + Water & Pool SFX.
import { getVolume, isMuted, onVolumeChange } from '../core/audio.js';

let ctx = null;
let masterGain = null;
let musicGain = null;
let musicPlaying = false;
let musicTimer = null;
let chordIdx = 0;
let beatStep = 0;
let noiseBuf = null;

// Cozy sunset lo-fi jazzy progression: Fmaj7 -> Em7 -> Dm7 -> Cmaj9
const CHORDS = [
  { root: 174.61, notes: [261.63, 329.63, 392.00, 440.00], bass: 87.31 },  // Fmaj7
  { root: 164.81, notes: [246.94, 293.66, 392.00, 493.88], bass: 82.41 },  // Em7
  { root: 146.83, notes: [220.00, 261.63, 329.63, 392.00], bass: 73.42 },  // Dm7
  { root: 130.81, notes: [246.94, 293.66, 329.63, 392.00], bass: 65.41 },  // Cmaj9
];

const MELODY_POOL = [523.25, 587.33, 659.25, 783.99, 880.00, 987.77];

function getEffectiveGain() {
  if (isMuted()) return 0;
  return Math.max(0, Math.min(1, getVolume()));
}

function ensureCtx() {
  if (!ctx) {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;
    ctx = new AudioCtx();
    masterGain = ctx.createGain();
    musicGain = ctx.createGain();
    musicGain.gain.setValueAtTime(0.45, ctx.currentTime);
    musicGain.connect(masterGain);
    masterGain.connect(ctx.destination);
    syncGain();

    // Shared 1-second white noise buffer for water splashes & slide whoosh
    const len = ctx.sampleRate;
    noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = noiseBuf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
  }
  if (ctx.state === 'suspended') {
    ctx.resume().catch(() => {});
  }
  return ctx;
}

function syncGain() {
  if (!ctx || !masterGain) return;
  const target = Math.max(0.0001, getEffectiveGain());
  masterGain.gain.setTargetAtTime(isMuted() ? 0.0001 : target, ctx.currentTime, 0.03);
}

onVolumeChange(() => {
  syncGain();
  if (isMuted() && musicPlaying) {
    // Keep musicPlaying flag or gently mute via masterGain
    syncGain();
  }
});

function canPlay() {
  return !isMuted() && getVolume() > 0.001;
}

function playRhodesNote(freq, startTime, duration, vol = 0.065) {
  if (!ctx || !musicGain) return;
  const osc1 = ctx.createOscillator();
  const osc2 = ctx.createOscillator();
  const filt = ctx.createBiquadFilter();
  const g = ctx.createGain();

  // Warm electric piano: sine fundamental + soft 2nd harmonic bell
  osc1.type = 'sine';
  osc2.type = 'triangle';
  const detune = (Math.random() - 0.5) * 4;
  osc1.frequency.setValueAtTime(freq, startTime);
  osc1.detune.setValueAtTime(detune, startTime);
  osc2.frequency.setValueAtTime(freq * 2, startTime);
  osc2.detune.setValueAtTime(-detune, startTime);

  const g2 = ctx.createGain();
  g2.gain.setValueAtTime(0.18, startTime);
  g2.gain.exponentialRampToValueAtTime(0.01, startTime + Math.min(0.6, duration));

  filt.type = 'lowpass';
  filt.frequency.setValueAtTime(1450, startTime);
  filt.frequency.exponentialRampToValueAtTime(620, startTime + duration);

  g.gain.setValueAtTime(0.0001, startTime);
  g.gain.linearRampToValueAtTime(vol, startTime + 0.035);
  g.gain.exponentialRampToValueAtTime(vol * 0.45, startTime + duration * 0.55);
  g.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

  osc1.connect(filt);
  osc2.connect(g2).connect(filt);
  filt.connect(g).connect(musicGain);

  osc1.start(startTime);
  osc2.start(startTime);
  osc1.stop(startTime + duration + 0.06);
  osc2.stop(startTime + duration + 0.06);
}

function playLoFiStep() {
  if (!musicPlaying || !canPlay() || document.hidden) return;
  const c = ensureCtx();
  if (!c || c.state !== 'running') return;
  const t = c.currentTime + 0.02;

  const chord = CHORDS[chordIdx % CHORDS.length];
  const stepInBar = beatStep % 4;

  if (stepInBar === 0) {
    // Warm Rhodes strum
    chord.notes.forEach((freq, i) => {
      playRhodesNote(freq, t + i * 0.045, 2.35, 0.048);
    });
    // Soft warm sub bass pulse
    const bass = c.createOscillator();
    const bg = c.createGain();
    bass.type = 'sine';
    bass.frequency.setValueAtTime(chord.bass, t);
    bg.gain.setValueAtTime(0.0001, t);
    bg.gain.linearRampToValueAtTime(0.11, t + 0.06);
    bg.gain.exponentialRampToValueAtTime(0.0001, t + 1.6);
    bass.connect(bg).connect(musicGain);
    bass.start(t);
    bass.stop(t + 1.7);
  } else if (stepInBar === 2) {
    // Gentle syncopated bass nudge + soft high bell note
    const bass = c.createOscillator();
    const bg = c.createGain();
    bass.type = 'sine';
    bass.frequency.setValueAtTime(chord.bass * 1.5, t);
    bg.gain.setValueAtTime(0.0001, t);
    bg.gain.linearRampToValueAtTime(0.065, t + 0.05);
    bg.gain.exponentialRampToValueAtTime(0.0001, t + 0.75);
    bass.connect(bg).connect(musicGain);
    bass.start(t);
    bass.stop(t + 0.8);

    if (Math.random() < 0.72) {
      const mel = MELODY_POOL[(chordIdx * 2 + Math.floor(Math.random() * 3)) % MELODY_POOL.length];
      playRhodesNote(mel, t + 0.14, 1.1, 0.032);
    }
  } else if (stepInBar === 3 && Math.random() < 0.55) {
    const mel = MELODY_POOL[(chordIdx + 3) % MELODY_POOL.length];
    playRhodesNote(mel, t + 0.05, 0.9, 0.025);
  }

  // Super-subtle soft brush hi-hat on offbeats for cozy lo-fi groove
  if (noiseBuf && (stepInBar === 1 || stepInBar === 3)) {
    const src = c.createBufferSource();
    src.buffer = noiseBuf;
    const hp = c.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.setValueAtTime(5200, t);
    const hg = c.createGain();
    hg.gain.setValueAtTime(0.0001, t);
    hg.gain.linearRampToValueAtTime(0.014, t + 0.008);
    hg.gain.exponentialRampToValueAtTime(0.0001, t + 0.085);
    src.connect(hp).connect(hg).connect(musicGain);
    src.start(t);
    src.stop(t + 0.1);
  }

  beatStep++;
  if (beatStep % 4 === 0) {
    chordIdx = (chordIdx + 1) % CHORDS.length;
  }
}

export function startMusic() {
  if (musicPlaying) return true;
  const c = ensureCtx();
  if (!c) return false;
  musicPlaying = true;
  if (musicGain) {
    musicGain.gain.setTargetAtTime(0.45, c.currentTime, 0.15);
  }
  playLoFiStep();
  musicTimer = setInterval(playLoFiStep, 680); // ~88 BPM chill lo-fi
  return true;
}

export function stopMusic() {
  musicPlaying = false;
  if (musicTimer) {
    clearInterval(musicTimer);
    musicTimer = null;
  }
  if (ctx && musicGain) {
    musicGain.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.12);
  }
  return false;
}

export function toggleMusic() {
  return musicPlaying ? stopMusic() : startMusic();
}

export function isMusicPlaying() {
  return musicPlaying;
}

export function unlockAudio() {
  ensureCtx();
}

export const poolSfx = {
  splash(big = false) {
    if (!canPlay()) return;
    const c = ensureCtx();
    if (!c || !noiseBuf) return;
    const t = c.currentTime;
    const dur = big ? 0.62 : 0.28;

    // Filtered water spray noise
    const src = c.createBufferSource();
    src.buffer = noiseBuf;
    const filt = c.createBiquadFilter();
    filt.type = 'bandpass';
    filt.Q.setValueAtTime(big ? 1.1 : 1.8, t);
    filt.frequency.setValueAtTime(big ? 920 : 1400, t);
    filt.frequency.exponentialRampToValueAtTime(big ? 280 : 520, t + dur);

    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(big ? 0.34 : 0.15, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(filt).connect(g).connect(masterGain);
    src.start(t);
    src.stop(t + dur + 0.04);

    // Sub water thump for cannonball
    if (big) {
      const sub = c.createOscillator();
      const sg = c.createGain();
      sub.type = 'sine';
      sub.frequency.setValueAtTime(140, t);
      sub.frequency.exponentialRampToValueAtTime(42, t + 0.24);
      sg.gain.setValueAtTime(0.28, t);
      sg.gain.exponentialRampToValueAtTime(0.0001, t + 0.28);
      sub.connect(sg).connect(masterGain);
      sub.start(t);
      sub.stop(t + 0.3);
    }

    // Bubbly droplets
    const dropCount = big ? 4 : 2;
    for (let i = 0; i < dropCount; i++) {
      const dt = t + 0.05 + i * 0.065;
      const o = c.createOscillator();
      const dg = c.createGain();
      o.type = 'sine';
      const base = 340 + Math.random() * 240;
      o.frequency.setValueAtTime(base, dt);
      o.frequency.exponentialRampToValueAtTime(base * 1.9, dt + 0.09);
      dg.gain.setValueAtTime(0.0001, dt);
      dg.gain.linearRampToValueAtTime(big ? 0.09 : 0.05, dt + 0.015);
      dg.gain.exponentialRampToValueAtTime(0.0001, dt + 0.11);
      o.connect(dg).connect(masterGain);
      o.start(dt);
      o.stop(dt + 0.13);
    }
  },

  divingBoard() {
    if (!canPlay()) return;
    const c = ensureCtx();
    if (!c) return;
    const t = c.currentTime;
    const o = c.createOscillator();
    const lfo = c.createOscillator();
    const lfoGain = c.createGain();
    const g = c.createGain();

    o.type = 'triangle';
    o.frequency.setValueAtTime(115, t);
    o.frequency.exponentialRampToValueAtTime(295, t + 0.26);

    lfo.frequency.setValueAtTime(22, t);
    lfoGain.gain.setValueAtTime(24, t);
    lfo.connect(lfoGain).connect(o.frequency);

    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.24, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.36);

    o.connect(g).connect(masterGain);
    o.start(t);
    lfo.start(t);
    o.stop(t + 0.38);
    lfo.stop(t + 0.38);
  },

  swimStroke() {
    if (!canPlay()) return;
    const c = ensureCtx();
    if (!c || !noiseBuf) return;
    const t = c.currentTime;
    const src = c.createBufferSource();
    src.buffer = noiseBuf;
    const filt = c.createBiquadFilter();
    filt.type = 'bandpass';
    filt.frequency.setValueAtTime(640 + Math.random() * 180, t);
    filt.frequency.exponentialRampToValueAtTime(320, t + 0.18);
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.075, t + 0.03);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.2);
    src.connect(filt).connect(g).connect(masterGain);
    src.start(t);
    src.stop(t + 0.22);
  },

  beachBall() {
    if (!canPlay()) return;
    const c = ensureCtx();
    if (!c) return;
    const t = c.currentTime;
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = 'sine';
    const f = 220 + Math.random() * 45;
    o.frequency.setValueAtTime(f, t);
    o.frequency.exponentialRampToValueAtTime(f * 0.55, t + 0.14);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.22, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.16);
    o.connect(g).connect(masterGain);
    o.start(t);
    o.stop(t + 0.18);
  },

  floatHop() {
    if (!canPlay()) return;
    const c = ensureCtx();
    if (!c) return;
    const t = c.currentTime;
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(280, t);
    o.frequency.exponentialRampToValueAtTime(520, t + 0.11);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.14, t + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.14);
    o.connect(g).connect(masterGain);
    o.start(t);
    o.stop(t + 0.16);
  },

  slideWhoosh() {
    if (!canPlay()) return;
    const c = ensureCtx();
    if (!c || !noiseBuf) return;
    const t = c.currentTime;
    const src = c.createBufferSource();
    src.buffer = noiseBuf;
    const filt = c.createBiquadFilter();
    filt.type = 'bandpass';
    filt.Q.setValueAtTime(2.0, t);
    filt.frequency.setValueAtTime(1600, t);
    filt.frequency.exponentialRampToValueAtTime(480, t + 0.55);
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.14, t + 0.08);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.6);
    src.connect(filt).connect(g).connect(masterGain);
    src.start(t);
    src.stop(t + 0.65);
  },

  drinkSip() {
    if (!canPlay()) return;
    const c = ensureCtx();
    if (!c) return;
    const t = c.currentTime;
    // Ice clink + cheerful sip arpeggio
    [880, 1174.66, 1567.98].forEach((f, i) => {
      const dt = t + i * 0.065;
      const o = c.createOscillator();
      const g = c.createGain();
      o.type = 'sine';
      o.frequency.setValueAtTime(f, dt);
      g.gain.setValueAtTime(0.0001, dt);
      g.gain.linearRampToValueAtTime(0.11, dt + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, dt + 0.18);
      o.connect(g).connect(masterGain);
      o.start(dt);
      o.stop(dt + 0.2);
    });
  },

  emoteChime(kind = 'wave') {
    if (!canPlay()) return;
    const c = ensureCtx();
    if (!c) return;
    const t = c.currentTime;
    const notesMap = {
      wave: [523.25, 659.25, 783.99],
      dance: [587.33, 739.99, 880.00, 1174.66],
      splash: [440.00, 587.33],
      chill: [392.00, 493.88, 659.25],
      drink: [659.25, 880.00, 1046.50],
    };
    const notes = notesMap[kind] || notesMap.wave;
    notes.forEach((f, i) => {
      const dt = t + i * 0.055;
      const o = c.createOscillator();
      const g = c.createGain();
      o.type = 'triangle';
      o.frequency.setValueAtTime(f, dt);
      g.gain.setValueAtTime(0.0001, dt);
      g.gain.linearRampToValueAtTime(0.09, dt + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, dt + 0.22);
      o.connect(g).connect(masterGain);
      o.start(dt);
      o.stop(dt + 0.24);
    });
  },
};
