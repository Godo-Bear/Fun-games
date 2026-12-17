// Backend API: accounts, results, friends, challenges and groups.
// Shared by the Cloudflare Worker (worker/index.ts) and the Vite dev server (server/devApi.ts).
// Storage is a single KV namespace (bound as GROUPS for historical reasons).
//
// Keys
//   user:<lowercase username>  -> UserRecord (login lookup)
//   profile:<userId>           -> Profile (username, results, group codes)
//   sess:<token>               -> { userId }  (expires after 60 days)
//   friends:<userId>           -> Friends
//   chall:<userId>             -> challenge ids (newest first)
//   challenge:<id>             -> Challenge
//   group:<CODE>               -> GroupMeta
//   fail:<lowercase username>  -> failed-login counter (expires after 15 minutes)
//   dl:<day>:<userId>          -> empty value; metadata holds that player's daily-puzzle totals for the day
//                                 (read back with a single list call for the global daily leaderboard)

import { POOL_KEY } from './aiGen.ts';

export interface KVLike {
  get(key: string): Promise<string | null>;
  put(key: string, value: string, options?: { expirationTtl?: number; metadata?: unknown }): Promise<void>;
  delete(key: string): Promise<void>;
  list<M = unknown>(options: { prefix: string; cursor?: string; limit?: number }): Promise<{ keys: { name: string; metadata?: M }[]; list_complete: boolean; cursor?: string }>;
}

/** Totals stored as KV metadata on dl:<day>:<userId> (must stay under 1 KB). */
interface DailyMeta {
  u: string; // username
  p: number; // points
  w: number; // solved
  n: number; // played
  pm: number; // medtech points
  pg: number; // general points
}

interface UserRecord {
  id: string;
  username: string;
  salt: string;
  hash: string;
  createdAt: number;
}

export interface Result {
  game: string;
  mode: string;
  points: number;
  won: boolean;
  score: number;
  at: number;
  /** day number when this was that day's daily puzzle */
  day?: number;
}

interface Profile {
  id: string;
  username: string;
  createdAt: number;
  results: Record<string, Result>;
  groups: string[];
  /** true: kept off the public daily leaderboard (friends and groups still see scores) */
  hidden?: boolean;
}

interface Friends {
  friends: string[];
  incoming: string[];
  outgoing: string[];
}

interface Challenge {
  id: string;
  from: string;
  to: string;
  game: string;
  mode: string;
  puzzleId: string;
  createdAt: number;
  status: 'open' | 'done' | 'declined';
  results: Record<string, { points: number; won: boolean; score: number }>;
}

interface GroupMeta {
  code: string;
  name: string;
  hostId: string;
  createdAt: number;
  members: Record<string, { name: string; joinedAt: number }>;
}

const DAY = 86400;
const SESSION_TTL = 60 * DAY;
const GROUP_TTL = 365 * DAY;
const CHALLENGE_TTL = 120 * DAY;
const MAX_MEMBERS = 50;
const MAX_GROUPS = 20;
const MAX_FRIENDS = 100;
const PBKDF2_ITERATIONS = 100_000; // the maximum Cloudflare Workers allows
const GAMES = new Set(['wordle', 'connections', 'strands', 'mini', 'inventors', 'clues', 'claims']);
const MODES = new Set(['medtech', 'general']);
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
// archive puzzles (mc01), AI-made puzzles (ai-medtech-claims-349-0) and generated daily rounds (d-general-wordle-349)
const PUZZLE_ID = /^(?:[a-z]{2}\d{2}|ai-(?:medtech|general)-[a-z]+-\d{1,6}-\d{1,3}|d-(?:medtech|general)-[a-z]+-\d{1,6})$/;
const DAILY_TTL = 8 * DAY;
// day numbers count from 1 Jan 2026 in the player's local time; allow for time zones either side of UTC
const serverDay = () => Math.floor((Date.now() - Date.UTC(2026, 0, 1)) / 86400000);
const boardCache = new Map<number, { at: number; data: unknown }>();

class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });

const hex = (bytes: Uint8Array) => Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
const randomHex = (n: number) => hex(crypto.getRandomValues(new Uint8Array(n)));
const cleanText = (v: unknown, max = 24) => (typeof v === 'string' ? v.replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, max) : '');

