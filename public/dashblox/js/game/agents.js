// AI Playtester, Builder & Companion Agents for DashBlox.
import * as THREE from 'three';
import { createAvatar } from './avatar.js';
import { createBody, stepBody } from './physics.js';
import { addPart, removePart } from './world.js';

const PRESETS = {
  runner: {
    name: 'ObbyRunner',
    role: 'runner',
    avatar: {
      avatarColor: '#3b82f6',
      skinTone: '#fbdcc4',
      pantsColor: '#0f172a',
      hairStyle: 'spiky',
      equipped: { hat: 'crown', back: 'cape' },
    },
    speedMult: 1.05,
    startPos: [0, 2, 18],
  },
  playtester: {
    name: 'ScoutBot',
    role: 'runner',
    avatar: {
      avatarColor: '#10b981',
      skinTone: '#f1c27d',
      pantsColor: '#1e293b',
      hairStyle: 'short',
      equipped: { face: 'shades' },
    },
    speedMult: 1.22,
    startPos: [-3, 2, 16],
  },
  builder: {
    name: 'BlockArchitect',
    role: 'builder',
    avatar: {
      avatarColor: '#f59e0b',
      skinTone: '#e0ac69',
      pantsColor: '#334155',
      hairStyle: 'cap',
      equipped: { face: 'cyber_visor', back: 'jetpack' },
    },
    speedMult: 0.9,
    startPos: [-22, 2, 4],
  },
  companion: {
    name: 'DashBuddy',
    role: 'companion',
    avatar: {
      avatarColor: '#ec4899',
      skinTone: '#fbdcc4',
      pantsColor: '#4c1d95',
      hairStyle: 'bob',
      equipped: { hat: 'tophat', aura: 'fire_aura' },
    },
    speedMult: 1.08,
    startPos: [4, 2, 2],
  },
};

// Waypoints matching obby.js stages (static platforms + dynamic mover indices)
const OBBY_WAYPOINTS = [
  { pos: [0, 1, 26], jump: false },          // Start CP0
  { pos: [0, 2.5, 36], jump: true },         // Stage 1 stone 1
  { pos: [3, 4, 45], jump: true },           // Stage 1 stone 2
  { pos: [-3, 5.5, 54], jump: true },        // Stage 1 stone 3
  { pos: [0, 7, 63], jump: true },           // Stage 1 stone 4
  { pos: [0, 8.5, 74], jump: true },         // CP1
  { pos: [0, 8.5, 83], jump: false },        // Stage 2 bridge start
  { pos: [0, 8.5, 89.5], jump: true },       // Over lava 1
  { pos: [0, 8.5, 96.5], jump: true },       // Over lava 2
  { pos: [0, 8.5, 103.5], jump: true },      // Over lava 3
  { pos: [0, 9, 110], jump: false },         // CP2
  { pos: [0, 10, 122], jump: true, moverZ: 122 },  // Stage 3 mover 1
  { pos: [0, 11.5, 134], jump: true, moverZ: 134 }, // Stage 3 mover 2
  { pos: [0, 13, 146], jump: true, moverZ: 146 },   // Stage 3 mover 3
  { pos: [0, 13.5, 158], jump: true },       // CP3
  { pos: [-3, 14.5, 166], jump: true },      // Stage 4 beam 1 start
  { pos: [-3, 14.5, 177], jump: false },     // Stage 4 beam 1 end
  { pos: [3, 16, 181], jump: true },         // Stage 4 beam 2 start
  { pos: [3, 16, 191], jump: false },        // Stage 4 beam 2 end
  { pos: [0, 18, 198], jump: true },         // Stage 4 pad
  { pos: [0, 19.5, 210], jump: true },       // CP4
  { pos: [0, 21, 222], jump: true, moverZ: 222 },   // Stage 5 mover
  { pos: [-4, 22.5, 234], jump: true },      // Stage 5 pad 1
  { pos: [4, 24, 242], jump: true },         // Stage 5 pad 2
  { pos: [0, 25.6, 255], jump: true },       // Finish pad
];

