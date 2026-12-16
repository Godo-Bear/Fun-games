import type { GameId, Mode, PuzzleSet } from './types';
import { medtechPuzzles } from './medtechPuzzles';
import { dailyIndex } from '../lib/daily';

export const PUZZLES: Record<Mode, PuzzleSet> = {
  medtech: medtechPuzzles,
};

export const GAME_ORDER: GameId[] = ['wordle', 'connections', 'strands', 'mini', 'inventors', 'clues'];

export interface GameMeta {
  name: Record<Mode, string>;
  tagline: Record<Mode, string>;
  /** card colour */
  color: string;
  darkColor: string;
}

export const GAMES: Record<GameId, GameMeta> = {
  wordle: {
    name: { medtech: 'Lodged' },
    tagline: { medtech: 'Guess the five-letter IP or medtech term in six tries.' },
    color: '#6aaa64',
    darkColor: '#538d4e',
  },
  connections: {
    name: { medtech: 'Common Knowledge' },
    tagline: { medtech: 'Sort sixteen terms into four groups that share a common thread.' },
    color: '#b4a7d6',
    darkColor: '#7d6fb0',
  },
  strands: {
    name: { medtech: 'Sutures' },
    tagline: { medtech: 'Stitch letters into theme words and find the spangram.' },
    color: '#a8d8cf',
    darkColor: '#4f9a8c',
  },
  mini: {
    name: { medtech: 'The Mini Spec' },
    tagline: { medtech: 'Solve a bite-sized crossword in a couple of minutes.' },
    color: '#95befa',
    darkColor: '#4a78c2',
  },
  inventors: {
    name: { medtech: 'Brainchild' },
    tagline: { medtech: 'Match medical breakthroughs to the people behind them.' },
    color: '#f6b47b',
    darkColor: '#b8733b',
  },
  clues: {
    name: { medtech: 'Spec Sleuth' },
    tagline: { medtech: 'Name the medical invention from five ever-easier clues.' },
    color: '#f2a7b8',
    darkColor: '#b35d72',
  },
};

export const MODE_LABEL: Record<Mode, { short: string; long: string; emoji: string; masthead: string }> = {
  medtech: { short: 'MedTech & Patents', long: 'IP Australia & MedTech', emoji: '🔬', masthead: 'Patently' },
};

export function puzzleList(mode: Mode, game: GameId): { id: string; title?: string }[] {
  return PUZZLES[mode][game];
}

export function dailyPuzzleId(mode: Mode, game: GameId) {
  const list = puzzleList(mode, game);
  return list[dailyIndex(list.length)].id;
}

/** Finds which mode/game/index a puzzle id belongs to. */
export function locatePuzzle(id: string): { mode: Mode; game: GameId; index: number } | null {
  for (const mode of ['medtech'] as Mode[])
    for (const game of GAME_ORDER) {
      const index = (PUZZLES[mode][game] as { id: string }[]).findIndex((p) => p.id === id);
      if (index >= 0) return { mode, game, index };
    }
  return null;
}
