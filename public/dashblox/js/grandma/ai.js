// Smart AI Grandma Seeker for Escape from Grandma's House.
import * as THREE from 'three';

const PATROL_LINES = [
  'Time for bed, kiddos!',
  'Where did I put my glasses?',
  'No running in the house!',
  'Did someone touch my keys?',
];
const INVESTIGATE_LINES = [
  'Hmm... who is there?!',
  'Where are my cookies?!',
  'I heard footsteps!',
];
const CHASE_LINES = [
  'Bedtime, kiddo!',
  'Get back here right now!',
  'No cookies before dinner!',
  'Grandma is coming for you!',
];
const SEARCH_LINES = [
  'Are you hiding in here?!',
  'Peek-a-boo! I know you are close!',
];

function pickRandom(arr) {
  return arr[Math.floor(Math.random() * arr.length)];
}

// 2D segment vs AABB intersection (used for wall Line-of-Sight checks)
function segmentIntersectsAABB(ax, az, bx, bz, box) {
  const dx = bx - ax;
  const dz = bz - az;
  let t0 = 0;
  let t1 = 1;

  const checks = [
    [-dx, ax - box.minX],
    [dx, box.maxX - ax],
    [-dz, az - box.minZ],
    [dz, box.maxZ - az],
  ];
  for (const [p, q] of checks) {
    if (Math.abs(p) < 1e-6) {
      if (q < 0) return false;
    } else {
      const r = q / p;
      if (p < 0) {
        if (r > t1) return false;
        if (r > t0) t0 = r;
      } else {
        if (r < t0) return false;
        if (r < t1) t1 = r;
      }
    }
  }
  return t0 <= t1;
}

function hasLineOfSight(ax, az, bx, bz, colliders = []) {
  for (const box of colliders) {
    if ((box.maxY ?? 4) < 1.8) continue; // Low furniture doesn't block Grandma's gaze
    if (segmentIntersectsAABB(ax, az, bx, bz, box)) return false;
  }
  return true;
}

function resolveCircleCollisions(pos, radius, colliders = []) {
  for (const b of colliders) {
    if ((b.maxY ?? 4) < 0.4) continue;
    const cx = Math.max(b.minX, Math.min(pos.x, b.maxX));
    const cz = Math.max(b.minZ, Math.min(pos.z, b.maxZ));
    const dx = pos.x - cx;
    const dz = pos.z - cz;
    const d2 = dx * dx + dz * dz;
    if (d2 < radius * radius) {
      const d = Math.sqrt(d2);
      if (d > 1e-4) {
        const push = radius - d;
        pos.x += (dx / d) * push;
        pos.z += (dz / d) * push;
      } else {
        pos.z += radius;
      }
    }
  }
}

function createSpeechSprite() {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false }));
  sprite.scale.set(5.4, 1.35, 1);
  sprite.position.set(0, 6.2, 0);
  sprite.renderOrder = 12;
  sprite.visible = false;

  let lastText = '';
  function setText(text) {
    if (!text) {
      sprite.visible = false;
      lastText = '';
      return;
    }
    sprite.visible = true;
    if (text === lastText) return;
    lastText = text;
    ctx.clearRect(0, 0, 512, 128);
    ctx.font = '700 28px Fredoka, sans-serif';
    const w = Math.min(480, ctx.measureText(text).width + 44);
    const x = (512 - w) / 2;
    ctx.fillStyle = 'rgba(15, 23, 42, 0.88)';
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(x, 22, w, 74, 24);
    else ctx.rect(x, 22, w, 74);
    ctx.fill();
    ctx.strokeStyle = '#f472b6';
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.fillStyle = '#fdf2f8';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, 256, 59);
    tex.needsUpdate = true;
  }

  return { sprite, setText };
}

