// Pure Classic Mac Othello (Reversi) Engine & Alpha-Beta AI
// Zero DOM imports so Node.js (scripts/verify.mjs) can unit-test directly.

export const EMPTY = 0;
export const BLACK = 1;
export const WHITE = 2;
export const BOARD_SIZE = 8;

const DIRS = [
  [-1, -1], [-1, 0], [-1, 1],
  [0, -1],           [0, 1],
  [1, -1],  [1, 0],  [1, 1],
];

const COL_LABELS = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'];

// Classic Reversi positional weight matrix
const POS_WEIGHTS = [
  [120, -25,  20,   5,   5,  20, -25, 120],
  [-25, -45,  -5,  -5,  -5,  -5, -45, -25],
  [ 20,  -5,  15,   3,   3,  15,  -5,  20],
  [  5,  -5,   3,   3,   3,   3,  -5,   5],
  [  5,  -5,   3,   3,   3,   3,  -5,   5],
  [ 20,  -5,  15,   3,   3,  15,  -5,  20],
  [-25, -45,  -5,  -5,  -5,  -5, -45, -25],
  [120, -25,  20,   5,   5,  20, -25, 120],
];

export function coordName(row, col) {
  return `${COL_LABELS[col] || '?'}${row + 1}`;
}

export function opponentOf(player) {
  return player === BLACK ? WHITE : BLACK;
}

export function createInitialBoard() {
  const board = Array.from({ length: BOARD_SIZE }, () => Array(BOARD_SIZE).fill(EMPTY));
  board[3][3] = WHITE;
  board[3][4] = BLACK;
  board[4][3] = BLACK;
  board[4][4] = WHITE;
  return board;
}

export function cloneBoard(board) {
  return board.map((row) => row.slice());
}

export function countDiscs(board) {
  let black = 0;
  let white = 0;
  let empty = 0;
  for (let r = 0; r < BOARD_SIZE; r++) {
    for (let c = 0; c < BOARD_SIZE; c++) {
      const v = board[r][c];
      if (v === BLACK) black++;
      else if (v === WHITE) white++;
      else empty++;
    }
  }
  return { black, white, empty };
}

export function getFlipsForMove(board, row, col, player) {
  if (row < 0 || row >= BOARD_SIZE || col < 0 || col >= BOARD_SIZE) return [];
  if (board[row][col] !== EMPTY) return [];
  const opp = opponentOf(player);
  const flips = [];

  for (const [dr, dc] of DIRS) {
    let r = row + dr;
    let c = col + dc;
    const line = [];
    while (r >= 0 && r < BOARD_SIZE && c >= 0 && c < BOARD_SIZE && board[r][c] === opp) {
      line.push([r, c]);
      r += dr;
      c += dc;
    }
    if (line.length > 0 && r >= 0 && r < BOARD_SIZE && c >= 0 && c < BOARD_SIZE && board[r][c] === player) {
      for (const cell of line) flips.push(cell);
    }
  }
  return flips;
}

export function getLegalMoves(board, player) {
  const moves = [];
  for (let r = 0; r < BOARD_SIZE; r++) {
    for (let c = 0; c < BOARD_SIZE; c++) {
      const flips = getFlipsForMove(board, r, c, player);
      if (flips.length > 0) {
        moves.push({ row: r, col: c, flips });
      }
    }
  }
  return moves;
}

export function createGameState({ chaos = false } = {}) {
  let board = createInitialBoard();
  let state = {
    board,
    currentPlayer: BLACK,
    lastMove: null,
    flipped: [],
    passedPlayer: null,
    gameOver: false,
    winner: null,
    counts: countDiscs(board),
    moveCount: 0,
    maxFlipInOneMove: 0,
    history: [],
    chaosOpening: !!chaos,
  };
  if (chaos) {
    for (let step = 0; step < 2; step++) {
      const legal = getLegalMoves(state.board, state.currentPlayer);
      if (legal.length === 0) break;
      const pick = legal[(Math.random() * legal.length) | 0];
      const next = applyMove(state, pick.row, pick.col);
      if (next) state = { ...next, history: [], moveCount: 0, chaosOpening: true };
    }
  }
  return state;
}

