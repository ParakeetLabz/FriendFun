// Pure data tables and chart/scoring logic for BeatBlox Studio (Node-testable, zero DOM).

export const STEPS_PER_BAR = 16;
export const SONG_BARS = 4;
export const BAR_LABELS = ['A', 'B', 'C', 'D'];

// 4 playable lanes for Rhythm Tap (D / F / J / K)
export const TRACKS = [
  { id: 'kick', label: 'Kick', icon: '🥁', keyHint: 'D', color: '#38bdf8' },
  { id: 'snare', label: 'Snare', icon: '💥', keyHint: 'F', color: '#f43f5e' },
  { id: 'hihat', label: 'Hi-Hat', icon: '✨', keyHint: 'J', color: '#facc15' },
  { id: 'synth', label: 'Synth', icon: '🎹', keyHint: 'K', color: '#c084fc' },
];

// 5-row Studio sequencer tracks (adds Bass groove row in Studio)
export const STUDIO_TRACKS = [
  ...TRACKS,
  { id: 'bass', label: 'Bass', icon: '🎸', keyHint: 'B', color: '#fb7185' },
];

export const SYNTH_SCALE_HZ = [261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 587.33, 659.25];

// Orchid-inspired chord voicing modes (Telepathic Instruments Orchid / Juno-60)
export const VOICING_MODES = {
  tight: { id: 'tight', label: 'Close Juno', strumSec: 0, slopCents: 4 },
  open: { id: 'open', label: 'Orchid Spread', strumSec: 0.012, slopCents: 6 },
  strum: { id: 'strum', label: 'Harp Strum', strumSec: 0.032, slopCents: 7 },
  slop: { id: 'slop', label: 'Analog Slop', strumSec: 0.018, slopCents: 18 },
  lush9: { id: 'lush9', label: 'Shimmer 9th', strumSec: 0.022, slopCents: 9 },
};

export const SYNTH_MODES = {
  pad: { id: 'pad', label: 'Juno Pad' },
  stab: { id: 'stab', label: 'Disco Stab' },
  arp_up: { id: 'arp_up', label: 'Earworm Arp' },
  nangs: { id: 'nangs', label: 'Nangs Pulse' },
};

export const BASS_MODES = {
  sub: { id: 'sub', label: 'Warm Sub' },
  picked: { id: 'picked', label: 'Hofner Pick' },
  octave: { id: 'octave', label: 'Disco Octave' },
  fuzz: { id: 'fuzz', label: 'Lonerism Fuzz' },
};

