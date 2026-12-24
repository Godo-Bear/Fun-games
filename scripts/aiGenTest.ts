// Offline test for server/aiGen.ts: a fake model returns good and broken puzzles,
// and only the good ones should be kept. Run with: node scripts/aiGenTest.ts
import { runNightly, parseReply, targetDay, geminiLlm, withFallback, workersAiLlm, POOL_KEY, type AiPool, type Llm } from '../server/aiGen.ts';
import type { KVLike } from '../server/api.ts';

const store = new Map<string, string>();
const kv: KVLike = {
  get: async (k) => store.get(k) ?? null,
  put: async (k, v) => void store.set(k, v),
  delete: async (k) => void store.delete(k),
  list: async () => ({ keys: [], list_complete: true }),
};

const good: Record<string, any> = {
  wordle: { answer: 'tonic', blurb: 'Gin and tonic began as a malaria remedy.' },
  strands: {
    clue: 'Drawer full of helpers',
    spangram: 'UTENSILS',
    words: ['SPATULA', 'WHISK', 'LADLE', 'TONGS', 'GRATER', 'PEELER', 'SIEVE', 'STRAINER', 'MASHER', 'SKEWER', 'TIMER', 'FUNNEL'],
  },
  mini: {
    title: 'Check-up',
    words: ['HEART', 'BLOOD', 'PULSE', 'NURSE', 'SCALE', 'CHEST', 'SPINE', 'FEVER', 'COUGH', 'LIVER', 'ORGAN', 'TOOTH'].map((w) => ({ answer: w, clue: `Clue number ${w.length}` })),
  },
  connections: {
    groups: [
      { level: 2, category: 'Things with keys', words: ['PIANO', 'MAP', 'KEYBOARD', 'LOCK'] },
      { level: 0, category: 'Fruit', words: ['APPLE', 'PEAR', 'PLUM', 'FIG'] },
      { level: 1, category: 'Beach gear', words: ['TOWEL', 'THONGS', 'INFLATABLE LILO', 'ESKY'] },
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
const bad: Record<string, any> = {
  wordle: { answer: 'XQZZY', blurb: 'not a word' },
  strands: { clue: 'Too few', spangram: 'TOOLS', words: ['HAMMER', 'SAW'] },
  mini: { title: 'Thin', words: [{ answer: 'HEART', clue: 'Pump' }] },
  connections: { groups: [{ level: 0, category: 'Too few', words: ['A', 'B', 'C', 'D'] }] },
  inventors: { ...good.inventors, title: 'Leaky', pairs: good.inventors.pairs.map((p: any, i: number) => (i === 0 ? { ...p, detail: 'Spencer found it near radar' } : p)) },
  clues: { ...good.clues, answer: 'Bionic ear', clues: ['An ear device', 'b', 'c', 'd', 'e'] },
  claims: { ...good.claims, title: 'Broken chain', parts: ['A thing', 'comprising:', 'a base;', 'a lid;', 'a hinge.'] },
};

let calls = 0;
const fake: Llm = async (system, user) => {
  calls++;
  if (!/JSON only/.test(system)) throw new Error('system prompt missing');
  const game = /six goes/.test(user) ? 'wordle' : /6-by-8 board/.test(user) ? 'strands' : /mini crossword/.test(user) ? 'mini' : /sixteen words/.test(user) ? 'connections' : /five inventions/.test(user) ? 'inventors' : /five clues/.test(user) ? 'clues' : 'claims';
  if (calls === 14) throw new Error('model offline');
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
if (!/^failed: /.test(pool.lastRun?.jobs['general/claims'] ?? '') || !/^1 added/.test(pool.lastRun?.jobs['medtech/wordle'] ?? '')) fail('run report not saved: ' + JSON.stringify(pool.lastRun));
if (r1.day !== 349) fail(`a run at 11 am Sydney on 16 Dec should make 16 Dec's (day 349) puzzles, got ${r1.day}`);
if (targetDay(Date.UTC(2026, 11, 16, 12, 7)) !== 350) fail('the 11 pm summer run should make tomorrow’s puzzles');
if (targetDay(Date.UTC(2026, 5, 16, 12, 7)) !== 167) fail('the 10 pm winter run should make tomorrow’s puzzles');
// the replies here are unlabelled, so the first puzzle counts as Easy and goes in the Easy daily slot (n = 2)
if (!pool.items.some((i) => i.id === 'ai-medtech-claims-349-2' && i.level === 'easy')) fail('first unlabelled puzzle should be the Easy daily (n = 2)');
if (r1.added !== 13) fail(`expected 13 added (one per game/mode, last job fails), got ${r1.added}`);
if (r1.failed.length !== 1) fail('expected one failed job');
if (pool.items.some((i) => i.puzzle.id !== i.id || !/^ai-(medtech|general)-(wordle|connections|strands|mini|inventors|clues|claims)-\d+-\d+$/.test(i.id))) fail('bad ids');
const conn = pool.items.find((i) => i.game === 'connections')!.puzzle as any;
if (conn.groups.map((g: any) => g.level).join() !== '0,1,2,3') fail('groups not sorted by level');
if (!conn.groups.some((g: any) => g.words.includes('INFLATABLE LILO'))) fail('a 15-character term (like PATENT ATTORNEY) should be allowed');

// a second run the same night must not add repeats
const r2 = await runNightly(kv, fake, { now: Date.UTC(2026, 11, 16, 5) });
console.log('night 1, again:', r2);
if (r2.added !== 1) fail(`repeats should be rejected; only the job that failed before can add one, got ${r2.added}`);
const ids = JSON.parse(store.get(POOL_KEY)!).items.map((i: any) => i.id);
if (new Set(ids).size !== ids.length) fail('duplicate ids');

if (parseReply('no json here').length !== 0) fail('parseReply should give [] for junk');
// replies seen from the live run: a bare list, and groups labelled by colour instead of 0-3
{
  if (parseReply('[\n {"level":"easy","answer":"CHAIR"}\n]').length !== 1) fail('a bare list of puzzles should parse');
  const s3 = new Map<string, string>();
  const kv3: KVLike = { get: async (k) => s3.get(k) ?? null, put: async (k, v) => void s3.set(k, v), delete: async (k) => void s3.delete(k), list: async () => ({ keys: [], list_complete: true }) } as KVLike;
  const colourful: Llm = async (_system, user) => {
    if (!/sixteen words/.test(user)) throw new Error('only connections here');
    const groups = good.connections.groups.slice().sort((x: any, y: any) => x.level - y.level).map((g: any, i: number) => ({ ...g, level: ['yellow', 'green', 'blue', 'purple'][i] }));
    return JSON.stringify([{ level: 'hard', groups }]);
  };
  await runNightly(kv3, colourful, { now: Date.UTC(2026, 11, 16, 5), modes: ['medtech'] });
  const p3 = JSON.parse(s3.get(POOL_KEY)!) as AiPool;
  const c3 = p3.items.find((i) => i.game === 'connections');
  if (!c3 || (c3.puzzle as any).groups.map((g: any) => g.level).join() !== '0,1,2,3') fail('groups labelled by colour should be accepted in order: ' + JSON.stringify(p3.lastRun));
  if (p3.items.some((i) => i.mode === 'general')) fail('a medtech-only run should not touch general');
  // the night's second run (general) adds to the same report
  await runNightly(kv3, async () => { throw new Error('busy'); }, { now: Date.UTC(2026, 11, 16, 5, 30), modes: ['general'] });
  const jobs = (JSON.parse(s3.get(POOL_KEY)!) as AiPool).lastRun?.jobs ?? {};
  if (!jobs['medtech/connections']?.startsWith('1 added') || !jobs['general/wordle']?.startsWith('failed')) fail('both runs should share the report: ' + JSON.stringify(jobs));
  console.log('bare lists, colour levels, per-mode runs ok');
}

// a reply cut off part-way keeps its complete puzzles; unlabelled puzzles take their level from their order
{
  const cut = '{"puzzles": [{"answer": "HOUSE", "blurb": "A {curly} \\"quoted\\" one"}, {"answer": "PLANT"}, {"answer": "KNA';
  const got = parseReply(cut);
  if (got.length !== 2 || got[0].answer !== 'HOUSE' || got[1].answer !== 'PLANT') fail('cut-off reply should keep 2 puzzles: ' + JSON.stringify(got));
  const s4 = new Map<string, string>();
  const kv4: KVLike = { get: async (k) => s4.get(k) ?? null, put: async (k, v) => void s4.set(k, v), delete: async (k) => void s4.delete(k), list: async () => ({ keys: [], list_complete: true }) } as KVLike;
  await runNightly(kv4, async (_s, user) => {
    if (!/six goes/.test(user)) throw new Error('only wordle');
    if (!/in this order: easy, then medium, then hard/.test(user)) throw new Error('order not asked');
    return JSON.stringify({ puzzles: [{ answer: 'HOUSE' }, { answer: 'PLANT' }, { answer: 'KNACK' }] });
  }, { now: Date.UTC(2026, 11, 16, 5), modes: ['medtech'] });
  const w = (JSON.parse(s4.get(POOL_KEY)!) as AiPool).items;
  const at = (n: number) => w.find((i) => i.id.endsWith(`-${n}`));
  if ((at(0)?.puzzle as any)?.answer !== 'KNACK' || (at(2)?.puzzle as any)?.answer !== 'HOUSE' || at(1)?.level !== 'medium') fail('unlabelled puzzles should be easy, medium, hard by order: ' + w.map((i) => `${i.id}=${(i.puzzle as any).answer}/${i.level}`).join(' '));
  console.log('cut-off replies and unlabelled levels ok');
}

// a game still missing a level gets one retry, asking only for that level and saying what went wrong
{
  const s5 = new Map<string, string>();
  const kv5: KVLike = { get: async (k) => s5.get(k) ?? null, put: async (k, v) => void s5.set(k, v), delete: async (k) => void s5.delete(k), list: async () => ({ keys: [], list_complete: true }) } as KVLike;
  const asks: string[] = [];
  await runNightly(kv5, async (_s, user) => {
    if (!/six goes/.test(user)) throw new Error('only wordle');
    asks.push(user);
    // first try: the medium one repeats an old word; the retry gets it right
    return asks.length === 1
      ? JSON.stringify({ puzzles: [{ answer: 'HOUSE', level: 'easy' }, { answer: 'STENT', level: 'medium' }, { answer: 'KNACK', level: 'hard' }] })
      : JSON.stringify({ puzzles: [{ answer: 'PLANT', level: 'medium' }] });
  }, { now: Date.UTC(2026, 11, 16, 5), modes: ['medtech'] });
  const p5 = JSON.parse(s5.get(POOL_KEY)!) as AiPool;
  if (asks.length !== 2 || !/Write one medium puzzle/.test(asks[1]) || !/these already exist[^\n]*STENT/.test(asks[1])) fail('retry should ask for just the missing level and name the repeat: ' + asks[1]);
  if ((p5.items.find((i) => i.id.endsWith('-1'))?.puzzle as any)?.answer !== 'PLANT') fail('the retry should fill the Medium slot');
  if (!/retry for medium: 1 added/.test(p5.lastRun?.jobs['medtech/wordle'] ?? '')) fail('report should show the retry: ' + p5.lastRun?.jobs['medtech/wordle']);
  console.log('retries ok');
}

// one puzzle per level: each goes in its level's daily slot (hard 0, medium 1, easy 2)
{
  const s2 = new Map<string, string>();
  const kv2: KVLike = { get: async (k) => s2.get(k) ?? null, put: async (k, v) => void s2.set(k, v), delete: async (k) => void s2.delete(k), list: async () => ({ keys: [], list_complete: true }) } as KVLike;
  let askedLevels = false;
  const leveled: Llm = async (_system, user) => {
    if (!/six goes/.test(user)) throw new Error('only wordle here');
    askedLevels ||= /one puzzle for each level/.test(user) && /"level" field/.test(user) && /"easy": a very common everyday word/.test(user);
    return JSON.stringify({ puzzles: [{ answer: 'HOUSE', level: 'easy' }, { answer: 'KNACK', level: 'hard' }, { answer: 'PLANT', level: 'medium' }, { answer: 'BRAIN', level: 'easy' }] });
  };
  await runNightly(kv2, leveled, { now: Date.UTC(2026, 11, 16, 5) });
  const items = (JSON.parse(s2.get(POOL_KEY)!) as AiPool).items.filter((i) => i.game === 'wordle' && i.mode === 'medtech');
  const at = (n: number) => items.find((i) => i.id.endsWith(`-${n}`));
  if (!askedLevels) fail('prompt should ask for one puzzle per level with a level field');
  if ((at(0)?.puzzle as any)?.answer !== 'KNACK' || (at(1)?.puzzle as any)?.answer !== 'PLANT' || (at(2)?.puzzle as any)?.answer !== 'HOUSE' || at(2)?.level !== 'easy')
    fail('levels should fill slots hard 0, medium 1, easy 2: ' + items.map((i) => `${i.id}=${(i.puzzle as any).answer}/${i.level}`).join(' '));
  if ((at(3)?.puzzle as any)?.answer !== 'BRAIN') fail('a spare puzzle should go after the daily slots');
  console.log('levels → slots ok');
}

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
const viaBackup = await withFallback(geminiLlm('k', undefined, googleDown, { delays: [] }), async () => 'from cloudflare', (w) => why.push(w))('s', 'u');
if (viaBackup !== 'from cloudflare' || !/Gemini 429: Quota exceeded/.test(why[0] ?? '')) fail(`fallback wrong: ${viaBackup} ${why}`);
// Gemini busy (503) twice, then OK: retried, no fallback
let gcalls = 0;
const naps: number[] = [];
const googleBusy = (async () => (++gcalls <= 2
  ? new Response(JSON.stringify({ error: { message: 'high demand' } }), { status: 503 })
  : new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: 'ok' }] } }] }), { status: 200 }))) as typeof fetch;
