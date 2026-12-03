// Crownfall: Chess Roguelike — Turn-based rule-bending chess roguelike for DashBlox.
import {
  requireSession,
  recordWorldPlayed,
  addCoins,
  awardXp,
  checkAutoBadges,
  updateChallengeProgress,
} from '../auth.js';
import { submitLeaderboardScore } from '../supabase.js';
import { sfx, hapticPattern } from '../core/audio.js';
import { flashEdgeVignette, burstConfetti } from '../core/vfx2d.js';

const session = requireSession();
if (!session) throw new Error('Session required');
recordWorldPlayed(session.username, 'crownfall', 'Crownfall: Chess Roguelike', 'crownfall.html');

const $ = (id) => document.getElementById(id);

const PIECE_GLYPHS = {
  ally: { K: '♔', Q: '♕', R: '♖', B: '♗', N: '♘', P: '♙' },
  enemy: { K: '♚', Q: '♛', R: '♜', B: '♝', N: '♞', P: '♟' },
};

const PIECE_NAMES = { K: 'King', Q: 'Queen', R: 'Rook', B: 'Bishop', N: 'Knight', P: 'Pawn' };
const PIECE_BASE_VALUE = { P: 80, N: 120, B: 120, R: 150, Q: 220, K: 300 };

const RELIC_POOL = [
  { id: 'chain_strike', name: 'Chain Strike', rarity: 'royal', desc: 'Your first capture each turn grants +1 bonus move & +0.4× Mult.' },
  { id: 'royal_leap', name: 'Royal Leap', rarity: 'common', desc: 'Your Pawns can step 1 square diagonally forward. (+0.3× Mult)' },
  { id: 'ricochet_rook', name: 'Bastion Rook', rarity: 'rare', desc: 'Rooks gain a 1-hit Shield after capturing. (+0.4× Mult)' },
  { id: 'phantom_knight', name: 'Phantom Knight', rarity: 'rare', desc: 'Knights leave a Purple Trap tile on their departure square.' },
  { id: 'midas_crown', name: 'Midas Crown', rarity: 'royal', desc: 'Every capture grants +2 extra Gold and +60 Base Chips.' },
  { id: 'sniper_bishop', name: 'Phantom Bishop', rarity: 'rare', desc: 'Bishops can pass through friendly pieces. (+0.4× Mult)' },
  { id: 'glass_cannon', name: 'Golden Gambit', rarity: 'royal', desc: '×1.5 total Score Mult & +1 Gold per capture.' },
  { id: 'vampiric_queen', name: 'Queen’s Decree', rarity: 'royal', desc: 'Queen captures add a free Pawn to your Reserve.' },
  { id: 'frost_nova', name: 'Frost Nova', rarity: 'rare', desc: 'Capturing freezes adjacent enemy pieces for 1 turn.' },
  { id: 'castling_blitz', name: 'Castling Blitz', rarity: 'common', desc: 'Deploying from Reserve does not end your turn.' },
  { id: 'kings_wrath', name: 'King’s Wrath', rarity: 'rare', desc: 'Your King can move up to 2 squares orthogonally or diagonally.' },
  { id: 'bounty_hunter', name: 'Bounty Hunter', rarity: 'common', desc: 'Clearing a stage grants +4 bonus Gold & +40 Base Chips.' },
];

const STAGE_DEFS = [
  { stage: 1, name: 'Stage 1: Outer Courtyard', size: 5, turns: 11, enemies: [['P', 1, 1], ['P', 1, 3], ['N', 0, 2]] },
  { stage: 2, name: 'Stage 2: Iron Watchtower', size: 5, turns: 12, enemies: [['P', 1, 0], ['P', 1, 2], ['P', 1, 4], ['B', 0, 1], ['R', 0, 3]] },
  { stage: 3, name: 'Stage 3 Boss: The Iron Bastion', size: 6, turns: 14, boss: true, enemies: [['R', 0, 1, 2], ['R', 0, 4, 2], ['B', 1, 2], ['P', 1, 0], ['P', 1, 3], ['P', 1, 5]] },
  { stage: 4, name: 'Stage 4: Obsidian Cloister', size: 6, turns: 14, enemies: [['N', 0, 1], ['N', 0, 4], ['B', 0, 2], ['Q', 0, 3], ['P', 1, 1], ['P', 1, 4]] },
  { stage: 5, name: 'Stage 5: Crimson Vanguard', size: 7, turns: 15, enemies: [['R', 0, 0], ['R', 0, 6], ['N', 0, 2], ['B', 0, 4], ['Q', 0, 3], ['P', 1, 1], ['P', 1, 3], ['P', 1, 5]] },
  { stage: 6, name: 'Final Boss: The Void Monarch', size: 7, turns: 16, boss: true, enemies: [['K', 0, 3, 3], ['Q', 0, 2], ['R', 0, 0], ['R', 0, 6], ['N', 1, 1], ['B', 1, 5], ['P', 1, 3]] },
];

