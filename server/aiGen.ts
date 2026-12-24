// Nightly AI puzzle maker.
// The Worker's cron trigger (wrangler.jsonc → triggers.crons) calls runNightly() once a day.
// It asks a language model for a few new puzzles per game and mode, checks every one with the
// same rules the hand-written puzzles follow, and keeps the good ones in KV under `ai:pool`.
// Players get them through GET /api/ai-puzzles, and "Play more" serves them once the archive is done.
//
// The model runs on Cloudflare Workers AI (the `AI` binding), which needs no API key and has a free
// daily allowance. Set the AI_MODEL variable to try a different Workers AI model.

import type { KVLike } from './api.ts';
import type { ClaimPuzzle, CluePuzzle, ConnectionsPuzzle, InventorsPuzzle, Mode, WordlePuzzle } from '../src/data/types.ts';
import { WORDLE_VALID } from '../src/data/dictionary/wordleValid.ts';
import { GENERAL_ANSWERS, MEDTECH_ANSWERS } from '../src/data/dictionary/unlimitedWords.ts';
import { pickStrandsWords, strandsRng } from '../src/lib/strandsBoard.ts';
import { medtechPuzzles } from '../src/data/medtechPuzzles.ts';
import { generalPuzzles } from '../src/data/generalPuzzles.ts';

export const AI_GAMES = ['wordle', 'connections', 'strands', 'mini', 'inventors', 'clues', 'claims'] as const;
export type AiGame = (typeof AI_GAMES)[number];

/** Sutures/Tangles: a theme with more words than fit; the app picks a mix that fills the board and lays it out. */
export interface AiStrandsTheme {
  id: string;
  clue: string;
  spangram: string;
  words: string[];
}
/** The Mini Spec/Bite-Size: clued themed 5-letter words; the app fills a crossword grid from them. */
export interface AiMiniWords {
  id: string;
  title: string;
  clues: Record<string, string>;
}
export type AiPuzzleData = WordlePuzzle | ConnectionsPuzzle | AiStrandsTheme | AiMiniWords | InventorsPuzzle | CluePuzzle | ClaimPuzzle;

export interface AiItem {
  mode: Mode;
  game: AiGame;
  /** ai-<mode>-<game>-<day>-<n>. <day> is the Sydney date it was made for (days since 1 Jan 2026, like the app's
   *  todayNumber), and n = 0 is that day's daily puzzle: nobody can have seen it before. */
  id: string;
  puzzle: AiPuzzleData;
  /** the level the AI wrote it for. That day's Hard daily is n = 0, Medium n = 1, Easy n = 2. */
  level?: AiLevel;
}

export type AiLevel = 'easy' | 'medium' | 'hard';
const LEVELS: AiLevel[] = ['easy', 'medium', 'hard'];
/** Which puzzle number (n in the id) holds each level's daily */
const LEVEL_SLOT: Record<AiLevel, number> = { hard: 0, medium: 1, easy: 2 };

/** What makes a puzzle Easy, Medium or Hard in each game (the site has a daily at each level). */
const LEVEL_GUIDE: Record<AiGame, Record<AiLevel, string>> = {
  wordle: {
    easy: 'a very common everyday word most children know, with common letters and no repeated letter',
    medium: 'a familiar word',
    hard: 'a fair but less common word, or one with a repeated or uncommon letter (like J, K, V, X, Z)',
  },
  connections: {
    easy: 'four plain, obvious categories with no red herrings; even level 3 is a simple category, not wordplay',
    medium: 'one or two words that could fit another group; level 3 may use simple wordplay',
    hard: 'several red herrings and a clever wordplay group at level 3',
  },
  strands: {
    easy: 'an obvious theme with a plain clue and short, common words (4 to 6 letters)',
    medium: 'a fairly clear theme with a playful clue',
    hard: 'a cleverer clue that needs some thought, with longer words (6 to 8 letters)',
  },
  mini: {
    easy: 'plain, dictionary-style clues and very common words',
    medium: 'mostly straightforward clues with a few playful ones',
    hard: 'tricky, punny or misleading clues (still fair)',
  },
  inventors: {
    easy: 'very famous inventions and inventors that most people have heard of',
    medium: 'a mix of famous and less famous ones',
    hard: 'real but lesser-known inventions and inventors',
  },
  clues: {
    easy: 'a very well-known invention; even clue 1 gives a fair hint',
    medium: 'a fairly well-known invention',
    hard: 'a less obvious invention, with a cryptic first clue',
  },
  claims: {
    easy: 'exactly 3 features: a simple, everyday object',
    medium: 'exactly 4 features',
    hard: 'exactly 5 features',
  },
};

