// Regular Dave — 3 Handcrafted Classic SMB1-Style Scrolling Tilemap Stages.
// Tile Legend:
//   '.' = Air
//   '#' = Ground block
//   'B' = Breakable brick block (shatters when Super/Espresso Dave)
//   '?' = Question block (1 coin)
//   'P' = Question block (Power-up: Super Coffee -> Hot Espresso)
//   'M' = Multi-coin brick (5 coins)
//   'U' = Used empty block
//   'S' = Solid stone / stair block
//   '[' / ']' = Pipe top-left / top-right
//   '{' / '}' = Pipe body-left / body-right
//   'C' = Floating coin
//   'F' = Flagpole shaft
//   'T' = Flagpole top finial (Bus Stop / Exit / Skyline sign)
//   '=' = One-way elevated bridge platform

export const TILE = 32;
export const ROWS = 15;
export const SOLID_TILES = new Set(['#', 'B', '?', 'P', 'M', 'U', 'S', '[', ']', '{', '}']);

function createGrid(cols) {
  return Array.from({ length: ROWS }, () => Array(cols).fill('.'));
}

function setTile(grid, c, r, ch) {
  if (r >= 0 && r < ROWS && c >= 0 && c < grid[0].length) {
    grid[r][c] = ch;
  }
}

function fillRect(grid, c0, r0, w, h, ch) {
  for (let r = r0; r < r0 + h; r++) {
    for (let c = c0; c < c0 + w; c++) {
      setTile(grid, c, r, ch);
    }
  }
}

function addGround(grid, c0, c1) {
  fillRect(grid, c0, 13, c1 - c0 + 1, 2, '#');
}

function addPipe(grid, c, height, groundRow = 13) {
  const topRow = groundRow - height;
  setTile(grid, c, topRow, '[');
  setTile(grid, c + 1, topRow, ']');
  for (let r = topRow + 1; r < groundRow; r++) {
    setTile(grid, c, r, '{');
    setTile(grid, c + 1, r, '}');
  }
}

function addStairsUp(grid, cStart, steps, groundRow = 13) {
  for (let i = 0; i < steps; i++) {
    for (let h = 0; h <= i; h++) {
      setTile(grid, cStart + i, groundRow - 1 - h, 'S');
    }
  }
}

function addStairsDown(grid, cStart, steps, groundRow = 13) {
  for (let i = 0; i < steps; i++) {
    const colH = steps - i;
    for (let h = 0; h < colH; h++) {
      setTile(grid, cStart + i, groundRow - 1 - h, 'S');
    }
  }
}

function addFlagpole(grid, col, groundRow = 13) {
  setTile(grid, col, groundRow - 1, 'S');
  for (let r = 4; r < groundRow - 1; r++) {
    setTile(grid, col, r, 'F');
  }
  setTile(grid, col, 3, 'T');
}

function addRowString(grid, cStart, r, str) {
  for (let i = 0; i < str.length; i++) {
    if (str[i] !== ' ') setTile(grid, cStart + i, r, str[i]);
  }
}

function addCoinArc(grid, cStart, rBase, offsets) {
  for (let i = 0; i < offsets.length; i++) {
    setTile(grid, cStart + i, rBase + offsets[i], 'C');
  }
}

