// Procedural 3D Stadium, Deformable Goal Net, 12 Soccer Balls, VFX & Articulated Players for Bend It Like Jackson.
import * as THREE from 'three';
import {
  GOAL_WIDTH,
  GOAL_HALF_W,
  GOAL_HEIGHT,
  GOAL_DEPTH,
  POST_RADIUS,
  BALL_RADIUS,
  PENALTY_Z,
  BALL_SPECS,
  CHARACTER_SPECS,
  GLOVE_SKINS,
} from './physics.js';

export const STADIUM_THEMES = {
  night: {
    name: 'Champions Night',
    sky: 0x05091a,
    fog: 0x0a132e,
    ambient: 0x64748b,
    ambientInt: 0.72,
    sunColor: 0xe0f2fe,
    sunInt: 1.35,
    floodColor: 0x38bdf8,
    turfA: '#15803d',
    turfB: '#166534',
    rain: false,
  },
  sunset: {
    name: 'Golden Sunset',
    sky: 0x2a1033,
    fog: 0x451a3e,
    ambient: 0xfdba74,
    ambientInt: 0.8,
    sunColor: 0xffedd5,
    sunInt: 1.45,
    floodColor: 0xf472b6,
    turfA: '#16a34a',
    turfB: '#15803d',
    rain: false,
  },
  rain: {
    name: 'Electric Rain',
    sky: 0x030712,
    fog: 0x0f172a,
    ambient: 0x94a3b8,
    ambientInt: 0.65,
    sunColor: 0xbae6fd,
    sunInt: 1.15,
    floodColor: 0x22d3ee,
    turfA: '#0f766e',
    turfB: '#115e59',
    rain: true,
  },
};

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return { c, ctx: c.getContext('2d') };
}

function toCssHex(num, fallback = '#0284c7') {
  if (typeof num === 'string') return num;
  if (Number.isFinite(num)) return '#' + (num >>> 0).toString(16).padStart(6, '0');
  return fallback;
}

