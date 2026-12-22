import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Lightbulb } from 'lucide-react';
import type { Mode, StrandsPuzzle, StrandsLayout } from '../data/types';
import { GAMES, MODE_LABEL } from '../data';
import { STRANDS_LAYOUTS } from '../data/strandsLayouts';
import { GameShell } from '../components/GameShell';
import { useToast } from '../components/Toast';
import { usePersistentState } from '../lib/storage';
import { RULES, boardDifficulty, type Difficulty } from '../lib/difficulty';
import { startDifficulty } from '../lib/dailyId';
import { recordResult } from '../lib/stats';

const ROWS = 8;
const COLS = 6;
// SVG viewBox units per cell
const U = 100;

let dictionary: Set<string> | null = null;
async function loadDictionary() {
  if (!dictionary) {
    const mod = await import('../data/dictionary/strandsWords');
    dictionary = new Set(mod.STRANDS_WORDS.split(' '));
  }
  return dictionary;
}

interface Saved {
  found: number[]; // path indices (0 = spangram)
  log: ('theme' | 'span' | 'hint')[];
  bonus: string[]; // non-theme words found
  hintsUsed: number;
  hint: number | null;
  /** gave up: every word is shown, and it counts as a loss */
  gaveUp?: boolean;
  difficulty?: Difficulty;
}

const adjacent = (a: number, b: number) => {
  const dr = Math.abs(Math.floor(a / COLS) - Math.floor(b / COLS));
  const dc = Math.abs((a % COLS) - (b % COLS));
  return a !== b && dr <= 1 && dc <= 1;
};
const center = (cell: number) => [(cell % COLS) * U + U / 2, Math.floor(cell / COLS) * U + U / 2] as const;
/** theme words to find before the spangram's first and last letters are circled (free) */
export const SPAN_HINT_AFTER = 3;
const pointsOf = (cells: number[]) => cells.map((c) => center(c).join(',')).join(' ');

