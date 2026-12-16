// Nightly AI puzzle maker.
// The Worker's cron trigger (wrangler.jsonc → triggers.crons) calls runNightly() once a day.
// It asks a language model for a few new puzzles per game and mode, checks every one with the
// same rules the hand-written puzzles follow, and keeps the good ones in KV under `ai:pool`.
// Players get them through GET /api/ai-puzzles, and "Play more" serves them once the archive is done.
//
// The model runs on Cloudflare Workers AI (the `AI` binding), which needs no API key and has a free
// daily allowance. Set the AI_MODEL variable to try a different Workers AI model.

import type { KVLike } from './api.ts';
import type { ClaimPuzzle, CluePuzzle, ConnectionsPuzzle, InventorsPuzzle, Mode } from '../src/data/types.ts';
import { medtechPuzzles } from '../src/data/medtechPuzzles.ts';
import { generalPuzzles } from '../src/data/generalPuzzles.ts';

export const AI_GAMES = ['connections', 'inventors', 'clues', 'claims'] as const;
export type AiGame = (typeof AI_GAMES)[number];
export type AiPuzzleData = ConnectionsPuzzle | InventorsPuzzle | CluePuzzle | ClaimPuzzle;

export interface AiItem {
  mode: Mode;
  game: AiGame;
  /** ai-<mode>-<game>-<day>-<n> */
  id: string;
  puzzle: AiPuzzleData;
}

export interface AiPool {
  updated: number;
  items: AiItem[];
}

/** Sends one prompt to a model and returns its text reply. */
export type Llm = (system: string, user: string) => Promise<string>;

export const POOL_KEY = 'ai:pool';
/** Newest puzzles kept per game and mode (older ones drop off). */
const KEEP = 60;
const MODES: Mode[] = ['medtech', 'general'];
const BUNDLED = { medtech: medtechPuzzles, general: generalPuzzles };

const THEME: Record<Mode, string> = {
  medtech:
    'Theme: Australian patents and IP Australia (the Patents Act 1990, patent attorneys, examination, trade marks) and medical technology (devices, the TGA and ARTG, Australian medtech companies and inventions).',
  general: 'Theme: general knowledge for a broad audience: everyday life, household objects, food, sport, nature, history, science and famous inventions.',
};

const SYSTEM =
  'You write puzzles for a daily puzzle website for Australians. Use Australian English spelling (colour, organise, aluminium). ' +
  'Only state facts you are sure are true. Reply with JSON only: no markdown fences, no commentary.';

function prompt(game: AiGame, mode: Mode, count: number, avoid: string[]): string {
  const avoidLine = avoid.length ? `\nDo not reuse any of these: ${avoid.slice(-80).join('; ')}.` : '';
  const base = `${THEME[mode]}\nWrite ${count} new puzzles.${avoidLine}\n`;
  switch (game) {
    case 'connections':
      return (
        base +
        'Game: sixteen words that split into four hidden groups of four.\n' +
        'Each puzzle has exactly four groups. Levels 0 (easiest), 1, 2, 3 (trickiest, wordplay such as "___ BALL" or hidden words is welcome). ' +
        'Words are UPPERCASE, 1 to 14 characters, and all sixteen are different. Make a few words look like they could fit another group.\n' +
        'JSON: {"puzzles":[{"groups":[{"level":0,"category":"…","words":["…","…","…","…"]},{"level":1,…},{"level":2,…},{"level":3,…}]}]}'
      );
    case 'inventors':
      return (
        base +
        'Game: match five inventions to the people who created them.\n' +
        'Each puzzle has a short title and exactly five pairs with five different inventors. ' +
        '"detail" adds context about the invention but must not name or hint at the inventor. "place" is the city and country where it happened. "fact" is one interesting true sentence.\n' +
        'JSON: {"puzzles":[{"title":"…","pairs":[{"invention":"…","detail":"…","inventor":"…","place":"…","fact":"…"}]}]}'
      );
    case 'clues':
      return (
        base +
        'Game: guess an invention from five clues that get easier.\n' +
        'Each puzzle has an "answer" (the invention, 1 to 5 words, in sentence case, like "Black box flight recorder"), exactly five clues from hardest to easiest, and a one-sentence "fact". ' +
        'Clues 1 to 4 must not contain any word of the answer. Clue 5 is close to a giveaway.\n' +
        'JSON: {"puzzles":[{"answer":"…","clues":["…","…","…","…","…"],"fact":"…"}]}'
      );
    case 'claims':
      return (
        base +
        'Game: put the pieces of a simple, plain-English patent claim back in order.\n' +
        'Each puzzle has a "title" (the thing claimed, like "Folding umbrella"), "parts" and a one-sentence "fact" about the invention.\n' +
        'parts[0] is the preamble starting with "A" or "An" (like "A folding umbrella"), parts[1] is exactly "comprising:", then 3 to 5 features. ' +
        'Every feature ends with ";" except the last, which ends with "."; the last may start with "wherein". ' +
        'The first feature introduces a part with "a"/"an". EVERY later feature must mention, with "the", a part that the feature just before it introduced with "a"/"an", ' +
        'for example "a canopy;" then "a frame that supports the canopy;" then "a handle attached to the frame." — so there is only one correct order.\n' +
        'JSON: {"puzzles":[{"title":"…","parts":["A …","comprising:","a …;","… the …;","… the ….",],"fact":"…"}]}'
      );
  }
}

