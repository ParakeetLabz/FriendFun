// Surreal Dreamscape / Floating Ruins: procedural islands, shifting sky biomes, waterfalls, crystals & portals.
import * as THREE from 'three';

export const BIOMES = [
  {
    name: 'Dawn Sanctuary',
    skyTop: '#2563eb', skyMid: '#7dd3fc', skyBot: '#fef3c7',
    fog: 0xbae6fd, sunColor: 0xfff3d6, hemiSky: 0xe0f2fe, hemiGround: 0x475569,
    stone: '#cbd5e1', stoneDark: '#64748b', trim: '#38bdf8', crystal: '#2dd4bf', water: '#67e8f9',
  },
  {
    name: 'Amber Tempest',
    skyTop: '#7c2d12', skyMid: '#ea580c', skyBot: '#fde68a',
    fog: 0xfdba74, sunColor: 0xffedd5, hemiSky: 0xfed7aa, hemiGround: 0x451a03,
    stone: '#78716c', stoneDark: '#44403c', trim: '#f59e0b', crystal: '#fb923c', water: '#fde047',
  },
  {
    name: 'Twilight Spire',
    skyTop: '#1e1b4b', skyMid: '#6d28d9', skyBot: '#f0abfc',
    fog: 0x4c1d95, sunColor: 0xe9d5ff, hemiSky: 0xc4b5fd, hemiGround: 0x1e1b4b,
    stone: '#94a3b8', stoneDark: '#334155', trim: '#e879f9', crystal: '#a855f7', water: '#c084fc',
  },
  {
    name: 'Astral Zenith',
    skyTop: '#020617', skyMid: '#0f172a', skyBot: '#312e81',
    fog: 0x0f172a, sunColor: 0xe0e7ff, hemiSky: 0x818cf8, hemiGround: 0x090d16,
    stone: '#e2e8f0', stoneDark: '#1e293b', trim: '#22d3ee', crystal: '#38bdf8', water: '#a5f3fc',
  },
];

