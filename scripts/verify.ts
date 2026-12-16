// Verifies every puzzle in both modes is well-formed and solvable.
// Run: npm run verify
import { medtechPuzzles } from '../src/data/medtechPuzzles.ts';
import { generalPuzzles } from '../src/data/generalPuzzles.ts';
import { STRANDS_LAYOUTS } from '../src/data/strandsLayouts.ts';
import { WORDLE_VALID } from '../src/data/dictionary/wordleValid.ts';
import { STRANDS_WORDS } from '../src/data/dictionary/strandsWords.ts';
import { buildEntries } from '../src/lib/crossword.ts';
import type { PuzzleSet } from '../src/data/types.ts';
import { createRequire } from 'node:module';
import { STRANDS_BANK } from '../src/data/strandsBank.ts';
import { MINI_BANK_EVERYDAY, MINI_BANK_MEDTECH } from '../src/data/miniBank.ts';
import { generateStrandsLayout, pickStrandsWords, strandsRng } from '../src/lib/strandsBoard.ts';

const errors: string[] = [];
const warnings: string[] = [];
const err = (m: string) => errors.push(m);
const warn = (m: string) => warnings.push(m);
const wordleValid = new Set(WORDLE_VALID.split(' '));
const require = createRequire(import.meta.url);
const dict = new Set([...STRANDS_WORDS.split(' '), ...wordleValid]);
for (const t of [10, 20, 35, 40, 50]) for (const v of ['english', 'american', 'australian']) for (const w of require(`wordlist-english/${v}-words-${t}.json`) as string[]) dict.add(w.toUpperCase());
const allIds = new Set<string>();

