// Shared Online 3D Open-World Sandbox Runner (Engine, Physics, Jump Pads, Collectibles & Multiplayer)
import * as THREE from 'three';
import { createEngine } from './engine.js';
import { createControls } from '../game/controls.js';
import { createAvatar } from '../game/avatar.js';
import { createMultiplayer } from './multiplayer.js';
import { requireSession, getEquipped, getCoins, recordWorldPlayed, addCoins, awardXp } from '../auth.js';
import { sfx, toggleMute, isMuted, startRetroArcadeMusic, stopRetroArcadeMusic } from './audio.js';

export function startOnline3DWorld({
  worldId,
  skyColor = '#38bdf8',
  fogColor = '#bae6fd',
  fogDensity = 0.0022,
  groundColor = '#22c55e',
  ambientTop = '#ffffff',
  ambientBottom = '#1e293b',
  sunColor = '#fffbeb',
  musicBpm = 165,
  spawn = [0, 0.5, 16],
  waterY = null,
  waterZMin = null,
  buildWorld,
}) {
  const user = requireSession();
  if (!user) return;
  const equipped = getEquipped(user.username);
  const displayName = user.displayName || user.username;

  const hudZone = document.getElementById('hud-zone');
  const hudOnline = document.getElementById('hud-online');
  const hudCol = document.getElementById('hud-col');
  const hudDb = document.getElementById('hud-db');
  const btnMute = document.getElementById('btn-mute');

  let earnedDb = 0;
  let colCount = 0;

  if (btnMute) {
    btnMute.textContent = isMuted() ? '🔇' : '🔊';
    btnMute.addEventListener('click', () => {
      const muted = toggleMute();
      btnMute.textContent = isMuted() ? '🔇' : '🔊';
      if (!muted) startRetroArcadeMusic(musicBpm);
    });
  }

  const engine = createEngine({ canvasId: 'game-canvas', fov: 62, near: 0.25, far: 540, exposure: 1.12, shadows: true });
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(skyColor);
  scene.fog = new THREE.FogExp2(fogColor, fogDensity);

  scene.add(new THREE.HemisphereLight(ambientTop, ambientBottom, 1.15));
  const sun = new THREE.DirectionalLight(sunColor, 1.4);
  sun.position.set(45, 80, 45);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.left = -85; sun.shadow.camera.right = 85;
  sun.shadow.camera.top = 85; sun.shadow.camera.bottom = -85;
  scene.add(sun);

  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(190, 190),
    new THREE.MeshStandardMaterial({ color: groundColor, roughness: 0.85 })
  );
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);

  const platforms = []; // { x, y, z, w, d }
  const walls = [];     // { x, z, w, h, d }
  const ramps = [];     // { x, zMin, zMax, w, yStart, yEnd }
  const jumpPads = [];  // { x, y, z, r, vy }
  const collectibles = []; // { mesh, collected }

  function addBox(x, y, z, w, h, d, color, isWall = false, isPlatform = false, emissive = null) {
    const matOpts = { color, roughness: 0.58 };
    if (emissive) { matOpts.emissive = emissive; matOpts.emissiveIntensity = 0.5; }
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshStandardMaterial(matOpts));
    m.position.set(x, y, z);
    m.castShadow = true;
    m.receiveShadow = true;
    scene.add(m);
    if (isWall) walls.push({ x, z, w, h, d });
    if (isPlatform) platforms.push({ x, y: y + h / 2, z, w, d });
    return m;
  }

  function addCollectible(x, y, z, color = '#fde047') {
    const m = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.75, 0),
      new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.55 })
    );
    m.position.set(x, y, z);
    scene.add(m);
    collectibles.push({ mesh: m, collected: false });
    return m;
  }

  function addJumpPad(x, y, z, color = '#38bdf8', vy = 32) {
    const pad = new THREE.Mesh(
      new THREE.CylinderGeometry(2.2, 2.5, 0.4, 18),
      new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.7 })
    );
    pad.position.set(x, y, z);
    scene.add(pad);
    jumpPads.push({ x, y, z, r: 2.4, vy });
  }

  const worldCtx = buildWorld?.({ THREE, scene, addBox, addCollectible, addJumpPad, ramps, platforms, walls }) || {};

  const avatar = createAvatar(displayName, { ...user, equipped });
  scene.add(avatar.group);

  const player = {
    pos: new THREE.Vector3(...spawn),
    vel: new THREE.Vector3(),
    yaw: Math.PI,
    onGround: true,
  };

  const controls = createControls(engine.canvas, { showAction: false, showJump: true, showCameraReset: true });
  controls.resetCamera(0, 0.28, 16);

  const mp = createMultiplayer({
    roomId: worldId,
    scene,
    session: user,
    equipped,
    enableSocialHud: true,
    onPlayersChange(list) {
      if (hudOnline) hudOnline.textContent = String(1 + list.length);
    },
  });

  recordWorldPlayed(user.username, worldId);

  const moveDir = new THREE.Vector3();
  const camTarget = new THREE.Vector3();
  let lastTime = performance.now();
  let paused = false;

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

    worldCtx.onTick?.(dt, now * 0.001);

    controls.moveVector(moveDir);
    const hasMove = moveDir.lengthSq() > 0.01;
    const speed = controls.sprintHeld() ? 22 : 15;
    if (hasMove) {
      player.vel.x += (moveDir.x * speed - player.vel.x) * (1 - Math.exp(-12 * dt));
      player.vel.z += (moveDir.z * speed - player.vel.z) * (1 - Math.exp(-12 * dt));
      const targetYaw = Math.atan2(moveDir.x, moveDir.z);
      let diff = targetYaw - player.yaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      player.yaw += diff * (1 - Math.exp(-12 * dt));
    } else {
      player.vel.x *= Math.exp(-10 * dt);
      player.vel.z *= Math.exp(-10 * dt);
    }

    const inWater = waterY !== null && waterZMin !== null && player.pos.z > waterZMin && player.pos.y <= waterY + 0.5;
    if (inWater) {
      player.vel.y -= 18 * dt;
      if (controls.jumpHeld()) player.vel.y = 11;
    } else {
      player.vel.y -= 42 * dt;
      if (player.onGround && controls.jumpHeld()) {
        player.vel.y = 20;
        player.onGround = false;
      }
    }

    const prevY = player.pos.y;
    player.pos.addScaledVector(player.vel, dt);

    for (const wl of walls) {
      const hx = wl.w / 2 + 0.9;
      const hz = wl.d / 2 + 0.9;
      const dx = player.pos.x - wl.x;
      const dz = player.pos.z - wl.z;
      if (Math.abs(dx) < hx && Math.abs(dz) < hz && player.pos.y < wl.h) {
        const ox = hx - Math.abs(dx);
        const oz = hz - Math.abs(dz);
        if (ox < oz) player.pos.x += dx >= 0 ? ox : -ox;
        else player.pos.z += dz >= 0 ? oz : -oz;
      }
    }

    let floorY = inWater ? waterY - 1.2 : 0;
    for (const p of platforms) {
      if (Math.abs(player.pos.x - p.x) <= p.w / 2 + 0.5 && Math.abs(player.pos.z - p.z) <= p.d / 2 + 0.5) {
        if (prevY >= p.y - 0.8 && p.y > floorY) floorY = p.y;
      }
    }
    for (const r of ramps) {
      if (Math.abs(player.pos.x - r.x) <= r.w / 2 && player.pos.z >= r.zMin && player.pos.z <= r.zMax) {
        const t = (player.pos.z - r.zMin) / (r.zMax - r.zMin);
        const ry = r.yStart + t * (r.yEnd - r.yStart);
        if (prevY >= ry - 1.0 && ry > floorY) floorY = ry;
      }
    }

    if (player.pos.y <= floorY) {
      player.pos.y = floorY;
      player.vel.y = 0;
      player.onGround = true;
    } else {
      player.onGround = false;
    }

    for (const jp of jumpPads) {
      if (Math.hypot(player.pos.x - jp.x, player.pos.z - jp.z) < jp.r && Math.abs(player.pos.y - jp.y) < 1.6) {
        player.vel.y = jp.vy;
        player.onGround = false;
        sfx.checkpoint?.();
      }
    }

    player.pos.x = Math.max(-88, Math.min(88, player.pos.x));
    player.pos.z = Math.max(-88, Math.min(88, player.pos.z));

    for (const c of collectibles) {
      if (c.collected) continue;
      c.mesh.rotation.y += 2.4 * dt;
      if (player.pos.distanceTo(c.mesh.position) < 2.3) {
        c.collected = true;
        c.mesh.visible = false;
        colCount++;
        const bonus = colCount === collectibles.length ? 40 : 8;
        earnedDb += bonus;
        addCoins(user.username, bonus, { source: worldId });
        awardXp(user.username, bonus);
        if (hudCol) hudCol.textContent = `${colCount}/${collectibles.length}`;
        if (hudDb) hudDb.textContent = `+${earnedDb} DB`;
        sfx.coin?.();
      }
    }

    if (hudZone && worldCtx.getZoneLabel) {
      hudZone.textContent = worldCtx.getZoneLabel(player.pos);
    }

    const horiz = Math.hypot(player.vel.x, player.vel.z);
    const anim = inWater ? 'swim' : (!player.onGround ? (player.vel.y > 0 ? 'jump' : 'fall') : (horiz > 1.2 ? 'walk' : 'idle'));
    avatar.group.position.copy(player.pos);
    avatar.group.rotation.y = player.yaw;
    avatar.animate(anim, horiz, dt);

    camTarget.set(player.pos.x, player.pos.y + 3.2, player.pos.z);
    controls.updateCamera(engine.camera, camTarget, dt);
    mp.update(dt, player.pos, player.yaw, anim, horiz, colCount, getCoins(user.username), {
      yaw: controls.yaw, pitch: controls.pitch, fov: engine.camera.fov, pos: engine.camera.position,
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
