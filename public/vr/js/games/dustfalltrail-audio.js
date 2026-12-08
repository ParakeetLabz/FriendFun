// Dustfall Trail — sound: ambient wind, per-chapter music motifs,
// horse hoofbeats, storm thunder and chimes. Web Audio only, no audio
// files. Everything is lazy (the AudioContext is created on the first
// user gesture) and every call is a safe no-op when audio is unavailable
// (headless tests, no AudioContext) or muted with the M key, which the
// shared shell saves as 'voxelrush_mute' in localStorage.
const hasWindow = typeof window !== 'undefined';

// One gentle, original motif per chapter: pentatonic patterns over a
// root note, played as soft triangle-wave plucks with a low bass drone.
const MOTIFS = {
  // 1 Sunset Arrival — warm, slow, major.
  1: { root: 220.0, scale: [1, 9 / 8, 5 / 4, 3 / 2, 5 / 3, 2], beat: 0.46, bass: 110.0, pat: [0, 2, 4, 3, 5, 4, 2, 1, 0, 3, 2, 4, 5, 3, 1, 0] },
  // 2 The Dry Well — bright morning, a little quicker.
  2: { root: 261.63, scale: [1, 9 / 8, 5 / 4, 3 / 2, 5 / 3, 2], beat: 0.4, bass: 130.81, pat: [0, 1, 2, 4, 3, 2, 5, 4, 2, 3, 1, 2, 4, 2, 1, 0] },
  // 3 Storm Rescue — low minor drone, sparse and tense.
  3: { root: 196.0, scale: [1, 9 / 8, 6 / 5, 4 / 3, 3 / 2, 8 / 5], beat: 0.6, bass: 98.0, pat: [0, 0, 2, 0, 3, 0, 4, 2, 0, 0, 3, 2, 1, 0, 2, 0] },
  // 4 The Broken Bridge — hopeful, rising.
  4: { root: 246.94, scale: [1, 9 / 8, 5 / 4, 3 / 2, 5 / 3, 2], beat: 0.42, bass: 123.47, pat: [0, 2, 3, 4, 5, 4, 3, 2, 1, 2, 3, 5, 4, 3, 2, 1] },
  // 5 The Hoarder — dusky, mysterious minor.
  5: { root: 207.65, scale: [1, 9 / 8, 6 / 5, 4 / 3, 3 / 2, 8 / 5], beat: 0.5, bass: 103.83, pat: [0, 2, 1, 2, 4, 3, 2, 1, 0, 1, 3, 2, 4, 2, 1, 0] },
  // 6 Ride Home — warm farewell waltz feel.
  6: { root: 220.0, scale: [1, 9 / 8, 5 / 4, 3 / 2, 5 / 3, 2], beat: 0.44, bass: 110.0, pat: [0, 4, 2, 5, 3, 4, 1, 2, 0, 3, 5, 4, 2, 1, 3, 0] },
};

// Wind strength per chapter (0..1): the storm chapter howls.
const WIND = { 1: 0.35, 2: 0.25, 3: 1.0, 4: 0.4, 5: 0.3, 6: 0.35 };

