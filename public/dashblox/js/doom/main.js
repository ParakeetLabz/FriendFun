// DOOMBLOX main bootstrap: session/platform integration, triple-input controls, game loop, payouts, and telemetry.
import {
  requireSession,
  getEquipped,
  getUpgrades,
  addCoins,
  awardXp,
  updateChallengeProgress,
  recordWorldPlayed,
  completeStarterStep,
  checkAutoBadges,
  unlockBadge,
} from '../auth.js';
import { getPetPerks } from '../catalog.js';
import { submitLeaderboardScore } from '../supabase.js';
import { createMultiplayer } from '../core/multiplayer.js';
import { PLAYER_DEFAULTS, SCORING } from './constants.js';
import { DoomSimulation } from './simulation.js';
import { DoomRenderer } from './renderer.js';
import {
  doomSfx,
  unlockAudio,
  startMusic,
  stopMusic,
  setCombatIntensity,
} from './audio.js';
import { DoomHud } from './hud.js';

const TOUCH_AIM_SENS = 0.0065;

function readLocalBest(username) {
  try {
    const raw = localStorage.getItem(`bv_doom_best_${username}`);
    if (!raw) return 0;
    const n = Number(raw);
    if (Number.isFinite(n) && n >= 0) {
      return Math.min(SCORING.maxScore, Math.floor(n));
    }
    localStorage.setItem(`bv_doom_best_${username}`, '0');
    return 0;
  } catch {
    return 0;
  }
}

function writeLocalBest(username, score) {
  const prev = readLocalBest(username);
  const clean = Number.isFinite(score) && score >= 0
    ? Math.min(SCORING.maxScore, Math.floor(score))
    : 0;
  const next = Math.max(prev, clean);
  try {
    localStorage.setItem(`bv_doom_best_${username}`, String(next));
  } catch { /* ignore */ }
  return next;
}

