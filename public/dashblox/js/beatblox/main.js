// BeatBlox Studio — 4-Bar Song Sequencer + 4-Lane Perspective Rhythm Tap + Tame Impala Album-Art & Orchid Mode.
import {
  requireSession,
  addCoins,
  awardXp,
  updateChallengeProgress,
  recordWorldPlayed,
  completeStarterStep,
} from '../auth.js';
import { submitLeaderboardScore } from '../supabase.js';
import {
  TRACKS,
  STUDIO_TRACKS,
  STEPS_PER_BAR,
  SONG_BARS,
  BAR_LABELS,
  BEAT_PRESETS,
  MOOD_VOICINGS,
  cloneGrid,
  cloneSongBars,
  buildSongArrangement,
  buildChartFromPattern,
  judgeTiming,
  xyToFxParams,
  swingStepDelaySec,
  computeRunAccuracy,
  encodeSongPayload,
  decodeSongPayload,
} from './specs.js';
import { beatAudio } from './audio.js';

const session = requireSession();
if (!session) {
  location.replace('index.html');
  throw new Error('Session required');
}

recordWorldPlayed(session.username, 'beatblox', 'BeatBlox Studio', 'beatblox.html');
completeStarterStep(session.username, 'play_game');

const STORAGE_KEY = 'bb_studio_state_v2';

let songBars = buildSongArrangement(BEAT_PRESETS.neon_arcade.grid, { fillBar4: false });
let barChords = [0, 1, 2, 3];
let activeBar = 0;
let songChain = true;
let bpm = BEAT_PRESETS.neon_arcade.bpm;
let swing = 0;
let mutedTracks = [false, false, false, false, false];
let soloTracks = [false, false, false, false, false];
let previewPlaying = false;
let previewStep = 0;
let previewBar = 0;
let previewTimer = null;

// Psychedelic & Orchid state
let psychedelicMode = false;
let activeMood = 'currents_dream';
let activeVoicing = 'open';
let activeSynthMode = 'pad';
let activeBassMode = 'picked';
let xyNorm = { x: 0.58, y: 0.62 };
let washoutActive = false;
let cdSkipActive = false;
let sidechainActive = true;
let cdSkipAnchorStep = 0;
let paintMode = null;

// Rhythm Run state
let runActive = false;
let chart = null;
let runStartMs = 0;
let lastBassStep = -1;
let score = 0;
let combo = 0;
let maxCombo = 0;
let hits = 0;
let misses = 0;
let judgeMsg = 'READY!';
let judgeColor = '#38bdf8';
let rafId = null;
const laneFlash = [0, 0, 0, 0];
const hitSparks = [];

const workspaceEl = document.getElementById('bb-workspace');
const barTabsEl = document.getElementById('bb-bar-tabs');
const btnSongChain = document.getElementById('btn-song-chain');
const btnCopyBar = document.getElementById('btn-copy-bar');
const btnFillBar4 = document.getElementById('btn-fill-bar4');
const btnShareSong = document.getElementById('btn-share-song');
const btnExportWav = document.getElementById('btn-export-wav');
const stepNumsEl = document.getElementById('bb-step-nums');
const seqGridEl = document.getElementById('bb-sequencer-grid');
const studioPanel = document.getElementById('bb-studio-panel');
const playPanel = document.getElementById('bb-play-panel');
const presetSelect = document.getElementById('bb-preset');
const bpmSlider = document.getElementById('bb-bpm');
const bpmValEl = document.getElementById('bb-bpm-val');
const swingSlider = document.getElementById('bb-swing');
const swingValEl = document.getElementById('bb-swing-val');
const btnPreview = document.getElementById('btn-preview');
const btnStart = document.getElementById('btn-start');
const btnModeStudio = document.getElementById('btn-mode-studio');
const btnStopRun = document.getElementById('btn-stop-run');
const btnPsychedelic = document.getElementById('btn-psychedelic');
const chordPillEl = document.getElementById('bb-chord-pill');
const fxDrawer = document.getElementById('bb-fx-drawer');
const btnFxCollapse = document.getElementById('btn-fx-collapse');
const moodGridEl = document.getElementById('bb-mood-grid');
const orchidKeysEl = document.getElementById('bb-orchid-keys');
const voicingSelect = document.getElementById('bb-voicing');
const synthModeSelect = document.getElementById('bb-synth-mode');
const bassModeSelect = document.getElementById('bb-bass-mode');
const xyPadEl = document.getElementById('bb-xy-pad');
const xyPuckEl = document.getElementById('bb-xy-puck');
const fxReadoutEl = document.getElementById('bb-fx-readout');
const btnWashout = document.getElementById('btn-fx-washout');
const btnSkip = document.getElementById('btn-fx-skip');
const btnSidechain = document.getElementById('btn-fx-sidechain');
const canvas = document.getElementById('bb-canvas');
const ctx = canvas.getContext('2d');
const bgCanvas = document.getElementById('bb-bg-canvas');
const bgCtx = bgCanvas.getContext('2d');
const padsEl = document.getElementById('bb-lane-pads');
const scoreEl = document.getElementById('bb-score');
const comboEl = document.getElementById('bb-combo');
const judgeEl = document.getElementById('bb-judge');
const resultsCard = document.getElementById('bb-results-card');

function getActiveGrid() {
  return songBars[activeBar] || songBars[0];
}

function saveStudioState() {
  try {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        songBars,
        barChords,
        activeBar,
        songChain,
        bpm,
        swing,
        psychedelicMode,
        activeMood,
        activeVoicing,
        activeSynthMode,
        activeBassMode,
        sidechainActive,
        xyNorm,
      })
    );
  } catch (_) {}
}

function applyLoadedState(saved) {
  if (!saved) return;
  if (Array.isArray(saved.songBars)) {
    songBars = cloneSongBars(saved.songBars, SONG_BARS, STUDIO_TRACKS.length);
  } else if (Array.isArray(saved.grid)) {
    songBars = buildSongArrangement(saved.grid, { fillBar4: false });
  }
  if (Array.isArray(saved.barChords) && saved.barChords.length === SONG_BARS) {
    barChords = saved.barChords.map((c) => Math.max(0, Math.min(3, Number(c) || 0)));
  }
  if (typeof saved.activeBar === 'number') {
    activeBar = Math.max(0, Math.min(SONG_BARS - 1, saved.activeBar));
  }
  if (typeof saved.songChain === 'boolean') songChain = saved.songChain;
  if (saved.bpm) bpm = Math.max(80, Math.min(160, Number(saved.bpm) || 122));
  if (typeof saved.swing === 'number') swing = Math.max(0, Math.min(0.65, saved.swing));
  if (saved.activeMood && MOOD_VOICINGS[saved.activeMood]) activeMood = saved.activeMood;
  if (saved.activeVoicing) activeVoicing = saved.activeVoicing;
  if (saved.activeSynthMode) activeSynthMode = saved.activeSynthMode;
  if (saved.activeBassMode) activeBassMode = saved.activeBassMode;
  if (typeof saved.sidechainActive === 'boolean') sidechainActive = saved.sidechainActive;
  if (saved.xyNorm) xyNorm = saved.xyNorm;
  if (typeof saved.psychedelicMode === 'boolean') psychedelicMode = saved.psychedelicMode;
}