// ---------- checks (mirror scripts/verify.ts) ----------

const isStr = (x: unknown, max = 400): x is string => typeof x === 'string' && x.trim().length > 0 && x.length <= max;
const tidy = (s: string) => s.replace(/\s+/g, ' ').trim();

function checkConnections(p: any): Omit<ConnectionsPuzzle, 'id'> | null {
  if (!Array.isArray(p?.groups) || p.groups.length !== 4) return null;
  const groups = p.groups
    .map((g: any) => ({
      level: g?.level,
      category: isStr(g?.category, 60) ? tidy(g.category) : '',
      words: Array.isArray(g?.words) ? g.words.map((w: unknown) => (typeof w === 'string' ? tidy(w).toUpperCase() : '')) : [],
    }))
    .sort((a: any, b: any) => a.level - b.level);
  if (groups.map((g: any) => g.level).join() !== '0,1,2,3') return null;
  const words = groups.flatMap((g: any) => g.words);
  if (groups.some((g: any) => !g.category || g.words.length !== 4)) return null;
  if (words.length !== 16 || new Set(words).size !== 16) return null;
  if (words.some((w: string) => !/^[A-Z0-9][A-Z0-9 '&.-]{0,13}$/.test(w))) return null;
  return { groups };
}

function checkInventors(p: any): Omit<InventorsPuzzle, 'id'> | null {
  if (!isStr(p?.title, 60) || !Array.isArray(p?.pairs) || p.pairs.length !== 5) return null;
  const pairs = p.pairs.map((x: any) => ({
    invention: isStr(x?.invention, 60) ? tidy(x.invention) : '',
    detail: isStr(x?.detail, 160) ? tidy(x.detail) : '',
    inventor: isStr(x?.inventor, 60) ? tidy(x.inventor) : '',
    place: isStr(x?.place, 60) ? tidy(x.place) : '',
    fact: isStr(x?.fact, 260) ? tidy(x.fact) : '',
  }));
  if (pairs.some((x: any) => !x.invention || !x.detail || !x.inventor || !x.place || !x.fact)) return null;
  if (new Set(pairs.map((x: any) => x.inventor.toLowerCase())).size !== 5) return null;
  if (new Set(pairs.map((x: any) => x.invention.toLowerCase())).size !== 5) return null;
  for (const x of pairs) {
    const names = x.inventor.split(/[ &,]+/).filter((w: string) => w.length > 3);
    if (names.some((n: string) => x.detail.toLowerCase().includes(n.toLowerCase()) || x.invention.toLowerCase().includes(n.toLowerCase()))) return null;
  }
  return { title: tidy(p.title), pairs };
}

function checkClue(p: any): Omit<CluePuzzle, 'id'> | null {
  if (!isStr(p?.answer, 50) || !Array.isArray(p?.clues) || p.clues.length !== 5 || !isStr(p?.fact, 260)) return null;
  const clues = p.clues.map((c: unknown) => (isStr(c, 200) ? tidy(c) : ''));
  if (clues.some((c: string) => !c)) return null;
  const answer = tidy(p.answer);
  const key = (w: string) => w.toLowerCase().replace(/[^a-z0-9]/g, '');
  const answerWords = answer.split(/\s+/).map(key).filter((w) => w.length > 2 && !['the', 'and', 'for', 'with'].includes(w));
  for (const c of clues.slice(0, 4)) {
    const words = c.split(/\s+/).map(key);
    if (answerWords.some((a) => words.some((w: string) => w === a || w.startsWith(a)))) return null;
  }
  return { answer: answer[0].toUpperCase() + answer.slice(1), clues: clues as CluePuzzle['clues'], fact: tidy(p.fact) };
}

const stemOf = (w: string) => w.toLowerCase().replace(/[^a-z-]/g, '').replace(/s$/, '');
const introduced = (part: string) => [...part.matchAll(/\b(?:a|an)\s+((?:[\w-]+\s*){1,3})/gi)].flatMap((m) => m[1].split(/\s+/).map(stemOf)).filter(Boolean);
const referred = (part: string) => [...part.matchAll(/\bthe\s+([\w-]+)/gi)].map((m) => stemOf(m[1]));

export function checkClaim(p: any): Omit<ClaimPuzzle, 'id'> | null {
  if (!isStr(p?.title, 50) || !isStr(p?.fact, 260) || !Array.isArray(p?.parts)) return null;
  const parts: string[] = p.parts.map((x: unknown) => (isStr(x, 160) ? tidy(x) : ''));
  if (parts.length < 5 || parts.length > 7 || parts.some((x) => !x)) return null;
  if (!/^(A|An) /.test(parts[0]) || parts[1] !== 'comprising:') return null;
  if (!parts.at(-1)!.endsWith('.') || parts.slice(2, -1).some((x) => !x.endsWith(';'))) return null;
  if (new Set(parts).size !== parts.length) return null;
  for (let i = 3; i < parts.length; i++) {
    const prev = new Set(introduced(parts[i - 1]));
    if (!referred(parts[i]).some((w) => prev.has(w))) return null;
  }
  return { title: tidy(p.title), parts, fact: tidy(p.fact) };
}

const CHECK: Record<AiGame, (p: any) => Omit<AiPuzzleData, 'id'> | null> = {
  connections: checkConnections,
  inventors: checkInventors,
  clues: checkClue,
  claims: checkClaim,
};

/** Something that identifies a puzzle, for spotting repeats. */
export function keyOf(game: AiGame, p: any): string {
  if (game === 'connections') return p.groups.map((g: any) => g.category).join(' / ');
  if (game === 'clues') return p.answer;
  return p.title;
}

function existingKeys(mode: Mode, game: AiGame, pool: AiPool): string[] {
  const bundled = BUNDLED[mode][game] as any[];
  return [...bundled.map((p) => keyOf(game, p)), ...pool.items.filter((i) => i.mode === mode && i.game === game).map((i) => keyOf(game, i.puzzle))];
}

/** Pulls the first JSON object out of a reply, ignoring fences or chatter around it. */
export function parseReply(text: string): any[] {
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start < 0 || end <= start) return [];
  try {
    const obj = JSON.parse(text.slice(start, end + 1).replace(/,\s*([\]}])/g, '$1'));
    return Array.isArray(obj?.puzzles) ? obj.puzzles : [];
  } catch {
    return [];
  }
}