export function createBallTexture(ballId) {
  const { c, ctx } = makeCanvas(512, 256);

  if (ballId === 'classic') {
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(0, 0, 512, 256);
    for (let y = 0; y < 4; y++) {
      for (let x = 0; x < 8; x++) {
        const cx = x * 64 + (y % 2 ? 32 : 0);
        const cy = y * 64 + 32;
        ctx.fillStyle = (x + y) % 3 === 0 ? '#0f172a' : (x + y) % 2 === 0 ? '#0284c7' : '#e2e8f0';
        ctx.beginPath();
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * Math.PI * 2;
          const px = cx + Math.cos(a) * 20;
          const py = cy + Math.sin(a) * 20;
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = '#94a3b8';
        ctx.lineWidth = 2;
        ctx.stroke();
      }
    }
  } else if (ballId === 'neon') {
    ctx.fillStyle = '#090d1e';
    ctx.fillRect(0, 0, 512, 256);
    for (let y = 0; y < 4; y++) {
      for (let x = 0; x < 8; x++) {
        const cx = x * 64 + (y % 2 ? 32 : 0);
        const cy = y * 64 + 32;
        ctx.strokeStyle = (x + y) % 2 === 0 ? '#38bdf8' : '#f472b6';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(cx, cy, 22, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = (x + y) % 2 === 0 ? 'rgba(56,189,248,0.28)' : 'rgba(244,114,182,0.28)';
        ctx.fill();
      }
    }
  } else if (ballId === 'meteor') {
    const grad = ctx.createLinearGradient(0, 0, 512, 256);
    grad.addColorStop(0, '#1c1917');
    grad.addColorStop(0.5, '#431407');
    grad.addColorStop(1, '#1c1917');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 256);
    ctx.strokeStyle = '#f97316';
    ctx.lineWidth = 5;
    for (let i = 0; i < 24; i++) {
      ctx.beginPath();
      let px = (i * 47) % 512;
      let py = (i * 31) % 256;
      ctx.moveTo(px, py);
      for (let s = 0; s < 4; s++) {
        px += Math.sin(i + s * 2) * 35;
        py += Math.cos(i * 2 + s) * 28;
        ctx.lineTo(px, py);
      }
      ctx.stroke();
    }
    ctx.strokeStyle = '#fde047';
    ctx.lineWidth = 2;
    ctx.strokeRect(0, 118, 512, 20);
  } else if (ballId === 'prism') {
    const grad = ctx.createLinearGradient(0, 0, 512, 256);
    grad.addColorStop(0, '#312e81');
    grad.addColorStop(0.35, '#7e22ce');
    grad.addColorStop(0.7, '#06b6d4');
    grad.addColorStop(1, '#ec4899');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 256);
    ctx.strokeStyle = 'rgba(255,255,255,0.65)';
    ctx.lineWidth = 2.5;
    for (let x = 0; x < 512; x += 32) {
      for (let y = 0; y < 256; y += 32) {
        ctx.strokeRect(x + 2, y + 2, 28, 28);
      }
    }
  } else if (ballId === 'plasma') {
    const grad = ctx.createLinearGradient(0, 0, 512, 256);
    grad.addColorStop(0, '#020617');
    grad.addColorStop(0.5, '#0c4a6e');
    grad.addColorStop(1, '#020617');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 256);
    ctx.strokeStyle = '#22d3ee';
    ctx.lineWidth = 4;
    for (let i = 0; i < 14; i++) {
      ctx.beginPath();
      ctx.arc((i * 43) % 512, (i * 59) % 256, 22, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(244, 114, 182, 0.55)';
    ctx.fillRect(0, 120, 512, 16);
  } else if (ballId === 'pumpkin') {
    const grad = ctx.createLinearGradient(0, 0, 0, 256);
    grad.addColorStop(0, '#c2410c');
    grad.addColorStop(0.25, '#f97316');
    grad.addColorStop(0.7, '#ea580c');
    grad.addColorStop(1, '#9a3412');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 256);

    // 8 dark-burnt-orange vertical rib seams
    ctx.fillStyle = 'rgba(124, 45, 18, 0.65)';
    for (let i = 0; i < 8; i++) {
      ctx.fillRect(i * 64 + 28, 0, 8, 256);
    }

    // Jack-o'-lantern face centered at x = 128 (u = 0.25 -> +Z camera facing)
    ctx.fillStyle = '#fef08a';
    // Left & right triangle eyes
    ctx.beginPath();
    ctx.moveTo(96, 108);
    ctx.lineTo(116, 108);
    ctx.lineTo(106, 86);
    ctx.closePath();
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(140, 108);
    ctx.lineTo(160, 108);
    ctx.lineTo(150, 86);
    ctx.closePath();
    ctx.fill();

    // Nose
    ctx.beginPath();
    ctx.moveTo(122, 126);
    ctx.lineTo(134, 126);
    ctx.lineTo(128, 114);
    ctx.closePath();
    ctx.fill();

    // Jagged grin
    ctx.beginPath();
    ctx.moveTo(92, 146);
    ctx.lineTo(106, 160);
    ctx.lineTo(118, 148);
    ctx.lineTo(128, 162);
    ctx.lineTo(138, 148);
    ctx.lineTo(150, 160);
    ctx.lineTo(164, 146);
    ctx.lineTo(154, 174);
    ctx.lineTo(102, 174);
    ctx.closePath();
    ctx.fill();
  } else if (ballId === 'balloon') {
    const grad = ctx.createLinearGradient(0, 0, 0, 256);
    grad.addColorStop(0, '#fb7185');
    grad.addColorStop(0.5, '#e11d48');
    grad.addColorStop(1, '#9f1239');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 256);

    ctx.fillStyle = 'rgba(255, 228, 230, 0.55)';
    ctx.beginPath();
    ctx.arc(105, 84, 24, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.35)';
    ctx.beginPath();
    ctx.arc(360, 100, 18, 0, Math.PI * 2);
    ctx.fill();
  } else if (ballId === 'bowling') {
    const grad = ctx.createLinearGradient(0, 0, 512, 256);
    grad.addColorStop(0, '#09051a');
    grad.addColorStop(0.5, '#1e1b4b');
    grad.addColorStop(1, '#312e81');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 256);

    // Swirling lavender & cyan streaks
    ctx.strokeStyle = 'rgba(129, 140, 248, 0.45)';
    ctx.lineWidth = 8;
    for (let i = -1; i < 6; i++) {
      ctx.beginPath();
      ctx.moveTo(i * 96, 0);
      ctx.lineTo(i * 96 + 140, 256);
      ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.35)';
    ctx.lineWidth = 4;
    for (let i = 0; i < 5; i++) {
      ctx.beginPath();
      ctx.moveTo(i * 110 + 30, 0);
      ctx.lineTo(i * 110 + 180, 256);
      ctx.stroke();
    }

    // 3 finger/thumb grip spots near u=0.25 (+Z)
    [
      { x: 118, y: 80, r: 9 },
      { x: 138, y: 80, r: 9 },
      { x: 128, y: 102, r: 11 },
    ].forEach(({ x, y, r }) => {
      ctx.fillStyle = '#020617';
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#a5b4fc';
      ctx.lineWidth = 2.5;
      ctx.stroke();
    });
  } else if (ballId === 'beachball') {
    const colors = ['#ef4444', '#f8fafc', '#facc15', '#f8fafc', '#0284c7', '#f8fafc'];
    const goreW = 512 / 6;
    for (let i = 0; i < 6; i++) {
      ctx.fillStyle = colors[i];
      ctx.fillRect(i * goreW, 0, goreW + 1, 256);
      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(i * goreW, 0);
      ctx.lineTo(i * goreW, 256);
      ctx.stroke();
    }
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, 512, 26);
    ctx.fillRect(0, 230, 512, 26);
  } else if (ballId === 'disco') {
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(0, 0, 512, 256);
    const tilePalette = ['#f8fafc', '#cbd5e1', '#94a3b8', '#e879f9', '#38bdf8', '#e2e8f0'];
    for (let y = 0; y < 256; y += 16) {
      for (let x = 0; x < 512; x += 16) {
        const idx = ((x / 16) * 7 + (y / 16) * 5) % tilePalette.length;
        ctx.fillStyle = tilePalette[idx];
        ctx.fillRect(x + 1.5, y + 1.5, 13, 13);
      }
    }
  } else if (ballId === 'watermelon') {
    const grad = ctx.createLinearGradient(0, 0, 0, 256);
    grad.addColorStop(0, '#16a34a');
    grad.addColorStop(0.5, '#22c55e');
    grad.addColorStop(1, '#15803d');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 256);

    // 10 jagged dark-green pole-to-pole sine-wave stripes
    ctx.strokeStyle = '#052e16';
    for (let i = 0; i < 10; i++) {
      const baseX = i * 51.2 + 25;
      ctx.lineWidth = 12;
      ctx.beginPath();
      for (let y = 0; y <= 256; y += 16) {
        const wx = baseX + Math.sin((y / 256) * Math.PI * 6 + i) * 7;
        if (y === 0) ctx.moveTo(wx, y);
        else ctx.lineTo(wx, y);
      }
      ctx.stroke();
    }
    ctx.fillStyle = '#a3e635';
    ctx.fillRect(0, 0, 512, 14);
  } else {
    // gold
    const grad = ctx.createLinearGradient(0, 0, 512, 256);
    grad.addColorStop(0, '#fef08a');
    grad.addColorStop(0.45, '#eab308');
    grad.addColorStop(0.75, '#ca8a04');
    grad.addColorStop(1, '#fef9c3');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 256);
    ctx.fillStyle = '#ffffff';
    for (let y = 0; y < 4; y++) {
      for (let x = 0; x < 8; x++) {
        if ((x + y) % 2 === 0) {
          ctx.beginPath();
          ctx.arc(x * 64 + 32, y * 64 + 32, 16, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

export function createBallMesh(ballId = 'classic') {
  const spec = Object.hasOwn(BALL_SPECS, ballId) ? BALL_SPECS[ballId] : BALL_SPECS.classic;
  const r = spec.radius ?? BALL_RADIUS;
  const group = new THREE.Group();
  group.userData.ballId = spec.id;
  group.userData.radius = r;

  function addChild(mesh, shadow = true) {
    mesh.castShadow = shadow;
    mesh.receiveShadow = shadow;
    group.add(mesh);
    return mesh;
  }

  const tex = createBallTexture(spec.id);
  let coreGeo;
  let coreMat;
  let coreMesh;

  if (spec.id === 'pumpkin') {
    coreGeo = new THREE.SphereGeometry(r, 32, 22);
    const pos = coreGeo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const vx = pos.getX(i);
      const vy = pos.getY(i);
      const vz = pos.getZ(i);
      const phi = Math.atan2(vz, vx);
      const sinTheta = Math.hypot(vx, vz) / r;
      const rib = 1 + 0.085 * Math.cos(8 * phi) * sinTheta;
      pos.setXYZ(i, vx * rib, vy * 0.84, vz * rib);
    }
    coreGeo.computeVertexNormals();
    coreMat = new THREE.MeshStandardMaterial({
      map: tex,
      roughness: 0.58,
      metalness: 0.05,
      emissive: 0x9a3412,
      emissiveIntensity: 0.15,
    });
    coreMesh = addChild(new THREE.Mesh(coreGeo, coreMat));

    // Crooked green stem + leaf
    const stemMat = new THREE.MeshStandardMaterial({ color: 0x16a34a, roughness: 0.65 });
    const stem = addChild(
      new THREE.Mesh(new THREE.CylinderGeometry(r * 0.09, r * 0.16, r * 0.36, 8), stemMat)
    );
    stem.position.set(0.02, r * 0.84, -0.02);
    stem.rotation.set(-0.2, 0, -0.3);

    const leaf = addChild(
      new THREE.Mesh(
        new THREE.BoxGeometry(r * 0.28, r * 0.04, r * 0.16),
        new THREE.MeshStandardMaterial({ color: 0x22c55e, roughness: 0.55 })
      )
    );
    leaf.position.set(r * 0.14, r * 0.78, 0.04);
    leaf.rotation.set(0.2, 0.4, -0.4);

    // 3D glowing jack-o'-lantern face on +Z
    const glowMat = new THREE.MeshStandardMaterial({
      color: 0xfef08a,
      emissive: 0xfacc15,
      emissiveIntensity: 1.5,
      roughness: 0.3,
    });
    const eyeGeo = new THREE.ConeGeometry(r * 0.12, r * 0.16, 3);
    for (const sx of [-1, 1]) {
      const eye = addChild(new THREE.Mesh(eyeGeo, glowMat), false);
      eye.scale.set(1, 1, 0.3);
      eye.position.set(sx * r * 0.34, r * 0.18, r * 0.9);
    }
    const nose = addChild(new THREE.Mesh(eyeGeo, glowMat), false);
    nose.scale.set(0.7, 0.7, 0.3);
    nose.position.set(0, 0.02 * r, r * 0.97);

    const toothGeo = new THREE.BoxGeometry(r * 0.14, r * 0.08, r * 0.05);
    [
      { x: -r * 0.26, y: -r * 0.2 },
      { x: 0, y: -r * 0.26 },
      { x: r * 0.26, y: -r * 0.2 },
    ].forEach((t) => {
      const seg = addChild(new THREE.Mesh(toothGeo, glowMat), false);
      seg.position.set(t.x, t.y, r * 0.9);
    });
  } else if (spec.id === 'balloon') {
    coreGeo = new THREE.SphereGeometry(r, 28, 22);
    coreMat = new THREE.MeshStandardMaterial({
      map: tex,
      roughness: 0.12,
      metalness: 0.04,
      emissive: 0x881337,
      emissiveIntensity: 0.16,
    });
    coreMesh = addChild(new THREE.Mesh(coreGeo, coreMat));
    coreMesh.scale.set(0.88, 1.03, 0.88);
    coreMesh.position.set(0, 0.015, 0);

    const knot = addChild(
      new THREE.Mesh(new THREE.ConeGeometry(r * 0.16, r * 0.18, 12), coreMat)
    );
    knot.position.set(0, -r * 0.89, 0);

    const neck = addChild(
      new THREE.Mesh(
        new THREE.TorusGeometry(r * 0.075, r * 0.024, 8, 16),
        new THREE.MeshStandardMaterial({ color: 0xfecdd3, roughness: 0.35 })
      )
    );
    neck.rotation.x = Math.PI / 2;
    neck.position.set(0, -r * 0.92, 0);

    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, -r * 0.96, 0),
      new THREE.Vector3(r * 0.32, -r * 0.93, r * 0.45),
      new THREE.Vector3(-r * 0.22, -r * 0.86, r * 0.95),
      new THREE.Vector3(r * 0.28, -r * 0.78, r * 1.45),
      new THREE.Vector3(-r * 0.12, -r * 0.7, r * 1.9),
    ]);
    const stringMesh = addChild(
      new THREE.Mesh(
        new THREE.TubeGeometry(curve, 20, r * 0.024, 6, false),
        new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.6 })
      ),
      false
    );
    stringMesh.userData.isString = true;
  } else if (spec.id === 'bowling') {
    coreGeo = new THREE.SphereGeometry(r, 32, 24);
    coreMat = new THREE.MeshStandardMaterial({
      map: tex,
      roughness: 0.08,
      metalness: 0.35,
      emissive: 0x1e1b4b,
      emissiveIntensity: 0.25,
    });
    coreMesh = addChild(new THREE.Mesh(coreGeo, coreMat));

    const swirlRing = addChild(
      new THREE.Mesh(
        new THREE.TorusGeometry(r * 1.005, r * 0.02, 8, 36),
        new THREE.MeshStandardMaterial({
          color: 0x818cf8,
          emissive: 0x6366f1,
          emissiveIntensity: 0.7,
          roughness: 0.2,
        })
      ),
      false
    );
    swirlRing.rotation.set(0.45, 0.2, 0.6);

    const holeMat = new THREE.MeshStandardMaterial({ color: 0x020617, roughness: 0.8 });
    const rimMat = new THREE.MeshStandardMaterial({
      color: 0xa5b4fc,
      metalness: 0.6,
      roughness: 0.25,
    });
    const up = new THREE.Vector3(0, 1, 0);
    [
      { dir: new THREE.Vector3(-0.18, 0.46, 0.87), hr: r * 0.105 },
      { dir: new THREE.Vector3(0.18, 0.46, 0.87), hr: r * 0.105 },
      { dir: new THREE.Vector3(0.0, 0.22, 0.975), hr: r * 0.135 },
    ].forEach(({ dir, hr }) => {
      dir.normalize();
      const q = new THREE.Quaternion().setFromUnitVectors(up, dir);
      const disc = addChild(
        new THREE.Mesh(new THREE.CylinderGeometry(hr, hr, 0.018, 14), holeMat),
        false
      );
      disc.quaternion.copy(q);
      disc.position.copy(dir).multiplyScalar(r * 0.985);

      const rim = addChild(
        new THREE.Mesh(new THREE.TorusGeometry(hr, r * 0.018, 6, 16), rimMat),
        false
      );
      rim.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), dir);
      rim.position.copy(dir).multiplyScalar(r * 0.992);
    });
  } else if (spec.id === 'beachball') {
    coreGeo = new THREE.SphereGeometry(r, 36, 24);
    coreMat = new THREE.MeshStandardMaterial({
      map: tex,
      roughness: 0.22,
      metalness: 0.04,
    });
    coreMesh = addChild(new THREE.Mesh(coreGeo, coreMat));

    const capMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.25 });
    const capGeo = new THREE.CylinderGeometry(r * 0.24, r * 0.3, r * 0.036, 18);
    const topCap = addChild(new THREE.Mesh(capGeo, capMat));
    topCap.position.set(0, r * 0.97, 0);
    const botCap = addChild(new THREE.Mesh(capGeo, capMat));
    botCap.rotation.x = Math.PI;
    botCap.position.set(0, -r * 0.97, 0);

    const valve = addChild(
      new THREE.Mesh(new THREE.CylinderGeometry(r * 0.07, r * 0.07, 0.025, 12), capMat),
      false
    );
    valve.rotation.set(Math.PI / 3, 0, -Math.PI / 6);
    valve.position.set(r * 0.42, r * 0.45, r * 0.78);
  } else if (spec.id === 'disco') {
    coreGeo = new THREE.IcosahedronGeometry(r, 1);
    coreMat = new THREE.MeshStandardMaterial({
      map: tex,
      color: 0xe2e8f0,
      flatShading: true,
      metalness: 0.92,
      roughness: 0.08,
      emissive: 0x4c1d95,
      emissiveIntensity: 0.28,
    });
    coreMesh = addChild(new THREE.Mesh(coreGeo, coreMat));

    const tileGeo = new THREE.BoxGeometry(r * 0.24, r * 0.24, 0.012);
    const tileMats = [0xffffff, 0xf0abfc, 0x38bdf8].map(
      (col) =>
        new THREE.MeshStandardMaterial({
          color: col,
          emissive: col,
          emissiveIntensity: 0.95,
          metalness: 0.95,
          roughness: 0.05,
        })
    );
    const nTiles = 16;
    const goldenAngle = Math.PI * (3 - Math.sqrt(5));
    const dir = new THREE.Vector3();
    for (let i = 0; i < nTiles; i++) {
      const y = 1 - (i / (nTiles - 1)) * 2;
      const rad = Math.sqrt(Math.max(0, 1 - y * y));
      const theta = goldenAngle * i;
      dir.set(Math.cos(theta) * rad, y, Math.sin(theta) * rad).normalize();
      const tile = addChild(new THREE.Mesh(tileGeo, tileMats[i % tileMats.length]), false);
      tile.position.copy(dir).multiplyScalar(r * 0.97);
      tile.lookAt(dir.clone().multiplyScalar(r * 2));
    }

    const eyelet = addChild(
      new THREE.Mesh(
        new THREE.TorusGeometry(r * 0.14, r * 0.025, 6, 16),
        new THREE.MeshStandardMaterial({ color: 0xf8fafc, metalness: 0.9, roughness: 0.15 })
      ),
      false
    );
    eyelet.position.set(0, r * 1.02, 0);
  } else if (spec.id === 'watermelon') {
    coreGeo = new THREE.SphereGeometry(r, 32, 24);
    coreMat = new THREE.MeshStandardMaterial({
      map: tex,
      roughness: 0.42,
      metalness: 0.02,
    });
    coreMesh = addChild(new THREE.Mesh(coreGeo, coreMat));
    coreMesh.scale.set(1.18, 0.92, 0.95);

    const stem = addChild(
      new THREE.Mesh(
        new THREE.CylinderGeometry(r * 0.05, r * 0.08, r * 0.14, 8),
        new THREE.MeshStandardMaterial({ color: 0x65a30d, roughness: 0.7 })
      )
    );
    stem.rotation.z = Math.PI / 2;
    stem.position.set(-r * 1.16, 0, 0);
  } else if (spec.id === 'prism') {
    coreGeo = new THREE.IcosahedronGeometry(r, 1);
    coreMat = new THREE.MeshStandardMaterial({
      map: tex,
      flatShading: true,
      metalness: 0.55,
      roughness: 0.18,
      emissive: 0xa855f7,
      emissiveIntensity: 0.38,
    });
    coreMesh = addChild(new THREE.Mesh(coreGeo, coreMat));

    const wire = addChild(
      new THREE.Mesh(
        new THREE.IcosahedronGeometry(r * 1.025, 1),
        new THREE.MeshBasicMaterial({
          color: 0x22d3ee,
          wireframe: true,
          transparent: true,
          opacity: 0.65,
        })
      ),
      false
    );
    wire.userData.isAccent = true;
  } else if (spec.id === 'neon') {
    coreGeo = new THREE.SphereGeometry(r, 32, 24);
    coreMat = new THREE.MeshStandardMaterial({
      map: tex,
      roughness: 0.28,
      metalness: 0.16,
      emissive: 0x22d3ee,
      emissiveIntensity: 0.45,
    });
    coreMesh = addChild(new THREE.Mesh(coreGeo, coreMat));

    const rim = addChild(
      new THREE.Mesh(
        new THREE.TorusGeometry(r * 0.992, r * 0.022, 8, 32),
        new THREE.MeshStandardMaterial({
          color: 0xf472b6,
          emissive: 0xf472b6,
          emissiveIntensity: 0.8,
          roughness: 0.2,
        })
      ),
      false
    );
    rim.rotation.set(0.55, 0.35, 0);
  } else if (spec.id === 'meteor') {
    coreGeo = new THREE.SphereGeometry(r, 32, 24);
    coreMat = new THREE.MeshStandardMaterial({
      map: tex,
      roughness: 0.48,
      metalness: 0.14,
      emissive: 0xea580c,
      emissiveIntensity: 0.55,
    });
    coreMesh = addChild(new THREE.Mesh(coreGeo, coreMat));

    const belt = addChild(
      new THREE.Mesh(
        new THREE.TorusGeometry(r * 0.985, r * 0.024, 8, 28),
        new THREE.MeshStandardMaterial({
          color: 0xfde047,
          emissive: 0xf97316,
          emissiveIntensity: 0.9,
          roughness: 0.35,
        })
      ),
      false
    );
    belt.rotation.set(0.7, 0.2, 0.4);

    const spikeGeo = new THREE.OctahedronGeometry(r * 0.11, 0);
    const spikeMat = new THREE.MeshStandardMaterial({
      color: 0xf97316,
      emissive: 0xea580c,
      emissiveIntensity: 0.65,
      roughness: 0.5,
    });
    for (let i = 0; i < 4; i++) {
      const ang = (i / 4) * Math.PI * 2 + 0.4;
      const spike = addChild(new THREE.Mesh(spikeGeo, spikeMat), false);
      spike.position.set(Math.cos(ang) * r * 0.9, Math.sin(ang * 2) * r * 0.14, Math.sin(ang) * r * 0.9);
    }
  } else if (spec.id === 'gold') {
    coreGeo = new THREE.SphereGeometry(r, 32, 24);
    coreMat = new THREE.MeshStandardMaterial({
      map: tex,
      metalness: 0.78,
      roughness: 0.18,
      emissive: 0x854d0e,
      emissiveIntensity: 0.28,
    });
    coreMesh = addChild(new THREE.Mesh(coreGeo, coreMat));

    const ring = addChild(
      new THREE.Mesh(
        new THREE.TorusGeometry(r * 0.992, r * 0.022, 8, 32),
        new THREE.MeshStandardMaterial({ color: 0xfef08a, metalness: 0.9, roughness: 0.12 })
      ),
      false
    );
    ring.rotation.y = Math.PI / 4;
  } else if (spec.id === 'plasma') {
    coreGeo = new THREE.SphereGeometry(r, 32, 24);
    coreMat = new THREE.MeshStandardMaterial({
      map: tex,
      emissive: 0x06b6d4,
      emissiveIntensity: 0.52,
      roughness: 0.24,
      metalness: 0.22,
    });
    coreMesh = addChild(new THREE.Mesh(coreGeo, coreMat));

    [
      { color: 0x22d3ee, rz: 0.45 },
      { color: 0xf472b6, rz: -0.45 },
    ].forEach((cfg) => {
      const ring = addChild(
        new THREE.Mesh(
          new THREE.TorusGeometry(r * 1.04, r * 0.02, 8, 32),
          new THREE.MeshStandardMaterial({
            color: cfg.color,
            emissive: cfg.color,
            emissiveIntensity: 0.9,
            roughness: 0.2,
          })
        ),
        false
      );
      ring.rotation.set(1.12, 0, cfg.rz);
    });
  } else {
    // classic
    coreGeo = new THREE.SphereGeometry(r, 32, 24);
    coreMat = new THREE.MeshStandardMaterial({
      map: tex,
      roughness: 0.36,
      metalness: 0.12,
    });
    coreMesh = addChild(new THREE.Mesh(coreGeo, coreMat));

    const seam = addChild(
      new THREE.Mesh(
        new THREE.TorusGeometry(r * 1.002, r * 0.018, 6, 32),
        new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.35 })
      ),
      false
    );
    seam.rotation.x = Math.PI / 2;
  }

  group.userData.primaryMesh = coreMesh;
  group.userData.primaryMaterial = coreMat;
  Object.defineProperty(group, 'material', {
    get: () => coreMat,
    enumerable: false,
    configurable: true,
  });

  return group;
}

