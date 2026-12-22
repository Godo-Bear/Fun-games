// Backend API: accounts, results, friends, challenges and groups.
// Shared by the Cloudflare Worker (worker/index.ts) and the Vite dev server (server/devApi.ts).
// Storage is a single KV namespace (bound as GROUPS for historical reasons).
//
// Keys
//   user:<lowercase username>  -> UserRecord (login lookup); metadata { i: id, u: username, h: hidden } for the player list
//   profile:<userId>           -> Profile (username, results, group codes)
//   sess:<token>               -> { userId }  (expires after 60 days)
//   friends:<userId>           -> Friends
//   chall:<userId>             -> challenge ids (newest first)
//   challenge:<id>             -> Challenge
//   group:<CODE>               -> GroupMeta
//   fail:<lowercase username>  -> failed-login counter (expires after 15 minutes)
//   fb:<newest-first stamp>:<rand> -> Feedback (kept a year; read with the admin token)
//   fbn:<userId>:<day>         -> feedback sent today (rate limit)
//   adm:<token>                -> admin panel session (2 hours)
//   gchat:<CODE>               -> a group's chat (last 100 messages)
//   race:<id>                  -> a live race between two friends (2 days)
//   races:<userId>             -> race ids (newest first)
//   pinfail:<ip> / pinfail:all -> wrong admin PIN counters (lock-out)
//   dl:<day>:<userId>          -> empty value; metadata holds that player's daily-puzzle totals for the day
//                                 (read back with a single list call for the global daily leaderboard)

import { POOL_KEY, sydneyDay } from "./aiGen.ts";
import { rankFor, weekOfDay } from "../src/lib/rank.ts";

export interface KVLike {
  get(key: string): Promise<string | null>;
  put(
    key: string,
    value: string,
    options?: { expirationTtl?: number; metadata?: unknown },
  ): Promise<void>;
  delete(key: string): Promise<void>;
  list<M = unknown>(options: {
    prefix: string;
    cursor?: string;
    limit?: number;
  }): Promise<{
    keys: { name: string; metadata?: M }[];
    list_complete: boolean;
    cursor?: string;
  }>;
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
  /** that daily's level (each game has an Easy, a Medium and a Hard daily a day); missing on older results */
  level?: string;
}

interface Profile {
  id: string;
  username: string;
  createdAt: number;
  results: Record<string, Result>;
  groups: string[];
  /** last time the app was opened while signed in (updated at most every 30 minutes) */
  lastSeen?: number;
  /** true: scores kept off the public daily leaderboard, groups and friends' lists */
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
  status: "open" | "done" | "declined";
  results: Record<string, { points: number; won: boolean; score: number }>;
}

interface ChatMessage {
  id: string;
  userId: string;
  name: string;
  text: string;
  at: number;
}

interface Race {
  id: string;
  from: string;
  to: string;
  game: string;
  mode: string;
  puzzleId: string;
  createdAt: number;
  /** waiting: for both players to be ready; live: counting down or racing; done; cancelled */
  status: "waiting" | "live" | "done" | "cancelled";
  ready: Record<string, boolean>;
  startAt: number | null;
  results: Record<
    string,
    { won: boolean; mistakes: number; ms: number; total: number }
  >;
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
const RACE_TTL = 2 * DAY;
const RACE_COUNTDOWN_MS = 5000;
/** each mistake adds this to a race time */
const RACE_PENALTY_MS = 10_000;
const RACE_PUZZLE = /^x-(?:medtech|general)-[a-z]+-\d{1,10}$/;
const MAX_MEMBERS = 50;
const MAX_GROUPS = 20;
const MAX_FRIENDS = 100;
const PBKDF2_ITERATIONS = 100_000; // the maximum Cloudflare Workers allows
const GAMES = new Set([
  "wordle",
  "connections",
  "strands",
  "mini",
  "inventors",
  "clues",
  "claims",
]);
const MODES = new Set(["medtech", "general"]);
const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
// archive puzzles (mc01), AI-made puzzles (ai-medtech-claims-349-0) and generated daily rounds
// (d-general-wordle-349 for Hard, d-general-wordle-349-e / -m for Easy / Medium)
const PUZZLE_ID =
  /^(?:[a-z]{2}\d{2}|ai-(?:medtech|general)-[a-z]+-\d{1,6}-\d{1,3}|d-(?:medtech|general)-[a-z]+-\d{1,6}(?:-[em])?)$/;
const LEVELS = new Set(["easy", "medium", "hard"]);
const DAILY_TTL = 8 * DAY;
// day numbers count from 1 Jan 2026 in the player's local time; allow for time zones either side of UTC
const serverDay = () =>
  Math.floor((Date.now() - Date.UTC(2026, 0, 1)) / 86400000);
const boardCache = new Map<number, { at: number; data: unknown }>();
let playersCache: {
  at: number;
  data: { id: string; username: string }[];
} | null = null;
let adminCache: { at: number; data: unknown } | null = null;

/** Metadata on user:<name>, so the player list needs only one KV list call. */
interface UserMeta {
  i: string;
  u: string;
  h?: 1;
}

class HttpError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: {
      "content-type": "application/json",
      "cache-control": "no-store",
    },
  });

const hex = (bytes: Uint8Array) =>
  Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
const randomHex = (n: number) => hex(crypto.getRandomValues(new Uint8Array(n)));
const cleanText = (v: unknown, max = 24) =>
  typeof v === "string"
    ? v
        .replace(/[\u0000-\u001f<>]/g, "")
        .trim()
        .slice(0, max)
    : "";

