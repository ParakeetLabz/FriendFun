// Mega Obby: 5 stages with checkpoints, lava kill bricks, moving platforms, coins (DashBitz), and finish pad.
import * as THREE from 'three';
import { addPart } from './world.js';
import { touching } from './physics.js';

export function buildObby(scene) {
  const checkpoints = [];
  const movers = [];
  const coins = [];
  const gems = [];
  const kills = [];
  let finishPart = null;

  const coinGeo = new THREE.CylinderGeometry(0.9, 0.9, 0.28, 20);
  coinGeo.rotateX(Math.PI / 2);
  const coinMat = new THREE.MeshStandardMaterial({
    color: '#ffcc33', emissive: '#ffaa00', emissiveIntensity: 0.4, metalness: 0.6, roughness: 0.25,
  });

  const gemGeo = new THREE.OctahedronGeometry(0.95, 0);
  const gemMat = new THREE.MeshStandardMaterial({
    color: '#38bdf8', emissive: '#a855f7', emissiveIntensity: 0.55, metalness: 0.7, roughness: 0.15,
  });

  function spawnCoin(x, y, z) {
    const mesh = new THREE.Mesh(coinGeo, coinMat);
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    scene.add(mesh);
    coins.push({ mesh, baseY: y, collected: false });
  }

  function spawnGem(x, y, z) {
    const mesh = new THREE.Mesh(gemGeo, gemMat);
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    scene.add(mesh);
    gems.push({ mesh, baseY: y, collected: false });
  }

  function addCheckpoint(stage, x, y, z) {
    const color = stage === 0 ? '#22c55e' : '#3b82f6';
    const p = addPart({
      size: [8, 1, 8], pos: [x, y, z],
      color, neon: true, type: 'checkpoint', data: { stage },
    });
    // Archway pillars so checkpoints stand out clearly
    addPart({ size: [0.8, 6, 0.8], pos: [x - 3.6, y + 3.5, z], color: '#e2e8f0', solid: false });
    addPart({ size: [0.8, 6, 0.8], pos: [x + 3.6, y + 3.5, z], color: '#e2e8f0', solid: false });
    addPart({ size: [8, 0.8, 0.8], pos: [x, y + 6.5, z], color, neon: true, solid: false });
    checkpoints.push({ stage, part: p, spawn: new THREE.Vector3(x, y + 1.2, z) });
  }

  function addMover(size, pos, axis, amp, speed, color = '#a855f7') {
    const p = addPart({ size, pos, color });
    movers.push({ part: p, origin: new THREE.Vector3(...pos), axis, amp, speed, t: 0 });
    return p;
  }

  function addKill(size, pos) {
    const p = addPart({ size, pos, color: '#ff3344', kill: true, neon: true });
    kills.push(p);
    return p;
  }

  // Stage 0 -> Start pad (z = 26)
  addCheckpoint(0, 0, 0.5, 26);

  // Stage 1: Easy stepping stones + coins
  [[0, 2, 36], [3, 3.5, 45], [-3, 5, 54], [0, 6.5, 63]].forEach(([x, y, z]) => {
    addPart({ size: [5, 1, 5], pos: [x, y, z], color: '#38bdf8' });
    spawnCoin(x, y + 2.2, z);
  });
  addCheckpoint(1, 0, 8, 74);

  // Stage 2: Lava bridge
  addPart({ size: [12, 1, 24], pos: [0, 8, 92], color: '#cbd5e1' });
  addKill([12, 0.5, 2.2], [0, 8.75, 86]);
  addKill([12, 0.5, 2.2], [0, 8.75, 93]);
  addKill([12, 0.5, 2.2], [0, 8.75, 100]);
  spawnCoin(0, 10.5, 89.5);
  spawnCoin(0, 10.5, 96.5);
  addCheckpoint(2, 0, 8.5, 110);

  // Stage 3: Moving platforms
  addMover([6, 1, 6], [0, 9.5, 122], 'x', 7, 1.4, '#a855f7');
  spawnCoin(0, 11.7, 122);
  addMover([6, 1, 6], [0, 11, 134], 'x', -7, 1.6, '#ec4899');
  spawnCoin(0, 13.2, 134);
  addMover([6, 1, 6], [0, 12.5, 146], 'y', 2.5, 1.8, '#14b8a6');
  addCheckpoint(3, 0, 13, 158);

  // Stage 4: Narrow beams & staircase
  addPart({ size: [2.2, 1, 16], pos: [-3, 14, 172], color: '#f59e0b' });
  addPart({ size: [2.2, 1, 16], pos: [3, 15.5, 186], color: '#f59e0b' });
  spawnCoin(-3, 16.2, 172);
  spawnCoin(3, 17.7, 186);
  addPart({ size: [5, 1, 5], pos: [0, 17.5, 198], color: '#22d3ee' });
  addCheckpoint(4, 0, 19, 210);

  // Stage 5: Final Dash + Finish Pad
  addMover([5, 1, 5], [0, 20.5, 222], 'z', 4, 1.7, '#6366f1');
  addPart({ size: [4, 1, 4], pos: [-4, 22, 234], color: '#fb7185' });
  addPart({ size: [4, 1, 4], pos: [4, 23.5, 242], color: '#fb7185' });
  spawnCoin(0, 22.8, 222);
  spawnCoin(-4, 24.2, 234);
  spawnCoin(4, 25.7, 242);

  // Optional off-path Bonus Gems (+20 DashBitz each)
  addPart({ size: [3.4, 0.8, 3.4], pos: [9, 4.2, 50], color: '#38bdf8', neon: true });
  spawnGem(9, 6.4, 50);

  addPart({ size: [3.4, 0.8, 3.4], pos: [-9, 9.2, 93], color: '#a855f7', neon: true });
  spawnGem(-9, 11.4, 93);

  addPart({ size: [3.4, 0.8, 3.4], pos: [10, 12.2, 134], color: '#ec4899', neon: true });
  spawnGem(10, 14.4, 134);

  addPart({ size: [3.4, 0.8, 3.4], pos: [-9, 23.2, 238], color: '#22d3ee', neon: true });
  spawnGem(-9, 25.4, 238);

  finishPart = addPart({
    size: [12, 1.2, 12], pos: [0, 25, 255],
    color: '#ffcc33', neon: true, type: 'finish',
  });

  const _prevPos = new THREE.Vector3();
  function update(dt, t) {
    for (const m of movers) {
      _prevPos.copy(m.part.pos);
      m.part.pos[m.axis] = m.origin[m.axis] + Math.sin(t * m.speed) * m.amp;
      m.part.delta.subVectors(m.part.pos, _prevPos);
    }
    for (const c of coins) {
      if (c.collected) continue;
      c.mesh.rotation.y += dt * 3;
      c.mesh.position.y = c.baseY + Math.sin(t * 3 + c.mesh.position.z) * 0.35;
    }
    for (const g of gems) {
      if (g.collected) continue;
      g.mesh.rotation.y += dt * 2.4;
      g.mesh.rotation.x = Math.sin(t * 2 + g.mesh.position.z) * 0.25;
      g.mesh.position.y = g.baseY + Math.sin(t * 3.5 + g.mesh.position.x) * 0.4;
    }
  }

  function checkBody(body) {
    for (const k of kills) {
      if (touching(body, k, 0.08)) return { died: true };
    }
    let collected = 0;
    for (const c of coins) {
      if (c.collected) continue;
      const dx = body.pos.x - c.mesh.position.x;
      const dy = (body.pos.y + 2.5) - c.mesh.position.y;
      const dz = body.pos.z - c.mesh.position.z;
      if (dx * dx + dy * dy + dz * dz < 6.5) {
        c.collected = true;
        c.mesh.visible = false;
        collected++;
      }
    }
    let gemsCollected = 0;
    for (const g of gems) {
      if (g.collected) continue;
      const dx = body.pos.x - g.mesh.position.x;
      const dy = (body.pos.y + 2.5) - g.mesh.position.y;
      const dz = body.pos.z - g.mesh.position.z;
      if (dx * dx + dy * dy + dz * dz < 7.2) {
        g.collected = true;
        g.mesh.visible = false;
        gemsCollected++;
      }
    }
    let stageHit = null;
    for (const cp of checkpoints) {
      if (touching(body, cp.part, 0.25)) stageHit = cp;
    }
    const finished = finishPart ? touching(body, finishPart, 0.25) : false;
    return { died: false, collected, gemsCollected, stageHit, finished };
  }

  function resetCoins() {
    for (const c of coins) {
      c.collected = false;
      c.mesh.visible = true;
    }
    for (const g of gems) {
      g.collected = false;
      g.mesh.visible = true;
    }
  }

  function getSpeedrunMedal(timeSec) {
    if (timeSec <= 45) return { tier: 'Gold', stars: 3, icon: '🥇', label: '🥇 Gold • ⭐⭐⭐', bonus: 25, color: '#facc15' };
    if (timeSec <= 75) return { tier: 'Silver', stars: 2, icon: '🥈', label: '🥈 Silver • ⭐⭐', bonus: 15, color: '#e2e8f0' };
    return { tier: 'Bronze', stars: 1, icon: '🥉', label: '🥉 Bronze • ⭐', bonus: 5, color: '#f59e0b' };
  }

  return {
    checkpoints,
    maxStage: checkpoints.length - 1,
    update,
    checkBody,
    resetCoins,
    getSpeedrunMedal,
  };
}
