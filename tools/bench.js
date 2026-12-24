// Measures engine speed on a few middle-game positions.
import { Board } from '../src/board.js';
import { Engine } from '../src/engine.js';

const positions = ['', '4444', '3443', '44455554221', '1234567712'];
for (const p of positions) {
  const e = new Engine();
  const t = performance.now();
  const r = e.search(Board.fromMoves(p), { maxDepth: 12 });
  const ms = performance.now() - t;
  console.log(`${(p || '(start)').padEnd(14)} depth ${r.depth}  best ${r.move + 1}  score ${r.score}  ${r.nodes} nodes  ${ms.toFixed(0)} ms  ${Math.round(r.nodes / ms)}k nps`);
}