const afterRetry = await geminiLlm('k', undefined, googleBusy, { delays: [1, 2], sleep: async (ms) => void naps.push(ms) })('s', 'u');
if (afterRetry !== 'ok' || gcalls !== 3 || naps.join() !== '1,2') fail(`gemini retry wrong: ${afterRetry} ${gcalls} ${naps}`);
// a 400 (bad request) is not retried
gcalls = 0;
const google400 = (async () => (++gcalls, new Response('{}', { status: 400 }))) as typeof fetch;
await geminiLlm('k', undefined, google400, { delays: [1, 1], sleep: async () => {} })('s', 'u').catch(() => {});
if (gcalls !== 1) fail(`400 should not retry (${gcalls} gcalls)`);

// Workers AI: a retired model is skipped (once per run) and the next model answers
const tried: string[] = [];
const fakeAi = { run: async (model: string) => {
  tried.push(model);
  if (model === 'old') throw new Error('5028: old was deprecated on 2026-11-20.');
  return { response: 'from ' + model };
} };
const cf = workersAiLlm(fakeAi as any, ['old', 'new']);
const w1 = await cf('s', 'u'), w2 = await cf('s', 'u');
if (w1 !== 'from new' || w2 !== 'from new' || tried.join() !== 'old,new,new') fail(`workers ai fallthrough wrong: ${w1} ${tried}`);
console.log('gemini client + retry + fallback ok:', why[0], '| workers ai skips retired models');