export function Strands({ puzzle, mode, index, isDaily, layout: givenLayout }: { puzzle: StrandsPuzzle; mode: Mode; index: number; isDaily: boolean; layout?: StrandsLayout }) {
  const layout = givenLayout ?? STRANDS_LAYOUTS[puzzle.id];
  const letters = useMemo(() => layout.rows.join('').split(''), [layout]);
  const words = useMemo(() => [puzzle.spangram, ...puzzle.words], [puzzle]);
  const [saved, setSaved] = usePersistentState<Saved>(`board:${puzzle.id}`, () => ({ found: [], log: [], bonus: [], hintsUsed: 0, hint: null, difficulty: startDifficulty(puzzle.id) }));
  const difficulty = boardDifficulty(saved);
  /** non-theme words needed per hint */
  const HINT_COST: number = RULES[difficulty].strandsHintCost;
  const [selection, setSelection] = useState<number[]>([]);
  const [message, setMessage] = useState<{ text: string; tone: 'theme' | 'span' | 'info' } | null>(null);
  const [recent, setRecent] = useState<number | null>(null);
  const [shake, setShake] = useState(false);
  // finished (solved or given up)
  const won = saved.found.length === words.length;
  const [statsOpen, setStatsOpen] = useState(won);
  const toast = useToast();
  const boardRef = useRef<HTMLDivElement>(null);
  const drag = useRef({ active: false, moved: false });

  useEffect(() => {
    loadDictionary();
  }, []);

  const owner = useMemo(() => {
    const o = Array<number>(ROWS * COLS).fill(-1);
    layout.paths.forEach((p, i) => p.forEach((c) => (o[c] = i)));
    return o;
  }, [layout]);
  const foundCells = useMemo(() => new Set(saved.found.flatMap((i) => layout.paths[i])), [saved.found, layout]);

  const flash = useCallback((text: string, tone: 'theme' | 'span' | 'info' = 'info') => {
    setMessage({ text, tone });
    window.setTimeout(() => setMessage((m) => (m?.text === text ? null : m)), 1400);
  }, []);

  const submit = useCallback(
    async (cells: number[]) => {
      const word = cells.map((c) => letters[c]).join('');
      if (cells.length < 4) {
        flash('Too short');
        setShake(true);
        window.setTimeout(() => setShake(false), 500);
        return;
      }
      const match = layout.paths.findIndex((p, i) => !saved.found.includes(i) && words[i] === word && p.length === cells.length && p.every((c) => cells.includes(c)));
      if (match >= 0) {
        const found = [...saved.found, match];
        const isSpan = match === 0;
        const next: Saved = {
          ...saved,
          found,
          log: [...saved.log, isSpan ? 'span' : 'theme'],
          hint: saved.hint === match ? null : saved.hint,
        };
        setSaved(next);
        setRecent(match);
        // the third theme word unlocks a free spangram hint
        const unlocksSpan = !isSpan && !found.includes(0) && found.filter((i) => i > 0).length === SPAN_HINT_AFTER;
        flash(isSpan ? 'SPANGRAM!' : unlocksSpan ? `${word} — spangram hint unlocked! 🌟` : word, isSpan ? 'span' : 'theme');
        if (found.length === words.length) {
          recordResult(mode, 'strands', puzzle.id, { won: true, score: saved.hintsUsed, difficulty }, isDaily);
          window.setTimeout(() => toast('Perfect!'), 400);
          window.setTimeout(() => setStatsOpen(true), 1800);
        }
        return;
      }
      if (words.some((w, i) => saved.found.includes(i) && w === word)) {
        flash('Already found');
        return;
      }
      const dict = await loadDictionary();
      if (dict.has(word) && !words.includes(word)) {
        if (saved.bonus.includes(word)) {
          flash('Already found');
          return;
        }
        setSaved({ ...saved, bonus: [...saved.bonus, word] });
        const progress = ((saved.bonus.length + 1) % HINT_COST) || HINT_COST;
        flash(progress === HINT_COST ? `${word} — hint unlocked!` : `${word} (not a theme word)`);
        return;
      }
      flash('Not in word list');
      setShake(true);
      window.setTimeout(() => setShake(false), 500);
    },
    [letters, layout, saved, setSaved, words, flash, mode, puzzle.id, isDaily, toast],
  );

  const cellAt = (clientX: number, clientY: number): number | null => {
    const el = boardRef.current;
    if (!el) return null;
    const rect = el.getBoundingClientRect();
    const cw = rect.width / COLS;
    const ch = rect.height / ROWS;
    const x = clientX - rect.left;
    const y = clientY - rect.top;
    const c = Math.floor(x / cw);
    const r = Math.floor(y / ch);
    if (c < 0 || r < 0 || c >= COLS || r >= ROWS) return null;
    // only count the inner circle, so diagonal drags are easy
    const dx = x - (c + 0.5) * cw;
    const dy = y - (r + 0.5) * ch;
    if (Math.hypot(dx, dy) > Math.min(cw, ch) * 0.44) return null;
    return r * COLS + c;
  };

  const selRef = useRef<number[]>([]);
  const updateSelection = (sel: number[]) => {
    selRef.current = sel;
    setSelection(sel);
  };

  const onPointerDown = (e: React.PointerEvent) => {
    if (won) return;
    const cell = cellAt(e.clientX, e.clientY);
    if (cell === null || foundCells.has(cell)) return;
    (e.currentTarget as Element).setPointerCapture?.(e.pointerId);
    const sel = selRef.current;
    const last = sel[sel.length - 1];
    drag.current = { active: true, moved: false };
    if (sel.length && cell === last) {
      // tapping the last letter again submits
      drag.current.active = false;
      updateSelection([]);
      submit(sel);
    } else if (sel.includes(cell)) updateSelection(sel.slice(0, sel.indexOf(cell) + 1));
    else if (sel.length && adjacent(last, cell)) updateSelection([...sel, cell]);
    else updateSelection([cell]);
  };

  const onPointerMove = (e: React.PointerEvent) => {
    if (!drag.current.active) return;
    const cell = cellAt(e.clientX, e.clientY);
    if (cell === null || foundCells.has(cell)) return;
    const sel = selRef.current;
    const last = sel[sel.length - 1];
    if (cell === last) return;
    if (sel.length >= 2 && cell === sel[sel.length - 2]) {
      drag.current.moved = true;
      updateSelection(sel.slice(0, -1));
    } else if (!sel.includes(cell) && adjacent(last, cell)) {
      drag.current.moved = true;
      updateSelection([...sel, cell]);
    }
  };

  const onPointerUp = () => {
    if (!drag.current.active) return;
    drag.current.active = false;
    if (drag.current.moved) {
      const sel = selRef.current;
      updateSelection([]);
      if (sel.length > 1) submit(sel);
    }
  };

  const hintsAvailable = Math.floor(saved.bonus.length / HINT_COST) - saved.hintsUsed;
  const spanHint = !won && !saved.found.includes(0) && saved.found.filter((i) => i > 0).length >= SPAN_HINT_AFTER;
  const spanEnds = spanHint ? new Set([layout.paths[0][0], layout.paths[0][layout.paths[0].length - 1]]) : new Set<number>();
  const hintActive = saved.hint !== null && !saved.found.includes(saved.hint);
  const meter = hintsAvailable > 0 ? 1 : (saved.bonus.length % HINT_COST) / HINT_COST;
  const useHint = () => {
    if (hintsAvailable <= 0 || hintActive || won) return;
    const target = words.findIndex((_, i) => i > 0 && !saved.found.includes(i));
    const pick = target >= 0 ? target : 0;
    setSaved({ ...saved, hint: pick, hintsUsed: saved.hintsUsed + 1, log: [...saved.log, 'hint'] });
  };

  const name = GAMES.strands.name[mode];
  const share = won && !saved.gaveUp
    ? `${name} ${index < 0 ? 'Unlimited' : `No. ${index + 1}`}\n${MODE_LABEL[mode].emoji} “${puzzle.clue}”\n` +
      saved.log
        .map((l) => (l === 'span' ? '🟡' : l === 'hint' ? '💡' : '🔵'))
        .reduce<string[]>((rows, e, i) => {
          if (i % 4 === 0) rows.push('');
          rows[rows.length - 1] += e;
          return rows;
        }, [])
        .join('\n')
    : won
      ? `${name} ${index < 0 ? 'Unlimited' : `No. ${index + 1}`}\n${MODE_LABEL[mode].emoji} “${puzzle.clue}”\nFound ${saved.log.filter((l) => l !== 'hint').length} of ${words.length}, then gave up 🏳️`
      : null;

  const selWord = selection.map((c) => letters[c]).join('');
  const themeFound = saved.found.filter((i) => i !== 0).length;

  return (
    <GameShell
      game="strands"
      mode={mode}
      puzzleId={puzzle.id}
      index={index}
      isDaily={isDaily}
      share={share}
      statsOpen={statsOpen}
      setStatsOpen={setStatsOpen}
      onGiveUp={
        won
          ? undefined
          : () => {
              updateSelection([]);
              setSaved({ ...saved, found: [...saved.found, ...words.map((_, i) => i).filter((i) => !saved.found.includes(i))], hint: null, gaveUp: true });
              recordResult(mode, 'strands', puzzle.id, { won: false, score: saved.hintsUsed, difficulty }, isDaily);
              window.setTimeout(() => setStatsOpen(true), 1500);
            }
      }
      resultTitle={saved.gaveUp ? 'Next time!' : saved.hintsUsed === 0 ? 'Perfect!' : 'Nicely done!'}
      resultText={
        <div className="text-center">
          <p className="mb-2">
            “{puzzle.clue}” — spangram <strong>{puzzle.spangram}</strong>
          </p>
          <p className="text-sm text-neutral-500">
            {saved.hintsUsed} hint{saved.hintsUsed === 1 ? '' : 's'} used · {saved.bonus.length} bonus word{saved.bonus.length === 1 ? '' : 's'}
          </p>
        </div>
      }
      howTo={
        <>
          <p>
            Find theme words to fill the board. <strong>Theme words</strong> stay highlighted in blue when found.
          </p>
          <p>
            The <strong className="rounded bg-[#f8cd05] px-1 text-ink">spangram</strong> highlights in yellow. It describes the puzzle’s theme and touches two opposite sides of the board. It may be more than one word.
          </p>
          <ul className="list-disc space-y-1 pl-5">
            <li>Drag across letters — or tap them one by one and tap the last letter again — to form words.</li>
            <li>Letters can connect in any direction, including diagonally. Paths can change direction.</li>
            <li>No theme words overlap. Every letter is used exactly once.</li>
            <li>
              Find <strong>non-theme words</strong> of 4+ letters to fill the hint meter. Every {HINT_COST} words earns a hint, which outlines the letters of a theme word.
            </li>
            <li>
              Find {SPAN_HINT_AFTER} theme words and you get a free <strong>spangram hint</strong>: its first and last letters are circled in gold.
            </li>
          </ul>
        </>
      }
    >
      <div className="mx-auto flex w-full max-w-[900px] flex-1 flex-col items-center gap-3 pt-3 sm:gap-6 sm:pt-4 md:flex-row md:items-start md:justify-center md:gap-12 md:pt-10">
        <div className="w-full max-w-[340px]">
          <div className="overflow-hidden rounded-lg border border-rule dark:border-rule-dark">
            <div className="bg-[#c0ddd9] py-1 text-center text-xs md:py-1.5 font-bold tracking-widest uppercase text-ink">Today’s theme</div>
            <div className="bg-white px-4 py-2 text-center font-serif text-xl font-black sm:py-4 sm:text-2xl dark:bg-night-2">{puzzle.clue}</div>
          </div>
          {/* on phones the count and hint share a row to leave room for the board */}
          <div className="mt-2 flex items-center justify-between gap-3 md:mt-4 md:flex-col md:justify-center md:gap-4">
          <p className="text-center text-[15px]">
            {saved.gaveUp ? (
              <>Gave up: here are all <strong>{words.length}</strong> theme words.</>
            ) : (
              <>
                <strong>{themeFound + (saved.found.includes(0) ? 1 : 0)}</strong> of <strong>{words.length}</strong> theme words found.
              </>
            )}
          </p>
          <div className="flex justify-center">
            <button
              onClick={useHint}
              disabled={hintsAvailable <= 0 || hintActive || won}
              className="relative overflow-hidden rounded-full border border-ink px-5 py-1.5 font-semibold md:px-8 md:py-2.5 disabled:border-neutral-300 disabled:text-neutral-400 dark:border-neutral-300 dark:disabled:border-neutral-700 dark:disabled:text-neutral-500"
            >
              <span className="absolute inset-y-0 left-0 bg-[#c0ddd9]/70 transition-all duration-500 dark:bg-[#4f9a8c]/50" style={{ width: `${meter * 100}%` }} aria-hidden />
              <span className="relative flex items-center gap-1.5">
                <Lightbulb size={16} /> Hint
                {hintsAvailable > 1 && <span className="text-xs">×{hintsAvailable}</span>}
              </span>
            </button>
          </div>
          </div>
          {spanHint && (
            <p className="mt-2 text-center text-xs font-semibold text-[#9a7b00] dark:text-[#f8cd05]" role="status">
              🌟 Spangram hint: it starts and ends on the letters circled in gold.
            </p>
          )}
          {saved.bonus.length > 0 && (
            <p className="mt-3 text-center text-xs text-neutral-500">
              Bonus words: {saved.bonus.map((w) => w.toLowerCase()).join(', ')}
            </p>
          )}
        </div>

        <div className="flex w-full max-w-[340px] flex-col items-center">
          <div
            className={`mb-1 flex h-9 items-center justify-center text-2xl sm:mb-3 font-extrabold tracking-wider uppercase ${shake ? 'animate-shake' : ''}`}
            aria-live="polite"
          >
            {selWord ? (
              selWord
            ) : message ? (
              <span
                className={`animate-pop rounded-full px-3 py-0.5 text-lg ${
                  message.tone === 'span' ? 'bg-[#f8cd05] text-ink' : message.tone === 'theme' ? 'bg-[#aedfee] text-ink' : 'text-base font-semibold normal-case tracking-normal text-neutral-600 dark:text-neutral-300'
                }`}
              >
                {message.text}
              </span>
            ) : null}
          </div>

          <div
            ref={boardRef}
            className="relative aspect-[6/8] w-[min(100%,max(200px,calc((100dvh-280px)*0.75)))] touch-none select-none md:w-full"
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerCancel={onPointerUp}
            role="grid"
            aria-label="Letter board"
          >
            <svg viewBox={`0 0 ${COLS * U} ${ROWS * U}`} className="pointer-events-none absolute inset-0 h-full w-full" aria-hidden>
              {saved.found.map((i) => (
                <polyline
                  key={i}
                  points={pointsOf(layout.paths[i])}
                  fill="none"
                  stroke={i === 0 ? '#f8cd05' : '#aedfee'}
                  strokeWidth={26}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className={recent === i ? 'animate-draw' : ''}
                  style={{ ['--len' as string]: layout.paths[i].length * 145 }}
                />
              ))}
              {selection.length > 1 && (
                <polyline points={pointsOf(selection)} fill="none" stroke="#dbd8c5" strokeWidth={26} strokeLinecap="round" strokeLinejoin="round" />
              )}
            </svg>
            <div className="absolute inset-0 grid grid-cols-6 grid-rows-8">
              {letters.map((ch, cell) => {
                const o = owner[cell];
                const isFound = foundCells.has(cell);
                const isSel = selection.includes(cell);
                const isHint = hintActive && o === saved.hint;
                const isSpanEnd = spanEnds.has(cell);
                return (
                  <div key={cell} className="flex items-center justify-center">
                    <div
                      className={`flex aspect-square w-[78%] items-center justify-center rounded-full text-[min(1.6rem,6.5vw,3.6dvh)] font-semibold uppercase transition-colors duration-150 ${
                        isFound ? (o === 0 ? 'bg-[#f8cd05] text-ink' : 'bg-[#aedfee] text-ink') : isSel ? 'bg-[#dbd8c5] text-ink' : 'text-ink dark:text-neutral-100'
                      } ${isSpanEnd && !isFound ? 'outline-[3px] outline-offset-2 outline-solid outline-[#e0b800]' : isHint && !isFound ? 'outline-2 outline-offset-2 outline-dashed outline-[#3b97bd]' : ''}`}
                      aria-label={isSpanEnd && !isFound ? `${ch}, spangram start or end` : undefined}
                    >
                      {ch}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
          {won && (
            <button onClick={() => setStatsOpen(true)} className="mt-5 rounded-full border border-ink px-6 py-3 font-semibold dark:border-neutral-300">
              View results
            </button>
          )}
        </div>
      </div>
    </GameShell>
  );
}
