// Pure procedural Act Graph & 24x16 Swamp Room Generator for Trembling Earth.
// ZERO DOM / window / document imports. Imports only specs.js.

import { ACTS, ENEMY_SPECS } from './specs.js';

export const ROOM_COLS = 24;
export const ROOM_ROWS = 16;
export const TILE_SIZE = 32;

export const TILE_GROUND = 0;
export const TILE_WALL = 1;
export const TILE_SHALLOW = 2;
export const TILE_DEEP = 3;
export const TILE_BOARDWALK = 4;
export const TILE_REEDS = 5;
export const TILE_LANDMARK = 6;

export function isTileWalkable(tile) {
  return tile !== TILE_WALL && tile !== TILE_DEEP && tile !== TILE_LANDMARK;
}

export function generateActGraph(actIdx, loopNum = 1, rng = Math.random) {
  const act = ACTS[actIdx % ACTS.length];
  const nodePool = [
    { type: 'clue_shrine', label: 'Clue Hollow', icon: '🔍', desc: 'Hidden Mystery Clue + Folklore Relic' },
    { type: 'relic_grove', label: 'Cypress Cache', icon: '🎁', desc: 'Extra Relic Choices & Lantern Oil' },
    { type: 'campfire', label: "Charlie's Campfire", icon: '🔥', desc: 'Restore +45 HP, Refill Oil & Light Skirmish' },
    { type: 'ambush', label: 'Backroad Ambush', icon: '⚔️', desc: 'Fiercer Foes for +250 Bonus Score & Relic' },
  ];

  const pickPair = (aIdx, bIdx) => {
    const first = nodePool[(aIdx + Math.floor(rng() * 2)) % nodePool.length];
    let second = nodePool[(bIdx + Math.floor(rng() * 2)) % nodePool.length];
    if (second.type === first.type) {
      second = nodePool[(nodePool.indexOf(first) + 1) % nodePool.length];
    }
    return [
      { ...first, step: 1 },
      { ...second, step: 1 },
    ];
  };

  const step1 = pickPair(0, 1);
  const step2 = [
    { ...nodePool[2], step: 2 },
    { ...nodePool[3], step: 2 },
  ];

  return {
    actIdx,
    actId: act.id,
    loopNum,
    stages: [
      [{ type: 'combat', label: 'Swamp Trailhead', icon: '🏮', desc: 'Scout the clearing and track your first lead.', step: 0 }],
      step1,
      step2,
      [{ type: 'boss', label: `${act.title} — Showdown`, icon: '💀', desc: 'Confront the guardian of this chapter.', step: 3 }],
    ],
  };
}

function carvePath(tiles, x0, y0, x1, y1, rng) {
  let x = x0;
  let y = y0;
  const setWalk = (tx, ty) => {
    if (tx <= 0 || tx >= ROOM_COLS - 1 || ty <= 0 || ty >= ROOM_ROWS - 1) return;
    if (tiles[ty][tx] === TILE_WALL || tiles[ty][tx] === TILE_DEEP || tiles[ty][tx] === TILE_LANDMARK) {
      tiles[ty][tx] = TILE_BOARDWALK;
    }
  };
  while (x !== x1 || y !== y1) {
    setWalk(x, y);
    if (y > 1) setWalk(x, y - 1);
    if (x !== x1 && (y === y1 || rng() < 0.65)) {
      x += x < x1 ? 1 : -1;
    } else if (y !== y1) {
      y += y < y1 ? 1 : -1;
    }
  }
  setWalk(x1, y1);
}

function hasWalkablePath(tiles, start, goal) {
  const visited = Array.from({ length: ROOM_ROWS }, () => new Uint8Array(ROOM_COLS));
  const q = [[start.tx, start.ty]];
  visited[start.ty][start.tx] = 1;
  let head = 0;
  const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  while (head < q.length) {
    const [cx, cy] = q[head++];
    if (cx === goal.tx && cy === goal.ty) return true;
    for (const [dx, dy] of dirs) {
      const nx = cx + dx;
      const ny = cy + dy;
      if (nx < 0 || nx >= ROOM_COLS || ny < 0 || ny >= ROOM_ROWS) continue;
      if (visited[ny][nx]) continue;
      if (!isTileWalkable(tiles[ny][nx])) continue;
      visited[ny][nx] = 1;
      q.push([nx, ny]);
    }
  }
  return false;
}