// General mode: a puzzle that talks about patents is thrown out; the same puzzle is fine in MedTech
{
  const ipStore = new Map<string, string>();
  const ipKv: KVLike = { ...kv, get: async (k) => ipStore.get(k) ?? null, put: async (k, v) => void ipStore.set(k, v) };
  const ipClue = { answer: 'Rotary hoe', clues: ['Clue one about soil.', 'Clue two about farms.', 'Clue three about blades.', 'Clue four about Cliff Howard.', 'It churns up a garden bed.'], fact: 'Howard patented it in 1920.' };
  const ipLlm: Llm = async (_s, user) => JSON.stringify({ puzzles: /five clues/.test(user) ? [ipClue] : [] });
  await runNightly(ipKv, ipLlm, { now: Date.UTC(2026, 11, 16) });
  const kept = (JSON.parse(ipStore.get(POOL_KEY) ?? '{"items":[]}') as AiPool).items.filter((i) => i.game === 'clues').map((i) => i.mode);
  if (kept.join() !== 'medtech') fail(`general patent filter wrong: kept ${kept}`);
  else console.log('general mode rejects patent talk ✔');
}

// optional: save the pool for a browser test (node scripts/aiGenTest.ts out.json)
if (process.argv[2]) (await import('node:fs')).writeFileSync(process.argv[2], store.get(POOL_KEY)!);
