// Client for accounts, friends, challenges and groups (server/api.ts).
import type { Difficulty } from './difficulty';
import { markTipDone } from './tips';
import type { TierId } from './rank';
import { POINT_FACTOR } from './difficulty';
import { useEffect, useState } from 'react';
import type { GameId, Mode } from '../data/types';
import { GAME_ORDER, PUZZLES } from '../data';
import { readJSON, removeKey, removeKeysStartingWith, writeJSON } from './storage';
import { getStats, importResult, type PuzzleResult } from './stats';

export interface AuthUser {
  id: string;
  username: string;
}

export interface ServerResult {
  game: GameId;
  mode: Mode;
  points: number;
  won: boolean;
  score: number;
  at: number;
  day?: number;
  /** a daily's level: each game has one daily per level a day */
  level?: Difficulty;
}

export interface DailyBoard {
  day: number;
  entries: { id: string; username: string; points: number; won: number; played: number; medtech: number; general: number }[];
}

export interface FriendSummary {
  id: string;
  username: string;
  points: number;
  solved: number;
  played: string[];
  /** this friend hides their scores */
  hidden?: boolean;
  /** monthly rank tier (see lib/rank.ts) */
  rank?: TierId | null;
}

export interface RaceView {
  id: string;
  from: string;
  to: string;
  fromName: string;
  toName: string;
  game: GameId;
  mode: Mode;
  puzzleId: string;
  createdAt: number;
  status: 'waiting' | 'live' | 'done' | 'cancelled';
  ready: Record<string, boolean>;
  startAt: number | null;
  results: Record<string, { won: boolean; mistakes: number; ms: number; total: number }>;
  /** server clock when this was sent (races fetched directly) */
  now?: number;
}

export interface ChatMessage {
  id: string;
  userId: string;
  name: string;
  text: string;
  at: number;
}

export interface ChallengeView {
  id: string;
  from: string;
  to: string;
  fromName: string;
  toName: string;
  game: GameId;
  mode: Mode;
  puzzleId: string;
  createdAt: number;
  status: 'open' | 'done' | 'declined';
  results: Record<string, { points: number; won: boolean; score: number }>;
}

export interface GroupRef {
  code: string;
  name: string;
}

export interface Me {
  user: AuthUser & { createdAt: number; hidden?: boolean };
  results: Record<string, ServerResult>;
  friends: FriendSummary[];
  incoming: { id: string; username: string }[];
  outgoing: { id: string; username: string }[];
  challenges: ChallengeView[];
  groups: GroupRef[];
  races?: RaceView[];
}

export interface GroupView {
  code: string;
  name: string;
  hostId: string;
  createdAt: number;
  members: Record<string, { name: string; joinedAt: number; hidden?: boolean }>;
  scores: Record<string, Record<string, { game: GameId; mode: Mode; points: number; won: boolean; at: number }>>;
  /** members' monthly ranks (hidden members left out) */
  ranks?: Record<string, TierId>;
  /** last week's top scorer */
  champion?: { id: string; points: number } | null;
}

/** Points for a finished puzzle (max 70 for a 1-guess word game; most games top out at 50). */
export function pointsFor(game: GameId, r: PuzzleResult): number {
  const base = basePoints(game, r);
  // easier levels allow extra goes, so never let a win drop below 10 before scaling
  return r.won ? Math.round(Math.max(10, base) * POINT_FACTOR[r.difficulty ?? 'hard']) : 0;
}

function basePoints(game: GameId, r: PuzzleResult): number {
  switch (game) {
    case 'wordle':
      return r.won ? (7 - r.score) * 10 + 10 : 0; // 1 guess = 70 … 6 guesses = 20
    case 'connections':
      return r.won ? 50 - r.score * 10 : 0; // 0 mistakes = 50 … 3 = 20
    case 'strands':
      return r.won ? Math.max(20, 50 - r.score * 10) : 0; // fewer hints, more points
    case 'mini':
      return r.won ? (r.helped ? 10 : Math.max(20, 60 - Math.floor(r.score / 10))) : 0; // faster = more; 10 with Check/Reveal
    case 'inventors':
      return r.won ? 50 - r.score * 10 : 0;
    case 'clues':
      return r.won ? (6 - r.score) * 10 : 0; // clue 1 = 50 … clue 5 = 10
    case 'claims':
      return r.won ? (5 - r.score) * 15 : 0; // 1 check = 60 … 4 checks = 15
  }
}

