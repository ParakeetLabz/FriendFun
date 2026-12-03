// 3D Aerodynamic Soccer Physics for Bend It Like Jackson.
import * as THREE from 'three';
export * from './specs.js';

import {
  GOAL_HALF_W,
  GOAL_HEIGHT,
  POST_RADIUS,
  BALL_RADIUS,
  PENALTY_Z,
  BALL_SPECS,
  KICK_TYPES,
  CHARACTER_SPECS,
  TRICK_SHOTS,
} from './specs.js';

function ownSpec(table, key, fallback = null) {
  return typeof key === 'string' && Object.hasOwn(table, key) ? table[key] : fallback;
}

function estimateRemainingFlightTime(distZ, vz, drag) {
  if (!Number.isFinite(distZ) || distZ <= 0) return 0.1;
  const spd = Math.max(3.5, Math.abs(vz));
  if (drag > 1e-4) {
    const ratio = (drag * distZ) / spd;
    if (ratio < 0.88) {
      return -Math.log(1 - ratio) / drag;
    }
    return (distZ / spd) * 1.45;
  }
  return distZ / spd;
}

/**
 * Computes initial 3D launch velocity and spin so a shot aimed at (targetX, targetY)
 * arrives accurately after accounting for linear drag, gravity, Magnus curve,
 * character traits, and secret/trick-shot launch physics.
 */
