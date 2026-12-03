// Procedural Web Audio synthesizer for Bend It Like Jackson.
import { ruinsSfx } from '../ruins/audio.js';

class SoccerAudio {
  constructor() {
    this.ac = null;
    this.masterGain = null;
    this.cooldowns = new Map();
  }

  ctx() {
    if (ruinsSfx.muted) return null;
    try {
      this.ac = this.ac || new (window.AudioContext || window.webkitAudioContext)();
      if (this.ac.state === 'suspended') this.ac.resume().catch(() => {});
      if (!this.masterGain) {
        this.masterGain = this.ac.createGain();
        this.masterGain.connect(this.ac.destination);
      }
      let vol = 0.7;
      try {
        const raw = localStorage.getItem('bv_volume');
        if (raw !== null && raw !== '') {
          const parsed = Number(raw);
          if (Number.isFinite(parsed)) vol = Math.max(0, Math.min(1, parsed));
        }
      } catch {
        // Fallback to default 0.7 if localStorage is unavailable
      }
      this.masterGain.gain.value = vol;
      return this.ac;
    } catch {
      return null;
    }
  }

  out() {
    return this.masterGain || this.ac?.destination;
  }

  unlock() {
    try {
      return Boolean(this.ctx());
    } catch {
      return false;
    }
  }

  _canPlay(key, minMs = 35) {
    const nowMs =
      typeof performance !== 'undefined' && typeof performance.now === 'function'
        ? performance.now()
        : Date.now();
    const prev = this.cooldowns.get(key) ?? -Infinity;
    if (nowMs - prev < minMs) return false;
    this.cooldowns.set(key, nowMs);
    return true;
  }

  _noise(ac, dur, envFn) {
    const safeDur = Number.isFinite(dur) && dur > 0 ? dur : 0.1;
    const len = Math.max(1, Math.floor(ac.sampleRate * safeDur));
    const buf = ac.createBuffer(1, len, ac.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      const u = len > 1 ? i / (len - 1) : 0;
      const env = envFn ? envFn(u, i, len) : 1;
      data[i] = (Math.random() * 2 - 1) * env;
    }
    const src = ac.createBufferSource();
    src.buffer = buf;
    return src;
  }

