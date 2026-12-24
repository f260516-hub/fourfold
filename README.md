# Fourfold

**Connect Four in the browser against a real game-playing search engine.** No libraries, no build step: open the page and play.

**Play it:** https://f260516-hub.github.io/fourfold/

The engine is the same family of algorithms used in chess programs: it looks ahead through the game tree, prunes branches that can't matter, and remembers positions it has already solved. On a laptop it searches roughly 400,000 positions per second in plain JavaScript and reaches 12+ moves of look-ahead in about a second.

## Features

- **Four difficulty levels**, from a forgiving Easy (shallow search plus some randomness, but it never misses a win or a block) to Expert (4 seconds of thinking per move)
- **Hints:** scores every column with a 9-ply search and highlights the strongest move, or tells you when a column loses by force
- **Live engine stats:** depth reached, positions searched, speed, and whether the engine thinks it is winning ("forced win in 3")
- Undo, let the engine move first, score tally, move list, keyboard play (keys 1 to 7)
- The search runs in a **Web Worker**, so the page never freezes while the engine thinks
- Light and dark mode, works on phones

## How the engine works

| Technique | Where | Why it matters |
|---|---|---|
| Negamax with alpha-beta pruning | `src/engine.js` | Skips branches that can't change the result; on good move ordering this roughly squares the reachable depth |
| Iterative deepening with a time limit | `Engine.search` | Searches depth 1, 2, 3 … until time runs out, so there's always a best move ready |
| Zobrist hashing + transposition table | `src/board.js`, `TranspositionTable` | Connect Four has many move orders reaching the same position; 2^20-entry table with exact/lower/upper bounds and a second 32-bit key to catch collisions |
| Move ordering | `_orderMoves` | Table move first, then history heuristic, then centre-out |
| Threat detection | `_negamax` | Immediate wins return at once; a single opponent threat forces the block; a double threat is scored as lost without searching |
| Mate-distance scoring | `WIN - ply` | Prefers the fastest win and the slowest loss; scores are adjusted when stored in the table so they stay correct across depths |
| Static evaluation | `evaluate` | Scores all 69 lines of four by how many discs each side has in them, plus a centre-column bonus |

## Run locally

Any static file server works, because the page uses ES modules:

```bash
python3 -m http.server 8000
# open http://localhost:8000
```

## Test and benchmark

```bash
npm test        # 17 tests with Node's built-in test runner
npm run bench   # search speed on a few positions
```

The tests cover win detection in all four directions, hashing of transpositions, play/undo symmetry, taking wins, blocking threats, recognising lost positions, finding forced wins several moves deep, opening in the centre, time limits, mirror-symmetric evaluation and the difficulty levels.

## Project layout

```
index.html, style.css   the page
src/board.js            board, move generation, win detection, Zobrist keys
src/engine.js           search, transposition table, evaluation, difficulty levels
src/worker.js           runs the engine off the main thread
src/app.js              UI
test/                   node:test unit tests
tools/bench.js          speed benchmark
```

## Built with AI

This project was built openly with AI, as part of showing how far a student can go by directing an AI well.

- **Aoun** chose the project, set the goals (a real search engine, playable in a browser link, properly tested) and directs the work.
- **Claude** (Anthropic's AI assistant) designed the engine, wrote the code, the tests and this README.
- Every claim above is backed by the automated tests that run on every push with GitHub Actions.

The point isn't to pretend this was typed by hand. It's to show how to use AI to build something solid: clear requirements, insist on tests, read and question the result.

## License

MIT
