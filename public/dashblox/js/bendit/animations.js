// Procedural 3D Character Choreography for Bend It Like Jackson.
// Pure ES module importing only 'three' with zero DOM or import-time side effects.
import * as THREE from 'three';

const lerp = THREE.MathUtils.lerp;
const clamp = THREE.MathUtils.clamp;
const finite = (v, fallback = 0) => (Number.isFinite(v) ? v : fallback);

export function resetPlayerPose(rig) {
  if (!rig) return;
  if (rig.root) {
    if (rig.root.position) {
      if (!Number.isFinite(rig.root.position.x)) rig.root.position.x = 0;
      rig.root.position.y = 0;
      if (!Number.isFinite(rig.root.position.z)) rig.root.position.z = 0;
    }
    if (typeof rig.root.rotation?.set === 'function') rig.root.rotation.set(0, 0, 0);
    if (typeof rig.root.scale?.set === 'function') rig.root.scale.set(1, 1, 1);
  }
  if (rig.body) {
    rig.body.position.set(0, 0.88, 0);
    rig.body.rotation.set(0, 0, 0);
    rig.body.scale.set(1, 1, 1);
  }
  if (rig.head) {
    rig.head.position.set(0, 0.78, 0);
    rig.head.rotation.set(0, 0, 0);
  }
  if (rig.leftArm) rig.leftArm.rotation.set(0, 0, -0.15);
  if (rig.rightArm) rig.rightArm.rotation.set(0, 0, 0.15);
  if (rig.leftLeg) rig.leftLeg.rotation.set(0, 0, 0);
  if (rig.rightLeg) rig.rightLeg.rotation.set(0, 0, 0);
  if (rig.trophyProp) rig.trophyProp.visible = false;
  if (rig.goldenGloveProp) rig.goldenGloveProp.visible = false;
}

