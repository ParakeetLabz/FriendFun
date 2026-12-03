// Enemies (Sentinel, Caster, Juggernaut, Rival Champion), Spirit Ally, Projectiles, Shards & Rune-Forging.
import * as THREE from 'three';
import { createAvatar } from '../game/avatar.js';
import { createBody, stepBody } from '../game/physics.js';

export const FORGE_COSTS = {
  monolith: 15,
  launchpad: 20,
  shrine: 30,
  spirit: 35,
};

export function createEntityManager({ scene, world, vfx, sfx, onFloatText }) {
  const enemies = [];
  const projectiles = [];
  const shards = [];
  const structures = [];
  let spirit = null;
  const _scratchA = new THREE.Vector3();
  const _scratchB = new THREE.Vector3();
  const _scratchMove = new THREE.Vector3();

  function makeEnemyMesh(type) {
    if (type === 'rival') {
      const av = createAvatar('Rival', {
        avatarColor: '#e11d48',
        skinTone: '#fbdcc4',
        pantsColor: '#0f172a',
        hairStyle: 'spiky',
        equipped: { face: 'fierce', hat: 'horns', back: 'cape', weapon: 'blaze_blade' },
      });
      return { group: av.group, avatar: av, aura: null, hpY: 6.8 };
    }

    const g = new THREE.Group();
    const isJugg = type === 'juggernaut';
    const isCast = type === 'caster';
    const s = isJugg ? 1.38 : isCast ? 0.96 : 1.02;

    const armorCol = isJugg ? '#334155' : isCast ? '#4c1d95' : '#7f1d1d';
    const trimCol = isJugg ? '#fb923c' : isCast ? '#e879f9' : '#facc15';
    const clothCol = isJugg ? '#1e293b' : isCast ? '#2e1065' : '#18181b';
    const skinCol = isJugg ? '#475569' : isCast ? '#c4b5fd' : '#d6d3d1';

    const armorMat = new THREE.MeshStandardMaterial({ color: armorCol, roughness: 0.42, metalness: 0.35 });
    const clothMat = new THREE.MeshStandardMaterial({ color: clothCol, roughness: 0.78 });
    const skinMat = new THREE.MeshStandardMaterial({ color: skinCol, roughness: 0.6 });
    const glowMat = new THREE.MeshStandardMaterial({
      color: trimCol, emissive: trimCol, emissiveIntensity: 0.85, roughness: 0.2,
    });
    const darkMetal = new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.35, metalness: 0.65 });

    const part = (geo, mat) => {
      const m = new THREE.Mesh(geo, mat);
      m.castShadow = true;
      m.receiveShadow = true;
      return m;
    };

    const rig = new THREE.Group();
    rig.scale.setScalar(s);
    g.add(rig);

    // Torso & Armor
    const torso = part(new THREE.BoxGeometry(1.75, 1.85, 1.0), armorMat);
    torso.position.y = 2.95;
    rig.add(torso);

    const chestCore = part(new THREE.BoxGeometry(0.65, 0.65, 1.06), glowMat);
    chestCore.position.y = 3.05;
    rig.add(chestCore);

    const belt = part(new THREE.BoxGeometry(1.82, 0.32, 1.06), darkMetal);
    belt.position.y = 2.05;
    rig.add(belt);

    // Shoulder Pauldrons
    const pGeo = new THREE.BoxGeometry(0.85, 0.62, 1.12);
    const pL = part(pGeo, isJugg ? glowMat : darkMetal);
    pL.position.set(-1.18, 3.65, 0);
    const pR = part(pGeo, isJugg ? glowMat : darkMetal);
    pR.position.set(1.18, 3.65, 0);
    rig.add(pL, pR);

    // Head + Helmet / Hood + Glowing Eyes
    const head = new THREE.Group();
    head.position.y = 4.55;
    const skull = part(new THREE.BoxGeometry(1.15, 1.15, 1.15), skinMat);
    const helm = part(new THREE.BoxGeometry(1.28, 0.65, 1.28), isCast ? clothMat : darkMetal);
    helm.position.y = 0.34;
    const eyeL = part(new THREE.BoxGeometry(0.24, 0.14, 0.12), glowMat);
    eyeL.position.set(-0.24, 0.02, 0.56);
    const eyeR = part(new THREE.BoxGeometry(0.24, 0.14, 0.12), glowMat);
    eyeR.position.set(0.24, 0.02, 0.56);
    head.add(skull, helm, eyeL, eyeR);

    if (isJugg) {
      const hornGeo = new THREE.ConeGeometry(0.18, 0.75, 6);
      const hL = part(hornGeo, glowMat); hL.position.set(-0.55, 0.75, 0.1); hL.rotation.z = 0.35;
      const hR = part(hornGeo, glowMat); hR.position.set(0.55, 0.75, 0.1); hR.rotation.z = -0.35;
      head.add(hL, hR);
    } else if (isCast) {
      const hoodPeak = part(new THREE.ConeGeometry(0.85, 1.0, 4), clothMat);
      hoodPeak.position.set(0, 0.85, -0.05);
      hoodPeak.rotation.y = Math.PI / 4;
      head.add(hoodPeak);
    }
    rig.add(head);

    // Articulated Arms + Weapon
    function makeArm(x) {
      const pivot = new THREE.Group();
      pivot.position.set(x, 3.6, 0);
      const upper = part(new THREE.BoxGeometry(0.62, 1.35, 0.62), armorMat);
      upper.position.y = -0.68;
      const hand = part(new THREE.BoxGeometry(0.52, 0.42, 0.52), skinMat);
      hand.position.y = -1.48;
      pivot.add(upper, hand);
      rig.add(pivot);
      return pivot;
    }
    const armL = makeArm(-1.25);
    const armR = makeArm(1.25);

    // Weapon in Right Hand
    const weapon = new THREE.Group();
    weapon.position.set(0, -1.5, 0.25);
    weapon.rotation.x = Math.PI / 2;
    if (isCast) {
      const staff = part(new THREE.CylinderGeometry(0.08, 0.08, 3.2, 8), darkMetal);
      staff.position.y = 1.1;
      const orb = part(new THREE.OctahedronGeometry(0.38, 0), glowMat);
      orb.position.y = 2.85;
      weapon.add(staff, orb);
    } else if (isJugg) {
      const haft = part(new THREE.CylinderGeometry(0.1, 0.1, 2.8, 8), darkMetal);
      haft.position.y = 1.1;
      const hammerHead = part(new THREE.BoxGeometry(1.3, 0.85, 0.85), glowMat);
      hammerHead.position.y = 2.45;
      weapon.add(haft, hammerHead);
    } else {
      const hilt = part(new THREE.BoxGeometry(0.45, 0.15, 0.2), darkMetal);
      hilt.position.y = 0.25;
      const blade = part(new THREE.BoxGeometry(0.24, 2.1, 0.08), glowMat);
      blade.position.y = 1.35;
      weapon.add(hilt, blade);
    }
    armR.add(weapon);

    // Articulated Legs + Boots
    function makeLeg(x) {
      const pivot = new THREE.Group();
      pivot.position.set(x, 1.95, 0);
      const leg = part(new THREE.BoxGeometry(0.74, 1.45, 0.78), clothMat);
      leg.position.y = -0.72;
      const boot = part(new THREE.BoxGeometry(0.8, 0.45, 1.02), darkMetal);
      boot.position.set(0, -1.68, 0.12);
      pivot.add(leg, boot);
      rig.add(pivot);
      return pivot;
    }
    const legL = makeLeg(-0.48);
    const legR = makeLeg(0.48);

    // Telegraph ring on ground
    const aura = new THREE.Mesh(
      new THREE.RingGeometry(1.35 * s, 1.75 * s, 22),
      new THREE.MeshBasicMaterial({ color: '#ef4444', side: THREE.DoubleSide, transparent: true, opacity: 0 }),
    );
    aura.rotation.x = -Math.PI / 2;
    aura.position.y = 0.15;
    g.add(aura);

    let phase = Math.random() * 6;
    let swingBurst = 0;
    const lerp = (a, b, k) => a + (b - a) * k;

    const anim = {
      swing() { swingBurst = 0.35; },
      animate(state, speed, moving, dt) {
        const k = 1 - Math.exp(-14 * dt);
        let aL = 0, aR = 0, lL = 0, lR = 0, lean = 0, bob = 0;
        if (state === 'stagger') {
          lean = -0.32;
          aL = -0.6; aR = -0.6;
        } else if (state === 'windup') {
          aR = -2.45; aL = -0.45; lean = -0.18;
        } else if (swingBurst > 0) {
          swingBurst = Math.max(0, swingBurst - dt);
          aR = 0.85; lean = 0.22;
        } else if (moving) {
          phase += dt * 9.0 * Math.max(0.7, speed / 12);
          const sw = Math.sin(phase) * 0.85;
          aL = sw; aR = -sw * 0.65; lL = -sw; lR = sw;
          lean = 0.12;
        } else {
          phase += dt * 2.5;
          const b = Math.sin(phase) * 0.05;
          aL = b; aR = -b;
          if (isCast) bob = 0.35 + Math.sin(phase * 1.4) * 0.22;
        }
        armL.rotation.x = lerp(armL.rotation.x, aL, k);
        armR.rotation.x = lerp(armR.rotation.x, aR, k);
        legL.rotation.x = lerp(legL.rotation.x, lL, k);
        legR.rotation.x = lerp(legR.rotation.x, lR, k);
        rig.rotation.x = lerp(rig.rotation.x, lean, k);
        rig.position.y = lerp(rig.position.y, bob, k);
      },
    };

    return { group: g, avatar: anim, aura, hpY: 5.7 * s };
  }

  function spawnEnemy(type, x, y, z, islandScale = 1) {
    const visual = makeEnemyMesh(type);
    const maxHp = Math.round(
      (type === 'juggernaut' ? 140 : type === 'rival' ? 180 : type === 'caster' ? 55 : 75) * islandScale,
    );

    const hpBar = new THREE.Group();
    hpBar.position.y = visual.hpY;
    const hpBg = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 0.26), new THREE.MeshBasicMaterial({ color: 0x0f172a, side: THREE.DoubleSide }));
    const hpFg = new THREE.Mesh(new THREE.PlaneGeometry(2.3, 0.18), new THREE.MeshBasicMaterial({ color: 0xef4444, side: THREE.DoubleSide }));
    hpFg.position.z = 0.02;
    hpBar.add(hpBg, hpFg);
    visual.group.add(hpBar);

    scene.add(visual.group);
    const body = createBody(x, y, z);
    enemies.push({
      type,
      body,
      group: visual.group,
      avatar: visual.avatar,
      aura: visual.aura,
      hpBar,
      hpFg,
      hp: maxHp,
      maxHp,
      knockVel: new THREE.Vector3(),
      state: 'chase', // 'chase' | 'windup' | 'recover' | 'stagger'
      stateTimer: 0,
      attackCd: 0.8 + Math.random() * 0.8,
      speed: type === 'rival' ? 15.5 : type === 'juggernaut' ? 8.5 : type === 'caster' ? 10.5 : 12.5,
      dmg: Math.round((type === 'juggernaut' ? 24 : type === 'rival' ? 20 : 14) * (0.9 + islandScale * 0.15)),
      hitPlayerThisSwing: false,
    });
  }

  function spawnShard(pos, value = 5) {
    const m = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.55, 0),
      new THREE.MeshStandardMaterial({ color: '#38bdf8', emissive: '#0ea5e9', emissiveIntensity: 0.8, roughness: 0.15 }),
    );
    m.position.set(pos.x, pos.y + 1.5, pos.z);
    scene.add(m);
    shards.push({
      mesh: m,
      vel: new THREE.Vector3((Math.random() - 0.5) * 10, 12 + Math.random() * 6, (Math.random() - 0.5) * 10),
      value,
      life: 18,
    });
  }

  function spawnProjectile(pos, dir, dmg, fromPlayer = false) {
    const m = new THREE.Mesh(
      new THREE.SphereGeometry(0.45, 10, 10),
      new THREE.MeshBasicMaterial({ color: fromPlayer ? 0x38bdf8 : 0xe879f9 }),
    );
    m.position.copy(pos);
    scene.add(m);
    projectiles.push({
      mesh: m,
      vel: dir.clone().multiplyScalar(fromPlayer ? 52 : 30),
      dmg,
      fromPlayer,
      life: 3.5,
    });
  }

  function forgeStructure(kind, pos, yaw) {
    const fwd = new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw));
    const placePos = pos.clone().addScaledVector(fwd, 5.5);

    if (kind === 'monolith') {
      const part = world.addForgePart({
        size: [5.5, 5.5, 2.0],
        pos: [placePos.x, placePos.y + 2.75, placePos.z],
        color: '#475569',
        emissive: '#38bdf8',
        emissiveIntensity: 0.25,
      });
      structures.push({ kind, part, life: 22 });
      vfx.spawnBurst(part.pos, '#38bdf8', 10, 12);
      sfx.forge();
      return true;
    }

    if (kind === 'launchpad') {
      const part = world.addForgePart({
        size: [4.2, 0.6, 4.2],
        pos: [placePos.x, placePos.y + 0.3, placePos.z],
        color: '#06b6d4',
        emissive: '#22d3ee',
        emissiveIntensity: 0.85,
        solid: false,
      });
      structures.push({ kind, part, life: 26, cd: 0 });
      vfx.spawnRing(placePos, '#22d3ee', 5, 0.3);
      sfx.forge();
      return true;
    }

    if (kind === 'shrine') {
      const part = world.addForgePart({
        size: [2.2, 4.2, 2.2],
        pos: [placePos.x, placePos.y + 2.1, placePos.z],
        color: '#10b981',
        emissive: '#34d399',
        emissiveIntensity: 0.9,
        solid: false,
      });
      structures.push({ kind, part, life: 16, healTick: 0 });
      vfx.spawnRing(placePos, '#34d399', 8, 0.45);
      sfx.forge();
      return true;
    }

    return false;
  }

  function summonSpirit(pos, empower = false) {
    if (spirit) {
      spirit.empowered = spirit.empowered || empower;
      spirit.life = 45;
      vfx.spawnRing(spirit.body.pos, '#34d399', 6, 0.3);
      return;
    }
    const av = createAvatar('DashSpirit', {
      avatarColor: '#10b981',
      skinTone: '#d1fae5',
      pantsColor: '#064e3b',
      hairStyle: 'bob',
      equipped: { aura: 'fire_aura' },
    });
    scene.add(av.group);
    spirit = {
      avatar: av,
      body: createBody(pos.x + 3, pos.y + 1, pos.z),
      attackCd: 0,
      life: 45,
      empowered: empower,
    };
    vfx.spawnBurst(spirit.body.pos, '#34d399', 14, 15);
    sfx.forge();
  }

  function disposeObj(obj) {
    if (!obj) return;
    scene.remove(obj);
    obj.traverse((o) => {
      if (o.geometry) o.geometry.dispose();
      if (o.material) {
        (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => {
          if (m.map) m.map.dispose();
          m.dispose();
        });
      }
    });
  }

  function damageEnemy(e, dmg, knockVec, isRingOut = false) {
    e.hp -= dmg;
    if (knockVec) {
      e.knockVel.add(knockVec);
      if (knockVec.y > 0) e.body.vel.y = Math.max(e.body.vel.y, knockVec.y);
    }
    e.hpFg.scale.x = Math.max(0.01, e.hp / e.maxHp);
    e.hpFg.position.x = -(1 - e.hpFg.scale.x) * 1.15;

    if (e.hp <= 0) {
      vfx.spawnBurst(e.body.pos.clone().add(new THREE.Vector3(0, 2, 0)), isRingOut ? '#38bdf8' : '#ef4444', 16, 20);
      const shardCount = e.type === 'juggernaut' || e.type === 'rival' ? 3 : 1;
      for (let i = 0; i < shardCount; i++) spawnShard(e.body.pos, isRingOut ? 8 : 5);
      disposeObj(e.group);
      return true;
    }
    return false;
  }

  function clearAll() {
    for (const e of enemies) disposeObj(e.group);
    enemies.length = 0;
    for (const p of projectiles) disposeObj(p.mesh);
    projectiles.length = 0;
    for (const s of shards) disposeObj(s.mesh);
    shards.length = 0;
    for (const st of structures) world.removeForgePart(st.part);
    structures.length = 0;
    if (spirit) {
      disposeObj(spirit.avatar.group);
      spirit = null;
    }
  }

  function update({ dt, t, playerBody, playerState, onPlayerHit, onPerfectParry, onRingOut, onShardPickup, onHeal }) {
    const tmpDir = new THREE.Vector3();

    // Update enemies
    for (let i = enemies.length - 1; i >= 0; i--) {
      const e = enemies[i];
      const toP = tmpDir.subVectors(playerBody.pos, e.body.pos);
      const flatDist = Math.hypot(toP.x, toP.z);
      const move = new THREE.Vector3();

      // Decay knockback velocity
      e.knockVel.multiplyScalar(Math.exp(-6.5 * dt));

      if (e.state === 'stagger') {
        e.stateTimer -= dt;
        if (e.aura) e.aura.material.opacity = 0;
        if (e.stateTimer <= 0) e.state = 'chase';
      } else if (e.state === 'windup') {
        e.stateTimer -= dt;
        if (e.aura) e.aura.material.opacity = 0.85;
        if (e.stateTimer <= 0) {
          // Execute attack!
          if (e.aura) e.aura.material.opacity = 0;
          if (e.avatar) e.avatar.swing();
          if (e.type === 'caster') {
            const aim = playerBody.pos.clone().add(new THREE.Vector3(0, 2.5, 0))
              .sub(e.body.pos.clone().add(new THREE.Vector3(0, 3, 0))).normalize();
            spawnProjectile(e.body.pos.clone().add(new THREE.Vector3(0, 3, 0)), aim, e.dmg, false);
            sfx.swing(1.4);
          } else if (flatDist < (e.type === 'juggernaut' ? 8.2 : 6.4) && Math.abs(playerBody.pos.y - e.body.pos.y) < 5) {
            // Check player parry / block / dodge
            if (playerState.parryWindow > 0) {
              onPerfectParry(e);
            } else if (playerState.invuln > 0) {
              // Dodged cleanly
            } else {
              const kb = toP.clone().setY(0).normalize().multiplyScalar(e.type === 'juggernaut' ? 36 : 22);
              onPlayerHit(e.dmg, kb, playerState.blocking);
            }
          }
          e.state = 'recover';
          e.stateTimer = 0.45;
          e.attackCd = e.type === 'caster' ? 1.8 : 1.1;
        }
      } else if (e.state === 'recover') {
        e.stateTimer -= dt;
        if (e.stateTimer <= 0) e.state = 'chase';
      } else {
        // Chase / kite
        e.attackCd -= dt;
        const desiredDist = e.type === 'caster' ? 18 : 4.2;
        if (flatDist > desiredDist) {
          move.set(toP.x, 0, toP.z).normalize();
        } else if (e.type === 'caster' && flatDist < 10) {
          move.set(-toP.x, 0, -toP.z).normalize();
        }

        const strikeRange = e.type === 'caster' ? 28 : e.type === 'juggernaut' ? 7.2 : 5.5;
        if (flatDist <= strikeRange && e.attackCd <= 0) {
          e.state = 'windup';
          e.stateTimer = e.type === 'juggernaut' ? 0.58 : 0.42;
          if (e.avatar) e.avatar.swing();
        }
      }

      // Apply knockback + movement
      const prevY = e.body.pos.y;
      const moveSpeedMod = e.speed / 16;
      stepBody(e.body, world.parts, dt, move, false, { speedMult: moveSpeedMod });
      e.body.pos.x += e.knockVel.x * dt;
      e.body.pos.z += e.knockVel.z * dt;
      if (e.body.pos.y > prevY + 0.1 && e.knockVel.y > 0) e.knockVel.y = 0;

      // Face player
      if (flatDist > 0.2) e.group.rotation.y = Math.atan2(toP.x, toP.z);
      e.group.position.copy(e.body.pos);
      e.hpBar.rotation.y = -e.group.rotation.y;
      if (e.avatar) {
        if (e.type === 'rival') e.avatar.animate(move.lengthSq() > 0.05 ? 'walk' : 'idle', e.speed, dt);
        else e.avatar.animate(e.state, e.speed, move.lengthSq() > 0.05, dt);
      }

      // Ring-out check!
      if (e.body.pos.y < -18) {
        onFloatText(e.body.pos.clone().setY(2), 'RING-OUT!', '#38bdf8');
        sfx.ringOut();
        onRingOut(e);
        damageEnemy(e, 9999, null, true);
        enemies.splice(i, 1);
      }
    }

    // Update projectiles
    for (let i = projectiles.length - 1; i >= 0; i--) {
      const p = projectiles[i];
      p.life -= dt;
      p.mesh.position.addScaledVector(p.vel, dt);

      let remove = p.life <= 0;
      // Collide with solid monoliths
      for (const part of world.parts) {
        if (!part.solid) continue;
        if (
          Math.abs(p.mesh.position.x - part.pos.x) < part.size.x / 2 + 0.4 &&
          Math.abs(p.mesh.position.y - part.pos.y) < part.size.y / 2 + 0.4 &&
          Math.abs(p.mesh.position.z - part.pos.z) < part.size.z / 2 + 0.4
        ) {
          vfx.spawnBurst(p.mesh.position, '#e879f9', 5, 8);
          remove = true;
          break;
        }
      }

      if (!remove && !p.fromPlayer) {
        const dp = p.mesh.position.distanceTo(playerBody.pos.clone().add(new THREE.Vector3(0, 2.5, 0)));
        if (dp < 2.2) {
          if (playerState.parryWindow > 0) {
            // Parry-reflect the bolt!
            p.fromPlayer = true;
            p.vel.negate().multiplyScalar(1.6);
            p.mesh.material.color.setHex(0x38bdf8);
            p.dmg *= 2.2;
            p.life = 2.5;
            sfx.parry();
            onFloatText(p.mesh.position, 'REFLECT!', '#38bdf8');
          } else if (playerState.invuln <= 0) {
            onPlayerHit(p.dmg, p.vel.clone().setY(0).normalize().multiplyScalar(18), playerState.blocking);
            remove = true;
          }
        }
      } else if (!remove && p.fromPlayer) {
        for (let j = enemies.length - 1; j >= 0; j--) {
          const e = enemies[j];
          _scratchA.set(e.body.pos.x, e.body.pos.y + 2.5, e.body.pos.z);
          if (p.mesh.position.distanceTo(_scratchA) < 2.6) {
            _scratchB.copy(p.vel).setY(0).normalize().multiplyScalar(32);
            const killed = damageEnemy(e, p.dmg, _scratchB);
            if (killed) enemies.splice(j, 1);
            remove = true;
            break;
          }
        }
      }

      if (remove) {
        scene.remove(p.mesh);
        p.mesh.geometry.dispose();
        p.mesh.material.dispose();
        projectiles.splice(i, 1);
      }
    }

    // Update shards (magnetize to player)
    _scratchA.set(playerBody.pos.x, playerBody.pos.y + 2, playerBody.pos.z);
    for (let i = shards.length - 1; i >= 0; i--) {
      const s = shards[i];
      s.life -= dt;
      s.vel.y -= 35 * dt;
      s.mesh.position.addScaledVector(s.vel, dt);
      if (s.mesh.position.y < 0.7) { s.mesh.position.y = 0.7; s.vel.y = 0; s.vel.multiplyScalar(0.8); }
      s.mesh.rotation.y += dt * 3;
      const dist = s.mesh.position.distanceTo(_scratchA);
      if (dist < 14) {
        s.mesh.position.lerp(_scratchA, 1 - Math.exp(-8 * dt));
      }
      if (dist < 2.6 || s.life <= 0) {
        if (dist < 2.6) {
          onShardPickup(s.value);
          sfx.shard();
        }
        scene.remove(s.mesh);
        s.mesh.geometry.dispose();
        s.mesh.material.dispose();
        shards.splice(i, 1);
      }
    }

    // Update forged structures
    for (let i = structures.length - 1; i >= 0; i--) {
      const st = structures[i];
      st.life -= dt;
      if (st.kind === 'launchpad') {
        st.cd = Math.max(0, st.cd - dt);
        if (st.cd <= 0 && playerBody.pos.distanceTo(st.part.pos) < 3.2) {
          playerBody.vel.y = 82;
          playerBody.grounded = false;
          st.cd = 0.5;
          sfx.launch();
          vfx.spawnRing(st.part.pos, '#22d3ee', 7, 0.3);
        }
      } else if (st.kind === 'shrine') {
        st.healTick += dt;
        if (st.healTick >= 0.5) {
          st.healTick = 0;
          if (playerBody.pos.distanceTo(st.part.pos) < 8) onHeal(5);
        }
      }
      if (st.life <= 0) {
        world.removeForgePart(st.part);
        structures.splice(i, 1);
      }
    }

    // Update Spirit Ally
    if (spirit) {
      spirit.life -= dt;
      spirit.attackCd -= dt;
      let target = null, bestD = 999;
      for (const e of enemies) {
        const d = spirit.body.pos.distanceTo(e.body.pos);
        if (d < bestD) { bestD = d; target = e; }
      }
      _scratchMove.set(0, 0, 0);
      if (target) {
        _scratchA.copy(target.body.pos).sub(spirit.body.pos);
        if (bestD > 4.2) _scratchMove.set(_scratchA.x, 0, _scratchA.z).normalize();
        else if (spirit.attackCd <= 0) {
          spirit.attackCd = spirit.empowered ? 0.65 : 0.95;
          spirit.avatar.swing();
          const dmg = spirit.empowered ? 28 : 18;
          _scratchB.copy(_scratchA).setY(0).normalize().multiplyScalar(spirit.empowered ? 42 : 26);
          const idx = enemies.indexOf(target);
          if (idx >= 0 && damageEnemy(target, dmg, _scratchB)) enemies.splice(idx, 1);
          vfx.spawnBurst(target.body.pos, '#34d399', 6, 12);
        }
        spirit.avatar.group.rotation.y = Math.atan2(_scratchA.x, _scratchA.z);
      } else {
        _scratchA.set(playerBody.pos.x + 3, playerBody.pos.y, playerBody.pos.z + 3).sub(spirit.body.pos);
        if (_scratchA.length() > 5) _scratchMove.set(_scratchA.x, 0, _scratchA.z).normalize();
      }
      stepBody(spirit.body, world.parts, dt, _scratchMove, false, { speedMult: spirit.empowered ? 1.3 : 1.0 });
      spirit.avatar.group.position.copy(spirit.body.pos);
      spirit.avatar.animate(_scratchMove.lengthSq() > 0.05 ? 'walk' : 'idle', 16, dt);
      if (spirit.body.pos.y < -18) spirit.body.pos.set(playerBody.pos.x, playerBody.pos.y + 4, playerBody.pos.z);
      if (spirit.life <= 0) {
        scene.remove(spirit.avatar.group);
        spirit = null;
      }
    }
  }

  return {
    enemies,
    spawnEnemy,
    spawnShard,
    forgeStructure,
    summonSpirit,
    damageEnemy,
    clearAll,
    update,
    get hasSpirit() { return !!spirit; },
  };
}