function loadStudioState() {
  try {
    if (location.hash && location.hash.startsWith('#song=')) {
      const b64 = location.hash.slice(6).replace(/-/g, '+').replace(/_/g, '/');
      const json = decodeURIComponent(escape(atob(b64)));
      const shared = decodeSongPayload(json);
      if (shared) {
        applyLoadedState(shared);
        return;
      }
    }
    const raw = localStorage.getItem(STORAGE_KEY) || localStorage.getItem('bb_studio_state_v1');
    if (!raw) return;
    applyLoadedState(JSON.parse(raw));
  } catch (_) {}
}

function getSkinAccent() {
  const raw = getComputedStyle(document.documentElement).getPropertyValue('--db-skin-accent').trim();
  if (raw) return raw;
  return (MOOD_VOICINGS[activeMood] && MOOD_VOICINGS[activeMood].accent) || '#c084fc';
}

function updateChordPill(barIdx = activeBar) {
  const mood = MOOD_VOICINGS[activeMood] || MOOD_VOICINGS.currents_dream;
  const cIdx = barChords[barIdx % SONG_BARS] ?? 0;
  chordPillEl.textContent = mood.chordNames[cIdx % mood.chordNames.length];
}

function renderBarTabs(playingBarIdx = -1) {
  const mood = MOOD_VOICINGS[activeMood] || MOOD_VOICINGS.currents_dream;
  const frag = document.createDocumentFragment();
  for (let b = 0; b < SONG_BARS; b++) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className =
      'bb-bar-tab' +
      (b === activeBar ? ' is-active' : '') +
      (b === playingBarIdx ? ' is-playing' : '');
    const chordName = mood.chordNames[barChords[b] % mood.chordNames.length];
    btn.textContent = `${BAR_LABELS[b]} · ${chordName}`;
    btn.addEventListener('click', () => {
      activeBar = b;
      renderBarTabs(previewPlaying ? previewBar : -1);
      buildOrchidKeys();
      updateChordPill(activeBar);
      renderSequencer();
      saveStudioState();
    });
    frag.appendChild(btn);
  }
  barTabsEl.replaceChildren(frag);
  btnSongChain.classList.toggle('is-on', songChain);
  btnSongChain.textContent = songChain ? '🔗 Song A→D' : '🔂 Loop Bar';
}

function buildStepHeader() {
  const frag = document.createDocumentFragment();
  const spacer = document.createElement('span');
  spacer.textContent = 'TRACK';
  spacer.style.textAlign = 'left';
  frag.appendChild(spacer);
  for (let c = 0; c < STEPS_PER_BAR; c++) {
    const num = document.createElement('span');
    num.textContent = String(c + 1);
    if (c % 4 === 0) num.className = 'beat-mark';
    frag.appendChild(num);
  }
  stepNumsEl.replaceChildren(frag);
}

function buildOrchidKeys() {
  const mood = MOOD_VOICINGS[activeMood] || MOOD_VOICINGS.currents_dream;
  const frag = document.createDocumentFragment();
  const activeBarChord = barChords[activeBar] ?? 0;
  mood.chordNames.forEach((name, idx) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'bb-orchid-btn' + (idx === activeBarChord ? ' is-bar-chord' : '');
    btn.textContent = name;
    btn.title = `Jam ${name} & assign to Bar ${BAR_LABELS[activeBar]}`;
    btn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      beatAudio.unlock();
      barChords[activeBar] = idx;
      chordPillEl.textContent = name;
      renderBarTabs(previewPlaying ? previewBar : -1);
      buildOrchidKeys();
      beatAudio.playOrchidChord(idx);
      saveStudioState();
    });
    frag.appendChild(btn);
  });
  orchidKeysEl.replaceChildren(frag);
}

function setPsychedelicMode(enabled) {
  psychedelicMode = Boolean(enabled);
  beatAudio.setPsychedelic(psychedelicMode);
  document.body.classList.toggle('is-psych', psychedelicMode);
  btnPsychedelic.classList.toggle('is-active', psychedelicMode);
  btnPsychedelic.setAttribute('aria-pressed', String(psychedelicMode));
  fxDrawer.hidden = !psychedelicMode || runActive;
  chordPillEl.hidden = !psychedelicMode;
  saveStudioState();
}

function setActiveMood(moodId) {
  if (!MOOD_VOICINGS[moodId]) return;
  activeMood = moodId;
  beatAudio.setMood(moodId);
  moodGridEl.querySelectorAll('.bb-mood-btn').forEach((btn) => {
    btn.classList.toggle('is-active', btn.dataset.mood === moodId);
  });
  buildOrchidKeys();
  renderBarTabs(previewPlaying ? previewBar : -1);
  updateChordPill(previewPlaying ? previewBar : activeBar);
  saveStudioState();
}

function syncXYUI(fx) {
  xyPuckEl.style.left = `${Math.round(xyNorm.x * 100)}%`;
  xyPuckEl.style.top = `${Math.round((1 - xyNorm.y) * 100)}%`;
  xyPadEl.setAttribute('aria-valuenow', String(Math.round(xyNorm.x * 100)));
  xyPadEl.setAttribute('aria-valuetext', `Phaser ${Math.round(fx.phaser * 100)}%, Filter ${Math.round(fx.cutoff * 100)}%`);
  fxReadoutEl.innerHTML =
    `<span>PHASER ${Math.round(fx.phaser * 100)}%</span>` +
    `<span>FILTER ${Math.round(fx.cutoff * 100)}%</span>` +
    `<span>DELAY ${Math.round(fx.delay * 100)}%</span>`;
}

function applyXY(x, y) {
  xyNorm.x = Math.max(0, Math.min(1, x));
  xyNorm.y = Math.max(0, Math.min(1, y));
  const fx = xyToFxParams(xyNorm.x, xyNorm.y);
  fx.washout = washoutActive ? 0.88 : 0;
  beatAudio.setFx(fx);
  syncXYUI(fx);
  saveStudioState();
}