// =========================================================================
// WORLD 1-1: SUBURBAN MORNING (146 tiles wide)
// =========================================================================
function buildWorld1_1() {
  const cols = 146;
  const g = createGrid(cols);

  // Ground with classic SMB1 pits
  addGround(g, 0, 51);
  // Pit 1: cols 52..53 (2 tiles)
  addGround(g, 54, 77);
  // Pit 2: cols 78..80 (3 tiles)
  addGround(g, 81, 108);
  // Pit 3: cols 109..110 (2 tiles)
  addGround(g, 111, cols - 1);

  // Opening iconic ? & brick formation
  setTile(g, 12, 9, '?');
  addRowString(g, 16, 9, 'B?PB?');
  setTile(g, 18, 5, '?');

  // Utility pipes (heights 2, 3, 3, 2 — all comfortably clearable)
  addPipe(g, 24, 2);
  addPipe(g, 33, 3);
  addPipe(g, 42, 3);
  addRowString(g, 37, 9, 'C?C');

  // Multi-coin brick & coin arc over Pit 1
  setTile(g, 49, 9, 'M');
  addCoinArc(g, 51, 9, [1, 0, 0, 1]);

  // Mid-stage elevated brick walkway + power-up
  addRowString(g, 57, 9, 'BPB');
  addRowString(g, 60, 5, 'BBBBBB');
  addRowString(g, 61, 4, 'CCCC');

  // Lower brick & ? cluster before Pit 2
  addRowString(g, 69, 9, 'B?B');
  setTile(g, 73, 9, 'M');
  addCoinArc(g, 77, 9, [1, 0, -1, 0, 1]);

  // Armored spider bowling alley!
  addRowString(g, 84, 9, '???');
  setTile(g, 85, 5, 'P');
  addPipe(g, 92, 2);
  addRowString(g, 96, 9, 'B?BB');

  // Classic double stair gap (cols 105..114)
  addStairsUp(g, 105, 4);
  addStairsDown(g, 111, 4);

  // Final utility pipe & coin run
  addPipe(g, 118, 2);
  addRowString(g, 122, 9, 'BB?B');

  // Final 7-step ascending stair pyramid -> Bus Stop Flagpole
  addStairsUp(g, 127, 7);
  fillRect(g, 134, 6, 1, 7, 'S');
  addFlagpole(g, 139);

  const enemies = [
    { type: 'spider', col: 19, row: 12 },
    { type: 'spider', col: 30, row: 12 },
    { type: 'spider', col: 38, row: 12 },
    { type: 'spider', col: 40, row: 12 },
    { type: 'spider', col: 62, row: 4 },
    { type: 'spider', col: 64, row: 4 },
    { type: 'spider', col: 70, row: 12 },
    { type: 'armored', col: 83, row: 12 },
    { type: 'spider', col: 86, row: 12 },
    { type: 'spider', col: 88, row: 12 },
    { type: 'spider', col: 90, row: 12 },
    { type: 'spider', col: 98, row: 12 },
    { type: 'spider', col: 101, row: 12 },
    { type: 'armored', col: 116, row: 12 },
    { type: 'spider', col: 123, row: 12 },
    { type: 'spider', col: 125, row: 12 },
  ];

  const decor = {
    clouds: [4, 15, 29, 44, 58, 74, 91, 108, 124, 138],
    hills: [2, 20, 47, 68, 95, 120],
    bushes: [8, 22, 36, 56, 72, 87, 103, 117],
    goalType: 'bus-stop',
  };

  return {
    id: '1-1',
    world: '1-1',
    name: 'Suburban Morning',
    theme: 'suburbs',
    timeLimit: 300,
    width: cols,
    flagCol: 139,
    spawn: { col: 2.5, row: 12 },
    grid: g,
    enemies,
    movingPlatforms: [],
    decor,
  };
}

// =========================================================================
// WORLD 1-2: SUBWAY UNDERPASS (148 tiles wide)
// =========================================================================
function buildWorld1_2() {
  const cols = 148;
  const g = createGrid(cols);

  // Subway concrete ceiling (row 0-1) from col 5 to col 131
  fillRect(g, 5, 0, 127, 2, 'B');

  // Ground with subway track pits
  addGround(g, 0, 43);
  // Pit 1: cols 44..45 (2 tiles)
  addGround(g, 46, 67);
  // Pit 2: cols 68..70 (3 tiles)
  addGround(g, 71, 95);
  // Pit 3: cols 96..98 (3 tiles)
  addGround(g, 99, 114);
  // Pit 4: cols 115..116 (2 tiles)
  addGround(g, 117, cols - 1);

  // Subway entry ? row + power-up
  addRowString(g, 10, 9, '?P???');

  // First stair & glowing coin alcove
  addStairsUp(g, 18, 3);
  addRowString(g, 22, 8, 'CCCC');
  addRowString(g, 22, 9, 'BBBB');
  addPipe(g, 29, 2);

  // Brick chamber with overhead web-spiders & coin pocket
  addRowString(g, 35, 9, 'BBMBB');
  addRowString(g, 36, 5, 'CCC');
  addCoinArc(g, 43, 9, [1, 0, 0, 1]);

  // Pipe tunnel + armored spider alley
  addPipe(g, 49, 3);
  addRowString(g, 54, 9, 'B?B?B');
  addPipe(g, 62, 2);

  // Track gap 2 with bridge coins & ceiling hanger
  addCoinArc(g, 67, 8, [1, 0, -1, 0, 1]);

  // Glowing coin vault alcove (break bricks or jump over)
  fillRect(g, 74, 9, 8, 1, 'B');
  addRowString(g, 75, 7, 'CCCCCC');
  setTile(g, 78, 5, 'P');

  // Mid-stage stone pillars & spider patrol
  fillRect(g, 86, 11, 2, 2, 'S');
  fillRect(g, 91, 10, 2, 3, 'S');
  addCoinArc(g, 95, 8, [1, 0, -1, 0, 1]);

  // Fast gauntlet with ceiling spiders & armored spider
  addRowString(g, 102, 9, 'B?PB');
  addPipe(g, 109, 2);
  addCoinArc(g, 114, 9, [1, 0, 0, 1]);

  // Subway exit staircase rising into the open station!
  addRowString(g, 119, 9, 'BMB');
  addStairsUp(g, 128, 7);
  fillRect(g, 135, 6, 1, 7, 'S');
  addFlagpole(g, 141);

  const enemies = [
    { type: 'spider', col: 15, row: 12 },
    { type: 'spider', col: 25, row: 12 },
    { type: 'hanger', col: 33, row: 5, anchorRow: 2, amp: 52, speed: 2.2 },
    { type: 'spider', col: 39, row: 12 },
    { type: 'armored', col: 53, row: 12 },
    { type: 'spider', col: 57, row: 12 },
    { type: 'spider', col: 59, row: 12 },
    { type: 'hanger', col: 69, row: 5, anchorRow: 2, amp: 58, speed: 2.5 },
    { type: 'spider', col: 76, row: 12 },
    { type: 'spider', col: 80, row: 12 },
    { type: 'hanger', col: 89, row: 5, anchorRow: 2, amp: 50, speed: 2.3 },
    { type: 'hanger', col: 97, row: 5, anchorRow: 2, amp: 56, speed: 2.6 },
    { type: 'armored', col: 103, row: 12 },
    { type: 'spider', col: 106, row: 12 },
    { type: 'spider', col: 121, row: 12 },
    { type: 'spider', col: 124, row: 12 },
  ];

  const decor = {
    lamps: [10, 22, 34, 46, 58, 70, 82, 94, 106, 118, 130],
    pillars: [7, 17, 27, 41, 55, 65, 79, 93, 107, 123],
    goalType: 'subway-exit',
  };

  return {
    id: '1-2',
    world: '1-2',
    name: 'Subway Underpass',
    theme: 'subway',
    timeLimit: 300,
    width: cols,
    flagCol: 141,
    spawn: { col: 2.5, row: 12 },
    grid: g,
    enemies,
    movingPlatforms: [
      { col: 68.5, row: 11, w: 2.5, axis: 'x', range: 28, speed: 1.8, phase: 0 },
    ],
    decor,
  };
}

