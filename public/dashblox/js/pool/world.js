// Procedural 3D Sunset Pool Lounge Resort World (Three.js, <= 3 PointLights, zero external textures).
import * as THREE from 'three';
import { makeSkyTexture, createProceduralEnvMap } from '../core/engine.js';

export const POOL_BOUNDS = {
  minX: -28,
  maxX: 28,
  minZ: -18,
  maxZ: 18,
  waterY: -0.35,
};

export const HOT_TUB = {
  x: -41,
  z: -10,
  innerR: 6.2,
  outerR: 7.8,
  rimY: 1.55,
  waterY: 1.15,
  floorY: -0.55,
};

export const WORLD_BOUNDS = {
  minX: -62,
  maxX: 62,
  minZ: -48,
  maxZ: 48,
};

function makePoolTileTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#0ea5e9';
  g.fillRect(0, 0, 256, 256);

  const tiles = 8;
  const step = 256 / tiles;
  const shades = ['#0284c7', '#0ea5e9', '#38bdf8', '#06b6d4', '#22d3ee', '#0369a1'];
  for (let y = 0; y < tiles; y++) {
    for (let x = 0; x < tiles; x++) {
      g.fillStyle = shades[(x * 7 + y * 13 + (x ^ y)) % shades.length];
      g.fillRect(x * step + 2, y * step + 2, step - 4, step - 4);
      g.fillStyle = 'rgba(255,255,255,0.12)';
      g.fillRect(x * step + 3, y * step + 3, step - 6, 4);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(14, 9);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makePatioTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#e7d7c1';
  g.fillRect(0, 0, 256, 256);

  const shades = ['#eadbc8', '#e2cfb6', '#efe2d1', '#dcc6aa'];
  const s = 64;
  for (let y = 0; y < 4; y++) {
    for (let x = 0; x < 4; x++) {
      g.fillStyle = shades[(x * 3 + y * 5) % shades.length];
      g.fillRect(x * s + 2, y * s + 2, s - 4, s - 4);
    }
  }
  // Subtle stone grain
  for (let i = 0; i < 300; i++) {
    g.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.08)' : 'rgba(120,90,60,0.06)';
    g.fillRect(Math.random() * 256, Math.random() * 256, 3, 3);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(18, 14);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeWaterShimmerTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#22d3ee';
  g.fillRect(0, 0, 256, 256);

  // Soft sunlit caustic rings & ripples
  for (let i = 0; i < 42; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    const r = 12 + Math.random() * 28;
    const grad = g.createRadialGradient(x, y, r * 0.25, x, y, r);
    grad.addColorStop(0, 'rgba(255,255,255,0.0)');
    grad.addColorStop(0.65, 'rgba(224,247,255,0.34)');
    grad.addColorStop(1, 'rgba(255,255,255,0.0)');
    g.fillStyle = grad;
    g.beginPath();
    g.arc(x, y, r, 0, Math.PI * 2);
    g.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 3);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeBeachBallTexture(palette) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const g = c.getContext('2d');
  const w = 256 / 6;
  for (let i = 0; i < 6; i++) {
    g.fillStyle = palette[i % palette.length];
    g.fillRect(i * w, 0, w + 1, 128);
  }
  // White pole caps
  g.fillStyle = '#ffffff';
  g.fillRect(0, 0, 256, 16);
  g.fillRect(0, 112, 256, 16);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeUmbrellaTexture(colorA, colorB) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 64;
  const g = c.getContext('2d');
  const stripes = 8;
  const w = 256 / stripes;
  for (let i = 0; i < stripes; i++) {
    g.fillStyle = i % 2 === 0 ? colorA : colorB;
    g.fillRect(i * w, 0, w + 1, 64);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createPoolWorld(scene, renderer) {
  // --- Lighting (strictly <= 3 PointLights for mobile smoothness) ---
  const hemiLight = new THREE.HemisphereLight('#ffd7b5', '#3b526b', 0.95);
  scene.add(hemiLight);

  const sunLight = new THREE.DirectionalLight('#ffb47a', 1.45);
  sunLight.position.set(-48, 34, -40);
  sunLight.castShadow = true;
  sunLight.shadow.mapSize.set(1024, 1024);
  sunLight.shadow.camera.near = 10;
  sunLight.shadow.camera.far = 170;
  const d = 64;
  sunLight.shadow.camera.left = -d;
  sunLight.shadow.camera.right = d;
  sunLight.shadow.camera.top = d;
  sunLight.shadow.camera.bottom = -d;
  sunLight.shadow.bias = -0.0005;
  scene.add(sunLight);

  // PointLight 1: Underwater pool glow (bright in Night, soft in Sunset)
  const poolGlowLight = new THREE.PointLight('#22d3ee', 1.2, 62, 1.4);
  poolGlowLight.position.set(0, -1.5, 0);
  scene.add(poolGlowLight);

  // PointLight 2: Tiki Juice Bar warm lantern light
  const tikiLight = new THREE.PointLight('#fb923c', 1.8, 34, 1.5);
  tikiLight.position.set(-40, 7.5, 22);
  scene.add(tikiLight);

  // PointLight 3: Hot Tub / Cabana cozy glow
  const hotTubLight = new THREE.PointLight('#38bdf8', 1.1, 30, 1.5);
  hotTubLight.position.set(-41, 2.2, -10);
  scene.add(hotTubLight);

  // --- Distant Ocean Horizon & Tropical Backdrop ---
  const oceanMat = new THREE.MeshStandardMaterial({
    color: '#0284c7',
    roughness: 0.25,
    metalness: 0.15,
  });
  const ocean = new THREE.Mesh(new THREE.PlaneGeometry(720, 720), oceanMat);
  ocean.rotation.x = -Math.PI / 2;
  ocean.position.y = -3.8;
  scene.add(ocean);

  // Distant sunset sun/moon disc
  const sunDiscMat = new THREE.MeshBasicMaterial({ color: '#fde047' });
  const sunDisc = new THREE.Mesh(new THREE.SphereGeometry(14, 20, 16), sunDiscMat);
  sunDisc.position.set(-140, 52, -140);
  scene.add(sunDisc);

  // --- Shared Materials ---
  const patioTex = makePatioTexture();
  const patioMat = new THREE.MeshStandardMaterial({ map: patioTex, roughness: 0.82, metalness: 0.04 });
  const copingMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.55, metalness: 0.05 });
  const woodMat = new THREE.MeshStandardMaterial({ color: '#8b5a2b', roughness: 0.78 });
  const darkWoodMat = new THREE.MeshStandardMaterial({ color: '#5c3a21', roughness: 0.82 });
  const bambooMat = new THREE.MeshStandardMaterial({ color: '#c29b61', roughness: 0.72 });
  const thatchMat = new THREE.MeshStandardMaterial({ color: '#b48a4e', roughness: 0.92 });
  const creamFabricMat = new THREE.MeshStandardMaterial({ color: '#fffbeb', roughness: 0.85, side: THREE.DoubleSide });
  const stoneWallMat = new THREE.MeshStandardMaterial({ color: '#d6c7b2', roughness: 0.88 });
  const poolTileTex = makePoolTileTexture();
  const poolTileMat = new THREE.MeshStandardMaterial({ map: poolTileTex, roughness: 0.35, metalness: 0.08 });

  // --- Patio Deck (4 slabs around the central pool cutout) ---
  function addBox(w, h, d, x, y, z, mat, cast = false, receive = true) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    m.castShadow = cast;
    m.receiveShadow = receive;
    scene.add(m);
    return m;
  }

  // Main patio slabs (top surface at y = 0)
  addBox(136, 4, 34, 0, -2, -35, patioMat, false, true);   // North
  addBox(136, 4, 34, 0, -2, 35, patioMat, false, true);    // South
  addBox(40, 4, 36, -48, -2, 0, patioMat, false, true);    // West
  addBox(40, 4, 36, 48, -2, 0, patioMat, false, true);     // East

  // White stone pool coping border
  addBox(59, 0.25, 1.5, 0, 0.05, -18.75, copingMat, false, true);
  addBox(59, 0.25, 1.5, 0, 0.05, 18.75, copingMat, false, true);
  addBox(1.5, 0.25, 36, -28.75, 0.05, 0, copingMat, false, true);
  addBox(1.5, 0.25, 36, 28.75, 0.05, 0, copingMat, false, true);

  // Low resort perimeter stone wall + lush green planter hedge
  const hedgeMat = new THREE.MeshStandardMaterial({ color: '#15803d', roughness: 0.88 });
  addBox(134, 2.2, 2.2, 0, 1.1, -50.5, stoneWallMat, true, true);
  addBox(134, 2.2, 2.2, 0, 1.1, 50.5, stoneWallMat, true, true);
  addBox(2.2, 2.2, 102, -65.5, 1.1, 0, stoneWallMat, true, true);
  addBox(2.2, 2.2, 102, 65.5, 1.1, 0, stoneWallMat, true, true);
  addBox(130, 1.5, 1.4, 0, 2.4, -50.5, hedgeMat, false, true);
  addBox(130, 1.5, 1.4, 0, 2.4, 50.5, hedgeMat, false, true);
  addBox(1.4, 1.5, 98, -65.5, 2.4, 0, hedgeMat, false, true);
  addBox(1.4, 1.5, 98, 65.5, 2.4, 0, hedgeMat, false, true);

  // --- Main Pool Basin (mosaic floor + walk-in shallow steps + underwater glow strip) ---
  addBox(56, 0.8, 36, 0, -5.6, 0, poolTileMat, false, true); // Deep base
  // Sloped shallow ramp section
  const rampGeo = new THREE.BoxGeometry(56, 0.8, 22);
  const rampMesh = new THREE.Mesh(rampGeo, poolTileMat);
  rampMesh.position.set(0, -3.9, 1);
  rampMesh.rotation.x = -0.11;
  rampMesh.receiveShadow = true;
  scene.add(rampMesh);

  // Walk-in shallow steps on South side (z: 12..18)
  addBox(56, 0.8, 2.1, 0, -1.0, 17.0, poolTileMat, false, true); // Step 1 (top -0.6)
  addBox(56, 0.8, 2.1, 0, -1.8, 15.0, poolTileMat, false, true); // Step 2 (top -1.4)
  addBox(56, 0.8, 2.1, 0, -2.6, 13.0, poolTileMat, false, true); // Step 3 (top -2.2)

  // Pool underwater walls
  addBox(56.4, 5.6, 0.8, 0, -2.8, -18.2, poolTileMat, false, true);
  addBox(56.4, 5.6, 0.8, 0, -2.8, 18.2, poolTileMat, false, true);
  addBox(0.8, 5.6, 36.4, -28.2, -2.8, 0, poolTileMat, false, true);
  addBox(0.8, 5.6, 36.4, 28.2, -2.8, 0, poolTileMat, false, true);

  // Underwater glowing LED strip around pool walls
  const poolLedMat = new THREE.MeshStandardMaterial({
    color: '#67e8f9',
    emissive: '#22d3ee',
    emissiveIntensity: 0.7,
    roughness: 0.2,
  });
  addBox(55.6, 0.22, 0.16, 0, -1.45, -17.85, poolLedMat);
  addBox(55.6, 0.22, 0.16, 0, -1.45, 17.85, poolLedMat);
  addBox(0.16, 0.22, 35.6, -27.85, -1.45, 0, poolLedMat);
  addBox(0.16, 0.22, 35.6, 27.85, -1.45, 0, poolLedMat);

  // --- Animated Rippling Water Surface ---
  const waterTex = makeWaterShimmerTexture();
  const waterGeo = new THREE.PlaneGeometry(56, 36, 32, 22);
  waterGeo.rotateX(-Math.PI / 2);
  const waterBaseY = new Float32Array(waterGeo.attributes.position.count);
  for (let i = 0; i < waterBaseY.length; i++) {
    waterBaseY[i] = waterGeo.attributes.position.getY(i);
  }
  const waterMat = new THREE.MeshStandardMaterial({
    map: waterTex,
    color: '#22d3ee',
    emissive: '#0891b2',
    emissiveIntensity: 0.18,
    roughness: 0.14,
    metalness: 0.12,
    transparent: true,
    opacity: 0.78,
  });
  const waterMesh = new THREE.Mesh(waterGeo, waterMat);
  waterMesh.position.set(0, POOL_BOUNDS.waterY, 0);
  waterMesh.receiveShadow = true;
  scene.add(waterMesh);

  // --- Steaming Hot Tub / Jacuzzi (West Patio) ---
  const tubGroup = new THREE.Group();
  tubGroup.position.set(HOT_TUB.x, 0, HOT_TUB.z);
  scene.add(tubGroup);

  const tubRimGeo = new THREE.CylinderGeometry(HOT_TUB.outerR, HOT_TUB.outerR + 0.35, HOT_TUB.rimY, 28, 1, true);
  const tubRim = new THREE.Mesh(tubRimGeo, stoneWallMat);
  tubRim.position.y = HOT_TUB.rimY / 2;
  tubRim.castShadow = true;
  tubRim.receiveShadow = true;
  tubGroup.add(tubRim);

  const tubTopRing = new THREE.Mesh(new THREE.TorusGeometry(HOT_TUB.innerR + 0.8, 0.82, 10, 28), copingMat);
  tubTopRing.rotation.x = Math.PI / 2;
  tubTopRing.position.y = HOT_TUB.rimY;
  tubTopRing.scale.set(1, 1, 0.38);
  tubGroup.add(tubTopRing);

  const tubFloor = new THREE.Mesh(new THREE.CylinderGeometry(HOT_TUB.innerR, HOT_TUB.innerR, 0.5, 24), poolTileMat);
  tubFloor.position.y = HOT_TUB.floorY - 0.25;
  tubGroup.add(tubFloor);

  const tubWaterMat = new THREE.MeshStandardMaterial({
    color: '#38bdf8',
    emissive: '#0ea5e9',
    emissiveIntensity: 0.35,
    roughness: 0.15,
    transparent: true,
    opacity: 0.82,
  });
  const tubWater = new THREE.Mesh(new THREE.CircleGeometry(HOT_TUB.innerR + 0.2, 24), tubWaterMat);
  tubWater.rotation.x = -Math.PI / 2;
  tubWater.position.y = HOT_TUB.waterY;
  tubGroup.add(tubWater);

  // Hot tub entry steps (East side)
  addBox(1.8, 0.75, 4.2, HOT_TUB.x + HOT_TUB.outerR + 0.7, 0.375, HOT_TUB.z, woodMat, true, true);
  addBox(1.5, 1.35, 4.2, HOT_TUB.x + HOT_TUB.outerR - 0.5, 0.675, HOT_TUB.z, woodMat, true, true);

  // Rising Hot Tub Bubbles & Steam particles
  const bubbleGeo = new THREE.SphereGeometry(0.24, 8, 8);
  const bubbleMat = new THREE.MeshBasicMaterial({ color: '#e0f2fe', transparent: true, opacity: 0.55 });
  const tubBubbles = [];
  for (let i = 0; i < 24; i++) {
    const b = new THREE.Mesh(bubbleGeo, bubbleMat);
    const angle = Math.random() * Math.PI * 2;
    const rad = Math.random() * (HOT_TUB.innerR - 0.8);
    b.position.set(
      HOT_TUB.x + Math.cos(angle) * rad,
      HOT_TUB.waterY + Math.random() * 2.8,
      HOT_TUB.z + Math.sin(angle) * rad,
    );
    const s = 0.6 + Math.random() * 0.9;
    b.scale.setScalar(s);
    scene.add(b);
    tubBubbles.push({
      mesh: b,
      angle,
      rad,
      speed: 0.8 + Math.random() * 1.1,
      phase: Math.random() * Math.PI * 2,
      baseScale: s,
    });
  }

  // --- Springy Diving Board (North Deep End) ---
  const metalMat = new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.28, metalness: 0.75 });
  const boardMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.4, metalness: 0.05 });
  const boardGripMat = new THREE.MeshStandardMaterial({ color: '#0ea5e9', roughness: 0.85 });

  // Diving platform stairs & base
  for (let i = 0; i < 6; i++) {
    const stepY = (i + 1) * 0.52;
    const stepZ = -26.4 + i * 1.05;
    addBox(3.4, stepY, 1.15, 0, stepY / 2, stepZ, stoneWallMat, true, true);
  }
  addBox(3.6, 3.2, 3.2, 0, 1.6, -19.8, stoneWallMat, true, true);

  // Handrails
  for (const sx of [-1.6, 1.6]) {
    addBox(0.14, 1.6, 0.14, sx, 4.0, -20.6, metalMat, true);
    addBox(0.14, 1.6, 0.14, sx, 4.0, -18.8, metalMat, true);
    addBox(0.14, 0.14, 2.0, sx, 4.75, -19.7, metalMat, true);
  }

  // Springy diving board pivot
  const divingBoardPivot = new THREE.Group();
  divingBoardPivot.position.set(0, 3.3, -19.5);
  scene.add(divingBoardPivot);

  const boardMesh = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.22, 6.4), boardMat);
  boardMesh.position.set(0, 0, 3.1);
  boardMesh.castShadow = true;
  divingBoardPivot.add(boardMesh);

  const gripStrip = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.04, 1.6), boardGripMat);
  gripStrip.position.set(0, 0.13, 5.4);
  divingBoardPivot.add(gripStrip);

  let boardFlex = 0;
  let boardFlexVel = 0;

  // --- Curved Tropical Water Slide (Northeast Corner) ---
  const slideCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(35, 11.8, -23.0),
    new THREE.Vector3(38.5, 9.8, -16.0),
    new THREE.Vector3(36.0, 6.6, -9.5),
    new THREE.Vector3(29.5, 3.3, -7.2),
    new THREE.Vector3(22.5, 0.9, -7.2),
  ]);

  const slideTubeGeo = new THREE.TubeGeometry(slideCurve, 44, 1.55, 12, false);
  const slideMat = new THREE.MeshStandardMaterial({
    color: '#fb7185',
    roughness: 0.22,
    metalness: 0.1,
  });
  const slideMesh = new THREE.Mesh(slideTubeGeo, slideMat);
  slideMesh.castShadow = true;
  slideMesh.receiveShadow = true;
  scene.add(slideMesh);

  // Accent yellow stripe rails along slide supports
  const supportMat = new THREE.MeshStandardMaterial({ color: '#f59e0b', roughness: 0.55 });
  const supportPts = [0.05, 0.35, 0.65, 0.88];
  for (const u of supportPts) {
    const pt = slideCurve.getPoint(u);
    const h = Math.max(1, pt.y);
    const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.52, h, 10), supportMat);
    pillar.position.set(pt.x, h / 2 - 0.5, pt.z);
    pillar.castShadow = true;
    scene.add(pillar);
  }

  // Slide tower platform + stairs
  addBox(6.4, 1.0, 6.4, 35, 11.3, -24.5, woodMat, true, true);
  for (const [px, pz] of [[32.2, -21.8], [37.8, -21.8], [32.2, -27.2], [37.8, -27.2]]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.4, 11.8, 10), darkWoodMat);
    post.position.set(px, 5.9, pz);
    post.castShadow = true;
    scene.add(post);
  }
  // Tropical canopy roof over slide tower
  const slideRoof = new THREE.Mesh(new THREE.ConeGeometry(5.6, 3.0, 6), thatchMat);
  slideRoof.position.set(35, 16.5, -24.5);
  slideRoof.castShadow = true;
  scene.add(slideRoof);

  // Slide ladder / stairs on North side of tower
  for (let i = 0; i < 11; i++) {
    addBox(3.4, 0.35, 0.9, 35, 0.9 + i * 1.0, -28.0 - (10 - i) * 0.45, woodMat, true, true);
  }

  // --- Interactive Spots List (Loungers, Cabana, Tiki Bar, Slide, Diving Board) ---
  const interactables = [];

  // Water slide quick-ride trigger at base and top
  interactables.push({
    id: 'slide-base',
    type: 'slide',
    pos: new THREE.Vector3(35, 0.5, -31.5),
    radius: 6.0,
    label: '🌊 Ride Tropical Water Slide!',
  });
  interactables.push({
    id: 'slide-top',
    type: 'slide',
    pos: new THREE.Vector3(35, 11.8, -24.0),
    radius: 5.5,
    label: '🌊 Slide Down!',
  });

  // Diving board quick-cannonball prompt near stairs/board
  interactables.push({
    id: 'diving-board',
    type: 'dive',
    pos: new THREE.Vector3(0, 3.3, -15.5),
    radius: 4.2,
    label: '💦 Cannonball Dive!',
  });

  // --- Sun Loungers & Striped Resort Umbrellas ---
  const loungerFrameGeo = new THREE.BoxGeometry(2.8, 0.45, 6.2);
  const loungerBackGeo = new THREE.BoxGeometry(2.6, 0.35, 2.2);
  const cushionMatA = new THREE.MeshStandardMaterial({ color: '#38bdf8', roughness: 0.8 });
  const cushionMatB = new THREE.MeshStandardMaterial({ color: '#fb7185', roughness: 0.8 });
  const cushionMatC = new THREE.MeshStandardMaterial({ color: '#facc15', roughness: 0.8 });
  const cushions = [cushionMatA, cushionMatB, cushionMatC];

  const loungerSpecs = [
    { x: -16, z: 26, rotY: Math.PI, c: 0 },
    { x: -7, z: 26, rotY: Math.PI, c: 1 },
    { x: 7, z: 26, rotY: Math.PI, c: 2 },
    { x: 16, z: 26, rotY: Math.PI, c: 0 },
    { x: -36, z: 5, rotY: Math.PI / 2, c: 1 },
    { x: -36, z: 12.5, rotY: Math.PI / 2, c: 2 },
  ];

  loungerSpecs.forEach((sp, idx) => {
    const g = new THREE.Group();
    g.position.set(sp.x, 0, sp.z);
    g.rotation.y = sp.rotY;

    const frame = new THREE.Mesh(loungerFrameGeo, woodMat);
    frame.position.y = 0.65;
    frame.castShadow = true;
    frame.receiveShadow = true;
    g.add(frame);

    const pad = new THREE.Mesh(new THREE.BoxGeometry(2.55, 0.28, 5.8), cushions[sp.c]);
    pad.position.y = 0.98;
    g.add(pad);

    const back = new THREE.Mesh(loungerBackGeo, cushions[sp.c]);
    back.position.set(0, 1.55, -2.1);
    back.rotation.x = 0.55;
    g.add(back);

    scene.add(g);

    interactables.push({
      id: `lounger-${idx}`,
      type: 'lounger',
      pos: new THREE.Vector3(sp.x, 0.9, sp.z),
      sitPos: new THREE.Vector3(sp.x, 1.15, sp.z),
      rotY: sp.rotY,
      radius: 4.5,
      label: '😎 Chill on Sun Lounger',
    });
  });

  // Striped Resort Umbrellas
  const umbrellaSpecs = [
    { x: -11.5, z: 27, c1: '#ffffff', c2: '#0ea5e9' },
    { x: 11.5, z: 27, c1: '#ffffff', c2: '#fb7185' },
    { x: -37.5, z: 8.8, c1: '#ffffff', c2: '#f59e0b' },
    { x: 35, z: 25, c1: '#ffffff', c2: '#14b8a6' },
  ];
  const umbPoleGeo = new THREE.CylinderGeometry(0.16, 0.18, 7.6, 10);
  const umbCanopyGeo = new THREE.ConeGeometry(5.6, 1.85, 16, 1, true);

  for (const u of umbrellaSpecs) {
    const pole = new THREE.Mesh(umbPoleGeo, woodMat);
    pole.position.set(u.x, 3.8, u.z);
    pole.castShadow = true;
    scene.add(pole);

    const canopyMat = new THREE.MeshStandardMaterial({
      map: makeUmbrellaTexture(u.c1, u.c2),
      roughness: 0.72,
      side: THREE.DoubleSide,
    });
    const canopy = new THREE.Mesh(umbCanopyGeo, canopyMat);
    canopy.position.set(u.x, 7.6, u.z);
    canopy.castShadow = true;
    scene.add(canopy);
  }

  // --- Cozy Cabana (East Patio) ---
  const cabX = 43;
  const cabZ = 10;
  addBox(11, 0.65, 11, cabX, 0.325, cabZ, woodMat, true, true);
  for (const [dx, dz] of [[-5, -5], [5, -5], [-5, 5], [5, 5]]) {
    addBox(0.55, 7.5, 0.55, cabX + dx, 4.0, cabZ + dz, darkWoodMat, true);
  }
  // Pergola roof + draped curtains
  addBox(12, 0.45, 12, cabX, 7.9, cabZ, creamFabricMat, true, true);
  addBox(0.2, 6.8, 10, cabX + 5.1, 4.2, cabZ, creamFabricMat);
  addBox(10, 6.8, 0.2, cabX, 4.2, cabZ - 5.1, creamFabricMat);
  // Plush cabana daybed
  addBox(7.2, 1.0, 5.2, cabX + 0.6, 1.1, cabZ, cushionMatA, true, true);
  addBox(1.5, 0.9, 4.6, cabX + 3.4, 1.8, cabZ, cushionMatB, true);

  interactables.push({
    id: 'cabana-bed',
    type: 'lounger',
    pos: new THREE.Vector3(cabX, 1.2, cabZ),
    sitPos: new THREE.Vector3(cabX + 0.4, 1.65, cabZ),
    rotY: -Math.PI / 2,
    radius: 6.2,
    label: '🏝️ Relax in Cabana',
  });

  // --- Tiki Juice Bar (Southwest Patio) ---
  const tikiX = -40;
  const tikiZ = 24;
  // Counter base
  addBox(11.5, 2.8, 4.2, tikiX, 1.4, tikiZ, bambooMat, true, true);
  addBox(12.2, 0.32, 4.8, tikiX, 2.95, tikiZ, darkWoodMat, true, true);
  // Roof posts & thatched roof
  for (const [dx, dz] of [[-5.4, -2.0], [5.4, -2.0], [-5.4, 2.0], [5.4, 2.0]]) {
    const p = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.32, 8.2, 10), bambooMat);
    p.position.set(tikiX + dx, 4.1, tikiZ + dz);
    p.castShadow = true;
    scene.add(p);
  }
  const tikiRoof = new THREE.Mesh(new THREE.ConeGeometry(9.2, 3.6, 6), thatchMat);
  tikiRoof.position.set(tikiX, 9.6, tikiZ);
  tikiRoof.castShadow = true;
  scene.add(tikiRoof);

  // Glowing hanging lanterns under Tiki eaves
  const lanternMat = new THREE.MeshStandardMaterial({
    color: '#fef08a',
    emissive: '#f59e0b',
    emissiveIntensity: 1.2,
    roughness: 0.3,
  });
  const lanternGeo = new THREE.SphereGeometry(0.45, 10, 10);
  for (const lx of [-4.2, 0, 4.2]) {
    const lan = new THREE.Mesh(lanternGeo, lanternMat);
    lan.position.set(tikiX + lx, 7.2, tikiZ - 2.3);
    scene.add(lan);
  }

  // Tropical drink mugs on the bar counter
  const mugColors = ['#fb7185', '#facc15', '#34d399', '#38bdf8'];
  mugColors.forEach((col, i) => {
    const mug = new THREE.Mesh(
      new THREE.CylinderGeometry(0.25, 0.2, 0.65, 10),
      new THREE.MeshStandardMaterial({ color: col, roughness: 0.35 }),
    );
    mug.position.set(tikiX - 3.6 + i * 2.4, 3.45, tikiZ - 1.2);
    scene.add(mug);
  });

  // 3 Tiki barstools
  const stoolTopGeo = new THREE.CylinderGeometry(0.75, 0.72, 0.25, 12);
  const stoolLegGeo = new THREE.CylinderGeometry(0.18, 0.22, 1.8, 8);
  for (let i = 0; i < 3; i++) {
    const sx = tikiX - 3.2 + i * 3.2;
    const sz = tikiZ - 3.6;
    const leg = new THREE.Mesh(stoolLegGeo, darkWoodMat);
    leg.position.set(sx, 0.9, sz);
    scene.add(leg);
    const seat = new THREE.Mesh(stoolTopGeo, cushionMatC);
    seat.position.set(sx, 1.85, sz);
    scene.add(seat);
  }

  interactables.push({
    id: 'tiki-bar',
    type: 'tiki',
    pos: new THREE.Vector3(tikiX, 1.5, tikiZ - 4.2),
    radius: 6.5,
    label: '🍹 Grab Tropical Smoothie!',
  });

  // --- Swaying Palm Trees (shared geometries) ---
  const palmTrunkGeo = new THREE.CylinderGeometry(0.42, 0.62, 3.2, 8);
  const palmFrondGeo = new THREE.BoxGeometry(1.3, 0.12, 6.2);
  const palmTrunkMat = new THREE.MeshStandardMaterial({ color: '#7c5334', roughness: 0.9 });
  const palmLeafMat = new THREE.MeshStandardMaterial({ color: '#16a34a', roughness: 0.72 });
  const palmCrowns = [];

  const palmCoords = [
    [-55, -40], [-30, -42], [22, -42], [54, -38],
    [-56, -2], [-56, 36], [-24, 42], [18, 42],
    [54, 34], [56, -4], [48, -28], [-50, -24],
  ];

  palmCoords.forEach(([px, pz], idx) => {
    const tree = new THREE.Group();
    tree.position.set(px, 0, pz);
    const leanDir = (idx * 1.37) % (Math.PI * 2);
    const segments = 5;
    let curY = 0;
    let curX = 0;
    let curZ = 0;
    for (let s = 0; s < segments; s++) {
      const seg = new THREE.Mesh(palmTrunkGeo, palmTrunkMat);
      const lean = 0.08 + s * 0.04;
      seg.position.set(curX, curY + 1.5, curZ);
      seg.rotation.z = Math.cos(leanDir) * lean;
      seg.rotation.x = Math.sin(leanDir) * lean;
      seg.scale.setScalar(1 - s * 0.08);
      seg.castShadow = true;
      tree.add(seg);
      curY += 2.85;
      curX -= Math.cos(leanDir) * 0.45;
      curZ += Math.sin(leanDir) * 0.45;
    }
    const crown = new THREE.Group();
    crown.position.set(curX, curY + 0.2, curZ);
    const frondCount = 7;
    for (let f = 0; f < frondCount; f++) {
      const pivot = new THREE.Group();
      pivot.rotation.y = (f / frondCount) * Math.PI * 2;
      const frond = new THREE.Mesh(palmFrondGeo, palmLeafMat);
      frond.position.set(0, -0.35, 3.1);
      frond.rotation.x = 0.32;
      frond.castShadow = true;
      pivot.add(frond);
      crown.add(pivot);
    }
    tree.add(crown);
    scene.add(tree);
    palmCrowns.push({ crown, phase: idx * 0.85 });
  });

  // --- Glowing Fairy String Lights ---
  const bulbMat = new THREE.MeshStandardMaterial({
    color: '#fef9c3',
    emissive: '#fde047',
    emissiveIntensity: 1.4,
    roughness: 0.2,
  });
  const bulbGeo = new THREE.SphereGeometry(0.24, 8, 8);
  const wireMat = new THREE.MeshBasicMaterial({ color: '#1e293b' });
  const lightPosts = [
    new THREE.Vector3(-32, 9.5, -22),
    new THREE.Vector3(32, 9.5, -22),
    new THREE.Vector3(34, 9.5, 22),
    new THREE.Vector3(-32, 9.5, 22),
    new THREE.Vector3(-32, 9.5, -22),
  ];

  // String light poles
  for (let i = 0; i < 4; i++) {
    const p = lightPosts[i];
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, p.y, 8), darkWoodMat);
    pole.position.set(p.x, p.y / 2, p.z);
    scene.add(pole);
  }

  for (let i = 0; i < 4; i++) {
    const a = lightPosts[i];
    const b = lightPosts[i + 1];
    const mid = a.clone().lerp(b, 0.5);
    mid.y -= 2.2;
    const curve = new THREE.QuadraticBezierCurve3(a, mid, b);
    const wire = new THREE.Mesh(new THREE.TubeGeometry(curve, 16, 0.04, 4, false), wireMat);
    scene.add(wire);
    const count = 11;
    for (let j = 1; j < count; j++) {
      const pt = curve.getPoint(j / count);
      const bulb = new THREE.Mesh(bulbGeo, bulbMat);
      bulb.position.copy(pt);
      bulb.position.y -= 0.2;
      scene.add(bulb);
    }
  }

  // --- 4 Interactive Pool Floats ---
  function buildFlamingoFloat() {
    const g = new THREE.Group();
    const pink = new THREE.MeshStandardMaterial({ color: '#f472b6', roughness: 0.25, metalness: 0.05 });
    const beakMat = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.4 });
    const ring = new THREE.Mesh(new THREE.TorusGeometry(2.1, 0.72, 12, 24), pink);
    ring.rotation.x = Math.PI / 2;
    ring.castShadow = true;
    g.add(ring);

    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.42, 2.8, 10), pink);
    neck.position.set(0, 1.5, 1.9);
    neck.rotation.x = 0.15;
    g.add(neck);

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.55, 12, 10), pink);
    head.position.set(0, 2.9, 2.15);
    g.add(head);

    const beak = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.75, 8), beakMat);
    beak.position.set(0, 2.7, 2.75);
    beak.rotation.x = Math.PI * 0.65;
    g.add(beak);

    for (const s of [-1, 1]) {
      const wing = new THREE.Mesh(new THREE.BoxGeometry(0.35, 1.0, 2.2), pink);
      wing.position.set(s * 2.35, 0.4, -0.2);
      wing.rotation.z = s * -0.25;
      g.add(wing);
    }
    return g;
  }

  function buildDonutFloat() {
    const g = new THREE.Group();
    const dough = new THREE.MeshStandardMaterial({ color: '#f59e0b', roughness: 0.55 });
    const icing = new THREE.MeshStandardMaterial({ color: '#ec4899', roughness: 0.25 });
    const base = new THREE.Mesh(new THREE.TorusGeometry(2.05, 0.78, 12, 24), dough);
    base.rotation.x = Math.PI / 2;
    base.castShadow = true;
    g.add(base);

    const top = new THREE.Mesh(new THREE.TorusGeometry(2.05, 0.74, 12, 24), icing);
    top.rotation.x = Math.PI / 2;
    top.position.y = 0.16;
    g.add(top);

    const sprinkleColors = ['#fde047', '#38bdf8', '#4ade80', '#ffffff'];
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      const sp = new THREE.Mesh(
        new THREE.BoxGeometry(0.16, 0.1, 0.42),
        new THREE.MeshBasicMaterial({ color: sprinkleColors[i % sprinkleColors.length] }),
      );
      sp.position.set(Math.cos(a) * 2.05, 0.88, Math.sin(a) * 2.05);
      sp.rotation.y = a + 0.7;
      g.add(sp);
    }
    return g;
  }

  function buildDuckFloat() {
    const g = new THREE.Group();
    const yellow = new THREE.MeshStandardMaterial({ color: '#facc15', roughness: 0.25 });
    const orange = new THREE.MeshStandardMaterial({ color: '#f97316', roughness: 0.35 });
    const ring = new THREE.Mesh(new THREE.TorusGeometry(2.0, 0.72, 12, 24), yellow);
    ring.rotation.x = Math.PI / 2;
    ring.castShadow = true;
    g.add(ring);

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.95, 14, 12), yellow);
    head.position.set(0, 1.35, 1.85);
    g.add(head);

    const bill = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.32, 0.85), orange);
    bill.position.set(0, 1.2, 2.75);
    g.add(bill);

    const tail = new THREE.Mesh(new THREE.ConeGeometry(0.6, 1.1, 8), yellow);
    tail.position.set(0, 0.7, -2.25);
    tail.rotation.x = -0.7;
    g.add(tail);
    return g;
  }

  function buildPizzaFloat() {
    const g = new THREE.Group();
    const cheese = new THREE.MeshStandardMaterial({ color: '#fbbf24', roughness: 0.38 });
    const crust = new THREE.MeshStandardMaterial({ color: '#d97706', roughness: 0.65 });
    const pepMat = new THREE.MeshStandardMaterial({ color: '#dc2626', roughness: 0.45 });

    const slice = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 2.9, 0.48, 3), cheese);
    slice.rotation.y = Math.PI;
    slice.scale.set(1.1, 1, 1.45);
    slice.castShadow = true;
    g.add(slice);

    const crustBar = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 4.6, 10), crust);
    crustBar.rotation.z = Math.PI / 2;
    crustBar.position.set(0, 0.15, -2.05);
    g.add(crustBar);

    for (const [px, pz] of [[-0.85, -0.7], [0.85, -0.7], [0, 0.55], [-0.45, 1.65], [0.55, 1.35]]) {
      const pep = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.12, 10), pepMat);
      pep.position.set(px, 0.28, pz);
      g.add(pep);
    }
    return g;
  }

  const floats = [
    { id: 'flamingo', name: 'Pink Flamingo Float', mesh: buildFlamingoFloat(), pos: new THREE.Vector3(-10, POOL_BOUNDS.waterY, 2), vel: new THREE.Vector3(), rotY: 0.4, phase: 0.0, seatOffsetY: 0.35 },
    { id: 'donut', name: 'Neon Donut Float', mesh: buildDonutFloat(), pos: new THREE.Vector3(8, POOL_BOUNDS.waterY, 5), vel: new THREE.Vector3(), rotY: -0.6, phase: 1.5, seatOffsetY: 0.35 },
    { id: 'duck', name: 'Rubber Duck Float', mesh: buildDuckFloat(), pos: new THREE.Vector3(-4, POOL_BOUNDS.waterY, -7), vel: new THREE.Vector3(), rotY: 1.2, phase: 3.1, seatOffsetY: 0.35 },
    { id: 'pizza', name: 'Pizza Slice Float', mesh: buildPizzaFloat(), pos: new THREE.Vector3(12, POOL_BOUNDS.waterY, -4), vel: new THREE.Vector3(), rotY: 2.2, phase: 4.7, seatOffsetY: 0.45 },
  ];

  for (const fl of floats) {
    fl.mesh.position.copy(fl.pos);
    fl.mesh.rotation.y = fl.rotY;
    scene.add(fl.mesh);
  }

  // --- 2 Bouncy Beach Balls ---
  const ballGeo = new THREE.SphereGeometry(1.35, 20, 16);
  const balls = [
    {
      id: 0,
      radius: 1.35,
      pos: new THREE.Vector3(-13, POOL_BOUNDS.waterY + 1.2, -3),
      vel: new THREE.Vector3(),
      mesh: new THREE.Mesh(
        ballGeo,
        new THREE.MeshStandardMaterial({
          map: makeBeachBallTexture(['#ef4444', '#ffffff', '#3b82f6', '#ffffff', '#facc15', '#ffffff']),
          roughness: 0.22,
        }),
      ),
    },
    {
      id: 1,
      radius: 1.35,
      pos: new THREE.Vector3(13, POOL_BOUNDS.waterY + 1.2, 8),
      vel: new THREE.Vector3(),
      mesh: new THREE.Mesh(
        ballGeo,
        new THREE.MeshStandardMaterial({
          map: makeBeachBallTexture(['#ec4899', '#ffffff', '#14b8a6', '#ffffff', '#a855f7', '#ffffff']),
          roughness: 0.22,
        }),
      ),
    },
  ];
  for (const b of balls) {
    b.mesh.position.copy(b.pos);
    b.mesh.castShadow = true;
    scene.add(b.mesh);
  }

  // --- Vibe Presets (Day / Sunset / Night) ---
  const VIBES = {
    day: {
      skyTop: '#0284c7',
      skyMid: '#38bdf8',
      skyBot: '#e0f2fe',
      fogColor: '#bae6fd',
      fogNear: 95,
      fogFar: 320,
      sunColor: '#fffbeb',
      sunInt: 1.65,
      sunPos: [55, 72, 30],
      sunDiscColor: '#fef08a',
      sunDiscPos: [120, 115, 70],
      hemiSky: '#e0f2fe',
      hemiGround: '#d6c7b2',
      hemiInt: 1.15,
      poolGlow: 0.35,
      poolLed: 0.25,
      tikiInt: 0.35,
      hotTubInt: 0.25,
      bulbEmissive: 0.15,
      lanternEmissive: 0.3,
      waterColor: '#22d3ee',
      waterEmissive: '#0891b2',
      waterEmissiveInt: 0.12,
      oceanColor: '#0284c7',
    },
    sunset: {
      skyTop: '#312e81',
      skyMid: '#f43f5e',
      skyBot: '#fdba74',
      fogColor: '#fb923c',
      fogNear: 85,
      fogFar: 290,
      sunColor: '#ffad70',
      sunInt: 1.45,
      sunPos: [-65, 26, -55],
      sunDiscColor: '#fb923c',
      sunDiscPos: [-145, 32, -135],
      hemiSky: '#fed7aa',
      hemiGround: '#3b3f66',
      hemiInt: 0.95,
      poolGlow: 1.4,
      poolLed: 0.9,
      tikiInt: 2.1,
      hotTubInt: 1.2,
      bulbEmissive: 1.5,
      lanternEmissive: 1.35,
      waterColor: '#2dd4bf',
      waterEmissive: '#0d9488',
      waterEmissiveInt: 0.24,
      oceanColor: '#0f4c81',
    },
    night: {
      skyTop: '#020617',
      skyMid: '#1e1b4b',
      skyBot: '#312e81',
      fogColor: '#0f172a',
      fogNear: 75,
      fogFar: 250,
      sunColor: '#93c5fd',
      sunInt: 0.65,
      sunPos: [40, 58, -45],
      sunDiscColor: '#e2e8f0',
      sunDiscPos: [110, 95, -120],
      hemiSky: '#6366f1',
      hemiGround: '#1e293b',
      hemiInt: 0.58,
      poolGlow: 3.4,
      poolLed: 2.2,
      tikiInt: 3.0,
      hotTubInt: 2.2,
      bulbEmissive: 2.6,
      lanternEmissive: 2.4,
      waterColor: '#06b6d4',
      waterEmissive: '#22d3ee',
      waterEmissiveInt: 0.62,
      oceanColor: '#0c1b33',
    },
  };

  let currentVibe = 'sunset';
  let skyTex = null;

  function setVibe(mode) {
    const v = VIBES[mode] || VIBES.sunset;
    currentVibe = mode in VIBES ? mode : 'sunset';

    if (skyTex) skyTex.dispose();
    skyTex = makeSkyTexture(v.skyTop, v.skyMid, v.skyBot);
    scene.background = skyTex;
    scene.fog = new THREE.Fog(v.fogColor, v.fogNear, v.fogFar);

    if (renderer) {
      const env = createProceduralEnvMap(renderer, {
        skyTop: v.skyTop,
        skyHorizon: v.skyBot,
        ground: '#1e293b',
        sunColor: v.sunDiscColor,
        intensity: currentVibe === 'night' ? 0.55 : 0.85,
      });
      if (env) scene.environment = env;
    }

    sunLight.color.set(v.sunColor);
    sunLight.intensity = v.sunInt;
    sunLight.position.set(...v.sunPos);
    sunDiscMat.color.set(v.sunDiscColor);
    sunDisc.position.set(...v.sunDiscPos);

    hemiLight.color.set(v.hemiSky);
    hemiLight.groundColor.set(v.hemiGround);
    hemiLight.intensity = v.hemiInt;

    poolGlowLight.intensity = v.poolGlow;
    poolLedMat.emissiveIntensity = v.poolLed;
    tikiLight.intensity = v.tikiInt;
    hotTubLight.intensity = v.hotTubInt;
    bulbMat.emissiveIntensity = v.bulbEmissive;
    lanternMat.emissiveIntensity = v.lanternEmissive;

    waterMat.color.set(v.waterColor);
    waterMat.emissive.set(v.waterEmissive);
    waterMat.emissiveIntensity = v.waterEmissiveInt;
    oceanMat.color.set(v.oceanColor);
    return currentVibe;
  }

  setVibe('sunset');

  // --- Ground / Floor Height & Water Helper ---
  function isInMainPool(x, z) {
    return x > POOL_BOUNDS.minX + 0.4 && x < POOL_BOUNDS.maxX - 0.4
      && z > POOL_BOUNDS.minZ + 0.4 && z < POOL_BOUNDS.maxZ - 0.4;
  }

  function isInHotTub(x, z) {
    const dx = x - HOT_TUB.x;
    const dz = z - HOT_TUB.z;
    return (dx * dx + dz * dz) < (HOT_TUB.innerR * HOT_TUB.innerR);
  }

  function getWaterLevelAt(x, z) {
    if (isInMainPool(x, z)) return POOL_BOUNDS.waterY;
    if (isInHotTub(x, z)) return HOT_TUB.waterY;
    return -999;
  }

  function getFloorY(x, z, curY = 0) {
    // Diving board platform & springboard
    if (Math.abs(x) <= 1.85 && z >= -27.0 && z <= -13.0) {
      if (z <= -21.0) {
        // Stairs from z=-27 (y=0) up to z=-21 (y=3.2)
        const t = Math.max(0, Math.min(1, (z + 27.0) / 6.0));
        return t * 3.2;
      }
      if (z <= -18.2) return 3.2;
      // Springboard deck over water (only stand on it if near/above board height)
      if (Math.abs(x) <= 1.15 && curY >= 1.8) return 3.42;
    }

    // Slide tower platform
    if (x >= 31.8 && x <= 38.2 && z >= -27.7 && z <= -21.3 && curY >= 8.5) {
      return 11.8;
    }

    // Hot tub interior, rim, and stairs
    const hdx = x - HOT_TUB.x;
    const hdz = z - HOT_TUB.z;
    const hDist = Math.hypot(hdx, hdz);
    if (hDist < HOT_TUB.innerR) return HOT_TUB.floorY;
    if (hDist <= HOT_TUB.outerR) return HOT_TUB.rimY;
    if (x >= HOT_TUB.x + HOT_TUB.outerR - 0.5 && x <= HOT_TUB.x + HOT_TUB.outerR + 2.2 && Math.abs(z - HOT_TUB.z) <= 2.3) {
      return 0.8;
    }

    // Cabana raised floor
    if (x >= cabX - 5.5 && x <= cabX + 5.5 && z >= cabZ - 5.5 && z <= cabZ + 5.5) {
      return 0.65;
    }

    // Main Pool basin floor (walk-in shallow steps on South -> sloped to deep end on North)
    if (isInMainPool(x, z)) {
      if (z > 16.0) return -0.6;
      if (z > 14.0) return -1.4;
      if (z > 12.0) return -2.2;
      const t = Math.max(0, Math.min(1, (12.0 - z) / 30.0));
      return -2.7 - t * 2.5; // slopes from -2.7 to -5.2
    }

    // Default patio deck
    return 0;
  }

  function triggerBoardBounce() {
    boardFlexVel = -7.5;
  }

  function update(t, dt) {
    // Animate rippling water vertices & scrolling shimmer texture
    waterTex.offset.x = (t * 0.03) % 1;
    waterTex.offset.y = (t * 0.022) % 1;

    const posAttr = waterGeo.attributes.position;
    for (let i = 0; i < posAttr.count; i++) {
      const vx = posAttr.getX(i);
      const vz = posAttr.getZ(i);
      const wave = Math.sin(vx * 0.22 + t * 2.1) * 0.075 + Math.cos(vz * 0.27 + t * 1.7) * 0.065;
      posAttr.setY(i, waterBaseY[i] + wave);
    }
    posAttr.needsUpdate = true;

    // Diving board spring oscillation
    if (Math.abs(boardFlex) > 0.001 || Math.abs(boardFlexVel) > 0.001) {
      const springK = 110;
      const damp = 6.5;
      boardFlexVel += (-springK * boardFlex - damp * boardFlexVel) * dt;
      boardFlex += boardFlexVel * dt;
      divingBoardPivot.rotation.x = Math.max(-0.22, Math.min(0.22, -boardFlex * 0.18));
    }

    // Swaying palm crowns
    for (const p of palmCrowns) {
      p.crown.rotation.z = Math.sin(t * 1.15 + p.phase) * 0.055;
      p.crown.rotation.x = Math.cos(t * 0.9 + p.phase) * 0.04;
    }

    // Rising hot tub bubbles
    for (const b of tubBubbles) {
      b.mesh.position.y += b.speed * dt;
      b.mesh.position.x = HOT_TUB.x + Math.cos(b.angle) * b.rad + Math.sin(t * 2.5 + b.phase) * 0.22;
      if (b.mesh.position.y > HOT_TUB.waterY + 3.2) {
        b.mesh.position.y = HOT_TUB.waterY - 0.1;
      }
      const life = (b.mesh.position.y - HOT_TUB.waterY) / 3.2;
      b.mesh.scale.setScalar(b.baseScale * (0.65 + life * 0.8));
    }

    // Gentle bobbing for pool floats (when not ridden, main.js updates ridden float)
    for (const fl of floats) {
      const bob = Math.sin(t * 2.0 + fl.phase) * 0.12;
      fl.mesh.position.set(fl.pos.x, POOL_BOUNDS.waterY + bob, fl.pos.z);
      fl.mesh.rotation.y = fl.rotY;
      fl.mesh.rotation.z = Math.sin(t * 1.6 + fl.phase) * 0.045;
      fl.mesh.rotation.x = Math.cos(t * 1.4 + fl.phase) * 0.035;
    }
  }

  return {
    floats,
    balls,
    interactables,
    slideCurve,
    setVibe,
    getVibe: () => currentVibe,
    getFloorY,
    getWaterLevelAt,
    isInMainPool,
    isInHotTub,
    triggerBoardBounce,
    update,
  };
}