  whistle() {
    const ac = this.ctx();
    if (!ac) return;
    const now = ac.currentTime;
    const osc = ac.createOscillator();
    const lfo = ac.createOscillator();
    const lfoGain = ac.createGain();
    const gain = ac.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(2850, now);
    osc.frequency.exponentialRampToValueAtTime(3050, now + 0.08);
    osc.frequency.setValueAtTime(2920, now + 0.28);

    lfo.type = 'sine';
    lfo.frequency.value = 38;
    lfoGain.gain.value = 110;
    lfo.connect(lfoGain);
    lfoGain.connect(osc.frequency);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.14, now + 0.02);
    gain.gain.setValueAtTime(0.13, now + 0.22);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.36);

    osc.connect(gain);
    gain.connect(this.out());
    osc.start(now);
    lfo.start(now);
    osc.stop(now + 0.38);
    lfo.stop(now + 0.38);
  }

  kick(power = 0.75, type = 'curl') {
    const ac = this.ctx();
    if (!ac) return;
    const parsedPower =
      typeof power === 'number' || (typeof power === 'string' && power.trim() !== '')
        ? Number(power)
        : NaN;
    const p = Number.isFinite(parsedPower) ? Math.min(1.5, Math.max(0, parsedPower)) : 0.75;
    const now = ac.currentTime;

    // Deep leather thump
    const osc = ac.createOscillator();
    const gain = ac.createGain();
    osc.type = 'triangle';
    const startFreq = type === 'power' ? 195 : type === 'panenka' ? 130 : 165;
    osc.frequency.setValueAtTime(startFreq + p * 40, now);
    osc.frequency.exponentialRampToValueAtTime(36, now + 0.14);

    gain.gain.setValueAtTime(0.28 + p * 0.2, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);

    osc.connect(gain);
    gain.connect(this.out());
    osc.start(now);
    osc.stop(now + 0.17);

    // Air whip / spin whoosh
    const dur = type === 'power' ? 0.24 : 0.32;
    const noise = this._noise(ac, dur, (_u, i, len) => Math.exp(-i / (Math.max(1, len) * 0.35)));
    const filter = ac.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(type === 'curl' || type === 'trivela' ? 950 : 650, now);
    filter.frequency.exponentialRampToValueAtTime(2200, now + dur);
    filter.Q.value = 1.8;

    const nGain = ac.createGain();
    nGain.gain.setValueAtTime(0.14 + p * 0.15, now);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + dur);

    noise.connect(filter);
    filter.connect(nGain);
    nGain.connect(this.out());
    noise.start(now);
  }

  postClang() {
    const ac = this.ctx();
    if (!ac) return;
    const now = ac.currentTime;
    const freqs = [420, 685, 1140, 1790];
    freqs.forEach((f, idx) => {
      const osc = ac.createOscillator();
      const gain = ac.createGain();
      osc.type = idx % 2 === 0 ? 'sine' : 'triangle';
      osc.frequency.setValueAtTime(f, now);
      gain.gain.setValueAtTime(0.16 / (idx + 1), now);
      gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.75 - idx * 0.1);
      osc.connect(gain);
      gain.connect(this.out());
      osc.start(now);
      osc.stop(now + 0.8);
    });
  }

  gloveSave(technique = 'punch') {
    const ac = this.ctx();
    if (!ac) return;
    const now = ac.currentTime;
    const osc = ac.createOscillator();
    const gain = ac.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(technique === 'punch' ? 220 : 160, now);
    osc.frequency.exponentialRampToValueAtTime(48, now + 0.11);
    gain.gain.setValueAtTime(technique === 'punch' ? 0.34 : 0.24, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
    osc.connect(gain);
    gain.connect(this.out());
    osc.start(now);
    osc.stop(now + 0.13);
  }

  netSwish() {
    const ac = this.ctx();
    if (!ac) return;
    const now = ac.currentTime;
    const dur = 0.28;
    const src = this._noise(ac, dur, (u) => Math.sin(u * Math.PI));
    const filter = ac.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.value = 1800;
    const gain = ac.createGain();
    gain.gain.setValueAtTime(0.16, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.out());
    src.start(now);
  }

  crowdRoar(type = 'goal') {
    const ac = this.ctx();
    if (!ac) return;
    const now = ac.currentTime;
    const dur = type === 'goal' ? 1.5 : 0.75;
    const src = this._noise(ac, dur, (_u, i, len) => {
      return (
        Math.sin(Math.min(1, i / (Math.max(1, len) * 0.18)) * (Math.PI / 2)) *
        Math.exp(-Math.max(0, i - len * 0.25) / (Math.max(1, len) * 0.45))
      );
    });
    const filter = ac.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(type === 'goal' ? 680 : 420, now);
    filter.frequency.linearRampToValueAtTime(type === 'goal' ? 1120 : 340, now + dur * 0.5);
    filter.Q.value = 0.9;

    const gain = ac.createGain();
    gain.gain.setValueAtTime(type === 'goal' ? 0.24 : 0.16, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.out());
    src.start(now);

    if (type === 'goal') {
      // Stadium horn chord
      [261.63, 329.63, 392.0, 523.25].forEach((f, idx) => {
        const osc = ac.createOscillator();
        const g = ac.createGain();
        osc.type = 'sawtooth';
        osc.frequency.value = f;
        g.gain.setValueAtTime(0.001, now + idx * 0.04);
        g.gain.linearRampToValueAtTime(0.045, now + idx * 0.04 + 0.06);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.75);
        osc.connect(g);
        g.connect(this.out());
        osc.start(now + idx * 0.04);
        osc.stop(now + 0.78);
      });
    }
  }

  targetHit(combo = 1) {
    const ac = this.ctx();
    if (!ac) return;
    const parsedCombo = Number(combo);
    const c = Number.isFinite(parsedCombo) ? Math.max(1, Math.floor(parsedCombo)) : 1;
    const now = ac.currentTime;
    const base = 520 + Math.min(c, 6) * 85;
    [base, base * 1.5].forEach((f, i) => {
      const osc = ac.createOscillator();
      const gain = ac.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, now + i * 0.05);
      gain.gain.setValueAtTime(0.14, now + i * 0.05);
      gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.05 + 0.22);
      osc.connect(gain);
      gain.connect(this.out());
      osc.start(now + i * 0.05);
      osc.stop(now + i * 0.05 + 0.24);
    });
  }

  funnyBallImpact(ballId, kind = 'kick') {
    if (!this._canPlay(`funny:${ballId}:${kind}`, 45)) return;
    const ac = this.ctx();
    if (!ac) return;
    const now = ac.currentTime;
    const out = this.out();

    if (ballId === 'pumpkin') {
      if (kind === 'post') {
        const osc = ac.createOscillator();
        const g = ac.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(280, now);
        osc.frequency.exponentialRampToValueAtTime(140, now + 0.16);
        g.gain.setValueAtTime(0.24, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
        osc.connect(g);
        g.connect(out);
        osc.start(now);
        osc.stop(now + 0.19);
      } else {
        const osc = ac.createOscillator();
        const g = ac.createGain();
        osc.type = 'triangle';
        const fStart = kind === 'save' ? 110 : 145;
        const fEnd = kind === 'save' ? 40 : 48;
        osc.frequency.setValueAtTime(fStart, now);
        osc.frequency.exponentialRampToValueAtTime(fEnd, now + 0.16);
        g.gain.setValueAtTime(kind === 'bounce' ? 0.18 : 0.26, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.17);
        osc.connect(g);
        g.connect(out);
        osc.start(now);
        osc.stop(now + 0.18);

        const nDur = kind === 'goal' ? 0.2 : 0.11;
        const n = this._noise(ac, nDur, (u) => Math.exp(-u * 3.5));
        const f = ac.createBiquadFilter();
        f.type = kind === 'goal' ? 'lowpass' : 'bandpass';
        f.frequency.value = kind === 'goal' ? 900 : 520;
        if (f.type === 'bandpass') f.Q.value = 2.4;
        const ng = ac.createGain();
        ng.gain.setValueAtTime(kind === 'goal' ? 0.22 : 0.14, now);
        ng.gain.exponentialRampToValueAtTime(0.001, now + nDur);
        n.connect(f);
        f.connect(ng);
        ng.connect(out);
        n.start(now);
      }

      // Seed maraca clicks
      [
        { delay: 0.03, freq: 1900 },
        { delay: 0.06, freq: 2400 },
      ].forEach(({ delay, freq }) => {
        const s = this._noise(ac, 0.025, (u) => Math.exp(-u * 6));
        const bf = ac.createBiquadFilter();
        bf.type = 'bandpass';
        bf.frequency.value = freq;
        bf.Q.value = 3.2;
        const sg = ac.createGain();
        sg.gain.setValueAtTime(0.09, now + delay);
        sg.gain.exponentialRampToValueAtTime(0.001, now + delay + 0.025);
        s.connect(bf);
        bf.connect(sg);
        sg.connect(out);
        s.start(now + delay);
      });
      return;
    }

    if (ballId === 'balloon') {
      if (kind === 'post') {
        const osc = ac.createOscillator();
        const lfo = ac.createOscillator();
        const lfoG = ac.createGain();
        const g = ac.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(460, now);
        osc.frequency.exponentialRampToValueAtTime(280, now + 0.26);
        lfo.frequency.value = 28;
        lfoG.gain.value = 80;
        lfo.connect(lfoG);
        lfoG.connect(osc.frequency);
        g.gain.setValueAtTime(0.18, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
        osc.connect(g);
        g.connect(out);
        osc.start(now);
        lfo.start(now);
        osc.stop(now + 0.27);
        lfo.stop(now + 0.27);
      } else if (kind === 'save') {
        const osc = ac.createOscillator();
        const g = ac.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(780, now);
        osc.frequency.exponentialRampToValueAtTime(1450, now + 0.09);
        g.gain.setValueAtTime(0.14, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
        osc.connect(g);
        g.connect(out);
        osc.start(now);
        osc.stop(now + 0.11);
      } else if (kind === 'goal') {
        const osc = ac.createOscillator();
        const lfo = ac.createOscillator();
        const lfoG = ac.createGain();
        const g = ac.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(320, now);
        osc.frequency.exponentialRampToValueAtTime(160, now + 0.28);
        lfo.frequency.value = 42;
        lfoG.gain.value = 70;
        lfo.connect(lfoG);
        lfoG.connect(osc.frequency);
        g.gain.setValueAtTime(0.2, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
        osc.connect(g);
        g.connect(out);
        osc.start(now);
        lfo.start(now);
        osc.stop(now + 0.3);
        lfo.stop(now + 0.3);
      } else {
        // Rubber squeak chirp + hollow boing
        const squeak = ac.createOscillator();
        const sg = ac.createGain();
        squeak.type = 'sine';
        squeak.frequency.setValueAtTime(520, now);
        squeak.frequency.exponentialRampToValueAtTime(1180, now + 0.05);
        squeak.frequency.exponentialRampToValueAtTime(440, now + 0.13);
        sg.gain.setValueAtTime(0.14, now);
        sg.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
        squeak.connect(sg);
        sg.connect(out);
        squeak.start(now);
        squeak.stop(now + 0.15);

        const boingDur = kind === 'bounce' ? 0.12 : 0.22;
        const boing = ac.createOscillator();
        const bg = ac.createGain();
        boing.type = 'sine';
        boing.frequency.setValueAtTime(240, now);
        boing.frequency.exponentialRampToValueAtTime(390, now + boingDur * 0.45);
        boing.frequency.exponentialRampToValueAtTime(210, now + boingDur);
        bg.gain.setValueAtTime(0.18, now);
        bg.gain.exponentialRampToValueAtTime(0.001, now + boingDur);
        boing.connect(bg);
        bg.connect(out);
        boing.start(now);
        boing.stop(now + boingDur + 0.01);
      }
      return;
    }

    if (ballId === 'bowling') {
      if (kind === 'post') {
        [185, 310, 520].forEach((freq, idx) => {
          const osc = ac.createOscillator();
          const g = ac.createGain();
          osc.type = idx === 0 ? 'triangle' : 'sine';
          osc.frequency.setValueAtTime(freq, now);
          g.gain.setValueAtTime(0.22 / (idx + 1), now);
          g.gain.exponentialRampToValueAtTime(0.0008, now + 0.55 - idx * 0.08);
          osc.connect(g);
          g.connect(out);
          osc.start(now);
          osc.stop(now + 0.56);
        });
      } else {
        const sub = ac.createOscillator();
        const g = ac.createGain();
        sub.type = 'sine';
        const f0 = kind === 'bounce' ? 72 : kind === 'save' ? 85 : 95;
        const f1 = kind === 'save' ? 28 : 26;
        const dur = kind === 'bounce' ? 0.22 : kind === 'save' ? 0.24 : 0.28;
        sub.frequency.setValueAtTime(f0, now);
        sub.frequency.exponentialRampToValueAtTime(f1, now + dur * 0.9);
        g.gain.setValueAtTime(0.34, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + dur);
        sub.connect(g);
        g.connect(out);
        sub.start(now);
        sub.stop(now + dur + 0.01);

        const thud = this._noise(ac, 0.2, (u) => Math.exp(-u * 4));
        const lp = ac.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.value = 360;
        const tg = ac.createGain();
        tg.gain.setValueAtTime(0.24, now);
        tg.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
        thud.connect(lp);
        lp.connect(tg);
        tg.connect(out);
        thud.start(now);

        if (kind === 'goal') {
          [980, 1240, 1480].forEach((freq, idx) => {
            const pin = ac.createOscillator();
            const pg = ac.createGain();
            const t0 = now + 0.04 + idx * 0.03;
            pin.type = 'triangle';
            pin.frequency.setValueAtTime(freq, t0);
            pg.gain.setValueAtTime(0.12, t0);
            pg.gain.exponentialRampToValueAtTime(0.001, t0 + 0.12);
            pin.connect(pg);
            pg.connect(out);
            pin.start(t0);
            pin.stop(t0 + 0.13);
          });
        }
      }
      return;
    }

    if (ballId === 'beachball') {
      if (kind === 'post') {
        const osc = ac.createOscillator();
        const g = ac.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(240, now);
        osc.frequency.exponentialRampToValueAtTime(480, now + 0.11);
        osc.frequency.exponentialRampToValueAtTime(220, now + 0.27);
        g.gain.setValueAtTime(0.22, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
        osc.connect(g);
        g.connect(out);
        osc.start(now);
        osc.stop(now + 0.29);
      } else if (kind === 'save') {
        const osc = ac.createOscillator();
        const g = ac.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(290, now);
        osc.frequency.exponentialRampToValueAtTime(170, now + 0.12);
        g.gain.setValueAtTime(0.2, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
        osc.connect(g);
        g.connect(out);
        osc.start(now);
        osc.stop(now + 0.14);
      } else {
        const osc = ac.createOscillator();
        const g = ac.createGain();
        osc.type = 'sine';
        if (kind === 'bounce') {
          osc.frequency.setValueAtTime(180, now);
          osc.frequency.exponentialRampToValueAtTime(320, now + 0.14);
        } else {
          osc.frequency.setValueAtTime(210, now);
          osc.frequency.exponentialRampToValueAtTime(340, now + 0.07);
          osc.frequency.exponentialRampToValueAtTime(135, now + 0.18);
        }
        g.gain.setValueAtTime(0.22, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.19);
        osc.connect(g);
        g.connect(out);
        osc.start(now);
        osc.stop(now + 0.2);

        const slap = this._noise(ac, 0.05, (u) => Math.exp(-u * 6));
        const bf = ac.createBiquadFilter();
        bf.type = 'bandpass';
        bf.frequency.value = 1600;
        bf.Q.value = 2.0;
        const sg = ac.createGain();
        sg.gain.setValueAtTime(0.14, now);
        sg.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
        slap.connect(bf);
        bf.connect(sg);
        sg.connect(out);
        slap.start(now);
      }
      return;
    }

    if (ballId === 'disco') {
      if (kind === 'post') {
        [880, 1108.73, 1318.51].forEach((freq, idx) => {
          const osc = ac.createOscillator();
          const g = ac.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(freq, now);
          g.gain.setValueAtTime(0.13 / (idx + 1), now);
          g.gain.exponentialRampToValueAtTime(0.001, now + 0.42);
          osc.connect(g);
          g.connect(out);
          osc.start(now);
          osc.stop(now + 0.44);
        });
      } else if (kind === 'save') {
        const osc = ac.createOscillator();
        const g = ac.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(220, now);
        osc.frequency.exponentialRampToValueAtTime(520, now + 0.05);
        osc.frequency.exponentialRampToValueAtTime(110, now + 0.15);
        const lp = ac.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.value = 1200;
        g.gain.setValueAtTime(0.16, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
        osc.connect(lp);
        lp.connect(g);
        g.connect(out);
        osc.start(now);
        osc.stop(now + 0.17);
      } else {
        const bass = ac.createOscillator();
        const lp = ac.createBiquadFilter();
        const bg = ac.createGain();
        bass.type = 'sawtooth';
        bass.frequency.setValueAtTime(165, now);
        bass.frequency.exponentialRampToValueAtTime(75, now + 0.17);
        lp.type = 'lowpass';
        lp.frequency.setValueAtTime(1400, now);
        lp.frequency.exponentialRampToValueAtTime(320, now + 0.18);
        bg.gain.setValueAtTime(0.18, now);
        bg.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
        bass.connect(lp);
        lp.connect(bg);
        bg.connect(out);
        bass.start(now);
        bass.stop(now + 0.19);

        const notes =
          kind === 'goal'
            ? [523.25, 659.25, 783.99, 987.77, 1046.5]
            : [1046.5, 1318.5, 1568.0, 1975.5];
        const step = kind === 'goal' ? 0.045 : 0.035;
        notes.forEach((freq, idx) => {
          const chime = ac.createOscillator();
          const cg = ac.createGain();
          const t0 = now + idx * step;
          chime.type = 'sine';
          chime.frequency.setValueAtTime(freq, t0);
          cg.gain.setValueAtTime(0.09, t0);
          cg.gain.exponentialRampToValueAtTime(0.001, t0 + 0.18);
          chime.connect(cg);
          cg.connect(out);
          chime.start(t0);
          chime.stop(t0 + 0.19);
        });
      }
      return;
    }

    if (ballId === 'watermelon') {
      if (kind === 'post') {
        const osc = ac.createOscillator();
        const g = ac.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(240, now);
        osc.frequency.exponentialRampToValueAtTime(70, now + 0.15);
        g.gain.setValueAtTime(0.24, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
        osc.connect(g);
        g.connect(out);
        osc.start(now);
        osc.stop(now + 0.17);

        const crack = this._noise(ac, 0.08, (u) => Math.exp(-u * 6));
        const hp = ac.createBiquadFilter();
        hp.type = 'highpass';
        hp.frequency.value = 2600;
        const cg = ac.createGain();
        cg.gain.setValueAtTime(0.18, now);
        cg.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
        crack.connect(hp);
        hp.connect(cg);
        cg.connect(out);
        crack.start(now);
      } else {
        const thud = ac.createOscillator();
        const tg = ac.createGain();
        thud.type = 'triangle';
        thud.frequency.setValueAtTime(125, now);
        thud.frequency.exponentialRampToValueAtTime(38, now + 0.16);
        tg.gain.setValueAtTime(kind === 'bounce' ? 0.18 : 0.26, now);
        tg.gain.exponentialRampToValueAtTime(0.001, now + 0.17);
        thud.connect(tg);
        tg.connect(out);
        thud.start(now);
        thud.stop(now + 0.18);

        const wetDur = kind === 'goal' ? 0.24 : 0.14;
        const splat = this._noise(ac, wetDur, (u) => Math.exp(-u * 3));
        const bf = ac.createBiquadFilter();
        bf.type = 'bandpass';
        bf.frequency.setValueAtTime(1100, now);
        bf.frequency.exponentialRampToValueAtTime(2400, now + wetDur);
        bf.Q.value = 3.2;
        const wg = ac.createGain();
        wg.gain.setValueAtTime(kind === 'goal' ? 0.22 : 0.16, now);
        wg.gain.exponentialRampToValueAtTime(0.001, now + wetDur);
        splat.connect(bf);
        bf.connect(wg);
        wg.connect(out);
        splat.start(now);

        const drops = kind === 'goal' ? 5 : 3;
        for (let i = 0; i < drops; i++) {
          const blip = ac.createOscillator();
          const bg = ac.createGain();
          const t0 = now + 0.02 + i * 0.032;
          blip.type = 'sine';
          blip.frequency.setValueAtTime(900 + i * 170, t0);
          blip.frequency.exponentialRampToValueAtTime(1400 + i * 140, t0 + 0.03);
          bg.gain.setValueAtTime(0.07, t0);
          bg.gain.exponentialRampToValueAtTime(0.001, t0 + 0.035);
          blip.connect(bg);
          bg.connect(out);
          blip.start(t0);
          blip.stop(t0 + 0.04);
        }
      }
      return;
    }

    // Fallback for standard/pro balls
    if (kind === 'post') this.postClang();
    else if (kind === 'save') this.gloveSave('punch');
    else if (kind === 'goal') this.netSwish();
    else if (kind === 'kick') this.kick(0.75);
    else {
      const osc = ac.createOscillator();
      const g = ac.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(140, now);
      osc.frequency.exponentialRampToValueAtTime(65, now + 0.08);
      g.gain.setValueAtTime(0.14, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
      osc.connect(g);
      g.connect(out);
      osc.start(now);
      osc.stop(now + 0.1);
    }
  }

  starTransform(charId) {
    if (!this._canPlay(`star:${charId}`, 250)) return;
    const ac = this.ctx();
    if (!ac) return;
    const now = ac.currentTime;
    const out = this.out();

    if (charId === 'messi') {
      const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5];
      notes.forEach((f, idx) => {
        const t0 = now + idx * 0.065;
        const osc = ac.createOscillator();
        const g = ac.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(f, t0);
        g.gain.setValueAtTime(0.14, t0);
        g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.26);
        osc.connect(g);
        g.connect(out);
        osc.start(t0);
        osc.stop(t0 + 0.27);

        const shim = ac.createOscillator();
        const sg = ac.createGain();
        shim.type = 'sine';
        shim.frequency.setValueAtTime(f * 2, t0);
        sg.gain.setValueAtTime(0.06, t0);
        sg.gain.exponentialRampToValueAtTime(0.001, t0 + 0.32);
        shim.connect(sg);
        sg.connect(out);
        shim.start(t0);
        shim.stop(t0 + 0.33);
      });

      // Warm sustain chord + soft crowd swell
      [523.25, 783.99, 1046.5].forEach((f, idx) => {
        const osc = ac.createOscillator();
        const lp = ac.createBiquadFilter();
        const g = ac.createGain();
        osc.type = 'sawtooth';
        osc.frequency.value = f;
        osc.detune.value = idx === 1 ? 4 : -4;
        lp.type = 'lowpass';
        lp.frequency.value = 1800;
        g.gain.setValueAtTime(0.001, now + 0.16);
        g.gain.linearRampToValueAtTime(0.05, now + 0.24);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.72);
        osc.connect(lp);
        lp.connect(g);
        g.connect(out);
        osc.start(now + 0.16);
        osc.stop(now + 0.74);
      });

      const swell = this._noise(ac, 0.45, (u) => Math.sin(u * Math.PI));
      const bf = ac.createBiquadFilter();
      bf.type = 'bandpass';
      bf.frequency.value = 900;
      const sg = ac.createGain();
      sg.gain.setValueAtTime(0.08, now);
      sg.gain.exponentialRampToValueAtTime(0.001, now + 0.45);
      swell.connect(bf);
      bf.connect(sg);
      sg.connect(out);
      swell.start(now);
      return;
    }

    if (charId === 'dibu') {
      // Intimidating low brass fifths
      [130.81, 196.0, 261.63].forEach((f) => {
        const osc = ac.createOscillator();
        const lp = ac.createBiquadFilter();
        const g = ac.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(f, now);
        lp.type = 'lowpass';
        lp.frequency.setValueAtTime(450, now);
        lp.frequency.exponentialRampToValueAtTime(1500, now + 0.18);
        lp.frequency.exponentialRampToValueAtTime(600, now + 0.48);
        g.gain.setValueAtTime(0.11, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.48);
        osc.connect(lp);
        lp.connect(g);
        g.connect(out);
        osc.start(now);
        osc.stop(now + 0.5);
      });

      // Sharp glove-clap transient
      const clap = this._noise(ac, 0.07, (u) => Math.exp(-u * 6));
      const bf = ac.createBiquadFilter();
      bf.type = 'bandpass';
      bf.frequency.value = 2100;
      const cg = ac.createGain();
      cg.gain.setValueAtTime(0.18, now + 0.08);
      cg.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
      clap.connect(bf);
      bf.connect(cg);
      cg.connect(out);
      clap.start(now + 0.08);

      // Golden glove metallic chime
      [880, 1318.5, 1760].forEach((f, idx) => {
        const osc = ac.createOscillator();
        const g = ac.createGain();
        const t0 = now + 0.14 + idx * 0.02;
        osc.type = 'sine';
        osc.frequency.setValueAtTime(f, t0);
        g.gain.setValueAtTime(0.11, t0);
        g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.36);
        osc.connect(g);
        g.connect(out);
        osc.start(t0);
        osc.stop(t0 + 0.38);
      });
      return;
    }

    // Default fallback chime
    [523.25, 783.99].forEach((f, idx) => {
      const osc = ac.createOscillator();
      const g = ac.createGain();
      const t0 = now + idx * 0.07;
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, t0);
      g.gain.setValueAtTime(0.12, t0);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.2);
      osc.connect(g);
      g.connect(out);
      osc.start(t0);
      osc.stop(t0 + 0.21);
    });
  }

  trickLaunch(trickId) {
    if (!this._canPlay(`trick:${trickId}`, 80)) return;
    const ac = this.ctx();
    if (!ac) return;
    const now = ac.currentTime;
    const out = this.out();

    const styleMap = {
      boomerang: 'whip',
      whip: 'whip',
      zigzag: 'electric',
      electric: 'electric',
      ghost_mirage: 'mirage',
      mirage: 'mirage',
      frog_hop: 'boing',
      boing: 'boing',
      bicycle_360: 'tornado',
      tornado: 'tornado',
      meteor_dip: 'meteor',
      meteor: 'meteor',
      paradinha: 'cheeky',
      cheeky: 'cheeky',
      magneto_bins: 'magnet',
      magnet: 'magnet',
    };
    const style = Object.hasOwn(styleMap, trickId) ? styleMap[trickId] : 'whip';

    if (style === 'whip') {
      const n = this._noise(ac, 0.34, (u) => Math.sin(u * Math.PI));
      const bf = ac.createBiquadFilter();
      bf.type = 'bandpass';
      bf.Q.value = 3.5;
      bf.frequency.setValueAtTime(420, now);
      bf.frequency.exponentialRampToValueAtTime(2600, now + 0.16);
      bf.frequency.exponentialRampToValueAtTime(680, now + 0.34);
      const ng = ac.createGain();
      ng.gain.setValueAtTime(0.18, now);
      ng.gain.exponentialRampToValueAtTime(0.001, now + 0.34);
      n.connect(bf);
      bf.connect(ng);
      ng.connect(out);
      n.start(now);

      const osc = ac.createOscillator();
      const g = ac.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(310, now);
      osc.frequency.exponentialRampToValueAtTime(780, now + 0.15);
      osc.frequency.exponentialRampToValueAtTime(290, now + 0.32);
      g.gain.setValueAtTime(0.15, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.32);
      osc.connect(g);
      g.connect(out);
      osc.start(now);
      osc.stop(now + 0.33);
      return;
    }

    if (style === 'electric') {
      const steps = [980, 1620, 840, 1880, 720, 2140];
      steps.forEach((f, idx) => {
        const t0 = now + idx * 0.032;
        const osc = ac.createOscillator();
        const bf = ac.createBiquadFilter();
        const g = ac.createGain();
        osc.type = 'square';
        osc.frequency.setValueAtTime(f, t0);
        bf.type = 'bandpass';
        bf.frequency.value = 1800;
        g.gain.setValueAtTime(0.11, t0);
        g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.032);
        osc.connect(bf);
        bf.connect(g);
        g.connect(out);
        osc.start(t0);
        osc.stop(t0 + 0.035);
      });
      const crackle = this._noise(ac, 0.22, (u) => Math.exp(-u * 3));
      const hp = ac.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 3200;
      const cg = ac.createGain();
      cg.gain.setValueAtTime(0.1, now);
      cg.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
      crackle.connect(hp);
      hp.connect(cg);
      cg.connect(out);
      crackle.start(now);
      return;
    }

    if (style === 'mirage') {
      const lfo = ac.createOscillator();
      const lfoG = ac.createGain();
      lfo.frequency.value = 14;
      lfoG.gain.value = 35;

      [
        { type: 'sine', f0: 587.33, f1: 1174.66 },
        { type: 'triangle', f0: 593, f1: 1188 },
      ].forEach((cfg) => {
        const osc = ac.createOscillator();
        const g = ac.createGain();
        osc.type = cfg.type;
        osc.frequency.setValueAtTime(cfg.f0, now);
        osc.frequency.exponentialRampToValueAtTime(cfg.f1, now + 0.36);
        lfo.connect(lfoG);
        lfoG.connect(osc.frequency);
        g.gain.setValueAtTime(0.11, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.38);
        osc.connect(g);
        g.connect(out);
        osc.start(now);
        osc.stop(now + 0.39);
      });
      lfo.start(now);
      lfo.stop(now + 0.39);

      const mist = this._noise(ac, 0.32, (u) => Math.sin(u * Math.PI));
      const bf = ac.createBiquadFilter();
      bf.type = 'bandpass';
      bf.frequency.value = 2400;
      const mg = ac.createGain();
      mg.gain.setValueAtTime(0.1, now);
      mg.gain.exponentialRampToValueAtTime(0.001, now + 0.32);
      mist.connect(bf);
      bf.connect(mg);
      mg.connect(out);
      mist.start(now);
      return;
    }

    if (style === 'boing') {
      const osc = ac.createOscillator();
      const g = ac.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(165, now);
      osc.frequency.exponentialRampToValueAtTime(540, now + 0.08);
      osc.frequency.exponentialRampToValueAtTime(220, now + 0.16);
      osc.frequency.exponentialRampToValueAtTime(620, now + 0.25);
      g.gain.setValueAtTime(0.18, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
      osc.connect(g);
      g.connect(out);
      osc.start(now);
      osc.stop(now + 0.27);

      const pop = ac.createOscillator();
      const pg = ac.createGain();
      pop.type = 'sine';
      pop.frequency.setValueAtTime(110, now);
      pop.frequency.exponentialRampToValueAtTime(280, now + 0.11);
      pg.gain.setValueAtTime(0.16, now);
      pg.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
      pop.connect(pg);
      pg.connect(out);
      pop.start(now);
      pop.stop(now + 0.13);
      return;
    }

    if (style === 'tornado') {
      const osc = ac.createOscillator();
      const lfo = ac.createOscillator();
      const lfoG = ac.createGain();
      const bf = ac.createBiquadFilter();
      const g = ac.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(260, now);
      osc.frequency.exponentialRampToValueAtTime(1480, now + 0.36);
      lfo.frequency.value = 22;
      lfoG.gain.value = 65;
      lfo.connect(lfoG);
      lfoG.connect(osc.frequency);
      bf.type = 'bandpass';
      bf.frequency.setValueAtTime(320, now);
      bf.frequency.exponentialRampToValueAtTime(1800, now + 0.36);
      bf.Q.value = 4.0;
      g.gain.setValueAtTime(0.16, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.38);
      osc.connect(bf);
      bf.connect(g);
      g.connect(out);
      osc.start(now);
      lfo.start(now);
      osc.stop(now + 0.39);
      lfo.stop(now + 0.39);

      const wind = this._noise(ac, 0.38, (u) => Math.sin(u * Math.PI));
      const wbf = ac.createBiquadFilter();
      wbf.type = 'bandpass';
      wbf.frequency.setValueAtTime(700, now);
      wbf.frequency.exponentialRampToValueAtTime(2200, now + 0.38);
      const wg = ac.createGain();
      wg.gain.setValueAtTime(0.14, now);
      wg.gain.exponentialRampToValueAtTime(0.001, now + 0.38);
      wind.connect(wbf);
      wbf.connect(wg);
      wg.connect(out);
      wind.start(now);
      return;
    }

    if (style === 'meteor') {
      const osc = ac.createOscillator();
      const g = ac.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(120, now);
      osc.frequency.exponentialRampToValueAtTime(440, now + 0.16);
      osc.frequency.exponentialRampToValueAtTime(52, now + 0.39);
      const lp = ac.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(1200, now);
      lp.frequency.exponentialRampToValueAtTime(280, now + 0.39);
      g.gain.setValueAtTime(0.18, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.4);
      osc.connect(lp);
      lp.connect(g);
      g.connect(out);
      osc.start(now);
      osc.stop(now + 0.41);

      const thrust = this._noise(ac, 0.38, (u) => Math.exp(-u * 2.2));
      const tlp = ac.createBiquadFilter();
      tlp.type = 'lowpass';
      tlp.frequency.setValueAtTime(1200, now);
      tlp.frequency.exponentialRampToValueAtTime(280, now + 0.38);
      const tg = ac.createGain();
      tg.gain.setValueAtTime(0.22, now);
      tg.gain.exponentialRampToValueAtTime(0.001, now + 0.38);
      thrust.connect(tlp);
      tlp.connect(tg);
      tg.connect(out);
      thrust.start(now);
      return;
    }

    if (style === 'cheeky') {
      [
        { delay: 0.0, freq: 620 },
        { delay: 0.09, freq: 660 },
      ].forEach(({ delay, freq }) => {
        const tap = ac.createOscillator();
        const tg = ac.createGain();
        tap.type = 'triangle';
        tap.frequency.setValueAtTime(freq, now + delay);
        tg.gain.setValueAtTime(0.15, now + delay);
        tg.gain.exponentialRampToValueAtTime(0.001, now + delay + 0.045);
        tap.connect(tg);
        tg.connect(out);
        tap.start(now + delay);
        tap.stop(now + delay + 0.05);
      });
      const slide = ac.createOscillator();
      const sg = ac.createGain();
      slide.type = 'sine';
      slide.frequency.setValueAtTime(540, now + 0.17);
      slide.frequency.exponentialRampToValueAtTime(1280, now + 0.33);
      sg.gain.setValueAtTime(0.15, now + 0.17);
      sg.gain.exponentialRampToValueAtTime(0.001, now + 0.33);
      slide.connect(sg);
      sg.connect(out);
      slide.start(now + 0.17);
      slide.stop(now + 0.34);
      return;
    }

    // 'magnet' (magneto_bins)
    [
      { f0: 220, f1: 880 },
      { f0: 440, f1: 1760 },
    ].forEach(({ f0, f1 }) => {
      const osc = ac.createOscillator();
      const g = ac.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f0, now);
      osc.frequency.exponentialRampToValueAtTime(f1, now + 0.28);
      g.gain.setValueAtTime(0.11, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.29);
      osc.connect(g);
      g.connect(out);
      osc.start(now);
      osc.stop(now + 0.3);
    });
    [1760, 2637].forEach((f) => {
      const ping = ac.createOscillator();
      const pg = ac.createGain();
      ping.type = 'sine';
      ping.frequency.setValueAtTime(f, now + 0.18);
      pg.gain.setValueAtTime(0.1, now + 0.18);
      pg.gain.exponentialRampToValueAtTime(0.001, now + 0.36);
      ping.connect(pg);
      pg.connect(out);
      ping.start(now + 0.18);
      ping.stop(now + 0.37);
    });
  }

  keeperTaunt() {
    if (!this._canPlay('taunt', 280)) return;
    const ac = this.ctx();
    if (!ac) return;
    const now = ac.currentTime;
    const out = this.out();

    // Cheeky 3-note taunt motif
    [
      { f: 392.0, t: 0.0 },
      { f: 466.16, t: 0.08 },
      { f: 329.63, t: 0.16 },
    ].forEach(({ f, t }) => {
      const osc = ac.createOscillator();
      const g = ac.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, now + t);
      g.gain.setValueAtTime(0.14, now + t);
      g.gain.exponentialRampToValueAtTime(0.001, now + t + 0.07);
      osc.connect(g);
      g.connect(out);
      osc.start(now + t);
      osc.stop(now + t + 0.08);
    });

    // Dual glove-clap bursts
    [0.02, 0.18].forEach((delay) => {
      const clap = this._noise(ac, 0.045, (u) => Math.exp(-u * 6));
      const bf = ac.createBiquadFilter();
      bf.type = 'bandpass';
      bf.frequency.value = 1900;
      bf.Q.value = 1.6;
      const cg = ac.createGain();
      cg.gain.setValueAtTime(0.16, now + delay);
      cg.gain.exponentialRampToValueAtTime(0.001, now + delay + 0.045);
      clap.connect(bf);
      bf.connect(cg);
      cg.connect(out);
      clap.start(now + delay);
    });

    // Crowd "ooooh" swell
    const swell = this._noise(ac, 0.32, (u) => Math.sin(u * Math.PI));
    const bf = ac.createBiquadFilter();
    bf.type = 'bandpass';
    bf.frequency.setValueAtTime(520, now);
    bf.frequency.linearRampToValueAtTime(780, now + 0.32);
    const sg = ac.createGain();
    sg.gain.setValueAtTime(0.11, now);
    sg.gain.exponentialRampToValueAtTime(0.001, now + 0.32);
    swell.connect(bf);
    bf.connect(sg);
    sg.connect(out);
    swell.start(now);
  }

  starfishSave() {
    if (!this._canPlay('starfish', 200)) return;
    const ac = this.ctx();
    if (!ac) return;
    const now = ac.currentTime;
    const out = this.out();

    // Quick turf slide whoosh
    const slide = this._noise(ac, 0.24, (u) => Math.sin(u * Math.PI));
    const bf = ac.createBiquadFilter();
    bf.type = 'bandpass';
    bf.frequency.setValueAtTime(1200, now);
    bf.frequency.exponentialRampToValueAtTime(450, now + 0.24);
    const sg = ac.createGain();
    sg.gain.setValueAtTime(0.18, now);
    sg.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    slide.connect(bf);
    bf.connect(sg);
    sg.connect(out);
    slide.start(now);

    // Heavy leather palm-slap + snap
    const slap = ac.createOscillator();
    const slg = ac.createGain();
    slap.type = 'sine';
    slap.frequency.setValueAtTime(260, now);
    slap.frequency.exponentialRampToValueAtTime(58, now + 0.12);
    slg.gain.setValueAtTime(0.3, now);
    slg.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
    slap.connect(slg);
    slg.connect(out);
    slap.start(now);
    slap.stop(now + 0.14);

    const snap = this._noise(ac, 0.04, (u) => Math.exp(-u * 7));
    const hp = ac.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 2200;
    const sng = ac.createGain();
    sng.gain.setValueAtTime(0.18, now);
    sng.gain.exponentialRampToValueAtTime(0.001, now + 0.04);
    snap.connect(hp);
    hp.connect(sng);
    sng.connect(out);
    snap.start(now);

    // Heroic power chord ping
    [440, 659.25, 880].forEach((f) => {
      const osc = ac.createOscillator();
      const g = ac.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, now + 0.04);
      g.gain.setValueAtTime(0.09, now + 0.04);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
      osc.connect(g);
      g.connect(out);
      osc.start(now + 0.04);
      osc.stop(now + 0.31);
    });
  }

  pinballRicochet(combo = 1) {
    if (!this._canPlay('pinball', 55)) return;
    const ac = this.ctx();
    if (!ac) return;
    const now = ac.currentTime;
    const out = this.out();

    const c = Math.min(Math.max(1, Number(combo) || 1), 6);
    const base = 640 + (c - 1) * 110;

    [
      { freq: base, delay: 0.0, dur: 0.09, amp: 0.18 },
      { freq: base * 1.5, delay: 0.035, dur: 0.14, amp: 0.16 },
    ].forEach(({ freq, delay, dur, amp }) => {
      const osc = ac.createOscillator();
      const g = ac.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + delay);
      g.gain.setValueAtTime(amp, now + delay);
      g.gain.exponentialRampToValueAtTime(0.001, now + delay + dur);
      osc.connect(g);
      g.connect(out);
      osc.start(now + delay);
      osc.stop(now + delay + dur + 0.01);
    });

    // Metallic spring boing
    const spring = ac.createOscillator();
    const lfo = ac.createOscillator();
    const lfoG = ac.createGain();
    const spG = ac.createGain();
    spring.type = 'triangle';
    spring.frequency.setValueAtTime(base * 0.48, now);
    spring.frequency.exponentialRampToValueAtTime(base * 0.72, now + 0.17);
    lfo.frequency.value = 32;
    lfoG.gain.value = 45;
    lfo.connect(lfoG);
    lfoG.connect(spring.frequency);
    spG.gain.setValueAtTime(0.11, now);
    spG.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    spring.connect(spG);
    spG.connect(out);
    spring.start(now);
    lfo.start(now);
    spring.stop(now + 0.19);
    lfo.stop(now + 0.19);
  }
}

export const soccerSfx = new SoccerAudio();
