// Unlimited mode: endless rounds generated from a seed.
//   Word game   — any of ~870 common words (General) or ~170 IP/medtech terms (MedTech)
//   Connections — four categories remixed from every puzzle (one per colour)
//   Strands     — a theme from the bank, a fresh word mix and a freshly generated board
//   Mini        — a lattice crossword filled from ~390 clued words
//   Match       — five pairs drawn from every inventor pair
//   Clue game   — the hand-written clue puzzles plus clue sets built from the inventor pairs
//   Claims      — any claim in the mode's collection (recent ones skipped)
// Rounds use ids like "x-medtech-wordle-123456"; they never count toward streaks or leaderboards.
import type { ClaimPuzzle, CluePuzzle, ConnectionsPuzzle, GameId, InventorsPuzzle, Mode, StrandsLayout, StrandsPuzzle, WordlePuzzle } from '../data/types';
import { STRANDS_BANK } from '../data/strandsBank';
import { STRANDS_LAYOUTS } from '../data/strandsLayouts';
import { MINI_BANK_EVERYDAY, MINI_BANK_MEDTECH } from '../data/miniBank';
import { fillLattice } from './miniFill';
import type { MiniPuzzle } from '../data/types';
import { generateStrandsLayout, pickStrandsWords, strandsHash, strandsRng } from './strandsBoard';
import { PUZZLES } from '../data';
import { GENERAL_ANSWERS, MEDTECH_ANSWERS } from '../data/dictionary/unlimitedWords';
import { seededShuffle } from './daily';
import { removeKeysStartingWith } from './storage';
import { getStats } from './stats';
import { aiItem, aiItems, isAiId, nextAiId } from './aiPool';
import type { AiMiniWords, AiStrandsTheme } from '../../server/aiGen.ts';

export const UNLIMITED_GAMES: GameId[] = ['wordle', 'connections', 'strands', 'mini', 'inventors', 'clues', 'claims'];

export const unlimitedId = (mode: Mode, game: GameId, n: number) => `x-${mode}-${game}-${n}`;
export const newUnlimitedId = (mode: Mode, game: GameId) => {
  // forget the previous unlimited board for this game so storage doesn't grow
  removeKeysStartingWith(`board:x-${mode}-${game}-`);
  const fresh = () => unlimitedId(mode, game, Math.floor(Math.random() * 1e9));
  // brand-new AI-made puzzles come first, while there are unplayed ones
  const ai = nextAiId(mode, game, getStats(mode, game, true).results);
  if (ai) return ai;
  if (game !== 'clues' && game !== 'claims') return fresh();
  // the clue and claim games draw from a finite pool, so skip ones from recent unlimited rounds where possible
  const key = (id: string) => (game === 'clues' ? unlimitedClue(mode, id).answer : unlimitedClaim(mode, id).title);
  const size = game === 'clues' ? cluePool(mode).length : PUZZLES[mode].claims.length;
  const recent = new Set(Object.keys(getStats(mode, game, true).results).slice(-Math.floor(size * 0.8)).map(key));
  let id = fresh();
  for (let i = 0; i < 40 && recent.has(key(id)); i++) id = fresh();
  return id;
};

export function parseUnlimited(id: string): { mode: Mode; game: GameId; n: number } | null {
  // a day's generated daily round: d-<mode>-<game>-<day> (Hard) or d-<mode>-<game>-<day>-e / -m (Easy / Medium)
  const d = /^d-(medtech|general)-(wordle|connections|strands|mini|inventors|clues|claims)-(\d{1,6})(?:-[em])?$/.exec(id);
  if (d) return { mode: d[1] as Mode, game: d[2] as GameId, n: Number(d[3]) };
  if (isAiId(id)) {
    const item = aiItem(id);
    return item ? { mode: item.mode, game: item.game, n: 0 } : null;
  }
  const m = /^x-(medtech|general)-(wordle|connections|strands|mini|inventors|clues|claims)-(\d{1,10})$/.exec(id);
  return m ? { mode: m[1] as Mode, game: m[2] as GameId, n: Number(m[3]) } : null;
}

/** Rounds outside the archive: unlimited (x-), AI-made (ai-) and generated daily rounds (d-). */
export const isUnlimited = (id: string) => id.startsWith('x-') || id.startsWith('d-') || isAiId(id);

function wordle(mode: Mode, id: string): WordlePuzzle {
  const set = PUZZLES[mode].wordle;
  const pool = [...new Set([...(mode === 'general' ? GENERAL_ANSWERS : MEDTECH_ANSWERS).split(' '), ...set.map((p) => p.answer)])];
  const answer = seededShuffle(pool, id)[0];
  return { id, answer, blurb: set.find((p) => p.answer === answer)?.blurb };
}

