// Offline tests for monthly ranks, the weekly group champion, group chat and races.
// Run: npm run test:social
import { handleApi, type KVLike } from '../server/api.ts';
import { rankFor, monthOfDay, weekOfDay } from '../src/lib/rank.ts';
import { sydneyDay } from '../server/aiGen.ts';

let failed = 0;
const fail = (m: string) => {
  console.error('FAIL:', m);
  failed++;
};

// ---- ranks: climb with this month's points, drop one tier each new month
const day = (y: number, m: number, d: number) => Math.round((Date.UTC(y, m - 1, d) - Date.UTC(2026, 0, 1)) / 86_400_000);
const jan15 = day(2026, 1, 15);
const feb10 = day(2026, 2, 10);
const mar10 = day(2026, 3, 10);
if (monthOfDay(jan15) !== 0 || monthOfDay(feb10) !== 1 || monthOfDay(day(2027, 1, 1)) !== 12) fail('monthOfDay');
if (rankFor([], jan15) !== null) fail('no points should be unranked');
const diamondJan = [{ day: jan15, points: 1400 }];
if (rankFor(diamondJan, jan15)?.id !== 'diamond') fail('1400 in a month should be Diamond');
if (rankFor(diamondJan, feb10)?.id !== 'gold') fail(`Diamond should drop to Gold next month, got ${rankFor(diamondJan, feb10)?.id}`);
if (rankFor(diamondJan, mar10)?.id !== 'silver') fail('two months later should be Silver');
if (rankFor([...diamondJan, { day: feb10, points: 1350 }], feb10)?.id !== 'diamond') fail('climb back to Diamond with this month’s points');
if (rankFor([{ day: jan15, points: 50 }], day(2026, 6, 1))?.id !== 'bronze') fail('never below Bronze once ranked');
const legend = [{ day: jan15, points: 5500 }];
if (rankFor(legend, jan15)?.id !== 'legend' || rankFor(legend, jan15)?.nextAt !== null) fail('5500 should be Legend, the top rank');
if (rankFor(legend, feb10)?.id !== 'grandmaster' || rankFor(legend, mar10)?.id !== 'master') fail('Legend should drop one rank a month');
if (rankFor([{ day: jan15, points: 2300 }], jan15)?.id !== 'master' || rankFor([{ day: jan15, points: 3600 }], jan15)?.id !== 'grandmaster') fail('Master/Grandmaster thresholds');
const g = rankFor([{ day: feb10, points: 700 }], feb10)!;
if (g.id !== 'gold' || g.nextAt !== 1350 || g.monthPoints !== 700 || g.monthEnd !== day(2026, 2, 28)) fail(`gold info ${JSON.stringify(g)}`);
if (weekOfDay(day(2026, 1, 5)) !== weekOfDay(day(2026, 1, 11)) || weekOfDay(day(2026, 1, 11)) === weekOfDay(day(2026, 1, 12))) fail('weeks run Monday to Sunday');
console.log('ranks ok');

// ---- API with an in-memory store
const store = new Map<string, { value: string; metadata?: unknown }>();
const kv: KVLike = {
  get: async (k) => store.get(k)?.value ?? null,
  put: async (k, value, o) => void store.set(k, { value, metadata: o?.metadata }),
  delete: async (k) => void store.delete(k),
  list: async <M,>({ prefix }: { prefix: string }) => ({ keys: [...store.entries()].filter(([k]) => k.startsWith(prefix)).map(([name, v]) => ({ name, metadata: v.metadata as M })), list_complete: true }),
};
const call = async (path: string, body?: unknown, token?: string) => {
  const res = await handleApi(new Request('http://x/api' + path, { method: body === undefined ? 'GET' : 'POST', headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) }), kv, '/api' + path);
  return { status: res.status, data: (await res.json()) as any };
};
const signup = async (u: string) => (await call('/auth/signup', { username: u, password: 'hunter22' })).data as { token: string; user: { id: string } };
const amy = await signup('amy');
const ben = await signup('ben');
const cat = await signup('cat');

