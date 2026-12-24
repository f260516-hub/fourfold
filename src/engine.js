// Search engine: negamax with alpha-beta pruning, iterative deepening,
// a Zobrist-hashed transposition table, threat-aware move ordering and
// a window-based static evaluation.

import { Board, COLS, ROWS, SIZE, WINDOWS } from './board.js';

export const WIN = 1_000_000;
const MATE_ZONE = WIN - 1000;
const CENTER_ORDER = [3, 2, 4, 1, 5, 0, 6];

const EXACT = 1, LOWER = 2, UPPER = 3;

class Abort extends Error {}

export class TranspositionTable {
  constructor(bits = 20) {
    this.mask = (1 << bits) - 1;
    this.keys = new Uint32Array(1 << bits);
    this.scores = new Int32Array(1 << bits);
    this.meta = new Int32Array(1 << bits); // depth << 8 | flag << 4 | move
    this.used = new Uint8Array(1 << bits);
  }
  clear() { this.used.fill(0); }
  probe(a, b) {
    const i = a & this.mask;
    if (!this.used[i] || this.keys[i] !== b) return null;
    const m = this.meta[i];
    return { score: this.scores[i], depth: m >> 8, flag: (m >> 4) & 15, move: m & 15 };
  }
  store(a, b, depth, flag, score, move) {
    const i = a & this.mask;
    if (this.used[i] && this.keys[i] !== b && (this.meta[i] >> 8) > depth) return; // keep deeper entries
    this.used[i] = 1;
    this.keys[i] = b;
    this.scores[i] = score;
    this.meta[i] = (depth << 8) | (flag << 4) | (move & 15);
  }
}

// Static evaluation from the point of view of the side to move.
export function evaluate(board) {
  const me = board.toMove, opp = 3 - me;
  const cells = board.cells;
  let score = 0;
  for (const w of WINDOWS) {
    let m = 0, o = 0;
    for (let k = 0; k < 4; k++) {
      const v = cells[w[k]];
      if (v === me) m++; else if (v === opp) o++;
    }
    if (m && o) continue;
    if (m === 3) score += 50; else if (m === 2) score += 8; else if (m === 1) score += 1;
    if (o === 3) score -= 60; else if (o === 2) score -= 8; else if (o === 1) score -= 1;
  }
  // Discs in the centre column take part in more lines.
  for (let r = 0; r < ROWS; r++) {
    const v = cells[3 * ROWS + r];
    if (v === me) score += 6; else if (v === opp) score -= 6;
  }
  return score;
}

export class Engine {
  constructor({ ttBits = 20 } = {}) {
    this.tt = new TranspositionTable(ttBits);
    this.history = new Int32Array(COLS);
    this.nodes = 0;
  }

  _orderMoves(board, ttMove) {
    const moves = [];
    for (const c of CENTER_ORDER) if (board.canPlay(c)) moves.push(c);
    const hist = this.history;
    moves.sort((x, y) => (y === ttMove) - (x === ttMove) || hist[y] - hist[x]);
    return moves;
  }

  _negamax(board, depth, alpha, beta, ply) {
    this.nodes++;
    if ((this.nodes & 4095) === 0 && this.deadline && performance.now() > this.deadline) throw new Abort();
    if (board.moves.length === SIZE) return 0;

    const me = board.toMove;
    // A move that wins right now is always best.
    for (let c = 0; c < COLS; c++) if (board.canPlay(c) && board.isWinningMove(c, me)) return WIN - ply - 1;

    // If the opponent threatens two wins at once we are lost; if one, we must block it.
    const opp = 3 - me;
    let forced = -1, threats = 0;
    for (let c = 0; c < COLS; c++) {
      if (board.canPlay(c) && board.isWinningMove(c, opp)) { threats++; forced = c; }
    }
    if (threats > 1) return -(WIN - ply - 2);

    if (depth <= 0) return evaluate(board);

    const alphaOrig = alpha;
    const entry = this.tt.probe(board.hashA, board.hashB);
    let ttMove = -1;
    if (entry) {
      ttMove = entry.move;
      if (entry.depth >= depth) {
        let s = entry.score;
        if (s > MATE_ZONE) s -= ply; else if (s < -MATE_ZONE) s += ply;
        if (entry.flag === EXACT) return s;
        if (entry.flag === LOWER && s > alpha) alpha = s;
        else if (entry.flag === UPPER && s < beta) beta = s;
        if (alpha >= beta) return s;
      }
    }

    const moves = forced >= 0 ? [forced] : this._orderMoves(board, ttMove);
    let best = -Infinity, bestMove = moves[0];
    for (const c of moves) {
      board.play(c);
      // Playing directly under an opponent's winning square hands them the game.
      const s = -this._negamax(board, depth - 1, -beta, -alpha, ply + 1);
      board.undo();
      if (s > best) { best = s; bestMove = c; }
      if (s > alpha) alpha = s;
      if (alpha >= beta) { this.history[c] += depth * depth; break; }
    }

    let stored = best;
    if (stored > MATE_ZONE) stored += ply; else if (stored < -MATE_ZONE) stored -= ply;
    const flag = best <= alphaOrig ? UPPER : best >= beta ? LOWER : EXACT;
    this.tt.store(board.hashA, board.hashB, depth, flag, stored, bestMove);
    return best;
  }

