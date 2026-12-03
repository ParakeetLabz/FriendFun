// Forest Creatures AI (Forest Deer Stalker + Territorial & Night-Hunting Wolf Packs) for 99 Nights in the Forest.
import * as THREE from 'three';
import { WORLD_HALF, MINE_CENTER } from './world.js';

function buildDeerMesh() {
  const group = new THREE.Group();
  const furMat = new THREE.MeshStandardMaterial({ color: '#3b2416', roughness: 0.8 });
  const darkMat = new THREE.MeshStandardMaterial({ color: '#1f120b', roughness: 0.85 });
  const antlerMat = new THREE.MeshStandardMaterial({ color: '#a16207', roughness: 0.65 });
  const eyeMat = new THREE.MeshBasicMaterial({ color: '#ff2e4c' });

  const part = (geo, m) => {
    const mesh = new THREE.Mesh(geo, m);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
  };

  const body = part(new THREE.BoxGeometry(1.4, 1.35, 2.5), furMat);
  body.position.y = 2.65;
  group.add(body);

  const neck = part(new THREE.BoxGeometry(0.65, 1.85, 0.7), furMat);
  neck.position.set(0, 3.85, 1.0);
  neck.rotation.x = 0.16;
  group.add(neck);

  const head = part(new THREE.BoxGeometry(0.95, 0.9, 1.25), furMat);
  head.position.set(0, 4.9, 1.35);
  group.add(head);

  const snout = part(new THREE.BoxGeometry(0.55, 0.45, 0.6), darkMat);
  snout.position.set(0, -0.15, 0.72);
  head.add(snout);

  [-0.28, 0.28].forEach((ex) => {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.12, 10, 10), eyeMat);
    eye.position.set(ex, 0.1, 0.64);
    head.add(eye);
  });

  [-0.32, 0.32].forEach((ax) => {
    const stem = part(new THREE.CylinderGeometry(0.06, 0.08, 1.35, 6), antlerMat);
    stem.position.set(ax, 0.95, -0.1);
    stem.rotation.z = ax > 0 ? -0.25 : 0.25;
    head.add(stem);

    const tine = part(new THREE.CylinderGeometry(0.04, 0.05, 0.65, 6), antlerMat);
    tine.position.set(ax * 1.4, 1.2, 0.15);
    tine.rotation.x = 0.55;
    head.add(tine);
  });

  const legs = [];
  [[-0.48, 0.9], [0.48, 0.9], [-0.48, -0.9], [0.48, -0.9]].forEach(([lx, lz]) => {
    const pivot = new THREE.Group();
    pivot.position.set(lx, 2.0, lz);
    const leg = part(new THREE.BoxGeometry(0.36, 2.0, 0.38), darkMat);
    leg.position.y = -1.0;
    pivot.add(leg);
    group.add(pivot);
    legs.push(pivot);
  });

  return { group, head, legs, eyeMat };
}

function buildWolfMesh(isAlpha = false) {
  const group = new THREE.Group();
  const furMat = new THREE.MeshStandardMaterial({
    color: isAlpha ? '#3b0764' : '#1e1b2e',
    roughness: 0.72,
  });
  const eyeMat = new THREE.MeshBasicMaterial({ color: isAlpha ? '#f97316' : '#38bdf8' });

  const part = (geo, m) => {
    const mesh = new THREE.Mesh(geo, m);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
  };

  const body = part(new THREE.BoxGeometry(0.95, 0.85, 1.75), furMat);
  body.position.y = 1.15;
  group.add(body);

  const head = part(new THREE.BoxGeometry(0.72, 0.68, 0.88), furMat);
  head.position.set(0, 1.55, 1.05);
  group.add(head);

  [-0.22, 0.22].forEach((ex) => {
    const ear = part(new THREE.ConeGeometry(0.14, 0.35, 4), furMat);
    ear.position.set(ex, 0.48, -0.1);
    head.add(ear);

    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.085, 8, 8), eyeMat);
    eye.position.set(ex * 0.9, 0.08, 0.45);
    head.add(eye);
  });

  const tail = part(new THREE.BoxGeometry(0.22, 0.22, 0.75), furMat);
  tail.position.set(0, 1.25, -1.1);
  tail.rotation.x = 0.45;
  group.add(tail);

  const legs = [];
  [[-0.32, 0.6], [0.32, 0.6], [-0.32, -0.6], [0.32, -0.6]].forEach(([lx, lz]) => {
    const pivot = new THREE.Group();
    pivot.position.set(lx, 0.8, lz);
    const leg = part(new THREE.BoxGeometry(0.24, 0.8, 0.26), furMat);
    leg.position.y = -0.4;
    pivot.add(leg);
    group.add(pivot);
    legs.push(pivot);
  });

  if (isAlpha) group.scale.setScalar(1.32);

  return { group, head, legs, eyeMat, furMat };
}

