// 16-Bit SNES/GBA Pixel-Art Sprite Baker, Biome Tile Renderer & Dynamic Lantern Lighting Engine.

import { ACTS, ENEMY_SPECS, BOSS_SPECS } from './specs.js';
import {
  ROOM_COLS,
  ROOM_ROWS,
  TILE_SIZE,
  TILE_GROUND,
  TILE_WALL,
  TILE_SHALLOW,
  TILE_DEEP,
  TILE_BOARDWALK,
  TILE_REEDS,
  TILE_LANDMARK,
} from './worldgen.js';

function makeOffscreen(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

// Startup-only pixel-art outline baker (4-neighbor silhouette pass, zero per-frame cost).
function addPixelOutline(canvas, outlineColor = '#070b0f') {
  const w = canvas.width;
  const h = canvas.height;
  const out = makeOffscreen(w + 2, h + 2);
  const g = out.getContext('2d');
  g.imageSmoothingEnabled = false;

  const sil = makeOffscreen(w, h);
  const sg = sil.getContext('2d');
  sg.imageSmoothingEnabled = false;
  sg.drawImage(canvas, 0, 0);
  sg.globalCompositeOperation = 'source-in';
  sg.fillStyle = outlineColor;
  sg.fillRect(0, 0, w, h);

  g.drawImage(sil, 0, 1);
  g.drawImage(sil, 2, 1);
  g.drawImage(sil, 1, 0);
  g.drawImage(sil, 1, 2);
  g.drawImage(canvas, 1, 1);
  return out;
}

function bakePixelGrid(grid, palette, scale = 2, outlineColor = '#070b0f') {
  const rows = grid.length;
  const cols = grid[0].length;
  const raw = makeOffscreen(cols, rows);
  const rg = raw.getContext('2d');
  rg.imageSmoothingEnabled = false;
  for (let y = 0; y < rows; y++) {
    const row = grid[y];
    for (let x = 0; x < cols; x++) {
      const ch = row[x];
      if (ch === '.' || !palette[ch]) continue;
      rg.fillStyle = palette[ch];
      rg.fillRect(x, y, 1, 1);
    }
  }
  const outlined = outlineColor ? addPixelOutline(raw, outlineColor) : raw;
  if (scale === 1) return outlined;
  const c = makeOffscreen(Math.round(outlined.width * scale), Math.round(outlined.height * scale));
  const g = c.getContext('2d');
  g.imageSmoothingEnabled = false;
  g.drawImage(outlined, 0, 0, c.width, c.height);
  return c;
}

// --- 16-Bit Hero Pixel Grids (16x16 -> 18x18 outlined -> 36x36 @ 2x) ---

// Deputy B.L. Renfro: wide-brim Stetson + gold star + 2-tone tan duster coat
const RENFRO_GRID = [
  '.....HHHHHH.....',
  '....HhHHHHhH....',
  '.hhTTTTTTTTTThh.',
  '....SSSSSSSS....',
  '....SKEssEKS....',
  '....SSMMMMSS....',
  '.....sLLLLs.....',
  '...CCCAacCCCC...',
  '...CCcCCCCcCC...',
  '..sCCcCCCCcCCs..',
  '...cCCCCCCCCc...',
  '....cCCCCCCc....',
  '.....PP..PP.....',
  '.....pp..pp.....',
  '....BBB..BBB....',
  '................',
];

// Boone Russell: rugged hair + red/black plaid flannel + utility vest + brass buckle
const BOONE_GRID = [
  '....HHHHHHHH....',
  '...HhHHHHHHhH...',
  '...HHSSSSSSHH...',
  '....SKEssEKS....',
  '....SSSMMSSS....',
  '.....sSSSSs.....',
  '...CCVVCCVVCC...',
  '..CcCVVcCVVcCc..',
  '..SCVVcAAcVVCS..',
  '...cVVVVVVVVc...',
  '....VVcCCcVV....',
  '....PPPPPPPP....',
  '.....PP..PP.....',
  '.....pp..pp.....',
  '....BBB..BBB....',
  '................',
];

// Zac Caudell: chestnut hair + blue denim jacket + bright cyan bandana/trim
const ZAC_GRID = [
  '....HHHHHHHH....',
  '...HhHHHHHHhH...',
  '...HHSSSSSSHH...',
  '....SKEssEKS....',
  '....SSSSSSSS....',
  '.....AAAAAA.....',
  '...CCaLLLLaCC...',
  '..CCcCLaALCcCC..',
  '..sCcCLaaLCcCs..',
  '...cCCCCCCCCc...',
  '....aCCCCCCa....',
  '.....PP..PP.....',
  '.....pp..pp.....',
  '....BBB..BBB....',
  '................',
  '................',
];

// Charlie Woodall: auburn hair + emerald river cloak + glowing ember trim
const CHARLIE_GRID = [
  '....HHHHHHHH....',
  '...HhHHHHHHhH...',
  '...HHSSSSSSHH...',
  '....SKEssEKS....',
  '....SSSSSSSS....',
  '...CCcAAAAcCC...',
  '..CCCcCaaCcCCC..',
  '..sCCcCCCCcCCs..',
  '..aCCcCCCCcCCa..',
  '...CCcCCCCcCC...',
  '...aCCCCCCCCa...',
  '.....PP..PP.....',
  '.....pp..pp.....',
  '....BBB..BBB....',
  '................',
  '................',
];

// McCue the Hound (14x12 -> 16x14 outlined -> 32x28 @ 2x): floppy ears, snout, brass collar
const MCCUE_GRID = [
  '..............',
  '........HH....',
  '.......HhCE...',
  '.......HhCMMN.',
  '..c....cAAA...',
  '..CC..cCCaMC..',
  '...CCCCCCCC...',
  '...cCCCCCCc...',
  '....cCCCCc....',
  '....CC..CC....',
  '....cC..cC....',
  '...BB....BB...',
];

// --- 16-Bit Enemy Pixel Grids (2-tone shaded & outlined) ---

// Blackwater Gator: armored dorsal scutes, toothed snout, pale belly, glaring eye
const GATOR_GRID = [
  '................',
  '....D..D........',
  '..g.GDGDAGD.....',
  '.GgDGGGGGGGg....',
  'gGGGGGGGGGGGGGg.',
  'gGGGGGGggggWMWW.',
  '.gMMMMMggggggg..',
  '..gg......gg....',
  '..BB......BB....',
  '................',
];

// Hooded Ezekiel Zealot / Staircase Weaver
const ZEALOT_GRID = [
  '......HHHH......',
  '.....HhHHhH.....',
  '....HHhKKhHH....',
  '....HKAKKAKH....',
  '.....KKKKKK.....',
  '....CCaAAaCC....',
  '...CCcCaaCcCC...',
  '..SCCcCCCCcCCS..',
  '...CCcCaaCcCC...',
  '...cCCCaacCCc...',
  '...cCCCCCCCCc...',
  '..cCCCCCCCCCCc..',
  '..cCCcCCCCcCCc..',
  '...BB......BB...',
  '................',
  '................',
];

// Will-o'-Wisp Flame: flickering outer flame, blazing core, hollow eyes, floating sparks
const WISP_GRID = [
  '.......AA.......',
  '......ACcA......',
  '....AACCCcA.....',
  '...ACCCCCCcA....',
  '..ACcAWWWACcA...',
  '..ACAWAKAWACA...',
  '..ACAWWWWWACA...',
  '..ACcAAAAACcA...',
  '...ACCCCCCcA....',
  '...cCCCCCCc.....',
  '....cCCCCc......',
  '..A..cCCc...A...',
  '......cc........',
  '....A........A..',
  '................',
  '................',
];

// Mire Crawler / Serpent-Leech: coiled S-curve, dorsal spots, fanged maw
const SERPENT_GRID = [
  '................',
  '.........CCCC...',
  '........CCAKCW..',
  '.......CCcCCCW..',
  '......CCc..c....',
  '....CCCc........',
  '...CCAc.........',
  '...CCc..........',
  '....CCCc........',
  '.....cCCCCc.....',
  '..c...cCAACc....',
  '..CCc..cCCCCc...',
  '...cCCCCCCCCc...',
  '....cCCCCCCc....',
];

// Whisper Echo: tattered spirit shroud, wailing mouth, drifting energy motes
const ECHO_GRID = [
  '......CCCC......',
  '....CCcCCcCC....',
  '...CCcKKKKcCC...',
  '...CcKAKKAKcC...',
  '...CcKKWWKKcC...',
  '....CcKKKKcC....',
  '..AAcCCCCCCcAA..',
  '.AcCCCCCCCCCCcA.',
  '.CcCCCCCCCCCCcC.',
  '..cCCCCCCCCCCc..',
  '...cCCCCCCCCc...',
  '..cCCcCCCCcCCc..',
  '..cC..cCCc..Cc..',
  '.c.....cc.....c.',
  '................',
  '................',
];

// Backroad Rifleman: slouch hat, bandolier, long-barreled rifle
const GUNNER_GRID = [
  '....HHHHHHHH....',
  '..hhHHHHHHHHhh..',
  '....SSSSSSSS....',
  '....SKEssEKS....',
  '....SSMMMMSS....',
  '....CCaAAaCC....',
  '...CCcCCCCcCC...',
  '...cCCCCCCCCLLLL',
  '...cCCWWWWcCLLL.',
  '....cCCCCCCc....',
  '.....PP..PP.....',
  '.....pp..pp.....',
  '....BBB..BBB....',
  '................',
  '................',
  '................',
];

// Feral Hound (Briar Hound / Red-Clay Hound): spiky ruff, glowing eye, snarling fangs
const FERAL_HOUND_GRID = [
  '................',
  '.......C..C.....',
  '..c...cCCCCCC...',
  '.cCc..CCAaCCWW..',
  '..cCCcCCCCcCCW..',
  '...CCCCCCCCCC...',
  '...cCCCCCCCCc...',
  '....cCCCCCCc....',
  '...CCc....cCC...',
  '..CC........CC..',
  '..BB........BB..',
  '................',
  '................',
];

// Shadow Stalker (Hollow Prowler / Trembling Shade): clawed hands & ragged void cloak
const SHADE_GRID = [
  '.....CCCCCC.....',
  '....CcCCCCcC....',
  '...CCKKKKKKCC...',
  '...CKAKKKKAKC...',
  '....CKKKKKKC....',
  '...CCcCCCCcCC...',
  '..LCcCCCCCCcCL..',
  '.LLCcCCCCCCcCLL.',
  '...cCCCCCCCCc...',
  '...CCcCCCCcCC...',
  '..cCC.cCCc.CCc..',
  '..cC...cc...Cc..',
  '................',
  '................',
  '................',
  '................',
];

// Backroad Enforcer: broad-shouldered brawler with heavy studded belt
const BRUISER_GRID = [
  '.....HHHHHH.....',
  '....HhHHHHhH....',
  '....SSSSSSSS....',
  '....SKEssEKS....',
  '....SSMMMMSS....',
  '..SSCCCCCCCCSS..',
  '.SSCCcCCCCcCCSS.',
  '.sSCCcAAAAcCCSs.',
  '..sCCcCCCCcCCs..',
  '...cCCCCCCCCc...',
  '....PPPPPPPP....',
  '....PP....PP....',
  '....pp....pp....',
  '...BBB....BBB...',
  '................',
  '................',
];

// --- 16-Bit Boss Pixel Grids (24x24 -> 26x26 outlined -> 52x52 @ 2x) ---
const BOSS_GRIDS = {
  // Act I: The Hollow Man (battered fedora, void face, amber ember heart, clawed hands, tattered coat)
  hollow_man: [
    '........HHHHHHHH........',
    '.......HhHHHHHHhH.......',
    '......HhHHHHHHHHhH......',
    '....hhTTTTTTTTTTTThh....',
    '......KKKKKKKKKKKK......',
    '.....KKKAAKKKKAAKKK.....',
    '.....KKAWAKKKKAWAKK.....',
    '......KKKKKKKKKKKK......',
    '.......KKKMMMMKKK.......',
    '.....CCcKKKKKKKKcCC.....',
    '....CCCcCCaAAaCCcCCC....',
    '...CCCCcCCAWWACCcCCCC...',
    '..LCCCCcCCaAAaCCcCCCCL..',
    '.LLCCcCCCCCCCCCCCCcCCLL.',
    '.L.cCCcCCCCCCCCCCcCCc.L.',
    '....CCcCCCCCCCCCCcCC....',
    '....cCCcCCCCCCCCcCCc....',
    '...cCCc.cCCCCCCc.cCCc...',
    '...cCC..cCC..CCc..CCc...',
    '..cCC...cC....Cc...CCc..',
    '..cC....B......B....Cc..',
    '..B..................B..',
    '........................',
    '........................',
  ],
  // Act II: Elder Vance (preacher brimmed hat, blazing cyan eyes, white collar, crooked iron/cyan staff)
  elder_vance: [
    '.........HHHHHH.........',
    '........HhHHHHhH........',
    '.......HhHHHHHHhH.......',
    '.....hhTTTTTTTTTThh.....',
    '.......KKKSSSSKKK.......',
    '......KKAAKKKKAAKK......',
    '......KAWAKKKKAWAK......',
    '.......SSSSSSSSSS.......',
    '..AA....SSLLLLSS........',
    '.AWWA..CCcAAAAcCC.......',
    '..LL..CCCcCaaCcCCC......',
    '..L..sCCCcCaaCcCCCs.....',
    '..L..sCCCcCCCCcCCCs.....',
    '..L...CCCcCaaCcCCC......',
    '..L...cCCCcaacCCCc......',
    '..L...cCCCCCCCCCCc......',
    '..L...cCCcCCCCcCCc......',
    '..L...cCCcCCCCcCCc......',
    '..L....CCCc..cCCC.......',
    '..L....cCC....CCc.......',
    '..L....BBB....BBB.......',
    '..B.....................',
    '........................',
    '........................',
  ],
  // Act III: Luther Monks (massive juggernaut, scarred brow, spiked chest harness, timber cleaver)
  luther_monks: [
    '.......HHHHHHHHHH.......',
    '......HhHHHHHHHHhH......',
    '.....HHSSSSSSSSSSHH.....',
    '.....HSSKAKKKKAKSSH.....',
    '.....HSSKKKKKKKKSSH.....',
    '......SSSMMMMMMSSS......',
    '...CCCCLLLLLLLLLLCCCC...',
    '..CCCCcCCcAAAAcCCcCCCC..',
    '.SCCCCcCCcAaaAcCCcCCCCS.',
    '.SSCCCcCCCCCCCCCCcCCCSS.',
    '.sSCCcCCCCAAAAcCCCcCCs..',
    '..sCCcCCcCCCCCCcCCcCCs..',
    '...cCCCCcCCCCCCcCCCCcW..',
    '....CCCCCCCCCCCCCCCCWWL.',
    '....cCCCCCCCCCCCCCCcWWL.',
    '....cCCCCCC..CCCCCCc.LL.',
    '....cCCCCCC..CCCCCCc....',
    '....PPPPPPP..PPPPPPP....',
    '....ppppppp..ppppppp....',
    '...BBBBBBBB..BBBBBBBB...',
    '...BBBBBBBB..BBBBBBBB...',
    '........................',
    '........................',
    '........................',
  ],
  // Act IV: Holwak-í (horned obsidian crown, 3-eyed carved mask, rune-inlaid mantle, void tendrils)
  holwaki: [
    '..AA................AA..',
    '..AAAL............LAAA..',
    '...AAALL.HHHHHH.LLAAA...',
    '....AAALHhHHHHhHLAAA....',
    '......HhHHHHHHHHhH......',
    '.....CCCcCCCCCCcCCC.....',
    '....CCCKKKAWAKKKCCCC....',
    '....CCKAAKKKKKKAAKCC....',
    '....CCKAWKKKKKKWAKCC....',
    '.....CCKKKKKKKKKKCC.....',
    '......CCCMMMMMMCCC......',
    '..AAACCCcCAAAAcCCCAAA...',
    '.AAAACCCcCCaaCCcCCCAAA..',
    '.AA.sCCCcCaAAaCcCCCs.AA.',
    '....sCCcCCCCCCCCcCCs....',
    '.....CCcCCaAAaCCcCC.....',
    '.....cCCcCCCCCCcCCc.....',
    '....cCCc.cCCCCc.cCCc....',
    '...cCCc..cCCCCc..cCCc...',
    '..cCC....cCCCCc....CCc..',
    '..cA.....cCCCCc.....Ac..',
    '..A.......cCCc.......A..',
    '...........cc...........',
    '........................',
  ],
};

function bakeWhiteSilhouette(source) {
  const c = makeOffscreen(source.width, source.height);
  const g = c.getContext('2d');
  g.imageSmoothingEnabled = false;
  g.drawImage(source, 0, 0);
  g.globalCompositeOperation = 'source-in';
  g.fillStyle = '#ffffff';
  g.fillRect(0, 0, c.width, c.height);
  return c;
}

function shiftHex(hex, amount) {
  if (!hex || hex[0] !== '#' || (hex.length !== 7 && hex.length !== 4)) return hex;
  let full = hex;
  if (hex.length === 4) {
    full = `#${hex[1]}${hex[1]}${hex[2]}${hex[2]}${hex[3]}${hex[3]}`;
  }
  const n = parseInt(full.slice(1), 16);
  const r = Math.max(0, Math.min(255, ((n >> 16) & 255) + amount));
  const g = Math.max(0, Math.min(255, ((n >> 8) & 255) + amount));
  const b = Math.max(0, Math.min(255, (n & 255) + amount));
  return `#${((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1)}`;
}

function tileHash(x, y, salt = 0) {
  let h = (x * 374761393 + y * 668265263 + salt * 1442695041) | 0;
  h = ((h ^ (h >> 13)) * 1274126177) | 0;
  return (h ^ (h >> 16)) & 255;
}

export function createSpriteBank() {
  const heroes = {
    renfro: bakePixelGrid(RENFRO_GRID, {
      H: '#6b4c2a',
      h: '#3b2618',
      T: '#291a0f',
      S: '#f6cba3',
      s: '#d89e74',
      E: '#111827',
      K: '#ffffff',
      M: '#7c4728',
      L: '#e7e5e4',
      C: '#8b7355',
      c: '#5c4932',
      A: '#fde047',
      a: '#ca8a04',
      P: '#334155',
      p: '#1e293b',
      B: '#1c1917',
    }, 2),
    boone: bakePixelGrid(BOONE_GRID, {
      H: '#3f2a1d',
      h: '#22150e',
      S: '#f1c49f',
      s: '#cf9872',
      E: '#111827',
      K: '#ffffff',
      M: '#9a6a4c',
      C: '#dc2626',
      c: '#450a0a',
      V: '#443528',
      v: '#292018',
      A: '#fde047',
      P: '#2563eb',
      p: '#1e3a8a',
      B: '#271a11',
    }, 2),
    zac: bakePixelGrid(ZAC_GRID, {
      H: '#855331',
      h: '#58341c',
      S: '#f4cba6',
      s: '#d49c74',
      E: '#111827',
      K: '#ffffff',
      L: '#e2e8f0',
      C: '#2563eb',
      c: '#1e3a5f',
      A: '#38bdf8',
      a: '#0284c7',
      P: '#52525b',
      p: '#27272a',
      B: '#18181b',
    }, 2),
    charlie: bakePixelGrid(CHARLIE_GRID, {
      H: '#7c3a1d',
      h: '#4a200e',
      S: '#f6cfb3',
      s: '#d6a27e',
      E: '#111827',
      K: '#ffffff',
      C: '#10b981',
      c: '#065f46',
      A: '#fb923c',
      a: '#ea580c',
      P: '#334155',
      p: '#1e293b',
      B: '#292524',
    }, 2),
  };

  const mccue = bakePixelGrid(MCCUE_GRID, {
    C: '#d97706',
    c: '#92400e',
    H: '#78350f',
    h: '#451a03',
    M: '#fde68a',
    A: '#facc15',
    a: '#ef4444',
    E: '#090d16',
    N: '#090d16',
    B: '#451a03',
  }, 2);

  const enemies = {};
  for (const [id, spec] of Object.entries(ENEMY_SPECS)) {
    const grid =
      spec.pattern === 'water_lunge' ? GATOR_GRID :
      id === 'lantern_wisp' ? WISP_GRID :
      id === 'whisper_echo' ? ECHO_GRID :
      id === 'mire_leech' ? SERPENT_GRID :
      id === 'ambush_gunner' ? GUNNER_GRID :
      id === 'roadhouse_bruiser' ? BRUISER_GRID :
      (id === 'ezekiel_zealot' || id === 'root_weaver') ? ZEALOT_GRID :
      (id === 'briar_hound' || id === 'monks_hound') ? FERAL_HOUND_GRID :
      SHADE_GRID;

    const baseCol = spec.color;
    const darkCol = shiftHex(spec.color, -28);
    const lightCol = shiftHex(spec.color, 26);
    const accDark = shiftHex(spec.accent, -34);

    enemies[id] = bakePixelGrid(grid, {
      H: lightCol,
      h: darkCol,
      S: '#cbd5e1',
      s: '#94a3b8',
      E: spec.accent,
      K: '#090d16',
      M: id === 'gator_snapper' ? '#a3e635' : accDark,
      C: baseCol,
      c: darkCol,
      A: spec.accent,
      a: accDark,
      P: '#1e293b',
      p: '#0f172a',
      B: '#090d16',
      G: baseCol,
      g: darkCol,
      D: '#052e16',
      W: '#fef9c3',
      L: '#94a3b8',
    }, 2);
  }

  const bosses = {};
  for (const [id, spec] of Object.entries(BOSS_SPECS)) {
    const grid = BOSS_GRIDS[id] || BOSS_GRIDS.hollow_man;
    const baseCol = spec.color;
    const darkCol = shiftHex(spec.color, -24);
    const lightCol = shiftHex(spec.color, 30);
    const accDark = shiftHex(spec.accent, -36);

    bosses[id] = bakePixelGrid(grid, {
      H: id === 'luther_monks' ? '#3f2a1d' : lightCol,
      h: id === 'luther_monks' ? '#22150e' : darkCol,
      T: '#1c1917',
      S: id === 'luther_monks' ? '#e2a885' : '#d6b49c',
      s: '#b08970',
      C: baseCol,
      c: darkCol,
      E: spec.accent,
      K: '#090d16',
      M: id === 'luther_monks' ? '#7c4728' : accDark,
      A: spec.accent,
      a: accDark,
      W: '#fef9c3',
      L: id === 'elder_vance' ? '#cbd5e1' : '#94a3b8',
      P: '#1e293b',
      p: '#0f172a',
      B: '#090d16',
    }, 2);
  }

  const portraits = { ...heroes, mccue, ...bosses };
  const hurtEnemies = {};
  for (const [id, spr] of Object.entries(enemies)) {
    hurtEnemies[id] = bakeWhiteSilhouette(spr);
  }
  const hurtBosses = {};
  for (const [id, spr] of Object.entries(bosses)) {
    hurtBosses[id] = bakeWhiteSilhouette(spr);
  }

  return { heroes, mccue, enemies, bosses, hurtEnemies, hurtBosses, portraits };
}

function createCrtOverlay(width, height) {
  const c = makeOffscreen(width, height);
  const g = c.getContext('2d');
  g.fillStyle = 'rgba(0, 0, 0, 0.14)';
  for (let sy = 0; sy < height; sy += 4) {
    g.fillRect(0, sy, width, 1);
  }
  return c;
}

function bakeRadialDisc(size, stops) {
  const c = makeOffscreen(size, size);
  const g = c.getContext('2d');
  const half = size * 0.5;
  const grad = g.createRadialGradient(half, half, Math.max(1, size * 0.04), half, half, half);
  for (const [offset, color] of stops) {
    grad.addColorStop(offset, color);
  }
  g.fillStyle = grad;
  g.fillRect(0, 0, size, size);
  return c;
}

function bakeConeDisc(size, halfAngle, stops) {
  const c = makeOffscreen(size, size);
  const g = c.getContext('2d');
  const half = size * 0.5;
  const grad = g.createRadialGradient(half, half, Math.max(1, size * 0.04), half, half, half);
  for (const [offset, color] of stops) {
    grad.addColorStop(offset, color);
  }
  g.fillStyle = grad;
  g.beginPath();
  g.moveTo(half, half);
  g.arc(half, half, half, -halfAngle, halfAngle);
  g.closePath();
  g.fill();
  return c;
}

const CMP_DRAW_Y = (a, b) => a.y - b.y;

const SLASH_STYLES = {
  renfro: { outer: '#fde047', inner: '#fef9c3', outerW: 5, innerW: 2 },
  boone: { outer: '#ef4444', inner: '#fde047', outerW: 7, innerW: 2.5 },
  zac: { outer: '#38bdf8', inner: '#e0f2fe', outerW: 3.5, innerW: 1.5 },
  charlie: { outer: '#fb923c', inner: '#fef08a', outerW: 6, innerW: 2.5 },
};

export class SwampRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.ctx.imageSmoothingEnabled = false;
    const lightW = Math.ceil(canvas.width / 2);
    const lightH = Math.ceil(canvas.height / 2);
    this.lightCanvas = makeOffscreen(lightW, lightH);
    this.lightCtx = this.lightCanvas.getContext('2d');
    this.porchLightBase = makeOffscreen(lightW, lightH);
    this.terrainCanvas = makeOffscreen(canvas.width, canvas.height);
    this.terrainCtx = this.terrainCanvas.getContext('2d');
    this.terrainCtx.imageSmoothingEnabled = false;
    this.crtCanvas = createCrtOverlay(canvas.width, canvas.height);

    // Pre-baked normalized radial light & bloom discs (zero per-frame gradient allocation)
    this.lightHaloDisc = bakeRadialDisc(256, [
      [0, 'rgba(0, 0, 0, 1)'],
      [0.65, 'rgba(0, 0, 0, 0.8)'],
      [1, 'rgba(0, 0, 0, 0)'],
    ]);
    this.lightSoftDisc = bakeRadialDisc(256, [
      [0, 'rgba(0, 0, 0, 0.96)'],
      [0.6, 'rgba(0, 0, 0, 0.62)'],
      [1, 'rgba(0, 0, 0, 0)'],
    ]);
    this.lightConeDisc = bakeConeDisc(256, 0.52, [
      [0, 'rgba(0, 0, 0, 0.95)'],
      [0.55, 'rgba(0, 0, 0, 0.64)'],
      [1, 'rgba(0, 0, 0, 0)'],
    ]);
    this.bloomBrightDisc = bakeRadialDisc(256, [
      [0, 'rgba(250, 204, 21, 0.14)'],
      [1, 'rgba(0, 0, 0, 0)'],
    ]);
    this.bloomDimDisc = bakeRadialDisc(256, [
      [0, 'rgba(251, 146, 60, 0.08)'],
      [1, 'rgba(0, 0, 0, 0)'],
    ]);
    this.bloomFlareDisc = bakeRadialDisc(256, [
      [0, 'rgba(253, 224, 71, 0.16)'],
      [1, 'rgba(0, 0, 0, 0)'],
    ]);
    this.bakePorchLightBase();

    this.cachedMapRef = null;
    this.cachedActIdx = -1;
    this.animatedTiles = [];
    this.drawPool = [];
    this.drawList = [];
    this.isCoarsePointer = typeof window !== 'undefined'
      && typeof window.matchMedia === 'function'
      && window.matchMedia('(pointer: coarse)').matches;

    this.sprites = createSpriteBank();
    this.crtEnabled = true;
  }

  pushDraw(y, kind, ref, tx = 0, ty = 0) {
    const idx = this.drawList.length;
    let entry = this.drawPool[idx];
    if (!entry) {
      entry = { y: 0, kind: '', ref: null, tx: 0, ty: 0 };
      this.drawPool.push(entry);
    }
    entry.y = y;
    entry.kind = kind;
    entry.ref = ref;
    entry.tx = tx;
    entry.ty = ty;
    this.drawList.push(entry);
  }

  bakeTerrain(map, act) {
    const g = this.terrainCtx;
    const pal = act.palette;
    const isRoadAct = act.id === 'footfalls_67';
    const tiles = map.tiles;
    this.animatedTiles.length = 0;

    g.clearRect(0, 0, this.terrainCanvas.width, this.terrainCanvas.height);

    const groundMid = shiftHex(pal.groundB, 6);
    const groundDark = shiftHex(pal.groundB, -8);
    const mudBank = shiftHex(pal.groundB, -18);
    const mudEdge = shiftHex(pal.groundA, -10);
    const deepDark = shiftHex(pal.deep, -6);

    const isWater = (tx, ty) => (
      tx >= 0 && tx < ROOM_COLS && ty >= 0 && ty < ROOM_ROWS
      && (tiles[ty][tx] === TILE_DEEP || tiles[ty][tx] === TILE_SHALLOW)
    );
    const isDryBank = (tx, ty) => (
      tx >= 0 && tx < ROOM_COLS && ty >= 0 && ty < ROOM_ROWS
      && tiles[ty][tx] !== TILE_DEEP && tiles[ty][tx] !== TILE_SHALLOW && tiles[ty][tx] !== TILE_BOARDWALK
    );
    const isBoardwalk = (tx, ty) => (
      tx >= 0 && tx < ROOM_COLS && ty >= 0 && ty < ROOM_ROWS
      && tiles[ty][tx] === TILE_BOARDWALK
    );

    // Pass 1: Organic blended biome terrain + water + boardwalk planks
    for (let y = 0; y < ROOM_ROWS; y++) {
      for (let x = 0; x < ROOM_COLS; x++) {
        const t = tiles[y][x];
        const px = x * TILE_SIZE;
        const py = y * TILE_SIZE;
        const h0 = tileHash(x, y, 1);

        if (t === TILE_DEEP) {
          g.fillStyle = pal.deep;
          g.fillRect(px, py, TILE_SIZE, TILE_SIZE);
          // Subtle submerged dark dither currents
          g.fillStyle = deepDark;
          for (let sy = 0; sy < 4; sy++) {
            for (let sx = 0; sx < 4; sx++) {
              if ((tileHash(x * 4 + sx, y * 4 + sy, 9) & 7) < 2) {
                g.fillRect(px + sx * 8, py + sy * 8, 6, 2);
              }
            }
          }
          // Shallow-to-deep transition rim where TILE_DEEP borders TILE_SHALLOW
          g.fillStyle = pal.shallowB;
          if (y > 0 && tiles[y - 1][x] === TILE_SHALLOW) {
            g.fillRect(px, py, TILE_SIZE, 2);
            for (let dx = 0; dx < TILE_SIZE; dx += 4) g.fillRect(px + dx, py + 2, 2, 2);
          }
          if (y < ROOM_ROWS - 1 && tiles[y + 1][x] === TILE_SHALLOW) {
            g.fillRect(px, py + TILE_SIZE - 2, TILE_SIZE, 2);
            for (let dx = 2; dx < TILE_SIZE; dx += 4) g.fillRect(px + dx, py + TILE_SIZE - 4, 2, 2);
          }
          if (x > 0 && tiles[y][x - 1] === TILE_SHALLOW) {
            g.fillRect(px, py, 2, TILE_SIZE);
            for (let dy = 0; dy < TILE_SIZE; dy += 4) g.fillRect(px + 2, py + dy, 2, 2);
          }
          if (x < ROOM_COLS - 1 && tiles[y][x + 1] === TILE_SHALLOW) {
            g.fillRect(px + TILE_SIZE - 2, py, 2, TILE_SIZE);
            for (let dy = 2; dy < TILE_SIZE; dy += 4) g.fillRect(px + TILE_SIZE - 4, py + dy, 2, 2);
          }
          this.animatedTiles.push({ kind: TILE_DEEP, tx: x, ty: y });
        } else if (t === TILE_SHALLOW) {
          g.fillStyle = pal.shallowB;
          g.fillRect(px, py, TILE_SIZE, TILE_SIZE);
          // Organic dithered shallows across 8x8 sub-cells
          g.fillStyle = pal.shallowA;
          for (let sy = 0; sy < 4; sy++) {
            for (let sx = 0; sx < 4; sx++) {
              const ch = tileHash(x * 4 + sx, y * 4 + sy, 4);
              if (ch < 118) {
                g.fillRect(px + sx * 8, py + sy * 8, 8, 8);
              } else if (ch < 156) {
                g.fillRect(px + sx * 8 + 2, py + sy * 8 + 2, 4, 4);
              }
            }
          }
          // Deterministic shallow-water micro-flora (notched lily pads & cypress knees)
          if (h0 < 20) {
            g.fillStyle = '#0f3d28';
            g.fillRect(px + 7, py + 11, 10, 7);
            g.fillStyle = '#15803d';
            g.fillRect(px + 6, py + 9, 10, 7);
            g.fillStyle = '#22c55e';
            g.fillRect(px + 8, py + 11, 5, 3);
            g.fillStyle = pal.shallowB;
            g.fillRect(px + 13, py + 9, 3, 3);
            if ((h0 & 1) === 0) {
              g.fillStyle = '#fbcfe8';
              g.fillRect(px + 9, py + 10, 2, 2);
            }
          } else if (h0 >= 120 && h0 < 138) {
            g.fillStyle = 'rgba(186, 230, 253, 0.22)';
            g.fillRect(px + 17, py + 23, 9, 2);
            g.fillStyle = '#4a3525';
            g.fillRect(px + 19, py + 14, 5, 10);
            g.fillStyle = '#6b4c35';
            g.fillRect(px + 20, py + 15, 2, 8);
            g.fillStyle = '#2e5939';
            g.fillRect(px + 19, py + 12, 5, 3);
          }
          this.animatedTiles.push({ kind: TILE_SHALLOW, tx: x, ty: y });
        } else if (t === TILE_BOARDWALK) {
          // Base beneath boardwalk (water or red-clay road earth)
          g.fillStyle = isRoadAct ? pal.groundB : pal.deep;
          g.fillRect(px, py, TILE_SIZE, TILE_SIZE);
          if (!isRoadAct) {
            g.fillStyle = 'rgba(0, 0, 0, 0.36)';
            g.fillRect(px, py + 4, TILE_SIZE, TILE_SIZE - 2);
          }

          const topBw = isBoardwalk(x, y - 1);
          const botBw = isBoardwalk(x, y + 1);
          const plankLight = shiftHex(pal.boardwalk, 14);
          const plankDark = shiftHex(pal.boardwalk, -16);
          const plankDeep = shiftHex(pal.boardwalk, -28);

          // Horizontal wood-grain planks (4 planks per 32px tile)
          for (let p = 0; p < 4; p++) {
            const ppy = py + p * 8;
            const ph = tileHash(x * 3 + p, y, 17);
            g.fillStyle = (ph & 3) === 0 ? plankDark : pal.boardwalk;
            g.fillRect(px, ppy, TILE_SIZE, 7);
            // Top warm bevel highlight
            g.fillStyle = plankLight;
            g.fillRect(px, ppy, TILE_SIZE, 1);
            // Wood grain streak + staggered plank butt-joint
            g.fillStyle = plankDark;
            g.fillRect(px + 4 + (ph % 10), ppy + 3, 10, 1);
            g.fillRect(px + ((ph * 7) % 24) + 3, ppy + 5, 7, 1);
            const jointX = 6 + ((x * 11 + p * 9 + y * 5) % 20);
            g.fillStyle = plankDeep;
            g.fillRect(px + jointX, ppy, 1, 7);
            // Plank gap shadow
            g.fillRect(px, ppy + 7, TILE_SIZE, 1);
            // Iron nail heads on plank ends & joints
            g.fillStyle = '#1c1917';
            g.fillRect(px + 2, ppy + 2, 2, 2);
            g.fillRect(px + TILE_SIZE - 4, ppy + 2, 2, 2);
            g.fillRect(px + Math.max(2, jointX - 3), ppy + 4, 2, 2);
            g.fillStyle = '#64748b';
            g.fillRect(px + 2, ppy + 2, 1, 1);
            g.fillRect(px + TILE_SIZE - 4, ppy + 2, 1, 1);
          }

          // Top & bottom timber edge rails where boardwalk meets water/ground
          if (!topBw) {
            g.fillStyle = plankDeep;
            g.fillRect(px, py, TILE_SIZE, 4);
            g.fillStyle = plankLight;
            g.fillRect(px, py + 1, TILE_SIZE, 2);
            g.fillStyle = '#1c1917';
            g.fillRect(px + 2, py + 1, 3, 3);
            g.fillRect(px + TILE_SIZE - 5, py + 1, 3, 3);
          }
          if (!botBw) {
            g.fillStyle = plankDeep;
            g.fillRect(px, py + TILE_SIZE - 4, TILE_SIZE, 4);
            g.fillStyle = plankDark;
            g.fillRect(px, py + TILE_SIZE - 3, TILE_SIZE, 2);
            g.fillStyle = '#1c1917';
            g.fillRect(px + 2, py + TILE_SIZE - 4, 3, 3);
            g.fillRect(px + TILE_SIZE - 5, py + TILE_SIZE - 4, 3, 3);
          }
        } else {
          // Organic blended 16-bit walkable earth (no flat checkerboard!)
          g.fillStyle = pal.groundB;
          g.fillRect(px, py, TILE_SIZE, TILE_SIZE);

          // Continuous multi-tile organic moss/soil dither patches (8x8 sub-cells + 2px dithered edges)
          for (let sy = 0; sy < 4; sy++) {
            for (let sx = 0; sx < 4; sx++) {
              const wx = x * 4 + sx;
              const wy = y * 4 + sy;
              const ch = tileHash(wx, wy, 3);
              const bx = px + sx * 8;
              const by = py + sy * 8;
              if (ch < 92) {
                g.fillStyle = pal.groundA;
                g.fillRect(bx, by, 8, 8);
              } else if (ch < 138) {
                g.fillStyle = groundMid;
                g.fillRect(bx, by, 6, 6);
                g.fillStyle = pal.groundA;
                g.fillRect(bx + 2, by + 2, 4, 4);
              } else if (ch > 224) {
                g.fillStyle = groundDark;
                g.fillRect(bx + 1, by + 1, 6, 5);
              }
            }
          }

          // Deterministic Act-distinct 16-bit ground micro-textures
          if (act.id === 'knowing_tree') {
            // Pine needle scatter & moss tufts
            if (h0 % 3 === 0) {
              g.fillStyle = '#5c3a1e';
              g.fillRect(px + 5, py + 8, 6, 2);
              g.fillRect(px + 19, py + 20, 7, 2);
              g.fillStyle = '#784826';
              g.fillRect(px + 12, py + 15, 5, 2);
            }
            if (h0 % 5 === 1) {
              g.fillStyle = '#2d5a36';
              g.fillRect(px + 10, py + 23, 4, 3);
              g.fillStyle = '#4d7c3f';
              g.fillRect(px + 11, py + 22, 2, 2);
            }
          } else if (act.id === 'okefenokee_moon') {
            // Cypress roots & damp peat moss
            if (h0 % 4 === 0) {
              g.fillStyle = '#3b2a1e';
              g.fillRect(px + 4, py + 11, 9, 3);
              g.fillRect(px + 11, py + 13, 6, 2);
              g.fillStyle = '#2c5346';
              g.fillRect(px + 7, py + 10, 4, 2);
            } else if (h0 % 6 === 2) {
              g.fillStyle = '#1e4238';
              g.fillRect(px + 18, py + 20, 5, 3);
              g.fillRect(px + 20, py + 18, 2, 2);
            }
          } else if (act.id === 'footfalls_67') {
            // Sun-baked Georgia red-clay ruts & pebbles
            if (h0 % 3 === 0) {
              g.fillStyle = 'rgba(124, 45, 18, 0.42)';
              g.fillRect(px + 2, py + 8, 16, 2);
              g.fillRect(px + 12, py + 21, 15, 2);
              g.fillStyle = 'rgba(217, 119, 6, 0.22)';
              g.fillRect(px + 4, py + 7, 10, 1);
            }
            if (h0 % 7 === 1) {
              g.fillStyle = '#7c2d12';
              g.fillRect(px + 22, py + 12, 3, 2);
              g.fillStyle = '#fdba74';
              g.fillRect(px + 22, py + 12, 1, 1);
            }
          } else {
            // Act IV: Ancient stone fractures & subtle arcane dust
            if (h0 % 3 === 0) {
              g.fillStyle = '#090914';
              g.fillRect(px + 4, py + 14, 11, 2);
              g.fillRect(px + 14, py + 15, 2, 7);
              g.fillStyle = '#2a2844';
              g.fillRect(px + 5, py + 13, 8, 1);
            }
            if (h0 % 6 === 2) {
              g.fillStyle = 'rgba(192, 132, 252, 0.22)';
              g.fillRect(px + 19, py + 9, 2, 2);
              g.fillRect(px + 9, py + 24, 2, 2);
            }
          }

          if (t === TILE_REEDS) {
            this.animatedTiles.push({ kind: TILE_REEDS, tx: x, ty: y });
          }
        }
      }
    }

    // Pass 2: Baked 16-Bit Shoreline Auto-Tiling (zero per-frame cost!)
    for (let y = 0; y < ROOM_ROWS; y++) {
      for (let x = 0; x < ROOM_COLS; x++) {
        const t = tiles[y][x];
        const px = x * TILE_SIZE;
        const py = y * TILE_SIZE;
        const wN = isWater(x, y - 1);
        const wS = isWater(x, y + 1);
        const wW = isWater(x - 1, y);
        const wE = isWater(x + 1, y);

        if (t === TILE_GROUND || t === TILE_REEDS || t === TILE_LANDMARK) {
          // Dark muddy banks + top rim highlights where walkable ground borders water
          if (wN) {
            g.fillStyle = mudBank;
            g.fillRect(px, py, TILE_SIZE, 5);
            g.fillStyle = mudEdge;
            for (let dx = 0; dx < TILE_SIZE; dx += 6) g.fillRect(px + dx, py + 4, 4, 2);
          }
          if (wS) {
            g.fillStyle = mudBank;
            g.fillRect(px, py + TILE_SIZE - 6, TILE_SIZE, 6);
            g.fillStyle = mudEdge;
            for (let dx = 2; dx < TILE_SIZE; dx += 6) g.fillRect(px + dx, py + TILE_SIZE - 7, 4, 2);
          }
          if (wW) {
            g.fillStyle = mudBank;
            g.fillRect(px, py, 5, TILE_SIZE);
            g.fillStyle = mudEdge;
            for (let dy = 0; dy < TILE_SIZE; dy += 6) g.fillRect(px + 4, py + dy, 2, 4);
          }
          if (wE) {
            g.fillStyle = mudBank;
            g.fillRect(px + TILE_SIZE - 5, py, 5, TILE_SIZE);
            g.fillStyle = mudEdge;
            for (let dy = 2; dy < TILE_SIZE; dy += 6) g.fillRect(px + TILE_SIZE - 7, py + dy, 2, 4);
          }
          // Outer diagonal bank chamfers
          g.fillStyle = mudBank;
          if (!wN && !wW && isWater(x - 1, y - 1)) g.fillRect(px, py, 5, 5);
          if (!wN && !wE && isWater(x + 1, y - 1)) g.fillRect(px + TILE_SIZE - 5, py, 5, 5);
          if (!wS && !wW && isWater(x - 1, y + 1)) g.fillRect(px, py + TILE_SIZE - 5, 5, 5);
          if (!wS && !wE && isWater(x + 1, y + 1)) g.fillRect(px + TILE_SIZE - 5, py + TILE_SIZE - 5, 5, 5);
        } else if (t === TILE_SHALLOW || t === TILE_DEEP) {
          // Underwater bank shadow + subtle 16-bit water edge highlights along dry shores
          const dN = isDryBank(x, y - 1);
          const dS = isDryBank(x, y + 1);
          const dW = isDryBank(x - 1, y);
          const dE = isDryBank(x + 1, y);
          if (dN) {
            g.fillStyle = 'rgba(2, 6, 14, 0.42)';
            g.fillRect(px, py, TILE_SIZE, 4);
            g.fillStyle = 'rgba(186, 230, 253, 0.22)';
            for (let dx = 2; dx < TILE_SIZE - 2; dx += 8) g.fillRect(px + dx, py + 4, 5, 2);
          }
          if (dS) {
            g.fillStyle = 'rgba(2, 6, 14, 0.36)';
            g.fillRect(px, py + TILE_SIZE - 4, TILE_SIZE, 4);
            g.fillStyle = 'rgba(186, 230, 253, 0.18)';
            for (let dx = 4; dx < TILE_SIZE - 2; dx += 8) g.fillRect(px + dx, py + TILE_SIZE - 6, 5, 2);
          }
          if (dW) {
            g.fillStyle = 'rgba(2, 6, 14, 0.4)';
            g.fillRect(px, py, 4, TILE_SIZE);
            g.fillStyle = 'rgba(186, 230, 253, 0.2)';
            for (let dy = 2; dy < TILE_SIZE - 2; dy += 8) g.fillRect(px + 4, py + dy, 2, 5);
          }
          if (dE) {
            g.fillStyle = 'rgba(2, 6, 14, 0.38)';
            g.fillRect(px + TILE_SIZE - 4, py, 4, TILE_SIZE);
            g.fillStyle = 'rgba(186, 230, 253, 0.18)';
            for (let dy = 4; dy < TILE_SIZE - 2; dy += 8) g.fillRect(px + TILE_SIZE - 6, py + dy, 2, 5);
          }
        }
      }
    }

    // Pass 3: Bake static Act-distinct walls onto terrainCanvas
    for (let y = 0; y < ROOM_ROWS; y++) {
      for (let x = 0; x < ROOM_COLS; x++) {
        if (map.roomType === 'porch' && y <= 2 && x >= 5 && x <= 18) continue;
        if (tiles[y][x] === TILE_WALL) {
          this.drawWallTile(g, x * TILE_SIZE, y * TILE_SIZE, pal, act.id, x, y);
        }
      }
    }

    if (map.roomType === 'porch') {
      this.bakePorchCabinStatic(g);
    }

    // Pass 4: Baked 2.5D Ambient Occlusion Drop-Shadows (zero per-frame cost)
    for (let y = 0; y < ROOM_ROWS - 1; y++) {
      for (let x = 0; x < ROOM_COLS; x++) {
        if (map.roomType === 'porch' && y <= 2 && x >= 5 && x <= 18) continue;
        if (tiles[y][x] === TILE_WALL && tiles[y + 1][x] !== TILE_WALL) {
          const px = x * TILE_SIZE;
          const sy = (y + 1) * TILE_SIZE;
          g.fillStyle = 'rgba(2, 6, 10, 0.34)';
          g.fillRect(px, sy, TILE_SIZE, 3);
          g.fillStyle = 'rgba(2, 6, 10, 0.16)';
          g.fillRect(px, sy + 3, TILE_SIZE, 2);
        }
      }
    }

    if (map.roomType === 'porch') {
      const cx = 5 * TILE_SIZE;
      const cw = 14 * TILE_SIZE;
      const aoSpans = [
        [cx - 8, 46, cw + 16],
        [cx, 96, cw],
        [5 * TILE_SIZE, 7 * TILE_SIZE, 6 * TILE_SIZE],
        [13 * TILE_SIZE, 7 * TILE_SIZE, 6 * TILE_SIZE],
        [11 * TILE_SIZE - 2, 8 * TILE_SIZE, 2 * TILE_SIZE + 4],
      ];
      for (const [ax, ay, aw] of aoSpans) {
        g.fillStyle = 'rgba(2, 6, 10, 0.34)';
        g.fillRect(ax, ay, aw, 3);
        g.fillStyle = 'rgba(2, 6, 10, 0.16)';
        g.fillRect(ax, ay + 3, aw, 2);
      }
    }

    if (map.arenaProp) {
      this.drawArenaProp(g, map.arenaProp);
    }
  }

  drawArenaProp(g, prop) {
    const px = prop.tx * TILE_SIZE;
    const py = prop.ty * TILE_SIZE;
    if (prop.type === 'knowing_tree') {
      g.fillStyle = 'rgba(0, 0, 0, 0.36)';
      g.fillRect(px - 4, py + 15, 40, 14);
      g.fillStyle = '#3b2313';
      g.fillRect(px + 3, py + 8, 26, 17);
      g.fillRect(px - 3, py + 19, 9, 6);
      g.fillRect(px + 26, py + 19, 9, 6);
      g.fillRect(px + 12, py + 22, 8, 5);
      g.fillStyle = '#784826';
      g.fillRect(px + 5, py + 4, 22, 8);
      g.fillStyle = '#a16207';
      g.fillRect(px + 8, py + 5, 16, 6);
      g.fillStyle = '#5c3419';
      g.fillRect(px + 11, py + 6, 10, 4);
      g.fillStyle = '#b45309';
      g.fillRect(px + 13, py + 12, 6, 9);
      g.fillStyle = '#facc15';
      g.fillRect(px + 14, py + 13, 4, 7);
    } else if (prop.type === 'stone_well') {
      g.fillStyle = 'rgba(0, 0, 0, 0.36)';
      g.fillRect(px + 1, py + 20, 30, 9);
      g.fillStyle = '#334155';
      g.fillRect(px + 2, py + 8, 28, 18);
      g.fillStyle = '#475569';
      g.fillRect(px + 4, py + 5, 24, 6);
      g.fillStyle = '#64748b';
      g.fillRect(px + 6, py + 18, 6, 4);
      g.fillRect(px + 14, py + 20, 6, 4);
      g.fillRect(px + 21, py + 17, 5, 4);
      g.fillStyle = '#020617';
      g.fillRect(px + 8, py + 10, 16, 8);
      g.fillStyle = '#38bdf8';
      g.fillRect(px + 12, py + 13, 6, 2);
      g.fillStyle = '#64748b';
      g.fillRect(px + 5, py + 1, 3, 8);
      g.fillRect(px + 24, py + 1, 3, 8);
      g.fillStyle = '#78350f';
      g.fillRect(px + 4, py, 24, 3);
      g.fillStyle = '#cbd5e1';
      g.fillRect(px + 15, py + 3, 2, 6);
    } else if (prop.type === 'sawmill_logs') {
      g.fillStyle = 'rgba(0, 0, 0, 0.38)';
      g.fillRect(px + 1, py + 20, 30, 8);
      g.fillStyle = '#5c240e';
      g.fillRect(px + 2, py + 14, 28, 9);
      g.fillStyle = '#7c2d12';
      g.fillRect(px + 2, py + 12, 28, 6);
      g.fillStyle = '#9a3412';
      g.fillRect(px + 5, py + 5, 22, 8);
      g.fillStyle = '#b45309';
      g.fillRect(px + 6, py + 6, 20, 3);
      g.fillStyle = '#d97706';
      g.fillRect(px + 2, py + 13, 4, 8);
      g.fillRect(px + 26, py + 13, 4, 8);
      g.fillRect(px + 5, py + 6, 4, 6);
      g.fillRect(px + 23, py + 6, 4, 6);
      g.fillStyle = '#fde68a';
      g.fillRect(px + 3, py + 15, 2, 4);
      g.fillRect(px + 27, py + 15, 2, 4);
      g.fillRect(px + 6, py + 8, 2, 2);
      g.fillRect(px + 24, py + 8, 2, 2);
      g.fillStyle = '#94a3b8';
      g.fillRect(px + 10, py + 5, 3, 18);
      g.fillRect(px + 19, py + 5, 3, 18);
      g.fillStyle = '#475569';
      g.fillRect(px + 10, py + 12, 3, 2);
      g.fillRect(px + 19, py + 12, 3, 2);
    } else if (prop.type === 'obsidian_steps') {
      g.fillStyle = 'rgba(0, 0, 0, 0.42)';
      g.fillRect(px + 1, py + 23, 30, 6);
      g.fillStyle = '#0f0c29';
      g.fillRect(px + 2, py + 4, 28, 23);
      g.fillStyle = '#1e1b4b';
      g.fillRect(px + 2, py + 18, 28, 8);
      g.fillStyle = '#312e81';
      g.fillRect(px + 4, py + 11, 24, 7);
      g.fillStyle = '#3b368f';
      g.fillRect(px + 6, py + 4, 20, 7);
      g.fillStyle = '#6366f1';
      g.fillRect(px + 6, py + 4, 20, 2);
      g.fillRect(px + 4, py + 11, 24, 2);
      g.fillRect(px + 2, py + 18, 28, 2);
      g.fillStyle = '#c084fc';
      g.fillRect(px + 14, py + 7, 4, 2);
      g.fillRect(px + 14, py + 14, 4, 2);
      g.fillRect(px + 14, py + 21, 4, 2);
    }
  }

  render(state, timeSec) {
    const ctx = this.ctx;
    const act = ACTS[state.actIdx % ACTS.length];
    const pal = act.palette;
    const map = state.roomMap;

    if (this.cachedMapRef !== map || this.cachedActIdx !== state.actIdx) {
      this.bakeTerrain(map, act);
      this.cachedMapRef = map;
      this.cachedActIdx = state.actIdx;
    }

    ctx.save();
    ctx.imageSmoothingEnabled = false;

    if (state.shake > 0.2) {
      const sx = (Math.random() - 0.5) * state.shake * 2;
      const sy = (Math.random() - 0.5) * state.shake * 2;
      ctx.translate(sx, sy);
    }

    // 1. Cached Static Terrain Layer
    ctx.drawImage(this.terrainCanvas, 0, 0);

    // 1B. Lightweight Dynamic Water Shimmer & Swaying Reeds (only animated tiles)
    const isMoonAct = act.id === 'okefenokee_moon' || act.id === 'the_staircase';
    for (let i = 0; i < this.animatedTiles.length; i++) {
      const at = this.animatedTiles[i];
      const px = at.tx * TILE_SIZE;
      const py = at.ty * TILE_SIZE;
      if (at.kind === TILE_DEEP) {
        const wave = Math.sin(timeSec * 2.1 + at.tx * 0.8 + at.ty * 0.5);
        if (wave > 0.35) {
          ctx.fillStyle = 'rgba(148, 197, 255, 0.14)';
          ctx.fillRect(px + 5, py + 12, 14, 2);
        }
        if (isMoonAct && at.ty <= 5 && at.tx >= 10 && at.tx <= 14) {
          ctx.globalAlpha = 0.14 + 0.08 * Math.sin(timeSec * 2.4 + at.ty);
          ctx.fillStyle = '#e2e8f0';
          ctx.fillRect(px + 6, py + 8, 18, 4);
          ctx.globalAlpha = 1;
        }
      } else if (at.kind === TILE_SHALLOW) {
        const wave = Math.sin(timeSec * 2.6 + at.tx * 1.1 + at.ty * 0.7);
        if (wave > 0.2) {
          ctx.fillStyle = 'rgba(186, 230, 253, 0.18)';
          ctx.fillRect(px + 6, py + 18, 12, 2);
        }
        if (isMoonAct && at.ty <= 5 && at.tx >= 10 && at.tx <= 14) {
          ctx.globalAlpha = 0.12 + 0.07 * Math.sin(timeSec * 2.4 + at.ty);
          ctx.fillStyle = '#e2e8f0';
          ctx.fillRect(px + 8, py + 10, 14, 3);
          ctx.globalAlpha = 1;
        }
      } else if (at.kind === TILE_REEDS) {
        const sway = Math.round(Math.sin(timeSec * 2.5 + at.tx) * 2);
        for (let r = 0; r < 4; r++) {
          ctx.fillStyle = pal.reeds;
          ctx.fillRect(px + 5 + r * 6 + sway, py + 8, 3, 18);
          ctx.fillStyle = pal.accent;
          ctx.fillRect(px + 5 + r * 6 + sway, py + 6, 3, 3);
        }
      }
    }

    if (map.roomType === 'porch') {
      this.drawPorchCabinDynamic(ctx, timeSec);
    }

    // Exit Gate marker (East Wall)
    const ex = map.exit.tx * TILE_SIZE + 20;
    const ey = map.exit.ty * TILE_SIZE;
    const gateOpen = state.roomCleared || map.roomType === 'porch';
    ctx.fillStyle = gateOpen ? 'rgba(250, 204, 21, 0.25)' : 'rgba(244, 63, 94, 0.2)';
    ctx.fillRect(ex, ey - 18, 22, 42);
    ctx.strokeStyle = gateOpen ? '#fde047' : '#fb7185';
    ctx.lineWidth = 2;
    ctx.strokeRect(ex, ey - 18, 22, 42);

    // 2. Ground Effects: Water Ripples, Ground Flares, Scent Trail, Telegraphs, Slash Arcs
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = '#bae6fd';
    for (const rip of state.ripples || []) {
      const p = 1 - Math.max(0, rip.life / rip.maxLife);
      ctx.globalAlpha = 0.55 * (1 - p);
      ctx.beginPath();
      ctx.arc(rip.x, rip.y, 4 + p * 14, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;

    for (const fl of state.flares || []) {
      const pulse = 0.75 + 0.25 * Math.sin(timeSec * 12 + fl.x);
      ctx.globalAlpha = 0.85 * pulse;
      ctx.fillStyle = '#fde047';
      ctx.beginPath();
      ctx.arc(fl.x, fl.y, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 0.55;
      ctx.strokeStyle = '#fb923c';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(fl.x, fl.y, 12 * pulse, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;

    ctx.fillStyle = '#facc15';
    for (const trail of state.scentTrails) {
      const alpha = Math.max(0, trail.life / trail.maxLife);
      ctx.globalAlpha = alpha * 0.75;
      ctx.beginPath();
      ctx.arc(trail.x, trail.y, 4, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    for (const tel of state.telegraphs) {
      const p = 1 - Math.max(0, tel.t / tel.maxT);
      ctx.save();
      ctx.strokeStyle = tel.color || 'rgba(244, 63, 94, 0.9)';
      ctx.fillStyle = 'rgba(244, 63, 94, 0.16)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(tel.x, tel.y, tel.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(tel.x, tel.y, Math.max(2, tel.radius * p), 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    for (const slash of state.slashes) {
      const a = Math.max(0, slash.t / slash.maxT);
      const style = SLASH_STYLES[slash.heroId || state.player.heroId] || SLASH_STYLES.renfro;
      ctx.save();
      ctx.translate(slash.x, slash.y);
      ctx.rotate(slash.angle);
      ctx.globalAlpha = a;
      ctx.strokeStyle = style.outer;
      ctx.lineWidth = slash.width || style.outerW;
      ctx.beginPath();
      ctx.arc(0, 0, slash.range * 0.78, -slash.arc * 0.5, slash.arc * 0.5);
      ctx.stroke();
      ctx.strokeStyle = style.inner;
      ctx.lineWidth = style.innerW;
      ctx.beginPath();
      ctx.arc(0, 0, slash.range * 0.82, -slash.arc * 0.42, slash.arc * 0.42);
      ctx.stroke();
      ctx.restore();
    }

    // 3. Y-Sorted Draw List using reusable flat structs (zero closures)
    this.drawList.length = 0;

    if (map.roomType === 'porch') {
      const stations = map.stations || [];
      for (const st of stations) {
        this.pushDraw((st.ty + 0.5) * TILE_SIZE + 6, 'station', st, st.tx, st.ty);
      }
      const companions = state.porchCompanions || [];
      for (let idx = 0; idx < companions.length; idx++) {
        this.pushDraw(5.4 * TILE_SIZE + 12, 'companion', companions[idx], idx, 0);
      }
    } else if (map.landmarkPos && map.roomType !== 'boss') {
      this.pushDraw((map.landmarkPos.ty + 1) * TILE_SIZE, 'landmark', act.id, map.landmarkPos.tx, map.landmarkPos.ty);
    }

    for (const item of state.pickups) {
      this.pushDraw(item.y + 8, 'pickup', item);
    }

    if (state.mccue) {
      this.pushDraw(state.mccue.y + 10, 'hound', state.mccue);
    }

    this.pushDraw(state.player.y + 12, 'player', state.player);

    for (const en of state.enemies) {
      if (en.hp <= 0) continue;
      this.pushDraw(en.y + 12, 'enemy', en);
    }

    this.drawList.sort(CMP_DRAW_Y);
    for (let i = 0; i < this.drawList.length; i++) {
      const d = this.drawList[i];
      switch (d.kind) {
        case 'landmark':
          this.drawLandmark(ctx, d.tx * TILE_SIZE, d.ty * TILE_SIZE, d.ref, timeSec);
          break;
        case 'station':
          this.drawPorchStation(ctx, d.ref, timeSec);
          break;
        case 'companion':
          this.drawPorchCompanion(ctx, d.ref, d.tx, timeSec);
          break;
        case 'pickup':
          this.drawPickup(ctx, d.ref, state.player.lanternBright, timeSec);
          break;
        case 'hound':
          this.drawHound(ctx, d.ref, timeSec);
          break;
        case 'player':
          this.drawPlayer(ctx, d.ref, timeSec);
          break;
        case 'enemy':
          this.drawEnemy(ctx, d.ref, state.player, timeSec);
          break;
      }
    }

    // 4. Projectiles & Particles
    for (const pr of state.projectiles) {
      ctx.save();
      ctx.fillStyle = pr.color || (pr.fromPlayer ? '#fde047' : '#fb7185');
      ctx.beginPath();
      ctx.arc(pr.x, pr.y, pr.radius || 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.restore();
    }

    for (const pt of state.particles) {
      ctx.fillStyle = pt.color;
      ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
      ctx.fillRect(pt.x - pt.size / 2, pt.y - pt.size / 2, pt.size, pt.size);
    }
    ctx.globalAlpha = 1;

    // 5. Biome Weather Layer
    this.drawWeather(ctx, map.fireflies, act, timeSec);

    // 6. Dynamic Lantern Darkness Mask + Warm Bloom (pre-baked radial discs)
    this.drawLighting(ctx, state, act, timeSec);

    // 6B. Glowing Stalker Eyes & Clue Sparkles Above Darkness
    for (const en of state.enemies) {
      if (en.hp <= 0) continue;
      const dist = Math.hypot(en.x - state.player.x, en.y - state.player.y);
      if (dist > 95) {
        const ey = en.y - (en.isBoss ? 10 : 6);
        const eyeCol = en.isBoss ? (en.accent || '#fb7185') : '#f59e0b';
        ctx.fillStyle = eyeCol;
        ctx.fillRect(en.x - 4, ey, 2, 2);
        ctx.fillRect(en.x + 2, ey, 2, 2);
      }
    }
    if (state.player.lanternBright || state.scentTrails.length > 0) {
      ctx.fillStyle = '#fde047';
      for (const item of state.pickups) {
        if (item.kind === 'clue' || item.kind === 'note') {
          ctx.globalAlpha = 0.55 + 0.45 * Math.sin(timeSec * 5 + item.x);
          ctx.fillRect(item.x - 1, item.y - 12, 3, 3);
        }
      }
      ctx.globalAlpha = 1;
    }

    if (gateOpen) {
      const gateTxt = map.roomType === 'porch' ? 'TRAIL →' : 'EXIT →';
      ctx.font = 'bold 11px "JetBrains Mono", monospace';
      const gw = Math.max(58, ctx.measureText(gateTxt).width + 12);
      const gx = Math.min(this.canvas.width - gw - 8, ex + 11 - gw / 2);
      const gy = ey - 40;
      ctx.fillStyle = 'rgba(6, 12, 10, 0.88)';
      ctx.fillRect(gx, gy, gw, 18);
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 1;
      ctx.strokeRect(gx, gy, gw, 18);
      ctx.fillStyle = '#fef08a';
      ctx.textAlign = 'center';
      ctx.fillText(gateTxt, gx + gw / 2, gy + 13);
    }

    // Interactive Landmark or Porch Station Prompt (Adaptive touch/desktop)
    const promptPrefix = this.isCoarsePointer ? '[Tap / R]' : '[R / Click]';
    if (map.roomType === 'porch' && state.nearStation) {
      const sx = (state.nearStation.tx + 0.5) * TILE_SIZE;
      const sy = state.nearStation.ty * TILE_SIZE - 14;
      const txt = `${promptPrefix} ${state.nearStation.icon} ${state.nearStation.label}`;
      ctx.font = 'bold 11px "JetBrains Mono", monospace';
      const w = Math.max(110, ctx.measureText(txt).width + 16);
      const bx = Math.max(8, Math.min(this.canvas.width - w - 8, sx - w / 2));
      ctx.fillStyle = 'rgba(6, 12, 10, 0.92)';
      ctx.fillRect(bx, sy - 16, w, 20);
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(bx, sy - 16, w, 20);
      ctx.fillStyle = '#fef08a';
      ctx.textAlign = 'center';
      ctx.fillText(txt, bx + w / 2, sy - 2);
    } else if (state.nearLandmark && !state.landmarkUsed && state.roomType !== 'boss' && map.landmarkPos) {
      const lx = (map.landmarkPos.tx + 0.5) * TILE_SIZE;
      const ly = map.landmarkPos.ty * TILE_SIZE - 8;
      const txt = `${promptPrefix} Inspect`;
      ctx.font = 'bold 11px "JetBrains Mono", monospace';
      const w = Math.max(84, ctx.measureText(txt).width + 14);
      const bx = Math.max(8, Math.min(this.canvas.width - w - 8, lx - w / 2));
      ctx.fillStyle = 'rgba(6, 12, 10, 0.88)';
      ctx.fillRect(bx, ly - 14, w, 18);
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(bx, ly - 14, w, 18);
      ctx.fillStyle = '#fef08a';
      ctx.textAlign = 'center';
      ctx.fillText(txt, bx + w / 2, ly - 1);
    }

    // 7. Floating Text Popups (Rendered above darkness so damage & clues always read clearly)
    ctx.font = 'bold 12px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    for (const pop of state.popups) {
      ctx.globalAlpha = Math.min(1, pop.life * 2);
      ctx.fillStyle = '#020617';
      ctx.fillText(pop.text, pop.x + 1, pop.y + 1);
      ctx.fillStyle = pop.color || '#fde047';
      ctx.fillText(pop.text, pop.x, pop.y);
    }
    ctx.globalAlpha = 1;

    // 8. Pre-baked CRT Scanlines + Act II Lightning Sheet Flash
    if (state.lightningFlash > 0) {
      ctx.globalAlpha = state.lightningFlash * 0.35;
      ctx.fillStyle = '#bae6fd';
      ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
      ctx.globalAlpha = 1;
    }
    if (this.crtEnabled && state.crtEnabled !== false) {
      ctx.drawImage(this.crtCanvas, 0, 0);
    }

    ctx.restore();

    // 9. Screen-Space Overlays: Low Lantern Oil Warning Pulse & 16-Bit SNES Chapter Title Card
    if (
      state.phase === 'playing'
      && state.player
      && state.player.lanternBright
      && state.player.oil > 0
      && state.player.oil < 22
    ) {
      const urgency = 1 - state.player.oil / 22;
      const pulse = 0.5 + 0.5 * Math.sin(timeSec * (5.5 + urgency * 4));
      ctx.save();
      ctx.imageSmoothingEnabled = false;
      ctx.strokeStyle = '#f59e0b';
      ctx.lineWidth = 4;
      ctx.globalAlpha = 0.14 + 0.24 * pulse;
      ctx.strokeRect(2, 2, this.canvas.width - 4, this.canvas.height - 4);
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 1;
      ctx.globalAlpha = 0.10 + 0.18 * pulse;
      ctx.strokeRect(5, 5, this.canvas.width - 10, this.canvas.height - 10);
      ctx.restore();
    }

    if (state.actTitleCard && state.actTitleCard.timer > 0 && !state.dialogue) {
      const card = state.actTitleCard;
      const maxT = card.maxT || 2.8;
      const elapsed = Math.max(0, maxT - card.timer);
      const fadeIn = Math.min(1, elapsed / 0.35);
      const fadeOut = Math.min(1, card.timer / 0.6);
      const alpha = Math.max(0, Math.min(1, Math.min(fadeIn, fadeOut)));
      if (alpha > 0.01) {
        const cw = this.canvas.width;
        const titleTxt = String(card.title || '');
        const subTxt = String(card.subtitle || '');
        ctx.save();
        ctx.imageSmoothingEnabled = false;
        ctx.font = 'bold 17px "Georgia", serif';
        const tw = ctx.measureText(titleTxt).width;
        ctx.font = 'bold 11px "JetBrains Mono", monospace';
        const sw = subTxt ? ctx.measureText(subTxt).width : 0;
        const boxW = Math.min(cw - 48, Math.max(320, Math.ceil(Math.max(tw, sw) + 56)));
        const boxH = subTxt ? 62 : 44;
        const bx = Math.round((cw - boxW) * 0.5);
        const by = 68;

        ctx.globalAlpha = alpha;
        ctx.fillStyle = 'rgba(6, 12, 10, 0.86)';
        ctx.fillRect(bx, by, boxW, boxH);

        ctx.strokeStyle = '#fde047';
        ctx.lineWidth = 2;
        ctx.strokeRect(bx, by, boxW, boxH);

        ctx.strokeStyle = 'rgba(250, 204, 21, 0.35)';
        ctx.lineWidth = 1;
        ctx.strokeRect(bx + 4, by + 4, boxW - 8, boxH - 8);

        ctx.fillStyle = '#fde047';
        ctx.fillRect(bx + 6, by + 6, 2, 2);
        ctx.fillRect(bx + boxW - 8, by + 6, 2, 2);
        ctx.fillRect(bx + 6, by + boxH - 8, 2, 2);
        ctx.fillRect(bx + boxW - 8, by + boxH - 8, 2, 2);

        ctx.textAlign = 'center';
        ctx.font = 'bold 17px "Georgia", serif';
        const titleY = subTxt ? by + 27 : by + 28;
        ctx.fillStyle = '#020617';
        ctx.fillText(titleTxt, cw * 0.5 + 1, titleY + 1);
        ctx.fillStyle = '#fde047';
        ctx.fillText(titleTxt, cw * 0.5, titleY);

        if (subTxt) {
          ctx.font = 'bold 11px "JetBrains Mono", monospace';
          ctx.fillStyle = '#020617';
          ctx.fillText(subTxt, cw * 0.5 + 1, by + 47);
          ctx.fillStyle = '#7dd3fc';
          ctx.fillText(subTxt, cw * 0.5, by + 46);
        }
        ctx.restore();
      }
    }
  }

  drawWallTile(ctx, px, py, pal, actId, x, y) {
    const h = tileHash(x, y, 21);

    if (actId === 'the_staircase') {
      // Act IV: Rune-inlaid obsidian monoliths
      ctx.fillStyle = 'rgba(0, 0, 0, 0.42)';
      ctx.fillRect(px + 2, py + 25, 28, 6);
      ctx.fillStyle = '#0d0c1a';
      ctx.fillRect(px + 3, py + 2, 26, 26);
      ctx.fillStyle = pal.wall;
      ctx.fillRect(px + 4, py + 3, 24, 24);
      // Chiseled stone crown bevels & side shadow
      ctx.fillStyle = '#3f3b59';
      ctx.fillRect(px + 4, py + 3, 24, 6);
      ctx.fillStyle = '#6366f1';
      ctx.fillRect(px + 5, py + 3, 22, 2);
      ctx.fillStyle = '#181629';
      ctx.fillRect(px + 22, py + 9, 6, 18);
      // Fractures
      ctx.fillStyle = '#070710';
      ctx.fillRect(px + 9, py + 9, 2, 7);
      ctx.fillRect(px + 11, py + 14, 3, 2);
      // Glowing carved staircase runes
      ctx.fillStyle = '#a855f7';
      if ((h & 1) === 0) {
        ctx.fillRect(px + 13, py + 11, 6, 2);
        ctx.fillRect(px + 11, py + 15, 10, 2);
        ctx.fillRect(px + 9, py + 19, 14, 2);
        ctx.fillStyle = '#e9d5ff';
        ctx.fillRect(px + 15, py + 11, 2, 2);
        ctx.fillRect(px + 13, py + 15, 2, 2);
      } else {
        ctx.fillRect(px + 14, py + 10, 4, 10);
        ctx.fillRect(px + 10, py + 14, 12, 2);
        ctx.fillStyle = '#e9d5ff';
        ctx.fillRect(px + 15, py + 14, 2, 2);
      }
      return;
    }

    if (actId === 'footfalls_67') {
      // Act III: Sawn lumber stacks & iron-banded mill crates
      ctx.fillStyle = 'rgba(0, 0, 0, 0.36)';
      ctx.fillRect(px + 2, py + 24, 28, 6);
      if ((x + y) % 2 === 0) {
        // Sawn lumber log stack with end-grain rings & iron straps
        ctx.fillStyle = '#451a03';
        ctx.fillRect(px + 2, py + 15, 28, 12);
        ctx.fillStyle = '#7c2d12';
        ctx.fillRect(px + 3, py + 16, 26, 4);
        ctx.fillStyle = '#5c240e';
        ctx.fillRect(px + 4, py + 6, 24, 10);
        ctx.fillStyle = '#9a3412';
        ctx.fillRect(px + 5, py + 7, 22, 4);
        // Sawn wood end-caps + rings
        ctx.fillStyle = '#d97706';
        ctx.fillRect(px + 2, py + 16, 5, 9);
        ctx.fillRect(px + 25, py + 16, 5, 9);
        ctx.fillRect(px + 4, py + 7, 5, 7);
        ctx.fillRect(px + 23, py + 7, 5, 7);
        ctx.fillStyle = '#fde68a';
        gFillRings(ctx, px + 3, py + 18);
        gFillRings(ctx, px + 26, py + 18);
        ctx.fillRect(px + 6, py + 9, 2, 3);
        ctx.fillRect(px + 24, py + 9, 2, 3);
        // Rusted iron binding straps
        ctx.fillStyle = '#64748b';
        ctx.fillRect(px + 11, py + 6, 2, 21);
        ctx.fillRect(px + 19, py + 6, 2, 21);
        ctx.fillStyle = '#94a3b8';
        ctx.fillRect(px + 11, py + 8, 2, 2);
        ctx.fillRect(px + 19, py + 8, 2, 2);
      } else {
        // Cross-braced mill crate with rusted iron brackets
        ctx.fillStyle = '#3b1e0d';
        ctx.fillRect(px + 3, py + 5, 26, 23);
        ctx.fillStyle = '#7c2d12';
        ctx.fillRect(px + 5, py + 7, 22, 19);
        ctx.fillStyle = '#9a3412';
        ctx.fillRect(px + 5, py + 7, 22, 3);
        // Horizontal plank lines & diagonal brace
        ctx.fillStyle = '#451a03';
        ctx.fillRect(px + 5, py + 13, 22, 2);
        ctx.fillRect(px + 5, py + 19, 22, 2);
        ctx.fillStyle = '#b45309';
        ctx.fillRect(px + 7, py + 9, 4, 4);
        ctx.fillRect(px + 11, py + 13, 4, 4);
        ctx.fillRect(px + 15, py + 17, 4, 4);
        ctx.fillRect(px + 19, py + 21, 4, 4);
        // Rusted steel bands & corner rivets
        ctx.fillStyle = '#94a3b8';
        gFillBand(ctx, px + 3, py + 9, 26);
        ctx.fillStyle = '#e2e8f0';
        ctx.fillRect(px + 5, py + 9, 2, 2);
        ctx.fillRect(px + 25, py + 9, 2, 2);
      }
      return;
    }

    if (actId === 'knowing_tree') {
      // Act I: Lush multi-layered Georgia pines
      ctx.fillStyle = 'rgba(0, 0, 0, 0.34)';
      ctx.beginPath();
      gEllipse(ctx, px + 16, py + 28, 12, 4);
      // Textured bark trunk
      ctx.fillStyle = '#3b2313';
      ctx.fillRect(px + 11, py + 18, 10, 11);
      ctx.fillStyle = '#6b4226';
      ctx.fillRect(px + 13, py + 18, 5, 10);
      ctx.fillStyle = '#854d0e';
      ctx.fillRect(px + 14, py + 20, 2, 7);
      // Lower pine boughs (dark shadow + mid foliage)
      const darkPine = shiftHex(pal.foliage, -12);
      const brightPine = shiftHex(pal.foliage, 18);
      ctx.fillStyle = darkPine;
      ctx.fillRect(px + 2, py + 15, 28, 7);
      ctx.fillRect(px + 4, py + 13, 24, 3);
      ctx.fillStyle = pal.foliage;
      ctx.fillRect(px + 3, py + 13, 26, 6);
      ctx.fillRect(px + 6, py + 8, 20, 7);
      ctx.fillRect(px + 10, py + 3, 12, 6);
      ctx.fillRect(px + 13, py + 1, 6, 3);
      // Sunlit needle highlights & scalloped branch tips
      ctx.fillStyle = brightPine;
      ctx.fillRect(px + 6, py + 14, 10, 3);
      ctx.fillRect(px + 19, py + 15, 6, 2);
      ctx.fillRect(px + 8, py + 9, 9, 3);
      ctx.fillRect(px + 12, py + 3, 6, 3);
      ctx.fillStyle = 'rgba(250, 204, 21, 0.16)';
      ctx.fillRect(px + 13, py + 2, 4, 2);
      return;
    }

    // Act II (Okefenokee Moon): Buttressed cypress & hanging Spanish moss curtains
    ctx.fillStyle = 'rgba(0, 0, 0, 0.38)';
    ctx.beginPath();
    ctx.ellipse(px + 16, py + 28, 13, 5, 0, 0, Math.PI * 2);
    ctx.fill();

    // Flared cypress trunk & root knees
    ctx.fillStyle = '#1b1915';
    ctx.fillRect(px + 9, py + 14, 14, 15);
    ctx.fillStyle = pal.wall;
    ctx.fillRect(px + 10, py + 15, 11, 14);
    ctx.fillStyle = '#3a3228';
    ctx.fillRect(px + 12, py + 16, 4, 12);
    ctx.fillRect(px + 5, py + 21, 5, 8);
    ctx.fillRect(px + 22, py + 22, 5, 7);

    // Wide cypress canopy
    const darkMossCanopy = shiftHex(pal.foliage, -10);
    const moonLeaf = shiftHex(pal.foliage, 18);
    ctx.fillStyle = darkMossCanopy;
    ctx.fillRect(px + 2, py + 4, 28, 14);
    ctx.fillStyle = pal.foliage;
    ctx.fillRect(px + 3, py + 2, 26, 13);
    ctx.fillStyle = moonLeaf;
    ctx.fillRect(px + 6, py + 3, 14, 5);
    ctx.fillStyle = 'rgba(167, 243, 208, 0.16)';
    ctx.fillRect(px + 8, py + 3, 10, 3);

    // Multi-strand hanging Spanish moss curtains
    ctx.fillStyle = '#64748b';
    ctx.fillRect(px + 5, py + 13, 3, 11);
    ctx.fillRect(px + 13, py + 14, 2, 9);
    ctx.fillRect(px + 20, py + 13, 3, 12);
    ctx.fillRect(px + 26, py + 12, 2, 7);
    ctx.fillStyle = '#94a3b8';
    ctx.fillRect(px + 5, py + 14, 2, 7);
    ctx.fillRect(px + 13, py + 15, 1, 6);
    ctx.fillRect(px + 21, py + 14, 2, 8);
    ctx.fillStyle = '#cbd5e1';
    ctx.fillRect(px + 6, py + 22, 1, 2);
    ctx.fillRect(px + 21, py + 23, 1, 2);
  }

  drawLandmark(ctx, px, py, actId, timeSec) {
    if (actId === 'knowing_tree') {
      // Outlined gnarled Knowing Tree with roots, leafy canopy & glowing carved 1940 heart scar
      ctx.fillStyle = 'rgba(0, 0, 0, 0.4)';
      ctx.beginPath();
      ctx.ellipse(px + 16, py + 29, 14, 4, 0, 0, Math.PI * 2);
      ctx.fill();

      // Trunk & splayed roots outline
      ctx.fillStyle = '#070b0f';
      ctx.fillRect(px + 8, py + 7, 16, 22);
      ctx.fillRect(px + 2, py + 23, 8, 6);
      ctx.fillRect(px + 5, py + 20, 5, 5);
      ctx.fillRect(px + 22, py + 23, 8, 6);
      ctx.fillRect(px + 22, py + 20, 5, 5);
      ctx.fillRect(px + 13, py + 25, 6, 5);
      ctx.fillRect(px + 5, py + 5, 6, 6);
      ctx.fillRect(px + 21, py + 5, 6, 6);

      // Trunk & root bark fills
      ctx.fillStyle = '#3b2313';
      ctx.fillRect(px + 9, py + 8, 14, 20);
      ctx.fillRect(px + 3, py + 24, 6, 4);
      ctx.fillRect(px + 6, py + 21, 4, 4);
      ctx.fillRect(px + 23, py + 24, 6, 4);
      ctx.fillRect(px + 22, py + 21, 4, 4);
      ctx.fillRect(px + 14, py + 26, 4, 3);
      ctx.fillStyle = '#5c3419';
      ctx.fillRect(px + 11, py + 9, 9, 17);
      ctx.fillRect(px + 4, py + 24, 4, 2);
      ctx.fillRect(px + 24, py + 24, 4, 2);
      ctx.fillStyle = '#784826';
      ctx.fillRect(px + 11, py + 10, 3, 12);
      ctx.fillRect(px + 18, py + 11, 2, 10);

      // Leafy canopy outline & multi-tier boughs
      ctx.fillStyle = '#070b0f';
      ctx.fillRect(px, py - 5, 32, 17);
      ctx.fillRect(px + 3, py - 9, 26, 6);
      ctx.fillRect(px + 7, py - 11, 18, 4);
      ctx.fillStyle = '#14532d';
      ctx.fillRect(px + 1, py - 4, 30, 15);
      ctx.fillRect(px + 4, py - 8, 24, 5);
      ctx.fillStyle = '#15803d';
      ctx.fillRect(px + 2, py - 4, 28, 12);
      ctx.fillRect(px + 5, py - 7, 22, 6);
      ctx.fillRect(px + 8, py - 10, 16, 4);
      ctx.fillStyle = '#22c55e';
      ctx.fillRect(px + 4, py - 3, 9, 6);
      ctx.fillRect(px + 15, py - 6, 10, 6);
      ctx.fillRect(px + 9, py - 9, 11, 4);
      ctx.fillStyle = '#4ade80';
      ctx.fillRect(px + 6, py - 3, 4, 2);
      ctx.fillRect(px + 17, py - 5, 5, 2);
      ctx.fillRect(px + 11, py - 8, 6, 2);

      // Glowing carved 1940 heart scar
      ctx.fillStyle = '#1c0f07';
      ctx.fillRect(px + 12, py + 13, 8, 8);
      ctx.save();
      ctx.globalAlpha = 0.65 + 0.35 * Math.sin(timeSec * 3.2);
      ctx.fillStyle = '#f59e0b';
      ctx.fillRect(px + 12, py + 14, 3, 3);
      ctx.fillRect(px + 17, py + 14, 3, 3);
      ctx.fillRect(px + 12, py + 15, 8, 3);
      ctx.fillRect(px + 14, py + 18, 4, 2);
      ctx.fillRect(px + 15, py + 20, 2, 1);
      ctx.fillStyle = '#fef08a';
      ctx.fillRect(px + 13, py + 15, 2, 2);
      ctx.fillRect(px + 17, py + 15, 2, 2);
      ctx.fillRect(px + 14, py + 16, 4, 2);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(px + 15, py + 16, 2, 1);
      ctx.restore();
    } else if (actId === 'okefenokee_moon') {
      // Weathered stone well bricks, mossy capstones, timber posts, crossbeam + rope crank over moonlit blackwater
      ctx.fillStyle = 'rgba(0, 0, 0, 0.4)';
      ctx.beginPath();
      ctx.ellipse(px + 16, py + 29, 14, 4, 0, 0, Math.PI * 2);
      ctx.fill();

      // Well stone body outline & weathered courses
      ctx.fillStyle = '#070b0f';
      ctx.fillRect(px + 3, py + 10, 26, 19);
      ctx.fillStyle = '#334155';
      ctx.fillRect(px + 4, py + 11, 24, 17);
      ctx.fillStyle = '#475569';
      ctx.fillRect(px + 5, py + 17, 6, 4);
      ctx.fillRect(px + 13, py + 17, 7, 4);
      ctx.fillRect(px + 22, py + 17, 5, 4);
      ctx.fillRect(px + 4, py + 22, 5, 5);
      ctx.fillRect(px + 11, py + 22, 8, 5);
      ctx.fillRect(px + 21, py + 22, 6, 5);
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(px + 4, py + 21, 24, 1);
      ctx.fillRect(px + 4, py + 27, 24, 1);

      // Mossy capstones
      ctx.fillStyle = '#070b0f';
      ctx.fillRect(px + 2, py + 8, 28, 9);
      ctx.fillStyle = '#64748b';
      ctx.fillRect(px + 3, py + 9, 26, 7);
      ctx.fillStyle = '#94a3b8';
      ctx.fillRect(px + 4, py + 9, 24, 2);
      ctx.fillStyle = '#15803d';
      ctx.fillRect(px + 3, py + 10, 4, 4);
      ctx.fillRect(px + 23, py + 14, 5, 4);
      ctx.fillRect(px + 9, py + 24, 4, 3);
      ctx.fillStyle = '#22c55e';
      ctx.fillRect(px + 4, py + 10, 2, 2);
      ctx.fillRect(px + 24, py + 15, 2, 2);

      // Moonlit blackwater interior pit
      ctx.fillStyle = '#020617';
      ctx.fillRect(px + 7, py + 11, 18, 5);
      ctx.fillStyle = '#0c1820';
      ctx.fillRect(px + 8, py + 12, 16, 4);
      ctx.save();
      ctx.globalAlpha = 0.45 + 0.45 * Math.sin(timeSec * 2.8);
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(px + 10, py + 13, 10, 2);
      ctx.fillStyle = '#e0f2fe';
      ctx.fillRect(px + 12 + Math.round(Math.sin(timeSec * 2) * 2), py + 13, 4, 1);
      ctx.restore();

      // Timber posts, crossbeam & rope crank
      ctx.fillStyle = '#070b0f';
      ctx.fillRect(px + 5, py - 1, 5, 12);
      ctx.fillRect(px + 22, py - 1, 5, 12);
      ctx.fillRect(px + 3, py - 4, 26, 6);
      ctx.fillRect(px + 11, py + 1, 10, 5);
      ctx.fillRect(px + 15, py + 5, 3, 8);
      ctx.fillRect(px + 26, py + 1, 4, 5);

      ctx.fillStyle = '#78350f';
      ctx.fillRect(px + 6, py, 3, 11);
      ctx.fillRect(px + 23, py, 3, 11);
      ctx.fillRect(px + 4, py - 3, 24, 4);
      ctx.fillStyle = '#a16207';
      ctx.fillRect(px + 4, py - 3, 24, 1);
      ctx.fillRect(px + 6, py, 1, 10);
      ctx.fillRect(px + 23, py, 1, 10);

      // Coiled rope on windlass & hanging line
      ctx.fillStyle = '#d97706';
      ctx.fillRect(px + 12, py + 2, 8, 3);
      ctx.fillRect(px + 16, py + 5, 1, 8);
      ctx.fillStyle = '#fde68a';
      ctx.fillRect(px + 13, py + 2, 1, 3);
      ctx.fillRect(px + 15, py + 2, 1, 3);
      ctx.fillRect(px + 17, py + 2, 1, 3);
      ctx.fillRect(px + 16, py + 6, 1, 2);

      // Iron crank handle
      ctx.fillStyle = '#94a3b8';
      ctx.fillRect(px + 27, py + 2, 2, 1);
      ctx.fillStyle = '#cbd5e1';
      ctx.fillRect(px + 28, py + 2, 1, 3);
    } else if (actId === 'footfalls_67') {
      // '67 timber-mill iron locker & barrels with saw-log end, brass padlock, flickering lantern glint
      ctx.fillStyle = 'rgba(0, 0, 0, 0.4)';
      ctx.fillRect(px + 2, py + 25, 28, 5);

      // Iron locker (left)
      ctx.fillStyle = '#070b0f';
      ctx.fillRect(px + 3, py + 4, 15, 24);
      ctx.fillStyle = '#334155';
      ctx.fillRect(px + 4, py + 5, 13, 22);
      ctx.fillStyle = '#475569';
      ctx.fillRect(px + 4, py + 5, 12, 5);
      ctx.fillStyle = '#64748b';
      ctx.fillRect(px + 4, py + 5, 2, 21);
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(px + 10, py + 6, 1, 20);
      ctx.fillRect(px + 6, py + 8, 3, 1);
      ctx.fillRect(px + 6, py + 10, 3, 1);
      ctx.fillStyle = '#94a3b8';
      ctx.fillRect(px + 5, py + 6, 1, 1);
      ctx.fillRect(px + 15, py + 6, 1, 1);
      ctx.fillRect(px + 5, py + 25, 1, 1);
      ctx.fillRect(px + 15, py + 25, 1, 1);

      // Brass padlock
      ctx.fillStyle = '#070b0f';
      ctx.fillRect(px + 11, py + 13, 5, 6);
      ctx.fillStyle = '#94a3b8';
      ctx.fillRect(px + 12, py + 13, 3, 2);
      ctx.fillStyle = '#d97706';
      ctx.fillRect(px + 12, py + 15, 3, 3);
      ctx.fillStyle = '#fef08a';
      ctx.fillRect(px + 12, py + 15, 1, 1);

      // Timber mill barrel & saw-log end (right)
      ctx.fillStyle = '#070b0f';
      ctx.fillRect(px + 17, py + 10, 12, 18);
      ctx.fillStyle = '#7c2d12';
      ctx.fillRect(px + 18, py + 11, 10, 16);
      ctx.fillStyle = '#9a3412';
      ctx.fillRect(px + 19, py + 11, 5, 16);
      ctx.fillStyle = '#475569';
      ctx.fillRect(px + 18, py + 13, 10, 2);
      ctx.fillRect(px + 18, py + 22, 10, 2);
      ctx.fillStyle = '#94a3b8';
      ctx.fillRect(px + 19, py + 13, 5, 1);
      ctx.fillRect(px + 19, py + 22, 5, 1);

      // Saw-log end-grain propped front-right
      ctx.fillStyle = '#070b0f';
      ctx.fillRect(px + 20, py + 19, 10, 10);
      ctx.fillStyle = '#5c240e';
      ctx.fillRect(px + 21, py + 20, 8, 8);
      ctx.fillStyle = '#d97706';
      ctx.fillRect(px + 22, py + 21, 6, 6);
      ctx.fillStyle = '#fde68a';
      ctx.fillRect(px + 23, py + 22, 4, 4);
      ctx.fillStyle = '#92400e';
      ctx.fillRect(px + 24, py + 23, 2, 2);

      // Flickering lantern glint atop locker
      ctx.fillStyle = '#070b0f';
      ctx.fillRect(px + 6, py - 2, 6, 7);
      ctx.fillStyle = '#d97706';
      ctx.fillRect(px + 7, py - 1, 4, 1);
      ctx.fillRect(px + 7, py + 3, 4, 1);
      ctx.save();
      ctx.globalAlpha = 0.55 + 0.45 * Math.sin(timeSec * 9.5);
      ctx.fillStyle = '#fb923c';
      ctx.fillRect(px + 7, py, 4, 3);
      ctx.fillStyle = '#fef08a';
      ctx.fillRect(px + 8, py, 2, 2);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(px + 8, py + 1, 1, 1);
      ctx.restore();
    } else {
      // Tiered obsidian shrine altar with violet rune inlays & rising mystic ember spark
      ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
      ctx.beginPath();
      ctx.ellipse(px + 16, py + 29, 14, 4, 0, 0, Math.PI * 2);
      ctx.fill();

      // Stepped obsidian outlines & bevels
      ctx.fillStyle = '#070b0f';
      ctx.fillRect(px + 2, py + 20, 28, 9);
      ctx.fillRect(px + 5, py + 12, 22, 10);
      ctx.fillRect(px + 8, py + 2, 16, 12);

      ctx.fillStyle = '#1e1b4b';
      ctx.fillRect(px + 3, py + 21, 26, 7);
      ctx.fillStyle = '#27245e';
      ctx.fillRect(px + 6, py + 13, 20, 8);
      ctx.fillStyle = '#312e81';
      ctx.fillRect(px + 9, py + 3, 14, 10);

      // Right-hand shadow facets
      ctx.fillStyle = '#0f0c29';
      ctx.fillRect(px + 19, py + 5, 4, 8);
      ctx.fillRect(px + 22, py + 15, 4, 6);
      ctx.fillRect(px + 25, py + 23, 4, 5);

      // Chiseled crown edge highlights
      ctx.fillStyle = '#4338ca';
      ctx.fillRect(px + 3, py + 21, 26, 2);
      ctx.fillStyle = '#6366f1';
      ctx.fillRect(px + 6, py + 13, 20, 2);
      ctx.fillStyle = '#818cf8';
      ctx.fillRect(px + 9, py + 3, 14, 2);

      // Violet rune inlays
      ctx.save();
      ctx.globalAlpha = 0.6 + 0.4 * Math.sin(timeSec * 3.5);
      ctx.fillStyle = '#9333ea';
      ctx.fillRect(px + 14, py + 6, 4, 5);
      ctx.fillStyle = '#c084fc';
      ctx.fillRect(px + 15, py + 7, 2, 3);
      ctx.fillRect(px + 12, py + 16, 8, 2);
      ctx.fillRect(px + 10, py + 24, 12, 2);
      ctx.fillStyle = '#f3e8ff';
      ctx.fillRect(px + 15, py + 8, 2, 1);
      ctx.fillRect(px + 14, py + 16, 4, 1);
      ctx.fillRect(px + 14, py + 24, 4, 1);
      ctx.restore();

      // Rising mystic ember sparks
      for (let i = 0; i < 3; i++) {
        const phase = (timeSec * 0.8 + i * 0.33) % 1;
        const sx = Math.round(px + 11 + i * 4 + Math.sin(timeSec * 4 + i * 2) * 1.5);
        const sy = Math.round(py + 2 - phase * 12);
        ctx.save();
        ctx.globalAlpha = 1 - phase;
        ctx.fillStyle = i === 1 ? '#f5d0fe' : '#c084fc';
        ctx.fillRect(sx, sy, 2, 2);
        ctx.restore();
      }
    }
  }

  drawPickup(ctx, item, lanternBright, timeSec) {
    const bob = Math.sin(timeSec * 4 + item.x) * 2.5;
    if (item.kind === 'campfire') {
      const cx = Math.round(item.x);
      const cy = Math.round(item.y);
      ctx.fillStyle = 'rgba(0,0,0,0.36)';
      ctx.beginPath();
      ctx.ellipse(cx, cy + 7, 12, 4, 0, 0, Math.PI * 2);
      ctx.fill();

      // Outlined stone ring
      const stones = [[-9, 3], [-6, 6], [0, 7], [6, 6], [9, 3], [-7, 0], [7, 0]];
      for (let i = 0; i < stones.length; i++) {
        const sx = cx + stones[i][0];
        const sy = cy + stones[i][1];
        ctx.fillStyle = '#070b0f';
        ctx.fillRect(sx - 2, sy - 2, 5, 4);
        ctx.fillStyle = '#475569';
        ctx.fillRect(sx - 1, sy - 1, 3, 2);
        ctx.fillStyle = '#94a3b8';
        ctx.fillRect(sx - 1, sy - 1, 2, 1);
      }

      // Outlined crossed logs
      ctx.fillStyle = '#070b0f';
      ctx.fillRect(cx - 8, cy + 1, 16, 4);
      ctx.fillRect(cx - 6, cy - 1, 12, 6);
      ctx.fillStyle = '#78350f';
      ctx.fillRect(cx - 7, cy + 2, 14, 2);
      ctx.fillRect(cx - 5, cy, 10, 4);
      ctx.fillStyle = '#451a03';
      ctx.fillRect(cx - 4, cy + 3, 8, 2);
      ctx.fillStyle = '#ea580c';
      ctx.fillRect(cx - 3, cy + 1, 6, 2);

      // Layered orange/gold/white flames
      const flick = Math.round(Math.sin(timeSec * 12 + item.x) * 1.5);
      ctx.fillStyle = '#ea580c';
      ctx.fillRect(cx - 5, cy - 4, 10, 6);
      ctx.fillRect(cx - 3 + flick, cy - 9, 6, 6);
      ctx.fillStyle = '#f97316';
      ctx.fillRect(cx - 4, cy - 5, 8, 6);
      ctx.fillRect(cx - 2 + flick, cy - 8, 4, 4);
      ctx.fillStyle = '#facc15';
      ctx.fillRect(cx - 3, cy - 4, 6, 5);
      ctx.fillRect(cx - 1 + Math.round(flick * 0.5), cy - 6, 2, 3);
      ctx.fillStyle = '#fef9c3';
      ctx.fillRect(cx - 2, cy - 2, 4, 3);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(cx - 1, cy - 3, 2, 2);

      // Rising sparks
      for (let i = 0; i < 2; i++) {
        const sp = (timeSec * 1.1 + i * 0.5 + item.x * 0.03) % 1;
        const sx = Math.round(cx + (i === 0 ? -3 : 3) + Math.sin(timeSec * 6 + i) * 2);
        const sy = Math.round(cy - 6 - sp * 13);
        ctx.save();
        ctx.globalAlpha = 1 - sp;
        ctx.fillStyle = i === 0 ? '#fde047' : '#fb923c';
        ctx.fillRect(sx, sy, 2, 2);
        ctx.restore();
      }
      return;
    }

    if (item.kind === 'clue') {
      const cx = Math.round(item.x);
      const cy = Math.round(item.y + bob);
      const glow = lanternBright ? 1 : 0.45;
      const pulse = 0.5 + 0.5 * Math.sin(timeSec * 5 + item.x);
      ctx.fillStyle = 'rgba(0,0,0,0.3)';
      ctx.beginPath();
      ctx.ellipse(cx, Math.round(item.y) + 9, 7, 3, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.save();
      ctx.globalAlpha = glow * (0.35 + 0.45 * pulse);
      ctx.strokeStyle = '#fef08a';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(cx, cy, 9.5 + pulse * 2, 0, Math.PI * 2);
      ctx.stroke();

      ctx.globalAlpha = glow;
      ctx.fillStyle = '#070b0f';
      ctx.beginPath();
      ctx.arc(cx, cy, 8.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#b45309';
      ctx.beginPath();
      ctx.arc(cx, cy, 7.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fde047';
      ctx.beginPath();
      ctx.arc(cx, cy, 5.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fef9c3';
      ctx.fillRect(cx - 4, cy - 4, 2, 2);

      ctx.fillStyle = '#0f172a';
      ctx.font = 'bold 10px monospace';
      ctx.textAlign = 'center';
      ctx.fillText('?', cx, cy + 3.5);
      ctx.restore();
      return;
    }

    if (item.kind === 'note') {
      const nx = Math.round(item.x);
      const ny = Math.round(item.y + bob);
      ctx.fillStyle = 'rgba(0,0,0,0.3)';
      ctx.beginPath();
      ctx.ellipse(nx, Math.round(item.y) + 9, 8, 3, 0, 0, Math.PI * 2);
      ctx.fill();

      // Outlined aged parchment
      ctx.fillStyle = '#070b0f';
      ctx.fillRect(nx - 8, ny - 7, 16, 14);
      ctx.fillStyle = '#fef3c7';
      ctx.fillRect(nx - 7, ny - 6, 14, 12);
      ctx.fillStyle = '#fde68a';
      ctx.fillRect(nx - 7, ny + 4, 14, 2);
      ctx.fillRect(nx + 5, ny - 6, 2, 12);
      ctx.fillStyle = '#fffbeb';
      ctx.fillRect(nx - 6, ny - 5, 10, 1);

      // Ink lines
      ctx.fillStyle = '#78350f';
      ctx.fillRect(nx - 5, ny - 3, 9, 1);
      ctx.fillRect(nx - 5, ny - 1, 7, 1);
      ctx.fillRect(nx - 5, ny + 1, 5, 1);

      // Crimson wax seal
      ctx.fillStyle = '#070b0f';
      ctx.fillRect(nx + 1, ny + 1, 5, 5);
      ctx.fillStyle = '#991b1b';
      ctx.fillRect(nx + 2, ny + 2, 3, 3);
      ctx.fillStyle = '#ef4444';
      ctx.fillRect(nx + 2, ny + 2, 2, 2);
      ctx.fillStyle = '#fca5a5';
      ctx.fillRect(nx + 2, ny + 2, 1, 1);
      return;
    }

    // Outlined vintage brass kerosene oil tin
    const ox = Math.round(item.x);
    const oy = Math.round(item.y + bob);
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.beginPath();
    ctx.ellipse(ox, Math.round(item.y) + 9, 7, 3, 0, 0, Math.PI * 2);
    ctx.fill();

    // Carry handle with open center gap
    ctx.fillStyle = '#070b0f';
    ctx.fillRect(ox - 4, oy - 10, 6, 2);
    ctx.fillRect(ox - 4, oy - 8, 2, 2);
    ctx.fillRect(ox, oy - 8, 2, 2);
    ctx.fillStyle = '#d97706';
    ctx.fillRect(ox - 3, oy - 9, 4, 1);

    // Spout & cap
    ctx.fillStyle = '#070b0f';
    ctx.fillRect(ox + 2, oy - 10, 4, 5);
    ctx.fillStyle = '#fef08a';
    ctx.fillRect(ox + 3, oy - 9, 2, 3);
    ctx.fillStyle = '#b45309';
    ctx.fillRect(ox + 3, oy - 9, 2, 1);

    // Brass tin body & specular glint
    ctx.fillStyle = '#070b0f';
    ctx.fillRect(ox - 7, oy - 6, 14, 14);
    ctx.fillStyle = '#d97706';
    ctx.fillRect(ox - 6, oy - 5, 12, 12);
    ctx.fillStyle = '#f59e0b';
    ctx.fillRect(ox - 6, oy - 5, 9, 10);
    ctx.fillStyle = '#b45309';
    ctx.fillRect(ox - 6, oy, 12, 2);
    ctx.fillRect(ox - 6, oy + 5, 12, 2);
    ctx.fillStyle = '#fef08a';
    ctx.fillRect(ox - 5, oy - 4, 2, 8);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(ox - 5, oy - 4, 1, 4);
  }

  drawHound(ctx, hound, timeSec) {
    const bob = Math.sin(timeSec * 10) * 1.5;
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.beginPath();
    ctx.ellipse(hound.x, hound.y + 8, 9, 4, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.save();
    ctx.translate(hound.x, hound.y + bob);
    if (hound.facingX < 0) ctx.scale(-1, 1);
    const wag = Math.floor(timeSec * 10) % 2 === 0;
    ctx.fillStyle = '#070b0f';
    if (wag) {
      ctx.fillRect(-14, -8, 5, 5);
      ctx.fillStyle = '#d97706';
      ctx.fillRect(-13, -7, 3, 3);
      ctx.fillStyle = '#fde68a';
      ctx.fillRect(-13, -7, 1, 1);
    } else {
      ctx.fillRect(-15, -5, 5, 4);
      ctx.fillStyle = '#92400e';
      ctx.fillRect(-14, -4, 3, 2);
    }
    const spr = this.sprites.mccue;
    ctx.drawImage(spr, -spr.width / 2, -spr.height / 2);
    ctx.restore();
  }

  drawPlayer(ctx, p, timeSec) {
    let alpha = p.stealthed ? 0.62 : 1;
    if (p.invuln > 0 && Math.floor(timeSec * 20) % 2 === 0) {
      alpha = 0.45;
    }
    const moving = Math.hypot(p.vx, p.vy) > 10;
    const bob = moving ? Math.abs(Math.sin(timeSec * 14)) * -2.5 : 0;
    const sprite = this.sprites.heroes[p.heroId] || this.sprites.heroes.renfro;

    if (p.dodgeTimer > 0) {
      const dx = p.dodgeDx || p.facingX || 1;
      const dy = p.dodgeDy || 0;
      for (let k = 2; k >= 1; k--) {
        ctx.save();
        ctx.globalAlpha = k === 2 ? 0.16 : 0.34;
        ctx.translate(p.x - dx * k * 9, p.y + bob - dy * k * 9);
        if (p.facingX < 0) ctx.scale(-1, 1);
        ctx.drawImage(sprite, -sprite.width / 2, -sprite.height / 2 - 2);
        ctx.restore();
      }
    }

    ctx.globalAlpha = alpha;
    ctx.fillStyle = 'rgba(0,0,0,0.42)';
    ctx.beginPath();
    ctx.ellipse(p.x, p.y + 12, 10, 4.5, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.save();
    ctx.translate(p.x, p.y + bob);
    if (p.facingX < 0) ctx.scale(-1, 1);
    ctx.drawImage(sprite, -sprite.width / 2, -sprite.height / 2 - 2);

    // Hero-iconic off-hand/tool silhouette
    if (p.heroId === 'boone') {
      // Angled machete blade
      ctx.fillStyle = '#070b0f';
      ctx.fillRect(-12, 0, 4, 4);
      ctx.fillRect(-15, -4, 4, 4);
      ctx.fillRect(-17, -8, 4, 5);
      ctx.fillStyle = '#78350f';
      ctx.fillRect(-11, 1, 2, 2);
      ctx.fillStyle = '#cbd5e1';
      ctx.fillRect(-14, -3, 2, 3);
      ctx.fillRect(-16, -7, 2, 4);
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(-16, -7, 1, 3);
    } else if (p.heroId === 'zac') {
      // Slingshot fork
      ctx.fillStyle = '#070b0f';
      ctx.fillRect(-13, 0, 4, 4);
      ctx.fillRect(-16, -6, 4, 6);
      ctx.fillRect(-12, -6, 3, 6);
      ctx.fillStyle = '#92400e';
      ctx.fillRect(-12, 1, 2, 2);
      ctx.fillRect(-15, -5, 2, 5);
      ctx.fillRect(-11, -5, 1, 5);
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(-14, -5, 3, 1);
    } else if (p.heroId === 'charlie') {
      // Sun-Salve flame bottle
      ctx.fillStyle = '#070b0f';
      ctx.fillRect(-15, -3, 6, 7);
      ctx.fillRect(-13, -5, 3, 2);
      ctx.fillStyle = '#0f766e';
      ctx.fillRect(-14, -2, 4, 5);
      ctx.fillStyle = '#fb923c';
      ctx.fillRect(-14, 0, 4, 3);
      ctx.fillStyle = '#fef08a';
      ctx.fillRect(-13, -7, 2, 3);
    } else {
      // Renfro steel revolver barrel glint
      ctx.fillStyle = '#070b0f';
      ctx.fillRect(-16, -3, 7, 4);
      ctx.fillRect(-12, 0, 4, 4);
      ctx.fillStyle = '#78350f';
      ctx.fillRect(-11, 1, 2, 2);
      ctx.fillStyle = '#94a3b8';
      ctx.fillRect(-15, -2, 5, 2);
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(-15, -2, 2, 1);
    }

    // Held brass lantern on leading hand
    ctx.fillStyle = '#070b0f';
    ctx.fillRect(9, -5, 6, 8);
    ctx.fillStyle = p.lanternBright ? '#fef08a' : '#f59e0b';
    ctx.fillRect(10, -4, 4, 6);
    ctx.restore();
    ctx.globalAlpha = 1;

    // Subtle directional aim pip for ranged & lantern cone
    const ax = p.x + Math.cos(p.aimAngle || 0) * 26;
    const ay = p.y + Math.sin(p.aimAngle || 0) * 26;
    ctx.fillStyle = p.lanternBright ? 'rgba(253, 224, 71, 0.85)' : 'rgba(148, 163, 184, 0.6)';
    ctx.fillRect(ax - 2, ay - 2, 4, 4);
  }

  drawEnemy(ctx, en, player, timeSec) {
    const distToPlayer = Math.hypot(en.x - player.x, en.y - player.y);
    const litByLantern = player.lanternBright && distToPlayer < 175;
    const cloaked = en.shadowWeak && !litByLantern && en.revealedTimer <= 0;

    ctx.save();
    if (cloaked) ctx.globalAlpha = 0.34;

    ctx.fillStyle = 'rgba(0,0,0,0.4)';
    ctx.beginPath();
    ctx.ellipse(en.x, en.y + (en.isBoss ? 18 : 11), en.isBoss ? 18 : 10, en.isBoss ? 7 : 4, 0, 0, Math.PI * 2);
    ctx.fill();

    if (en.isBoss && en.phase >= 2) {
      this.drawBossPhaseAura(ctx, en, timeSec, cloaked ? 0.34 : 1);
    }

    const sprite = en.hurtFlash > 0
      ? (en.isBoss ? this.sprites.hurtBosses[en.id] : this.sprites.hurtEnemies[en.id])
      : (en.isBoss ? this.sprites.bosses[en.id] : this.sprites.enemies[en.id]);
    const bob = Math.sin(timeSec * 8 + en.x * 0.1) * 1.5;

    ctx.save();
    ctx.translate(en.x, en.y + bob);
    if (en.facingX < 0) ctx.scale(-1, 1);
    if (sprite) {
      ctx.drawImage(sprite, -sprite.width / 2, -sprite.height / 2);
    }
    ctx.restore();

    if (en.burnTimer > 0 || en.poisonTimer > 0) {
      const spread = en.isBoss ? 15 : 9;
      if (en.burnTimer > 0) {
        for (let i = 0; i < 3; i++) {
          const phase = (timeSec * 2.6 + i * 0.37 + (en.x % 7) * 0.1) % 1;
          const ex = Math.round(en.x + Math.sin(timeSec * 9 + i * 2.3) * spread);
          const ey = Math.round(en.y + 4 - phase * (en.isBoss ? 28 : 20));
          ctx.fillStyle = '#070b0f';
          ctx.fillRect(ex - 1, ey - 1, 4, 4);
          ctx.fillStyle = i === 1 ? '#fde047' : '#f97316';
          ctx.fillRect(ex, ey, 2, 2);
        }
      }
      if (en.poisonTimer > 0) {
        for (let i = 0; i < 3; i++) {
          const phase = (timeSec * 1.9 + i * 0.41 + (en.y % 7) * 0.1) % 1;
          const vx = Math.round(en.x + Math.cos(timeSec * 5.5 + i * 2.1) * spread);
          const vy = Math.round(en.y + 6 - phase * (en.isBoss ? 24 : 18));
          ctx.fillStyle = '#064e3b';
          ctx.fillRect(vx - 1, vy - 1, 5, 5);
          ctx.fillStyle = '#10b981';
          ctx.fillRect(vx, vy, 3, 3);
          ctx.fillStyle = '#a7f3d0';
          ctx.fillRect(vx, vy, 1, 1);
        }
      }
    }

    if (en.windupTimer > 0) {
      const pulse = Math.sin(timeSec * 28) * 2;
      ctx.strokeStyle = en.isBoss ? '#fb923c' : '#f43f5e';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(en.x, en.y + 4, en.radius + 6 + pulse, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#fde047';
      ctx.font = 'bold 12px monospace';
      ctx.textAlign = 'center';
      ctx.fillText('!', en.x, en.y - (en.isBoss ? 28 : 22));
    }

    if (en.isBoss && en.shielded) {
      ctx.strokeStyle = '#c084fc';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(en.x, en.y, en.radius + 8, 0, Math.PI * 2);
      ctx.stroke();
    }
    if (en.rootTimer > 0) {
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(en.x, en.y + 8, en.radius + 4, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Mini health bar for damaged normal enemies
    if (!en.isBoss && en.hp < en.maxHp) {
      const w = 24;
      ctx.fillStyle = '#020617';
      ctx.fillRect(en.x - w / 2, en.y - 22, w, 4);
      ctx.fillStyle = '#f43f5e';
      ctx.fillRect(en.x - w / 2, en.y - 22, w * Math.max(0, en.hp / en.maxHp), 4);
    }
    ctx.restore();
  }

  drawBossPhaseAura(ctx, en, timeSec, baseAlpha = 1) {
    const p3 = en.phase >= 3;
    const speed = p3 ? 6.5 : 4.0;
    const pulse = 0.5 + 0.5 * Math.sin(timeSec * speed);
    const r = (en.radius || 20) + 4 + pulse * (p3 ? 4 : 2.5);
    const cx = en.x;
    const cy = en.y + 6;
    const alphaMain = baseAlpha * ((p3 ? 0.55 : 0.36) + pulse * (p3 ? 0.3 : 0.22));
    const alphaSec = baseAlpha * ((p3 ? 0.42 : 0.25) + (1 - pulse) * 0.2);

    ctx.save();
    if (en.id === 'hollow_man') {
      // Amber-gold pulsing ring + orbiting ember specks
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = p3 ? 2 : 1.5;
      ctx.globalAlpha = alphaMain;
      ctx.beginPath();
      ctx.ellipse(cx, cy + 4, r + 2, (r + 2) * 0.56, 0, 0, Math.PI * 2);
      ctx.stroke();

      if (p3) {
        ctx.strokeStyle = '#f59e0b';
        ctx.lineWidth = 1.5;
        ctx.globalAlpha = alphaSec;
        ctx.beginPath();
        ctx.ellipse(cx, cy + 4, r + 7, (r + 7) * 0.56, 0, 0, Math.PI * 2);
        ctx.stroke();
      }

      const emberCount = p3 ? 8 : 4;
      for (let i = 0; i < emberCount; i++) {
        const ang = timeSec * (p3 ? 2.6 : 1.7) + (i * Math.PI * 2) / emberCount;
        const ex = cx + Math.cos(ang) * (r + (i % 2 === 0 ? 3 : 6));
        const ey = cy + 3 + Math.sin(ang) * (r + 3) * 0.52 - Math.abs(Math.sin(timeSec * 3 + i)) * (p3 ? 6 : 3);
        ctx.globalAlpha = baseAlpha * (0.55 + 0.4 * Math.sin(timeSec * 7 + i * 1.7));
        ctx.fillStyle = i % 2 === 0 ? '#fde68a' : '#f59e0b';
        ctx.fillRect(Math.round(ex) - 1, Math.round(ey) - 1, 2, 2);
      }
    } else if (en.id === 'elder_vance') {
      // Rotating cyan hex-ring (single in Phase 2, counter-rotating pair in Phase 3)
      const drawHex = (hx, hy, hr, rot, col, lw, alpha) => {
        ctx.strokeStyle = col;
        ctx.lineWidth = lw;
        ctx.globalAlpha = alpha;
        ctx.beginPath();
        for (let i = 0; i < 6; i++) {
          const a = rot + (i * Math.PI) / 3;
          const px = hx + Math.cos(a) * hr;
          const py = hy + Math.sin(a) * hr * 0.65;
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.stroke();
      };
      const rot = timeSec * (p3 ? 1.6 : 0.9);
      drawHex(cx, cy + 3, r + 3, rot, '#22d3ee', p3 ? 2 : 1.5, alphaMain);
      if (p3) {
        drawHex(cx, cy + 3, r + 8, -rot * 1.25, '#67e8f9', 1.25, alphaSec);
      }
    } else if (en.id === 'luther_monks') {
      // Fiery orange pulsing heat-ring
      ctx.strokeStyle = '#fb923c';
      ctx.lineWidth = p3 ? 2 : 1.5;
      ctx.globalAlpha = alphaMain;
      ctx.beginPath();
      ctx.ellipse(cx, cy + 4, r + 2, (r + 2) * 0.58, 0, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 1;
      ctx.globalAlpha = alphaSec;
      ctx.beginPath();
      ctx.ellipse(cx, cy + 4, r - 2, (r - 2) * 0.54, 0, 0, Math.PI * 2);
      ctx.stroke();

      if (p3) {
        ctx.strokeStyle = '#f97316';
        ctx.lineWidth = 1.5;
        ctx.globalAlpha = alphaMain * 0.85;
        ctx.beginPath();
        ctx.ellipse(cx, cy + 4, r + 7, (r + 7) * 0.6, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
    } else if (en.id === 'holwaki') {
      // Twin violet moon-rings orbiting at counter-angles (3rd outer crown ring in Phase 3)
      const tilt = timeSec * (p3 ? 1.9 : 1.1);
      ctx.strokeStyle = '#a855f7';
      ctx.lineWidth = p3 ? 2 : 1.5;
      ctx.globalAlpha = alphaMain;
      ctx.beginPath();
      ctx.ellipse(cx, cy, r + 3, (r + 3) * 0.56, tilt, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = '#c084fc';
      ctx.lineWidth = 1.5;
      ctx.globalAlpha = alphaSec;
      ctx.beginPath();
      ctx.ellipse(cx, cy, r + 5, (r + 5) * 0.56, -tilt * 0.85, 0, Math.PI * 2);
      ctx.stroke();

      if (p3) {
        ctx.strokeStyle = '#e9d5ff';
        ctx.lineWidth = 1.5;
        ctx.globalAlpha = baseAlpha * (0.45 + pulse * 0.35);
        ctx.beginPath();
        ctx.arc(cx, cy - 2, r + 8, 0, Math.PI * 2);
        ctx.stroke();
      }
    } else {
      ctx.strokeStyle = en.accent || '#fb7185';
      ctx.lineWidth = p3 ? 2 : 1.5;
      ctx.globalAlpha = alphaMain;
      ctx.beginPath();
      ctx.ellipse(cx, cy + 4, r + 2, (r + 2) * 0.58, 0, 0, Math.PI * 2);
      ctx.stroke();
      if (p3) {
        ctx.lineWidth = 1;
        ctx.globalAlpha = alphaSec;
        ctx.beginPath();
        ctx.ellipse(cx, cy + 4, r + 7, (r + 7) * 0.58, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  drawWeather(ctx, fireflies, act, timeSec) {
    const cw = this.canvas.width;
    const ch = this.canvas.height;

    if (act.weather === 'rain') {
      // Batched Act II rain into one path
      ctx.strokeStyle = 'rgba(148, 197, 255, 0.24)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let i = 0; i < 34; i++) {
        const rx = ((i * 89 + timeSec * 170) % (cw + 60)) - 30;
        const ry = ((i * 53 + timeSec * 360) % (ch + 40)) - 20;
        ctx.moveTo(rx, ry);
        ctx.lineTo(rx - 5, ry + 14);
      }
      ctx.stroke();
    } else if (act.weather === 'heat') {
      // Act III subtle horizontal heat-haze shimmer bands + rising embers
      ctx.fillStyle = '#fb923c';
      ctx.globalAlpha = 0.05;
      for (let i = 0; i < 6; i++) {
        const hy = ((i * 84 + timeSec * 14) % ch);
        const shift = Math.sin(timeSec * 3.2 + i * 1.4) * 28;
        ctx.fillRect(shift, hy, cw, 6);
      }
      ctx.globalAlpha = 0.26;
      for (let i = 0; i < 18; i++) {
        const hx = ((i * 71 + Math.sin(timeSec + i) * 18) % cw);
        const hy = ch - ((i * 47 + timeSec * 28) % ch);
        ctx.fillRect(hx, hy, 2, 2);
      }
      ctx.globalAlpha = 1;
    } else if (act.weather === 'spores') {
      // Act IV rising violet spores
      ctx.fillStyle = '#e879f9';
      for (let i = 0; i < 20; i++) {
        const sx = (i * 41 + Math.sin(timeSec * 1.1 + i) * 14 + cw) % cw;
        const sy = ch - ((i * 39 + timeSec * (18 + (i % 4) * 5)) % ch);
        ctx.globalAlpha = 0.22 + 0.2 * Math.sin(timeSec * 2.5 + i);
        ctx.fillRect(sx, sy, (i % 2) + 2, (i % 2) + 2);
      }
      ctx.globalAlpha = 1;
    } else {
      // Act I twilight mist drifts
      ctx.fillStyle = '#bbf7d0';
      ctx.globalAlpha = 0.04;
      for (let i = 0; i < 4; i++) {
        const mx = ((i * 210 + timeSec * 12) % (cw + 220)) - 220;
        const my = 70 + i * 110 + Math.sin(timeSec * 0.7 + i) * 10;
        ctx.fillRect(mx, my, 200, 14);
      }
      ctx.globalAlpha = 1;
    }

    ctx.fillStyle = act.id === 'the_staircase'
      ? '#c084fc'
      : act.id === 'footfalls_67'
        ? '#fb923c'
        : '#fde047';
    for (const f of fireflies) {
      const fx = f.x + Math.sin(timeSec * f.speed + f.phase) * 14;
      const fy = f.y + Math.cos(timeSec * f.speed * 0.8 + f.phase) * 10;
      ctx.globalAlpha = 0.35 + 0.45 * Math.sin(timeSec * 3.5 + f.phase);
      ctx.fillRect(fx, fy, 3, 3);
    }
    ctx.globalAlpha = 1;
  }

  bakePorchLightBase() {
    const pctx = this.porchLightBase.getContext('2d');
    const lw = this.porchLightBase.width;
    const lh = this.porchLightBase.height;
    pctx.setTransform(1, 0, 0, 1, 0, 0);
    pctx.globalCompositeOperation = 'source-over';
    pctx.clearRect(0, 0, lw, lh);
    pctx.fillStyle = 'rgba(7, 13, 16, 0.46)';
    pctx.fillRect(0, 0, lw, lh);

    // Pre-punch the 4 static porch cabin window, station & trail-gate lights in half-res space
    pctx.setTransform(0.5, 0, 0, 0.5, 0, 0);
    pctx.globalCompositeOperation = 'destination-out';
    pctx.drawImage(this.lightSoftDisc, 248 - 85, 72 - 85, 170, 170);
    pctx.drawImage(this.lightSoftDisc, 472 - 85, 72 - 85, 170, 170);
    pctx.drawImage(this.lightSoftDisc, 432 - 75, 368 - 75, 150, 150);
    pctx.drawImage(this.lightSoftDisc, 688 - 95, 256 - 95, 190, 190);
    pctx.setTransform(1, 0, 0, 1, 0, 0);
    pctx.globalCompositeOperation = 'source-over';
  }

  drawLighting(ctx, state, act, timeSec) {
    const lctx = this.lightCtx;
    const lw = this.lightCanvas.width;
    const lh = this.lightCanvas.height;
    const cw = this.canvas.width;
    const ch = this.canvas.height;

    lctx.setTransform(1, 0, 0, 1, 0, 0);
    lctx.globalCompositeOperation = 'source-over';
    lctx.clearRect(0, 0, lw, lh);

    if (state.flareFlash > 0) {
      lctx.globalAlpha = state.flareFlash * 0.45;
      lctx.fillStyle = '#fef9c3';
      lctx.fillRect(0, 0, lw, lh);
      lctx.globalAlpha = 1;
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(this.lightCanvas, 0, 0, cw, ch);
      ctx.imageSmoothingEnabled = false;
      return;
    }

    const isPorch = state.roomMap.roomType === 'porch';
    if (isPorch) {
      lctx.drawImage(this.porchLightBase, 0, 0);
      lctx.setTransform(0.5, 0, 0, 0.5, 0, 0);
    } else {
      lctx.setTransform(0.5, 0, 0, 0.5, 0, 0);
      lctx.fillStyle = state.modifiers.new_moon ? 'rgba(2, 4, 10, 0.92)' : act.palette.darkness;
      lctx.fillRect(0, 0, lw * 2, lh * 2);
    }

    lctx.globalCompositeOperation = 'destination-out';
    const p = state.player;
    const flicker = Math.sin(timeSec * 12) * 3;
    const baseRadius = (p.lanternBright ? 148 : 88) + p.lightBonus + flicker;

    // Player circular halo (pre-baked disc)
    lctx.drawImage(
      this.lightHaloDisc,
      p.x - baseRadius,
      p.y - baseRadius,
      baseRadius * 2,
      baseRadius * 2
    );

    // Directional Bright Lantern Cone (pre-baked rotated cone disc)
    if (p.lanternBright) {
      const coneLen = 215 + p.lightBonus;
      lctx.save();
      lctx.translate(p.x, p.y);
      lctx.rotate(p.aimAngle || 0);
      lctx.drawImage(this.lightConeDisc, -coneLen, -coneLen, coneLen * 2, coneLen * 2);
      lctx.restore();
    }

    // Campfire & Notes subtle warm punchouts
    if (!isPorch) {
      for (const item of state.pickups) {
        if (item.kind === 'campfire' || item.kind === 'note') {
          const r = item.kind === 'campfire' ? 95 : 42;
          lctx.drawImage(this.lightSoftDisc, item.x - r, item.y - r, r * 2, r * 2);
        }
      }
    }

    // Ground flare light pools
    for (const fl of state.flares || []) {
      const r = 96;
      lctx.drawImage(this.lightSoftDisc, fl.x - r, fl.y - r, r * 2, r * 2);
    }

    // Exit light
    if (!isPorch && state.roomCleared) {
      const ex = state.roomMap.exit.tx * TILE_SIZE + 16;
      const ey = state.roomMap.exit.ty * TILE_SIZE;
      lctx.drawImage(this.lightSoftDisc, ex - 70, ey - 70, 140, 140);
    }

    lctx.setTransform(1, 0, 0, 1, 0, 0);
    lctx.globalCompositeOperation = 'source-over';

    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(this.lightCanvas, 0, 0, cw, ch);
    ctx.imageSmoothingEnabled = false;

    // Warm Golden Lantern Bloom over the scene (pre-baked bloom discs)
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const bloomRadius = p.lanternBright ? 145 : 75;
    const bloomDisc = p.lanternBright ? this.bloomBrightDisc : this.bloomDimDisc;
    ctx.drawImage(bloomDisc, p.x - bloomRadius, p.y - bloomRadius, bloomRadius * 2, bloomRadius * 2);
    for (const fl of state.flares || []) {
      ctx.drawImage(this.bloomFlareDisc, fl.x - 70, fl.y - 70, 140, 140);
    }
    ctx.restore();
  }

  bakePorchCabinStatic(ctx) {
    // Cozy 16-bit Beaumont Cabin along y = 0..2, x = 5..18
    const cx = 5 * TILE_SIZE;
    const cw = 14 * TILE_SIZE;

    // Eave shadow cast onto cedar wall & side foundation
    ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
    ctx.fillRect(cx - 8, 45, cw + 16, 6);

    // Corrugated Tin Roof with standing seams & ridge cap
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(cx - 8, 5, cw + 16, 41);
    ctx.fillStyle = '#273549';
    ctx.fillRect(cx - 6, 7, cw + 12, 37);
    for (let rx = cx - 4; rx < cx + cw + 4; rx += 12) {
      ctx.fillStyle = '#334155';
      ctx.fillRect(rx, 8, 5, 36);
      ctx.fillStyle = '#475569';
      ctx.fillRect(rx + 1, 8, 2, 36);
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(rx + 5, 8, 1, 36);
    }
    // Tin roof horizontal ridge seams + galvanized rivets
    ctx.fillStyle = '#475569';
    ctx.fillRect(cx - 8, 12, cw + 16, 5);
    ctx.fillStyle = '#64748b';
    ctx.fillRect(cx - 8, 12, cw + 16, 2);
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(cx - 8, 17, cw + 16, 2);
    ctx.fillRect(cx - 8, 29, cw + 16, 2);
    ctx.fillStyle = '#94a3b8';
    for (let rx = cx; rx < cx + cw; rx += 24) {
      ctx.fillRect(rx, 14, 2, 2);
      ctx.fillRect(rx + 12, 27, 2, 2);
    }
    // Eave drip edge
    ctx.fillStyle = '#64748b';
    ctx.fillRect(cx - 8, 43, cw + 16, 3);

    // River-Stone Chimney + Stepped Stone Chimney Cap
    const chx = cx + 32;
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(chx, 6, 26, 39);
    const stoneColors = ['#475569', '#64748b', '#334155', '#52525b'];
    for (let sy = 8; sy < 42; sy += 7) {
      const off = ((sy / 7) | 0) % 2 === 0 ? 0 : 6;
      for (let sx = 0; sx < 24; sx += 11) {
        const w = Math.min(9, 24 - sx);
        ctx.fillStyle = stoneColors[((sx + sy) / 7 | 0) & 3];
        ctx.fillRect(chx + 1 + ((sx + off) % 18), sy, Math.min(w, 10), 5);
      }
    }
    // Stepped stone chimney cap & flue rim
    ctx.fillStyle = '#334155';
    ctx.fillRect(chx - 3, 4, 32, 5);
    ctx.fillStyle = '#94a3b8';
    ctx.fillRect(chx - 2, 3, 30, 2);
    ctx.fillStyle = '#090d16';
    ctx.fillRect(chx + 5, 1, 16, 3);

    // Cedar Clapboard Cabin Wall
    ctx.fillStyle = '#4a311e';
    ctx.fillRect(cx, 46, cw, 50);
    for (let py = 48; py < 96; py += 8) {
      ctx.fillStyle = '#5c3c24';
      ctx.fillRect(cx, py, cw, 2);
      ctx.fillStyle = '#3b2516';
      ctx.fillRect(cx, py + 6, cw, 2);
    }
    // Stone foundation skirting
    ctx.fillStyle = '#334155';
    ctx.fillRect(cx, 92, cw, 4);

    // Paneled Wooden Cabin Door + Brass Latch
    ctx.fillStyle = '#1c1008';
    ctx.fillRect(cx + 204, 50, 32, 46);
    ctx.fillStyle = '#291a0f';
    ctx.fillRect(cx + 206, 52, 28, 44);
    ctx.fillStyle = '#3b2516';
    ctx.fillRect(cx + 209, 55, 10, 16);
    ctx.fillRect(cx + 221, 55, 10, 16);
    ctx.fillRect(cx + 209, 75, 10, 15);
    ctx.fillRect(cx + 221, 75, 10, 15);
    ctx.fillStyle = '#f59e0b';
    ctx.fillRect(cx + 228, 72, 3, 4);

    // Brass Wall Sconces flanking the cabin door (static brass housings)
    for (const sx of [cx + 193, cx + 242]) {
      ctx.fillStyle = '#78350f';
      ctx.fillRect(sx, 60, 7, 11);
      ctx.fillStyle = '#d97706';
      ctx.fillRect(sx + 1, 59, 5, 3);
      ctx.fillRect(sx + 1, 69, 5, 2);
    }

    // Window outer frames & sills
    for (const wx of [cx + 76, cx + 300]) {
      ctx.fillStyle = '#1e1b18';
      ctx.fillRect(wx - 2, 56, 36, 26);
      ctx.fillStyle = '#784826';
      ctx.fillRect(wx - 4, 80, 40, 4);
    }

    // Porch Columns supporting the cabin overhang & Porch Railings on outer wings
    const colPositions = [cx + 4, cx + 114, cx + 184, cx + 252, cx + 340, cx + cw - 12];
    for (const px of colPositions) {
      ctx.fillStyle = '#29180d';
      ctx.fillRect(px, 44, 8, 52);
      ctx.fillStyle = '#6b4226';
      ctx.fillRect(px + 2, 46, 4, 48);
      ctx.fillStyle = '#854d27';
      ctx.fillRect(px - 1, 44, 10, 4);
      ctx.fillRect(px - 1, 91, 10, 5);
    }

    // Front Porch Railings & Balusters on outer porch flanks (y=6 front edge, x=5..9 & x=14..18)
    const drawRailingSpan = (rx0, rx1) => {
      const py = 6 * TILE_SIZE + 25;
      ctx.fillStyle = '#29180d';
      ctx.fillRect(rx0, py - 2, rx1 - rx0, 6);
      ctx.fillStyle = '#784826';
      ctx.fillRect(rx0, py - 1, rx1 - rx0, 3);
      for (let bx = rx0 + 8; bx < rx1 - 6; bx += 12) {
        ctx.fillStyle = '#4a311e';
        ctx.fillRect(bx, py + 3, 3, 5);
      }
      // Corner newel posts
      for (const nx of [rx0, rx1 - 7]) {
        ctx.fillStyle = '#3b2313';
        ctx.fillRect(nx, py - 6, 7, 14);
        ctx.fillStyle = '#92400e';
        ctx.fillRect(nx + 1, py - 5, 5, 3);
      }
    };
    drawRailingSpan(5 * TILE_SIZE + 2, 10 * TILE_SIZE - 4);
    drawRailingSpan(14 * TILE_SIZE + 4, 19 * TILE_SIZE - 2);

    // Carved Cedar Porch Steps (tx = 11..12, ty = 7)
    const stX = 11 * TILE_SIZE;
    const stY = 7 * TILE_SIZE;
    const stW = 2 * TILE_SIZE;
    ctx.fillStyle = '#1c1008';
    ctx.fillRect(stX - 2, stY, stW + 4, TILE_SIZE);
    for (let s = 0; s < 4; s++) {
      const sy = stY + s * 8;
      ctx.fillStyle = '#784826';
      ctx.fillRect(stX + s, sy, stW - s * 2, 5);
      ctx.fillStyle = '#a16207';
      ctx.fillRect(stX + s + 1, sy, stW - s * 2 - 2, 2);
      ctx.fillStyle = '#29180d';
      ctx.fillRect(stX + s, sy + 5, stW - s * 2, 3);
    }
    // Step cheek newel caps
    ctx.fillStyle = '#4a311e';
    ctx.fillRect(stX - 4, stY - 2, 6, TILE_SIZE);
    ctx.fillRect(stX + stW - 2, stY - 2, 6, TILE_SIZE);

    // Creek Fishing Dock Pilings & Mooring Rope (tx = 6..8, ty = 13)
    const dockX = 6 * TILE_SIZE;
    const dockY = 13 * TILE_SIZE;
    const dockW = 3 * TILE_SIZE;
    const pilings = [
      [dockX + 2, dockY - 3],
      [dockX + dockW - 9, dockY - 3],
      [dockX + 2, dockY + TILE_SIZE - 6],
      [dockX + dockW - 9, dockY + TILE_SIZE - 6],
    ];
    for (let i = 0; i < pilings.length; i++) {
      const [px, py] = pilings[i];
      ctx.fillStyle = '#1c1008';
      ctx.fillRect(px, py, 7, 12);
      ctx.fillStyle = '#5c3c24';
      ctx.fillRect(px + 1, py + 1, 4, 8);
      ctx.fillStyle = '#784826';
      ctx.fillRect(px + 1, py, 5, 2);
      ctx.fillStyle = '#15803d';
      ctx.fillRect(px, py + 9, 7, 3);
      if (i === 3) {
        // Coiled dock mooring rope
        ctx.fillStyle = '#d97706';
        ctx.fillRect(px + 1, py + 4, 5, 3);
        ctx.fillStyle = '#fde68a';
        ctx.fillRect(px + 2, py + 4, 2, 1);
      }
    }

    // Lush Creekside Cattails along Ogeechee Creek banks
    const cattails = [
      [2 * TILE_SIZE + 8, 12 * TILE_SIZE + 14],
      [2 * TILE_SIZE + 18, 12 * TILE_SIZE + 18],
      [5 * TILE_SIZE + 6, 12 * TILE_SIZE + 16],
      [9 * TILE_SIZE + 12, 12 * TILE_SIZE + 15],
      [10 * TILE_SIZE + 16, 12 * TILE_SIZE + 20],
    ];
    for (const [bx, by] of cattails) {
      ctx.fillStyle = '#15803d';
      ctx.fillRect(bx - 3, by + 4, 2, 12);
      ctx.fillRect(bx + 3, by + 5, 2, 11);
      ctx.fillStyle = '#22c55e';
      ctx.fillRect(bx, by, 2, 16);
      ctx.fillStyle = '#5c2d12';
      ctx.fillRect(bx - 1, by - 5, 4, 7);
      ctx.fillStyle = '#78350f';
      ctx.fillRect(bx, by - 4, 2, 5);
    }
  }

  drawPorchCabinDynamic(ctx, timeSec) {
    const cx = 5 * TILE_SIZE;
    // 3 smoothly drifting, fading pixel woodsmoke puffs rising from stone chimney
    for (let i = 0; i < 3; i++) {
      const life = (timeSec * 0.42 + i / 3) % 1;
      const fade = Math.sin(life * Math.PI);
      const px = Math.round(cx + 42 + life * 11 + Math.sin(timeSec * 2.1 + i * 2.1) * 2.5);
      const py = Math.round(3 - life * 8);
      ctx.globalAlpha = 0.42 * fade;
      ctx.fillStyle = '#cbd5e1';
      ctx.fillRect(px - 3, py, 7, 4);
      ctx.fillStyle = '#e2e8f0';
      ctx.fillRect(px - 1, py - 1, 5, 3);
    }
    ctx.globalAlpha = 1;

    // Warm flickering amber threshold glow spilling beneath cabin front door
    const doorFlicker = 0.72 + 0.28 * Math.sin(timeSec * 7.8 + 0.7);
    ctx.globalAlpha = 0.16 * doorFlicker;
    ctx.fillStyle = '#f59e0b';
    ctx.fillRect(cx + 200, 96, 40, 11);
    ctx.globalAlpha = 0.28 * doorFlicker;
    ctx.fillStyle = '#fbbf24';
    ctx.fillRect(cx + 204, 95, 32, 7);
    ctx.globalAlpha = 0.55 * doorFlicker;
    ctx.fillStyle = '#fde047';
    ctx.fillRect(cx + 207, 94, 26, 3);
    ctx.globalAlpha = 0.75 * doorFlicker;
    ctx.fillStyle = '#fef9c3';
    ctx.fillRect(cx + 210, 94, 20, 1);
    ctx.globalAlpha = 1;

    // Flickering brass sconces flanking cabin door
    const sconceFlicker = 0.78 + 0.22 * Math.sin(timeSec * 9.5);
    ctx.globalAlpha = sconceFlicker;
    for (const sx of [cx + 195, cx + 244]) {
      ctx.fillStyle = '#fb923c';
      ctx.fillRect(sx - 1, 62, 5, 6);
      ctx.fillStyle = '#fef08a';
      ctx.fillRect(sx, 63, 3, 4);
    }

    // Warm glowing cabin windows
    const flicker = 0.85 + 0.15 * Math.sin(timeSec * 6);
    for (const wx of [cx + 76, cx + 300]) {
      ctx.globalAlpha = flicker;
      ctx.fillStyle = '#fde047';
      ctx.fillRect(wx + 2, 60, 28, 18);
      ctx.fillStyle = '#fef9c3';
      ctx.fillRect(wx + 5, 62, 8, 6);
      ctx.globalAlpha = 1;
      ctx.fillStyle = '#4a311e';
      ctx.fillRect(wx + 15, 60, 2, 18);
      ctx.fillRect(wx + 2, 68, 28, 2);
    }
  }

  drawPorchStation(ctx, st, timeSec) {
    const sx = (st.tx + 0.5) * TILE_SIZE;
    const sy = (st.ty + 0.5) * TILE_SIZE;
    if (st.id === 'grit_workbench') {
      // Heavy oak workbench with iron anvil, bench vise, oil flask & hammer
      ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
      ctx.fillRect(sx - 18, sy + 6, 36, 5);
      ctx.fillStyle = '#3b2313';
      ctx.fillRect(sx - 17, sy - 6, 34, 15);
      ctx.fillStyle = '#784826';
      ctx.fillRect(sx - 18, sy - 9, 36, 7);
      ctx.fillStyle = '#a16207';
      ctx.fillRect(sx - 17, sy - 9, 34, 2);
      // Iron anvil
      ctx.fillStyle = '#334155';
      ctx.fillRect(sx - 12, sy - 14, 10, 6);
      ctx.fillStyle = '#94a3b8';
      ctx.fillRect(sx - 14, sy - 15, 13, 3);
      ctx.fillStyle = '#e2e8f0';
      ctx.fillRect(sx - 12, sy - 15, 8, 1);
      // Glowing brass oil tank + hammer
      ctx.fillStyle = '#d97706';
      ctx.fillRect(sx + 5, sy - 15, 7, 8);
      ctx.fillStyle = '#fde047';
      ctx.fillRect(sx + 7, sy - 17, 3, 3);
      ctx.fillStyle = '#cbd5e1';
      ctx.fillRect(sx - 1, sy - 12, 4, 2);
    } else if (st.id === 'casebook_desk') {
      // Mahogany writing desk with open inked Casebook, quill & brass lamp
      ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
      ctx.fillRect(sx - 17, sy + 6, 34, 5);
      ctx.fillStyle = '#3b1e0d';
      ctx.fillRect(sx - 16, sy - 7, 32, 16);
      ctx.fillStyle = '#5c2d12';
      ctx.fillRect(sx - 17, sy - 10, 34, 6);
      ctx.fillStyle = '#f59e0b';
      ctx.fillRect(sx - 9, sy + 1, 3, 2);
      ctx.fillRect(sx + 6, sy + 1, 3, 2);
      // Open Casebook pages + red bookmark ribbon
      ctx.fillStyle = '#78350f';
      ctx.fillRect(sx - 12, sy - 14, 16, 10);
      ctx.fillStyle = '#fef3c7';
      ctx.fillRect(sx - 11, sy - 13, 6, 8);
      ctx.fillRect(sx - 3, sy - 13, 6, 8);
      ctx.fillStyle = '#b45309';
      ctx.fillRect(sx - 10, sy - 11, 4, 1);
      ctx.fillRect(sx - 10, sy - 8, 4, 1);
      ctx.fillStyle = '#ef4444';
      ctx.fillRect(sx - 4, sy - 6, 2, 4);
      // Brass desk lamp & quill
      ctx.fillStyle = '#fde047';
      ctx.fillRect(sx + 7, sy - 15, 5, 6);
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(sx + 3, sy - 16, 2, 4);
    } else if (st.id === 'moon_pedestal') {
      // Carved slate moon-altar pedestal with crescent inlay & levitating moon orb
      const hover = Math.sin(timeSec * 3.2) * 2;
      ctx.fillStyle = 'rgba(0, 0, 0, 0.4)';
      ctx.fillRect(sx - 14, sy + 6, 28, 6);
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(sx - 13, sy + 3, 26, 7);
      ctx.fillStyle = '#334155';
      ctx.fillRect(sx - 10, sy - 7, 20, 12);
      ctx.fillStyle = '#475569';
      ctx.fillRect(sx - 12, sy - 9, 24, 4);
      // Silver crescent relief
      ctx.fillStyle = '#bae6fd';
      ctx.fillRect(sx - 3, sy - 3, 6, 5);
      ctx.fillStyle = '#334155';
      ctx.fillRect(sx - 1, sy - 2, 4, 3);
      // Levitating moon orb
      ctx.fillStyle = '#38bdf8';
      ctx.beginPath();
      ctx.arc(sx, sy - 15 + hover, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#e0f2fe';
      ctx.fillRect(sx - 2, sy - 17 + hover, 3, 3);
    } else if (st.id === 'roster_bench') {
      // Slatted cedar bench with Deputy hat / field satchel
      ctx.fillStyle = 'rgba(0, 0, 0, 0.32)';
      ctx.fillRect(sx - 20, sy + 7, 40, 4);
      ctx.fillStyle = '#3b2313';
      ctx.fillRect(sx - 18, sy + 5, 4, 6);
      ctx.fillRect(sx + 14, sy + 5, 4, 6);
      ctx.fillStyle = '#6b4226';
      ctx.fillRect(sx - 21, sy - 5, 42, 10);
      ctx.fillStyle = '#854d27';
      ctx.fillRect(sx - 20, sy - 4, 40, 3);
      ctx.fillRect(sx - 20, sy + 1, 40, 3);
      // Spare field hat resting on bench
      ctx.fillStyle = '#3b2618';
      ctx.fillRect(sx + 6, sy - 8, 10, 3);
      ctx.fillStyle = '#6b4c2a';
      ctx.fillRect(sx + 8, sy - 10, 6, 3);
    } else if (st.id === 'swamp_gate') {
      // Timber trail signpost & swaying hanging brass lantern
      ctx.fillStyle = '#29180d';
      ctx.fillRect(sx - 6, sy - 26, 6, 30);
      ctx.fillStyle = '#6b4226';
      ctx.fillRect(sx - 5, sy - 25, 3, 28);
      ctx.fillRect(sx - 4, sy - 22, 14, 5);
      ctx.fillStyle = '#fde68a';
      ctx.fillRect(sx - 2, sy - 20, 8, 2);
      ctx.globalAlpha = 0.72 + 0.28 * Math.sin(timeSec * 4);
      ctx.fillStyle = '#fde047';
      ctx.fillRect(sx + 6, sy - 17, 6, 7);
      ctx.globalAlpha = 1;
    }
  }

  drawPorchCompanion(ctx, heroId, idx, timeSec) {
    const sprite = this.sprites.heroes[heroId];
    if (!sprite) return;
    const cx = 6.2 * TILE_SIZE + idx * 24;
    const cy = 5.4 * TILE_SIZE;
    const bob = Math.sin(timeSec * 3 + idx) * 1.2;
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.beginPath();
    ctx.ellipse(cx, cy + 12, 9, 4, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.drawImage(sprite, cx - sprite.width / 2, cy - sprite.height / 2 - 2 + bob);
  }
}

function gFillBand(ctx, x, y, w) {
  ctx.fillRect(x, y, w, 2);
  ctx.fillRect(x, y + 11, w, 2);
}

function gFillRings(ctx, x, y) {
  ctx.fillRect(x, y, 3, 5);
  ctx.fillStyle = '#92400e';
  ctx.fillRect(x + 1, y + 2, 1, 1);
  ctx.fillStyle = '#fde68a';
}

function gEllipse(ctx, x, y, rx, ry) {
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
}