function createPitchTexture(turfA, turfB) {
  const { c, ctx } = makeCanvas(1024, 1024);

  const stripes = 14;
  const sh = c.height / stripes;
  for (let i = 0; i < stripes; i++) {
    ctx.fillStyle = i % 2 === 0 ? turfA : turfB;
    ctx.fillRect(0, i * sh, c.width, sh + 1);
  }

  ctx.fillStyle = 'rgba(255,255,255,0.03)';
  for (let i = 0; i < 4000; i++) {
    ctx.fillRect(Math.random() * 1024, Math.random() * 1024, 2, 2);
  }

  const toX = (m) => ((m + 26) / 52) * 1024;
  const toY = (m) => ((m + 4) / 36) * 1024;

  ctx.strokeStyle = 'rgba(255,255,255,0.92)';
  ctx.lineWidth = 5;

  // Goal line (z = 0)
  ctx.beginPath();
  ctx.moveTo(toX(-24), toY(0));
  ctx.lineTo(toX(24), toY(0));
  ctx.stroke();

  // 6-yard box
  ctx.strokeRect(toX(-9.16), toY(0), toX(9.16) - toX(-9.16), toY(5.5) - toY(0));

  // 18-yard box
  ctx.strokeRect(toX(-20.16), toY(0), toX(20.16) - toX(-20.16), toY(16.5) - toY(0));

  // Penalty spot
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(toX(0), toY(PENALTY_Z), 6, 0, Math.PI * 2);
  ctx.fill();

  // Penalty arc ("D")
  const arcR = (9.15 / 52) * 1024;
  ctx.beginPath();
  ctx.arc(toX(0), toY(PENALTY_Z), arcR, 0.21 * Math.PI, 0.79 * Math.PI);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

function createLedBoardTexture() {
  const { c, ctx } = makeCanvas(1024, 128);
  ctx.fillStyle = '#050816';
  ctx.fillRect(0, 0, 1024, 128);

  const grad = ctx.createLinearGradient(0, 0, 1024, 0);
  grad.addColorStop(0, '#38bdf8');
  grad.addColorStop(0.35, '#f472b6');
  grad.addColorStop(0.7, '#facc15');
  grad.addColorStop(1, '#38bdf8');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 1024, 10);
  ctx.fillRect(0, 118, 1024, 10);

  ctx.font = 'bold 48px Outfit, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffffff';
  ctx.fillText('⚽ BEND IT LIKE JACKSON  •  DASHBLOX ARENA  •  TOP BINS', 512, 66);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  return tex;
}

function createNetPanel(width, height, segW, segH) {
  const geo = new THREE.PlaneGeometry(width, height, segW, segH);
  const posAttr = geo.attributes.position;
  const rest = new Float32Array(posAttr.array.length);
  rest.set(posAttr.array);
  const vel = new Float32Array(posAttr.array.length);

  // Pin perimeter vertices so net stays locked to posts and crossbar
  const pinned = new Uint8Array(posAttr.count);
  const cols = segW + 1;
  for (let iy = 0; iy <= segH; iy++) {
    for (let ix = 0; ix <= segW; ix++) {
      if (ix === 0 || ix === segW || iy === 0 || iy === segH) {
        pinned[iy * cols + ix] = 1;
      }
    }
  }

  const { c, ctx } = makeCanvas(64, 64);
  ctx.clearRect(0, 0, 64, 64);
  ctx.strokeStyle = 'rgba(255,255,255,0.82)';
  ctx.lineWidth = 4;
  ctx.strokeRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(Math.round(width * 5), Math.round(height * 5));

  const mat = new THREE.MeshStandardMaterial({
    map: tex,
    transparent: true,
    opacity: 0.72,
    side: THREE.DoubleSide,
    roughness: 0.6,
    depthWrite: false,
  });

  const mesh = new THREE.Mesh(geo, mat);
  return { mesh, geo, rest, vel, pinned };
}

function createDuckMascot() {
  const group = new THREE.Group();
  const yellowMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.45 });
  const orangeMat = new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.5 });
  const eyeMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.3 });
  const capeMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.45 });

  const body = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.48, 0.54), yellowMat);
  body.position.set(0, 0.48, 0);
  body.castShadow = true;
  group.add(body);

  const head = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.34, 0.36), yellowMat);
  head.position.set(0, 0.88, 0.14);
  head.castShadow = true;
  group.add(head);

  const bill = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.1, 0.2), orangeMat);
  bill.position.set(0, 0.83, 0.38);
  group.add(bill);

  for (const sx of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.07, 0.04), eyeMat);
    eye.position.set(sx * 0.11, 0.92, 0.33);
    group.add(eye);
  }

  const cape = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.44, 0.08), capeMat);
  cape.position.set(0, 0.56, -0.3);
  cape.rotation.x = 0.28;
  group.add(cape);

  const leftWing = new THREE.Group();
  leftWing.position.set(-0.27, 0.58, 0);
  const lwMesh = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.28, 0.24), yellowMat);
  lwMesh.position.set(-0.04, -0.06, 0);
  leftWing.add(lwMesh);
  group.add(leftWing);

  const rightWing = new THREE.Group();
  rightWing.position.set(0.27, 0.58, 0);
  const rwMesh = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.28, 0.24), yellowMat);
  rwMesh.position.set(0.04, -0.06, 0);
  rightWing.add(rwMesh);
  group.add(rightWing);

  const leftFoot = new THREE.Group();
  leftFoot.position.set(-0.14, 0.24, 0.02);
  const lfMesh = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.1, 0.26), orangeMat);
  lfMesh.position.set(0, -0.18, 0.06);
  leftFoot.add(lfMesh);
  group.add(leftFoot);

  const rightFoot = new THREE.Group();
  rightFoot.position.set(0.14, 0.24, 0.02);
  const rfMesh = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.1, 0.26), orangeMat);
  rfMesh.position.set(0, -0.18, 0.06);
  rightFoot.add(rfMesh);
  group.add(rightFoot);

  group.visible = false;
  return { group, leftWing, rightWing, leftFoot, rightFoot };
}

