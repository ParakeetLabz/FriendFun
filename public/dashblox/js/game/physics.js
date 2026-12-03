// Simple character physics: AABB vs axis-aligned part boxes, gravity, step-up, platform carry.
import * as THREE from 'three';

export const GRAVITY = 196.2;
export const WALK_SPEED = 16;
export const JUMP_POWER = 50;
export const HALF_W = 0.9;
export const HEIGHT = 5;

const CELL = 16;
const gridCache = new WeakMap();
const nearby = [];
let queryStamp = 0;

function getSpatialIndex(parts) {
  let entry = gridCache.get(parts);
  if (!entry || entry.len !== parts.length || (parts.version != null && entry.version !== parts.version)) {
    const cells = new Map();
    const large = [];
    for (let i = 0; i < parts.length; i++) {
      const p = parts[i];
      if (!p.solid) continue;
      if (p.size.x > 64 || p.size.z > 64 || (p.delta && p.delta.lengthSq() > 0)) {
        large.push(p);
        continue;
      }
      const x0 = Math.floor((p.pos.x - p.size.x / 2) / CELL);
      const x1 = Math.floor((p.pos.x + p.size.x / 2) / CELL);
      const z0 = Math.floor((p.pos.z - p.size.z / 2) / CELL);
      const z1 = Math.floor((p.pos.z + p.size.z / 2) / CELL);
      for (let gx = x0; gx <= x1; gx++) {
        for (let gz = z0; gz <= z1; gz++) {
          const k = (gx + 512) * 1024 + (gz + 512);
          let bucket = cells.get(k);
          if (!bucket) { bucket = []; cells.set(k, bucket); }
          bucket.push(p);
        }
      }
    }
    entry = { len: parts.length, version: parts.version, cells, large };
    gridCache.set(parts, entry);
  }
  return entry;
}

function queryNearby(parts, x, z, radius) {
  const { cells, large } = getSpatialIndex(parts);
  nearby.length = 0;
  const stamp = ++queryStamp;
  for (let i = 0; i < large.length; i++) {
    const p = large[i];
    p._qStamp = stamp;
    nearby.push(p);
  }
  const x0 = Math.floor((x - radius) / CELL);
  const x1 = Math.floor((x + radius) / CELL);
  const z0 = Math.floor((z - radius) / CELL);
  const z1 = Math.floor((z + radius) / CELL);
  for (let gx = x0; gx <= x1; gx++) {
    for (let gz = z0; gz <= z1; gz++) {
      const bucket = cells.get((gx + 512) * 1024 + (gz + 512));
      if (!bucket) continue;
      for (let i = 0; i < bucket.length; i++) {
        const p = bucket[i];
        if (p._qStamp !== stamp) {
          p._qStamp = stamp;
          nearby.push(p);
        }
      }
    }
  }
  return nearby;
}

export function createBody(x, y, z) {
  return {
    pos: new THREE.Vector3(x, y, z),
    vel: new THREE.Vector3(),
    grounded: false,
    ground: null,
    coyoteTimer: 0,
    jumpBuffer: 0,
    _prevJump: false,
  };
}

function overlaps(b, p, pad = 0) {
  const hx = p.size.x / 2 + pad, hy = p.size.y / 2 + pad, hz = p.size.z / 2 + pad;
  return b.pos.x + HALF_W > p.pos.x - hx && b.pos.x - HALF_W < p.pos.x + hx &&
    b.pos.y + HEIGHT > p.pos.y - hy && b.pos.y < p.pos.y + hy &&
    b.pos.z + HALF_W > p.pos.z - hz && b.pos.z - HALF_W < p.pos.z + hz;
}

/** True when the body touches the part (with a small margin). */
export function touching(b, p, pad = 0.12) { return overlaps(b, p, pad); }

function anyOverlap(b, parts) {
  for (const p of parts) if (p.solid && overlaps(b, p)) return true;
  return false;
}