function makeSkyTexture(biome) {
  const c = document.createElement('canvas');
  c.width = 2; c.height = 256;
  const g = c.getContext('2d');
  const grad = g.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, biome.skyTop);
  grad.addColorStop(0.55, biome.skyMid);
  grad.addColorStop(1, biome.skyBot);
  g.fillStyle = grad;
  g.fillRect(0, 0, 2, 256);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function makeStoneTexture(baseHex) {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = baseHex;
  g.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 260; i++) {
    g.fillStyle = i % 2 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.07)';
    g.fillRect(Math.random() * 124, Math.random() * 124, 4 + Math.random() * 8, 4 + Math.random() * 8);
  }
  g.strokeStyle = 'rgba(0,0,0,0.12)';
  g.lineWidth = 2;
  g.strokeRect(2, 2, 124, 124);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function createRuinsWorld() {
  const scene = new THREE.Scene();
  const hemi = new THREE.HemisphereLight(0xe0f2fe, 0x475569, 1.15);
  scene.add(hemi);

  const sun = new THREE.DirectionalLight(0xfff3d6, 2.4);
  sun.position.set(55, 110, 45);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  const s = sun.shadow.camera;
  s.left = -85; s.right = 85; s.top = 85; s.bottom = -85; s.near = 1; s.far = 350;
  sun.shadow.bias = -0.0005;
  sun.shadow.normalBias = 0.05;
  scene.add(sun, sun.target);

  const rim = new THREE.DirectionalLight(0x93c5fd, 0.55);
  rim.position.set(-60, 45, -60);
  scene.add(rim);

  const islandGroup = new THREE.Group();
  scene.add(islandGroup);

  const bgGroup = new THREE.Group();
  scene.add(bgGroup);

  const parts = [];
  const waterfalls = [];
  const floaters = [];
  const crystals = [];
  let portal = null;
  let currentBiome = BIOMES[0];

  function addPart({ size, pos, color, solid = true, emissive = null, emissiveIntensity = 0.5, tex = null, parent = islandGroup }) {
    const matOpts = { color, roughness: 0.78, metalness: 0.08 };
    if (tex) {
      const t = tex.clone();
      t.needsUpdate = true;
      t.repeat.set(Math.max(1, size[0] / 8), Math.max(1, size[2] / 8));
      matOpts.map = t;
    }
    if (emissive) {
      matOpts.emissive = emissive;
      matOpts.emissiveIntensity = emissiveIntensity;
      matOpts.roughness = 0.25;
    }
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(...size), new THREE.MeshStandardMaterial(matOpts));
    mesh.position.set(...pos);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    parent.add(mesh);

    const part = {
      mesh,
      size: new THREE.Vector3(...size),
      pos: mesh.position,
      delta: new THREE.Vector3(),
      solid,
    };
    if (solid) parts.push(part);
    return part;
  }

  function addCrystalCluster(x, y, z, color, scale = 1) {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    const mat = new THREE.MeshStandardMaterial({
      color, emissive: color, emissiveIntensity: 0.65, roughness: 0.15, metalness: 0.3,
    });
    for (let i = 0; i < 3; i++) {
      const h = (2.2 + Math.random() * 2.5) * scale;
      const m = new THREE.Mesh(new THREE.OctahedronGeometry(0.75 * scale, 0), mat);
      m.scale.set(0.65, h / 1.4, 0.65);
      m.position.set((Math.random() - 0.5) * 1.1 * scale, h * 0.45, (Math.random() - 0.5) * 1.1 * scale);
      m.rotation.set((Math.random() - 0.5) * 0.4, Math.random() * Math.PI, (Math.random() - 0.5) * 0.4);
      m.castShadow = true;
      g.add(m);
    }
    islandGroup.add(g);
    crystals.push({ group: g, baseY: y, phase: Math.random() * 6 });
  }

  function addWaterfall(x, y, z, width, drop, color) {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.55 });
    const stream = new THREE.Mesh(new THREE.BoxGeometry(width, drop, 0.7), mat);
    stream.position.y = -drop / 2;
    g.add(stream);

    const drops = [];
    const dropMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.7 });
    for (let i = 0; i < 8; i++) {
      const d = new THREE.Mesh(new THREE.BoxGeometry(0.55, 1.4, 0.85), dropMat);
      d.position.set((Math.random() - 0.5) * width * 0.85, -Math.random() * drop, 0);
      g.add(d);
      drops.push({ mesh: d, speed: 14 + Math.random() * 10 });
    }
    islandGroup.add(g);
    waterfalls.push({ drops, drop });
  }

  function disposeGroup(grp) {
    grp.traverse((obj) => {
      if (obj.geometry) obj.geometry.dispose();
      if (obj.material) {
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const m of mats) {
          if (m.map) m.map.dispose();
          m.dispose();
        }
      }
    });
    while (grp.children.length) grp.remove(grp.children[0]);
  }

  function buildBackground(biome) {
    disposeGroup(bgGroup);
    floaters.length = 0;
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2 + Math.random() * 0.25;
      const r = 85 + Math.random() * 110;
      const w = 8 + Math.random() * 16;
      const h = 14 + Math.random() * 34;
      const m = new THREE.Mesh(
        new THREE.BoxGeometry(w, h, w * (0.7 + Math.random() * 0.5)),
        new THREE.MeshStandardMaterial({ color: biome.stoneDark, roughness: 0.9 }),
      );
      m.position.set(Math.cos(a) * r, -15 + (Math.random() - 0.5) * 45, Math.sin(a) * r);
      bgGroup.add(m);
      floaters.push({ mesh: m, baseY: m.position.y, speed: 0.4 + Math.random() * 0.6, phase: Math.random() * 6 });
    }
  }

  function generateIsland(islandNum) {
    // Clear previous island & dispose GPU resources
    disposeGroup(islandGroup);
    if (scene.background && scene.background.dispose) scene.background.dispose();
    parts.length = 0;
    waterfalls.length = 0;
    crystals.length = 0;
    portal = null;

    const biome = BIOMES[(islandNum - 1) % BIOMES.length];
    currentBiome = biome;
    scene.background = makeSkyTexture(biome);
    scene.fog = new THREE.Fog(biome.fog, 140, 480);
    hemi.color.setHex(biome.hemiSky);
    hemi.groundColor.setHex(biome.hemiGround);
    sun.color.setHex(biome.sunColor);

    const stoneTex = makeStoneTexture(biome.stone);
    buildBackground(biome);

    // Main central arena slab (size grows slightly or varies with island)
    const mainW = 46 + (islandNum % 2) * 6;
    const mainD = 46 + ((islandNum + 1) % 2) * 6;
    addPart({ size: [mainW, 4, mainD], pos: [0, -2, 0], color: biome.stone, tex: stoneTex });
    // Tapered under-rock for floating island look
    addPart({ size: [mainW * 0.72, 6, mainD * 0.72], pos: [0, -7, 0], color: biome.stoneDark, solid: false });
    addPart({ size: [mainW * 0.4, 7, mainD * 0.4], pos: [0, -13, 0], color: biome.stoneDark, solid: false });

    // Glowing rune edge trim so ledges are crystal clear during combat
    const trimH = 0.35;
    addPart({ size: [mainW + 0.4, trimH, 0.7], pos: [0, 0.05, mainD / 2 - 0.25], color: biome.trim, emissive: biome.trim, solid: false });
    addPart({ size: [mainW + 0.4, trimH, 0.7], pos: [0, 0.05, -mainD / 2 + 0.25], color: biome.trim, emissive: biome.trim, solid: false });
    addPart({ size: [0.7, trimH, mainD + 0.4], pos: [mainW / 2 - 0.25, 0.05, 0], color: biome.trim, emissive: biome.trim, solid: false });
    addPart({ size: [0.7, trimH, mainD + 0.4], pos: [-mainW / 2 + 0.25, 0.05, 0], color: biome.trim, emissive: biome.trim, solid: false });

    // 2-3 Satellite islands with bridges or jump gaps
    const satConfigs = [
      { x: mainW / 2 + 14, z: 0, w: 14, d: 14, y: 1.5 },
      { x: -mainW / 2 - 14, z: 0, w: 14, d: 14, y: 1.5 },
      { x: 0, z: -mainD / 2 - 15, w: 16, d: 12, y: 3 },
    ];
    satConfigs.forEach((sc, idx) => {
      if (idx === 2 && islandNum % 2 === 1) return; // vary layout between odd/even islands
      addPart({ size: [sc.w, 3, sc.d], pos: [sc.x, sc.y - 1.5, sc.z], color: biome.stone, tex: stoneTex });
      addPart({ size: [sc.w * 0.55, 5, sc.d * 0.55], pos: [sc.x, sc.y - 5.5, sc.z], color: biome.stoneDark, solid: false });
      // Bridge to satellite
      const bx = sc.x === 0 ? 0 : Math.sign(sc.x) * (mainW / 2 + 3.5);
      const bz = sc.z === 0 ? 0 : Math.sign(sc.z) * (mainD / 2 + 4.5);
      const bw = sc.x === 0 ? 5 : 7;
      const bd = sc.z === 0 ? 5 : 9;
      addPart({ size: [bw, 1.2, bd], pos: [bx, sc.y * 0.45 - 0.6, bz], color: biome.stoneDark });
      addCrystalCluster(sc.x, sc.y, sc.z, biome.crystal, 1.15);
    });

    // Corner ancient monolith pillars (some low cover, some tall)
    const corners = [
      [mainW * 0.34, mainD * 0.34],
      [-mainW * 0.34, mainD * 0.34],
      [mainW * 0.34, -mainD * 0.34],
      [-mainW * 0.34, -mainD * 0.34],
    ];
    corners.forEach(([cx, cz], i) => {
      const h = i % 2 === 0 ? 6.5 : 4.5;
      addPart({ size: [3.2, h, 3.2], pos: [cx, h / 2, cz], color: biome.stoneDark });
      addPart({ size: [3.6, 0.6, 3.6], pos: [cx, h + 0.3, cz], color: biome.trim, emissive: biome.trim, solid: false });
      if (i % 2 === 0) addCrystalCluster(cx + (cx > 0 ? 2 : -2), 0, cz, biome.crystal, 0.9);
    });

    // Floating Waterfalls cascading off the sides
    addWaterfall(mainW / 2 + 0.2, -0.3, mainD * 0.22, 4.5, 42, biome.water);
    addWaterfall(-mainW / 2 - 0.2, -0.3, -mainD * 0.2, 4.0, 42, biome.water);

    // Ascension Portal Ring (inactive until wave cleared)
    const pGroup = new THREE.Group();
    pGroup.position.set(0, 0.2, -mainD * 0.28);
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(3.4, 0.38, 12, 32),
      new THREE.MeshStandardMaterial({ color: biome.stoneDark, emissive: biome.trim, emissiveIntensity: 0.25 }),
    );
    ring.position.y = 4.2;
    const core = new THREE.Mesh(
      new THREE.CircleGeometry(3.0, 28),
      new THREE.MeshBasicMaterial({ color: biome.trim, transparent: true, opacity: 0.0, side: THREE.DoubleSide }),
    );
    core.position.y = 4.2;
    pGroup.add(ring, core);
    islandGroup.add(pGroup);
    portal = { group: pGroup, ring, core, active: false, pos: pGroup.position };

    return { biome, bounds: { halfW: mainW / 2, halfD: mainD / 2 } };
  }

  function activatePortal() {
    if (!portal) return;
    portal.active = true;
    portal.ring.material.emissiveIntensity = 1.6;
    portal.core.material.opacity = 0.65;
  }

  function update(dt, t) {
    for (const wf of waterfalls) {
      for (const d of wf.drops) {
        d.mesh.position.y -= d.speed * dt;
        if (d.mesh.position.y < -wf.drop) d.mesh.position.y = 0;
      }
    }
    for (const f of floaters) {
      f.mesh.position.y = f.baseY + Math.sin(t * f.speed + f.phase) * 2.2;
    }
    if (portal && portal.active) {
      portal.ring.rotation.z += dt * 1.4;
      const s = 1 + Math.sin(t * 4) * 0.06;
      portal.core.scale.set(s, s, 1);
    }
  }

  function addForgePart(opts) {
    return addPart(opts);
  }

  function removeForgePart(part) {
    const idx = parts.indexOf(part);
    if (idx >= 0) parts.splice(idx, 1);
    if (part.mesh) {
      if (part.mesh.parent) part.mesh.parent.remove(part.mesh);
      part.mesh.geometry?.dispose();
      if (part.mesh.material) {
        (Array.isArray(part.mesh.material) ? part.mesh.material : [part.mesh.material]).forEach((m) => {
          if (m.map) m.map.dispose();
          m.dispose();
        });
      }
    }
  }

  return {
    scene,
    sun,
    parts,
    generateIsland,
    activatePortal,
    update,
    addForgePart,
    removeForgePart,
    get portal() { return portal; },
    get biome() { return currentBiome; },
  };
}
