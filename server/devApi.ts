// Vite dev-server middleware that serves /api/* with an in-memory store,
// so accounts, friends, challenges and groups work locally with `npm run dev`
// (data resets when the dev server restarts).
import type { Plugin } from 'vite';
import { handleApi, type KVLike } from './api.ts';

export function devApi(): Plugin {
  const store = new Map<string, { value: string; metadata?: unknown }>();
  const kv: KVLike = {
    get: async (k) => store.get(k)?.value ?? null,
    put: async (k, value, options) => void store.set(k, { value, metadata: options?.metadata }),
    delete: async (k) => void store.delete(k),
    list: async <M,>({ prefix }: { prefix: string }) => ({
      keys: [...store.entries()].filter(([k]) => k.startsWith(prefix)).sort(([a], [b]) => a.localeCompare(b)).map(([name, v]) => ({ name, metadata: v.metadata as M })),
      list_complete: true,
    }),
  };
  return {
    name: 'dev-api',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        if (!req.url?.startsWith('/api/')) return next();
        const chunks: Buffer[] = [];
        for await (const c of req) chunks.push(c as Buffer);
        const url = new URL(req.url, 'http://localhost');
        const headers: Record<string, string> = { 'content-type': 'application/json' };
        if (req.headers.authorization) headers.authorization = req.headers.authorization;
        const request = new Request(url, {
          method: req.method,
          headers,
          body: req.method === 'POST' ? Buffer.concat(chunks).toString() : undefined,
        });
        const response = await handleApi(request, kv, url.pathname, { adminToken: process.env.ADMIN_TOKEN, adminPin: process.env.ADMIN_PIN });
        res.statusCode = response.status;
        response.headers.forEach((v, k) => res.setHeader(k, v));
        res.end(await response.text());
      });
    },
  };
}