export function applyMove(state, row, col) {
  if (state.gameOver) return null;
  const player = state.currentPlayer;
  const flips = getFlipsForMove(state.board, row, col, player);
  if (flips.length === 0) return null;

  const nextBoard = cloneBoard(state.board);
  nextBoard[row][col] = player;
  for (const [fr, fc] of flips) {
    nextBoard[fr][fc] = player;
  }

  const snapshot = {
    board: cloneBoard(state.board),
    currentPlayer: state.currentPlayer,
    lastMove: state.lastMove,
    flipped: state.flipped,
    passedPlayer: state.passedPlayer,
    moveCount: state.moveCount,
    maxFlipInOneMove: state.maxFlipInOneMove,
  };

  const opp = opponentOf(player);
  const oppMoves = getLegalMoves(nextBoard, opp);
  const myMoves = getLegalMoves(nextBoard, player);
  const counts = countDiscs(nextBoard);

  let nextPlayer = opp;
  let passedPlayer = null;
  let gameOver = false;
  let winner = null;

  if (oppMoves.length === 0) {
    if (myMoves.length === 0 || counts.empty === 0) {
      gameOver = true;
    } else {
      passedPlayer = opp;
      nextPlayer = player;
    }
  }

  if (gameOver) {
    if (counts.black > counts.white) winner = BLACK;
    else if (counts.white > counts.black) winner = WHITE;
    else winner = 0; // Draw
  }

  return {
    board: nextBoard,
    currentPlayer: nextPlayer,
    lastMove: { row, col, player },
    flipped: flips,
    passedPlayer,
    gameOver,
    winner,
    counts,
    moveCount: state.moveCount + 1,
    maxFlipInOneMove: Math.max(state.maxFlipInOneMove || 0, flips.length),
    history: [...state.history, snapshot],
  };
}

export function undoMove(state, steps = 1) {
  if (!state.history || state.history.length === 0) return null;
  const idx = Math.max(0, state.history.length - steps);
  const snap = state.history[idx];
  return {
    board: cloneBoard(snap.board),
    currentPlayer: snap.currentPlayer,
    lastMove: snap.lastMove,
    flipped: snap.flipped,
    passedPlayer: snap.passedPlayer,
    gameOver: false,
    winner: null,
    counts: countDiscs(snap.board),
    moveCount: snap.moveCount,
    maxFlipInOneMove: snap.maxFlipInOneMove,
    history: state.history.slice(0, idx),
  };
}

function evaluateBoard(board, aiPlayer) {
  const opp = opponentOf(aiPlayer);
  const counts = countDiscs(board);
  const total = counts.black + counts.white;

  // Endgame: exact disc count dominates
  if (counts.empty === 0) {
    const diff = (aiPlayer === BLACK ? counts.black - counts.white : counts.white - counts.black);
    return diff * 1000;
  }

  let posScore = 0;
  for (let r = 0; r < BOARD_SIZE; r++) {
    for (let c = 0; c < BOARD_SIZE; c++) {
      const v = board[r][c];
      if (v === aiPlayer) posScore += POS_WEIGHTS[r][c];
      else if (v === opp) posScore -= POS_WEIGHTS[r][c];
    }
  }

  // Dynamic corner adjacency correction (if corner is owned, adjacent X/C squares are no longer bad)
  const corners = [
    [0, 0, [[0, 1], [1, 0], [1, 1]]],
    [0, 7, [[0, 6], [1, 7], [1, 6]]],
    [7, 0, [[6, 0], [7, 1], [6, 1]]],
    [7, 7, [[6, 7], [7, 6], [6, 6]]],
  ];
  for (const [cr, cc, adj] of corners) {
    const owner = board[cr][cc];
    if (owner !== EMPTY) {
      for (const [ar, ac] of adj) {
        if (board[ar][ac] === owner) posScore += (owner === aiPlayer ? 35 : -35);
      }
    }
  }

  // Mobility
  const myMob = getLegalMoves(board, aiPlayer).length;
  const oppMob = getLegalMoves(board, opp).length;
  const mobScore = (myMob - oppMob) * (total < 44 ? 14 : 6);

  // Disc parity weight rises late-game
  const discDiff = aiPlayer === BLACK ? counts.black - counts.white : counts.white - counts.black;
  const parityWeight = total > 48 ? 18 : 1;

  return posScore + mobScore + discDiff * parityWeight;
}