const bestKey = `bv_crownfall_best_${session.username}`;
let bestScore = Number(localStorage.getItem(bestKey)) || 0;

const run = {
  stageIdx: 0,
  size: 5,
  board: [],
  tiles: [],
  voidRings: 0,
  turnsLeft: 12,
  gold: 5,
  score: 0,
  totalDb: 0,
  bonusBase: 0,
  bonusMult: 1.0,
  lastCaptureLabel: 'Ready',
  persistentTiles: [],
  relics: [],
  reserve: ['P', 'N'],
  army: ['K', 'N', 'B', 'P', 'P'],
  selected: null,
  selectedReserveIdx: null,
  bonusMoveUsed: false,
  actionsLeft: 1,
  wheelUsed: false,
  busy: false,
  phase: 'start',
};

function hasRelic(id) {
  return run.relics.some((r) => r.id === id);
}

function logBattle(msg) {
  const log = $('cf-log');
  if (!log) return;
  const row = document.createElement('div');
  row.textContent = msg;
  log.prepend(row);
  while (log.children.length > 30) log.removeChild(log.lastChild);
}

function inBounds(r, c) {
  return r >= 0 && r < run.size && c >= 0 && c < run.size;
}

function isVoid(r, c) {
  return run.tiles[r]?.[c] === 'void';
}

function isEdgeRing(r, c, ring) {
  return r === ring || c === ring || r === run.size - 1 - ring || c === run.size - 1 - ring;
}

function createStage(idx) {
  const def = STAGE_DEFS[idx];
  run.stageIdx = idx;
  run.size = def.size;
  run.turnsLeft = def.turns;
  run.voidRings = 0;
  run.selected = null;
  run.selectedReserveIdx = null;
  run.bonusMoveUsed = false;
  run.actionsLeft = 1;
  run.wheelUsed = false;
  run.busy = false;
  run.phase = 'play';

  run.board = Array.from({ length: def.size }, () => Array(def.size).fill(null));
  run.tiles = Array.from({ length: def.size }, () => Array(def.size).fill(null));

  // Sprinkle special tiles on middle rows + persistent shop enchantments
  const midR = Math.floor(def.size / 2);
  run.tiles[midR][0] = 'gold';
  run.tiles[midR][def.size - 1] = 'gold';
  if (def.size >= 6) run.tiles[midR][Math.floor(def.size / 2)] = 'shield';
  for (const [tr, tc, tKind] of run.persistentTiles) {
    if (inBounds(tr, tc)) run.tiles[tr][tc] = tKind;
  }

  // Place enemies
  for (const [type, r, c, hp = 1] of def.enemies) {
    if (inBounds(r, c)) {
      run.board[r][c] = {
        team: 'enemy',
        type,
        hp,
        maxHp: hp,
        boss: !!def.boss && (hp > 1 || type === 'K'),
        frozen: 0,
        shield: 0,
      };
    }
  }

  // Place player army on bottom 2 rows
  const spots = [];
  for (let c = 0; c < def.size; c++) spots.push([def.size - 1, c]);
  for (let c = 0; c < def.size; c++) spots.push([def.size - 2, c]);
  const centerIdx = Math.floor(def.size / 2);
  const ordered = [
    [def.size - 1, centerIdx],
    ...spots.filter(([r, c]) => !(r === def.size - 1 && c === centerIdx)),
  ];
  run.army.slice(0, ordered.length).forEach((type, i) => {
    const [r, c] = ordered[i];
    run.board[r][c] = { team: 'ally', type, hp: 1, maxHp: 1, frozen: 0, shield: 0 };
  });

  logBattle(`Entered ${def.name}. Capture all enemies!`);
  renderAll();
}

