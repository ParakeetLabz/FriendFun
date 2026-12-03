// School Playground & Enterable Campus 3D — Rich Visuals, 4 Mini-Games & Online Hangout
import * as THREE from 'three';
import { createEngine } from '../core/engine.js';
import { createControls } from '../game/controls.js';
import { createAvatar } from '../game/avatar.js';
import { createMultiplayer } from '../core/multiplayer.js';
import { requireSession, getEquipped, getCoins, recordWorldPlayed, addCoins, awardXp } from '../auth.js';
import { sfx, toggleMute, isMuted, startRetroArcadeMusic, stopRetroArcadeMusic } from '../core/audio.js';

function makeSignTexture(text, bg = '#1e293b', fg = '#fde047', sub = '') {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 128;
  const ctx = c.getContext('2d');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 512, 128);
  ctx.strokeStyle = fg;
  ctx.lineWidth = 6;
  ctx.strokeRect(6, 6, 500, 116);
  ctx.fillStyle = fg;
  ctx.font = 'bold 44px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 256, sub ? 48 : 64);
  if (sub) {
    ctx.fillStyle = '#e2e8f0';
    ctx.font = 'bold 22px system-ui, sans-serif';
    ctx.fillText(sub, 256, 94);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const QUIZ_BANK = [
  { q: 'What is 12 × 8?', opts: ['86', '96', '104', '88'], ans: 1 },
  { q: 'Which planet is known as the Red Planet?', opts: ['Venus', 'Mars', 'Jupiter', 'Saturn'], ans: 1 },
  { q: 'What is 144 ÷ 12?', opts: ['11', '12', '13', '14'], ans: 1 },
  { q: 'How many sides does a hexagon have?', opts: ['5', '6', '7', '8'], ans: 1 },
  { q: 'What gas do plants breathe in?', opts: ['Oxygen', 'Nitrogen', 'CO2', 'Helium'], ans: 2 },
  { q: 'What is 15 + 27?', opts: ['42', '41', '43', '39'], ans: 0 },
];

const user = requireSession();
if (user) {
  const equipped = getEquipped(user.username);
  const displayName = user.displayName || user.username;

  const hudZone = document.getElementById('hud-zone');
  const hudOnline = document.getElementById('hud-online');
  const hudPasses = document.getElementById('hud-passes');
  const hudTargets = document.getElementById('hud-targets');
  const hudHoops = document.getElementById('hud-hoops');
  const hudDb = document.getElementById('hud-db');
  const toastsEl = document.getElementById('sch-toasts');
  const btnMute = document.getElementById('btn-mute');
  const btnQuizOpen = document.getElementById('btn-quiz-open');
  const quizOverlay = document.getElementById('quiz-overlay');
  const quizQ = document.getElementById('quiz-q');
  const quizOpts = document.getElementById('quiz-opts');
  const btnQuizClose = document.getElementById('btn-quiz-close');

  let earnedDb = 0;
  let hoopCount = 0;
  let targetHits = 0;
  let passCount = 0;

  function showToast(text) {
    if (!toastsEl) return;
    const el = document.createElement('div');
    el.className = 'sch-toast';
    el.textContent = String(text);
    toastsEl.appendChild(el);
    while (toastsEl.children.length > 3) toastsEl.firstChild.remove();
    setTimeout(() => el.remove(), 2600);
  }

  function grantDb(amount, source, msg) {
    earnedDb += amount;
    addCoins(user.username, amount, { source });
    awardXp(user.username, amount);
    if (hudDb) hudDb.textContent = `+${earnedDb} DB`;
    if (msg) showToast(msg);
  }

  function syncMuteIcon() {
    if (btnMute) btnMute.textContent = isMuted() ? '🔇' : '🔊';
  }
  syncMuteIcon();
  btnMute?.addEventListener('click', () => {
    const muted = toggleMute();
    syncMuteIcon();
    if (!muted) startRetroArcadeMusic(175);
  });

  const engine = createEngine({ canvasId: 'game-canvas', fov: 62, near: 0.25, far: 540, exposure: 1.12, shadows: true });
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#38bdf8');
  scene.fog = new THREE.FogExp2('#bae6fd', 0.002);

  scene.add(new THREE.HemisphereLight('#ffffff', '#1e293b', 1.2));
  const sun = new THREE.DirectionalLight('#fffbeb', 1.45);
  sun.position.set(48, 82, 48);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.left = -85; sun.shadow.camera.right = 85;
  sun.shadow.camera.top = 85; sun.shadow.camera.bottom = -85;
  scene.add(sun);

  // Glowing Sun + Fluffy Clouds
  const sunBall = new THREE.Mesh(new THREE.SphereGeometry(6, 16, 16), new THREE.MeshBasicMaterial({ color: '#fef08a' }));
  sunBall.position.set(60, 75, -80);
  scene.add(sunBall);
  const clouds = [];
  const cloudMat = new THREE.MeshBasicMaterial({ color: '#ffffff' });
  for (let i = 0; i < 10; i++) {
    const cg = new THREE.Group();
    for (let j = 0; j < 3; j++) {
      const puff = new THREE.Mesh(new THREE.BoxGeometry(5 + j, 2.2, 4), cloudMat);
      puff.position.set((j - 1) * 3.5, (j % 2) * 0.9, 0);
      cg.add(puff);
    }
    cg.position.set(-70 + i * 16, 36 + (i % 3) * 5, -55 + (i % 4) * 28);
    scene.add(cg);
    clouds.push(cg);
  }

  // Grass Campus & Paved Walkway
  const grass = new THREE.Mesh(
    new THREE.PlaneGeometry(180, 180),
    new THREE.MeshStandardMaterial({ color: '#22c55e', roughness: 0.85 })
  );
  grass.rotation.x = -Math.PI / 2;
  grass.receiveShadow = true;
  scene.add(grass);

  const platforms = [];
  const walls = [];
  function addBox(x, y, z, w, h, d, color, isWall = false, isPlatform = false) {
    const m = new THREE.Mesh(
      new THREE.BoxGeometry(w, h, d),
      new THREE.MeshStandardMaterial({ color, roughness: 0.62 })
    );
    m.position.set(x, y, z);
    m.castShadow = true;
    m.receiveShadow = true;
    scene.add(m);
    if (isWall) walls.push({ x, z, w, h, d });
    if (isPlatform) platforms.push({ x, y: y + h / 2, z, w, d });
    return m;
  }

  // Sidewalk & Crosswalk to Front Doors
  addBox(0, 0.05, 8, 9, 0.1, 32, '#94a3b8');
  for (let cz = 0; cz <= 18; cz += 3.5) addBox(0, 0.08, cz, 5.5, 0.04, 1.4, '#f8fafc');

  // Campus Trees & Benches
  function addTree(tx, tz) {
    addBox(tx, 2.2, tz, 1.2, 4.4, 1.2, '#78350f', true);
    const leaves = new THREE.Mesh(new THREE.BoxGeometry(4.6, 4.2, 4.6), new THREE.MeshStandardMaterial({ color: '#15803d', roughness: 0.8 }));
    leaves.position.set(tx, 6.0, tz);
    leaves.castShadow = true;
    scene.add(leaves);
  }
  for (const [tx, tz] of [[-42, -35], [-42, -5], [-42, 35], [42, -35], [42, -5], [42, 35], [-34, 46], [34, 46]]) {
    addTree(tx, tz);
  }
  addBox(-7, 0.5, 4, 3.5, 0.5, 1.4, '#92400e', true, true);
  addBox(7, 0.5, 4, 3.5, 0.5, 1.4, '#92400e', true, true);

  // === PLAYGROUND (West Yard) ===
  addBox(-16, 0.1, 22, 28, 0.2, 24, '#0284c7');
  // 5-Stage Obby Tower
  addBox(-24, 1.1, 22, 5, 2.2, 5, '#ef4444', false, true);
  addBox(-18, 2.0, 22, 3.6, 0.6, 3.6, '#facc15', false, true);
  addBox(-12.5, 2.9, 22, 3.6, 0.6, 3.6, '#22c55e', false, true);
  addBox(-7, 3.8, 22, 3.6, 0.6, 3.6, '#38bdf8', false, true);
  addBox(-5, 4.7, 16, 4.8, 0.8, 4.8, '#a855f7', false, true);

  const trophy = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.95, 0),
    new THREE.MeshStandardMaterial({ color: '#fde047', emissive: '#ca8a04', emissiveIntensity: 0.45 })
  );
  trophy.position.set(-5, 6.2, 16);
  scene.add(trophy);

  // Yellow Slide (with sloped physics)
  const slide = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.4, 9), new THREE.MeshStandardMaterial({ color: '#facc15' }));
  slide.position.set(-24, 1.35, 29);
  slide.rotation.x = 0.28;
  scene.add(slide);

  // Pink Bouncy Trampoline
  addBox(-6, 0.25, 31, 4.8, 0.5, 4.8, '#ec4899', false, true);

  // Animated Swing Set
  addBox(-34, 3.2, 20, 0.4, 6.4, 0.4, '#e2e8f0', true);
  addBox(-34, 3.2, 28, 0.4, 6.4, 0.4, '#e2e8f0', true);
  addBox(-34, 6.4, 24, 0.4, 0.4, 8.8, '#e2e8f0');
  const swingPivots = [];
  for (const sz of [22.2, 25.8]) {
    const piv = new THREE.Group();
    piv.position.set(-34, 6.2, sz);
    const rope = new THREE.Mesh(new THREE.BoxGeometry(0.15, 4.2, 0.15), new THREE.MeshStandardMaterial({ color: '#cbd5e1' }));
    rope.position.y = -2.1;
    const seat = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.25, 1.6), new THREE.MeshStandardMaterial({ color: '#ef4444' }));
    seat.position.y = -4.2;
    piv.add(rope, seat);
    scene.add(piv);
    swingPivots.push(piv);
  }

  // Spinning Merry-Go-Round
  const mgr = new THREE.Group();
  mgr.position.set(-16, 0.35, 39);
  const mgrDisc = new THREE.Mesh(new THREE.CylinderGeometry(4.2, 4.2, 0.4, 20), new THREE.MeshStandardMaterial({ color: '#f97316' }));
  mgr.add(mgrDisc);
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2;
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.25, 1.8, 0.25), new THREE.MeshStandardMaterial({ color: '#fde047' }));
    bar.position.set(Math.cos(a) * 3.2, 1.0, Math.sin(a) * 3.2);
    mgr.add(bar);
  }
  scene.add(mgr);

  // === BASKETBALL COURT & DODGEBALL TARGET GALLERY (East Yard) ===
  addBox(22, 0.12, 22, 22, 0.24, 30, '#9a3412');
  addBox(22, 3.2, 8.5, 0.6, 6.4, 0.6, '#e2e8f0', true);
  addBox(22, 5.5, 9.0, 4.4, 2.8, 0.3, '#f8fafc');
  const hoop = new THREE.Mesh(new THREE.TorusGeometry(0.95, 0.1, 8, 20), new THREE.MeshBasicMaterial({ color: '#f97316' }));
  hoop.rotation.x = Math.PI / 2;
  hoop.position.set(22, 4.6, 10.2);
  scene.add(hoop);

  const ballMesh = new THREE.Mesh(new THREE.SphereGeometry(0.7, 16, 16), new THREE.MeshStandardMaterial({ color: '#f97316', roughness: 0.5 }));
  const ballPos = new THREE.Vector3(22, 0.7, 22);
  const ballVel = new THREE.Vector3();
  ballMesh.position.copy(ballPos);
  ballMesh.castShadow = true;
  scene.add(ballMesh);

  // Moving Dodgeball Targets (South-East Wall)
  addBox(36, 3.5, 22, 1.2, 7, 22, '#334155', true);
  const targets = [];
  for (let i = 0; i < 4; i++) {
    const tMesh = new THREE.Mesh(new THREE.CylinderGeometry(1.3, 1.3, 0.4, 16), new THREE.MeshBasicMaterial({ color: i % 2 === 0 ? '#ef4444' : '#fde047' }));
    tMesh.rotation.z = Math.PI / 2;
    tMesh.position.set(35.1, 2.5 + (i % 2) * 2.2, 14 + i * 5.2);
    scene.add(tMesh);
    targets.push({ mesh: tMesh, baseZ: 14 + i * 5.2, phase: i * 1.4, cooldown: 0 });
  }
  const dodgeballs = [];

  // === ENTERABLE SCHOOL BUILDING ("DASHBLOX HIGH") ===
  addBox(0, 0.08, -28, 58, 0.16, 42, '#e2e8f0');
  const roofMesh = addBox(0, 13.5, -28, 60, 0.8, 44, '#991b1b');
  // Clock Tower + Flagpole
  const clockTower = addBox(0, 17, -12, 8, 7, 8, '#b91c1c');
  const clockFace = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.2, 0.3, 20), new THREE.MeshBasicMaterial({ color: '#fef9c3' }));
  clockFace.rotation.x = Math.PI / 2;
  clockFace.position.set(0, 17.5, -7.8);
  scene.add(clockFace);
  addBox(-24, 9, -4, 0.3, 18, 0.3, '#e2e8f0');
  const flagMesh = new THREE.Mesh(new THREE.BoxGeometry(4, 2.2, 0.2), new THREE.MeshBasicMaterial({ color: '#38bdf8' }));
  flagMesh.position.set(-22, 16.8, -4);
  scene.add(flagMesh);

  const frontWallL = addBox(-17.5, 6, -8, 23, 12, 1.6, '#b91c1c', true);
  const frontWallR = addBox(17.5, 6, -8, 23, 12, 1.6, '#b91c1c', true);
  const doorHeader = addBox(0, 10.5, -8, 12, 3, 1.6, '#b91c1c');
  addBox(0, 6, -49, 58, 12, 1.6, '#b91c1c', true);
  addBox(-29, 6, -28, 1.6, 12, 42, '#b91c1c', true);
  addBox(29, 6, -28, 1.6, 12, 42, '#b91c1c', true);

  const schoolSign = new THREE.Mesh(
    new THREE.BoxGeometry(18, 3.2, 0.5),
    new THREE.MeshBasicMaterial({ map: makeSignTexture('DASHBLOX HIGH', '#1e293b', '#fde047', 'OPEN CAMPUS & RECESS') })
  );
  schoolSign.position.set(0, 10.8, -6.9);
  scene.add(schoolSign);

  // Lockers, Classroom Chalkboard & Desks, Cafeteria
  for (let lz = -13; lz >= -41; lz -= 4) addBox(-26.8, 2.2, lz, 1.8, 4.4, 3.2, '#2563eb', true);
  const chalkTex = makeSignTexture('POP QUIZ! (Press E)', '#14532d', '#fde047', '2+2=4 • DASHBLOX 101');
  const chalkboard = new THREE.Mesh(new THREE.BoxGeometry(14, 4.6, 0.4), new THREE.MeshBasicMaterial({ map: chalkTex }));
  chalkboard.position.set(-15, 4.2, -47.7);
  scene.add(chalkboard);

  for (const dx of [-19, -12]) {
    for (const dz of [-18, -26, -34]) addBox(dx, 0.9, dz, 3.0, 1.8, 2.2, '#ca8a04', true, true);
  }
  // Cafeteria Tables & Vending Machine
  for (const cx of [12, 21]) {
    for (const cz of [-19, -32]) addBox(cx, 1.0, cz, 5.4, 1.2, 3.2, '#f59e0b', true, true);
  }
  addBox(26.5, 2.6, -42, 2.4, 5.2, 3.2, '#38bdf8', true);

  // === 6 COLLECTIBLE GOLDEN APPLES ===
  const appleLocations = [
    [-5, 6.2, 16],     // Obby top
    [-24, 2.5, 27],    // Top of Slide
    [22, 1.6, 33],     // Basketball Court
    [-15, 2.4, -44],   // Classroom Chalkboard
    [16, 2.4, -26],    // Cafeteria
    [-24, 1.6, -26],   // Hallway Lockers
  ];
  const apples = appleLocations.map(([x, y, z]) => {
    const m = new THREE.Mesh(new THREE.SphereGeometry(0.65, 12, 12), new THREE.MeshStandardMaterial({ color: '#fde047', emissive: '#eab308', emissiveIntensity: 0.5 }));
    m.position.set(x, y, z);
    scene.add(m);
    return { mesh: m, collected: false };
  });

  // --- Avatar & Controls ---
  const avatar = createAvatar(displayName, { ...user, equipped });
  scene.add(avatar.group);

  const player = {
    pos: new THREE.Vector3(0, 0.2, 14),
    vel: new THREE.Vector3(),
    yaw: Math.PI,
    onGround: true,
    enteredSchool: false,
    clearedObby: false,
  };

  const controls = createControls(engine.canvas, {
    showAction: true, actionIcon: '🏐', actionLabel: 'Throw', actionCode: 'KeyF', actionKey: 'f',
    showJump: true, showCameraReset: true,
  });
  controls.resetCamera(0, 0.28, 16);

  const mp = createMultiplayer({
    roomId: 'school',
    scene,
    session: user,
    equipped,
    enableSocialHud: true,
    onPlayersChange(list) {
      if (hudOnline) hudOnline.textContent = String(1 + list.length);
    },
  });

  recordWorldPlayed(user.username, 'school');

  let throwCd = 0;
  function throwDodgeball() {
    if (throwCd > 0) return;
    throwCd = 0.25;
    const dir = new THREE.Vector3();
    engine.camera.getWorldDirection(dir);
    if (dir.lengthSq() < 0.01) dir.set(Math.sin(player.yaw), 0.1, Math.cos(player.yaw));
    dir.normalize();
    const mesh = new THREE.Mesh(new THREE.SphereGeometry(0.45, 10, 10), new THREE.MeshStandardMaterial({ color: '#ef4444' }));
    mesh.position.copy(player.pos).add(new THREE.Vector3(0, 2.4, 0));
    scene.add(mesh);
    dodgeballs.push({ mesh, vel: dir.multiplyScalar(42), life: 2.2 });
    sfx.coin?.();
  }

  function openQuiz() {
    if (!quizOverlay || !quizQ || !quizOpts) return;
    const item = QUIZ_BANK[Math.floor(Math.random() * QUIZ_BANK.length)];
    quizQ.textContent = item.q;
    quizOpts.innerHTML = '';
    item.opts.forEach((opt, idx) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'btn btn-ghost';
      b.textContent = opt;
      b.addEventListener('click', () => {
        quizOverlay.hidden = true;
        if (idx === item.ans) {
          sfx.win?.();
          grantDb(15, 'school_quiz', '🧠 Correct! +15 DB!');
        } else {
          showToast('❌ Wrong answer — try another question!');
        }
      });
      quizOpts.appendChild(b);
    });
    quizOverlay.hidden = false;
  }

  btnQuizOpen?.addEventListener('click', openQuiz);
  btnQuizClose?.addEventListener('click', () => { if (quizOverlay) quizOverlay.hidden = true; });

  document.querySelectorAll('[data-tp]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const dest = btn.getAttribute('data-tp');
      player.vel.set(0, 0, 0);
      if (dest === 'playground') player.pos.set(-16, 0.5, 14);
      if (dest === 'court') player.pos.set(16, 0.5, 22);
      if (dest === 'classroom') player.pos.set(-15, 0.5, -36);
      if (dest === 'cafeteria') player.pos.set(15, 0.5, -24);
      sfx.checkpoint?.();
    });
  });

  controls.onKey = (e) => {
    if (e.code === 'KeyF') throwDodgeball();
    if (e.code === 'KeyE') openQuiz();
  };
  window.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    if (e.target.closest('button, a, .hud-top, .sch-quickbar, .sch-quiz-overlay')) return;
    throwDodgeball();
  });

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
    const tSec = now * 0.001;
    if (throwCd > 0) throwCd -= dt;

    // Animate campus props
    trophy.rotation.y += 2.2 * dt;
    mgr.rotation.y += 1.4 * dt;
    flagMesh.rotation.y = Math.sin(tSec * 3) * 0.22;
    swingPivots.forEach((p, idx) => { p.rotation.z = Math.sin(tSec * 2.2 + idx) * 0.35; });
    clouds.forEach((c) => {
      c.position.x += 1.2 * dt;
      if (c.position.x > 95) c.position.x = -95;
    });

    controls.moveVector(moveDir);
    const hasMove = moveDir.lengthSq() > 0.01;
    const speed = controls.sprintHeld() ? 20 : 14;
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

    player.vel.y -= 42 * dt;
    if (player.onGround && controls.jumpHeld()) {
      player.vel.y = 19;
      player.onGround = false;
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

    let floorY = 0;
    for (const p of platforms) {
      if (Math.abs(player.pos.x - p.x) <= p.w / 2 + 0.5 && Math.abs(player.pos.z - p.z) <= p.d / 2 + 0.5) {
        if (prevY >= p.y - 0.6 && p.y > floorY) floorY = p.y;
      }
    }
    if (Math.abs(player.pos.x + 24) <= 1.8 && player.pos.z >= 24.5 && player.pos.z <= 33.5) {
      const t = (player.pos.z - 24.5) / 9;
      const slideY = (1 - t) * 2.2;
      if (prevY >= slideY - 0.8 && slideY > floorY) {
        floorY = slideY;
        player.vel.z = Math.max(player.vel.z, 12);
      }
    }
    if (player.pos.distanceTo(mgr.position) < 4.2 && prevY >= 0.3) {
      floorY = Math.max(floorY, 0.55);
    }

    if (player.pos.y <= floorY) {
      player.pos.y = floorY;
      player.vel.y = 0;
      player.onGround = true;
      if (Math.abs(player.pos.x + 6) <= 2.5 && Math.abs(player.pos.z - 31) <= 2.5) {
        player.vel.y = 28;
        player.onGround = false;
        sfx.checkpoint?.();
      }
    } else {
      player.onGround = false;
    }

    player.pos.x = Math.max(-82, Math.min(82, player.pos.x));
    player.pos.z = Math.max(-82, Math.min(82, player.pos.z));

    // Basketball
    if (player.pos.distanceTo(ballPos) < 1.9) {
      const push = new THREE.Vector3().subVectors(ballPos, player.pos);
      push.y = 0;
      if (push.lengthSq() > 0.001) push.normalize();
      ballVel.x = push.x * 16 + player.vel.x * 0.7;
      ballVel.z = push.z * 16 + player.vel.z * 0.7;
      ballVel.y = Math.max(ballVel.y, 12);
      sfx.coin?.();
    }
    ballVel.y -= 28 * dt;
    ballPos.addScaledVector(ballVel, dt);
    if (ballPos.y < 0.7) {
      ballPos.y = 0.7;
      ballVel.y = Math.abs(ballVel.y) * 0.65;
      ballVel.x *= 0.95;
      ballVel.z *= 0.95;
    }
    if (ballPos.distanceTo(hoop.position) < 1.35) {
      hoopCount++;
      if (hudHoops) hudHoops.textContent = `🏀 ${hoopCount} HOOPS`;
      grantDb(10, 'school_hoop', `🏀 SWISH! (${hoopCount}) +10 DB!`);
      ballPos.set(22, 2.2, 22);
      ballVel.set(0, 0, 0);
      sfx.win?.();
    }
    ballMesh.position.copy(ballPos);

    // Dodgeball Targets
    targets.forEach((tg) => {
      if (tg.cooldown > 0) tg.cooldown -= dt;
      tg.mesh.visible = tg.cooldown <= 0;
      tg.mesh.position.z = tg.baseZ + Math.sin(tSec * 2 + tg.phase) * 2.2;
    });
    for (let i = dodgeballs.length - 1; i >= 0; i--) {
      const db = dodgeballs[i];
      db.life -= dt;
      db.vel.y -= 18 * dt;
      db.mesh.position.addScaledVector(db.vel, dt);
      let remove = db.life <= 0 || db.mesh.position.y < 0.2;
      for (const tg of targets) {
        if (!remove && tg.cooldown <= 0 && db.mesh.position.distanceTo(tg.mesh.position) < 1.9) {
          tg.cooldown = 3.0;
          targetHits++;
          if (hudTargets) hudTargets.textContent = String(targetHits);
          grantDb(8, 'school_target', `🎯 Target Hit! +8 DB!`);
          sfx.checkpoint?.();
          remove = true;
        }
      }
      if (remove) {
        scene.remove(db.mesh);
        dodgeballs.splice(i, 1);
      }
    }

    // Golden Apples
    apples.forEach((ap) => {
      if (ap.collected) return;
      ap.mesh.rotation.y += 2.5 * dt;
      if (player.pos.distanceTo(ap.mesh.position) < 2.2) {
        ap.collected = true;
        ap.mesh.visible = false;
        passCount++;
        if (hudPasses) hudPasses.textContent = `${passCount}/6`;
        sfx.win?.();
        if (passCount === 6) grantDb(60, 'school_apples', '🍎 ALL 6 APPLES FOUND! +60 DB!');
        else grantDb(10, 'school_apple', `🍎 Golden Apple ${passCount}/6! +10 DB!`);
      }
    });

    // Zone detection & interior camera clarity
    const inside = player.pos.z < -8 && player.pos.z > -49 && Math.abs(player.pos.x) < 29;
    frontWallL.visible = !inside;
    frontWallR.visible = !inside;
    doorHeader.visible = !inside;
    roofMesh.visible = !inside;
    clockTower.visible = !inside;
    clockFace.visible = !inside;
    schoolSign.visible = !inside;
    if (inside && controls.targetDist > 10) controls.targetDist = 10;

    if (hudZone) {
      if (!inside) hudZone.textContent = '🛝 PLAYGROUND';
      else if (player.pos.x < -3) hudZone.textContent = '📚 CLASSROOM';
      else if (player.pos.x > 5) hudZone.textContent = '🍕 CAFETERIA';
      else hudZone.textContent = '🏫 SCHOOL HALLWAY';
    }
    if (inside && !player.enteredSchool) {
      player.enteredSchool = true;
      grantDb(15, 'school_inside', '🏫 Entered DashBlox High! +15 DB!');
      sfx.checkpoint?.();
    }
    if (!player.clearedObby && player.pos.y >= 4.9 && Math.abs(player.pos.x + 5) < 3 && Math.abs(player.pos.z - 16) < 3) {
      player.clearedObby = true;
      grantDb(25, 'school_obby', '🏆 Cleared Playground Obby! +25 DB!');
      sfx.win?.();
    }

    const horiz = Math.hypot(player.vel.x, player.vel.z);
    const anim = !player.onGround ? (player.vel.y > 0 ? 'jump' : 'fall') : (horiz > 1.2 ? 'walk' : 'idle');
    avatar.group.position.copy(player.pos);
    avatar.group.rotation.y = player.yaw;
    avatar.animate(anim, horiz, dt);

    camTarget.set(player.pos.x, player.pos.y + 3.2, player.pos.z);
    controls.updateCamera(engine.camera, camTarget, dt);

    mp.update(dt, player.pos, player.yaw, anim, horiz, hoopCount + targetHits, getCoins(user.username), {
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