export function animateKickerRunup(kicker, p, opts = {}) {
  if (!kicker || !kicker.root || !kicker.body) return;
  const o = opts && typeof opts === 'object' ? opts : {};
  const {
    kickSpotX = 0,
    kickSpotZ = 11,
    footSide = 1,
    isParadinha = false,
    isBicycle = false,
    isAi = false,
    lean = 0,
  } = o;

  const safeSpotX = finite(kickSpotX, 0);
  const safeSpotZ = finite(kickSpotZ, 11);
  const safeFootSide = finite(footSide, 1);
  const safeLean = finite(lean, 0);
  const t = clamp(finite(p, 0), 0, 1);
  const side = safeFootSide < 0 ? -1 : 1;

  // lookAt(0,0,0) aligns +Z_local toward goal and +X_local toward -X_world:
  // Messi (footSide=-1) approaches from +X_world and strikes with rightLeg (+X_local).
  // Jackson (footSide=+1) approaches from -X_world and strikes with leftLeg (-X_local).
  const strikeLeg = side < 0 ? kicker.rightLeg : kicker.leftLeg;
  const plantLeg = side < 0 ? kicker.leftLeg : kicker.rightLeg;
  const balanceArm = side < 0 ? kicker.leftArm : kicker.rightArm;
  const tuckArm = side < 0 ? kicker.rightArm : kicker.leftArm;

  let u = t;
  if (isParadinha) {
    if (t < 0.42) {
      u = (t / 0.42) * 0.58;
    } else if (t < 0.76) {
      const sp = (t - 0.42) / 0.34;
      u = 0.58 + sp * 0.06;
    } else {
      u = lerp(0.64, 1.0, (t - 0.76) / 0.24);
    }
  } else if (isBicycle) {
    u = t < 0.55 ? (t / 0.55) * 0.75 : lerp(0.75, 1.0, (t - 0.55) / 0.45);
  }

  kicker.root.position.x = lerp(safeSpotX - 1.3 * side, safeSpotX - 0.25 * side, u);
  kicker.root.position.z = lerp(safeSpotZ + 2.8, safeSpotZ + 0.45, u);
  kicker.root.position.y = 0;
  kicker.root.lookAt(safeSpotX, 0, 0);

  if (isParadinha && t >= 0.42 && t < 0.76) {
    const sp = (t - 0.42) / 0.34;
    kicker.root.position.y = Math.abs(Math.sin(sp * Math.PI * 2)) * 0.22;
    kicker.body.position.y = 0.88;
    kicker.body.rotation.set(0, Math.sin(sp * Math.PI * 4) * 0.28, -side * 0.08);
    if (kicker.leftArm) kicker.leftArm.rotation.set(-0.4, 0, -0.85);
    if (kicker.rightArm) kicker.rightArm.rotation.set(-0.4, 0, 0.85);
    if (strikeLeg) strikeLeg.rotation.set(0.65, 0, 0);
    if (plantLeg) plantLeg.rotation.set(0.15, 0, 0);
  } else if (isParadinha && t >= 0.76) {
    const sp = (t - 0.76) / 0.24;
    kicker.body.position.y = 0.88;
    kicker.body.rotation.set(-0.12 * sp, 0, -side * 0.16 * sp);
    if (strikeLeg) strikeLeg.rotation.set(lerp(0.65, -1.05, sp), 0, 0);
    if (plantLeg) plantLeg.rotation.set(0.22, 0, 0);
    if (balanceArm) balanceArm.rotation.set(-0.35, 0, (side < 0 ? -1 : 1) * 1.05);
    if (tuckArm) tuckArm.rotation.set(0.5 * sp, 0, (side < 0 ? 1 : -1) * 0.25);
  } else if (isBicycle && t >= 0.55) {
    const b = (t - 0.55) / 0.45;
    kicker.root.position.y = Math.sin(b * Math.PI) * 1.15;
    kicker.body.position.y = 0.88;
    kicker.body.rotation.set(-b * Math.PI * 2, b * Math.PI * 2 * side, 0);
    if (strikeLeg) strikeLeg.rotation.set(-1.35 * Math.sin(b * Math.PI), 0, 0);
    if (plantLeg) plantLeg.rotation.set(0.45 * Math.sin(b * Math.PI), 0, 0);
    if (kicker.leftArm) kicker.leftArm.rotation.set(-1.6, 0, -0.45);
    if (kicker.rightArm) kicker.rightArm.rotation.set(-1.6, 0, 0.45);
  } else if (u < 0.78) {
    const s = Math.sin(u * Math.PI * 5) * 0.78;
    kicker.body.position.y = 0.88 + Math.abs(Math.sin(u * Math.PI * 5)) * 0.05;
    kicker.body.rotation.set(0.08, 0, 0);
    if (kicker.leftLeg) kicker.leftLeg.rotation.set(s, 0, 0);
    if (kicker.rightLeg) kicker.rightLeg.rotation.set(-s, 0, 0);
    if (kicker.leftArm) kicker.leftArm.rotation.set(-s * 0.75, 0, -0.2);
    if (kicker.rightArm) kicker.rightArm.rotation.set(s * 0.75, 0, 0.2);
  } else {
    const k = (u - 0.78) / 0.22;
    const smoothK = k * k * (3 - 2 * k);
    kicker.body.position.y = 0.88;
    kicker.body.rotation.set(-0.08 * k, 0, -side * 0.18 * k);
    if (plantLeg) plantLeg.rotation.set(lerp(finite(plantLeg.rotation.x, 0), 0.22, k), 0, 0);
    if (strikeLeg) strikeLeg.rotation.set(lerp(0.95, -1.15, smoothK), 0, 0);
    if (balanceArm) balanceArm.rotation.set(-0.35, 0, (side < 0 ? -1 : 1) * 1.15 * k);
    if (tuckArm) tuckArm.rotation.set(0.55 * k, 0, (side < 0 ? 1 : -1) * 0.25);
  }

  if (isAi && safeLean !== 0) {
    kicker.body.rotation.z = lerp(0, safeLean * 0.24, t);
  }
}