  // Iterative deepening search. Returns the best move found at the deepest completed depth.
  search(board, { maxDepth = SIZE, timeMs = Infinity, onIteration } = {}) {
    const b = board.clone();
    this.nodes = 0;
    this.history.fill(0);
    this.deadline = Number.isFinite(timeMs) ? performance.now() + timeMs : 0;
    const legal = b.legalMoves();
    if (!legal.length) return { move: -1, score: 0, depth: 0, nodes: 0 };
    let result = { move: legal.includes(3) ? 3 : legal[0], score: 0, depth: 0, nodes: 0 };
    const remaining = SIZE - b.moves.length;
    const limit = Math.min(maxDepth, remaining);
    for (let d = 1; d <= limit; d++) {
      try {
        let best = -Infinity, bestMove = -1;
        let alpha = -Infinity;
        const entry = this.tt.probe(b.hashA, b.hashB);
        for (const c of this._orderMoves(b, entry ? entry.move : -1)) {
          let s;
          if (b.isWinningMove(c)) s = WIN - 1;
          else {
            b.play(c);
            s = -this._negamax(b, d - 1, -Infinity, -alpha, 1);
            b.undo();
          }
          if (s > best) { best = s; bestMove = c; }
          if (s > alpha) alpha = s;
        }
        result = { move: bestMove, score: best, depth: d, nodes: this.nodes };
        this.tt.store(b.hashA, b.hashB, d, EXACT, best, bestMove);
        if (onIteration) onIteration(result);
        if (Math.abs(best) > MATE_ZONE) break; // result proven
      } catch (e) {
        if (e instanceof Abort) break;
        throw e;
      }
    }
    result.nodes = this.nodes;
    return result;
  }

  // Score every legal column (from the side to move's view). Used for hints.
  analyze(board, depth = 8) {
    const b = board.clone();
    this.deadline = 0;
    const out = new Array(COLS).fill(null);
    for (const c of b.legalMoves()) {
      if (b.isWinningMove(c)) { out[c] = WIN - 1; continue; }
      b.play(c);
      out[c] = -this._negamax(b, depth - 1, -Infinity, Infinity, 1);
      b.undo();
    }
    return out;
  }
}

// Turn a raw score into words for the UI.
export function describeScore(score, toMoveIsHuman = true) {
  if (score === null || score === undefined) return '';
  if (score > MATE_ZONE) {
    const plies = WIN - score;
    return `forced win in ${Math.ceil(plies / 2)}`;
  }
  if (score < -MATE_ZONE) {
    const plies = WIN + score;
    return `forced loss in ${Math.ceil(plies / 2)}`;
  }
  if (Math.abs(score) < 15) return 'about even';
  return score > 0 ? 'better' : 'worse';
}

export const LEVELS = {
  easy: { maxDepth: 2, timeMs: 200, noise: 0.35 },
  medium: { maxDepth: 6, timeMs: 500, noise: 0.05 },
  hard: { maxDepth: 42, timeMs: 1200, noise: 0 },
  expert: { maxDepth: 42, timeMs: 4000, noise: 0 },
};

// Pick a move for a difficulty level. `random` is injectable for tests.
export function chooseMove(engine, board, level = 'hard', random = Math.random) {
  const cfg = LEVELS[level] || LEVELS.hard;
  // Never miss a win or a forced block, even on easy.
  for (const c of board.legalMoves()) if (board.isWinningMove(c)) return { move: c, score: WIN - 1, depth: 1 };
  for (const c of board.legalMoves()) if (board.isWinningMove(c, 3 - board.toMove)) return { move: c, score: 0, depth: 1 };
  if (cfg.noise && random() < cfg.noise) {
    const legal = board.legalMoves();
    const safe = legal.filter((c) => {
      const b = board.clone(); b.play(c);
      return !(b.canPlay(c) && b.isWinningMove(c));
    });
    const pool = safe.length ? safe : legal;
    return { move: pool[Math.floor(random() * pool.length)], score: 0, depth: 0 };
  }
  return engine.search(board, cfg);
}

export { Board };
