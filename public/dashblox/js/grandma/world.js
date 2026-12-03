// Escape from Grandma's House — 3D Multi-Room House, Colliders, Hiding Spots, Waypoints & Exit Door.
import * as THREE from 'three';

export function resolveCircleAABB(pos, radius, colliders) {
  for (let i = 0; i < colliders.length; i++) {
    const c = colliders[i];
    if (c.maxY !== undefined && pos.y >= c.maxY) continue;
    const cx = Math.max(c.minX, Math.min(c.maxX, pos.x));
    const cz = Math.max(c.minZ, Math.min(c.maxZ, pos.z));
    const dx = pos.x - cx;
    const dz = pos.z - cz;
    const d2 = dx * dx + dz * dz;
    if (d2 >= radius * radius) continue;

    if (d2 > 1e-6) {
      const d = Math.sqrt(d2);
      const push = radius - d;
      pos.x += (dx / d) * push;
      pos.z += (dz / d) * push;
    } else {
      const left = Math.abs(pos.x - c.minX);
      const right = Math.abs(c.maxX - pos.x);
      const top = Math.abs(pos.z - c.minZ);
      const bot = Math.abs(c.maxZ - pos.z);
      const m = Math.min(left, right, top, bot);
      if (m === left) pos.x = c.minX - radius;
      else if (m === right) pos.x = c.maxX + radius;
      else if (m === top) pos.z = c.minZ - radius;
      else pos.z = c.maxZ + radius;
    }
  }
}

