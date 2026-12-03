// Tropical Beach & Pier 3D
import { startOnline3DWorld } from '../core/world3d.js';

startOnline3DWorld({
  worldId: 'beach',
  skyColor: '#38bdf8',
  fogColor: '#bae6fd',
  fogDensity: 0.0018,
  groundColor: '#fde68a',
  spawn: [0, 0.5, -14],
  waterY: 0.3,
  waterZMin: 8,
  buildWorld({ THREE, scene, addBox, addCollectible, addJumpPad }) {
    // Ocean Water (South, z > 8)
    const ocean = new THREE.Mesh(
      new THREE.PlaneGeometry(190, 95),
      new THREE.MeshStandardMaterial({ color: '#0284c7', transparent: true, opacity: 0.78, roughness: 0.15 })
    );
    ocean.rotation.x = -Math.PI / 2;
    ocean.position.set(0, 0.3, 55);
    scene.add(ocean);

    // Wooden Boardwalk Pier out over the ocean
    addBox(0, 1.4, 24, 8, 0.6, 38, '#92400e', false, true);

    // Palm Trees & Tiki Umbrellas
    for (const [tx, tz] of [[-24, -10], [24, -10], [-36, -22], [36, -22]]) {
      addBox(tx, 3.5, tz, 1.1, 7, 1.1, '#78350f', true);
      addBox(tx, 7.2, tz, 5, 1.2, 5, '#16a34a');
    }

    // Lighthouse Obby (West Pier)
    addBox(-28, 2.0, 22, 6, 4, 6, '#f8fafc', false, true);
    addBox(-28, 6.0, 22, 5, 4, 5, '#ef4444', false, true);
    addBox(-28, 10.0, 22, 4, 4, 4, '#f8fafc', false, true);
    addBox(-28, 13.5, 22, 3.2, 2.4, 3.2, '#fde047', false, true, '#facc15');

    addJumpPad(-18, 0.2, 4, '#38bdf8', 32);
    addJumpPad(18, 0.2, 4, '#f97316', 32);

    // 8 Golden Seashells
    [[0, 2.8, 38], [0, 2.8, 18], [-28, 15.8, 22], [-24, 1.5, -4], [24, 1.5, -4], [-14, 1.5, -24], [14, 1.5, -24], [0, 1.5, -34]].forEach(([x, y, z]) => addCollectible(x, y, z, '#fde047'));

    return {
      getZoneLabel(pos) { return pos.z > 8 ? (pos.y > 1.2 ? '🌉 BOARDWALK PIER' : '🌊 OCEAN SWIM') : '🏖️ SUNNY SHORE'; },
    };
  },
});
