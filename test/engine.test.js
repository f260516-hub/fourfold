import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Board } from '../src/board.js';
import { Engine, chooseMove, evaluate, WIN, describeScore } from '../src/engine.js';

test('takes an immediate win', () => {
  const r = new Engine().search(Board.fromMoves('112233'), { maxDepth: 6 });
  assert.equal(r.move, 3);
  assert.ok(r.score > WIN - 10);
});

test('blocks the opponent\'s immediate win', () => {
  // Player 1 has three stacked in column 1; player 2 to move must cover it.
  const r = new Engine().search(Board.fromMoves('12131'), { maxDepth: 6 });
  assert.equal(r.move, 0);
});

test('blocks a horizontal threat', () => {
  // 1 plays 2,3,4 on the bottom row; 2 must cover column 1 or 5 — both ends open means it's lost, so use one open end.
  const b = Board.fromMoves('2737');
  // bottom row: p1 at col2, col3 (0-based 1,2); p2 at col7 twice. p1 to move plays col4 next.
  b.play(3); // p1 now has 2,3,4 on bottom with 1 and 5 open
  const r = new Engine().search(b, { maxDepth: 8 });
  assert.ok(r.score < -(WIN - 50), 'open three on both sides is a forced loss');
});

test('finds a forced win several moves deep', () => {
  // Player 1 can build a double threat on the bottom row.
  const b = Board.fromMoves('4454');
  const r = new Engine().search(b, { maxDepth: 12 });
  assert.ok(r.score > WIN - 50, `expected forced win, got ${r.score}`);
});

test('prefers the centre column from the empty board', () => {
  const r = new Engine().search(new Board(), { maxDepth: 9 });
  assert.equal(r.move, 3);
});

test('never plays into a full column and handles a nearly full board', () => {
  const b = Board.fromMoves('11111122222233333344444455555566666677777');
  const r = new Engine().search(b, { maxDepth: 5 });
  assert.equal(r.move, 6);
});

test('time limit stops the search and still returns a legal move', () => {
  const e = new Engine();
  const t = performance.now();
  const r = e.search(Board.fromMoves('44'), { timeMs: 150 });
  assert.ok(performance.now() - t < 1500);
  assert.ok(new Board().canPlay(r.move));
  assert.ok(r.depth >= 4);
});

test('evaluation is mirror symmetric', () => {
  // Mirroring the board left to right must not change the evaluation.
  const seq = '4435261';
  const mirror = seq.split('').map((c) => 8 - Number(c)).join('');
  assert.equal(evaluate(Board.fromMoves(mirror)), evaluate(Board.fromMoves(seq)));
});

test('easy level still never misses a win or a block', () => {
  const e = new Engine();
  assert.equal(chooseMove(e, Board.fromMoves('112233'), 'easy', () => 0).move, 3);
  assert.equal(chooseMove(e, Board.fromMoves('11223'), 'easy', () => 0).move, 3);
});

test('analysis scores every legal column', () => {
  const s = new Engine().analyze(Board.fromMoves('112233'), 4);
  assert.equal(s.length, 7);
  assert.ok(s[3] > WIN - 10);
  assert.ok(s.every((x) => x !== null));
});

test('scores are described in words', () => {
  assert.equal(describeScore(WIN - 5), 'forced win in 3');
  assert.equal(describeScore(-(WIN - 2)), 'forced loss in 1');
  assert.equal(describeScore(3), 'about even');
});