export function animateKickerFollowThrough(kicker, flightTime = 0, opts = {}) {
  if (!kicker || !kicker.root || !kicker.body) return;
  const o = opts && typeof opts === 'object' ? opts : {};
  const { footSide = 1, isBicycle = false } = o;
  const side = finite(footSide, 1) < 0 ? -1 : 1;
  const ft = Math.max(0, finite(flightTime, 0));

  const strikeLeg = side < 0 ? kicker.rightLeg : kicker.leftLeg;
  const plantLeg = side < 0 ? kicker.leftLeg : kicker.rightLeg;

  kicker.root.position.y = finite(kicker.root.position.y, 0) * Math.exp(-ft * 8);
  const settle = 1 - Math.exp(-ft * 3);
  const twist = 1 - Math.exp(-ft * 5);

  kicker.body.position.y = 0.88;
  kicker.body.rotation.x = lerp(isBicycle ? -0.35 : -0.18, 0, settle);
  kicker.body.rotation.y = -side * 0.35 * twist;
  kicker.body.rotation.z = lerp(-side * 0.18, 0, settle);

  if (strikeLeg) strikeLeg.rotation.x = lerp(-1.15, -0.22, twist);
  if (plantLeg) plantLeg.rotation.x = lerp(0.22, 0.05, twist);
  if (kicker.leftArm) kicker.leftArm.rotation.set(-0.85, 0, -0.45);
  if (kicker.rightArm) kicker.rightArm.rotation.set(-0.85, 0, 0.45);
}