function getValidMoves(r, c) {
  const p = run.board[r]?.[c];
  if (!p || p.frozen > 0) return [];
  const moves = [];
  const addSlide = (dr, dc, maxSteps = run.size, pierceAllies = false) => {
    for (let step = 1; step <= maxSteps; step++) {
      const nr = r + dr * step;
      const nc = c + dc * step;
      if (!inBounds(nr, nc) || isVoid(nr, nc)) break;
      const t = run.board[nr][nc];
      if (!t) {
        moves.push([nr, nc]);
      } else if (t.team !== p.team) {
        moves.push([nr, nc]);
        break;
      } else {
        if (!pierceAllies) break;
      }
    }
  };

  if (p.type === 'P') {
    const dir = p.team === 'ally' ? -1 : 1;
    if (inBounds(r + dir, c) && !isVoid(r + dir, c) && !run.board[r + dir][c]) {
      moves.push([r + dir, c]);
    }
    for (const dc of [-1, 1]) {
      const nr = r + dir;
      const nc = c + dc;
      if (!inBounds(nr, nc) || isVoid(nr, nc)) continue;
      const t = run.board[nr][nc];
      if (t && t.team !== p.team) moves.push([nr, nc]);
      else if (!t && p.team === 'ally' && hasRelic('royal_leap')) moves.push([nr, nc]);
    }
  } else if (p.type === 'N') {
    for (const [dr, dc] of [[-2, -1], [-2, 1], [-1, -2], [-1, 2], [1, -2], [1, 2], [2, -1], [2, 1]]) {
      const nr = r + dr;
      const nc = c + dc;
      if (!inBounds(nr, nc) || isVoid(nr, nc)) continue;
      const t = run.board[nr][nc];
      if (!t || t.team !== p.team) moves.push([nr, nc]);
    }
  } else if (p.type === 'B') {
    const pierce = p.team === 'ally' && hasRelic('sniper_bishop');
    for (const [dr, dc] of [[-1, -1], [-1, 1], [1, -1], [1, 1]]) addSlide(dr, dc, run.size, pierce);
  } else if (p.type === 'R') {
    for (const [dr, dc] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) addSlide(dr, dc, run.size, false);
  } else if (p.type === 'Q') {
    for (const [dr, dc] of [[-1, -1], [-1, 1], [1, -1], [1, 1], [-1, 0], [1, 0], [0, -1], [0, 1]]) addSlide(dr, dc, run.size, false);
  } else if (p.type === 'K') {
    const range = p.team === 'ally' && hasRelic('kings_wrath') ? 2 : 1;
    for (const [dr, dc] of [[-1, -1], [-1, 1], [1, -1], [1, 1], [-1, 0], [1, 0], [0, -1], [0, 1]]) addSlide(dr, dc, range, false);
  }
  return moves;
}

function getDropSquares() {
  const drops = [];
  for (let r = run.size - 2; r < run.size; r++) {
    for (let c = 0; c < run.size; c++) {
      if (!isVoid(r, c) && !run.board[r][c]) drops.push([r, c]);
    }
  }
  return drops;
}

function countTeam(team) {
  let n = 0;
  for (let r = 0; r < run.size; r++) {
    for (let c = 0; c < run.size; c++) {
      if (run.board[r]?.[c]?.team === team) n++;
    }
  }
  return n;
}

function getEffectiveMult() {
  let m = run.bonusMult;
  if (hasRelic('chain_strike')) m += 0.4;
  if (hasRelic('royal_leap')) m += 0.3;
  if (hasRelic('ricochet_rook')) m += 0.4;
  if (hasRelic('sniper_bishop')) m += 0.4;
  if (hasRelic('glass_cannon')) m *= 1.5;
  return Number(m.toFixed(2));
}

function awardScore(basePts) {
  const mult = getEffectiveMult();
  const total = Math.round((basePts + run.bonusBase) * mult);
  run.score += total;
  run.lastCaptureLabel = `${basePts + run.bonusBase} × ${mult} = +${total}`;
  if (run.score > bestScore) {
    bestScore = run.score;
    localStorage.setItem(bestKey, String(bestScore));
  }
  return total;
}