// put last week's dailies straight into the profiles (the API only accepts recent days)
const today = sydneyDay(Date.now());
const lastWeekDay = (weekOfDay(today) - 1) * 7 - 3 + 2; // a Wednesday last week
const addResults = (id: string, rs: Record<string, unknown>) => {
  const p = JSON.parse(store.get(`profile:${id}`)!.value);
  Object.assign(p.results, rs);
  store.set(`profile:${id}`, { value: JSON.stringify(p) });
};
addResults(amy.user.id, { 'ai-general-wordle-1-0': { game: 'wordle', mode: 'general', points: 60, won: true, score: 2, at: Date.now(), day: lastWeekDay } });
addResults(ben.user.id, { 'ai-general-wordle-1-1': { game: 'wordle', mode: 'general', points: 90, won: true, score: 1, at: Date.now(), day: lastWeekDay } });
// cat scored more, but this week: doesn't count for last week's crown
addResults(cat.user.id, { 'ai-general-wordle-1-2': { game: 'wordle', mode: 'general', points: 300, won: true, score: 1, at: Date.now(), day: today } });

const grp = (await call('/groups', { name: 'Crew' }, amy.token)).data;
await call(`/groups/${grp.code}/join`, {}, ben.token);
await call(`/groups/${grp.code}/join`, {}, cat.token);
let view = (await call(`/groups/${grp.code}`, undefined, amy.token)).data;
if (view.champion?.id !== ben.user.id || view.champion.points !== 90) fail(`champion should be ben with 90, got ${JSON.stringify(view.champion)}`);
if (!view.ranks[ben.user.id] || !view.ranks[cat.user.id]) fail('ranks missing');
// hidden players can't be crowned and their rank is private
await call('/me/visibility', { hidden: true }, ben.token);
view = (await call(`/groups/${grp.code}`, undefined, amy.token)).data;
if (view.champion?.id !== amy.user.id) fail(`hidden ben shouldn't be champion, got ${JSON.stringify(view.champion)}`);
if (view.ranks[ben.user.id]) fail('hidden rank leaked');
await call('/me/visibility', { hidden: false }, ben.token);
console.log('champion ok');

// ---- chat: members only, own messages (or host) deletable, 30 a day
const outsider = await signup('dan');
if ((await call(`/groups/${grp.code}/chat`, undefined, outsider.token)).status !== 403) fail('non-member read chat');
const m1 = (await call(`/groups/${grp.code}/chat`, { text: '  G’day <b>crew</b>  ' }, ben.token)).data.messages.at(-1);
if (m1.text !== 'G’day <b>crew</b>' || m1.name !== 'ben') fail('message stored wrong');
if ((await call(`/groups/${grp.code}/chat/delete`, { id: m1.id }, cat.token)).status !== 403) fail('cat deleted ben’s message');
const afterHost = (await call(`/groups/${grp.code}/chat/delete`, { id: m1.id }, amy.token)).data.messages;
if (afterHost.length !== 0) fail('host could not delete');
for (let i = 0; i < 30; i++) await call(`/groups/${grp.code}/chat`, { text: `msg ${i}` }, cat.token);
if ((await call(`/groups/${grp.code}/chat`, { text: 'one more' }, cat.token)).status !== 429) fail('chat limit');
console.log('chat ok');