export function computeShotLaunch(opts = {}) {
  const {
    kickSpotX,
    kickSpotZ,
    startX,
    startZ,
    targetX = 0,
    targetY = 1.2,
    spin,
    spinAmount,
    power01 = 0.75,
    kickTypeId = 'curl',
    ballId = 'classic',
    windX = 0,
    isOnFire = false,
    characterId = 'jackson',
    trickId = null,
  } = opts && typeof opts === 'object' ? opts : {};

  const sx = Number.isFinite(kickSpotX) ? kickSpotX : Number.isFinite(startX) ? startX : 0;
  const sz = Number.isFinite(kickSpotZ) ? kickSpotZ : Number.isFinite(startZ) ? startZ : PENALTY_Z;
  const tx = Number.isFinite(targetX) ? targetX : 0;
  const ty = Number.isFinite(targetY) ? targetY : 1.2;
  const wx = Number.isFinite(windX) ? windX : 0;
  const rawSpin = Number.isFinite(spin) ? spin : Number.isFinite(spinAmount) ? spinAmount : 0;
  const spinVal = THREE.MathUtils.clamp(rawSpin, -1, 1);

  const kick = ownSpec(KICK_TYPES, kickTypeId, KICK_TYPES.curl);
  const ball = ownSpec(BALL_SPECS, ballId, BALL_SPECS.classic);
  const charSpec = ownSpec(CHARACTER_SPECS, characterId, CHARACTER_SPECS.jackson);
  const trick = ownSpec(TRICK_SHOTS, trickId, null);
  const activeTrickId = trick ? trick.id : null;

  let p = THREE.MathUtils.clamp(Number.isFinite(power01) ? power01 : 0.75, 0.22, 1.0);
  if (activeTrickId === 'bicycle_360') {
    p = Math.max(p, 0.84);
  }

  const r = ball.radius ?? BALL_RADIUS;
  const k = ball.drag ?? 0.12;
  const spinDecay = ball.spinDecay ?? 0.08;
  const fireMult = isOnFire ? 1.08 : 1.0;

  let baseSpeed = kick.speedBase * (0.62 + p * 0.48);
  if (activeTrickId === 'frog_hop') {
    baseSpeed = Math.max(20.5, baseSpeed);
  }
  const speed = baseSpeed * (ball.speedMult ?? 1.0) * (trick?.speedMult ?? 1.0) * fireMult;

  const dx = tx - sx;
  const dz = 0 - sz;
  const rawHorizDist = Math.hypot(dx, dz);
  const horizDist = Number.isFinite(rawHorizDist) ? Math.max(0.1, rawHorizDist) : 0.1;

  // Drag-aware flight time estimate: keeps |vz0| close to intended launch speed
  const dragScale = 1 / (1 + 0.35 * k);
  const approxTime = Math.max(0.01, horizDist / Math.max(6.0, speed * dragScale));

  // Linear-drag integral factors: p(T) = p0 + v0 * phi1 + a * phi2
  let phi1;
  let phi2;
  if (k > 1e-4) {
    const ekT = Math.exp(-k * approxTime);
    phi1 = (1 - ekT) / k;
    phi2 = (approxTime - phi1) / k;
  } else {
    phi1 = approxTime;
    phi2 = 0.5 * approxTime * approxTime;
  }
  phi1 = Math.max(1e-4, phi1);
  phi2 = Math.max(0, phi2);

  // Exact displacement factor for Magnus acceleration a(t) = a0 * exp(-(k + spinDecay) * t)
  // under linear velocity drag k.
  let phiMag;
  const kd = k + spinDecay;
  const termKd = kd > 1e-4 ? (1 - Math.exp(-kd * approxTime)) / kd : approxTime;
  if (spinDecay > 1e-4) {
    phiMag = Math.max(0, (phi1 - termKd) / spinDecay);
  } else {
    phiMag = phi2;
  }

  let effectiveSpin = spinVal;
  if (activeTrickId === 'boomerang' && Math.abs(effectiveSpin) < 0.25) {
    effectiveSpin = 0.95;
  }

  const trickCurlMult =
    activeTrickId === 'boomerang' ? 2.25 : (trick?.curlMult ?? 1.0);
  const rawCurl =
    effectiveSpin *
    Math.abs(kick.curlStrength) *
    (ball.curlMult ?? 1.0) *
    (charSpec.curveMult ?? 1.0) *
    trickCurlMult;
  const maxCurl = Math.min(44, 1.55 * speed);
  const effectiveCurl = THREE.MathUtils.clamp(rawCurl, -maxCurl, maxCurl);

  const signedCurl = kick.id === 'trivela' ? -effectiveCurl : effectiveCurl;
  const spinY = -signedCurl * 0.42;

  let spinX = kick.id === 'panenka' ? -2.2 : -1.8 * p;
  if (activeTrickId === 'paradinha') spinX = -2.3;
  else if (activeTrickId === 'meteor_dip') spinX = -4.2;

  // Keep forward-axis roll out of world-Z Magnus so sweeping lateral velocity
  // does not generate spurious vertical lift/slam on high-curl shots.
  const spinZ = 0;

  const vz = dz / phi1;
  const magnusAx0 = spinY * vz * 0.14;
  const magnusAy0 = -spinX * vz * 0.14;

  const g = 9.81 * (ball.gravityMult ?? 1.0) * (trick?.gravityMult ?? 1.0);
  const gTerm = activeTrickId === 'meteor_dip' ? 0.8268 * g * phi2 : g * phi2;

  let effTargetY = ty;
  if (activeTrickId === 'meteor_dip') {
    effTargetY = Math.min(ty, 1.9);
  } else if (activeTrickId === 'paradinha') {
    effTargetY = Math.min(ty, 1.75);
  }
  const dy = effTargetY - r;

  const loftExtra =
    activeTrickId === 'paradinha'
      ? 0
      : kick.loftBias * (1 - p * 0.3) * 0.35 +
        (charSpec.loftBonus ?? 0) * 1.5 +
        (trick?.loftBonus ?? 0) * 0.35;

  let vx = (dx - magnusAx0 * phiMag) / phi1;
  let vy = (dy + gTerm - magnusAy0 * phiMag) / phi1 + loftExtra;

  // Trick-specific analytical launch overrides
  let trickFreq = 0;
  let trickAmp = 0;
  const trickDir = spinVal >= 0 ? 1 : -1;

  if (activeTrickId === 'zigzag') {
    const omega = THREE.MathUtils.clamp((4 * Math.PI) / approxTime, 18, 42);
    const ampDisp = 0.55;
    trickFreq = omega;
    trickAmp = trickDir * ampDisp * omega * omega;
    vx -= trickDir * ampDisp * omega * (1 + 0.35 * k * approxTime);
  } else if (activeTrickId === 'bicycle_360') {
    const helixR = 0.36;
    const omega = THREE.MathUtils.clamp((4 * Math.PI) / approxTime, 18, 44);
    trickFreq = omega;
    trickAmp = helixR * omega * omega;
    vx += helixR * omega * (1 + 0.35 * k * approxTime);
  } else if (activeTrickId === 'frog_hop') {
    // Positive mini-hop arc (~28% of approxTime to bounce #1) scaled by effective gravity + drag
    const t1 = THREE.MathUtils.clamp(0.28 * approxTime, 0.10, 0.26);
    const effG0 = g + Math.max(0, spinX * vz * 0.14);
    vy = THREE.MathUtils.clamp(0.5 * effG0 * t1 * (1 + 0.35 * k * t1), 0.55, 2.5);
  }

  // Keep windX referenced cleanly for signature parity (applied dynamically in stepBallPhysics)
  void wx;

  const vel = new THREE.Vector3(vx, vy, vz);
  const spinVec = new THREE.Vector3(spinX, spinY, spinZ);

  // Zero-allocation scalar shooting-method refinement (60Hz reference) matching
  // stepBallPhysics deterministic forces (no windX, knuckle, or wobble).
  // Protects frog_hop's mini-hop vy (refines vel.x + syncs approxTime only),
  // skips homing fight on magneto_bins (runs 1 pass to sync approxTime),
  // and skips degenerate sz (<= 0.25 or >= 100).
  let syncedApproxTime = approxTime;
  if (sz > 0.25 && sz < 100) {
    const solveDt = 1 / 60;
    const maxSimT = Math.min(8.0, approxTime * 3.0 + 0.5);
    const shootTargetY = Math.max(r + 0.02, effTargetY);
    const gb = ball.groundBounce ?? 0.52;
    const gf = ball.groundFriction ?? 0.82;
    const isFrogHop = activeTrickId === 'frog_hop';
    const isMagneto = activeTrickId === 'magneto_bins';
    const maxIters = isMagneto ? 1 : 4;
    const baseG = 9.81 * (ball.gravityMult ?? 1.0);
    const spinExpFac = spinDecay > 0 ? Math.exp(-spinDecay * solveDt) : 1;
    const dragExpFac = k > 0 ? Math.exp(-k * solveDt) : 1;
    const magTargetX = tx >= 0 ? 2.75 : -2.75;
    const magTargetY = 1.92;
    const magTargetZ = -0.35;

    for (let iter = 0; iter < maxIters; iter++) {
      let px = sx;
      let py = r;
      let pz = sz;
      let svx = vel.x;
      let svy = vel.y;
      let svz = vel.z;
      let ssx = spinVec.x;
      let ssy = spinVec.y;
      let t = 0;
      let steps = 0;
      let sbounceCount = 0;
      let crossX = NaN;
      let crossY = NaN;
      let crossT = NaN;
      const splitT = 0.45 * syncedApproxTime;

      while (t < maxSimT && steps < 600) {
        const prevX = px;
        const prevY = py;
        const prevZ = pz;
        const prevVx = svx;
        const prevVy = svy;
        const prevVz = svz;
        const tNext = t + solveDt;

        const homing = isMagneto && pz > -0.25 && (tNext >= 0.1 || svz > 0);
        let normalG = g;
        if (isFrogHop && sbounceCount >= 2) {
          normalG = baseG;
        }
        let activeG = normalG;
        if (activeTrickId === 'meteor_dip') {
          const fracUp = THREE.MathUtils.clamp((splitT - t) / solveDt, 0, 1);
          activeG = (fracUp * -1.2 + (1 - fracUp) * 5.5) * normalG;
        } else if (homing) {
          activeG = 0;
        }

        if (!homing) {
          svx += ssy * svz * 0.14 * solveDt;
          svy += -ssx * svz * 0.14 * solveDt;
          if (spinDecay > 0) {
            ssx *= spinExpFac;
            ssy *= spinExpFac;
          }
        }

        if (activeTrickId === 'zigzag') {
          if (Math.abs(trickFreq) > 1e-6) {
            svx += (trickAmp / trickFreq) * (Math.cos(trickFreq * t) - Math.cos(trickFreq * tNext));
          }
        } else if (activeTrickId === 'bicycle_360') {
          if (Math.abs(trickFreq) > 1e-6) {
            svx -= (trickAmp / trickFreq) * (Math.cos(trickFreq * t) - Math.cos(trickFreq * tNext));
            svy += (trickAmp / trickFreq) * (Math.sin(trickFreq * tNext) - Math.sin(trickFreq * t));
          } else {
            svy += trickAmp * solveDt;
          }
        } else if (homing) {
          const tToGoal = pz > 0 && svz < -0.5 ? Math.min(1.5, pz / -svz) : 0;
          const projectedX = px + svx * tToGoal;
          const fallbackX = projectedX >= 0 ? 2.75 : -2.75;
          const htx = Number.isFinite(magTargetX) ? magTargetX : fallbackX;
          const mdx = htx - px;
          const mdy = magTargetY - py;
          const mdz = magTargetZ - pz;
          const mdist = Math.hypot(mdx, mdy, mdz) || 1;
          const vMag = Math.hypot(svx, svy, svz);
          const homingSpeed = Math.max(24, vMag, isOnFire ? 27 : 24);
          const rate = svz > 0 ? 26 : 14;
          const alpha = 1 - Math.exp(-solveDt * rate);
          svx += ((mdx / mdist) * homingSpeed - svx) * alpha;
          svy += ((mdy / mdist) * homingSpeed - svy) * alpha;
          svz += ((mdz / mdist) * homingSpeed - svz) * alpha;
        }

        svy -= activeG * solveDt;
        if (k > 0) {
          svx *= dragExpFac;
          svy *= dragExpFac;
          svz *= dragExpFac;
        }

        px += 0.5 * (prevVx + svx) * solveDt;
        py += 0.5 * (prevVy + svy) * solveDt;
        pz += 0.5 * (prevVz + svz) * solveDt;

        if (py < r) {
          py = r;
          if (isFrogHop && sbounceCount < 2 && svy < -0.2) {
            sbounceCount += 1;
            if (sbounceCount === 1) {
              const remT1 = Math.max(
                0.16,
                estimateRemainingFlightTime(Math.max(0, pz), svz, k)
              );
              const dtHop2 = THREE.MathUtils.clamp(0.45 * remT1, 0.10, 0.42);
              const effG1 = activeG + Math.max(0, ssx * svz * 0.14);
              svy = THREE.MathUtils.clamp(
                0.5 * effG1 * dtHop2 * (1 + 0.35 * k * dtHop2),
                0.65,
                3.6
              );
              svx *= 0.98;
              svz *= 0.98;
            } else {
              const remT = THREE.MathUtils.clamp(
                estimateRemainingFlightTime(Math.max(0.2, pz), svz, k),
                0.10,
                1.35
              );
              const effPopG = baseG + Math.max(0, ssx * svz * 0.14) * 0.85;
              const p1 = k > 1e-4 ? (1 - Math.exp(-k * remT)) / k : remT;
              const p2 = k > 1e-4 ? (remT - p1) / k : 0.5 * remT * remT;
              svy = THREE.MathUtils.clamp((1.48 - py + effPopG * p2) / p1, 1.8, 11.5);
              svx *= 0.98;
              svz *= 0.98;
            }
          } else if (svy < -1.0) {
            sbounceCount += 1;
            svy = -svy * gb;
            svx *= gf;
            svz *= gf;
          } else if (svy < 0 && !(isFrogHop && sbounceCount < 2)) {
            svy = 0;
          }
        }

        t = tNext;
        steps++;

        if (pz <= 0) {
          const f = prevZ / (prevZ - pz);
          crossX = prevX + (px - prevX) * f;
          crossY = prevY + (py - prevY) * f;
          crossT = t - solveDt + f * solveDt;
          break;
        }
      }

      if (!Number.isFinite(crossX) || !Number.isFinite(crossT) || crossT <= 0.01) break;
      syncedApproxTime = crossT;
      if (isMagneto || svz >= -0.05) break;

      const errX = tx - crossX;
      const errY = shootTargetY - crossY;
      if (isFrogHop) {
        if (Math.abs(errX) < 0.008) break;
        const phi1Cross = k > 1e-4 ? (1 - Math.exp(-k * crossT)) / k : crossT;
        const effPhi = Math.max(0.1, phi1Cross);
        vel.x += (errX / effPhi) * 0.95;
      } else {
        if (Math.abs(errX) < 0.008 && Math.abs(errY) < 0.008) break;
        const phi1Cross = k > 1e-4 ? (1 - Math.exp(-k * crossT)) / k : crossT;
        const effPhi = Math.max(0.1, phi1Cross);
        vel.x += (errX / effPhi) * 0.95;
        vel.y += (errY / effPhi) * 0.95;
      }
    }
  }

  return {
    vel,
    spinVec,
    spin: spinVec, // backward-compatible alias for legacy main.js callers
    approxTime: syncedApproxTime,
    trickId: activeTrickId,
    trickFreq,
    trickAmp,
    trickDir,
    signedCurl,
    knuckle: kick.knuckle * (ball.knuckleMult ?? 1.0),
    gravity: g,
    magnetTarget:
      activeTrickId === 'magneto_bins'
        ? { x: tx >= 0 ? 2.75 : -2.75, y: 1.92, z: -0.35 }
        : null,
    speedMph: Math.round(vel.length() * 2.23694),
  };
}

