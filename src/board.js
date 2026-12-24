// Board representation for Connect Four (7 columns x 6 rows).
// Cells are stored column-major: index = col * ROWS + row, row 0 is the bottom.

export const COLS = 7;
export const ROWS = 6;
export const SIZE = COLS * ROWS;
export const EMPTY = 0;

// Every line of four cells on the board (69 of them), used for evaluation.
export const WINDOWS = (() => {
  const w = [];
  const idx = (c, r) => c * ROWS + r;
  for (let c = 0; c < COLS; c++) {
    for (let r = 0; r < ROWS; r++) {
      if (c + 3 < COLS) w.push([idx(c, r), idx(c + 1, r), idx(c + 2, r), idx(c + 3, r)]);
      if (r + 3 < ROWS) w.push([idx(c, r), idx(c, r + 1), idx(c, r + 2), idx(c, r + 3)]);
      if (c + 3 < COLS && r + 3 < ROWS) w.push([idx(c, r), idx(c + 1, r + 1), idx(c + 2, r + 2), idx(c + 3, r + 3)]);
      if (c + 3 < COLS && r - 3 >= 0) w.push([idx(c, r), idx(c + 1, r - 1), idx(c + 2, r - 2), idx(c + 3, r - 3)]);
    }
  }
  return w;
})();

// Deterministic pseudo-random numbers so hashes are reproducible across runs.
function mulberry32(seed) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return (t ^ (t >>> 14)) >>> 0;
  };
}
const rand = mulberry32(0xc0ffee);
// Two independent 32-bit Zobrist keys per (cell, player): one picks the table slot, one verifies it.
export const ZOBRIST_A = Array.from({ length: 3 }, () => Uint32Array.from({ length: SIZE }, rand));
export const ZOBRIST_B = Array.from({ length: 3 }, () => Uint32Array.from({ length: SIZE }, rand));

export class Board {
  constructor() {
    this.cells = new Int8Array(SIZE);
    this.heights = new Int8Array(COLS);
    this.moves = [];
    this.toMove = 1; // players are 1 and 2
    this.hashA = 0;
    this.hashB = 0;
  }

  static fromMoves(seq) {
    const b = new Board();
    for (const ch of String(seq)) {
      const c = Number(ch) - 1;
      if (!b.canPlay(c)) throw new Error(`illegal move ${ch} in sequence ${seq}`);
      b.play(c);
    }
    return b;
  }

  clone() {
    const b = new Board();
    b.cells.set(this.cells);
    b.heights.set(this.heights);
    b.moves = this.moves.slice();
    b.toMove = this.toMove;
    b.hashA = this.hashA;
    b.hashB = this.hashB;
    return b;
  }

  canPlay(c) { return c >= 0 && c < COLS && this.heights[c] < ROWS; }

  legalMoves() {
    const out = [];
    for (let c = 0; c < COLS; c++) if (this.heights[c] < ROWS) out.push(c);
    return out;
  }

  get(c, r) { return this.cells[c * ROWS + r]; }

  play(c) {
    const r = this.heights[c];
    const i = c * ROWS + r;
    const p = this.toMove;
    this.cells[i] = p;
    this.heights[c]++;
    this.moves.push(c);
    this.hashA ^= ZOBRIST_A[p][i];
    this.hashB ^= ZOBRIST_B[p][i];
    this.toMove = 3 - p;
    return r;
  }

  undo() {
    const c = this.moves.pop();
    if (c === undefined) return;
    this.heights[c]--;
    const i = c * ROWS + this.heights[c];
    const p = this.cells[i];
    this.hashA ^= ZOBRIST_A[p][i];
    this.hashB ^= ZOBRIST_B[p][i];
    this.cells[i] = EMPTY;
    this.toMove = p;
  }

  isFull() { return this.moves.length === SIZE; }

  // Would dropping a disc for player p in column c complete four in a row?
  isWinningMove(c, p = this.toMove) {
    if (!this.canPlay(c)) return false;
    const r = this.heights[c];
    return this._lineThrough(c, r, p) >= 4;
  }

  // Did the last move win?
  lastMoveWon() {
    if (!this.moves.length) return false;
    const c = this.moves[this.moves.length - 1];
    const r = this.heights[c] - 1;
    return this._lineThrough(c, r, this.cells[c * ROWS + r], true) >= 4;
  }

  // Longest line through (c, r) for player p, treating (c, r) as p's disc.
  _lineThrough(c, r, p, occupied = false) {
    let best = 0;
    for (const [dc, dr] of [[1, 0], [0, 1], [1, 1], [1, -1]]) {
      let n = 1;
      for (const s of [1, -1]) {
        let cc = c + dc * s, rr = r + dr * s;
        while (cc >= 0 && cc < COLS && rr >= 0 && rr < ROWS && this.cells[cc * ROWS + rr] === p) {
          n++; cc += dc * s; rr += dr * s;
        }
      }
      if (n > best) best = n;
    }
    return best;
  }

  // The four winning cells after a win, for highlighting in the UI.
  winningCells() {
    for (const w of WINDOWS) {
      const p = this.cells[w[0]];
      if (p && this.cells[w[1]] === p && this.cells[w[2]] === p && this.cells[w[3]] === p) return w;
    }
    return null;
  }

  winner() {
    const w = this.winningCells();
    return w ? this.cells[w[0]] : 0;
  }
}