async function hashPassword(password: string, saltHex: string) {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(password),
    "PBKDF2",
    false,
    ["deriveBits"],
  );
  const salt = new Uint8Array(
    saltHex.match(/../g)!.map((h) => parseInt(h, 16)),
  );
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", hash: "SHA-256", salt, iterations: PBKDF2_ITERATIONS },
    key,
    256,
  );
  return hex(new Uint8Array(bits));
}

function safeEqual(a: string, b: string) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export interface ApiOptions {
  /** ADMIN_TOKEN secret: lets the owner read feedback */
  adminToken?: string;
  /** ADMIN_PIN secret: unlocks the admin panel in the Clubhouse */
  adminPin?: string;
}

interface Feedback {
  kind: string;
  text: string;
  page: string;
  userId: string;
  username: string;
  at: number;
}

const FEEDBACK_KINDS = new Set(["idea", "bug", "puzzle", "other"]);

export async function handleApi(
  request: Request,
  kv: KVLike,
  pathname: string,
  opts: ApiOptions = {},
): Promise<Response> {
  try {
    return await route(request, kv, pathname, opts);
  } catch (e) {
    if (e instanceof HttpError) return json({ error: e.message }, e.status);
    console.error(e);
    return json({ error: "Something went wrong" }, 500);
  }
}

