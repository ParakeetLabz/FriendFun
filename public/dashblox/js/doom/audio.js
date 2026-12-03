// DOOMBLOX procedural Web Audio synthesizer: 5-weapon SFX, combat cues, and adaptive synth-metal sequencer.
import {
  getVolume,
  setVolume,
  isMuted,
  setMuted,
  toggleMute,
  getEffectiveGain,
  onVolumeChange,
  haptic,
  hapticPattern,
} from '../core/audio.js';

let ctx = null;
let masterGain = null;
let compressor = null;
let sfxGain = null;
let musicGain = null;
let noiseBuffer = null;

const cooldowns = new Map();

function nowMs() {
  return typeof performance !== 'undefined' && typeof performance.now === 'function'
    ? performance.now()
    : Date.now();
}

function canPlay(key, minMs = 40) {
  const t = nowMs();
  if (cooldowns.has(key) && t - cooldowns.get(key) < minMs) return false;
  cooldowns.set(key, t);
  return true;
}

function jitter(amt = 0.08) {
  return 1 + (Math.random() * 2 - 1) * amt;
}

function ensureNoiseBuffer(audioCtx) {
  if (noiseBuffer && noiseBuffer.sampleRate === audioCtx.sampleRate) return noiseBuffer;
  const length = Math.max(1, Math.floor(audioCtx.sampleRate * 1.5));
  const buf = audioCtx.createBuffer(1, length, audioCtx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < length; i++) {
    data[i] = Math.random() * 2 - 1;
  }
  noiseBuffer = buf;
  return noiseBuffer;
}

function syncMasterGain() {
  if (!ctx || !masterGain) return;
  try {
    const gain = getEffectiveGain(1);
    const target = gain <= 0 ? 0.0001 : Math.max(0.0001, gain);
    masterGain.gain.setTargetAtTime(target, ctx.currentTime, 0.02);
  } catch { /* ignore */ }
}

function ensureContext() {
  if (typeof window === 'undefined') return null;
  if (ctx) {
    if (ctx.state === 'suspended') {
      try { ctx.resume().catch(() => {}); } catch { /* ignore */ }
    }
    return ctx;
  }
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtx) return null;

  try {
    ctx = new AudioCtx();
    compressor = ctx.createDynamicsCompressor();
    compressor.threshold.setValueAtTime(-14, ctx.currentTime);
    compressor.knee.setValueAtTime(18, ctx.currentTime);
    compressor.ratio.setValueAtTime(6, ctx.currentTime);
    compressor.attack.setValueAtTime(0.003, ctx.currentTime);
    compressor.release.setValueAtTime(0.18, ctx.currentTime);

    masterGain = ctx.createGain();
    sfxGain = ctx.createGain();
    musicGain = ctx.createGain();

    sfxGain.gain.setValueAtTime(0.9, ctx.currentTime);
    musicGain.gain.setValueAtTime(0.42, ctx.currentTime);

    sfxGain.connect(compressor);
    musicGain.connect(compressor);
    compressor.connect(masterGain);
    masterGain.connect(ctx.destination);

    ensureNoiseBuffer(ctx);
    syncMasterGain();
    return ctx;
  } catch {
    ctx = null;
    masterGain = null;
    compressor = null;
    sfxGain = null;
    musicGain = null;
    return null;
  }
}

onVolumeChange(() => {
  syncMasterGain();
});

export function unlockAudio() {
  const c = ensureContext();
  if (!c) return false;
  try {
    if (c.state === 'suspended') {
      c.resume().catch(() => {});
    }
    syncMasterGain();
    return true;
  } catch {
    return false;
  }
}

function withAudio(fn) {
  if (isMuted()) return false;
  const c = ensureContext();
  if (!c || !sfxGain) return false;
  try {
    if (c.state === 'suspended') {
      c.resume().catch(() => {});
    }
    fn(c, sfxGain, c.currentTime);
    return true;
  } catch {
    return false;
  }
}