export function generateRoomMap({
  actIdx = 0,
  roomType = 'combat',
  loopNum = 1,
  hasClue = false,
  hasAuthorNote = false,
  modifiers = {},
  rng = Math.random,
} = {}) {
  const act = ACTS[actIdx % ACTS.length];
  const tiles = Array.from({ length: ROOM_ROWS }, () => new Array(ROOM_COLS).fill(TILE_GROUND));

  // Perimeter trees / stone walls
  for (let y = 0; y < ROOM_ROWS; y++) {
    for (let x = 0; x < ROOM_COLS; x++) {
      if (x === 0 || x === ROOM_COLS - 1 || y === 0 || y === ROOM_ROWS - 1) {
        tiles[y][x] = TILE_WALL;
      }
    }
  }

  const spawn = { tx: 2, ty: 8 };
  const exit = { tx: ROOM_COLS - 2, ty: 8 };

  // Exit gate opening on the east wall
  tiles[7][ROOM_COLS - 1] = TILE_BOARDWALK;
  tiles[8][ROOM_COLS - 1] = TILE_BOARDWALK;
  tiles[8][ROOM_COLS - 2] = TILE_GROUND;

  let arenaProp = null;
  const bridgeTiles = new Set();

  if (roomType === 'boss') {
    // Open atmospheric boss arena with corner cover & central landmark or pillars
    const pillars = [
      [6, 4], [17, 4], [6, 11], [17, 11],
    ];
    for (const [px, py] of pillars) tiles[py][px] = TILE_WALL;

    const propTypes = ['knowing_tree', 'stone_well', 'sawmill_logs', 'obsidian_steps'];
    arenaProp = { type: propTypes[actIdx % propTypes.length], tx: 12, ty: 4 };

    if (actIdx === 1) {
      // Abandoned Well ring in shallow blackwater
      for (let x = 10; x <= 13; x++) {
        tiles[3][x] = TILE_SHALLOW;
        tiles[12][x] = TILE_SHALLOW;
      }
    } else if (actIdx === 2) {
      // Sawmill timber road runner
      for (let x = 3; x <= 20; x++) {
        tiles[7][x] = TILE_BOARDWALK;
        tiles[8][x] = TILE_BOARDWALK;
      }
    } else if (actIdx === 3) {
      // Ancient Staircase stone runner down center
      for (let x = 4; x <= 20; x++) {
        tiles[7][x] = TILE_BOARDWALK;
        tiles[8][x] = TILE_BOARDWALK;
      }
    }
    for (let y = 3; y <= 12; y += 3) {
      tiles[y][3] = TILE_REEDS;
      tiles[y][20] = TILE_REEDS;
    }
    // Ensure arenaProp tile never blocks movement
    if (!isTileWalkable(tiles[arenaProp.ty][arenaProp.tx])) {
      tiles[arenaProp.ty][arenaProp.tx] = TILE_GROUND;
    }
  } else {
    // Organic swamp river or water pockets (Act III '67 backroads stay mostly dry)
    const riverChance = modifiers.rising_water
      ? 0.92
      : actIdx === 1
        ? 0.85
        : actIdx === 2
          ? 0.15
          : 0.6;
    if (rng() < riverChance) {
      const rx = 9 + Math.floor(rng() * 6);
      const bridgeY = 4 + Math.floor(rng() * 8);
      for (let y = 1; y < ROOM_ROWS - 1; y++) {
        const offset = Math.round(Math.sin(y * 0.55) * 1);
        const cx = Math.max(5, Math.min(ROOM_COLS - 6, rx + offset));
        tiles[y][cx] = rng() < 0.45 ? TILE_DEEP : TILE_SHALLOW;
        if (cx + 1 < ROOM_COLS - 3 && rng() < 0.55) {
          tiles[y][cx + 1] = TILE_SHALLOW;
        }
      }
      // Always place a sturdy wooden boardwalk bridge across and protect it
      for (let x = rx - 2; x <= rx + 3; x++) {
        if (x > 1 && x < ROOM_COLS - 2) {
          const y2 = Math.min(ROOM_ROWS - 2, bridgeY + 1);
          tiles[bridgeY][x] = TILE_BOARDWALK;
          tiles[y2][x] = TILE_BOARDWALK;
          bridgeTiles.add(`${x},${bridgeY}`);
          bridgeTiles.add(`${x},${y2}`);
        }
      }
    }

    // Act III (Footfalls of '67): carve an east-west red-clay/timber backroad with sparse ditches & timber obstacles
    if (actIdx === 2) {
      const roadBaseY = 7 + Math.floor(rng() * 2);
      for (let x = 2; x < ROOM_COLS - 2; x++) {
        const ry = Math.max(3, Math.min(ROOM_ROWS - 5, roadBaseY + Math.round(Math.sin(x * 0.35) * 0.7)));
        if (tiles[ry][x] !== TILE_WALL) {
          tiles[ry][x] = TILE_BOARDWALK;
          bridgeTiles.add(`${x},${ry}`);
        }
        if (ry + 1 < ROOM_ROWS - 2 && tiles[ry + 1][x] === TILE_GROUND) {
          tiles[ry + 1][x] = TILE_BOARDWALK;
          bridgeTiles.add(`${x},${ry + 1}`);
        }
        // Sparse roadside ditches
        if (x >= 5 && x <= ROOM_COLS - 6 && rng() < 0.22) {
          const ditchY = rng() < 0.5 ? ry - 2 : ry + 2;
          if (ditchY > 1 && ditchY < ROOM_ROWS - 2 && tiles[ditchY][x] === TILE_GROUND) {
            tiles[ditchY][x] = TILE_SHALLOW;
          }
        }
      }
      // Timber-stack obstacles along road shoulders
      const timberStacks = 3 + Math.floor(rng() * 3);
      for (let i = 0; i < timberStacks; i++) {
        const tx = 5 + Math.floor(rng() * (ROOM_COLS - 10));
        const ty = rng() < 0.5 ? 3 + Math.floor(rng() * 3) : 10 + Math.floor(rng() * 4);
        if (Math.abs(tx - spawn.tx) <= 2 && Math.abs(ty - spawn.ty) <= 2) continue;
        if (Math.abs(tx - exit.tx) <= 2 && Math.abs(ty - exit.ty) <= 2) continue;
        if (tiles[ty][tx] === TILE_BOARDWALK || bridgeTiles.has(`${tx},${ty}`)) continue;
        tiles[ty][tx] = TILE_WALL;
      }
    }

    // Cypress trunks / pine clumps + swaying reed clusters (protect bridge & road tiles)
    const wallClusters = 8 + Math.floor(rng() * 5);
    for (let i = 0; i < wallClusters; i++) {
      const tx = 4 + Math.floor(rng() * (ROOM_COLS - 8));
      const ty = 2 + Math.floor(rng() * (ROOM_ROWS - 4));
      if (Math.abs(tx - spawn.tx) <= 2 && Math.abs(ty - spawn.ty) <= 2) continue;
      if (Math.abs(tx - exit.tx) <= 2 && Math.abs(ty - exit.ty) <= 2) continue;
      if (tiles[ty][tx] === TILE_BOARDWALK || bridgeTiles.has(`${tx},${ty}`)) continue;
      tiles[ty][tx] = TILE_WALL;
    }

    const reedPatches = 14 + Math.floor(rng() * 8);
    for (let i = 0; i < reedPatches; i++) {
      const tx = 3 + Math.floor(rng() * (ROOM_COLS - 6));
      const ty = 2 + Math.floor(rng() * (ROOM_ROWS - 4));
      if (tiles[ty][tx] === TILE_GROUND) tiles[ty][tx] = TILE_REEDS;
    }
  }

  // Signature landmark (Knowing Tree / Abandoned Well / Timber Mill / Staircase Altar)
  let landmarkPos = { tx: 12, ty: 3 };
  if (roomType !== 'boss') {
    landmarkPos = null;
    for (let tries = 0; tries < 28; tries++) {
      const tx = tries < 18 ? 11 + Math.floor(rng() * 3) : 6 + Math.floor(rng() * (ROOM_COLS - 12));
      const ty = tries < 18 ? 4 + Math.floor(rng() * 7) : 3 + Math.floor(rng() * (ROOM_ROWS - 6));
      if (Math.abs(tx - spawn.tx) <= 2 && Math.abs(ty - spawn.ty) <= 2) continue;
      if (Math.abs(tx - exit.tx) <= 2 && Math.abs(ty - exit.ty) <= 2) continue;
      if (tiles[ty][tx] === TILE_BOARDWALK || bridgeTiles.has(`${tx},${ty}`)) continue;
      landmarkPos = { tx, ty };
      break;
    }
    if (!landmarkPos) {
      for (let ty = 2; ty < ROOM_ROWS - 2 && !landmarkPos; ty++) {
        for (let tx = 5; tx < ROOM_COLS - 5 && !landmarkPos; tx++) {
          if (tiles[ty][tx] !== TILE_BOARDWALK && !bridgeTiles.has(`${tx},${ty}`)) {
            landmarkPos = { tx, ty };
          }
        }
      }
    }
    if (!landmarkPos) landmarkPos = { tx: 12, ty: 4 };
    tiles[landmarkPos.ty][landmarkPos.tx] = TILE_LANDMARK;
    // Ensure clear ground around landmark without overwriting boardwalks
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = landmarkPos.tx + dx;
      const ny = landmarkPos.ty + dy;
      if (nx > 1 && nx < ROOM_COLS - 2 && ny > 1 && ny < ROOM_ROWS - 2) {
        if (tiles[ny][nx] === TILE_WALL || tiles[ny][nx] === TILE_DEEP) tiles[ny][nx] = TILE_GROUND;
      }
    }
  }

  // Keep spawn & exit clear
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      if (spawn.tx + dx > 0 && tiles[spawn.ty + dy][spawn.tx + dx] !== TILE_BOARDWALK) {
        tiles[spawn.ty + dy][spawn.tx + dx] = TILE_GROUND;
      }
      if (exit.tx + dx < ROOM_COLS - 1 && tiles[exit.ty + dy][exit.tx + dx] !== TILE_BOARDWALK) {
        tiles[exit.ty + dy][exit.tx + dx] = TILE_GROUND;
      }
    }
  }

  // Guarantee path connectivity via BFS; carve boardwalk if blocked
  if (!hasWalkablePath(tiles, spawn, exit)) {
    carvePath(tiles, spawn.tx, spawn.ty, exit.tx, exit.ty, rng);
  }

  // Helper to pick a guaranteed reachable walkable tile away from spawn
  const findReachableTile = (minTx = 6, maxTx = ROOM_COLS - 4) => {
    for (let tries = 0; tries < 60; tries++) {
      const tx = minTx + Math.floor(rng() * Math.max(1, maxTx - minTx));
      const ty = 2 + Math.floor(rng() * (ROOM_ROWS - 4));
      if (isTileWalkable(tiles[ty][tx]) && (Math.abs(tx - spawn.tx) + Math.abs(ty - spawn.ty) >= 5)) {
        if (hasWalkablePath(tiles, spawn, { tx, ty })) return { tx, ty };
      }
    }
    // Fallback BFS scan for any reachable walkable tile
    const visited = Array.from({ length: ROOM_ROWS }, () => new Uint8Array(ROOM_COLS));
    const q = [[spawn.tx, spawn.ty]];
    visited[spawn.ty][spawn.tx] = 1;
    let head = 0;
    let fallbackInRange = null;
    let fallbackAway = null;
    let furthest = { tx: spawn.tx, ty: spawn.ty, dist: 0 };
    const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    while (head < q.length) {
      const [cx, cy] = q[head++];
      const dist = Math.abs(cx - spawn.tx) + Math.abs(cy - spawn.ty);
      if (cx > 0 && cx < ROOM_COLS - 1 && cy > 0 && cy < ROOM_ROWS - 1) {
        if (!fallbackInRange && cx >= minTx && cx <= maxTx && dist >= 5) {
          fallbackInRange = { tx: cx, ty: cy };
        }
        if (!fallbackAway && dist >= 4) {
          fallbackAway = { tx: cx, ty: cy };
        }
        if (dist > furthest.dist) {
          furthest = { tx: cx, ty: cy, dist };
        }
      }
      for (const [dx, dy] of dirs) {
        const nx = cx + dx;
        const ny = cy + dy;
        if (nx < 0 || nx >= ROOM_COLS || ny < 0 || ny >= ROOM_ROWS) continue;
        if (visited[ny][nx] || !isTileWalkable(tiles[ny][nx])) continue;
        visited[ny][nx] = 1;
        q.push([nx, ny]);
      }
    }
    return fallbackInRange || fallbackAway || { tx: furthest.tx, ty: furthest.ty };
  };

  const cluePos = hasClue ? findReachableTile(8, ROOM_COLS - 3) : null;
  const notePos = hasAuthorNote ? findReachableTile(7, ROOM_COLS - 3) : null;
  const oilPos = roomType !== 'boss' && rng() < 0.78 ? findReachableTile(5, ROOM_COLS - 4) : null;
  const campfirePos = roomType === 'campfire' ? findReachableTile(8, 15) : null;

  // Enemy spawns
  const enemySpawns = [];
  if (roomType === 'boss') {
    enemySpawns.push({ kind: 'boss', id: act.bossId, tx: 18, ty: 8 });
  } else {
    const baseCount =
      roomType === 'campfire' ? 2 :
      roomType === 'ambush' ? 5 :
      roomType === 'clue_shrine' ? 3 : 4;
    const extraZeal = modifiers.ezekiel_zeal ? 1 : 0;
    const loopExtra = Math.min(3, Math.max(0, loopNum - 1));
    const total = baseCount + extraZeal + loopExtra;

    for (let i = 0; i < total; i++) {
      const pos = findReachableTile(9, ROOM_COLS - 3);
      const enemyId = act.enemies[Math.floor(rng() * act.enemies.length)];
      if (ENEMY_SPECS[enemyId]) {
        enemySpawns.push({ kind: 'enemy', id: enemyId, tx: pos.tx, ty: pos.ty });
      }
    }
  }

  const fireflies = Array.from({ length: 16 }, () => ({
    x: (2 + rng() * (ROOM_COLS - 4)) * TILE_SIZE,
    y: (2 + rng() * (ROOM_ROWS - 4)) * TILE_SIZE,
    phase: rng() * Math.PI * 2,
    speed: 0.6 + rng() * 0.9,
  }));

  return {
    cols: ROOM_COLS,
    rows: ROOM_ROWS,
    tileSize: TILE_SIZE,
    actIdx,
    roomType,
    tiles,
    spawn,
    exit,
    landmarkPos,
    arenaProp,
    cluePos,
    notePos,
    oilPos,
    campfirePos,
    enemySpawns,
    fireflies,
  };
}

