// DOOMBLOX deterministic PRNG, daily seed, procedural multi-room sector generator, collision, and 2D DDA raycasting.

import {
  CELL_SIZE,
  WALL_HEIGHT,
  PILLAR_HEIGHT,
  RAMP_ELEVATION,
  DECK_ELEVATION,
  PLAYER_RADIUS,
  GRID_CELL,
  ENEMY_DEFS,
  PICKUP_DEFS,
  BIOME_DEFS,
  BIOME_ORDER,
  MUTATOR_DEFS,
  MUTATOR_LIST,
} from './constants.js';

function isWalkableCell(val) {
  return val === GRID_CELL.FLOOR || val === GRID_CELL.RAMP;
}

function isSolidForMovement(val) {
  return val === GRID_CELL.WALL || val === GRID_CELL.PILLAR;
}

function isSolidForRay(val, blockCover = false) {
  return val === GRID_CELL.WALL || (blockCover && val === GRID_CELL.PILLAR);
}

function normalizeSeed(seed) {
  if (typeof seed === 'string') {
    let h = 2166136261 >>> 0;
    for (let i = 0; i < seed.length; i++) {
      h ^= seed.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }
  if (typeof seed === 'number') {
    if (!Number.isFinite(seed)) return 0x9e3779b9;
    if (Number.isInteger(seed)) return seed >>> 0;
    const hi = Math.trunc(seed) >>> 0;
    const lo = Math.round((seed - Math.trunc(seed)) * 0x100000000) >>> 0;
    return (hi ^ Math.imul(lo, 0x9e3779b1)) >>> 0;
  }
  if (seed == null) return 0;
  if (typeof seed === 'boolean') return seed ? 1 : 0;
  let str;
  try {
    str = String(seed);
  } catch {
    return 0x9e3779b9;
  }
  return normalizeSeed(str);
}

function mixSeed(baseSeed, sectorNum) {
  let h = (baseSeed ^ Math.imul(sectorNum, 0x9e3779b1)) >>> 0;
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35) >>> 0;
  return (h ^ (h >>> 16)) >>> 0;
}

/**
 * Creates a deterministic 32-bit PRNG returning floats in [0, 1).
 * @param {number|string} seed
 * @returns {() => number}
 */