export function buildStadium(scene, themeKey = 'night') {
  const resolvedThemeKey = Object.hasOwn(STADIUM_THEMES, themeKey) ? themeKey : 'night';
  const theme = STADIUM_THEMES[resolvedThemeKey];
  const group = new THREE.Group();
  scene.add(group);

  scene.background = new THREE.Color(theme.sky);
  scene.fog = new THREE.FogExp2(theme.fog, 0.014);

  // Lights
  const hemi = new THREE.HemisphereLight(theme.sunColor, 0x0f172a, theme.ambientInt);
  group.add(hemi);

  const dirLight = new THREE.DirectionalLight(theme.sunColor, theme.sunInt);
  dirLight.position.set(12, 22, 16);
  dirLight.castShadow = true;
  dirLight.shadow.mapSize.set(2048, 2048);
  dirLight.shadow.camera.near = 2;
  dirLight.shadow.camera.far = 60;
  dirLight.shadow.camera.left = -18;
  dirLight.shadow.camera.right = 18;
  dirLight.shadow.camera.top = 18;
  dirLight.shadow.camera.bottom = -12;
  dirLight.shadow.bias = -0.0005;
  group.add(dirLight);

  const baseRimColor = new THREE.Color(theme.floodColor);
  const rimLight = new THREE.PointLight(theme.floodColor, 2.2, 45);
  rimLight.position.set(-14, 12, -8);
  group.add(rimLight);

  // Pitch
  const pitchTex = createPitchTexture(theme.turfA, theme.turfB);
  const pitchMat = new THREE.MeshStandardMaterial({
    map: pitchTex,
    roughness: theme.rain ? 0.25 : 0.78,
    metalness: theme.rain ? 0.18 : 0.02,
  });
  const pitch = new THREE.Mesh(new THREE.PlaneGeometry(52, 36), pitchMat);
  pitch.rotation.x = -Math.PI / 2;
  pitch.position.set(0, 0, 14);
  pitch.receiveShadow = true;
  group.add(pitch);

  // Surrounding stadium apron
  const apron = new THREE.Mesh(
    new THREE.PlaneGeometry(110, 90),
    new THREE.MeshStandardMaterial({ color: 0x0b1222, roughness: 0.9 })
  );
  apron.rotation.x = -Math.PI / 2;
  apron.position.set(0, -0.03, 10);
  apron.receiveShadow = true;
  group.add(apron);

  // LED Ad Boards
  const ledTex = createLedBoardTexture();
  const ledMat = new THREE.MeshBasicMaterial({ map: ledTex });
  const backBoard = new THREE.Mesh(new THREE.BoxGeometry(36, 1.15, 0.3), ledMat);
  backBoard.position.set(0, 0.58, -5.2);
  group.add(backBoard);

  // Goal Frame
  const postMat = new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    roughness: 0.22,
    metalness: 0.45,
  });

  const postGeo = new THREE.CylinderGeometry(POST_RADIUS, POST_RADIUS, GOAL_HEIGHT, 16);
  const leftPost = new THREE.Mesh(postGeo, postMat);
  leftPost.position.set(-GOAL_HALF_W, GOAL_HEIGHT / 2, 0);
  leftPost.castShadow = true;
  group.add(leftPost);

  const rightPost = new THREE.Mesh(postGeo, postMat);
  rightPost.position.set(GOAL_HALF_W, GOAL_HEIGHT / 2, 0);
  rightPost.castShadow = true;
  group.add(rightPost);

  const crossbar = new THREE.Mesh(
    new THREE.CylinderGeometry(POST_RADIUS, POST_RADIUS, GOAL_WIDTH + POST_RADIUS * 2, 16),
    postMat
  );
  crossbar.rotation.z = Math.PI / 2;
  crossbar.position.set(0, GOAL_HEIGHT, 0);
  crossbar.castShadow = true;
  group.add(crossbar);

  for (const sx of [-GOAL_HALF_W, GOAL_HALF_W]) {
    const topBar = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, GOAL_DEPTH, 10), postMat);
    topBar.rotation.x = Math.PI / 2;
    topBar.position.set(sx, GOAL_HEIGHT, -GOAL_DEPTH / 2);
    group.add(topBar);

    const backVert = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, GOAL_HEIGHT, 10), postMat);
    backVert.position.set(sx, GOAL_HEIGHT / 2, -GOAL_DEPTH);
    group.add(backVert);

    const baseBar = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, GOAL_DEPTH, 10), postMat);
    baseBar.rotation.x = Math.PI / 2;
    baseBar.position.set(sx, 0.04, -GOAL_DEPTH / 2);
    group.add(baseBar);
  }
  const backGroundBar = new THREE.Mesh(
    new THREE.CylinderGeometry(0.045, 0.045, GOAL_WIDTH, 10),
    postMat
  );
  backGroundBar.rotation.z = Math.PI / 2;
  backGroundBar.position.set(0, 0.04, -GOAL_DEPTH);
  group.add(backGroundBar);

  // Deformable Net Panels
  const backNet = createNetPanel(GOAL_WIDTH, GOAL_HEIGHT, 24, 12);
  backNet.mesh.position.set(0, GOAL_HEIGHT / 2, -GOAL_DEPTH);
  group.add(backNet.mesh);

  const topNet = createNetPanel(GOAL_WIDTH, GOAL_DEPTH, 24, 8);
  topNet.mesh.rotation.x = Math.PI / 2;
  topNet.mesh.position.set(0, GOAL_HEIGHT, -GOAL_DEPTH / 2);
  group.add(topNet.mesh);

  const leftNet = createNetPanel(GOAL_DEPTH, GOAL_HEIGHT, 8, 12);
  leftNet.mesh.rotation.y = Math.PI / 2;
  leftNet.mesh.position.set(-GOAL_HALF_W, GOAL_HEIGHT / 2, -GOAL_DEPTH / 2);
  group.add(leftNet.mesh);

  const rightNet = createNetPanel(GOAL_DEPTH, GOAL_HEIGHT, 8, 12);
  rightNet.mesh.rotation.y = -Math.PI / 2;
  rightNet.mesh.position.set(GOAL_HALF_W, GOAL_HEIGHT / 2, -GOAL_DEPTH / 2);
  group.add(rightNet.mesh);

  const netPanels = [
    { panel: backNet, axis: 'z', dir: -1 },
    { panel: topNet, axis: 'y', dir: 1 },
    { panel: leftNet, axis: 'x', dir: -1 },
    { panel: rightNet, axis: 'x', dir: 1 },
  ];

  // Tiered Stadium Stands
  const standMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.85 });
  for (let tier = 0; tier < 4; tier++) {
    const stand = new THREE.Mesh(new THREE.BoxGeometry(56, 1.4, 2.8), standMat);
    stand.position.set(0, 0.8 + tier * 1.45, -8.5 - tier * 2.4);
    group.add(stand);
  }

  // Jumbotron
  const { c: jumboCanvas, ctx: jCtx } = makeCanvas(512, 128);
  const jumboTex = new THREE.CanvasTexture(jumboCanvas);
  jumboTex.colorSpace = THREE.SRGBColorSpace;

  function drawJumbotron(title = '🐐 BEND IT LIKE JACKSON', sub = 'WORLD FINALS • TOP BINS', color = '#fde047') {
    jCtx.fillStyle = '#050816';
    jCtx.fillRect(0, 0, 512, 128);
    jCtx.strokeStyle = '#38bdf8';
    jCtx.lineWidth = 6;
    jCtx.strokeRect(4, 4, 504, 120);
    jCtx.font = 'bold 34px Outfit, sans-serif';
    jCtx.textAlign = 'center';
    jCtx.fillStyle = color;
    jCtx.fillText(title, 256, 52);
    jCtx.font = 'bold 22px JetBrains Mono, monospace';
    jCtx.fillStyle = '#38bdf8';
    jCtx.fillText(sub, 256, 94);
    jumboTex.needsUpdate = true;
  }
  drawJumbotron();

  const jumbo = new THREE.Mesh(
    new THREE.BoxGeometry(12, 3, 0.5),
    new THREE.MeshBasicMaterial({ map: jumboTex })
  );
  jumbo.position.set(0, 9.2, -16.2);
  group.add(jumbo);

  // Corner Flags
  const flagPoleMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.4 });
  const flagClothMat = new THREE.MeshStandardMaterial({ color: 0xf43f5e, side: THREE.DoubleSide, roughness: 0.5 });
  for (const fx of [-24, 24]) {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 1.45, 8), flagPoleMat);
    pole.position.set(fx, 0.72, 0.1);
    group.add(pole);
    const cloth = new THREE.Mesh(new THREE.PlaneGeometry(0.48, 0.32), flagClothMat);
    cloth.position.set(fx + (fx < 0 ? 0.24 : -0.24), 1.26, 0.1);
    group.add(cloth);
  }

  // Camera Flash Bulbs
  const flashCount = 36;
  const flashGeo = new THREE.BufferGeometry();
  const flashPos = new Float32Array(flashCount * 3);
  for (let i = 0; i < flashCount; i++) {
    const tier = i % 4;
    flashPos[i * 3] = (Math.random() - 0.5) * 46;
    flashPos[i * 3 + 1] = 2.0 + tier * 1.45;
    flashPos[i * 3 + 2] = -8.0 - tier * 2.4;
  }
  flashGeo.setAttribute('position', new THREE.BufferAttribute(flashPos, 3));
  const flashMat = new THREE.PointsMaterial({ color: 0xffffff, size: 0.55, transparent: true, opacity: 0.5 });
  const flashPoints = new THREE.Points(flashGeo, flashMat);
  group.add(flashPoints);

  // Animated Crowd Particles (with Mexican wave + disco colors)
  const crowdCount = 480;
  const crowdGeo = new THREE.BufferGeometry();
  const crowdPos = new Float32Array(crowdCount * 3);
  const crowdBaseY = new Float32Array(crowdCount);
  const crowdColors = new Float32Array(crowdCount * 3);
  const crowdBaseColors = new Float32Array(crowdCount * 3);
  const palette = [
    new THREE.Color(0x38bdf8),
    new THREE.Color(0xf472b6),
    new THREE.Color(0xfacc15),
    new THREE.Color(0xffffff),
    new THREE.Color(0x4ade80),
  ];
  for (let i = 0; i < crowdCount; i++) {
    const tier = i % 4;
    const x = (Math.random() - 0.5) * 50;
    const y = 1.85 + tier * 1.45 + Math.random() * 0.25;
    const z = -8.2 - tier * 2.4 + (Math.random() - 0.5) * 1.2;
    crowdPos[i * 3] = x;
    crowdPos[i * 3 + 1] = y;
    crowdPos[i * 3 + 2] = z;
    crowdBaseY[i] = y;
    const col = palette[i % palette.length];
    crowdColors[i * 3] = col.r;
    crowdColors[i * 3 + 1] = col.g;
    crowdColors[i * 3 + 2] = col.b;
    crowdBaseColors[i * 3] = col.r;
    crowdBaseColors[i * 3 + 1] = col.g;
    crowdBaseColors[i * 3 + 2] = col.b;
  }
  crowdGeo.setAttribute('position', new THREE.BufferAttribute(crowdPos, 3));
  crowdGeo.setAttribute('color', new THREE.BufferAttribute(crowdColors, 3));
  const crowdPoints = new THREE.Points(
    crowdGeo,
    new THREE.PointsMaterial({ size: 0.42, vertexColors: true })
  );
  group.add(crowdPoints);

  // 4 Floodlight Pylons + Volumetric Glow Cones
  const pylonMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.6, roughness: 0.4 });
  const bulbMat = new THREE.MeshBasicMaterial({ color: 0xf8fafc });
  const coneMat = new THREE.MeshBasicMaterial({
    color: theme.floodColor,
    transparent: true,
    opacity: 0.055,
    side: THREE.DoubleSide,
    depthWrite: false,
  });

  for (const [px, pz] of [[-21, -12], [21, -12], [-22, 22], [22, 22]]) {
    const tower = new THREE.Mesh(new THREE.BoxGeometry(0.7, 17, 0.7), pylonMat);
    tower.position.set(px, 8.5, pz);
    group.add(tower);

    const head = new THREE.Mesh(new THREE.BoxGeometry(3.2, 1.4, 0.6), bulbMat);
    head.position.set(px, 17.2, pz);
    head.lookAt(0, 0, 5);
    group.add(head);

    if (pz < 0) {
      const cone = new THREE.Mesh(new THREE.ConeGeometry(8, 22, 16, 1, true), coneMat);
      cone.position.set(px * 0.65, 9.5, pz * 0.45);
      cone.lookAt(0, 0, 4);
      cone.rotateX(Math.PI / 2);
      group.add(cone);
    }
  }

  // Sweeping Disco Spotlight Cones (hidden unless disco mode active)
  const discoConesGroup = new THREE.Group();
  discoConesGroup.visible = false;
  const discoBeamMats = [];
  const discoBeams = [];
  for (const sx of [-7, 7]) {
    const bMat = new THREE.MeshBasicMaterial({
      color: sx < 0 ? 0xe879f9 : 0x38bdf8,
      transparent: true,
      opacity: 0.16,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const beam = new THREE.Mesh(new THREE.ConeGeometry(4.5, 18, 16, 1, true), bMat);
    beam.position.set(sx, 11.5, -2);
    beam.rotation.z = sx < 0 ? -0.35 : 0.35;
    discoConesGroup.add(beam);
    discoBeamMats.push(bMat);
    discoBeams.push(beam);
  }
  group.add(discoConesGroup);

  // 3D Wind-Streak Ribbons (outside center sightline so aiming/diving stays unobstructed)
  const windGroup = new THREE.Group();
  windGroup.visible = false;
  const windStreakGeo = new THREE.BoxGeometry(1.15, 0.032, 0.032);
  const windStreaks = [];
  for (let i = 0; i < 18; i++) {
    const isFlank = i % 3 !== 0;
    const x = (Math.random() - 0.5) * 24;
    const y = isFlank ? 0.55 + Math.random() * 1.65 : 2.65 + Math.random() * 2.6;
    const baseX = isFlank && Math.abs(x) < 4.4 ? (x < 0 ? -4.8 - Math.random() * 6 : 4.8 + Math.random() * 6) : x;
    const z = -1 + Math.random() * 14;
    const mat = new THREE.MeshBasicMaterial({
      color: 0xbae6fd,
      transparent: true,
      opacity: 0.0,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(windStreakGeo, mat);
    mesh.position.set(baseX, y, z);
    windGroup.add(mesh);
    windStreaks.push({ mesh, mat, baseY: y, isFlank, speedMult: 0.8 + (i % 5) * 0.25, phase: i * 0.7 });
  }
  group.add(windGroup);

  // Behind-Goal Pitch-Invader Duck Mascot
  const mascot = createDuckMascot();
  group.add(mascot.group);
  let mascotActive = false;
  let mascotTimer = 0;
  let mascotDir = 1;
  const mascotDuration = 3.4;

  // Rain Particles
  let rainPoints = null;
  if (theme.rain) {
    const rCount = 700;
    const rGeo = new THREE.BufferGeometry();
    const rPos = new Float32Array(rCount * 3);
    for (let i = 0; i < rCount; i++) {
      rPos[i * 3] = (Math.random() - 0.5) * 32;
      rPos[i * 3 + 1] = Math.random() * 14;
      rPos[i * 3 + 2] = -6 + Math.random() * 24;
    }
    rGeo.setAttribute('position', new THREE.BufferAttribute(rPos, 3));
    rainPoints = new THREE.Points(
      rGeo,
      new THREE.PointsMaterial({ color: 0xbae6fd, size: 0.11, transparent: true, opacity: 0.55 })
    );
    group.add(rainPoints);
  }

  let crowdExcitement = 0;
  let discoEnabled = false;
  let discoTimer = 0;
  let internalTime = 0;
  let currentWindX = 0;
  let explicitWindX = 0;
  let prevWindBeforeTentative = 0;
  let tentativeWindFromArg2 = false;
  let elapsedStreak = 0;
  let lastArg2 = null;
  const tmpColor = new THREE.Color();

  function restoreFromDisco() {
    discoEnabled = false;
    discoTimer = 0;
    discoConesGroup.visible = false;
    rimLight.color.copy(baseRimColor);
    rimLight.intensity = 2.2;
    coneMat.color.copy(baseRimColor);
    coneMat.opacity = 0.055;
    flashMat.color.setHex(0xffffff);
    crowdColors.set(crowdBaseColors);
    crowdGeo.attributes.color.needsUpdate = true;
  }

  function setDiscoMode(enabled, duration) {
    if (!enabled) {
      restoreFromDisco();
      return;
    }
    discoEnabled = true;
    discoTimer = Number.isFinite(duration) && duration > 0 ? duration : Infinity;
    discoConesGroup.visible = true;
  }

  function triggerMascotRun(direction) {
    mascotDir = direction === -1 || direction < 0 ? -1 : 1;
    mascotActive = true;
    mascotTimer = 0;
    mascot.group.visible = true;
    mascot.group.position.set(-13 * mascotDir, 0, -3.4);
    mascot.group.rotation.set(0, mascotDir > 0 ? Math.PI / 2 : -Math.PI / 2, 0);
  }

  function triggerNetImpact(worldPos, vel, impulseMult = 1.0) {
    if (!worldPos || !vel) return;
    const speed = vel.length();
    const mult = Math.max(0.2, Math.min(2.5, Number(impulseMult) || 1.0));
    for (const entry of netPanels) {
      const { panel } = entry;
      const posAttr = panel.geo.attributes.position;
      const localImpact = panel.mesh.worldToLocal(worldPos.clone());
      for (let i = 0; i < posAttr.count; i++) {
        if (panel.pinned[i]) continue;
        const vx = posAttr.getX(i);
        const vy = posAttr.getY(i);
        const dist = Math.hypot(vx - localImpact.x, vy - localImpact.y);
        if (dist < 1.55) {
          const falloff = 1 - dist / 1.55;
          const nextV = panel.vel[i * 3 + 2] - falloff * Math.min(16, speed * 0.42 * mult);
          panel.vel[i * 3 + 2] = Math.max(-16, Math.min(16, nextV));
        }
      }
    }
  }

  function update(dt, arg2, arg3) {
    const rawSafeDt = Math.max(0, Number(dt) || 0);
    const safeDt = Math.min(0.1, rawSafeDt);
    internalTime += safeDt;
    let t = internalTime;

    if (typeof arg3 === 'number' && Number.isFinite(arg3)) {
      const w = Number.isFinite(arg2) ? arg2 : 0;
      explicitWindX = w;
      currentWindX = w;
      prevWindBeforeTentative = w;
      tentativeWindFromArg2 = false;
      elapsedStreak = 0;
      lastArg2 = null;
      t = arg3;
      internalTime = arg3;
    } else if (arg2 && typeof arg2 === 'object') {
      if (Number.isFinite(arg2.windX)) {
        explicitWindX = arg2.windX;
        currentWindX = arg2.windX;
        prevWindBeforeTentative = arg2.windX;
        tentativeWindFromArg2 = false;
      }
      if (Number.isFinite(arg2.elapsed ?? arg2.t)) {
        t = arg2.elapsed ?? arg2.t;
        internalTime = t;
      }
    } else if (typeof arg2 === 'number' && Number.isFinite(arg2)) {
      // Disambiguate legacy main.js `update(rawDt, elapsed)` from M3 `update(dt, windX)`
      const looksLikeElapsed =
        Math.abs(arg2) > 3.5 ||
        (lastArg2 !== null &&
          arg2 > lastArg2 &&
          rawSafeDt > 0 &&
          (Math.abs(arg2 - lastArg2 - rawSafeDt) < 0.025 ||
            Math.abs(arg2 - lastArg2 - safeDt) < 0.025));
      const sameAsLast = lastArg2 !== null && arg2 === lastArg2;
      lastArg2 = arg2;
      if (looksLikeElapsed) {
        elapsedStreak++;
        if (tentativeWindFromArg2) {
          currentWindX = prevWindBeforeTentative;
          tentativeWindFromArg2 = false;
        } else if (elapsedStreak >= 2) {
          currentWindX = explicitWindX;
        }
        t = arg2;
        internalTime = arg2;
      } else {
        elapsedStreak = 0;
        if (sameAsLast) {
          tentativeWindFromArg2 = false;
          currentWindX = arg2;
        } else {
          prevWindBeforeTentative = currentWindX;
          currentWindX = arg2;
          tentativeWindFromArg2 = true;
        }
      }
    }

    ledTex.offset.x = (t * 0.08) % 1;
    flashMat.opacity = 0.2 + Math.abs(Math.sin(t * 7.5)) * 0.65;

    // Disco Chaos Mode
    if (discoEnabled) {
      if (Number.isFinite(discoTimer)) {
        discoTimer -= safeDt;
        if (discoTimer <= 0) {
          restoreFromDisco();
        }
      }
      if (discoEnabled) {
        const hue = (t * 0.65) % 1;
        tmpColor.setHSL(hue, 0.9, 0.6);
        rimLight.color.copy(tmpColor);
        rimLight.intensity = 4.4;
        coneMat.color.copy(tmpColor);
        coneMat.opacity = 0.14;
        flashMat.color.copy(tmpColor);

        discoBeams.forEach((beam, idx) => {
          beam.rotation.z = Math.sin(t * 2.8 + idx * Math.PI) * 0.65;
          beam.rotation.x = Math.cos(t * 2.1 + idx) * 0.28;
          discoBeamMats[idx].color.setHSL((hue + idx * 0.45) % 1, 0.95, 0.62);
        });

        const cColAttr = crowdGeo.attributes.color;
        for (let i = 0; i < crowdCount; i++) {
          tmpColor.setHSL((hue + (i % 16) / 16) % 1, 0.95, 0.62);
          crowdColors[i * 3] = tmpColor.r;
          crowdColors[i * 3 + 1] = tmpColor.g;
          crowdColors[i * 3 + 2] = tmpColor.b;
        }
        cColAttr.needsUpdate = true;
      }
    }

    // Crowd Mexican Wave + Hop
    crowdExcitement = Math.max(0, crowdExcitement - safeDt * 0.38);
    const cArr = crowdGeo.attributes.position.array;
    const waveSpeed = 3.6 + crowdExcitement * 3.2;
    const hopFreq = 3.2 + crowdExcitement * 8.5;
    for (let i = 0; i < crowdCount; i++) {
      const wavePhase = t * waveSpeed - cArr[i * 3] * 0.28;
      const wavePulse = Math.pow(Math.max(0, Math.sin(wavePhase)), 3);
      const hop = Math.max(0, Math.sin(t * hopFreq + i * 0.7)) * (0.06 + crowdExcitement * 0.26);
      cArr[i * 3 + 1] = crowdBaseY[i] + hop + (0.14 + crowdExcitement * 0.68) * wavePulse;
    }
    crowdGeo.attributes.position.needsUpdate = true;

    // 3D Wind Streaks
    const absWind = Math.abs(currentWindX);
    if (absWind < 0.15) {
      windGroup.visible = false;
    } else {
      windGroup.visible = true;
      const targetOpacity = Math.min(0.48, absWind * 0.25);
      const scaleX = 0.65 + Math.min(1.8, absWind * 0.85);
      for (const s of windStreaks) {
        s.mesh.position.x += currentWindX * (3.4 + s.speedMult * 2.5) * safeDt;
        if (s.mesh.position.x > 12.5) s.mesh.position.x = -12.5;
        else if (s.mesh.position.x < -12.5) s.mesh.position.x = 12.5;
        if (s.isFlank && Math.abs(s.mesh.position.x) < 4.2) {
          s.mesh.position.x = currentWindX >= 0 ? 4.4 : -4.4;
        }
        s.mesh.position.y = s.baseY + Math.sin(t * 3.2 + s.phase) * 0.08;
        s.mesh.scale.x = scaleX;
        s.mat.opacity = targetOpacity;
      }
    }

    // Mascot Run behind goal
    if (mascotActive) {
      mascotTimer += safeDt;
      const p = mascotTimer / mascotDuration;
      if (p >= 1) {
        mascotActive = false;
        mascot.group.visible = false;
      } else {
        mascot.group.position.x = (-13 + 26 * p) * mascotDir;
        mascot.group.position.y = Math.abs(Math.sin(mascotTimer * 14)) * 0.22;
        mascot.group.rotation.z = Math.sin(mascotTimer * 16) * 0.14;
        mascot.leftWing.rotation.z = 0.4 + Math.sin(mascotTimer * 22) * 0.7;
        mascot.rightWing.rotation.z = -0.4 - Math.sin(mascotTimer * 22) * 0.7;
        mascot.leftFoot.rotation.x = Math.sin(mascotTimer * 18) * 0.7;
        mascot.rightFoot.rotation.x = -Math.sin(mascotTimer * 18) * 0.7;
      }
    }

    // Deformable Net Spring Physics (with perimeter pinning & normal updates)
    const simDt = Math.min(safeDt, 0.033);
    for (const { panel } of netPanels) {
      const posAttr = panel.geo.attributes.position;
      const arr = posAttr.array;
      let moved = false;
      for (let vi = 0; vi < posAttr.count; vi++) {
        if (panel.pinned[vi]) continue;
        const idx = vi * 3 + 2;
        const disp = arr[idx] - panel.rest[idx];
        if (Math.abs(disp) < 1e-4 && Math.abs(panel.vel[idx]) < 1e-4) continue;
        const force = -46 * disp - 7.5 * panel.vel[idx];
        let v = Math.max(-16, Math.min(16, panel.vel[idx] + force * simDt));
        let nextDisp = disp + v * simDt;
        if (nextDisp > 0.68) {
          nextDisp = 0.68;
          if (v > 0) v = 0;
        } else if (nextDisp < -0.68) {
          nextDisp = -0.68;
          if (v < 0) v = 0;
        }
        panel.vel[idx] = v;
        arr[idx] = panel.rest[idx] + nextDisp;
        moved = true;
      }
      if (moved) {
        posAttr.needsUpdate = true;
        panel.geo.computeVertexNormals();
      }
    }

    // Rain Particles
    if (rainPoints) {
      const rArr = rainPoints.geometry.attributes.position.array;
      for (let i = 1; i < rArr.length; i += 3) {
        rArr[i] -= safeDt * 16;
        if (rArr[i] < 0) rArr[i] = 14;
      }
      rainPoints.geometry.attributes.position.needsUpdate = true;
    }
  }

  function reset() {
    restoreFromDisco();
    crowdExcitement = 0;
    mascotActive = false;
    mascotTimer = 0;
    mascot.group.visible = false;
    for (const { panel } of netPanels) {
      const posAttr = panel.geo.attributes.position;
      posAttr.array.set(panel.rest);
      panel.vel.fill(0);
      posAttr.needsUpdate = true;
      panel.geo.computeVertexNormals();
    }
  }

  return {
    group,
    dirLight,
    themeKey: resolvedThemeKey,
    reset,
    flashJumbotron(title, sub, color) {
      drawJumbotron(title, sub, color);
    },
    triggerNetImpact,
    setCrowdExcitement(val = 1.0) {
      const n = Number(val);
      if (Number.isFinite(n)) {
        crowdExcitement = Math.max(crowdExcitement, Math.max(0, Math.min(1.5, n)));
      }
    },
    setDiscoMode,
    setWind(windX = 0) {
      const w = Number.isFinite(windX) ? windX : 0;
      explicitWindX = w;
      currentWindX = w;
      prevWindBeforeTentative = w;
      tentativeWindFromArg2 = false;
    },
    triggerMascotRun,
    update,
    dispose() {
      scene.remove(group);
      disposeObject3D(group);
    },
  };
}

export function disposeObject3D(obj) {
  if (!obj) return;
  const target = typeof obj.traverse === 'function' ? obj : obj.root || obj.group;
  if (!target || typeof target.traverse !== 'function') return;

  const seenGeo = new Set();
  const seenMat = new Set();
  const seenTex = new Set();
  const texSlots = [
    'map',
    'emissiveMap',
    'roughnessMap',
    'metalnessMap',
    'bumpMap',
    'normalMap',
    'alphaMap',
  ];

  target.traverse((child) => {
    if (child.geometry && !seenGeo.has(child.geometry)) {
      seenGeo.add(child.geometry);
      child.geometry.dispose();
    }
    if (child.material) {
      const mats = Array.isArray(child.material) ? child.material : [child.material];
      for (const m of mats) {
        if (!m || seenMat.has(m)) continue;
        seenMat.add(m);
        for (const slot of texSlots) {
          if (m[slot] && !seenTex.has(m[slot])) {
            seenTex.add(m[slot]);
            m[slot].dispose();
          }
        }
        for (const val of Object.values(m)) {
          if (val && val.isTexture && !seenTex.has(val)) {
            seenTex.add(val);
            val.dispose();
          }
        }
        m.dispose();
      }
    }
  });
}

function disposeGroupChildren(grp) {
  while (grp.children.length > 0) {
    const child = grp.children[grp.children.length - 1];
    grp.remove(child);
    disposeObject3D(child);
  }
}

function drawCrestBadge(ctx, cx, cy, kind) {
  ctx.save();
  if (kind === 'argentina') {
    // 3 World Cup Gold Stars above AFA shield
    ctx.fillStyle = '#facc15';
    [-14, 0, 14].forEach((dx, i) => {
      ctx.beginPath();
      ctx.arc(cx + dx, cy - 26 - (i === 1 ? 5 : 0), 4.5, 0, Math.PI * 2);
      ctx.fill();
    });
    ctx.fillStyle = '#0f172a';
    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(cx, cy, 16, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#74acdf';
    ctx.fillRect(cx - 8, cy - 9, 16, 6);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(cx - 8, cy - 3, 16, 6);
    ctx.fillStyle = '#74acdf';
    ctx.fillRect(cx - 8, cy + 3, 16, 6);
  } else if (kind === 'miami') {
    ctx.fillStyle = '#0f172a';
    ctx.strokeStyle = '#fbcfe8';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(cx, cy, 17, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#f472b6';
    ctx.beginPath();
    ctx.arc(cx, cy, 7, 0, Math.PI * 2);
    ctx.fill();
  } else {
    // DashBlox lightning emblem
    ctx.fillStyle = '#facc15';
    ctx.beginPath();
    ctx.moveTo(cx + 4, cy - 18);
    ctx.lineTo(cx - 10, cy + 2);
    ctx.lineTo(cx + 1, cy + 2);
    ctx.lineTo(cx - 4, cy + 18);
    ctx.lineTo(cx + 10, cy - 2);
    ctx.lineTo(cx - 1, cy - 2);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

function drawWorldCupShield(ctx, cx, cy) {
  ctx.save();
  ctx.fillStyle = '#facc15';
  ctx.strokeStyle = '#854d0e';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(cx - 14, cy - 16);
  ctx.lineTo(cx + 14, cy - 16);
  ctx.lineTo(cx + 12, cy + 8);
  ctx.lineTo(cx, cy + 18);
  ctx.lineTo(cx - 12, cy + 8);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#fef9c3';
  ctx.fillRect(cx - 6, cy - 10, 12, 16);
  ctx.restore();
}

function createJerseyTextures(profile) {
  const { c: fc, ctx: fCtx } = makeCanvas(256, 256);
  const { c: bc, ctx: bCtx } = makeCanvas(256, 256);
  const { c: sc, ctx: sCtx } = makeCanvas(256, 256);

  const drawBackground = (ctx, isBack) => {
    if (profile.style === 'argentina') {
      const stripes = ['#74acdf', '#ffffff', '#74acdf', '#ffffff', '#74acdf'];
      const sw = 256 / stripes.length;
      for (let i = 0; i < stripes.length; i++) {
        ctx.fillStyle = stripes[i];
        ctx.fillRect(i * sw, 0, sw + 1, 256);
      }
      if (isBack) {
        ctx.fillStyle = 'rgba(255, 255, 255, 0.35)';
        ctx.fillRect(28, 30, 200, 198);
      }
    } else if (profile.style === 'miami') {
      ctx.fillStyle = '#f472b6';
      ctx.fillRect(0, 0, 256, 256);
      ctx.fillStyle = '#db2777';
      ctx.fillRect(0, 110, 256, 28);
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(0, 0, 256, 20);
    } else if (profile.style === 'argentina_gk') {
      ctx.fillStyle = '#059669';
      ctx.fillRect(0, 0, 256, 256);
      ctx.fillStyle = '#064e3b';
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(256, 0);
      ctx.lineTo(256, 56);
      ctx.lineTo(128, 92);
      ctx.lineTo(0, 56);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#74acdf';
      ctx.fillRect(0, 0, 22, 256);
      ctx.fillRect(234, 0, 22, 256);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(22, 0, 8, 256);
      ctx.fillRect(226, 0, 8, 256);
    } else {
      ctx.fillStyle = profile.jerseyCss;
      ctx.fillRect(0, 0, 256, 256);
      ctx.fillStyle = profile.accentCss;
      ctx.beginPath();
      ctx.moveTo(0, 210);
      ctx.lineTo(256, 46);
      ctx.lineTo(256, 86);
      ctx.lineTo(0, 250);
      ctx.closePath();
      ctx.fill();
    }
  };

  // Front (+Z)
  drawBackground(fCtx, false);
  // V-collar
  fCtx.fillStyle = profile.collarCss;
  fCtx.beginPath();
  fCtx.moveTo(92, 0);
  fCtx.lineTo(164, 0);
  fCtx.lineTo(128, 32);
  fCtx.closePath();
  fCtx.fill();

  if (profile.style === 'argentina') {
    drawCrestBadge(fCtx, 184, 72, 'argentina');
    drawWorldCupShield(fCtx, 128, 66);
    fCtx.font = 'bold 26px Outfit, sans-serif';
    fCtx.textAlign = 'center';
    fCtx.fillStyle = '#0f172a';
    fCtx.fillText(String(profile.number), 72, 82);
  } else if (profile.style === 'miami') {
    drawCrestBadge(fCtx, 182, 72, 'miami');
    fCtx.font = 'bold 28px Outfit, sans-serif';
    fCtx.textAlign = 'center';
    fCtx.fillStyle = '#0f172a';
    fCtx.fillText(String(profile.number), 74, 80);
  } else if (profile.style === 'argentina_gk') {
    drawCrestBadge(fCtx, 184, 72, 'argentina');
    drawWorldCupShield(fCtx, 128, 68);
    fCtx.font = 'bold 28px Outfit, sans-serif';
    fCtx.textAlign = 'center';
    fCtx.fillStyle = '#ffffff';
    fCtx.fillText(String(profile.number), 72, 82);
  } else if (profile.style !== 'defender') {
    drawCrestBadge(fCtx, 182, 72, 'dashblox');
    fCtx.font = 'bold 30px Outfit, sans-serif';
    fCtx.textAlign = 'center';
    fCtx.fillStyle = '#ffffff';
    fCtx.fillText(String(profile.number), 74, 82);
  }

  // Back (-Z)
  drawBackground(bCtx, true);
  bCtx.textAlign = 'center';
  bCtx.textBaseline = 'middle';
  if (profile.nameplate) {
    bCtx.font = profile.nameplate.length > 7 ? 'bold 28px Outfit, sans-serif' : 'bold 34px Outfit, sans-serif';
    bCtx.lineWidth = 5;
    bCtx.strokeStyle = profile.strokeCss;
    bCtx.strokeText(profile.nameplate, 128, 62);
    bCtx.fillStyle = profile.textCss;
    bCtx.fillText(profile.nameplate, 128, 62);
  }
  bCtx.font = 'bold 124px Outfit, sans-serif';
  bCtx.lineWidth = 7;
  bCtx.strokeStyle = profile.strokeCss;
  const numY = profile.nameplate ? 162 : 132;
  bCtx.strokeText(String(profile.number), 128, numY);
  bCtx.fillStyle = profile.textCss;
  bCtx.fillText(String(profile.number), 128, numY);

  // Side (+X/-X)
  sCtx.fillStyle = profile.jerseyCss;
  sCtx.fillRect(0, 0, 256, 256);
  sCtx.fillStyle = profile.accentCss;
  sCtx.fillRect(108, 0, 40, 256);

  const frontTex = new THREE.CanvasTexture(fc);
  frontTex.colorSpace = THREE.SRGBColorSpace;
  const backTex = new THREE.CanvasTexture(bc);
  backTex.colorSpace = THREE.SRGBColorSpace;
  const sideTex = new THREE.CanvasTexture(sc);
  sideTex.colorSpace = THREE.SRGBColorSpace;
  return { frontTex, backTex, sideTex };
}

function createHeadMaterials(profile) {
  const { c: fc, ctx: fCtx } = makeCanvas(256, 256);
  const { c: bc, ctx: bCtx } = makeCanvas(256, 256);

  // Front face (+Z)
  fCtx.fillStyle = profile.skinCss;
  fCtx.fillRect(0, 0, 256, 256);

  // Eyebrows
  fCtx.strokeStyle = profile.hairCss;
  fCtx.lineWidth = 8;
  fCtx.lineCap = 'round';
  fCtx.beginPath();
  if (profile.id === 'dibu') {
    fCtx.moveTo(54, 78);
    fCtx.lineTo(100, 90);
    fCtx.moveTo(202, 78);
    fCtx.lineTo(156, 90);
  } else {
    fCtx.moveTo(56, 86);
    fCtx.lineTo(100, 84);
    fCtx.moveTo(200, 86);
    fCtx.lineTo(156, 84);
  }
  fCtx.stroke();

  // Eyes
  [80, 176].forEach((ex) => {
    fCtx.fillStyle = '#ffffff';
    fCtx.beginPath();
    fCtx.ellipse(ex, 114, 21, 23, 0, 0, Math.PI * 2);
    fCtx.fill();

    fCtx.fillStyle = profile.irisCss;
    fCtx.beginPath();
    fCtx.arc(ex, 116, 12, 0, Math.PI * 2);
    fCtx.fill();

    fCtx.fillStyle = '#111827';
    fCtx.beginPath();
    fCtx.arc(ex, 116, 6.5, 0, Math.PI * 2);
    fCtx.fill();

    fCtx.fillStyle = '#ffffff';
    fCtx.beginPath();
    fCtx.arc(ex - 5, 110, 4, 0, Math.PI * 2);
    fCtx.fill();
  });

  // Subtle nose shadow
  fCtx.fillStyle = 'rgba(0, 0, 0, 0.13)';
  fCtx.beginPath();
  fCtx.ellipse(128, 148, 11, 7, 0, 0, Math.PI * 2);
  fCtx.fill();

  // Facial hair on front canvas
  if (profile.beardCss) {
    fCtx.fillStyle = profile.beardCss;
    fCtx.fillRect(24, 178, 208, 78);
    fCtx.fillStyle = profile.skinCss;
    fCtx.fillRect(72, 174, 112, 34);
    // Mustache
    fCtx.fillStyle = profile.beardCss;
    fCtx.fillRect(88, 166, 80, 11);
  }

  // Mouth
  fCtx.strokeStyle = '#1f2937';
  fCtx.lineWidth = 6;
  fCtx.beginPath();
  if (profile.id === 'dibu') {
    fCtx.arc(128, 178, 26, 0.1 * Math.PI, 0.9 * Math.PI);
  } else if (profile.id === 'messi') {
    fCtx.moveTo(106, 188);
    fCtx.lineTo(150, 184);
  } else {
    fCtx.arc(128, 174, 24, 0.15 * Math.PI, 0.85 * Math.PI);
  }
  fCtx.stroke();

  // Side face (+X/-X) — mirrored so sideburns & Dibu's temple stripe align toward -Z on both sides
  const drawSideTexture = (mirror) => {
    const { c: sc, ctx: sCtx } = makeCanvas(256, 256);
    const mx = (x, w = 0) => (mirror ? 256 - x - w : x);
    sCtx.fillStyle = profile.skinCss;
    sCtx.fillRect(0, 0, 256, 256);
    sCtx.fillStyle = profile.hairCss;
    sCtx.fillRect(0, 0, 256, profile.id === 'dibu' ? 76 : 56);
    // Sideburn
    sCtx.fillRect(mx(0, 48), 56, 48, 86);
    if (profile.id === 'dibu') {
      // Painted Argentina flag fade stripe across temple
      sCtx.fillStyle = '#74acdf';
      sCtx.fillRect(mx(24, 196), 34, 196, 14);
      sCtx.fillStyle = '#ffffff';
      sCtx.fillRect(mx(24, 196), 48, 196, 14);
      sCtx.fillStyle = '#74acdf';
      sCtx.fillRect(mx(24, 196), 62, 196, 14);
      sCtx.fillStyle = '#facc15';
      sCtx.beginPath();
      sCtx.arc(mx(122), 55, 6, 0, Math.PI * 2);
      sCtx.fill();
    }
    if (profile.beardCss) {
      sCtx.fillStyle = profile.beardCss;
      sCtx.fillRect(0, 182, 256, 74);
    }
    const tex = new THREE.CanvasTexture(sc);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  };

  // Back head (-Z)
  bCtx.fillStyle = profile.skinCss;
  bCtx.fillRect(0, 0, 256, 256);
  bCtx.fillStyle = profile.hairCss;
  bCtx.fillRect(0, 0, 256, profile.id === 'messi' ? 196 : 168);

  const frontTex = new THREE.CanvasTexture(fc);
  frontTex.colorSpace = THREE.SRGBColorSpace;
  const sidePosTex = drawSideTexture(true); // +X (u=1 is -Z)
  const sideNegTex = drawSideTexture(false); // -X (u=0 is -Z)
  const backTex = new THREE.CanvasTexture(bc);
  backTex.colorSpace = THREE.SRGBColorSpace;

  const sideMatPos = new THREE.MeshStandardMaterial({ map: sidePosTex, roughness: 0.65 });
  const sideMatNeg = new THREE.MeshStandardMaterial({ map: sideNegTex, roughness: 0.65 });
  const topMat = new THREE.MeshStandardMaterial({ color: profile.hairHex, roughness: 0.78 });
  const botMat = new THREE.MeshStandardMaterial({
    color: profile.beardHex ?? profile.skinHex,
    roughness: 0.7,
  });
  const frontMat = new THREE.MeshStandardMaterial({ map: frontTex, roughness: 0.62 });
  const backMat = new THREE.MeshStandardMaterial({ map: backTex, roughness: 0.72 });

  // BoxGeometry material order: [+X, -X, +Y, -Y, +Z, -Z]
  return [sideMatPos, sideMatNeg, topMat, botMat, frontMat, backMat];
}

function buildProfile(opts = {}) {
  const {
    characterId = 'jackson',
    kitVariant,
    isKeeper = false,
    jerseyColor,
    accentColor,
    gloveColor,
    number,
  } = opts;

  if (characterId === 'messi') {
    const kit = CHARACTER_SPECS.messi.kits.includes(kitVariant) ? kitVariant : 'argentina';
    const isMiami = kit === 'miami';
    return {
      id: 'messi',
      kitVariant: kit,
      style: isMiami ? 'miami' : 'argentina',
      nameplate: 'MESSI',
      number: number ?? 10,
      jerseyHex: isMiami ? 0xf472b6 : 0x74acdf,
      jerseyCss: isMiami ? '#f472b6' : '#74acdf',
      accentHex: isMiami ? 0x0f172a : 0xffffff,
      accentCss: isMiami ? '#0f172a' : '#ffffff',
      collarCss: '#0f172a',
      textCss: '#0f172a',
      strokeCss: isMiami ? '#fbcfe8' : '#ffffff',
      shortsHex: 0x0f172a,
      sockHex: isMiami ? 0xf472b6 : 0xffffff,
      sockBandHex: isMiami ? 0x0f172a : 0x74acdf,
      cleatHex: 0xfacc15,
      cleatMetal: 0.72,
      cleatRough: 0.22,
      soleHex: 0xfef08a,
      skinHex: 0xeac096,
      skinCss: '#eac096',
      hairHex: 0x5c3820,
      hairCss: '#5c3820',
      beardHex: 0x4a2c18,
      beardCss: '#4a2c18',
      irisCss: '#3b2314',
      gloveHex: gloveColor ?? (isKeeper ? GLOVE_SKINS.cyan.color : 0xeac096),
      armbandVisible: true,
      armbandHex: isMiami ? 0x0f172a : 0x38bdf8,
    };
  }

  if (characterId === 'dibu') {
    return {
      id: 'dibu',
      kitVariant: 'argentina_gk',
      style: 'argentina_gk',
      nameplate: 'MARTÍNEZ',
      number: number ?? 23,
      jerseyHex: 0x059669,
      jerseyCss: '#059669',
      accentHex: 0x74acdf,
      accentCss: '#74acdf',
      collarCss: '#064e3b',
      textCss: '#ffffff',
      strokeCss: '#064e3b',
      shortsHex: 0x065f46,
      sockHex: 0x059669,
      sockBandHex: 0xfacc15,
      cleatHex: 0x0f172a,
      cleatMetal: 0.25,
      cleatRough: 0.35,
      soleHex: 0xfacc15,
      skinHex: 0xeab88e,
      skinCss: '#eab88e',
      hairHex: 0x1f1814,
      hairCss: '#1f1814',
      beardHex: 0x241913,
      beardCss: '#241913',
      irisCss: '#4a3219',
      gloveHex: gloveColor ?? GLOVE_SKINS.gold.color,
      armbandVisible: false,
      armbandHex: 0xfacc15,
    };
  }

  if (characterId === 'defender') {
    const jHex = jerseyColor ?? 0xe11d48;
    const aHex = accentColor ?? 0xf8fafc;
    return {
      id: 'defender',
      kitVariant: 'defender',
      style: 'defender',
      nameplate: '',
      number: number ?? 4,
      jerseyHex: jHex,
      jerseyCss: toCssHex(jHex, '#e11d48'),
      accentHex: aHex,
      accentCss: toCssHex(aHex, '#f8fafc'),
      collarCss: '#0f172a',
      textCss: '#ffffff',
      strokeCss: '#0f172a',
      shortsHex: 0x0f172a,
      sockHex: 0x0f172a,
      sockBandHex: aHex,
      cleatHex: aHex,
      cleatMetal: 0.25,
      cleatRough: 0.35,
      soleHex: 0x1e293b,
      skinHex: 0xf1c27d,
      skinCss: '#f1c27d',
      hairHex: 0x1e1b18,
      hairCss: '#1e1b18',
      beardHex: null,
      beardCss: null,
      irisCss: '#2b5876',
      gloveHex: 0xf1c27d,
      armbandVisible: false,
      armbandHex: 0xfacc15,
    };
  }

  // Default: Jackson #7
  const jHex = jerseyColor ?? (isKeeper ? 0x10b981 : 0x0284c7);
  const aHex = accentColor ?? (isKeeper ? 0x22d3ee : 0xfacc15);
  return {
    id: 'jackson',
    kitVariant: kitVariant || 'classic',
    style: 'jackson',
    nameplate: 'JACKSON',
    number: number ?? 7,
    jerseyHex: jHex,
    jerseyCss: toCssHex(jHex, '#0284c7'),
    accentHex: aHex,
    accentCss: toCssHex(aHex, '#facc15'),
    collarCss: '#0f172a',
    textCss: '#ffffff',
    strokeCss: '#0f172a',
    shortsHex: 0x0f172a,
    sockHex: jHex,
    sockBandHex: aHex,
    cleatHex: aHex,
    cleatMetal: 0.25,
    cleatRough: 0.35,
    soleHex: 0x1e293b,
    skinHex: 0xf1c27d,
    skinCss: '#f1c27d',
    hairHex: 0x1e1b18,
    hairCss: '#1e1b18',
    beardHex: null,
    beardCss: null,
    irisCss: '#2b5876',
    gloveHex: gloveColor ?? (isKeeper ? GLOVE_SKINS.cyan.color : 0xf1c27d),
    armbandVisible: false,
    armbandHex: 0xfacc15,
  };
}

/**
 * Builds an articulated DashBlox-style Soccer Player (Jackson #7, Messi #10, Dibu #23, or Defender).
 */
export function createSoccerPlayer({
  characterId = 'jackson',
  kitVariant,
  isKeeper = false,
  jerseyColor,
  accentColor,
  gloveColor,
  number,
} = {}) {
  const root = new THREE.Group();

  let baseGloveColor = gloveColor;
  const currentState = {
    characterId,
    kitVariant: kitVariant || 'classic',
    isKeeper,
    jerseyColor,
    accentColor,
    gloveColor,
    number,
  };

  const skinMat = new THREE.MeshStandardMaterial({ color: 0xf1c27d, roughness: 0.65 });
  const sleeveMat = new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.45 });
  const collarMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.5 });
  const shortsMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.6 });
  const sockMat = new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.6 });
  const sockBandMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.45 });
  const cleatMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.35, metalness: 0.25 });
  const soleMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.5 });
  const gloveMat = new THREE.MeshStandardMaterial({
    color: isKeeper ? (gloveColor ?? GLOVE_SKINS.cyan.color) : 0xf1c27d,
    roughness: 0.35,
  });
  const armbandMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.4 });

  // Ground Aura Ring
  const auraRing = new THREE.Mesh(
    new THREE.RingGeometry(0.46, 0.64, 32),
    new THREE.MeshBasicMaterial({
      color: 0xfacc15,
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  auraRing.rotation.x = -Math.PI / 2;
  auraRing.position.set(0, 0.03, 0);
  auraRing.visible = false;
  root.add(auraRing);

  // Body pivot at hip height (y = 0.88)
  const body = new THREE.Group();
  body.position.set(0, 0.88, 0);
  root.add(body);

  let jerseyMaterials = [
    sleeveMat,
    sleeveMat,
    sleeveMat,
    shortsMat,
    sleeveMat,
    sleeveMat,
  ];
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.64, 0.3), jerseyMaterials);
  torso.position.set(0, 0.32, 0);
  torso.castShadow = true;
  torso.receiveShadow = true;
  body.add(torso);

  const collar = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.055, 0.19), collarMat);
  collar.position.set(0, 0.655, 0);
  body.add(collar);

  const belt = new THREE.Mesh(new THREE.BoxGeometry(0.545, 0.06, 0.305), shortsMat);
  belt.position.set(0, 0.01, 0);
  body.add(belt);

  // Head
  const head = new THREE.Group();
  head.position.set(0, 0.78, 0);
  body.add(head);

  let skullMaterials = [skinMat, skinMat, skinMat, skinMat, skinMat, skinMat];
  const skull = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.36, 0.36), skullMaterials);
  skull.castShadow = true;
  head.add(skull);

  const hairGroup = new THREE.Group();
  head.add(hairGroup);

  const beardGroup = new THREE.Group();
  head.add(beardGroup);

  // Shaken stars (orbit above head when keeper is shaken)
  const shakenStars = new THREE.Group();
  shakenStars.position.set(0, 0.31, 0);
  shakenStars.visible = false;
  const starGeo = new THREE.OctahedronGeometry(0.045, 0);
  for (let i = 0; i < 3; i++) {
    const ang = (i / 3) * Math.PI * 2;
    const star = new THREE.Mesh(
      starGeo,
      new THREE.MeshBasicMaterial({ color: i % 2 === 0 ? 0xfacc15 : 0x38bdf8 })
    );
    star.position.set(Math.cos(ang) * 0.22, 0, Math.sin(ang) * 0.22);
    shakenStars.add(star);
  }
  head.add(shakenStars);

  // Stamina pips bar above head
  const staminaPips = new THREE.Group();
  staminaPips.position.set(0, 1.24, 0);
  staminaPips.visible = false;
  const barBack = new THREE.Mesh(
    new THREE.BoxGeometry(0.56, 0.09, 0.025),
    new THREE.MeshBasicMaterial({ color: 0x0f172a })
  );
  staminaPips.add(barBack);
  const pipMeshes = [];
  const pipGeo = new THREE.BoxGeometry(0.088, 0.055, 0.032);
  for (let i = 0; i < 5; i++) {
    const pMat = new THREE.MeshBasicMaterial({ color: 0x4ade80, transparent: true, opacity: 0.95 });
    const pip = new THREE.Mesh(pipGeo, pMat);
    pip.position.set((i - 2) * 0.105, 0, 0.008);
    staminaPips.add(pip);
    pipMeshes.push(pip);
  }
  body.add(staminaPips);

  // Arms
  const gloveW = isKeeper ? 0.24 : 0.15;
  const gloveH = isKeeper ? 0.24 : 0.16;
  const gloveD = isKeeper ? 0.18 : 0.15;
  const handGeo = new THREE.BoxGeometry(gloveW, gloveH, gloveD);
  const cuffGeo = new THREE.BoxGeometry(0.22, 0.06, 0.19);
  const cuffMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, metalness: 0.6, roughness: 0.25 });

  function makeArm(side) {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.36, 0.56, 0);

    const sleeve = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.25, 0.18), sleeveMat);
    sleeve.position.set(0, -0.09, 0);
    sleeve.castShadow = true;
    pivot.add(sleeve);

    const forearm = new THREE.Mesh(new THREE.BoxGeometry(0.145, 0.2, 0.145), skinMat);
    forearm.position.set(0, -0.29, 0);
    forearm.castShadow = true;
    pivot.add(forearm);

    const hand = new THREE.Mesh(handGeo, gloveMat);
    hand.position.set(0, -0.44, 0);
    hand.castShadow = true;
    pivot.add(hand);

    const cuff = new THREE.Mesh(cuffGeo, cuffMat);
    cuff.position.set(0, -0.34, 0);
    cuff.visible = false;
    pivot.add(cuff);

    body.add(pivot);
    return { pivot, hand, cuff };
  }

  const leftArmObj = makeArm(-1);
  const rightArmObj = makeArm(1);
  const leftArm = leftArmObj.pivot;
  const rightArm = rightArmObj.pivot;
  const leftGlove = leftArmObj.hand;
  const rightGlove = rightArmObj.hand;

  // Captain Armband on leftArm
  const armband = new THREE.Mesh(new THREE.BoxGeometry(0.195, 0.065, 0.195), armbandMat);
  armband.position.set(0, -0.14, 0);
  armband.visible = false;
  leftArm.add(armband);

  // Trophy Prop (World Cup style) attached to rightArm (stands upright when rightArm.rotation.x ≈ -2.85)
  const trophyProp = new THREE.Group();
  trophyProp.position.set(0, -0.48, 0.06);
  trophyProp.rotation.x = Math.PI;
  trophyProp.visible = false;
  const goldPropMat = new THREE.MeshStandardMaterial({
    color: 0xfacc15,
    metalness: 0.85,
    roughness: 0.16,
    emissive: 0x854d0e,
    emissiveIntensity: 0.22,
  });
  const basePropMat = new THREE.MeshStandardMaterial({ color: 0x064e3b, roughness: 0.45 });
  const tBase = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.095, 0.06, 12), basePropMat);
  tBase.position.y = 0.03;
  trophyProp.add(tBase);
  const tStem = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.055, 0.12, 12), goldPropMat);
  tStem.position.y = 0.12;
  trophyProp.add(tStem);
  const tBowl = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.05, 0.16, 14), goldPropMat);
  tBowl.position.y = 0.24;
  trophyProp.add(tBowl);
  const tTop = new THREE.Mesh(new THREE.SphereGeometry(0.095, 14, 10), goldPropMat);
  tTop.position.y = 0.35;
  trophyProp.add(tTop);
  rightArm.add(trophyProp);

  // Golden Glove Award Prop attached to rightArm
  const goldenGloveProp = new THREE.Group();
  goldenGloveProp.position.set(0, -0.48, 0.06);
  goldenGloveProp.rotation.x = Math.PI;
  goldenGloveProp.visible = false;
  const gPlinth = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.08, 0.12), basePropMat);
  gPlinth.position.y = 0.04;
  goldenGloveProp.add(gPlinth);
  const gPalm = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.22, 0.08), goldPropMat);
  gPalm.position.y = 0.19;
  goldenGloveProp.add(gPalm);
  const gThumb = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.1, 0.06), goldPropMat);
  gThumb.position.set(-0.11, 0.17, 0.01);
  gThumb.rotation.z = 0.35;
  goldenGloveProp.add(gThumb);
  rightArm.add(goldenGloveProp);

  // Legs — parented to `body` at hip height `(side * 0.15, 0, 0)` with forward `+Z` cleats!
  const sockBands = [];
  function makeLeg(side) {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.15, 0, 0);

    const upper = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.36, 0.22), shortsMat);
    upper.position.set(0, -0.18, 0);
    upper.castShadow = true;
    pivot.add(upper);

    const knee = new THREE.Mesh(new THREE.BoxGeometry(0.155, 0.14, 0.155), skinMat);
    knee.position.set(0, -0.42, 0);
    pivot.add(knee);

    const sock = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.27, 0.17), sockMat);
    sock.position.set(0, -0.6, 0);
    pivot.add(sock);

    const sBand = new THREE.Mesh(new THREE.BoxGeometry(0.178, 0.05, 0.178), sockBandMat);
    sBand.position.set(0, -0.49, 0);
    pivot.add(sBand);
    sockBands.push(sBand);

    const cleat = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.13, 0.3), cleatMat);
    cleat.position.set(0, -0.78, 0.06);
    cleat.castShadow = true;
    pivot.add(cleat);

    const sole = new THREE.Mesh(new THREE.BoxGeometry(0.195, 0.032, 0.305), soleMat);
    sole.position.set(0, -0.835, 0.06);
    pivot.add(sole);

    body.add(pivot);
    return pivot;
  }

  const leftLeg = makeLeg(-1);
  const rightLeg = makeLeg(1);

  function rebuildHairAndBeard(profile) {
    disposeGroupChildren(hairGroup);
    disposeGroupChildren(beardGroup);

    const hMat = new THREE.MeshStandardMaterial({ color: profile.hairHex, roughness: 0.78 });
    if (profile.id === 'messi') {
      const cap = new THREE.Mesh(new THREE.BoxGeometry(0.382, 0.11, 0.382), hMat);
      cap.position.set(0, 0.15, 0);
      hairGroup.add(cap);

      const quiff = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.085, 0.3), hMat);
      quiff.position.set(0.03, 0.21, 0.04);
      quiff.rotation.set(0.08, 0, -0.14);
      hairGroup.add(quiff);

      const backHair = new THREE.Mesh(new THREE.BoxGeometry(0.376, 0.16, 0.06), hMat);
      backHair.position.set(0, 0.04, -0.17);
      hairGroup.add(backHair);

      const bMat = new THREE.MeshStandardMaterial({ color: profile.beardHex, roughness: 0.85 });
      const jaw = new THREE.Mesh(new THREE.BoxGeometry(0.372, 0.105, 0.372), bMat);
      jaw.position.set(0, -0.132, 0.005);
      beardGroup.add(jaw);

      const chin = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.06, 0.06), bMat);
      chin.position.set(0, -0.165, 0.165);
      beardGroup.add(chin);
    } else if (profile.id === 'dibu') {
      const top = new THREE.Mesh(new THREE.BoxGeometry(0.355, 0.115, 0.365), hMat);
      top.position.set(0, 0.16, 0.01);
      hairGroup.add(top);

      const puff = new THREE.Mesh(new THREE.BoxGeometry(0.31, 0.07, 0.16), hMat);
      puff.position.set(0, 0.2, 0.1);
      hairGroup.add(puff);

      // 3D Argentina Flag Hair Stripe on both temples (+X and -X)
      const skyMat = new THREE.MeshStandardMaterial({ color: 0x74acdf, roughness: 0.4 });
      const whtMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.4 });
      const sunMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.3 });
      const barGeo = new THREE.BoxGeometry(0.018, 0.022, 0.21);
      const sunGeo = new THREE.BoxGeometry(0.022, 0.022, 0.032);
      for (const sx of [-1, 1]) {
        const s1 = new THREE.Mesh(barGeo, skyMat);
        s1.position.set(sx * 0.184, 0.107, -0.02);
        const s2 = new THREE.Mesh(barGeo, whtMat);
        s2.position.set(sx * 0.184, 0.085, -0.02);
        const s3 = new THREE.Mesh(barGeo, skyMat);
        s3.position.set(sx * 0.184, 0.063, -0.02);
        const sun = new THREE.Mesh(sunGeo, sunMat);
        sun.position.set(sx * 0.186, 0.085, -0.02);
        hairGroup.add(s1, s2, s3, sun);
      }

      const bMat = new THREE.MeshStandardMaterial({ color: profile.beardHex, roughness: 0.85 });
      const jaw = new THREE.Mesh(new THREE.BoxGeometry(0.368, 0.08, 0.368), bMat);
      jaw.position.set(0, -0.145, 0.005);
      beardGroup.add(jaw);
    } else {
      // Jackson / Defender spiky crown
      const cap = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.12, 0.38), hMat);
      cap.position.set(0, 0.15, 0);
      hairGroup.add(cap);
      const tuftGeo = new THREE.BoxGeometry(0.11, 0.09, 0.14);
      [-0.1, 0, 0.1].forEach((tx, idx) => {
        const tuft = new THREE.Mesh(tuftGeo, hMat);
        tuft.position.set(tx, 0.21 + (idx === 1 ? 0.02 : 0), 0.09);
        tuft.rotation.x = 0.28;
        hairGroup.add(tuft);
      });
    }
  }

  function disposeMaterialArray(mats) {
    const texs = new Set();
    const matSet = new Set();
    for (const m of mats) {
      if (!m || m === sleeveMat || m === shortsMat || m === skinMat) continue;
      if (m.map && !texs.has(m.map)) {
        texs.add(m.map);
        m.map.dispose();
      }
      matSet.add(m);
    }
    for (const m of matSet) m.dispose();
  }

  function setHeroOutfit(nextOpts = {}) {
    const prevCharId = currentState.characterId;
    const hasExplicitGlove = Boolean(
      nextOpts && typeof nextOpts === 'object' && nextOpts.gloveColor !== undefined
    );
    const hasExplicitChar = Boolean(
      nextOpts && typeof nextOpts === 'object' && nextOpts.characterId !== undefined
    );

    if (nextOpts && typeof nextOpts === 'object') {
      if (nextOpts.characterId !== undefined) currentState.characterId = nextOpts.characterId;
      if (nextOpts.kitVariant !== undefined) currentState.kitVariant = nextOpts.kitVariant;
      if (nextOpts.isKeeper !== undefined) currentState.isKeeper = Boolean(nextOpts.isKeeper);
      if (nextOpts.jerseyColor !== undefined) currentState.jerseyColor = nextOpts.jerseyColor;
      if (nextOpts.accentColor !== undefined) currentState.accentColor = nextOpts.accentColor;
      if (nextOpts.gloveColor !== undefined) currentState.gloveColor = nextOpts.gloveColor;
      if (nextOpts.number !== undefined) currentState.number = nextOpts.number;
    }

    if (hasExplicitGlove) {
      if (currentState.characterId !== 'dibu') {
        baseGloveColor = currentState.gloveColor;
      }
    } else if (currentState.characterId === 'dibu' && prevCharId !== 'dibu') {
      currentState.gloveColor = GLOVE_SKINS.gold.color;
    } else if (hasExplicitChar && currentState.characterId !== 'dibu' && prevCharId === 'dibu') {
      currentState.gloveColor = baseGloveColor;
    }

    const profile = buildProfile(currentState);
    currentState.kitVariant = profile.kitVariant;

    skinMat.color.setHex(profile.skinHex);
    sleeveMat.color.setHex(profile.jerseyHex);
    collarMat.color.set(profile.collarCss);
    shortsMat.color.setHex(profile.shortsHex);
    sockMat.color.setHex(profile.sockHex);
    sockBandMat.color.setHex(profile.sockBandHex);
    cleatMat.color.setHex(profile.cleatHex);
    cleatMat.metalness = profile.cleatMetal;
    cleatMat.roughness = profile.cleatRough;
    soleMat.color.setHex(profile.soleHex);

    // Keep gloveMat instance alive for external main.js `.color.setHex(...)` mutations
    gloveMat.color.setHex(profile.gloveHex);
    if (profile.id === 'dibu') {
      gloveMat.metalness = 0.65;
      gloveMat.roughness = 0.22;
      gloveMat.emissive.setHex(0x854d0e);
      gloveMat.emissiveIntensity = 0.22;
      leftGlove.scale.set(1.18, 1.15, 1.18);
      rightGlove.scale.set(1.18, 1.15, 1.18);
      leftArmObj.cuff.visible = true;
      rightArmObj.cuff.visible = true;
    } else {
      gloveMat.metalness = 0.05;
      gloveMat.roughness = 0.35;
      gloveMat.emissive.setHex(0x000000);
      gloveMat.emissiveIntensity = 0;
      leftGlove.scale.set(1, 1, 1);
      rightGlove.scale.set(1, 1, 1);
      leftArmObj.cuff.visible = false;
      rightArmObj.cuff.visible = false;
    }

    armband.visible = profile.armbandVisible;
    armbandMat.color.setHex(profile.armbandHex);

    // Update torso 6-material array ([+X, -X, +Y, -Y, +Z front, -Z back])
    const prevJerseyMats = jerseyMaterials;
    const { frontTex, backTex, sideTex } = createJerseyTextures(profile);
    const sideMat = new THREE.MeshStandardMaterial({ map: sideTex, roughness: 0.45 });
    const topMat = new THREE.MeshStandardMaterial({ color: profile.jerseyHex, roughness: 0.45 });
    const frontMat = new THREE.MeshStandardMaterial({ map: frontTex, roughness: 0.45 });
    const backMat = new THREE.MeshStandardMaterial({ map: backTex, roughness: 0.45 });
    jerseyMaterials = [sideMat, sideMat, topMat, shortsMat, frontMat, backMat];
    torso.material = jerseyMaterials;
    disposeMaterialArray(prevJerseyMats);

    // Update skull 6-material array
    const prevSkullMats = skullMaterials;
    skullMaterials = createHeadMaterials(profile);
    skull.material = skullMaterials;
    disposeMaterialArray(prevSkullMats);

    rebuildHairAndBeard(profile);
  }

  function resetPose() {
    root.position.y = 0;
    root.rotation.set(0, 0, 0);
    root.scale.set(1, 1, 1);
    body.position.set(0, 0.88, 0);
    body.rotation.set(0, 0, 0);
    body.scale.set(1, 1, 1);
    head.position.set(0, 0.78, 0);
    head.rotation.set(0, 0, 0);
    // Outward arm abduction in Three.js 'XYZ': leftArm < 0, rightArm > 0
    leftArm.rotation.set(0, 0, -0.15);
    rightArm.rotation.set(0, 0, 0.15);
    leftLeg.rotation.set(0, 0, 0);
    rightLeg.rotation.set(0, 0, 0);
    trophyProp.visible = false;
    goldenGloveProp.visible = false;
  }

  function setAura(enabled, colorHex = 0xfacc15) {
    auraRing.visible = Boolean(enabled);
    if (Number.isFinite(colorHex)) {
      auraRing.material.color.setHex(colorHex);
    }
  }

  function setStamina(val = 100, shaken = false) {
    const raw = Number(val);
    const pct = Number.isFinite(raw) ? Math.max(0, Math.min(1, raw > 1 ? raw / 100 : raw)) : 1;
    staminaPips.visible = pct < 0.99 || Boolean(shaken);
    const litCount = Math.ceil(pct * 5);
    const pipColor = pct >= 0.6 ? 0x4ade80 : pct >= 0.3 ? 0xfacc15 : 0xf43f5e;
    for (let i = 0; i < pipMeshes.length; i++) {
      const m = pipMeshes[i].material;
      if (i < litCount) {
        m.color.setHex(pipColor);
        m.opacity = 0.95;
      } else {
        m.color.setHex(0x1e293b);
        m.opacity = 0.35;
      }
    }
    shakenStars.visible = Boolean(shaken) || pct <= 0.25;
  }

  setHeroOutfit(currentState);
  resetPose();

  const refs = {
    root,
    body,
    torso,
    head,
    skull,
    hairGroup,
    beardGroup,
    leftArm,
    rightArm,
    leftLeg,
    rightLeg,
    leftGlove,
    rightGlove,
    armband,
    trophyProp,
    goldenGloveProp,
    auraRing,
    staminaPips,
    shakenStars,
    collar,
    belt,
    sockBands,
    get jerseyMaterials() {
      return jerseyMaterials;
    },
    get skullMaterials() {
      return skullMaterials;
    },
    shortsMat,
    sockMat,
    sockBandMat,
    cleatMat,
    soleMat,
    skinMat,
    sleeveMat,
    gloveMat,
    get hairMat() {
      return hairGroup.children[0]?.material ?? null;
    },
    get beardMat() {
      return beardGroup.children[0]?.material ?? null;
    },
    armbandMat,
  };

  return {
    root,
    body,
    torso,
    head,
    skull,
    hairGroup,
    beardGroup,
    leftArm,
    rightArm,
    leftLeg,
    rightLeg,
    leftGlove,
    rightGlove,
    armband,
    trophyProp,
    goldenGloveProp,
    auraRing,
    staminaPips,
    shakenStars,
    gloveMat,
    refs,
    get characterId() {
      return currentState.characterId;
    },
    get kitVariant() {
      return currentState.kitVariant;
    },
    isKeeper,
    setHeroOutfit,
    setCharacter: setHeroOutfit,
    setAura,
    setStamina,
    resetPose,
    dispose() {
      disposeObject3D(root);
    },
  };
}

