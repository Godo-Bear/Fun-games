import type { MiniPuzzle } from '../data/types.ts';

export const N = 5;
export type Dir = 'across' | 'down';

export interface Entry {
  num: number;
  dir: Dir;
  cells: number[];
  answer: string;
  clue: string;
}

/** Computes numbering and entries for a 5×5 grid. Exported for the verifier. */
export function buildEntries(puzzle: MiniPuzzle) {
  const g = puzzle.grid;
  const black = (r: number, c: number) => r < 0 || c < 0 || r >= N || c >= N || g[r][c] === '#';
  const numbers: (number | null)[] = Array(N * N).fill(null);
  const entries: Entry[] = [];
  let num = 0;
  for (let r = 0; r < N; r++)
    for (let c = 0; c < N; c++) {
      if (black(r, c)) continue;
      const startsAcross = black(r, c - 1) && !black(r, c + 1);
      const startsDown = black(r - 1, c) && !black(r + 1, c);
      if (!startsAcross && !startsDown) continue;
      num++;
      numbers[r * N + c] = num;
      if (startsAcross) {
        const cells: number[] = [];
        for (let k = c; !black(r, k); k++) cells.push(r * N + k);
        const answer = cells.map((i) => g[Math.floor(i / N)][i % N]).join('');
        entries.push({ num, dir: 'across', cells, answer, clue: puzzle.clues[answer] ?? '' });
      }
      if (startsDown) {
        const cells: number[] = [];
        for (let k = r; !black(k, c); k++) cells.push(k * N + c);
        const answer = cells.map((i) => g[Math.floor(i / N)][i % N]).join('');
        entries.push({ num, dir: 'down', cells, answer, clue: puzzle.clues[answer] ?? '' });
      }
    }
  const ordered = [...entries.filter((e) => e.dir === 'across'), ...entries.filter((e) => e.dir === 'down')];
  return { numbers, entries: ordered };
}