function applyPresetFx(presetFx) {
  if (!presetFx) return;
  xyNorm.x = Math.max(0, Math.min(1, presetFx.phaser ?? 0.58));
  xyNorm.y = Math.max(0, Math.min(1, ((presetFx.cutoff ?? 0.62) - 0.18) / 0.82));
  const applied = beatAudio.setFx({
    ...presetFx,
    washout: washoutActive ? 0.88 : 0,
  });
  syncXYUI(applied);
}

function buildMoodButtons() {
  const frag = document.createDocumentFragment();
  Object.values(MOOD_VOICINGS).forEach((m) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'bb-mood-btn' + (m.id === activeMood ? ' is-active' : '');
    btn.dataset.mood = m.id;
    btn.textContent = m.label;
    btn.addEventListener('click', () => {
      beatAudio.unlock();
      setActiveMood(m.id);
      beatAudio.playOrchidChord(barChords[activeBar] ?? 0);
    });
    frag.appendChild(btn);
  });
  moodGridEl.replaceChildren(frag);
}

function isTrackAudible(r) {
  if (mutedTracks[r]) return false;
  const anySolo = soloTracks.some(Boolean);
  return !anySolo || Boolean(soloTracks[r]);
}

function renderSequencer() {
  const grid = getActiveGrid();
  const frag = document.createDocumentFragment();
  STUDIO_TRACKS.forEach((tr, r) => {
    const row = document.createElement('div');
    row.className = 'bb-row' + (!isTrackAudible(r) ? ' is-muted' : '');
    const lbl = document.createElement('div');
    lbl.className = 'bb-track-lbl';
    lbl.innerHTML = `<span>${tr.icon} ${tr.label}</span>`;

    const btns = document.createElement('span');
    btns.className = 'bb-track-btns';

    const muteBtn = document.createElement('button');
    muteBtn.type = 'button';
    muteBtn.className = 'bb-mute-btn' + (mutedTracks[r] ? ' is-muted' : '');
    muteBtn.textContent = 'M';
    muteBtn.title = `Mute ${tr.label}`;
    muteBtn.addEventListener('click', () => {
      mutedTracks[r] = !mutedTracks[r];
      renderSequencer();
    });

    const soloBtn = document.createElement('button');
    soloBtn.type = 'button';
    soloBtn.className = 'bb-mute-btn' + (soloTracks[r] ? ' is-solo' : '');
    soloBtn.textContent = 'S';
    soloBtn.title = `Solo ${tr.label}`;
    soloBtn.addEventListener('click', () => {
      soloTracks[r] = !soloTracks[r];
      renderSequencer();
    });

    btns.appendChild(muteBtn);
    btns.appendChild(soloBtn);
    lbl.appendChild(btns);
    row.appendChild(lbl);

    for (let c = 0; c < STEPS_PER_BAR; c++) {
      const cell = document.createElement('button');
      cell.type = 'button';
      cell.className = 'bb-step' + (c % 4 === 0 ? ' beat-start' : '') + (grid[r][c] ? ' is-on' : '');
      cell.style.setProperty('--lane-color', tr.color);
      cell.dataset.row = String(r);
      cell.dataset.col = String(c);
      cell.setAttribute('aria-label', `${tr.label} step ${c + 1}`);

      cell.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        beatAudio.unlock();
        paintMode = grid[r][c] ? 0 : 1;
        grid[r][c] = paintMode;
        cell.classList.toggle('is-on', Boolean(paintMode));
        if (paintMode && !mutedTracks[r]) beatAudio.playTrack(r, c, 0, barChords[activeBar]);
        saveStudioState();
      });

      cell.addEventListener('pointerenter', () => {
        if (paintMode === null) return;
        if (grid[r][c] !== paintMode) {
          grid[r][c] = paintMode;
          cell.classList.toggle('is-on', Boolean(paintMode));
          if (paintMode && !mutedTracks[r]) beatAudio.playTrack(r, c, 0, barChords[activeBar]);
          saveStudioState();
        }
      });

      row.appendChild(cell);
    }
    frag.appendChild(row);
  });
  seqGridEl.replaceChildren(frag);
}

window.addEventListener('pointerup', () => { paintMode = null; });
window.addEventListener('pointercancel', () => { paintMode = null; });

function updatePlayheadUI(activeStep = -1, playingBar = -1) {
  const showPlayhead = activeStep >= 0 && (!songChain || playingBar === activeBar);
  seqGridEl.querySelectorAll('.bb-step').forEach((el) => {
    el.classList.toggle('is-playhead', showPlayhead && Number(el.dataset.col) === activeStep);
  });
  if (playingBar >= 0) {
    renderBarTabs(playingBar);
    updateChordPill(playingBar);
  } else {
    renderBarTabs(-1);
    updateChordPill(activeBar);
  }
}

function stopPreview() {
  previewPlaying = false;
  if (previewTimer) {
    clearInterval(previewTimer);
    previewTimer = null;
  }
  btnPreview.textContent = songChain ? '🔊 Loop Song' : '🔊 Loop Bar';
  updatePlayheadUI(-1, -1);
}

function startPreview(preservePosition = false) {
  const savedStep = previewStep;
  const savedBar = previewBar;
  stopPreview();
  beatAudio.unlock();
  previewPlaying = true;
  previewStep = preservePosition ? savedStep : 0;
  previewBar = preservePosition ? savedBar : (songChain ? 0 : activeBar);
  if (!preservePosition && cdSkipActive) {
    cdSkipAnchorStep = 0;
  }
  btnPreview.textContent = '⏸ Stop Loop';
  const stepMs = Math.round((60 / bpm / 4) * 1000);
  const tick = () => {
    if (!previewPlaying) return;
    const stepToPlay = cdSkipActive
      ? cdSkipAnchorStep + (previewStep % 2)
      : previewStep;
    const barToPlay = songChain ? previewBar : activeBar;
    const grid = songBars[barToPlay] || songBars[0];
    const chordIdx = barChords[barToPlay] ?? 0;
    updatePlayheadUI(stepToPlay, barToPlay);

    const delaySec = swingStepDelaySec(stepToPlay, bpm, swing);
    for (let r = 0; r < STUDIO_TRACKS.length; r++) {
      if (grid[r][stepToPlay] && isTrackAudible(r)) {
        beatAudio.playTrack(r, stepToPlay, delaySec, chordIdx);
      }
    }
    previewStep = (previewStep + 1) % STEPS_PER_BAR;
    if (previewStep === 0 && songChain && !cdSkipActive) {
      previewBar = (previewBar + 1) % SONG_BARS;
    }
  };
  tick();
  previewTimer = setInterval(tick, stepMs);
}