/**
 * Creates a 3-player jumping defender wall for Free-Kick Wall Mode.
 */
export function createDefenderWall() {
  const group = new THREE.Group();
  const players = [];
  for (let i = -1; i <= 1; i++) {
    const p = createSoccerPlayer({
      characterId: 'defender',
      isKeeper: false,
      jerseyColor: 0xe11d48,
      accentColor: 0xf8fafc,
      number: i + 4,
    });
    p.root.position.set(i * 0.68, 0, 0);
    // Protective hands pose (inward across torso: leftArm +Z rot, rightArm -Z rot)
    p.leftArm.rotation.set(-0.7, 0, 0.35);
    p.rightArm.rotation.set(-0.7, 0, -0.35);
    group.add(p.root);
    players.push(p);
  }
  return {
    group,
    players,
    dispose() {
      if (group.parent) group.parent.remove(group);
      disposeObject3D(group);
    },
  };
}

/**
 * Creates translucent ghostly decoy balls for Ghost Mirage Shot VFX.
 */
export function createMirageBalls(ballId = 'classic', count = 2) {
  const mirageGroup = new THREE.Group();
  const decoys = [];
  const total = Math.max(1, Math.min(4, Math.floor(count) || 2));

  for (let i = 0; i < total; i++) {
    const decoy = createBallMesh(ballId);
    const origMats = new Set();
    decoy.traverse((child) => {
      if (child.isMesh) {
        child.castShadow = false;
        child.receiveShadow = false;
        const orig = child.material;
        if (orig) origMats.add(orig);
        const ghostMat = new THREE.MeshStandardMaterial({
          color: 0xf0abfc,
          map: orig?.map || null,
          transparent: true,
          opacity: 0.45,
          depthWrite: false,
          emissive: 0xe879f9,
          emissiveIntensity: 0.75,
          roughness: 0.3,
        });
        child.material = ghostMat;
      }
    });
    for (const m of origMats) m.dispose();
    mirageGroup.add(decoy);
    decoys.push(decoy);
  }

  mirageGroup.decoys = decoys;

  mirageGroup.update = function updateMirage(realPos, flightTime = 0, dt = 0.016) {
    const safeDt = Math.min(0.1, Math.max(0, Number(dt) || 0));
    const spread = Math.sin(Math.min(1, flightTime * 2.1) * Math.PI) * 1.15;
    for (let i = 0; i < decoys.length; i++) {
      const sign = i % 2 === 0 ? -1 : 1;
      const tier = Math.floor(i / 2) + 1;
      const d = decoys[i];
      if (realPos) {
        d.position.set(
          realPos.x + sign * spread * tier,
          realPos.y + Math.sin(flightTime * 6 + i) * 0.14,
          realPos.z + 0.12 * tier
        );
      }
      d.rotation.x -= safeDt * 12;
      d.rotation.y += sign * safeDt * 8;
    }
  };

  mirageGroup.dispose = function disposeMirage() {
    if (mirageGroup.parent) mirageGroup.parent.remove(mirageGroup);
    disposeObject3D(mirageGroup);
  };

  return mirageGroup;
}

