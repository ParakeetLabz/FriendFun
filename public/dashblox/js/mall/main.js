// Sky Mall & Food Court 3D
import { startOnline3DWorld } from '../core/world3d.js';

startOnline3DWorld({
  worldId: 'mall',
  skyColor: '#1e293b',
  fogColor: '#0f172a',
  fogDensity: 0.0028,
  groundColor: '#e2e8f0',
  spawn: [0, 0.5, 24],
  buildWorld({ THREE, scene, addBox, addCollectible, addJumpPad, ramps }) {
    // Atrium Fountain
    addBox(0, 0.4, 0, 12, 0.8, 12, '#0284c7', false, true);
    const waterJet = new THREE.Mesh(
      new THREE.CylinderGeometry(0.8, 1.4, 5, 14),
      new THREE.MeshBasicMaterial({ color: '#38bdf8', transparent: true, opacity: 0.75 })
    );
    waterJet.position.set(0, 3.0, 0);
    scene.add(waterJet);

    // 2nd Floor Food Court & Balcony Decks
    addBox(-26, 7.6, -24, 34, 0.8, 32, '#cbd5e1', false, true);
    addBox(26, 7.6, -24, 34, 0.8, 32, '#cbd5e1', false, true);
    addBox(0, 7.6, -34, 24, 0.8, 16, '#f8fafc', false, true);

    // Escalator Ramps to 2nd Floor (z: +8 down to -10)
    const rL = new THREE.Mesh(new THREE.BoxGeometry(5, 0.5, 20), new THREE.MeshStandardMaterial({ color: '#38bdf8' }));
    rL.position.set(-14, 4.0, -1); rL.rotation.x = 0.4; scene.add(rL);
    ramps.push({ x: -14, zMin: -10, zMax: 8, w: 5, yStart: 8.0, yEnd: 0 });

    const rR = new THREE.Mesh(new THREE.BoxGeometry(5, 0.5, 20), new THREE.MeshStandardMaterial({ color: '#ec4899' }));
    rR.position.set(14, 4.0, -1); rR.rotation.x = 0.4; scene.add(rR);
    ramps.push({ x: 14, zMin: -10, zMax: 8, w: 5, yStart: 8.0, yEnd: 0 });

    // Storefronts (Tech, Arcade, Fashion, Pizza)
    addBox(-38, 4, 16, 12, 8, 14, '#1e1b4b', true, true, '#38bdf8');
    addBox(38, 4, 16, 12, 8, 14, '#3b0764', true, true, '#ec4899');
    addBox(-34, 11, -28, 10, 6, 10, '#7c2d12', true, true, '#f97316');
    addBox(34, 11, -28, 10, 6, 10, '#14532d', true, true, '#4ade80');

    // Food Court Tables
    for (const fx of [-8, 0, 8]) addBox(fx, 8.6, -32, 3.2, 1.0, 3.2, '#f59e0b', true, true);

    addJumpPad(-24, 0.2, 24, '#38bdf8', 30);
    addJumpPad(24, 0.2, 24, '#ec4899', 30);

    // 8 Shopping Bags
    [[-14, 1.5, 14], [14, 1.5, 14], [0, 2.0, 0], [-30, 9.2, -16], [30, 9.2, -16], [0, 9.2, -32], [-38, 9.2, 16], [38, 9.2, 16]].forEach(([x, y, z]) => addCollectible(x, y, z, '#fde047'));

    return {
      onTick(_dt, t) { waterJet.scale.y = 0.85 + Math.sin(t * 5) * 0.15; },
      getZoneLabel(pos) { return pos.y > 6 ? '🍕 2F FOOD COURT' : '🏬 ATRIUM FOUNTAIN'; },
    };
  },
});