function checkSet(name: string, set: PuzzleSet) {
  const games = ['wordle', 'connections', 'strands', 'mini', 'inventors', 'clues', 'claims'] as const;
  for (const g of games) {
    if (set[g].length < (g === 'claims' ? 15 : 10)) err(`${name}/${g}: only ${set[g].length} puzzles (need 10+)`);
    for (const p of set[g]) {
      if (allIds.has(p.id)) err(`duplicate puzzle id ${p.id}`);
      allIds.add(p.id);
      if (!/^[a-z]{2}\d{2}$/.test(p.id)) err(`${p.id}: ids must look like ab01`);
    }
  }

  // Wordle
  const answers = new Set<string>();
  for (const p of set.wordle) {
    if (!/^[A-Z]{5}$/.test(p.answer)) err(`${p.id}: answer "${p.answer}" is not 5 uppercase letters`);
    if (answers.has(p.answer)) err(`${p.id}: duplicate answer ${p.answer}`);
    answers.add(p.answer);
    if (!wordleValid.has(p.answer)) warn(`${p.id}: ${p.answer} not in dictionary (still accepted as an answer)`);
  }

  // Connections
  for (const p of set.connections) {
    const words = p.groups.flatMap((g) => g.words);
    if (p.groups.length !== 4) err(`${p.id}: needs 4 groups`);
    if (new Set(p.groups.map((g) => g.level)).size !== 4) err(`${p.id}: levels must be 0,1,2,3 once each`);
    p.groups.forEach((g) => g.words.length !== 4 && err(`${p.id}: group "${g.category}" needs 4 words`));
    if (new Set(words).size !== 16) err(`${p.id}: the 16 items must be unique`);
  }

  // Strands
  for (const p of set.strands) {
    const words = [p.spangram, ...p.words];
    const total = words.join('').length;
    if (total !== 48) err(`${p.id}: letters total ${total}, need 48`);
    words.forEach((w) => /^[A-Z]+$/.test(w) || err(`${p.id}: "${w}" must be A–Z only`));
    p.words.forEach((w) => w.length < 4 && err(`${p.id}: theme word ${w} shorter than 4`));
    const L = STRANDS_LAYOUTS[p.id];
    if (!L) {
      err(`${p.id}: no layout — run npm run gen:strands`);
      continue;
    }
    if (L.rows.length !== 8 || L.rows.some((r) => r.length !== 6)) err(`${p.id}: layout must be 8×6`);
    if (L.paths.length !== words.length) {
      err(`${p.id}: layout is stale — run npm run gen:strands`);
      continue;
    }
    const letters = L.rows.join('');
    const seen = new Set<number>();
    L.paths.forEach((path, i) => {
      const spelled = path.map((c) => letters[c]).join('');
      if (spelled !== words[i]) err(`${p.id}: path ${i} spells ${spelled}, expected ${words[i]} — run npm run gen:strands`);
      path.forEach((c, j) => {
        if (seen.has(c)) err(`${p.id}: cell ${c} used twice`);
        seen.add(c);
        if (j > 0) {
          const a = path[j - 1];
          const dr = Math.abs(Math.floor(a / 6) - Math.floor(c / 6));
          const dc = Math.abs((a % 6) - (c % 6));
          if (dr > 1 || dc > 1) err(`${p.id}: path ${i} has non-adjacent step`);
        }
      });
    });
    if (seen.size !== 48) err(`${p.id}: layout covers ${seen.size}/48 cells`);
    const sp = L.paths[0];
    const lr = sp.some((c) => c % 6 === 0) && sp.some((c) => c % 6 === 5);
    const tb = sp.some((c) => c < 6) && sp.some((c) => c >= 42);
    if (!lr && !tb) err(`${p.id}: spangram does not touch opposite sides`);
  }

  // Mini
  for (const p of set.mini) {
    if (p.grid.length !== 5 || p.grid.some((r) => r.length !== 5 || !/^[A-Z#]{5}$/.test(r))) {
      err(`${p.id}: grid must be 5 rows of 5 A–Z/# characters`);
      continue;
    }
    const { entries } = buildEntries(p);
    const answersHere = entries.map((e) => e.answer);
    if (new Set(answersHere).size !== answersHere.length) err(`${p.id}: duplicate answers in grid`);
    for (const e of entries) {
      if (e.answer.length < 3) err(`${p.id}: ${e.num}${e.dir} "${e.answer}" shorter than 3`);
      if (!p.clues[e.answer]) err(`${p.id}: missing clue for ${e.answer}`);
      if (!dict.has(e.answer) && !['ARTG'].includes(e.answer)) warn(`${p.id}: ${e.answer} not in dictionary`);
    }
    for (const k of Object.keys(p.clues)) if (!answersHere.includes(k)) err(`${p.id}: clue for ${k}, which isn't in the grid`);
    // every white cell must belong to an across or down entry
    const covered = new Set(entries.flatMap((e) => e.cells));
    p.grid.join('').split('').forEach((ch, i) => ch !== '#' && !covered.has(i) && err(`${p.id}: cell ${i} is unchecked by any entry`));
  }

  // Inventors
  for (const p of set.inventors) {
    if (p.pairs.length !== 5) err(`${p.id}: needs 5 pairs`);
    if (new Set(p.pairs.map((x) => x.inventor)).size !== p.pairs.length) err(`${p.id}: inventors must be unique`);
    if (new Set(p.pairs.map((x) => x.invention)).size !== p.pairs.length) err(`${p.id}: inventions must be unique`);
    for (const x of p.pairs) {
      const surname = x.inventor.split(/[ &]+/).filter((w) => w.length > 3);
      if (surname.some((s) => x.detail.includes(s))) err(`${p.id}: detail for "${x.invention}" gives away the inventor`);
    }
  }

  // Claims: preamble, "comprising:", then a chain where each feature refers back to the one before it
  const stemOf = (w: string) => w.toLowerCase().replace(/[^a-z-]/g, '').replace(/s$/, '');
  const introduced = (part: string) => [...part.matchAll(/\b(?:a|an)\s+((?:[\w-]+\s*){1,3})/gi)].flatMap((m) => m[1].split(/\s+/).map(stemOf)).filter(Boolean);
  const referred = (part: string) => [...part.matchAll(/\bthe\s+([\w-]+)/gi)].map((m) => stemOf(m[1]));
  for (const p of set.claims) {
    if (p.parts.length < 5) err(`${p.id}: a claim needs at least 5 pieces`);
    if (!/^(A|An) /.test(p.parts[0])) err(`${p.id}: the first piece must be the preamble ("A …")`);
    if (p.parts[1] !== 'comprising:') err(`${p.id}: the second piece must be "comprising:"`);
    if (!p.parts.at(-1)!.endsWith('.')) err(`${p.id}: the last piece must end with a full stop`);
    if (new Set(p.parts).size !== p.parts.length) err(`${p.id}: pieces must be unique`);
    for (let i = 3; i < p.parts.length; i++) {
      const prev = new Set(introduced(p.parts[i - 1]));
      if (!referred(p.parts[i]).some((w) => prev.has(w))) err(`${p.id}: piece ${i + 1} doesn't refer back to anything piece ${i} introduced, so the order isn't unique`);
    }
  }

  // Clues
  const clueAnswers = new Set(set.clues.map((c) => c.answer));
  if (clueAnswers.size !== set.clues.length) err(`${name}/clues: duplicate answers`);
  for (const d of set.clueDecoys) if (clueAnswers.has(d)) err(`${name}/clues: decoy "${d}" is also an answer`);
  for (const p of set.clues) {
    if (p.clues.length !== 5) err(`${p.id}: needs 5 clues`);
    const key = p.answer.toLowerCase().split(/\s+/)[0].replace(/[’']s$/, '');
    p.clues.slice(0, 4).forEach((c, i) => {
      if (c.toLowerCase().includes(key)) err(`${p.id}: clue ${i + 1} contains the answer word "${key}"`);
    });
  }
}

checkSet('medtech', medtechPuzzles);
checkSet('general', generalPuzzles);

// Unlimited-mode banks
for (const [mode, themes] of Object.entries(STRANDS_BANK)) {
  for (const th of themes) {
    [th.spangram, ...th.words].forEach((w) => /^[A-Z]+$/.test(w) || err(`strands bank ${mode}/${th.spangram}: "${w}" must be A–Z only`));
    th.words.forEach((w) => w.length < 4 && err(`strands bank ${mode}/${th.spangram}: ${w} shorter than 4`));
    if (th.spangram.length < 6) err(`strands bank ${mode}/${th.spangram}: spangram too short to span the board`);
    const words = pickStrandsWords(th.spangram, th.words, strandsRng(7));
    if (!words) err(`strands bank ${mode}/${th.spangram}: no word mix fills 48 cells`);
    else
      try {
        generateStrandsLayout({ id: 'check-' + th.spangram, clue: th.clue, spangram: th.spangram, words });
      } catch {
        err(`strands bank ${mode}/${th.spangram}: could not build a board`);
      }
  }
}
for (const [name, bank] of [['everyday', MINI_BANK_EVERYDAY], ['medtech', MINI_BANK_MEDTECH]] as [string, Record<string, string>][])
  for (const [w, c] of Object.entries(bank)) {
    if (!/^[A-Z]{5}$/.test(w)) err(`mini bank ${name}: ${w} is not 5 letters`);
    if (!dict.has(w)) err(`mini bank ${name}: ${w} is not a dictionary word`);
    if (!c.trim()) err(`mini bank ${name}: ${w} has no clue`);
  }

for (const w of warnings) console.log('warn:', w);
for (const e of errors) console.log('ERROR:', e);
const counts = (s: PuzzleSet) => Object.entries(s).filter(([k]) => k !== 'clueDecoys').map(([k, v]) => `${k}=${(v as unknown[]).length}`).join(' ');
console.log(`\nmedtech: ${counts(medtechPuzzles)}\ngeneral: ${counts(generalPuzzles)}`);
console.log(`unlimited banks: strands themes ${STRANDS_BANK.medtech.length}+${STRANDS_BANK.general.length}, mini words ${Object.keys(MINI_BANK_MEDTECH).length} IP/medtech + ${Object.keys(MINI_BANK_EVERYDAY).length} everyday`);
console.log(errors.length ? `\n${errors.length} error(s)` : '\nAll puzzles verified ✔');
process.exit(errors.length ? 1 : 0);
