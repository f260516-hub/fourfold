import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Board, WINDOWS, COLS, ROWS } from '../src/board.js';

test('there are 69 lines of four', () => assert.equal(WINDOWS.length, 69));

test('horizontal, vertical and both diagonal wins are detected', () => {
  assert.equal(Board.fromMoves('1122334').winner(), 1); // horizontal
  assert.equal(Board.fromMoves('1212121').winner(), 1); // vertical
  assert.equal(Board.fromMoves('12233434454').winner(), 1); // rising diagonal
  assert.equal(Board.fromMoves('76655454474').winner(), 1); // falling diagonal
  assert.equal(Board.fromMoves('121212').winner(), 0);
});

test('lastMoveWon matches winner()', () => {
  const b = Board.fromMoves('112233');
  assert.equal(b.lastMoveWon(), false);
  assert.equal(b.isWinningMove(3), true);
  b.play(3);
  assert.equal(b.lastMoveWon(), true);
});

test('play and undo restore the exact position and hash', () => {
  const b = Board.fromMoves('4453');
  const { hashA, hashB } = b;
  const cells = b.cells.slice();
  b.play(6); b.play(0); b.undo(); b.undo();
  assert.equal(b.hashA, hashA); assert.equal(b.hashB, hashB);
  assert.deepEqual(b.cells, cells);
  assert.equal(b.toMove, 1);
});

test('transpositions share a hash', () => {
  assert.equal(Board.fromMoves('1234').hashA, Board.fromMoves('3214').hashA);
  assert.notEqual(Board.fromMoves('1234').hashA, Board.fromMoves('2134').hashA);
});

test('full columns are rejected', () => {
  const b = Board.fromMoves('111111');
  assert.equal(b.canPlay(0), false);
  assert.throws(() => Board.fromMoves('1111111'));
  assert.deepEqual(b.legalMoves(), [1, 2, 3, 4, 5, 6]);
  assert.equal(COLS * ROWS, 42);
});
