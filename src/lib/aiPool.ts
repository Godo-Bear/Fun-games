// AI-made puzzles from the server's nightly run (server/aiGen.ts).
// They're cached on the device and served by "Play more" before the remixed unlimited rounds.
// Like unlimited rounds, they're just for fun: no streaks or leaderboards.
import type { GameId, Mode } from '../data/types';
import type { AiItem, AiPool } from '../../server/aiGen.ts';
import { readJSON, writeJSON } from './storage';
import { todayNumber } from './daily';
import type { Difficulty } from './difficulty';

const KEY = 'aipool';
/** How often to look for new puzzles (the server makes them once a night). */
const REFRESH_MS = 3 * 60 * 60 * 1000;

interface Cached extends AiPool {
  fetchedAt: number;
}

let cache: Cached = readJSON<Cached>(KEY, { updated: 0, items: [], fetchedAt: 0 });
let byId = new Map(cache.items.map((i) => [i.id, i]));

export const AI_POOL_EVENT = 'dailyfiling:aipool';
const AI_DAILY_GAMES: GameId[] = ['wordle', 'connections', 'strands', 'mini', 'inventors', 'clues', 'claims'];

/** True when the cached pool already has today's AI daily for every game in a mode. */
const hasToday = () => AI_DAILY_GAMES.every((g) => byId.has(aiDailyId('medtech', g)) || byId.has(aiDailyId('general', g)));

/** Fetches the latest AI puzzles: every few hours, or sooner (at most every 10 minutes) while today's
 *  daily puzzles are missing, e.g. just after midnight. Never throws. */
export async function refreshAiPool(force = false) {
  const age = Date.now() - cache.fetchedAt;
  if (!force && age < REFRESH_MS && (hasToday() || age < 10 * 60 * 1000)) return;
  try {
    const res = await fetch('/api/ai-puzzles');
    if (!res.ok) return;
    const pool = (await res.json()) as AiPool;
    if (!Array.isArray(pool?.items)) return;
    cache = { updated: pool.updated, items: pool.items, fetchedAt: Date.now() };
    byId = new Map(cache.items.map((i) => [i.id, i]));
    writeJSON(KEY, cache);
    window.dispatchEvent(new Event(AI_POOL_EVENT));
  } catch {
    // offline or no server: keep what we have
  }
}

export const isAiId = (id: string) => id.startsWith('ai-');

export const aiItem = (id: string): AiItem | undefined => byId.get(id);

export const aiItems = (mode: Mode, game: GameId) => cache.items.filter((i) => i.mode === mode && i.game === game);

/** ai-<mode>-<game>-<day>-<n>: the day it was made for, and its number that day (0 = that day's daily). */
export function parseAiId(id: string) {
  const m = /^ai-(?:medtech|general)-[a-z]+-(\d+)-(\d+)$/.exec(id);
  return m ? { day: Number(m[1]), n: Number(m[2]) } : null;
}

/** n = 0 is the Hard daily, 1 the Medium daily, 2 the Easy daily */
export const aiDailyId = (mode: Mode, game: GameId, day = todayNumber(), n = 0) => `ai-${mode}-${game}-${day}-${n}`;

/** One of today's AI-made dailies for this game, if last night's run made it. */
export const todaysAiDaily = (mode: Mode, game: GameId, day = todayNumber(), n = 0) => (byId.has(aiDailyId(mode, game, day, n)) ? aiDailyId(mode, game, day, n) : undefined);

/** Today's and upcoming dailies are kept out of practice, so nobody sees them early. */
function isUpcomingDaily(id: string, today = todayNumber()) {
  const p = parseAiId(id);
  return !!p && p.n <= 2 && p.day >= today && p.day <= today + 3;
}

/** The newest AI puzzle for this game that isn't in `played` and isn't a current daily, if any.
 *  With a level, only puzzles the AI wrote for that level (or older ones written before levels). */
export function nextAiId(mode: Mode, game: GameId, played: Record<string, unknown>, level?: Difficulty) {
  return aiItems(mode, game)
    .reverse()
    .find((i) => !played[i.id] && !isUpcomingDaily(i.id) && (!level || !i.level || i.level === level))?.id;
}
