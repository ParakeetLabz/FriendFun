// Procedural Web Audio synth, Orchid chord engine, Juno chorus, Sidechain, Psychedelic FX & WAV Export for BeatBlox Studio.
import { isMuted, getVolume } from '../core/audio.js';
import {
  SYNTH_SCALE_HZ,
  MOOD_VOICINGS,
  VOICING_MODES,
  SYNTH_MODES,
  BASS_MODES,
  DEFAULT_PSYCH_FX,
  STEPS_PER_BAR,
  clampFxParams,
  expandChordVoicing,
  pickArpNote,
  swingStepDelaySec,
} from './specs.js';

let ctx = null;
let graph = null;
let noiseBuffer = null;
let psychMode = false;
let currentMood = 'currents_dream';
let currentVoicing = 'open';
let currentSynthMode = 'pad';
let currentBassMode = 'picked';
let sidechainEnabled = true;
let fxState = { ...DEFAULT_PSYCH_FX };
let feverBoost = 0;
let freqData = null;

function makeDistortionCurve(amount = 14) {
  const n = 256;
  const curve = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const x = (i * 2) / n - 1;
    curve[i] = ((3 + amount) * x * 20 * (Math.PI / 180)) / (Math.PI + amount * Math.abs(x));
  }
  return curve;
}

function makeReverbImpulse(ac, seconds = 2.2, decay = 2.5) {
  const rate = ac.sampleRate;
  const length = Math.floor(rate * seconds);
  const impulse = ac.createBuffer(2, length, rate);
  for (let ch = 0; ch < 2; ch++) {
    const data = impulse.getChannelData(ch);
    let lp = 0;
    for (let i = 0; i < length; i++) {
      const env = Math.pow(1 - i / length, decay);
      const white = (Math.random() * 2 - 1) * env;
      lp = lp * 0.68 + white * 0.32;
      data[i] = lp;
    }
  }
  return impulse;
}

