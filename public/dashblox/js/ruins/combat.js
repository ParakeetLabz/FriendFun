// Tactical Arena Brawler: 4 Signature Weapons, 8 Runic Mutations, & 3D Combat Juice VFX.
import * as THREE from 'three';

export const WEAPONS = {
  greatsword: {
    id: 'greatsword',
    name: 'Monolith Greatsword',
    tag: 'Balanced Cleave',
    color: '#38bdf8',
    desc: 'Wide sweeping arcs with heavy knockback. Charged skill: Earthsplitter Wave.',
    dmg: 28,
    heavyDmg: 62,
    range: 8.5,
    arc: 1.55, // radians half-angle
    knockback: 34,
    heavyKnockback: 64,
    cooldown: 0.36,
    chargeTime: 0.65,
  },
  gauntlets: {
    id: 'gauntlets',
    name: 'Sunstone Gauntlets',
    tag: 'Swift Brawler',
    color: '#f59e0b',
    desc: 'Rapid-fire combo strikes & fast dodges. Charged skill: Solar Uppercut.',
    dmg: 19,
    heavyDmg: 52,
    range: 6.2,
    arc: 1.15,
    knockback: 24,
    heavyKnockback: 56,
    cooldown: 0.21,
    chargeTime: 0.48,
  },
  halberd: {
    id: 'halberd',
    name: 'Storm Halberd',
    tag: 'Long Reach',
    color: '#a855f7',
    desc: 'Extended reach sweeps keep foes at bay. Charged skill: Tempest Whirlwind.',
    dmg: 25,
    heavyDmg: 58,
    range: 10.8,
    arc: 1.25,
    knockback: 32,
    heavyKnockback: 60,
    cooldown: 0.34,
    chargeTime: 0.6,
    whirlwind: true,
  },
  hammer: {
    id: 'hammer',
    name: 'Crystal Hammer',
    tag: 'Ring-Out King',
    color: '#2dd4bf',
    desc: 'Crushing impact built to launch enemies off islands. Charged skill: Shatter Slam.',
    dmg: 38,
    heavyDmg: 80,
    range: 7.8,
    arc: 1.45,
    knockback: 46,
    heavyKnockback: 82,
    cooldown: 0.5,
    chargeTime: 0.78,
  },
};

export const RELICS = [
  { id: 'thunder_parry', name: 'Thunder Parry', icon: '⚡', color: '#38bdf8', desc: 'Perfect Parries unleash a lightning shockwave that blasts nearby foes.' },
  { id: 'meteor_dodge', name: 'Meteor Dodge', icon: '🔥', color: '#fb923c', desc: 'Dodge-rolling leaves an explosive ember ring that damages & knocks enemies.' },
  { id: 'titanic_force', name: 'Titanic Force', icon: '💥', color: '#f43f5e', desc: '+55% knockback on all attacks. Ring-outs heal +12 HP.' },
  { id: 'vampiric_edge', name: 'Siphoning Edge', icon: '🩸', color: '#ec4899', desc: 'Heal +6 HP on charged hits and +14 HP on Perfect Parry.' },
  { id: 'echo_strike', name: 'Echo Strike', icon: '💠', color: '#a855f7', desc: 'Charged skills trigger a second crystal shockwave 0.35s later.' },
  { id: 'rapid_forge', name: 'Runic Savant', icon: '✨', color: '#facc15', desc: '+40% Crystal Shards earned & 25% faster charge/dodge recovery.' },
  { id: 'gravity_slam', name: 'Gravity Well', icon: '🌀', color: '#22d3ee', desc: 'Charged skills drag nearby enemies inward right before launching them.' },
  { id: 'spirit_bond', name: 'Spirit Bond', icon: '👻', color: '#34d399', desc: 'Summons a DashSpirit ally (or empowers it +60% damage & speed).' },
];

export function buildWeaponMesh(weaponId) {
  const g = new THREE.Group();
  const w = WEAPONS[weaponId] || WEAPONS.greatsword;
  const glowMat = new THREE.MeshStandardMaterial({
    color: w.color, emissive: w.color, emissiveIntensity: 0.6, roughness: 0.25, metalness: 0.4,
  });
  const darkMat = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.45, metalness: 0.6 });

  if (weaponId === 'greatsword') {
    const hilt = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.85, 0.18), darkMat);
    hilt.position.y = 0.25;
    const guard = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.18, 0.28), darkMat);
    guard.position.y = 0.7;
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.42, 2.7, 0.12), glowMat);
    blade.position.y = 2.1;
    g.add(hilt, guard, blade);
  } else if (weaponId === 'gauntlets') {
    const fist = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.72, 0.72), glowMat);
    fist.position.y = 0.2;
    const band = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.22, 0.78), darkMat);
    band.position.y = 0.52;
    g.add(fist, band);
  } else if (weaponId === 'halberd') {
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 3.6, 8), darkMat);
    shaft.position.y = 1.4;
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.95, 0.12), glowMat);
    blade.position.set(0.28, 2.75, 0);
    const tip = new THREE.Mesh(new THREE.OctahedronGeometry(0.28, 0), glowMat);
    tip.position.y = 3.35;
    g.add(shaft, blade, tip);
  } else {
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 2.5, 8), darkMat);
    shaft.position.y = 1.0;
    const head = new THREE.Mesh(new THREE.BoxGeometry(1.35, 0.82, 0.82), glowMat);
    head.position.y = 2.35;
    g.add(shaft, head);
  }
  return g;
}

