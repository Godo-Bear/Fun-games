// Offline test for server/aiGen.ts: a fake model returns good and broken puzzles,
// and only the good ones should be kept. Run with: node scripts/aiGenTest.ts
import { runNightly, parseReply, geminiLlm, withFallback, POOL_KEY, type AiPool, type Llm } from '../server/aiGen.ts';
import type { KVLike } from '../server/api.ts';

const store = new Map<string, string>();
const kv: KVLike = {
  get: async (k) => store.get(k) ?? null,
  put: async (k, v) => void store.set(k, v),
  delete: async (k) => void store.delete(k),
  list: async () => ({ keys: [], list_complete: true }),
};

const good = {
  connections: {
    groups: [
      { level: 2, category: 'Things with keys', words: ['PIANO', 'MAP', 'KEYBOARD', 'LOCK'] },
      { level: 0, category: 'Fruit', words: ['APPLE', 'PEAR', 'PLUM', 'FIG'] },
      { level: 1, category: 'Beach gear', words: ['TOWEL', 'THONGS', 'BOOGIE BOARD', 'ESKY'] },
      { level: 3, category: '___ BALL', words: ['FOOT', 'NET', 'BASKET', 'EYE'] },
    ],
  },
  inventors: {
    title: 'Kitchen classics',
    pairs: [
      { invention: 'Microwave oven', detail: 'Found by accident near radar equipment', inventor: 'Percy Spencer', place: 'Waltham, USA', fact: 'A melted chocolate bar gave it away.' },
      { invention: 'Dishwasher', detail: 'Hand-cranked and made of wood', inventor: 'Josephine Cochrane', place: 'Shelbyville, USA', fact: 'She wanted her china washed without chips.' },
      { invention: 'Pop-up toaster', detail: 'Built for a factory canteen', inventor: 'Charles Strite', place: 'Minneapolis, USA', fact: 'He was fed up with burnt toast.' },
      { invention: 'Refrigerator', detail: 'An early vapour-compression machine', inventor: 'James Harrison', place: 'Geelong, Australia', fact: 'It was first used to chill beer.' },
      { invention: 'Food processor', detail: 'A French restaurant supplier made it', inventor: 'Pierre Verdun', place: 'Paris, France', fact: 'The home version came out in 1971.' },
    ],
  },
  clues: {
    answer: 'Wave-piercing catamaran',
    clues: ['Its hulls slice through swell instead of riding over it.', 'Built in Hobart from aluminium.', 'Navies have used it as a fast transport.', 'It carries cars across Bass Strait.', 'A twin-hulled ferry that cuts through waves.'],
    fact: 'Incat in Hobart has built these fast ferries since the 1980s.',
  },
  claims: {
    title: 'Folding umbrella',
    parts: ['A folding umbrella', 'comprising:', 'a canopy;', 'a frame that supports the canopy and has a hinge;', 'a handle attached to the hinge.'],
    fact: 'Folding umbrellas date back to ancient China.',
  },
};
const bad = {
  connections: { groups: [{ level: 0, category: 'Too few', words: ['A', 'B', 'C', 'D'] }] },
  inventors: { ...good.inventors, title: 'Leaky', pairs: good.inventors.pairs.map((p, i) => (i === 0 ? { ...p, detail: 'Spencer found it near radar' } : p)) },
  clues: { ...good.clues, answer: 'Bionic ear', clues: ['An ear device', 'b', 'c', 'd', 'e'] },
  claims: { ...good.claims, title: 'Broken chain', parts: ['A thing', 'comprising:', 'a base;', 'a lid;', 'a hinge.'] },
};

let calls = 0;
const fake: Llm = async (system, user) => {
  calls++;
  if (!/JSON only/.test(system)) throw new Error('system prompt missing');
  const game = /sixteen words/.test(user) ? 'connections' : /five inventions/.test(user) ? 'inventors' : /five clues/.test(user) ? 'clues' : 'claims';
  if (calls === 8) throw new Error('model offline');
  // wrapped in a fence with a trailing comma, the way models sometimes reply
  return '```json\n' + JSON.stringify({ puzzles: [good[game], bad[game], good[game]] }).replace(/]}$/, ',]}') + '\n```';
};

const fail = (m: string) => {
  console.error('FAIL:', m);
  process.exitCode = 1;
};

const r1 = await runNightly(kv, fake, { now: Date.UTC(2026, 11, 16) });
console.log('night 1:', r1);
const pool: AiPool = JSON.parse(store.get(POOL_KEY)!);
if (r1.added !== 7) fail(`expected 7 added (one per game/mode, last job fails), got ${r1.added}`);
if (r1.failed.length !== 1) fail('expected one failed job');
if (pool.items.some((i) => i.puzzle.id !== i.id || !/^ai-(medtech|general)-(connections|inventors|clues|claims)-\d+-\d+$/.test(i.id))) fail('bad ids');
const conn = pool.items.find((i) => i.game === 'connections')!.puzzle as any;
if (conn.groups.map((g: any) => g.level).join() !== '0,1,2,3') fail('groups not sorted by level');

// a second run the same night must not add repeats
const r2 = await runNightly(kv, fake, { now: Date.UTC(2026, 11, 16, 5) });
console.log('night 1, again:', r2);
if (r2.added !== 1) fail(`repeats should be rejected; only the job that failed before can add one, got ${r2.added}`);
const ids = JSON.parse(store.get(POOL_KEY)!).items.map((i: any) => i.id);
if (new Set(ids).size !== ids.length) fail('duplicate ids');

if (parseReply('no json here').length !== 0) fail('parseReply should give [] for junk');
console.log(process.exitCode ? 'AI generator test FAILED' : 'AI generator test passed ✔', '|', ids.length, 'puzzles in pool');

// Gemini client: request shape, reading the reply, errors and the Cloudflare backup
let sent: any = null;
const googleOk = (async (url: string, init: any) => {
  sent = { url, headers: init.headers, body: JSON.parse(init.body) };
  return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: 'thinking…', thought: true }, { text: '{"puzzles":[]}' }] } }] }), { status: 200 });
}) as typeof fetch;
const reply = await geminiLlm('test-key', 'gemini-flash-latest', googleOk)('SYS', 'USER');
if (reply !== '{"puzzles":[]}') fail(`gemini reply parsed wrong: ${reply}`);
if (!sent.url.endsWith('/v1beta/models/gemini-flash-latest:generateContent') || sent.headers['x-goog-api-key'] !== 'test-key') fail('gemini request url/header wrong');
if (sent.url.includes('test-key')) fail('key must not be in the URL');
if (sent.body.systemInstruction.parts[0].text !== 'SYS' || sent.body.contents[0].parts[0].text !== 'USER') fail('gemini body wrong');
const googleDown = (async () => new Response(JSON.stringify({ error: { message: 'Quota exceeded' } }), { status: 429 })) as typeof fetch;
const why: string[] = [];
const viaBackup = await withFallback(geminiLlm('k', undefined, googleDown), async () => 'from cloudflare', (w) => why.push(w))('s', 'u');
if (viaBackup !== 'from cloudflare' || !/Gemini 429: Quota exceeded/.test(why[0] ?? '')) fail(`fallback wrong: ${viaBackup} ${why}`);
console.log('gemini client + fallback ok:', why[0]);

// optional: save the pool for a browser test (node scripts/aiGenTest.ts out.json)
if (process.argv[2]) (await import('node:fs')).writeFileSync(process.argv[2], store.get(POOL_KEY)!);
