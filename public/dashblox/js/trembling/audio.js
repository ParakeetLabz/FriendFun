// Procedural 16-Bit Southern Swamp-Blues Audio & SFX Engine for Trembling Earth.
// Integrates cleanly with DashBlox master volume & mute controls (../core/audio.js).

import { getEffectiveGain, isMuted, onVolumeChange } from '../core/audio.js';

let ctx = null;
let musicTimer = null;
let musicStep = 0;
let musicEnabled = true;
let musicWanted = false;
let currentAct = 0;
let currentBoss = false;
let currentIntervalMs = 0;

function ensureCtx() {
  if (typeof window === 'undefined') return null;
  if (!ctx) {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;
    ctx = new AudioCtx();
  }
  if (ctx.state === 'suspended') {
    ctx.resume().catch(() => {});
  }
  return ctx;
}

function playTone({ freq = 220, endFreq = null, type = 'triangle', dur = 0.14, vol = 0.2, delay = 0 } = {}) {
  if (isMuted()) return;
  const ac = ensureCtx();
  if (!ac || ac.state !== 'running') return;
  const gainVal = getEffectiveGain(vol);
  if (gainVal <= 0.001) return;

  const t0 = ac.currentTime + delay;
  const osc = ac.createOscillator();
  const gain = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (endFreq !== null) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), t0 + dur);
  }

  gain.gain.setValueAtTime(0.0001, t0);
  gain.gain.linearRampToValueAtTime(gainVal, t0 + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);

  osc.connect(gain);
  gain.connect(ac.destination);
  osc.onended = () => {
    try { osc.disconnect(); } catch {}
    try { gain.disconnect(); } catch {}
  };
  osc.start(t0);
  osc.stop(t0 + dur + 0.02);
}

