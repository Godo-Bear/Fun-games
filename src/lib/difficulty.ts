// Difficulty: Easy, Medium or Hard. Everyone gets the same puzzle (one daily for all); difficulty changes how
// much help you get. Hard is the original rules. The level is fixed when a puzzle is started, so switching
// mid-game doesn't change a board already in progress. Points scale with difficulty.
import { useEffect, useState } from 'react';
import { readJSON, writeJSON } from './storage';

export type Difficulty = 'easy' | 'medium' | 'hard';
export const DIFFICULTIES: Difficulty[] = ['easy', 'medium', 'hard'];

export const DIFFICULTY_LABEL: Record<Difficulty, string> = { easy: 'Easy', medium: 'Medium', hard: 'Hard' };

export const RULES = {
  easy: { wordleGuesses: 8, mistakes: 6, strandsHintCost: 1, freeCheck: true, freeReveal: true, extraClueGuesses: 2, claimChecks: 6 },
  medium: { wordleGuesses: 7, mistakes: 5, strandsHintCost: 2, freeCheck: true, freeReveal: false, extraClueGuesses: 1, claimChecks: 5 },
  hard: { wordleGuesses: 6, mistakes: 4, strandsHintCost: 3, freeCheck: false, freeReveal: false, extraClueGuesses: 0, claimChecks: 4 },
} as const satisfies Record<Difficulty, Record<string, number | boolean>>;

/** Share of the points a solve earns: harder levels are worth more. */
export const POINT_FACTOR: Record<Difficulty, number> = { easy: 0.5, medium: 0.75, hard: 1 };

const EVENT = 'dailyfiling:difficulty';

export function getDifficulty(): Difficulty {
  const d = readJSON<Difficulty>('difficulty', 'medium');
  return DIFFICULTIES.includes(d) ? d : 'medium';
}

export function setDifficulty(d: Difficulty) {
  writeJSON('difficulty', d);
  window.dispatchEvent(new Event(EVENT));
}

export function useDifficulty(): [Difficulty, (d: Difficulty) => void] {
  const [d, setD] = useState(getDifficulty);
  useEffect(() => {
    const on = () => setD(getDifficulty());
    window.addEventListener(EVENT, on);
    return () => window.removeEventListener(EVENT, on);
  }, []);
  return [d, setDifficulty];
}

/** A board's difficulty: boards saved before difficulty existed were played on the original (Hard) rules. */
export const boardDifficulty = (saved: { difficulty?: Difficulty }): Difficulty => saved.difficulty ?? 'hard';