function orderMoves(moves) {
  return moves.slice().sort((a, b) => POS_WEIGHTS[b.row][b.col] - POS_WEIGHTS[a.row][a.col]);
}

function makeBoardAfterMove(board, move, player) {
  const next = cloneBoard(board);
  next[move.row][move.col] = player;
  for (const [fr, fc] of move.flips) next[fr][fc] = player;
  return next;
}

export function chooseAiMove(board, aiPlayer, difficulty = 'club') {
  const moves = getLegalMoves(board, aiPlayer);
  if (moves.length === 0) return null;

  const trace = [];
  let nodes = 0;

  if (difficulty === 'novice') {
    const scored = moves.map((m) => {
      nodes++;
      const val = m.flips.length * 1.5 + Math.random() * 18;
      trace.push(`Novice eval ${coordName(m.row, m.col)}: +${m.flips.length} flips (score ${val.toFixed(1)})`);
      return { move: m, score: val };
    });
    scored.sort((a, b) => b.score - a.score);
    const pickIdx = Math.random() < 0.55 ? 0 : Math.floor(Math.random() * scored.length);
    const best = scored[pickIdx];
    trace.push(`Selected ${coordName(best.move.row, best.move.col)}`);
    return { row: best.move.row, col: best.move.col, score: Math.round(best.score), nodes, trace };
  }

  const maxDepth = difficulty === 'grandmaster' ? 5 : 3;
  const ordered = orderMoves(moves);
  const startTime = Date.now();
  const timeBudgetMs = difficulty === 'grandmaster' ? 140 : 60;

  function alphabeta(b, depth, alpha, beta, turn, maximizing) {
    nodes++;
    if (depth === 0 || Date.now() - startTime > timeBudgetMs) {
      return evaluateBoard(b, aiPlayer);
    }
    const legal = getLegalMoves(b, turn);
    const opp = opponentOf(turn);
    if (legal.length === 0) {
      const oppLegal = getLegalMoves(b, opp);
      if (oppLegal.length === 0) {
        return evaluateBoard(b, aiPlayer);
      }
      return alphabeta(b, depth - 1, alpha, beta, opp, !maximizing);
    }

    const sorted = depth >= 2 ? orderMoves(legal) : legal;
    if (maximizing) {
      let val = -Infinity;
      for (const m of sorted) {
        const nb = makeBoardAfterMove(b, m, turn);
        val = Math.max(val, alphabeta(nb, depth - 1, alpha, beta, opp, false));
        alpha = Math.max(alpha, val);
        if (alpha >= beta) break;
      }
      return val;
    } else {
      let val = Infinity;
      for (const m of sorted) {
        const nb = makeBoardAfterMove(b, m, turn);
        val = Math.min(val, alphabeta(nb, depth - 1, alpha, beta, opp, true));
        beta = Math.min(beta, val);
        if (alpha >= beta) break;
      }
      return val;
    }
  }

  let bestMove = ordered[0];
  let bestScore = -Infinity;
  const opp = opponentOf(aiPlayer);

  for (const m of ordered) {
    const nb = makeBoardAfterMove(board, m, aiPlayer);
    const score = alphabeta(nb, maxDepth - 1, -Infinity, Infinity, opp, false);
    trace.push(`Eval ${coordName(m.row, m.col)} [depth ${maxDepth}]: ${score >= 0 ? '+' : ''}${Math.round(score)}`);
    if (score > bestScore) {
      bestScore = score;
      bestMove = m;
    }
  }

  trace.push(`Best: ${coordName(bestMove.row, bestMove.col)} (${nodes} nodes)`);
  return {
    row: bestMove.row,
    col: bestMove.col,
    score: Math.round(bestScore),
    nodes,
    trace,
  };
}

export function getHintMove(board, player) {
  return chooseAiMove(board, player, 'club');
}