async function route(
  request: Request,
  kv: KVLike,
  pathname: string,
  opts: ApiOptions,
): Promise<Response> {
  const method = request.method.toUpperCase();
  const parts = pathname
    .replace(/^\/api\/?/, "")
    .split("/")
    .filter(Boolean);
  let body: Record<string, unknown> = {};
  if (method === "POST") {
    try {
      body = (await request.json()) as Record<string, unknown>;
    } catch {
      throw new HttpError(400, "Invalid JSON");
    }
  }

  const get = async <T>(key: string): Promise<T | null> => {
    const raw = await kv.get(key);
    return raw ? (JSON.parse(raw) as T) : null;
  };
  const put = (key: string, value: unknown, ttl?: number) =>
    kv.put(
      key,
      JSON.stringify(value),
      ttl ? { expirationTtl: ttl } : undefined,
    );

  const auth = async (): Promise<Profile> => {
    const token =
      request.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ?? "";
    if (!/^[a-f0-9]{64}$/.test(token))
      throw new HttpError(401, "Please sign in");
    const sess = await get<{ userId: string }>(`sess:${token}`);
    const profile = sess && (await get<Profile>(`profile:${sess.userId}`));
    if (!profile)
      throw new HttpError(
        401,
        "Your session has expired — please sign in again",
      );
    return profile;
  };
  const newSession = async (userId: string) => {
    const token = randomHex(32);
    await put(`sess:${token}`, { userId }, SESSION_TTL);
    return token;
  };
  /** The owner: the ADMIN_TOKEN secret itself, or a session from unlocking the admin panel with the PIN. */
  const isAdmin = async () => {
    const given =
      request.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ?? "";
    if (opts.adminToken && safeEqual(given, opts.adminToken)) return true;
    return /^[a-f0-9]{64}$/.test(given) && !!(await kv.get(`adm:${given}`));
  };
  const requireAdmin = async () => {
    if (!(await isAdmin())) throw new HttpError(403, "Not allowed");
  };
  /** Saves a login record, keeping the player-list metadata in step. */
  const putUser = async (user: UserRecord, hidden: boolean) => {
    const meta: UserMeta = {
      i: user.id,
      u: user.username,
      ...(hidden ? { h: 1 as const } : {}),
    };
    await kv.put(`user:${user.username.toLowerCase()}`, JSON.stringify(user), {
      metadata: meta,
    });
    playersCache = null;
  };
  const getFriends = async (id: string) =>
    (await get<Friends>(`friends:${id}`)) ?? {
      friends: [],
      incoming: [],
      outgoing: [],
    };
  const summary = (p: Profile) => {
    const results = Object.values(p.results);
    // a hidden player's scores aren't shown to friends (played ids stay, so challenges avoid puzzles they've done)
    if (p.hidden)
      return {
        id: p.id,
        username: p.username,
        points: 0,
        solved: 0,
        played: Object.keys(p.results),
        hidden: true,
      };
    const rank = rankFor(results, sydneyDay(Date.now()));
    return {
      rank: rank ? rank.id : null,
      id: p.id,
      username: p.username,
      // only daily puzzles count toward leaderboard points
      points: results.reduce(
        (a, r) => a + (r.day !== undefined ? r.points : 0),
        0,
      ),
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
        pm: sum(todays.filter((r) => r.mode === "medtech")),
        pg: sum(todays.filter((r) => r.mode === "general")),
      };
      await kv.put(key, "", { expirationTtl: DAILY_TTL, metadata: meta });
    }
    boardCache.delete(day);
  };
  const profiles = async (ids: string[]) =>
    (await Promise.all(ids.map((id) => get<Profile>(`profile:${id}`)))).filter(
      (p): p is Profile => !!p,
    );

  /** Fills in challenge results from the players' existing results. Returns true if anything changed. */
  const settleChallenge = (c: Challenge, players: Profile[]) => {
    if (c.status !== "open") return false;
    let changed = false;
    for (const p of players) {
      const r = p.results[c.puzzleId];
      if (r && !c.results[p.id] && (p.id === c.from || p.id === c.to)) {
        c.results[p.id] = { points: r.points, won: r.won, score: r.score };
        changed = true;
      }
    }
    if (c.results[c.from] && c.results[c.to]) {
      c.status = "done";
      changed = true;
    }
    return changed;
  };

  // ---------- auth ----------
  // AI-made puzzles from the nightly run (server/aiGen.ts). Public: no account needed to fetch them.
  if (parts[0] === "ai-puzzles" && parts.length === 1 && method === "GET") {
    const raw = await kv.get(POOL_KEY);
    return new Response(raw ?? '{"updated":0,"items":[]}', {
      headers: {
        "content-type": "application/json",
        "cache-control": "public, max-age=900",
      },
    });
  }

  if (parts[0] === "auth") {
    if (parts[1] === "signup" && method === "POST") {
      const username =
        typeof body.username === "string" ? body.username.trim() : "";
      const password = typeof body.password === "string" ? body.password : "";
      if (!/^[A-Za-z0-9_]{3,20}$/.test(username))
        throw new HttpError(
          400,
          "Usernames are 3–20 letters, numbers or underscores",
        );
      if (password.length < 6 || password.length > 200)
        throw new HttpError(400, "Passwords need at least 6 characters");
      const lower = username.toLowerCase();
      if (await kv.get(`user:${lower}`))
        throw new HttpError(409, "That username is taken");
      // keep the device's existing player id so group memberships and challenges carry over
      let id =
        typeof body.playerId === "string" &&
        /^[a-zA-Z0-9-]{8,64}$/.test(body.playerId)
          ? body.playerId
          : crypto.randomUUID();
      if (await kv.get(`profile:${id}`)) id = crypto.randomUUID();
      const salt = randomHex(16);
      const user: UserRecord = {
        id,
        username,
        salt,
        hash: await hashPassword(password, salt),
        createdAt: Date.now(),
      };
      const profile: Profile = {
        id,
        username,
        createdAt: user.createdAt,
        results: {},
        groups: [],
      };
      await putUser(user, false);
      await put(`profile:${id}`, profile);
      return json({ token: await newSession(id), user: { id, username } }, 201);
    }
    if (parts[1] === "login" && method === "POST") {
      const lower = (
        typeof body.username === "string" ? body.username.trim() : ""
      ).toLowerCase();
      const password = typeof body.password === "string" ? body.password : "";
      const fails = Number((await kv.get(`fail:${lower}`)) ?? 0);
      if (fails >= 10)
        throw new HttpError(429, "Too many attempts — try again in 15 minutes");
      const user = await get<UserRecord>(`user:${lower}`);
      if (
        !user ||
        !safeEqual(await hashPassword(password, user.salt), user.hash)
      ) {
        if (user)
          await kv.put(`fail:${lower}`, String(fails + 1), {
            expirationTtl: 900,
          });
        throw new HttpError(401, "Wrong username or password");
      }
      return json({
        token: await newSession(user.id),
        user: { id: user.id, username: user.username },
      });
    }
    if (parts[1] === "logout" && method === "POST") {
      const token =
        request.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ?? "";
      if (/^[a-f0-9]{64}$/.test(token)) await kv.delete(`sess:${token}`);
      return json({ ok: true });
    }
    if (parts[1] === "password" && method === "POST") {
      const me = await auth();
      const user = await get<UserRecord>(`user:${me.username.toLowerCase()}`);
      const next = typeof body.newPassword === "string" ? body.newPassword : "";
      if (
        !user ||
        !safeEqual(
          await hashPassword(String(body.oldPassword ?? ""), user.salt),
          user.hash,
        )
      )
        throw new HttpError(401, "Current password is wrong");
      if (next.length < 6 || next.length > 200)
        throw new HttpError(400, "Passwords need at least 6 characters");
      user.salt = randomHex(16);
      user.hash = await hashPassword(next, user.salt);
      await putUser(user, !!me.hidden);
      return json({ ok: true });
    }
  }

  // ---------- me ----------
  if (parts[0] === "me" && parts.length === 1 && method === "GET") {
    const me = await auth();
    if (!me.lastSeen || Date.now() - me.lastSeen > 30 * 60_000) {
      me.lastSeen = Date.now();
      await put(`profile:${me.id}`, me);
    }
    const f = await getFriends(me.id);
    const ids = (await get<string[]>(`chall:${me.id}`)) ?? [];
    const challenges = (
      await Promise.all(ids.map((id) => get<Challenge>(`challenge:${id}`)))
    ).filter((c): c is Challenge => !!c);
    const people = new Map(
      (
        await profiles([
          ...new Set([
            ...f.friends,
            ...f.incoming,
            ...f.outgoing,
            ...challenges.flatMap((c) => [c.from, c.to]),
          ]),
        ])
      ).map((p) => [p.id, p]),
    );
    people.set(me.id, me);
    // settle challenges whose opponent has since played
    await Promise.all(
      challenges.map(async (c) => {
        if (
          settleChallenge(
            c,
            [me, people.get(c.from === me.id ? c.to : c.from)].filter(
              (p): p is Profile => !!p,
            ),
          )
        )
          await put(`challenge:${c.id}`, c, CHALLENGE_TTL);
      }),
    );
    const groups = (
      await Promise.all(
        me.groups.map((code) => get<GroupMeta>(`group:${code}`)),
      )
    )
      .filter((g): g is GroupMeta => !!g)
      .map((g) => ({ code: g.code, name: g.name }));
    const raceIds = (await get<string[]>(`races:${me.id}`)) ?? [];
    const races = (
      await Promise.all(raceIds.map((id) => get<Race>(`race:${id}`)))
    ).filter((r): r is Race => !!r);
    for (const r of races)
      for (const id of [r.from, r.to])
        if (!people.has(id)) {
          const p = await get<Profile>(`profile:${id}`);
          if (p) people.set(id, p);
        }
    const name = (id: string) => people.get(id)?.username ?? "someone";
    return json({
      user: {
        id: me.id,
        username: me.username,
        createdAt: me.createdAt,
        hidden: !!me.hidden,
      },
      results: me.results,
      friends: f.friends
        .map((id) => people.get(id))
        .filter((p): p is Profile => !!p)
        .map(summary),
      incoming: f.incoming.map((id) => ({ id, username: name(id) })),
      outgoing: f.outgoing.map((id) => ({ id, username: name(id) })),
      challenges: challenges.map((c) => ({
        ...c,
        fromName: name(c.from),
        toName: name(c.to),
      })),
      races: races.map((r) => ({
        ...r,
        fromName: name(r.from),
        toName: name(r.to),
      })),
      groups,
    });
  }

  if (parts[0] === "me" && parts[1] === "results" && method === "POST") {
    const me = await auth();
    const incoming =
      body.results && typeof body.results === "object"
        ? (body.results as Record<string, Partial<Result>>)
        : {};
    const added: string[] = [];
    for (const [puzzleId, r] of Object.entries(incoming).slice(0, 500)) {
      if (!PUZZLE_ID.test(puzzleId) || me.results[puzzleId]) continue; // first result for a puzzle is final
      if (!r || !GAMES.has(String(r.game)) || !MODES.has(String(r.mode)))
        continue;
      const points = Math.round(Number(r.points));
      const score = Number(r.score ?? 0);
      if (
        !Number.isFinite(points) ||
        points < 0 ||
        points > 100 ||
        !Number.isFinite(score)
      )
        continue;
      const day = Number(r.day);
      const level = LEVELS.has(String(r.level)) ? String(r.level) : undefined;
      const daily =
        Number.isInteger(day) &&
        Math.abs(day - serverDay()) <= 2 &&
        // one daily per game, mode and level per day (older apps send no level: one a day;
        // results saved before levels had their own dailies count as Hard)
        !Object.values(me.results).some(
          (x) =>
            x.day === day &&
            x.game === r.game &&
            x.mode === r.mode &&
            (!level || (x.level ?? "hard") === level),
        );
      me.results[puzzleId] = {
        game: String(r.game),
        mode: String(r.mode),
        points,
        won: !!r.won,
        score,
        at: Date.now(),
        ...(daily ? { day, ...(level ? { level } : {}) } : {}),
      };
      added.push(puzzleId);
    }
    if (added.length) {
      me.lastSeen = Date.now();
      await put(`profile:${me.id}`, me);
      // refresh this player's entry on the daily leaderboard for any day just played
      const days = new Set(
        added
          .map((id) => me.results[id].day)
          .filter((d): d is number => d !== undefined),
      );
      if (!me.hidden) for (const day of days) await syncDaily(me, day);
      // update any open challenges for these puzzles
      const ids = (await get<string[]>(`chall:${me.id}`)) ?? [];
      for (const id of ids) {
        const c = await get<Challenge>(`challenge:${id}`);
        if (c && added.includes(c.puzzleId) && settleChallenge(c, [me]))
          await put(`challenge:${id}`, c, CHALLENGE_TTL);
      }
    }
    return json({ added: added.length });
  }

  // choose whether to appear on the public daily leaderboard
  if (parts[0] === "me" && parts[1] === "visibility" && method === "POST") {
    const me = await auth();
    const hidden = !!body.hidden;
    if (hidden !== !!me.hidden) {
      me.hidden = hidden;
      await put(`profile:${me.id}`, me);
      // every day the public board can still show (entries last 8 days)
      const today = serverDay();
      const days = new Set(
        Object.values(me.results)
          .map((r) => r.day)
          .filter(
            (d): d is number =>
              d !== undefined && d >= today - 8 && d <= today + 2,
          ),
      );
      for (const day of days) await syncDaily(me, day);
      const user = await get<UserRecord>(`user:${me.username.toLowerCase()}`);
      if (user) await putUser(user, hidden);
    }
    return json({ hidden });
  }

  // ---------- player list (for adding friends) ----------
  if (parts[0] === "players" && parts.length === 1 && method === "GET") {
    await auth();
    if (!playersCache || Date.now() - playersCache.at > 60_000) {
      const out: { id: string; username: string }[] = [];
      let cursor: string | undefined;
      let backfilled = 0;
      for (let page = 0; page < 5; page++) {
        const res = await kv.list<UserMeta>({ prefix: "user:", cursor });
        for (const k of res.keys) {
          let m = k.metadata;
          // accounts made before the player list existed: add the metadata once
          if (!m?.i && backfilled < 40) {
            backfilled++;
            const user = await get<UserRecord>(k.name);
            if (!user) continue;
            const profile = await get<Profile>(`profile:${user.id}`);
            await putUser(user, !!profile?.hidden);
            m = {
              i: user.id,
              u: user.username,
              ...(profile?.hidden ? { h: 1 as const } : {}),
            };
          }
          if (m?.i && !m.h) out.push({ id: m.i, username: m.u });
        }
        if (res.list_complete || !res.cursor) break;
        cursor = res.cursor;
      }
      out.sort((a, b) =>
        a.username.localeCompare(b.username, "en", { sensitivity: "base" }),
      );
      playersCache = { at: Date.now(), data: out };
    }
    return json({ players: playersCache.data });
  }

  // ---------- admin panel (Clubhouse → Admin, unlocked with the ADMIN_PIN secret) ----------
  if (parts[0] === "admin" && parts[1] === "unlock" && method === "POST") {
    if (!opts.adminPin)
      throw new HttpError(
        503,
        "The admin PIN isn’t set up yet. Add a secret named ADMIN_PIN in Cloudflare.",
      );
    const ip = (request.headers.get("cf-connecting-ip") ?? "local").slice(
      0,
      64,
    );
    const [mine, all] = await Promise.all([
      kv.get(`pinfail:${ip}`),
      kv.get("pinfail:all"),
    ]);
    // 5 wrong tries locks this device out for 15 minutes; 30 wrong tries from anywhere locks everyone out for an hour
    if (Number(mine ?? 0) >= 5)
      throw new HttpError(429, "Too many wrong tries. Wait 15 minutes.");
    if (Number(all ?? 0) >= 30)
      throw new HttpError(
        429,
        "The vault is locked for now. Try again in an hour.",
      );
    const pin = typeof body.pin === "string" ? body.pin : "";
    if (!/^\d{4,12}$/.test(pin) || !safeEqual(pin, opts.adminPin.trim())) {
      await Promise.all([
        kv.put(`pinfail:${ip}`, String(Number(mine ?? 0) + 1), {
          expirationTtl: 900,
        }),
        kv.put("pinfail:all", String(Number(all ?? 0) + 1), {
          expirationTtl: 3600,
        }),
      ]);
      throw new HttpError(
        401,
        `Wrong PIN. ${Math.max(0, 4 - Number(mine ?? 0))} tries left.`,
      );
    }
    await kv.delete(`pinfail:${ip}`);
    const token = randomHex(32);
    await kv.put(`adm:${token}`, "1", { expirationTtl: 2 * 3600 });
    return json({ token });
  }
  if (parts[0] === "admin" && parts[1] === "lock" && method === "POST") {
    const given =
      request.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ?? "";
    if (/^[a-f0-9]{64}$/.test(given)) await kv.delete(`adm:${given}`);
    return json({ ok: true });
  }
  if (parts[0] === "admin" && parts[1] === "overview" && method === "GET") {
    await requireAdmin();
    if (adminCache && Date.now() - adminCache.at < 30_000)
      return json(adminCache.data);
    const now = Date.now();
    const today = serverDay();
    const userKeys: string[] = [];
    let cursor: string | undefined;
    for (let page = 0; page < 3; page++) {
      const res = await kv.list({ prefix: "user:", cursor });
      userKeys.push(...res.keys.map((k) => k.name));
      if (res.list_complete || !res.cursor) break;
      cursor = res.cursor;
    }
    const users = (
      await Promise.all(userKeys.slice(0, 400).map((k) => get<UserRecord>(k)))
    ).filter((u): u is UserRecord => !!u);
    const players = (
      await Promise.all(
        users.map(async (u) => {
          const [p, f] = await Promise.all([
            get<Profile>(`profile:${u.id}`),
            get<Friends>(`friends:${u.id}`),
          ]);
          if (!p) return null;
          const results = Object.values(p.results);
          const lastPlayed = results.reduce((a, r) => Math.max(a, r.at), 0);
          return {
            id: p.id,
            username: p.username,
            joined: p.createdAt,
            // signing up counts as being on
            lastSeen:
              Math.max(p.lastSeen ?? 0, lastPlayed, p.createdAt) || null,
            lastPlayed: lastPlayed || null,
            points: results.reduce(
              (a, r) => a + (r.day !== undefined ? r.points : 0),
              0,
            ),
            todayPoints: results.reduce(
              (a, r) => a + (r.day === today ? r.points : 0),
              0,
            ),
            dailiesToday: results.filter((r) => r.day === today).length,
            played: results.length,
            solved: results.filter((r) => r.won).length,
            friends: f?.friends.length ?? 0,
            groups: p.groups.length,
            hidden: !!p.hidden,
          };
        }),
      )
    ).filter((p): p is NonNullable<typeof p> => !!p);
    const fb = await kv.list({ prefix: "fb:", limit: 1000 });
    const pool = await get<{ updated: number; items: { id: string }[]; lastRun?: { jobs: Record<string, string> } }>(
      POOL_KEY,
    );
    const within = (t: number | null, ms: number) => !!t && now - t < ms;
    const data = {
      at: now,
      totals: {
        players: players.length,
        activeToday: players.filter((p) => within(p.lastSeen, 86_400_000))
          .length,
        activeWeek: players.filter((p) => within(p.lastSeen, 7 * 86_400_000))
          .length,
        newThisWeek: players.filter((p) => within(p.joined, 7 * 86_400_000))
          .length,
        dailiesToday: players.reduce((a, p) => a + p.dailiesToday, 0),
        hidden: players.filter((p) => p.hidden).length,
        feedback: fb.keys.length,
      },
      ai: {
        updated: pool?.updated || null,
        total: pool?.items.length ?? 0,
        // ai-<mode>-<game>-<day>-<n>: count today's and tomorrow's
        today:
          pool?.items.filter((i) => i.id.split("-")[3] === String(today))
            .length ?? 0,
        tomorrow:
          pool?.items.filter((i) => i.id.split("-")[3] === String(today + 1))
            .length ?? 0,
        // games the last run added nothing for, and why
        gaps: Object.entries(pool?.lastRun?.jobs ?? {})
          .filter(([, note]) => !/^[1-9]/.test(note))
          .map(([job, note]) => `${job}: ${note}`),
      },
      players: players.sort((a, b) => (b.lastSeen ?? 0) - (a.lastSeen ?? 0)),
    };
    adminCache = { at: now, data };
    return json(data);
  }

  // ---------- feedback ----------
  if (parts[0] === "feedback" && parts.length === 1 && method === "POST") {
    const me = await auth();
    const text =
      typeof body.text === "string"
        ? body.text
            .replace(/[\u0000-\u0008\u000b-\u001f]/g, "")
            .trim()
            .slice(0, 1000)
        : "";
    if (text.length < 3) throw new HttpError(400, "Write a little more first");
    const kind = FEEDBACK_KINDS.has(String(body.kind))
      ? String(body.kind)
      : "other";
    const page = cleanText(body.page, 80);
    const countKey = `fbn:${me.id}:${serverDay()}`;
    const sent = Number((await kv.get(countKey)) ?? 0);
    if (sent >= 10)
      throw new HttpError(
        429,
        "Thanks! That’s plenty of feedback for today. Try again tomorrow.",
      );
    const stamp = String(1e13 - Date.now()).padStart(13, "0"); // newest first when listed
    const item: Feedback = {
      kind,
      text,
      page,
      userId: me.id,
      username: me.username,
      at: Date.now(),
    };
    await Promise.all([
      put(`fb:${stamp}:${randomHex(3)}`, item, 365 * DAY),
      kv.put(countKey, String(sent + 1), { expirationTtl: 2 * DAY }),
    ]);
    return json({ ok: true }, 201);
  }
  if (parts[0] === "feedback" && parts.length === 1 && method === "GET") {
    await requireAdmin();
    const res = await kv.list({ prefix: "fb:", limit: 200 });
    const items = await Promise.all(
      res.keys.map(async (k) => ({
        id: k.name,
        ...(await get<Feedback>(k.name)),
      })),
    );
    return json({ items: items.filter((i) => "text" in i) });
  }
  if (parts[0] === "feedback" && parts.length === 2 && method === "DELETE") {
    await requireAdmin();
    const id = decodeURIComponent(parts[1]);
    if (!/^fb:\d{13}:[a-f0-9]{6}$/.test(id)) throw new HttpError(400, "Bad id");
    await kv.delete(id);
    return json({ ok: true });
  }

  // ---------- global daily leaderboard (public) ----------
  if (parts[0] === "daily" && method === "GET") {
    const day = Number(parts[1] ?? serverDay());
    if (!Number.isInteger(day) || Math.abs(day - serverDay()) > 7)
      throw new HttpError(400, "That day’s leaderboard isn’t available");
    const cached = boardCache.get(day);
    if (cached && Date.now() - cached.at < 30_000) return json(cached.data);
    const entries: (DailyMeta & { id: string })[] = [];
    let cursor: string | undefined;
    for (let page = 0; page < 5; page++) {
      const res = await kv.list<DailyMeta>({ prefix: `dl:${day}:`, cursor });
      for (const k of res.keys)
        if (k.metadata)
          entries.push({
            ...k.metadata,
            id: k.name.slice(`dl:${day}:`.length),
          });
      if (res.list_complete || !res.cursor) break;
      cursor = res.cursor;
    }
    const data = {
      day,
      entries: entries
        .sort((a, b) => b.p - a.p || b.w - a.w || a.u.localeCompare(b.u))
        .map((e) => ({
          id: e.id,
          username: e.u,
          points: e.p,
          won: e.w,
          played: e.n,
          medtech: e.pm,
          general: e.pg,
        })),
    };
    boardCache.set(day, { at: Date.now(), data });
    return json(data);
  }

  // ---------- friends ----------
  if (parts[0] === "friends" && method === "POST") {
    const me = await auth();
    const mine = await getFriends(me.id);
    if (parts[1] === "request") {
      const lower = cleanText(body.username, 20).toLowerCase();
      const target = await get<UserRecord>(`user:${lower}`);
      if (!target) throw new HttpError(404, "No player with that username");
      if (target.id === me.id) throw new HttpError(400, "That’s you!");
      if (mine.friends.includes(target.id))
        throw new HttpError(
          409,
          `You’re already friends with ${target.username}`,
        );
      if (mine.friends.length >= MAX_FRIENDS)
        throw new HttpError(400, "Friend list is full");
      const theirs = await getFriends(target.id);
      if (mine.incoming.includes(target.id)) {
        // they already asked — accept straight away
        mine.incoming = mine.incoming.filter((x) => x !== target.id);
        theirs.outgoing = theirs.outgoing.filter((x) => x !== me.id);
        mine.friends.push(target.id);
        theirs.friends.push(me.id);
        await Promise.all([
          put(`friends:${me.id}`, mine),
          put(`friends:${target.id}`, theirs),
        ]);
        return json({ status: "friends", username: target.username });
      }
      if (!mine.outgoing.includes(target.id)) mine.outgoing.push(target.id);
      if (!theirs.incoming.includes(me.id)) theirs.incoming.push(me.id);
      await Promise.all([
        put(`friends:${me.id}`, mine),
        put(`friends:${target.id}`, theirs),
      ]);
      return json({ status: "requested", username: target.username });
    }
    const otherId = typeof body.userId === "string" ? body.userId : "";
    if (!otherId) throw new HttpError(400, "userId required");
    const theirs = await getFriends(otherId);
    if (parts[1] === "respond") {
      if (!mine.incoming.includes(otherId))
        throw new HttpError(404, "No such request");
      mine.incoming = mine.incoming.filter((x) => x !== otherId);
      theirs.outgoing = theirs.outgoing.filter((x) => x !== me.id);
      if (body.accept) {
        if (!mine.friends.includes(otherId)) mine.friends.push(otherId);
        if (!theirs.friends.includes(me.id)) theirs.friends.push(me.id);
      }
      await Promise.all([
        put(`friends:${me.id}`, mine),
        put(`friends:${otherId}`, theirs),
      ]);
      return json({ ok: true });
    }
    if (parts[1] === "remove") {
      // also cancels a pending request in either direction
      for (const k of ["friends", "incoming", "outgoing"] as const)
        mine[k] = mine[k].filter((x) => x !== otherId);
      for (const k of ["friends", "incoming", "outgoing"] as const)
        theirs[k] = theirs[k].filter((x) => x !== me.id);
      await Promise.all([
        put(`friends:${me.id}`, mine),
        put(`friends:${otherId}`, theirs),
      ]);
      return json({ ok: true });
    }
  }

  // ---------- challenges ----------
  if (parts[0] === "challenges" && method === "POST") {
    const me = await auth();
    if (parts.length === 1) {
      const to = typeof body.to === "string" ? body.to : "";
      const puzzleId = String(body.puzzleId ?? "");
      if (
        !GAMES.has(String(body.game)) ||
        !MODES.has(String(body.mode)) ||
        !PUZZLE_ID.test(puzzleId)
      )
        throw new HttpError(400, "Invalid challenge");
      const mine = await getFriends(me.id);
      if (!mine.friends.includes(to))
        throw new HttpError(403, "You can only challenge friends");
      const them = await get<Profile>(`profile:${to}`);
      if (!them) throw new HttpError(404, "Player not found");
      const c: Challenge = {
        id: randomHex(8),
        from: me.id,
        to,
        game: String(body.game),
        mode: String(body.mode),
        puzzleId,
        createdAt: Date.now(),
        status: "open",
        results: {},
      };
      settleChallenge(c, [me, them]);
      await put(`challenge:${c.id}`, c, CHALLENGE_TTL);
      for (const uid of [me.id, to]) {
        const list = (await get<string[]>(`chall:${uid}`)) ?? [];
        await put(`chall:${uid}`, [c.id, ...list].slice(0, 40), CHALLENGE_TTL);
      }
      return json({ ...c, fromName: me.username, toName: them.username }, 201);
    }
    if (parts[2] === "decline") {
      const c = await get<Challenge>(`challenge:${parts[1]}`);
      if (!c || (c.to !== me.id && c.from !== me.id))
        throw new HttpError(404, "Challenge not found");
      if (c.status === "open") {
        c.status = "declined";
        await put(`challenge:${c.id}`, c, CHALLENGE_TTL);
      }
      return json({ ok: true });
    }
  }

  // ---------- races (live head-to-head on the same fresh puzzle) ----------
  if (parts[0] === "races") {
    const me = await auth();
    const raceView = async (r: Race) => {
      const [a, b] = await profiles([r.from, r.to]);
      const name = (id: string) =>
        [a, b].find((p) => p?.id === id)?.username ?? "someone";
      return {
        ...r,
        fromName: name(r.from),
        toName: name(r.to),
        now: Date.now(),
      };
    };
    if (parts.length === 1 && method === "POST") {
      const to = typeof body.to === "string" ? body.to : "";
      const puzzleId = String(body.puzzleId ?? "");
      if (
        !GAMES.has(String(body.game)) ||
        !MODES.has(String(body.mode)) ||
        !RACE_PUZZLE.test(puzzleId)
      )
        throw new HttpError(400, "Invalid race");
      const mine = await getFriends(me.id);
      if (!mine.friends.includes(to))
        throw new HttpError(403, "You can only race friends");
      const r: Race = {
        id: randomHex(8),
        from: me.id,
        to,
        game: String(body.game),
        mode: String(body.mode),
        puzzleId,
        createdAt: Date.now(),
        status: "waiting",
        ready: {},
        startAt: null,
        results: {},
      };
      await put(`race:${r.id}`, r, RACE_TTL);
      for (const uid of [me.id, to]) {
        const list = (await get<string[]>(`races:${uid}`)) ?? [];
        await put(`races:${uid}`, [r.id, ...list].slice(0, 20), RACE_TTL);
      }
      return json(await raceView(r), 201);
    }
    const r = await get<Race>(`race:${parts[1] ?? ""}`);
    if (!r || (r.from !== me.id && r.to !== me.id))
      throw new HttpError(404, "Race not found");
    if (parts.length === 2 && method === "GET") return json(await raceView(r));
    if (parts[2] === "ready" && method === "POST") {
      if (r.status === "waiting") {
        r.ready[me.id] = true;
        if (r.ready[r.from] && r.ready[r.to]) {
          r.status = "live";
          r.startAt = Date.now() + RACE_COUNTDOWN_MS;
        }
        await put(`race:${r.id}`, r, RACE_TTL);
      }
      return json(await raceView(r));
    }
    if (parts[2] === "finish" && method === "POST") {
      if (r.status === "live" && r.startAt && !r.results[me.id]) {
        // the server times the race, from the shared start to when the result arrives
        const ms = Math.max(0, Date.now() - r.startAt);
        const mistakes = Math.max(
          0,
          Math.min(20, Math.round(Number(body.mistakes) || 0)),
        );
        const won = !!body.won;
        r.results[me.id] = {
          won,
          mistakes,
          ms,
          total: ms + mistakes * RACE_PENALTY_MS,
        };
        if (r.results[r.from] && r.results[r.to]) r.status = "done";
        await put(`race:${r.id}`, r, RACE_TTL);
      }
      return json(await raceView(r));
    }
    if (parts[2] === "cancel" && method === "POST") {
      if (r.status === "waiting") {
        r.status = "cancelled";
        await put(`race:${r.id}`, r, RACE_TTL);
      }
      return json(await raceView(r));
    }
  }

  // ---------- groups ----------
  if (parts[0] === "groups") {
    // the signed-in viewer, if any (group pages can be opened without signing in)
    const viewerId = await auth().then(
      (p) => p.id,
      () => null,
    );
    const groupView = async (meta: GroupMeta) => {
      const members = await profiles(Object.keys(meta.members));
      const scores: Record<string, Record<string, Omit<Result, "score">>> = {};
      const names: Record<
        string,
        { name: string; joinedAt: number; hidden?: boolean }
      > = {};
      for (const id of Object.keys(meta.members)) {
        const p = members.find((m) => m.id === id);
        names[id] = {
          name: p?.username ?? meta.members[id].name,
          joinedAt: meta.members[id].joinedAt,
        };
        // hidden players stay in the member list but their scores are only shown to themselves
        if (p?.hidden && id !== viewerId) {
          names[id].hidden = true;
          scores[id] = {};
          continue;
        }
        // group leaderboards count daily puzzles only; practice rounds are just for fun
        scores[id] = p
          ? Object.fromEntries(
              Object.entries(p.results)
                .filter(([, r]) => r.day !== undefined)
                .map(([k, r]) => [
                  k,
                  {
                    game: r.game,
                    mode: r.mode,
                    points: r.points,
                    won: r.won,
                    at: r.at,
                  },
                ]),
            )
          : {};
      }
      // last week's (Monday–Sunday, Sydney time) top scorer among members who show their scores
      const today = sydneyDay(Date.now());
      const lastWeek = weekOfDay(today) - 1;
      const ranks: Record<string, string> = {};
      let champion: { id: string; points: number } | null = null;
      for (const p of members) {
        if (!meta.members[p.id] || (p.hidden && p.id !== viewerId)) continue;
        const rs = Object.values(p.results);
        const r = rankFor(rs, today);
        if (r) ranks[p.id] = r.id;
        if (p.hidden) continue; // a hidden player can see their own rank but can't be crowned
        const pts = rs.reduce(
          (a, x) =>
            a +
            (x.day !== undefined && weekOfDay(x.day) === lastWeek
              ? x.points
              : 0),
          0,
        );
        if (pts > 0 && (!champion || pts > champion.points))
          champion = { id: p.id, points: pts };
      }
      return { ...meta, members: names, scores, ranks, champion };
    };

    if (parts.length === 1 && method === "POST") {
      const me = await auth();
      const name = cleanText(body.name);
      if (!name) throw new HttpError(400, "Give your group a name");
      if (me.groups.length >= MAX_GROUPS)
        throw new HttpError(400, `You can be in up to ${MAX_GROUPS} groups`);
      let code = "";
      for (let i = 0; i < 6; i++) {
        code = Array.from(
          crypto.getRandomValues(new Uint8Array(6)),
          (b) => CODE_ALPHABET[b % CODE_ALPHABET.length],
        ).join("");
        if (!(await kv.get(`group:${code}`))) break;
      }
      const meta: GroupMeta = {
        code,
        name,
        hostId: me.id,
        createdAt: Date.now(),
        members: { [me.id]: { name: me.username, joinedAt: Date.now() } },
      };
      me.groups = [code, ...me.groups];
      await Promise.all([
        put(`group:${code}`, meta, GROUP_TTL),
        put(`profile:${me.id}`, me),
      ]);
      return json(await groupView(meta), 201);
    }

    const code = (parts[1] ?? "").toUpperCase();
    if (!/^[A-Z0-9]{6}$/.test(code))
      throw new HttpError(404, "Invalid group code");
    const meta = await get<GroupMeta>(`group:${code}`);
    if (!meta) throw new HttpError(404, "No group with that code");

    if (parts.length === 2 && method === "GET")
      return json(await groupView(meta));

    // ---------- group chat (members only) ----------
    if (parts[2] === "chat") {
      const me = await auth();
      if (!meta.members[me.id])
        throw new HttpError(403, "Join the group to see its chat");
      const chat = (await get<{ messages: ChatMessage[] }>(
        `gchat:${code}`,
      )) ?? { messages: [] };
      if (method === "GET")
        return json({ messages: chat.messages, now: Date.now() });
      if (method === "POST" && parts.length === 3) {
        const text =
          typeof body.text === "string"
            ? body.text
                .replace(/[\u0000-\u0008\u000b-\u001f]/g, "")
                .trim()
                .slice(0, 300)
            : "";
        if (!text) throw new HttpError(400, "Write a message first");
        const recent = chat.messages.filter(
          (m) => m.userId === me.id && Date.now() - m.at < 86_400_000,
        ).length;
        if (recent >= 30)
          throw new HttpError(
            429,
            "That’s 30 messages today. The chat will be here tomorrow!",
          );
        const msg: ChatMessage = {
          id: randomHex(6),
          userId: me.id,
          name: me.username,
          text,
          at: Date.now(),
        };
        chat.messages = [...chat.messages, msg].slice(-100);
        await put(`gchat:${code}`, chat, GROUP_TTL);
        return json({ messages: chat.messages, now: Date.now() }, 201);
      }
      if (method === "POST" && parts[3] === "delete") {
        const msg = chat.messages.find((m) => m.id === body.id);
        if (!msg) return json({ messages: chat.messages, now: Date.now() });
        // your own messages, or any message if you host the group
        if (msg.userId !== me.id && meta.hostId !== me.id)
          throw new HttpError(403, "You can only delete your own messages");
        chat.messages = chat.messages.filter((m) => m.id !== msg.id);
        await put(`gchat:${code}`, chat, GROUP_TTL);
        return json({ messages: chat.messages, now: Date.now() });
      }
    }

    if (parts[2] === "join" && method === "POST") {
      const me = await auth();
      if (!meta.members[me.id]) {
        if (Object.keys(meta.members).length >= MAX_MEMBERS)
          throw new HttpError(400, "This group is full");
        if (me.groups.length >= MAX_GROUPS)
          throw new HttpError(400, `You can be in up to ${MAX_GROUPS} groups`);
        meta.members[me.id] = { name: me.username, joinedAt: Date.now() };
        await put(`group:${code}`, meta, GROUP_TTL);
      }
      if (!me.groups.includes(code)) {
        me.groups = [code, ...me.groups];
        await put(`profile:${me.id}`, me);
      }
      return json(await groupView(meta));
    }

    if (parts[2] === "leave" && method === "POST") {
      const me = await auth();
      delete meta.members[me.id];
      if (meta.hostId === me.id)
        meta.hostId = Object.keys(meta.members)[0] ?? me.id;
      me.groups = me.groups.filter((c) => c !== code);
      await Promise.all([
        put(`group:${code}`, meta, GROUP_TTL),
        put(`profile:${me.id}`, me),
      ]);
      return json({ ok: true });
    }
  }

  throw new HttpError(404, "Not found");
}