function buildLanePads() {
  const frag = document.createDocumentFragment();
  TRACKS.forEach((tr, lane) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'bb-pad-btn';
    btn.style.borderColor = tr.color;
    btn.innerHTML = `<span>${tr.icon} ${tr.label}</span><span style="font-size:11px;opacity:.75">[${tr.keyHint}]</span>`;
    btn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      btn.classList.add('is-hit');
      triggerLane(lane);
      setTimeout(() => btn.classList.remove('is-hit'), 90);
    });
    frag.appendChild(btn);
  });
  padsEl.replaceChildren(frag);
}

function updateHud() {
  scoreEl.textContent = `SCORE ${score}`;
  comboEl.textContent = `COMBO ${combo}x`;
  judgeEl.textContent = judgeMsg;
  judgeEl.style.color = judgeColor;
  if (psychedelicMode && runActive) {
    beatAudio.setFeverBoost(combo >= 10 ? Math.min(1, (combo - 8) / 14) : 0);
  }
}

function spawnHitSparks(lane, color) {
  if (!psychedelicMode || hitSparks.length > 36) return;
  for (let i = 0; i < 6; i++) {
    hitSparks.push({
      lane,
      color,
      vx: (Math.random() - 0.5) * 4.5,
      vy: -1.5 - Math.random() * 3.5,
      dx: 0,
      dy: 0,
      life: 1,
    });
  }
}

function triggerLane(lane) {
  beatAudio.unlock();
  laneFlash[lane] = 1;
  if (!runActive || !chart) {
    beatAudio.playTrack(lane, 0, 0, barChords[activeBar]);
    return;
  }

  const elapsed = (performance.now() - runStartMs) / 1000;
  const candidate = chart.notes.find(
    (n) => n.lane === lane && !n.hit && !n.missed && Math.abs(n.timeSec - elapsed) <= 0.16
  );

  if (!candidate) {
    combo = 0;
    judgeMsg = 'EMPTY TAP';
    judgeColor = '#94a3b8';
    beatAudio.playMiss();
    updateHud();
    return;
  }

  const res = judgeTiming(Math.abs(candidate.timeSec - elapsed));
  if (res.grade === 'miss') {
    candidate.missed = true;
    misses++;
    combo = 0;
    judgeMsg = 'MISS';
    judgeColor = '#f43f5e';
    beatAudio.playMiss();
  } else {
    candidate.hit = true;
    hits++;
    combo++;
    if (combo > maxCombo) maxCombo = combo;
    const mult = 1 + Math.floor(combo / 8) * 0.5;
    score += Math.round(res.points * mult);
    judgeMsg = `${res.label} +${Math.round(res.points * mult)}`;
    judgeColor = res.grade === 'perfect' ? '#4ade80' : '#38bdf8';
    beatAudio.playTrack(lane, candidate.barStep ?? candidate.step, 0, candidate.chordIdx);
    spawnHitSparks(lane, TRACKS[lane].color);
  }
  updateHud();
}

function finishRun() {
  runActive = false;
  beatAudio.setFeverBoost(0);
  if (rafId) {
    cancelAnimationFrame(rafId);
    rafId = null;
  }
  beatAudio.playFinish();
  const dbEarned = Math.max(8, Math.round(score / 85));
  const xpEarned = Math.max(10, Math.round(score / 60));
  const acc = computeRunAccuracy(hits, misses);
  addCoins(session.username, dbEarned, { source: 'beatblox' });
  awardXp(session.username, xpEarned);
  updateChallengeProgress(session.username, 'coins', dbEarned);
  if (score > 0) submitLeaderboardScore('beatblox', score, null, session);
  judgeMsg = `FINISH! +${dbEarned} DB`;
  judgeColor = '#facc15';
  updateHud();

  document.getElementById('bb-res-score').textContent = String(score);
  document.getElementById('bb-res-acc').textContent = `${acc}%`;
  document.getElementById('bb-res-combo').textContent = `${maxCombo}x`;
  document.getElementById('bb-res-reward').textContent = `+${dbEarned} DB`;
  document.getElementById('bb-res-title').textContent =
    acc >= 90 ? '🌟 PSYCHEDELIC MASTER!' : acc >= 70 ? '🎵 GREAT GROOVE!' : '✨ SESSION COMPLETE!';
  resultsCard.hidden = false;
}

// Perspective highway helper: maps depth t (0=horizon, 1=hitY) to screen y and lane bounds
function highwayX(laneIndex, depthT, w) {
  const topW = w * 0.46;
  const botW = w * 0.94;
  const span = topW + (botW - topW) * depthT;
  const left = (w - span) * 0.5;
  return left + (laneIndex / 4) * span;
}

function syncRunCanvasSize() {
  const rect = canvas.getBoundingClientRect();
  if (!rect.width || !rect.height) return;
  const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
  const targetW = Math.round(rect.width * dpr);
  const targetH = Math.round(rect.height * dpr);
  if (canvas.width !== targetW || canvas.height !== targetH) {
    canvas.width = targetW;
    canvas.height = targetH;
  }
}

