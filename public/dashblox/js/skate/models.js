// Procedural 3D Skateboard Rig & Neon Skatepark Arena for Neon SkateBlox.
import * as THREE from 'three';

export const DECK_DESIGNS = {
  cyber:   { id: 'cyber',   name: 'Neon Cyber',    badge: 'BALANCED',     bg: '#090d1e', c1: '#38bdf8', c2: '#f472b6', wheel: 0x38bdf8 },
  flames:  { id: 'flames',  name: 'Jackson Blaze', badge: '+12% POP',     bg: '#1c0a09', c1: '#f97316', c2: '#fde047', wheel: 0xf97316 },
  prism:   { id: 'prism',   name: 'Galaxy Prism',  badge: '+15% FLIP',    bg: '#1e1b4b', c1: '#a855f7', c2: '#22d3ee', wheel: 0xa855f7 },
  gold:    { id: 'gold',    name: '24K Crown',     badge: 'PRO GRIND',    bg: '#422006', c1: '#facc15', c2: '#ffffff', wheel: 0xfacc15 },
  checker: { id: 'checker', name: 'Retro Street',  badge: '+10% SPEED',   bg: '#0f172a', c1: '#4ade80', c2: '#f8fafc', wheel: 0x4ade80 },
};

function createDeckBottomTexture(deckId) {
  const spec = DECK_DESIGNS[deckId] || DECK_DESIGNS.cyber;
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 128;
  const ctx = c.getContext('2d');

  ctx.fillStyle = spec.bg;
  ctx.fillRect(0, 0, 512, 128);

  if (deckId === 'checker') {
    for (let x = 0; x < 512; x += 32) {
      for (let y = 0; y < 128; y += 32) {
        if (((x + y) / 32) % 2 === 0) {
          ctx.fillStyle = spec.c1;
          ctx.fillRect(x, y, 32, 32);
        }
      }
    }
  } else {
    const grad = ctx.createLinearGradient(0, 0, 512, 128);
    grad.addColorStop(0, spec.c1);
    grad.addColorStop(0.5, spec.c2);
    grad.addColorStop(1, spec.c1);
    ctx.strokeStyle = grad;
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.moveTo(0, 64);
    ctx.bezierCurveTo(140, 10, 360, 118, 512, 64);
    ctx.stroke();

    ctx.fillStyle = grad;
    ctx.font = 'bold 34px Outfit, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('NEON SKATEBLOX', 256, 64);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createGripTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 64;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#111827';
  ctx.fillRect(0, 0, 256, 64);
  for (let i = 0; i < 1800; i++) {
    ctx.fillStyle = Math.random() > 0.5 ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.4)';
    ctx.fillRect(Math.random() * 256, Math.random() * 64, 1.5, 1.5);
  }
  ctx.fillStyle = '#38bdf8';
  ctx.fillRect(28, 6, 6, 52);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Builds an articulated 3D Skateboard (length along Z: -0.78..+0.78, width along X: 0.42).
 * Center of mass at y = 0.16 above ground when resting.
 */
export function createSkateboardMesh(deckId = 'cyber') {
  const spec = DECK_DESIGNS[deckId] || DECK_DESIGNS.cyber;
  const root = new THREE.Group();

  // Inner spin/flip pivot so yaw, roll (kickflip), pitch (manual/shuvit) compose cleanly
  const boardPivot = new THREE.Group();
  root.add(boardPivot);

  const gripMat = new THREE.MeshStandardMaterial({ map: createGripTexture(), roughness: 0.92 });
  const bottomMat = new THREE.MeshStandardMaterial({ map: createDeckBottomTexture(deckId), roughness: 0.35, metalness: 0.18 });
  const plyMat = new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.6 });

  // Main deck flat section
  const deckMaterials = [plyMat, plyMat, gripMat, bottomMat, plyMat, plyMat];
  const centerDeck = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.032, 1.04), deckMaterials);
  centerDeck.castShadow = true;
  boardPivot.add(centerDeck);

  // Kicked Nose (-Z) & Tail (+Z)
  const nose = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.03, 0.3), deckMaterials);
  nose.position.set(0, 0.042, -0.63);
  nose.rotation.x = 0.28;
  nose.castShadow = true;
  boardPivot.add(nose);

  const tail = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.03, 0.3), deckMaterials);
  tail.position.set(0, 0.042, 0.63);
  tail.rotation.x = -0.28;
  tail.castShadow = true;
  boardPivot.add(tail);

  // Metal Trucks & 4 Spinning Wheels
  const truckMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.85, roughness: 0.22 });
  const wheelMat = new THREE.MeshStandardMaterial({
    color: spec.wheel,
    emissive: spec.wheel,
    emissiveIntensity: 0.35,
    roughness: 0.35,
  });
  const hubMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.5 });

  const wheels = [];
  for (const tz of [-0.42, 0.42]) {
    const baseplate = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.025, 0.16), truckMat);
    baseplate.position.set(0, -0.028, tz);
    boardPivot.add(baseplate);

    const hanger = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.4, 10), truckMat);
    hanger.rotation.z = Math.PI / 2;
    hanger.position.set(0, -0.075, tz);
    boardPivot.add(hanger);

    for (const wx of [-0.21, 0.21]) {
      const wGroup = new THREE.Group();
      wGroup.position.set(wx, -0.075, tz);
      const tire = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.068, 0.065, 16), wheelMat);
      tire.rotation.z = Math.PI / 2;
      tire.castShadow = true;
      wGroup.add(tire);

      const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.034, 0.068, 10), hubMat);
      hub.rotation.z = Math.PI / 2;
      wGroup.add(hub);

      boardPivot.add(wGroup);
      wheels.push(wGroup);
    }
  }

  // Contact shadow disc (follows ground height below board)
  const shadowMesh = new THREE.Mesh(
    new THREE.CircleGeometry(0.58, 24),
    new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.42, depthWrite: false })
  );
  shadowMesh.rotation.x = -Math.PI / 2;
  shadowMesh.position.y = 0.02;

  // Under-board neon glow disc (pulses on combos & SPECIAL!)
  const glowMesh = new THREE.Mesh(
    new THREE.RingGeometry(0.32, 0.72, 24),
    new THREE.MeshBasicMaterial({ color: spec.wheel, transparent: true, opacity: 0.25, side: THREE.DoubleSide, depthWrite: false })
  );
  glowMesh.rotation.x = -Math.PI / 2;
  glowMesh.position.y = 0.025;

  return { root, boardPivot, wheels, shadowMesh, glowMesh };
}

