// Inkspill rules: your ink starts in the top-left corner. Pick a colour and your
// whole puddle turns that colour, soaking up every touching cell of the same colour.
// Fill the page with one colour before you run out of drops. Stones (walls) never take ink.

export const WALL = -1;
export type Event = { type: 'spill'; color: number; gained: number[] } | { type: 'win' } | { type: 'lose' } | { type: 'same' };

export function rng(seed: number) {
  let s = seed >>> 0 || 1;
  return () => { s ^= s << 13; s >>>= 0; s ^= s >> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
}

export interface Page { name: string; n: number; colors: number; walls: number; slack: number; seed: number }
export const PAGES: Page[] = [
  { name: 'First Drop', n: 6, colors: 3, walls: 0, slack: 3, seed: 11 },
  { name: 'Puddle', n: 8, colors: 4, walls: 0, slack: 3, seed: 23 },
  { name: 'Splash', n: 10, colors: 4, walls: 0, slack: 2, seed: 37 },
  { name: 'Rain Garden', n: 10, colors: 5, walls: 6, slack: 2, seed: 41 },
  { name: 'Ripples', n: 12, colors: 5, walls: 0, slack: 2, seed: 53 },
  { name: 'Stepping Stones', n: 12, colors: 5, walls: 14, slack: 2, seed: 67 },
  { name: 'Watercolour', n: 14, colors: 6, walls: 0, slack: 2, seed: 79 },
  { name: 'Riverbed', n: 14, colors: 6, walls: 20, slack: 1, seed: 83 },
  { name: 'Big Wash', n: 16, colors: 6, walls: 0, slack: 1, seed: 97 },
  { name: 'Rockpool', n: 16, colors: 6, walls: 28, slack: 1, seed: 101 },
  { name: 'Monsoon', n: 18, colors: 6, walls: 18, slack: 1, seed: 113 },
  { name: 'Masterpiece', n: 18, colors: 7, walls: 24, slack: 1, seed: 127 },
];

const nbrs = (i: number, n: number) => {
  const r = Math.floor(i / n), c = i % n, out: number[] = [];
  if (r > 0) out.push(i - n); if (r < n - 1) out.push(i + n); if (c > 0) out.push(i - 1); if (c < n - 1) out.push(i + 1);
  return out;
};

/** Cells currently in the player's puddle (connected to the corner, same colour). */
export function region(cells: number[], n: number) {
  const col = cells[0], seen = new Uint8Array(cells.length), out = [0];
  seen[0] = 1;
  for (let k = 0; k < out.length; k++) for (const j of nbrs(out[k], n)) if (!seen[j] && cells[j] === col) { seen[j] = 1; out.push(j); }
  return out;
}
function apply(cells: number[], n: number, color: number) {
  const reg = region(cells, n);
  for (const i of reg) cells[i] = color;
  return reg.length;
}
const done = (cells: number[]) => cells.every(c => c === WALL || c === cells[0]);

/** The solver's choice: two-step look-ahead on how much ink the puddle gains. */
export function bestColor(cells: number[], n: number, colors: number) {
  const base = region(cells, n).length;
  let bestC = -1, bestScore = -1;
  for (let a = 0; a < colors; a++) {
    if (a === cells[0]) continue;
    const one = [...cells]; apply(one, n, a);
    const s1 = region(one, n).length;
    if (s1 === base) continue;
    let s2 = s1;
    if (done(one)) s2 = Infinity;
    else for (let b = 0; b < colors; b++) { if (b === a) continue; const two = [...one]; apply(two, n, b); s2 = Math.max(s2, region(two, n).length); }
    const score = s2 * 1000 + s1;
    if (score > bestScore) { bestScore = score; bestC = a; }
  }
  return bestC;
}

/** A good (not perfect) solver: how many drops the look-ahead needs from here. */
export function solveMoves(start: number[], n: number, colors: number, cap = 200) {
  const cells = [...start];
  let moves = 0;
  while (!done(cells) && moves < cap) { apply(cells, n, bestColor(cells, n, colors)); moves++; }
  return moves;
}

export function makeCells(p: Page) {
  const r = rng(p.seed * 7919);
  for (;;) {
    const cells = Array.from({ length: p.n * p.n }, () => Math.floor(r() * p.colors));
    let placed = 0;
    while (placed < p.walls) {
      const i = Math.floor(r() * cells.length);
      if (i === 0 || cells[i] === WALL || i === 1 || i === p.n) continue;
      cells[i] = WALL; placed++;
    }
    // every open cell must be reachable from the corner
    const seen = new Uint8Array(cells.length), q = [0]; seen[0] = 1;
    for (let k = 0; k < q.length; k++) for (const j of nbrs(q[k], p.n)) if (!seen[j] && cells[j] !== WALL) { seen[j] = 1; q.push(j); }
    if (q.length === cells.filter(c => c !== WALL).length) return cells;
  }
}

export class Spill {
  cells: number[];
  n: number;
  colors: number;
  moves = 0;
  limit: number;
  par: number;
  over = false;
  won = false;
  events: Event[] = [];
  history: number[][] = [];
  constructor(public page: Page, cells?: number[]) {
    this.n = page.n; this.colors = page.colors;
    this.cells = cells ?? makeCells(page);
    this.par = solveMoves(this.cells, this.n, this.colors);
    this.limit = this.par + page.slack;
  }
  get owned() { return region(this.cells, this.n); }
  get left() { return this.limit - this.moves; }
  pick(color: number) {
    if (this.over) return;
    if (color === this.cells[0] || color < 0 || color >= this.colors) { this.events.push({ type: 'same' }); return; }
    const before = new Set(this.owned);
    this.history.push([...this.cells]);
    apply(this.cells, this.n, color);
    this.moves++;
    const gained = this.owned.filter(i => !before.has(i));
    this.events.push({ type: 'spill', color, gained });
    if (done(this.cells)) { this.over = true; this.won = true; this.events.push({ type: 'win' }); }
    else if (this.moves >= this.limit) { this.over = true; this.events.push({ type: 'lose' }); }
  }
  undo() {
    if (this.over || !this.history.length) return false;
    this.cells = this.history.pop()!;
    this.moves--;
    return true;
  }
  /** ★★★ for matching the solver, ★★ for using up to half the spare drops, ★ for any finish. */
  stars() { return !this.won ? 0 : this.moves <= this.par ? 3 : this.moves <= this.par + Math.ceil(this.page.slack / 2) ? 2 : 1; }
  /** How many cells each colour would add right now (for the hint glow). */
  gains() {
    const base = this.owned.length;
    return Array.from({ length: this.colors }, (_, c) => {
      if (c === this.cells[0]) return 0;
      const t = [...this.cells]; apply(t, this.n, c); return region(t, this.n).length - base;
    });
  }
  drain() { const e = this.events; this.events = []; return e; }
}