function boot() {
  const session = requireSession();
  if (!session) return;

  const uname = session.username;
  recordWorldPlayed(uname, 'doom', 'DOOMBLOX', 'doom.html');
  completeStarterStep(uname, 'play_game');

  const equipped = getEquipped(uname);
  const petPerks = getPetPerks(equipped);
  const upgrades = getUpgrades(uname);

  // Mount DashBlox social dock (collapsed by default)
  try {
    createMultiplayer({
      roomId: 'doom-arena',
      scene: null,
      session,
      equipped,
      enableSocialHud: true,
    });
  } catch { /* ignore offline/stubbed social errors */ }

  // Touch capability detection
  const isTouchDevice =
    'ontouchstart' in window ||
    (navigator.maxTouchPoints || 0) > 0 ||
    Boolean(window.matchMedia?.('(pointer: coarse)')?.matches);
  if (isTouchDevice) {
    document.body.classList.add('touch-enabled');
  }

  const canvas = document.getElementById('game-canvas');
  const loadingEl = document.getElementById('loading');
  const btnPause = document.getElementById('btn-pause');
  const btnMute = document.getElementById('btn-mute');
  const btnAutomapToggle = document.getElementById('btn-automap-toggle');
  const btnStartEndless = document.getElementById('btn-start-endless');
  const btnStartDaily = document.getElementById('btn-start-daily');
  const btnResume = document.getElementById('btn-resume');
  const btnRestartPause = document.getElementById('btn-restart-pause');
  const btnPlayAgain = document.getElementById('btn-play-again');
  const modCardEls = Array.from(document.querySelectorAll('#draft-modal .mod-card'));

  const sim = new DoomSimulation({ mode: 'endless', petPerks, upgrades });
  const renderer = new DoomRenderer({ canvas });
  const hud = new DoomHud();

  let ready = false;
  let fps = 0;
  let currentMode = 'endless';
  let builtSectorNum = 0;
  let runSubmitted = false;
  let draftPicking = false;
  let needsStaticRender = false;
  let lastTs = performance.now();

  function applySoftwareScale() {
    if (renderer.softwareWebGL && renderer.renderer?.setDrawingBufferSize) {
      const w = Math.max(1, Math.floor(window.innerWidth || 1280));
      const h = Math.max(1, Math.floor(window.innerHeight || 720));
      renderer.renderer.setDrawingBufferSize(w, h, 0.4);
    }
  }

  function buildCurrentSector() {
    const sectorData = sim.getSectorData();
    renderer.buildSector(sectorData);
    applySoftwareScale();
    builtSectorNum = sectorData.sectorNum;
  }

  // Build Sector 1 backdrop for title screen immediately
  try {
    buildCurrentSector();
    renderer.sync(sim.getSnapshot(), [], 1 / 60);
    renderer.render();
    hud.setPersonalBest(readLocalBest(uname));
    hud.update(sim.getSnapshot(), [], 1 / 60);
  } catch (err) {
    console.error('[DOOMBLOX] Sector init warning:', err);
  } finally {
    if (loadingEl) {
      loadingEl.classList.add('hide');
      loadingEl.setAttribute('aria-hidden', 'true');
      loadingEl.style.display = 'none';
    }
    ready = true;
  }

  // Read-only telemetry snapshot for automated inspection
  window.__DOOMBLOX__ = Object.freeze({
    getSnapshot: () => sim.getSnapshot(),
    isReady: () => ready,
    getStats: () => ({ fps, ...renderer.getStats() }),
  });

  window.addEventListener('resize', () => {
    renderer.resize(window.innerWidth, window.innerHeight);
    applySoftwareScale();
    needsStaticRender = true;
  });

  // Audio Mute UI Sync
  function syncMuteUi() {
    const muted = doomSfx.isMuted();
    if (btnMute) {
      btnMute.textContent = muted ? '🔇' : '🔊';
      btnMute.setAttribute('aria-pressed', muted ? 'true' : 'false');
      btnMute.classList.toggle('on', muted);
    }
  }
  syncMuteUi();

  function toggleAudioMute() {
    unlockAudio();
    doomSfx.toggleMute();
    syncMuteUi();
  }

  function exitPointerLock() {
    try {
      if (document.pointerLockElement) {
        document.exitPointerLock?.();
      }
    } catch { /* ignore */ }
  }

  // Input State
  const heldKeys = new Set();
  const keyDownAt = new Map();
  const releasedKeyMs = new Map();
  let mouseFire = false;
  let mouseDash = false;
  let mouseDragLooking = false;
  let pendingYawDelta = 0;
  let pendingPitchDelta = 0;
  let pendingSwitchSlot = 0;

  // Touch State
  let touchMoveId = null;
  let touchAimId = null;
  let touchAimLastX = 0;
  let touchAimLastY = 0;
  let touchMoveForward = 0;
  let touchMoveStrafe = 0;
  let touchFire = false;
  let touchJump = false;
  let touchDashQueued = false;

  const touchMovePad = document.getElementById('touch-move-pad');
  const touchMoveKnob = document.getElementById('touch-move-knob');
  const touchAimPad = document.getElementById('touch-aim-pad');
  const touchAimKnob = document.getElementById('touch-aim-knob');
  const touchFireBtn = document.getElementById('touch-fire');
  const touchDashBtn = document.getElementById('touch-dash');
  const touchJumpBtn = document.getElementById('touch-jump');
  const touchNextWeaponBtn = document.getElementById('touch-next-weapon');

  function resetTouchState() {
    touchMoveId = null;
    touchAimId = null;
    touchMoveForward = 0;
    touchMoveStrafe = 0;
    touchFire = false;
    touchJump = false;
    touchDashQueued = false;
    if (touchMoveKnob) touchMoveKnob.style.transform = '';
    if (touchAimKnob) touchAimKnob.style.transform = '';
    touchFireBtn?.classList.remove('active');
    touchDashBtn?.classList.remove('active');
    touchJumpBtn?.classList.remove('active');
    touchNextWeaponBtn?.classList.remove('active');
  }

  function clearInputs() {
    heldKeys.clear();
    keyDownAt.clear();
    releasedKeyMs.clear();
    mouseFire = false;
    mouseDash = false;
    mouseDragLooking = false;
    pendingYawDelta = 0;
    pendingPitchDelta = 0;
    pendingSwitchSlot = 0;
    resetTouchState();
  }

  function cycleWeapon(dir = 1) {
    const snap = sim.getSnapshot();
    const unlocked = snap.player?.weaponsUnlocked || [true, true, true, true, true];
    const current = snap.player?.activeSlot || 2;
    for (let step = 1; step <= 5; step++) {
      const candidate = ((current - 1 + dir * step + 5) % 5) + 1;
      if (unlocked[candidate - 1]) {
        pendingSwitchSlot = candidate;
        return;
      }
    }
  }

  // Platform Payouts & Events
  function awardCoinChunks(amount) {
    let remaining = Math.max(0, Math.floor(Number(amount) || 0));
    while (remaining > 0) {
      const chunk = Math.min(SCORING.maxCoinPayoutPerSync, remaining);
      addCoins(uname, chunk, { source: 'doom', applyPetPerk: false });
      updateChallengeProgress(uname, 'coins', chunk);
      remaining -= chunk;
    }
  }

  function handleEvents(events, snap) {
    if (!Array.isArray(events) || events.length === 0) return;
    for (const ev of events) {
      if (!ev || !ev.type) continue;
      doomSfx.playEvent(ev);

      if (ev.type === 'kill') {
        updateChallengeProgress(uname, 'bot_kos', 1);
        if (ev.coins > 0) awardCoinChunks(ev.coins);
        if (ev.xp > 0) awardXp(uname, ev.xp);
      } else if (ev.type === 'sector_clear') {
        if (ev.coins > 0) awardCoinChunks(ev.coins);
        if (ev.xp > 0) awardXp(uname, ev.xp);
        if (ev.sectorNum >= 2) checkAutoBadges(uname, { firstWin: true });
        if (ev.sectorNum >= 3) unlockBadge(uname, 'doom_slayer');
        const best = writeLocalBest(uname, snap?.score ?? 0);
        hud.setPersonalBest(best);
      } else if (ev.type === 'boss_defeat') {
        unlockBadge(uname, 'doom_slayer');
        checkAutoBadges(uname, { firstWin: true });
      } else if (ev.type === 'game_over') {
        if (!runSubmitted) {
          runSubmitted = true;
          const rawScore = ev.score ?? snap?.score ?? 0;
          const finalScore = Math.min(SCORING.maxScore, Math.max(0, Math.floor(rawScore)));
          const best = writeLocalBest(uname, finalScore);
          hud.setPersonalBest(best);
          submitLeaderboardScore('doom', finalScore, null, session);
        }
        exitPointerLock();
        clearInputs();
        setCombatIntensity(0.2);
      }
    }
  }

  // Run Start / Restart / Pause
  function startNewRun(mode) {
    unlockAudio();
    currentMode = mode === 'daily' ? 'daily' : 'endless';
    runSubmitted = false;
    draftPicking = false;
    clearInputs();
    const snap = sim.startRun({
      mode: currentMode,
      newSeed: currentMode === 'endless',
      petPerks,
      upgrades,
    });
    buildCurrentSector();
    renderer.sync(snap, [], 1 / 60);
    renderer.render();
    hud.reset();
    hud.announceSector(snap);
    hud.update(snap, [], 1 / 60);
    lastTs = performance.now();
    startMusic({ intensity: 0.35 });
    canvas?.focus?.({ preventScroll: true });
  }

  function restartCurrentRun() {
    unlockAudio();
    runSubmitted = false;
    draftPicking = false;
    clearInputs();
    const snap = sim.restartRun({
      mode: currentMode,
      newSeed: currentMode === 'endless',
      petPerks,
      upgrades,
    });
    buildCurrentSector();
    renderer.sync(snap, [], 1 / 60);
    renderer.render();
    hud.reset();
    hud.announceSector(snap);
    hud.update(snap, [], 1 / 60);
    lastTs = performance.now();
    startMusic({ intensity: 0.35 });
    canvas?.focus?.({ preventScroll: true });
  }

  function pauseGame() {
    if (sim.status !== 'playing') return;
    sim.setPaused(true);
    clearInputs();
    exitPointerLock();
    setCombatIntensity(0.15);
    hud.update(sim.getSnapshot(), [], 0);
  }

  function resumeGame() {
    if (sim.status !== 'paused') return;
    unlockAudio();
    sim.setPaused(false);
    lastTs = performance.now();
    hud.update(sim.getSnapshot(), [], 0);
    canvas?.focus?.({ preventScroll: true });
  }

  // Button Listeners
  btnStartEndless?.addEventListener('click', () => startNewRun('endless'));
  btnStartDaily?.addEventListener('click', () => startNewRun('daily'));
  btnResume?.addEventListener('click', () => resumeGame());
  btnRestartPause?.addEventListener('click', () => restartCurrentRun());
  btnPlayAgain?.addEventListener('click', () => restartCurrentRun());
  btnMute?.addEventListener('click', () => {
    toggleAudioMute();
    btnMute.blur();
  });
  btnAutomapToggle?.addEventListener('click', () => {
    hud.toggleAutomap();
    hud._forceCanvasRedraw = true;
    hud.update(sim.getSnapshot(), [], 0);
    btnAutomapToggle.blur();
  });
  btnPause?.addEventListener('click', () => {
    if (sim.status === 'playing') pauseGame();
    else if (sim.status === 'paused') resumeGame();
    btnPause.blur();
  });

  // Cyber Mod Draft Cards (with double-click guard)
  for (const card of modCardEls) {
    card.addEventListener('click', () => {
      if (draftPicking || sim.status !== 'draft') return;
      const idx = Number(card.dataset.modIdx);
      if (!Number.isInteger(idx) || idx < 0 || idx > 2) return;
      draftPicking = true;
      for (const el of modCardEls) el.disabled = true;
      try {
        unlockAudio();
        const events = sim.step(1 / 60, { useModChoice: idx });
        const snap = sim.getSnapshot();
        if (snap.sectorNum !== builtSectorNum) {
          buildCurrentSector();
        }
        handleEvents(events, snap);
        renderer.sync(snap, events, 1 / 60);
        renderer.render();
        hud.announceSector(snap);
        hud.update(snap, events, 1 / 60);
        lastTs = performance.now();
        canvas?.focus?.({ preventScroll: true });
      } finally {
        draftPicking = false;
        for (const el of modCardEls) el.disabled = false;
      }
    });
  }

  // Keyboard Listeners
  window.addEventListener('keydown', (e) => {
    unlockAudio();

    if (e.code === 'Tab') {
      e.preventDefault();
      if (!e.repeat) hud.toggleAutomap();
      return;
    }
    if (e.code === 'KeyM' && !e.repeat) {
      toggleAudioMute();
      return;
    }
    if ((e.code === 'KeyP' || e.code === 'Escape') && !e.repeat) {
      if (sim.status === 'playing') {
        pauseGame();
      } else if (sim.status === 'paused') {
        resumeGame();
      }
      return;
    }

    if (sim.status !== 'playing') return;

    if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'ArrowDown' || e.code === 'ArrowLeft' || e.code === 'ArrowRight') {
      e.preventDefault();
    }

    // Weapon slots 1..5 strictly (ignore 0, 6..9)
    if (!e.repeat && e.code.startsWith('Digit')) {
      const n = Number(e.code.slice(5));
      if (Number.isInteger(n) && n >= 1 && n <= 5) {
        pendingSwitchSlot = n;
      }
    }

    if (!heldKeys.has(e.code)) {
      heldKeys.add(e.code);
      keyDownAt.set(e.code, performance.now());
    }
  });

  window.addEventListener('keyup', (e) => {
    if (heldKeys.has(e.code)) {
      const downTs = keyDownAt.get(e.code) ?? lastTs;
      const startTs = Math.max(lastTs, downTs);
      const ms = Math.max(0, performance.now() - startTs);
      if (ms > 0) {
        releasedKeyMs.set(e.code, (releasedKeyMs.get(e.code) || 0) + ms);
      }
      keyDownAt.delete(e.code);
      heldKeys.delete(e.code);
    }
  });

  // Mouse & Pointer Lock Listeners
  canvas?.addEventListener('mousedown', (e) => {
    unlockAudio();
    if (sim.status !== 'playing') return;
    canvas.focus({ preventScroll: true });
    if (e.button === 0) {
      mouseFire = true;
      mouseDragLooking = true;
      if (document.pointerLockElement !== canvas) {
        try {
          const p = canvas.requestPointerLock?.();
          if (p && typeof p.catch === 'function') p.catch(() => {});
        } catch { /* ignore */ }
      }
    } else if (e.button === 2) {
      mouseDash = true;
    }
  });

  canvas?.addEventListener('contextmenu', (e) => {
    e.preventDefault();
  });

  window.addEventListener('mouseup', (e) => {
    if (e.button === 0) {
      mouseFire = false;
      mouseDragLooking = false;
    } else if (e.button === 2) {
      mouseDash = false;
    }
  });

  document.addEventListener('mousemove', (e) => {
    if (sim.status !== 'playing') return;
    if (document.pointerLockElement === canvas || mouseDragLooking || (e.buttons & 1)) {
      pendingYawDelta -= (e.movementX || 0) * PLAYER_DEFAULTS.mouseSensitivity;
      pendingPitchDelta -= (e.movementY || 0) * PLAYER_DEFAULTS.mouseSensitivity;
    }
  });

  canvas?.addEventListener('wheel', (e) => {
    if (sim.status !== 'playing') return;
    e.preventDefault();
    if (e.deltaY === 0) return;
    cycleWeapon(e.deltaY > 0 ? 1 : -1);
  }, { passive: false });

  // Auto-pause on blur / hidden tab (never on pointerlockchange -> null)
  window.addEventListener('blur', () => {
    clearInputs();
    if (sim.status === 'playing') pauseGame();
  });

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      clearInputs();
      if (sim.status === 'playing') pauseGame();
    }
  });

  // Mobile Dual-Zone Touch Controls ({ passive: false })
  function updateMoveTouch(touch) {
    if (!touchMovePad) return;
    const rect = touchMovePad.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const maxR = Math.max(20, rect.width * 0.42);
    const dx = touch.clientX - cx;
    const dy = touch.clientY - cy;
    const dist = Math.hypot(dx, dy);
    const clamped = dist > maxR ? maxR / dist : 1;
    const nx = (dx * clamped) / maxR;
    const ny = (dy * clamped) / maxR;
    touchMoveStrafe = Math.max(-1, Math.min(1, nx));
    touchMoveForward = Math.max(-1, Math.min(1, -ny));
    if (touchMoveKnob) {
      touchMoveKnob.style.transform = `translate(${(nx * 24).toFixed(1)}px, ${(ny * 24).toFixed(1)}px)`;
    }
  }

  touchMovePad?.addEventListener('touchstart', (e) => {
    e.preventDefault();
    unlockAudio();
    if (touchMoveId === null && e.changedTouches.length > 0) {
      const t = e.changedTouches[0];
      touchMoveId = t.identifier;
      updateMoveTouch(t);
    }
  }, { passive: false });

  touchMovePad?.addEventListener('touchmove', (e) => {
    e.preventDefault();
    for (const t of e.changedTouches) {
      if (t.identifier === touchMoveId) {
        updateMoveTouch(t);
        break;
      }
    }
  }, { passive: false });

  const endMoveTouch = (e) => {
    e.preventDefault();
    if (e.touches.length === 0) {
      touchMoveId = null;
      touchMoveForward = 0;
      touchMoveStrafe = 0;
      if (touchMoveKnob) touchMoveKnob.style.transform = '';
      return;
    }
    for (const t of e.changedTouches) {
      if (t.identifier === touchMoveId) {
        touchMoveId = null;
        touchMoveForward = 0;
        touchMoveStrafe = 0;
        if (touchMoveKnob) touchMoveKnob.style.transform = '';
        break;
      }
    }
  };
  touchMovePad?.addEventListener('touchend', endMoveTouch, { passive: false });
  touchMovePad?.addEventListener('touchcancel', endMoveTouch, { passive: false });

  touchAimPad?.addEventListener('touchstart', (e) => {
    e.preventDefault();
    unlockAudio();
    if (touchAimId === null && e.changedTouches.length > 0) {
      const t = e.changedTouches[0];
      touchAimId = t.identifier;
      touchAimLastX = t.clientX;
      touchAimLastY = t.clientY;
    }
  }, { passive: false });

  touchAimPad?.addEventListener('touchmove', (e) => {
    e.preventDefault();
    for (const t of e.changedTouches) {
      if (t.identifier === touchAimId) {
        const dx = t.clientX - touchAimLastX;
        const dy = t.clientY - touchAimLastY;
        touchAimLastX = t.clientX;
        touchAimLastY = t.clientY;
        pendingYawDelta -= dx * TOUCH_AIM_SENS;
        pendingPitchDelta -= dy * TOUCH_AIM_SENS;
        if (touchAimKnob) {
          const kx = Math.max(-18, Math.min(18, dx * 0.8));
          const ky = Math.max(-18, Math.min(18, dy * 0.8));
          touchAimKnob.style.transform = `translate(${kx.toFixed(1)}px, ${ky.toFixed(1)}px)`;
        }
        break;
      }
    }
  }, { passive: false });

  const endAimTouch = (e) => {
    e.preventDefault();
    if (e.touches.length === 0) {
      touchAimId = null;
      if (touchAimKnob) touchAimKnob.style.transform = '';
      return;
    }
    for (const t of e.changedTouches) {
      if (t.identifier === touchAimId) {
        touchAimId = null;
        if (touchAimKnob) touchAimKnob.style.transform = '';
        break;
      }
    }
  };
  touchAimPad?.addEventListener('touchend', endAimTouch, { passive: false });
  touchAimPad?.addEventListener('touchcancel', endAimTouch, { passive: false });

  touchFireBtn?.addEventListener('touchstart', (e) => {
    e.preventDefault();
    unlockAudio();
    touchFire = true;
    touchFireBtn.classList.add('active');
  }, { passive: false });
  const endFireTouch = (e) => {
    e.preventDefault();
    touchFire = false;
    touchFireBtn?.classList.remove('active');
  };
  touchFireBtn?.addEventListener('touchend', endFireTouch, { passive: false });
  touchFireBtn?.addEventListener('touchcancel', endFireTouch, { passive: false });

  touchJumpBtn?.addEventListener('touchstart', (e) => {
    e.preventDefault();
    unlockAudio();
    touchJump = true;
    touchJumpBtn.classList.add('active');
  }, { passive: false });
  const endJumpTouch = (e) => {
    e.preventDefault();
    touchJump = false;
    touchJumpBtn?.classList.remove('active');
  };
  touchJumpBtn?.addEventListener('touchend', endJumpTouch, { passive: false });
  touchJumpBtn?.addEventListener('touchcancel', endJumpTouch, { passive: false });

  touchDashBtn?.addEventListener('touchstart', (e) => {
    e.preventDefault();
    unlockAudio();
    touchDashQueued = true;
    touchDashBtn.classList.add('active');
  }, { passive: false });
  const endDashTouch = (e) => {
    e.preventDefault();
    touchDashBtn?.classList.remove('active');
  };
  touchDashBtn?.addEventListener('touchend', endDashTouch, { passive: false });
  touchDashBtn?.addEventListener('touchcancel', endDashTouch, { passive: false });

  touchNextWeaponBtn?.addEventListener('touchstart', (e) => {
    e.preventDefault();
    unlockAudio();
    cycleWeapon(1);
    touchNextWeaponBtn.classList.add('active');
  }, { passive: false });
  const endNextWepTouch = (e) => {
    e.preventDefault();
    touchNextWeaponBtn?.classList.remove('active');
  };
  touchNextWeaponBtn?.addEventListener('touchend', endNextWepTouch, { passive: false });
  touchNextWeaponBtn?.addEventListener('touchcancel', endNextWepTouch, { passive: false });

  // Main Animation Loop
  lastTs = performance.now();
  function scheduleNextFrame() {
    if (renderer.softwareWebGL) {
      const delay = sim.status === 'playing' ? 16 : 45;
      setTimeout(() => requestAnimationFrame(frame), delay);
    } else {
      requestAnimationFrame(frame);
    }
  }

  function frame(now) {
    try {

    const rawDt = Math.max(0.0001, (now - lastTs) / 1000);
    lastTs = now;
    const dt = Math.min(0.2, rawDt);

    if (document.hidden) return;

    if (sim.status !== 'playing') {
      releasedKeyMs.clear();
      if (needsStaticRender) {
        needsStaticRender = false;
        const snap = sim.getSnapshot();
        renderer.sync(snap, [], 0);
        renderer.render();
        hud.update(snap, [], 0);
      } else if (hud.bannerTimer > 0 || hud.hitmarkerTimer > 0 || hud.damageTimer > 0) {
        hud._updateTransientOverlays(Math.min(0.05, rawDt));
      }
      return;
    }

    const instFps = Math.min(240, 1 / rawDt);
    fps = fps === 0 ? Math.round(instFps) : Math.round(fps * 0.85 + instFps * 0.15);

    const prevStatus = sim.status;
    let events = [];

    const keyAxisWeight = (code) => {
      if (heldKeys.has(code)) return 1;
      const ms = releasedKeyMs.get(code) || 0;
      return ms > 0 ? Math.min(1, ms / (dt * 1000)) : 0;
    };
    const keyTurnSec = (code) => {
      if (heldKeys.has(code)) return dt;
      const ms = releasedKeyMs.get(code) || 0;
      return ms > 0 ? Math.min(dt, ms / 1000) : 0;
    };
    const keyTappedOrHeld = (code) => heldKeys.has(code) || (releasedKeyMs.get(code) || 0) > 0;

    const fwd =
      Math.max(keyAxisWeight('KeyW'), keyAxisWeight('ArrowUp')) -
      Math.max(keyAxisWeight('KeyS'), keyAxisWeight('ArrowDown')) +
      touchMoveForward;
    const strafe =
      keyAxisWeight('KeyD') -
      keyAxisWeight('KeyA') +
      touchMoveStrafe;

    let yawDelta = pendingYawDelta;
    const leftTurnSec = Math.max(keyTurnSec('ArrowLeft'), keyTurnSec('KeyQ'));
    const rightTurnSec = Math.max(keyTurnSec('ArrowRight'), keyTurnSec('KeyE'));
    if (leftTurnSec > 0) {
      yawDelta += PLAYER_DEFAULTS.turnSpeedKey * leftTurnSec;
    }
    if (rightTurnSec > 0) {
      yawDelta -= PLAYER_DEFAULTS.turnSpeedKey * rightTurnSec;
    }

    const pitchDelta = pendingPitchDelta;
    pendingYawDelta = 0;
    pendingPitchDelta = 0;

    const activeTag = document.activeElement?.tagName;
    const enterFiring =
      keyTappedOrHeld('Enter') &&
      activeTag !== 'BUTTON' &&
      activeTag !== 'A';

    const baseFwd = Math.max(-1, Math.min(1, fwd));
    const baseStrafe = Math.max(-1, Math.min(1, strafe));
    const baseFire = mouseFire || touchFire || keyTappedOrHeld('KeyF') || enterFiring;
    const baseDash = mouseDash || touchDashQueued || keyTappedOrHeld('ShiftLeft') || keyTappedOrHeld('ShiftRight');
    const baseJump = touchJump || keyTappedOrHeld('Space');
    const baseSwitch = pendingSwitchSlot;
    pendingSwitchSlot = 0;
    touchDashQueued = false;
    releasedKeyMs.clear();

    let remaining = dt;
    let firstSub = true;
    while (remaining > 0.0001 && sim.status === 'playing') {
      const subDt = Math.min(0.05, remaining);
      remaining -= subDt;
      const subEvents = sim.step(subDt, {
        moveForward: baseFwd,
        moveStrafe: baseStrafe,
        yawDelta: firstSub ? yawDelta : 0,
        pitchDelta: firstSub ? pitchDelta : 0,
        fire: baseFire,
        switchSlot: firstSub ? baseSwitch : 0,
        dash: firstSub ? baseDash : false,
        jump: firstSub ? baseJump : false,
      });
      firstSub = false;
      if (subEvents.length > 0) {
        events.push(...subEvents);
      }
    }

    const snap = sim.getSnapshot();

    if (snap.sectorNum !== builtSectorNum) {
      buildCurrentSector();
    }

    if (events.length > 0) {
      handleEvents(events, snap);
    }

    if (prevStatus === 'playing' && (snap.status === 'draft' || snap.status === 'paused' || snap.status === 'gameover')) {
      exitPointerLock();
      clearInputs();
    }

    if (snap.status === 'playing') {
      const intensity = snap.boss
        ? 0.95
        : Math.min(0.85, 0.25 + (snap.enemies?.length || 0) * 0.05 + ((snap.combo || 1) - 1) * 0.06);
      setCombatIntensity(intensity);
    } else if (snap.status === 'draft') {
      setCombatIntensity(0.2);
    }

    needsStaticRender = false;
    renderer.sync(snap, events, dt);
    renderer.render();
    hud.update(snap, events, dt);
    } finally {
      scheduleNextFrame();
    }
  }

  scheduleNextFrame();

  window.addEventListener('pagehide', () => {
    stopMusic();
  });
}

try {
  boot();
} catch (err) {
  console.error('[DOOMBLOX] Boot error:', err);
  const loadingEl = document.getElementById('loading');
  if (loadingEl) {
    loadingEl.classList.add('hide');
    loadingEl.style.display = 'none';
  }
}
