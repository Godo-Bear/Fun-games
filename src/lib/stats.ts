import type { Difficulty } from './difficulty';
import type { GameId, Mode } from '../data/types';
import { readJSON, writeJSON } from './storage';
import { todayNumber } from './daily';

export interface PuzzleResult {
  won: boolean;
  /** wordle: guesses used; connections: mistakes; strands: hints used; mini: seconds */
  score: number;
  /** Mini: solved with Check/Reveal help */
  helped?: boolean;
  day?: number;
  /** level it was played on (missing = original rules, i.e. Hard) */
  difficulty?: Difficulty;
}

export interface GameStats {
  played: number;
  wins: number;
  currentStreak: number;
  maxStreak: number;
  lastDailyDay: number | null;
  lastDailyWon: boolean;
  /** the streak to build on today (today's dailies can each extend it once) */
  streakBase?: number;
  results: Record<string, PuzzleResult>;
}

const empty = (): GameStats => ({
  played: 0,
  wins: 0,
  currentStreak: 0,
  maxStreak: 0,
  lastDailyDay: null,
  lastDailyWon: false,
  results: {},
});

/** Unlimited rounds keep separate stats so they never touch streaks or leaderboards. */
const key = (mode: Mode, game: GameId, unlimited = false) => `${unlimited ? 'ustats' : 'stats'}:${mode}:${game}`;

export function getStats(mode: Mode, game: GameId, unlimited = false): GameStats {
  return { ...empty(), ...readJSON<GameStats>(key(mode, game, unlimited), empty()) };
}

/** Records a finished puzzle once. Only today's daily puzzle affects the streak. */
export function recordResult(mode: Mode, game: GameId, puzzleId: string, result: PuzzleResult, isDaily: boolean) {
  // practice rounds outside the archive keep their own stats; today's daily (even an AI-made or generated one) uses the main stats
  if (!isDaily && /^(x|ai|d)-/.test(puzzleId)) {
    const u = getStats(mode, game, true);
    if (u.results[puzzleId]) return u;
    u.results[puzzleId] = result;
    // keep the last 200 rounds for the distribution chart
    const ids = Object.keys(u.results);
    for (const id of ids.slice(0, Math.max(0, ids.length - 200))) delete u.results[id];
    u.played += 1;
    if (result.won) u.wins += 1;
    writeJSON(key(mode, game, true), u);
    window.dispatchEvent(new Event('dailyfiling:unlimited'));
    return u;
  }
  const s = getStats(mode, game);
  if (s.results[puzzleId]) return s;
  const today = todayNumber();
  // one daily per game per level per day counts (e.g. if a daily changes after a puzzle-list update)
  const level = result.difficulty ?? 'hard';
  if (isDaily && Object.values(s.results).some((r) => r.day === today && (r.difficulty ?? 'hard') === level)) isDaily = false;
  s.results[puzzleId] = isDaily ? { ...result, day: today } : result;
  s.played += 1;
  if (result.won) s.wins += 1;
  if (isDaily) {
    // the streak counts days with at least one daily won
    if (s.lastDailyDay !== today) {
      s.streakBase = s.lastDailyDay === today - 1 && s.lastDailyWon ? s.currentStreak : 0;
      s.lastDailyDay = today;
      s.lastDailyWon = false;
    } else if (s.streakBase === undefined) {
      s.streakBase = s.lastDailyWon ? Math.max(0, s.currentStreak - 1) : 0; // played today before levels had their own dailies
    }
    if (result.won) {
      s.currentStreak = s.streakBase + 1;
      s.lastDailyWon = true;
      s.maxStreak = Math.max(s.maxStreak, s.currentStreak);
    } else if (!s.lastDailyWon) {
      s.currentStreak = 0;
    }
  }
  writeJSON(key(mode, game), s);
  window.dispatchEvent(new Event('dailyfiling:stats'));
  return s;
}

/** Adds a result played on another device (no streak change). */
export function importResult(mode: Mode, game: GameId, puzzleId: string, result: PuzzleResult) {
  const s = getStats(mode, game);
  if (s.results[puzzleId]) return;
  s.results[puzzleId] = result;
  s.played += 1;
  if (result.won) s.wins += 1;
  writeJSON(key(mode, game), s);
}

/** Streak as it should be displayed today (it lapses if yesterday's daily was missed). */
export function displayStreak(s: GameStats): number {
  if (s.lastDailyDay === null || !s.lastDailyWon) return 0;
  return s.lastDailyDay >= todayNumber() - 1 ? s.currentStreak : 0;
}
