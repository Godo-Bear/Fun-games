// Vite dev-server middleware that serves /api/groups with an in-memory store,
// so groups work locally with `npm run dev` (data resets when the server restarts).
import type { Plugin } from 'vite';
import { handleGroups, type KVLike } from './groups.ts';

export function devGroupsApi(): Plugin {
  const store = new Map<string, string>();
  const kv: KVLike = {
    get: async (k) => store.get(k) ?? null,
    put: async (k, v) => void store.set(k, v),
  };
  return {
    name: 'dev-groups-api',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        if (!req.url?.startsWith('/api/groups')) return next();
        const chunks: Buffer[] = [];
        for await (const c of req) chunks.push(c as Buffer);
        const url = new URL(req.url, 'http://localhost');
        const request = new Request(url, {
          method: req.method,
          headers: { 'content-type': 'application/json' },
          body: req.method === 'POST' ? Buffer.concat(chunks).toString() : undefined,
        });
        const path = url.pathname.replace(/^\/api\/groups\/?/, '').split('/').filter(Boolean);
        const response = await handleGroups(request, kv, path);
        res.statusCode = response.status;
        response.headers.forEach((v, k) => res.setHeader(k, v));
        res.end(await response.text());
      });
    },
  };
}
