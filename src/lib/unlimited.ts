// Unlimited mode: endless rounds generated from a seed.
//   Word game   — any of ~870 common words (General) or ~160 IP/medtech terms (MedTech)
//   Connections — four categories remixed from every puzzle in the mode (one per colour)
//   Match       — five pairs drawn from all 50 inventor pairs in the mode
// Rounds use ids like "x-general-wordle-123456"; they never count toward streaks or leaderboards.
import type { ConnectionsPuzzle, GameId, InventorsPuzzle, Mode, WordlePuzzle } from '../data/types';
import { PUZZLES } from '../data';
import { GENERAL_ANSWERS, MEDTECH_ANSWERS } from '../data/dictionary/unlimitedWords';
import { seededShuffle } from './daily';
import { removeKeysStartingWith } from './storage';

export const UNLIMITED_GAMES: GameId[] = ['wordle', 'connections', 'inventors'];

export const unlimitedId = (mode: Mode, game: GameId, n: number) => `x-${mode}-${game}-${n}`;
export const newUnlimitedId = (mode: Mode, game: GameId) => {
  // forget the previous unlimited board for this game so storage doesn't grow
  removeKeysStartingWith(`board:x-${mode}-${game}-`);
  return unlimitedId(mode, game, Math.floor(Math.random() * 1e9));
};

export function parseUnlimited(id: string): { mode: Mode; game: GameId; n: number } | null {
  const m = /^x-(medtech|general)-(wordle|connections|inventors)-(\d{1,10})$/.exec(id);
  return m ? { mode: m[1] as Mode, game: m[2] as GameId, n: Number(m[3]) } : null;
}

export const isUnlimited = (id: string) => id.startsWith('x-');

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

export function unlimitedPuzzle(mode: Mode, game: GameId, id: string) {
  if (game === 'wordle') return wordle(mode, id);
  if (game === 'connections') return connections(mode, id);
  return inventors(mode, id);
}