// ---- races: friends only, both ready starts a countdown, server times it, mistakes add 10s
await call('/friends/request', { username: 'ben' }, amy.token);
await call('/friends/request', { username: 'amy' }, ben.token);
if ((await call('/races', { to: cat.user.id, game: 'wordle', mode: 'general', puzzleId: 'x-general-wordle-123456' }, amy.token)).status !== 403) fail('raced a non-friend');
const race = (await call('/races', { to: ben.user.id, game: 'wordle', mode: 'general', puzzleId: 'x-general-wordle-123456' }, amy.token)).data;
if ((await call(`/races/${race.id}`, undefined, cat.token)).status !== 404) fail('outsider saw race');
await call(`/races/${race.id}/ready`, {}, amy.token);
let r = (await call(`/races/${race.id}/finish`, { won: true, mistakes: 0 }, amy.token)).data;
if (r.results[amy.user.id]) fail('finished before the race started');
r = (await call(`/races/${race.id}/ready`, {}, ben.token)).data;
if (r.status !== 'live' || !(r.startAt > Date.now())) fail('both ready should start a countdown');
// jump to after the start
const raw = JSON.parse(store.get(`race:${race.id}`)!.value);
raw.startAt = Date.now() - 30_000;
store.set(`race:${race.id}`, { value: JSON.stringify(raw) });
await call(`/races/${race.id}/finish`, { won: true, mistakes: 2 }, amy.token);
r = (await call(`/races/${race.id}/finish`, { won: true, mistakes: 0 }, ben.token)).data;
const a = r.results[amy.user.id], b = r.results[ben.user.id];
if (r.status !== 'done' || a.total - a.ms !== 20_000 || b.total !== b.ms || a.ms < 29_000) fail(`race timing ${JSON.stringify(r.results)}`);
const me = (await call('/me', undefined, ben.token)).data;
if (me.races?.[0]?.id !== race.id || !me.races[0].fromName) fail('races missing from /me');
const friends = me.friends.find((f: any) => f.id === amy.user.id);
if (!('rank' in friends)) fail('friend summary has no rank');
console.log('races ok');

// ---- three dailies a game per day: one per level ----
{
  const dan = await signup('lvl_dan');
  if (!dan?.token) fail('signup: ' + JSON.stringify(dan));
  const d = Math.floor((Date.now() - Date.UTC(2026, 0, 1)) / 86400000);
  const r = (level: string | undefined, points: number) => ({ game: 'connections', mode: 'medtech', won: true, score: 0, points, day: d, ...(level ? { level } : {}) });
  await call('/me/results', { results: {
    [`d-medtech-connections-${d}-e`]: r('easy', 25),
    [`d-medtech-connections-${d}-m`]: r('medium', 38),
    [`ai-medtech-connections-${d}-0`]: r('hard', 50),
    [`ai-medtech-connections-${d}-7`]: r('easy', 25), // a second Easy daily the same day doesn't count
  } }, dan.token);
  const meRes = await call('/me', undefined, dan.token);
  if (!meRes.data?.results) fail('me: ' + JSON.stringify(meRes).slice(0, 300));
  const me = meRes.data as { results: Record<string, { day?: number; level?: string }> };
  const daily = Object.entries(me.results).filter(([, x]) => x.day === d).map(([id, x]) => `${id}:${x.level}`).sort();
  if (daily.length !== 3 || !daily.includes(`d-medtech-connections-${d}-e:easy`) || !daily.includes(`d-medtech-connections-${d}-m:medium`)) fail('each level should have its own daily: ' + daily.join(', '));
  if (me.results[`ai-medtech-connections-${d}-7`]?.day !== undefined) fail('only one Easy daily per game a day should count');
  // an older app (no level) gets one daily a game, as before
  const eve = await signup('lvl_eve');
  await call('/me/results', { results: { [`ai-general-clues-${d}-0`]: { ...r(undefined, 40), game: 'clues', mode: 'general' }, [`ai-general-clues-${d}-1`]: { ...r(undefined, 40), game: 'clues', mode: 'general' } } }, eve.token);
  const eveMe = (await call('/me', undefined, eve.token)).data as { results: Record<string, { day?: number }> };
  if (Object.values(eveMe.results).filter((x) => x.day === d).length !== 1) fail('without a level, only one daily a game should count');
  console.log('daily levels ok');
}

console.log(failed ? `social tests FAILED (${failed})` : 'social tests passed ✔');
if (failed) process.exitCode = 1;
