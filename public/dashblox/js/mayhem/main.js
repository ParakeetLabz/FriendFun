// Crash King: Car Mayhem — 3D Stunt, Obstacle & Destruction Simulator
import * as THREE from 'three';
import { createEngine } from '../core/engine.js';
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

const VEHICLES = {
  muscle: { name: 'Muscle V8', color: '#ef4444', maxSpeed: 64, accel: 42, turn: 2.55, mass: 1.0, scale: [2.2, 1.0, 4.5], wheelR: 0.52 },
  pickup: { name: 'Baja Truck', color: '#3b82f6', maxSpeed: 56, accel: 38, turn: 2.3, mass: 1.35, scale: [2.45, 1.25, 4.9], wheelR: 0.65 },
  monster: { name: 'Titan Monster', color: '#eab308', maxSpeed: 50, accel: 34, turn: 2.05, mass: 1.9, scale: [2.8, 1.45, 5.1], wheelR: 0.92 },
};

const user = requireSession();
if (user) {
  const equipped = getEquipped(user.username);
  const displayName = user.displayName || user.username;

  const hudSpeed = document.getElementById('hud-speed');
  const hudScore = document.getElementById('hud-score');
  const hudDb = document.getElementById('hud-db');
  const hudNitroLabel = document.getElementById('hud-nitro-label');
  const hudTimer = document.getElementById('hud-timer');
  const toastsEl = document.getElementById('mayhem-toasts');
  const startOverlay = document.getElementById('start-overlay');
  const overOverlay = document.getElementById('over-overlay');
  const overDesc = document.getElementById('over-desc');
  const btnStart = document.getElementById('btn-start');
  const btnAgain = document.getElementById('btn-again');
  const btnMute = document.getElementById('btn-mute');
  const btnSlomo = document.getElementById('btn-slomo');
  const btnCam = document.getElementById('btn-cam');
  const btnReset = document.getElementById('btn-reset');

  let selectedCarKey = 'muscle';
  document.querySelectorAll('.car-pick-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.car-pick-btn').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      selectedCarKey = btn.getAttribute('data-car') || 'muscle';
      rebuildCarMesh();
    });
  });

  function showToast(text) {
    if (!toastsEl) return;
    const el = document.createElement('div');
    el.className = 'mayhem-toast';
    el.textContent = String(text);
    toastsEl.appendChild(el);
    while (toastsEl.children.length > 3) toastsEl.firstChild.remove();
    setTimeout(() => el.remove(), 2200);
  }

  function syncMuteIcon() {
    if (btnMute) btnMute.textContent = isMuted() ? '🔇' : '🔊';
  }
  syncMuteIcon();
  btnMute?.addEventListener('click', () => {
    const muted = toggleMute();
    syncMuteIcon();
    if (!muted && running) startRetroArcadeMusic(140);
  });

  // --- Engine & Scene ---
  const engine = createEngine({
    canvasId: 'game-canvas',
    fov: 65,
    near: 0.25,
    far: 850,
    exposure: 1.08,
    shadows: true,
  });

  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#0f172a');
  scene.fog = new THREE.FogExp2('#0f172a', 0.0022);

  scene.add(new THREE.HemisphereLight('#fed7aa', '#0f172a', 1.0));
  const sun = new THREE.DirectionalLight('#fffbeb', 1.55);
  sun.position.set(50, 95, 45);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.near = 10;
  sun.shadow.camera.far = 360;
  sun.shadow.camera.left = -160;
  sun.shadow.camera.right = 160;
  sun.shadow.camera.top = 160;
  sun.shadow.camera.bottom = -160;
  scene.add(sun);

  // Stunt & Crash Park Floor
  const ARENA_HALF = 175;
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(ARENA_HALF * 2, ARENA_HALF * 2),
    new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.85, metalness: 0.15 })
  );
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);

  const grid = new THREE.GridHelper(ARENA_HALF * 2, 44, '#fb923c', '#334155');
  grid.position.y = 0.04;
  scene.add(grid);

  // Perimeter concrete barriers
  const wallMat = new THREE.MeshStandardMaterial({ color: '#475569', roughness: 0.7 });
  for (const [x, z, w, d] of [
    [0, -ARENA_HALF, ARENA_HALF * 2, 3],
    [0, ARENA_HALF, ARENA_HALF * 2, 3],
    [-ARENA_HALF, 0, 3, ARENA_HALF * 2],
    [ARENA_HALF, 0, 3, ARENA_HALF * 2],
  ]) {
    const wall = new THREE.Mesh(new THREE.BoxGeometry(w, 6, d), wallMat);
    wall.position.set(x, 3, z);
    wall.receiveShadow = true;
    scene.add(wall);
  }

  // --- Ramps, Hydraulic Presses, Wrecking Hammers & Explosive Barrels ---
  const ramps = [];
  const presses = [];
  const hammers = [];
  const barrels = [];
  const debris = [];

  function addRamp(x, z, width, length, height, rotY = 0, color = '#ea580c') {
    const slopeAngle = Math.atan2(height, length);
    const slopeLen = Math.hypot(length, height);
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(width, 0.7, slopeLen),
      new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.22, roughness: 0.5 })
    );
    mesh.position.set(x, height / 2, z);
    mesh.rotation.y = rotY;
    mesh.rotation.x = slopeAngle;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    scene.add(mesh);
    ramps.push({ x, z, width, length, height, rotY });
  }

  // Mega Launch Ramps
  addRamp(0, -35, 14, 20, 6.5, 0, '#ea580c');
  addRamp(0, -105, 16, 24, 9.0, 0, '#f59e0b');
  addRamp(-65, -20, 14, 18, 6.0, Math.PI * 0.5, '#0284c7');
  addRamp(65, 20, 14, 18, 6.0, -Math.PI * 0.5, '#16a34a');

  // Hydraulic Crushing Presses
  for (const [px, pz, spd, phase] of [[0, -65, 2.2, 0], [32, -55, 2.6, 1.5], [-32, -55, 2.5, 3.0]]) {
    const frame = new THREE.Mesh(
      new THREE.BoxGeometry(12, 11, 2.2),
      new THREE.MeshStandardMaterial({ color: '#334155', metalness: 0.5 })
    );
    frame.position.set(px, 5.5, pz);
    scene.add(frame);

    const head = new THREE.Mesh(
      new THREE.BoxGeometry(9.5, 3.2, 6.5),
      new THREE.MeshStandardMaterial({ color: '#dc2626', emissive: '#991b1b', emissiveIntensity: 0.4 })
    );
    head.castShadow = true;
    scene.add(head);
    presses.push({ x: px, z: pz, y: 8, spd, phase, mesh: head });
  }

  // Swinging Wrecking Hammers
  for (const [hx, hz, spd, phase] of [[0, 28, 2.1, 0], [-45, -75, 2.4, 1.2], [45, -75, 2.4, 2.4]]) {
    const pivot = new THREE.Mesh(
      new THREE.BoxGeometry(14, 0.8, 0.8),
      new THREE.MeshStandardMaterial({ color: '#64748b' })
    );
    pivot.position.set(hx, 12.5, hz);
    scene.add(pivot);

    const arm = new THREE.Mesh(
      new THREE.CylinderGeometry(0.2, 0.2, 8.8, 8),
      new THREE.MeshStandardMaterial({ color: '#cbd5e1' })
    );
    scene.add(arm);

    const bob = new THREE.Mesh(
      new THREE.CylinderGeometry(1.7, 1.7, 3.6, 16),
      new THREE.MeshStandardMaterial({ color: '#facc15', emissive: '#ca8a04', emissiveIntensity: 0.45 })
    );
    bob.rotation.z = Math.PI / 2;
    bob.castShadow = true;
    scene.add(bob);
    hammers.push({ x: hx, y: 12.5, z: hz, len: 8.8, spd, phase, bob, arm });
  }

  // Explosive Barrels & Smash Crates
  const barrelGeo = new THREE.CylinderGeometry(0.9, 0.9, 2.2, 12);
  for (let i = 0; i < 28; i++) {
    const ang = (i / 28) * Math.PI * 2;
    const rad = 22 + (i % 4) * 28;
    const bx = Math.cos(ang) * rad;
    const bz = Math.sin(ang) * rad - 25;
    const mat = new THREE.MeshStandardMaterial({
      color: i % 2 === 0 ? '#ef4444' : '#f97316',
      emissive: '#991b1b',
      emissiveIntensity: 0.35,
    });
    const mesh = new THREE.Mesh(barrelGeo, mat);
    mesh.position.set(bx, 1.1, bz);
    mesh.castShadow = true;
    scene.add(mesh);
    barrels.push({ x: bx, z: bz, homeX: bx, homeZ: bz, respawn: 0, mesh });
  }

  // --- Deformable 3D Car Mesh ---
  const carGroup = new THREE.Group();
  scene.add(carGroup);
  let carParts = {};

  function rebuildCarMesh() {
    while (carGroup.children.length) carGroup.remove(carGroup.children[0]);
    const spec = VEHICLES[selectedCarKey] || VEHICLES.muscle;
    const [w, h, l] = spec.scale;

    const bodyMat = new THREE.MeshStandardMaterial({ color: spec.color, roughness: 0.32, metalness: 0.55 });
    const darkMat = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.6 });
    const glassMat = new THREE.MeshStandardMaterial({ color: '#38bdf8', roughness: 0.15, metalness: 0.8 });

    const chassis = new THREE.Mesh(new THREE.BoxGeometry(w, h * 0.65, l), bodyMat);
    chassis.position.y = spec.wheelR + h * 0.32;
    chassis.castShadow = true;
    carGroup.add(chassis);

    const cabin = new THREE.Mesh(new THREE.BoxGeometry(w * 0.84, h * 0.55, l * 0.46), glassMat);
    cabin.position.set(0, spec.wheelR + h * 0.86, -l * 0.04);
    cabin.castShadow = true;
    carGroup.add(cabin);

    const hood = new THREE.Mesh(new THREE.BoxGeometry(w * 0.94, 0.22, l * 0.32), bodyMat);
    hood.position.set(0, spec.wheelR + h * 0.66, l * 0.3);
    carGroup.add(hood);

    const bumper = new THREE.Mesh(new THREE.BoxGeometry(w * 1.04, 0.35, 0.38), darkMat);
    bumper.position.set(0, spec.wheelR + 0.25, l * 0.52);
    carGroup.add(bumper);

    const wheels = [];
    const wGeo = new THREE.CylinderGeometry(spec.wheelR, spec.wheelR, 0.48, 16);
    wGeo.rotateZ(Math.PI / 2);
    for (const [wx, wz] of [[-w * 0.52, l * 0.33], [w * 0.52, l * 0.33], [-w * 0.52, -l * 0.33], [w * 0.52, -l * 0.33]]) {
      const wm = new THREE.Mesh(wGeo, darkMat);
      wm.position.set(wx, spec.wheelR, wz);
      wm.castShadow = true;
      carGroup.add(wm);
      wheels.push(wm);
    }
    carParts = { chassis, cabin, hood, bumper, wheels };
  }
  rebuildCarMesh();

  // --- Flying Debris Particles ---
  const debrisGeo = new THREE.BoxGeometry(0.55, 0.35, 0.55);
  function spawnDebris(x, y, z, color = '#fb923c', count = 14) {
    for (let i = 0; i < count; i++) {
      const mat = new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.35 });
      const m = new THREE.Mesh(debrisGeo, mat);
      m.position.set(x, y, z);
      scene.add(m);
      debris.push({
        mesh: m,
        mat,
        vel: new THREE.Vector3((Math.random() - 0.5) * 28, 8 + Math.random() * 18, (Math.random() - 0.5) * 28),
        rot: new THREE.Vector3(Math.random() * 8, Math.random() * 8, Math.random() * 8),
        life: 1.8 + Math.random() * 0.8,
      });
    }
  }

  // --- Car Physics State ---
  const car = {
    pos: new THREE.Vector3(0, 0, 12),
    vel: new THREE.Vector3(),
    yaw: Math.PI,
    pitch: 0,
    roll: 0,
    onGround: true,
    nitro: 100,
    damage: 0,
    score: 0,
    earnedDb: 0,
    hitCd: 0,
  };

  let running = false;
  let timeLeft = 120;
  let slomo = false;
  let camMode = 0; // 0 = chase, 1 = bumper, 2 = wide cinematic

  const keys = new Set();
  window.addEventListener('keydown', (e) => {
    keys.add(e.code);
    if (e.code === 'KeyT' && running) toggleSlomo();
    if (e.code === 'KeyC' && running) cycleCamera();
    if (e.code === 'KeyR' && running) resetCar();
  });
  window.addEventListener('keyup', (e) => keys.delete(e.code));

  function toggleSlomo() {
    slomo = !slomo;
    btnSlomo?.classList.toggle('slomo-active', slomo);
    showToast(slomo ? '⏱️ SLOW-MOTION ON!' : '⚡ Normal Speed');
  }
  function cycleCamera() {
    camMode = (camMode + 1) % 3;
    showToast(['🎥 Chase Cam', '🎥 Bumper Cam', '🎥 Cinematic Cam'][camMode]);
  }
  function resetCar() {
    car.pos.set(0, 1, 12);
    car.vel.set(0, 0, 0);
    car.yaw = Math.PI;
    car.pitch = 0;
    car.roll = 0;
    car.damage = 0;
    rebuildCarMesh();
    showToast('🔄 Car Restored!');
  }

  btnSlomo?.addEventListener('click', toggleSlomo);
  btnCam?.addEventListener('click', cycleCamera);
  btnReset?.addEventListener('click', resetCar);

  function applyCrashDamage(amount, label, pts, color = '#fb923c') {
    if (car.hitCd > 0) return;
    car.hitCd = 0.28;
    car.damage = Math.min(100, car.damage + amount);
    car.score += pts;
    const dbGain = Math.max(2, Math.round(pts / 25));
    car.earnedDb += dbGain;
    addCoins(user.username, dbGain, { source: 'mayhem' });
    spawnDebris(car.pos.x, car.pos.y + 1.4, car.pos.z, color, 16);
    hapticPattern?.([35, 25]);
    sfx.crash?.() || sfx.hit?.();
    showToast(`${label} (+${pts} pts • +${dbGain} DB)`);

    // Visually crumple car parts with damage %
    const d = car.damage / 100;
    if (carParts.hood) {
      carParts.hood.rotation.x = -d * 0.55;
      carParts.hood.position.y += d * 0.12;
    }
    if (carParts.bumper) {
      carParts.bumper.rotation.z = (Math.random() - 0.5) * d * 0.7;
    }
    if (carParts.cabin) {
      carParts.cabin.scale.y = Math.max(0.55, 1 - d * 0.35);
    }
  }

  function startMatch() {
    running = true;
    timeLeft = 120;
    car.score = 0;
    car.earnedDb = 0;
    car.nitro = 100;
    slomo = false;
    btnSlomo?.classList.remove('slomo-active');
    resetCar();
    startOverlay.hidden = true;
    overOverlay.hidden = true;
    startRetroArcadeMusic(140);
  }

  function finishMatch() {
    running = false;
    stopRetroArcadeMusic();
    awardXp(user.username, 50);
    recordWorldPlayed(user.username, 'mayhem');
    updateChallengeProgress(user.username, 'mayhem', 1);
    checkAutoBadges(user.username, { coins: getCoins(user.username) });
    if (car.score > 0) {
      submitLeaderboardScore('mayhem', car.score, user.username, displayName).catch(() => {});
    }
    overDesc.textContent = `Total Mayhem Score: ${car.score} pts • Earned +${car.earnedDb} DB & +50 XP!`;
    overOverlay.hidden = false;
  }

  btnStart?.addEventListener('click', startMatch);
  btnAgain?.addEventListener('click', startMatch);

  // --- Online Multiplayer ---
  const mp = createMultiplayer({
    roomId: 'mayhem',
    scene,
    session: user,
    equipped,
    enableSocialHud: true,
  });

  // --- Main Loop ---
  let lastTime = performance.now();
  let elapsed = 0;
  let paused = document.hidden;

  document.addEventListener('visibilitychange', () => {
    paused = document.hidden;
    lastTime = performance.now();
  });

  function getFloorHeightAt(x, z) {
    let h = 0;
    for (const r of ramps) {
      const dx = x - r.x;
      const dz = z - r.z;
      const cos = Math.cos(-r.rotY);
      const sin = Math.sin(-r.rotY);
      const lx = dx * cos - dz * sin;
      const lz = dx * sin + dz * cos;
      if (Math.abs(lx) <= r.width / 2 && Math.abs(lz) <= r.length / 2) {
        const t = (lz + r.length / 2) / r.length;
        h = Math.max(h, t * r.height);
      }
    }
    return h;
  }

  function animateLoop(now) {
    requestAnimationFrame(animateLoop);
    if (paused) return;

    const rawDt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
    lastTime = now;
    const dt = rawDt * (slomo ? 0.28 : 1.0);
    elapsed += dt;

    // Animate hydraulic presses
    for (const pr of presses) {
      pr.y = 4.8 + Math.sin(elapsed * pr.spd + pr.phase) * 3.4;
      pr.mesh.position.set(pr.x, pr.y, pr.z);
    }

    // Animate wrecking hammers
    for (const hm of hammers) {
      const th = Math.sin(elapsed * hm.spd + hm.phase) * 0.95;
      const bx = hm.x + Math.sin(th) * hm.len;
      const by = hm.y - Math.cos(th) * hm.len;
      hm.bob.position.set(bx, by, hm.z);
      hm.arm.position.set(hm.x + Math.sin(th) * (hm.len * 0.5), hm.y - Math.cos(th) * (hm.len * 0.5), hm.z);
      hm.arm.rotation.z = th;
    }

    // Update flying debris
    for (let i = debris.length - 1; i >= 0; i--) {
      const d = debris[i];
      d.life -= dt;
      d.vel.y -= 32 * dt;
      d.mesh.position.addScaledVector(d.vel, dt);
      if (d.mesh.position.y < 0.2) {
        d.mesh.position.y = 0.2;
        d.vel.y *= -0.45;
      }
      d.mesh.rotation.x += d.rot.x * dt;
      d.mesh.rotation.y += d.rot.y * dt;
      if (d.life <= 0) {
        scene.remove(d.mesh);
        d.mat.dispose();
        debris.splice(i, 1);
      }
    }

    // Respawn barrels
    for (const b of barrels) {
      if (b.respawn > 0) {
        b.respawn -= dt;
        if (b.respawn <= 0) b.mesh.visible = true;
      }
    }

    if (running) {
      timeLeft -= rawDt;
      if (timeLeft <= 0) {
        timeLeft = 0;
        finishMatch();
      }
      if (car.hitCd > 0) car.hitCd -= rawDt;

      const spec = VEHICLES[selectedCarKey] || VEHICLES.muscle;
      const throttle = (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0) - (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0);
      const steer = (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0) - (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0);
      const boosting = (keys.has('ShiftLeft') || keys.has('ShiftRight')) && car.nitro > 1;
      const braking = keys.has('Space');

      if (boosting && throttle > 0) car.nitro = Math.max(0, car.nitro - 26 * rawDt);
      else car.nitro = Math.min(100, car.nitro + 14 * rawDt);

      const fwd = new THREE.Vector3(Math.sin(car.yaw), 0, Math.cos(car.yaw));
      const curSpeed = car.vel.x * fwd.x + car.vel.z * fwd.z;
      const topSpd = spec.maxSpeed * (boosting ? 1.45 : 1.0);
      const acc = spec.accel * (boosting ? 1.6 : 1.0);

      if (car.onGround) {
        if (throttle !== 0) {
          car.vel.addScaledVector(fwd, throttle * acc * dt);
        }
        if (braking) {
          car.vel.x *= Math.exp(-6 * dt);
          car.vel.z *= Math.exp(-6 * dt);
        } else {
          car.vel.x *= Math.exp(-1.2 * dt);
          car.vel.z *= Math.exp(-1.2 * dt);
        }
        const hSpd = Math.hypot(car.vel.x, car.vel.z);
        if (hSpd > topSpd) {
          car.vel.x = (car.vel.x / hSpd) * topSpd;
          car.vel.z = (car.vel.z / hSpd) * topSpd;
        }
        if (Math.abs(curSpeed) > 1.2) {
          car.yaw += steer * spec.turn * dt * (curSpeed >= 0 ? 1 : -1);
        }
      }

      car.vel.y -= 36 * dt;
      const prevFloor = getFloorHeightAt(car.pos.x, car.pos.z);
      car.pos.addScaledVector(car.vel, dt);
      const nextFloor = getFloorHeightAt(car.pos.x, car.pos.z);

      if (car.pos.y <= nextFloor + 0.05) {
        if (!car.onGround && car.vel.y < -14) {
          applyCrashDamage(Math.round(Math.abs(car.vel.y) * 0.8), '💥 Hard Landing!', 80);
        }
        if (nextFloor > prevFloor && curSpeed > 15) {
          car.vel.y = Math.max(car.vel.y, curSpeed * 0.36);
        } else {
          car.vel.y = 0;
          car.pos.y = nextFloor;
          car.onGround = true;
        }
      } else {
        car.onGround = false;
      }

      // Perimeter wall crash
      if (Math.abs(car.pos.x) > ARENA_HALF - 3 || Math.abs(car.pos.z) > ARENA_HALF - 3) {
        const impactSpd = Math.hypot(car.vel.x, car.vel.z);
        if (Math.abs(car.pos.x) > ARENA_HALF - 3) {
          car.pos.x = Math.sign(car.pos.x) * (ARENA_HALF - 3);
          car.vel.x *= -0.55;
        }
        if (Math.abs(car.pos.z) > ARENA_HALF - 3) {
          car.pos.z = Math.sign(car.pos.z) * (ARENA_HALF - 3);
          car.vel.z *= -0.55;
        }
        if (impactSpd > 22) {
          applyCrashDamage(14, '🧱 Wall Smash!', Math.round(impactSpd * 3));
        }
      }

      // Hydraulic press collision
      for (const pr of presses) {
        if (Math.abs(car.pos.x - pr.x) < 5.5 && Math.abs(car.pos.z - pr.z) < 4.2 && pr.y < 3.6) {
          car.vel.y = 14;
          car.vel.z = -24;
          applyCrashDamage(24, '🔨 Hydraulic Crush!', 180, '#ef4444');
        }
      }

      // Wrecking hammer collision
      for (const hm of hammers) {
        if (car.pos.distanceToSquared(hm.bob.position) < 4.2 * 4.2) {
          car.vel.y = 16;
          car.vel.x += (car.pos.x >= hm.bob.position.x ? 1 : -1) * 28;
          applyCrashDamage(20, '⚡ Wrecking Ball Hit!', 160, '#facc15');
        }
      }

      // Explosive barrel collision
      for (const b of barrels) {
        if (!b.mesh.visible) continue;
        const dx = car.pos.x - b.x;
        const dz = car.pos.z - b.z;
        if (dx * dx + dz * dz < 3.0 * 3.0 && car.pos.y < 3.2) {
          b.mesh.visible = false;
          b.respawn = 12;
          car.vel.y = Math.max(car.vel.y, 12);
          applyCrashDamage(10, '💣 Barrel Explosion!', 120, '#f97316');
        }
      }

      // Spin wheels & tilt car
      if (carParts.wheels) {
        for (const w of carParts.wheels) w.rotation.x += curSpeed * dt * 0.45;
      }

      const mph = Math.round(Math.hypot(car.vel.x, car.vel.z) * 1.9);
      if (hudSpeed) hudSpeed.textContent = `${mph} MPH • ${car.damage}% DMG`;
      if (hudScore) hudScore.textContent = String(car.score);
      if (hudDb) hudDb.textContent = `+${car.earnedDb} DB`;
      if (hudNitroLabel) hudNitroLabel.textContent = `NITRO ${Math.round(car.nitro)}%`;
      if (hudTimer) {
        const s = Math.max(0, Math.ceil(timeLeft));
        hudTimer.textContent = `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
      }
    }

    carGroup.position.copy(car.pos);
    carGroup.rotation.y = car.yaw;

    // Camera positioning
    const fwd = new THREE.Vector3(Math.sin(car.yaw), 0, Math.cos(car.yaw));
    if (camMode === 1) {
      engine.camera.position.copy(car.pos).add(new THREE.Vector3(0, 2.2, 0)).addScaledVector(fwd, 1.5);
      engine.camera.lookAt(car.pos.clone().addScaledVector(fwd, 25).add(new THREE.Vector3(0, 1.5, 0)));
    } else if (camMode === 2) {
      engine.camera.position.lerp(car.pos.clone().add(new THREE.Vector3(16, 11, -18)), 1 - Math.exp(-5 * rawDt));
      engine.camera.lookAt(car.pos.x, car.pos.y + 1.5, car.pos.z);
    } else {
      const desired = car.pos.clone().addScaledVector(fwd, -13).add(new THREE.Vector3(0, 5.8, 0));
      engine.camera.position.lerp(desired, 1 - Math.exp(-8 * rawDt));
      engine.camera.lookAt(car.pos.x, car.pos.y + 1.8, car.pos.z);
    }

    mp.update(rawDt, car.pos, car.yaw, 'idle', 0, 0, car.score, {
      yaw: car.yaw,
      pitch: 0.2,
      fov: engine.camera.fov,
      pos: engine.camera.position,
    });

    engine.renderer.render(scene, engine.camera);
  }

  requestAnimationFrame(animateLoop);

  window.addEventListener('pagehide', () => {
    stopRetroArcadeMusic();
    mp.destroy();
    engine.dispose();
  });
}