export function animateKickerCelebration(kicker, celebrationId, elapsed = 0, ctx = {}) {
  if (!kicker || !kicker.root || !kicker.body) return;
  const c = ctx && typeof ctx === 'object' ? ctx : {};
  const t = Math.max(0, finite(elapsed, 0));
  const dt = Math.min(0.1, Math.max(0.001, finite(c.dt, 0.016)));
  const outcome = c.outcome;

  if (kicker.trophyProp) {
    kicker.trophyProp.visible =
      celebrationId === 'trophy_lift' && outcome !== 'save' && outcome !== 'miss';
  }

  if (outcome === 'save' || outcome === 'miss') {
    kicker.root.position.y = 0;
    kicker.body.position.set(0, 0.88, 0);
    kicker.body.rotation.set(0.22, 0, 0);
    if (kicker.head) kicker.head.rotation.set(0.18, 0, 0);
    if (kicker.leftArm) kicker.leftArm.rotation.set(-2.4, 0, 0.35);
    if (kicker.rightArm) kicker.rightArm.rotation.set(-2.4, 0, -0.35);
    if (kicker.leftLeg) kicker.leftLeg.rotation.set(0, 0, 0);
    if (kicker.rightLeg) kicker.rightLeg.rotation.set(0, 0, 0);
    return;
  }

  switch (celebrationId) {
    case 'siuuu': {
      if (t < 0.7) {
        const p = t / 0.7;
        kicker.root.position.y = Math.sin(p * Math.PI) * 1.15;
        kicker.root.rotation.y = p * Math.PI;
        kicker.body.position.set(0, 0.88, 0);
        kicker.body.rotation.set(0, 0, 0);
        if (kicker.leftArm) kicker.leftArm.rotation.set(-2.2, 0, -0.3);
        if (kicker.rightArm) kicker.rightArm.rotation.set(-2.2, 0, 0.3);
        if (kicker.leftLeg) kicker.leftLeg.rotation.set(0, 0, 0);
        if (kicker.rightLeg) kicker.rightLeg.rotation.set(0, 0, 0);
      } else {
        kicker.root.position.y = 0;
        kicker.root.rotation.y = Math.PI;
        kicker.body.position.set(0, 0.88, 0);
        kicker.body.rotation.set(-0.15, 0, 0);
        if (kicker.head) kicker.head.rotation.set(-0.15, 0, 0);
        if (kicker.leftArm) kicker.leftArm.rotation.set(0.35, 0, -1.05);
        if (kicker.rightArm) kicker.rightArm.rotation.set(0.35, 0, 1.05);
        if (kicker.leftLeg) kicker.leftLeg.rotation.set(0, 0, -0.25);
        if (kicker.rightLeg) kicker.rightLeg.rotation.set(0, 0, 0.25);
      }
      break;
    }

    case 'slide': {
      kicker.root.position.z = Math.max(2.5, finite(kicker.root.position.z, 11) - dt * 4.2);
      kicker.root.position.y = -0.32;
      kicker.body.position.set(0, 0.88, 0);
      kicker.body.rotation.set(-0.22, 0, 0);
      if (kicker.head) kicker.head.rotation.set(-0.1, 0, 0);
      if (kicker.leftLeg) kicker.leftLeg.rotation.set(1.15, 0, 0);
      if (kicker.rightLeg) kicker.rightLeg.rotation.set(1.15, 0, 0);
      if (kicker.leftArm) kicker.leftArm.rotation.set(-1.3, 0, -0.9);
      if (kicker.rightArm) kicker.rightArm.rotation.set(-1.3, 0, 0.9);
      break;
    }

    case 'airplane': {
      kicker.root.position.z = Math.max(2.5, finite(kicker.root.position.z, 11) - dt * 3.5);
      kicker.root.position.x = finite(kicker.root.position.x, 0) + Math.sin(t * 4) * dt * 2.2;
      kicker.root.position.y = 0;
      kicker.body.position.set(0, 0.88, 0);
      kicker.body.rotation.set(0.15, 0, Math.cos(t * 4) * 0.35);
      if (kicker.head) kicker.head.rotation.set(-0.1, 0, 0);
      if (kicker.leftArm) kicker.leftArm.rotation.set(0, 0, -1.48);
      if (kicker.rightArm) kicker.rightArm.rotation.set(0, 0, 1.48);
      if (kicker.leftLeg) kicker.leftLeg.rotation.set(Math.sin(t * 14) * 0.65, 0, 0);
      if (kicker.rightLeg) kicker.rightLeg.rotation.set(-Math.sin(t * 14) * 0.65, 0, 0);
      break;
    }

    case 'backflip': {
      if (t < 0.85) {
        const p = t / 0.85;
        kicker.root.position.y = Math.sin(p * Math.PI) * 1.65;
        kicker.body.position.set(0, 0.88, 0);
        kicker.body.rotation.set(-p * Math.PI * 2, 0, 0);
        if (kicker.leftArm) kicker.leftArm.rotation.set(-2.5, 0, -0.4);
        if (kicker.rightArm) kicker.rightArm.rotation.set(-2.5, 0, 0.4);
        if (kicker.leftLeg) kicker.leftLeg.rotation.set(-0.45, 0, 0);
        if (kicker.rightLeg) kicker.rightLeg.rotation.set(-0.45, 0, 0);
      } else {
        kicker.root.position.y = 0;
        kicker.body.position.set(0, 0.88, 0);
        kicker.body.rotation.set(0, 0, 0);
        if (kicker.leftArm) kicker.leftArm.rotation.set(-2.4, 0, -0.6);
        if (kicker.rightArm) kicker.rightArm.rotation.set(-2.4, 0, 0.6);
        if (kicker.leftLeg) kicker.leftLeg.rotation.set(0, 0, 0);
        if (kicker.rightLeg) kicker.rightLeg.rotation.set(0, 0, 0);
      }
      break;
    }

    case 'messi_sky': {
      kicker.root.position.y = 0;
      kicker.body.position.set(0, 0.88 + Math.abs(Math.sin(t * 5)) * 0.04, 0);
      kicker.body.rotation.set(-0.12, 0, 0);
      if (kicker.head) kicker.head.rotation.set(-0.45, Math.sin(t * 1.5) * 0.12, 0);
      if (kicker.leftArm) kicker.leftArm.rotation.set(-2.95, 0, -0.18);
      if (kicker.rightArm) kicker.rightArm.rotation.set(-2.95, 0, 0.18);
      if (kicker.leftLeg) kicker.leftLeg.rotation.set(Math.sin(t * 5) * 0.35, 0, 0);
      if (kicker.rightLeg) kicker.rightLeg.rotation.set(-Math.sin(t * 5) * 0.35, 0, 0);
      break;
    }

    case 'superhero': {
      if (t < 0.45) {
        const p = t / 0.45;
        kicker.root.position.y = Math.sin(p * Math.PI) * 0.9;
        kicker.body.position.set(0, 0.88, 0);
        kicker.body.rotation.set(0.2 * p, 0, 0);
        if (kicker.leftArm) kicker.leftArm.rotation.set(-2.0, 0, -0.5);
        if (kicker.rightArm) kicker.rightArm.rotation.set(-2.0, 0, 0.5);
      } else {
        kicker.root.position.y = 0;
        kicker.body.position.set(0, 0.58, 0);
        kicker.body.rotation.set(0.38, 0, 0);
        if (kicker.head) kicker.head.rotation.set(-0.35, 0, 0);
        if (kicker.rightArm) kicker.rightArm.rotation.set(-1.15, 0, 0.15);
        if (kicker.leftArm) kicker.leftArm.rotation.set(0.85, 0, -0.65);
        if (kicker.leftLeg) kicker.leftLeg.rotation.set(-0.75, 0, 0);
        if (kicker.rightLeg) kicker.rightLeg.rotation.set(0.85, 0, 0);
      }
      break;
    }

    case 'worm': {
      kicker.root.position.y = 0;
      kicker.body.position.set(0, 0.28 + Math.max(0, Math.sin(t * 7)) * 0.14, 0);
      kicker.body.rotation.set(1.42 + Math.sin(t * 7) * 0.28, 0, 0);
      if (kicker.head) kicker.head.rotation.set(-0.85, 0, 0);
      const legWave = Math.sin(t * 7 - 1.1) * 0.55;
      if (kicker.leftLeg) kicker.leftLeg.rotation.set(legWave, 0, 0);
      if (kicker.rightLeg) kicker.rightLeg.rotation.set(legWave, 0, 0);
      const armWave = -1.1 + Math.cos(t * 7) * 0.4;
      if (kicker.leftArm) kicker.leftArm.rotation.set(armWave, 0, -0.45);
      if (kicker.rightArm) kicker.rightArm.rotation.set(armWave, 0, 0.45);
      break;
    }

    case 'trophy_lift': {
      if (kicker.trophyProp) kicker.trophyProp.visible = true;
      kicker.root.rotation.y = Math.min(Math.PI, t * 4.5);
      kicker.root.position.y = Math.abs(Math.sin(t * 7)) * 0.18;
      kicker.body.position.set(0, 0.88, 0);
      kicker.body.rotation.set(0, 0, Math.sin(t * 3.5) * 0.12);
      if (kicker.head) kicker.head.rotation.set(-0.22, 0, 0);
      if (kicker.rightArm) kicker.rightArm.rotation.set(-2.85, 0, 0.16);
      if (kicker.leftArm) kicker.leftArm.rotation.set(-2.65, 0, -0.22);
      if (kicker.leftLeg) kicker.leftLeg.rotation.set(0, 0, -0.14);
      if (kicker.rightLeg) kicker.rightLeg.rotation.set(0, 0, 0.14);
      break;
    }

    case 'floss': {
      const sw = Math.sin(t * 11);
      kicker.root.position.y = 0;
      kicker.body.position.set(sw * 0.16, 0.88, 0);
      kicker.body.rotation.set(0, 0, -sw * 0.14);
      if (kicker.head) kicker.head.rotation.set(0, Math.sin(t * 5.5) * 0.18, 0);
      if (kicker.leftArm) kicker.leftArm.rotation.set(sw * 0.95, 0, -0.35 + sw * 0.55);
      if (kicker.rightArm) kicker.rightArm.rotation.set(-sw * 0.95, 0, 0.35 + sw * 0.55);
      if (kicker.leftLeg) kicker.leftLeg.rotation.set(0, 0, -0.14);
      if (kicker.rightLeg) kicker.rightLeg.rotation.set(0, 0, 0.14);
      break;
    }

    case 'griddy':
    default: {
      kicker.root.position.y = Math.abs(Math.sin(t * 12)) * 0.22;
      kicker.root.position.x = finite(kicker.root.position.x, 0) + Math.sin(t * 4) * dt * 1.2;
      kicker.body.position.set(0, 0.88, 0);
      kicker.body.rotation.set(0.08, 0, 0);
      if (kicker.head) kicker.head.rotation.set(0, 0, Math.sin(t * 6) * 0.2);
      if (kicker.leftArm) kicker.leftArm.rotation.set(Math.sin(t * 12) * 1.1, 0, -0.5);
      if (kicker.rightArm) kicker.rightArm.rotation.set(-Math.sin(t * 12) * 1.1, 0, 0.5);
      if (kicker.leftLeg) kicker.leftLeg.rotation.set(Math.max(0, Math.sin(t * 12)) * 0.8, 0, 0);
      if (kicker.rightLeg) kicker.rightLeg.rotation.set(Math.max(0, -Math.sin(t * 12)) * 0.8, 0, 0);
      break;
    }
  }
}