export function disposeObject3D(obj) {
  if (!obj) return;
  obj.traverse((c) => {
    if (c.geometry) c.geometry.dispose();
    if (c.material) {
      const ms = Array.isArray(c.material) ? c.material : [c.material];
      for (const m of ms) { if (m.map) m.map.dispose(); m.dispose(); }
    }
  });
}

/**
 * Builds the Neon SkateBlox Skatepark & returns collision obstacles:
 * - ramps: { x, z, hw, hd, height, dirZ } (inclined planes)
 * - boxes: { x, z, hw, hd, height } (funboxes / ledges)
 * - rails: { x1, z1, x2, z2, y, radius } (grindable rails)
 * - boosts: { x, z, radius } (speed boost pads)
 * - tokens: { mesh, x, y, z, collected }
 */
export function buildSkatepark(scene) {
  const group = new THREE.Group();
  scene.add(group);

  scene.background = new THREE.Color(0x060918);
  scene.fog = new THREE.FogExp2(0x0b122b, 0.0085);

  const hemi = new THREE.HemisphereLight(0xbae6fd, 0x0f172a, 0.78);
  group.add(hemi);

  const dirLight = new THREE.DirectionalLight(0xe0f2fe, 1.35);
  dirLight.position.set(28, 42, 24);
  dirLight.castShadow = true;
  dirLight.shadow.mapSize.set(2048, 2048);
  dirLight.shadow.camera.near = 5;
  dirLight.shadow.camera.far = 140;
  dirLight.shadow.camera.left = -55;
  dirLight.shadow.camera.right = 55;
  dirLight.shadow.camera.top = 55;
  dirLight.shadow.camera.bottom = -55;
  group.add(dirLight);

  // Neon Grid Floor
  const floorCanvas = document.createElement('canvas');
  floorCanvas.width = 512;
  floorCanvas.height = 512;
  const fctx = floorCanvas.getContext('2d');
  fctx.fillStyle = '#0f172a';
  fctx.fillRect(0, 0, 512, 512);
  fctx.strokeStyle = 'rgba(56, 189, 248, 0.22)';
  fctx.lineWidth = 2;
  for (let i = 0; i <= 512; i += 64) {
    fctx.beginPath(); fctx.moveTo(i, 0); fctx.lineTo(i, 512); fctx.stroke();
    fctx.beginPath(); fctx.moveTo(0, i); fctx.lineTo(512, i); fctx.stroke();
  }
  const floorTex = new THREE.CanvasTexture(floorCanvas);
  floorTex.wrapS = THREE.RepeatWrapping;
  floorTex.wrapT = THREE.RepeatWrapping;
  floorTex.repeat.set(22, 22);
  floorTex.colorSpace = THREE.SRGBColorSpace;

  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(140, 140),
    new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.72, metalness: 0.12 })
  );
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  group.add(floor);

  // Arena Perimeter Walls with Street-Art Graffiti & Neon Trim
  function createGraffitiMat(text, accent) {
    const gc = document.createElement('canvas');
    gc.width = 1024;
    gc.height = 128;
    const gctx = gc.getContext('2d');
    gctx.fillStyle = '#141a29';
    gctx.fillRect(0, 0, 1024, 128);
    // Spray paint splatters
    for (let i = 0; i < 65; i++) {
      gctx.fillStyle = i % 2 === 0 ? accent : 'rgba(255,255,255,0.12)';
      gctx.beginPath();
      gctx.arc(Math.random() * 1024, Math.random() * 128, 3 + Math.random() * 14, 0, Math.PI * 2);
      gctx.fill();
    }
    gctx.font = 'italic 900 58px Outfit, sans-serif';
    gctx.textAlign = 'center';
    gctx.textBaseline = 'middle';
    gctx.strokeStyle = '#050816';
    gctx.lineWidth = 10;
    gctx.strokeText(text, 512, 66);
    gctx.fillStyle = accent;
    gctx.fillText(text, 512, 66);
    const tex = new THREE.CanvasTexture(gc);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.repeat.set(3, 1);
    return new THREE.MeshStandardMaterial({ map: tex, roughness: 0.72 });
  }

  const trimMat = new THREE.MeshBasicMaterial({ color: 0xf472b6 });
  const wallSpecs = [
    [0, -68, 140, 2, 'SKATE OR DIE  •  SHRED EVERYTHING', '#38bdf8'],
    [0, 68, 140, 2, 'NO COMPLIANCE  •  JACKSON 10', '#f472b6'],
    [-68, 0, 2, 140, 'GRIND THE WORLD  •  900°', '#facc15'],
    [68, 0, 2, 140, 'DROP IN  •  NEON SKATEBLOX', '#4ade80'],
  ];
  for (const [wx, wz, ww, wd, txt, col] of wallSpecs) {
    const w = new THREE.Mesh(new THREE.BoxGeometry(ww, 3.4, wd), createGraffitiMat(txt, col));
    w.position.set(wx, 1.7, wz);
    group.add(w);
    const t = new THREE.Mesh(new THREE.BoxGeometry(ww, 0.18, wd + 0.1), trimMat);
    t.position.set(wx, 3.45, wz);
    group.add(t);
  }

  const ramps = [];
  const boxes = [];
  const rails = [];
  const boosts = [];
  const tokens = [];

  const rampMat = new THREE.MeshStandardMaterial({ color: 0x1e3a8a, roughness: 0.45, metalness: 0.18 });
  const boxMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.5 });
  const copingMat = new THREE.MeshStandardMaterial({ color: 0xf472b6, emissive: 0xf472b6, emissiveIntensity: 0.35, metalness: 0.7, roughness: 0.25 });
  const railMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 0.45, metalness: 0.85, roughness: 0.2 });

  function addRamp(x, z, w, d, h, dirZ = -1) {
    // Wedge built via ExtrudeGeometry or custom BufferGeometry
    const hw = w / 2;
    const hd = d / 2;
    const shape = new THREE.Shape();
    if (dirZ < 0) {
      // Low at +hd, high at -hd
      shape.moveTo(-hd, 0);
      shape.lineTo(hd, 0);
      shape.lineTo(-hd, h);
      shape.closePath();
    } else {
      shape.moveTo(-hd, 0);
      shape.lineTo(hd, 0);
      shape.lineTo(hd, h);
      shape.closePath();
    }
    const geo = new THREE.ExtrudeGeometry(shape, { depth: w, bevelEnabled: false });
    geo.rotateY(Math.PI / 2);
    geo.translate(-hw, 0, 0);
    const mesh = new THREE.Mesh(geo, rampMat);
    mesh.position.set(x, 0, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);

    // Neon coping lip at top edge
    const lip = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, w, 10), copingMat);
    lip.rotation.z = Math.PI / 2;
    lip.position.set(x, h, z + (dirZ < 0 ? -hd : hd));
    group.add(lip);

    ramps.push({ x, z, hw, hd, height: h, dirZ });
  }

  function addBox(x, z, w, d, h) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), boxMat);
    mesh.position.set(x, h / 2, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);

    const trim = new THREE.Mesh(new THREE.BoxGeometry(w + 0.06, 0.1, d + 0.06), copingMat);
    trim.position.set(x, h - 0.04, z);
    group.add(trim);

    boxes.push({ x, z, hw: w / 2, hd: d / 2, height: h });
  }

  function addRail(x1, z1, x2, z2, y) {
    const p1 = new THREE.Vector3(x1, y, z1);
    const p2 = new THREE.Vector3(x2, y, z2);
    const len = p1.distanceTo(p2);
    const mid = p1.clone().add(p2).multiplyScalar(0.5);

    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, len, 12), railMat);
    bar.position.copy(mid);
    bar.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), p2.clone().sub(p1).normalize());
    bar.castShadow = true;
    group.add(bar);

    for (const [px, pz] of [[x1, z1], [x2, z2]]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, y, 8), railMat);
      leg.position.set(px, y / 2, pz);
      group.add(leg);
    }

    rails.push({ x1, z1, x2, z2, y, radius: 0.42 });
  }

  function addBoost(x, z) {
    const pad = new THREE.Mesh(
      new THREE.CylinderGeometry(1.4, 1.5, 0.08, 24),
      new THREE.MeshBasicMaterial({ color: 0x4ade80 })
    );
    pad.position.set(x, 0.04, z);
    group.add(pad);
    boosts.push({ x, z, radius: 1.55 });
  }

  function addToken(x, y, z) {
    const mesh = new THREE.Mesh(
      new THREE.TorusGeometry(0.42, 0.11, 10, 20),
      new THREE.MeshBasicMaterial({ color: 0xfacc15 })
    );
    mesh.position.set(x, y, z);
    group.add(mesh);
    tokens.push({ mesh, x, y, z, collected: false });
  }

  // --- Skatepark Layout ---
  // Center Funbox + Ramps on both ends
  addBox(0, -14, 10, 8, 1.15);
  addRamp(0, -7, 10, 6, 1.15, -1);
  addRamp(0, -21, 10, 6, 1.15, 1);
  addRail(-5.3, -10, -5.3, -18, 1.55);
  addRail(5.3, -10, 5.3, -18, 1.55);

  // Big Mega Launch Ramps at North & South
  addRamp(-18, -36, 12, 10, 3.4, -1);
  addRamp(18, -36, 12, 10, 3.4, -1);
  addRamp(0, 26, 14, 10, 3.0, 1);

  // Side Quarter-style Launchers
  addRamp(-36, 0, 10, 9, 2.8, -1);
  addRamp(36, 0, 10, 9, 2.8, 1);

  // Street Flatbar Rails & Ledges
  addRail(-14, 6, -14, -8, 0.68);
  addRail(14, 6, 14, -8, 0.68);
  addRail(-24, 18, -10, 18, 0.72);
  addRail(10, 18, 24, 18, 0.72);

  // High Sky-Rail above Center Funbox!
  addRail(0, -6, 0, -22, 2.45);

  // Grind Ledges
  addBox(-24, -14, 4, 14, 0.9);
  addBox(24, -14, 4, 14, 0.9);

  // 6-Stair Street Set + Handrail! (seamless approach ramp into top stair)
  for (let s = 0; s < 6; s++) {
    addBox(-24, 29 - s * 1.1, 7, 1.1, 0.32 * (6 - s));
  }
  addRamp(-24, 32.05, 7, 5.0, 1.92, -1);
  addRail(-24, 30, -24, 22, 2.35);

  // Boost Pads
  addBoost(0, 6);
  addBoost(-18, -22);
  addBoost(18, -22);
  addBoost(0, -34);

  // Collectible S-K-A-T-E Floating Letters!
  const skateLetters = [];
  const letterDefs = [
    ['S', -14, 1.35, -1, '#38bdf8'],
    ['K', 0, 3.25, -14, '#f472b6'],
    ['A', 14, 1.35, -1, '#facc15'],
    ['T', -24, 3.1, 26, '#4ade80'],
    ['E', 0, 4.2, 32, '#a855f7'],
  ];
  letterDefs.forEach(([ch, lx, ly, lz, col], idx) => {
    const lc = document.createElement('canvas');
    lc.width = 128; lc.height = 128;
    const lctx = lc.getContext('2d');
    lctx.fillStyle = '#090d1e';
    lctx.fillRect(0, 0, 128, 128);
    lctx.strokeStyle = col;
    lctx.lineWidth = 10;
    lctx.strokeRect(5, 5, 118, 118);
    lctx.font = '900 76px Outfit, sans-serif';
    lctx.textAlign = 'center';
    lctx.textBaseline = 'middle';
    lctx.fillStyle = col;
    lctx.fillText(ch, 64, 68);
    const ltex = new THREE.CanvasTexture(lc);
    ltex.colorSpace = THREE.SRGBColorSpace;
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.95, 0.95, 0.95),
      new THREE.MeshBasicMaterial({ map: ltex })
    );
    mesh.position.set(lx, ly, lz);
    group.add(mesh);
    skateLetters.push({ char: ch, idx, mesh, x: lx, y: ly, z: lz, collected: false });
  });

  // Collectibles / Air Tokens
  addToken(0, 2.3, -14);
  addToken(0, 3.3, -14);
  addToken(-18, 4.6, -42);
  addToken(18, 4.6, -42);
  addToken(-14, 1.35, -1);
  addToken(14, 1.35, -1);
  addToken(0, 4.2, 32);
  addToken(-24, 1.6, -14);
  addToken(24, 1.6, -14);

  return {
    group,
    dirLight,
    ramps,
    boxes,
    rails,
    boosts,
    tokens,
    skateLetters,
    update(dt, t) {
      for (const tk of tokens) {
        if (!tk.collected) {
          tk.mesh.rotation.y += dt * 2.5;
          tk.mesh.position.y = tk.y + Math.sin(t * 3 + tk.x) * 0.16;
        }
      }
      for (const sl of skateLetters) {
        if (!sl.collected) {
          sl.mesh.rotation.y += dt * 2.2;
          sl.mesh.position.y = sl.y + Math.sin(t * 2.6 + sl.idx) * 0.2;
        }
      }
    },
    dispose() {
      scene.remove(group);
      group.traverse((c) => {
        if (c.geometry) c.geometry.dispose();
        if (c.material) {
          const ms = Array.isArray(c.material) ? c.material : [c.material];
          for (const m of ms) { if (m.map) m.map.dispose(); m.dispose(); }
        }
      });
    },
  };
}