function renderRunFrame() {
  if (!runActive || !chart) return;
  syncRunCanvasSize();
  const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
  const w = canvas.width / dpr;
  const h = canvas.height / dpr;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  const nowMs = performance.now();
  const elapsed = (nowMs - runStartMs) / 1000;
  const horizonY = h * 0.09;
  const hitY = h - 52;
  const approachSec = 1.45;
  const mood = MOOD_VOICINGS[activeMood] || MOOD_VOICINGS.currents_dream;

  let curBar = 0;
  if (elapsed >= chart.leadInSec && chart.bassSteps) {
    const curStep = Math.floor((elapsed - chart.leadInSec) / chart.stepSec);
    curBar = Math.min(chart.barCount - 1, Math.floor(curStep / STEPS_PER_BAR));
    if (curStep > lastBassStep && curStep < chart.bassSteps.length) {
      lastBassStep = curStep;
      const bInfo = chart.bassSteps[curStep];
      if (bInfo?.active && isTrackAudible(4)) {
        beatAudio.playTrack(4, bInfo.barStep, 0, bInfo.chordIdx);
      }
      // Subtle backing mix so the song groove stays cohesive in Rhythm Run
      if (psychedelicMode && bInfo) {
        const barGrid = songBars[curBar] || songBars[0];
        for (let r = 0; r < TRACKS.length; r++) {
          if (barGrid?.[r]?.[bInfo.barStep] && isTrackAudible(r)) {
            beatAudio.playTrack(r, bInfo.barStep, 0, bInfo.chordIdx, 0.24);
          }
        }
      }
    }
  }

  ctx.clearRect(0, 0, w, h);

  const fever = psychedelicMode && combo >= 10;
  const beatPhase = (elapsed * (bpm / 60)) % 1;
  const beatPulse = Math.pow(1 - beatPhase, 2);

  if (psychedelicMode) {
    const grad = ctx.createLinearGradient(0, horizonY, 0, h);
    grad.addColorStop(0, `${mood.accent}28`);
    grad.addColorStop(1, `${mood.secondary}1c`);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Horizon chord badge
    const chordIdx = chart.barChords?.[curBar] ?? 0;
    const chordLabel = mood.chordNames[chordIdx % mood.chordNames.length];
    ctx.font = '700 12px "JetBrains Mono", monospace';
    ctx.fillStyle = 'rgba(245, 208, 254, 0.78)';
    ctx.textAlign = 'center';
    ctx.fillText(`BAR ${BAR_LABELS[curBar % 4]} · ${chordLabel}`, w * 0.5, horizonY - 8);
  }

  // Perspective lanes + flash
  for (let i = 0; i < 4; i++) {
    const tl = highwayX(i, 0, w);
    const tr = highwayX(i + 1, 0, w);
    const bl = highwayX(i, 1.08, w);
    const br = highwayX(i + 1, 1.08, w);

    ctx.beginPath();
    ctx.moveTo(tl, horizonY);
    ctx.lineTo(tr, horizonY);
    ctx.lineTo(br, h);
    ctx.lineTo(bl, h);
    ctx.closePath();
    ctx.fillStyle = laneFlash[i] > 0 ? `${TRACKS[i].color}2c` : 'rgba(255,255,255,0.025)';
    ctx.fill();
    laneFlash[i] = Math.max(0, laneFlash[i] - 0.08);

    ctx.strokeStyle = fever
      ? `hsla(${(nowMs * 0.09 + i * 55) % 360}, 88%, 68%, 0.48)`
      : 'rgba(255,255,255,0.12)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(tl, horizonY);
    ctx.lineTo(bl, h);
    ctx.stroke();
  }

  // Scrolling beat-grid horizon bars
  const beatSec = 60 / bpm;
  const firstBeat = Math.floor(elapsed / beatSec);
  for (let b = firstBeat; b <= firstBeat + 5; b++) {
    const dt = b * beatSec - elapsed;
    if (dt < -0.1 || dt > approachSec) continue;
    const depth = Math.max(0, 1 - dt / approachSec);
    const y = horizonY + (hitY - horizonY) * Math.pow(depth, 1.25);
    const lx = highwayX(0, depth, w);
    const rx = highwayX(4, depth, w);
    ctx.strokeStyle = `rgba(255,255,255,${0.08 + depth * 0.14})`;
    ctx.beginPath();
    ctx.moveTo(lx, y);
    ctx.lineTo(rx, y);
    ctx.stroke();
  }

  // Hit-zone receptors
  for (let i = 0; i < 4; i++) {
    const lx = highwayX(i, 1, w) + 8;
    const rx = highwayX(i + 1, 1, w) - 8;
    ctx.fillStyle = TRACKS[i].color;
    ctx.globalAlpha = 0.36 + laneFlash[i] * 0.6 + (psychedelicMode ? beatPulse * 0.14 : 0);
    ctx.fillRect(lx, hitY - 7, rx - lx, 14);
    ctx.globalAlpha = 1;
  }

  // Hit spark particles
  for (let i = hitSparks.length - 1; i >= 0; i--) {
    const sp = hitSparks[i];
    sp.dx += sp.vx;
    sp.dy += sp.vy;
    sp.vy += 0.18;
    sp.life -= 0.055;
    if (sp.life <= 0) {
      hitSparks.splice(i, 1);
      continue;
    }
    const cx = (highwayX(sp.lane, 1, w) + highwayX(sp.lane + 1, 1, w)) * 0.5 + sp.dx;
    const cy = hitY + sp.dy;
    ctx.globalAlpha = sp.life;
    ctx.fillStyle = sp.color;
    ctx.beginPath();
    ctx.arc(cx, cy, 3.2 * sp.life, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // Perspective Note Gems
  for (const n of chart.notes) {
    if (n.hit) continue;
    const dt = n.timeSec - elapsed;
    if (!n.missed && dt < -0.17) {
      n.missed = true;
      misses++;
      combo = 0;
      judgeMsg = 'MISS';
      judgeColor = '#f43f5e';
      updateHud();
    }
    if (dt < -0.22 || dt > approachSec) continue;
    const depth = 1 - dt / approachSec;
    const persp = Math.pow(Math.max(0, depth), 1.25);
    const y = horizonY + (hitY - horizonY) * persp;
    const lx = highwayX(n.lane, persp, w) + 6;
    const rx = highwayX(n.lane + 1, persp, w) - 6;
    const gemH = 10 + persp * 12;

    ctx.fillStyle = n.missed ? '#475569' : TRACKS[n.lane].color;
    ctx.beginPath();
    ctx.roundRect(lx, y - gemH * 0.5, Math.max(12, rx - lx), gemH, 6);
    ctx.fill();
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }

  if (elapsed >= chart.durationSec) {
    finishRun();
    return;
  }
  rafId = requestAnimationFrame(renderRunFrame);
}

function startRun() {
  stopPreview();
  beatAudio.unlock();
  resultsCard.hidden = true;
  workspaceEl.classList.remove('is-studio');
  studioPanel.hidden = true;
  fxDrawer.hidden = true;
  playPanel.hidden = false;
  hitSparks.length = 0;
  chart = songChain
    ? buildChartFromPattern(songBars, { bpm, barChords })
    : buildChartFromPattern(getActiveGrid(), {
        loops: 4,
        bpm,
        barChords: [barChords[activeBar], barChords[activeBar], barChords[activeBar], barChords[activeBar]],
      });
  lastBassStep = -1;
  score = 0;
  combo = 0;
  maxCombo = 0;
  hits = 0;
  misses = 0;
  judgeMsg = 'GET READY!';
  judgeColor = '#38bdf8';
  updateHud();
  runActive = true;
  runStartMs = performance.now();
  if (rafId) cancelAnimationFrame(rafId);
  rafId = requestAnimationFrame(renderRunFrame);
}

function stopRun() {
  runActive = false;
  beatAudio.setFeverBoost(0);
  if (rafId) {
    cancelAnimationFrame(rafId);
    rafId = null;
  }
  resultsCard.hidden = true;
  playPanel.hidden = true;
  workspaceEl.classList.add('is-studio');
  studioPanel.hidden = false;
  fxDrawer.hidden = !psychedelicMode;
}

// 60fps Audio-Reactive Tame Impala Album-Art Visualizer
let bgW = 0;
let bgH = 0;
function resizeBgCanvas() {
  const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
  bgW = Math.max(320, window.innerWidth);
  bgH = Math.max(320, window.innerHeight);
  bgCanvas.width = Math.round(bgW * dpr);
  bgCanvas.height = Math.round(bgH * dpr);
  bgCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
}

function renderBgVisualizer(nowMs) {
  const t = nowMs * 0.001;
  const levels = beatAudio.getAnalyserLevels();
  const mood = MOOD_VOICINGS[activeMood] || MOOD_VOICINGS.currents_dream;
  const accent = getSkinAccent();
  const energy = psychedelicMode ? 0.4 + levels.overall * 0.95 : 0.14 + levels.overall * 0.45;
  const bpmRad = t * ((bpm / 60) * Math.PI);

  bgCtx.clearRect(0, 0, bgW, bgH);

  // Ambient liquid-light blobs
  const blobCount = psychedelicMode ? 3 : 2;
  for (let i = 0; i < blobCount; i++) {
    const angle = t * (0.2 + i * 0.08) + i * 2.1;
    const cx = bgW * (0.5 + Math.cos(angle) * 0.32);
    const cy = bgH * (0.45 + Math.sin(angle * 1.2) * 0.25);
    const r = Math.min(bgW, bgH) * (0.38 + levels.bass * 0.24 + Math.sin(bpmRad + i) * 0.04);
    const hue = psychedelicMode ? (t * 20 + i * 75) % 360 : 205 + i * 45;
    const g = bgCtx.createRadialGradient(cx, cy, 4, cx, cy, r);
    g.addColorStop(0, `hsla(${hue}, 82%, 58%, ${0.2 * energy})`);
    g.addColorStop(1, 'hsla(0, 0%, 0%, 0)');
    bgCtx.fillStyle = g;
    bgCtx.fillRect(0, 0, bgW, bgH);
  }

  if (!psychedelicMode) {
    requestAnimationFrame(renderBgVisualizer);
    return;
  }

  const sx = bgW * 0.5;
  const sy = bgH * 0.52;
  const sr = Math.min(bgW, bgH) * (0.14 + levels.bass * 0.06);
  const theme = mood.artTheme || 'currents';

  if (theme === 'currents') {
    // Currents-inspired op-art parallel streamlines deflecting around the chrome sphere
    const lines = 18;
    const sphereX = sx + Math.sin(t * 0.45) * bgW * 0.06;
    const sphereY = sy + Math.cos(t * 0.35) * bgH * 0.03;
    const R = sr * 1.15;

    for (let l = 0; l < lines; l++) {
      const baseY = ((l + 0.5) / lines) * bgH;
      bgCtx.beginPath();
      const pts = 48;
      for (let i = 0; i <= pts; i++) {
        const x = (i / pts) * bgW;
        const dx = x - sphereX;
        const dy0 = baseY - sphereY;
        const dist2 = dx * dx + dy0 * dy0 + R * R * 0.35;
        const deflect = ((R * R) / dist2) * dy0 * 0.95;
        const ripple = Math.sin(x * 0.014 - t * 2.2 + l * 0.35) * (3 + levels.mid * 12);
        const y = baseY + deflect + ripple;
        if (i === 0) bgCtx.moveTo(x, y);
        else bgCtx.lineTo(x, y);
      }
      bgCtx.strokeStyle = l % 2 === 0 ? accent : mood.secondary;
      bgCtx.globalAlpha = 0.22 + levels.overall * 0.34;
      bgCtx.lineWidth = l % 3 === 0 ? 2 : 1.15;
      bgCtx.stroke();
    }
    bgCtx.globalAlpha = 1;

    // Chrome iridescent sphere
    const sg = bgCtx.createRadialGradient(sphereX - R * 0.32, sphereY - R * 0.32, R * 0.06, sphereX, sphereY, R);
    sg.addColorStop(0, 'rgba(255, 255, 255, 0.55)');
    sg.addColorStop(0.45, 'rgba(192, 132, 252, 0.32)');
    sg.addColorStop(0.85, 'rgba(244, 114, 182, 0.18)');
    sg.addColorStop(1, 'rgba(15, 23, 42, 0.05)');
    bgCtx.fillStyle = sg;
    bgCtx.beginPath();
    bgCtx.arc(sphereX, sphereY, R, 0, Math.PI * 2);
    bgCtx.fill();
  } else if (theme === 'lonerism') {
    // Lonerism-inspired solar rings + Parisian park wrought-iron gate silhouette
    for (let ring = 1; ring <= 4; ring++) {
      bgCtx.beginPath();
      bgCtx.arc(sx, sy * 0.72, sr * ring * 0.75 + levels.mid * 18, 0, Math.PI * 2);
      bgCtx.strokeStyle = ring % 2 === 0 ? '#fb923c' : '#38bdf8';
      bgCtx.globalAlpha = 0.22 + levels.overall * 0.28;
      bgCtx.lineWidth = 1.6;
      bgCtx.stroke();
    }
    bgCtx.globalAlpha = 0.28;
    bgCtx.strokeStyle = '#0f172a';
    bgCtx.lineWidth = 4;
    const bars = 14;
    for (let i = 0; i <= bars; i++) {
      const gx = (i / bars) * bgW;
      const topY = bgH * (0.58 + Math.sin((i / bars) * Math.PI) * -0.14);
      bgCtx.beginPath();
      bgCtx.moveTo(gx, bgH);
      bgCtx.lineTo(gx, topY);
      bgCtx.stroke();
    }
    bgCtx.globalAlpha = 1;
  } else if (theme === 'innerspeaker') {
    // Innerspeaker-inspired Droste infinite concentric horizon frames
    for (let k = 0; k < 5; k++) {
      const scale = ((k + ((t * 0.28) % 1)) / 5);
      const fw = bgW * (0.2 + scale * 0.85);
      const fh = bgH * (0.2 + scale * 0.85);
      bgCtx.strokeStyle = k % 2 === 0 ? '#facc15' : '#34d399';
      bgCtx.globalAlpha = (1 - scale) * (0.35 + levels.overall * 0.35);
      bgCtx.lineWidth = 2;
      bgCtx.strokeRect((bgW - fw) * 0.5, (bgH - fh) * 0.5, fw, fh);
    }
    bgCtx.globalAlpha = 1;
  } else if (theme === 'slow_rush') {
    // The Slow Rush-inspired crimson/terracotta sand dunes + drifting dust motes
    for (let d = 0; d < 3; d++) {
      bgCtx.beginPath();
      const baseY = bgH * (0.62 + d * 0.11);
      bgCtx.moveTo(0, bgH);
      for (let i = 0; i <= 32; i++) {
        const u = i / 32;
        const y = baseY + Math.sin(u * 5 + t * (0.7 + d * 0.3) + d) * (22 + levels.bass * 30);
        bgCtx.lineTo(u * bgW, y);
      }
      bgCtx.lineTo(bgW, bgH);
      bgCtx.closePath();
      bgCtx.fillStyle = d === 0 ? 'rgba(249, 115, 22, 0.14)' : d === 1 ? 'rgba(239, 68, 68, 0.15)' : 'rgba(56, 189, 248, 0.1)';
      bgCtx.fill();
    }
  } else {
    // Orchid / Nangs cymatic harmonic rose curve
    const petals = 4 + (barChords[activeBar] || 0);
    bgCtx.beginPath();
    const steps = 120;
    for (let i = 0; i <= steps; i++) {
      const th = (i / steps) * Math.PI * 2;
      const rad = sr * (1.2 + 0.55 * Math.cos(petals * th + t * 1.4)) * (1 + levels.bass * 0.25);
      const px = sx + Math.cos(th + t * 0.25) * rad;
      const py = sy + Math.sin(th + t * 0.25) * rad;
      if (i === 0) bgCtx.moveTo(px, py);
      else bgCtx.lineTo(px, py);
    }
    bgCtx.closePath();
    bgCtx.strokeStyle = '#f472b6';
    bgCtx.globalAlpha = 0.36 + levels.overall * 0.4;
    bgCtx.lineWidth = 2.2;
    bgCtx.stroke();
    bgCtx.globalAlpha = 1;
  }

  requestAnimationFrame(renderBgVisualizer);
}

// XY Pad pointer interactions (mouse + touch parity)
let xyDragging = false;
function handleXYPointer(e) {
  const rect = xyPadEl.getBoundingClientRect();
  if (!rect.width || !rect.height) return;
  const x = (e.clientX - rect.left) / rect.width;
  const y = 1 - (e.clientY - rect.top) / rect.height;
  applyXY(x, y);
}

xyPadEl.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  beatAudio.unlock();
  xyDragging = true;
  xyPadEl.setPointerCapture?.(e.pointerId);
  handleXYPointer(e);
});
xyPadEl.addEventListener('pointermove', (e) => {
  if (!xyDragging) return;
  handleXYPointer(e);
});
xyPadEl.addEventListener('pointerup', () => { xyDragging = false; });
xyPadEl.addEventListener('pointercancel', () => { xyDragging = false; });
xyPadEl.addEventListener('keydown', (e) => {
  const step = 0.06;
  let nx = xyNorm.x;
  let ny = xyNorm.y;
  if (e.key === 'ArrowRight') nx += step;
  else if (e.key === 'ArrowLeft') nx -= step;
  else if (e.key === 'ArrowUp') ny += step;
  else if (e.key === 'ArrowDown') ny -= step;
  else return;
  e.preventDefault();
  beatAudio.unlock();
  applyXY(nx, ny);
});