function playTone(c, dest, t, {
  type = 'sawtooth',
  freq = 220,
  endFreq = null,
  dur = 0.14,
  vol = 0.2,
  attack = 0.005,
  delay = 0,
  filterFreq = 0,
  filterType = 'lowpass',
  q = 1,
} = {}) {
  const start = t + delay;
  const stop = start + dur + 0.03;
  const osc = c.createOscillator();
  const gain = c.createGain();

  osc.type = type;
  osc.frequency.setValueAtTime(Math.max(20, freq), start);
  if (endFreq !== null && endFreq !== freq) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), start + dur);
  }

  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), start + Math.min(attack, dur * 0.4));
  gain.gain.exponentialRampToValueAtTime(0.0001, start + dur);

  if (filterFreq > 0) {
    const flt = c.createBiquadFilter();
    flt.type = filterType;
    flt.frequency.setValueAtTime(filterFreq, start);
    flt.Q.setValueAtTime(q, start);
    osc.connect(flt).connect(gain).connect(dest);
  } else {
    osc.connect(gain).connect(dest);
  }

  osc.start(start);
  osc.stop(stop);
}

function playNoise(c, dest, t, {
  dur = 0.14,
  vol = 0.18,
  filterFreq = 1200,
  endFilterFreq = null,
  filterType = 'bandpass',
  q = 1.2,
  delay = 0,
  attack = 0.004,
} = {}) {
  const buf = ensureNoiseBuffer(c);
  if (!buf) return;
  const start = t + delay;
  const src = c.createBufferSource();
  src.buffer = buf;

  const flt = c.createBiquadFilter();
  flt.type = filterType;
  flt.frequency.setValueAtTime(Math.max(40, filterFreq), start);
  if (endFilterFreq !== null && endFilterFreq !== filterFreq) {
    flt.frequency.exponentialRampToValueAtTime(Math.max(40, endFilterFreq), start + dur);
  }
  flt.Q.setValueAtTime(q, start);

  const gain = c.createGain();
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), start + Math.min(attack, dur * 0.3));
  gain.gain.exponentialRampToValueAtTime(0.0001, start + dur);

  src.connect(flt).connect(gain).connect(dest);
  src.start(start, Math.random() * 0.4);
  src.stop(start + dur + 0.02);
}

