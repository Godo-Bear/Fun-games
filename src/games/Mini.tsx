import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, ChevronLeft, ChevronRight, Timer } from 'lucide-react';
import type { MiniPuzzle, Mode } from '../data/types';
import { GAMES, MODE_LABEL } from '../data';
import { GameShell } from '../components/GameShell';
import { Keyboard } from '../components/Keyboard';
import { useToast } from '../components/Toast';
import { usePersistentState } from '../lib/storage';
import { formatTime } from '../lib/daily';
import { RULES, boardDifficulty, type Difficulty } from '../lib/difficulty';
import { startDifficulty } from '../lib/dailyId';
import { recordResult } from '../lib/stats';
import { buildEntries, N, type Dir } from '../lib/crossword';


interface Saved {
  letters: string[];
  wrong: number[];
  revealed: number[];
  seconds: number;
  status: 'playing' | 'solved';
  helped: boolean;
  /** gave up: the answers are filled in, and it counts as a loss */
  gaveUp?: boolean;
  difficulty?: Difficulty;
}

export function Mini({ puzzle, mode, index, isDaily }: { puzzle: MiniPuzzle; mode: Mode; index: number; isDaily: boolean }) {
  const solution = useMemo(() => puzzle.grid.join('').split(''), [puzzle]);
  const { numbers, entries } = useMemo(() => buildEntries(puzzle), [puzzle]);
  const [saved, setSaved] = usePersistentState<Saved>(`board:${puzzle.id}`, () => ({
    letters: Array(N * N).fill(''),
    wrong: [],
    revealed: [],
    seconds: 0,
    status: 'playing',
    helped: false,
    difficulty: startDifficulty(puzzle.id),
  }));
  const difficulty = boardDifficulty(saved);
  const firstCell = entries[0]?.cells[0] ?? 0;
  const [cursor, setCursor] = useState(firstCell);
  const [dir, setDir] = useState<Dir>('across');
  const [menu, setMenu] = useState<'check' | 'reveal' | null>(null);
  const [statsOpen, setStatsOpen] = useState(saved.status === 'solved');
  const [paused, setPaused] = useState(false);
  const toast = useToast();
  const menuRef = useRef<HTMLDivElement>(null);
  const solved = saved.status === 'solved';

  const entryFor = useCallback((cell: number, d: Dir) => entries.find((e) => e.dir === d && e.cells.includes(cell)), [entries]);
  const active = entryFor(cursor, dir) ?? entryFor(cursor, dir === 'across' ? 'down' : 'across')!;
  const crossing = entryFor(cursor, active.dir === 'across' ? 'down' : 'across');

  // timer
  useEffect(() => {
    if (solved) return;
    const tick = window.setInterval(() => {
      if (document.hidden || paused || document.querySelector('[role="dialog"]')) return;
      setSaved((s) => (s.status === 'playing' ? { ...s, seconds: s.seconds + 1 } : s));
    }, 1000);
    return () => window.clearInterval(tick);
  }, [solved, paused, setSaved]);

  // close dropdown when clicking elsewhere
  useEffect(() => {
    if (!menu) return;
    const close = (e: MouseEvent) => {
      if (!menuRef.current?.contains(e.target as Node)) setMenu(null);
    };
    window.addEventListener('mousedown', close);
    return () => window.removeEventListener('mousedown', close);
  }, [menu]);

  const applyLetters = useCallback(
    (letters: string[], extra: Partial<Saved> = {}) => {
      const next: Saved = { ...saved, ...extra, letters };
      const complete = letters.every((l, i) => solution[i] === '#' || l !== '');
      const correct = letters.every((l, i) => solution[i] === '#' || l === solution[i]);
      if (correct && saved.status === 'playing') {
        next.status = 'solved';
        setSaved(next);
        recordResult(mode, 'mini', puzzle.id, { won: true, score: next.seconds, helped: next.helped, difficulty }, isDaily);
        toast(`Solved in ${formatTime(next.seconds)}!`, 2200);
        window.setTimeout(() => setStatsOpen(true), 900);
        return;
      }
      if (complete && !correct && letters.join() !== saved.letters.join()) toast('Not quite — keep going!');
      setSaved(next);
    },
    [saved, setSaved, solution, mode, puzzle.id, isDaily, toast],
  );

  const moveToEntry = useCallback(
    (delta: number) => {
      const i = entries.indexOf(active);
      const next = entries[(i + delta + entries.length) % entries.length];
      setDir(next.dir);
      setCursor(next.cells.find((c) => !saved.letters[c]) ?? next.cells[0]);
    },
    [entries, active, saved.letters],
  );

  const step = useCallback(
    (dr: number, dc: number) => {
      let r = Math.floor(cursor / N);
      let c = cursor % N;
      for (let k = 0; k < N; k++) {
        r += dr;
        c += dc;
        if (r < 0 || c < 0 || r >= N || c >= N) return;
        if (solution[r * N + c] !== '#') {
          setCursor(r * N + c);
          return;
        }
      }
    },
    [cursor, solution],
  );

  const onKey = useCallback(
    (key: string, shift = false) => {
      if (solved) return;
      const pos = active.cells.indexOf(cursor);
      if (/^[A-Z]$/.test(key)) {
        if (saved.revealed.includes(cursor)) {
          // revealed letters are locked; just advance
        } else {
          const letters = saved.letters.slice();
          letters[cursor] = key;
          applyLetters(letters, { wrong: saved.wrong.filter((w) => w !== cursor) });
        }
        if (pos < active.cells.length - 1) {
          // advance to the next empty cell in this entry, or simply the next cell
          const rest = active.cells.slice(pos + 1);
          setCursor(rest.find((c) => !saved.letters[c] && c !== cursor) ?? rest[0]);
        } else {
          const i = entries.indexOf(active);
          const next = entries[(i + 1) % entries.length];
          const filled = (c: number) => (c === cursor ? true : !!saved.letters[c]);
          setDir(next.dir);
          setCursor(next.cells.find((c) => !filled(c)) ?? next.cells[0]);
        }
        return;
      }
      if (key === 'Backspace') {
        const letters = saved.letters.slice();
        if (letters[cursor] && !saved.revealed.includes(cursor)) {
          letters[cursor] = '';
          applyLetters(letters, { wrong: saved.wrong.filter((w) => w !== cursor) });
        } else if (pos > 0) {
          const prev = active.cells[pos - 1];
          if (!saved.revealed.includes(prev)) {
            letters[prev] = '';
            applyLetters(letters, { wrong: saved.wrong.filter((w) => w !== prev) });
          }
          setCursor(prev);
        }
        return;
      }
      if (key === 'Enter' || key === 'Tab') return moveToEntry(shift ? -1 : 1);
      if (key === ' ') return setDir((d) => (d === 'across' ? 'down' : 'across'));
      if (key === 'ArrowRight' || key === 'ArrowLeft') {
        if (dir !== 'across' && entryFor(cursor, 'across')) return setDir('across');
        return step(0, key === 'ArrowRight' ? 1 : -1);
      }
      if (key === 'ArrowUp' || key === 'ArrowDown') {
        if (dir !== 'down' && entryFor(cursor, 'down')) return setDir('down');
        return step(key === 'ArrowDown' ? 1 : -1, 0);
      }
    },
    [solved, active, cursor, saved, applyLetters, entries, moveToEntry, dir, entryFor, step],
  );

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (document.querySelector('[role="dialog"]')) return;
      const k = e.key.length === 1 ? e.key.toUpperCase() : e.key;
      if (/^[A-Z]$/.test(k) || ['Backspace', 'Enter', 'Tab', ' ', 'ArrowRight', 'ArrowLeft', 'ArrowUp', 'ArrowDown'].includes(k)) {
        e.preventDefault();
        onKey(k, e.shiftKey);
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [onKey]);

  const clickCell = (cell: number) => {
    if (solution[cell] === '#') return;
    if (cell === cursor) {
      const other: Dir = dir === 'across' ? 'down' : 'across';
      if (entryFor(cell, other)) setDir(other);
    } else {
      setCursor(cell);
      if (!entryFor(cell, dir)) setDir(dir === 'across' ? 'down' : 'across');
    }
  };

  const scopeCells = (scope: 'square' | 'word' | 'puzzle') =>
    scope === 'square' ? [cursor] : scope === 'word' ? active.cells : solution.map((s, i) => (s === '#' ? -1 : i)).filter((i) => i >= 0);

  const check = (scope: 'square' | 'word' | 'puzzle') => {
    setMenu(null);
    const cells = scopeCells(scope);
    const wrong = new Set(saved.wrong);
    let bad = 0;
    cells.forEach((c) => {
      if (saved.letters[c] && saved.letters[c] !== solution[c]) {
        wrong.add(c);
        bad++;
      }
    });
    setSaved({ ...saved, wrong: [...wrong], helped: saved.helped || !RULES[difficulty].freeCheck });
    toast(bad ? `${bad} incorrect square${bad > 1 ? 's' : ''}` : 'Looking good so far!');
  };

  const reveal = (scope: 'square' | 'word' | 'puzzle') => {
    setMenu(null);
    const cells = scopeCells(scope);
    const letters = saved.letters.slice();
    const revealed = new Set(saved.revealed);
    cells.forEach((c) => {
      if (letters[c] !== solution[c]) revealed.add(c);
      letters[c] = solution[c];
    });
    applyLetters(letters, { revealed: [...revealed], wrong: saved.wrong.filter((w) => !cells.includes(w)), helped: saved.helped || !RULES[difficulty].freeReveal });
  };

  const resetPuzzle = () => {
    setMenu(null);
    if (solved) return;
    setSaved({ ...saved, letters: Array(N * N).fill(''), wrong: [], revealed: [] });
    setCursor(firstCell);
    setDir('across');
  };

  const name = GAMES.mini.name[mode];
  const share = solved && saved.gaveUp
    ? `${name} ${index < 0 ? 'Unlimited' : `No. ${index + 1}`}\n${MODE_LABEL[mode].emoji} ${MODE_LABEL[mode].long}\nGave up after ${formatTime(saved.seconds)} 🏳️`
    : solved
    ? `${name} ${index < 0 ? 'Unlimited' : `No. ${index + 1}`}\n${MODE_LABEL[mode].emoji} ${MODE_LABEL[mode].long}\nSolved in ${formatTime(saved.seconds)}${saved.helped ? ' (with a little help)' : ''} ⏱️`
    : null;

  const ClueList = ({ d }: { d: Dir }) => (
    <div>
      <h3 className="mb-2 border-b border-rule pb-1 text-xs font-bold tracking-widest uppercase dark:border-rule-dark">{d}</h3>
      <ul className="space-y-0.5">
        {entries
          .filter((e) => e.dir === d)
          .map((e) => {
            const isActive = e === active;
            const isCross = e === crossing;
            const done = e.cells.every((c) => saved.letters[c]);
            return (
              <li key={`${e.dir}${e.num}`}>
                <button
                  onClick={() => {
                    setDir(e.dir);
                    setCursor(e.cells.find((c) => !saved.letters[c]) ?? e.cells[0]);
                  }}
                  className={`flex w-full gap-2 rounded px-2 py-1.5 text-left text-[15px] leading-snug ${
                    isActive ? 'bg-[#a7d8ff] text-ink dark:bg-[#3b6d99] dark:text-white' : isCross ? 'border-l-4 border-[#a7d8ff] pl-1 dark:border-[#3b6d99]' : ''
                  } ${done && !isActive ? 'text-neutral-400' : ''}`}
                >
                  <span className="w-5 shrink-0 font-bold">{e.num}</span>
                  <span>{e.clue}</span>
                </button>
              </li>
            );
          })}
      </ul>
    </div>
  );

  return (
    <GameShell
      game="mini"
      mode={mode}
      puzzleId={puzzle.id}
      index={index}
      isDaily={isDaily}
      share={share}
      statsOpen={statsOpen}
      setStatsOpen={setStatsOpen}
      onGiveUp={
        solved
          ? undefined
          : () => {
              setMenu(null);
              setSaved({ ...saved, letters: solution.map((c) => (c === '#' ? '' : c)), status: 'solved', helped: true, gaveUp: true });
              recordResult(mode, 'mini', puzzle.id, { won: false, score: saved.seconds, helped: true, difficulty }, isDaily);
              window.setTimeout(() => setStatsOpen(true), 1200);
            }
      }
      resultTitle={saved.gaveUp ? 'Next time!' : 'Congratulations!'}
      resultText={
        saved.gaveUp ? (
          <p className="text-center">
            Here are the answers to <em>{puzzle.title}</em>.
          </p>
        ) : (
        <p className="text-center">
          You solved <em>{puzzle.title}</em> in <strong>{formatTime(saved.seconds)}</strong>
          {saved.helped ? ' (with a little help)' : ''}.
        </p>
        )
      }
      howTo={
        <>
          <p>Fill the 5×5 grid so every across and down answer matches its clue. Beat the clock!</p>
          <ul className="list-disc space-y-1 pl-5">
            <li>Click a square to select it; click it again (or press Space) to switch between Across and Down.</li>
            <li>Type to fill — the cursor advances automatically. Backspace clears and moves back.</li>
            <li>Arrow keys move around the grid; Tab / Enter jump to the next clue (Shift+Tab goes back).</li>
            <li>Stuck? Use the <strong>Check</strong> and <strong>Reveal</strong> menus for a square, word or the whole puzzle.</li>
          </ul>
          {mode === 'medtech' && <p className="text-sm text-neutral-600 dark:text-neutral-400">Clues blend IP Australia & medtech trivia with everyday wordplay.</p>}
        </>
      }
    >
      <div className="mx-auto flex w-full flex-1 flex-col items-center gap-2 pt-2 sm:gap-4 sm:pt-3 md:flex-row md:items-start md:justify-center md:gap-10 md:pt-6">
        <div className="flex w-full max-w-[420px] flex-col">
          {/* toolbar */}
          <div className="mb-2 flex items-center justify-between border-b border-rule pb-2 dark:border-rule-dark" ref={menuRef}>
            <button
              onClick={() => setPaused((p) => !p)}
              className="flex items-center gap-1.5 rounded px-2 py-1 font-semibold tabular-nums hover:bg-neutral-200/70 dark:hover:bg-neutral-800"
              aria-label={paused ? 'Resume timer' : 'Pause timer'}
            >
              <Timer size={18} /> {formatTime(saved.seconds)}
              {paused && !solved && <span className="text-xs font-normal text-neutral-500">(paused)</span>}
            </button>
            <div className="relative flex gap-1">
              {(['check', 'reveal'] as const).map((m) => (
                <div key={m} className="relative">
                  <button
                    onClick={() => setMenu(menu === m ? null : m)}
                    disabled={solved}
                    className="flex items-center gap-0.5 rounded px-2 py-1 text-sm font-semibold capitalize hover:bg-neutral-200/70 disabled:text-neutral-400 dark:hover:bg-neutral-800"
                    aria-haspopup="menu"
                    aria-expanded={menu === m}
                  >
                    {m} <ChevronDown size={14} />
                  </button>
                  {menu === m && (
                    <div className="animate-fade-in absolute top-full right-0 z-20 mt-1 w-40 overflow-hidden rounded-md border border-rule bg-white shadow-lg dark:border-rule-dark dark:bg-night-2" role="menu">
                      {(['square', 'word', 'puzzle'] as const).map((scope) => (
                        <button
                          key={scope}
                          role="menuitem"
                          onClick={() => (m === 'check' ? check(scope) : reveal(scope))}
                          className="block w-full px-4 py-2 text-left text-sm capitalize hover:bg-neutral-100 dark:hover:bg-neutral-800"
                        >
                          {scope}
                        </button>
                      ))}
                      {m === 'reveal' && (
                        <button role="menuitem" onClick={resetPuzzle} className="block w-full border-t border-rule px-4 py-2 text-left text-sm text-red-600 hover:bg-neutral-100 dark:border-rule-dark dark:hover:bg-neutral-800">
                          Clear puzzle
                        </button>
                      )}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>

          {/* grid */}
          <div className={`relative grid aspect-square w-[min(100%,max(180px,calc(100dvh-400px)))] self-center grid-cols-5 border-2 md:w-full border-ink dark:border-neutral-300 ${paused && !solved ? 'blur-md' : ''}`} role="grid" aria-label="Crossword grid">
            {solution.map((s, cell) => {
              if (s === '#') return <div key={cell} className="border border-ink bg-ink dark:border-neutral-300 dark:bg-neutral-300" />;
              const isCursor = cell === cursor && !solved;
              const inWord = active.cells.includes(cell) && !solved;
              const wrong = saved.wrong.includes(cell);
              const revealed = saved.revealed.includes(cell);
              return (
                <button
                  key={cell}
                  onClick={() => clickCell(cell)}
                  className={`relative flex items-center justify-center border border-neutral-400 text-[2.1rem] font-semibold uppercase select-none sm:text-[2.5rem] dark:border-neutral-600 ${
                    isCursor ? 'bg-[#ffda00] text-ink' : inWord ? 'bg-[#a7d8ff] text-ink dark:bg-[#3b6d99] dark:text-white' : 'bg-white dark:bg-night-2'
                  } ${solved ? 'transition-colors duration-700' : ''}`}
                  aria-label={`Row ${Math.floor(cell / N) + 1} column ${(cell % N) + 1}`}
                >
                  {numbers[cell] && <span className="absolute top-0.5 left-1 text-[11px] font-semibold sm:text-xs">{numbers[cell]}</span>}
                  <span className={`${revealed ? 'text-[#2860d8] dark:text-[#7aa7ff]' : ''} ${wrong ? 'text-red-600' : ''}`}>{saved.letters[cell]}</span>
                  {wrong && <span className="pointer-events-none absolute inset-0" style={{ background: 'linear-gradient(to top right, transparent calc(50% - 1px), #dc2626, transparent calc(50% + 1px))' }} />}
                  {revealed && <span className="absolute top-0 right-0 h-0 w-0 border-t-[10px] border-l-[10px] border-t-[#2860d8] border-l-transparent" />}
                </button>
              );
            })}
            {paused && !solved && (
              <button onClick={() => setPaused(false)} className="absolute inset-0 flex items-center justify-center text-lg font-bold">
                Paused — tap to resume
              </button>
            )}
          </div>

          {/* clue bar */}
          <div className="mt-3 flex items-stretch overflow-hidden rounded-md bg-[#dcefff] text-ink dark:bg-[#26425f] dark:text-white">
            <button onClick={() => moveToEntry(-1)} className="px-2 hover:bg-black/5" aria-label="Previous clue">
              <ChevronLeft size={22} />
            </button>
            <button onClick={() => setDir(dir === 'across' ? 'down' : 'across')} className="flex-1 py-3 text-left text-[15px] leading-snug">
              <strong className="mr-2">
                {active.num}
                {active.dir === 'across' ? 'A' : 'D'}
              </strong>
              {active.clue}
            </button>
            <button onClick={() => moveToEntry(1)} className="px-2 hover:bg-black/5" aria-label="Next clue">
              <ChevronRight size={22} />
            </button>
          </div>

          {solved && (
            <button onClick={() => setStatsOpen(true)} className="mt-4 rounded-full border border-ink px-6 py-3 font-semibold dark:border-neutral-300">
              View results
            </button>
          )}
        </div>

        <div className="hidden w-full max-w-md grid-cols-2 gap-6 md:grid">
          <ClueList d="across" />
          <ClueList d="down" />
        </div>

        <div className="mt-auto w-full md:hidden">
          <Keyboard onKey={(k) => onKey(k)} compact enterLabel="Next" />
        </div>
      </div>
    </GameShell>
  );
}
