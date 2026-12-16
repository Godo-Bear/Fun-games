// Strands board generator, shared by scripts/strandsGen.ts (fixed puzzles) and Unlimited mode (in the browser).
// Deterministic: the same puzzle id + words always produce the same board.
import type { StrandsLayout, StrandsPuzzle } from '../data/types';

const ROWS = 8;
const COLS = 6;
type Cell = [number, number];

function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}
function rng(seed: number) {
  let a = seed || 1;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Builds an 8×6 board: non-crossing paths that cover every cell, with the spangram touching opposite sides. */
export function generateStrandsLayout(p: StrandsPuzzle, maxAttempts = 20000): StrandsLayout {
  const words = [p.spangram, ...p.words];
  const total = words.reduce((n, w) => n + w.length, 0);
  if (total !== ROWS * COLS) throw new Error(`${p.id}: letters=${total}, need ${ROWS * COLS}`);
  const rand = rng(hash(p.id + words.join()));
  const shuffle = <T,>(a: T[]) => {
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  };

  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    const owner: number[][] = Array.from({ length: ROWS }, () => Array(COLS).fill(-1));
    const edges = new Set<string>(); // consecutive cell pairs already used by paths
    const paths: Cell[][] = [];
    const key = (a: Cell, b: Cell) => {
      const x = a[0] * COLS + a[1];
      const y = b[0] * COLS + b[1];
      return x < y ? `${x}-${y}` : `${y}-${x}`;
    };
    const crosses = (a: Cell, b: Cell) =>
      a[0] !== b[0] && a[1] !== b[1] && edges.has(key([a[0], b[1]], [b[0], a[1]]));

    const remainingFeasible = (remaining: number[]) => {
      // every empty region must be expressible as a sum of some remaining word lengths
      const seen = Array.from({ length: ROWS }, () => Array(COLS).fill(false));
      const sums = new Set<number>([0]);
      for (const l of remaining) for (const s of [...sums]) sums.add(s + l);
      const min = Math.min(...remaining);
      for (let r = 0; r < ROWS; r++)
        for (let c = 0; c < COLS; c++) {
          if (owner[r][c] !== -1 || seen[r][c]) continue;
          let size = 0;
          const stack: Cell[] = [[r, c]];
          seen[r][c] = true;
          while (stack.length) {
            const [y, x] = stack.pop()!;
            size++;
            for (let dy = -1; dy <= 1; dy++)
              for (let dx = -1; dx <= 1; dx++) {
                const ny = y + dy, nx = x + dx;
                if (ny < 0 || nx < 0 || ny >= ROWS || nx >= COLS || seen[ny][nx] || owner[ny][nx] !== -1) continue;
                seen[ny][nx] = true;
                stack.push([ny, nx]);
              }
          }
          if (size < min || !sums.has(size)) return false;
        }
      return true;
    };

    let budget = 4000;
    const place = (idx: number, len: number, path: Cell[], check: (path: Cell[]) => boolean, remaining: number[]): boolean => {
      if (--budget < 0) return false;
      if (path.length === len) return check(path) && (remaining.length === 0 || remainingFeasible(remaining));
      const [r, c] = path[path.length - 1];
      const nbrs: Cell[] = [];
      for (let dy = -1; dy <= 1; dy++)
        for (let dx = -1; dx <= 1; dx++) {
          const ny = r + dy, nx = c + dx;
          if ((dy || dx) && ny >= 0 && nx >= 0 && ny < ROWS && nx < COLS && owner[ny][nx] === -1) nbrs.push([ny, nx]);
        }
      for (const n of shuffle(nbrs)) {
        const prev = path[path.length - 1];
        if (crosses(prev, n)) continue;
        owner[n[0]][n[1]] = idx;
        edges.add(key(prev, n));
        path.push(n);
        if (place(idx, len, path, check, remaining)) return true;
        path.pop();
        edges.delete(key(prev, n));
        owner[n[0]][n[1]] = -1;
      }
      return false;
    };

    // 1) spangram touches two opposite sides
    const vertical = p.spangram.length >= 9 ? rand() < 0.5 : false;
    const starts: Cell[] = vertical
      ? Array.from({ length: COLS }, (_, c) => [0, c] as Cell)
      : Array.from({ length: ROWS }, (_, r) => [r, 0] as Cell);
    const start = starts[Math.floor(rand() * starts.length)];
    const flip = rand() < 0.5;
    const spanCheck = (path: Cell[]) =>
      vertical ? path.some(([r]) => r === ROWS - 1) && path.some(([r]) => r === 0) : path.some(([, c]) => c === COLS - 1) && path.some(([, c]) => c === 0);
    const rest = shuffle(p.words.map((w, i) => ({ w, i: i + 1 }))).sort((a, b) => b.w.length - a.w.length);
    owner[start[0]][start[1]] = 0;
    const sp: Cell[] = [start];
    if (!place(0, p.spangram.length, sp, spanCheck, rest.map((x) => x.w.length))) continue;
    paths[0] = flip ? sp.slice() : sp.slice();

    // 2) remaining words, each starting from the most constrained empty cell
    let ok = true;
    for (let k = 0; k < rest.length && ok; k++) {
      const { w, i } = rest[k];
      const remaining = rest.slice(k + 1).map((x) => x.w.length);
      const empties: { cell: Cell; deg: number; tie: number }[] = [];
      for (let r = 0; r < ROWS; r++)
        for (let c = 0; c < COLS; c++) {
          if (owner[r][c] !== -1) continue;
          let deg = 0;
          for (let dy = -1; dy <= 1; dy++)
            for (let dx = -1; dx <= 1; dx++) {
              const ny = r + dy, nx = c + dx;
              if ((dy || dx) && ny >= 0 && nx >= 0 && ny < ROWS && nx < COLS && owner[ny][nx] === -1) deg++;
            }
          empties.push({ cell: [r, c], deg, tie: rand() });
        }
      // random tie-break keys are drawn up front: a random comparator isn't deterministic across JS engines
      empties.sort((a, b) => a.deg - b.deg || a.tie - b.tie);
      // the most constrained cell must be covered by *some* word; try it as a start (or end, via reversal)
      let placed = false;
      for (const { cell } of empties.slice(0, 2)) {
        for (const reversed of [false, true]) {
          budget = 3000;
          owner[cell[0]][cell[1]] = i;
          const path: Cell[] = [cell];
          if (place(i, w.length, path, () => true, remaining)) {
            paths[i] = reversed ? path.slice().reverse() : path;
            placed = true;
            break;
          }
          owner[cell[0]][cell[1]] = -1;
        }
        if (placed) break;
      }
      if (!placed) ok = false;
    }
    if (!ok) continue;

    const grid: string[][] = Array.from({ length: ROWS }, () => Array(COLS).fill('?'));
    words.forEach((w, i) => paths[i].forEach(([r, c], j) => (grid[r][c] = w[j])));
    return { rows: grid.map((r) => r.join('')), paths: paths.map((pa) => pa.map(([r, c]) => r * COLS + c)) };
  }
  throw new Error(`Could not generate layout for ${p.id}`);
}


/** Picks words from a pool whose letters, with the spangram, total exactly 48 (4–8 words). */
export function pickStrandsWords(spangram: string, pool: string[], rand: () => number): string[] | null {
  const target = ROWS * COLS - spangram.length;
  const keyed = pool.map((w) => ({ w, k: rand() }));
  const order = keyed.sort((a, b) => a.k - b.k).map((x) => x.w);
  const pick: string[] = [];
  const dfs = (i: number, left: number): boolean => {
    if (left === 0) return pick.length >= 4;
    if (pick.length >= 8 || i >= order.length) return false;
    for (let k = i; k < order.length; k++) {
      if (order[k].length > left) continue;
      pick.push(order[k]);
      if (dfs(k + 1, left - order[k].length)) return true;
      pick.pop();
    }
    return false;
  };
  return dfs(0, target) ? pick : null;
}

export { rng as strandsRng, hash as strandsHash };
