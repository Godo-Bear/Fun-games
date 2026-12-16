// Unlimited mode: endless rounds generated from a seed.
//   Word game   — any of ~870 common words (General) or ~160 IP/medtech terms (MedTech)
//   Connections — four categories remixed from every puzzle in the mode (one per colour)
//   Match       — five pairs drawn from all 50 inventor pairs in the mode
// Rounds use ids like "x-general-wordle-123456"; they never count toward streaks or leaderboards.
import type { ConnectionsPuzzle, GameId, InventorsPuzzle, Mode, StrandsLayout, StrandsPuzzle, WordlePuzzle } from '../data/types';
import { STRANDS_BANK } from '../data/strandsBank';
import { STRANDS_LAYOUTS } from '../data/strandsLayouts';
import { MINI_BANK_GENERAL, MINI_BANK_MEDTECH } from '../data/miniBank';
import { fillLattice } from './miniFill';
import type { MiniPuzzle } from '../data/types';
import { generateStrandsLayout, pickStrandsWords, strandsHash, strandsRng } from './strandsBoard';
import { PUZZLES } from '../data';
import { GENERAL_ANSWERS, MEDTECH_ANSWERS } from '../data/dictionary/unlimitedWords';
import { seededShuffle } from './daily';
import { removeKeysStartingWith } from './storage';

export const UNLIMITED_GAMES: GameId[] = ['wordle', 'connections', 'strands', 'mini', 'inventors'];

export const unlimitedId = (mode: Mode, game: GameId, n: number) => `x-${mode}-${game}-${n}`;
export const newUnlimitedId = (mode: Mode, game: GameId) => {
  // forget the previous unlimited board for this game so storage doesn't grow
  removeKeysStartingWith(`board:x-${mode}-${game}-`);
  return unlimitedId(mode, game, Math.floor(Math.random() * 1e9));
};

export function parseUnlimited(id: string): { mode: Mode; game: GameId; n: number } | null {
  const m = /^x-(medtech|general)-(wordle|connections|strands|mini|inventors)-(\d{1,10})$/.exec(id);
  return m ? { mode: m[1] as Mode, game: m[2] as GameId, n: Number(m[3]) } : null;
}

export const isUnlimited = (id: string) => id.startsWith('x-');

function wordle(mode: Mode, id: string): WordlePuzzle {
  const set = PUZZLES[mode].wordle;
  const pool = [...new Set([...(mode === 'general' ? GENERAL_ANSWERS : MEDTECH_ANSWERS).split(' '), ...set.map((p) => p.answer)])];
  const answer = seededShuffle(pool, id)[0];
  return { id, answer, blurb: set.find((p) => p.answer === answer)?.blurb };
}

function connections(mode: Mode, id: string): ConnectionsPuzzle {
  const all = PUZZLES[mode].connections.flatMap((p) => p.groups);
  const byLevel = [0, 1, 2, 3].map((lvl) => seededShuffle(all.filter((g) => g.level === lvl), `${id}:${lvl}`));
  // first combination (one per colour) with no repeated words; there are thousands to choose from
  for (const a of byLevel[0])
    for (const b of byLevel[1])
      for (const c of byLevel[2])
        for (const d of byLevel[3]) {
          const words = [a, b, c, d].flatMap((g) => g.words);
          if (new Set(words).size === 16) return { id, groups: [a, b, c, d] };
        }
  return { id, groups: PUZZLES[mode].connections[0].groups };
}

function inventors(mode: Mode, id: string): InventorsPuzzle {
  const pairs = seededShuffle(
    PUZZLES[mode].inventors.flatMap((p) => p.pairs),
    id,
  );
  const picked: typeof pairs = [];
  for (const p of pairs) {
    if (picked.length === 5) break;
    if (!picked.some((q) => q.inventor === p.inventor || q.invention === p.invention)) picked.push(p);
  }
  return { id, title: 'Unlimited mix', pairs: picked };
}

/** A theme from the bank, a random word mix that fills the board, and a freshly generated board. */
export function unlimitedStrands(mode: Mode, id: string): { puzzle: StrandsPuzzle; layout: StrandsLayout } {
  const rand = strandsRng(strandsHash(id));
  const themes = STRANDS_BANK[mode];
  for (let tries = 0; tries < 20; tries++) {
    const theme = themes[Math.floor(rand() * themes.length)];
    const words = pickStrandsWords(theme.spangram, theme.words, rand);
    if (!words) continue;
    const puzzle: StrandsPuzzle = { id, clue: theme.clue, spangram: theme.spangram, words };
    try {
      return { puzzle, layout: generateStrandsLayout(puzzle, 150) };
    } catch {
      /* hard mix: try another */
    }
  }
  const fixed = PUZZLES[mode].strands[0];
  return { puzzle: { ...fixed, id }, layout: STRANDS_LAYOUTS[fixed.id] };
}

/** Clued 5-letter words for a mode: bank words plus every 5-letter answer from the fixed Minis. */
function miniClues(mode: Mode) {
  const fromMinis = (m: Mode) =>
    Object.fromEntries(PUZZLES[m].mini.flatMap((p) => Object.entries(p.clues)).filter(([w]) => w.length === 5));
  const general = { ...MINI_BANK_GENERAL, ...fromMinis('general') };
  if (mode === 'general') return { clues: general, themed: Object.keys(general) };
  const medtech = { ...MINI_BANK_MEDTECH, ...fromMinis('medtech') };
  return { clues: { ...general, ...medtech }, themed: Object.keys(MINI_BANK_MEDTECH) };
}

/** A fresh lattice crossword; in MedTech mode the top row is always an IP or medtech word. */
export function unlimitedMini(mode: Mode, id: string): MiniPuzzle {
  const { clues, themed } = miniClues(mode);
  const rand = strandsRng(strandsHash(id));
  const grid = fillLattice(Object.keys(clues), rand, themed) ?? PUZZLES[mode].mini[0].grid;
  const answers = [grid[0], grid[2], grid[4], ...[0, 2, 4].map((c) => grid.map((r) => r[c]).join(''))];
  return { id, title: 'Unlimited grid', grid, clues: Object.fromEntries(answers.map((w) => [w, clues[w] ?? ''])) };
}

export function unlimitedPuzzle(mode: Mode, game: GameId, id: string) {
  if (game === 'wordle') return wordle(mode, id);
  if (game === 'connections') return connections(mode, id);
  return inventors(mode, id);
}