function getNoiseBuffer(ac) {
  if (noiseBuffer && noiseBuffer.sampleRate === ac.sampleRate) return noiseBuffer;
  const len = Math.floor(ac.sampleRate * 0.5);
  const buf = ac.createBuffer(1, len, ac.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  if (ac === ctx) noiseBuffer = buf;
  return buf;
}

function buildAudioGraph(ac, withAnalyser = true) {
  const masterIn = ac.createGain();
  const sidechainGain = ac.createGain();
  sidechainGain.gain.value = 1.0;

  const drumBus = ac.createGain();
  const drumDrive = ac.createWaveShaper();
  drumDrive.curve = makeDistortionCurve(13);
  drumDrive.oversample = '2x';
  const drumDriveGain = ac.createGain();
  const drumDry = ac.createGain();
  const drumComp = ac.createDynamicsCompressor();
  drumComp.threshold.value = -14;
  drumComp.knee.value = 12;
  drumComp.ratio.value = 5;
  drumComp.attack.value = 0.002;
  drumComp.release.value = 0.11;

  // Juno-style BBD Chorus on synth/chord bus
  const chorusDry = ac.createGain();
  const chorusWetL = ac.createGain();
  const chorusWetR = ac.createGain();
  const chorusDelayL = ac.createDelay(0.05);
  const chorusDelayR = ac.createDelay(0.05);
  chorusDelayL.delayTime.value = 0.013;
  chorusDelayR.delayTime.value = 0.017;
  const chorusLfo = ac.createOscillator();
  chorusLfo.type = 'sine';
  chorusLfo.frequency.value = 0.48;
  const chorusDepthL = ac.createGain();
  const chorusDepthR = ac.createGain();
  chorusDepthL.gain.value = 0.0025;
  chorusDepthR.gain.value = -0.0025;
  chorusLfo.connect(chorusDepthL).connect(chorusDelayL.delayTime);
  chorusLfo.connect(chorusDepthR).connect(chorusDelayR.delayTime);
  chorusLfo.start();

  const panL = ac.createStereoPanner ? ac.createStereoPanner() : null;
  const panR = ac.createStereoPanner ? ac.createStereoPanner() : null;
  if (panL && panR) {
    panL.pan.value = -0.68;
    panR.pan.value = 0.68;
  }

  const subHpf = ac.createBiquadFilter();
  subHpf.type = 'highpass';
  subHpf.frequency.value = 28;

  const washoutHpf = ac.createBiquadFilter();
  washoutHpf.type = 'highpass';
  washoutHpf.frequency.value = 24;
  washoutHpf.Q.value = 1.8;

  const lpf = ac.createBiquadFilter();
  lpf.type = 'lowpass';
  lpf.frequency.value = 11000;
  lpf.Q.value = 1.6;

  // 4-stage All-Pass Phaser
  const phaserDry = ac.createGain();
  const phaserWet = ac.createGain();
  const allPasses = Array.from({ length: 4 }, () => {
    const ap = ac.createBiquadFilter();
    ap.type = 'allpass';
    ap.frequency.value = 900;
    ap.Q.value = 1.4;
    return ap;
  });
  for (let i = 0; i < allPasses.length - 1; i++) {
    allPasses[i].connect(allPasses[i + 1]);
  }
  const phaserLfo = ac.createOscillator();
  phaserLfo.type = 'sine';
  phaserLfo.frequency.value = 0.32;
  const phaserLfoGain = ac.createGain();
  phaserLfoGain.gain.value = 650;
  phaserLfo.connect(phaserLfoGain);
  allPasses.forEach((ap) => phaserLfoGain.connect(ap.frequency));
  phaserLfo.start();

  // Tape Delay
  const delayNode = ac.createDelay(1.0);
  delayNode.delayTime.value = 0.28;
  const delayFb = ac.createGain();
  delayFb.gain.value = 0.28;
  const delayTone = ac.createBiquadFilter();
  delayTone.type = 'lowpass';
  delayTone.frequency.value = 2200;
  const delayWet = ac.createGain();
  delayWet.gain.value = 0;

  const wobbleLfo = ac.createOscillator();
  wobbleLfo.type = 'sine';
  wobbleLfo.frequency.value = 1.25;
  const wobbleGain = ac.createGain();
  wobbleGain.gain.value = 0.0018;
  wobbleLfo.connect(wobbleGain).connect(delayNode.delayTime);
  wobbleLfo.start();

  delayNode.connect(delayTone).connect(delayFb).connect(delayNode);
  delayTone.connect(delayWet);

  // Lush Reverb
  const convolver = ac.createConvolver();
  convolver.buffer = makeReverbImpulse(ac, 2.2, 2.5);
  const reverbWet = ac.createGain();
  reverbWet.gain.value = 0;

  // Master Tape Warmth + Compressor
  const tapeWarmth = ac.createWaveShaper();
  tapeWarmth.curve = makeDistortionCurve(4);
  const fuzzCurve = makeDistortionCurve(28);
  const comp = ac.createDynamicsCompressor();
  comp.threshold.value = -15;
  comp.knee.value = 18;
  comp.ratio.value = 4;
  comp.attack.value = 0.004;
  comp.release.value = 0.16;

  drumBus.connect(drumDry).connect(drumComp);
  drumBus.connect(drumDrive).connect(drumDriveGain).connect(drumComp);
  drumComp.connect(subHpf);

  masterIn.connect(chorusDry).connect(sidechainGain);
  if (panL && panR) {
    masterIn.connect(chorusDelayL).connect(chorusWetL).connect(panL).connect(sidechainGain);
    masterIn.connect(chorusDelayR).connect(chorusWetR).connect(panR).connect(sidechainGain);
  } else {
    masterIn.connect(chorusDelayL).connect(chorusWetL).connect(sidechainGain);
    masterIn.connect(chorusDelayR).connect(chorusWetR).connect(sidechainGain);
  }

  sidechainGain.connect(subHpf);
  subHpf.connect(washoutHpf).connect(lpf);

  lpf.connect(phaserDry).connect(tapeWarmth);
  lpf.connect(allPasses[0]);
  allPasses[allPasses.length - 1].connect(phaserWet).connect(tapeWarmth);

  lpf.connect(delayNode);
  delayWet.connect(comp);
  lpf.connect(convolver).connect(reverbWet).connect(comp);

  let analyser = null;
  if (withAnalyser) {
    analyser = ac.createAnalyser();
    analyser.fftSize = 128;
    analyser.smoothingTimeConstant = 0.82;
    freqData = new Uint8Array(analyser.frequencyBinCount);
    tapeWarmth.connect(comp).connect(analyser).connect(ac.destination);
  } else {
    tapeWarmth.connect(comp).connect(ac.destination);
  }

  return {
    ac,
    masterIn,
    sidechainGain,
    drumBus,
    drumDry,
    drumDriveGain,
    chorusWetL,
    chorusWetR,
    washoutHpf,
    lpf,
    phaserDry,
    phaserWet,
    phaserLfoGain,
    delayFb,
    delayWet,
    wobbleGain,
    reverbWet,
    fuzzCurve,
    analyser,
  };
}

function applyFxToTargetGraph(g) {
  if (!g) return;
  const now = g.ac.currentTime;
  const boost = psychMode ? feverBoost * 0.25 : 0;
  const wash = psychMode ? fxState.washout : 0;
  const phaser = psychMode ? Math.min(1, fxState.phaser + boost + wash * 0.45) : 0;
  const cutoff = psychMode ? Math.min(1, fxState.cutoff + boost * 0.35) : 1;
  const delay = psychMode ? Math.min(1, fxState.delay + boost * 0.2 + wash * 0.35) : 0;
  const reverb = psychMode ? Math.min(1, fxState.reverb + boost * 0.3 + wash * 0.45) : 0.06;

  const hz = 320 * Math.pow(42, cutoff);
  g.lpf.frequency.setTargetAtTime(hz, now, 0.03);
  g.lpf.Q.setTargetAtTime(psychMode ? 2.4 + wash * 2.5 : 0.8, now, 0.03);

  const washHz = 24 * Math.pow(60, wash);
  g.washoutHpf.frequency.setTargetAtTime(washHz, now, 0.04);

  g.chorusWetL.gain.setTargetAtTime(psychMode ? 0.36 : 0.08, now, 0.04);
  g.chorusWetR.gain.setTargetAtTime(psychMode ? 0.36 : 0.08, now, 0.04);

  g.phaserDry.gain.setTargetAtTime(1 - phaser * 0.42, now, 0.03);
  g.phaserWet.gain.setTargetAtTime(phaser * 0.85, now, 0.03);
  g.phaserLfoGain.gain.setTargetAtTime(300 + phaser * 980, now, 0.04);

  g.delayFb.gain.setTargetAtTime(0.12 + delay * 0.46, now, 0.04);
  g.delayWet.gain.setTargetAtTime(delay * 0.44, now, 0.04);
  g.wobbleGain.gain.setTargetAtTime(0.0005 + fxState.wobble * 0.0034, now, 0.04);

  g.reverbWet.gain.setTargetAtTime(reverb * 0.54, now, 0.04);
  g.drumDry.gain.setTargetAtTime(psychMode ? 0.72 : 1.0, now, 0.03);
  g.drumDriveGain.gain.setTargetAtTime(psychMode ? 0.42 : 0.0, now, 0.03);
}

function initGraph(ac) {
  if (graph && graph.ac === ac) return graph;
  graph = buildAudioGraph(ac, true);
  applyFxToTargetGraph(graph);
  return graph;
}

function triggerSidechainDuckOnGraph(targetGraph, when) {
  if (!targetGraph || !psychMode || !sidechainEnabled) return;
  const g = targetGraph.sidechainGain.gain;
  g.cancelScheduledValues(when);
  g.setTargetAtTime(0.28, when, 0.008);
  g.setTargetAtTime(1.0, when + 0.028, 0.075);
}

function ensureCtx() {
  if (isMuted()) return null;
  if (!ctx && typeof window !== 'undefined') {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (AC) ctx = new AC();
  }
  if (ctx && ctx.state === 'suspended') {
    ctx.resume().catch(() => {});
  }
  if (ctx) initGraph(ctx);
  return ctx;
}

function outGain() {
  return Math.max(0.05, Math.min(1, Number(getVolume?.() ?? 0.8)));
}

function triggerChordVoices(ac, targetGraph, chordHz, now, vol, durationSec = 0.42, { nangsPulse = false } = {}) {
  const chord = expandChordVoicing(chordHz, currentVoicing);
  const vSpec = VOICING_MODES[currentVoicing] || VOICING_MODES.open;
  const perVoiceGain = (0.095 / Math.sqrt(chord.length)) * vol;

  chord.forEach((hz, i) => {
    const startT = now + i * vSpec.strumSec;
    const slopRatio = 1 + ((Math.random() * 2 - 1) * vSpec.slopCents) / 1200;
    const oscA = ac.createOscillator();
    const oscB = ac.createOscillator();
    const g = ac.createGain();
    oscA.type = 'sawtooth';
    oscB.type = 'triangle';
    oscA.frequency.setValueAtTime(hz * 0.996 * slopRatio, startT);
    oscB.frequency.setValueAtTime(hz * 1.004 * slopRatio, startT);

    if (nangsPulse) {
      const t1 = Math.min(durationSec * 0.25, 0.11);
      const t2 = Math.min(durationSec * 0.48, 0.2);
      const t3 = Math.min(durationSec * 0.72, 0.3);
      g.gain.setValueAtTime(0.001, startT);
      g.gain.linearRampToValueAtTime(perVoiceGain, startT + 0.015);
      g.gain.linearRampToValueAtTime(perVoiceGain * 0.22, startT + t1);
      g.gain.linearRampToValueAtTime(perVoiceGain * 0.92, startT + t2);
      g.gain.linearRampToValueAtTime(perVoiceGain * 0.22, startT + t3);
      g.gain.exponentialRampToValueAtTime(0.001, startT + durationSec);
    } else {
      g.gain.setValueAtTime(0.001, startT);
      g.gain.linearRampToValueAtTime(perVoiceGain, startT + 0.018);
      g.gain.exponentialRampToValueAtTime(0.001, startT + durationSec);
    }

    oscA.connect(g);
    oscB.connect(g);
    g.connect(targetGraph.masterIn);
    oscA.start(startT);
    oscB.start(startT);
    oscA.stop(startT + durationSec + 0.03);
    oscB.stop(startT + durationSec + 0.03);
  });
}

function scheduleTrackOnGraph(ac, targetGraph, lane, step, when, chordIdx, vol) {
  const mood = MOOD_VOICINGS[currentMood] || MOOD_VOICINGS.currents_dream;
  const activeChordIdx =
    chordIdx !== null && chordIdx !== undefined
      ? Math.abs(Number(chordIdx)) % mood.chords.length
      : Math.floor(step / 4) % mood.chords.length;

  if (lane === 0) {
    triggerSidechainDuckOnGraph(targetGraph, when);
    const osc = ac.createOscillator();
    const g = ac.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(psychMode ? 144 : 145, when);
    osc.frequency.exponentialRampToValueAtTime(psychMode ? 43 : 42, when + 0.15);
    g.gain.setValueAtTime((psychMode ? 0.58 : 0.45) * vol, when);
    g.gain.exponentialRampToValueAtTime(0.001, when + (psychMode ? 0.22 : 0.16));
    osc.connect(g).connect(targetGraph.drumBus);
    osc.start(when);
    osc.stop(when + 0.23);

    const click = ac.createOscillator();
    const cg = ac.createGain();
    click.type = 'triangle';
    click.frequency.setValueAtTime(920, when);
    click.frequency.exponentialRampToValueAtTime(120, when + 0.018);
    cg.gain.setValueAtTime(0.14 * vol, when);
    cg.gain.exponentialRampToValueAtTime(0.001, when + 0.02);
    click.connect(cg).connect(targetGraph.drumBus);
    click.start(when);
    click.stop(when + 0.025);
  } else if (lane === 1) {
    const osc = ac.createOscillator();
    const g = ac.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(psychMode ? 205 : 210, when);
    osc.frequency.exponentialRampToValueAtTime(88, when + 0.085);
    g.gain.setValueAtTime(0.28 * vol, when);
    g.gain.exponentialRampToValueAtTime(0.001, when + 0.13);
    osc.connect(g).connect(targetGraph.drumBus);
    osc.start(when);
    osc.stop(when + 0.14);

    if (psychMode) {
      const noise = ac.createBufferSource();
      noise.buffer = getNoiseBuffer(ac);
      const bp = ac.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 1900;
      bp.Q.value = 0.82;
      const ng = ac.createGain();
      ng.gain.setValueAtTime(0.26 * vol, when);
      ng.gain.exponentialRampToValueAtTime(0.001, when + 0.17);
      noise.connect(bp).connect(ng).connect(targetGraph.drumBus);
      noise.start(when);
      noise.stop(when + 0.18);
    }
  } else if (lane === 2) {
    if (psychMode) {
      const noise = ac.createBufferSource();
      noise.buffer = getNoiseBuffer(ac);
      const hp = ac.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 5400 + (step % 4) * 350;
      const ng = ac.createGain();
      const swingGain = step % 2 === 1 ? 0.072 : 0.128;
      ng.gain.setValueAtTime(swingGain * vol, when);
      ng.gain.exponentialRampToValueAtTime(0.001, when + 0.055);
      noise.connect(hp).connect(ng).connect(targetGraph.drumBus);
      noise.start(when);
      noise.stop(when + 0.06);
    } else {
      const osc = ac.createOscillator();
      const hp = ac.createBiquadFilter();
      const g = ac.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(3400 + (step % 4) * 260, when);
      hp.type = 'highpass';
      hp.frequency.value = 2600;
      g.gain.setValueAtTime(0.11 * vol, when);
      g.gain.exponentialRampToValueAtTime(0.001, when + 0.045);
      osc.connect(hp).connect(g).connect(targetGraph.drumBus);
      osc.start(when);
      osc.stop(when + 0.05);
    }
  } else if (lane === 3) {
    if (psychMode) {
      const rawChord = mood.chords[activeChordIdx];
      if (currentSynthMode === 'arp_up') {
        const arpHz = pickArpNote(expandChordVoicing(rawChord, currentVoicing), step);
        const osc = ac.createOscillator();
        const osc2 = ac.createOscillator();
        const lp = ac.createBiquadFilter();
        const g = ac.createGain();
        osc.type = 'sawtooth';
        osc2.type = 'triangle';
        osc.frequency.setValueAtTime(arpHz * 0.997, when);
        osc2.frequency.setValueAtTime(arpHz * 1.003, when);
        lp.type = 'lowpass';
        lp.frequency.setValueAtTime(3200, when);
        lp.frequency.exponentialRampToValueAtTime(750, when + 0.22);
        g.gain.setValueAtTime(0.001, when);
        g.gain.linearRampToValueAtTime(0.14 * vol, when + 0.01);
        g.gain.exponentialRampToValueAtTime(0.001, when + 0.26);
        osc.connect(lp);
        osc2.connect(lp);
        lp.connect(g).connect(targetGraph.masterIn);
        osc.start(when);
        osc2.start(when);
        osc.stop(when + 0.28);
        osc2.stop(when + 0.28);
      } else if (currentSynthMode === 'stab') {
        triggerChordVoices(ac, targetGraph, rawChord, when, vol * 1.05, 0.22);
      } else {
        triggerChordVoices(ac, targetGraph, rawChord, when, vol, 0.44, {
          nangsPulse: currentSynthMode === 'nangs',
        });
      }
    } else {
      const hz = SYNTH_SCALE_HZ[step % SYNTH_SCALE_HZ.length];
      const osc = ac.createOscillator();
      const g = ac.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(hz, when);
      g.gain.setValueAtTime(0.14 * vol, when);
      g.gain.exponentialRampToValueAtTime(0.001, when + 0.19);
      osc.connect(g).connect(targetGraph.masterIn);
      osc.start(when);
      osc.stop(when + 0.2);
    }
  } else if (lane === 4) {
    const rootHz = mood.bassRoots[activeChordIdx];
    const octaveJump = currentBassMode === 'octave' && step % 4 === 2 ? 2 : 1;
    const hz = rootHz * octaveJump;

    const sub = ac.createOscillator();
    const pick = ac.createOscillator();
    const lp = ac.createBiquadFilter();
    const g = ac.createGain();

    sub.type = 'triangle';
    pick.type = currentBassMode === 'sub' ? 'sine' : 'sawtooth';
    sub.frequency.setValueAtTime(hz, when);
    pick.frequency.setValueAtTime(hz, when);

    lp.type = 'lowpass';
    const startCutoff =
      currentBassMode === 'fuzz'
        ? 1650
        : currentBassMode === 'picked'
          ? 1250
          : currentBassMode === 'octave'
            ? 980
            : 520;
    lp.frequency.setValueAtTime(startCutoff, when);
    lp.frequency.exponentialRampToValueAtTime(210, when + 0.19);

    g.gain.setValueAtTime(0.001, when);
    g.gain.linearRampToValueAtTime(0.24 * vol, when + 0.009);
    g.gain.exponentialRampToValueAtTime(0.001, when + 0.25);

    sub.connect(lp);
    if (currentBassMode === 'fuzz') {
      const fuzz = ac.createWaveShaper();
      fuzz.curve = targetGraph.fuzzCurve;
      pick.connect(fuzz).connect(lp);
    } else {
      pick.connect(lp);
    }
    lp.connect(g).connect(targetGraph.masterIn);
    sub.start(when);
    pick.start(when);
    sub.stop(when + 0.26);
    pick.stop(when + 0.26);
  }
}

function encodeWavFromBuffer(audioBuffer) {
  const numChannels = Math.min(2, audioBuffer.numberOfChannels);
  const sampleRate = audioBuffer.sampleRate;
  const length = audioBuffer.length;
  const blockAlign = numChannels * 2;
  const dataSize = length * blockAlign;
  const buf = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buf);

  const writeStr = (offset, str) => {
    for (let i = 0; i < str.length; i++) view.setUint8(offset + i, str.charCodeAt(i));
  };
  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * blockAlign, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, dataSize, true);

  const channels = Array.from({ length: numChannels }, (_, c) => audioBuffer.getChannelData(c));
  let offset = 44;
  for (let i = 0; i < length; i++) {
    for (let c = 0; c < numChannels; c++) {
      const sample = Math.max(-1, Math.min(1, channels[c][i]));
      view.setInt16(offset, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true);
      offset += 2;
    }
  }
  return new Blob([buf], { type: 'audio/wav' });
}