function buildGrandmaMesh() {
  const group = new THREE.Group();
  const mat = (c, rough = 0.65, metal = 0.05) => new THREE.MeshStandardMaterial({ color: c, roughness: rough, metalness: metal });

  const skinMat = mat('#fbdcc4', 0.6);
  const dressMat = mat('#9333ea', 0.72);
  const apronMat = mat('#fdf2f8', 0.8);
  const trimMat = mat('#f472b6', 0.55);
  const hairMat = mat('#e2e8f0', 0.75);
  const slipperMat = mat('#ec4899', 0.65);
  const woodMat = mat('#92400e', 0.7);
  const handleMat = mat('#dc2626', 0.5);

  const part = (geo, m) => {
    const mesh = new THREE.Mesh(geo, m);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
  };

  const body = new THREE.Group();
  group.add(body);

  // Dress & Apron
  const torso = part(new THREE.BoxGeometry(1.9, 2.0, 1.15), dressMat);
  torso.position.y = 2.7;
  body.add(torso);

  const skirt = part(new THREE.CylinderGeometry(0.95, 1.25, 1.3, 12), dressMat);
  skirt.position.y = 1.3;
  body.add(skirt);

  const apron = part(new THREE.BoxGeometry(1.35, 1.9, 0.14), apronMat);
  apron.position.set(0, -0.25, 0.58);
  torso.add(apron);

  const pocket = part(new THREE.BoxGeometry(0.65, 0.45, 0.08), trimMat);
  pocket.position.set(0, -0.35, 0.08);
  apron.add(pocket);

  // Head, Glasses & Silver Bun
  const head = part(new THREE.SphereGeometry(0.64, 20, 16), skinMat);
  head.position.y = 4.35;
  body.add(head);

  const hairCap = part(new THREE.SphereGeometry(0.67, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.55), hairMat);
  hairCap.position.y = 0.06;
  head.add(hairCap);

  const bun = part(new THREE.SphereGeometry(0.32, 14, 12), hairMat);
  bun.position.set(0, 0.58, -0.34);
  head.add(bun);

  // Gold wire glasses
  const glassMat = mat('#fbbf24', 0.25, 0.8);
  [-0.22, 0.22].forEach((gx) => {
    const rim = part(new THREE.TorusGeometry(0.14, 0.025, 8, 16), glassMat);
    rim.position.set(gx, 0.05, 0.61);
    head.add(rim);
  });
  const bridge = part(new THREE.BoxGeometry(0.16, 0.03, 0.03), glassMat);
  bridge.position.set(0, 0.05, 0.61);
  head.add(bridge);

  // Arms + Giant Rolling Pin
  const makeArm = (x) => {
    const pivot = new THREE.Group();
    pivot.position.set(x, 3.45, 0);
    const sleeve = part(new THREE.BoxGeometry(0.65, 0.8, 0.68), dressMat);
    sleeve.position.y = -0.32;
    const arm = part(new THREE.BoxGeometry(0.52, 0.85, 0.52), skinMat);
    arm.position.y = -1.05;
    pivot.add(sleeve, arm);
    body.add(pivot);
    return pivot;
  };
  const armL = makeArm(-1.28);
  const armR = makeArm(1.28);

  const pinGroup = new THREE.Group();
  pinGroup.position.set(0, -1.45, 0.35);
  pinGroup.rotation.x = Math.PI / 2;
  const pinBody = part(new THREE.CylinderGeometry(0.22, 0.22, 1.3, 12), woodMat);
  pinBody.position.y = 0.8;
  const pinHandle1 = part(new THREE.CylinderGeometry(0.08, 0.08, 0.45, 8), handleMat);
  pinHandle1.position.y = 0.05;
  const pinHandle2 = part(new THREE.CylinderGeometry(0.08, 0.08, 0.45, 8), handleMat);
  pinHandle2.position.y = 1.55;
  pinGroup.add(pinBody, pinHandle1, pinHandle2);
  armR.add(pinGroup);

  // Legs & Slippers
  const makeLeg = (x) => {
    const pivot = new THREE.Group();
    pivot.position.set(x, 0.9, 0);
    const leg = part(new THREE.BoxGeometry(0.55, 0.7, 0.55), skinMat);
    leg.position.y = -0.35;
    const slipper = part(new THREE.BoxGeometry(0.62, 0.28, 0.88), slipperMat);
    slipper.position.set(0, -0.75, 0.12);
    pivot.add(leg, slipper);
    body.add(pivot);
    return pivot;
  };
  const legL = makeLeg(-0.42);
  const legR = makeLeg(0.42);

  const speech = createSpeechSprite();
  group.add(speech.sprite);

  let walkPhase = 0;
  function animate(speed, isChasing, dt) {
    if (speed > 0.3) {
      walkPhase += dt * (isChasing ? 12 : 7.5);
      const s = Math.sin(walkPhase) * (isChasing ? 0.85 : 0.55);
      legL.rotation.x = s;
      legR.rotation.x = -s;
      armL.rotation.x = -s * 0.7;
      armR.rotation.x = isChasing ? (-1.5 + Math.sin(walkPhase * 1.4) * 0.9) : s * 0.7;
      body.position.y = Math.abs(Math.sin(walkPhase)) * (isChasing ? 0.16 : 0.07);
    } else {
      walkPhase += dt * 2.2;
      legL.rotation.x *= 0.85;
      legR.rotation.x *= 0.85;
      armL.rotation.x *= 0.85;
      armR.rotation.x = isChasing ? -1.4 : armR.rotation.x * 0.85;
      body.position.y = Math.sin(walkPhase) * 0.03;
    }
  }

  return { group, animate, setSpeech: speech.setText };
}

