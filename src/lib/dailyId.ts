// Which puzzles are today's dailies for each game. Every game has three a day, one per level, each a
// different puzzle, and each one scores (harder levels score more):
//   Hard   — the puzzle the AI made last night for that game and mode (ai-…-<day>-0). If last night's run
//            didn't make one, Lodged, Sutures and the Mini use a round generated just for today
//            (d-<mode>-<game>-<day>) and the other games use the archive rotation.
//   Medium — the AI's second puzzle for the day (ai-…-<day>-1), or a round generated for today (d-…-<day>-m)
//   Easy   — the AI's third puzzle for the day (ai-…-<day>-2), or a round generated for today (d-…-<day>-e)
// A daily is always played on its own level, whatever level is picked for practice.
import type { GameId, Mode } from '../data/types';
import { locatePuzzle, puzzleList } from '../data';
import { archiveLevel } from './levels';
import { dailyIndex, todayNumber } from './daily';
import { todaysAiDaily } from './aiPool';
import { DIFFICULTIES, getDifficulty, type Difficulty } from './difficulty';
import { parseUnlimited } from './unlimited';

const GENERATED: GameId[] = ['wordle', 'strands', 'mini'];

export const generatedDailyId = (mode: Mode, game: GameId, day = todayNumber()) => `d-${mode}-${game}-${day}`;

/** Today's Hard daily (the original, one-a-day daily). */
export function todaysDailyId(mode: Mode, game: GameId): string {
  return todaysAiDaily(mode, game) ?? (GENERATED.includes(game) ? generatedDailyId(mode, game) : hardRotationId(mode, game));
}

/** The built-in puzzle for today's Hard daily when there's no AI one: the rotation skips puzzles graded Easy. */
function hardRotationId(mode: Mode, game: GameId): string {
  const all = puzzleList(mode, game);
  const list = all.filter((p) => archiveLevel(game, p) !== 'easy');
  const pick = list.length ? list : all;
  return pick[dailyIndex(pick.length)].id;
}

/** Today's three dailies for a game, by level. */
export function todaysDailies(mode: Mode, game: GameId, day = todayNumber()): Record<Difficulty, string> {
  return {
    easy: todaysAiDaily(mode, game, day, 2) ?? `${generatedDailyId(mode, game, day)}-e`,
    medium: todaysAiDaily(mode, game, day, 1) ?? `${generatedDailyId(mode, game, day)}-m`,
    hard: todaysDailyId(mode, game),
  };
}

/** Today's daily at the level picked on the home page. */
export const todaysDailyAt = (mode: Mode, game: GameId, level: Difficulty = getDifficulty()) => todaysDailies(mode, game)[level];

/** The level of today's daily with this id, or null when it isn't one of today's dailies. */
export function dailyLevelOf(id: string): Difficulty | null {
  const loc = locatePuzzle(id) ?? parseUnlimited(id);
  if (!loc) return null;
  const dailies = todaysDailies(loc.mode, loc.game);
  return DIFFICULTIES.find((d) => dailies[d] === id) ?? null;
}

export const isTodaysDaily = (id: string) => dailyLevelOf(id) !== null;

/** The level a new board starts on: a daily's own level, otherwise the level picked for practice. */
export const startDifficulty = (id: string): Difficulty => dailyLevelOf(id) ?? getDifficulty();