/**
 * Advances 3D ball state by `dt` seconds using per-ball drag, gravity,
 * Magnus force, spin decay, wobble, wind, trick impulses, and turf bounce.
 */
export function stepBallPhysics(ballPos, ballVel, ballSpin, dt, ctx = {}) {
  if (!Number.isFinite(dt) || dt <= 0) {
    return { hitGround: false, bounceInfo: null, trickTrigger: null };
  }

  const {
    ballSpec: rawBallSpec,
    ballId = 'classic',
    kickType: rawKickType,
    kickTypeId = 'curl',
    trickId = null,
    flightTime: rawFlightTime = 0,
    windX: rawWindX = 0,
    isOnFire = false,
    bounceCount: rawBounceCount = 0,
    magnetTarget = null,
    knuckle: rawKnuckle,
    trickFreq: rawTrickFreq = 0,
    trickAmp: rawTrickAmp = 0,
  } = ctx && typeof ctx === 'object' ? ctx : {};

  const flightTime = Number.isFinite(rawFlightTime) ? rawFlightTime : 0;
  const rawApproxTime = Number(ctx?.approxTime);
  const hasApproxTime = Number.isFinite(rawApproxTime) && rawApproxTime > 0;
  const approxTime = hasApproxTime ? rawApproxTime : 0.45;
  const windX = Number.isFinite(rawWindX) ? rawWindX : 0;
  const bounceCount =
    Number.isFinite(rawBounceCount) && rawBounceCount >= 0 ? Math.floor(rawBounceCount) : 0;
  const trickFreq = Number.isFinite(rawTrickFreq) ? rawTrickFreq : 0;
  const trickAmp = Number.isFinite(rawTrickAmp) ? rawTrickAmp : 0;

  const ballSpec =
    rawBallSpec && typeof rawBallSpec === 'object'
      ? rawBallSpec
      : ownSpec(BALL_SPECS, ballId, BALL_SPECS.classic);
  const kickType =
    rawKickType && typeof rawKickType === 'object'
      ? rawKickType
      : ownSpec(KICK_TYPES, kickTypeId, KICK_TYPES.curl);
  const trick = ownSpec(TRICK_SHOTS, trickId, null);
  const activeTrickId = trick ? trick.id : null;

  const tPrev = flightTime;
  const tNext = flightTime + dt;
  const ballRadius = ballSpec.radius ?? BALL_RADIUS;

  let trickTrigger = null;

  // Determine Magneto Top-Bins active homing state
  const isMagnetoHoming =
    activeTrickId === 'magneto_bins' &&
    ballPos.z > -0.25 &&
    (tNext >= 0.1 || ballVel.z > 0);

  if (activeTrickId === 'magneto_bins' && isMagnetoHoming) {
    if ((tPrev < 0.1 && tNext >= 0.1) || ballVel.z > 0) {
      trickTrigger = { id: 'magneto_bins', phase: 'magneto_lock' };
    }
  }

  // Gravity (supports meteor_dip two-phase plunge, frog_hop post-bounce pop, magneto zero-g lock)
  let normalG = 9.81 * (ballSpec.gravityMult ?? 1.0) * (trick?.gravityMult ?? 1.0);
  if (activeTrickId === 'frog_hop' && bounceCount >= 2) {
    normalG = 9.81 * (ballSpec.gravityMult ?? 1.0);
  }

  let activeG = normalG;
  if (activeTrickId === 'meteor_dip') {
    const splitT = 0.45 * (approxTime || 0.45);
    const fracUp = THREE.MathUtils.clamp((splitT - tPrev) / dt, 0, 1);
    activeG = (fracUp * -1.2 + (1 - fracUp) * 5.5) * normalG;
    if (tPrev < splitT && tNext >= splitT) {
      trickTrigger = { id: 'meteor_dip', phase: 'meteor_dip_dive' };
    }
  } else if (isMagnetoHoming) {
    activeG = 0;
  }

  if (activeTrickId === 'boomerang') {
    const snapT = 0.38 * (approxTime || 0.45);
    if (tPrev < snapT && tNext >= snapT) {
      trickTrigger = { id: 'boomerang', phase: 'boomerang_snap' };
    }
  } else if (activeTrickId === 'ghost_mirage') {
    if (tPrev < 0.08 && tNext >= 0.08) {
      trickTrigger = { id: 'ghost_mirage', phase: 'mirage_split' };
    }
  }

  // Capture initial velocity for dt-invariant trapezoidal position integration
  const prevVelX = ballVel.x;
  const prevVelY = ballVel.y;
  const prevVelZ = ballVel.z;

  // Magnus force + exponential spin decay (lateral-vertical Magnus only; magnusZ = 0
  // keeps -vz monotonic across angled high-curl shots while preserving wall bend)
  if (!isMagnetoHoming) {
    const magnusX = (ballSpin.y * ballVel.z - ballSpin.z * ballVel.y) * 0.14;
    const magnusY = (ballSpin.z * ballVel.x - ballSpin.x * ballVel.z) * 0.14;
    ballVel.x += magnusX * dt;
    ballVel.y += magnusY * dt;

    const spinDecay = ballSpec.spinDecay ?? 0.08;
    if (spinDecay > 0) {
      ballSpin.multiplyScalar(Math.exp(-spinDecay * dt));
    }

    // Knuckleball flutter
    const knuckle = Number.isFinite(rawKnuckle)
      ? rawKnuckle
      : kickType.knuckle * (ballSpec.knuckleMult ?? 1.0);
    if (knuckle > 0.05 && tNext > 0.12) {
      const kScale = activeTrickId === 'zigzag' ? 0.15 : 1.0;
      const flutterX = Math.sin(tNext * 21) * 14 * knuckle * kScale;
      const flutterY = Math.cos(tNext * 17) * 9 * knuckle * kScale;
      ballVel.x += flutterX * dt;
      ballVel.y += flutterY * dt;
    }

    // Lumpy / lightweight ball aerodynamic wobble (pumpkin, balloon, beachball, etc.)
    const wobble = ballSpec.wobble ?? 0;
    if (wobble > 0.01 && tNext > 0.08 && activeTrickId !== 'zigzag') {
      ballVel.x += Math.sin(tNext * 19) * wobble * 6.0 * dt;
      ballVel.y += Math.cos(tNext * 15) * wobble * 3.8 * dt;
    }
  }

  // Mid-flight trick impulses (exact dt-invariant interval integrals for oscillatory tricks)
  if (activeTrickId === 'zigzag') {
    const freq =
      trickFreq || (hasApproxTime ? THREE.MathUtils.clamp((4 * Math.PI) / approxTime, 18, 42) : 18);
    const amp = trickAmp || 0.55 * freq * freq;
    if (Math.abs(freq) > 1e-6) {
      ballVel.x += (amp / freq) * (Math.cos(freq * tPrev) - Math.cos(freq * tNext));
    }
  } else if (activeTrickId === 'bicycle_360') {
    const freq =
      trickFreq || (hasApproxTime ? THREE.MathUtils.clamp((4 * Math.PI) / approxTime, 18, 44) : 30);
    const amp = trickAmp || 0.36 * freq * freq;
    if (Math.abs(freq) > 1e-6) {
      ballVel.x -= (amp / freq) * (Math.cos(freq * tPrev) - Math.cos(freq * tNext));
      ballVel.y += (amp / freq) * (Math.sin(freq * tNext) - Math.sin(freq * tPrev));
    } else {
      ballVel.y += amp * dt;
    }
  } else if (isMagnetoHoming) {
    const tToGoal =
      ballPos.z > 0 && ballVel.z < -0.5 ? Math.min(1.5, ballPos.z / -ballVel.z) : 0;
    const projectedX = ballPos.x + ballVel.x * tToGoal;
    const fallbackX = projectedX >= 0 ? 2.75 : -2.75;
    const tx = Number.isFinite(magnetTarget?.x) ? magnetTarget.x : fallbackX;
    const ty = Number.isFinite(magnetTarget?.y) ? magnetTarget.y : 1.92;
    const tz = Number.isFinite(magnetTarget?.z) ? magnetTarget.z : -0.35;
    const dx = tx - ballPos.x;
    const dy = ty - ballPos.y;
    const dz = tz - ballPos.z;
    const dist = Math.hypot(dx, dy, dz) || 1;
    const homingSpeed = Math.max(24, ballVel.length(), isOnFire ? 27 : 24);
    const rate = ballVel.z > 0 ? 26 : 14;
    const alpha = 1 - Math.exp(-dt * rate);
    const desiredVx = (dx / dist) * homingSpeed;
    const desiredVy = (dy / dist) * homingSpeed;
    const desiredVz = (dz / dist) * homingSpeed;
    ballVel.x += (desiredVx - ballVel.x) * alpha;
    ballVel.y += (desiredVy - ballVel.y) * alpha;
    ballVel.z += (desiredVz - ballVel.z) * alpha;
  }

  // Gravity, wind, exponential air drag, and trapezoidal position integration
  ballVel.y -= activeG * dt;
  if (!isMagnetoHoming && windX !== 0) {
    ballVel.x += windX * (ballSpec.windMult ?? 1.0) * dt;
  }
  const drag = ballSpec.drag ?? 0.12;
  if (drag > 0) {
    ballVel.multiplyScalar(Math.exp(-drag * dt));
  }

  ballPos.x += 0.5 * (prevVelX + ballVel.x) * dt;
  ballPos.y += 0.5 * (prevVelY + ballVel.y) * dt;
  ballPos.z += 0.5 * (prevVelZ + ballVel.z) * dt;

  // Ground collision & bounce
  let hitGround = false;
  let bounceInfo = null;

  if (ballPos.y < ballRadius) {
    ballPos.y = ballRadius;
    const impactSpeed = Math.abs(ballVel.y);

    if (activeTrickId === 'frog_hop' && bounceCount < 2 && prevVelY < -0.05 && ballVel.y < -0.2) {
      hitGround = true;
      const newBounceCount = bounceCount + 1;
      if (newBounceCount === 1) {
        const hopDrag = ballSpec.drag ?? 0.12;
        const remT1 = Math.max(
          0.16,
          estimateRemainingFlightTime(Math.max(0, ballPos.z), ballVel.z, hopDrag)
        );
        const dtHop2 = THREE.MathUtils.clamp(0.45 * remT1, 0.10, 0.42);
        const effG1 = activeG + Math.max(0, ballSpin.x * ballVel.z * 0.14);
        ballVel.y = THREE.MathUtils.clamp(
          0.5 * effG1 * dtHop2 * (1 + 0.35 * hopDrag * dtHop2),
          0.65,
          3.6
        );
        ballVel.x *= 0.98;
        ballVel.z *= 0.98;
        trickTrigger = { id: 'frog_hop', phase: 'frog_hop_1', bounceCount: 1 };
      } else {
        const popDrag = ballSpec.drag ?? 0.12;
        const remT = THREE.MathUtils.clamp(
          estimateRemainingFlightTime(Math.max(0.2, ballPos.z), ballVel.z, popDrag),
          0.10,
          1.35
        );
        const postPopG = 9.81 * (ballSpec.gravityMult ?? 1.0);
        const effPopG = postPopG + Math.max(0, ballSpin.x * ballVel.z * 0.14) * 0.85;
        const p1 = popDrag > 1e-4 ? (1 - Math.exp(-popDrag * remT)) / popDrag : remT;
        const p2 = popDrag > 1e-4 ? (remT - p1) / popDrag : 0.5 * remT * remT;
        ballVel.y = THREE.MathUtils.clamp(
          (1.48 - ballPos.y + effPopG * p2) / p1,
          1.8,
          11.5
        );
        ballVel.x *= 0.98;
        ballVel.z *= 0.98;
        trickTrigger = { id: 'frog_hop', phase: 'frog_hop_2', bounceCount: 2 };
      }
      bounceInfo = {
        impactSpeed,
        x: ballPos.x,
        z: ballPos.z,
        ballId: ballSpec.id,
        bounceIndex: newBounceCount,
      };
    } else if (prevVelY < -0.05 && ballVel.y < -1.0) {
      hitGround = true;
      const gb = ballSpec.groundBounce ?? 0.52;
      const gf = ballSpec.groundFriction ?? 0.82;
      ballVel.y = -ballVel.y * gb;
      ballVel.x *= gf;
      ballVel.z *= gf;
      bounceInfo = {
        impactSpeed,
        x: ballPos.x,
        z: ballPos.z,
        ballId: ballSpec.id,
        bounceIndex: bounceCount + 1,
      };
    } else if (ballVel.y < 0) {
      ballVel.y = 0;
    }
  }

  return { hitGround, bounceInfo, trickTrigger };
}