export const MOOD_VOICINGS = {
  currents_dream: {
    id: 'currents_dream',
    label: 'Currents',
    artTheme: 'currents',
    accent: '#c084fc',
    secondary: '#f472b6',
    chordNames: ['Fmaj7', 'Em7', 'Dm7', 'Cmaj9'],
    chords: [
      [349.23, 440.0, 523.25, 659.25],
      [329.63, 392.0, 493.88, 587.33],
      [293.66, 349.23, 440.0, 523.25],
      [261.63, 329.63, 392.0, 493.88, 587.33],
    ],
    bassRoots: [87.31, 82.41, 73.42, 65.41],
  },
  lonerism_fuzz: {
    id: 'lonerism_fuzz',
    label: 'Lonerism',
    artTheme: 'lonerism',
    accent: '#fb923c',
    secondary: '#38bdf8',
    chordNames: ['D9sus4', 'Cmaj7', 'G6', 'A7sus4'],
    chords: [
      [293.66, 392.0, 440.0, 523.25, 659.25],
      [261.63, 329.63, 392.0, 493.88],
      [392.0, 493.88, 587.33, 659.25],
      [220.0, 293.66, 329.63, 392.0],
    ],
    bassRoots: [73.42, 65.41, 98.0, 110.0],
  },
  innerspeaker_haze: {
    id: 'innerspeaker_haze',
    label: 'Innerspeaker',
    artTheme: 'innerspeaker',
    accent: '#facc15',
    secondary: '#34d399',
    chordNames: ['Amaj9', 'Gmaj7', 'F#m11', 'Emaj7'],
    chords: [
      [220.0, 277.18, 329.63, 415.3, 493.88],
      [196.0, 246.94, 293.66, 369.99],
      [185.0, 220.0, 277.18, 329.63, 493.88],
      [164.81, 207.65, 246.94, 311.13],
    ],
    bassRoots: [55.0, 98.0, 92.5, 82.41],
  },
  slow_rush_disco: {
    id: 'slow_rush_disco',
    label: 'Slow Rush',
    artTheme: 'slow_rush',
    accent: '#38bdf8',
    secondary: '#f97316',
    chordNames: ['Bm7', 'E9', 'Amaj7', 'F#m7'],
    chords: [
      [246.94, 293.66, 369.99, 440.0],
      [329.63, 415.3, 493.88, 587.33, 659.25],
      [220.0, 277.18, 329.63, 415.3],
      [369.99, 440.0, 554.37, 659.25],
    ],
    bassRoots: [61.74, 82.41, 55.0, 92.5],
  },
  nangs_wobble: {
    id: 'nangs_wobble',
    label: 'Orchid / Nangs',
    artTheme: 'orchid',
    accent: '#f472b6',
    secondary: '#a78bfa',
    chordNames: ['Ebmaj7', 'Dm7', 'Cm9', 'Bbmaj7'],
    chords: [
      [311.13, 392.0, 466.16, 587.33],
      [293.66, 349.23, 440.0, 523.25],
      [261.63, 311.13, 392.0, 466.16, 587.33],
      [233.08, 293.66, 349.23, 440.0],
    ],
    bassRoots: [77.78, 73.42, 65.41, 58.27],
  },
};

export const DEFAULT_PSYCH_FX = {
  phaser: 0.58,
  cutoff: 0.62,
  delay: 0.44,
  reverb: 0.56,
  wobble: 0.35,
  washout: 0,
};

export function clamp01(v, fallback = 0.5) {
  const n = Number(v);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(0, Math.min(1, n));
}

export function clampFxParams(fx = {}) {
  return {
    phaser: clamp01(fx.phaser, DEFAULT_PSYCH_FX.phaser),
    cutoff: clamp01(fx.cutoff, DEFAULT_PSYCH_FX.cutoff),
    delay: clamp01(fx.delay, DEFAULT_PSYCH_FX.delay),
    reverb: clamp01(fx.reverb, DEFAULT_PSYCH_FX.reverb),
    wobble: clamp01(fx.wobble, DEFAULT_PSYCH_FX.wobble),
    washout: clamp01(fx.washout, DEFAULT_PSYCH_FX.washout),
  };
}

export function xyToFxParams(x, y) {
  const nx = clamp01(x, 0.5);
  const ny = clamp01(y, 0.5);
  return clampFxParams({
    phaser: nx,
    cutoff: 0.18 + ny * 0.82,
    delay: 0.15 + (1 - ny) * 0.68,
    reverb: 0.32 + (1 - ny) * 0.55,
    wobble: 0.2 + nx * 0.5,
  });
}

// Expand a base chord into Orchid-style voicing (e.g. open spread raises 2nd voice an octave)
export function expandChordVoicing(chordHz, voicingId = 'open') {
  const base = Array.isArray(chordHz) ? chordHz.slice(0, 5) : [261.63, 329.63, 392.0, 493.88];
  if (voicingId === 'open' && base.length >= 3) {
    return base.map((hz, i) => (i === 1 ? hz * 2 : hz));
  }
  if (voicingId === 'strum' && base.length >= 4) {
    return base.map((hz, i) => (i === 2 ? hz * 2 : hz));
  }
  if (voicingId === 'lush9' && base.length >= 3) {
    const out = base.map((hz, i) => (i === 1 ? hz * 2 : hz));
    if (out.length < 5) out.push(base[0] * 2.25); // Add shimmering major 9th
    return out;
  }
  return base;
}

