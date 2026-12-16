// AI-made puzzles from the server's nightly run (server/aiGen.ts).
// They're cached on the device and served by "Play more" before the remixed unlimited rounds.
// Like unlimited rounds, they're just for fun: no streaks or leaderboards.
import type { GameId, Mode } from '../data/types';
import type { AiItem, AiPool } from '../../server/aiGen.ts';
import { readJSON, writeJSON } from './storage';

const KEY = 'aipool';
/** How often to look for new puzzles (the server makes them once a night). */
const REFRESH_MS = 3 * 60 * 60 * 1000;

interface Cached extends AiPool {
  fetchedAt: number;
}

let cache: Cached = readJSON<Cached>(KEY, { updated: 0, items: [], fetchedAt: 0 });
let byId = new Map(cache.items.map((i) => [i.id, i]));

/** Fetches the latest AI puzzles if the cached copy is a few hours old. Never throws. */
export async function refreshAiPool(force = false) {
  if (!force && Date.now() - cache.fetchedAt < REFRESH_MS) return;
  try {
    const res = await fetch('/api/ai-puzzles');
    if (!res.ok) return;
    const pool = (await res.json()) as AiPool;
    if (!Array.isArray(pool?.items)) return;
    cache = { updated: pool.updated, items: pool.items, fetchedAt: Date.now() };
    byId = new Map(cache.items.map((i) => [i.id, i]));
    writeJSON(KEY, cache);
  } catch {
    // offline or no server: keep what we have
  }
}

export const isAiId = (id: string) => id.startsWith('ai-');

export const aiItem = (id: string): AiItem | undefined => byId.get(id);

export const aiItems = (mode: Mode, game: GameId) => cache.items.filter((i) => i.mode === mode && i.game === game);

/** The newest AI puzzle for this game that isn't in `played`, if any. */
export function nextAiId(mode: Mode, game: GameId, played: Record<string, unknown>) {
  return aiItems(mode, game)
    .reverse()
    .find((i) => !played[i.id])?.id;
}
