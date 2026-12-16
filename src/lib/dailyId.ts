// Which puzzle is today's daily for each game.
// The daily is always something nobody can have played in practice: the puzzle the AI made last night
// for that game and mode (server/aiGen.ts). If last night's run didn't make one, Lodged, Sutures and the Mini
// use a round generated just for today (id d-<mode>-<game>-<day>) and the other games use the archive rotation.
import type { GameId, Mode } from '../data/types';
import { dailyPuzzleId } from '../data';
import { todayNumber } from './daily';
import { todaysAiDaily } from './aiPool';

const GENERATED: GameId[] = ['wordle', 'strands', 'mini'];

export const generatedDailyId = (mode: Mode, game: GameId, day = todayNumber()) => `d-${mode}-${game}-${day}`;

export function todaysDailyId(mode: Mode, game: GameId): string {
  return todaysAiDaily(mode, game) ?? (GENERATED.includes(game) ? generatedDailyId(mode, game) : dailyPuzzleId(mode, game));
}

/** d-<mode>-<game>-<day> */
export function parseGeneratedDaily(id: string): { mode: Mode; game: GameId; day: number } | null {
  const m = /^d-(medtech|general)-(wordle|strands|mini)-(\d{1,6})$/.exec(id);
  return m ? { mode: m[1] as Mode, game: m[2] as GameId, day: Number(m[3]) } : null;
}