btnFxCollapse.addEventListener('click', () => {
  const collapsed = fxDrawer.classList.toggle('is-collapsed');
  btnFxCollapse.textContent = collapsed ? '+' : '_';
});

btnPsychedelic.addEventListener('click', () => {
  beatAudio.unlock();
  setPsychedelicMode(!psychedelicMode);
});

voicingSelect.addEventListener('change', () => {
  activeVoicing = voicingSelect.value;
  beatAudio.setVoicing(activeVoicing);
  saveStudioState();
  beatAudio.playOrchidChord(barChords[activeBar] ?? 0);
});

synthModeSelect.addEventListener('change', () => {
  activeSynthMode = synthModeSelect.value;
  beatAudio.setSynthMode(activeSynthMode);
  saveStudioState();
  beatAudio.playOrchidChord(barChords[activeBar] ?? 0);
});

bassModeSelect.addEventListener('change', () => {
  activeBassMode = bassModeSelect.value;
  beatAudio.setBassMode(activeBassMode);
  saveStudioState();
  beatAudio.playTrack(4, 0, 0, barChords[activeBar]);
});

btnWashout.addEventListener('click', () => {
  beatAudio.unlock();
  washoutActive = !washoutActive;
  btnWashout.classList.toggle('is-active', washoutActive);
  applyXY(xyNorm.x, xyNorm.y);
});