export function createGrandmaAI(scene, worldData = {}) {
  const waypoints = Array.isArray(worldData.waypoints) ? worldData.waypoints : [];
  const colliders = Array.isArray(worldData.colliders) ? worldData.colliders : [];
  const hidingSpots = Array.isArray(worldData.hidingSpots) ? worldData.hidingSpots : [];
  const spawn = worldData.grandmaSpawn || new THREE.Vector3(10, 0, -10);

  const wpMap = new Map();
  waypoints.forEach((wp) => wpMap.set(wp.id, wp));

  const meshObj = buildGrandmaMesh();
  meshObj.group.position.copy(spawn);
  scene.add(meshObj.group);

  let state = 'patrol'; // 'patrol' | 'investigate' | 'chase' | 'search'
  let path = [];
  let pathIdx = 0;
  let pauseTimer = 0;
  let repathTimer = 0;
  let lostSightTimer = 0;
  let searchSpot = null;
  let investigatePos = null;
  let lastKnownPos = null;
  let currentSpeech = '';
  let speechTimer = 0;
  let currentSpeed = 0;
  const visitedWps = new Set();

  function say(text, duration = 2.8) {
    currentSpeech = text || '';
    speechTimer = text ? duration : 0;
    meshObj.setSpeech(currentSpeech);
  }

  function findNearestWaypoint(x, z) {
    let best = null;
    let bestScore = Infinity;
    for (const wp of waypoints) {
      const d = Math.hypot(wp.x - x, wp.z - z);
      const los = hasLineOfSight(x, z, wp.x, wp.z, colliders);
      const score = los ? d : d + 18;
      if (score < bestScore) {
        bestScore = score;
        best = wp;
      }
    }
    return best;
  }

  function computePath(fromX, fromZ, toX, toZ) {
    if (!waypoints.length || hasLineOfSight(fromX, fromZ, toX, toZ, colliders)) {
      return [{ x: toX, z: toZ }];
    }
    const startWp = findNearestWaypoint(fromX, fromZ);
    const endWp = findNearestWaypoint(toX, toZ);
    if (!startWp || !endWp) return [{ x: toX, z: toZ }];

    // BFS shortest hop/distance over waypoint graph
    const dist = new Map([[startWp.id, 0]]);
    const prev = new Map();
    const queue = [startWp.id];
    while (queue.length) {
      queue.sort((a, b) => (dist.get(a) ?? Infinity) - (dist.get(b) ?? Infinity));
      const curId = queue.shift();
      if (curId === endWp.id) break;
      const curWp = wpMap.get(curId);
      if (!curWp) continue;
      for (const nId of curWp.neighbors || []) {
        const nWp = wpMap.get(nId);
        if (!nWp) continue;
        const alt = (dist.get(curId) ?? Infinity) + Math.hypot(nWp.x - curWp.x, nWp.z - curWp.z);
        if (alt < (dist.get(nId) ?? Infinity)) {
          dist.set(nId, alt);
          prev.set(nId, curId);
          queue.push(nId);
        }
      }
    }

    const pts = [];
    let step = endWp.id;
    while (step !== undefined) {
      const wp = wpMap.get(step);
      if (wp) pts.unshift({ x: wp.x, z: wp.z });
      step = prev.get(step);
    }
    pts.push({ x: toX, z: toZ });
    return pts;
  }

  function pickNextPatrolTarget(priorityPoints = []) {
    if (!waypoints.length) {
      path = [{ x: spawn.x + (Math.random() - 0.5) * 10, z: spawn.z + (Math.random() - 0.5) * 10 }];
      pathIdx = 0;
      return;
    }
    let candidates = waypoints.filter((w) => !visitedWps.has(w.id));
    if (!candidates.length) {
      visitedWps.clear();
      candidates = waypoints;
    }
    let chosen = candidates[Math.floor(Math.random() * candidates.length)];
    if (priorityPoints.length && Math.random() < 0.45) {
      const targetPt = priorityPoints[Math.floor(Math.random() * priorityPoints.length)];
      const near = findNearestWaypoint(targetPt.x, targetPt.z);
      if (near) chosen = near;
    }
    visitedWps.add(chosen.id);
    path = computePath(meshObj.group.position.x, meshObj.group.position.z, chosen.x, chosen.z);
    pathIdx = 0;
  }

  function notifyNoise(pos, strength = 1, label = '') {
    if (!pos || state === 'chase') return;
    const dist = Math.hypot(pos.x - meshObj.group.position.x, pos.z - meshObj.group.position.z);
    if (dist > 14 + strength * 12) return;
    state = 'investigate';
    investigatePos = new THREE.Vector3(pos.x, 0, pos.z);
    pauseTimer = 0;
    path = computePath(meshObj.group.position.x, meshObj.group.position.z, pos.x, pos.z);
    pathIdx = 0;
    say(label === 'cookie' ? 'Ooh! Fresh cookies?!' : pickRandom(INVESTIGATE_LINES));
  }

  function canSeePlayer(playerPos, isHidden) {
    if (!playerPos || isHidden) return false;
    const gx = meshObj.group.position.x;
    const gz = meshObj.group.position.z;
    const dx = playerPos.x - gx;
    const dz = playerPos.z - gz;
    const dist = Math.hypot(dx, dz);
    if (dist > 19) return false;
    if (!hasLineOfSight(gx, gz, playerPos.x, playerPos.z, colliders)) return false;
    if (dist <= 3.8) return true; // Close-range awareness
    const fwdX = Math.sin(meshObj.group.rotation.y);
    const fwdZ = Math.cos(meshObj.group.rotation.y);
    const dot = (dx * fwdX + dz * fwdZ) / (dist || 1);
    return dot >= Math.cos(Math.PI * 0.38);
  }

  function moveAlongPath(speed, dt) {
    if (pathIdx >= path.length) {
      currentSpeed = 0;
      return true;
    }
    const target = path[pathIdx];
    const pos = meshObj.group.position;
    const dx = target.x - pos.x;
    const dz = target.z - pos.z;
    const dist = Math.hypot(dx, dz);
    if (dist < 0.75) {
      pathIdx += 1;
      if (pathIdx >= path.length) {
        currentSpeed = 0;
        return true;
      }
      return false;
    }
    const step = Math.min(dist, speed * dt);
    pos.x += (dx / dist) * step;
    pos.z += (dz / dist) * step;
    resolveCircleCollisions(pos, 0.75, colliders);
    currentSpeed = speed;

    const targetYaw = Math.atan2(dx, dz);
    let diff = targetYaw - meshObj.group.rotation.y;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    meshObj.group.rotation.y += diff * Math.min(1, dt * 10);
    return false;
  }

  function reset() {
    meshObj.group.position.copy(spawn);
    meshObj.group.rotation.y = 0;
    state = 'patrol';
    path = [];
    pathIdx = 0;
    pauseTimer = 0.6;
    lostSightTimer = 0;
    searchSpot = null;
    investigatePos = null;
    lastKnownPos = null;
    visitedWps.clear();
    say(pickRandom(PATROL_LINES), 2.5);
  }

  function update(dt, players = [], priorityPoints = []) {
    if (speechTimer > 0) {
      speechTimer -= dt;
      if (speechTimer <= 0) say('');
    }

    // Find closest visible unhidden player
    let visibleTarget = null;
    let visibleDist = Infinity;
    for (const p of players) {
      if (!p || p.escaped || p.caught) continue;
      const d = Math.hypot(p.pos.x - meshObj.group.position.x, p.pos.z - meshObj.group.position.z);
      if (canSeePlayer(p.pos, p.hidden) && d < visibleDist) {
        visibleDist = d;
        visibleTarget = p;
      }
      // If a player sprints close without hiding, trigger investigate
      if (!p.hidden && p.sprinting && d < 12 && state === 'patrol') {
        notifyNoise(p.pos, 0.8, 'footsteps');
      }
    }

    if (visibleTarget) {
      if (state !== 'chase') {
        state = 'chase';
        say(pickRandom(CHASE_LINES), 2.6);
      }
      lostSightTimer = 0;
      lastKnownPos = visibleTarget.pos.clone();
      repathTimer -= dt;
      if (repathTimer <= 0 || !path.length) {
        repathTimer = 0.35;
        path = computePath(meshObj.group.position.x, meshObj.group.position.z, visibleTarget.pos.x, visibleTarget.pos.z);
        pathIdx = 0;
      }
    } else if (state === 'chase') {
      lostSightTimer += dt;
      if (lostSightTimer > 2.8) {
        // Did they duck into a nearby hiding spot?
        const nearSpot = lastKnownPos && hidingSpots.find((s) => Math.hypot(s.pos.x - lastKnownPos.x, s.pos.z - lastKnownPos.z) < 4.5);
        if (nearSpot) {
          state = 'search';
          searchSpot = nearSpot;
          path = computePath(meshObj.group.position.x, meshObj.group.position.z, nearSpot.peekPos.x, nearSpot.peekPos.z);
          pathIdx = 0;
          say(pickRandom(SEARCH_LINES), 2.5);
        } else {
          state = 'investigate';
          investigatePos = lastKnownPos ? lastKnownPos.clone() : meshObj.group.position.clone();
          path = computePath(meshObj.group.position.x, meshObj.group.position.z, investigatePos.x, investigatePos.z);
          pathIdx = 0;
          say(pickRandom(INVESTIGATE_LINES), 2.4);
        }
      }
    }

    let caughtPlayer = null;
    const speed = state === 'chase' ? 9.2 : state === 'investigate' ? 6.4 : state === 'search' ? 6.0 : 5.2;

    if (pauseTimer > 0) {
      pauseTimer -= dt;
      currentSpeed = 0;
      meshObj.group.rotation.y += Math.sin(performance.now() * 0.004) * dt * 1.4;
      if (pauseTimer <= 0) {
        if (state === 'investigate') {
          const nearSpot = hidingSpots.find((s) => Math.hypot(s.pos.x - meshObj.group.position.x, s.pos.z - meshObj.group.position.z) < 5.5);
          if (nearSpot && Math.random() < 0.65) {
            state = 'search';
            searchSpot = nearSpot;
            path = computePath(meshObj.group.position.x, meshObj.group.position.z, nearSpot.peekPos.x, nearSpot.peekPos.z);
            pathIdx = 0;
            say(pickRandom(SEARCH_LINES), 2.2);
          } else {
            state = 'patrol';
            pickNextPatrolTarget(priorityPoints);
          }
        } else if (state === 'search') {
          state = 'patrol';
          searchSpot = null;
          pickNextPatrolTarget(priorityPoints);
        } else {
          pickNextPatrolTarget(priorityPoints);
        }
      }
    } else {
      if (!path.length) pickNextPatrolTarget(priorityPoints);
      const arrived = moveAlongPath(speed, dt);
      if (arrived) {
        if (state === 'search' && searchSpot) {
          // Check if any player is hiding in this exact spot!
          for (const p of players) {
            if (!p || p.escaped || p.caught) continue;
            if (p.hidden && p.hidingSpotId === searchSpot.id) {
              caughtPlayer = p;
              say('Found you!! 👵', 2.5);
              break;
            }
          }
          pauseTimer = 1.4;
        } else if (state === 'investigate') {
          pauseTimer = 2.0;
        } else {
          pauseTimer = 0.7;
          if (Math.random() < 0.35 && !currentSpeech) say(pickRandom(PATROL_LINES), 2.2);
        }
      }
    }

    // Direct catch check when chasing or bumping into an unhidden player
    if (!caughtPlayer) {
      for (const p of players) {
        if (!p || p.escaped || p.caught || p.hidden) continue;
        const d = Math.hypot(p.pos.x - meshObj.group.position.x, p.pos.z - meshObj.group.position.z);
        if (d < 1.85) {
          caughtPlayer = p;
          say('Gotcha! Bedtime!', 2.5);
          break;
        }
      }
    }

    meshObj.animate(currentSpeed, state === 'chase', dt);

    return {
      state,
      pos: meshObj.group.position,
      yaw: meshObj.group.rotation.y,
      caughtPlayer,
      speech: currentSpeech,
    };
  }

  function getState() {
    return {
      x: Number(meshObj.group.position.x.toFixed(2)),
      y: Number(meshObj.group.position.y.toFixed(2)),
      z: Number(meshObj.group.position.z.toFixed(2)),
      yaw: Number(meshObj.group.rotation.y.toFixed(3)),
      state,
      say: currentSpeech,
      speed: Number(currentSpeed.toFixed(2)),
    };
  }

  function applyNetworkState(net, dt = 0.016) {
    if (!net) return;
    const k = 1 - Math.exp(-12 * dt);
    if (typeof net.x === 'number' && typeof net.z === 'number') {
      meshObj.group.position.x += (net.x - meshObj.group.position.x) * k;
      meshObj.group.position.y += ((net.y || 0) - meshObj.group.position.y) * k;
      meshObj.group.position.z += (net.z - meshObj.group.position.z) * k;
    }
    if (typeof net.yaw === 'number') {
      let diff = net.yaw - meshObj.group.rotation.y;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      meshObj.group.rotation.y += diff * k;
    }
    if (net.state) state = net.state;
    if (typeof net.say === 'string') meshObj.setSpeech(net.say);
    meshObj.animate(net.speed || 0, state === 'chase', dt);
  }

  return {
    group: meshObj.group,
    get state() { return state; },
    reset,
    notifyNoise,
    update,
    getState,
    applyNetworkState,
  };
}
