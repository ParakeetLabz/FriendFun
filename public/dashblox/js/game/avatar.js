// Detailed articulated DashBlox avatar with clothing, sneakers, hair/cap, expressive face, and smooth animation.
import * as THREE from 'three';

function faceTexture(faceStyle = 'happy', eyeColor = '#2b5876') {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d');
  const style = ['happy', 'cool', 'wink', 'fierce', 'surprised'].includes(faceStyle) ? faceStyle : 'happy';

  const drawEye = (cx, cy, rx = 12, ry = 13, halfLid = false) => {
    g.fillStyle = '#ffffff';
    g.beginPath(); g.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = eyeColor;
    g.beginPath(); g.arc(cx, cy + 1, 7.5, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#111827';
    g.beginPath(); g.arc(cx, cy + 1, 4.2, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#ffffff';
    g.beginPath(); g.arc(cx - 2.8, cy - 2.8, 2.5, 0, Math.PI * 2); g.fill();
    // Soft upper eyelid line for a relaxed natural gaze
    g.strokeStyle = '#2b1d14';
    g.lineWidth = 3.2;
    g.beginPath(); g.arc(cx, cy + 1, rx + 0.5, 1.15 * Math.PI, 1.85 * Math.PI); g.stroke();
    if (halfLid) {
      g.fillStyle = 'rgba(0,0,0,0.22)';
      g.fillRect(cx - rx - 2, cy - ry - 2, (rx + 2) * 2, ry * 0.95);
    }
  };

  // Eyebrows
  g.strokeStyle = '#2b1d14'; g.lineWidth = 8; g.lineCap = 'round';
  if (style === 'fierce') {
    g.beginPath(); g.moveTo(62, 70); g.lineTo(108, 86); g.stroke();
    g.beginPath(); g.moveTo(194, 70); g.lineTo(148, 86); g.stroke();
  } else if (style === 'surprised') {
    g.beginPath(); g.moveTo(64, 64); g.quadraticCurveTo(86, 48, 108, 64); g.stroke();
    g.beginPath(); g.moveTo(148, 64); g.quadraticCurveTo(170, 48, 192, 64); g.stroke();
  } else if (style === 'cool') {
    g.beginPath(); g.moveTo(64, 76); g.lineTo(108, 76); g.stroke();
    g.beginPath(); g.moveTo(148, 76); g.lineTo(192, 72); g.stroke();
  } else {
    g.beginPath(); g.moveTo(64, 78); g.quadraticCurveTo(86, 68, 108, 76); g.stroke();
    g.beginPath(); g.moveTo(148, 76); g.quadraticCurveTo(170, 68, 192, 78); g.stroke();
  }

  // Eyes
  if (style === 'wink') {
    drawEye(86, 114);
    g.strokeStyle = '#2b1d14'; g.lineWidth = 7;
    g.beginPath(); g.arc(170, 116, 13, 1.15 * Math.PI, 1.85 * Math.PI); g.stroke();
  } else if (style === 'surprised') {
    drawEye(86, 112, 14, 16);
    drawEye(170, 112, 14, 16);
  } else if (style === 'cool') {
    drawEye(86, 115, 12, 11, true);
    drawEye(170, 115, 12, 11, true);
  } else {
    drawEye(86, 114);
    drawEye(170, 114);
  }

  // Subtle nose
  g.fillStyle = 'rgba(0,0,0,0.12)';
  g.beginPath(); g.ellipse(128, 138, 6, 4, 0, 0, Math.PI * 2); g.fill();

  // Mouth
  g.strokeStyle = '#2b1d14'; g.lineWidth = 8;
  if (style === 'surprised') {
    g.fillStyle = '#2b1d14';
    g.beginPath(); g.ellipse(128, 170, 14, 18, 0, 0, Math.PI * 2); g.fill();
  } else if (style === 'cool') {
    g.beginPath(); g.moveTo(102, 166); g.quadraticCurveTo(132, 176, 158, 154); g.stroke();
  } else if (style === 'fierce') {
    g.beginPath(); g.moveTo(96, 172); g.quadraticCurveTo(128, 154, 160, 172); g.stroke();
  } else {
    g.beginPath(); g.arc(128, 146, 36, 0.22 * Math.PI, 0.78 * Math.PI); g.stroke();
  }

  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function nameTag(name) {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 128;
  const g = c.getContext('2d');
  g.font = '600 54px Fredoka, sans-serif';
  const w = Math.min(500, g.measureText(name).width + 64);
  g.fillStyle = 'rgba(15, 23, 42, 0.68)';
  const x = (512 - w) / 2;
  g.beginPath();
  g.roundRect ? g.roundRect(x, 24, w, 80, 40) : g.rect(x, 24, w, 80);
  g.fill();
  g.strokeStyle = 'rgba(255,255,255,0.22)'; g.lineWidth = 4; g.stroke();
  g.fillStyle = '#ffffff';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(name, 256, 66);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: false, transparent: true }));
  s.scale.set(6, 1.5, 1);
  s.renderOrder = 10;
  return s;
}