btnSkip.addEventListener('click', () => {
  beatAudio.unlock();
  cdSkipActive = !cdSkipActive;
  cdSkipAnchorStep = previewPlaying ? previewStep : 0;
  btnSkip.classList.toggle('is-active', cdSkipActive);
});

btnSidechain.addEventListener('click', () => {
  sidechainActive = !sidechainActive;
  btnSidechain.classList.toggle('is-active', sidechainActive);
  beatAudio.setSidechain(sidechainActive);
  saveStudioState();
});

btnSongChain.addEventListener('click', () => {
  songChain = !songChain;
  renderBarTabs(previewPlaying ? previewBar : -1);
  if (!previewPlaying) btnPreview.textContent = songChain ? '🔊 Loop Song' : '🔊 Loop Bar';
  saveStudioState();
});

btnCopyBar.addEventListener('click', () => {
  const nextBar = (activeBar + 1) % SONG_BARS;
  songBars[nextBar] = cloneGrid(songBars[activeBar], STUDIO_TRACKS.length);
  barChords[nextBar] = barChords[activeBar];
  activeBar = nextBar;
  renderBarTabs(previewPlaying ? previewBar : -1);
  buildOrchidKeys();
  updateChordPill(activeBar);
  renderSequencer();
  saveStudioState();
});

btnFillBar4.addEventListener('click', () => {
  songBars[3][1][14] = 1;
  songBars[3][1][15] = 1;
  songBars[3][0][10] = 1;
  songBars[3][2][14] = 1;
  songBars[3][2][15] = 1;
  songBars[3][4][14] = 1;
  activeBar = 3;
  renderBarTabs(previewPlaying ? previewBar : -1);
  buildOrchidKeys();
  updateChordPill(activeBar);
  renderSequencer();
  saveStudioState();
});

btnPreview.addEventListener('click', () => (previewPlaying ? stopPreview() : startPreview()));
btnStart.addEventListener('click', startRun);
btnModeStudio.addEventListener('click', stopRun);
btnStopRun.addEventListener('click', stopRun);
document.getElementById('btn-replay-run').addEventListener('click', startRun);
document.getElementById('btn-res-studio').addEventListener('click', stopRun);

