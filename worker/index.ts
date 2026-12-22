// Cloudflare Worker entry: serves the built site from ./dist and the API at /api/*,
// and makes new AI puzzles every night (see server/aiGen.ts and "triggers" in wrangler.jsonc).
import { handleApi, type KVLike } from '../server/api.ts';
import { MODES, runNightly, workersAiLlm, geminiLlm, withFallback, WORKERS_AI_MODELS, DEFAULT_GEMINI_MODEL, BACKUP_GEMINI_MODEL, type Llm, type WorkersAi } from '../server/aiGen.ts';

interface Env {
  ASSETS: { fetch(request: Request): Promise<Response> };
  GROUPS?: KVLike;
  /** Workers AI binding: free daily allowance, no API key */
  AI?: WorkersAi;
  /** Optional secret: a Google AI Studio key. When set, Gemini writes the puzzles and Workers AI is the backup. */
  GEMINI_API_KEY?: string;
  /** Optional: a different Gemini model (default gemini-flash-latest) */
  GEMINI_MODEL?: string;
  /** Optional: a different Workers AI model id */
  AI_MODEL?: string;
  /** Optional: puzzles to ask for per game and mode each night (default 3) */
  AI_PER_GAME?: string;
  /** Optional secret: lets POST /api/ai-puzzles/run make a batch straight away */
  ADMIN_TOKEN?: string;
  /** unlocks the admin panel in the Clubhouse */
  ADMIN_PIN?: string;
}

const json = (data: unknown, status = 200) => new Response(JSON.stringify(data, null, 2), { status, headers: { 'content-type': 'application/json' } });

async function makePuzzles(env: Env, modes?: ('medtech' | 'general')[]) {
  if (!env.GROUPS) throw new Error('Needs the GROUPS KV binding (see wrangler.jsonc).');
  const cloudflare: Llm | undefined = env.AI ? workersAiLlm(env.AI, env.AI_MODEL ? [env.AI_MODEL, ...WORKERS_AI_MODELS] : WORKERS_AI_MODELS) : undefined;
  const fallbacks: string[] = []; // the backup Gemini model failed too, so Workers AI was used
  const geminiBusy: string[] = []; // the main Gemini model failed, so the backup Gemini model was tried
  const llm = env.GEMINI_API_KEY
    ? withFallback(
        geminiLlm(env.GEMINI_API_KEY.trim(), env.GEMINI_MODEL || DEFAULT_GEMINI_MODEL),
        withFallback(geminiLlm(env.GEMINI_API_KEY.trim(), BACKUP_GEMINI_MODEL), cloudflare, (why) => fallbacks.push(why)),
        (why) => geminiBusy.push(why),
      )
    : cloudflare;
  if (!llm) throw new Error('No AI configured: add the GEMINI_API_KEY secret or the AI binding.');
  const perGame = Math.min(6, Math.max(1, Number(env.AI_PER_GAME) || 3));
  const report = await runNightly(env.GROUPS, llm, { perGame, modes });
  return {
    ai: env.GEMINI_API_KEY ? `Gemini (${env.GEMINI_MODEL || DEFAULT_GEMINI_MODEL})` : `Cloudflare (${env.AI_MODEL || WORKERS_AI_MODELS[0]} or the next available model)`,
    ...report,
    usedGeminiBackup: geminiBusy.length,
    usedCloudflareBackup: fallbacks.length,
    geminiErrors: [...new Set([...geminiBusy, ...fallbacks])].slice(0, 4),
  };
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
        // ?mode=medtech or ?mode=general: one mode per call stays under the free plan's request limit
        const mode = url.searchParams.get('mode');
        return json(await makePuzzles(env, mode === 'medtech' || mode === 'general' ? [mode] : undefined));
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
      return handleApi(request, env.GROUPS, url.pathname, { adminToken: env.ADMIN_TOKEN, adminPin: env.ADMIN_PIN });
    }
    return env.ASSETS.fetch(request);
  },

  // Runs on the cron schedules in wrangler.jsonc: MedTech at :07, General at :37. Doing one mode per run
  // keeps each run under the free plan's limit of 50 outgoing requests (retries and backups add up).
  async scheduled(controller: { cron?: string }, env: Env, ctx: { waitUntil(p: Promise<unknown>): void }): Promise<void> {
    const modes = controller.cron?.startsWith('37 ') ? (['general'] as const) : controller.cron?.startsWith('7 ') ? (['medtech'] as const) : MODES;
    ctx.waitUntil(
      makePuzzles(env, [...modes]).then(
        (r) => console.log('AI puzzles', JSON.stringify(r)),
        (e) => console.error('AI puzzles failed', e),
      ),
    );
  },
};