export function buildGrandmaHouse(scene) {
  const colliders = [];
  const wallH = 5.4;
  const wallT = 0.7;

  // Cozy-spooky atmosphere
  scene.background = new THREE.Color('#131122');
  scene.fog = new THREE.FogExp2('#131122', 0.018);

  const hemi = new THREE.HemisphereLight('#ffd8a8', '#1e1b2e', 0.85);
  scene.add(hemi);

  const dirLight = new THREE.DirectionalLight('#ffe4c4', 0.65);
  dirLight.position.set(16, 26, 18);
  dirLight.castShadow = true;
  dirLight.shadow.mapSize.set(1024, 1024);
  dirLight.shadow.camera.near = 2;
  dirLight.shadow.camera.far = 70;
  dirLight.shadow.camera.left = -24;
  dirLight.shadow.camera.right = 24;
  dirLight.shadow.camera.top = 24;
  dirLight.shadow.camera.bottom = -24;
  scene.add(dirLight);

  // Material cache
  const matCache = new Map();
  function mat(color, roughness = 0.8, metalness = 0.05, emissive = null, emissiveIntensity = 0.4) {
    const key = `${color}|${roughness}|${metalness}|${emissive || ''}|${emissiveIntensity}`;
    let m = matCache.get(key);
    if (!m) {
      const opts = { color, roughness, metalness };
      if (emissive) {
        opts.emissive = emissive;
        opts.emissiveIntensity = emissiveIntensity;
      }
      m = new THREE.MeshStandardMaterial(opts);
      matCache.set(key, m);
    }
    return m;
  }

  function addBox(w, h, d, x, y, z, color, { solid = true, roughness = 0.82, metalness = 0.04, emissive = null, emissiveIntensity = 0.4 } = {}) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat(color, roughness, metalness, emissive, emissiveIntensity));
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    scene.add(mesh);
    if (solid) {
      colliders.push({
        minX: x - w / 2,
        maxX: x + w / 2,
        minZ: z - d / 2,
        maxZ: z + d / 2,
        maxY: y + h / 2,
      });
    }
    return mesh;
  }

  // Floor (36 x 36) + Baseboard
  const floor = new THREE.Mesh(
    new THREE.BoxGeometry(36.8, 0.4, 36.8),
    mat('#5c3d2e', 0.88, 0.04),
  );
  floor.position.set(0, -0.2, 0);
  floor.receiveShadow = true;
  scene.add(floor);

  // Room Accent Rugs / Tile Floors (non-solid)
  addBox(10.5, 0.04, 10.5, 12, 0.02, 0, '#cbd5e1', { solid: false, roughness: 0.5 }); // Kitchen tile
  addBox(7.5, 0.04, 5.5, -12, 0.02, 12, '#991b1b', { solid: false, roughness: 0.95 }); // Living room rug
  addBox(5.0, 0.04, 9.5, 0, 0.02, 0, '#7c2d12', { solid: false, roughness: 0.95 }); // Hallway runner
  addBox(6.0, 0.04, 4.5, 0, 0.02, 14.5, '#b45309', { solid: false, roughness: 0.95 }); // Foyer rug
  addBox(7.0, 0.04, 6.0, -12, 0.02, -12, '#4c1d95', { solid: false, roughness: 0.95 }); // Bedroom rug

  // Outer Perimeter Walls
  addBox(36.8, wallH, wallT, 0, wallH / 2, -18, '#3b2f4a'); // North
  addBox(wallT, wallH, 36.8, -18, wallH / 2, 0, '#3b2f4a'); // West
  addBox(wallT, wallH, 36.8, 18, wallH / 2, 0, '#3b2f4a'); // East
  // South wall split for Foyer Exit Door (door width 3.6 at x = 0)
  addBox(16.6, wallH, wallT, -10.1, wallH / 2, 18, '#3b2f4a');
  addBox(16.6, wallH, wallT, 10.1, wallH / 2, 18, '#3b2f4a');
  addBox(3.6, 1.4, wallT, 0, wallH - 0.7, 18, '#3b2f4a'); // Door lintel

  // Interior Partition Walls with 3.6-unit-wide Doorways at -12, 0, +12
  // Each 12-unit segment around a 3.6 doorway leaves two 4.2-unit wall piers at [-18..-13.8] and [-10.2..-6], etc.
  function addDoorWallX(zPos, wallColor = '#4a3b5c') {
    const centers = [-15.9, -8.1, -3.9, 3.9, 8.1, 15.9];
    for (const cx of centers) {
      addBox(4.2, wallH, wallT, cx, wallH / 2, zPos, wallColor);
    }
    // Doorway lintels for cozy house feel
    for (const dx of [-12, 0, 12]) {
      addBox(3.6, 1.2, wallT, dx, wallH - 0.6, zPos, '#2d223a', { solid: false });
    }
  }

  function addDoorWallZ(xPos, wallColor = '#4a3b5c') {
    const centers = [-15.9, -8.1, -3.9, 3.9, 8.1, 15.9];
    for (const cz of centers) {
      addBox(wallT, wallH, 4.2, xPos, wallH / 2, cz, wallColor);
    }
    for (const dz of [-12, 0, 12]) {
      addBox(wallT, 1.2, 3.6, xPos, wallH - 0.6, dz, '#2d223a', { solid: false });
    }
  }

  addDoorWallX(-6);
  addDoorWallX(6);
  addDoorWallZ(-6);
  addDoorWallZ(6);

  // Warm Room Point Lights (cozy-spooky)
  const roomLights = [
    [0, 4.2, 12, '#fde68a', 1.1, 16],    // Foyer
    [-12, 4.2, 12, '#fb923c', 1.2, 16],  // Living Room
    [12, 4.2, 12, '#fcd34d', 1.0, 16],   // Dining Room
    [0, 4.2, 0, '#f59e0b', 1.0, 16],     // Hallway
    [12, 4.2, 0, '#e0f2fe', 1.1, 16],    // Kitchen
    [-12, 4.2, 0, '#c4b5fd', 0.9, 15],   // Laundry
    [-12, 4.2, -12, '#f472b6', 0.95, 16],// Bedroom
    [0, 4.2, -12, '#fbbf24', 1.0, 15],   // Study
    [12, 4.2, -12, '#38bdf8', 0.9, 16],  // Basement
  ];
  for (const [lx, ly, lz, col, int, dist] of roomLights) {
    const pl = new THREE.PointLight(col, int, dist);
    pl.position.set(lx, ly, lz);
    scene.add(pl);
  }

  // --- Furniture & Props ---
  // 1. Living Room (South-Left: x[-18..-6], z[6..18])
  addBox(4.8, 1.1, 1.8, -13.2, 0.55, 14.5, '#b91c1c'); // Sofa base
  addBox(4.8, 1.6, 0.45, -13.2, 0.8, 15.2, '#991b1b', { solid: false }); // Sofa back
  addBox(2.4, 0.6, 1.3, -13.2, 0.3, 11.8, '#78350f'); // Coffee table
  addBox(0.9, 3.2, 2.8, -17.1, 1.6, 12, '#475569'); // Fireplace mantle
  addBox(0.4, 0.9, 1.4, -16.8, 0.45, 12, '#f97316', { solid: false, emissive: '#f97316', emissiveIntensity: 1.4 }); // Fire glow

  // 2. Dining Room (South-Right: x[6..18], z[6..18])
  // Table legs as small colliders so player can duck/hide near/under table
  addBox(4.2, 0.2, 2.2, 12.2, 1.15, 12, '#92400e', { solid: false }); // Tabletop
  addBox(0.28, 1.1, 0.28, 10.4, 0.55, 11.1, '#78350f');
  addBox(0.28, 1.1, 0.28, 14.0, 0.55, 11.1, '#78350f');
  addBox(0.28, 1.1, 0.28, 10.4, 0.55, 12.9, '#78350f');
  addBox(0.28, 1.1, 0.28, 14.0, 0.55, 12.9, '#78350f');
  addBox(1.1, 3.4, 0.9, 16.9, 1.7, 16.5, '#451a03'); // Grandfather clock

  // 3. Kitchen (Middle-Right: x[6..18], z[-6..6])
  addBox(1.4, 1.3, 7.6, 16.9, 0.65, 0, '#e2e8f0'); // East counter
  addBox(2.2, 1.2, 3.6, 11.8, 0.6, 0, '#cbd5e1'); // Kitchen island
  addBox(1.4, 2.9, 1.6, 16.8, 1.45, 4.4, '#94a3b8'); // Fridge
  // Cookie jar on island
  addBox(0.5, 0.6, 0.5, 11.8, 1.5, 0.5, '#f59e0b', { solid: false, emissive: '#fbbf24', emissiveIntensity: 0.3 });
  // Pantry cabinet
  addBox(1.6, 3.2, 1.8, 16.6, 1.6, -4.4, '#78350f');

  // 4. Laundry / Mudroom (Middle-Left: x[-18..-6], z[-6..6])
  addBox(1.5, 1.4, 1.5, -16.8, 0.7, 2.2, '#f8fafc'); // Washer
  addBox(1.5, 1.4, 1.5, -16.8, 0.7, 0.3, '#e2e8f0'); // Dryer
  addBox(1.6, 1.1, 1.6, -16.2, 0.55, -4.0, '#d97706'); // Big laundry basket

  // 5. Bedroom (North-Left: x[-18..-6], z[-18..-6])
  addBox(3.4, 0.8, 4.4, -14.2, 0.4, -14.2, '#be123c'); // Bed frame
  addBox(3.2, 0.35, 1.0, -14.2, 0.9, -15.8, '#f8fafc', { solid: false }); // Pillow
  addBox(1.8, 3.4, 1.5, -7.8, 1.7, -15.8, '#713f12'); // Tall Wardrobe

  // 6. Study (North-Center: x[-6..6], z[-18..-6])
  addBox(3.6, 1.1, 1.6, 0, 0.55, -15.8, '#78350f'); // Study Desk
  addBox(1.2, 3.4, 3.6, -4.8, 1.7, -12, '#451a03'); // Bookshelf

  // 7. Basement / Attic Storage (North-Right: x[6..18], z[-18..-6])
  addBox(1.8, 1.4, 1.8, 15.8, 0.7, -15.6, '#b45309'); // Storage Trunk
  addBox(1.4, 1.4, 1.4, 15.6, 0.7, -9.2, '#92400e'); // Crate

  // --- Interactive Exit Door (Foyer South Wall at 0, 0, 17.6) ---
  const exitGroup = new THREE.Group();
  exitGroup.position.set(0, 0, 17.7);
  const doorSlab = new THREE.Mesh(
    new THREE.BoxGeometry(3.2, 4.0, 0.35),
    mat('#7f1d1d', 0.65, 0.1, '#ef4444', 0.35),
  );
  doorSlab.position.set(0, 2.0, 0);
  exitGroup.add(doorSlab);

  const lockOrb = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.38, 0),
    mat('#f43f5e', 0.25, 0.3, '#f43f5e', 1.0),
  );
  lockOrb.position.set(0, 2.1, -0.35);
  exitGroup.add(lockOrb);
  scene.add(exitGroup);

  const exitDoor = {
    pos: new THREE.Vector3(0, 0, 17.2),
    mesh: exitGroup,
    unlocked: false,
    setUnlocked(val) {
      this.unlocked = !!val;
      if (this.unlocked) {
        doorSlab.material = mat('#15803d', 0.45, 0.1, '#22c55e', 0.65);
        lockOrb.material = mat('#4ade80', 0.2, 0.3, '#4ade80', 1.4);
      } else {
        doorSlab.material = mat('#7f1d1d', 0.65, 0.1, '#ef4444', 0.35);
        lockOrb.material = mat('#f43f5e', 0.25, 0.3, '#f43f5e', 1.0);
      }
    },
  };

  // --- 7 Interactive Hiding Spots ---
  const hidingSpots = [
    {
      id: 'sofa',
      label: 'Behind Sofa',
      pos: new THREE.Vector3(-13.2, 0, 16.4),
      peekPos: new THREE.Vector3(-13.2, 1.35, 16.1),
      peekYaw: 0,
      radius: 2.2,
    },
    {
      id: 'dining_table',
      label: 'Under Dining Table',
      pos: new THREE.Vector3(12.2, 0, 12.0),
      peekPos: new THREE.Vector3(12.2, 0.85, 12.0),
      peekYaw: Math.PI,
      radius: 2.3,
    },
    {
      id: 'pantry',
      label: 'Kitchen Pantry',
      pos: new THREE.Vector3(15.2, 0, -4.2),
      peekPos: new THREE.Vector3(15.2, 1.5, -4.2),
      peekYaw: Math.PI / 2,
      radius: 2.2,
    },
    {
      id: 'laundry',
      label: 'Laundry Basket',
      pos: new THREE.Vector3(-14.6, 0, -4.0),
      peekPos: new THREE.Vector3(-14.6, 1.1, -4.0),
      peekYaw: -Math.PI / 2,
      radius: 2.2,
    },
    {
      id: 'wardrobe',
      label: 'Bedroom Wardrobe',
      pos: new THREE.Vector3(-7.8, 0, -14.2),
      peekPos: new THREE.Vector3(-7.8, 1.55, -14.2),
      peekYaw: 0,
      radius: 2.2,
    },
    {
      id: 'under_bed',
      label: 'Under the Bed',
      pos: new THREE.Vector3(-14.2, 0, -11.4),
      peekPos: new THREE.Vector3(-14.2, 0.75, -12.0),
      peekYaw: 0,
      radius: 2.2,
    },
    {
      id: 'trunk',
      label: 'Storage Trunk',
      pos: new THREE.Vector3(14.2, 0, -15.4),
      peekPos: new THREE.Vector3(14.2, 1.15, -15.0),
      peekYaw: 0,
      radius: 2.2,
    },
  ];

  // --- 6 Candidate Key Spawns Across Different Rooms ---
  const keySpawns = [
    new THREE.Vector3(-12.0, 1.1, 11.8), // Living Room coffee table
    new THREE.Vector3(12.2, 1.5, 12.0),  // Dining table
    new THREE.Vector3(11.8, 1.6, -1.2),  // Kitchen island
    new THREE.Vector3(-12.0, 1.1, 2.5),  // Laundry room
    new THREE.Vector3(-10.5, 1.1, -12.0),// Bedroom
    new THREE.Vector3(0.0, 1.5, -15.8),  // Study desk
  ];

  // --- Player & Grandma Spawns ---
  const playerSpawns = [
    new THREE.Vector3(-2.0, 0, 14.5),
    new THREE.Vector3(2.0, 0, 14.5),
    new THREE.Vector3(0.0, 0, 11.5),
    new THREE.Vector3(-9.5, 0, 10.0),
    new THREE.Vector3(9.5, 0, 9.5),
  ];
  const grandmaSpawn = new THREE.Vector3(12.0, 0, -12.0);

  // --- Connected AI Waypoint Graph (9 Room Centers + 12 Doorways = 21 Nodes) ---
  const waypoints = [
    // Room centers
    { id: 'r_bedroom', x: -12, z: -12, room: 'Bedroom', neighbors: ['d_n_wl', 'd_w_nl'] },
    { id: 'r_study', x: 0, z: -12, room: 'Study', neighbors: ['d_n_wl', 'd_n_wr', 'd_c_n'] },
    { id: 'r_basement', x: 12, z: -12, room: 'Basement', neighbors: ['d_n_wr', 'd_e_nl'] },
    { id: 'r_laundry', x: -12, z: 0, room: 'Laundry', neighbors: ['d_w_nl', 'd_w_sl', 'd_m_wl'] },
    { id: 'r_hall', x: 0, z: 0, room: 'Hallway', neighbors: ['d_c_n', 'd_c_s', 'd_m_wl', 'd_m_wr'] },
    { id: 'r_kitchen', x: 12, z: 0, room: 'Kitchen', neighbors: ['d_e_nl', 'd_e_sl', 'd_m_wr'] },
    { id: 'r_living', x: -12, z: 12, room: 'Living Room', neighbors: ['d_w_sl', 'd_s_wl'] },
    { id: 'r_foyer', x: 0, z: 12, room: 'Foyer', neighbors: ['d_c_s', 'd_s_wl', 'd_s_wr'] },
    { id: 'r_dining', x: 12, z: 12, room: 'Dining Room', neighbors: ['d_e_sl', 'd_s_wr'] },

    // Doorways on x = -6 & x = +6
    { id: 'd_n_wl', x: -6, z: -12, room: 'Door', neighbors: ['r_bedroom', 'r_study'] },
    { id: 'd_n_wr', x: 6, z: -12, room: 'Door', neighbors: ['r_study', 'r_basement'] },
    { id: 'd_m_wl', x: -6, z: 0, room: 'Door', neighbors: ['r_laundry', 'r_hall'] },
    { id: 'd_m_wr', x: 6, z: 0, room: 'Door', neighbors: ['r_hall', 'r_kitchen'] },
    { id: 'd_s_wl', x: -6, z: 12, room: 'Door', neighbors: ['r_living', 'r_foyer'] },
    { id: 'd_s_wr', x: 6, z: 12, room: 'Door', neighbors: ['r_foyer', 'r_dining'] },

    // Doorways on z = -6 & z = +6
    { id: 'd_w_nl', x: -12, z: -6, room: 'Door', neighbors: ['r_bedroom', 'r_laundry'] },
    { id: 'd_c_n', x: 0, z: -6, room: 'Door', neighbors: ['r_study', 'r_hall'] },
    { id: 'd_e_nl', x: 12, z: -6, room: 'Door', neighbors: ['r_basement', 'r_kitchen'] },
    { id: 'd_w_sl', x: -12, z: 6, room: 'Door', neighbors: ['r_laundry', 'r_living'] },
    { id: 'd_c_s', x: 0, z: 6, room: 'Door', neighbors: ['r_hall', 'r_foyer'] },
    { id: 'd_e_sl', x: 12, z: 6, room: 'Door', neighbors: ['r_kitchen', 'r_dining'] },
  ];

  return {
    colliders,
    hidingSpots,
    keySpawns,
    exitDoor,
    playerSpawns,
    grandmaSpawn,
    waypoints,
  };
}