export const beatAudio = {
  unlock() {
    ensureCtx();
  },

  setPsychedelic(enabled) {
    psychMode = Boolean(enabled);
    applyFxToTargetGraph(graph);
  },

  isPsychedelic() {
    return psychMode;
  },

  setMood(moodId) {
    if (MOOD_VOICINGS[moodId]) currentMood = moodId;
  },

  getMood() {
    return currentMood;
  },

  setVoicing(voicingId) {
    if (VOICING_MODES[voicingId]) currentVoicing = voicingId;
  },

  getVoicing() {
    return currentVoicing;
  },

  setSynthMode(synthId) {
    if (SYNTH_MODES[synthId]) currentSynthMode = synthId;
  },

  getSynthMode() {
    return currentSynthMode;
  },

  setBassMode(bassId) {
    if (BASS_MODES[bassId]) currentBassMode = bassId;
  },

  getBassMode() {
    return currentBassMode;
  },

  setSidechain(enabled) {
    sidechainEnabled = Boolean(enabled);
  },

  isSidechain() {
    return sidechainEnabled;
  },

  setFx(nextFx) {
    fxState = clampFxParams({ ...fxState, ...nextFx });
    applyFxToTargetGraph(graph);
    return { ...fxState };
  },

  getFx() {
    return { ...fxState };
  },

  setFeverBoost(level) {
    feverBoost = Math.max(0, Math.min(1, Number(level) || 0));
    applyFxToTargetGraph(graph);
  },

  getAnalyserLevels() {
    if (!graph || !freqData) return { bass: 0, mid: 0, high: 0, overall: 0 };
    graph.analyser.getByteFrequencyData(freqData);
    const n = freqData.length;
    let bass = 0;
    let mid = 0;
    let high = 0;
    const bEnd = Math.max(1, Math.floor(n * 0.16));
    const mEnd = Math.max(bEnd + 1, Math.floor(n * 0.55));
    for (let i = 0; i < n; i++) {
      const v = freqData[i] / 255;
      if (i < bEnd) bass += v;
      else if (i < mEnd) mid += v;
      else high += v;
    }
    bass /= bEnd;
    mid /= mEnd - bEnd;
    high /= Math.max(1, n - mEnd);
    const overall = bass * 0.45 + mid * 0.35 + high * 0.2;
    return { bass, mid, high, overall };
  },

  playOrchidChord(chordIdx = 0) {
    const ac = ensureCtx();
    if (!ac || !graph) return;
    const now = ac.currentTime;
    const vol = outGain();
    const mood = MOOD_VOICINGS[currentMood] || MOOD_VOICINGS.currents_dream;
    const rawChord = mood.chords[chordIdx % mood.chords.length];
    triggerChordVoices(ac, graph, rawChord, now, vol * 1.15, 0.58, {
      nangsPulse: currentSynthMode === 'nangs',
    });
  },

  playTrack(lane, step = 0, delaySec = 0, chordIdx = null, gainScale = 1) {
    const ac = ensureCtx();
    if (!ac || !graph) return;
    const when = ac.currentTime + Math.max(0, delaySec);
    scheduleTrackOnGraph(ac, graph, lane, step, when, chordIdx, outGain() * gainScale);
  },

  async exportSongWav({ songBars, barChords, bpm, swing, isAudibleFn, loops = 2 }) {
    const OfflineAC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    if (!OfflineAC) throw new Error('OfflineAudioContext unavailable');
    const safeBpm = Math.max(70, Math.min(180, Number(bpm) || 120));
    const stepSec = 60 / safeBpm / 4;
    const barCount = songBars.length;
    const totalSec = loops * barCount * STEPS_PER_BAR * stepSec + 1.8;
    const sampleRate = 44100;
    const offline = new OfflineAC(2, Math.ceil(totalSec * sampleRate), sampleRate);
    const offGraph = buildAudioGraph(offline, false);
    applyFxToTargetGraph(offGraph);

    const vol = 0.85;
    for (let loop = 0; loop < loops; loop++) {
      for (let b = 0; b < barCount; b++) {
        const grid = songBars[b];
        const chordIdx = barChords?.[b] ?? b % 4;
        for (let s = 0; s < STEPS_PER_BAR; s++) {
          const globalStep = (loop * barCount + b) * STEPS_PER_BAR + s;
          const when = 0.04 + globalStep * stepSec + swingStepDelaySec(s, safeBpm, swing);
          for (let r = 0; r < grid.length; r++) {
            if (grid[r][s] && (!isAudibleFn || isAudibleFn(r))) {
              scheduleTrackOnGraph(offline, offGraph, r, s, when, chordIdx, vol);
            }
          }
        }
      }
    }

    const rendered = await offline.startRendering();
    return encodeWavFromBuffer(rendered);
  },

  playMiss() {
    const ac = ensureCtx();
    if (!ac || !graph) return;
    const now = ac.currentTime;
    const osc = ac.createOscillator();
    const g = ac.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(110, now);
    osc.frequency.linearRampToValueAtTime(75, now + 0.1);
    g.gain.setValueAtTime(0.12 * outGain(), now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
    osc.connect(g).connect(graph.masterIn);
    osc.start(now);
    osc.stop(now + 0.12);
  },

  playFinish() {
    const ac = ensureCtx();
    if (!ac || !graph) return;
    const now = ac.currentTime;
    [523.25, 659.25, 783.99, 1046.5].forEach((freq, i) => {
      const osc = ac.createOscillator();
      const g = ac.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + i * 0.07);
      g.gain.setValueAtTime(0.18 * outGain(), now + i * 0.07);
      g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.07 + 0.24);
      osc.connect(g).connect(graph.masterIn);
      osc.start(now + i * 0.07);
      osc.stop(now + i * 0.07 + 0.25);
    });
  },
};
