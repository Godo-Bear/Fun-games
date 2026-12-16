// Cloudflare Worker entry: serves the built site from ./dist and the groups API at /api/groups/*.
import { handleGroups, type KVLike } from '../server/groups.ts';

interface Env {
  ASSETS: { fetch(request: Request): Promise<Response> };
  GROUPS?: KVLike;
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname === '/api/groups' || url.pathname.startsWith('/api/groups/')) {
      if (!env.GROUPS) {
        return new Response(JSON.stringify({ error: 'Groups are not configured: add a KV namespace binding named GROUPS.' }), {
          status: 503,
          headers: { 'content-type': 'application/json' },
        });
      }
      const path = url.pathname.replace(/^\/api\/groups\/?/, '').split('/').filter(Boolean);
      return handleGroups(request, env.GROUPS, path);
    }
    return env.ASSETS.fetch(request);
  },
};