// =========================================================================
// WORLD 1-3: ROOFTOP RUSH (152 tiles wide)
// =========================================================================
function buildWorld1_3() {
  const cols = 152;
  const g = createGrid(cols);

  // Starting rooftop
  addGround(g, 0, 17);
  // Rooftop 2 (gap 18..20 bridged by elevated walkway)
  addGround(g, 21, 35);
  // Rooftop 3 (gap 36..43 bridged by moving crane platform)
  addGround(g, 44, 57);
  // Rooftop 4 (high bridge section 58..82)
  addGround(g, 83, 97);
  // Rooftop 5 (moving platforms section 98..119)
  addGround(g, 120, cols - 1);

  // Rooftop 1: warm-up + Super Coffee
  addRowString(g, 8, 9, '?P?');
  addRowString(g, 14, 10, '====');
  addRowString(g, 18, 9, '====');
  addCoinArc(g, 18, 7, [1, 0, 0, 1]);

  // Rooftop 2: elevated girder bridge + armored spider
  addRowString(g, 25, 9, 'B?BB');
  addRowString(g, 24, 6, '=====');
  addRowString(g, 25, 5, 'CCC');
  addPipe(g, 32, 2);

  // Gap 36..43: horizontal moving platform + floating coins
  addCoinArc(g, 37, 8, [1, 0, -1, -1, 0, 1]);

  // Rooftop 3: double-deck rooftop + Hot Espresso block
  addRowString(g, 47, 9, 'BPB');
  addRowString(g, 52, 7, '=====');
  addRowString(g, 53, 6, 'CCC');

  // High-altitude bridge gauntlet (cols 58..82)
  addRowString(g, 59, 10, '=======');
  addRowString(g, 61, 8, 'CCCC');
  addRowString(g, 68, 8, '=======');
  setTile(g, 71, 4, 'M');
  addRowString(g, 76, 10, '======');
  addRowString(g, 77, 8, 'CCCC');
  // Overhead steel beam for hanger spiders at col 63 & 72
  fillRect(g, 61, 2, 14, 1, 'S');

  // Rooftop 4: spider patrol + stone step-up
  addPipe(g, 86, 2);
  addRowString(g, 90, 9, '?P?');
  addRowString(g, 93, 10, '====');

  // Moving platform skyscraper crossing (cols 98..119)
  addRowString(g, 106, 9, '=====');
  addRowString(g, 107, 7, 'CCC');
  fillRect(g, 105, 2, 7, 1, 'S');
  addCoinArc(g, 100, 8, [1, 0, 0, 1]);
  addCoinArc(g, 113, 8, [1, 0, 0, 1]);

  // Final Rooftop Celebration & 7-step Staircase -> Skyline Flagpole!
  addRowString(g, 123, 9, 'B?B?B');
  addStairsUp(g, 132, 7);
  fillRect(g, 139, 6, 1, 7, 'S');
  addFlagpole(g, 145);

  const enemies = [
    { type: 'spider', col: 12, row: 12 },
    { type: 'armored', col: 26, row: 12 },
    { type: 'spider', col: 29, row: 12 },
    { type: 'spider', col: 48, row: 12 },
    { type: 'spider', col: 51, row: 12 },
    { type: 'spider', col: 62, row: 9 },
    { type: 'hanger', col: 64, row: 5, anchorRow: 3, amp: 46, speed: 2.3 },
    { type: 'armored', col: 70, row: 7 },
    { type: 'hanger', col: 73, row: 5, anchorRow: 3, amp: 48, speed: 2.6 },
    { type: 'spider', col: 79, row: 9 },
    { type: 'spider', col: 89, row: 12 },
    { type: 'armored', col: 92, row: 12 },
    { type: 'hanger', col: 108, row: 5, anchorRow: 3, amp: 44, speed: 2.4 },
    { type: 'spider', col: 125, row: 12 },
    { type: 'spider', col: 128, row: 12 },
    { type: 'armored', col: 130, row: 12 },
  ];

  const movingPlatforms = [
    { col: 39.5, row: 11, w: 3, axis: 'x', range: 52, speed: 1.7, phase: 0 },
    { col: 101, row: 10.5, w: 3, axis: 'y', range: 44, speed: 1.9, phase: 0.4 },
    { col: 115, row: 10.5, w: 3, axis: 'x', range: 54, speed: 1.85, phase: 1.6 },
  ];

  const decor = {
    clouds: [6, 22, 40, 62, 85, 108, 130, 146],
    skyline: true,
    goalType: 'skyline',
  };

  return {
    id: '1-3',
    world: '1-3',
    name: 'Rooftop Rush',
    theme: 'rooftops',
    timeLimit: 300,
    width: cols,
    flagCol: 145,
    spawn: { col: 2.5, row: 12 },
    grid: g,
    enemies,
    movingPlatforms,
    decor,
  };
}

