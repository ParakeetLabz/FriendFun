// Massive 10-Stage 3D Online Multiplayer Ninja Obstacle Course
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

const TOTAL_STAGES = 10;

const user = requireSession();
if (user) {
  const equipped = getEquipped(user.username);
  const displayName = user.displayName || user.username;

  const hudStage = document.getElementById('hud-stage');
  const hudFalls = document.getElementById('hud-falls');
  const hudBest = document.getElementById('hud-best');
  const hudTimer = document.getElementById('hud-timer');
  const toastsEl = document.getElementById('ninja-toasts');
  const startOverlay = document.getElementById('start-overlay');
  const overOverlay = document.getElementById('over-overlay');
  const overDesc = document.getElementById('over-desc');
  const btnStart = document.getElementById('btn-start');
  const btnAgain = document.getElementById('btn-again');
  const btnMute = document.getElementById('btn-mute');

  function showToast(text) {
    if (!toastsEl) return;
    const el = document.createElement('div');
    el.className = 'ninja-toast';
    el.textContent = String(text);
    toastsEl.appendChild(el);
    while (toastsEl.children.length > 3) toastsEl.firstChild.remove();
    setTimeout(() => el.remove(), 2600);
  }

  function syncMuteIcon() {
    if (btnMute) btnMute.textContent = isMuted() ? '🔇' : '🔊';
  }
  syncMuteIcon();
  btnMute?.addEventListener('click', () => {
    const muted = toggleMute();
    syncMuteIcon();
    if (!muted && running) startRetroArcadeMusic();
  });

  // --- Engine & Scene ---
  const engine = createEngine({
    canvasId: 'game-canvas',
    fov: 64,
    near: 0.25,
    far: 950,
    exposure: 1.08,
    shadows: true,
  });

  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#090b1a');
  scene.fog = new THREE.FogExp2('#090b1a', 0.0024);

  scene.add(new THREE.HemisphereLight('#fda4af', '#0f172a', 1.0));
  const sun = new THREE.DirectionalLight('#fef3c7', 1.45);
  sun.position.set(45, 95, 40);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.near = 10;
  sun.shadow.camera.far = 400;
  sun.shadow.camera.left = -120;
  sun.shadow.camera.right = 120;
  sun.shadow.camera.top = 120;
  sun.shadow.camera.bottom = -120;
  scene.add(sun);

  // Massive glowing cyber-dojo abyss grid
  const abyssGrid = new THREE.GridHelper(1100, 80, '#f43f5e', '#1e1b4b');
  abyssGrid.position.set(0, -22, -260);
  scene.add(abyssGrid);

  // --- Course Builders ---
  const platforms = [];
  const sweepers = [];
  const pendulums = [];

  function addCheckpointArch(x, y, z) {
    const postMat = new THREE.MeshStandardMaterial({ color: '#38bdf8', emissive: '#0284c7', emissiveIntensity: 0.55 });
    const left = new THREE.Mesh(new THREE.BoxGeometry(0.5, 5.2, 0.5), postMat);
    left.position.set(x - 4.2, y + 2.6, z);
    scene.add(left);
    const right = new THREE.Mesh(new THREE.BoxGeometry(0.5, 5.2, 0.5), postMat);
    right.position.set(x + 4.2, y + 2.6, z);
    scene.add(right);
    const top = new THREE.Mesh(new THREE.BoxGeometry(9.4, 0.65, 0.7), postMat);
    top.position.set(x, y + 5.2, z);
    scene.add(top);
  }

  function addPlatform(x, y, z, w, h, d, color = '#1e293b', opts = {}) {
    const mat = new THREE.MeshStandardMaterial({
      color,
      emissive: opts.emissive || '#000000',
      emissiveIntensity: opts.emissive ? 0.35 : 0,
      roughness: 0.45,
      metalness: 0.25,
    });
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    mesh.position.set(x, y - h / 2, z);
    mesh.receiveShadow = true;
    mesh.castShadow = true;
    scene.add(mesh);
    if (opts.checkpointStage && opts.checkpointStage > 1) {
      addCheckpointArch(x, y, z);
    }
    const p = {
      x, y, z, w, h, d,
      baseX: x, baseY: y, baseZ: z,
      prevX: x, prevY: y, prevZ: z,
      mesh,
      move: opts.move || null,
      checkpointStage: opts.checkpointStage || 0,
    };
    platforms.push(p);
    return p;
  }

  function addSweeper(cx, cy, cz, len, spd, doubleArm = false) {
    const post = new THREE.Mesh(
      new THREE.CylinderGeometry(0.6, 0.75, 2.4, 14),
      new THREE.MeshStandardMaterial({ color: '#475569', metalness: 0.5 })
    );
    post.position.set(cx, cy - 0.1, cz);
    scene.add(post);

    const group = new THREE.Group();
    group.position.set(cx, cy, cz);
    const barMat = new THREE.MeshStandardMaterial({ color: '#f43f5e', emissive: '#e11d48', emissiveIntensity: 0.55 });
    const bar1 = new THREE.Mesh(new THREE.BoxGeometry(len * 2, 0.65, 0.75), barMat);
    bar1.castShadow = true;
    group.add(bar1);
    if (doubleArm) {
      const bar2 = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.65, len * 2), barMat);
      bar2.castShadow = true;
      group.add(bar2);
    }
    scene.add(group);
    sweepers.push({ cx, cy, cz, len, speed: spd, angle: 0, doubleArm, mesh: group });
  }

  function addPendulum(px, py, pz, len, spd, phase) {
    const frame = new THREE.Mesh(
      new THREE.BoxGeometry(12, 0.55, 0.55),
      new THREE.MeshStandardMaterial({ color: '#64748b' })
    );
    frame.position.set(px, py, pz);
    scene.add(frame);

    const arm = new THREE.Mesh(
      new THREE.CylinderGeometry(0.14, 0.14, len, 8),
      new THREE.MeshStandardMaterial({ color: '#cbd5e1' })
    );
    scene.add(arm);

    const bob = new THREE.Mesh(
      new THREE.CylinderGeometry(1.15, 1.15, 2.3, 16),
      new THREE.MeshStandardMaterial({ color: '#eab308', emissive: '#ca8a04', emissiveIntensity: 0.45 })
    );
    bob.rotation.z = Math.PI / 2;
    bob.castShadow = true;
    scene.add(bob);
    pendulums.push({ px, py, pz, len, speed: spd, phase, bobMesh: bob, armMesh: arm });
  }

  // === STAGE 1: Start Dojo & Quintuple Stepping Stones ===
  addPlatform(0, 0, 4, 14, 1.5, 14, '#334155', { checkpointStage: 1 });
  for (const [sx, sy, sz] of [[-3.4, 0.4, -8], [3.4, 0.8, -15], [-3.4, 1.2, -22], [3.4, 1.6, -29], [0, 2.0, -36]]) {
    addPlatform(sx, sy, sz, 4.5, 1.0, 4.5, '#0f766e', { emissive: '#14b8a6' });
  }

  // === STAGE 2: Twin Spinning Sweeper Arena ===
  addPlatform(0, 2.2, -46, 12, 1.4, 8, '#1e3a8a', { emissive: '#38bdf8', checkpointStage: 2 });
  addPlatform(0, 2.2, -61, 11.5, 1.4, 16, '#1e293b');
  addSweeper(0, 3.35, -56, 5.5, 2.2);
  addSweeper(0, 3.35, -65, 5.5, -2.5);

  // === STAGE 3: Moving Sky Sliders ===
  addPlatform(0, 2.4, -76, 12, 1.4, 8, '#1e3a8a', { emissive: '#38bdf8', checkpointStage: 3 });
  addPlatform(0, 2.6, -87, 5.6, 1.1, 5.6, '#7c2d12', { emissive: '#f97316', move: { axis: 'x', amp: 6.5, speed: 1.5, phase: 0 } });
  addPlatform(0, 2.9, -97, 5.6, 1.1, 5.6, '#7c2d12', { emissive: '#f97316', move: { axis: 'x', amp: 6.5, speed: 1.7, phase: Math.PI } });
  addPlatform(0, 3.2, -107, 5.6, 1.1, 5.6, '#7c2d12', { emissive: '#f97316', move: { axis: 'x', amp: 7.0, speed: 1.85, phase: 1.3 } });
  addPlatform(0, 3.5, -117, 5.6, 1.1, 5.6, '#7c2d12', { emissive: '#f97316', move: { axis: 'z', amp: 4.5, speed: 1.6, phase: 0.5 } });

  // === STAGE 4: Swinging Dojo Pendulums ===
  addPlatform(0, 3.7, -129, 12, 1.4, 8, '#1e3a8a', { emissive: '#38bdf8', checkpointStage: 4 });
  addPlatform(0, 3.7, -148, 5.4, 1.4, 24, '#334155');
  addPendulum(0, 12.4, -140, 7.6, 2.3, 0);
  addPendulum(0, 12.4, -148, 7.6, 2.4, Math.PI * 0.85);
  addPendulum(0, 12.4, -156, 7.6, 2.6, 0.4);

  // === STAGE 5: Sky Elevators & Floating Hurdles ===
  addPlatform(0, 3.9, -166, 12, 1.4, 8, '#1e3a8a', { emissive: '#38bdf8', checkpointStage: 5 });
  addPlatform(0, 6.2, -177, 6.2, 1.2, 6.2, '#4c1d95', { emissive: '#a855f7', move: { axis: 'y', amp: 2.6, speed: 1.45, phase: 0 } });
  addPlatform(0, 8.6, -188, 6.2, 1.2, 6.2, '#4c1d95', { emissive: '#a855f7', move: { axis: 'y', amp: 2.6, speed: 1.6, phase: Math.PI } });
  addPlatform(0, 10.5, -199, 6.2, 1.2, 6.2, '#4c1d95', { emissive: '#a855f7', move: { axis: 'y', amp: 2.4, speed: 1.75, phase: 1.2 } });

  // === STAGE 6: Twin Narrow Balance Beams ===
  addPlatform(0, 11.2, -211, 12, 1.4, 8, '#1e3a8a', { emissive: '#38bdf8', checkpointStage: 6 });
  addPlatform(-3.5, 11.2, -226, 2.1, 1.2, 16, '#991b1b', { emissive: '#ef4444' });
  addPlatform(3.5, 11.2, -226, 2.1, 1.2, 16, '#991b1b', { emissive: '#ef4444' });
  addPlatform(0, 11.6, -240, 4.6, 1.2, 5.2, '#334155');
  addPlatform(-3.5, 12.0, -254, 2.1, 1.2, 16, '#991b1b', { emissive: '#ef4444' });
  addPlatform(3.5, 12.0, -254, 2.1, 1.2, 16, '#991b1b', { emissive: '#ef4444' });

  // === STAGE 7: Triple Sweeper Gauntlet ===
  addPlatform(0, 12.2, -268, 12, 1.4, 8, '#1e3a8a', { emissive: '#38bdf8', checkpointStage: 7 });
  addPlatform(0, 12.2, -281, 11.5, 1.4, 11.5, '#1e293b');
  addSweeper(0, 13.35, -281, 5.6, 2.3, true);
  addPlatform(0, 12.4, -295, 11.5, 1.4, 11.5, '#1e293b');
  addSweeper(0, 13.55, -295, 5.6, -2.5, true);
  addPlatform(0, 12.6, -309, 11.5, 1.4, 11.5, '#1e293b');
  addSweeper(0, 13.75, -309, 5.6, 2.8, true);

  // === STAGE 8: Diagonal Windmill Crossings ===
  addPlatform(0, 12.8, -323, 12, 1.4, 8, '#1e3a8a', { emissive: '#38bdf8', checkpointStage: 8 });
  addPlatform(-5, 13.4, -335, 5.5, 1.1, 5.5, '#0f766e', { emissive: '#14b8a6', move: { axis: 'x', amp: 5.0, speed: 1.9, phase: 0 } });
  addPlatform(5, 14.0, -346, 5.5, 1.1, 5.5, '#0f766e', { emissive: '#14b8a6', move: { axis: 'x', amp: 5.0, speed: 1.9, phase: Math.PI } });
  addPlatform(0, 14.6, -358, 9.5, 1.3, 9.5, '#1e293b');
  addSweeper(0, 15.75, -358, 4.8, 3.0, false);
  addPlatform(0, 15.2, -371, 5.5, 1.1, 5.5, '#7c2d12', { emissive: '#f97316', move: { axis: 'x', amp: 7.5, speed: 2.0, phase: 0.8 } });

  // === STAGE 9: Mega Pendulum & Sky Island Leap ===
  addPlatform(0, 15.6, -384, 12, 1.4, 8, '#1e3a8a', { emissive: '#38bdf8', checkpointStage: 9 });
  addPlatform(0, 15.6, -408, 5.4, 1.4, 34, '#334155');
  addPendulum(0, 24.4, -396, 7.6, 2.5, 0);
  addPendulum(0, 24.4, -404, 7.6, 2.6, Math.PI * 0.7);
  addPendulum(0, 24.4, -412, 7.6, 2.7, 1.4);
  addPendulum(0, 24.4, -420, 7.6, 2.8, Math.PI);
  for (const [sx, sy, sz] of [[-4.2, 16.4, -432], [4.2, 17.2, -440], [-4.2, 18.0, -448], [0, 18.8, -456]]) {
    addPlatform(sx, sy, sz, 4.8, 1.1, 4.8, '#0f766e', { emissive: '#14b8a6' });
  }

  // === STAGE 10: Dragon Spire Ascent & Golden Ninja Gong Summit ===
  addPlatform(0, 19.2, -468, 12, 1.4, 8, '#1e3a8a', { emissive: '#38bdf8', checkpointStage: 10 });
  addPlatform(0, 20.6, -477, 6.6, 1.2, 5.2, '#475569');
  addPlatform(0, 22.2, -485, 6.6, 1.2, 5.2, '#475569');
  addPlatform(0, 23.8, -493, 6.6, 1.2, 5.2, '#475569');
  addPlatform(0, 25.4, -501, 6.6, 1.2, 5.2, '#475569');
  const finishPad = addPlatform(0, 27.0, -516, 16, 1.8, 16, '#854d0e', { emissive: '#facc15' });

  // Torii Gate & Giant Golden Ninja Gong
  const toriiMat = new THREE.MeshStandardMaterial({ color: '#dc2626', emissive: '#991b1b', emissiveIntensity: 0.35 });
  const tLeft = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.55, 8.2, 12), toriiMat);
  tLeft.position.set(-4.8, finishPad.y + 4.1, finishPad.z - 2.5);
  scene.add(tLeft);
  const tRight = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.55, 8.2, 12), toriiMat);
  tRight.position.set(4.8, finishPad.y + 4.1, finishPad.z - 2.5);
  scene.add(tRight);
  const tTop = new THREE.Mesh(new THREE.BoxGeometry(12.2, 0.9, 1.1), toriiMat);
  tTop.position.set(0, finishPad.y + 8.1, finishPad.z - 2.5);
  scene.add(tTop);

  const gong = new THREE.Mesh(
    new THREE.CylinderGeometry(2.8, 2.8, 0.45, 32),
    new THREE.MeshStandardMaterial({ color: '#fde047', emissive: '#eab308', emissiveIntensity: 0.65, metalness: 0.85, roughness: 0.18 })
  );
  gong.rotation.x = Math.PI / 2;
  gong.position.set(0, finishPad.y + 4.2, finishPad.z - 2.5);
  scene.add(gong);

  // --- Local Player ---
  const avatar = createAvatar(displayName, { ...user, equipped });
  scene.add(avatar.group);

  const player = {
    pos: new THREE.Vector3(0, 0.2, 4),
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

  // --- Online Multiplayer ---
  const mp = createMultiplayer({
    roomId: 'ninja',
    scene,
    session: user,
    equipped,
    enableSocialHud: true,
    onConnected(_id, effectiveRoom) {
      if (effectiveRoom.includes(':')) {
        showToast(`🌐 Joined private Ninja room: ${effectiveRoom.split(':')[1]}`);
      }
    },
  });

  // --- Course State ---
  let running = false;
  let finished = false;
  let runTime = 0;
  let bestTime = null;
  try {
    const savedBest = Number(localStorage.getItem(`bv_ninja_best_${user.username}`));
    if (savedBest > 0) bestTime = savedBest;
  } catch {}
  if (hudBest && bestTime) hudBest.textContent = `${bestTime.toFixed(1)}s`;

  function startRun() {
    running = true;
    finished = false;
    runTime = 0;
    player.stage = 1;
    player.falls = 0;
    player.checkpointPos.set(0, 0.5, 4);
    player.pos.copy(player.checkpointPos);
    player.vel.set(0, 0, 0);
    player.standingPlatform = null;
    if (hudStage) hudStage.textContent = `STAGE 1 / ${TOTAL_STAGES}`;
    if (hudFalls) hudFalls.textContent = '0';
    if (hudTimer) hudTimer.textContent = '00:00.0';
    startOverlay.hidden = true;
    overOverlay.hidden = true;
    startRetroArcadeMusic();
  }

  function completeCourse() {
    if (finished) return;
    finished = true;
    running = false;
    stopRetroArcadeMusic();
    sfx.win?.();
    hapticPattern?.([40, 30, 60]);

    const t = Number(runTime.toFixed(1));
    if (!bestTime || t < bestTime) {
      bestTime = t;
      try { localStorage.setItem(`bv_ninja_best_${user.username}`, String(t)); } catch {}
      if (hudBest) hudBest.textContent = `${t.toFixed(1)}s`;
    }

    const score = Math.max(250, Math.round(10000 - t * 25 - player.falls * 40));
    addCoins(user.username, 120, { source: 'ninja' });
    awardXp(user.username, 90);
    recordWorldPlayed(user.username, 'ninja');
    updateChallengeProgress(user.username, 'ninja', 1);
    checkAutoBadges(user.username, { coins: getCoins(user.username) });
    submitLeaderboardScore('ninja', score, user.username, displayName).catch(() => {});

    overDesc.textContent = `All 10 stages cleared in ${t.toFixed(1)}s with ${player.falls} falls! Score: ${score} pts • +120 DB & +90 XP earned!`;
    overOverlay.hidden = false;
  }

  btnStart?.addEventListener('click', startRun);
  btnAgain?.addEventListener('click', startRun);
  window.addEventListener('keydown', (e) => {
    if (!running && !startOverlay.hidden && (e.code === 'Enter' || e.code === 'Space')) {
      e.preventDefault();
      startRun();
    }
  });

  // --- Animation Loop ---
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

    // Animate moving platforms (X, Y, Z)
    for (const p of platforms) {
      p.prevX = p.x;
      p.prevY = p.y;
      p.prevZ = p.z;
      if (p.move) {
        const offset = Math.sin(elapsed * p.move.speed + p.move.phase) * p.move.amp;
        if (p.move.axis === 'x') {
          p.x = p.baseX + offset;
          p.mesh.position.x = p.x;
        } else if (p.move.axis === 'y') {
          p.y = p.baseY + offset;
          p.mesh.position.y = p.y - p.h / 2;
        } else if (p.move.axis === 'z') {
          p.z = p.baseZ + offset;
          p.mesh.position.z = p.z;
        }
      }
    }

    // Animate spinning sweepers
    for (const s of sweepers) {
      s.angle += s.speed * dt;
      s.mesh.rotation.y = s.angle;
    }

    // Animate swinging pendulums
    for (const pd of pendulums) {
      const theta = Math.sin(elapsed * pd.speed + pd.phase) * 0.95;
      const bx = pd.px + Math.sin(theta) * pd.len;
      const by = pd.py - Math.cos(theta) * pd.len;
      pd.bobMesh.position.set(bx, by, pd.pz);
      pd.armMesh.position.set(pd.px + Math.sin(theta) * (pd.len * 0.5), pd.py - Math.cos(theta) * (pd.len * 0.5), pd.pz);
      pd.armMesh.rotation.z = theta;
    }

    gong.rotation.z = elapsed * 0.8;

    if (running) {
      runTime += dt;
      if (hudTimer) {
        const mins = Math.floor(runTime / 60);
        const secs = (runTime % 60).toFixed(1).padStart(4, '0');
        hudTimer.textContent = `${String(mins).padStart(2, '0')}:${secs}`;
      }

      if (player.onGround && player.standingPlatform) {
        player.pos.x += player.standingPlatform.x - player.standingPlatform.prevX;
        player.pos.y += player.standingPlatform.y - player.standingPlatform.prevY;
        player.pos.z += player.standingPlatform.z - player.standingPlatform.prevZ;
      }

      controls.moveVector(moveDir);
      const hasMove = moveDir.lengthSq() > 0.01;
      const moveSpeed = controls.sprintHeld() ? 21.5 : 15.5;
      const accel = player.onGround ? 14 : 6;
      if (hasMove) {
        player.vel.x += (moveDir.x * moveSpeed - player.vel.x) * (1 - Math.exp(-accel * dt));
        player.vel.z += (moveDir.z * moveSpeed - player.vel.z) * (1 - Math.exp(-accel * dt));
        const targetYaw = Math.atan2(moveDir.x, moveDir.z);
        let diff = targetYaw - player.yaw;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        player.yaw += diff * (1 - Math.exp(-12 * dt));
      } else {
        player.vel.x *= Math.exp(-10 * dt);
        player.vel.z *= Math.exp(-10 * dt);
      }

      player.vel.y -= 44 * dt;
      if (player.onGround && controls.jumpHeld()) {
        player.vel.y = 19.8;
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
          if (prevY >= p.y - 0.85 && player.pos.y <= p.y + 0.2 && player.vel.y <= 0) {
            player.pos.y = p.y;
            player.vel.y = 0;
            player.onGround = true;
            landed = p;
            if (p.checkpointStage && p.checkpointStage > player.stage) {
              player.stage = p.checkpointStage;
              player.checkpointPos.set(p.x, p.y + 0.4, p.z);
              if (hudStage) hudStage.textContent = `STAGE ${player.stage} / ${TOTAL_STAGES}`;
              sfx.checkpoint?.();
              showToast(`✅ Stage ${player.stage} / ${TOTAL_STAGES} Checkpoint!`);
            }
            if (p === finishPad) {
              completeCourse();
            }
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

      // Sweeper bar knockback (1-arm or 2-arm cross)
      for (const s of sweepers) {
        const dx = player.pos.x - s.cx;
        const dz = player.pos.z - s.cz;
        const dist = Math.hypot(dx, dz);
        if (dist < s.len && Math.abs(player.pos.y - s.cy) < 1.05) {
          const barX = Math.cos(-s.angle);
          const barZ = Math.sin(-s.angle);
          const perp1 = Math.abs(dx * (-barZ) + dz * barX);
          const perp2 = s.doubleArm ? Math.abs(dx * barX + dz * barZ) : 999;
          if (perp1 < 0.9 || perp2 < 0.9) {
            player.vel.y = 10;
            player.vel.x = (dx / Math.max(0.5, dist)) * 16;
            player.vel.z = (dz / Math.max(0.5, dist)) * 16;
            player.onGround = false;
          }
        }
      }

      // Pendulum knockback
      for (const pd of pendulums) {
        if (player.pos.distanceToSquared(pd.bobMesh.position) < 2.2 * 2.2) {
          player.vel.y = 10;
          player.vel.x = (player.pos.x >= pd.bobMesh.position.x ? 1 : -1) * 18;
          player.onGround = false;
        }
      }

      // Abyss fall respawn
      if (player.pos.y < player.checkpointPos.y - 16) {
        player.falls++;
        if (hudFalls) hudFalls.textContent = String(player.falls);
        player.pos.copy(player.checkpointPos);
        player.vel.set(0, 0, 0);
        showToast(`💨 Respawned at Stage ${player.stage} checkpoint`);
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
