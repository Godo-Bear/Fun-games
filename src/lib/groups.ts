import type { GameId, Mode } from '../data/types';
import { GAME_ORDER } from '../data';
import { readJSON, writeJSON } from './storage';
import { getStats, type PuzzleResult } from './stats';

export interface Player {
  id: string;
  name: string;
}

export interface GroupRef {
  code: string;
  name: string;
}

export interface ResultEntry {
  game: GameId;
  mode: Mode;
  points: number;
  won: boolean;
  at: number;
}

export interface GroupView {
  code: string;
  name: string;
  hostId: string;
  createdAt: number;
  members: Record<string, { name: string; joinedAt: number }>;
  scores: Record<string, Record<string, ResultEntry>>;
}

/** Points for a finished puzzle (max 70 for a 1-guess Wordle; most games top out at 50). */
export function pointsFor(game: GameId, r: PuzzleResult): number {
  switch (game) {
    case 'wordle':
      return r.won ? (7 - r.score) * 10 + 10 : 0; // 1 guess = 70 … 6 guesses = 20
    case 'connections':
      return r.won ? 50 - r.score * 10 : 0; // 0 mistakes = 50 … 3 = 20
    case 'strands':
      return r.won ? Math.max(20, 50 - r.score * 10) : 0; // fewer hints, more points
    case 'mini':
      return r.won ? (r.helped ? 10 : Math.max(20, 60 - Math.floor(r.score / 10))) : 0; // faster = more points; 10 if Check/Reveal used
    case 'inventors':
      return r.won ? 50 - r.score * 10 : 0;
    case 'clues':
      return r.won ? (6 - r.score) * 10 : 0; // clue 1 = 50 … clue 5 = 10
  }
}

export function getPlayer(): Player | null {
  return readJSON<Player | null>('player', null);
}

export function savePlayer(name: string): Player {
  const existing = getPlayer();
  const player = { id: existing?.id ?? crypto.randomUUID(), name: name.trim().slice(0, 24) };
  writeJSON('player', player);
  return player;
}

export const getMyGroups = () => readJSON<GroupRef[]>('groups', []);
export const setMyGroups = (g: GroupRef[]) => writeJSON('groups', g);
export const getActiveGroup = () => readJSON<GroupRef | null>('activeGroup', null);
export const setActiveGroup = (g: GroupRef | null) => writeJSON('activeGroup', g);

async function api<T>(path: string, body?: unknown): Promise<T> {
  const res = await fetch(`/api/groups${path}`, {
    method: body ? 'POST' : 'GET',
    headers: body ? { 'content-type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  let data: unknown = null;
  try {
    data = await res.json();
  } catch {
    /* not JSON */
  }
  if (!res.ok) {
    const msg = (data as { error?: string } | null)?.error;
    throw new Error(msg ?? (res.status === 404 ? 'Groups server not found — deploy with the Cloudflare Worker (wrangler deploy), or run `npm run dev`.' : `Request failed (${res.status})`));
  }
  return data as T;
}

/** All local results, ready to send to a group. */
function localResults(): Record<string, Omit<ResultEntry, 'at'>> {
  const out: Record<string, Omit<ResultEntry, 'at'>> = {};
  for (const mode of ['medtech', 'general'] as Mode[])
    for (const game of GAME_ORDER) {
      const stats = getStats(mode, game);
      for (const [id, r] of Object.entries(stats.results)) out[id] = { game, mode, won: r.won, points: pointsFor(game, r) };
    }
  return out;
}

function remember(g: GroupView) {
  const ref = { code: g.code, name: g.name };
  setMyGroups([ref, ...getMyGroups().filter((x) => x.code !== g.code)]);
  setActiveGroup(ref);
}

export async function createGroup(name: string, player: Player) {
  const g = await api<GroupView>('', { name, playerId: player.id, playerName: player.name });
  remember(g);
  return syncGroup(g.code, player);
}

export async function joinGroup(code: string, player: Player) {
  const g = await api<GroupView>(`/${code.toUpperCase()}/join`, { playerId: player.id, playerName: player.name });
  remember(g);
  return syncGroup(g.code, player);
}

export async function leaveGroup(code: string, player: Player) {
  await api(`/${code}/leave`, { playerId: player.id });
  const rest = getMyGroups().filter((g) => g.code !== code);
  setMyGroups(rest);
  if (getActiveGroup()?.code === code) setActiveGroup(rest[0] ?? null);
}

export const fetchGroup = (code: string) => api<GroupView>(`/${code}`);

/** Uploads every local result not yet on the group's leaderboard. */
export async function syncGroup(code: string, player: Player) {
  return api<GroupView>(`/${code}/results`, { playerId: player.id, results: localResults() });
}

/** Called after any puzzle finishes: quietly pushes results to every joined group. */
export function pushResultToGroups() {
  const player = getPlayer();
  if (!player) return;
  for (const g of getMyGroups()) syncGroup(g.code, player).catch(() => {});
}