export function animateKeeperPrep(keeper, elapsed = 0, opts = {}) {
  if (!keeper || !keeper.root || !keeper.body) return;
  const o = opts && typeof opts === 'object' ? opts : {};
  const t = Math.max(0, finite(elapsed, 0));
  const { isDibu = false, isTaunting = false, isPlayerKeeper = false } = o;

  if (isTaunting) {
    keeper.root.position.y = Math.abs(Math.sin(t * 14)) * 0.16;
    keeper.body.position.set(0, 0.88, 0);
    keeper.body.rotation.set(-0.08, Math.sin(t * 7) * 0.22, Math.sin(t * 14) * 0.16);
    if (keeper.head) keeper.head.rotation.set(0, Math.sin(t * 9) * 0.25, 0);
    if (keeper.leftArm) keeper.leftArm.rotation.set(-0.45, 0, -1.35 + Math.sin(t * 12) * 0.15);
    if (keeper.rightArm) keeper.rightArm.rotation.set(-0.45, 0, 1.35 - Math.sin(t * 12) * 0.15);
    if (keeper.leftLeg) keeper.leftLeg.rotation.set(0, 0, -0.18);
    if (keeper.rightLeg) keeper.rightLeg.rotation.set(0, 0, 0.18);
  } else if (isDibu) {
    keeper.root.position.y = Math.abs(Math.sin(t * 9)) * 0.12;
    keeper.body.position.set(0, 0.88, 0);
    keeper.body.rotation.set(0.08, 0, Math.sin(t * 5) * 0.08);
    if (keeper.head) keeper.head.rotation.set(0, 0, 0);
    if (keeper.leftArm) keeper.leftArm.rotation.set(-0.5, 0, -0.92);
    if (keeper.rightArm) keeper.rightArm.rotation.set(-0.5, 0, 0.92);
    if (keeper.leftLeg) keeper.leftLeg.rotation.set(0, 0, -0.14);
    if (keeper.rightLeg) keeper.rightLeg.rotation.set(0, 0, 0.14);
  } else {
    keeper.root.position.y = Math.abs(Math.sin(t * 7)) * 0.08;
    keeper.body.position.set(0, 0.88, 0);
    keeper.body.rotation.set(0.12, 0, 0);
    if (keeper.head) keeper.head.rotation.set(0, 0, 0);
    if (keeper.leftArm) keeper.leftArm.rotation.set(-0.6, 0, -0.55);
    if (keeper.rightArm) keeper.rightArm.rotation.set(-0.6, 0, 0.55);
    if (keeper.leftLeg) keeper.leftLeg.rotation.set(0, 0, -0.08);
    if (keeper.rightLeg) keeper.rightLeg.rotation.set(0, 0, 0.08);
  }

  if (!isPlayerKeeper) {
    keeper.root.position.x = Math.sin(t * 2.2) * 0.55;
  }
}

