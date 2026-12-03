// Seasonal Obbys 3D — Spring Blossom, Summer Beach, Autumn Harvest & Winter Frost
import * as THREE from 'three';
import { createEngine } from '../core/engine.js';
import { createControls } from '../game/controls.js';
import { createAvatar } from '../game/avatar.js';
import { createMultiplayer } from '../core/multiplayer.js';
import {
  requireSession,
  getEquipped,
  getCoins,
  recordWorldPlayed,
  addCoins,
  awardXp,
  checkAutoBadges,
  updateChallengeProgress,
} from '../auth.js';
import { submitLeaderboardScore } from '../supabase.js';
import { sfx, hapticPattern, toggleMute, isMuted, startRetroArcadeMusic, stopRetroArcadeMusic } from '../core/audio.js';

const SEASONS = {
  spring: {
    label: '🌸 SPRING BLOSSOM',
    sky: '#1a1033',
    grid: '#f472b6',
    padA: '#ec4899',
    padB: '#22c55e',
    sweeper: '#f43f5e',
    finish: '#fde047',
    drag: 10.0,
    sweeperSpeed: 1.9,
  },
  summer: {
    label: '☀️ SUMMER BEACH',
    sky: '#0c2d48',
    grid: '#38bdf8',
    padA: '#eab308',
    padB: '#06b6d4',
    sweeper: '#f97316',
    finish: '#facc15',
    drag: 10.0,
    sweeperSpeed: 2.3,
  },
  autumn: {
    label: '🍂 AUTUMN HARVEST',
    sky: '#27120b',
    grid: '#fb923c',
    padA: '#ea580c',
    padB: '#b45309',
    sweeper: '#dc2626',
    finish: '#fde047',
    drag: 10.0,
    sweeperSpeed: 2.5,
  },
  winter: {
    label: '❄️ WINTER FROST',
    sky: '#071426',
    grid: '#7dd3fc',
    padA: '#0284c7',
    padB: '#38bdf8',
    sweeper: '#e0f2fe',
    finish: '#fde047',
    drag: 2.6, // Slippery ice!
    sweeperSpeed: 2.4,
  },
};

function detectCurrentSeason() {
  const m = new Date().getMonth(); // 0..11
  if (m >= 2 && m <= 4) return 'spring';
  if (m >= 5 && m <= 7) return 'summer';
  if (m >= 8 && m <= 10) return 'autumn';
  return 'winter';
}