/**
 * Resolves sphere-vs-capsule collision for goalposts and crossbar.
 * Uses per-ball `radius` and `postBounce` (1 + restitution in (1.0, 2.0), default 1.82).
 * Returns { hit: boolean, normal: THREE.Vector3, point: THREE.Vector3 }
 */
export function collideGoalFrame(pos, vel, ballSpec = BALL_SPECS.classic) {
  const ballRadius =
    Number.isFinite(ballSpec?.radius) && ballSpec.radius > 0 ? ballSpec.radius : BALL_RADIUS;
  const r = ballRadius + POST_RADIUS;
  const rawPostBounce = Number.isFinite(ballSpec?.postBounce) ? ballSpec.postBounce : 1.82;
  const bounceFactor = THREE.MathUtils.clamp(rawPostBounce, 1.05, 1.98);
  const tDamp = 0.88;
  const e = bounceFactor - 1;
  let hit = false;
  const hitNormal = new THREE.Vector3(0, 0, 0);
  const hitPoint = new THREE.Vector3();

  function collideCapsule(cx, cy, cz, axis) {
    const dx = pos.x - cx;
    const dy = pos.y - cy;
    const dz = pos.z - cz;
    const d = Math.hypot(dx, dy, dz);
    if (d >= r) return;

    let nx;
    let ny;
    let nz;
    if (d > 1e-6) {
      nx = dx / d;
      ny = dy / d;
      nz = dz / d;
    } else if (axis === 'y' && pos.y > 0 && pos.y < GOAL_HEIGHT) {
      const vRad = Math.hypot(vel.x, vel.z);
      if (vRad > 1e-6) {
        nx = -vel.x / vRad;
        ny = 0;
        nz = -vel.z / vRad;
      } else {
        nx = 0;
        ny = 0;
        nz = 1;
      }
    } else if (axis === 'x' && Math.abs(pos.x) < GOAL_HALF_W) {
      const vRad = Math.hypot(vel.y, vel.z);
      if (vRad > 1e-6) {
        nx = 0;
        ny = -vel.y / vRad;
        nz = -vel.z / vRad;
      } else {
        nx = 0;
        ny = 0;
        nz = 1;
      }
    } else {
      const vLen = Math.hypot(vel.x, vel.y, vel.z);
      if (vLen > 1e-6) {
        nx = -vel.x / vLen;
        ny = -vel.y / vLen;
        nz = -vel.z / vLen;
      } else {
        nx = 0;
        ny = 0;
        nz = 1;
      }
    }

    pos.x = cx + nx * r;
    pos.y = cy + ny * r;
    pos.z = cz + nz * r;

    const vn = vel.x * nx + vel.y * ny + vel.z * nz;
    if (vn < 0) {
      const vtx = vel.x - vn * nx;
      const vty = vel.y - vn * ny;
      const vtz = vel.z - vn * nz;
      vel.x = tDamp * vtx - e * vn * nx;
      vel.y = tDamp * vty - e * vn * ny;
      vel.z = tDamp * vtz - e * vn * nz;
      hit = true;
      hitNormal.set(nx, ny, nz);
      hitPoint.set(cx, cy, cz);
    }
  }

  // Left & right posts: x = +/-GOAL_HALF_W, z = 0, y in [0, GOAL_HEIGHT]
  collideCapsule(-GOAL_HALF_W, THREE.MathUtils.clamp(pos.y, 0, GOAL_HEIGHT), 0, 'y');
  collideCapsule(GOAL_HALF_W, THREE.MathUtils.clamp(pos.y, 0, GOAL_HEIGHT), 0, 'y');

  // Crossbar: y = GOAL_HEIGHT, z = 0, x in [-GOAL_HALF_W, GOAL_HALF_W]
  collideCapsule(THREE.MathUtils.clamp(pos.x, -GOAL_HALF_W, GOAL_HALF_W), GOAL_HEIGHT, 0, 'x');

  return { hit, normal: hitNormal, point: hitPoint };
}