export function createVFX(scene) {
  const cubePool = [];
  const ringPool = [];
  const slashPool = [];
  const trailPool = [];
  const cubeGeo = new THREE.BoxGeometry(0.45, 0.45, 0.45);
  const ringGeo = new THREE.RingGeometry(0.5, 1.05, 28);
  const slashGeo = new THREE.RingGeometry(0.55, 1, 18, 1, -Math.PI * 0.45, Math.PI * 0.9);
  const trailGeo = new THREE.BoxGeometry(1.8, 3.8, 1.2);

  function acquire(pool, makeMesh) {
    let item = pool.find(x => !x.active);
    if (!item) {
      const mesh = makeMesh();
      scene.add(mesh);
      item = { mesh, active: false, vel: new THREE.Vector3(), life: 0, maxLife: 1, maxRadius: 1 };
      pool.push(item);
    }
    item.active = true;
    item.mesh.visible = true;
    return item;
  }

  function spawnBurst(pos, color, count = 12, speed = 18) {
    for (let i = 0; i < count; i++) {
      const c = acquire(cubePool, () => new THREE.Mesh(cubeGeo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 1 })));
      c.mesh.material.color.set(color);
      c.mesh.material.opacity = 1;
      c.mesh.scale.setScalar(1);
      c.mesh.position.copy(pos);
      const a = Math.random() * Math.PI * 2;
      const spd = speed * (0.4 + Math.random() * 0.8);
      c.vel.set(Math.cos(a) * spd, 4 + Math.random() * speed * 0.7, Math.sin(a) * spd);
      c.life = 0.45 + Math.random() * 0.25;
      c.maxLife = 0.7;
    }
  }

  function spawnRing(pos, color, maxRadius = 10, dur = 0.35) {
    const r = acquire(ringPool, () => {
      const m = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide, transparent: true, opacity: 0.9 }));
      m.rotation.x = -Math.PI / 2;
      return m;
    });
    r.mesh.material.color.set(color);
    r.mesh.material.opacity = 0.9;
    r.mesh.scale.set(1, 1, 1);
    r.mesh.position.set(pos.x, pos.y + 0.25, pos.z);
    r.life = dur;
    r.maxLife = dur;
    r.maxRadius = maxRadius;
  }

  function spawnSlash(pos, yaw, color, radius = 6.5) {
    const s = acquire(slashPool, () => {
      const m = new THREE.Mesh(slashGeo, new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide, transparent: true, opacity: 0.85 }));
      m.rotation.x = -Math.PI / 2;
      return m;
    });
    s.mesh.material.color.set(color);
    s.mesh.material.opacity = 0.85;
    s.mesh.rotation.z = yaw - Math.PI / 2;
    s.mesh.position.set(pos.x, pos.y + 2.6, pos.z);
    s.maxRadius = radius;
    s.mesh.scale.setScalar(radius);
    s.life = 0.18;
    s.maxLife = 0.18;
  }

  function spawnGhost(pos, color) {
    const t = acquire(trailPool, () => new THREE.Mesh(trailGeo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.45 })));
    t.mesh.material.color.set(color);
    t.mesh.material.opacity = 0.45;
    t.mesh.position.set(pos.x, pos.y + 2.2, pos.z);
    t.life = 0.25;
    t.maxLife = 0.25;
  }

  function update(dt) {
    for (let i = 0; i < cubePool.length; i++) {
      const c = cubePool[i];
      if (!c.active) continue;
      c.life -= dt;
      c.vel.y -= 48 * dt;
      c.mesh.position.addScaledVector(c.vel, dt);
      c.mesh.rotation.x += dt * 8;
      c.mesh.rotation.y += dt * 6;
      const s = Math.max(0.01, c.life / c.maxLife);
      c.mesh.scale.setScalar(s);
      c.mesh.material.opacity = s;
      if (c.life <= 0) { c.active = false; c.mesh.visible = false; }
    }
    for (let i = 0; i < ringPool.length; i++) {
      const r = ringPool[i];
      if (!r.active) continue;
      r.life -= dt;
      const p = 1 - Math.max(0, r.life / r.maxLife);
      const s = 1 + p * r.maxRadius;
      r.mesh.scale.set(s, s, 1);
      r.mesh.material.opacity = (1 - p) * 0.9;
      if (r.life <= 0) { r.active = false; r.mesh.visible = false; }
    }
    for (let i = 0; i < slashPool.length; i++) {
      const s = slashPool[i];
      if (!s.active) continue;
      s.life -= dt;
      const k = Math.max(0, s.life / s.maxLife);
      s.mesh.material.opacity = k * 0.85;
      s.mesh.scale.setScalar(s.maxRadius * (1 + (1 - k) * 0.25));
      if (s.life <= 0) { s.active = false; s.mesh.visible = false; }
    }
    for (let i = 0; i < trailPool.length; i++) {
      const t = trailPool[i];
      if (!t.active) continue;
      t.life -= dt;
      t.mesh.material.opacity = Math.max(0, (t.life / t.maxLife) * 0.45);
      if (t.life <= 0) { t.active = false; t.mesh.visible = false; }
    }
  }

  return { spawnBurst, spawnRing, spawnSlash, spawnGhost, update };
}