export function mulberry32(seed) {
  let a = normalizeSeed(seed);
  return function () {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Returns the deterministic UTC YYYYMMDD integer seed for Daily Run mode.
 * @param {Date|string|number} [date=new Date()]
 * @returns {number}
 */
export function getDailySeed(date = new Date()) {
  let d;
  if (date == null) {
    d = new Date();
  } else if (date instanceof Date) {
    d = date;
  } else {
    try {
      d = new Date(date);
    } catch {
      d = new Date();
    }
  }
  const safeDate = Number.isNaN(d.getTime()) ? new Date() : d;
  const y = safeDate.getUTCFullYear();
  const m = safeDate.getUTCMonth() + 1;
  const day = safeDate.getUTCDate();
  return y * 10000 + m * 100 + day;
}

/**
 * Resolves 2D circle-vs-grid collision with seam-free wall sliding and world bounds clamping.
 * @param {number[][]} grid
 * @param {number} x
 * @param {number} z
 * @param {number} radius
 * @param {number} [cellSize=CELL_SIZE]
 * @returns {{ x: number, z: number, collided: boolean }}
 */
export function resolveCircleGridCollision(grid, x, z, radius, cellSize = CELL_SIZE) {
  const safeFallbackX = Number.isFinite(x) ? x : 0;
  const safeFallbackZ = Number.isFinite(z) ? z : 0;
  if (!Array.isArray(grid) || grid.length === 0 || !Array.isArray(grid[0]) || grid[0].length === 0) {
    return { x: safeFallbackX, z: safeFallbackZ, collided: false };
  }

  const height = grid.length;
  const width = grid[0].length;
  const cs = Number.isFinite(cellSize) && cellSize > 0 ? cellSize : CELL_SIZE;
  const maxW = width * cs;
  const maxH = height * cs;
  const r = Number.isFinite(radius) ? Math.min(Math.max(0, radius), maxW + maxH + cs) : 0;

  let collided = false;
  let px;
  if (Number.isFinite(x)) {
    px = x;
  } else if (x === Infinity) {
    px = maxW;
    collided = true;
  } else if (x === -Infinity) {
    px = 0;
    collided = true;
  } else {
    px = maxW * 0.5;
    collided = true;
  }

  let pz;
  if (Number.isFinite(z)) {
    pz = z;
  } else if (z === Infinity) {
    pz = maxH;
    collided = true;
  } else if (z === -Infinity) {
    pz = 0;
    collided = true;
  } else {
    pz = maxH * 0.5;
    collided = true;
  }

  const minBoundX = Math.min(r, maxW * 0.5);
  const maxBoundX = Math.max(minBoundX, maxW - r);
  const minBoundZ = Math.min(r, maxH * 0.5);
  const maxBoundZ = Math.max(minBoundZ, maxH - r);

  const clampToBounds = () => {
    let clamped = false;
    if (px < minBoundX) {
      px = minBoundX;
      clamped = true;
    } else if (px > maxBoundX) {
      px = maxBoundX;
      clamped = true;
    }
    if (pz < minBoundZ) {
      pz = minBoundZ;
      clamped = true;
    } else if (pz > maxBoundZ) {
      pz = maxBoundZ;
      clamped = true;
    }
    if (clamped) collided = true;
  };

  // Clamp out-of-bounds positions BEFORE collision passes so perimeter walls push inward.
  clampToBounds();

  const isBlocked = (cx, cz) => {
    if (cx < 0 || cx >= width || cz < 0 || cz >= height) return true;
    const row = grid[cz];
    if (!Array.isArray(row) || cx >= row.length) return true;
    return isSolidForMovement(row[cx]);
  };

  const escapeBlockedViaBfs = (startCx, startCz) => {
    const total = width * height;
    const visited = new Uint8Array(total);
    const parentX = new Int32Array(total);
    const parentZ = new Int32Array(total);
    const queueX = new Int32Array(total);
    const queueZ = new Int32Array(total);
    const queueDist = new Int32Array(total);

    let head = 0;
    let tail = 0;
    const startIdx = startCz * width + startCx;
    visited[startIdx] = 1;
    parentX[startIdx] = startCx;
    parentZ[startIdx] = startCz;
    queueX[tail] = startCx;
    queueZ[tail] = startCz;
    queueDist[tail] = 0;
    tail++;

    const dirs = [
      [-1, 0],
      [1, 0],
      [0, -1],
      [0, 1],
    ];
    const margin = Math.min(cs * 0.5, r + 1e-4);
    let foundDist = -1;
    let bestCandidate = null;
    let bestDistSq = Infinity;

    while (head < tail) {
      const cx = queueX[head];
      const cz = queueZ[head];
      const dist = queueDist[head];
      head++;

      if (foundDist !== -1 && dist > foundDist) break;

      if (!isBlocked(cx, cz)) {
        foundDist = dist;
        const idx = cz * width + cx;
        const pcx = parentX[idx];
        const pcz = parentZ[idx];
        const x0 = cx * cs;
        const x1 = x0 + cs;
        const z0 = cz * cs;
        const z1 = z0 + cs;

        let ex = Math.max(x0 + margin, Math.min(px, x1 - margin));
        let ez = Math.max(z0 + margin, Math.min(pz, z1 - margin));
        if (cx < pcx) ex = x1 - margin;
        else if (cx > pcx) ex = x0 + margin;
        if (cz < pcz) ez = z1 - margin;
        else if (cz > pcz) ez = z0 + margin;

        const ddx = ex - px;
        const ddz = ez - pz;
        const d2 = ddx * ddx + ddz * ddz;
        if (d2 < bestDistSq) {
          bestDistSq = d2;
          bestCandidate = { x: ex, z: ez };
        }
        continue;
      }

      for (let d = 0; d < 4; d++) {
        const nx = cx + dirs[d][0];
        const nz = cz + dirs[d][1];
        if (nx < 0 || nx >= width || nz < 0 || nz >= height) continue;
        const nIdx = nz * width + nx;
        if (visited[nIdx]) continue;
        visited[nIdx] = 1;
        parentX[nIdx] = cx;
        parentZ[nIdx] = cz;
        queueX[tail] = nx;
        queueZ[tail] = nz;
        queueDist[tail] = dist + 1;
        tail++;
      }
    }

    return bestCandidate;
  };

  // Pre-pass escape for deep multi-cell interiors and point-radius (r < 1e-4) inside blocked cells.
  const startCx = Math.max(0, Math.min(width - 1, Math.floor(px / cs)));
  const startCz = Math.max(0, Math.min(height - 1, Math.floor(pz / cs)));
  if (isBlocked(startCx, startCz)) {
    const hasOpenNeighbor =
      !isBlocked(startCx - 1, startCz) ||
      !isBlocked(startCx + 1, startCz) ||
      !isBlocked(startCx, startCz - 1) ||
      !isBlocked(startCx, startCz + 1);
    if (!hasOpenNeighbor || r < 1e-4) {
      const esc = escapeBlockedViaBfs(startCx, startCz);
      if (!esc) {
        return { x: px, z: pz, collided: true };
      }
      px = esc.x;
      pz = esc.z;
      collided = true;
      clampToBounds();
    }
  }

  const tolSq = r > 0 ? Math.min(1e-9, r * r * 1e-6) : 0;
  const tolPen = r > 0 ? Math.min(1e-9, r * 1e-6) : 0;
  const pushEps = r > 0 ? Math.min(1e-6, r * 1e-4) : 0;
  let maxPasses = 3;
  let extraPassUsed = false;

  for (let pass = 0; pass < maxPasses && r > 0; pass++) {
    const minCx = Math.max(0, Math.floor((px - r) / cs) - 1);
    const maxCx = Math.min(width - 1, Math.floor((px + r) / cs) + 1);
    const minCz = Math.max(0, Math.floor((pz - r) / cs) - 1);
    const maxCz = Math.min(height - 1, Math.floor((pz + r) / cs) + 1);

    const overlaps = [];
    for (let cz = minCz; cz <= maxCz; cz++) {
      for (let cx = minCx; cx <= maxCx; cx++) {
        if (!isBlocked(cx, cz)) continue;
        const x0 = cx * cs;
        const x1 = x0 + cs;
        const z0 = cz * cs;
        const z1 = z0 + cs;
        const closestX = Math.max(x0, Math.min(px, x1));
        const closestZ = Math.max(z0, Math.min(pz, z1));
        const dx = px - closestX;
        const dz = pz - closestZ;
        const distSq = dx * dx + dz * dz;
        if (distSq < r * r - tolSq) {
          const isFace = dx === 0 || dz === 0;
          overlaps.push({ cx, cz, x0, x1, z0, z1, isFace, distSq });
        }
      }
    }

    if (overlaps.length === 0) break;

    // Resolve cardinal face contacts before corner contacts, deepest overlap first.
    overlaps.sort((a, b) => {
      if (a.isFace !== b.isFace) return a.isFace ? -1 : 1;
      return a.distSq - b.distSq;
    });

    for (let i = 0; i < overlaps.length; i++) {
      const ov = overlaps[i];
      const closestX = Math.max(ov.x0, Math.min(px, ov.x1));
      const closestZ = Math.max(ov.z0, Math.min(pz, ov.z1));
      let dx = px - closestX;
      let dz = pz - closestZ;
      const distSq = dx * dx + dz * dz;
      if (distSq >= r * r - tolSq) continue;

      if (distSq < 1e-12) {
        const candidates = [
          { axis: 'x', dir: -1, pen: px - ov.x0, open: !isBlocked(ov.cx - 1, ov.cz) },
          { axis: 'x', dir: 1, pen: ov.x1 - px, open: !isBlocked(ov.cx + 1, ov.cz) },
          { axis: 'z', dir: -1, pen: pz - ov.z0, open: !isBlocked(ov.cx, ov.cz - 1) },
          { axis: 'z', dir: 1, pen: ov.z1 - pz, open: !isBlocked(ov.cx, ov.cz + 1) },
        ];
        const openFaces = candidates.filter((c) => c.open);
        if (openFaces.length > 0) {
          openFaces.sort((a, b) => a.pen - b.pen);
          const best = openFaces[0];
          const faceMargin = 1e-6;
          if (best.axis === 'x') {
            px = best.dir < 0 ? ov.x0 - r - faceMargin : ov.x1 + r + faceMargin;
          } else {
            pz = best.dir < 0 ? ov.z0 - r - faceMargin : ov.z1 + r + faceMargin;
          }
          collided = true;
          if (!extraPassUsed && pass === maxPasses - 1) {
            extraPassUsed = true;
            maxPasses++;
          }
          continue;
        }
        const esc = escapeBlockedViaBfs(ov.cx, ov.cz);
        if (!esc) {
          clampToBounds();
          return { x: px, z: pz, collided: true };
        }
        px = esc.x;
        pz = esc.z;
        collided = true;
        if (!extraPassUsed && pass === maxPasses - 1) {
          extraPassUsed = true;
          maxPasses++;
        }
        break;
      }

      // Suppress internal seam pushes along contiguous walls.
      if (dx !== 0 && dz !== 0) {
        const nxBlocked = dx > 0 ? isBlocked(ov.cx + 1, ov.cz) : isBlocked(ov.cx - 1, ov.cz);
        const nzBlocked = dz > 0 ? isBlocked(ov.cx, ov.cz + 1) : isBlocked(ov.cx, ov.cz - 1);
        if (nxBlocked && !nzBlocked) {
          dx = 0;
        } else if (nzBlocked && !nxBlocked) {
          dz = 0;
        }
      }

      const len = Math.hypot(dx, dz);
      if (len < 1e-12) continue;
      const pen = r - len;
      if (pen > tolPen) {
        const push = pen + pushEps;
        px += (dx / len) * push;
        pz += (dz / len) * push;
        collided = true;
      }
    }
  }

  clampToBounds();
  return { x: px, z: pz, collided };
}

/**
 * Performs an exact Amanatides-Woo 2D DDA grid raycast.
 * @param {number[][]} grid
 * @param {number} ox
 * @param {number} oz
 * @param {number} dx
 * @param {number} dz
 * @param {number} maxDist
 * @param {number} [cellSize=CELL_SIZE]
 * @param {boolean} [blockCover=false]
 * @returns {{ hit: boolean, dist: number, x: number, z: number, cellX: number, cellZ: number }}
 */
export function castGridRay(grid, ox, oz, dx, dz, maxDist, cellSize = CELL_SIZE, blockCover = false) {
  const maxD = maxDist === Infinity
    ? Infinity
    : (Number.isFinite(maxDist) ? Math.max(0, maxDist) : 0);

  if (
    !Array.isArray(grid) || grid.length === 0 || !Array.isArray(grid[0]) || grid[0].length === 0 ||
    !Number.isFinite(ox) || !Number.isFinite(oz) || !Number.isFinite(cellSize) || cellSize <= 0
  ) {
    return {
      hit: false,
      dist: Number.isFinite(maxD) ? maxD : 0,
      x: ox,
      z: oz,
      cellX: -1,
      cellZ: -1,
    };
  }

  const height = grid.length;
  const width = grid[0].length;
  const len = (Number.isFinite(dx) && Number.isFinite(dz)) ? Math.hypot(dx, dz) : 0;

  if (len < 1e-12 || maxD === 0) {
    const cx0 = Math.floor(ox / cellSize);
    const cz0 = Math.floor(oz / cellSize);
    const inBounds = cx0 >= 0 && cx0 < width && cz0 >= 0 && cz0 < height;
    const hit0 = inBounds && isSolidForRay(grid[cz0]?.[cx0], blockCover);
    return { hit: hit0, dist: 0, x: ox, z: oz, cellX: cx0, cellZ: cz0 };
  }

  const ndx = dx / len;
  const ndz = dz / len;
  let cx = Math.floor(ox / cellSize);
  let cz = Math.floor(oz / cellSize);

  if (cx >= 0 && cx < width && cz >= 0 && cz < height) {
    if (isSolidForRay(grid[cz]?.[cx], blockCover)) {
      return { hit: true, dist: 0, x: ox, z: oz, cellX: cx, cellZ: cz };
    }
  }

  let tOffset = 0;
  let sx = ox;
  let sz = oz;
  const maxW = width * cellSize;
  const maxH = height * cellSize;

  const makeMiss = (d) => {
    const endX = d === 0 ? ox : ox + ndx * d;
    const endZ = d === 0 ? oz : oz + ndz * d;
    return {
      hit: false,
      dist: d,
      x: endX,
      z: endZ,
      cellX: Math.floor(endX / cellSize),
      cellZ: Math.floor(endZ / cellSize),
    };
  };

  if (cx < 0 || cx >= width || cz < 0 || cz >= height) {
    let tMinX;
    let tMaxSlabX;
    if (Math.abs(ndx) < 1e-12) {
      if (ox < 0 || ox >= maxW) {
        return makeMiss(Number.isFinite(maxD) ? maxD : 0);
      }
      tMinX = -Infinity;
      tMaxSlabX = Infinity;
    } else {
      const tx1 = (0 - ox) / ndx;
      const tx2 = (maxW - ox) / ndx;
      tMinX = Math.min(tx1, tx2);
      tMaxSlabX = Math.max(tx1, tx2);
    }

    let tMinZ;
    let tMaxSlabZ;
    if (Math.abs(ndz) < 1e-12) {
      if (oz < 0 || oz >= maxH) {
        return makeMiss(Number.isFinite(maxD) ? maxD : 0);
      }
      tMinZ = -Infinity;
      tMaxSlabZ = Infinity;
    } else {
      const tz1 = (0 - oz) / ndz;
      const tz2 = (maxH - oz) / ndz;
      tMinZ = Math.min(tz1, tz2);
      tMaxSlabZ = Math.max(tz1, tz2);
    }

    const tEnter = Math.max(0, tMinX, tMinZ);
    const tExit = Math.min(maxD, tMaxSlabX, tMaxSlabZ);

    if (tEnter >= tExit - 1e-12) {
      return makeMiss(Number.isFinite(maxD) ? maxD : 0);
    }

    const stepIn = Math.min(1e-7, (tExit - tEnter) * 0.5);
    tOffset = Math.min(maxD, tEnter + stepIn);
    sx = ox + ndx * tOffset;
    sz = oz + ndz * tOffset;

    // Compensate only for 1-ULP rounding when entering strictly inward from an exact outer boundary.
    const epsW = Math.max(1e-12, maxW * 1e-15);
    const epsH = Math.max(1e-12, maxH * 1e-15);
    if (sx < 0 && sx >= -epsW && ndx > 0) sx = 0;
    else if (sx >= maxW && sx <= maxW + epsW && ndx < 0) sx = maxW - epsW;
    if (sz < 0 && sz >= -epsH && ndz > 0) sz = 0;
    else if (sz >= maxH && sz <= maxH + epsH && ndz < 0) sz = maxH - epsH;

    if (sx < 0 || sx >= maxW || sz < 0 || sz >= maxH) {
      return makeMiss(Number.isFinite(maxD) ? maxD : tExit);
    }

    cx = Math.min(width - 1, Math.floor(sx / cellSize));
    cz = Math.min(height - 1, Math.floor(sz / cellSize));

    if (isSolidForRay(grid[cz]?.[cx], blockCover)) {
      return {
        hit: true,
        dist: tEnter,
        x: ox + ndx * tEnter,
        z: oz + ndz * tEnter,
        cellX: cx,
        cellZ: cz,
      };
    }
  }

  const remDist = maxD - tOffset;
  const stepX = Math.abs(ndx) < 1e-12 ? 0 : (ndx > 0 ? 1 : -1);
  const stepZ = Math.abs(ndz) < 1e-12 ? 0 : (ndz > 0 ? 1 : -1);
  const tDeltaX = stepX === 0 ? Infinity : cellSize / Math.abs(ndx);
  const tDeltaZ = stepZ === 0 ? Infinity : cellSize / Math.abs(ndz);
  let tMaxX = stepX === 0
    ? Infinity
    : (stepX > 0 ? ((cx + 1) * cellSize - sx) : (sx - cx * cellSize)) / Math.abs(ndx);
  let tMaxZ = stepZ === 0
    ? Infinity
    : (stepZ > 0 ? ((cz + 1) * cellSize - sz) : (sz - cz * cellSize)) / Math.abs(ndz);

  let exitT = 0;
  const maxSteps = width + height + 8;
  for (let i = 0; i < maxSteps; i++) {
    let t;
    const tMin = Math.min(tMaxX, tMaxZ);
    const tieEps = Math.min(1e-9, Math.max(1e-12, tMin * 1e-11));
    if (stepX !== 0 && stepZ !== 0 && Math.abs(tMaxX - tMaxZ) < tieEps) {
      t = tMin;
      if (t > remDist + 1e-9) break;
      const nx = cx + stepX;
      const nz = cz + stepZ;
      const solidX = nx >= 0 && nx < width && isSolidForRay(grid[cz]?.[nx], blockCover);
      const solidZ = nz >= 0 && nz < height && isSolidForRay(grid[nz]?.[cx], blockCover);
      if (solidX && solidZ && (tOffset > 0 || t > 1e-12)) {
        const totalDist = Math.min(maxD, tOffset + t);
        return {
          hit: true,
          dist: totalDist,
          x: ox + ndx * totalDist,
          z: oz + ndz * totalDist,
          cellX: nx,
          cellZ: cz,
        };
      }
      cx = nx;
      cz = nz;
      tMaxX += tDeltaX;
      tMaxZ += tDeltaZ;
    } else if (tMaxX < tMaxZ) {
      t = tMaxX;
      if (t > remDist + 1e-9) break;
      cx += stepX;
      tMaxX += tDeltaX;
    } else {
      t = tMaxZ;
      if (t > remDist + 1e-9) break;
      cz += stepZ;
      tMaxZ += tDeltaZ;
    }

    if (cx < 0 || cx >= width || cz < 0 || cz >= height) {
      exitT = t;
      break;
    }

    if (isSolidForRay(grid[cz]?.[cx], blockCover)) {
      const totalDist = Math.min(maxD, tOffset + t);
      return {
        hit: true,
        dist: totalDist,
        x: ox + ndx * totalDist,
        z: oz + ndz * totalDist,
        cellX: cx,
        cellZ: cz,
      };
    }
  }

  return makeMiss(Number.isFinite(maxD) ? maxD : (tOffset + exitT));
}

/**
 * Checks unobstructed 2D line of sight between (x1, z1) and (x2, z2).
 * @param {number[][]} grid
 * @param {number} x1
 * @param {number} z1
 * @param {number} x2
 * @param {number} z2
 * @param {number} [cellSize=CELL_SIZE]
 * @param {boolean} [blockCover=false]
 * @returns {boolean}
 */
export function hasLineOfSight(grid, x1, z1, x2, z2, cellSize = CELL_SIZE, blockCover = false) {
  if (
    !Array.isArray(grid) || grid.length === 0 || !Array.isArray(grid[0]) || grid[0].length === 0 ||
    !Number.isFinite(x1) || !Number.isFinite(z1) || !Number.isFinite(x2) || !Number.isFinite(z2) ||
    !Number.isFinite(cellSize) || cellSize <= 0
  ) {
    return false;
  }

  const height = grid.length;
  const width = grid[0].length;
  const cx1 = Math.floor(x1 / cellSize);
  const cz1 = Math.floor(z1 / cellSize);
  if (cx1 >= 0 && cx1 < width && cz1 >= 0 && cz1 < height && isSolidForRay(grid[cz1]?.[cx1], blockCover)) {
    return false;
  }

  const cx2 = Math.floor(x2 / cellSize);
  const cz2 = Math.floor(z2 / cellSize);
  if (cx2 >= 0 && cx2 < width && cz2 >= 0 && cz2 < height && isSolidForRay(grid[cz2]?.[cx2], blockCover)) {
    return false;
  }

  const dx = x2 - x1;
  const dz = z2 - z1;
  const dist = Math.hypot(dx, dz);
  if (dist < 1e-9) {
    return true;
  }

  const ray = castGridRay(grid, x1, z1, dx, dz, dist, cellSize, blockCover);
  return !(ray.hit && ray.dist < dist - 1e-8);
}

/**
 * Generates a deterministic procedural DOOMBLOX sector with guaranteed BFS reachability.
 * @param {number} sectorNum
 * @param {number|string} [seed=1]
 * @returns {object}
 */
export function generateSector(sectorNum, seed = 1) {
  let parsedSec;
  try {
    parsedSec = Number(sectorNum);
  } catch {
    parsedSec = NaN;
  }
  const sec = Number.isFinite(parsedSec) ? Math.max(1, Math.floor(parsedSec)) : 1;
  const rawSeed = seed === undefined ? 1 : seed;
  const baseSeed = normalizeSeed(rawSeed);
  const rng = mulberry32(mixSeed(baseSeed, sec));
  const randInt = (min, max) => min + Math.floor(rng() * (max - min + 1));
  const cellSize = CELL_SIZE;

  const biomeIds = Array.isArray(BIOME_ORDER) && BIOME_ORDER.length > 0
    ? BIOME_ORDER
    : (Array.isArray(BIOME_DEFS) ? BIOME_DEFS.map((b) => b.id) : Object.keys(BIOME_DEFS));
  const biomeId = biomeIds[(sec - 1) % biomeIds.length];

  const allMutators = Array.isArray(MUTATOR_LIST) && MUTATOR_LIST.length > 0
    ? MUTATOR_LIST
    : (Array.isArray(MUTATOR_DEFS) ? MUTATOR_DEFS : Object.values(MUTATOR_DEFS));
  const eligibleMutators = allMutators.filter((m) => (m.minSector || 2) <= sec);
  const mutatorId = sec === 1 || eligibleMutators.length === 0
    ? null
    : eligibleMutators[Math.floor(rng() * eligibleMutators.length)].id;

  const isBoss = sec % 3 === 0;
  const size = isBoss
    ? Math.min(31, 27 + Math.floor(sec / 3 - 1) * 2)
    : Math.min(33, 25 + Math.floor((sec - 1) / 2) * 2);
  const width = size;
  const height = size;

  const grid = Array.from({ length: height }, () => Array(width).fill(GRID_CELL.WALL));
  const elevation = Array.from({ length: height }, () => Array(width).fill(WALL_HEIGHT));

  const setCell = (cx, cz, val, elev) => {
    if (cx <= 0 || cx >= width - 1 || cz <= 0 || cz >= height - 1) return;
    grid[cz][cx] = val;
    elevation[cz][cx] = elev;
  };

  const carveFloor = (cx, cz) => {
    if (cx <= 0 || cx >= width - 1 || cz <= 0 || cz >= height - 1) return;
    if (grid[cz][cx] === GRID_CELL.WALL) {
      grid[cz][cx] = GRID_CELL.FLOOR;
      elevation[cz][cx] = 0;
    }
  };

  const rooms = [];

  const carveRoom = (r) => {
    for (let z = r.z; z < r.z + r.h; z++) {
      for (let x = r.x; x < r.x + r.w; x++) {
        setCell(x, z, GRID_CELL.FLOOR, 0);
      }
    }
  };

  const overlapsRoom = (x, z, w, h, pad) => {
    for (let i = 0; i < rooms.length; i++) {
      const r = rooms[i];
      if (!(x + w + pad <= r.x || r.x + r.w + pad <= x || z + h + pad <= r.z || r.z + r.h + pad <= z)) {
        return true;
      }
    }
    return false;
  };

  const carveCorridor = (ax, az, bx, bz, corrWidth, horizFirst) => {
    const paint = (px, pz) => {
      carveFloor(px, pz);
      if (corrWidth > 1) {
        if (px + 1 < width - 1) carveFloor(px + 1, pz);
        if (pz + 1 < height - 1) carveFloor(px, pz + 1);
      }
    };
    let cx = ax;
    let cz = az;
    paint(cx, cz);
    if (horizFirst) {
      while (cx !== bx) {
        cx += cx < bx ? 1 : -1;
        paint(cx, cz);
      }
      while (cz !== bz) {
        cz += cz < bz ? 1 : -1;
        paint(cx, cz);
      }
    } else {
      while (cz !== bz) {
        cz += cz < bz ? 1 : -1;
        paint(cx, cz);
      }
      while (cx !== bx) {
        cx += cx < bx ? 1 : -1;
        paint(cx, cz);
      }
    }
  };

  if (!isBoss) {
    const targetRooms = Math.min(6, 4 + Math.floor(sec / 3));
    for (let attempt = 0; attempt < 140 && rooms.length < targetRooms; attempt++) {
      const w = randInt(2, 4);
      const h = randInt(2, 4);
      const x = randInt(2, width - w - 2);
      const z = randInt(2, height - h - 2);
      if (!overlapsRoom(x, z, w, h, 2)) {
        rooms.push({
          id: rooms.length,
          x,
          z,
          w,
          h,
          cx: Math.floor(x + w / 2),
          cz: Math.floor(z + h / 2),
          type: rooms.length === 0 ? 'spawn' : 'combat',
        });
      }
    }

    if (rooms.length < 3) {
      const fallbackSlots = [
        { x: 2, z: 2, w: 3, h: 3 },
        { x: width - 5, z: 2, w: 3, h: 3 },
        { x: Math.floor(width / 2) - 1, z: height - 5, w: 3, h: 3 },
        { x: 2, z: height - 5, w: 3, h: 3 },
        { x: width - 5, z: height - 5, w: 3, h: 3 },
      ];
      for (const pad of [2, 1]) {
        for (const s of fallbackSlots) {
          if (rooms.length >= 3) break;
          if (!overlapsRoom(s.x, s.z, s.w, s.h, pad)) {
            rooms.push({
              id: rooms.length,
              x: s.x,
              z: s.z,
              w: s.w,
              h: s.h,
              cx: Math.floor(s.x + s.w / 2),
              cz: Math.floor(s.z + s.h / 2),
              type: rooms.length === 0 ? 'spawn' : 'combat',
            });
          }
        }
      }
    }

    for (let i = 0; i < rooms.length; i++) {
      carveRoom(rooms[i]);
    }

    // Build Prim's MST over room centers
    const connected = new Set([0]);
    const edges = [];
    const edgeSet = new Set();
    const edgeKey = (a, b) => (a < b ? `${a}-${b}` : `${b}-${a}`);

    while (connected.size < rooms.length) {
      let bestA = -1;
      let bestB = -1;
      let bestDist = Infinity;
      for (const a of connected) {
        for (let b = 0; b < rooms.length; b++) {
          if (connected.has(b)) continue;
          const d = Math.abs(rooms[a].cx - rooms[b].cx) + Math.abs(rooms[a].cz - rooms[b].cz);
          if (d < bestDist) {
            bestDist = d;
            bestA = a;
            bestB = b;
          }
        }
      }
      if (bestA === -1 || bestB === -1) break;
      connected.add(bestB);
      edges.push([bestA, bestB, true]);
      edgeSet.add(edgeKey(bestA, bestB));
    }

    // Add 1-3 loop corridors for Doom arena flanking
    const extraPairs = [];
    for (let a = 0; a < rooms.length; a++) {
      for (let b = a + 1; b < rooms.length; b++) {
        if (!edgeSet.has(edgeKey(a, b))) {
          const d = Math.abs(rooms[a].cx - rooms[b].cx) + Math.abs(rooms[a].cz - rooms[b].cz);
          extraPairs.push({ a, b, score: d + rng() * 6 });
        }
      }
    }
    extraPairs.sort((p, q) => p.score - q.score);
    const loopCount = Math.min(3, Math.max(1, Math.floor(rooms.length / 2)), extraPairs.length);
    for (let i = 0; i < loopCount; i++) {
      edges.push([extraPairs[i].a, extraPairs[i].b, false]);
    }

    for (let i = 0; i < edges.length; i++) {
      const [aIdx, bIdx, isMst] = edges[i];
      const ra = rooms[aIdx];
      const rb = rooms[bIdx];
      const w = isMst ? 2 : (rng() < 0.5 ? 2 : 1);
      carveCorridor(ra.cx, ra.cz, rb.cx, rb.cz, w, rng() < 0.5);
    }

    // Tactical interior features: elevated decks + ramps (3) and low cover (2)
    let deckRooms = 0;
    for (let i = 0; i < rooms.length; i++) {
      const r = rooms[i];
      if (r.w < 3 || r.h < 3) continue;

      if (r.type !== 'spawn' && deckRooms < 2 && rng() < 0.7) {
        const dx = r.x + r.w - 2;
        const dz = r.z + r.h - 2;
        const rx = dx - 1;
        const rz = dz;
        if (rx > r.x && rx < r.x + r.w - 1) {
          setCell(rx, rz, GRID_CELL.RAMP, RAMP_ELEVATION);
          setCell(dx, dz, GRID_CELL.RAMP, DECK_ELEVATION);
          deckRooms++;
        }
      }

      // Only place low cover where all 8 neighbors are walkable so corridors never pinch
      const canPlaceCover = (px, pz) => {
        if (r.type === 'spawn' && Math.abs(px - r.cx) <= 1 && Math.abs(pz - r.cz) <= 1) return false;
        if (grid[pz][px] !== GRID_CELL.FLOOR) return false;
        for (let oz = -1; oz <= 1; oz++) {
          for (let ox = -1; ox <= 1; ox++) {
            if (ox === 0 && oz === 0) continue;
            if (!isWalkableCell(grid[pz + oz][px + ox])) return false;
          }
        }
        return true;
      };

      const maxCover = r.w >= 4 && r.h >= 4 ? 2 : 1;
      let placedCover = 0;
      for (let pz = r.z + 1; pz <= r.z + r.h - 2 && placedCover < maxCover; pz++) {
        for (let px = r.x + 1; px <= r.x + r.w - 2 && placedCover < maxCover; px++) {
          if (canPlaceCover(px, pz) && rng() < 0.75) {
            setCell(px, pz, GRID_CELL.PILLAR, PILLAR_HEIGHT);
            placedCover++;
          }
        }
      }
    }
  } else {
    // Boss Arena Layout (every 3rd sector)
    const midX = Math.floor(width / 2);
    const vx = midX - 1;
    const vz = height - 5;
    rooms.push({
      id: 0,
      x: vx,
      z: vz,
      w: 3,
      h: 3,
      cx: midX,
      cz: vz + 1,
      type: 'spawn',
    });

    const ax = 3;
    const az = 3;
    const aw = width - 6;
    const ah = height - 10;
    rooms.push({
      id: 1,
      x: ax,
      z: az,
      w: aw,
      h: ah,
      cx: midX,
      cz: az + Math.floor(ah / 2),
      type: 'boss',
    });

    const midHallZ = az + Math.floor(ah / 2);
    rooms.push({
      id: 2,
      x: 1,
      z: midHallZ - 1,
      w: 2,
      h: 3,
      cx: 1,
      cz: midHallZ,
      type: 'key',
    });
    rooms.push({
      id: 3,
      x: width - 3,
      z: midHallZ - 1,
      w: 2,
      h: 3,
      cx: width - 2,
      cz: midHallZ,
      type: 'key',
    });

    for (let i = 0; i < rooms.length; i++) {
      carveRoom(rooms[i]);
    }

    // 3-cell wide gateway connecting Entry Vestibule to Boss Hall
    for (let gz = az + ah - 1; gz <= vz; gz++) {
      for (let gx = midX - 1; gx <= midX + 1; gx++) {
        setCell(gx, gz, GRID_CELL.FLOOR, 0);
      }
    }

    // West & East elevated overlook galleries with ramps and level alcove openings
    const westX = ax + 1;
    const eastX = ax + aw - 2;
    for (let gz = az + 3; gz <= az + ah - 4; gz++) {
      if (Math.abs(gz - midHallZ) <= 1) continue;
      setCell(westX, gz, GRID_CELL.RAMP, DECK_ELEVATION);
      setCell(eastX, gz, GRID_CELL.RAMP, DECK_ELEVATION);
    }
    const rampZs = [az + 2, az + ah - 3, midHallZ - 2, midHallZ + 2];
    for (let i = 0; i < rampZs.length; i++) {
      const rz = rampZs[i];
      if (rz > az && rz < az + ah - 1) {
        setCell(westX, rz, GRID_CELL.RAMP, RAMP_ELEVATION);
        setCell(eastX, rz, GRID_CELL.RAMP, RAMP_ELEVATION);
      }
    }

    // 4 symmetrical pillar cover positions in Boss Hall
    const pillars = [
      [ax + 4, az + 4],
      [ax + aw - 5, az + 4],
      [ax + 4, az + ah - 5],
      [ax + aw - 5, az + ah - 5],
    ];
    for (let i = 0; i < pillars.length; i++) {
      setCell(pillars[i][0], pillars[i][1], GRID_CELL.PILLAR, PILLAR_HEIGHT);
    }
  }

  // Spawn setup & orientation
  const spawnCell = { cx: rooms[0].cx, cz: rooms[0].cz };
  setCell(spawnCell.cx, spawnCell.cz, GRID_CELL.FLOOR, 0);
  const spawnX = (spawnCell.cx + 0.5) * cellSize;
  const spawnZ = (spawnCell.cz + 0.5) * cellSize;

  // Post-feature 4-neighbor BFS validation, room repair, and pocket sealing
  const runBfs = () => {
    const dist = Array.from({ length: height }, () => Array(width).fill(-1));
    const list = [];
    const queue = [[spawnCell.cx, spawnCell.cz]];
    let head = 0;
    dist[spawnCell.cz][spawnCell.cx] = 0;

    while (head < queue.length) {
      const [cx, cz] = queue[head++];
      const d = dist[cz][cx];
      list.push({ cx, cz, val: grid[cz][cx], dist: d });

      const dirs = [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ];
      for (let i = 0; i < 4; i++) {
        const nx = cx + dirs[i][0];
        const nz = cz + dirs[i][1];
        if (nx <= 0 || nx >= width - 1 || nz <= 0 || nz >= height - 1) continue;
        if (dist[nz][nx] !== -1) continue;
        if (!isWalkableCell(grid[nz][nx])) continue;
        dist[nz][nx] = d + 1;
        queue.push([nx, nz]);
      }
    }
    return { dist, list };
  };

  let bfs = runBfs();

  for (let i = 0; i < rooms.length; i++) {
    const r = rooms[i];
    let hasReachable = false;
    for (let z = r.z; z < r.z + r.h && !hasReachable; z++) {
      for (let x = r.x; x < r.x + r.w; x++) {
        if (bfs.dist[z][x] >= 0) {
          hasReachable = true;
          break;
        }
      }
    }
    if (!hasReachable && bfs.list.length > 0) {
      let bestTarget = bfs.list[0];
      let bestMan = Infinity;
      for (let j = 0; j < bfs.list.length; j++) {
        const c = bfs.list[j];
        const man = Math.abs(c.cx - r.cx) + Math.abs(c.cz - r.cz);
        if (man < bestMan) {
          bestMan = man;
          bestTarget = c;
        }
      }
      carveCorridor(r.cx, r.cz, bestTarget.cx, bestTarget.cz, 2, true);
      setCell(r.cx, r.cz, GRID_CELL.FLOOR, 0);
      bfs = runBfs();
    }
  }

  // Seal any stray isolated walkable pockets and guarantee perimeter walls
  for (let z = 0; z < height; z++) {
    for (let x = 0; x < width; x++) {
      if (x === 0 || x === width - 1 || z === 0 || z === height - 1) {
        grid[z][x] = GRID_CELL.WALL;
        elevation[z][x] = WALL_HEIGHT;
      } else if (isWalkableCell(grid[z][x]) && bfs.dist[z][x] === -1) {
        grid[z][x] = GRID_CELL.WALL;
        elevation[z][x] = WALL_HEIGHT;
      }
    }
  }

  bfs = runBfs();
  const reachableCells = bfs.list;
  const bfsDist = bfs.dist;

  // Compute spawn.yaw pointing toward room 1 or longest clear sightline
  let bestDx = 0;
  let bestDz = -1;
  if (rooms.length > 1) {
    const tdx = (rooms[1].cx + 0.5) * cellSize - spawnX;
    const tdz = (rooms[1].cz + 0.5) * cellSize - spawnZ;
    const ray = castGridRay(grid, spawnX, spawnZ, tdx, tdz, cellSize * 6, cellSize);
    if (!ray.hit || ray.dist >= cellSize * 1.5) {
      bestDx = tdx;
      bestDz = tdz;
    } else {
      let bestSight = -1;
      for (let k = 0; k < 8; k++) {
        const ang = (k * Math.PI) / 4;
        const dx = Math.cos(ang);
        const dz = Math.sin(ang);
        const sightRay = castGridRay(grid, spawnX, spawnZ, dx, dz, cellSize * 8, cellSize);
        if (sightRay.dist > bestSight) {
          bestSight = sightRay.dist;
          bestDx = dx;
          bestDz = dz;
        }
      }
    }
  }
  const spawnYaw = Math.atan2(-bestDx, -bestDz);

  // Helper lookup for room ownership
  const getRoomId = (cx, cz) => {
    for (let i = 0; i < rooms.length; i++) {
      const r = rooms[i];
      if (cx >= r.x && cx < r.x + r.w && cz >= r.z && cz < r.z + r.h) return r.id;
    }
    return -1;
  };

  const countWalkableNeighbors = (cx, cz) => {
    let n = 0;
    if (isWalkableCell(grid[cz][cx + 1])) n++;
    if (isWalkableCell(grid[cz][cx - 1])) n++;
    if (isWalkableCell(grid[cz + 1][cx])) n++;
    if (isWalkableCell(grid[cz - 1][cx])) n++;
    return n;
  };

  const occupied = new Set([`${spawnCell.cx},${spawnCell.cz}`]);
  const cellKey = (cx, cz) => `${cx},${cz}`;
  const toWorld = (cx, cz) => ({
    x: (cx + 0.5) * cellSize,
    z: (cz + 0.5) * cellSize,
  });

  // 1. Portal placement
  let portalCell = null;
  if (isBoss) {
    const bossRoom = rooms[1];
    const px = Math.floor(width / 2);
    const pz = bossRoom.z + 2;
    if (bfsDist[pz][px] >= 0 && grid[pz][px] === GRID_CELL.FLOOR) {
      portalCell = { cx: px, cz: pz };
    }
  }
  if (!portalCell) {
    let bestScore = -1;
    for (let i = 0; i < reachableCells.length; i++) {
      const c = reachableCells[i];
      if (c.val !== GRID_CELL.FLOOR || occupied.has(cellKey(c.cx, c.cz))) continue;
      const roomBonus = getRoomId(c.cx, c.cz) > 0 ? 1000 : 0;
      const neighborBonus = countWalkableNeighbors(c.cx, c.cz) * 10;
      const score = roomBonus + c.dist * 4 + neighborBonus;
      if (score > bestScore) {
        bestScore = score;
        portalCell = { cx: c.cx, cz: c.cz };
      }
    }
  }
  if (!portalCell) portalCell = { cx: spawnCell.cx, cz: spawnCell.cz };
  occupied.add(cellKey(portalCell.cx, portalCell.cz));
  const portal = toWorld(portalCell.cx, portalCell.cz);

  // Reserve boss spawn cell before placing keys, jump pads, barrels, and pickups
  let bossReservedKey = null;
  if (isBoss && rooms[1]) {
    const bcKey = cellKey(rooms[1].cx, rooms[1].cz);
    if (bfsDist[rooms[1].cz][rooms[1].cx] >= 0 && !occupied.has(bcKey)) {
      occupied.add(bcKey);
      bossReservedKey = bcKey;
    }
  }

  // 2. Keys placement: Sector 1 = 1 key (key_blue), Sector 2+ = 2 keys (key_blue, key_gold)
  const keyIds = sec === 1 ? ['key_blue'] : ['key_blue', 'key_gold'];
  const keys = [];
  const anchors = [
    { x: spawnX, z: spawnZ, roomId: 0 },
    { x: portal.x, z: portal.z, roomId: getRoomId(portalCell.cx, portalCell.cz) },
  ];

  for (let k = 0; k < keyIds.length; k++) {
    const id = keyIds[k];
    const color = PICKUP_DEFS[id].color;
    let bestCell = null;
    let bestMinDist = -1;

    for (const minBfs of [4, 2, 1]) {
      for (let i = 0; i < reachableCells.length; i++) {
        const c = reachableCells[i];
        if (occupied.has(cellKey(c.cx, c.cz))) continue;
        if (c.dist < minBfs) continue;
        const pos = toWorld(c.cx, c.cz);
        let minD = Infinity;
        for (let a = 0; a < anchors.length; a++) {
          const d = Math.hypot(pos.x - anchors[a].x, pos.z - anchors[a].z);
          if (d < minD) minD = d;
        }
        const rId = getRoomId(c.cx, c.cz);
        const roomUsed = anchors.some((a) => a.roomId !== -1 && a.roomId === rId);
        const score = minD + (rId > 0 && !roomUsed ? 24 : 0);
        if (score > bestMinDist) {
          bestMinDist = score;
          bestCell = c;
        }
      }
      if (bestCell) break;
    }

    if (bestCell) {
      occupied.add(cellKey(bestCell.cx, bestCell.cz));
      const wPos = toWorld(bestCell.cx, bestCell.cz);
      keys.push({ id, color, x: wPos.x, z: wPos.z });
      anchors.push({ x: wPos.x, z: wPos.z, roomId: getRoomId(bestCell.cx, bestCell.cz) });
    }
  }

  // 3. Jump Pads placement
  const jumpPads = [];
  if (isBoss) {
    const bossRoom = rooms[1];
    const padCoords = [
      { cx: bossRoom.x + 2, cz: bossRoom.z + 2, vx: 9.5, vy: 19.0, vz: 9.5 },
      { cx: bossRoom.x + bossRoom.w - 3, cz: bossRoom.z + 2, vx: -9.5, vy: 19.0, vz: 9.5 },
      { cx: bossRoom.x + 2, cz: bossRoom.z + bossRoom.h - 3, vx: 9.5, vy: 19.0, vz: -9.5 },
      { cx: bossRoom.x + bossRoom.w - 3, cz: bossRoom.z + bossRoom.h - 3, vx: -9.5, vy: 19.0, vz: -9.5 },
    ];
    for (let i = 0; i < padCoords.length; i++) {
      const p = padCoords[i];
      if (
        p.cx > 0 && p.cx < width - 1 &&
        p.cz > 0 && p.cz < height - 1 &&
        bfsDist[p.cz][p.cx] >= 0 &&
        grid[p.cz][p.cx] === GRID_CELL.FLOOR &&
        !occupied.has(cellKey(p.cx, p.cz))
      ) {
        occupied.add(cellKey(p.cx, p.cz));
        const wPos = toWorld(p.cx, p.cz);
        jumpPads.push({ x: wPos.x, z: wPos.z, vx: p.vx, vy: p.vy, vz: p.vz });
      }
    }
  } else {
    const padTarget = Math.min(4, 2 + Math.floor(sec / 2));
    const rampCells = reachableCells.filter((c) => c.val === GRID_CELL.RAMP);
    const padCandidates = reachableCells.filter((c) => {
      if (c.val !== GRID_CELL.FLOOR || occupied.has(cellKey(c.cx, c.cz))) return false;
      if (c.dist < 2) return false;
      if (Math.abs(c.cx - portalCell.cx) + Math.abs(c.cz - portalCell.cz) <= 1) return false;
      return countWalkableNeighbors(c.cx, c.cz) >= 3;
    });

    for (let i = 0; i < padCandidates.length && jumpPads.length < padTarget; i++) {
      const idx = Math.floor(((i + 0.5) / padTarget) * padCandidates.length);
      const c = padCandidates[Math.min(padCandidates.length - 1, idx)];
      if (occupied.has(cellKey(c.cx, c.cz))) continue;
      occupied.add(cellKey(c.cx, c.cz));
      const wPos = toWorld(c.cx, c.cz);

      let aimX = rooms[1] ? (rooms[1].cx + 0.5) * cellSize : spawnX;
      let aimZ = rooms[1] ? (rooms[1].cz + 0.5) * cellSize : spawnZ;
      if (rampCells.length > 0) {
        let nearest = rampCells[0];
        let nearD = Infinity;
        for (let r = 0; r < rampCells.length; r++) {
          const rw = toWorld(rampCells[r].cx, rampCells[r].cz);
          const d = Math.hypot(rw.x - wPos.x, rw.z - wPos.z);
          if (d < nearD) {
            nearD = d;
            nearest = rampCells[r];
          }
        }
        const nw = toWorld(nearest.cx, nearest.cz);
        aimX = nw.x;
        aimZ = nw.z;
      } else {
        const rid = getRoomId(c.cx, c.cz);
        const rm = rid >= 0 ? rooms[rid] : rooms[0];
        aimX = (rm.cx + 0.5) * cellSize;
        aimZ = (rm.cz + 0.5) * cellSize;
      }
      const adx = aimX - wPos.x;
      const adz = aimZ - wPos.z;
      const alen = Math.hypot(adx, adz);
      const hasTarget = alen > 1e-6;
      const tdx = hasTarget ? adx / alen : 0;
      const tdz = hasTarget ? adz / alen : -1;

      const candidates = [];
      if (hasTarget) candidates.push([tdx, tdz]);
      for (let k = 0; k < 16; k++) {
        const ang = (k * Math.PI) / 8;
        candidates.push([Math.cos(ang), Math.sin(ang)]);
      }

      let bestScore = -Infinity;
      let bestDx = tdx;
      let bestDz = tdz;
      const maxProbe = cellSize * 4;

      for (let k = 0; k < candidates.length; k++) {
        const [dx, dz] = candidates[k];
        const centerRay = castGridRay(grid, wPos.x, wPos.z, dx, dz, maxProbe, cellSize, false);
        const coverRay = castGridRay(grid, wPos.x, wPos.z, dx, dz, cellSize * 2.5, cellSize, true);
        const px = -dz * PLAYER_RADIUS;
        const pz = dx * PLAYER_RADIUS;
        const leftRay = castGridRay(grid, wPos.x + px, wPos.z + pz, dx, dz, maxProbe, cellSize, false);
        const rightRay = castGridRay(grid, wPos.x - px, wPos.z - pz, dx, dz, maxProbe, cellSize, false);
        const wallDist = centerRay.dist;
        const latMinDist = Math.min(wallDist, leftRay.dist, rightRay.dist);

        const stepX = Math.abs(dx) >= 0.38 ? Math.sign(dx) : 0;
        const stepZ = Math.abs(dz) >= 0.38 ? Math.sign(dz) : 0;
        const ncx = c.cx + stepX;
        const ncz = c.cz + stepZ;
        let neighborOpen =
          ncx > 0 && ncx < width - 1 && ncz > 0 && ncz < height - 1 && isWalkableCell(grid[ncz][ncx]);
        if (neighborOpen && stepX !== 0 && stepZ !== 0) {
          neighborOpen =
            isWalkableCell(grid[c.cz][c.cx + stepX]) && isWalkableCell(grid[c.cz + stepZ][c.cx]);
        }

        const align = hasTarget ? (dx * tdx + dz * tdz) : 0;
        let score = 0;
        if (wallDist >= cellSize * 1.1) score += 1000;
        else if (wallDist >= cellSize * 0.85) score += 500;
        if (latMinDist >= cellSize * 0.9) score += 400;
        if (neighborOpen) score += 300;
        if (coverRay.dist >= cellSize * 1.0) score += 40;
        score += Math.min(wallDist, cellSize * 2.5) * 1.5;
        score += Math.min(latMinDist, cellSize * 2.0) * 1.0;
        score += align * 120;

        if (score > bestScore) {
          bestScore = score;
          bestDx = dx;
          bestDz = dz;
        }
      }

      jumpPads.push({
        x: wPos.x,
        z: wPos.z,
        vx: Number((bestDx * 9.5).toFixed(3)),
        vy: 18.0,
        vz: Number((bestDz * 9.5).toFixed(3)),
      });
    }
  }

  // 4. Barrels placement
  const baseBarrelCount = 4 + Math.min(6, sec);
  const barrelTarget = mutatorId === 'barrel_chaos' ? baseBarrelCount * 2 : baseBarrelCount;
  const barrelCandidates = reachableCells.filter((c) => {
    if (c.val !== GRID_CELL.FLOOR || occupied.has(cellKey(c.cx, c.cz))) return false;
    const wPos = toWorld(c.cx, c.cz);
    if (Math.hypot(wPos.x - spawnX, wPos.z - spawnZ) < 12.0) return false;
    return countWalkableNeighbors(c.cx, c.cz) >= 3;
  });

  const barrels = [];
  const barrelPool = barrelCandidates.slice();
  for (let i = barrelPool.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = barrelPool[i];
    barrelPool[i] = barrelPool[j];
    barrelPool[j] = tmp;
  }

  for (let i = 0; i < barrelPool.length && barrels.length < barrelTarget; i++) {
    const c = barrelPool[i];
    const wPos = toWorld(c.cx, c.cz);
    const jx = wPos.x + (rng() - 0.5) * 1.4;
    const jz = wPos.z + (rng() - 0.5) * 1.4;
    const resolved = resolveCircleGridCollision(grid, jx, jz, 0.75, cellSize);
    const fcx = Math.floor(resolved.x / cellSize);
    const fcz = Math.floor(resolved.z / cellSize);
    if (fcx >= 0 && fcx < width && fcz >= 0 && fcz < height && bfsDist[fcz][fcx] >= 0) {
      occupied.add(cellKey(c.cx, c.cz));
      barrels.push({ x: resolved.x, z: resolved.z });
    }
  }

  // 5. Pickups placement
  const pickupTypes = [
    'stimpack',
    'stimpack',
    'medkit',
    'armor_shard',
    'armor_shard',
    'shells',
    'shells',
    'energy',
    'energy',
    'rockets',
  ];
  if (sec >= 2 || isBoss) {
    pickupTypes.push('armor_vest', 'stimpack', 'rockets');
  }
  if (mutatorId === 'swarm_protocol') {
    pickupTypes.push('shells', 'energy', 'energy', 'rockets');
  }
  const orbs = ['orb_overdrive', 'orb_turbo', 'orb_aegis'];
  const orbCount = isBoss ? 2 : 1;
  for (let i = 0; i < orbCount; i++) {
    pickupTypes.push(orbs[Math.floor(rng() * orbs.length)]);
  }

  const pickupPool = reachableCells.filter((c) => !occupied.has(cellKey(c.cx, c.cz)) && c.dist >= 2);
  for (let i = pickupPool.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = pickupPool[i];
    pickupPool[i] = pickupPool[j];
    pickupPool[j] = tmp;
  }

  const pickups = [];
  for (let i = 0; i < pickupTypes.length && i < pickupPool.length; i++) {
    const c = pickupPool[i];
    occupied.add(cellKey(c.cx, c.cz));
    const wPos = toWorld(c.cx, c.cz);
    pickups.push({ type: pickupTypes[i], x: wPos.x, z: wPos.z });
  }

  // 6. Enemy spawns (>= 18.0m from spawn, collision-free, 100% BFS-reachable)
  const enemySpawns = [];
  const safeEnemyCells = reachableCells.filter((c) => {
    const wPos = toWorld(c.cx, c.cz);
    const d = Math.hypot(wPos.x - spawnX, wPos.z - spawnZ);
    return d >= 18.0 && c.dist >= 3;
  });

  const pickStandardEnemy = () => {
    let table;
    if (sec === 1) {
      table = [
        ['trooper', 45],
        ['imp', 35],
        ['hound', 20],
      ];
    } else if (sec <= 3) {
      table = [
        ['trooper', 30],
        ['imp', 30],
        ['hound', 20],
        ['cacodrone', 20],
      ];
    } else {
      table = [
        ['trooper', 22],
        ['imp', 25],
        ['hound', 20],
        ['cacodrone', 18],
        ['baron', 15],
      ];
    }
    let total = 0;
    for (let i = 0; i < table.length; i++) total += table[i][1];
    let roll = rng() * total;
    for (let i = 0; i < table.length; i++) {
      roll -= table[i][1];
      if (roll <= 0) return table[i][0];
    }
    return table[0][0];
  };

  const eliteChance = sec < 2
    ? 0
    : Math.min(
      mutatorId === 'elite_surge' ? 0.6 : 0.35,
      0.08 + sec * 0.04 + (mutatorId === 'elite_surge' ? MUTATOR_DEFS.elite_surge.effects.eliteChanceBonus : 0)
    );

  const shuffleCells = (arr) => {
    const copy = arr.slice();
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      const tmp = copy[i];
      copy[i] = copy[j];
      copy[j] = tmp;
    }
    return copy;
  };

  const placeEnemyAtCell = (type, c, isElite) => {
    const def = ENEMY_DEFS[type];
    const wPos = toWorld(c.cx, c.cz);
    const check = resolveCircleGridCollision(grid, wPos.x, wPos.z, def.radius, cellSize);
    if (!check.collided && Math.hypot(wPos.x - spawnX, wPos.z - spawnZ) >= 18.0) {
      enemySpawns.push({ type, x: wPos.x, z: wPos.z, isElite });
      return true;
    }
    return false;
  };

  const enemyOccupied = new Set();
  if (isBoss) {
    const bossRoom = rooms[1];
    const bossType = (sec / 3) % 2 === 1 ? 'boss_overlord' : 'boss_titan';
    let bossPlaced = false;
    const bossCell = { cx: bossRoom.cx, cz: bossRoom.cz };
    const bossKey = cellKey(bossCell.cx, bossCell.cz);
    if (bfsDist[bossCell.cz][bossCell.cx] >= 0 && (!occupied.has(bossKey) || bossKey === bossReservedKey)) {
      bossPlaced = placeEnemyAtCell(bossType, bossCell, false);
      if (bossPlaced) {
        occupied.add(bossKey);
        enemyOccupied.add(bossKey);
      }
    }
    if (!bossPlaced) {
      const sortedSafe = safeEnemyCells.slice().sort((a, b) => b.dist - a.dist);
      for (let i = 0; i < sortedSafe.length && !bossPlaced; i++) {
        const c = sortedSafe[i];
        const k = cellKey(c.cx, c.cz);
        if (occupied.has(k) || enemyOccupied.has(k)) continue;
        bossPlaced = placeEnemyAtCell(bossType, c, false);
        if (bossPlaced) {
          occupied.add(k);
          enemyOccupied.add(k);
        }
      }
    }

    const baseAdds = 4 + Math.min(6, Math.floor(sec / 3) * 2);
    const addCount = mutatorId === 'swarm_protocol' ? Math.round(baseAdds * 1.35) : baseAdds;
    const addPool = shuffleCells(safeEnemyCells);
    let placedAdds = 0;
    for (let i = 0; i < addPool.length && placedAdds < addCount; i++) {
      const c = addPool[i];
      const k = cellKey(c.cx, c.cz);
      if (occupied.has(k) || enemyOccupied.has(k)) continue;
      const type = pickStandardEnemy();
      const isElite = rng() < eliteChance;
      if (placeEnemyAtCell(type, c, isElite)) {
        occupied.add(k);
        enemyOccupied.add(k);
        placedAdds++;
      }
    }
  } else {
    const baseEnemyCount = Math.min(26, 7 + sec * 2);
    const targetEnemies = mutatorId === 'swarm_protocol'
      ? Math.round(baseEnemyCount * 1.35)
      : baseEnemyCount;

    const unoccupiedSafe = shuffleCells(safeEnemyCells.filter((c) => !occupied.has(cellKey(c.cx, c.cz))));
    const backupSafe = shuffleCells(safeEnemyCells.filter((c) => !occupied.has(cellKey(c.cx, c.cz))));
    const pool = unoccupiedSafe.concat(backupSafe);

    for (let i = 0; i < pool.length && enemySpawns.length < targetEnemies; i++) {
      const c = pool[i];
      const k = cellKey(c.cx, c.cz);
      if (occupied.has(k) || enemyOccupied.has(k)) continue;
      const type = pickStandardEnemy();
      const isElite = rng() < eliteChance;
      if (placeEnemyAtCell(type, c, isElite)) {
        occupied.add(k);
        enemyOccupied.add(k);
      }
    }
  }

  return {
    sectorNum: sec,
    seed: rawSeed,
    biomeId,
    width,
    height,
    cellSize,
    grid,
    elevation,
    rooms,
    spawn: { x: spawnX, z: spawnZ, yaw: spawnYaw },
    keys,
    portal,
    barrels,
    jumpPads,
    pickups,
    enemySpawns,
    mutatorId,
  };
}