export function generatePorchMap() {
  const tiles = Array.from({ length: ROOM_ROWS }, () => new Array(ROOM_COLS).fill(TILE_GROUND));

  // Perimeter pines & north cabin backdrop
  for (let y = 0; y < ROOM_ROWS; y++) {
    for (let x = 0; x < ROOM_COLS; x++) {
      if (x === 0 || x === ROOM_COLS - 1 || y === 0 || y === ROOM_ROWS - 1) {
        tiles[y][x] = TILE_WALL;
      }
    }
  }

  // Cabin walls (y = 0..2, x = 5..18) & wooden porch deck (y = 3..6, x = 5..18)
  for (let y = 0; y <= 2; y++) {
    for (let x = 5; x <= 18; x++) tiles[y][x] = TILE_WALL;
  }
  for (let y = 3; y <= 6; y++) {
    for (let x = 5; x <= 18; x++) tiles[y][x] = TILE_BOARDWALK;
  }
  // Porch steps down to yard
  tiles[7][11] = TILE_BOARDWALK;
  tiles[7][12] = TILE_BOARDWALK;

  // Gentle Ogeechee Creek along southern yard + fishing dock
  for (let x = 2; x <= 10; x++) {
    tiles[13][x] = TILE_SHALLOW;
    tiles[14][x] = x <= 5 ? TILE_DEEP : TILE_SHALLOW;
  }
  for (let x = 6; x <= 8; x++) {
    tiles[13][x] = TILE_BOARDWALK;
  }

  // Swaying reeds along the creek & fence corners
  for (const [rx, ry] of [[3, 12], [4, 12], [9, 12], [19, 4], [20, 11], [3, 5], [4, 8]]) {
    tiles[ry][rx] = TILE_REEDS;
  }

  // East Swamp Trail Gate opening
  tiles[7][ROOM_COLS - 1] = TILE_BOARDWALK;
  tiles[8][ROOM_COLS - 1] = TILE_BOARDWALK;
  tiles[7][ROOM_COLS - 2] = TILE_BOARDWALK;
  tiles[8][ROOM_COLS - 2] = TILE_BOARDWALK;

  const spawn = { tx: 11, ty: 8 };
  const exit = { tx: ROOM_COLS - 2, ty: 8 };
  const stations = [
    { id: 'roster_bench', label: 'Investigator Bench', icon: '🤠', tx: 7, ty: 5, action: 'roster' },
    { id: 'grit_workbench', label: 'Grit Workbench', icon: '🛠️', tx: 12, ty: 4, action: 'workshop' },
    { id: 'casebook_desk', label: 'Casebook & Buck Notes', icon: '📖', tx: 17, ty: 5, action: 'casebook' },
    { id: 'mccue_spot', label: 'Pet McCue', icon: '🐕', tx: 9, ty: 9, action: 'pet_mccue' },
    { id: 'moon_pedestal', label: 'Mode & Moon Shrine', icon: '🌑', tx: 13, ty: 11, action: 'modes' },
    { id: 'swamp_gate', label: 'Enter Beaumont Swamp', icon: '🏮', tx: 21, ty: 8, action: 'start_run' },
  ];

  // Guarantee connectivity from spawn to every station and exit
  for (const st of [...stations, exit]) {
    if (!hasWalkablePath(tiles, spawn, st)) {
      carvePath(tiles, spawn.tx, spawn.ty, st.tx, st.ty, () => 0.5);
    }
  }

  const fireflies = Array.from({ length: 18 }, (_, i) => ({
    x: (2 + ((i * 5) % (ROOM_COLS - 4))) * TILE_SIZE + 12,
    y: (4 + ((i * 3) % (ROOM_ROWS - 6))) * TILE_SIZE + 8,
    phase: i * 0.7,
    speed: 0.75 + (i % 4) * 0.2,
  }));

  return {
    cols: ROOM_COLS,
    rows: ROOM_ROWS,
    tileSize: TILE_SIZE,
    actIdx: 0,
    roomType: 'porch',
    tiles,
    spawn,
    exit,
    landmarkPos: null,
    arenaProp: null,
    cluePos: null,
    notePos: null,
    oilPos: null,
    campfirePos: { tx: 15, ty: 10 },
    enemySpawns: [],
    fireflies,
    stations,
  };
}