export const swampSfx = {
  slash() {
    playTone({ freq: 420, endFreq: 130, type: 'sawtooth', dur: 0.09, vol: 0.16 });
  },
  revolver() {
    playTone({ freq: 240, endFreq: 55, type: 'square', dur: 0.13, vol: 0.22 });
    playTone({ freq: 720, endFreq: 160, type: 'triangle', dur: 0.06, vol: 0.14 });
  },
  slingshot() {
    playTone({ freq: 520, endFreq: 260, type: 'triangle', dur: 0.08, vol: 0.16 });
  },
  flare() {
    playTone({ freq: 330, endFreq: 880, type: 'sine', dur: 0.25, vol: 0.2 });
    playTone({ freq: 523, endFreq: 1046, type: 'triangle', dur: 0.22, vol: 0.14, delay: 0.04 });
  },
  dodge() {
    playTone({ freq: 280, endFreq: 150, type: 'sine', dur: 0.1, vol: 0.12 });
  },
  hit() {
    playTone({ freq: 185, endFreq: 75, type: 'square', dur: 0.08, vol: 0.17 });
  },
  playerHurt() {
    playTone({ freq: 160, endFreq: 58, type: 'sawtooth', dur: 0.22, vol: 0.24 });
  },
  lanternToggle() {
    playTone({ freq: 620, endFreq: 420, type: 'triangle', dur: 0.07, vol: 0.12 });
  },
  mccueBark() {
    playTone({ freq: 340, endFreq: 510, type: 'sawtooth', dur: 0.07, vol: 0.14 });
    playTone({ freq: 390, endFreq: 280, type: 'sawtooth', dur: 0.08, vol: 0.13, delay: 0.09 });
  },
  clueFound() {
    playTone({ freq: 523, type: 'triangle', dur: 0.12, vol: 0.18 });
    playTone({ freq: 659, type: 'triangle', dur: 0.12, vol: 0.18, delay: 0.09 });
    playTone({ freq: 784, type: 'triangle', dur: 0.22, vol: 0.2, delay: 0.18 });
  },
  noteFound() {
    playTone({ freq: 440, type: 'sine', dur: 0.14, vol: 0.18 });
    playTone({ freq: 554, type: 'sine', dur: 0.14, vol: 0.18, delay: 0.1 });
    playTone({ freq: 659, type: 'sine', dur: 0.16, vol: 0.18, delay: 0.2 });
    playTone({ freq: 880, type: 'triangle', dur: 0.26, vol: 0.2, delay: 0.3 });
  },
  relicPick() {
    playTone({ freq: 392, type: 'triangle', dur: 0.1, vol: 0.16 });
    playTone({ freq: 587, type: 'triangle', dur: 0.18, vol: 0.18, delay: 0.08 });
  },
  campfire() {
    playTone({ freq: 330, endFreq: 494, type: 'sine', dur: 0.24, vol: 0.15 });
  },
  bossRoar() {
    playTone({ freq: 110, endFreq: 42, type: 'sawtooth', dur: 0.45, vol: 0.25 });
    playTone({ freq: 146, endFreq: 62, type: 'square', dur: 0.4, vol: 0.16, delay: 0.06 });
  },
  victory() {
    const notes = [392, 494, 587, 784];
    notes.forEach((f, idx) => playTone({ freq: f, type: 'triangle', dur: 0.22, vol: 0.2, delay: idx * 0.11 }));
  },
  gameOver() {
    const notes = [293, 261, 220, 174];
    notes.forEach((f, idx) => playTone({ freq: f, type: 'sawtooth', dur: 0.26, vol: 0.16, delay: idx * 0.14 }));
  },
  dialogueBlip() {
    playTone({ freq: 440, endFreq: 520, type: 'square', dur: 0.04, vol: 0.06 });
  },
  shrineChime() {
    playTone({ freq: 523, type: 'sine', dur: 0.16, vol: 0.15 });
    playTone({ freq: 659, type: 'triangle', dur: 0.24, vol: 0.16, delay: 0.1 });
  },
  hexDetonate() {
    playTone({ freq: 140, endFreq: 48, type: 'sawtooth', dur: 0.22, vol: 0.2 });
  },
  phaseShift() {
    playTone({ freq: 180, endFreq: 520, type: 'sawtooth', dur: 0.26, vol: 0.18 });
  },
  critHit() {
    playTone({ freq: 587, endFreq: 880, type: 'triangle', dur: 0.1, vol: 0.18 });
  },
  deathDefiance() {
    playTone({ freq: 261, type: 'triangle', dur: 0.16, vol: 0.2 });
    playTone({ freq: 392, type: 'triangle', dur: 0.16, vol: 0.2, delay: 0.1 });
    playTone({ freq: 523, type: 'sine', dur: 0.28, vol: 0.22, delay: 0.2 });
  },
  swampThunder() {
    playTone({ freq: 72, endFreq: 32, type: 'sawtooth', dur: 0.55, vol: 0.1 });
  },
  whistle() {
    playTone({ freq: 1180, endFreq: 1480, type: 'sine', dur: 0.08, vol: 0.14 });
    playTone({ freq: 1320, endFreq: 1580, type: 'sine', dur: 0.11, vol: 0.14, delay: 0.1 });
  },
  bottleShatter() {
    playTone({ freq: 1420, endFreq: 680, type: 'triangle', dur: 0.06, vol: 0.16 });
    playTone({ freq: 1960, endFreq: 920, type: 'square', dur: 0.05, vol: 0.11, delay: 0.02 });
    playTone({ freq: 240, endFreq: 95, type: 'sawtooth', dur: 0.18, vol: 0.14, delay: 0.03 });
  },
};

// Southern Minor-Pentatonic Bass + Swamp Harmonica Sequencer
const ACT_SCALES = [
  [146.83, 174.61, 196.0, 207.65, 220.0, 261.63], // Act 1: D minor blues
  [130.81, 155.56, 174.61, 185.0, 196.0, 233.08], // Act 2: C minor swamp
  [164.81, 196.0, 220.0, 233.08, 246.94, 293.66], // Act 3: E grit
  [110.0, 130.81, 146.83, 155.56, 164.81, 196.0],  // Act 4: A deep staircase
];