function executeMove(sr, sc, tr, tc) {
  const mover = run.board[sr][sc];
  const target = run.board[tr][tc];
  let captured = false;

  if (mover.team === 'ally' && mover.type === 'N' && hasRelic('phantom_knight')) {
    run.tiles[sr][sc] = 'trap';
  }

  if (target && target.team !== mover.team) {
    if (target.shield > 0) {
      target.shield = 0;
      sfx.hit();
      logBattle(`${PIECE_NAMES[target.type]}'s Shield blocked the strike!`);
    } else if (target.hp > 1) {
      target.hp -= 1;
      sfx.hit();
      logBattle(`Damaged ${PIECE_NAMES[target.type]} (${target.hp} HP left)!`);
    } else {
      captured = true;
      run.board[tr][tc] = mover;
      run.board[sr][sc] = null;
      sfx.coin();
    }
  } else {
    run.board[tr][tc] = mover;
    run.board[sr][sc] = null;
    sfx.click();
  }

  // Tile effects
  const tile = run.tiles[tr][tc];
  if (mover.team === 'ally' && tile === 'gold') {
    run.gold += 3;
    run.tiles[tr][tc] = null;
    logBattle('Stepped on Gold Tile: +3 Gold!');
  } else if (tile === 'shield' && run.board[tr][tc] === mover) {
    mover.shield = 1;
    run.tiles[tr][tc] = null;
  } else if (mover.team === 'enemy' && tile === 'trap' && run.board[tr][tc] === mover) {
    mover.frozen = 1;
    run.tiles[tr][tc] = null;
    logBattle(`Trap froze enemy ${PIECE_NAMES[mover.type]}!`);
  }

  // Promotion
  if (mover.type === 'P' && run.board[tr][tc] === mover) {
    if ((mover.team === 'ally' && tr === 0) || (mover.team === 'enemy' && tr === run.size - 1)) {
      mover.type = 'Q';
      logBattle(`${mover.team === 'ally' ? 'Your' : 'Enemy'} Pawn promoted to Queen!`);
    }
  }

  if (captured && mover.team === 'ally') {
    let goldGain = 2;
    let baseGain = (PIECE_BASE_VALUE[target.type] || 100) + run.stageIdx * 30;
    if (hasRelic('midas_crown')) { goldGain += 2; baseGain += 60; }
    if (hasRelic('glass_cannon')) { goldGain += 1; }
    run.gold += goldGain;
    const scoreGain = awardScore(baseGain);
    if (mover.type === 'R' && hasRelic('ricochet_rook')) mover.shield = 1;
    if (mover.type === 'Q' && hasRelic('vampiric_queen') && run.reserve.length < 4) {
      run.reserve.push('P');
      logBattle('Queen’s Decree added a Pawn to Reserve!');
    }
    if (hasRelic('frost_nova')) {
      for (const [dr, dc] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
        const adj = run.board[tr + dr]?.[tc + dc];
        if (adj && adj.team === 'enemy') adj.frozen = 1;
      }
    }
    if (hasRelic('chain_strike') && !run.bonusMoveUsed) {
      run.bonusMoveUsed = true;
      run.actionsLeft += 1;
      logBattle('Chain Strike! +1 bonus move this turn.');
    }
    logBattle(`Captured ${PIECE_NAMES[target.type]} (+${goldGain}g, +${scoreGain} pts)`);
  }

  if (countTeam('enemy') === 0) {
    handleStageClear();
    return;
  }

  if (mover.team === 'ally') {
    run.actionsLeft -= 1;
    run.selected = null;
    renderAll();
    if (run.actionsLeft <= 0) {
      setTimeout(runEnemyTurn, 240);
    }
  }
}

function runEnemyTurn() {
  if (run.phase !== 'play') return;
  run.busy = true;
  const enemies = [];
  for (let r = 0; r < run.size; r++) {
    for (let c = 0; c < run.size; c++) {
      const p = run.board[r][c];
      if (p?.team === 'enemy') enemies.push([r, c, p]);
    }
  }

  // Pick best enemy move (prefer capture, else advance toward center/allies)
  let bestMove = null;
  let bestVal = -999;
  for (const [r, c, p] of enemies) {
    if (p.frozen > 0) {
      p.frozen -= 1;
      continue;
    }
    const moves = getValidMoves(r, c);
    for (const [tr, tc] of moves) {
      const tgt = run.board[tr][tc];
      let val = (tgt?.team === 'ally' ? (tgt.type === 'K' ? 50 : 25) : 0) + (tr - r) * 1.5 + Math.random() * 0.5;
      if (run.turnsLeft <= 3 && isEdgeRing(tr, tc, run.voidRings)) val -= 8;
      if (val > bestVal) {
        bestVal = val;
        bestMove = [r, c, tr, tc];
      }
    }
  }

  if (bestMove) {
    const [sr, sc, tr, tc] = bestMove;
    executeMove(sr, sc, tr, tc);
  }

  // Void Monarch boss summon every 2 turns
  const def = STAGE_DEFS[run.stageIdx];
  if (def.stage === 6 && run.turnsLeft % 2 === 0) {
    for (let c = 0; c < run.size; c++) {
      if (!isVoid(1, c) && !run.board[1][c]) {
        run.board[1][c] = { team: 'enemy', type: 'P', hp: 1, maxHp: 1, frozen: 0, shield: 0 };
        logBattle('Void Monarch summoned a Pawn!');
        break;
      }
    }
  }

  // Crumbling board countdown
  run.turnsLeft -= 1;
  if (run.turnsLeft <= 0) {
    const ring = run.voidRings;
    if (ring * 2 < run.size - 2) {
      for (let r = 0; r < run.size; r++) {
        for (let c = 0; c < run.size; c++) {
          if (isEdgeRing(r, c, ring)) {
            if (run.board[r][c]) {
              logBattle(`${PIECE_NAMES[run.board[r][c].type]} fell into the Void!`);
              run.board[r][c] = null;
            }
            run.tiles[r][c] = 'void';
          }
        }
      }
      run.voidRings += 1;
      run.turnsLeft = 3;
      flashEdgeVignette('rgba(244, 63, 94, 0.55)');
      sfx.hit();
    }
  }

  if (countTeam('enemy') === 0) {
    handleStageClear();
    return;
  }
  if (countTeam('ally') === 0) {
    endRun(false, 'All of your pieces were wiped out!');
    return;
  }

  run.bonusMoveUsed = false;
  run.actionsLeft = 1;
  run.busy = false;
  renderAll();
}