// Pick an earworm arpeggio note from a chord for a given 16th-note step
export function pickArpNote(chordHz, step = 0) {
  const base = Array.isArray(chordHz) && chordHz.length > 0 ? chordHz : [261.63, 329.63, 392.0, 493.88];
  const pattern = [0, 1, 2, 3, 2, 1, 3, 0];
  const idx = pattern[Math.abs(Number(step) || 0) % pattern.length] % base.length;
  const octave = Math.floor((Number(step) || 0) / 4) % 2 === 1 && idx === 0 ? 2 : 1;
  return base[idx] * octave;
}

// Compute 16th-note swing delay in seconds for odd steps (0..0.65 swing amount)
export function swingStepDelaySec(step, bpm, swing = 0) {
  const safeSwing = Math.max(0, Math.min(0.65, Number(swing) || 0));
  if (step % 2 === 0 || safeSwing === 0) return 0;
  const safeBpm = Math.max(70, Math.min(180, Number(bpm) || 120));
  const stepSec = 60 / safeBpm / 4;
  return stepSec * safeSwing * 0.45;
}

export function computeRunAccuracy(hits, misses) {
  const h = Math.max(0, Number(hits) || 0);
  const m = Math.max(0, Number(misses) || 0);
  const total = h + m;
  if (total === 0) return 100;
  return Math.round((h / total) * 100);
}

// Compact JSON serialization for shareable #song= URLs (safe validation on decode)
export function encodeSongPayload(state) {
  const payload = {
    v: 2,
    bars: cloneSongBars(state.songBars, STUDIO_TRACKS.length),
    chords: Array.isArray(state.barChords) ? state.barChords.slice(0, SONG_BARS).map((n) => Math.max(0, Math.min(3, Number(n) || 0))) : [0, 1, 2, 3],
    bpm: Math.max(70, Math.min(180, Number(state.bpm) || 120)),
    swing: Math.max(0, Math.min(0.65, Number(state.swing) || 0)),
    psych: Boolean(state.psychedelicMode),
    mood: MOOD_VOICINGS[state.activeMood] ? state.activeMood : 'currents_dream',
    voicing: VOICING_MODES[state.activeVoicing] ? state.activeVoicing : 'open',
    synth: state.activeSynthMode || 'pad',
    bass: BASS_MODES[state.activeBassMode] ? state.activeBassMode : 'picked',
    xy: state.xyNorm ? { x: clamp01(state.xyNorm.x, 0.58), y: clamp01(state.xyNorm.y, 0.62) } : { x: 0.58, y: 0.62 },
  };
  return JSON.stringify(payload);
}

export function decodeSongPayload(jsonStr) {
  try {
    const d = JSON.parse(String(jsonStr || ''));
    if (!d || !Array.isArray(d.bars)) return null;
    return {
      songBars: cloneSongBars(d.bars, STUDIO_TRACKS.length),
      barChords: Array.isArray(d.chords) && d.chords.length === SONG_BARS ? d.chords.map((n) => Math.max(0, Math.min(3, Number(n) || 0))) : [0, 1, 2, 3],
      bpm: Math.max(70, Math.min(180, Number(d.bpm) || 120)),
      swing: Math.max(0, Math.min(0.65, Number(d.swing) || 0)),
      psychedelicMode: Boolean(d.psych),
      activeMood: MOOD_VOICINGS[d.mood] ? d.mood : 'currents_dream',
      activeVoicing: VOICING_MODES[d.voicing] ? d.voicing : 'open',
      activeSynthMode: typeof d.synth === 'string' ? d.synth : 'pad',
      activeBassMode: BASS_MODES[d.bass] ? d.bass : 'picked',
      xyNorm: d.xy ? { x: clamp01(d.xy.x, 0.58), y: clamp01(d.xy.y, 0.62) } : { x: 0.58, y: 0.62 },
    };
  } catch (_) {
    return null;
  }
}

