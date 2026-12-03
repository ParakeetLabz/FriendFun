// Haunted Mansion 3D
import { startOnline3DWorld } from '../core/world3d.js';

startOnline3DWorld({
  worldId: 'mansion',
  skyColor: '#090314',
  fogColor: '#120726',
  fogDensity: 0.0042,
  groundColor: '#1e1b2e',
  ambientTop: '#a855f7',
  ambientBottom: '#0f172a',
  sunColor: '#c084fc',
  spawn: [0, 0.5, 22],
  buildWorld({ THREE, scene, addBox, addCollectible, addJumpPad, ramps }) {
    // Red Carpet Grand Foyer
    addBox(0, 0.06, 0, 8, 0.12, 42, '#991b1b');
    // Balcony & Grand Staircase
    addBox(0, 8.0, -24, 38, 0.8, 22, '#2e1065', false, true);
    const stair = new THREE.Mesh(new THREE.BoxGeometry(8, 0.5, 18), new THREE.MeshStandardMaterial({ color: '#7f1d1d' }));
    stair.position.set(0, 4.2, -6); stair.rotation.x = 0.45; scene.add(stair);
    ramps.push({ x: 0, zMin: -14, zMax: 2, w: 8, yStart: 8.4, yEnd: 0 });

    // Bookshelves & Haunted Pillars
    for (const bx of [-26, -18, 18, 26]) {
      addBox(bx, 3.5, 0, 4, 7, 18, '#451a03', true, true);
    }
    // Glowing Jack-o'-Lanterns
    for (const [px, pz] of [[-10, 12], [10, 12], [-12, -16], [12, -16]]) {
      addBox(px, 0.9, pz, 1.8, 1.8, 1.8, '#ea580c', true, false, '#f97316');
    }
    // Flickering Chandelier
    const chand = addBox(0, 14, 4, 5, 1.2, 5, '#fbbf24', false, false, '#fde047');

    addJumpPad(-16, 0.2, 18, '#c084fc', 32);
    addJumpPad(16, 0.2, 18, '#c084fc', 32);

    // 8 Ghost Orbs
    [[0, 1.8, 0], [0, 9.6, -22], [-22, 9.6, -22], [22, 9.6, -22], [-26, 8.2, 0], [26, 8.2, 0], [-12, 1.8, -10], [12, 1.8, -10]].forEach(([x, y, z]) => addCollectible(x, y, z, '#e879f9'));

    return {
      onTick(_dt, t) { chand.rotation.y = t * 0.5; },
      getZoneLabel(pos) { return pos.y > 7 ? '🕯️ HAUNTED BALCONY' : '🏚️ GRAND FOYER'; },
    };
  },
});