function connections(mode: Mode, id: string): ConnectionsPuzzle {
  const all = PUZZLES[mode].connections.flatMap((p) => p.groups);
  const byLevel = [0, 1, 2, 3].map((lvl) => seededShuffle(all.filter((g) => g.level === lvl), `${id}:${lvl}`));
  // first combination (one per colour) with no repeated words; there are thousands to choose from
  for (const a of byLevel[0])
    for (const b of byLevel[1])
      for (const c of byLevel[2])
        for (const d of byLevel[3]) {
          const words = [a, b, c, d].flatMap((g) => g.words);
          if (new Set(words).size === 16) return { id, groups: [a, b, c, d] };
        }
  return { id, groups: PUZZLES[mode].connections[0].groups };
}

function inventors(mode: Mode, id: string): InventorsPuzzle {
  const pairs = seededShuffle(
    PUZZLES[mode].inventors.flatMap((p) => p.pairs),
    id,
  );
  const picked: typeof pairs = [];
  for (const p of pairs) {
    if (picked.length === 5) break;
    if (!picked.some((q) => q.inventor === p.inventor || q.invention === p.invention)) picked.push(p);
  }
  return { id, title: 'Unlimited mix', pairs: picked };
}

/** A theme from the bank, a random word mix that fills the board, and a freshly generated board. */
export function unlimitedStrands(mode: Mode, id: string): { puzzle: StrandsPuzzle; layout: StrandsLayout } {
  const rand = strandsRng(strandsHash(id));
  // an AI-made theme: build its board the same way (several word mixes if one won't lay out)
  const ai = isAiId(id) ? (aiItem(id)?.puzzle as AiStrandsTheme | undefined) : undefined;
  if (ai) {
    for (let tries = 0; tries < 12; tries++) {
      const words = pickStrandsWords(ai.spangram, ai.words, rand);
      if (!words) break;
      const puzzle: StrandsPuzzle = { id, clue: ai.clue, spangram: ai.spangram, words };
      try {
        return { puzzle, layout: generateStrandsLayout(puzzle, 150) };
      } catch {
        /* try another mix */
      }
    }
  }
  const themes = STRANDS_BANK[mode];
  for (let tries = 0; tries < 20; tries++) {
    const theme = themes[Math.floor(rand() * themes.length)];
    const words = pickStrandsWords(theme.spangram, theme.words, rand);
    if (!words) continue;
    const puzzle: StrandsPuzzle = { id, clue: theme.clue, spangram: theme.spangram, words };
    try {
      return { puzzle, layout: generateStrandsLayout(puzzle, 150) };
    } catch {
      /* hard mix: try another */
    }
  }
  const fixed = PUZZLES[mode].strands[0];
  return { puzzle: { ...fixed, id }, layout: STRANDS_LAYOUTS[fixed.id] };
}

/** Clued 5-letter words: everyday fillers, (in MedTech) the IP/medtech bank and every 5-letter answer from the fixed Minis. */
function miniClues(mode: Mode) {
  const fromMinis = Object.fromEntries(PUZZLES[mode].mini.flatMap((p) => Object.entries(p.clues)).filter(([w]) => w.length === 5));
  if (mode === 'general') {
    const clues = { ...MINI_BANK_EVERYDAY, ...fromMinis };
    return { clues, themed: Object.keys(clues) };
  }
  return { clues: { ...MINI_BANK_EVERYDAY, ...MINI_BANK_MEDTECH, ...fromMinis }, themed: Object.keys(MINI_BANK_MEDTECH) };
}

/** A fresh lattice crossword; in MedTech mode the top row is always an IP or medtech word. */
export function unlimitedMini(mode: Mode, id: string): MiniPuzzle {
  const base = miniClues(mode);
  // an AI-made word set: its words go first (top row) and join the usual clued words for the rest of the grid
  const ai = isAiId(id) ? (aiItem(id)?.puzzle as AiMiniWords | undefined) : undefined;
  const clues = ai ? { ...base.clues, ...ai.clues } : base.clues;
  const themed = ai ? Object.keys(ai.clues) : base.themed;
  const rand = strandsRng(strandsHash(id));
  const grid = fillLattice(Object.keys(clues), rand, themed) ?? PUZZLES[mode].mini[0].grid;
  const answers = [grid[0], grid[2], grid[4], ...[0, 2, 4].map((c) => grid.map((r) => r[c]).join(''))];
  return { id, title: ai?.title ?? 'Unlimited grid', grid, clues: Object.fromEntries(answers.map((w) => [w, clues[w] ?? ''])) };
}