export function cloneGrid(grid, rows = TRACKS.length) {
  return Array.from({ length: rows }, (_, r) =>
    Array.from({ length: STEPS_PER_BAR }, (_, c) => (grid?.[r]?.[c] ? 1 : 0))
  );
}

// Build a 4-bar evolving song arrangement from a single 16-step bar (with Bar D turnaround fill)
export function buildSongArrangement(baseGrid, { fillBar4 = true, rows = STUDIO_TRACKS.length } = {}) {
  const bars = Array.from({ length: SONG_BARS }, () => cloneGrid(baseGrid, rows));
  if (fillBar4 && bars[3]) {
    // Classic Kevin Parker Bar-4 turnaround: extra snare pickup + open hat lift
    bars[3][1][14] = 1;
    bars[3][1][15] = 1;
    bars[3][0][10] = 1;
    bars[3][2][14] = 1;
    bars[3][2][15] = 1;
    if (bars[3][4]) bars[3][4][14] = 1;
  }
  return bars;
}

export function cloneSongBars(barsOrGrid, barCount = SONG_BARS, rows = STUDIO_TRACKS.length) {
  // Accept either [barCount][rows][16] or a single [rows][16] grid
  const isMultiBar =
    Array.isArray(barsOrGrid) &&
    Array.isArray(barsOrGrid[0]) &&
    Array.isArray(barsOrGrid[0][0]);
  if (isMultiBar) {
    return Array.from({ length: barCount }, (_, b) => cloneGrid(barsOrGrid[b] || barsOrGrid[0], rows));
  }
  return buildSongArrangement(barsOrGrid, { fillBar4: false, rows });
}

