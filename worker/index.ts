// Cloudflare Worker entry: serves the built site from ./dist and the API at /api/*,
// and makes new AI puzzles every night (see server/aiGen.ts and "triggers" in wrangler.jsonc).
import { handleApi, type KVLike } from '../server/api.ts';
import { runNightly, workersAiLlm, DEFAULT_MODEL, type WorkersAi } from '../server/aiGen.ts';

interface Env {
  ASSETS: { fetch(request: Request): Promise<Response> };
  GROUPS?: KVLike;
  /** Workers AI binding: free daily allowance, no API key */
  AI?: WorkersAi;
  /** Optional: a different Workers AI model id */
  AI_MODEL?: string;
  /** Optional: puzzles to ask for per game and mode each night (default 3) */
  AI_PER_GAME?: string;
  /** Optional secret: lets POST /api/ai-puzzles/run make a batch straight away */
  ADMIN_TOKEN?: string;
}

const json = (data: unknown, status = 200) => new Response(JSON.stringify(data, null, 2), { status, headers: { 'content-type': 'application/json' } });

function makePuzzles(env: Env) {
  if (!env.GROUPS || !env.AI) throw new Error('Needs the GROUPS KV binding and the AI binding (see wrangler.jsonc).');
  const perGame = Math.min(6, Math.max(1, Number(env.AI_PER_GAME) || 3));
  return runNightly(env.GROUPS, workersAiLlm(env.AI, env.AI_MODEL || DEFAULT_MODEL), { perGame });
}

/** Constant-time compare, so the admin token can't be guessed a character at a time. */
function sameToken(a: string, b: string) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname === '/api/ai-puzzles/run' && request.method === 'POST') {
      const given = request.headers.get('authorization')?.replace(/^Bearer\s+/i, '') ?? '';
      if (!env.ADMIN_TOKEN || !sameToken(given, env.ADMIN_TOKEN)) return json({ error: 'Not allowed' }, 403);
      try {
        return json(await makePuzzles(env));
      } catch (e) {
        return json({ error: e instanceof Error ? e.message : String(e) }, 500);
      }
    }
    if (url.pathname.startsWith('/api/')) {
      if (!env.GROUPS) {
        return new Response(JSON.stringify({ error: 'Accounts are not configured: add a KV namespace binding named GROUPS.' }), {
          status: 503,
          headers: { 'content-type': 'application/json' },
        });
      }
      return handleApi(request, env.GROUPS, url.pathname);
    }
    return env.ASSETS.fetch(request);
  },

  // Runs on the cron schedule in wrangler.jsonc.
  async scheduled(_controller: unknown, env: Env, ctx: { waitUntil(p: Promise<unknown>): void }): Promise<void> {
    ctx.waitUntil(
      makePuzzles(env).then(
        (r) => console.log('AI puzzles', JSON.stringify(r)),
        (e) => console.error('AI puzzles failed', e),
      ),
    );
  },
};