export interface RunReport {
  added: number;
  rejected: number;
  failed: string[];
}

/** One night's run: a few new puzzles for every game in both modes, saved to KV in a single write. */
export async function runNightly(kv: KVLike, llm: Llm, opts: { perGame?: number; now?: number } = {}): Promise<RunReport> {
  const perGame = opts.perGame ?? 3;
  const now = opts.now ?? Date.now();
  const day = Math.floor(now / 86400000);
  const pool: AiPool = JSON.parse((await kv.get(POOL_KEY)) ?? '{"updated":0,"items":[]}');
  const report: RunReport = { added: 0, rejected: 0, failed: [] };
  const jobs = MODES.flatMap((mode) => AI_GAMES.map((game) => ({ mode, game })));
  // ask for every game at once; each job only touches its own game and mode
  await Promise.all(
    jobs.map(async ({ mode, game }) => {
      try {
        const seen = new Set(existingKeys(mode, game, pool).map((k) => k.toLowerCase()));
        const reply = await llm(SYSTEM, prompt(game, mode, perGame, [...seen]));
        const prefix = `ai-${mode}-${game}-${day}-`;
        let n = pool.items.filter((i) => i.id.startsWith(prefix)).length;
        for (const raw of parseReply(reply)) {
          const ok = CHECK[game](raw);
          const key = ok && keyOf(game, ok).toLowerCase();
          if (!ok || !key || seen.has(key)) {
            report.rejected++;
            continue;
          }
          seen.add(key);
          const id = `${prefix}${n++}`;
          pool.items.push({ mode, game, id, puzzle: { ...ok, id } as AiPuzzleData });
          report.added++;
        }
      } catch (e) {
        report.failed.push(`${mode}/${game}: ${e instanceof Error ? e.message : String(e)}`);
      }
    }),
  );
  // keep only the newest KEEP per game and mode
  const kept: AiItem[] = [];
  for (const mode of MODES)
    for (const game of AI_GAMES) kept.push(...pool.items.filter((i) => i.mode === mode && i.game === game).slice(-KEEP));
  if (report.added) await kv.put(POOL_KEY, JSON.stringify({ updated: now, items: kept } satisfies AiPool));
  return report;
}