export const BEAT_PRESETS = {
  neon_arcade: {
    id: 'neon_arcade',
    name: 'Neon Arcade',
    bpm: 122,
    swing: 0,
    psychedelic: false,
    mood: 'currents_dream',
    voicing: 'tight',
    synthMode: 'pad',
    bassMode: 'sub',
    grid: [
      [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 1, 0],
      [0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0],
      [1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 1],
      [1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 1, 0],
      [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0],
    ],
  },
  lofi_chill: {
    id: 'lofi_chill',
    name: 'Lo-Fi Chill',
    bpm: 92,
    swing: 0.35,
    psychedelic: false,
    mood: 'currents_dream',
    voicing: 'open',
    synthMode: 'pad',
    bassMode: 'sub',
    grid: [
      [1, 0, 0, 0, 0, 0, 1, 0, 1, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 1],
      [1, 0, 1, 1, 1, 0, 1, 0, 1, 0, 1, 1, 1, 0, 1, 0],
      [1, 0, 0, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0],
      [1, 0, 0, 0, 0, 0, 1, 0, 1, 0, 0, 0, 0, 0, 1, 0],
    ],
  },
  boss_synth: {
    id: 'boss_synth',
    name: 'Boss Synth',
    bpm: 140,
    swing: 0,
    psychedelic: false,
    mood: 'lonerism_fuzz',
    voicing: 'tight',
    synthMode: 'stab',
    bassMode: 'picked',
    grid: [
      [1, 0, 1, 0, 1, 0, 0, 1, 1, 0, 1, 0, 1, 0, 1, 0],
      [0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 1, 1],
      [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
      [1, 0, 1, 0, 0, 1, 0, 1, 1, 0, 1, 0, 1, 1, 0, 1],
      [1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0],
    ],
  },
  currents_flow: {
    id: 'currents_flow',
    name: 'Currents Flow',
    bpm: 108,
    swing: 0.25,
    psychedelic: true,
    mood: 'currents_dream',
    voicing: 'strum',
    synthMode: 'pad',
    bassMode: 'picked',
    fx: { phaser: 0.65, cutoff: 0.58, delay: 0.45, reverb: 0.64, wobble: 0.42 },
    grid: [
      [1, 0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 0, 1, 0, 0, 0],
      [0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 1],
      [1, 0, 1, 0, 1, 0, 1, 1, 1, 0, 1, 0, 1, 0, 1, 0],
      [1, 0, 0, 0, 0, 0, 1, 0, 1, 0, 0, 0, 0, 1, 0, 0],
      [1, 0, 0, 1, 0, 0, 1, 0, 1, 0, 0, 1, 0, 1, 0, 0],
    ],
  },
  elephant_crunch: {
    id: 'elephant_crunch',
    name: 'Elephant Crunch',
    bpm: 123,
    swing: 0.18,
    psychedelic: true,
    mood: 'lonerism_fuzz',
    voicing: 'slop',
    synthMode: 'stab',
    bassMode: 'fuzz',
    fx: { phaser: 0.48, cutoff: 0.72, delay: 0.35, reverb: 0.48, wobble: 0.3 },
    grid: [
      [1, 0, 0, 1, 1, 0, 0, 0, 1, 0, 1, 0, 1, 0, 0, 0],
      [0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 1, 0],
      [1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 1, 1, 0],
      [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 1, 0],
      [1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 1, 0, 1],
    ],
  },
  slow_rush_disco: {
    id: 'slow_rush_disco',
    name: 'Slow Rush Disco',
    bpm: 118,
    swing: 0.22,
    psychedelic: true,
    mood: 'slow_rush_disco',
    voicing: 'open',
    synthMode: 'stab',
    bassMode: 'octave',
    fx: { phaser: 0.78, cutoff: 0.66, delay: 0.52, reverb: 0.58, wobble: 0.45 },
    grid: [
      [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 1],
      [0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0],
      [0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 1, 1, 0],
      [1, 0, 0, 1, 0, 0, 1, 0, 0, 0, 1, 0, 1, 0, 0, 0],
      [1, 0, 1, 0, 0, 1, 0, 1, 1, 0, 1, 0, 0, 1, 0, 1],
    ],
  },
  nangs_euphoria: {
    id: 'nangs_euphoria',
    name: 'Nangs Euphoria',
    bpm: 96,
    swing: 0.28,
    psychedelic: true,
    mood: 'nangs_wobble',
    voicing: 'lush9',
    synthMode: 'nangs',
    bassMode: 'sub',
    fx: { phaser: 0.72, cutoff: 0.52, delay: 0.62, reverb: 0.78, wobble: 0.85 },
    grid: [
      [1, 0, 0, 0, 0, 0, 1, 0, 1, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0],
      [1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 1],
      [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0],
      [1, 0, 0, 0, 0, 0, 1, 0, 1, 0, 0, 0, 0, 1, 0, 0],
    ],
  },
  breathe_deeper: {
    id: 'breathe_deeper',
    name: 'Breathe Deeper',
    bpm: 120,
    swing: 0.16,
    psychedelic: true,
    mood: 'slow_rush_disco',
    voicing: 'open',
    synthMode: 'arp_up',
    bassMode: 'octave',
    fx: { phaser: 0.82, cutoff: 0.74, delay: 0.48, reverb: 0.54, wobble: 0.36 },
    grid: [
      [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0],
      [0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 1],
      [0, 0, 1, 0, 0, 1, 1, 0, 0, 0, 1, 0, 0, 1, 1, 0],
      [1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0],
      [1, 0, 1, 0, 0, 1, 1, 0, 1, 0, 1, 0, 0, 1, 0, 1],
    ],
  },
  solitude_motorik: {
    id: 'solitude_motorik',
    name: 'Solitude Motorik',
    bpm: 114,
    swing: 0.12,
    psychedelic: true,
    mood: 'innerspeaker_haze',
    voicing: 'strum',
    synthMode: 'pad',
    bassMode: 'fuzz',
    fx: { phaser: 0.86, cutoff: 0.64, delay: 0.56, reverb: 0.72, wobble: 0.48 },
    grid: [
      [1, 0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 0, 1, 0, 0, 0],
      [0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 1, 0],
      [1, 0, 1, 1, 1, 0, 1, 1, 1, 0, 1, 1, 1, 0, 1, 0],
      [1, 0, 0, 0, 0, 1, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0],
      [1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0],
    ],
  },
  // Famous Tame Impala Song Starters
  less_i_know: {
    id: 'less_i_know',
    name: 'The Less I Know (Inspired)',
    bpm: 117,
    swing: 0.14,
    psychedelic: true,
    mood: 'currents_dream',
    voicing: 'open',
    synthMode: 'stab',
    bassMode: 'picked',
    fx: { phaser: 0.62, cutoff: 0.7, delay: 0.38, reverb: 0.52, wobble: 0.34 },
    grid: [
      [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0], // four-on-the-floor disco kick
      [0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0], // tight snare/clap
      [0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 1], // crisp off-beat disco hats
      [0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 1, 0, 0, 0, 1, 0], // funky chord stabs
      [1, 0, 1, 1, 0, 1, 0, 1, 1, 0, 1, 1, 0, 1, 1, 0], // iconic syncopated bass riff
    ],
  },
  let_it_happen: {
    id: 'let_it_happen',
    name: 'Let It Happen (Inspired)',
    bpm: 125,
    swing: 0.08,
    psychedelic: true,
    mood: 'currents_dream',
    voicing: 'lush9',
    synthMode: 'pad',
    bassMode: 'octave',
    fx: { phaser: 0.8, cutoff: 0.68, delay: 0.5, reverb: 0.62, wobble: 0.44 },
    grid: [
      [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0],
      [0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 1],
      [0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 1, 1, 0],
      [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 1, 0],
      [1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0],
    ],
  },
  borderline: {
    id: 'borderline',
    name: 'Borderline (Inspired)',
    bpm: 98,
    swing: 0.24,
    psychedelic: true,
    mood: 'slow_rush_disco',
    voicing: 'open',
    synthMode: 'pad',
    bassMode: 'picked',
    fx: { phaser: 0.58, cutoff: 0.64, delay: 0.44, reverb: 0.56, wobble: 0.38 },
    grid: [
      [1, 0, 0, 1, 1, 0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 0],
      [0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 1],
      [1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0],
      [1, 0, 0, 1, 0, 0, 1, 0, 1, 0, 0, 1, 0, 0, 1, 0],
      [1, 0, 0, 1, 0, 0, 1, 0, 1, 0, 0, 1, 0, 1, 0, 0],
    ],
  },
  elephant: {
    id: 'elephant',
    name: 'Elephant (Inspired)',
    bpm: 123,
    swing: 0.28,
    psychedelic: true,
    mood: 'lonerism_fuzz',
    voicing: 'slop',
    synthMode: 'stab',
    bassMode: 'fuzz',
    fx: { phaser: 0.46, cutoff: 0.76, delay: 0.34, reverb: 0.46, wobble: 0.28 },
    grid: [
      [1, 0, 0, 1, 1, 0, 0, 1, 1, 0, 0, 1, 1, 0, 0, 0],
      [0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 1, 0],
      [1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 1],
      [1, 0, 0, 1, 0, 0, 1, 0, 1, 0, 0, 1, 0, 0, 1, 0],
      [1, 0, 1, 1, 0, 0, 1, 0, 1, 0, 1, 1, 0, 1, 0, 1],
    ],
  },
  eventually: {
    id: 'eventually',
    name: 'Eventually (Inspired)',
    bpm: 92,
    swing: 0.16,
    psychedelic: true,
    mood: 'currents_dream',
    voicing: 'lush9',
    synthMode: 'pad',
    bassMode: 'sub',
    fx: { phaser: 0.74, cutoff: 0.6, delay: 0.56, reverb: 0.76, wobble: 0.46 },
    grid: [
      [1, 0, 0, 0, 0, 0, 1, 0, 1, 0, 0, 0, 0, 0, 1, 0],
      [0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0],
      [1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0],
      [1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1, 0],
      [1, 0, 0, 0, 0, 0, 1, 0, 1, 0, 0, 0, 0, 0, 1, 0],
    ],
  },
  apocalypse_dreams: {
    id: 'apocalypse_dreams',
    name: 'Apocalypse Dreams (Inspired)',
    bpm: 112,
    swing: 0.14,
    psychedelic: true,
    mood: 'lonerism_fuzz',
    voicing: 'strum',
    synthMode: 'pad',
    bassMode: 'picked',
    fx: { phaser: 0.7, cutoff: 0.65, delay: 0.58, reverb: 0.78, wobble: 0.44 },
    grid: [
      [1, 0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 0, 1, 0, 1, 0],
      [0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 1, 1],
      [1, 0, 1, 1, 1, 0, 1, 1, 1, 0, 1, 1, 1, 0, 1, 0],
      [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0],
      [1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 1, 0, 1],
    ],
  },
};

export function buildChartFromPattern(
  gridOrBars,
  { loops = 4, bpm = 120, leadInSec = 1.4, barChords = [0, 1, 2, 3] } = {}
) {
  const safeBpm = Math.max(70, Math.min(180, Number(bpm) || 120));
  const stepSec = 60 / safeBpm / 4; // 16th note
  const isMultiBar =
    Array.isArray(gridOrBars) &&
    Array.isArray(gridOrBars[0]) &&
    Array.isArray(gridOrBars[0][0]);
  const barCount = isMultiBar ? gridOrBars.length : loops;
  const notes = [];
  const bassSteps = [];
  let id = 0;

  for (let bar = 0; bar < barCount; bar++) {
    const barGrid = isMultiBar ? gridOrBars[bar] : gridOrBars;
    const chordIdx = barChords[bar % barChords.length] ?? (bar % 4);
    for (let step = 0; step < STEPS_PER_BAR; step++) {
      const globalStep = bar * STEPS_PER_BAR + step;
      bassSteps.push({
        active: Boolean(barGrid?.[4]?.[step]),
        chordIdx,
        barStep: step,
      });

      // Thin dense hi-hat 16ths slightly on first two bars so charts feel fun on both desktop & mobile
      for (let lane = 0; lane < TRACKS.length; lane++) {
        if (!barGrid?.[lane]?.[step]) continue;
        if (lane === 2 && step % 2 === 1 && bar < 2) continue;
        notes.push({
          id: id++,
          lane,
          step: globalStep,
          bar,
          barStep: step,
          chordIdx,
          timeSec: leadInSec + globalStep * stepSec,
          hit: false,
          missed: false,
        });
      }
    }
  }

  const firstBar = isMultiBar ? gridOrBars[0] : gridOrBars;
  const bassPattern = Array.from({ length: STEPS_PER_BAR }, (_, c) => (firstBar?.[4]?.[c] ? 1 : 0));
  const totalSteps = barCount * STEPS_PER_BAR;
  return {
    bpm: safeBpm,
    stepSec,
    leadInSec,
    barCount,
    durationSec: leadInSec + totalSteps * stepSec + 1.2,
    notes,
    bassPattern,
    bassSteps,
    barChords: barChords.slice(0, barCount),
  };
}

export function judgeTiming(absDeltaSec) {
  const d = Math.abs(Number(absDeltaSec) || 0);
  if (d <= 0.075) return { grade: 'perfect', points: 100, label: 'PERFECT!' };
  if (d <= 0.15) return { grade: 'good', points: 50, label: 'GOOD!' };
  return { grade: 'miss', points: 0, label: 'MISS' };
}