// ---------- state ----------
let auth = readJSON<{ token: string; user: AuthUser } | null>('auth', null);
let me = auth ? readJSON<Me | null>('me', null) : null;
const EVENT = 'dailyfiling:social';
const emit = () => window.dispatchEvent(new Event(EVENT));

// upload each finished puzzle (recordResult fires this event)
let pushTimer: ReturnType<typeof setTimeout> | undefined;
window.addEventListener('dailyfiling:stats', () => {
  if (!auth) return;
  clearTimeout(pushTimer);
  pushTimer = setTimeout(() => void pushResults().catch(() => {}), 300);
});

export const getAuth = () => auth;
export const getMe = () => me;

/** Re-renders when sign-in state or social data changes. */
export function useSocial() {
  const [, force] = useState(0);
  useEffect(() => {
    const r = () => force((n) => n + 1);
    window.addEventListener(EVENT, r);
    return () => window.removeEventListener(EVENT, r);
  }, []);
  return { auth, me };
}

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

async function api<T>(path: string, body?: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`/api${path}`, {
      method: body !== undefined ? 'POST' : 'GET',
      headers: {
        ...(body !== undefined ? { 'content-type': 'application/json' } : {}),
        ...(auth ? { authorization: `Bearer ${auth.token}` } : {}),
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new ApiError(0, 'Can’t reach the server — check your connection.');
  }
  let data: unknown = null;
  try {
    data = await res.json();
  } catch {
    /* not JSON */
  }
  if (!res.ok) {
    if (res.status === 401 && auth && !path.startsWith('/auth/')) signOutLocally();
    const msg = (data as { error?: string } | null)?.error;
    throw new ApiError(res.status, msg ?? (res.status === 404 ? 'Server not found — deploy the Cloudflare Worker, or run `npm run dev`.' : `Request failed (${res.status})`));
  }
  return data as T;
}

function signOutLocally() {
  auth = null;
  me = null;
  removeKey('auth');
  removeKey('me');
  emit();
}

// ---------- auth ----------
function startSession(res: { token: string; user: AuthUser }) {
  // progress on this device belongs to one account: if someone else signs in, start them fresh
  // (their own results then come back from the server). Progress from before accounts is adopted.
  const owner = readJSON<string | null>('owner', null);
  if (owner && owner !== res.user.id) {
    removeKeysStartingWith('stats:', 'board:', 'me', 'groups', 'activeGroup');
    me = null;
  }
  writeJSON('owner', res.user.id);
  auth = res;
  writeJSON('auth', res);
  // keep the device's player id in step with the account
  writeJSON('player', { id: res.user.id, name: res.user.username });
  emit();
}

export async function signUp(username: string, password: string) {
  const playerId = readJSON<{ id: string } | null>('player', null)?.id;
  startSession(await api<{ token: string; user: AuthUser }>('/auth/signup', { username, password, playerId }));
  await pushResults();
}

export async function logIn(username: string, password: string) {
  startSession(await api<{ token: string; user: AuthUser }>('/auth/login', { username, password }));
  await pushResults();
}

/** Groups joined before accounts existed were remembered on the device: re-join them under the account. */
async function carryOverOldGroups() {
  const old = readJSON<{ code: string }[]>('groups', []);
  if (!old.length) return;
  for (const g of old) {
    if (me?.groups.some((x) => x.code === g.code)) continue;
    try {
      await api(`/groups/${g.code}/join`, {});
    } catch {
      /* group expired or full */
    }
  }
  removeKey('groups');
  removeKey('activeGroup');
  await refreshMe();
}

export async function logOut() {
  try {
    await api('/auth/logout', {});
  } finally {
    signOutLocally();
  }
}

export const changePassword = (oldPassword: string, newPassword: string) => api('/auth/password', { oldPassword, newPassword });

/** Show or hide this player's scores on the public daily leaderboard, groups and friends' lists. */
export async function setLeaderboardHidden(hidden: boolean) {
  await api('/me/visibility', { hidden });
  await refreshMe();
}

export const sendFeedback = async (kind: string, text: string, page: string) => {
  await api('/feedback', { kind, text, page });
  markTipDone('feedback');
};

// ---------- me & results ----------
export async function refreshMe() {
  if (!auth) return null;
  const data = await api<Me>('/me');
  me = data;
  writeJSON('me', data);
  // bring results from other devices into this device's stats
  for (const [id, r] of Object.entries(data.results)) importResult(r.mode, r.game, id, { won: r.won, score: r.score });
  emit();
  return data;
}

function localResults() {
  const out: Record<string, Omit<ServerResult, 'at'>> = {};
  for (const mode of ['medtech', 'general'] as Mode[])
    for (const game of GAME_ORDER) {
      const stats = getStats(mode, game);
      for (const [id, r] of Object.entries(stats.results)) out[id] = { game, mode, won: r.won, score: r.score, points: pointsFor(game, r), ...(r.day !== undefined ? { day: r.day, level: r.difficulty ?? 'hard' } : {}) };
    }
  return out;
}

/** Uploads any results the server hasn't seen, then refreshes social data. */
export async function pushResults() {
  if (!auth) return;
  const local = localResults();
  const unsent = Object.fromEntries(Object.entries(local).filter(([id]) => !me?.results[id]));
  if (Object.keys(unsent).length) await api('/me/results', { results: unsent });
  await refreshMe();
  await carryOverOldGroups();
}

// ---------- daily leaderboard ----------
export const fetchDailyBoard = (day: number) => api<DailyBoard>(`/daily/${day}`);

// ---------- friends ----------
/** Everyone with an account who hasn't hidden themselves, A–Z. */
export const fetchPlayers = async () => (await api<{ players: { id: string; username: string }[] }>('/players')).players;

export const sendFriendRequest = async (username: string) => {
  const r = await api<{ status: 'friends' | 'requested'; username: string }>('/friends/request', { username });
  await refreshMe();
  return r;
};
export const respondFriend = async (userId: string, accept: boolean) => {
  await api('/friends/respond', { userId, accept });
  await refreshMe();
};
export const removeFriend = async (userId: string) => {
  await api('/friends/remove', { userId });
  await refreshMe();
};

// ---------- challenges ----------
/** Picks a puzzle neither player has finished (falls back to one the friend hasn't played). */
export function pickChallengePuzzle(friend: FriendSummary, game: GameId, mode: Mode): string | null {
  const list = PUZZLES[mode][game] as { id: string }[];
  const mine = getStats(mode, game).results;
  const theirs = new Set(friend.played);
  const pending = new Set((me?.challenges ?? []).filter((c) => c.status === 'open').map((c) => c.puzzleId));
  const fresh = list.filter((p) => !mine[p.id] && !theirs.has(p.id) && !pending.has(p.id));
  const fallback = list.filter((p) => !theirs.has(p.id));
  const pool = fresh.length ? fresh : fallback;
  return pool.length ? pool[Math.floor(Math.random() * pool.length)].id : null;
}

export async function createChallenge(friend: FriendSummary, game: GameId, mode: Mode) {
  const puzzleId = pickChallengePuzzle(friend, game, mode);
  if (!puzzleId) throw new ApiError(400, `${friend.username} has already played every puzzle in this game`);
  const c = await api<ChallengeView>('/challenges', { to: friend.id, game, mode, puzzleId });
  await refreshMe();
  return c;
}

export const declineChallenge = async (id: string) => {
  await api(`/challenges/${id}/decline`, {});
  await refreshMe();
};

/** How a challenge stands from the signed-in player's point of view. */
export function challengeState(c: ChallengeView, myId: string) {
  const mine = c.results[myId];
  const otherId = c.from === myId ? c.to : c.from;
  const theirs = c.results[otherId];
  const otherName = c.from === myId ? c.toName : c.fromName;
  if (c.status === 'declined') return { label: 'Declined', tone: 'muted' as const, mine, theirs, otherName, yourTurn: false };
  if (mine && theirs) {
    const tone = mine.points > theirs.points ? ('win' as const) : mine.points < theirs.points ? ('loss' as const) : ('tie' as const);
    const label = tone === 'win' ? 'You won! 🏆' : tone === 'loss' ? `${otherName} won` : 'It’s a tie';
    return { label, tone, mine, theirs, otherName, yourTurn: false };
  }
  if (!mine) return { label: 'Your turn', tone: 'turn' as const, mine, theirs, otherName, yourTurn: true };
  return { label: `Waiting for ${otherName}`, tone: 'waiting' as const, mine, theirs, otherName, yourTurn: false };
}

/** Count of things needing attention: friend requests and challenges awaiting your play. */
export function notificationCount() {
  if (!me) return 0;
  const myId = me.user.id;
  const races = (me.races ?? []).filter((r) => r.to === myId && r.status === 'waiting' && !r.ready[myId]).length;
  return me.incoming.length + me.challenges.filter((c) => c.status === 'open' && !c.results[myId]).length + races;
}

// ---------- groups ----------
export const getActiveGroupCode = () => {
  const code = readJSON<string | null>('activeGroupCode', null);
  if (me && code && me.groups.some((g) => g.code === code)) return code;
  return me?.groups[0]?.code ?? null;
};
export const setActiveGroupCode = (code: string | null) => {
  writeJSON('activeGroupCode', code);
  emit();
};

export const fetchGroup = (code: string) => api<GroupView>(`/groups/${code}`);

// ---------- group chat ----------
export const fetchChat = (code: string) => api<{ messages: ChatMessage[] }>(`/groups/${code}/chat`);
export const sendChat = (code: string, text: string) => api<{ messages: ChatMessage[] }>(`/groups/${code}/chat`, { text });
export const deleteChat = (code: string, id: string) => api<{ messages: ChatMessage[] }>(`/groups/${code}/chat/delete`, { id });

// ---------- races ----------
/** A fresh practice round neither player has seen. */
const racePuzzleId = (mode: Mode, game: GameId) => `x-${mode}-${game}-${Math.floor(100_000 + Math.random() * 899_900_000)}`;
export async function createRace(friend: FriendSummary, game: GameId, mode: Mode) {
  const r = await api<RaceView>('/races', { to: friend.id, game, mode, puzzleId: racePuzzleId(mode, game) });
  await refreshMe();
  return r;
}
export const fetchRace = (id: string) => api<RaceView>(`/races/${id}`);
export const readyRace = (id: string) => api<RaceView>(`/races/${id}/ready`, {});
export const finishRace = (id: string, won: boolean, mistakes: number) => api<RaceView>(`/races/${id}/finish`, { won, mistakes });
export const cancelRace = async (id: string) => {
  const r = await api<RaceView>(`/races/${id}/cancel`, {});
  await refreshMe();
  return r;
};

/** Mistakes in a finished round, for race times (each adds 10 seconds). */
export function raceMistakes(game: GameId, r: PuzzleResult): number {
  switch (game) {
    case 'wordle':
    case 'clues':
    case 'claims':
      return Math.max(0, r.score - 1); // guesses / clues / checks after the first
    case 'connections':
    case 'inventors':
    case 'strands':
      return r.score; // mistakes, or hints used
    case 'mini':
      return r.helped ? 3 : 0; // used Check or Reveal
  }
}

/** Who won a race, from one player's point of view. */
export function raceOutcome(r: RaceView, myId: string): 'win' | 'loss' | 'tie' | null {
  const otherId = r.from === myId ? r.to : r.from;
  const a = r.results[myId];
  const b = r.results[otherId];
  if (!a || !b) return null;
  if (a.won !== b.won) return a.won ? 'win' : 'loss';
  if (!a.won) return 'tie';
  return a.total === b.total ? 'tie' : a.total < b.total ? 'win' : 'loss';
}

export async function createGroup(name: string) {
  const g = await api<GroupView>('/groups', { name });
  setActiveGroupCode(g.code);
  await refreshMe();
  return g;
}

export async function joinGroup(code: string) {
  const g = await api<GroupView>(`/groups/${code.toUpperCase()}/join`, {});
  setActiveGroupCode(g.code);
  await refreshMe();
  return g;
}

export async function leaveGroup(code: string) {
  await api(`/groups/${code}/leave`, {});
  if (readJSON<string | null>('activeGroupCode', null) === code) writeJSON('activeGroupCode', null);
  await refreshMe();
}

/** Leaderboard rows for a group, best first. */
export function rankGroup(group: GroupView, scope: 'all' | Mode = 'all') {
  // hidden members aren't ranked (the server only sends their scores to themselves)
  return Object.entries(group.members)
    .filter(([, m]) => !m.hidden)
    .map(([id, m]) => {
      const results = Object.values(group.scores[id] ?? {}).filter((r) => scope === 'all' || r.mode === scope);
      const byGame = Object.fromEntries(GAME_ORDER.map((g) => [g, 0])) as Record<GameId, number>;
      results.forEach((r) => (byGame[r.game] = (byGame[r.game] ?? 0) + r.points));
      return { id, name: m.name, total: results.reduce((a, r) => a + r.points, 0), played: results.length, wins: results.filter((r) => r.won).length, byGame };
    })
    .sort((a, b) => b.total - a.total || b.wins - a.wins || a.name.localeCompare(b.name));
}