export function createTrailAudio() {
  let ac = null, master = null, musicGain = null, windGain = null, windSrc = null, windFilter = null;
  let chapter = 1, motif = MOTIFS[1], step = 0, nextNote = 0, nextBass = 0;
  let thunderAt = 0, onThunder = null, started = false;
  // Volume / music levels from the settings menu (defaults = old behaviour).
  let vol = 1, musicVol = 1, musicOn = true;

  function muted() {
    try { return !hasWindow || localStorage.getItem('voxelrush_mute') === '1'; } catch (e) { return false; }
  }
  function ensure() {
    if (ac) return ac;
    if (!hasWindow) return null;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ac = new AC();
      master = ac.createGain(); master.gain.value = muted() ? 0 : 0.5 * vol; master.connect(ac.destination);
      musicGain = ac.createGain(); musicGain.gain.value = musicOn ? musicVol : 0; musicGain.connect(master);
      // Looping wind: white-noise buffer through a lowpass filter.
      const len = ac.sampleRate * 2, buf = ac.createBuffer(1, len, ac.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      windSrc = ac.createBufferSource(); windSrc.buffer = buf; windSrc.loop = true;
      windFilter = ac.createBiquadFilter(); windFilter.type = 'lowpass'; windFilter.frequency.value = 420; windFilter.Q.value = 0.6;
      windGain = ac.createGain(); windGain.gain.value = 0;
      windSrc.connect(windFilter); windFilter.connect(windGain); windGain.connect(master);
      windSrc.start();
      if (ac.state === 'suspended') ac.resume().catch(() => { /* gesture needed */ });
      // Unlock on the next gesture, too.
      const unlock = () => { try { if (ac && ac.state === 'suspended') ac.resume().catch(() => { }); } catch (e) { /* no audio */ } };
      window.addEventListener('pointerdown', unlock, { once: true });
      window.addEventListener('keydown', unlock, { once: true });
    } catch (e) { ac = null; }
    return ac;
  }
  function note(freq, dur, type, vol, when, isMusic) {
    if (!ac || !master) return;
    try {
      const t = when || ac.currentTime, o = ac.createOscillator(), g = ac.createGain();
      o.type = type || 'triangle'; o.frequency.setValueAtTime(freq, t);
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol || 0.06, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g); g.connect(isMusic && musicGain ? musicGain : master); o.start(t); o.stop(t + dur + 0.05);
    } catch (e) { /* no audio */ }
  }
  function noiseBurst(dur, vol, freq, type) {
    if (!ac || !master) return;
    try {
      const t = ac.currentTime, len = Math.max(1, Math.floor(ac.sampleRate * dur));
      const buf = ac.createBuffer(1, len, ac.sampleRate), d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
      const s = ac.createBufferSource(); s.buffer = buf;
      const f = ac.createBiquadFilter(); f.type = type || 'lowpass'; f.frequency.value = freq || 800;
      const g = ac.createGain(); g.gain.value = vol || 0.2;
      s.connect(f); f.connect(g); g.connect(master); s.start(t);
    } catch (e) { /* no audio */ }
  }

  return {
    // Settings menu: master volume (0..1), music volume (0..1), music on/off.
    setVolume(v) { vol = Math.max(0, Math.min(1, +v || 0)); },
    setMusicVol(v) { musicVol = Math.max(0, Math.min(1, +v || 0)); },
    setMusic(on) { musicOn = !!on; },
    get volume() { return vol; },
    get musicVolume() { return musicVol; },
    // Call from a user gesture (Play / chapter start) so audio may start.
    ensure,
    get ready() { return !!ac && ac.state === 'running'; },
    setChapter(n, opts) {
      chapter = Math.min(6, Math.max(1, n | 0 || 1));
      motif = MOTIFS[chapter] || MOTIFS[1];
      step = 0; nextNote = 0; nextBass = 0; started = false;
      onThunder = (opts && opts.onThunder) || null;
      thunderAt = 6 + Math.random() * 8;
      ensure();
    },
    update(dt, time) {
      if (!ac || !master) return;
      try {
        // M-key mute follows the shared shell's saved flag.
        const target = muted() ? 0 : 0.5 * vol;
        if (musicGain) { const mt = musicOn ? musicVol : 0; if (Math.abs(musicGain.gain.value - mt) > 0.001) musicGain.gain.setTargetAtTime(mt, ac.currentTime, 0.2); }
        if (Math.abs(master.gain.value - target) > 0.001) master.gain.setTargetAtTime(target, ac.currentTime, 0.2);
        if (ac.state !== 'running') return;
        // Wind: gusts that breathe with the clock; the storm howls.
        const w = WIND[chapter] || 0.3;
        const gust = 0.55 + 0.45 * Math.sin(time * 0.35) * Math.sin(time * 0.13 + 1.7);
        windGain.gain.setTargetAtTime(0.028 + 0.075 * w * gust, ac.currentTime, 0.4);
        windFilter.frequency.setTargetAtTime(300 + 500 * w * (0.6 + 0.4 * Math.sin(time * 0.21)), ac.currentTime, 0.5);
        // Music: schedule a few notes ahead so the motif never gaps.
        if (!started) { nextNote = ac.currentTime + 0.1; nextBass = nextNote; started = true; }
        while (nextNote < ac.currentTime + 0.35) {
          const deg = motif.pat[step % motif.pat.length];
          const f = motif.root * motif.scale[deg];
          note(f, motif.beat * 1.8, 'triangle', 0.055, nextNote, true);
          // Soft harmony a third up on every fourth step.
          if (step % 4 === 2) note(f * 1.25, motif.beat * 1.6, 'sine', 0.03, nextNote, true);
          nextNote += motif.beat; step++;
        }
        while (nextBass < ac.currentTime + 0.35) {
          note(motif.bass, motif.beat * 4, 'sine', 0.045, nextBass, true);
          nextBass += motif.beat * 4;
        }
        // Storm thunder rolls in chapter 3.
        if (chapter === 3) {
          thunderAt -= dt || 0.016;
          if (thunderAt <= 0) {
            thunderAt = 8 + Math.random() * 10;
            this.thunder();
            if (onThunder) onThunder();
          }
        }
      } catch (e) { /* no audio */ }
    },
    hoofbeat() {
      if (!ac || muted() || ac.state !== 'running') return;
      noiseBurst(0.09, 0.22, 500, 'lowpass');
      setTimeout(() => noiseBurst(0.07, 0.16, 600, 'lowpass'), 130);
    },
    thunder() {
      if (!ac) return;
      noiseBurst(1.4, 0.5, 140, 'lowpass');
      note(70, 1.2, 'sine', 0.25);
      note(55, 1.6, 'sine', 0.2);
    },
    chime(kind) {
      if (!ac || muted() || ac.state !== 'running') return;
      ensure();
      const seq = kind === 'chapter' ? [523.25, 659.25, 783.99, 1046.5] : kind === 'choice' ? [659.25, 783.99] : [783.99, 1046.5];
      seq.forEach((f, i) => note(f, 0.35, 'triangle', 0.07, ac.currentTime + i * 0.09));
    },
    // A soft pluck when a line of dialogue is spoken (kept very quiet).
    pluck(freq) {
      if (!ac || muted() || ac.state !== 'running') return;
      note(freq || 440, 0.18, 'sine', 0.02);
    },
  };
}