function handleStageClear() {
  run.busy = false;
  const stageGold = 4 + run.stageIdx + (hasRelic('bounty_hunter') ? 4 : 0);
  const stagePts = 300 + run.turnsLeft * 40;
  run.gold += stageGold;
  awardScore(stagePts);
  const db = 15 + run.stageIdx * 8;
  run.totalDb += db;
  addCoins(session.username, db);
  awardXp(session.username, 25 + run.stageIdx * 10);
  sfx.win();
  burstConfetti(28);

  if (run.stageIdx >= STAGE_DEFS.length - 1) {
    endRun(true, 'You defeated the Void Monarch and conquered Crownfall!');
    return;
  }
  openShop();
}

function endRun(victory, message) {
  run.phase = 'over';
  submitLeaderboardScore(session.username, 'crownfall', run.score);
  checkAutoBadges(session.username);
  updateChallengeProgress(session.username, 'play_worlds', 1);
  $('cf-over-title').textContent = victory ? 'VICTORY — CROWNFALL!' : 'DEFEAT';
  $('cf-over-sub').textContent = message;
  $('cf-over-score').textContent = `Score: ${run.score.toLocaleString()}`;
  $('cf-over-db').textContent = `+${run.totalDb} DashBitz`;
  $('cf-over-overlay').hidden = false;
  renderAll();
}