export const LEVELS = [
  buildWorld1_1(),
  buildWorld1_2(),
  buildWorld1_3(),
];

export function buildLevelState(levelIndex = 0) {
  const idx = ((levelIndex % LEVELS.length) + LEVELS.length) % LEVELS.length;
  const def = LEVELS[idx];
  const grid = def.grid.map((row) => row.slice());
  const multiCoins = new Map();

  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < def.width; c++) {
      if (grid[r][c] === 'M') {
        multiCoins.set(`${c},${r}`, 5);
      }
    }
  }

  const enemies = def.enemies.map((e, i) => ({
    id: i,
    type: e.type,
    x: e.col * TILE,
    y: e.row * TILE,
    vx: e.type === 'hanger' ? 0 : -68,
    vy: 0,
    w: e.type === 'armored' ? 28 : 26,
    h: e.type === 'armored' ? 26 : 24,
    dir: -1,
    active: false,
    alive: true,
    squishTimer: 0,
    shellState: null, // null | 'idle' | 'sliding'
    shellTimer: 0,
    anchorY: e.anchorRow != null ? e.anchorRow * TILE : 0,
    baseY: e.row * TILE,
    amp: e.amp || 48,
    speed: e.speed || 2.2,
    phase: i * 1.1,
    onGround: false,
    flipped: false,
  }));

  const movingPlatforms = def.movingPlatforms.map((mp, i) => ({
    id: i,
    baseX: mp.col * TILE,
    baseY: mp.row * TILE,
    x: mp.col * TILE,
    y: mp.row * TILE,
    prevX: mp.col * TILE,
    prevY: mp.row * TILE,
    w: mp.w * TILE,
    h: 14,
    axis: mp.axis,
    range: mp.range,
    speed: mp.speed,
    phase: mp.phase || 0,
  }));

  return {
    index: idx,
    meta: def,
    width: def.width,
    height: ROWS,
    widthPx: def.width * TILE,
    heightPx: ROWS * TILE,
    grid,
    multiCoins,
    bumps: [], // { c, r, offset, timer }
    flagCol: def.flagCol,
    flagX: def.flagCol * TILE + TILE * 0.5,
    flagY: 3.5 * TILE,
    spawnX: def.spawn.col * TILE,
    spawnY: def.spawn.row * TILE,
    enemies,
    movingPlatforms,
    decor: def.decor,
  };
}