presetSelect.addEventListener('change', () => {
  const p = BEAT_PRESETS[presetSelect.value];
  if (!p) return;
  songBars = buildSongArrangement(p.grid, { fillBar4: Boolean(p.psychedelic) });
  barChords = [0, 1, 2, 3];
  activeBar = 0;
  bpm = p.bpm;
  swing = p.swing || 0;
  bpmSlider.value = String(bpm);
  bpmValEl.textContent = String(bpm);
  swingSlider.value = String(Math.round(swing * 100));
  swingValEl.textContent = `${Math.round(swing * 100)}%`;
  if (p.mood) setActiveMood(p.mood);
  if (p.voicing) {
    activeVoicing = p.voicing;
    voicingSelect.value = p.voicing;
    beatAudio.setVoicing(p.voicing);
  }
  if (p.synthMode) {
    activeSynthMode = p.synthMode;
    synthModeSelect.value = p.synthMode;
    beatAudio.setSynthMode(p.synthMode);
  }
  if (p.bassMode) {
    activeBassMode = p.bassMode;
    bassModeSelect.value = p.bassMode;
    beatAudio.setBassMode(p.bassMode);
  }
  setPsychedelicMode(Boolean(p.psychedelic));
  if (p.psychedelic && p.fx) {
    applyPresetFx(p.fx);
  }
  renderBarTabs(previewPlaying ? previewBar : -1);
  buildOrchidKeys();
  updateChordPill(activeBar);
  renderSequencer();
  saveStudioState();
  if (previewPlaying) startPreview(false);
});

bpmSlider.addEventListener('input', () => {
  bpm = Number(bpmSlider.value) || 120;
  bpmValEl.textContent = String(bpm);
  saveStudioState();
  if (previewPlaying) startPreview(true);
});

swingSlider.addEventListener('input', () => {
  swing = Math.max(0, Math.min(0.65, (Number(swingSlider.value) || 0) / 100));
  swingValEl.textContent = `${Math.round(swing * 100)}%`;
  saveStudioState();
});

document.getElementById('btn-random').addEventListener('click', () => {
  songBars[activeBar] = Array.from({ length: STUDIO_TRACKS.length }, (_, r) =>
    Array.from({ length: STEPS_PER_BAR }, (__, c) => {
      if (r === 0) return c % 4 === 0 || Math.random() < 0.18 ? 1 : 0;
      if (r === 1) return c % 8 === 4 || Math.random() < 0.14 ? 1 : 0;
      if (r === 4) return c % 4 === 0 || Math.random() < 0.28 ? 1 : 0;
      return Math.random() < 0.35 ? 1 : 0;
    })
  );
  renderSequencer();
  saveStudioState();
});

document.getElementById('btn-clear').addEventListener('click', () => {
  songBars[activeBar] = cloneGrid([], STUDIO_TRACKS.length);
  renderSequencer();
  saveStudioState();
});

btnShareSong?.addEventListener('click', async () => {
  const json = encodeSongPayload({
    songBars,
    barChords,
    bpm,
    swing,
    psychedelicMode,
    activeMood,
    activeVoicing,
    activeSynthMode,
    activeBassMode,
    xyNorm,
  });
  const b64 = btoa(unescape(encodeURIComponent(json))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const shareUrl = `${location.origin}${location.pathname}#song=${b64}`;
  try {
    history.replaceState(null, '', `#song=${b64}`);
    await navigator.clipboard?.writeText(shareUrl);
    btnShareSong.textContent = '✓ Copied!';
    setTimeout(() => { btnShareSong.textContent = '🔗 Share'; }, 1600);
  } catch (_) {
    btnShareSong.textContent = '✓ Link Ready';
    setTimeout(() => { btnShareSong.textContent = '🔗 Share'; }, 1600);
  }
});

btnExportWav?.addEventListener('click', async () => {
  btnExportWav.disabled = true;
  btnExportWav.textContent = '⏳ Rendering...';
  try {
    const barsToRender = songChain ? songBars : [getActiveGrid()];
    const chordsToRender = songChain ? barChords : [barChords[activeBar] ?? 0];
    const wavBlob = await beatAudio.exportSongWav({
      songBars: barsToRender,
      barChords: chordsToRender,
      bpm,
      swing,
      isAudibleFn: isTrackAudible,
      loops: songChain ? 2 : 4,
    });
    const url = URL.createObjectURL(wavBlob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `beatblox-${activeMood}-${bpm}bpm.wav`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
    btnExportWav.textContent = '✓ WAV Saved';
  } catch (_) {
    btnExportWav.textContent = '⚠ Export Err';
  } finally {
    setTimeout(() => {
      btnExportWav.disabled = false;
      btnExportWav.textContent = '⬇ WAV';
    }, 1500);
  }
});

const KEY_LANES = { KeyD: 0, KeyF: 1, KeyJ: 2, KeyK: 3, Digit1: 0, Digit2: 1, Digit3: 2, Digit4: 3 };
const ORCHID_DIGITS = { Digit1: 0, Digit2: 1, Digit3: 2, Digit4: 3 };
window.addEventListener('keydown', (e) => {
  if (e.repeat) return;
  if (e.code in KEY_LANES && runActive) {
    e.preventDefault();
    triggerLane(KEY_LANES[e.code]);
    return;
  }
  const tag = document.activeElement?.tagName;
  if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;
  if (!runActive && e.code === 'Space') {
    e.preventDefault();
    previewPlaying ? stopPreview() : startPreview();
  } else if (!runActive && psychedelicMode && e.code in ORCHID_DIGITS) {
    e.preventDefault();
    beatAudio.unlock();
    const idx = ORCHID_DIGITS[e.code];
    const mood = MOOD_VOICINGS[activeMood] || MOOD_VOICINGS.currents_dream;
    chordPillEl.textContent = mood.chordNames[idx % mood.chordNames.length];
    beatAudio.playOrchidChord(idx);
  }
});

window.addEventListener('resize', resizeBgCanvas);
resizeBgCanvas();
loadStudioState();
bpmSlider.value = String(bpm);
bpmValEl.textContent = String(bpm);
swingSlider.value = String(Math.round(swing * 100));
swingValEl.textContent = `${Math.round(swing * 100)}%`;
voicingSelect.value = activeVoicing;
synthModeSelect.value = activeSynthMode;
bassModeSelect.value = activeBassMode;
btnSidechain.classList.toggle('is-active', sidechainActive);
beatAudio.setVoicing(activeVoicing);
beatAudio.setSynthMode(activeSynthMode);
beatAudio.setBassMode(activeBassMode);
beatAudio.setSidechain(sidechainActive);
buildStepHeader();
buildMoodButtons();
setActiveMood(activeMood);
setPsychedelicMode(psychedelicMode);
applyXY(xyNorm.x, xyNorm.y);
renderBarTabs();
renderSequencer();
buildLanePads();
requestAnimationFrame(renderBgVisualizer);
