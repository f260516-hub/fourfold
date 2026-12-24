// Runs the engine off the main thread so the page stays responsive.
import { Board } from './board.js';
import { Engine, chooseMove } from './engine.js';

const engine = new Engine({ ttBits: 21 });

self.onmessage = (e) => {
  const { id, type, moves, level, depth } = e.data;
  const board = Board.fromMoves(moves.map((c) => c + 1).join(''));
  if (type === 'move') {
    const r = chooseMove(engine, board, level);
    self.postMessage({ id, type, ...r, nodes: engine.nodes });
  } else if (type === 'analyze') {
    const scores = engine.analyze(board, depth || 8);
    self.postMessage({ id, type, scores });
  }
};
