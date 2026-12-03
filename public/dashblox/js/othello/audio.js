// Authentic 1984 Macintosh 128K 1-Bit Square-Wave Audio Synthesizer
// Respects DashBlox global volume (bv_volume) and mute (bv_muted).
import { getEffectiveGain, isMuted } from '../core/audio.js';

let ctx = null;

function ensureCtx() {
  if (typeof window === 'undefined') return null;
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
  }
  if (ctx.state === 'suspended') {
    ctx.resume().catch(() => {});
  }
  return ctx;
}

function tone(freq, dur, { type = 'square', gain = 0.08, delay = 0, slideTo = null } = {}) {
  if (isMuted()) return;
  const ac = ensureCtx();
  if (!ac) return;
  const eff = getEffectiveGain(gain);
  if (eff <= 0.0001) return;

  const t0 = ac.currentTime + delay;
  const osc = ac.createOscillator();
  const g = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(40, slideTo), t0 + dur);
  }
  g.gain.setValueAtTime(eff, t0);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);

  osc.connect(g);
  g.connect(ac.destination);
  osc.start(t0);
  osc.stop(t0 + dur + 0.01);
}

// 1984 Macintosh 128K MOS 6522 VIA 600 Hz startup beep
export function playMacStartupBeep() {
  tone(600, 0.24, { type: 'square', gain: 0.075 });
}

export function playMacClick() {
  tone(1100, 0.025, { type: 'square', gain: 0.045, slideTo: 700 });
}

export function playPlaceDisc() {
  tone(420, 0.045, { type: 'square', gain: 0.065, slideTo: 240 });
}

export function playFlipTick(idx = 0) {
  const freq = Math.min(1400, 520 + idx * 55);
  tone(freq, 0.032, { type: 'square', gain: 0.045, delay: idx * 0.035 });
}

export function playPassBeep() {
  tone(500, 0.09, { type: 'square', gain: 0.06 });
  tone(380, 0.11, { type: 'square', gain: 0.06, delay: 0.12 });
}

export function playErrorBuzz() {
  tone(180, 0.16, { type: 'sawtooth', gain: 0.07 });
}

export function playTrashCrunch() {
  tone(280, 0.06, { type: 'sawtooth', gain: 0.06, slideTo: 90 });
  tone(190, 0.08, { type: 'square', gain: 0.05, delay: 0.06, slideTo: 75 });
}

// Clarus the Dogcow ("Moof!") synthesized 1-bit gag
export function playMoof() {
  tone(220, 0.11, { type: 'sawtooth', gain: 0.075, slideTo: 165 });
  tone(380, 0.07, { type: 'square', gain: 0.07, delay: 0.12, slideTo: 520 });
}

export function playVictoryChime() {
  const notes = [523.25, 659.25, 783.99, 1046.5];
  notes.forEach((n, i) => {
    tone(n, 0.11, { type: 'square', gain: 0.065, delay: i * 0.1 });
  });
}