const BUILD_COLORS = ['#38bdf8', '#a855f7', '#22c55e', '#facc15', '#ec4899', '#f97316'];
const BUILD_SHAPES = ['box', 'cylinder', 'wedge', 'sphere'];

export function createAgentManager(scene, onChat) {
  const agents = [];
  const demoParts = [];
  let enabled = true;
  let customCounter = 1;
  let lastChatAt = 0;

  function say(name, text, force = false) {
    const now = performance.now();
    if (!force && now - lastChatAt < 3500) return;
    lastChatAt = now;
    onChat?.(name, text);
  }

  function spawnAgent(presetKey = 'runner', customName = null) {
    const preset = PRESETS[presetKey] || PRESETS.runner;
    const baseName = customName || (agents.some(a => a.name === preset.name)
      ? `${preset.name}-${++customCounter}`
      : preset.name);

    const avatar = createAvatar(baseName, preset.avatar);
    const [sx, sy, sz] = preset.startPos;
    avatar.group.position.set(sx, sy, sz);
    scene.add(avatar.group);

    const agent = {
      id: `${baseName}_${Math.random().toString(36).slice(2, 7)}`,
      name: baseName,
      role: preset.role,
      color: preset.avatar.avatarColor,
      speedMult: preset.speedMult,
      startPos: new THREE.Vector3(sx, sy, sz),
      avatar,
      body: createBody(sx, sy, sz),
      wpIdx: 0,
      stage: 0,
      coins: 0,
      deadCooldown: 0,
      jumpCooldown: 0,
      finishPause: 0,
      buildTimer: 2 + Math.random() * 2,
      buildTarget: new THREE.Vector3(-26 + (Math.random() - 0.5) * 14, 0.5, (Math.random() - 0.5) * 14),
      thinkTimer: 0,
      targetVec: new THREE.Vector3(),
      moveVec: new THREE.Vector3(),
    };
    agent.avatar.group.visible = enabled;
    agents.push(agent);
    if (presetKey === 'runner' && agents.filter(a => a.role === 'runner').length === 1) {
      say(baseName, 'Heading to Stage 1! 🏃', true);
    }
    return agent;
  }

  function setEnabled(val) {
    enabled = !!val;
    for (const a of agents) {
      a.avatar.group.visible = enabled;
    }
  }

  function clearDemoBlocks() {
    while (demoParts.length) {
      const p = demoParts.pop();
      removePart(p);
    }
  }

  function resetAgents() {
    for (const a of agents) {
      a.body.pos.copy(a.startPos);
      a.body.vel.set(0, 0, 0);
      a.body.grounded = false;
      a.body.ground = null;
      a.wpIdx = 0;
      a.stage = 0;
      a.finishPause = 0;
    }
  }

  function respawnAgent(a, obby, full = false) {
    if (full) {
      a.stage = 0;
      a.wpIdx = 0;
      a.body.pos.copy(a.startPos);
    } else {
      const cp = obby.checkpoints[a.stage];
      a.body.pos.copy(cp ? cp.spawn : a.startPos);
      // Re-align waypoint index to checkpoint
      const cpZ = cp ? cp.spawn.z : a.startPos.z;
      const idx = OBBY_WAYPOINTS.findIndex(w => w.pos[2] >= cpZ - 1);
      a.wpIdx = idx >= 0 ? idx : 0;
    }
    a.body.vel.set(0, 0, 0);
    a.body.grounded = false;
    a.body.ground = null;
  }

  function findMoverPos(parts, approxZ, targetOut) {
    let best = null;
    let bestDist = 8;
    for (const p of parts) {
      if (!p.solid || p.locked || p.kill) continue;
      if (Math.abs(p.pos.z - approxZ) < bestDist && (p.delta.lengthSq() > 0 || Math.abs(p.pos.z - approxZ) < 5)) {
        if (p.pos.y > 5 && Math.abs(p.pos.z - approxZ) < bestDist) {
          best = p;
          bestDist = Math.abs(p.pos.z - approxZ);
        }
      }
    }
    if (best) targetOut.set(best.pos.x, best.pos.y + best.size.y / 2, best.pos.z);
    return !!best;
  }

  function updateRunner(a, dt, parts, obby) {
    if (a.finishPause > 0) {
      a.finishPause -= dt;
      a.moveVec.set(0, 0, 0);
      if (a.finishPause <= 0) respawnAgent(a, obby, true);
      return false;
    }

    const wp = OBBY_WAYPOINTS[a.wpIdx] || OBBY_WAYPOINTS[0];
    a.targetVec.set(wp.pos[0], wp.pos[1], wp.pos[2]);
    if (wp.moverZ != null) {
      findMoverPos(parts, wp.moverZ, a.targetVec);
    }

    const dx = a.targetVec.x - a.body.pos.x;
    const dz = a.targetVec.z - a.body.pos.z;
    const horizDist = Math.hypot(dx, dz);

    if (horizDist < 2.2 && Math.abs(a.targetVec.y - a.body.pos.y) < 3.5) {
      if (a.wpIdx < OBBY_WAYPOINTS.length - 1) {
        a.wpIdx++;
      } else {
        a.finishPause = 3.0;
        a.coins += 50;
        say(a.name, `Finished the Obby! 🎉 Total: ${a.coins} DB`);
      }
      a.moveVec.set(0, 0, 0);
      return false;
    }

    a.moveVec.set(dx, 0, dz);
    if (a.moveVec.lengthSq() > 0.001) a.moveVec.normalize();

    let wantJump = false;
    if (a.body.grounded && a.jumpCooldown <= 0) {
      const needUp = a.targetVec.y > a.body.pos.y + 0.55;
      const gapJump = wp.jump && horizDist > 2.8 && horizDist < 12.5;
      if (needUp || gapJump) {
        wantJump = true;
        a.jumpCooldown = 0.45;
      }
    }
    return wantJump;
  }

  function updateBuilder(a, dt) {
    const dx = a.buildTarget.x - a.body.pos.x;
    const dz = a.buildTarget.z - a.body.pos.z;
    const dist = Math.hypot(dx, dz);

    if (dist > 2.0) {
      a.moveVec.set(dx / dist, 0, dz / dist);
    } else {
      a.moveVec.set(0, 0, 0);
      a.buildTimer -= dt;
      if (a.buildTimer <= 0) {
        a.buildTimer = 3.5 + Math.random() * 3;
        if (demoParts.length >= 16) {
          const oldest = demoParts.shift();
          removePart(oldest);
        }
        const shape = BUILD_SHAPES[Math.floor(Math.random() * BUILD_SHAPES.length)];
        const color = BUILD_COLORS[Math.floor(Math.random() * BUILD_COLORS.length)];
        const sx = 2 + Math.floor(Math.random() * 3);
        const sy = 1 + Math.floor(Math.random() * 3);
        const sz = 2 + Math.floor(Math.random() * 3);
        const px = Math.round(a.buildTarget.x);
        const pz = Math.round(a.buildTarget.z);
        const py = sy / 2 + 0.4;
        const p = addPart({ shape, size: [sx, sy, sz], pos: [px, py, pz], color, rot: Math.floor(Math.random() * 4) });
        demoParts.push(p);
        a.avatar.swing();
        a.buildTarget.set(-26 + (Math.random() - 0.5) * 16, 0.5, (Math.random() - 0.5) * 16);
      }
    }
    return a.body.grounded && a.jumpCooldown <= 0 && Math.random() < 0.005;
  }

  function updateCompanion(a, dt, playerPos) {
    const dx = playerPos.x - a.body.pos.x;
    const dz = playerPos.z - a.body.pos.z;
    const dist = Math.hypot(dx, dz);

    // Teleport near player if left far behind
    if (dist > 55) {
      a.body.pos.set(playerPos.x + 3, playerPos.y + 2, playerPos.z - 3);
      a.body.vel.set(0, 0, 0);
      a.moveVec.set(0, 0, 0);
      return false;
    }

    if (dist > 6.5) {
      a.moveVec.set(dx / dist, 0, dz / dist);
    } else {
      a.moveVec.set(0, 0, 0);
    }

    let wantJump = false;
    if (a.body.grounded && a.jumpCooldown <= 0 && playerPos.y > a.body.pos.y + 1.2 && dist < 16) {
      wantJump = true;
      a.jumpCooldown = 0.55;
    }
    return wantJump;
  }

  function update(dt, t, playerPos, obby, parts) {
    if (!enabled) return;
    for (const a of agents) {
      if (a.deadCooldown > 0) a.deadCooldown -= dt;
      if (a.jumpCooldown > 0) a.jumpCooldown -= dt;

      let wantJump = false;
      if (a.role === 'runner') wantJump = updateRunner(a, dt, parts, obby);
      else if (a.role === 'builder') wantJump = updateBuilder(a, dt);
      else if (a.role === 'companion') wantJump = updateCompanion(a, dt, playerPos);

      const step = stepBody(a.body, parts, dt, a.moveVec, wantJump, { speedMult: a.speedMult });
      if (step.landed) a.avatar.land();

      if (a.moveVec.lengthSq() > 0.01) {
        const targetYaw = Math.atan2(a.moveVec.x, a.moveVec.z);
        let diff = targetYaw - a.avatar.group.rotation.y;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        a.avatar.group.rotation.y += diff * Math.min(1, dt * 12);
      }

      a.avatar.group.position.copy(a.body.pos);
      const hSpeed = Math.hypot(a.body.vel.x, a.body.vel.z);
      const animState = !a.body.grounded ? (a.body.vel.y > 0 ? 'jump' : 'fall') : (hSpeed > 0.8 ? 'walk' : 'idle');
      a.avatar.animate(animState, hSpeed, dt);

      if (a.role === 'runner') {
        if (a.body.pos.y < -25 && a.deadCooldown <= 0) {
          a.deadCooldown = 0.8;
          respawnAgent(a, obby, false);
        } else {
          const res = obby.checkBody(a.body);
          if (res.died && a.deadCooldown <= 0) {
            a.deadCooldown = 0.8;
            respawnAgent(a, obby, false);
          }
          if (res.stageHit && res.stageHit.stage > a.stage) {
            a.stage = res.stageHit.stage;
            a.coins += 10;
            say(a.name, `Cleared Stage ${a.stage}!`);
          }
        }
      }
    }
  }

  function onPlayerEvent(type, detail) {
    if (!enabled) return;
    const buddy = agents.find(a => a.role === 'companion');
    if (!buddy) return;
    if (type === 'stage') say(buddy.name, `Nice! You reached Stage ${detail}! 🙌`);
    else if (type === 'finish') say(buddy.name, `GG on finishing in ${detail}! 🏆`, true);
  }

  function getLeaderboardRows() {
    if (!enabled) return [];
    return agents.map(a => ({ name: a.name, color: a.color, coins: a.coins, stage: a.stage }));
  }

  function getSpectateList() {
    if (!enabled) return [];
    return agents.map(a => ({
      clientId: `bot_${a.id}`,
      displayName: `🤖 ${a.name}`,
      name: a.name,
      group: a.avatar.group,
      camYaw: a.avatar.group.rotation.y + Math.PI,
      camPitch: 0.1,
      camFov: 60,
      hasCamPov: true,
    }));
  }

  return {
    get enabled() { return enabled; },
    get count() { return agents.length; },
    get demoCount() { return demoParts.length; },
    spawnAgent,
    setEnabled,
    clearDemoBlocks,
    resetAgents,
    onPlayerEvent,
    getLeaderboardRows,
    getSpectateList,
    update,
  };
}
