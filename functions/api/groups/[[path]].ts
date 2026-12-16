// Cloudflare Pages Function: /api/groups/*
// Requires a KV namespace bound as GROUPS (Pages project → Settings → Bindings).
import { handleGroups, type KVLike } from '../../../server/groups';

interface Env {
  GROUPS?: KVLike;
}

export const onRequest = async (context: { request: Request; env: Env; params: { path?: string | string[] } }) => {
  if (!context.env.GROUPS) {
    return new Response(JSON.stringify({ error: 'Groups are not configured: bind a KV namespace named GROUPS to this Pages project.' }), {
      status: 503,
      headers: { 'content-type': 'application/json' },
    });
  }
  const p = context.params.path;
  const path = Array.isArray(p) ? p : p ? [p] : [];
  return handleGroups(context.request, context.env.GROUPS, path);
};
