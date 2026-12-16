// Cloudflare Worker entry: serves the built site from ./dist and the API at /api/*.
import { handleApi, type KVLike } from '../server/api.ts';

interface Env {
  ASSETS: { fetch(request: Request): Promise<Response> };
  GROUPS?: KVLike;
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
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
};