function clothingTexture(baseHex, style = 'shirt', accentHex = '#ffffff') {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = baseHex;
  g.fillRect(0, 0, 128, 128);
  g.fillStyle = 'rgba(255,255,255,0.05)';
  for (let y = 0; y < 128; y += 4) g.fillRect(0, y, 128, 1);
  g.fillStyle = 'rgba(0,0,0,0.06)';
  for (let x = 0; x < 128; x += 6) g.fillRect(x, 0, 1, 128);

  if (style === 'jacket' || style === 'hoodie') {
    g.fillStyle = 'rgba(0,0,0,0.18)';
    g.fillRect(60, 0, 8, 128);
    g.fillStyle = accentHex;
    g.fillRect(62, 0, 4, 128);
  } else if (style === 'armor') {
    g.strokeStyle = accentHex;
    g.lineWidth = 4;
    g.strokeRect(10, 10, 108, 108);
    g.fillStyle = 'rgba(255,255,255,0.08)';
    g.fillRect(18, 22, 92, 34);
  } else if (style === 'pants') {
    g.strokeStyle = 'rgba(255,255,255,0.12)';
    g.lineWidth = 2;
    g.setLineDash([5, 4]);
    g.strokeRect(8, 4, 112, 120);
    g.setLineDash([]);
  } else {
    g.fillStyle = accentHex;
    g.globalAlpha = 0.28;
    g.fillRect(0, 44, 128, 14);
    g.globalAlpha = 1;
    g.strokeStyle = 'rgba(255,255,255,0.14)';
    g.lineWidth = 2;
    g.setLineDash([4, 4]);
    g.strokeRect(6, 6, 116, 116);
    g.setLineDash([]);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function hairTexture(baseHex) {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  const col = new THREE.Color(baseHex);
  const dark = col.clone().offsetHSL(0, 0.02, -0.14).getStyle();
  const light = col.clone().offsetHSL(0, -0.02, 0.14).getStyle();

  const grad = g.createLinearGradient(0, 0, 0, 128);
  grad.addColorStop(0, dark);
  grad.addColorStop(0.35, baseHex);
  grad.addColorStop(0.65, light);
  grad.addColorStop(1, dark);
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);

  // Fine natural hair strands
  for (let x = 0; x < 128; x += 2) {
    g.fillStyle = x % 4 === 0 ? 'rgba(255,255,255,0.12)' : 'rgba(0,0,0,0.14)';
    g.fillRect(x, 0, 1, 128);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 1);
  return tex;
}

export function createAvatar(name, opts = {}) {
  const o = typeof opts === 'string' ? { avatarColor: opts } : (opts || {});
  const shirtColor = o.avatarColor || o.shirt || '#00a2ff';
  const skinColor = o.skinTone || o.skin || '#fbdcc4';
  const pantsColor = o.pantsColor || o.pants || '#1e3a8a';
  const hairStyle = o.hairStyle || 'spiky';
  const hairColor = o.hairColor || '#2c1e16';
  const faceStyle = o.faceStyle || 'happy';
  const eyeColor = o.eyeColor || '#2b5876';
  const shoeColor = o.shoeColor || '#f8fafc';
  const equipped = o.equipped || { hat: o.hat, face: o.face, back: o.back, aura: o.aura, weapon: o.weapon, skin: o.skin };
  const SKIN_PRESETS = {
    skin_cyber: { shirt: '#0f172a', pants: '#1e293b', skin: '#cbd5e1', shoe: '#00f3ff', face: 'cool', glow: '#00f3ff' },
    skin_ninja: { shirt: '#18181b', pants: '#09090b', skin: '#fbdcc4', shoe: '#ef4444', face: 'fierce', glow: '#ef4444' },
    skin_astronaut: { shirt: '#f8fafc', pants: '#e2e8f0', skin: '#fbdcc4', shoe: '#94a3b8', face: 'happy', glow: '#facc15' },
    skin_lava: { shirt: '#292524', pants: '#1c1917', skin: '#ea580c', shoe: '#f97316', face: 'fierce', glow: '#fb923c' },
    skin_gold: { shirt: '#facc15', pants: '#eab308', skin: '#fde047', shoe: '#fef08a', face: 'cool', glow: '#fef08a', metal: 0.85 },
    skin_cosmic: { shirt: '#4c1d95', pants: '#1e1b4b', skin: '#c4b5fd', shoe: '#00f3ff', face: 'cool', glow: '#e879f9', metal: 0.65 },
    mythic_blitz_regalia: { shirt: '#0f172a', pants: '#1e1b4b', skin: '#fef08a', shoe: '#38bdf8', face: 'fierce', glow: '#fde047', metal: 0.9 },
  };
  const skId = String(equipped.skin || '');
  const sk = SKIN_PRESETS[skId] || (skId.startsWith('skin_') ? {
    shirt: skId.includes('crimson') ? '#991b1b' : skId.includes('emerald') ? '#065f46' : skId.includes('solar') ? '#b45309' : skId.includes('arctic') ? '#0284c7' : skId.includes('galaxy') ? '#4c1d95' : '#1e293b',
    pants: '#0f172a',
    skin: skinColor,
    shoe: '#e2e8f0',
    face: faceStyle,
    glow: skId.includes('solar') ? '#fde047' : skId.includes('emerald') ? '#4ade80' : skId.includes('crimson') ? '#f87171' : '#38bdf8',
    metal: skId.includes('armor') || skId.includes('mecha') ? 0.65 : 0.12,
  } : null);

  const isArmorSkin = skId.includes('armor') || skId.includes('mecha') || skId.includes('battle') || skId === 'skin_cyber' || skId === 'skin_lava' || skId === 'skin_gold' || skId === 'mythic_blitz_regalia';
  const isHoodieSkin = skId.includes('hoodie') || skId.includes('jacket') || skId.includes('streetwear') || skId.includes('tracksuit');
  const activeShirtCol = sk ? sk.shirt : shirtColor;
  const activePantsCol = sk ? sk.pants : pantsColor;
  const accentTrimCol = sk ? sk.glow : '#f8fafc';

  const group = new THREE.Group();
  const mat = (c, rough = 0.65, metal = sk?.metal || 0.04) => new THREE.MeshStandardMaterial({ color: c, roughness: rough, metalness: metal });
  const skin = mat(sk ? sk.skin : skinColor, 0.58);
  const shirtTex = clothingTexture(activeShirtCol, isArmorSkin ? 'armor' : (isHoodieSkin ? 'hoodie' : 'shirt'), accentTrimCol);
  const pantsTex = clothingTexture(activePantsCol, 'pants', accentTrimCol);
  const shirt = new THREE.MeshStandardMaterial({ map: shirtTex, roughness: sk?.metal ? 0.28 : 0.72, metalness: sk?.metal || 0.06 });
  const pants = new THREE.MeshStandardMaterial({ map: pantsTex, roughness: sk?.metal ? 0.34 : 0.8, metalness: sk?.metal || 0.04 });
  const trimMat = mat(accentTrimCol, 0.35, 0.45);
  const shoeMat = mat(sk ? sk.shoe : shoeColor, 0.45);
  const finalFace = sk ? sk.face : faceStyle;
  const soleMat = mat('#334155', 0.8);
  const beltMat = mat('#1e293b', 0.5, 0.25);
  const buckleMat = mat('#fbbf24', 0.25, 0.82);

  const part = (geo, m) => {
    const mesh = new THREE.Mesh(geo, m);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
  };

  const body = new THREE.Group();
  group.add(body);

  // Inner torso core + Layered 3D Shirt / Jacket Shell worn over it
  const innerBody = part(new THREE.BoxGeometry(1.92, 1.98, 0.96), skin);
  innerBody.position.y = 3.05;
  body.add(innerBody);

  const torso = part(new THREE.BoxGeometry(2.14, 2.04, 1.16), shirt);
  torso.position.y = 3.05;
  body.add(torso);

  // V-neck undershirt reveal + 3D folded shirt collar & lapels
  const underShirt = part(new THREE.BoxGeometry(0.68, 0.34, 0.14), mat('#f8fafc', 0.8));
  underShirt.position.set(0, 0.84, 0.54);
  torso.add(underShirt);

  const collar = part(new THREE.CylinderGeometry(0.46, 0.56, 0.18, 16), shirt);
  collar.position.set(0, 1.04, 0);
  torso.add(collar);
  [-0.28, 0.28].forEach(lx => {
    const lapel = part(new THREE.BoxGeometry(0.24, 0.42, 0.12), trimMat);
    lapel.position.set(lx, 0.78, 0.56);
    lapel.rotation.z = lx > 0 ? -0.32 : 0.32;
    torso.add(lapel);
  });

  // Front Zipper / Placket + Chest Pocket + Waist Hem Ribbing
  const zipper = part(new THREE.BoxGeometry(0.08, 1.65, 0.08), mat('#cbd5e1', 0.25, 0.8));
  zipper.position.set(0, -0.08, 0.58);
  torso.add(zipper);
  const chestPocket = part(new THREE.BoxGeometry(0.46, 0.44, 0.08), trimMat);
  chestPocket.position.set(0.54, 0.35, 0.58);
  const waistHem = part(new THREE.BoxGeometry(2.18, 0.18, 1.2), mat(activeShirtCol, 0.75));
  waistHem.position.set(0, -0.94, 0);
  torso.add(chestPocket, waistHem);

  // Leather Belt + Loops + Metallic Buckle
  const belt = part(new THREE.BoxGeometry(2.16, 0.22, 1.18), beltMat);
  belt.position.set(0, -1.04, 0);
  torso.add(belt);
  const buckle = part(new THREE.BoxGeometry(0.42, 0.26, 0.1), buckleMat);
  buckle.position.set(0, 0, 0.58);
  belt.add(buckle);

  // Neck & rounded head + ears
  const neck = part(new THREE.CylinderGeometry(0.32, 0.38, 0.35, 16), skin);
  neck.position.y = 4.18;
  body.add(neck);

  const head = part(new THREE.SphereGeometry(0.68, 24, 20), skin);
  head.scale.set(1.02, 0.98, 0.98);
  head.position.y = 4.82;
  body.add(head);

  [-0.68, 0.68].forEach(ex => {
    const ear = part(new THREE.SphereGeometry(0.16, 12, 12), skin);
    ear.position.set(ex, -0.02, 0);
    head.add(ear);
  });

  const face = new THREE.Mesh(
    new THREE.PlaneGeometry(1.05, 1.05),
    new THREE.MeshBasicMaterial({ map: faceTexture(finalFace, eyeColor), transparent: true }),
  );
  face.position.set(0, 0.02, 0.67);
  head.add(face);

  // 3D Skin & Clothing Pack Details (Armor Plates, Hoods, Core, Backpack, Mythic Regalia)
  if (sk) {
    const gMat = new THREE.MeshStandardMaterial({ color: sk.glow, emissive: sk.glow, emissiveIntensity: 0.75, roughness: 0.2 });
    if (isArmorSkin) {
      // Sculpted 3D Chestplate + Glowing Energy Core
      const chestPlate = part(new THREE.BoxGeometry(1.9, 0.95, 0.22), mat(sk.shirt, 0.2, 0.85));
      chestPlate.position.set(0, 0.35, 0.58);
      const core = part(new THREE.OctahedronGeometry(0.28, 0), gMat);
      core.scale.z = 0.45;
      core.position.set(0, 0.35, 0.7);
      torso.add(chestPlate, core);
    } else if (isHoodieSkin) {
      // 3D Folded Hood behind neck + Drawstrings + Kangaroo Pocket
      const hood = part(new THREE.BoxGeometry(1.38, 0.52, 0.65), shirt);
      hood.position.set(0, 0.92, -0.58);
      hood.rotation.x = 0.22;
      const pocket = part(new THREE.BoxGeometry(1.35, 0.58, 0.14), shirt);
      pocket.position.set(0, -0.52, 0.59);
      torso.add(hood, pocket);
      [-0.22, 0.22].forEach(dx => {
        const stringM = part(new THREE.CylinderGeometry(0.03, 0.03, 0.52, 6), mat('#f8fafc', 0.6));
        stringM.position.set(dx, 0.66, 0.62);
        torso.add(stringM);
      });
    }
    if (equipped.skin === 'skin_ninja') {
      const band = part(new THREE.CylinderGeometry(0.71, 0.71, 0.22, 20), gMat);
      band.position.y = 0.28;
      head.add(band);
    } else if (equipped.skin === 'skin_astronaut') {
      const visor = part(new THREE.SphereGeometry(0.76, 20, 16), new THREE.MeshStandardMaterial({ color: '#facc15', metalness: 0.85, roughness: 0.15, transparent: true, opacity: 0.42 }));
      head.add(visor);
      const pack = part(new THREE.BoxGeometry(1.15, 1.35, 0.55), mat('#cbd5e1', 0.4, 0.3));
      pack.position.set(0, 0.08, -0.78);
      torso.add(pack);
    }
  }

  // Hair / Cap (natural strand-textured, layered real-life styles + Shop & Blitz Steve Harrington Hair)
  const SHOP_HAIR_MAP = {
    hair_steve_harrington: { style: 'steve', color: '#4a2c18' },
    hair_frost_flow: { style: 'wavy', color: '#38bdf8' },
    hair_cyber_mullet: { style: 'wolfcut', color: '#06b6d4' },
    hair_samurai_topknot: { style: 'topknot', color: '#1e293b' },
    hair_neon_waves: { style: 'wavy', color: '#f43f5e' },
    hair_royal_locks: { style: 'curtain', color: '#fbbf24' },
    hair_crimson_wolf: { style: 'wolfcut', color: '#dc2626' },
    hair_shadow_dreads: { style: 'dreads', color: '#18181b' },
    hair_star_spacebuns: { style: 'spacebuns', color: '#7c3aed' },
  };
  const shopHairSpec = SHOP_HAIR_MAP[equipped.hair];
  const effectiveHairStyle = shopHairSpec ? shopHairSpec.style : hairStyle;
  const effectiveHairColor = shopHairSpec ? shopHairSpec.color : hairColor;

  if (effectiveHairStyle !== 'none') {
    const hTex = hairTexture(effectiveHairColor);
    const hairMat = new THREE.MeshStandardMaterial({ map: hTex, roughness: 0.40, metalness: 0.08 });
    const hairHi = new THREE.MeshStandardMaterial({ map: hTex, color: new THREE.Color(effectiveHairColor).offsetHSL(0, 0.02, 0.12), roughness: 0.32, metalness: 0.12 });
    const hairDark = new THREE.MeshStandardMaterial({ map: hTex, color: new THREE.Color(effectiveHairColor).offsetHSL(0, 0.02, -0.14), roughness: 0.54, metalness: 0.04 });
    const addHair = (geo, m, pos = [0, 0, 0], rot = [0, 0, 0], scl = [1, 1, 1]) => {
      const mesh = part(geo, m);
      mesh.position.set(...pos);
      mesh.rotation.set(...rot);
      mesh.scale.set(...scl);
      head.add(mesh);
      return mesh;
    };
    const addCrown = (thetaLen = Math.PI * 0.40, yOff = 0.16, rad = 0.72) => {
      const c = addHair(new THREE.SphereGeometry(rad, 28, 22, 0, Math.PI * 2, 0, Math.min(thetaLen, Math.PI * 0.42)), hairMat, [0, Math.max(0.15, yOff), -0.04], [-0.16, 0, 0], [1.03, 1.0, 1.02]);
      // Subtle natural hair part & back nape coverage (back only, never covers eyes)
      addHair(new THREE.SphereGeometry(rad * 0.94, 22, 14, Math.PI * 0.85, Math.PI * 1.3, Math.PI * 0.36, Math.PI * 0.38), hairDark, [0, -0.02, -0.12], [0.1, 0, 0], [0.99, 1.0, 0.96]);
      return c;
    };

    if (effectiveHairStyle === 'steve') {
      // Steve Harrington (Stranger Things) — Voluminous 80s Feathered Flow!
      addCrown(Math.PI * 0.48, 0.14, 0.74);
      // Tall swept-back & lifted front-top volume (signature Steve poof, eyes 100% clear!)
      addHair(new THREE.SphereGeometry(0.36, 20, 16), hairHi, [0, 0.78, 0.18], [-0.28, 0, 0], [1.48, 0.78, 1.35]);
      addHair(new THREE.SphereGeometry(0.30, 18, 14), hairHi, [-0.18, 0.74, 0.24], [-0.22, -0.22, 0.24], [1.18, 0.65, 1.18]);
      addHair(new THREE.SphereGeometry(0.30, 18, 14), hairHi, [0.18, 0.74, 0.24], [-0.22, 0.22, -0.24], [1.18, 0.65, 1.18]);
      // Feathered 80s side wings framing temples & ears
      for (const s of [-1, 1]) {
        addHair(new THREE.SphereGeometry(0.24, 16, 14), hairMat, [s * 0.64, 0.38, -0.02], [0.18, s * 0.28, s * -0.32], [0.78, 1.45, 1.25]);
        addHair(new THREE.SphereGeometry(0.20, 14, 12), hairDark, [s * 0.66, 0.04, -0.14], [0.22, s * 0.2, s * -0.18], [0.72, 1.35, 1.18]);
      }
      // Full layered 80s back feathering
      addHair(new THREE.SphereGeometry(0.68, 20, 16), hairMat, [0, 0.16, -0.34], [0.22, 0, 0], [1.16, 1.15, 0.88]);
      addHair(new THREE.SphereGeometry(0.56, 18, 14), hairDark, [0, -0.16, -0.44], [0.18, 0, 0], [1.18, 1.05, 0.72]);
    } else if (effectiveHairStyle === 'short') {
      addCrown(Math.PI * 0.45, 0.12, 0.72);
      // High swept forehead-clear fringe (never covers eyes!)
      for (const [fx, fy, fz, rx, ry, rz, sx, sy, sz, m] of [
        [-0.24, 0.65, 0.25, -0.1, -0.25, 0.3, 1.05, 0.32, 0.56, hairHi],
        [0.02, 0.67, 0.27, -0.1, 0.08, -0.1, 1.14, 0.34, 0.58, hairHi],
        [0.24, 0.65, 0.25, -0.1, 0.28, -0.34, 1.02, 0.32, 0.56, hairMat],
        [0, 0.70, 0.10, 0, 0, 0, 1.32, 0.40, 1.10, hairHi],
      ]) {
        addHair(new THREE.SphereGeometry(0.21, 16, 14), m, [fx, fy, fz], [rx, ry, rz], [sx, sy, sz]);
      }
      for (const s of [-1, 1]) {
        addHair(new THREE.SphereGeometry(0.14, 14, 12), hairDark, [s * 0.64, 0.18, 0.04], [0.1, 0, s * 0.14], [0.5, 1.35, 0.9]);
      }
    } else if (effectiveHairStyle === 'fade') {
      addHair(new THREE.SphereGeometry(0.70, 24, 18, 0, Math.PI * 2, 0, Math.PI * 0.38), hairDark, [0, 0.17, -0.04], [-0.14, 0, 0], [1.01, 1, 1.01]);
      addHair(new THREE.BoxGeometry(0.86, 0.28, 0.92), hairHi, [0, 0.74, -0.05], [-0.05, 0, 0], [1, 1, 1]);
      addHair(new THREE.SphereGeometry(0.24, 16, 12), hairHi, [0, 0.74, 0.16], [-0.05, 0, 0], [1.65, 0.38, 0.85]);
    } else if (effectiveHairStyle === 'pompadour') {
      addCrown(Math.PI * 0.44, 0.12, 0.71);
      addHair(new THREE.SphereGeometry(0.32, 18, 14), hairHi, [0, 0.78, 0.18], [-0.24, 0, 0], [1.35, 0.85, 1.45]);
      addHair(new THREE.SphereGeometry(0.24, 16, 12), hairMat, [0, 0.76, -0.20], [-0.15, 0, 0], [1.25, 0.72, 1.25]);
    } else if (effectiveHairStyle === 'spiky') {
      addCrown(Math.PI * 0.46, 0.12, 0.72);
      const locks = [
        [0, 0.78, 0.18, 0.34, 0, 0, 0.16, 0.42, hairHi],
        [-0.22, 0.74, 0.22, 0.36, 0.22, 0.32, 0.15, 0.40, hairMat],
        [0.22, 0.74, 0.22, 0.36, -0.22, -0.32, 0.15, 0.40, hairMat],
        [-0.42, 0.58, 0.12, 0.24, 0.18, 0.62, 0.14, 0.34, hairMat],
        [0.42, 0.58, 0.12, 0.24, -0.18, -0.62, 0.14, 0.34, hairMat],
        [-0.18, 0.74, -0.18, -0.25, 0, 0.28, 0.16, 0.40, hairHi],
        [0.18, 0.74, -0.18, -0.25, 0, -0.28, 0.16, 0.40, hairHi],
        [0, 0.68, -0.38, -0.52, 0, 0, 0.16, 0.38, hairMat],
      ];
      locks.forEach(([x, y, z, rx, ry, rz, r, h, m]) => {
        addHair(new THREE.SphereGeometry(r, 14, 12), m, [x, y, z], [rx, ry, rz], [0.95, h / r * 0.56, 0.85]);
      });
      addHair(new THREE.SphereGeometry(0.14, 12, 10), hairHi, [-0.18, 0.66, 0.26], [-0.1, -0.18, 0.24], [0.95, 0.75, 0.55]);
      addHair(new THREE.SphereGeometry(0.15, 12, 10), hairHi, [0.12, 0.66, 0.27], [-0.1, 0.15, -0.20], [0.95, 0.78, 0.55]);
    } else if (effectiveHairStyle === 'wavy') {
      addCrown(Math.PI * 0.42, 0.16, 0.73);
      addHair(new THREE.SphereGeometry(0.20, 16, 14), hairHi, [-0.26, 0.65, 0.25], [-0.1, -0.28, 0.3], [1.1, 0.34, 0.58]);
      addHair(new THREE.SphereGeometry(0.20, 16, 14), hairHi, [0.26, 0.65, 0.25], [-0.1, 0.28, -0.3], [1.1, 0.34, 0.58]);
      for (const s of [-1, 1]) {
        addHair(new THREE.SphereGeometry(0.26, 16, 14), hairMat, [s * 0.60, 0.18, -0.06], [0.1, 0, s * -0.18], [0.68, 1.65, 1.15]);
        addHair(new THREE.SphereGeometry(0.22, 14, 12), hairDark, [s * 0.64, -0.24, -0.14], [0.12, 0, s * 0.15], [0.72, 1.35, 1.05]);
      }
      addHair(new THREE.SphereGeometry(0.66, 20, 16), hairMat, [0, -0.12, -0.28], [0.14, 0, 0], [1.15, 1.35, 0.8]);
    } else if (effectiveHairStyle === 'curly') {
      addCrown(Math.PI * 0.40, 0.16, 0.73);
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        const rad = i % 2 === 0 ? 0.52 : 0.40;
        const cy = i % 2 === 0 ? 0.68 : 0.78;
        addHair(new THREE.SphereGeometry(0.20, 12, 10), i % 3 === 0 ? hairHi : hairMat, [Math.cos(a) * rad, cy, Math.sin(a) * rad * 0.75 - 0.14]);
      }
      addHair(new THREE.SphereGeometry(0.24, 14, 12), hairHi, [0, 0.82, 0.02], [0, 0, 0], [1.2, 0.82, 1.05]);
    } else if (effectiveHairStyle === 'afro') {
      addHair(new THREE.SphereGeometry(0.94, 26, 20), hairMat, [0, 0.48, -0.22], [0, 0, 0], [1.08, 0.92, 0.96]);
      addHair(new THREE.SphereGeometry(0.62, 18, 14), hairHi, [0, 0.90, -0.14], [0, 0, 0], [1.2, 0.62, 1.04]);
    } else if (effectiveHairStyle === 'mohawk') {
      addHair(new THREE.SphereGeometry(0.70, 22, 16, 0, Math.PI * 2, 0, Math.PI * 0.40), hairDark, [0, 0.16, -0.04], [-0.14, 0, 0], [1.01, 0.99, 1.0]);
      const fins = [
        [0, 0.66, 0.40, 0.42, 0.16, 0.34, hairHi],
        [0, 0.76, 0.22, 0.22, 0.17, 0.42, hairHi],
        [0, 0.82, 0.04, 0.02, 0.18, 0.46, hairMat],
        [0, 0.78, -0.18, -0.22, 0.17, 0.42, hairMat],
        [0, 0.68, -0.38, -0.50, 0.15, 0.38, hairDark],
      ];
      fins.forEach(([x, y, z, rx, r, h, m]) => {
        addHair(new THREE.SphereGeometry(r, 14, 12), m, [x, y, z], [rx, 0, 0], [0.62, h / r * 0.6, 1.3]);
      });
    } else if (effectiveHairStyle === 'cap') {
      const capMat = mat('#ef4444', 0.65);
      const capTrim = mat('#dc2626', 0.65);
      addHair(new THREE.SphereGeometry(0.74, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.48), capMat, [0, 0.12, 0], [0, 0, 0], [1.02, 1, 1.02]);
      addHair(new THREE.SphereGeometry(0.08, 12, 10), capTrim, [0, 0.84, 0]);
      addHair(new THREE.CylinderGeometry(0.62, 0.68, 0.07, 20, 1, false, -Math.PI * 0.42, Math.PI * 0.84), capTrim, [0, 0.24, 0.34], [0.06, 0, 0], [1.02, 1, 1.25]);
    } else if (effectiveHairStyle === 'bob') {
      addCrown(Math.PI * 0.42, 0.16, 0.74);
      addHair(new THREE.SphereGeometry(0.20, 16, 14), hairHi, [-0.24, 0.65, 0.25], [-0.1, -0.25, 0.28], [1.1, 0.34, 0.56]);
      addHair(new THREE.SphereGeometry(0.20, 16, 14), hairHi, [0.24, 0.65, 0.25], [-0.1, 0.25, -0.28], [1.1, 0.34, 0.56]);
      for (const s of [-1, 1]) {
        addHair(new THREE.SphereGeometry(0.32, 18, 14), hairMat, [s * 0.60, -0.04, -0.08], [0.05, 0, s * -0.14], [0.64, 1.55, 1.18]);
      }
      addHair(new THREE.SphereGeometry(0.66, 22, 16), hairMat, [0, -0.08, -0.28], [0.12, 0, 0], [1.14, 1.15, 0.85]);
    } else if (effectiveHairStyle === 'long') {
      addCrown(Math.PI * 0.42, 0.16, 0.74);
      addHair(new THREE.SphereGeometry(0.20, 16, 14), hairHi, [-0.24, 0.65, 0.25], [-0.1, -0.25, 0.3], [1.12, 0.34, 0.56]);
      addHair(new THREE.SphereGeometry(0.20, 16, 14), hairHi, [0.24, 0.65, 0.25], [-0.1, 0.25, -0.3], [1.12, 0.34, 0.56]);
      addHair(new THREE.SphereGeometry(0.68, 22, 18), hairMat, [0, -0.15, -0.32], [0.16, 0, 0], [1.12, 1.45, 0.75]);
      addHair(new THREE.SphereGeometry(0.58, 20, 16), hairDark, [0, -0.78, -0.46], [0.12, 0, 0], [1.20, 1.35, 0.62]);
      for (const s of [-1, 1]) {
        addHair(new THREE.CapsuleGeometry ? new THREE.CapsuleGeometry(0.16, 0.85, 8, 12) : new THREE.CylinderGeometry(0.16, 0.12, 1.1, 12), hairMat, [s * 0.64, -0.28, 0.04], [0.08, 0, s * -0.08], [0.85, 1, 1.02]);
      }
    } else if (effectiveHairStyle === 'braids') {
      addCrown(Math.PI * 0.42, 0.16, 0.73);
      addHair(new THREE.SphereGeometry(0.19, 14, 12), hairHi, [-0.22, 0.65, 0.25], [-0.1, -0.25, 0.25], [1.08, 0.32, 0.54]);
      addHair(new THREE.SphereGeometry(0.19, 14, 12), hairHi, [0.22, 0.65, 0.25], [-0.1, 0.25, -0.25], [1.08, 0.32, 0.54]);
      for (const s of [-1, 1]) {
        for (let b = 0; b < 5; b++) {
          addHair(new THREE.SphereGeometry(0.14 - b * 0.012, 12, 10), b % 2 === 0 ? hairMat : hairDark, [s * 0.68, 0.14 - b * 0.22, -0.10 - b * 0.03]);
        }
      }
    } else if (effectiveHairStyle === 'ponytail') {
      addCrown(Math.PI * 0.42, 0.16, 0.73);
      addHair(new THREE.SphereGeometry(0.20, 16, 14), hairHi, [-0.20, 0.65, 0.25], [-0.1, -0.2, 0.25], [1.14, 0.34, 0.56]);
      addHair(new THREE.SphereGeometry(0.18, 16, 14), hairMat, [0.24, 0.64, 0.24], [-0.1, 0.3, -0.35], [1.02, 0.32, 0.54]);
      addHair(new THREE.TorusGeometry(0.18, 0.065, 10, 18), mat('#ec4899', 0.45, 0.15), [0, 0.26, -0.72], [0.25, 0, 0]);
      addHair(new THREE.SphereGeometry(0.24, 16, 14), hairHi, [0, 0.16, -0.92], [0.45, 0, 0], [0.95, 1.55, 0.95]);
      addHair(new THREE.SphereGeometry(0.20, 14, 12), hairMat, [0, -0.42, -1.04], [0.12, 0, 0], [0.85, 2.2, 0.85]);
    } else if (effectiveHairStyle === 'pigtails') {
      addCrown(Math.PI * 0.42, 0.16, 0.73);
      addHair(new THREE.SphereGeometry(0.19, 16, 14), hairHi, [-0.22, 0.65, 0.25], [-0.1, -0.25, 0.28], [1.08, 0.34, 0.56]);
      addHair(new THREE.SphereGeometry(0.19, 16, 14), hairHi, [0.22, 0.65, 0.25], [-0.1, 0.25, -0.28], [1.08, 0.34, 0.56]);
      const tieMat = mat('#ec4899', 0.45, 0.15);
      for (const s of [-1, 1]) {
        addHair(new THREE.TorusGeometry(0.15, 0.055, 10, 16), tieMat, [s * 0.74, 0.24, -0.10], [0, Math.PI / 2, s * 0.2]);
        addHair(new THREE.SphereGeometry(0.22, 14, 12), hairHi, [s * 0.88, 0.12, -0.14], [0, 0, s * -0.45], [0.9, 1.35, 0.9]);
        addHair(new THREE.SphereGeometry(0.18, 14, 12), hairMat, [s * 0.96, -0.34, -0.16], [0, 0, s * -0.15], [0.82, 2.1, 0.82]);
      }
    } else if (effectiveHairStyle === 'bun') {
      addCrown(Math.PI * 0.42, 0.16, 0.73);
      addHair(new THREE.SphereGeometry(0.19, 16, 14), hairHi, [-0.20, 0.65, 0.25], [-0.1, -0.2, 0.25], [1.08, 0.32, 0.56]);
      addHair(new THREE.SphereGeometry(0.19, 16, 14), hairHi, [0.20, 0.65, 0.25], [-0.1, 0.2, -0.25], [1.08, 0.32, 0.56]);
      addHair(new THREE.TorusGeometry(0.24, 0.06, 10, 18), mat('#f43f5e', 0.45, 0.15), [0, 0.68, -0.18], [Math.PI / 2 - 0.22, 0, 0]);
      addHair(new THREE.SphereGeometry(0.36, 18, 16), hairHi, [0, 0.84, -0.22], [-0.22, 0, 0], [1.12, 0.82, 1.12]);
      addHair(new THREE.TorusGeometry(0.26, 0.07, 10, 18), hairMat, [0, 0.80, -0.21], [Math.PI / 2 - 0.22, 0, 0]);
    } else if (effectiveHairStyle === 'undercut') {
      addHair(new THREE.SphereGeometry(0.70, 22, 16, 0, Math.PI * 2, 0, Math.PI * 0.42), hairDark, [0, 0.14, -0.02], [0.12, 0, 0], [1.01, 1, 1.01]);
      addHair(new THREE.SphereGeometry(0.28, 16, 14), hairHi, [-0.14, 0.74, 0.10], [0.12, 0, 0.32], [1.38, 0.55, 1.25]);
    } else if (effectiveHairStyle === 'curtain') {
      addCrown(Math.PI * 0.42, 0.16, 0.73);
      for (const s of [-1, 1]) {
        addHair(new THREE.SphereGeometry(0.22, 16, 14), hairHi, [s * 0.48, 0.62, 0.22], [0.1, s * 0.2, s * -0.45], [0.8, 1.1, 0.65]);
      }
    } else if (effectiveHairStyle === 'wolfcut') {
      addCrown(Math.PI * 0.42, 0.16, 0.73);
      addHair(new THREE.SphereGeometry(0.20, 16, 14), hairHi, [-0.22, 0.65, 0.25], [-0.1, -0.22, 0.26], [1.1, 0.34, 0.56]);
      addHair(new THREE.SphereGeometry(0.20, 16, 14), hairHi, [0.22, 0.65, 0.25], [-0.1, 0.22, -0.26], [1.1, 0.34, 0.56]);
      addHair(new THREE.SphereGeometry(0.66, 20, 16), hairMat, [0, -0.14, -0.34], [0.18, 0, 0], [1.18, 1.55, 0.78]);
      addHair(new THREE.SphereGeometry(0.54, 18, 14), hairDark, [0, -0.68, -0.48], [0.12, 0, 0], [1.24, 1.2, 0.6]);
    } else if (effectiveHairStyle === 'dreads') {
      addCrown(Math.PI * 0.40, 0.16, 0.72);
      for (let i = 0; i < 9; i++) {
        const a = Math.PI * 1.05 + (i / 8) * Math.PI * 0.9;
        addHair(new THREE.CylinderGeometry(0.085, 0.075, 1.05, 8), i % 2 === 0 ? hairMat : hairDark, [Math.cos(a) * 0.66, -0.05, Math.sin(a) * 0.62 - 0.12], [0.1, 0, Math.cos(a) * -0.14]);
      }
    } else if (effectiveHairStyle === 'spacebuns') {
      addCrown(Math.PI * 0.42, 0.16, 0.73);
      for (const s of [-1, 1]) {
        addHair(new THREE.SphereGeometry(0.32, 16, 14), hairHi, [s * 0.62, 0.72, -0.08]);
        addHair(new THREE.TorusGeometry(0.24, 0.05, 8, 16), mat('#38bdf8', 0.4), [s * 0.56, 0.64, -0.06], [0, Math.PI / 2, s * -0.6]);
      }
    } else if (effectiveHairStyle === 'topknot') {
      addHair(new THREE.SphereGeometry(0.71, 22, 16, 0, Math.PI * 2, 0, Math.PI * 0.38), hairDark, [0, 0.17, -0.04], [-0.14, 0, 0], [1.01, 1, 1.01]);
      addHair(new THREE.TorusGeometry(0.16, 0.055, 8, 16), mat('#ef4444', 0.4), [0, 0.80, -0.14], [Math.PI / 2, 0, 0]);
      addHair(new THREE.SphereGeometry(0.22, 14, 12), hairHi, [0, 0.96, -0.18], [-0.25, 0, 0], [0.85, 1.45, 0.85]);
    }
  }

  // Marketplace Hat Accessories
  if (equipped.hat === 'crown' || equipped.hat === 'mythic_blitz_crown' || String(equipped.hat || '').includes('crown') || String(equipped.hat || '').includes('tiara')) {
    const isMythicCrown = equipped.hat === 'mythic_blitz_crown';
    const gold = mat(isMythicCrown ? '#fde047' : '#fbbf24', 0.15, 0.92);
    const velvet = mat(isMythicCrown ? '#0284c7' : '#991b1b', 0.75, 0.1);
    const band = part(new THREE.CylinderGeometry(0.58, 0.54, 0.28, 20), gold);
    band.position.y = 0.78;
    const cushion = part(new THREE.CylinderGeometry(0.46, 0.46, 0.22, 16), velvet);
    cushion.position.y = 0.82;
    head.add(band, cushion);
    if (isMythicCrown) {
      const halo = part(new THREE.TorusGeometry(0.78, 0.045, 10, 28), new THREE.MeshStandardMaterial({ color: '#38bdf8', emissive: '#00f3ff', emissiveIntensity: 0.95 }));
      halo.rotation.x = Math.PI / 2;
      halo.position.y = 1.48;
      head.add(halo);
    }
    const gemColors = ['#ef4444', '#3b82f6', '#22c55e', '#a855f7', '#06b6d4'];
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      const pt = part(new THREE.ConeGeometry(0.14, 0.38, 6), gold);
      pt.position.set(Math.cos(a) * 0.44, 1.04, Math.sin(a) * 0.44);
      const orb = part(new THREE.SphereGeometry(0.06, 8, 8), gold);
      orb.position.set(Math.cos(a) * 0.44, 1.24, Math.sin(a) * 0.44);
      const gem = part(new THREE.OctahedronGeometry(0.075, 0), new THREE.MeshStandardMaterial({ color: gemColors[i], emissive: gemColors[i], emissiveIntensity: 0.4, roughness: 0.15, metalness: 0.3 }));
      gem.position.set(Math.cos(a) * 0.58, 0.78, Math.sin(a) * 0.58);
      head.add(pt, orb, gem);
    }
  } else if (equipped.hat === 'wizard') {
    const wiz = mat('#5b21b6', 0.75);
    const brim = part(new THREE.CylinderGeometry(1.1, 1.12, 0.09, 24), wiz);
    brim.position.y = 0.66;
    const ribbon = part(new THREE.CylinderGeometry(0.64, 0.66, 0.14, 20), mat('#fbbf24', 0.25, 0.8));
    ribbon.position.y = 0.75;
    const cone = part(new THREE.ConeGeometry(0.62, 1.1, 20), wiz);
    cone.position.y = 1.25;
    const tip = part(new THREE.ConeGeometry(0.22, 0.55, 14), wiz);
    tip.position.set(0.14, 1.82, -0.08);
    tip.rotation.z = -0.35;
    const star = part(new THREE.OctahedronGeometry(0.12, 0), new THREE.MeshStandardMaterial({ color: '#fde047', emissive: '#eab308', emissiveIntensity: 0.5 }));
    star.position.set(0, 0.78, 0.65);
    head.add(brim, ribbon, cone, tip, star);
  } else if (equipped.hat === 'headphones') {
    const band = part(new THREE.TorusGeometry(0.76, 0.075, 12, 28, Math.PI), mat('#0ea5e9', 0.25, 0.6));
    band.position.y = 0.12;
    const padBand = part(new THREE.TorusGeometry(0.71, 0.05, 8, 24, Math.PI), mat('#0f172a', 0.7));
    padBand.position.y = 0.12;
    head.add(band, padBand);
    [-0.76, 0.76].forEach((ex, idx) => {
      const cushion = part(new THREE.CylinderGeometry(0.27, 0.27, 0.12, 18), mat('#0f172a', 0.8));
      cushion.rotation.z = Math.PI / 2;
      cushion.position.set(ex * 0.94, 0.02, 0);
      const cup = part(new THREE.CylinderGeometry(0.24, 0.22, 0.16, 18), mat('#1e293b', 0.3, 0.7));
      cup.rotation.z = Math.PI / 2;
      cup.position.set(ex * 1.03, 0.02, 0);
      const led = part(new THREE.TorusGeometry(0.17, 0.03, 8, 18), new THREE.MeshStandardMaterial({ color: '#38bdf8', emissive: '#0ea5e9', emissiveIntensity: 0.85 }));
      led.rotation.y = Math.PI / 2;
      led.position.set(ex * 1.12, 0.02, 0);
      head.add(cushion, cup, led);
      if (idx === 0) {
        const micArm = part(new THREE.CylinderGeometry(0.025, 0.025, 0.52, 8), mat('#475569', 0.4, 0.6));
        micArm.rotation.x = Math.PI / 2.3;
        micArm.position.set(-0.74, -0.14, 0.28);
        head.add(micArm);
      }
    });
  } else if (equipped.hat === 'tophat') {
    const blk = mat('#111827', 0.55);
    const brim = part(new THREE.CylinderGeometry(0.94, 0.94, 0.08, 24), blk);
    brim.position.y = 0.66;
    const band = part(new THREE.CylinderGeometry(0.55, 0.54, 0.16, 22), mat('#dc2626', 0.45));
    band.position.y = 0.78;
    const top = part(new THREE.CylinderGeometry(0.58, 0.53, 0.92, 22), blk);
    top.position.y = 1.14;
    head.add(brim, band, top);
  } else if (equipped.hat === 'viking') {
    const helm = part(new THREE.SphereGeometry(0.76, 22, 14, 0, Math.PI * 2, 0, Math.PI * 0.52), mat('#94a3b8', 0.25, 0.8));
    helm.position.y = 0.1;
    const rim = part(new THREE.CylinderGeometry(0.77, 0.77, 0.12, 22), mat('#fbbf24', 0.25, 0.8));
    rim.position.y = 0.14;
    const nose = part(new THREE.BoxGeometry(0.12, 0.34, 0.1), mat('#64748b', 0.3, 0.8));
    nose.position.set(0, -0.02, 0.74);
    head.add(helm, rim, nose);
    [-1, 1].forEach(dir => {
      const baseH = part(new THREE.CylinderGeometry(0.14, 0.17, 0.26, 12), mat('#475569', 0.3, 0.7));
      baseH.position.set(dir * 0.72, 0.34, 0);
      baseH.rotation.z = dir * -0.9;
      const horn = part(new THREE.ConeGeometry(0.13, 0.68, 12), mat('#fef3c7', 0.4));
      horn.position.set(dir * 0.9, 0.54, 0);
      horn.rotation.z = dir * -0.55;
      head.add(baseH, horn);
    });
  } else if (equipped.hat === 'ninja_mask') {
    const hood = part(new THREE.SphereGeometry(0.74, 20, 16), mat('#18181b', 0.75));
    hood.position.y = 0.04;
    const band = part(new THREE.CylinderGeometry(0.75, 0.75, 0.18, 20), new THREE.MeshStandardMaterial({ color: '#ef4444', emissive: '#ef4444', emissiveIntensity: 0.45, roughness: 0.4 }));
    band.position.y = 0.26;
    head.add(hood, band);
  } else if (equipped.hat) {
    // Detailed helmet/cap for all generated shop hats
    const capCol = String(equipped.hat).includes('solar') ? '#f59e0b' : String(equipped.hat).includes('frost') ? '#38bdf8' : String(equipped.hat).includes('dragon') ? '#dc2626' : '#334155';
    const dome = part(new THREE.SphereGeometry(0.75, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.55), mat(capCol, 0.35, 0.6));
    dome.position.y = 0.12;
    const visorBrim = part(new THREE.BoxGeometry(1.12, 0.09, 0.58), mat('#0f172a', 0.4, 0.5));
    visorBrim.position.set(0, 0.28, 0.68);
    const crest = part(new THREE.BoxGeometry(0.18, 0.22, 0.9), new THREE.MeshStandardMaterial({ color: '#fde047', emissive: '#eab308', emissiveIntensity: 0.3, metalness: 0.7, roughness: 0.2 }));
    crest.position.set(0, 0.84, -0.05);
    head.add(dome, visorBrim, crest);
  }

  // Marketplace Face Accessories (distinct 3D meshes per item)
  if (equipped.face === 'shades') {
    const frameMat = mat('#0f172a', 0.2, 0.75);
    const lensMat = new THREE.MeshStandardMaterial({ color: '#020617', roughness: 0.08, metalness: 0.9 });
    const bridge = part(new THREE.BoxGeometry(0.24, 0.06, 0.08), frameMat);
    bridge.position.set(0, 0.15, 0.72);
    head.add(bridge);
    [-0.27, 0.27].forEach(lx => {
      const frame = part(new THREE.BoxGeometry(0.46, 0.28, 0.07), frameMat);
      frame.position.set(lx, 0.11, 0.71);
      const lens = part(new THREE.BoxGeometry(0.38, 0.2, 0.085), lensMat);
      lens.position.set(lx, 0.11, 0.72);
      const rivet = part(new THREE.BoxGeometry(0.05, 0.05, 0.09), mat('#e2e8f0', 0.2, 0.85));
      rivet.position.set(lx > 0 ? 0.46 : -0.46, 0.17, 0.72);
      const arm = part(new THREE.BoxGeometry(0.06, 0.06, 0.6), frameMat);
      arm.position.set(lx > 0 ? 0.56 : -0.56, 0.14, 0.42);
      head.add(frame, lens, rivet, arm);
    });
  } else if (equipped.face === 'cyber_visor' || String(equipped.face || '').startsWith('face_')) {
    const visorMat = new THREE.MeshStandardMaterial({
      color: '#00a2ff', roughness: 0.1, metalness: 0.8,
      emissive: new THREE.Color('#00a2ff'), emissiveIntensity: 0.7,
    });
    const housing = part(new THREE.BoxGeometry(1.24, 0.34, 0.14), mat('#0f172a', 0.35, 0.7));
    housing.position.set(0, 0.11, 0.67);
    const visor = part(new THREE.BoxGeometry(1.14, 0.22, 0.16), visorMat);
    visor.position.set(0, 0.11, 0.71);
    const mountMat = mat('#1e293b', 0.35, 0.7);
    [-0.64, 0.64].forEach((mx, idx) => {
      const mount = part(new THREE.CylinderGeometry(0.12, 0.12, 0.16, 14), mountMat);
      mount.rotation.z = Math.PI / 2;
      mount.position.set(mx, 0.11, 0.38);
      head.add(mount);
      if (idx === 1) {
        const ant = part(new THREE.CylinderGeometry(0.025, 0.025, 0.42, 8), visorMat);
        ant.position.set(0.68, 0.32, 0.34);
        head.add(ant);
      }
    });
    head.add(housing, visor);
  } else if (equipped.face === 'star_glasses') {
    const goldFrame = new THREE.MeshStandardMaterial({ color: '#facc15', roughness: 0.2, metalness: 0.75, emissive: new THREE.Color('#eab308'), emissiveIntensity: 0.25 });
    const innerTint = new THREE.MeshStandardMaterial({ color: '#f43f5e', roughness: 0.1, metalness: 0.5, emissive: '#e11d48', emissiveIntensity: 0.25 });
    const bridge = part(new THREE.BoxGeometry(0.22, 0.05, 0.07), goldFrame);
    bridge.position.set(0, 0.12, 0.72);
    head.add(bridge);
    [-0.28, 0.28].forEach(sx => {
      const s1 = part(new THREE.BoxGeometry(0.34, 0.34, 0.07), goldFrame);
      s1.position.set(sx, 0.11, 0.72);
      const s2 = part(new THREE.BoxGeometry(0.34, 0.34, 0.07), goldFrame);
      s2.position.set(sx, 0.11, 0.72);
      s2.rotation.z = Math.PI / 4;
      const center = part(new THREE.BoxGeometry(0.2, 0.2, 0.085), innerTint);
      center.position.set(sx, 0.11, 0.72);
      head.add(s1, s2, center);
    });
  }

  // Marketplace Back Gear
  if (equipped.back === 'jetpack' || String(equipped.back || '').includes('thruster')) {
    const bodyJ = mat('#cbd5e1', 0.28, 0.75);
    const darkMetal = mat('#1e293b', 0.35, 0.7);
    const packCore = part(new THREE.BoxGeometry(0.68, 1.0, 0.36), darkMetal);
    packCore.position.set(0, 0.08, -0.66);
    torso.add(packCore);
    [-0.38, 0.38].forEach(tx => {
      const tank = part(new THREE.CylinderGeometry(0.25, 0.25, 1.32, 16), bodyJ);
      tank.position.set(tx, 0.06, -0.78);
      const cap = part(new THREE.SphereGeometry(0.25, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.5), mat('#ef4444', 0.35, 0.5));
      cap.position.set(tx, 0.72, -0.78);
      const ring = part(new THREE.CylinderGeometry(0.27, 0.27, 0.1, 16), darkMetal);
      ring.position.set(tx, 0.15, -0.78);
      const nozzle = part(new THREE.CylinderGeometry(0.16, 0.22, 0.22, 14), darkMetal);
      nozzle.position.set(tx, -0.68, -0.78);
      const flameOuter = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.55, 10), new THREE.MeshBasicMaterial({ color: 0xf97316 }));
      flameOuter.rotation.x = Math.PI;
      flameOuter.position.set(tx, -0.98, -0.78);
      const flameInner = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.34, 8), new THREE.MeshBasicMaterial({ color: 0xfef08a }));
      flameInner.rotation.x = Math.PI;
      flameInner.position.set(tx, -0.92, -0.78);
      torso.add(tank, cap, ring, nozzle, flameOuter, flameInner);
    });
  } else if (equipped.back === 'wings' || String(equipped.back || '').includes('wings')) {
    const isMythicW = equipped.back === 'mythic_blitz_wings';
    const isDark = String(equipped.back || '').includes('shadow') || String(equipped.back || '').includes('galaxy');
    const wMat = isMythicW
      ? new THREE.MeshStandardMaterial({ color: '#38bdf8', emissive: '#0284c7', emissiveIntensity: 0.45, roughness: 0.2, metalness: 0.5 })
      : mat(isDark ? '#312e81' : '#f8fafc', 0.35, 0.2);
    const trimMat = mat(isMythicW ? '#fde047' : '#fbbf24', 0.2, 0.88);
    [-1, 1].forEach(dir => {
      const upper = part(new THREE.BoxGeometry(1.65, 0.55, 0.14), wMat);
      upper.position.set(dir * 1.15, 0.68, -0.68);
      upper.rotation.y = dir * -0.35;
      upper.rotation.z = dir * 0.32;
      const mid = part(new THREE.BoxGeometry(1.35, 0.45, 0.12), wMat);
      mid.position.set(dir * 0.98, 0.24, -0.66);
      mid.rotation.y = dir * -0.32;
      mid.rotation.z = dir * 0.12;
      const lower = part(new THREE.BoxGeometry(1.0, 0.38, 0.1), wMat);
      lower.position.set(dir * 0.78, -0.16, -0.64);
      lower.rotation.y = dir * -0.28;
      lower.rotation.z = dir * -0.1;
      const spar = part(new THREE.BoxGeometry(1.55, 0.12, 0.16), trimMat);
      spar.position.set(dir * 1.08, 0.86, -0.68);
      spar.rotation.y = dir * -0.35;
      spar.rotation.z = dir * 0.32;
      torso.add(upper, mid, lower, spar);
    });
  } else if (equipped.back === 'cape' || equipped.back === 'cape_squad' || String(equipped.back || '').startsWith('back_')) {
    const capeCol = equipped.back === 'cape_squad' ? '#06b6d4' : '#dc2626';
    const cape = part(new THREE.BoxGeometry(1.9, 2.55, 0.1), mat(capeCol, 0.65));
    cape.position.set(0, -0.3, -0.62);
    cape.rotation.x = 0.12;
    const emblem = part(new THREE.OctahedronGeometry(0.28, 0), mat('#fbbf24', 0.25, 0.8));
    emblem.scale.z = 0.3;
    emblem.position.set(0, 0.15, -0.71);
    emblem.rotation.x = 0.12;
    torso.add(cape, emblem);
    [-0.78, 0.78].forEach(cx => {
      const clasp = part(new THREE.SphereGeometry(0.16, 10, 10), mat('#fbbf24', 0.2, 0.85));
      clasp.position.set(cx, 0.95, -0.45);
      torso.add(clasp);
    });
  }

  // Marketplace Aura
  let auraRing = null;
  const auraColors = { gold_aura: 0xfacc15, cyber_aura: 0x00a2ff, ice_aura: 0x38bdf8, aura_hypernova: 0xe879f9, mythic_blitz_aura: 0xfde047 };
  const auraCol = auraColors[equipped.aura] || (String(equipped.aura || '').startsWith('aura_') ? 0x38bdf8 : null);
  if (auraCol) {
    auraRing = new THREE.Group();
    const innerR = new THREE.Mesh(
      new THREE.RingGeometry(1.45, 1.75, 36),
      new THREE.MeshBasicMaterial({ color: auraCol, side: THREE.DoubleSide, transparent: true, opacity: 0.72 }),
    );
    innerR.rotation.x = -Math.PI / 2;
    const outerR = new THREE.Mesh(
      new THREE.RingGeometry(1.95, 2.25, 36),
      new THREE.MeshBasicMaterial({ color: auraCol, side: THREE.DoubleSide, transparent: true, opacity: 0.32 }),
    );
    outerR.rotation.x = -Math.PI / 2;
    auraRing.add(innerR, outerR);
    auraRing.position.y = 0.12;
    group.add(auraRing);
  }

  // Marketplace 3D Floating Pet
  let petGroup = null;
  let petWings = [];
  if (equipped.pet) {
    petGroup = new THREE.Group();
    const pid = equipped.pet;
    const bodyCol = pid === 'pet_dragon' ? '#dc2626' : pid === 'pet_owl' ? '#6d28d9' : pid === 'pet_phoenix' ? '#f59e0b' : pid === 'pet_galaxy_fox' ? '#7c3aed' : '#eab308';
    const accentCol = pid === 'pet_dragon' ? '#fb923c' : pid === 'pet_owl' ? '#22d3ee' : pid === 'pet_phoenix' ? '#38bdf8' : pid === 'pet_galaxy_fox' ? '#e879f9' : '#78350f';
    const pBody = part(new THREE.BoxGeometry(0.85, 0.72, 0.95), mat(bodyCol, 0.45));
    const pHead = part(new THREE.BoxGeometry(0.72, 0.65, 0.72), mat(bodyCol, 0.45));
    pHead.position.set(0, 0.42, 0.35);
    const pEyeMat = new THREE.MeshBasicMaterial({ color: pid === 'pet_puppy' ? '#111827' : accentCol });
    [-0.18, 0.18].forEach(ex => {
      const eye = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 0.08), pEyeMat);
      eye.position.set(ex, 0.46, 0.72);
      petGroup.add(eye);
    });
    if (pid === 'pet_puppy') {
      [-0.36, 0.36].forEach(ex => {
        const ear = part(new THREE.BoxGeometry(0.18, 0.38, 0.25), mat(accentCol, 0.6));
        ear.position.set(ex, 0.55, 0.32);
        petGroup.add(ear);
      });
      const tail = part(new THREE.BoxGeometry(0.18, 0.18, 0.42), mat(accentCol, 0.6));
      tail.position.set(0, 0.18, -0.58);
      tail.rotation.x = 0.5;
      petGroup.add(tail);
    } else {
      const wMat = new THREE.MeshStandardMaterial({ color: accentCol, emissive: accentCol, emissiveIntensity: 0.35, roughness: 0.35 });
      [-1, 1].forEach(dir => {
        const wing = part(new THREE.BoxGeometry(0.68, 0.12, 0.45), wMat);
        wing.position.set(dir * 0.7, 0.12, 0);
        petGroup.add(wing);
        petWings.push({ mesh: wing, dir });
      });
    }
    petGroup.add(pBody, pHead);
    petGroup.position.set(-2.1, 3.8, -0.4);
    group.add(petGroup);
  }

  // Arms (skin inner arm + layered 3D sleeve/jacket + cuff + shoulder pauldron + wrist band)
  function makeArm(x) {
    const pivot = new THREE.Group();
    pivot.position.set(x, 3.92, 0);
    const forearm = part(new THREE.BoxGeometry(0.7, 1.55, 0.74), skin);
    forearm.position.y = -0.82;
    const sleeveLen = (isHoodieSkin || isArmorSkin) ? 1.38 : 0.86;
    const sleeve = part(new THREE.BoxGeometry(0.88, sleeveLen, 0.94), shirt);
    sleeve.position.y = -sleeveLen * 0.5 + 0.06;
    const cuff = part(new THREE.BoxGeometry(0.92, 0.16, 0.98), trimMat);
    cuff.position.y = -sleeveLen + 0.06;
    const hand = part(new THREE.SphereGeometry(0.36, 14, 12), skin);
    hand.position.y = -1.68;
    pivot.add(forearm, sleeve, cuff, hand);
    if (isArmorSkin) {
      const pauldron = part(new THREE.BoxGeometry(1.04, 0.48, 1.08), mat(activeShirtCol, 0.2, 0.85));
      pauldron.position.y = 0.02;
      const trim = part(new THREE.BoxGeometry(1.08, 0.12, 1.12), trimMat);
      trim.position.y = -0.18;
      pivot.add(pauldron, trim);
    }
    body.add(pivot);
    return pivot;
  }
  const armL = makeArm(-1.48);
  const armR = makeArm(1.48);

  // Tiki Drink Cup for Cheers/Drink Emote
  const drinkGroup = new THREE.Group();
  drinkGroup.position.set(0, -1.72, 0.34);
  drinkGroup.rotation.x = Math.PI / 2;
  drinkGroup.visible = false;
  const cupBody = part(new THREE.CylinderGeometry(0.3, 0.22, 0.68, 12), mat('#e0f2fe', 0.2, 0.1));
  const smoothie = part(new THREE.CylinderGeometry(0.26, 0.19, 0.52, 12), new THREE.MeshStandardMaterial({ color: '#fb7185', emissive: '#f43f5e', emissiveIntensity: 0.25, roughness: 0.35 }));
  smoothie.position.y = 0.04;
  const straw = part(new THREE.CylinderGeometry(0.035, 0.035, 0.65, 8), mat('#fde047', 0.3));
  straw.position.set(0.08, 0.42, 0);
  straw.rotation.z = -0.25;
  const lime = part(new THREE.TorusGeometry(0.12, 0.035, 6, 12), mat('#4ade80', 0.4));
  lime.position.set(-0.24, 0.34, 0);
  const umbStick = part(new THREE.CylinderGeometry(0.02, 0.02, 0.48, 6), mat('#fef3c7', 0.5));
  umbStick.position.set(-0.08, 0.44, 0.06);
  umbStick.rotation.z = 0.22;
  const umbTop = part(new THREE.ConeGeometry(0.24, 0.16, 8), mat('#ec4899', 0.4));
  umbTop.position.set(-0.14, 0.66, 0.06);
  umbTop.rotation.z = 0.22;
  drinkGroup.add(cupBody, smoothie, straw, lime, umbStick, umbTop);
  armR.add(drinkGroup);

  // Equipped 3D Weapon in Right Hand
  const weaponGroup = new THREE.Group();
  weaponGroup.position.set(0, -1.7, 0.25);
  weaponGroup.rotation.x = Math.PI / 2;
  armR.add(weaponGroup);
  const wId = equipped.weapon;
  if (wId === 'wooden_sword' || wId === 'blaze_blade' || (wId && !wId.includes('blaster') && !wId.includes('gun') && !wId.includes('rifle') && !wId.includes('hammer') && !wId.includes('mace'))) {
    const isBlaze = wId === 'blaze_blade' || String(wId).includes('crimson') || String(wId).includes('solar');
    const hilt = part(new THREE.CylinderGeometry(0.085, 0.085, 0.72, 10), mat('#451a03', 0.75));
    const pommel = part(new THREE.SphereGeometry(0.13, 10, 10), mat(isBlaze ? '#fbbf24' : '#94a3b8', 0.25, 0.8));
    pommel.position.y = -0.38;
    const guard = part(new THREE.BoxGeometry(0.82, 0.14, 0.22), mat(isBlaze ? '#fbbf24' : '#94a3b8', 0.25, 0.8));
    guard.position.y = 0.36;
    const bladeMat = isBlaze
      ? new THREE.MeshStandardMaterial({ color: '#f97316', emissive: '#ef4444', emissiveIntensity: 0.65, metalness: 0.6, roughness: 0.2 })
      : mat(wId === 'wooden_sword' ? '#a16207' : '#cbd5e1', wId === 'wooden_sword' ? 0.75 : 0.2, wId === 'wooden_sword' ? 0.1 : 0.85);
    const blade = part(new THREE.BoxGeometry(0.24, 1.95, 0.08), bladeMat);
    blade.position.y = 1.4;
    const tip = part(new THREE.ConeGeometry(0.14, 0.42, 4), bladeMat);
    tip.rotation.y = Math.PI / 4;
    tip.position.y = 2.58;
    const fuller = part(new THREE.BoxGeometry(0.06, 1.6, 0.1), mat(isBlaze ? '#fef08a' : '#475569', 0.3, 0.7));
    fuller.position.y = 1.35;
    weaponGroup.add(hilt, pommel, guard, blade, tip, fuller);
  } else if (wId === 'cyber_blaster' || (wId && (wId.includes('blaster') || wId.includes('gun') || wId.includes('rifle')))) {
    const gun = part(new THREE.BoxGeometry(0.28, 0.95, 0.46), mat('#1e293b', 0.35, 0.75));
    gun.position.y = 0.45;
    const grip = part(new THREE.BoxGeometry(0.22, 0.45, 0.26), mat('#0f172a', 0.6));
    grip.position.set(0, 0.15, -0.14);
    const barrel = part(new THREE.CylinderGeometry(0.11, 0.11, 1.05, 12), new THREE.MeshStandardMaterial({ color: '#00a2ff', emissive: '#00a2ff', emissiveIntensity: 0.75, metalness: 0.6, roughness: 0.2 }));
    barrel.position.set(0, 0.75, 0.18);
    const muzzle = part(new THREE.TorusGeometry(0.12, 0.03, 8, 16), mat('#e2e8f0', 0.2, 0.85));
    muzzle.rotation.x = Math.PI / 2;
    muzzle.position.set(0, 1.28, 0.18);
    const sight = part(new THREE.BoxGeometry(0.1, 0.32, 0.14), mat('#38bdf8', 0.2, 0.6));
    sight.position.set(0, 0.55, 0.38);
    weaponGroup.add(gun, grip, barrel, muzzle, sight);
  } else if (wId === 'plasma_hammer' || (wId && (wId.includes('hammer') || wId.includes('mace')))) {
    const shaft = part(new THREE.CylinderGeometry(0.095, 0.095, 2.25, 10), mat('#334155', 0.4, 0.7));
    shaft.position.y = 0.85;
    const grip = part(new THREE.CylinderGeometry(0.12, 0.12, 0.6, 10), mat('#0f172a', 0.8));
    grip.position.y = 0.05;
    const headH = part(new THREE.BoxGeometry(1.18, 0.72, 0.72), new THREE.MeshStandardMaterial({ color: '#a855f7', emissive: '#7c3aed', emissiveIntensity: 0.55, metalness: 0.6, roughness: 0.22 }));
    headH.position.y = 2.02;
    [-0.64, 0.64].forEach(hx => {
      const cap = part(new THREE.BoxGeometry(0.12, 0.78, 0.78), mat('#e2e8f0', 0.2, 0.85));
      cap.position.set(hx, 2.02, 0);
      weaponGroup.add(cap);
    });
    weaponGroup.add(shaft, grip, headH);
  }

  // Legs (pants + cargo pocket + cuff + detailed sneaker with toe cap & laces)
  function makeLeg(x) {
    const pivot = new THREE.Group();
    pivot.position.set(x, 2.02, 0);
    const leg = part(new THREE.BoxGeometry(0.96, 1.52, 1.0), pants);
    leg.position.y = -0.78;
    const cuff = part(new THREE.BoxGeometry(1.0, 0.16, 1.04), pants);
    cuff.position.y = -1.48;
    const pocket = part(new THREE.BoxGeometry(0.12, 0.42, 0.46), trimMat);
    pocket.position.set(x > 0 ? 0.48 : -0.48, -0.68, 0);
    const shoe = part(new THREE.BoxGeometry(1.0, 0.34, 1.26), shoeMat);
    shoe.position.set(0, -1.72, 0.12);
    const toeCap = part(new THREE.BoxGeometry(0.96, 0.24, 0.32), mat('#f8fafc', 0.35));
    toeCap.position.set(0, -1.76, 0.64);
    const laces = part(new THREE.BoxGeometry(0.5, 0.08, 0.42), mat('#f8fafc', 0.5));
    laces.position.set(0, -1.53, 0.35);
    const sole = part(new THREE.BoxGeometry(1.04, 0.14, 1.3), soleMat);
    sole.position.set(0, -1.94, 0.12);
    pivot.add(leg, cuff, pocket, shoe, toeCap, laces, sole);
    if (isArmorSkin) {
      const knee = part(new THREE.BoxGeometry(0.76, 0.34, 0.18), trimMat);
      knee.position.set(0, -0.82, 0.52);
      pivot.add(knee);
    }
    body.add(pivot);
    return pivot;
  }
  const legL = makeLeg(-0.52);
  const legR = makeLeg(0.52);

  const tag = nameTag(name);
  tag.position.y = 6.55;
  group.add(tag);

  let bubbleSprite = null;
  let bubbleTimer = 0;

  function showBubble(text, dur = 4.5) {
    if (bubbleSprite) {
      group.remove(bubbleSprite);
      if (bubbleSprite.material?.map) bubbleSprite.material.map.dispose();
      bubbleSprite.material?.dispose();
      bubbleSprite = null;
    }
    const clean = String(text || '').trim().slice(0, 48);
    if (!clean) return;
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 144;
    const g = c.getContext('2d');
    g.font = '700 38px Fredoka, sans-serif';
    const tw = Math.min(470, Math.max(120, g.measureText(clean).width + 56));
    const bx = (512 - tw) / 2;
    g.fillStyle = 'rgba(255, 255, 255, 0.95)';
    g.beginPath();
    if (g.roundRect) g.roundRect(bx, 16, tw, 84, 30);
    else g.rect(bx, 16, tw, 84);
    g.fill();
    g.strokeStyle = '#00b4ff';
    g.lineWidth = 5;
    g.stroke();
    // Speech pointer triangle
    g.beginPath();
    g.moveTo(240, 100);
    g.lineTo(272, 100);
    g.lineTo(256, 124);
    g.closePath();
    g.fill();
    g.fillStyle = '#0f172a';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(clean, 256, 58);

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    bubbleSprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true }));
    bubbleSprite.scale.set(7.5, 2.1, 1);
    bubbleSprite.position.y = 8.15;
    bubbleSprite.renderOrder = 15;
    group.add(bubbleSprite);
    bubbleTimer = dur;
  }

  let phase = 0;
  let landSquash = 0;
  let jumpStretch = 0;
  let swingTimer = 0;
  let emoteName = null;
  let emoteTimer = 0;
  let blinkTimer = 2.5 + Math.random() * 2;
  let prevGroupYaw = group.rotation.y;
  const petOffset = new THREE.Vector3(-2.1, 3.8, -0.4);
  const lerp = (a, b, k) => a + (b - a) * k;

  function setEmote(name) {
    const valid = name === 'wave' || name === 'dance' || name === 'sit' || name === 'cheer'
      || name === 'backflip' || name === 'spin' || name === 'salute' || name === 'dab' || name === 'drink';
    if (!valid) { emoteName = null; emoteTimer = 0; return false; }
    emoteName = name;
    emoteTimer = name === 'sit' ? 12 : (name === 'backflip' || name === 'spin' ? 1.4 : 4.5);
    return true;
  }

  function animate(state, speed, dt) {
    const k = 1 - Math.exp(-14 * dt);
    if (state === 'walk' || state === 'jump' || state === 'fall') {
      if (emoteName && emoteName !== 'wave') { emoteName = null; emoteTimer = 0; }
    }
    if (emoteTimer > 0) {
      emoteTimer -= dt;
      if (emoteTimer <= 0) emoteName = null;
    }

    let aL = 0, aR = 0, lL = 0, lR = 0, armOut = 0.08, lean = 0, bodyYaw = 0, bodyRoll = 0, bodyY = 0;
    if (state === 'walk') {
      phase += dt * 9.5 * Math.max(0.65, speed / 16);
      const s = Math.sin(phase) * 0.92 * Math.min(1, speed / 10);
      aL = s; aR = -s; lL = -s; lR = s;
      lean = 0.12 * Math.min(1, speed / 14);
      bodyRoll = Math.cos(phase) * 0.04;
    } else if (state === 'jump' || state === 'fall') {
      aL = aR = -2.6; lL = 0.35; lR = -0.25; armOut = 0.22;
      lean = state === 'jump' ? -0.06 : 0.08;
      jumpStretch = state === 'jump' ? Math.min(1, jumpStretch + dt * 8) : Math.max(0, jumpStretch - dt * 6);
    } else {
      phase += dt * 2.2;
      const b = Math.sin(phase) * 0.04;
      aL = b; aR = -b;
      bodyRoll = Math.sin(phase * 0.5) * 0.025;
      head.position.y = 4.82 + Math.sin(phase) * 0.035;
      jumpStretch = Math.max(0, jumpStretch - dt * 8);
    }

    // Idle blink
    blinkTimer -= dt;
    if (blinkTimer <= 0) blinkTimer = 2.8 + Math.random() * 2.5;
    head.scale.y = blinkTimer < 0.11 ? 0.94 : 1;

    // Emotes
    if (emoteName === 'wave') {
      aR = -2.75;
      armOut = 0.32 + Math.sin(phase * 5.2) * 0.25;
    } else if (emoteName === 'dance') {
      const d = phase * 3.8;
      aL = -1.3 + Math.sin(d) * 0.8;
      aR = -1.3 - Math.sin(d) * 0.8;
      lL = Math.sin(d) * 0.45;
      lR = -Math.sin(d) * 0.45;
      bodyYaw = Math.sin(d * 0.5) * 0.35;
      bodyY = Math.abs(Math.sin(d)) * 0.35;
    } else if (emoteName === 'sit') {
      lL = -1.45; lR = -1.45;
      aL = -0.35; aR = -0.35;
      bodyY = -1.15;
    } else if (emoteName === 'cheer') {
      aL = -2.7; aR = -2.7;
      armOut = 0.35;
      bodyY = Math.abs(Math.sin(phase * 4.5)) * 0.55;
    } else if (emoteName === 'backflip') {
      const p = Math.min(1, Math.max(0, (1.4 - emoteTimer) / 1.4));
      lean = -p * Math.PI * 2;
      bodyY = Math.sin(p * Math.PI) * 3.4;
      aL = -2.1; aR = -2.1;
      lL = -0.9; lR = -0.9;
    } else if (emoteName === 'spin') {
      const p = Math.min(1, Math.max(0, (1.4 - emoteTimer) / 1.4));
      bodyYaw = p * Math.PI * 4;
      aL = -1.2; aR = -1.2;
      armOut = 1.1;
      bodyY = Math.sin(p * Math.PI) * 0.6;
    } else if (emoteName === 'salute') {
      aR = -2.4;
      armOut = -0.35;
      aL = 0.08;
    } else if (emoteName === 'drink') {
      aR = -1.55 + Math.sin(phase * 3.5) * 0.15;
      armOut = 0.25;
      aL = 0.08;
    } else if (emoteName === 'dab') {
      aL = -1.6;
      aR = -1.35;
      armOut = 1.05;
      bodyYaw = -0.35;
      lean = 0.22;
    }

    drinkGroup.visible = emoteName === 'drink';

    if (swingTimer > 0) {
      swingTimer = Math.max(0, swingTimer - dt * 5);
      aR = -2.2 + (1 - swingTimer) * 1.8;
      bodyYaw += (swingTimer - 0.5) * 0.55;
    }

    armL.rotation.x = lerp(armL.rotation.x, aL, k);
    armR.rotation.x = swingTimer > 0 ? aR : lerp(armR.rotation.x, aR, k);
    legL.rotation.x = lerp(legL.rotation.x, lL, k);
    legR.rotation.x = lerp(legR.rotation.x, lR, k);
    armL.rotation.z = lerp(armL.rotation.z, -armOut, k);
    armR.rotation.z = lerp(armR.rotation.z, armOut, k);
    body.rotation.x = lerp(body.rotation.x, lean, k);
    body.rotation.y = lerp(body.rotation.y, bodyYaw, k);
    body.rotation.z = lerp(body.rotation.z, bodyRoll, k);
    body.position.y = lerp(body.position.y, bodyY, k);

    landSquash = Math.max(0, landSquash - dt * 5);
    const sx = 1 + landSquash * 0.14 - jumpStretch * 0.06;
    const sy = 1 - landSquash * 0.16 + jumpStretch * 0.1;
    body.scale.set(sx, sy, sx);

    if (auraRing) {
      auraRing.rotation.z += dt * 1.8;
      const s = 1 + Math.sin(phase * 1.5) * 0.08;
      auraRing.scale.set(s, s, 1);
    }
    if (petGroup) {
      const targetY = 3.8 + Math.sin(phase * 1.6) * 0.32;
      const yawDelta = group.rotation.y - prevGroupYaw;
      prevGroupYaw = group.rotation.y;
      petOffset.y = lerp(petOffset.y, targetY, 1 - Math.exp(-8 * dt));
      petOffset.x = lerp(petOffset.x, -2.1 - Math.max(-0.6, Math.min(0.6, yawDelta * 8)), 1 - Math.exp(-8 * dt));
      petGroup.position.copy(petOffset);
      petGroup.rotation.z = lerp(petGroup.rotation.z, Math.max(-0.35, Math.min(0.35, -yawDelta * 5)), 1 - Math.exp(-10 * dt));
      petGroup.rotation.y = Math.sin(phase * 0.7) * 0.18;
      for (const w of petWings) {
        w.mesh.rotation.z = w.dir * Math.sin(phase * 4.5) * 0.45;
      }
    }
    if (bubbleSprite) {
      bubbleTimer -= dt;
      if (bubbleTimer <= 0) {
        group.remove(bubbleSprite);
        if (bubbleSprite.material?.map) bubbleSprite.material.map.dispose();
        bubbleSprite.material?.dispose();
        bubbleSprite = null;
      } else if (bubbleTimer < 0.4) {
        bubbleSprite.material.opacity = Math.max(0, bubbleTimer / 0.4);
      }
    }
  }

  return { group, animate, land() { landSquash = 1; jumpStretch = 0; }, swing() { swingTimer = 1; }, setEmote, showBubble };
}