function levelLines(game: AiGame, count: number, levels: AiLevel[] = LEVELS): string {
  const lines = levels.map((l) => `- "${l}": ${LEVEL_GUIDE[game][l]}`).join('\n');
  const order = levels.join(', then ');
  return (
    (levels.length === 1 ? `Write one ${levels[0]} puzzle. ` : `Write one puzzle for each level, in this order: ${order}${count > 3 && levels.length === 3 ? `, then ${count - 3} more at any level` : ''}. `) +
    `Give every puzzle a "level" field (${levels.map((l) => `"${l}"`).join(', ')}). The level${levels.length === 1 ? '' : 's'}:\n` +
    lines +
    '\nEven in a specialist theme, easy puzzles use well-known terms.\n'
  );
}

export interface AiPool {
  updated: number;
  items: AiItem[];
  /** What the last nightly run did for each mode/game, so a gap (no puzzles for a game) can be explained */
  lastRun?: { at: number; day: number; jobs: Record<string, string> };
}

/** Sends one prompt to a model and returns its text reply. */
export type Llm = (system: string, user: string) => Promise<string>;

export const POOL_KEY = 'ai:pool';
/** Newest puzzles kept per game and mode (older ones drop off). */
const KEEP = 30;
/** Second tries per run for games still missing a level (each is one more request to the AI) */
const RETRIES = 4;
export const MODES: Mode[] = ['medtech', 'general'];
const BUNDLED = { medtech: medtechPuzzles, general: generalPuzzles };

const THEME: Record<Mode, string> = {
  medtech:
    'Theme: Australian patents and IP Australia (the Patents Act 1990, patent attorneys, examination, trade marks) and medical technology (devices, the TGA and ARTG, Australian medtech companies and inventions).',
  general:
    'Theme: general knowledge for a broad audience: everyday life, household objects, food, sport, nature, history, science and famous inventions. ' +
    'This is the general mode: do NOT mention patents, trade marks, intellectual property, IP Australia or legal terms anywhere (answers, clues, details or facts).',
};

const SYSTEM =
  'You write puzzles for a daily puzzle website for Australians. Use Australian English spelling (colour, organise, aluminium). ' +
  'Only state facts you are sure are true. Reply with JSON only: no markdown fences, no commentary.';