const normAnswer = (s: string) => s.toLowerCase().replace(/[’']/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
const keyWords = (s: string) => normAnswer(s).split(' ').filter((w) => w.length >= 3);
// words too general to make two answers "the same thing"
const GENERIC = new Set(['surgical', 'machine', 'early', 'modern', 'first', 'artificial', 'implant', 'implants', 'portable', 'electric', 'vaccine', 'heart', 'blood', 'eye', 'hospital', 'treatment', 'kidney', 'brain', 'gene', 'health', 'unit', 'the', 'and', 'for', 'with']);
const stem = (w: string) => w.replace(/(es|s)$/, '');
const mainWords = (s: string) => keyWords(s).filter((w) => !GENERIC.has(w)).map(stem);

/** Blanks out the answer's own words, words built on them and its initials, so a clue can't give it away. */
function redact(text: string, answer: string) {
  const words = keyWords(answer);
  const initials = normAnswer(answer).split(' ').map((w) => w[0]).join('');
  const targets = [...words.map((w) => (w.length <= 5 ? w : w.slice(0, w.length - 2))), ...(initials.length >= 3 ? [initials] : [])];
  return targets.reduce((t, w) => t.replace(new RegExp(`\\b${w}[a-z’'-]*`, 'gi'), '____'), text);
}

/** Answer pattern for the last clue, e.g. "P________ (10)" or "G____ K____ (5, 5)". */
function pattern(answer: string) {
  const words = answer.split(/\s+/);
  const shape = words.map((w) => w.replace(/[A-Za-zÀ-ÿ]/g, (c, i) => (i === 0 ? c.toUpperCase() : '_'))).join(' ');
  return `${shape} (${words.map((w) => w.replace(/[^A-Za-z0-9À-ÿ]/g, '').length).join(', ')})`;
}

/** Every clue-game puzzle available to Unlimited: the hand-written ones, then sets built from the inventor pairs. */
export const cluePool = (() => {
  const cache = new Map<Mode, CluePuzzle[]>();
  return (mode: Mode): CluePuzzle[] => {
    const hit = cache.get(mode);
    if (hit) return hit;
    const written = PUZZLES[mode].clues;
    const taken = new Set(written.flatMap((p) => mainWords(p.answer)));
    const built: CluePuzzle[] = [];
    for (const x of PUZZLES[mode].inventors.flatMap((p) => p.pairs)) {
      const answer = x.invention.replace(/\s*\(.*?\)\s*/g, ' ').trim();
      const main = mainWords(answer);
      // skip things that aren't really inventions, and anything a hand-written or earlier puzzle already covers
      if (!main.length || /patent|first|—/i.test(answer) || main.some((w) => taken.has(w))) continue;
      main.forEach((w) => taken.add(w));
      built.push({
        id: `pool-${normAnswer(answer).replace(/ /g, '-')}`,
        answer,
        clues: [
          redact(`It came out of ${x.place}.`, answer),
          redact(x.fact, answer),
          redact(`It’s credited to ${x.inventor}.`, answer),
          redact(x.detail, answer),
          `The answer is ${pattern(answer)}.`,
        ],
        fact: `${x.detail} — ${x.inventor}, ${x.place}.`,
      });
    }
    const all = [...written, ...built];
    cache.set(mode, all);
    return all;
  };
})();

/** Every answer the clue game's guess list should offer (all pool answers plus the decoys). */
export function clueOptions(mode: Mode) {
  const ai = aiItems(mode, 'clues').map((i) => (i.puzzle as CluePuzzle).answer);
  return [...new Set([...cluePool(mode).map((p) => p.answer), ...ai, ...PUZZLES[mode].clueDecoys])].sort((a, b) => a.localeCompare(b));
}

export function unlimitedClue(mode: Mode, id: string): CluePuzzle {
  const pool = cluePool(mode);
  return { ...seededShuffle(pool, id)[0], id };
}

/** A claim from the mode's collection, picked by the round's seed. */
export function unlimitedClaim(mode: Mode, id: string): ClaimPuzzle {
  return { ...seededShuffle(PUZZLES[mode].claims, id)[0], id };
}

export function unlimitedPuzzle(mode: Mode, game: GameId, id: string) {
  const ai = isAiId(id) ? aiItem(id) : undefined;
  if (ai) return ai.puzzle;
  if (game === 'claims') return unlimitedClaim(mode, id);
  if (game === 'wordle') return wordle(mode, id);
  if (game === 'connections') return connections(mode, id);
  if (game === 'clues') return unlimitedClue(mode, id);
  return inventors(mode, id);
}
