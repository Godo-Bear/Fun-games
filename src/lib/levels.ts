// How hard each puzzle is, so Easy, Medium and Hard rounds get puzzles at their level (not just more or less help).
//   • Hand-graded: the built-in clue and inventor-matching puzzles, by how well known the answers are.
//   • Measured: claims by how many features they have, word-game answers by how common their letters are,
//     Sutures themes by word length, Common Knowledge by which colour groups go in, and (in MedTech mode)
//     Easy minis use everyday words only.
// Rounds carry their level in the id: d-<mode>-<game>-<day>[-e|-m] (no suffix = Hard) and
// x-<mode>-<game>-<n>[-e|-m|-h] (no suffix = any level, e.g. races and rounds from before levels).
import type { ClaimPuzzle, GameId } from '../data/types';
import type { Difficulty } from './difficulty';

export const LEVEL_SUFFIX: Record<Difficulty, string> = { easy: 'e', medium: 'm', hard: 'h' };

/** The level a generated or practice round was made for, or null for "any". */
export function levelOfRound(id: string): Difficulty | null {
  const suffix = /-([emh])$/.exec(id)?.[1];
  const level = suffix === 'e' ? 'easy' : suffix === 'm' ? 'medium' : suffix === 'h' ? 'hard' : null;
  if (id.startsWith('d-')) return level ?? 'hard';
  return id.startsWith('x-') ? level : null;
}

// ---- hand-graded built-in puzzles ----
const GRADED: Record<string, Difficulty> = {
  // Spec Sleuth (MedTech clues)
  mq02: 'easy', mq03: 'easy', mq07: 'easy', mq08: 'easy', mq21: 'easy', mq24: 'easy', mq29: 'easy', mq30: 'easy',
  mq01: 'medium', mq04: 'medium', mq06: 'medium', mq10: 'medium', mq22: 'medium', mq26: 'medium', mq28: 'medium',
  mq05: 'hard', mq09: 'hard', mq23: 'hard', mq25: 'hard', mq27: 'hard',
  mq18: 'easy', mq12: 'easy', mq11: 'medium', mq17: 'medium', mq19: 'medium', mq15: 'medium', mq16: 'medium', mq14: 'hard', mq13: 'hard', mq20: 'hard',
  // Eureka! (General clues)
  gq01: 'easy', gq02: 'easy', gq07: 'easy', gq10: 'easy', gq21: 'easy', gq23: 'easy', gq24: 'easy', gq29: 'easy',
  gq03: 'medium', gq05: 'medium', gq06: 'medium', gq08: 'medium', gq22: 'medium', gq25: 'medium', gq26: 'medium', gq27: 'medium', gq28: 'medium',
  gq04: 'hard', gq09: 'hard', gq30: 'hard',
  gq11: 'easy', gq13: 'easy', gq15: 'easy', gq14: 'easy', gq12: 'medium', gq17: 'medium', gq18: 'medium', gq20: 'medium', gq16: 'hard', gq19: 'hard',
  // Brainchild (MedTech inventors)
  mi01: 'easy', mi03: 'easy', mi04: 'easy', mi06: 'easy', mi08: 'easy',
  mi02: 'medium', mi05: 'medium', mi07: 'medium', mi10: 'medium', mi11: 'medium', mi15: 'medium', mi17: 'medium', mi19: 'medium', mi20: 'medium',
  mi09: 'hard', mi12: 'hard', mi13: 'hard', mi14: 'hard', mi16: 'hard', mi18: 'hard',
  // Brainwave (General inventors)
  gi02: 'easy', gi03: 'easy', gi04: 'easy', gi07: 'easy',
  gi05: 'medium', gi06: 'medium', gi08: 'medium', gi09: 'medium',
  gi01: 'hard', gi10: 'hard',
};

/** Clue sets built from inventor pairs (less polished clues) count as Hard. */
export const GRADED_BUILT_CLUE: Difficulty = 'hard';

/** A built-in puzzle's level, or null when the game has no grading for it. */
export function archiveLevel(game: GameId, puzzle: { id: string }): Difficulty | null {
  if (game === 'claims') {
    const features = (puzzle as ClaimPuzzle).parts.length - 2;
    return features <= 4 ? 'easy' : features === 5 ? 'medium' : 'hard';
  }
  return GRADED[puzzle.id] ?? null;
}

/** Claims at a level: Medium also takes the longest claims, as there are few 6-feature ones. */
export const claimFits = (features: number, level: Difficulty) => (level === 'easy' ? features <= 4 : level === 'medium' ? features === 5 : features >= 5);

// ---- measured ----
const LETTER_ORDER = 'eariotnslcudpmhgbfywkvxzjq';
/** Higher = easier to guess: common letters, no repeats. */
export function wordEase(word: string): number {
  const w = word.toLowerCase();
  const distinct = new Set(w);
  let score = 0;
  for (const c of distinct) score += LETTER_ORDER.length - Math.max(0, LETTER_ORDER.indexOf(c));
  return score - (w.length - distinct.size) * 12;
}

/** The third of a list (sorted easiest first) that suits a level. */
export function thirdFor<T>(sortedEasyFirst: T[], level: Difficulty): T[] {
  const n = sortedEasyFirst.length;
  if (n < 6) return sortedEasyFirst;
  const a = Math.floor(n / 3);
  const b = Math.floor((2 * n) / 3);
  return level === 'easy' ? sortedEasyFirst.slice(0, a) : level === 'medium' ? sortedEasyFirst.slice(a, b) : sortedEasyFirst.slice(b);
}

/** Colour groups (0 yellow … 3 purple) a Common Knowledge round is built from at each level; they're relabelled 0–3. */
export const CONNECTION_LEVELS: Record<Difficulty, number[]> = { easy: [0, 0, 1, 1], medium: [0, 1, 1, 2], hard: [0, 1, 2, 3] };
