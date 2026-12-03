// ULTRA-BLOX — Roblox-style 3D Ultrakill (Settings Boot, Chute Drop, Coin Ricochet, Dash/Slam, Online & Teams)
import * as THREE from 'three';
import { createEngine } from '../core/engine.js';
import { createControls } from '../game/controls.js';
import { createAvatar } from '../game/avatar.js';
import { createMultiplayer } from '../core/multiplayer.js';
import { requireSession, getEquipped, recordWorldPlayed, addCoins, awardXp } from '../auth.js';
import { submitLeaderboardScore } from '../supabase.js';
import { sfx, hapticPattern, toggleMute, isMuted, startRetroArcadeMusic, stopRetroArcadeMusic } from '../core/audio.js';

const STYLE_RANKS = [
  [0, 'D // DESTRUCTIVE'],
  [250, 'C // CHAOTIC'],
  [600, 'B // BRUTAL'],
  [1000, 'A // ANARCHIC'],
  [1600, 'S // SUPREME'],
  [2400, 'SS // SADISTIC'],
  [3500, 'ULTRA-BLOX!'],
];

const user = requireSession();
if (user) {
  const equipped = getEquipped(user.username);
  const displayName = user.displayName || user.username;

  const hudHp = document.getElementById('hud-hp');
  const hudScore = document.getElementById('hud-score');
  const hudTeam = document.getElementById('hud-team');
  const hudWave = document.getElementById('hud-wave');
  const ukRank = document.getElementById('uk-rank');
  const ukPts = document.getElementById('uk-pts');
  const startOverlay = document.getElementById('start-overlay');
  const overOverlay = document.getElementById('over-overlay');
  const overDesc = document.getElementById('over-desc');
  const btnStart = document.getElementById('btn-start');
  const btnAgain = document.getElementById('btn-again');
  const btnMute = document.getElementById('btn-mute');
  const fovSlider = document.getElementById('uk-fov');
  const fovValEl = document.getElementById('uk-fov-val');
  const vfxChk = document.getElementById('uk-vfx');
  const bgmChk = document.getElementById('uk-bgm');

  let selectedTeam = 'solo';
  document.querySelectorAll('.uk-team-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.uk-team-btn').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      selectedTeam = btn.getAttribute('data-team') || 'solo';
    });
  });

  const engine = createEngine({ canvasId: 'game-canvas', fov: 75, near: 0.25, far: 500, exposure: 1.1, shadows: true });
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#18050b');
  scene.fog = new THREE.FogExp2('#18050b', 0.0052);

  fovSlider?.addEventListener('input', () => {
    if (fovValEl) fovValEl.textContent = fovSlider.value;
    engine.camera.fov = Number(fovSlider.value) || 75;
    engine.camera.updateProjectionMatrix();
  });

  function syncMuteIcon() {
    if (btnMute) btnMute.textContent = isMuted() ? '🔇' : '🔊';
  }
  syncMuteIcon();
  btnMute?.addEventListener('click', () => {
    const muted = toggleMute();
    syncMuteIcon();
    if (!muted && running && bgmChk?.checked) startRetroArcadeMusic(132);
  });

  scene.add(new THREE.HemisphereLight('#fca5a5', '#0f172a', 1.1));
  const sun = new THREE.DirectionalLight('#fef08a', 1.5);
  sun.position.set(25, 60, 20);
  sun.castShadow = true;
  scene.add(sun);

  // Roblox-style blocky Prelude Industrial Arena + Chute Drop Shaft
  const floor = new THREE.Mesh(
    new THREE.BoxGeometry(84, 2, 84),
    new THREE.MeshStandardMaterial({ color: '#27272a', roughness: 0.7 })
  );
  floor.position.y = -1;
  floor.receiveShadow = true;
  scene.add(floor);

  const grid = new THREE.GridHelper(84, 21, '#ef4444', '#3f3f46');
  grid.position.y = 0.03;
  scene.add(grid);

  // Vertical Neon Chute Rings above spawn (y = 14..38)
  for (let ry = 14; ry <= 38; ry += 6) {
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(4.5, 0.25, 8, 24),
      new THREE.MeshBasicMaterial({ color: ry === 14 ? '#fde047' : '#ef4444' })
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.set(0, ry, 0);
    scene.add(ring);
  }

  // Blocky industrial pillars & cover blocks
  const pillarMat = new THREE.MeshStandardMaterial({ color: '#3f3f46', roughness: 0.6 });
  for (const [px, pz] of [[-18, -18], [18, -18], [-18, 18], [18, 18]]) {
    const p = new THREE.Mesh(new THREE.BoxGeometry(5, 16, 5), pillarMat);
    p.position.set(px, 8, pz);
    p.castShadow = true;
    scene.add(p);
  }

  const avatar = createAvatar(displayName, { ...user, equipped });
  scene.add(avatar.group);

  // Allied Team Wingman (visible in Red/Blue team mode!)
  const allyMesh = new THREE.Mesh(
    new THREE.BoxGeometry(1.6, 2.8, 1.2),
    new THREE.MeshStandardMaterial({ color: '#3b82f6', roughness: 0.4 })
  );
  allyMesh.position.set(4, 1.4, 4);
  allyMesh.visible = false;
  scene.add(allyMesh);
  let allyShootCd = 0;

  const player = {
    pos: new THREE.Vector3(0, 34, 0),
    vel: new THREE.Vector3(),
    yaw: Math.PI,
    onGround: false,
    hp: 100,
    stamina: 3,
    score: 0,
    stylePts: 0,
    shootCd: 0,
    dashCd: 0,
  };

  const controls = createControls(engine.canvas, {
    showAction: true, actionIcon: '🔫', actionLabel: 'Shoot', actionCode: 'KeyF', actionKey: 'f',
    showJump: true, showCameraReset: true,
  });
  controls.resetCamera(0, 0.25, 14);

  const mp = createMultiplayer({
    roomId: 'ultrakill',
    scene,
    session: user,
    equipped,
    enableSocialHud: true,
  });

  const enemies = [];
  const bullets = [];
  const coins = [];
  const sparks = [];
  const camDir = new THREE.Vector3();
  let wave = 1;
  let running = false;
  let fireHeld = false;

  function spawnSpark(x, y, z, color = '#ef4444', count = 10) {
    if (!vfxChk?.checked) return;
    const geo = new THREE.BoxGeometry(0.45, 0.45, 0.45);
    for (let i = 0; i < count; i++) {
      const mat = new THREE.MeshBasicMaterial({ color });
      const m = new THREE.Mesh(geo, mat);
      m.position.set(x, y, z);
      scene.add(m);
      sparks.push({ mesh: m, mat, vel: new THREE.Vector3((Math.random() - 0.5) * 18, 5 + Math.random() * 12, (Math.random() - 0.5) * 18), life: 0.65 });
    }
  }

  function spawnEnemyWave(w) {
    wave = w;
    if (hudWave) hudWave.textContent = `WAVE ${w}`;
    const cnt = 3 + w * 2;
    for (let i = 0; i < cnt; i++) {
      const g = new THREE.Group();
      const body = new THREE.Mesh(
        new THREE.BoxGeometry(1.5, 2.2, 1.1),
        new THREE.MeshStandardMaterial({ color: i % 3 === 0 ? '#a855f7' : '#dc2626', roughness: 0.4 })
      );
      body.position.y = 1.6;
      body.castShadow = true;
      g.add(body);
      const head = new THREE.Mesh(new THREE.BoxGeometry(1.0, 1.0, 1.0), new THREE.MeshStandardMaterial({ color: '#fde047' }));
      head.position.y = 3.2;
      g.add(head);
      const ang = (i / cnt) * Math.PI * 2;
      const dist = 20 + Math.random() * 14;
      g.position.set(Math.cos(ang) * dist, 0, Math.sin(ang) * dist);
      scene.add(g);
      enemies.push({ group: g, hp: 45 + w * 15, spd: 8 + Math.min(6, w * 0.6) });
    }
  }

  function getAimDir() {
    engine.camera.getWorldDirection(camDir);
    if (camDir.lengthSq() < 0.01) camDir.set(Math.sin(player.yaw), 0, Math.cos(player.yaw));
    return camDir.clone().normalize();
  }

  function fireShot(colorOverride = null, originOverride = null, dirOverride = null) {
    if (!running) return;
    if (!originOverride && player.shootCd > 0) return;
    if (!originOverride) player.shootCd = 0.2;
    const fwd = dirOverride ? dirOverride.clone().normalize() : getAimDir();
    if (!originOverride) player.yaw = Math.atan2(fwd.x, fwd.z);
    const orig = originOverride ? originOverride.clone() : player.pos.clone().add(new THREE.Vector3(0, 2.5, 0));
    const boltColor = colorOverride || (selectedTeam === 'blue' ? '#38bdf8' : (selectedTeam === 'red' ? '#f87171' : '#fde047'));
    const mat = new THREE.MeshBasicMaterial({ color: boltColor });
    const mesh = new THREE.Mesh(new THREE.SphereGeometry(0.36, 8, 8), mat);
    mesh.position.copy(orig);
    scene.add(mesh);
    bullets.push({ mesh, mat, vel: fwd.multiplyScalar(78), life: 1.3 });
    if (!originOverride) sfx.coin?.();
  }

  function tossCoin() {
    if (!running) return;
    const fwd = getAimDir();
    fwd.y += 0.45;
    fwd.normalize();
    const mesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.45, 0.45, 0.14, 12),
      new THREE.MeshBasicMaterial({ color: '#fde047' })
    );
    mesh.position.copy(player.pos).add(new THREE.Vector3(0, 2.5, 0));
    scene.add(mesh);
    coins.push({ mesh, vel: fwd.multiplyScalar(19), life: 3.2 });
  }

  controls.onKey = (e) => {
    if (e.code === 'KeyF' || e.code === 'KeyJ') fireShot();
    if (e.code === 'KeyE') tossCoin();
    if ((e.code === 'ShiftLeft' || e.code === 'ShiftRight') && running && player.stamina >= 1 && player.dashCd <= 0) {
      player.stamina -= 1;
      player.dashCd = 0.25;
      const fwd = getAimDir();
      fwd.y = 0;
      if (fwd.lengthSq() > 0.001) fwd.normalize();
      player.vel.addScaledVector(fwd, 32);
    }
    if (e.code === 'KeyC' && running && !player.onGround) {
      player.vel.y = -48;
    }
  };

  window.addEventListener('pointerdown', (e) => {
    if (!running || e.button !== 0) return;
    if (e.target.closest('button, a, .hud-top, .uk-overlay')) return;
    fireHeld = true;
    fireShot();
  });
  window.addEventListener('pointerup', () => { fireHeld = false; });
  window.addEventListener('blur', () => { fireHeld = false; });

  function updateHud() {
    if (hudHp) hudHp.textContent = `HP ${Math.max(0, Math.round(player.hp))} • STAMINA ${Math.floor(player.stamina)}`;
    if (hudScore) hudScore.textContent = String(player.score);
    if (hudTeam) hudTeam.textContent = selectedTeam.toUpperCase();
    let rank = STYLE_RANKS[0][1];
    for (const [thresh, lbl] of STYLE_RANKS) {
      if (player.stylePts >= thresh) rank = lbl;
    }
    if (ukRank) ukRank.textContent = rank;
    if (ukPts) ukPts.textContent = `STYLE: ${player.stylePts}`;
  }

  function startRun() {
    enemies.forEach((e) => scene.remove(e.group));
    enemies.length = 0;
    bullets.forEach((b) => { scene.remove(b.mesh); b.mat.dispose(); });
    bullets.length = 0;
    coins.forEach((c) => scene.remove(c.mesh));
    coins.length = 0;

    running = true;
    fireHeld = false;
    player.pos.set(0, 34, 0);
    player.vel.set(0, -10, 0);
    player.hp = 100;
    player.stamina = 3;
    player.score = 0;
    player.stylePts = 0;
    allyMesh.visible = selectedTeam !== 'solo';
    allyMesh.material.color.set(selectedTeam === 'blue' ? '#3b82f6' : '#ef4444');
    allyMesh.position.set(5, 1.4, 5);

    startOverlay.hidden = true;
    overOverlay.hidden = true;
    spawnEnemyWave(1);
    updateHud();
    if (bgmChk?.checked) startRetroArcadeMusic(132);
  }

  function gameOver() {
    running = false;
    fireHeld = false;
    stopRetroArcadeMusic();
    const db = Math.max(5, Math.round(player.score / 50));
    addCoins(user.username, db, { source: 'ultrakill' });
    awardXp(user.username, 35);
    recordWorldPlayed(user.username, 'ultrakill');
    if (player.score > 0) submitLeaderboardScore('ultrakill', player.score, user.username, displayName).catch(() => {});
    if (overDesc) overDesc.textContent = `Reached Wave ${wave} • Score: ${player.score} • Style: ${player.stylePts} • +${db} DB!`;
    overOverlay.hidden = false;
  }

  btnStart?.addEventListener('click', startRun);
  btnAgain?.addEventListener('click', startRun);

  const moveDir = new THREE.Vector3();
  const camTarget = new THREE.Vector3();
  let lastTime = performance.now();

  function animateLoop(now) {
    requestAnimationFrame(animateLoop);
    const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
    lastTime = now;

    if (running) {
      if (player.shootCd > 0) player.shootCd -= dt;
      if (player.dashCd > 0) player.dashCd -= dt;
      player.stamina = Math.min(3, player.stamina + dt * 0.75);
      if ((fireHeld || controls.keys.has('KeyF')) && player.shootCd <= 0) fireShot();

      controls.moveVector(moveDir);
      const hasMove = moveDir.lengthSq() > 0.01;
      if (hasMove) {
        player.vel.x += (moveDir.x * 20 - player.vel.x) * (1 - Math.exp(-12 * dt));
        player.vel.z += (moveDir.z * 20 - player.vel.z) * (1 - Math.exp(-12 * dt));
        const ty = Math.atan2(moveDir.x, moveDir.z);
        let diff = ty - player.yaw;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        player.yaw += diff * (1 - Math.exp(-14 * dt));
      } else {
        player.vel.x *= Math.exp(-9 * dt);
        player.vel.z *= Math.exp(-9 * dt);
      }

      player.vel.y -= 42 * dt;
      if (player.onGround && controls.jumpHeld()) {
        player.vel.y = 19;
        player.onGround = false;
      }
      player.pos.addScaledVector(player.vel, dt);
      if (player.pos.y <= 0) {
        if (!player.onGround && player.vel.y < -35) {
          spawnSpark(player.pos.x, 0.5, player.pos.z, '#f97316', 14);
          enemies.forEach((e) => {
            if (e.group.position.distanceTo(player.pos) < 8) e.hp -= 35;
          });
        }
        player.pos.y = 0;
        player.vel.y = 0;
        player.onGround = true;
      }
      player.pos.x = Math.max(-39, Math.min(39, player.pos.x));
      player.pos.z = Math.max(-39, Math.min(39, player.pos.z));

      // Allied team wingman
      if (selectedTeam !== 'solo' && enemies.length > 0) {
        const nearest = enemies[0];
        allyShootCd -= dt;
        const toP = new THREE.Vector3().subVectors(player.pos, allyMesh.position);
        toP.y = 0;
        if (toP.length() > 6) allyMesh.position.addScaledVector(toP.normalize(), 11 * dt);
        if (allyShootCd <= 0) {
          allyShootCd = 0.85;
          const aim = new THREE.Vector3().subVectors(nearest.group.position, allyMesh.position).add(new THREE.Vector3(0, 1.5, 0));
          fireShot(selectedTeam === 'blue' ? '#60a5fa' : '#f87171', allyMesh.position.clone().add(new THREE.Vector3(0, 0.8, 0)), aim);
        }
      }

      // Coins
      for (let i = coins.length - 1; i >= 0; i--) {
        const c = coins[i];
        c.life -= dt;
        c.vel.y -= 26 * dt;
        c.mesh.position.addScaledVector(c.vel, dt);
        c.mesh.rotation.y += 8 * dt;
        if (c.mesh.position.y < 0.2 || c.life <= 0) {
          scene.remove(c.mesh);
          coins.splice(i, 1);
        }
      }

      // Bullets & Coin Ricochet
      for (let i = bullets.length - 1; i >= 0; i--) {
        const b = bullets[i];
        b.life -= dt;
        b.mesh.position.addScaledVector(b.vel, dt);
        let hit = b.life <= 0;

        for (let ci = coins.length - 1; ci >= 0 && !hit; ci--) {
          if (b.mesh.position.distanceTo(coins[ci].mesh.position) < 2.5 && enemies.length) {
            scene.remove(coins[ci].mesh);
            coins.splice(ci, 1);
            const target = enemies[0];
            target.hp -= 90;
            player.stylePts += 350;
            spawnSpark(target.group.position.x, 2, target.group.position.z, '#fde047', 14);
            hit = true;
          }
        }
        for (const e of enemies) {
          if (hit) break;
          if (b.mesh.position.distanceTo(e.group.position.clone().add(new THREE.Vector3(0, 2, 0))) < 2.1) {
            e.hp -= 30;
            player.stylePts += 75;
            spawnSpark(b.mesh.position.x, b.mesh.position.y, b.mesh.position.z, '#ef4444', 8);
            hit = true;
          }
        }
        if (hit) {
          scene.remove(b.mesh);
          b.mat.dispose();
          bullets.splice(i, 1);
        }
      }

      // Enemies
      for (let i = enemies.length - 1; i >= 0; i--) {
        const e = enemies[i];
        if (e.hp <= 0) {
          if (e.group.position.distanceTo(player.pos) < 10) {
            player.hp = Math.min(100, player.hp + 20);
          }
          spawnSpark(e.group.position.x, 2, e.group.position.z, '#ef4444', 16);
          scene.remove(e.group);
          enemies.splice(i, 1);
          player.score += 100;
          player.stylePts += 150;
          hapticPattern?.([30]);
          continue;
        }
        const dir = new THREE.Vector3().subVectors(player.pos, e.group.position);
        dir.y = 0;
        const dist = dir.length();
        if (dist > 1.4) {
          dir.normalize();
          e.group.position.addScaledVector(dir, e.spd * dt);
        } else {
          player.hp -= 24 * dt;
          if (player.hp <= 0) {
            gameOver();
            break;
          }
        }
      }

      if (enemies.length === 0 && running) {
        spawnEnemyWave(wave + 1);
      }
      updateHud();
    }

    for (let i = sparks.length - 1; i >= 0; i--) {
      const s = sparks[i];
      s.life -= dt;
      s.vel.y -= 28 * dt;
      s.mesh.position.addScaledVector(s.vel, dt);
      if (s.life <= 0) {
        scene.remove(s.mesh);
        s.mat.dispose();
        sparks.splice(i, 1);
      }
    }

    const horiz = Math.hypot(player.vel.x, player.vel.z);
    avatar.group.position.copy(player.pos);
    avatar.group.rotation.y = player.yaw;
    avatar.animate(!player.onGround ? 'jump' : (horiz > 1.2 ? 'walk' : 'idle'), horiz, dt);

    camTarget.set(player.pos.x, player.pos.y + 3.0, player.pos.z);
    controls.updateCamera(engine.camera, camTarget, dt);

    mp.update(dt, player.pos, player.yaw, 'idle', horiz, wave, player.score, {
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