// Per-Act Southern Gothic Moods
const ACT_MOODS = [
  {
    // Act I: 280ms fingerpicked pine-woods blues
    intervalMs: 280,
    bossIntervalMs: 205,
    bassPattern: [0, -1, 2, 0, 3, -1, 4, 2],
    bossBassPattern: [0, 0, 3, 2, 0, 4, 3, 1],
    leadSteps: [1, 3, 5, 7],
    bassType: 'triangle',
    leadType: 'sine',
    bassDur: 0.24,
    leadDur: 0.14,
    bassVol: 0.08,
    leadVol: 0.038,
  },
  {
    // Act II: 250ms moody wet-cypress drone
    intervalMs: 250,
    bossIntervalMs: 190,
    bassPattern: [0, 0, -1, 2, 0, -1, 1, 3],
    bossBassPattern: [0, 2, 0, 3, 4, 3, 1, 0],
    leadSteps: [2, 6],
    bassType: 'sawtooth',
    leadType: 'sine',
    bassDur: 0.26,
    leadDur: 0.18,
    bassVol: 0.055,
    leadVol: 0.035,
  },
  {
    // Act III: 205ms '67 roadhouse pulse
    intervalMs: 205,
    bossIntervalMs: 160,
    bassPattern: [0, 2, 0, 3, 4, 3, 2, 1],
    bossBassPattern: [0, 0, 3, 4, 5, 3, 2, 1],
    leadSteps: [1, 3, 5, 7],
    bassType: 'triangle',
    leadType: 'triangle',
    bassDur: 0.17,
    leadDur: 0.11,
    bassVol: 0.09,
    leadVol: 0.042,
  },
  {
    // Act IV: 270ms Staircase dirge
    intervalMs: 270,
    bossIntervalMs: 195,
    bassPattern: [0, -1, 0, 4, -1, 3, 1, -1],
    bossBassPattern: [0, 4, 0, 3, 5, 3, 2, 1],
    leadSteps: [0, 4],
    bassType: 'triangle',
    leadType: 'sine',
    bassDur: 0.28,
    leadDur: 0.22,
    bassVol: 0.085,
    leadVol: 0.04,
  },
];

function clearMusicTimer() {
  if (musicTimer) {
    clearInterval(musicTimer);
    musicTimer = null;
    currentIntervalMs = 0;
  }
}

export function setMusicEnabled(enabled) {
  musicEnabled = !!enabled;
  if (!musicEnabled) stopSwampMusic();
}

export function isMusicEnabled() {
  return musicEnabled;
}

export function startSwampMusic(actIdx = 0, isBoss = false) {
  currentAct = actIdx;
  currentBoss = isBoss;
  musicWanted = true;
  if (!musicEnabled || isMuted()) {
    clearMusicTimer();
    return;
  }
  const mood = ACT_MOODS[currentAct % ACT_MOODS.length];
  const intervalMs = isBoss ? mood.bossIntervalMs : mood.intervalMs;
  if (musicTimer && currentIntervalMs === intervalMs) return;
  clearMusicTimer();
  currentIntervalMs = intervalMs;
  musicStep = 0;
  musicTimer = setInterval(() => {
    if (!musicEnabled || isMuted()) {
      clearMusicTimer();
      return;
    }
    const ac = ensureCtx();
    if (!ac || ac.state !== 'running') return;

    const activeMood = ACT_MOODS[currentAct % ACT_MOODS.length];
    const scale = ACT_SCALES[currentAct % ACT_SCALES.length];
    const bassPattern = currentBoss ? activeMood.bossBassPattern : activeMood.bassPattern;
    const step = musicStep % bassPattern.length;
    const idx = bassPattern[step];
    if (idx >= 0) {
      playTone({
        freq: scale[idx % scale.length] * 0.5,
        type: currentBoss && activeMood.bassType === 'triangle' ? 'triangle' : activeMood.bassType,
        dur: currentBoss ? Math.min(0.18, activeMood.bassDur * 0.8) : activeMood.bassDur,
        vol: activeMood.bassVol,
      });
    }
    if (currentBoss ? (musicStep % 2 === 1) : activeMood.leadSteps.includes(step)) {
      const leadIdx = (musicStep * (currentAct === 2 ? 2 : 3) + currentAct) % scale.length;
      playTone({
        freq: scale[leadIdx] * (currentAct === 3 && !currentBoss ? 1.5 : 2),
        type: currentBoss ? 'square' : activeMood.leadType,
        dur: currentBoss ? 0.11 : activeMood.leadDur,
        vol: currentBoss ? 0.045 : activeMood.leadVol,
      });
    }
    musicStep++;
  }, intervalMs);
}

export function stopSwampMusic() {
  musicWanted = false;
  clearMusicTimer();
}

onVolumeChange(({ muted }) => {
  if (muted) {
    clearMusicTimer();
  } else if (musicWanted && musicEnabled) {
    startSwampMusic(currentAct, currentBoss);
  }
});
