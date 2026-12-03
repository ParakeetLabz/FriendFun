// 99 Nights in the Forest — Expanded 3D Forest, Deep Mine Cavern, Missing Friends & Camp.
import * as THREE from 'three';

function createRng(seed = 9901) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const WORLD_HALF = 84;
export const MINE_CENTER = new THREE.Vector3(56, 0, -50);
export const MINE_ENTRANCE = new THREE.Vector3(41, 0, -37);

export function isInsideMine(x, z) {
  return Math.hypot(x - MINE_CENTER.x, z - MINE_CENTER.z) < 18.5;
}

export function buildForestWorld(scene) {
  const rand = createRng(992026);
  const dayBg = new THREE.Color('#60a5fa');
  const nightBg = new THREE.Color('#050814');
  const bloodBg = new THREE.Color('#28050d');
  const mineBg = new THREE.Color('#070a12');
  const dayFog = new THREE.Color('#93c5fd');
  const nightFog = new THREE.Color('#091024');
  const bloodFog = new THREE.Color('#3b0a14');
  const mineFog = new THREE.Color('#0b1120');
  const tmpColor = new THREE.Color();

  scene.background = dayBg.clone();
  scene.fog = new THREE.FogExp2('#93c5fd', 0.0085);

  const hemi = new THREE.HemisphereLight('#fef3c7', '#14532d', 0.95);
  scene.add(hemi);

  const dirLight = new THREE.DirectionalLight('#fffbeb', 1.15);
  dirLight.position.set(38, 56, 28);
  dirLight.castShadow = true;
  dirLight.shadow.mapSize.set(1024, 1024);
  dirLight.shadow.camera.near = 4;
  dirLight.shadow.camera.far = 160;
  dirLight.shadow.camera.left = -65;
  dirLight.shadow.camera.right = 65;
  dirLight.shadow.camera.top = 65;
  dirLight.shadow.camera.bottom = -65;
  scene.add(dirLight);

  // --- Expanded Ground (210x210 with 168x168 playable forest) ---
  const ground = new THREE.Mesh(
    new THREE.BoxGeometry(220, 0.5, 220),
    new THREE.MeshStandardMaterial({ color: '#1b4322', roughness: 0.96 }),
  );
  ground.position.set(0, -0.25, 0);
  ground.receiveShadow = true;
  scene.add(ground);

  // Subtle Grass Patches for visual depth
  const patchMat = new THREE.MeshStandardMaterial({ color: '#16381c', roughness: 0.95 });
  for (let i = 0; i < 36; i++) {
    const px = (rand() - 0.5) * 150;
    const pz = (rand() - 0.5) * 150;
    if (Math.hypot(px, pz) < 12) continue;
    const patch = new THREE.Mesh(new THREE.CylinderGeometry(3 + rand() * 4, 3.5 + rand() * 4, 0.04, 10), patchMat);
    patch.position.set(px, 0.015, pz);
    patch.receiveShadow = true;
    scene.add(patch);
  }

  // Central Camp Dirt Clearing
  const campDirt = new THREE.Mesh(
    new THREE.CylinderGeometry(10.5, 11.2, 0.06, 28),
    new THREE.MeshStandardMaterial({ color: '#5c4033', roughness: 0.95 }),
  );
  campDirt.position.set(0, 0.02, 0);
  campDirt.receiveShadow = true;
  scene.add(campDirt);

  // --- Winding Dirt Trails from Camp to Mine & Friend Groves ---
  const trailMat = new THREE.MeshStandardMaterial({ color: '#6b4c3b', roughness: 0.95 });
  const trailTargets = [
    MINE_ENTRANCE,
    new THREE.Vector3(-48, 0, -44),
    new THREE.Vector3(-52, 0, 46),
    new THREE.Vector3(46, 0, 50),
  ];
  for (const tgt of trailTargets) {
    const len = tgt.length();
    const steps = Math.floor(len / 4.2);
    for (let s = 2; s < steps; s++) {
      const t = s / steps;
      const wobble = Math.sin(t * Math.PI * 3) * 2.2;
      const perpX = -tgt.z / len;
      const perpZ = tgt.x / len;
      const stone = new THREE.Mesh(new THREE.CylinderGeometry(1.3, 1.5, 0.04, 8), trailMat);
      stone.position.set(tgt.x * t + perpX * wobble, 0.018, tgt.z * t + perpZ * wobble);
      stone.receiveShadow = true;
      scene.add(stone);
    }
  }

  // --- Central Campfire ---
  const firePos = new THREE.Vector3(0, 0, 0);
  const fireGroup = new THREE.Group();
  scene.add(fireGroup);

  const stoneMat = new THREE.MeshStandardMaterial({ color: '#64748b', roughness: 0.88 });
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(0.36, 0), stoneMat);
    rock.position.set(Math.cos(a) * 1.3, 0.22, Math.sin(a) * 1.3);
    rock.castShadow = true;
    fireGroup.add(rock);
  }

  const logMat = new THREE.MeshStandardMaterial({ color: '#451a03', roughness: 0.9 });
  for (let i = 0; i < 4; i++) {
    const log = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.28, 0.3), logMat);
    log.position.set(0, 0.24, 0);
    log.rotation.y = (i / 4) * Math.PI;
    log.rotation.z = 0.14;
    fireGroup.add(log);
  }

  const flameOuter = new THREE.Mesh(
    new THREE.ConeGeometry(0.75, 1.7, 6),
    new THREE.MeshBasicMaterial({ color: '#f97316', transparent: true, opacity: 0.9 }),
  );
  flameOuter.position.y = 0.95;
  fireGroup.add(flameOuter);

  const flameInner = new THREE.Mesh(
    new THREE.ConeGeometry(0.42, 1.1, 6),
    new THREE.MeshBasicMaterial({ color: '#fde047' }),
  );
  flameInner.position.y = 0.72;
  fireGroup.add(flameInner);

  const fireLight = new THREE.PointLight('#fb923c', 2.6, 26);
  fireLight.position.set(0, 2.5, 0);
  fireGroup.add(fireLight);

  // Visible Campfire Safe-Zone Ring on ground
  const safeRingMat = new THREE.MeshBasicMaterial({
    color: '#fb923c',
    transparent: true,
    opacity: 0.28,
    side: THREE.DoubleSide,
  });
  const safeRing = new THREE.Mesh(new THREE.RingGeometry(0.96, 1.0, 48), safeRingMat);
  safeRing.rotation.x = -Math.PI / 2;
  safeRing.position.y = 0.05;
  fireGroup.add(safeRing);

  // Crafting Workbench at Camp
  const benchPos = new THREE.Vector3(-4.5, 0, -3.6);
  const benchGroup = new THREE.Group();
  benchGroup.position.copy(benchPos);
  const benchTop = new THREE.Mesh(
    new THREE.BoxGeometry(2.2, 0.22, 1.2),
    new THREE.MeshStandardMaterial({ color: '#92400e', roughness: 0.85 }),
  );
  benchTop.position.y = 0.95;
  benchTop.castShadow = true;
  benchGroup.add(benchTop);
  [[-0.9, -0.45], [0.9, -0.45], [-0.9, 0.45], [0.9, 0.45]].forEach(([lx, lz]) => {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.9, 0.2), logMat);
    leg.position.set(lx, 0.45, lz);
    benchGroup.add(leg);
  });
  const anvil = new THREE.Mesh(
    new THREE.BoxGeometry(0.65, 0.35, 0.42),
    new THREE.MeshStandardMaterial({ color: '#475569', metalness: 0.6, roughness: 0.4 }),
  );
  anvil.position.set(0.4, 1.22, 0);
  benchGroup.add(anvil);
  scene.add(benchGroup);

  let currentFireLevel = 1;
  let currentFuelPct = 1;

  function setFireLevel(level = 1, fuelPct = 1) {
    currentFireLevel = Math.max(1, level);
    currentFuelPct = Math.max(0, Math.min(1, fuelPct));
    const active = currentFuelPct > 0.01;
    flameOuter.visible = active;
    flameInner.visible = active;
    const s = active ? (0.68 + currentFuelPct * 0.58) * (1 + (currentFireLevel - 1) * 0.18) : 0.01;
    flameOuter.scale.set(s, s, s);
    flameInner.scale.set(s, s, s);
    fireLight.distance = active ? 18 + currentFireLevel * 5.5 + currentFuelPct * 7 : 6;
    fireLight.intensity = active ? 2.0 + currentFireLevel * 0.5 + currentFuelPct * 0.9 : 0.3;
    const safeR = active ? (8.2 + currentFireLevel * 2.6) : 0.1;
    safeRing.visible = active;
    safeRing.scale.set(safeR, safeR, 1);
    safeRingMat.opacity = active ? (0.16 + currentFuelPct * 0.2) : 0;
  }

  // --- THE IRON & CRYSTAL MINE LANDMARK ---
  const mineGroup = new THREE.Group();
  mineGroup.position.copy(MINE_CENTER);
  scene.add(mineGroup);

  const cliffMat = new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.92 });
  const darkSlateMat = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.95 });
  const mineFloor = new THREE.Mesh(new THREE.CylinderGeometry(18.5, 19.5, 0.12, 24), darkSlateMat);
  mineFloor.position.y = 0.04;
  mineFloor.receiveShadow = true;
  mineGroup.add(mineFloor);

  // Rocky cliff walls ringing the back/sides of the mine, leaving entrance open toward (-1, 0, +1)
  const entranceAngle = Math.atan2(MINE_ENTRANCE.z - MINE_CENTER.z, MINE_ENTRANCE.x - MINE_CENTER.x);
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    let diff = Math.abs(a - entranceAngle);
    if (diff > Math.PI) diff = Math.PI * 2 - diff;
    if (diff < 0.65) continue; // Keep entrance wide open!
    const r = 17.5 + (i % 2) * 1.6;
    const h = 5.5 + (i % 3) * 2.4;
    const cliff = new THREE.Mesh(new THREE.DodecahedronGeometry(3.6, 0), cliffMat);
    cliff.scale.set(1.2, h / 3.2, 1.2);
    cliff.position.set(Math.cos(a) * r, h * 0.42, Math.sin(a) * r);
    cliff.castShadow = true;
    cliff.receiveShadow = true;
    mineGroup.add(cliff);
  }

  // Mine Timber Archway at Entrance
  const archDir = new THREE.Vector3().subVectors(MINE_ENTRANCE, MINE_CENTER).normalize();
  const archGroup = new THREE.Group();
  archGroup.position.copy(archDir.clone().multiplyScalar(15.5));
  archGroup.lookAt(archDir.clone().multiplyScalar(25));
  const beamMat = new THREE.MeshStandardMaterial({ color: '#78350f', roughness: 0.88 });
  [-2.6, 2.6].forEach((bx) => {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.55, 4.4, 0.55), beamMat);
    post.position.set(bx, 2.2, 0);
    post.castShadow = true;
    archGroup.add(post);
  });
  const topBeam = new THREE.Mesh(new THREE.BoxGeometry(6.2, 0.6, 0.7), beamMat);
  topBeam.position.set(0, 4.4, 0);
  archGroup.add(topBeam);

  // Glowing Mine Lanterns
  const lanternMat = new THREE.MeshBasicMaterial({ color: '#fbbf24' });
  [-2.2, 2.2].forEach((lx) => {
    const lBox = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.5, 0.4), lanternMat);
    lBox.position.set(lx, 3.6, 0.3);
    archGroup.add(lBox);
  });
  const mineEntryLight = new THREE.PointLight('#fbbf24', 2.4, 24);
  mineEntryLight.position.set(0, 3.8, 0.5);
  archGroup.add(mineEntryLight);
  mineGroup.add(archGroup);

  // Minecart & Rails inside the Mine
  const railMat = new THREE.MeshStandardMaterial({ color: '#64748b', metalness: 0.7, roughness: 0.35 });
  for (let r = -6; r <= 12; r += 2) {
    const tie = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.1, 0.25), beamMat);
    tie.position.set(archDir.x * r, 0.1, archDir.z * r);
    tie.rotation.y = Math.atan2(archDir.x, archDir.z);
    mineGroup.add(tie);
  }
  const cart = new THREE.Group();
  cart.position.set(0, 0.55, 0);
  const cartBody = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.9, 2.1), railMat);
  cart.add(cartBody);
  mineGroup.add(cart);

  // Ambient glowing crystal light inside mine
  const mineCoreLight = new THREE.PointLight('#38bdf8', 2.2, 28);
  mineCoreLight.position.set(0, 4.5, 0);
  mineGroup.add(mineCoreLight);

  // --- Gatherable Mine Ores (Coal, Iron, Crystal) ---
  const ores = [];
  const coalMat = new THREE.MeshStandardMaterial({ color: '#111827', roughness: 0.5, metalness: 0.2 });
  const ironMat = new THREE.MeshStandardMaterial({ color: '#9a3412', roughness: 0.45, metalness: 0.65 });
  const crystalMat = new THREE.MeshStandardMaterial({
    color: '#22d3ee',
    emissive: '#0891b2',
    emissiveIntensity: 0.7,
    roughness: 0.2,
  });

  function spawnOre(kind, count, minR, maxR, hp, mat) {
    for (let i = 0; i < count; i++) {
      const a = rand() * Math.PI * 2;
      const d = minR + rand() * (maxR - minR);
      const wx = MINE_CENTER.x + Math.cos(a) * d;
      const wz = MINE_CENTER.z + Math.sin(a) * d;
      const g = new THREE.Group();
      g.position.set(wx, 0, wz);
      const base = new THREE.Mesh(new THREE.DodecahedronGeometry(0.95, 0), cliffMat);
      base.scale.set(1.15, 0.72, 1.0);
      base.position.y = 0.55;
      base.castShadow = true;
      g.add(base);

      for (let c = 0; c < 3; c++) {
        const chunk = new THREE.Mesh(
          kind === 'crystal' ? new THREE.ConeGeometry(0.28, 0.95, 5) : new THREE.DodecahedronGeometry(0.36, 0),
          mat,
        );
        chunk.position.set((c - 1) * 0.4, kind === 'crystal' ? 1.05 : 0.85, (c % 2 ? 0.3 : -0.25));
        if (kind === 'crystal') chunk.rotation.z = (c - 1) * 0.35;
        g.add(chunk);
      }
      scene.add(g);
      ores.push({
        id: `${kind}_${i}`,
        kind, // 'coal' | 'iron' | 'crystal'
        pos: g.position,
        hp,
        maxHp: hp,
        mesh: g,
        radius: 1.2,
        respawnTimer: 0,
      });
    }
  }

  spawnOre('coal', 10, 4, 15, 3, coalMat);
  spawnOre('iron', 8, 3, 14, 4, ironMat);
  spawnOre('crystal', 5, 2, 11, 5, crystalMat);

  // --- Gatherable Pine & Oak Trees (~72) ---
  const trunkMat = new THREE.MeshStandardMaterial({ color: '#5c3a21', roughness: 0.9 });
  const leafMat1 = new THREE.MeshStandardMaterial({ color: '#15803d', roughness: 0.85 });
  const leafMat2 = new THREE.MeshStandardMaterial({ color: '#166534', roughness: 0.85 });
  const trees = [];

  const friendCoords = [
    [-48, -44], [-52, 46], [46, 50], [66, -58],
  ];
  const nearFriendSpot = (x, z) => friendCoords.some(([fx, fz]) => Math.hypot(x - fx, z - fz) < 5.8);

  for (let i = 0; i < 78; i++) {
    const x = (rand() - 0.5) * 158;
    const z = (rand() - 0.5) * 158;
    if (Math.hypot(x, z) < 13) continue; // Camp clearing
    if (Math.hypot(x - MINE_CENTER.x, z - MINE_CENTER.z) < 22) continue; // Mine clearing
    if (nearFriendSpot(x, z)) continue;

    const g = new THREE.Group();
    g.position.set(x, 0, z);
    const scale = 0.9 + rand() * 0.45;
    const trunk = new THREE.Mesh(new THREE.BoxGeometry(0.75, 2.6, 0.75), trunkMat);
    trunk.position.y = 1.3;
    trunk.castShadow = true;
    g.add(trunk);

    const c1 = new THREE.Mesh(new THREE.ConeGeometry(1.85, 2.7, 6), leafMat1);
    c1.position.y = 3.2;
    c1.castShadow = true;
    g.add(c1);

    const c2 = new THREE.Mesh(new THREE.ConeGeometry(1.3, 2.2, 6), leafMat2);
    c2.position.y = 4.6;
    c2.castShadow = true;
    g.add(c2);

    g.scale.setScalar(scale);
    scene.add(g);
    trees.push({
      id: `tree_${i}`,
      pos: g.position,
      hp: 3,
      maxHp: 3,
      mesh: g,
      radius: 1.15,
      respawnTimer: 0,
    });
  }

  // Outer Dark Forest Boundary Ring (decorative silhouette trees)
  const darkLeafMat = new THREE.MeshStandardMaterial({ color: '#064e3b', roughness: 0.95 });
  for (let i = 0; i < 64; i++) {
    const a = (i / 64) * Math.PI * 2;
    const r = 88 + (i % 3) * 4;
    const g = new THREE.Group();
    g.position.set(Math.cos(a) * r, 0, Math.sin(a) * r);
    const t = new THREE.Mesh(new THREE.BoxGeometry(1.2, 4, 1.2), trunkMat);
    t.position.y = 2;
    const c = new THREE.Mesh(new THREE.ConeGeometry(3.2, 6.5, 6), darkLeafMat);
    c.position.y = 6.2;
    g.add(t, c);
    scene.add(g);
  }

  // --- Gatherable Berry Bushes (~28) ---
  const bushMat = new THREE.MeshStandardMaterial({ color: '#16a34a', roughness: 0.9 });
  const berryMat = new THREE.MeshStandardMaterial({ color: '#f43f5e', emissive: '#e11d48', emissiveIntensity: 0.35 });
  const bushes = [];

  for (let i = 0; i < 28; i++) {
    const x = (rand() - 0.5) * 144;
    const z = (rand() - 0.5) * 144;
    if (Math.hypot(x, z) < 9.5) continue;
    if (Math.hypot(x - MINE_CENTER.x, z - MINE_CENTER.z) < 20) continue;
    if (nearFriendSpot(x, z)) continue;

    const g = new THREE.Group();
    g.position.set(x, 0, z);
    const body = new THREE.Mesh(new THREE.DodecahedronGeometry(0.85, 0), bushMat);
    body.position.y = 0.65;
    body.castShadow = true;
    g.add(body);

    const berries = [];
    for (let b = 0; b < 4; b++) {
      const ba = (b / 4) * Math.PI * 2;
      const dot = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.22, 0.22), berryMat);
      dot.position.set(Math.cos(ba) * 0.65, 0.8, Math.sin(ba) * 0.65);
      g.add(dot);
      berries.push(dot);
    }

    scene.add(g);
    bushes.push({
      id: `bush_${i}`,
      pos: g.position,
      ready: true,
      mesh: g,
      berries,
      radius: 1.0,
      respawnTimer: 0,
      setReady(val) {
        this.ready = !!val;
        for (const dot of this.berries) dot.visible = this.ready;
      },
    });
  }

  // --- Gatherable Stone Boulders (~22) ---
  const boulderMat = new THREE.MeshStandardMaterial({ color: '#94a3b8', roughness: 0.82 });
  const stones = [];

  for (let i = 0; i < 22; i++) {
    const x = (rand() - 0.5) * 148;
    const z = (rand() - 0.5) * 148;
    if (Math.hypot(x, z) < 12) continue;
    if (Math.hypot(x - MINE_CENTER.x, z - MINE_CENTER.z) < 17) continue;
    if (nearFriendSpot(x, z)) continue;

    const g = new THREE.Group();
    g.position.set(x, 0, z);
    const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(1.05, 0), boulderMat);
    rock.scale.set(1.15, 0.78, 1.0);
    rock.position.y = 0.65;
    rock.castShadow = true;
    g.add(rock);

    scene.add(g);
    stones.push({
      id: `stone_${i}`,
      pos: g.position,
      hp: 3,
      maxHp: 3,
      mesh: g,
      radius: 1.2,
      respawnTimer: 0,
    });
  }

  // --- Supply Crates (6 Lootable Chests) ---
  const crateMat = new THREE.MeshStandardMaterial({ color: '#b45309', roughness: 0.75 });
  const crateTrimMat = new THREE.MeshStandardMaterial({ color: '#fbbf24', metalness: 0.5, roughness: 0.4 });
  const crateCoords = [
    [24, -22], [-28, -26], [-30, 28], [28, 30], [50, -45], [64, -44],
  ];
  const crates = crateCoords.map(([cx, cz], idx) => {
    const g = new THREE.Group();
    g.position.set(cx, 0, cz);
    const box = new THREE.Mesh(new THREE.BoxGeometry(1.25, 0.95, 1.0), crateMat);
    box.position.y = 0.48;
    box.castShadow = true;
    const band = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.18, 1.05), crateTrimMat);
    band.position.y = 0.75;
    g.add(box, band);
    scene.add(g);
    return {
      id: `crate_${idx}`,
      pos: g.position,
      opened: false,
      mesh: g,
      setOpened(val) {
        this.opened = !!val;
        this.mesh.visible = !this.opened;
      },
    };
  });

  // --- 4 Missing Friends (Original Story Rescue!) ---
  const friendDefs = [
    {
      id: 'maya',
      name: 'Maya (Dino Kid)',
      color: '#22c55e',
      x: -48,
      z: -44,
      campX: -3.2,
      campZ: 3.0,
      bonus: 'Campfire burns 20% slower!',
    },
    {
      id: 'leo',
      name: 'Leo (Kraken Kid)',
      color: '#38bdf8',
      x: -52,
      z: 46,
      campX: 3.2,
      campZ: 3.0,
      bonus: '+20 Max HP & Faster Healing!',
    },
    {
      id: 'chloe',
      name: 'Chloe (Squid Kid)',
      color: '#a855f7',
      x: 46,
      z: 50,
      campX: -3.8,
      campZ: -1.0,
      bonus: '+25% Tool & Combat Damage!',
    },
    {
      id: 'sam',
      name: 'Sam (Koala Kid)',
      color: '#f59e0b',
      x: 66,
      z: -58,
      campX: 3.8,
      campZ: -1.0,
      bonus: '+1 Bonus Wood & Ore per node!',
    },
  ];

  const barMat = new THREE.MeshStandardMaterial({ color: '#64748b', metalness: 0.5, roughness: 0.45 });
  const skinMat = new THREE.MeshStandardMaterial({ color: '#fde68a', roughness: 0.7 });
  const friends = friendDefs.map((def) => {
    const g = new THREE.Group();
    g.position.set(def.x, 0, def.z);

    // Blocky Kid Character Mesh
    const charGroup = new THREE.Group();
    const shirtMat = new THREE.MeshStandardMaterial({ color: def.color, roughness: 0.7 });
    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.85, 0.45), shirtMat);
    torso.position.y = 1.05;
    torso.castShadow = true;
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.62, 0.62), skinMat);
    head.position.y = 1.82;
    head.castShadow = true;
    const hat = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.25, 0.68), shirtMat);
    hat.position.y = 2.2;
    const legL = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.62, 0.3), darkSlateMat);
    legL.position.set(-0.2, 0.31, 0);
    const legR = legL.clone();
    legR.position.x = 0.2;
    charGroup.add(torso, head, hat, legL, legR);
    g.add(charGroup);

    // Trapped Cage + SOS Beacon
    const cageGroup = new THREE.Group();
    const cagePosts = [[-1.1, -1.1], [1.1, -1.1], [-1.1, 1.1], [1.1, 1.1]];
    for (const [px, pz] of cagePosts) {
      const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 2.7, 6), barMat);
      bar.position.set(px, 1.35, pz);
      cageGroup.add(bar);
    }
    const cageRoof = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.14, 2.4), barMat);
    cageRoof.position.y = 2.7;
    cageGroup.add(cageRoof);

    const beaconMat = new THREE.MeshBasicMaterial({ color: '#facc15', transparent: true, opacity: 0.45 });
    const beacon = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 28, 8), beaconMat);
    beacon.position.y = 14;
    cageGroup.add(beacon);

    const sosLight = new THREE.PointLight('#facc15', 1.8, 16);
    sosLight.position.y = 3.2;
    cageGroup.add(sosLight);

    g.add(cageGroup);
    scene.add(g);

    return {
      ...def,
      pos: g.position,
      homePos: new THREE.Vector3(def.x, 0, def.z),
      campPos: new THREE.Vector3(def.campX, 0, def.campZ),
      rescued: false,
      mesh: g,
      charGroup,
      cageGroup,
      beacon,
      setRescued(val) {
        this.rescued = !!val;
        this.cageGroup.visible = !this.rescued;
        if (this.rescued) {
          this.pos.copy(this.campPos);
          this.charGroup.lookAt(0, 0, 0);
        } else {
          this.pos.copy(this.homePos);
        }
      },
    };
  });

  // --- 8 Barricade Wall Slots Around Camp (Octagon) ---
  const walls = [];
  const blueprintMat = new THREE.MeshBasicMaterial({ color: '#38bdf8', wireframe: true, transparent: true, opacity: 0.45 });
  const builtWallMat = new THREE.MeshStandardMaterial({ color: '#92400e', roughness: 0.85 });

  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const r = 8.4;
    const wx = Math.sin(a) * r;
    const wz = Math.cos(a) * r;
    const g = new THREE.Group();
    g.position.set(wx, 0, wz);
    g.rotation.y = a;

    const ghost = new THREE.Mesh(new THREE.BoxGeometry(4.6, 1.5, 0.65), blueprintMat);
    ghost.position.y = 0.75;
    g.add(ghost);

    const solidWall = new THREE.Mesh(new THREE.BoxGeometry(4.6, 2.0, 0.75), builtWallMat);
    solidWall.position.y = 1.0;
    solidWall.castShadow = true;
    solidWall.visible = false;
    g.add(solidWall);

    scene.add(g);
    walls.push({
      id: `wall_${i}`,
      pos: g.position,
      built: false,
      hp: 0,
      maxHp: 120,
      mesh: g,
      solidWall,
      setBuilt(val, hp = 120) {
        this.built = !!val;
        this.hp = this.built ? hp : 0;
        ghost.visible = !this.built;
        solidWall.visible = this.built;
        solidWall.scale.y = this.built ? (0.35 + 0.65 * (this.hp / this.maxHp)) : 1;
      },
    });
  }

  // --- Day / Night + Mine Interior + Blood Moon Interpolation ---
  function setDayNight(tNight = 0, inMine = false, isBloodMoon = false) {
    const k = Math.max(0, Math.min(1, tNight));
    if (inMine) {
      scene.background.copy(mineBg);
      scene.fog.color.copy(mineFog);
      scene.fog.density = 0.026;
      hemi.intensity = 0.34;
      dirLight.intensity = 0.22;
      return;
    }
    const targetBg = isBloodMoon ? bloodBg : nightBg;
    const targetFog = isBloodMoon ? bloodFog : nightFog;
    tmpColor.copy(dayBg).lerp(targetBg, k);
    scene.background.copy(tmpColor);
    tmpColor.copy(dayFog).lerp(targetFog, k);
    scene.fog.color.copy(tmpColor);
    scene.fog.density = 0.0085 + k * (isBloodMoon ? 0.021 : 0.0175);

    hemi.intensity = 0.95 - k * 0.64;
    dirLight.intensity = 1.15 - k * 0.9;
  }

  function update(dt, time = 0) {
    if (currentFuelPct > 0.01) {
      const flicker = 1 + Math.sin(time * 14) * 0.08 + Math.cos(time * 23) * 0.05;
      flameOuter.rotation.y += dt * 1.5;
      flameInner.scale.y = flameOuter.scale.y * 0.72 * flicker;
      fireLight.intensity = (2.0 + currentFireLevel * 0.5 + currentFuelPct * 0.9) * flicker;
    }
    for (const w of walls) {
      if (w.built) {
        w.solidWall.scale.y = 0.35 + 0.65 * Math.max(0, w.hp / w.maxHp);
      }
    }
    // Animate rescued friends cheering by campfire & pulsing SOS beacons
    friends.forEach((f, idx) => {
      if (f.rescued) {
        f.charGroup.position.y = Math.abs(Math.sin(time * 4 + idx)) * 0.22;
      } else {
        f.charGroup.position.y = 0;
        f.beacon.material.opacity = 0.28 + Math.sin(time * 3.5 + idx) * 0.16;
      }
    });
  }

  setFireLevel(1, 1);
  setDayNight(0, false);

  return {
    firePos,
    fireLight,
    benchPos,
    trees,
    bushes,
    stones,
    ores,
    crates,
    friends,
    walls,
    setFireLevel,
    setDayNight,
    update,
  };
}