export function animateKeeperDive(keeper, opts = {}) {
  if (!keeper || !keeper.root || !keeper.body) return;
  const o = opts && typeof opts === 'object' ? opts : {};
  const {
    targetX = 0,
    targetY = 1.15,
    roll = 0,
    reachMult = 1.0,
    tech = 'catch',
    isStarfish = false,
    dt = 0.016,
  } = o;

  const safeTargetX = finite(targetX, 0);
  const safeTargetY = finite(targetY, 1.15);
  const safeRoll = finite(roll, 0);
  const safeReachMult = Math.max(0, finite(reachMult, 1.0));
  const safeDt = Math.min(0.25, Math.max(0.001, finite(dt, 0.016)));
  const posAlpha = 1 - Math.exp(-safeDt * 9);
  const rotAlpha = 1 - Math.exp(-safeDt * 10);

  const tx = safeTargetX * (0.78 + 0.22 * safeReachMult);
  const ty = Math.max(0.22, safeTargetY - 0.85);

  keeper.root.position.x = lerp(finite(keeper.root.position.x, 0), tx, posAlpha);
  keeper.root.position.y = lerp(finite(keeper.root.position.y, 0), ty, posAlpha);
  keeper.root.rotation.z = lerp(finite(keeper.root.rotation.z, 0), safeRoll, rotAlpha);
  keeper.body.rotation.y = 0;
  keeper.body.rotation.z = 0;
  if (keeper.head) keeper.head.rotation.set(0, 0, 0);

  if (isStarfish) {
    keeper.body.rotation.x = 0.05;
    if (keeper.leftArm) keeper.leftArm.rotation.set(-0.2, 0, -1.42);
    if (keeper.rightArm) keeper.rightArm.rotation.set(-0.2, 0, 1.42);
    if (keeper.leftLeg) keeper.leftLeg.rotation.set(0, 0, -0.78);
    if (keeper.rightLeg) keeper.rightLeg.rotation.set(0, 0, 0.78);
  } else if (tech === 'catch') {
    keeper.body.rotation.x = 0.1;
    if (keeper.leftArm) keeper.leftArm.rotation.set(-1.35, 0, 0.15);
    if (keeper.rightArm) keeper.rightArm.rotation.set(-1.35, 0, -0.15);
    if (keeper.leftLeg) keeper.leftLeg.rotation.set(-0.25, 0, -0.1);
    if (keeper.rightLeg) keeper.rightLeg.rotation.set(-0.25, 0, 0.1);
  } else if (tech === 'punch') {
    keeper.body.rotation.x = 0.18;
    if (keeper.leftArm) keeper.leftArm.rotation.set(-1.65, 0, -0.28);
    if (keeper.rightArm) keeper.rightArm.rotation.set(-1.65, 0, 0.28);
    if (keeper.leftLeg) keeper.leftLeg.rotation.set(0.12, 0, -0.12);
    if (keeper.rightLeg) keeper.rightLeg.rotation.set(0.12, 0, 0.12);
  } else {
    // 'fingertip'
    keeper.body.rotation.x = 0.05;
    if (keeper.leftArm) keeper.leftArm.rotation.set(-1.75, 0, -0.88);
    if (keeper.rightArm) keeper.rightArm.rotation.set(-1.75, 0, 0.88);
    if (keeper.leftLeg) keeper.leftLeg.rotation.set(0.22, 0, -0.15);
    if (keeper.rightLeg) keeper.rightLeg.rotation.set(0.22, 0, 0.15);
  }
}

