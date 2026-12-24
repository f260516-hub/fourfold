import { Board, COLS, ROWS } from './board.js';
import { describeScore } from './engine.js';

const HUMAN = 1, ENGINE = 2;
const $ = (id) => document.getElementById(id);
const boardEl = $('board');
let board = new Board();
let humanPlays = HUMAN;
let busy = false;
let requestId = 0;
const score = { 1: 0, 2: 0, d: 0 };

const worker = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' });
const pending = new Map();
worker.onmessage = (e) => { const cb = pending.get(e.data.id); if (cb) { pending.delete(e.data.id); cb(e.data); } };
function ask(msg) {
  const id = ++requestId;
  return new Promise((resolve) => { pending.set(id, resolve); worker.postMessage({ id, ...msg }); });
}

// Build the grid: one focusable column element per column, cells top to bottom.
const cellEls = [];
for (let c = 0; c < COLS; c++) {
  const col = document.createElement('div');
  col.className = 'col'; col.tabIndex = 0; col.setAttribute('role', 'button');
  col.setAttribute('aria-label', `Drop in column ${c + 1}`);
  col.addEventListener('click', () => humanMove(c));
  col.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') humanMove(c); });
  cellEls[c] = [];
  for (let r = ROWS - 1; r >= 0; r--) {
    const cell = document.createElement('div');
    cell.className = 'cell';
    col.appendChild(cell);
    cellEls[c][r] = cell;
  }
  boardEl.appendChild(col);
}
document.addEventListener('keydown', (e) => { if (e.key >= '1' && e.key <= '7' && !e.target.closest('select')) humanMove(Number(e.key) - 1); });

function render(animate = -1) {
  const last = board.moves[board.moves.length - 1];
  for (let c = 0; c < COLS; c++) for (let r = 0; r < ROWS; r++) {
    const v = board.get(c, r);
    const el = cellEls[c][r];
    el.className = 'cell' + (v ? ` p${v === humanPlays ? 1 : 2}` : '');
    if (c === last && r === board.heights[c] - 1) el.classList.add('last');
  }
  if (animate >= 0) cellEls[animate][board.heights[animate] - 1].classList.add('drop');
  const win = board.winningCells();
  if (win) for (const i of win) cellEls[Math.floor(i / ROWS)][i % ROWS].classList.add('win');
  $('moves').textContent = board.moves.map((c) => c + 1).join('') || '-';
  $('w1').textContent = score[1]; $('w2').textContent = score[2]; $('wd').textContent = score.d;
}

function gameOver() {
  const w = board.winner();
  if (w) { const human = w === humanPlays; score[human ? 1 : 2]++; $('status').textContent = human ? 'You win!' : 'Engine wins'; return true; }
  if (board.isFull()) { score.d++; $('status').textContent = 'Draw'; return true; }
  return false;
}

function clearHints() { $('hints').innerHTML = ''; }

async function engineMove() {
  busy = true;
  $('status').textContent = 'Engine is thinking…';
  const t0 = performance.now();
  const r = await ask({ type: 'move', moves: board.moves, level: $('level').value });
  const ms = Math.max(1, performance.now() - t0);
  board.play(r.move);
  $('s-depth').textContent = r.depth;
  $('s-nodes').textContent = (r.nodes || 0).toLocaleString();
  $('s-nps').textContent = `${Math.round((r.nodes || 0) / ms * 1000).toLocaleString()} positions/s`;
  $('s-eval').textContent = describeScore(r.score) || '-';
  render(r.move);
  busy = false;
  if (!gameOver()) $('status').textContent = 'Your move';
}

async function humanMove(c) {
  if (busy || board.winner() || board.isFull() || board.toMove !== humanPlays || !board.canPlay(c)) return;
  clearHints();
  board.play(c);
  render(c);
  if (gameOver()) { render(); return; }
  await engineMove();
  render();
}

$('new').onclick = () => { if (busy) return; board = new Board(); humanPlays = HUMAN; clearHints(); render(); $('status').textContent = 'Your move'; };
$('swap').onclick = async () => { if (busy || board.moves.length) return; humanPlays = ENGINE; await engineMove(); render(); };
$('undo').onclick = () => {
  if (busy || !board.moves.length) return;
  board.undo();
  if (board.toMove !== humanPlays && board.moves.length) board.undo();
  clearHints(); render(); $('status').textContent = 'Your move';
};
$('hint').onclick = async () => {
  if (busy || board.winner() || board.isFull() || board.toMove !== humanPlays) return;
  busy = true; $('status').textContent = 'Analysing every column…';
  const { scores } = await ask({ type: 'analyze', moves: board.moves, depth: 9 });
  busy = false;
  const best = Math.max(...scores.filter((s) => s !== null));
  const el = $('hints'); el.innerHTML = '';
  scores.forEach((s) => {
    const span = document.createElement('span');
    if (s === null) span.textContent = '';
    else {
      span.textContent = Math.abs(s) > 999000 ? (s > 0 ? 'win' : 'loss') : String(s);
      if (s === best) span.className = 'good'; else if (s < -999000) span.className = 'bad';
    }
    el.appendChild(span);
  });
  $('status').textContent = 'Green marks the strongest column';
};

render();