export const doomSfx = {
  get muted() {
    return isMuted();
  },
  set muted(val) {
    setMuted(val);
  },
  unlock: unlockAudio,
  isMuted,
  setMuted,
  toggleMute,
  getVolume,
  setVolume,

  gauntlet() {
    if (!canPlay('gauntlet', 80)) return;
    withAudio((c, dest, t) => {
      const j = jitter(0.06);
      playNoise(c, dest, t, { dur: 0.14, vol: 0.24, filterFreq: 1900 * j, endFilterFreq: 420, filterType: 'bandpass', q: 1.6 });
      playTone(c, dest, t, { type: 'sawtooth', freq: 340 * j, endFreq: 85, dur: 0.16, vol: 0.2, filterFreq: 1600 });
      playTone(c, dest, t, { type: 'sine', freq: 140 * j, endFreq: 52, dur: 0.15, vol: 0.22 });
    });
    hapticPattern('tap');
  },

  glorySlash() {
    this.gauntlet();
  },

  gloryKill() {
    if (!canPlay('gloryKill', 80)) return;
    withAudio((c, dest, t) => {
      playTone(c, dest, t, { type: 'triangle', freq: 523.25, endFreq: 1046.5, dur: 0.14, vol: 0.22 });
      playTone(c, dest, t, { type: 'sine', freq: 783.99, dur: 0.2, vol: 0.18, delay: 0.04 });
      playTone(c, dest, t, { type: 'sawtooth', freq: 130, endFreq: 55, dur: 0.22, vol: 0.2, filterFreq: 800 });
    });
    hapticPattern('combo');
  },

  pistol() {
    if (!canPlay('pistol', 55)) return;
    withAudio((c, dest, t) => {
      const j = jitter(0.05);
      playTone(c, dest, t, { type: 'sawtooth', freq: 920 * j, endFreq: 180, dur: 0.11, vol: 0.2, filterFreq: 2600 });
      playTone(c, dest, t, { type: 'triangle', freq: 320 * j, endFreq: 95, dur: 0.09, vol: 0.16 });
      playNoise(c, dest, t, { dur: 0.06, vol: 0.16, filterFreq: 2400, filterType: 'highpass' });
    });
    haptic(8);
  },

  shotgun() {
    if (!canPlay('shotgun', 140)) return;
    withAudio((c, dest, t) => {
      const j = jitter(0.05);
      playNoise(c, dest, t, { dur: 0.28, vol: 0.34, filterFreq: 1800 * j, endFilterFreq: 280, filterType: 'lowpass', q: 0.8 });
      playTone(c, dest, t, { type: 'sawtooth', freq: 175 * j, endFreq: 42, dur: 0.24, vol: 0.3, filterFreq: 750 });
      playTone(c, dest, t, { type: 'square', freq: 440, endFreq: 220, dur: 0.05, vol: 0.1, delay: 0.24 });
      playNoise(c, dest, t, { dur: 0.055, vol: 0.12, filterFreq: 2800, filterType: 'bandpass', delay: 0.28 });
    });
    hapticPattern('hit');
  },

  chaingun() {
    if (!canPlay('chaingun', 45)) return;
    withAudio((c, dest, t) => {
      const j = jitter(0.07);
      playTone(c, dest, t, { type: 'sawtooth', freq: 620 * j, endFreq: 145, dur: 0.065, vol: 0.16, filterFreq: 2100 });
      playNoise(c, dest, t, { dur: 0.045, vol: 0.14, filterFreq: 2100 * j, filterType: 'bandpass', q: 1.5 });
    });
    haptic(6);
  },

  rocket() {
    if (!canPlay('rocket', 160)) return;
    withAudio((c, dest, t) => {
      const j = jitter(0.04);
      playTone(c, dest, t, { type: 'sawtooth', freq: 240 * j, endFreq: 72, dur: 0.26, vol: 0.24, filterFreq: 900 });
      playNoise(c, dest, t, { dur: 0.32, vol: 0.24, filterFreq: 950, endFilterFreq: 2200, filterType: 'bandpass', q: 1.2 });
    });
    hapticPattern('hit');
  },

  rocketExplosion() {
    if (!canPlay('rocketExplosion', 80)) return;
    withAudio((c, dest, t) => {
      const j = jitter(0.06);
      playTone(c, dest, t, { type: 'sine', freq: 135 * j, endFreq: 28, dur: 0.45, vol: 0.36 });
      playTone(c, dest, t, { type: 'sawtooth', freq: 95 * j, endFreq: 34, dur: 0.38, vol: 0.24, filterFreq: 480 });
      playNoise(c, dest, t, { dur: 0.48, vol: 0.36, filterFreq: 1350, endFilterFreq: 180, filterType: 'lowpass', q: 0.9 });
    });
    hapticPattern('crash');
  },

  barrel() {
    if (!canPlay('barrel', 65)) return;
    withAudio((c, dest, t) => {
      const j = jitter(0.08);
      playTone(c, dest, t, { type: 'sine', freq: 150 * j, endFreq: 30, dur: 0.48, vol: 0.36 });
      playTone(c, dest, t, { type: 'square', freq: 220 * j, endFreq: 48, dur: 0.26, vol: 0.18, filterFreq: 680 });
      playNoise(c, dest, t, { dur: 0.52, vol: 0.38, filterFreq: 2200, endFilterFreq: 200, filterType: 'lowpass' });
    });
    hapticPattern('crash');
  },

  enemyHit(heavy = false) {
    if (!canPlay('enemyHit', 35)) return;
    withAudio((c, dest, t) => {
      const j = jitter(0.08);
      playTone(c, dest, t, {
        type: 'triangle',
        freq: (heavy ? 240 : 420) * j,
        endFreq: heavy ? 90 : 190,
        dur: heavy ? 0.11 : 0.065,
        vol: heavy ? 0.2 : 0.14,
      });
      playNoise(c, dest, t, { dur: 0.04, vol: 0.11, filterFreq: 2600 * j, filterType: 'bandpass' });
    });
  },

  enemyKill(isBoss = false) {
    if (!canPlay(isBoss ? 'bossKill' : 'enemyKill', isBoss ? 200 : 45)) return;
    withAudio((c, dest, t) => {
      const j = jitter(0.06);
      if (isBoss) {
        playTone(c, dest, t, { type: 'sine', freq: 120, endFreq: 26, dur: 0.7, vol: 0.38 });
        playNoise(c, dest, t, { dur: 0.65, vol: 0.34, filterFreq: 1800, endFilterFreq: 160, filterType: 'lowpass' });
        [220, 329.63, 440, 659.25].forEach((f, idx) => {
          playTone(c, dest, t, { type: 'sawtooth', freq: f, dur: 0.28, vol: 0.16, delay: 0.1 + idx * 0.07, filterFreq: 2200 });
        });
      } else {
        playTone(c, dest, t, { type: 'sawtooth', freq: 340 * j, endFreq: 75, dur: 0.18, vol: 0.2, filterFreq: 1400 });
        playTone(c, dest, t, { type: 'triangle', freq: 680 * j, endFreq: 1020, dur: 0.09, vol: 0.12, delay: 0.03 });
        playNoise(c, dest, t, { dur: 0.14, vol: 0.16, filterFreq: 1500, endFilterFreq: 350, filterType: 'lowpass' });
      }
    });
    if (isBoss) hapticPattern('win');
  },

  enemyTelegraph(enemyType = 'trooper') {
    if (!canPlay('telegraph', 95)) return;
    withAudio((c, dest, t) => {
      const isHeavy = enemyType === 'baron' || String(enemyType).startsWith('boss');
      const base = isHeavy ? 180 : enemyType === 'hound' ? 460 : 320;
      playTone(c, dest, t, {
        type: isHeavy ? 'sawtooth' : 'square',
        freq: base * jitter(0.05),
        endFreq: base * 1.65,
        dur: isHeavy ? 0.24 : 0.14,
        vol: isHeavy ? 0.16 : 0.11,
        filterFreq: 1500,
      });
    });
  },

  pickup(category = 'health') {
    if (!canPlay('pickup', 30)) return;
    withAudio((c, dest, t) => {
      if (category === 'ammo') {
        playTone(c, dest, t, { type: 'square', freq: 440, endFreq: 660, dur: 0.07, vol: 0.12, filterFreq: 1800 });
        playTone(c, dest, t, { type: 'triangle', freq: 880, dur: 0.09, vol: 0.14, delay: 0.045 });
      } else if (category === 'armor') {
        playTone(c, dest, t, { type: 'triangle', freq: 523.25, dur: 0.08, vol: 0.15 });
        playTone(c, dest, t, { type: 'sine', freq: 783.99, dur: 0.14, vol: 0.15, delay: 0.05 });
      } else {
        playTone(c, dest, t, { type: 'sine', freq: 587.33, dur: 0.08, vol: 0.16 });
        playTone(c, dest, t, { type: 'triangle', freq: 880, dur: 0.14, vol: 0.16, delay: 0.05 });
      }
    });
    hapticPattern('collect');
  },

  orb() {
    if (!canPlay('orb', 80)) return;
    withAudio((c, dest, t) => {
      [440, 554.37, 659.25, 880, 1108.73].forEach((f, idx) => {
        playTone(c, dest, t, { type: 'sawtooth', freq: f, dur: 0.2, vol: 0.13, delay: idx * 0.045, filterFreq: 2600 });
      });
    });
    hapticPattern('combo');
  },

  keycard() {
    if (!canPlay('keycard', 90)) return;
    withAudio((c, dest, t) => {
      [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((f, idx) => {
        playTone(c, dest, t, { type: 'triangle', freq: f, dur: 0.18, vol: 0.18, delay: idx * 0.055 });
      });
    });
    hapticPattern('win');
  },

  portalUnlock() {
    if (!canPlay('portalUnlock', 200)) return;
    withAudio((c, dest, t) => {
      playTone(c, dest, t, { type: 'sawtooth', freq: 146.83, endFreq: 293.66, dur: 0.45, vol: 0.18, filterFreq: 1400 });
      [293.66, 440, 587.33, 880].forEach((f, idx) => {
        playTone(c, dest, t, { type: 'triangle', freq: f, dur: 0.34, vol: 0.16, delay: 0.08 + idx * 0.07 });
      });
    });
    hapticPattern('win');
  },

  portalWarp() {
    if (!canPlay('portalWarp', 200)) return;
    withAudio((c, dest, t) => {
      playTone(c, dest, t, { type: 'sine', freq: 220, endFreq: 1320, dur: 0.42, vol: 0.24 });
      playTone(c, dest, t, { type: 'triangle', freq: 330, endFreq: 1760, dur: 0.38, vol: 0.16, delay: 0.05 });
      playNoise(c, dest, t, { dur: 0.4, vol: 0.18, filterFreq: 600, endFilterFreq: 3400, filterType: 'bandpass', q: 2.0 });
    });
    hapticPattern('combo');
  },

  dash() {
    if (!canPlay('dash', 70)) return;
    withAudio((c, dest, t) => {
      playNoise(c, dest, t, { dur: 0.16, vol: 0.22, filterFreq: 2600, endFilterFreq: 700, filterType: 'bandpass', q: 1.5 });
      playTone(c, dest, t, { type: 'sine', freq: 480, endFreq: 180, dur: 0.13, vol: 0.14 });
    });
    haptic(10);
  },

  jump() {
    if (!canPlay('jump', 60)) return;
    withAudio((c, dest, t) => {
      playTone(c, dest, t, { type: 'triangle', freq: 220 * jitter(0.05), endFreq: 480, dur: 0.12, vol: 0.15 });
    });
  },

  jumpPad() {
    if (!canPlay('jumpPad', 90)) return;
    withAudio((c, dest, t) => {
      playTone(c, dest, t, { type: 'sawtooth', freq: 180, endFreq: 860, dur: 0.28, vol: 0.2, filterFreq: 2200 });
      playTone(c, dest, t, { type: 'sine', freq: 360, endFreq: 1280, dur: 0.25, vol: 0.15, delay: 0.03 });
    });
    hapticPattern('combo');
  },

  playerHurt(amount = 10) {
    if (!canPlay('playerHurt', 90)) return;
    withAudio((c, dest, t) => {
      const heavy = amount >= 20;
      playTone(c, dest, t, { type: 'sawtooth', freq: heavy ? 145 : 190, endFreq: 52, dur: 0.22, vol: 0.26, filterFreq: 750 });
      playNoise(c, dest, t, { dur: 0.12, vol: 0.18, filterFreq: 650, filterType: 'lowpass' });
    });
    hapticPattern('hit');
  },

  modSelect() {
    if (!canPlay('modSelect', 80)) return;
    withAudio((c, dest, t) => {
      [587.33, 880, 1174.66].forEach((f, idx) => {
        playTone(c, dest, t, { type: 'triangle', freq: f, dur: 0.18, vol: 0.18, delay: idx * 0.055 });
      });
    });
    hapticPattern('collect');
  },

  bossRoar() {
    if (!canPlay('bossRoar', 350)) return;
    withAudio((c, dest, t) => {
      playTone(c, dest, t, { type: 'sawtooth', freq: 92, endFreq: 48, dur: 0.72, vol: 0.3, filterFreq: 620 });
      playTone(c, dest, t, { type: 'sawtooth', freq: 138, endFreq: 68, dur: 0.68, vol: 0.2, delay: 0.04, filterFreq: 850 });
      playNoise(c, dest, t, { dur: 0.6, vol: 0.22, filterFreq: 480, endFilterFreq: 180, filterType: 'lowpass' });
    });
    hapticPattern('crash');
  },

  sectorClear() {
    if (!canPlay('sectorClear', 250)) return;
    withAudio((c, dest, t) => {
      [440, 554.37, 659.25, 880, 1108.73].forEach((f, idx) => {
        playTone(c, dest, t, { type: 'triangle', freq: f, dur: 0.24, vol: 0.2, delay: idx * 0.08 });
      });
    });
    hapticPattern('win');
  },

  gameOver() {
    if (!canPlay('gameOver', 300)) return;
    withAudio((c, dest, t) => {
      [329.63, 293.66, 246.94, 164.81].forEach((f, idx) => {
        playTone(c, dest, t, { type: 'sawtooth', freq: f, endFreq: f * 0.85, dur: 0.26, vol: 0.2, delay: idx * 0.14, filterFreq: 1100 });
      });
    });
  },

  playEvent(ev) {
    if (!ev || typeof ev !== 'object') return;
    switch (ev.type) {
      case 'shoot': {
        const w = String(ev.weaponId ?? ev.slot ?? '');
        if (w === 'gauntlet' || w === '1') this.gauntlet();
        else if (w === 'pistol' || w === '2') this.pistol();
        else if (w === 'shotgun' || w === '3') this.shotgun();
        else if (w === 'chaingun' || w === '4') this.chaingun();
        else if (w === 'rocket' || w === '5') this.rocket();
        break;
      }
      case 'hit':
        if (ev.isExplosion) this.rocketExplosion();
        else this.enemyHit(Boolean(ev.heavy || (ev.damage ?? 0) >= 35));
        break;
      case 'kill':
        if (ev.isGlory || ev.weaponId === 'gauntlet') this.gloryKill();
        this.enemyKill(Boolean(ev.isBoss));
        break;
      case 'barrel':
        this.barrel();
        break;
      case 'explosion':
        if (ev.source === 'rocket' || ev.kind === 'rocket' || ev.weaponId === 'rocket') this.rocketExplosion();
        else this.barrel();
        break;
      case 'telegraph':
      case 'enemy_telegraph':
        this.enemyTelegraph(ev.enemyType);
        break;
      case 'pickup': {
        const pt = String(ev.pickupType || ev.kind || ev.id || '');
        if (pt.startsWith('orb_') || ev.category === 'orb') this.orb();
        else if (pt.startsWith('key_') || ev.category === 'key') this.keycard();
        else this.pickup(ev.category || (pt.includes('armor') ? 'armor' : pt.includes('shell') || pt.includes('energy') || pt.includes('rocket') ? 'ammo' : 'health'));
        break;
      }
      case 'key':
        this.keycard();
        if (ev.portalUnlocked) this.portalUnlock();
        break;
      case 'portal_unlock':
        this.portalUnlock();
        break;
      case 'portal':
        if (ev.action === 'unlock') this.portalUnlock();
        else this.portalWarp();
        break;
      case 'sector_clear':
        this.sectorClear();
        break;
      case 'mod_select':
        this.modSelect();
        break;
      case 'dash':
        this.dash();
        break;
      case 'jump':
        if (ev.viaPad || ev.isPad || ev.isJumpPad || ev.pad) this.jumpPad();
        else this.jump();
        break;
      case 'jump_pad':
        this.jumpPad();
        break;
      case 'damage':
        this.playerHurt(ev.amount ?? 10);
        break;
      case 'boss_spawn':
      case 'boss_phase':
        this.bossRoar();
        break;
      case 'boss_defeat':
        this.enemyKill(true);
        break;
      case 'game_over':
        this.gameOver();
        break;
      default:
        break;
    }
  },
};

// Adaptive Synth-Metal Lookahead Sequencer (E Phrygian / Cyber-Arcade Groove)
const STEP_DUR_SEC = 0.11; // ~136 BPM 16th-note pulse
const LOOKAHEAD_SEC = 0.12;
const BASS_PATTERN = [
  82.41, 82.41, 0, 82.41,
  98.0, 82.41, 0, 110.0,
  82.41, 82.41, 87.31, 82.41,
  123.47, 110.0, 98.0, 87.31,
];
const LEAD_PATTERN = [
  329.63, 0, 392.0, 0,
  349.23, 0, 329.63, 293.66,
  329.63, 0, 440.0, 0,
  493.88, 440.0, 392.0, 349.23,
];

let musicTimer = null;
let musicRunning = false;
let combatIntensity = 0.35;
let nextNoteTime = 0;
let stepIndex = 0;

function scheduleMusicStep(c, dest, step, t, intensity) {
  const s = step % 16;

  // Punchy Kick on quarter beats + extra double-kick when combat intensity is high
  if (s % 4 === 0 || (intensity >= 0.72 && (s === 6 || s === 14))) {
    playTone(c, dest, t, { type: 'sine', freq: 128, endFreq: 38, dur: 0.11, vol: 0.32 });
  }

  // Snare backbeat on beats 2 & 4
  if ((s === 4 || s === 12) && intensity >= 0.2) {
    playNoise(c, dest, t, { dur: 0.11, vol: 0.18 + intensity * 0.08, filterFreq: 1900, filterType: 'bandpass', q: 0.9 });
    playTone(c, dest, t, { type: 'triangle', freq: 185, endFreq: 90, dur: 0.08, vol: 0.12 });
  }

  // Crisp cyber hi-hat on 8th / 16th subdivisions
  if (s % 2 === 1 || intensity >= 0.55) {
    playNoise(c, dest, t, { dur: 0.032, vol: 0.045 + intensity * 0.035, filterFreq: 6200, filterType: 'highpass', q: 1.4 });
  }

  // Driving palm-muted synth-metal bassline
  const bassFreq = BASS_PATTERN[s];
  if (bassFreq > 0 && (s % 2 === 0 || intensity >= 0.3)) {
    const cutoff = 420 + intensity * 1150;
    playTone(c, dest, t, {
      type: 'sawtooth',
      freq: bassFreq,
      dur: 0.095,
      vol: 0.14 + intensity * 0.08,
      filterFreq: cutoff,
      q: 2.2,
    });
  }

  // Aggressive gated cyber-lead at medium/high combat intensity
  const leadFreq = LEAD_PATTERN[s];
  if (leadFreq > 0 && intensity >= 0.52) {
    playTone(c, dest, t, {
      type: intensity >= 0.8 ? 'square' : 'sawtooth',
      freq: leadFreq,
      dur: 0.12,
      vol: 0.06 + (intensity - 0.5) * 0.12,
      filterFreq: 2400,
    });
  }
}

function schedulerTick() {
  if (!musicRunning || isMuted()) return;
  const c = ctx;
  if (!c || !musicGain || c.state !== 'running') return;

  try {
    if (nextNoteTime < c.currentTime - 0.15) {
      nextNoteTime = c.currentTime + 0.02;
    }
    while (nextNoteTime < c.currentTime + LOOKAHEAD_SEC) {
      scheduleMusicStep(c, musicGain, stepIndex, nextNoteTime, combatIntensity);
      nextNoteTime += STEP_DUR_SEC;
      stepIndex = (stepIndex + 1) % 64;
    }
  } catch { /* ignore */ }
}

export function setCombatIntensity(level = 0.5) {
  const n = Number(level);
  if (!Number.isFinite(n)) return combatIntensity;
  const normalized = n > 1 ? Math.min(1, n * 0.5) : Math.max(0, n);
  combatIntensity = normalized;
  if (ctx && musicGain) {
    try {
      const target = 0.34 + combatIntensity * 0.22;
      musicGain.gain.setTargetAtTime(target, ctx.currentTime, 0.12);
    } catch { /* ignore */ }
  }
  return combatIntensity;
}

export function startMusic(opts = null) {
  if (opts && typeof opts === 'object' && opts.intensity !== undefined) {
    setCombatIntensity(opts.intensity);
  }
  if (musicRunning) return true;
  const c = ensureContext();
  if (!c) return false;
  try {
    if (c.state === 'suspended') {
      c.resume().catch(() => {});
    }
    syncMasterGain();
    musicRunning = true;
    stepIndex = 0;
    nextNoteTime = c.currentTime + 0.04;
    musicTimer = setInterval(schedulerTick, 25);
    return true;
  } catch {
    musicRunning = false;
    return false;
  }
}

export function stopMusic() {
  musicRunning = false;
  if (musicTimer !== null) {
    clearInterval(musicTimer);
    musicTimer = null;
  }
}

if (typeof window !== 'undefined') {
  window.addEventListener('pagehide', stopMusic);
}