function prompt(game: AiGame, mode: Mode, count: number, avoid: string[], levels: AiLevel[] = LEVELS, retryNote = ''): string {
  const avoidLine = avoid.length ? `\nDo not reuse any of these: ${avoid.slice(-80).join('; ')}.` : '';
  const total = levels.length === 3 ? Math.max(3, count) : levels.length;
  const base = `${THEME[mode]}\nWrite ${total} new puzzle${total === 1 ? '' : 's'}.${avoidLine}\n${retryNote}${levelLines(game, count, levels)}`;
  switch (game) {
    case 'wordle':
      return (
        base +
        'Game: guess a five-letter word in six goes.\n' +
        'Each puzzle is one common, well-known English five-letter word (no plurals ending in S, no names) that fits the theme, and a one-sentence "blurb" linking it to the theme.\n' +
        'JSON: {"puzzles":[{"answer":"STENT","blurb":"…"}]}'
      );
    case 'strands':
      return (
        base +
        'Game: find themed words hidden in a 6-by-8 board of letters.\n' +
        'Each puzzle has a short, witty "clue" for the theme, a "spangram" (one word or phrase with no spaces, 6 to 10 letters, that names the theme) and 12 to 16 theme "words". ' +
        'Words are UPPERCASE letters A to Z only, 4 to 8 letters each, all different, and none contains the spangram.\n' +
        'JSON: {"puzzles":[{"clue":"…","spangram":"…","words":["…"]}]}'
      );
    case 'mini':
      return (
        base +
        'Game: a 5-by-5 mini crossword. You supply the words and clues; a program builds the grid.\n' +
        'Each puzzle has a short "title" and 14 to 20 different five-letter words that fit the theme, each with a short crossword-style clue that does not contain the word. ' +
        'Words are UPPERCASE, common English words only. Plenty of words with common letters (E, A, R, S, T) makes the grid easier to fill.\n' +
        'JSON: {"puzzles":[{"title":"…","words":[{"answer":"…","clue":"…"}]}]}'
      );
    case 'connections':
      return (
        base +
        'Game: sixteen words that split into four hidden groups of four.\n' +
        'Each puzzle has exactly four groups. Levels 0 (easiest), 1, 2, 3 (trickiest, wordplay such as "___ BALL" or hidden words is welcome). ' +
        'Words are UPPERCASE, 1 to 20 characters (short is better, but a well-known term like "PATENT ATTORNEY" is fine), and all sixteen are different. Make a few words look like they could fit another group.\n' +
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
        (mode === 'general'
          ? 'Game: put the pieces of a plain-English description of an everyday object back in order. (It is written in a claim-like structure, shown to players with everyday wording.)\n'
          : 'Game: put the pieces of a simple, plain-English patent claim back in order.\n') +
        'Each puzzle has a "title" (the thing claimed, like "Folding umbrella"), "parts" and a one-sentence "fact" about the invention' +
        (mode === 'general' ? ' (a fun fact about the object or its history, with nothing about patents or law).\n' : '.\n') +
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
/** Why the last check turned a puzzle down (kept short; saved in the run report) */
let lastWhy = '';
const no = (why: string): null => {
  lastWhy = why;
  return null;
};

function checkConnections(p: any): Omit<ConnectionsPuzzle, 'id'> | null {
  if (!Array.isArray(p?.groups) || p.groups.length !== 4) return no(`${Array.isArray(p?.groups) ? p.groups.length : 'no'} groups`);
  const groups = p.groups
    .map((g: any) => ({
      level: typeof g?.level === 'number' || /^\d$/.test(String(g?.level)) ? Number(g.level) : NaN,
      category: isStr(g?.category, 80) ? tidy(g.category) : '',
      // straighten curly quotes and dashes, which models like to use
      words: Array.isArray(g?.words) ? g.words.map((w: unknown) => (typeof w === 'string' ? tidy(w).toUpperCase().replace(/[‘’]/g, "'").replace(/[–—]/g, '-') : '')) : [],
    }))
  // models sometimes label groups "yellow", "easy" or leave levels out: then the order they come in is the level
  if (groups.map((g: any) => g.level).sort().join() !== '0,1,2,3') groups.forEach((g: any, i: number) => (g.level = i));
  groups.sort((a: any, b: any) => a.level - b.level);
  const words = groups.flatMap((g: any) => g.words);
  if (groups.some((g: any) => !g.category)) return no('missing or long category');
  if (groups.some((g: any) => g.words.length !== 4)) return no(`group sizes ${groups.map((g: any) => g.words.length).join()}`);
  if (new Set(words).size !== 16) return no('repeated word');
  // up to 21 characters, like the bundled MedTech puzzles (MANNER OF MANUFACTURE); one long term used to sink the whole puzzle
  const bad = words.find((w: string) => !/^[A-Z0-9][A-Z0-9 '&.-]{0,20}$/.test(w));
  if (bad !== undefined) return no(`word "${bad.slice(0, 30)}"`);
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
  if (!isStr(p?.answer, 50) || !Array.isArray(p?.clues) || p.clues.length !== 5 || !isStr(p?.fact, 260)) return no('missing or long answer/clues/fact');
  const clues = p.clues.map((c: unknown) => (isStr(c, 200) ? tidy(c) : ''));
  if (clues.some((c: string) => !c)) return no('empty or long clue');
  const answer = tidy(p.answer);
  const key = (w: string) => w.toLowerCase().replace(/[^a-z0-9]/g, '');
  const answerWords = answer.split(/\s+/).map(key).filter((w) => w.length > 2 && !['the', 'and', 'for', 'with'].includes(w));
  for (const c of clues.slice(0, 4)) {
    const words = c.split(/\s+/).map(key);
    if (answerWords.some((a) => words.some((w: string) => w === a || w.startsWith(a)))) return no('a clue gives away the answer');
  }
  return { answer: answer[0].toUpperCase() + answer.slice(1), clues: clues as CluePuzzle['clues'], fact: tidy(p.fact) };
}

const stemOf = (w: string) => w.toLowerCase().replace(/[^a-z-]/g, '').replace(/s$/, '');
const introduced = (part: string) => [...part.matchAll(/\b(?:a|an)\s+((?:[\w-]+\s*){1,3})/gi)].flatMap((m) => m[1].split(/\s+/).map(stemOf)).filter(Boolean);
const referred = (part: string) => [...part.matchAll(/\bthe\s+([\w-]+)/gi)].map((m) => stemOf(m[1]));

export function checkClaim(p: any): Omit<ClaimPuzzle, 'id'> | null {
  if (!isStr(p?.title, 50) || !isStr(p?.fact, 260) || !Array.isArray(p?.parts)) return no('missing or long title/fact/parts');
  const parts: string[] = p.parts.map((x: unknown) => (isStr(x, 160) ? tidy(x) : ''));
  if (parts.length < 5 || parts.length > 7 || parts.some((x) => !x)) return no(`${parts.length} parts`);
  if (!/^(A|An) /.test(parts[0]) || parts[1] !== 'comprising:') return no('bad start');
  if (!parts.at(-1)!.endsWith('.') || parts.slice(2, -1).some((x) => !x.endsWith(';'))) return no('bad ; or .');
  if (new Set(parts).size !== parts.length) return no('repeated part');
  for (let i = 3; i < parts.length; i++) {
    const prev = new Set(introduced(parts[i - 1]));
    if (!referred(parts[i]).some((w) => prev.has(w))) return no(`part ${i + 1} does not follow on`);
  }
  return { title: tidy(p.title), parts, fact: tidy(p.fact) };
}

let validWords: Set<string> | null = null;
const realWord = (w: string) => {
  validWords ??= new Set([...WORDLE_VALID.split(' '), ...GENERAL_ANSWERS.split(' '), ...MEDTECH_ANSWERS.split(' ')]);
  return validWords.has(w);
};

function checkWordle(p: any): Omit<WordlePuzzle, 'id'> | null {
  const answer = typeof p?.answer === 'string' ? p.answer.trim().toUpperCase() : '';
  if (!/^[A-Z]{5}$/.test(answer) || !realWord(answer)) return null;
  return { answer, ...(isStr(p?.blurb, 260) ? { blurb: tidy(p.blurb) } : {}) };
}

export function checkStrands(p: any): Omit<AiStrandsTheme, 'id'> | null {
  const up = (w: unknown) => (typeof w === 'string' ? w.replace(/\s+/g, '').toUpperCase() : '');
  const spangram = up(p?.spangram);
  if (!isStr(p?.clue, 80) || !/^[A-Z]{6,10}$/.test(spangram) || !Array.isArray(p?.words)) return null;
  const words = [...new Set<string>(p.words.map(up))].filter((w) => /^[A-Z]{4,8}$/.test(w) && !w.includes(spangram) && !spangram.includes(w));
  if (words.length < 8) return null;
  // some mix of the words must fill the 48-cell board exactly
  if (!pickStrandsWords(spangram, words, strandsRng(1)) || !pickStrandsWords(spangram, words, strandsRng(2))) return null;
  return { clue: tidy(p.clue), spangram, words };
}

export function checkMini(p: any): Omit<AiMiniWords, 'id'> | null {
  if (!isStr(p?.title, 40) || !Array.isArray(p?.words)) return null;
  const clues: Record<string, string> = {};
  for (const x of p.words) {
    const w = typeof x?.answer === 'string' ? x.answer.trim().toUpperCase() : '';
    if (/^[A-Z]{5}$/.test(w) && realWord(w) && isStr(x?.clue, 90) && !x.clue.toUpperCase().includes(w)) clues[w] = tidy(x.clue);
  }
  if (Object.keys(clues).length < 10) return null;
  return { title: tidy(p.title), clues };
}

const IP_WORDS = /patent|trade ?mark|intellectual property|IP Australia|infring/i;

const CHECK: Record<AiGame, (p: any) => Omit<AiPuzzleData, 'id'> | null> = {
  wordle: checkWordle,
  strands: checkStrands,
  mini: checkMini,
  connections: checkConnections,
  inventors: checkInventors,
  clues: checkClue,
  claims: checkClaim,
};

/** Something that identifies a puzzle, for spotting repeats. */
export function keyOf(game: AiGame, p: any): string {
  if (game === 'connections') return p.groups.map((g: any) => g.category).join(' / ');
  if (game === 'clues' || game === 'wordle') return p.answer;
  if (game === 'strands') return p.spangram;
  return p.title;
}

function existingKeys(mode: Mode, game: AiGame, pool: AiPool): string[] {
  const bundled = BUNDLED[mode][game] as any[];
  return [...bundled.map((p) => keyOf(game, p)), ...pool.items.filter((i) => i.mode === mode && i.game === game).map((i) => keyOf(game, i.puzzle))];
}

/** Pulls the first JSON object out of a reply, ignoring fences or chatter around it. */
export function parseReply(text: string): any[] {
  // {"puzzles": [...]}, or a bare [...] list of puzzles (models do both)
  const obj = text.indexOf('{');
  const arr = text.indexOf('[');
  const isList = arr >= 0 && (obj < 0 || arr < obj);
  const start = isList ? arr : obj;
  const end = text.lastIndexOf(isList ? ']' : '}');
  if (start < 0 || end <= start) return [];
  try {
    const parsed = JSON.parse(text.slice(start, end + 1).replace(/,\s*([\]}])/g, '$1'));
    if (Array.isArray(parsed)) return parsed.filter((p) => p && typeof p === 'object');
    return Array.isArray(parsed?.puzzles) ? parsed.puzzles : [];
  } catch {
    return salvage(text);
  }
}

/** A reply cut off (or broken) part-way: keep every complete puzzle object before the damage. */
function salvage(text: string): any[] {
  const list = text.search(/"puzzles"\s*:\s*\[/);
  let i = list >= 0 ? text.indexOf('[', list) + 1 : text.indexOf('[') + 1;
  if (i <= 0) return [];
  const out: any[] = [];
  while (i < text.length) {
    const open = text.indexOf('{', i);
    if (open < 0) break;
    // walk to the matching close brace, skipping strings
    let depth = 0;
    let inStr = false;
    let j = open;
    for (; j < text.length; j++) {
      const c = text[j];
      if (inStr) {
        if (c === '\\') j++;
        else if (c === '"') inStr = false;
      } else if (c === '"') inStr = true;
      else if (c === '{') depth++;
      else if (c === '}' && --depth === 0) break;
    }
    if (j >= text.length) break; // the cut-off one
    try {
      out.push(JSON.parse(text.slice(open, j + 1).replace(/,\s*([\]}])/g, '$1')));
    } catch {
      /* a broken one: skip it */
    }
    i = j + 1;
  }
  return out;
}

/** Days since 1 Jan 2026 for the date in Sydney at `at` (matches the app's day numbers for Australian players). */
export function sydneyDay(at: number): number {
  const parts = new Intl.DateTimeFormat('en-AU', { timeZone: 'Australia/Sydney', year: 'numeric', month: 'numeric', day: 'numeric' }).formatToParts(new Date(at));
  const get = (t: string) => Number(parts.find((p) => p.type === t)!.value);
  return Math.round((Date.UTC(get('year'), get('month') - 1, get('day')) - Date.UTC(2026, 0, 1)) / 86400000);
}

/** The day a run at `now` makes puzzles for: the nightly run (about 11 pm Sydney) makes tomorrow's;
 *  a run during the day makes today's (or extra ones, if today's daily already exists). */
export const targetDay = (now: number) => sydneyDay(now + 3 * 3600000);

export interface RunReport {
  /** the day these puzzles are for */
  day: number;
  added: number;
  rejected: number;
  failed: string[];
}

async function inBatches<T>(items: T[], size: number, run: (item: T) => Promise<void>) {
  const queue = items.slice();
  await Promise.all(Array.from({ length: size }, async () => {
    for (let item = queue.shift(); item; item = queue.shift()) await run(item);
  }));
}

/** One night's run: a few new puzzles for every game in both modes, saved to KV in a single write. */
export async function runNightly(kv: KVLike, llm: Llm, opts: { perGame?: number; now?: number; modes?: Mode[] } = {}): Promise<RunReport> {
  const perGame = opts.perGame ?? 2;
  const now = opts.now ?? Date.now();
  const day = targetDay(now);
  const pool: AiPool = JSON.parse((await kv.get(POOL_KEY)) ?? '{"updated":0,"items":[]}');
  const report: RunReport = { day, added: 0, rejected: 0, failed: [] };
  const jobNotes: Record<string, string> = {};
  const jobs = (opts.modes ?? MODES).flatMap((mode) => AI_GAMES.map((game) => ({ mode, game })));
  const missing = (mode: Mode, game: AiGame) => LEVELS.filter((l) => !pool.items.some((i) => i.id === `ai-${mode}-${game}-${day}-${LEVEL_SLOT[l]}`));
  /** Asks for puzzles at `levels` and keeps the good ones. Returns a note for the report and the reasons any were turned down. */
  const attempt = async (mode: Mode, game: AiGame, levels: AiLevel[], retryNote = '') => {
    try {
      {
        const seen = new Set(existingKeys(mode, game, pool).map((k) => k.toLowerCase()));
        const reply = await llm(SYSTEM, prompt(game, mode, perGame, [...seen], levels, retryNote));
        const prefix = `ai-${mode}-${game}-${day}-`;
        const raws = parseReply(reply);
        let added = 0;
        const why: string[] = [];
        const repeats: string[] = [];
        for (const [index, raw] of raws.entries()) {
          lastWhy = 'failed checks';
          const checked = CHECK[game](raw);
          // General mode is for everyone: no patent or legal talk
          const ok = checked && mode === 'general' && IP_WORDS.test(JSON.stringify(checked)) ? null : checked;
          const key = ok && keyOf(game, ok).toLowerCase();
          if (!ok || !key || seen.has(key)) {
            report.rejected++;
            why.push(!checked ? lastWhy : !ok ? 'patent talk in general mode' : 'repeat');
            if (ok && key) repeats.push(keyOf(game, ok));
            continue;
          }
          seen.add(key);
          // each level's puzzle goes in that level's daily slot (hard 0, medium 1, easy 2) while it's free
          // unlabelled puzzles take their level from their place in the reply (asked for easy, medium, hard)
          const level = LEVELS.includes(raw?.level) ? (raw.level as AiLevel) : raws.length >= levels.length && index < levels.length ? levels[index] : undefined;
          const taken = (k: number) => pool.items.some((i) => i.id === `${prefix}${k}`);
          let slot = level && !taken(LEVEL_SLOT[level]) ? LEVEL_SLOT[level] : -1;
          if (slot < 0) {
            slot = level ? 3 : 0; // spare levelled puzzles go after the daily slots
            while (taken(slot)) slot++;
          }
          const id = `${prefix}${slot}`;
          pool.items.push({ mode, game, id, puzzle: { ...ok, id } as AiPuzzleData, ...(level ? { level } : {}) });
          report.added++;
          added++;
        }
        const note = raws.length ? `${added} added` + (why.length ? `; turned down: ${why.join(', ')}` : '') : `no puzzles in the reply: ${JSON.stringify(reply.slice(0, 120))}`;
        return { note, why, repeats, error: false };
      }
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      report.failed.push(`${mode}/${game}: ${msg}`);
      return { note: `failed: ${msg.slice(0, 160)}`, why: [], repeats: [], error: true };
    }
  };
  const first: Record<string, Awaited<ReturnType<typeof attempt>>> = {};
  // three requests at a time, to stay inside free-tier per-minute limits; each job only touches its own game and mode
  await inBatches(jobs, 3, async ({ mode, game }) => {
    first[`${mode}/${game}`] = await attempt(mode, game, LEVELS);
    jobNotes[`${mode}/${game}`] = first[`${mode}/${game}`].note;
  });
  // one more try for games still missing a level, told what went wrong (the AI often repeats an old puzzle or
  // breaks the claim chain). At most RETRIES a run, to stay under the free plan's request limit.
  let retries = 0;
  for (const { mode, game } of jobs) {
    const f = first[`${mode}/${game}`];
    const need = missing(mode, game);
    if (!need.length || f.error || retries >= RETRIES) continue;
    retries++;
    const problems = [...new Set(f.why.filter((w) => w !== 'repeat'))];
    const retryNote =
      'Your last attempt was turned down' +
      (f.repeats.length ? `: these already exist, so write something different: ${f.repeats.join('; ')}` : '') +
      (problems.length ? `${f.repeats.length ? '. Also' : ':'} ${problems.join('; ')}` : '') +
      '.\n' +
      (game === 'claims' ? 'Remember: every feature after the first must mention, with "the", a part the feature just before it introduced with "a"/"an".\n' : '');
    const r = await attempt(mode, game, need, retryNote);
    jobNotes[`${mode}/${game}`] += ` | retry for ${need.join(', ')}: ${r.note}`;
  }
  // keep only the newest KEEP per game and mode
  const kept: AiItem[] = [];
  for (const mode of MODES)
    for (const game of AI_GAMES) kept.push(...pool.items.filter((i) => i.mode === mode && i.game === game).slice(-KEEP));
  // saved even when nothing was added, so the report explains why
  // the night's two runs (one per mode) share one report
  const lastRun = { at: now, day, jobs: { ...(pool.lastRun?.day === day ? pool.lastRun.jobs : {}), ...jobNotes } };
  await kv.put(POOL_KEY, JSON.stringify(report.added ? ({ updated: now, items: kept, lastRun } satisfies AiPool) : { ...pool, lastRun }));
  return report;
}

/** The smallest slice of the Workers AI binding this file uses. */
export interface WorkersAi {
  run(model: string, inputs: Record<string, unknown>): Promise<unknown>;
}

/**
 * Workers AI models to try, in order. Cloudflare retires models from time to time
 * (the old default went on 20 Nov 2026), so a model that no longer exists is skipped
 * and the next one is used. An `AI_MODEL` variable goes to the front of the list.
 */
export const WORKERS_AI_MODELS = [
  '@cf/deepseek-ai/deepseek-v4.1-flash-1017',
  '@cf/google/gemma-4-26b-a4b-it',
  '@cf/zai-org/glm-5.3',
  '@cf/qwen/qwen3.8-27b',
  '@cf/meta/llama-3.3-70b-instruct-fp8-fast',
];
export const DEFAULT_MODEL = WORKERS_AI_MODELS[0];

const GONE = /5028|5007|\b410\b|deprecat|retired|no such model|model not found|unknown model|not a valid model/i;

/** An Llm backed by Workers AI that falls through a list of models until one answers. */
export function workersAiLlm(ai: WorkersAi, models: string | string[] = WORKERS_AI_MODELS): Llm {
  const list = [...new Set(typeof models === 'string' ? [models, ...WORKERS_AI_MODELS] : models)];
  const gone = new Set<string>(); // shared across calls, so a retired model is only tried once per run
  return async (system, user) => {
    let last: unknown = new Error('No Workers AI model available');
    for (const model of list) {
      if (gone.has(model)) continue;
      try {
        const out: any = await ai.run(model, {
          messages: [
            { role: 'system', content: system },
            { role: 'user', content: user },
          ],
          max_tokens: 6000,
          temperature: 0.9,
        });
        const text = out?.choices?.[0]?.message?.content ?? out?.response ?? '';
        const str = typeof text === 'string' ? text : JSON.stringify(text);
        if (!str.trim()) throw new Error(`${model} returned no text`);
        return str;
      } catch (e) {
        last = e;
        if (GONE.test(e instanceof Error ? e.message : String(e))) gone.add(model);
      }
    }
    throw last;
  };
}

export const DEFAULT_GEMINI_MODEL = 'gemini-flash-latest';
/** Tried when the main Gemini model is overloaded, before falling back to Workers AI. */
export const BACKUP_GEMINI_MODEL = 'gemini-flash-lite-latest';

class GeminiError extends Error {
  retry: boolean;
  constructor(message: string, retry: boolean) {
    super(message);
    this.retry = retry;
  }
}

/** An Llm backed by Google's Gemini API (key from Google AI Studio, sent only to Google). Retries when Google is busy. */
export function geminiLlm(
  apiKey: string,
  model = DEFAULT_GEMINI_MODEL,
  fetcher: typeof fetch = fetch,
  { delays = [4000, 12000], sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms)) } = {},
): Llm {
  const once = async (system: string, user: string) => {
    let res: Response;
    try {
      res = await fetcher(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-goog-api-key': apiKey },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: system }] },
          contents: [{ role: 'user', parts: [{ text: user }] }],
          // Gemini's thinking counts toward this cap: 8192 cut some replies off mid-puzzle
          generationConfig: { temperature: 0.9, maxOutputTokens: 32768, responseMimeType: 'application/json' },
        }),
      });
    } catch (e) {
      throw new GeminiError(`Gemini network error: ${e instanceof Error ? e.message : String(e)}`, true);
    }
    const data: any = await res.json().catch(() => null);
    if (!res.ok) {
      const busy = res.status === 429 || res.status >= 500;
      throw new GeminiError(`Gemini ${res.status}: ${String(data?.error?.message ?? 'request failed').slice(0, 200)}`, busy);
    }
    const parts: any[] = data?.candidates?.[0]?.content?.parts ?? [];
    const text = parts.map((p) => (typeof p?.text === 'string' && !p.thought ? p.text : '')).join('');
    if (!text) throw new GeminiError(`Gemini returned no text (${data?.candidates?.[0]?.finishReason ?? data?.promptFeedback?.blockReason ?? 'unknown reason'})`, false);
    return text;
  };
  return async (system, user) => {
    for (let attempt = 0; ; attempt++) {
      try {
        return await once(system, user);
      } catch (e) {
        if (!(e instanceof GeminiError && e.retry) || attempt >= delays.length) throw e;
        await sleep(delays[attempt]);
      }
    }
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
