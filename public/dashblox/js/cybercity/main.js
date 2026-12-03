// Neon Cyber City 3D
import { startOnline3DWorld } from '../core/world3d.js';

startOnline3DWorld({
  worldId: 'cybercity',
  skyColor: '#050214',
  fogColor: '#090426',
  fogDensity: 0.0035,
  groundColor: '#0f172a',
  ambientTop: '#38bdf8',
  ambientBottom: '#3b0764',
  sunColor: '#e879f9',
  spawn: [0, 0.5, 22],
  buildWorld({ THREE, scene, addBox, addCollectible, addJumpPad }) {
    scene.add(new THREE.GridHelper(180, 36, '#22d3ee', '#1e1b4b'));

    // Skyscrapers with Rooftops & Neon Trims
    const towers = [
      [-26, 8, -20, 14, 16, 14, '#1e1b4b', '#22d3ee'],
      [26, 10, -20, 14, 20, 14, '#1e1b4b', '#ec4899'],
      [-26, 6, 20, 12, 12, 12, '#0f172a', '#a855f7'],
      [26, 7, 20, 12, 14, 12, '#0f172a', '#38bdf8'],
      [0, 12, -38, 18, 24, 16, '#172554', '#facc15'],
    ];
    for (const [x, y, z, w, h, d, col, em] of towers) {
      addBox(x, y, z, w, h, d, col, true, true, em);
    }

    // Skybridges between rooftops
    addBox(0, 16.5, -20, 38, 0.8, 5, '#1e293b', false, true, '#22d3ee');

    // Anti-Gravity Jump Pads
    addJumpPad(-14, 0.2, -10, '#22d3ee', 36);
    addJumpPad(14, 0.2, -10, '#ec4899', 40);
    addJumpPad(0, 0.2, -20, '#facc15', 44);
    addJumpPad(-14, 0.2, 20, '#a855f7', 30);

    // 8 Cyber Shards
    [[0, 1.5, 0], [-26, 17.5, -20], [26, 21.5, -20], [0, 18.2, -20], [0, 25.5, -38], [-26, 13.5, 20], [26, 15.5, 20], [0, 1.5, -18]].forEach(([x, y, z]) => addCollectible(x, y, z, '#22d3ee'));

    return {
      getZoneLabel(pos) { return pos.y > 14 ? '🛸 SKYLINE ROOFTOPS' : '🌆 NEON STREETS'; },
    };
  },
});