async function hashPassword(password: string, saltHex: string) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']);
  const salt = new Uint8Array(saltHex.match(/../g)!.map((h) => parseInt(h, 16)));
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: PBKDF2_ITERATIONS }, key, 256);
  return hex(new Uint8Array(bits));
}

function safeEqual(a: string, b: string) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export async function handleApi(request: Request, kv: KVLike, pathname: string): Promise<Response> {
  try {
    return await route(request, kv, pathname);
  } catch (e) {
    if (e instanceof HttpError) return json({ error: e.message }, e.status);
    console.error(e);
    return json({ error: 'Something went wrong' }, 500);
  }
}

async function route(request: Request, kv: KVLike, pathname: string): Promise<Response> {
  const method = request.method.toUpperCase();
  const parts = pathname.replace(/^\/api\/?/, '').split('/').filter(Boolean);
  let body: Record<string, unknown> = {};
  if (method === 'POST') {
    try {
      body = (await request.json()) as Record<string, unknown>;
    } catch {
      throw new HttpError(400, 'Invalid JSON');
    }
  }

  const get = async <T,>(key: string): Promise<T | null> => {
    const raw = await kv.get(key);
    return raw ? (JSON.parse(raw) as T) : null;
  };
  const put = (key: string, value: unknown, ttl?: number) => kv.put(key, JSON.stringify(value), ttl ? { expirationTtl: ttl } : undefined);

  const auth = async (): Promise<Profile> => {
    const token = request.headers.get('authorization')?.replace(/^Bearer\s+/i, '') ?? '';
    if (!/^[a-f0-9]{64}$/.test(token)) throw new HttpError(401, 'Please sign in');
    const sess = await get<{ userId: string }>(`sess:${token}`);
    const profile = sess && (await get<Profile>(`profile:${sess.userId}`));
    if (!profile) throw new HttpError(401, 'Your session has expired — please sign in again');
    return profile;
  };
  const newSession = async (userId: string) => {
    const token = randomHex(32);
    await put(`sess:${token}`, { userId }, SESSION_TTL);
    return token;
  };
  const getFriends = async (id: string) => (await get<Friends>(`friends:${id}`)) ?? { friends: [], incoming: [], outgoing: [] };
  const summary = (p: Profile) => {
    const results = Object.values(p.results);
    return {
      id: p.id,
      username: p.username,
      // only daily puzzles count toward leaderboard points
      points: results.reduce((a, r) => a + (r.day !== undefined ? r.points : 0), 0),
      solved: results.filter((r) => r.won).length,
      played: Object.keys(p.results),
    };
  };
  /** Writes (or, for a hidden player, removes) this player's entry on the public daily leaderboard for one day. */
  const syncDaily = async (me: Profile, day: number) => {
    const key = `dl:${day}:${me.id}`;
    const todays = Object.values(me.results).filter((r) => r.day === day);
    if (me.hidden || !todays.length) {
      await kv.delete(key);
    } else {
      const sum = (rs: Result[]) => rs.reduce((a, r) => a + r.points, 0);
      const meta: DailyMeta = {
        u: me.username,
        p: sum(todays),
        w: todays.filter((r) => r.won).length,
        n: todays.length,
        pm: sum(todays.filter((r) => r.mode === 'medtech')),
        pg: sum(todays.filter((r) => r.mode === 'general')),
      };
      await kv.put(key, '', { expirationTtl: DAILY_TTL, metadata: meta });
    }
    boardCache.delete(day);
  };
  const profiles = async (ids: string[]) => (await Promise.all(ids.map((id) => get<Profile>(`profile:${id}`)))).filter((p): p is Profile => !!p);

  /** Fills in challenge results from the players' existing results. Returns true if anything changed. */
  const settleChallenge = (c: Challenge, players: Profile[]) => {
    if (c.status !== 'open') return false;
    let changed = false;
    for (const p of players) {
      const r = p.results[c.puzzleId];
      if (r && !c.results[p.id] && (p.id === c.from || p.id === c.to)) {
        c.results[p.id] = { points: r.points, won: r.won, score: r.score };
        changed = true;
      }
    }
    if (c.results[c.from] && c.results[c.to]) {
      c.status = 'done';
      changed = true;
    }
    return changed;
  };

  // ---------- auth ----------
  // AI-made puzzles from the nightly run (server/aiGen.ts). Public: no account needed to fetch them.
  if (parts[0] === 'ai-puzzles' && parts.length === 1 && method === 'GET') {
    const raw = await kv.get(POOL_KEY);
    return new Response(raw ?? '{"updated":0,"items":[]}', {
      headers: { 'content-type': 'application/json', 'cache-control': 'public, max-age=900' },
    });
  }

  if (parts[0] === 'auth') {
    if (parts[1] === 'signup' && method === 'POST') {
      const username = typeof body.username === 'string' ? body.username.trim() : '';
      const password = typeof body.password === 'string' ? body.password : '';
      if (!/^[A-Za-z0-9_]{3,20}$/.test(username)) throw new HttpError(400, 'Usernames are 3–20 letters, numbers or underscores');
      if (password.length < 6 || password.length > 200) throw new HttpError(400, 'Passwords need at least 6 characters');
      const lower = username.toLowerCase();
      if (await kv.get(`user:${lower}`)) throw new HttpError(409, 'That username is taken');
      // keep the device's existing player id so group memberships and challenges carry over
      let id = typeof body.playerId === 'string' && /^[a-zA-Z0-9-]{8,64}$/.test(body.playerId) ? body.playerId : crypto.randomUUID();
      if (await kv.get(`profile:${id}`)) id = crypto.randomUUID();
      const salt = randomHex(16);
      const user: UserRecord = { id, username, salt, hash: await hashPassword(password, salt), createdAt: Date.now() };
      const profile: Profile = { id, username, createdAt: user.createdAt, results: {}, groups: [] };
      await put(`user:${lower}`, user);
      await put(`profile:${id}`, profile);
      return json({ token: await newSession(id), user: { id, username } }, 201);
    }
    if (parts[1] === 'login' && method === 'POST') {
      const lower = (typeof body.username === 'string' ? body.username.trim() : '').toLowerCase();
      const password = typeof body.password === 'string' ? body.password : '';
      const fails = Number((await kv.get(`fail:${lower}`)) ?? 0);
      if (fails >= 10) throw new HttpError(429, 'Too many attempts — try again in 15 minutes');
      const user = await get<UserRecord>(`user:${lower}`);
      if (!user || !safeEqual(await hashPassword(password, user.salt), user.hash)) {
        if (user) await kv.put(`fail:${lower}`, String(fails + 1), { expirationTtl: 900 });
        throw new HttpError(401, 'Wrong username or password');
      }
      return json({ token: await newSession(user.id), user: { id: user.id, username: user.username } });
    }
    if (parts[1] === 'logout' && method === 'POST') {
      const token = request.headers.get('authorization')?.replace(/^Bearer\s+/i, '') ?? '';
      if (/^[a-f0-9]{64}$/.test(token)) await kv.delete(`sess:${token}`);
      return json({ ok: true });
    }
    if (parts[1] === 'password' && method === 'POST') {
      const me = await auth();
      const user = await get<UserRecord>(`user:${me.username.toLowerCase()}`);
      const next = typeof body.newPassword === 'string' ? body.newPassword : '';
      if (!user || !safeEqual(await hashPassword(String(body.oldPassword ?? ''), user.salt), user.hash)) throw new HttpError(401, 'Current password is wrong');
      if (next.length < 6 || next.length > 200) throw new HttpError(400, 'Passwords need at least 6 characters');
      user.salt = randomHex(16);
      user.hash = await hashPassword(next, user.salt);
      await put(`user:${me.username.toLowerCase()}`, user);
      return json({ ok: true });
    }
  }

  // ---------- me ----------
  if (parts[0] === 'me' && parts.length === 1 && method === 'GET') {
    const me = await auth();
    const f = await getFriends(me.id);
    const ids = (await get<string[]>(`chall:${me.id}`)) ?? [];
    const challenges = (await Promise.all(ids.map((id) => get<Challenge>(`challenge:${id}`)))).filter((c): c is Challenge => !!c);
    const people = new Map((await profiles([...new Set([...f.friends, ...f.incoming, ...f.outgoing, ...challenges.flatMap((c) => [c.from, c.to])])])).map((p) => [p.id, p]));
    people.set(me.id, me);
    // settle challenges whose opponent has since played
    await Promise.all(
      challenges.map(async (c) => {
        if (settleChallenge(c, [me, people.get(c.from === me.id ? c.to : c.from)].filter((p): p is Profile => !!p))) await put(`challenge:${c.id}`, c, CHALLENGE_TTL);
      }),
    );
    const groups = (await Promise.all(me.groups.map((code) => get<GroupMeta>(`group:${code}`)))).filter((g): g is GroupMeta => !!g).map((g) => ({ code: g.code, name: g.name }));
    const name = (id: string) => people.get(id)?.username ?? 'someone';
    return json({
      user: { id: me.id, username: me.username, createdAt: me.createdAt, hidden: !!me.hidden },
      results: me.results,
      friends: f.friends.map((id) => people.get(id)).filter((p): p is Profile => !!p).map(summary),
      incoming: f.incoming.map((id) => ({ id, username: name(id) })),
      outgoing: f.outgoing.map((id) => ({ id, username: name(id) })),
      challenges: challenges.map((c) => ({ ...c, fromName: name(c.from), toName: name(c.to) })),
      groups,
    });
  }

  if (parts[0] === 'me' && parts[1] === 'results' && method === 'POST') {
    const me = await auth();
    const incoming = body.results && typeof body.results === 'object' ? (body.results as Record<string, Partial<Result>>) : {};
    const added: string[] = [];
    for (const [puzzleId, r] of Object.entries(incoming).slice(0, 500)) {
      if (!PUZZLE_ID.test(puzzleId) || me.results[puzzleId]) continue; // first result for a puzzle is final
      if (!r || !GAMES.has(String(r.game)) || !MODES.has(String(r.mode))) continue;
      const points = Math.round(Number(r.points));
      const score = Number(r.score ?? 0);
      if (!Number.isFinite(points) || points < 0 || points > 100 || !Number.isFinite(score)) continue;
      const day = Number(r.day);
      const daily =
        Number.isInteger(day) &&
        Math.abs(day - serverDay()) <= 2 &&
        // one daily per game and mode per day
        !Object.values(me.results).some((x) => x.day === day && x.game === r.game && x.mode === r.mode);
      me.results[puzzleId] = { game: String(r.game), mode: String(r.mode), points, won: !!r.won, score, at: Date.now(), ...(daily ? { day } : {}) };
      added.push(puzzleId);
    }
    if (added.length) {
      await put(`profile:${me.id}`, me);
      // refresh this player's entry on the daily leaderboard for any day just played
      const days = new Set(added.map((id) => me.results[id].day).filter((d): d is number => d !== undefined));
      if (!me.hidden) for (const day of days) await syncDaily(me, day);
      // update any open challenges for these puzzles
      const ids = (await get<string[]>(`chall:${me.id}`)) ?? [];
      for (const id of ids) {
        const c = await get<Challenge>(`challenge:${id}`);
        if (c && added.includes(c.puzzleId) && settleChallenge(c, [me])) await put(`challenge:${id}`, c, CHALLENGE_TTL);
      }
    }
    return json({ added: added.length });
  }

  // choose whether to appear on the public daily leaderboard
  if (parts[0] === 'me' && parts[1] === 'visibility' && method === 'POST') {
    const me = await auth();
    const hidden = !!body.hidden;
    if (hidden !== !!me.hidden) {
      me.hidden = hidden;
      await put(`profile:${me.id}`, me);
      // every day the public board can still show (entries last 8 days)
      const today = serverDay();
      const days = new Set(Object.values(me.results).map((r) => r.day).filter((d): d is number => d !== undefined && d >= today - 8 && d <= today + 2));
      for (const day of days) await syncDaily(me, day);
    }
    return json({ hidden });
  }

  // ---------- global daily leaderboard (public) ----------
  if (parts[0] === 'daily' && method === 'GET') {
    const day = Number(parts[1] ?? serverDay());
    if (!Number.isInteger(day) || Math.abs(day - serverDay()) > 7) throw new HttpError(400, 'That day’s leaderboard isn’t available');
    const cached = boardCache.get(day);
    if (cached && Date.now() - cached.at < 30_000) return json(cached.data);
    const entries: (DailyMeta & { id: string })[] = [];
    let cursor: string | undefined;
    for (let page = 0; page < 5; page++) {
      const res = await kv.list<DailyMeta>({ prefix: `dl:${day}:`, cursor });
      for (const k of res.keys) if (k.metadata) entries.push({ ...k.metadata, id: k.name.slice(`dl:${day}:`.length) });
      if (res.list_complete || !res.cursor) break;
      cursor = res.cursor;
    }
    const data = {
      day,
      entries: entries
        .sort((a, b) => b.p - a.p || b.w - a.w || a.u.localeCompare(b.u))
        .map((e) => ({ id: e.id, username: e.u, points: e.p, won: e.w, played: e.n, medtech: e.pm, general: e.pg })),
    };
    boardCache.set(day, { at: Date.now(), data });
    return json(data);
  }

  // ---------- friends ----------
  if (parts[0] === 'friends' && method === 'POST') {
    const me = await auth();
    const mine = await getFriends(me.id);
    if (parts[1] === 'request') {
      const lower = cleanText(body.username, 20).toLowerCase();
      const target = await get<UserRecord>(`user:${lower}`);
      if (!target) throw new HttpError(404, 'No player with that username');
      if (target.id === me.id) throw new HttpError(400, 'That’s you!');
      if (mine.friends.includes(target.id)) throw new HttpError(409, `You’re already friends with ${target.username}`);
      if (mine.friends.length >= MAX_FRIENDS) throw new HttpError(400, 'Friend list is full');
      const theirs = await getFriends(target.id);
      if (mine.incoming.includes(target.id)) {
        // they already asked — accept straight away
        mine.incoming = mine.incoming.filter((x) => x !== target.id);
        theirs.outgoing = theirs.outgoing.filter((x) => x !== me.id);
        mine.friends.push(target.id);
        theirs.friends.push(me.id);
        await Promise.all([put(`friends:${me.id}`, mine), put(`friends:${target.id}`, theirs)]);
        return json({ status: 'friends', username: target.username });
      }
      if (!mine.outgoing.includes(target.id)) mine.outgoing.push(target.id);
      if (!theirs.incoming.includes(me.id)) theirs.incoming.push(me.id);
      await Promise.all([put(`friends:${me.id}`, mine), put(`friends:${target.id}`, theirs)]);
      return json({ status: 'requested', username: target.username });
    }
    const otherId = typeof body.userId === 'string' ? body.userId : '';
    if (!otherId) throw new HttpError(400, 'userId required');
    const theirs = await getFriends(otherId);
    if (parts[1] === 'respond') {
      if (!mine.incoming.includes(otherId)) throw new HttpError(404, 'No such request');
      mine.incoming = mine.incoming.filter((x) => x !== otherId);
      theirs.outgoing = theirs.outgoing.filter((x) => x !== me.id);
      if (body.accept) {
        if (!mine.friends.includes(otherId)) mine.friends.push(otherId);
        if (!theirs.friends.includes(me.id)) theirs.friends.push(me.id);
      }
      await Promise.all([put(`friends:${me.id}`, mine), put(`friends:${otherId}`, theirs)]);
      return json({ ok: true });
    }
    if (parts[1] === 'remove') {
      // also cancels a pending request in either direction
      for (const k of ['friends', 'incoming', 'outgoing'] as const) mine[k] = mine[k].filter((x) => x !== otherId);
      for (const k of ['friends', 'incoming', 'outgoing'] as const) theirs[k] = theirs[k].filter((x) => x !== me.id);
      await Promise.all([put(`friends:${me.id}`, mine), put(`friends:${otherId}`, theirs)]);
      return json({ ok: true });
    }
  }

  // ---------- challenges ----------
  if (parts[0] === 'challenges' && method === 'POST') {
    const me = await auth();
    if (parts.length === 1) {
      const to = typeof body.to === 'string' ? body.to : '';
      const puzzleId = String(body.puzzleId ?? '');
      if (!GAMES.has(String(body.game)) || !MODES.has(String(body.mode)) || !PUZZLE_ID.test(puzzleId)) throw new HttpError(400, 'Invalid challenge');
      const mine = await getFriends(me.id);
      if (!mine.friends.includes(to)) throw new HttpError(403, 'You can only challenge friends');
      const them = await get<Profile>(`profile:${to}`);
      if (!them) throw new HttpError(404, 'Player not found');
      const c: Challenge = { id: randomHex(8), from: me.id, to, game: String(body.game), mode: String(body.mode), puzzleId, createdAt: Date.now(), status: 'open', results: {} };
      settleChallenge(c, [me, them]);
      await put(`challenge:${c.id}`, c, CHALLENGE_TTL);
      for (const uid of [me.id, to]) {
        const list = (await get<string[]>(`chall:${uid}`)) ?? [];
        await put(`chall:${uid}`, [c.id, ...list].slice(0, 40), CHALLENGE_TTL);
      }
      return json({ ...c, fromName: me.username, toName: them.username }, 201);
    }
    if (parts[2] === 'decline') {
      const c = await get<Challenge>(`challenge:${parts[1]}`);
      if (!c || (c.to !== me.id && c.from !== me.id)) throw new HttpError(404, 'Challenge not found');
      if (c.status === 'open') {
        c.status = 'declined';
        await put(`challenge:${c.id}`, c, CHALLENGE_TTL);
      }
      return json({ ok: true });
    }
  }

  // ---------- groups ----------
  if (parts[0] === 'groups') {
    const groupView = async (meta: GroupMeta) => {
      const members = await profiles(Object.keys(meta.members));
      const scores: Record<string, Record<string, Omit<Result, 'score'>>> = {};
      const names: Record<string, { name: string; joinedAt: number }> = {};
      for (const id of Object.keys(meta.members)) {
        const p = members.find((m) => m.id === id);
        names[id] = { name: p?.username ?? meta.members[id].name, joinedAt: meta.members[id].joinedAt };
        // group leaderboards count daily puzzles only; practice rounds are just for fun
        scores[id] = p
          ? Object.fromEntries(Object.entries(p.results).filter(([, r]) => r.day !== undefined).map(([k, r]) => [k, { game: r.game, mode: r.mode, points: r.points, won: r.won, at: r.at }]))
          : {};
      }
      return { ...meta, members: names, scores };
    };

    if (parts.length === 1 && method === 'POST') {
      const me = await auth();
      const name = cleanText(body.name);
      if (!name) throw new HttpError(400, 'Give your group a name');
      if (me.groups.length >= MAX_GROUPS) throw new HttpError(400, `You can be in up to ${MAX_GROUPS} groups`);
      let code = '';
      for (let i = 0; i < 6; i++) {
        code = Array.from(crypto.getRandomValues(new Uint8Array(6)), (b) => CODE_ALPHABET[b % CODE_ALPHABET.length]).join('');
        if (!(await kv.get(`group:${code}`))) break;
      }
      const meta: GroupMeta = { code, name, hostId: me.id, createdAt: Date.now(), members: { [me.id]: { name: me.username, joinedAt: Date.now() } } };
      me.groups = [code, ...me.groups];
      await Promise.all([put(`group:${code}`, meta, GROUP_TTL), put(`profile:${me.id}`, me)]);
      return json(await groupView(meta), 201);
    }

    const code = (parts[1] ?? '').toUpperCase();
    if (!/^[A-Z0-9]{6}$/.test(code)) throw new HttpError(404, 'Invalid group code');
    const meta = await get<GroupMeta>(`group:${code}`);
    if (!meta) throw new HttpError(404, 'No group with that code');

    if (parts.length === 2 && method === 'GET') return json(await groupView(meta));

    if (parts[2] === 'join' && method === 'POST') {
      const me = await auth();
      if (!meta.members[me.id]) {
        if (Object.keys(meta.members).length >= MAX_MEMBERS) throw new HttpError(400, 'This group is full');
        if (me.groups.length >= MAX_GROUPS) throw new HttpError(400, `You can be in up to ${MAX_GROUPS} groups`);
        meta.members[me.id] = { name: me.username, joinedAt: Date.now() };
        await put(`group:${code}`, meta, GROUP_TTL);
      }
      if (!me.groups.includes(code)) {
        me.groups = [code, ...me.groups];
        await put(`profile:${me.id}`, me);
      }
      return json(await groupView(meta));
    }

    if (parts[2] === 'leave' && method === 'POST') {
      const me = await auth();
      delete meta.members[me.id];
      if (meta.hostId === me.id) meta.hostId = Object.keys(meta.members)[0] ?? me.id;
      me.groups = me.groups.filter((c) => c !== code);
      await Promise.all([put(`group:${code}`, meta, GROUP_TTL), put(`profile:${me.id}`, me)]);
      return json({ ok: true });
    }
  }

  throw new HttpError(404, 'Not found');
}