function resolveHorizontal(b, parts, axis, v) {
  for (const p of parts) {
    if (!p.solid || !overlaps(b, p)) continue;
    const top = p.pos.y + p.size.y / 2;
    const rise = top - b.pos.y;
    if (b.grounded && rise > 0 && rise <= 1.3) {
      const oldY = b.pos.y;
      b.pos.y = top + 0.001;
      if (!anyOverlap(b, parts)) continue;
      b.pos.y = oldY;
    }
    const half = p.size[axis] / 2;
    if (v > 0) b.pos[axis] = p.pos[axis] - half - HALF_W - 0.0001;
    else if (v < 0) b.pos[axis] = p.pos[axis] + half + HALF_W + 0.0001;
    else {
      // no velocity along axis (e.g. a moving part pushed into us): push out the short way
      b.pos[axis] = b.pos[axis] < p.pos[axis] ? p.pos[axis] - half - HALF_W - 0.0001 : p.pos[axis] + half + HALF_W + 0.0001;
    }
    b.vel[axis] = 0;
  }
}

/**
 * Advance the body. move: unit-ish Vector3 (x,z). Returns {jumped, landed}.
 */
export function stepBody(b, parts, dt, move, wantJump, mods = {}) {
  if (mods.fly) {
    const flySpeed = WALK_SPEED * (mods.speedMult || 1) * 1.8;
    b.vel.set(move.x * flySpeed, (mods.flyY || 0) * flySpeed, move.z * flySpeed);
    b.pos.addScaledVector(b.vel, dt);
    b.grounded = false;
    b.ground = null;
    return { jumped: false, landed: false };
  }
  const walkSpeed = WALK_SPEED * (mods.speedMult || 1);
  const jumpPower = JUMP_POWER * (mods.jumpMult || 1);
  const res = { jumped: false, landed: false };
  const wasGrounded = b.grounded;

  if (b.ground && b.ground.delta) b.pos.add(b.ground.delta);

  const k = 1 - Math.exp(-(b.grounded ? 30 : 10) * dt);
  b.vel.x += (move.x * walkSpeed - b.vel.x) * k;
  b.vel.z += (move.z * walkSpeed - b.vel.z) * k;

  if (b.grounded) b.coyoteTimer = 0.10;
  else b.coyoteTimer = Math.max(0, (b.coyoteTimer || 0) - dt);

  if (wantJump && !b._prevJump) b.jumpBuffer = 0.12;
  else b.jumpBuffer = Math.max(0, (b.jumpBuffer || 0) - dt);
  b._prevJump = !!wantJump;

  if ((b.jumpBuffer > 0 || (wantJump && b.grounded)) && b.coyoteTimer > 0) {
    b.vel.y = jumpPower;
    b.grounded = false;
    b.coyoteTimer = 0;
    b.jumpBuffer = 0;
    res.jumped = true;
  }
  b.vel.y = Math.max(-160, b.vel.y - GRAVITY * dt);

  const steps = Math.max(1, Math.ceil(Math.max(Math.abs(b.vel.x), Math.abs(b.vel.y), Math.abs(b.vel.z)) * dt / 0.4));
  const h = dt / steps;
  const sweepR = HALF_W + Math.max(Math.abs(b.vel.x), Math.abs(b.vel.z)) * dt + 2;
  const cand = queryNearby(parts, b.pos.x, b.pos.z, sweepR);
  let grounded = false, ground = null;
  for (let i = 0; i < steps; i++) {
    b.pos.x += b.vel.x * h;
    resolveHorizontal(b, cand, 'x', b.vel.x);
    b.pos.z += b.vel.z * h;
    resolveHorizontal(b, cand, 'z', b.vel.z);
    b.pos.y += b.vel.y * h;
    for (let j = 0; j < cand.length; j++) {
      const p = cand[j];
      if (!p.solid || !overlaps(b, p)) continue;
      if (b.vel.y <= 0) {
        b.pos.y = p.pos.y + p.size.y / 2;
        b.vel.y = 0;
        grounded = true; ground = p;
      } else {
        b.pos.y = p.pos.y - p.size.y / 2 - HEIGHT - 0.0001;
        b.vel.y = 0;
      }
    }
  }
  b.grounded = grounded;
  b.ground = ground;
  if (grounded && !wasGrounded) res.landed = true;
  return res;
}