function drawPegboard(ball = null) {
  const cv = $('cf-peg-canvas');
  if (!cv) return;
  const ctx = cv.getContext('2d');
  const W = cv.width, H = cv.height;
  ctx.clearRect(0, 0, W, H);
  ctx.fillStyle = '#060a16';
  ctx.fillRect(0, 0, W, H);

  const buckets = ['+6g', '♗', '+0.4×', 'Relic', '+9g'];
  const bw = W / buckets.length;
  buckets.forEach((lbl, i) => {
    ctx.fillStyle = i === 3 ? 'rgba(250,204,21,0.18)' : 'rgba(56,189,248,0.12)';
    ctx.fillRect(i * bw + 2, H - 26, bw - 4, 24);
    ctx.strokeStyle = 'rgba(255,255,255,0.18)';
    ctx.strokeRect(i * bw + 2, H - 26, bw - 4, 24);
    ctx.fillStyle = '#fde047';
    ctx.font = 'bold 11px monospace';
    ctx.textAlign = 'center';
    ctx.fillText(lbl, i * bw + bw / 2, H - 10);
  });

  // 4 rows of pegs
  ctx.fillStyle = '#7dd3fc';
  for (let row = 0; row < 4; row++) {
    const cols = row % 2 === 0 ? 5 : 4;
    const offset = row % 2 === 0 ? 22 : 44;
    for (let col = 0; col < cols; col++) {
      ctx.beginPath();
      ctx.arc(offset + col * 44, 26 + row * 24, 3.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  if (ball) {
    ctx.fillStyle = '#facc15';
    ctx.beginPath();
    ctx.arc(ball.x, ball.y, 6, 0, Math.PI * 2);
    ctx.fill();
  }
}

function buildShopOffers() {
  const availRelics = RELIC_POOL.filter((r) => !hasRelic(r.id));
  const pickRelic = availRelics[Math.floor(Math.random() * availRelics.length)] || null;
  const nextSize = STAGE_DEFS[Math.min(STAGE_DEFS.length - 1, run.stageIdx + 1)].size;
  const pool = [
    ...(pickRelic && run.relics.length < 5
      ? [{
          title: `Gambit: ${pickRelic.name}`,
          desc: pickRelic.desc,
          cost: pickRelic.rarity === 'royal' ? 7 : 5,
          buy: () => { run.relics.push(pickRelic); },
        }]
      : []),
    {
      title: 'Gold Tile Enchant',
      desc: 'Adds a permanent Gold Tile (+3g) to future boards.',
      cost: 4,
      buy: () => {
        const r = 1 + Math.floor(Math.random() * (nextSize - 2));
        const c = Math.floor(Math.random() * nextSize);
        run.persistentTiles.push([r, c, 'gold']);
      },
    },
    {
      title: 'Shield Tile Enchant',
      desc: 'Adds a permanent Shield Tile on your side of the board.',
      cost: 4,
      buy: () => {
        const c = Math.floor(Math.random() * nextSize);
        run.persistentTiles.push([nextSize - 2, c, 'shield']);
      },
    },
    {
      title: 'Promote Pawn → Knight',
      desc: 'Upgrades one of your army Pawns into a Knight.',
      cost: 5,
      buy: () => {
        const idx = run.army.indexOf('P');
        if (idx >= 0) run.army[idx] = 'N';
        else run.bonusBase += 30;
      },
    },
    { title: 'Recruit Knight', desc: 'Adds a Knight to your Reserve Bench.', cost: 4, buy: () => { if (run.reserve.length < 4) run.reserve.push('N'); } },
    { title: 'Recruit Rook', desc: 'Adds a Rook to your Reserve Bench.', cost: 6, buy: () => { if (run.reserve.length < 4) run.reserve.push('R'); } },
    { title: 'Recruit Queen', desc: 'Adds a Queen to your Reserve Bench.', cost: 9, buy: () => { if (run.reserve.length < 4) run.reserve.push('Q'); } },
  ];
  return pool.slice(0, 6);
}

function openShop() {
  run.phase = 'shop';
  const overlay = $('cf-shop-overlay');
  overlay.hidden = false;
  $('cf-shop-stage').textContent = `Next: Stage ${run.stageIdx + 2}`;
  $('cf-wheel-msg').textContent = 'Drop a golden ball once per stage (3g) to win Gold, Mult, Reserve pieces, or a Gambit!';
  let offers = buildShopOffers();
  drawPegboard();

  const grid = $('cf-shop-grid');
  const renderShop = () => {
    $('cf-shop-gold').textContent = `Gold: ${run.gold}`;
    $('btn-cf-spin').disabled = run.wheelUsed || run.gold < 3;
    $('btn-cf-reroll').disabled = run.gold < 2;
    grid.innerHTML = '';
    offers.forEach((o) => {
      const card = document.createElement('div');
      card.className = 'cf-shop-item';
      const fullReserve = o.title.startsWith('Recruit') && run.reserve.length >= 4;
      card.innerHTML = `<strong>${o.title}</strong><p>${o.desc}</p>`;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'btn btn-sm';
      btn.textContent = o.bought ? 'Owned' : fullReserve ? 'Reserve Full' : `Buy (${o.cost}g)`;
      btn.disabled = !!o.bought || fullReserve || run.gold < o.cost;
      btn.onclick = () => {
        if (run.gold < o.cost || o.bought) return;
        run.gold -= o.cost;
        o.bought = true;
        o.buy();
        sfx.buy();
        renderShop();
        renderAll();
      };
      card.appendChild(btn);
      grid.appendChild(card);
    });
  };
  renderShop();

  $('btn-cf-reroll').onclick = () => {
    if (run.gold < 2) return;
    run.gold -= 2;
    offers = buildShopOffers();
    sfx.click();
    renderShop();
    renderAll();
  };

  $('btn-cf-spin').onclick = () => {
    if (run.wheelUsed || run.gold < 3) return;
    run.gold -= 3;
    run.wheelUsed = true;
    $('btn-cf-spin').disabled = true;
    const ball = { x: 88 + Math.random() * 44, y: 10, vx: (Math.random() - 0.5) * 2.2, vy: 1.5 };
    const step = () => {
      ball.vy += 0.22;
      ball.x += ball.vx;
      ball.y += ball.vy;
      if (ball.x < 12 || ball.x > 208) ball.vx *= -0.8;
      for (let row = 0; row < 4; row++) {
        const cols = row % 2 === 0 ? 5 : 4;
        const offset = row % 2 === 0 ? 22 : 44;
        for (let col = 0; col < cols; col++) {
          const px = offset + col * 44;
          const py = 26 + row * 24;
          if (Math.hypot(ball.x - px, ball.y - py) < 9) {
            ball.vx = (ball.x - px) * 0.45 + (Math.random() - 0.5) * 0.9;
            ball.vy = -Math.abs(ball.vy) * 0.45;
            sfx.click();
          }
        }
      }
      drawPegboard(ball);
      if (ball.y < 128) {
        requestAnimationFrame(step);
        return;
      }
      const bucket = Math.min(4, Math.max(0, Math.floor((ball.x / 220) * 5)));
      const availRelics = RELIC_POOL.filter((r) => !hasRelic(r.id));
      if (bucket === 0) { run.gold += 6; $('cf-wheel-msg').textContent = 'Pegboard Prize: +6 Gold!'; }
      else if (bucket === 1 && run.reserve.length < 4) { run.reserve.push('B'); $('cf-wheel-msg').textContent = 'Pegboard Prize: Reserve Bishop!'; }
      else if (bucket === 2) { run.bonusMult = Number((run.bonusMult + 0.4).toFixed(2)); $('cf-wheel-msg').textContent = 'Pegboard Prize: +0.4× Score Mult!'; }
      else if (bucket === 3 && availRelics.length && run.relics.length < 5) {
        const r = availRelics[Math.floor(Math.random() * availRelics.length)];
        run.relics.push(r);
        $('cf-wheel-msg').textContent = `Pegboard Prize: Gambit ${r.name}!`;
      } else { run.gold += 9; $('cf-wheel-msg').textContent = 'Pegboard Jackpot: +9 Gold!'; }
      sfx.win();
      renderShop();
      renderAll();
    };
    requestAnimationFrame(step);
  };
}

function renderAll() {
  const def = STAGE_DEFS[run.stageIdx];
  $('cf-score').textContent = run.score.toLocaleString();
  $('cf-best').textContent = bestScore.toLocaleString();
  $('cf-db').textContent = `+${run.totalDb} DB`;
  $('cf-stage-title').textContent = def.name;
  $('cf-gold-pill').textContent = `Gold: ${run.gold}`;
  $('cf-enemies-pill').textContent = `Foes: ${countTeam('enemy')}`;
  $('cf-turn-pill').textContent = `Turns Left: ${run.turnsLeft}`;

  const boardEl = $('cf-board');
  boardEl.style.gridTemplateColumns = `repeat(${run.size}, 1fr)`;
  boardEl.innerHTML = '';

  const validMoves = run.selected ? getValidMoves(run.selected[0], run.selected[1]) : [];
  const dropSquares = run.selectedReserveIdx !== null ? getDropSquares() : [];

  for (let r = 0; r < run.size; r++) {
    for (let c = 0; c < run.size; c++) {
      const btn = document.createElement('button');
      btn.type = 'button';
      const tile = run.tiles[r]?.[c] || null;
      const isDark = (r + c) % 2 === 1;
      btn.className = `cf-sq ${isDark ? 'dark' : 'light'}`;
      if (tile === 'void') btn.classList.add('void');
      else if (tile === 'gold') btn.classList.add('tile-gold');
      else if (tile === 'shield') btn.classList.add('tile-shield');
      else if (tile === 'trap') btn.classList.add('tile-trap');
      if (tile !== 'void' && run.turnsLeft <= 2 && isEdgeRing(r, c, run.voidRings)) {
        btn.classList.add('crumble-warn');
      }

      const isSel = run.selected && run.selected[0] === r && run.selected[1] === c;
      if (isSel) btn.classList.add('selected');

      const isMove = validMoves.some(([mr, mc]) => mr === r && mc === c);
      const piece = run.board[r]?.[c] || null;
      if (isMove) btn.classList.add(piece ? 'valid-capture' : 'valid-move');

      const isDrop = dropSquares.some(([dr, dc]) => dr === r && dc === c);
      if (isDrop) btn.classList.add('valid-drop');

      if (piece) {
        const span = document.createElement('span');
        span.className = `cf-piece ${piece.team}${piece.boss ? ' boss' : ''}${piece.frozen > 0 ? ' frozen' : ''}`;
        span.textContent = PIECE_GLYPHS[piece.team][piece.type];
        btn.appendChild(span);
        if (piece.hp > 1) {
          const hp = document.createElement('span');
          hp.className = 'cf-hp-badge';
          hp.textContent = `${piece.hp}HP`;
          btn.appendChild(hp);
        } else if (piece.shield > 0) {
          const sh = document.createElement('span');
          sh.className = 'cf-shield-badge';
          sh.textContent = 'SHD';
          btn.appendChild(sh);
        }
      }

      btn.onclick = () => {
        if (run.busy || run.phase !== 'play' || isVoid(r, c)) return;
        if (run.selectedReserveIdx !== null && isDrop) {
          const type = run.reserve.splice(run.selectedReserveIdx, 1)[0];
          run.board[r][c] = { team: 'ally', type, hp: 1, maxHp: 1, frozen: 0, shield: 0 };
          run.selectedReserveIdx = null;
          sfx.equip();
          logBattle(`Deployed ${PIECE_NAMES[type]} from Reserve!`);
          if (!hasRelic('castling_blitz')) {
            run.actionsLeft -= 1;
            renderAll();
            if (run.actionsLeft <= 0) setTimeout(runEnemyTurn, 220);
            return;
          }
          renderAll();
          return;
        }
        if (run.selected && isMove) {
          executeMove(run.selected[0], run.selected[1], r, c);
          return;
        }
        if (piece?.team === 'ally') {
          run.selectedReserveIdx = null;
          run.selected = isSel ? null : [r, c];
          renderAll();
        }
      };
      boardEl.appendChild(btn);
    }
  }

  // Reserve bench
  const resEl = $('cf-reserve-slots');
  resEl.innerHTML = '';
  if (!run.reserve.length) {
    resEl.innerHTML = '<span style="font-size:.78rem;color:#64748b;">Empty — recruit more in the Royal Outpost</span>';
  } else {
    run.reserve.forEach((type, idx) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `cf-res-btn${run.selectedReserveIdx === idx ? ' active' : ''}`;
      b.title = `Deploy ${PIECE_NAMES[type]}`;
      b.textContent = PIECE_GLYPHS.ally[type];
      b.onclick = () => {
        if (run.busy || run.phase !== 'play') return;
        run.selected = null;
        run.selectedReserveIdx = run.selectedReserveIdx === idx ? null : idx;
        renderAll();
      };
      resEl.appendChild(b);
    });
  }

  // Relics & Formula Bar
  if ($('cf-f-base')) $('cf-f-base').textContent = `${100 + run.bonusBase} BASE`;
  if ($('cf-f-mult')) $('cf-f-mult').textContent = `${getEffectiveMult()}× MULT`;
  if ($('cf-f-last')) $('cf-f-last').textContent = run.lastCaptureLabel;

  $('cf-relic-count').textContent = `${run.relics.length} / 5`;
  const relEl = $('cf-relic-list');
  relEl.innerHTML = '';
  if (!run.relics.length) {
    relEl.innerHTML = '<div style="font-size:.8rem;color:#64748b;">No relics yet — visit the Royal Outpost after clearing Stage 1.</div>';
  } else {
    run.relics.forEach((rel) => {
      const d = document.createElement('div');
      d.className = `cf-relic${rel.rarity ? ` r-${rel.rarity}` : ''}`;
      d.innerHTML = `<strong>${rel.name}</strong><span>${rel.desc}</span>`;
      relEl.appendChild(d);
    });
  }
}

function startNewRun() {
  run.gold = 5;
  run.score = 0;
  run.totalDb = 0;
  run.bonusBase = 0;
  run.bonusMult = 1.0;
  run.lastCaptureLabel = 'Ready';
  run.persistentTiles = [];
  run.army = ['K', 'N', 'B', 'P', 'P'];
  run.relics = [RELIC_POOL[Math.floor(Math.random() * RELIC_POOL.length)]];
  run.reserve = ['P', 'N'];
  $('cf-start-overlay').hidden = true;
  $('cf-shop-overlay').hidden = true;
  $('cf-over-overlay').hidden = true;
  $('cf-log').innerHTML = '';
  createStage(0);
}

$('btn-cf-start').onclick = startNewRun;
$('btn-cf-retry').onclick = startNewRun;
$('btn-cf-next').onclick = () => {
  $('cf-shop-overlay').hidden = true;
  createStage(run.stageIdx + 1);
};
$('btn-end-turn').onclick = () => {
  if (!run.busy && run.phase === 'play') runEnemyTurn();
};

renderAll();