const CLASH_PALETTES = {
  fire: { outer: 0xf97316, inner: 0xfde047 },
  frost: { outer: 0x38bdf8, inner: 0xe0f2fe },
  gold: { outer: 0xfacc15, inner: 0xfef08a },
  mirage: { outer: 0xe879f9, inner: 0xf0abfc },
};

/**
 * Creates an expanding Inazuma-style Fire / Frost / Gold / Mirage shockwave ring VFX.
 */
export function createClashRing(type = 'fire') {
  const ringGroup = new THREE.Group();
  const pal = CLASH_PALETTES[type] || CLASH_PALETTES.fire;

  const outerMat = new THREE.MeshBasicMaterial({
    color: pal.outer,
    transparent: true,
    opacity: 0.9,
    depthWrite: false,
  });
  const outer = new THREE.Mesh(new THREE.TorusGeometry(0.52, 0.045, 10, 32), outerMat);
  ringGroup.add(outer);

  const innerMat = new THREE.MeshBasicMaterial({
    color: pal.inner,
    transparent: true,
    opacity: 0.72,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const inner = new THREE.Mesh(new THREE.RingGeometry(0.32, 0.48, 24), innerMat);
  ringGroup.add(inner);

  const shardGeo = new THREE.OctahedronGeometry(0.08, 0);
  const shardMat = new THREE.MeshBasicMaterial({
    color: pal.inner,
    transparent: true,
    opacity: 0.9,
    depthWrite: false,
  });
  const shards = [];
  for (let i = 0; i < 8; i++) {
    const ang = (i / 8) * Math.PI * 2;
    const shard = new THREE.Mesh(shardGeo, shardMat);
    shard.position.set(Math.cos(ang) * 0.56, Math.sin(ang) * 0.56, 0);
    ringGroup.add(shard);
    shards.push(shard);
  }

  let age = 0;
  const duration = 0.65;

  ringGroup.setType = function setType(nextType) {
    const nextPal = CLASH_PALETTES[nextType] || CLASH_PALETTES.fire;
    outerMat.color.setHex(nextPal.outer);
    innerMat.color.setHex(nextPal.inner);
    shardMat.color.setHex(nextPal.inner);
  };

  ringGroup.reset = function resetRing() {
    age = 0;
    ringGroup.scale.setScalar(0.65);
    ringGroup.rotation.z = 0;
    ringGroup.visible = true;
    outerMat.opacity = 0.9;
    innerMat.opacity = 0.72;
    shardMat.opacity = 0.9;
  };

  ringGroup.update = function updateRing(dt = 0.016) {
    const safeDt = Math.min(0.1, Math.max(0, Number(dt) || 0));
    age += safeDt;
    const p = Math.min(1, age / duration);
    const s = 0.65 + (2.4 - 0.65) * p;
    ringGroup.scale.setScalar(s);
    ringGroup.rotation.z += safeDt * 4.5;
    const fade = Math.max(0, 1 - p);
    outerMat.opacity = 0.9 * fade;
    innerMat.opacity = 0.72 * fade;
    shardMat.opacity = 0.9 * fade;
    if (p >= 1) {
      ringGroup.visible = false;
      return false;
    }
    return true;
  };

  ringGroup.dispose = function disposeRing() {
    if (ringGroup.parent) ringGroup.parent.remove(ringGroup);
    disposeObject3D(ringGroup);
  };

  ringGroup.reset();
  return ringGroup;
}