/** The smallest slice of the Workers AI binding this file uses. */
export interface WorkersAi {
  run(model: string, inputs: Record<string, unknown>): Promise<unknown>;
}

export const DEFAULT_MODEL = '@cf/deepseek-ai/deepseek-v4-flash-0731';

/** An Llm backed by Cloudflare Workers AI (free daily allowance, no API key). */
export function workersAiLlm(ai: WorkersAi, model = DEFAULT_MODEL): Llm {
  return async (system, user) => {
    const out: any = await ai.run(model, {
      messages: [
        { role: 'system', content: system },
        { role: 'user', content: user },
      ],
      max_tokens: 6000,
      temperature: 0.9,
      reasoning_effort: 'low',
    });
    const text = out?.choices?.[0]?.message?.content ?? out?.response ?? '';
    return typeof text === 'string' ? text : JSON.stringify(text);
  };
}

export const DEFAULT_GEMINI_MODEL = 'gemini-flash-latest';

/** An Llm backed by Google's Gemini API (key from Google AI Studio, sent only to Google). */
export function geminiLlm(apiKey: string, model = DEFAULT_GEMINI_MODEL, fetcher: typeof fetch = fetch): Llm {
  return async (system, user) => {
    const res = await fetcher(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-goog-api-key': apiKey },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: system }] },
        contents: [{ role: 'user', parts: [{ text: user }] }],
        generationConfig: { temperature: 0.9, maxOutputTokens: 8192, responseMimeType: 'application/json' },
      }),
    });
    const data: any = await res.json().catch(() => null);
    if (!res.ok) throw new Error(`Gemini ${res.status}: ${String(data?.error?.message ?? 'request failed').slice(0, 200)}`);
    const parts: any[] = data?.candidates?.[0]?.content?.parts ?? [];
    const text = parts.map((p) => (typeof p?.text === 'string' && !p.thought ? p.text : '')).join('');
    if (!text) throw new Error(`Gemini returned no text (${data?.candidates?.[0]?.finishReason ?? data?.promptFeedback?.blockReason ?? 'unknown reason'})`);
    return text;
  };
}

/** Tries `primary`; if it throws, uses `backup` and reports why through `onFallback`. */
export function withFallback(primary: Llm, backup: Llm | undefined, onFallback: (reason: string) => void): Llm {
  return async (system, user) => {
    try {
      return await primary(system, user);
    } catch (e) {
      if (!backup) throw e;
      onFallback(e instanceof Error ? e.message : String(e));
      return backup(system, user);
    }
  };
}