export function animateKeeperCelebration(keeper, keeperCelebId, elapsed = 0, ctx = {}) {
  if (!keeper || !keeper.root || !keeper.body) return;
  const c = ctx && typeof ctx === 'object' ? ctx : {};
  const t = Math.max(0, finite(elapsed, 0));
  const dt = Math.min(0.1, Math.max(0.001, finite(c.dt, 0.016)));
  const rotAlpha = 1 - Math.exp(-dt * 6);
  const outcome = c.outcome;

  if (keeper.goldenGloveProp) {
    keeper.goldenGloveProp.visible =
      keeperCelebId === 'golden_glove_lift' && outcome !== 'goal';
  }

  if (outcome === 'goal' || keeperCelebId === 'slump') {
    keeper.root.position.y = lerp(finite(keeper.root.position.y, 0), 0, rotAlpha);
    keeper.root.rotation.z = lerp(finite(keeper.root.rotation.z, 0), 0, rotAlpha);
    keeper.body.position.set(0, 0.88, 0);
    keeper.body.rotation.x = lerp(finite(keeper.body.rotation.x, 0), 0.58, rotAlpha);
    keeper.body.rotation.y = 0;
    keeper.body.rotation.z = 0;
    if (keeper.head) keeper.head.rotation.set(0.35, 0, 0);
    if (keeper.leftArm) keeper.leftArm.rotation.set(-0.35, 0, 0.22);
    if (keeper.rightArm) keeper.rightArm.rotation.set(-0.35, 0, -0.22);
    if (keeper.leftLeg) keeper.leftLeg.rotation.set(0, 0, 0);
    if (keeper.rightLeg) keeper.rightLeg.rotation.set(0, 0, 0);
    return;
  }

  keeper.root.rotation.z = lerp(finite(keeper.root.rotation.z, 0), 0, rotAlpha);

  switch (keeperCelebId) {
    case 'dibu_shimmy': {
      keeper.root.position.y = Math.abs(Math.sin(t * 10)) * 0.14;
      keeper.root.rotation.y = 0;
      keeper.body.position.set(0, 0.88, 0);
      keeper.body.rotation.set(0, Math.sin(t * 12) * 0.28, Math.sin(t * 12) * 0.18);
      if (keeper.head) keeper.head.rotation.set(0, 0, -Math.sin(t * 12) * 0.16);
      if (keeper.leftArm) keeper.leftArm.rotation.set(-0.7 + Math.sin(t * 12) * 0.45, 0, -0.95);
      if (keeper.rightArm) keeper.rightArm.rotation.set(-0.7 - Math.sin(t * 12) * 0.45, 0, 0.95);
      if (keeper.leftLeg) keeper.leftLeg.rotation.set(0, 0, -0.18);
      if (keeper.rightLeg) keeper.rightLeg.rotation.set(0, 0, 0.18);
      break;
    }

    case 'golden_glove_lift': {
      if (keeper.goldenGloveProp) keeper.goldenGloveProp.visible = true;
      keeper.root.position.y = Math.abs(Math.sin(t * 7)) * 0.22;
      keeper.root.rotation.y = 0;
      keeper.body.position.set(0, 0.88, 0);
      keeper.body.rotation.set(0, 0, Math.sin(t * 3.5) * 0.1);
      if (keeper.head) keeper.head.rotation.set(-0.18, 0, 0);
      if (keeper.rightArm) keeper.rightArm.rotation.set(-2.85, 0, 0.15);
      if (keeper.leftArm) keeper.leftArm.rotation.set(-2.35 + Math.sin(t * 8) * 0.25, 0, -0.45);
      if (keeper.leftLeg) keeper.leftLeg.rotation.set(0, 0, -0.14);
      if (keeper.rightLeg) keeper.rightLeg.rotation.set(0, 0, 0.14);
      break;
    }

    case 'finger_wag': {
      keeper.root.position.y = 0;
      keeper.root.rotation.y = 0;
      keeper.body.position.set(0, 0.88, 0);
      keeper.body.rotation.set(0, 0, 0);
      if (keeper.head) keeper.head.rotation.set(0, -Math.sin(t * 7) * 0.28, 0);
      if (keeper.rightArm) {
        keeper.rightArm.rotation.set(-1.65, Math.sin(t * 14) * 0.55, 0.22 + Math.sin(t * 14) * 0.35);
      }
      if (keeper.leftArm) keeper.leftArm.rotation.set(0.15, 0, -0.55);
      if (keeper.leftLeg) keeper.leftLeg.rotation.set(0, 0, -0.1);
      if (keeper.rightLeg) keeper.rightLeg.rotation.set(0, 0, 0.1);
      break;
    }

    case 'keeper_moonwalk': {
      const stride = Math.sin(t * 9);
      keeper.root.rotation.y = Math.PI * 0.35;
      keeper.root.position.x = Math.sin(t * 1.8) * 1.4;
      keeper.root.position.y = Math.abs(stride) * 0.04;
      keeper.body.position.set(0, 0.88, 0);
      keeper.body.rotation.set(-0.14, 0, 0);
      if (keeper.head) keeper.head.rotation.set(0.18, 0, 0);
      if (keeper.leftLeg) keeper.leftLeg.rotation.set(stride * 0.55, 0, 0);
      if (keeper.rightLeg) keeper.rightLeg.rotation.set(-stride * 0.55, 0, 0);
      if (keeper.leftArm) keeper.leftArm.rotation.set(-0.4 + stride * 0.35, 0, -0.35);
      if (keeper.rightArm) keeper.rightArm.rotation.set(-2.45, 0, 0.25);
      break;
    }

    default: {
      keeper.root.position.y = Math.abs(Math.sin(t * 8)) * 0.28;
      keeper.body.position.set(0, 0.88, 0);
      keeper.body.rotation.set(0, 0, 0);
      if (keeper.head) keeper.head.rotation.set(0, 0, 0);
      if (keeper.leftArm) keeper.leftArm.rotation.set(-2.6, 0, -0.25);
      if (keeper.rightArm) keeper.rightArm.rotation.set(-2.6, 0, 0.25);
      if (keeper.leftLeg) keeper.leftLeg.rotation.set(0, 0, 0);
      if (keeper.rightLeg) keeper.rightLeg.rotation.set(0, 0, 0);
      break;
    }
  }
}
