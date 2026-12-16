// Group leaderboard API, shared by the Cloudflare Pages Function (functions/api/groups/[[path]].ts)
// and the Vite dev server (server/devApi.ts). Storage is any KV-like store.

export interface KVLike {
  get(key: string): Promise<string | null>;
  put(key: string, value: string, options?: { expirationTtl?: number }): Promise<void>;
}

export interface Member {
  name: string;
  joinedAt: number;
}

export interface GroupMeta {
  code: string;
  name: string;
  hostId: string;
  createdAt: number;
  members: Record<string, Member>;
}

export interface ResultEntry {
  game: string;
  mode: string;
  points: number;
  won: boolean;
  at: number;
}

export interface GroupView extends GroupMeta {
  scores: Record<string, Record<string, ResultEntry>>; // playerId -> puzzleId -> result
}

const TTL = 60 * 60 * 24 * 180; // keep inactive groups for 180 days
const MAX_MEMBERS = 50;
const GAMES = new Set(['wordle', 'connections', 'strands', 'mini', 'inventors', 'clues']);
const MODES = new Set(['medtech', 'general']);
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
const fail = (message: string, status = 400) => json({ error: message }, status);

const cleanName = (v: unknown) => (typeof v === 'string' ? v.replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, 24) : '');
const validId = (v: unknown): v is string => typeof v === 'string' && /^[a-zA-Z0-9-]{8,64}$/.test(v);

function newCode() {
  const bytes = crypto.getRandomValues(new Uint8Array(6));
  return Array.from(bytes, (b) => ALPHABET[b % ALPHABET.length]).join('');
}

async function readMeta(kv: KVLike, code: string): Promise<GroupMeta | null> {
  const raw = await kv.get(`group:${code}`);
  return raw ? (JSON.parse(raw) as GroupMeta) : null;
}

async function view(kv: KVLike, meta: GroupMeta): Promise<GroupView> {
  const ids = Object.keys(meta.members);
  const rows = await Promise.all(ids.map((id) => kv.get(`scores:${meta.code}:${id}`)));
  const scores: GroupView['scores'] = {};
  ids.forEach((id, i) => (scores[id] = rows[i] ? JSON.parse(rows[i]!) : {}));
  return { ...meta, scores };
}

export async function handleGroups(request: Request, kv: KVLike, path: string[]): Promise<Response> {
  const method = request.method.toUpperCase();
  let body: Record<string, unknown> = {};
  if (method === 'POST') {
    try {
      body = (await request.json()) as Record<string, unknown>;
    } catch {
      return fail('Invalid JSON');
    }
  }

  // POST /api/groups  -> create
  if (path.length === 0 && method === 'POST') {
    const name = cleanName(body.name);
    const playerName = cleanName(body.playerName);
    if (!name || !playerName || !validId(body.playerId)) return fail('Group name, your name and player id are required');
    let code = newCode();
    for (let i = 0; i < 5 && (await kv.get(`group:${code}`)); i++) code = newCode();
    const meta: GroupMeta = { code, name, hostId: body.playerId, createdAt: Date.now(), members: { [body.playerId]: { name: playerName, joinedAt: Date.now() } } };
    await kv.put(`group:${code}`, JSON.stringify(meta), { expirationTtl: TTL });
    return json(await view(kv, meta), 201);
  }

  const code = (path[0] ?? '').toUpperCase();
  if (!/^[A-Z0-9]{6}$/.test(code)) return fail('Invalid group code', 404);
  const meta = await readMeta(kv, code);
  if (!meta) return fail('No group with that code', 404);

  // GET /api/groups/:code
  if (path.length === 1 && method === 'GET') return json(await view(kv, meta));

  // POST /api/groups/:code/join
  if (path[1] === 'join' && method === 'POST') {
    const playerName = cleanName(body.playerName);
    if (!playerName || !validId(body.playerId)) return fail('Your name and player id are required');
    if (!meta.members[body.playerId] && Object.keys(meta.members).length >= MAX_MEMBERS) return fail('This group is full');
    meta.members[body.playerId] = { name: playerName, joinedAt: meta.members[body.playerId]?.joinedAt ?? Date.now() };
    await kv.put(`group:${code}`, JSON.stringify(meta), { expirationTtl: TTL });
    return json(await view(kv, meta));
  }

  // POST /api/groups/:code/leave
  if (path[1] === 'leave' && method === 'POST') {
    if (!validId(body.playerId)) return fail('Player id required');
    delete meta.members[body.playerId];
    await kv.put(`group:${code}`, JSON.stringify(meta), { expirationTtl: TTL });
    return json({ ok: true });
  }

  // POST /api/groups/:code/results  { playerId, results: { [puzzleId]: ResultEntry } }
  if (path[1] === 'results' && method === 'POST') {
    if (!validId(body.playerId) || !meta.members[body.playerId]) return fail('Join the group first', 403);
    const incoming = body.results;
    if (!incoming || typeof incoming !== 'object') return fail('results required');
    const key = `scores:${code}:${body.playerId}`;
    const existing: Record<string, ResultEntry> = JSON.parse((await kv.get(key)) ?? '{}');
    for (const [puzzleId, r] of Object.entries(incoming as Record<string, Partial<ResultEntry>>).slice(0, 500)) {
      if (!/^[a-z]{2}\d{2}$/.test(puzzleId) || existing[puzzleId]) continue; // first result for a puzzle is final
      if (!r || !GAMES.has(String(r.game)) || !MODES.has(String(r.mode))) continue;
      const points = Math.round(Number(r.points));
      if (!Number.isFinite(points) || points < 0 || points > 100) continue;
      existing[puzzleId] = { game: String(r.game), mode: String(r.mode), points, won: !!r.won, at: Date.now() };
    }
    await kv.put(key, JSON.stringify(existing), { expirationTtl: TTL });
    await kv.put(`group:${code}`, JSON.stringify(meta), { expirationTtl: TTL }); // refresh expiry
    return json(await view(kv, meta));
  }

  return fail('Not found', 404);
}
