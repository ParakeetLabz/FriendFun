// Battalion: Zombie Defense 3D — Squad Shooter, Weapon Upgrades, Ordnance & Boss Waves
import * as THREE from 'three';
import { createEngine } from '../core/engine.js';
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

const WEAPONS = [
  { name: 'Assault Rifle', dmg: 26, rate: 0.16, pellets: 1, spread: 0.04, color: '#fde047', cost: 0 },
  { name: 'Twin SMG', dmg: 22, rate: 0.095, pellets: 2, spread: 0.09, color: '#38bdf8', cost: 120 },
  { name: 'Heavy Shotgun', dmg: 24, rate: 0.42, pellets: 5, spread: 0.24, color: '#fb923c', cost: 260 },
  { name: 'Plasma Minigun', dmg: 32, rate: 0.065, pellets: 1, spread: 0.06, color: '#c084fc', cost: 480 },
];

const user = requireSession();
if (user) {
  const equipped = getEquipped(user.username);
  const displayName = user.displayName || user.username;

  const hudWeapon = document.getElementById('hud-weapon');
  const hudScore = document.getElementById('hud-score');
  const hudDb = document.getElementById('hud-db');
  const hudBaseHp = document.getElementById('hud-base-hp');
  const hudWave = document.getElementById('hud-wave');
  const pillSquad = document.getElementById('pill-squad');
  const pillKills = document.getElementById('pill-kills');
  const pillBoss = document.getElementById('pill-boss');
  const toastsEl = document.getElementById('bat-toasts');
  const startOverlay = document.getElementById('start-overlay');
  const overOverlay = document.getElementById('over-overlay');
  const overDesc = document.getElementById('over-desc');
  const btnStart = document.getElementById('btn-start');
  const btnAgain = document.getElementById('btn-again');
  const btnMute = document.getElementById('btn-mute');
  const btnUpgradeGun = document.getElementById('btn-upgrade-gun');
  const btnRecruit = document.getElementById('btn-recruit');
  const btnRepair = document.getElementById('btn-repair');
  const btnGrenade = document.getElementById('btn-grenade');
  const btnAirstrike = document.getElementById('btn-airstrike');
  const btnHumvee = document.getElementById('btn-humvee');

  function showToast(text) {
    if (!toastsEl) return;
    const el = document.createElement('div');
    el.className = 'bat-toast';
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
    if (!muted && running) startRetroArcadeMusic(145);
  });

  // --- Engine & Scene ---
  const engine = createEngine({
    canvasId: 'game-canvas',
    fov: 58,
    near: 0.25,
    far: 550,
    exposure: 1.15,
    shadows: true,
  });

  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#050816');
  scene.fog = new THREE.FogExp2('#050816', 0.0048);

  scene.add(new THREE.HemisphereLight('#67e8f9', '#090d1f', 1.05));
  const sun = new THREE.DirectionalLight('#fef9c3', 1.65);
  sun.position.set(28, 58, 30);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.left = -45;
  sun.shadow.camera.right = 45;
  sun.shadow.camera.top = 75;
  sun.shadow.camera.bottom = -35;
  scene.add(sun);

  // Sci-Fi Rim & Portal Lights
  const baseGlowLight = new THREE.PointLight('#22d3ee', 16, 42);
  baseGlowLight.position.set(0, 6, 6);
  scene.add(baseGlowLight);

  const portalLight = new THREE.PointLight('#c084fc', 35, 75);
  portalLight.position.set(0, 14, -68);
  scene.add(portalLight);

  // Starfield Backdrop
  const starPos = [];
  for (let i = 0; i < 240; i++) {
    starPos.push((Math.random() - 0.5) * 260, 12 + Math.random() * 90, -140 + Math.random() * 180);
  }
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute('position', new THREE.Float32BufferAttribute(starPos, 3));
  const stars = new THREE.Points(starGeo, new THREE.PointsMaterial({ color: '#e0f2fe', size: 0.7 }));
  scene.add(stars);

  // Hovering Alien Mothership in the distance
  const mothership = new THREE.Group();
  const saucerDisc = new THREE.Mesh(
    new THREE.CylinderGeometry(14, 18, 2.8, 32),
    new THREE.MeshStandardMaterial({ color: '#312e81', metalness: 0.75, roughness: 0.25 })
  );
  mothership.add(saucerDisc);
  const saucerDome = new THREE.Mesh(
    new THREE.SphereGeometry(7.2, 24, 16, 0, Math.PI * 2, 0, Math.PI / 2),
    new THREE.MeshStandardMaterial({ color: '#a855f7', emissive: '#9333ea', emissiveIntensity: 0.65, metalness: 0.5, roughness: 0.2 })
  );
  saucerDome.position.y = 1.2;
  mothership.add(saucerDome);
  const saucerRing = new THREE.Mesh(
    new THREE.TorusGeometry(16.2, 0.45, 10, 48),
    new THREE.MeshBasicMaterial({ color: '#22d3ee' })
  );
  saucerRing.rotation.x = Math.PI / 2;
  mothership.add(saucerRing);
  mothership.position.set(0, 24, -84);
  scene.add(mothership);

  // Battlefield Ground & Glowing Sci-Fi Lane Markings
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(66, 150),
    new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.78, metalness: 0.22 })
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.z = -35;
  ground.receiveShadow = true;
  scene.add(ground);

  const grid = new THREE.GridHelper(130, 32, '#0ea5e9', '#1e293b');
  grid.position.set(0, 0.03, -35);
  scene.add(grid);

  // Glowing side lane rails
  const railMat = new THREE.MeshStandardMaterial({ color: '#1e293b', metalness: 0.6, roughness: 0.35 });
  const railGlow = new THREE.MeshBasicMaterial({ color: '#38bdf8' });
  for (const rx of [-16.5, 16.5]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(1.2, 1.4, 90), railMat);
    rail.position.set(rx, 0.7, -34);
    rail.receiveShadow = true;
    scene.add(rail);
    const strip = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.25, 90), railGlow);
    strip.position.set(rx, 1.45, -34);
    scene.add(strip);
  }

  // Fortified Sci-Fi Bunker Barricade & Watchtowers at z = 6
  const BARRICADE_Z = 6;
  const wallMat = new THREE.MeshStandardMaterial({ color: '#334155', metalness: 0.58, roughness: 0.4 });
  const barricade = new THREE.Mesh(new THREE.BoxGeometry(32, 2.6, 2.4), wallMat);
  barricade.position.set(0, 1.3, BARRICADE_Z);
  barricade.castShadow = true;
  barricade.receiveShadow = true;
  scene.add(barricade);

  // Armored ribs + energy shield panel
  for (let rx = -12; rx <= 12; rx += 6) {
    const rib = new THREE.Mesh(new THREE.BoxGeometry(1.1, 3.1, 2.9), wallMat);
    rib.position.set(rx, 1.55, BARRICADE_Z);
    rib.castShadow = true;
    scene.add(rib);
  }
  const shieldWall = new THREE.Mesh(
    new THREE.BoxGeometry(31.5, 1.1, 0.18),
    new THREE.MeshBasicMaterial({ color: '#22d3ee', transparent: true, opacity: 0.28 })
  );
  shieldWall.position.set(0, 3.1, BARRICADE_Z - 0.8);
  scene.add(shieldWall);

  // Watchtower floodlight pylons
  for (const tx of [-15.5, 15.5]) {
    const tower = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.85, 8.5, 10), wallMat);
    tower.position.set(tx, 4.25, BARRICADE_Z);
    tower.castShadow = true;
    scene.add(tower);
    const beacon = new THREE.Mesh(
      new THREE.SphereGeometry(0.75, 12, 12),
      new THREE.MeshBasicMaterial({ color: '#22d3ee' })
    );
    beacon.position.set(tx, 8.8, BARRICADE_Z);
    scene.add(beacon);
  }

  // Defense Line Neon Strip
  const defenseStrip = new THREE.Mesh(
    new THREE.BoxGeometry(32, 0.22, 0.32),
    new THREE.MeshBasicMaterial({ color: '#4ade80' })
  );
  defenseStrip.position.set(0, 2.65, BARRICADE_Z - 1.0);
  scene.add(defenseStrip);

  // Commander Avatar
  const avatar = createAvatar(displayName, { ...user, equipped });
  scene.add(avatar.group);

  const player = {
    pos: new THREE.Vector3(0, 0, 10.5),
    yaw: Math.PI,
    shootCd: 0,
    weaponIdx: 0,
    cash: 0,
    score: 0,
    earnedDb: 0,
    kills: 0,
  };

  // --- Squad Soldiers, Bullets, Zombies, Explosions & Humvees ---
  const soldiers = []; // { mesh, x, z, cd }
  const bullets = [];  // { mesh, mat, vel, dmg, life }
  const zombies = [];  // { group, hp, maxHp, spd, dmg, reward, isBoss, z, x }
  const blasts = [];   // { mesh, mat, life, maxLife }
  const humvees = [];  // { mesh, z, x, life }

  function addSoldierMesh(x) {
    const g = new THREE.Group();
    const body = new THREE.Mesh(
      new THREE.BoxGeometry(1.1, 1.8, 0.9),
      new THREE.MeshStandardMaterial({ color: '#15803d', roughness: 0.5 })
    );
    body.position.y = 0.9;
    body.castShadow = true;
    g.add(body);
    const helmet = new THREE.Mesh(
      new THREE.SphereGeometry(0.48, 10, 10),
      new THREE.MeshStandardMaterial({ color: '#365314' })
    );
    helmet.position.y = 2.05;
    g.add(helmet);
    g.position.set(x, 0, 8.8);
    scene.add(g);
    soldiers.push({ group: g, x, z: 8.8, cd: Math.random() * 0.4 });
  }

  function spawnZombie(waveNum, isBoss = false) {
    const g = new THREE.Group();
    const scale = isBoss ? 2.2 : 1.0;
    const bodyColor = isBoss ? '#7e22ce' : (Math.random() < 0.35 ? '#06b6d4' : '#4f46e5');
    const body = new THREE.Mesh(
      new THREE.BoxGeometry(1.05 * scale, 1.85 * scale, 0.85 * scale),
      new THREE.MeshStandardMaterial({ color: bodyColor, roughness: 0.45, metalness: 0.25 })
    );
    body.position.y = 0.95 * scale;
    body.castShadow = true;
    g.add(body);

    const head = new THREE.Mesh(
      new THREE.SphereGeometry(0.46 * scale, 12, 12),
      new THREE.MeshStandardMaterial({
        color: isBoss ? '#c084fc' : '#22d3ee',
        emissive: isBoss ? '#9333ea' : '#0891b2',
        emissiveIntensity: 0.45,
      })
    );
    head.position.y = 2.25 * scale;
    g.add(head);

    // Alien glowing eyes & visor
    const eyeMat = new THREE.MeshBasicMaterial({ color: isBoss ? '#fde047' : '#a3e635' });
    for (const ex of [-0.18 * scale, 0.18 * scale]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.09 * scale, 8, 8), eyeMat);
      eye.position.set(ex, 2.28 * scale, 0.42 * scale);
      g.add(eye);
    }

    // Alien antennae
    const antMat = new THREE.MeshBasicMaterial({ color: isBoss ? '#f43f5e' : '#a3e635' });
    for (const ax of [-0.24 * scale, 0.24 * scale]) {
      const ant = new THREE.Mesh(new THREE.CylinderGeometry(0.05 * scale, 0.05 * scale, 0.48 * scale, 6), antMat);
      ant.position.set(ax, 2.75 * scale, 0);
      g.add(ant);
    }

    // Hovering plasma aura ring under alien bosses
    if (isBoss) {
      const bossRing = new THREE.Mesh(
        new THREE.RingGeometry(2.2, 2.7, 28),
        new THREE.MeshBasicMaterial({ color: '#c084fc', side: THREE.DoubleSide })
      );
      bossRing.rotation.x = -Math.PI / 2;
      bossRing.position.y = 0.08;
      g.add(bossRing);
    }

    const x = (Math.random() - 0.5) * 26;
    const z = -66 - Math.random() * 14;
    g.position.set(x, 0, z);
    scene.add(g);

    const maxHp = isBoss ? (420 + waveNum * 160) : (40 + waveNum * 18);
    zombies.push({
      group: g,
      x,
      z,
      hp: maxHp,
      maxHp,
      spd: isBoss ? 3.4 : (5.0 + Math.min(4.5, waveNum * 0.35) + Math.random() * 1.4),
      dmg: isBoss ? 14 : 5,
      reward: isBoss ? 140 : 22,
      isBoss,
      atkCd: 0,
    });
  }

  const bulletGeo = new THREE.CylinderGeometry(0.11, 0.11, 1.35, 8);
  bulletGeo.rotateX(Math.PI / 2);
  function fireBullet(ox, oy, oz, dirX, dirZ, dmg, color) {
    const mat = new THREE.MeshBasicMaterial({ color });
    const mesh = new THREE.Mesh(bulletGeo, mat);
    mesh.position.set(ox, oy, oz);
    mesh.rotation.y = Math.atan2(dirX, dirZ);
    scene.add(mesh);
    const len = Math.hypot(dirX, dirZ) || 1;
    bullets.push({
      mesh,
      mat,
      velX: (dirX / len) * 68,
      velZ: (dirZ / len) * 68,
      dmg,
      life: 1.4,
    });
  }

  function spawnExplosion(x, y, z, radius = 6, color = '#fb923c') {
    const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.8 });
    const mesh = new THREE.Mesh(new THREE.SphereGeometry(radius, 16, 16), mat);
    mesh.position.set(x, y, z);
    scene.add(mesh);
    blasts.push({ mesh, mat, life: 0.38, maxLife: 0.38 });
  }

  // --- Controls & Pointer Aim ---
  const keys = new Set();
  let pointerDown = false;
  let aimX = 0;

  window.addEventListener('keydown', (e) => {
    keys.add(e.code);
    if (!running) return;
    if (e.code === 'Digit1') triggerGrenade();
    if (e.code === 'Digit2') triggerAirstrike();
    if (e.code === 'Digit3') triggerHumvee();
    if (e.code === 'KeyE') repairBase();
  });
  window.addEventListener('keyup', (e) => keys.delete(e.code));

  engine.canvas.addEventListener('pointerdown', (e) => {
    pointerDown = true;
    aimX = ((e.clientX / Math.max(1, window.innerWidth)) - 0.5) * 32;
  });
  engine.canvas.addEventListener('pointermove', (e) => {
    aimX = ((e.clientX / Math.max(1, window.innerWidth)) - 0.5) * 32;
  });
  window.addEventListener('pointerup', () => { pointerDown = false; });

  // --- Match State ---
  let running = false;
  let wave = 1;
  let baseHp = 100;
  let toSpawn = 0;
  let spawnCd = 0;
  let waveBannerTimer = 0;
  let cdGrenade = 0;
  let cdAirstrike = 0;
  let cdHumvee = 0;

  function startWave(w) {
    wave = w;
    toSpawn = 7 + w * 4;
    spawnCd = 0.5;
    if (w % 3 === 0) {
      spawnZombie(w, true);
      showToast(`🛸 WAVE ${w} — ALIEN OVERLORD INCOMING!`);
    } else {
      showToast(`👽 WAVE ${w} ALIENS INCOMING!`);
    }
    updateHud();
  }

  function updateHud() {
    const wpn = WEAPONS[player.weaponIdx];
    if (hudWeapon) hudWeapon.textContent = `${wpn.name.toUpperCase()} • $${player.cash}`;
    if (hudScore) hudScore.textContent = String(player.score);
    if (hudDb) hudDb.textContent = `+${player.earnedDb} DB`;
    if (hudBaseHp) hudBaseHp.textContent = `BASE ${Math.max(0, Math.round(baseHp))}%`;
    if (hudWave) hudWave.textContent = `WAVE ${wave}`;
    if (pillSquad) pillSquad.textContent = `🪖 Squad: ${1 + soldiers.length}`;
    if (pillKills) pillKills.textContent = `👽 Kills: ${player.kills}`;

    const boss = zombies.find((z) => z.isBoss);
    if (pillBoss) {
      if (boss) {
        pillBoss.textContent = `🛸 ALIEN BOSS HP: ${Math.max(1, Math.round((boss.hp / boss.maxHp) * 100))}%`;
        pillBoss.hidden = false;
      } else {
        pillBoss.hidden = true;
      }
    }

    const nextWpn = WEAPONS[player.weaponIdx + 1];
    if (btnUpgradeGun) {
      if (nextWpn) {
        btnUpgradeGun.textContent = `🔫 ${nextWpn.name} ($${nextWpn.cost})`;
        btnUpgradeGun.disabled = !running || player.cash < nextWpn.cost;
      } else {
        btnUpgradeGun.textContent = '🔫 Max Weapon!';
        btnUpgradeGun.disabled = true;
      }
    }
    if (btnRecruit) btnRecruit.disabled = !running || player.cash < 100 || soldiers.length >= 6;
    if (btnRepair) btnRepair.disabled = !running || player.cash < 60 || baseHp >= 100;
    if (btnGrenade) {
      btnGrenade.textContent = cdGrenade > 0 ? `💣 ${Math.ceil(cdGrenade)}s` : '💣 Grenade [1]';
      btnGrenade.disabled = !running || cdGrenade > 0;
    }
    if (btnAirstrike) {
      btnAirstrike.textContent = cdAirstrike > 0 ? `✈️ ${Math.ceil(cdAirstrike)}s` : '✈️ Airstrike [2]';
      btnAirstrike.disabled = !running || cdAirstrike > 0;
    }
    if (btnHumvee) {
      btnHumvee.textContent = cdHumvee > 0 ? `🚙 ${Math.ceil(cdHumvee)}s` : '🚙 Humvee [3]';
      btnHumvee.disabled = !running || cdHumvee > 0;
    }
  }

  // --- Upgrades & Ordnance ---
  btnUpgradeGun?.addEventListener('click', () => {
    const next = WEAPONS[player.weaponIdx + 1];
    if (!running || !next || player.cash < next.cost) return;
    player.cash -= next.cost;
    player.weaponIdx++;
    sfx.checkpoint?.();
    showToast(`🔫 Unlocked ${next.name}!`);
    updateHud();
  });

  btnRecruit?.addEventListener('click', () => {
    if (!running || player.cash < 100 || soldiers.length >= 6) return;
    player.cash -= 100;
    const slotOffsets = [-9, 9, -5, 5, -13, 13];
    addSoldierMesh(slotOffsets[soldiers.length] || 0);
    sfx.checkpoint?.();
    showToast('🪖 Battalion Soldier Recruited!');
    updateHud();
  });

  function repairBase() {
    if (!running || player.cash < 60 || baseHp >= 100) return;
    player.cash -= 60;
    baseHp = Math.min(100, baseHp + 35);
    showToast('🔧 Barricade Repaired (+35%)');
    updateHud();
  }
  btnRepair?.addEventListener('click', repairBase);

  function triggerGrenade() {
    if (!running || cdGrenade > 0) return;
    cdGrenade = 7;
    const tx = aimX;
    const tz = -18;
    spawnExplosion(tx, 1.5, tz, 7.5, '#fb923c');
    sfx.crash?.() || sfx.hit?.();
    for (let i = zombies.length - 1; i >= 0; i--) {
      const z = zombies[i];
      if (Math.hypot(z.x - tx, z.z - tz) < 11) {
        z.hp -= 140;
      }
    }
    showToast('💣 Frag Grenade!');
    updateHud();
  }
  btnGrenade?.addEventListener('click', triggerGrenade);

  function triggerAirstrike() {
    if (!running || cdAirstrike > 0) return;
    cdAirstrike = 16;
    for (let i = 0; i < 4; i++) {
      const bx = (i - 1.5) * 7;
      const bz = -15 - i * 10;
      spawnExplosion(bx, 2, bz, 8.5, '#ef4444');
    }
    for (const z of zombies) {
      if (z.z < 5 && z.z > -62) z.hp -= 190;
    }
    hapticPattern?.([40, 30, 50]);
    showToast('✈️ AIRSTRIKE BARRAGE!');
    updateHud();
  }
  btnAirstrike?.addEventListener('click', triggerAirstrike);

  function triggerHumvee() {
    if (!running || cdHumvee > 0) return;
    cdHumvee = 22;
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(3.2, 2.0, 5.4),
      new THREE.MeshStandardMaterial({ color: '#4d7c0f', metalness: 0.45, roughness: 0.5 })
    );
    const hx = player.pos.x;
    mesh.position.set(hx, 1.0, 2);
    mesh.castShadow = true;
    scene.add(mesh);
    humvees.push({ mesh, x: hx, z: 2, life: 3.2 });
    showToast('🚙 Armored Humvee Deployed!');
    updateHud();
  }
  btnHumvee?.addEventListener('click', triggerHumvee);

  function clearEntities() {
    soldiers.forEach((s) => scene.remove(s.group));
    soldiers.length = 0;
    zombies.forEach((z) => scene.remove(z.group));
    zombies.length = 0;
    bullets.forEach((b) => { scene.remove(b.mesh); b.mat.dispose(); });
    bullets.length = 0;
    humvees.forEach((h) => scene.remove(h.mesh));
    humvees.length = 0;
  }

  function startMatch() {
    clearEntities();
    running = true;
    baseHp = 100;
    player.weaponIdx = 0;
    player.cash = 60;
    player.score = 0;
    player.earnedDb = 0;
    player.kills = 0;
    player.pos.set(0, 0, 10.5);
    cdGrenade = 0;
    cdAirstrike = 0;
    cdHumvee = 0;
    startOverlay.hidden = true;
    overOverlay.hidden = true;
    startWave(1);
    startRetroArcadeMusic(145);
  }

  function gameOver() {
    running = false;
    stopRetroArcadeMusic();
    awardXp(user.username, 45);
    recordWorldPlayed(user.username, 'battalion');
    updateChallengeProgress(user.username, 'battalion', 1);
    checkAutoBadges(user.username, { coins: getCoins(user.username) });
    if (player.score > 0) {
      submitLeaderboardScore('battalion', player.score, user.username, displayName).catch(() => {});
    }
    overDesc.textContent = `Survived to Wave ${wave} with ${player.kills} alien kills! Score: ${player.score} pts • Earned +${player.earnedDb} DB & +45 XP!`;
    overOverlay.hidden = false;
  }

  btnStart?.addEventListener('click', startMatch);
  btnAgain?.addEventListener('click', startMatch);

  // --- Online Multiplayer ---
  const mp = createMultiplayer({
    roomId: 'battalion',
    scene,
    session: user,
    equipped,
    enableSocialHud: true,
  });

  // --- Main Loop ---
  let lastTime = performance.now();
  let paused = document.hidden;
  let hudTick = 0;

  document.addEventListener('visibilitychange', () => {
    paused = document.hidden;
    lastTime = performance.now();
  });

  function animateLoop(now) {
    requestAnimationFrame(animateLoop);
    if (paused) return;

    const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
    lastTime = now;
    mothership.rotation.y += 0.35 * dt;
    mothership.position.y = 24 + Math.sin(now * 0.0015) * 1.4;

    if (running) {
      if (cdGrenade > 0) cdGrenade = Math.max(0, cdGrenade - dt);
      if (cdAirstrike > 0) cdAirstrike = Math.max(0, cdAirstrike - dt);
      if (cdHumvee > 0) cdHumvee = Math.max(0, cdHumvee - dt);
      if (player.shootCd > 0) player.shootCd -= dt;

      // Move commander along barricade bunker
      const moveX = (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) - (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0);
      const moveZ = (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0) - (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0);
      player.pos.x = Math.max(-14, Math.min(14, player.pos.x + moveX * 15 * dt));
      player.pos.z = Math.max(8, Math.min(16, player.pos.z + moveZ * 12 * dt));
      avatar.animate(moveX !== 0 || moveZ !== 0 ? 'walk' : 'idle', 10, dt);

      // Fire weapon (auto-fire when holding click / F / Space, or auto-engage nearest zombie)
      const wpn = WEAPONS[player.weaponIdx];
      const firing = pointerDown || keys.has('KeyF') || keys.has('Space') || zombies.length > 0;
      if (firing && player.shootCd <= 0 && zombies.length > 0) {
        player.shootCd = wpn.rate;
        let target = zombies[0];
        let bestZ = -999;
        for (const z of zombies) {
          if (z.z > bestZ) { bestZ = z.z; target = z; }
        }
        const dx = (pointerDown ? aimX : target.x) - player.pos.x;
        const dz = (pointerDown ? -25 : target.z) - player.pos.z;
        const baseAng = Math.atan2(dx, dz);
        player.yaw = baseAng;
        for (let p = 0; p < wpn.pellets; p++) {
          const ang = baseAng + (Math.random() - 0.5) * wpn.spread;
          fireBullet(player.pos.x, 1.9, player.pos.z - 0.8, Math.sin(ang), Math.cos(ang), wpn.dmg, wpn.color);
        }
      }

      // Squad soldiers auto-fire
      for (const s of soldiers) {
        s.cd -= dt;
        if (s.cd <= 0 && zombies.length > 0) {
          s.cd = 0.36;
          let nearest = zombies[0];
          let bestD2 = Infinity;
          for (const z of zombies) {
            const d2 = (z.x - s.x) ** 2 + (z.z - s.z) ** 2;
            if (d2 < bestD2) { bestD2 = d2; nearest = z; }
          }
          fireBullet(s.x, 1.6, s.z - 0.8, nearest.x - s.x, nearest.z - s.z, 18, '#4ade80');
        }
      }

      // Humvees plowing forward
      for (let i = humvees.length - 1; i >= 0; i--) {
        const h = humvees[i];
        h.life -= dt;
        h.z -= 28 * dt;
        h.mesh.position.z = h.z;
        for (const z of zombies) {
          if (Math.abs(z.x - h.x) < 2.8 && Math.abs(z.z - h.z) < 3.4) {
            z.hp -= 240 * dt * 6;
          }
        }
        if (h.life <= 0) {
          scene.remove(h.mesh);
          humvees.splice(i, 1);
        }
      }

      // Spawn wave zombies
      if (toSpawn > 0) {
        spawnCd -= dt;
        if (spawnCd <= 0) {
          toSpawn--;
          spawnCd = Math.max(0.28, 1.1 - wave * 0.06);
          spawnZombie(wave, false);
        }
      } else if (zombies.length === 0) {
        waveBannerTimer += dt;
        if (waveBannerTimer >= 1.6) {
          waveBannerTimer = 0;
          player.cash += 40 + wave * 10;
          const waveDb = 12;
          player.earnedDb += waveDb;
          addCoins(user.username, waveDb, { source: 'battalion_wave' });
          startWave(wave + 1);
        }
      }

      // Bullets step & collision
      for (let i = bullets.length - 1; i >= 0; i--) {
        const b = bullets[i];
        b.life -= dt;
        b.mesh.position.x += b.velX * dt;
        b.mesh.position.z += b.velZ * dt;
        let hit = b.life <= 0;
        if (!hit) {
          for (const z of zombies) {
            const r = z.isBoss ? 2.2 : 1.1;
            if (Math.abs(b.mesh.position.x - z.x) < r && Math.abs(b.mesh.position.z - z.z) < r) {
              z.hp -= b.dmg;
              hit = true;
              break;
            }
          }
        }
        if (hit) {
          scene.remove(b.mesh);
          b.mat.dispose();
          bullets.splice(i, 1);
        }
      }

      // Zombies advance & attack barricade
      for (let i = zombies.length - 1; i >= 0; i--) {
        const z = zombies[i];
        if (z.hp <= 0) {
          spawnExplosion(z.x, 1.5, z.z, z.isBoss ? 5.5 : 2.1, z.isBoss ? '#c084fc' : '#22d3ee');
          scene.remove(z.group);
          zombies.splice(i, 1);
          player.kills++;
          player.cash += z.reward;
          player.score += z.isBoss ? 400 : 50;
          const db = z.isBoss ? 15 : 1;
          player.earnedDb += db;
          addCoins(user.username, db, { source: 'battalion_kill' });
          continue;
        }
        if (z.z < BARRICADE_Z - 1.8) {
          z.z += z.spd * dt;
          z.group.position.z = z.z;
        } else {
          z.atkCd -= dt;
          if (z.atkCd <= 0) {
            z.atkCd = 0.85;
            baseHp = Math.max(0, baseHp - z.dmg);
            if (baseHp <= 0) {
              gameOver();
              break;
            }
          }
        }
      }

      hudTick += dt;
      if (hudTick >= 0.2) {
        hudTick = 0;
        updateHud();
      }
    }

    // Blasts fade
    for (let i = blasts.length - 1; i >= 0; i--) {
      const bl = blasts[i];
      bl.life -= dt;
      bl.mat.opacity = Math.max(0, (bl.life / bl.maxLife) * 0.8);
      if (bl.life <= 0) {
        scene.remove(bl.mesh);
        bl.mat.dispose();
        blasts.splice(i, 1);
      }
    }

    avatar.group.position.copy(player.pos);
    avatar.group.rotation.y = player.yaw;

    engine.camera.position.set(player.pos.x * 0.45, 16.5, 25.5);
    engine.camera.lookAt(player.pos.x * 0.35, 1.5, -14);

    mp.update(dt, player.pos, player.yaw, 'idle', 0, wave, player.score, {
      yaw: 0,
      pitch: 0.4,
      fov: engine.camera.fov,
      pos: engine.camera.position,
    });

    engine.renderer.render(scene, engine.camera);
  }

  updateHud();
  requestAnimationFrame(animateLoop);

  window.addEventListener('pagehide', () => {
    stopRetroArcadeMusic();
    mp.destroy();
    engine.dispose();
  });
}