const user = requireSession();
if (user) {
  const equipped = getEquipped(user.username);
  const displayName = user.displayName || user.username;

  const hudSeason = document.getElementById('hud-season');
  const hudStage = document.getElementById('hud-stage');
  const hudFalls = document.getElementById('hud-falls');
  const hudTimer = document.getElementById('hud-timer');
  const toastsEl = document.getElementById('seas-toasts');
  const startOverlay = document.getElementById('start-overlay');
  const overOverlay = document.getElementById('over-overlay');
  const overDesc = document.getElementById('over-desc');
  const btnStart = document.getElementById('btn-start');
  const btnAgain = document.getElementById('btn-again');
  const btnMute = document.getElementById('btn-mute');

  let activeSeasonKey = detectCurrentSeason();

  function syncSeasonButtons() {
    document.querySelectorAll('.season-btn').forEach((btn) => {
      btn.classList.toggle('active', btn.getAttribute('data-season') === activeSeasonKey);
    });
  }
  syncSeasonButtons();

  document.querySelectorAll('.season-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      activeSeasonKey = btn.getAttribute('data-season') || 'winter';
      syncSeasonButtons();
      buildCourse(activeSeasonKey);
    });
  });

  function showToast(text) {
    if (!toastsEl) return;
    const el = document.createElement('div');
    el.className = 'seas-toast';
    el.textContent = String(text);
    toastsEl.appendChild(el);
    while (toastsEl.children.length > 3) toastsEl.firstChild.remove();
    setTimeout(() => el.remove(), 2500);
  }

  function syncMuteIcon() {
    if (btnMute) btnMute.textContent = isMuted() ? '🔇' : '🔊';
  }
  syncMuteIcon();
  btnMute?.addEventListener('click', () => {
    const muted = toggleMute();
    syncMuteIcon();
    if (!muted && running) startRetroArcadeMusic(152);
  });

  // --- Engine & Scene ---
  const engine = createEngine({
    canvasId: 'game-canvas',
    fov: 62,
    near: 0.25,
    far: 650,
    exposure: 1.08,
    shadows: true,
  });

  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight('#e0f2fe', '#0f172a', 1.0));
  const sun = new THREE.DirectionalLight('#fffbeb', 1.45);
  sun.position.set(35, 70, 30);
  sun.castShadow = true;
  scene.add(sun);

  const courseGroup = new THREE.Group();
  scene.add(courseGroup);

  let platforms = [];
  let sweepers = [];
  let finishPad = null;

  function buildCourse(seasonKey) {
    const cfg = SEASONS[seasonKey] || SEASONS.winter;
    scene.background = new THREE.Color(cfg.sky);
    scene.fog = new THREE.FogExp2(cfg.sky, 0.004);
    if (hudSeason) hudSeason.textContent = cfg.label;

    while (courseGroup.children.length) courseGroup.remove(courseGroup.children[0]);
    platforms = [];
    sweepers = [];

    const grid = new THREE.GridHelper(360, 42, cfg.grid, '#1e293b');
    grid.position.set(0, -18, -110);
    courseGroup.add(grid);

    const addPlat = (x, y, z, w, h, d, color, opts = {}) => {
      const mesh = new THREE.Mesh(
        new THREE.BoxGeometry(w, h, d),
        new THREE.MeshStandardMaterial({
          color,
          emissive: opts.emissive || color,
          emissiveIntensity: opts.emissive ? 0.35 : 0.12,
          roughness: seasonKey === 'winter' ? 0.15 : 0.5,
          metalness: 0.2,
        })
      );
      mesh.position.set(x, y - h / 2, z);
      mesh.receiveShadow = true;
      mesh.castShadow = true;
      courseGroup.add(mesh);
      const p = {
        x, y, z, w, h, d,
        baseX: x, baseY: y, baseZ: z,
        prevX: x, prevZ: z,
        mesh,
        move: opts.move || null,
        checkpoint: opts.checkpoint || 0,
      };
      platforms.push(p);
      return p;
    };

    // Stage 1: Start Plaza + Seasonal Hop Stones
    addPlat(0, 0, 4, 14, 1.5, 14, cfg.padA, { checkpoint: 1 });
    for (const [sx, sy, sz] of [[-3.5, 0.4, -9], [3.5, 0.8, -17], [-3.5, 1.2, -25], [0, 1.6, -33]]) {
      addPlat(sx, sy, sz, 4.8, 1.1, 4.8, cfg.padB);
    }

    // Stage 2: Spinning Seasonal Sweepers
    addPlat(0, 1.8, -44, 12, 1.4, 8, cfg.padA, { checkpoint: 2 });
    addPlat(0, 1.8, -58, 11.5, 1.4, 14, cfg.padB);
    for (const [cz, dir] of [[-54, 1], [-62, -1]]) {
      const bar = new THREE.Mesh(
        new THREE.BoxGeometry(10.8, 0.7, 0.8),
        new THREE.MeshStandardMaterial({ color: cfg.sweeper, emissive: cfg.sweeper, emissiveIntensity: 0.5 })
      );
      bar.position.set(0, 2.95, cz);
      courseGroup.add(bar);
      sweepers.push({ cx: 0, cy: 2.95, cz, len: 5.4, speed: cfg.sweeperSpeed * dir, angle: 0, mesh: bar });
    }

    // Stage 3: Moving Seasonal Sliders
    addPlat(0, 2.0, -72, 12, 1.4, 8, cfg.padA, { checkpoint: 3 });
    addPlat(0, 2.3, -84, 5.8, 1.1, 5.8, cfg.padB, { move: { amp: 6.5, speed: 1.5, phase: 0 } });
    addPlat(0, 2.7, -95, 5.8, 1.1, 5.8, cfg.padB, { move: { amp: 6.5, speed: 1.7, phase: Math.PI } });
    addPlat(0, 3.1, -106, 5.8, 1.1, 5.8, cfg.padB, { move: { amp: 6.5, speed: 1.85, phase: 1.2 } });

    // Stage 4: Narrow Seasonal Beams
    addPlat(0, 3.4, -118, 12, 1.4, 8, cfg.padA, { checkpoint: 4 });
    addPlat(-3.2, 3.6, -132, 2.3, 1.2, 16, cfg.padB);
    addPlat(3.2, 3.6, -132, 2.3, 1.2, 16, cfg.padB);
    addPlat(0, 4.0, -145, 5.5, 1.2, 6, cfg.padA);

    // Stage 5: Seasonal Summit Ascent & Trophy Pad
    addPlat(0, 4.4, -156, 12, 1.4, 8, cfg.padA, { checkpoint: 5 });
    addPlat(0, 5.8, -165, 6.5, 1.2, 5, cfg.padB);
    addPlat(0, 7.2, -173, 6.5, 1.2, 5, cfg.padB);
    finishPad = addPlat(0, 8.6, -186, 14, 1.6, 14, cfg.finish, { emissive: cfg.finish });
  }

  buildCourse(activeSeasonKey);

  // --- Avatar & Controls ---
  const avatar = createAvatar(displayName, { ...user, equipped });
  scene.add(avatar.group);

  const player = {
    pos: new THREE.Vector3(0, 0.5, 4),
    vel: new THREE.Vector3(),
    yaw: Math.PI,
    onGround: true,
    stage: 1,
    checkpointPos: new THREE.Vector3(0, 0.5, 4),
    falls: 0,
    standingPlatform: null,
  };

  const controls = createControls(engine.canvas, {
    showAction: false,
    showJump: true,
    showCameraReset: true,
  });
  controls.resetCamera(0, 0.3, 17);

  const mp = createMultiplayer({
    roomId: 'seasonal',
    scene,
    session: user,
    equipped,
    enableSocialHud: true,
  });

  let running = false;
  let finished = false;
  let runTime = 0;

  function startRun() {
    buildCourse(activeSeasonKey);
    running = true;
    finished = false;
    runTime = 0;
    player.stage = 1;
    player.falls = 0;
    player.checkpointPos.set(0, 0.5, 4);
    player.pos.copy(player.checkpointPos);
    player.vel.set(0, 0, 0);
    player.standingPlatform = null;
    if (hudStage) hudStage.textContent = '1 / 5';
    if (hudFalls) hudFalls.textContent = '0';
    if (hudTimer) hudTimer.textContent = '00:00.0';
    startOverlay.hidden = true;
    overOverlay.hidden = true;
    startRetroArcadeMusic(152);
  }

  function completeRun() {
    if (finished) return;
    finished = true;
    running = false;
    stopRetroArcadeMusic();
    sfx.win?.();
    hapticPattern?.([40, 30, 60]);

    const t = Number(runTime.toFixed(1));
    const score = Math.max(150, Math.round(5000 - t * 25 - player.falls * 40));
    addCoins(user.username, 70, { source: 'seasonal' });
    awardXp(user.username, 55);
    recordWorldPlayed(user.username, 'seasonal');
    updateChallengeProgress(user.username, 'seasonal', 1);
    checkAutoBadges(user.username, { coins: getCoins(user.username) });
    submitLeaderboardScore('seasonal', score, user.username, displayName).catch(() => {});

    overDesc.textContent = `${SEASONS[activeSeasonKey].label} cleared in ${t.toFixed(1)}s with ${player.falls} falls! Earned +70 DB & +55 XP!`;
    overOverlay.hidden = false;
  }

  btnStart?.addEventListener('click', startRun);
  btnAgain?.addEventListener('click', () => {
    overOverlay.hidden = true;
    startOverlay.hidden = false;
  });

  const moveDir = new THREE.Vector3();
  const camTarget = new THREE.Vector3();
  let lastTime = performance.now();
  let elapsed = 0;
  let paused = document.hidden;

  document.addEventListener('visibilitychange', () => {
    paused = document.hidden;
    if (paused) controls.clearInputs();
    else lastTime = performance.now();
  });

  function animateLoop(now) {
    requestAnimationFrame(animateLoop);
    if (paused) return;

    const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
    lastTime = now;
    elapsed += dt;

    for (const p of platforms) {
      p.prevX = p.x;
      p.prevZ = p.z;
      if (p.move) {
        p.x = p.baseX + Math.sin(elapsed * p.move.speed + p.move.phase) * p.move.amp;
        p.mesh.position.x = p.x;
      }
    }
    for (const s of sweepers) {
      s.angle += s.speed * dt;
      s.mesh.rotation.y = s.angle;
    }

    if (running) {
      runTime += dt;
      if (hudTimer) {
        const mins = Math.floor(runTime / 60);
        const secs = (runTime % 60).toFixed(1).padStart(4, '0');
        hudTimer.textContent = `${String(mins).padStart(2, '0')}:${secs}`;
      }

      if (player.onGround && player.standingPlatform) {
        player.pos.x += player.standingPlatform.x - player.standingPlatform.prevX;
        player.pos.z += player.standingPlatform.z - player.standingPlatform.prevZ;
      }

      const cfg = SEASONS[activeSeasonKey] || SEASONS.winter;
      controls.moveVector(moveDir);
      const hasMove = moveDir.lengthSq() > 0.01;
      const moveSpeed = controls.sprintHeld() ? 20.5 : 15.0;
      const accel = player.onGround ? (activeSeasonKey === 'winter' ? 5.5 : 14) : 6;
      if (hasMove) {
        player.vel.x += (moveDir.x * moveSpeed - player.vel.x) * (1 - Math.exp(-accel * dt));
        player.vel.z += (moveDir.z * moveSpeed - player.vel.z) * (1 - Math.exp(-accel * dt));
        const targetYaw = Math.atan2(moveDir.x, moveDir.z);
        let diff = targetYaw - player.yaw;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        player.yaw += diff * (1 - Math.exp(-12 * dt));
      } else {
        player.vel.x *= Math.exp(-cfg.drag * dt);
        player.vel.z *= Math.exp(-cfg.drag * dt);
      }

      player.vel.y -= 44 * dt;
      if (player.onGround && controls.jumpHeld()) {
        player.vel.y = 19.5;
        player.onGround = false;
        player.standingPlatform = null;
      }

      const prevY = player.pos.y;
      player.pos.addScaledVector(player.vel, dt);

      let landed = null;
      for (const p of platforms) {
        const hx = p.w / 2 + 0.55;
        const hz = p.d / 2 + 0.55;
        if (Math.abs(player.pos.x - p.x) <= hx && Math.abs(player.pos.z - p.z) <= hz) {
          if (prevY >= p.y - 0.65 && player.pos.y <= p.y + 0.15 && player.vel.y <= 0) {
            player.pos.y = p.y;
            player.vel.y = 0;
            player.onGround = true;
            landed = p;
            if (p.checkpoint && p.checkpoint > player.stage) {
              player.stage = p.checkpoint;
              player.checkpointPos.set(p.x, p.y + 0.4, p.z);
              if (hudStage) hudStage.textContent = `${player.stage} / 5`;
              sfx.checkpoint?.();
              showToast(`✅ Stage ${player.stage} Checkpoint!`);
            }
            if (p === finishPad) completeRun();
            break;
          }
        }
      }
      if (!landed) {
        player.onGround = false;
        player.standingPlatform = null;
      } else {
        player.standingPlatform = landed;
      }

      for (const s of sweepers) {
        const dx = player.pos.x - s.cx;
        const dz = player.pos.z - s.cz;
        const dist = Math.hypot(dx, dz);
        if (dist < s.len && Math.abs(player.pos.y - s.cy) < 1.05) {
          const barX = Math.cos(-s.angle);
          const barZ = Math.sin(-s.angle);
          if (Math.abs(dx * (-barZ) + dz * barX) < 0.9) {
            player.vel.y = 10;
            player.vel.x = (dx / Math.max(0.5, dist)) * 16;
            player.vel.z = (dz / Math.max(0.5, dist)) * 16;
            player.onGround = false;
          }
        }
      }

      if (player.pos.y < -12) {
        player.falls++;
        if (hudFalls) hudFalls.textContent = String(player.falls);
        player.pos.copy(player.checkpointPos);
        player.vel.set(0, 0, 0);
        showToast(`💨 Respawned at Stage ${player.stage}`);
      }
    }

    const horiz = Math.hypot(player.vel.x, player.vel.z);
    const anim = !player.onGround ? (player.vel.y > 0 ? 'jump' : 'fall') : (horiz > 1.2 ? 'walk' : 'idle');
    avatar.group.position.copy(player.pos);
    avatar.group.rotation.y = player.yaw;
    avatar.animate(anim, horiz, dt);

    camTarget.set(player.pos.x, player.pos.y + 3.2, player.pos.z);
    controls.updateCamera(engine.camera, camTarget, dt);

    mp.update(dt, player.pos, player.yaw, anim, horiz, player.stage, Math.round(runTime), {
      yaw: controls.yaw,
      pitch: controls.pitch,
      fov: engine.camera.fov,
      pos: engine.camera.position,
    });

    engine.renderer.render(scene, engine.camera);
  }

  requestAnimationFrame(animateLoop);

  window.addEventListener('pagehide', () => {
    stopRetroArcadeMusic();
    controls.destroy();
    mp.destroy();
    engine.dispose();
  });
}