function animateQuadruped(meshObj, speed, dt) {
  meshObj.phase = (meshObj.phase || 0) + dt * (speed > 0.4 ? 11 : 2.2);
  const amp = speed > 0.4 ? 0.68 : 0.04;
  const s = Math.sin(meshObj.phase) * amp;
  if (meshObj.legs?.length === 4) {
    meshObj.legs[0].rotation.x = s;
    meshObj.legs[1].rotation.x = -s;
    meshObj.legs[2].rotation.x = -s;
    meshObj.legs[3].rotation.x = s;
  }
}

export function createForestCreatures(scene) {
  const deerMesh = buildDeerMesh();
  scene.add(deerMesh.group);

  const deer = {
    id: 'deer',
    ...deerMesh,
    pos: deerMesh.group.position,
    angle: Math.random() * Math.PI * 2,
    active: true,
    scared: false,
    stunTimer: 0,
    hitCooldown: 0,
    speed: 0,
  };

  const wolves = [];

  function addWolf(opts) {
    const wm = buildWolfMesh(!!opts.isAlpha);
    scene.add(wm.group);
    wolves.push({
      id: opts.id,
      role: opts.role, // 'night' | 'guard' | 'cave'
      guardTarget: opts.guardTarget || null,
      homePos: opts.homePos ? opts.homePos.clone() : new THREE.Vector3(),
      isAlpha: !!opts.isAlpha,
      ...wm,
      pos: wm.group.position,
      angle: opts.angle || 0,
      active: !!opts.active,
      hp: opts.isAlpha ? 110 : 50,
      maxHp: opts.isAlpha ? 110 : 50,
      scared: false,
      stunTimer: 0,
      hitCooldown: 0,
      lungeTimer: 0,
      lungeCd: 0,
      telegraphTimer: 0,
      flashTimer: 0,
      respawnTimer: 0,
      speed: 0,
    });
  }

  // 5 Night Prowler Wolves
  for (let i = 0; i < 5; i++) {
    addWolf({
      id: `wolf_night_${i + 1}`,
      role: 'night',
      isAlpha: i === 4,
      angle: (i * Math.PI * 2) / 5,
      active: i < 2,
    });
  }

  // Territorial Guard Wolves at the 4 Friend Locations
  const guardSpecs = [
    { target: 'maya', x: -48, z: -44, count: 2, alphaLast: false },
    { target: 'leo', x: -52, z: 46, count: 2, alphaLast: true },
    { target: 'chloe', x: 46, z: 50, count: 3, alphaLast: true },
    { target: 'sam', x: 66, z: -58, count: 3, alphaLast: true },
  ];
  for (const spec of guardSpecs) {
    for (let i = 0; i < spec.count; i++) {
      const a = (i / spec.count) * Math.PI * 2;
      addWolf({
        id: `wolf_guard_${spec.target}_${i}`,
        role: 'guard',
        guardTarget: spec.target,
        homePos: new THREE.Vector3(spec.x + Math.cos(a) * 4.5, 0, spec.z + Math.sin(a) * 4.5),
        isAlpha: spec.alphaLast && i === spec.count - 1,
        angle: a,
        active: true,
      });
    }
  }

  // 2 Cave Wolves inside the Mine
  for (let i = 0; i < 2; i++) {
    const a = i * Math.PI;
    addWolf({
      id: `wolf_cave_${i}`,
      role: 'cave',
      homePos: new THREE.Vector3(MINE_CENTER.x + Math.cos(a) * 7, 0, MINE_CENTER.z + Math.sin(a) * 7),
      isAlpha: i === 1,
      angle: a,
      active: true,
    });
  }

  function resetAll(nightNum = 1) {
    const da = Math.random() * Math.PI * 2;
    deer.active = true;
    deer.stunTimer = 0;
    deer.hitCooldown = 0;
    deer.pos.set(Math.cos(da) * 34, 0, Math.sin(da) * 34);

    const activeNightCount = Math.min(5, 2 + Math.floor((nightNum - 1) / 2));
    let nightIdx = 0;
    for (const w of wolves) {
      w.hp = w.maxHp;
      w.stunTimer = 0;
      w.hitCooldown = 0;
      w.lungeTimer = 0;
      w.lungeCd = 0;
      w.telegraphTimer = 0;
      w.respawnTimer = 0;
      if (w.role === 'night') {
        w.active = nightIdx < activeNightCount;
        const wa = da + ((nightIdx + 1) * Math.PI * 2) / 5;
        w.pos.set(Math.cos(wa) * 30, 0, Math.sin(wa) * 30);
        nightIdx++;
      } else {
        w.active = true;
        w.pos.copy(w.homePos);
      }
      w.group.visible = w.active;
    }
  }

  function resetNight(nightNum = 1) {
    deer.active = true;
    deer.stunTimer = 0;
    deer.hitCooldown = 0;
    const da = Math.random() * Math.PI * 2;
    deer.pos.set(Math.cos(da) * 34, 0, Math.sin(da) * 34);

    const activeNightCount = Math.min(5, 2 + Math.floor((nightNum - 1) / 2));
    let nightIdx = 0;
    for (const w of wolves) {
      if (w.role === 'night') {
        w.active = nightIdx < activeNightCount;
        w.hp = w.maxHp;
        w.stunTimer = 0;
        w.hitCooldown = 0;
        w.lungeTimer = 0;
        w.lungeCd = 0;
        w.telegraphTimer = 0;
        const wa = da + ((nightIdx + 1) * Math.PI * 2) / 5;
        w.pos.set(Math.cos(wa) * 30, 0, Math.sin(wa) * 30);
        w.group.visible = w.active;
        nightIdx++;
      }
    }
  }

  resetAll(1);

  const clampBound = WORLD_HALF - 1;

  function steerCreature(c, targetX, targetZ, moveSpeed, safeRadius, walls, dt) {
    const dx = targetX - c.pos.x;
    const dz = targetZ - c.pos.z;
    const dist = Math.hypot(dx, dz) || 1;
    const step = Math.min(dist, moveSpeed * dt);
    let nx = c.pos.x + (dx / dist) * step;
    let nz = c.pos.z + (dz / dist) * step;

    if (safeRadius > 0) {
      const rFromFire = Math.hypot(nx, nz);
      if (rFromFire < safeRadius) {
        const k = safeRadius / Math.max(0.01, rFromFire);
        nx *= k;
        nz *= k;
      }
    }

    let blockedWall = null;
    for (const w of walls || []) {
      if (!w || !w.built || w.hp <= 0) continue;
      if (Math.hypot(nx - w.pos.x, nz - w.pos.z) < 2.35) {
        blockedWall = w;
        break;
      }
    }
    if (blockedWall) {
      blockedWall.hp = Math.max(0, blockedWall.hp - (c.isAlpha ? 22 : 14) * dt);
      if (blockedWall.hp <= 0) blockedWall.setBuilt(false, 0);
      c.speed = 0;
    } else {
      c.pos.x = Math.max(-clampBound, Math.min(clampBound, nx));
      c.pos.z = Math.max(-clampBound, Math.min(clampBound, nz));
      c.speed = moveSpeed;
    }

    const yaw = Math.atan2(dx, dz);
    let diff = yaw - c.group.rotation.y;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    c.group.rotation.y += diff * Math.min(1, dt * 8);
  }

  function updateDeer(isNight, safeRadius, players, walls, dt, hits, isBloodMoon = false) {
    deer.group.visible = true;
    if (deer.hitCooldown > 0) deer.hitCooldown -= dt;
    if (deer.stunTimer > 0) deer.stunTimer -= dt;
    deer.eyeMat.color.setHex(isNight ? 0xff1e42 : 0x7f1d1d);

    if (!isNight) {
      deer.angle += dt * 0.16;
      const tx = Math.cos(deer.angle) * 44;
      const tz = Math.sin(deer.angle) * 44;
      steerCreature(deer, tx, tz, 3.8, Math.max(24, safeRadius), walls, dt);
      animateQuadruped(deer, deer.speed, dt);
      return Infinity;
    }

    // Torch repel on Deer
    deer.scared = false;
    for (const p of players || []) {
      if (!p || !p.torchOn || p.hp <= 0) continue;
      const dx = deer.pos.x - p.pos.x;
      const dz = deer.pos.z - p.pos.z;
      const d = Math.hypot(dx, dz);
      const torchRange = 12 + (p.torchLevel || 1) * 2.5;
      if (d < torchRange && d > 0.1) {
        const fwdX = -Math.sin(p.yaw || 0);
        const fwdZ = -Math.cos(p.yaw || 0);
        const dot = (dx * fwdX + dz * fwdZ) / d;
        if (dot > 0.55) {
          deer.scared = true;
          deer.stunTimer = 0.65;
          const fleeX = deer.pos.x + (dx / d) * 8;
          const fleeZ = deer.pos.z + (dz / d) * 8;
          steerCreature(deer, fleeX, fleeZ, 7.2, safeRadius, walls, dt);
          animateQuadruped(deer, deer.speed, dt);
          return d;
        }
      }
    }

    let target = null;
    let bestD = Infinity;
    for (const p of players || []) {
      if (!p || p.hp <= 0) continue;
      const pFireDist = Math.hypot(p.pos.x, p.pos.z);
      const inSafeFire = safeRadius > 0 && pFireDist < safeRadius - 0.35;
      const d = Math.hypot(p.pos.x - deer.pos.x, p.pos.z - deer.pos.z);
      if (!inSafeFire && d < bestD) {
        bestD = d;
        target = p;
      }
    }

    if (target && deer.stunTimer <= 0) {
      steerCreature(deer, target.pos.x, target.pos.z, isBloodMoon ? 9.2 : 8.2, safeRadius, walls, dt);
      if (bestD < 2.1 && deer.hitCooldown <= 0) {
        deer.hitCooldown = 1.2;
        hits.push({ target, damage: isBloodMoon ? 30 : 24, by: 'Forest Deer' });
      }
    } else {
      deer.angle += dt * 0.32;
      const ring = Math.max(12, safeRadius + 3.0);
      steerCreature(deer, Math.cos(deer.angle) * ring, Math.sin(deer.angle) * ring, 4.6, safeRadius, walls, dt);
    }

    animateQuadruped(deer, deer.speed, dt);
    return bestD;
  }

  function updateWolf(w, isNight, safeRadius, players, walls, dt, hits) {
    if (!w.active) {
      w.group.visible = false;
      if (w.role === 'cave' && w.respawnTimer > 0) {
        w.respawnTimer -= dt;
        if (w.respawnTimer <= 0) {
          w.active = true;
          w.hp = w.maxHp;
          w.pos.copy(w.homePos);
        }
      }
      return Infinity;
    }

    w.group.visible = true;
    if (w.hitCooldown > 0) w.hitCooldown -= dt;
    if (w.stunTimer > 0) w.stunTimer -= dt;
    if (w.lungeCd > 0) w.lungeCd -= dt;
    if (w.flashTimer > 0) w.flashTimer -= dt;
    w.furMat.emissive.setHex(w.flashTimer > 0 ? 0xff4444 : 0x000000);

    // Eye color: bright red when lunging/telegraphing, glowing amber/cyan at night or aggro
    const aggroColor = w.telegraphTimer > 0 || w.lungeTimer > 0
      ? 0xef4444
      : (w.isAlpha ? 0xf97316 : 0x38bdf8);
    w.eyeMat.color.setHex(aggroColor);

    const isTerritorial = w.role === 'guard' || w.role === 'cave';

    // Night wolves prowl far out during daytime
    if (!isNight && !isTerritorial) {
      w.angle += dt * 0.22;
      const tx = Math.cos(w.angle) * 42;
      const tz = Math.sin(w.angle) * 42;
      steerCreature(w, tx, tz, 4.0, Math.max(24, safeRadius), walls, dt);
      animateQuadruped(w, w.speed, dt);
      return Infinity;
    }

    // Find target player
    let target = null;
    let bestD = Infinity;
    for (const p of players || []) {
      if (!p || p.hp <= 0) continue;
      const pFireDist = Math.hypot(p.pos.x, p.pos.z);
      const inSafeFire = isNight && safeRadius > 0 && pFireDist < safeRadius - 0.35;
      if (inSafeFire && !isTerritorial) continue;

      const d = Math.hypot(p.pos.x - w.pos.x, p.pos.z - w.pos.z);
      if (isTerritorial) {
        const dFromHome = Math.hypot(p.pos.x - w.homePos.x, p.pos.z - w.homePos.z);
        if (dFromHome > 21) continue;
      }
      if (d < bestD) {
        bestD = d;
        target = p;
      }
    }

    if (w.stunTimer > 0) {
      animateQuadruped(w, 0, dt);
      return bestD;
    }

    if (target) {
      // Telegraph -> Lunge pounce attack!
      if (w.telegraphTimer > 0) {
        w.telegraphTimer -= dt;
        w.speed = 0;
        const yaw = Math.atan2(target.pos.x - w.pos.x, target.pos.z - w.pos.z);
        w.group.rotation.y = yaw;
        if (w.telegraphTimer <= 0) {
          w.lungeTimer = 0.36;
          w.lungeCd = 2.6;
        }
        animateQuadruped(w, 0, dt);
        return bestD;
      }

      const baseSpd = w.isAlpha ? 9.4 : 8.8;
      const moveSpd = w.lungeTimer > 0 ? 15.2 : baseSpd;
      if (w.lungeTimer > 0) w.lungeTimer -= dt;

      if (bestD < 7.5 && bestD > 2.4 && w.lungeCd <= 0 && w.lungeTimer <= 0) {
        w.telegraphTimer = 0.24;
        return bestD;
      }

      steerCreature(w, target.pos.x, target.pos.z, moveSpd, isTerritorial ? 0 : safeRadius, walls, dt);
      if (bestD < 2.25 && w.hitCooldown <= 0) {
        w.hitCooldown = 1.05;
        hits.push({
          target,
          damage: w.isAlpha ? 24 : 15,
          by: w.isAlpha ? 'Alpha Wolf' : 'Shadow Wolf',
        });
      }
    } else if (isTerritorial) {
      w.angle += dt * 0.6;
      const px = w.homePos.x + Math.cos(w.angle) * 5.0;
      const pz = w.homePos.z + Math.sin(w.angle) * 5.0;
      steerCreature(w, px, pz, 4.2, 0, walls, dt);
    } else {
      w.angle += dt * 0.55;
      const ring = Math.max(11, safeRadius + 2.2);
      steerCreature(w, Math.cos(w.angle) * ring, Math.sin(w.angle) * ring, 5.2, safeRadius, walls, dt);
    }

    animateQuadruped(w, w.speed, dt);
    return bestD;
  }

  function update(dt, isNight, fireRadius, fireFuel, players = [], walls = [], isBloodMoon = false) {
    const safeRadius = isNight && fireFuel > 0 ? fireRadius : 0;
    const hits = [];
    let dangerDist = Infinity;

    const dDeer = updateDeer(isNight, safeRadius, players, walls, dt, hits, isBloodMoon);
    if (dDeer < dangerDist) dangerDist = dDeer;

    for (const w of wolves) {
      const dWolf = updateWolf(w, isNight, safeRadius, players, walls, dt, hits);
      if (dWolf < dangerDist) dangerDist = dWolf;
    }

    return { hits, dangerDist, deerScared: deer.scared };
  }

  function damageNearbyWolf(playerPos, yaw, range = 3.8, damage = 20, knockback = 4.5) {
    const fwdX = -Math.sin(yaw || 0);
    const fwdZ = -Math.cos(yaw || 0);
    let best = null;
    let bestD = Infinity;

    for (const w of wolves) {
      if (!w.active) continue;
      const dx = w.pos.x - playerPos.x;
      const dz = w.pos.z - playerPos.z;
      const d = Math.hypot(dx, dz);
      if (d > range) continue;
      const dot = d > 0.1 ? (dx * fwdX + dz * fwdZ) / d : 1;
      if (d < 2.2 || dot > 0.25) {
        if (d < bestD) {
          bestD = d;
          best = w;
        }
      }
    }

    if (!best) return null;

    best.hp = Math.max(0, best.hp - damage);
    best.stunTimer = 0.28;
    best.flashTimer = 0.14;
    best.telegraphTimer = 0;
    const kx = best.pos.x - playerPos.x;
    const kz = best.pos.z - playerPos.z;
    const kd = Math.hypot(kx, kz) || 1;
    best.pos.x = Math.max(-clampBound, Math.min(clampBound, best.pos.x + (kx / kd) * knockback));
    best.pos.z = Math.max(-clampBound, Math.min(clampBound, best.pos.z + (kz / kd) * knockback));

    const killed = best.hp <= 0;
    if (killed) {
      best.active = false;
      best.group.visible = false;
      if (best.role === 'cave') best.respawnTimer = 90;
    }

    return {
      wolf: best,
      killed,
      damage,
      isAlpha: best.isAlpha,
      pos: best.pos.clone(),
    };
  }

  function getGuardsAliveCount(friendId) {
    return wolves.filter((w) => w.active && w.role === 'guard' && w.guardTarget === friendId).length;
  }

  function getState() {
    return {
      deer: {
        x: Number(deer.pos.x.toFixed(2)),
        z: Number(deer.pos.z.toFixed(2)),
        yaw: Number(deer.group.rotation.y.toFixed(2)),
        active: deer.active,
        speed: Number(deer.speed.toFixed(1)),
      },
      wolves: wolves.map((w) => ({
        x: Number(w.pos.x.toFixed(2)),
        z: Number(w.pos.z.toFixed(2)),
        yaw: Number(w.group.rotation.y.toFixed(2)),
        active: w.active,
        hp: w.hp,
        speed: Number(w.speed.toFixed(1)),
      })),
    };
  }

  function applyNetworkState(net, dt = 0.016) {
    if (!net) return;
    const k = 1 - Math.exp(-12 * dt);
    const applyOne = (c, data) => {
      if (!data) return;
      c.active = !!data.active;
      c.group.visible = c.active;
      if (!c.active) return;
      c.pos.x += (data.x - c.pos.x) * k;
      c.pos.z += (data.z - c.pos.z) * k;
      let diff = (data.yaw || 0) - c.group.rotation.y;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      c.group.rotation.y += diff * k;
      animateQuadruped(c, data.speed || 0, dt);
    };
    applyOne(deer, net.deer);
    if (Array.isArray(net.wolves)) {
      wolves.forEach((w, i) => applyOne(w, net.wolves[i]));
    }
  }

  return {
    deer,
    wolves,
    update,
    damageNearbyWolf,
    getGuardsAliveCount,
    getState,
    applyNetworkState,
    resetAll,
    resetNight,
  };
}
